import { describe, expect, it } from 'vitest';
import { TILE } from '../config';
import type { Puddle } from '../world/ground';
import { mulberry32 } from '../world/rng';
import { Battle } from './Battle';
import { Elements, LIGHTNING } from './Elements';

const DT = 1 / 60;
const FAR = { x: 9000, y: 9000 };
const pool: Puddle = { x: 10, y: 10, size: 1.8, variant: 0, flip: false, ice: false };
const field = (fuel: number) => {
  const battle = new Battle(() => false, mulberry32(1));
  const elements = new Elements((x, y) => (Math.abs(x) < 6 && Math.abs(y) < 6 ? fuel : 0), mulberry32(2));
  const run = (seconds: number, player = FAR, storm = 0, puddles: Puddle[] = []) => {
    const events = [];
    for (let t = 0; t < seconds; t += DT) events.push(...elements.update(DT, player, true, storm, puddles, 1, battle));
    return events;
  };
  return { battle, elements, run };
};

describe('fire', () => {
  it('runs through grass, stops where grass stops, and burns out for good', () => {
    const { elements, run } = field(1);
    expect(elements.ignite({ x: 48, y: 48 })).toBe(true);
    run(2);
    expect(elements.flames.size).toBeGreaterThan(4);
    const events = run(25);
    expect(elements.flames.size).toBe(0);
    expect(events.filter((e) => e.type === 'caught').length).toBeLessThan(121);
    expect(elements.isBurnt(48, 48)).toBe(true);
    expect(elements.ignite({ x: 48, y: 48 })).toBe(false);
  });

  it('does not take on bare ground, unless something else keeps it alight', () => {
    const { elements, run } = field(0);
    expect(elements.ignite({ x: 48, y: 48 })).toBe(false);
    expect(elements.ignite({ x: 48, y: 48 }, true)).toBe(true);
    run(4);
    expect(elements.flames.size).toBe(0);
    expect(elements.ignite({ x: 48, y: 48 }, true)).toBe(true);
  });

  it('hurts monsters and the wanderer alike', () => {
    const { battle, elements, run } = field(0);
    const enemy = battle.spawn('preta', 60, 60, '0,0');
    elements.ignite({ x: 48, y: 48 }, true);
    const events = run(1, { x: 50, y: 50 });
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
    expect(events.some((e) => e.type === 'playerHit')).toBe(true);
  });
});

describe('storm water', () => {
  it('warns for longer than a second, then hits everyone who stands in it once', () => {
    const { battle, elements, run } = field(0);
    const wet = battle.spawn('rootling', 10 * TILE, 10 * TILE, '0,0');
    const dry = battle.spawn('rootling', 20 * TILE, 10 * TILE, '0,0');
    elements.charge(pool);
    expect(run(LIGHTNING.warning - 0.05, { x: 10 * TILE, y: 10 * TILE })).toEqual([]);
    const events = run(1, { x: 10 * TILE, y: 10 * TILE });
    expect(events.map((e) => e.type)).toEqual(['struck', 'playerHit']);
    expect(wet.maxHp - wet.hp).toBe(LIGHTNING.damage);
    expect(dry.hp).toBe(dry.maxHp);
    expect(elements.pools).toHaveLength(0);
  });

  it('comes only with a storm, and never through ice', () => {
    const near = { x: 10 * TILE, y: 10 * TILE };
    expect(field(0).run(30, near, 0, [pool])).toEqual([]);
    expect(field(0).run(30, near, 1, [{ ...pool, ice: true }])).toEqual([]);
    expect(field(0).run(30, near, 1, [pool]).some((e) => e.type === 'crackling')).toBe(true);
  });
});
