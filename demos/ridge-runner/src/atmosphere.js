// Single and multiple scattering after Hillaire 2020, solved once for a fixed sun. Lengths in km.
const GROUND = 6360;
const TOP = 6460;
const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3];
const MIE_S = 3.996e-3;
const MIE_T = 8.396e-3;
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3];
const MIE_G = 0.8;
const EYE = 1.2;
const T_MU = 160;
const T_H = 48;
const M_N = 20;

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const toEdge = (r, mu, edge) => {
  const d = r * r * (mu * mu - 1) + edge * edge;
  return d < 0 ? -1 : -r * mu + (edge === TOP ? 1 : -1) * Math.sqrt(d);
};

function extinction(h, out) {
  const ray = Math.exp(-h / 8);
  const mie = Math.exp(-h / 1.2) * MIE_T;
  const o3 = Math.max(0, 1 - Math.abs(h - 25) / 15);
  for (let c = 0; c < 3; c++) out[c] = RAYLEIGH[c] * ray + mie + OZONE[c] * o3;
}

function bilinear(table, w, h, u, v, out) {
  const x = clamp(u, 0, 1) * (w - 1);
  const y = clamp(v, 0, 1) * (h - 1);
  const i = Math.min(Math.floor(x), w - 2);
  const j = Math.min(Math.floor(y), h - 2);
  const fx = x - i;
  const fy = y - j;
  for (let c = 0; c < 3; c++) {
    const at = (a, b) => table[(b * w + a) * 3 + c];
    out[c] = (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }
}

function transmittanceTable() {
  const table = new Float32Array(T_MU * T_H * 3);
  const e = [0, 0, 0];
  for (let j = 0; j < T_H; j++) {
    const r = GROUND + 0.001 + 99.9 * (j / (T_H - 1)) ** 2;
    for (let i = 0; i < T_MU; i++) {
      const mu = -0.2 + (1.2 * i) / (T_MU - 1);
      const L = toEdge(r, mu, TOP);
      const od = [0, 0, 0];
      for (let s = 0; s < 40; s++) {
        const t = ((s + 0.5) / 40) * L;
        extinction(Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - GROUND), e);
        for (let c = 0; c < 3; c++) od[c] += (e[c] * L) / 40;
      }
      const blocked = mu < 0 && toEdge(r, mu, GROUND) > 0;
      for (let c = 0; c < 3; c++) table[(j * T_MU + i) * 3 + c] = blocked ? 0 : Math.exp(-od[c]);
    }
  }
  return (r, mu, out) => bilinear(table, T_MU, T_H, (mu + 0.2) / 1.2, Math.sqrt(Math.max(r - GROUND, 0) / 99.9), out);
}

/** Marches a view ray. `visit` receives the step data and accumulates what it needs. */
function march(r, mu, sunDot, steps, sunTr, sunMu, visit) {
  const ground = toEdge(r, mu, GROUND);
  const L = mu < 0 && ground > 0 ? ground : toEdge(r, mu, TOP);
  const T = [1, 1, 1];
  const e = [0, 0, 0];
  const st = [0, 0, 0];
  let prev = 0;
  for (let s = 0; s < steps; s++) {
    const t = L * ((s + 0.5) / steps) ** 2;
    const end = L * ((s + 1) / steps) ** 2;
    const dt = end - prev;
    prev = end;
    const rr = Math.sqrt(r * r + t * t + 2 * r * mu * t);
    const h = Math.max(rr - GROUND, 0);
    const ms = (r * sunMu + t * sunDot) / rr;
    extinction(h, e);
    sunTr(rr, ms, st);
    visit(h, ms, e, st, T, dt);
    for (let c = 0; c < 3; c++) T[c] *= Math.exp(-e[c] * dt);
  }
}

function multiTable(sunTr) {
  const table = new Float32Array(M_N * M_N * 3);
  const DIRS = 48;
  for (let j = 0; j < M_N; j++) {
    const r = GROUND + 0.01 + 80 * (j / (M_N - 1)) ** 2;
    for (let i = 0; i < M_N; i++) {
      const sunMu = -0.2 + (1.2 * i) / (M_N - 1);
      const sunS = Math.sqrt(Math.max(0, 1 - sunMu * sunMu));
      const L2 = [0, 0, 0];
      const F = [0, 0, 0];
      for (let k = 0; k < DIRS; k++) {
        const y = 1 - (2 * (k + 0.5)) / DIRS;
        const x = Math.sqrt(1 - y * y) * Math.cos(k * 2.39996);
        march(r, y, y * sunMu + x * sunS, 14, sunTr, sunMu, (h, ms, e, st, T, dt) => {
          const ray = Math.exp(-h / 8);
          const mie = Math.exp(-h / 1.2) * MIE_S;
          for (let c = 0; c < 3; c++) {
            const sc = RAYLEIGH[c] * ray + mie;
            const seg = (T[c] * (1 - Math.exp(-e[c] * dt))) / e[c];
            L2[c] += (sc * st[c] * seg) / (4 * Math.PI) / DIRS;
            F[c] += (sc * seg) / DIRS;
          }
        });
      }
      for (let c = 0; c < 3; c++) table[(j * M_N + i) * 3 + c] = L2[c] / (1 - F[c]);
    }
  }
  return (h, mu, out) => bilinear(table, M_N, M_N, (mu + 0.2) / 1.2, Math.sqrt(h / 80), out);
}

/**
 * Sky radiance by angle from the sun's azimuth (u) and sqrt of the elevation sine (v),
 * with the matching sunlight and ambient colours for the ground.
 */
export function solveSky(sunY, illuminance, W = 128, H = 80) {
  const sunTr = transmittanceTable();
  const multi = multiTable(sunTr);
  const r = GROUND + EYE;
  const sunS = Math.sqrt(1 - sunY * sunY);
  const sky = new Float32Array(W * H * 4);
  const amb = [0, 0, 0];
  const ms = [0, 0, 0];
  let weight = 0;
  for (let j = 0; j < H; j++) {
    const y = Math.max((j / (H - 1)) ** 2, 0.0008);
    const hor = Math.sqrt(Math.max(0, 1 - y * y));
    for (let i = 0; i < W; i++) {
      const c0 = y * sunY + hor * sunS * Math.cos((i / (W - 1)) * Math.PI);
      const pr = (3 / (16 * Math.PI)) * (1 + c0 * c0);
      const g2 = MIE_G * MIE_G;
      const pm = ((3 / (8 * Math.PI)) * (1 - g2) * (1 + c0 * c0)) / ((2 + g2) * (1 + g2 - 2 * MIE_G * c0) ** 1.5);
      const L = [0, 0, 0];
      march(r, y, c0, 36, sunTr, sunY, (h, mu, e, st, T, dt) => {
        const ray = Math.exp(-h / 8);
        const mie = Math.exp(-h / 1.2) * MIE_S;
        multi(h, mu, ms);
        for (let c = 0; c < 3; c++) {
          const src = (RAYLEIGH[c] * ray * pr + mie * pm) * st[c] + (RAYLEIGH[c] * ray + mie) * ms[c];
          L[c] += (src * T[c] * (1 - Math.exp(-e[c] * dt))) / e[c];
        }
      });
      const w = y * 2 * (j / (H - 1));
      weight += w;
      for (let c = 0; c < 3; c++) {
        sky[(j * W + i) * 4 + c] = L[c] * illuminance;
        amb[c] += L[c] * illuminance * w;
      }
      sky[(j * W + i) * 4 + 3] = 1;
    }
  }
  const sun = [0, 0, 0];
  sunTr(r, sunY, sun);
  return { sky, W, H, sun: sun.map((v) => v * illuminance), ambient: amb.map((v) => v / weight) };
}
