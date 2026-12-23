import * as THREE from 'three';

const { damp, clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const look = new THREE.Vector3();
const up = new THREE.Vector3();
const orbit = new THREE.Quaternion();
const basis = new THREE.Matrix4();
const ORIGIN = new THREE.Vector3();
const orbitEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export const MODES = ['Chase', 'Cinematic', 'Cockpit'];

const SHOTS = [
  { offset: [7, 1.0, -12], fov: 34, drift: [-3, 1.4, 5] },
  { flyby: true, fov: 26 },
  { offset: [-10, 2.8, 7.5], fov: 42, drift: [2, -2.4, -5] },
  { offset: [4.4, -1.4, 10], fov: 48, drift: [-7, 1, 0] },
  { flyby: true, fov: 38 },
  { offset: [-18, 4.5, -3], fov: 30, drift: [0, -3, 14] },
];
const SHOT_LENGTH = 7;

export class CameraRig {
  constructor(camera, flight, world, input, onCut) {
    Object.assign(this, { camera, flight, world, input, onCut });
    this.mode = 0;
    this.lag = flight.quaternion.clone();
    this.time = 0;
    this.shot = -1;
    this.shotTime = Infinity;
    this.anchor = new THREE.Vector3();
    this.head = new THREE.Vector3();
    this.gaze = new THREE.Vector2(-0.13, 0);
    /** Enemy that the view stays on while the padlock is active. */
    this.padlock = null;
    this.turned = new THREE.Quaternion();
  }

  setMode(mode) {
    this.mode = mode % MODES.length;
    this.shotTime = Infinity;
    this.lag.copy(this.flight.quaternion);
    this.onCut();
  }

  update(dt) {
    this.time += dt;
    const { look: free } = this.input;
    if (!free.held) {
      free.yaw = damp(free.yaw, 0, 3, dt);
      free.pitch = damp(free.pitch, 0, 3, dt);
    }
    if (!this.padlock?.alive) this.padlock = null;
    if (this.flight.alive) [this.chase, this.cinematic, this.cockpit][this.mode].call(this, dt);
    else this.wreck(dt);

    const ground = this.world.heightAt(this.camera.position.x, this.camera.position.z) + 4;
    if (this.camera.position.y < ground) this.camera.position.y = ground;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Slow orbit around the crash site. */
  wreck(dt) {
    const { camera, flight } = this;
    this.wreckAngle += dt * 0.22;
    v.set(Math.cos(this.wreckAngle) * 95, 38, Math.sin(this.wreckAngle) * 95).add(flight.position);
    camera.position.lerp(v, 1 - Math.exp(-1.6 * dt));
    camera.up.copy(UP);
    camera.lookAt(flight.position);
    camera.fov = damp(camera.fov, 50, 2, dt);
  }

  startWreck() {
    const { camera, flight } = this;
    this.wreckAngle = Math.atan2(camera.position.z - flight.position.z, camera.position.x - flight.position.x);
  }

  shake(amount) {
    const t = this.time;
    this.camera.position.x += Math.sin(t * 37) * Math.sin(t * 11.3) * amount;
    this.camera.position.y += Math.sin(t * 43 + 1.3) * Math.sin(t * 9.1) * amount;
  }

  chase(dt) {
    const { camera, flight } = this;
    const { look: free, aim, behind } = this.input;
    if (this.padlock) this.lag.slerp(this.facing(v.subVectors(this.padlock.position, flight.position)), 1 - Math.exp(-7 * dt));
    else if (aim) this.lag.slerp(this.facing(v.copy(aim)), 1 - Math.exp(-11 * dt));
    else this.lag.slerp(flight.quaternion, 1 - Math.exp(-4.5 * dt));
    orbit.setFromEuler(orbitEuler.set(free.pitch, free.yaw + (behind ? Math.PI : 0), 0));
    const pull = 12.2 + flight.throttle * 4.5;
    v.set(0, 3.0, pull).applyQuaternion(orbit).applyQuaternion(this.lag);
    camera.position.copy(flight.position).add(v);
    look.set(0, 1.4, -26).applyQuaternion(orbit).applyQuaternion(this.lag).add(flight.position);
    camera.up.copy(up.set(0, 1, 0).applyQuaternion(this.lag).lerp(UP, 0.45).normalize());
    this.shake(0.01 + 0.05 * Math.max(0, flight.throttle - 0.8) + 0.004 * Math.max(0, flight.g - 4) + 0.3 * Math.max(0, flight.alpha - 0.3));
    camera.lookAt(look);
    camera.fov = damp(camera.fov, 54 + flight.speed * 0.035, 2, dt);
  }

  /** Level attitude that looks along `direction`. */
  facing(direction) {
    basis.lookAt(ORIGIN, direction, UP);
    return this.turned.setFromRotationMatrix(basis);
  }

  cinematic(dt) {
    const { camera, flight } = this;
    this.shotTime += dt;
    if (this.shotTime > SHOT_LENGTH) this.nextShot();
    const s = SHOTS[this.shot];
    camera.up.copy(UP);
    camera.fov = s.fov;
    if (s.flyby) {
      camera.position.copy(this.anchor);
      const d = camera.position.distanceTo(flight.position);
      camera.fov = clamp((2 * Math.atan(16 / d) * 180) / Math.PI, 9, 58);
      this.shake(clamp(8 / d, 0, 0.2));
    } else {
      const k = this.shotTime / SHOT_LENGTH;
      this.lag.slerp(flight.quaternion, 1 - Math.exp(-2.2 * dt));
      v.set(...s.offset).addScaledVector(look.set(...s.drift), k).applyQuaternion(this.lag);
      camera.position.copy(flight.position).add(v);
      this.shake(0.015);
    }
    camera.lookAt(flight.position);
  }

  nextShot() {
    const { flight, world } = this;
    this.shot = (this.shot + 1) % SHOTS.length;
    this.shotTime = 0;
    this.lag.copy(flight.quaternion);
    const side = this.shot % 2 ? 1 : -1;
    v.crossVectors(flight.forward, UP).normalize();
    this.anchor
      .copy(flight.position)
      .addScaledVector(flight.forward, flight.speed * 3.2)
      .addScaledVector(v, side * 42);
    this.anchor.y = Math.max(this.anchor.y - 14, world.heightAt(this.anchor.x, this.anchor.z) + 9);
    this.onCut();
  }

  /** Pilot's eye, with the head pushed around by G and roll. */
  cockpit(dt) {
    const { camera, flight } = this;
    const { look: free, behind } = this.input;
    let yaw = free.yaw + (behind ? 2.6 : 0);
    let pitch = free.pitch - 0.13;
    if (this.padlock) {
      v.subVectors(this.padlock.position, flight.position).applyQuaternion(this.turned.copy(flight.quaternion).invert());
      yaw += clamp(Math.atan2(-v.x, -v.z), -2.5, 2.5);
      pitch += clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.6, 1.3);
    }
    this.gaze.x = damp(this.gaze.x, pitch, 9, dt);
    this.gaze.y = damp(this.gaze.y, yaw, 9, dt);
    orbit.setFromEuler(orbitEuler.set(this.gaze.x, this.gaze.y, 0));
    const buffet = 0.0006 + 0.0007 * Math.max(0, flight.g - 4) + 0.02 * Math.max(0, flight.alpha - 0.28) + 0.0008 * flight.throttle;
    look.set(
      -flight.rollInput * 0.018 + Math.sin(this.time * 41) * Math.sin(this.time * 12.7) * buffet,
      -clamp((flight.g - 1) * 0.0055, -0.015, 0.04) + Math.sin(this.time * 47 + 1) * Math.sin(this.time * 9.7) * buffet,
      clamp(flight.throttle - 0.6, -0.4, 0.4) * 0.03,
    );
    this.head.lerp(look, 1 - Math.exp(-7 * dt));
    camera.position.set(0, 0.83, -4.08).add(this.head).applyQuaternion(flight.quaternion).add(flight.position);
    camera.quaternion.copy(flight.quaternion).multiply(orbit);
    camera.fov = 64;
  }
}
