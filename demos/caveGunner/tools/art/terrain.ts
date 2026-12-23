import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { TILE } from '../../src/config.ts';
import { MASKS, VARIANTS, VARIANT_SPAN, rockAmount } from '../../src/world/autotile.ts';
import { hash } from '../../src/world/rng.ts';
import { bristle, flat, pressure } from './brush.ts';
import { fbm, mix, smoothstep } from './draw.ts';

export type Rgba = [number, number, number, number];
type Pixel = (x: number, y: number) => Rgba;
export const SPAN = VARIANT_SPAN * TILE;

export function fromPixels(w: number, h: number, pixel: Pixel): Canvas {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) image.data.set(pixel(x, y).map((v) => Math.max(0, Math.min(255, v))), (y * w + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export interface Stone { /** 0 at the joint, growing toward the middle, in pixels. */ gap: number; tone: number; /** Position inside the stone, about -1..1. */ u: number; v: number }

/** Irregular stones that repeat after `span`. */
export function stones(seed: number, x: number, y: number, count: number, span: number): Stone {
  const size = span / count;
  const cx = Math.floor(x / size);
  const cy = Math.floor(y / size);
  const near = { d: Infinity, x: 0, y: 0, tone: 0 };
  let second = Infinity;
  for (let sy = cy - 1; sy <= cy + 1; sy++) {
    for (let sx = cx - 1; sx <= cx + 1; sx++) {
      const id = hash(seed, (sx + count) % count, (sy + count) % count);
      const dx = x - (sx + 0.12 + ((id & 255) / 255) * 0.76) * size;
      const dy = y - (sy + 0.12 + (((id >> 8) & 255) / 255) * 0.76) * size;
      const d = Math.hypot(dx, dy);
      if (d < near.d) {
        second = near.d;
        Object.assign(near, { d, x: dx, y: dy, tone: ((id >> 16) & 255) / 255 });
      } else if (d < second) second = d;
    }
  }
  return { gap: second - near.d, tone: near.tone, u: near.x / (size * 0.6), v: near.y / (size * 0.6) };
}

/** Precomputed stones of a repeating texture, with bent joints. */
export function masonry(seed: number, count: number, bent: number, span = SPAN): (x: number, y: number) => Stone {
  const wrap = (v: number) => ((v % span) + span) % span;
  const all: Stone[] = [];
  for (let y = 0; y < span; y++) {
    for (let x = 0; x < span; x++) {
      const dx = (fbm(seed + 7, x, y, span / 8, span, 2) - 0.5) * bent;
      const dy = (fbm(seed + 9, x, y, span / 8, span, 2) - 0.5) * bent;
      all.push(stones(seed, wrap(x + dx), wrap(y + dy), count, span));
    }
  }
  return (x, y) => all[wrap(y) * span + wrap(x)];
}

/** Brush marks that repeat with the texture. The brush field repeats after 512, so it is stretched to fit. */
export const stroke = (x: number, y: number, span = SPAN) => bristle((x / span) * 512, (y / span) * 512);
/** 1 on a drawn line that gets thick, thin and lost. `gap` is the distance to its middle. */
export const pen = (gap: number, width: number, hand: number) => 1 - smoothstep(width * hand * 0.6, width * hand + 0.9, gap);

/** Precomputes a tileable field once, so all 16 masks can share it. */
export function field(span: number, sample: (x: number, y: number) => number): (x: number, y: number) => number {
  const data = new Float32Array(span * span);
  for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) data[y * span + x] = sample(x, y);
  return (x, y) => data[(((y % span) + span) % span) * span + (((x % span) + span) % span)];
}

/**
 * Paints every mask and variant of an autotile sheet. `rough` breaks up the outline.
 * `loose` lets the outline wander far, but never across the border of a tile, where it would be cut.
 * `boulders` adds four rows for the corners of a rock that stands alone.
 */
export function tiles(rough: (x: number, y: number) => number, { loose = false, boulders = false } = {}) {
  return (shade: (amount: number, x: number, y: number, mask: number) => Rgba) =>
    fromPixels(VARIANTS * TILE, (MASKS + (boulders ? 4 : 0)) * TILE, (px, py) => {
      const variant = Math.floor(px / TILE);
      const row = Math.floor(py / TILE);
      const mask = row < MASKS ? row : 1 << (row - MASKS);
      const x = px % TILE;
      const y = py % TILE;
      const wx = (variant % VARIANT_SPAN) * TILE + x;
      const wy = Math.floor(variant / VARIANT_SPAN) * TILE + y;
      const amount = rockAmount(mask, (x + 0.5) / TILE, (y + 0.5) / TILE);
      const sway = loose ? Math.min(1, 5 * amount * (1 - amount)) : mask === 15 ? 0.4 : 1;
      return shade(amount + (mask ? rough(wx, wy) * sway : 0), wx, wy, row);
    });
}

/** How far the outline of the rock wanders. Each stone at the rim pushes it out or in as a whole. */
const rimStones = masonry(3, 7, 16);
export const rockRough = field(SPAN, (x, y) => (fbm(1, x, y, 96, SPAN, 2) - 0.5) * 0.2 + (rimStones(x, y).tone - 0.5) * 0.14 - (1 - smoothstep(0, 9, rimStones(x, y).gap)) * 0.05);

const TOP: Rgba = [104, 116, 142, 255];
const INK: Rgba = [9, 11, 20, 255];
export const over = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Light of one drawn stone: a lit plane, a body and a shadow plane, with brushed borders. */
export function plane({ u, v, tone }: Stone, brush: number): number {
  const lean = -u * 0.55 - v * 0.85 + (brush - 0.5) * 0.55;
  return (0.8 + tone * 0.18) * (lean > 0.42 ? 1.32 : lean > -0.34 ? 1 : 0.68);
}

/**
 * The rock is drawn, not textured. Single stones stand at the rim, where the player looks.
 * They get lost toward the middle, which is one calm dark shape.
 */
export function paintRock(): Record<'rock-top' | 'rock-face' | 'rock-shade', Canvas> {
  const hand = field(SPAN, (x, y) => fbm(13, x, y, 64, SPAN, 2));
  const wash = field(SPAN, (x, y) => fbm(15, x, y, 192, SPAN, 2));
  const sheet = tiles(rockRough);
  const cover = (amount: number, mask: number) => (mask === 0 ? 0 : mask === 15 ? 1 : smoothstep(0.492, 0.508, amount));

  return {
    'rock-top': sheet((amount, x, y, mask) => {
      const alpha = cover(amount, mask);
      if (alpha === 0) return [0, 0, 0, 0];
      const stone = rimStones(x, y);
      const brush = stroke(x, y);
      const depth = Math.max(0, amount - 0.5) * 2;
      const seen = 1 - smoothstep(0.45, 0.95, depth + (hand(x, y) - 0.5) * 0.6);
      const calm = 0.24 + flat(wash(x, y), 0.25, (brush - 0.5) * 0.3) * 0.05;
      const k = mix(calm, plane(stone, brush) * mix(1.05, 0.4, smoothstep(0.05, 0.75, depth)), seen);
      const joint = pen(stone.gap, 3.4, 0.35 + hand(y, x) * 1.1) * seen * 0.92;
      const outline = mask === 15 ? 0 : 1 - smoothstep(0.022, 0.034, amount - 0.5 + (hand(x, y) - 0.5) * 0.03);
      const lit = mask === 15 ? 0 : smoothstep(0.034, 0.044, amount - 0.5) * (1 - smoothstep(0.075, 0.09, amount - 0.5 + (brush - 0.5) * 0.07)) * smoothstep(0.35, 0.55, pressure(x * 1.333, y * 1.333));
      const c = over(over([TOP[0] * k, TOP[1] * k, TOP[2] * k], [172, 190, 206], lit * 0.8), INK, Math.max(joint, outline));
      return [...c, alpha * 255];
    }),
    'rock-face': sheet((amount, x, y, mask) => {
      const alpha = cover(amount, mask);
      if (alpha === 0) return [0, 0, 0, 0];
      // Tall slabs, parted by strokes of a pen that runs down the wall.
      const slab = fbm(43, x, y * 0.125, 48, SPAN, 2);
      const tone = flat(slab, 0.16, (stroke(x, y) - 0.5) * 0.35);
      const hatch = smoothstep(0.6, 0.66, fbm(45, x, y * 0.125, 12, SPAN, 2)) * smoothstep(0.42, 0.6, hand(x, y));
      const foot = 1 - smoothstep(0.02, 0.045, amount - 0.5);
      const k = 0.42 + tone * 0.62;
      const c = over([72 * k, 82 * k, 108 * k], INK, Math.max(hatch * 0.7, mask === 15 ? 0 : foot * 0.9));
      return [...c, alpha * 255];
    }),
    'rock-shade': sheet((amount, x, y, mask) => {
      const a = mask === 0 ? 0 : smoothstep(0.2, 0.27, amount + (stroke(x, y) - 0.5) * 0.09);
      return [8, 10, 26, a * 105];
    }),
  };
}

/** Bare floor: one quiet wash of paint with a few drawn slabs that come and go. */
export function paintFloor(): Canvas {
  const span = 1024;
  const wash = field(span, (x, y) => fbm(51, x, y, 256, span, 3));
  const drawn = field(span, (x, y) => smoothstep(0.52, 0.66, fbm(57, x, y, 256, span, 2)));
  const hand = field(span, (x, y) => fbm(59, x, y, 64, span, 2));
  const slab = masonry(53, 8, 60, span);
  return fromPixels(span, span, (x, y) => {
    const brush = stroke(x, y, span);
    const s = slab(x, y);
    const seen = drawn(x, y);
    const k = 0.9 + flat(wash(x, y), 0.14, (brush - 0.5) * 0.5) * 0.3 + (s.tone - 0.5) * 0.09 * seen;
    const line = pen(s.gap, 2.6, hand(x, y) * 1.3) * seen * smoothstep(0.4, 0.56, hand(y, x));
    const chip = smoothstep(4, 5.5, s.gap) * (1 - smoothstep(7, 9, s.gap)) * (s.u + s.v < -0.2 ? 1 : 0) * seen * smoothstep(0.45, 0.6, hand(y, x));
    return [...over(over([84 * k, 92 * k, 108 * k], [142, 152, 166], chip * 0.35), [22, 26, 42], line * 0.75), 255];
  });
}

export function paintFog(): Canvas {
  const span = 1024;
  const base = field(span, (x, y) => fbm(61, x, y, 256, span, 5));
  return fromPixels(span, span, (x, y) => {
    const v = base(Math.floor(x + base(x, y) * 160), Math.floor(y + base(y, x) * 160));
    return [255, 255, 255, smoothstep(0.38, 0.8, v) * 255];
  });
}

/** Low alpha gradients band badly, so every soft light gets a little dither. */
const dither = (x: number, y: number) => (hash(71, x, y) / 4294967296 - 0.5) * 3;

export function paintGlow(size: number, power: number): Canvas {
  const c = size / 2;
  return fromPixels(size, size, (x, y) => {
    const d = Math.min(1, Math.hypot(x - c + 0.5, y - c + 0.5) / c);
    const a = (1 - d) ** power * 255;
    return [255, 255, 255, d >= 1 ? 0 : a + dither(x, y)];
  });
}

export function paintShaft(): Canvas {
  const w = 512;
  const h = 1024;
  return fromPixels(w, h, (x, y) => {
    const v = y / h;
    const u = (x - w * mix(0.7, 0.42, v)) / (w * mix(0.12, 0.36, v));
    const beams = 0.6 + 0.4 * Math.sin(u * 7 + 1) * Math.sin(u * 3.1);
    const a = Math.max(0, 1 - u * u) ** 1.6 * beams * smoothstep(0, 0.16, v) * (1 - smoothstep(0.55, 1, v));
    return [255, 255, 255, a > 0.002 ? a * 200 + dither(x, y) : 0];
  });
}

/** Ground ring that warns where an attack will land. */
export function paintSigil(): Canvas {
  const size = 256;
  const c = size / 2;
  return fromPixels(size, size, (x, y) => {
    const dx = (x - c + 0.5) / c;
    const dy = (y - c + 0.5) / c;
    const d = Math.hypot(dx, dy);
    if (d >= 1) return [255, 255, 255, 0];
    const ring = (at: number, width: number) => Math.exp(-(((d - at) / width) ** 2));
    const rays = Math.max(0, Math.cos(Math.atan2(dy, dx) * 9)) ** 6 * smoothstep(0.45, 0.6, d) * (1 - smoothstep(0.7, 0.8, d));
    return [255, 255, 255, Math.min(1, ring(0.9, 0.035) + ring(0.42, 0.025) * 0.6 + rays * 0.7 + d * d * 0.22) * (1 - smoothstep(0.95, 1, d)) * 235];
  });
}

/** Screen-sized vignette: clear around the player, dark at the edges. */
export function paintDarkness(): Canvas {
  const w = 960;
  const h = 540;
  return fromPixels(w, h, (x, y) => {
    const d = Math.hypot((x - w / 2) / (w * 0.56), (y - h / 2) / (h * 0.66));
    return [255, 255, 255, smoothstep(0.18, 1.12, d) * 222 + dither(x, y)];
  });
}
