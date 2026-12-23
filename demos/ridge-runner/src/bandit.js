import * as THREE from 'three';
import { acceleration } from './aero.js';
import { createJet } from './jet.js';
import { orientation, steer } from './steering.js';

const { clamp, damp, randFloat } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const SIGHT = 9000;
const MEMORY = 7;
const SLOWEST = 125;

export const SKILLS = {
  rookie: { g: 5, aim: 0.984, spread: 0.03, reload: [17, 26], flares: 0.15, reaction: 1.2, hp: 80 },
  regular: { g: 6, aim: 0.986, spread: 0.02, reload: [12, 20], flares: 0.4, reaction: 0.7, hp: 100 },
  veteran: { g: 7.2, aim: 0.988, spread: 0.014, reload: [9, 15], flares: 0.55, reaction: 0.35, hp: 110 },
  ace: { g: 8.6, aim: 0.99, spread: 0.009, reload: [6, 10], flares: 0.7, reaction: 0.1, hp: 260 },
};

const away = new THREE.Vector3();
const right = new THREE.Vector3();
const point = new THREE.Vector3();

/** An enemy fighter. It only knows what it can see: a ridge between it and its prey breaks contact. */
export class Bandit {
  constructor(noiseTex, shared) {
    this.jet = createJet(noiseTex, shared, { hostile: true });
    this.mesh = this.jet.group;
    this.position = this.mesh.position;
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.wish = new THREE.Vector3();
    this.known = new THREE.Vector3();
    this.home = new THREE.Vector3();
    Object.assign(this, { team: 'red', air: true, radius: 10, label: '', free: true });
    this.retire();
  }

  retire() {
    this.alive = false;
    this.mesh.visible = false;
    this.free = true;
  }

  spawn({ position, forward, skill = 'regular', quarry = null, lead = null, label = '', relentless = false, tag = '' }) {
    this.skill = SKILLS[skill];
    const [soon, late] = this.skill.reload;
    Object.assign(this, { alive: true, free: false, hp: this.skill.hp, health: this.skill.hp, quarry, lead, label, relentless, tag });
    Object.assign(this, { speed: 240, throttle: 0.8, g: 1, phase: Math.random() * 10, evade: 0, alarm: 0, smoke: 0, look: 0, memory: relentless ? MEMORY : 0 });
    Object.assign(this, { gunHeat: randFloat(1, 3), missileTimer: randFloat(soon, late) * 0.6, flareTimer: 0, sees: false });
    this.position.copy(position);
    this.home.copy(position);
    this.forward.copy(forward);
    this.velocity.copy(forward).multiplyScalar(this.speed);
    this.up.copy(UP);
    this.mesh.visible = true;
  }

  update(dt, combat) {
    const prey = this.choose(combat);
    this.watch(prey, combat.world, dt);
    this.think(prey, combat, dt);
    this.fly(combat.world, dt);
    if (this.sees && prey.alive) this.attack(prey, combat, dt);
    else this.gunHeat -= dt;
  }

  choose({ flight }) {
    const { quarry } = this;
    if (!quarry?.alive) return flight;
    return flight.alive && this.position.distanceTo(flight.position) < 1500 ? flight : quarry;
  }

  watch(prey, world, dt) {
    this.look -= dt;
    this.memory -= dt;
    if (this.look > 0) return;
    this.look = 0.25;
    this.sees = prey.alive && this.position.distanceTo(prey.position) < SIGHT && world.canSee(this.position, prey.position);
    if (this.sees) this.memory = MEMORY;
    // Ground control passes the position on, so a hunt never ends in empty sky.
    if (this.sees || (this.relentless && this.memory <= 0)) {
      this.known.copy(prey.position);
      this.memory = MEMORY;
    }
  }

  think(prey, combat, dt) {
    const { skill, wish } = this;
    away.subVectors(prey.position, this.position);
    this.range = away.length();
    away.divideScalar(Math.max(this.range, 1));
    this.aim = this.forward.dot(away);
    this.phase += dt;
    this.evade -= dt;
    this.defend(prey, combat, dt);

    if (this.range < 150) wish.copy(away).negate().addScaledVector(UP, 0.5);
    else if (this.evade > 0) this.weave();
    else if (this.speed < 160) wish.copy(this.forward).setY(-0.2);
    else if (this.lead?.alive && this.range > 1500) this.formate();
    else if (this.memory <= 0) this.patrol();
    else if (this.sees) this.pursue(prey);
    else wish.copy(this.known).sub(this.position);
    wish.normalize();
    this.load = this.evade > 0 ? skill.g : skill.g * 0.9;
    const brake = this.range < 600 && this.speed > prey.velocity.length() + 30;
    const push = this.evade > 0 || this.sees ? 1 : 0.7;
    this.throttle = damp(this.throttle, brake ? 0.35 : push, 2, dt);
  }

  defend(prey, combat, dt) {
    const missiles = combat.missiles.at(this);
    const hunted = prey.alive && this.range < 1700 && prey.forward.dot(away) < -0.95;
    this.alarm = missiles.length || hunted ? this.alarm + dt : 0;
    if (this.alarm > this.skill.reaction) this.evade = Math.max(this.evade, 1.6);
    this.flareTimer -= dt;
    if (!missiles.length || this.flareTimer > 0 || this.alarm < this.skill.reaction) return;
    this.flareTimer = 1.6;
    if (Math.random() < this.skill.flares) combat.flares.drop(this, this.throttle);
  }

  weave() {
    right.crossVectors(this.forward, UP).normalize();
    this.wish
      .copy(this.forward)
      .addScaledVector(right, Math.sin(this.phase * 0.8) * 1.3)
      .addScaledVector(UP, Math.sin(this.phase * 1.27) * 0.4 - this.forward.y);
  }

  formate() {
    const { lead } = this;
    right.crossVectors(lead.forward, UP).normalize();
    point.copy(lead.position).addScaledVector(right, 180).addScaledVector(lead.forward, 220);
    this.wish.copy(point).sub(this.position);
  }

  patrol() {
    const a = this.phase * 0.09;
    point.set(this.home.x + Math.cos(a) * 1400, this.home.y, this.home.z + Math.sin(a) * 1400);
    this.wish.copy(point).sub(this.position);
  }

  pursue(prey) {
    const closing = this.speed - prey.velocity.dot(away);
    this.wish
      .copy(prey.velocity)
      .multiplyScalar(clamp(this.range / 900, 0, 2.5))
      .addScaledVector(prey.forward, this.range > 500 ? -180 : 0)
      .add(prey.position)
      .sub(this.position);
    // Too fast to stay behind: trade speed for height instead of flying past.
    if (closing > 70 && this.range < 700 && this.skill.g > 6.5) this.wish.normalize().addScaledVector(UP, 0.7);
  }

  fly(world, dt) {
    steer(this, this.wish, this.load, world, dt);
    this.speed = Math.max(SLOWEST, this.speed + dt * acceleration({ speed: this.speed, g: this.g, throttle: this.throttle, climb: this.forward.y, y: this.position.y }));
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.position.addScaledVector(this.velocity, dt);
    orientation(this.forward, this.up, this.mesh.quaternion);
    this.jet.update({ throttle: this.throttle, g: this.g, pitchInput: clamp(this.g / 8, 0, 1), rollInput: 0 });
  }

  attack(prey, combat, dt) {
    this.gunHeat -= dt;
    this.missileTimer -= dt;
    if (this.range < 1000 && this.aim > this.skill.aim && this.gunHeat < 0.8) {
      if (Math.random() < dt * 22) combat.guns.fire(this, prey, this.skill.spread);
      if (this.gunHeat < 0) this.gunHeat = randFloat(1.8, 3.5);
    }
    const ready = this.missileTimer < 0 && this.range < 3400 && this.range > 600 && this.aim > 0.93;
    if (!ready || combat.missiles.at(prey).length) return;
    this.missileTimer = randFloat(...this.skill.reload);
    combat.launchAt(this, prey, 'aam');
  }
}
