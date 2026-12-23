import Phaser from 'phaser';
import { SHEETS, type SheetName } from './art';
import type { Vec } from './combat/Battle';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { BIOMES } from './world/biome';
import type { Point, Town } from './world/cave';

const DOOR_REACH = 105;
/** A building in front of the player turns to glass. */
const BEHIND = { alpha: 0.38, inset: 0.42 };

/** A town, or a landmark that stands alone. */
export class Place {
  private readonly buildings: Phaser.GameObjects.Image[] = [];
  private readonly lights: Phaser.GameObjects.Image[] = [];
  private readonly doors: Vec[] = [];
  private guest: Phaser.GameObjects.Image | null = null;

  constructor(private readonly scene: Phaser.Scene, region: number, readonly town: Town | null, landmark: Point) {
    const raise = (sheet: SheetName & ('house' | 'landmark'), at: Point, frame: number, flip: boolean) => {
      const { h, ground } = SHEETS[sheet];
      const [x, y] = [at.x * TILE, at.y * TILE];
      const shade = scene.add.ellipse(x + 16, y - 16, sheet === 'house' ? 290 : 380, 56, 0x0a0c1c, 0.4).setDepth(DEPTH.ground);
      this.lights.push(shade as unknown as Phaser.GameObjects.Image);
      this.buildings.push(scene.add.image(x, y, sheet, frame).setOrigin(0.5, ground / h).setFlipX(flip).setDepth(sortedDepth(y)));
      return { x, y };
    };
    const shine = (x: number, y: number, tint: number, scale: number, alpha: number, depth: number) =>
      this.lights.push(scene.add.image(x, y, 'glow').setTint(tint).setScale(scale).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth));

    const { x, y } = raise('landmark', landmark, region, false);
    shine(x, y - 220, BIOMES[region].glow, 2.6, 0.2, DEPTH.glow);
    shine(x, y + 10, BIOMES[region].glow, 2.6, 0.34, DEPTH.groundLight);
    for (const house of town?.houses ?? []) {
      const at = raise('house', house, region * SHEETS.house.cols + house.variant, house.flip);
      shine(at.x, at.y + 24, 0xffa45c, 1.7, 0.3, DEPTH.groundLight);
      shine(at.x, at.y - 90, 0xffa45c, 1.2, 0.13, DEPTH.glow);
      this.doors.push({ x: at.x, y: at.y + 40 });
    }
  }

  /** Someone looks out for a moment. */
  answer(house: number): void {
    const { x, y } = this.doors[house];
    this.guest?.destroy();
    const guest = this.scene.add.image(x, y - 38, 'neighbour', (house + Math.floor(Math.abs(x) / TILE)) % SHEETS.neighbour.cols).setOrigin(0.5, SHEETS.neighbour.ground / SHEETS.neighbour.h).setScale(0.62, 0.66).setDepth(sortedDepth(y - 39)).setAlpha(0);
    this.guest = guest;
    this.scene.tweens.add({ targets: guest, alpha: 1, duration: 350, hold: 5200, yoyo: true, onComplete: () => guest.destroy() });
  }

  /** Index of the house whose door is in reach, or -1. */
  doorNear(player: Vec): number {
    return this.doors.findIndex((door) => Math.hypot(door.x - player.x, door.y - player.y) < DOOR_REACH);
  }

  update(player: Vec): void {
    for (const image of this.buildings) {
      const hidden = player.y < image.y && player.y > image.y - image.height * 0.92 && Math.abs(player.x - image.x) < image.width * BEHIND.inset;
      image.alpha += ((hidden ? BEHIND.alpha : 1) - image.alpha) * 0.14;
    }
  }

  destroy(): void {
    for (const object of [...this.buildings, ...this.lights, this.guest]) object?.destroy();
  }
}
