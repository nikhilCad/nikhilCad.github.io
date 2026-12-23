import { TAU, blade, ellipse, glow, linear, lit, rngFor, streak, type Ctx } from './draw.ts';

/**
 * White effects are tinted in the game with the accent of whoever made them.
 * The arc is complete almost at once, then the tail chases the head and the paint runs dry.
 */
export function paintSlash(ctx: Ctx, col: number): void {
  const from = -1.5 + 3 * [0, 0, 0.16, 0.4, 0.62, 0.8, 0.92][col];
  const to = -1.5 + 3 * [0.72, 1, 1, 1, 1, 1, 1][col];
  const heavy = [1.25, 1.1, 0.85, 0.6, 0.4, 0.26, 0.16][col];
  const crescent = (r: number, thick: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    for (let i = n; i >= 0; i--) {
      const u = i / n;
      const a = from + (to - from) * u;
      const w = thick * heavy * u ** 0.8 * (1 - u ** 9);
      ctx.lineTo(128 + Math.cos(a) * (r - w), 128 + Math.sin(a) * (r - w));
    }
    ctx.fill();
  };
  ctx.filter = 'blur(6px)';
  crescent(118, 56, 'rgba(255,255,255,0.35)');
  ctx.filter = 'blur(2.5px)';
  crescent(119, 50, 'rgba(10,16,30,0.4)');
  ctx.filter = 'none';
  crescent(117, 42, 'rgba(255,255,255,0.5)');
  crescent(116, 27, 'rgba(255,255,255,0.65)');
  crescent(115, 12, '#ffffff');
  const rng = rngFor('slash', 4);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46 + col * 10; i++) {
    const r = 66 + rng() ** 0.7 * 44;
    const a = from + (to - from) * rng() * 0.75;
    ctx.strokeStyle = `rgba(0,0,0,${0.35 + rng() * 0.6})`;
    ctx.lineWidth = 0.8 + rng() * (1.4 + col * 0.35);
    ctx.beginPath();
    ctx.arc(128, 128, r, a, a + 0.25 + rng() * 0.6);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Spray that leaves the wound in the direction of the blow. It points right. */
export function paintHit(ctx: Ctx, col: number): void {
  const t = col / 5;
  const out = 1 - (1 - t) ** 3;
  const rng = rngFor('hit', 3);
  if (col < 2) glow(ctx, 52, 80, 26 - col * 8, '255,255,255', 0.7 - col * 0.3);
  for (let i = 0; i < 15; i++) {
    const a = (rng() - 0.5) * 1.5;
    const far = (70 + rng() * 120) * (1 - Math.abs(a) * 0.45);
    const r0 = 10 + far * Math.max(0, out - 0.42 * (1 - t));
    const r1 = 16 + far * (0.35 + out * 0.65);
    const [x0, y0, x1, y1] = [52 + Math.cos(a) * r0, 80 + Math.sin(a) * r0, 52 + Math.cos(a) * r1, 80 + Math.sin(a) * r1];
    const width = (3 + rng() * 9) * (1 - t) + 0.6;
    ctx.fillStyle = `rgba(8,12,24,${0.28 * (1 - t)})`;
    streak(ctx, x1 + 3, y1 + 1, x0 - 3, y0 + 1, width + 4);
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, 1.5 * (1 - t) + 0.1)})`;
    streak(ctx, x1, y1, x0, y0, width + 1);
  }
}

/** Ink burst for the heaviest hits: black, then white, then loose strokes. Small and short, so it never fills the screen. */
export function paintImpact(ctx: Ctx, col: number): void {
  const rays = (colour: string, seed: number, count: number, from: number, to: number, width: number) => {
    const rng = rngFor('impact', seed);
    ctx.fillStyle = colour;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (rng() - 0.5) * 0.45;
      const r0 = from * (0.6 + rng() * 0.6);
      const r1 = r0 + (to - from) * (0.3 + rng() ** 2 * 0.7);
      const slip = (rng() - 0.5) * 0.12;
      streak(ctx, 160 + Math.cos(a) * r0, 160 + Math.sin(a) * r0, 160 + Math.cos(a + slip) * r1, 160 + Math.sin(a + slip) * r1, width * (0.4 + rng() * 0.9));
    }
  };
  if (col === 0) {
    rays('rgba(6,8,18,0.92)', 1, 34, 8, 152, 26);
    rays('#ffffff', 2, 16, 2, 70, 12);
  } else if (col === 1) {
    rays('rgba(6,8,18,0.85)', 1, 34, 20, 152, 24);
    rays('#ffffff', 3, 30, 2, 140, 15);
  } else {
    const t = col - 2;
    rays(`rgba(6,8,18,${0.7 - t * 0.35})`, 4, 14, 76 + t * 26, 148, 9 - t * 4);
    rays(`rgba(255,255,255,${0.9 - t * 0.4})`, 5, 18, 70 + t * 34, 150, 9 - t * 5);
  }
}

/** Speed strokes left behind by a dash or a lunge. The mover went right. */
export function paintGust(ctx: Ctx, col: number): void {
  const t = col / 4;
  const rng = rngFor('gust', 5);
  for (let i = 0; i < 13; i++) {
    const y = 18 + i * 7.6 + (rng() - 0.5) * 6;
    const length = (120 + rng() * 170) * (1 - Math.abs(i - 6) / 11);
    const head = 306 - rng() * 60 - t * 12;
    const tail = head - length * (1 - t * 0.8);
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + rng() * 0.55) * (1 - t) ** 0.8})`;
    streak(ctx, head, y, tail, y, (2.5 + rng() * 8) * (1 - t * 0.6));
  }
}

export function paintSpark(ctx: Ctx, col: number): void {
  const t = col / 5;
  const rng = rngFor('spark', 1);
  glow(ctx, 64, 64, 50 * (1 - t * 0.5), '255,255,255', (1 - t) * 0.9);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rng() * 0.5;
    const r0 = 6 + t * 26;
    const r1 = r0 + (14 + rng() * 22) * (1 - t);
    ctx.fillStyle = `rgba(255,255,255,${1 - t})`;
    blade(ctx, 64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0, 64 + Math.cos(a) * (r0 + r1) / 2, 64 + Math.sin(a) * (r0 + r1) / 2, 64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1, 4);
  }
}

export function paintBurst(ctx: Ctx, col: number): void {
  const t = col / 7;
  const rng = rngFor('burst', 2);
  const rise = Math.min(1, t * 3.2);
  const fade = 1 - Math.max(0, (t - 0.35) / 0.65) ** 1.3;
  glow(ctx, 128, 176, 78, '255,255,255', 0.55 * fade);
  for (let i = 0; i < 15; i++) {
    const s = i / 14 - 0.5;
    const x = 128 + s * 168;
    const h = (1 - Math.abs(s) * 1.4) * 128 * rise + rng() * 40 * rise;
    ctx.fillStyle = linear(ctx, 0, 200, 0, 200 - h, `rgba(255,255,255,${0.95 * fade})`, `rgba(255,255,255,${0.6 * fade})`, 'rgba(255,255,255,0)');
    blade(ctx, x, 200 - (0.25 - s * s) * 30, x + s * 16, 200 - h * 0.6, x + s * 56 + (rng() - 0.5) * 14, 200 - h, 17);
  }
}

export function paintOrb(ctx: Ctx, col: number): void {
  const p = (col / 6) * TAU;
  glow(ctx, 32, 32, 31, '255,255,255', 0.75);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 4; i++) {
    const a = p / 4 + (i / 4) * TAU;
    blade(ctx, 32, 32, 32 + Math.cos(a) * 11, 32 + Math.sin(a) * 11, 32 + Math.cos(a + 0.7) * 19, 32 + Math.sin(a + 0.7) * 19, 7);
  }
  ctx.fillStyle = '#ffffff';
  ellipse(ctx, 32, 32, 8, 8);
}

/** Life is counted in small flames. Column 1 is a spent one. */
export function paintPip(ctx: Ctx, col: number): void {
  const alive = col === 0;
  if (alive) glow(ctx, 24, 32, 23, '255,150,70', 0.6);
  lit(ctx, alive ? 'rgba(255,246,214,0.9)' : 'rgba(150,170,196,0.5)', 1, 1.5, (l) => {
    l.fillStyle = alive ? linear(l, 0, 8, 0, 48, '#ffd98a', '#f27c42', '#a92f3c') : linear(l, 0, 8, 0, 48, '#2f394c', '#141a28');
    l.beginPath();
    l.moveTo(26, 8);
    l.bezierCurveTo(29, 19, 40, 24, 38, 36);
    l.bezierCurveTo(36, 50, 12, 50, 10, 36);
    l.bezierCurveTo(9, 27, 16, 25, 17, 17);
    l.quadraticCurveTo(21, 20, 21, 24);
    l.quadraticCurveTo(27, 18, 26, 8);
    l.fill();
    if (alive) {
      l.fillStyle = '#fff3cf';
      l.beginPath();
      l.moveTo(25, 27);
      l.bezierCurveTo(32, 34, 31, 44, 24, 44);
      l.bezierCurveTo(17, 44, 17, 35, 25, 27);
      l.fill();
    }
  }, 0.6);
}
