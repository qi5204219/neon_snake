/*
 * snake-game.js — 单文件免构建版本（无 ES Modules，可直接双击 index.html 运行）
 *
 * 该文件由原 src/*.js 模块合并而成，去除了 import/export，全部封装在一个 IIFE 内，
 * 因此可以通过普通 <script> 引入，无需任何本地服务器即可在 Edge/Chrome/Firefox/Safari 运行。
 *
 * 内部分区（与原模块一一对应）：
 *   1. config   — 常量与配置
 *   2. storage  — localStorage 持久化
 *   3. AudioManager — Web Audio API 合成音效
 *   4. Snake    — 蛇实体逻辑
 *   5. Food     — 食物生成
 *   6. Renderer — Canvas 2D 渲染
 *   7. InputHandler — 键盘 / 触屏输入
 *   8. Game     — 状态机 + 主循环
 *   9. bootstrap — 入口装配
 */
(function () {
  'use strict';

  // ============================================================
  // 1. config — 全局常量与可调配置
  // ============================================================
  const GRID_COLS = 20;
  const GRID_ROWS = 20;
  const SCORE_PER_FOOD = 10;
  const INITIAL_SNAKE_LENGTH = 3;

  const DIFFICULTIES = {
    easy:   { label: '简单', stepInterval: 170 },
    normal: { label: '普通', stepInterval: 120 },
    hard:   { label: '困难', stepInterval: 85 },
    insane: { label: '极速', stepInterval: 55 },
  };

  const DEFAULT_DIFFICULTY = 'normal';

  const SCREEN = {
    MENU: 'menu',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAME_OVER: 'over',
  };

  const DIRECTIONS = {
    up:    { x: 0, y: -1 },
    down:  { x: 0, y: 1 },
    left:  { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  const COLORS = {
    gridLine: 'rgba(0, 240, 255, 0.06)',
    gridLineMajor: 'rgba(255, 46, 151, 0.05)',
    boardBg: '#07071a',
    snakeHead: '#7dffb0',
    snakeBody: '#39ff14',
    snakeBodyAlt: '#22c70d',
    snakeGlow: 'rgba(57, 255, 20, 0.55)',
    food: '#ff5dc8',
    foodCore: '#ffd6f0',
    foodGlow: 'rgba(255, 93, 200, 0.7)',
    eye: '#05140a',
  };

  const STORAGE_KEYS = {
    highScore: 'snake.highScore',
    difficulty: 'snake.difficulty',
    soundEnabled: 'snake.soundEnabled',
  };

  // ============================================================
  // 2. storage — localStorage 持久化（带容错回退）
  // ============================================================
  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      /* 隐私模式 / 存储已满 / file:// 限制时静默忽略 */
    }
  }

  const storage = {
    getHighScore() {
      const raw = safeGet(STORAGE_KEYS.highScore);
      const n = Number.parseInt(raw != null ? raw : '', 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    },
    setHighScore(score) {
      safeSet(STORAGE_KEYS.highScore, String(Math.max(0, Math.floor(score))));
    },
    getDifficulty() {
      const raw = safeGet(STORAGE_KEYS.difficulty);
      return raw && DIFFICULTIES[raw] ? raw : DEFAULT_DIFFICULTY;
    },
    setDifficulty(difficulty) {
      if (DIFFICULTIES[difficulty]) {
        safeSet(STORAGE_KEYS.difficulty, difficulty);
      }
    },
    getSoundEnabled() {
      const raw = safeGet(STORAGE_KEYS.soundEnabled);
      return raw !== 'false'; // 默认开启
    },
    setSoundEnabled(enabled) {
      safeSet(STORAGE_KEYS.soundEnabled, enabled ? 'true' : 'false');
    },
  };

  // ============================================================
  // 3. AudioManager — 使用 Web Audio API 以代码合成音效
  // ============================================================
  class AudioManager {
    constructor(enabled = true) {
      this.enabled = enabled;
      this.ctx = null;
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setEnabled(enabled) {
      this.enabled = enabled;
      if (enabled) this.unlock();
    }

    _tone(opts) {
      const {
        freq = 440, type = 'square', duration = 0.1, gain = 0.12, freqEnd = null,
      } = opts || {};
      if (!this.enabled || !this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + duration);
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(env).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    move() {
      this._tone({ freq: 130, type: 'square', duration: 0.03, gain: 0.025 });
    }

    eat() {
      this._tone({ freq: 520, type: 'square', duration: 0.08, gain: 0.14, freqEnd: 880 });
      setTimeout(() => this._tone({ freq: 880, type: 'square', duration: 0.1, gain: 0.12 }), 70);
    }

    start() {
      this._tone({ freq: 440, type: 'triangle', duration: 0.09, gain: 0.12, freqEnd: 660 });
    }

    gameOver() {
      const seq = [440, 330, 247, 165];
      seq.forEach((f, i) => {
        setTimeout(() => this._tone({ freq: f, type: 'sawtooth', duration: 0.16, gain: 0.13 }), i * 130);
      });
    }
  }

  // ============================================================
  // 4. Snake — 蛇实体：身体队列、移动、增长、自撞检测
  // ============================================================
  class Snake {
    constructor() {
      this.reset();
    }

    reset() {
      const cx = Math.floor(GRID_COLS / 2);
      const cy = Math.floor(GRID_ROWS / 2);

      this.body = [];
      for (let i = 0; i < INITIAL_SNAKE_LENGTH; i++) {
        this.body.push({ x: cx - i, y: cy });
      }

      this.prevBody = this.body.map((seg) => ({ x: seg.x, y: seg.y }));
      this.direction = DIRECTIONS.right;
    }

    get head() {
      return this.body[0];
    }

    nextHead(direction = this.direction) {
      return {
        x: this.head.x + direction.x,
        y: this.head.y + direction.y,
      };
    }

    move(direction, grow) {
      this.prevBody = this.body.map((seg) => ({ x: seg.x, y: seg.y }));
      this.direction = direction;

      const newHead = { x: this.head.x + direction.x, y: this.head.y + direction.y };
      this.body.unshift(newHead);
      if (!grow) {
        this.body.pop();
      }
    }

    hitWall() {
      const h = this.head;
      return h.x < 0 || h.y < 0 || h.x >= GRID_COLS || h.y >= GRID_ROWS;
    }

    hitSelf() {
      const h = this.head;
      for (let i = 1; i < this.body.length; i++) {
        if (this.body[i].x === h.x && this.body[i].y === h.y) return true;
      }
      return false;
    }

    occupies(x, y) {
      return this.body.some((seg) => seg.x === x && seg.y === y);
    }

    get length() {
      return this.body.length;
    }
  }

  // ============================================================
  // 5. Food — 在空闲格随机生成
  // ============================================================
  class Food {
    constructor() {
      this.position = null;
    }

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

  // ============================================================
  // 6. Renderer — Canvas 2D 渲染
  // ============================================================
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.cell = 0;
      this.resize();
    }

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
      const pulse = 0.5 + 0.5 * Math.sin(time / 220);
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

    drawSnake(snake, t, direction) {
      const { ctx, cell } = this;
      const body = snake.body;
      const prev = snake.prevBody;
      const lerp = (a, b) => a + (b - a) * t;
      const gap = Math.max(1, cell * 0.12);

      ctx.save();
      ctx.shadowColor = COLORS.snakeGlow;
      ctx.shadowBlur = 12;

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

    render(state) {
      const { snake, food, t, time } = state;
      this.clear();
      this.drawGrid();
      this.drawFood(food, time);
      this.drawSnake(snake, t, snake.direction);
    }
  }

  // ============================================================
  // 7. InputHandler — 键盘 / 触屏方向键 / 滑动手势
  // ============================================================
  const KEY_MAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  class InputHandler {
    constructor(surface, handlers) {
      this.surface = surface;
      this.handlers = handlers;
      this.touchStart = null;
      this.minSwipe = 24;

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onTouchStart = this._onTouchStart.bind(this);
      this._onTouchMove = this._onTouchMove.bind(this);
      this._onTouchEnd = this._onTouchEnd.bind(this);
    }

    attach() {
      window.addEventListener('keydown', this._onKeyDown);
      this.surface.addEventListener('touchstart', this._onTouchStart, { passive: false });
      this.surface.addEventListener('touchmove', this._onTouchMove, { passive: false });
      this.surface.addEventListener('touchend', this._onTouchEnd);
    }

    detach() {
      window.removeEventListener('keydown', this._onKeyDown);
      this.surface.removeEventListener('touchstart', this._onTouchStart);
      this.surface.removeEventListener('touchmove', this._onTouchMove);
      this.surface.removeEventListener('touchend', this._onTouchEnd);
    }

    _onKeyDown(e) {
      const dir = KEY_MAP[e.code];
      if (dir) {
        e.preventDefault();
        if (this.handlers.onDirection) this.handlers.onDirection(dir);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.handlers.onPauseToggle) this.handlers.onPauseToggle();
        return;
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        if (this.handlers.onConfirm) this.handlers.onConfirm();
      }
    }

    _onTouchStart(e) {
      const t = e.changedTouches[0];
      this.touchStart = { x: t.clientX, y: t.clientY };
    }

    _onTouchMove(e) {
      if (this.touchStart) e.preventDefault();
    }

    _onTouchEnd(e) {
      if (!this.touchStart) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - this.touchStart.x;
      const dy = t.clientY - this.touchStart.y;
      this.touchStart = null;

      if (Math.abs(dx) < this.minSwipe && Math.abs(dy) < this.minSwipe) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (this.handlers.onDirection) this.handlers.onDirection(dx > 0 ? 'right' : 'left');
      } else {
        if (this.handlers.onDirection) this.handlers.onDirection(dy > 0 ? 'down' : 'up');
      }
    }
  }

  // ============================================================
  // 8. Game — 状态机 + 固定步长主循环 + 计分 + 碰撞调度
  // ============================================================
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const MAX_STEPS_PER_FRAME = 5;

  class Game {
    constructor(opts) {
      const { renderer, audio, difficulty } = opts;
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

      this.onScore = null;
      this.onStateChange = null;
      this.onGameOver = null;

      this.food.spawn(this.snake);

      this._frame = this._frame.bind(this);
    }

    setDifficulty(name) {
      if (DIFFICULTIES[name]) {
        this.difficulty = name;
        this.stepInterval = DIFFICULTIES[name].stepInterval;
      }
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._frame);
    }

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
          this._gameOver(true);
        }
      } else {
        this.audio.move();
      }
    }

    _gameOver(cleared = false) {
      this._setState(SCREEN.GAME_OVER);
      this.audio.gameOver();
      if (this.onGameOver) this.onGameOver(this.score, cleared);
    }

    _setState(state) {
      this.state = state;
      if (this.onStateChange) this.onStateChange(state);
    }

    _emitScore() {
      if (this.onScore) this.onScore(this.score);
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
          if (this.state !== SCREEN.PLAYING) break;
        }
      }

      const t = (this.state === SCREEN.PLAYING || this.state === SCREEN.PAUSED)
        ? Math.min(this.accumulator / this.stepInterval, 1)
        : 1;

      this.renderer.render({ snake: this.snake, food: this.food, t, time: now });
      this.rafId = requestAnimationFrame(this._frame);
    }
  }

  // ============================================================
  // 9. bootstrap — 应用入口：装配模块、绑定 UI 与状态切换
  // ============================================================
  function bootstrap() {
    const $ = (id) => document.getElementById(id);

    const canvas = $('gameCanvas');
    const board = canvas.parentElement;

    const scoreValue = $('scoreValue');
    const highScoreValue = $('highScoreValue');
    const statusPill = $('statusPill');
    const statusText = $('statusText');

    const menuOverlay = $('menuOverlay');
    const pauseOverlay = $('pauseOverlay');
    const gameOverOverlay = $('gameOverOverlay');

    const recordBanner = $('recordBanner');
    const finalScore = $('finalScore');
    const finalHigh = $('finalHigh');

    const difficultyGroup = $('difficultyGroup');
    const menuStartBtn = $('menuStartBtn');
    const resumeBtn = $('resumeBtn');
    const playAgainBtn = $('playAgainBtn');
    const backToMenuBtn = $('backToMenuBtn');

    const startPauseBtn = $('startPauseBtn');
    const restartBtn = $('restartBtn');
    const soundBtn = $('soundBtn');
    const dpad = $('dpad');

    let highScore = storage.getHighScore();
    let difficulty = storage.getDifficulty();
    let soundEnabled = storage.getSoundEnabled();

    highScoreValue.textContent = String(highScore);

    const renderer = new Renderer(canvas);
    const audio = new AudioManager(soundEnabled);
    const game = new Game({ renderer, audio, difficulty });

    const STATUS_TEXT = {
      [SCREEN.MENU]: '准备就绪',
      [SCREEN.PLAYING]: '进行中',
      [SCREEN.PAUSED]: '已暂停',
      [SCREEN.GAME_OVER]: '已结束',
    };

    function bump(el) {
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
    }

    function setOverlay(state) {
      menuOverlay.classList.toggle('is-active', state === SCREEN.MENU);
      pauseOverlay.classList.toggle('is-active', state === SCREEN.PAUSED);
      gameOverOverlay.classList.toggle('is-active', state === SCREEN.GAME_OVER);
    }

    function updateControlButton(state) {
      if (state === SCREEN.PLAYING) {
        startPauseBtn.textContent = '⏸ 暂停';
      } else if (state === SCREEN.PAUSED) {
        startPauseBtn.textContent = '▶ 继续';
      } else {
        startPauseBtn.textContent = '▶ 开始';
      }
    }

    function selectDifficulty(name) {
      if (!DIFFICULTIES[name]) return;
      difficulty = name;
      game.setDifficulty(name);
      storage.setDifficulty(name);
      difficultyGroup.querySelectorAll('.diff-btn').forEach((btn) => {
        btn.classList.toggle('is-selected', btn.dataset.difficulty === name);
      });
    }

    function updateSoundUI() {
      soundBtn.classList.toggle('is-on', soundEnabled);
      soundBtn.setAttribute('aria-pressed', String(soundEnabled));
      soundBtn.querySelector('.btn__icon').textContent = soundEnabled ? '🔊' : '🔇';
    }

    game.onScore = (score) => {
      scoreValue.textContent = String(score);
      bump(scoreValue);
      if (score > highScore) {
        highScore = score;
        highScoreValue.textContent = String(highScore);
        bump(highScoreValue);
      }
    };

    game.onStateChange = (state) => {
      setOverlay(state);
      updateControlButton(state);
      statusPill.dataset.state = state;
      statusText.textContent = STATUS_TEXT[state] != null ? STATUS_TEXT[state] : '';
    };

    game.onGameOver = (score, cleared) => {
      const isRecord = score >= highScore && score > 0;
      if (score > highScore) {
        highScore = score;
      }
      storage.setHighScore(highScore);
      highScoreValue.textContent = String(highScore);

      finalScore.textContent = String(score);
      finalHigh.textContent = String(highScore);

      recordBanner.hidden = !isRecord;
      recordBanner.textContent = cleared ? '🎉 通关达成！' : '🏆 新纪录！';
      if (cleared) recordBanner.hidden = false;
    };

    function primaryAction() {
      audio.unlock();
      if (game.state === SCREEN.PLAYING || game.state === SCREEN.PAUSED) {
        game.togglePause();
      } else {
        game.start();
      }
    }

    menuStartBtn.addEventListener('click', () => { audio.unlock(); game.start(); });
    playAgainBtn.addEventListener('click', () => { audio.unlock(); game.restart(); });
    resumeBtn.addEventListener('click', () => { audio.unlock(); game.togglePause(); });
    backToMenuBtn.addEventListener('click', () => game.toMenu());

    startPauseBtn.addEventListener('click', primaryAction);
    restartBtn.addEventListener('click', () => { audio.unlock(); game.restart(); });

    soundBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      audio.setEnabled(soundEnabled);
      storage.setSoundEnabled(soundEnabled);
      updateSoundUI();
    });

    difficultyGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.diff-btn');
      if (btn) selectDifficulty(btn.dataset.difficulty);
    });

    dpad.addEventListener('click', (e) => {
      const btn = e.target.closest('.dpad__btn');
      if (btn) game.enqueueDirection(btn.dataset.dir);
    });

    const input = new InputHandler(board, {
      onDirection: (dir) => game.enqueueDirection(dir),
      onPauseToggle: () => {
        if (game.state === SCREEN.PLAYING || game.state === SCREEN.PAUSED) game.togglePause();
      },
      onConfirm: () => {
        if (game.state === SCREEN.MENU || game.state === SCREEN.GAME_OVER) {
          audio.unlock();
          game.start();
        }
      },
    });
    input.attach();

    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => renderer.resize());
    });

    selectDifficulty(difficulty);
    updateSoundUI();
    game.onStateChange(SCREEN.MENU);
    renderer.resize();
    game.startLoop();
  }

  // DOM 就绪后启动（脚本置于 body 末尾时 DOM 已可用，此处兜底以防被移动到 head）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
