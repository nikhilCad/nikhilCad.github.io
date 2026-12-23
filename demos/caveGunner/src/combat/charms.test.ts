import { describe, expect, it } from 'vitest';
import { CHARMS, WORN_LIMIT, nextCharm, toggled } from './charms';
import { statsOf } from './skills';

const plain = statsOf(new Set());
const flat = (stats: object) => JSON.stringify(stats);

describe('charms', () => {
  it.each(CHARMS.map(({ id }) => id))('%s changes something, and only while worn', (id) => {
    expect(flat(statsOf(new Set(), undefined, [id]))).not.toBe(flat(plain));
    expect(flat(statsOf(new Set(), undefined, []))).toBe(flat(plain));
  });

  it('go on and off, three at a time', () => {
    let worn: string[] = [];
    for (const { id } of CHARMS.slice(0, WORN_LIMIT)) worn = toggled(worn, id)!;
    expect(worn).toHaveLength(WORN_LIMIT);
    expect(toggled(worn, CHARMS[5].id)).toBeNull();
    expect(toggled(worn, worn[1])).toEqual([worn[0], worn[2]]);
  });

  it('are never found twice, and run out', () => {
    const owned = new Set<string>();
    for (let i = 0; i < CHARMS.length; i++) owned.add(nextCharm(owned, (i * 0.37) % 1)!.id);
    expect(owned.size).toBe(CHARMS.length);
    expect(nextCharm(owned, 0.5)).toBeNull();
  });
});
