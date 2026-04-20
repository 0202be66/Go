/**
 * Go Engine - 标准围棋 (19 路) + 成长系统 + 双人对战 + 棋谱记录
 */

class GoEngine {
    constructor(size = 19, maxUndoSteps = 5) {
        this.size = size;
        this.maxUndoSteps = maxUndoSteps;
        this.board = new Array(size * size).fill(0); // 0=空，1=黑，2=白
        this.currentPlayer = 1; // 1=黑棋先手
        this.history = []; // 落子历史（用于悔棋）
        this.moveRecord = []; // 棋谱记录（用于回放）
        this.lastMove = null; // 最后一步的位置

        // 游戏模式：'vs-ai' | 'vs-human'
        this.gameMode = 'vs-ai';

        // 黑白各自的提子数
        this.blackCaptures = 0;
        this.whiteCaptures = 0;

        // 成长系统数据
        this.stats = {
            totalGames: 0,
            wins: 0,
            losses: 0,
            winStreak: 0,
            maxWinStreak: 0,
            totalCaptures: 0,
            bestCaptureInTurn: 0
        };

        // 称号系统
        this.titles = {
            currentTitleIndex: -1,
            unlockedTitles: []
        };

        this.titleNames = ["初出茅庐", "渐入佳境", "老练高手", "大师"];

        // KO 状态：记录上一步局面 hash，防止打劫
        this._koHash = null;
        this._prevKoHash = null;
    }

    /** 获取坐标对应的索引 */
    getIdx(r, c) {
        return r * this.size + c;
    }

    /** 获取索引对应的坐标 */
    getCoords(idx) {
        return [Math.floor(idx / this.size), idx % this.size];
    }

    /** 检查位置是否在棋盘内 */
    isValid(r, c) {
        return r >= 0 && r < this.size && c >= 0 && c < this.size;
    }

    /** 获取四个方向的邻居索引数组 */
    getNeighbors(r, c) {
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const neighbors = [];
        for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (this.isValid(nr, nc)) {
                neighbors.push(this.getIdx(nr, nc));
            }
        }
        return neighbors;
    }

    /** 计算一组棋子的气（返回 Set of liberty indices） */
    countLiberties(groupIndices) {
        const liberties = new Set();
        for (const idx of groupIndices) {
            const [r, c] = this.getCoords(idx);
            const neighbors = this.getNeighbors(r, c);
            for (const nIdx of neighbors) {
                if (this.board[nIdx] === 0) {
                    liberties.add(nIdx);
                }
            }
        }
        return liberties;
    }

    /** 获取与指定位置相连的同色棋子组 */
    getGroup(idx) {
        const color = this.board[idx];
        if (color === 0) return [];

        const group = new Set();
        const stack = [idx];

        while (stack.length > 0) {
            const current = stack.pop();
            if (group.has(current)) continue;
            group.add(current);

            const [r, c] = this.getCoords(current);
            for (const nIdx of this.getNeighbors(r, c)) {
                if (this.board[nIdx] === color && !group.has(nIdx)) {
                    stack.push(nIdx);
                }
            }
        }
        return Array.from(group);
    }

    /** 检查落子后哪些对方棋子组会被提，返回被提棋子索引数组 */
    checkCaptures(placeIdx, color) {
        const opponent = color === 1 ? 2 : 1;
        const [r, c] = this.getCoords(placeIdx);
        let allCaptured = [];
        const checkedGroups = new Set();

        const neighbors = this.getNeighbors(r, c);
        for (const nIdx of neighbors) {
            if (this.board[nIdx] === opponent && !checkedGroups.has(nIdx)) {
                const group = this.getGroup(nIdx);
                // 标记该组所有成员，避免重复计算
                for (const g of group) checkedGroups.add(g);
                const liberties = this.countLiberties(group);
                if (liberties.size === 0) {
                    allCaptured.push(...group);
                }
            }
        }
        return allCaptured;
    }

    /** 计算局面简单哈希（用于 KO 检测） */
    _boardHash() {
        return this.board.join(',') + '|' + this.currentPlayer;
    }

    /** 检查是否为打劫（全局同形禁止） */
    isKoViolation(newBoardState, nextPlayer) {
        if (this._prevKoHash === null) return false;
        const hashAfter = newBoardState.join(',') + '|' + nextPlayer;
        return hashAfter === this._prevKoHash;
    }

    /** 执行落子 */
    makeMove(idx) {
        if (this.board[idx] !== 0) {
            return { success: false, reason: '该位置已有棋子' };
        }

        const color = this.currentPlayer;
        const opponent = color === 1 ? 2 : 1;

        // 保存当前 KO hash
        const currentHash = this._boardHash();

        // 临时落子，检查提子和自杀禁手
        this.board[idx] = color;

        const capturedIndices = this.checkCaptures(idx, color);

        // 计算己方棋子组的气（在提子之前）
        const myGroup = this.getGroup(idx);
        // 临时移除被提棋子以准确计算气
        for (const capIdx of capturedIndices) this.board[capIdx] = 0;
        const libertiesAfterMove = this.countLiberties(myGroup);
        // 恢复被提棋子（后面再正式移除）
        for (const capIdx of capturedIndices) this.board[capIdx] = opponent;

        // 自杀禁手
        if (libertiesAfterMove.size === 0 && capturedIndices.length === 0) {
            this.board[idx] = 0;
            return { success: false, reason: '禁手：不能自杀' };
        }

        // 模拟落子后的棋盘状态，用于 KO 检查
        const simulatedBoard = [...this.board];
        for (const capIdx of capturedIndices) simulatedBoard[capIdx] = 0;

        // KO 检查
        if (this.isKoViolation(simulatedBoard, opponent)) {
            this.board[idx] = 0;
            return { success: false, reason: '禁手：打劫不能立即回提' };
        }

        // 正式提子
        for (const capIdx of capturedIndices) {
            this.board[capIdx] = 0;
        }

        const actualCapturedCount = capturedIndices.length;

        // 保存历史（用于悔棋），在 KO hash 更新前记录
        this.history.push({
            board: [...this.board],
            boardBeforeMove: simulatedBoard, // 这实际上就是落子后的board
            prevKoHash: this._prevKoHash,
            koHash: this._koHash,
            currentPlayer: color,
            lastMove: this.lastMove,
            placeIdx: idx,
            capturedIndices: [...capturedIndices],
            capturedCount: actualCapturedCount,
            blackCaptures: this.blackCaptures,
            whiteCaptures: this.whiteCaptures
        });

        // 更新 KO hash
        this._prevKoHash = this._koHash;
        this._koHash = currentHash;

        this.lastMove = idx;

        // 更新提子统计
        if (actualCapturedCount > 0) {
            if (color === 1) {
                this.blackCaptures += actualCapturedCount;
            } else {
                this.whiteCaptures += actualCapturedCount;
            }
            this.stats.totalCaptures += actualCapturedCount;
            if (actualCapturedCount > this.stats.bestCaptureInTurn) {
                this.stats.bestCaptureInTurn = actualCapturedCount;
            }
        }

        // 记录棋谱
        this.moveRecord.push({
            idx,
            color,
            capturedIndices: [...capturedIndices],
            moveNumber: this.moveRecord.length + 1
        });

        // 切换玩家
        this.currentPlayer = opponent;

        return {
            success: true,
            playerColor: color,
            capturedCount: actualCapturedCount,
            capturedIndices: [...capturedIndices]
        };
    }

    /** 跳过回合 */
    pass() {
        this.history.push({
            board: [...this.board],
            prevKoHash: this._prevKoHash,
            koHash: this._koHash,
            currentPlayer: this.currentPlayer,
            lastMove: this.lastMove,
            isPass: true,
            blackCaptures: this.blackCaptures,
            whiteCaptures: this.whiteCaptures
        });

        this.moveRecord.push({
            idx: null,
            color: this.currentPlayer,
            isPass: true,
            moveNumber: this.moveRecord.length + 1
        });

        this._prevKoHash = this._koHash;
        this._koHash = null;
        this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
        this.lastMove = null;
    }

    /** 悔棋 */
    undo() {
        if (this.history.length === 0) return false;

        // 双人对战模式最多撤销 1 步，人机模式最多撤销 2 步（一回合）
        const maxAllowed = this.gameMode === 'vs-ai' ? 2 : 1;
        if (this.history.length > this.maxUndoSteps) {
            return { success: false, reason: `最多只能撤销 ${this.maxUndoSteps} 步` };
        }

        const lastState = this.history.pop();
        this.moveRecord.pop();

        this.board = [...lastState.board];
        this.currentPlayer = lastState.currentPlayer;
        this.lastMove = lastState.lastMove;
        this._prevKoHash = lastState.prevKoHash;
        this._koHash = lastState.koHash;
        this.blackCaptures = lastState.blackCaptures;
        this.whiteCaptures = lastState.whiteCaptures;

        // 回滚全局统计
        if (!lastState.isPass && lastState.capturedCount > 0) {
            this.stats.totalCaptures -= lastState.capturedCount;
        }

        return { success: true };
    }

    /** 重置游戏 */
    reset() {
        this.board = new Array(this.size * this.size).fill(0);
        this.currentPlayer = 1;
        this.history = [];
        this.moveRecord = [];
        this.lastMove = null;
        this._koHash = null;
        this._prevKoHash = null;
        this.blackCaptures = 0;
        this.whiteCaptures = 0;
    }

    /** 保存游戏状态 */
    saveGame() {
        return {
            board: [...this.board],
            currentPlayer: this.currentPlayer,
            lastMove: this.lastMove,
            history: JSON.parse(JSON.stringify(this.history)),
            moveRecord: JSON.parse(JSON.stringify(this.moveRecord)),
            stats: JSON.parse(JSON.stringify(this.stats)),
            titles: JSON.parse(JSON.stringify(this.titles)),
            blackCaptures: this.blackCaptures,
            whiteCaptures: this.whiteCaptures,
            gameMode: this.gameMode,
            _koHash: this._koHash,
            _prevKoHash: this._prevKoHash
        };
    }

    /** 从保存的对象中恢复游戏状态 */
    loadGame(savedData) {
        if (!savedData || !savedData.board) return false;

        this.board = [...savedData.board];
        this.currentPlayer = savedData.currentPlayer || 1;
        this.lastMove = savedData.lastMove || null;
        this.history = savedData.history || [];
        this.moveRecord = savedData.moveRecord || [];
        this.stats = savedData.stats || {
            totalGames: 0, wins: 0, losses: 0,
            winStreak: 0, maxWinStreak: 0,
            totalCaptures: 0, bestCaptureInTurn: 0
        };
        this.titles = savedData.titles || { currentTitleIndex: -1, unlockedTitles: [] };
        this.blackCaptures = savedData.blackCaptures || 0;
        this.whiteCaptures = savedData.whiteCaptures || 0;
        this.gameMode = savedData.gameMode || 'vs-ai';
        this._koHash = savedData._koHash || null;
        this._prevKoHash = savedData._prevKoHash || null;

        return true;
    }

    /** 仅保存统计和称号数据 */
    saveProgress() {
        return {
            stats: JSON.parse(JSON.stringify(this.stats)),
            titles: JSON.parse(JSON.stringify(this.titles))
        };
    }

    /** 加载统计和称号数据 */
    loadProgress(savedProgress) {
        if (!savedProgress) return false;
        if (savedProgress.stats) this.stats = savedProgress.stats;
        if (savedProgress.titles) this.titles = savedProgress.titles;
        return true;
    }

    /** 记录胜利 */
    recordWin() {
        this.stats.totalGames++;
        this.stats.wins++;
        this.stats.winStreak++;
        if (this.stats.winStreak > this.stats.maxWinStreak) {
            this.stats.maxWinStreak = this.stats.winStreak;
        }
        return this.checkTitleUpgrade();
    }

    /** 记录失败 */
    recordLoss() {
        this.stats.totalGames++;
        this.stats.losses++;
        this.stats.winStreak = 0;
    }

    /** 检查并更新称号 */
    checkTitleUpgrade() {
        const winStreak = this.stats.winStreak;
        const requirements = [1, 3, 5, 8];

        for (let i = 0; i < requirements.length; i++) {
            if (winStreak >= requirements[i] && !this.titles.unlockedTitles.includes(i)) {
                this.titles.unlockedTitles.push(i);
            }
        }

        let newTitleIndex = -1;
        for (let i = requirements.length - 1; i >= 0; i--) {
            if (winStreak >= requirements[i]) {
                newTitleIndex = i;
                break;
            }
        }

        const upgraded = newTitleIndex > this.titles.currentTitleIndex;
        if (upgraded) {
            this.titles.currentTitleIndex = newTitleIndex;
            return { upgraded: true, title: this.titleNames[newTitleIndex] };
        }
        return { upgraded: false };
    }

    /** 获取当前称号 */
    getCurrentTitle() {
        if (this.titles.currentTitleIndex >= 0) {
            return this.titleNames[this.titles.currentTitleIndex];
        }
        return "无名小卒";
    }

    /** 获取下一个称号及进度 */
    getNextTitleInfo() {
        const requirements = [1, 3, 5, 8];
        const currentIndex = this.titles.currentTitleIndex;
        if (currentIndex >= this.titleNames.length - 1) {
            return { title: null, currentStreak: this.stats.winStreak, required: null };
        }
        const nextIdx = currentIndex + 1;
        return {
            title: this.titleNames[nextIdx],
            currentStreak: this.stats.winStreak,
            required: requirements[nextIdx]
        };
    }

    /** 获取棋谱用于回放 */
    getMoveRecord() {
        return JSON.parse(JSON.stringify(this.moveRecord));
    }
}

window.GoEngine = GoEngine;
