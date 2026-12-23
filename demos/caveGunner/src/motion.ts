import type { Vec } from './combat/Battle';

const MAX_STEP = 1 / 120;
/** Share of speed that cloth keeps per step. */
const DRAG = 0.952;
/** Points two links apart stay at least this many links apart, so cloth curves and does not fold. */
const STIFF = 1.72;

/** Damped spring. Everything soft in the game hangs on one of these. */
export class Spring {
  value = 0;
  velocity = 0;

  constructor(private readonly stiffness: number, private readonly damping: number) {}

  kick(velocity: number): void {
    this.velocity += velocity;
  }

  step(seconds: number, target = 0): number {
    const steps = Math.max(1, Math.ceil(seconds / MAX_STEP));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += ((target - this.value) * this.stiffness - this.velocity * this.damping) * dt;
      this.value += this.velocity * dt;
    }
    return this.value;
  }
}

const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** Squash, lean and recoil of one body. The volume stays the same: what gets shorter also gets wider. */
export class Flesh {
  private readonly tall = new Spring(520, 17);
  private readonly tilt = new Spring(300, 13);
  private readonly shoveX = new Spring(420, 22);
  private readonly shoveY = new Spring(420, 22);
  private readonly turning = new Spring(900, 34);

  /** `weight` 1 is a common monster. Heavier bodies move less. */
  constructor(private readonly weight = 1) {}

  /** A blow that travels along `way`. */
  hit(way: Vec, power: number): void {
    const p = Math.min(2.5, power) / this.weight;
    this.tilt.kick(way.x * 4.2 * p);
    this.tall.kick(-3.4 * p);
    this.shoveX.kick(way.x * 330 * p);
    this.shoveY.kick(way.y * 330 * p);
  }

  /** Positive stretches, negative squashes. */
  pulse(amount: number): void {
    this.tall.kick((amount * 22) / Math.sqrt(this.weight));
  }

  /** The body narrows for a moment as it turns around. */
  turn(): void {
    this.turning.value = 0.55;
  }

  update(seconds: number, lean = 0): { x: number; y: number; scaleX: number; scaleY: number; rotation: number } {
    const tall = 1 + clamp(this.tall.step(seconds), 0.24);
    const narrow = 1 - clamp(this.turning.step(seconds), 0.6);
    return {
      x: this.shoveX.step(seconds), y: this.shoveY.step(seconds),
      scaleX: narrow / tall, scaleY: tall, rotation: clamp(this.tilt.step(seconds, lean), 0.4),
    };
  }
}

/** Cloth strip, simulated as a chain of points that hangs from an anchor. */
export class Chain {
  readonly points: Vec[];
  private readonly before: Vec[];
  private spare = 0;

  constructor(count: number, private readonly link: number, private readonly gravity: number) {
    this.points = Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    this.before = this.points.map((p) => ({ ...p }));
  }

  reset(anchor: Vec): void {
    this.points.forEach((p, i) => {
      Object.assign(p, { x: anchor.x, y: anchor.y + i * this.link * 0.6 });
      Object.assign(this.before[i], p);
    });
  }

  /** `floor` is the lowest y the cloth can reach. `breeze` is a steady sideways push that lets it rest behind the wearer. */
  update(seconds: number, time: number, anchor: Vec, floor: number, breeze = 0): void {
    if (Math.hypot(this.points[0].x - anchor.x, this.points[0].y - anchor.y) > 240) this.reset(anchor);
    this.spare = Math.min(0.05, this.spare + seconds);
    const steps = Math.floor(this.spare / MAX_STEP);
    this.spare -= steps * MAX_STEP;
    const from = { ...this.points[0] };
    for (let s = 1; s <= steps; s++) {
      const at = { x: from.x + ((anchor.x - from.x) * s) / steps, y: from.y + ((anchor.y - from.y) * s) / steps };
      this.tick(time, at, floor, breeze);
    }
    Object.assign(this.points[0], anchor);
  }

  private tick(time: number, anchor: Vec, floor: number, breeze: number): void {
    const last = this.points.length - 1;
    for (let i = 1; i <= last; i++) {
      const p = this.points[i];
      const old = this.before[i];
      const vx = (p.x - old.x) * DRAG;
      const vy = (p.y - old.y) * DRAG;
      Object.assign(old, p);
      const speed = Math.hypot(vx, vy);
      const ripple = Math.sin(time / 95 - i * 0.95) * (26 + speed * 460) + Math.sin(time / 640 + i * 0.4) * 60;
      const across = speed > 0.4 ? { x: -vy / speed, y: vx / speed } : { x: 1, y: 0 };
      p.x += vx + (breeze + across.x * ripple * (i / last) * 2.2) * MAX_STEP ** 2;
      // Cloth in front of the wearer floats up and over, because the floor would trap it there.
      const pull = breeze * (p.x - anchor.x) < 0 ? -this.gravity * 2 : this.gravity;
      p.y += vy + (pull + across.y * ripple * (i / last) * 2.2) * MAX_STEP ** 2;
    }
    Object.assign(this.points[0], anchor);
    for (let round = 0; round < 5; round++) {
      for (let i = 1; i <= last; i++) {
        const a = this.points[i - 1];
        const b = this.points[i];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
        const gap = (d - this.link) / d;
        const share = i === 1 ? 1 : 0.5;
        b.x -= (b.x - a.x) * gap * share;
        b.y -= (b.y - a.y) * gap * share;
        if (i > 1) {
          a.x += (b.x - a.x) * gap * 0.5;
          a.y += (b.y - a.y) * gap * 0.5;
        }
      }
      for (let i = 2; i <= last; i++) {
        const a = this.points[i - 2];
        const b = this.points[i];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
        const short = this.link * STIFF - d;
        if (short <= 0 || breeze * (b.x - anchor.x) < 0) continue;
        const share = i === 2 ? 0 : 0.25;
        const x = ((b.x - a.x) / d) * short;
        const y = ((b.y - a.y) / d) * short;
        b.x += x * (0.5 - share);
        b.y += y * (0.5 - share);
        a.x -= x * share;
        a.y -= y * share;
      }
    }
    for (const p of this.points) p.y = Math.min(p.y, floor);
  }
}
