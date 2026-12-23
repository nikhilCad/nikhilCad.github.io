import { SHEETS, type SheetName, type SheetSpec } from '../../src/art.ts';
import { ACCENT, BONE, VOID, rgb } from '../../src/palette.ts';
import { eyeShape, type Mood } from './expressions.ts';
import { TAU, dissolve, ellipse, glow, linear, type Ctx, type Paint, type Point } from './draw.ts';
import { warped } from './warp.ts';
import type { Warp } from '../../src/warp.ts';

/** p: walk cycle angle. wind: 0..1 while the attack charges. hit: 0..1 while it lands. */
export interface Pose { p: number; wind: number; hit: number; mood: Mood }

export const RIM = 'rgba(176,204,232,0.75)';

type Frame = Pose & Warp;
const FLOATS = new Set(['vetala', 'candle', 'choir', 'penanggal']);
/** Fast out, slightly past the target, then back: a move with weight. */
const overshoot = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export function creature(name: keyof typeof ACCENT & SheetName, ground: number, paint: (ctx: Ctx, pose: Pose, accent: string) => void): Paint {
  const accent = rgb(ACCENT[name]);
  const { w, ground: floor } = SHEETS[name] as SheetSpec & { ground: number };
  const size = ground > 200 ? 384 : 192;
  const k = size / 192;
  /** Wide subjects bend less, so that they stay inside the frame. */
  const give = ({ abbot: 0.5, choir: 0.45, weigher: 0.5, huntsman: 0.35, matron: 0.5, heike: 0.7, tenaga: 0.6, jiangshi: 0.55, overseer: 0.4 } as Record<string, number>)[name] ?? 1;
  const drag = k === 1 ? 1 : 1.35;
  const frame = { w: size, h: size, padX: (w - size) / 2, padY: floor - ground };
  const floats = FLOATS.has(name);
  const pivot = { x: size / 2, y: floats ? size * 0.56 : ground, height: (floats ? 75 : 110) * k };
  const make = (pose: Partial<Frame>): Frame => ({ p: 0.6, wind: 0, hit: 0, mood: 'calm', bend: 0, stretch: 1, smear: [0, 0], ...pose });
  const cycle = (col: number) => (col / 8) * TAU;
  /** Twice per cycle the weight lands. The top of the body follows late. */
  const gait = (p: number, bounce: number, sway: number, forward: number) => ({
    stretch: 1 + Math.sin(p * (floats ? 1 : 2) - 0.6) * bounce,
    bend: forward + Math.sin(p * (floats ? 1 : 2) - 1.5) * sway,
  });
  const STRIKE: Partial<Frame>[] = [
    { hit: 0.6, bend: 8, stretch: 1.09, smear: [44, 0], mood: 'angry' },
    { hit: 1.15, bend: 32, stretch: 1.03, smear: [24, 0], mood: 'angry' },
    { hit: 1.08, bend: 31, stretch: 0.88, mood: 'angry' },
    { hit: 1, bend: 27, stretch: 0.91, mood: 'angry' },
    { hit: 0.85, bend: 21, stretch: 0.95, mood: 'wide' },
    { hit: 0.6, bend: 11, stretch: 1.01, mood: 'wide' },
    { hit: 0.35, bend: 2, stretch: 1.03, mood: 'tired' },
    { hit: 0.18, bend: -3, stretch: 1, mood: 'tired' },
  ];
  const FACES: Partial<Frame>[] = [
    { mood: 'wide', bend: -14, stretch: 1.1 },
    { mood: 'wide', bend: -7, stretch: 1.03, p: 1, hit: 0.1 },
    { mood: 'wince', bend: -27, stretch: 1.05, hit: 0.35, smear: [-16, 0] },
    { mood: 'wince', bend: -16, stretch: 0.9, hit: 0.25, p: 1.2 },
    { mood: 'tired', bend: 9, stretch: 0.94, hit: 0.18 },
    { mood: 'tired', bend: 7, stretch: 0.98, hit: 0.12, p: 1.4 },
    { mood: 'blink', p: cycle(6), ...gait(cycle(6), 0.022, 3, 0) },
    { mood: 'blink', p: cycle(7), ...gait(cycle(7), 0.022, 3, 0) },
  ];
  const DEATH: Partial<Frame>[] = [{ bend: -34, stretch: 1.1, hit: 0.5 }, { bend: -26, stretch: 1, hit: 0.4 }, { bend: 8, stretch: 0.86, hit: 0.3 }, { bend: 16, stretch: 0.8, hit: 0.3 }];
  const rows: ((col: number) => Partial<Frame>)[] = [
    (col) => ({ p: cycle(col), ...gait(cycle(col), 0.022, 3, 0) }),
    (col) => {
      const e = col < 6 ? overshoot((col + 1) / 6) : 1;
      // The last two frames shake while the pose is held.
      const shake = col < 6 ? 0 : col === 6 ? 2.5 : -2.5;
      return { wind: Math.max(0.05, e), bend: -21 * e + shake, stretch: 1 - 0.11 * e, mood: 'angry' };
    },
    (col) => STRIKE[col],
    (col) => ({ p: cycle(col), mood: 'angry', ...gait(cycle(col), 0.05, 5, 12) }),
    (col) => FACES[col],
    (col) => ({ mood: 'wince', ...DEATH[Math.min(col, 3)] }),
  ];
  return (ctx, col, row) => {
    const { p, wind, hit, mood, bend, stretch, smear } = make(rows[row](col));
    warped(ctx, frame, { bend: bend * k * give, stretch, smear: [smear[0] * drag, smear[1] * drag] }, pivot, (c) => paint(c, { p, wind, hit, mood }, accent));
    if (row === 5) dissolve(ctx, Math.max(0, (col - 1) / 6), floor, accent);
  };
}

/** Light inside a socket. It flares while an attack charges: this is the warning players learn to read. */
export function eye(ctx: Ctx, x: number, y: number, r: number, accent: string, wind: number, mood: Mood, inner: number): void {
  const closed = mood === 'blink' || mood === 'wince';
  glow(ctx, x, y, r * (4 + wind * 5), accent, (closed ? 0.35 : 0.65) + wind * 0.35);
  ctx.fillStyle = wind > 0.7 ? '#ffffff' : `rgb(${accent})`;
  eyeShape(ctx, x, y, r * 1.3, r * 1.55, mood, inner);
}

export const bone = (l: Ctx, x0: number, y0: number, x1: number, y1: number) => linear(l, x0, y0, x1, y1, ...BONE);

export function sockets(l: Ctx, points: [number, number, number, number][]): void {
  l.fillStyle = VOID;
  for (const [x, y, rx, ry] of points) ellipse(l, x, y, rx, ry);
}

/** Torn cloth between two shoulder points, with a rounded, moving hem. */
export function rag(l: Ctx, xl: number, xr: number, top: number, hl: number, hr: number, hem: number, strips: number, p: number, wave: number): void {
  l.beginPath();
  l.moveTo(xl, top);
  l.quadraticCurveTo((xl + hl) / 2 - Math.abs(hl - xl) * 0.25, (top + hem) / 2, hl, hem + Math.sin(p) * wave);
  const step = (hr - hl) / strips;
  for (let i = 0; i < strips; i++) {
    const x = hl + step * i;
    const low = hem + (i % 2 ? 10 : 3) + Math.sin(p + i * 1.3) * wave;
    l.quadraticCurveTo(x + step * 0.3, low + 14, x + step * 0.55, low - 4);
    l.quadraticCurveTo(x + step * 0.75, low - 16, x + step, hem + Math.sin(p + i + 1) * wave);
  }
  l.quadraticCurveTo((xr + hr) / 2 + Math.abs(hr - xr) * 0.25, (top + hem) / 2, xr, top);
  l.closePath();
  l.fill();
}

/** Torn hem from right to left, for the end of a `shape`. Its long points curl a little and never line up. */
export const hem = (right: number, left: number, y: number, count: number, depth: number, p: number, wave = 5): Point[] =>
  Array.from({ length: count * 2 + 1 }, (_, i): Point => {
    const x = right + ((left - right) * i) / (count * 2);
    return i % 2 ? [x - 5, y - depth * (0.7 + ((i * 7) % 5) * 0.14)] : [x + Math.sin(p + i) * wave, y + ((i * 5) % 3) * 4 + Math.sin(p + i * 0.8) * wave * 0.5];
  });

/** Branching antler. Side is 1 or -1. */
export function antler(l: Ctx, x: number, y: number, angle: number, length: number, width: number, side: number, depth: number, branch: (l: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => void): void {
  const tx = x + Math.cos(angle) * length;
  const ty = y + Math.sin(angle) * length;
  branch(l, x, y, tx, ty, width, width * 0.6);
  if (depth === 0) return;
  antler(l, tx, ty, angle - side * 0.42, length * 0.74, width * 0.6, side, depth - 1, branch);
  antler(l, tx, ty, angle + side * 0.62, length * 0.6, width * 0.55, side, depth - 1, branch);
}
