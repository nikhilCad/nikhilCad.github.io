import * as THREE from 'three';
import { Perlin } from './noise.js';
import { WORLD, clamp, smoothstep } from './config.js';

// 2D weather map: R = coverage, G = cloud top height. Shared by GPU (clouds, shadows) and CPU (in-cloud test).
export class Weather {
  constructor() {
    const res = WORLD.weatherRes;
    this.res = res;
    this.cov = new Float32Array(res * res);
    this.type = new Float32Array(res * res);
    const pa = new Perlin(5), pb = new Perlin(6);
    const data = new Uint8Array(res * res * 4);

    for (let v = 0; v < res; v++) {
      for (let u = 0; u < res; u++) {
        const x = u / res, y = v / res;
        const n = fbmPeriodic(pa, x, y, 4, 5);
        const t = fbmPeriodic(pb, x, y, 3, 3);
        const cov = smoothstep(-0.3, 0.22, n);
        const type = clamp(t * 1.1 + 0.5, 0, 1);
        const i = v * res + u;
        this.cov[i] = Math.round(cov * 255) / 255;
        this.type[i] = Math.round(type * 255) / 255;
        data[i * 4] = Math.round(cov * 255);
        data[i * 4 + 1] = Math.round(type * 255);
        data[i * 4 + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.texture = tex;
  }

  // Bilinear sample matching GPU LinearFilter + RepeatWrapping.
  sample(x, z, out) {
    const res = this.res;
    const fu = (x / WORLD.weatherSize) * res - 0.5;
    const fv = (z / WORLD.weatherSize) * res - 0.5;
    const iu = Math.floor(fu), iv = Math.floor(fv);
    const tu = fu - iu, tv = fv - iv;
    const u0 = ((iu % res) + res) % res, u1 = (u0 + 1) % res;
    const v0 = ((iv % res) + res) % res, v1 = (v0 + 1) % res;
    const bl = (arr) => {
      const a = arr[v0 * res + u0], b = arr[v0 * res + u1];
      const c = arr[v1 * res + u0], d = arr[v1 * res + u1];
      return (a + (b - a) * tu) * (1 - tv) + (c + (d - c) * tu) * tv;
    };
    out.cov = bl(this.cov);
    out.type = bl(this.type);
    return out;
  }

  // Rough CPU estimate (0..1) of how deep inside a cloud the point is.
  cloudAmount(p) {
    const w = this.sample(p.x, p.z, this._tmp || (this._tmp = {}));
    const top = WORLD.cloudBottom + (WORLD.cloudTop - WORLD.cloudBottom) * (0.45 + 0.55 * w.type);
    const h = (p.y - WORLD.cloudBottom) / (top - WORLD.cloudBottom);
    if (h <= 0 || h >= 1 || w.cov < 0.03) return 0;
    const hg = smoothstep(0, 0.12, h) * (1 - smoothstep(0.45, 1, h));
    const base = ((0.8 * hg - (1 - w.cov)) / w.cov) * w.cov;
    return clamp(base * 4, 0, 1);
  }
}

function fbmPeriodic(p, x, y, baseFreq, octaves) {
  let s = 0, amp = 1, norm = 0, f = baseFreq;
  for (let o = 0; o < octaves; o++) {
    s += p.noise2(x * f, y * f, f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return s / norm;
}
