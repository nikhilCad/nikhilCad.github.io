import type { Gun } from './armoury';
import { COMBO, type Blow } from './combo';

export const BRANCHES = ['Flame', 'Hand', 'Iron', 'Shade'] as const;

export interface Skill {
  id: string;
  /** Index in `BRANCHES`. */
  branch: number;
  /** Place on the limb, from the trunk outward. Each skill needs the one before it. */
  step: number;
  name: string;
  line: string;
  effect: string;
}

const limb = (branch: number, ...skills: [id: string, name: string, line: string, effect: string][]): Skill[] =>
  skills.map(([id, name, line, effect], step) => ({ id, branch, step, name, line, effect }));

export const SKILLS: Skill[] = [
  ...limb(0,
    ['wick', 'Second Wick', 'One flame leans on another.', 'A fifth more life'],
    ['oil', 'Deep Oil', 'It was pressed from something patient.', 'Two more sips of lamp oil'],
    ['ash', 'Warm Ash', 'What they lose, you keep.', 'Every kill returns a little life'],
    ['marrow', 'Slow Marrow', 'It heals the way stone grows.', 'Each sip restores half as much again'],
    ['hide', 'Ember Hide', 'You have been burned before.', 'Take 15% less damage'],
    ['unburnt', 'Unburnt', 'The dark reached for you, and let go.', 'Once per rest, a killing blow leaves you standing']),
  ...limb(1,
    ['fist', 'Closed Fist', 'An open hand asks. This one does not.', 'Swings do a fifth more damage'],
    ['arm', 'Long Arm', 'The shadow lands first.', 'Swings reach a quarter further'],
    ['breaker', 'Bone Breaker', 'They forget what they were about to do.', 'The slam breaks the attack of common monsters'],
    ['stone', 'Falling Stone', 'The floor remembers its weight.', 'The slam hits all around you, half as hard again'],
    ['hunger', 'Open Wound', 'Not yours.', 'Every swing that lands returns life'],
    ['restless', 'No Rest', 'The third blow is already on its way.', 'Swings follow each other faster']),
  ...limb(2,
    ['hands', 'Quick Hands', 'They have buried many. They do not shake.', 'Reload a third faster'],
    ['pouch', 'Deep Pouch', 'There is always one more.', 'Magazines hold half as much again'],
    ['lead', 'Coffin Lead', 'Melted from the lids.', 'Bullets do a quarter more damage'],
    ['last', 'Last Round', 'You always knew which one it was.', 'The last round in a magazine does triple damage'],
    ['through', 'Through and Through', 'It is not finished with the first.', 'Bullets pass through whatever they hit'],
    ['bolt', 'Oiled Bolt', 'It sounds like a prayer said fast.', 'Fire a quarter faster']),
  ...limb(3,
    ['step', 'Light Step', 'Dust does not mark your passing.', 'Move a tenth faster'],
    ['soft', 'Soft Soles', 'The floor is listening. Let it.', 'Traps take much longer to notice you'],
    ['lungs', 'Held Breath', 'You need less air than you did.', 'Dash again a third sooner'],
    ['call', 'Low Call', 'They come when you hum.', 'A quarter more breath, drawn from further away'],
    ['between', 'Between', 'For a moment there was nobody to hit.', 'Nothing can touch you for longer in a dash'],
    ['walk', 'Ash Walk', 'You were there. Now that place burns.', 'Dashing through monsters burns them']),
];

export const skillAt = (branch: number, step: number) => SKILLS.find((s) => s.branch === branch && s.step === step);

export const LEVEL_CAP = 50;
/** From here on, a level in the same limb gives half as much. */
const SOFT_CAP = 25;
const LEVELS_PER_EMBER = 5;

/** Levels in each limb, in the order of `BRANCHES`. */
export type Levels = [flame: number, hand: number, iron: number, shade: number];

export const levelsTaken = (levels: Levels) => levels.reduce((a, b) => a + b, 0);

/** Breath for the next level. It grows for 200 levels, so the same fire stays worth coming back to. */
export function levelCost(taken: number): number {
  return Math.round(12 + 10 * taken + 0.3 * taken * taken);
}

/** Embers pay for skills: one for every five levels, one for each boss, and those found in chests. */
export function embersLeft(levels: Levels, bosses: number, found: number, spent: number): number {
  return Math.max(0, Math.floor(levelsTaken(levels) / LEVELS_PER_EMBER) + bosses + found - spent);
}

export function isOpen(skill: Skill, owned: ReadonlySet<string>): boolean {
  return !owned.has(skill.id) && (skill.step === 0 || owned.has(skillAt(skill.branch, skill.step - 1)!.id));
}

export interface Stats {
  life: number;
  /** Share of the damage that gets through. */
  taken: number;
  sips: number;
  /** Life restored by a sip, by a kill and by a swing that lands. */
  sipHeal: number;
  killHeal: number;
  swingHeal: number;
  unburnt: boolean;
  combo: Blow[];
  /** Share of the normal time between swings. */
  swingGap: number;
  /** Multiplies the damage of every gun. */
  gunPower: number;
  speed: number;
  dashCooldown: number;
  dashSafe: number;
  dashDamage: number;
  breath: number;
  pull: number;
  /** Multiplies the time a trap needs to notice. */
  quiet: number;
  /** Share of a full life that a second in water gives back. */
  soak: number;
  /** Dashes leave fire. */
  trail: boolean;
  /** Multiplies the time in which a swing parries, and the damage of the blow that follows. */
  parry: number;
  riposte: number;
  /** Life, as a share, given back by a parry. A parry also fills the gun if this is not 0. */
  parryHeal: number;
  /** Multiplies the time of a sip. */
  sipPace: number;
  /** Share of the normal distance at which monsters notice someone in tall grass. */
  cover: number;
  /** Ice does not slide. */
  grip: boolean;
  /** Fire and lightning do no harm. */
  grounded: boolean;
  /** Multiplies swings while close to death. */
  fury: number;
  /** Multiplies the breath of crowned monsters. */
  crowned: number;
  /** Share of the breath that stays with the wanderer at death. */
  keep: number;
  /** The map shows cracked walls. */
  sees: boolean;
  tune(gun: Gun): Gun;
}

/** Whole numbers would swallow some of the levels past the soft cap. */
const tenth = (v: number) => Math.round(v * 10) / 10;
const grown = (level: number, step: number) => step * (Math.min(level, SOFT_CAP) + Math.max(0, level - SOFT_CAP) / 2);

export function statsOf(owned: ReadonlySet<string>, [flame, hand, iron, shade]: Levels = [0, 0, 0, 0], worn: readonly string[] = []): Stats {
  const has = (id: string) => owned.has(id);
  const wears = (id: string) => worn.includes(id);
  const last = COMBO.length - 1;
  const life = Math.round((100 + grown(flame, 10)) * (has('wick') ? 1.2 : 1));
  const handPower = (1 + grown(hand, 0.08)) * (has('fist') ? 1.2 : 1);
  const gunPower = (1 + grown(iron, 0.08)) * (has('lead') ? 1.25 : 1) * (wears('nail') ? 1.15 : 1);
  return {
    life,
    taken: (1 - grown(shade, 0.006)) * (has('hide') ? 0.85 : 1) * (wears('thimble') ? 0.88 : 1),
    sips: 3 + (has('oil') ? 2 : 0),
    sipHeal: Math.round(life * 0.4 * (has('marrow') ? 1.5 : 1)),
    killHeal: has('ash') ? Math.round(life * 0.04) : 0,
    swingHeal: has('hunger') ? Math.max(1, Math.round(life * 0.012)) : 0,
    unburnt: has('unburnt'),
    combo: COMBO.map((blow, i) => {
      const quake = i === last && has('stone');
      return {
        ...blow,
        reach: blow.reach * (has('arm') ? 1.25 : 1),
        halfAngle: quake ? Math.PI : blow.halfAngle,
        damage: tenth(blow.damage * handPower * (quake ? 1.5 : 1)),
        staggers: i === last && has('breaker'),
      };
    }),
    swingGap: has('restless') ? 0.76 : 1,
    gunPower,
    speed: (1 + grown(shade, 0.004)) * (has('step') ? 1.1 : 1),
    dashCooldown: (1 - grown(shade, 0.008)) * (has('lungs') ? 0.66 : 1),
    dashSafe: has('between') ? 1.45 : 1,
    dashDamage: has('walk') ? Math.round(18 * handPower) : 0,
    breath: (1 + grown(shade, 0.012)) * (has('call') ? 1.25 : 1) * (wears('moth') ? 1.2 : 1),
    pull: has('call') ? 1.7 : 1,
    quiet: has('soft') ? 1.7 : 1,
    soak: wears('penny') ? 0.025 : 0,
    trail: wears('heel'),
    parry: wears('tongue') ? 1.6 : 1,
    riposte: wears('tooth') ? 1.5 : 1,
    parryHeal: wears('battery') ? 0.06 : 0,
    sipPace: wears('knot') ? 0.5 : 1,
    cover: wears('cloak') ? 0.2 : 0.42,
    grip: wears('skates'),
    grounded: wears('fuse'),
    fury: wears('debt') ? 1.5 : 1,
    crowned: wears('splinter') ? 2 : 1,
    keep: wears('thread') ? 1 / 3 : 0,
    sees: wears('glass'),
    tune: (gun) => ({
      ...gun,
      reload: gun.reload * (has('hands') ? 0.67 : 1),
      interval: gun.interval * (has('bolt') ? 0.8 : 1),
      magazine: Math.ceil(gun.magazine * (has('pouch') ? 1.5 : 1)),
      damage: tenth(gun.damage * gunPower),
      lastRound: has('last') ? 3 : 1,
      pierce: gun.pierce || has('through'),
    }),
  };
}

/** What the next level in a limb changes, as [name, now, next]. */
export function levelPreview(branch: number, owned: ReadonlySet<string>, levels: Levels, worn: readonly string[] = []): [name: string, now: string, next: string][] {
  const after = levels.map((n, i) => (i === branch ? Math.min(LEVEL_CAP, n + 1) : n)) as Levels;
  const [a, b] = [statsOf(owned, levels, worn), statsOf(owned, after, worn)];
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  return [
    [['Life', String(a.life), String(b.life)], ['Lamp oil restores', String(a.sipHeal), String(b.sipHeal)]],
    [['Swing', String(a.combo[0].damage), String(b.combo[0].damage)], ['Slam', String(a.combo[2].damage), String(b.combo[2].damage)]],
    [['Gun damage', percent(a.gunPower), percent(b.gunPower)]],
    [['Damage taken', `${(a.taken * 100).toFixed(1)}%`, `${(b.taken * 100).toFixed(1)}%`], ['Breath gained', percent(a.breath), percent(b.breath)], ['Speed', `${(a.speed * 100).toFixed(1)}%`, `${(b.speed * 100).toFixed(1)}%`]],
  ][branch] as [string, string, string][];
}
