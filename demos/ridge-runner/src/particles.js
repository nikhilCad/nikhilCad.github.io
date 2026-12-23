import * as THREE from 'three';
import { COMMON } from './glsl.js';

const MAX = 5000;
export const SMOKE = 0;
export const FIRE = 1;
export const SPARK = 2;

const VS = /* glsl */ `
attribute vec4 aPos;
attribute vec4 aVel;
attribute vec4 aLook;
uniform float uTime;
varying vec2 vP;
varying vec4 vLook;
varying float vAge;
varying vec3 vWp;
void main() {
  float life = aVel.w;
  float t = uTime - aPos.w;
  vAge = t / life;
  vLook = aLook;
  vP = position.xy;
  if (t < 0.0 || vAge >= 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float drag = aLook.y > 1.5 ? 0.9 : 2.2;
  vec3 p = aPos.xyz + aVel.xyz * (1.0 - exp(-drag * t)) / drag;
  p.y += aLook.y > 1.5 ? -4.9 * t * t : t * 1.6;
  float size = aLook.x * (aLook.y > 1.5 ? 1.0 - vAge : 0.35 + 1.5 * sqrt(vAge));
  float a = aLook.z * 6.283 + t * (aLook.z - 0.5) * 1.4;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += q;
  vWp = p;
  gl_Position = projectionMatrix * mv;
}
`;

const FS = /* glsl */ `
${COMMON}
uniform sampler2D uNoise;
uniform vec3 uCam;
varying vec2 vP;
varying vec4 vLook;
varying float vAge;
varying vec3 vWp;
void main() {
  float r = length(vP) * 2.0;
  if (vLook.y > 1.5) {
    float s = pow(sat(1.0 - r), 2.0) * (1.0 - vAge);
    gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * 22.0 * s, 0.0);
    return;
  }
  vec2 uv = vP * 0.32 + vLook.zz * vec2(7.3, 3.1);
  float n = texture2D(uNoise, uv + vAge * 0.05).a * 0.65 + texture2D(uNoise, uv * 2.7).r * 0.35;
  float a = smoothstep(1.0, 0.1, r + (0.5 - n) * 1.5) * smoothstep(1.0, 0.7, r);
  float up = vP.y * 0.8 + 0.5;
  vec3 smoke = mix(vec3(0.05), vec3(0.9), vLook.w) * (uSkyAmb * 1.6 + SUN_COL * 0.22 * (1.0 - 0.9 * uOvercast) * up * (0.5 + 0.6 * n));
  smoke = aerial(smoke, uCam, vWp);
  a *= smoothstep(6.0, 45.0, distance(vWp, uCam));
  float alpha = a * pow(1.0 - vAge, 1.4) * mix(0.75, 0.55, vLook.w) * smoothstep(0.0, 0.04, vAge);
  vec3 col = smoke * alpha;
  if (vLook.y > 0.5) {
    float heat = sat(1.15 - vAge * 2.6 + (n - 0.5) * 0.9);
    vec3 fire = mix(vec3(0.9, 0.12, 0.015), vec3(1.0, 0.72, 0.30), heat) * heat * heat * 15.0;
    col = mix(smoke * alpha, fire * a, smoothstep(0.0, 0.35, heat));
    alpha = mix(alpha, a * 0.7, smoothstep(0.0, 0.35, heat));
  }
  gl_FragColor = vec4(col, alpha);
}
`;

/** Ring buffer of billboards. The GPU integrates motion, so the CPU writes only at spawn. */
export class Particles {
  constructor(shared) {
    this.time = shared.uTime;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['aPos', 'aVel', 'aLook'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    this.attrs[0].array.fill(-1e6);
    g.instanceCount = MAX;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.next = 0;
  }

  emit(p, v, { size, life, kind = SMOKE, shade = 0.8 }) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    const [pos, vel, look] = this.attrs;
    pos.setXYZW(i, p.x, p.y, p.z, this.time.value);
    vel.setXYZW(i, v.x, v.y, v.z, life);
    look.setXYZW(i, size, kind, Math.random(), shade);
    for (const a of this.attrs) a.needsUpdate = true;
  }

  burst(p, base, count, spread, look) {
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.randomDirection().multiplyScalar(spread * Math.random()).add(base);
      const k = 0.7 + Math.random() * 0.6;
      this.emit(p, v, { ...look, size: look.size * k, life: look.life * k });
    }
  }

  explode(p, base, scale = 1) {
    // Later particles draw on top, so smoke goes first.
    this.burst(p, base, 26, 22 * scale, { size: 24 * scale, life: 5.5, kind: SMOKE, shade: 0.1 });
    this.burst(p, base, 34, 34 * scale, { size: 15 * scale, life: 2.0, kind: FIRE, shade: 0.12 });
    this.burst(p, base, 46, 120 * scale, { size: 0.75 * scale, life: 2.2, kind: SPARK });
  }
}
