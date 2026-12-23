import type { Weights } from '../world/biome';
import type { Kit } from './Kit';

const GLIDE_S = 1.6;
const between = (a: number, b: number) => a + Math.random() * (b - a);

interface Region {
  /** Air: filtered noise that rises and falls slowly. */
  wind: { from: number; q: number; gain: number };
  drone: { pitches: number[]; type: OscillatorType; lowpass: number; gain: number };
  /** Average seconds between small sounds. */
  every: number;
  detail: (kit: Kit, out: AudioNode) => void;
}

/** Index matches the biome index. */
const REGIONS: Region[] = [
  {
    wind: { from: 380, q: 0.7, gain: 0.1 },
    drone: { pitches: [73.4, 110], type: 'triangle', lowpass: 420, gain: 0.05 },
    every: 1.7,
    detail: (kit, out) => {
      if (Math.random() < 0.82) {
        const from = between(700, 1500);
        kit.tone(out, { from, to: from * 1.7, slide: 0.05, attack: 0.002, decay: 0.09, gain: 0.3 });
        kit.tone(out, { at: between(0.09, 0.2), from: from * 1.2, to: from * 1.9, slide: 0.04, attack: 0.002, decay: 0.07, gain: 0.14 });
      } else kit.tone(out, { type: 'sawtooth', from: between(80, 120), to: between(60, 160), attack: 0.4, decay: 1.2, gain: 0.12, lowpass: 380, vibrato: 140 });
    },
  },
  {
    wind: { from: 1150, q: 3.5, gain: 0.05 },
    drone: { pitches: [92.5, 138.6, 196], type: 'sine', lowpass: 900, gain: 0.05 },
    every: 3.2,
    detail: (kit, out) => {
      const pitch = [554, 740, 831, 1109, 1245][Math.floor(Math.random() * 5)];
      if (Math.random() < 0.7) kit.bell(out, { pitch, ratio: 3.01, bright: 0.5, attack: 0.01, decay: 3.4, gain: 0.12 });
      else for (const detune of [-8, 9]) kit.tone(out, { type: 'triangle', from: pitch / 2, detune, attack: 1.6, decay: 2.4, gain: 0.05, vibrato: 14, lowpass: 900 });
    },
  },
  {
    wind: { from: 150, q: 0.6, gain: 0.22 },
    drone: { pitches: [55, 58.3], type: 'sawtooth', lowpass: 170, gain: 0.07 },
    every: 0.9,
    detail: (kit, out) => {
      if (Math.random() < 0.9) for (let i = 0, at = 0; i < 3; i++, at += between(0.02, 0.13)) kit.hiss(out, { at, from: between(1800, 5200), q: 3, attack: 0.001, decay: between(0.01, 0.04), gain: between(0.1, 0.35) });
      else kit.tone(out, { from: 48, to: 30, attack: 0.5, decay: 2.2, gain: 0.4 });
    },
  },
  {
    wind: { from: 620, q: 2.2, gain: 0.16 },
    drone: { pitches: [61.7, 92.5], type: 'sine', lowpass: 500, gain: 0.05 },
    every: 4.2,
    detail: (kit, out) => {
      if (Math.random() < 0.6) kit.hiss(out, { from: between(500, 800), to: between(900, 1300), q: 6, attack: 1.2, decay: 1.8, gain: 0.5 });
      else if (Math.random() < 0.6) kit.tone(out, { type: 'triangle', from: between(250, 300), to: 392, slide: 0.5, attack: 0.5, hold: 0.7, decay: 1.6, gain: 0.07, vibrato: 12, lowpass: 900 });
      else kit.hiss(out, { from: 2600, q: 5, attack: 0.001, decay: 0.07, gain: 0.3 });
    },
  },
  {
    wind: { from: 240, q: 0.8, gain: 0.12 },
    drone: { pitches: [65.4, 69.3], type: 'triangle', lowpass: 300, gain: 0.06 },
    every: 1.1,
    detail: (kit, out) => {
      const from = between(300, 640);
      if (Math.random() < 0.65) kit.tone(out, { from, to: from * 2.2, slide: 0.06, attack: 0.002, decay: 0.12, gain: 0.3 });
      else if (Math.random() < 0.7) [0, 0.13, 0.26].forEach((at) => kit.tone(out, { at, type: 'sawtooth', from: between(105, 120), to: 95, attack: 0.02, decay: 0.09, gain: 0.12, lowpass: 700 }));
      else kit.bell(out, { pitch: 185, ratio: 1.41, bright: 0.4, attack: 0.02, decay: 4, gain: 0.08 });
    },
  },
  {
    wind: { from: 520, q: 1.4, gain: 0.07 },
    drone: { pitches: [55, 82.7], type: 'sawtooth', lowpass: 260, gain: 0.05 },
    every: 1.2,
    detail: (kit, out) => {
      const roll = Math.random();
      if (roll < 0.45) [0, 0.04, 0.07, 0.15].forEach((at) => kit.hiss(out, { at: at + Math.random() * 0.02, from: between(3200, 5200), q: 4, attack: 0.001, decay: 0.03, gain: 0.4 }));
      else if (roll < 0.8) kit.tone(out, { type: 'triangle', from: between(110, 118), attack: 0.02, hold: between(0.1, 0.5), decay: 0.1, gain: 0.12, lowpass: 900 });
      else [0, 0.7].forEach((at, i) => kit.bell(out, { at, pitch: i ? 392 : 523, ratio: 2, bright: 0.3, attack: 0.02, decay: 1.6, gain: 0.07 }));
    },
  },
];

/** The breath of the cave. Regions fade into each other with the same weights as the light. */
export class Ambience {
  private readonly bus: GainNode;
  private readonly beds: GainNode[];
  private readonly fire: GainNode;
  private readonly rain: GainNode;
  private nextAt = 0;

  constructor(private readonly kit: Kit, private readonly level: number) {
    const { ctx } = kit;
    this.bus = ctx.createGain();
    this.bus.gain.value = level;
    this.bus.connect(kit.channel(1, 0, 0.3));
    this.beds = REGIONS.map(({ wind, drone }) => {
      const bed = ctx.createGain();
      bed.gain.value = 0;
      bed.connect(this.bus);
      const air = this.air(wind.from, wind.q, wind.gain, bed);
      this.waver(air.frequency, wind.from * 0.35, 0.07);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = drone.lowpass;
      const volume = ctx.createGain();
      volume.gain.value = drone.gain;
      tone.connect(volume).connect(bed);
      this.waver(volume.gain, drone.gain * 0.45, 0.053);
      drone.pitches.forEach((pitch, i) => {
        const osc = ctx.createOscillator();
        osc.type = drone.type;
        osc.frequency.value = pitch;
        osc.detune.value = i * 4;
        osc.connect(tone);
        osc.start();
      });
      return bed;
    });
    this.fire = ctx.createGain();
    this.fire.gain.value = 0;
    this.fire.connect(this.bus);
    this.air(520, 0.5, 0.35, this.fire);
    this.rain = ctx.createGain();
    this.rain.gain.value = 0;
    this.rain.connect(this.bus);
    this.air(3800, 0.4, 0.2, this.rain);
    this.air(900, 0.5, 0.12, this.rain);
  }

  /** `warmth` is 0..1, how close the nearest campfire is. `hushed` makes room for music. */
  update(weights: Weights, warmth: number, hushed: boolean, rain: number): void {
    const { ctx } = this.kit;
    const now = ctx.currentTime;
    this.beds.forEach((bed, i) => bed.gain.setTargetAtTime(weights[i], now, GLIDE_S));
    this.rain.gain.setTargetAtTime(rain, now, 0.8);
    this.fire.gain.setTargetAtTime(warmth ** 1.5, now, 0.3);
    this.bus.gain.setTargetAtTime(this.level * (hushed ? 0.3 : 1), now, 0.8);
    if (warmth > 0.2 && Math.random() < 0.06) this.crackle(warmth);
    if (now < this.nextAt || hushed) return;

    let pick = Math.random();
    const index = Math.max(0, weights.findIndex((w) => (pick -= w) < 0));
    const region = REGIONS[index];
    this.nextAt = now + between(0.3, 1.7) * region.every;
    region.detail(this.kit, this.kit.channel(this.level * between(0.5, 1), between(-0.9, 0.9), 0.9));
  }

  private crackle(warmth: number): void {
    this.kit.hiss(this.bus, { from: between(1500, 4500), q: 2.5, attack: 0.001, decay: between(0.01, 0.035), gain: 0.5 * warmth * between(0.4, 1) });
  }

  private air(frequency: number, q: number, gain: number, out: AudioNode): BiquadFilterNode {
    const { ctx } = this.kit;
    const source = this.kit.noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const volume = ctx.createGain();
    volume.gain.value = gain;
    source.connect(filter).connect(volume).connect(out);
    source.start();
    return filter;
  }

  private waver(target: AudioParam, depth: number, rate: number): void {
    const { ctx } = this.kit;
    const lfo = ctx.createOscillator();
    const amount = ctx.createGain();
    lfo.frequency.value = rate;
    amount.gain.value = depth;
    lfo.connect(amount).connect(target);
    lfo.start();
  }
}
