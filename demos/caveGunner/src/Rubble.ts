import Phaser from 'phaser';
import { SCRAPS, SHEETS, type Scrap } from './art';
import type { SfxName } from './audio/sfx';
import type { Vec } from './combat/Battle';
import type { Wreck } from './Decor';
import { DEPTH, sortedDepth } from './depth';
import { playOnce } from './effects';

const GRAVITY = 1500;
const BOUNCE = 0.38;
/** Seconds that a piece lies on the ground, and the time it takes to fade. */
const LIE = { for: 5, fade: 0.8 };
const LIMIT = 160;
const SOUND: Record<Scrap, SfxName> = { leaf: 'snip', crystal: 'shatter', stone: 'smash', cap: 'pop', petal: 'snip', frost: 'shatter', glass: 'shatter' };
/** Leaves and petals float, stone drops. */
const AIR: Record<Scrap, number> = { leaf: 0.28, crystal: 1, stone: 1.15, cap: 0.8, petal: 0.22, frost: 0.7, glass: 1 };
const SPARKLE: Partial<Record<Scrap, number>> = { crystal: 0xc8a0ff, glass: 0xff8ade, frost: 0xdcecff };

/** `z` is the height above the ground. */
interface Piece { image: Phaser.GameObjects.Image; scrap: Scrap; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; age: number }

/** What is left of broken scenery: it flies, bounces, lies there and fades. */
export class Rubble {
  private readonly pieces: Piece[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly play: (sound: SfxName, at: Vec) => void) {}

  /** Pieces fly away from the point of the blow. */
  scatter(wrecks: Wreck[], from: Vec): void {
    const heard = new Set<SfxName>();
    for (const { scrap, pieces, x, y, middle, tint, mode, broke } of wrecks) {
      const sound = !broke && scrap === 'stone' ? 'chip' : SOUND[scrap];
      if (!heard.has(sound)) this.play(sound, { x, y });
      heard.add(sound);
      const away = Math.atan2(y - from.y, x - from.x);
      for (let i = 0; i < pieces; i++) {
        const angle = away + (Math.random() - 0.5) * 2.6;
        const speed = 60 + Math.random() * 230;
        const image = this.scene.add.image(x, y, 'scrap', SCRAPS.indexOf(scrap) * SHEETS.scrap.cols + Math.floor(Math.random() * SHEETS.scrap.cols))
          .setTint(tint).setTintMode(mode).setScale((broke ? 0.6 : 0.4) + Math.random() * 0.5).setRotation(Math.random() * 6);
        this.pieces.push({ image, scrap, x: x + (Math.random() - 0.5) * 34, y: y + (Math.random() - 0.5) * 14, z: middle * (0.3 + Math.random() * 1.3), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: 120 + Math.random() * 330, spin: (Math.random() - 0.5) * 16, age: 0 });
      }
      const sparkle = broke && SPARKLE[scrap];
      if (sparkle) playOnce(this.scene, 'spark', x, y - middle, DEPTH.glow, sparkle).setScale(0.8).setAlpha(0.7);
    }
    for (const old of this.pieces.splice(0, Math.max(0, this.pieces.length - LIMIT))) old.image.destroy();
  }

  update(seconds: number): void {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const piece = this.pieces[i];
      const { image } = piece;
      const air = AIR[piece.scrap];
      piece.age += seconds;
      if (piece.age > LIE.for) image.setAlpha(1 - (piece.age - LIE.for) / LIE.fade);
      if (piece.age > LIE.for + LIE.fade) {
        image.destroy();
        this.pieces.splice(i, 1);
        continue;
      }
      if (piece.z <= 0 && piece.vz === 0) continue;
      piece.vz = Math.max(piece.vz - GRAVITY * air * seconds, -900 * air);
      piece.z += piece.vz * seconds;
      piece.x += piece.vx * seconds;
      piece.y += piece.vy * seconds;
      if (piece.z <= 0) {
        piece.z = 0;
        const bounces = air > 0.5 && piece.vz < -160;
        piece.vz = bounces ? -piece.vz * BOUNCE : 0;
        piece.vx *= 0.5;
        piece.vy *= 0.5;
        piece.spin *= 0.5;
      }
      image.setPosition(piece.x, piece.y - piece.z).setDepth(piece.z > 0 ? sortedDepth(piece.y) : DEPTH.ground);
      image.rotation += piece.spin * seconds;
    }
  }
}
