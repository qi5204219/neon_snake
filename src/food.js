// food.js — 食物：在空闲格随机生成（保证不与蛇身重叠）

import { GRID_COLS, GRID_ROWS } from './config.js';

export class Food {
  constructor() {
    this.position = null; // {x, y} 或 null（无空格时）
  }

  /**
   * 在蛇身之外的空闲格随机生成食物
   * @param {Snake} snake
   * @returns {boolean} 是否成功生成（false 表示棋盘已满 -> 通关）
   */
  spawn(snake) {
    const free = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (!snake.occupies(x, y)) free.push({ x, y });
      }
    }
    if (free.length === 0) {
      this.position = null;
      return false;
    }
    this.position = free[Math.floor(Math.random() * free.length)];
    return true;
  }

  isAt(x, y) {
    return this.position !== null && this.position.x === x && this.position.y === y;
  }
}
