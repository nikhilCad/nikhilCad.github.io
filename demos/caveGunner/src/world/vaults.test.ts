import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, TILE } from '../config';
import { Cave, CHUNK } from './cave';
import { moveCircle } from './collision';
import { carving, findVault } from './vaults';

const REACH = 5;
const all = (seed: string) => {
  const cave = new Cave(seed);
  const found = [];
  for (let cy = -REACH; cy <= REACH; cy++) for (let cx = -REACH; cx <= REACH; cx++) {
    const cells = cave.cells(cx, cy);
    const vault = findVault(cave, cx, cy, cells);
    if (vault) found.push({ cave, cx, cy, cells, vault });
  }
  return found;
};

describe.each(['demo', 'a', 'rocks'])('shut rooms of seed %s', (seed) => {
  const vaults = all(seed);

  it('are common enough to look for, and of every kind', () => {
    expect(vaults.length).toBeGreaterThan(8);
    expect(vaults.length).toBeLessThan(60);
    expect(new Set(vaults.map(({ vault }) => vault.kind)).size).toBe(3);
  });

  it('are solid until opened, and stay inside their own chunk', () => {
    for (const { cells, cx, cy, vault } of vaults) {
      for (const key of vault.opens) {
        const [x, y] = key.split(',').map(Number);
        const [col, row] = [x - cx * CHUNK, y - cy * CHUNK];
        expect(cells[row][col]).toBe(true);
        expect(Math.min(col, row)).toBeGreaterThan(0);
        expect(Math.max(col, row)).toBeLessThan(CHUNK - 1);
      }
    }
  });

  it('let the wanderer walk from the crack to the middle of the room once opened', () => {
    for (const { cells, cx, cy, vault } of vaults) {
      const isRock = (x: number, y: number) => !vault.opens.has(`${x},${y}`) && (cells[y - cy * CHUNK]?.[x - cx * CHUNK] ?? true);
      let at = { x: vault.door.x * TILE, y: (vault.door.y + 0.4) * TILE };
      for (let i = 0; i < 80; i++) at = moveCircle(isRock, TILE, at, { x: 0, y: -10 }, PLAYER_RADIUS);
      expect(at.y / TILE, `${cx},${cy}`).toBeLessThan(vault.room.y);
    }
  });

  it('always say the same', () => {
    for (const { cave, cx, cy } of vaults) expect(carving(cave, cx, cy)).toBe(carving(new Cave(seed), cx, cy));
  });
});
