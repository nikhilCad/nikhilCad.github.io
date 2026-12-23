import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const axis = new THREE.Vector3();
const DEADZONE = 0.12;
const AIM_RATE = 0.0021;
const STEEPEST = 1.35;

/** One press of these keys sends one action. */
const KEYS = {
  KeyF: 'missile',
  KeyG: 'flares',
  KeyT: 'target',
  KeyZ: 'padlock',
  KeyK: 'autopilot',
  KeyC: 'camera',
  KeyV: 'weather',
  KeyH: 'hud',
  KeyM: 'sound',
  KeyB: 'blur',
  KeyP: 'pause',
  Escape: 'pause',
  KeyO: 'record',
  KeyR: 'restart',
};
const HELD = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// Standard layout: A gun, B flares, X missile, Y target, bumpers yaw, triggers throttle.
const PAD = { 1: 'flares', 2: 'missile', 3: 'target', 8: 'camera', 9: 'pause', 10: 'autopilot', 11: 'padlock', 12: 'camera' };
// Joysticks report no layout, so only the common first buttons are used.
const STICK = { 1: 'missile', 2: 'flares', 3: 'target', 4: 'padlock', 5: 'camera' };

const curve = (v) => {
  const m = Math.max(0, Math.abs(v) - DEADZONE) / (1 - DEADZONE);
  return Math.sign(v) * (0.45 * m + 0.55 * m ** 3);
};

/** Keyboard, mouse and gamepad as one set of controls. */
export class Input {
  constructor(view) {
    this.view = view;
    this.keys = new Set();
    this.handlers = new Map();
    this.pressed = new Set();
    /** World direction that the mouse points at, or null while the mouse is free. */
    this.aim = null;
    this.look = { yaw: 0, pitch: 0, held: false };
    this.controls = { pitch: 0, roll: 0, yaw: 0, throttleRate: 0, throttle: null, aim: null };
    this.fire = false;
    this.behind = false;
    this.enabled = false;
    this.listen();
  }

  on(action, handler) {
    const list = this.handlers.get(action) ?? [];
    this.handlers.set(action, [...list, handler]);
  }

  send(action) {
    if (!this.enabled && action !== 'pause') return;
    for (const h of this.handlers.get(action) ?? []) h();
  }

  listen() {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.enabled && HELD.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (KEYS[e.code]) this.send(KEYS[e.code]);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    const { view } = this;
    view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        if (e.button === 0) this.trigger = true;
        else this.look.held = true;
        return;
      }
      if (e.button === 0 && e.pointerType === 'mouse') view.requestPointerLock()?.catch?.(() => {});
      else this.look.held = true;
    });
    addEventListener('pointerup', (e) => {
      if (e.button === 0) this.trigger = false;
      if (e.button !== 0 || !this.locked) this.look.held = false;
    });
    addEventListener('pointermove', (e) => this.move(e.movementX, e.movementY));
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) return;
      this.release();
      this.send('unlocked');
    });
  }

  get locked() {
    return document.pointerLockElement === this.view;
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  release() {
    this.keys.clear();
    this.trigger = false;
    this.look.held = false;
    this.aim = null;
  }

  move(dx, dy) {
    if (this.look.held) {
      this.look.yaw -= dx * 0.005;
      this.look.pitch = clamp(this.look.pitch - dy * 0.004, -1.2, 1.2);
      return;
    }
    if (!this.locked || !this.aim) return;
    const climb = Math.asin(clamp(this.aim.y, -1, 1));
    this.aim.applyAxisAngle(UP, (-dx * AIM_RATE) / Math.max(Math.cos(climb), 0.3));
    axis.crossVectors(this.aim, UP).normalize();
    this.aim.applyAxisAngle(axis, clamp(climb - dy * AIM_RATE, -STEEPEST, STEEPEST) - climb).normalize();
  }

  key(...codes) {
    return codes.some((c) => this.keys.has(c)) ? 1 : 0;
  }

  /** Reads all devices. `reach` is how far, in radians, the mouse may point away from the nose. */
  update(flight, reach) {
    const c = this.controls;
    c.pitch = this.key('KeyS', 'ArrowDown') - this.key('KeyW', 'ArrowUp');
    c.roll = this.key('KeyA', 'ArrowLeft') - this.key('KeyD', 'ArrowRight');
    c.yaw = this.key('KeyQ') - this.key('KeyE');
    c.throttleRate = this.key('ShiftLeft', 'ShiftRight') - this.key('KeyX');
    c.throttle = null;
    this.fire = Boolean(this.key('Space') || this.trigger);
    this.behind = Boolean(this.key('Tab'));
    this.pad();
    if (!this.locked) this.aim = null;
    else if (!this.aim || c.pitch || c.roll) this.aim = (this.aim ?? new THREE.Vector3()).copy(flight.forward);
    else this.leash(flight.forward, reach);
    c.aim = this.aim;
  }

  leash(forward, reach) {
    const angle = this.aim.angleTo(forward);
    if (angle <= reach) return;
    axis.crossVectors(this.aim, forward);
    if (axis.lengthSq() > 1e-8) this.aim.applyAxisAngle(axis.normalize(), angle - reach);
  }

  pad() {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = [...pads].find((p) => p?.connected);
    if (!pad) return;
    const c = this.controls;
    const down = (i) => pad.buttons[i]?.value ?? 0;
    c.roll = clamp(c.roll - curve(pad.axes[0] ?? 0), -1, 1);
    c.pitch = clamp(c.pitch + curve(pad.axes[1] ?? 0), -1, 1);
    const standard = pad.mapping === 'standard';
    if (standard) {
      c.yaw = clamp(c.yaw + down(4) - down(5), -1, 1);
      c.throttleRate = clamp(c.throttleRate + down(7) - down(6), -1, 1);
      const [x, y] = [curve(pad.axes[2] ?? 0), curve(pad.axes[3] ?? 0)];
      if (x || y) Object.assign(this.look, { yaw: -x * 2.6, pitch: -y * 1.1 });
      this.behind ||= down(13) > 0.5;
    } else if (pad.axes.length > 2) {
      this.lever(pad.axes[2]);
    }
    this.fire ||= down(0) > 0.5;
    this.buttons(pad, standard ? PAD : STICK);
  }

  /** A throttle lever is absolute, but it must not cut the engine before it is first moved. */
  lever(value) {
    this.leverRest ??= value;
    if (Math.abs(value - this.leverRest) > 0.05) this.leverUsed = true;
    if (this.leverUsed) this.controls.throttle = (1 - value) / 2;
  }

  buttons(pad, map) {
    for (const [i, action] of Object.entries(map)) {
      const on = (pad.buttons[i]?.value ?? 0) > 0.5;
      if (on && !this.pressed.has(i)) this.send(action);
      if (on) this.pressed.add(i);
      else this.pressed.delete(i);
    }
  }
}
