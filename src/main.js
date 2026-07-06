// main.js — 应用入口：装配模块、绑定 UI 与状态切换

import { SCREEN, DIFFICULTIES } from './config.js';
import { Renderer } from './renderer.js';
import { AudioManager } from './audio.js';
import { Game } from './game.js';
import { InputHandler } from './input.js';
import * as storage from './storage.js';

// ---------------------------- DOM 引用 ----------------------------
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

// ---------------------------- 初始状态 ----------------------------
let highScore = storage.getHighScore();
let difficulty = storage.getDifficulty();
let soundEnabled = storage.getSoundEnabled();

highScoreValue.textContent = String(highScore);

// ---------------------------- 模块装配 ----------------------------
const renderer = new Renderer(canvas);
const audio = new AudioManager(soundEnabled);
const game = new Game({ renderer, audio, difficulty });

// ---------------------------- 辅助函数 ----------------------------
const STATUS_TEXT = {
  [SCREEN.MENU]: '准备就绪',
  [SCREEN.PLAYING]: '进行中',
  [SCREEN.PAUSED]: '已暂停',
  [SCREEN.GAME_OVER]: '已结束',
};

function bump(el) {
  el.classList.remove('is-bump');
  // 触发重排以重启动画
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

// ---------------------------- 游戏事件回调 ----------------------------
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
  statusText.textContent = STATUS_TEXT[state] ?? '';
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

  recordBanner.hidden = !(isRecord);
  recordBanner.textContent = cleared ? '🎉 通关达成！' : '🏆 新纪录！';
  if (cleared) recordBanner.hidden = false;
};

// ---------------------------- 控制按钮 ----------------------------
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

// 移动端方向键
dpad.addEventListener('click', (e) => {
  const btn = e.target.closest('.dpad__btn');
  if (btn) game.enqueueDirection(btn.dataset.dir);
});

// ---------------------------- 输入处理 ----------------------------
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

// ---------------------------- 窗口自适应 ----------------------------
let resizeRaf = null;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => renderer.resize());
});

// ---------------------------- 启动 ----------------------------
selectDifficulty(difficulty);
updateSoundUI();
game.onStateChange(SCREEN.MENU);
renderer.resize();
game.startLoop();
