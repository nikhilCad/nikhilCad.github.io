import type { Soundscape } from './audio/Soundscape';
import type { Enemy, Vec } from './combat/Battle';
import { BESTIARY } from './combat/bestiary';

/** Milliseconds between two sounds a monster makes on its own. */
const MURMUR = { calm: [3800, 9500], hunting: [1900, 4200] };
const TREAD_MS = { walk: 520, hooves: 210 };
const HEARD = 1100;

interface Throat { murmurAt: number; treadAt: number }

/** Monsters mutter while they wait, snarl while they hunt, and heavy ones can be heard walking. */
export class Voices {
  private readonly throats = new Map<number, Throat>();

  constructor(private readonly soundscape: Soundscape) {}

  update(now: number, enemies: Enemy[], listener: Vec): void {
    const present = new Set(enemies.map((e) => e.id));
    for (const id of this.throats.keys()) if (!present.has(id)) this.throats.delete(id);

    for (const e of enemies) {
      let throat = this.throats.get(e.id);
      if (!throat) this.throats.set(e.id, (throat = { murmurAt: now + Math.random() * MURMUR.calm[1], treadAt: now }));
      if (Math.hypot(e.x - listener.x, e.y - listener.y) > HEARD) continue;
      if (e.state !== 'idle' && e.state !== 'chase') continue;
      if (e.state === 'idle' && BESTIARY[e.kind].hides) continue;

      const [min, max] = e.state === 'idle' ? MURMUR.calm : MURMUR.hunting;
      throat.murmurAt = Math.min(throat.murmurAt, now + max);
      if (now >= throat.murmurAt) {
        throat.murmurAt = now + min + Math.random() * (max - min);
        this.soundscape.cry(e.kind, 'idle', e);
      }
      const heavy = BESTIARY[e.kind].boss && e.kind !== 'choir';
      if (heavy && e.state === 'chase' && now >= throat.treadAt) {
        throat.treadAt = now + (e.kind === 'huntsman' ? TREAD_MS.hooves : TREAD_MS.walk);
        this.soundscape.play('tread', e);
      }
    }
  }
}
