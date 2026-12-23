import { DEATH_ROW, HERO_COLS, HERO_FRAME, HERO_ROWS } from './heroPose.ts';
import { TREE } from './treeShape.ts';

/** `ground` is the row, in pixels, where the subject touches the floor. */
export interface SheetSpec { w: number; h: number; cols: number; rows: number; ground?: number }

const monster = { w: 256, h: 224, cols: 8, rows: 6, ground: 192 };
const boss = { w: 480, h: 448, cols: 8, rows: 6, ground: 400 };
/** First frame of each row in a monster sheet. */
export const BEAST_ROWS = { calm: 0, windup: 8, strike: 16, hunt: 24, faces: 32, death: 40 };

/** Shared by the art tool, which paints the sheets, and the game, which loads them. */
export const SHEETS = {
  hero: { w: HERO_FRAME.w, h: HERO_FRAME.h, cols: HERO_COLS, rows: HERO_ROWS, ground: 168 },
  scarf: { w: 256, h: 32, cols: 1, rows: 1 },
  'hero-eyes': { w: 64, h: 48, cols: 8, rows: 2 },
  keeper: { w: 384, h: 320, cols: 8, rows: 3, ground: 286 },
  altar: { w: 128, h: 112, cols: 1, rows: 1, ground: 92 },
  guns: { w: 144, h: 80, cols: 10, rows: 1 },
  bullet: { w: 64, h: 32, cols: 3, rows: 1 },
  cast: { w: 64, h: 64, cols: 4, rows: 3 },
  preta: monster,
  vetala: monster,
  candle: monster,
  rootling: monster,
  heike: monster,
  tenaga: monster,
  hag: monster,
  grim: monster,
  coffer: monster,
  fetch: monster,
  abbot: boss,
  choir: boss,
  weigher: boss,
  huntsman: boss,
  matron: boss,
  jiangshi: monster,
  penanggal: monster,
  overseer: boss,
  house: { w: 448, h: 416, cols: 3, rows: 6, ground: 392 },
  landmark: { w: 512, h: 576, cols: 6, rows: 1, ground: 540 },
  puddle: { w: 384, h: 256, cols: 4, rows: 1 },
  ghost: { w: 256, h: 160, cols: 4, rows: 1 },
  blaze: { w: 128, h: 128, cols: 8, rows: 1, ground: 112 },
  frost: { w: 160, h: 176, cols: 4, rows: 1, ground: 166 },
  reed: { w: 144, h: 192, cols: 4, rows: 1, ground: 182 },
  sign: { w: 160, h: 224, cols: 4, rows: 1, ground: 212 },
  crack: { w: 256, h: 192, cols: 3, rows: 1 },
  stele: { w: 160, h: 208, cols: 1, rows: 1, ground: 192 },
  keepsake: { w: 96, h: 96, cols: 6, rows: 1, ground: 84 },
  neighbour: { w: 128, h: 160, cols: 3, rows: 1, ground: 150 },
  charm: { w: 112, h: 112, cols: 4, rows: 4 },
  mark: { w: 72, h: 72, cols: 12, rows: 1 },
  parchment: { w: 1720, h: 960, cols: 1, rows: 1 },
  bolt: { w: 256, h: 64, cols: 4, rows: 1 },
  parry: { w: 256, h: 256, cols: 6, rows: 1 },
  chest: { w: 256, h: 224, cols: 4, rows: 1, ground: 192 },
  trap: { w: 176, h: 160, cols: 6, rows: 1, ground: 124 },
  mouth: { w: 96, h: 96, cols: 2, rows: 1 },
  watcher: { w: 160, h: 224, cols: 4, rows: 1, ground: 204 },
  dart: { w: 96, h: 32, cols: 1, rows: 1 },
  gaze: { w: 480, h: 280, cols: 1, rows: 1 },
  crown: { w: 96, h: 72, cols: 1, rows: 1 },
  slash: { w: 256, h: 256, cols: 7, rows: 1 },
  hit: { w: 256, h: 160, cols: 6, rows: 1 },
  impact: { w: 320, h: 320, cols: 4, rows: 1 },
  gust: { w: 320, h: 128, cols: 5, rows: 1 },
  spark: { w: 128, h: 128, cols: 6, rows: 1 },
  burst: { w: 256, h: 256, cols: 8, rows: 1, ground: 200 },
  orb: { w: 64, h: 64, cols: 6, rows: 1 },
  breath: { w: 48, h: 48, cols: 8, rows: 1 },
  tree: { w: TREE.w, h: TREE.h, cols: 1, rows: 1 },
  relics: { w: 112, h: 112, cols: 4, rows: 6 },
  pip: { w: 48, h: 56, cols: 2, rows: 1 },
  wisp: { w: 96, h: 96, cols: 8, rows: 1 },
  moth: { w: 64, h: 64, cols: 6, rows: 1 },
  dust: { w: 96, h: 96, cols: 6, rows: 1 },
  mushroom: { w: 160, h: 160, cols: 8, rows: 3, ground: 150 },
  flower: { w: 160, h: 192, cols: 8, rows: 2, ground: 182 },
  grass: { w: 128, h: 112, cols: 5, rows: 1, ground: 102 },
  fern: { w: 240, h: 208, cols: 4, rows: 1, ground: 164 },
  crystal: { w: 176, h: 192, cols: 4, rows: 1, ground: 180 },
  stone: { w: 128, h: 96, cols: 4, rows: 1, ground: 86 },
  vine: { w: 112, h: 176, cols: 4, rows: 1 },
  pillar: { w: 176, h: 256, cols: 3, rows: 1, ground: 244 },
  campfire: { w: 192, h: 192, cols: 8, rows: 2 },
  /** Rows are regions. */
  litter: { w: 128, h: 96, cols: 4, rows: 6 },
  canopy: { w: 448, h: 352, cols: 2, rows: 1 },
  /** Pieces of broken scenery. Rows are `SCRAPS`. */
  scrap: { w: 48, h: 48, cols: 4, rows: 7 },
  firecloud: { w: 512, h: 448, cols: 4, rows: 1 },
} as const satisfies Record<string, SheetSpec>;

export const SCRAPS = ['leaf', 'crystal', 'stone', 'cap', 'petal', 'frost', 'glass'] as const;
export type Scrap = (typeof SCRAPS)[number];

export type SheetName = keyof typeof SHEETS;

export const IMAGES = ['rock-top', 'rock-face', 'rock-shade', 'floor', 'fog', 'glow', 'shaft', 'mote', 'darkness', 'sigil', 'drop',
  'cap-moss', 'cap-vein', 'cap-cinder', 'cap-drift', 'cap-slime', 'cap-wire', 'cover-turf', 'cover-marble', 'cover-char', 'cover-snow', 'cover-silt', 'cover-plate', 'cover-cobble'] as const;

export interface AnimSpec { key: string; sheet: SheetName; from: number; count: number; fps: number; loop: boolean }

export const MONSTER_SHEETS = ['preta', 'vetala', 'candle', 'rootling', 'heike', 'tenaga', 'hag', 'grim', 'coffer', 'fetch', 'abbot', 'choir', 'weigher', 'huntsman', 'matron', 'jiangshi', 'penanggal', 'overseer'] as const;

const row = (key: string, sheet: SheetName, r: number, count: number, fps: number, loop = true): AnimSpec => ({
  key, sheet, from: r * SHEETS[sheet].cols, count, fps, loop,
});

export const ANIMS: AnimSpec[] = [
  row('hero-death', 'hero', DEATH_ROW, HERO_COLS, 10, false),
  ...MONSTER_SHEETS.flatMap((sheet) => [row(`${sheet}-move`, sheet, 0, 8, 10), row(`${sheet}-hunt`, sheet, 3, 8, 13), row(`${sheet}-death`, sheet, 5, 8, SHEETS[sheet].w === boss.w ? 6 : 12, false)]),
  row('keeper-idle', 'keeper', 0, 8, 7),
  row('keeper-pleased', 'keeper', 1, 8, 10, false),
  row('keeper-sour', 'keeper', 2, 8, 10, false),
  row('cast-seek', 'cast', 0, 4, 9),
  row('cast-return', 'cast', 1, 4, 14),
  row('cast-lob', 'cast', 2, 4, 12),
  row('cast-ride', 'ghost', 0, 4, 12),
  row('blaze', 'blaze', 0, 8, 12),
  row('bullet', 'bullet', 0, 3, 20),
  row('slash', 'slash', 0, 7, 28, false),
  row('hit', 'hit', 0, 6, 26, false),
  row('impact', 'impact', 0, 4, 22, false),
  row('gust', 'gust', 0, 5, 20, false),
  row('spark', 'spark', 0, 6, 24, false),
  row('parry', 'parry', 0, 6, 22, false),
  row('bolt', 'bolt', 0, 4, 18),
  row('burst', 'burst', 0, 8, 18, false),
  row('orb', 'orb', 0, 6, 12),
  row('breath', 'breath', 0, 8, 10),
  row('wisp', 'wisp', 0, 8, 10),
  row('moth', 'moth', 0, 6, 14),
  row('dust', 'dust', 0, 6, 14, false),
  row('mushroom-0', 'mushroom', 0, 8, 6),
  row('mushroom-1', 'mushroom', 1, 8, 6),
  row('mushroom-2', 'mushroom', 2, 8, 6),
  row('flower-0', 'flower', 0, 8, 6),
  row('flower-1', 'flower', 1, 8, 6),
  row('campfire', 'campfire', 1, 8, 12),
];
