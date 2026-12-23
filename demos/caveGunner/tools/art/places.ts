import { createCanvas } from '@napi-rs/canvas';
import { ACCENT, rgb } from '../../src/palette.ts';
import { bone, sockets } from './creature.ts';
import { TAU, blade, ellipse, fbm, glow, limb, linear, lit, plant, rngFor, smoothstep, streak, type Ctx } from './draw.ts';

const FROST = '212,234,255';

/** Depth of a puddle in alpha: 0 at the edge, 1 in the middle. The water shader does the rest. */
export function paintPuddle(ctx: Ctx, col: number): void {
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x / width - 0.5) * 2;
      const v = (y / height - 0.5) * 2;
      const a = Math.atan2(v, u);
      const edge = 0.79 + (fbm(301 + col, (Math.cos(a) + 2) * 60, (Math.sin(a) + 2) * 60, 64, 512, 3) - 0.5) * 0.62;
      const depth = smoothstep(0, 0.5, edge - Math.hypot(u, v) + (fbm(331 + col, x, y, 64, 1024, 3) - 0.5) * 0.12);
      image.data.set([255, 255, 255, depth * 255], (y * width + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** What the Halter calls: a horse made of the cold fire of its rider. */
export function paintGhost(ctx: Ctx, col: number): void {
  const p = (col / 4) * TAU;
  const accent = rgb(ACCENT.huntsman);
  glow(ctx, 134, 82, 78, rgb(ACCENT.wanderer), 0.35);
  lit(ctx, 'rgba(255,240,206,0.95)', 2, 2.5, (l) => {
    const pale = linear(l, 20, 0, 230, 0, `rgba(${accent},0)`, `rgba(${accent},0.55)`, 'rgba(255,238,200,0.95)');
    l.fillStyle = pale;
    for (let i = 0; i < 6; i++) limb(l, 86, 66 + i * 4, 52, 60 + i * 8 + Math.sin(p + i) * 6, 10 + i * 4, 64 + i * 12 + Math.sin(p + i) * 8, 10, 2);
    limb(l, 84, 82, 124, 70, 162, 80, 42, 44);
    for (const [x, k] of [[88, 0], [100, 2], [154, 3.4], [166, 1.2]]) {
      const s = Math.sin(p + k);
      limb(l, x, 92, x + (x > 120 ? 20 : -14) + s * 14, 112, x + (x > 120 ? 26 : -26) + s * 30, 134 - Math.max(0, Math.cos(p + k)) * 14, 15, 5);
    }
    limb(l, 162, 78, 178, 56, 196, 42, 38, 23);
    l.fillStyle = `rgba(${accent},0.7)`;
    for (let i = 0; i < 8; i++) blade(l, 158 + i * 5, 62 - i * 4, 142 + i * 5, 52 - i * 4, 128 + i * 5 + Math.sin(p + i) * 5, 54 - i * 3, 8);
    l.fillStyle = bone(l, 184, 26, 246, 66);
    ellipse(l, 200, 42, 16, 14);
    limb(l, 206, 44, 222, 50, 238, 56, 21, 13);
    for (const s of [0, 1]) blade(l, 192 + s * 8, 32, 188 + s * 8, 20, 192 + s * 8, 13, 7);
    sockets(l, [[205, 41, 5, 5], [237, 54, 3, 2.4]]);
  }, 0.3);
  glow(ctx, 205, 41, 14, rgb(ACCENT.wanderer), 1);
}

/** Ground that never went out. */
export function paintBlaze(ctx: Ctx, col: number): void {
  const p = (col / 8) * TAU;
  const rng = rngFor('blaze', 1);
  glow(ctx, 64, 88, 56, rgb(ACCENT.blaze), 0.5);
  lit(ctx, 'rgba(255,170,110,0.8)', 1.5, 2, (l) => {
    for (let i = 0; i < 9; i++) {
      l.fillStyle = i % 2 ? '#1a1216' : '#3a2426';
      ellipse(l, 24 + i * 10 + rng() * 4, 108 + rng() * 6, 9 + rng() * 5, 5 + rng() * 2);
    }
  });
  ctx.globalCompositeOperation = 'lighter';
  ctx.filter = 'blur(2px)';
  for (const [x, w, h, k] of [[36, 13, 44, 0], [62, 17, 82, 1.4], [90, 13, 54, 3], [50, 9, 60, 4.2], [76, 9, 40, 5]]) {
    const height = h * (1 + Math.sin(p * 2 + k) * 0.13);
    const sway = Math.sin(p + k) * 9;
    ctx.fillStyle = linear(ctx, 0, 112, 0, 112 - height, 'rgba(255,196,96,0.85)', 'rgba(255,86,34,0.75)', 'rgba(170,20,50,0)');
    ctx.beginPath();
    ctx.moveTo(x - w * 0.8, 110);
    ctx.bezierCurveTo(x - w, 112 - height * 0.5, x + sway * 0.3, 112 - height * 0.6, x + sway, 112 - height);
    ctx.bezierCurveTo(x + w * 0.8, 112 - height * 0.5, x + w, 100, x + w * 0.8, 110);
    ctx.fill();
  }
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
}

/** A dead shrub in a coat of ice. */
export function paintFrost(ctx: Ctx, col: number): void {
  const rng = rngFor('frost', col + 2);
  glow(ctx, 80, 110, 62, FROST, 0.2);
  lit(ctx, 'rgba(244,250,255,0.95)', 1.5, 2.5, (l) => {
    const twig = (x: number, y: number, a: number, length: number, w: number, depth: number) => {
      const tx = x + Math.cos(a) * length;
      const ty = y + Math.sin(a) * length;
      l.fillStyle = depth > 1 ? linear(l, 0, 60, 0, 166, '#8ea4c4', '#2a3750') : linear(l, x, y, tx, ty, '#93abd0', '#e8f3ff');
      limb(l, x, y, (x + tx) / 2 + 2, (y + ty) / 2, tx, ty, w, w * 0.6);
      if (depth === 0) {
        l.fillStyle = 'rgba(236,246,255,0.95)';
        ellipse(l, tx, ty, 3.4 + rng() * 2, 3.2 + rng() * 1.6);
        return;
      }
      for (const s of [-1, 1]) twig(tx, ty, a + s * (0.35 + rng() * 0.35), length * 0.72, w * 0.62, depth - 1);
    };
    for (const k of [-0.6, 0, 0.55]) twig(80 + k * 18, 164, -Math.PI / 2 + k * 1.1 + (rng() - 0.5) * 0.2, 21 + rng() * 9, 8, 3);
    l.fillStyle = linear(l, 0, 150, 0, 172, '#f2f8ff', '#a8bedd');
    ellipse(l, 80, 165, 40, 8);
  }, 0.5);
  plant(ctx, 170, 8);
}

/** Bulrushes. Something has been standing in them. */
export function paintReed(ctx: Ctx, col: number): void {
  const rng = rngFor('reed', col + 5);
  lit(ctx, 'rgba(222,230,176,0.6)', 1.5, 2, (l) => {
    for (let i = 0; i < 15; i++) {
      const x = 48 + rng() * 48;
      const lean = (x - 72) * 0.9 + (rng() - 0.5) * 26;
      const h = 82 + rng() * 76;
      l.fillStyle = linear(l, 0, 182, 0, 182 - h, '#161c14', '#4a5436', '#9a9c64');
      blade(l, x, 182, x + lean * 0.2, 182 - h * 0.7, x + lean, 182 - h + Math.abs(lean) * 0.2, 5.4);
    }
    for (let i = 0; i < 3 + (col % 2); i++) {
      const x = 52 + i * 13 + rng() * 5;
      const tx = x + (rng() - 0.5) * 28;
      const ty = 26 + rng() * 40;
      l.fillStyle = '#6a6a44';
      limb(l, x, 182, x, 110, tx, ty, 3.4, 2.4);
      l.fillStyle = linear(l, tx - 6, 0, tx + 6, 0, '#9a6c48', '#3a241e');
      limb(l, tx, ty + 4, tx, ty + 14, tx - 0.5, ty + 27, 10, 9);
    }
  }, 0.5);
  plant(ctx, 184, 16);
}

/** One raindrop, long and thin. */
export function paintDrop() {
  const canvas = createCanvas(8, 96);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0)';
  ctx.fillStyle = linear(ctx, 0, 0, 0, 96, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.75)');
  streak(ctx, 4, 95, 4, 0, 1.7);
  return canvas;
}
