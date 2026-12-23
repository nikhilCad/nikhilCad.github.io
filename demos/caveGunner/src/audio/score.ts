import type { Kind } from '../combat/bestiary';
import { hash, mulberry32 } from '../world/rng';

export type BossKind = Extract<Kind, 'abbot' | 'choir' | 'weigher' | 'huntsman' | 'matron' | 'overseer'>;
export type Voice = 'pad' | 'bass' | 'lead' | 'echo' | 'drum' | 'rim' | 'tick';
/** `at` and `length` are in beats from the start of the bar. `pitch` is a MIDI note. */
export interface Note { voice: Voice; at: number; length: number; pitch: number; gain: number }

export interface Score {
  bpm: number;
  beats: number;
  /** Semitones above the root that belong to the mode. */
  mode: number[];
  root: number;
  /** Scale degree under each of the eight bars. */
  bars: number[];
  bass: number[];
  drum: number[];
  rim: number[];
  /** Start beats of the melody notes. */
  phrase: number[];
  leadOctave: number;
  leadTone: 'reed' | 'glass' | 'horn';
}

export const RAGE_TEMPO = 1.14;

export const SCORES: Record<BossKind, Score> = {
  /* A slow procession in three, in the Phrygian mode. */
  abbot: {
    bpm: 84, beats: 6, mode: [0, 1, 3, 5, 7, 8, 10], root: 38, bars: [0, 0, 1, 0, 5, 4, 1, 0],
    bass: [0, 3], drum: [0, 3.5], rim: [2, 5], phrase: [0, 2, 3, 5], leadOctave: 2, leadTone: 'reed',
  },
  /* Bells in five that never find a resting place. */
  choir: {
    bpm: 104, beats: 5, mode: [0, 1, 3, 5, 6, 8, 10], root: 42, bars: [0, 4, 0, 3, 1, 4, 2, 0],
    bass: [0], drum: [0], rim: [3], phrase: [0, 0.5, 1.5, 2, 3, 3.5, 4.5], leadOctave: 3, leadTone: 'glass',
  },
  /* A march with a limp: seven beats, counted 2 + 2 + 3. */
  weigher: {
    bpm: 208, beats: 7, mode: [0, 1, 4, 5, 7, 8, 11], root: 36, bars: [0, 0, 5, 0, 3, 3, 1, 0],
    bass: [0, 2, 4, 6], drum: [0, 2, 4, 5.5], rim: [1, 3, 6], phrase: [0, 2, 4], leadOctave: 2, leadTone: 'horn',
  },
  /* A gallop in six: long, short, long, short. The horn calls and nobody answers. */
  huntsman: {
    bpm: 236, beats: 6, mode: [0, 2, 3, 5, 7, 8, 10], root: 40, bars: [0, 0, 5, 6, 0, 3, 5, 4],
    bass: [0, 2, 3, 5], drum: [0, 2, 3, 5], rim: [3], phrase: [0, 2, 3], leadOctave: 2, leadTone: 'horn',
  },
  /* A lullaby that has been under water. The fourth beat always comes late. */
  matron: {
    bpm: 88, beats: 4, mode: [0, 2, 3, 6, 7, 8, 11], root: 37, bars: [0, 0, 3, 0, 5, 3, 4, 0],
    bass: [0, 2.5], drum: [0, 2.5], rim: [1, 3.25], phrase: [0, 1, 1.5, 2, 3.25], leadOctave: 2, leadTone: 'reed',
  },
  /* The beat of a machine hall in four. It never breathes, and the horn is always on time. */
  overseer: {
    bpm: 126, beats: 4, mode: [0, 1, 3, 5, 7, 8, 10], root: 33, bars: [0, 0, 0, 0, 5, 5, 1, 1],
    bass: [0, 1, 1.5, 2, 3], drum: [0, 1, 2, 3], rim: [0.75, 2.75], phrase: [0, 1.5, 3], leadOctave: 2, leadTone: 'horn',
  },
};

/** MIDI note of a scale degree. Degrees outside the mode move by octaves. */
export function degree({ mode, root }: Score, step: number): number {
  const octave = Math.floor(step / mode.length);
  return root + octave * 12 + mode[step - octave * mode.length];
}

/** All notes of bar `n`. The same bar always sounds the same, and rage adds layers on top. */
export function compose(kind: BossKind, n: number, rage: boolean): Note[] {
  const score = SCORES[kind];
  const { beats, bars, mode } = score;
  const chord = bars[n % bars.length];
  const size = mode.length;
  const notes: Note[] = [];
  const add = (voice: Voice, at: number, length: number, step: number, gain: number) => notes.push({ voice, at, length, pitch: degree(score, step), gain });

  for (const step of [0, 4, 9]) add('pad', 0, beats, chord + size + step, 0.5);
  const bass = rage ? Array.from({ length: beats * (kind === 'weigher' ? 1 : 2) }, (_, i) => (kind === 'weigher' ? i : i / 2)) : score.bass;
  bass.forEach((at, i) => add('bass', at, rage ? 0.45 : 1.6, chord + (rage && i % 4 === 3 ? 4 : 0), i ? 0.65 : 0.9));

  // The fight opens with drone and drum only, then the melody enters.
  score.drum.forEach((at, i) => add('drum', at, 1, 0, i ? 0.7 : 1));
  if (n > 1) score.rim.forEach((at) => add('rim', at, 1, 0, 0.6));
  if (rage) for (let at = 0; at < beats; at += 0.5) add('tick', at, 0.2, 0, at % 1 ? 0.3 : 0.55);
  if (n < 2) return notes;

  // Two motifs in the order A A' B A'. Repeating them is what makes it a tune.
  const place = Math.floor((n % 8) / 2);
  const rng = mulberry32(hash(kind.length * 31 + kind.charCodeAt(0), place === 2 ? 1 : 0, n % 2));
  let step = chord + [2, 4, 0][Math.floor(rng() * 3)];
  const last = score.phrase.length - 1;
  score.phrase.forEach((at, i) => {
    step += [-2, -1, -1, 1, 1, 2][Math.floor(rng() * 6)];
    step = Math.max(chord - 1, Math.min(chord + size, step));
    const settle = i === last && n % 2 === 1;
    const length = (score.phrase[i + 1] ?? beats) - at;
    const pitch = (settle ? chord : step) + size * score.leadOctave;
    add('lead', at, length, pitch, i ? 0.7 : 0.9);
    if (rage) add('echo', Math.min(beats - 0.25, at + (kind === 'choir' ? 0.25 : 0.5)), length * 0.7, pitch + (kind === 'choir' ? 2 : size), 0.4);
  });
  return notes;
}
