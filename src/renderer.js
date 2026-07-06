// renderer.js — Canvas 2D 渲染：网格、蛇（平滑插值 + 辉光）、食物（脉动）

import { GRID_COLS, GRID_ROWS, COLORS } from './config.js';

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cell = 0;
    this.resize();
  }

  // 根据容器尺寸与设备像素比适配画布，避免模糊
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(1, Math.round(rect.width));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(size * this.dpr);
    this.canvas.height = Math.round(size * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.cssSize = size;
    this.cell = size / GRID_COLS;
  }

  clear() {
    const { ctx, cssSize } = this;
    ctx.fillStyle = COLORS.boardBg;
    ctx.fillRect(0, 0, cssSize, cssSize);
  }

  drawGrid() {
    const { ctx, cell } = this;
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_COLS; i++) {
      const p = Math.round(i * cell) + 0.5;
      ctx.strokeStyle = i % 5 === 0 ? COLORS.gridLineMajor : COLORS.gridLine;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, GRID_ROWS * cell);
      ctx.stroke();
    }
    for (let j = 0; j <= GRID_ROWS; j++) {
      const p = Math.round(j * cell) + 0.5;
      ctx.strokeStyle = j % 5 === 0 ? COLORS.gridLineMajor : COLORS.gridLine;
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(GRID_COLS * cell, p);
      ctx.stroke();
    }
  }

  _roundRect(x, y, w, h, r) {
    const ctx = this.ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  drawFood(food, time) {
    if (!food.position) return;
    const { ctx, cell } = this;
    const cx = (food.position.x + 0.5) * cell;
    const cy = (food.position.y + 0.5) * cell;
    const pulse = 0.5 + 0.5 * Math.sin(time / 220); // 0..1 脉动
    const radius = cell * (0.3 + pulse * 0.08);

    ctx.save();
    ctx.shadowColor = COLORS.foodGlow;
    ctx.shadowBlur = 16 + pulse * 12;

    const grad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius);
    grad.addColorStop(0, COLORS.foodCore);
    grad.addColorStop(1, COLORS.food);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 渲染蛇，支持上一步到当前步之间的线性插值，使移动顺滑
   * @param {Snake} snake
   * @param {number} t 0..1 插值进度
   * @param {{x:number,y:number}} direction 当前移动方向（用于蛇头朝向眼睛）
   */
  drawSnake(snake, t, direction) {
    const { ctx, cell } = this;
    const body = snake.body;
    const prev = snake.prevBody;
    const lerp = (a, b) => a + (b - a) * t;
    const gap = Math.max(1, cell * 0.12);

    ctx.save();
    ctx.shadowColor = COLORS.snakeGlow;
    ctx.shadowBlur = 12;

    // 从尾到头绘制，保证蛇头叠在最上层
    for (let i = body.length - 1; i >= 0; i--) {
      const cur = body[i];
      const from = prev[Math.min(i, prev.length - 1)];
      const gx = lerp(from.x, cur.x);
      const gy = lerp(from.y, cur.y);

      const x = gx * cell + gap / 2;
      const y = gy * cell + gap / 2;
      const w = cell - gap;
      const h = cell - gap;

      if (i === 0) {
        ctx.fillStyle = COLORS.snakeHead;
      } else {
        ctx.fillStyle = i % 2 === 0 ? COLORS.snakeBody : COLORS.snakeBodyAlt;
      }
      this._roundRect(x, y, w, h, cell * 0.32);
      ctx.fill();

      if (i === 0) this._drawEyes(gx, gy, direction);
    }
    ctx.restore();
  }

  _drawEyes(gx, gy, dir) {
    const { ctx, cell } = this;
    const cx = (gx + 0.5) * cell;
    const cy = (gy + 0.5) * cell;
    const off = cell * 0.18;
    const r = Math.max(1.4, cell * 0.07);

    // 垂直于移动方向布置双眼
    const perp = { x: -dir.y, y: dir.x };
    const fwd = { x: dir.x, y: dir.y };
    const eyeFwd = cell * 0.12;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.eye;
    for (const s of [-1, 1]) {
      const ex = cx + perp.x * off * s + fwd.x * eyeFwd;
      const ey = cy + perp.y * off * s + fwd.y * eyeFwd;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 整帧渲染
   * @param {{snake:Snake, food:Food, t:number, time:number}} state
   */
  render({ snake, food, t, time }) {
    this.clear();
    this.drawGrid();
    this.drawFood(food, time);
    this.drawSnake(snake, t, snake.direction);
  }
}
