import { SUN, TILE, WATER } from './config.js';

const f = (n) => n.toFixed(6);

export const COMMON = /* glsl */ `
precision highp sampler3D;
const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
uniform sampler2D uSkyLut;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uGloom;
uniform vec2 uCloudBand;
uniform float uCover;
uniform float uOvercast;
uniform float uHaze;
uniform float uWet;
uniform float uPrecip;
uniform float uFlash;
#define SUN_COL uSunCol
#define CLOUD_LO uCloudBand.x
#define CLOUD_HI uCloudBand.y
const float TILE = ${f(TILE)};
const float WATER = ${f(WATER)};

float sat(float x) { return clamp(x, 0.0, 1.0); }

float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}

vec3 atmosphere(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  vec2 a = d.xz / max(length(d.xz), 1e-4);
  float u = acos(clamp(dot(a, normalize(SUN.xz)), -1.0, 1.0)) * 0.31831;
  vec3 c = texture(uSkyLut, vec2(u * 127.0 + 0.5, sqrt(y) * 79.0 + 0.5) / vec2(128.0, 80.0)).rgb;
  vec3 grey = uGloom * (0.72 + 0.45 * y + 0.25 * pow(sat(dot(d, SUN)), 3.0)) + uFlash * vec3(0.5, 0.55, 0.7);
  return mix(c, grey, uOvercast);
}

// Exponential-height fog integrated analytically along the view ray.
vec3 aerial(vec3 col, vec3 ro, vec3 wp) {
  vec3 v = wp - ro;
  float dist = length(v);
  vec3 d = v / max(dist, 1e-3);
  const float FALL = 1.0 / 1500.0;
  float k = d.y * FALL;
  float integ = abs(k) > 1e-7 ? (1.0 - exp(-k * dist)) / k : dist;
  float od = exp(-ro.y * FALL) * integ * 0.00006 * uHaze + dist * 0.000007;
  vec3 T = exp(-od * mix(vec3(0.72, 1.0, 1.5), vec3(1.0), sat(uHaze * 0.25 - 0.2)));
  vec3 fd = normalize(vec3(d.x, max(d.y, 0.0) + 0.025, d.z));
  return col * T + atmosphere(fd) * 0.9 * (1.0 - T);
}
`;

export const CLOUD_FN = /* glsl */ `
uniform sampler3D uCloudTex;
uniform float uTime;

float cloudCoverage(vec2 xz) {
  vec2 p = xz + vec2(uTime * 14.0, uTime * 5.0);
  float a = texture(uCloudTex, vec3(p / 31000.0, 0.21)).r;
  float b = texture(uCloudTex, vec3(p / 9700.0, 0.63)).r;
  float lo = mix(0.60, 0.02, uCover);
  return smoothstep(lo, lo + 0.25, a * 0.68 + b * 0.36);
}

float cloudShadow(vec3 wp) {
  float t = max(0.0, (CLOUD_LO + 350.0 - wp.y) / SUN.y);
  float k = mix(0.78, 0.97, uOvercast) * smoothstep(CLOUD_LO + 900.0, CLOUD_LO + 300.0, wp.y);
  return 1.0 - k * smoothstep(0.1, 0.7, cloudCoverage(wp.xz + SUN.xz * t));
}
`;

export const FULLSCREEN_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
