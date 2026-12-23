import { VOID } from '../../src/palette.ts';
import { bone, sockets } from './creature.ts';
import { callingTower, paintBlock } from './neon.ts';
import { blade, crease, ellipse, glow, limb, linear, lit, plant, rngFor, rope, shape, type Ctx, type Point } from './draw.ts';

const RIM = 'rgba(190,212,236,0.75)';
const LAMP = '255,178,96';
const GLOW = ['125,255,216', '190,150,255', '255,130,60', '212,234,255', '196,210,140'];
const G = 392;
/** The door of every house. `Place.answer` puts someone in it. */
const DOOR = { x: 224, top: 316, w: 28 };

/** Size of each column: half width, height above the usual, and which way it leans. */
const BUILDS = [{ w: 96, up: 0, lean: -12, lamp: -1 }, { w: 82, up: 40, lean: 14, lamp: 1 }, { w: 112, up: -34, lean: 8, lamp: -1 }];
type Build = (typeof BUILDS)[number];

function door(l: Ctx, tones: string[], sill = G): void {
  const { x, top, w } = DOOR;
  l.fillStyle = linear(l, 0, top, 0, sill, ...tones);
  shape(l, x, 0, [[-w, sill + 1], [-w - 1, top + 28], [-w * 0.7, top + 6], [0, top - 4], [w * 0.7, top + 6], [w + 1, top + 28], [w, sill + 1], [0, sill + 3]]);
  for (const k of [-0.4, 0.35]) crease(l, 2.4, x + k * w, 0, [0, top + 8], [k * 3, top + 40], [0, sill - 4]);
  for (const y of [top + 24, sill - 18]) crease(l, 3.4, x, y, [-w + 3, 0], [-4, 2]);
  l.fillStyle = '#c4b48e';
  ellipse(l, x + w * 0.62, top + 42, 3.6, 4.4);
}

/** A hole in a wall, with a frame that no longer has a right angle. */
function frame(l: Ctx, x: number, y: number, r: number, tones: string[]): void {
  l.fillStyle = linear(l, x - r, y - r, x + r, y + r, ...tones);
  shape(l, x, y, [[-r - 6, r + 5], [-r - 5, -r * 0.5], [-r * 0.5, -r - 9], [r * 0.6, -r - 8], [r + 6, -r * 0.4], [r + 7, r + 4]]);
  l.fillStyle = VOID;
  shape(l, x, y, [[-r, r], [-r, -r * 0.4], [-r * 0.4, -r - 2], [r * 0.5, -r - 1], [r, -r * 0.3], [r, r - 1]]);
}

/** Somebody is home. It is the only warm light besides a campfire. */
function lamplight(ctx: Ctx, x: number, y: number, r: number, person: boolean): void {
  glow(ctx, x, y, r * 4, LAMP, 0.7);
  ctx.fillStyle = linear(ctx, 0, y - r, 0, y + r, '#ffd88e', '#f08c40');
  const pane: Point[] = [[-r + 1, r - 1], [-r + 1, -r * 0.4], [-r * 0.4, -r - 1], [r * 0.5, -r], [r - 1, -r * 0.3], [r - 1, r - 2]];
  shape(ctx, x, y, pane);
  if (person) {
    ctx.fillStyle = 'rgba(60,24,20,0.85)';
    shape(ctx, x + 3, y, [[-r * 0.55, r - 1], [-r * 0.4, r * 0.3], [-r * 0.24, -r * 0.1], [-r * 0.2, -r * 0.5], [r * 0.16, -r * 0.5], [r * 0.24, -r * 0.1], [r * 0.42, r * 0.3], [r * 0.52, r - 1]]);
  }
  ctx.fillStyle = '#2a1b18';
  limb(ctx, x + 1, y - r, x, y, x - 1, y + r - 1, 3.4, 3);
  limb(ctx, x - r, y + 1, x, y - 1, x + r, y + 1, 3, 3.2);
}

/** Crooked houses. Every column is another size, and every row is another idea of what a home is. */
export function paintHouse(ctx: Ctx, col: number, row: number): void {
  if (row === 5) return paintBlock(ctx, col);
  [burrow, chapel, kiln, snowback, hull][row](ctx, BUILDS[col], col);
  plant(ctx, G + 4, 6);
}

/** Verdant Hollow: a small house under a hat of moss that is far too large for it. */
function burrow(ctx: Ctx, { w, up, lean, lamp }: Build, col: number): void {
  const rng = rngFor('burrow', col);
  const eave = 272 - up * 0.5;
  const top = 122 - up;
  const X = 224;
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = '#5a4a42';
    {
      const s = -Math.sign(lean) * w;
      rope(l, [[X + s * 0.5, eave - 40], [X + s * 0.72, eave - 96], [X + s * 0.6, eave - 126], [X + s * 0.86, eave - 150]], 24, 19);
    }
    l.fillStyle = linear(l, X - w, 0, X + w, 0, '#7b7a68', '#4a4c46', '#20262a');
    shape(l, X, 0, [[-w + 4, G + 2], [-w - 8, 350], [-w + 8, eave - 10], [0, eave - 30], [w - 8, eave - 10], [w + 8, 350], [w - 4, G + 2], [0, G + 6]]);
    for (let i = 0; i < 15; i++) crease(l, 2.4, X + (rng() - 0.5) * w * 1.8, 300 + rng() * 84, [-9, 2], [0, -5], [10, 1]);
    l.fillStyle = '#4b3a34';
    for (const s of [-1, 1]) rope(l, [[X + s * (w - 6), eave], [X + s * (w + 3), 330], [X + s * (w + 6), 372], [X + s * (w + 26), G]], 18, 10);
    door(l, ['#8a6448', '#4e3730', '#221819']);
    for (const s of [-1, 1]) frame(l, X + s * w * 0.62, 330 - up * 0.2, 16, ['#6b5442', '#2c2220']);
  });
  lamplight(ctx, X + lamp * w * 0.62, 330 - up * 0.2, 16, col !== 1);
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, X - w, top, X + w, eave + 40, '#8fc79a', '#3f7a60', '#173632');
    const drip: Point[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = 1 - i / 6;
      drip.push([u * (w + 50), eave + 22 + (i % 2 ? -4 : 16 + ((i * 7) % 5) * 5) - (1 - u * u) * 14]);
    }
    // The tip droops the way the house leans.
    const d = Math.sign(lean);
    const k = Math.abs(lean);
    shape(l, X, 0, ([[k * 3 - 6, top - 6], [k * 5 + 22, top - 22], [k * 7 + 34, top - 6], [k * 6 + 22, top + 6], [k * 3 + 24, top + 30], [w * 0.62, eave - 80 - up * 0.2], [w + 34, eave - 22], ...drip, [-w - 38, eave - 20], [-w * 0.72, eave - 78 - up * 0.2], [k * 2 - 26, top + 34]] as Point[]).map(([x, y]): Point => [x * d, y]));
    for (const [u, v] of [[-0.75, 0.75], [-0.35, 0.55], [0.1, 0.8], [0.5, 0.6], [0.85, 0.85], [-0.1, 0.3]]) crease(l, 3, X + u * w, top + (eave - top) * v, [-13, 5], [0, -4], [14, 5]);
  });
  // Small caps grow where the rain runs off.
  for (const [dx, h] of [[-w - 14, 30], [-w - 30, 18], [w + 20, 24]]) {
    lit(ctx, RIM, 1.5, 2, (l) => {
      l.fillStyle = '#b9ae9a';
      limb(l, X + dx, G, X + dx + 2, G - h * 0.5, X + dx, G - h, 7, 5);
      l.fillStyle = linear(l, 0, G - h - 12, 0, G - h + 4, '#a6f2d8', '#2f7a6c');
      shape(l, X + dx, G - h, [[-14, 4], [-8, -9], [3, -12], [12, -5], [15, 5], [0, 3]]);
    }, 0.5);
    glow(ctx, X + dx, G - h, 20, GLOW[0], 0.45);
  }
}

/** Violet Deep: a chapel that stretched to listen. */
function chapel(ctx: Ctx, { w, up, lean, lamp }: Build, col: number): void {
  const X = 224;
  const half = w * 0.78;
  const eave = 226 - up * 0.8;
  const top = 84 - up;
  lit(ctx, RIM, 3, 4, (l) => {
    // A side room that leans on the tall one.
    const s = -lamp;
    l.fillStyle = linear(l, X - w, 0, X + w, 0, '#6a6690', '#34315a', '#161430');
    shape(l, X, 0, [[s * half * 0.6, G + 2], [s * half * 0.6, 300], [s * (w + 30), 316], [s * (w + 34), G + 2]]);
    l.fillStyle = linear(l, 0, 250, 0, 330, '#7a68bc', '#30286a');
    shape(l, X, 0, [[s * half * 0.5, 252], [s * (w + 12), 292], [s * (w + 58), 322], [s * (w + 28), 326], [s * half * 0.5, 306]]);
    l.fillStyle = linear(l, X - half, 0, X + half, 0, '#8a85b2', '#4a467a', '#1b1838');
    shape(l, X, 0, [[-half - 4, G + 2], [-half + 6, 320], [-half + 3 + lean * 0.4, eave], [0, eave - 24], [half - 3 + lean * 0.4, eave], [half - 4, 320], [half + 6, G + 2], [0, G + 6]]);
    for (const [x, y] of [[-0.7, 262], [0.5, 274], [-0.6, 366], [0.72, 356], [0.1, 292]]) crease(l, 2.4, X + x * half, y - up * 0.3, [-9, 0], [0, 3], [10, 0]);
    door(l, ['#6b4a5e', '#3b2944', '#191226']);
    l.fillStyle = '#9a94c4';
    rope(l, [[X - 38, G], [X - 38, 336], [X, 300], [X + 38, 336], [X + 38, G]], 9, 9);
    frame(l, X + lamp * half * 0.2, 262 - up * 0.4, 19, ['#9a94c4', '#3b3768']);
    frame(l, X + s * (w * 0.98), 350, 12, ['#7f7cab', '#2c2850']);
  });
  lamplight(ctx, X + lamp * half * 0.2, 262 - up * 0.4, 19, col !== 1);
  const d = Math.sign(lean);
  const k = Math.abs(lean);
  const tip: Point = [lean * 5 + 34 * d, top - 8];
  // The Deep grows through whatever is left standing.
  lit(ctx, 'rgba(244,232,255,0.95)', 2, 3, (l) => {
    const at = X - lamp * half * 0.72;
    for (const [dx, h, k, foot] of [[0, 78, 0.16, -8], [-15, 54, -0.3, -10], [16, 60, 0.5, -6], [26, 38, 0.75, -2]]) {
      l.fillStyle = linear(l, 0, eave - h, 0, eave + 20, '#efdcff', '#9468e4', '#33206e');
      blade(l, at + dx, eave + foot, at + dx + k * h * 0.4, eave - h * 0.4, at + dx + k * h, eave - h, 17);
    }
  }, 0.5);
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, X - half, top, X + half, eave, '#a08ae0', '#5140a0', '#1c1548');
    // The spire curls over at the top, like something that heard its name.
    shape(l, X, 0, ([[half + 32, eave + 18], [half * 0.5, eave - 26], [half * 0.28 - k, eave - 80], [15 - k * 2, top + 58], [-15 - k * 2, top + 52], [-half * 0.28 - k, eave - 84], [-half * 0.5, eave - 26], [-half - 30, eave + 20], [-half * 0.5, eave + 9], [0, eave + 17], [half * 0.5, eave + 8]] as Point[]).map(([x, y]): Point => [-x * d, y]));
    rope(l, [[X + d * k * 1.7, top + 74], [X + d * k * 2, top + 50], [X + d * (k * 3 + 10), top + 14], [X + tip[0], tip[1]]], 32, 9);
    for (const [y, r] of [[eave - 16, 0.55], [eave - 48, 0.34], [eave - 84, 0.2]]) crease(l, 3, X + lean * 0.5, y, [-half * r, 4], [0, 9], [half * r, 3]);
    l.fillStyle = '#8d8468';
    limb(l, X + tip[0], tip[1] + 4, X + tip[0], tip[1] + 18, X + tip[0], tip[1] + 24, 2.6, 2.6);
    shape(l, X + tip[0], tip[1] + 32, [[-9, 8], [-5, -5], [0, -9], [5, -5], [9, 8], [0, 10]]);
  });
  glow(ctx, X - lamp * half * 0.72, eave - 26, 60, GLOW[1], 0.42);
}

/** Ember Reach: people who had nothing left to burn moved into the ovens. */
function kiln(ctx: Ctx, { w, up, lean, lamp }: Build, col: number): void {
  const X = 224;
  const top = 196 - up;
  const cracks: Point[][] = [[[-w * 0.42, 0.24], [-w * 0.3, 0.42], [-w * 0.5, 0.56], [-w * 0.36, 0.74]], [[w * 0.3, 0.12], [w * 0.46, 0.34], [w * 0.34, 0.5]]];
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, X - w, top, X + w, G, '#a06a50', '#573630', '#1f1519');
    shape(l, X, 0, [[-w - 6, G + 2], [-w - 14, 330], [-w * 0.86, top + 62], [-w * 0.42, top + 12], [-22 + lean, top], [22 + lean, top + 1], [w * 0.5, top + 16], [w * 0.92, top + 70], [w + 14, 334], [w + 6, G + 2], [0, G + 6]]);
    // The chimney: a throat of clay, broken at the lip.
    l.fillStyle = linear(l, X - 34, 0, X + 34, 0, '#8a5a48', '#4a2f2c', '#1c1418');
    shape(l, X + lean, 0, [[-32, top + 18], [-25, top - 40], [-32, top - 78], [-15, top - 66], [-4, top - 84], [10, top - 62], [25, top - 72], [24, top - 34], [31, top + 18], [0, top + 26]]);
    crease(l, 3, X + lean, top, [-28, 6], [0, 13], [28, 5]);
    crease(l, 3, X + lean, top - 38, [-23, 2], [0, 8], [22, 1]);
    for (const [u, y] of [[-0.8, 330], [-0.55, 262], [0.6, 286], [0.15, 238], [-0.2, 282], [0.82, 372], [-0.9, 372]]) crease(l, 2.6, X + u * w, y - up * 0.3, [-13, 1], [0, -4], [13, 2]);
    // Clay hung over the door like a brow.
    l.fillStyle = linear(l, 0, 290, 0, 330, '#b27a5a', '#4b2f2a');
    shape(l, X, 0, [[-48, 334], [-38, 308], [0, 292], [38, 308], [48, 334], [34, 330], [0, 311], [-34, 330]]);
    door(l, ['#5b3d34', '#33231f', '#150f12']);
    frame(l, X + lamp * w * 0.64, 332, 16, ['#8a5a48', '#2a1c1c']);
    frame(l, X - lamp * w * 0.62, 340, 13, ['#6e473a', '#221718']);
    l.fillStyle = '#17121a';
    for (const [dx, h, k] of [[-w - 22, 34, -8], [-w - 32, 22, 6], [w + 24, 40, 7]]) limb(l, X + dx, G, X + dx + k * 0.4, G - h * 0.5, X + dx + k, G - h, 8, 5);
  });
  lamplight(ctx, X + lamp * w * 0.64, 332, 16, col !== 1);
  for (const crack of cracks) {
    const line = crack.map(([x, t]): Point => [X + x, top + (306 - top) * t]);
    ctx.fillStyle = '#2a0f10';
    rope(ctx, line, 8, 3);
    ctx.fillStyle = '#ff7a34';
    rope(ctx, line, 4, 1.4);
    for (const [x, y] of line) glow(ctx, x, y, 22, '255,96,40', 0.4);
  }
  glow(ctx, X + lean, top - 74, 58, '255,96,40', 0.7);
}

/** Pale Barrow: a long back under the snow, held up by the ribs of something that did not need them any more. */
function snowback(ctx: Ctx, { w, up, lean, lamp }: Build, col: number): void {
  const rng = rngFor('snowback', col);
  const X = 224;
  const top = 160 - up;
  const slope = (s: number, t: number): Point => [X + lean * 2 * (1 - t) + s * (8 + (w + 40) * t ** 0.86), top + (G - 40 - top) * t ** 1.25];
  lit(ctx, 'rgba(236,246,255,0.85)', 3, 4, (l) => {
    l.fillStyle = linear(l, X - w, top, X + w, G, '#7a8aa6', '#414e6a', '#182034');
    shape(l, X, 0, [[-w, G + 2], [-w + 4, 326], [-w * 0.5, 250 - up * 0.6], [lean * 2, top + 16], [w * 0.5, 250 - up * 0.6], [w - 4, 326], [w, G + 2], [0, G + 6]]);
    l.fillStyle = '#1a2338';
    shape(l, 0, 0, [slope(-1, 0.98), slope(-1, 0.66), slope(-1, 0.3), [X + lean * 2, top], slope(1, 0.3), slope(1, 0.66), slope(1, 0.98), [X + w * 0.9, 340], [X + w * 0.46, 258 - up * 0.6], [X + lean * 2, top + 40], [X - w * 0.46, 258 - up * 0.6], [X - w * 0.9, 340]]);
    for (const k of [-3, -2, -1, 1, 2, 3]) crease(l, 2.8, X + k * w * 0.27, 0, [lean * 0.3, 262 + Math.abs(k) * 22 - up * 0.4], [2, 330], [0, G - 4]);
    door(l, ['#77593f', '#453229', '#1c1619']);
    frame(l, X + lamp * w * 0.6, 340, 15, ['#8d9ab2', '#2b3650']);
    frame(l, X + lean * 0.8, 268 - up * 0.7, 14, ['#8d9ab2', '#2b3650']);
    // Bones cross at the gable.
    l.fillStyle = bone(l, X - 60, top - 70, X + 60, 300);
    for (const s of [-1, 1]) {
      rope(l, [[slope(s, 0.72)[0], slope(s, 0.72)[1]], slope(s, 0.35), [X + lean * 2, top + 4], [X + lean * 2 - s * 34, top - 40], [X + lean * 2 - s * 40, top - 66]], 17, 6);
    }
  });
  lamplight(ctx, X + lamp * w * 0.6, 340, 15, col !== 1);
  lit(ctx, 'rgba(255,255,255,0.95)', 3, 4, (l) => {
    l.fillStyle = linear(l, X - w, top, X + w, G, '#f8fbff', '#c2d4ee', '#7f96bd');
    for (const s of [-1, 1]) {
      const outer = [0.02, 0.25, 0.5, 0.75, 1].map((t): Point => { const [x, y] = slope(s, t); return [x + s * 12, y - 17]; });
      const inner = [0.98, 0.84, 0.7, 0.56, 0.42, 0.28, 0.12].map((t, i): Point => { const [x, y] = slope(s, t); return [x - s * (i % 2 ? 2 : 12), y + (i % 2 ? 2 : 20 + rng() * 10)]; });
      shape(l, 0, 0, [...outer, [slope(s, 1)[0] + s * 16, slope(s, 1)[1] + 22], ...inner]);
    }
    shape(l, X + lean * 2, top, [[-34, 20], [-20, -8], [0, -18], [20, -8], [34, 20], [12, 12], [0, 24], [-12, 12]]);
    shape(l, X - w, G, [[-54, 4], [-34, -22], [0, -30], [30, -12], [44, 4], [0, 7]]);
    shape(l, X + w + 4, G, [[-48, 4], [-26, -14], [4, -26], [34, -18], [50, 4], [0, 7]]);
  }, 0.6);
  lit(ctx, 'rgba(255,255,255,0.95)', 1.5, 2, (l) => {
    l.fillStyle = linear(l, 0, 250, 0, 340, '#eef6ff', '#8fb0dc');
    for (const [t, s, n] of [[0.5, -1, 30], [0.66, -1, 20], [0.4, 1, 22], [0.6, 1, 34], [0.76, 1, 18]]) {
      const [x, y] = slope(s, t);
      blade(l, x - s * 14, y + 14, x - s * 14, y + 14 + n * 0.5, x - s * 13, y + 16 + n, 7);
    }
  }, 0.4);
}

/** Drowned Parish: the boat was no use any more, so they turned it over and moved in. */
function hull(ctx: Ctx, { w, up, lean, lamp }: Build, col: number): void {
  const X = 224;
  const eave = 262 - up * 0.6;
  const top = 160 - up;
  const FLOOR = 372;
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = '#2c2a22';
    for (const [k, d] of [[-0.95, -12], [-0.45, 6], [0.5, -5], [0.98, 13]]) rope(l, [[X + k * w, FLOOR - 24], [X + k * w + d * 0.3, FLOOR], [X + k * w + d, G + 1]], 13, 11);
    l.fillStyle = linear(l, X - w, 0, X + w, 0, '#7c785a', '#45462f', '#1a1e18');
    shape(l, X, 0, [[-w, FLOOR], [-w + 5, 320], [-w - 2 + lean * 0.5, eave - 12], [0, eave - 24], [w + 2 + lean * 0.5, eave - 12], [w - 5, 320], [w, FLOOR], [0, FLOOR + 3]]);
    for (const y of [eave + 32, eave + 56, 344, 364]) crease(l, 2.8, X, y, [-w + 3, 2], [-w * 0.3, -2], [w * 0.3, 2], [w - 3, -1]);
    l.fillStyle = linear(l, 0, FLOOR - 6, 0, G, '#6a6148', '#2a281e');
    shape(l, X, FLOOR, [[-w - 26, 4], [-w - 22, -7], [0, -4], [w + 24, -8], [w + 28, 3], [0, 9]]);
    for (const k of [0, 1]) rope(l, [[X - 25 - k * 3, FLOOR + 8 + k * 8], [X, FLOOR + 10 + k * 8], [X + 25 + k * 3, FLOOR + 8 + k * 8]], 7, 7);
    door(l, ['#6b5a40', '#3b3227', '#181612'], FLOOR);
    frame(l, X + lamp * w * 0.62, 324, 16, ['#8d8468', '#322f22']);
    frame(l, X - lamp * w * 0.62, 328, 14, ['#6f6a52', '#26251c']);
    crease(l, 5, X - lamp * w * 0.62, 328, [-17, -11], [16, 10]);
  });
  lamplight(ctx, X + lamp * w * 0.62, 324, 16, col !== 1);
  lit(ctx, RIM, 3, 4, (l) => {
    // Keel up. The prow still points somewhere.
    const d = Math.sign(lean);
    const at = (points: Point[]) => points.map(([x, y]): Point => [x * d, y]);
    l.fillStyle = linear(l, X - w, top, X + w, eave + 30, '#a08a5e', '#5a5036', '#1e1d16');
    shape(l, X, 0, at([[-w - 40, eave + 8], [-w - 26, eave - 42], [-w * 0.66, top + 24], [-w * 0.1, top - 14], [w * 0.5, top - 12], [w + 6, top + 16], [w + 34, top + 14], [w + 56, top - 12], [w + 68, top - 4], [w + 60, top + 40], [w + 40, eave + 6], [w * 0.5, eave + 20], [0, eave + 24], [-w * 0.6, eave + 18]]));
    for (const k of [0, 1, 2]) crease(l, 3.4, X, 0, ...at([[-w - 20 + k * 6, eave - 14 - k * 24], [-w * 0.4, eave - 6 - k * 26], [w * 0.4, eave - 8 - k * 26], [w + 40 + k * 3, eave - 20 - k * 22]]));
    l.fillStyle = linear(l, 0, top - 20, 0, top + 30, '#6a5c40', '#2c281d');
    rope(l, at([[-w - 20, eave - 48], [-w * 0.64, top + 18], [-w * 0.1, top - 20], [w * 0.5, top - 18], [w + 4, top + 9], [w + 32, top + 7]]).map(([x, y]): Point => [X + x, y]), 13, 9);
    l.fillStyle = '#4c4430';
    shape(l, X - d * w * 0.3, eave - 34, [[-24, -13], [22, -16], [25, 13], [-21, 16]]);
    l.fillStyle = '#b7ad98';
    for (const [x, y] of [[-17, -7], [16, -9], [18, 7], [-15, 10]]) ellipse(l, X - d * w * 0.3 + x, eave - 34 + y, 2.6, 2.6);
    l.fillStyle = '#7f8b4c';
    for (let i = 0; i < 9; i++) {
      const x = X - w - 18 + (i / 8) * (w * 2 + 36);
      if (Math.abs(x - X) < 36) continue;
      rope(l, [[x, eave + 12], [x - 4, eave + 30], [x + 3, eave + 42 + ((i * 7) % 5) * 9]], 9, 3);
    }
  });
}

/** One monument per region. They stand alone in the wild, and in the middle of towns. */
export function paintLandmark(ctx: Ctx, col: number): void {
  [kneelingOak, muteBell, unpaidPyre, winterRibs, stayedFerry, callingTower][col](ctx);
  plant(ctx, 548, 10);
}

/** A giant on its knees. The crown is the hair that fell over its face. */
function kneelingOak(ctx: Ctx): void {
  const rng = rngFor('oak', 1);
  const bark = (l: Ctx) => linear(l, 120, 100, 420, 540, '#7a7a62', '#38433c', '#11181a');
  const leaves = (l: Ctx, x: number, y: number, r: number) => {
    l.fillStyle = linear(l, x - r, y - r, x + r, y + r, '#8fd9b4', '#357a66', '#113433');
    const points: Point[] = Array.from({ length: 16 }, (_, i): Point => {
      const a = (i / 16) * Math.PI * 2;
      const k = r * (i % 2 ? 0.93 : 1 + rng() * 0.12);
      return [Math.cos(a) * k * 1.24, Math.sin(a) * k * 0.8 + (Math.sin(a) > 0.2 && i % 2 === 0 ? r * 0.2 : 0)];
    });
    shape(l, x, y, points);
    for (let i = 0; i < 4; i++) crease(l, 3, x + (rng() - 0.5) * r * 1.5, y + (rng() - 0.5) * r * 0.8, [-11, 5], [0, -4], [12, 4]);
  };
  lit(ctx, RIM, 3, 4, (l) => { for (const [x, y, r] of [[352, 108, 74], [240, 92, 66], [428, 180, 56]]) leaves(l, x, y, r); });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = bark(l);
    // Back, hip, folded leg, and roots for toes.
    rope(l, [[196, 246], [250, 196], [326, 206], [382, 290], [388, 396], [352, 470]], 74, 104);
    rope(l, [[374, 440], [300, 452], [212, 500], [196, 528]], 92, 48);
    rope(l, [[210, 506], [330, 528], [430, 526], [492, 538]], 46, 14);
    for (const [x, tx] of [[196, 128], [240, 236], [400, 458], [350, 372]]) rope(l, [[x, 514], [(x + tx) / 2, 526], [tx, 540]], 28, 9);
    for (const [x, y, tx, ty] of [[326, 210, 372, 118], [262, 200, 246, 104], [376, 270, 440, 186], [300, 200, 306, 122]]) rope(l, [[x, y], [(x + tx) / 2 + 12, (y + ty) / 2], [tx, ty]], 34, 12);
    crease(l, 5, 0, 0, [272, 212], [336, 246], [362, 330], [354, 424]);
    crease(l, 4, 0, 0, [320, 230], [388, 316], [396, 400]);
    crease(l, 4, 0, 0, [368, 470], [298, 482], [232, 520]);
    crease(l, 3.4, 0, 0, [230, 240], [282, 250], [316, 318]);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = bark(l);
    // Both arms come forward, and the hands meet.
    rope(l, [[312, 268], [262, 372], [186, 402], [122, 356]], 48, 22);
    rope(l, [[250, 266], [214, 350], [160, 384], [112, 352]], 42, 22);
    for (const k of [0, 1, 2, 3]) rope(l, [[120 + k * 5, 356], [104 + k * 8, 326], [98 + k * 10, 292 + k * 5]], 13, 6);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = bone(l, 136, 206, 232, 330);
    shape(l, 180, 262, [[24, -50], [50, -22], [46, 14], [26, 34], [6, 62], [-18, 70], [-32, 58], [-30, 30], [-44, 4], [-36, -34], [-8, -54]]);
    sockets(l, [[160, 268, 12, 16], [198, 274, 14, 16], [168, 298, 4, 8], [178, 300, 4, 8]]);
    crease(l, 3, 180, 262, [18, -48], [8, -30], [20, -18]);
    crease(l, 2.6, 160, 322, [-11, -4], [2, 2], [18, -4]);
  });
  lit(ctx, RIM, 3, 4, (l) => { for (const [x, y, r] of [[166, 166, 62], [270, 158, 60], [94, 208, 40]]) leaves(l, x, y, r); });
  const lamps: Point[] = [[84, 316], [414, 292], [462, 268], [248, 296]];
  lit(ctx, RIM, 1.5, 2, (l) => {
    l.fillStyle = '#4c6a58';
    for (const [x, y] of lamps) rope(l, [[x + 4, y - 92], [x - 3, y - 46], [x, y - 10]], 4, 3);
  }, 0.5);
  for (const [x, y] of lamps) {
    glow(ctx, x, y, 40, GLOW[0], 0.8);
    ctx.fillStyle = '#eafff8';
    shape(ctx, x, y, [[0, -12], [7, 1], [5, 9], [0, 11], [-5, 9], [-7, 1]]);
  }
  for (const [x, y] of [[160, 270], [198, 276]]) {
    glow(ctx, x, y, 28, GLOW[0], 0.9);
    ctx.fillStyle = '#c8fff0';
    ellipse(ctx, x, y + 3, 5, 6);
  }
}

/** Two hands of stone keep the bell from moving. */
function muteBell(ctx: Ctx): void {
  const stone = (l: Ctx, s: number) => linear(l, 256 + s * 210, 0, 256 + s * 70, 0, ...(s < 0 ? ['#a19dcb', '#55518a', '#1f1c42'] : ['#6f6ba2', '#3a366c', '#15132f']));
  lit(ctx, RIM, 3, 4, (l) => {
    for (const s of [-1, 1]) {
      l.fillStyle = stone(l, s);
      // The far fingers pass behind the bell.
      for (const k of [0, 1]) rope(l, [[256 + s * (150 - k * 6), 250 - k * 40], [256 + s * (118 - k * 12), 170 - k * 36], [256 + s * (56 - k * 8), 148 - k * 34]], 40, 28);
    }
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 150, 110, 350, 440, '#c2aed6', '#6a5794', '#221a44');
    shape(l, 256, 0, [[0, 128], [38, 134], [62, 164], [66, 230], [74, 300], [98, 352], [138, 392], [112, 412], [0, 426], [-112, 412], [-138, 392], [-98, 352], [-74, 300], [-66, 230], [-62, 164], [-38, 134]]);
    l.strokeStyle = '#8a76ae';
    l.lineWidth = 15;
    l.beginPath();
    l.ellipse(256, 114, 22, 24, 0, 0, Math.PI * 2);
    l.stroke();
    l.fillStyle = VOID;
    ellipse(l, 256, 408, 108, 13);
    for (const [y, r] of [[180, 60], [346, 92], [366, 108]]) crease(l, 4.4, 256, y, [-r, 0], [-r * 0.4, 9], [r * 0.4, 9], [r, 0]);
    l.fillStyle = VOID;
    rope(l, [[330, 408], [312, 366], [326, 332], [304, 300], [310, 270]], 11, 2);
    rope(l, [[318, 350], [296, 340], [290, 322]], 6, 2);
  });
  // An eye is cast into the bell. It is shut.
  ctx.strokeStyle = `rgba(${GLOW[1]},0.95)`;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(208, 256);
  ctx.quadraticCurveTo(252, 294, 296, 256);
  ctx.stroke();
  ctx.lineWidth = 4;
  for (const k of [-32, -12, 12, 32]) {
    ctx.beginPath();
    ctx.moveTo(252 + k, 276 - Math.abs(k) * 0.3);
    ctx.lineTo(252 + k * 1.3, 296 - Math.abs(k) * 0.32);
    ctx.stroke();
  }
  glow(ctx, 252, 268, 104, GLOW[1], 0.6);
  lit(ctx, RIM, 3, 4, (l) => {
    for (const s of [-1, 1]) {
      l.fillStyle = stone(l, s);
      shape(l, 256 + s * 158, 0, [[-44, 544], [-34, 470], [-30, 420], [-50, 350], [-52, 270], [-26, 226], [22, 226], [46, 270], [44, 350], [30, 420], [36, 470], [48, 544], [0, 548]]);
      for (const k of [0, 1, 2, 3]) {
        const y = 242 + k * 37;
        rope(l, [[256 + s * 178, y + 4], [256 + s * 122, y - 4 + k * 3], [256 + s * (62 + (k % 2) * 8), y + 14]], 38, 27);
        crease(l, 3, 256 + s * 112, y - 2 + k * 3, [-2, -13], [s * 5, 0], [-1, 14]);
        l.strokeStyle = 'rgba(8,10,20,0.55)';
      }
      rope(l, [[256 + s * 176, 292], [256 + s * 150, 222], [256 + s * 128, 184]], 42, 28);
      for (const y of [446, 474]) crease(l, 4, 256 + s * 158, y, [-32, 0], [0, 7], [33, -1]);
      l.fillStyle = '#7f7cab';
      shape(l, 256 + s * 158, 536, [[-66, 10], [-52, -12], [-20, -7], [14, -16], [48, -8], [68, 10], [0, 14]]);
    }
  });
  glow(ctx, 256, 424, 78, GLOW[1], 0.4);
}

/** A throne of firewood. Its king is waiting to be paid. */
function unpaidPyre(ctx: Ctx): void {
  const rng = rngFor('pyre', 3);
  glow(ctx, 256, 350, 226, '255,110,46', 0.5);
  const logs = (l: Ctx, list: [number, number, number, number, number][]) => {
    for (const [x0, y0, x1, y1, r] of list) {
      l.fillStyle = linear(l, 0, Math.min(y0, y1) - r, 0, Math.max(y0, y1) + r, '#87604a', '#45302b', '#181117');
      rope(l, [[x0, y0], [(x0 + x1) / 2 + 4, (y0 + y1) / 2 - 3], [x1, y1]], r, r * 0.8);
      crease(l, 2.6, 0, 0, [x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2 - r * 0.12], [x0 + (x1 - x0) * 0.7, y0 + (y1 - y0) * 0.7 + r * 0.08]);
    }
  };
  lit(ctx, 'rgba(255,196,140,0.8)', 3, 4, (l) => {
    logs(l, [[166, 440, 132, 70, 34], [346, 440, 386, 52, 34], [208, 420, 194, 30, 30], [304, 420, 320, 16, 30], [256, 420, 258, 60, 32]]);
    logs(l, [[116, 184, 398, 168, 24], [122, 300, 396, 312, 24]]);
    l.fillStyle = '#8d8468';
    for (const x of [140, 200, 312, 380]) for (const k of [-1, 1]) rope(l, [[x - 14, 178 + k * 12], [x, 172 - k * 10], [x + 14, 178 - k * 12]], 5, 5);
  });
  lit(ctx, 'rgba(255,196,140,0.85)', 3, 4, (l) => {
    l.fillStyle = linear(l, 190, 190, 330, 430, '#4a3a44', '#221a24', '#0c0910');
    shape(l, 256, 0, [[-34, 236], [0, 224], [36, 236], [64, 270], [58, 340], [74, 392], [98, 440], [40, 452], [0, 430], [-44, 452], [-96, 440], [-70, 392], [-54, 340], [-62, 270]]);
    // One elbow on the arm of the chair, the cheek on the fist.
    rope(l, [[306, 268], [362, 316], [352, 356], [300, 262]], 26, 17);
    rope(l, [[206, 268], [146, 320], [112, 360]], 27, 17);
    for (const k of [-1, 0, 1, 2]) crease(l, 3, 256 + k * 18, 0, [-4, 300], [2, 352], [k * 7, 420]);
    l.fillStyle = bone(l, 226, 150, 304, 262);
    shape(l, 266, 206, [[0, -46], [30, -34], [38, -4], [26, 18], [18, 48], [-8, 52], [-20, 24], [-34, 4], [-32, -30]]);
    for (const k of [-1, 0, 1]) rope(l, [[300, 262], [292 + k * 5, 246 + k * 4], [286 + k * 5, 234 + k * 4]], 9, 6);
    for (const k of [-1, 0, 1]) rope(l, [[112, 358], [104 + k * 9, 372], [104 + k * 11, 390]], 8, 4);
    sockets(l, [[250, 208, 9, 12], [280, 206, 10, 12], [264, 228, 4, 7]]);
    crease(l, 2.6, 262, 244, [-9, 0], [2, 2], [14, -2]);
    // A crown of burnt sticks.
    l.fillStyle = '#3a2822';
    for (const [k, h] of [[-3, 24], [-2, 44], [-1, 34], [0, 56], [1, 38], [2, 46], [3, 24]]) blade(l, 266 + k * 10, 172 + Math.abs(k) * 4, 266 + k * 12, 160 - h * 0.5, 266 + k * 15, 168 - h, 11);
    rope(l, [[232, 180], [266, 168], [302, 180]], 12, 12);
  });
  // The scales have waited so long that one pan reached the ground.
  lit(ctx, 'rgba(255,214,170,0.85)', 2, 3, (l) => {
    l.strokeStyle = '#a99a84';
    l.lineWidth = 3;
    l.setLineDash([6, 4]);
    for (const x of [72, 104, 136]) {
      l.beginPath();
      l.moveTo(104, 384);
      l.quadraticCurveTo((x + 104) / 2, 426, x, 462);
      l.stroke();
    }
    l.setLineDash([]);
    l.fillStyle = linear(l, 60, 450, 150, 494, '#c08a58', '#5a3a2a');
    shape(l, 104, 462, [[-42, 0], [0, 5], [42, 0], [28, 22], [0, 30], [-28, 22]]);
  });
  lit(ctx, 'rgba(255,196,140,0.8)', 3, 4, (l) => {
    logs(l, [[150, 448, 370, 440, 34], [84, 536, 190, 446, 28], [430, 538, 330, 446, 30], [140, 500, 380, 488, 32], [104, 536, 420, 530, 32], [212, 540, 244, 452, 26], [312, 540, 284, 456, 26]]);
  });
  // Flames are drawn shapes in three flat tones.
  for (const [tone, k] of [['#b8341f', 1], ['#f0702c', 0.7], ['#ffd27a', 0.38]] as const) {
    ctx.fillStyle = tone;
    for (let i = 0; i < 9; i++) {
      const x = 112 + i * 36;
      const h = (44 + ((i * 53) % 88)) * k;
      const d = i % 2 ? 1 : -1;
      const r = (17 + ((i * 5) % 3) * 5) * (0.35 + k * 0.65);
      shape(ctx, x, 540, [[-r, 0], [-r * 1.1, -h * 0.3], [-r * 0.3 + d * 5, -h * 0.62], [d * 9, -h], [d * 11 + r * 0.2, -h * 0.66], [r * 0.9, -h * 0.4], [r, 0], [0, 6]]);
    }
  }
  for (let i = 0; i < 12; i++) glow(ctx, 120 + rng() * 280, 330 + rng() * 170, 5 + rng() * 7, '255,150,70', 0.9);
  for (const [x, y] of [[250, 210], [280, 208]]) {
    glow(ctx, x, y, 26, GLOW[2], 1);
    ctx.fillStyle = '#ffd9a0';
    ellipse(ctx, x, y + 2, 4, 5);
  }
}

/** A nave of ribs, with the skull as its door. */
function winterRibs(ctx: Ctx): void {
  const spine = (t: number): Point => [116 + 326 * t, 214 - Math.sin(t * Math.PI * 0.86) * 150 + t * 60];
  const rib = (l: Ctx, t: number, far: boolean) => {
    const [x, y] = spine(t);
    const reach = (1 - Math.abs(t - 0.4) * 0.7) * 96;
    const s = far ? 1 : -1;
    rope(l, [[x, y], [x + s * reach * 0.8 + 14, y + 90], [x + s * reach * 0.86 + 10, 400], [x + s * reach * 0.2, 526]], far ? 20 : 27, 8);
  };
  lit(ctx, 'rgba(230,242,255,0.6)', 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 100, 0, 540, '#8693aa', '#424d66', '#1b2336');
    for (const t of [0.16, 0.34, 0.52, 0.7, 0.88]) rib(l, t, true);
  });
  lit(ctx, 'rgba(240,247,255,0.9)', 3, 4, (l) => {
    l.fillStyle = bone(l, 60, 60, 460, 560);
    for (const t of [0.95, 0.77, 0.59, 0.41, 0.23]) rib(l, t, false);
    rope(l, [0, 0.2, 0.4, 0.6, 0.8, 1].map(spine), 30, 16);
    for (let i = 1; i < 11; i++) {
      const [x, y] = spine(i / 11);
      blade(l, x, y - 6, x + 4, y - 28, x + 14, y - 46 + i * 2, 17);
    }
  });
  lit(ctx, 'rgba(250,252,255,0.95)', 3, 4, (l) => {
    l.fillStyle = linear(l, 20, 220, 190, 540, '#fbf6e8', '#c0b6a4', '#5f5a5c');
    // It put its head down, and did not lift it again.
    for (const [x, tx, ty] of [[146, 250, 214], [116, 176, 180]]) rope(l, [[x, 306], [x + 40, 270], [tx - 12, ty + 10], [tx, ty - 22]], 28, 6);
    shape(l, 102, 400, [[34, -112], [72, -72], [74, -14], [48, 34], [36, 84], [18, 128], [-20, 140], [-58, 126], [-60, 92], [-40, 50], [-50, 4], [-46, -62], [-10, -108]]);
    sockets(l, [[84, 384, 22, 26], [146, 390, 15, 22], [56, 494, 6, 12], [76, 496, 6, 12]]);
    crease(l, 3.6, 102, 400, [30, -108], [16, -76], [34, -52], [20, -28]);
    crease(l, 3, 102, 400, [-34, 56], [-24, 84], [-42, 108]);
    for (const k of [0, 1, 2, 3, 4]) blade(l, 52 + k * 14, 526, 52 + k * 14, 536, 53 + k * 14, 546, 9);
  });
  lit(ctx, 'rgba(255,255,255,0.95)', 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 60, 0, 560, '#fbfdff', '#cfdef4', '#8ba2c8');
    shape(l, 116, 292, [[-46, 16], [-26, -12], [16, -22], [52, 2], [66, 28], [40, 14], [16, 24], [-6, 8], [-26, 22]]);
    for (const [t, r] of [[0.3, 40], [0.52, 48], [0.8, 34]]) {
      const [x, y] = spine(t);
      shape(l, x, y - 12, [[-r, 8], [-r * 0.5, -8], [r * 0.2, -11], [r, 7], [r * 0.4, 14], [0, 9], [-r * 0.4, 16]]);
    }
    shape(l, 270, 540, [[-232, 8], [-190, -14], [-130, -8], [-70, -26], [0, -16], [70, -30], [140, -14], [196, -20], [230, 8], [0, 14]]);
  }, 0.6);
  glow(ctx, 86, 388, 54, GLOW[3], 0.85);
  ctx.fillStyle = '#f0f8ff';
  ellipse(ctx, 86, 390, 6, 8);
  glow(ctx, 300, 430, 130, GLOW[3], 0.16);
}

/** The ferryman grew while he waited. The ferry did not. */
function stayedFerry(ctx: Ctx): void {
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 0, 380, 0, 440, '#4c4531', '#17170f');
    shape(l, 250, 430, [[-200, -20], [0, -34], [190, -28], [170, 24], [0, 34], [-180, 22]]);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = '#7a6a4c';
    rope(l, [[418, 540], [404, 360], [396, 200], [402, 66]], 12, 10);
    l.fillStyle = linear(l, 130, 90, 360, 450, '#717a6a', '#353e36', '#0f1412');
    // A back like a hill.
    shape(l, 236, 0, [[-26, 118], [24, 104], [74, 142], [110, 220], [126, 320], [138, 440], [60, 456], [-60, 456], [-126, 440], [-112, 340], [-92, 250], [-68, 170]]);
    for (const [k, y] of [[-3, 280], [-2, 240], [-1, 300], [1, 250], [2, 280], [3, 320]]) crease(l, 3.6, 236 + k * 26, 0, [-k * 4, y - 40], [k * 3, y + 40], [k * 6, 436]);
    rope(l, [[318, 196], [388, 238], [400, 300]], 48, 26);
    l.fillStyle = '#b7ad98';
    for (const k of [0, 1, 2, 3]) rope(l, [[384, 288 + k * 10], [404, 286 + k * 10], [416, 292 + k * 10]], 11, 8);
  });
  lit(ctx, RIM, 3, 4, (l) => {
    l.fillStyle = linear(l, 130, 70, 300, 250, '#8b9480', '#48524a', '#161c19');
    shape(l, 206, 154, [[-10, -84], [44, -78], [84, -36], [92, 26], [70, 70], [30, 88], [-14, 84], [-52, 62], [-68, 20], [-58, -36]]);
    l.fillStyle = VOID;
    shape(l, 190, 166, [[-6, -52], [30, -40], [44, -2], [30, 42], [-6, 56], [-34, 36], [-44, -4], [-32, -40]]);
    crease(l, 4, 206, 154, [34, -72], [66, -30], [72, 28]);
  });
  for (const [x, r] of [[172, 5], [204, 6]]) {
    glow(ctx, x, 172, 26, GLOW[4], 0.95);
    ctx.fillStyle = '#f6ffd8';
    ellipse(ctx, x, 173, r, r * 1.2);
  }
  lit(ctx, RIM, 3, 4, (l) => {
    // Beard of weed.
    l.fillStyle = '#7f8b4c';
    for (const [x, n] of [[160, 60], [176, 92], [192, 74], [208, 104], [224, 66]]) rope(l, [[x, 218], [x - 5, 218 + n * 0.5], [x + 3, 218 + n]], 13, 4);
    l.fillStyle = linear(l, 0, 340, 0, 546, '#a08a5e', '#544a32', '#17160f');
    shape(l, 250, 0, [[-214, 330], [-190, 392], [-120, 428], [0, 440], [120, 428], [180, 388], [206, 306], [228, 296], [236, 322], [214, 424], [160, 500], [60, 538], [-60, 540], [-160, 506], [-214, 430], [-232, 344]]);
    for (const k of [0, 1, 2]) crease(l, 4.4, 250, 0, [-204 + k * 14, 414 + k * 24], [-110, 454 + k * 24], [20, 464 + k * 24], [130, 446 + k * 22], [206 - k * 16, 392 + k * 26]);
    for (const x of [-130, -30, 80, 160]) crease(l, 3, 250 + x, 0, [0, 446 - Math.abs(x) * 0.08], [2, 470], [-2, 510]);
    l.fillStyle = bone(l, 444, 230, 506, 320);
    shape(l, 474, 278, [[0, -34], [24, -22], [28, 4], [16, 20], [12, 38], [-12, 38], [-16, 20], [-28, 4], [-24, -22]]);
    sockets(l, [[463, 280, 7, 9], [486, 280, 7, 9], [474, 298, 3, 5]]);
    l.fillStyle = '#6f7a48';
    for (let i = 0; i < 9; i++) rope(l, [[66 + i * 44, 474 + Math.sin(i * 0.8) * 24], [62 + i * 44, 500], [68 + i * 44, 520 + (i % 3) * 8]], 10, 3);
  });
  // The lamp he holds out for whoever is late.
  const lamp: Point = [440, 128];
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = '#4c4430';
    rope(l, [[402, 68], [424, 60], [440, 76], [440, 100]], 7, 4);
    shape(l, lamp[0], lamp[1], [[-22, 26], [-24, -14], [-10, -30], [10, -30], [24, -14], [22, 26], [0, 30]]);
  });
  glow(ctx, lamp[0], lamp[1], 71, LAMP, 0.95);
  ctx.fillStyle = '#ffe9b4';
  shape(ctx, lamp[0], lamp[1], [[-13, 18], [-15, -10], [0, -20], [15, -10], [13, 18]]);
}
