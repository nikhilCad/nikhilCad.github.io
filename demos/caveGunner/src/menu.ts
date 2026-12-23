import type { Vec } from './combat/Battle';

export const FONT = 'Georgia, "Times New Roman", serif';
/** A page that covers the game. The scene stands still while one is open. */
export interface Menu {
  open: boolean;
  show(): void;
  confirm(): void;
  close(): void;
  update(time: number): void;
}

export const WAYS: Record<string, Vec> = {
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 }, KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 }, KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
};

/** The closest node that lies in the pressed direction. */
export function closest<T extends Vec>(from: Vec, nodes: readonly T[], way: Vec): T | null {
  let best: T | null = null;
  let least = Infinity;
  for (const node of nodes) {
    const dx = node.x - from.x;
    const dy = node.y - from.y;
    const along = dx * way.x + dy * way.y;
    const aside = Math.abs(dx * way.y - dy * way.x);
    const effort = along + aside * 2;
    if (along <= 12 || aside > along * 2.5 || effort >= least) continue;
    least = effort;
    best = node;
  }
  return best;
}
