import Phaser from 'phaser';
import { heroNeck } from './heroPose';
import { attach } from './effects';
import { Chain } from './motion';

const LINKS = 11;
const BREEZE = 1000;
const SCALE = 0.52;

/** The red scarf. It answers to real speed, so every start, stop and turn shows in it. */
export class Scarf {
  private readonly chain = new Chain(LINKS, 10, 1300);
  private readonly rope: Phaser.GameObjects.Rope;

  constructor(scene: Phaser.Scene) {
    this.rope = scene.add.rope(0, 0, 'scarf', undefined, Array.from({ length: LINKS }, (_, i) => new Phaser.Math.Vector2(i, 0))).setScale(SCALE);
  }

  update(time: number, deltaMs: number, body: Phaser.GameObjects.Sprite, alive: boolean): void {
    const neck = heroNeck(Number(body.frame.name));
    if (neck) {
      const at = attach(body, neck.x, neck.y);
      this.chain.update(deltaMs / 1000, time, at, body.y + 2, neck.view === 'side' ? (body.flipX ? BREEZE : -BREEZE) : 0);
      this.rope.setPosition(at.x, at.y).setDepth(body.depth + (neck.view === 'up' ? 1.5e-7 : -1.5e-7));
      this.rope.setPoints(this.chain.points.map((p) => new Phaser.Math.Vector2((p.x - at.x) / SCALE, (p.y - at.y) / SCALE)));
    }
    this.rope.setAlpha(alive ? body.alpha : Math.max(0, this.rope.alpha - deltaMs / 700));
  }
}
