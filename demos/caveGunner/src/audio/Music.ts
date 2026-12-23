import type { Kit } from './Kit';
import { RAGE_TEMPO, SCORES, compose, type BossKind, type Note } from './score';

const LOOKAHEAD_S = 0.35;
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Plays a boss score bar by bar, so that the next bar can always react to the fight. */
export class Music {
  private kind: BossKind | null = null;
  private bus: GainNode | null = null;
  private bar = 0;
  private nextBarAt = 0;

  constructor(private readonly kit: Kit, private readonly level: number) {}

  update(kind: BossKind | null, rage: boolean): void {
    const { ctx } = this.kit;
    if (kind !== this.kind) this.change(kind);
    if (!this.kind || !this.bus) return;
    // After a pause in a hidden tab, go on from now and do not play the missed bars at once.
    if (this.nextBarAt < ctx.currentTime) this.nextBarAt = ctx.currentTime + 0.05;
    while (this.nextBarAt < ctx.currentTime + LOOKAHEAD_S) {
      const { bpm, beats } = SCORES[this.kind];
      const beat = 60 / (bpm * (rage ? RAGE_TEMPO : 1));
      for (const note of compose(this.kind, this.bar, rage)) this.play(this.kind, note, this.nextBarAt - ctx.currentTime + note.at * beat, note.length * beat);
      this.nextBarAt += beats * beat;
      this.bar++;
    }
  }

  /** Drops the music for a moment, so that a roar is heard over it. */
  duck(seconds: number): void {
    const now = this.kit.ctx.currentTime;
    this.bus?.gain.setTargetAtTime(this.level * 0.3, now, 0.06);
    this.bus?.gain.setTargetAtTime(this.level, now + seconds, 0.5);
  }

  private change(kind: BossKind | null): void {
    const { ctx } = this.kit;
    const old = this.bus;
    if (old) {
      old.gain.cancelScheduledValues(ctx.currentTime);
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      window.setTimeout(() => old.disconnect(), 4000);
    }
    this.kind = kind;
    this.bus = null;
    if (!kind) return;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.level;
    this.bus.connect(this.kit.channel(1, 0, 0.45));
    this.bar = 0;
    this.nextBarAt = ctx.currentTime + 0.1;
  }

  private play(kind: BossKind, { voice, pitch, gain }: Note, at: number, length: number): void {
    const { kit } = this;
    const out = this.bus!;
    const from = hertz(pitch);
    switch (voice) {
      case 'pad':
        for (const detune of [-9, 7]) kit.tone(out, { at, type: 'sawtooth', from, detune, attack: length * 0.3, hold: length * 0.4, decay: length * 0.5, gain: gain * 0.075, lowpass: kind === 'choir' ? 1500 : 760, vibrato: 6 });
        return;
      case 'bass':
        kit.tone(out, { at, type: 'sawtooth', from, attack: 0.012, hold: length * 0.3, decay: length * 0.7, gain: gain * 0.26, lowpass: 420 });
        kit.tone(out, { at, from: from / 2 < 30 ? from : from / 2, attack: 0.01, decay: length, gain: gain * 0.28 });
        return;
      case 'lead':
      case 'echo':
        return this.lead(kind, at, from, length, gain);
      case 'drum':
        kit.tone(out, { at, from: 128, to: 42, slide: 0.12, decay: 0.42, gain: gain * 0.75 });
        kit.hiss(out, { at, filter: 'lowpass', from: 900, to: 120, decay: 0.12, gain: gain * 0.4 });
        return;
      case 'rim':
        kit.tone(out, { at, type: 'triangle', from: 420, to: 260, decay: 0.07, gain: gain * 0.3 });
        kit.hiss(out, { at, from: 1700, q: 2, decay: 0.06, gain: gain * 0.35 });
        return;
      case 'tick':
        kit.hiss(out, { at, filter: 'highpass', from: 6200, decay: 0.035, gain: gain * 0.18 });
    }
  }

  private lead(kind: BossKind, at: number, from: number, length: number, gain: number): void {
    const out = this.bus!;
    switch (SCORES[kind].leadTone) {
      case 'glass':
        return this.kit.bell(out, { at, pitch: from, ratio: 3.01, bright: 0.9, decay: Math.max(0.9, length * 2.5), gain: gain * 0.2 });
      case 'reed':
        return this.kit.tone(out, { at, type: 'triangle', from, attack: 0.06, hold: length * 0.5, decay: length * 0.6, gain: gain * 0.24, vibrato: 16 });
      case 'horn':
        for (const detune of [-6, 6]) this.kit.tone(out, { at, type: 'sawtooth', from, detune, attack: 0.05, hold: length * 0.45, decay: length * 0.6, gain: gain * 0.12, lowpass: 1300, vibrato: 9 });
    }
  }
}
