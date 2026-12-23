import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SUN } from './config.js';
import { CLOUD_FN, COMMON, FULLSCREEN_VS } from './glsl.js';

const DEPTH_FN = /* glsl */ `
uniform sampler2D uDepth;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCam;
vec3 viewPos(vec2 uv, float z) {
  vec4 p = uInvProj * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const CLOUD_FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
${DEPTH_FN}
varying vec2 vUv;
uniform sampler2D uHistory;
uniform mat4 uPrevVP;
uniform float uFrame;
uniform float uHistoryValid;
uniform sampler2D uHeight;
uniform sampler2D uSurf;

const float MAXT = 34000.0;

float density(vec3 p, float cov, bool detail) {
  float h = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 14.0, 0.0, uTime * 5.0);
  float shape = texture(uCloudTex, q / 4300.0).r;
  float profile = smoothstep(0.0, 0.10, h) * smoothstep(1.0, 0.25, h / max(cov, 0.05) * 0.8);
  float d = shape * profile - (1.0 - cov * 0.62);
  if (d <= 0.0) return 0.0;
  if (detail) {
    float e = texture(uCloudTex, q / 610.0).g * 0.65 + texture(uCloudTex, q / 190.0).g * 0.35;
    d -= (1.0 - e) * 0.26 * (1.0 - d);
  }
  return max(d, 0.0) * 0.055;
}

void main() {
  float z = texture2D(uDepth, vUv).r;
  vec3 vp = viewPos(vUv, z);
  float sceneT = z >= 1.0 ? 1e9 : length(vp);
  vec3 rd = normalize(mat3(uCamWorld) * viewPos(vUv, 0.5));
  vec3 ro = uCam;

  float ta = (CLOUD_LO - ro.y) / rd.y;
  float tb = (CLOUD_HI - ro.y) / rd.y;
  float t0 = max(min(ta, tb), 0.0);
  float t1 = min(max(ta, tb), min(sceneT, MAXT));
  if (sceneT < 80.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  const int STEPS = 24;
  float L = max(t1 - t0, 0.0);
  float jitter = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803399);
  float mu = dot(rd, SUN);
  float phase = mix(hg(mu, 0.72), hg(mu, -0.18), 0.45) * 12.566;
  vec3 skyAmb = uSkyAmb * mix(2.2, 0.62, uOvercast);
  float dim = mix(1.0, 0.3, uOvercast);
  vec3 sum = vec3(0.0);
  float T = 1.0;
  float depthSum = 0.0;
  float wSum = 0.0;
  float prev = t0;

  for (int i = 0; i < STEPS && L > 0.0; i++) {
    float t = t0 + L * pow((float(i) + jitter) / float(STEPS), 1.6);
    float dt = t - prev;
    prev = t;
    vec3 p = ro + rd * t;
    float cov = cloudCoverage(p.xz);
    if (cov < 0.04) continue;
    float d = density(p, cov, t < 9000.0);
    if (d <= 0.0) continue;

    float od = 0.0;
    float s = 45.0;
    float ls = 0.0;
    for (int k = 0; k < (uOvercast > 0.5 ? 2 : 3); k++) {
      ls += s;
      vec3 lp = p + SUN * ls;
      od += density(lp, cloudCoverage(lp.xz), false) * s;
      s *= 2.3;
    }
    float beer = exp(-od * 0.8) * 0.72 + exp(-od * 0.17) * 0.28;
    float powder = 1.0 - 0.55 * exp(-d * 160.0);
    float hf = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO);
    vec3 light = SUN_COL * dim * 0.3183 * beer * powder * (0.42 + 0.58 * phase) + skyAmb * (0.38 + 0.72 * hf);
    float a = 1.0 - exp(-d * dt);
    sum += T * a * light;
    depthSum += T * a * t;
    wSum += T * a;
    T *= 1.0 - a;
    if (T < 0.03) { T = 0.0; break; }
  }

  if (uPrecip > 0.02 && T > 0.02) {
    // Curtains of rain or snow that hang under the thicker cloud.
    float end = min(rd.y > 0.001 ? min(ta, sceneT) : sceneT, 16000.0);
    float fall = 0.0;
    for (int i = 0; i < 8 && ro.y < CLOUD_LO; i++) {
      float t = end * (float(i) + jitter) / 8.0;
      vec3 p = ro + rd * t;
      float c = smoothstep(0.35, 0.95, cloudCoverage(p.xz + p.y * vec2(0.25, 0.12)));
      fall += c * (0.6 + 0.8 * texture(uCloudTex, vec3(p.xz / 1300.0, 0.4)).g) * end / 8.0;
    }
    float a = 1.0 - exp(-fall * 0.00016 * uPrecip);
    vec3 veil = atmosphere(vec3(rd.x, abs(rd.y) + 0.12, rd.z)) * 0.8;
    float seen = 1.0 - a;
    sum = sum * seen + veil * a;
    depthSum += a * end * 0.5;
    wSum += a;
    T *= seen;
  }

  // Haze and valley mist lit through the gaps between the ridges: this gives the light beams.
  float reach = min(sceneT, 15000.0);
  vec3 glow = vec3(0.0);
  float clear = 1.0;
  float beam = 0.35 + 1.9 * hg(mu, 0.62) * 12.566 * 0.25;
  float last = 0.0;
  for (int i = 0; i < 10; i++) {
    float t = reach * pow((float(i) + jitter) / 10.0, 1.7);
    float dt = t - last;
    last = t;
    vec3 p = ro + rd * t;
    if (p.y > 3400.0) continue;
    vec2 st = p.xz / TILE;
    float floor_ = max(textureLod(uHeight, st, 3.0).r, WATER);
    float up = max(p.y - floor_, 0.0);
    float drift = texture(uCloudTex, vec3((p.xz + uTime * vec2(9.0, 4.0)) / 5200.0, 0.35 + p.y / 2600.0)).r;
    float bank = smoothstep(0.50, 0.80, drift) * exp(-up / 120.0) * smoothstep(1500.0, 500.0, p.y);
    float d = 0.000022 * exp(-p.y / 1100.0) * (0.6 + 0.8 * drift) + bank * mix(0.00022, 0.0009, sat(uHaze * 0.3 - 0.3));
    float lit = mix(textureLod(uSurf, st, 1.0).g, 1.0, smoothstep(150.0, 1100.0, up)) * (1.0 - 0.9 * uOvercast);
    float a = 1.0 - exp(-d * dt);
    glow += clear * a * (SUN_COL * 0.10 * beam * lit + uSkyAmb * 0.85);
    clear *= 1.0 - a;
  }
  sum = sum * clear + glow;
  T *= clear;

  // Without cloud on the ray, the mist must follow the ground behind it: distance 0 smears one pixel over the view.
  float still = L > 0.0 ? t0 + L * 0.5 : reach;
  float md = wSum > 1e-4 ? depthSum / wSum : still;
  vec3 mp = ro + rd * md;
  float alpha = 1.0 - T;
  vec3 cloud = sum - glow;
  float own = 1.0 - T / clear;
  vec3 col = (own > 1e-4 ? aerial(cloud / (own * clear), ro, mp) * own * clear : vec3(0.0));
  float fade = smoothstep(MAXT, MAXT * 0.55, md);
  vec4 cur = vec4(col * fade + glow, clear * mix(1.0, T / clear, fade));

  vec4 pc = uPrevVP * vec4(mp, 1.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  if (uHistoryValid > 0.5 && pc.w > 0.0 && all(greaterThan(puv, vec2(0.0))) && all(lessThan(puv, vec2(1.0)))) {
    vec4 hist = texture2D(uHistory, puv);
    float k = mix(0.89, 0.35, smoothstep(0.15, 0.5, abs(hist.a - cur.a)));
    cur = mix(cur, hist, k);
  }
  if (any(isnan(cur)) || any(isinf(cur))) cur = vec4(0.0, 0.0, 0.0, 1.0);
  gl_FragColor = cur;
}
`;

const COMPOSITE_FS = /* glsl */ `
${DEPTH_FN}
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uClouds;
uniform sampler2D uNoise;
uniform vec2 uCloudTexel;
uniform vec3 uHeatA;
uniform vec3 uHeatB;
uniform float uHeat;
uniform float uDrops;
uniform vec2 uFlow;
uniform float uTime;
uniform float uAspect;

vec2 haze(vec2 uv, vec3 src) {
  vec2 d = (uv - src.xy) * vec2(uAspect, 1.0);
  float m = exp(-dot(d, d) / max(src.z * src.z, 1e-7)) * uHeat;
  vec2 n = texture2D(uNoise, uv * 3.5 / max(src.z * 12.0, 0.4) + vec2(0.0, uTime * 1.7)).rb - 0.5;
  return n * m * src.z * 0.055;
}

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Water on the canopy: beads that sit still, and streaks that the airflow drags back from the nose.
vec3 canopyWater(vec2 uv) {
  vec2 p = (uv - uFlow) * vec2(uAspect, 1.0);
  float r = length(p);
  vec2 rad = p / max(r, 1e-4);
  vec2 bend = vec2(0.0);
  float body = 0.0;
  float ang = atan(p.y, p.x) * 0.159155;
  for (int i = 0; i < 3; i++) {
    float cols = 70.0 + 46.0 * float(i);
    float c = floor(ang * cols);
    float rnd = h21(vec2(c, 7.0 + float(i)));
    float run = log(r + 0.04) * (3.0 + 2.0 * rnd) - uTime * (0.5 + 1.3 * rnd) + rnd * 19.0;
    float cell = floor(run);
    float keep = step(h21(vec2(cell, c + 31.0 * float(i))), uDrops * 0.55);
    vec2 f = vec2(fract(ang * cols) - 0.5, fract(run));
    f.x += (h21(vec2(c, cell)) - 0.5) * 0.4 + sin(f.y * 7.0 + rnd * 6.0) * 0.03;
    float w = 0.13 + 0.10 * h21(vec2(cell, c));
    float shape = smoothstep(w, w * 0.2, abs(f.x)) * smoothstep(0.05, 0.75, f.y) * smoothstep(1.0, 0.93, f.y) * keep;
    shape *= smoothstep(0.03, 0.2, r);
    bend += vec2(-rad.y, rad.x) * f.x / w * shape + rad * (f.y - 0.6) * shape * 0.5;
    body = max(body, shape);
  }
  vec2 g = uv * vec2(uAspect, 1.0) * 58.0;
  vec2 id = floor(g);
  float life = h21(id) * 5.0 + uTime * 0.35;
  vec2 c = vec2(h21(id + floor(life)), h21(id * 1.7 + floor(life))) * 0.6 + 0.2;
  vec2 f = fract(g) - c;
  float size = (0.06 + 0.17 * h21(id + 3.1 + floor(life))) * smoothstep(0.0, 0.1, fract(life)) * smoothstep(1.0, 0.8, fract(life));
  float bead = smoothstep(size, size * 0.35, length(f)) * step(h21(id + 9.0 + floor(life)), uDrops * 0.6);
  bend += f / max(size, 0.01) * bead;
  return vec3(bend * vec2(1.0 / uAspect, 1.0), max(body, bead));
}

void main() {
  vec2 uv = vUv + haze(vUv, uHeatA) + haze(vUv, uHeatB);
  vec3 drop = vec3(0.0);
  if (uDrops > 0.01 && texture2D(uDepth, vUv).r > 0.021) {
    drop = canopyWater(vUv);
    vec2 to = clamp(uv - drop.xy * 0.035, 0.001, 0.999);
    // A drop must not pull cockpit pixels into the outside view.
    if (texture2D(uDepth, to).r > 0.021) uv = to;
  }
  vec3 c = texture2D(uScene, uv).rgb;
  float z = texture2D(uDepth, uv).r;
  float near = z < 1.0 && -viewPos(uv, z).z < 80.0 ? 1.0 : 0.0;
  if (near < 0.5) {
    vec4 cl = vec4(0.0);
    float w = 0.0;
    for (int i = 0; i < 5; i++) {
      vec2 o = i == 0 ? vec2(0.0) : vec2(i < 3 ? 0.9 : -0.9, i % 2 == 0 ? 0.9 : -0.9);
      vec2 q = uv + o * uCloudTexel;
      float qz = texture2D(uDepth, q).r;
      float k = qz < 1.0 && -viewPos(q, qz).z < 80.0 ? 0.0005 : 1.0;
      cl += texture2D(uClouds, q) * k;
      w += k;
    }
    cl /= w;
    c = c * cl.a + cl.rgb;
  }
  c *= 1.0 + drop.z * (0.12 - 0.55 * drop.y);
  // One NaN pixel would spread to black blocks through bloom.
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  gl_FragColor = vec4(clamp(c, 0.0, 120.0), 1.0);
}
`;

// Temporal upscaling: each frame is drawn small with a sub-pixel shift, and the shifts add up to a full-size image.
const RESOLVE_FS = /* glsl */ `
${DEPTH_FN}
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uHistory;
uniform mat4 uPrevVP;
uniform mat4 uJetMove;
uniform vec2 uJitter;
uniform float uValid;

vec3 pack(vec3 c) {
  c = max(c, 0.0);
  c /= 1.0 + max(c.r, max(c.g, c.b));
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}
vec3 unpack(vec3 c) {
  c = max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.0);
  return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004);
}

// Catmull-Rom in five bilinear taps: keeps the history sharp while it is resampled.
vec3 history(vec2 uv) {
  vec2 size = vec2(textureSize(uHistory, 0));
  vec2 p = uv * size;
  vec2 c = floor(p - 0.5) + 0.5;
  vec2 f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 mid = (c + w2 / w12) / size;
  vec2 lo = (c - 1.0) / size;
  vec2 hi = (c + 2.0) / size;
  vec4 s = vec4(texture2D(uHistory, mid).rgb, 1.0) * w12.x * w12.y;
  s += vec4(texture2D(uHistory, vec2(mid.x, lo.y)).rgb, 1.0) * w12.x * w0.y;
  s += vec4(texture2D(uHistory, vec2(lo.x, mid.y)).rgb, 1.0) * w0.x * w12.y;
  s += vec4(texture2D(uHistory, vec2(hi.x, mid.y)).rgb, 1.0) * w3.x * w12.y;
  s += vec4(texture2D(uHistory, vec2(mid.x, hi.y)).rgb, 1.0) * w12.x * w3.y;
  return max(s.rgb / s.a, 0.0);
}

void main() {
  ivec2 top = textureSize(uTex, 0) - 1;
  vec2 size = vec2(top + 1);
  vec2 pos = vUv * size + uJitter;
  ivec2 base = ivec2(floor(pos));
  vec3 sum = vec3(0.0);
  vec3 mean = vec3(0.0);
  vec3 square = vec3(0.0);
  float weight = 0.0;
  float sure = 0.0;
  float front = 2.0;
  ivec2 at = base;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      ivec2 q = clamp(base + ivec2(i, j), ivec2(0), top);
      vec3 c = pack(texelFetch(uTex, q, 0).rgb);
      vec2 d = vec2(base + ivec2(i, j)) + 0.5 - pos;
      float w = exp(-2.4 * dot(d, d));
      sum += c * w;
      weight += w;
      sure = max(sure, w);
      mean += c;
      square += c * c;
      float z = texelFetch(uDepth, q, 0).r;
      if (z < front) { front = z; at = q; }
    }
  }
  vec3 now = sum / weight;
  mean /= 9.0;
  vec3 spread = sqrt(max(square / 9.0 - mean * mean, 0.0));

  vec2 uv = (vec2(at) + 0.5) / size;
  vec3 vp = viewPos(uv, front);
  vec4 wp = uCamWorld * vec4(vp, 1.0);
  // The own jet moves with the camera, the rest of the world stands still.
  if (-vp.z < 80.0) wp = uJetMove * wp;
  vec4 pc = uPrevVP * wp;
  vec2 move = uv - uJitter / size - (pc.xy / pc.w * 0.5 + 0.5);
  vec2 from = vUv - move;
  if (uValid < 0.5 || pc.w <= 0.0 || any(lessThan(from, vec2(0.0))) || any(greaterThan(from, vec2(1.0)))) {
    gl_FragColor = vec4(unpack(now), 1.0);
    return;
  }
  vec3 old = pack(history(from));
  vec3 off = (old - mean) / max(spread * 1.3, vec3(0.0015));
  float far = max(abs(off.x), max(abs(off.y), abs(off.z)));
  if (far > 1.0) old = mean + (old - mean) / far;
  float speed = length(move * size);
  float k = mix(0.055, 0.12, smoothstep(0.5, 12.0, speed)) * mix(0.35, 1.0, sure);
  gl_FragColor = vec4(unpack(mix(old, now, k)), 1.0);
}
`;

const DOWN_FS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uFirst;
vec3 s(vec2 o) {
  vec3 c = texture2D(uTex, vUv + o * uTexel).rgb;
  if (uFirst > 0.5) c /= 1.0 + max(c.r, max(c.g, c.b)) * 0.06;
  return c;
}
void main() {
  vec3 c = s(vec2(0.0)) * 0.25;
  c += (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125;
  c += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625;
  if (uFirst > 0.5) c *= smoothstep(0.9, 2.6, max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(c, 1.0);
}
`;

const UP_FS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uBase;
uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++)
      c += texture2D(uTex, vUv + vec2(float(i), float(j)) * uTexel).rgb * (2.0 - abs(float(i))) * (2.0 - abs(float(j)));
  gl_FragColor = vec4(texture2D(uBase, vUv).rgb + c / 16.0 * 0.9, 1.0);
}
`;

const SHAFT_FS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uDepth;
uniform sampler2D uClouds;
uniform vec3 uSunUv;
void main() {
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float s = 0.0;
  for (int i = 0; i < 20; i++) {
    vec2 q = clamp(mix(vUv, uSunUv.xy, (float(i) + n) / 20.0), 0.001, 0.999);
    s += step(1.0, texture2D(uDepth, q).r) * texture2D(uClouds, q).a;
  }
  gl_FragColor = vec4(s / 20.0);
}
`;

const EXPOSE_FS = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uLast;
uniform float uRate;
void main() {
  float s = 0.0;
  float w = 0.0;
  for (int j = 0; j < 12; j++) {
    for (int i = 0; i < 16; i++) {
      vec2 q = (vec2(float(i), float(j)) + 0.5) / vec2(16.0, 12.0);
      float l = dot(texture2D(uTex, q).rgb, vec3(0.2126, 0.7152, 0.0722));
      // The dark cockpit must not drag the exposure up.
      float k = l < 0.012 ? 0.08 : 1.0;
      s += log(clamp(l, 0.012, 6.0)) * k;
      w += k;
    }
  }
  float now = exp(s / w);
  float last = texture2D(uLast, vec2(0.5)).r;
  gl_FragColor = vec4(last > 0.0 ? mix(last, now, uRate) : now);
}
`;

const FINAL_FS = /* glsl */ `
${DEPTH_FN}
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uBloom;
uniform sampler2D uClouds;
uniform sampler2D uShafts;
uniform mat4 uPrevVP;
uniform vec3 uSunUv;
uniform float uBlur;
uniform vec3 uSunTint;
uniform float uTime;
uniform float uAspect;
uniform sampler2D uMeter;

vec3 aces(vec3 v) {
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  v = a / b;
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0);
}

vec3 blurred(vec2 uv, float n) {
  float z = texture2D(uDepth, uv).r;
  vec3 vp = viewPos(uv, z);
  vec3 c = texture2D(uTex, uv).rgb;
  if (-vp.z < 80.0) return c;
  vec4 pc = uPrevVP * (uCamWorld * vec4(vp, 1.0));
  vec2 vel = (uv - (pc.xy / pc.w * 0.5 + 0.5)) * uBlur;
  float l = length(vel);
  vel *= min(1.0, 0.03 / max(l, 1e-6));
  if (l < 0.0004) return c;
  float w = 1.0;
  for (int i = 0; i < 6; i++) {
    vec2 q = uv + vel * ((float(i) + n) / 6.0 - 0.5);
    float qz = texture2D(uDepth, q).r;
    if (qz < 1.0 && -viewPos(q, qz).z < 80.0) continue;
    c += texture2D(uTex, q).rgb;
    w += 1.0;
  }
  return c / w;
}

// Limited to the local range, so bright edges get no halos.
vec3 sharpen(vec3 c) {
  vec2 px = 1.0 / vec2(textureSize(uTex, 0));
  vec3 m = texture2D(uTex, vUv).rgb;
  vec3 a = texture2D(uTex, vUv + vec2(px.x, 0.0)).rgb;
  vec3 b = texture2D(uTex, vUv - vec2(px.x, 0.0)).rgb;
  vec3 d = texture2D(uTex, vUv + vec2(0.0, px.y)).rgb;
  vec3 e = texture2D(uTex, vUv - vec2(0.0, px.y)).rgb;
  vec3 lo = min(m, min(min(a, b), min(d, e)));
  vec3 hi = max(m, max(max(a, b), max(d, e)));
  vec3 detail = clamp(m + (m - (a + b + d + e) * 0.25) * 0.9, lo, hi) - m;
  return max(c + detail, 0.0);
}

float disc(vec2 p, float r, float s) { return smoothstep(r, r * s, length(p)); }

void main() {
  float n = ign(gl_FragCoord.xy + fract(uTime) * 61.0);
  vec2 fromC = vUv - 0.5;
  vec3 c = sharpen(blurred(vUv, n));
  vec2 ca = fromC * dot(fromC, fromC) * 0.006;
  c.r = mix(c.r, texture2D(uTex, vUv + ca).r, 0.6);
  c.b = mix(c.b, texture2D(uTex, vUv - ca).b, 0.6);
  c += texture2D(uBloom, vUv).rgb * 0.085;

  if (uSunUv.z > 0.0) {
    vec2 sd = uSunUv.xy - vUv;
    float shaft = texture2D(uShafts, vUv).r;
    float r = length(sd * vec2(uAspect, 1.0));
    c += uSunTint * shaft * exp(-r * 2.4) * 0.10 * uSunUv.z;

    // The shaft value at the sun itself says how much of the sun is visible.
    float vis = texture2D(uShafts, clamp(uSunUv.xy, 0.002, 0.998)).r;
    vec2 axis = 0.5 - uSunUv.xy;
    vec2 asp = vec2(uAspect, 1.0);
    vec3 fl = vec3(0.0);
    fl += vec3(0.25, 0.45, 0.30) * disc((vUv - uSunUv.xy - axis * 1.35) * asp, 0.045, 0.75) * 0.05;
    fl += vec3(0.50, 0.30, 0.15) * disc((vUv - uSunUv.xy - axis * 1.7) * asp, 0.10, 0.80) * 0.03;
    fl += vec3(0.20, 0.30, 0.60) * disc((vUv - uSunUv.xy - axis * 2.4) * asp, 0.16, 0.90) * 0.025;
    fl += vec3(0.60, 0.42, 0.25) * exp(-abs(sd.y) * 260.0) * exp(-abs(sd.x) * 3.2) * 0.35;
    c += fl * vis * uSunUv.z;
  }

  float meter = clamp(texture2D(uMeter, vec2(0.5)).r, 0.03, 3.0);
  c *= 0.42 * pow(meter, -0.66) * (1.0 - dot(fromC, fromC) * 0.6);
  c = aces(c);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.07);
  c = mix(c * vec3(0.985, 1.0, 1.02), c * vec3(1.012, 1.0, 0.988), smoothstep(0.1, 0.75, l));
  c += (n - 0.5) * 0.018;
  gl_FragColor = vec4(c, 1.0);
}
`;

const MIPS = 6;

function halton(index, base) {
  let f = 1;
  let r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
}

function pass(fragmentShader, uniforms) {
  return new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VS,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    }),
  );
}

const hdrTarget = (opts) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...opts });
const u = (value) => ({ value });

export class Pipeline {
  constructor(renderer, shared) {
    this.renderer = renderer;
    this.shared = shared;
    this.scene = hdrTarget({ depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.clouds = [hdrTarget(), hdrTarget()];
    this.comp = hdrTarget();
    this.resolved = [hdrTarget(), hdrTarget()];
    this.jitter = new THREE.Vector2();
    this.projection = new THREE.Matrix4();
    this.jetLast = new THREE.Matrix4();
    this.down = Array.from({ length: MIPS }, () => hdrTarget());
    this.up = Array.from({ length: MIPS - 1 }, () => hdrTarget());
    this.shafts = hdrTarget();
    this.frame = 0;
    this.motionBlur = true;
    this.viewProj = new THREE.Matrix4();
    this.tmp = new THREE.Vector3();
    this.ahead = new THREE.Vector3();
    this.flow = new THREE.Vector3();

    this.view = {
      uDepth: u(this.scene.depthTexture),
      uInvProj: u(new THREE.Matrix4()),
      uCamWorld: u(new THREE.Matrix4()),
      uCam: shared.uCam,
      uPrevVP: u(new THREE.Matrix4()),
      uTime: shared.uTime,
      uAspect: u(1),
    };
    this.cloudPass = pass(CLOUD_FS, {
      ...shared,
      ...this.view,
      uHistory: u(null),
      uFrame: u(0),
      uHistoryValid: u(0),
    });
    this.compPass = pass(COMPOSITE_FS, {
      ...this.view,
      uScene: u(this.scene.texture),
      uClouds: u(null),
      uNoise: shared.uNoise,
      uCloudTexel: u(new THREE.Vector2()),
      uHeatA: u(new THREE.Vector3()),
      uHeatB: u(new THREE.Vector3()),
      uHeat: u(0),
      uDrops: u(0),
      uFlow: u(new THREE.Vector2()),
    });
    this.resolvePass = pass(RESOLVE_FS, {
      ...this.view,
      uTex: u(this.comp.texture),
      uHistory: u(null),
      uJetMove: u(new THREE.Matrix4()),
      uJitter: u(this.jitter),
      uValid: u(0),
    });
    this.downPass = pass(DOWN_FS, { uTex: u(null), uTexel: u(new THREE.Vector2()), uFirst: u(0) });
    this.upPass = pass(UP_FS, { uTex: u(null), uBase: u(null), uTexel: u(new THREE.Vector2()) });
    this.finalPass = pass(FINAL_FS, {
      ...this.view,
      uTex: u(null),
      uBloom: u(this.up[0].texture),
      uClouds: u(null),
      uShafts: u(this.shafts.texture),
      uSunUv: u(new THREE.Vector3()),
      uBlur: u(0.5),
      uMeter: u(null),
      uSunTint: shared.uSunCol,
    });
    this.meters = [0, 1].map(() => hdrTarget({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.meterPass = pass(EXPOSE_FS, { uTex: u(null), uLast: u(null), uRate: u(0.05) });
    this.shaftPass = pass(SHAFT_FS, {
      uDepth: this.view.uDepth,
      uClouds: u(null),
      uSunUv: this.finalPass.material.uniforms.uSunUv,
    });
  }

  /** Size of the 3D render, and of the image it is resolved to. */
  setSize(w, h, fullW, fullH) {
    this.shared.uSharp.value = w / fullW;
    for (const r of this.resolved) r.setSize(fullW, fullH);
    this.shafts.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    const half = [Math.ceil(w / 2), Math.ceil(h / 2)];
    this.scene.setSize(w, h);
    this.comp.setSize(w, h);
    for (const c of this.clouds) c.setSize(...half);
    this.compPass.material.uniforms.uCloudTexel.value.set(1 / half[0], 1 / half[1]);
    this.view.uAspect.value = w / h;
    for (let i = 0; i < MIPS; i++) {
      const s = 2 ** (i + 1);
      const size = [Math.max(1, Math.ceil(w / s)), Math.max(1, Math.ceil(h / s))];
      this.down[i].setSize(...size);
      if (i < MIPS - 1) this.up[i].setSize(...size);
    }
    this.cut();
  }

  /** Drops temporal history after a camera jump. */
  cut() {
    this.historyValid = false;
  }

  run(quad, target) {
    this.renderer.setRenderTarget(target);
    quad.render(this.renderer);
  }

  project(p, camera, out) {
    const d = this.tmp.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
    out.copy(p).project(camera);
    out.set(out.x * 0.5 + 0.5, out.y * 0.5 + 0.5, -d);
    return out;
  }

  /** Shifts the view by less than a pixel, in a pattern that covers the pixel evenly. */
  shift(camera) {
    const i = (this.frame % 16) + 1;
    this.jitter.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
    this.projection.copy(camera.projectionMatrix);
    const { elements } = camera.projectionMatrix;
    elements[8] -= (2 * this.jitter.x) / this.scene.width;
    elements[9] -= (2 * this.jitter.y) / this.scene.height;
    this.view.uInvProj.value.copy(camera.projectionMatrix).invert();
  }

  resolve(jet) {
    const [last, next] = this.resolved;
    const ru = this.resolvePass.material.uniforms;
    ru.uHistory.value = last.texture;
    ru.uValid.value = this.historyValid ? 1 : 0;
    ru.uJetMove.value.copy(this.jetLast).multiply(this.projection.copy(jet).invert());
    this.jetLast.copy(jet);
    this.run(this.resolvePass, next);
    this.resolved.reverse();
    return next;
  }

  render(scene, camera, { heat, nozzles, dt, drops, forward, jet }) {
    const { renderer, view } = this;
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.historyValid) view.uPrevVP.value.copy(this.viewProj);
    view.uCamWorld.value.copy(camera.matrixWorld);
    this.shift(camera);

    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    camera.projectionMatrix.copy(this.projection);

    const [read, write] = this.clouds;
    const cu = this.cloudPass.material.uniforms;
    cu.uHistory.value = read.texture;
    cu.uFrame.value = this.frame++ % 64;
    cu.uHistoryValid.value = this.historyValid ? 1 : 0;
    this.run(this.cloudPass, write);
    this.clouds.reverse();

    const mu = this.compPass.material.uniforms;
    mu.uClouds.value = write.texture;
    mu.uHeat.value = heat;
    mu.uDrops.value = drops;
    const ahead = this.project(this.ahead.copy(forward).multiplyScalar(500).add(camera.position), camera, this.flow);
    if (ahead.z > 0) mu.uFlow.value.set(ahead.x, ahead.y);
    [mu.uHeatA, mu.uHeatB].forEach((uniform, i) => {
      const s = this.project(nozzles[i], camera, uniform.value);
      s.z = s.z > 0.5 ? Math.min(0.75 / s.z, 0.2) : 0;
    });
    this.run(this.compPass, this.comp);

    const image = this.resolve(jet);
    this.bloom(image);

    const [last, meter] = this.meters;
    this.meterPass.material.uniforms.uTex.value = image.texture;
    this.meterPass.material.uniforms.uLast.value = last.texture;
    this.meterPass.material.uniforms.uRate.value = 1 - Math.exp(-dt * 1.8);
    this.run(this.meterPass, meter);
    this.meters.reverse();

    const fu = this.finalPass.material.uniforms;
    fu.uTex.value = image.texture;
    fu.uClouds.value = write.texture;
    fu.uMeter.value = meter.texture;
    fu.uBlur.value = this.motionBlur ? Math.min(1, 1 / 250 / Math.max(dt, 1 / 240)) : 0;
    const sun = this.project(this.tmp.copy(SUN).multiplyScalar(1000).add(camera.position).clone(), camera, fu.uSunUv.value);
    const off = Math.max(Math.abs(sun.x - 0.5), Math.abs(sun.y - 0.5));
    sun.z = sun.z > 0 ? (1 - THREE.MathUtils.smoothstep(off, 0.5, 1.0)) * (1 - this.shared.uOvercast.value) : 0;
    if (sun.z > 0) {
      this.shaftPass.material.uniforms.uClouds.value = write.texture;
      this.run(this.shaftPass, this.shafts);
    }
    this.run(this.finalPass, null);

    view.uPrevVP.value.copy(this.viewProj);
    this.historyValid = true;
  }

  bloom(image) {
    const du = this.downPass.material.uniforms;
    let src = image;
    this.down.forEach((target, i) => {
      du.uTex.value = src.texture;
      du.uTexel.value.set(1 / src.width, 1 / src.height);
      du.uFirst.value = i === 0 ? 1 : 0;
      this.run(this.downPass, target);
      src = target;
    });
    const uu = this.upPass.material.uniforms;
    for (let i = MIPS - 2; i >= 0; i--) {
      uu.uTex.value = src.texture;
      uu.uBase.value = this.down[i].texture;
      uu.uTexel.value.set(1 / src.width, 1 / src.height);
      this.run(this.upPass, this.up[i]);
      src = this.up[i];
    }
  }
}
