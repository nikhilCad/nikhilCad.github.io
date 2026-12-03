import * as THREE from 'three';
import { buildFighter } from './aircraft.js';
import { clamp, lerp, damp } from './config.js';

const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);
const qTmp = new THREE.Quaternion();
const vTmp = new THREE.Vector3();
const vPrev = new THREE.Vector3();

export const CRUISE = 230;

export class Player {
  constructor(scene, game) {
    this.game = game;
    this.mesh = buildFighter({ withMissiles: true });
    scene.add(this.mesh);
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.rates = { p: 0, r: 0, y: 0 };
    this.hitRadius = 10;
    this.reset(new THREE.Vector3(0, 2800, 12000), 0);
  }

  reset(pos, heading) {
    this.pos.copy(pos);
    this.quat.setFromAxisAngle(AY, heading);
    this.speed = CRUISE;
    this.throttle = 0;
    this.hp = 100;
    this.alive = true;
    this.gLoad = 1;
    this.rates.p = this.rates.r = this.rates.y = 0;
    this.mesh.visible = true;
    this.damageFlash = 0;
    this.syncMesh();
  }

  get damage() {
    return 100 - this.hp;
  }

  applyDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = 1;
    if (this.hp <= 0) this.destroy();
  }

  destroy() {
    this.alive = false;
    this.mesh.visible = false;
    this.game.fx.explosion(this.pos, this.vel, 1.2);
    this.game.audio.explosion(0);
    this.game.mission.onPlayerDown();
  }

  // Autopilot used behind the title screen.
  updateAuto(dt) {
    this.rates.p = 0.05;
    this.rates.r = 0;
    this.integrate(dt, 0.12, 0, 0, 0);
  }

  update(dt, input) {
    if (!this.alive) return;
    const authority = clamp((this.speed - 60) / 170, 0.3, 1.15);
    const highG = input.throttle < -0.3 && input.pitch > 0.3 ? 1.5 : 1;
    const tp = input.pitch * 1.2 * authority * highG;
    const tr = input.roll * 3.0;
    const ty = input.yaw * 0.4;
    this.rates.p += (tp - this.rates.p) * damp(6, dt);
    this.rates.r += (tr - this.rates.r) * damp(8, dt);
    this.rates.y += (ty - this.rates.y) * damp(4, dt);
    this.integrate(dt, this.rates.p, this.rates.r, this.rates.y, input.throttle);
    this.checkGround();
  }

  integrate(dt, p, r, y, throttle) {
    this.quat.multiply(qTmp.setFromAxisAngle(AX, p * dt));
    this.quat.multiply(qTmp.setFromAxisAngle(AZ, -r * dt));
    this.quat.multiply(qTmp.setFromAxisAngle(AY, -y * dt));
    this.quat.normalize();
    this.forward.set(0, 0, -1).applyQuaternion(this.quat);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);

    this.throttle += (throttle - this.throttle) * damp(3, dt);
    const target = throttle >= 0 ? lerp(CRUISE, 390, throttle) : lerp(CRUISE, 110, -throttle);
    const k = target > this.speed ? 0.45 : 0.9;
    this.speed += (target - this.speed) * k * dt;
    this.speed -= 9.81 * this.forward.y * 0.85 * dt;
    this.speed -= Math.abs(p) * this.speed * 0.06 * dt;

    // Stall: below ~95 m/s the nose falls toward the ground.
    if (this.speed < 95) {
      const s = (95 - this.speed) / 40;
      vTmp.set(0, -1, 0).applyQuaternion(qTmp.copy(this.quat).invert());
      const pitchDown = Math.atan2(-vTmp.y, -vTmp.z) > 0 ? -1 : 1;
      this.quat.multiply(qTmp.setFromAxisAngle(AX, pitchDown * s * 0.8 * dt));
    }
    this.speed = clamp(this.speed, 70, 430);
    this.gLoad = 1 + (p * this.speed) / 9.81;

    vPrev.copy(this.pos);
    this.vel.copy(this.forward).multiplyScalar(this.speed);
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y > 14000) this.pos.y = 14000;
    this.prevPos = vPrev;
    this.syncMesh();
  }

  checkGround() {
    const floor = this.game.terrain.floorAt(this.pos.x, this.pos.z);
    if (this.pos.y < floor + 3) {
      this.pos.y = floor + 3;
      this.hp = 0;
      this.destroy();
    }
  }

  syncMesh() {
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.copy(this.quat);
  }

  updateVisuals(dt, time, fx) {
    const u = this.mesh.userData;
    u.flameUniforms.uTime.value = time;
    u.flameUniforms.uPower.value = clamp(0.35 + this.throttle * 0.9, 0.15, 1.3);
    for (const f of u.flames) f.scale.z = 0.5 + Math.max(0, this.throttle) * 1.1;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.5);
    if (!this.alive) return;

    const g = Math.abs(this.gLoad);
    const wet = this.game.inCloud > 0.05;
    if (g > 4.5 || wet) {
      const s = clamp((g - 4.5) / 3, 0, 1) + (wet ? 0.6 : 0);
      for (const tip of u.wingtips) {
        const a = tip.clone().applyQuaternion(this.quat).add(this.pos);
        const b = a.clone().addScaledVector(this.vel, -1 / 60);
        fx.vapor(a, b, Math.min(1, s));
      }
    }
    if (this.hp < 50) {
      const n = u.nozzles[0].clone().applyQuaternion(this.quat).add(this.pos);
      fx.damageSmoke(n, this.vel);
    }
  }
}
