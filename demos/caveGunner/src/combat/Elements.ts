import { PLAYER_RADIUS, TILE } from '../config';
import { inPuddle, type Puddle } from '../world/ground';
import type { Rng } from '../world/rng';
import type { Battle, Vec } from './Battle';
import { BESTIARY } from './bestiary';

export interface Flame { x: number; y: number; t: number; spread: boolean }
/** Water that lightning has chosen. `t` counts up to the strike, and then through it. */
export interface LivePool { puddle: Puddle; t: number; struck: boolean }

export type ElementEvent =
  | { type: 'caught'; at: Vec }
  | { type: 'crackling'; pool: LivePool }
  | { type: 'struck'; pool: LivePool }
  | { type: 'playerHit'; from: Vec; damage: number };

const FIRE = { life: 3.4, spreads: 0.7, burnt: 45, radius: 46, damage: 13, every: 0.55, most: 90 };
/** The warning is longer than that of any monster, because the whole pool is the hit area. */
export const LIGHTNING = { warning: 1.25, life: 0.45, damage: 42, gap: [5, 11], reach: 760 };
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Fire that runs through grass, and storm water that carries lightning. Both hurt monsters as much as the player. */
export class Elements {
  readonly flames = new Map<string, Flame>();
  readonly pools: LivePool[] = [];
  private readonly burnt = new Map<string, number>();
  private nextBurn = 0;
  private nextStrike = 4;
  private time = 0;

  /** `fuel` is the chance, 0..1, that fire takes a cell from its neighbour. */
  constructor(private readonly fuel: (x: number, y: number) => number, private readonly rng: Rng) {}

  /** Sets fire to a point in pixels. Returns false if nothing there burns, unless `force` lights bare ground. */
  ignite(at: Vec, force = false): boolean {
    return this.light(Math.floor(at.x / TILE), Math.floor(at.y / TILE), force);
  }

  private light(x: number, y: number, force = false): boolean {
    const key = `${x},${y}`;
    if (this.flames.has(key) || this.flames.size >= FIRE.most) return false;
    if (!force && (this.fuel(x, y) <= 0 || this.time < (this.burnt.get(key) ?? -Infinity))) return false;
    this.flames.set(key, { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, t: 0, spread: false });
    return true;
  }

  /** Sends lightning into a pool after a warning. */
  charge(puddle: Puddle): void {
    if (!puddle.ice && !this.pools.some((pool) => pool.puddle === puddle)) this.pools.push({ puddle, t: 0, struck: false });
  }

  /** True where the grass is on fire or gone, so it hides nobody. In pixels. */
  isBurnt(x: number, y: number): boolean {
    const key = `${Math.floor(x / TILE)},${Math.floor(y / TILE)}`;
    return this.flames.has(key) || this.time < (this.burnt.get(key) ?? -Infinity);
  }

  clear(): void {
    this.flames.clear();
    this.pools.length = 0;
  }

  /** `storm` is 0..1. `power` multiplies damage with depth. */
  update(dt: number, player: Vec, vulnerable: boolean, storm: number, puddles: Puddle[], power: number, battle: Battle): ElementEvent[] {
    this.time += dt;
    const events: ElementEvent[] = [];
    this.burn(dt, events);
    this.gather(dt, player, storm, puddles, events);
    this.discharge(dt, player, vulnerable, power, battle, events);

    if (this.flames.size && this.time >= this.nextBurn) {
      this.nextBurn = this.time + FIRE.every;
      for (const e of [...battle.enemies]) {
        const { hides } = BESTIARY[e.kind];
        if (!(hides && e.state === 'idle') && this.flameAt(e)) battle.harm(e, FIRE.damage * power, { x: 0, y: -1 }, true);
      }
    }
    const flame = vulnerable ? this.flameAt(player) : null;
    if (flame) events.push({ type: 'playerHit', from: flame, damage: FIRE.damage * power });
    return events;
  }

  private flameAt(at: Vec): Flame | null {
    const [cx, cy] = [Math.floor(at.x / TILE), Math.floor(at.y / TILE)];
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      const flame = this.flames.get(`${x},${y}`);
      if (flame && Math.hypot(flame.x - at.x, flame.y - at.y) < FIRE.radius + PLAYER_RADIUS * 0.4) return flame;
    }
    return null;
  }

  private burn(dt: number, events: ElementEvent[]): void {
    for (const [key, flame] of [...this.flames]) {
      flame.t += dt;
      const [x, y] = key.split(',').map(Number);
      if (!flame.spread && flame.t >= FIRE.spreads) {
        flame.spread = true;
        for (const [dx, dy] of AROUND) if (this.rng() < this.fuel(x + dx, y + dy) && this.light(x + dx, y + dy)) events.push({ type: 'caught', at: { x: (x + dx + 0.5) * TILE, y: (y + dy + 0.5) * TILE } });
      }
      if (flame.t < FIRE.life) continue;
      this.flames.delete(key);
      if (this.fuel(x, y) > 0) this.burnt.set(key, this.time + FIRE.burnt);
    }
  }

  private gather(dt: number, player: Vec, storm: number, puddles: Puddle[], events: ElementEvent[]): void {
    if (storm < 0.5) return;
    this.nextStrike -= dt;
    if (this.nextStrike > 0) return;
    this.nextStrike = LIGHTNING.gap[0] + this.rng() * (LIGHTNING.gap[1] - LIGHTNING.gap[0]);
    const near = puddles.filter((p) => !p.ice && Math.hypot(p.x * TILE - player.x, p.y * TILE - player.y) < LIGHTNING.reach);
    const puddle = near[Math.floor(this.rng() * near.length)];
    if (!puddle) return;
    this.charge(puddle);
    events.push({ type: 'crackling', pool: this.pools[this.pools.length - 1] });
  }

  private discharge(dt: number, player: Vec, vulnerable: boolean, power: number, battle: Battle, events: ElementEvent[]): void {
    for (const pool of this.pools) {
      pool.t += dt;
      if (pool.struck || pool.t < LIGHTNING.warning) continue;
      pool.struck = true;
      events.push({ type: 'struck', pool });
      const wet = (at: Vec) => inPuddle(pool.puddle, at.x / TILE, at.y / TILE);
      for (const e of [...battle.enemies]) if (!(BESTIARY[e.kind].hides && e.state === 'idle') && wet(e)) battle.harm(e, LIGHTNING.damage * power, { x: 0, y: -1 }, true);
      if (vulnerable && wet(player)) events.push({ type: 'playerHit', from: { x: pool.puddle.x * TILE, y: pool.puddle.y * TILE }, damage: LIGHTNING.damage * power });
    }
    for (let i = this.pools.length - 1; i >= 0; i--) if (this.pools[i].t > LIGHTNING.warning + LIGHTNING.life) this.pools.splice(i, 1);
  }
}
