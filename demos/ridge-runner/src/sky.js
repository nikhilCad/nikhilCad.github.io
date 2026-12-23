import * as THREE from 'three';
import { COMMON } from './glsl.js';

const VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
}
`;

const FS = /* glsl */ `
${COMMON}
uniform sampler2D uNoise;
uniform float uTime;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = atmosphere(d);
  #ifdef ENV
  if (d.y < 0.0) c = mix(c * 0.6, (uSunCol * 0.05 + uSkyAmb * 0.35) * vec3(0.30, 0.32, 0.22), sat(-d.y * 6.0));
  #else
  float mu = dot(d, SUN);
  if (d.y > 0.01) {
    vec2 p = d.xz / (d.y + 0.12);
    p = mat2(0.86, 0.51, -0.51, 0.86) * p + uTime * 0.0012;
    vec2 warp = texture(uNoise, p * 0.09).ra - 0.5;
    p += warp * vec2(0.45, 0.22);
    float n = texture(uNoise, p * vec2(0.050, 0.085)).a;
    float m = texture(uNoise, p * vec2(0.13, 0.36)).r;
    float f = texture(uNoise, p * vec2(0.34, 1.30)).g;
    float g = texture(uNoise, p * vec2(0.9, 4.1)).r;
    float cirrus = smoothstep(0.50, 1.02, n * 0.72 + m * 0.34 + (f - 0.5) * 0.12 + (g - 0.5) * 0.05);
    cirrus *= smoothstep(0.04, 0.32, d.y);
    c = mix(c, uSunCol * (0.10 + hg(mu, 0.6) * 0.28) + uSkyAmb * 0.4, cirrus * 0.5 * (1.0 - uOvercast));
  }
  c += uSunCol * (smoothstep(0.99994, 0.99998, mu) * 30.0 + pow(sat(mu), 1800.0) * 0.5) * (1.0 - uOvercast);
  #endif
  gl_FragColor = vec4(c, 1.0);
}
`;

function skyMesh(uniforms, defines) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms,
      defines,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return mesh;
}

export const createSky = (shared) => skyMesh(shared, {});

/** Image-based light that follows the weather. */
export class Environment {
  constructor(renderer, scene, shared) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.source = new THREE.Scene();
    this.source.add(skyMesh(shared, { ENV: 1 }));
    this.scene = scene;
    this.overcast = shared.uOvercast;
    this.baked = -1;
    this.update();
  }

  update() {
    if (Math.abs(this.overcast.value - this.baked) < 0.08) return;
    this.baked = this.overcast.value;
    const next = this.pmrem.fromScene(this.source, 0, 0.1, 100);
    this.scene.environment = next.texture;
    this.target?.dispose();
    this.target = next;
  }
}
