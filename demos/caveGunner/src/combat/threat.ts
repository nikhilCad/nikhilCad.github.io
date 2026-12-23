import { CHUNK } from '../world/cave';

export interface Power { hp: number; damage: number; breath: number }

/** Distance from the first campfire, in chunks. Everything gets worse with it, without end. */
export const depthAt = (cellX: number, cellY: number) => Math.max(0, Math.hypot(cellX - CHUNK / 2, cellY - CHUNK / 2) / CHUNK - 0.4);

/** Health grows faster than damage, so depth asks for levels before it asks for perfection. */
export function powerAt(depth: number): Power {
  return { hp: (1 + 0.5 * depth) ** 1.15, damage: 1 + 0.26 * depth, breath: (1 + 0.55 * depth) ** 1.35 };
}

/** Level at which a wanderer has kept up with the dark. It is shown, never enforced. */
export function dreadAt(depth: number): number {
  const { hp, damage } = powerAt(depth);
  return 1 + Math.round((Math.sqrt(hp * damage) - 1) / 0.045);
}

/** A crowned monster is rare, larger, and worth the trouble. */
export const crown = ({ hp, damage, breath }: Power): Power => ({ hp: hp * 2.4, damage: damage * 1.35, breath: breath * 4 });

export const PLAIN: Power = { hp: 1, damage: 1, breath: 1 };
