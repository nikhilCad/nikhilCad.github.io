import Phaser from 'phaser';
import { SHEETS } from './art';
import type { Vec } from './combat/Battle';
import { LIGHTNING, type Elements, type LivePool } from './combat/Elements';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { playOnce } from './effects';
import { ACCENT } from './palette';
import { PUDDLE_SQUASH } from './world/ground';

const FLAME = { grow: 0.35, fade: 0.7, life: 3.4 };
const SPARK_MS = 90;

interface Blaze { sprite: Phaser.GameObjects.Sprite; light: Phaser.GameObjects.Image }
interface Charge { rim: Phaser.GameObjects.Ellipse; light: Phaser.GameObjects.Image; sparkAt: number }

/** Stretches a painted bolt between two points, for a moment. */
export function drawBolt(scene: Phaser.Scene, from: Vec, to: Vec, tint: number, thick = 1): void {
  const bolt = scene.add.sprite(from.x, from.y, 'bolt', Math.floor(Math.random() * 4)).setOrigin(0, 0.5).setTint(tint).setDepth(DEPTH.glow).setBlendMode(Phaser.BlendModes.ADD)
    .setRotation(Math.atan2(to.y - from.y, to.x - from.x)).setScale(Math.hypot(to.x - from.x, to.y - from.y) / SHEETS.bolt.w, thick);
  scene.tweens.add({ targets: bolt, alpha: 0, scaleY: thick * 0.3, duration: 230, ease: 'Quad.in', onComplete: () => bolt.destroy() });
}

/** Draws what runs through grass and water. */
export class Flames {
  private readonly blazes = new Map<string, Blaze>();
  private readonly charges = new Map<LivePool, Charge>();

  constructor(private readonly scene: Phaser.Scene, private readonly elements: Elements) {}

  update(time: number): void {
    for (const [key, blaze] of this.blazes) {
      if (this.elements.flames.has(key)) continue;
      blaze.sprite.destroy();
      blaze.light.destroy();
      this.blazes.delete(key);
    }
    for (const [key, { x, y, t }] of this.elements.flames) {
      let blaze = this.blazes.get(key);
      if (!blaze) {
        // Uneven feet, or the flames would stand in rows.
        const [jitter, foot] = [((x * 7 + y * 13) % 37) - 18, y + 26 + ((x * 11 + y * 5) % 41) - 20];
        this.blazes.set(key, (blaze = {
          sprite: this.scene.add.sprite(x + jitter, foot, 'blaze').play({ key: 'blaze', startFrame: Math.abs(jitter) % 8 }).setOrigin(0.5, SHEETS.blaze.ground / SHEETS.blaze.h).setFlipX(foot % 2 < 1).setDepth(sortedDepth(foot)),
          light: this.scene.add.image(x, y, 'glow').setTint(ACCENT.blaze).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.groundLight).setScale(1.1),
        }));
      }
      const size = Math.min(1, t / FLAME.grow) * Math.min(1, Math.max(0, FLAME.life - t) / FLAME.fade);
      blaze.sprite.setScale(1.1 * (0.5 + size * 0.5), 1.25 * size);
      blaze.light.setAlpha(0.36 * size);
    }
    this.crackle(time);
  }

  private crackle(time: number): void {
    for (const [pool, charge] of this.charges) {
      if (this.elements.pools.includes(pool)) continue;
      charge.rim.destroy();
      charge.light.destroy();
      this.charges.delete(pool);
    }
    for (const pool of this.elements.pools) {
      const { x, y, size } = pool.puddle;
      const [px, py, wide] = [x * TILE, y * TILE, size * TILE * 0.8];
      let charge = this.charges.get(pool);
      if (!charge) {
        this.charges.set(pool, (charge = {
          // The rim is the exact hit area.
          rim: this.scene.add.ellipse(px, py, wide * 2, wide * 2 * PUDDLE_SQUASH).setStrokeStyle(4, ACCENT.storm, 1).setDepth(DEPTH.warning),
          light: this.scene.add.image(px, py, 'glow').setTint(ACCENT.storm).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.warning),
          sparkAt: 0,
        }));
      }
      const rise = Math.min(1, pool.t / LIGHTNING.warning);
      const fall = pool.struck ? Math.max(0, 1 - (pool.t - LIGHTNING.warning) / LIGHTNING.life) : 1;
      charge.rim.setAlpha((0.25 + rise * 0.75) * fall);
      charge.light.setScale((wide * 2.6) / SHEETS.puddle.w, (wide * 1.7) / SHEETS.puddle.w).setAlpha((pool.struck ? 0.9 : 0.1 + rise * 0.35) * fall);
      if (pool.struck || time < charge.sparkAt) continue;
      charge.sparkAt = time + SPARK_MS * (2 - rise);
      const a = Math.random() * Math.PI * 2;
      const b = a + 0.7 + Math.random() * 1.6;
      const on = (angle: number) => ({ x: px + Math.cos(angle) * wide * 0.86, y: py + Math.sin(angle) * wide * 0.86 * PUDDLE_SQUASH });
      drawBolt(this.scene, on(a), on(b), ACCENT.storm, 0.5);
    }
  }

  /** The sky comes down into the water. */
  strike({ puddle }: LivePool): void {
    const at = { x: puddle.x * TILE, y: puddle.y * TILE };
    drawBolt(this.scene, { x: at.x + 70, y: at.y - 620 }, at, ACCENT.storm, 2.6);
    playOnce(this.scene, 'burst', at.x, at.y, DEPTH.glow, ACCENT.storm).setScale(1.8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      drawBolt(this.scene, at, { x: at.x + Math.cos(a) * puddle.size * TILE * 0.8, y: at.y + Math.sin(a) * puddle.size * TILE * 0.8 * PUDDLE_SQUASH }, ACCENT.storm, 0.9);
    }
  }
}
