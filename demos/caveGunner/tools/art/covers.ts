import type { Canvas } from '@napi-rs/canvas';
import type { CAPS, COVERS } from '../../src/world/ground.ts';
import { flat, pressure } from './brush.ts';
import { fbm, mix, rngFor, smoothstep } from './draw.ts';
import { SPAN, field, masonry, over, pen, rockRough, stroke, tiles, type Rgba } from './terrain.ts';

type Colour = [number, number, number];

const rough = field(SPAN, (x, y) => (fbm(101, x, y, 96, SPAN, 3) - 0.5) * 1.7);
const wide = field(SPAN, (x, y) => fbm(105, x, y, 96, SPAN, 3));
const hand = field(SPAN, (x, y) => fbm(109, x, y, 48, SPAN, 2));
const scale = (c: Colour, k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];
/** Quiet paint: two or three tones that hardly differ, with brushed borders. */
const wash = (x: number, y: number, depth = 0.24) => 1 - depth / 2 + flat(wide(x, y), 0.17, (stroke(x, y) - 0.5) * 0.6) * depth;

/** Small drawn tufts, in loose groups with bare paint between them. 0 none, below 0.5 the ink under a blade, above it the blade. */
function tufts(groups: number, height: number, seed: string): (x: number, y: number) => number {
  const data = new Float32Array(SPAN * SPAN);
  const rng = rngFor(seed, 1);
  const put = (x: number, y: number, v: number) => {
    const i = ((Math.floor(y) + SPAN * 2) % SPAN) * SPAN + ((Math.floor(x) + SPAN * 2) % SPAN);
    if (v > data[i]) data[i] = v;
  };
  for (let g = 0; g < groups; g++) {
    const gx = rng() * SPAN;
    const gy = rng() * SPAN;
    for (let i = 0, n = 2 + Math.floor(rng() * 4); i < n; i++) {
      const x = gx + (rng() - 0.5) * 60;
      const y = gy + (rng() - 0.5) * 34;
      for (const lean of [-0.75, -0.1, 0.6]) {
        const tall = height * (0.7 + rng() * 0.5) * (1 - Math.abs(lean) * 0.35);
        for (let s = 0; s < tall; s += 0.5) {
          const t = s / tall;
          const half = 2 * (1 - t);
          const bx = x + lean * tall * t * (0.4 + t * 0.6) + lean * 3;
          for (let w = -half - 1.4; w <= half + 1.4; w += 0.5) put(bx + w, y - s, Math.abs(w) > half ? 0.3 : 0.6 + t * 0.4);
        }
      }
    }
  }
  return (x, y) => data[(((y % SPAN) + SPAN) % SPAN) * SPAN + (((x % SPAN) + SPAN) % SPAN)];
}

/** Where a cover ends, paint has pooled: a slightly darker line, then a clean brushed edge. */
const edge = (amount: number, mask: number) => (mask === 0 ? 0 : mask === 15 ? 1 : smoothstep(0.488, 0.512, amount));
const pool = (amount: number, mask: number, width = 0.05) => (mask === 15 ? 0 : 1 - smoothstep(width * 0.7, width, Math.abs(amount - 0.5)));

/** Ground covers, one per region, and the cobbles of the towns. */
export function paintCovers(): Record<`cover-${(typeof COVERS)[number]}` | 'cover-cobble', Canvas> {
  const sheet = tiles(rough, { loose: true });
  const at = (amount: number, x: number, y: number, mask: number, ragged = 0.18) => (mask === 15 ? 1 : amount + (stroke(x, y) - 0.5) * ragged);

  const blades = tufts(15, 17, 'turf');
  const slabs = masonry(111, 4, 26);
  const vein = field(SPAN, (x, y) => Math.abs(fbm(113, x, y, 128, SPAN, 3) - 0.5));
  const crust = masonry(121, 4, 70);
  const drift = field(SPAN, (x, y) => fbm(131, x, y * 2, 192, SPAN, 2));
  const wet = field(SPAN, (x, y) => fbm(141, x, y * 2, 128, SPAN, 2));
  const setts = masonry(151, 6, 14);

  const PLATE = SPAN / 3;
  const seam = (x: number, y: number) => {
    const row = Math.floor(y / PLATE);
    const u = (((x + (row % 2) * PLATE * 0.5) % PLATE) + PLATE) % PLATE;
    const v = ((y % PLATE) + PLATE) % PLATE;
    return { gap: Math.min(u, v, PLATE - u, PLATE - v), u, v, id: row * 3 + Math.floor((x + (row % 2) * PLATE * 0.5) / PLATE) };
  };

  return {
    'cover-turf': sheet((amount, x, y, mask) => {
      const blade = blades(x, y);
      const body = at(amount, x, y, mask, 0.34);
      const a = Math.max(edge(body, mask), blade > 0 && amount > 0.42 ? 1 : 0);
      if (!a) return [0, 0, 0, 0];
      const base = scale([46, 112, 92], wash(x, y) * (1 - pool(body, mask, 0.07) * 0.3));
      const c = blade > 0.5 ? over([66, 146, 112], [142, 206, 142], smoothstep(0.7, 1, blade)) : blade > 0 ? over(base, [16, 50, 52], 0.75) : base;
      return [...c, a * 240];
    }),
    'cover-marble': sheet((amount, x, y, mask) => {
      const s = slabs(x, y);
      const body = at(amount + (s.tone - 0.5) * 0.3, x, y, mask, 0.05);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      const line = Math.max(pen(s.gap, 3, 0.3 + hand(x, y)), pool(body, mask, 0.035));
      const shine = smoothstep(5, 6.5, s.gap) * (1 - smoothstep(8, 10, s.gap)) * (s.u + s.v < -0.35 ? 1 : 0) * smoothstep(0.42, 0.56, hand(y, x));
      const thread = pen(vein(x, y) * 260, 2.2, smoothstep(0.4, 0.7, hand(y, x)));
      const base = scale([104, 88, 160], wash(x, y, 0.18) * (0.88 + s.tone * 0.2));
      return [...over(over(base, [196, 176, 240], Math.max(shine * 0.55, thread * 0.5)), [26, 18, 56], line * 0.8), a * 235];
    }),
    'cover-char': sheet((amount, x, y, mask) => {
      const body = at(amount, x, y, mask, 0.3);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      const s = crust(x, y);
      const alive = smoothstep(0.5, 0.6, wide(y, x)) * smoothstep(0.6, 0.8, mask === 15 ? 1 : amount);
      const crack = pen(s.gap, 3.6, 0.25 + hand(x, y) * 0.6);
      const base = scale([64, 46, 50], wash(x, y, 0.3) * (0.9 + s.tone * 0.2));
      const cold = over(base, [18, 12, 20], Math.max(crack * 0.8, pool(body, mask) * 0.4));
      const warm = (1 - smoothstep(4, 17, s.gap)) * alive * 0.4;
      const core = pen(s.gap, 1.9, 0.25 + hand(x, y) * 0.6) * alive;
      return [...over(over(cold, [196, 72, 38], warm), [255, 184, 92], core), a * 245];
    }),
    'cover-snow': sheet((amount, x, y, mask) => {
      const body = at(amount, x, y, mask, 0.07);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      const soft = drift(x, y) + (stroke(x, y) - 0.5) * 0.07;
      // Drifts are long blue shadows with one crisp side.
      const fold = (level: number, long: number) => smoothstep(level, level + 0.012, soft) * (1 - smoothstep(level + 0.02, level + long, soft));
      const shown = smoothstep(0.44, 0.6, wide(x, y));
      const base = over(scale([128, 150, 186], wash(y, x, 0.12)), [98, 122, 168], fold(0.46, 0.14) * shown * 0.7);
      const lip = mask === 15 ? 0 : 1 - smoothstep(0.03, 0.045, body - 0.5);
      return [...over(base, [92, 116, 166], lip), a * 245];
    }),
    'cover-silt': sheet((amount, x, y, mask) => {
      const body = at(amount, x, y, mask, 0.34);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      // Rings that falling water left behind.
      const level = wet(x, y) * 7;
      const ring = pen(Math.abs(level - Math.round(level)) * 26, 1.7, smoothstep(0.42, 0.62, hand(x, y)));
      const base = scale([84, 84, 56], wash(x, y, 0.3) * (1 - pool(body, mask, 0.07) * 0.3));
      return [...over(base, [42, 44, 34], ring * 0.6), a * 230];
    }),
    'cover-plate': sheet((amount, x, y, mask) => {
      const { gap, u, v, id } = seam(x, y);
      const body = at(amount + ((id * 7) % 5) * 0.05 - 0.1, x, y, mask, 0.12);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      const line = Math.max(pen(gap, 3, 0.2 + hand(x, y) * 0.9) * smoothstep(0.34, 0.46, hand(y, x)), pool(body, mask, 0.03));
      const corner = Math.min(...[[12, 12], [PLATE - 12, 12], [12, PLATE - 12], [PLATE - 12, PLATE - 12]].map(([cx, cy]) => Math.hypot(u - cx, v - cy)));
      const shine = gap > 4 && gap < 7 && (u < 8 || v < 8) ? smoothstep(0.45, 0.6, hand(y, x)) : 0;
      const rust = smoothstep(0.56, 0.6, wide(y, x) + (stroke(x, y) - 0.5) * 0.12);
      const base = scale(over([72, 78, 116], [112, 72, 84], rust * 0.7) as Colour, wash(x, y, 0.2) * (0.92 + ((id * 5) % 4) * 0.05));
      // One cable runs under the whole deck, and shows where the floor has worn through.
      const wire = y > PLATE && y < PLATE * 2 && wide(x, y) > 0.47 ? Math.abs(v - PLATE * 0.68 - (hand(x, 40) - 0.5) * 34) : 99;
      const c = over(over(over(base, [150, 158, 200], Math.max(shine * 0.5, corner < 3 && id % 2 ? 0.6 : 0)), [18, 16, 38], Math.max(line * 0.85, corner >= 3 && corner < 5 && id % 2 ? 0.7 : 0)), [150, 44, 128], (1 - smoothstep(2, 12, wire)) * 0.45);
      return [...over(c, [255, 176, 232], pen(wire, 1.6, 1)), a * 245];
    }),
    'cover-cobble': sheet((amount, x, y, mask) => {
      const s = setts(x, y);
      const body = at(amount + (s.tone - 0.5) * 0.4, x, y, mask, 0.05);
      const a = edge(body, mask);
      if (!a) return [0, 0, 0, 0];
      // Most of the street is worn to one tone. Stones are drawn where the hand wanted them.
      const seen = smoothstep(0.42, 0.58, wide(x, y));
      const line = pen(s.gap, 3, 0.3 + hand(x, y) * 0.9) * seen;
      const lit = smoothstep(4, 5, s.gap) * (1 - smoothstep(7, 8.5, s.gap)) * (s.u + s.v < -0.45 ? 1 : 0) * seen * smoothstep(0.44, 0.56, hand(y, x));
      const k = wash(x, y, 0.2) * mix(1, 0.88 + s.tone * 0.22, seen);
      return [...over(over(scale([100, 100, 120], k), [168, 170, 190], lit * 0.55), [28, 28, 46], Math.max(line * 0.78, pool(body, mask, 0.03) * 0.8)), a * 245];
    }),
  };
}

/** A lone rock is covered up to its top. A bare middle would look like a hole. */
const BOULDER = 0.3;

/** What grows, settles or burns on top of the rock of each region. It lies over the shared rock sheets. */
export function paintCaps(): Record<`cap-${(typeof CAPS)[number]}`, Canvas> {
  // The outline must be the same as in the rock sheet, or the cap would float past it.
  const rock = tiles(rockRough, { boulders: true });
  const blades = tufts(26, 13, 'moss');
  const vein = field(SPAN, (x, y) => Math.abs(fbm(161, x, y, 128, SPAN, 3) - 0.5));
  const crust = masonry(163, 5, 60);
  const lumps = masonry(167, 9, 20);
  /** Depth 0 at the rim to 1 inside. */
  const cap = (colour: (d: number, x: number, y: number) => Rgba): Canvas => rock((amount, x, y, mask) => {
    if (mask === 0) return [0, 0, 0, 0];
    const [r, g, b, a] = colour(mask === 15 ? 1 : Math.max(0, amount - 0.5) * 2 * (mask > 15 ? BOULDER : 1), x, y);
    return [r, g, b, a * (mask === 15 ? 1 : smoothstep(0.492, 0.508, amount))];
  });
  /** A sheet of something that lies on the rim and ends in rounded lobes with an inked edge. */
  const blanket = (d: number, x: number, y: number, reach: number) => {
    const s = lumps(x, y);
    const end = reach + (wide(x, y) - 0.5) * 0.5 + (s.tone - 0.5) * 0.16 - (1 - smoothstep(0, 10, s.gap)) * 0.05 - d;
    return { body: smoothstep(0, 0.02, end), line: (1 - smoothstep(0.03, 0.05, end)) };
  };

  return {
    'cap-moss': cap((d, x, y) => {
      const { body, line } = blanket(d, x, y, 0.3);
      const blade = blades(x, y);
      const grown = blade > 0 && d < 0.5 ? 1 : 0;
      const base = scale([42, 118, 92], wash(x, y, 0.3) * (1 - d * 0.8));
      const c = blade > 0.5 ? scale(over([62, 148, 108], [150, 216, 146], smoothstep(0.7, 1, blade)) as Colour, 1 - d * 0.9) : over(base, [10, 34, 38], Math.max(line * 0.8, blade > 0 ? 0.6 : 0));
      const rim = 1 - smoothstep(0.03, 0.05, d);
      return [...over(c, [12, 30, 34], rim), Math.max(body, grown) * 250];
    }),
    'cap-vein': cap((d, x, y) => {
      const core = pen(vein(x, y) * 260, 3, smoothstep(0.36, 0.62, hand(x, y))) * (1 - smoothstep(0.3, 0.8, d));
      return core > 0.05 ? [186, 152, 255, core * 220] : [92, 66, 168, (1 - smoothstep(0.1, 0.16, d + (stroke(x, y) - 0.5) * 0.1)) * 70];
    }),
    'cap-cinder': cap((d, x, y) => {
      const s = crust(x, y);
      const alive = smoothstep(0.5, 0.6, wide(x, y)) * (1 - smoothstep(0.35, 0.9, d));
      const core = pen(s.gap, 2.6, 0.2 + hand(x, y)) * alive;
      if (core > 0.05) return [255, 150, 74, core * 235];
      const { body } = blanket(d, x, y, 0.22);
      return [34, 20, 26, body * 150];
    }),
    'cap-drift': cap((d, x, y) => {
      const { body, line } = blanket(d, x, y, 0.36);
      const c = over([192, 210, 236], [120, 146, 194], smoothstep(0.16, 0.2, d + (stroke(x, y) - 0.5) * 0.12));
      const rim = 1 - smoothstep(0.03, 0.05, d);
      return [...over(over(c, [58, 78, 126], line * 0.85), [52, 66, 108], rim), body * 250];
    }),
    'cap-wire': cap((d, x, y) => {
      const run = (seed: number, thick: number) => pen(Math.abs(fbm(seed, x, y, 192, SPAN, 2) - 0.5) * 420, thick, 1);
      const cords = Math.max(run(173, 6), run(175, 4));
      const shine = Math.max(run(173, 1.6), run(175, 1.1));
      const near = 1 - smoothstep(0.35, 0.75, d);
      return [...over([20, 18, 40], [112, 104, 160], shine * 0.8), cords * near * 250];
    }),
    'cap-slime': cap((d, x, y) => {
      const { body, line } = blanket(d, x, y, 0.3);
      const shine = lumps(x, y);
      const wetness = shine.gap > 9 && shine.u + shine.v < -0.5 && shine.u + shine.v > -0.85 ? pressure(x * 1.333, y * 1.333) : 0;
      const c = over([92, 104, 52], [178, 186, 110], wetness * 0.8);
      return [...over(scale(c as Colour, 1 - d * 0.7), [20, 26, 16], Math.max(line * 0.8, 1 - smoothstep(0.03, 0.05, d))), body * 235];
    }),
  };
}
