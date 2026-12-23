import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { powerAt, depthAt } from './combat/threat';
import { EYE_HEIGHT, GAZE, type Trap, type Traps } from './combat/Traps';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { ACCENT } from './palette';
import type { Cave } from './world/cave';
import { chunkKey } from './world/ChunkManager';
import { placeSecrets } from './world/secrets';

export const CHEST_REACH = 96;
export const CHEST_ORIGIN = 184 / 224;
const CHEST_BREATH = 34;
const LID_MS = 130;

interface Chest extends Vec { key: string; ember: boolean; charm: boolean; breath: number; sprite: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse }
interface TrapView { base: Phaser.GameObjects.Image; mouth: Phaser.GameObjects.Image | null; light: Phaser.GameObjects.Image | null }

/** Chests that are only chests, and the traps between them. Chests that are hungry belong to `Monsters`. */
export class Secrets {
  private readonly chests = new Map<string, Chest>();
  private readonly views = new Map<number, TrapView>();
  private readonly darts = new Map<number, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene, private readonly cave: Cave, private readonly traps: Traps, private readonly opened: Set<string>) {}

  enterChunk(cx: number, cy: number, cells: boolean[][]): void {
    const key = chunkKey(cx, cy);
    const { chest, traps } = placeSecrets(this.cave, cx, cy, cells);
    this.traps.add(key, traps, (x, y) => powerAt(depthAt(x, y)).damage);
    if (!chest || chest.mimic) return;
    const at = { x: chest.x * TILE, y: chest.y * TILE };
    this.chests.set(key, {
      key, ...at, ember: chest.ember, charm: chest.charm, breath: Math.round(CHEST_BREATH * powerAt(depthAt(chest.x, chest.y)).breath),
      sprite: this.scene.add.image(at.x, at.y, 'chest', this.opened.has(key) ? 3 : 0).setOrigin(0.5, CHEST_ORIGIN).setDepth(sortedDepth(at.y)),
      shadow: this.scene.add.ellipse(at.x, at.y + 2, 100, 26, 0x02060c, 0.5).setDepth(DEPTH.ground),
    });
  }

  leaveChunk(key: string): void {
    const chest = this.chests.get(key);
    chest?.sprite.destroy();
    chest?.shadow.destroy();
    this.chests.delete(key);
    this.traps.remove(key);
  }

  chestNear(at: Vec): Chest | null {
    for (const chest of this.chests.values()) if (!this.opened.has(chest.key) && Math.hypot(chest.x - at.x, chest.y - at.y) < CHEST_REACH) return chest;
    return null;
  }

  open({ key, sprite }: Chest): void {
    this.opened.add(key);
    [1, 2].forEach((frame, i) => this.scene.time.delayedCall(i * LID_MS, () => { if (sprite.active) sprite.setFrame(frame); }));
    this.scene.time.delayedCall(1100, () => { if (sprite.active) sprite.setFrame(3); });
  }

  update(time: number): void {
    const present = new Set(this.traps.all.map((trap) => trap.id));
    for (const [id, view] of this.views) {
      if (present.has(id)) continue;
      for (const part of Object.values(view)) part?.destroy();
      this.views.delete(id);
    }
    for (const trap of this.traps.all) this.draw(trap, time);

    const flying = new Set(this.traps.darts.map((dart) => dart.id));
    for (const [id, sprite] of this.darts) {
      if (flying.has(id)) continue;
      sprite.destroy();
      this.darts.delete(id);
    }
    for (const dart of this.traps.darts) {
      let sprite = this.darts.get(dart.id);
      if (!sprite) this.darts.set(dart.id, (sprite = this.scene.add.image(0, 0, 'dart').setDepth(DEPTH.glow).setScale(dart.heavy ? 1.5 : 1).setRotation(Math.atan2(dart.vy, dart.vx))));
      sprite.setPosition(dart.x, dart.y - 40);
    }
  }

  private draw(trap: Trap, time: number): void {
    const { kind, x, y, state, t } = trap;
    let view = this.views.get(trap.id);
    if (!view) {
      const watcher = kind === 'watcher';
      const base = this.scene.add.image(x, y, watcher ? 'watcher' : 'trap').setOrigin(0.5, watcher ? 200 / 224 : 124 / 160).setDepth(watcher ? sortedDepth(y) : DEPTH.ground);
      const mouth = kind === 'dart' ? this.scene.add.image(trap.mouth.x, trap.mouth.y - 32, 'mouth').setScale(0.72).setDepth(DEPTH.ground) : null;
      const light = watcher ? this.scene.add.image(x, y, 'gaze').setOrigin(0, 0.5).setDepth(DEPTH.warning).setBlendMode(Phaser.BlendModes.ADD) : null;
      this.views.set(trap.id, (view = { base, mouth, light }));
    }
    const { base, mouth, light } = view;
    if (kind === 'dart') {
      const live = state === 'armed' || (state === 'spent' && t < 0.4);
      base.setFrame(state === 'set' ? 0 : 1);
      mouth!.setFrame(live ? 1 : 0);
      return;
    }
    if (kind === 'teeth') {
      const biting = state === 'spent' && t < 0.42;
      base.setFrame(state === 'set' ? 2 : state === 'armed' ? 3 : biting ? 4 : t < 0.9 ? 5 : 2);
      base.setX(x + (state === 'armed' ? Math.sin(time / 14) * 2.5 : 0)).setDepth(biting ? sortedDepth(y + 20) : DEPTH.ground);
      return;
    }
    const awake = trap.blind <= 0 && state !== 'spent';
    base.setFrame(trap.blind > 0.6 ? 3 : trap.blind > 0 || state === 'spent' ? 2 : trap.sure > 0.05 ? 1 : 0);
    light!.setVisible(awake).setPosition(x, y - EYE_HEIGHT * 0.1).setRotation(trap.gaze).setCrop(0, 0, this.traps.sight(trap) * (480 / GAZE.length), 280)
      .setTint(ACCENT.trap).setAlpha(0.42 + trap.sure * 0.58 + Math.sin(time / 300) * 0.03);
  }
}
