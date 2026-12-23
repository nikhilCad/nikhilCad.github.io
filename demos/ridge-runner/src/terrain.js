import * as THREE from 'three';
import { MAX_H, WATER } from './config.js';
import { CLOUD_FN, COMMON } from './glsl.js';

const GRID = 32;
const MIN_NODE = 128;
const LEVELS = 9;
const RANGE = 2.15;
const MAX_NODES = 1500;

export const SURFACE_FN = /* glsl */ `
uniform sampler2D uHeight;
uniform sampler2D uSurf;
uniform sampler2D uNoise;

float heightLod(vec2 xz, float lod) { return textureLod(uHeight, xz / TILE, lod).r; }
float heightAt(vec2 xz) { return heightLod(xz, 0.0); }

// Ledges and gullies that the 6 m height data is too coarse to hold.
float relief(vec2 xz, float steep) {
  float w = smoothstep(0.17, 0.40, steep);
  if (w <= 0.0) return 0.0;
  float a = textureLod(uNoise, xz / 410.0, 0.0).r + textureLod(uNoise, xz / 133.0 + 0.3, 0.0).g * 0.5;
  float b = textureLod(uNoise, xz / 47.0 + 0.7, 0.0).b;
  return ((a - 0.75) * 17.0 + (b - 0.5) * 4.5) * w;
}

vec3 normalAt(vec2 xz, float e) {
  float lod = max(0.0, log2(e / 5.86));
  float l = heightLod(xz - vec2(e, 0.0), lod);
  float r = heightLod(xz + vec2(e, 0.0), lod);
  float d = heightLod(xz - vec2(0.0, e), lod);
  float u = heightLod(xz + vec2(0.0, e), lod);
  return normalize(vec3(l - r, 2.0 * e, d - u));
}
`;

const VS = /* glsl */ `
${COMMON}
${SURFACE_FN}
attribute vec3 aNode;
uniform vec3 uCam;
varying vec3 vWp;
void main() {
  vec2 g = position.xz;
  float size = aNode.z;
  vec2 p = aNode.xy + g * size;
  float d = distance(uCam, vec3(p.x, max(heightAt(p), WATER), p.y));
  float r = size * ${RANGE.toFixed(2)};
  float morph = sat((d - 1.6 * r) / (0.36 * r));
  g -= fract(g * ${(GRID / 2).toFixed(1)}) * ${(2 / GRID).toFixed(6)} * morph;
  p = aNode.xy + g * size;
  float lod = max(0.0, log2(size * (1.0 + morph) / 187.5));
  float h = max(heightLod(p, lod), WATER);
  float fine = 1.0 - smoothstep(900.0, 2200.0, d);
  if (fine > 0.0 && h > WATER + 3.0) h += relief(p, 1.0 - normalAt(p, 12.0).y) * fine;
  vWp = vec3(p.x, h, p.y);
  h += position.y * size * 0.06;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, h, p.y, 1.0);
}
`;

const FS = /* glsl */ `
${COMMON}
${CLOUD_FN}
${SURFACE_FN}
uniform vec3 uCam;
varying vec3 vWp;


precision highp sampler2DArray;
uniform sampler2DArray uAlbedo;
uniform sampler2DArray uSurface;
uniform sampler2D uGround;
uniform sampler2D uFine;
uniform float uFineRadius;
uniform vec3 uMeans[4];
uniform float uSnowfall;
uniform sampler2D uTown;
uniform mat4 uJetInv;
uniform vec3 uJet;
uniform float uSharp;

const float CLIFF = 0.0;
const float CRAG = 1.0;
const float MEADOW = 2.0;
const float SNOW = 3.0;

struct Mat { vec4 a; vec4 s; };

// Two scales per layer: the coarse copy hides tiling and carries detail at distance.
// Gradients come from the caller, so this is safe inside branches.
Mat layer(vec2 p, vec2 dx, vec2 dy, float size, float id, float far) {
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8) * (0.17 / size);
  vec3 uv = vec3(r * p + 0.37, id);
  Mat m;
  m.a = textureGrad(uAlbedo, uv, r * dx, r * dy);
  m.s = textureGrad(uSurface, uv, r * dx, r * dy);
  if (far < 0.999) {
    uv.xy = p / size;
    m.a = mix(textureGrad(uAlbedo, uv, dx / size, dy / size), m.a, far);
    m.s = mix(textureGrad(uSurface, uv, dx / size, dy / size), m.s, far);
  }
  m.s.xy = m.s.xy * 2.0 - 1.0;
  return m;
}

float ggx(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(l - v);
  float a2 = pow(max(rough, 0.05), 4.0);
  float nh = sat(dot(n, h));
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float nv = sat(dot(n, -v)) + 1e-3;
  float nl = sat(dot(n, l));
  float g = 1.0 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) * 4.0);
  float f = 0.04 + 0.96 * pow(1.0 - sat(dot(h, -v)), 5.0);
  return a2 / (3.1416 * d * d) * g * f;
}

// Detail textures only add relative contrast. The aerial photo owns the colour.
vec3 detail(Mat m, int id) { return clamp(m.a.rgb / uMeans[id], 0.25, 1.9); }

// The jet's outline seen from the sun, in jet space. The edge softens with height, like a real penumbra.
float jetShadow(vec3 p) {
  if (distance(p, uJet) > 1500.0) return 1.0;
  vec3 q = (uJetInv * vec4(p, 1.0)).xyz;
  vec3 s = mat3(uJetInv) * SUN;
  if (abs(s.y) < 0.03) return 1.0;
  float t = -q.y / s.y;
  if (t < 0.0) return 1.0;
  vec2 h = (q + s * t).xz;
  float soft = 0.15 + t * 0.006;
  float x = abs(h.x);
  float body = max(x - 0.75, max(-8.0 - h.y, h.y - 5.6));
  float u = clamp((x - 0.7) / 4.2, 0.0, 1.0);
  float wing = max(x - 4.9, max(mix(-1.7, 1.2, u) - h.y, h.y - mix(2.9, 3.1, u)));
  float tail = max(x - 2.8, max(3.6 + x * 0.6 - h.y, h.y - 6.4));
  float d = min(body, min(wing, tail));
  return 1.0 - smoothstep(soft, -soft, d) * smoothstep(500.0, 80.0, t);
}

vec3 waterColor(vec3 p, vec3 v, float dist, float depth, float shadow, vec3 photo, float foot) {
  vec2 q = p.xz;
  vec2 w = texture(uNoise, q / 90.0 + uTime * 0.012).rb + texture(uNoise, q / 37.0 - uTime * 0.017).br
         + texture(uNoise, q / 610.0 + uTime * 0.002).ra - 1.5;
  // Waves smaller than a pixel must not tilt the mirror, or it turns to noise.
  float amp = (0.085 + 0.10 * uPrecip) / (1.0 + foot * 0.55);
  vec3 n = normalize(vec3(w.x * amp, 1.0, w.y * amp));
  vec3 r = reflect(v, normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.45)));
  r.y = abs(r.y) + 0.004;
  vec3 refl = atmosphere(r);
  float t = 40.0;
  float step_ = 40.0;
  float near = 1.0;
  vec3 graze = p;
  for (int i = 0; i < 26; i++) {
    vec3 s = p + r * t;
    float gap = s.y - heightLod(s.xz, 2.0);
    if (gap / t < near) { near = gap / t; graze = s; }
    if (gap < 0.0) {
      for (int k = 0; k < 4; k++) {
        step_ *= 0.5;
        t += s.y < heightLod(s.xz, 1.0) ? -step_ : step_;
        s = p + r * t;
      }
      float lit = texture(uSurf, s.xz / TILE).g;
      vec3 g = textureLod(uGround, s.xz / TILE, 4.0).rgb;
      refl = aerial(g * (uSkyAmb + SUN_COL * 0.2 * lit * (1.0 - uOvercast)), p, s);
      break;
    }
    if (s.y > ${MAX_H.toFixed(1)}) break;
    step_ = max(35.0, gap * 0.6) + t * 0.05;
    t += step_;
  }
  if (near > 0.0) {
    // Rays that only just miss a ridge take part of its colour, so the mirrored skyline is soft.
    vec3 g = textureLod(uGround, graze.xz / TILE, 4.0).rgb;
    refl = mix(refl, aerial(g * uSkyAmb * 1.3, p, graze), 0.8 * smoothstep(0.035, 0.0, near));
  }
  float fres = 0.02 + 0.98 * pow(1.0 - sat(dot(-v, n)), 5.0);
  vec3 body = mix(photo * vec3(0.8, 1.0, 1.0), photo * vec3(0.35, 0.55, 0.62), sat(depth / 30.0));
  body *= SUN_COL * 0.3183 * SUN.y * shadow + uSkyAmb;
  float lap = texture(uNoise, q / 23.0 + uTime * 0.02).r + 0.35 * sin(depth * 7.0 - uTime * 1.1);
  float foam = smoothstep(1.7, 0.4, depth + lap * 0.8) * smoothstep(0.35, 0.75, texture(uNoise, q / 7.0 - uTime * 0.03).g + 0.2) * (1.0 - smoothstep(500.0, 1500.0, dist));
  float rough = 0.02 + amp * 0.10;
  float nh = sat(dot(n, normalize(SUN - v)));
  float a2 = rough * rough;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float glint = a2 / (3.1416 * d * d) * 0.25;
  vec3 surface = mix(mix(body, refl, fres), vec3(0.7) * (SUN_COL * 0.3183 * SUN.y * shadow + uSkyAmb), foam * 0.7);
  return surface + SUN_COL * min(glint, 60.0) * shadow * (0.02 + fres);
}

void main() {
  vec3 p = vWp;
  vec3 toP = p - uCam;
  float dist = length(toP);
  vec3 v = toP / dist;
  float foot = max(length(dFdx(p.xz)), length(dFdy(p.xz)));
  vec2 uv = p.xz / TILE;
  float bed = heightAt(p.xz);
  vec4 surf = texture(uSurf, uv);
  vec3 photo = texture(uGround, uv).rgb;
  vec2 fdx = dFdx(uv) * 4.0 * uSharp;
  vec2 fdy = dFdy(uv) * 4.0 * uSharp;
  float fine = smoothstep(uFineRadius, uFineRadius * 0.7, distance(p.xz, uCam.xz));
  if (fine > 0.0) photo = mix(photo, textureGrad(uFine, uv * 4.0, fdx, fdy).rgb, fine);
  // Rendered below full size, so textures are sampled as sharp as the final image needs.
  vec3 dx = dFdx(p) * uSharp;
  vec3 dy = dFdy(p) * uSharp;
  float shadow = surf.g * cloudShadow(p) * jetShadow(p);
  float town = texture(uTown, uv).r;
  float ao = surf.b;
  if (bed < WATER) {
    vec3 w = waterColor(p, v, dist, WATER - bed, shadow, photo, foot);
    gl_FragColor = vec4(aerial(w, uCam, p), 1.0);
    return;
  }

  vec3 gn = normalAt(p.xz, clamp(foot * 0.8, 5.0, 60.0));
  float steep = 1.0 - gn.y;
  float carved = smoothstep(0.17, 0.40, steep) * (1.0 - smoothstep(700.0, 2000.0, dist));
  if (carved > 0.0) {
    vec3 facet = normalize(cross(dFdy(p), dFdx(p)));
    gn = normalize(mix(gn, facet * sign(facet.y), 0.75 * carved));
  }
  float lum = dot(photo, vec3(0.2126, 0.7152, 0.0722));
  float veg = smoothstep(0.0, 0.16, (photo.g - max(photo.r, photo.b)) / (lum + 0.01));
  float forest = surf.r;
  float snow = surf.a;
  vec4 n2 = texture(uNoise, p.xz / 260.0);
  float near = 1.0 - smoothstep(1800.0, 5200.0, dist);
  float far = min(0.10 + 0.95 * smoothstep(300.0, 2200.0, dist), 1.0);

  vec3 alb = photo;
  vec2 ra = vec2(mix(0.88, 0.55, snow), 1.0);
  vec3 dn = vec3(0.0);
  if (near > 0.01) {
    float cliffW = smoothstep(0.26, 0.46, steep + (n2.a - 0.5) * 0.14) * (1.0 - snow * 0.7);
    // Streets and yards are grey like rock, but they are not rock.
    float paved = smoothstep(0.06, 0.35, town);
    float cragW = (1.0 - veg) * (1.0 - snow) * (1.0 - paved);
    vec3 dc = vec3(1.0);
    vec2 dr = vec2(0.9, 1.0);
    vec3 dd = vec3(0.0);
    if (cliffW < 0.99) {
      Mat a;
      if (snow > 0.5) a = layer(p.xz, dx.xz, dy.xz, 40.0, SNOW, far);
      else if (cragW > 0.5) a = layer(p.xz, dx.xz, dy.xz, 34.0, CRAG, far);
      else a = layer(p.xz, dx.xz, dy.xz, 26.0, MEADOW, far);
      dc = detail(a, snow > 0.5 ? 3 : (cragW > 0.5 ? 1 : 2));
      // Fades out where the layer changes, so patches have no hard edge.
      float edge = smoothstep(0.0, 0.3, min(abs(snow - 0.5), snow > 0.5 ? 1.0 : abs(cragW - 0.5)));
      edge *= 1.0 - 0.8 * paved * (1.0 - veg);
      dc = mix(vec3(1.0), dc, edge);
      dr = mix(dr, a.s.zw, edge);
      dd = vec3(a.s.x, 0.0, -a.s.y) * edge;
    }
    if (cliffW > 0.01) {
      vec2 wv = pow(abs(gn.xz), vec2(4.0));
      wv /= wv.x + wv.y + 1e-5;
      vec3 cc = vec3(0.0);
      vec2 cr = vec2(0.0);
      vec3 cd = vec3(0.0);
      if (wv.x > 0.04) {
        Mat c = layer(vec2(p.z, -p.y), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y), 38.0, CLIFF, far);
        cc += detail(c, 0) * wv.x;
        cr += c.s.zw * wv.x;
        cd += vec3(0.0, c.s.y, c.s.x) * wv.x;
      }
      if (wv.y > 0.04) {
        Mat c = layer(vec2(p.x, -p.y), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y), 38.0, CLIFF, far);
        cc += detail(c, 0) * wv.y;
        cr += c.s.zw * wv.y;
        cd += vec3(c.s.x, c.s.y, 0.0) * wv.y;
      }
      dc = mix(dc, cc, cliffW);
      dr = mix(dr, cr, cliffW);
      dd = mix(dd, cd * 1.4, cliffW);
    }
    // The photo runs out of detail within a few hundred metres, so the textures take over there.
    float close = 1.0 - smoothstep(120.0, 1100.0, dist);
    dc = pow(dc, vec3(1.0 + 0.35 * close));
    dd *= 1.0 + 0.8 * close;
    float grey = dot(dc, vec3(0.333));
    alb *= mix(vec3(1.0), mix(vec3(grey), dc, 0.5), near * mix(0.95, 0.35, snow));
    ra = mix(ra, dr, near);
    dn = dd * near * (1.0 - 0.35 * forest);
  }

  // Fresh snow settles on ground that is flat enough to hold it.
  float cover = uSnowfall * smoothstep(0.42, 0.16, steep + (n2.r - 0.5) * 0.25 + forest * 0.10);
  cover *= smoothstep(0.25, 0.6, uSnowfall * 1.2 - 0.25 + n2.g * 0.5);
  alb = mix(alb, vec3(0.80, 0.83, 0.87), cover * mix(0.95, 0.6, forest));
  snow = max(snow, cover);
  float wet = uWet * (1.0 - snow);
  alb *= 1.0 - 0.38 * wet;
  ra.x = mix(mix(ra.x, 0.55, snow), 0.32, wet * (1.0 - forest));

  vec3 n = normalize(gn + dn * 0.9);
  float ndl = sat(dot(n, SUN));
  vec3 bounce = alb * SUN_COL * (0.035 * surf.g * (1.0 - uOvercast));
  vec3 amb = uSkyAmb * (0.45 + 0.55 * n.y) + bounce;
  vec3 sun = SUN_COL * shadow;
  // Conifer stands self-shadow, so they darken away from the sun and glow towards it.
  float crowns = mix(1.0, 0.55 + 0.9 * texture(uNoise, p.xz / 47.0).b, forest * smoothstep(900.0, 1500.0, dist));
  vec3 col = alb * crowns * (sun * 0.3183 * ndl * mix(1.0, ra.y, 0.4) + amb * ao * ra.y);
  col += (sun * ndl + uSkyAmb * 0.25 * wet) * ggx(n, v, SUN, ra.x) * (1.0 - forest * 0.7);
  col += vec3(0.02, 0.05, 0.10) * snow * ao * (1.0 - ndl * shadow) * (1.0 - uOvercast);
  col += alb * sun * forest * pow(sat(dot(v, SUN)), 5.0) * 0.3;
  gl_FragColor = vec4(aerial(col, uCam, p), 1.0);
}
`;

function patchGeometry() {
  const pos = [];
  const idx = [];
  const row = GRID + 3;
  for (let j = -1; j <= GRID + 1; j++) {
    for (let i = -1; i <= GRID + 1; i++) {
      const ci = Math.min(Math.max(i, 0), GRID);
      const cj = Math.min(Math.max(j, 0), GRID);
      const skirt = ci !== i || cj !== j;
      pos.push(ci / GRID, skirt ? -1 : 0, cj / GRID);
    }
  }
  for (let j = 0; j < row - 1; j++) {
    for (let i = 0; i < row - 1; i++) {
      const a = j * row + i;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class Terrain {
  constructor(shared) {
    const geometry = patchGeometry();
    this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NODES * 3), 3);
    this.nodes.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aNode', this.nodes);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: shared, side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    this.frustum = new THREE.Frustum();
    this.box = new THREE.Box3();
    this.matrix = new THREE.Matrix4();
  }

  update(camera) {
    this.list = [];
    this.cam = camera.position;
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const root = MIN_NODE * 2 ** (LEVELS - 1);
    const cx = Math.floor(this.cam.x / root);
    const cz = Math.floor(this.cam.z / root);
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) this.visit((cx + i) * root, (cz + j) * root, root);
    }
    this.list.sort((a, b) => a.d - b.d);
    this.count = Math.min(this.list.length, MAX_NODES);
    for (let i = 0; i < this.count; i++) this.nodes.setXYZ(i, this.list[i].x, this.list[i].z, this.list[i].size);
    this.mesh.geometry.instanceCount = this.count;
    this.nodes.needsUpdate = true;
  }

  visit(x, z, size) {
    this.box.min.set(x, WATER - size * 0.06, z);
    this.box.max.set(x + size, MAX_H * 1.1, z + size);
    if (!this.frustum.intersectsBox(this.box)) return;
    const d = this.box.distanceToPoint(this.cam);
    if (size > MIN_NODE && d < size * RANGE) {
      const h = size / 2;
      this.visit(x, z, h);
      this.visit(x + h, z, h);
      this.visit(x, z + h, h);
      this.visit(x + h, z + h, h);
      return;
    }
    this.list.push({ x, z, size, d });
  }
}
