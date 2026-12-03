import * as THREE from 'three';
import { WORLD, BASE_POS } from './config.js';

const TIME_LIMIT = 12 * 60;
const BASE_FAIL_DIST = 2000;
const OUT_OF_AREA_LIMIT = 15;

const OW = 'OVERWATCH';
const ACE1 = 'MISTRAL 1';
const ACE2 = 'MISTRAL 2';

const KILL_LINES = [
  [OW, 'Splash one. Good work, Kestrel.'],
  [OW, 'Target down.'],
  [OW, 'Confirmed kill. Keep pressing.'],
  [OW, 'That one is not coming back out of the clouds.'],
];
const ENEMY_LAUNCH_LINES = [
  ['HOSTILE', 'Fox two! Fox two!'],
  ['HOSTILE', 'Missile away, break, Kestrel!'],
  [ACE1, 'Let us see how you dance.'],
];

const bearing = (from, to) => {
  const deg = (Math.atan2(to.x - from.x, -(to.z - from.z)) * 180) / Math.PI;
  return String(Math.round((deg + 360) % 360)).padStart(3, '0');
};

export class Mission {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.phase = 0;
    this.radioQueue = [];
    this.radio = null;
    this.result = null;
    this.outTime = 0;
    this.warned5k = false;
    this.lowHpWarned = false;
    this.events = [];
  }

  get timeLeft() {
    return Math.max(0, TIME_LIMIT - this.time);
  }

  get remaining() {
    return this.game.enemies.list.filter((e) => e.alive).length;
  }

  say(who, text, dur = 4.5) {
    this.radioQueue.push({ who, text, dur });
  }

  at(t, fn) {
    this.events.push({ t: this.time + t, fn });
  }

  start() {
    const g = this.game;
    const spawn = (name, x, y, z, h) => g.enemies.spawn('fighter', name, new THREE.Vector3(x, y, z), h);
    spawn('BANDIT 1', -1500, 2400, -2000, Math.PI);
    spawn('BANDIT 2', -1200, 2550, -2300, Math.PI);
    spawn('BANDIT 3', -1800, 2300, -2400, Math.PI);
    spawn('BANDIT 4', 3500, 3000, -5500, Math.PI * 0.8);
    spawn('BANDIT 5', 3800, 3200, -5800, Math.PI * 0.8);
    spawn('BANDIT 6', 3300, 2900, -6000, Math.PI * 0.8);
    this.phase = 1;
    this.say(OW, 'Kestrel One, Overwatch. Enemy fighters are hiding inside the storm front.');
    this.say(OW, 'Radar is patchy in this weather. Trust your HUD and clear the sky.');
    this.say('KESTREL 1', 'Copy, Overwatch. Going into the clouds.', 3);
  }

  startWave2() {
    const g = this.game;
    this.phase = 2;
    const origin = new THREE.Vector3(14500, 2600, -9500);
    const toBase = new THREE.Vector3(BASE_POS.x - origin.x, 0, BASE_POS.z - origin.z);
    const heading = Math.atan2(-toBase.x, -toBase.z);
    const bombers = [];
    const offsets = [[0, 0], [-260, 200], [260, 200]];
    offsets.forEach(([dx, dz], i) => {
      const off = new THREE.Vector3(dx, i * 40, dz).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
      const b = g.enemies.spawn('bomber', `BOMBER ${i + 1}`, origin.clone().add(off), heading);
      b.goal.copy(BASE_POS);
      bombers.push(b);
    });
    [[ACE1, -300, 150], [ACE2, 300, 150]].forEach(([name, dx, dy]) => {
      const off = new THREE.Vector3(dx, dy, 350).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
      const a = g.enemies.spawn('ace', name, origin.clone().add(off), heading);
      a.state = 'escort';
      a.escortOf = bombers[0];
      a.escortOffset.set(dx, dy, 350);
    });
    const brg = bearing(g.player.pos, origin);
    this.say(OW, `New contacts, bearing ${brg}. Heavy bombers, heading for Halden Air Base.`);
    this.say(OW, 'Intercept them before they reach the base. Do not let them through.');
    this.say(OW, 'Two escorts with them. Mistral squadron. They are good, Kestrel.');
    this.say(ACE1, 'Stay on the bombers, Two. We deal with the one in the clouds after.', 4);
  }

  update(dt) {
    if (this.result) return;
    const g = this.game;
    this.time += dt;
    this.updateRadio(dt);
    for (let i = this.events.length - 1; i >= 0; i--) {
      if (this.time >= this.events[i].t) {
        this.events[i].fn();
        this.events.splice(i, 1);
      }
    }

    if (this.phase === 1 && this.remaining <= 1) this.startWave2();
    if (this.phase === 2 && this.remaining === 0) this.finish(true, 'All targets destroyed.');

    for (const e of g.enemies.list) {
      if (!e.alive || e.type !== 'bomber') continue;
      const d = g.enemies.distanceToBase(e);
      if (d < 6000 && !this.warned5k) {
        this.warned5k = true;
        this.say(OW, 'Bombers are six kilometers from the base! Stop them now!');
      }
      if (d < BASE_FAIL_DIST) this.finish(false, 'The bombers reached Halden Air Base.');
    }

    if (this.time >= TIME_LIMIT) this.finish(false, 'Out of time.');

    const r = Math.hypot(g.player.pos.x, g.player.pos.z);
    if (g.player.alive && r > WORLD.areaRadius) {
      this.outTime += dt;
      if (this.outTime > OUT_OF_AREA_LIMIT) this.finish(false, 'Left the mission area.');
    } else {
      this.outTime = 0;
    }
  }

  updateRadio(dt) {
    if (this.radio) {
      this.radio.t += dt;
      if (this.radio.t > this.radio.dur) this.radio = null;
    }
    if (!this.radio && this.radioQueue.length) this.radio = { ...this.radioQueue.shift(), t: 0 };
  }

  onKill(e) {
    this.kills++;
    this.score += e.def.score;
    if (e.type === 'ace') {
      this.say(e.name === ACE1 ? ACE2 : ACE1, e.name === ACE1 ? 'Lead is down! Lead is down!' : 'Two! Answer me, Two!', 3.5);
    } else if (Math.random() < 0.6 && this.radioQueue.length < 2) {
      const [who, text] = KILL_LINES[Math.floor(Math.random() * KILL_LINES.length)];
      this.say(who, text, 3);
    }
  }

  radioEnemyLaunch(e) {
    if (this.radioQueue.length > 1) return;
    const pool = e.type === 'ace' ? ENEMY_LAUNCH_LINES : ENEMY_LAUNCH_LINES.slice(0, 2);
    const [who, text] = pool[Math.floor(Math.random() * pool.length)];
    this.say(who === 'HOSTILE' ? e.name : who, text, 2.5);
  }

  onPlayerHit() {
    const p = this.game.player;
    if (p.alive && p.hp < 45 && !this.lowHpWarned) {
      this.lowHpWarned = true;
      this.say(OW, 'Kestrel, you are trailing smoke. Watch your six!', 3.5);
    }
  }

  onPlayerDown() {
    this.finish(false, 'Kestrel One is down.');
  }

  finish(success, reason) {
    if (this.result) return;
    this.result = { success, reason };
    if (success) this.say(OW, 'All hostiles down. Mission complete. Outstanding flying, Kestrel.', 6);
    else this.say(OW, reason, 6);
    this.game.onMissionEnd(this.result);
  }
}
