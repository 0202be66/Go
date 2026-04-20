/**
 * Go AI - Enhanced Heuristic Intelligence with Difficulty Levels
 * (Pure logic, no DOM dependencies - compatible with Web Worker)
 */

class GoAI {
    constructor(engine, level = 5) {
        this.engine = engine;
        this.size = engine.size;
        this.level = level;

        this.config = this._getConfigForLevel(level);
    }

    /** 根据级别获取配置 */
    _getConfigForLevel(level) {
        // 级别 1-10，randomRate 从高到低，topN 从多到少
        const randomRate = Math.max(0.01, 0.4 - level * 0.04);
        const topN = Math.max(1, 16 - Math.floor(level * 1.5));
        const considerDefense = level >= 3;
        const deepSearch = level >= 7;

        return { randomRate, considerDefense, topN, deepSearch, level };
    }

    /** 切换难度 */
    setDifficulty(level) {
        this.level = level;
        this.config = this._getConfigForLevel(level);
    }

    /** Get best move */
    getBestMove() {
        const candidates = [];

        for (let i = 0; i < this.engine.board.length; i++) {
            if (this.engine.board[i] === 0) {
                const score = this.evaluatePosition(i);
                if (score > -500) { // 过滤明显非法的位置
                    candidates.push({ index: i, score });
                }
            }
        }

        candidates.sort((a, b) => b.score - a.score);

        if (candidates.length === 0) return null;

        // 按难度从 Top-N 中随机选
        if (Math.random() < this.config.randomRate) {
            const topN = Math.min(this.config.topN, candidates.length);
            const randomIdx = Math.floor(Math.random() * topN);
            return candidates[randomIdx].index;
        }

        return candidates[0].index;
    }

    evaluatePosition(idx) {
        let score = 0;
        const [r, c] = this.engine.getCoords(idx);
        const opponent = this.engine.currentPlayer === 1 ? 2 : 1;
        const me = this.engine.currentPlayer;
        const totalStones = this.countTotalStones();

        // 1. 位置权重
        const isCorner = (r === 0 || r === this.size - 1) && (c === 0 || c === this.size - 1);
        const isEdge = r === 0 || r === this.size - 1 || c === 0 || c === this.size - 1;
        const isHoshi = this.isStarPoint(r, c);

        if (totalStones < 30) {
            if (isCorner)      score += 60;
            else if (isHoshi)  score += 45;
            else if (isEdge)   score += 25;
            else               score += 10;
        } else {
            if (isCorner)      score += 30;
            else if (isHoshi)  score += 20;
            else if (isEdge)   score += 15;
            else               score += 5;
        }

        // 2. 提子优先级（最高权重）
        const captureBonus = this.evaluateCapturePotential(idx, opponent);
        score += captureBonus;

        // 3. 防守
        if (this.config.considerDefense) {
            score += this.evaluateDefenseNeed(idx, me);
        }

        // 4. 连接性
        const adjacentOwn = this.countAdjacentStones(idx, me);
        score += adjacentOwn * 15;
        if (adjacentOwn >= 2) score += 20;

        // 5. 威胁响应
        const adjacentOpponent = this.countAdjacentStones(idx, opponent);
        if (adjacentOpponent > 0 && totalStones > 10) score += 8;

        // 6. 自杀禁手过滤
        if (!this.isMoveLegal(idx)) score -= 1000;

        return score;
    }

    isStarPoint(r, c) {
        const hoshiPositions = [3, 9, 15];
        return hoshiPositions.includes(r) && hoshiPositions.includes(c);
    }

    countTotalStones() {
        let count = 0;
        for (let i = 0; i < this.engine.board.length; i++) {
            if (this.engine.board[i] !== 0) count++;
        }
        return count;
    }

    countAdjacentStones(idx, color) {
        let count = 0;
        const [r, c] = this.engine.getCoords(idx);
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === color) count++;
        }
        return count;
    }

    evaluateCapturePotential(idx, opponent) {
        const [r, c] = this.engine.getCoords(idx);
        let totalBonus = 0;

        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const oppGroup = this.engine.getGroup(nIdx);
                const libertiesAfter = this.countLibertiesAfterMove(idx, oppGroup);

                if (libertiesAfter === 0) {
                    totalBonus += 100 + oppGroup.length * 10;
                } else if (libertiesAfter === 1) {
                    totalBonus += 30;
                }
            }
        }

        return totalBonus;
    }

    evaluateDefenseNeed(idx, myColor) {
        const [r, c] = this.engine.getCoords(idx);
        let maxDefenseBonus = 0;

        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === myColor) {
                const myGroup = this.engine.getGroup(nIdx);
                const currentLiberties = this.engine.countLiberties(myGroup).size;

                if (currentLiberties === 1)      maxDefenseBonus = Math.max(maxDefenseBonus, 80);
                else if (currentLiberties === 2) maxDefenseBonus = Math.max(maxDefenseBonus, 25);
            }
        }

        return maxDefenseBonus;
    }

    /** 计算在 moveIdx 落子后，group 剩余的气数 */
    countLibertiesAfterMove(moveIdx, group) {
        const seenLiberties = new Set();

        for (const gIdx of group) {
            const [gr, gc] = this.engine.getCoords(gIdx);
            for (const nIdx of this.engine.getNeighbors(gr, gc)) {
                // 排除落子位置，并且必须是空位
                if (this.engine.board[nIdx] === 0 && nIdx !== moveIdx) {
                    seenLiberties.add(nIdx);
                }
            }
        }
        return seenLiberties.size;
    }

    /** 检查落子是否合法（非自杀） */
    isMoveLegal(idx) {
        const color = this.engine.currentPlayer;
        const opponent = color === 1 ? 2 : 1;

        // 临时落子
        this.engine.board[idx] = color;
        const group = this.engine.getGroup(idx);
        let capturedAny = false;

        const [r, c] = this.engine.getCoords(idx);
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const oppGroup = this.engine.getGroup(nIdx);
                if (this.engine.countLiberties(oppGroup).size === 0) {
                    capturedAny = true;
                    break;
                }
            }
        }

        const isSuicide = !capturedAny && this.engine.countLiberties(group).size === 0;
        this.engine.board[idx] = 0;

        return !isSuicide;
    }
}

window.GoAI = GoAI;
