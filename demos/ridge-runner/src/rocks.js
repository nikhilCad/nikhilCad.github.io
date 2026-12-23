import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WATER } from './config.js';
import { arrayFrom, hash, loadImages } from './forest.js';
import { CLOUD_FN, COMMON } from './glsl.js';

const STEP = 15;
const CELLS = 28;
const CHUNK = CELLS * STEP;
const RANGE = 2300;
const NEAR = 140;
const CHUNKS_PER_FRAME = 1;
const BOULDERS = [0, 1, 2, 3, 4];
const FACES = [5, 6, 7];

const VS = /* glsl */ `
${COMMON}
attribute vec4 aRock;
attribute vec4 aSpin;
uniform vec3 uCam;
uniform sampler2D uGround;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vTint;
varying float vUp;
vec3 turn(vec3 v) { return v + 2.0 * cross(aSpin.xyz, cross(aSpin.xyz, v) + aSpin.w * v); }
void main() {
  // Rocks shrink away once they would cover only a few pixels.
  float reach = min(aRock.w * 170.0, ${RANGE.toFixed(1)});
  float s = aRock.w * smoothstep(reach, reach * 0.8, distance(uCam, aRock.xyz));
  vWp = aRock.xyz + turn(position) * s;
  vN = turn(normal);
  vUv = uv;
  vUp = position.y;
  vTint = textureLod(uGround, aRock.xz / TILE, 1.0).rgb;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const FS = /* glsl */ `
precision highp sampler2DArray;
${COMMON}
${CLOUD_FN}
uniform sampler2DArray uRockColor;
uniform sampler2DArray uRockNormal;
uniform sampler2D uSurf;
uniform vec3 uCam;
uniform float uSnowfall;
uniform float uLayer;
varying vec3 vWp;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vTint;
varying float vUp;
void main() {
  vec3 t = texture(uRockColor, vec3(vUv, uLayer)).rgb;
  vec3 m = texture(uRockNormal, vec3(vUv, uLayer)).xyz * 2.0 - 1.0;
  vec3 dx = dFdx(vWp);
  vec3 dy = dFdy(vWp);
  vec2 ux = dFdx(vUv);
  vec2 uy = dFdy(vUv);
  vec3 n = normalize(vN);
  vec3 tan = dx * uy.y - dy * ux.y;
  vec3 bit = dy * ux.x - dx * uy.x;
  float k = inversesqrt(max(max(dot(tan, tan), dot(bit, bit)), 1e-12));
  float flip = sign(ux.x * uy.y - ux.y * uy.x);
  n = normalize(tan * k * m.x * flip + bit * k * m.y * flip + n * max(m.z, 0.2));

  float tone = dot(vTint, vec3(0.2126, 0.7152, 0.0722));
  float own = dot(t, vec3(0.2126, 0.7152, 0.0722));
  // The scan gives the structure, the aerial photo the colour of the local stone.
  vec3 stone = mix(vTint, vec3(max(tone, 0.10)) * vec3(1.03, 1.0, 0.95), 0.65);
  vec3 alb = stone * clamp(own / 0.16, 0.35, 1.9);
  // Moss and grass settle on the flat tops.
  alb = mix(alb, vTint * 0.8, smoothstep(0.75, 0.97, n.y) * 0.5);
  alb = mix(alb, vec3(0.78, 0.81, 0.86), uSnowfall * smoothstep(0.35, 0.75, n.y));
  alb *= 1.0 - 0.4 * uWet;
  vec4 surf = texture(uSurf, vWp.xz / TILE);
  float shadow = surf.g * cloudShadow(vWp);
  float ao = mix(0.35, 1.0, smoothstep(-0.02, 0.30, vUp)) * (0.55 + 0.45 * surf.b);
  vec3 v = normalize(vWp - uCam);
  vec3 h = normalize(SUN - v);
  float spec = pow(sat(dot(n, h)), mix(18.0, 90.0, uWet)) * mix(0.03, 0.35, uWet);
  vec3 col = alb * (SUN_COL * 0.3183 * sat(dot(n, SUN)) * shadow + uSkyAmb * ao * (0.55 + 0.45 * n.y));
  col += (SUN_COL * spec + alb * SUN_COL * 0.02) * shadow;
  gl_FragColor = vec4(aerial(col, uCam, vWp), 1.0);
}
`;

export async function loadRocks(renderer) {
  const base = import.meta.env.BASE_URL;
  const names = await (await fetch(`${base}rocks/layers.json`)).json();
  const [gltf, color, normal] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}rocks/rocks.glb`),
    loadImages(names.map((n) => `rocks/${n}.webp`)),
    loadImages(names.map((n) => `rocks/${n}_n.webp`)),
  ]);
  const shapes = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const [, index, level] = /^rock(\d+)_(near|far)$/.exec(o.name);
    shapes[index] ??= { layer: o.userData.layer };
    shapes[index][level] = o.geometry;
  });
  return {
    shapes,
    uRockColor: { value: arrayFrom(renderer, color, THREE.SRGBColorSpace) },
    uRockNormal: { value: arrayFrom(renderer, normal, THREE.NoColorSpace) },
  };
}

const up = new THREE.Vector3(0, 1, 0);
const slope = new THREE.Vector3();
const lean = new THREE.Quaternion();
const yaw = new THREE.Quaternion();

/** Boulders on screes and meadows, and outcrops that break up the steep faces. */
export class Rocks {
  constructor(shared, world, { shapes, ...textures }) {
    this.world = world;
    this.shapes = shapes;
    this.group = new THREE.Group();
    this.chunks = new Map();
    this.materials = shapes.map(
      ({ layer }) =>
        new THREE.ShaderMaterial({
          vertexShader: VS,
          fragmentShader: FS,
          uniforms: { ...shared, ...textures, uLayer: { value: layer } },
        }),
    );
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
    for (const [, x, z] of missing.slice(0, budget)) this.chunks.set(`${x},${z}`, { x, z, parts: this.build(x, z) });
    for (const [key, { x, z, parts }] of this.chunks) {
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > r + 1) {
        for (const p of parts) {
          this.group.remove(p.mesh);
          p.mesh.geometry.dispose();
        }
        this.chunks.delete(key);
        continue;
      }
      for (const p of parts) this.setDetail(p, p.mesh.geometry.boundingSphere.distanceToPoint(cam) < NEAR);
    }
  }

  setDetail(part, near) {
    if (part.near === near) return;
    part.near = near;
    const source = this.shapes[part.shape][near ? 'near' : 'far'];
    const { geometry } = part.mesh;
    for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, source.getAttribute(name));
    geometry.setIndex(source.index);
  }

  place(gx, gz, boulders, faces) {
    const { rawHeight, forestAt, snowAt, townAt } = this.world;
    const a = hash(gx, gz, 11);
    const b = hash(gx, gz, 12);
    const x = (gx + a) * STEP;
    const z = (gz + b) * STEP;
    const y = rawHeight(x, z);
    if (y < WATER + 0.5) return;
    if (townAt(x, z) > 0.12) return;
    const e = 9;
    slope.set(rawHeight(x - e, z) - rawHeight(x + e, z), 2 * e, rawHeight(x, z - e) - rawHeight(x, z + e)).normalize();
    const steep = 1 - slope.y;
    const chance = hash(gx, gz, 13);
    const size = hash(gx, gz, 14);
    const face = THREE.MathUtils.smoothstep(steep, 0.24, 0.42);
    if (chance < face * 0.42) {
      // The scans face +z after export, so turn that side down the slope.
      yaw.setFromAxisAngle(up, Math.atan2(slope.x, slope.z) + (a - 0.5) * 0.9);
      const s = 13 + 30 * size * size;
      faces.at.push(x - slope.x * s * 0.2, y - s * 0.42, z - slope.z * s * 0.2, s);
      faces.spin.push(yaw.x, yaw.y, yaw.z, yaw.w);
      return;
    }
    // Boulders gather in fields below steep ground and thin out elsewhere.
    const field = THREE.MathUtils.smoothstep(hash(Math.floor(gx / 5), Math.floor(gz / 5), 15), 0.55, 0.95);
    const density = (0.05 + 0.5 * field * THREE.MathUtils.smoothstep(steep, 0.03, 0.16)) * (1 - 0.8 * snowAt(x, z)) * (1 - 0.7 * forestAt(x, z));
    if (chance > density) return;
    lean.setFromUnitVectors(up, slope).slerp(yaw.identity(), 0.4).multiply(yaw.setFromAxisAngle(up, a * 6.28));
    const s = 1.8 + 3.2 * b + 7 * size ** 6;
    boulders.at.push(x, y - s * 0.12, z, s);
    boulders.spin.push(lean.x, lean.y, lean.z, lean.w);
  }

  build(cx, cz) {
    const boulders = { at: [], spin: [] };
    const faces = { at: [], spin: [] };
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) this.place(cx * CELLS + i, cz * CELLS + j, boulders, faces);
    }
    const r = hash(cx, cz, 16);
    return [
      this.part(boulders, BOULDERS[Math.floor(r * BOULDERS.length)]),
      this.part(faces, FACES[Math.floor(hash(cx, cz, 17) * FACES.length)]),
    ].filter(Boolean);
  }

  part({ at, spin }, shape) {
    if (!at.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('aRock', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute('aSpin', new THREE.InstancedBufferAttribute(new Float32Array(spin), 4));
    g.instanceCount = at.length / 4;
    const box = new THREE.Box3();
    for (let i = 0; i < at.length; i += 4) box.expandByPoint(slope.set(at[i], at[i + 1], at[i + 2]));
    g.boundingSphere = box.expandByScalar(24).getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, this.materials[shape]);
    const part = { mesh, shape };
    this.setDetail(part, false);
    this.group.add(mesh);
    return part;
  }
}
