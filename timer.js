/**
 * Timer Module - 双方独立倒计时
 */

class GoTimer {
    constructor(options = {}) {
        this.timeLimit = options.timeLimit || 600; // 默认 10 分钟（秒）
        this.times = { 1: this.timeLimit, 2: this.timeLimit }; // 黑=1, 白=2
        this.activePlayer = null;
        this.intervalId = null;
        this.enabled = false;
        this.onTick = options.onTick || null;   // (player, remaining) => void
        this.onTimeout = options.onTimeout || null; // (player) => void
    }

    /** 启用/禁用计时器 */
    setEnabled(enabled) {
        this.enabled = enabled;
        if (!enabled) this.stop();
    }

    /** 设置时间限制（秒），并重置 */
    setTimeLimit(seconds) {
        this.timeLimit = seconds;
        this.reset();
    }

    /** 开始某方计时 */
    start(player) {
        if (!this.enabled) return;
        this.stop();
        this.activePlayer = player;
        this.intervalId = setInterval(() => {
            this.times[player]--;
            if (this.onTick) this.onTick(player, this.times[player]);
            if (this.times[player] <= 0) {
                this.times[player] = 0;
                this.stop();
                if (this.onTimeout) this.onTimeout(player);
            }
        }, 1000);
    }

    /** 暂停计时 */
    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        this.activePlayer = null;
    }

    /** 重置所有时间 */
    reset() {
        this.stop();
        this.times = { 1: this.timeLimit, 2: this.timeLimit };
    }

    /** 获取某方剩余时间（格式化字符串） */
    getTimeStr(player) {
        const t = this.times[player] || 0;
        const m = Math.floor(t / 60);
        const s = t % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    /** 获取某方剩余秒数 */
    getRemaining(player) {
        return this.times[player] || 0;
    }

    /** 保存状态 */
    save() {
        return { times: { ...this.times }, timeLimit: this.timeLimit, enabled: this.enabled };
    }

    /** 恢复状态 */
    load(data) {
        if (!data) return;
        this.timeLimit = data.timeLimit || this.timeLimit;
        this.times = data.times || { 1: this.timeLimit, 2: this.timeLimit };
        this.enabled = data.enabled || false;
    }
}

window.GoTimer = GoTimer;
