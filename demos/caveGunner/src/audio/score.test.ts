import { describe, expect, it } from 'vitest';
import { SCORES, compose, type BossKind } from './score';

const bosses = Object.keys(SCORES) as BossKind[];

describe.each(bosses)('music of the %s', (kind) => {
  const { mode, root, beats } = SCORES[kind];
  const song = (rage: boolean) => Array.from({ length: 16 }, (_, n) => compose(kind, n, rage));

  it('stays in its mode, inside the bar and inside a playable range', () => {
    for (const note of [...song(false), ...song(true)].flat()) {
      expect(mode).toContain((((note.pitch - root) % 12) + 12) % 12);
      expect(note.at).toBeGreaterThanOrEqual(0);
      expect(note.at).toBeLessThan(beats);
      expect(note.pitch).toBeGreaterThanOrEqual(30);
      expect(note.pitch).toBeLessThanOrEqual(100);
    }
  });

  it('opens without a melody, then repeats itself after eight bars', () => {
    const bars = song(false);
    expect(bars[0].some((n) => n.voice === 'lead')).toBe(false);
    expect(bars[2].some((n) => n.voice === 'lead')).toBe(true);
    expect(bars[10]).toEqual(bars[2]);
  });

  it('gets denser in the second phase', () => {
    expect(compose(kind, 4, true).length).toBeGreaterThan(compose(kind, 4, false).length * 1.5);
  });
});
