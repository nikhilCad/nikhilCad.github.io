import { relicOf } from '../combat/armoury';
import { BIOME_BOSS } from '../combat/bestiary';
import { dominant } from './biome';
import type { Cave } from './cave';

/** Relics earned from fallen bosses, by id, with the number of bosses of that kind. The save only needs the lairs. */
export function relicRanks(cave: Cave, lairs: Iterable<string>): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const key of lairs) {
    const [cx, cy] = key.split(',').map(Number);
    const lair = cave.lair(cx, cy);
    const relic = lair && relicOf(BIOME_BOSS[dominant(cave.biome(lair.x, lair.y))]);
    if (relic) ranks.set(relic.id, (ranks.get(relic.id) ?? 0) + 1);
  }
  return ranks;
}
