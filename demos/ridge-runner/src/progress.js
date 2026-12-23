import { MISSIONS } from './missions.js';

const KEY = 'ridge-runner';
const RANK = ['bronze', 'silver', 'gold'];
export const LIVERIES = [
  { label: 'Falcon grey', needs: () => true, how: '' },
  { label: 'Arctic', needs: (p) => p.won >= 3, how: 'Win 3 missions' },
  { label: 'Aggressor blue', needs: (p) => p.medal('ace'), how: 'Shoot down Corvo' },
];
const LOADOUT_RULES = {
  fighter: [() => true, ''],
  mixed: [(p) => p.won >= 2, 'Win 2 missions'],
  strike: [(p) => p.won >= 4, 'Win 4 missions'],
  heavy: [(p) => p.golds >= 3, 'Earn 3 gold medals'],
};

/** Medals, unlocks and settings, kept in the browser. */
export class Progress {
  constructor() {
    this.data = { results: {}, loadout: 'fighter', livery: 0, sound: true };
    try {
      Object.assign(this.data, JSON.parse(localStorage.getItem(KEY)));
    } catch {
      // Private windows can refuse storage; the campaign then lasts until the tab closes.
    }
  }

  set(change) {
    Object.assign(this.data, change);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      this.lost = true;
    }
  }

  medal(id) {
    return this.data.results[id]?.medal;
  }

  get won() {
    return Object.keys(this.data.results).length;
  }

  get golds() {
    return Object.values(this.data.results).filter((r) => r.medal === 'gold').length;
  }

  /** A mission opens when the one before it is won. */
  open(index) {
    return index === 0 || Boolean(this.medal(MISSIONS[index - 1].id));
  }

  /** The mission always provides its own loadout, also before it is unlocked. */
  loadouts(plan) {
    return Object.entries(LOADOUT_RULES).map(([id, [rule, how]]) => ({ id, open: rule(this) || plan?.loadout === id, how }));
  }

  record(id, result) {
    const old = this.data.results[id];
    const better = !old || RANK.indexOf(result.medal) > RANK.indexOf(old.medal) || (result.medal === old.medal && result.score > old.score);
    if (better) this.set({ results: { ...this.data.results, [id]: { medal: result.medal, score: result.score, time: result.time } } });
    return better;
  }
}
