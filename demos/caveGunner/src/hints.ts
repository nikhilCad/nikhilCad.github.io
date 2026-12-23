export const HINTS = {
  parry: 'Space, just before it strikes  ·  Turn the blow aside',
  charms: 'Tab, until you see the charms  ·  Wear one',
  map: 'Tab  ·  Unfold the map',
};
export type HintId = keyof typeof HINTS;
export const isHint = (id: string): id is HintId => Object.hasOwn(HINTS, id);

/** A hint that has been on the screen this long, in milliseconds, has said enough. */
export const HINT_LIMIT_MS = 14000;

export interface Moment {
  /** A common monster is close, and has an attack that can be parried. */
  threatened: boolean;
  /** Any monster is awake. */
  hunted: boolean;
  resting: boolean;
  charms: number;
  worn: number;
}

/** The one thing worth saying now, among those the player has not yet done. */
export function hintFor(learned: ReadonlySet<string>, { threatened, hunted, resting, charms, worn }: Moment): HintId | null {
  const fits: Record<HintId, boolean> = {
    parry: threatened,
    charms: resting && charms > 0 && worn === 0,
    map: !resting && !hunted,
  };
  return (Object.keys(HINTS) as HintId[]).find((id) => fits[id] && !learned.has(id)) ?? null;
}
