// input.js — 输入处理：键盘 / 触屏方向键 / 滑动手势，统一归一化为方向指令

// 键盘按键到方向指令的映射表
// 支持方向键和 WASD 两种操作方式
const KEY_MAP = {
  ArrowUp: 'up', KeyW: 'up',      // 上
  ArrowDown: 'down', KeyS: 'down', // 下
  ArrowLeft: 'left', KeyA: 'left', // 左
  ArrowRight: 'right', KeyD: 'right', // 右
};

export class InputHandler {
  /**
   * @param {HTMLElement} surface 监听手势的元素（画布容器）
   * @param {object} handlers { onDirection(dir), onPauseToggle(), onConfirm() }
   */
  constructor(surface, handlers) {
    this.surface = surface;
    this.handlers = handlers;
    this.touchStart = null;
    this.minSwipe = 24; // 触发滑动的最小像素距离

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
      this.handlers.onDirection?.(dir);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      this.handlers.onPauseToggle?.();
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      this.handlers.onConfirm?.();
    }
  }

  _onTouchStart(e) {
    const t = e.changedTouches[0];
    this.touchStart = { x: t.clientX, y: t.clientY };
  }

  _onTouchMove(e) {
    // 阻止页面在画布上滑动时滚动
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
      this.handlers.onDirection?.(dx > 0 ? 'right' : 'left');
    } else {
      this.handlers.onDirection?.(dy > 0 ? 'down' : 'up');
    }
  }
}
