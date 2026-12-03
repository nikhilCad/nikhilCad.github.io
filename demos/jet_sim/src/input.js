const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
const DEADZONE = 0.12;

const axis = (v) => (Math.abs(v) < DEADZONE ? 0 : v);

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.invert = false;
    this.pad = null;
    this.padPrev = [];
    window.addEventListener('keydown', (e) => {
      if (BLOCK.has(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }

  padButton(i) { return !!this.pad?.buttons[i]?.pressed; }
  padHit(i) { return this.padButton(i) && !this.padPrev[i]; }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pad = [...pads].find((p) => p?.connected) || null;
    if (this.hit('KeyI')) this.invert = !this.invert;

    const k = (a, b) => (this.down(a) ? 1 : 0) - (this.down(b) ? 1 : 0);
    // Stick-forward convention: Up arrow pushes the nose down.
    let pitch = k('ArrowDown', 'ArrowUp');
    let roll = k('ArrowRight', 'ArrowLeft');
    let yaw = k('KeyD', 'KeyA');
    let throttle = k('KeyW', 'KeyS');

    if (this.pad) {
      const ax = this.pad.axes;
      pitch += -axis(ax[1] || 0);
      roll += axis(ax[0] || 0);
      yaw += (this.padButton(5) ? 1 : 0) - (this.padButton(4) ? 1 : 0);
      const rt = this.pad.buttons[7]?.value || 0, lt = this.pad.buttons[6]?.value || 0;
      throttle += rt - lt;
    }
    const c = (v) => Math.max(-1, Math.min(1, v));
    this.pitch = c(this.invert ? -pitch : pitch);
    this.roll = c(roll);
    this.yaw = c(yaw);
    this.throttle = c(throttle);
    this.gun = this.down('ShiftLeft') || this.down('ShiftRight') || this.padButton(2);
    this.missile = this.hit('Space') || this.padHit(0);
    this.switchTarget = this.hit('KeyQ') || this.padHit(3);
    this.lookTarget = this.down('KeyE') || this.padButton(1);
    this.pause = this.hit('KeyP') || this.hit('Escape') || this.padHit(9);
    this.restart = this.hit('KeyR');
    this.start = this.hit('Enter') || this.padHit(0) || this.padHit(9);
    this.mute = this.hit('KeyM');
  }

  endFrame() {
    this.pressed.clear();
    this.padPrev = this.pad ? this.pad.buttons.map((b) => b.pressed) : [];
  }
}
