import { describe, expect, it } from 'vitest';
import { Cave } from './cave';
import { isReady, questAt, questById, type Quest, type QuestState } from './quests';

const quests = (seed: string) => {
  const cave = new Cave(seed);
  const found: Quest[] = [];
  let towns = 0;
  for (let cy = -8; cy <= 8; cy++) for (let cx = -8; cx <= 8; cx++) {
    const town = cave.town(cx, cy);
    if (!town) continue;
    towns++;
    const here = town.houses.map((_, i) => questAt(cave, cx, cy, i)).filter((q) => q !== null);
    expect(here.length).toBeGreaterThan(0);
    expect(here.length).toBeLessThan(3);
    found.push(...here);
  }
  expect(towns).toBeGreaterThan(2);
  return { cave, found };
};

describe('quests', () => {
  it.each(['demo', 'a', 'rocks'])('lead to a place that fits the errand (seed %s)', (seed) => {
    const { cave, found } = quests(seed);
    for (const quest of found) {
      const [cx, cy] = quest.target.split(',').map(Number);
      if (quest.kind === 'fetch') expect(cave.landmark(cx, cy)).not.toBeNull();
      if (quest.kind === 'lair') expect(cave.lair(cx, cy)).not.toBeNull();
      if (quest.kind === 'fire') expect(cave.campfire(cx, cy)).not.toBeNull();
      if (quest.kind === 'hunt') expect(cave.lair(cx, cy) ?? cave.shop(cx, cy) ?? cave.town(cx, cy)).toBeNull();
      expect(questById(cave, quest.id)).toEqual(quest);
      expect(quest.ask).toMatch(/\d+ m$/);
    }
  });

  it('offers every kind of errand somewhere', () => {
    const kinds = new Set(['demo', 'a', 'rocks', 'b', 'c'].flatMap((seed) => quests(seed).found.map(({ kind }) => kind)));
    expect([...kinds].sort()).toEqual(['fetch', 'fire', 'hunt', 'lair']);
  });

  it('knows when the deed is done, and pays once', () => {
    const base = { id: '1,1#0', target: '3,3' } as Quest;
    const deeds = (state?: 'taken' | 'held' | 'done', keys: string[] = []) => ({ states: (state ? { '1,1#0': state } : {}) as Record<string, QuestState>, lit: new Set(keys), bosses: new Set(keys) });
    for (const kind of ['fetch', 'hunt'] as const) {
      expect(isReady({ ...base, kind }, deeds('taken', ['3,3']))).toBe(false);
      expect(isReady({ ...base, kind }, deeds('held'))).toBe(true);
    }
    for (const kind of ['lair', 'fire'] as const) {
      expect(isReady({ ...base, kind }, deeds('taken'))).toBe(false);
      expect(isReady({ ...base, kind }, deeds('taken', ['3,3']))).toBe(true);
      expect(isReady({ ...base, kind }, deeds('done', ['3,3']))).toBe(false);
    }
  });

  it('ignores an id that no longer means anything', () => {
    const cave = new Cave('demo');
    expect(questById(cave, 'nonsense')).toBeNull();
    expect(questById(cave, '0,0#0')).toBeNull();
  });
});
