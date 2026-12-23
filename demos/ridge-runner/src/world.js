import * as THREE from 'three';
import { MAX_H, SUN, SUN_POWER, TILE, WATER } from './config.js';

function tex2D(data, n, format, type) {
  const t = new THREE.DataTexture(data, n, n, format, type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function run(message, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worldgen.worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (e) => reject(new Error(e.message || 'World generation failed'));
    worker.onmessage = ({ data }) => {
      if (!data.done) {
        onProgress(data.progress, data.label);
        return;
      }
      worker.terminate();
      resolve(data);
    };
    worker.postMessage(message);
  });
}

/** Aerial photo of the whole tile, about 3 m per pixel. */
async function loadGround(base, maxTexture) {
  const res = await fetch(`${base}terrain/albedo.jpg`);
  if (!res.ok) throw new Error('Could not load the aerial photo');
  const size = Math.min(maxTexture, 8192);
  const bitmap = await createImageBitmap(await res.blob(), {
    colorSpaceConversion: 'none',
    ...(size < 8192 && { resizeWidth: size, resizeHeight: size }),
  });
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Everything people built, from OpenStreetMap: see tools/terrain/6_features.py. */
async function loadFeatures(base) {
  const [list, bytes] = await Promise.all(['features.json', 'buildings.bin'].map(async (name, i) => {
    const res = await fetch(`${base}terrain/${name}`);
    if (!res.ok) throw new Error(`Could not load ${name}`);
    return i ? res.arrayBuffer() : res.json();
  }));
  return { ...list, buildings: new DataView(bytes) };
}

export async function generateWorld(onProgress, maxTexture) {
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  const [terrain, textures, ground, features] = await Promise.all([
    run({ job: 'terrain', base, tile: TILE, maxH: MAX_H, sun: SUN.toArray() }, onProgress),
    run({ job: 'textures', sun: SUN.toArray(), power: SUN_POWER }),
    loadGround(base, maxTexture),
    loadFeatures(base),
  ]);
  onProgress(1, 'Compiling shaders');
  return { ...buildWorld({ ...terrain, ...textures }), groundTex: ground, features };
}

function buildWorld(d) {
  const heightTex = tex2D(d.mips[0], d.heightN, THREE.RedFormat, THREE.FloatType);
  heightTex.mipmaps = d.mips.map((data, i) => ({ data, width: d.heightN >> i, height: d.heightN >> i }));
  heightTex.minFilter = THREE.LinearMipmapLinearFilter;
  const skyTex = new THREE.DataTexture(d.sky.sky, d.sky.W, d.sky.H, THREE.RGBAFormat, THREE.FloatType);
  skyTex.minFilter = skyTex.magFilter = THREE.LinearFilter;
  skyTex.needsUpdate = true;
  const surfTex = tex2D(d.surf, d.surfN, THREE.RGBAFormat, THREE.UnsignedByteType);
  const townTex = tex2D(d.town, d.surfN, THREE.RedFormat, THREE.UnsignedByteType);
  const noiseTex = tex2D(d.noise, d.noiseN, THREE.RGBAFormat, THREE.UnsignedByteType);
  noiseTex.generateMipmaps = true;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.anisotropy = 8;

  const cloudTex = new THREE.Data3DTexture(d.cloud, d.cloudN, d.cloudN, d.cloudN);
  cloudTex.format = THREE.RGFormat;
  cloudTex.type = THREE.UnsignedByteType;
  cloudTex.wrapS = cloudTex.wrapT = cloudTex.wrapR = THREE.RepeatWrapping;
  cloudTex.minFilter = cloudTex.magFilter = THREE.LinearFilter;
  cloudTex.unpackAlignment = 1;
  cloudTex.needsUpdate = true;

  const bilinear = (arr, n, stride, ch, x, z) => {
    const m = n - 1;
    const u = (x / TILE) * n - 0.5;
    const v = (z / TILE) * n - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fy = v - j;
    const at = (a, b) => arr[((b & m) * n + (a & m)) * stride + ch];
    return (
      (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) +
      (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
    );
  };

  const rawHeight = (x, z) => bilinear(d.mips[0], d.heightN, 1, 0, x, z);
  const forestAt = (x, z) => bilinear(d.surf, d.surfN, 4, 0, x, z) / 255;

  const snowAt = (x, z) => bilinear(d.surf, d.surfN, 4, 3, x, z) / 255;

  const heightAt = (x, z) => Math.max(WATER, rawHeight(x, z));

  /** True when no ridge stands between two points. */
  const canSee = (a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const steps = Math.min(Math.ceil(Math.hypot(dx, dz) / 70), 120);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (a.y + dy * t < rawHeight(a.x + dx * t, a.z + dz * t)) return false;
    }
    return true;
  };

  return {
    rawHeight,
    canSee,
    townAt: (x, z) => bilinear(d.town, d.surfN, 1, 0, x, z) / 255,
    townTex,
    snowAt,
    forestAt,
    heightTex,
    surfTex,
    noiseTex,
    cloudTex,
    skyTex,
    sunColor: d.sky.sun,
    ambient: d.sky.ambient,
    heightAt,
    sunAt: (x, z) => bilinear(d.surf, d.surfN, 4, 1, x, z) / 255,
  };
}
