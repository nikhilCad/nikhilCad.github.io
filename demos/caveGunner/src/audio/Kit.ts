import { mulberry32 } from '../world/rng';

interface Envelope { at?: number; attack?: number; hold?: number; decay: number; gain: number }
export interface Tone extends Envelope { type?: OscillatorType; from: number; to?: number; /** Seconds to slide from `from` to `to`. */ slide?: number; detune?: number; lowpass?: number; vibrato?: number }
export interface Hiss extends Envelope { filter?: BiquadFilterType; from: number; to?: number; q?: number }
export interface Bell extends Envelope { pitch: number; ratio?: number; bright?: number }

/** A throat: buzzing cords, broken up by a growl, shaped by the mouth. */
export interface Throat {
  pitch: number;
  /** Extra cords, as shares of the pitch. */
  layers: number[];
  formants: [number, number, number];
  /** Growl: beats per second, and how deep they cut (0..1). */
  rough: number;
  grit: number;
  breath: number;
  drive: number;
}
interface Call { pitch: number[]; mouth: number[]; length: number; gain: number }

const FORMANTS = [{ q: 5, gain: 1 }, { q: 7, gain: 0.75 }, { q: 8, gain: 0.45 }];
/** Slow noise that keeps the pitch from standing still. */
const WAVER = { rate: 0.0016, cents: 90 };

const SILENCE = 0.0001;

/** Small synthesiser. All sound in the game is made here from oscillators and noise, so there are no audio files. */
export class Kit {
  readonly dry: GainNode;
  readonly wet: GainNode;
  private readonly noise: AudioBuffer;

  constructor(readonly ctx: BaseAudioContext, out: AudioNode) {
    const rng = mulberry32(77);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = rng() * 2 - 1;

    this.dry = ctx.createGain();
    this.dry.connect(out);
    this.wet = ctx.createGain();
    const cave = ctx.createConvolver();
    cave.buffer = this.cave(rng);
    this.wet.connect(cave).connect(out);
  }

  /** Output for one sound: `wet` is how much of the cave answers. */
  channel(gain: number, pan = 0, wet = 0.3): AudioNode {
    const { ctx } = this;
    const input = ctx.createGain();
    input.gain.value = gain;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const send = ctx.createGain();
    send.gain.value = wet;
    input.connect(panner).connect(this.dry);
    panner.connect(send).connect(this.wet);
    return input;
  }

  tone(out: AudioNode, { type = 'sine', from, to = from, slide, detune = 0, lowpass, vibrato = 0, ...envelope }: Tone): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    const { at, end } = this.times(envelope);
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + (slide ?? end - at));
    if (vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.detune);
      lfo.start(at);
      lfo.stop(end);
    }
    let node: AudioNode = osc;
    if (lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      node = osc.connect(filter);
    }
    node.connect(this.shape(envelope)).connect(out);
    osc.start(at);
    osc.stop(end);
  }

  hiss(out: AudioNode, { filter = 'bandpass', from, to = from, q = 1, ...envelope }: Hiss): void {
    const { ctx } = this;
    const source = this.noiseSource();
    const band = ctx.createBiquadFilter();
    band.type = filter;
    band.Q.value = q;
    const { at, end } = this.times(envelope);
    band.frequency.setValueAtTime(from, at);
    if (to !== from) band.frequency.exponentialRampToValueAtTime(to, end);
    source.connect(band).connect(this.shape(envelope)).connect(out);
    source.start(at, Math.random() * 1.5);
    source.stop(end);
  }

  /** Struck metal or glass: one oscillator bends the pitch of another. */
  bell(out: AudioNode, { pitch, ratio = 2.76, bright = 2.2, ...envelope }: Bell): void {
    const { ctx } = this;
    const { at, end } = this.times(envelope);
    const carrier = ctx.createOscillator();
    const modulator = ctx.createOscillator();
    const depth = ctx.createGain();
    carrier.frequency.value = pitch;
    modulator.frequency.value = pitch * ratio;
    depth.gain.setValueAtTime(pitch * bright, at);
    depth.gain.exponentialRampToValueAtTime(pitch * 0.02, at + envelope.decay * 0.6);
    modulator.connect(depth).connect(carrier.frequency);
    carrier.connect(this.shape(envelope)).connect(out);
    for (const osc of [carrier, modulator]) {
      osc.start(at);
      osc.stop(end);
    }
  }

  voice(out: AudioNode, { pitch, layers, formants, rough, grit, breath, drive }: Throat, call: Call): void {
    const { ctx } = this;
    const start = ctx.currentTime;
    const end = start + call.length;
    const curve = (points: number[], scale: number) => Float32Array.from(points, (p) => p * scale);
    const sources: AudioScheduledSourceNode[] = [];

    const cords = ctx.createGain();
    cords.gain.value = 1 / Math.sqrt(layers.length);
    const waver = this.noiseSource();
    waver.playbackRate.value = WAVER.rate;
    const cents = ctx.createGain();
    cents.gain.value = WAVER.cents;
    waver.connect(cents);
    sources.push(waver);
    for (const layer of layers) {
      const cord = ctx.createOscillator();
      cord.type = 'sawtooth';
      cord.frequency.setValueCurveAtTime(curve(call.pitch, pitch * layer), start, call.length);
      cents.connect(cord.detune);
      cord.connect(cords);
      sources.push(cord);
    }

    const growl = ctx.createGain();
    growl.gain.value = 1 - grit / 2;
    const beat = ctx.createOscillator();
    beat.type = 'triangle';
    beat.frequency.setValueCurveAtTime(curve(call.pitch, rough), start, call.length);
    const depth = ctx.createGain();
    depth.gain.value = grit / 2;
    beat.connect(depth).connect(growl.gain);
    sources.push(beat);
    cords.connect(growl);
    const air = this.noiseSource();
    const airLevel = ctx.createGain();
    airLevel.gain.value = breath * 0.5;
    air.connect(airLevel).connect(growl);
    sources.push(air);

    const teeth = ctx.createWaveShaper();
    teeth.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * drive) / Math.tanh(drive));
    formants.forEach((frequency, i) => {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = FORMANTS[i].q;
      band.frequency.setValueCurveAtTime(curve(call.mouth, frequency), start, call.length);
      const level = ctx.createGain();
      level.gain.value = FORMANTS[i].gain;
      growl.connect(band).connect(level).connect(teeth);
    });
    const attack = Math.min(0.09, call.length * 0.12);
    teeth.connect(this.shape({ attack, hold: call.length * 0.45, decay: call.length * 0.55 - attack, gain: call.gain })).connect(out);
    for (const source of sources) {
      if (source instanceof AudioBufferSourceNode) source.start(start, Math.random() * 1.5);
      else source.start(start);
      source.stop(end);
    }
  }

  noiseSource(): AudioBufferSourceNode {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    return source;
  }

  private times({ at = 0, attack = 0.004, hold = 0, decay }: Envelope) {
    const start = this.ctx.currentTime + at;
    return { at: start, end: start + attack + hold + decay };
  }

  private shape(envelope: Envelope): GainNode {
    const { attack = 0.004, hold = 0, gain } = envelope;
    const { at, end } = this.times(envelope);
    const node = this.ctx.createGain();
    node.gain.setValueAtTime(SILENCE, at);
    node.gain.exponentialRampToValueAtTime(gain, at + attack);
    node.gain.setValueAtTime(gain, at + attack + hold);
    node.gain.exponentialRampToValueAtTime(SILENCE, end);
    return node;
  }

  /** Echo of a large stone room: a few early walls, then a tail that gets darker. */
  private cave(rng: () => number): AudioBuffer {
    const { sampleRate } = this.ctx;
    const buffer = this.ctx.createBuffer(2, sampleRate * 2.6, sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sampleRate;
        low += (rng() * 2 - 1 - low) * (0.5 * Math.exp(-t * 1.6) + 0.04);
        data[i] = low * Math.exp(-t * 2.3) * Math.min(1, t * 60);
      }
      for (let i = 0; i < 7; i++) data[Math.floor((0.017 + rng() * 0.11) * sampleRate)] += (rng() - 0.5) * 0.9;
    }
    return buffer;
  }
}
