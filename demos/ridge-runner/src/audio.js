import { BURNER } from './aero.js';

const SOUND = 343;
const CALLS = { missile: 'Missile', pull: 'Pull up. Pull up.', stall: 'Speed. Speed.', damage: 'Warning. Warning.', bingo: 'Bingo.' };
const REPEAT = { missile: 2500, pull: 2200, stall: 3500, damage: 9000, bingo: 60000 };

/** All sounds are synthesised, and the voices come from the browser's speech engine. */
export class EngineAudio {
  constructor() {
    this.audible = false;
    this.called = {};
  }

  start() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = brown * 0.985 + (Math.random() * 2 - 1) * 0.12;
      data[i] = brown + (Math.random() * 2 - 1) * 0.12;
    }
    this.buffer = buffer;
    this.master = new GainNode(ctx, { gain: 0.5 });
    const limit = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8 });
    this.speakers = new GainNode(ctx, { gain: 0 });
    this.master.connect(limit).connect(this.speakers).connect(ctx.destination);
    this.mix = limit;

    this.rumble = this.noise({ type: 'lowpass', frequency: 160 }, 0.5);
    this.roar = this.noise({ type: 'lowpass', frequency: 900 }, 1);
    this.hiss = this.noise({ type: 'bandpass', frequency: 3200, Q: 0.5 }, 1.7);
    this.wind = this.noise({ type: 'bandpass', frequency: 700, Q: 0.4 }, 1.3);
    this.crackle = this.noise({ type: 'lowpass', frequency: 420 }, 0.33);
    // The afterburner crackles: a slow random signal opens and closes its volume.
    this.flutter = new GainNode(ctx, { gain: 0 });
    const chop = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate: 0.02 });
    chop.connect(this.flutter).connect(this.crackle.gain.gain);
    chop.start();
    this.whine = [1, 2.02, 3.01].map((ratio, i) => this.tone('sawtooth', 700 * ratio, 0, { ratio, level: [0.012, 0.007, 0.004][i] }));
    this.growl = this.tone('sawtooth', 420, 0);
    this.spike = this.tone('square', 900, 0);
  }

  noise(filter, rate) {
    const { ctx } = this;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.buffer, loop: true, playbackRate: rate });
    const shape = new BiquadFilterNode(ctx, filter);
    const gain = new GainNode(ctx, { gain: 0 });
    source.connect(shape).connect(gain).connect(this.master);
    source.start();
    return { source, shape, gain, rate };
  }

  tone(type, frequency, gain, more) {
    const { ctx } = this;
    const osc = new OscillatorNode(ctx, { type, frequency });
    const g = new GainNode(ctx, { gain });
    osc.connect(g).connect(this.master);
    osc.start();
    return { osc, gain: g, ...more };
  }

  get running() {
    return this.ctx?.state === 'running';
  }

  /** Filtered noise burst with an exponential tail. */
  hit(frequency, gain, seconds, delay = 0) {
    if (!this.running) return;
    const { ctx } = this;
    const t = ctx.currentTime + delay;
    const src = new AudioBufferSourceNode(ctx, { buffer: this.buffer });
    const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency });
    const g = new GainNode(ctx, { gain });
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    f.frequency.setValueAtTime(frequency, t);
    f.frequency.exponentialRampToValueAtTime(60, t + seconds);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random(), seconds);
  }

  gun() {
    const now = performance.now();
    if (now - (this.lastShot ?? 0) < 55) return;
    this.lastShot = now;
    this.hit(2600, 0.9, 0.07);
  }

  whoosh(distance = 0) {
    this.hit(3200, 1.2 / (1 + distance / 300), 1.1);
  }

  /** The sound of an explosion arrives late, like the distance says. */
  boom(distance, size) {
    this.hit(900 / (1 + distance / 2500), (2.6 * size) / (1 + distance / 500), 1.8 * size + 0.4, Math.min(distance / SOUND, 6));
  }

  beep(frequency, seconds) {
    if (!this.running) return;
    const o = new OscillatorNode(this.ctx, { type: 'square', frequency });
    o.connect(new GainNode(this.ctx, { gain: 0.05 })).connect(this.master);
    o.start();
    o.stop(this.ctx.currentTime + seconds);
  }

  /** Cockpit voice warning, at most once per interval. */
  warn(kind) {
    const now = performance.now();
    if (now - (this.called[kind] ?? -1e9) < REPEAT[kind]) return;
    this.called[kind] = now;
    this.speak(CALLS[kind], { pitch: 1.15, rate: 1.15, urgent: true });
  }

  speak(text, { pitch = 0.85, rate = 1.08, urgent = false } = {}) {
    if (!this.audible || !globalThis.speechSynthesis) return;
    if (urgent) speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    Object.assign(line, { pitch, rate, volume: 0.8, lang: 'en-GB' });
    speechSynthesis.speak(line);
  }

  set(on) {
    if (on && !this.ctx) this.start();
    if (on) this.ctx.resume();
    this.audible = on;
    if (this.speakers) this.speakers.gain.value = on ? 1 : 0;
    if (!on) globalThis.speechSynthesis?.cancel();
  }

  toggle() {
    this.set(!this.audible);
  }

  /** Silences the game while a menu is open. */
  hush(on) {
    if (this.master) this.master.gain.setTargetAtTime(on ? 0 : 0.5, this.ctx.currentTime, 0.08);
    if (on) globalThis.speechSynthesis?.cancel();
  }

  /** Game sound for a recording, also when the speakers are muted. The browser does not let voices be recorded. */
  stream() {
    if (!this.ctx) this.start();
    this.tap ??= this.mix.connect(new MediaStreamAudioDestinationNode(this.ctx));
    return this.tap.stream;
  }

  /** `closing` is the speed at which the jet approaches the camera, in m/s. */
  update({ throttle, distance, closing, speed, alpha, lock, painted, inside }) {
    if (!this.running) return;
    const t = this.ctx.currentTime;
    const ease = (param, value, time = 0.08) => param.setTargetAtTime(value, t, time);
    const near = Math.min(1, 26 / Math.max(distance, 1));
    const shift = Math.min(SOUND / Math.max(SOUND - Math.min(closing, 260), 60), 2.4);
    const burner = Math.max(0, (throttle - BURNER) / (1 - BURNER));
    const muffle = inside ? 0.45 : 1;
    ease(this.rumble.gain.gain, (0.5 + throttle * 0.9) * near * muffle);
    ease(this.roar.gain.gain, (0.1 + throttle * 0.55) * near * muffle);
    ease(this.roar.shape.frequency, (260 + throttle * 1300 * near) * shift * muffle);
    ease(this.hiss.gain.gain, (0.05 + throttle * 0.16) * near * muffle);
    ease(this.crackle.gain.gain, burner * 0.9 * near * muffle);
    ease(this.flutter.gain, burner * 1.6 * near * muffle);
    for (const layer of [this.rumble, this.roar, this.hiss, this.crackle]) ease(layer.source.playbackRate, layer.rate * shift, 0.05);
    for (const w of this.whine) {
      ease(w.osc.frequency, (520 + throttle * 620) * w.ratio * shift, 0.15);
      ease(w.gain.gain, w.level * near * (inside ? 1.2 : 0.8));
    }
    // Air over the canopy, and the buffet that warns of a stall.
    const buffet = Math.max(0, alpha - 0.2) * 5;
    ease(this.wind.gain.gain, ((speed / 380) ** 2 * 0.35 + buffet * (0.5 + 0.5 * Math.sin(t * 70))) * (inside ? 1 : near * 0.6), 0.03);
    ease(this.wind.shape.frequency, 350 + speed * 2.2);
    ease(this.growl.gain.gain, lock > 0 ? 0.012 + 0.022 * lock : 0, 0.05);
    ease(this.growl.osc.frequency, lock >= 1 ? 980 : 380 + lock * 160, 0.03);
    // Radar warning: a tick while a radar searches, a steady tone when it is about to fire.
    const tick = painted > 0.98 || (t * (2 + painted * 9)) % 1 < 0.3;
    ease(this.spike.gain.gain, painted > 0.03 && tick ? 0.018 : 0, 0.005);
    ease(this.spike.osc.frequency, painted > 0.98 ? 1250 : 820, 0.01);
  }
}
