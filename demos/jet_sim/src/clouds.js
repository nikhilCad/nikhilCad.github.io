import * as THREE from 'three';
import { Perlin, makeWorley, worley3, mulberry32 } from './noise.js';
import { WORLD, QUALITY, clamp } from './config.js';
import { ATMOSPHERE } from './shaders/common.js';

export function makeCloudNoise() {
  return { shape: makeShapeTexture(64), detail: makeDetailTexture(32) };
}

function make3D(data, n, format) {
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = format;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

// R = Perlin-Worley, GBA = Worley FBM at rising frequencies (Nubis-style shape noise).
function makeShapeTexture(N) {
  const rnd = mulberry32(1337);
  const perlin = new Perlin(7);
  const W4 = makeWorley(4, rnd), W8 = makeWorley(8, rnd), W16 = makeWorley(16, rnd), W32 = makeWorley(32, rnd);
  const inv = (W, u, v, w) => 1 - Math.min(worley3(W, u, v, w), 1);
  const data = new Uint8Array(N * N * N * 4);
  let k = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
        let pf = perlin.noise3(u * 4, v * 4, w * 4, 4)
          + 0.5 * perlin.noise3(u * 8, v * 8, w * 8, 8)
          + 0.25 * perlin.noise3(u * 16, v * 16, w * 16, 16);
        pf = clamp(pf / 1.75 * 0.9 + 0.5, 0, 1);
        const w4 = inv(W4, u, v, w), w8 = inv(W8, u, v, w), w16 = inv(W16, u, v, w), w32 = inv(W32, u, v, w);
        const wf1 = w4 * 0.625 + w8 * 0.25 + w16 * 0.125;
        const wf2 = w8 * 0.625 + w16 * 0.25 + w32 * 0.125;
        const wf3 = w16 * 0.75 + w32 * 0.25;
        const pw = clamp(wf1 + pf * (1 - wf1) - 0.15, 0, 1);
        data[k++] = pw * 255;
        data[k++] = wf1 * 255;
        data[k++] = wf2 * 255;
        data[k++] = wf3 * 255;
      }
    }
  }
  return make3D(data, N, THREE.RGBAFormat);
}

function makeDetailTexture(N) {
  const rnd = mulberry32(4242);
  const W4 = makeWorley(4, rnd), W8 = makeWorley(8, rnd), W16 = makeWorley(16, rnd);
  const inv = (W, u, v, w) => 1 - Math.min(worley3(W, u, v, w), 1);
  const data = new Uint8Array(N * N * N);
  let k = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
        data[k++] = (inv(W4, u, v, w) * 0.625 + inv(W8, u, v, w) * 0.25 + inv(W16, u, v, w) * 0.125) * 255;
      }
    }
  }
  return make3D(data, N, THREE.RedFormat);
}

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const CLOUD_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform sampler2D tDepth;
uniform sampler3D tShape;
uniform sampler3D tDetail;
uniform sampler2D tWeather;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uBottom;
uniform float uTop;
uniform float uWeatherSize;
uniform float uSigma;
uniform float uSunIntensity;
uniform float uAmbient;
uniform float uMaxDist;
varying vec2 vUv;
${ATMOSPHERE}

float remap(float v, float l0, float h0, float l1, float h1) {
  return l1 + (v - l0) * (h1 - l1) / (h0 - l0);
}
float hgPhase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566371 * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}

float cloudBase(vec3 p, out float hf) {
  vec4 w = texture(tWeather, p.xz / uWeatherSize);
  float cov = w.r;
  float top = uBottom + (uTop - uBottom) * mix(0.45, 1.0, w.g);
  hf = (p.y - uBottom) / (top - uBottom);
  if (cov < 0.03 || hf < 0.0 || hf > 1.0) return 0.0;
  float hgrad = smoothstep(0.0, 0.12, hf) * (1.0 - smoothstep(0.45, 1.0, hf));
  vec4 s = texture(tShape, (p + vec3(uTime * 6.0, 0.0, uTime * 2.5)) / 7000.0);
  float fbm = s.g * 0.625 + s.b * 0.25 + s.a * 0.125;
  float base = remap(s.r, fbm - 1.0, 1.0, 0.0, 1.0);
  base = remap(base * hgrad, 1.0 - cov, 1.0, 0.0, 1.0) * cov;
  return clamp(base, 0.0, 1.0);
}

float cloudDetail(vec3 p, float base, float hf) {
  float d = texture(tDetail, (p + vec3(uTime * 12.0, -uTime * 3.0, uTime * 5.0)) / 1100.0).r;
  float m = mix(d, 1.0 - d, clamp(hf * 4.0, 0.0, 1.0));
  return clamp(remap(base, m * 0.4, 1.0, 0.0, 1.0), 0.0, 1.0);
}

float lightMarch(vec3 p) {
  float od = 0.0;
  float st = 55.0;
  float hf;
  vec3 q = p;
  for (int i = 0; i < LIGHT_STEPS; i++) {
    q += uSunDir * st;
    float b = cloudBase(q, hf);
    if (b > 0.0) od += (i < 2 ? cloudDetail(q, b, hf) : b) * st;
    st *= 1.75;
  }
  return od;
}

// Multiple-scattering approximation (octaves with reduced extinction and anisotropy).
vec3 sunScatter(float od, float cosT) {
  float a = 1.0, b = 1.0, c = 1.0;
  float s = 0.0;
  for (int o = 0; o < 3; o++) {
    float ph = mix(hgPhase(cosT, 0.75 * c), hgPhase(cosT, -0.25 * c), 0.3);
    s += b * ph * exp(-uSigma * od * a);
    a *= 0.25; b *= 0.55; c *= 0.5;
  }
  return uSunColor * uSunIntensity * s;
}

void main() {
  float depth = texture(tDepth, vUv).r;
  vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vp.xyz /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 ro = uCamPos;
  vec3 rd = normalize(wp - ro);
  float sceneDist = depth >= 0.999999 ? 1e9 : length(vp.xyz);

  float tMin, tMax;
  if (abs(rd.y) < 1e-5) {
    tMin = 0.0;
    tMax = (ro.y > uBottom && ro.y < uTop) ? uMaxDist : -1.0;
  } else {
    float t0 = (uBottom - ro.y) / rd.y;
    float t1 = (uTop - ro.y) / rd.y;
    tMin = max(min(t0, t1), 0.0);
    tMax = max(t0, t1);
  }
  tMax = min(tMax, min(sceneDist, uMaxDist));
  if (tMax <= tMin) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float cosT = dot(rd, uSunDir);
  vec3 L = vec3(0.0);
  float T = 1.0;
  float wd = 0.0, ws = 0.0;
  float t = tMin + clamp(tMin * 0.03, 30.0, 900.0) * jitter;

  for (int i = 0; i < CLOUD_STEPS; i++) {
    if (t >= tMax || T < 0.01) break;
    float dt = clamp(t * 0.03, 30.0, 900.0);
    vec3 p = ro + rd * t;
    float hf;
    float b = cloudBase(p, hf);
    if (b > 0.0) {
      float d = cloudDetail(p, b, hf);
      if (d > 0.003) {
        float sigE = d * uSigma;
        float od = lightMarch(p);
        float powder = 1.0 - 0.6 * exp(-sigE * 120.0);
        vec3 sun = sunScatter(od, cosT) * powder;
        vec3 amb = mix(vec3(0.20, 0.24, 0.31), vec3(0.62, 0.72, 0.88), hf) * uAmbient;
        float Ts = exp(-sigE * dt);
        float a = T * (1.0 - Ts);
        L += (sun + amb) * a;
        wd += a * t;
        ws += a;
        T *= Ts;
      }
      t += dt;
    } else {
      t += dt * 1.8;
    }
  }

  float ad = ws > 0.0 ? wd / ws : tMax;
  L = mix(L, fogColor(rd) * (1.0 - T), heightFog(ro, rd, ad));
  gl_FragColor = vec4(L, T);
}
`;

export function makeCloudMaterial(noise, weather, uniforms) {
  return new THREE.ShaderMaterial({
    defines: { CLOUD_STEPS: QUALITY.cloudSteps, LIGHT_STEPS: QUALITY.lightSteps },
    uniforms: {
      uSunDir: uniforms.uSunDir,
      uSunColor: uniforms.uSunColor,
      uTime: uniforms.uTime,
      tDepth: { value: null },
      tShape: { value: noise.shape },
      tDetail: { value: noise.detail },
      tWeather: { value: weather.texture },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uBottom: { value: WORLD.cloudBottom },
      uTop: { value: WORLD.cloudTop },
      uWeatherSize: { value: WORLD.weatherSize },
      uSigma: { value: 0.03 },
      uSunIntensity: { value: 22 },
      uAmbient: { value: 1.0 },
      uMaxDist: { value: 32000 },
    },
    vertexShader: FS_VERT,
    fragmentShader: CLOUD_FRAG,
    depthTest: false,
    depthWrite: false,
  });
}

export { FS_VERT };
