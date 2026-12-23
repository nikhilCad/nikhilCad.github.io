/** Shape of the ash tree. The art tool paints the limbs along these curves, and the game places the skills on them. */
import type { Vec } from './combat/Battle';

export const TREE = { w: 1760, h: 880, fork: { x: 880, y: 590 }, base: { x: 880, y: 820 } };

/** Bend and tip of each limb. All of them start at the fork. */
export const LIMBS: { bend: Vec; tip: Vec }[] = [
  { bend: { x: 500, y: 660 }, tip: { x: 100, y: 270 } },
  { bend: { x: 690, y: 380 }, tip: { x: 540, y: 60 } },
  { bend: { x: 1050, y: 390 }, tip: { x: 1215, y: 66 } },
  { bend: { x: 1255, y: 670 }, tip: { x: 1658, y: 282 } },
];

/** One root for each limb. A level is burned here, and the limb above it grows stronger. */
export const ROOTS: Vec[] = [{ x: 236, y: 788 }, { x: 498, y: 806 }, { x: 1262, y: 806 }, { x: 1524, y: 788 }];

/** Skills on each limb. */
export const STEPS = 6;
const NODES = [0.25, 0.4, 0.55, 0.7, 0.85, 1];
export const nodeShare = (step: number) => (step < 0 ? 0 : NODES[step]);

export function limbPoint(limb: number, t: number): Vec {
  const { fork } = TREE;
  const { bend, tip } = LIMBS[limb];
  const u = 1 - t;
  return { x: u * u * fork.x + 2 * u * t * bend.x + t * t * tip.x, y: u * u * fork.y + 2 * u * t * bend.y + t * t * tip.y };
}
