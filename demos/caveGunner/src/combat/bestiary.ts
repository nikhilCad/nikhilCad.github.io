import type { MONSTER_SHEETS } from '../art';

export type Kind = (typeof MONSTER_SHEETS)[number];

interface Timing {
  /** Seconds of warning before the attack lands. */
  windup: number;
  active: number;
  recover: number;
  /** Distance to the player, in pixels, at which the attack is chosen. */
  reach: [min: number, max: number];
  /** Damage at the first campfire. Depth multiplies it. */
  damage: number;
  /** Extra strikes that follow without a full warning. */
  again?: number;
  /** Used only once a boss drops below half health. */
  enraged?: boolean;
}

export type Attack = Timing & (
  | { type: 'lunge'; speed: number }
  | { type: 'shots'; count: number; spread: number; speed: number; waves?: number }
  | { type: 'slam'; radius: number }
  | { type: 'spikes'; count: number; radius: number; fans?: number }
  | { type: 'rain'; count: number; radius: number }
  | { type: 'blink' }
  /** Calls small monsters, up to `most` at once. They leave with the one who called them. */
  | { type: 'call'; kind: Kind; count: number; most: number }
);

export interface Beast {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  /** Distance at which it notices the player. */
  sight: number;
  breath: [min: number, max: number];
  attacks: Attack[];
  boss?: boolean;
  /** Waits in the shape of something else, and does not notice anyone by sight. */
  hides?: boolean;
  /** Share of the damage that gets through a shell, except while it attacks. */
  shell?: number;
}

const FULL_CIRCLE = Math.PI * 2;

export const BESTIARY: Record<Kind, Beast> = {
  preta: {
    name: 'Preta', hp: 75, speed: 215, radius: 28, sight: 620, breath: [5, 8],
    attacks: [{ type: 'lunge', windup: 0.5, active: 0.24, recover: 0.6, reach: [0, 190], speed: 700, damage: 26, again: 1 }],
  },
  vetala: {
    name: 'Vetala', hp: 65, speed: 310, radius: 24, sight: 740, breath: [5, 9],
    attacks: [{ type: 'lunge', windup: 0.55, active: 0.4, recover: 0.75, reach: [0, 380], speed: 920, damage: 24, again: 1 }],
  },
  candle: {
    name: 'Corpse Candle', hp: 75, speed: 130, radius: 24, sight: 760, breath: [6, 10],
    attacks: [
      { type: 'shots', windup: 0.7, active: 0.5, recover: 1, reach: [170, 660], count: 3, spread: 0.55, speed: 390, waves: 2, damage: 22 },
      { type: 'shots', windup: 0.75, active: 0.15, recover: 1.1, reach: [0, 240], count: 10, spread: FULL_CIRCLE, speed: 300, damage: 20 },
    ],
  },
  rootling: {
    name: 'Rootling', hp: 160, speed: 225, radius: 34, sight: 640, breath: [8, 13],
    attacks: [
      { type: 'lunge', windup: 0.7, active: 0.5, recover: 0.8, reach: [130, 460], speed: 860, damage: 38 },
      { type: 'slam', windup: 0.6, active: 0.25, recover: 0.7, reach: [0, 150], radius: 125, damage: 32 },
    ],
  },
  heike: {
    name: 'Heike', hp: 130, speed: 200, radius: 36, sight: 600, breath: [9, 14], shell: 0.5,
    attacks: [
      { type: 'lunge', windup: 0.6, active: 0.3, recover: 1, reach: [0, 270], speed: 820, damage: 30, again: 1 },
      { type: 'slam', windup: 0.65, active: 0.25, recover: 0.9, reach: [0, 140], radius: 130, damage: 32 },
    ],
  },
  tenaga: {
    name: 'Tenaga', hp: 185, speed: 185, radius: 34, sight: 660, breath: [10, 15],
    attacks: [
      { type: 'slam', windup: 0.85, active: 0.3, recover: 0.95, reach: [0, 210], radius: 185, damage: 44 },
      { type: 'shots', windup: 0.8, active: 0.2, recover: 1, reach: [230, 680], count: 1, spread: 0, speed: 640, damage: 34 },
    ],
  },
  hag: {
    name: 'Drowned Hag', hp: 62, speed: 180, radius: 24, sight: 760, breath: [7, 11],
    attacks: [
      { type: 'rain', windup: 0.7, active: 0.3, recover: 1.1, reach: [180, 720], count: 4, radius: 72, damage: 24 },
      { type: 'shots', windup: 0.6, active: 0.4, recover: 0.9, reach: [140, 620], count: 2, spread: 0.4, speed: 420, waves: 2, damage: 20 },
      { type: 'blink', windup: 0.5, active: 0.15, recover: 0.5, reach: [0, 170], damage: 0 },
    ],
  },
  grim: {
    name: 'Church Grim', hp: 44, speed: 335, radius: 22, sight: 700, breath: [3, 6],
    attacks: [{ type: 'lunge', windup: 0.5, active: 0.26, recover: 0.65, reach: [0, 270], speed: 900, damage: 19 }],
  },
  jiangshi: {
    name: 'Jiangshi', hp: 115, speed: 205, radius: 28, sight: 640, breath: [9, 14],
    attacks: [
      { type: 'lunge', windup: 0.5, active: 0.26, recover: 0.7, reach: [0, 250], speed: 860, damage: 28, again: 2 },
      { type: 'slam', windup: 0.65, active: 0.25, recover: 0.8, reach: [0, 130], radius: 120, damage: 30 },
    ],
  },
  penanggal: {
    name: 'Penanggal', hp: 70, speed: 265, radius: 24, sight: 780, breath: [8, 12],
    attacks: [
      { type: 'shots', windup: 0.6, active: 0.45, recover: 0.95, reach: [190, 700], count: 1, spread: 0, speed: 620, waves: 3, damage: 19 },
      { type: 'lunge', windup: 0.55, active: 0.32, recover: 0.8, reach: [0, 260], speed: 940, damage: 25 },
    ],
  },
  coffer: {
    name: 'Hungry Reliquary', hp: 260, speed: 235, radius: 38, sight: 700, breath: [45, 70], hides: true,
    attacks: [
      { type: 'lunge', windup: 0.5, active: 0.3, recover: 1.1, reach: [0, 340], speed: 900, damage: 46, again: 2 },
      { type: 'slam', windup: 0.65, active: 0.3, recover: 0.9, reach: [0, 170], radius: 160, damage: 40 },
    ],
  },
  fetch: {
    name: 'The Fetch', hp: 230, speed: 350, radius: 26, sight: 720, breath: [60, 85],
    attacks: [
      { type: 'lunge', windup: 0.5, active: 0.2, recover: 0.7, reach: [120, 420], speed: 1250, damage: 30, again: 2 },
      { type: 'slam', windup: 0.5, active: 0.22, recover: 0.55, reach: [0, 140], radius: 135, damage: 34 },
      { type: 'blink', windup: 0.5, active: 0.15, recover: 0.2, reach: [330, 900], damage: 0 },
    ],
  },
  abbot: {
    name: 'The Antlered Abbot', hp: 1000, speed: 215, radius: 58, sight: 620, breath: [260, 320], boss: true,
    attacks: [
      { type: 'slam', windup: 0.65, active: 0.35, recover: 0.6, reach: [0, 230], radius: 195, damage: 46 },
      { type: 'spikes', windup: 0.7, active: 0.4, recover: 0.75, reach: [180, 900], count: 9, radius: 62, fans: 3, damage: 38 },
      { type: 'rain', windup: 0.7, active: 0.4, recover: 0.7, reach: [260, 900], count: 6, radius: 78, damage: 36 },
      { type: 'lunge', windup: 0.85, active: 0.55, recover: 0.95, reach: [260, 900], speed: 1080, damage: 52, again: 2 },
      { type: 'spikes', windup: 0.8, active: 0.5, recover: 0.85, reach: [0, 900], count: 8, radius: 62, fans: 5, damage: 40, enraged: true },
    ],
  },
  choir: {
    name: 'The Unsleeping Choir', hp: 780, speed: 145, radius: 52, sight: 640, breath: [260, 320], boss: true,
    attacks: [
      { type: 'shots', windup: 0.75, active: 0.6, recover: 0.7, reach: [0, 900], count: 12, spread: FULL_CIRCLE, speed: 260, waves: 2, damage: 24 },
      { type: 'shots', windup: 0.6, active: 0.75, recover: 0.7, reach: [160, 900], count: 4, spread: 0.9, speed: 390, waves: 3, damage: 24 },
      { type: 'blink', windup: 0.5, active: 0.2, recover: 0.25, reach: [0, 900], damage: 0 },
      { type: 'shots', windup: 0.95, active: 1.4, recover: 1, reach: [0, 900], count: 10, spread: FULL_CIRCLE, speed: 260, waves: 4, damage: 26, enraged: true },
    ],
  },
  weigher: {
    name: 'The Weigher of Hearts', hp: 1100, speed: 235, radius: 60, sight: 620, breath: [260, 320], boss: true,
    attacks: [
      { type: 'lunge', windup: 0.6, active: 0.32, recover: 0.75, reach: [0, 480], speed: 1050, damage: 42, again: 1 },
      { type: 'slam', windup: 0.8, active: 0.35, recover: 0.75, reach: [0, 260], radius: 235, damage: 56 },
      { type: 'rain', windup: 0.65, active: 0.4, recover: 0.85, reach: [200, 900], count: 9, radius: 84, damage: 38 },
      { type: 'rain', windup: 0.7, active: 0.6, recover: 0.85, reach: [0, 900], count: 16, radius: 84, damage: 38, enraged: true },
    ],
  },
  huntsman: {
    name: 'The Headless Huntsman', hp: 860, speed: 260, radius: 60, sight: 660, breath: [260, 320], boss: true,
    attacks: [
      { type: 'lunge', windup: 0.75, active: 0.5, recover: 0.9, reach: [150, 900], speed: 1100, damage: 44, again: 1 },
      { type: 'slam', windup: 0.7, active: 0.3, recover: 0.7, reach: [0, 230], radius: 200, damage: 46 },
      { type: 'shots', windup: 0.65, active: 0.5, recover: 0.75, reach: [180, 900], count: 5, spread: 0.9, speed: 430, waves: 2, damage: 28 },
      { type: 'call', windup: 0.9, active: 0.3, recover: 1, reach: [0, 900], kind: 'grim', count: 1, most: 2, damage: 0 },
      { type: 'spikes', windup: 0.75, active: 0.45, recover: 0.8, reach: [0, 900], count: 9, radius: 60, fans: 4, damage: 38, enraged: true },
    ],
  },
  matron: {
    name: 'The Drowned Matron', hp: 900, speed: 165, radius: 56, sight: 640, breath: [260, 320], boss: true,
    attacks: [
      { type: 'rain', windup: 0.7, active: 0.4, recover: 0.75, reach: [180, 900], count: 8, radius: 82, damage: 36 },
      { type: 'slam', windup: 0.75, active: 0.35, recover: 0.7, reach: [0, 240], radius: 215, damage: 48 },
      { type: 'shots', windup: 0.7, active: 0.6, recover: 0.7, reach: [0, 900], count: 11, spread: FULL_CIRCLE, speed: 280, waves: 2, damage: 26 },
      { type: 'call', windup: 0.9, active: 0.3, recover: 0.9, reach: [0, 900], kind: 'hag', count: 1, most: 2, damage: 0 },
      { type: 'blink', windup: 0.5, active: 0.2, recover: 0.3, reach: [0, 220], damage: 0 },
      { type: 'rain', windup: 0.75, active: 0.6, recover: 0.85, reach: [0, 900], count: 14, radius: 82, damage: 38, enraged: true },
    ],
  },
  overseer: {
    name: 'The Brazen Overseer', hp: 1060, speed: 185, radius: 60, sight: 640, breath: [260, 320], boss: true,
    attacks: [
      { type: 'slam', windup: 0.75, active: 0.35, recover: 0.7, reach: [0, 250], radius: 220, damage: 50 },
      { type: 'spikes', windup: 0.7, active: 0.4, recover: 0.7, reach: [120, 900], count: 10, radius: 58, fans: 1, damage: 42, again: 2 },
      { type: 'shots', windup: 0.7, active: 0.8, recover: 0.8, reach: [160, 900], count: 3, spread: 0.5, speed: 470, waves: 4, damage: 26 },
      { type: 'lunge', windup: 0.8, active: 0.42, recover: 0.9, reach: [200, 800], speed: 1080, damage: 48 },
      { type: 'call', windup: 0.9, active: 0.3, recover: 0.9, reach: [0, 900], kind: 'penanggal', count: 1, most: 2, damage: 0 },
      { type: 'spikes', windup: 0.85, active: 0.5, recover: 0.9, reach: [0, 900], count: 9, radius: 58, fans: 6, damage: 40, enraged: true },
    ],
  },
};

/** Index matches the biome index. */
export const BIOME_BEASTS: Kind[][] = [
  ['rootling', 'preta', 'rootling', 'tenaga'],
  ['vetala', 'candle', 'vetala', 'hag'],
  ['preta', 'candle', 'tenaga', 'vetala'],
  ['grim', 'tenaga', 'grim', 'vetala'],
  ['heike', 'hag', 'heike', 'preta'],
  ['jiangshi', 'penanggal', 'jiangshi', 'penanggal'],
];
export const BIOME_BOSS: Kind[] = ['abbot', 'choir', 'weigher', 'huntsman', 'matron', 'overseer'];
