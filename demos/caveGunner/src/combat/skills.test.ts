import { describe, expect, it } from 'vitest';
import { gunById, GUNS } from './armoury';
import { COMBO } from './combo';
import { STEPS } from '../treeShape';
import { BRANCHES, LEVEL_CAP, SKILLS, embersLeft, isOpen, levelCost, levelPreview, skillAt, statsOf, type Levels } from './skills';

const owned = (...ids: string[]) => new Set(ids);
const all = owned(...SKILLS.map((s) => s.id));

describe('skills', () => {
  it('has six steps on every limb and no repeated id', () => {
    BRANCHES.forEach((_, branch) => Array.from({ length: STEPS }, (_x, step) => expect(skillAt(branch, step)).toBeDefined()));
    expect(all.size).toBe(SKILLS.length);
  });

  it('opens a skill only after the one before it, and only once', () => {
    const [first, second] = [skillAt(0, 0)!, skillAt(0, 1)!];
    expect(isOpen(first, owned())).toBe(true);
    expect(isOpen(second, owned())).toBe(false);
    expect(isOpen(second, owned(first.id))).toBe(true);
    expect(isOpen(first, owned(first.id))).toBe(false);
  });

  it('asks more for every level', () => {
    for (let n = 1; n < LEVEL_CAP * 4; n++) expect(levelCost(n)).toBeGreaterThan(levelCost(n - 1));
  });

  it('changes nothing for a wanderer without skills', () => {
    const stats = statsOf(owned());
    expect(stats.combo).toMatchObject(COMBO);
    for (const gun of GUNS) expect(stats.tune(gun)).toEqual(gun);
  });

  it.each(SKILLS)('$name has an effect', ({ id }) => {
    const print = (set: Set<string>) => JSON.stringify([statsOf(set), GUNS.map(statsOf(set).tune)]);
    expect(print(owned(id))).not.toBe(print(owned()));
  });

  it('gives a single-shot gun a second round, and leaves the original gun alone', () => {
    const gun = gunById('lastword')!;
    expect(statsOf(all).tune(gun).magazine).toBe(2);
    expect(gun.magazine).toBe(1);
  });

  it('allows more than a hundred levels, and every one of them changes something', () => {
    expect(LEVEL_CAP * BRANCHES.length).toBeGreaterThanOrEqual(100);
    BRANCHES.forEach((_, branch) => {
      for (let n = 0; n < LEVEL_CAP; n++) {
        const levels = [0, 0, 0, 0].map((_x, i) => (i === branch ? n : 0)) as Levels;
        expect(levelPreview(branch, owned(), levels).some(([, now, next]) => now !== next), `${BRANCHES[branch]} ${n}`).toBe(true);
      }
    });
  });

  it('gives an ember for every fifth level, each boss and each find, and never owes any', () => {
    expect(embersLeft([4, 0, 0, 0], 0, 0, 0)).toBe(0);
    expect(embersLeft([4, 3, 2, 1], 1, 1, 2)).toBe(2);
    expect(embersLeft([0, 0, 0, 0], 0, 0, 6)).toBe(0);
    expect(embersLeft([50, 50, 50, 50], 0, 0, 0)).toBeGreaterThanOrEqual(SKILLS.length);
  });
});
