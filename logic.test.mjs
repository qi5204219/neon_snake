import { Snake } from './src/snake.js';
import { Food } from './src/food.js';
import { GRID_COLS, GRID_ROWS, INITIAL_SNAKE_LENGTH, DIRECTIONS } from './src/config.js';

let pass = 0, fail = 0;
const assert = (cond, msg) => {
  if (cond) { pass++; } else { fail++; console.error('FAIL:', msg); }
};

// 初始化
const s = new Snake();
assert(s.length === INITIAL_SNAKE_LENGTH, 'initial length');
assert(s.head.x === Math.floor(GRID_COLS / 2), 'head centered x');

// 普通移动（不增长）：长度不变，头部前移
const beforeLen = s.length;
s.move(DIRECTIONS.right, false);
assert(s.length === beforeLen, 'move keeps length');
assert(s.head.x === Math.floor(GRID_COLS / 2) + 1, 'head moved right');

// 增长
s.move(DIRECTIONS.right, true);
assert(s.length === beforeLen + 1, 'grow increases length');

// 撞墙检测：把蛇移到边界外
const s2 = new Snake();
for (let i = 0; i < GRID_COLS; i++) s2.move(DIRECTIONS.right, true);
assert(s2.hitWall() === true, 'hitWall detected at boundary');

// 自撞检测：构造一个回环
const s3 = new Snake();
s3.move(DIRECTIONS.up, true);
s3.move(DIRECTIONS.left, true);
s3.move(DIRECTIONS.down, true);
s3.move(DIRECTIONS.right, true); // 头回到起点附近，撞到身体
assert(s3.hitSelf() === true, 'hitSelf detected on loop');

// 食物不与蛇身重叠
const s4 = new Snake();
const f = new Food();
for (let i = 0; i < 500; i++) {
  f.spawn(s4);
  assert(!s4.occupies(f.position.x, f.position.y), 'food not on snake');
}

// 食物在棋盘内
assert(f.position.x >= 0 && f.position.x < GRID_COLS && f.position.y >= 0 && f.position.y < GRID_ROWS, 'food in bounds');

console.log(`\n通过 ${pass} 项, 失败 ${fail} 项`);
process.exit(fail === 0 ? 0 : 1);
