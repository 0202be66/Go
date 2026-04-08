/**
 * Main Application Controller
 * Orchestrates Engine, Renderer, and User Interaction.
 */

document.addEventListener('DOMContentLoaded', () => {
    const BOARD_SIZE = 19;
    const engine = new GoEngine(BOARD_SIZE);
    const renderer = new GoRenderer('go-board', engine);
    const ai = new GoAI(engine, 'medium'); // AI 难度：easy/medium/hard

    // DOM Elements
    const blackScoreEl = document.getElementById('black-score');
    const whiteScoreEl = document.getElementById('white-score');
    const passBtn = document.getElementById('pass-btn');
    const resignBtn = document.getElementById('resign-btn');
    const undoBtn = document.getElementById('undo-btn');
    const saveBtn = document.getElementById('save-btn');
    const loadBtn = document.getElementById('load-btn');
    const difficultySelect = document.getElementById('difficulty-select');
    const canvas = document.getElementById('go-board');

    // Title & Stats Elements
    const currentTitleEl = document.getElementById('current-title');
    const nextTitleProgressEl = document.getElementById('next-title-progress');
    const statTotalEl = document.getElementById('stat-total');
    const statWinrateEl = document.getElementById('stat-winrate');
    const statStreakEl = document.getElementById('stat-streak');

    // Game State
    let blackCapturedTotal = 0;
    let whiteCapturedTotal = 0;
    let consecutivePasses = 0; // 连续跳过次数，用于判断游戏结束

    // --- Interaction Handlers ---

    canvas.addEventListener('mousedown', (e) => {
        const idx = renderer.getBoardIndexFromClick(e.clientX, e.clientY);
        if (idx !== null) {
            handleMove(idx);
        }
    });

    function handleMove(idx) {
        const result = engine.makeMove(idx);

        if (result.success) {
            consecutivePasses = 0; // 重置连续跳过计数

            // 1. Sound Feedback
            renderer.playSound('place');

            // 2. Capture Feedback
            if (result.capturedCount > 0) {
                renderer.playSound('capture');
                renderer.addCaptureParticles(result.capturedIndices);

                // Update scores based on who was captured
                if (result.playerColor === 1) {
                    blackCapturedTotal += result.capturedCount;
                } else {
                    whiteCapturedTotal += result.capturedCount;
                }

                // "精妙一击"通知（提 3 个以上）
                if (result.capturedCount >= 3) {
                    showNotification('✨ 精妙一击！');
                }
            }

            updateUI();
            renderer.draw();

            // Simulate AI response if it's White's turn (Player is Black)
            if (engine.currentPlayer === 2) {
                setTimeout(simulateAIMove, 600);
            }
        } else {
            alert(`无效落子：${result.reason}`);
        }
    }

    function simulateAIMove() {
        // Use the GoAI class for intelligent move selection
        const bestMove = ai.getBestMove();

        if (bestMove !== null) {
            handleMove(bestMove);
        }
    }

    function updateUI() {
        blackScoreEl.textContent = blackCapturedTotal;
        whiteScoreEl.textContent = whiteCapturedTotal;

        // Update title display
        currentTitleEl.textContent = engine.getCurrentTitle();

        // Update next title progress
        const nextInfo = engine.getNextTitleInfo();
        if (nextInfo.title) {
            nextTitleProgressEl.textContent = `再连胜 ${nextInfo.required - nextInfo.currentStreak} 局解锁「${nextInfo.title}」`;
        } else {
            nextTitleProgressEl.textContent = '已达最高称号！';
        }

        // Update stats panel
        statTotalEl.textContent = engine.stats.totalGames;
        const winrate = engine.stats.totalGames > 0
            ? Math.round((engine.stats.wins / engine.stats.totalGames) * 100)
            : 0;
        statWinrateEl.textContent = `${winrate}%`;
        statStreakEl.textContent = engine.stats.winStreak;
    }

    // --- Control Handlers ---

    difficultySelect.addEventListener('change', (e) => {
        ai.setDifficulty(e.target.value);
        showNotification(`难度已切换为：${e.target.options[e.target.selectedIndex].text}`);
    });

    passBtn.addEventListener('click', () => {
        renderer.playSound('place');
        engine.pass();
        consecutivePasses++;

        // Check for game end (two consecutive passes)
        if (consecutivePasses >= 2) {
            endGameByScore();
        }

        updateUI();
        renderer.draw();

        if (engine.currentPlayer === 2) setTimeout(simulateAIMove, 600);
    });

    resignBtn.addEventListener('click', () => {
        const winner = engine.currentPlayer === 1 ? "白棋" : "黑棋";
        alert(`${winner} 获胜！(对方认输)`);

        // Record loss for player (black)
        if (engine.currentPlayer === 2) { // Player resigned
            engine.recordLoss();
        } else {
            engine.recordWin();
        }

        updateUI();
        resetGame();
    });

    undoBtn.addEventListener('click', () => {
        if (engine.undo()) {
            // Also need to undo AI move if it was AI's turn
            if (engine.currentPlayer === 2) {
                engine.undo();
            }
            renderer.draw();
            updateUI();
        } else {
            alert('已经是初始状态，无法悔棋');
        }
    });

    resetBtn.addEventListener('click', resetGame);

    // --- Save/Load Handlers ---

    saveBtn.addEventListener('click', () => {
        const savedData = engine.saveGame({ blackCaptured: blackCapturedTotal, whiteCaptured: whiteCapturedTotal });
        const jsonStr = JSON.stringify(savedData);

        // 保存到 localStorage（自动存档）
        try {
            localStorage.setItem('goGameAutoSave', jsonStr);
            showNotification('✅ 游戏已自动保存！');
        } catch (e) {
            console.error('LocalStorage error:', e);
        }

        // 同时提供手动下载功能
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `围棋存档_${new Date().toISOString().slice(0,19).replace(/:/g,'-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
    });

    loadBtn.addEventListener('click', () => {
        // 创建文件输入框
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';

        input.onchange = e => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = event => {
                try {
                    const savedData = JSON.parse(event.target.result);

                    // 保存当前提子数用于恢复
                    const capturedData = { blackCaptured: 0, whiteCaptured: 0 };

                    if (engine.loadGame(savedData, capturedData)) {
                        blackCapturedTotal = capturedData.blackCaptured;
                        whiteCapturedTotal = capturedData.whiteCaptured;
                        updateUI();
                        renderer.draw();
                        showNotification('📂 存档已加载！');
                    } else {
                        alert('存档文件格式错误！');
                    }
                } catch (err) {
                    alert('读取存档失败：' + err.message);
                }
            };
            reader.readAsText(file);
        };

        input.click();
    });

    function endGameByScore() {
        // Determine winner by captured stones
        const blackTotal = blackCapturedTotal;
        const whiteTotal = whiteCapturedTotal;

        let winnerText, summary;

        if (blackTotal > whiteTotal) {
            winnerText = '🏆 黑棋获胜！';
            summary = `黑棋提子：${blackTotal} vs 白棋提子：${whiteTotal}`;
            engine.recordWin(); // Player won
        } else if (whiteTotal > blackTotal) {
            winnerText = '🏆 白棋获胜！';
            summary = `白棋提子：${whiteTotal} vs 黑棋提子：${blackTotal}`;
            engine.recordLoss(); // Player lost
        } else {
            winnerText = '🤝 平局！';
            summary = `双方各提 ${blackTotal} 子`;
        }

        // Auto-save progress after game ends
        autoSaveProgress();

        showResultModal(winnerText, summary);
    }

    function resetGame() {
        engine.reset();
        blackCapturedTotal = 0;
        whiteCapturedTotal = 0;
        consecutivePasses = 0;
        updateUI();
        renderer.draw();
    }

    // --- Notification System ---

    function showNotification(message) {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 15px 30px;
            border-radius: 25px;
            font-size: 18px;
            font-weight: bold;
            z-index: 1000;
            animation: slideIn 0.3s ease, fadeOut 0.3s ease 1.7s;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);

        // Add animations if not already present
        if (!document.getElementById('notification-animations')) {
            const style = document.createElement('style');
            style.id = 'notification-animations';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(-50%) translateY(-100px); opacity: 0; }
                    to { transform: translateX(-50%) translateY(0); opacity: 1; }
                }
                @keyframes fadeOut {
                    from { opacity: 1; }
                    to { opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }

        setTimeout(() => notification.remove(), 2000);
    }

    // --- Result Modal ---

    function showResultModal(winnerText, summary) {
        const modal = document.getElementById('result-modal');
        const overlay = document.getElementById('modal-overlay');
        const winnerTextEl = document.getElementById('winner-text');
        const gameSummaryEl = document.getElementById('game-summary');

        winnerTextEl.textContent = wininnerText;
        gameSummaryEl.textContent = summary;

        // Check for title upgrade notification
        if (engine.stats.winStreak >= 1 && engine.getCurrentTitle() !== '无名小卒') {
            const currentTitle = engine.getCurrentTitle();
            winnerTextEl.innerHTML += `<br><span style="font-size:20px;color:#b8860b;">🎖️ ${currentTitle}</span>`;
        }

        overlay.classList.remove('hidden');
    }

    document.getElementById('restart-modal-btn').addEventListener('click', () => {
        document.getElementById('modal-overlay').classList.add('hidden');
        resetGame();
    });

    // --- Auto-save System ---

    function autoSaveProgress() {
        try {
            const progress = engine.saveProgress();
            localStorage.setItem('goGameProgress', JSON.stringify(progress));
        } catch (e) {
            console.error('Auto-save error:', e);
        }
    }

    // Load saved progress on startup
    function loadSavedProgress() {
        try {
            const saved = localStorage.getItem('goGameProgress');
            if (saved) {
                engine.loadProgress(JSON.parse(saved));
                console.log('成长进度已加载');
            }
        } catch (e) {
            console.error('Load progress error:', e);
        }
    }

    // Check for auto-save on page load and offer to restore
    function checkAutoSave() {
        try {
            const saved = localStorage.getItem('goGameAutoSave');
            if (saved) {
                const btn = document.createElement('button');
                btn.id = 'restore-autosave-btn';
                btn.textContent = '🔄 恢复自动存档';
                btn.style.cssText = `
                    position: fixed;
                    top: 10px;
                    right: 10px;
                    z-index: 9999;
                    padding: 10px 20px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    border: none;
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 14px;
                `;

                btn.onclick = () => {
                    try {
                        const savedData = JSON.parse(saved);
                        const capturedData = { blackCaptured: 0, whiteCaptured: 0 };

                        if (engine.loadGame(savedData, capturedData)) {
                            blackCapturedTotal = capturedData.blackCaptured;
                            whiteCapturedTotal = capturedData.whiteCaptured;
                            updateUI();
                            renderer.draw();
                            showNotification('🔄 自动存档已恢复！');
                            btn.remove();
                        }
                    } catch (err) {
                        alert('恢复失败：' + err.message);
                    }
                };

                document.body.appendChild(btn);
            }
        } catch (e) {
            console.error('Check autosave error:', e);
        }
    }

    // Periodic auto-save during gameplay (every 30 seconds)
    let autoSaveInterval = null;

    function startAutoSaveTimer() {
        if (!autoSaveInterval) {
            autoSaveInterval = setInterval(() => {
                const savedData = engine.saveGame({ blackCaptured: blackCapturedTotal, whiteCaptured: whiteCapturedTotal });
                try {
                    localStorage.setItem('goGameAutoSave', JSON.stringify(savedData));
                } catch (e) {}
            }, 30000);
        }
    }

    // Load saved progress and check for auto-save on startup
    loadSavedProgress();
    checkAutoSave();
    startAutoSaveTimer();

    // Initialize display
    updateUI();
});
