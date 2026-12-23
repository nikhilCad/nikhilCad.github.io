import Phaser from 'phaser';
import { SHEETS } from './art';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';

const GRID = { cols: 6, rows: 4 };
const TIME = { close: 700, hold: 700, open: 1500 };
/** Far enough to take the largest cloud off the screen from anywhere. */
const TRAVEL = 1500;
/** The clouds near the middle arrive last and leave first. */
const STAGGER = 0.4;
const SMOULDER = 0x4a160e;

interface Cloud { image: Phaser.GameObjects.Image; x: number; y: number; angle: number; delay: number; scale: number }

/** Fire that closes over the screen at a campfire, and opens again from the middle. */
export class FireClouds {
  private readonly clouds: Cloud[] = [];
  private readonly back: Phaser.GameObjects.Rectangle;
  private readonly embers: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly waiting: (() => void)[] = [];
  private motion: Phaser.Tweens.Tween | null = null;
  private cover = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.back = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W * 1.1, VIEW_H * 1.1, SMOULDER).setScrollFactor(0).setDepth(DEPTH.fire).setVisible(false);
    const reach = Math.hypot(VIEW_W, VIEW_H) / 2;
    for (let i = 0; i < GRID.cols * GRID.rows; i++) {
      const x = ((i % GRID.cols) + 0.5 + (Math.random() - 0.5) * 0.4) * (VIEW_W / GRID.cols);
      const y = (Math.floor(i / GRID.cols) + 0.45 + (Math.random() - 0.5) * 0.4) * (VIEW_H / GRID.rows);
      const angle = Math.atan2(y - VIEW_H / 2, x - VIEW_W / 2);
      const far = Math.hypot(x - VIEW_W / 2, y - VIEW_H / 2) / reach;
      const image = scene.add.image(x, y, 'firecloud', i % SHEETS.firecloud.cols).setScrollFactor(0).setDepth(DEPTH.fire + 0.1 + far * 0.1).setFlipX(Math.random() < 0.5).setVisible(false);
      this.clouds.push({ image, x, y, angle, delay: (1 - far) * STAGGER, scale: 1.15 + Math.random() * 0.7 });
    }
    this.embers = scene.add.particles(0, 0, 'mote', {
      x: { min: 0, max: VIEW_W }, y: { min: VIEW_H * 0.3, max: VIEW_H + 40 }, speedY: { min: -620, max: -240 }, speedX: { min: -90, max: 90 },
      lifespan: { min: 700, max: 1500 }, scale: { start: 0.7, end: 0 }, tint: 0xffc070, frequency: 14, quantity: 2, blendMode: 'ADD', emitting: false,
    }).setScrollFactor(0).setDepth(DEPTH.fire + 0.3);
  }

  /** `covered` runs once, while nothing behind the fire can be seen. */
  roll(covered: () => void): void {
    this.waiting.push(covered);
    this.embers.start();
    this.drift(1, TIME.close * (1 - this.cover), 0, () => {
      for (const done of this.waiting.splice(0)) done();
      this.embers.stop();
      this.drift(0, TIME.open, TIME.hold, () => this.show(false));
    });
    this.show(true);
  }

  private drift(to: number, duration: number, delay: number, done: () => void): void {
    this.motion?.remove();
    this.motion = this.scene.tweens.addCounter({
      from: this.cover, to, duration: Math.max(1, duration), delay, ease: to ? 'Quad.out' : 'Sine.inOut',
      onUpdate: (tween) => this.place(tween.getValue() ?? to),
      onComplete: () => { this.place(to); done(); },
    });
  }

  private show(visible: boolean): void {
    this.back.setVisible(visible);
    for (const { image } of this.clouds) image.setVisible(visible);
  }

  private place(cover: number): void {
    this.cover = cover;
    this.back.setAlpha(Phaser.Math.SmoothStep(cover, 0.72, 0.96));
    const now = this.scene.time.now;
    for (const [i, { image, x, y, angle, delay, scale }] of this.clouds.entries()) {
      const near = Phaser.Math.SmoothStep((cover - delay) / (1 - STAGGER), 0, 1);
      const away = (1 - near) * TRAVEL;
      // It turns a little on the way, like smoke in a draught.
      const turned = angle + (1 - near) * 0.35;
      image.setPosition(x + Math.cos(turned) * away, y + Math.sin(turned) * away + Math.sin(now / 260 + i) * 9)
        .setRotation(Math.sin(now / 420 + i * 1.7) * 0.07 + (1 - near) * 0.5).setScale(scale * (0.75 + near * 0.25));
    }
  }
}
