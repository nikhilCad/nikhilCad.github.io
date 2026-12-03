import * as THREE from 'three';
import { instantiate } from './models.js';

const FLAME_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FLAME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uPower;
varying vec2 vUv;
void main() {
  float t = vUv.y;
  float flick = 0.75 + 0.25 * sin(uTime * 70.0 + t * 24.0) * sin(uTime * 43.0);
  float a = pow(1.0 - t, 1.5) * flick * uPower;
  vec3 c = mix(vec3(1.0, 0.45, 0.15), vec3(0.55, 0.7, 1.0), pow(1.0 - t, 3.0)) * 5.0;
  gl_FragColor = vec4(c * a, a);
}
`;

function makeFlame(uniforms, radius, length) {
  const g = new THREE.ConeGeometry(radius, length, 14, 1, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, length / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));
  m.frustumCulled = false;
  return m;
}

// Linear paint baked into each model's base-colour texture; variant colours are applied relative to it.
const FIGHTER_PAINT = [0.105, 0.112, 0.122];
const BOMBER_PAINT = [0.135, 0.142, 0.15];
const MISSILE_PAINT = [0.62, 0.63, 0.64];

const tintFor = (hex, paint) => new THREE.Color(hex).multiply(new THREE.Color(1 / paint[0], 1 / paint[1], 1 / paint[2]));

function uniqueNozzles(markers) {
  const out = [];
  for (const [name, p] of Object.entries(markers)) {
    if (name.startsWith('nozzle') && !out.some((q) => q.distanceToSquared(p) < 0.01)) out.push(p.clone());
  }
  return out;
}

function addFlames(g, nozzles, power, radius, length) {
  const flameUniforms = { uTime: { value: 0 }, uPower: { value: power } };
  const flames = nozzles.map((p) => {
    const f = makeFlame(flameUniforms, radius, length);
    f.position.copy(p);
    g.add(f);
    return f;
  });
  return { flameUniforms, flames };
}

export function buildMissile(color = null) {
  const tints = color === null ? {} : { MissileBody: tintFor(color, MISSILE_PAINT) };
  return instantiate('missile', tints).root;
}

export function buildFighter({ body = null, tail = null, withMissiles = false } = {}) {
  const tints = {};
  if (body !== null) tints.Body = tintFor(body, FIGHTER_PAINT);
  if (tail !== null) tints.Tail = tintFor(tail, FIGHTER_PAINT);
  else if (body !== null) tints.Tail = tints.Body;
  const { root: g, markers } = instantiate('fighter', tints);

  const nozzles = uniqueNozzles(markers);
  const { flameUniforms, flames } = addFlames(g, nozzles, 0.5, 0.55, 7);

  const pylons = [markers.pylon_L.clone(), markers.pylon_R.clone()];
  const pylonMissiles = [];
  if (withMissiles) {
    for (const p of pylons) {
      const m = buildMissile();
      m.position.copy(p);
      g.add(m);
      pylonMissiles.push(m);
    }
  }

  g.userData = {
    flameUniforms,
    flames,
    wingtips: [markers.wingtip_L.clone(), markers.wingtip_R.clone()],
    nozzles,
    pylons,
    pylonMissiles,
    nose: markers.nose.clone(),
  };
  return g;
}

export function buildBomber({ body = null } = {}) {
  const tints = {};
  if (body !== null) tints.BomberBody = tints.BomberPod = tintFor(body, BOMBER_PAINT);
  const { root: g, markers } = instantiate('bomber', tints);
  const nozzles = uniqueNozzles(markers);
  const { flameUniforms, flames } = addFlames(g, nozzles, 0.25, 0.55, 4);
  g.userData = {
    flameUniforms,
    flames,
    wingtips: [markers.wingtip_L.clone(), markers.wingtip_R.clone()],
    nozzles,
    pylons: [],
    pylonMissiles: [],
    nose: markers.nose.clone(),
  };
  return g;
}
