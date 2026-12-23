import * as THREE from 'three';

const { damp, lerp, smoothstep } = THREE.MathUtils;
const HOLD = 75;
const RATE = 0.16;
const FREEZING = 2300;

// low/high: cloud band. shade: how much of the sky is closed. haze: 1 is clean alpine air.
const STATES = [
  { name: 'Fair', cover: 0.34, low: 2150, high: 4700, haze: 1, shade: 0, rain: 0, wet: 0, cold: 0 },
  { name: 'Showers', cover: 0.52, low: 1900, high: 4900, haze: 2.2, shade: 0.35, rain: 0.45, wet: 0.7, cold: 0 },
  { name: 'Thunderstorm', cover: 0.8, low: 1650, high: 3900, haze: 5, shade: 0.93, rain: 1, wet: 1, cold: 0 },
  { name: 'Snow', cover: 0.7, low: 1800, high: 3400, haze: 6, shade: 0.9, rain: 0.9, wet: 0.3, cold: 1 },
];
const KEYS = ['cover', 'low', 'high', 'haze', 'shade', 'rain', 'wet', 'cold'];
const GLOOM = new THREE.Vector3(0.34, 0.385, 0.45);
const CLEAR_SUN = new THREE.Vector3();
const CLEAR_AMB = new THREE.Vector3();

export class Weather {
  constructor(shared, world, audio) {
    this.shared = shared;
    this.audio = audio;
    CLEAR_SUN.fromArray(world.sunColor);
    CLEAR_AMB.fromArray(world.ambient).multiplyScalar(2.6);
    Object.assign(shared, {
      uSkyLut: { value: world.skyTex },
      uSunCol: { value: CLEAR_SUN.clone() },
      uSkyAmb: { value: CLEAR_AMB.clone() },
      uGloom: { value: GLOOM.clone() },
      uCloudBand: { value: new THREE.Vector2(2700, 3900) },
      uCover: { value: 0 },
      uOvercast: { value: 0 },
      uHaze: { value: 1 },
      uWet: { value: 0 },
      uPrecip: { value: 0 },
      uCold: { value: 0 },
      uSnowfall: { value: 0 },
      uFlash: { value: 0 },
    });
    this.now = { ...STATES[0] };
    this.set(0, true);
    this.nextBolt = 6;
    this.flash = 0;
    this.echo = 0;
    this.sun = 1;
    this.apply(0, 0);
  }

  get name() {
    return STATES[this.index].name;
  }

  set(index, instant = false) {
    this.index = index % STATES.length;
    this.held = 0;
    if (instant) Object.assign(this.now, STATES[this.index]);
  }

  update(dt, altitude) {
    this.held += dt;
    if (this.held > HOLD && !this.fixed) this.set(this.index + 1);
    const goal = STATES[this.index];
    for (const k of KEYS) this.now[k] = damp(this.now[k], goal[k], RATE, dt);
    this.lightning(dt);
    this.apply(altitude, dt);
  }

  apply(altitude, dt) {
    const { shared: s, now: n } = this;
    // Above the cloud deck the sun is out and nothing falls.
    const under = 1 - smoothstep(altitude, n.high - 500, n.high + 100);
    s.uCover.value = n.cover;
    s.uCloudBand.value.set(n.low, n.high);
    s.uOvercast.value = n.shade * under;
    s.uHaze.value = lerp(1, n.haze, under);
    s.uWet.value = n.wet * (1 - n.cold);
    s.uSnowfall.value = n.cold;
    s.uPrecip.value = n.rain * under;
    s.uCold.value = Math.max(n.cold, smoothstep(altitude, FREEZING - 250, FREEZING + 250));
    s.uFlash.value = this.flash;
    this.sun = damp(this.sun, 1 - 0.93 * s.uOvercast.value, 3, dt || 10);
    s.uSkyAmb.value.lerpVectors(CLEAR_AMB, GLOOM, s.uOvercast.value).addScalar(this.flash * 0.35);
  }

  lightning(dt) {
    this.flash = Math.max(0, damp(this.flash, 0, 7, dt));
    if (this.echo > 0) {
      this.echo -= dt;
      if (this.echo <= 0) this.audio.boom(900, 2.2);
    }
    if (this.now.rain < 0.8 || this.now.cold > 0.3) return;
    this.nextBolt -= dt;
    if (this.nextBolt > 0) return;
    this.flash = 0.5 + Math.random() * 0.5;
    this.echo = 0.8 + Math.random() * 2;
    this.nextBolt = 6 + Math.random() * 12;
  }
}
