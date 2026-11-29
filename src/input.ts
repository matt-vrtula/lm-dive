import type { Controls } from './sim/lm';

const HANDLED = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'Enter', 'KeyP', 'KeyC', 'KeyH', 'ShiftLeft', 'ShiftRight',
]);

/** Keyboard state. Edge-triggered actions are consumed with `take()`. */
export class Keyboard {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (HANDLED.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('blur', () => this.down.clear());
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** True once per key press. */
  take(code: string): boolean {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  controls(): Controls {
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    return {
      pitch: k('KeyS') - k('KeyW'),
      roll: k('KeyD') - k('KeyA'),
      yaw: k('KeyQ') - k('KeyE'),
      throttle: k('ArrowUp') - k('ArrowDown'),
      fine: this.down.has('ShiftLeft') || this.down.has('ShiftRight'),
      engineStop: this.take('Space'),
    };
  }
}
