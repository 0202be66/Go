/**
 * Go Renderer - Enhanced with Animations and Sound
 */

class GoRenderer {
    constructor(canvasId, engine) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.engine = engine;
        this.padding = 40;
        this.cellSize = 0;
        this.stoneRadius = 0;

        // Animation state
        this.particles = []; // For captured stones animation
        this.lastCaptureTime = 0;

        // Audio Context for procedural sound (no external files needed)
        this.audioCtx = null;

        window.addEventListener('resize', () => this.resize());
        this.resize();
        this.animate(); // Start animation loop
    }

    initAudio() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    // Procedural Sound: Stone placement
    playSound(type) {
        this.initAudio();
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        if (type === 'place') {
            // A short, percussive "clack"
            osc.type = 'sine';
            osc.frequency.setValueAtTime(150, this.audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(40, this.audioCtx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.1);
            osc.start();
            osc.stop(this.audioCtx.currentTime + 0.1);
        } else if (type === 'capture') {
            // A slightly higher "pop" sound
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(400, this.audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(200, this.audioCtx.currentTime + 0.2);
            gain.gain.setValueAtTime(0.2, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.2);
            osc.start();
            osc.stop(this.audioCtx.currentTime + 0.2);
        }
    }

    resize() {
        const containerWidth = Math.min(window.innerWidth * 0.95, 800);
        const containerHeight = window.innerHeight * 0.7;
        const size = Math.min(containerWidth, containerHeight);
        this.canvas.width = size;
        this.canvas.height = size;
        this.cellSize = (size - this.padding * 2) / (this.engine.size - 1);
        this.stoneRadius = (this.cellSize / 2) * 0.9;
        this.draw();
    }

    // Add particles for captured stones
    addCaptureParticles(indices) {
        for (const idx of indices) {
            const [r, c] = this.engine.getCoords(idx);
            const x = this.padding + c * this.cellSize;
            const y = this.padding + r * this.cellSize;
            // Create 5 particles per stone
            for (let i = 0; i < 5; i++) {
                this.particles.push({
                    x, y,
                    vx: (Math.random() - 0.5) * 10,
                    vy: (Math.random() - 0.5) * 10,
                    life: 1.0,
                    color: this.engine.board[idx] === 1 ? '#000' : '#fff'
                });
            }
        }
    }

    animate() {
        this.draw();
        // Update particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.02;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        requestAnimationFrame(() => this.animate());
    }

    draw() {
        const ctx = this.ctx;
        const size = this.engine.size;
        const p = this.padding;
        const cs = this.cellSize;

        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 1. Draw Board
        ctx.fillStyle = '#e3c18d';
        ctx.fillRect(p, p, (size - 1) * cs, (size - 1) * cs);

        // 2. Grid Lines
        ctx.beginPath();
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        for (let i = 0; i < size; i++) {
            ctx.moveTo(p, p + i * cs);
            ctx.lineTo(p + (size - 1) * cs, p + i * cs);
            ctx.moveTo(p + i * cs, p);
            ctx.lineTo(p + i * cs, p + (size - 1) * cs);
        }
        ctx.stroke();

        // 3. Star Points
        const hoshiPoints = [3, 9, 15];
        ctx.fillStyle = '#333';
        for (let r of hoshiPoints) {
            for (let c of hoshiPoints) {
                if ((r === 3 && c === 3) || (r === 3 && c === 9) || (r === 3 && c === 15) ||
                    (r === 9 && c === 3) || (r === 9 && c === 9) || (r === 9 && c === 15) ||
                    (r === 15 && c === 3) || (r === 15 && c === 9) || (r === 15 && c === 15)) {
                    ctx.beginPath();
                    ctx.arc(p + c * cs, p + r * cs, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        // 4. Draw Stones
        for (let i = 0; i < this.engine.board.length; i++) {
            const color = this.engine.board[i];
            if (color !== 0) this.drawStone(i, color);
        }

        // 5. Draw Last Move Indicator
        if (this.engine.lastMove !== null) {
            const [r, c] = this.engine.getCoords(this.engine.lastMove);
            ctx.beginPath();
            ctx.fillStyle = 'rgba(255, 0, 0, 0.4)';
            ctx.arc(p + c * cs, p + r * cs, 5, 0, Math.PI * 2);
            ctx.fill();
        }

        // 6. Draw Particles (Captured stones effect)
        for (const part of this.particles) {
            ctx.globalAlpha = part.life;
            ctx.fillStyle = part.color;
            ctx.beginPath();
            ctx.arc(part.x, part.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1.0;
    }

    drawStone(idx, color) {
        const [r, c] = this.engine.getCoords(idx);
        const x = this.padding + c * this.cellSize;
        const y = this.padding + r * this.cellSize;
        const ctx = this.ctx;

        ctx.beginPath();
        ctx.arc(x, y, this.stoneRadius, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(x - this.stoneRadius/3, y - this.stoneRadius/3, this.stoneRadius/10, x, y, this.stoneRadius);

        if (color === 1) {
            grad.addColorStop(0, '#555');
            grad.addColorStop(1, '#000');
        } else {
            grad.addColorStop(0, '#fff');
            grad.addColorStop(1, '#ccc');
        }

        ctx.fillStyle = grad;
        ctx.shadowBlur = 4;
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    getBoardIndexFromClick(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        // 使用相对于 canvas 的坐标，并考虑滚动位置
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const p = this.padding;
        const cs = this.cellSize;

        // 检查是否点击在棋盘范围内
        if (x < p || x > p + (this.engine.size - 1) * cs || y < p || y > p + (this.engine.size - 1) * cs) {
            return null;
        }

        // 计算最近的交叉点索引
        const c = Math.round((x - p) / cs);
        const r = Math.round((y - p) / cs);

        if (r >= 0 && r < this.engine.size && c >= 0 && c < this.engine.size) {
            return this.engine.getIdx(r, c);
        }
        return null;
    }
}

window.GoRenderer = GoRenderer;
