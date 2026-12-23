import * as THREE from 'three';
import { CLOUD_FN, COMMON } from './glsl.js';
import { assemble, box, propMaterial } from './props.js';

const CABIN_RANGE = 6000;
const STYLE = {
  cable_car: { mast: 26, sag: 0.035, gap: 0, speed: 9, cabin: [1.6, 2.5, 3.2] },
  gondola: { mast: 14, sag: 0.02, gap: 130, speed: 5.5, cabin: [1.1, 1.8, 1.4] },
  chair_lift: { mast: 10, sag: 0.02, gap: 60, speed: 2.6, cabin: [1.3, 0.5, 0.5] },
};
const ROPE_STEPS = 10;
const TALL_FALL = 60;

const ROPE_VS = /* glsl */ `
attribute vec3 aAlong;
attribute float aSide;
uniform vec3 uCam;
uniform float uPixel;
varying vec3 vWp;
varying float vA;
void main() {
  float d = distance(position, uCam);
  float width = max(0.05, d * uPixel);
  vA = 0.05 / width;
  vWp = position + normalize(cross(aAlong, position - uCam) + 1e-5) * aSide * width;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
}
`;

const ROPE_FS = /* glsl */ `
${COMMON}
uniform vec3 uCam;
varying vec3 vWp;
varying float vA;
void main() {
  gl_FragColor = vec4(aerial(vec3(0.03) + uSkyAmb * 0.05, uCam, vWp), min(1.0, vA * 2.5));
}
`;

const FALL_VS = /* glsl */ `
attribute vec3 aFlow;
varying vec3 vWp;
varying vec3 vFlow;
void main() {
  vWp = position;
  vFlow = aFlow;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

// Falling water accelerates and tears into curtains, then ends in a cloud of spray.
const FALL_FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
uniform sampler2D uNoise;
uniform sampler2D uSurf;
uniform vec3 uCam;
varying vec3 vWp;
varying vec3 vFlow;
void main() {
  float t = vFlow.y;
  float drop = vFlow.z;
  float x = vFlow.x;
  float run = sqrt(drop + 4.0) * 3.2 - uTime * 2.4;
  float n = texture(uNoise, vec2(x * 0.11 + 0.3, run * 0.045)).r;
  float m = texture(uNoise, vec2(x * 0.31, run * 0.13)).g;
  float edge = smoothstep(1.0, 0.35, abs(x) + (n - 0.5) * 0.7);
  float body = mix(1.0, smoothstep(0.25, 0.75, n * 0.7 + m * 0.4), smoothstep(0.0, 0.35, t));
  float a = edge * body * mix(0.95, 0.45, t) * smoothstep(1.0, 0.86, t) * smoothstep(0.0, 0.01, t);
  float shadow = texture(uSurf, vWp.xz / TILE).g * cloudShadow(vWp);
  vec3 col = vec3(0.78, 0.83, 0.88) * (SUN_COL * 0.22 * shadow + uSkyAmb);
  gl_FragColor = vec4(aerial(col, uCam, vWp), a);
}
`;

const up = new THREE.Vector3(0, 1, 0);

/** A cable as evenly spaced points: it hangs between the masts, which stand at the mapped points. */
class Line {
  constructor({ kind, line }, world) {
    this.style = STYLE[kind] ?? STYLE.gondola;
    this.points = [];
    this.masts = [];
    const { mast, sag } = this.style;
    const tops = line.map(([x, z], i) => {
      const end = i === 0 || i === line.length - 1;
      return new THREE.Vector3(x, world.rawHeight(x, z) + (end ? 7 : mast), z);
    });
    for (let i = 0; i < tops.length; i++) {
      this.masts.push({ top: tops[i], height: i && i < tops.length - 1 ? mast : 7 });
      if (i === tops.length - 1) break;
      const span = tops[i].distanceTo(tops[i + 1]);
      for (let k = 0; k < ROPE_STEPS; k++) {
        const t = k / ROPE_STEPS;
        const p = tops[i].clone().lerp(tops[i + 1], t);
        const hang = 4 * t * (1 - t) * span * sag;
        // A straight line between two mapped masts can cut a ridge that the real mast heights clear.
        p.y = Math.max(p.y - hang, world.rawHeight(p.x, p.z) + 6);
        this.points.push(p);
      }
    }
    this.points.push(tops.at(-1));
    this.lengths = [0];
    for (let i = 1; i < this.points.length; i++) this.lengths.push(this.lengths[i - 1] + this.points[i].distanceTo(this.points[i - 1]));
    this.length = this.lengths.at(-1);
    this.sphere = new THREE.Box3().setFromPoints(this.points).getBoundingSphere(new THREE.Sphere());
    this.across = tops.at(-1).clone().sub(tops[0]).setY(0).normalize().cross(up).multiplyScalar(2.2);
    this.count = this.style.gap ? Math.floor(this.length / this.style.gap) * 2 : 2;
  }

  /** Position of cabin `i` at a time, and which way it travels. */
  cabin(i, time, out) {
    const { length, count } = this;
    const loop = (((i / count) * 2 * length + time * this.style.speed) % (2 * length) + 2 * length) % (2 * length);
    const back = loop > length;
    const s = back ? 2 * length - loop : loop;
    let k = 1;
    while (k < this.lengths.length - 1 && this.lengths[k] < s) k++;
    const from = this.lengths[k - 1];
    out.lerpVectors(this.points[k - 1], this.points[k], (s - from) / Math.max(this.lengths[k] - from, 1e-3));
    return out.addScaledVector(this.across, back ? -1 : 1);
  }
}

function ropes(lines, shared) {
  const position = [];
  const along = [];
  const side = [];
  const index = [];
  const d = new THREE.Vector3();
  for (const { points, across } of lines) {
    for (const s of [1, -1]) {
      points.forEach((p, i) => {
        d.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
        const base = position.length / 3;
        for (const e of [1, -1]) {
          position.push(p.x + across.x * s, p.y, p.z + across.z * s);
          along.push(d.x, d.y, d.z);
          side.push(e);
        }
        if (i) index.push(base - 2, base - 1, base, base - 1, base + 1, base);
      });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: ROPE_VS,
    fragmentShader: ROPE_FS,
    uniforms: { ...shared, uPixel: { value: 0.0005 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Follows the water uphill to the lip and downhill to the foot of the cliff. */
function trace([x, z], { rawHeight }) {
  const walk = (sign) => {
    const path = [];
    let [px, pz] = [x, z];
    for (let i = 0; i < 45; i++) {
      const gx = (rawHeight(px + 8, pz) - rawHeight(px - 8, pz)) / 16;
      const gz = (rawHeight(px, pz + 8) - rawHeight(px, pz - 8)) / 16;
      const slope = Math.hypot(gx, gz);
      if (slope < 0.75 && i > 6) break;
      px += (sign * gx * 8) / Math.max(slope, 1e-3);
      pz += (sign * gz * 8) / Math.max(slope, 1e-3);
      path.push(new THREE.Vector3(px, rawHeight(px, pz), pz));
    }
    return path;
  };
  return [...walk(1).reverse(), new THREE.Vector3(x, rawHeight(x, z), z), ...walk(-1)];
}

function waterfalls(falls, world, shared) {
  const position = [];
  const flow = [];
  const index = [];
  const out = new THREE.Vector3();
  for (const fall of falls) {
    const path = trace(fall.at, world);
    const [lip, foot] = [path[0], path.at(-1)];
    if (lip.y - foot.y < TALL_FALL) continue;
    out.subVectors(foot, lip).setY(0).normalize();
    const side = new THREE.Vector3().crossVectors(out, up);
    path.forEach((p, i) => {
      const t = i / (path.length - 1);
      const drop = lip.y - p.y;
      const width = 2.5 + drop * 0.028;
      const base = position.length / 3;
      for (const s of [-1, 1]) {
        const q = p.clone().addScaledVector(out, 5 + 8 * Math.sin(t * Math.PI)).addScaledVector(side, s * width);
        q.y += 2.5;
        position.push(q.x, q.y, q.z);
        flow.push(s, t, drop);
      }
      if (i) index.push(base - 2, base - 1, base, base - 1, base + 1, base);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: FALL_VS, fragmentShader: FALL_FS, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Cable cars with moving cabins, and the waterfalls of the Lauterbrunnen valley. */
export class Landmarks {
  constructor(shared, world) {
    this.group = new THREE.Group();
    this.time = shared.uTime;
    const { cables, falls } = world.features;
    this.lines = cables.map((c) => new Line(c, world)).filter((l) => l.length > 300);
    const material = propMaterial(shared);
    this.group.add(ropes(this.lines, shared), waterfalls(falls, world, shared), this.masts(material));
    const total = this.lines.reduce((n, l) => n + l.count, 0);
    const cabin = assemble([[box(1, 0.72, 1, 0, 0.36), [0.42, 0.05, 0.03]], [box(1.02, 0.4, 1.02, 0, 0.62), [0.05, 0.07, 0.09]], [box(1.04, 0.08, 1.04, 0, 0.98), [0.5, 0.5, 0.5]], [box(0.06, 1.2, 0.06, 0, 1.5), [0.1, 0.1, 0.1]]]);
    this.cabins = new THREE.InstancedMesh(cabin, material, total);
    this.cabins.frustumCulled = false;
    this.group.add(this.cabins);
    this.dummy = new THREE.Object3D();
  }

  masts(material) {
    const all = this.lines.flatMap((l) => l.masts.map((m) => ({ ...m, across: l.across })));
    const shape = assemble([[box(1, 1, 1, 0, 0.5), [0.22, 0.24, 0.25]], [box(7, 0.03, 0.8, 0, 0.99), [0.22, 0.24, 0.25]]]);
    const mesh = new THREE.InstancedMesh(shape, material, all.length);
    const d = new THREE.Object3D();
    all.forEach(({ top, height, across }, i) => {
      d.position.copy(top).setY(top.y - height - 3);
      d.rotation.y = Math.atan2(-across.z, across.x);
      d.scale.set(0.9, height + 3.4, 0.9);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.frustumCulled = false;
    return mesh;
  }

  update(cam) {
    const { dummy, cabins } = this;
    let n = 0;
    for (const l of this.lines) {
      if (l.sphere.distanceToPoint(cam) > CABIN_RANGE) continue;
      const [w, h, d] = l.style.cabin;
      for (let i = 0; i < l.count; i++) {
        l.cabin(i, this.time.value, dummy.position);
        dummy.position.y -= h * 2.05;
        dummy.rotation.y = Math.atan2(-l.across.z, l.across.x);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        cabins.setMatrixAt(n++, dummy.matrix);
      }
    }
    cabins.count = n;
    cabins.instanceMatrix.needsUpdate = true;
  }
}
