import * as THREE from 'three';
import { Perlin } from './noise.js';
import { WORLD, BASE_POS, SUN_DIR, SUN_COLOR, clamp, lerp, smoothstep } from './config.js';
import { ATMOSPHERE, NOISE2 } from './shaders/common.js';

export function makeSharedUniforms(weather) {
  return {
    uSunDir: { value: SUN_DIR },
    uSunColor: { value: new THREE.Vector3(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b) },
    uCamPos: { value: new THREE.Vector3() },
    tWeather: { value: weather.texture },
    uWeatherSize: { value: WORLD.weatherSize },
    uCloudMid: { value: (WORLD.cloudBottom + WORLD.cloudTop) * 0.5 },
    uSea: { value: WORLD.seaLevel },
    uTime: { value: 0 },
  };
}

const WORLD_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CLOUD_SHADOW = /* glsl */ `
uniform sampler2D tWeather;
uniform float uWeatherSize;
uniform float uCloudMid;
float cloudShadow(vec3 wp) {
  vec3 sp = wp + uSunDir * ((uCloudMid - wp.y) / max(uSunDir.y, 0.1));
  float cov = texture2D(tWeather, sp.xz / uWeatherSize).r;
  return 1.0 - 0.8 * smoothstep(0.2, 0.6, cov);
}
`;

const TERRAIN_FRAG = /* glsl */ `
uniform vec3 uCamPos;
uniform float uSea;
varying vec3 vWorld;
varying vec3 vNormal;
${ATMOSPHERE}
${NOISE2}
${CLOUD_SHADOW}
void main() {
  vec2 xz = vWorld.xz;
  float dn = fbm2(xz * 0.012);
  float e = 0.35;
  float gx = fbm2((xz + vec2(e, 0.0)) * 0.012) - dn;
  float gz = fbm2((xz + vec2(0.0, e)) * 0.012) - dn;
  vec3 n = normalize(normalize(vNormal) + vec3(-gx, 0.0, -gz) * 6.0);

  float slope = 1.0 - n.y;
  float h = vWorld.y + (dn - 0.5) * 180.0;
  vec3 grass = mix(vec3(0.06, 0.10, 0.04), vec3(0.12, 0.13, 0.06), vnoise(xz * 0.002));
  vec3 rock = mix(vec3(0.16, 0.15, 0.14), vec3(0.24, 0.21, 0.18), vnoise(xz * 0.01));
  vec3 snow = vec3(0.85, 0.88, 0.94);
  vec3 sand = vec3(0.34, 0.31, 0.24);

  vec3 col = grass;
  col = mix(col, sand, 1.0 - smoothstep(uSea + 4.0, uSea + 30.0, vWorld.y));
  col = mix(col, rock, smoothstep(0.22, 0.42, slope + (dn - 0.5) * 0.25));
  col = mix(col, rock, smoothstep(900.0, 1400.0, h) * 0.7);
  float snowAmt = smoothstep(1550.0, 1850.0, h) * (1.0 - smoothstep(0.45, 0.7, slope));
  col = mix(col, snow, snowAmt);

  float shadow = cloudShadow(vWorld);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 amb = mix(vec3(0.18, 0.20, 0.24), vec3(0.34, 0.44, 0.60), n.y * 0.5 + 0.5);
  vec3 lit = col * (uSunColor * ndl * shadow * 2.4 + amb * (0.55 + 0.45 * shadow));

  vec3 toP = vWorld - uCamPos;
  float dist = length(toP);
  vec3 rd = toP / dist;
  vec3 hv = normalize(uSunDir - rd);
  lit += snowAmt * uSunColor * pow(max(dot(n, hv), 0.0), 40.0) * 0.4 * shadow;
  lit = mix(lit, fogColor(rd), heightFog(uCamPos, rd, dist));
  gl_FragColor = vec4(lit, 1.0);
}
`;

const WATER_FRAG = /* glsl */ `
uniform vec3 uCamPos;
uniform float uTime;
varying vec3 vWorld;
${ATMOSPHERE}
${NOISE2}
${CLOUD_SHADOW}
void main() {
  vec2 xz = vWorld.xz;
  float a = vnoise(xz * 0.02 + uTime * 0.05);
  float b = vnoise(xz * 0.05 - uTime * 0.08);
  vec3 n = normalize(vec3((a - 0.5) * 0.12, 1.0, (b - 0.5) * 0.12));
  vec3 toP = vWorld - uCamPos;
  float dist = length(toP);
  vec3 rd = toP / dist;
  vec3 r = reflect(rd, n);
  r.y = abs(r.y);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
  float shadow = cloudShadow(vWorld);
  vec3 deep = vec3(0.01, 0.04, 0.06) * (0.4 + 0.6 * shadow);
  vec3 col = mix(deep, skyColor(r) * (0.5 + 0.5 * shadow), fres);
  col += uSunColor * pow(max(dot(r, uSunDir), 0.0), 600.0) * 8.0 * shadow;
  col = mix(col, fogColor(rd), heightFog(uCamPos, rd, dist));
  gl_FragColor = vec4(col, 1.0);
}
`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
${ATMOSPHERE}
void main() {
  vec3 rd = normalize(vDir);
  vec3 col = skyColor(rd);
  float sd = dot(rd, uSunDir);
  col += uSunColor * smoothstep(0.99975, 0.99992, sd) * 40.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Terrain {
  constructor(uniforms) {
    const N = WORLD.terrainSegments;
    const S = WORLD.terrainSize;
    this.n = N;
    this.cell = S / N;
    this.half = S / 2;
    this.heights = new Float32Array((N + 1) * (N + 1));
    const p = new Perlin(42), p2 = new Perlin(99);

    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        this.heights[j * (N + 1) + i] = heightFn(-this.half + i * this.cell, -this.half + j * this.cell, p, p2);
      }
    }

    this.mesh = new THREE.Mesh(this.buildGeometry(), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: WORLD_VERT,
      fragmentShader: TERRAIN_FRAG,
    }));
    this.mesh.frustumCulled = false;
  }

  buildGeometry() {
    const N = this.n, W = N + 1, H = this.heights, c = this.cell;
    const pos = new Float32Array(W * W * 3);
    const nor = new Float32Array(W * W * 3);
    const at = (i, j) => H[clamp(j, 0, N) * W + clamp(i, 0, N)];
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const k = (j * W + i) * 3;
        pos[k] = -this.half + i * c;
        pos[k + 1] = at(i, j);
        pos[k + 2] = -this.half + j * c;
        const nx = -(at(i + 1, j) - at(i - 1, j)) / (2 * c);
        const nz = -(at(i, j + 1) - at(i, j - 1)) / (2 * c);
        const l = Math.hypot(nx, 1, nz);
        nor[k] = nx / l; nor[k + 1] = 1 / l; nor[k + 2] = nz / l;
      }
    }
    const idx = new Uint32Array(N * N * 6);
    let o = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * W + i, b = a + 1, cc = a + W, d = cc + 1;
        idx[o++] = a; idx[o++] = cc; idx[o++] = b;
        idx[o++] = b; idx[o++] = cc; idx[o++] = d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  heightAt(x, z) {
    const N = this.n, W = N + 1;
    const fx = (x + this.half) / this.cell, fz = (z + this.half) / this.cell;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -300;
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const H = this.heights;
    const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  // Ground or sea, whichever is higher.
  floorAt(x, z) {
    return Math.max(this.heightAt(x, z), WORLD.seaLevel);
  }
}

function heightFn(x, z, p, p2) {
  let base = 0, amp = 1, f = 1 / 9000;
  for (let o = 0; o < 4; o++) { base += p.noise2(x * f + 31.7, z * f - 12.1) * amp; amp *= 0.5; f *= 2; }
  base = base * 260 + 150;

  const m = p2.noise2(x / 18000 + 3.1, z / 18000 - 7.3) + 0.5 * p2.noise2(x / 9000 + 1.7, z / 9000 + 4.2);
  const mask = smoothstep(-0.2, 0.45, m);

  let r = 0, w = 1;
  amp = 1; f = 1 / 6500;
  for (let o = 0; o < 6; o++) {
    let n = 1 - Math.abs(p.noise2(x * f + 11.3, z * f - 5.7));
    n *= n;
    n *= w;
    w = clamp(n * 1.8, 0, 1);
    r += n * amp;
    amp *= 0.5;
    f *= 2.03;
  }
  let h = base + mask * Math.pow(r / 1.3, 1.6) * 1800;

  const db = Math.hypot(x - BASE_POS.x, z - BASE_POS.z);
  h = lerp(h, BASE_POS.y, smoothstep(3800, 1700, db));

  const e = Math.max(Math.abs(x), Math.abs(z));
  return lerp(h, -300, smoothstep(17000, 23500, e));
}

export function makeWater(uniforms) {
  const g = new THREE.PlaneGeometry(400000, 400000, 1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WORLD_VERT,
    fragmentShader: WATER_FRAG,
  }));
  m.position.y = WORLD.seaLevel;
  m.frustumCulled = false;
  return m;
}

export function makeSky(uniforms, radius = 200000) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export function makeAirBase() {
  const g = new THREE.Group();
  const tarmac = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.9 });
  const bldg = new THREE.MeshStandardMaterial({ color: 0x777a72, roughness: 0.8 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.7 });
  const runway = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 3000), tarmac);
  g.add(runway);
  for (let z = -1400; z <= 1400; z += 100) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1, 40), stripe);
    s.position.set(0, 0.05, z);
    g.add(s);
  }
  const apron = new THREE.Mesh(new THREE.BoxGeometry(300, 1, 600), tarmac);
  apron.position.set(220, 0, 0);
  g.add(apron);
  for (let i = 0; i < 5; i++) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(50, 18, 60), bldg);
    h.position.set(400, 9, -240 + i * 120);
    g.add(h);
  }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, 45, 10), bldg);
  tower.position.set(160, 22, 380);
  g.add(tower);
  g.position.copy(BASE_POS);
  g.position.y += 0.5;
  return g;
}
