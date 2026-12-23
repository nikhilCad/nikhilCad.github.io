import * as THREE from 'three';

const GATE = 170;
const EDGE = [2500, 26000];
const LOST_TIME = 20;
const LINE_TIME = 4.2;
const HURRY = 0.12;
const MEDALS = [[85, 'gold'], [62, 'silver'], [0, 'bronze']];
const point = new THREE.Vector3();

/** Runs one entry of missions.js: goals, radio, checkpoints and the result. */
export class Mission {
  constructor(plan, { combat, audio, onEnd }) {
    Object.assign(this, { plan, combat, audio, onEnd, endless: false, retries: 0, clock: 0, harm: 0, kills: 0, radio: null, queue: [] });
    this.checkpoint = 0;
    this.begin(0);
  }

  get step() {
    return this.plan.steps[this.index];
  }

  unit(tag) {
    return this.combat.units.find((u) => u.alive && u.tag === tag);
  }

  /** Clears the sky and starts from a checkpoint step. */
  begin(index) {
    this.combat.reset();
    this.combat.flight.spawn(this.plan.steps[index].start);
    this.combat.flight.auto = false;
    this.enter(index);
  }

  enter(index) {
    this.index = index;
    const { step, combat } = this;
    if (step.start) {
      this.checkpoint = index;
      if (index) combat.rearm();
    }
    Object.assign(this, { gate: 0, stepTime: 0, seen: 0, lost: 0, health: 100, fired: new Set() });
    this.queue = [...(step.radio ?? [])];
    this.radio = null;
    step.spawn?.(combat, this);
    combat.say(step.text.toUpperCase(), 3.5);
  }

  update(dt) {
    if (this.ended) return;
    this.talk(dt);
    const { flight } = this.combat;
    if (!flight.alive) return;
    this.clock += dt;
    this.stepTime += dt;
    this.harm += Math.max(0, this.health - this.combat.hp);
    this.health = this.combat.hp;
    this.schedule();
    const failure = this.failure(dt);
    if (failure) this.fail(failure);
    else if (this.reached()) this.advance();
  }

  talk(dt) {
    if (this.radio && (this.radio.left -= dt) > 0) return;
    const [who, text] = this.queue.shift() ?? [];
    this.radio = who ? { who, text, left: LINE_TIME } : null;
    if (who) this.audio.speak(text);
  }

  schedule() {
    this.step.events?.forEach((e, i) => {
      if (this.stepTime < e.at || this.fired.has(i)) return;
      this.fired.add(i);
      this.queue.push(...(e.radio ?? []));
      e.spawn?.(this.combat, this);
    });
  }

  failure(dt) {
    const { step, combat, plan } = this;
    const { x, z } = combat.flight.position;
    const outside = Math.min(x, z) < EDGE[0] || Math.max(x, z) > EDGE[1];
    this.lost = outside ? this.lost + dt : 0;
    if (outside) combat.say('TURN BACK TO THE MISSION AREA', 0.2);
    if (this.lost > LOST_TIME) return 'YOU LEFT THE AREA';
    if (plan.protect && !this.unit(plan.protect)) return 'THE TRANSPORT WAS LOST';
    if (step.limit && this.stepTime > step.limit) return 'TOO LATE';
    if (step.lose && combat.units.some((u) => u.tag === step.lose && u.arrived)) return 'THE CONVOY ARRIVED';
    if (step.hidden) {
      this.seen = combat.painted > 0.9 ? this.seen + dt : Math.max(0, this.seen - dt * 0.5);
      if (this.seen > step.hidden) return 'THE RADAR SAW YOU';
    }
    return null;
  }

  reached() {
    const { goal } = this.step;
    const { flight } = this.combat;
    if (goal.gates) return this.passGates(goal.gates);
    if (goal.reach) return Math.hypot(goal.reach[0] - flight.position.x, goal.reach[1] - flight.position.z) < goal.radius;
    if (goal.kill) return !this.unit(goal.kill);
    if (goal.arrive) return Boolean(this.unit(goal.arrive)?.arrived);
    return !this.combat.living.some((u) => u.air || !goal.air);
  }

  passGates(gates) {
    const { flight, world, clock } = this.combat;
    const { ceiling } = this.step.goal;
    if (ceiling && flight.position.y - world.heightAt(flight.position.x, flight.position.z) > ceiling) {
      this.combat.say('TOO HIGH', 0.2);
    }
    if (this.spot(gates[this.gate], point).distanceTo(flight.position) < GATE) {
      this.gate += 1;
      this.audio.beep(1100 + this.gate * 90, 0.12);
      this.passed = clock;
    } else if (point.sub(flight.position).dot(flight.forward) < -350) {
      return this.missGate(gates);
    }
    return this.gate >= gates.length;
  }

  /** A missed gate costs time, but it does not stop the mission. */
  missGate(gates) {
    this.gate += 1;
    this.clock += 10;
    this.combat.say('GATE MISSED  +10 S', 1.6);
    return this.gate >= gates.length;
  }

  spot([x, z, above = 0], out) {
    return out.set(x, this.combat.world.heightAt(x, z) + above, z);
  }

  advance() {
    if (this.index + 1 < this.plan.steps.length) this.enter(this.index + 1);
    else this.finish();
  }

  onLoss(unit) {
    if (unit.team === 'red') this.kills += 1;
  }

  fail(reason) {
    this.combat.flight.alive = false;
    this.combat.dead = 4;
    this.combat.say(reason, 4);
    this.combat.onDeath?.(true);
  }

  revive() {
    this.retries += 1;
    this.begin(this.checkpoint);
  }

  finish() {
    this.ended = true;
    const late = Math.max(0, this.clock - this.plan.par);
    const score = Math.max(0, Math.round(100 - this.retries * 14 - this.harm * 0.12 - late * HURRY));
    const [, medal] = MEDALS.find(([least]) => score >= least);
    this.combat.say('MISSION COMPLETE', 4);
    this.onEnd({ score, medal, time: this.clock, kills: this.kills, retries: this.retries });
  }

  /** What the HUD shows: the task, its progress, and where to go. */
  get status() {
    const { step } = this;
    const { goal } = step;
    const lines = [step.text];
    if (goal.gates) lines.push(`Gate ${Math.min(this.gate + 1, goal.gates.length)} of ${goal.gates.length}`);
    if (goal.kill) lines.push(`${this.combat.units.filter((u) => u.alive && u.tag === goal.kill).length} left`);
    if (step.limit) lines.push(`${Math.max(0, Math.ceil(step.limit - this.stepTime))} s`);
    if (step.hidden && this.seen > 0.2) lines.push(`Seen by radar: ${Math.ceil(step.hidden - this.seen)} s`);
    const guarded = this.plan.protect && this.unit(this.plan.protect);
    if (guarded) lines.push(`${guarded.label} ${Math.round((guarded.hp / guarded.health) * 100)}%`);
    return lines;
  }

  get markers() {
    const { goal } = this.step;
    if (goal.gates) return goal.gates.slice(this.gate, this.gate + 2).map((g, i) => ({ position: this.spot(g, new THREE.Vector3()), gate: GATE, next: i === 0 }));
    if (goal.reach) return [{ position: this.spot(goal.reach, new THREE.Vector3()), label: 'WPT', next: true }];
    return [];
  }
}
