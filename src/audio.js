// audio.js — 使用 Web Audio API 以代码合成音效（无需外部音频文件）

export class AudioManager {
  constructor(enabled = true) {
    this.enabled = enabled;
    /** @type {AudioContext | null} */
    this.ctx = null;
  }

  // 必须在用户手势中调用以解锁/恢复音频上下文（浏览器自动播放策略）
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

  /**
   * 播放一个合成音
   * @param {object} opts
   */
  _tone({ freq = 440, type = 'square', duration = 0.1, gain = 0.12, freqEnd = null }) {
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

  // 移动：极短促的低音 tick（保持低调，不喧宾夺主）
  move() {
    this._tone({ freq: 130, type: 'square', duration: 0.03, gain: 0.025 });
  }

  // 吃到食物：上扬的两段叮咚
  eat() {
    this._tone({ freq: 520, type: 'square', duration: 0.08, gain: 0.14, freqEnd: 880 });
    setTimeout(() => this._tone({ freq: 880, type: 'square', duration: 0.1, gain: 0.12 }), 70);
  }

  // 开始游戏：明亮的起始音
  start() {
    this._tone({ freq: 440, type: 'triangle', duration: 0.09, gain: 0.12, freqEnd: 660 });
  }

  // 游戏结束：下行的失败音阶
  gameOver() {
    const seq = [440, 330, 247, 165];
    seq.forEach((f, i) => {
      setTimeout(() => this._tone({ freq: f, type: 'sawtooth', duration: 0.16, gain: 0.13 }), i * 130);
    });
  }
}
