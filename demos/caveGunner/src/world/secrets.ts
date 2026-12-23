import { CHUNK, type Cave } from './cave';
import { depthAt } from '../combat/threat';

export type TrapKind = 'dart' | 'teeth' | 'watcher';
export interface TrapSpec {
  kind: TrapKind;
  /** Middle of the trigger, or the foot of a watcher, in cells. */
  x: number;
  y: number;
  /** Row of the wall that holds the mouth of a dart trap. */
  wall?: number;
}
export interface ChestSpec { x: number; y: number; mimic: boolean; /** Holds an ember, or a charm, as well as breath. */ ember: boolean; charm: boolean }
export interface Secrets { chest: ChestSpec | null; traps: TrapSpec[] }

const CHEST_CHANCE = 0.45;
const MIMIC_CHANCE = 0.4;
const EMBER_CHANCE = 0.2;
const CHARM_CHANCE = 0.3;
const QUIET_CELLS = 8;
const TOWN_CELLS = 12;
const LANDMARK_CELLS = 4.5;
const TRAPS = { least: 3, most: 9, gap: 4 };
const DART_RANGE = [2, 5];
const KINDS: TrapKind[] = ['dart', 'teeth', 'watcher', 'dart', 'teeth'];

/** Chest and traps of a chunk. Fires, shops and lairs are left alone, so there is always somewhere to breathe. */
export function placeSecrets(cave: Cave, cx: number, cy: number, cells: boolean[][]): Secrets {
  if (cave.lair(cx, cy)) return { chest: null, traps: [] };
  const rng = cave.secretRng(cx, cy);
  const calm = cave.campfire(cx, cy) ?? cave.shop(cx, cy) ?? cave.landmark(cx, cy);
  const quiet = cave.town(cx, cy) ? TOWN_CELLS : cave.landmark(cx, cy) ? LANDMARK_CELLS : QUIET_CELLS;
  const solids = cave.solids(cx, cy);
  const rock = (col: number, row: number) => (cells[row]?.[col] ?? true) || solids.has(`${cx * CHUNK + col},${cy * CHUNK + row}`);
  const floor: { col: number; row: number }[] = [];
  for (let row = 2; row < CHUNK - 1; row++) {
    for (let col = 1; col < CHUNK - 1; col++) {
      const near = calm && Math.hypot(cx * CHUNK + col + 0.5 - calm.x, cy * CHUNK + row + 0.5 - calm.y) < quiet;
      if (!rock(col, row) && !near) floor.push({ col, row });
    }
  }
  const take = (fits: (col: number, row: number) => boolean) => {
    const from = Math.floor(rng() * floor.length);
    for (let i = 0; i < floor.length; i++) {
      const { col, row } = floor[(from + i) % floor.length];
      if (fits(col, row)) return { col, row };
    }
    return null;
  };
  const at = (col: number, row: number, dy = 0.5) => ({ x: cx * CHUNK + col + 0.5, y: cy * CHUNK + row + dy });

  let chest: ChestSpec | null = null;
  const wants = rng() < CHEST_CHANCE;
  const spot = take((col, row) => rock(col, row - 1) && !rock(col - 1, row) && !rock(col + 1, row) && !rock(col, row + 1));
  if (wants && spot) chest = { ...at(spot.col, spot.row, 0.55), mimic: rng() < MIMIC_CHANCE, ember: rng() < EMBER_CHANCE, charm: false };
  if (chest) chest.charm = !chest.mimic && !chest.ember && cave.giftRng(cx, cy)() < CHARM_CHANCE;

  const traps: TrapSpec[] = [];
  const clear = (x: number, y: number) => [...traps, ...(chest ? [chest] : [])].every((t) => Math.hypot(t.x - x, t.y - y) >= TRAPS.gap);
  const depth = depthAt((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK);
  const count = Math.min(TRAPS.most, TRAPS.least + Math.floor(depth));
  for (let i = 0; i < count; i++) {
    const kind = KINDS[Math.floor(rng() * KINDS.length)];
    let wall = 0;
    const found = take((col, row) => {
      const { x, y } = at(col, row);
      if (!clear(x, y)) return false;
      if (kind === 'teeth') return !rock(col, row + 1) && !rock(col, row - 1);
      if (kind === 'watcher') return rock(col, row - 1) && [1, 2, 3].every((d) => !rock(col, row + d));
      wall = row;
      while (wall > 1 && !rock(col, wall - 1)) wall--;
      // The mouth needs real rock behind it, not the wall of a house.
      return cells[wall - 1]?.[col] === true && row - wall >= DART_RANGE[0] && row - wall <= DART_RANGE[1] && !rock(col, row + 1);
    });
    if (found) traps.push({ kind, ...at(found.col, found.row), ...(kind === 'dart' ? { wall: cy * CHUNK + wall } : {}) });
  }
  return { chest, traps };
}
