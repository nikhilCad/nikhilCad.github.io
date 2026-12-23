import { expect, it } from 'vitest';
import { expressionFor, type Feelings } from './expression';

const quiet: Feelings = {
  sinceHurt: Infinity, sinceAttack: Infinity, sinceDelight: Infinity, sinceFright: Infinity,
  still: 0, weak: false, threatened: false, resting: false, blinking: false, dozing: false,
};

it.each<[string, Partial<Feelings>, string]>([
  ['nothing happens', {}, 'calm'],
  ['a blink', { blinking: true }, 'blink'],
  ['pain beats anger', { sinceHurt: 100, sinceAttack: 50, threatened: true }, 'hurt'],
  ['anger does not blink away mid-swing', { sinceAttack: 50, blinking: true }, 'angry'],
  ['a boss wakes', { sinceFright: 200, threatened: true }, 'wide'],
  ['an enemy is close', { threatened: true }, 'angry'],
  ['an enemy is close near death', { threatened: true, weak: true }, 'wide'],
  ['breath is taken in', { sinceDelight: 100 }, 'happy'],
  ['almost nothing left', { weak: true }, 'sad'],
  ['warm by the fire', { resting: true, still: 2000 }, 'happy'],
  ['asleep by the fire', { resting: true, dozing: true, still: 9999 }, 'blink'],
  ['woken by a threat', { resting: true, dozing: true, threatened: true }, 'angry'],
  ['a long wait', { still: 9000 }, 'tired'],
])('shows the right face when %s', (_name, feelings, face) => {
  expect(expressionFor({ ...quiet, ...feelings })).toBe(face);
});
