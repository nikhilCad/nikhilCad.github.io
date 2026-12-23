import Phaser from 'phaser';
import { BEAST_ROWS, SHEETS } from './art';
import type { Battle, Enemy, Hazard, Vec } from './combat/Battle';
import { BESTIARY, type Kind } from './combat/bestiary';
import { heft } from './combat/combo';
import { depthAt, powerAt } from './combat/threat';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { playOnce } from './effects';
import { Flesh } from './motion';
import { ACCENT } from './palette';
import { dominant } from './world/biome';
import type { Cave } from './world/cave';
import { chunkKey } from './world/ChunkManager';
import { placeSecrets } from './world/secrets';
import { placeMonsters } from './world/spawns';
import { CHEST_ORIGIN } from './Secrets';

const FLASH_MS = 90;
/** Above this radius an eruption would hide the fighters. */
const WIDE_ERUPTION = 130;
const FLASH_TINT = 0x8e8a80;
/** Fast guns must not make a monster strobe. */
const FLASH_GAP_MS = 400;
const SHOT_LIFT = 24;
const BULLET_LIFT = 46;
const PAIN_MS = 210;
const ALERT_MS = 420;
const BLINK = { every: 2600, length: 130 };
const { windup: WINDUP, strike: STRIKE, faces: FACES } = BEAST_ROWS;
/** Share of the strike at which each frame starts. The smears are short and the landed pose is held. */
const STRIKE_CUES = [0, 0.13, 0.32, 0.6, 0.85];
const FOLLOW_THROUGH_S = 0.3;
const HIT_SHAKE = 5;
const CROWN_SIZE = 1.24;
const HEALTH = { width: 74, height: 5 };
/** How far the head is above the feet. */
const HEAD: Record<Kind, number> = { preta: 134, vetala: 140, candle: 156, rootling: 148, coffer: 112, fetch: 130, heike: 143, tenaga: 151, hag: 155, grim: 127, abbot: 330, choir: 330, weigher: 330, huntsman: 340, matron: 350, jiangshi: 140, penanggal: 142, overseer: 350 };
/** A chest that is alive moves once in a while, if you wait for it. */
const HELD_BREATH = { every: 4200, length: 800 };

interface View {
  sprite: Phaser.GameObjects.Sprite;
  flesh: Flesh;
  light: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  crown: Phaser.GameObjects.Image | null;
  flashUntil: number;
  painUntil: number;
  alertUntil: number;
  calm: boolean;
}

/** Spawns monsters with their chunks and draws whatever the battle contains. */
export class Monsters {
  private readonly views = new Map<number, View>();
  private readonly shots = new Map<number, Phaser.GameObjects.Sprite>();
  private readonly bullets = new Map<number, Phaser.GameObjects.Sprite>();
  private readonly warnings = new Map<number, Phaser.GameObjects.Image>();
  private readonly spawnIds = new Map<number, string>();
  private readonly health: Phaser.GameObjects.Graphics;
  private last = 0;
  /** Killed since the last rest. They stay dead until then. */
  private readonly slain = new Set<string>();

  constructor(private readonly scene: Phaser.Scene, private readonly cave: Cave, private readonly battle: Battle, private readonly fallenBosses: Set<string>, private readonly opened: Set<string>) {
    this.health = scene.add.graphics().setDepth(DEPTH.glow);
  }

  enterChunk(cx: number, cy: number, cells: boolean[][]): void {
    const key = chunkKey(cx, cy);
    if (this.fallenBosses.has(key)) return;
    placeMonsters(this.cave, cx, cy, cells, (x, y) => dominant(this.cave.biome(x, y))).forEach(({ kind, x, y, crowned }, i) => {
      const id = `${key}#${i}`;
      if (!this.slain.has(id)) this.spawnIds.set(this.battle.spawn(kind, x * TILE, y * TILE, key, powerAt(depthAt(x, y)), crowned).id, id);
    });
    const { chest } = placeSecrets(this.cave, cx, cy, cells);
    if (chest?.mimic && !this.opened.has(key)) this.battle.spawn('coffer', chest.x * TILE, chest.y * TILE, key, powerAt(depthAt(chest.x, chest.y)));
  }

  leaveChunk(key: string): void {
    this.battle.despawn(key);
  }

  /** Clears the field, so that resting can fill it again. */
  reset(): void {
    this.battle.despawn();
    this.slain.clear();
    this.spawnIds.clear();
  }

  /** Shows a blow that travels along `way`. */
  wound(enemy: Enemy, way: Vec, damage: number, time: number): void {
    const view = this.views.get(enemy.id);
    view?.flesh.hit(way, 0.7 + heft(damage) * 0.3);
    if (view && time > view.flashUntil + FLASH_GAP_MS) {
      view.flashUntil = time + FLASH_MS;
      view.painUntil = time + PAIN_MS;
    }
    this.spray(enemy, way, 0.6 + Math.min(0.4, heft(damage) * 0.1));
  }

  lunge({ x, y, aim, kind }: Enemy): void {
    const size = BESTIARY[kind].boss ? 1.7 : 0.9;
    playOnce(this.scene, 'gust', x, y - SHEETS[kind].ground * 0.3, DEPTH.sorted + 4, ACCENT[kind]).setRotation(Math.atan2(aim.y, aim.x)).setScale(size).setAlpha(0.7);
  }

  die(enemy: Enemy, way: Vec): void {
    const id = this.spawnIds.get(enemy.id);
    if (id) this.slain.add(id);
    const { boss } = BESTIARY[enemy.kind];
    this.spray(enemy, way, boss ? 1.5 : 0.9);
    playOnce(this.scene, 'impact', enemy.x, enemy.y - this.middle(enemy), DEPTH.glow).setScale(boss ? 1.4 : 0.5).setRotation(Math.random() * 6);
    const view = this.views.get(enemy.id);
    if (!view) return;
    this.views.delete(enemy.id);
    const { sprite, light, shadow, crown } = view;
    crown?.destroy();
    if (Math.abs(way.x) > 0.15) sprite.setFlipX(way.x > 0);
    sprite.setTintMode(Phaser.TintModes.MULTIPLY).setTint(0xffffff).setScale(1).setRotation(0).play(`${enemy.kind}-death`);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.destroy());
    if (!boss) this.scene.tweens.add({ targets: [sprite, shadow], x: enemy.x + way.x * 60, y: enemy.y + way.y * 60, duration: 420, ease: 'Cubic.out' });
    this.scene.tweens.add({ targets: [light, shadow], alpha: 0, duration: 500, onComplete: () => { light.destroy(); shadow.destroy(); } });
  }

  private spray(enemy: Enemy, way: Vec, scale: number): void {
    playOnce(this.scene, 'hit', enemy.x, enemy.y - this.middle(enemy), DEPTH.glow, ACCENT[enemy.kind]).setOrigin(52 / 256, 0.5)
      .setRotation(Math.atan2(way.y, way.x) + (Math.random() - 0.5) * 0.3).setScale(scale);
  }

  erupt(hazard: Hazard): void {
    playOnce(this.scene, 'burst', hazard.x, hazard.y, DEPTH.glow, ACCENT[hazard.kind]).setOrigin(0.5, 190 / 256).setScale(hazard.radius / 78).setAlpha(hazard.radius > WIDE_ERUPTION ? 0.5 : 0.9);
  }

  /** `frozen` is true while an impact holds the picture still. */
  update(time: number, frozen: boolean): void {
    const seconds = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    const { battle } = this;
    const alive = new Set(battle.enemies.map((e) => e.id));
    for (const [id, view] of this.views) {
      if (alive.has(id)) continue;
      Object.values(view).forEach((part) => part instanceof Phaser.GameObjects.GameObject && part.destroy());
      this.views.delete(id);
    }
    for (const enemy of battle.enemies) this.draw(enemy, time, seconds, frozen);
    this.drawHealth();

    sync(this.shots, battle.shots, (shot) =>
      this.scene.add.sprite(0, 0, 'orb').play('orb').setDepth(DEPTH.glow).setTint(ACCENT[shot.kind]).setBlendMode(Phaser.BlendModes.ADD),
    (sprite, shot) => sprite.setPosition(shot.x, shot.y - SHOT_LIFT));

    sync(this.bullets, battle.bullets, (b) =>
      b.flight === 'arc'
        ? this.scene.add.sprite(0, 0, 'bolt').play('bolt').setDepth(DEPTH.glow).setTint(ACCENT.storm).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5, 0.8).setRotation(Math.atan2(b.vy, b.vx))
        : b.flight
        ? this.scene.add.sprite(0, 0, 'cast').play(`cast-${b.flight}`).setDepth(DEPTH.glow).setScale(b.flight === 'return' ? 1.1 : b.flight === 'ride' || b.flight === 'lob' ? 0.9 : 0.75).setFlipY(b.flight === 'ride' && b.vx < 0).setData('born', time)
        : this.scene.add.sprite(0, 0, 'bullet').play('bullet').setDepth(DEPTH.glow).setTint(ACCENT.wanderer).setScale(0.7 + heft(b.damage) * 0.12).setRotation(Math.atan2(b.vy, b.vx)),
    (sprite, b) => {
      sprite.setPosition(b.x, b.y - BULLET_LIFT);
      if (b.flight === 'return') sprite.setRotation(time / 45);
      if (b.flight === 'ride') sprite.setRotation(Math.atan2(b.vy, b.vx));
      // It is thrown, so it rises and falls.
      if (b.flight === 'lob') sprite.y -= Math.sin(Math.min(1, (time - sprite.getData('born')) / 600) * Math.PI) * 90;
      if (b.flight === 'seek') sprite.setRotation(Math.atan2(b.vy, b.vx));
    });

    sync(this.warnings, battle.hazards, (h) =>
      this.scene.add.image(h.x, h.y, 'sigil').setDepth(DEPTH.warning).setTint(ACCENT[h.kind]).setDisplaySize(h.radius * 2, h.radius * 2).setBlendMode(Phaser.BlendModes.ADD),
    (image, h) => image.setAlpha(h.delay > 0 ? Math.min(1, 0.35 + 0.65 * Math.max(0, 1 - h.delay)) : 1).setRotation(time / 900));
  }

  private draw(enemy: Enemy, time: number, seconds: number, frozen: boolean): void {
    const { kind } = enemy;
    const { h, ground } = SHEETS[kind];
    const { radius, boss, hides } = BESTIARY[kind];
    const size = enemy.crowned ? CROWN_SIZE : 1;
    let view = this.views.get(enemy.id);
    if (!view) {
      view = {
        sprite: this.scene.add.sprite(enemy.x, enemy.y, kind).setOrigin(0.5, hides ? CHEST_ORIGIN : (ground - 8) / h).play({ key: `${kind}-move`, startFrame: enemy.id % 8 }),
        light: this.scene.add.image(0, 0, 'glow').setDepth(DEPTH.glow).setBlendMode(Phaser.BlendModes.ADD).setTint(ACCENT[kind]).setScale(boss ? 1.5 : 0.6),
        flesh: new Flesh(boss ? 3.5 : 1),
        shadow: this.scene.add.ellipse(0, 0, radius * 2.3 * size, radius * 0.8 * size, 0x02060c, 0.5).setDepth(DEPTH.ground),
        crown: enemy.crowned ? this.scene.add.image(0, 0, 'crown').setDepth(DEPTH.glow) : null,
        flashUntil: 0, painUntil: 0, alertUntil: 0, calm: true,
      };
      this.views.set(enemy.id, view);
    }
    const { sprite, light, shadow, flesh, crown } = view;
    const { aim } = enemy;
    const charge = this.battle.windup(enemy);
    let push = 0;
    let hop = 0;

    if (enemy.state === 'windup') {
      // The pull back is quick, then the pose is held and shakes until it breaks.
      const pulled = Math.min(5, Math.floor(charge * 11));
      sprite.stop().setFrame(WINDUP + (pulled < 5 ? pulled : 6 + (Math.floor(time / 45) % 2)));
      push = -14 * Math.min(1, charge * 2);
    } else if (enemy.state === 'strike') {
      const share = enemy.t / enemy.attack!.active;
      sprite.stop().setFrame(STRIKE + STRIKE_CUES.filter((cue) => share >= cue).length - 1);
    } else if (enemy.state === 'recover' && enemy.t < FOLLOW_THROUGH_S) {
      sprite.stop().setFrame(STRIKE + 5 + Math.min(2, Math.floor((enemy.t / FOLLOW_THROUGH_S) * 3)));
    } else if (time < view.painUntil) {
      sprite.stop().setFrame(FACES + 2 + (enemy.id % 2));
    } else if (enemy.state === 'recover' || enemy.state === 'stagger') {
      sprite.stop().setFrame(FACES + 4 + (Math.floor(time / 260) % 2));
    } else if (time < view.alertUntil) {
      hop = Math.max(0, Math.sin((1 - (view.alertUntil - time) / ALERT_MS) * Math.PI * 1.6)) * (boss ? 10 : 20);
      sprite.stop().setFrame(FACES + (view.alertUntil - time > ALERT_MS / 2 ? 0 : 1));
    } else if (enemy.state === 'idle' && hides) {
      const breath = ((time + enemy.id * 733) % HELD_BREATH.every) / HELD_BREATH.length;
      sprite.stop().setFrame(breath < 1 ? Math.floor(breath * 8) : 0);
    } else if (enemy.state === 'idle' && (time + enemy.id * 733) % BLINK.every < BLINK.length) {
      sprite.stop().setFrame(FACES + 6 + (enemy.id % 2));
    } else {
      sprite.play(`${kind}-${enemy.state === 'idle' ? 'move' : 'hunt'}`, true);
      // Weight moves in steps: the body surges and hangs instead of gliding.
      if (enemy.state === 'chase') push = Math.sin(sprite.anims.getProgress() * Math.PI * 4) * 7;
    }
    if (view.calm && enemy.state !== 'idle') {
      view.alertUntil = time + ALERT_MS;
      flesh.pulse(0.3);
    }
    view.calm = enemy.state === 'idle';

    const flashing = time < view.flashUntil;
    // A pale veil, not a white cut-out: the drawing stays readable, also on snow.
    sprite.setTintMode(flashing ? Phaser.TintModes.SCREEN : Phaser.TintModes.MULTIPLY).setTint(flashing ? FLASH_TINT : 0xffffff);
    if (Math.abs(aim.x) > 0.15 && sprite.flipX !== aim.x < 0) {
      sprite.setFlipX(aim.x < 0);
      flesh.turn();
    }
    const body = flesh.update(seconds);
    const shake = frozen && time < view.painUntil ? (Math.random() - 0.5) * 2 * HIT_SHAKE : 0;
    const reach = push * (boss ? 1.6 : 1);
    sprite.setPosition(enemy.x + aim.x * reach + body.x + shake, enemy.y + aim.y * reach * 0.6 + body.y - hop)
      .setScale(body.scaleX * size, body.scaleY * size).setRotation(body.rotation).setDepth(sortedDepth(enemy.y));
    shadow.setPosition(enemy.x, enemy.y + 2);
    crown?.setPosition(sprite.x, enemy.y - HEAD[kind] * size + Math.sin(time / 380 + enemy.id) * 4).setAlpha(sprite.alpha);
    light.setVisible(!hides || enemy.state !== 'idle').setPosition(enemy.x, enemy.y - ground * 0.42).setAlpha(0.16 + charge * 0.4 + (this.battle.isEnraged(enemy) ? 0.12 : 0));
  }

  /** Only what is hurt shows how much. Bosses have their own bar. */
  private drawHealth(): void {
    this.health.clear();
    for (const e of this.battle.enemies) {
      if (e.hp >= e.maxHp || BESTIARY[e.kind].boss) continue;
      const x = e.x - HEALTH.width / 2;
      const y = e.y - HEAD[e.kind] * (e.crowned ? CROWN_SIZE : 1) - (e.crowned ? 40 : 14);
      this.health.fillStyle(0x02050a, 0.75).fillRect(x - 2, y - 2, HEALTH.width + 4, HEALTH.height + 4);
      this.health.fillStyle(ACCENT[e.kind], 0.9).fillRect(x, y, (HEALTH.width * Math.max(0, e.hp)) / e.maxHp, HEALTH.height);
    }
  }

  private middle(enemy: Enemy): number {
    return SHEETS[enemy.kind].ground * 0.35;
  }
}

function sync<T extends { id: number }, V extends Phaser.GameObjects.GameObject>(views: Map<number, V>, items: T[], create: (item: T) => V, place: (view: V, item: T) => void): void {
  const present = new Set(items.map((item) => item.id));
  for (const [id, view] of views) {
    if (present.has(id)) continue;
    view.destroy();
    views.delete(id);
  }
  for (const item of items) {
    let view = views.get(item.id);
    if (!view) views.set(item.id, (view = create(item)));
    place(view, item);
  }
}
