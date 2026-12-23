import { FLESH, VOID } from '../../src/palette.ts';
import { RIM, bone, creature, eye, hem, sockets } from './creature.ts';
import { TAU, blade, crease, ellipse, glow, linear, lit, rope, shape, type Ctx, type Point } from './draw.ts';

const G = 344;
const C = 192;

/** Bony fingers that fan out around an angle. */
function claws(l: Ctx, x: number, y: number, angle: number, length: number, spread: number, count: number, width: number): void {
  for (let i = 0; i < count; i++) {
    const a = angle + (i / (count - 1) - 0.5) * spread;
    const long = length * (1 - Math.abs(i / (count - 1) - 0.4) * 0.35);
    rope(l, [[x, y], [x + Math.cos(a) * long * 0.5, y + Math.sin(a) * long * 0.5], [x + Math.cos(angle + (a - angle) * 0.75) * long, y + Math.sin(angle + (a - angle) * 0.75) * long]], width, width * 0.35);
  }
}

/** The Antlered Abbot: a forest god that took vows and was buried in them. Antlers like a tree, on a hill that prays. */
export const paintAbbot = creature('abbot', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p) * 3 - wind * 4 + hit * 12;
  const hx = 200 + hit * 12 - wind * 12;
  const hy = 180 + bob + hit * 8;
  const staff = { x: 314 + hit * 8 - wind * 16, y: 152 - wind * 34 + hit * 20, tilt: hit * 16 - wind * 14 };
  const paw = { x: 74 - wind * 4 + hit * 70, y: 296 - wind * 178 + hit * 22 };
  const candles: Point[] = [];

  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = '#2b2422';
    rope(l, [[staff.x - 10 - staff.tilt, G - 6], [staff.x - 2, 250], [staff.x + staff.tilt, staff.y + 40], [staff.x + staff.tilt + 4, staff.y + 8], [staff.x + staff.tilt - 12, staff.y - 18], [staff.x + staff.tilt - 36, staff.y - 8], [staff.x + staff.tilt - 34, staff.y + 14], [staff.x + staff.tilt - 20, staff.y + 12]], 12, 7);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 60, 120, 260, G, '#4d5f52', '#253230', '#0b1114');
    shape(l, 0, bob * 0.6, [[58, 268], [62, 196], [92, 142], [142, 122], [204, 138], [250, 178], [278, 246], ...hem(306, 44, 326, 6, 26, p)]);
    for (const k of [0, 1, 2, 3, 4, 5]) crease(l, 3, 0, bob * 0.6, [112 + k * 26, 196 + (k % 2) * 16], [98 + k * 32, 252], [84 + k * 38 + Math.sin(p + k) * 3, 306]);
  });
  // Moss grew over the back while he prayed.
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 110, 0, 236, '#8dbb7a', '#4a7a55', '#1d3429');
    shape(l, 0, bob * 0.7, [[52, 214], [66, 156], [104, 118], [150, 106], [204, 122], [252, 162], [274, 214], [258, 206], [250, 236], [232, 200], [212, 226], [196, 188], [170, 232], [150, 192], [128, 246], [110, 200], [84, 250], [76, 210], [60, 238]]);
    for (const [x, y] of [[92, 160], [136, 136], [120, 176], [230, 176]]) crease(l, 2.4, x, y + bob * 0.7, [-9, 4], [0, -4], [10, 3]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = FLESH[1];
    rope(l, [[250, 196 + bob], [292, 208 + bob], [staff.x + staff.tilt * 0.4, staff.y + 74]], 30, 15);
    l.fillStyle = '#b7ad98';
    for (const k of [-1, 0, 1]) rope(l, [[staff.x - 11 + staff.tilt * 0.4, staff.y + 70 + k * 9], [staff.x + 12 + staff.tilt * 0.4, staff.y + 74 + k * 9]], 8, 6);
  });

  const beam = (l: Ctx, s: number) => {
    const at = (x: number, y: number): Point => [hx + s * x + (y < -80 ? Math.sin(p + s) * 1.5 : 0), hy + y];
    const tip = (points: Point[], w: number) => { rope(l, points, w, 3.4); candles.push(points[points.length - 1]); };
    tip([at(12, -24), at(48, -44), at(86, -78), at(98, -122), at(82, -146)], 17);
    tip([at(42, -40), at(48, -78), at(34, -112)], 11);
    tip([at(74, -66), at(112, -74), at(126, -106)], 10);
    tip([at(94, -100), at(72, -112), at(60, -138)], 8);
    l.fillStyle = '#6f9a63';
    for (const [x, y, d] of [[56, -48, 26], [80, -70, 34], [104, -76, 22]]) rope(l, [at(x, y), [hx + s * x + Math.sin(p + x) * 3, hy + y + d]], 7, 2);
    l.fillStyle = bone(l, 60, 20, 320, 160);
  };
  lit(ctx, RIM, 2.5, 3, (l) => {
    l.fillStyle = bone(l, 60, 20, 320, 160);
    beam(l, -1);
    beam(l, 1);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = '#5a7752';
    for (const k of [-2, -1, 0, 1, 2]) rope(l, [[hx + k * 9, hy + 40], [hx + k * 13, hy + 92], [hx + 6 + k * 9 + Math.sin(p + k) * 5, hy + 132 - Math.abs(k) * 16]], 13, 3);
    l.fillStyle = bone(l, hx - 34, hy - 36, hx + 36, hy + 88);
    shape(l, hx, hy, [[-20, -34], [0, -40], [22, -34], [37, -10], [30, 14], [18, 44], [19, 72], [10, 88 + hit * 6], [-6, 88 + hit * 6], [-14, 72], [-15, 44], [-29, 14], [-36, -10]]);
    for (const s of [-1, 1]) shape(l, hx + s * 34, hy - 18, [[0, 6], [s * 14, -10], [s * 34, -8], [s * 24, 6], [s * 8, 12]]);
    sockets(l, [[hx - 18, hy, 11.5, 14], [hx + 20, hy, 11, 14], [hx - 4, hy + 74, 4.4, 8], [hx + 9, hy + 74, 4.4, 8]]);
    crease(l, 2.6, hx, hy, [4, -38], [-3, -24], [5, -14], [0, -4]);
    crease(l, 2, hx, hy, [-8, 24], [-5, 44], [-7, 60]);
    crease(l, 2, hx, hy, [11, 24], [9, 44], [12, 60]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = FLESH[0];
    rope(l, [[104, 196 + bob], [62 - wind * 6 + hit * 18, 236 - wind * 60], [paw.x, paw.y]], 40, 24);
    l.fillStyle = '#c9bfab';
    claws(l, paw.x, paw.y, wind ? -1.5 : hit ? 0.6 : 1.5, 42 + wind * 12, 1.5, 4, 13);
  });
  for (const [x, y] of candles) {
    glow(ctx, x, y - 5, 15 + wind * 5, '255,206,130', 0.8);
    ctx.fillStyle = '#fff0c8';
    ellipse(ctx, x, y - 6, 3.2, 6);
  }
  glow(ctx, staff.x + staff.tilt - 20, staff.y, 34 + wind * 14, accent, 0.75 + wind * 0.25);
  eye(ctx, hx - 18, hy + 1, 5.4, accent, wind, mood, 1);
  eye(ctx, hx + 20, hy + 1, 5.4, accent, wind, mood, -1);
});

/** The Unsleeping Choir: a mask with too many mouths, held up by wings that each keep one great eye open. */
export const paintChoir = creature('choir', G, (ctx, { p, wind, hit, mood }, accent) => {
  const y = 178 + Math.sin(p) * 8 - wind * 10 + hit * 6;
  glow(ctx, C, y - 10, 172, accent, 0.26 + wind * 0.28);
  ctx.strokeStyle = `rgba(${accent},0.85)`;
  ctx.lineWidth = 6;
  for (const [a, length] of [[p * 0.125, 1.5], [p * 0.125 + 2.1, 1.3], [p * 0.125 + 4.1, 1.6]]) {
    ctx.beginPath();
    ctx.arc(C, y - 62, 82, a, a + length);
    ctx.stroke();
  }
  const eyes: [x: number, y: number, r: number, inner: number][] = [];
  const wing = (s: number, base: number, size: number, phase: number, tones: string[]) => lit(ctx, RIM, 2.5, 3.5, (l) => {
    const a = base + Math.sin(p + phase) * 0.1 - wind * 0.24 + hit * 0.36;
    const L = size * (1 + wind * 0.08);
    l.save();
    l.translate(C + s * 14, y - 4);
    l.scale(s, 1);
    l.rotate(a);
    l.fillStyle = linear(l, 0, 0, L, 0, ...tones);
    shape(l, 0, 0, [[0, -16], [L * 0.32, -L * 0.24], [L * 0.7, -L * 0.24], [L, -L * 0.08], [L * 0.86, L * 0.02], [L * 0.95, L * 0.15], [L * 0.75, L * 0.14], [L * 0.78, L * 0.31], [L * 0.57, L * 0.22], [L * 0.54, L * 0.4], [L * 0.38, L * 0.25], [L * 0.3, L * 0.38], [L * 0.18, L * 0.2], [0, 18]]);
    for (const [x0, y0, x1, y1] of [[0.62, -0.14, 0.9, -0.07], [0.7, 0.04, 0.88, 0.12], [0.6, 0.12, 0.72, 0.25], [0.42, 0.14, 0.51, 0.31], [0.26, 0.12, 0.29, 0.28]]) crease(l, 2.4, 0, 0, [L * x0, L * y0], [L * (x0 + x1) / 2, L * (y0 + y1) / 2 - 3], [L * x1, L * y1]);
    l.fillStyle = bone(l, L * 0.3, -L * 0.14, L * 0.65, L * 0.14);
    shape(l, L * 0.46, -L * 0.03, [[-L * 0.19, 0], [-L * 0.08, -L * 0.1], [L * 0.07, -L * 0.1], [L * 0.19, 0], [L * 0.07, L * 0.1], [-L * 0.08, L * 0.1]]);
    l.fillStyle = VOID;
    shape(l, L * 0.46, -L * 0.03, [[-L * 0.145, 0], [-L * 0.06, -L * 0.07], [L * 0.05, -L * 0.07], [L * 0.145, 0], [L * 0.05, L * 0.07], [-L * 0.06, L * 0.07]]);
    l.restore();
    const [u, v] = [L * 0.46, -L * 0.03];
    eyes.push([C + s * (14 + u * Math.cos(a) - v * Math.sin(a)), y - 4 + u * Math.sin(a) + v * Math.cos(a), size * 0.045, s]);
  });
  for (const s of [-1, 1]) wing(s, 0.78, 118, 2, ['#0e1322', '#2a3350', '#5d678a']);
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, 0, y, 0, G, '#46506e', '#1f2740', '#090c17');
    const sway = Math.sin(p) * 10 - hit * 24;
    shape(l, C, y, [[-32, -10], [32, -10], [40, 40], [30, 78], [24 + sway * 0.4, 112], [16 + sway, 156], [4 + sway * 0.7, 118], [-4 + sway * 0.8, 148], [-14 + sway * 0.5, 108], [-26 + sway * 0.6, 128], [-32, 78], [-40, 40]]);
    for (const k of [-18, -6, 6, 18]) crease(l, 2.6, C, y, [k * 0.7, 30], [k * 1.2, 66], [k * 0.9 + sway * 0.4, 100]);
  });
  for (const s of [-1, 1]) wing(s, 0.12, 146, 1, ['#10162a', '#343f60', '#808bb0']);
  for (const s of [-1, 1]) wing(s, -0.56, 158, 0, ['#141b32', '#46527a', '#b3bcd8']);
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = bone(l, C - 32, y - 112, C + 36, y + 58);
    shape(l, C, y, [[0, -118], [22, -104], [37, -70], [35, -28], [24, 14], [12, 44 + hit * 8], [0, 56 + hit * 12], [-12, 44 + hit * 8], [-24, 14], [-35, -28], [-37, -70], [-22, -104]]);
    crease(l, 2.4, C, y, [-30, -46], [-12, -52], [0, -49], [12, -52], [30, -46]);
    for (const s of [-1, 1]) {
      crease(l, 2.6, C + s * 17, y - 34, [-9, 0], [0, 4], [9, 0]);
      crease(l, 2, C + s * 17, y - 30, [0, 2], [-s * 2, 22], [-s * 6, 40]);
    }
    // Three mouths, and no two of them agree on the note.
    const sing = (k: number) => 0.55 + Math.sin(p * 2 + k * 2.1) * 0.3 + hit * 0.8 + wind * 0.3;
    sockets(l, [[C, y - 76, 15, 11], [C + 1, y - 18, 8, 6 * sing(0) + 1], [C - 2, y + 6, 10, 8 * sing(1) + 1], [C + 1, y + 32 + hit * 5, 7, 7 * sing(2) + 1]]);
  });
  for (const [x, ey, r, s] of eyes) eye(ctx, x, ey, r, accent, wind, mood, s);
  eye(ctx, C, y - 76, 5.4, accent, wind, mood, 0);
});

/** The Weigher of Hearts: judge of a court that burned. The scales hang from his own horns. */
export const paintWeigher = creature('weigher', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 3 + hit * 14 - wind * 8;
  const lean = hit * 12 - wind * 10;
  const hx = 184 + lean;
  const hy = 134 + bob + wind * 6;
  const tilt = Math.sin(p) * 5 + wind * 14 - hit * 10;
  const heart = { x: 176 + lean * 0.5, y: 236 + bob };
  const step = (phase: number) => (wind || hit ? 0 : Math.sin(p + phase) * 10);
  const fist = (far: boolean) => ({
    x: far ? 304 - wind * 22 + hit * 16 + step(0) : 74 - wind * 8 + hit * 58 + step(Math.PI),
    y: 306 - wind * 170 + hit * 12 - (wind || hit ? 0 : Math.max(0, Math.cos(p + (far ? 0 : Math.PI))) * 10),
  });
  const arm = (far: boolean) => lit(ctx, RIM, 3, 4, (l) => {
    const { x, y } = fist(far);
    const from: Point = far ? [252 + lean, 178 + bob] : [104 + lean, 180 + bob];
    l.fillStyle = far ? linear(l, 0, 150, 0, G, '#46404a', '#191823') : linear(l, 0, 150, 0, G, '#7d6f6c', '#3b343e', '#17151f');
    rope(l, [from, [(from[0] + x) / 2 + (far ? 28 : -28), (from[1] + y) / 2 - wind * 10], [x, y]], 58, 50);
    ellipse(l, x, y + 6, 34, 28);
    for (const k of [-1, 0, 1]) crease(l, 3, x + k * 15, y + 14, [0, -8], [1, 4], [0, 14]);
    crease(l, 3, x, y - 26, [-24, 4], [0, 9], [24, 4]);
    // The irons they tried to hold him with.
    l.fillStyle = '#8b7350';
    rope(l, [[x - 27, y - 28], [x, y - 22], [x + 27, y - 28]], 10, 10);
  });

  arm(true);
  lit(ctx, RIM, 3, 4, (l) => {
    for (const s of [-1, 1]) {
      l.fillStyle = s > 0 ? FLESH[2] : FLESH[1];
      rope(l, [[178 + s * 28, 270 + bob], [178 + s * 38, 304], [178 + s * 34, G - 16]], 42, 32);
      ellipse(l, 184 + s * 36, G - 8, 28, 10);
    }
    l.fillStyle = linear(l, 0, 250, 0, 330, '#6a3a30', '#24141a');
    shape(l, lean * 0.3, bob, [[126, 254], [178, 246], [232, 254], ...hem(240, 118, 306, 4, 20, p, 4)]);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 90, 140, 270, 290, '#75696a', '#3a343e', '#13121b');
    shape(l, lean * 0.7, bob, [[72, 188], [84, 150], [124, 130], [180, 138], [234, 130], [274, 150], [284, 188], [252, 228], [228, 268], [180, 282], [132, 268], [104, 228]]);
    crease(l, 3.4, lean * 0.7, bob, [104, 196], [138, 208], [162, 200]);
    crease(l, 3.4, lean * 0.7, bob, [252, 196], [218, 208], [194, 200]);
    l.fillStyle = VOID;
    shape(l, heart.x, heart.y, [[0, -26], [18, -20], [30, -4], [16, 6], [20, 26], [2, 20], [-14, 28], [-14, 8], [-30, 0], [-14, -12]]);
  });

  const ends: Point[] = [[hx - 116, hy - 70 + tilt], [hx + 116, hy - 70 - tilt]];
  lit(ctx, RIM, 2, 3, (l) => {
    for (const [i, [x, y]] of ends.entries()) {
      const swing = Math.sin(p + i * 2) * 6 - hit * 16 + wind * 10;
      l.strokeStyle = '#a58a5e';
      l.lineWidth = 2.6;
      for (const k of [-22, 0, 22]) {
        l.beginPath();
        l.moveTo(x, y + 4);
        l.lineTo(x + swing + k, y + 78);
        l.stroke();
      }
      l.fillStyle = linear(l, 0, y + 74, 0, y + 98, '#c9a468', '#5d4a33');
      shape(l, x + swing, y + 78, [[-29, -4], [0, -1], [29, -4], [18, 14], [0, 19], [-18, 14]]);
      // One pan holds a heart. The other has waited for a feather for a long time.
      if (i === 0) {
        l.fillStyle = '#8f3f2c';
        shape(l, x + swing, y + 70, [[0, -10], [9, -15], [15, -6], [0, 10], [-15, -6], [-9, -15]]);
      }
    }
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = bone(l, hx - 120, hy - 110, hx + 120, hy);
    for (const [i, s] of [-1, 1].entries()) {
      const [x, y] = ends[i];
      rope(l, [[hx + s * 14, hy - 22], [hx + s * 48, hy - 46 - s * tilt * 0.4], [hx + s * 88, hy - 56 - s * tilt * 0.8], [x, y], [x + s * 10, y - 34]], 27, 4);
      for (const k of [0, 1, 2]) crease(l, 2.4, hx + s * (40 + k * 17), hy - 44 - k * 5 - s * tilt * 0.5, [-3, -11], [2, 0], [-1, 11]);
    }
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    const gape = 6 + hit * 26 + wind * 12;
    l.fillStyle = '#8f8474';
    shape(l, hx, hy, [[-24, 16], [20, 24], [66, 26 + gape * 0.7], [104, 24 + gape], [106, 36 + gape], [60, 48 + gape * 0.8], [6, 46], [-26, 34]]);
    l.fillStyle = '#f6f0de';
    for (let i = 0; i < 6; i++) blade(l, hx + 26 + i * 14, hy + 30 + gape * (0.35 + i * 0.12), hx + 26 + i * 14, hy + 22 + gape * 0.4, hx + 28 + i * 14, hy + 13 + gape * (0.2 + i * 0.11), 8);
    l.fillStyle = bone(l, hx - 34, hy - 40, hx + 90, hy + 40);
    shape(l, hx, hy, [[-38, -4], [-28, -32], [2, -42], [28, -34], [46, -18], [80, -12], [108, -14], [122, 0], [116, 16], [84, 22], [40, 26], [-6, 32], [-32, 20]]);
    l.fillStyle = '#f6f0de';
    for (let i = 0; i < 7; i++) blade(l, hx + 20 + i * 14.5, hy + 22 - i, hx + 20 + i * 14.5, hy + 32, hx + 22 + i * 14.5, hy + 39 - i + (i % 2) * 5, 9);
    sockets(l, [[hx + 12, hy - 10, 14, 11], [hx + 108, hy - 2, 5, 4]]);
    l.fillStyle = bone(l, hx - 10, hy - 40, hx + 40, hy);
    shape(l, hx + 12, hy - 22, [[-24, 2], [-4, -10], [22, 0], [26, 10], [4, 2], [-20, 8]]);
    crease(l, 2.4, hx, hy, [38, 4], [62, 2], [90, 4]);
    crease(l, 2.4, hx, hy, [-24, 10], [-12, 16], [-14, 26]);
  });
  // The bands of his office.
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = linear(l, 0, 170, 0, 214, '#d8cfba', '#8d8474');
    for (const s of [-1, 1]) shape(l, hx - 22 + s * 9, hy + 40, [[-7, 0], [7, 0], [10 + s * 3, 36 + Math.sin(p + s) * 2], [-8 + s * 3, 38 + Math.sin(p + s) * 2]]);
  }, 0.55);
  arm(false);

  glow(ctx, heart.x, heart.y, 60 + wind * 28, accent, 0.7 + wind * 0.3);
  ctx.fillStyle = '#fff2cf';
  const beat = 1 + Math.sin(p * 2) * 0.12 + wind * 0.3;
  shape(ctx, heart.x, heart.y + 2, ([[0, -5], [7, -10], [12, -3], [0, 12], [-12, -3], [-7, -10]] as Point[]).map(([x, y]) => [x * beat, y * beat] as const));
  eye(ctx, hx + 13, hy - 8, 5.2, accent, wind, mood, 1);
});

/** The Headless Huntsman: a storm of a cloak on a horse that is mostly neck. He holds up his own head to see by. */
export const paintHuntsman = creature('huntsman', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p * 2) * 5 - wind * 8 + hit * 8;
  const rear = wind * 24 - hit * 10;
  const chest = { x: 160 - wind * 10 + hit * 18, y: 132 + bob - rear * 0.5 };
  const lamp = { x: 246 - wind * 26 + hit * 40, y: 62 + bob - wind * 26 + hit * 34 + Math.sin(p) * 3 };
  const horse = { x: 318 + hit * 18 - wind * 26, y: 172 + bob - rear * 1.4 + hit * 10 };

  const leg = (l: Ctx, x: number, y: number, phase: number, far: boolean) => {
    const front = x > 200;
    const stride = hit ? (front ? 36 : -36) * Math.min(1, hit) : Math.sin(p + phase) * 28;
    const lift = Math.max(0, Math.cos(p + phase)) * 22 + (front ? rear * 1.4 : 0);
    const fx = x + stride + (front ? wind * 12 : 0);
    const fy = G - 6 - lift;
    l.fillStyle = far ? '#11151f' : linear(l, 0, 220, 0, G, '#46516c', '#161c2b');
    rope(l, [[x, y], [x + (front ? 10 : -14) + stride * 0.35, (y + fy) / 2 - 2], [fx - 2, fy - 22], [fx, fy - 6]], 24, 8);
    l.fillStyle = far ? '#343a4c' : '#b7ad98';
    shape(l, fx + 3, fy - 4, [[-9, 8], [-6, -8], [5, -8], [13, 8]]);
  };
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    leg(l, 122, 232 + bob, Math.PI, true);
    leg(l, 246, 226 + bob - rear * 0.5, 0.6, true);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 150, 0, 274, '#56627f', '#2a344c', '#0e131f');
    // Barrel, chest and neck are one long wave.
    shape(l, 0, bob, [[92, 214], [130, 190], [196, 196 - rear * 0.3], [232, 176 - rear * 0.7], [254, 132 - rear], [290 + hit * 12 - wind * 14, 108 - rear * 1.2], [330 + hit * 16 - wind * 24, 128 - rear * 1.3], [330 + hit * 16 - wind * 24, 152 - rear * 1.3], [300 + hit * 10 - wind * 14, 150 - rear], [286, 184 - rear * 0.8], [276, 226 - rear * 0.6], [246, 252 - rear * 0.4], [196, 238], [140, 254], [100, 246]]);
    l.fillStyle = '#d3cab6';
    for (const k of [0, 1, 2, 3]) rope(l, [[212 + k * 13, 200 + bob - rear * 0.4], [220 + k * 13, 218 + bob - rear * 0.4], [210 + k * 12, 236 + bob - rear * 0.4]], 5.5, 3);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    // The mane stands up like cold flame.
    l.fillStyle = linear(l, 220, 80, 300, 200, '#7f92bd', '#34436a', '#151c30');
    const w = (i: number) => Math.sin(p + i) * 5 - hit * 12;
    shape(l, 0, bob - rear * 0.95, [[330 - wind * 24 + hit * 16, 122], [306 - wind * 14, 88 + w(0) * 0.4], [298, 104], [272 + w(1), 74], [272, 102], [240 + w(2), 88], [252, 118], [214 + w(3), 114], [238, 142], [204 + w(4), 152], [234, 170], [262, 140], [294, 118]]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.save();
    l.translate(horse.x, horse.y - 22);
    l.rotate(0.95 - wind * 0.45 + hit * 0.1);
    l.fillStyle = bone(l, -24, -24, 60, 28);
    shape(l, 0, 0, [[-24, -8], [-10, -24], [12, -20], [42, -11], [60, -8], [66, 4], [56, 14], [30, 13], [8, 20], [-16, 18]]);
    l.fillStyle = '#8f8474';
    shape(l, 0, 0, [[-8, 20], [18, 17], [54, 18 + hit * 9], [50, 27 + hit * 10], [16, 28 + hit * 4]]);
    for (const s of [0, 1]) blade(l, -14 + s * 11, -18, -18 + s * 11, -34, -10 + s * 11, -44, 11);
    sockets(l, [[2, -4, 9.6, 9], [58, 0, 4.4, 3.6]]);
    l.restore();
  });
  lit(ctx, RIM, 3, 4, (l) => {
    // The cloak is the largest thing in the picture.
    l.fillStyle = linear(l, 30, 100, 200, 300, '#4e5a7c', '#232c47', '#090d18');
    const w = (i: number) => Math.sin(p + i * 0.9) * 8;
    shape(l, 0, 0, [[chest.x + 20, chest.y - 22], [chest.x - 18, chest.y - 30], [104 - hit * 10, 128 + bob + w(0) * 0.4], [62 - hit * 16, 150 + bob + w(1)], [18 + wind * 14, 160 + bob + w(2)], [44, 186 + bob], [12 + wind * 12, 214 + bob + w(3)], [52, 226 + bob], [28 + wind * 8, 270 + bob + w(4)], [78, 262 + bob], [72, 304 + bob + w(5)], [112, 274 + bob], [128, 312 + bob + w(6)], [152, 262 + bob], [188, 268 + bob], [202, 208 + bob], [chest.x + 36, chest.y + 24]]);
    for (const [i, ty] of [172, 220, 268, 292].entries()) crease(l, 3, 0, bob, [chest.x - 16, chest.y + 6 + i * 12 - bob], [104 + i * 9, 160 + i * 20], [44 + i * 22, ty + w(i + 2) * 0.6]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    leg(l, 136, 238 + bob, 0, false);
    leg(l, 260, 228 + bob - rear * 0.5, Math.PI + 0.6, false);
    l.fillStyle = FLESH[0];
    rope(l, [[178, 212 + bob - rear * 0.3], [212, 236 + bob - rear * 0.3], [198, 282 + bob - rear * 0.3]], 32, 16);
    l.fillStyle = '#8f8474';
    shape(l, 198, 284 + bob - rear * 0.3, [[-9, -8], [9, -8], [26, 4], [24, 10], [-9, 10]]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, chest.x - 40, chest.y - 30, chest.x + 40, chest.y + 80, '#6c7899', '#2e3852', '#111624');
    shape(l, chest.x, chest.y, [[-36, -14], [0, -22], [38, -12], [36, 24], [30, 62], [28, 88], [-14, 88], [-28, 50]]);
    for (const k of [0, 1, 2]) {
      crease(l, 3, chest.x, chest.y + 14 + k * 20, [-22, 0], [4, 7], [28, -2]);
      l.fillStyle = '#c9bfab';
      ellipse(l, chest.x + 6, chest.y + 8 + k * 20, 3.6, 3.6);
    }
    // A collar for a neck that is not there.
    l.fillStyle = linear(l, 0, chest.y - 62, 0, chest.y - 8, '#8794b8', '#3a4563');
    shape(l, chest.x, chest.y - 12, [[-26, 4], [-38, -28], [-34, -46], [-16, -20], [0, -14], [18, -20], [36, -44], [38, -26], [27, 4], [0, 10]]);
    l.fillStyle = VOID;
    ellipse(l, chest.x, chest.y - 25, 17, 7);
  });
  const whip = { x: 96 - wind * 14 + hit * 46, y: 176 + bob - wind * 86 + hit * 10 };
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = bone(l, 20, 60, 140, 260);
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = whip.x - t * (62 - hit * 40) + Math.sin(t * 7 + p) * 11 * t;
      const y = whip.y + t * (78 - wind * 120) + Math.cos(t * 6 + p) * 8 * t;
      shape(l, x, y, [[-8 + t * 4, 0], [0, -6 + t * 3], [8 - t * 4, 0], [0, 6 - t * 3]]);
    }
    l.fillStyle = FLESH[0];
    rope(l, [[chest.x - 26, chest.y], [chest.x - 60, chest.y + 26 - wind * 34], [whip.x, whip.y]], 27, 14);
    rope(l, [[chest.x + 28, chest.y - 2], [chest.x + 62, chest.y - 2 - wind * 14], [lamp.x - 2, lamp.y + 4]], 28, 14);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = '#202943';
    for (let i = 0; i < 7; i++) rope(l, [[lamp.x - 6 + i * 2, lamp.y], [lamp.x - 14 + i * 5, lamp.y + 12], [lamp.x - 17 + i * 6, lamp.y + 30]], 7, 5);
    l.fillStyle = bone(l, lamp.x - 22, lamp.y + 12, lamp.x + 28, lamp.y + 72);
    shape(l, lamp.x + 2, lamp.y + 38, [[-23, -8], [-13, -24], [6, -27], [22, -18], [25, 0], [18, 14], [16, 30 + hit * 6], [2, 35 + hit * 7], [-8, 28 + hit * 5], [-12, 14], [-22, 6]]);
    sockets(l, [[lamp.x - 5, lamp.y + 35, 8, 9.4], [lamp.x + 16, lamp.y + 35, 7, 9]]);
    l.fillStyle = VOID;
    shape(l, lamp.x + 7, lamp.y + 58, [[-11, -3], [0, 1], [11, -4], [9, 5 + hit * 7], [0, 8 + hit * 7], [-9, 5 + hit * 6]]);
  });
  for (const [k, w, h] of [[0, 15, 50], [1, 8, 30]]) {
    ctx.fillStyle = k ? 'rgba(236,248,255,0.9)' : `rgba(${accent},0.75)`;
    const tip = Math.sin(p * 2 + k) * 8 - 12;
    shape(ctx, chest.x, chest.y - 26, [[-w * 0.8, 0], [-w * 1.1, -h * 0.35], [-w * 0.3 + tip * 0.4, -h * 0.62], [tip, -h - wind * 16], [w * 0.5 + tip * 0.2, -h * 0.6], [w * 1.1, -h * 0.3], [w * 0.8, 0]]);
  }
  glow(ctx, chest.x, chest.y - 48, 48 + wind * 4, accent, 0.6);
  glow(ctx, lamp.x + 4, lamp.y + 38, 62 + wind * 8, accent, 0.55 + wind * 0.35);
  eye(ctx, lamp.x - 5, lamp.y + 36, 4.4, accent, wind, mood, 1);
  eye(ctx, lamp.x + 16, lamp.y + 36, 4, accent, wind, mood, -1);
  eye(ctx, horse.x + 3, horse.y - 23, 3.8, accent, wind, mood, 1);
});

/** The Drowned Matron: they hung a millstone on her to see if she would float. She walked back, and kept it. */
export const paintMatron = creature('matron', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.sin(p) * 5 - wind * 8 + hit * 10;
  const hx = 184 + hit * 20 - wind * 10;
  const hy = 106 + bob + wind * 6;
  const stone = { x: 180 + hit * 8 - wind * 4, y: 186 + bob, turn: -0.07 + Math.sin(p) * 0.03 + wind * 0.08 - hit * 0.1 };
  const pot = { x: 306, y: 300 };
  const reach = (s: number) => (s < 0
    ? { x: 52 - wind * 2 + hit * 62, y: 276 - wind * 196 + hit * 6 + bob }
    : { x: 306 - wind * 6 + hit * 14, y: 252 - wind * 176 + hit * 8 + bob });
  const arm = (s: number) => lit(ctx, RIM, 2.5, 3.5, (l) => {
    const { x, y } = reach(s);
    const from: Point = [stone.x + s * 62, stone.y + 24];
    l.fillStyle = FLESH[s < 0 ? 0 : 1];
    rope(l, [from, [stone.x + s * 118, stone.y + 62 - wind * 70], [x, y]], 25, 13);
    l.fillStyle = '#c4baa5';
    claws(l, x, y, wind ? -1.57 : hit ? 0.7 : 1.57, 52, 1.3, 4, 10);
  });

  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 190, 0, G, '#5d6b5e', '#29363a', '#0a0f14');
    shape(l, 0, bob * 0.5, [[112, 200], [180, 188], [250, 200], [268, 262], ...hem(288, 66, 330, 6, 34, p, 6), [90, 262]]);
    for (const k of [0, 1, 2, 3, 4]) crease(l, 3, 0, 0, [122 + k * 28, 236], [112 + k * 33, 276], [102 + k * 39 + Math.sin(p + k) * 4, 316]);
  });
  // Weed that came up with her.
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    for (let i = 0; i < 8; i++) {
      l.fillStyle = i % 2 ? '#7d9c5c' : '#4b6b48';
      const x = 100 + i * 23;
      rope(l, [[x, 214 + bob], [x - 5 + Math.sin(p + i) * 4, 250], [x - 6 + Math.sin(p + i * 0.7) * 8, 278 + (i % 3) * 16]], 12, 3);
    }
  });
  arm(1);
  lit(ctx, RIM, 3, 4, (l) => {
    l.save();
    l.translate(stone.x, stone.y);
    l.rotate(stone.turn);
    l.fillStyle = linear(l, 0, -10, 0, 66, '#6b7688', '#343d4d', '#141923');
    shape(l, 0, 0, [[-122, 2], [-108, -24], [108, -24], [122, 2], [118, 34], [84, 56], [30, 68], [-30, 68], [-84, 56], [-118, 34]]);
    for (const [x, d] of [[-96, 34], [-62, 46], [-24, 53], [16, 53], [56, 47], [92, 36]]) crease(l, 3, x, 10, [0, d * 0.25], [3, d * 0.6], [1, d]);
    l.fillStyle = linear(l, -110, -40, 110, 40, '#c3cad3', '#8a95a6', '#525d70');
    ellipse(l, 0, 0, 122, 41);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.2;
      crease(l, 2.6, 0, 0, [Math.cos(a) * 52, Math.sin(a) * 17], [Math.cos(a + 0.09) * 82, Math.sin(a + 0.09) * 27], [Math.cos(a + 0.04) * 108, Math.sin(a + 0.04) * 35]);
    }
    crease(l, 4, 0, 0, [-118, 6], [-92, 14], [-84, 26], [-70, 30]);
    l.fillStyle = VOID;
    ellipse(l, 0, 0, 42, 14);
    l.restore();
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = FLESH[0];
    rope(l, [[stone.x, stone.y + 6], [(stone.x + hx) / 2, hy + 62], [hx + 2, hy + 24]], 32, 25);
    crease(l, 2.4, 0, 0, [stone.x - 5, stone.y - 6], [(stone.x + hx) / 2 - 4, hy + 60], [hx - 4, hy + 44]);
    l.fillStyle = '#8f8468';
    rope(l, [[stone.x - 20, stone.y - 6], [stone.x, stone.y + 1], [stone.x + 20, stone.y - 6]], 9, 9);
  });
  const hair = (l: Ctx, k: number, long: number, w: number) => rope(l, [[hx + k * 0.6, hy - 30], [hx + k * 1.25, hy + 14], [hx + k * 1.35 + Math.sin(p + k) * 4, hy + 54], [hx + k * 1.7 + Math.sin(p + k * 0.7) * 6 - hit * 10, hy + long]], w, 3);
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = '#2b3a3a';
    for (const [k, long] of [[-40, 142], [-31, 110], [32, 118], [41, 150]]) hair(l, k, long, 17);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = bone(l, hx - 34, hy - 38, hx + 38, hy + 60);
    shape(l, hx, hy, [[-28, -18], [0, -40], [30, -18], [32, 8], [24, 30], [20, 50 + hit * 12], [6, 60 + hit * 16], [-10, 50 + hit * 12], [-22, 30], [-31, 8]]);
    sockets(l, [[hx - 14, hy + 2, 11.5, 14], [hx + 17, hy + 2, 10.5, 13.6]]);
    l.fillStyle = VOID;
    shape(l, hx + 4, hy + 38, [[-13, 0], [0, -5], [14, 0], [9, 9 + hit * 16 + wind * 4], [0, 12 + hit * 18 + wind * 5], [-8, 9 + hit * 15 + wind * 4]]);
    crease(l, 2.2, hx, hy, [-16, 18], [-18, 32], [-14, 42]);
    crease(l, 2.2, hx, hy, [20, 18], [22, 32], [18, 42]);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, hx - 40, hy - 60, hx + 40, hy + 40, '#55696a', '#2b3a3c', '#111a1c');
    shape(l, hx, hy, [[-2, -34], [-18, -14], [-34, 22], [-40, 66 + Math.sin(p) * 4], [-50, 26], [-46, -20], [-26, -50], [4, -58], [34, -48], [50, -16], [52, 30], [42, 74 + Math.sin(p + 1) * 4], [36, 24], [20, -14]]);
    crease(l, 2.4, hx, hy, [-6, -50], [-28, -28], [-42, 16]);
    crease(l, 2.4, hx, hy, [10, -50], [34, -26], [44, 20]);
    // A crown of river reeds.
    for (const [i, k] of [-30, -17, -3, 12, 26].entries()) {
      l.fillStyle = i % 2 ? '#7d9c5c' : '#5d7a4c';
      const top = -86 + Math.abs(k) * 0.7 + (i % 2) * 10;
      rope(l, [[hx + k * 0.9, hy - 46 + Math.abs(k) * 0.3], [hx + k * 1.15, hy - 66], [hx + k * 1.4 + Math.sin(p + i) * 3, hy + top]], 5, 3);
      l.fillStyle = '#7a5c42';
      rope(l, [[hx + k * 1.3 + Math.sin(p + i) * 2, hy + top + 12], [hx + k * 1.42 + Math.sin(p + i) * 3, hy + top - 4]], 10, 9);
    }
  });
  arm(-1);
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = linear(l, pot.x - 40, pot.y - 30, pot.x + 40, pot.y + 44, '#7d889b', '#363f50', '#0f141e');
    for (const s of [-1, 1]) rope(l, [[pot.x + s * 22, pot.y + 26], [pot.x + s * 28, G - 3]], 11, 7);
    shape(l, pot.x, pot.y, [[-34, -16], [34, -16], [44, 6], [34, 30], [0, 38], [-34, 30], [-44, 6]]);
    rope(l, [[pot.x - 38, pot.y - 17], [pot.x, pot.y - 12], [pot.x + 38, pot.y - 17]], 13, 13);
  });
  ctx.fillStyle = `rgba(${accent},0.9)`;
  ellipse(ctx, pot.x, pot.y - 20, 33, 7);
  glow(ctx, pot.x, pot.y - 26, 56 + wind * 20, accent, 0.55 + wind * 0.4);
  ctx.fillStyle = 'rgba(250,255,226,0.9)';
  for (const k of [0, 1, 2, 3]) {
    const t = ((p / TAU) * 2 + k * 0.27) % 1;
    ellipse(ctx, pot.x - 20 + k * 13, pot.y - 22 - t * (22 + wind * 26), 5 * (1 - t) + 1, 5 * (1 - t) + 1);
  }
  for (const s of [-1, 1]) glow(ctx, reach(s).x, reach(s).y - wind * 20, 26 + wind * 22, accent, wind * 0.75 + 0.06);
  eye(ctx, hx - 14, hy + 3, 5.4, accent, wind, mood, 1);
  eye(ctx, hx + 17, hy + 3, 5, accent, wind, mood, -1);
});

const brass = (l: Ctx, x0: number, y0: number, x1: number, y1: number) => linear(l, x0, y0, x1, y1, '#c29a68', '#6b4e3e', '#1f1820');

/** The Brazen Overseer: a clock that grew legs and a fist. It counted the workers in, and still waits to count them out. */
export const paintOverseer = creature('overseer', G, (ctx, { p, wind, hit, mood }, accent) => {
  const bob = Math.abs(Math.sin(p)) * -5 - wind * 4 + hit * 12;
  const lean = hit * 10 - wind * 8;
  const dial = { x: 168 + lean, y: 204 + bob };
  const hx = 196 + lean * 1.4;
  const hy = 92 + bob + hit * 6;
  const stamp = { x: 304 + hit * 14 - wind * 34, y: 270 - wind * 176 + hit * 18 + Math.sin(p) * 2, turn: hit * 0.12 - wind * 0.4 };
  const pipes = [[96, 74, 34], [132, 104, 25]] as const;

  for (const [x, y] of pipes) glow(ctx, x + lean, y + bob, 46, accent, 0.25 + wind * 0.35);
  lit(ctx, RIM, 3, 4, (l) => {
    for (const [x, y, w] of pipes) {
      l.fillStyle = linear(l, x - w / 2 + lean, 0, x + w / 2 + lean, 0, '#8a95ae', '#39425a', '#121726');
      rope(l, [[x + 6 + lean, 176 + bob], [x + lean, y + 10 + bob]], w, w);
      rope(l, [[x - w * 0.55 + lean, y + 10 + bob], [x + w * 0.55 + lean, y + 10 + bob]], 13, 13);
      crease(l, 3, x + lean, y + 40 + bob, [-w / 2, 0], [0, 4], [w / 2, 0]);
      l.fillStyle = VOID;
      ellipse(l, x + lean, y + 5 + bob, w * 0.42, 4.6);
    }
  });
  lit(ctx, RIM, 3, 4, (l) => {
    for (const s of [1, -1]) {
      const step = wind || hit ? 0 : Math.sin(p + (s > 0 ? 0 : Math.PI)) * 12;
      const lift = wind || hit ? 0 : Math.max(0, Math.cos(p + (s > 0 ? 0 : Math.PI))) * 8;
      l.fillStyle = s > 0 ? '#2a2530' : brass(l, 0, 260, 0, G);
      rope(l, [[170 + s * 40, 268 + bob], [170 + s * 52 + step * 0.4, 298 + bob * 0.4], [170 + s * 44 + step, G - 18 - lift]], 26, 24);
      shape(l, 174 + s * 46 + step, G - 10 - lift, [[-26, 8], [-20, -12], [16, -12], [34, 2], [34, 8]]);
    }
  });
  // The thin arm drags the tags of everyone who clocked in.
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = '#3f465c';
    const [lx, ly] = [48 - hit * 6 + Math.sin(p) * 5, 252 + bob - wind * 18];
    rope(l, [[92 + lean, 170 + bob], [48, 196 + bob], [lx, ly]], 20, 13);
    l.fillStyle = '#c4baa5';
    claws(l, lx, ly, 1.6, 30, 1.1, 4, 8);
    l.fillStyle = '#aab3c4';
    for (let i = 0; i < 7; i++) {
      const sway = Math.sin(p + i * 0.5) * i;
      shape(l, lx + sway + (i % 2 ? 9 : -9), ly + 34 + i * 8, [[-6, -6], [5, -7], [7, 7], [-5, 8]]);
    }
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = brass(l, 80, 120, 250, 300);
    shape(l, dial.x, dial.y, [[-98, -14], [-86, -58], [-44, -88], [10, -94], [62, -82], [96, -48], [102, 4], [86, 54], [46, 86], [0, 94], [-48, 86], [-88, 48]]);
    l.fillStyle = '#2a2126';
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU;
      ellipse(l, dial.x + Math.cos(a) * 85, dial.y + Math.sin(a) * 81, 4.4, 4.4);
    }
    l.fillStyle = bone(l, dial.x - 72, dial.y - 72, dial.x + 72, dial.y + 72);
    ellipse(l, dial.x, dial.y, 72, 70);
    l.fillStyle = VOID;
    ellipse(l, dial.x, dial.y, 61, 59);
  });
  lit(ctx, RIM, 2.5, 3.5, (l) => {
    l.fillStyle = '#39364a';
    rope(l, [[hx - 12, hy + 50], [hx, hy + 20]], 36, 28);
    l.fillStyle = bone(l, hx - 26, hy - 26, hx + 32, hy + 42);
    shape(l, hx, hy, [[-25, -12], [0, -24], [27, -12], [29, 8], [22, 20], [22, 36 + hit * 8], [-10, 36 + hit * 8], [-14, 20], [-25, 8]]);
    sockets(l, [[hx - 8, hy + 2, 9, 10.4], [hx + 16, hy + 2, 8, 10]]);
    l.fillStyle = VOID;
    shape(l, hx + 6, hy + 26, [[-14, -3], [14, -3], [13, 5 + hit * 8], [-12, 5 + hit * 8]]);
    l.fillStyle = '#e8dfc9';
    for (let k = 0; k < 5; k++) rope(l, [[hx - 4 + k * 5.4, hy + 22], [hx - 4 + k * 5.4, hy + 27]], 4.2, 3.4);
    // Foreman's helmet, with a lamp that nobody relieved.
    l.fillStyle = brass(l, hx - 40, hy - 56, hx + 40, hy);
    shape(l, hx, hy - 10, [[-32, 2], [-29, -24], [-8, -42], [16, -40], [33, -20], [35, 0], [4, -6]]);
    shape(l, hx, hy - 10, [[-40, 8], [-24, -3], [4, -7], [34, -3], [56, 8], [30, 6], [0, 3], [-24, 7]]);
    l.fillStyle = '#39364a';
    ellipse(l, hx + 14, hy - 32, 10, 9);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = brass(l, 240, 120, 330, 300);
    rope(l, [[dial.x + 78, dial.y - 44], [314 - wind * 10, (dial.y - 44 + stamp.y) / 2 - 10 - wind * 8], [stamp.x, stamp.y - 14]], 58, 42);
    crease(l, 3.4, stamp.x, stamp.y - 34, [-20, 0], [0, 5], [20, 0]);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.translate(stamp.x, stamp.y);
    l.rotate(stamp.turn);
    l.fillStyle = linear(l, -40, -20, 40, 60, '#a3aec4', '#525e78', '#1c2233');
    shape(l, 0, 0, [[-22, -22], [22, -22], [26, 6], [48, 14], [52, 50], [44, 58], [-44, 58], [-52, 50], [-48, 14], [-26, 6]]);
    crease(l, 3.4, 0, 0, [-46, 24], [0, 28], [46, 24]);
    l.fillStyle = '#151824';
    shape(l, 0, 58, [[-42, -5], [42, -5], [38, 8], [-38, 8]]);
  });
  glow(ctx, dial.x, dial.y, 88 + wind * 30, accent, 0.5 + wind * 0.4);
  const hot = wind > 0.7 ? '#fff' : `rgb(${accent})`;
  ctx.fillStyle = hot;
  for (let i = 0; i < 12; i++) {
    // One hour fell off.
    if (i === 7) continue;
    const a = (i / 12) * TAU;
    rope(ctx, [[dial.x + Math.cos(a) * 42, dial.y + Math.sin(a) * 41], [dial.x + Math.cos(a) * (i % 3 ? 50 : 54), dial.y + Math.sin(a) * (i % 3 ? 49 : 52)]], i % 3 ? 4.5 : 8, i % 3 ? 4 : 7);
  }
  // The clock has one hand. It points at whoever is late.
  const point = -0.4 + Math.sin(p) * 0.12 - wind * 1.1 + hit * 0.8;
  ctx.fillStyle = hot;
  const along = (d: number, side: number): Point => [Math.cos(point) * d - Math.sin(point) * side, Math.sin(point) * d + Math.cos(point) * side];
  shape(ctx, dial.x, dial.y, [along(-14, 0), along(-4, -6), along(22, -4), along(40, 0), along(22, 4), along(-4, 6)]);
  for (const [i, [x, y]] of pipes.entries()) {
    for (const k of [0, 1, 2]) {
      const t = (p / TAU + k / 3 + i * 0.2) % 1;
      ctx.fillStyle = `rgba(${accent},${0.34 * (1 - t)})`;
      ellipse(ctx, x + lean + Math.sin(p + k) * 5 - t * 12, y + bob - t * 40, 8 + t * 12, 7 + t * 10);
    }
  }
  glow(ctx, stamp.x, stamp.y + 60, 34 + wind * 24, accent, 0.3 + wind * 0.45);
  glow(ctx, hx + 14, hy - 32, 20 + wind * 8, accent, 0.8);
  eye(ctx, hx - 8, hy + 3, 4.6, accent, wind, mood, 1);
  eye(ctx, hx + 16, hy + 3, 4.2, accent, wind, mood, -1);
});
