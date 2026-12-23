import { describe, expect, it } from 'vitest';
import { BESTIARY } from '../combat/bestiary';
import { dominant } from './biome';
import { Cave, CHUNK } from './cave';
import { placeMonsters } from './spawns';

const SEEDS = ['demo', 'rocks', 'a', 'b', 'c'];
const place = (cave: Cave, cx: number, cy: number) => {
  const cells = cave.cells(cx, cy);
  return { cells, spawns: placeMonsters(cave, cx, cy, cells, (x, y) => dominant(cave.biome(x, y))) };
};

describe('placeMonsters', () => {
  it('is the same for the same seed', () => {
    expect(place(new Cave('demo'), 2, 1).spawns).toEqual(place(new Cave('demo'), 2, 1).spawns);
  });

  it('spawns on open floor and away from campfires', () => {
    const cave = new Cave('demo');
    for (let cx = -3; cx <= 3; cx++) {
      const { cells, spawns } = place(cave, cx, 1);
      const fire = cave.campfire(cx, 1);
      for (const s of spawns) {
        expect(cells[Math.floor(s.y) - CHUNK][Math.floor(s.x) - cx * CHUNK]).toBe(false);
        if (fire) expect(Math.hypot(s.x - fire.x, s.y - fire.y)).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it.each(SEEDS)('puts a lone boss in lairs, near enough to find (seed %s)', (seed) => {
    const cave = new Cave(seed);
    let lairs = 0;
    for (let cy = -5; cy <= 5; cy++) {
      for (let cx = -5; cx <= 5; cx++) {
        if (!cave.lair(cx, cy)) continue;
        lairs++;
        expect(cave.campfire(cx, cy)).toBeNull();
        const { spawns } = place(cave, cx, cy);
        expect(spawns).toHaveLength(1);
        expect(BESTIARY[spawns[0].kind].boss).toBe(true);
      }
    }
    expect(lairs).toBeGreaterThan(3);
  });
});
