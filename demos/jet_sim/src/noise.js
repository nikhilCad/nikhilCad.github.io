export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (i, p) => ((i % p) + p) % p;

const G3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

export class Perlin {
  constructor(seed = 1) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    this.perm = new Uint16Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const a = rnd() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }

  // period (lattice units, <= 256) makes the noise tile
  noise2(x, y, period = 256) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = wrap(xi, period), x1 = wrap(xi + 1, period);
    const y0 = wrap(yi, period), y1 = wrap(yi + 1, period);
    const P = this.perm, gx = this.gx, gy = this.gy;
    const h00 = P[P[x0] + y0], h10 = P[P[x1] + y0], h01 = P[P[x0] + y1], h11 = P[P[x1] + y1];
    const d00 = gx[h00] * xf + gy[h00] * yf;
    const d10 = gx[h10] * (xf - 1) + gy[h10] * yf;
    const d01 = gx[h01] * xf + gy[h01] * (yf - 1);
    const d11 = gx[h11] * (xf - 1) + gy[h11] * (yf - 1);
    const u = fade(xf), v = fade(yf);
    return lerp(lerp(d00, d10, u), lerp(d01, d11, u), v) * 1.4142;
  }

  noise3(x, y, z, period = 256) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const x0 = wrap(xi, period), x1 = wrap(xi + 1, period);
    const y0 = wrap(yi, period), y1 = wrap(yi + 1, period);
    const z0 = wrap(zi, period), z1 = wrap(zi + 1, period);
    const P = this.perm;
    const g = (xx, yy, zz, dx, dy, dz) => {
      const v = G3[P[P[P[xx] + yy] + zz] % 12];
      return v[0] * dx + v[1] * dy + v[2] * dz;
    };
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const a = lerp(g(x0, y0, z0, xf, yf, zf), g(x1, y0, z0, xf - 1, yf, zf), u);
    const b = lerp(g(x0, y1, z0, xf, yf - 1, zf), g(x1, y1, z0, xf - 1, yf - 1, zf), u);
    const c = lerp(g(x0, y0, z1, xf, yf, zf - 1), g(x1, y0, z1, xf - 1, yf, zf - 1), u);
    const d = lerp(g(x0, y1, z1, xf, yf - 1, zf - 1), g(x1, y1, z1, xf - 1, yf - 1, zf - 1), u);
    return lerp(lerp(a, b, v), lerp(c, d, v), w);
  }
}

export function makeWorley(cells, rnd) {
  const pts = new Float32Array(cells * cells * cells * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  return { cells, pts };
}

// tileable F1 distance in cell units; u,v,w in [0,1)
export function worley3(W, u, v, w) {
  const c = W.cells, pts = W.pts;
  const x = u * c, y = v * c, z = w * c;
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let md = 9;
  for (let dz = -1; dz <= 1; dz++) {
    const cz = zi + dz, wz = wrap(cz, c);
    for (let dy = -1; dy <= 1; dy++) {
      const cy = yi + dy, wy = wrap(cy, c);
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx, wx = wrap(cx, c);
        const idx = ((wz * c + wy) * c + wx) * 3;
        const fx = cx + pts[idx] - x, fy = cy + pts[idx + 1] - y, fz = cz + pts[idx + 2] - z;
        const d = fx * fx + fy * fy + fz * fz;
        if (d < md) md = d;
      }
    }
  }
  return Math.sqrt(md);
}
