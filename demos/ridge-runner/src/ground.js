import * as THREE from 'three';
import { TILE } from './config.js';

const PX = 512;
const SLOTS = 8;
const COLS = 32;
const CELL = TILE / COLS;
const REACH = 3;
const PARALLEL = 6;
const mod = (a, n) => ((a % n) + n) % n;

/**
 * Sharp aerial photos around the camera. An 8 x 8 window of tiles lives in one wrapping texture,
 * so a world position always maps to the same texel and old tiles are simply overwritten.
 */
export class GroundDetail {
  constructor(renderer, shared) {
    this.renderer = renderer;
    this.slots = Array.from({ length: SLOTS * SLOTS }, () => null);
    this.loading = new Map();
    this.ready = [];
    const n = PX * SLOTS;
    const t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    renderer.initTexture(t);
    t.image.data = null;
    this.texture = t;
    this.radius = shared.uFineRadius;
    shared.uFine.value = t;
  }

  update(p, dt) {
    const cx = Math.floor(p.x / CELL);
    const cz = Math.floor(p.z / CELL);
    let clear = REACH * CELL;
    const missing = [];
    for (let j = -REACH; j <= REACH; j++) {
      for (let i = -REACH; i <= REACH; i++) {
        const x = cx + i;
        const z = cz + j;
        const key = `${x},${z}`;
        if (this.slots[mod(z, SLOTS) * SLOTS + mod(x, SLOTS)] === key) continue;
        const dx = Math.max(x * CELL - p.x, p.x - (x + 1) * CELL, 0);
        const dz = Math.max(z * CELL - p.z, p.z - (z + 1) * CELL, 0);
        const d = Math.hypot(dx, dz);
        clear = Math.min(clear, d);
        if (!this.loading.has(key)) missing.push([d, x, z, key]);
      }
    }
    // Shrinks at once, so a stale tile never shows, and grows back slowly.
    this.radius.value = Math.min(clear, this.radius.value + 900 * dt);
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, x, z, key] of missing.slice(0, PARALLEL - this.loading.size)) this.fetchTile(x, z, key);
    if (this.ready.length) this.upload(this.ready.shift(), cx, cz);
  }

  async fetchTile(x, z, key) {
    this.loading.set(key, true);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}terrain/fine/${mod(x, COLS)}_${mod(z, COLS)}.jpg`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
      this.ready.push({ x, z, key, bitmap });
    } catch {
      // The base photo stays visible; the pause stops a retry on every frame.
      setTimeout(() => this.loading.delete(key), 4000);
    }
  }

  upload({ x, z, key, bitmap }, cx, cz) {
    this.loading.delete(key);
    if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) <= REACH) {
      const gl = this.renderer.getContext();
      const u = mod(x, SLOTS);
      const v = mod(z, SLOTS);
      const { state, properties } = this.renderer;
      state.bindTexture(gl.TEXTURE_2D, properties.get(this.texture).__webglTexture);
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, u * PX, v * PX, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.slots[v * SLOTS + u] = key;
    }
    bitmap.close();
  }
}
