import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, TILE } from '../config';
import { Cave, CHUNK } from './cave';
import { moveCircle } from './collision';
import { dominant } from './biome';
import { SHOP, shopStock } from './shops';
import { placeMonsters } from './spawns';

const SEEDS = ['demo', 'rocks', 'a', 'b', 'c'];
const shopsOf = (cave: Cave, reach: number) => {
  const found: [number, number][] = [];
  for (let cy = -reach; cy <= reach; cy++) for (let cx = -reach; cx <= reach; cx++) if (cave.shop(cx, cy)) found.push([cx, cy]);
  return found;
};

describe('shops', () => {
  it.each(SEEDS)('has a shop next to the start that sells the cheapest gun (seed %s)', (seed) => {
    const cave = new Cave(seed);
    const near = shopsOf(cave, 1);
    expect(near.length).toBeGreaterThanOrEqual(1);
    expect(near.some(([cx, cy]) => shopStock(cave, cx, cy).some((gun) => gun.id === 'flintlock'))).toBe(true);
  });

  it.each(SEEDS)('leaves the keeper and every stall reachable, with no campfire, boss or monster (seed %s)', (seed) => {
    const cave = new Cave(seed);
    for (const [cx, cy] of shopsOf(cave, 4)) {
      const at = cave.shop(cx, cy)!;
      const cells = cave.cells(cx, cy);
      const isRock = (x: number, y: number) => cells[y - cy * CHUNK]?.[x - cx * CHUNK] ?? true;
      for (const spot of [SHOP.keeper, ...SHOP.stalls]) {
        const p = { x: at.x * TILE + spot.x, y: at.y * TILE + spot.y };
        expect(moveCircle(isRock, TILE, p, { x: 0, y: 0 }, PLAYER_RADIUS), `${cx},${cy}`).toEqual(p);
        expect(isRock(Math.floor(p.x / TILE), Math.floor(p.y / TILE))).toBe(false);
      }
      expect(cave.campfire(cx, cy)).toBeNull();
      expect(cave.lair(cx, cy)).toBeNull();
      for (const m of placeMonsters(cave, cx, cy, cells, (x, y) => dominant(cave.biome(x, y)))) {
        expect(Math.hypot(m.x - at.x, m.y - at.y)).toBeGreaterThanOrEqual(8);
      }
      expect(new Set(shopStock(cave, cx, cy).map((g) => g.id)).size).toBe(3);
    }
  });
});
