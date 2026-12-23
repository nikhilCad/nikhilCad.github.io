import { describe, expect, it } from 'vitest';
import { dominant } from './biome';
import { Cave, CHUNK, footprint, type Town } from './cave';
import { covered, inPuddle, placePuddles } from './ground';
import { LANDMARKS, rumour } from './places';
import { placeProps } from './props';
import { placeSecrets } from './secrets';
import { placeMonsters } from './spawns';

const SEEDS = ['demo', 'a', 'b', 'rocks'];
const REACH = 5;
const survey = (cave: Cave) => {
  const chunks = [];
  for (let cy = -REACH; cy <= REACH; cy++) for (let cx = -REACH; cx <= REACH; cx++) {
    const cells = cave.cells(cx, cy);
    chunks.push({ cx, cy, cells, town: cave.town(cx, cy), landmark: cave.landmark(cx, cy), solids: cave.solids(cx, cy) });
  }
  return chunks;
};
const region = (cave: Cave) => (x: number, y: number) => dominant(cave.biome(x, y));

describe.each(SEEDS)('places of seed %s', (seed) => {
  const cave = new Cave(seed);
  const chunks = survey(cave);
  const towns = chunks.filter((c): c is typeof c & { town: Town } => c.town !== null);

  it('has a town two chunks from the start, and every town has houses, a landmark and a fire', () => {
    expect(towns.some(({ cx, cy }) => Math.max(Math.abs(cx), Math.abs(cy)) === 2)).toBe(true);
    for (const { cx, cy, town } of towns) {
      expect(town.houses.length, town.name).toBeGreaterThan(1);
      expect(cave.campfire(cx, cy)).toEqual(cave.node(cx, cy));
      const feet = [town.landmark, ...town.houses].flatMap(footprint).map(({ x, y }) => `${x},${y}`);
      expect(new Set(feet).size).toBe(feet.length);
      expect(feet).not.toContain(`${Math.floor(town.x)},${Math.floor(town.y)}`);
    }
  });

  it('keeps every door open and every building on the floor of its own chunk', () => {
    for (const { cx, cy, cells, solids, town, landmark } of chunks) {
      for (const at of [...(town?.houses ?? []), ...(town ? [town.landmark] : landmark ? [landmark] : [])]) {
        for (const { x, y } of footprint(at)) expect(cells[y - cy * CHUNK][x - cx * CHUNK]).toBe(false);
        const step = [Math.floor(at.x), at.y];
        expect(cells[step[1] - cy * CHUNK][step[0] - cx * CHUNK] || solids.has(step.join())).toBe(false);
      }
    }
  });

  it('puts nothing inside a building, and no common monster in a town', () => {
    for (const { cx, cy, cells, solids, town } of chunks) {
      const secrets = placeSecrets(cave, cx, cy, cells);
      const monsters = placeMonsters(cave, cx, cy, cells, region(cave));
      const things = [...monsters, ...secrets.traps, ...(secrets.chest ? [secrets.chest] : [])];
      for (const { x, y } of things) expect(solids.has(`${Math.floor(x)},${Math.floor(y)}`)).toBe(false);
      if (town) for (const { x, y } of things) expect(Math.hypot(x - town.x, y - town.y)).toBeGreaterThan(11);
    }
  });

  it('puts puddles on open floor, away from fires', () => {
    let count = 0;
    for (const { cx, cy, cells, solids } of chunks) {
      const puddles = placePuddles(cave, cx, cy, cells, region(cave));
      expect(placePuddles(cave, cx, cy, cells, region(cave))).toEqual(puddles);
      count += puddles.length;
      const fire = cave.campfire(cx, cy);
      for (const p of puddles) {
        expect(inPuddle(p, p.x, p.y)).toBe(true);
        expect(cells[Math.floor(p.y) - cy * CHUNK][Math.floor(p.x) - cx * CHUNK] || solids.has(`${Math.floor(p.x)},${Math.floor(p.y)}`)).toBe(false);
        if (fire) expect(inPuddle(p, fire.x, fire.y)).toBe(false);
      }
    }
    expect(count).toBeGreaterThan(40);
  });

  it('puts fires on the ground only in the open, never in a town', () => {
    for (const { cx, cy, cells, town } of chunks) {
      for (const prop of placeProps(cave, cx, cy, cells, region(cave)).filter((p) => p.sheet === 'blaze')) {
        expect(cells[Math.floor(prop.y) - cy * CHUNK][Math.floor(prop.x) - cx * CHUNK]).toBe(false);
        if (town) expect(Math.hypot(prop.x - town.x, prop.y - town.y)).toBeGreaterThan(8);
      }
    }
  });

  it('answers at every door', () => {
    for (const { cx, cy, town } of towns) town.houses.forEach((_, i) => expect(rumour(cave, cx, cy, i, new Set()).line.length).toBeGreaterThan(8));
  });
});

describe('regions', () => {
  it('has all six within reach of one cave, each with its own ground', () => {
    const cave = new Cave('demo');
    const seen = new Map<number, number>();
    for (let y = -900; y < 900; y += 15) for (let x = -900; x < 900; x += 15) {
      const at = dominant(cave.biome(x, y));
      seen.set(at, (seen.get(at) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(LANDMARKS).toHaveLength(6);
    for (let r = 0; r < 6; r++) {
      let share = 0;
      for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) share += Number(covered(cave, r, x, y)) / 3600;
      expect(share, `region ${r}`).toBeGreaterThan(0.2);
      expect(share, `region ${r}`).toBeLessThan(0.95);
    }
  });
});
