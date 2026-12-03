import * as THREE from 'three';

export const WORLD = {
  terrainSize: 48000,
  terrainSegments: 768,
  seaLevel: 25,
  areaRadius: 16000,
  cloudBottom: 1300,
  cloudTop: 3900,
  weatherSize: 36000,
  weatherRes: 256,
};

export const BASE_POS = new THREE.Vector3(-9000, 70, 7000);

export const SUN_DIR = new THREE.Vector3(-0.55, 0.38, -0.74).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.88, 0.74);

const q = new URLSearchParams(location.search).get('q') || 'high';
const PRESETS = {
  low: { cloudScale: 0.4, cloudSteps: 72, lightSteps: 4, pixelRatio: 1 },
  high: { cloudScale: 0.5, cloudSteps: 110, lightSteps: 6, pixelRatio: Math.min(window.devicePixelRatio, 1.5) },
  ultra: { cloudScale: 0.75, cloudSteps: 140, lightSteps: 6, pixelRatio: Math.min(window.devicePixelRatio, 2) },
};
export const QUALITY = PRESETS[q] || PRESETS.high;

export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
