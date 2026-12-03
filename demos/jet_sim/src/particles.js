import * as THREE from 'three';

const VERT = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
uniform float uScale;
varying vec4 vColor;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(aSize * uScale / max(-mv.z, 0.1), 1024.0);
  vColor = aColor;
  vSeed = fract(position.x * 0.137 + position.z * 0.071);
}
`;

const FRAG = /* glsl */ `
varying vec4 vColor;
varying float vSeed;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p) * 2.0;
  float ang = atan(p.y, p.x);
  float wob = 0.85 + 0.15 * sin(ang * 5.0 + vSeed * 40.0);
  float a = 1.0 - smoothstep(0.35 * wob, 1.0 * wob, r);
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}
`;

// CPU particle pool rendered as one Points draw call.
export class Particles {
  constructor(max, additive) {
    this.max = max;
    this.count = 0;
    this.p = new Float32Array(max * 3);
    this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 3);
    this.c1 = new Float32Array(max * 3);
    this.a0 = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);

    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.aColor = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aSize', this.aSize);
    g.setAttribute('aColor', this.aColor);
    g.setDrawRange(0, 0);
    this.uniforms = { uScale: { value: 500 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    this.geometry = g;
  }

  setScale(heightPx, fovDeg) {
    this.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  clear() {
    this.count = 0;
  }

  // o: { life, size:[s0,s1], color:[r,g,b], color1:[r,g,b], alpha, drag, gravity }
  emit(pos, vel, o) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const i3 = i * 3;
    this.p[i3] = pos.x; this.p[i3 + 1] = pos.y; this.p[i3 + 2] = pos.z;
    this.v[i3] = vel.x; this.v[i3 + 1] = vel.y; this.v[i3 + 2] = vel.z;
    this.life[i] = 0;
    this.maxLife[i] = o.life;
    this.s0[i] = o.size[0];
    this.s1[i] = o.size[1];
    const c1 = o.color1 || o.color;
    this.c0[i3] = o.color[0]; this.c0[i3 + 1] = o.color[1]; this.c0[i3 + 2] = o.color[2];
    this.c1[i3] = c1[0]; this.c1[i3 + 1] = c1[1]; this.c1[i3 + 2] = c1[2];
    this.a0[i] = o.alpha ?? 1;
    this.drag[i] = o.drag ?? 0.5;
    this.grav[i] = o.gravity ?? 0;
  }

  update(dt) {
    const P = this.aPos.array, S = this.aSize.array, C = this.aColor.array;
    let i = 0;
    while (i < this.count) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) {
        this.kill(i);
        continue;
      }
      const i3 = i * 3;
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[i3] *= dr;
      this.v[i3 + 1] = this.v[i3 + 1] * dr - this.grav[i] * dt;
      this.v[i3 + 2] *= dr;
      this.p[i3] += this.v[i3] * dt;
      this.p[i3 + 1] += this.v[i3 + 1] * dt;
      this.p[i3 + 2] += this.v[i3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      P[i3] = this.p[i3]; P[i3 + 1] = this.p[i3 + 1]; P[i3 + 2] = this.p[i3 + 2];
      S[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t);
      const i4 = i * 4;
      C[i4] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
      C[i4 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
      C[i4 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
      C[i4 + 3] = this.a0[i] * Math.min(1, t * 12) * (1 - t);
      i++;
    }
    this.geometry.setDrawRange(0, this.count);
    this.aPos.needsUpdate = this.aSize.needsUpdate = this.aColor.needsUpdate = true;
  }

  kill(i) {
    const last = --this.count;
    if (i === last) return;
    const i3 = i * 3, l3 = last * 3;
    for (let k = 0; k < 3; k++) {
      this.p[i3 + k] = this.p[l3 + k];
      this.v[i3 + k] = this.v[l3 + k];
      this.c0[i3 + k] = this.c0[l3 + k];
      this.c1[i3 + k] = this.c1[l3 + k];
    }
    this.life[i] = this.life[last];
    this.maxLife[i] = this.maxLife[last];
    this.s0[i] = this.s0[last];
    this.s1[i] = this.s1[last];
    this.a0[i] = this.a0[last];
    this.drag[i] = this.drag[last];
    this.grav[i] = this.grav[last];
  }
}

const tmpV = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

// Effect presets used by gameplay code.
export class FX {
  constructor(scene) {
    this.fire = new Particles(4000, true);
    this.smoke = new Particles(9000, false);
    scene.add(this.smoke.points, this.fire.points);
  }

  setScale(h, fov) {
    this.fire.setScale(h, fov);
    this.smoke.setScale(h, fov);
  }

  update(dt) {
    this.fire.update(dt);
    this.smoke.update(dt);
  }

  clear() {
    this.fire.clear();
    this.smoke.clear();
  }

  explosion(pos, vel, scale = 1) {
    this.fire.emit(pos, vel, { life: 0.35, size: [40 * scale, 140 * scale], color: [12, 9, 6], color1: [4, 1.5, 0.4], alpha: 1, drag: 3 });
    for (let i = 0; i < 26; i++) {
      tmpV.randomDirection().multiplyScalar(rnd(15, 70) * scale).addScaledVector(vel, 0.3);
      this.fire.emit(pos, tmpV, { life: rnd(0.6, 1.4), size: [rnd(8, 18) * scale, rnd(30, 55) * scale], color: [6, 3, 0.8], color1: [0.6, 0.1, 0.02], drag: 2.2 });
    }
    for (let i = 0; i < 26; i++) {
      tmpV.randomDirection().multiplyScalar(rnd(10, 40) * scale).addScaledVector(vel, 0.25);
      tmpV.y += 6;
      this.smoke.emit(pos, tmpV, { life: rnd(3, 6), size: [rnd(15, 25) * scale, rnd(70, 120) * scale], color: [0.12, 0.11, 0.1], color1: [0.42, 0.42, 0.44], alpha: 0.8, drag: 1.2 });
    }
    for (let i = 0; i < 20; i++) {
      tmpV.randomDirection().multiplyScalar(rnd(80, 220)).addScaledVector(vel, 0.4);
      this.fire.emit(pos, tmpV, { life: rnd(0.8, 1.8), size: [2, 1], color: [8, 5, 2], color1: [2, 0.4, 0.1], drag: 0.6, gravity: 30 });
    }
  }

  smallBlast(pos) {
    this.fire.emit(pos, tmpV.set(0, 0, 0), { life: 0.25, size: [10, 40], color: [10, 7, 4], color1: [2, 0.6, 0.2], drag: 2 });
    for (let i = 0; i < 6; i++) {
      tmpV.randomDirection().multiplyScalar(rnd(5, 15));
      this.smoke.emit(pos, tmpV, { life: rnd(1.5, 3), size: [6, 30], color: [0.3, 0.3, 0.3], color1: [0.5, 0.5, 0.52], alpha: 0.6, drag: 1 });
    }
  }

  spark(pos) {
    this.fire.emit(pos, tmpV.set(0, 0, 0), { life: 0.12, size: [6, 14], color: [8, 6, 3], drag: 0 });
  }

  missileTrail(pos, prev) {
    for (let k = 0; k < 2; k++) {
      tmpP.lerpVectors(prev, pos, k / 2);
      tmpV.randomDirection().multiplyScalar(2);
      this.smoke.emit(tmpP, tmpV, { life: rnd(2.2, 3.2), size: [2.5, 16], color: [0.85, 0.86, 0.88], color1: [0.6, 0.62, 0.66], alpha: 0.55, drag: 0.8 });
    }
    this.fire.emit(pos, tmpV.set(0, 0, 0), { life: 0.05, size: [3, 2], color: [10, 6, 3], drag: 0 });
  }

  vapor(pos, prev, strength) {
    for (let k = 0; k < 3; k++) {
      tmpP.lerpVectors(prev, pos, k / 3);
      this.smoke.emit(tmpP, tmpV.set(0, 0, 0), { life: 0.5 + strength * 0.4, size: [0.5, 2.5], color: [1.4, 1.4, 1.45], alpha: 0.35 * strength, drag: 0 });
    }
  }

  burning(pos, vel) {
    tmpV.copy(vel).multiplyScalar(0.2);
    this.fire.emit(pos, tmpV, { life: rnd(0.2, 0.5), size: [6, 16], color: [6, 2.5, 0.6], color1: [1, 0.2, 0.05], drag: 2 });
    tmpV.randomDirection().multiplyScalar(4).addScaledVector(vel, 0.1);
    this.smoke.emit(pos, tmpV, { life: rnd(2, 4), size: [6, 40], color: [0.08, 0.08, 0.08], color1: [0.3, 0.3, 0.32], alpha: 0.7, drag: 1 });
  }

  damageSmoke(pos, vel) {
    tmpV.copy(vel).multiplyScalar(0.1);
    this.smoke.emit(pos, tmpV, { life: rnd(1, 2), size: [2, 14], color: [0.15, 0.15, 0.15], color1: [0.35, 0.35, 0.36], alpha: 0.5, drag: 1 });
  }
}
