import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { DEPTH } from './depth';
import { ACCENT } from './palette';
import type { Save } from './save';

const MAX_WISPS = 22;
const SETTLE_MS = 420;
const PULL_RADIUS = 210;
const PULL_SPEED = 820;
const TAKE_RADIUS = 34;
const FORGET_DISTANCE = 3500;
const REMNANT_RADIUS = 75;

interface Breath { sprite: Phaser.GameObjects.Sprite; value: number; vx: number; vy: number; age: number }

export class Loot {
  private breaths: Breath[] = [];
  private remnant: { data: NonNullable<Save['remnant']>; sprite: Phaser.GameObjects.Sprite } | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly onBreath: (amount: number, fromRemnant: boolean) => void) {}

  scatter(at: Vec, amount: number): void {
    const count = Math.min(amount, MAX_WISPS);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 230;
      this.breaths.push({
        sprite: this.scene.add.sprite(at.x, at.y - 20, 'breath').play({ key: 'breath', startFrame: i % 8 }).setDepth(DEPTH.glow),
        value: Math.floor(amount / count) + (i < amount % count ? 1 : 0),
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0,
      });
    }
  }

  setRemnant(data: Save['remnant']): void {
    this.remnant?.sprite.destroy();
    this.remnant = data && {
      data,
      sprite: this.scene.add.sprite(data.x, data.y - 40, 'wisp').play('wisp').setTint(ACCENT.breath).setScale(1.5).setDepth(DEPTH.glow),
    };
  }

  update(time: number, deltaMs: number, player: Vec, pull: number): void {
    const dt = deltaMs / 1000;
    this.breaths = this.breaths.filter((breath) => {
      const { sprite } = breath;
      breath.age += deltaMs;
      const dx = player.x - sprite.x;
      const dy = player.y - 40 - sprite.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (breath.age > SETTLE_MS && distance < PULL_RADIUS * pull) {
        const step = Math.min(distance, PULL_SPEED * dt);
        sprite.setPosition(sprite.x + (dx / distance) * step, sprite.y + (dy / distance) * step);
        if (distance - step < TAKE_RADIUS) {
          this.onBreath(breath.value, false);
          sprite.destroy();
          return false;
        }
      } else {
        const drag = Math.exp(-dt * 5);
        sprite.setPosition(sprite.x + breath.vx * dt + Math.sin(breath.age / 260 + breath.vx) * 14 * dt, sprite.y + (breath.vy - 9) * dt);
        breath.vx *= drag;
        breath.vy *= drag;
      }
      if (distance < FORGET_DISTANCE) return true;
      sprite.destroy();
      return false;
    });

    if (!this.remnant) return;
    const { data, sprite } = this.remnant;
    sprite.y = data.y - 40 + Math.sin(time / 400) * 8;
    if (Math.hypot(data.x - player.x, data.y - player.y) < REMNANT_RADIUS) {
      this.setRemnant(null);
      this.onBreath(data.breath, true);
    }
  }
}
