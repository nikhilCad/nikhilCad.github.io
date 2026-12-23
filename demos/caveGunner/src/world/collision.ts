import { WALL_HEIGHT } from '../config';
import { cornerMask, rockAmount } from './autotile';

export type IsRock = (cellX: number, cellY: number) => boolean;

const RIM = Array.from({ length: 16 }, (_, i) => ({
  x: Math.cos((i / 16) * Math.PI * 2),
  y: Math.sin((i / 16) * Math.PI * 2),
}));
const PUSH = 1;
const MAX_PUSHES = 40;

export function rockAt(isRock: IsRock, tile: number, x: number, y: number): boolean {
  const gx = x / tile - 0.5;
  const gy = y / tile - 0.5;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const mask = cornerMask(isRock(ix, iy), isRock(ix + 1, iy), isRock(ix, iy + 1), isRock(ix + 1, iy + 1));
  return rockAmount(mask, gx - ix, gy - iy) >= 0.5;
}

/**
 * Rock tops are drawn `WALL_HEIGHT` above the ground they stand on, so a rock hides the floor just north of it.
 * Bodies keep this distance from rock to the south, or their feet would stand on the painted top.
 */
export const SOUTH_REACH = WALL_HEIGHT + 16;

/** Moves a circle and slides it along the curved rock outline. Never ends inside rock. */
export function moveCircle(
  isRock: IsRock,
  tile: number,
  from: { x: number; y: number },
  delta: { x: number; y: number },
  radius: number,
  south = Math.max(radius, SOUTH_REACH),
): { x: number; y: number } {
  let x = from.x + delta.x;
  let y = from.y + delta.y;
  for (let i = 0; i < MAX_PUSHES; i++) {
    let hits = 0;
    let nx = 0;
    let ny = 0;
    for (const rim of RIM) {
      if (!rockAt(isRock, tile, x + rim.x * radius, y + rim.y * (rim.y > 0 ? south : radius))) continue;
      hits++;
      nx -= rim.x;
      ny -= rim.y;
    }
    if (hits === 0) return { x, y };
    const length = Math.hypot(nx, ny);
    if (length < 1e-6) break;
    x += (nx / length) * PUSH;
    y += (ny / length) * PUSH;
  }
  return { x: from.x, y: from.y };
}
