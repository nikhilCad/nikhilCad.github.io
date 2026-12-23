import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, TILE } from '../config';
import { moveCircle } from './collision';
import { CHUNK, Cave, type Point } from './cave';

const SEEDS = ['demo', 'a', 'b', 'rocks', '12345'];
const REACH = 3;

function region(cave: Cave) {
  const side = (REACH * 2 + 1) * CHUNK;
  const rock = new Uint8Array(side * side).fill(1);
  for (let cy = -REACH; cy <= REACH; cy++) {
    for (let cx = -REACH; cx <= REACH; cx++) {
      const solids = cave.solids(cx, cy);
      const cells = cave.cells(cx, cy);
      for (let row = 0; row < CHUNK; row++) for (let col = 0; col < CHUNK; col++) {
        const built = solids.has(`${cx * CHUNK + col},${cy * CHUNK + row}`);
        rock[((cy + REACH) * CHUNK + row) * side + (cx + REACH) * CHUNK + col] = Number(cells[row][col] || built);
      }
    }
  }
  return (x: number, y: number) => {
    const [col, row] = [x + REACH * CHUNK, y + REACH * CHUNK];
    return col < 0 || row < 0 || col >= side || row >= side || rock[row * side + col] === 1;
  };
}

/** A landmark can stand on the junction itself, so a few cells away is close enough. */
const near = ({ x, y }: Point, reached: Set<string>) =>
  [0, 1, 2, 3].some((d) => [[0, d], [0, -d], [d, 0], [-d, 0]].some(([dx, dy]) => reached.has(`${Math.floor(x) + dx},${Math.floor(y) + dy}`)));

describe('Cave', () => {
  it('returns the same chunk for the same seed, regardless of generation order', () => {
    const cave = new Cave('demo');
    cave.cells(5, 5);
    expect(cave.cells(-2, 3)).toEqual(new Cave('demo').cells(-2, 3));
  });

  it('returns different caves for different seeds', () => {
    expect(new Cave('a').cells(1, 1)).not.toEqual(new Cave('b').cells(1, 1));
  });

  it('gives the same answer for one cell as for a whole chunk', () => {
    const cave = new Cave('demo');
    const cells = cave.cells(-1, 2);
    for (let i = 0; i < CHUNK; i++) expect(cave.rockAt(-CHUNK + i, 2 * CHUNK + ((i * 7) % CHUNK))).toBe(cells[(i * 7) % CHUNK][i]);
  });

  it('matches neighbouring chunks on the shared row and column', () => {
    const cave = new Cave('demo');
    for (let c = -4; c <= 4; c++) {
      const cells = cave.cells(c, c);
      const right = cave.cells(c + 1, c);
      const below = cave.cells(c, c + 1);
      for (let i = 0; i < CHUNK; i++) {
        expect(cells[i][CHUNK]).toBe(right[i][0]);
        expect(cells[CHUNK][i]).toBe(below[0][i]);
      }
    }
  });

  it.each(SEEDS)('connects every chunk to the start without diagonal gaps (seed %s)', (seed) => {
    const cave = new Cave(seed);
    const isRock = region(cave);
    const start = [CHUNK / 2, CHUNK / 2];
    const seen = new Set([start.join()]);
    const queue = [start];
    for (const [x, y] of queue) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (isRock(nx, ny) || seen.has(`${nx},${ny}`)) continue;
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
    for (let cy = -REACH; cy <= REACH; cy++) {
      for (let cx = -REACH; cx <= REACH; cx++) {
        expect(near(cave.node(cx, cy), seen), `chunk ${cx},${cy}`).toBe(true);
      }
    }
  });

  it.each(SEEDS)('leaves room for the wanderer to walk to every chunk (seed %s)', (seed) => {
    const cave = new Cave(seed);
    const isRock = region(cave);
    const step = TILE / 3;
    const fits = (gx: number, gy: number) => {
      const p = { x: gx * step, y: gy * step };
      const moved = moveCircle(isRock, TILE, p, { x: 0, y: 0 }, PLAYER_RADIUS);
      return moved.x === p.x && moved.y === p.y;
    };
    const start = [(CHUNK / 2) * 3, (CHUNK / 2) * 3];
    const seen = new Set([start.join()]);
    const queue = [start];
    for (const [x, y] of queue) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (Math.max(Math.abs(nx), Math.abs(ny)) < (REACH + 1) * CHUNK * 3 && fits(nx, ny)) queue.push([nx, ny]);
      }
    }
    const reached = new Set(queue.map(([x, y]) => `${Math.floor(x / 3)},${Math.floor(y / 3)}`));
    for (let cy = -2; cy <= 2; cy++) {
      for (let cx = -2; cx <= 2; cx++) {
        expect(near(cave.node(cx, cy), reached), `chunk ${cx},${cy}`).toBe(true);
      }
    }
  });
});
