import { PLAYER_RADIUS, TILE } from '../config';
import { moveCircle, rockAt, type IsRock } from '../world/collision';
import type { Rng } from '../world/rng';
import type { Gun } from './armoury';
import { BESTIARY, type Attack, type Kind } from './bestiary';
import { heft, type Blow } from './combo';
import { PLAIN, crown, type Power } from './threat';

export interface Vec { x: number; y: number }
export type State = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger';

export interface Enemy {
  id: number;
  kind: Kind;
  /** Chunk that spawned it. */
  home: string;
  spawn: Vec;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  power: Power;
  crowned: boolean;
  /** Summoned by a boss. It holds no breath, and leaves when the boss does. */
  called: boolean;
  /** Strikes of the current attack that are done. */
  chain: number;
  state: State;
  /** Seconds spent in the current state. */
  t: number;
  aim: Vec;
  attack: Attack | null;
  wavesDone: number;
  connected: boolean;
  push: Vec;
  /** Seconds left of walking around a rock, and the side it goes round. */
  detour: number;
  /** Parries since a boss last lost its footing. */
  shaken: number;
  /** Name of its own, for those worth remembering. */
  title?: string;
  side: 1 | -1;
}

export interface Shot { id: number; kind: Kind; x: number; y: number; vx: number; vy: number; life: number; damage: number }
export interface Bullet { id: number; x: number; y: number; vx: number; vy: number; life: number; damage: number; pierce: boolean; hit: Set<number>; radius: number; flight?: Gun['flight']; gun: string; /** A returning blade on its way home. */ back?: boolean }
export interface Thorn extends Hazard { hit: Set<number> }
export interface Hazard { id: number; kind: Kind; x: number; y: number; radius: number; delay: number; life: number; damage: number }

export type BattleEvent =
  | { type: 'playerHit'; from: Vec; damage: number }
  | { type: 'wounded'; enemy: Enemy; way: Vec; damage: number; /** Done by fire or water, not by the player. */ quiet: boolean }
  | { type: 'slain'; enemy: Enemy; way: Vec; breath: number }
  | { type: 'charging'; enemy: Enemy }
  | { type: 'released'; enemy: Enemy }
  | { type: 'noticed'; enemy: Enemy }
  | { type: 'bossWoke'; enemy: Enemy }
  | { type: 'bossRested'; enemy: Enemy }
  | { type: 'bossEnraged'; enemy: Enemy }
  | { type: 'blinked'; from: Vec; to: Vec; enemy: Enemy }
  | { type: 'erupted'; hazard: Hazard }
  | { type: 'struckRock'; at: Vec }
  /** `open` is true if the next blow will land three times as hard. */
  | { type: 'parried'; enemy: Enemy; open: boolean }
  | { type: 'deflected'; at: Vec }
  | { type: 'riposte'; enemy: Enemy }
  | { type: 'arced'; from: Vec; to: Vec }
  /** Fire or hot lead came to rest here. */
  | { type: 'spent'; at: Vec; hot: boolean }
  | { type: 'caught'; gun: string };

const AIM_LOCK = 0.7;
const GIVE_UP = 1.8;
const BOSS_LEASH = 1450;
const RETREAT_LIMIT = 5;
const DETOUR_ANGLE = 1.45;
const DETOUR_SECONDS = 0.6;
const ENRAGE_SPEED = 0.75;
const SHOT_RADIUS = 14;
const SHOT_LIFE = 4;
const HAZARD_WARNING = 0.6;
const HAZARD_LIFE = 0.2;
const SPIKE_GAP = 96;
const SPIKE_STAGGER = 0.07;
const BULLET_KNOCKBACK = 80;
/** Share of the first warning before a strike that follows another. */
const CHAIN_WINDUP = 0.6;
/** A common monster that wakes calls the others this close. */
const CALL_RADIUS = 430;
/** Common monsters do not walk straight into a gun. */
const WEAVE = { from: 230, angle: 0.75, pace: 3.4 };
const BULLET_RADIUS = 9;
const BULLET_STEP = 24;
const SEEK = { sight: 620, turn: 5.5 };
const RETURN = { radius: 27, speed: 1080, catch: 44 };
const RIDE_RADIUS = 58;
/** A kettle that lands boils a few times. */
const BOIL = { times: 4, every: 0.42, radius: 135 };
/** A parry works in the last moment of the warning, and while a lunge is on its way. */
const PARRY = { before: 0.17, shot: 105, after: 1.7, boss: 2.3, needs: 3, power: 2.6, knock: 260 };
const ARC = { leaps: 3, reach: 330, fade: 0.75 };
/** A body that lunges over ice does not stop where it wants to. */
const SLIDE = 0.55;
const THORNS = { count: 5, gap: 82, radius: 60, stagger: 0.05 };

/** All fight rules, without rendering. The scene feeds it time and draws what it reports. */
export class Battle {
  readonly enemies: Enemy[] = [];
  readonly shots: Shot[] = [];
  readonly hazards: Hazard[] = [];
  readonly bullets: Bullet[] = [];
  readonly thorns: Thorn[] = [];
  private events: BattleEvent[] = [];
  private nextId = 1;
  /** Homes whose boss is gone, so that what it called can leave. */
  private readonly quiet = new Set<string>();

  /** `isHaven` marks places where common monsters leave the player alone. */
  constructor(private readonly isRock: IsRock, private readonly rng: Rng, private readonly isHaven: (at: Vec) => boolean = () => false, private readonly isIce: (at: Vec) => boolean = () => false) {}

  spawn(kind: Kind, x: number, y: number, home: string, base = PLAIN, crowned = false): Enemy {
    const power = crowned ? crown(base) : base;
    const maxHp = Math.round(BESTIARY[kind].hp * power.hp);
    const enemy: Enemy = {
      id: this.nextId++, kind, home, spawn: { x, y }, x, y, hp: maxHp, maxHp, power, crowned, called: false, chain: 0, state: 'idle', t: 0,
      aim: { x: 1, y: 0 }, attack: null, wavesDone: 0, connected: false, push: { x: 0, y: 0 }, detour: 0, side: 1, shaken: 0,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  despawn(home?: string): void {
    remove(this.enemies, (e) => home === undefined || e.home === home);
    if (home === undefined) {
      this.shots.length = 0;
      this.hazards.length = 0;
      this.bullets.length = 0;
      this.thorns.length = 0;
    }
  }

  get activeBoss(): Enemy | null {
    return this.enemies.find((e) => BESTIARY[e.kind].boss && e.state !== 'idle') ?? null;
  }

  isEnraged(e: Enemy): boolean {
    return Boolean(BESTIARY[e.kind].boss) && e.hp <= e.maxHp / 2;
  }

  /** Wind-up progress 0..1, used for the warning pose. */
  windup(e: Enemy): number {
    return e.state === 'windup' && e.attack ? Math.min(1, e.t / this.warning(e)) : 0;
  }

  /** Swing of the player: hits everything inside a cone. */
  strike(from: Vec, aim: Vec, { reach, halfAngle, damage, knockback, staggers, parry = 0, riposte = 1 }: Blow): number {
    let hits = 0;
    if (parry) this.deflect(from, aim, halfAngle, damage);
    for (const e of [...this.enemies]) {
      const { radius, boss } = BESTIARY[e.kind];
      const d = distance(from, e);
      if (d > reach + radius) continue;
      const to = direction(from, e);
      const touching = d < radius + PLAYER_RADIUS;
      if (!touching && to.x * aim.x + to.y * aim.y < Math.cos(halfAngle)) continue;
      hits++;
      if (parry && this.canParry(e, parry)) {
        this.turnAside(e, to);
        continue;
      }
      if (e.state === 'stagger') {
        this.events.push({ type: 'riposte', enemy: e });
        this.enter(e, 'recover');
        if (!boss) e.push = { x: to.x * knockback * 1.6, y: to.y * knockback * 1.6 };
        this.harm(e, damage * PARRY.power * riposte, to);
        continue;
      }
      if (!boss) e.push = { x: to.x * knockback, y: to.y * knockback };
      if (staggers && !boss && e.state === 'windup') this.enter(e, 'recover');
      this.harm(e, damage, to);
    }
    return hits;
  }

  private canParry(e: Enemy, window: number): boolean {
    const { attack } = e;
    if (attack?.type !== 'lunge' && attack?.type !== 'slam') return false;
    if (e.state === 'windup') return this.warning(e) - e.t <= PARRY.before * window;
    return e.state === 'strike' && attack.type === 'lunge' && !e.connected;
  }

  /** A common monster is open at once. A boss only loses its footing after several parries. */
  private turnAside(e: Enemy, to: Vec): void {
    const { boss } = BESTIARY[e.kind];
    const open = !boss || ++e.shaken >= PARRY.needs;
    if (open) e.shaken = 0;
    this.enter(e, open ? 'stagger' : 'recover');
    if (!boss) e.push = { x: to.x * PARRY.knock, y: to.y * PARRY.knock };
    this.events.push({ type: 'parried', enemy: e, open });
  }

  /** Sends shots back the way they came. */
  private deflect(from: Vec, aim: Vec, halfAngle: number, damage: number): void {
    remove(this.shots, (s) => {
      const to = direction(from, s);
      if (distance(from, s) > PARRY.shot || to.x * aim.x + to.y * aim.y < Math.cos(halfAngle)) return false;
      this.bullets.push({ id: this.nextId++, x: s.x, y: s.y, vx: -s.vx * 1.8, vy: -s.vy * 1.8, life: 1.2, damage: damage * 2, pierce: false, hit: new Set(), radius: SHOT_RADIUS, gun: 'deflected' });
      this.events.push({ type: 'deflected', at: { x: s.x, y: s.y } });
      return true;
    });
  }

  /** Burns every monster that a body passes through, once per `hit` set. */
  graze(from: Vec, damage: number, hit: Set<number>): void {
    for (const e of [...this.enemies]) {
      if (hit.has(e.id) || distance(from, e) > BESTIARY[e.kind].radius + PLAYER_RADIUS + 10) continue;
      hit.add(e.id);
      this.harm(e, damage, direction(from, e));
    }
  }

  shoot(from: Vec, aim: Vec, gun: Gun): void {
    const base = Math.atan2(aim.y, aim.x);
    for (let i = 0; i < gun.pellets; i++) {
      const even = gun.pellets === 1 ? this.rng() - 0.5 : i / (gun.pellets - 1) - 0.5;
      const a = base + even * gun.spread;
      this.bullets.push({
        id: this.nextId++, x: from.x, y: from.y, vx: Math.cos(a) * gun.speed, vy: Math.sin(a) * gun.speed,
        life: gun.life, damage: gun.damage, pierce: gun.pierce, hit: new Set(), gun: gun.id, flight: gun.flight,
        radius: gun.flight === 'return' ? RETURN.radius : gun.flight === 'ride' ? RIDE_RADIUS : BULLET_RADIUS,
      });
    }
  }

  /** A row of thorns that runs from the player along `aim`. It stops at rock, and hurts each monster once. */
  thorn(from: Vec, aim: Vec, damage: number): void {
    const hit = new Set<number>();
    for (let i = 1; i <= THORNS.count; i++) {
      const at = { x: from.x + aim.x * i * THORNS.gap, y: from.y + aim.y * i * THORNS.gap };
      if (rockAt(this.isRock, TILE, at.x, at.y)) return;
      this.thorns.push({ id: this.nextId++, kind: 'abbot', ...at, radius: THORNS.radius, delay: i * THORNS.stagger, life: 0, damage, hit });
    }
  }

  /** `cover` is the share of their normal sight that monsters have of the player. */
  update(dt: number, player: Vec, vulnerable: boolean, cover = 1): BattleEvent[] {
    remove(this.bullets, (b) => this.fly(b, dt, player));
    this.grow(dt);
    const sheltered = this.isHaven(player);
    for (const e of this.enemies) this.think(e, dt, player, sheltered, cover);
    if (this.quiet.size) remove(this.enemies, (e) => e.called && this.quiet.has(e.home));
    this.quiet.clear();
    this.separate();

    let hit: { from: Vec; damage: number } | null = null;
    // Several things can land in one frame. Only the worst one counts.
    const land = (from: Vec, damage: number) => { if (!hit || damage > hit.damage) hit = { from, damage }; };
    for (const e of this.enemies) {
      const striking = e.state === 'strike' && e.attack?.type === 'lunge' && !e.connected;
      if (striking && distance(e, player) < BESTIARY[e.kind].radius + PLAYER_RADIUS + 8) {
        e.connected = true;
        land({ x: e.x, y: e.y }, e.attack!.damage * e.power.damage);
      }
    }
    remove(this.shots, (s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (distance(s, player) < SHOT_RADIUS + PLAYER_RADIUS - 6 && vulnerable) {
        land({ x: s.x - s.vx, y: s.y - s.vy }, s.damage);
        return true;
      }
      const gone = s.life <= 0 || rockAt(this.isRock, TILE, s.x, s.y);
      if (gone) this.events.push({ type: 'spent', at: { x: s.x, y: s.y }, hot: s.kind === 'candle' });
      return gone;
    });
    remove(this.hazards, (h) => {
      const waiting = h.delay > 0;
      h.delay -= dt;
      if (h.delay > 0) return false;
      if (waiting) this.events.push({ type: 'erupted', hazard: h });
      h.life -= dt;
      if (distance(h, player) < h.radius + PLAYER_RADIUS * 0.4) land({ x: h.x, y: h.y }, h.damage);
      return h.life <= 0;
    });

    if (hit && vulnerable) this.events.push({ type: 'playerHit', ...(hit as { from: Vec; damage: number }) });
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Moves in short steps so fast bullets cannot skip over anything. Returns true when spent. */
  private fly(b: Bullet, dt: number, player: Vec): boolean {
    if (b.flight === 'seek') this.seek(b, dt);
    if (b.back) {
      const home = direction(b, player);
      Object.assign(b, { vx: home.x * RETURN.speed, vy: home.y * RETURN.speed });
      if (distance(b, player) < Math.max(RETURN.catch, RETURN.speed * dt)) {
        this.events.push({ type: 'caught', gun: b.gun });
        return true;
      }
    }
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / BULLET_STEP));
    for (let i = 0; i < steps; i++) {
      b.x += (b.vx * dt) / steps;
      b.y += (b.vy * dt) / steps;
      // On the way home it passes over rock, so it cannot be lost.
      if (!b.back && rockAt(this.isRock, TILE, b.x, b.y)) {
        this.events.push({ type: 'struckRock', at: { x: b.x, y: b.y } });
        if (b.flight === 'lob') this.boil(b);
        if (b.flight !== 'return') return true;
        this.turnBack(b);
        return false;
      }
      for (const e of [...this.enemies]) {
        const { radius, boss } = BESTIARY[e.kind];
        if (b.hit.has(e.id) || distance(b, e) > radius + b.radius) continue;
        b.hit.add(e.id);
        const way = direction({ x: 0, y: 0 }, { x: b.vx, y: b.vy });
        if (!boss) e.push = { x: e.push.x + way.x * BULLET_KNOCKBACK * heft(b.damage), y: e.push.y + way.y * BULLET_KNOCKBACK * heft(b.damage) };
        if (b.flight === 'lob') {
          this.boil(b);
          return true;
        }
        this.harm(e, b.damage, way);
        if (b.flight === 'arc') this.leap(b, e);
        if (!b.pierce) return true;
      }
    }
    b.life -= dt;
    if (b.life > 0 || b.back) return false;
    if (b.flight === 'lob') this.boil(b);
    if (!b.flight) this.events.push({ type: 'spent', at: { x: b.x, y: b.y }, hot: true });
    if (b.flight !== 'return') return true;
    this.turnBack(b);
    return false;
  }

  /** Runs from one monster to the next, a little weaker each time. It gives no hidden one away. */
  private leap(b: Bullet, first: Enemy): void {
    let from: Vec = { x: first.x, y: first.y };
    let { damage } = b;
    for (let i = 0; i < ARC.leaps; i++) {
      const next = this.enemies.filter((e) => !b.hit.has(e.id) && distance(from, e) < ARC.reach && !(e.state === 'idle' && BESTIARY[e.kind].hides))
        .sort((p, q) => distance(from, p) - distance(from, q))[0];
      if (!next) return;
      b.hit.add(next.id);
      damage *= ARC.fade;
      const to = { x: next.x, y: next.y };
      this.events.push({ type: 'arced', from, to });
      this.harm(next, damage, direction(from, to));
      from = to;
    }
  }

  private boil({ x, y, damage }: Bullet): void {
    for (let i = 0; i < BOIL.times; i++) {
      this.thorns.push({ id: this.nextId++, kind: 'matron', x, y, radius: BOIL.radius, delay: 0.02 + i * BOIL.every, life: 0, damage, hit: new Set() });
    }
  }

  private turnBack(b: Bullet): void {
    b.back = true;
    b.hit.clear();
  }

  /** Bends toward the closest monster in sight. It ignores what hides, so it never gives a mimic away. */
  private seek(b: Bullet, dt: number): void {
    let prey: Enemy | null = null;
    let near = SEEK.sight;
    for (const e of this.enemies) {
      const d = distance(b, e);
      if (d >= near || b.hit.has(e.id) || (e.state === 'idle' && BESTIARY[e.kind].hides) || !this.sees(b, e)) continue;
      near = d;
      prey = e;
    }
    if (!prey) return;
    const now = Math.atan2(b.vy, b.vx);
    const want = Math.atan2(prey.y - b.y, prey.x - b.x) - now;
    const turn = Math.max(-SEEK.turn * dt, Math.min(SEEK.turn * dt, Math.atan2(Math.sin(want), Math.cos(want))));
    const speed = Math.hypot(b.vx, b.vy);
    Object.assign(b, { vx: Math.cos(now + turn) * speed, vy: Math.sin(now + turn) * speed });
  }

  private grow(dt: number): void {
    remove(this.thorns, (h) => {
      h.delay -= dt;
      if (h.delay > 0) return false;
      this.events.push({ type: 'erupted', hazard: h });
      for (const e of [...this.enemies]) {
        if (h.hit.has(e.id) || distance(h, e) > h.radius + BESTIARY[e.kind].radius) continue;
        h.hit.add(e.id);
        this.harm(e, h.damage, direction(h, e));
      }
      return true;
    });
  }

  private think(e: Enemy, dt: number, player: Vec, sheltered: boolean, cover: number): void {
    const beast = BESTIARY[e.kind];
    e.t += dt;
    if (e.push.x || e.push.y) {
      this.move(e, e.push.x * dt, e.push.y * dt);
      const fade = Math.exp(-dt * (this.isIce(e) ? 2.6 : 9));
      e.push = Math.hypot(e.push.x, e.push.y) < 20 ? { x: 0, y: 0 } : { x: e.push.x * fade, y: e.push.y * fade };
    }

    const d = distance(e, player);
    if (beast.boss && e.state !== 'idle' && distance(e.spawn, player) > BOSS_LEASH) {
      Object.assign(e, { ...e.spawn, hp: e.maxHp, attack: null });
      this.quiet.add(e.home);
      this.enter(e, 'idle');
      this.events.push({ type: 'bossRested', enemy: e });
      return;
    }

    if (sheltered && !beast.boss && (e.state === 'idle' || e.state === 'chase')) {
      if (e.state === 'chase') this.retreat(e, dt);
      return;
    }

    switch (e.state) {
      case 'idle':
        if (!beast.hides && d < beast.sight * cover && this.sees(e, player)) this.wake(e);
        return;
      case 'chase': {
        if (!beast.boss && d > beast.sight * GIVE_UP * cover) return this.enter(e, 'idle');
        e.aim = direction(e, player);
        const choices = beast.attacks.filter((a) => d >= a.reach[0] && d <= a.reach[1] && (!a.enraged || this.isEnraged(e)) && (a.type !== 'call' || this.enemies.filter((o) => o.called && o.home === e.home).length < a.most));
        if (choices.length && e.t > 0.25 && this.sees(e, player)) {
          e.attack = choices[Math.floor(this.rng() * choices.length)];
          e.chain = 0;
          this.events.push({ type: 'charging', enemy: e });
          return this.enter(e, 'windup');
        }
        const speed = beast.speed * (this.isEnraged(e) ? 1.25 : 1);
        if (d > beast.radius + PLAYER_RADIUS + 12) this.walk(e, speed * dt, dt, !beast.boss && d > WEAVE.from ? Math.sin(e.t * WEAVE.pace + e.id * 2.1) * WEAVE.angle : 0);
        return;
      }
      case 'windup': {
        const length = this.warning(e);
        // The aim freezes late in the wind-up, so a well timed dodge always works.
        if (e.t < length * AIM_LOCK) e.aim = direction(e, player);
        if (e.t < length) return;
        e.connected = false;
        e.wavesDone = 0;
        this.enter(e, 'strike');
        this.events.push({ type: 'released', enemy: e });
        this.release(e, e.attack!, player);
        return;
      }
      case 'strike': {
        const attack = e.attack!;
        if (attack.type === 'lunge') {
          // Fast out, slow in. The average speed, and so the distance, stays as listed.
          const speed = attack.speed * (1.35 - 0.7 * Math.min(1, e.t / attack.active));
          this.move(e, e.aim.x * speed * dt, e.aim.y * speed * dt);
        }
        if (attack.type === 'shots' && e.wavesDone < (attack.waves ?? 1) && e.t >= (attack.active / (attack.waves ?? 1)) * e.wavesDone) {
          this.fire(e, attack);
        }
        if (e.t < attack.active) return;
        if (attack.type === 'lunge' && this.isIce(e)) e.push = { x: e.aim.x * attack.speed * SLIDE, y: e.aim.y * attack.speed * SLIDE };
        if (e.chain < (attack.again ?? 0) && distance(e, player) < attack.reach[1] * 1.3) {
          e.chain++;
          this.events.push({ type: 'charging', enemy: e });
          return this.enter(e, 'windup');
        }
        this.enter(e, 'recover');
        return;
      }
      case 'stagger':
        if (e.t >= (beast.boss ? PARRY.boss : PARRY.after)) this.enter(e, 'chase');
        return;
      case 'recover':
        if (e.t >= this.duration(e, e.attack!.recover)) this.enter(e, 'chase');
    }
  }

  private walk(e: Enemy, step: number, dt: number, weave: number): void {
    const { x, y } = e;
    const around = e.detour > 0;
    const a = Math.atan2(e.aim.y, e.aim.x) + (around ? e.side * DETOUR_ANGLE : weave);
    this.move(e, Math.cos(a) * step, Math.sin(a) * step);
    e.detour = Math.max(0, e.detour - dt);
    if (Math.hypot(e.x - x, e.y - y) > step * 0.5) return;
    if (around) e.side = e.side === 1 ? -1 : 1;
    e.detour = DETOUR_SECONDS;
  }

  private retreat(e: Enemy, dt: number): void {
    if (distance(e, e.spawn) < 20 || e.t > RETREAT_LIMIT) return this.enter(e, 'idle');
    const { speed } = BESTIARY[e.kind];
    e.aim = direction(e, e.spawn);
    this.move(e, e.aim.x * speed * dt, e.aim.y * speed * dt);
  }

  private release(e: Enemy, attack: Attack, player: Vec): void {
    const { rng } = this;
    if (attack.type === 'slam') this.hazard(e, e.x + e.aim.x * 50, e.y + e.aim.y * 50, attack.radius, 0.25);
    if (attack.type === 'spikes') {
      const fans = attack.fans ?? 1;
      const base = Math.atan2(e.aim.y, e.aim.x);
      for (let f = 0; f < fans; f++) {
        const a = base + (f - (fans - 1) / 2) * 0.55;
        for (let i = 1; i <= attack.count; i++) {
          this.hazard(e, e.x + Math.cos(a) * i * SPIKE_GAP, e.y + Math.sin(a) * i * SPIKE_GAP, attack.radius, HAZARD_WARNING + i * SPIKE_STAGGER);
        }
      }
    }
    if (attack.type === 'rain') {
      for (let i = 0; i < attack.count; i++) {
        const a = rng() * Math.PI * 2;
        const r = i === 0 ? 0 : 90 + rng() * 330;
        this.hazard(e, player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, attack.radius, 0.85 + rng() * 0.7);
      }
    }
    if (attack.type === 'blink') this.blink(e, player);
    if (attack.type === 'call') this.call(e, attack);
  }

  private call(e: Enemy, { kind, count }: Extract<Attack, { type: 'call' }>): void {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(e.aim.y, e.aim.x) + (i % 2 ? -1 : 1) * (1 + this.rng() * 0.8);
      const { radius } = BESTIARY[kind];
      const at = moveCircle(this.isRock, TILE, e, { x: Math.cos(a) * 150, y: Math.sin(a) * 150 }, radius);
      const small = this.spawn(kind, at.x, at.y, e.home, { ...e.power, hp: e.power.hp * 0.6, breath: 0 });
      small.called = true;
      this.enter(small, 'chase');
      this.events.push({ type: 'blinked', from: at, to: at, enemy: small });
    }
  }

  private fire(e: Enemy, attack: Extract<Attack, { type: 'shots' }>): void {
    const ring = attack.spread >= Math.PI * 2;
    const base = Math.atan2(e.aim.y, e.aim.x) + (ring ? (e.wavesDone * Math.PI) / attack.count : 0);
    for (let i = 0; i < attack.count; i++) {
      const share = ring ? i / attack.count : attack.count === 1 ? 0 : i / (attack.count - 1) - 0.5;
      const a = base + share * attack.spread;
      this.shots.push({ id: this.nextId++, kind: e.kind, x: e.x, y: e.y, vx: Math.cos(a) * attack.speed, vy: Math.sin(a) * attack.speed, life: SHOT_LIFE, damage: attack.damage * e.power.damage });
    }
    e.wavesDone++;
  }

  private hazard(e: Enemy, x: number, y: number, radius: number, delay: number): void {
    if (rockAt(this.isRock, TILE, x, y)) return;
    this.hazards.push({ id: this.nextId++, kind: e.kind, x, y, radius, delay, life: HAZARD_LIFE, damage: e.attack!.damage * e.power.damage });
  }

  private blink(e: Enemy, player: Vec): void {
    const { radius } = BESTIARY[e.kind];
    for (let i = 0; i < 16; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = 270 + this.rng() * 110;
      const to = { x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r };
      const free = moveCircle(this.isRock, TILE, to, { x: 0, y: 0 }, radius);
      const settled = free.x === to.x && free.y === to.y && !rockAt(this.isRock, TILE, to.x, to.y);
      if (!settled || !this.sees(to, player)) continue;
      this.events.push({ type: 'blinked', from: { x: e.x, y: e.y }, to, enemy: e });
      Object.assign(e, to);
      return;
    }
  }

  harm(e: Enemy, damage: number, way: Vec, quiet = false): void {
    const wasEnraged = this.isEnraged(e);
    const { shell } = BESTIARY[e.kind];
    e.hp -= shell && (e.state === 'idle' || e.state === 'chase') ? damage * shell : damage;
    if (e.hp <= 0) {
      const [min, max] = BESTIARY[e.kind].breath;
      remove(this.enemies, (other) => other === e);
      if (BESTIARY[e.kind].boss) {
        this.shots.length = 0;
        this.hazards.length = 0;
        this.quiet.add(e.home);
      }
      this.events.push({ type: 'slain', enemy: e, way, breath: Math.round((min + this.rng() * (max - min)) * e.power.breath) });
      return;
    }
    this.events.push({ type: 'wounded', enemy: e, way, damage, quiet });
    if (!wasEnraged && this.isEnraged(e)) this.events.push({ type: 'bossEnraged', enemy: e });
    if (e.state === 'idle') this.wake(e);
  }

  wake(e: Enemy): void {
    this.enter(e, 'chase');
    const { boss, hides } = BESTIARY[e.kind];
    this.events.push({ type: boss ? 'bossWoke' : 'noticed', enemy: e });
    if (!boss && !hides) this.rouse(e, CALL_RADIUS);
  }

  /** Wakes common monsters near a point. What hides stays hidden. */
  rouse(at: Vec, radius: number): void {
    for (const e of this.enemies) {
      const { boss, hides } = BESTIARY[e.kind];
      if (e.state !== 'idle' || boss || hides || distance(e, at) > radius) continue;
      this.enter(e, 'chase');
      this.events.push({ type: 'noticed', enemy: e });
    }
  }

  private enter(e: Enemy, state: State): void {
    e.state = state;
    e.t = 0;
  }

  private warning(e: Enemy): number {
    return this.duration(e, e.attack!.windup * (e.chain ? CHAIN_WINDUP : 1));
  }

  private duration(e: Enemy, seconds: number): number {
    return this.isEnraged(e) ? seconds * ENRAGE_SPEED : seconds;
  }

  private move(e: Enemy, dx: number, dy: number): void {
    Object.assign(e, moveCircle(this.isRock, TILE, e, { x: dx, y: dy }, BESTIARY[e.kind].radius));
  }

  private sees(from: Vec, to: Vec): boolean {
    const steps = Math.ceil(distance(from, to) / (TILE / 2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (rockAt(this.isRock, TILE, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
    }
    return true;
  }

  private separate(): void {
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const overlap = BESTIARY[a.kind].radius + BESTIARY[b.kind].radius - distance(a, b);
        if (overlap <= 0) continue;
        const n = direction(a, b);
        const shift = Math.min(3, overlap / 2);
        this.move(a, -n.x * shift, -n.y * shift);
        this.move(b, n.x * shift, n.y * shift);
      }
    }
  }
}

function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function direction(a: Vec, b: Vec): Vec {
  const d = distance(a, b);
  return d < 1e-6 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

function remove<T>(list: T[], gone: (item: T) => boolean): void {
  let kept = 0;
  for (const item of list) if (!gone(item)) list[kept++] = item;
  list.length = kept;
}
