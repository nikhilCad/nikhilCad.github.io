import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';
import type { SheetSpec } from '../../src/art.ts';
import { paintOver, pressure } from './brush.ts';
import { mulberry32, valueNoise, type Rng } from '../../src/world/rng.ts';

export type Ctx = SKRSContext2D;
export type Paint = (ctx: Ctx, col: number, row: number) => void;
export const TAU = Math.PI * 2;
export const SUPERSAMPLE = 2;

/** `brush` is the stroke size. Null leaves pure light effects unpainted. */
export function paintSheet({ w, h, cols, rows }: SheetSpec, paint: Paint, brush: number | null): Canvas {
  const sheet = createCanvas(w * cols, h * rows);
  const out = sheet.getContext('2d');
  out.imageSmoothingQuality = 'high';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const frame = createCanvas(w * SUPERSAMPLE, h * SUPERSAMPLE);
      const ctx = frame.getContext('2d');
      ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      paint(ctx, c, r);
      if (brush !== null) {
        const image = ctx.getImageData(0, 0, frame.width, frame.height);
        // Strokes change on every second frame, like animation drawn "on twos".
        paintOver(image, { size: brush, seed: 1 + r * 31 + Math.floor(c / 2) });
        ctx.putImageData(image, 0, 0);
      }
      out.drawImage(frame, c * w, r * h, w, h);
    }
  }
  return sheet;
}

const LINE_SIZE = 512;
/** Where a drawn line is strong, and where the pen was lifted. */
let lineCache: Canvas | undefined;
const linePressure = () => (lineCache ??= (() => {
  const canvas = createCanvas(LINE_SIZE, LINE_SIZE);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(LINE_SIZE, LINE_SIZE);
  for (let i = 0; i < LINE_SIZE * LINE_SIZE; i++) image.data[i * 4 + 3] = smoothstep(0.3, 0.55, pressure(i % LINE_SIZE, Math.floor(i / LINE_SIZE))) * 255;
  ctx.putImageData(image, 0, 0);
  return canvas;
})());

function stencil(layer: Canvas, colour: string): Canvas {
  const canvas = createCanvas(layer.width, layer.height);
  const s = canvas.getContext('2d');
  s.drawImage(layer, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = colour;
  s.fillRect(0, 0, layer.width, layer.height);
  return canvas;
}

const INK_LINE = '#070912';
/** Shape of the shadow on every lit body, and how far it reaches in from the lower right. */
const SHADOW = { x: 9, y: 11, alpha: 0.42 };

/**
 * Paints on a separate layer, then finishes it like an inked drawing: a flat shadow shape on the side away
 * from the light, a crisp broken highlight toward it, and an ink outline that is heavier below.
 */
export function lit(ctx: Ctx, rim: string, dx: number, dy: number, paint: (layer: Ctx) => void, contour = 0.7): void {
  const { width, height } = ctx.canvas;
  const layer = createCanvas(width, height);
  const l = layer.getContext('2d');
  l.scale(SUPERSAMPLE, SUPERSAMPLE);
  l.lineCap = 'round';
  l.lineJoin = 'round';
  paint(l);

  /** The part of the body that a copy, moved by x and y, does not cover. */
  const side = (colour: string, x: number, y: number) => {
    const part = stencil(layer, colour);
    const p = part.getContext('2d');
    p.globalCompositeOperation = 'destination-out';
    p.drawImage(layer, x * SUPERSAMPLE, y * SUPERSAMPLE);
    return part;
  };
  const reach = contour < 0.6 ? 0.45 : 1;
  const shadow = side('#0a0c1c', -SHADOW.x * reach, -SHADOW.y * reach);
  const edge = side(rim, dx * 0.8, dy * 0.8);
  const e = edge.getContext('2d');
  e.globalCompositeOperation = 'destination-in';
  e.fillStyle = e.createPattern(linePressure(), 'repeat')!;
  e.fillRect(0, 0, width, height);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (contour > 0) {
    const ink = stencil(layer, INK_LINE);
    const r = contour * 4.6;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      ctx.drawImage(ink, Math.cos(a) * r + r * 0.25, Math.sin(a) * r + r * 0.35);
    }
  }
  ctx.drawImage(layer, 0, 0);
  ctx.globalAlpha = SHADOW.alpha;
  ctx.drawImage(shadow, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(edge, 0, 0);
  ctx.restore();
}

export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.4})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

/** Leaf or grass blade: wide at the base, pointed at the tip, bent through the control point. */
export function blade(ctx: Ctx, x: number, y: number, cx: number, cy: number, tx: number, ty: number, width: number): void {
  const length = Math.hypot(tx - x, ty - y) || 1;
  const nx = (-(ty - y) / length) * width;
  const ny = ((tx - x) / length) * width;
  ctx.beginPath();
  ctx.moveTo(x - nx * 0.5, y - ny * 0.5);
  ctx.quadraticCurveTo(cx - nx, cy - ny, tx, ty);
  ctx.quadraticCurveTo(cx + nx, cy + ny, x + nx * 0.5, y + ny * 0.5);
  ctx.closePath();
  ctx.fill();
  // A round-joined outline in the same paint takes the needle point off the tip.
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.min(3, width * 0.6);
  ctx.stroke();
}

/** Brush stroke that is thin at both ends and widest near the first point. */
export function streak(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number): void {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / length) * width;
  const ny = ((x1 - x0) / length) * width;
  const mx = x0 + (x1 - x0) * 0.3;
  const my = y0 + (y1 - y0) * 0.3;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx + nx, my + ny, x1, y1);
  ctx.quadraticCurveTo(mx - nx, my - ny, x0, y0);
  ctx.fill();
}

/** Fades the foot of a plant into the floor, so it has no cut edge. */
export function plant(ctx: Ctx, ground: number, depth = 16): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = linear(ctx, 0, ground - depth, 0, ground + 4, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,1)');
  ctx.fillRect(0, ground - depth, width, height);
  ctx.restore();
}

/** Tapered limb along a curve, always round at both ends. */
export function limb(ctx: Ctx, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number): void {
  const path = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  const n = Math.max(12, Math.ceil(path / Math.max(0.6, Math.min(w0, w1) * 0.12)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    ctx.beginPath();
    ctx.arc(u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1, (w0 + (w1 - w0) * t) / 2, 0, TAU);
    ctx.fill();
  }
}

/** Every creature dies the same way: it sinks and burns away into its own light. */
export function dissolve(ctx: Ctx, amount: number, ground: number, rgbText: string): void {
  const { width, height } = ctx.canvas;
  const copy = createCanvas(width, height);
  copy.getContext('2d').drawImage(ctx.canvas, 0, 0);
  const squash = 1 - amount * 0.4;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(copy, 0, ground * SUPERSAMPLE * (1 - squash), width, height * squash);
  const image = ctx.getImageData(0, 0, width, height);
  const accent = rgbText.split(',').map(Number);
  const cut = amount * 1.15;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (image.data[at + 3] === 0) continue;
      const n = valueNoise(91, x / 26, y / 26) * 0.65 + valueNoise(92, x / 9, y / 9) * 0.35;
      if (n < cut) image.data[at + 3] = 0;
      else if (n < cut + 0.09 && amount > 0) for (let c = 0; c < 3; c++) image.data[at + c] = accent[c];
    }
  }
  ctx.putImageData(image, 0, 0);
  ctx.restore();
  const rng = mulberry32(5);
  for (let i = 0; i < 26; i++) {
    const x = width / 2 / SUPERSAMPLE + (rng() - 0.5) * ground * 0.7;
    const y = ground - rng() * ground * 0.5 - amount * ground * 0.45;
    glow(ctx, x, y, (3 + rng() * 5) * Math.sin(Math.min(1, amount * 1.05) * Math.PI) + 0.01, rgbText, 0.9);
  }
}

export function rngFor(name: string, n: number): Rng {
  let h = n * 7919 + 17;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return mulberry32(h >>> 0);
}

/** Tileable layered noise in 0..1. `size` is the largest feature, `span` the repeat distance. */
export function fbm(seed: number, x: number, y: number, size: number, span: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const s = size / 2 ** o;
    sum += valueNoise(seed + o, x / s, y / s, Math.round(span / s)) * amp;
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

export const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type Point = readonly [x: number, y: number];

/** Smooth line through all points. */
function thread(points: readonly Point[], closed: boolean, visit: (x: number, y: number, t: number) => void): void {
  const n = points.length;
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 14; s++) {
      const t = s / 14;
      const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      visit(f(0), f(1), (i + t) / spans);
    }
  }
  if (!closed) visit(points[n - 1][0], points[n - 1][1], 1);
}

/** Fills a smooth shape, with its points given from an origin. */
export function shape(l: Ctx, x: number, y: number, points: readonly Point[]): void {
  l.beginPath();
  thread(points, true, (px, py) => l.lineTo(x + px, y + py));
  l.closePath();
  l.fill();
}

/** Limb through any number of joints. */
export function rope(l: Ctx, points: readonly Point[], w0: number, w1: number): void {
  let last: Point | null = null;
  thread(points, false, (x, y, t) => {
    l.lineCap = 'round';
    l.strokeStyle = l.fillStyle;
    l.lineWidth = w0 + (w1 - w0) * t;
    if (last) {
      l.beginPath();
      l.moveTo(last[0], last[1]);
      l.lineTo(x, y);
      l.stroke();
    }
    last = [x, y];
  });
}

/** Drawn line inside a body: folds, cracks, seams. */
export function crease(l: Ctx, width: number, x: number, y: number, ...points: Point[]): void {
  l.strokeStyle = 'rgba(8,10,20,0.75)';
  l.lineWidth = width;
  l.lineCap = 'round';
  l.beginPath();
  thread(points, false, (px, py) => l.lineTo(x + px, y + py));
  l.stroke();
}
