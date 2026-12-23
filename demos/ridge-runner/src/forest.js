import * as THREE from 'three';
import { WATER } from './config.js';
import { CLOUD_FN, COMMON } from './glsl.js';

const STEP = 7;
const CELLS = 60;
const CHUNK = CELLS * STEP;
const RANGE = 3000;
const SHADOW_RANGE = 900;
const CHUNKS_PER_FRAME = 1;
const GRID = 8;
const FILL = 0.96;

/** Order of the layers in the texture arrays. Sizes come from trees.json. */
const KINDS = ['spruce_a', 'spruce_b', 'spruce_c', 'fir', 'beech', 'maple'];
const DENSE = [0, 1, 2, 0, 1, 3];
const HIGH = [2, 1, 0];
const YOUNG = 2;
const LEAFY = [4, 5];

// A tree is a card that shows the photo taken from the closest of 64 directions.
const IMPOSTOR_FN = /* glsl */ `
attribute vec4 aTree;
attribute vec3 aRand;
uniform vec2 uKinds[${KINDS.length}];
varying vec3 vUvw;
varying vec2 vYaw;
varying float vUp;

vec2 spin(vec2 p, vec2 r) { return vec2(p.x * r.x + p.y * r.y, -p.x * r.y + p.y * r.x); }

vec3 cellDir(vec2 c) {
  vec2 e = (c + 0.5) / ${GRID.toFixed(1)} * 2.0 - 1.0;
  vec2 p = vec2(e.x + e.y, e.x - e.y) * 0.5;
  return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y));
}

vec2 cellOf(vec3 v) {
  v.y = max(v.y, 0.0);
  vec2 p = v.xz / (abs(v.x) + v.y + abs(v.z));
  return clamp(floor((vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5) * ${GRID.toFixed(1)}), 0.0, ${(GRID - 1).toFixed(1)});
}

vec2 halfSize(vec3 v, vec2 kind) {
  return vec2(kind.y, kind.x * 0.5 * length(v.xz) + kind.y * v.y) / ${FILL.toFixed(2)};
}

void setCard(vec2 cell, vec2 q, float kind) {
  vUvw = vec3((cell + q) / ${GRID.toFixed(1)}, kind);
  vYaw = vec2(cos(aRand.x * 6.2832), sin(aRand.x * 6.2832));
  vUp = q.y;
}
`;

const TREE_VS = /* glsl */ `
${COMMON}
${IMPOSTOR_FN}
uniform vec3 uCam;
uniform sampler2D uGround;
varying vec3 vWp;
varying vec3 vTint;
void main() {
  vec2 kind = uKinds[int(aRand.z)];
  float away = distance(uCam.xz, aTree.xz);
  float s = aTree.w / kind.x * smoothstep(${RANGE.toFixed(1)}, ${(RANGE * 0.85).toFixed(1)}, away);
  vec3 c = aTree.xyz + vec3(0.0, kind.x * 0.5 * s, 0.0);
  vec3 v = normalize(uCam - c);
  vec2 yaw = vec2(cos(aRand.x * 6.2832), sin(aRand.x * 6.2832));
  vec3 local = vec3(spin(v.xz, yaw), v.y).xzy;
  // Jitter, so neighbouring trees do not switch photo at the same moment.
  local = normalize(local + (vec3(aRand.y, aRand.x, fract(aRand.y * 7.3)) - 0.5) * 0.12);
  vec2 cell = cellOf(local);
  vec2 size = halfSize(cellDir(cell), kind) * s;
  vec3 right = normalize(vec3(v.z, 0.0, -v.x) + vec3(1e-5, 0.0, 0.0));
  vec3 up = cross(v, right);
  vWp = c + right * position.x * size.x + up * position.y * size.y;
  setCard(cell, position.xy * 0.5 + 0.5, aRand.z);
  vTint = textureLod(uGround, aTree.xz / TILE, 2.0).rgb;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const TREE_FS = /* glsl */ `
precision highp sampler2DArray;
${COMMON}
${CLOUD_FN}
uniform sampler2DArray uTreeColor;
uniform sampler2DArray uTreeNormal;
uniform sampler2D uSurf;
uniform vec3 uCam;
uniform float uSnowfall;
varying vec3 vUvw;
varying vec2 vYaw;
varying float vUp;
varying vec3 vWp;
varying vec3 vTint;
void main() {
  vec4 t = texture(uTreeColor, vUvw);
  vec2 px = fwidth(vUvw.xy) * vec2(1024.0, 2048.0);
  // Small mips lose cover, so far trees would thin out without this.
  float a = t.a * (1.0 + 0.22 * max(0.0, log2(max(px.x, px.y))));
  if (a < 0.38) discard;
  vec4 m = texture(uTreeNormal, vUvw);
  vec3 n = normalize(m.xyz * 2.0 - 1.0);
  n.xz = vec2(n.x * vYaw.x - n.z * vYaw.y, n.x * vYaw.y + n.z * vYaw.x);
  vec3 v = normalize(vWp - uCam);
  vec4 surf = texture(uSurf, vWp.xz / TILE);
  float shadow = surf.g * cloudShadow(vWp);
  float tone = dot(vTint, vec3(0.2126, 0.7152, 0.0722));
  vec3 alb = t.rgb * vec3(0.70, 0.80, 0.86) * mix(vec3(1.0), clamp(vTint / max(tone, 0.02), 0.5, 1.6), 0.45) * clamp(0.62 + tone * 5.0, 0.7, 1.35);
  alb = mix(alb, vec3(0.75, 0.78, 0.82), uSnowfall * smoothstep(0.0, 0.55, n.y) * 0.8) * (1.0 - 0.3 * uWet);
  // Neighbours shade the lower half of a tree inside a stand.
  float deep = mix(1.0, smoothstep(0.02, 0.85, vUp), 0.75 * surf.r + 0.15);
  float ao = m.a * mix(0.35, 1.0, deep);
  float facing = dot(n, SUN);
  float ndl = sat(facing * 0.8 + 0.2) * mix(0.25, 1.0, deep);
  vec3 col = alb * (SUN_COL * 0.3183 * ndl * shadow * mix(ao, 1.0, 0.4) + uSkyAmb * ao * (0.7 + 0.3 * n.y));
  float through = pow(sat(dot(v, SUN)), 4.0) * sat(0.6 - facing * 0.5);
  col += alb * vec3(1.15, 1.2, 0.6) * SUN_COL * shadow * through * 0.13 * deep * (1.0 - 0.7 * surf.r);
  gl_FragColor = vec4(aerial(col, uCam, vWp), 1.0);
}
`;

const SUN_LEVEL = 'length(SUN.xz)';
const SHADOW_VS = /* glsl */ `
${COMMON}
${IMPOSTOR_FN}
uniform vec3 uCam;
uniform sampler2D uHeight;
varying vec3 vWp;
void main() {
  vec2 kind = uKinds[int(aRand.z)];
  float s = aTree.w / kind.x;
  vec2 yaw = vec2(cos(aRand.x * 6.2832), sin(aRand.x * 6.2832));
  vec2 cell = cellOf(vec3(spin(SUN.xz, yaw), SUN.y).xzy);
  vec2 size = halfSize(cellDir(cell), kind) * s;
  vec2 away = -SUN.xz / ${SUN_LEVEL};
  vec2 side = vec2(SUN.z, -SUN.x) / ${SUN_LEVEL};
  // Where the sun plane of the photo meets the ground.
  float t = max((position.y * size.y + ${SUN_LEVEL} * kind.x * 0.5 * s) / SUN.y, 0.0);
  vec2 p = aTree.xz + away * t + side * position.x * size.x;
  float y = textureLod(uHeight, p / TILE, 0.0).r;
  vWp = vec3(p.x, y + 0.5, p.y);
  setCard(cell, position.xy * 0.5 + 0.5, aRand.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const SHADOW_FS = /* glsl */ `
precision highp sampler2DArray;
${COMMON}
${CLOUD_FN}
uniform sampler2DArray uTreeColor;
uniform sampler2D uSurf;
uniform vec3 uCam;
varying vec3 vUvw;
varying vec3 vWp;
void main() {
  float a = smoothstep(0.1, 0.55, texture(uTreeColor, vUvw).a);
  float lit = texture(uSurf, vWp.xz / TILE).g * cloudShadow(vWp) * (1.0 - uOvercast);
  float fade = smoothstep(${SHADOW_RANGE.toFixed(1)}, ${(SHADOW_RANGE * 0.6).toFixed(1)}, distance(uCam, vWp));
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.30, 0.36, 0.48), a * lit * fade), 1.0);
}
`;

function card(rows) {
  const pos = [];
  const idx = [];
  for (let j = 0; j <= rows; j++) pos.push(-1, (j / rows) * 2 - 1, 0, 1, (j / rows) * 2 - 1, 0);
  for (let j = 0; j < rows; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
  return { position: new THREE.Float32BufferAttribute(pos, 3), index: new THREE.Uint16BufferAttribute(idx, 1) };
}
const TREE_CARD = card(1);
const SHADOW_CARD = card(4);

export async function loadImages(paths) {
  return Promise.all(
    paths.map(async (path) => {
      const res = await fetch(`${import.meta.env.BASE_URL}${path}`);
      if (!res.ok) throw new Error(`Could not load ${path}`);
      return createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    }),
  );
}

export function arrayFrom(renderer, bitmaps, colorSpace) {
  const [{ width, height }] = bitmaps;
  const t = new THREE.DataArrayTexture(null, width, height, bitmaps.length);
  t.colorSpace = colorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.source.dataReady = false;
  t.needsUpdate = true;
  renderer.initTexture(t);
  const gl = renderer.getContext();
  const { state, properties } = renderer;
  state.bindTexture(gl.TEXTURE_2D_ARRAY, properties.get(t).__webglTexture);
  state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  bitmaps.forEach((b, i) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
    b.close();
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  return t;
}

export async function loadTrees(renderer) {
  const res = await fetch(`${import.meta.env.BASE_URL}plants/trees.json`);
  if (!res.ok) throw new Error('Could not load the trees');
  const [sizes, color, normal] = await Promise.all([
    res.json(),
    loadImages(KINDS.map((k) => `plants/${k}.webp`)),
    loadImages(KINDS.map((k) => `plants/${k}_n.webp`)),
  ]);
  return {
    uTreeColor: { value: arrayFrom(renderer, color, THREE.SRGBColorSpace) },
    uTreeNormal: { value: arrayFrom(renderer, normal, THREE.NoColorSpace) },
    uKinds: { value: KINDS.map((k) => new THREE.Vector2(sizes[k].height, sizes[k].radius)) },
  };
}

export const hash = (x, z, k) => {
  const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

const pick = (list, r) => list[Math.floor(r * list.length)];

/** Chooses species and height from altitude: leafy trees low, tall spruce in the middle, dwarf trees at the tree line. */
function species(y, cover, a, b) {
  const line = THREE.MathUtils.smoothstep(y, 1150, 1650);
  if (cover < 0.35 && a > 0.55) return y > 900 ? [YOUNG, 2.5 + 4 * b * b] : [pick(LEAFY, (a * 13) % 1), 7 + 7 * b];
  if (a < 0.16) return [YOUNG, 6 + 7 * b];
  if (y < 620 && a > 0.62) return [pick(LEAFY, (a * 13) % 1), 14 + 10 * b];
  if (line > b * 1.3) return [pick(HIGH, (a * 7) % 1), 9 + 8 * a];
  return [pick(DENSE, (a * 11) % 1), (19 + 15 * b) * (1 - 0.4 * line)];
}

/** Trees in chunks around the camera; three culls each chunk by its bounding sphere. */
export class Forest {
  constructor(shared, world, trees) {
    this.world = world;
    this.group = new THREE.Group();
    this.chunks = new Map();
    const uniforms = { ...shared, ...trees };
    this.material = new THREE.ShaderMaterial({ vertexShader: TREE_VS, fragmentShader: TREE_FS, uniforms, side: THREE.DoubleSide });
    this.shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: SHADOW_VS,
      fragmentShader: SHADOW_FS,
      uniforms,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
    });
  }

  update(cam, budget = CHUNKS_PER_FRAME) {
    const cx = Math.floor(cam.x / CHUNK);
    const cz = Math.floor(cam.z / CHUNK);
    const r = Math.ceil(RANGE / CHUNK);
    const missing = [];
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const d = i * i + j * j;
        if (d <= r * r && !this.chunks.has(`${cx + i},${cz + j}`)) missing.push([d, cx + i, cz + j]);
      }
    }
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, x, z] of missing.slice(0, budget)) this.chunks.set(`${x},${z}`, this.build(x, z));
    for (const [key, chunk] of this.chunks) {
      if (chunk.shadow) chunk.shadow.visible = chunk.shadow.geometry.boundingSphere.distanceToPoint(cam) < SHADOW_RANGE;
      if (Math.max(Math.abs(chunk.x - cx), Math.abs(chunk.z - cz)) <= r + 1) continue;
      this.drop(chunk);
      this.chunks.delete(key);
    }
  }

  drop({ mesh, shadow }) {
    if (!mesh) return;
    this.group.remove(mesh, shadow);
    mesh.geometry.dispose();
    shadow.geometry.dispose();
  }

  plant(gx, gz, tree, rand) {
    const { rawHeight, forestAt, townAt } = this.world;
    const a = hash(gx, gz, 0);
    const b = hash(gx, gz, 1);
    const x = (gx + a) * STEP;
    const z = (gz + b) * STEP;
    const cover = forestAt(x, z);
    const y = rawHeight(x, z);
    if (y < WATER + 1.5 || y > 1950) return;
    const town = townAt(x, z);
    if (town > 0.62) return;
    // Loose trees and scrub outside the stands, so that the forest has no hard edge.
    const loose = y < 1800 ? 0.035 : 0;
    if (hash(gx, gz, 2) > cover * 1.2 * (1 - 0.6 * town) + loose + 0.06 * town) return;
    const [kind, height] = species(y, cover, hash(gx, gz, 3), hash(gx, gz, 4));
    tree.push(x, y - 0.5, z, height);
    rand.push(a, b, kind);
  }

  build(cx, cz) {
    const tree = [];
    const rand = [];
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) this.plant(cx * CELLS + i, cz * CELLS + j, tree, rand);
    }
    if (!tree.length) return { x: cx, z: cz };
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 1; i < tree.length; i += 4) {
      lo = Math.min(lo, tree[i]);
      hi = Math.max(hi, tree[i]);
    }
    const centre = new THREE.Vector3((cx + 0.5) * CHUNK, (lo + hi) / 2 + 14, (cz + 0.5) * CHUNK);
    const sphere = new THREE.Sphere(centre, Math.hypot(CHUNK * 0.72, (hi - lo) / 2 + 20));
    const aTree = new THREE.InstancedBufferAttribute(new Float32Array(tree), 4);
    const aRand = new THREE.InstancedBufferAttribute(new Float32Array(rand), 3);
    const part = (shape, material, order) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', shape.position);
      g.setIndex(shape.index);
      g.setAttribute('aTree', aTree);
      g.setAttribute('aRand', aRand);
      g.instanceCount = tree.length / 4;
      g.boundingSphere = sphere;
      const mesh = new THREE.Mesh(g, material);
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    return { x: cx, z: cz, mesh: part(TREE_CARD, this.material, 2), shadow: part(SHADOW_CARD, this.shadowMaterial, 1) };
  }
}
