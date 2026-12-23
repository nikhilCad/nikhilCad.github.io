import * as THREE from 'three';
import { COMMON } from './glsl.js';

const COUNT = 9000;
const BOX = 56;
const RAIN = new THREE.Vector3(3, -9, 1.5);
const SNOW = new THREE.Vector3(3.5, -1.6, 2);

const VS = /* glsl */ `
${COMMON}
attribute vec3 aSeed;
uniform vec3 uCam;
uniform vec3 uOffset;
uniform vec3 uStreak;
uniform float uCold;
uniform float uPixel;
varying vec2 vP;
varying float vA;
varying vec3 vCol;
void main() {
  vec3 rel = mod(aSeed * ${BOX.toFixed(1)} + uOffset, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
  float dist = length(rel);
  vec3 dir = rel / max(dist, 1e-3);
  bool flake = fract(aSeed.x * 91.7) < uCold;
  float size = flake ? 0.011 + 0.012 * fract(aSeed.y * 37.0) : 0.0035;
  float width = max(size, dist * uPixel);
  vec3 streak = uStreak * (0.6 + 0.8 * fract(aSeed.z * 53.0));
  float len = length(streak) + width;
  vec3 along = normalize(streak + vec3(0.0, 1e-4, 0.0));
  vec3 side = normalize(cross(along, dir) + 1e-5);
  vec3 p = uCam + rel + along * (position.y - 0.5) * len + side * position.x * width;
  vP = vec2(position.x * 2.0, position.y * 2.0 - 1.0);
  vA = size / width * smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX * 0.3).toFixed(1)}, dist) * smoothstep(0.8, 2.6, dist);
  vA *= flake ? 0.95 : 0.8;
  vCol = atmosphere(vec3(dir.x, abs(dir.y) * 0.5 + 0.2, dir.z)) * (flake ? 1.5 : 1.35)
    + SUN_COL * (1.0 - uOvercast) * hg(dot(dir, SUN), 0.7) * 0.6;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FS = /* glsl */ `
varying vec2 vP;
varying float vA;
varying vec3 vCol;
void main() {
  float a = (1.0 - vP.x * vP.x) * (1.0 - vP.y * vP.y);
  gl_FragColor = vec4(vCol, a * vA);
}
`;

/** Drops in a box that wraps around the camera, each drawn as the streak it leaves in one exposure. */
export class Precipitation {
  constructor(shared) {
    this.shared = shared;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT * 3 }, Math.random), 3));
    this.uniforms = { ...shared, uOffset: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3() }, uPixel: { value: 0.001 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.drift = new THREE.Vector3();
    this.fall = new THREE.Vector3();
    this.last = new THREE.Vector3();
  }

  update(camera, dt) {
    const { uPrecip, uCold } = this.shared;
    this.mesh.geometry.instanceCount = Math.round(COUNT * uPrecip.value);
    this.mesh.visible = uPrecip.value > 0.01;
    this.fall.lerpVectors(RAIN, SNOW, uCold.value);
    this.drift.addScaledVector(this.fall, dt);
    const { uOffset, uStreak, uPixel } = this.uniforms;
    const p = camera.position;
    const wrap = (a) => ((a % BOX) + BOX) % BOX;
    uOffset.value.set(wrap(this.drift.x - p.x), wrap(this.drift.y - p.y), wrap(this.drift.z - p.z));
    const speed = Math.min(1 / Math.max(dt, 1 / 240), 240);
    const exposure = THREE.MathUtils.lerp(0.011, 0.007, uCold.value);
    // A camera cut looks like a huge speed, so the streak length is capped.
    uStreak.value.subVectors(this.last, p).multiplyScalar(speed).add(this.fall).multiplyScalar(exposure).clampLength(0, 3.2);
    this.last.copy(p);
    uPixel.value = (2.2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
  }
}
