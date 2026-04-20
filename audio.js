/**
 * Audio Module - Web Audio API 程序生成音效（无需外部文件）
 */

class GoAudio {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this._initOnInteraction();
    }

    _initOnInteraction() {
        const init = () => {
            if (!this.ctx) {
                try {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                } catch (e) {
                    console.warn('Web Audio API not supported');
                }
            }
        };
        document.addEventListener('click', init, { once: true });
        document.addEventListener('touchstart', init, { once: true });
    }

    _ensure() {
        if (!this.ctx) {
            try {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) { return false; }
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        return true;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
    }

    /** 落子音 - 木质碰撞感 */
    playPlace() {
        if (!this.enabled || !this._ensure()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;

        // 噪音层（碰撞质感）
        const bufferSize = ctx.sampleRate * 0.08;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.2));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        // 滤波：低通保留木质感
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(800, t);
        filter.frequency.exponentialRampToValueAtTime(200, t + 0.08);

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0.6, t);
        gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.08);

        noise.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(ctx.destination);
        noise.start(t);
        noise.stop(t + 0.1);

        // 额外低频冲击
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(120, t);
        osc.frequency.exponentialRampToValueAtTime(60, t + 0.08);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.4, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(g2);
        g2.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
    }

    /** 提子音 - 清脆弹出 */
    playCapture() {
        if (!this.enabled || !this._ensure()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;

        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600, t);
        osc.frequency.exponentialRampToValueAtTime(250, t + 0.15);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
    }

    /** 胜利音 - 上升和弦 */
    playWin() {
        if (!this.enabled || !this._ensure()) return;
        const ctx = this.ctx;
        const freqs = [523, 659, 784, 1047]; // C5 E5 G5 C6
        freqs.forEach((freq, i) => {
            const t = ctx.currentTime + i * 0.12;
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.25, t + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.6);
        });
    }

    /** 失败音 - 下沉音调 */
    playLose() {
        if (!this.enabled || !this._ensure()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.exponentialRampToValueAtTime(80, t + 0.5);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.7);
    }

    /** Pass 音 - 轻柔提示 */
    playPass() {
        if (!this.enabled || !this._ensure()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.linearRampToValueAtTime(480, t + 0.1);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
    }
}

window.GoAudio = GoAudio;
