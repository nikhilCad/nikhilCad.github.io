import * as THREE from 'three';
import { buildMissile } from './aircraft.js';

const SEEKER_ANGLE = 0.5;
const SEEKER_RANGE = 3400;
const LOCK_TIME = 0.45;
const GUN_RATE = 18;
const BULLET_SPEED = 1100;
const MAX_BULLETS = 300;

const vA = new THREE.Vector3();
const vB = new THREE.Vector3();
const vC = new THREE.Vector3();
const qA = new THREE.Quaternion();
const FWD = new THREE.Vector3(0, 0, -1);

function segmentSphere(a, b, c, r) {
  vA.subVectors(b, a);
  const len2 = vA.lengthSq();
  const t = len2 > 0 ? Math.max(0, Math.min(1, vB.subVectors(c, a).dot(vA) / len2)) : 0;
  vC.copy(a).addScaledVector(vA, t);
  return vC.distanceToSquared(c) <= r * r;
}

class Missile {
  constructor(owner, pos, dir, speed, target, def, mesh) {
    this.owner = owner;
    this.pos = pos.clone();
    this.prev = pos.clone();
    this.dir = dir.clone().normalize();
    this.speed = speed;
    this.target = target;
    this.def = def;
    this.mesh = mesh;
    this.life = 0;
    this.lost = false;
    this.dead = false;
  }
}

const PLAYER_MSL = { maxSpeed: 650, accel: 320, turn: 2.6, life: 7, prox: 18, damage: 100 };
const ENEMY_MSL = { maxSpeed: 560, accel: 260, turn: 1.55, life: 8, prox: 15, damage: 34 };

export class Weapons {
  constructor(game) {
    this.game = game;
    this.missiles = [];
    this.bullets = [];
    this.tracerGeo = new THREE.BufferGeometry();
    this.tracerPos = new THREE.BufferAttribute(new Float32Array(MAX_BULLETS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.tracerGeo.setAttribute('position', this.tracerPos);
    this.tracers = new THREE.LineSegments(this.tracerGeo, new THREE.LineBasicMaterial({
      color: new THREE.Color(6, 4.5, 2),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.tracers.frustumCulled = false;
    game.scene.add(this.tracers);
    this.reset();
  }

  reset() {
    for (const m of this.missiles) this.game.scene.remove(m.mesh);
    this.missiles.length = 0;
    this.bullets.length = 0;
    this.gunAmmo = 1600;
    this.missileAmmo = 64;
    this.pylonReady = [0, 0];
    this.nextPylon = 0;
    this.gunCd = 0;
    this.muzzle = 0;
    this.target = null;
    this.lockProgress = 0;
    this.locked = false;
    this.lockState = 'none';
  }

  get alertMissile() {
    let best = null, bd = Infinity;
    for (const m of this.missiles) {
      if (m.owner === 'player' || m.dead || m.lost) continue;
      const d = m.pos.distanceTo(this.game.player.pos);
      if (d < bd) { bd = d; best = m; }
    }
    return best ? { missile: best, dist: bd } : null;
  }

  incomingFor(e) {
    for (const m of this.missiles) {
      if (m.owner === 'player' && m.target === e && !m.lost && !m.dead) return m;
    }
    return null;
  }

  update(dt, input) {
    const p = this.game.player;
    if (p.alive) {
      this.updateTargeting(dt, input);
      this.updateGun(dt, input);
      this.updatePylons(dt);
      if (input.missile) this.firePlayerMissile();
    }
    this.updateMissiles(dt);
    this.updateBullets(dt);
  }

  candidates() {
    return this.game.enemies.list.filter((e) => e.alive);
  }

  scoreTarget(e) {
    const p = this.game.player;
    vA.subVectors(e.pos, p.pos);
    const d = vA.length();
    const ang = p.forward.angleTo(vA);
    return ang * 3000 + d;
  }

  updateTargeting(dt, input) {
    const list = this.candidates();
    if (!this.target?.alive) this.target = null;
    if (!this.target && list.length) this.target = list.reduce((a, b) => (this.scoreTarget(a) < this.scoreTarget(b) ? a : b));
    if (input.switchTarget && list.length > 1) {
      const sorted = list.sort((a, b) => this.scoreTarget(a) - this.scoreTarget(b));
      const i = sorted.indexOf(this.target);
      this.target = sorted[(i + 1) % sorted.length];
      this.lockProgress = 0;
    }
    const t = this.target;
    if (!t) {
      this.lockProgress = 0;
      this.locked = false;
      this.lockState = 'none';
      return;
    }
    const p = this.game.player;
    vA.subVectors(t.pos, p.pos);
    const d = vA.length();
    this.targetDist = d;
    const inSeeker = d < SEEKER_RANGE && p.forward.angleTo(vA) < SEEKER_ANGLE;
    if (inSeeker) this.lockProgress = Math.min(1, this.lockProgress + dt / LOCK_TIME);
    else this.lockProgress = Math.max(0, this.lockProgress - dt * 4);
    this.locked = this.lockProgress >= 1;
    if (this.locked) this.lockState = 'lock';
    else if (inSeeker) this.lockState = 'seek';
    else this.lockState = 'none';
  }

  updatePylons(dt) {
    const u = this.game.player.mesh.userData;
    for (let i = 0; i < 2; i++) {
      this.pylonReady[i] = Math.max(0, this.pylonReady[i] - dt);
      u.pylonMissiles[i].visible = this.pylonReady[i] <= 0 && this.missileAmmo > i;
    }
  }

  firePlayerMissile() {
    if (this.missileAmmo <= 0) return;
    let i = this.nextPylon;
    if (this.pylonReady[i] > 0) i = 1 - i;
    if (this.pylonReady[i] > 0) return;
    const p = this.game.player;
    const u = p.mesh.userData;
    const pos = u.pylons[i].clone().applyQuaternion(p.quat).add(p.pos);
    const dir = p.forward.clone();
    const target = this.locked ? this.target : null;
    const mesh = buildMissile();
    this.game.scene.add(mesh);
    const m = new Missile('player', pos, dir, p.speed, target, PLAYER_MSL, mesh);
    m.dropVel = p.up.clone().multiplyScalar(-12);
    this.missiles.push(m);
    this.missileAmmo--;
    this.pylonReady[i] = 1.6;
    this.nextPylon = 1 - i;
    this.game.audio.missileLaunch();
  }

  launchEnemyMissile(e, target) {
    const pos = e.pos.clone().addScaledVector(e.forward, 6);
    const mesh = buildMissile(0x9a9a8a);
    this.game.scene.add(mesh);
    this.missiles.push(new Missile('enemy', pos, e.forward, e.speed, target, ENEMY_MSL, mesh));
    if (Math.random() < 0.35) this.game.mission.radioEnemyLaunch(e);
  }

  updateMissiles(dt) {
    const g = this.game;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life += dt;
      m.prev.copy(m.pos);
      m.speed = Math.min(m.def.maxSpeed, m.speed + m.def.accel * dt);
      const boosting = m.life > 0.25;
      if (boosting) this.guide(m, dt);
      m.pos.addScaledVector(m.dir, m.speed * dt);
      if (!boosting && m.dropVel) m.pos.addScaledVector(m.dropVel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.quaternion.copy(qA.setFromUnitVectors(FWD, m.dir));
      if (boosting) g.fx.missileTrail(m.pos, m.prev);

      this.checkMissileHit(m);
      if (!m.dead && m.pos.y < g.terrain.floorAt(m.pos.x, m.pos.z)) {
        g.fx.smallBlast(m.pos);
        m.dead = true;
      }
      if (!m.dead && m.life > m.def.life) {
        g.fx.smallBlast(m.pos);
        if (m.owner === 'player' && m.target && !m.lost) g.hud.message('MISSED', 'amber');
        m.dead = true;
      }
      if (m.dead) {
        g.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  guide(m, dt) {
    const t = m.target;
    if (!t || m.lost || t.alive === false) return;
    vA.subVectors(t.pos, m.pos);
    const d = vA.length();
    if (m.dir.angleTo(vA) > 1.4) {
      m.lost = true;
      if (m.owner === 'player') this.game.hud.message('MISSED', 'amber');
      return;
    }
    const tgo = d / Math.max(m.speed, 200);
    vB.copy(t.pos).addScaledVector(t.vel, tgo).sub(m.pos).normalize();
    const ang = m.dir.angleTo(vB);
    if (ang > 1e-4) {
      const maxA = m.def.turn * dt;
      vC.crossVectors(m.dir, vB).normalize();
      m.dir.applyAxisAngle(vC, Math.min(ang, maxA)).normalize();
    }
  }

  checkMissileHit(m) {
    const g = this.game;
    if (m.owner === 'enemy') {
      const p = g.player;
      if (p.alive && segmentSphere(m.prev, m.pos, p.pos, m.def.prox)) {
        m.dead = true;
        g.fx.explosion(m.pos, p.vel, 0.6);
        g.audio.explosion(0);
        g.audio.hit();
        g.chase.addShake(1.2);
        p.applyDamage(m.def.damage);
        g.mission.onPlayerHit();
      }
      return;
    }
    const targets = m.target ? [m.target] : this.candidates();
    for (const e of targets) {
      if (!e.alive) continue;
      const r = m.target ? m.def.prox + e.hitRadius * 0.5 : e.hitRadius;
      if (!segmentSphere(m.prev, m.pos, e.pos, r)) continue;
      m.dead = true;
      g.fx.smallBlast(m.pos);
      const killed = g.enemies.damage(e, m.def.damage, true);
      g.hud.message(killed ? 'DESTROYED' : 'HIT', killed ? 'red' : 'green');
      return;
    }
  }

  updateGun(dt, input) {
    const p = this.game.player;
    this.gunCd -= dt;
    if (!input.gun || this.gunAmmo <= 0) {
      this.game.audio.gun(false);
      return;
    }
    this.game.audio.gun(true);
    while (this.gunCd <= 0 && this.gunAmmo > 0) {
      this.gunCd += 1 / GUN_RATE;
      this.gunAmmo--;
      this.muzzle = 1 - this.muzzle;
      const dir = p.forward.clone();
      const t = this.target;
      if (t?.alive) {
        vA.subVectors(t.pos, p.pos);
        const d = vA.length();
        const lead = vB.copy(t.pos).addScaledVector(t.vel, d / BULLET_SPEED).sub(p.pos).normalize();
        if (d < 1500 && dir.angleTo(lead) < 0.07) dir.copy(lead);
      }
      dir.x += (Math.random() - 0.5) * 0.006;
      dir.y += (Math.random() - 0.5) * 0.006;
      dir.normalize();
      const pos = new THREE.Vector3(this.muzzle ? 0.9 : -0.9, 0.2, -6).applyQuaternion(p.quat).add(p.pos);
      const vel = dir.multiplyScalar(BULLET_SPEED).add(p.vel);
      if (this.bullets.length < MAX_BULLETS) this.bullets.push({ pos, prev: pos.clone(), vel, life: 0 });
      this.game.fx.spark(pos);
    }
  }

  updateBullets(dt) {
    const g = this.game;
    const arr = this.tracerPos.array;
    let n = 0;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life += dt;
      b.prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      let dead = b.life > 1.6;
      for (const e of this.candidates()) {
        if (dead) break;
        if (segmentSphere(b.prev, b.pos, e.pos, e.hitRadius)) {
          dead = true;
          g.fx.spark(b.pos);
          if (g.enemies.damage(e, 7, true)) g.hud.message('DESTROYED', 'red');
        }
      }
      if (!dead && b.pos.y < g.terrain.floorAt(b.pos.x, b.pos.z)) dead = true;
      if (dead) {
        this.bullets[i] = this.bullets[this.bullets.length - 1];
        this.bullets.pop();
        continue;
      }
      const k = n * 6;
      arr[k] = b.pos.x; arr[k + 1] = b.pos.y; arr[k + 2] = b.pos.z;
      arr[k + 3] = b.pos.x - b.vel.x * 0.02;
      arr[k + 4] = b.pos.y - b.vel.y * 0.02;
      arr[k + 5] = b.pos.z - b.vel.z * 0.02;
      n++;
    }
    this.tracerGeo.setDrawRange(0, n * 2);
    this.tracerPos.needsUpdate = true;
  }
}

export { SEEKER_ANGLE, SEEKER_RANGE };
