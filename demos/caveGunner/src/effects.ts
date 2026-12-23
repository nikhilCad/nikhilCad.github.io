import Phaser from 'phaser';
import type { SheetName } from './art';
import type { Vec } from './combat/Battle';

/** Plays an effect sheet once, then removes it. */
export function playOnce(scene: Phaser.Scene, key: SheetName, x: number, y: number, depth: number, tint = 0xffffff): Phaser.GameObjects.Sprite {
  const sprite = scene.add.sprite(x, y, key).setDepth(depth).setTint(tint).play(key);
  sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.destroy());
  return sprite;
}

/** World position of a pixel of the current frame, with flip, scale and rotation. */
export function attach(body: Phaser.GameObjects.Sprite, x: number, y: number): Vec {
  const dx = (x - body.width * body.originX) * body.scaleX * (body.flipX ? -1 : 1);
  const dy = (y - body.height * body.originY) * body.scaleY;
  const cos = Math.cos(body.rotation);
  const sin = Math.sin(body.rotation);
  return { x: body.x + dx * cos - dy * sin, y: body.y + dx * sin + dy * cos };
}
