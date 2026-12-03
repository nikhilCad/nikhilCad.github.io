import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FILES = {
  fighter: new URL('../models/fighter.glb', import.meta.url).href,
  bomber: new URL('../models/bomber.glb', import.meta.url).href,
  missile: new URL('../models/missile.glb', import.meta.url).href,
};

const templates = {};

export async function loadModels() {
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(FILES).map(async ([key, url]) => {
    const gltf = await loader.loadAsync(url);
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const markers = {};
    scene.traverse((o) => {
      if (o.userData.marker) markers[o.userData.marker] = o.getWorldPosition(new THREE.Vector3());
      if (o.isMesh) o.frustumCulled = true;
    });
    templates[key] = { scene, markers };
  }));
}

// Clone shares geometry; materials named in `tints` are cloned and multiplied by the given colour.
export function instantiate(key, tints = {}) {
  const t = templates[key];
  if (!t) throw new Error(`model not loaded: ${key}`);
  const root = t.scene.clone(true);
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const tint = tints[o.material.name];
    if (!tint) return;
    if (!cache.has(o.material)) {
      const m = o.material.clone();
      m.color.multiply(tint);
      cache.set(o.material, m);
    }
    o.material = cache.get(o.material);
  });
  return { root, markers: t.markers };
}
