import { MathUtils } from 'three';

const { clamp, smoothstep } = MathUtils;

export const G = 9.81;
export const MAX_G = 9;
/** Throttle position where the afterburner lights. */
export const BURNER = 0.8;
const CORNER = 170;
const MAX_ALPHA = (25 * Math.PI) / 180;
const TOP_SPEED = 385;
const INDUCED = 0.0125;

const air = (y) => Math.exp(-Math.max(y, 0) / 9500);

/** Highest load the wing can carry before it stalls, in g. */
export const wingLimit = (speed, y) => MAX_G * (speed / CORNER) ** 2 * air(y);

export const loadLimit = (speed, y) => Math.min(MAX_G, wingLimit(speed, y));

/** Angle between the nose and the flight path that gives this load. */
export const alphaFor = (g, speed, y) => clamp(g / wingLimit(speed, y), -0.5, 1.15) * MAX_ALPHA;

/** Thrust as a share of weight: dry power up to the detent, afterburner above it. */
function thrust(throttle, y) {
  const dry = 0.03 + 0.55 * clamp(throttle / BURNER, 0, 1);
  return (dry + 0.5 * smoothstep(throttle, BURNER, 1)) * air(y) ** 0.7;
}

/** Change of speed in m/s². Hard turns cost energy, and slow hard turns cost the most. */
export function acceleration({ speed, g, throttle, climb, y, brake = 0 }) {
  const q = (speed / TOP_SPEED) ** 2 * air(y);
  const drag = q * (1 + 1.6 * brake) + INDUCED * g * g * (240 / Math.max(speed, 60)) ** 2;
  return G * (thrust(throttle, y) - drag - climb);
}
