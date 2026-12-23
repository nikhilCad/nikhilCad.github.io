import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../world/rng';
import type { TrapSpec } from '../world/secrets';
import { Battle, type Vec } from './Battle';
import { Traps, type TrapEvent } from './Traps';

const DT = 1 / 60;
type Timed = { type: TrapEvent['type']; at: number };
const FAR = { x: -5000, y: 0 };
function set(kind: TrapSpec['kind'], isRock: (x: number, y: number) => boolean = () => false) {
  const battle = new Battle(isRock, mulberry32(1));
  const traps = new Traps(isRock);
  traps.add('0,0', [{ kind, x: 10.5, y: 10.5, wall: 7 }], () => 1);
  const run = (seconds: number, at: Vec, quiet = 1, vulnerable = true) => {
    const events: Timed[] = [];
    for (let t = 0; t < seconds; t += DT) events.push(...traps.update(DT, at, vulnerable, quiet, battle).map((e) => ({ type: e.type, at: t })));
    return events;
  };
  return { battle, traps, run, on: { x: 1008, y: 1008 } };
}
const first = (events: Timed[], type: TrapEvent['type']) => events.find((e) => e.type === type)?.at ?? Infinity;

describe('Traps', () => {
  it.each(['dart', 'teeth', 'watcher'] as const)('%s leaves a quiet player alone, and warns before it hurts', (kind) => {
    expect(set(kind).run(6, FAR)).toEqual([]);
    const { run, on } = set(kind);
    const events = run(8, kind === 'watcher' ? { x: on.x, y: on.y + 200 } : on);
    expect(first(events, 'playerHit') - first(events, 'trapArmed')).toBeGreaterThan(0.3);
    expect(first(events, 'playerHit')).toBeLessThan(8);
  });

  it.each(['dart', 'teeth'] as const)('%s misses someone who keeps running, and sets itself again', (kind) => {
    const { run, on } = set(kind);
    const events = [...run(0.1, on), ...run(4, FAR)];
    expect(events.some((e) => e.type === 'trapSprung')).toBe(true);
    expect(events.some((e) => e.type === 'playerHit')).toBe(false);
    expect(run(0.1, on).some((e) => e.type === 'trapArmed')).toBe(true);
  });

  it('takes longer to notice a quiet walker', () => {
    const loud = set('teeth');
    const soft = set('teeth');
    expect(first(soft.run(3, soft.on, 1.7), 'trapSprung')).toBeGreaterThan(first(loud.run(3, loud.on), 'trapSprung') * 1.5);
  });

  it('cannot see through rock, and can be blinded', () => {
    const behind = set('watcher', (_x, y) => y === 11);
    expect(behind.run(8, { x: 1008, y: 1248 })).toEqual([]);
    const { traps, run, on } = set('watcher');
    expect(traps.strike(on, 100)).toHaveLength(1);
    expect(run(5, { x: on.x, y: on.y + 150 })).toEqual([]);
  });

  it('calls the monsters when a watcher is sure', () => {
    const { battle, run, on } = set('watcher');
    const enemy = battle.spawn('preta', on.x + 500, on.y, '0,0');
    run(8, { x: on.x, y: on.y + 200 }, 1, false);
    expect(enemy.state).toBe('chase');
  });

  it('hurts a monster that is lured over it', () => {
    const { battle, run, on } = set('teeth');
    const enemy = battle.spawn('rootling', on.x, on.y, '0,0');
    enemy.state = 'chase';
    run(1, FAR);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });
});
