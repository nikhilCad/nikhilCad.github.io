import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { valueNoise } from '../../src/world/rng.ts';
import { unwarpPoint, type Pivot, type Warp } from '../../src/warp.ts';
import { SUPERSAMPLE, type Ctx } from './draw.ts';

const SEARCH = 3;

/** Paints a subject in its own coordinates, then bends it into a larger frame. */
export function warped(target: Ctx, size: { w: number; h: number; padX: number; padY: number }, warp: Warp, pivot: Pivot, paint: (ctx: Ctx) => void): void {
  const canvas = createCanvas(size.w * SUPERSAMPLE, size.h * SUPERSAMPLE);
  const ctx = canvas.getContext('2d');
  ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paint(ctx);
  warnIfCut(canvas);
  target.putImageData(bend(canvas, target, size, warp, pivot), 0, 0);
}

/** A subject that leaves its own drawing area ends in a straight edge. */
function warnIfCut(canvas: Canvas): void {
  const { width: w, height: h } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, w, h);
  const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 200;
  const sides = { top: [w, (i: number) => solid(i, 0)], left: [h, (i: number) => solid(0, i)], right: [h, (i: number) => solid(w - 1, i)] } as const;
  for (const [side, [length, hit]] of Object.entries(sides)) {
    const cut = Array.from({ length }, (_, i) => hit(i)).filter(Boolean).length;
    if (cut > 8) console.warn(`CUT at the ${side}, ${Math.round(cut / SUPERSAMPLE)} px`);
  }
}

function bend(canvas: Canvas, target: Ctx, { padX, padY }: { padX: number; padY: number }, warp: Warp, pivot: Pivot) {
  const { width: sw, height: sh } = canvas;
  const src = canvas.getContext('2d').getImageData(0, 0, sw, sh).data;
  const { width: w, height: h } = target.canvas;
  const image = target.createImageData(w, h);
  const [mx, my] = warp.smear;
  const length = Math.hypot(mx, my) * SUPERSAMPLE;
  const ux = length ? (mx * SUPERSAMPLE) / length : 0;
  const uy = length ? (my * SUPERSAMPLE) / length : 0;
  const texel = new Float64Array(4);

  /** Bilinear, with colour weighted by alpha so edges do not darken. */
  const sample = (px: number, py: number): number => {
    const at = unwarpPoint(warp, pivot, px / SUPERSAMPLE - padX, py / SUPERSAMPLE - padY);
    const x = at.x * SUPERSAMPLE;
    const y = at.y * SUPERSAMPLE;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    texel.fill(0);
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const sx = x0 + i;
        const sy = y0 + j;
        if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
        const k = (sy * sw + sx) * 4;
        const a = (src[k + 3] / 255) * Math.abs(1 - i - (x - x0)) * Math.abs(1 - j - (y - y0));
        for (let c = 0; c < 3; c++) texel[c] += src[k + c] * a;
        texel[3] += a;
      }
    }
    return texel[3];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      let alpha = sample(x, y);
      let fade = 1;
      if (length > 0 && alpha < 0.6) {
        // Each bristle drags the paint a different distance.
        const across = x * -uy + y * ux;
        const bristle = valueNoise(311, across / 13, 0.5) * 0.7 + valueNoise(312, across / 4, 0.5) * 0.45;
        const reach = length * bristle;
        for (let d = SEARCH; d < reach; d += SEARCH) {
          const behind = sample(x + ux * d, y + uy * d);
          if (behind < 0.8) continue;
          alpha = behind;
          fade = (1 - d / reach) ** 0.55 * 0.85;
          break;
        }
        if (fade === 1) alpha = sample(x, y);
      }
      if (alpha <= 0) continue;
      for (let c = 0; c < 3; c++) image.data[k + c] = texel[c] / alpha;
      image.data[k + 3] = alpha * fade * 255;
    }
  }
  return image;
}
