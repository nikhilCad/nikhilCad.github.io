/** Bends and stretches a whole drawing. This gives the line of action, squash and stretch, and smears. */
export interface Warp {
  /** Pixels the top leans forward. It grows with height, so the body curves. */
  bend: number;
  /** Vertical scale. The width changes the other way, so the volume stays the same. */
  stretch: number;
  /** Direction and length of the brush drag behind a fast move, in pixels. */
  smear: [x: number, y: number];
}
/** Height is the distance above the pivot at which `bend` applies in full. */
export interface Pivot { x: number; y: number; height: number }

export const RIGID: Warp = { bend: 0, stretch: 1, smear: [0, 0] };

const curve = (bend: number, h: number) => bend * h * Math.abs(h);

export function warpPoint(w: Warp, pivot: Pivot, x: number, y: number): { x: number; y: number } {
  const h = (pivot.y - y) / pivot.height;
  return { x: pivot.x + (x - pivot.x) / w.stretch + curve(w.bend, h), y: pivot.y - (pivot.y - y) * w.stretch };
}

export function unwarpPoint(w: Warp, pivot: Pivot, x: number, y: number): { x: number; y: number } {
  const from = pivot.y - (pivot.y - y) / w.stretch;
  const h = (pivot.y - from) / pivot.height;
  return { x: pivot.x + (x - pivot.x - curve(w.bend, h)) * w.stretch, y: from };
}
