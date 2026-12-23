import type { SheetName } from '../art';
import { CHUNK, type Cave } from './cave';
import { covered, thicket } from './ground';
import { placeSecrets } from './secrets';
import { findVault } from './vaults';

export interface Prop {
  sheet: SheetName | 'shaft';
  variant: number;
  /** Position in cells. Standing props touch the ground here; vines hang from here. */
  x: number;
  y: number;
  scale: number;
  flip: boolean;
}

const HERO_PROP: SheetName[] = ['mushroom', 'crystal', 'flower', 'frost', 'reed', 'sign'];
/** Tufts on open ground where the cover of a region lies: chance per cell, and size. */
const MEADOW = [{ chance: 0.55, scale: 0.72 }, { chance: 0, scale: 1 }, { chance: 0, scale: 1 }, { chance: 0.07, scale: 0.5 }, { chance: 0.12, scale: 0.6 }, { chance: 0, scale: 1 }];
/** Ground that burns, only in Ember Reach and only against a wall, so there is always a way past. */
const BLAZE_CHANCE = 0.13;
/** Small drawings on the ground, so that open floor is quiet but not empty. */
const LITTER_CHANCE = 0.07;
const VARIANTS: Partial<Record<Prop['sheet'], number>> = {
  mushroom: 3, flower: 2, crystal: 4, fern: 4, grass: 5, stone: 4, vine: 4, pillar: 3, canopy: 2, frost: 4, reed: 4, sign: 4,
};

export function placeProps(cave: Cave, cx: number, cy: number, cells: boolean[][], biomeOf: (x: number, y: number) => number): Prop[] {
  const rng = cave.propRng(cx, cy);
  const lair = cave.lair(cx, cy);
  const shop = cave.shop(cx, cy);
  const centre = cave.campfire(cx, cy) ?? lair ?? shop;
  const town = cave.town(cx, cy);
  const landmark = cave.landmark(cx, cy);
  const built = town ?? landmark;
  const clearing = shop ? 3.4 : 1.8;
  const props: Prop[] = [];

  for (let row = 1; row < CHUNK; row++) {
    for (let col = 1; col < CHUNK; col++) {
      const x = cx * CHUNK + col;
      const y = cy * CHUNK + row;
      const add = (sheet: Prop['sheet'], px: number, py: number, scale = 1) =>
        props.push({ sheet, variant: Math.floor(rng() * (VARIANTS[sheet] ?? 1)), x: x + px, y: y + py, scale: scale * (0.85 + rng() * 0.3), flip: rng() < 0.5 });

      const up = cells[row - 1][col];
      const down = cells[row + 1][col];
      const left = cells[row][col - 1];
      const right = cells[row][col + 1];

      if (cells[row][col]) {
        if (!(up && down && left && right) && rng() < 0.05) add('canopy', 0.5, 0.5);
        continue;
      }
      if (centre && Math.hypot(x + 0.5 - centre.x, y + 0.5 - centre.y) < clearing) continue;
      if (built && Math.hypot(x + 0.5 - built.x, y + 0.5 - built.y) < (town ? 8.5 : 3)) continue;
      const region = biomeOf(x, y);

      const jitter = () => 0.3 + rng() * 0.4;
      if (up) {
        if (rng() < 0.3) add('vine', jitter(), -0.5, 0.62);
        const roll = rng();
        if (roll < 0.24) add(HERO_PROP[region], jitter(), 0.42);
        else if (roll < 0.46) add('fern', jitter(), 0.4);
        else if (roll < 0.5) add('pillar', 0.5, 0.45);
        else if (region === 2 && roll < 0.5 + BLAZE_CHANCE) add('blaze', jitter(), 0.5);
      }
      if (up || down || left || right) {
        const tufts = rng() < 0.6 ? 1 + Math.floor(rng() * 2) : 0;
        for (let i = 0; i < tufts; i++) add('grass', jitter(), 0.3 + rng() * 0.45, 0.8);
        if (rng() < 0.12) add('stone', jitter(), jitter());
      } else {
        if (thicket(cave, region, x, y)) for (let i = 0; i < 3; i++) add(region === 0 ? 'grass' : 'reed', (i + rng()) / 3, 0.25 + rng() * 0.6, region === 0 ? 1.3 : 0.85);
        const { chance, scale } = MEADOW[region];
        if (chance && covered(cave, region, x, y)) for (let i = 0; i < 2; i++) if (rng() < chance) add('grass', rng(), rng(), scale);
        if (region === 4 && rng() < 0.05) add('reed', jitter(), jitter(), 0.8);
        if (rng() < 0.05) add('grass', jitter(), jitter(), 0.6);
        if (rng() < 0.035) add('stone', jitter(), jitter(), 0.7);
        if (rng() < 0.012) add('shaft', 0.5, 0.5);
      }
    }
  }
  // Drawn last, so that the other plants stay where they were.
  for (let row = 1; row < CHUNK; row++) {
    for (let col = 1; col < CHUNK; col++) {
      if (cells[row][col] || rng() > LITTER_CHANCE) continue;
      const x = cx * CHUNK + col;
      const y = cy * CHUNK + row;
      props.push({ sheet: 'litter', variant: biomeOf(x, y) * 4 + Math.floor(rng() * 4), x: x + 0.5, y: y + 0.6, scale: 0.7 + rng() * 0.5, flip: rng() < 0.5 });
    }
  }
  // A plant in front of a trap would hide its warning.
  const { chest, traps } = placeSecrets(cave, cx, cy, cells);
  const door = findVault(cave, cx, cy, cells)?.door;
  const bare = [...(door ? [door, { x: door.x, y: door.y - 1 }] : []), ...(chest ? [chest] : []), ...traps, ...traps.flatMap(({ x, wall }) => (wall === undefined ? [] : [{ x, y: wall }]))];
  return props.filter(({ sheet, x, y }) => bare.every((s) => Math.hypot(s.x - x, s.y - y) > (sheet === 'canopy' ? 3 : sheet === 'blaze' ? 2 : 1.15)));
}
