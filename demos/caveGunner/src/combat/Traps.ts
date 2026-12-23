import { PLAYER_RADIUS, TILE } from '../config';
import { rockAt, type IsRock } from '../world/collision';
import type { TrapSpec } from '../world/secrets';
import type { Battle, Vec } from './Battle';
import { BESTIARY } from './bestiary';

export interface Trap {
  id: number;
  home: string;
  kind: TrapSpec['kind'];
  x: number;
  y: number;
  /** Mouth in the wall, for dart traps. */
  mouth: Vec;
  damage: number;
  /** `set` waits, `armed` has noticed someone, `spent` needs time to set itself again. */
  state: 'set' | 'armed' | 'spent';
  /** Seconds in the current state. */
  t: number;
  loosed: number;
  /** Watchers only: where the gaze points, how sure it is (0..1), and seconds left blind. */
  gaze: number;
  sure: number;
  blind: number;
}
export interface Dart { id: number; x: number; y: number; vx: number; vy: number; life: number; damage: number; heavy: boolean }

export type TrapEvent =
  | { type: 'trapArmed'; trap: Trap }
  | { type: 'trapSprung'; trap: Trap }
  | { type: 'spotted'; trap: Trap }
  | { type: 'dartStopped'; at: Vec }
  | { type: 'playerHit'; from: Vec; damage: number };

export const TEETH_RADIUS = 66;
export const GAZE = { length: 470, half: 0.27, sweep: 1.05 };
/** The eye sits this far above the foot of a watcher. */
export const EYE_HEIGHT = 92;
const PLATE_RADIUS = 34;
const DART = { delay: 0.32, volley: 3, gap: 0.13, spread: 24, speed: 1050, damage: 26, rest: 2.6, life: 1.2 };
const TEETH = { delay: 0.5, bite: 0.16, damage: 34, rest: 2.4 };
const WATCHER = { sure: 0.55, forget: 0.7, speed: 1250, damage: 38, rest: 1.7, blind: 7, call: 950 };

/** Every trap warns: a click, a crack in the floor, or light on your cloak. Monsters can set them off too. */
export class Traps {
  readonly all: Trap[] = [];
  readonly darts: Dart[] = [];
  private nextId = 1;
  private time = 0;

  constructor(private readonly isRock: IsRock) {}

  add(home: string, specs: TrapSpec[], damage: (x: number, y: number) => number): void {
    for (const { kind, x, y, wall = 0 } of specs) {
      const id = this.nextId++;
      this.all.push({
        id, home, kind, x: x * TILE, y: y * TILE, mouth: { x: x * TILE, y: wall * TILE + 10 }, damage: damage(x, y),
        state: 'set', t: 0, loosed: 0, gaze: Math.PI / 2, sure: 0, blind: 0,
      });
    }
  }

  remove(home: string): void {
    for (let i = this.all.length - 1; i >= 0; i--) if (this.all[i].home === home) this.all.splice(i, 1);
  }

  /** A blow or a bullet near the eye of a watcher shuts it for a while. */
  strike(at: Vec, reach: number): Trap[] {
    const hit = this.all.filter((t) => t.kind === 'watcher' && t.blind <= 0 && Math.hypot(t.x - at.x, t.y - at.y) < reach + 30);
    for (const t of hit) Object.assign(t, { blind: WATCHER.blind, sure: 0, state: 'set', t: 0 });
    return hit;
  }

  /** `quiet` stretches the time a trap needs to notice the player. */
  update(dt: number, player: Vec, vulnerable: boolean, quiet: number, battle: Battle): TrapEvent[] {
    this.time += dt;
    const events: TrapEvent[] = [];
    const hurt = (from: Vec, damage: number) => { if (vulnerable) events.push({ type: 'playerHit', from, damage }); };
    for (const trap of this.all) {
      trap.t += dt;
      if (trap.kind === 'watcher') this.watch(trap, dt, player, quiet, battle, events);
      else this.wait(trap, player, quiet, battle, events, hurt);
    }

    for (let i = this.darts.length - 1; i >= 0; i--) {
      const dart = this.darts[i];
      const steps = Math.ceil((Math.hypot(dart.vx, dart.vy) * dt) / 20);
      for (let s = 0; s < steps; s++) {
        dart.x += (dart.vx * dt) / steps;
        dart.y += (dart.vy * dt) / steps;
        if (this.lands(dart, player, vulnerable, battle, events, hurt)) {
          this.darts.splice(i, 1);
          break;
        }
      }
      dart.life -= dt;
      if (dart.life <= 0 && this.darts[i] === dart) this.darts.splice(i, 1);
    }
    return events;
  }

  private lands(dart: Dart, player: Vec, vulnerable: boolean, battle: Battle, events: TrapEvent[], hurt: (from: Vec, damage: number) => void): boolean {
    if (rockAt(this.isRock, TILE, dart.x, dart.y)) {
      events.push({ type: 'dartStopped', at: { x: dart.x, y: dart.y } });
      return true;
    }
    if (vulnerable && gap(dart, player) < PLAYER_RADIUS + 6) {
      hurt({ x: dart.x - dart.vx, y: dart.y - dart.vy }, dart.damage);
      return true;
    }
    const enemy = battle.enemies.find((e) => !BESTIARY[e.kind].boss && !BESTIARY[e.kind].hides && gap(dart, e) < BESTIARY[e.kind].radius);
    if (!enemy) return false;
    const speed = Math.hypot(dart.vx, dart.vy);
    battle.harm(enemy, Math.round(dart.damage), { x: dart.vx / speed, y: dart.vy / speed });
    return true;
  }

  private wait(trap: Trap, player: Vec, quiet: number, battle: Battle, events: TrapEvent[], hurt: (from: Vec, damage: number) => void): void {
    const teeth = trap.kind === 'teeth';
    const reach = teeth ? TEETH_RADIUS * 0.85 : PLATE_RADIUS;
    if (trap.state === 'set') {
      const chasing = battle.enemies.some((e) => e.state !== 'idle' && !BESTIARY[e.kind].boss && gap(e, trap) < reach);
      if (gap(player, trap) >= reach && !chasing) return;
      Object.assign(trap, { state: 'armed', t: 0, loosed: 0 });
      events.push({ type: 'trapArmed', trap });
      return;
    }
    if (trap.state === 'spent') {
      if (trap.t > (teeth ? TEETH.rest : DART.rest)) Object.assign(trap, { state: 'set', t: 0 });
      return;
    }

    if (teeth) {
      if (trap.t < TEETH.delay * quiet) return;
      Object.assign(trap, { state: 'spent', t: 0 });
      events.push({ type: 'trapSprung', trap });
      if (gap(player, trap) < TEETH_RADIUS + PLAYER_RADIUS * 0.4) hurt(trap, TEETH.damage * trap.damage);
      for (const e of [...battle.enemies]) {
        if (!BESTIARY[e.kind].boss && !BESTIARY[e.kind].hides && gap(e, trap) < TEETH_RADIUS) battle.harm(e, Math.round(TEETH.damage * trap.damage), { x: 0, y: -1 });
      }
      return;
    }
    if (trap.t < DART.delay * quiet + trap.loosed * DART.gap) return;
    if (trap.loosed === 0) events.push({ type: 'trapSprung', trap });
    const x = trap.mouth.x + (trap.loosed - (DART.volley - 1) / 2) * DART.spread;
    this.darts.push({ id: this.nextId++, x, y: trap.mouth.y, vx: 0, vy: DART.speed, life: DART.life, damage: DART.damage * trap.damage, heavy: false });
    if (++trap.loosed >= DART.volley) Object.assign(trap, { state: 'spent', t: 0 });
  }

  private watch(trap: Trap, dt: number, player: Vec, quiet: number, battle: Battle, events: TrapEvent[]): void {
    if (trap.blind > 0) {
      trap.blind -= dt;
      return;
    }
    if (trap.state === 'spent') {
      if (trap.t > WATCHER.rest) Object.assign(trap, { state: 'set', t: 0 });
      return;
    }
    const toward = Math.atan2(player.y - trap.y, player.x - trap.x);
    const inside = gap(player, trap) < GAZE.length && Math.abs(turnTo(trap.gaze, toward)) < GAZE.half && this.clear(trap, player);
    if (inside) {
      // Once it sees something, the gaze follows.
      trap.gaze += Math.max(-1, Math.min(1, turnTo(trap.gaze, toward) * 5)) * 1.5 * dt;
      if (trap.state === 'set') {
        Object.assign(trap, { state: 'armed', t: 0 });
        events.push({ type: 'trapArmed', trap });
      }
      trap.sure = Math.min(1, trap.sure + dt / (WATCHER.sure * quiet));
    } else {
      trap.sure = Math.max(0, trap.sure - dt / WATCHER.forget);
      if (trap.sure === 0) {
        trap.state = 'set';
        const want = Math.PI / 2 + Math.sin(this.time * 0.85 + trap.id * 1.9) * GAZE.sweep;
        trap.gaze += turnTo(trap.gaze, want) * Math.min(1, dt * 3);
      }
    }
    if (trap.sure < 1) return;
    Object.assign(trap, { state: 'spent', t: 0, sure: 0 });
    events.push({ type: 'spotted', trap });
    const way = { x: Math.cos(toward), y: Math.sin(toward) };
    this.darts.push({ id: this.nextId++, x: trap.x + way.x * 34, y: trap.y + way.y * 34, vx: way.x * WATCHER.speed, vy: way.y * WATCHER.speed, life: 0.8, damage: WATCHER.damage * trap.damage, heavy: true });
    battle.rouse(trap, WATCHER.call);
  }

  /** Length of the gaze before it meets rock. */
  sight(trap: Trap): number {
    for (let d = 40; d < GAZE.length; d += 16) {
      if (rockAt(this.isRock, TILE, trap.x + Math.cos(trap.gaze) * d, trap.y + Math.sin(trap.gaze) * d)) return d;
    }
    return GAZE.length;
  }

  private clear(from: Vec, to: Vec): boolean {
    const steps = Math.ceil(gap(from, to) / 40);
    for (let i = 1; i < steps; i++) {
      if (rockAt(this.isRock, TILE, from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)) return false;
    }
    return true;
  }
}

const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
