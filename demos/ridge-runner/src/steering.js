import * as THREE from 'three';
import { G, loadLimit } from './aero.js';

const { damp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const LOOKAHEAD = [150, 350, 700, 1200, 1900, 2800];
const CEILING = 2600;
const axis = new THREE.Vector3();
const before = new THREE.Vector3();
const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** Rotates unit vector `from` towards unit vector `to` by at most `max` radians. */
export function turnTowards(from, to, max) {
  const angle = from.angleTo(to);
  if (angle < 1e-4) return;
  axis.crossVectors(from, to);
  if (axis.lengthSq() < 1e-8) axis.set(from.z, 0, -from.x);
  from.applyAxisAngle(axis.normalize(), Math.min(angle, max)).normalize();
}

/** Raises `wish` until it clears the ground ahead. Returns the climb slope that is needed. */
export function clearTerrain(position, forward, wish, world, margin = 90, ceiling = CEILING) {
  const flat = Math.max(Math.hypot(wish.x, wish.z), 0.05);
  let need = -Infinity;
  for (const d of LOOKAHEAD) {
    for (const dir of [forward, wish]) {
      const k = d / Math.max(Math.hypot(dir.x, dir.z), 0.2);
      const h = world.heightAt(position.x + dir.x * k, position.z + dir.z * k);
      need = Math.max(need, (h + margin - position.y) / d);
    }
  }
  if (wish.y / flat < need) wish.setY(need * flat).normalize();
  if (position.y > ceiling) wish.y = Math.min(wish.y, -0.1);
  return need;
}

/** Turns and banks a craft ({ position, forward, up, speed, g }) towards `wish` with at most `load` g. */
export function steer(craft, wish, load, world, dt) {
  const { forward, up, speed } = craft;
  const need = clearTerrain(craft.position, forward, wish, world);
  const rate = (Math.min(load, loadLimit(speed, craft.position.y)) * G) / speed;
  before.copy(forward);
  turnTowards(forward, wish, (rate + (need > forward.y ? 0.35 : 0)) * dt);
  const pull = before.subVectors(forward, before).multiplyScalar(speed / Math.max(dt, 1e-3));
  craft.g = damp(craft.g, Math.min(1 + pull.length() / G, 9), 4, dt);
  up.lerp(pull.addScaledVector(UP, 14).normalize(), 1 - Math.exp(-3.2 * dt)).normalize();
}

export function orientation(forward, up, out) {
  x.crossVectors(forward, up).normalize();
  y.crossVectors(x, forward);
  return out.setFromRotationMatrix(basis.makeBasis(x, y, z.copy(forward).negate()));
}
