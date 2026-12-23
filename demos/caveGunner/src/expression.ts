/** Order matches the columns of the hero-eyes sheet. */
export const EXPRESSIONS = ['calm', 'blink', 'wide', 'angry', 'happy', 'hurt', 'tired', 'sad'] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export interface Feelings {
  /** Milliseconds since each event. Infinity if it never happened. */
  sinceHurt: number;
  sinceAttack: number;
  sinceDelight: number;
  sinceFright: number;
  still: number;
  /** Close to death. */
  weak: boolean;
  threatened: boolean;
  resting: boolean;
  /** Asleep at a fire. */
  dozing: boolean;
  blinking: boolean;
}

/** Strongest feeling wins. */
export function expressionFor(f: Feelings): Expression {
  if (f.sinceHurt < 380) return 'hurt';
  if (f.sinceAttack < 420) return 'angry';
  if (f.sinceFright < 1300) return 'wide';
  if (f.sinceDelight < 1100) return 'happy';
  if (f.blinking) return 'blink';
  if (f.threatened) return f.weak ? 'wide' : 'angry';
  if (f.dozing) return 'blink';
  if (f.resting) return f.still > 1500 ? 'happy' : 'calm';
  if (f.weak) return 'sad';
  if (f.still > 7000) return 'tired';
  return 'calm';
}
