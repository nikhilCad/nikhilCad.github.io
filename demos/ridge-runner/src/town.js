import * as THREE from 'three';
import { DUSK } from './config.js';
import { CLOUD_FN, COMMON } from './glsl.js';

const RECORD = 10;
const CHUNK = 1500;
const RANGE = 7500;
const SHADOW_RANGE = 1700;
const OVERHANG = 0.7;

// Unit house: x along the ridge, y is 0 at the ground, 1 at the eaves, 2 at the ridge. aFace: 0 long wall, 1 gable, 2 roof.
const HOUSE_FN = /* glsl */ `
attribute vec4 aAt;
attribute vec4 aSize;
attribute vec4 aFace;
uniform vec3 uCam;
float pitchOf(float kind) { return kind < 0.5 ? 0.55 : kind < 1.5 ? 0.5 : kind < 2.5 ? 0.32 : 0.07; }
vec2 turn(vec2 p) { float c = cos(aAt.w); float s = sin(aAt.w); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
`;

const VS = /* glsl */ `
${COMMON}
${HOUSE_FN}
uniform sampler2D uGround;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vTint;
void main() {
  float pitch = pitchOf(aSize.w);
  float roof = step(1.5, aFace.w);
  vec2 half_ = aSize.xy + roof * ${OVERHANG.toFixed(2)};
  vec2 flat_ = position.xz * half_;
  float eave = aSize.z - roof * ${OVERHANG.toFixed(2)} * pitch;
  float y = position.y < 0.5 ? -4.0 : position.y < 1.5 ? eave : aSize.z + aSize.y * pitch;
  float s = smoothstep(${RANGE.toFixed(1)}, ${(RANGE * 0.85).toFixed(1)}, distance(uCam.xz, aAt.xz));
  vec2 p = aAt.xz + turn(flat_);
  vWp = vec3(p.x, aAt.y + mix(-4.0, y, s), p.y);
  vec3 n = roof > 0.5 ? normalize(vec3(0.0, 1.0, aFace.z * pitch)) : aFace.xyz;
  vec2 f = turn(n.xz);
  vN = vec3(f.x, n.y, f.y);
  vUv = vec2(aFace.w < 0.5 ? flat_.x : flat_.y, y);
  vLook = vec4(aFace.w, aSize.w, fract(aAt.x * 0.137 + aAt.z * 0.071), aSize.z);
  vTint = textureLod(uGround, aAt.xz / TILE, 0.0).rgb;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
uniform sampler2D uSurf;
uniform sampler2D uNoise;
uniform vec3 uCam;
uniform float uSnowfall;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vTint;
float cell(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)) + vLook.z * 41.0) * 43758.5); }
void main() {
  vec3 n = normalize(vN);
  float rnd = vLook.z;
  float kind = vLook.y;
  vec3 alb;
  vec3 glow = vec3(0.0);
  float shine = 0.0;
  if (vLook.x > 1.5) {
    float tone = dot(vTint, vec3(0.2126, 0.7152, 0.0722));
    vec3 tile = mix(vec3(0.16, 0.085, 0.055), vec3(0.10, 0.095, 0.09), step(0.55, rnd));
    alb = mix(tile, vec3(tone) * vec3(1.05, 0.98, 0.92), 0.45);
    alb *= 0.75 + 0.5 * texture(uNoise, vUv * vec2(0.04, 0.3) + rnd).g;
    alb = mix(alb, vec3(0.78, 0.81, 0.86), uSnowfall * smoothstep(0.5, 0.75, n.y));
  } else {
    vec3 plaster = mix(vec3(0.60, 0.56, 0.48), vec3(0.50, 0.42, 0.30), fract(rnd * 7.0));
    vec3 timber = mix(vec3(0.115, 0.060, 0.030), vec3(0.20, 0.115, 0.062), fract(rnd * 13.0));
    timber *= 0.8 + 0.4 * step(0.12, fract(vUv.y * 3.0));
    float wood = kind > 0.5 && kind < 1.5 ? 1.0 : kind < 0.5 ? step(2.9, vUv.y) * step(0.3, rnd) : 0.0;
    alb = mix(plaster, timber, wood);
    if (kind > 2.5) alb = mix(vec3(0.34), plaster, 0.4);
    // Windows, averaged away once they are smaller than a pixel.
    vec2 grid = vec2(2.7, 2.9);
    vec2 w = vUv / grid + vec2(rnd * 3.0, 0.0);
    vec2 f = abs(fract(w) - 0.5);
    float sharp = 1.0 - smoothstep(0.25, 0.9, max(fwidth(w.x), fwidth(w.y)));
    float pane = step(f.x, 0.21) * step(f.y, 0.24) * step(0.3, vUv.y) * step(vUv.y, vLook.w - 0.2);
    pane = mix(0.16, pane, sharp) * (kind > 0.5 && kind < 1.5 ? 0.25 : 1.0);
    alb = mix(alb, vec3(0.03, 0.04, 0.05), pane * 0.9);
    shine = pane;
    glow = vec3(1.0, 0.62, 0.26) * pane * mix(0.45, step(0.5, cell(floor(w))), sharp) * uLights * 1.5;
  }
  alb *= 1.0 - 0.3 * uWet;
  vec4 surf = texture(uSurf, vWp.xz / TILE);
  float shadow = surf.g * cloudShadow(vWp);
  vec3 v = normalize(vWp - uCam);
  float ao = mix(0.55, 1.0, smoothstep(-0.5, 5.0, vUv.y));
  vec3 col = alb * (SUN_COL * 0.3183 * sat(dot(n, SUN)) * shadow + uSkyAmb * ao * (0.62 + 0.38 * n.y) + SUN_COL * 0.03 * surf.g);
  col += shine * atmosphere(vec3(reflect(v, n).x, abs(reflect(v, n).y), reflect(v, n).z)) * 0.12 + glow;
  gl_FragColor = vec4(aerial(col, uCam, vWp), 1.0);
}
`;

const SHADOW_VS = /* glsl */ `
${COMMON}
${HOUSE_FN}
uniform sampler2D uHeight;
varying vec3 vWp;
varying vec2 vP;
void main() {
  float level = length(SUN.xz);
  vec2 away = -SUN.xz / level;
  vec2 side = vec2(away.y, -away.x);
  vec2 axis = turn(vec2(1.0, 0.0));
  float along = abs(dot(axis, away));
  float across = abs(dot(axis, side));
  float wide = aSize.x * across + aSize.y * along;
  float deep = aSize.x * along + aSize.y * across;
  float len = min((aSize.z + aSize.y * pitchOf(aSize.w) * 0.6) * level / SUN.y, 90.0) + deep;
  vec2 p = aAt.xz + away * position.y * len + side * position.x * wide * 1.08;
  vP = vec2(position.x, position.y);
  vWp = vec3(p.x, textureLod(uHeight, p / TILE, 0.0).r + 0.4, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const SHADOW_FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
uniform sampler2D uSurf;
uniform vec3 uCam;
varying vec3 vWp;
varying vec2 vP;
void main() {
  float a = smoothstep(1.0, 0.86, abs(vP.x)) * smoothstep(1.0, 0.85, vP.y);
  float lit = texture(uSurf, vWp.xz / TILE).g * cloudShadow(vWp) * (1.0 - uOvercast);
  a *= lit * smoothstep(${SHADOW_RANGE.toFixed(1)}, ${(SHADOW_RANGE * 0.6).toFixed(1)}, distance(uCam, vWp));
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.34, 0.40, 0.52), a), 1.0);
}
`;

function house() {
  const position = [];
  const face = [];
  const index = [];
  const add = (points, normal, id) => {
    const base = position.length / 3;
    for (const p of points) {
      position.push(...p);
      face.push(...normal, id);
    }
    for (let i = 2; i < points.length; i++) index.push(base, base + i - 1, base + i);
  };
  for (const s of [1, -1]) {
    add([[-s, 0, s], [s, 0, s], [s, 1, s], [-s, 1, s]], [0, 0, s], 0);
    add([[s, 0, s], [s, 0, -s], [s, 1, -s], [s, 2, 0], [s, 1, s]], [s, 0, 0], 1);
    add([[-s, 1, s], [s, 1, s], [s, 2, 0], [-s, 2, 0]], [0, 1, s], 2);
  }
  return { position: new THREE.Float32BufferAttribute(position, 3), aFace: new THREE.Float32BufferAttribute(face, 4), index };
}

/** Real buildings with their real footprints, as instanced chalets, barns and blocks. */
export class Town {
  constructor(shared, world) {
    this.group = new THREE.Group();
    this.shadows = [];
    const uniforms = { ...shared, uLights: { value: DUSK } };
    const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `uniform float uLights;\n${FS}`, uniforms, side: THREE.DoubleSide });
    const shade = new THREE.ShaderMaterial({
      vertexShader: SHADOW_VS,
      fragmentShader: SHADOW_FS,
      uniforms: shared,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
    });
    const solid = house();
    const card = { position: new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0.5, 0, -1, 0.5, 0, 1, 1, 0, -1, 1, 0], 3), index: [0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5] };
    for (const { at, size } of this.read(world).values()) {
      const sphere = this.bounds(at);
      const aAt = new THREE.InstancedBufferAttribute(new Float32Array(at), 4);
      const aSize = new THREE.InstancedBufferAttribute(new Float32Array(size), 4);
      for (const [{ index, ...shape }, look, order] of [[solid, material, 0], [card, shade, 1]]) {
        const g = new THREE.InstancedBufferGeometry();
        for (const [name, a] of Object.entries(shape)) g.setAttribute(name, a);
        g.setIndex(index);
        g.setAttribute('aAt', aAt);
        g.setAttribute('aSize', aSize);
        g.instanceCount = at.length / 4;
        g.boundingSphere = sphere;
        const mesh = new THREE.Mesh(g, look);
        mesh.renderOrder = order;
        mesh.userData.range = order ? SHADOW_RANGE : RANGE;
        this.group.add(mesh);
      }
    }
  }

  read({ features: { buildings }, rawHeight }) {
    const chunks = new Map();
    for (let o = 0; o < buildings.byteLength; o += RECORD) {
      const x = buildings.getUint16(o, true) / 2;
      const z = buildings.getUint16(o + 2, true) / 2;
      const yaw = (buildings.getUint16(o + 4, true) / 65535) * Math.PI;
      const [w, d, h] = [6, 7, 8].map((i) => buildings.getUint8(o + i) / 4);
      const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
      if (!chunks.has(key)) chunks.set(key, { at: [], size: [] });
      const c = chunks.get(key);
      c.at.push(x, rawHeight(x, z), z, yaw);
      c.size.push(w, d, h, buildings.getUint8(o + 9));
    }
    return chunks;
  }

  bounds(at) {
    const b = new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i = 0; i < at.length; i += 4) b.expandByPoint(p.set(at[i], at[i + 1], at[i + 2]));
    return b.expandByScalar(60).getBoundingSphere(new THREE.Sphere());
  }

  update(cam) {
    for (const m of this.group.children) m.visible = m.geometry.boundingSphere.distanceToPoint(cam) < m.userData.range;
  }
}
