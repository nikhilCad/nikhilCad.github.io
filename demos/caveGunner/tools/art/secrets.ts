import { ACCENT, BONE, FLESH, VOID, rgb } from '../../src/palette.ts';
import { bone, creature, eye, sockets } from './creature.ts';
import { heroSide } from './hero.ts';
import { TAU, blade, ellipse, glow, limb, linear, lit, rngFor, rope, crease, shape, streak, type Ctx } from './draw.ts';

const G = 164;
const X = 96;
const STONE = ['#7c8aa0', '#3f4a62', '#171d2c'];
const CHEST_RIM = 'rgba(196,214,234,0.8)';
const TRAP = rgb(ACCENT.trap);

/** One coffin-wood chest. The real one and the hungry one share every plank, so that only patience tells them apart. */
function casket(l: Ctx, y: number, gape: number, inside?: (l: Ctx, rim: number, lid: number) => void): void {
  const rim = y - 42;
  const lid = rim - gape * 40;
  const wood = (a: number, b: number) => linear(l, X - 20, a, X + 24, b, '#8a684c', '#4e372e', '#1f1719');
  const iron = (a: number, b: number) => linear(l, 0, a, 0, b, '#a3afc0', '#566176', '#262d3d');
  if (gape > 0.02) {
    l.fillStyle = VOID;
    l.beginPath();
    l.roundRect(X - 39, lid - 8, 78, rim - lid + 18, 9);
    l.fill();
    inside?.(l, rim, lid);
  }
  // A hunched lid: whoever built it bent the planks over too much.
  l.fillStyle = wood(lid - 38, lid + 4);
  shape(l, X, lid, [[-49, 2], [-52, -12], [-42, -30], [-16, -40], [14, -39], [40, -32], [52, -13], [49, 2], [20, 5], [-20, 5]]);
  l.fillStyle = wood(rim, y);
  shape(l, X, 0, [[-46, rim + 1], [0, rim + 4], [46, rim + 1], [45, rim + 18], [38, y - 6], [30, y - 2], [0, y], [-30, y - 2], [-38, y - 6], [-45, rim + 18]]);
  crease(l, 2.2, X, lid, [-46, -14], [-10, -21], [44, -15]);
  crease(l, 2.2, X, rim, [-42, 21], [-14, 24], [12, 22], [42, 20]);
  for (const [dx, dy] of [[-34, 11], [16, 32], [-12, 33]]) crease(l, 1.6, X + dx, rim + dy, [-6, 0], [0, 1.5], [7, 0]);
  for (const s of [-1, 1]) {
    l.fillStyle = iron(lid - 38, lid);
    rope(l, [[X + s * 30, lid + 2], [X + s * 33, lid - 18], [X + s * 25, lid - 35]], 10, 8);
    l.fillStyle = iron(rim, y);
    rope(l, [[X + s * 30, rim + 4], [X + s * 31, rim + 22], [X + s * 27, y - 3]], 10, 9);
    // Feet like paws, turned out.
    rope(l, [[X + s * 30, y - 5], [X + s * 40, y - 3], [X + s * 45, y - 1]], 9, 6);
    l.fillStyle = '#d7dfea';
    for (const k of [10, 29]) ellipse(l, X + s * 30.5, rim + k, 2, 2);
  }
  // The lock is a small skull that bites on the hasp.
  l.fillStyle = bone(l, X - 13, rim - 10, X + 13, rim + 22);
  shape(l, X, rim + 4, [[0, -14], [11, -10], [14, 1], [8, 8], [7, 17], [-7, 17], [-8, 8], [-14, 1], [-11, -10]]);
  sockets(l, [[X - 5.5, rim + 4, 3.6, 4.2], [X + 5.5, rim + 4, 3.6, 4.2], [X, rim + 11, 1.4, 2.2]]);
  crease(l, 1.6, X, rim + 17, [-5, 0], [0, 1], [5, 0]);
}

/** Closed, half open, open, and empty. */
export function paintChest(ctx: Ctx, col: number): void {
  ctx.translate(32, 28);
  const gape = [0, 0.45, 1, 1][col];
  const full = col === 1 || col === 2;
  lit(ctx, CHEST_RIM, 2, 3, (l) => { l.translate(32, 28); casket(l, G, gape); });
  if (!full) return;
  glow(ctx, X, G - 50, 34 + gape * 26, rgb(ACCENT.breath), 0.95);
  ctx.fillStyle = 'rgba(255,248,222,0.9)';
  for (const [dx, r] of [[-22, 5], [-6, 7], [12, 6], [25, 4]]) ellipse(ctx, X + dx, G - 42 - gape * 5, r, r * 0.8);
}

/** Hungry Reliquary: a chest that was buried empty and learned to wait. */
export const paintCoffer = creature('coffer', G, (ctx, { p, wind, hit, mood }, accent) => {
  const awake = mood !== 'calm' && mood !== 'blink';
  if (!awake) {
    lit(ctx, CHEST_RIM, 2, 3, (l) => casket(l, G, 0));
    return;
  }
  const stand = 27 + Math.sin(p * 2) * 3 - wind * 12 + hit * 6;
  const y = G - stand;
  const gape = Math.min(1.35, 0.72 + Math.max(0, Math.sin(p)) * 0.2 + wind * 0.95 - hit * 0.25);
  lit(ctx, CHEST_RIM, 2, 3, (l) => {
    for (const s of [-1, 1]) {
      const step = Math.sin(p + (s > 0 ? 0 : Math.PI));
      l.fillStyle = FLESH[1];
      limb(l, X + s * 22, y - 6, X + s * 34, (y + G) / 2 - 6, X + s * 25 + step * 11, G - 4 - Math.max(0, step) * 6, 15, 9);
      ellipse(l, X + s * 25 + step * 11 + 5, G - 3 - Math.max(0, step) * 6, 12, 5);
    }
    const arm = (s: number) => {
      const x = X + s * (60 - wind * 16) + hit * (s < 0 ? 34 : 8) + Math.sin(p + s) * 7;
      const h = G - 10 - wind * 70 - (hit > 0.5 ? 26 : 0) - Math.max(0, Math.sin(p + s * 1.5)) * 12;
      l.fillStyle = s < 0 ? FLESH[2] : FLESH[0];
      limb(l, X + s * 36, y - 40, X + s * 74, y - 66 - wind * 24, x, h, 13, 8);
      l.fillStyle = bone(l, x - 10, h - 6, x + 14, h + 12);
      for (const k of [-1, 0, 1]) limb(l, x, h, x + 7 + k, h + 2 + k * 4, x + 14 - wind * 6, h + 8 + k * 6, 5, 2);
    };
    arm(-1);
    casket(l, y, gape, (c, rim, lid) => {
      c.fillStyle = linear(c, 0, lid, 0, rim + 26, '#5c2338', '#d86f92', '#8d3658');
      const loll = Math.sin(p) * 6;
      limb(c, X - 2, rim - 4, X + 20 + hit * 18, rim - 10 - hit * 14, X + 34 + hit * 20 + loll, rim + 20 - hit * 18, 20, 9);
    });
    const rim = y - 42;
    const lid = rim - gape * 40;
    l.fillStyle = bone(l, X - 30, lid, X + 30, rim);
    for (let i = 0; i < 6; i++) {
      const x = X - 34 + i * 13.5;
      const long = (6 + (i % 3) * 3.5) * Math.min(1, gape);
      blade(l, x, lid + 1, x + 1, lid + long * 0.6, x + 2, lid + long + 2, 5);
      if (i < 5) blade(l, x + 7, rim + 3, x + 7, rim - long * 0.4, x + 6, rim - long, 5);
    }
    arm(1);
  });
  const middle = y - 42 - gape * 24;
  glow(ctx, X, middle + 6, 40, accent, 0.25 + wind * 0.4);
  eye(ctx, X - 13, middle - 2, 3, accent, wind, mood, 1);
  eye(ctx, X + 13, middle - 2, 3, accent, wind, mood, -1);
});

/** The Fetch: the wanderer, as the dark remembers them. */
export const paintFetch = creature('fetch', G, (ctx, { p, wind, hit, mood }, accent) => {
  const s = Math.sin(p);
  const bob = Math.cos(p * 2) * 3 + wind * 7;
  const lean = 5 - wind * 14 + hit * 5;
  const angle = wind ? -2.5 - wind * 0.35 : hit ? -0.5 + hit * 0.9 : 1.15 + s * 0.3;
  const reach = wind ? 34 : hit ? 28 + hit * 9 : 27;
  const hand = { x: X + 10 + lean + Math.cos(angle) * reach, y: 112 + bob + Math.sin(angle) * reach };
  lit(ctx, 'rgba(176,196,232,0.55)', 1.5, 2, (l) => {
    l.fillStyle = '#232b3f';
    for (const k of [0, 1, 2]) {
      const w = Math.sin(p * 2 - k) * 9;
      limb(l, X - 6 + lean, 100 + bob, X - 34 - wind * -20, 98 + w + k * 7, X - 62 - k * 5 + wind * 34, 104 + w * 1.6 + k * 13, 9 - k * 2, 2.4);
    }
  });
  heroSide(ctx, { p, bob, lean, near: [s * 21 + hit * 12, Math.max(0, Math.cos(p)) * 12], far: [-s * 21 - hit * 12, Math.max(0, -Math.cos(p)) * 12], drag: 12 + hit * 16 - wind * 16, flutter: 6, arm: { angle, reach }, warp: { bend: 0, stretch: 1, smear: [0, 0] } });
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(9,12,24,0.7)';
  ctx.fillRect(0, 0, 192, 192);
  ctx.restore();
  lit(ctx, 'rgba(150,170,206,0.6)', 1, 1.5, (l) => {
    l.fillStyle = '#2c354b';
    ellipse(l, X + 4 + lean, 101 + bob, 25, 12, 0.04);
    ellipse(l, X - 11 + lean, 102 + bob, 11, 10);
  }, 0);
  lit(ctx, 'rgba(255,252,240,0.9)', 1.5, 2, (l) => {
    const tip = angle + (wind ? -0.5 : 0.25);
    l.fillStyle = bone(l, hand.x - 10, hand.y - 20, hand.x + 30, hand.y + 30);
    blade(l, hand.x - Math.cos(tip) * 8, hand.y - Math.sin(tip) * 8, hand.x + Math.cos(tip - 0.2) * 24, hand.y + Math.sin(tip - 0.2) * 24, hand.x + Math.cos(tip) * 36, hand.y + Math.sin(tip) * 36, 4.5);
    ellipse(l, hand.x, hand.y, 6, 5.4);
    const fx = X + 16 + lean;
    const fy = 76 + bob;
    l.fillStyle = bone(l, fx - 14, fy - 18, fx + 14, fy + 20);
    l.beginPath();
    l.moveTo(fx - 9, fy - 16);
    l.bezierCurveTo(fx + 8, fy - 21, fx + 15, fy - 8, fx + 12, fy + 4);
    l.bezierCurveTo(fx + 10, fy + 15, fx + 4, fy + 21, fx, fy + 21);
    l.bezierCurveTo(fx - 9, fy + 16, fx - 14, fy, fx - 9, fy - 16);
    l.fill();
    sockets(l, [[fx - 3, fy, 4.4, 5.6], [fx + 7, fy, 3.4, 5.2]]);
    l.fillStyle = 'rgba(12,14,24,0.85)';
    streak(l, fx + 3, fy - 19, fx - 4, fy - 5, 2);
    streak(l, fx - 3, fy + 7, fx - 5, fy + 17, 1.6);
  }, 0.4);
  eye(ctx, X + 13 + lean, 76 + bob, 2.1, accent, wind, mood, 1);
  eye(ctx, X + 23 + lean, 76 + bob, 1.8, accent, wind, mood, -1);
});

/** Plate up, plate pressed, then teeth: hidden, stirring, shut, and sinking back. */
export function paintTrap(ctx: Ctx, col: number): void {
  const at = { x: 88, y: 124 };
  if (col < 2) {
    const down = col * 5;
    ctx.fillStyle = 'rgba(4,6,12,0.75)';
    ellipse(ctx, at.x, at.y + 4, 41, 18);
    lit(ctx, 'rgba(196,216,238,0.7)', 1.5, 2.5, (l) => {
      l.fillStyle = linear(l, 60, 100, 116, 144, ...STONE);
      ellipse(l, at.x, at.y - 3 + down, 36, 14);
    }, 0.4);
    ctx.strokeStyle = `rgba(${TRAP},${col ? 0.95 : 0.4})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(at.x, at.y - 3 + down, 23, 8, 0, 0.2, 5.9);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ellipse(ctx, at.x, at.y - 3 + down, 4, 2);
    if (col) glow(ctx, at.x, at.y, 40, TRAP, 0.5);
    return;
  }
  const rise = [0.13, 0.36, 1, 0.55][col - 2];
  const rng = rngFor('teeth', 3);
  ctx.fillStyle = 'rgba(4,6,12,0.88)';
  ellipse(ctx, at.x, at.y, 58, 25);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + rng() * 0.3;
    streak(ctx, at.x + Math.cos(a) * 44, at.y + Math.sin(a) * 18, at.x + Math.cos(a) * (68 + rng() * 14), at.y + Math.sin(a) * (28 + rng() * 6), 3.4);
  }
  glow(ctx, at.x, at.y, 34, TRAP, [0.12, 0.65, 0.5, 0.15][col - 2]);
  lit(ctx, 'rgba(255,252,240,0.85)', 1.5, 2, (l) => {
    const fangs = Array.from({ length: 13 }, (_, i) => (i / 13) * TAU + 0.2).sort((a, b) => Math.sin(a) - Math.sin(b));
    for (const a of fangs) {
      const x = at.x + Math.cos(a) * 49;
      const y = at.y + Math.sin(a) * 19;
      const h = (60 + Math.abs(Math.sin(a * 3)) * 26) * rise;
      l.fillStyle = linear(l, x, y - h, x, y + 4, BONE[0], BONE[1], '#3a3438');
      blade(l, x, y + 3, x + Math.cos(a) * 9 * rise, y - h * 0.5, x - Math.cos(a) * 20 * rise, y - h, 3.6 + rise * 2.6);
    }
  }, 0.5);
}

/** A face in the wall that holds its breath, with full cheeks. The second frame is the click. */
export function paintMouth(ctx: Ctx, col: number): void {
  if (col) glow(ctx, 48, 52, 46, TRAP, 0.6);
  lit(ctx, 'rgba(206,224,242,0.8)', 1.5, 2.5, (l) => {
    l.fillStyle = linear(l, 20, 12, 76, 86, ...STONE);
    shape(l, 48, 50, [[0, -36], [20, -32], [29, -14], [38, 6], [36, 22], [18, 34], [0, 37], [-18, 34], [-36, 22], [-38, 6], [-29, -14], [-20, -32]]);
    // Leaves of a green man, worn down to stubs.
    for (const s of [-1, 1]) for (const [x, y, a, b] of [[22, 24, 33, 14], [31, 36, 39, 31]]) rope(l, [[48 + s * x, y + 4], [48 + s * (x + a) / 2, y - 2], [48 + s * a, b]], 9, 4);
    l.fillStyle = '#a6b3c8';
    for (const s of [-1, 1]) rope(l, [[48 + s * 4, 32], [48 + s * 13, 24], [48 + s * 25, 31]], 8, 5);
    ellipse(l, 48, 62, 18, 16);
    sockets(l, [[35, 39, 7, 5], [61, 39, 7, 5], [48, 62, 12, 11]]);
    for (const s of [-1, 1]) crease(l, 2, 48 + s * 27, 58, [-s * 3, -11], [s * 3, 0], [-s * 2, 13]);
    crease(l, 2, 48, 44, [-4, 0], [0, 2], [4, 0]);
  }, 0.6);
  for (const s of [-1, 1]) {
    ctx.fillStyle = `rgba(${TRAP},${col ? 1 : 0.35})`;
    ellipse(ctx, 48 + s * 13, 39, 3.2, 2.4);
  }
  if (col) glow(ctx, 48, 62, 20, TRAP, 0.95);
}

/** The Lidless: a grave marker that is mostly eye. Open, certain, half shut, shut. */
export function paintWatcher(ctx: Ctx, col: number): void {
  const lid = [0.1, -0.12, 0.6, 1][col];
  const [x, y] = [80, 112];
  const stone = (l: Ctx) => linear(l, 30, 40, 130, 206, ...STONE);
  lit(ctx, 'rgba(196,216,238,0.8)', 2, 3, (l) => {
    l.fillStyle = stone(l);
    shape(l, x, 0, [[-30, 206], [-20, 184], [-15, 160], [-28, 146], [28, 146], [16, 160], [21, 184], [32, 206], [0, 210]]);
    // Lashes of stone. One broke off.
    for (const [a, n] of [[-2.7, 24], [-2.24, 34], [-1.8, 26], [-1.32, 40], [-0.86, 16], [-0.42, 27]]) rope(l, [[x + Math.cos(a) * 42, y + Math.sin(a) * 40], [x + Math.cos(a) * (46 + n * 0.5), y + Math.sin(a) * (42 + n * 0.6)], [x + Math.cos(a + 0.16) * (44 + n), y + Math.sin(a + 0.16) * (40 + n)]], 13, 5);
    crease(l, 2.4, x, 178, [-14, -4], [0, 1], [15, -5]);
    for (const [dx, dy] of [[-6, 188], [5, 192], [-2, 199]]) crease(l, 2, x + dx, dy, [-5, 0], [0, 1], [6, 0]);
  });
  lit(ctx, 'rgba(196,216,238,0.8)', 2, 3, (l) => {
    l.fillStyle = stone(l);
    shape(l, x, y, [[-57, 4], [-46, -26], [-20, -46], [16, -47], [44, -28], [57, 2], [42, 32], [14, 47], [-18, 46], [-44, 32]]);
    crease(l, 2.4, x, y, [-46, -8], [-30, -34], [4, -40], [34, -28]);
    l.fillStyle = bone(l, x - 40, y - 30, x + 40, y + 30);
    shape(l, x, y, [[-44, 3], [-24, -23], [0, -30], [26, -22], [44, 0], [24, 24], [0, 30], [-24, 25]]);
    l.fillStyle = VOID;
    shape(l, x, y, [[-36, 2], [-20, -17], [0, -23], [21, -16], [36, 0], [20, 18], [0, 23], [-20, 19]]);
    l.fillStyle = 'rgba(82,142,116,0.85)';
    shape(l, x, 206, [[-40, 2], [-26, -9], [-10, -4], [6, -10], [24, -5], [40, 2], [0, 5]]);
  });
  const open = 1 - Math.max(0, lid);
  if (open > 0) {
    glow(ctx, x, y, 44 + (lid < 0 ? 22 : 0), TRAP, 0.8);
    ctx.fillStyle = `rgb(${TRAP})`;
    ellipse(ctx, x, y, 26, 20 * open);
    ctx.fillStyle = '#c9a832';
    if (lid >= 0) ellipse(ctx, x, y, 13, 18 * open);
    ctx.fillStyle = lid < 0 ? '#ffffff' : VOID;
    ellipse(ctx, x, y, lid < 0 ? 4 : 6.5, 16 * open);
  }
  if (lid > 0.2) {
    lit(ctx, 'rgba(196,216,238,0.8)', 1.5, 2, (l) => {
      l.fillStyle = linear(l, x - 30, y - 24, x + 30, y + 20, '#8997ad', '#465069');
      const low = -20 + lid * 38;
      shape(l, x, y, [[-37, 2], [-22, -19], [0, -25], [22, -18], [37, 0], [18, low], [0, low + 4], [-18, low + 1]]);
      crease(l, 1.8, x, y, [-22, -8 + lid * 4], [0, -14 + lid * 6], [22, -8 + lid * 4]);
    }, 0.4);
  }
}

/** Points right. */
export function paintDart(ctx: Ctx): void {
  glow(ctx, 78, 16, 16, TRAP, 0.6);
  lit(ctx, 'rgba(255,252,240,0.9)', 1, 1.5, (l) => {
    l.fillStyle = linear(l, 10, 10, 80, 20, '#5d5552', '#d8ceb8');
    limb(l, 12, 16, 40, 15, 70, 16, 3.4, 4.4);
    l.fillStyle = bone(l, 64, 8, 92, 24);
    blade(l, 66, 16, 76, 16, 92, 16, 13);
    l.fillStyle = '#39435a';
    for (const s of [-1, 1]) for (const k of [0, 8]) blade(l, 24 + k, 16, 15 + k, 16 + s * 4, 8 + k, 16 + s * 9, 4);
  }, 0.4);
}

/** Light of a watcher: it leaves the eye on the left, and has no edge. */
export function paintGaze(ctx: Ctx): void {
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const accent = TRAP.split(',').map(Number);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const across = Math.abs(Math.atan2(y - height / 2, x + 1)) / 0.27;
      if (across >= 1) continue;
      const k = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) image.data[k + c] = accent[c];
      image.data[k + 3] = 255 * (1 - across ** 3) * (0.35 + 0.65 * across ** 2) * Math.min(1, u * 9) * (1 - u ** 3) * 0.8;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Hangs over the head of a monster that has eaten others. */
export function paintCrown(ctx: Ctx): void {
  glow(ctx, 48, 37, 34, rgb(ACCENT.breath), 0.5);
  lit(ctx, 'rgba(255,252,240,0.95)', 1.5, 2, (l) => {
    l.fillStyle = bone(l, 20, 8, 76, 60);
    for (const [s, h] of [[-1, 24], [-0.5, 31], [0, 38], [0.5, 31], [1, 24]]) blade(l, 48 + s * 26, 48, 48 + s * 32, 48 - h * 0.6, 48 + s * 34, 48 - h, 8);
    limb(l, 20, 45, 48, 57, 76, 45, 9, 9);
  }, 0.6);
  for (const s of [-1, 0, 1]) glow(ctx, 48 + s * 17, 50 - Math.abs(s) * 2, 7, rgb(ACCENT.breath), 1);
}
