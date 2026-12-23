import { describe, expect, it } from 'vitest';
import { BOSSES, rate, show } from './bout';
import { dreadAt } from './threat';

describe('bouts', () => {
  it.each(BOSSES)('%s can be beaten by a wanderer who has done the grind, and not by one who has not', (kind) => {
    const depth = 3;
    const ready = rate(kind, depth, dreadAt(depth) + 12);
    const raw = rate(kind, depth, 1);
    show(`${kind} ready`, ready);
    show(`${kind} level 1`, raw);
    expect(ready.wins).toBeGreaterThan(0.2);
    expect(raw.wins).toBeLessThan(0.2);
  });

  it('makes every common monster a threat at the first campfire, but not a wall', () => {
    for (const kind of ['preta', 'vetala', 'candle', 'rootling', 'heike', 'tenaga', 'hag', 'grim'] as const) {
      const r = rate(kind, 0, 1, true);
      show(kind, r);
      expect(r.wins, kind).toBeGreaterThan(0.6);
      expect(r.seconds, kind).toBeGreaterThan(1);
    }
    show('coffer', rate('coffer', 1, 12, true));
    show('fetch', rate('fetch', 2, 24, true));
  });
});
