import { VOID } from '../../src/palette.ts';
import { TAU, ellipse, glow, limb, linear, lit, plant, rngFor, type Ctx } from './draw.ts';
import type { Rng } from '../../src/world/rng.ts';

const NEON = '255,90,210';
/** Each sign burns in one colour. */
const TUBES = ['255,90,210', '92,196,255', '255,150,90', '190,130,255'];
const iron = (l: Ctx, y0: number, y1: number) => linear(l, 0, y0, 0, y1, '#7d879a', '#3a4258', '#121622');
const straight = (l: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => limb(l, x0, y0, (x0 + x1) / 2 + 1, (y0 + y1) / 2, x1, y1, w0, w1);

/** A cable that sags between two points. */
function cable(l: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number, width: number): void {
  l.lineWidth = width;
  l.beginPath();
  l.moveTo(x0, y0);
  l.bezierCurveTo(x0 + (x1 - x0) * 0.2, y0 + sag, x0 + (x1 - x0) * 0.8, y1 + sag, x1, y1);
  l.stroke();
}

/** A letter of a script that nobody reads any more. */
function glyph(ctx: Ctx, x: number, y: number, size: number, rng: Rng): void {
  const at = (u: number, v: number): [number, number] => [x + u * size, y + v * size];
  const line = (...points: [number, number][]) => {
    ctx.beginPath();
    points.forEach(([u, v], i) => (i ? ctx.lineTo(...at(u, v)) : ctx.moveTo(...at(u, v))));
    ctx.stroke();
  };
  const strokes: [number, number][][] = [
    [[-0.4, -0.4], [0.4, -0.4]], [[0, -0.5], [0, 0.45]], [[-0.4, 0], [0.4, 0]], [[-0.38, -0.4], [-0.38, 0.4]], [[0.38, -0.4], [0.38, 0.3], [0.2, 0.42]],
    [[-0.1, 0], [-0.4, 0.45]], [[0.1, 0], [0.42, 0.42]], [[-0.3, 0.42], [0.35, 0.42]],
  ];
  for (let i = 0; i < 4; i++) line(...strokes.splice(Math.floor(rng() * strokes.length), 1)[0]);
}

function tube(ctx: Ctx, colour: string, width: number, draw: () => void): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(${colour},0.55)`;
  ctx.lineWidth = width * 3.4;
  ctx.filter = 'blur(4px)';
  draw();
  ctx.filter = 'none';
  ctx.strokeStyle = `rgb(${colour})`;
  ctx.lineWidth = width * 1.4;
  draw();
  ctx.strokeStyle = 'rgba(255,240,250,0.95)';
  ctx.lineWidth = width * 0.55;
  draw();
  ctx.restore();
}

/** Signs that outlived their shops. */
export function paintSign(ctx: Ctx, col: number): void {
  const rng = rngFor('sign', col + 3);
  const colour = TUBES[col];
  const lean = [-0.07, 0.05, 0.12, -0.03][col];
  const [w, h, top] = [[58, 112, 34], [104, 58, 52], [48, 128, 26], [88, 84, 44]][col];
  const place = (c: Ctx, draw: () => void) => {
    c.save();
    c.translate(80, 212);
    c.rotate(lean);
    c.translate(-80, -212);
    draw();
    c.restore();
  };
  glow(ctx, 80 + lean * 100, top + h / 2, 78, colour, 0.42);
  lit(ctx, 'rgba(190,204,236,0.75)', 2, 3, (l) => place(l, () => {
    l.fillStyle = iron(l, top, 212);
    for (const s of w > 80 ? [-1, 1] : [0]) straight(l, 80 + s * w * 0.32, top + h - 4, 80 + s * w * 0.32, 211, 9, 11);
    l.fillStyle = linear(l, 80 - w / 2, top, 80 + w / 2, top + h, '#434b66', '#1b2136', '#0a0d18');
    l.beginPath();
    l.roundRect(80 - w / 2, top, w, h, 7);
    l.fill();
    l.fillStyle = '#070912';
    l.beginPath();
    l.roundRect(80 - w / 2 + 6, top + 6, w - 12, h - 12, 4);
    l.fill();
    l.strokeStyle = '#0c101b';
    cable(l, 80 + w / 2 - 6, top + 12, 80 + w * 0.3, 210, 46, 4);
    cable(l, 80 - w / 2 + 6, top + h * 0.6, 80 - w * 0.2, 209, 30, 3.4);
    l.fillStyle = '#4b505e';
    for (let i = 0; i < 8; i++) ellipse(l, 44 + rng() * 74, 207 + rng() * 5, 5 + rng() * 7, 3.4);
  }));
  place(ctx, () => {
    const cols = w > 80 ? (h > 70 ? 2 : 3) : 1;
    const rows = Math.round((h - 12) / ((w - 14) / cols));
    const size = Math.min((w - 18) / cols, (h - 16) / rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const seed = rng();
      const dead = r * cols + c === (col * 2 + 1) % (rows * cols) && rows * cols > 1;
      const x = 80 + (c - (cols - 1) / 2) * size;
      const y = top + h / 2 + (r - (rows - 1) / 2) * size;
      const draw = () => glyph(ctx, x, y, size * 0.72, rngFor(`glyph${col}${r}${c}`, Math.floor(seed * 99)));
      if (!dead) tube(ctx, colour, 2.4, draw);
      else {
        // One letter has always just gone out.
        ctx.strokeStyle = 'rgba(120,130,160,0.4)';
        ctx.lineWidth = 2.4;
        draw();
      }
    }
  });
  plant(ctx, 214, 6);
}

/** Flats piled on flats. The wiring came first, and the people were fitted in after. */
export function paintBlock(ctx: Ctx, col: number): void {
  const rng = rngFor('block', col + 1);
  const ground = 392;
  const boxes = [
    [[92, 262, 264, 132], [118, 150, 196, 116], [168, 62, 150, 92]],
    [[104, 246, 240, 148], [92, 136, 170, 114], [196, 88, 148, 162]],
    [[76, 278, 296, 116], [96, 176, 158, 106], [232, 132, 146, 150], [118, 88, 122, 92]],
  ][col];
  const tint = TUBES[[0, 1, 3][col]];
  const windows: { x: number; y: number }[] = [];
  lit(ctx, 'rgba(178,192,232,0.75)', 3, 4, (l) => {
    for (const [i, [x, y, w, h]] of boxes.entries()) {
      l.fillStyle = linear(l, x, y, x + w, y + h, ['#5d6480', '#565078', '#4b566e'][i % 3], '#262a42', '#0d101d');
      l.beginPath();
      l.moveTo(x + 3, y + 4);
      l.quadraticCurveTo(x + w / 2, y - 3, x + w - 2, y + 3);
      l.quadraticCurveTo(x + w + 3, y + h / 2, x + w - 1, y + h);
      l.lineTo(x + 1, y + h);
      l.quadraticCurveTo(x - 3, y + h / 2, x + 3, y + 4);
      l.fill();
      l.fillStyle = '#151827';
      straight(l, x - 5, y + 5, x + w + 5, y + 4, 9, 9);
      for (let k = 0; k < w / 15; k++) if (rng() < 0.5) straight(l, x + 8 + k * 15, y + 14, x + 8 + k * 15, y + h - 6, 1.8, 1.8);
      if (i === 0) continue;
      for (let k = 0; k < Math.floor(w / 52); k++) windows.push({ x: x + 34 + k * 50, y: y + 44 + (rng() - 0.5) * 8 });
    }
    windows.push({ x: boxes[0][0] + 44, y: 318 }, { x: boxes[0][0] + boxes[0][2] - 46, y: 318 });
    for (const { x, y } of windows) {
      l.fillStyle = '#6f7690';
      l.beginPath();
      l.roundRect(x - 18, y - 20, 36, 40, 4);
      l.fill();
      l.fillStyle = VOID;
      l.beginPath();
      l.roundRect(x - 14, y - 16, 28, 32, 3);
      l.fill();
    }
    for (let i = 0; i < 4; i++) {
      const [x, y, w, h] = boxes[1 + (i % (boxes.length - 1))];
      const ax = i % 2 ? x + w - 4 : x - 16;
      const ay = y + 26 + rng() * (h - 60);
      l.fillStyle = iron(l, ay, ay + 24);
      l.beginPath();
      l.roundRect(ax, ay, 22, 21, 3);
      l.fill();
      l.fillStyle = '#10131f';
      ellipse(l, ax + 11, ay + 10.5, 7, 7);
    }
    l.strokeStyle = '#0a0d17';
    for (let i = 0; i < 7; i++) cable(l, 80 + rng() * 60, 90 + rng() * 170, 300 + rng() * 70, 110 + rng() * 200, 26 + rng() * 36, 2.4 + rng() * 2);
    const roof = boxes[boxes.length - 1];
    l.fillStyle = iron(l, 20, roof[1]);
    straight(l, roof[0] + 34, roof[1] + 4, roof[0] + 32, roof[1] - 46, 5, 3);
    for (const k of [0, 1, 2]) straight(l, roof[0] + 20 + k * 3, roof[1] - 42 + k * 11, roof[0] + 46 - k * 3, roof[1] - 43 + k * 11, 2.6, 2.6);
    l.beginPath();
    l.roundRect(roof[0] + 76, roof[1] - 26, 42, 30, 6);
    l.fill();
    l.fillStyle = linear(l, 0, 318, 0, ground, '#5b5f78', '#191c2b');
    l.beginPath();
    l.roundRect(193, 322, 62, 72, 5);
    l.fill();
    l.fillStyle = '#0f1220';
    for (let k = 0; k < 7; k++) straight(l, 199, 334 + k * 8.6, 249, 334 + k * 8.6, 2.6, 2.6);
  });
  const lamp = windows[windows.length - 1 - (col % 2)];
  glow(ctx, lamp.x, lamp.y, 70, '255,178,96', 0.7);
  ctx.fillStyle = linear(ctx, 0, lamp.y - 16, 0, lamp.y + 16, 'rgba(255,214,140,0.95)', 'rgba(240,134,60,0.9)');
  ctx.fillRect(lamp.x - 13, lamp.y - 15, 26, 30);
  ctx.fillStyle = 'rgba(50,20,18,0.75)';
  ellipse(ctx, lamp.x + 2, lamp.y + 1, 5, 7);
  ellipse(ctx, lamp.x + 2, lamp.y + 14, 9, 8);
  // One tall sign down the side, in the colour of the block.
  const [bx, by, bw] = boxes[1];
  const sx = col === 1 ? bx + 22 : bx + bw - 20;
  ctx.fillStyle = 'rgba(6,8,16,0.92)';
  ctx.beginPath();
  ctx.roundRect(sx - 17, by + 14, 34, 118, 5);
  ctx.fill();
  glow(ctx, sx, by + 72, 86, tint, 0.45);
  for (let i = 0; i < 4; i++) tube(ctx, tint, 2.2, () => glyph(ctx, sx, by + 32 + i * 27, 19, rngFor('blockglyph', col * 9 + i)));
  tube(ctx, tint, 1.7, () => { ctx.beginPath(); ctx.moveTo(196, 316); ctx.lineTo(252, 316); ctx.stroke(); });
  plant(ctx, ground + 4, 6);
}

/** The Tower That Still Calls: a mast with one screen left, and a face on it that has not noticed. */
export function callingTower(ctx: Ctx): void {
  const rng = rngFor('tower', 2);
  lit(ctx, 'rgba(186,198,236,0.8)', 3, 4, (l) => {
    l.fillStyle = iron(l, 40, 540);
    const half = (y: number) => 10 + (y - 40) * 0.24;
    for (const s of [-1, 1]) straight(l, 256 + s * 10, 44, 256 + s * half(540), 538, 11, 17);
    for (let i = 0; i < 9; i++) {
      const [a, b] = [70 + i * 52, 122 + i * 52];
      straight(l, 256 - half(a), a, 256 + half(b), b, 6, 6);
      straight(l, 256 + half(a), a, 256 - half(b), b, 6, 6);
      straight(l, 256 - half(a), a, 256 + half(a), a, 7, 7);
    }
    straight(l, 256, 50, 258, 12, 6, 3);
    for (const [x, y, r, s] of [[176, 128, 36, -1], [340, 96, 28, 1], [354, 420, 42, 1]]) {
      l.fillStyle = iron(l, y - r, y + r);
      straight(l, 256 + s * 20, y + 16, x, y, 9, 9);
      l.beginPath();
      l.ellipse(x, y, r, r * 0.72, s * -0.5, 0, TAU);
      l.fill();
      l.fillStyle = '#10131f';
      l.beginPath();
      l.ellipse(x + s * 5, y - 3, r * 0.76, r * 0.5, s * -0.5, 0, TAU);
      l.fill();
      l.fillStyle = '#9aa2b8';
      straight(l, x + s * 5, y - 3, x + s * r * 0.8, y - r * 0.5, 4, 3);
    }
    l.fillStyle = linear(l, 120, 190, 392, 392, '#4e566e', '#1d2236', '#090c16');
    l.beginPath();
    l.moveTo(116, 200);
    l.lineTo(386, 184);
    l.lineTo(396, 386);
    l.lineTo(126, 396);
    l.closePath();
    l.fill();
    l.fillStyle = '#05060d';
    l.beginPath();
    l.moveTo(130, 213);
    l.lineTo(373, 198);
    l.lineTo(382, 373);
    l.lineTo(139, 382);
    l.closePath();
    l.fill();
    l.strokeStyle = '#0a0d17';
    for (let i = 0; i < 11; i++) cable(l, 150 + rng() * 220, 386, 40 + i * 43 + rng() * 14, 538, 30 + rng() * 60, 4 + rng() * 4);
    l.fillStyle = linear(l, 0, 500, 0, 546, '#565c74', '#171a28');
    for (let i = 0; i < 26; i++) ellipse(l, 70 + rng() * 372, 528 + rng() * 14, 12 + rng() * 22, 6 + rng() * 6);
  });
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(130, 213);
  ctx.lineTo(373, 198);
  ctx.lineTo(382, 373);
  ctx.lineTo(139, 382);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = linear(ctx, 0, 200, 0, 384, 'rgba(120,34,110,0.75)', 'rgba(50,14,66,0.9)');
  ctx.fillRect(120, 190, 270, 200);
  ctx.fillStyle = `rgba(${NEON},0.92)`;
  ellipse(ctx, 256, 272, 52, 56);
  limb(ctx, 256, 300, 257, 326, 258, 350, 66, 48);
  ctx.fillStyle = '#1b0820';
  ellipse(ctx, 236, 276, 14, 16);
  ellipse(ctx, 277, 275, 14, 16);
  ellipse(ctx, 257, 338, 19, 18);
  ctx.fillStyle = 'rgba(8,3,14,0.5)';
  for (let y = 194; y < 390; y += 6) ctx.fillRect(120, y, 270, 2.4);
  ctx.fillStyle = 'rgba(255,190,240,0.35)';
  for (const [y, h, dx] of [[246, 7, 16], [318, 5, -20], [360, 8, 10]]) ctx.fillRect(170 + dx, y, 170, h);
  // A dead corner, where someone threw a stone.
  ctx.fillStyle = '#05060d';
  ctx.beginPath();
  ctx.moveTo(382, 198);
  for (const [x, y] of [[318, 202], [336, 224], [326, 238], [352, 246], [346, 268], [384, 282]]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.restore();
  glow(ctx, 256, 288, 210, NEON, 0.34);
  glow(ctx, 258, 14, 34, NEON, 1);
}
