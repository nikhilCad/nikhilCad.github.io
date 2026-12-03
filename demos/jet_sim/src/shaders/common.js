// Shared sky / fog model so terrain, water and clouds blend into the same atmosphere.
export const ATMOSPHERE = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;

vec3 skyColor(vec3 rd) {
  float y = rd.y;
  vec3 zenith = vec3(0.09, 0.22, 0.52);
  vec3 horizon = vec3(0.56, 0.66, 0.80);
  vec3 ground = vec3(0.34, 0.38, 0.44);
  vec3 col = y > 0.0
    ? mix(horizon, zenith, pow(y, 0.5))
    : mix(horizon, ground, pow(min(-y * 3.0, 1.0), 0.6));
  float sd = max(dot(rd, uSunDir), 0.0);
  col += uSunColor * (0.30 * pow(sd, 6.0) + 0.55 * pow(sd, 48.0));
  return col;
}

vec3 fogColor(vec3 rd) {
  return skyColor(normalize(vec3(rd.x, max(rd.y, 0.02), rd.z)));
}

float heightFog(vec3 ro, vec3 rd, float dist) {
  const float a = 0.000035;
  const float b = 0.00028;
  float k = rd.y * b;
  float base = a * exp(-ro.y * b);
  float od = abs(k) < 1e-7 ? base * dist : base * (1.0 - exp(-dist * k)) / k;
  return 1.0 - exp(-max(od, 0.0));
}
`;

export const NOISE2 = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;
