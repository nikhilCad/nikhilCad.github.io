import { ACCENT, rgb, VOID } from '../../src/palette.ts';
import { bone, sockets } from './creature.ts';
import { TAU, ellipse, glow, limb, linear, lit, type Ctx, blade } from './draw.ts';

/** Guns lie on their side and point right. All of them were dug up and mended. */
export function paintGun(ctx: Ctx, col: number): void {
  const wood = (l: Ctx) => linear(l, 0, 36, 0, 66, '#8a5f42', '#4b3029', '#231719');
  const iron = (l: Ctx, y0: number, y1: number) => linear(l, 0, y0, 0, y1, '#a9b6c8', '#59657c', '#262d3f');
  const wrap = (l: Ctx, x: number, y: number, h: number) => {
    l.strokeStyle = '#d2c5a6';
    l.lineWidth = 2.4;
    for (const k of [0, 5, 10]) {
      l.beginPath();
      l.moveTo(x + k, y);
      l.lineTo(x + k + 2, y + h);
      l.stroke();
    }
  };
  lit(ctx, 'rgba(226,238,250,0.85)', 1.5, 2, (l) => {
    if (col === 0) {
      l.fillStyle = wood(l);
      limb(l, 58, 38, 48, 44, 42, 62, 13, 15);
      l.fillStyle = bone(l, 50, 28, 110, 44);
      limb(l, 54, 37, 80, 33, 108, 35, 14, 9);
      ellipse(l, 109, 31, 6, 5);
      ellipse(l, 109, 38, 6, 5);
      l.fillStyle = iron(l, 22, 36);
      limb(l, 60, 32, 56, 26, 64, 22, 6, 4);
      wrap(l, 72, 29, 11);
    } else if (col === 1) {
      l.fillStyle = wood(l);
      limb(l, 50, 38, 34, 42, 18, 52, 15, 20);
      l.fillStyle = iron(l, 26, 44);
      limb(l, 50, 32, 84, 31, 116, 30, 10, 11);
      limb(l, 50, 40, 84, 40, 116, 40, 10, 11);
      l.fillStyle = wood(l);
      limb(l, 66, 44, 78, 46, 90, 44, 9, 8);
      wrap(l, 98, 25, 20);
    } else if (col === 2) {
      l.fillStyle = wood(l);
      limb(l, 46, 42, 40, 50, 36, 62, 12, 13);
      limb(l, 44, 34, 28, 36, 14, 42, 9, 14);
      l.fillStyle = iron(l, 24, 46);
      l.beginPath();
      l.roundRect(42, 26, 40, 20, 6);
      l.fill();
      limb(l, 80, 34, 104, 34, 126, 34, 8, 7);
      l.fillStyle = linear(l, 0, 44, 0, 70, '#d8a24a', '#7a4a22');
      ellipse(l, 64, 54, 13, 13);
      l.fillStyle = '#2a1d1c';
      for (let i = 0; i < 6; i++) ellipse(l, 64 + Math.cos((i / 6) * TAU) * 7.5, 54 + Math.sin((i / 6) * TAU) * 7.5, 2, 2);
    } else if (col === 4) {
      // The Vow: a crook of root and antler, bound where his hand was.
      l.fillStyle = linear(l, 0, 30, 0, 60, '#6f7f5e', '#3c4a3b', '#182019');
      limb(l, 6, 50, 50, 40, 104, 42, 7, 9);
      l.fillStyle = bone(l, 96, 10, 138, 64);
      limb(l, 100, 42, 134, 44, 132, 20, 9, 6);
      limb(l, 132, 20, 126, 8, 112, 16, 6, 3.5);
      for (const [x, y, tx, ty] of [[118, 42, 126, 60], [130, 34, 140, 30], [108, 42, 108, 26]]) limb(l, x, y, (x + tx) / 2 + 2, (y + ty) / 2, tx, ty, 5.5, 2.6);
      wrap(l, 38, 37, 13);
      wrap(l, 88, 35, 13);
      l.fillStyle = 'rgba(104,170,110,0.85)';
      for (const [x, y] of [[62, 38], [72, 45], [22, 45], [98, 38]]) ellipse(l, x, y, 4.6, 2.6, 0.5);
    } else if (col === 5) {
      // Vigil: a reliquary with a handle. One eye, and what is left of two wings.
      l.fillStyle = wood(l);
      limb(l, 52, 42, 44, 48, 38, 64, 12, 13);
      l.fillStyle = bone(l, 46, 8, 100, 40);
      for (const s of [0, 1, 2]) {
        blade(l, 66 - s * 4, 32, 50 - s * 6, 20 - s, 40 - s * 8, 8 + s * 9, 9);
        blade(l, 66 - s * 4, 46, 58 - s * 5, 58, 54 - s * 7, 70 - s * 4, 7);
      }
      l.fillStyle = iron(l, 18, 62);
      ellipse(l, 84, 40, 24, 22);
      limb(l, 100, 40, 112, 40, 120, 40, 15, 12);
      l.fillStyle = VOID;
      ellipse(l, 84, 40, 17, 15);
    } else if (col === 6) {
      // The Due: one pan of the scales, held by its chains.
      l.strokeStyle = '#a9b6c8';
      l.lineWidth = 2.6;
      l.setLineDash([5, 3]);
      for (const y of [16, 42, 66]) {
        l.beginPath();
        l.moveTo(44, 44);
        l.quadraticCurveTo(62, (y + 44) / 2, 86, y);
        l.stroke();
      }
      l.setLineDash([]);
      l.fillStyle = linear(l, 70, 10, 120, 70, '#d9a765', '#8a5a35', '#3c2420');
      ellipse(l, 94, 42, 19, 32);
      l.fillStyle = linear(l, 82, 20, 108, 60, '#3c2420', '#7d4f30');
      ellipse(l, 98, 42, 13, 25);
      l.fillStyle = bone(l, 36, 38, 52, 50);
      ellipse(l, 44, 44, 7, 7);
    } else if (col === 7) {
      // The Halter: bridle straps around a small horse skull, with a coil to hold.
      l.strokeStyle = '#7a5a42';
      l.lineWidth = 5;
      for (const r of [15, 10]) {
        l.beginPath();
        l.ellipse(34, 48, r, r * 0.86, 0.3, 0, TAU);
        l.stroke();
      }
      l.fillStyle = '#7a5a42';
      limb(l, 44, 40, 58, 28, 74, 30, 6, 5);
      l.fillStyle = bone(l, 66, 14, 134, 62);
      ellipse(l, 82, 34, 16, 14);
      limb(l, 88, 36, 106, 42, 126, 50, 21, 13);
      for (const s of [0, 1]) blade(l, 74 + s * 8, 24, 70 + s * 8, 12, 75 + s * 8, 5, 7);
      l.fillStyle = VOID;
      ellipse(l, 87, 33, 5, 4.6);
      ellipse(l, 126, 48, 3, 2.4);
      l.fillStyle = '#5b4335';
      limb(l, 102, 30, 100, 42, 98, 54, 5, 5);
      limb(l, 72, 26, 90, 48, 100, 50, 4.4, 4.4);
      l.fillStyle = iron(l, 44, 62);
      ellipse(l, 99, 53, 5, 5);
    } else if (col === 9) {
      // The Last Wire: a telephone, and the wall it came off.
      l.fillStyle = linear(l, 40, 20, 110, 66, '#7d879a', '#343c50', '#10141f');
      limb(l, 34, 60, 40, 44, 58, 40, 15, 14);
      limb(l, 50, 38, 80, 34, 108, 38, 20, 13);
      l.fillStyle = bone(l, 44, 14, 96, 34);
      limb(l, 46, 26, 68, 12, 92, 24, 9, 9);
      ellipse(l, 45, 29, 9, 8);
      ellipse(l, 93, 28, 9, 8);
      l.strokeStyle = '#12161f';
      l.lineWidth = 3.4;
      l.beginPath();
      l.moveTo(45, 34);
      for (let i = 0; i < 9; i++) l.quadraticCurveTo(40 + i * 7, i % 2 ? 62 : 48, 44 + i * 7, 55);
      l.stroke();
      l.fillStyle = iron(l, 28, 50);
      for (const s of [-1, 1]) limb(l, 106, 38 + s * 5, 118, 38 + s * 9, 128, 38 + s * 5, 5, 3);
    } else if (col === 8) {
      // The Kettle: small, black, and too heavy for its size.
      l.strokeStyle = '#8d8468';
      l.lineWidth = 4;
      l.beginPath();
      l.arc(74, 30, 25, Math.PI * 1.08, -0.08);
      l.stroke();
      l.fillStyle = linear(l, 50, 24, 104, 74, '#7d8798', '#38404f', '#12161f');
      ellipse(l, 74, 50, 32, 24);
      limb(l, 46, 34, 74, 38, 102, 34, 9, 9);
      for (const s of [-1, 1]) limb(l, 74 + s * 18, 68, 74 + s * 19, 73, 74 + s * 21, 77, 7, 5);
    } else {
      l.fillStyle = wood(l);
      limb(l, 42, 42, 32, 50, 28, 66, 16, 18);
      l.fillStyle = iron(l, 16, 54);
      limb(l, 42, 36, 80, 34, 112, 34, 30, 25);
      ellipse(l, 118, 34, 9, 19);
      l.fillStyle = bone(l, 48, 14, 80, 44);
      ellipse(l, 62, 29, 14, 13);
      limb(l, 65, 36, 70, 40, 76, 42, 14, 9);
      sockets(l, [[60, 29, 3.6, 4.2], [70, 30, 3.2, 4]]);
    }
  }, 0.6);
  if (col === 7) glow(ctx, 87, 33, 13, rgb(ACCENT.wanderer), 1);
  if (col === 9) {
    glow(ctx, 128, 38, 24, rgb(ACCENT.wanderer), 1);
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(127, 33);
    for (const [x, y] of [[131, 36], [126, 39], [130, 43]]) ctx.lineTo(x, y);
    ctx.stroke();
  }
  if (col === 8) {
    glow(ctx, 74, 30, 34, rgb(ACCENT.wanderer), 0.7);
    ctx.fillStyle = '#ffe2a0';
    ellipse(ctx, 74, 32, 23, 4.5);
    for (const [x, y, r] of [[62, 24, 3], [78, 19, 2.4], [86, 26, 3.4]]) ellipse(ctx, x, y, r, r);
  }
  if (col === 5) watchfulEye(ctx, 84, 40, 1.15, 1);
  if (col === 3) for (const x of [60, 70]) glow(ctx, x, 30, 10, rgb(ACCENT.wanderer), 0.9);
}

function watchfulEye(ctx: Ctx, x: number, y: number, k: number, open: number): void {
  glow(ctx, x, y, 22 * k, rgb(ACCENT.wanderer), 0.8);
  ctx.fillStyle = '#fff6dc';
  ellipse(ctx, x, y, 12 * k, 9 * k * open);
  ctx.fillStyle = '#d98232';
  ellipse(ctx, x + 2 * k, y, 6 * k, 7 * k * open);
  ctx.fillStyle = VOID;
  ellipse(ctx, x + 3 * k, y, 2.2 * k, 6 * k * open);
}

/** What the relics let go of: an eye with a short tail, and the spinning pan. Both keep the fire of the wanderer. */
export function paintCast(ctx: Ctx, col: number, row: number): void {
  if (row === 0) {
    ctx.fillStyle = linear(ctx, 2, 0, 34, 0, 'rgba(255,226,160,0)', 'rgba(255,226,160,0.85)');
    for (const s of [-1, 0, 1]) limb(ctx, 6 + Math.abs(s) * 6, 32 + s * 9 + Math.sin(col * 1.6 + s) * 4, 18, 32 + s * 6, 32, 32 + s * 3, 1.5, 7);
    watchfulEye(ctx, 40, 32, 1, [1, 0.9, 0.45, 0.9][col]);
    return;
  }
  if (row === 2) {
    const a = (col / 4) * TAU;
    glow(ctx, 32, 32, 31, rgb(ACCENT.wanderer), 0.7);
    ctx.fillStyle = 'rgba(255,226,160,0.9)';
    for (const k of [0, 1, 2]) ellipse(ctx, 32 + Math.cos(a + k * 2.1) * 22, 32 + Math.sin(a + k * 2.1) * 22, 3.4, 3.4);
    lit(ctx, 'rgba(255,240,206,0.95)', 1.5, 2, (l) => {
      l.translate(32, 32);
      l.rotate(a);
      l.fillStyle = linear(l, -16, -16, 16, 16, '#7d8798', '#38404f', '#12161f');
      ellipse(l, 0, 2, 17, 14);
      l.fillStyle = '#ffe2a0';
      ellipse(l, 0, -9, 12, 3.4);
    }, 0.4);
    return;
  }
  glow(ctx, 32, 32, 31, rgb(ACCENT.wanderer), 0.55);
  lit(ctx, 'rgba(255,240,206,0.95)', 1.5, 2, (l) => {
    l.fillStyle = linear(l, 12, 12, 52, 52, '#e4b26c', '#91603a', '#43291f');
    ellipse(l, 32, 32, 25, 25);
    l.fillStyle = linear(l, 16, 16, 48, 48, '#472b20', '#8a5a35');
    ellipse(l, 32, 32, 16, 16);
    l.fillStyle = '#ffe2a0';
    const a = (col / 4) * TAU;
    for (const k of [0, 1, 2]) ellipse(l, 32 + Math.cos(a / 3 + (k * TAU) / 3) * 21, 32 + Math.sin(a / 3 + (k * TAU) / 3) * 21, 2.6, 2.6);
  }, 0.4);
}

export function paintBullet(ctx: Ctx, col: number): void {
  glow(ctx, 46, 16, 15 + col, '255,255,255', 0.8);
  ctx.fillStyle = linear(ctx, 4, 0, 52, 0, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.7)', '#ffffff');
  limb(ctx, 8 + col * 4, 16, 28, 16 + (col - 1), 48, 16, 1.5, 7);
}
