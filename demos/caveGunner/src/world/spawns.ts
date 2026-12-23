import { BIOME_BEASTS, BIOME_BOSS, type Kind } from '../combat/bestiary';
import { depthAt } from '../combat/threat';
import { CHUNK, type Cave } from './cave';

export interface Spawn { kind: Kind; x: number; y: number; crowned: boolean }

const PER_CHUNK = [7, 11];
const NEAR_START = 4;
const CROWN_CHANCE = 0.07;
/** The Fetch hunts alone, away from the first fire. */
const FETCH = { chance: 0.14, depth: 1.5 };
const SAFE_CELLS = 8;
const TOWN_CELLS = 12;

/** Monsters of a chunk, in cells. A lair holds only its boss. */
export function placeMonsters(cave: Cave, cx: number, cy: number, cells: boolean[][], biomeOf: (x: number, y: number) => number): Spawn[] {
  const lair = cave.lair(cx, cy);
  if (lair) return [{ kind: BIOME_BOSS[biomeOf(lair.x, lair.y)], x: lair.x, y: lair.y, crowned: false }];

  const rng = cave.monsterRng(cx, cy);
  const haven = cave.campfire(cx, cy) ?? cave.shop(cx, cy);
  const safe = cave.town(cx, cy) ? TOWN_CELLS : SAFE_CELLS;
  const solids = cave.solids(cx, cy);
  const open: { x: number; y: number }[] = [];
  for (let row = 1; row < CHUNK; row++) {
    for (let col = 1; col < CHUNK; col++) {
      const roomy = !cells[row][col] && !cells[row - 1][col] && !cells[row + 1][col] && !cells[row][col - 1] && !cells[row][col + 1];
      const x = cx * CHUNK + col + 0.5;
      const y = cy * CHUNK + row + 0.5;
      if (roomy && !(haven && Math.hypot(x - haven.x, y - haven.y) < safe) && !solids.has(`${cx * CHUNK + col},${cy * CHUNK + row}`)) open.push({ x, y });
    }
  }

  const count = cx === 0 && cy === 0 ? NEAR_START : PER_CHUNK[0] + Math.floor(rng() * (PER_CHUNK[1] - PER_CHUNK[0] + 1));
  const spawns = Array.from({ length: Math.min(count, open.length) }, () => {
    const [at] = open.splice(Math.floor(rng() * open.length), 1);
    const beasts = BIOME_BEASTS[biomeOf(at.x, at.y)];
    return { kind: beasts[Math.floor(rng() * beasts.length)], ...at, crowned: rng() < CROWN_CHANCE };
  });
  if (open.length && depthAt(open[0].x, open[0].y) > FETCH.depth && rng() < FETCH.chance) {
    spawns.push({ kind: 'fetch', ...open[Math.floor(rng() * open.length)], crowned: false });
  }
  return spawns;
}
