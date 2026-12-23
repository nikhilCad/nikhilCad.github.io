import type { Kind } from '../combat/bestiary';
import type { Kit, Throat } from './Kit';

export type Cry = 'idle' | 'notice' | 'warn' | 'strike' | 'hurt' | 'death' | 'roar';

interface Shape {
  /** Pitch over the length of the cry, as a share of the normal pitch of the throat. */
  pitch: number[];
  /** How far the mouth opens over the same time. It moves the formants. */
  mouth: number[];
  length: number;
  gain: number;
  /** Seconds before the same monster kind can make this cry again. */
  gap: number;
}

export const CRIES: Record<Cry, Shape> = {
  idle: { pitch: [0.86, 1, 0.94, 0.8], mouth: [0.75, 0.92, 0.85, 0.72], length: 0.95, gain: 0.42, gap: 1.2 },
  notice: { pitch: [0.8, 1.38, 1.25, 1.02], mouth: [0.7, 1.35, 1.25, 0.95], length: 0.6, gain: 0.85, gap: 0.25 },
  warn: { pitch: [0.72, 0.82, 1.02, 1.32], mouth: [0.7, 0.85, 1.05, 1.3], length: 0.62, gain: 0.85, gap: 0.1 },
  strike: { pitch: [1.25, 1.6, 1.1, 0.72], mouth: [1.1, 1.5, 1.2, 0.8], length: 0.36, gain: 1.1, gap: 0.08 },
  hurt: { pitch: [1.35, 1.75, 1.2], mouth: [1.3, 1.45, 0.9], length: 0.24, gain: 0.85, gap: 0.3 },
  death: { pitch: [1.3, 1.6, 1.15, 0.8, 0.42], mouth: [1.2, 1.45, 1.2, 0.9, 0.6], length: 1.25, gain: 1, gap: 0.08 },
  roar: { pitch: [0.7, 1.2, 1.42, 1.38, 1.15, 0.62], mouth: [0.65, 1.3, 1.6, 1.55, 1.3, 0.7], length: 1.5, gain: 1.35, gap: 0.8 },
};

interface Voice extends Throat {
  gain: number;
  wet: number;
  /** Stretches every cry. Large bodies are slow. */
  slow: number;
  /** Something that is not a throat, such as a bell inside a ribcage. */
  relic?: (kit: Kit, out: AudioNode, vary: number) => void;
}

export const VOICES: Record<Kind, Voice> = {
  /** A moan that has to squeeze through a throat too thin to swallow. */
  preta: { gain: 1.1, wet: 0.45, slow: 1.1, pitch: 148, layers: [1, 1.02], formants: [560, 1180, 2700], rough: 27, grit: 0.55, breath: 0.6, drive: 3 },
  /** A shriek of torn cloth. */
  vetala: { gain: 0.68, wet: 0.65, slow: 0.95, pitch: 430, layers: [1, 1.034, 1.5], formants: [980, 2100, 3900], rough: 64, grit: 0.5, breath: 0.9, drive: 4 },
  /** Mostly breath: a whisper behind ribs. */
  candle: {
    gain: 1.1, wet: 0.8, slow: 1.15, pitch: 205, layers: [1, 1.335], formants: [430, 950, 2300], rough: 7, grit: 0.35, breath: 2.4, drive: 1.5,
    relic: (k, o, v) => k.bell(o, { at: 0.05, pitch: 466 * v, ratio: 1.5, bright: 0.9, decay: 0.8, gain: 0.16 }),
  },
  /** Boar and rotten wood. */
  rootling: { gain: 0.68, wet: 0.35, slow: 1, pitch: 82, layers: [1, 1.01, 2.02], formants: [340, 820, 1900], rough: 33, grit: 0.85, breath: 0.7, drive: 6 },
  /** Shell on shell, and a battle cry that is mostly bubbles. */
  heike: {
    gain: 0.75, wet: 0.45, slow: 1, pitch: 96, layers: [1, 1.04, 1.98], formants: [420, 900, 2900], rough: 48, grit: 0.7, breath: 1.1, drive: 5,
    relic: (k, o, v) => [0, 0.05, 0.11].forEach((at) => k.hiss(o, { at, from: 2600 * v, q: 7, decay: 0.03, gain: 0.7 })),
  },
  /** Deep and slow, and out of breath. */
  tenaga: { gain: 0.85, wet: 0.45, slow: 1.25, pitch: 88, layers: [1, 1.008], formants: [380, 760, 2100], rough: 21, grit: 0.7, breath: 1.2, drive: 4 },
  /** A laugh that starts under water. */
  hag: { gain: 0.9, wet: 0.7, slow: 0.9, pitch: 318, layers: [1, 1.018, 2.02], formants: [820, 1750, 3300], rough: 13, grit: 0.45, breath: 1.3, drive: 3 },
  /** A dog heard through a church wall. */
  grim: { gain: 0.8, wet: 0.6, slow: 0.7, pitch: 124, layers: [1, 1.02, 1.5], formants: [520, 1100, 2300], rough: 38, grit: 0.8, breath: 0.8, drive: 6 },
  /** A hinge, a wet throat, and coins that are not coins. */
  coffer: {
    gain: 0.8, wet: 0.4, slow: 1.1, pitch: 112, layers: [1, 1.03, 2.5], formants: [480, 1050, 2400], rough: 41, grit: 0.8, breath: 0.8, drive: 6,
    relic: (k, o, v) => k.bell(o, { at: 0.08, pitch: 988 * v, ratio: 2.7, bright: 1.2, decay: 0.35, gain: 0.12 }),
  },
  /** The voice of the wanderer, played backwards by someone who never met them. */
  fetch: { gain: 1, wet: 0.85, slow: 0.9, pitch: 262, layers: [0.5, 1, 1.02], formants: [640, 1500, 3100], rough: 5, grit: 0.25, breath: 1.7, drive: 1.8 },
  /** A stag bellow, with a second, higher call on top. */
  abbot: { gain: 0.7, wet: 0.75, slow: 1.55, pitch: 66, layers: [1, 1.5, 4.02], formants: [270, 690, 1650], rough: 19, grit: 0.6, breath: 0.5, drive: 5 },
  /** Many mouths that do not agree on the note. */
  choir: {
    gain: 1.1, wet: 0.95, slow: 1.5, pitch: 220, layers: [0.5, 1, 1.06, 1.414, 2.01], formants: [720, 1240, 2850], rough: 11, grit: 0.4, breath: 0.45, drive: 2.5,
    relic: (k, o, v) => k.bell(o, { pitch: 233 * v, ratio: 1.41, bright: 1.5, decay: 1.8, gain: 0.14 }),
  },
  /** A horse and its rider scream together. There is no mouth to see. */
  huntsman: {
    gain: 0.8, wet: 0.8, slow: 1.3, pitch: 156, layers: [0.5, 1, 1.498, 3.01], formants: [610, 1420, 2950], rough: 17, grit: 0.65, breath: 1, drive: 5,
    relic: (k, o, v) => k.tone(o, { at: 0.1, type: 'sawtooth', from: 294 * v, to: 392 * v, slide: 0.25, attack: 0.08, hold: 0.5, decay: 0.7, gain: 0.12, lowpass: 1200 }),
  },
  /** An old woman, and the river that speaks through her. */
  matron: {
    gain: 0.95, wet: 0.85, slow: 1.45, pitch: 138, layers: [0.5, 1, 1.03, 1.5], formants: [560, 1050, 2500], rough: 9, grit: 0.55, breath: 1.6, drive: 3.5,
    relic: (k, o, v) => [0, 0.09, 0.2, 0.34].forEach((at, i) => k.tone(o, { at, from: (160 + i * 40) * v, to: 340 + i * 50, decay: 0.09, gain: 0.3 })),
  },
  /** A long breath held since the last shift, let out in short pushes. */
  jiangshi: { gain: 0.85, wet: 0.5, slow: 0.8, pitch: 112, layers: [1, 1.01, 1.5], formants: [470, 980, 2350], rough: 16, grit: 0.6, breath: 1.8, drive: 4 },
  /** A woman singing far away, with a loose wire in her throat. */
  penanggal: {
    gain: 0.75, wet: 0.7, slow: 1, pitch: 350, layers: [1, 1.012, 1.5], formants: [760, 1620, 3200], rough: 9, grit: 0.35, breath: 1.2, drive: 2.5,
    relic: (k, o, v) => [0, 0.05, 0.13].forEach((at) => k.hiss(o, { at, from: 4200 * v, q: 5, decay: 0.03, gain: 0.5 })),
  },
  /** A brass horn that calls the shift, with a man inside it. */
  overseer: {
    gain: 0.75, wet: 0.8, slow: 1.5, pitch: 74, layers: [1, 1.5, 2.01, 3], formants: [320, 860, 1900], rough: 12, grit: 0.6, breath: 0.7, drive: 6,
    relic: (k, o, v) => k.tone(o, { at: 0.08, type: 'sawtooth', from: 147 * v, to: 156 * v, attack: 0.12, hold: 0.7, decay: 0.6, gain: 0.14, lowpass: 900 }),
  },
  /** Crocodile, lion and hippopotamus in one chest. */
  weigher: {
    gain: 0.82, wet: 0.6, slow: 1.45, pitch: 49, layers: [1, 1.015, 2, 2.98], formants: [215, 540, 1350], rough: 23, grit: 0.95, breath: 0.8, drive: 8,
    relic: (k, o, v) => k.bell(o, { at: 0.12, pitch: 330 * v, ratio: 1.7, decay: 0.7, gain: 0.12 }),
  },
};

const RELIC_CRIES: Cry[] = ['warn', 'roar', 'death'];

export function cry(kit: Kit, out: AudioNode, kind: Kind, name: Cry, vary: number): void {
  const voice = VOICES[kind];
  const shape = CRIES[name];
  kit.voice(out, voice, { pitch: shape.pitch.map((p) => p * vary), mouth: shape.mouth, length: shape.length * voice.slow, gain: shape.gain });
  if (RELIC_CRIES.includes(name)) voice.relic?.(kit, out, vary);
}
