import { describe, expect, it } from 'vitest';
import { ARMS, GUNS, RELICS, type Gun } from './armoury';
import { BOSSES, rate, show } from './bout';
import { dreadAt } from './threat';

const DEPTH = 3;
const lengths = new Map<string, number>();
/** Mean length of a boss fight with this weapon, in seconds. */
function length(arm: Gun): number {
  const known = lengths.get(arm.id);
  if (known !== undefined) return known;
  const all = BOSSES.map((boss) => rate(boss, DEPTH, dreadAt(DEPTH) + 12, Boolean(arm.melee), arm));
  BOSSES.forEach((boss, i) => show(`${arm.id} against ${boss}`, all[i]));
  const mean = all.reduce((sum, r) => sum + r.seconds, 0) / all.length;
  lengths.set(arm.id, mean);
  return mean;
}

describe('weapons', () => {
  // A boss that dies sooner than this never shows what it can do.
  it.each(ARMS)('$id does not end a boss fight before it starts', (arm) => expect(length(arm)).toBeGreaterThan(15));

  it.each(RELICS)('$id is worth carrying, but is no way around the grind', (relic) => {
    expect(length(relic)).toBeLessThan(length(GUNS[0]) * 1.1);
    const raw = BOSSES.map((boss) => rate(boss, 6, 1, Boolean(relic.melee), relic).wins);
    expect(Math.max(...raw)).toBeLessThan(0.2);
  });
});
