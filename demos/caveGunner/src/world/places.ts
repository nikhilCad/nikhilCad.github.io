import { BIOME_BOSS, type Kind } from '../combat/bestiary';
import { CHUNK, type Cave, type Point } from './cave';
import { BIOMES, dominant } from './biome';
import type { Rng } from './rng';

/** By biome index. The same landmark stands alone in the wild and in the middle of towns. */
export const LANDMARKS = ['The Kneeling Oak', 'The Mute Bell', 'The Unpaid Pyre', 'The Winter Ribs', 'The Ferry That Stayed', 'The Tower That Still Calls'];

const FIRST = ['Harrow', 'Cinder', 'Nettle', 'Widow', 'Mourn', 'Lych', 'Hollow', 'Barrow', 'Tallow', 'Crow'];
const LAST = ['mere', 'wick', 'stead', 'fold', 'gate', 'ford', 'cote', 'marsh'];
export const townName = (rng: Rng) => FIRST[Math.floor(rng() * FIRST.length)] + LAST[Math.floor(rng() * LAST.length)];

const HEARD: Partial<Record<Kind, string>> = {
  abbot: 'It prays with antlers',
  choir: 'It has not blinked since the flood',
  weigher: 'It will ask what your heart weighs',
  huntsman: 'He is still looking for his head',
  matron: 'We tied the stone ourselves. It was not enough',
  overseer: 'It counted us in. It never counted us out',
};
/** What people say when they know nothing of use. */
const MUTTERED = [
  ['The trees kneel when nobody looks', 'Do not eat what grows on the graves'],
  ['The bell has no tongue. We took it out', 'Sleep with your eyes covered'],
  ['Everything here has been paid for once', 'Do not warm your hands on that'],
  ['Count the dogs. If there is one more, run', 'The snow is only ash that forgave us'],
  ['Your reflection was here before you', 'If she knocks, we are not home'],
  ['The signs are for the dead. They still pay', 'If it asks for your number, you have none'],
];
/** What a campfire is called on the map. */
export function fireName(cave: Cave, key: string): string {
  const [cx, cy] = key.split(',').map(Number);
  if (cx === 0 && cy === 0) return 'The first fire';
  const town = cave.town(cx, cy);
  if (town) return town.name;
  const { x, y } = cave.node(cx, cy);
  const region = BIOMES[dominant(cave.biome(x, y))].name;
  return cave.lair(cx, cy) ? `Where something fell, in ${region}` : `A fire in ${region}`;
}

const WINDS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const SEARCH = 9;

export function wayTo(from: Point, to: Point): string {
  const turn = Math.round((Math.atan2(to.y - from.y, to.x - from.x) / Math.PI) * 4);
  return `${WINDS[(turn + 8) % 8]}, ${Math.round(Math.hypot(to.x - from.x, to.y - from.y))} m`;
}

/** `about` is the chunk that the listener now knows, for the map. */
export interface Rumour { line: string; about: string | null }

/** What is said through a door. Each house of a town knows one thing. */
export function rumour(cave: Cave, cx: number, cy: number, house: number, fallen: Set<string>): Rumour {
  const from = cave.node(cx, cy);
  const nearest = (find: (x: number, y: number) => Point | null) => {
    let best: Point | null = null;
    for (let y = cy - SEARCH; y <= cy + SEARCH; y++) {
      for (let x = cx - SEARCH; x <= cx + SEARCH; x++) {
        const at = x === cx && y === cy ? null : find(x, y);
        if (at && (!best || Math.hypot(at.x - from.x, at.y - from.y) < Math.hypot(best.x - from.x, best.y - from.y))) best = at;
      }
    }
    return best as Point | null;
  };
  const know = (line: string, at: Point) => ({ line: `${line}. ${wayTo(from, at)}`, about: `${Math.floor(at.x / CHUNK)},${Math.floor(at.y / CHUNK)}` });
  const regionAt = (p: Point) => dominant(cave.biome(p.x, p.y));
  const topic = house % 4;
  if (topic === 0) {
    const lair = nearest((x, y) => (fallen.has(`${x},${y}`) ? null : cave.lair(x, y)));
    if (lair) return know(HEARD[BIOME_BOSS[regionAt(lair)]]!, lair);
  }
  if (topic === 1) {
    const shop = nearest((x, y) => cave.shop(x, y));
    if (shop) return know('The Widow still sells', shop);
  }
  if (topic === 2) {
    const other = nearest((x, y) => cave.town(x, y));
    if (other) return know('There was another town', other);
  }
  const lines = MUTTERED[regionAt(from)];
  return { line: lines[Math.floor(house / 4 + cx + cy) & 1] ?? lines[0], about: null };
}
