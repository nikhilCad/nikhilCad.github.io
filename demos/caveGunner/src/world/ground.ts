import { CHUNK, type Cave, type Point } from './cave';
import { valueNoise } from './rng';

/** Ground cover of each region, by biome index, and the share of the floor it takes. */
export const COVERS = ['turf', 'marble', 'char', 'snow', 'silt', 'plate'] as const;
export const CAPS = ['moss', 'vein', 'cinder', 'drift', 'slime', 'wire'] as const;
const AMOUNT = [0.54, 0.44, 0.42, 0.78, 0.5, 0.62];

/** True where the cover of a region lies. Patches are a few cells wide with ragged edges. */
export function covered(cave: Cave, region: number, x: number, y: number): boolean {
  const seed = cave.coverSeed(region);
  const n = valueNoise(seed, x / 5.5, y / 5.5) * 0.72 + valueNoise(seed + 1, x / 2, y / 2) * 0.28;
  return n < 0.22 + AMOUNT[region] * 0.56;
}

/** Thickets where nobody is seen: grass in Verdant Hollow, reeds in Drowned Parish. */
export function thicket(cave: Cave, region: number, x: number, y: number): boolean {
  if (region !== 0 && region !== 4) return false;
  return valueNoise(cave.coverSeed(region) + 7, x / 4.5, y / 4.5) > (region === 0 ? 0.62 : 0.68) && covered(cave, region, x, y);
}

/** Chance that fire takes hold of a cell from a burning neighbour. Only grass burns. */
export function fuel(cave: Cave, region: number, x: number, y: number): number {
  if (region !== 0) return 0;
  return thicket(cave, region, x, y) ? 0.85 : covered(cave, region, x, y) ? 0.2 : 0;
}

export interface Puddle extends Point { /** Radius along x, in cells. */ size: number; variant: number; flip: boolean; ice: boolean }

/** Tries per chunk for each region. Snow has frozen ponds, and the Parish is half under water. */
const TRIES = [16, 13, 2, 14, 46, 34];
const SIZE = [0.95, 1.9];
/** Height of a puddle as a share of its width, and how much of the painted shape counts as wet. */
export const PUDDLE_SQUASH = 0.62;
const WET = 0.8;

/** Standing water of a chunk, in cells. It never touches a wall, a fire or a house. */
export function placePuddles(cave: Cave, cx: number, cy: number, cells: boolean[][], biomeOf: (x: number, y: number) => number): Puddle[] {
  const rng = cave.puddleRng(cx, cy);
  const solids = cave.solids(cx, cy);
  const fire = cave.campfire(cx, cy) ?? cave.lair(cx, cy) ?? cave.shop(cx, cy);
  const puddles: Puddle[] = [];
  const dry = (x: number, y: number) => cells[y - cy * CHUNK]?.[x - cx * CHUNK] === false && !solids.has(`${x},${y}`);
  const region = biomeOf((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK);
  for (let i = 0; i < TRIES[region]; i++) {
    const x = (cx + rng()) * CHUNK;
    const y = (cy + rng()) * CHUNK;
    const size = SIZE[0] + rng() * (SIZE[1] - SIZE[0]);
    const puddle = { x, y, size, variant: Math.floor(rng() * 4), flip: rng() < 0.5, ice: biomeOf(x, y) === 3 };
    const tall = size * PUDDLE_SQUASH;
    const open = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]
      .every(([u, v]) => dry(Math.floor(x + u * size), Math.floor(y + v * tall - (v < 0 ? 0.3 : 0))));
    const calm = !fire || Math.hypot(fire.x - x, fire.y - y) > size + 1.6;
    if (open && calm && puddles.every((p) => Math.hypot(p.x - x, (p.y - y) / PUDDLE_SQUASH) > (p.size + size) * 0.8)) puddles.push(puddle);
  }
  return puddles;
}

export function inPuddle(p: Puddle, x: number, y: number): boolean {
  return Math.hypot((x - p.x) / p.size, (y - p.y) / (p.size * PUDDLE_SQUASH)) < WET;
}
