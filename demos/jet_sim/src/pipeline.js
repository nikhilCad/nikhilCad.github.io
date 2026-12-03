import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { QUALITY } from './config.js';
import { makeCloudMaterial, FS_VERT } from './clouds.js';

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tCloud;
uniform sampler2D tDepth;
uniform vec2 uLowRes;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;
float linZ(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
void main() {
  vec3 scene = texture2D(tScene, vUv).rgb;
  float dc = linZ(texture2D(tDepth, vUv).r);
  vec2 p = vUv * uLowRes - 0.5;
  vec2 f = fract(p);
  vec2 b = (floor(p) + 0.5) / uLowRes;
  vec4 acc = vec4(0.0);
  float ws = 0.0;
  // Depth-aware upsample keeps half-res clouds from bleeding over aircraft silhouettes.
  for (int j = 0; j < 2; j++) {
    for (int i = 0; i < 2; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 uv = b + o / uLowRes;
      vec4 c = texture2D(tCloud, uv);
      float dl = linZ(texture2D(tDepth, uv).r);
      vec2 bw = mix(1.0 - f, f, o);
      float w = bw.x * bw.y / (0.02 + abs(dl - dc) / dc) + 1e-5;
      acc += c * w;
      ws += w;
    }
  }
  vec4 cl = acc / ws;
  gl_FragColor = vec4(scene * cl.a + cl.rgb, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDrops;
uniform vec2 uRes;
uniform vec2 uFlow;
uniform float uTime;
uniform float uWet;
uniform float uStreak;
uniform float uDamage;
uniform float uExposure;
uniform float uWhite;
varying vec2 vUv;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
  vec2 uv = vUv;
  vec4 dr = texture2D(tDrops, uv);
  vec2 n = (dr.xy - 0.5) * 4.0;
  float mask = dr.a;

  // Radial water streaks racing outward from the flight path.
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 d = (uv - uFlow) * asp;
  float r = length(d);
  float ang = atan(d.y, d.x) / 6.2831853 * 110.0;
  float lid = floor(ang);
  float lf = fract(ang);
  float rnd = h11(lid);
  float s = fract(r * (0.7 + rnd) - uTime * (0.8 + rnd * 1.2) + rnd * 7.0);
  float seg = smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.03, 0.35, s));
  float lane = 1.0 - smoothstep(0.0, 0.22, abs(lf - 0.5));
  float streak = seg * lane * step(0.6, rnd) * smoothstep(0.12, 0.5, r) * uStreak;

  vec2 dir = d / max(r, 1e-4);
  vec2 off = -n * mask * 0.02 + dir / asp * streak * 0.006;
  vec3 col = texture2D(tColor, uv + off).rgb;

  if (uWet > 0.01) {
    vec2 px = 3.0 / uRes * uWet;
    vec3 bl = texture2D(tColor, uv + off + vec2(px.x, 0.0)).rgb
            + texture2D(tColor, uv + off - vec2(px.x, 0.0)).rgb
            + texture2D(tColor, uv + off + vec2(0.0, px.y)).rgb
            + texture2D(tColor, uv + off - vec2(0.0, px.y)).rgb;
    col = mix(col, bl * 0.25, uWet * 0.55);
  }

  col *= 1.0 + mask * (0.15 * n.y - 0.06);
  col += pow(max(n.y * mask, 0.0), 3.0) * 0.5;
  col += streak * 0.10;

  col = mix(col, col * vec3(1.5, 0.35, 0.3) + vec3(0.25, 0.0, 0.0), uDamage * 0.6);
  col = aces(col * uExposure);
  col = mix(col, vec3(1.0), uWhite);
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 0.55;
  col = pow(col, vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Pipeline {
  constructor(renderer, noise, weather, uniforms, rain) {
    this.renderer = renderer;
    this.rain = rain;

    const depth = new THREE.DepthTexture(1, 1);
    depth.type = THREE.FloatType;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthTexture: depth,
      samples: 4,
    });
    this.cloudRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.compRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.dropRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

    this.cloudMat = makeCloudMaterial(noise, weather, uniforms);
    this.cloudMat.uniforms.tDepth.value = depth;
    this.cloudQuad = new FullScreenQuad(this.cloudMat);

    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tCloud: { value: this.cloudRT.texture },
        tDepth: { value: depth },
        uLowRes: { value: new THREE.Vector2() },
        uNear: { value: 1 },
        uFar: { value: 1 },
      },
      vertexShader: FS_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.compQuad = new FullScreenQuad(this.compMat);

    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.compRT.texture },
        tDrops: { value: this.dropRT.texture },
        uRes: { value: new THREE.Vector2() },
        uFlow: { value: new THREE.Vector2(0.5, 0.5) },
        uTime: uniforms.uTime,
        uWet: { value: 0 },
        uStreak: { value: 0 },
        uDamage: { value: 0 },
        uExposure: { value: 0.8 },
        uWhite: { value: 0 },
      },
      vertexShader: FS_VERT,
      fragmentShader: FINAL_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.finalQuad = new FullScreenQuad(this.finalMat);
  }

  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    const W = Math.floor(w * pr), H = Math.floor(h * pr);
    const cw = Math.max(1, Math.floor(W * QUALITY.cloudScale)), ch = Math.max(1, Math.floor(H * QUALITY.cloudScale));
    this.sceneRT.setSize(W, H);
    this.compRT.setSize(W, H);
    this.cloudRT.setSize(cw, ch);
    this.dropRT.setSize(Math.floor(W / 2), Math.floor(H / 2));
    this.rain.setSize(Math.floor(W / 2), Math.floor(H / 2));
    this.compMat.uniforms.uLowRes.value.set(cw, ch);
    this.finalMat.uniforms.uRes.value.set(W, H);
  }

  render(scene, camera) {
    const r = this.renderer;
    camera.updateMatrixWorld();

    r.setRenderTarget(this.sceneRT);
    r.setClearColor(0x000000, 1);
    r.clear();
    r.render(scene, camera);

    const cu = this.cloudMat.uniforms;
    cu.uInvProj.value.copy(camera.projectionMatrixInverse);
    cu.uCamWorld.value.copy(camera.matrixWorld);
    cu.uCamPos.value.copy(camera.position);
    r.setRenderTarget(this.cloudRT);
    this.cloudQuad.render(r);

    this.compMat.uniforms.uNear.value = camera.near;
    this.compMat.uniforms.uFar.value = camera.far;
    r.setRenderTarget(this.compRT);
    this.compQuad.render(r);

    this.rain.render(r, this.dropRT);

    const fu = this.finalMat.uniforms;
    fu.uWet.value = this.rain.wet;
    fu.uStreak.value = this.rain.streak;
    r.setRenderTarget(null);
    this.finalQuad.render(r);
  }
}
