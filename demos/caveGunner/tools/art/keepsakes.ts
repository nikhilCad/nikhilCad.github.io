import { createCanvas } from '@napi-rs/canvas';
import { ACCENT, VOID, rgb } from '../../src/palette.ts';
import { bone } from './creature.ts';
import { TAU, blade, ellipse, fbm, glow, limb, linear, lit, plant, rngFor, smoothstep, crease, shape, streak, type Ctx } from './draw.ts';

const RIM = 'rgba(220,230,244,0.85)';
const FIRE = '255,178,96';
const iron = (l: Ctx, x0: number, y0: number, x1: number, y1: number) => linear(l, x0, y0, x1, y1, '#a9b6c8', '#59657c', '#232a3a');
const gold = (l: Ctx, x0: number, y0: number, x1: number, y1: number) => linear(l, x0, y0, x1, y1, '#d8b98a', '#8a6a4c', '#38281f');
const line = (l: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1 = w0) => limb(l, x0, y0, (x0 + x1) / 2 + 0.6, (y0 + y1) / 2, x1, y1, w0, w1);

/** A wall that will not hold: cracked, badly cracked, and gone. The foot of the wall is at y 186. */
export function paintCrack(ctx: Ctx, col: number): void {
  const rng = rngFor('crack', 5);
  if (col === 2) {
    lit(ctx, 'rgba(190,206,230,0.7)', 2, 3, (l) => {
      for (let i = 0; i < 30; i++) {
        const side = i % 2 ? 1 : -1;
        const x = 128 + side * (56 + rng() ** 0.8 * 56);
        const size = 6 + rng() * 15;
        const y = 178 - rng() * 14 - Math.max(0, Math.abs(x - 128) - 70) * 0.3;
        l.fillStyle = linear(l, x - size, y - size, x + size, y + size, '#717d94', '#353e54', '#10141f');
        l.beginPath();
        for (let k = 0; k < 6; k++) l.lineTo(x + Math.cos((k / 6) * TAU + rng() * 0.6) * size, y + Math.sin((k / 6) * TAU + rng() * 0.6) * size * 0.72);
        l.closePath();
        l.fill();
      }
    });
    return;
  }
  const deep = col === 1;
  // Broken masonry: jagged gaps that run up from the foot, wide at the bottom and split near the top.
  const gap = (points: [number, number, number][]) => {
    ctx.beginPath();
    const jag = points.map(([x, y, w]) => [x + (rng() - 0.5) * 5, y, w * (deep ? 1.7 : 1) * (0.7 + rng() * 0.6)]);
    jag.forEach(([x, y, w], i) => (i ? ctx.lineTo(x - w, y) : ctx.moveTo(x - w, y)));
    [...jag].reverse().forEach(([x, y, w]) => ctx.lineTo(x + w * 0.8, y + 3));
    ctx.closePath();
    ctx.fill();
  };
  const gaps: [number, number, number][][] = [
    [[126, 188, 8], [118, 168, 7], [131, 152, 6], [122, 134, 6], [138, 118, 4], [130, 98, 3], [140, 78, 0.5]],
    [[122, 146, 4], [104, 138, 4], [90, 122, 3], [70, 118, 2], [54, 104, 0.5]],
    [[134, 124, 3], [154, 118, 3.4], [166, 102, 2.4], [186, 98, 0.5]],
    [[160, 188, 3], [154, 172, 3.4], [168, 156, 2.6], [164, 140, 0.5]],
    [[84, 188, 3], [92, 174, 2.6], [82, 158, 0.5]],
    ...(deep ? [[[166, 154, 4], [184, 148, 3], [204, 150, 0.5]], [[92, 172, 4], [70, 166, 3], [48, 172, 0.5]], [[128, 100, 3], [110, 88, 2], [104, 70, 0.5]]] as [number, number, number][][] : []),
  ];
  ctx.save();
  ctx.translate(2, 2.4);
  ctx.fillStyle = 'rgba(196,212,236,0.4)';
  gaps.forEach(gap);
  ctx.restore();
  ctx.fillStyle = VOID;
  gaps.forEach(gap);
  // Warm air comes through from the other side.
  glow(ctx, 125, 160, deep ? 62 : 44, FIRE, deep ? 0.5 : 0.28);
  if (deep) {
    ctx.fillStyle = `rgba(${FIRE},0.8)`;
    streak(ctx, 124, 184, 128, 128, 3);
  }
  lit(ctx, 'rgba(190,206,230,0.6)', 1.5, 2, (l) => {
    for (let i = 0; i < (deep ? 15 : 8); i++) {
      l.fillStyle = '#4a546a';
      ellipse(l, 76 + rng() * 104, 181 + rng() * 6, 2.5 + rng() * 6, 2 + rng() * 3);
    }
  });
}

/** A stone with one line cut into it. Nobody was meant to read it. */
export function paintStele(ctx: Ctx): void {
  const rng = rngFor('stele', 1);
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 24, 20, 136, 192, '#98a2b8', '#465068', '#141927');
    // Its top is a mourner who leans over the words.
    shape(l, 80, 0, [[-50, 196], [-46, 130], [-54, 92], [-48, 58], [-30, 44], [-24, 24], [-6, 10], [16, 14], [26, 30], [24, 44], [44, 58], [52, 92], [44, 132], [50, 196], [0, 200]]);
    crease(l, 3, 80, 0, [-28, 46], [-6, 54], [24, 46]);
    crease(l, 2.4, 80, 0, [-14, 30], [-8, 33], [-2, 31]);
    crease(l, 2.4, 80, 0, [8, 31], [14, 33], [19, 30]);
    for (const s of [-1, 1]) crease(l, 2.6, 80, 0, [s * 46, 66], [s * 38, 100], [s * 43, 150], [s * 36, 190]);
    crease(l, 2.4, 80, 0, [50, 112], [36, 122], [44, 138], [30, 150]);
  });
  ctx.strokeStyle = `rgba(${rgb(ACCENT.breath)},0.92)`;
  ctx.lineWidth = 2.6;
  for (let r = 0; r < 6; r++) {
    for (let x = 54; x < 106 - (r === 5 ? 26 : 0); x += 8 + rng() * 4) {
      const y = 74 + r * 18;
      ctx.beginPath();
      ctx.moveTo(x, y - 5 + rng() * 3);
      ctx.lineTo(x + (rng() - 0.5) * 6, y + 5 - rng() * 3);
      if (rng() < 0.5) ctx.lineTo(x + 5, y - 2 + rng() * 4);
      ctx.stroke();
    }
  }
  glow(ctx, 80, 116, 72, rgb(ACCENT.breath), 0.34);
  plant(ctx, 196, 10);
}

/** Things that somebody still wants back. */
export function paintKeepsake(ctx: Ctx, col: number): void {
  glow(ctx, 48, 56, 44, rgb(ACCENT.breath), 0.4);
  lit(ctx, RIM, 1.5, 2, (l) => {
    if (col === 0) {
      l.strokeStyle = '#59657c';
      l.lineWidth = 3;
      l.beginPath();
      l.arc(48, 32, 13, Math.PI, 0);
      l.stroke();
      l.fillStyle = iron(l, 30, 28, 66, 84);
      line(l, 38, 34, 58, 34, 7);
      line(l, 34, 78, 62, 78, 9);
      for (const x of [34, 48, 62]) line(l, x, 38, x, 76, 3);
    } else if (col === 1) {
      l.fillStyle = linear(l, 24, 44, 72, 84, '#8a684c', '#4e372e', '#1f1719');
      l.beginPath();
      l.roundRect(24, 54, 48, 28, 4);
      l.fill();
      l.beginPath();
      l.moveTo(24, 52);
      l.lineTo(34, 28);
      l.lineTo(80, 30);
      l.lineTo(72, 52);
      l.fill();
      l.fillStyle = bone(l, 40, 30, 58, 54);
      ellipse(l, 48, 36, 5, 5);
      blade(l, 48, 40, 44, 46, 41, 53, 8);
      blade(l, 48, 40, 52, 46, 55, 53, 8);
      l.fillStyle = gold(l, 70, 60, 84, 76);
      line(l, 72, 66, 80, 66, 3);
      line(l, 80, 66, 80, 73, 3);
    } else if (col === 2) {
      l.strokeStyle = gold(l, 20, 40, 76, 70);
      l.lineWidth = 4;
      for (const x of [32, 64]) {
        l.beginPath();
        l.arc(x, 58, 12, 0, TAU);
        l.stroke();
      }
      l.beginPath();
      l.moveTo(44, 56);
      l.quadraticCurveTo(48, 50, 52, 56);
      l.moveTo(20, 56);
      l.lineTo(12, 44);
      l.moveTo(76, 56);
      l.lineTo(86, 44);
      l.stroke();
      l.fillStyle = 'rgba(200,222,244,0.5)';
      ellipse(l, 32, 58, 10, 10);
      l.strokeStyle = '#0c1019';
      l.lineWidth = 1.6;
      l.beginPath();
      l.moveTo(58, 50);
      l.lineTo(66, 58);
      l.lineTo(62, 67);
      l.stroke();
    } else if (col === 3) {
      l.fillStyle = linear(l, 34, 50, 62, 84, '#7a86a4', '#3a4460', '#151b2b');
      blade(l, 48, 44, 38, 64, 32, 82, 24);
      blade(l, 48, 44, 58, 64, 64, 82, 24);
      l.fillStyle = bone(l, 36, 18, 60, 46);
      ellipse(l, 48, 34, 12, 13);
      line(l, 38, 54, 26, 64, 6, 4);
      line(l, 58, 54, 70, 60, 6, 4);
      l.fillStyle = '#3c2c28';
      for (const s of [-1, 1]) blade(l, 48, 20, 48 + s * 16, 22, 48 + s * 17, 44, 9);
      l.fillStyle = VOID;
      ellipse(l, 43, 35, 2.4, 2.8);
      line(l, 51, 33, 56, 38, 1.8);
      line(l, 56, 33, 51, 38, 1.8);
    } else if (col === 4) {
      l.strokeStyle = iron(l, 20, 20, 60, 60);
      l.lineWidth = 6;
      l.beginPath();
      l.arc(34, 38, 12, 0, TAU);
      l.stroke();
      l.fillStyle = iron(l, 40, 44, 76, 84);
      line(l, 42, 47, 72, 78, 6);
      line(l, 62, 68, 71, 59, 5);
      line(l, 70, 76, 78, 67, 5);
    } else {
      l.fillStyle = linear(l, 16, 34, 80, 80, '#e2d6bc', '#a4967c', '#5d5243');
      l.beginPath();
      l.moveTo(17, 40);
      l.quadraticCurveTo(46, 33, 76, 36);
      l.lineTo(80, 74);
      l.quadraticCurveTo(48, 76, 20, 80);
      l.fill();
      l.strokeStyle = 'rgba(70,56,44,0.8)';
      l.lineWidth = 2;
      l.beginPath();
      l.moveTo(18, 41);
      l.lineTo(50, 60);
      l.lineTo(76, 37);
      l.stroke();
      l.fillStyle = '#2f3c58';
      ellipse(l, 50, 60, 7, 7);
    }
  }, 0.6);
  if (col === 0) {
    glow(ctx, 48, 58, 26, FIRE, 1);
    ctx.fillStyle = '#ffe2a0';
    blade(ctx, 48, 68, 44, 58, 48, 46, 10);
  }
}

/** Someone who opened the door a little. Only the light behind them is easy to see. */
export function paintNeighbour(ctx: Ctx, col: number): void {
  const [w, h, stoop] = [[30, 104, 0], [25, 84, 9], [34, 92, 5]][col];
  glow(ctx, 64, 96, 62, FIRE, 0.55);
  ctx.fillStyle = linear(ctx, 0, 40, 0, 150, 'rgba(255,206,130,0.85)', 'rgba(230,120,54,0.55)');
  ctx.beginPath();
  ctx.moveTo(38, 151);
  ctx.lineTo(38, 72);
  ctx.quadraticCurveTo(64, 38, 90, 72);
  ctx.lineTo(90, 151);
  ctx.fill();
  const top = 150 - h;
  const x = 64 + stoop;
  lit(ctx, `rgba(${FIRE},0.95)`, -2, 2, (l) => {
    l.fillStyle = linear(l, 0, top, 0, 150, '#2f2a36', '#0e0d15');
    shape(l, x, 0, [[-13, top + 26], [13, top + 26], [w * 0.9 - stoop, top + 44], [w - 2 - stoop, 112], [w - stoop, 152], [-w - stoop, 152], [2 - w - stoop, 112], [-w * 0.9 - stoop, top + 46]]);
    // One is all hat, one is all hair, and one is all shoulders.
    if (col === 0) shape(l, x, top + 14, [[-26, 1], [-12, -5], [-11, -20], [2, -31], [16, -27], [9, -18], [13, -5], [27, 3], [13, 6], [11, 15], [0, 20], [-11, 15], [-13, 5]]);
    if (col === 1) shape(l, x, top + 14, [[-17, 6], [-15, -9], [-8, -13], [-9, -24], [2, -30], [11, -23], [8, -12], [16, -8], [18, 8], [10, 18], [-9, 18]]);
    if (col === 2) shape(l, x, top + 16, [[-11, 4], [-9, -9], [0, -14], [10, -9], [12, 4], [6, 15], [-6, 15]]);
    // Fingers hold the door, in case it has to shut.
    l.fillStyle = '#6b4a3c';
    for (const k of [0, 1, 2, 3]) limb(l, 37, 88 + k * 6, 42, 87 + k * 6, 47, 89 + k * 6, 5, 4);
  }, 0.3);
  for (const s of [-1, 1]) {
    glow(ctx, x + s * 5.4, top + 15, 7, '255,226,170', 0.6);
    ctx.fillStyle = '#ffe9b8';
    ellipse(ctx, x + s * 5.4, top + 15, 2.6, 3.4);
  }
}

type Draw = (l: Ctx) => void;
const CHARM: Draw[] = [
  (l) => {
    l.fillStyle = iron(l, 34, 40, 80, 90);
    ellipse(l, 56, 64, 23, 23);
    l.fillStyle = '#2b3448';
    ellipse(l, 56, 64, 17, 17);
    l.fillStyle = iron(l, 40, 50, 72, 80);
    for (const k of [-1, 0, 1]) limb(l, 44, 64 + k * 8, 56, 58 + k * 8, 68, 64 + k * 8, 3.4, 2.4);
  },
  (l) => {
    l.fillStyle = linear(l, 34, 36, 80, 92, '#7a5648', '#3e2a28', '#161013');
    limb(l, 44, 40, 42, 60, 46, 76, 19, 17);
    limb(l, 44, 78, 60, 76, 78, 82, 17, 12);
    l.fillStyle = '#17131a';
    line(l, 34, 88, 82, 90, 6);
    line(l, 38, 90, 38, 94, 9);
  },
  (l) => {
    l.fillStyle = gold(l, 44, 34, 70, 92);
    line(l, 56, 36, 56, 70, 6, 9);
    ellipse(l, 56, 78, 13, 14);
    l.fillStyle = '#2a1e1a';
    line(l, 50, 82, 60, 72, 2);
  },
  (l) => {
    l.fillStyle = bone(l, 42, 34, 72, 92);
    limb(l, 62, 42, 74, 66, 48, 92, 21, 3);
    l.fillStyle = gold(l, 48, 34, 74, 48);
    line(l, 50, 42, 72, 40, 9);
  },
  (l) => {
    l.fillStyle = '#8f9ab4';
    for (const s of [-1, 1]) {
      blade(l, 56, 58, 56 + s * 24, 34, 56 + s * 34, 56, 24);
      blade(l, 56, 66, 56 + s * 18, 72, 56 + s * 22, 88, 17);
    }
    l.fillStyle = bone(l, 50, 44, 62, 88);
    line(l, 56, 48, 56, 82, 8, 4);
    l.fillStyle = VOID;
    for (const s of [-1, 1]) ellipse(l, 56 + s * 20, 55, 4, 5);
  },
  (l) => {
    l.fillStyle = iron(l, 38, 38, 76, 90);
    l.beginPath();
    l.moveTo(42, 86);
    l.lineTo(46, 54);
    l.quadraticCurveTo(56, 34, 66, 54);
    l.lineTo(70, 86);
    l.fill();
    line(l, 40, 87, 72, 87, 6);
    l.fillStyle = '#1b2130';
    for (let r = 0; r < 5; r++) for (let c = 0; c <= r % 2 + 2; c++) ellipse(l, 48 + c * 6 + (r % 2 ? -1 : 2), 52 + r * 6.4, 1.5, 1.5);
  },
  (l) => {
    l.fillStyle = iron(l, 34, 34, 80, 90);
    line(l, 44, 44, 76, 90, 8, 1.5);
    line(l, 36, 50, 52, 37, 7);
  },
  (l) => {
    l.strokeStyle = '#8d8468';
    l.lineWidth = 7;
    for (const s of [-1, 1]) {
      l.beginPath();
      l.moveTo(56 - s * 24, 88);
      l.bezierCurveTo(56 - s * 4, 62, 56 + s * 30, 66, 56 + s * 18, 48);
      l.bezierCurveTo(56 + s * 8, 34, 56 - s * 20, 54, 56, 68);
      l.stroke();
    }
    l.strokeStyle = 'rgba(40,36,24,0.7)';
    l.lineWidth = 1.6;
    for (const s of [-1, 1]) {
      l.beginPath();
      l.moveTo(56 - s * 22, 86);
      l.bezierCurveTo(56 - s * 4, 61, 56 + s * 30, 67, 56 + s * 18, 49);
      l.stroke();
    }
  },
  (l) => {
    l.fillStyle = gold(l, 36, 40, 78, 88);
    ellipse(l, 56, 64, 23, 23);
    l.fillStyle = '#1c4238';
    ellipse(l, 56, 64, 17, 17);
    const rng = rngFor('clasp', 1);
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      l.fillStyle = rng() < 0.5 ? '#5fae8c' : '#33735f';
      blade(l, 56 + Math.cos(a) * 14, 64 + Math.sin(a) * 14, 56 + Math.cos(a) * 19, 64 + Math.sin(a) * 19, 56 + Math.cos(a) * 25, 66 + Math.sin(a) * 25, 5);
    }
  },
  (l) => {
    for (const s of [0, 1]) {
      l.fillStyle = bone(l, 32, 50 + s * 20, 82, 66 + s * 20);
      limb(l, 34, 62 + s * 20, 58, 66 + s * 20, 78, 58 + s * 20, 8, 7);
      l.fillStyle = '#6a5444';
      line(l, 46, 58 + s * 20, 42, 44 + s * 20, 3);
      line(l, 64, 58 + s * 20, 66, 44 + s * 20, 3);
    }
  },
  (l) => {
    l.fillStyle = linear(l, 38, 40, 76, 88, '#9fb4cc', '#4a5a74', '#1a2130');
    l.beginPath();
    l.roundRect(41, 46, 30, 38, 9);
    l.fill();
    l.fillStyle = '#0a0d16';
    l.beginPath();
    l.roundRect(46, 52, 20, 26, 6);
    l.fill();
    l.fillStyle = iron(l, 40, 36, 72, 94);
    line(l, 43, 43, 69, 43, 9);
    line(l, 43, 87, 69, 87, 9);
  },
  (l) => {
    l.fillStyle = linear(l, 34, 38, 78, 92, '#d9ccb0', '#94866c', '#4c4234');
    l.beginPath();
    l.moveTo(38, 38);
    l.quadraticCurveTo(58, 44, 74, 38);
    l.lineTo(76, 84);
    l.quadraticCurveTo(56, 94, 36, 86);
    l.fill();
    l.fillStyle = '#3c2f26';
    for (let k = 0; k < 5; k++) line(l, 44, 50 + k * 7, 66 - (k % 2) * 8, 50 + k * 7, 2);
    line(l, 40, 84, 73, 44, 3.4);
  },
  (l) => {
    l.fillStyle = bone(l, 38, 36, 74, 92);
    limb(l, 48, 90, 46, 64, 60, 36, 18, 3);
    limb(l, 54, 88, 62, 72, 72, 62, 14, 3);
    l.fillStyle = '#3a302a';
    line(l, 46, 80, 58, 76, 2);
  },
  (l) => {
    l.fillStyle = linear(l, 36, 48, 76, 82, '#7a6b50', '#3a3427');
    line(l, 56, 44, 56, 86, 20);
    l.fillStyle = '#93835f';
    for (const y of [42, 88]) line(l, 42, y, 70, y, 7);
    l.strokeStyle = '#c9d4e6';
    l.lineWidth = 2.4;
    for (let k = 0; k < 8; k++) {
      l.beginPath();
      l.moveTo(45, 50 + k * 4.4);
      l.lineTo(67, 52 + k * 4.4);
      l.stroke();
    }
    l.beginPath();
    l.moveTo(66, 80);
    l.quadraticCurveTo(88, 78, 80, 96);
    l.stroke();
  },
  (l) => {
    l.fillStyle = linear(l, 42, 46, 72, 90, '#6d86a8', '#33435e', '#121a2a');
    l.beginPath();
    l.roundRect(42, 48, 28, 42, 6);
    l.fill();
    l.fillStyle = iron(l, 48, 36, 64, 48);
    line(l, 51, 44, 61, 44, 9);
    l.fillStyle = '#d6e2f2';
    blade(l, 60, 54, 48, 68, 56, 69, 8);
    blade(l, 52, 84, 64, 68, 55, 69, 8);
  },
  (l) => {
    l.fillStyle = linear(l, 34, 42, 78, 88, '#f3f0e6', '#b9b8b4', '#5d6068');
    ellipse(l, 56, 64, 22, 22);
    l.fillStyle = '#48739a';
    ellipse(l, 60, 63, 11, 11.5);
    l.fillStyle = VOID;
    ellipse(l, 61, 63, 5, 6);
    l.fillStyle = 'rgba(255,255,255,0.9)';
    ellipse(l, 56, 57, 3.6, 3);
  },
];

/** Small things on a cord, worn under the cloak. */
export function paintCharm(ctx: Ctx, col: number, row: number): void {
  const i = row * 4 + col;
  glow(ctx, 56, 64, 48, rgb(ACCENT.breath), 0.2);
  lit(ctx, RIM, 1.5, 2, (l) => {
    l.strokeStyle = '#6f5a48';
    l.lineWidth = 2.6;
    for (const s of [-1, 1]) {
      l.beginPath();
      l.moveTo(56 + s * 5, 42);
      l.quadraticCurveTo(56 + s * 16, 20, 56 + s * 9, 6);
      l.stroke();
    }
    CHARM[i](l);
  }, 0.7);
  if (i === 1) glow(ctx, 40, 90, 22, FIRE, 0.9);
  if (i === 14) glow(ctx, 56, 68, 24, rgb(ACCENT.storm), 0.6);
}

const INK = 'rgba(46,32,26,0.94)';
/** Little drawings in ink, as the wanderer would make them. Order matches `MARKS`. */
export function paintMark(ctx: Ctx, col: number): void {
  const rng = rngFor('mark', col + 1);
  const wash = (colour: string, x: number, y: number, r: number) => {
    ctx.fillStyle = colour;
    for (let i = 0; i < 6; i++) ellipse(ctx, x + (rng() - 0.5) * r * 0.5, y + (rng() - 0.5) * r * 0.5, r * (0.7 + rng() * 0.3), r * (0.6 + rng() * 0.3), rng() * 3);
  };
  const ink = (width: number, ...points: [number, number][]) => {
    ctx.fillStyle = INK;
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      limb(ctx, a[0], a[1], (a[0] + b[0]) / 2 + (rng() - 0.5) * 3, (a[1] + b[1]) / 2 + (rng() - 0.5) * 3, b[0], b[1], width, width * 0.7);
    }
  };
  const logs = () => { ink(4.4, [20, 60], [52, 48]); ink(4.4, [20, 48], [52, 60]); };
  switch (col) {
    case 0:
      wash('rgba(226,104,40,0.22)', 36, 38, 21);
      ctx.fillStyle = 'rgba(214,82,30,0.95)';
      for (const [x, tx, h] of [[28, 24, 24], [36, 38, 42], [45, 49, 25]]) blade(ctx, x, 52, x - 5, 52 - h * 0.5, tx, 52 - h, 14);
      ctx.fillStyle = 'rgba(255,206,110,0.95)';
      blade(ctx, 36, 52, 33, 42, 37, 28, 9);
      return logs();
    case 1:
      ink(2.4, [30, 40], [34, 30], [30, 22], [35, 12]);
      ink(2, [42, 40], [45, 32], [41, 26]);
      return logs();
    case 2:
      wash('rgba(190,120,60,0.25)', 36, 42, 20);
      for (const [x, y, w] of [[10, 40, 20], [27, 28, 24], [48, 42, 16]]) {
        ink(3, [x, 60], [x, y + 8], [x + w / 2, y - 8], [x + w, y + 8], [x + w, 60]);
        ink(2.4, [x + w * 0.4, 60], [x + w * 0.4, 50]);
      }
      return ink(3, [6, 61], [67, 61]);
    case 3:
      wash('rgba(206,156,60,0.4)', 36, 38, 21);
      for (const x of [25, 47]) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, 38, 11, 0.2, TAU + 0.1);
        ctx.stroke();
        ink(2.4, [x - 4, 38], [x + 4, 38]);
      }
      return;
    case 4:
      wash('rgba(140,40,36,0.3)', 36, 36, 21);
      ctx.fillStyle = INK;
      ellipse(ctx, 36, 36, 15, 15);
      limb(ctx, 36, 44, 36, 50, 36, 56, 18, 13);
      for (const s of [-1, 1]) { ink(3, [36 + s * 11, 27], [36 + s * 22, 20], [36 + s * 24, 7]); ink(2.4, [36 + s * 20, 20], [36 + s * 13, 9]); }
      ctx.fillStyle = 'rgba(198,176,136,1)';
      for (const s of [-1, 1]) ellipse(ctx, 36 + s * 6, 37, 4, 4.6);
      return ellipse(ctx, 36, 55, 2, 3.4);
    case 5:
      ink(4, [30, 62], [33, 22], [37, 8], [41, 22], [44, 62], [30, 62]);
      ink(2.2, [33, 36], [41, 36]);
      ink(2.2, [32, 48], [42, 48]);
      return ink(2.4, [16, 63], [58, 63]);
    case 6:
      ink(4, [22, 60], [22, 30], [28, 18], [44, 18], [50, 30], [50, 60]);
      ink(3, [36, 26], [36, 46]);
      ink(3, [29, 33], [43, 33]);
      return ink(3, [12, 61], [60, 61]);
    case 7:
      wash('rgba(226,104,40,0.3)', 36, 36, 20);
      ctx.fillStyle = 'rgba(176,52,34,0.95)';
      limb(ctx, 36, 10, 37, 28, 36, 44, 11, 6);
      return ellipse(ctx, 36, 58, 5.4, 5.4);
    case 8:
      ink(4, [36, 8], [31, 24], [39, 34], [32, 48], [38, 63]);
      ink(2.4, [31, 24], [18, 30], [12, 42]);
      return ink(2.4, [39, 34], [54, 38], [58, 52]);
    case 9:
      wash('rgba(244,226,170,0.7)', 36, 40, 17);
      ink(3, [36, 62], [24, 50], [26, 34], [38, 24], [34, 8]);
      return ink(3, [36, 62], [49, 50], [46, 36], [38, 24]);
    case 10:
      ctx.fillStyle = 'rgba(186,58,44,0.96)';
      blade(ctx, 40, 34, 58, 30, 68, 42, 13);
      ctx.fillStyle = INK;
      blade(ctx, 36, 14, 18, 44, 20, 64, 20);
      blade(ctx, 36, 14, 54, 44, 52, 64, 20);
      ellipse(ctx, 36, 28, 13, 16);
      ctx.fillStyle = '#ffe2a0';
      for (const s of [-1, 1]) ellipse(ctx, 36 + s * 5, 29, 2.4, 3.4);
      return;
    default:
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        ctx.fillStyle = `rgba(186,62,38,${0.6 + rng() * 0.4})`;
        ellipse(ctx, 36 + Math.cos(a) * (29 + rng() * 1.6), 36 + Math.sin(a) * (29 + rng() * 1.6), 2.4, 2.4);
      }
  }
}

/** Old skin with burnt edges. It is dark enough to read by firelight. */
export function paintParchment(ctx: Ctx): void {
  const [w, h] = [860, 480];
  const small = createCanvas(w, h);
  const s = small.getContext('2d');
  const image = s.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const rough = (fbm(301, x, y, 64, 1024, 5) - 0.5) * 34 + (fbm(303, x, y, 14, 1024, 3) - 0.5) * 9;
      const rim = Math.min(x, y, w - x, h - y) - 9 + rough;
      const burn = smoothstep(2, 62, rim);
      const stain = fbm(305, x, y, 190, 1024, 4);
      const fibre = fbm(307, x * 0.35, y * 2.2, 14, 1024, 3);
      const fold = Math.max(0, 1 - Math.min(Math.abs(x - w / 3), Math.abs(x - (w * 2) / 3), Math.abs(y - h / 2)) / 2.4);
      const k = (0.74 + stain * 0.32 + (fibre - 0.5) * 0.16 - fold * 0.13) * (0.3 + 0.7 * burn);
      const at = (y * w + x) * 4;
      image.data.set([176 * k, 150 * k * (0.93 + burn * 0.07), 112 * k * (0.86 + burn * 0.14), smoothstep(0, 1.6, rim) * 255], at);
    }
  }
  s.putImageData(image, 0, 0);
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 24;
  ctx.drawImage(small, 0, 0, w * 2, h * 2);
  ctx.shadowBlur = 0;
}

/** Lightning from left to right, so that it can be stretched between two points. White, tinted in the game. */
export function paintBolt(ctx: Ctx, col: number): void {
  const rng = rngFor('bolt', col + 2);
  const points: [number, number][] = [[4, 32]];
  for (let x = 22; x < 240; x += 14 + rng() * 14) points.push([x, 32 + (rng() - 0.5) * 34]);
  points.push([252, 32]);
  const draw = (width: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  ctx.filter = 'blur(5px)';
  draw(11, 'rgba(255,255,255,0.5)');
  ctx.filter = 'none';
  draw(4.6, 'rgba(255,255,255,0.75)');
  draw(2.2, '#ffffff');
  for (let i = 0; i < 4; i++) {
    const [x, y] = points[2 + Math.floor(rng() * (points.length - 4))];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + rng() * 14, y + (rng() - 0.5) * 34);
    ctx.stroke();
  }
}

/** A parry: metal rings, and a circle of light opens. White, tinted in the game. */
export function paintParry(ctx: Ctx, col: number): void {
  const rng = rngFor('parry', 3);
  const t = col / 5;
  const r = 26 + 88 * (1 - (1 - t) ** 2.4);
  ctx.globalAlpha = 1 - t ** 2.2;
  glow(ctx, 128, 128, 120, '255,255,255', 0.5 * (1 - t));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 13 * (1 - t) + 1.5;
  ctx.beginPath();
  ctx.arc(128, 128, r, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + rng() * 0.3;
    const reach = 60 + rng() * 60;
    const [from, to] = [16 + reach * t * 0.8, 26 + reach * Math.min(1, t * 1.7 + 0.25)];
    ctx.fillStyle = '#ffffff';
    streak(ctx, 128 + Math.cos(a) * to, 128 + Math.sin(a) * to, 128 + Math.cos(a) * from, 128 + Math.sin(a) * from, 4.4 * (1 - t) + 0.6);
  }
  if (col < 2) {
    for (const a of [0.35, 0.35 + Math.PI / 2]) {
      const n = 112 - col * 26;
      streak(ctx, 128, 128, 128 + Math.cos(a) * n, 128 + Math.sin(a) * n, 9 - col * 3);
      streak(ctx, 128, 128, 128 - Math.cos(a) * n, 128 - Math.sin(a) * n, 9 - col * 3);
    }
  }
  ctx.globalAlpha = 1;
}
