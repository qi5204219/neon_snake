// snake.js — 蛇实体：身体队列、移动、增长、自撞检测（纯逻辑，不触碰 DOM）

import { GRID_COLS, GRID_ROWS, INITIAL_SNAKE_LENGTH, DIRECTIONS } from './config.js';

export class Snake {
  constructor() {
    this.reset();
  }

  reset() {
    const cx = Math.floor(GRID_COLS / 2);
    const cy = Math.floor(GRID_ROWS / 2);

    // 蛇头在前（index 0），初始水平朝右排列
    this.body = [];
    for (let i = 0; i < INITIAL_SNAKE_LENGTH; i++) {
      this.body.push({ x: cx - i, y: cy });
    }

    // 上一步身体快照（用于渲染插值），初始与当前一致
    this.prevBody = this.body.map((seg) => ({ ...seg }));

    this.direction = DIRECTIONS.right;
  }

  get head() {
    return this.body[0];
  }

  // 计算下一步蛇头位置（不修改状态），供碰撞预判使用
  nextHead(direction = this.direction) {
    return {
      x: this.head.x + direction.x,
      y: this.head.y + direction.y,
    };
  }

  /**
   * 推进一步
   * @param {{x:number,y:number}} direction 本步移动方向
   * @param {boolean} grow 是否增长（吃到食物）
   */
  move(direction, grow) {
    this.prevBody = this.body.map((seg) => ({ ...seg }));
    this.direction = direction;

    const newHead = { x: this.head.x + direction.x, y: this.head.y + direction.y };
    this.body.unshift(newHead);
    if (!grow) {
      this.body.pop();
    }
  }

  // 蛇头是否越界（撞墙）
  hitWall() {
    const h = this.head;
    return h.x < 0 || h.y < 0 || h.x >= GRID_COLS || h.y >= GRID_ROWS;
  }

  // 蛇头是否撞到自身（与除头以外的任意身体段重合）
  hitSelf() {
    const h = this.head;
    for (let i = 1; i < this.body.length; i++) {
      if (this.body[i].x === h.x && this.body[i].y === h.y) return true;
    }
    return false;
  }

  // 指定格是否被蛇身占据
  occupies(x, y) {
    return this.body.some((seg) => seg.x === x && seg.y === y);
  }

  get length() {
    return this.body.length;
  }
}
