import Phaser from 'phaser';
import { DEPTH, sortedDepth } from './depth';

const SNOW_GLARE = 0.55;

export class Campfire {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly haze: Phaser.GameObjects.Image;
  private readonly light: Phaser.GameObjects.Image;
  /** Snow throws light back, so a full glow would burn everything near it to white. */
  private readonly strength: number;
  private readonly embers: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(private readonly scene: Phaser.Scene, readonly key: string, readonly x: number, readonly y: number, public lit: boolean, /** Share of snow around the fire, 0..1. */ snow: number) {
    this.strength = 1 - snow * SNOW_GLARE;
    this.sprite = scene.add.sprite(x, y, 'campfire', 0).setOrigin(0.5, 158 / 192).setDepth(sortedDepth(y));
    const glow = (depth: number, size: number) =>
      scene.add.image(x, y - 30, 'glow').setDepth(depth).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a4a).setScale(size).setAlpha(0);
    this.light = glow(DEPTH.groundLight, 2.8);
    this.haze = glow(DEPTH.glow, 1.7);
    this.embers = scene.add.particles(x, y - 40, 'mote', {
      x: { min: -22, max: 22 }, speedY: { min: -110, max: -50 }, speedX: { min: -22, max: 22 },
      lifespan: { min: 900, max: 1900 }, scale: { start: 0.4, end: 0 }, alpha: { start: 1, end: 0 },
      tint: 0xffb060, frequency: 130, blendMode: 'ADD', emitting: false,
    }).setDepth(DEPTH.motes);
    if (lit) this.burn();
  }

  ignite(): void {
    this.lit = true;
    this.burn();
    this.embers.explode(36);
    this.embers.start();
  }

  update(time: number): void {
    const target = this.lit ? (0.6 + Math.sin(time / 90) * 0.02 + Math.sin(time / 230) * 0.03) * this.strength : 0;
    this.light.alpha += (target - this.light.alpha) * 0.08;
    this.haze.alpha = this.light.alpha * 0.25;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.destroy();
    this.light.destroy();
    this.haze.destroy();
    this.embers.destroy();
  }

  private burn(): void {
    this.sprite.play('campfire');
    this.embers.start();
  }
}
