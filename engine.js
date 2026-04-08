/**
 * Go Engine - 标准围棋 (19 路)+成长系统
 */

class GoEngine {
    constructor(size = 19) {
        this.size = size;
        this.board = new Array(size * size).fill(0); // 0=空，1=黑，2=白
        this.currentPlayer = 1; // 1=黑棋先手
        this.history = []; // 棋谱历史
        this.lastMove = null; // 最后一步的位置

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

        // 称号系统："初出茅庐"->"渐入佳境"->"老练高手"->"大师"
        this.titles = {
            currentTitleIndex: -1, // -1=无称号
            unlockedTitles: []
        };

        const titleNames = ["初出茅庐", "渐入佳境", "老练高手", "大师"];
        this.titleNames = titleNames;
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

    /** 获取四个方向的邻居索引 */
    getNeighbors(r, c) {
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const neighbors = [];
        for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (this.isValid(nr, nc)) {
                neighbors.push(this.getIdx(nr, nc)); // 直接返回索引
            }
        }
        return neighbors;
    }

    /** 计算一组棋子的气 */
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

    /** 获取与指定位置相连的同色棋子组（用于提子判断） */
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

    /** 检查落子后是否有提子发生，返回被提的棋子索引数组 */
    checkCaptures(placeIdx, color) {
        const opponent = color === 1 ? 2 : 1;
        const [r, c] = this.getCoords(placeIdx);
        let allCaptured = [];

        const neighbors = this.getNeighbors(r, c);
        for (const nIdx of neighbors) {
            if (this.board[nIdx] === opponent) {
                const group = this.getGroup(nIdx);
                const liberties = this.countLiberties(group);
                // 落子后该组棋子没有气了
                if (liberties.size === 0) {
                    allCaptured.push(...group);
                }
            }
        }
        return allCaptured;
    }

    /** 检查是否为打劫（全局同形禁止） */
    isKoViolation(placeIdx, capturedIndices) {
        if (this.history.length === 0) return false;

        // 打劫条件：只下一子、只提一子、形成与之前相同的局面
        if (capturedIndices.length !== 1) return false;

        const groupAfter = [placeIdx]; // 刚下的这子自己成一组
        if (this.countLiberties(groupAfter).size > 0) {
            // 新下的子还有气，不是打劫
            return false;
        }

        // 检查历史局面是否相同（简化：只比较最近一步）
        const lastState = this.history[this.history.length - 1];
        if (lastState.capturedIndices && lastState.capturedIndices.length === 1) {
            const lastPlaceIdx = lastState.placeIdx;
            const lastCapturedIdx = lastState.capturedIndices[0];
            // 如果当前落子位置是上上次被提的位置，且提的是对方刚下的子
            if (placeIdx === lastCapturedIdx && capturedIndices[0] === lastPlaceIdx) {
                return true;
            }
        }

        return false;
    }

    /** 执行落子 */
    makeMove(idx) {
        // 检查位置是否为空
        if (this.board[idx] !== 0) {
            return { success: false, reason: '该位置已有棋子' };
        }

        const color = this.currentPlayer;
        const opponent = color === 1 ? 2 : 1;

        // 保存状态用于悔棋
        const stateSnapshot = {
            board: [...this.board],
            currentPlayer: this.currentPlayer,
            lastMove: this.lastMove,
            placeIdx: idx
        };

        // 临时落子，检查提子和自杀禁手
        this.board[idx] = color;

        // 检查是否有提子（在临时落子后检查）
        const capturedIndices = this.checkCaptures(idx, color);

        // 获取己方棋子组
        const myGroup = this.getGroup(idx);
        const libertiesAfterMove = this.countLiberties(myGroup);

        // 恢复棋盘状态（稍后正式落子）
        this.board[idx] = 0;

        // 自杀禁手：落子后己方无气，且没有提掉对方棋子
        if (libertiesAfterMove.size === 0 && capturedIndices.length === 0) {
            return { success: false, reason: '禁手：不能自杀' };
        }

        // 打劫检查
        if (this.isKoViolation(idx, capturedIndices)) {
            return { success: false, reason: '禁手：打劫不能立即回提' };
        }

        // 正式落子
        this.board[idx] = color;

        // 执行提子
        let actualCapturedCount = 0;
        if (capturedIndices.length > 0) {
            for (const capIdx of capturedIndices) {
                this.board[capIdx] = 0;
                actualCapturedCount++;
            }
        }

        // 记录历史
        this.history.push({
            ...stateSnapshot,
            capturedIndices: [...capturedIndices],
            capturedCount: actualCapturedCount
        });

        this.lastMove = idx;

        // 更新统计
        if (actualCapturedCount > 0) {
            this.stats.totalCaptures += actualCapturedCount;
            if (actualCapturedCount > this.stats.bestCaptureInTurn) {
                this.stats.bestCaptureInTurn = actualCapturedCount;
            }
        }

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
            currentPlayer: this.currentPlayer,
            lastMove: this.lastMove,
            isPass: true
        });
        this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
        this.lastMove = null;
    }

    /** 悔棋 */
    undo() {
        if (this.history.length === 0) return false;

        const lastState = this.history.pop();

        if (lastState.isPass) {
            // 撤销跳过
            this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
            this.lastMove = lastState.lastMove;
        } else {
            // 撤销落子
            this.board = [...lastState.board];
            this.currentPlayer = lastState.currentPlayer;
            this.lastMove = lastState.lastMove;

            // 回滚统计
            if (lastState.capturedCount > 0) {
                this.stats.totalCaptures -= lastState.capturedCount;
            }
        }

        return true;
    }

    /** 重置游戏 */
    reset() {
        this.board = new Array(this.size * this.size).fill(0);
        this.currentPlayer = 1;
        this.history = [];
        this.lastMove = null;
    }

    /** 保存游戏状态到对象 */
    saveGame(capturedData) {
        return {
            board: [...this.board],
            currentPlayer: this.currentPlayer,
            lastMove: this.lastMove,
            history: JSON.parse(JSON.stringify(this.history)),
            stats: JSON.parse(JSON.stringify(this.stats)),
            titles: JSON.parse(JSON.stringify(this.titles)),
            blackCaptured: capturedData.blackCaptured,
            whiteCaptured: capturedData.whiteCaptured
        };
    }

    /** 从保存的对象中恢复游戏状态 */
    loadGame(savedData, capturedData) {
        if (!savedData || !savedData.board) return false;

        this.board = [...savedData.board];
        this.currentPlayer = savedData.currentPlayer || 1;
        this.lastMove = savedData.lastMove || null;
        this.history = savedData.history || [];
        this.stats = savedData.stats || {
            totalGames: 0,
            wins: 0,
            losses: 0,
            winStreak: 0,
            maxWinStreak: 0,
            totalCaptures: 0,
            bestCaptureInTurn: 0
        };
        this.titles = savedData.titles || {
            currentTitleIndex: -1,
            unlockedTitles: []
        };

        capturedData.blackCaptured = savedData.blackCaptured || 0;
        capturedData.whiteCaptured = savedData.whiteCaptured || 0;

        return true;
    }

    /** 仅保存统计和称号数据（用于持久化成长进度） */
    saveProgress() {
        return {
            stats: JSON.parse(JSON.stringify(this.stats)),
            titles: JSON.parse(JSON.stringify(this.titles))
        };
    }

    /** 加载统计和称号数据 */
    loadProgress(savedProgress) {
        if (!savedProgress) return false;

        if (savedProgress.stats) {
            this.stats = savedProgress.stats;
        }
        if (savedProgress.titles) {
            this.titles = savedProgress.titles;
        }
        return true;
    }

    /** 记录胜利（玩家执黑） */
    recordWin() {
        this.stats.totalGames++;
        this.stats.wins++;
        this.stats.winStreak++;
        if (this.stats.winStreak > this.stats.maxWinStreak) {
            this.stats.maxWinStreak = this.stats.winStreak;
        }

        // 称号升级
        this.checkTitleUpgrade();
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
        const currentIndex = this.titles.currentTitleIndex;

        // 称号解锁条件：1 胜、3 连胜、4 连胜、5 连胜
        const requirements = [1, 3, 4, 5];

        for (let i = requirements.length - 1; i >= 0; i--) {
            if (winStreak >= requirements[i] && !this.titles.unlockedTitles.includes(i)) {
                this.titles.unlockedTitles.push(i);
            }
        }

        // 更新当前称号（取最高满足条件的）
        let newTitleIndex = -1;
        for (let i = requirements.length - 1; i >= 0; i--) {
            if (winStreak >= requirements[i]) {
                newTitleIndex = i;
                break;
            }
        }

        if (newTitleIndex > currentIndex) {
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
        const currentIndex = this.titles.currentTitleIndex;
        if (currentIndex >= 3) {
            return { title: null, currentStreak: this.stats.winStreak, required: null };
        }
        const nextRequired = currentIndex + 2; // 0->3, 1->4, 2->5
        return {
            title: this.titleNames[currentIndex + 1],
            currentStreak: this.stats.winStreak,
            required: nextRequired
        };
    }
}

// Export for browser
window.GoEngine = GoEngine;
