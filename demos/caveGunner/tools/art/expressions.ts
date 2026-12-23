import { TAU, glow, type Ctx } from './draw.ts';

export type Mood = 'calm' | 'blink' | 'wide' | 'angry' | 'happy' | 'hurt' | 'tired' | 'sad' | 'wince';

/** Fills one eye. `inner` points to the nose: 1 is right, -1 is left, 0 has no slant. */
export function eyeShape(ctx: Ctx, x: number, y: number, rx: number, ry: number, mood: Mood, inner: number): void {
  const line = (points: number[][]) => {
    ctx.lineWidth = Math.max(1.6, rx * 0.72);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    points.forEach(([px, py]) => ctx.lineTo(x + px * rx, y + py * ry));
    ctx.stroke();
  };
  if (mood === 'blink') return line([[-1.1, 0.12], [0, 0.3], [1.1, 0.12]]);
  if (mood === 'happy') return line([[-1.25, 0.3], [-0.6, -0.3], [0, -0.45], [0.6, -0.3], [1.25, 0.3]]);
  if (mood === 'hurt') {
    const n = inner || 1;
    return line([[-n * 1.2, -0.75], [n * 0.9, 0], [-n * 1.2, 0.75]]);
  }
  // Monsters never look cute: pain is a narrow, crooked slit.
  if (mood === 'wince') return line([[-1.2, -0.45 * inner], [0.1, 0.1], [1.2, 0.45 * inner]]);
  const grow = mood === 'wide' ? 1.38 : 1;
  const lid = { calm: -2, wide: -2, angry: -0.3, tired: 0.02, sad: -0.3 }[mood];
  const slant = { calm: 0, wide: 0, angry: 0.75, tired: 0.08, sad: -0.7 }[mood] * inner;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - rx * 2, y + ry * (lid - slant * 2));
  ctx.lineTo(x + rx * 2, y + ry * (lid + slant * 2));
  ctx.lineTo(x + rx * 2, y + ry * 3);
  ctx.lineTo(x - rx * 2, y + ry * 3);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(x, y, rx * grow, ry * grow, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export const HERO_MOODS: Mood[] = ['calm', 'blink', 'wide', 'angry', 'happy', 'hurt', 'tired', 'sad'];

/** The wanderer's eyes, apart from the body, so any face can go on any pose. Row 0 is the side view. */
export function paintHeroEyes(ctx: Ctx, col: number, row: number): void {
  const mood = HERO_MOODS[col];
  const dim = mood === 'tired' || mood === 'sad' || mood === 'blink' ? 0.4 : 0.65;
  for (const s of [-1, 1]) {
    const x = 32 + s * (row === 0 ? 6.4 : 9.4);
    glow(ctx, x, 24, 17, '255,206,110', dim);
    ctx.fillStyle = '#ffe9b0';
    eyeShape(ctx, x, 24, row === 0 ? 4 : 4.6, 7.4, mood, -s);
  }
}
