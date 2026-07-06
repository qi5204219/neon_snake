// game.js — 游戏核心：状态机 + 固定步长主循环 + 计分 + 碰撞调度

import {
  SCREEN, DIRECTIONS, DIFFICULTIES, SCORE_PER_FOOD,
} from './config.js';
import { Snake } from './snake.js';
import { Food } from './food.js';

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const MAX_STEPS_PER_FRAME = 5; // 防止切回标签页后的“死亡螺旋”

export class Game {
  constructor({ renderer, audio, difficulty }) {
    this.renderer = renderer;
    this.audio = audio;

    this.snake = new Snake();
    this.food = new Food();

    this.setDifficulty(difficulty);

    this.state = SCREEN.MENU;
    this.score = 0;
    this.directionName = 'right';
    this.queue = [];

    this.accumulator = 0;
    this.lastTime = 0;
    this.rafId = null;

    // 事件回调（由 main.js 注入）
    this.onScore = null;
    this.onStateChange = null;
    this.onGameOver = null;

    // 初始场景（供菜单背景展示）
    this.food.spawn(this.snake);

    this._frame = this._frame.bind(this);
  }

  setDifficulty(name) {
    if (DIFFICULTIES[name]) {
      this.difficulty = name;
      this.stepInterval = DIFFICULTIES[name].stepInterval;
    }
  }

  // 持续运行的渲染循环（贯穿所有状态，仅在 PLAYING 时推进逻辑）
  startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._frame);
  }

  // 开始新的一局
  start() {
    this.snake.reset();
    this.food.spawn(this.snake);
    this.score = 0;
    this.directionName = 'right';
    this.queue = [];
    this.accumulator = 0;
    this.lastTime = performance.now();
    this._emitScore();
    this._setState(SCREEN.PLAYING);
    this.audio.start();
  }

  restart() {
    this.start();
  }

  toMenu() {
    this.snake.reset();
    this.food.spawn(this.snake);
    this.score = 0;
    this.directionName = 'right';
    this.queue = [];
    this.accumulator = 0;
    this._emitScore();
    this._setState(SCREEN.MENU);
  }

  togglePause() {
    if (this.state === SCREEN.PLAYING) {
      this._setState(SCREEN.PAUSED);
    } else if (this.state === SCREEN.PAUSED) {
      this.lastTime = performance.now();
      this._setState(SCREEN.PLAYING);
    }
  }

  // 入队一个方向指令（过滤反向与重复，限制队列长度）
  enqueueDirection(name) {
    if (this.state !== SCREEN.PLAYING) return;
    if (!DIRECTIONS[name]) return;
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.directionName;
    if (name === last || name === OPPOSITE[last]) return;
    if (this.queue.length < 2) this.queue.push(name);
  }

  _step() {
    if (this.queue.length) this.directionName = this.queue.shift();
    const dir = DIRECTIONS[this.directionName];

    const willEat = this.food.isAt(
      this.snake.head.x + dir.x,
      this.snake.head.y + dir.y,
    );

    this.snake.move(dir, willEat);

    if (this.snake.hitWall() || this.snake.hitSelf()) {
      this._gameOver();
      return;
    }

    if (willEat) {
      this.score += SCORE_PER_FOOD;
      this._emitScore();
      this.audio.eat();
      const spawned = this.food.spawn(this.snake);
      if (!spawned) {
        // 棋盘填满 —— 视为胜利结束
        this._gameOver(true);
      }
    } else {
      this.audio.move();
    }
  }

  _gameOver(cleared = false) {
    this._setState(SCREEN.GAME_OVER);
    this.audio.gameOver();
    this.onGameOver?.(this.score, cleared);
  }

  _setState(state) {
    this.state = state;
    this.onStateChange?.(state);
  }

  _emitScore() {
    this.onScore?.(this.score);
  }

  _frame(now) {
    const dt = now - this.lastTime;
    this.lastTime = now;

    if (this.state === SCREEN.PLAYING) {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= this.stepInterval && steps < MAX_STEPS_PER_FRAME) {
        this.accumulator -= this.stepInterval;
        this._step();
        steps += 1;
        if (this.state !== SCREEN.PLAYING) break; // 本步内已结束
      }
    }

    const t = (this.state === SCREEN.PLAYING || this.state === SCREEN.PAUSED)
      ? Math.min(this.accumulator / this.stepInterval, 1)
      : 1;

    this.renderer.render({ snake: this.snake, food: this.food, t, time: now });
    this.rafId = requestAnimationFrame(this._frame);
  }
}
