/**
 * Corner autotile on a grid shifted by half a cell: each drawn tile sits between
 * four cells, so 16 corner masks cover every rock shape.
 */
export const VARIANT_SPAN = 4;
export const VARIANTS = VARIANT_SPAN * VARIANT_SPAN;
export const MASKS = 16;

export function cornerMask(tl: boolean, tr: boolean, bl: boolean, br: boolean): number {
  return Number(tl) | (Number(tr) << 1) | (Number(bl) << 2) | (Number(br) << 3);
}

/** Variants follow world position, so rock detail continues across tile edges. */
export function tileIndex(mask: number, x: number, y: number): number {
  const wrap = (v: number) => ((v % VARIANT_SPAN) + VARIANT_SPAN) % VARIANT_SPAN;
  return mask * VARIANTS + wrap(y) * VARIANT_SPAN + wrap(x);
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Rock amount 0..1 inside a tile, u and v in 0..1. The outline is at 0.5. Easing turns single cells into circles instead of diamonds. */
export function rockAmount(mask: number, tileU: number, tileV: number): number {
  const u = ease(tileU);
  const v = ease(tileV);
  const top = (mask & 1) * (1 - u) + ((mask >> 1) & 1) * u;
  const bottom = ((mask >> 2) & 1) * (1 - u) + ((mask >> 3) & 1) * u;
  return top * (1 - v) + bottom * v;
}
