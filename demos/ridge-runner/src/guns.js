import * as THREE from 'three';
import { FIRE } from './particles.js';

const { randFloatSpread } = THREE.MathUtils;
export const BULLET_SPEED = 1100;
const LIFE = 1.6;
const MAX = 400;
const COLORS = { blue: new THREE.Color(9, 5, 1.6), red: new THREE.Color(2, 8, 2.6) };
const ahead = new THREE.Vector3();

export function leadPoint(shooter, target, out) {
  const t = shooter.position.distanceTo(target.position) / BULLET_SPEED;
  return out.copy(target.velocity).sub(shooter.velocity).multiplyScalar(t).add(target.position);
}

/** Tracer rounds of every gun in the game. */
export class Guns {
  constructor({ scene, particles, onRound }) {
    Object.assign(this, { particles, onRound });
    this.rounds = [];
    this.dummy = new THREE.Object3D();
    this.tracers = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1, 5).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      MAX,
    );
    this.tracers.frustumCulled = false;
    this.tracers.renderOrder = 11;
    this.tracers.count = 0;
    scene.add(this.tracers);
  }

  /** Rounds bend slightly towards the lead point when the aim is already close. */
  fire(shooter, target, spread) {
    if (this.rounds.length >= MAX) return;
    const dir = shooter.forward.clone();
    if (target?.alive) {
      const lead = leadPoint(shooter, target, new THREE.Vector3()).sub(shooter.position).normalize();
      if (lead.dot(dir) > 0.996) dir.copy(lead);
    }
    dir.x += randFloatSpread(spread);
    dir.y += randFloatSpread(spread);
    dir.z += randFloatSpread(spread);
    const position = shooter.position.clone().addScaledVector(shooter.forward, 10);
    if (!shooter.air) position.y += 3;
    this.rounds.push({ position, last: position.clone(), velocity: dir.normalize().multiplyScalar(BULLET_SPEED).add(shooter.velocity), life: LIFE, team: shooter.team, shooter });
    this.particles.emit(position, shooter.velocity, { size: 1.6, life: 0.05, kind: FIRE, shade: 0.5 });
  }

  update(dt) {
    this.rounds = this.rounds.filter((r) => {
      r.last.copy(r.position);
      r.position.addScaledVector(r.velocity, dt);
      r.life -= dt;
      return r.life > 0 && !this.onRound(r);
    });
    this.rounds.forEach((r, i) => {
      this.dummy.position.copy(r.position);
      this.dummy.lookAt(ahead.copy(r.position).add(r.velocity));
      this.dummy.scale.set(0.16, 0.16, 15);
      this.dummy.updateMatrix();
      this.tracers.setMatrixAt(i, this.dummy.matrix);
      this.tracers.setColorAt(i, COLORS[r.team]);
    });
    this.tracers.count = this.rounds.length;
    this.tracers.instanceMatrix.needsUpdate = true;
    if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;
  }
}
