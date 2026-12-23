import { dominant } from './biome';
import { CHUNK, type Cave, type Point } from './cave';
import { LANDMARKS, wayTo } from './places';

export type QuestKind = 'fetch' | 'hunt' | 'lair' | 'fire';
/** `held` means that the deed is done, and the door does not know yet. */
export type QuestState = 'taken' | 'held' | 'done';
export interface Quest {
  /** Chunk of the town and number of the house: "cx,cy#house". */
  id: string;
  kind: QuestKind;
  town: Point;
  /** Chunk key of the place it leads to, and the spot itself, in cells. */
  target: string;
  at: Point;
  /** Frame of the thing to bring back, for `fetch`. */
  item: number;
  ask: string;
  thanks: string;
  /** Short line for the HUD. */
  goal: string;
}

const SEARCH = 6;
/** One of the closest few, so two towns rarely send you to the same place. */
const CHOICES = 3;
const KINDS: QuestKind[] = ['fetch', 'fetch', 'hunt', 'lair', 'fire'];
const SECOND_ASKER = 4;

/** Order matches the columns of the keepsake sheet. */
export const KEEPSAKES = [
  { name: 'The lantern', ask: 'My brother took a lantern to', thanks: 'It is still warm. He was not. Take this' },
  { name: 'The music box', ask: 'I left a music box at', thanks: 'It plays by itself now. Take this, and close the door' },
  { name: 'The spectacles', ask: 'My mother could not see the way back from', thanks: 'Now I can see what she saw. Take this' },
  { name: 'The doll', ask: 'She will not sleep without her doll. It is at', thanks: 'She sleeps. She has slept for years. Take this' },
  { name: 'The key', ask: 'I threw the key away at', thanks: 'I should not have asked for it. Take this' },
  { name: 'The letter', ask: 'I never read the letter. I buried it at', thanks: 'It was for you. This was with it' },
];

/** The doors of a town that open. */
function askers(cave: Cave, cx: number, cy: number): number[] {
  const count = cave.town(cx, cy)?.houses.length ?? 0;
  if (!count) return [];
  const first = Math.floor(cave.questRng(cx, cy)() * count);
  return count >= SECOND_ASKER ? [first, (first + 2) % count] : [first];
}

/** What someone behind this door needs, or null if the door stays shut. It never depends on what the player has done. */
export function questAt(cave: Cave, cx: number, cy: number, house: number): Quest | null {
  const turn = askers(cave, cx, cy).indexOf(house);
  if (turn < 0) return null;
  const rng = cave.questRng(cx, cy);
  for (let i = 0; i <= turn; i++) rng();
  const town = cave.node(cx, cy);
  const first = Math.floor(rng() * KINDS.length);
  const near = (find: (x: number, y: number) => Point | null) => {
    const all: Point[] = [];
    for (let y = cy - SEARCH; y <= cy + SEARCH; y++) for (let x = cx - SEARCH; x <= cx + SEARCH; x++) {
      const at = x === cx && y === cy ? null : find(x, y);
      if (at) all.push(at);
    }
    const far = (p: Point) => Math.hypot(p.x - town.x, p.y - town.y);
    return all.sort((a, b) => far(a) - far(b))[Math.floor(rng() * Math.min(CHOICES, all.length))] ?? null;
  };
  const wild = (x: number, y: number) => (x || y) && !cave.lair(x, y) && !cave.shop(x, y) && !cave.town(x, y) && !cave.landmark(x, y);
  const places: Record<QuestKind, () => Point | null> = {
    fetch: () => near((x, y) => cave.landmark(x, y)),
    lair: () => near((x, y) => cave.lair(x, y)),
    fire: () => near((x, y) => (wild(x, y) ? cave.campfire(x, y) : null)),
    hunt: () => near((x, y) => (wild(x, y) && !cave.campfire(x, y) ? cave.node(x, y) : null)),
  };
  for (let i = 0; i < KINDS.length; i++) {
    const kind = KINDS[(first + i) % KINDS.length];
    const at = places[kind]();
    if (!at) continue;
    const item = Math.floor(rng() * KEEPSAKES.length);
    const spot = kind === 'fetch' ? { x: at.x, y: at.y + 0.9 } : at;
    const target = `${Math.floor(at.x / CHUNK)},${Math.floor(at.y / CHUNK)}`;
    return { id: `${cx},${cy}#${house}`, kind, town, target, at: spot, item, ...words(kind, item, LANDMARKS[dominant(cave.biome(at.x, at.y))], wayTo(town, at)) };
  }
  return null;
}

function words(kind: QuestKind, item: number, landmark: string, way: string): Pick<Quest, 'ask' | 'thanks' | 'goal'> {
  const keepsake = KEEPSAKES[item];
  switch (kind) {
    case 'fetch': return { ask: `${keepsake.ask} ${landmark}. ${item === 2 ? 'Bring them' : 'Bring it'} to me\n${way}`, thanks: keepsake.thanks, goal: `${keepsake.name}, at ${landmark}` };
    case 'hunt': return { ask: `Something out there wears a crown. It was my husband's\n${way}`, thanks: 'He would have hated the fuss. Take this', goal: 'The one with the crown' };
    case 'lair': return { ask: `We hear it through the floor at night. Make it stop\n${way}`, thanks: 'I had forgotten how quiet sounds. Take this', goal: 'The thing under the floor' };
    case 'fire': return { ask: `There is a cold fire out there. Light it, so they can find the way\n${way}`, thanks: 'Three of them came back. Take this', goal: 'The cold fire' };
  }
}

export interface Deeds { states: Readonly<Record<string, QuestState>>; lit: ReadonlySet<string>; bosses: ReadonlySet<string> }

/** True once the deed is done and the reward waits behind the door. */
export function isReady(quest: Quest, { states, lit, bosses }: Deeds): boolean {
  if (states[quest.id] === 'done') return false;
  if (quest.kind === 'lair') return bosses.has(quest.target);
  if (quest.kind === 'fire') return lit.has(quest.target);
  return states[quest.id] === 'held';
}

/** Finds the quest behind an id from a save. Null if the world has changed since. */
export function questById(cave: Cave, id: string): Quest | null {
  const match = /^(-?\d+),(-?\d+)#(\d+)$/.exec(id);
  return match && questAt(cave, Number(match[1]), Number(match[2]), Number(match[3]));
}
