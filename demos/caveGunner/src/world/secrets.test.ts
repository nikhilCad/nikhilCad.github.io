import { describe, expect, it } from 'vitest';
import { Cave, CHUNK } from './cave';
import { placeSecrets } from './secrets';

const REACH = 4;
const survey = (seed: string) => {
  const cave = new Cave(seed);
  const found = [];
  for (let cy = -REACH; cy <= REACH; cy++) for (let cx = -REACH; cx <= REACH; cx++) {
    const cells = cave.cells(cx, cy);
    found.push({ cx, cy, cells, calm: cave.campfire(cx, cy) ?? cave.shop(cx, cy), lair: cave.lair(cx, cy), ...placeSecrets(cave, cx, cy, cells) });
  }
  return found;
};

describe('placeSecrets', () => {
  it('is the same for the same seed', () => {
    const cave = new Cave('demo');
    expect(placeSecrets(cave, 2, 1, cave.cells(2, 1))).toEqual(placeSecrets(new Cave('demo'), 2, 1, cave.cells(2, 1)));
  });

  it.each(['demo', 'a', 'b'])('has chests, mimics and every trap, on floor and away from fires, shops and lairs (seed %s)', (seed) => {
    const chunks = survey(seed);
    for (const { cx, cy, cells, calm, lair, chest, traps } of chunks) {
      const things = [...traps, ...(chest ? [chest] : [])];
      if (lair) expect(things).toEqual([]);
      for (const { x, y } of things) {
        expect(cells[Math.floor(y) - cy * CHUNK][Math.floor(x) - cx * CHUNK]).toBe(false);
        if (calm) expect(Math.hypot(x - calm.x, y - calm.y)).toBeGreaterThan(7.5);
      }
      for (const { x, y, wall } of traps.filter((t) => t.kind === 'dart')) {
        const col = Math.floor(x) - cx * CHUNK;
        expect(cells[wall! - cy * CHUNK - 1][col]).toBe(true);
        for (let row = wall!; row < y; row++) expect(cells[row - cy * CHUNK][col]).toBe(false);
      }
    }
    const chests = chunks.flatMap(({ chest }) => (chest ? [chest] : []));
    expect(chests.filter((c) => c.mimic).length).toBeGreaterThan(3);
    expect(chests.filter((c) => !c.mimic).length).toBeGreaterThan(5);
    expect(new Set(chunks.flatMap(({ traps }) => traps.map((t) => t.kind))).size).toBe(3);
  });
});
