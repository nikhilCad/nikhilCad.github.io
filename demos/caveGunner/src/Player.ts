import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { COMBO } from './combat/combo';
import { PLAYER_RADIUS, TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { playOnce } from './effects';
import { Face } from './Face';
import { idleFrame, moveFrame, moveLength, RISE_MS, riseFrame, runFrame, sitFrame, STRIDE, SWINGS, type Move, type View } from './heroPose';
import { Flesh } from './motion';
import { Scarf } from './Scarf';
import type { Stats } from './combat/skills';
import { moveCircle, type IsRock } from './world/collision';

const LIGHT = 0.26;
const SPEED = 440;
const MAX_STEP_MS = 40;
const MAX_TRAVEL = 14;
/** Milliseconds until the next swing can start, for each step of the combo. */
const CHAIN = [320, 320, 500];
const COMBO_MEMORY = 420;
const SWING = { moveFactor: 0.3, step: 430 };
const TURN_MS = 55;
/** Time to reach full speed, and to stop. */
const EASE_MS = { start: 45, stop: 70 };
const DASH = { duration: 190, cooldown: 700, speed: 1250, safe: 250 };
const HURT = { safe: 700, stagger: 170, speed: 620 };
/** Drinking is slow, and a hit spills it. */
const SIP = { length: 850, lands: 620, moveFactor: 0.32 };
const WEAK = 0.3;
/** On ice it takes this many times longer to start and to stop. */
const ICE = { start: 7, stop: 12, skate: 1.2 };
const INPUT_BUFFER_MS = 220;
const THREAT_RADIUS = 480;
/** Warm and safe for this long, the wanderer falls asleep. */
const DOZE_AFTER_MS = 9000;

export type PlayerSound = 'step' | 'swing' | 'heave' | 'dash' | 'sip';
type Action = 'left' | 'right' | 'up' | 'down' | 'swing' | 'dash';

export class Player extends Phaser.GameObjects.Sprite {
  hp: number;
  sips: number;
  /** False once a gun takes over the mouse button. */
  clickSwings = true;
  private readonly keys: Record<Action, Phaser.Input.Keyboard.Key[]>;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly light: Phaser.GameObjects.Image;
  private readonly wisp: Phaser.GameObjects.Sprite;
  private facing: View = 'down';
  private aim: Vec = { x: 0, y: 1 };
  private clickAim: Vec | null = null;
  private drift: Vec = { x: 0, y: 0 };
  private now = 0;
  private combo = 0;
  private turnAt = -Infinity;
  private stopAt = -Infinity;
  private pace: Vec = { x: 0, y: 0 };
  private travelled = 0;
  private readonly flesh = new Flesh();
  private readonly scarf: Scarf;
  private swingAt = -Infinity;
  private swingLanded = true;
  private sipAt = -Infinity;
  private sipLanded = true;
  private dashAt = -Infinity;
  private hurtAt = -Infinity;
  private wantSwingAt = -Infinity;
  private wantDashAt = -Infinity;
  private ghostAt = 0;
  private lookUntil = -Infinity;
  private movedAt = 0;
  private readonly face: Face;
  private guardedUntil = -Infinity;
  private satAt: number | null = null;
  private roseAt = -Infinity;
  /** Set by the scene. True while tall grass closes over the wanderer. */
  hidden = false;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly isRock: IsRock, private readonly onSwing: (aim: Vec, combo: number) => void, private readonly onSound: (sound: PlayerSound) => void, public stats: Stats, private readonly isIce: (x: number, y: number) => boolean = () => false) {
    super(scene, x, y, 'hero');
    this.hp = stats.life;
    this.sips = stats.sips;
    this.shadow = scene.add.ellipse(x, y, 62, 22, 0x02060c, 0.5).setDepth(DEPTH.ground);
    scene.add.existing(this);
    this.face = new Face(scene);
    this.scarf = new Scarf(scene);
    this.setOrigin(0.5, 160 / 200);
    this.light = scene.add.image(x, y, 'glow').setDepth(DEPTH.groundLight).setBlendMode(Phaser.BlendModes.ADD).setTint(0x9fe8dc).setAlpha(LIGHT).setScale(2.4);
    this.wisp = scene.add.sprite(x, y, 'wisp').play('wisp').setDepth(DEPTH.glow);

    const keys = (...codes: string[]) => codes.map((code) => scene.input.keyboard!.addKey(code));
    this.keys = {
      left: keys('A', 'LEFT'),
      right: keys('D', 'RIGHT'),
      up: keys('W', 'UP'),
      down: keys('S', 'DOWN'),
      swing: keys('J', 'SPACE'),
      dash: keys('K', 'SHIFT'),
    };
    for (const key of this.keys.swing) key.on('down', () => { this.wantSwingAt = this.now; this.clickAim = null; });
    for (const key of this.keys.dash) key.on('down', () => { this.wantDashAt = this.now; });
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.clickSwings) return;
      const at = pointer.positionToCamera(scene.cameras.main) as Phaser.Math.Vector2;
      this.wantSwingAt = this.now;
      this.clickAim = normal(at.x - this.x, at.y - (this.y - 40));
    });
  }

  get vulnerable(): boolean {
    return this.hp > 0 && this.now > this.guardedUntil && this.now - this.hurtAt > HURT.safe && this.now - this.dashAt >= DASH.safe * this.stats.dashSafe;
  }

  /** Nothing lands for a moment, after a parry. */
  guard(ms: number): void {
    this.guardedUntil = this.now + ms;
  }

  /** Milliseconds since the last swing or dash. */
  get stillness(): number {
    return this.now - Math.max(this.swingAt, this.dashAt, this.hurtAt);
  }

  get weak(): boolean {
    return this.hp < this.stats.life * WEAK;
  }

  /** Starts a sip of lamp oil. Returns false if there is none, or no time for it. */
  drink(): boolean {
    if (this.hp <= 0 || this.sips <= 0 || this.hp >= this.stats.life || this.dashing || this.now - this.sipAt < SIP.length * this.stats.sipPace) return false;
    this.sipAt = this.now;
    this.sipLanded = false;
    this.sips--;
    this.onSound('sip');
    return true;
  }

  heal(amount: number): void {
    this.hp = Math.min(this.stats.life, this.hp + amount);
  }

  get dashing(): boolean {
    return this.now - this.dashAt < DASH.duration;
  }

  get facingAim(): Vec {
    return this.aim;
  }

  get sitting(): boolean {
    return this.satAt !== null;
  }

  /** Sits down until the player does anything else. */
  sit(): void {
    this.settle();
    this.satAt = this.now;
    this.stopAt = this.roseAt = -Infinity;
    this.setFrame(sitFrame(0));
  }

  private rise(): void {
    if (this.satAt === null) return;
    this.satAt = null;
    this.roseAt = this.now;
  }

  /** Turns to a target for a moment, even while running another way. */
  lookToward(aim: Vec): void {
    this.rise();
    this.lookUntil = this.now + 350;
    this.turn(aim);
  }

  /** Forgets swings and dashes that were pressed while a menu was open. */
  settle(): void {
    this.wantSwingAt = this.wantDashAt = -Infinity;
    this.pace = { x: 0, y: 0 };
  }

  /** Snow gives back light, so the wanderer needs less of it there. */
  dim(snow: number): void {
    this.light.setAlpha(LIGHT * (1 - snow * 0.5));
  }

  delight(): void {
    this.face.delight();
  }

  fright(): void {
    this.face.fright();
  }

  /** `threat` is the closest awake monster. */
  express(threat: Vec | null, resting: boolean): void {
    const gap = threat ? Math.hypot(threat.x - this.x, threat.y - this.y) : Infinity;
    this.face.update(this.now, this, {
      sinceHurt: this.now - this.hurtAt,
      sinceAttack: Math.min(this.now - this.swingAt, this.lookUntil > this.now ? 0 : Infinity),
      still: this.now - this.movedAt,
      alive: this.hp > 0,
      weak: this.weak,
      threatened: gap < THREAT_RADIUS,
      resting,
      dozing: this.satAt !== null && this.now - this.satAt > DOZE_AFTER_MS,
      glance: threat && gap < THREAT_RADIUS * 1.6 ? normal(threat.x - this.x, threat.y - this.y) : null,
    });
  }

  teleport(x: number, y: number): void {
    this.setPosition(x, y);
    this.wisp.setPosition(x, y - 100);
    this.facing = 'side';
    this.aim = { x: -1, y: 0 };
    this.setFlipX(true);
    this.pace = { x: 0, y: 0 };
  }

  /** Full life and a full lamp. */
  rest(): void {
    this.hp = this.stats.life;
    this.sips = this.stats.sips;
  }

  revive(): void {
    this.rest();
    this.sipLanded = true;
    this.sipAt = this.hurtAt = this.dashAt = this.swingAt = this.wantSwingAt = this.wantDashAt = -Infinity;
    this.swingLanded = true;
    this.setAlpha(1);
    this.shadow.setVisible(true);
  }

  /** Returns true if this hit was the last one. */
  hurt(from: Vec, damage: number): boolean {
    this.hp = Math.max(0, this.hp - damage);
    this.sipLanded = true;
    this.sipAt = -Infinity;
    this.hurtAt = this.now;
    this.satAt = null;
    this.swingLanded = true;
    this.drift = normal(this.x - from.x, this.y - from.y);
    this.pace = { x: 0, y: 0 };
    this.turn({ x: -this.drift.x, y: -this.drift.y });
    this.flesh.hit(this.drift, 1.2);
    if (this.hp > 0) return false;
    this.setAlpha(1).play('hero-death');
    this.shadow.setVisible(false);
    return true;
  }

  /** `now` is game time, which slows down on impact. */
  tick(now: number, deltaMs: number): void {
    this.now = now;
    const delta = Math.min(deltaMs, MAX_STEP_MS);
    if (this.hp > 0) this.act(now, delta);
    const { scaleX, scaleY, rotation } = this.flesh.update(delta / 1000);
    this.setScale(scaleX, scaleY).setRotation(rotation);
    this.setDepth(sortedDepth(this.y));
    this.scarf.update(now, delta, this, this.hp > 0);
    this.shadow.setPosition(this.x, this.y + 4);
    this.light.setPosition(this.x, this.y - 40).setScale(2.4 + Math.sin(now / 700) * 0.08);
    const side = this.flipX ? 1 : -1;
    const follow = 1 - Math.exp(-delta / 220);
    this.wisp.x += (this.x + side * 66 + Math.sin(now / 900) * 16 - this.wisp.x) * follow;
    this.wisp.y += (this.y - 122 + Math.sin(now / 520) * 12 - this.wisp.y) * follow;
  }

  private act(now: number, delta: number): void {
    const held = (name: Action) => Number(this.keys[name].some((key) => key.isDown));
    const input = { x: held('right') - held('left'), y: held('down') - held('up') };
    const moving = input.x !== 0 || input.y !== 0;
    const way = normal(input.x, input.y);
    const swinging = now - this.swingAt < moveLength(this.combo as Move);
    if (moving) this.movedAt = now;
    if (moving || Math.max(this.wantSwingAt, this.wantDashAt) > now - INPUT_BUFFER_MS) this.rise();
    if (moving && !swinging && now > this.lookUntil) this.turn(way);

    if (now - this.wantDashAt < INPUT_BUFFER_MS && now - this.dashAt > DASH.cooldown * this.stats.dashCooldown) this.beginDash(now, moving ? way : this.aim);
    const sinceDash = now - this.dashAt;
    const dashing = sinceDash < DASH.duration;
    if (!dashing && now - this.wantSwingAt < INPUT_BUFFER_MS && now - this.sipAt > SIP.length * this.stats.sipPace && now - this.swingAt > CHAIN[this.combo] * this.stats.swingGap) this.beginSwing(now);
    if (!this.swingLanded && now - this.swingAt >= SWINGS[this.combo].lands) this.landSwing();

    const sipping = now - this.sipAt < SIP.length * this.stats.sipPace;
    if (!this.sipLanded && now - this.sipAt >= SIP.lands * this.stats.sipPace) this.swallow();

    const sinceHurt = now - this.hurtAt;
    const seconds = delta / 1000;
    if (dashing) {
      // Fast out, slow in: most of the distance is covered in the first frames.
      this.travel(this.drift, DASH.speed * (1.45 - (0.9 * sinceDash) / DASH.duration) * seconds);
      this.leaveGhost(now);
    } else if (sinceHurt < HURT.stagger) {
      this.travel(this.drift, HURT.speed * (1.6 - (1.2 * sinceHurt) / HURT.stagger) * seconds);
    } else {
      this.walk(moving ? way : null, SPEED * this.stats.speed * (swinging ? SWING.moveFactor : sipping ? SIP.moveFactor : 1), delta);
    }

    this.setAlpha(sinceHurt < HURT.safe && Math.floor(now / 70) % 2 ? 0.45 : this.hidden ? 0.62 : 1);
    this.setFrame(this.pose(now, moving, swinging));
  }

  private pose(now: number, moving: boolean, swinging: boolean): number {
    const { facing } = this;
    const playing = (move: Move, since: number) => (now - since < moveLength(move) ? moveFrame(move, facing, now - since) : null);
    // Turning around passes through the front view.
    const view = facing === 'side' && now - this.turnAt < TURN_MS ? 'down' : facing;
    if (this.satAt !== null) return sitFrame(now - this.satAt);
    return playing('hurt', this.hurtAt)
      ?? (now - this.dashAt < DASH.duration ? moveFrame('dash', facing, now - this.dashAt) : null)
      ?? (swinging ? playing(this.combo as Move, this.swingAt) : null)
      ?? (now - this.roseAt < RISE_MS ? riseFrame(now - this.roseAt) : null)
      ?? (moving ? runFrame(view, this.travelled) : null)
      ?? playing('skid', this.stopAt)
      ?? idleFrame(view, now * (this.weak ? 2 : 1));
  }

  private walk(way: Vec | null, pacing: number, delta: number): void {
    const ice = this.isIce(this.x, this.y);
    const slides = ice && !this.stats.grip;
    const speed = pacing * (ice && this.stats.grip ? ICE.skate : 1);
    const goal = way ? { x: way.x * speed, y: way.y * speed } : { x: 0, y: 0 };
    const before = Math.hypot(this.pace.x, this.pace.y);
    const ease = 1 - Math.exp(-delta / (way ? EASE_MS.start * (slides ? ICE.start : 1) : EASE_MS.stop * (slides ? ICE.stop : 1)));
    this.pace = { x: this.pace.x + (goal.x - this.pace.x) * ease, y: this.pace.y + (goal.y - this.pace.y) * ease };
    const pace = Math.hypot(this.pace.x, this.pace.y);
    if (way) this.stopAt = -Infinity;
    else if (before > SPEED * 0.75 && this.stopAt === -Infinity) {
      this.stopAt = this.now;
      playOnce(this.scene, 'dust', this.x + this.aim.x * 18, this.y - 4, DEPTH.ground);
    }
    if (pace < 4) return;

    const distance = this.travel({ x: this.pace.x / pace, y: this.pace.y / pace }, (pace * delta) / 1000);
    const steps = Math.floor((this.travelled / STRIDE) * 2);
    this.travelled += distance;
    if (way && Math.floor((this.travelled / STRIDE) * 2) > steps) {
      playOnce(this.scene, 'dust', this.x - this.aim.x * 14, this.y - 4, DEPTH.ground).setScale(0.7);
      this.onSound('step');
    }
  }

  private swallow(): void {
    this.sipLanded = true;
    this.heal(this.stats.sipHeal);
    this.flesh.pulse(0.35);
    playOnce(this.scene, 'burst', this.x, this.y - 20, DEPTH.glow, 0xff9a4a).setScale(0.8).setAlpha(0.8);
  }

  private beginDash(now: number, way: Vec): void {
    this.dashAt = now;
    // A dash drops the lamp before the oil is drunk.
    this.sipLanded = true;
    this.sipAt = -Infinity;
    this.wantDashAt = -Infinity;
    this.swingLanded = true;
    this.swingAt = -Infinity;
    this.drift = way;
    this.pace = { x: way.x * SPEED, y: way.y * SPEED };
    this.stopAt = -Infinity;
    this.turn(way);
    playOnce(this.scene, 'gust', this.x + way.x * 40, this.y - 48 + way.y * 40, DEPTH.sorted + 4, 0xbff4e8).setRotation(Math.atan2(way.y, way.x)).setAlpha(0.75);
    playOnce(this.scene, 'dust', this.x, this.y - 4, DEPTH.ground).setScale(1.3);
    this.onSound('dash');
  }

  private beginSwing(now: number): void {
    const chained = now - this.swingAt < CHAIN[this.combo] + COMBO_MEMORY;
    this.combo = chained ? (this.combo + 1) % SWINGS.length : 0;
    this.swingAt = now;
    this.wantSwingAt = -Infinity;
    this.swingLanded = false;
    if (this.clickAim) this.turn(this.clickAim);
    this.onSound(this.combo === 2 ? 'heave' : 'swing');
  }

  private landSwing(): void {
    this.swingLanded = true;
    const heavy = this.combo === 2;
    const reach = heavy ? 48 : 34;
    const slash = playOnce(this.scene, 'slash', this.x + this.aim.x * reach, this.y - 46 + this.aim.y * reach, DEPTH.sorted + 5, 0xdff4ff);
    const size = (heavy ? 1.3 : 0.98) * (this.stats.combo[0].reach / COMBO[0].reach);
    const upward = this.combo === 1 ? -1 : 1;
    slash.setRotation(Math.atan2(this.aim.y, this.aim.x)).setScale(size, size * upward * (this.flipX ? -1 : 1));
    this.pace = { x: this.aim.x * SWING.step * (heavy ? 1.8 : 1), y: this.aim.y * SWING.step * (heavy ? 1.8 : 1) };
    if (heavy) playOnce(this.scene, 'dust', this.x + this.aim.x * 30, this.y, DEPTH.ground).setScale(1.6);
    this.onSwing(this.aim, this.combo);
  }

  private turn(way: Vec): void {
    this.aim = way;
    this.facing = Math.abs(way.x) >= 0.4 ? 'side' : way.y < 0 ? 'up' : 'down';
    if (this.facing !== 'side' || this.flipX === way.x < 0) return;
    this.setFlipX(way.x < 0);
    this.turnAt = this.now;
  }

  /** Returns the distance really covered, which is less against rock. */
  private travel(way: Vec, distance: number): number {
    const from = { x: this.x, y: this.y };
    const steps = Math.ceil(distance / MAX_TRAVEL);
    for (let i = 0; i < steps; i++) {
      const next = moveCircle(this.isRock, TILE, this, { x: (way.x * distance) / steps, y: (way.y * distance) / steps }, PLAYER_RADIUS);
      this.setPosition(next.x, next.y);
    }
    return Math.hypot(this.x - from.x, this.y - from.y);
  }

  private leaveGhost(now: number): void {
    if (now < this.ghostAt) return;
    this.ghostAt = now + 38;
    const ghost = this.scene.add.image(this.x, this.y, 'hero', this.frame.name).setOrigin(this.originX, this.originY)
      .setFlipX(this.flipX).setScale(this.scaleX, this.scaleY).setDepth(this.depth - 1e-6).setTint(0x7fe0d0).setAlpha(0.45);
    this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
  }
}

export function normal(x: number, y: number): Vec {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: 1 };
}
