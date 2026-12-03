// Procedural SFX. Everything is synthesised; no audio files.
export class AudioFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.beepT = 0;
    this.alertT = 0;
  }

  init() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.engineGain = this.loopNoise('bandpass', 380, 0.6);
    this.rumbleGain = this.loopNoise('lowpass', 140, 1);
    this.windGain = this.loopNoise('highpass', 1400, 0.4);
    this.gunGain = this.loopNoise('bandpass', 900, 1.5);

    this.gunLfo = ctx.createOscillator();
    this.gunLfo.type = 'square';
    this.gunLfo.frequency.value = 18;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.5;
    this.gunLfo.connect(lfoAmt).connect(this.gunGain.gain);
    this.gunLfo.start();

    this.toneOsc = ctx.createOscillator();
    this.toneOsc.type = 'sine';
    this.toneGain = ctx.createGain();
    this.toneGain.gain.value = 0;
    this.toneOsc.connect(this.toneGain).connect(this.master);
    this.toneOsc.start();

    this.alertOsc = ctx.createOscillator();
    this.alertOsc.type = 'square';
    this.alertOsc.frequency.value = 2100;
    this.alertGain = ctx.createGain();
    this.alertGain.gain.value = 0;
    this.alertOsc.connect(this.alertGain).connect(this.master);
    this.alertOsc.start();
  }

  loopNoise(type, freq, q) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    g.filter = f;
    return g;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
  }

  set(param, v, tc = 0.05) {
    param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  update(dt, s) {
    if (!this.ctx) return;
    const thr = Math.max(0, s.throttle);
    const on = s.alive ? 1 : 0;
    this.set(this.engineGain.gain, on * (0.08 + thr * 0.12));
    this.set(this.engineGain.filter.frequency, 300 + thr * 500 + s.speed);
    this.set(this.rumbleGain.gain, on * (0.25 + thr * 0.35));
    this.set(this.windGain.gain, on * (0.02 + s.inCloud * 0.18 + (s.speed / 400) * 0.03));

    this.beepT += dt;
    if (s.lockState === 'lock') {
      this.toneOsc.frequency.value = 1500;
      this.set(this.toneGain.gain, 0.06, 0.01);
    } else if (s.lockState === 'seek') {
      this.toneOsc.frequency.value = 1000;
      this.set(this.toneGain.gain, this.beepT % 0.22 < 0.07 ? 0.05 : 0, 0.005);
    } else {
      this.set(this.toneGain.gain, 0, 0.01);
    }

    this.alertT += dt;
    if (s.alertDist !== null && s.alive) {
      const period = Math.max(0.08, Math.min(0.5, s.alertDist / 6000));
      this.set(this.alertGain.gain, this.alertT % period < period * 0.5 ? 0.035 : 0, 0.004);
    } else {
      this.set(this.alertGain.gain, 0, 0.01);
    }
  }

  gun(on) {
    if (!this.ctx) return;
    this.set(this.gunGain.gain, on ? 0.5 : 0, 0.02);
  }

  burst(type, f0, f1, dur, vol) {
    if (!this.ctx || vol < 0.01) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  missileLaunch() {
    this.burst('bandpass', 1400, 200, 1.4, 0.7);
  }

  explosion(dist) {
    const vol = 1.2 / (1 + dist / 700);
    this.burst('lowpass', 1500, 60, 2.2, vol);
  }

  hit() {
    this.burst('lowpass', 600, 80, 0.6, 1.0);
  }
}
