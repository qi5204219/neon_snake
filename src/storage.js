// storage.js — localStorage 持久化（带容错回退）

import { STORAGE_KEYS, DEFAULT_DIFFICULTY, DIFFICULTIES } from './config.js';

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 隐私模式或存储已满时静默忽略 */
  }
}

export function getHighScore() {
  const raw = safeGet(STORAGE_KEYS.highScore);
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function setHighScore(score) {
  safeSet(STORAGE_KEYS.highScore, String(Math.max(0, Math.floor(score))));
}

export function getDifficulty() {
  const raw = safeGet(STORAGE_KEYS.difficulty);
  return raw && DIFFICULTIES[raw] ? raw : DEFAULT_DIFFICULTY;
}

export function setDifficulty(difficulty) {
  if (DIFFICULTIES[difficulty]) {
    safeSet(STORAGE_KEYS.difficulty, difficulty);
  }
}

export function getSoundEnabled() {
  const raw = safeGet(STORAGE_KEYS.soundEnabled);
  // 默认开启：仅当显式存为 'false' 时关闭
  return raw !== 'false';
}

export function setSoundEnabled(enabled) {
  safeSet(STORAGE_KEYS.soundEnabled, enabled ? 'true' : 'false');
}
