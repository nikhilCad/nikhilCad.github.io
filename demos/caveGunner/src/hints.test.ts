import { describe, expect, it } from 'vitest';
import { hintFor, type Moment } from './hints';

const calm: Moment = { threatened: false, hunted: false, resting: false, charms: 0, worn: 0 };
const none = new Set<string>();

describe('hints', () => {
  it('speaks of the parry only while something that can be parried is close', () => {
    expect(hintFor(none, { ...calm, threatened: true, hunted: true })).toBe('parry');
    expect(hintFor(none, { ...calm, hunted: true })).toBeNull();
  });

  it('speaks of charms at a fire, once there is one to wear', () => {
    expect(hintFor(none, { ...calm, resting: true })).toBeNull();
    expect(hintFor(none, { ...calm, resting: true, charms: 1 })).toBe('charms');
    expect(hintFor(none, { ...calm, resting: true, charms: 2, worn: 1 })).toBeNull();
  });

  it('speaks of the map on a quiet walk, and never twice', () => {
    expect(hintFor(none, calm)).toBe('map');
    expect(hintFor(new Set(['map']), calm)).toBeNull();
  });
});
