// config.js — 全局常量与可调配置（集中管理，便于扩展难度与主题）

// 网格尺寸（正方形，便于自适应缩放）
export const GRID_COLS = 20;
export const GRID_ROWS = 20;

// 每吃一个食物的得分
export const SCORE_PER_FOOD = 10;

// 初始蛇身长度（含蛇头）
export const INITIAL_SNAKE_LENGTH = 3;

// 难度配置：stepInterval 为每一步逻辑推进的间隔（毫秒），越小越快
export const DIFFICULTIES = {
  easy:   { label: '简单', stepInterval: 170 },
  normal: { label: '普通', stepInterval: 120 },
  hard:   { label: '困难', stepInterval: 85 },
  insane: { label: '极速', stepInterval: 55 },
};

export const DEFAULT_DIFFICULTY = 'normal';

// 屏幕状态机
export const SCREEN = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'over',
};

// 方向向量
export const DIRECTIONS = {
  up:    { x: 0, y: -1 },
  down:  { x: 0, y: 1 },
  left:  { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// 配色（与 CSS 主题保持一致）
export const COLORS = {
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

// localStorage 键名
export const STORAGE_KEYS = {
  highScore: 'snake.highScore',
  difficulty: 'snake.difficulty',
  soundEnabled: 'snake.soundEnabled',
};
