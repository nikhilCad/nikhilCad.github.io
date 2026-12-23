import { ACCENT, BONE, rgb } from '../../src/palette.ts';
import { LIMBS, ROOTS, STEPS, TREE, limbPoint, nodeShare } from '../../src/treeShape.ts';
import { TAU, blade, ellipse, glow, limb, linear, lit, mix, rngFor, streak, type Ctx } from './draw.ts';

const RIM = 'rgba(150,176,204,0.55)';
const FIRE = '255,154,74';
const RING = 35;
const BOWL = 45;
const steps = Array.from({ length: STEPS }, (_, i) => i);

/** The ash tree: dead wood with skill hollows on four limbs, and roots that hold a fire. */
export function paintTree(ctx: Ctx): void {
  const { fork, base } = TREE;
  const rng = rngFor('tree', 1);

  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, 0, 60, 0, base.y + 10, '#3d485e', '#232b3e', '#0f1422');
    for (let i = 0; i < 9; i++) {
      const s = (i - 4) / 4;
      const x = base.x + s * (170 + rng() * 60);
      limb(l, base.x + s * 26, base.y - 86, base.x + s * 80, base.y - 40, x, base.y + 4 + rng() * 18 - Math.abs(s) * 14, 38 - Math.abs(s) * 12, 4);
    }
    limb(l, base.x - 10, base.y - 44, fork.x - 36, fork.y + 116, fork.x - 10, fork.y + 4, 104, 66);
    limb(l, base.x + 20, base.y - 50, fork.x + 42, fork.y + 116, fork.x + 10, fork.y, 58, 46);

    ROOTS.forEach((root, i) => {
      const s = Math.sign(root.x - base.x);
      limb(l, base.x + s * 40, base.y - 30, (base.x + root.x) / 2, base.y + (i % 3 ? 4 : 58), root.x, root.y, 40, 22);
      ellipse(l, root.x, root.y, BOWL + 6, BOWL + 6);
      for (const k of [-1, 0, 1]) limb(l, root.x + s * 30, root.y + k * 14, root.x + s * 62, root.y + k * 24, root.x + s * (86 + rng() * 26), root.y + 14 + k * 26, 15, 3);
    });

    LIMBS.forEach((_, i) => {
      const n = 150;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const p = limbPoint(i, t);
        const knot = steps.reduce((sum, step) => sum + Math.exp(-(((t - nodeShare(step)) / 0.035) ** 2)) * 6, 0);
        ellipse(l, p.x + Math.sin(t * 17 + i * 2) * 3.5, p.y + Math.cos(t * 13 + i) * 3, (mix(66, 15, t ** 0.7) + knot) / 2, (mix(66, 15, t ** 0.7) + knot) / 2);
      }
      for (let k = 0; k < 9; k++) twig(l, i, 0.2 + (k / 9) * 0.72, k % 2 ? 1 : -1, 80 + rng() * 95, rng);
    });
  });

  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const t = rng();
    const x = mix(base.x, fork.x, t) + (rng() - 0.5) * mix(70, 46, t);
    const y = mix(base.y - 40, fork.y, t);
    ctx.fillStyle = rng() < 0.5 ? 'rgba(6,9,18,0.55)' : 'rgba(128,150,178,0.2)';
    streak(ctx, x, y, x + (rng() - 0.5) * 14, y - 26 - rng() * 44, 2 + rng() * 2.4);
  }
  LIMBS.forEach((_, i) => {
    for (let k = 0; k < 26; k++) {
      const t = 0.03 + rng() * 0.8;
      const a = limbPoint(i, t);
      const b = limbPoint(i, Math.min(1, t + 0.05 + rng() * 0.06));
      const off = (rng() - 0.5) * mix(34, 6, t);
      ctx.fillStyle = rng() < 0.55 ? 'rgba(6,9,18,0.5)' : 'rgba(128,150,178,0.22)';
      streak(ctx, a.x + off * 0.4, a.y + off, b.x + off * 0.4, b.y + off, 1.6 + rng() * 1.8);
    }
  });

  // The fire sits in a hollow between the roots.
  ctx.fillStyle = '#05070d';
  ellipse(ctx, base.x, base.y - 34, 30, 38);
  glow(ctx, base.x, base.y - 40, 68, FIRE, 0.95);
  for (let i = 0; i < 7; i++) {
    const s = (i - 3) / 3;
    ctx.fillStyle = linear(ctx, 0, base.y, 0, base.y - 72, 'rgba(255,240,200,0.95)', 'rgba(255,154,74,0.85)', 'rgba(200,70,50,0)');
    blade(ctx, base.x + s * 17, base.y - 6, base.x + s * 26, base.y - 36, base.x + s * 8 + (rng() - 0.5) * 12, base.y - 70 + Math.abs(s) * 26, 11);
  }

  // A bone ring marks each place where a skill sits, and a larger one the bowl of each root.
  const ring = ({ x, y }: { x: number; y: number }, r: number) => {
    ctx.fillStyle = 'rgba(5,7,13,0.94)';
    ellipse(ctx, x, y, r, r);
    lit(ctx, 'rgba(255,250,235,0.8)', 1.5, 2, (l) => {
      l.strokeStyle = linear(l, x - r, y - r, x + r, y + r, ...BONE);
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * TAU + rng() * 0.12;
        l.lineWidth = (2.6 + rng() * 2.6) * (r / 41);
        l.beginPath();
        l.arc(x, y, r + (rng() - 0.5) * 2.5, a, a + TAU / 11 - 0.16);
        l.stroke();
      }
    }, 0.6);
  };
  LIMBS.forEach((_, i) => steps.forEach((step) => ring(limbPoint(i, nodeShare(step)), RING)));
  ROOTS.forEach((root) => ring(root, BOWL));
}

function twig(l: Ctx, i: number, t: number, side: number, length: number, rng: () => number): void {
  const p = limbPoint(i, t);
  const q = limbPoint(i, Math.min(1, t + 0.02));
  const along = t > 0.97 ? Math.atan2(p.y - limbPoint(i, 0.95).y, p.x - limbPoint(i, 0.95).x) : Math.atan2(q.y - p.y, q.x - p.x);
  const a = along + side * (0.45 + rng() * 0.5);
  const reach = length * (1.15 - t * 0.45);
  const mid = { x: p.x + Math.cos(a) * reach * 0.55, y: p.y + Math.sin(a) * reach * 0.55 };
  const tip = { x: p.x + Math.cos(a - side * 0.35) * reach, y: p.y + Math.sin(a - side * 0.35) * reach };
  const w = mix(19, 8, t);
  limb(l, p.x, p.y, mid.x, mid.y, tip.x, tip.y, w, 3.4);
  for (const s of [-1, 1]) limb(l, mid.x, mid.y, mid.x + Math.cos(a + s * 0.4) * reach * 0.25, mid.y + Math.sin(a + s * 0.4) * reach * 0.25, mid.x + Math.cos(a + s * 0.75) * reach * 0.45, mid.y + Math.sin(a + s * 0.75) * reach * 0.45, w * 0.6, 3);
}

/** Last breath of something: a pale curl that never holds one shape. */
export function paintBreath(ctx: Ctx, col: number): void {
  const p = (col / 8) * TAU;
  glow(ctx, 24, 26, 22, rgb(ACCENT.breath), 0.55);
  const wisp = (width: number, colour: string) => {
    ctx.fillStyle = colour;
    for (let i = 0; i <= 70; i++) {
      const t = i / 70;
      const w = width * (1 - t) ** 1.25 + 0.35;
      ellipse(ctx, 24 + Math.sin(t * 5.2 - p) * 6.5 * t, 34 - t * 29, w, w);
    }
  };
  wisp(8.4, 'rgba(255,214,140,0.1)');
  wisp(6.2, 'rgba(255,240,205,0.85)');
  ctx.fillStyle = '#ffffff';
  ellipse(ctx, 24, 34.5, 3.4, 3.4);
  for (const s of [0, 0.5]) {
    const t = (col / 8 + s) % 1;
    ctx.fillStyle = `rgba(255,240,205,${0.8 * Math.sin(t * Math.PI)})`;
    ellipse(ctx, 24 + (s ? -9 : 9) + Math.sin(t * 6) * 2, 36 - t * 24, 1.2, 1.2);
  }
}

const ember = (ctx: Ctx, x: number, y: number, r: number, alpha = 0.9) => glow(ctx, x, y, r, FIRE, alpha);

function flame(ctx: Ctx, x: number, y: number, h: number): void {
  ember(ctx, x, y - h * 0.4, h * 0.95, 0.7);
  for (const [k, colour] of [[1, '#f07a3c'], [0.68, '#ffc46a'], [0.36, '#fff3cf']] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x + h * 0.06 * k, y - h * k);
    ctx.bezierCurveTo(x + h * 0.14 * k, y - h * 0.62 * k, x + h * 0.42 * k, y - h * 0.45 * k, x + h * 0.3 * k, y - h * 0.12 * k);
    ctx.bezierCurveTo(x + h * 0.2 * k, y + h * 0.07 * k, x - h * 0.2 * k, y + h * 0.07 * k, x - h * 0.3 * k, y - h * 0.12 * k);
    ctx.bezierCurveTo(x - h * 0.4 * k, y - h * 0.42 * k, x - h * 0.06 * k, y - h * 0.55 * k, x + h * 0.06 * k, y - h * k);
    ctx.fill();
  }
}

const boneFill = (l: Ctx) => linear(l, 24, 20, 88, 96, ...BONE);
const carve = (ctx: Ctx, paint: (l: Ctx) => void) => lit(ctx, 'rgba(255,252,240,0.9)', 1.5, 2, (l) => { l.fillStyle = l.strokeStyle = boneFill(l); paint(l); }, 0.8);

function hand(l: Ctx, x: number, y: number, k: number): void {
  for (let i = 0; i < 4; i++) limb(l, x + (i - 1.5) * 10 * k, y, x + (i - 1.5) * 12 * k, y - 13 * k, x + (i - 1.5) * 12.5 * k, y - (25 - Math.abs(i - 1.3) * 3) * k, 8 * k, 6 * k);
  limb(l, x - 13 * k, y + 13 * k, x - 27 * k, y + 8 * k, x - 28 * k, y - 5 * k, 9 * k, 6 * k);
  ellipse(l, x, y + 8 * k, 19 * k, 15 * k);
}

function cartridge(l: Ctx, x: number, y: number, h: number): void {
  l.beginPath();
  l.moveTo(x - 7, y + h / 2);
  l.lineTo(x - 7, y - h * 0.15);
  l.quadraticCurveTo(x - 6, y - h / 2, x, y - h / 2 - 2);
  l.quadraticCurveTo(x + 6, y - h / 2, x + 7, y - h * 0.15);
  l.lineTo(x + 7, y + h / 2);
  l.closePath();
  l.fill();
}

const groove = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w = 3) => {
  ctx.fillStyle = 'rgba(30,24,30,0.75)';
  streak(ctx, x0, y0, x1, y1, w);
};

/** One bone carving per skill, in the order of `SKILLS`. Each holds a little fire. */
const RELICS: ((ctx: Ctx) => void)[] = [
  // Second Wick: a candle with two flames.
  (ctx) => {
    carve(ctx, (l) => { limb(l, 56, 58, 56, 74, 56, 86, 25, 29); limb(l, 46, 60, 45, 68, 46, 76, 8, 5); });
    flame(ctx, 49, 55, 27);
    flame(ctx, 64, 57, 21);
  },
  // Deep Oil: a clay lamp.
  (ctx) => {
    carve(ctx, (l) => { ellipse(l, 53, 68, 27, 15); limb(l, 70, 66, 82, 62, 87, 54, 16, 9); l.lineWidth = 5; l.beginPath(); l.arc(26, 62, 9, 0.9, 5.2); l.stroke(); limb(l, 40, 84, 53, 87, 66, 84, 6, 6); });
    ctx.fillStyle = 'rgba(20,14,18,0.85)';
    ellipse(ctx, 52, 60, 13, 4);
    flame(ctx, 87, 52, 27);
  },
  // Warm Ash: a skull in glowing ash.
  (ctx) => {
    ember(ctx, 56, 82, 29);
    carve(ctx, (l) => { ellipse(l, 56, 47, 21, 21); limb(l, 56, 58, 56, 64, 56, 70, 27, 21); });
    ctx.fillStyle = '#120c12';
    for (const s of [-1, 1]) ellipse(ctx, 56 + s * 9, 50, 6, 7);
    ellipse(ctx, 56, 61, 2.6, 4);
    for (const s of [-1, 1]) ember(ctx, 56 + s * 9, 51, 8, 1);
    ctx.fillStyle = linear(ctx, 0, 72, 0, 94, '#8b8f9c', '#3a4152');
    for (let i = 0; i < 9; i++) ellipse(ctx, 26 + i * 7.5, 85 - Math.sin((i / 8) * Math.PI) * 7, 9, 7);
    for (let i = 0; i < 6; i++) ember(ctx, 32 + i * 10, 81 + (i % 2) * 5, 6, 1);
  },
  // Slow Marrow: a long bone, split, with fire where the marrow was.
  (ctx) => {
    ember(ctx, 56, 56, 40, 0.7);
    carve(ctx, (l) => { limb(l, 32, 82, 54, 58, 80, 30, 21, 21); for (const [x, y] of [[25, 78], [36, 90], [76, 21], [89, 33]]) ellipse(l, x, y, 10, 10); });
    ctx.fillStyle = '#2a1210';
    streak(ctx, 38, 76, 78, 34, 11);
    ctx.fillStyle = '#ffb45e';
    streak(ctx, 40, 73, 76, 36, 6);
    ember(ctx, 52, 60, 17, 1);
  },
  // Ember Hide: a pelt pegged on a frame, with its edge still burning.
  (ctx) => {
    ember(ctx, 56, 58, 48, 0.75);
    carve(ctx, (l) => { limb(l, 22, 18, 40, 40, 90, 94, 6, 6); limb(l, 90, 18, 70, 40, 22, 94, 6, 6); });
    lit(ctx, 'rgba(255,190,120,0.95)', 2, 2.5, (l) => { l.fillStyle = linear(l, 30, 24, 80, 90, '#8d6a52', '#54403a', '#261c22'); l.beginPath(); l.moveTo(34, 24); l.quadraticCurveTo(56, 36, 78, 24); l.quadraticCurveTo(72, 56, 84, 84); l.quadraticCurveTo(66, 80, 56, 93); l.quadraticCurveTo(46, 80, 28, 84); l.quadraticCurveTo(40, 56, 34, 24); l.fill(); }, 0.8);
    for (const [x, y] of [[36, 82], [56, 90], [77, 82]]) flame(ctx, x, y, 14);
    groove(ctx, 56, 38, 56, 80, 3);
  },
  // Unburnt: cupped hands around a flame.
  (ctx) => {
    flame(ctx, 56, 70, 43);
    carve(ctx, (l) => { for (const s of [-1, 1]) { limb(l, 56 + s * 5, 90, 56 + s * 32, 88, 56 + s * 31, 58, 17, 9); limb(l, 56 + s * 15, 86, 56 + s * 24, 78, 56 + s * 20, 63, 11, 6); } });
  },
  // Closed Fist.
  (ctx) => {
    ember(ctx, 56, 54, 44, 0.55);
    carve(ctx, (l) => { limb(l, 57, 70, 58, 82, 58, 94, 26, 23); ellipse(l, 57, 56, 26, 21); for (let i = 0; i < 4; i++) ellipse(l, 38 + i * 12.5, 41 + Math.abs(i - 1.5) * 2, 8, 10); limb(l, 36, 62, 48, 70, 63, 62, 13, 10); });
    for (let i = 0; i < 3; i++) groove(ctx, 44 + i * 12.5, 36, 45 + i * 12.5, 56, 3);
    groove(ctx, 38, 57, 66, 57, 3);
  },
  // Long Arm.
  (ctx) => {
    ember(ctx, 80, 32, 30);
    carve(ctx, (l) => { limb(l, 22, 92, 36, 74, 48, 64, 13, 9); ellipse(l, 48, 63, 8, 8); limb(l, 48, 63, 58, 52, 68, 45, 9, 8); for (let i = 0; i < 4; i++) { const a = -1.5 + i * 0.42; limb(l, 70, 43, 70 + Math.cos(a) * 13, 43 + Math.sin(a) * 13, 70 + Math.cos(a + 0.2) * 27, 43 + Math.sin(a + 0.2) * 27, 6.5, 3.5); } ellipse(l, 70, 43, 9, 8); });
  },
  // Bone Breaker: one bone, two pieces.
  (ctx) => {
    ember(ctx, 56, 56, 42, 0.95);
    carve(ctx, (l) => { limb(l, 24, 34, 38, 40, 51, 51, 13, 14); for (const [x, y] of [[18, 27], [15, 39]]) ellipse(l, x, y, 9, 8); blade(l, 48, 46, 56, 46, 62, 41, 8); blade(l, 46, 54, 52, 58, 53, 66, 8); });
    carve(ctx, (l) => { limb(l, 90, 78, 78, 72, 66, 63, 13, 13); for (const [x, y] of [[98, 73], [95, 86]]) ellipse(l, x, y, 9, 8); blade(l, 68, 66, 60, 68, 57, 74, 8); });
    ctx.fillStyle = '#fff0c4';
    for (const [x, y] of [[74, 30], [84, 46], [36, 76], [48, 90], [60, 20]]) streak(ctx, 58 + (x - 58) * 0.55, 56 + (y - 56) * 0.55, x, y, 3.4);
  },
  // Falling Stone.
  (ctx) => {
    ember(ctx, 56, 82, 29);
    lit(ctx, 'rgba(210,224,240,0.8)', 2, 2.5, (l) => { l.fillStyle = linear(l, 30, 20, 80, 74, '#8791a3', '#4c566a', '#232a3a'); l.beginPath(); l.lineWidth = 10; l.strokeStyle = l.fillStyle; l.moveTo(34, 30); l.lineTo(58, 17); l.lineTo(80, 27); l.lineTo(86, 47); l.lineTo(62, 71); l.lineTo(41, 62); l.lineTo(27, 45); l.closePath(); l.fill(); l.stroke(); }, 0.8);
    for (const [a, b, c, d] of [[62, 72, 55, 56], [55, 57, 66, 44], [66, 45, 60, 31], [55, 57, 42, 50]]) groove(ctx, a, b, c, d, 4);
    for (const [a, b] of [[24, 14], [90, 12]]) { ctx.fillStyle = 'rgba(190,204,222,0.6)'; streak(ctx, a, b + 26, a, b, 3); }
    carve(ctx, (l) => { for (let i = 0; i < 7; i++) { const s = (i - 3) / 3; blade(l, 56 + s * 20, 86, 56 + s * 32, 82 - (1 - Math.abs(s)) * 4, 56 + s * 42, 74 + (1 - Math.abs(s)) * 14, 6); } });
  },
  // Open Wound: a jaw that is never full.
  (ctx) => {
    ember(ctx, 56, 56, 42, 0.8);
    carve(ctx, (l) => {
      l.lineWidth = 12;
      l.beginPath(); l.arc(56, 58, 36, Math.PI * 1.08, Math.PI * 1.92); l.stroke();
      l.beginPath(); l.arc(56, 56, 36, Math.PI * 0.08, Math.PI * 0.92); l.stroke();
      for (let i = 0; i < 5; i++) { const x = 33 + i * 11.5; const h = 27 + Math.abs(i - 2) * 5; blade(l, x, h - 2, x, h + 5, x, h + 11, 4.5); blade(l, x, 114 - h, x, 107 - h, x, 101 - h, 4.5); }
    });
    flame(ctx, 56, 66, 22);
  },
  // No Rest: three strokes, one after the other.
  (ctx) => {
    for (let i = 0; i < 3; i++) ember(ctx, 40 + i * 17, 56, 26, 0.3 + i * 0.25);
    carve(ctx, (l) => { for (let i = 0; i < 3; i++) { l.globalAlpha = 0.55 + i * 0.225; const x = 26 + i * 18; l.beginPath(); l.moveTo(x, 22 + i * 2); l.quadraticCurveTo(x + 40 + i * 3, 56, x, 92 - i * 2); l.quadraticCurveTo(x + 21 + i, 56, x, 22 + i * 2); l.fill(); } });
  },
  // Quick Hands.
  (ctx) => {
    ember(ctx, 56, 34, 32);
    carve(ctx, (l) => { hand(l, 56, 76, 1.05); });
    carve(ctx, (l) => { l.translate(56, 32); l.rotate(0.5); l.fillStyle = linear(l, -8, -14, 8, 14, '#ffe0a0', '#c98440', '#6b3a22'); cartridge(l, 0, 0, 28); });
  },
  // Deep Pouch.
  (ctx) => {
    ember(ctx, 56, 36, 32, 0.6);
    carve(ctx, (l) => { l.fillStyle = linear(l, 30, 20, 80, 50, '#ffe0a0', '#c98440', '#6b3a22'); for (let i = 0; i < 3; i++) { l.save(); l.translate(37 + i * 19, 42 - (i === 1 ? 9 : 0)); l.rotate((i - 1) * 0.3); cartridge(l, 0, 0, 36); l.restore(); } });
    lit(ctx, 'rgba(214,190,160,0.8)', 2, 2.5, (l) => { l.fillStyle = linear(l, 0, 48, 0, 94, '#7a6252', '#4a3a3a', '#241e28'); l.beginPath(); l.moveTo(30, 50); l.quadraticCurveTo(56, 58, 82, 50); l.bezierCurveTo(96, 92, 78, 96, 56, 96); l.bezierCurveTo(34, 96, 16, 92, 30, 50); l.fill(); }, 0.8);
    groove(ctx, 32, 61, 80, 61, 4);
  },
  // Coffin Lead: a heavy bullet with a cross-cut tip.
  (ctx) => {
    ember(ctx, 56, 56, 46, 0.6);
    lit(ctx, 'rgba(230,238,250,0.95)', 2, 2.5, (l) => { l.fillStyle = linear(l, 36, 20, 78, 92, '#a6b0c2', '#5b6579', '#262d3d'); l.beginPath(); l.moveTo(38, 90); l.lineTo(38, 52); l.quadraticCurveTo(40, 24, 56, 18); l.quadraticCurveTo(72, 24, 74, 52); l.lineTo(74, 90); l.quadraticCurveTo(56, 96, 38, 90); l.fill(); }, 0.8);
    for (const y of [66, 75]) groove(ctx, 39, y, 73, y, 4);
    ctx.fillStyle = '#ffb060';
    streak(ctx, 56, 26, 56, 58, 4);
    streak(ctx, 46, 38, 67, 38, 3.4);
  },
  // Last Round: a cylinder with one chamber left.
  (ctx) => {
    ember(ctx, 56, 32, 30);
    lit(ctx, 'rgba(230,238,250,0.95)', 2, 2.5, (l) => { l.fillStyle = linear(l, 28, 24, 84, 90, '#a6b0c2', '#5b6579', '#262d3d'); ellipse(l, 56, 57, 38, 38); }, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      ctx.fillStyle = i ? '#0a0c14' : '#ffc46a';
      ellipse(ctx, 56 + Math.cos(a) * 23, 57 + Math.sin(a) * 23, 8.4, 8.4);
    }
    ctx.fillStyle = '#6b3a22';
    ellipse(ctx, 56, 34, 3.2, 3.2);
    ctx.fillStyle = '#0a0c14';
    ellipse(ctx, 56, 57, 5, 5);
  },
  // Through and Through: a rib pierced by a shot.
  (ctx) => {
    carve(ctx, (l) => { for (const x of [38, 66]) { l.lineWidth = 11; l.beginPath(); l.moveTo(x + 6, 20); l.quadraticCurveTo(x - 14, 56, x + 6, 92); l.stroke(); } });
    ember(ctx, 84, 56, 28);
    ctx.fillStyle = 'rgba(255,196,110,0.95)';
    streak(ctx, 98, 56, 12, 56, 7);
    ctx.fillStyle = '#fff6dc';
    streak(ctx, 98, 56, 44, 56, 3.6);
  },
  // Oiled Bolt: iron, and one drop.
  (ctx) => {
    ember(ctx, 40, 82, 26);
    lit(ctx, 'rgba(230,238,250,0.95)', 2, 2.5, (l) => { l.fillStyle = linear(l, 24, 20, 84, 74, '#b4bece', '#5b6579', '#262d3d'); limb(l, 26, 62, 56, 46, 92, 26, 21, 19); limb(l, 58, 48, 70, 62, 78, 76, 9, 8); ellipse(l, 80, 80, 10, 10); }, 0.8);
    for (const [x, y] of [[40, 56], [50, 50], [74, 37]]) groove(ctx, x - 5, y - 9, x + 6, y + 8, 3.4);
    flame(ctx, 38, 96, 21);
  },
  // Light Step: a bird foot bone and a feather.
  (ctx) => {
    ember(ctx, 56, 60, 38, 0.45);
    carve(ctx, (l) => { l.beginPath(); l.moveTo(30, 90); l.bezierCurveTo(26, 56, 50, 26, 86, 20); l.bezierCurveTo(88, 52, 66, 84, 30, 90); l.fill(); });
    groove(ctx, 28, 94, 80, 26, 4.5);
    for (let i = 0; i < 6; i++) { groove(ctx, 38 + i * 7, 80 - i * 9, 32 + i * 9, 62 - i * 8, 2.6); groove(ctx, 38 + i * 7, 80 - i * 9, 54 + i * 6, 76 - i * 10, 2.6); }
  },
  // Soft Soles: a foot wrapped in grave cloth.
  (ctx) => {
    ember(ctx, 56, 82, 34, 0.55);
    carve(ctx, (l) => { limb(l, 44, 20, 42, 48, 44, 72, 21, 23); limb(l, 44, 74, 62, 80, 84, 80, 25, 16); });
    for (let i = 0; i < 4; i++) groove(ctx, 33, 30 + i * 12, 56, 24 + i * 12, 3.2);
    groove(ctx, 54, 88, 64, 68, 3.2);
    groove(ctx, 68, 88, 77, 72, 3.2);
    ctx.fillStyle = 'rgba(214,204,182,0.85)';
    streak(ctx, 54, 34, 82, 42, 5);
  },
  // Held Breath: a ribcage with light inside.
  (ctx) => {
    glow(ctx, 56, 58, 36, rgb(ACCENT.breath), 1);
    carve(ctx, (l) => { limb(l, 56, 20, 57, 56, 56, 90, 9, 6); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { l.lineWidth = 6.5 - i * 0.6; l.beginPath(); l.moveTo(56, 29 + i * 14); l.bezierCurveTo(56 + s * (26 + i * 2), 22 + i * 14, 56 + s * (36 - i * 3), 42 + i * 13, 56 + s * 13, 47 + i * 12); l.stroke(); } });
  },
  // Low Call: a curl of breath drawn into a horn.
  (ctx) => {
    glow(ctx, 78, 38, 32, rgb(ACCENT.breath), 0.8);
    carve(ctx, (l) => { limb(l, 20, 78, 50, 98, 66, 54, 7, 30); ellipse(l, 67, 50, 18, 12, -0.45); });
    ctx.fillStyle = '#17101a';
    ellipse(ctx, 68, 48, 13, 7.5, -0.45);
    ctx.strokeStyle = 'rgba(255,240,200,0.95)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) { const t = i / 30; const a = 2.2 + t * 5; ctx.lineTo(80 + Math.cos(a) * 11 * (1 - t * 0.8), 28 + Math.sin(a) * 10 * (1 - t * 0.8)); }
    ctx.stroke();
  },
  // Between: a mask in two halves, and nobody behind it.
  (ctx) => {
    glow(ctx, 56, 56, 44, rgb(ACCENT.breath), 1);
    carve(ctx, (l) => { for (const s of [-1, 1]) { l.beginPath(); l.moveTo(56 + s * 9, 20); l.bezierCurveTo(56 + s * 40, 20, 56 + s * 44, 50, 56 + s * 34, 72); l.quadraticCurveTo(56 + s * 26, 90, 56 + s * 9, 94); l.quadraticCurveTo(56 + s * 14, 76, 56 + s * 7, 60); l.quadraticCurveTo(56 + s * 13, 40, 56 + s * 9, 20); l.fill(); } });
    ctx.fillStyle = '#17101a';
    for (const s of [-1, 1]) ellipse(ctx, 56 + s * 23, 52, 8, 5.6, s * 0.25);
  },
  // Ash Walk: burning footprints.
  (ctx) => {
    for (const [x, y, k] of [[38, 74, 1], [70, 42, 1.05]] as const) {
      ember(ctx, x, y, 31 * k);
      carve(ctx, (l) => { ellipse(l, x, y + 8 * k, 8 * k, 10 * k, 0.3); ellipse(l, x + 4 * k, y - 8 * k, 11 * k, 9.5 * k, 0.3); for (let i = 0; i < 4; i++) ellipse(l, x - 5 * k + i * 7 * k, y - (21 - Math.abs(i - 1.8) * 2 - i) * k, 3.6 * k, 4.2 * k); });
    }
    flame(ctx, 74, 30, 17);
    flame(ctx, 40, 62, 15);
  },
];

export function paintRelics(ctx: Ctx, col: number, row: number): void {
  RELICS[row * 4 + col](ctx);
}
