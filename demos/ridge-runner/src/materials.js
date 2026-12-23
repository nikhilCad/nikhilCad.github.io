import * as THREE from 'three';

const LAYERS = ['cliff', 'crag', 'meadow', 'snow'];
const SIZE = 2048;

async function pixels(name) {
  const res = await fetch(`${import.meta.env.BASE_URL}textures/${name}.jpg`);
  if (!res.ok) throw new Error(`Could not load texture ${name}`);
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const ctx = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

function arrayTexture(data, colorSpace, anisotropy) {
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, LAYERS.length);
  t.colorSpace = colorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** Packs each PBR set into two array textures: albedo + height, and normal.xy + roughness + AO. */
export async function loadMaterials() {
  const bytes = SIZE * SIZE * 4;
  const albedo = new Uint8Array(bytes * LAYERS.length);
  const surface = new Uint8Array(bytes * LAYERS.length);
  const means = LAYERS.map(() => new THREE.Vector3());
  await Promise.all(
    LAYERS.map(async (name, l) => {
      const [a, n, arm, h] = await Promise.all(
        ['albedo', 'normal', 'arm', 'height'].map((map) => pixels(`${name}_${map}`)),
      );
      const o = l * bytes;
      const sum = means[l];
      for (let i = 0; i < bytes; i += 256) sum.add({ x: (a[i] / 255) ** 2.2, y: (a[i + 1] / 255) ** 2.2, z: (a[i + 2] / 255) ** 2.2 });
      sum.multiplyScalar(256 / bytes);
      for (let i = 0; i < bytes; i += 4) {
        albedo[o + i] = a[i];
        albedo[o + i + 1] = a[i + 1];
        albedo[o + i + 2] = a[i + 2];
        albedo[o + i + 3] = h[i];
        surface[o + i] = n[i];
        surface[o + i + 1] = n[i + 1];
        surface[o + i + 2] = arm[i + 1];
        surface[o + i + 3] = arm[i];
      }
    }),
  );
  return {
    means,
    albedoTex: arrayTexture(albedo, THREE.SRGBColorSpace, 4),
    surfaceTex: arrayTexture(surface, THREE.NoColorSpace, 1),
  };
}
