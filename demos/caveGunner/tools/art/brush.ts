import { valueNoise } from '../../src/world/rng.ts';

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

const N = 512;
const MASK = N - 1;
const noise = (seed: number, fx: number, fy = fx) => {
  const field = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) field[y * N + x] = valueNoise(seed, x / fx, y / fy, N / Math.max(fx, fy));
  return field;
};
const WOBBLE_X = noise(201, 32);
const WOBBLE_Y = noise(202, 32);
const PATCH = noise(205, 64);
/** Long, thin marks. They break the border between two tones the way a dry brush does. */
const BRISTLE = (() => {
  const field = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const along = (x + y) & MASK;
      const across = (x - y) & MASK;
      field[y * N + x] = valueNoise(206, along / 64, across / 4, N / 4) * 0.6 + valueNoise(207, along / 32, across / 8, N / 8) * 0.4;
    }
  }
  return field;
})();

const EDGE_WOBBLE = 4.4;
/** Distance between two tones of paint, on a scale where 1 is white. */
const TONE = 0.1;
const INK = [7, 9, 18];

export const at = (field: Float32Array, x: number, y: number) => field[((y | 0) & MASK) * N + ((x | 0) & MASK)];
export const bristle = (x: number, y: number) => at(BRISTLE, x, y);

/** Turns a smooth value into flat steps with a brushed border. */
export function flat(value: number, step: number, rough: number): number {
  const v = value / step + rough;
  const low = Math.floor(v);
  const t = Math.min(1, Math.max(0, (v - low - 0.42) / 0.16));
  return (low + t * t * (3 - 2 * t)) * step;
}

/**
 * Redraws an image as ink and gouache: smooth shading becomes a few flat tones with brushed borders,
 * outlines wobble like a hand-drawn line, and a dark line falls where two colours meet.
 */
export function paintOver(image: Pixels, { size = 1, seed = 1 } = {}): void {
  const { width: w, height: h, data } = image;
  const src = new Uint8ClampedArray(data);
  const shift = (seed * 97) & MASK;
  const amp = EDGE_WOBBLE * Math.min(1, size);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, Math.round(x + (at(WOBBLE_X, x + shift, y + shift) - 0.5) * amp)));
      const sy = Math.min(h - 1, Math.max(0, Math.round(y + (at(WOBBLE_Y, x + shift, y + shift) - 0.5) * amp)));
      const from = (sy * w + sx) * 4;
      const to = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) src[to + c] = data[from + c];
    }
  }
  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) lum[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.55 + src[i * 4 + 2] * 0.15) / 255;

  const reach = Math.max(1, Math.round(2.2 * Math.min(1.2, size)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const alpha = src[i + 3];
      data[i + 3] = alpha;
      // Thin veils of light are left alone, or they would show as rings.
      if (alpha < 200) {
        for (let c = 0; c < 3; c++) data[i + c] = src[i + c];
        continue;
      }
      const v = Math.sqrt(lum[p]);
      const rough = (at(BRISTLE, x / size + shift, y / size) - 0.5) * 0.9 + (at(PATCH, x + shift, y) - 0.5) * 0.5;
      const tone = Math.max(0.02, flat(v, TONE, rough));
      const k = (tone / Math.max(0.02, v)) ** 2 * (0.97 + at(PATCH, y, x + shift) * 0.06);

      let line = 0;
      for (const [dx, dy] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (src[q * 4 + 3] < 200) continue;
        // Only the darker side takes the line, so small bright shapes keep their size.
        line = Math.max(line, Math.sqrt(lum[q]) - v);
      }
      const ink = Math.min(1, Math.max(0, (line - 0.2) / 0.16)) * (0.45 + pressure(x + shift, y) * 0.5);
      for (let c = 0; c < 3; c++) data[i + c] = src[i + c] * k * (1 - ink) + INK[c] * ink;
    }
  }
}

/** Uneven pressure of a hand: strong in places, lost in others. 0..1 */
export function pressure(x: number, y: number): number {
  const v = at(PATCH, x, y) * 0.75 + at(WOBBLE_X, x, y) * 0.25;
  return Math.max(0, Math.min(1, (v - 0.22) / 0.4));
}
