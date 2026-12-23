import Phaser from 'phaser';
import { SHEETS, type Scrap, type SheetSpec } from './art';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { BIOMES, dominant } from './world/biome';
import type { Cave } from './world/cave';
import { placeProps, type Prop } from './world/props';

type Image = Phaser.GameObjects.Image;
interface Plant { image: Image; phase: number; stiffness: number; bend: number; scale: number }
interface Moth { image: Image; x: number; y: number; phase: number }
/** What a thing breaks into, how many pieces, and how many light blows it takes. */
interface Make { scrap: Scrap; pieces: number; blows: number; /** Leaves a stub. */ stub?: true }
interface Fragile { image: Image; make: Make; x: number; y: number; middle: number; scale: number; tint: number; mode: number; left: number; hitBy: string; extras: Phaser.GameObjects.GameObject[] }
/** One thing that was hit. `middle` is its height above the ground. */
export interface Wreck { scrap: Scrap; pieces: number; x: number; y: number; middle: number; tint: number; mode: number; broke: boolean }
interface Canopy { image: Image; x: number; y: number }

const GLOWING: Partial<Record<string, { colour: number; lift: number; size: number }>> = {
  mushroom: { colour: 0x5cf5cc, lift: 70, size: 1 },
  crystal: { colour: 0xa070ff, lift: 60, size: 1.1 },
  flower: { colour: 0xffa04c, lift: 100, size: 1.1 },
  pillar: { colour: 0x7ff0e4, lift: 80, size: 0.6 },
  blaze: { colour: 0xff5a2a, lift: 40, size: 1 },
  frost: { colour: 0xbcdcff, lift: 60, size: 0.6 },
  sign: { colour: 0xff5ad2, lift: 130, size: 1.1 },
};
/** Each painted sign burns in its own colour. */
const TUBES = [0xff5ad2, 0x5cc4ff, 0xff965a, 0xbe82ff];
const REGROW_MS = 45000;
const SWAYING: Partial<Record<string, number>> = { grass: 0.07, fern: 0.03, vine: 0.05, reed: 0.05, frost: 0.012 };
const ANIMATED = new Set(['mushroom', 'flower']);
/** Plants take after their region: dry in Ember Reach, white with frost in Pale Barrow. */
const WITHERED: Record<number, { tint: number; mode: number }> = {
  2: { tint: 0xc27a48, mode: Phaser.TintModes.MULTIPLY },
  3: { tint: 0x8093b4, mode: Phaser.TintModes.SCREEN },
};
/** A heavy blow breaks everything at once. */
export const HEAVY = 3;
const FRAGILE: Partial<Record<Prop['sheet'], Make>> = {
  grass: { scrap: 'leaf', pieces: 4, blows: 1, stub: true },
  reed: { scrap: 'leaf', pieces: 4, blows: 1, stub: true },
  fern: { scrap: 'leaf', pieces: 7, blows: 1, stub: true },
  vine: { scrap: 'leaf', pieces: 5, blows: 1, stub: true },
  mushroom: { scrap: 'cap', pieces: 7, blows: 1 },
  flower: { scrap: 'petal', pieces: 7, blows: 1 },
  frost: { scrap: 'frost', pieces: 7, blows: 1 },
  crystal: { scrap: 'crystal', pieces: 10, blows: 2 },
  sign: { scrap: 'glass', pieces: 9, blows: 2 },
  stone: { scrap: 'stone', pieces: 6, blows: 2 },
  pillar: { scrap: 'stone', pieces: 14, blows: HEAVY },
};
const STUB = 0.2;
const REGROWN_MS = 500;
const LEAFY = new Set(['grass', 'fern', 'vine']);
const BRUSH_RADIUS = 95;
const CANOPY_PARALLAX = 0.14;
const CANOPY_ALPHA = 0.9;

/** Scenery of one chunk. */
export class Decor {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly plants: Plant[] = [];
  private readonly moths: Moth[] = [];
  private readonly canopies: Canopy[] = [];
  private readonly fragile = new Map<string, Fragile[]>();
  /** Fires on the ground that hurt, in pixels. */
  readonly blazes: { x: number; y: number }[] = [];

  constructor(scene: Phaser.Scene, cave: Cave, cx: number, cy: number, cells: boolean[][]) {
    const biomeOf = (x: number, y: number) => dominant(cave.biome(x, y));
    for (const [i, prop] of placeProps(cave, cx, cy, cells, biomeOf).entries()) {
      const x = prop.x * TILE;
      const y = prop.y * TILE;
      const tint = BIOMES[biomeOf(prop.x, prop.y)];

      if (prop.sheet === 'shaft') {
        const shaft = scene.add.image(x, y + 60, 'shaft').setOrigin(0.42, 0.72).setDepth(DEPTH.shaft)
          .setBlendMode(Phaser.BlendModes.ADD).setTint(tint.glow).setAlpha(0.2).setScale(prop.scale);
        scene.tweens.add({ targets: shaft, alpha: 0.1, duration: 3200 + (i % 5) * 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.objects.push(shaft);
        continue;
      }

      const animated = ANIMATED.has(prop.sheet) || prop.sheet === 'blaze';
      const image = animated
        ? scene.add.sprite(x, y, prop.sheet).play({ key: prop.sheet === 'blaze' ? 'blaze' : `${prop.sheet}-${prop.variant}`, startFrame: i % 8 })
        : scene.add.image(x, y, prop.sheet, prop.variant);
      image.setFlipX(prop.flip).setScale(prop.scale);
      this.objects.push(image);

      if (prop.sheet === 'canopy') {
        image.setDepth(DEPTH.canopy).setAlpha(0).setScale(prop.scale * 1.1);
        this.canopies.push({ image, x, y });
        continue;
      }
      if (prop.sheet === 'litter') {
        image.setDepth(DEPTH.litter).setAlpha(0.75);
        continue;
      }
      const hangs = prop.sheet === 'vine';
      const { h, ground = h }: SheetSpec = SHEETS[prop.sheet];
      image.setOrigin(0.5, hangs ? 0.02 : ground / h).setDepth(hangs ? DEPTH.ground : sortedDepth(y));
      if (prop.sheet !== 'crystal' && prop.sheet !== 'frost' && prop.sheet !== 'reed' && prop.sheet !== 'sign' && !animated) image.setTint(tint.rock);
      const withered = LEAFY.has(prop.sheet) && WITHERED[BIOMES.indexOf(tint)];
      if (withered) image.setTint(withered.tint).setTintMode(withered.mode);

      if (prop.sheet === 'blaze') this.blazes.push({ x, y });

      const stiffness = SWAYING[prop.sheet];
      if (stiffness) this.plants.push({ image, phase: i * 1.7, stiffness, bend: 0, scale: prop.scale });

      const extras: Phaser.GameObjects.GameObject[] = [];
      const make = FRAGILE[prop.sheet];
      if (make) {
        const middle = hangs ? -h * 0.4 * prop.scale : ground * 0.4 * prop.scale;
        const plain = withered ? withered : { tint: image.tintTopLeft, mode: Phaser.TintModes.MULTIPLY };
        const cell = cellOf(x, y);
        this.fragile.set(cell, [...(this.fragile.get(cell) ?? []), { image, make, x, y, middle, scale: prop.scale, ...plain, left: make.blows, hitBy: '', extras }]);
      }

      const light = GLOWING[prop.sheet];
      if (light) {
        extras.push(
          scene.add.image(x, y - light.lift * prop.scale, 'glow').setDepth(DEPTH.glow).setBlendMode(Phaser.BlendModes.ADD)
            .setTint(prop.sheet === 'sign' ? TUBES[prop.variant] : light.colour).setAlpha(0.3).setScale(light.size),
        );
        if (ANIMATED.has(prop.sheet) && i % 3 === 0) {
          const moth = scene.add.sprite(x, y, 'moth').play({ key: 'moth', startFrame: i % 6 }).setDepth(DEPTH.glow).setScale(0.6);
          extras.push(moth);
          this.moths.push({ image: moth, x, y: y - 100, phase: i });
        }
        this.objects.push(...extras);
      }
    }
  }

  update(time: number, view: Phaser.Geom.Rectangle, player: { x: number; y: number }): void {
    const t = time / 1000;
    for (const plant of this.plants) {
      const { image } = plant;
      if (!near(view, image.x, image.y)) continue;
      const dx = image.x - player.x;
      const distance = Math.hypot(dx, (image.y - player.y) * 1.4);
      const push = distance < BRUSH_RADIUS ? Math.sign(dx || 1) * (1 - distance / BRUSH_RADIUS) * plant.stiffness * 8 : 0;
      plant.bend += (push - plant.bend) * 0.16;
      image.rotation = Math.sin(t * 1.3 + plant.phase + image.x * 0.004) * plant.stiffness + plant.bend;
    }
    for (const { image, x, y, phase } of this.moths) {
      image.setPosition(x + Math.sin(t * 0.9 + phase) * 70, y + Math.sin(t * 1.7 + phase * 2) * 34);
      image.rotation = Math.cos(t * 0.9 + phase) * 0.5;
    }
    for (const { image, x, y } of this.canopies) {
      image.setPosition(x + (x - view.centerX) * CANOPY_PARALLAX, y + (y - view.centerY) * CANOPY_PARALLAX);
      // It frames the picture, and must never cover what the player looks at.
      image.setAlpha(CANOPY_ALPHA * Phaser.Math.SmoothStep(Math.hypot((image.x - view.centerX) / view.width, (image.y - view.centerY) / view.height), 0.26, 0.42));
    }
  }

  /** Hits everything within reach of a point. One blow, known by its name, hits each thing once. */
  blow(at: { x: number; y: number }, reach: number, force: number, by: string): Wreck[] {
    const wrecks: Wreck[] = [];
    const span = Math.ceil(reach / TILE) + 1;
    for (let dy = -span; dy <= span; dy++) {
      for (let dx = -span; dx <= span; dx++) {
        for (const thing of this.fragile.get(cellOf(at.x + dx * TILE, at.y + dy * TILE)) ?? []) {
          // What hangs on a wall is reached from the ground below it.
          const foot = thing.y - Math.min(0, thing.middle);
          if (thing.left <= 0 || thing.hitBy === by || Math.hypot(thing.x - at.x, foot - at.y) > reach) continue;
          thing.hitBy = by;
          thing.left -= force;
          const { make, x, middle, tint, mode } = thing;
          const broke = thing.left <= 0;
          wrecks.push({ scrap: make.scrap, pieces: broke ? make.pieces : 2, x, y: foot, middle: Math.abs(middle), tint, mode, broke });
          if (broke) this.fell(thing);
          else thing.image.scene.tweens.add({ targets: thing.image, x: { from: x + 5, to: x }, duration: 140, ease: 'Bounce.out' });
        }
      }
    }
    return wrecks;
  }

  /** True if tall plants stood in the cell of a point, and somebody cut all of them. */
  isCut(x: number, y: number): boolean {
    const stalks = (this.fragile.get(cellOf(x, y)) ?? []).filter(({ make }) => make.stub);
    return stalks.length > 0 && stalks.every(({ left }) => left <= 0);
  }

  /** Everything stands again, as if nobody had come. */
  regrow(): void {
    for (const thing of [...this.fragile.values()].flat()) {
      thing.hitBy = '';
      const broken = thing.left <= 0;
      thing.left = thing.make.blows;
      if (!broken) continue;
      const { image, x, scale, extras } = thing;
      image.scene.tweens.killTweensOf(image);
      image.setVisible(true).setAlpha(1).setX(x).setScale(scale, scale * STUB);
      image.scene.tweens.add({ targets: image, scaleY: scale, duration: REGROWN_MS, ease: 'Back.out' });
      for (const extra of extras) (extra as Image).setVisible(true);
    }
  }

  private fell({ image, make, scale, extras }: Fragile): void {
    image.scene.tweens.killTweensOf(image);
    if (make.stub) image.scene.tweens.add({ targets: image, scaleY: scale * STUB, duration: 90, ease: 'Quad.out' });
    else image.setVisible(false);
    for (const extra of extras) (extra as Image).setVisible(false);
  }

  /** Plants in the cell of a point burn down, and grow back later. */
  scorch(x: number, y: number): void {
    const [cx, cy] = [Math.floor(x / TILE), Math.floor(y / TILE)];
    for (const { image, scale } of this.plants) {
      if (this.isFelled(image) || Math.floor(image.x / TILE) !== cx || Math.floor(image.y / TILE) !== cy || image.scaleY < scale * 0.9) continue;
      image.scene.tweens.add({ targets: image, scaleY: scale * 0.12, alpha: 0.5, duration: 1400, onComplete: () => image.scene?.tweens.add({ targets: image, scaleY: scale, alpha: 1, delay: REGROW_MS, duration: 3000 }) });
    }
  }

  private isFelled(image: Image): boolean {
    return this.fragile.get(cellOf(image.x, image.y))?.some((thing) => thing.image === image && thing.left <= 0) ?? false;
  }

  destroy(scene: Phaser.Scene): void {
    for (const object of this.objects) {
      scene.tweens.killTweensOf(object);
      object.destroy();
    }
  }
}

const cellOf = (x: number, y: number) => `${Math.floor(x / TILE)},${Math.floor(y / TILE)}`;

function near(view: Phaser.Geom.Rectangle, x: number, y: number): boolean {
  return x > view.x - 150 && x < view.right + 150 && y > view.y - 150 && y < view.bottom + 200;
}
