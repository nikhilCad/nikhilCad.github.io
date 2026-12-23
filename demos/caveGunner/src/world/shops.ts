import { GUNS, type Gun } from '../combat/armoury';
import type { Cave } from './cave';

/** Layout around the middle of a shop, in pixels. */
export const SHOP = {
  /** Common monsters do not follow the player inside this radius. */
  haven: 520,
  keeper: { x: 0, y: -100, radius: 92 },
  stalls: [{ x: -170, y: 95 }, { x: 0, y: 125 }, { x: 170, y: 95 }],
};

/** Three guns per shop. The first shop always sells the cheapest one. */
export function shopStock(cave: Cave, cx: number, cy: number): Gun[] {
  const rng = cave.shopRng(cx, cy);
  const pool = [...GUNS];
  if (!cave.isFirstShop(cx, cy)) {
    pool.splice(Math.floor(rng() * pool.length), 1);
    return pool;
  }
  const [cheapest, ...rest] = pool;
  rest.splice(Math.floor(rng() * rest.length), 1);
  return [cheapest, ...rest];
}
