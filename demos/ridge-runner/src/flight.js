import * as THREE from 'three';
import { acceleration, alphaFor, G, loadLimit, MAX_G, wingLimit } from './aero.js';
import { TILE } from './config.js';
import { clearTerrain } from './steering.js';

const { clamp, damp, smoothstep, lerp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const dq = new THREE.Quaternion();
const HULL = [
  [0, 0, -8],
  [0, 0, 5.8],
  [0, -1.3, 0],
  [4.9, 0, 1.5],
  [-4.9, 0, 1.5],
].map((p) => new THREE.Vector3(...p));
const probe = new THREE.Vector3();
const course = new THREE.Vector3();
const want = new THREE.Vector3();
// First flight: over Wilderswil, looking up the Lauterbrunnen valley at the Jungfrau.
const START = { at: [11200, 9300], y: 900, to: [17300, 21900] };
// The map repeats, and its first 4 km are a cross-fade that looks less natural.
const SEAM = 4500;
const PUSH = 3;
const ROLL_RATE = 3.4;
const CRUISE = 0.6;
const SLOWEST = 45;
const HIGHEST = 9000;

export class Flight {
  constructor(world) {
    this.world = world;
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    /** Attitude of the flight path: -z along the velocity, +y along the lift. The nose sits alpha above it. */
    this.path = new THREE.Quaternion();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.velocity = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.right = new THREE.Vector3(1, 0, 0);
    this.wish = new THREE.Vector3();
    this.hunt = null;
    this.auto = false;
    this.spawn(START);
  }

  /** `start` is { at: [x, z], y, to: [x, z], speed }. Without it the flight starts low in a valley with high walls. */
  spawn(start) {
    Object.assign(this, { alive: true, speed: start?.speed ?? 240, throttle: CRUISE, g: 1, alpha: 0, slip: 0, rollRate: 0, brake: 0 });
    Object.assign(this, { pitchInput: 0, rollInput: 0, strain: 0, steer: 0, replan: 0, hunt: null });
    if (start) {
      const [x, z] = start.at;
      this.position.set(x, start.y ?? this.world.heightAt(x, z) + (start.above ?? 300), z);
      this.path.setFromEuler(euler.set(0, Math.atan2(x - start.to[0], z - start.to[1]), 0));
    } else this.spawnInValley();
    this.pose();
  }

  spawnInValley() {
    const seed = Math.random();
    let best = -Infinity;
    for (let i = 0; i < 900; i++) {
      const x = SEAM + ((i * 0.754877666 + seed) % 1) * (TILE - SEAM);
      const z = SEAM + ((i * 0.569840291) % 1) * (TILE - SEAM);
      const h = this.world.heightAt(x, z);
      const near = [];
      for (let a = 0; a < 8; a++) {
        const t = (a / 8) * Math.PI * 2;
        near.push(this.world.heightAt(x + Math.cos(t) * 1600, z + Math.sin(t) * 1600));
      }
      const score = Math.max(...near) - h * 1.4 - Math.min(...near) * 0.6 + this.world.sunAt(x, z) * 250;
      if (score > best) {
        best = score;
        this.position.set(x, h + 320, z);
      }
    }
    let low = Infinity;
    for (let a = 0; a < 32; a++) {
      const yaw = (a / 32) * Math.PI * 2;
      const c = this.pathCost(yaw);
      if (c < low) {
        low = c;
        this.path.setFromEuler(euler.set(0, yaw, 0));
      }
    }
  }

  pathCost(yaw) {
    const dx = -Math.sin(yaw);
    const dz = -Math.cos(yaw);
    let cost = 0;
    for (let d = 500; d <= 5000; d += 300) {
      const h = this.world.heightAt(this.position.x + dx * d, this.position.z + dz * d);
      cost += h * (1.25 - d / 6000);
    }
    return cost / 16;
  }

  update(dt, controls) {
    if (!this.alive) return;
    this.brake = damp(this.brake, 0, 4, dt);
    if (this.auto) this.pilot(dt);
    else this.manual(controls, dt);

    this.speed = Math.max(SLOWEST, this.speed + dt * acceleration({
      speed: this.speed, g: this.g, throttle: this.throttle, climb: course.set(0, 0, -1).applyQuaternion(this.path).y, y: this.position.y, brake: this.brake,
    }));
    this.pose();
    this.position.addScaledVector(this.velocity, dt);
    if (this.auto) this.guardTerrain(dt);
    this.position.y = Math.min(this.position.y, HIGHEST);
    // Vision greys out after a few seconds of heavy load and comes back when the pilot eases off.
    const heavy = Math.max(0, this.g - 6.8) / 2.2;
    this.strain = clamp(this.strain + dt * (heavy > 0 ? heavy * 0.24 : -0.45), 0, 1);
  }

  /** Derives nose, lift and velocity from the flight path. */
  pose() {
    this.alpha = alphaFor(this.g, this.speed, this.position.y);
    this.quaternion.copy(this.path).multiply(dq.setFromEuler(euler.set(this.alpha, this.slip, 0)));
    this.forward.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(this.path);
    this.right.set(1, 0, 0).applyQuaternion(this.path);
    this.velocity.set(0, 0, -1).applyQuaternion(this.path).multiplyScalar(this.speed);
  }

  manual(c, dt) {
    if (c.throttle !== null) this.throttle = damp(this.throttle, c.throttle, 8, dt);
    this.throttle = clamp(this.throttle + c.throttleRate * 0.55 * dt, 0, 1);
    if (c.throttleRate < 0 && this.throttle < 0.02) this.brake = 1;
    if (c.aim && !c.pitch && !c.roll) {
      const { load, roll } = this.aimAt(c.aim);
      this.fly(dt, load, roll, c.yaw);
      return;
    }
    const hold = this.holdLoad();
    const load = hold + (c.pitch > 0 ? c.pitch * (MAX_G - hold) : c.pitch * (hold + PUSH));
    this.fly(dt, load, c.roll, c.yaw);
  }

  /** Load that keeps the climb angle. Beyond 60 degrees of bank the pilot has to pull. */
  holdLoad() {
    const flat = Math.hypot(this.velocity.x, this.velocity.z) / Math.max(this.speed, 1);
    const bank = this.up.y / Math.max(flat, 0.05);
    return lerp(this.up.y, flat / Math.max(bank, 0.5), smoothstep(bank, 0.25, 0.6));
  }

  /** Load and roll that bring the nose onto `wish`, by banking into the turn like a pilot does. */
  aimAt(wish) {
    const angle = this.forward.angleTo(wish);
    want.copy(wish).addScaledVector(this.forward, -wish.dot(this.forward));
    if (want.lengthSq() < 1e-8) want.copy(this.up);
    want.normalize().multiplyScalar(Math.min(angle * 1.9, 1.2) * this.speed);
    want.y += G;
    let across = want.dot(this.right);
    const along = want.dot(this.up);
    const load = Math.hypot(across, along) / G;
    // A small correction downwards is a push, not half a roll.
    if (along < 0 && load < 2.2) across = -this.right.y * G;
    const error = along < 0 && load < 2.2 ? Math.atan2(across, G) : Math.atan2(across, along);
    return { load: clamp(along / G, -1.5, MAX_G), roll: clamp(-error * 1.5, -1, 1) };
  }

  /** Moves the flight path under lift and gravity. `load` is in g, `roll` and `yaw` are stick positions. */
  fly(dt, load, roll, yaw) {
    const limit = loadLimit(this.speed, this.position.y);
    this.g = damp(this.g, clamp(load, -Math.min(PUSH, limit), limit), 5.5, dt);
    const agility = clamp(this.speed / 210, 0.35, 1) * (1 - 0.45 * Math.max(0, this.g / MAX_G));
    this.rollRate = damp(this.rollRate, roll * ROLL_RATE * agility, 7, dt);
    this.slip = damp(this.slip, yaw * 0.06, 3, dt);
    const lift = ((this.g - this.up.y) * G) / this.speed;
    const drop = (this.right.y * G) / this.speed;
    this.path.multiply(dq.setFromEuler(euler.set(lift * dt, (drop + this.slip * 1.4) * dt, this.rollRate * dt))).normalize();
    this.pitchInput = damp(this.pitchInput, clamp((this.g - 1) / 6, -1, 1), 6, dt);
    this.rollInput = damp(this.rollInput, roll, 6, dt);
  }

  /** Autopilot: follows the target if there is one, otherwise the valleys. */
  pilot(dt) {
    const prey = this.hunt?.alive ? this.hunt : null;
    if (prey) {
      const t = this.position.distanceTo(prey.position) / 1100;
      this.wish.copy(prey.velocity).sub(this.velocity).multiplyScalar(t).add(prey.position).sub(this.position).normalize();
    } else this.followValley(dt);
    clearTerrain(this.position, this.forward, this.wish, this.world, 190, 3600);
    const { load, roll } = this.aimAt(this.wish);
    this.fly(dt, load, roll, 0);
    this.throttle = damp(this.throttle, clamp(0.6 + (245 - this.speed) * 0.03, 0.15, 1), 2, dt);
  }

  followValley(dt) {
    const yaw = Math.atan2(-this.velocity.x, -this.velocity.z);
    this.replan -= dt;
    if (this.replan <= 0) {
      this.replan = 0.2;
      let best = Infinity;
      for (let i = -10; i <= 10; i++) {
        const off = i * 0.115;
        const c = this.pathCost(yaw + off) + Math.abs(off) * 95 + Math.abs(off - this.steer) * 45;
        if (c < best) {
          best = c;
          this.steer = off;
        }
      }
    }
    const heading = yaw + this.steer * 0.5;
    this.wish.set(-Math.sin(heading), -0.08, -Math.cos(heading)).normalize();
  }

  /** Last resort of the autopilot: lifts the jet over ground that it cannot out-climb. */
  guardTerrain(dt) {
    const p = this.position;
    const floor = this.world.heightAt(p.x, p.z) + 32;
    if (p.y > floor) return;
    p.y = Math.max(damp(p.y, floor, 5, dt), floor - 20);
    course.crossVectors(this.velocity, UP).normalize();
    this.path.premultiply(dq.setFromAxisAngle(course, 0.9 * dt)).normalize();
  }

  /** Tests the nose, tail, belly and both wingtips against the ground. */
  touchesTerrain() {
    return HULL.some((h) => {
      probe.copy(h).applyQuaternion(this.quaternion).add(this.position);
      return probe.y < this.world.heightAt(probe.x, probe.z);
    });
  }

  get heading() {
    return ((Math.atan2(this.forward.x, -this.forward.z) * 180) / Math.PI + 360) % 360;
  }

  get stalled() {
    return wingLimit(this.speed, this.position.y) < 1.25;
  }
}
