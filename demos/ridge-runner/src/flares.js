import * as THREE from 'three';
import { FIRE } from './particles.js';

const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();
const right = new THREE.Vector3();

export class Flares {
  constructor(particles, missiles) {
    Object.assign(this, { particles, missiles, list: [] });
  }

  drop(craft, throttle) {
    right.crossVectors(craft.forward, UP).normalize();
    for (let i = -3; i <= 3; i++) {
      this.list.push({
        position: craft.position.clone(),
        velocity: craft.velocity.clone().multiplyScalar(0.55).addScaledVector(right, i * 16).add(new THREE.Vector3(0, -12, 0)),
        life: 2.6,
      });
    }
    this.missiles.decoy(craft, throttle);
  }

  update(dt) {
    this.list = this.list.filter((f) => {
      f.life -= dt;
      f.velocity.multiplyScalar(Math.exp(-0.9 * dt)).y -= 9 * dt;
      f.position.addScaledVector(f.velocity, dt);
      this.particles.emit(f.position, f.velocity, { size: 3.4, life: 0.12, kind: FIRE, shade: 1 });
      this.particles.emit(f.position, ZERO, { size: 2.2, life: 1.5, shade: 0.95 });
      return f.life > 0;
    });
  }
}
