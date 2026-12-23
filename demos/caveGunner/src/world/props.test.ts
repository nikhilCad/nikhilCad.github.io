import { expect, it } from 'vitest';
import { CAMPFIRE_SEAT, PLAYER_RADIUS, TILE } from '../config';
import { Cave, CHUNK } from './cave';
import { moveCircle } from './collision';
import { dominant } from './biome';
import { placeProps } from './props';

const place = (seed: string, cx: number, cy: number) => {
  const cave = new Cave(seed);
  const cells = cave.cells(cx, cy);
  return { cells, props: placeProps(cave, cx, cy, cells, (x, y) => dominant(cave.biome(x, y))) };
};

it('places the same props for the same seed', () => {
  expect(place('demo', 1, -1).props).toEqual(place('demo', 1, -1).props);
});

it('keeps standing props on open floor', () => {
  for (let c = -3; c <= 3; c++) {
    const { cells, props } = place('demo', c, 1);
    expect(props.length).toBeGreaterThan(0);
    for (const p of props.filter(({ sheet }) => sheet !== 'canopy' && sheet !== 'vine')) {
      expect(cells[Math.floor(p.y) - CHUNK][Math.floor(p.x) - c * CHUNK], `${p.sheet} at ${p.x},${p.y}`).toBe(false);
    }
  }
});

it('leaves room for the player to sit at every campfire, and at those that bosses leave', () => {
  const cave = new Cave('demo');
  let found = 0;
  for (let cy = -4; cy <= 4; cy++) {
    for (let cx = -4; cx <= 4; cx++) {
      const fire = cave.campfire(cx, cy) ?? cave.lair(cx, cy);
      if (!fire) continue;
      expect(cave.node(cx, cy)).toMatchObject({ x: fire.x, y: fire.y });
      found++;
      const chunks = new Map<string, boolean[][]>();
      const isRock = (x: number, y: number) => {
        const [ox, oy] = [Math.floor(x / CHUNK), Math.floor(y / CHUNK)];
        const key = `${ox},${oy}`;
        if (!chunks.has(key)) chunks.set(key, cave.cells(ox, oy));
        return chunks.get(key)![y - oy * CHUNK][x - ox * CHUNK];
      };
      const seat = { x: fire.x * TILE + CAMPFIRE_SEAT.x, y: fire.y * TILE + CAMPFIRE_SEAT.y };
      expect(moveCircle(isRock, TILE, seat, { x: 0, y: 0 }, PLAYER_RADIUS), `campfire ${cx},${cy}`).toEqual(seat);
      expect(isRock(Math.floor(seat.x / TILE), Math.floor(seat.y / TILE))).toBe(false);
    }
  }
  expect(found).toBeGreaterThan(10);
});
