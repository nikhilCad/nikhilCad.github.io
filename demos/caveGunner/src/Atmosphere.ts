import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';
import { BIOMES, blend, dominant, gloom, type Weights } from './world/biome';

const FOG = [
  { alpha: 0.3, parallax: 0.85, drift: 14, scale: 2.2 },
  { alpha: 0.2, parallax: 1.25, drift: -26, scale: 1.5 },
];

const CLEAR_MAJORITY = 0.6;

/** Screen-wide mood: floor, fog, floating motes and the darkness around the player. */
export class Atmosphere {
  private readonly floor: Phaser.GameObjects.TileSprite;
  private readonly fog: Phaser.GameObjects.TileSprite[];
  private readonly darkness: Phaser.GameObjects.Image;
  private readonly motes: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly focus = new Phaser.Math.Vector2();

  constructor(scene: Phaser.Scene) {
    const cover = (texture: string) => scene.add.tileSprite(0, 0, VIEW_W, VIEW_H, texture).setOrigin(0).setScrollFactor(0);
    this.floor = cover('floor').setDepth(DEPTH.floor);
    this.fog = FOG.map(({ alpha, scale }) =>
      cover('fog').setDepth(DEPTH.fog).setAlpha(alpha).setTileScale(scale).setBlendMode(Phaser.BlendModes.ADD));
    this.darkness = scene.add.image(VIEW_W / 2, VIEW_H / 2, 'darkness').setScrollFactor(0).setDepth(DEPTH.darkness).setDisplaySize(VIEW_W, VIEW_H);
    this.motes = scene.add.particles(0, 0, 'mote', {
      emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(-VIEW_W * 0.6, -VIEW_H * 0.6, VIEW_W * 1.2, VIEW_H * 1.2) } as never,
      speedX: { min: -14, max: 14 }, speedY: { min: -26, max: -4 },
      lifespan: { min: 4000, max: 8000 }, frequency: 70, advance: 6000,
      scale: { min: 0.1, max: 0.38 },
      alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: unknown, t: number) => Math.sin(t * Math.PI) * 0.75 },
      blendMode: 'ADD',
    }).setDepth(DEPTH.motes);
    this.motes.startFollow(this.focus);
  }

  /** Returns the current area name, or null on the border between areas. */
  update(time: number, camera: Phaser.Cameras.Scene2D.Camera, weights: Weights): string | null {
    // Screen-fixed layers follow the scroll, not the view, because the view shrinks when the camera pushes in.
    const { scrollX: x, scrollY: y } = camera;
    this.focus.set(x + VIEW_W / 2, y + VIEW_H / 2);
    this.floor.setTilePosition(Math.round(x), Math.round(y)).setTint(blend(weights, 'floor'));
    this.fog.forEach((fog, i) => {
      const { parallax, drift, scale } = FOG[i];
      fog.setTilePosition((x * parallax + (time / 1000) * drift) / scale, (y * parallax) / scale).setTint(blend(weights, 'fog'));
    });
    this.darkness.setTint(blend(weights, 'dark')).setAlpha(gloom(weights));
    this.motes.setParticleTint(blend(weights, 'glow'));
    return Math.max(...weights) > CLEAR_MAJORITY ? BIOMES[dominant(weights)].name : null;
  }
}
