import { gunById } from './combat/armoury';
import { WORN_LIMIT, charmById } from './combat/charms';
import { LEVEL_CAP, SKILLS, type Levels } from './combat/skills';
import { isHint } from './hints';
import type { Seen } from './world/chart';
import type { QuestState } from './world/quests';

export interface Save {
  /** Chunk of the campfire to respawn at. */
  at: [number, number];
  /** Chunk keys ("cx,cy") of all lit campfires. */
  lit: string[];
  breath: number;
  /** Levels in each limb of the ash tree. */
  levels: Levels;
  /** Embers found in chests. */
  embers: number;
  /** Chunk keys of opened chests and dead mimics. */
  opened: string[];
  /** Ids of the skills kindled at campfires. */
  skills: string[];
  /** Chunk keys of lairs whose boss is dead. */
  bosses: string[];
  /** Ids of bought guns, and the one in hand. */
  guns: string[];
  gun: string | null;
  /** Ids of found charms, and of the ones that are worn. */
  charms: string[];
  worn: string[];
  /** Seen squares of the map, and chunk keys of places that someone spoke of. */
  seen: Seen;
  heard: string[];
  quests: Record<string, QuestState>;
  /** Chunk keys of cracked walls that are gone. */
  broken: string[];
  /** Ids of hints that are not needed any more. */
  learned: string[];
  /** Breath left where the player last died. */
  remnant: { x: number; y: number; breath: number } | null;
}

const key = (seed: string) => `cave-gunner:save:v1:${seed}`;
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isLevels = (v: unknown): v is Levels => Array.isArray(v) && v.length === 4 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= LEVEL_CAP);

const STATES: unknown[] = ['taken', 'held', 'done'];
/** Keeps the entries of a stored object that are still good. */
function entries<T>(v: unknown, good: (value: unknown) => boolean): Record<string, T> {
  return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, value]) => good(value))) as Record<string, T> : {};
}

/** What a wanderer has before the first campfire. */
export const newSave = (): Save => ({
  at: [0, 0], lit: [], breath: 0, levels: [0, 0, 0, 0], embers: 0, opened: [], skills: [], bosses: [], guns: [], gun: null,
  charms: [], worn: [], seen: {}, heard: [], quests: {}, broken: [], learned: [], remnant: null,
});

export function loadSave(seed: string, storage: Pick<Storage, 'getItem'>): Save | null {
  try {
    const raw = JSON.parse(storage.getItem(key(seed)) ?? 'null');
    if (!Array.isArray(raw?.at) || raw.at.length !== 2 || !raw.at.every(Number.isInteger) || !strings(raw.lit)) return null;
    const { remnant } = raw;
    // Saves from before breath call it gold.
    const breath = raw.breath ?? raw.gold;
    const left = remnant && (remnant.breath ?? remnant.gold);
    const guns = strings(raw.guns) ? raw.guns.filter((id: string) => gunById(id)) : [];
    const charms = strings(raw.charms) ? raw.charms.filter((id: string) => charmById(id)) : [];
    return {
      at: raw.at,
      lit: raw.lit,
      breath: Number.isInteger(breath) && breath > 0 ? breath : 0,
      levels: isLevels(raw.levels) ? raw.levels : [0, 0, 0, 0],
      embers: Number.isInteger(raw.embers) && raw.embers > 0 ? raw.embers : 0,
      opened: strings(raw.opened) ? raw.opened : [],
      skills: strings(raw.skills) ? SKILLS.map((s) => s.id).filter((id) => raw.skills.includes(id)) : [],
      bosses: strings(raw.bosses) ? raw.bosses : [],
      guns,
      gun: guns.includes(raw.gun) ? raw.gun : guns[0] ?? null,
      charms,
      worn: strings(raw.worn) ? raw.worn.filter((id: string) => charms.includes(id)).slice(0, WORN_LIMIT) : [],
      seen: entries<number>(raw.seen, (bits) => Number.isInteger(bits) && (bits as number) > 0 && (bits as number) < 65536),
      heard: strings(raw.heard) ? raw.heard : [],
      quests: entries<QuestState>(raw.quests, (state) => STATES.includes(state)),
      broken: strings(raw.broken) ? raw.broken : [],
      learned: strings(raw.learned) ? raw.learned.filter(isHint) : [],
      remnant: remnant && [remnant.x, remnant.y, left].every(Number.isFinite) ? { x: remnant.x, y: remnant.y, breath: left } : null,
    };
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store it, for example with a full quota. */
export function writeSave(seed: string, save: Save, storage: Pick<Storage, 'setItem'>): boolean {
  try {
    storage.setItem(key(seed), JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
