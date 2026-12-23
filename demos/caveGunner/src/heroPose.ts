import { warpPoint, type Warp } from './warp.ts';

export const VIEWS = ['side', 'down', 'up'] as const;
export type View = (typeof VIEWS)[number];

export interface Arm { angle: number; reach: number; /** Draws the hand several times along its path. */ fan?: boolean }
export interface HeroPose {
  /** Phase of cloth and breath. */
  p: number;
  bob: number;
  lean: number;
  /** Foot offsets from the middle: x, then height above the ground. */
  near: [x: number, lift: number];
  far: [x: number, lift: number];
  /** How far cloth trails behind the body. Negative: it swings ahead after a stop. */
  drag: number;
  flutter: number;
  arm: Arm | null;
  warp: Warp;
  /** On the ground, knees up, with both hands to a fire. */
  seated?: boolean;
}

const TAU = Math.PI * 2;
export const HERO_COLS = 12;
export const HERO_FRAME = { w: 256, h: 200, padX: 32, padY: 4 };
export const HERO_PIVOT = { x: 96, y: 164, height: 110 };
/** Pixels travelled in one run cycle. The frame follows the distance, so the feet grip the ground. */
export const STRIDE = 150;

type Key = [bob: number, lean: number, near: number, far: number, drag: number, bend: number, stretch: number, smear: number, arm?: [angle: number, reach: number, fan?: boolean]];

const FOREHAND: Key[] = [
  [5, -8, -4, -16, -8, -18, 0.91, 0, [-2.7, 24]],
  [0, 10, 22, -18, 18, 14, 1.08, 40, [-0.9, 40, true]],
  [4, 14, 27, -22, 26, 25, 0.95, 8, [0.5, 47]],
  [6, 13, 27, -22, 8, 27, 0.92, 0, [0.95, 40]],
  [4, 9, 22, -18, -15, 16, 0.98, 0, [1.25, 30]],
  [1, 4, 14, -11, -9, 5, 1.02, 0, [1.5, 20]],
  [0, 0, 8, -8, 4, -3, 1.02, 0],
];
const BACKHAND: Key[] = [
  [7, -4, 12, -12, -8, -13, 0.89, 0, [2.3, 22]],
  [-3, 10, 24, -16, 20, 12, 1.09, 40, [0.7, 40, true]],
  [-1, 13, 28, -20, 26, 19, 1.02, 8, [-0.45, 47]],
  [1, 11, 28, -20, 8, 20, 0.98, 0, [-0.95, 41]],
  [3, 7, 22, -16, -15, 12, 0.97, 0, [-1.3, 30]],
  [2, 3, 14, -11, -8, 4, 1, 0, [-1.7, 20]],
  [0, 0, 8, -8, 4, -3, 1.02, 0],
];
const OVERHEAD: Key[] = [
  [9, -6, 4, -17, -8, -15, 0.85, 0, [-2.9, 22]],
  [-7, -10, 1, -19, -14, -26, 1.12, 0, [-2.2, 36]],
  [-15, 12, 20, -14, 28, 16, 1.15, 46, [-0.6, 46, true]],
  [10, 18, 33, -28, 32, 35, 0.81, 0, [0.75, 49]],
  [11, 17, 33, -28, 12, 35, 0.83, 0, [0.85, 45]],
  [8, 12, 28, -22, -19, 23, 0.93, 0, [1.15, 34]],
  [3, 4, 16, -12, -9, 7, 1.01, 0, [1.4, 22]],
  [0, 0, 8, -8, 4, -3, 1.03, 0],
];
const DASH: Key[] = [
  [8, -4, 6, -11, -6, -12, 0.84, 0],
  [2, 16, -10, -28, 36, 36, 1.06, 58],
  [0, 18, -14, -32, 40, 42, 1, 44],
  [0, 15, -6, -28, 34, 34, 1, 26],
  [2, 9, 10, -22, 20, 18, 1, 8],
];
const SKID: Key[] = [
  [5, -8, 25, 2, -22, -19, 0.92, 0],
  [5, -7, 25, 2, -27, -16, 0.94, 0],
  [3, -3, 19, -2, -13, -8, 1.02, 0],
  [1, 0, 11, -6, 7, 3, 1.03, 0],
  [0, 0, 7, -7, 3, 1, 1, 0],
];
const HURT: Key[] = [
  [1, -14, 18, -6, -28, -36, 1.07, -26, [-0.7, 28]],
  [6, -12, 18, -9, -20, -29, 0.94, 0, [-0.3, 26]],
  [9, -6, 14, -10, 9, -12, 0.88, 0],
  [3, 0, 8, -8, 5, 2, 1.03, 0],
];
const DEATH: Key[] = [
  [0, -10, 16, -8, -20, -30, 1.08, 0],
  [3, -8, 16, -9, -14, -24, 0.98, 0],
  [12, 4, 12, -12, 8, 12, 0.82, 0],
  [15, 6, 12, -14, 4, 20, 0.76, 0],
];

interface Strip { keys: Key[]; /** Milliseconds per frame. Fast frames are short and strong poses are held. */ holds: number[] }
export const SWINGS: (Strip & { lands: number })[] = [
  { keys: FOREHAND, holds: [32, 20, 72, 50, 45, 45, 45], lands: 42 },
  { keys: BACKHAND, holds: [32, 20, 72, 50, 45, 45, 45], lands: 42 },
  { keys: OVERHEAD, holds: [42, 40, 22, 120, 70, 50, 50, 50], lands: 95 },
];
const MOVES = {
  dash: { keys: DASH, holds: [18, 45, 45, 42, 40] },
  skid: { keys: SKID, holds: [40, 55, 50, 50, 50] },
  hurt: { keys: HURT, holds: [45, 75, 70, 70] },
} satisfies Record<string, Strip>;

export type Move = keyof typeof MOVES | 0 | 1 | 2;
const strip = (move: Move): Strip => (typeof move === 'number' ? SWINGS[move] : MOVES[move]);
export const moveLength = (move: Move) => strip(move).holds.reduce((a, b) => a + b, 0);

const START: Record<Move, (view: number) => number> = {
  0: (v) => (6 + v) * HERO_COLS,
  1: (v) => (9 + v) * HERO_COLS,
  2: (v) => (12 + v) * HERO_COLS,
  dash: (v) => (15 + v) * HERO_COLS,
  skid: (v) => (15 + v) * HERO_COLS + 5,
  hurt: (v) => 18 * HERO_COLS + v * 4,
};
export const DEATH_ROW = 19;
const SIT_ROW = 20;
export const HERO_ROWS = 21;
const SIT = { frames: 10, frameMs: 190, riseMs: 55 };
/** Time to get up from a fire. It never holds the player back. */
export const RISE_MS = (HERO_COLS - SIT.frames) * SIT.riseMs;
export const sitFrame = (time: number) => SIT_ROW * HERO_COLS + (Math.floor(time / SIT.frameMs) % SIT.frames);
export const riseFrame = (elapsed: number) => SIT_ROW * HERO_COLS + SIT.frames + Math.min(HERO_COLS - SIT.frames - 1, Math.floor(elapsed / SIT.riseMs));

/** Frame of a one-shot move after `elapsed` milliseconds. The last pose stays. */
export function moveFrame(move: Move, view: View, elapsed: number): number {
  const { holds } = strip(move);
  let i = 0;
  for (let left = elapsed; i < holds.length - 1 && left >= holds[i]; i++) left -= holds[i];
  return START[move](VIEWS.indexOf(view)) + i;
}

export const idleFrame = (view: View, time: number) => VIEWS.indexOf(view) * HERO_COLS + (Math.floor(time / 105) % HERO_COLS);
export const runFrame = (view: View, travelled: number) => (3 + VIEWS.indexOf(view)) * HERO_COLS + (Math.floor((travelled / STRIDE) * HERO_COLS) % HERO_COLS);

/** One foot in the run: it is dragged back while it carries weight, then swings through. */
function foot(t: number): [number, number] {
  const carry = 0.42;
  if (t < carry) return [27 * (1 - (2 * t) / carry), 0];
  const u = (t - carry) / (1 - carry);
  const ease = u * u * (3 - 2 * u);
  return [-27 + 54 * ease, Math.sin(Math.PI * u) * 21 * (1.2 - 0.4 * u)];
}

function keyed([bob, lean, near, far, drag, bend, stretch, smear, arm]: Key, view: View, p: number): HeroPose {
  const side = view === 'side';
  if (!side) {
    // Toward or away from the camera there is less room above the head.
    bob *= 0.6;
    stretch = 1 + (stretch - 1) * 0.7;
  }
  return {
    p, bob, lean: side ? lean : 0, near: [near, bob < -10 ? 12 : 0], far: [far, bob < -10 ? 9 : 0], drag, flutter: 3,
    arm: arm ? { angle: arm[0], reach: arm[1], fan: arm[2] } : null,
    warp: side ? { bend, stretch, smear: [smear, 0] } : { bend: bend * 0.25, stretch, smear: [0, view === 'down' ? smear * 0.45 : -smear * 0.45] },
  };
}

/** Pose in every frame of the hero sheet, or null for an empty frame. The painter draws from it, and the game places the eyes and scarf with it. */
export function heroPose(row: number, col: number): { pose: HeroPose; view: View } | null {
  if (row === SIT_ROW) {
    if (col >= SIT.frames) return { view: 'side', pose: keyed(col === SIT.frames ? [13, 6, 12, -10, 6, 12, 0.86, 0] : [9, 8, 12, -12, 8, 8, 1.04, 0], 'side', col * 0.9) };
    const p = (col / SIT.frames) * TAU;
    return { view: 'side', pose: {
      p, bob: 31 + Math.sin(p) * 1.4, lean: 1, near: [0, 0], far: [0, 0], drag: Math.sin(p - 1) * 2, flutter: 2, arm: null, seated: true,
      warp: { bend: 5 + Math.sin(p - 0.6) * 2, stretch: 1, smear: [0, 0] },
    } };
  }
  const view = VIEWS[row === 18 ? Math.floor(col / 4) : row % 3];
  if (row < 3) {
    const p = (col / HERO_COLS) * TAU;
    return { view, pose: {
      p, bob: Math.sin(p) * 1.6, lean: 0, near: [7, 0], far: [-7, 0], drag: Math.sin(p - 1.1) * 3, flutter: 2, arm: null,
      warp: { bend: view === 'side' ? Math.sin(p - 0.7) * 2.5 : Math.sin(p) * 1.5, stretch: 1 + Math.sin(p - 0.5) * 0.022, smear: [0, 0] },
    } };
  }
  if (row < 6) {
    const t = col / HERO_COLS;
    // Weight falls just after each contact and the body flies just before the next one.
    const beat = Math.cos((t * 2 - 0.2) * TAU);
    return { view, pose: {
      p: t * TAU, bob: beat * 6 - 3, lean: view === 'side' ? 7 : 0, near: foot(t), far: foot((t + 0.5) % 1), drag: 18 - beat * 5, flutter: 6, arm: null,
      warp: { bend: view === 'side' ? 13 + beat * 4 : Math.sin(t * TAU) * 5, stretch: 1 - beat * 0.055, smear: [0, 0] },
    } };
  }
  const at = (keys: Key[], i: number, p = i * 0.9) => (keys[i] ? { view, pose: keyed(keys[i], view, p) } : null);
  if (row < 15) return at(SWINGS[Math.floor(row / 3) - 2].keys, col);
  if (row < 18) return col < 5 ? at(DASH, col) : at(SKID, col - 5);
  if (row === 18) return at(HURT, col % 4);
  return { view: 'down', pose: keyed(DEATH[Math.min(col, DEATH.length - 1)], 'side', col * 0.5) };
}

const place = (x: number, y: number, pose: HeroPose) => {
  const at = warpPoint(pose.warp, HERO_PIVOT, x + pose.lean, y + pose.bob);
  return { x: at.x + HERO_FRAME.padX, y: at.y + HERO_FRAME.padY };
};
const poseOf = (frame: number) => heroPose(Math.floor(frame / HERO_COLS), frame % HERO_COLS);

/** Middle of the eyes in a frame, in frame pixels. Null when the face is not visible. */
export function heroFace(frame: number): { x: number; y: number; view: 'side' | 'front' } | null {
  const found = poseOf(frame);
  if (!found || found.view === 'up' || Math.floor(frame / HERO_COLS) === DEATH_ROW) return null;
  const side = found.view === 'side';
  return { ...place(side ? 114 : 96, side ? 77 : 78, found.pose), view: side ? 'side' : 'front' };
}

/** Where the scarf is tied, in frame pixels. */
export function heroNeck(frame: number): { x: number; y: number; view: View } | null {
  const found = poseOf(frame);
  if (!found) return null;
  const x = { side: 88, down: 82, up: 103 }[found.view];
  return { ...place(x, 101, found.pose), view: found.view };
}
