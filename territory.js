/**
 * 围棋形势判断模块
 * 使用简单的填充算法估算双方地盘和胜负概率
 */

class TerritoryEstimator {
    constructor(engine) {
        this.engine = engine;
        this.size = engine.size;
    }

    /**
     * 估算当前盘面的地盘分布
     * @returns {Object} { black: number, white: number, neutral: number, details: Map }
     */
    estimate() {
        const board = this.engine.board;
        const visited = new Set();
        let blackTerritory = 0;
        let whiteTerritory = 0;
        let neutral = 0;
        const details = new Map(); // 记录每个空点归属

        for (let i = 0; i < board.length; i++) {
            if (board[i] !== 0 || visited.has(i)) continue;

            // 找出空点及其周围的棋子
            const result = this._analyzeEmptyRegion(i, visited);
            
            if (result.owner === 1) {
                blackTerritory += result.count;
            } else if (result.owner === 2) {
                whiteTerritory += result.count;
            } else {
                neutral += result.count;
            }

            // 记录详情
            for (const idx of result.indices) {
                details.set(idx, result.owner);
            }
        }

        // 加上已提子数（简单模型）
        const finalBlack = blackTerritory + this.engine.blackCaptures;
        const finalWhite = whiteTerritory + this.engine.whiteCaptures;
        const komi = 6.5; // 贴目

        return {
            black: blackTerritory,
            white: whiteTerritory,
            neutral,
            finalBlack: finalBlack - komi,
            finalWhite,
            komi,
            blackCaptures: this.engine.blackCaptures,
            whiteCaptures: this.engine.whiteCaptures,
            details,
            leading: (finalBlack - komi) > finalWhite ? 'black' : 'white',
            margin: Math.abs((finalBlack - komi) - finalWhite)
        };
    }

    /**
     * 分析空点区域及其归属
     */
    _analyzeEmptyRegion(startIdx, visited) {
        const board = this.engine.board;
        const stack = [startIdx];
        const indices = [];
        let neighborColors = new Set();

        while (stack.length > 0) {
            const idx = stack.pop();
            if (visited.has(idx) || board[idx] !== 0) continue;

            visited.add(idx);
            indices.push(idx);

            const [r, c] = this.engine.getCoords(idx);
            const neighbors = this.engine.getNeighbors(r, c);

            for (const nIdx of neighbors) {
                if (board[nIdx] !== 0) {
                    neighborColors.add(board[nIdx]);
                } else if (!visited.has(nIdx)) {
                    stack.push(nIdx);
                }
            }
        }

        // 判断归属
        let owner = 0; // 0=中立
        if (neighborColors.size === 1) {
            owner = neighborColors.values().next().value;
        }

        return { count: indices.length, indices, owner };
    }

    /**
     * 获取形势判断文本描述
     */
    getEstimateText() {
        const est = this.estimate();
        
        if (est.leading === 'black') {
            return `黑棋领先 ${est.margin.toFixed(1)} 目`;
        } else {
            return `白棋领先 ${est.margin.toFixed(1)} 目`;
        }
    }

    /**
     * 获取简化的胜负概率（基于目数差距）
     */
    getWinProbability() {
        const est = this.estimate();
        const margin = est.margin;
        const total = est.finalBlack + est.finalWhite;
        
        // 使用 sigmoid 函数将目数差距转换为概率
        const probability = 1 / (1 + Math.exp(-0.5 * margin));
        
        return {
            black: est.leading === 'black' ? probability : 1 - probability,
            white: est.leading === 'white' ? probability : 1 - probability
        };
    }
}

// 导出供其他模块使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TerritoryEstimator };
}
