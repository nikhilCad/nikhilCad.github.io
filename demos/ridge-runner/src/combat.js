import * as THREE from 'three';
import { Bandit } from './bandit.js';
import { Flares } from './flares.js';
import { Guns, leadPoint } from './guns.js';
import { Missiles } from './missiles.js';
import { SPARK } from './particles.js';
import { propMaterial } from './props.js';
import { Surface, Transport } from './surface.js';

const { clamp, randFloatSpread } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const GUN_INTERVAL = 0.028;
const MAX_JETS = 6;
const RELOAD = 6;
const FLARE_RELOAD = 9;
const LOCK_RANGE = { air: 4000, ground: 5500 };
const LOCK_COS = Math.cos((24 * Math.PI) / 180);
export const LOCK_TIME = 0.9;
const DEAD_TIME = 4.5;
export const LOADOUTS = {
  fighter: { label: 'Air superiority', aam: 6, agm: 0, rounds: 600, flares: 4 },
  mixed: { label: 'Multirole', aam: 4, agm: 2, rounds: 600, flares: 4 },
  strike: { label: 'Strike', aam: 2, agm: 4, rounds: 600, flares: 5 },
  heavy: { label: 'Long patrol', aam: 6, agm: 4, rounds: 1000, flares: 8 },
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

/** Squared distance from point p to segment s-e. */
function segmentDistanceSq(p, s, e) {
  const d = c.subVectors(e, s);
  const t = clamp(((p.x - s.x) * d.x + (p.y - s.y) * d.y + (p.z - s.z) * d.z) / Math.max(d.lengthSq(), 1e-6), 0, 1);
  return d.multiplyScalar(t).add(s).distanceToSquared(p);
}

/** Everything that flies, drives, shoots and explodes. The director (free flight or a mission) decides what appears. */
export class Combat {
  constructor({ scene, shared, world, flight, input, particles, audio }) {
    Object.assign(this, { scene, world, flight, input, particles, audio });
    Object.assign(flight, { team: 'blue', air: true, radius: 6 });
    this.jets = Array.from({ length: MAX_JETS }, () => new Bandit(shared.uNoise.value, shared));
    scene.add(...this.jets.map((e) => e.mesh));
    this.material = propMaterial(shared);
    this.units = [];
    this.missiles = new Missiles({ scene, world, particles, audio, listener: flight, onHit: (m, fuse) => this.missileHit(m, fuse) });
    this.guns = new Guns({ scene, particles, onRound: (r) => this.roundHit(r) });
    this.flares = new Flares(particles, this.missiles);
    this.director = null;
    this.loadout = 'fighter';
    this.message = { text: '', until: 0 };
    this.clock = 0;
    this.reset();
    input.on('missile', () => this.launchPlayerMissile());
    input.on('flares', () => this.dropFlares());
    input.on('target', () => this.cycleTarget());
    input.on('restart', () => {
      if (!flight.alive) this.dead = 0;
    });
  }

  /** Shows one of everything for a frame, so that no shader has to be compiled in the middle of a fight. */
  rehearse(camera) {
    const spot = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(60).add(camera.position);
    const extras = [...this.jets.map((e) => e.mesh), ...this.missiles.list.map((m) => m.mesh)];
    for (const mesh of extras) {
      mesh.position.copy(spot);
      mesh.visible = true;
    }
    this.addSurface('truck', { at: [spot.x, spot.z] }).mesh.position.copy(spot);
    this.particles.explode(spot, new THREE.Vector3(), 0.1);
    return () => {
      for (const mesh of extras) mesh.visible = false;
      this.reset();
    };
  }

  /** Clears the sky and rearms, for a new flight or a retry. */
  reset() {
    for (const u of this.units) u.retire();
    this.units = [];
    this.missiles.clear();
    this.guns.rounds = [];
    this.flares.list = [];
    Object.assign(this, { score: 0, wave: 0, target: null, lock: 0, gunTimer: 0, painted: 0, hurt: -9, hitMark: -9, looked: 0, dead: DEAD_TIME });
    this.message.until = 0;
    this.rearm();
  }

  rearm() {
    const { aam, agm, rounds, flares } = LOADOUTS[this.loadout];
    Object.assign(this, { hp: 100, aam, agm, rounds, flareCount: flares, reload: 0, flareReload: 0, autoMissile: 5 });
    this.onArm?.();
  }

  say(text, seconds = 2) {
    this.message = { text, until: this.clock + seconds };
  }

  /** Living enemies, in the air and on the ground. */
  get living() {
    return this.units.filter((u) => u.alive && u.team === 'red');
  }

  get friends() {
    return this.units.filter((u) => u.alive && u.team === 'blue');
  }

  get incoming() {
    return this.missiles.at(this.flight).length > 0;
  }

  get ammo() {
    return this.ground ? this.agm : this.aam;
  }

  get ground() {
    return Boolean(this.target && !this.target.air);
  }

  get locked() {
    return this.lock === LOCK_TIME;
  }

  /** Fighters in pairs. `at` is [x, z]; `to` is what they fly towards at first. */
  addJets(count, { at, above = 500, y, to, spacing = 220, ...rest }) {
    const heading = new THREE.Vector3(to[0] - at[0], 0, to[1] - at[1]).normalize();
    const right = new THREE.Vector3().crossVectors(heading, UP);
    const made = [];
    for (let i = 0; i < count; i++) {
      const jet = this.jets.find((j) => j.free);
      if (!jet) break;
      const p = new THREE.Vector3(at[0], 0, at[1]).addScaledVector(right, (i - (count - 1) / 2) * spacing).addScaledVector(heading, -(i % 2) * 120);
      p.y = Math.max(y ?? 0, this.world.heightAt(p.x, p.z) + above);
      jet.spawn({ position: p, forward: heading.clone(), lead: i % 2 ? made[i - 1] : null, ...rest });
      made.push(jet);
      this.units.push(jet);
    }
    return made;
  }

  addSurface(kind, options) {
    return this.add(new Surface(kind, { ...options, material: this.material, world: this.world }));
  }

  addTransport(options) {
    return this.add(new Transport({ ...options, material: this.material, world: this.world }));
  }

  add(unit) {
    this.scene.add(unit.mesh);
    this.units.push(unit);
    return unit;
  }

  update(dt) {
    this.clock += dt;
    this.painted = 0;
    this.director?.update(dt);
    for (const u of this.units) if (u.alive) this.updateUnit(u, dt);
    this.units = this.units.filter((u) => u.alive);
    this.updateLock(dt);
    this.updateWeapons(dt);
    this.guns.update(dt);
    this.missiles.update(dt);
    this.flares.update(dt);
    this.updatePlayer(dt);
  }

  updateUnit(u, dt) {
    u.update(dt, this);
    if (u.air && u.position.y < this.world.heightAt(u.position.x, u.position.z) + 4) this.destroy(u);
    if (!u.alive || !u.air || u.hp > u.health * 0.6) return;
    u.smoke = (u.smoke ?? 0) - dt;
    if (u.smoke > 0) return;
    u.smoke = 0.03;
    this.particles.emit(u.position, a.copy(u.velocity).multiplyScalar(0.12), { size: 5, life: 2.4, shade: 0.12 });
  }

  updateLock(dt) {
    const { flight } = this;
    if (!flight.alive || !this.target?.alive) {
      this.target = flight.alive ? this.bestTarget() : null;
      this.lock = 0;
    }
    if (!this.target) return;
    this.looked -= dt;
    if (this.looked <= 0) {
      this.looked = 0.2;
      this.visible = this.world.canSee(flight.position, a.copy(this.target.position).setY(this.target.position.y + 5));
    }
    const to = a.subVectors(this.target.position, flight.position);
    const dist = to.length();
    const reach = this.target.air ? LOCK_RANGE.air : LOCK_RANGE.ground;
    const inCone = this.visible && dist < reach && to.divideScalar(dist).dot(flight.forward) > LOCK_COS;
    const was = this.lock;
    this.lock = clamp(this.lock + (inCone ? dt : -dt * 2), 0, LOCK_TIME);
    if (was < LOCK_TIME && this.lock === LOCK_TIME) this.audio.beep(1500, 0.18);
    if (!inCone && flight.auto && this.lock === 0) this.target = this.bestTarget();
  }

  bestTarget() {
    const { flight } = this;
    const cost = (e) => {
      const to = a.subVectors(e.position, flight.position);
      const d = to.length();
      return d * (1.6 - to.dot(flight.forward) / d);
    };
    return this.living.reduce((best, e) => (!best || cost(e) < cost(best) ? e : best), null);
  }

  cycleTarget() {
    const list = this.living;
    if (!list.length) return;
    this.target = list[(list.indexOf(this.target) + 1) % list.length];
    this.lock = 0;
    this.looked = 0;
  }

  updateWeapons(dt) {
    const { flight } = this;
    this.gunTimer = Math.max(this.gunTimer - dt, -dt);
    this.resupply(dt);
    if (!flight.alive) return;
    const trigger = this.input.fire || (flight.auto && this.autoFight(dt));
    if (!trigger || this.rounds <= 0) return;
    while (this.gunTimer <= 0 && this.rounds > 0) {
      this.gunTimer += GUN_INTERVAL;
      this.rounds -= 1;
      this.guns.fire(flight, this.target, 0.0035);
    }
    this.audio.gun();
  }

  /** Free flight hands out new weapons over time. In a mission only the flares come back. */
  resupply(dt) {
    const full = LOADOUTS[this.loadout];
    if (this.flareCount < full.flares && (this.flareReload += dt) > FLARE_RELOAD) {
      this.flareReload = 0;
      this.flareCount += 1;
    }
    if (!this.director?.endless) return;
    this.rounds = Math.min(full.rounds, this.rounds + dt * 12);
    if (this.aam >= full.aam || (this.reload += dt) < RELOAD) return;
    this.reload = 0;
    this.aam += 1;
    this.onArm?.();
  }

  /** The autopilot fights only in free flight. In a mission it just flies. */
  autoFight(dt) {
    if (!this.target || !this.director?.endless) return false;
    const { flight } = this;
    this.autoMissile -= dt;
    if (this.autoMissile < 0 && this.locked) {
      this.autoMissile = 4;
      this.launchPlayerMissile();
    }
    if (this.incoming && Math.random() < dt * 0.6) this.dropFlares();
    const lead = leadPoint(flight, this.target, new THREE.Vector3()).sub(flight.position);
    return lead.length() < 1300 && lead.normalize().dot(flight.forward) > 0.985;
  }

  launchPlayerMissile() {
    if (!this.flight.alive) return;
    const kind = this.ground ? 'agm' : 'aam';
    if (!this[kind]) {
      this.say(this.ground ? 'NO GROUND MISSILES: USE GUN' : 'NO MISSILES', 1.2);
      return;
    }
    if (kind === 'agm' && !this.locked) {
      this.say('NO LOCK', 1);
      return;
    }
    if (!this.missiles.launch(this.flight, this.locked ? this.target : null, kind)) return;
    this[kind] -= 1;
    this.reload = 0;
    this.onArm?.();
  }

  launchAt(shooter, target, kind) {
    if (!this.missiles.launch(shooter, target, kind)) return;
    if (target !== this.flight) return;
    this.say('MISSILE', 2);
    this.audio.warn('missile');
  }

  dropFlares() {
    const { flight } = this;
    if (!flight.alive || !this.flareCount) return;
    this.flareCount -= 1;
    this.flares.drop(flight, flight.throttle);
    this.audio.hit(3800, 0.5, 0.25);
  }

  targetsOf(team) {
    const list = this.units.filter((u) => u.alive && u.team !== team);
    if (team === 'red' && this.flight.alive) list.push(this.flight);
    return list;
  }

  roundHit(r) {
    const t = this.targetsOf(r.team).find((u) => segmentDistanceSq(u.position, r.last, r.position) < u.radius * u.radius);
    if (t) {
      this.particles.burst(r.position, t.velocity, 4, 40, { size: 0.9, life: 0.5, kind: SPARK });
      this.damage(t, r.team === 'red' ? 3 : 9, r.shooter);
      return true;
    }
    if (r.position.y > this.world.heightAt(r.position.x, r.position.z)) return false;
    this.particles.burst(r.position, a.set(0, 14, 0), 2, 7, { size: 5, life: 1.1, shade: 0.5 });
    return true;
  }

  missileHit(m, fuse) {
    const t = this.targetsOf(m.team).find((u) => segmentDistanceSq(u.position, m.last, m.position) < (fuse + (u.air ? 0 : u.radius * 0.5)) ** 2);
    if (t) this.damage(t, t === this.flight ? 45 : m.spec.damage, m.shooter);
    return t;
  }

  damage(t, amount, by) {
    if (t === this.flight) {
      this.hp -= amount;
      this.hurt = this.clock;
      if (this.hp <= 0) this.killPlayer('SHOT DOWN');
      return;
    }
    t.hp -= amount;
    if (by === this.flight) this.hitMark = this.clock;
    if (t.hp > 0 || !t.alive) return;
    if (by === this.flight) {
      this.score += 1;
      this.say(t.air ? 'SPLASH ONE' : `${t.label} DESTROYED`, 2);
    }
    this.destroy(t);
  }

  destroy(u) {
    this.particles.explode(u.position, a.copy(u.velocity).multiplyScalar(0.45).clone(), u.kind === 'bunker' ? 2.4 : 1.3);
    this.audio.boom(u.position.distanceTo(this.flight.position), 1);
    u.retire();
    this.director?.onLoss?.(u);
  }

  updatePlayer(dt) {
    const { flight } = this;
    if (!flight.alive) {
      this.dead -= dt;
      if (this.dead <= 0) this.revive();
      return;
    }
    if (flight.touchesTerrain()) this.killPlayer('CRASHED');
    else if (this.hp < 45 && Math.random() < dt * 30) {
      this.particles.emit(flight.position, a.copy(flight.velocity).multiplyScalar(0.12), { size: 3.5, life: 1.8, shade: 0.15 });
    }
  }

  killPlayer(text) {
    const { flight } = this;
    if (!flight.alive) return;
    flight.alive = false;
    this.dead = DEAD_TIME;
    this.hp = 0;
    const drift = text === 'CRASHED' ? new THREE.Vector3(0, 12, 0) : flight.velocity.clone().multiplyScalar(0.4);
    this.particles.explode(flight.position, drift, 1.9);
    this.audio.boom(0, 1.4);
    this.say(text, DEAD_TIME);
    this.onDeath?.();
    this.director?.onDeath?.(text);
  }

  revive() {
    this.dead = DEAD_TIME;
    this.director?.revive();
    this.onRespawn?.();
  }

  leadFor(out) {
    if (!this.target?.alive || this.target.position.distanceTo(this.flight.position) > 1600) return null;
    return leadPoint(this.flight, this.target, out);
  }
}

/** Free flight: endless waves that get larger and better. */
export class Waves {
  constructor(combat, start) {
    Object.assign(this, { combat, endless: true, next: 6 });
    combat.reset();
    combat.flight.spawn(start);
  }

  update(dt) {
    const { combat } = this;
    const { flight, living } = combat;
    if (living.length || !flight.alive) return;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 5;
    combat.wave += 1;
    const count = Math.min(1 + combat.wave, 5);
    const skill = ['rookie', 'rookie', 'regular', 'regular', 'veteran'][Math.min(combat.wave - 1, 4)];
    const flat = b.copy(flight.velocity).setY(0).normalize();
    const { x, y, z } = flight.position;
    const side = randFloatSpread(1600);
    combat.addJets(count, {
      at: [x + flat.x * 3400 - flat.z * side, z + flat.z * 3400 + flat.x * side], y, above: 350, to: [x, z], skill, relentless: true,
    });
    combat.say(`WAVE ${combat.wave}: ${count} BANDITS`, 3);
  }

  revive() {
    const { combat } = this;
    const { score, wave } = combat;
    combat.reset();
    Object.assign(combat, { score, wave: Math.max(0, wave - 1) });
    this.next = 4;
    combat.flight.spawn();
  }
}
