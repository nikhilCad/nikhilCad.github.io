// Shared by the fight tests. The game does not use it.
import { mulberry32 } from '../world/rng';
import { GUNS, wield, type Gun } from './armoury';
import { Battle, type Vec } from './Battle';
import { BESTIARY, type Kind } from './bestiary';
import { statsOf, type Levels } from './skills';
import { powerAt } from './threat';

const DT = 1 / 60;
const evenly = (taken: number) => [0, 1, 2, 3].map((i) => Math.floor((taken + 3 - i) / 4)) as Levels;
const SWING_GAP = [0.32, 0.32, 0.5];

/** What most people buy first. */
const EARLY = ['wick', 'oil', 'hands', 'pouch', 'lead', 'fist', 'step', 'ash', 'marrow'];

/** Plays a plain wanderer: keeps a distance, shoots, steps aside when something charges, and reacts late, or sometimes too late. */
function bout(kind: Kind, depth: number, level: number, seed: number, fists: boolean, arm: Gun) {
  const stats = statsOf(new Set(EARLY.slice(0, Math.floor((level - 1) / 5))), evenly(level - 1));
  const gun = stats.tune(arm);
  const { melee } = arm;
  const combo3 = melee ? stats.combo.map((blow) => wield(melee, blow)) : stats.combo;
  const reach = combo3[0].reach + 17;
  const nerves = mulberry32(seed + 500);
  let reaction = 0.25;
  const battle = new Battle(() => false, mulberry32(seed));
  const foe = battle.spawn(kind, 1000, 1000, '0,0', powerAt(depth));
  const me: Vec = { x: 560, y: 1000 };
  let { life, sips } = stats;
  let [hits, rounds, ready, dash, safe, drink, sense] = [0, gun.magazine, 0, -9, 0, -9, 0];
  let combo = 0;
  const [near, far] = fists ? [0, melee ? 130 : 100] : gun.flight === 'return' ? [230, 320] : [330, 430];
  let way: Vec = { x: 0, y: 1 };
  let t = 0;
  battle.wake(foe);
  for (; t < 240 && life > 0 && battle.enemies.length; t += DT) {
    const d = Math.hypot(foe.x - me.x, foe.y - me.y);
    const to = { x: (foe.x - me.x) / d, y: (foe.y - me.y) / d };
    const threat = battle.windup(foe) > 0.72 || foe.state === 'strike' || battle.hazards.some((h) => Math.hypot(h.x - me.x, h.y - me.y) < h.radius + 40) || battle.shots.some((s) => Math.hypot(s.x - me.x, s.y - me.y) < 130);
    if (threat && !sense) reaction = 0.18 + nerves() * 0.3;
    sense = threat ? sense + DT : 0;
    const drinking = t - drink < 0.85;
    const side = Math.floor(t / 1.9) % 2 ? 1 : -1;
    way = sense > reaction * 0.7 ? { x: -to.y * side, y: to.x * side } : d < near ? { x: -to.x, y: -to.y } : d > far ? to : { x: 0, y: 0 };
    if (sense > reaction && t - dash > 0.7 * stats.dashCooldown) dash = t;
    const speed = t - dash < 0.19 ? 1250 : 440 * stats.speed * (drinking ? 0.32 : 1);
    me.x += way.x * speed * DT;
    me.y += way.y * speed * DT;
    if (life < stats.life * 0.45 && sips > 0 && !threat && !drinking) { drink = t; sips--; life = Math.min(stats.life, life + stats.sipHeal); }
    if (fists && t >= ready && !drinking && d < reach) {
      battle.strike(me, to, combo3[combo]);
      if (melee && combo === 2) battle.thorn(me, to, combo3[2].damage * 0.8);
      ready = t + SWING_GAP[combo] * stats.swingGap;
      combo = (combo + 1) % 3;
    }
    if (!fists && t >= ready && !drinking && rounds > 0) {
      battle.shoot(me, to, gun);
      ready = t + (--rounds ? gun.interval : gun.reload);
      if (gun.flight !== 'return') rounds ||= gun.magazine;
    }
    for (const event of battle.update(DT, me, t > safe && t - dash > 0.25)) {
      if (event.type === 'caught') rounds++;
      if (event.type !== 'playerHit') continue;
      life -= event.damage * stats.taken;
      hits++;
      safe = t + 0.7;
    }
  }
  return { won: !battle.enemies.length && life > 0, seconds: t, hits };
}

const RUNS = 8;
export const rate = (kind: Kind, depth: number, level: number, fists = false, arm = GUNS[0]) => {
  const all = Array.from({ length: RUNS }, (_, seed) => bout(kind, depth, level, seed + 1, fists, arm));
  const mean = (f: (b: (typeof all)[0]) => number) => all.reduce((sum, b) => sum + f(b), 0) / RUNS;
  return { wins: mean((b) => Number(b.won)), seconds: mean((b) => b.seconds), hits: mean((b) => b.hits) };
};
export const show = (name: string, r: ReturnType<typeof rate>) => process.env.REPORT && console.log(`${name}: wins ${Math.round(r.wins * 100)}%, ${r.seconds.toFixed(0)} s, ${r.hits.toFixed(1)} hits`);
export const BOSSES = (Object.keys(BESTIARY) as Kind[]).filter((kind) => BESTIARY[kind].boss);
