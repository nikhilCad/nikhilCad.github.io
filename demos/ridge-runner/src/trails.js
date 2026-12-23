import * as THREE from 'three';
import { COMMON } from './glsl.js';

const LEN = 150;

const VS = /* glsl */ `
attribute vec4 aData;
varying vec4 vData;
varying vec3 vWp;
void main() {
  vData = aData;
  vWp = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const FS = /* glsl */ `
${COMMON}
uniform vec3 uTint;
uniform vec3 uCam;
uniform sampler2D uNoise;
varying vec4 vData;
varying vec3 vWp;
void main() {
  float side = vData.x;
  float age = vData.z;
  float along = vData.w;
  // The core starts smooth, then twists and breaks into wisps.
  float n = texture2D(uNoise, vec2(along / 34.0, side * 0.10 + age * 0.05)).r;
  float m = texture2D(uNoise, vec2(along / 9.0, side * 0.22 - age * 0.09)).g;
  float torn = smoothstep(0.1, 1.1, age);
  float bend = (texture2D(uNoise, vec2(along / 21.0, 0.37)).r - 0.5) * 1.1 * torn;
  float r = side - bend;
  float core = exp(-r * r * mix(7.0, 4.0, torn));
  float wisp = mix(1.0, smoothstep(0.34, 0.78, n * 0.65 + m * 0.42), torn);
  float a = core * wisp * vData.y * smoothstep(1.0, 0.7, abs(side));
  gl_FragColor = vec4(aerial(uTint, uCam, vWp), a);
}
`;

const toCam = new THREE.Vector3();
const tangent = new THREE.Vector3();
const side = new THREE.Vector3();

/** Wingtip vortex: a thin thread of condensation that widens, tears and evaporates. */
export class Trail {
  constructor(offset, shared) {
    this.offset = offset;
    this.points = [];
    this.travelled = 0;
    this.pos = new THREE.BufferAttribute(new Float32Array(LEN * 6), 3);
    this.data = new THREE.BufferAttribute(new Float32Array(LEN * 8), 4);
    const idx = [];
    for (let i = 0; i < LEN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('aData', this.data);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        uniforms: { ...shared, uTint: shared.uMist },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  update(jet, camera, strength, dt) {
    const head = jet.localToWorld(this.offset.clone());
    if (this.points.length) this.travelled += head.distanceTo(this.points[0].p);
    for (const p of this.points) p.age += dt;
    this.points.unshift({ p: head, s: strength, age: 0, d: this.travelled });
    if (this.points.length > LEN) this.points.length = LEN;
    const n = this.points.length;
    if (n < 2) {
      this.mesh.geometry.setDrawRange(0, 0);
      return;
    }
    for (let i = 0; i < n; i++) {
      const { p, s, age, d } = this.points[i];
      tangent.subVectors(this.points[Math.max(i - 1, 0)].p, this.points[Math.min(i + 1, n - 1)].p);
      toCam.subVectors(camera.position, p);
      const width = 0.05 + 0.55 * Math.sqrt(age) * Math.min(age * 2, 1);
      side.crossVectors(tangent, toCam).normalize().multiplyScalar(width);
      this.pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
      this.pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      const life = 0.5 + 1.6 * s;
      const a = s * Math.min(age * 14, 1) * Math.max(0, 1 - age / life) ** 1.5;
      this.data.setXYZW(i * 2, -1, a, age, d);
      this.data.setXYZW(i * 2 + 1, 1, a, age, d);
    }
    this.pos.needsUpdate = true;
    this.data.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
  }
}
