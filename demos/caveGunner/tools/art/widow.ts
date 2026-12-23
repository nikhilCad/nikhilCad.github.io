import { ACCENT, FLESH, rgb, VOID } from '../../src/palette.ts';
import { RIM, bone, hem, sockets } from './creature.ts';
import { TAU, blade, crease, ellipse, glow, limb, linear, lit, rope, shape, type Ctx, type Point } from './draw.ts';

const FIRE = '255,160,80';
const LANTERNS: Point[] = [[52, 118], [334, 104]];

/** The Obol Widow: she sells what the drowned were buried with, and wears their fare on her eyes. A hill of a hood, under everything she could carry. */
export function paintKeeper(ctx: Ctx, col: number, row: number): void {
  const p = (col / 8) * TAU;
  const beat = Math.sin((col / 7) * Math.PI);
  const pleased = row === 1 ? beat : 0;
  const sour = row === 2 ? beat : 0;
  const bob = Math.sin(p) * 2.5 - pleased * 6 + sour * 6;
  const hx = 188 + sour * Math.sin(p * 3) * 8 + pleased * 5;
  const hy = 142 + bob;
  const swing = (k: number) => Math.sin(p + k) * 3;

  // The pack on her back: one pole, and the dead's belongings tied to it.
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, 0, 40, 0, 120, '#6d5342', '#2b1f20');
    rope(l, [[44, 74 + bob * 0.5], [116, 56 + bob], [196, 52 + bob], [280, 48 + bob], [344, 60 + bob * 0.5]], 11, 9);
    l.fillStyle = linear(l, 100, 10, 290, 130, '#6a5a4c', '#3a2f30', '#171318');
    shape(l, 190, 74 + bob, [[-74, 30], [-78, -14], [-46, -46], [-6, -54], [40, -50], [74, -22], [80, 26], [30, 50], [-36, 48]]);
    for (const k of [-1, 0, 1]) crease(l, 3, 190 + k * 34, 74 + bob, [-6, -44 + Math.abs(k) * 12], [4, -14], [-3, 22]);
    // A sword, a crutch and an oar stick out.
    l.fillStyle = bone(l, 250, 0, 300, 60);
    blade(l, 246, 60 + bob, 266, 34 + bob, 286, 8 + bob, 13);
    l.fillStyle = '#7a5a42';
    limb(l, 238, 48 + bob, 248, 56 + bob, 258, 62 + bob, 6, 6);
    limb(l, 128, 62 + bob, 114, 42 + bob, 102, 24 + bob, 7, 6);
    limb(l, 88, 30 + bob, 102, 22 + bob, 117, 18 + bob, 6, 6);
    // Boots, a kettle and keys hang from the pole.
    l.strokeStyle = '#8d8468';
    l.lineWidth = 2.4;
    for (const [x, y, n] of [[84, 66, 24], [300, 52, 26], [112, 58, 16]]) {
      l.beginPath();
      l.moveTo(x, y + bob);
      l.lineTo(x + swing(x), y + n + bob);
      l.stroke();
    }
    l.fillStyle = linear(l, 70, 80, 100, 130, '#5d4538', '#231a1c');
    shape(l, 84 + swing(84), 90 + bob, [[-8, 0], [6, 0], [7, 18], [20, 26], [19, 33], [-8, 33]]);
    l.fillStyle = linear(l, 286, 76, 318, 110, '#7d8798', '#232a39');
    ellipse(l, 300 + swing(300), 92 + bob, 15, 13);
    limb(l, 312 + swing(300), 92 + bob, 320 + swing(300), 88 + bob, 324 + swing(300), 80 + bob, 6, 4);
  });

  for (const [i, [x, y]] of LANTERNS.entries()) {
    const at = x + Math.sin(p + i * 2) * 3;
    const from = i ? 60 : 74;
    glow(ctx, at, y, 56, FIRE, 0.7 + Math.sin(p * 2 + i) * 0.08);
    lit(ctx, 'rgba(255,226,170,0.9)', 1.5, 2, (l) => {
      l.fillStyle = '#2b2422';
      limb(l, x + (i ? 8 : -6), from + bob * 0.5, x, y - 34, at, y - 24, 2.8, 2.8);
      shape(l, at, y - 18, [[-15, 4], [-7, -7], [7, -7], [15, 4], [0, 7]]);
      ellipse(l, at, y + 19, 13, 5);
      l.fillStyle = linear(l, 0, y - 16, 0, y + 18, '#ffdc92', '#ff9a4a', '#a8452f');
      shape(l, at, y, [[-10, -14], [10, -14], [15, 2], [9, 16], [-9, 16], [-15, 2]]);
      l.fillStyle = '#2b2422';
      for (const k of [-1, 1]) limb(l, at + k * 5, y - 14, at + k * 8, y, at + k * 4, y + 16, 2.4, 2.4);
    }, 0.4);
    ctx.fillStyle = '#fff4d2';
    ellipse(ctx, at, y + 4, 4.4, 8 + Math.sin(p * 2 + i) * 1.4);
  }

  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, 80, 90, 290, 280, '#57536f', '#2a2a42', '#0d0e1a');
    shape(l, 190, bob * 0.6, [[-92, 252], [-88, 204], [-66, 168], [-38, 150], [40, 150], [68, 168], [90, 204], [94, 252], [0, 262]]);
    for (const s of [-1, 1]) for (const k of [1, 2, 3]) crease(l, 3, 190, bob * 0.6, [s * 16 * k, 182 + k * 5], [s * 21 * k, 212], [s * 24 * k, 250]);
  });
  // The hood falls forward like a wilted bell. Its tip is weighed down by one more coin.
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, hx - 60, hy - 90, hx + 60, hy + 60, '#7a7494', '#3b3956', '#151524');
    shape(l, hx, hy, [[-22, -74], [14, -84], [48, -66], [72, -62], [84, -46], [62, -44], [58, -16], [70, 26], [60, 54], [34, 42], [18, 62], [-2, 48], [-24, 64], [-40, 44], [-64, 52], [-68, 22], [-58, -22], [-46, -54]]);
    crease(l, 3, hx, hy, [-10, -74], [16, -66], [46, -52]);
    crease(l, 3, hx, hy, [-48, -40], [-56, -4], [-58, 34]);
    crease(l, 3, hx, hy, [50, -20], [58, 10], [52, 40]);
    l.fillStyle = VOID;
    shape(l, hx, hy, [[-8, -46], [22, -42], [42, -16], [42, 16], [22, 38], [-10, 40], [-36, 20], [-42, -12], [-30, -36]]);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = bone(l, hx - 26, hy - 34, hx + 30, hy + 40);
    shape(l, hx, hy, [[0, -34], [24, -28], [33, -6], [26, 10], [15, 20], [11, 40], [0, 45 - sour * 3], [-11, 40], [-15, 20], [-26, 10], [-33, -6], [-24, -28]]);
    crease(l, 2, hx, hy, [6, -33], [2, -24], [8, -18]);
    sockets(l, [[hx - 2.5, hy + 13, 2.2, 5], [hx + 3, hy + 13, 2.2, 5]]);
    const curve = pleased * 8 - sour * 7 + 1;
    crease(l, 2.8, hx, hy + 29, [-11, -curve * 0.5], [0, curve * 0.6], [11, -curve * 0.5]);
    for (const k of [-6, 0, 6]) crease(l, 1.5, hx + k, hy + 28, [0, -2], [0, 5]);
  });
  // Coins far too large for the sockets.
  for (const s of [-1, 1]) {
    const [x, y] = [hx + s * 15, hy - 6 - pleased * 2];
    glow(ctx, x, y, 30 + pleased * 14, rgb(ACCENT.gold), 0.5 + pleased * 0.4 - sour * 0.3);
    lit(ctx, 'rgba(255,250,220,0.95)', 1.2, 1.8, (l) => {
      l.fillStyle = linear(l, x - 13, y - 13, x + 13, y + 13, '#ffe9a6', '#d99a3a', '#7d4a1e');
      ellipse(l, x, y, 14, 14 * (1 - sour * 0.55), s * sour * 0.4);
      l.strokeStyle = 'rgba(110,60,20,0.8)';
      l.lineWidth = 1.8;
      l.beginPath();
      l.ellipse(x, y, 9.4, 9.4 * (1 - sour * 0.55), s * sour * 0.4, 0, TAU);
      l.stroke();
    }, 0.4);
  }
  lit(ctx, 'rgba(255,250,220,0.95)', 1, 1.4, (l) => {
    l.fillStyle = linear(l, hx + 76, hy - 44, hx + 92, hy - 26, '#ffe9a6', '#a8702c');
    ellipse(l, hx + 84 + swing(1) * 0.6, hy - 36, 7, 7.6);
  }, 0.4);

  // Her counter is a coffin lid on two stones.
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, 0, 250, 0, 290, '#5d6b82', '#1a2030');
    shape(l, 96, 268, [[-22, 16], [-20, -10], [0, -16], [22, -10], [24, 16], [0, 19]]);
    shape(l, 286, 268, [[-24, 16], [-20, -12], [2, -16], [20, -8], [22, 16], [0, 19]]);
    l.fillStyle = linear(l, 0, 220, 0, 262, '#9a7452', '#553b30', '#231919');
    l.beginPath();
    l.moveTo(40, 230);
    l.quadraticCurveTo(66, 219, 92, 217);
    l.lineTo(316, 221);
    l.quadraticCurveTo(342, 226, 350, 234);
    l.lineTo(346, 252);
    l.quadraticCurveTo(190, 262, 46, 252);
    l.closePath();
    l.fill();
    crease(l, 3, 0, 0, [44, 238], [190, 243], [348, 240]);
    for (const x of [74, 150, 238, 312]) crease(l, 2, x, 246, [-14, 0], [0, 2], [12, 0]);
    l.fillStyle = linear(l, 0, 222, 0, 286, '#6f3f52', '#3a2136', '#160e1a');
    shape(l, 190, 0, [[-46, 226], [44, 226], [48, 250], ...hem(46, -42, 276, 4, 16, p, 2), [-49, 262], [-48, 244]]);
    l.fillStyle = bone(l, 176, 232, 204, 262);
    ellipse(l, 190, 245, 10, 10);
    limb(l, 190, 250, 190, 254, 190, 258, 10, 7);
    sockets(l, [[186, 246, 2.6, 3.4], [194, 246, 2.6, 3.4]]);
  });
  // Arms like the legs of a spider, folded over her goods.
  lit(ctx, RIM, 2, 3, (l) => {
    for (const s of [-1, 1]) {
      const lift = pleased * (s > 0 ? 40 : 6) + sour * (s < 0 ? 10 : 0);
      const drum = sour ? Math.max(0, Math.sin(p * 4)) * 5 : 0;
      const wrist: Point = [190 + s * 74, 222 - lift];
      l.fillStyle = linear(l, 0, 150, 0, 230, FLESH[0], FLESH[1]);
      rope(l, [[190 + s * 62, 182 + bob], [190 + s * 122, 166 + bob - lift * 0.4], [190 + s * 118, 190 - lift * 0.6], wrist], 22, 10);
      l.fillStyle = bone(l, wrist[0] - 20, wrist[1] - 10, wrist[0] + 20, wrist[1] + 14);
      for (const k of [0, 1, 2, 3]) rope(l, [[wrist[0], wrist[1] - 2], [wrist[0] - s * (10 + k * 7), wrist[1] - 11 + k * 3 - (k % 2 ? drum : 0)], [wrist[0] - s * (18 + k * 8), wrist[1] + 3 + k * 2]], 6, 2.8);
    }
  });
  if (pleased) {
    const y = 176 - pleased * 40;
    glow(ctx, 252, y, 20, rgb(ACCENT.gold), pleased);
    ctx.fillStyle = '#ffe9a6';
    ellipse(ctx, 252, y, 7 * Math.abs(Math.cos(p * 2)) + 1.5, 7);
  }
  // Candle stubs on the wood.
  for (const [x, h] of [[70, 15], [84, 9], [318, 12]]) {
    lit(ctx, 'rgba(255,240,206,0.9)', 1, 1.5, (l) => { l.fillStyle = bone(l, x - 5, 228 - h, x + 5, 230); limb(l, x, 230 - h, x, 228, x, 230, 8, 10); }, 0.4);
    glow(ctx, x, 224 - h, 17, FIRE, 0.8);
    ctx.fillStyle = '#fff0c8';
    ellipse(ctx, x, 223 - h, 2.3, 4.6 + Math.sin(p * 2 + x) * 0.8);
  }
}

/** An open hand of stone. Whatever it holds is for sale. */
export function paintAltar(ctx: Ctx): void {
  const stone = (l: Ctx) => linear(l, 24, 20, 104, 92, '#9aa7bc', '#4d5871', '#171c2b');
  lit(ctx, 'rgba(204,226,244,0.8)', 2, 3, (l) => {
    l.fillStyle = stone(l);
    for (const [x, tx, ty, w] of [[46, 34, 24, 13], [62, 57, 17, 14], [80, 82, 19, 13]]) rope(l, [[x, 54], [x + (tx - x) * 1.3, 40], [tx, ty]], w, w * 0.72);
  });
  lit(ctx, 'rgba(204,226,244,0.8)', 2, 3, (l) => {
    l.fillStyle = stone(l);
    shape(l, 64, 0, [[-22, 94], [-17, 78], [-34, 64], [-38, 48], [-20, 44], [0, 48], [24, 44], [36, 50], [30, 66], [16, 78], [22, 94], [0, 97]]);
    rope(l, [[92, 60], [110, 50], [116, 34]], 14, 10);
    rope(l, [[34, 58], [20, 46], [15, 32]], 11, 8);
    crease(l, 2.2, 64, 0, [-24, 56], [-4, 61], [22, 55]);
    crease(l, 2.2, 64, 0, [-12, 80], [0, 83], [12, 79]);
    l.fillStyle = 'rgba(82,142,116,0.9)';
    shape(l, 64, 92, [[-34, 2], [-22, -8], [-6, -4], [8, -9], [22, -4], [34, 2], [0, 6]]);
  });
}
