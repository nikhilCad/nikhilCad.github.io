import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../world/rng';
import { Battle, type BattleEvent, type Vec } from './Battle';
import { GUNS, gunById } from './armoury';
import { COMBO } from './combo';
import { BESTIARY, type Kind } from './bestiary';
import { powerAt } from './threat';

const DT = 1 / 60;
const open = () => false;
const start = (kind: Kind, player: Vec, isRock = open as (x: number, y: number) => boolean) => {
  const battle = new Battle(isRock, mulberry32(1));
  const enemy = battle.spawn(kind, 1000, 1000, '0,0');
  const run = (seconds: number, vulnerable = true) => {
    const events: BattleEvent[] = [];
    for (let t = 0; t < seconds; t += DT) events.push(...battle.update(DT, player, vulnerable));
    return events;
  };
  return { battle, enemy, player, run };
};
const kinds = Object.keys(BESTIARY) as Kind[];

describe('Battle', () => {
  it.each(kinds)('%s warns before it can hurt, and does hurt a player who stands still', (kind) => {
    const { battle, player } = start(kind, { x: 1140, y: 1000 });
    battle.wake(battle.enemies[0]);
    let warned = 0;
    for (let t = 0; t < 20; t += DT) {
      const events = battle.update(DT, player, true);
      warned = Math.max(warned, battle.windup(battle.enemies[0]));
      if (events.some((e) => e.type === 'playerHit')) {
        expect(warned).toBeGreaterThan(0.9);
        expect(t).toBeGreaterThan(0.5);
        return;
      }
    }
    throw new Error(`${kind} never landed a hit`);
  });

  it('never hits an invulnerable player', () => {
    const { run } = start('weigher', { x: 1100, y: 1000 });
    expect(run(12, false).some((e) => e.type === 'playerHit')).toBe(false);
  });

  it('misses a player who leaves the line of a lunge after the aim locks', () => {
    const { battle, enemy, player } = start('rootling', { x: 1250, y: 1000 });
    while (battle.windup(enemy) < 0.8) battle.update(DT, player, true);
    const dodged = { x: 1250, y: 1200 };
    let hits = 0;
    while (enemy.state !== 'recover') hits += battle.update(DT, dodged, true).filter((e) => e.type === 'playerHit').length;
    expect(hits).toBe(0);
  });

  it('strikes only inside the cone, and pays breath within range on a kill', () => {
    const { battle, enemy } = start('preta', { x: 900, y: 1000 });
    const from = { x: 900, y: 1000 };
    expect(battle.strike(from, { x: -1, y: 0 }, { reach: 110, halfAngle: 1.2, damage: 10, knockback: 420 })).toBe(0);
    for (let i = 0; i < Math.ceil(BESTIARY.preta.hp / 10); i++) expect(battle.strike(from, { x: 1, y: 0 }, { reach: 110, halfAngle: 1.2, damage: 10, knockback: 420 })).toBe(1);
    const slain = battle.update(DT, from, true).find((e) => e.type === 'slain');
    expect(slain).toMatchObject({ enemy });
    expect(slain!.type === 'slain' && slain!.breath).toBeGreaterThanOrEqual(2);
    expect(battle.enemies).toHaveLength(0);
  });

  it('stays asleep when rock blocks its view', () => {
    const { enemy, run } = start('vetala', { x: 1400, y: 1000 }, (x) => x === 12);
    run(2);
    expect(enemy.state).toBe('idle');
  });

  it('stops shots at rock', () => {
    const { battle, run } = start('candle', { x: 1300, y: 1000 }, (x) => x >= 15);
    run(5, false);
    expect(battle.shots.every((s) => s.x < 15 * 96 + 20)).toBe(true);
  });

  it('enrages a boss once at half health', () => {
    const { battle, player, run } = start('abbot', { x: 1100, y: 1000 });
    const seen: string[] = [];
    while (battle.enemies.length) {
      battle.strike(player, { x: -1, y: 0 }, { reach: 5000, halfAngle: 4, damage: 10, knockback: 0 });
      seen.push(...run(DT, false).map((e) => e.type));
    }
    expect(seen.filter((t) => t === 'bossEnraged')).toHaveLength(1);
    expect(seen.filter((t) => t === 'bossWoke')).toHaveLength(1);
    expect(seen.filter((t) => t === 'slain')).toHaveLength(1);
  });

  it('heals a boss and sends it home when the player flees', () => {
    const { battle, enemy, run, player } = start('weigher', { x: 1100, y: 1000 });
    battle.strike(player, { x: -1, y: 0 }, { reach: 5000, halfAngle: 4, damage: 50, knockback: 0 });
    run(1, false);
    Object.assign(player, { x: 4000, y: 1000 });
    expect(run(0.1).some((e) => e.type === 'bossRested')).toBe(true);
    expect(enemy).toMatchObject({ x: 1000, y: 1000, hp: BESTIARY.weigher.hp, state: 'idle' });
  });

  it.each(GUNS)('$name hits what it is aimed at, and one shot is spent once', (gun) => {
    const { battle, enemy, run } = start('abbot', { x: 800, y: 1000 });
    battle.shoot({ x: 800, y: 1000 }, { x: 1, y: 0 }, gun);
    run(1, false);
    expect(BESTIARY.abbot.hp - enemy.hp).toBe(gun.damage * gun.pellets);
    expect(battle.bullets).toHaveLength(0);
  });

  it('lets only a piercing bullet reach a second enemy', () => {
    for (const gun of GUNS.filter((g) => g.pellets === 1)) {
      const { battle, player } = start('rootling', { x: 700, y: 1000 });
      const behind = battle.spawn('rootling', 1150, 1000, '0,0');
      battle.shoot(player, { x: 1, y: 0 }, { ...gun, spread: 0 });
      battle.update(DT * 24, { x: -9000, y: 0 }, false);
      expect(behind.hp < BESTIARY.rootling.hp, gun.name).toBe(gun.pierce);
    }
  });

  it('stops bullets at rock', () => {
    const { battle, enemy, run } = start('preta', { x: 800, y: 1000 }, (x) => x === 9);
    battle.shoot({ x: 800, y: 1000 }, { x: 1, y: 0 }, GUNS[3]);
    expect(run(0.5, false).some((e) => e.type === 'struckRock')).toBe(true);
    expect(enemy.hp).toBe(BESTIARY.preta.hp);
  });

  it('sends common monsters home while the player is in a haven, but not bosses', () => {
    for (const kind of kinds) {
      const battle = new Battle(open, mulberry32(1), (at) => at.x < 900);
      const enemy = battle.spawn(kind, 1200, 1000, '0,0');
      if (BESTIARY[kind].hides) battle.wake(enemy);
      for (let t = 0; t < 0.2; t += DT) battle.update(DT, { x: 1000, y: 1000 }, false);
      expect(enemy.state).toBe('chase');
      for (let t = 0; t < 3; t += DT) battle.update(DT, { x: 850, y: 1000 }, false);
      if (BESTIARY[kind].boss) expect(enemy.state).not.toBe('idle');
      else {
        expect(enemy.state, kind).toBe('idle');
        expect(Math.hypot(enemy.x - 1200, enemy.y - 1000)).toBeLessThan(25);
      }
    }
  });

  it('lets a full combo connect with a common monster', () => {
    const { battle, enemy } = start('rootling', { x: 880, y: 1000 });
    for (const blow of COMBO) {
      expect(battle.strike({ x: 880, y: 1000 }, { x: 1, y: 0 }, blow)).toBe(1);
      for (let t = 0; t < 0.32; t += DT) battle.update(DT, { x: -9000, y: 1000 }, false);
    }
    expect(enemy.hp).toBe(BESTIARY.rootling.hp - 42);
  });

  it.each(kinds)('%s walks around a rock that stands between it and the player', (kind) => {
    const isRock = (x: number, y: number) => x === 12 && y >= 9 && y <= 11;
    const { battle, enemy, player } = start(kind, { x: 1500, y: 1000 }, isRock);
    enemy.state = 'chase';
    let charged = false;
    for (let t = 0; t < 12 && !charged; t += DT) charged = battle.update(DT, player, false).some((e) => e.type === 'charging');
    expect(charged).toBe(true);
  });

  it('grows stronger with depth, and more so with a crown', () => {
    const battle = new Battle(open, mulberry32(1));
    const [near, far, crowned] = [battle.spawn('preta', 0, 0, 'a'), battle.spawn('preta', 0, 0, 'a', powerAt(6)), battle.spawn('preta', 0, 0, 'a', powerAt(6), true)];
    expect(far.maxHp).toBeGreaterThan(near.maxHp * 4);
    expect(crowned.maxHp).toBeGreaterThan(far.maxHp * 2);
    expect(crowned.power.damage).toBeGreaterThan(far.power.damage);
  });

  it('strikes again without a full warning when the first lunge ends close by', () => {
    const { battle, enemy, run } = start('coffer', { x: 1100, y: 1000 });
    battle.wake(enemy);
    const events = run(3, false).map((e) => e.type).filter((t) => t === 'charging' || t === 'released');
    expect(events.length).toBeGreaterThanOrEqual(4);
  });

  it('wakes the pack, but never what hides', () => {
    const { battle, enemy } = start('preta', { x: 1300, y: 1000 });
    const friend = battle.spawn('rootling', 700, 1000, '0,0');
    const chest = battle.spawn('coffer', 1000, 1200, '0,0');
    battle.update(DT, { x: 1300, y: 1000 }, false);
    expect([enemy.state, friend.state, chest.state]).toEqual(['chase', 'chase', 'idle']);
  });

  it('breaks the attack of a common monster with a staggering blow, but not that of a boss', () => {
    for (const [kind, state] of [['rootling', 'recover'], ['abbot', 'windup']] as const) {
      const { battle, enemy, player } = start(kind, { x: 1100, y: 1000 });
      while (enemy.state !== 'windup') battle.update(DT, player, false);
      battle.strike(player, { x: -1, y: 0 }, { ...COMBO[2], staggers: true });
      expect(enemy.state).toBe(state);
    }
  });

  it('takes half the harm through the shell of a heike, until it attacks', () => {
    const { battle, enemy } = start('heike', { x: 1060, y: 1000 });
    const full = enemy.hp;
    battle.strike({ x: 940, y: 1000 }, { x: 1, y: 0 }, COMBO[0]);
    const shut = full - enemy.hp;
    enemy.state = 'windup';
    battle.strike({ x: 940, y: 1000 }, { x: 1, y: 0 }, COMBO[0]);
    expect(full - shut - enemy.hp).toBeCloseTo(shut * 2);
  });

  it.each([['huntsman', 'grim'], ['matron', 'hag']] as const)('lets the %s call a few %ss, who leave with it and pay nothing', (boss, small) => {
    const { battle, enemy, run } = start(boss, { x: 1300, y: 1000 });
    battle.wake(enemy);
    run(60, false);
    const called = battle.enemies.filter((e) => e.called);
    expect(called.length).toBeGreaterThan(0);
    expect(called.length).toBeLessThan(4);
    expect(called.every((e) => e.kind === small)).toBe(true);
    battle.strike({ x: enemy.x - 60, y: enemy.y }, { x: 1, y: 0 }, { ...COMBO[0], damage: 1e6 });
    run(DT, false);
    expect(battle.enemies).toEqual([]);
  });

  it('rides the horse of the Halter through every monster in a line', () => {
    const { battle } = start('preta', { x: 0, y: 0 });
    const second = battle.spawn('preta', 1200, 1040, '0,0');
    const [first] = battle.enemies;
    const before = [first.hp, second.hp];
    battle.shoot({ x: 700, y: 1000 }, { x: 1, y: 0 }, gunById('halter')!);
    for (let t = 0; t < 0.9; t += DT) battle.update(DT, { x: 0, y: 0 }, false);
    expect(first.hp).toBeLessThan(before[0]);
    expect(second.hp).toBeLessThan(before[1]);
  });

  it('boils the ground four times where the Kettle lands', () => {
    const { battle, enemy } = start('matron', { x: 0, y: 0 });
    const before = enemy.hp;
    const kettle = gunById('kettle')!;
    battle.shoot({ x: 700, y: 1000 }, { x: 1, y: 0 }, kettle);
    for (let t = 0; t < 2.6; t += DT) battle.update(DT, { x: 0, y: 0 }, false);
    expect(before - enemy.hp).toBeCloseTo(kettle.damage * 4);
  });
});

describe('parry', () => {
  const swing = { ...COMBO[0], parry: 1 };
  /** Stands just out of the body of a monster and swings at a moment of its attack. */
  const duel = (kind: Kind, when: (battle: Battle) => boolean) => {
    const { battle, enemy, player } = start(kind, { x: 1000 + BESTIARY[kind].radius + 80, y: 1000 });
    battle.wake(enemy);
    const events: BattleEvent[] = [];
    for (let t = 0; t < 12; t += DT) {
      events.push(...battle.update(DT, player, false));
      if (!when(battle) || (enemy.attack?.type !== 'lunge' && enemy.attack?.type !== 'slam')) continue;
      battle.strike(player, { x: -1, y: 0 }, swing);
      events.push(...battle.update(DT, player, false));
      return { battle, enemy, player, events };
    }
    throw new Error(`${kind} never got there`);
  };
  const late = (battle: Battle) => battle.windup(battle.enemies[0]) > 0.85;

  it('opens a common monster, and the next blow lands far harder, once', () => {
    const { battle, enemy, player, events } = duel('preta', late);
    expect(events.filter((e) => e.type === 'parried')).toMatchObject([{ open: true }]);
    expect(enemy.state).toBe('stagger');
    expect(enemy.hp).toBe(enemy.maxHp);
    battle.strike(player, { x: -1, y: 0 }, swing);
    const first = enemy.maxHp - enemy.hp;
    expect(first).toBeGreaterThan(swing.damage * 2);
    battle.strike(player, { x: -1, y: 0 }, swing);
    expect(enemy.maxHp - enemy.hp - first).toBe(swing.damage);
  });

  it('does nothing when the swing comes early, or is not a fresh one', () => {
    const early = duel('preta', (battle) => battle.windup(battle.enemies[0]) > 0.2);
    expect(early.events.some((e) => e.type === 'parried')).toBe(false);
    const { battle, enemy, player, run } = start('preta', { x: 1100, y: 1000 });
    battle.wake(enemy);
    while (battle.windup(enemy) < 0.9) battle.update(DT, player, false);
    battle.strike(player, { x: -1, y: 0 }, COMBO[1]);
    expect(run(0.02).some((e) => e.type === 'parried')).toBe(false);
  });

  it('gives a monster its balance back after a while', () => {
    const { battle, enemy, player } = duel('preta', late);
    for (let t = 0; t < 2; t += DT) battle.update(DT, player, false);
    expect(enemy.state).not.toBe('stagger');
  });

  it('needs three parries to open a boss', () => {
    const { battle, enemy, player, events } = duel('weigher', late);
    const parried = events.filter((e) => e.type === 'parried');
    for (let t = 0; t < 60 && parried.length < 3; t += DT) {
      if (late(battle) && (enemy.attack!.type === 'lunge' || enemy.attack!.type === 'slam')) battle.strike(player, { x: -1, y: 0 }, swing);
      Object.assign(player, { x: enemy.x + BESTIARY.weigher.radius + 80, y: enemy.y });
      parried.push(...battle.update(DT, player, false).filter((e) => e.type === 'parried'));
    }
    expect(parried.map((e) => e.type === 'parried' && e.open)).toEqual([false, false, true]);
  });

  it('sends a shot back at whoever let go of it', () => {
    const { battle, enemy, player } = start('candle', { x: 1300, y: 1000 });
    battle.shots.push({ id: 900, kind: 'candle', x: 1220, y: 1000, vx: 390, vy: 0, life: 3, damage: 20 });
    battle.strike(player, { x: -1, y: 0 }, swing);
    expect(battle.shots).toHaveLength(0);
    for (let t = 0; t < 1; t += DT) battle.update(DT, player, false);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });
});

describe('ground and cover', () => {
  it('hides the player at a distance, but not up close', () => {
    const { battle, enemy } = start('preta', { x: 1450, y: 1000 });
    battle.update(DT, { x: 1450, y: 1000 }, true, 0.42);
    expect(enemy.state).toBe('idle');
    battle.update(DT, { x: 1200, y: 1000 }, true, 0.42);
    expect(enemy.state).toBe('chase');
  });

  it('carries a lunge further over ice', () => {
    const reach = (ice: boolean) => {
      const battle = new Battle(open, mulberry32(1), () => false, () => ice);
      const enemy = battle.spawn('preta', 1000, 1000, '0,0');
      battle.wake(enemy);
      let most = 0;
      for (let t = 0; t < 2.6; t += DT) {
        battle.update(DT, { x: 1160, y: 1000 }, false);
        most = Math.max(most, enemy.x);
      }
      return most;
    };
    expect(reach(true)).toBeGreaterThan(reach(false) + 40);
  });

  it('lets the Last Wire leap from one monster to three more, weaker each time', () => {
    const battle = new Battle(open, mulberry32(1));
    const row = [0, 1, 2, 3, 4].map((i) => battle.spawn('rootling', 1000 + i * 200, 1000, '0,0'));
    battle.shoot({ x: 850, y: 1000 }, { x: 1, y: 0 }, gunById('wire')!);
    for (let t = 0; t < 0.3; t += DT) battle.update(DT, { x: 0, y: 5000 }, false);
    const lost = row.map((e) => e.maxHp - e.hp);
    expect(lost[0]).toBeCloseTo(22);
    expect(lost[1]).toBeCloseTo(22 * 0.75);
    expect(lost[3]).toBeGreaterThan(0);
    expect(lost[4]).toBe(0);
  });
});
