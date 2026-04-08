/**
 * Go AI - Enhanced Heuristic Intelligence with Difficulty Levels
 */

class GoAI {
    constructor(engine, difficulty = 'medium') {
        this.engine = engine;
        this.size = engine.size;
        this.difficulty = difficulty; // easy, medium, hard

        // Difficulty configuration
        this.config = {
            easy: { randomRate: 0.3, considerDefense: false },
            medium: { randomRate: 0.15, considerDefense: true },
            hard: { randomRate: 0.05, considerDefense: true }
        }[difficulty];
    }

    /** Get best move with optional randomness based on difficulty */
    getBestMove() {
        const candidates = [];

        for (let i = 0; i < this.engine.board.length; i++) {
            if (this.engine.board[i] === 0) {
                const score = this.evaluatePosition(i);
                candidates.push({ index: i, score: score });
            }
        }

        // Sort by score descending
        candidates.sort((a, b) => b.score - a.score);

        if (candidates.length === 0) return null;

        // Add some randomness based on difficulty
        if (Math.random() < this.config.randomRate) {
            const randomIdx = Math.floor(Math.random() * Math.min(10, candidates.length));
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

        // 1. Positional Weight (Corner > Edge > Center) - stronger in early game
        const isCorner = (r === 0 || r === this.size - 1) && (c === 0 || c === this.size - 1);
        const isEdge = (r === 0 || r === this.size - 1 || c === 0 || c === this.size - 1);
        const isHoshi = this.isStarPoint(r, c);

        if (totalStones < 30) {
            // Early game: prioritize corners and star points
            if (isCorner) score += 60;
            else if (isHoshi) score += 45;
            else if (isEdge) score += 25;
            else score += 10;
        } else {
            // Mid/late game: more balanced
            if (isCorner) score += 30;
            else if (isHoshi) score += 20;
            else if (isEdge) score += 15;
            else score += 5;
        }

        // 2. Capture Logic - highest priority!
        const captureBonus = this.evaluateCapturePotential(idx, opponent);
        score += captureBonus;

        // 3. Defense - check if we're in atari and need to escape
        if (this.config.considerDefense) {
            const defenseBonus = this.evaluateDefenseNeed(idx, me);
            score += defenseBonus;
        }

        // 4. Connectivity bonus
        const adjacentOwn = this.countAdjacentStones(idx, me);
        score += adjacentOwn * 15; // Strong connectivity bonus

        // 5. Territory building - prefer moves that create enclosed space
        if (adjacentOwn >= 2) {
            score += 20; // Building territory/shape
        }

        // 6. Threat detection - is opponent about to capture?
        const adjacentOpponent = this.countAdjacentStones(idx, opponent);
        if (adjacentOpponent > 0 && totalStones > 10) {
            score += 8; // Respond to nearby threats
        }

        // 7. Suicide Prevention
        if (!this.isMoveLegal(idx)) {
            score -= 1000;
        }

        return score;
    }

    /** Check if position is a star point (hoshi) */
    isStarPoint(r, c) {
        const hoshiPositions = [3, 9, 15];
        return hoshiPositions.includes(r) && hoshiPositions.includes(c);
    }

    /** Count total stones on board */
    countTotalStones() {
        let count = 0;
        for (let i = 0; i < this.engine.board.length; i++) {
            if (this.engine.board[i] !== 0) count++;
        }
        return count;
    }

    /** Count adjacent stones of given color */
    countAdjacentStones(idx, color) {
        let count = 0;
        const [r, c] = this.engine.getCoords(idx);
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === color) count++;
        }
        return count;
    }

    /** Evaluate capture potential at position */
    evaluateCapturePotential(idx, opponent) {
        const [r, c] = this.engine.getCoords(idx);
        let totalBonus = 0;

        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const oppGroup = this.engine.getGroup(nIdx);
                const libertiesAfter = this.countLibertiesAfterMove(idx, oppGroup);

                if (libertiesAfter === 0) {
                    // Capture! Bonus scales with group size
                    totalBonus += 100 + oppGroup.length * 10;
                } else if (libertiesAfter === 1) {
                    // Put in atari - good follow-up potential
                    totalBonus += 30;
                }
            }
        }

        return totalBonus;
    }

    /** Evaluate if we need defense at this position */
    evaluateDefenseNeed(idx, myColor) {
        const [r, c] = this.engine.getCoords(idx);
        let maxDefenseBonus = 0;

        // Check each adjacent friendly group
        for (const nIdx of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === myColor) {
                const myGroup = this.engine.getGroup(nIdx);
                const currentLiberties = this.engine.countLiberties(myGroup).size;

                // If group is in atari, moving adjacent to it might save it
                if (currentLiberties === 1) {
                    maxDefenseBonus = Math.max(maxDefenseBonus, 80); // High priority to escape!
                } else if (currentLiberties === 2) {
                    maxDefenseBonus = Math.max(maxDefenseBonus, 25); // Moderate defense
                }
            }
        }

        return maxDefenseBonus;
    }

    /** Count liberties of a group after placing stone at moveIdx */
    countLibertiesAfterMove(moveIdx, group) {
        const seenLiberties = new Set();

        for (const gIdx of group) {
            const [gr, gc] = this.engine.getCoords(gIdx);
            for (const { idx: nIdx } of this.engine.getNeighbors(gr, gc)) {
                if (this.engine.board[nIdx] === 0 && nIdx !== moveIdx) {
                    seenLiberties.add(nIdx);
                }
            }
        }
        return seenLiberties.size;
    }

    /** Check if move is legal */
    isMoveLegal(idx) {
        const color = this.engine.currentPlayer;
        const opponent = color === 1 ? 2 : 1;

        // Temporarily place stone
        this.engine.board[idx] = color;
        const group = this.engine.getGroup(idx);
        let capturedAny = false;

        const [r, c] = this.engine.getCoords(idx);
        for (const { idx: nIdx } of this.engine.getNeighbors(r, c)) {
            if (this.engine.board[nIdx] === opponent) {
                const oppGroup = this.engine.getGroup(nIdx);
                if (this.engine.countLiberties(oppGroup).size === 0) capturedAny = true;
            }
        }

        // Suicide check
        const isSuicide = !capturedAny && this.engine.countLiberties(group).size === 0;

        // Undo
        this.engine.board[idx] = 0;

        return !isSuicide;
    }
}

window.GoAI = GoAI;
