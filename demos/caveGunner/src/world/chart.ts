import { CHUNK, type Cave, type Point } from './cave';

/** The map fills in by squares of this many cells. */
export const SQUARE = 8;
const PER_CHUNK = CHUNK / SQUARE;
/** How far the wanderer sees, in cells. A little less than the screen shows. */
const EYES = { x: 9, y: 6 };

/** Seen squares of each chunk, as bits. */
export type Seen = Record<string, number>;

const locate = (x: number, y: number) => {
  const [cx, cy] = [Math.floor(x / CHUNK), Math.floor(y / CHUNK)];
  return { key: `${cx},${cy}`, bit: 1 << (Math.floor((y - cy * CHUNK) / SQUARE) * PER_CHUNK + Math.floor((x - cx * CHUNK) / SQUARE)) };
};

export function isSeen(seen: Seen, x: number, y: number): boolean {
  const { key, bit } = locate(x, y);
  return Boolean((seen[key] ?? 0) & bit);
}

/** Marks what is in view from a cell. Returns true if any of it is new. */
export function reveal(seen: Seen, x: number, y: number): boolean {
  let fresh = false;
  for (const dy of [-EYES.y, 0, EYES.y]) {
    // No step may be longer than a square, or it would leave a hole.
    for (const dx of [-EYES.x, -EYES.x / 2, 0, EYES.x / 2, EYES.x]) {
      const { key, bit } = locate(x + dx, y + dy);
      if ((seen[key] ?? 0) & bit) continue;
      seen[key] = (seen[key] ?? 0) | bit;
      fresh = true;
    }
  }
  return fresh;
}

/** Order matches the columns of the marks sheet. */
export const MARKS = ['fire', 'cold', 'town', 'shop', 'lair', 'landmark', 'grave', 'errand', 'crack', 'remnant', 'you', 'ring'] as const;
export type MarkKind = (typeof MARKS)[number];
export interface Mark { kind: MarkKind; key: string; at: Point; /** Known only from what people say. */ hearsay: boolean }

/** Places of the map. `heard` holds chunks that someone spoke of. */
export function marksOf(cave: Cave, seen: Seen, heard: ReadonlySet<string>, lit: ReadonlySet<string>, bosses: ReadonlySet<string>): Mark[] {
  const marks: Mark[] = [];
  for (const key of new Set([...Object.keys(seen), ...heard, ...lit])) {
    const [cx, cy] = key.split(',').map(Number);
    const told = heard.has(key);
    const add = (kind: MarkKind, at: Point | null) => {
      if (!at) return;
      const visited = isSeen(seen, at.x, at.y) || lit.has(key);
      if (visited || told) marks.push({ kind, key, at: { x: at.x, y: at.y }, hearsay: !visited });
    };
    const lair = cave.lair(cx, cy);
    const town = cave.town(cx, cy);
    if (lair) add(bosses.has(key) ? 'grave' : 'lair', lair);
    if (town) add('town', { x: town.x, y: town.y - 6 });
    add('shop', cave.shop(cx, cy));
    add('landmark', cave.landmark(cx, cy));
    const fire = cave.campfire(cx, cy) ?? (bosses.has(key) ? lair : null);
    add(lit.has(key) ? 'fire' : 'cold', fire && lair ? { x: fire.x + 3, y: fire.y } : fire);
  }
  return marks;
}
