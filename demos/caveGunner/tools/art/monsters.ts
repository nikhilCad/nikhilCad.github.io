import { FLESH, SHROUD, VOID } from '../../src/palette.ts';
import { RIM, bone, creature, eye, rag, sockets } from './creature.ts';
import { blade, crease, ellipse, glow, linear, lit, mix, rope, shape, type Ctx, type Point } from './draw.ts';

/**
 * Common monsters. Each one is built on a single exaggerated shape that reads as a flat black silhouette.
 * Everything else on the body stays small, so that shape wins.
 */
const G = 164;
const flesh = (l: Ctx, y0: number, y1: number) => linear(l, 0, y0, 0, y1, ...FLESH);
const shroud = (l: Ctx, y0: number, y1: number) => linear(l, 0, y0, 0, y1, ...SHROUD);
/** Position of a hand between rest, the raised warning and the strike. */
const between = (rest: Point, up: Point, out: Point, wind: number, hit: number): [number, number] =>
  [0, 1].map((k) => mix(mix(rest[k], up[k], Math.min(1.1, wind)), out[k], Math.min(1.1, hit))) as [number, number];
const step = (p: number, phase: number, length: number, lift: number): [number, number] => [Math.sin(p + phase) * length, Math.max(0, Math.cos(p + phase)) * lift];

/** Long bony fingers that spread from a wrist. */
function hand(l: Ctx, x: number, y: number, angle: number, length: number, spread: number, width = 3.6): void {
  l.fillStyle = '#c9bfab';
  ellipse(l, x, y, width * 1.3, width * 1.2);
  for (const k of [-1.5, -0.5, 0.5, 1.5]) {
    const a = angle + k * spread;
    rope(l, [[x, y], [x + Math.cos(a - 0.25) * length * 0.55, y + Math.sin(a - 0.25) * length * 0.55], [x + Math.cos(a) * length, y + Math.sin(a) * length]], width, 1.3);
  }
}

/** Preta, the hungry ghost: a round belly, and a neck like a question mark that nothing can get through. */
export const paintPreta = creature('preta', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 2 + wind * 5;
  const lean = -wind * 8 + hit * 12;
  const bx = 82 + lean * 0.5;
  const by = 121 + bob;
  const full = 1 + wind * 0.08 + Math.sin(p * 2) * 0.02;
  const hx = bx + 42 - wind * 22 + hit * 14;
  const hy = 58 + bob + hit * 26 + Math.sin(p) * 2;
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = shroud(l, by - 40, by + 40);
    rag(l, bx - 30, bx + 2, by - 30, bx - 52, bx - 12, by + 30, 4, p, 5);
    for (const s of [-1, 1]) {
      const [dx, up] = step(p, s > 0 ? 0 : Math.PI, 12, 9);
      l.fillStyle = s < 0 ? FLESH[2] : FLESH[1];
      rope(l, [[bx + s * 11, by + 22], [bx + s * 13 + dx * 0.4 + 5, by + 32], [bx + s * 11 + dx, G - 4 - up]], 9, 6);
      ellipse(l, bx + s * 11 + dx + 5, G - 3 - up, 10, 4);
    }
    l.fillStyle = FLESH[0];
    rope(l, [[bx + 2, by - 24], [bx - 12 - wind * 6, by - 50], [bx + 4 - wind * 10, hy - 12], [hx - 12, hy - 8]], 11, 6.5);
  });
  const arm = (far: boolean) => lit(ctx, RIM, 1.5, 2, (l) => {
    const [x, y] = between([bx + 32, by + 4], [bx - 2, by - 74], [bx + 73, by - 14], wind, hit);
    const ox = far ? -10 : 0;
    l.fillStyle = far ? FLESH[2] : FLESH[1];
    rope(l, [[bx - 2 + ox, by - 26], [bx + 36 - wind * 48 + ox, by - 26 - wind * 14 + hit * 4], [x + ox, y + (far ? -8 : 0)]], 8, 4.5);
    hand(l, x + ox, y + (far ? -8 : 0), mix(2.1, -0.9, Math.min(1, wind)) - Math.min(1, hit) * 1.9, 15, 0.3 + wind * 0.12);
  }, 0.55);
  arm(true);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, bx - 30, by - 30, bx + 24, by + 34, '#8b8672', '#565547', '#2a2a2c');
    shape(l, bx, by, [[-34 * full, 4], [-26 * full, -22], [0, -31 * full], [27 * full, -21], [36 * full, 4], [25 * full, 26], [0, 32 * full], [-25 * full, 25]]);
    for (const k of [-1, 0, 1]) crease(l, 2, bx, by, [k * 9, -27], [k * 19, -8], [k * 17, 16]);
    crease(l, 2.4, bx + 9, by + 8, [-4, -4], [4, 4]);
    crease(l, 2.4, bx + 9, by + 8, [4, -4], [-4, 4]);
  });
  glow(ctx, bx + 9, by + 8, 30, accent, 0.2 + wind * 0.5);
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = '#1a2030';
    for (let i = 0; i < 6; i++) rope(l, [[hx - 6 + i * 2, hy - 22], [hx - 24, hy - 12 + i * 2], [hx - 30 + i * 4 + Math.sin(p + i) * 3, hy + 14 + (i % 3) * 7]], 3.6, 1.2);
    l.fillStyle = bone(l, hx - 14, hy - 22, hx + 20, hy + 30);
    shape(l, hx, hy, [[-18, -8], [-9, -23], [8, -25], [21, -12], [21, 6], [16, 20], [10, 29 + hit * 6], [2, 21], [-11, 9]]);
    sockets(l, [[hx + 1, hy - 3, 6.4, 8.6], [hx + 15, hy - 3, 4.8, 7.8], [hx + 10, hy + 19 + hit * 2, 2.4 + hit * 2.4, 2.8 + hit * 5]]);
    crease(l, 1.8, hx, hy, [-7, -22], [-3, -16], [-8, -11]);
  });
  arm(false);
  eye(ctx, hx + 2, hy - 1, 2.9, accent, wind, mood, 1);
  eye(ctx, hx + 15, hy - 1, 2.4, accent, wind, mood, -1);
});

/** Vetala, who hangs in burial trees: two great ears and a cloak that learned to fly. */
export const paintVetala = creature('vetala', G, (ctx, { p, wind, hit, mood }, accent) => {
  const y = 100 + Math.sin(p) * 6 - wind * 8 + hit * 10;
  const flap = wind ? -wind * 0.95 : hit ? 0.6 * hit : Math.sin(p) * 0.55;
  const hx = 100 + hit * 12;
  const hy = y - 16 + hit * 6;
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = SHROUD[0];
    rope(l, [[96, y + 18], [90 - hit * 14, y + 40], [102 - hit * 22, y + 54], [92 - hit * 30 + Math.sin(p) * 5, y + 62]], 13, 2);
    for (const s of [-1, 1]) {
      const wx = 96 + s * (44 - wind * 12);
      const wy = y - 26 + Math.sin(flap) * 34;
      const tx = 96 + s * (84 - wind * 38);
      const ty = y + 10 + Math.sin(flap) * 56;
      l.fillStyle = linear(l, 96, y - 30, tx, y + 44, '#4a5574', '#232b42', '#0c101c');
      l.beginPath();
      l.moveTo(96 + s * 4, y - 14);
      l.quadraticCurveTo(96 + s * 22, wy - 4, wx, wy);
      l.quadraticCurveTo(96 + s * 74, wy + 4, tx, ty);
      l.quadraticCurveTo(96 + s * 66, ty + 2, 96 + s * 58, ty + 26);
      l.quadraticCurveTo(96 + s * 50, ty + 2, 96 + s * 38, y + 38 + Math.sin(flap) * 18);
      l.quadraticCurveTo(96 + s * 30, y + 18, 96 + s * 14, y + 36);
      l.lineTo(96, y + 14);
      l.closePath();
      l.fill();
      crease(l, 2, 0, 0, [wx, wy + 2], [96 + s * 56, (wy + ty) / 2 + 12], [96 + s * 57, ty + 20]);
      crease(l, 2, 0, 0, [wx, wy + 2], [96 + s * 38, y + 10], [96 + s * 37, y + 32 + Math.sin(flap) * 18]);
      l.fillStyle = '#c9bfab';
      blade(l, wx, wy + 2, wx + s * 2, wy - 8, wx + s * 9, wy - 13, 5);
    }
    l.fillStyle = flesh(l, y - 14, y + 30);
    shape(l, 97, y, [[-13, -10], [13, -10], [12, 12], [0, 28], [-11, 12]]);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    // Ears speak before the mouth does: up to listen, flat to strike.
    const flat = hit * 20 - wind * 4;
    l.fillStyle = linear(l, 0, hy - 56, 0, hy, '#4a5574', '#1d2438');
    shape(l, hx, hy, [[-19, -4], [-30 - flat, -28 + flat], [-30 - flat * 1.6, -56 + flat * 1.6], [-14 - flat * 0.6, -40 + flat], [-2, -14]]);
    shape(l, hx, hy, [[4, -14], [14 - flat * 0.4, -38 + flat], [27 - flat * 1.4, -53 + flat * 1.7], [24 - flat, -40 + flat], [31 - flat, -36 + flat], [20, -5]]);
    l.fillStyle = '#5b3f78';
    shape(l, hx, hy, [[-17, -10], [-25 - flat, -28 + flat], [-26 - flat * 1.5, -46 + flat * 1.6], [-14, -24]]);
    l.fillStyle = bone(l, hx - 16, hy - 20, hx + 18, hy + 26);
    shape(l, hx, hy, [[-21, -8], [-14, -19], [1, -13], [16, -19], [22, -7], [18, 9], [9, 20 + hit * 5], [2, 26 + hit * 7], [-6, 20 + hit * 5], [-17, 9]]);
    sockets(l, [[hx - 9, hy - 3, 7.4, 8.4], [hx + 11, hy - 3, 7, 8]]);
    l.fillStyle = VOID;
    shape(l, hx, hy, [[-12, 9], [1, 13], [14, 9], [8, 16 + hit * 8], [1, 18 + hit * 9], [-6, 16 + hit * 8]]);
    l.fillStyle = '#f1ead8';
    for (const [k, d] of [[-8, 5], [-3, 7], [5, 7], [10, 5]]) blade(l, hx + k, hy + 10, hx + k, hy + 13, hx + k + 0.5, hy + 11 + d, 4);
  });
  eye(ctx, hx - 8, hy - 2, 3.2, accent, wind, mood, 1);
  eye(ctx, hx + 11, hy - 2, 3, accent, wind, mood, -1);
});

/** Corpse candle: a ribcage used as a lantern, under a skull that is slowly melting. */
export const paintCandle = creature('candle', G, (ctx, { p, wind, hit, mood }, accent) => {
  const y = 111 + Math.sin(p) * 4;
  const swell = 1 + wind * 0.4 - hit * 0.3;
  const hx = 99 + hit * 7;
  const hy = y - 45 + wind * 3 + hit * 5;
  glow(ctx, 96, y, 58 * swell, accent, 0.4 + wind * 0.35);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = shroud(l, y + 18, y + 60);
    rag(l, 80, 112, y + 24, 72 - hit * 10, 118 - hit * 10, y + 42, 5, p, 5);
    l.fillStyle = '#8c8374';
    rope(l, [[97, y - 34], [92, y - 8], [96, y + 28], [104 - hit * 12, y + 44], [96 - hit * 22 + Math.sin(p) * 5, y + 54]], 7, 2.5);
    for (const s of [-1, 1]) {
      const [x, hyy] = between([96 + s * 40, y + 20], [96 + s * 56, y - 44], [s > 0 ? 152 : 128, y - 8], wind, hit);
      l.fillStyle = s < 0 ? '#6e6860' : '#a59b88';
      rope(l, [[96 + s * 18, y - 26], [96 + s * 46, y - 14 - wind * 8], [x, hyy]], 5, 3.4);
      hand(l, x, hyy, mix(1.6, -1.6 + s * 0.3, Math.min(1, wind)) - Math.min(1, hit) * 1.5, 12, 0.28, 3);
    }
  });
  const flame = (w: number, h: number, colour: string) => {
    const sway = Math.sin(p * 2) * 5;
    ctx.fillStyle = colour;
    shape(ctx, 96, y + 12, [[0, 14], [-w, 4], [-w * 0.72, -h * 0.4], [sway * 0.4 - 3, -h * 0.72], [sway, -h], [w * 0.5, -h * 0.5], [w, 3]]);
  };
  flame(21 * swell, 46 * swell, `rgba(${accent},0.85)`);
  flame(11 * swell, 27 * swell, 'rgba(240,246,255,0.95)');
  lit(ctx, 'rgba(230,240,255,0.9)', 1.5, 2, (l) => {
    l.fillStyle = bone(l, 62, y - 34, 128, y + 34);
    for (let i = 0; i < 4; i++) {
      const ry = y - 25 + i * 14;
      const w = [27, 35, 34, 25][i] + wind * 6;
      // Gaps between the two halves let the light out.
      for (const s of [-1, 1]) rope(l, [[96 + s * 3, ry - 6], [96 + s * w * 0.72, ry - 8], [96 + s * w, ry + 3], [96 + s * w * 0.66, ry + 13], [96 + s * 10, ry + 12 - (i === 3 ? 4 : 0)]], 6.4, 3);
    }
  }, 0.6);
  lit(ctx, 'rgba(230,240,255,0.9)', 1.5, 2, (l) => {
    l.fillStyle = bone(l, hx - 18, hy - 20, hx + 18, hy + 22);
    shape(l, hx, hy, [[-22, -3], [-15, -20], [2, -24], [18, -18], [23, -2], [17, 9], [13, 19 + hit * 4], [-6, 19 + hit * 4], [-12, 9]]);
    sockets(l, [[hx - 7, hy + 1, 7, 8], [hx + 12, hy + 1, 6.2, 7.6]]);
    l.fillStyle = VOID;
    ellipse(l, hx + 3, hy + 14 + hit * 2, 4, 2.6 + hit * 4 + wind * 2);
    // Wax runs over the brow like hair.
    l.fillStyle = '#ded6c4';
    shape(l, hx, hy, [[-22, -8], [-16, -23], [-6, -27], [-5, -36], [7, -36], [7, -26], [17, -21], [23, -8], [18, -11], [14, -4], [10, -13], [3, -10], [0, -2], [-4, -12], [-12, -11], [-15, 10], [-20, 6]]);
  });
  const top = hy - 35;
  glow(ctx, hx + 1, top - 7, 20 + wind * 9, accent, 0.9);
  ctx.fillStyle = '#f4f8ff';
  shape(ctx, hx + 1, top, [[0, 3], [-6, -4], [-2, -12], [Math.sin(p * 2) * 4, -20 - wind * 6], [4, -9], [6, -3]]);
  eye(ctx, hx - 6, hy + 2, 3, accent, wind, mood, 1);
  eye(ctx, hx + 12, hy + 2, 2.7, accent, wind, mood, -1);
});

/** Rootling: a walking hill of rot. It wears the skull of what it ate, and the skull is too large. */
export const paintRootling = creature('rootling', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 3 + wind * 6;
  const hx = 126 - wind * 12 + hit * 12;
  const hy = 104 + bob + wind * 10 - hit * 2;
  const leg = (l: Ctx, x: number, phase: number, far: boolean) => {
    const [dx, up] = hit ? [(x < 80 ? -20 : 18) * hit, 5] : step(p, phase, 12, 10);
    const fx = x + dx - wind * 6;
    l.fillStyle = far ? '#10161a' : linear(l, 0, 112, 0, G, '#3e4a3e', '#171f1d');
    rope(l, [[x, 116 + bob], [x - 6 + dx * 0.3, 138], [fx, G - 6 - up]], 19, 9);
    for (const k of [-1, 0, 1]) rope(l, [[fx, G - 8 - up], [fx + 3 + k * 5, G - 5 - up], [fx + 4 + k * 9, G - 1 - up]], 5, 2);
  };
  lit(ctx, RIM, 2, 3, (l) => {
    leg(l, 50, Math.PI, true);
    leg(l, 98, 0, true);
    l.fillStyle = '#29332e';
    rope(l, [[34, 112 + bob], [18, 104 + bob], [12, 88 + bob + Math.sin(p) * 5], [21, 80 + bob + Math.sin(p) * 6]], 12, 3);
    l.fillStyle = linear(l, 0, 60, 0, 140, '#4d5c48', '#28332d', '#10160f');
    shape(l, 74, 100 + bob, [[-46, 12], [-38, -18], [-12, -40 - wind * 7], [18, -36 - wind * 4], [40, -10], [44, 12], [22, 30], [-22, 30]]);
    for (const k of [-1, 0, 1, 2]) crease(l, 2.4, 66 + k * 15, 100 + bob, [-8, -6], [0, 8], [-3, 24]);
  });
  lit(ctx, 'rgba(210,255,196,0.75)', 1.5, 2.5, (l) => {
    l.fillStyle = linear(l, 0, 50, 0, 104, '#86b878', '#3a6a4c');
    const hump = (i: number): Point => [32 + i * 7.6, 88 + bob - Math.sin(((i + 1.4) / 13) * Math.PI) * (32 + wind * 7)];
    for (let i = 0; i < 12; i++) {
      const [x, y] = hump(i);
      blade(l, x, y + 13, x - 5, y - 4, x - 13 + Math.sin(p + i) * 2, y - 10 - (i % 3) * 6, 11);
    }
    // Two pale mushrooms use it as ground.
    for (const [i, h, r] of [[3, 17, 9], [5, 25, 12]]) {
      const [x, y] = hump(i);
      l.fillStyle = '#b9ae9a';
      rope(l, [[x, y + 4], [x - 2, y - h * 0.5], [x - 4, y - h]], 4.5, 3.5);
      l.fillStyle = bone(l, x - r, y - h - r, x + r, y - h + 3);
      shape(l, x - 4, y - h, [[-r, 2], [-r * 0.6, -r * 0.8], [0, -r], [r * 0.6, -r * 0.8], [r, 2], [0, 4]]);
    }
  }, 0.6);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = bone(l, hx - 30, hy - 60, hx + 24, hy);
    rope(l, [[hx - 7, hy - 14], [hx - 20, hy - 30], [hx - 17, hy - 52], [hx - 27, hy - 66]], 8, 2.6);
    rope(l, [[hx - 19, hy - 34], [hx - 32, hy - 40], [hx - 38, hy - 52]], 5, 2);
    rope(l, [[hx - 17, hy - 50], [hx - 6, hy - 58], [hx - 6, hy - 69]], 4.6, 2);
    // The other antler broke off long ago.
    rope(l, [[hx + 7, hy - 15], [hx + 17, hy - 30], [hx + 14, hy - 43]], 8, 5.5);
    rope(l, [[hx + 16, hy - 29], [hx + 27, hy - 35], [hx + 31, hy - 46]], 5, 2);
    l.fillStyle = bone(l, hx - 10, hy - 18, hx + 30, hy + 24);
    shape(l, hx, hy, [[-20, -4], [-12, -19], [6, -20], [18, -8], [36, 6], [44, 15], [39, 24], [24, 22], [8, 19], [-10, 13]]);
    if (hit || wind) {
      l.fillStyle = '#b9ae9a';
      shape(l, hx + 4, hy + 20, [[-6, -4], [12, 0], [30, 5 + hit * 5], [27, 11 + hit * 7], [8, 9 + hit * 3]]);
    }
    sockets(l, [[hx + 3, hy - 3, 8, 8.6], [hx + 38, hy + 13, 3.2, 2.6]]);
    crease(l, 2, hx, hy, [-9, -17], [-5, -10], [-11, -5]);
    crease(l, 1.8, hx, hy, [14, 15], [26, 17], [38, 20]);
    leg(l, 66, 0, false);
  });
  lit(ctx, RIM, 2, 3, (l) => leg(l, 104, Math.PI, false));
  glow(ctx, 70, 100 + bob, 30, accent, 0.12 + wind * 0.5);
  eye(ctx, hx + 4, hy - 2, 3.5, accent, wind, mood, 1);
});

/** Heike: a drowned warrior who grew a shell. His helmet, his scowl, and one claw as large as the rest of him. */
export const paintHeike = creature('heike', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 2.5 + wind * 7;
  const lean = -wind * 6 + hit * 9;
  const sx = 77 + lean;
  const sy = 106 + bob;
  const shell = (l: Ctx) => linear(l, sx - 40, sy - 44, sx + 30, sy + 26, '#a0625a', '#5a3340', '#221826');
  const leg = (l: Ctx, s: number, k: number, phase: number, far: boolean) => {
    const [dx, up] = step(p * 2, phase, 6, 8);
    l.fillStyle = far ? '#1c1622' : '#6b3f46';
    rope(l, [[sx + s * 24, sy + 12], [sx + s * (40 + k * 8), sy - 4 + k * 8 - up], [sx + s * (44 + k * 6) + dx, G - 2 - up]], 9, 2.6);
  };
  lit(ctx, RIM, 2, 3, (l) => {
    for (const [i, s] of [-1, 1].entries()) for (const k of [0, 1]) leg(l, s, k, i * 2 + k * Math.PI, k === 0);
    l.fillStyle = shroud(l, sy, 160);
    rag(l, sx - 26, sx + 26, sy + 16, sx - 30, sx + 30, 142 + bob * 0.5, 5, p, 4);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    // The small claw only holds the balance.
    const cx = sx - 46 + hit * 8;
    const cy = sy - 12 - wind * 10;
    l.fillStyle = '#7a4a4c';
    rope(l, [[sx - 28, sy + 8], [sx - 46, sy + 6], [cx, cy]], 9, 7);
    pincer(l, cx, cy, -1.7 + hit * 0.6, 19, 0.5 + Math.sin(p) * 0.3);
  });
  lit(ctx, 'rgba(255,214,196,0.7)', 2, 3, (l) => {
    l.fillStyle = shell(l);
    // A crest like two horns of a new moon.
    shape(l, sx + 2, sy - 38, [[-3, 4], [-20, -8], [-31, -30], [-27, -44], [-19, -24], [0, -8], [19, -24], [27, -44], [31, -30], [20, -8], [3, 4]]);
    shape(l, sx, sy, [[-47, 10], [-43, -16], [-24, -38], [2, -45], [27, -38], [45, -16], [49, 10], [40, 14], [24, -8], [-20, -8], [-36, 14]]);
    crease(l, 2.2, sx, sy, [-34, -10], [-18, -26], [2, -30], [22, -26], [36, -10]);
    crease(l, 2.2, sx, sy, [2, -44], [2, -31]);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = bone(l, sx - 24, sy - 20, sx + 34, sy + 30);
    shape(l, sx + 3, sy + 4, [[-31, -10], [-14, -15], [4, -11], [22, -15], [34, -9], [31, 9], [20, 23 + hit * 3], [2, 27 + hit * 4], [-16, 22 + hit * 3], [-28, 9]]);
    sockets(l, [[sx - 11, sy - 1, 9, 7], [sx + 20, sy - 1, 8.4, 6.8]]);
    l.fillStyle = '#4a2a34';
    rope(l, [[sx - 30, sy - 12], [sx - 14, sy - 11], [sx, sy - 1]], 5, 8);
    rope(l, [[sx + 38, sy - 12], [sx + 24, sy - 11], [sx + 9, sy - 1]], 5, 8);
    l.fillStyle = VOID;
    shape(l, sx + 4, sy + 17, [[-16, 5 + hit * 2], [-10, -3], [0, -5], [11, -3], [17, 5 + hit * 2], [8, 5 + hit * 7], [-7, 5 + hit * 7]]);
    l.fillStyle = '#f1ead8';
    for (const k of [-9, -3, 4, 10]) blade(l, sx + 4 + k, sy + 13, sx + 4 + k, sy + 17, sx + 4 + k, sy + 21, 4);
  });
  const [x, y] = between([sx + 48, sy + 10], [sx + 26, sy - 34], [sx + 37, sy + 4], wind, hit);
  lit(ctx, 'rgba(255,214,196,0.8)', 2, 3, (l) => {
    l.fillStyle = '#7a4a4c';
    rope(l, [[sx + 30, sy + 14], [sx + 44 - wind * 8, sy + 24 - wind * 26], [x, y]], 13, 12);
    l.fillStyle = linear(l, x, y - 30, x + 20, y + 32, '#d8907a', '#8a4a4c', '#3a2230');
    pincer(l, x, y, -0.12 - wind * 0.95 + hit * 0.1, 41, 0.3 + wind * 0.8 - hit * 0.25);
  });
  eye(ctx, sx - 9, sy + 1, 3.4, accent, wind, mood, 1);
  eye(ctx, sx + 19, sy + 1, 3.2, accent, wind, mood, -1);
});

/** Crab claw: a heavy palm, a hooked upper finger and a thin lower one. `open` is 0..1. */
function pincer(l: Ctx, x: number, y: number, angle: number, size: number, open: number): void {
  const s = size;
  l.save();
  l.translate(x, y);
  l.rotate(angle);
  shape(l, 0, 0, [[-s * 0.1, 0], [s * 0.12, -s * 0.44], [s * 0.6, -s * 0.52], [s * 0.86, -s * 0.18], [s * 0.8, s * 0.3], [s * 0.34, s * 0.44]]);
  l.save();
  l.translate(s * 0.62, -s * 0.24);
  l.rotate(-open * 0.6);
  shape(l, 0, 0, [[-s * 0.2, s * 0.12], [-s * 0.1, -s * 0.3], [s * 0.4, -s * 0.44], [s * 0.86, -s * 0.1], [s * 0.92, s * 0.26], [s * 0.6, s * 0.02], [s * 0.26, s * 0.06]]);
  l.restore();
  l.save();
  l.translate(s * 0.68, s * 0.2);
  l.rotate(open * 0.5);
  shape(l, 0, 0, [[-s * 0.2, -s * 0.06], [s * 0.2, -s * 0.04], [s * 0.66, -s * 0.16], [s * 0.5, s * 0.12], [s * 0.1, s * 0.24]]);
  l.restore();
  crease(l, Math.max(1.4, s * 0.05), 0, 0, [s * 0.1, s * 0.04], [s * 0.34, -s * 0.06], [s * 0.54, s * 0.04]);
  l.restore();
}

/** Tenaga: one arm did all the digging, and went on growing after he died. The rest of him hangs from it. */
export const paintTenaga = creature('tenaga', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 2 + wind * 3;
  const lean = -wind * 12 + hit * 12;
  const hump = { x: 72 + lean, y: 94 + bob };
  const hx = 90 + lean * 1.4;
  const hy = 52 + bob + wind * 5 + hit * 13;
  const [fx, fy] = between([132 + Math.sin(p) * 6, 137], [52, 44], [142, 138], wind, hit);
  const [ex, ey] = between([134 + Math.sin(p) * 3, 92], [34, 84], [132, 94], wind, hit);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = FLESH[1];
    const sway = Math.sin(p) * 5;
    rope(l, [[hump.x - 18, hump.y + 10], [hump.x - 34 - sway, hump.y + 26], [hump.x - 26 + sway, hump.y + 44 - wind * 12]], 5, 3);
    hand(l, hump.x - 26 + sway, hump.y + 44 - wind * 12, 1.7, 9, 0.3, 2.4);
    for (const s of [-1, 1]) {
      const [dx, up] = step(p, s > 0 ? 0 : Math.PI, 9, 8);
      l.fillStyle = s < 0 ? FLESH[2] : FLESH[1];
      rope(l, [[66 + s * 8, 124 + bob], [70 + s * 9 + dx * 0.4, 142], [66 + s * 10 + dx, G - 4 - up]], 11, 8);
      ellipse(l, 71 + s * 10 + dx, G - 3 - up, 10, 4);
    }
    l.fillStyle = shroud(l, 90, 156);
    rag(l, hump.x - 22, hump.x + 22, 104 + bob, 46, 92, 140 + bob, 4, p, 4);
    l.fillStyle = linear(l, hump.x - 30, hump.y - 30, hump.x + 24, hump.y + 44, '#66708c', '#333c55', '#141a28');
    shape(l, hump.x, hump.y, [[-31, 10], [-27, -14], [-6, -29], [20, -22], [31, 0], [22, 26], [4, 42], [-20, 36]]);
    for (const k of [0, 1, 2]) crease(l, 2, hump.x - 14, hump.y + 14 + k * 8, [-8, 0], [2, 4], [13, 0]);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, hump.x, hump.y - 30, fx + 20, fy + 20, '#7d86a2', '#434d69', '#1a2132');
    rope(l, [[hump.x + 6, hump.y - 2], [(hump.x + ex) / 2 + 6, (hump.y + ey) / 2 - 8], [ex, ey]], 34, 36);
    rope(l, [[ex, ey], [(ex + fx) / 2 + (wind > 0.5 ? 0 : 6), (ey + fy) / 2], [fx, fy]], 36, 27);
    crease(l, 2, 0, 0, [hump.x + 12, hump.y], [(hump.x + ex) / 2 + 8, (hump.y + ey) / 2], [ex - 2, ey + 6], [(ex + fx) / 2 + 2, (ey + fy) / 2]);
    l.strokeStyle = '#c9bfab';
    l.lineWidth = 3.4;
    for (const k of [0, 1, 2]) {
      const t = 0.34 + k * 0.16;
      const [cx, cy] = [mix(ex, fx, t), mix(ey, fy, t)];
      const a = Math.atan2(fy - ey, fx - ex) + Math.PI / 2;
      l.beginPath();
      l.moveTo(cx - Math.cos(a) * 17, cy - Math.sin(a) * 17);
      l.quadraticCurveTo(cx + 3, cy + 5, cx + Math.cos(a) * 17, cy + Math.sin(a) * 17);
      l.stroke();
    }
  });
  lit(ctx, 'rgba(236,226,210,0.8)', 2, 3, (l) => {
    l.save();
    l.translate(fx, fy);
    l.rotate(wind > 0.4 ? Math.PI * 0.9 : 0);
    l.fillStyle = linear(l, -26, -22, 26, 26, '#a8a2a4', '#626478', '#262b3e');
    shape(l, 0, 0, [[-30, 0], [-22, -20], [2, -24], [26, -17], [32, 2], [26, 14], [-24, 14]]);
    for (const k of [-1.5, -0.5, 0.5, 1.5]) shape(l, k * 14, 12, [[-8, -8], [0, -12], [8, -8], [8, 6], [0, 12], [-8, 6]]);
    l.restore();
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = FLESH[0];
    rope(l, [[hump.x + 4, hump.y - 14], [hx - 4, hy + 24], [hx + 2, hy + 10]], 17, 11);
    l.fillStyle = bone(l, hx - 14, hy - 16, hx + 18, hy + 24);
    shape(l, hx, hy, [[-13, -8], [0, -15], [15, -8], [17, 6], [13, 20 + hit * 5], [4, 22 + hit * 5], [-6, 12]]);
    sockets(l, [[hx + 2, hy, 4.8, 5.8], [hx + 12, hy, 3.8, 5.4]]);
    l.fillStyle = VOID;
    shape(l, hx + 7, hy + 14, [[-6, 0], [0, -2], [6, 0], [4, 4 + hit * 6], [-4, 4 + hit * 6]]);
    // A gravedigger's straw hat, worn for rain that never reaches this deep.
    l.fillStyle = linear(l, hx - 30, hy - 34, hx + 30, hy - 4, '#c2a878', '#7a6448', '#3a3030');
    shape(l, hx + 1, hy - 8, [[-34, 9], [-17, -6], [-1, -25], [4, -25], [20, -6], [36, 8], [16, 5], [-12, 5]]);
    for (const k of [-2, -1, 0, 1, 2]) crease(l, 1.5, hx + 2, hy - 8, [k * 1.6, -21], [k * 7, -7], [k * 12, 4]);
  });
  glow(ctx, hump.x + 8, hump.y, 32, accent, 0.12 + wind * 0.45);
  eye(ctx, hx + 3, hy + 1, 2.5, accent, wind, mood, 1);
  eye(ctx, hx + 12, hy + 1, 2.1, accent, wind, mood, -1);
});

/** Drowned hag: mostly hat. Under the brim, one long nose and whatever she learned from the river. */
export const paintHag = creature('hag', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p) * 3 - wind * 3 + hit * 5;
  const lean = -wind * 8 + hit * 13;
  const hx = 98 + lean;
  const hy = 86 + bob;
  const [x, y] = between([140 + Math.sin(p) * 2, 112 + bob], [128, 52 + bob], [166, 98 + bob], wind, hit);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, 60, 84, 110, 164, '#4c4a66', '#24243a', '#0c0e19');
    rag(l, 66 + lean * 0.5, 106 + lean * 0.6, 88 + bob, 46 + Math.sin(p) * 3, 118, 150, 6, p, 5);
    l.fillStyle = FLESH[1];
    rope(l, [[72 + lean * 0.6, 102 + bob], [54, 114 + bob], [60 + Math.sin(p) * 3, 132 + bob]], 8, 4);
    hand(l, 60 + Math.sin(p) * 3, 132 + bob, 1.5, 12, 0.25, 3);
    // A bent back, higher than her head wants to be.
    l.fillStyle = linear(l, 60, 76, 110, 130, '#5a5874', '#2c2c44');
    shape(l, 80 + lean * 0.7, 98 + bob, [[-20, 16], [-17, -10], [0, -20], [18, -12], [24, 8], [8, 22]]);
    l.fillStyle = '#3e6a58';
    for (const [i, k] of [-18, -4, 11, 24].entries()) rope(l, [[82 + lean * 0.6 + k * 0.5, 108 + bob], [80 + k + Math.sin(p + i) * 4, 126], [80 + k * 1.3 + Math.sin(p + i) * 5, 140 + (i % 2) * 8]], 4.4, 1.6);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = '#4c4a66';
    rope(l, [[100 + lean * 0.7, 102 + bob], [124 - wind * 4, 120 + bob - wind * 32], [x, y]], 12, 5);
    hand(l, x, y, -0.35 - wind * 0.7 + hit * 0.4, 19, 0.32, 3.4);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = '#1d3230';
    for (let i = 0; i < 8; i++) rope(l, [[hx - 12 + i * 2, hy - 8], [hx - 24 + i * 2.4, hy + 14], [hx - 24 + i * 3.4 + Math.sin(p + i) * 3, hy + 32 + (i % 3) * 8]], 6, 1.6);
    l.fillStyle = bone(l, hx - 12, hy - 14, hx + 26, hy + 26);
    shape(l, hx, hy, [[-13, -10], [4, -15], [18, -9], [20, 2], [36, 8], [41, 19], [33, 17], [19, 14], [20, 25 + hit * 4], [11, 27 + hit * 4], [1, 18], [-10, 8]]);
    sockets(l, [[hx + 3, hy + 1, 5.8, 6.6], [hx + 15, hy, 4.4, 6]]);
    l.fillStyle = VOID;
    shape(l, hx + 13, hy + 18, [[-7, 0], [0, -1.5], [6, 0], [4, 3 + hit * 5], [-4, 3 + hit * 5]]);
    ellipse(l, hx + 30, hy + 9, 1.7, 1.5);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    // The hat bends back, as if it were still under water.
    const w = Math.sin(p) * 4;
    l.fillStyle = linear(l, hx - 50, hy - 66, hx + 40, hy, '#5c5480', '#2c2844', '#110f20');
    shape(l, hx, hy - 10, [[-24, 0], [-25, -26], [-34, -44], [-54 + w, -46], [-66 + w, -34], [-54 + w, -58], [-28, -64], [-4, -48], [16, -18], [22, 0]]);
    crease(l, 2, hx, hy - 10, [-26, -30], [-14, -36], [-5, -42]);
    l.fillStyle = '#a4977c';
    shape(l, hx, hy - 12, [[-25, 0], [-25, -9], [0, -14], [17, -10], [23, 0]]);
    l.fillStyle = linear(l, hx - 40, hy - 24, hx + 40, hy, '#5c5480', '#211e36');
    shape(l, hx + 1, hy - 9, [[-52, 11], [-28, -7], [0, -10], [28, -8], [50, 7], [44, 9], [22, 3], [-4, 3], [-30, 7], [-47, 16]]);
  });
  glow(ctx, x + 17, y - 9, 16 + wind * 24, accent, 0.45 + wind * 0.55);
  ctx.fillStyle = '#fff4ff';
  ellipse(ctx, x + 17, y - 9, 2.6 + wind * 4, 2.6 + wind * 4);
  eye(ctx, hx + 4, hy + 2, 2.8, accent, wind, mood, 1);
  eye(ctx, hx + 15, hy + 1, 2.3, accent, wind, mood, -1);
});

/** Church Grim: a hound that is all chest and jaw, on legs like needles. */
export const paintGrim = creature('grim', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 3 + wind * 10;
  const hx = 128 - wind * 16 + hit * 10;
  const hy = 86 + bob + wind * 8 + hit * 8;
  const jaw = hit * 13 + wind * 5;
  const leg = (l: Ctx, x: number, phase: number, far: boolean) => {
    const [dx, up] = hit ? [(x < 70 ? -24 : 26) * hit, 8 * Math.min(1, hit)] : step(p, phase, 17, 13);
    const back = x < 70;
    l.fillStyle = far ? '#0f1420' : FLESH[1];
    rope(l, [[x, 112 + bob], [x + (back ? 9 : -4) + dx * 0.3, 128 + bob * 0.4], [x + (back ? -6 : 3) + dx * 0.7, 146 - up * 0.6], [x + dx - wind * 5, G - 3 - up]], 15, 3.6);
    ellipse(l, x + dx - wind * 5 + 4, G - 2.5 - up, 6.4, 3);
  };
  lit(ctx, RIM, 2, 3, (l) => {
    leg(l, 44, Math.PI, true);
    leg(l, 94, 0, true);
    l.fillStyle = FLESH[1];
    rope(l, [[38, 104 + bob], [20, 96 + bob], [12, 76 + bob + Math.sin(p) * 7], [22, 62 + bob + Math.sin(p) * 9 + hit * 16]], 8, 2);
    l.fillStyle = linear(l, 0, 70, 0, 136, '#54607c', '#262f46', '#0e131f');
    // Deep chest, no waist.
    shape(l, 72, 104 + bob, [[-40, 2], [-28, -14], [-6, -12 - wind * 8], [18, -26], [40, -22], [44, 2], [32, 28], [12, 26], [-8, 6], [-26, 14]]);
    rope(l, [[98, 90 + bob], [112, 82 + bob], [hx - 6, hy]], 32, 20);
    // Hackles run from the skull to the tail.
    l.fillStyle = '#38435e';
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const x = mix(110, 38, t);
      const y = mix(72, 96, t) + bob - (i % 2) * 3 - wind * 6 * Math.sin(t * Math.PI);
      blade(l, x, y + 12, x - 6, y - 2, x - 16, y - 12 - (1 - t) * 8 - wind * 7, 13 - t * 5);
    }
    l.strokeStyle = '#d8cfba';
    l.lineWidth = 3.4;
    for (const k of [0, 1, 2]) {
      l.beginPath();
      l.moveTo(80 + k * 9, 90 - k * 2 + bob);
      l.quadraticCurveTo(92 + k * 9, 102 + bob, 84 + k * 8, 120 - k + bob);
      l.stroke();
    }
    leg(l, 52, 0, false);
    leg(l, 102, Math.PI, false);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = FLESH[1];
    shape(l, hx, hy, [[-14, -8], [-26, -26], [-25, -44 + hit * 12], [-12, -28], [-2, -13]]);
    shape(l, hx, hy, [[-2, -13], [-6, -30], [2, -46 + hit * 12], [9, -28], [10, -12]]);
    l.fillStyle = '#b9ae9a';
    shape(l, hx, hy + 8, [[-10, 0], [8, 4], [28, 4 + jaw * 0.8], [42, 2 + jaw], [40, 9 + jaw], [18, 13 + jaw * 0.7], [-8, 9]]);
    l.fillStyle = bone(l, hx - 10, hy - 16, hx + 36, hy + 16);
    shape(l, hx, hy, [[-17, 0], [-11, -14], [4, -17], [16, -9], [34, -3], [48, 1], [49, 9], [30, 11], [8, 13], [-11, 11]]);
    sockets(l, [[hx + 4, hy - 3, 7, 6.6], [hx + 44, hy + 2, 3, 2.4]]);
    l.fillStyle = '#f1ead8';
    for (let i = 0; i < 6; i++) blade(l, hx + 14 + i * 6, hy + 9, hx + 14 + i * 6, hy + 12, hx + 15 + i * 6, hy + 16 + (i === 4 ? 5 : 0), 5);
    crease(l, 1.8, hx, hy, [20, -5], [31, 0], [40, 2]);
  });
  eye(ctx, hx + 5, hy - 2, 3.1, accent, wind, mood, 1);
});

const iron = (l: Ctx, y0: number, y1: number) => linear(l, 0, y0, 0, y1, '#8f99ac', '#454e66', '#171c2a');

/** Jiangshi: a worker who died on shift, as stiff as a coffin lid. The card on the brow still says that the shift goes on. */
export const paintJiangshi = creature('jiangshi', G, (ctx, { p, wind, hit, mood }, accent) => {
  const hop = Math.max(0, Math.sin(p * 2)) * 10 * (1 - Math.min(1, wind));
  const y = -hop + wind * 6;
  const lean = -wind * 8 + hit * 12;
  const hx = 86 + lean;
  const hy = 60 + y;
  const card = { x: hx + 7, y: hy - 13, turn: -0.05 + Math.sin(p) * 0.05 + hit * 0.3 - wind * 0.12 };
  const sleeve = (far: boolean) => lit(ctx, RIM, 2, 3, (l) => {
    const sy = 88 + y + (far ? -9 : 0);
    const ex = 131 - wind * 12 + hit * 15 + (far ? 7 : 0);
    const ey = sy - wind * 26 + hit * 4;
    // Hands hang from arms that do not bend.
    for (const k of [0, 1, 2, 3]) {
      l.fillStyle = far ? '#8d8474' : '#d8cfba';
      rope(l, [[ex - 6 + k * 3.4, ey + 4], [ex + 5 + k * 4, ey + 8 - hit * 5], [ex + 5 + k * 5 + hit * 9, ey + 27 - k * 2 - hit * 17]], 4.4, 1.6);
    }
    l.fillStyle = far ? '#1a2034' : linear(l, 80, sy - 14, ex, sy + 22, '#5a6684', '#343e5a', '#1a2032');
    shape(l, 0, 0, [[78 + lean, sy - 11], [104 + lean * 0.5, sy - 12 - wind * 10], [ex, ey - 13], [ex + 5, ey + 2], [ex - 2, ey + 21], [106 + lean * 0.5, sy + 13 - wind * 9], [78 + lean, sy + 12]]);
    crease(l, 2, 0, 0, [ex - 9, ey - 12], [ex - 5, ey + 3], [ex - 11, ey + 18]);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    l.strokeStyle = '#0c1019';
    for (const i of [0, 1, 2]) {
      l.fillStyle = ['#10141f', '#2b3350', '#171d2d'][i];
      rope(l, [[68 + lean * 0.6, 84 + y + i * 9], [40, 94 + i * 12 + Math.sin(p + i) * 5], [30 + i * 4, 122 + i * 9 - hop * 0.4], [20 + i * 7 + Math.sin(p + i) * 5, 132 + i * 9 - hop * 0.4]], 5, 3);
    }
    for (const s of [-1, 1]) {
      l.fillStyle = s < 0 ? FLESH[2] : '#2a3148';
      rope(l, [[82 + s * 9, 128 + y], [82 + s * 9, G - 6 - hop]], 15, 12);
      ellipse(l, 87 + s * 10, G - 4 - hop, 13, 5);
    }
  });
  sleeve(true);
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, 56, 76, 110, 150, '#55617f', '#2f3853', '#141927');
    l.beginPath();
    l.moveTo(66 + lean, 78 + y);
    l.quadraticCurveTo(86 + lean, 70 + y, 107 + lean, 78 + y);
    l.lineTo(114 + lean * 0.3, 146 + y + Math.sin(p) * 2);
    l.quadraticCurveTo(102, 141 + y, 98, 150 + y);
    l.quadraticCurveTo(84, 141 + y, 72, 151 + y);
    l.quadraticCurveTo(64, 142 + y, 54, 147 + y - Math.sin(p) * 2);
    l.closePath();
    l.fill();
    crease(l, 2.2, 0, 0, [90 + lean, 80 + y], [93 + lean * 0.6, 112 + y], [92, 143 + y]);
    crease(l, 1.8, 0, 0, [68 + lean * 0.8, 92 + y], [67, 118 + y], [70, 140 + y]);
    l.fillStyle = '#c9bfab';
    for (const k of [0, 1, 2, 3]) ellipse(l, 97 + lean * (0.75 - k * 0.15), 90 + k * 14 + y, 2.8, 2.8);
    l.fillStyle = '#3b4664';
    shape(l, hx, 78 + y, [[-22, 6], [-24, -12], [-14, -15], [16, -15], [25, -10], [22, 6]]);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = bone(l, hx - 16, hy - 18, hx + 18, hy + 22);
    shape(l, hx, hy, [[-19, -10], [0, -18], [20, -10], [21, 6], [15, 14], [14, 21 + hit * 5], [-8, 21 + hit * 5], [-12, 13], [-19, 6]]);
    sockets(l, [[hx - 6, hy + 2, 6.6, 7.4], [hx + 14, hy + 2, 4.6, 7]]);
    l.fillStyle = VOID;
    shape(l, hx + 3, hy + 15, [[-10, 0], [10, 0], [9, 5 + hit * 6], [-8, 5 + hit * 6]]);
    l.fillStyle = '#f1ead8';
    for (const k of [0, 1, 2, 3]) rope(l, [[hx - 4 + k * 4.6, hy + 14], [hx - 4 + k * 4.6, hy + 18]], 3, 2.4);
    // A miner's helmet, worn down over the brow.
    l.fillStyle = iron(l, hy - 32, hy - 4);
    shape(l, hx, hy - 8, [[-23, 2], [-19, -16], [0, -26], [19, -16], [23, 1], [0, -3]]);
    shape(l, hx, hy - 8, [[-28, 6], [-14, -2], [0, -4], [16, -3], [31, 6], [16, 4], [-12, 5]]);
  });
  ctx.save();
  lit(ctx, 'rgba(255,250,235,0.8)', 1, 1.5, (l) => {
    l.translate(card.x, card.y);
    l.rotate(card.turn);
    l.fillStyle = linear(l, 0, 0, 0, 40, '#e6dcc4', '#a89c84');
    shape(l, 0, 0, [[-9, 0], [0, -1], [10, 0], [10, 20], [11, 38], [3, 41], [-3, 38], [-10, 40], [-9, 20]]);
  }, 0.5);
  ctx.translate(card.x, card.y);
  ctx.rotate(card.turn);
  glow(ctx, 0, 20, 20 + wind * 12, accent, 0.2 + wind * 0.4);
  ctx.fillStyle = wind > 0.7 ? '#fff' : '#b01c78';
  for (const [k, w] of [12, 6, 13, 8, 12].entries()) ctx.fillRect(-6, 6 + k * 6, w, 3.4);
  ctx.restore();
  eye(ctx, hx - 6, hy + 3, 3, accent, wind, mood, 1);
  sleeve(false);
});

/** Penanggal: she left her body at the machine and went home without it. A small face in a storm of hair and wire. */
export const paintPenanggal = creature('penanggal', G, (ctx, { p, wind, hit, mood }, accent) => {
  const y = 66 + Math.sin(p) * 6 - wind * 6 + hit * 8;
  const hx = 112 - wind * 14 + hit * 14;
  const plugs: Point[] = [];
  glow(ctx, hx - 10, y + 26, 64, accent, 0.16 + wind * 0.25);
  lit(ctx, RIM, 2, 3, (l) => {
    for (let i = 0; i < 5; i++) {
      const s = (i - 2) / 2;
      const tx = hx - 24 + s * 32 - hit * 26 + Math.sin(p + i * 1.4) * 7;
      const ty = 128 + (i % 2) * 16 + Math.cos(p + i) * 4;
      l.fillStyle = ['#2b3350', '#3d4868', '#1a2032'][i % 3];
      rope(l, [[hx - 4 + s * 6, y + 20], [hx - 6 + s * 24, y + 38], [tx + s * 9 - 6, ty - 26], [tx, ty]], 6, 3.4);
      l.fillStyle = iron(l, ty - 5, ty + 9);
      shape(l, tx, ty, [[-5, -4], [5, -4], [5, 7], [-5, 7]]);
      plugs.push([tx, ty + 9]);
    }
    l.fillStyle = bone(l, hx - 10, y + 14, hx + 4, y + 80);
    for (let i = 0; i < 7; i++) {
      const bx = hx - 1 - i * 2.4 - hit * i * 3 + Math.sin(p - i * 0.5) * i;
      const by = y + 24 + i * 8;
      shape(l, bx, by, [[-8 + i * 0.7, -3], [0, -4.4], [8 - i * 0.7, -3], [6 - i * 0.5, 3], [0, 4], [-15 + i * 1.6, 5]]);
    }
  });
  lit(ctx, RIM, 2, 3, (l) => {
    const w = (i: number) => Math.sin(p + i * 0.9) * 5 - hit * 12;
    l.fillStyle = linear(l, hx - 90, y - 50, hx + 20, y + 60, '#48547a', '#212942', '#0c101d');
    shape(l, hx, y, [[24, -14], [8, -34], [-16, -40], [-42, -28 + wind * -8], [-66 + w(0), -34 - wind * 12], [-84 + w(1), -22 - wind * 16], [-62 + w(1), -18], [-52, -4],
      [-74 + w(2), 8], [-90 + w(3), 26], [-64 + w(3), 22], [-44, 22], [-52 + w(4), 44], [-66 + w(5), 58], [-40 + w(5), 52], [-22, 34], [-10, 18], [10, 4]]);
    for (const [i, k] of [-22, -4, 14].entries()) crease(l, 2, hx, y, [-4, -24 + i * 9], [-30, k], [-58 + w(i + 1), k + 6 + i * 6]);
  });
  lit(ctx, RIM, 1.5, 2.5, (l) => {
    l.fillStyle = bone(l, hx - 16, y - 20, hx + 22, y + 30);
    shape(l, hx, y, [[-18, -8], [-6, -21], [12, -20], [22, -6], [20, 10], [15, 22 + hit * 7], [5, 27 + hit * 9 + wind * 3], [-6, 18 + hit * 5], [-16, 8]]);
    sockets(l, [[hx - 3, y, 6.6, 8], [hx + 14, y, 5, 7.6]]);
    l.fillStyle = VOID;
    shape(l, hx + 6, y + 15, [[-9, 1], [0, -2], [9, 1], [6, 6 + hit * 8 + wind * 3], [0, 8 + hit * 10 + wind * 4], [-6, 6 + hit * 8 + wind * 3]]);
    l.fillStyle = '#f1ead8';
    for (const k of [-5, 0, 5]) blade(l, hx + 6 + k, y + 13, hx + 6 + k, y + 15, hx + 6 + k, y + 20, 3.4);
    // One lock falls between the eyes.
    l.fillStyle = '#1b2238';
    shape(l, hx, y, [[-20, -2], [-14, -20], [4, -26], [20, -16], [24, -4], [12, -13], [6, -14], [7, 2], [4, 13], [1, 0], [-3, -12], [-12, -8], [-15, 12]]);
    l.fillStyle = iron(l, y - 8, y + 10);
    ellipse(l, hx - 17, y + 5, 7, 8.5);
  });
  for (const [x, py] of plugs) glow(ctx, x, py, 11 + wind * 8, accent, 0.65 + wind * 0.3);
  glow(ctx, hx - 17, y + 5, 10, accent, 0.8);
  eye(ctx, hx - 3, y + 1, 3, accent, wind, mood, 1);
  eye(ctx, hx + 14, y + 1, 2.6, accent, wind, mood, -1);
});
