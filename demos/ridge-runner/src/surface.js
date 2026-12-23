import * as THREE from 'three';
import { assemble, box, tube } from './props.js';

const { clamp, damp, randFloat } = THREE.MathUtils;
const OLIVE = [0.075, 0.085, 0.045];
const DARK = [0.03, 0.032, 0.03];
const SAND = [0.20, 0.17, 0.11];
const GREY = [0.30, 0.31, 0.32];
const WHITE = [0.62, 0.64, 0.66];
const STILL = new THREE.Vector3();

const wheels = (n, gap, w) => Array.from({ length: n * 2 }, (_, i) => [box(0.4, 1.1, 1.1, (i % 2 ? 1 : -1) * w, 0.55, (Math.floor(i / 2) - (n - 1) / 2) * gap), DARK]);

/** [hull, turning part] of each vehicle. The turning part follows its target. */
const SHAPES = {
  radar: () => [
    assemble([[box(3, 1.6, 8, 0, 1.8), OLIVE], [box(2.8, 1.8, 2, 0, 2.4, -4.6), OLIVE], ...wheels(4, 2, 1.4), [box(1, 3, 1, 0, 4), DARK]]),
    assemble([[box(8, 4.2, 0.5, 0, 7.4, -0.5), SAND], [box(8.2, 0.25, 0.7, 0, 9.4, -0.5), DARK], [box(0.5, 4, 0.8, 0, 6.6), DARK]]),
  ],
  sam: () => [
    assemble([[box(3.2, 1.5, 8.4, 0, 1.7), OLIVE], [box(3, 1.7, 2, 0, 2.5, -4.8), OLIVE], ...wheels(4, 2, 1.5)]),
    assemble([[box(2, 1, 2, 0, 3), DARK], ...[-1.1, -0.37, 0.37, 1.1].map((x) => [tube(0.32, 6, 0, 0, 0).rotateX(0.55).translate(x, 4.6, 0), WHITE])]),
  ],
  flak: () => [
    assemble([[box(3, 1.4, 6, 0, 1.5), OLIVE], ...wheels(4, 1.5, 1.6)]),
    assemble([[box(2.6, 1.3, 2.8, 0, 2.9), OLIVE], [tube(0.1, 3.6, -0.8, 3.1, -2.8), DARK], [tube(0.1, 3.6, 0.8, 3.1, -2.8), DARK]]),
  ],
  truck: () => [
    assemble([[box(2.6, 2.2, 5, 0, 2.3, 1.2), SAND], [box(2.5, 2, 1.9, 0, 2, -2.5), OLIVE], [box(2.3, 0.8, 0.1, 0, 2.5, -3.46), DARK], ...wheels(3, 2.4, 1.2)]),
  ],
  bunker: () => [
    assemble([[box(26, 9, 18, 0, 3), GREY], [box(28, 1.2, 20, 0, 8), WHITE], [box(6, 5, 0.6, 0, 2.5, -9.2), DARK], [tube(2.2, 8, 8, 11, 4).translate(0, 0, 0), WHITE], [box(0.4, 14, 0.4, -9, 14, 5), DARK]]),
  ],
};
const SPECS = {
  radar: { hp: 90, radius: 9, label: 'RADAR', reach: 9000 },
  sam: { hp: 70, radius: 8, label: 'SAM', reach: 6500 },
  flak: { hp: 60, radius: 7, label: 'AAA', reach: 1900 },
  truck: { hp: 35, radius: 7, label: 'TRUCK', reach: 0 },
  bunker: { hp: 300, radius: 18, label: 'CONTROL', reach: 0 },
};
const shapes = new Map();
const eye = new THREE.Vector3();
const lead = new THREE.Vector3();

/** Vehicles and buildings on the ground: radars, missile launchers, flak, trucks and bunkers. */
export class Surface {
  constructor(kind, { at, material, world, tag = '', route = null, start = 0, speed = 14, yaw = 0, label }) {
    Object.assign(this, SPECS[kind], { kind, world, tag, route, speed, travelled: start, team: 'red', air: false, alive: true });
    if (label) this.label = label;
    this.health = this.hp;
    if (!shapes.has(kind)) shapes.set(kind, SHAPES[kind]());
    const [hull, turret] = shapes.get(kind);
    this.mesh = new THREE.Group();
    this.mesh.add(new THREE.Mesh(hull, material));
    if (turret) {
      this.turret = new THREE.Mesh(turret, material);
      this.mesh.add(this.turret);
    }
    this.position = this.mesh.position;
    this.mesh.rotation.y = yaw;
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.look = Math.random() * 0.3;
    this.track = 0;
    this.wait = randFloat(0, 2);
    if (route) this.drive(0);
    else this.position.set(at[0], world.heightAt(...at), at[1]);
  }

  retire() {
    this.alive = false;
    this.mesh.removeFromParent();
  }

  update(dt, combat) {
    if (this.route) this.drive(dt);
    if (!this.reach) return;
    const { flight } = combat;
    eye.copy(this.position);
    eye.y += 9;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.2;
      this.sees = flight.alive && eye.distanceTo(flight.position) < this.reach && this.world.canSee(eye, flight.position);
    }
    this.track = clamp(this.track + (this.sees ? dt / 3.2 : -dt / 2), 0, 1);
    if (this.kind !== 'flak') combat.painted = Math.max(combat.painted, this.track);
    if (this.kind === 'radar') this.turret.rotation.y += dt * 1.3;
    else if (this.sees) this.turret.rotation.y = damp(this.turret.rotation.y, Math.atan2(eye.x - flight.position.x, eye.z - flight.position.z) - this.mesh.rotation.y, 3, dt);
    this.wait -= dt;
    if (this.kind === 'sam' && this.track === 1 && this.wait < 0 && combat.missiles.at(flight).length < 2) {
      this.wait = randFloat(7, 11);
      combat.launchAt(this, flight, 'sam');
    }
    if (this.kind === 'flak' && this.track > 0.3 && this.sees) this.shoot(flight, combat, dt);
  }

  shoot(flight, combat, dt) {
    if (this.wait < -1.6) this.wait = randFloat(0.8, 1.8);
    if (this.wait > 0 || Math.random() > dt * 14) return;
    const t = eye.distanceTo(flight.position) / 1100;
    this.forward.copy(lead.copy(flight.velocity).multiplyScalar(t).add(flight.position)).sub(eye).normalize();
    combat.guns.fire(this, null, 0.035);
  }

  /** Follows the road, and stops at its end. */
  drive(dt) {
    this.travelled += this.speed * dt;
    let left = this.travelled;
    for (let i = 1; i < this.route.length; i++) {
      const [a, b] = [this.route[i - 1], this.route[i]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const step = Math.hypot(dx, dz);
      if (left <= step) {
        const t = left / step;
        this.place(a[0] + dx * t, a[1] + dz * t, dx / step, dz / step);
        return;
      }
      left -= step;
    }
    this.arrived = true;
    this.velocity.copy(STILL);
  }

  place(x, z, dx, dz) {
    const y = this.world.heightAt(x, z);
    const slope = this.world.heightAt(x + dx * 4, z + dz * 4) - this.world.heightAt(x - dx * 4, z - dz * 4);
    this.position.set(x, y + 0.3, z);
    this.forward.set(dx, 0, dz);
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.mesh.rotation.set(Math.atan(slope / 8), Math.atan2(-dx, -dz), 0, 'YXZ');
  }
}

const TRANSPORT = () => {
  const props = [-9, -4.5, 4.5, 9].flatMap((x) => [[tube(0.65, 4, x, 1.2, -3.2, 0.5), GREY], [box(4.2, 0.16, 0.12, x, 1.2, -5.3), DARK], [box(0.16, 4.2, 0.12, x, 1.2, -5.3), DARK]]);
  return assemble([
    [tube(2.1, 20, 0, 0, 0), GREY], [tube(0.8, 5, 0, 0, -12.4, 2.1), GREY], [tube(2.1, 9, 0, 0.8, 14.2, 0.7), GREY],
    [box(38, 0.45, 4, 0, 2.1, -1.5), GREY], [box(15, 0.3, 2.6, 0, 1.9, 17), GREY], [box(0.35, 6.4, 3.6, 0, 4.6, 16.6), GREY],
    [box(2.9, 0.8, 1.2, 0, 1.35, -11.4), DARK], [box(38.2, 0.5, 0.5, 0, 2.1, 0.4), WHITE], ...props,
  ]);
};

/** Friendly four-engine transport that flies through a list of [x, z, height above ground]. */
export class Transport {
  constructor({ material, world, path, tag = '', label = 'ATLAS' }) {
    Object.assign(this, { world, path, tag, label, team: 'blue', air: true, alive: true, hp: 260, health: 260, radius: 17, speed: 135, leg: 1 });
    this.mesh = new THREE.Mesh(TRANSPORT(), material);
    this.position = this.mesh.position;
    this.velocity = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.goal = new THREE.Vector3();
    this.point(0, this.position);
    this.forward = this.point(1, new THREE.Vector3()).sub(this.position).normalize();
  }

  point(i, out) {
    const [x, z, above] = this.path[i];
    return out.set(x, this.world.heightAt(x, z) + above, z);
  }

  retire() {
    this.alive = false;
    this.mesh.removeFromParent();
  }

  update(dt) {
    this.point(this.leg, this.goal).sub(this.position);
    if (this.goal.length() < 500) {
      if (this.leg < this.path.length - 1) this.leg += 1;
      else this.arrived = true;
    }
    const floor = this.world.heightAt(this.position.x + this.forward.x * 900, this.position.z + this.forward.z * 900) + 160;
    this.goal.normalize();
    if (this.position.y < floor) this.goal.y = Math.max(this.goal.y, 0.22);
    const before = Math.atan2(this.forward.x, this.forward.z);
    this.forward.lerp(this.goal, 1 - Math.exp(-0.45 * dt)).normalize();
    const turned = Math.atan2(Math.sin(Math.atan2(this.forward.x, this.forward.z) - before), Math.cos(Math.atan2(this.forward.x, this.forward.z) - before)) / Math.max(dt, 1e-3);
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.position.addScaledVector(this.velocity, dt);
    this.bank = damp(this.bank ?? 0, clamp(turned * 9, -0.6, 0.6), 1.5, dt);
    this.mesh.rotation.set(Math.asin(this.forward.y), Math.atan2(-this.forward.x, -this.forward.z), this.bank, 'YXZ');
  }
}
