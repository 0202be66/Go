/**
 * Go Renderer - 主题化 + 局部重绘优化 + 落子/提子动画
 */

class GoRenderer {
    constructor(canvasId, engine) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.engine = engine;
        this.padding = 36;
        this.cellSize = 0;
        this.stoneRadius = 0;

        // 动画状态
        this.particles = [];
        this.stoneAnimations = []; // 落子入场动画 { idx, progress, color }
        this.lastFrame = 0;
        this._animFrameId = null;

        // 悬停位置（预览落子）
        this.hoverIdx = null;
        this.showCoords = true;

        // 主题响应
        window.addEventListener('themechange', () => this.draw());
        window.addEventListener('resize', () => this.resize());

        this.resize();
        this._startAnimLoop();
    }

    // ─────────────────────────────────────
    //  尺寸计算
    // ─────────────────────────────────────

    resize() {
        const boardContainer = this.canvas.parentElement;
        const maxSize = Math.min(
            boardContainer ? boardContainer.clientWidth : window.innerWidth * 0.95,
            window.innerHeight * 0.85,
            1100
        );
        const size = Math.max(maxSize, 400);
        this.canvas.width = size;
        this.canvas.height = size;
        this.cellSize = (size - this.padding * 2) / (this.engine.size - 1);
        this.stoneRadius = (this.cellSize / 2) * 0.92;
        this.draw();
    }

    // ─────────────────────────────────────
    //  动画循环
    // ─────────────────────────────────────

    _startAnimLoop() {
        const loop = (ts) => {
            const delta = ts - this.lastFrame;
            this.lastFrame = ts;

            let needRedraw = false;

            // 更新粒子
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.3; // gravity
                p.life -= 0.025;
                if (p.life <= 0) { this.particles.splice(i, 1); }
                needRedraw = true;
            }

            // 更新落子动画
            for (let i = this.stoneAnimations.length - 1; i >= 0; i--) {
                const anim = this.stoneAnimations[i];
                anim.progress = Math.min(1, anim.progress + delta / 150);
                if (anim.progress >= 1) { this.stoneAnimations.splice(i, 1); }
                needRedraw = true;
            }

            if (needRedraw) this.draw();

            this._animFrameId = requestAnimationFrame(loop);
        };
        this._animFrameId = requestAnimationFrame(loop);
    }

    // ─────────────────────────────────────
    //  公共接口
    // ─────────────────────────────────────

    /** 触发落子动画 */
    triggerStoneAnimation(idx, color) {
        this.stoneAnimations.push({ idx, color, progress: 0 });
    }

    /** 触发提子粒子效果 */
    addCaptureParticles(indices) {
        for (const idx of indices) {
            const [r, c] = this.engine.getCoords(idx);
            const x = this.padding + c * this.cellSize;
            const y = this.padding + r * this.cellSize;
            for (let i = 0; i < 8; i++) {
                const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
                const speed = 2 + Math.random() * 4;
                this.particles.push({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 2,
                    life: 1.0,
                    size: 2 + Math.random() * 3,
                    color: '#C8A96E'
                });
            }
        }
    }

    setHover(idx) {
        if (this.hoverIdx !== idx) {
            this.hoverIdx = idx;
            this.draw();
        }
    }

    // ─────────────────────────────────────
    //  主绘制
    // ─────────────────────────────────────

    draw() {
        const ctx = this.ctx;
        const size = this.engine.size;
        const p = this.padding;
        const cs = this.cellSize;

        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this._drawBoard(ctx, size, p, cs);
        this._drawGrid(ctx, size, p, cs);
        this._drawStarPoints(ctx, p, cs);
        if (this.showCoords) this._drawCoords(ctx, size, p, cs);
        this._drawStones(ctx, p, cs);
        this._drawLastMove(ctx, p, cs);
        this._drawHover(ctx, p, cs);
        this._drawParticles(ctx);
    }

    _getCSSVar(name) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    _drawBoard(ctx, size, p, cs) {
        const boardBg1 = this._getCSSVar('--board-bg') || '#C8A96E';
        const boardBg2 = this._getCSSVar('--board-bg2') || '#B5924A';
        const shadow = this._getCSSVar('--board-shadow') || 'rgba(0,0,0,0.4)';

        const boardW = (size - 1) * cs;

        // 外阴影
        ctx.shadowColor = shadow;
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 4;

        // 棋盘渐变
        const grad = ctx.createLinearGradient(p, p, p + boardW, p + boardW);
        grad.addColorStop(0, boardBg1);
        grad.addColorStop(1, boardBg2);
        ctx.fillStyle = grad;
        ctx.fillRect(p - 6, p - 6, boardW + 12, boardW + 12);

        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
    }

    _drawGrid(ctx, size, p, cs) {
        const lineColor = this._getCSSVar('--board-line') || '#5C3D1E';
        ctx.beginPath();
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 0.8;
        for (let i = 0; i < size; i++) {
            ctx.moveTo(p, p + i * cs);
            ctx.lineTo(p + (size - 1) * cs, p + i * cs);
            ctx.moveTo(p + i * cs, p);
            ctx.lineTo(p + i * cs, p + (size - 1) * cs);
        }
        ctx.stroke();
    }

    _drawStarPoints(ctx, p, cs) {
        const starColor = this._getCSSVar('--star-color') || '#4A2A0A';
        const hoshi = [3, 9, 15];
        ctx.fillStyle = starColor;
        for (const r of hoshi) {
            for (const c of hoshi) {
                ctx.beginPath();
                ctx.arc(p + c * cs, p + r * cs, Math.max(3, cs * 0.08), 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    _drawCoords(ctx, size, p, cs) {
        const textColor = this._getCSSVar('--text-muted') || '#8A7A6A';
        const cols = 'ABCDEFGHJKLMNOPQRST'; // 围棋标准（跳过 I）
        ctx.fillStyle = textColor;
        ctx.font = `${Math.max(9, cs * 0.28)}px "Noto Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < size; i++) {
            // 列标（字母）
            ctx.fillText(cols[i], p + i * cs, p - 18);
            ctx.fillText(cols[i], p + i * cs, p + (size - 1) * cs + 18);
            // 行标（数字，从底部到顶部）
            ctx.textAlign = 'right';
            ctx.fillText(String(size - i), p - 10, p + i * cs);
            ctx.textAlign = 'left';
            ctx.fillText(String(size - i), p + (size - 1) * cs + 10, p + i * cs);
            ctx.textAlign = 'center';
        }
    }

    _drawStones(ctx, p, cs) {
        const animMap = new Map();
        for (const anim of this.stoneAnimations) {
            animMap.set(anim.idx, anim.progress);
        }

        for (let i = 0; i < this.engine.board.length; i++) {
            const color = this.engine.board[i];
            if (color !== 0) {
                const scale = animMap.has(i) ? this._easeOut(animMap.get(i)) : 1;
                this._drawStone(ctx, i, color, p, cs, scale);
            }
        }
    }

    _easeOut(t) {
        // ease-out: 从 0.6 缩放到 1.0
        return 0.6 + 0.4 * (1 - Math.pow(1 - t, 3));
    }

    _drawStone(ctx, idx, color, p, cs, scale = 1) {
        const [r, c] = this.engine.getCoords(idx);
        const x = p + c * cs;
        const y = p + r * cs;
        const radius = this.stoneRadius * scale;

        const s1 = color === 1
            ? (this._getCSSVar('--stone-black1') || '#444')
            : (this._getCSSVar('--stone-white1') || '#F5F5F5');
        const s2 = color === 1
            ? (this._getCSSVar('--stone-black2') || '#000')
            : (this._getCSSVar('--stone-white2') || '#D0D0D0');

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);

        // 径向渐变（高光）
        const grad = ctx.createRadialGradient(
            x - radius * 0.3, y - radius * 0.3, radius * 0.05,
            x, y, radius
        );
        grad.addColorStop(0, s1);
        grad.addColorStop(1, s2);
        ctx.fillStyle = grad;

        // 阴影
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 3;

        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        // 白子描边
        if (color === 2) {
            ctx.strokeStyle = 'rgba(180,180,180,0.6)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
        }
        ctx.restore();
    }

    _drawLastMove(ctx, p, cs) {
        if (this.engine.lastMove === null) return;
        const [r, c] = this.engine.getCoords(this.engine.lastMove);
        const x = p + c * cs;
        const y = p + r * cs;
        const markerColor = this._getCSSVar('--last-move-color') || 'rgba(220,50,50,0.8)';

        ctx.beginPath();
        ctx.arc(x, y, Math.max(3, this.stoneRadius * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = markerColor;
        ctx.fill();
    }

    _drawHover(ctx, p, cs) {
        if (this.hoverIdx === null) return;
        if (this.engine.board[this.hoverIdx] !== 0) return;

        const [r, c] = this.engine.getCoords(this.hoverIdx);
        const x = p + c * cs;
        const y = p + r * cs;
        const color = this.engine.currentPlayer;
        const hlColor = this._getCSSVar('--highlight') || 'rgba(255,215,100,0.3)';

        // 十字辅助线
        ctx.save();
        ctx.strokeStyle = hlColor;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x, p);
        ctx.lineTo(x, p + (this.engine.size - 1) * cs);
        ctx.moveTo(p, y);
        ctx.lineTo(p + (this.engine.size - 1) * cs, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 半透明预览棋子
        const s1 = color === 1 ? '#444' : '#F5F5F5';
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(x, y, this.stoneRadius, 0, Math.PI * 2);
        ctx.fillStyle = s1;
        ctx.fill();
        ctx.restore();
    }

    _drawParticles(ctx) {
        for (const p of this.particles) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
            ctx.restore();
        }
    }

    // ─────────────────────────────────────
    //  坐标计算
    // ─────────────────────────────────────

    getBoardIndexFromClick(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        const x = (clientX - rect.left) * scaleX;
        const y = (clientY - rect.top) * scaleY;
        const p = this.padding;
        const cs = this.cellSize;

        if (x < p - cs * 0.5 || x > p + (this.engine.size - 1) * cs + cs * 0.5 ||
            y < p - cs * 0.5 || y > p + (this.engine.size - 1) * cs + cs * 0.5) {
            return null;
        }

        const c = Math.round((x - p) / cs);
        const r = Math.round((y - p) / cs);

        if (r >= 0 && r < this.engine.size && c >= 0 && c < this.engine.size) {
            return this.engine.getIdx(r, c);
        }
        return null;
    }
}

window.GoRenderer = GoRenderer;
