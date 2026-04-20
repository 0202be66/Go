/**
 * AI Web Worker - 在独立线程中运行 AI 计算
 * 接收棋盘状态，返回最佳落子坐标
 */

// 内联 GoEngine 的最小必要实现（只需要 board 操作和 getGroup/countLiberties）
class WorkerEngine {
    constructor(size, board, currentPlayer) {
        this.size = size;
        this.board = [...board];
        this.currentPlayer = currentPlayer;
    }

    getIdx(r, c) { return r * this.size + c; }
    getCoords(idx) { return [Math.floor(idx / this.size), idx % this.size]; }
    isValid(r, c) { return r >= 0 && r < this.size && c >= 0 && c < this.size; }

    getNeighbors(r, c) {
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const result = [];
        for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (this.isValid(nr, nc)) result.push(this.getIdx(nr, nc));
        }
        return result;
    }

    countLiberties(groupIndices) {
        const liberties = new Set();
        for (const idx of groupIndices) {
            const [r, c] = this.getCoords(idx);
            for (const nIdx of this.getNeighbors(r, c)) {
                if (this.board[nIdx] === 0) liberties.add(nIdx);
            }
        }
        return liberties;
    }

    getGroup(idx) {
        const color = this.board[idx];
        if (color === 0) return [];
        const group = new Set();
        const stack = [idx];
        while (stack.length > 0) {
            const cur = stack.pop();
            if (group.has(cur)) continue;
            group.add(cur);
            const [r, c] = this.getCoords(cur);
            for (const nIdx of this.getNeighbors(r, c)) {
                if (this.board[nIdx] === color && !group.has(nIdx)) stack.push(nIdx);
            }
        }
        return Array.from(group);
    }
}

// 内联 GoAI（纯逻辑版）
class WorkerAI {
    constructor(engine, level) {
        this.engine = engine;
        this.level = level;
        this.config = this._getConfigForLevel(level);
    }

    _getConfigForLevel(level) {
        const randomRate = Math.max(0.01, 0.4 - level * 0.04);
        const topN = Math.max(1, 16 - Math.floor(level * 1.5));
        const considerDefense = level >= 3;
        const deepSearch = level >= 7;
        return { randomRate, considerDefense, topN, deepSearch, level };
    }

    setDifficulty(level) {
        this.level = level;
        this.config = this._getConfigForLevel(level);
    }

    getBestMove() {
        const candidates = [];
        for (let i = 0; i < this.engine.board.length; i++) {
            if (this.engine.board[i] === 0) {
                const score = this.evaluatePosition(i);
                if (score > -500) candidates.push({ index: i, score });
            }
        }
        candidates.sort((a, b) => b.score - a.score);
        if (candidates.length === 0) return null;

        if (Math.random() < this.config.randomRate) {
            const topN = Math.min(this.config.topN, candidates.length);
            return candidates[Math.floor(Math.random() * topN)].index;
        }
        return candidates[0].index;
    }

    evaluatePosition(idx) {
        let score = 0;
        const [r, c] = this.engine.getCoords(idx);
        const opponent = this.engine.currentPlayer === 1 ? 2 : 1;
        const me = this.engine.currentPlayer;
        const totalStones = this.countTotalStones();

        const isCorner = (r === 0 || r === this.size - 1) && (c === 0 || c === this.size - 1);
        const isEdge = r === 0 || r === this.size - 1 || c === 0 || c === this.size - 1;
        const isHoshi = [3, 9, 15].includes(r) && [3, 9, 15].includes(c);

        if (totalStones < 30) {
            if (isCorner) score += 60;
            else if (isHoshi) score += 45;
            else if (isEdge) score += 25;
            else score += 10;
        } else {
            if (isCorner) score += 30;
            else if (isHoshi) score += 20;
            else if (isEdge) score += 15;
            else score += 5;
        }

        score += this.evaluateCapturePotential(idx, opponent);
        if (this.config.considerDefense) score += this.evaluateDefenseNeed(idx, me);

        const adjOwn = this.countAdjacentStones(idx, me);
        score += adjOwn * 15;
        if (adjOwn >= 2) score += 20;

        const adjOpp = this.countAdjacentStones(idx, opponent);
        if (adjOpp > 0 && totalStones > 10) score += 8;

        if (!this.isMoveLegal(idx)) score -= 1000;

        return score;
    }

    countTotalStones() {
        return this.engine.board.filter(v => v !== 0).length;
    }

    countAdjacentStones(idx, color) {
        const [r, c] = this.engine.getCoords(idx);
        return this.engine.getNeighbors(r, c).filter(n => this.engine.board[n] === color).length;
    }

    evaluateCapturePotential(idx, opponent) {
        const [r, c] = this.engine.getCoords(idx);
        let bonus = 0;
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const group = this.engine.getGroup(nIdx);
                const libs = this.countLibsAfter(idx, group);
                if (libs === 0) bonus += 100 + group.length * 10;
                else if (libs === 1) bonus += 30;
            }
        }
        return bonus;
    }

    evaluateDefenseNeed(idx, myColor) {
        const [r, c] = this.engine.getCoords(idx);
        let maxBonus = 0;
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === myColor) {
                const group = this.engine.getGroup(nIdx);
                const libs = this.engine.countLiberties(group).size;
                if (libs === 1) maxBonus = Math.max(maxBonus, 80);
                else if (libs === 2) maxBonus = Math.max(maxBonus, 25);
            }
        }
        return maxBonus;
    }

    countLibsAfter(moveIdx, group) {
        const libs = new Set();
        for (const gIdx of group) {
            const [gr, gc] = this.engine.getCoords(gIdx);
            for (const nIdx of this.engine.getNeighbors(gr, gc)) {
                if (this.engine.board[nIdx] === 0 && nIdx !== moveIdx) libs.add(nIdx);
            }
        }
        return libs.size;
    }

    isMoveLegal(idx) {
        const color = this.engine.currentPlayer;
        const opponent = color === 1 ? 2 : 1;
        this.engine.board[idx] = color;
        const group = this.engine.getGroup(idx);
        let capturedAny = false;
        const [r, c] = this.engine.getCoords(idx);
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const g = this.engine.getGroup(nIdx);
                if (this.engine.countLiberties(g).size === 0) { capturedAny = true; break; }
            }
        }
        const suicide = !capturedAny && this.engine.countLiberties(group).size === 0;
        this.engine.board[idx] = 0;
        return !suicide;
    }
}

// Worker 消息处理
self.onmessage = function(e) {
    const { board, size, currentPlayer, level, requestId } = e.data;
    try {
        const engine = new WorkerEngine(size, board, currentPlayer);
        const ai = new WorkerAI(engine, level);
        const bestMove = ai.getBestMove();
        self.postMessage({ requestId, bestMove, success: true });
    } catch (err) {
        self.postMessage({ requestId, bestMove: null, success: false, error: err.message });
    }
};
