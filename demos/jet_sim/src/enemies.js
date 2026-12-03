import * as THREE from 'three';
import { buildFighter, buildBomber } from './aircraft.js';
import { WORLD, BASE_POS, clamp, damp, smoothstep } from './config.js';

export const TYPES = {
  fighter: { hp: 100, speed: 215, maxSpeed: 300, pitchRate: 0.95, rollRate: 2.4, hitRadius: 14, score: 100, label: 'FTR', fireCd: [10, 16], range: 2600 },
  ace: { hp: 190, speed: 240, maxSpeed: 340, pitchRate: 1.3, rollRate: 3.0, hitRadius: 14, score: 500, label: 'ACE', fireCd: [5, 8], range: 3000 },
  bomber: { hp: 280, speed: 165, maxSpeed: 180, pitchRate: 0.3, rollRate: 0.7, hitRadius: 32, score: 300, label: 'BMR', fireCd: null, range: 0 },
};

const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const qTmp = new THREE.Quaternion();
const qInv = new THREE.Quaternion();
const vL = new THREE.Vector3();
const vU = new THREE.Vector3();
const vD = new THREE.Vector3();
const vT = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

// Bank-to-turn: roll so the goal sits above the canopy, then pull.
export function steer(ac, dir, dt, pitchRate, rollRate) {
  qInv.copy(ac.quat).invert();
  vL.copy(dir).applyQuaternion(qInv);
  const off = Math.acos(clamp(-vL.z, -1, 1));
  vU.copy(UP).applyQuaternion(qInv);
  const levelErr = Math.atan2(vU.x, vU.y);
  const goalErr = Math.atan2(vL.x, vL.y);
  const w = smoothstep(0.04, 0.25, off);
  const rollErr = levelErr * (1 - w) + goalErr * w;
  const rollCmd = clamp(rollErr * 2.5, -1, 1);
  const pitchCmd = clamp(Math.atan2(vL.y, -vL.z) * 3, -0.35, 1);
  const yawCmd = clamp(vL.x * 2, -1, 1) * 0.3;

  ac.rates.p += (pitchCmd * pitchRate - ac.rates.p) * damp(4, dt);
  ac.rates.r += (rollCmd * rollRate - ac.rates.r) * damp(5, dt);
  ac.quat.multiply(qTmp.setFromAxisAngle(AX, ac.rates.p * dt));
  ac.quat.multiply(qTmp.setFromAxisAngle(AZ, -ac.rates.r * dt));
  ac.quat.multiply(qTmp.setFromAxisAngle(AY, -yawCmd * 0.3 * dt));
  ac.quat.normalize();
}

class Enemy {
  constructor(type, name, mesh) {
    this.type = type;
    this.def = TYPES[type];
    this.name = name;
    this.mesh = mesh;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.rates = { p: 0, r: 0 };
    this.hp = this.def.hp;
    this.speed = this.def.speed;
    this.alive = true;
    this.falling = false;
    this.fallTime = 0;
    this.state = 'engage';
    this.stateTime = 0;
    this.fireCd = this.def.fireCd ? rnd(...this.def.fireCd) : Infinity;
    this.jinkPhase = Math.random() * 10;
    this.hitRadius = this.def.hitRadius;
    this.escortOf = null;
    this.escortOffset = new THREE.Vector3();
    this.goal = new THREE.Vector3();
  }
}

export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  clear() {
    for (const e of this.list) this.game.scene.remove(e.mesh);
    this.list.length = 0;
  }

  get alive() {
    return this.list.filter((e) => e.alive);
  }

  spawn(type, name, pos, heading) {
    let mesh;
    if (type === 'bomber') mesh = buildBomber();
    else if (type === 'ace') mesh = buildFighter({ body: 0x2a2d33, tail: 0xc9a227 });
    else mesh = buildFighter({ body: 0x6b7064, tail: 0x8a2a22 });
    const e = new Enemy(type, name, mesh);
    e.pos.copy(pos);
    e.quat.setFromAxisAngle(AY, heading);
    this.game.scene.add(mesh);
    this.list.push(e);
    return e;
  }

  update(dt, time) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.alive) this.think(e, dt);
      else if (e.falling) this.fall(e, dt);
      if (!e.alive && !e.falling) {
        this.game.scene.remove(e.mesh);
        this.list.splice(i, 1);
        continue;
      }
      e.forward.set(0, 0, -1).applyQuaternion(e.quat);
      e.vel.copy(e.forward).multiplyScalar(e.speed);
      if (e.falling) e.vel.y -= e.fallTime * 25;
      e.pos.addScaledVector(e.vel, dt);
      e.mesh.position.copy(e.pos);
      e.mesh.quaternion.copy(e.quat);
      const u = e.mesh.userData;
      u.flameUniforms.uTime.value = time;
      u.flameUniforms.uPower.value = e.falling ? 0 : 0.3 + (e.speed / e.def.maxSpeed) * 0.5;
      if (e.alive && e.hp < e.def.hp * 0.5) {
        this.game.fx.damageSmoke(vT.copy(u.nozzles[0]).applyQuaternion(e.quat).add(e.pos), e.vel);
      }
    }
  }

  think(e, dt) {
    const g = this.game;
    const p = g.player;
    e.stateTime += dt;
    const toP = vD.copy(p.pos).sub(e.pos);
    const dist = toP.length();
    const desired = new THREE.Vector3();
    let targetSpeed = e.def.speed;

    if (e.type === 'bomber') {
      desired.copy(e.goal).sub(e.pos);
      desired.y = (2600 - e.pos.y) * 2;
      desired.normalize();
      desired.x += Math.sin(g.time * 0.2 + e.jinkPhase) * 0.05;
    } else {
      const threat = g.weapons.incomingFor(e);
      if (e.state === 'escort' && (dist < 4500 || !e.escortOf?.alive || threat)) e.state = 'engage';

      if (threat && e.state !== 'evade' && threat.pos.distanceTo(e.pos) < 2200 && Math.random() < dt * 3) {
        e.state = 'evade';
        e.stateTime = 0;
        const side = Math.random() < 0.5 ? -1 : 1;
        e.evadeDir = new THREE.Vector3().crossVectors(threat.dir, UP).multiplyScalar(side).normalize();
        e.evadeDir.y = rnd(-0.3, 0.4);
      }

      if (e.state === 'evade') {
        desired.copy(e.evadeDir).normalize();
        targetSpeed = e.def.maxSpeed;
        if (e.stateTime > 3.5) e.state = 'engage';
      } else if (e.state === 'extend') {
        desired.copy(e.extendDir);
        targetSpeed = e.def.maxSpeed;
        if (e.stateTime > 4) e.state = 'engage';
      } else if (e.state === 'escort') {
        desired.copy(e.escortOffset).applyQuaternion(e.escortOf.quat).add(e.escortOf.pos).sub(e.pos);
        const d = desired.length();
        desired.normalize();
        targetSpeed = e.escortOf.speed + clamp(d * 0.2, -40, 80);
      } else {
        this.engage(e, dist, desired);
        targetSpeed = dist > 3000 ? e.def.maxSpeed : e.def.speed;
      }
      this.tryFire(e, dist, toP, dt);
    }

    this.avoid(e, desired);
    steer(e, desired, dt, e.def.pitchRate, e.def.rollRate);
    e.speed += (targetSpeed - e.speed) * damp(0.6, dt);
  }

  engage(e, dist, desired) {
    const p = this.game.player;
    const lead = clamp(dist / 700, 0, 2.5);
    desired.copy(p.pos).addScaledVector(p.vel, lead).sub(e.pos).normalize();
    // Weave when the player sits on their tail.
    const behind = vT.copy(e.pos).sub(p.pos).normalize().dot(p.forward);
    if (behind > 0.85 && dist < 2500) {
      e.jinkPhase += 0.016;
      const lateral = new THREE.Vector3().crossVectors(e.forward, UP).normalize();
      desired.copy(e.forward).addScaledVector(lateral, Math.sin(e.jinkPhase * 1.7) * 0.9);
      desired.y += Math.cos(e.jinkPhase * 1.1) * 0.4;
      desired.normalize();
    }
    if (dist < 350 && p.alive) {
      e.state = 'extend';
      e.stateTime = 0;
      e.extendDir = e.forward.clone().add(new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.1, 0.3), rnd(-0.5, 0.5))).normalize();
    }
  }

  tryFire(e, dist, toP, dt) {
    const p = this.game.player;
    e.fireCd -= dt;
    if (!p.alive || e.fireCd > 0 || dist > e.def.range || dist < 500) return;
    const ang = e.forward.angleTo(toP);
    if (ang < 0.35) {
      this.game.weapons.launchEnemyMissile(e, p);
      e.fireCd = rnd(...e.def.fireCd);
    }
  }

  avoid(e, desired) {
    const g = this.game;
    vT.copy(e.pos).addScaledVector(e.forward, 1800);
    const ground = Math.max(g.terrain.floorAt(vT.x, vT.z), g.terrain.floorAt(e.pos.x, e.pos.z));
    const agl = e.pos.y - ground;
    if (agl < 600) desired.y += (600 - agl) / 150;
    if (e.pos.y > 7000) desired.y -= 0.5;
    const r = Math.hypot(e.pos.x, e.pos.z);
    if (r > WORLD.areaRadius * 1.05) {
      desired.x -= (e.pos.x / r) * 1.5;
      desired.z -= (e.pos.z / r) * 1.5;
    }
    desired.normalize();
  }

  fall(e, dt) {
    e.fallTime += dt;
    e.rates.r += dt * 2;
    e.quat.multiply(qTmp.setFromAxisAngle(AZ, e.rates.r * dt));
    e.quat.multiply(qTmp.setFromAxisAngle(AX, -0.3 * dt));
    this.game.fx.burning(e.pos, e.vel);
    const floor = this.game.terrain.floorAt(e.pos.x, e.pos.z);
    if (e.pos.y < floor + 5 || e.fallTime > 4) {
      this.game.fx.explosion(e.pos, vT.set(0, 0, 0), e.type === 'bomber' ? 1.8 : 1);
      this.game.audio.explosion(e.pos.distanceTo(this.game.camera.position));
      e.falling = false;
    }
  }

  damage(e, amount, byPlayer) {
    if (!e.alive) return false;
    e.hp -= amount;
    if (e.hp > 0) return false;
    e.alive = false;
    e.falling = true;
    e.fallTime = 0;
    e.rates.r = Math.random() < 0.5 ? -1 : 1;
    this.game.fx.explosion(e.pos, e.vel, e.type === 'bomber' ? 1.4 : 0.8);
    this.game.audio.explosion(e.pos.distanceTo(this.game.camera.position));
    if (byPlayer) this.game.mission.onKill(e);
    return true;
  }

  distanceToBase(e) {
    return Math.hypot(e.pos.x - BASE_POS.x, e.pos.z - BASE_POS.z);
  }
}
