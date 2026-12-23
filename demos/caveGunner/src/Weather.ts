import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';
import { share, type Weights } from './world/biome';

const DROPS = { most: 14, speed: 1500, slant: -190 };
const LIGHTNING = { gap: [11000, 26000], storm: 0.55, alpha: 0.2 };
/** Weather comes and goes over about two minutes, and never stops for long. */
const swell = (time: number) => 0.78 + 0.22 * Math.sin(time / 19000) * Math.cos(time / 31000 + 1);

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

/** What falls from the roof of the cave: rain, snow, or ash with live embers in it. */
export class Weather {
  private readonly rain: Emitter;
  private readonly snow: Emitter;
  private readonly ash: Emitter;
  private readonly sparks: Emitter;
  private readonly flash: Phaser.GameObjects.Rectangle;
  private nextFlashAt = 0;
  /** 0..1 */
  wetness = 0;
  /** How likely it is that water carries lightning, 0..1. Loose cables do in the Neon Ossuary what the sky does elsewhere. */
  charge = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly onThunder: () => void) {
    const area = new Phaser.Geom.Rectangle(-VIEW_W * 0.65, -VIEW_H * 0.75, VIEW_W * 1.3, VIEW_H * 1.35);
    const emit = (texture: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) =>
      scene.add.particles(0, 0, texture, { emitZone: { type: 'random', source: area } as never, emitting: false, ...config }).setDepth(DEPTH.weather);
    const fade = (most: number) => ({ onEmit: () => 0, onUpdate: (_p: unknown, _k: unknown, t: number) => Math.sin(t * Math.PI) * most });
    this.rain = emit('drop', {
      speedX: DROPS.slant, speedY: { min: DROPS.speed * 0.85, max: DROPS.speed * 1.15 }, lifespan: { min: 260, max: 460 },
      rotate: Phaser.Math.RadToDeg(Math.atan2(DROPS.speed, DROPS.slant)) - 90, scaleX: { min: 0.7, max: 1.2 }, scaleY: { min: 0.5, max: 1.05 },
      alpha: { min: 0.25, max: 0.7 }, tint: 0xd2e4f0, frequency: 16, maxAliveParticles: 520,
    });
    this.snow = emit('mote', {
      speedX: { min: -70, max: 10 }, speedY: { min: 50, max: 130 }, lifespan: { min: 4000, max: 7000 }, frequency: 9,
      scale: { min: 0.14, max: 0.62 }, alpha: fade(1), tint: 0xeaf4ff, maxAliveParticles: 620,
    });
    this.ash = emit('mote', {
      speedX: { min: -26, max: 40 }, speedY: { min: 18, max: 62 }, lifespan: { min: 4500, max: 8000 }, frequency: 24,
      scale: { min: 0.14, max: 0.44 }, alpha: fade(0.6), tint: 0x9a8f8c, maxAliveParticles: 280,
    });
    this.sparks = emit('mote', {
      speedX: { min: -30, max: 60 }, speedY: { min: -110, max: -30 }, lifespan: { min: 1800, max: 3600 }, frequency: 45,
      scale: { min: 0.08, max: 0.26 }, alpha: fade(1), tint: [0xff7a34, 0xffb060], blendMode: 'ADD', maxAliveParticles: 100,
    });
    this.flash = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.1, VIEW_H * 1.1, 0xb8d2ff).setScrollFactor(0).setDepth(DEPTH.weather).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  }

  update(time: number, camera: Phaser.Cameras.Scene2D.Camera, weights: Weights): void {
    const { centerX, centerY } = camera.worldView;
    const strength = swell(time);
    const storm = share(weights, 'storm') * strength;
    const neon = share(weights, 'neon') * strength;
    this.charge = Math.max(storm, neon * 0.75);
    this.wetness = Math.min(1, storm + neon * 0.6 + share(weights, 'drizzle') * strength * 0.32);
    this.rain.setParticleTint(neon > storm && neon > 0.3 ? 0xe0a8ff : 0xd2e4f0);
    this.pour(this.rain, this.wetness, Math.ceil(this.wetness * DROPS.most), centerX, centerY);
    this.pour(this.snow, share(weights, 'snow') * strength, 1, centerX, centerY);
    this.pour(this.ash, share(weights, 'ash') * strength, 1, centerX, centerY);
    this.pour(this.sparks, share(weights, 'ash') * strength, 1, centerX, centerY);

    if (!this.nextFlashAt) this.nextFlashAt = time + LIGHTNING.gap[0];
    if (storm < LIGHTNING.storm || time < this.nextFlashAt) return;
    this.nextFlashAt = time + Phaser.Math.Between(LIGHTNING.gap[0], LIGHTNING.gap[1]);
    // One soft swell of light. A hard strobe can hurt people with photosensitive epilepsy.
    this.scene.tweens.add({ targets: this.flash, alpha: { from: 0, to: LIGHTNING.alpha }, duration: 140, yoyo: true, hold: 60, ease: 'Sine.inOut' });
    this.scene.time.delayedCall(700, this.onThunder);
  }

  private pour(emitter: Emitter, amount: number, quantity: number, x: number, y: number): void {
    emitter.setPosition(x, y);
    const falls = amount > 0.16;
    if (falls !== emitter.emitting) emitter[falls ? 'start' : 'stop']();
    if (emitter.emitting) emitter.setQuantity(quantity);
  }
}
