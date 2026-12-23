import Phaser from 'phaser';
import type { Gun } from './combat/armoury';
import type { Vec } from './combat/Battle';
import { heft } from './combat/combo';
import { DEPTH } from './depth';
import { playOnce } from './effects';
import { ACCENT } from './palette';

const HAND = { x: 14, y: -48 };
const GRIP = { x: 44 / 144, y: 0.55 };
const LOWERED = 0.45;
/** A swung relic: the arc in radians, and how long it takes. */
const SWEEP = { from: -2.1, to: 1.3, ms: 150, heavyMs: 230 };

/** The gun in the wanderer's hand: ammunition, reloading and how it is drawn. */
export class Sidearm {
  gun: Gun | null = null;
  rounds = 0;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly flare: Phaser.GameObjects.Image;
  private aim: Vec = { x: 1, y: 0 };
  private readyAt = 0;
  private reloadedAt = 0;
  private reloading = false;
  private firedAt = -Infinity;
  private swungAt = -Infinity;
  private heavy = false;
  private side: 1 | -1 = 1;
  /** Rounds left in guns that are not in hand. */
  private readonly holstered = new Map<string, number>();

  constructor(private readonly scene: Phaser.Scene, private readonly onFire: (gun: Gun, muzzle: Vec, aim: Vec) => void, private readonly onReloaded: () => void) {
    this.sprite = scene.add.image(0, 0, 'guns', 0).setOrigin(GRIP.x, GRIP.y).setScale(0.72).setVisible(false);
    this.flare = scene.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(ACCENT.wanderer).setDepth(DEPTH.glow).setScale(0.9).setAlpha(0);
  }

  equip(gun: Gun | null): void {
    if (this.gun) this.holstered.set(this.gun.id, this.rounds);
    this.gun = gun;
    this.rounds = this.gun ? Math.min(this.gun.magazine, this.holstered.get(this.gun.id) ?? Infinity) : 0;
    this.reloading = false;
    if (this.gun) this.sprite.setFrame(this.gun.frame);
  }

  refill(): void {
    this.holstered.clear();
    this.reloading = false;
    if (this.gun) this.rounds = this.gun.magazine;
  }

  /** A thrown relic is back in the hand, or at the belt. */
  caught(id: string): void {
    if (this.gun?.id === id) this.rounds = Math.min(this.gun.magazine, this.rounds + 1);
    else if (this.holstered.has(id)) this.holstered.set(id, this.holstered.get(id)! + 1);
  }

  /** Moves a melee relic with the arm. */
  brandish(now: number, aim: Vec, heavy: boolean): void {
    Object.assign(this, { swungAt: now, aim, heavy, side: heavy ? 1 : -this.side });
  }

  /** Reload progress 0..1, or null when the gun is ready. */
  reloadProgress(now: number): number | null {
    return this.reloading && this.gun ? 1 - Math.max(0, this.reloadedAt - now) / (this.gun.reload * 1000) : null;
  }

  /** Returns true if a shot left the barrel. */
  trigger(now: number, holder: Vec, aim: Vec): boolean {
    const { gun } = this;
    if (!gun || gun.melee || this.rounds <= 0 || this.reloading || now < this.readyAt) return false;
    this.aim = aim;
    this.firedAt = now;
    this.readyAt = now + gun.interval * 1000;
    this.rounds--;
    const last = this.rounds === 0 && gun.magazine > 1 && gun.flight !== 'return' ? gun.lastRound : 1;
    if (this.rounds <= 0 && gun.flight !== 'return') {
      this.reloading = true;
      this.reloadedAt = now + gun.reload * 1000;
    }
    const hand = { x: holder.x + aim.x * HAND.x, y: holder.y + HAND.y };
    const muzzle = { x: hand.x + aim.x * gun.muzzle, y: hand.y + aim.y * gun.muzzle };
    playOnce(this.scene, 'spark', muzzle.x, muzzle.y, DEPTH.glow, ACCENT.wanderer).setScale(0.55 + heft(gun.damage) * 0.06 + gun.pellets * 0.05).setRotation(Math.random() * 6);
    this.flare.setPosition(muzzle.x, muzzle.y).setAlpha(0.7);
    // Bullets live on the ground plane, below the hand that is drawn holding the gun.
    this.onFire({ ...gun, damage: gun.damage * last }, { x: holder.x + aim.x * 30, y: holder.y + aim.y * 30 }, aim);
    return true;
  }

  update(now: number, body: Phaser.GameObjects.Sprite, facing: Vec, visible: boolean): void {
    if (this.reloading && now >= this.reloadedAt) {
      this.reloading = false;
      this.rounds = this.gun?.magazine ?? 0;
      this.onReloaded();
    }
    this.flare.alpha *= 0.78;
    const thrown = this.gun?.flight === 'return' && this.rounds <= 0;
    this.sprite.setVisible(visible && this.gun !== null && !thrown);
    if (!this.gun) return;
    if (this.gun.melee) return this.carry(now, body, facing);

    const active = now - this.firedAt < 700;
    const aim = active ? this.aim : facing;
    const side = aim.x < 0 ? -1 : 1;
    const recoil = Math.max(0, 1 - (now - this.firedAt) / 130);
    const droop = active ? 0 : LOWERED * side;
    const angle = Math.atan2(aim.y, aim.x) + (this.reloading ? Math.sin(now / 90) * 0.18 + 0.6 * side : droop) - recoil * 0.4 * side;
    this.sprite
      .setPosition(body.x + aim.x * (HAND.x - recoil * 9), body.y + HAND.y - aim.y * recoil * 6)
      .setRotation(angle).setFlipY(side < 0).setAlpha(body.alpha)
      .setDepth(body.depth + (aim.y < -0.4 ? -2e-7 : 2e-7));
  }

  private carry(now: number, body: Phaser.GameObjects.Sprite, facing: Vec): void {
    const length = this.heavy ? SWEEP.heavyMs : SWEEP.ms;
    const t = Math.min(1, (now - this.swungAt) / length);
    const swinging = now - this.swungAt < length + 140;
    const aim = swinging ? this.aim : facing;
    const side = aim.x < 0 ? -1 : 1;
    // Fast out, slow in, and it rests on the shoulder between fights.
    const arc = SWEEP.from + (SWEEP.to - SWEEP.from) * (1 - (1 - t) ** 3);
    const angle = swinging ? Math.atan2(aim.y, aim.x) + arc * side * this.side : side > 0 ? -1.15 : Math.PI + 1.15;
    this.sprite
      .setPosition(body.x + aim.x * HAND.x, body.y + HAND.y + (swinging ? 0 : 8))
      .setRotation(angle).setFlipY(side < 0).setAlpha(body.alpha)
      .setDepth(body.depth + (aim.y < -0.4 ? -2e-7 : 2e-7));
  }
}
