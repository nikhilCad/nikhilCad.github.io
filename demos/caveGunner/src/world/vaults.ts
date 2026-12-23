import { CHUNK, type Cave, type Point } from './cave';

export type VaultKind = 'lore' | 'charm' | 'warden';
/** A room behind a cracked wall. The cave keeps it solid until the wall breaks. All positions are in cells. */
export interface Vault {
  kind: VaultKind;
  /** Foot of the cracked wall, on its south side. */
  door: Point;
  room: Point;
  /** Cells ("x,y") that turn to floor when the wall breaks. */
  opens: Set<string>;
}

const CHANCE = 0.42;
const ROOM = { left: 2, right: 3, near: 3, far: 6 };
const SOLID = { left: 3, right: 4, far: 7 };

/** `cells` are the untouched cells of the chunk. The room never reaches its edge, so no neighbour has to know. */
export function findVault(cave: Cave, cx: number, cy: number, cells: boolean[][]): Vault | null {
  if ((cx === 0 && cy === 0) || cave.lair(cx, cy) || cave.shop(cx, cy) || cave.town(cx, cy) || cave.landmark(cx, cy)) return null;
  const rng = cave.vaultRng(cx, cy);
  if (rng() >= CHANCE) return null;
  const roll = rng();
  const kind: VaultKind = roll < 0.35 ? 'lore' : roll < 0.65 ? 'charm' : 'warden';

  const solid = (top: number, bottom: number, left: number, right: number) => {
    for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) if (!cells[row][col]) return false;
    return true;
  };
  const spots: { col: number; row: number }[] = [];
  for (let row = SOLID.far + 1; row < CHUNK - 2; row++) {
    for (let col = SOLID.left + 1; col < CHUNK - SOLID.right - 1; col++) {
      if (cells[row][col] || cells[row][col + 1] || cells[row + 1][col] || cells[row + 1][col + 1]) continue;
      if (solid(row - 2, row - 1, col - 1, col + 2) && solid(row - SOLID.far, row - 3, col - SOLID.left, col + SOLID.right)) spots.push({ col, row });
    }
  }
  if (!spots.length) return null;
  const { col, row } = spots[Math.floor(rng() * spots.length)];
  const [x, y] = [cx * CHUNK + col, cy * CHUNK + row];
  const opens = new Set<string>();
  for (const dy of [1, 2]) for (const dx of [0, 1]) opens.add(`${x + dx},${y - dy}`);
  for (let dy = ROOM.near; dy <= ROOM.far; dy++) for (let dx = -ROOM.left; dx <= ROOM.right; dx++) opens.add(`${x + dx},${y - dy}`);
  return { kind, door: { x: x + 1, y }, room: { x: x + 1, y: y - 4 }, opens };
}

/** What is cut into the stones of shut rooms. */
const CARVED = [
  'We dug down to bury the king. We are still digging',
  'The first fire was lit by someone who was afraid. It has not gone out',
  'Do not count the judges of this place. They count you',
  'Whoever walked here before you wore a red scarf too',
  'The Widow was the first customer',
  'They shut me in with the bell. It is very quiet. It is very kind',
  'Every road here goes home. None of them say whose',
  'We gave the river a judge, and the judge gave it back',
  'If you can read this, the wall has failed',
  'I kept one ember. Somebody will be cold',
  'The dead do not hate you. You are only very loud',
  'The city went under with its lights on. We could see them for years',
];
export const carving = (cave: Cave, cx: number, cy: number) => CARVED[Math.floor(cave.giftRng(cx, cy)() * CARVED.length)];

/** Names of those who were shut in, by biome index. */
export const WARDENS = ['The Root Below', 'The Shut Eye', 'The Unpaid Guard', 'The Last Dog', 'The Sunken Oath', 'The Night Shift'];
