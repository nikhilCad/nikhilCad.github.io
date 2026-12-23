export interface Charm { id: string; name: string; line: string; effect: string }

/** Order matches the frames of the charm sheet. */
export const CHARMS: Charm[] = [
  { id: 'penny', name: 'Drowned Penny', line: 'It paid for half a crossing.', effect: 'Standing in water heals you slowly' },
  { id: 'heel', name: 'Cinder Heel', line: 'Somebody left in a hurry.', effect: 'A dash leaves fire behind it' },
  { id: 'tongue', name: 'Bell Tongue', line: 'It waited a long time to be struck.', effect: 'You have longer to parry' },
  { id: 'tooth', name: 'Hound Tooth', line: 'It never let go of the first one.', effect: 'The blow after a parry does half as much again' },
  { id: 'moth', name: 'Moth Lantern', line: 'Small things come to it, and stay.', effect: 'A fifth more breath' },
  { id: 'thimble', name: 'Grave Thimble', line: 'She sewed every shroud in town.', effect: 'Take 12% less damage' },
  { id: 'nail', name: 'Coffin Nail', line: 'One was always missing.', effect: 'Bullets do 15% more damage' },
  { id: 'knot', name: 'River Knot', line: 'It only comes undone in the dark.', effect: 'Drink lamp oil in half the time' },
  { id: 'cloak', name: 'Moss Clasp', line: 'It grew over the last one who wore it.', effect: 'Tall grass hides you much better' },
  { id: 'skates', name: 'Bone Skates', line: 'The lake kept the feet.', effect: 'Ice does not slide, and you run faster on it' },
  { id: 'fuse', name: 'Dead Fuse', line: 'It went out so that they would not.', effect: 'Fire and lightning do not hurt you' },
  { id: 'debt', name: 'Second Debt', line: 'You pay best when you have least.', effect: 'Under 30% life, swings do half as much again' },
  { id: 'splinter', name: 'Crown Splinter', line: 'They all want it back.', effect: 'Crowned monsters hold twice the breath' },
  { id: 'thread', name: 'Ferry Thread', line: 'Tied to the shore at one end.', effect: 'Death leaves you a third of your breath' },
  { id: 'battery', name: 'Cold Battery', line: 'It remembers being a storm.', effect: 'A parry fills your gun and gives back life' },
  { id: 'glass', name: 'Glass Eye', line: 'It looks where you do not.', effect: 'The map shows cracked walls near you' },
];

export const WORN_LIMIT = 3;
export const charmById = (id: string) => CHARMS.find((charm) => charm.id === id) ?? null;

/** The charm that waits in a place, among those not yet found. Null once all are found. */
export function nextCharm(owned: ReadonlySet<string>, roll: number): Charm | null {
  const left = CHARMS.filter(({ id }) => !owned.has(id));
  return left[Math.floor(roll * left.length)] ?? null;
}

/** Puts a charm on or takes it off. Returns the new list, or null if there is no room. */
export function toggled(worn: readonly string[], id: string): string[] | null {
  if (worn.includes(id)) return worn.filter((other) => other !== id);
  return worn.length < WORN_LIMIT ? [...worn, id] : null;
}
