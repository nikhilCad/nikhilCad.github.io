import * as THREE from 'three';
import { clamp } from './config.js';

const MAX_DROPS = 320;

const DROP_VERT = /* glsl */ `
attribute vec2 iPos;
attribute vec3 iShape;
attribute float iAngle;
attribute float iAlpha;
varying vec2 vL;
varying vec3 vShape;
varying float vAlpha;
void main() {
  vec2 local = position.xy * iShape.xy;
  float c = cos(iAngle), s = sin(iAngle);
  vec2 rp = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vL = local;
  vShape = iShape;
  vAlpha = iAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(iPos + rp, 0.0, 1.0);
}
`;

// Teardrop height field: round head in front, tapering tail behind. Normal comes from screen-space derivatives.
const DROP_FRAG = /* glsl */ `
varying vec2 vL;
varying vec3 vShape;
varying float vAlpha;
void main() {
  float hl = vShape.x, R = vShape.z;
  vec2 hc = vec2(hl - R, 0.0);
  vec2 dh = (vL - hc) / R;
  float hh = 1.0 - dot(dh, dh);
  float tx = clamp((hc.x - vL.x) / max(hc.x + hl, 1e-3), 0.0, 1.0);
  float tw = R * 0.55 * (1.0 - tx);
  float ht = (vL.x < hc.x && tw > 0.01) ? (1.0 - pow(vL.y / tw, 2.0)) * (1.0 - tx) * 0.6 : 0.0;
  float h = max(max(hh, ht), 0.0);
  if (h <= 0.0) discard;
  vec2 g = vec2(dFdx(h), dFdy(h)) * R;
  float a = smoothstep(0.0, 0.2, h) * vAlpha;
  gl_FragColor = vec4(clamp(g * 0.25 + 0.5, 0.0, 1.0), h, a);
}
`;

// Screen-space water droplets that bead up inside clouds and get blown outward by the airflow.
export class ScreenRain {
  constructor() {
    this.drops = [];
    this.spawnAcc = 0;
    this.wet = 0;
    this.streak = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);

    const base = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS * 2), 2);
    this.aShape = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS * 3), 3);
    this.aAngle = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS), 1);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS), 1);
    for (const a of [this.aPos, this.aShape, this.aAngle, this.aAlpha]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iShape', this.aShape);
    g.setAttribute('iAngle', this.aAngle);
    g.setAttribute('iAlpha', this.aAlpha);
    g.instanceCount = 0;
    this.geometry = g;

    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: DROP_VERT,
      fragmentShader: DROP_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  setSize(w, h) {
    this.w = w;
    this.h = h;
    this.camera.right = w;
    this.camera.top = h;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    this.drops.length = 0;
    this.wet = 0;
    this.streak = 0;
  }

  // inCloud: 0..1, speed: m/s, flow: screen uv the airflow radiates from
  update(dt, inCloud, speed, flow) {
    const { w, h } = this;
    const sF = clamp((speed - 60) / 260, 0, 1.4);
    const k = w / 960;

    this.wet += ((inCloud > 0.05 ? Math.min(1, inCloud * 1.5) : 0) - this.wet) * (1 - Math.exp(-dt * (inCloud > 0.05 ? 1.5 : 0.45)));
    this.streak += ((inCloud > 0.05 ? sF : 0) - this.streak) * (1 - Math.exp(-dt * 2.0));

    this.spawnAcc += inCloud * (30 + 140 * sF) * dt;
    while (this.spawnAcc >= 1 && this.drops.length < MAX_DROPS) {
      this.spawnAcc -= 1;
      const r = (1.5 + Math.pow(Math.random(), 2.5) * 7) * k;
      this.drops.push({
        x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0,
        r, life: 0, maxLife: 2.5 + Math.random() * 3,
        stick: Math.random() * 0.6 * Math.max(0.15, 1.2 - sF),
      });
    }
    if (this.spawnAcc > 1) this.spawnAcc = 0;

    const fx = flow.x * w, fy = flow.y * h;
    const diag = Math.hypot(w, h) * 0.5;
    let n = 0;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life += dt;
      if (d.stick > 0) {
        d.stick -= dt;
      } else {
        let dx = d.x - fx, dy = d.y - fy;
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl; dy /= dl;
        const acc = (120 + 2600 * sF) * (0.25 + dl / diag) * (d.r / (4 * k)) * k;
        d.vx += dx * acc * dt;
        d.vy += dy * acc * dt - 90 * k * dt;
        const drag = Math.exp(-dt * 1.2);
        d.vx *= drag; d.vy *= drag;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
      const m = 60 * k;
      if (d.life > d.maxLife || d.x < -m || d.y < -m || d.x > w + m || d.y > h + m) {
        this.drops[i] = this.drops[this.drops.length - 1];
        this.drops.pop();
        continue;
      }
      const v = Math.hypot(d.vx, d.vy);
      const hl = d.r + Math.min(v * 0.05, d.r * 9);
      const fade = Math.min(1, d.life / 0.15) * Math.min(1, (d.maxLife - d.life) / 0.6);
      this.aPos.array[n * 2] = d.x;
      this.aPos.array[n * 2 + 1] = d.y;
      this.aShape.array[n * 3] = hl;
      this.aShape.array[n * 3 + 1] = d.r;
      this.aShape.array[n * 3 + 2] = d.r;
      this.aAngle.array[n] = v > 1 ? Math.atan2(d.vy, d.vx) : 0;
      this.aAlpha.array[n] = fade;
      n++;
    }
    this.geometry.instanceCount = n;
    for (const a of [this.aPos, this.aShape, this.aAngle, this.aAlpha]) a.needsUpdate = true;
  }

  render(renderer, target) {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x808000, 0);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);
  }
}
