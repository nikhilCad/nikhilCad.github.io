import Phaser from 'phaser';
import { SHEETS } from './art';
import type { Battle, Enemy, Vec } from './combat/Battle';
import { BIOME_BEASTS } from './combat/bestiary';
import { depthAt, powerAt } from './combat/threat';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { ACCENT } from './palette';
import { dominant } from './world/biome';
import type { Cave } from './world/cave';
import { isReady, questById, type Deeds, type Quest, type QuestState } from './world/quests';

const REACH = 95;
const PREY = { title: 'The Crowned Husband', hp: 1.6 };

interface Keepsake extends Vec { quest: Quest; parts: Phaser.GameObjects.Image[] }

/** What the wanderer has promised at doors, and what those promises put into the world. */
export class Errands {
  private readonly keepsakes = new Map<string, Keepsake>();
  private readonly prey = new Map<number, string>();
  private readonly quests = new Map<string, Quest>();

  constructor(private readonly scene: Phaser.Scene, private readonly cave: Cave, private readonly battle: Battle, readonly deeds: Deeds & { states: Record<string, QuestState> }) {
    for (const id of Object.keys(deeds.states)) {
      const quest = questById(cave, id);
      if (quest) this.quests.set(id, quest);
    }
  }

  stateOf(quest: Quest): QuestState | null {
    return this.deeds.states[quest.id] ?? null;
  }

  isReady(quest: Quest): boolean {
    return isReady(quest, this.deeds);
  }

  accept(quest: Quest): void {
    this.deeds.states[quest.id] = 'taken';
    this.quests.set(quest.id, quest);
  }

  settle(quest: Quest): void {
    this.deeds.states[quest.id] = 'done';
  }

  /** Promises that are still open. */
  get open(): Quest[] {
    return [...this.quests.values()].filter(({ id }) => this.deeds.states[id] !== 'done');
  }

  /** Where a promise leads now: to the deed, or back to the door. In cells. */
  aimOf(quest: Quest): Vec {
    return this.isReady(quest) ? quest.town : quest.at;
  }

  /** Puts keepsakes and prey into a chunk. Safe to call again after a rest. */
  enterChunk(key: string): void {
    for (const quest of this.open) {
      if (quest.target !== key || this.deeds.states[quest.id] !== 'taken') continue;
      if (quest.kind === 'fetch' && !this.keepsakes.has(quest.id)) this.lay(quest);
      if (quest.kind === 'hunt' && ![...this.prey].some(([enemy, id]) => id === quest.id && this.battle.enemies.some((e) => e.id === enemy))) this.release(quest);
    }
  }

  leaveChunk(key: string): void {
    for (const [id, { quest, parts }] of this.keepsakes) {
      if (quest.target !== key) continue;
      parts.forEach((part) => part.destroy());
      this.keepsakes.delete(id);
    }
  }

  near(at: Vec): Quest | null {
    for (const { quest, x, y } of this.keepsakes.values()) if (Math.hypot(x - at.x, y - at.y) < REACH) return quest;
    return null;
  }

  take(quest: Quest): void {
    const found = this.keepsakes.get(quest.id);
    if (!found) return;
    this.deeds.states[quest.id] = 'held';
    this.keepsakes.delete(quest.id);
    this.scene.tweens.add({ targets: found.parts, y: '-=90', alpha: 0, duration: 650, ease: 'Cubic.out', onComplete: () => found.parts.forEach((part) => part.destroy()) });
  }

  /** Returns true if this death was a promise kept. */
  slain(enemy: Enemy): boolean {
    const id = this.prey.get(enemy.id);
    if (!id) return false;
    this.prey.delete(enemy.id);
    this.deeds.states[id] = 'held';
    return true;
  }

  private lay(quest: Quest): void {
    const [x, y] = [quest.at.x * TILE, quest.at.y * TILE];
    const thing = this.scene.add.image(x, y, 'keepsake', quest.item).setOrigin(0.5, SHEETS.keepsake.ground / SHEETS.keepsake.h).setDepth(sortedDepth(y));
    const light = this.scene.add.image(x, y - 24, 'glow').setTint(ACCENT.breath).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.glow).setScale(0.7).setAlpha(0.35);
    this.keepsakes.set(quest.id, { quest, x, y, parts: [thing, light] });
  }

  private release(quest: Quest): void {
    const { x, y } = quest.at;
    const power = powerAt(depthAt(x, y));
    const [kind] = BIOME_BEASTS[dominant(this.cave.biome(x, y))];
    const enemy = this.battle.spawn(kind, x * TILE, y * TILE, quest.target, { ...power, hp: power.hp * PREY.hp }, true);
    enemy.title = PREY.title;
    this.prey.set(enemy.id, quest.id);
  }
}
