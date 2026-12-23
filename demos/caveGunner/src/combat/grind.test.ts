import { describe, expect, it } from 'vitest';
import { dominant } from '../world/biome';
import { Cave, CHUNK } from '../world/cave';
import { placeMonsters } from '../world/spawns';
import { BESTIARY } from './bestiary';
import { COMBO } from './combo';
import { LEVEL_CAP, levelCost, statsOf, type Levels } from './skills';
import { crown, depthAt, dreadAt, powerAt } from './threat';

const CAVES = ['demo', 'a', 'b'].map((seed) => new Cave(seed));
const evenly = (taken: number) => [0, 1, 2, 3].map((i) => Math.min(LEVEL_CAP, Math.floor((taken + 3 - i) / 4))) as Levels;

/** Breath from the common monsters of three average chunks around a point: one loop from a campfire and back. */
function loop(cave: Cave, cx: number, cy: number): number {
  let breath = 0;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    for (const m of placeMonsters(cave, x, y, cave.cells(x, y), (a, b) => dominant(cave.biome(a, b)))) {
      const { boss, breath: [min, max] } = BESTIARY[m.kind];
      const power = powerAt(depthAt(m.x, m.y));
      if (!boss) breath += ((min + max) / 2) * (m.crowned ? crown(power) : power).breath;
    }
  }
  return breath / 3;
}
const loopAt = (chunks: number) => CAVES.reduce((sum, cave) => sum + loop(cave, chunks, 0) + loop(cave, 0, -chunks), 0) / (CAVES.length * 2);

describe('the grind', () => {
  it('lets a wanderer catch up with the dark in a few loops of one campfire, at every distance', () => {
    const report: string[] = [];
    let level = 1;
    for (const chunks of [2, 3, 4, 6, 8, 10]) {
      const income = loopAt(chunks);
      const goal = Math.min(LEVEL_CAP * 4, dreadAt(depthAt(chunks * CHUNK, CHUNK / 2)));
      let price = 0;
      for (; level < goal; level++) price += levelCost(level - 1);
      const loops = price / income;
      report.push(`${chunks} chunks: dread ${goal}, ${Math.round(income)} breath a loop, ${loops.toFixed(1)} loops`);
      expect(loops, report.join('\n')).toBeGreaterThan(1);
      expect(loops, report.join('\n')).toBeLessThan(18);
    }
    if (process.env.REPORT) console.log(report.join('\n'));
  });

  it('kills an unready wanderer fast, and gives a ready one a fair fight', () => {
    for (const depth of [0, 2, 5, 9]) {
      const { hp, damage } = powerAt(depth);
      const stats = statsOf(new Set(), evenly(dreadAt(depth) - 1));
      const swings = (BESTIARY.preta.hp * hp) / ((stats.combo[0].damage * 2 + stats.combo[2].damage) / 3);
      const hits = stats.life / (BESTIARY.preta.attacks[0].damage * damage * stats.taken);
      if (process.env.REPORT) console.log(`depth ${depth}: level ${dreadAt(depth)}, ${swings.toFixed(1)} swings a kill, dies in ${hits.toFixed(1)} hits`);
      expect(swings).toBeLessThan(15);
      expect(hits).toBeGreaterThan(2);
      expect(hits).toBeLessThan(6);
    }
    expect(statsOf(new Set()).life / (BESTIARY.rootling.attacks[0].damage * powerAt(6).damage)).toBeLessThan(2);
    expect(COMBO[0].damage).toBeLessThan((BESTIARY.vetala.hp * powerAt(6).hp) / 15);
  });
});
