import * as THREE from 'three';
import { BURNER, G } from './aero.js';
import { missileMesh } from './jet.js';
import { FIRE, SMOKE } from './particles.js';

const { clamp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();
const COUNT = 14;
const NAVIGATION = 3.6;
const FUSE = 13;
const BLIND_TIME = 0.45;
const DRAG = 1 / 8500;
/** boost: seconds of thrust, push: m/s² of thrust, load: g it can pull at 600 m/s, spoof: how easily flares fool it. */
const KINDS = {
  aam: { boost: 2.6, push: 270, load: 34, life: 13, damage: 100, spoof: 1, size: 1 },
  agm: { boost: 3.5, push: 130, load: 40, life: 18, damage: 160, spoof: 0, size: 1.25 },
  sam: { boost: 4.2, push: 210, load: 25, life: 15, damage: 60, spoof: 0.85, size: 1.7 },
};

const to = new THREE.Vector3();
const spin = new THREE.Vector3();
const turn = new THREE.Vector3();
const side = new THREE.Vector3();
const tail = new THREE.Vector3();
const fire = new THREE.Vector3();

/** Guided missiles. They burn out, slow down in turns and lose a target that hides behind a ridge. */
export class Missiles {
  constructor({ scene, world, particles, audio, onHit, listener }) {
    Object.assign(this, { world, particles, audio, onHit, listener });
    this.list = Array.from({ length: COUNT }, () => {
      const mesh = missileMesh();
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, position: mesh.position, forward: new THREE.Vector3(), velocity: new THREE.Vector3(), last: new THREE.Vector3(), live: false };
    });
  }

  at(target) {
    return this.list.filter((m) => m.live && m.target === target);
  }

  clear() {
    for (const m of this.list) this.end(m);
  }

  end(m) {
    m.live = false;
    m.mesh.visible = false;
  }

  launch(shooter, target, kind = 'aam') {
    const m = this.list.find((x) => !x.live);
    if (!m) return null;
    const spec = KINDS[kind];
    this.side = -(this.side ?? 1);
    m.position.copy(shooter.position);
    if (kind === 'sam') {
      m.position.y += 5;
      m.forward.subVectors(target.position, m.position).normalize().addScaledVector(UP, 0.35).normalize();
      m.speed = 60;
    } else {
      side.crossVectors(shooter.forward, UP).normalize();
      m.position.addScaledVector(side, this.side * 4.2).addScaledVector(UP, -1.2);
      m.forward.copy(shooter.forward);
      m.speed = shooter.velocity.length() + 20;
    }
    Object.assign(m, { spec, target, shooter, team: shooter.team, age: 0, blind: 0, puff: 0, checked: 0, live: true });
    m.last.copy(m.position);
    m.mesh.scale.setScalar(spec.size);
    m.mesh.visible = true;
    this.audio.whoosh(m.position.distanceTo(this.listener.position));
    return m;
  }

  /** Flares work best against a cool engine seen from the side, while the missile is neither too far nor too close. */
  decoy(target, throttle = 0.7) {
    for (const m of this.at(target)) {
      to.subVectors(target.position, m.position);
      const range = to.length();
      const beam = 1 - Math.abs(to.divideScalar(range).dot(target.forward));
      const timing = smoothstep(range, 120, 420) * (1 - smoothstep(range, 1800, 3200));
      const cool = throttle > BURNER ? 0 : 0.25;
      if (Math.random() < m.spec.spoof * timing * (0.4 + cool + 0.35 * beam)) m.target = null;
    }
  }

  update(dt) {
    for (const m of this.list) if (m.live) this.fly(m, dt);
  }

  fly(m, dt) {
    const { spec } = m;
    m.age += dt;
    const burning = m.age < spec.boost;
    m.speed += dt * ((burning ? spec.push : 0) - m.speed * m.speed * DRAG - m.forward.y * G);
    if (m.target && !m.target.alive) m.target = null;
    if (m.target && m.age > 0.3) this.guide(m, dt);
    m.last.copy(m.position);
    m.velocity.copy(m.forward).multiplyScalar(m.speed);
    m.position.addScaledVector(m.velocity, dt);
    m.mesh.lookAt(tail.copy(m.position).sub(m.forward));
    this.trail(m, dt, burning);
    this.impact(m);
  }

  /** Proportional navigation: turns with the rotation of the line of sight, so it flies a collision course. */
  guide(m, dt) {
    const { target } = m;
    m.checked -= dt;
    if (m.checked <= 0) {
      m.checked = 0.15;
      m.blind = this.world.canSee(m.position, target.position) ? 0 : m.blind + 0.15;
    }
    to.subVectors(target.position, m.position);
    const range = Math.max(to.length(), 1);
    to.divideScalar(range);
    if (m.blind > BLIND_TIME || to.dot(m.forward) < 0.1) {
      m.target = null;
      return;
    }
    turn.copy(target.velocity).sub(m.velocity);
    const closing = Math.max(-turn.dot(to), 80);
    spin.crossVectors(to, turn).divideScalar(range);
    turn.crossVectors(spin, to).multiplyScalar(NAVIGATION * closing);
    // Ground targets are hit from above, so the missile clears the last trees.
    if (!target.air) turn.addScaledVector(UP, G + clamp((range - 900) / 300, 0, 3));
    turn.addScaledVector(m.forward, -turn.dot(m.forward));
    const limit = m.spec.load * G * Math.min((m.speed / 600) ** 2, 1.2);
    turn.clampLength(0, limit);
    m.speed -= dt * turn.length() * 0.09;
    m.forward.addScaledVector(turn, dt / Math.max(m.speed, 60)).normalize();
  }

  trail(m, dt, burning) {
    m.puff += m.speed * dt;
    const steps = Math.floor(m.puff / 5);
    m.puff -= steps * 5;
    if (!burning) return;
    for (let i = 0; i < steps; i++) {
      tail.lerpVectors(m.position, m.last, i / steps).addScaledVector(m.forward, -2);
      this.particles.emit(tail, ZERO, { size: 6 * m.spec.size, life: 3.2, kind: SMOKE, shade: 0.95 });
    }
    tail.copy(m.position).addScaledVector(m.forward, -2);
    this.particles.emit(tail, fire.copy(m.forward).multiplyScalar(m.speed * 0.9), { size: 2.2 * m.spec.size, life: 0.09, kind: FIRE, shade: 0.9 });
  }

  impact(m) {
    const hit = this.onHit(m, FUSE);
    const ground = m.position.y < this.world.heightAt(m.position.x, m.position.z);
    const spent = m.age > m.spec.life || (m.age > m.spec.boost && m.speed < 170);
    if (!hit && !ground && !spent) return;
    this.end(m);
    if (!hit && !ground) return;
    this.particles.explode(m.position, hit ? tail.copy(hit.velocity).multiplyScalar(0.3).clone() : ZERO, 0.6 * m.spec.size);
    this.audio.boom(m.position.distanceTo(this.listener.position), 0.6);
  }
}
