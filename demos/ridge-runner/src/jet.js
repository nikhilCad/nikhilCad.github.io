import * as THREE from 'three';
import { BURNER } from './aero.js';
import { COMMON } from './glsl.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import arcticUrl from '../models/aggressor_arctic.jpg';
import blueUrl from '../models/aggressor_blue.jpg';
import modelUrl from '../models/jet.glb?url';

const SKIN = '91-0352';
export const NOZZLE_Z = 5.4;
export const WINGTIP = new THREE.Vector3(4.92, 0, 2.4);
// [x, y, z] of each missile: AIM-9 on the tips, AIM-120 under the wings.
const TIPS = [-4.93, 4.93].map((x) => [x, 0.02, 0.75]);
const PYLONS = [-3.7, 3.7, -2.88, 2.88].map((x) => [x, -0.42, Math.abs(x) > 3 ? 1.0 : 0.4]);

let template;
let skins;

/**
 * The world camera has a 1 m near plane. Seen from the pilot's eye, the own jet is closer than that,
 * so it is squeezed into the depth slice in front of everything else.
 */
export function nearProjection(material, inside) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInside = inside;
    shader.vertexShader = `uniform float uInside;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nif (uInside > 0.5) gl_Position.z = gl_Position.w * -0.96 - 0.0012;',
    )}`;
  };
  material.customProgramCacheKey = () => 'near';
  return material;
}

/** Puts distant jets into the same haze as the landscape. */
function hazed(material, shared) {
  material.onBeforeCompile = (shader) => {
    for (const k of Object.keys(shared)) if (/^u[A-Z]/.test(k)) shader.uniforms[k] ??= shared[k];
    shader.fragmentShader = `${COMMON}\nuniform vec3 uCam;\n${shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.rgb = aerial(gl_FragColor.rgb, uCam, uCam - transpose(mat3(viewMatrix)) * vViewPosition);',
    )}`;
  };
  material.customProgramCacheKey = () => 'hazed';
  return material;
}

export async function loadJet() {
  const loader = new THREE.TextureLoader();
  const [gltf, ...maps] = await Promise.all([new GLTFLoader().loadAsync(modelUrl), loader.loadAsync(arcticUrl), loader.loadAsync(blueUrl)]);
  template = gltf.scene;
  for (const map of maps) {
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
  }
  skins = maps;
}

/** Low-observable paint is satin: almost no metal, broad highlights, and panel lines that catch light. */
function paint(source, map) {
  const m = new THREE.MeshStandardMaterial({
    name: source.name,
    map,
    vertexColors: true,
    side: source.side,
    roughness: 0.46,
    metalness: 0.18,
    bumpMap: map,
    bumpScale: 1.4,
    envMapIntensity: 1.25,
  });
  map.anisotropy = 8;
  return m;
}

export const missileMesh = () => template.getObjectByName('aim120').clone(true);

let nextSkin = 0;

const FLAME_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vT;
varying float vA;
uniform float uLen;
void main() {
  vT = position.z;
  vA = atan(position.y, position.x);
  vec3 p = vec3(position.xy, position.z * uLen);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FLAME_FS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vT;
varying float vA;
uniform float uTime;
uniform float uPower;
uniform float uCore;
uniform sampler2D uNoise;
void main() {
  float face = abs(dot(normalize(vN), normalize(vV)));
  float n = texture2D(uNoise, vec2(vA * 0.159, vT * 0.7 - uTime * 3.1)).r;
  float n2 = texture2D(uNoise, vec2(vA * 0.318, vT * 1.6 - uTime * 5.3)).g;
  float diamonds = pow(0.5 + 0.5 * cos(vT * 44.0), 5.0) * exp(-vT * 2.6);
  float body = pow(clamp(1.0 - vT, 0.0, 1.0), 1.7) * pow(face, mix(1.7, 2.6, uCore));
  vec3 cool = mix(vec3(0.24, 0.34, 1.0), vec3(1.0, 0.42, 0.13), smoothstep(0.0, 0.55, vT + (n - 0.5) * 0.3));
  vec3 col = mix(cool * 1.7, vec3(1.0, 0.74, 0.44) * 7.0, uCore);
  col += vec3(1.0, 0.72, 0.42) * diamonds * 14.0 * uCore;
  gl_FragColor = vec4(col * body * (0.55 + 0.6 * n + 0.35 * n2) * uPower, 1.0);
}
`;

function flame(noiseTex, shared, r, core) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 32, 24, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i);
    const w = r * (1 + 0.16 * Math.sin(t * 5) - 0.72 * t * t);
    p.setXY(i, p.getX(i) * w, p.getY(i) * w);
  }
  return new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader: FLAME_VS,
      fragmentShader: FLAME_FS,
      uniforms: {
        uTime: shared.uTime,
        uNoise: { value: noiseTex },
        uPower: { value: 0 },
        uLen: { value: 5 },
        uCore: { value: core },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
}

const BURNER_VS = /* glsl */ `
varying vec2 vP;
void main() {
  vP = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Turbine face with flame-holder rings and spokes, glowing hottest between them.
const BURNER_FS = /* glsl */ `
varying vec2 vP;
uniform float uHeat;
uniform float uTime;
void main() {
  float r = length(vP);
  float a = atan(vP.y, vP.x);
  float rings = 0.5 + 0.5 * cos(r * 26.0);
  float spokes = smoothstep(0.10, 0.35, abs(sin(a * 9.0)));
  float hub = smoothstep(0.20, 0.30, r);
  float glow = hub * (0.25 + 0.75 * rings) * (0.35 + 0.65 * spokes) * smoothstep(1.02, 0.7, r);
  glow *= 0.85 + 0.15 * sin(uTime * 40.0 + a * 5.0);
  vec3 c = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.62, 0.28), clamp(uHeat * glow, 0.0, 1.0));
  gl_FragColor = vec4(vec3(0.006) + c * glow * uHeat * 5.0, 1.0);
}
`;

const VAPOUR_VS = /* glsl */ `
varying vec3 vP;
varying vec3 vEye;
void main() {
  vP = position;
  vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const VAPOUR_LO = new THREE.Vector3(-4.7, 0.1, -3.4);
const VAPOUR_HI = new THREE.Vector3(4.7, 1.25, 4.2);

// Condensation in the low pressure over the wing, marched as a real volume in jet space.
const VAPOUR_FS = /* glsl */ `
precision highp sampler3D;
varying vec3 vP;
varying vec3 vEye;
uniform float uTime;
uniform float uAmount;
uniform vec3 uTint;
uniform sampler3D uCloudTex;
const vec3 LO = vec3(${VAPOUR_LO.toArray().map((v) => v.toFixed(2)).join(', ')});
const vec3 HI = vec3(${VAPOUR_HI.toArray().map((v) => v.toFixed(2)).join(', ')});

float density(vec3 p) {
  float x = abs(p.x);
  float u = clamp((x - 0.7) / 3.9, 0.0, 1.0);
  float lead = mix(-1.7, 1.2, u);
  float chord = mix(4.6, 1.9, u);
  float c = (p.z - lead) / chord;
  float h = (p.y - 0.1) / (0.16 + 0.42 * smoothstep(0.0, 0.7, c) * (1.0 - 0.55 * u));
  float sheet = smoothstep(0.02, 0.35, c) * smoothstep(1.25, 0.55, c) * exp(-h * h * 1.6);
  sheet *= smoothstep(0.75, 1.3, x) * smoothstep(4.6, 3.4, x);
  // Vortex that rolls up from the strake.
  float back = p.z + 2.4;
  vec2 q = vec2(x - 1.05 - back * 0.07, p.y - 0.34 - back * 0.035);
  float size = 0.10 + max(back, 0.0) * 0.045;
  float vortex = exp(-dot(q, q) / (size * size)) * smoothstep(0.0, 1.4, back) * smoothstep(6.4, 3.2, back);
  vec3 flow = vec3(p.x * 0.30, p.y * 0.55, p.z * 0.11 - uTime * 2.6);
  float n = texture(uCloudTex, flow).r * 0.62 + texture(uCloudTex, flow * vec3(2.7, 2.3, 2.9) + 0.4).g * 0.38;
  float body = sheet * 1.0 + vortex * 1.6;
  return max(0.0, body * (0.55 + 0.9 * n) - (1.0 - uAmount) * 0.75 - 0.10);
}

void main() {
  vec3 rd = normalize(vP - vEye);
  vec3 far = max((LO - vEye) / rd, (HI - vEye) / rd);
  float start = max(0.0, dot(vP - vEye, rd));
  float span = min(far.x, min(far.y, far.z)) - start;
  const int STEPS = 18;
  float dt = span / float(STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float through = 1.0;
  float light = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = vEye + rd * (start + (float(i) + jitter) * dt);
    float a = 1.0 - exp(-density(p) * dt * 2.1);
    light += through * a * (0.72 + 0.4 * smoothstep(0.1, 0.8, p.y));
    through *= 1.0 - a;
  }
  float alpha = 1.0 - through;
  gl_FragColor = vec4(uTint * light / max(alpha, 1e-3), alpha * 0.85);
}
`;

function wingVapour(shared) {
  const size = VAPOUR_HI.clone().sub(VAPOUR_LO);
  const centre = VAPOUR_HI.clone().add(VAPOUR_LO).multiplyScalar(0.5);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size.toArray()).translate(...centre.toArray()),
    new THREE.ShaderMaterial({
      vertexShader: VAPOUR_VS,
      fragmentShader: VAPOUR_FS,
      uniforms: { uTime: shared.uTime, uCloudTex: shared.uCloudTex, uTint: shared.uMist, uAmount: { value: 0 } },
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.renderOrder = 7;
  mesh.visible = false;
  return mesh;
}

export function createJet(noiseTex, shared, { hostile = false } = {}) {
  const group = new THREE.Group();
  const model = template.clone(true);
  const inside = { value: 0 };
  const skin = hostile ? skins[nextSkin++ % skins.length] : null;
  const made = new Map();
  const painted = [];
  const convert = (source) => {
    if (made.has(source)) return made.get(source);
    let m = source.clone();
    if (source.name.startsWith(SKIN)) {
      m = paint(source, skin ?? source.map);
      painted.push(m);
    }
    if (hostile) hazed(m, shared);
    else nearProjection(m, inside);
    made.set(source, m);
    return m;
  };

  const glass = model.getObjectByName('glass_out');
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = convert(o.material);
    o.castShadow = !o.name.startsWith('pilot');
    o.receiveShadow = true;
    o.frustumCulled = hostile;
  });
  // Gold film in the canopy: warm tint, strong sky reflection.
  glass.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.renderOrder = 5;
    o.material = new THREE.MeshPhysicalMaterial({
      color: 0x6b4a12,
      metalness: 0.6,
      roughness: 0.02,
      transparent: true,
      opacity: 0.42,
      envMapIntensity: 2.0,
      depthWrite: false,
    });
  });

  const stations = [];
  const load = (name, spots) => {
    const source = model.getObjectByName(name);
    for (const spot of spots) {
      const m = source.clone(true);
      m.position.set(...spot);
      model.add(m);
      stations.push(m);
    }
    source.visible = false;
  };
  load('aim9', TIPS);
  load('aim120', PYLONS);
  group.add(model);

  const heat = { value: 0 };
  const hot = new THREE.ShaderMaterial({ vertexShader: BURNER_VS, fragmentShader: BURNER_FS, uniforms: { uHeat: heat, uTime: shared.uTime } });
  const burner = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), hot);
  burner.position.z = NOZZLE_Z - 0.75;
  group.add(burner);
  const flames = [[0.31, 0], [0.21, 1]].map(([r, core]) => {
    const f = flame(noiseTex, shared, r, core);
    f.position.z = NOZZLE_Z - 0.25;
    f.renderOrder = 10;
    group.add(f);
    return f;
  });
  const vapour = wingVapour(shared);
  group.add(vapour);
  const glow = new THREE.PointLight(0xff8a3c, 0, 12, 2);
  glow.position.set(0, 0.2, NOZZLE_Z + 1.2);
  if (!hostile) group.add(glow);

  const outside = ['pilot', 'glass_out', 'canopy_frame'].map((n) => model.getObjectByName(n));
  const [tailL, tailR, ailL, ailR] = ['tail_left', 'tail_right', 'aileron_left', 'aileron_right'].map((n) => model.getObjectByName(n));

  return {
    group,
    inside,
    /** Shows the missiles that are left. The inner stations carry the ground missiles. */
    setStores(aam, agm) {
      const order = [...stations.slice(2), ...stations.slice(0, 2)].reverse();
      order.forEach((m, i) => {
        const heavy = i >= order.length - agm;
        m.visible = heavy || i < aam;
        m.scale.setScalar(heavy ? 1.35 : 1);
      });
    },
    setLivery(i) {
      for (const m of painted) {
        m.userData.plain ??= m.map;
        const map = i ? skins[i - 1] : m.userData.plain;
        Object.assign(m, { map, bumpMap: map });
      }
    },
    setCockpitView(on) {
      inside.value = on ? 1 : 0;
      for (const o of outside) o.visible = !on;
    },
    update({ throttle, g, pitchInput, rollInput }) {
      const ab = THREE.MathUtils.smoothstep(throttle, BURNER - 0.04, 1);
      const flicker = 0.94 + Math.random() * 0.12;
      for (const f of flames) {
        const u = f.material.uniforms;
        u.uPower.value = (0.03 + ab * 0.6) * flicker;
        u.uLen.value = (1.2 + ab * (u.uCore.value ? 3.4 : 5.2)) * flicker;
      }
      heat.value = 0.06 + throttle * 0.25 + ab * 1.3 * flicker;
      glow.intensity = ab * 30 * flicker;
      // Damp air condenses over the wing much earlier.
      const damp = shared.uWet.value;
      const load = THREE.MathUtils.smoothstep(g, 4.8 - damp * 1.8, 8.6 - damp * 2);
      vapour.material.uniforms.uAmount.value = load;
      vapour.visible = load > 0.02;
      for (const m of painted) m.roughness = 0.46 - 0.24 * damp;
      tailL.rotation.x = -pitchInput * 0.24 - rollInput * 0.12;
      tailR.rotation.x = -pitchInput * 0.24 + rollInput * 0.12;
      ailL.rotation.x = -rollInput * 0.3;
      ailR.rotation.x = rollInput * 0.3;
    },
  };
}
