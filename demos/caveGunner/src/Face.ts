import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { EXPRESSIONS, expressionFor, type Feelings } from './expression';
import { attach } from './effects';
import { heroFace } from './heroPose';

const GLANCE = { x: 2.6, y: 1.8 };
const BLINK_MS = 120;

export interface Mood extends Omit<Feelings, 'blinking' | 'sinceDelight' | 'sinceFright'> {
  alive: boolean;
  /** Direction the eyes drift to, or null to look ahead. */
  glance: Vec | null;
}

/** The wanderer's eyes: a separate sprite, so blinking and mood do not depend on the body animation. */
export class Face {
  private readonly eyes: Phaser.GameObjects.Image;
  private look: Vec = { x: 0, y: 0 };
  private blinkAt = 1500;
  private delightAt = -Infinity;
  private frightAt = -Infinity;
  private now = 0;

  constructor(scene: Phaser.Scene) {
    this.eyes = scene.add.image(0, 0, 'hero-eyes');
  }

  delight(): void {
    this.delightAt = this.now;
  }

  fright(): void {
    this.frightAt = this.now;
  }

  update(now: number, body: Phaser.GameObjects.Sprite, mood: Mood): void {
    this.now = now;
    const anchor = heroFace(Number(body.frame.name));
    this.eyes.setVisible(Boolean(anchor) && mood.alive);
    if (!anchor) return;

    if (now > this.blinkAt + BLINK_MS) this.blinkAt = now + (Math.random() < 0.18 ? 160 : 1800 + Math.random() * 3200);
    const expression = expressionFor({
      ...mood,
      blinking: now >= this.blinkAt,
      sinceDelight: now - this.delightAt,
      sinceFright: now - this.frightAt,
    });
    const target = mood.glance ?? { x: 0, y: 0 };
    this.look = { x: this.look.x + (target.x - this.look.x) * 0.14, y: this.look.y + (target.y - this.look.y) * 0.14 };

    const at = attach(body, anchor.x, anchor.y);
    const row = anchor.view === 'side' ? 0 : 1;
    this.eyes
      .setFrame(row * EXPRESSIONS.length + EXPRESSIONS.indexOf(expression))
      .setFlipX(body.flipX)
      .setAlpha(body.alpha)
      .setDepth(body.depth + 1e-7)
      .setRotation(body.rotation)
      .setPosition(at.x + this.look.x * GLANCE.x, at.y + this.look.y * GLANCE.y);
  }
}
