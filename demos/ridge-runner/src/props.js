import * as THREE from 'three';
import { CLOUD_FN, COMMON } from './glsl.js';

const VS = /* glsl */ `
varying vec3 vWp;
varying vec3 vN;
varying vec3 vCol;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 wp = m * vec4(position, 1.0);
  vWp = wp.xyz;
  vN = mat3(m) * normal;
  vCol = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
uniform sampler2D uSurf;
uniform vec3 uCam;
varying vec3 vWp;
varying vec3 vN;
varying vec3 vCol;
void main() {
  vec3 n = normalize(vN);
  vec4 surf = texture(uSurf, vWp.xz / TILE);
  float shadow = surf.g * cloudShadow(vWp);
  vec3 v = normalize(vWp - uCam);
  float spec = pow(sat(dot(n, normalize(SUN - v))), 40.0) * 0.12;
  vec3 col = vCol * (SUN_COL * 0.3183 * sat(dot(n, SUN)) * shadow + uSkyAmb * (0.6 + 0.4 * n.y)) + SUN_COL * spec * shadow;
  gl_FragColor = vec4(aerial(col, uCam, vWp), 1.0);
}
`;

/** Lit, vertex-coloured material for small man-made things, with the same sun and haze as the ground. */
export const propMaterial = (shared) =>
  new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: shared, vertexColors: true });

/** Joins [geometry, linear colour] pairs into one vertex-coloured geometry. */
export function assemble(parts) {
  const position = [];
  const normal = [];
  const color = [];
  for (const [part, rgb] of parts) {
    const g = part.index ? part.toNonIndexed() : part;
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) color.push(...rgb);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}

export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const tube = (r, length, x = 0, y = 0, z = 0, end = r) =>
  new THREE.CylinderGeometry(end, r, length, 10).rotateX(Math.PI / 2).translate(x, y, z);
