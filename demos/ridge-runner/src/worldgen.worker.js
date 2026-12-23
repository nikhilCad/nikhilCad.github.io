import { solveSky } from './atmosphere.js';

// Every field here is toroidal, so the world can repeat without seams.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(90210);
const perm = new Uint16Array(512);
{
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const GX = new Float32Array(256);
const GY = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  GX[i] = Math.cos((i / 256) * Math.PI * 2);
  GY[i] = Math.sin((i / 256) * Math.PI * 2);
}

const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function perlin2(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const x0 = mod(xi, period);
  const x1 = (x0 + 1) % period;
  const y0 = mod(yi, period);
  const y1 = (y0 + 1) % period;
  const h = (a, b) => perm[(perm[(a + seed) & 255] + b) & 511];
  const g = (i, dx, dy) => GX[i] * dx + GY[i] * dy;
  const u = fade(fx);
  const v = fade(fy);
  const a = g(h(x0, y0), fx, fy);
  const b = g(h(x1, y0), fx - 1, fy);
  const c = g(h(x0, y1), fx, fy - 1);
  const d = g(h(x1, y1), fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}

function fbm2(u, v, freq, oct, seed) {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * perlin2(u * freq, v * freq, freq, seed + i * 17);
    freq *= 2;
    a *= 0.5;
  }
  return s;
}

function ridged(u, v, freq, oct, seed) {
  let s = 0;
  let a = 0.5;
  let w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(perlin2(u * freq, v * freq, freq, seed + i * 31));
    n = n * n * w;
    w = clamp(n * 1.7, 0, 1);
    s += n * a;
    freq *= 2;
    a *= 0.48;
  }
  return s;
}

function blur(src, N, r) {
  const M = N - 1;
  const tmp = new Float32Array(N * N);
  const out = new Float32Array(N * N);
  const k = 1 / (2 * r + 1);
  for (let j = 0; j < N; j++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[j * N + (i & M)];
    for (let i = 0; i < N; i++) {
      tmp[j * N + i] = s * k;
      s += src[j * N + ((i + r + 1) & M)] - src[j * N + ((i - r) & M)];
    }
  }
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += tmp[(j & M) * N + i];
    for (let j = 0; j < N; j++) {
      out[j * N + i] = s * k;
      s += tmp[((j + r + 1) & M) * N + i] - tmp[((j - r) & M) * N + i];
    }
  }
  return out;
}

function sunShadow(H, N, cell, sun, maxH) {
  const M = N - 1;
  const out = new Float32Array(N * N);
  const hl = Math.hypot(sun[0], sun[2]);
  const dx = sun[0] / hl;
  const dz = sun[2] / hl;
  const slope = sun[1] / hl;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const h0 = H[j * N + i];
      let lit = 1;
      let t = 1.5;
      for (let s = 0; s < 80; s++) {
        const ray = h0 + t * cell * slope;
        if (ray > maxH) break;
        const x = i + dx * t;
        const y = j + dz * t;
        const xi = Math.floor(x);
        const yi = Math.floor(y);
        const fx = x - xi;
        const fy = y - yi;
        const a = H[(yi & M) * N + (xi & M)];
        const b = H[(yi & M) * N + ((xi + 1) & M)];
        const c = H[((yi + 1) & M) * N + (xi & M)];
        const d = H[((yi + 1) & M) * N + ((xi + 1) & M)];
        const h = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        lit = Math.min(lit, 0.5 + (ray - h) / (t * cell * 0.05 + 6));
        if (lit <= 0) break;
        t += 1 + t * 0.05;
      }
      out[j * N + i] = smooth(0, 1, lit);
    }
  }
  return out;
}

function noise2D(N) {
  const out = new Uint8Array(N * N * 4);
  const f = [
    (u, v) => fbm2(u, v, 8, 6, 5) * 0.75 + 0.5,
    (u, v) => ridged(u, v, 10, 5, 77),
    (u, v) => fbm2(u, v, 32, 4, 143) * 0.8 + 0.5,
    (u, v) => fbm2(u, v, 4, 7, 199) * 0.75 + 0.5,
  ];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      for (let c = 0; c < 4; c++) out[(j * N + i) * 4 + c] = clamp(f[c](i / N, j / N), 0, 1) * 255;
    }
  }
  return out;
}

function worley3(N, cells, r) {
  const pts = new Float32Array(cells ** 3 * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = r();
  const out = new Float32Array(N ** 3);
  const s = cells / N;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const px = x * s;
        const py = y * s;
        const pz = z * s;
        const cx = Math.floor(px);
        const cy = Math.floor(py);
        const cz = Math.floor(pz);
        let best = 9;
        for (let k = -1; k <= 1; k++) {
          for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
              const id = (mod(cz + k, cells) * cells + mod(cy + j, cells)) * cells + mod(cx + i, cells);
              const ax = cx + i + pts[id * 3] - px;
              const ay = cy + j + pts[id * 3 + 1] - py;
              const az = cz + k + pts[id * 3 + 2] - pz;
              const d = ax * ax + ay * ay + az * az;
              if (d < best) best = d;
            }
          }
        }
        out[(z * N + y) * N + x] = 1 - Math.min(Math.sqrt(best), 1);
      }
    }
  }
  return out;
}

function value3(N, cells, r) {
  const g = new Float32Array(cells ** 3);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(N ** 3);
  const at = (x, y, z) => g[(mod(z, cells) * cells + mod(y, cells)) * cells + mod(x, cells)];
  const s = cells / N;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const X = Math.floor(x * s);
        const Y = Math.floor(y * s);
        const Z = Math.floor(z * s);
        const u = fade(x * s - X);
        const v = fade(y * s - Y);
        const w = fade(z * s - Z);
        const l = (a, b, t) => a + (b - a) * t;
        out[(z * N + y) * N + x] = l(
          l(l(at(X, Y, Z), at(X + 1, Y, Z), u), l(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), u), v),
          l(l(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), u), l(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), u), v),
          w,
        );
      }
    }
  }
  return out;
}

function cloudNoise(N) {
  const r = rng(4242);
  const w = [4, 8, 16].map((c) => worley3(N, c, r));
  const p = [4, 8, 16, 32].map((c) => value3(N, c, r));
  const out = new Uint8Array(N ** 3 * 2);
  for (let i = 0; i < N ** 3; i++) {
    const wf = w[0][i] * 0.6 + w[1][i] * 0.28 + w[2][i] * 0.12;
    const pf = p[0][i] * 0.5 + p[1][i] * 0.27 + p[2][i] * 0.15 + p[3][i] * 0.08;
    out[i * 2] = clamp(pf * 0.55 + wf * 0.6 - 0.03, 0, 1) * 255;
    out[i * 2 + 1] = clamp(w[1][i] * 0.55 + w[2][i] * 0.45, 0, 1) * 255;
  }
  return out;
}

function buildTextures({ sun, power }) {
  const noise = noise2D(512);
  const cloud = cloudNoise(64);
  const sky = solveSky(sun[1], power);
  self.postMessage({ done: true, noise, noiseN: 512, cloud, cloudN: 64, sky }, [noise.buffer, cloud.buffer, sky.sky.buffer]);
}

/** Heights are gzipped zigzag deltas in decimetres, low bytes first. Column 0 runs down, the rest run across. */
async function readHeights(base, N) {
  const res = await fetch(`${base}terrain/height.bin`);
  if (!res.ok) throw new Error('Could not load terrain heights');
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const H = new Float32Array(N * N);
  const high = N * N;
  const delta = (o) => {
    const z = raw[o] | (raw[o + high] << 8);
    return (z >> 1) ^ -(z & 1);
  };
  let edge = 0;
  for (let j = 0; j < N; j++) {
    edge += delta(j * N);
    let acc = edge;
    H[j * N] = acc / 10;
    for (let i = 1; i < N; i++) {
      const o = j * N + i;
      acc += delta(o);
      H[o] = acc / 10;
    }
  }
  return H;
}

async function readMasks(base, N) {
  const res = await fetch(`${base}terrain/masks.png`);
  if (!res.ok) throw new Error('Could not load terrain masks');
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const ctx = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, N, N);
  return ctx.getImageData(0, 0, N, N).data;
}

function halve(src, N) {
  const n = N / 2;
  const out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const o = j * 2 * N + i * 2;
      out[j * n + i] = (src[o] + src[o + 1] + src[o + N] + src[o + N + 1]) * 0.25;
    }
  }
  return out;
}

async function buildTerrain({ base, tile, maxH, sun }) {
  const step = (label, p) => self.postMessage({ progress: p, label });
  step('Unpacking the Bernese Alps', 0.1);
  const N = 4096;
  const S = N / 2;
  const [height, masks] = await Promise.all([readHeights(base, N), readMasks(base, S)]);
  step('Building terrain levels', 0.4);
  const mips = [height];
  for (let n = N; n > 1; n /= 2) mips.push(halve(mips.at(-1), n));

  step('Casting shadows', 0.55);
  const mid = mips[1];
  const shadow = sunShadow(mid, S, tile / S, sun, maxH);
  step('Lighting valleys', 0.85);
  const b1 = blur(blur(mid, S, 5), S, 5);
  const low = mips[2];
  const b2 = blur(blur(low, S / 2, 14), S / 2, 14);
  const surf = new Uint8Array(S * S * 4);
  const town = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const q = ((i / S) >> 1) * (S / 2) + ((i % S) >> 1);
    const ao = 1 - clamp((b1[i] - mid[i]) / 90, 0, 0.45) - clamp((b2[q] - low[q]) / 900, 0, 0.45);
    surf[i * 4] = masks[i * 4];
    surf[i * 4 + 1] = shadow[i] * 255;
    surf[i * 4 + 2] = clamp(ao, 0, 1) * 255;
    surf[i * 4 + 3] = masks[i * 4 + 1];
    town[i] = masks[i * 4 + 2];
  }
  self.postMessage({ done: true, mips, heightN: N, surf, surfN: S, town }, [...mips.map((m) => m.buffer), surf.buffer, town.buffer]);
}

self.onmessage = ({ data }) => {
  const job = data.job === 'textures' ? buildTextures : buildTerrain;
  Promise.resolve(job(data)).catch((e) => setTimeout(() => { throw e; }));
};
