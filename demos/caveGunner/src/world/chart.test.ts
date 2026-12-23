import { describe, expect, it } from 'vitest';
import { Cave, CHUNK } from './cave';
import { isSeen, marksOf, reveal, type Seen } from './chart';

describe('map', () => {
  it('fills in around the wanderer, once, and also across negative chunks', () => {
    const seen: Seen = {};
    expect(reveal(seen, -1, -1)).toBe(true);
    expect(reveal(seen, -1, -1)).toBe(false);
    expect(isSeen(seen, -1, -1)).toBe(true);
    expect(isSeen(seen, 3, 3)).toBe(true);
    expect(isSeen(seen, 30, 30)).toBe(false);
    expect(Object.keys(seen).sort()).toEqual(['-1,-1', '-1,0', '0,-1', '0,0']);
    for (const bits of Object.values(seen)) expect(bits).toBeGreaterThan(0);
  });

  it('keeps every square of a chunk in 16 bits', () => {
    const seen: Seen = {};
    for (let y = 0; y < CHUNK; y += 4) for (let x = 0; x < CHUNK; x += 4) reveal(seen, x, y);
    expect(seen['0,0']).toBe(65535);
  });

  it('shows only what was seen, heard of or lit, and tells hearsay apart', () => {
    const cave = new Cave('demo');
    const none = new Set<string>();
    expect(marksOf(cave, {}, none, none, none)).toEqual([]);
    let key = '';
    for (let cy = -5; cy <= 5; cy++) for (let cx = -5; cx <= 5; cx++) if (cave.lair(cx, cy)) key = `${cx},${cy}`;
    expect(marksOf(cave, {}, new Set([key]), none, none).find((m) => m.kind === 'lair')).toMatchObject({ key, hearsay: true });
    const beaten = marksOf(cave, {}, none, new Set([key]), new Set([key])).map((m) => m.kind);
    expect(beaten).toContain('grave');
    expect(beaten).toContain('fire');
    expect(marksOf(cave, {}, none, new Set(['0,0']), none)).toMatchObject([{ kind: 'fire', key: '0,0', hearsay: false }]);
  });
});
