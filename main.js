/**
 * Main Application Controller
 * 整合 Engine + Renderer + AI Worker + Timer + Audio + Theme + Territory + SGF
 */

document.addEventListener('DOMContentLoaded', () => {
    let BOARD_SIZE = 19;

    // ─────────────────────────────────────
    //  模块初始化
    // ─────────────────────────────────────
    const engine   = new GoEngine(BOARD_SIZE);
    const renderer = new GoRenderer('go-board', engine);
    const audio    = new GoAudio();
    const theme    = new ThemeManager();
    const timer    = new GoTimer({
        timeLimit: 600,
        onTick:    (player, remaining) => updateTimerDisplay(player, remaining),
        onTimeout: (player) => handleTimeout(player)
    });
    const territory = new TerritoryEstimator(engine);
    const sgf       = new SGFExporter(engine);

    // AI Worker
    let aiWorker = null;
    let workerReqId = 0;
    let pendingWorkerReq = null;

    try {
        aiWorker = new Worker('ai-worker.js');
        aiWorker.onmessage = (e) => {
            const { requestId, bestMove, success } = e.data;
            if (pendingWorkerReq && pendingWorkerReq.id === requestId) {
                pendingWorkerReq = null;
                if (success && bestMove !== null) {
                    handleMove(bestMove, true);
                }
                setAIThinking(false);
            }
        };
        aiWorker.onerror = () => {
            aiWorker = null;
        };
    } catch (e) {
        aiWorker = null;
    }

    // 主线程 AI（Worker 不可用时的降级方案）
    let mainThreadAI = new GoAI(engine, 5);

    // ─────────────────────────────────────
    //  DOM 引用
    // ─────────────────────────────────────
    const canvas             = document.getElementById('go-board');
    const blackScoreEl       = document.getElementById('black-score');
    const whiteScoreEl       = document.getElementById('white-score');
    const blackTimerEl       = document.getElementById('black-timer');
    const whiteTimerEl       = document.getElementById('white-timer');
    const passBtn            = document.getElementById('pass-btn');
    const resignBtn          = document.getElementById('resign-btn');
    const undoBtn            = document.getElementById('undo-btn');
    const resetBtn           = document.getElementById('reset-btn');
    const saveBtn            = document.getElementById('save-btn');
    const loadBtn            = document.getElementById('load-btn');
    const sizeSelect         = document.getElementById('size-select');
    const difficultySelect   = document.getElementById('difficulty-select');
    const modeSelect         = document.getElementById('mode-select');
    const exportSgfBtn       = document.getElementById('export-sgf-btn');
    const territoryBlackEl   = document.getElementById('territory-black');
    const territoryWhiteEl   = document.getElementById('territory-white');
    const territoryResultEl  = document.getElementById('territory-result');
    const timerToggle        = document.getElementById('timer-toggle');
    const timerLimitSelect   = document.getElementById('timer-limit-select');
    const audioToggle        = document.getElementById('audio-toggle');
    const currentTitleEl     = document.getElementById('current-title');
    const nextTitleProgressEl= document.getElementById('next-title-progress');
    const statTotalEl        = document.getElementById('stat-total');
    const statWinrateEl      = document.getElementById('stat-winrate');
    const statStreakEl       = document.getElementById('stat-streak');
    const currentPlayerEl    = document.getElementById('current-player-indicator');
    const aiThinkingEl       = document.getElementById('ai-thinking');

    // 棋谱回放控件
    const replayPanel        = document.getElementById('replay-panel');
    const replayPrevBtn      = document.getElementById('replay-prev');
    const replayNextBtn      = document.getElementById('replay-next');
    const replayPlayBtn      = document.getElementById('replay-play');
    const replaySlider       = document.getElementById('replay-slider');
    const replayStepEl       = document.getElementById('replay-step');

    // ─────────────────────────────────────
    //  游戏状态
    // ─────────────────────────────────────
    let consecutivePasses = 0;
    let gameActive = true;

    // 回放状态
    let replayMode = false;
    let replayMoves = [];
    let replayIndex = 0;
    let replayIntervalId = null;

    // ─────────────────────────────────────
    //  主题切换
    // ─────────────────────────────────────
    document.querySelectorAll('.theme-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            theme.apply(btn.dataset.theme);
            document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
    // 初始化激活状态
    const activeThemeBtn = document.querySelector(`.theme-btn[data-theme="${theme.getCurrent()}"]`);
    if (activeThemeBtn) activeThemeBtn.classList.add('active');

    // ─────────────────────────────────────
    //  音效开关
    // ─────────────────────────────────────
    if (audioToggle) {
        audioToggle.addEventListener('click', () => {
            const enabled = audioToggle.classList.toggle('off');
            audio.setEnabled(!audioToggle.classList.contains('off'));
            audioToggle.title = audioToggle.classList.contains('off') ? '音效已关闭' : '音效已开启';
        });
    }

    // ─────────────────────────────────────
    //  计时器控制
    // ─────────────────────────────────────
    if (timerToggle) {
        timerToggle.addEventListener('change', () => {
            timer.setEnabled(timerToggle.checked);
            updateTimerDisplay(1, timer.getRemaining(1));
            updateTimerDisplay(2, timer.getRemaining(2));
        });
    }

    if (timerLimitSelect) {
        timerLimitSelect.addEventListener('change', () => {
            const seconds = parseInt(timerLimitSelect.value, 10);
            timer.setTimeLimit(seconds);
            updateTimerDisplay(1, timer.getRemaining(1));
            updateTimerDisplay(2, timer.getRemaining(2));
        });
    }

    // ─────────────────────────────────────
    //  棋盘尺寸切换
    // ─────────────────────────────────────
    if (sizeSelect) {
        sizeSelect.addEventListener('change', () => {
            BOARD_SIZE = parseInt(sizeSelect.value, 10);
            engine.size = BOARD_SIZE;
            engine.reset();
            renderer.resize();
            renderer.draw();
            resetTimer();
            updateTerritory();
        });
    }

    // ─────────────────────────────────────
    //  AI 难度切换（1-10 级）
    // ─────────────────────────────────────
    if (difficultySelect) {
        difficultySelect.addEventListener('change', () => {
            const level = parseInt(difficultySelect.value, 10);
            mainThreadAI.setDifficulty(level);
        });
    }

    // ─────────────────────────────────────
    //  SGF 导出
    // ─────────────────────────────────────
    if (exportSgfBtn) {
        exportSgfBtn.addEventListener('click', () => {
            const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            sgf.download(`go-game-${timestamp}.sgf`);
        });
    }

    function updateTimerDisplay(player, remaining) {
        const el = player === 1 ? blackTimerEl : whiteTimerEl;
        if (!el) return;
        el.textContent = timer.getTimeStr(player);
        const dangerClass = 'timer-danger';
        if (remaining <= 30 && timer.enabled) {
            el.classList.add(dangerClass);
        } else {
            el.classList.remove(dangerClass);
        }
    }

    function handleTimeout(player) {
        gameActive = false;
        const winner = player === 1 ? '白棋' : '黑棋';
        audio.playLose();
        showResultModal(
            `⏰ ${winner} 超时获胜！`,
            `${player === 1 ? '黑棋' : '白棋'} 计时超时`
        );
        if (player === 1) {
            engine.recordLoss(); // 黑棋（玩家）超时
        } else {
            engine.recordWin();
        }
        updateUI();
        autoSaveProgress();
    }

    // ─────────────────────────────────────
    //  棋盘交互
    // ─────────────────────────────────────
    canvas.addEventListener('mousemove', (e) => {
        if (replayMode) return;
        const idx = renderer.getBoardIndexFromClick(e.clientX, e.clientY);
        renderer.setHover(idx);
    });

    canvas.addEventListener('mouseleave', () => {
        renderer.setHover(null);
    });

    canvas.addEventListener('click', (e) => {
        if (replayMode || !gameActive) return;
        const idx = renderer.getBoardIndexFromClick(e.clientX, e.clientY);
        if (idx !== null) handleMove(idx, false);
    });

    // 触摸支持
    canvas.addEventListener('touchend', (e) => {
        if (replayMode || !gameActive) return;
        e.preventDefault();
        const touch = e.changedTouches[0];
        const idx = renderer.getBoardIndexFromClick(touch.clientX, touch.clientY);
        if (idx !== null) handleMove(idx, false);
    }, { passive: false });

    // ─────────────────────────────────────
    //  落子处理
    // ─────────────────────────────────────
    function handleMove(idx, isAI = false) {
        if (!gameActive) return;

        // 双人模式下不触发 AI
        const mode = engine.gameMode;

        const result = engine.makeMove(idx);

        if (result.success) {
            consecutivePasses = 0;
            renderer.triggerStoneAnimation(idx, result.playerColor);
            audio.playPlace();

            if (result.capturedCount > 0) {
                audio.playCapture();
                renderer.addCaptureParticles(result.capturedIndices);
                if (result.capturedCount >= 3) showNotification('✨ 精妙一击！提子 ' + result.capturedCount + ' 枚');
            }

            updateUI();
            renderer.draw();
            updateTerritory();

            // 切换计时器
            if (timer.enabled) {
                timer.start(engine.currentPlayer);
            }

            // 下一步是 AI 回合
            if (mode === 'vs-ai' && engine.currentPlayer === 2 && !isAI) {
                setAIThinking(true);
                scheduleAIMove();
            }
        } else {
            showNotification(`⚠️ ${result.reason}`);
        }
    }

    function scheduleAIMove() {
        setTimeout(() => {
            const level = difficultySelect ? parseInt(difficultySelect.value, 10) : 5;
            if (aiWorker) {
                const reqId = ++workerReqId;
                pendingWorkerReq = { id: reqId };
                aiWorker.postMessage({
                    board: [...engine.board],
                    size: engine.size,
                    currentPlayer: engine.currentPlayer,
                    level,
                    requestId: reqId
                });
            } else {
                // 主线程降级
                const bestMove = mainThreadAI.getBestMove();
                if (bestMove !== null) handleMove(bestMove, true);
                setAIThinking(false);
            }
        }, 400);
    }

    function setAIThinking(thinking) {
        if (aiThinkingEl) {
            aiThinkingEl.style.display = thinking ? 'flex' : 'none';
        }
        canvas.style.pointerEvents = thinking ? 'none' : '';
    }

    // ─────────────────────────────────────
    //  游戏模式切换
    // ─────────────────────────────────────
    if (modeSelect) {
        modeSelect.addEventListener('change', () => {
            engine.gameMode = modeSelect.value;
            resetGame();
            showNotification(modeSelect.value === 'vs-ai' ? '🤖 人机对战模式' : '👥 双人对战模式');
        });
    }



    // ─────────────────────────────────────
    //  控制按钮
    // ─────────────────────────────────────
    if (passBtn) {
        passBtn.addEventListener('click', () => {
            if (!gameActive || replayMode) return;
            audio.playPass();
            engine.pass();
            consecutivePasses++;

            updateUI();
            renderer.draw();

            if (consecutivePasses >= 2) {
                endGameByScore();
                return;
            }

            if (timer.enabled) timer.start(engine.currentPlayer);

            if (engine.gameMode === 'vs-ai' && engine.currentPlayer === 2) {
                setAIThinking(true);
                scheduleAIMove();
            }
        });
    }

    if (resignBtn) {
        resignBtn.addEventListener('click', () => {
            if (!gameActive || replayMode) return;
            const winner = engine.currentPlayer === 1 ? '白棋' : '黑棋';
            if (engine.gameMode === 'vs-ai') {
                if (engine.currentPlayer === 1) {
                    engine.recordLoss();
                    audio.playLose();
                } else {
                    engine.recordWin();
                    audio.playWin();
                }
            }
            gameActive = false;
            timer.stop();
            updateUI();
            autoSaveProgress();
            showResultModal(`${winner} 获胜！`, '对方认输');
        });
    }

    if (undoBtn) {
        undoBtn.addEventListener('click', () => {
            if (replayMode) return;
            const mode = engine.gameMode;
            // 人机模式下同时悔回 AI 的落子
            if (mode === 'vs-ai' && engine.currentPlayer === 1) {
                engine.undo();
            }
            const result = engine.undo();
            if (result && result.success) {
                renderer.draw();
                updateUI();
                updateTerritory();
                if (timer.enabled) timer.start(engine.currentPlayer);
            } else {
                showNotification(result?.reason || '已经是初始状态，无法悔棋');
            }
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', resetGame);
    }

    // ─────────────────────────────────────
    //  存档 / 读档
    // ─────────────────────────────────────
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const data = engine.saveGame();
            data._timerState = timer.save();
            const json = JSON.stringify(data);

            try {
                localStorage.setItem('goGameAutoSave', json);
            } catch (e) {}

            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `围棋存档_${new Date().toISOString().slice(0,19).replace(/:/g,'-')}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showNotification('💾 游戏已保存！');
        });
    }

    if (loadBtn) {
        loadBtn.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                    try {
                        const data = JSON.parse(ev.target.result);
                        if (engine.loadGame(data)) {
                            if (data._timerState) timer.load(data._timerState);
                            gameActive = true;
                            consecutivePasses = 0;
                            updateUI();
                            renderer.draw();
                            updateTerritory();
                            showNotification('📂 存档已加载！');
                        } else {
                            showNotification('⚠️ 存档格式错误！');
                        }
                    } catch (err) {
                        showNotification('⚠️ 读取失败：' + err.message);
                    }
                };
                reader.readAsText(file);
            };
            input.click();
        });
    }

    // ─────────────────────────────────────
    //  棋谱回放
    // ─────────────────────────────────────
    function enterReplay() {
        replayMoves = engine.getMoveRecord();
        if (replayMoves.length === 0) {
            showNotification('暂无棋谱可回放');
            return;
        }
        replayMode = true;
        replayIndex = 0;
        if (replaySlider) {
            replaySlider.max = replayMoves.length;
            replaySlider.value = 0;
        }
        if (replayPanel) replayPanel.style.display = 'flex';
        // 重建引擎到初始状态
        engine.reset();
        updateUI();
        renderer.draw();
        updateReplayStep();
    }

    function exitReplay() {
        replayMode = false;
        stopReplayAuto();
        if (replayPanel) replayPanel.style.display = 'none';
        engine.reset();
        updateUI();
        renderer.draw();
    }

    function replayTo(targetIndex) {
        engine.reset();
        for (let i = 0; i < targetIndex; i++) {
            const move = replayMoves[i];
            if (move.isPass) {
                engine.pass();
            } else {
                engine.makeMove(move.idx);
            }
        }
        replayIndex = targetIndex;
        if (replaySlider) replaySlider.value = replayIndex;
        updateReplayStep();
        renderer.draw();
    }

    function updateReplayStep() {
        if (replayStepEl) {
            replayStepEl.textContent = `${replayIndex} / ${replayMoves.length}`;
        }
    }

    function stopReplayAuto() {
        if (replayIntervalId) {
            clearInterval(replayIntervalId);
            replayIntervalId = null;
            if (replayPlayBtn) replayPlayBtn.textContent = '▶';
        }
    }

    if (replayPrevBtn) {
        replayPrevBtn.addEventListener('click', () => {
            stopReplayAuto();
            replayTo(Math.max(0, replayIndex - 1));
        });
    }

    if (replayNextBtn) {
        replayNextBtn.addEventListener('click', () => {
            stopReplayAuto();
            replayTo(Math.min(replayMoves.length, replayIndex + 1));
        });
    }

    if (replayPlayBtn) {
        replayPlayBtn.addEventListener('click', () => {
            if (replayIntervalId) {
                stopReplayAuto();
            } else {
                replayPlayBtn.textContent = '⏸';
                replayIntervalId = setInterval(() => {
                    if (replayIndex >= replayMoves.length) {
                        stopReplayAuto();
                        return;
                    }
                    replayTo(replayIndex + 1);
                }, 600);
            }
        });
    }

    if (replaySlider) {
        replaySlider.addEventListener('input', () => {
            stopReplayAuto();
            replayTo(parseInt(replaySlider.value, 10));
        });
    }

    document.getElementById('replay-btn')?.addEventListener('click', () => {
        if (!replayMode) enterReplay();
        else exitReplay();
        document.getElementById('replay-btn').textContent = replayMode ? '退出回放' : '棋谱回放';
    });

    // ─────────────────────────────────────
    //  游戏结束
    // ─────────────────────────────────────
    function endGameByScore() {
        gameActive = false;
        timer.stop();
        const black = engine.blackCaptures;
        const white = engine.whiteCaptures;

        let winnerText, summary;
        if (black > white) {
            winnerText = '🏆 黑棋获胜！';
            summary = `黑棋提子 ${black} vs 白棋提子 ${white}`;
            if (engine.gameMode === 'vs-ai') engine.recordWin();
            audio.playWin();
        } else if (white > black) {
            winnerText = '🏆 白棋获胜！';
            summary = `白棋提子 ${white} vs 黑棋提子 ${black}`;
            if (engine.gameMode === 'vs-ai') engine.recordLoss();
            audio.playLose();
        } else {
            winnerText = '🤝 平局！';
            summary = `双方各提 ${black} 子`;
        }

        updateUI();
        autoSaveProgress();
        showResultModal(winnerText, summary);
    }

    function resetGame() {
        if (pendingWorkerReq) pendingWorkerReq = null;
        setAIThinking(false);
        exitReplay();
        engine.reset();
        timer.reset();
        consecutivePasses = 0;
        gameActive = true;
        updateUI();
        renderer.draw();
        updateTerritory();
        if (timer.enabled) timer.start(1);
    }

    function resetTimer() {
        timer.reset();
        if (timer.enabled) {
            timer.start(1);
        }
    }

    // ─────────────────────────────────────
    //  UI 更新
    // ─────────────────────────────────────
    function updateUI() {
        // 提子数
        if (blackScoreEl) blackScoreEl.textContent = engine.blackCaptures;
        if (whiteScoreEl) whiteScoreEl.textContent = engine.whiteCaptures;

        // 计时器显示
        updateTimerDisplay(1, timer.getRemaining(1));
        updateTimerDisplay(2, timer.getRemaining(2));

        // 当前落子方
        if (currentPlayerEl) {
            currentPlayerEl.textContent = engine.currentPlayer === 1 ? '⚫ 黑棋落子' : '⚪ 白棋落子';
            currentPlayerEl.dataset.player = engine.currentPlayer;
        }

        // 称号
        if (currentTitleEl) currentTitleEl.textContent = engine.getCurrentTitle();
        if (nextTitleProgressEl) {
            const info = engine.getNextTitleInfo();
            if (info.title) {
                const need = info.required - info.currentStreak;
                nextTitleProgressEl.textContent = `再连胜 ${need} 局解锁「${info.title}」`;
            } else {
                nextTitleProgressEl.textContent = '已达最高称号 🎖️';
            }
        }

        // 统计
        if (statTotalEl)   statTotalEl.textContent   = engine.stats.totalGames;
        if (statWinrateEl) {
            const wr = engine.stats.totalGames > 0
                ? Math.round((engine.stats.wins / engine.stats.totalGames) * 100) : 0;
            statWinrateEl.textContent = `${wr}%`;
        }
        if (statStreakEl) statStreakEl.textContent = engine.stats.winStreak;
    }

    // ─────────────────────────────────────
    //  形势判断更新
    // ─────────────────────────────────────
    function updateTerritory() {
        if (!territoryBlackEl || !territoryWhiteEl || !territoryResultEl) return;

        const est = territory.estimate();
        territoryBlackEl.textContent = est.finalBlack.toFixed(1);
        territoryWhiteEl.textContent = est.finalWhite.toFixed(1);
        territoryResultEl.textContent = territory.getEstimateText();
    }

    // ─────────────────────────────────────
    //  通知
    // ─────────────────────────────────────
    function showNotification(message, duration = 2200) {
        // 移除旧通知
        document.querySelectorAll('.go-notification').forEach(n => n.remove());

        const el = document.createElement('div');
        el.className = 'go-notification';
        el.textContent = message;
        document.body.appendChild(el);
        setTimeout(() => el.classList.add('show'), 10);
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 400);
        }, duration);
    }

    // ─────────────────────────────────────
    //  结果弹窗
    // ─────────────────────────────────────
    function showResultModal(winnerText, summary) {
        const overlay    = document.getElementById('modal-overlay');
        const winnerEl   = document.getElementById('winner-text');
        const summaryEl  = document.getElementById('game-summary');
        const titleInfo  = document.getElementById('modal-title-info');

        if (!overlay) return;

        if (winnerEl) winnerEl.textContent = winnerText;
        if (summaryEl) summaryEl.textContent = summary;

        if (titleInfo) {
            const title = engine.getCurrentTitle();
            titleInfo.textContent = title !== '无名小卒' ? `当前称号：${title}` : '';
        }

        overlay.classList.remove('hidden');
    }

    document.getElementById('restart-modal-btn')?.addEventListener('click', () => {
        document.getElementById('modal-overlay')?.classList.add('hidden');
        resetGame();
    });

    document.getElementById('replay-modal-btn')?.addEventListener('click', () => {
        document.getElementById('modal-overlay')?.classList.add('hidden');
        enterReplay();
        document.getElementById('replay-btn').textContent = '退出回放';
    });

    // ─────────────────────────────────────
    //  自动存档
    // ─────────────────────────────────────
    function autoSaveProgress() {
        try {
            localStorage.setItem('goGameProgress', JSON.stringify(engine.saveProgress()));
        } catch (e) {}
    }

    function loadSavedProgress() {
        try {
            const saved = localStorage.getItem('goGameProgress');
            if (saved) engine.loadProgress(JSON.parse(saved));
        } catch (e) {}
    }

    function checkAutoSave() {
        try {
            const saved = localStorage.getItem('goGameAutoSave');
            if (!saved) return;
            const restoreBar = document.getElementById('restore-bar');
            if (restoreBar) {
                restoreBar.style.display = 'flex';
                document.getElementById('restore-autosave-btn')?.addEventListener('click', () => {
                    try {
                        const data = JSON.parse(saved);
                        if (engine.loadGame(data)) {
                            if (data._timerState) timer.load(data._timerState);
                            gameActive = true;
                            updateUI();
                            renderer.draw();
                            showNotification('🔄 自动存档已恢复！');
                            restoreBar.style.display = 'none';
                        }
                    } catch (err) {
                        showNotification('⚠️ 恢复失败：' + err.message);
                    }
                });
                document.getElementById('dismiss-restore-btn')?.addEventListener('click', () => {
                    restoreBar.style.display = 'none';
                });
            }
        } catch (e) {}
    }

    setInterval(() => {
        if (gameActive && !replayMode) {
            try {
                const data = engine.saveGame();
                data._timerState = timer.save();
                localStorage.setItem('goGameAutoSave', JSON.stringify(data));
            } catch (e) {}
        }
    }, 30000);

    // ─────────────────────────────────────
    //  初始化
    // ─────────────────────────────────────
    loadSavedProgress();
    checkAutoSave();
    updateUI();
    renderer.draw();
});
