import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, TILE as CELL, WALL_HEIGHT } from '../config';
import { moveCircle, rockAt } from './collision';

const TILE = 32;
const RADIUS = 10;

describe('moveCircle', () => {
  it('stops at a straight wall and keeps sliding along it', () => {
    const wall = (x: number) => x >= 5;
    let p = { x: 100, y: 100 };
    for (let i = 0; i < 60; i++) p = moveCircle(wall, TILE, p, { x: 3, y: 3 }, RADIUS, RADIUS);
    expect(p.x).toBeGreaterThan(5 * TILE - RADIUS - 2);
    expect(p.x).toBeLessThanOrEqual(5 * TILE - RADIUS);
    expect(p.y).toBeGreaterThan(200);
  });

  it('slides along a diagonal rock face instead of catching on cell corners', () => {
    const slope = (x: number, y: number) => x + y >= 12;
    let p = { x: 100, y: 100 };
    for (let i = 0; i < 100; i++) p = moveCircle(slope, TILE, p, { x: 3, y: 0 }, RADIUS, RADIUS);
    expect(p.x).toBeGreaterThan(280);
    expect(p.y).toBeLessThan(80);
  });

  it('does not pass between two rocks that touch diagonally', () => {
    const pinch = (x: number, y: number) => (x < 5) !== (y < 5);
    let p = { x: 140, y: 140 };
    for (let i = 0; i < 100; i++) p = moveCircle(pinch, TILE, p, { x: 3, y: 3 }, RADIUS, RADIUS);
    expect(p.x).toBeLessThan(160);
    expect(rockAt(pinch, TILE, p.x, p.y)).toBe(false);
  });

  it('keeps feet off the raised top of a rock to the south', () => {
    const rock = (x: number, y: number) => x >= 4 && x <= 6 && y >= 5 && y <= 7;
    for (let x = 3.6; x < 7.4; x += 0.1) {
      let p = { x: x * CELL, y: 2 * CELL };
      for (let i = 0; i < 80; i++) p = moveCircle(rock, CELL, p, { x: 0, y: 8 }, PLAYER_RADIUS);
      expect(rockAt(rock, CELL, p.x, p.y + WALL_HEIGHT), `x ${x}`).toBe(false);
    }
  });
});
