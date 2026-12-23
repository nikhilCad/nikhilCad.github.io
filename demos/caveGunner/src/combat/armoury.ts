import type { Kind } from './bestiary';
import type { Blow } from './combo';

export interface Gun {
  id: string;
  name: string;
  line: string;
  /** Column in the gun sheet. */
  frame: number;
  price: number;
  damage: number;
  pellets: number;
  /** Radians, full width of the cone. */
  spread: number;
  speed: number;
  /** Seconds a bullet lives. */
  life: number;
  magazine: number;
  /** Seconds between shots. */
  interval: number;
  reload: number;
  pierce: boolean;
  /** Multiplies the damage of the last round in a magazine. */
  lastRound: number;
  /** Distance from the grip to the muzzle, in pixels. */
  muzzle: number;
  /** `seek` hunts for a target. `return` cuts on the way out and on the way back.
   *  `ride` runs over everything in a wide line. `lob` boils where it lands. `arc` leaps on to others nearby. */
  flight?: 'seek' | 'return' | 'ride' | 'lob' | 'arc';
  /** Swung, not fired. Multiplies the reach and damage of the combo. */
  melee?: { reach: number; power: number };
  /** Boss that leaves it behind. */
  relicOf?: Kind;
  /** Times it was tempered by another death of the same boss. */
  temper?: number;
}

export const GUNS: Gun[] = [
  {
    id: 'flintlock', name: 'Bone Flintlock', line: 'The barrel was a finger once.', frame: 0, price: 90,
    damage: 15, pellets: 1, spread: 0.03, speed: 1350, life: 0.8, magazine: 6, interval: 0.42, reload: 1.1, pierce: false, lastRound: 1, muzzle: 52,
  },
  {
    id: 'gravedigger', name: 'Gravedigger', line: 'It opens what was closed.', frame: 1, price: 240,
    damage: 9, pellets: 6, spread: 0.62, speed: 1250, life: 0.32, magazine: 2, interval: 0.5, reload: 1.4, pierce: false, lastRound: 1, muzzle: 62,
  },
  {
    id: 'litany', name: 'The Litany', line: 'Each round has a name on it.', frame: 2, price: 520,
    damage: 8, pellets: 1, spread: 0.14, speed: 1400, life: 0.75, magazine: 24, interval: 0.11, reload: 1.8, pierce: false, lastRound: 1, muzzle: 72,
  },
  {
    id: 'lastword', name: 'Last Word', line: 'Nobody has answered it yet.', frame: 3, price: 1100,
    damage: 52, pellets: 1, spread: 0, speed: 1700, life: 0.9, magazine: 1, interval: 0.5, reload: 1.9, pierce: true, lastRound: 1, muzzle: 62,
  },
];

/** Never sold. Each one asks for another way to fight. */
export const RELICS: Gun[] = [
  {
    id: 'vow', name: 'The Vow', line: 'He kept it longer than it kept him.', frame: 4, price: 0, relicOf: 'abbot', melee: { reach: 1.3, power: 1.4 },
    damage: 0, pellets: 0, spread: 0, speed: 0, life: 0, magazine: 1, interval: 0, reload: 0, pierce: false, lastRound: 1, muzzle: 0,
  },
  {
    id: 'vigil', name: 'Vigil', line: 'It was told to watch. Now it watches for you.', frame: 5, price: 0, relicOf: 'choir', flight: 'seek',
    damage: 18, pellets: 1, spread: 0.5, speed: 460, life: 3, magazine: 8, interval: 0.3, reload: 1.6, pierce: false, lastRound: 1, muzzle: 56,
  },
  {
    id: 'due', name: 'The Due', line: 'It always comes back for the rest.', frame: 6, price: 0, relicOf: 'weigher', flight: 'return',
    damage: 16, pellets: 1, spread: 0, speed: 980, life: 0.44, magazine: 1, interval: 0.22, reload: 0, pierce: true, lastRound: 1, muzzle: 40,
  },
  {
    id: 'halter', name: 'The Halter', line: 'The horse never minded who held it.', frame: 7, price: 0, relicOf: 'huntsman', flight: 'ride',
    damage: 32, pellets: 1, spread: 0, speed: 860, life: 0.95, magazine: 2, interval: 0.55, reload: 1.7, pierce: true, lastRound: 1, muzzle: 40,
  },
  {
    id: 'kettle', name: 'The Kettle', line: 'It was never taken off the boil.', frame: 8, price: 0, relicOf: 'matron', flight: 'lob',
    damage: 13, pellets: 1, spread: 0, speed: 720, life: 0.6, magazine: 3, interval: 0.5, reload: 1.8, pierce: false, lastRound: 1, muzzle: 40,
  },
  {
    id: 'wire', name: 'The Last Wire', line: 'Someone was still on the line.', frame: 9, price: 0, relicOf: 'overseer', flight: 'arc',
    damage: 22, pellets: 1, spread: 0.02, speed: 1500, life: 0.42, magazine: 5, interval: 0.36, reload: 1.5, pierce: false, lastRound: 1, muzzle: 54,
  },
];
export const ARMS = [...GUNS, ...RELICS];
export const gunById = (id: string | null) => ARMS.find((gun) => gun.id === id) ?? null;
export const relicOf = (boss: Kind) => RELICS.find((gun) => gun.relicOf === boss) ?? null;

const TEMPER = 0.15;
/** `rank` counts the bosses of its kind that are dead. The first one gives the relic itself. */
export function temper(gun: Gun, rank: number): Gun {
  const times = Math.max(0, rank - 1);
  const grown = 1 + TEMPER * times;
  return { ...gun, temper: times, damage: gun.damage * grown, melee: gun.melee && { ...gun.melee, power: gun.melee.power * grown } };
}

export const wield = ({ reach, power }: NonNullable<Gun['melee']>, blow: Blow): Blow => ({ ...blow, reach: blow.reach * reach, damage: Math.round(blow.damage * power * 10) / 10 });
