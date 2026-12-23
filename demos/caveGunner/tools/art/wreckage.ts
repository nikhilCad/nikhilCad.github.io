import { SCRAPS } from '../../src/art.ts';
import { TAU, crease, ellipse, linear, lit, rngFor, rope, shape, type Ctx, type Point } from './draw.ts';

const RIM = 'rgba(240,248,255,0.85)';

/** Small pieces of what the scenery was made of. */
export function paintScrap(ctx: Ctx, col: number, row: number): void {
  const kind = SCRAPS[row];
  const rng = rngFor(kind, col + 1);
  const chip = (r: number, corners: number): Point[] => Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * TAU + rng() * 0.6;
    const d = r * (0.65 + rng() * 0.5);
    return [Math.cos(a) * d, Math.sin(a) * d * 0.8];
  });
  /** Straight sides, for what splits instead of tearing. */
  const cut = (l: Ctx, points: Point[]) => {
    l.beginPath();
    for (const [x, y] of points) l.lineTo(24 + x, 24 + y);
    l.closePath();
    l.fill();
  };
  lit(ctx, RIM, 1, 1.5, (l) => {
    if (kind === 'leaf') {
      l.fillStyle = linear(l, 8, 24, 40, 24, '#3f7a60', '#8fd0a0');
      const bend = (rng() - 0.5) * 12;
      shape(l, 24, 24, [[-16, 2], [-4, -4 + bend * 0.4], [9, -5 + bend], [17, -3 + bend], [8, 2 + bend], [-4, 4 + bend * 0.4]]);
      crease(l, 1.2, 24, 24, [-13, 2], [0, bend * 0.4], [11, -2 + bend]);
    } else if (kind === 'petal') {
      l.fillStyle = linear(l, 12, 12, 36, 36, '#ffd08a', '#e0703a');
      shape(l, 24, 24, [[-11, 4], [-7, -7], [2, -11 - rng() * 3], [11, -5], [9, 5], [0, 9]]);
      crease(l, 1.2, 24, 24, [-8, 3], [0, -1], [6, -6]);
    } else if (kind === 'cap') {
      l.fillStyle = linear(l, 12, 10, 36, 38, '#7fe6d2', '#2c7a80');
      shape(l, 24, 24, chip(12, 6));
      l.fillStyle = '#d8fff2';
      ellipse(l, 22 + rng() * 5, 21 + rng() * 4, 2.8, 2.4);
    } else if (kind === 'stone') {
      l.fillStyle = linear(l, 12, 10, 36, 38, '#a3aebd', '#505b6e');
      shape(l, 24, 24, chip(13, 7));
      crease(l, 1.4, 24, 24, [-5, -4], [0, 1], [4, 6]);
    } else {
      const [light, dark] = { crystal: ['#e6ceff', '#5a38ac'], frost: ['#f6fbff', '#8fb2d8'], glass: ['#ffb0ea', '#8a2a78'] }[kind];
      l.fillStyle = linear(l, 12, 10, 36, 38, light, dark);
      const [a, b, c] = [9 + rng() * 6, 4 + rng() * 5, 8 + rng() * 6];
      cut(l, [[-c, b], [-b * 0.4, -a], [b + 2, -a * 0.6], [c, b * 0.6], [0, b + 4]]);
    }
  }, 0.4);
}

/** From the glowing rim to the smoke inside: size of each lobe, and how far the tone is moved up. */
const FIRE = [
  { colour: '#3a0f0c', size: 1.05, up: 0 },
  { colour: '#ffc06a', size: 1, up: 0 },
  { colour: '#f5822e', size: 0.945, up: -0.02 },
  { colour: '#c4491b', size: 0.87, up: -0.05 },
  { colour: '#8a2b14', size: 0.76, up: -0.09 },
  { colour: '#571a10', size: 0.58, up: -0.15 },
];

/** Smoke with fire behind it: dark billows, a burning rim, and tongues that stream off the top. */
export function paintFireCloud(ctx: Ctx, col: number): void {
  const rng = rngFor('firecloud', col + 2);
  const lobes = Array.from({ length: 16 }, (_, i) => {
    const a = rng() * TAU;
    const d = i < 9 ? 1 : rng() * 0.6;
    const angle = i < 9 ? (i / 9) * TAU + rng() * 0.5 : a;
    return { x: 256 + Math.cos(angle) * 134 * d, y: 258 + Math.sin(angle) * 82 * d, r: 44 + rng() ** 1.5 * 52 };
  });
  const tongues = Array.from({ length: 7 }, (_, i) => ({ x: 104 + i * 51 + (rng() - 0.5) * 24, length: 70 + rng() * 96 - Math.abs(i - 3) * 12, width: 17 + rng() * 17, sway: (rng() - 0.3) * 70 }));
  for (const { colour, size, up } of FIRE) {
    ctx.fillStyle = colour;
    for (const { x, length, width, sway } of tongues) {
      const w = width * (size * 2.2 - 1.2);
      const h = length * (size * 1.7 - 0.7);
      if (w < 3 || h < 10) continue;
      shape(ctx, x, 208 + Math.abs(x - 256) * 0.22, [[-w * 1.5, 34], [-w, -h * 0.18], [sway * 0.2 - w * 0.6, -h * 0.55], [sway, -h], [sway * 0.55 + w * 0.5, -h * 0.5], [w * 1.05, -h * 0.12], [w * 1.5, 34]]);
    }
    for (const { x, y, r } of lobes) ellipse(ctx, x, y + r * up, r * size, r * size * 0.94);
  }
  // A few loose curls inside the smoke, as if drawn with one stroke.
  for (const { x, y, r } of lobes.filter((lobe, i) => lobe.r > 58 && i % 2 === col % 2)) {
    const turn = x < 256 ? 1 : -1;
    const points = Array.from({ length: 9 }, (_, i): Point => {
      const a = -Math.PI / 2 + turn * (i / 8) * 4.4;
      const d = r * (0.62 - (i / 8) * 0.42);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    });
    ctx.fillStyle = 'rgba(245,130,46,0.75)';
    rope(ctx, points, 1.5, 6);
  }
}
