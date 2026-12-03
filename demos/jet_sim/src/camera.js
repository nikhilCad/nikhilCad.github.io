import * as THREE from 'three';
import { clamp, damp } from './config.js';

const OFFSET = new THREE.Vector3(0, 5.5, 27);
const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const vUp = new THREE.Vector3();
const m4 = new THREE.Matrix4();

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.smoothQuat = new THREE.Quaternion();
    this.lookBlend = 0;
    this.shake = 0;
    this.orbit = 0;
    this.fov = camera.fov;
  }

  snap(player) {
    this.smoothQuat.copy(player.quat);
  }

  addShake(a) {
    this.shake = Math.min(1.5, this.shake + a);
  }

  update(dt, player, target, mode, inCloud) {
    const cam = this.camera;
    if (mode === 'title') {
      this.orbit += dt * 0.12;
      vA.set(Math.sin(this.orbit) * 30, 6, Math.cos(this.orbit) * 30).applyQuaternion(player.quat).add(player.pos);
      cam.position.copy(vA);
      cam.up.set(0, 1, 0);
      cam.lookAt(player.pos);
      this.snap(player);
    } else if (!player.alive) {
      this.orbit += dt * 0.2;
      vA.set(Math.sin(this.orbit) * 120, 50, Math.cos(this.orbit) * 120).add(player.pos);
      cam.position.lerp(vA, damp(2, dt));
      cam.up.set(0, 1, 0);
      cam.lookAt(player.pos);
    } else {
      this.followPlayer(dt, player, target);
    }

    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake * this.shake + (inCloud > 0.05 ? 0.04 * inCloud : 0) + Math.max(0, player.throttle) * 0.02;
    if (s > 0) {
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.position.z += (Math.random() - 0.5) * s;
    }

    const targetFov = clamp(66 + (player.speed - 230) * 0.045, 60, 80);
    this.fov += (targetFov - this.fov) * damp(3, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  followPlayer(dt, player, target) {
    const cam = this.camera;
    this.smoothQuat.slerp(player.quat, damp(5, dt));
    const wantLook = target && player.lookTarget ? 1 : 0;
    this.lookBlend += (wantLook - this.lookBlend) * damp(6, dt);

    const off = vA.copy(OFFSET);
    off.z += clamp((player.speed - 230) * 0.02, -2, 4);
    off.applyQuaternion(this.smoothQuat);
    const chasePos = vB.copy(player.pos).add(off);
    const chaseLook = new THREE.Vector3(0, 1.5, -40).applyQuaternion(this.smoothQuat).add(player.pos);
    vUp.set(0, 1, 0).applyQuaternion(this.smoothQuat);

    if (this.lookBlend > 0.01 && target) {
      const dir = target.pos.clone().sub(player.pos).normalize();
      const lookPos = player.pos.clone().addScaledVector(dir, -24).add(new THREE.Vector3(0, 6, 0));
      chasePos.lerp(lookPos, this.lookBlend);
      chaseLook.lerp(target.pos, this.lookBlend);
      vUp.lerp(new THREE.Vector3(0, 1, 0), this.lookBlend).normalize();
    }

    cam.position.copy(chasePos);
    m4.lookAt(chasePos, chaseLook, vUp);
    cam.quaternion.setFromRotationMatrix(m4);
  }
}
