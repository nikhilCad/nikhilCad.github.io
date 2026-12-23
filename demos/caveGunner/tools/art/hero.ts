import { DEATH_ROW, HERO_FRAME, HERO_PIVOT, heroPose, type Arm, type HeroPose } from '../../src/heroPose.ts';
import { TAU, blade, crease, dissolve, ellipse, glow, linear, limb, lit, rope, shape, type Ctx } from './draw.ts';
import { warped } from './warp.ts';

const CX = 96;
const GROUND = 164;
const RIM = 'rgba(214,240,255,0.9)';
const EYE = '255,206,110';

type Pose = HeroPose;

export function paintHero(ctx: Ctx, col: number, row: number): void {
  const found = heroPose(row, col);
  if (!found) return;
  const { pose, view } = found;
  const { padX, padY } = HERO_FRAME;
  warped(ctx, { w: 192, h: 192, padX, padY }, pose.warp, HERO_PIVOT, (c) => ({ side, down: front, up: back })[view](c, pose));
  if (row === DEATH_ROW) dissolve(ctx, Math.max(0, (col - 2) / 9), GROUND + padY, EYE);
}

/** Painted strip that the game bends along the simulated scarf. */
export function paintScarf(ctx: Ctx): void {
  ctx.fillStyle = linear(ctx, 0, 0, 256, 0, '#f2674f', '#d8434a', '#a52c40', '#6f1c38');
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(70, 3, 170, 4, 236, 7);
  ctx.lineTo(250, 10);
  ctx.lineTo(238, 15);
  ctx.lineTo(253, 21);
  ctx.lineTo(236, 26);
  ctx.bezierCurveTo(170, 29, 70, 29, 0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'round';
  for (const [y, colour, width] of [[8, 'rgba(255,190,160,0.7)', 2], [14, 'rgba(110,20,45,0.5)', 3], [21, 'rgba(110,20,45,0.6)', 3.5]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.bezierCurveTo(80, y - 3, 150, y + 3, 225, y);
    ctx.stroke();
  }
}

/** Bare arm. In a smear frame the hand is drawn several times along its path. */
function drawArm(l: Ctx, x: number, y: number, { angle, reach, fan }: Arm, turn = 0): void {
  const copies = fan ? 4 : 1;
  for (let i = copies - 1; i >= 0; i--) {
    const a = angle + turn - i * 0.42 * (angle > 0 ? -1 : 1);
    const r = reach - i * 3;
    l.globalAlpha = 1 - i * 0.24;
    l.fillStyle = '#3b4866';
    limb(l, x, y, x + Math.cos(a - 0.5) * r * 0.55, y + Math.sin(a - 0.5) * r * 0.55, x + Math.cos(a) * r, y + Math.sin(a) * r, 14, 8);
    l.fillStyle = '#d8c3a5';
    ellipse(l, x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4), 7, 6, a);
  }
  l.globalAlpha = 1;
}

function leg(ctx: Ctx, hipX: number, hipY: number, footX: number, footY: number, far: boolean, toe: number): void {
  ctx.strokeStyle = far ? '#141829' : '#232b45';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo((hipX + footX) / 2 + 3, (hipY + footY) / 2, footX, footY - 4);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ellipse(ctx, footX + toe, footY - 4, 8.4, 5);
}

const cloth = (ctx: Ctx, top: number) => linear(ctx, CX - 20, top, CX + 14, 152, '#6d7fae', '#3f4d7c', '#222a4c');
const hood = (ctx: Ctx, y: number) => linear(ctx, CX - 26, y - 38, CX + 24, y + 30, '#f2f6fa', '#c3d1e4', '#7388ae');
const FACE = ['#070914', '#12172c'];

/** Two turns of a scarf that is too long for its owner. The free end is simulated in the game. */
function wrap(l: Ctx, x: number, y: number, half: number): void {
  l.fillStyle = '#b8323f';
  shape(l, x, y + 5, [[-half + 2, 0], [0, -5], [half - 2, 0], [half - 6, 7], [0, 9], [-half + 6, 7]]);
  l.fillStyle = linear(l, x, y - 8, x, y + 8, '#ff7a5c', '#d8434a');
  shape(l, x, y, [[-half, 0], [-half * 0.5, -6], [half * 0.5, -7], [half, -1], [half * 0.6, 6], [-half * 0.5, 7]]);
  crease(l, 1.6, x, y, [-half * 0.7, 2], [0, 2.5], [half * 0.6, -1]);
}

function knot(l: Ctx, x: number, y: number): void {
  l.fillStyle = '#d8434a';
  ellipse(l, x, y, 9, 8);
}

export { side as heroSide };

/** Everything below the scarf, on the ground: the cloak pools behind, the knees are up, and the hands are held out to the fire. */
function seatedBody(ctx: Ctx, p: number, bob: number, lean: number): void {
  const warm = Math.sin(p) * 1.5;
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = '#141829';
    rope(l, [[CX + 4, 156], [CX + 27, 139], [CX + 39, 158]], 11, 8);
    ellipse(l, CX + 43, GROUND - 4, 9, 5);
    l.fillStyle = '#232b45';
    rope(l, [[CX, 158], [CX + 21, 141], [CX + 31, 159]], 12, 9);
    ellipse(l, CX + 35, GROUND - 3, 9.5, 5.4);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    l.fillStyle = cloth(l, 92 + bob);
    shape(l, CX + lean, 0, [[-9, 96 + bob], [10, 96 + bob], [19, 138], [24, 150], [17, 161], [4, 158], [-8, 165], [-22, 160], [-36, 166], [-50, 163], [-38, 153], [-24, 138]]);
    crease(l, 2, CX + lean, 0, [-6, 132], [-14, 146], [-26, 157]);
    crease(l, 2, CX + lean, 0, [4, 134], [4, 146], [-1, 156]);
  });
  lit(ctx, RIM, 1.5, 2, (l) => {
    for (const [dx, dy] of [[4, -5], [0, 0]]) {
      l.fillStyle = '#3b4866';
      rope(l, [[CX + 7 + dx, 134 + dy], [CX + 20 + dx, 143 + dy], [CX + 35 + dx, 135 + dy + warm]], 11, 8);
      l.fillStyle = '#d8c3a5';
      ellipse(l, CX + 40 + dx, 132 + dy + warm, 6.5, 5.6, -0.6);
    }
  }, 0.55);
}

function side(ctx: Ctx, { p, bob, lean, near, far, drag, flutter, arm, seated }: Pose): void {
  const y = 71 + bob;
  const hx = CX + 4 + lean;
  const flap = (phase: number, amp: number) => (Math.sin(p * 2 + phase) * amp * flutter) / 6;

  if (seated) seatedBody(ctx, p, bob, lean);
  else lit(ctx, RIM, 2, 3, (l) => {
    leg(l, CX + lean * 0.4, 136 + bob, CX + far[0], GROUND - far[1], true, 3);
    leg(l, CX + 1 + lean * 0.4, 136 + bob, CX + near[0], GROUND - near[1], false, 3);
    // Narrow at the neck, wide at the hem, torn into long points behind.
    l.fillStyle = cloth(l, 92 + bob);
    l.beginPath();
    l.moveTo(CX - 7 + lean, 94 + bob);
    l.bezierCurveTo(CX - 16, 112 + bob, CX - 24 - drag * 0.6, 128 + bob, CX - 40 - drag * 1.05 + flap(0.6, 5), 149 + bob + flap(0, 7));
    l.quadraticCurveTo(CX - 28 - drag * 0.6, 143 + bob, CX - 22 - drag * 0.5, 139 + bob + flap(1, 4));
    l.quadraticCurveTo(CX - 19 - drag * 0.4, 148 + bob, CX - 14 - drag * 0.35, 155 + bob + flap(2, 3));
    l.quadraticCurveTo(CX - 7, 146 + bob, CX, 142 + bob);
    l.quadraticCurveTo(CX + 6, 149 + bob, CX + 12, 153 + bob - flap(2, 3));
    l.quadraticCurveTo(CX + 18, 145 + bob, CX + 28 + lean * 0.4, 142 + bob);
    l.bezierCurveTo(CX + 26 + lean, 122 + bob, CX + 19 + lean, 106 + bob, CX + 13 + lean, 94 + bob);
    l.closePath();
    l.fill();
    crease(l, 2, 0, bob, [CX - 2 + lean, 108], [CX - 10 - drag * 0.2, 124], [CX - 18 - drag * 0.45, 137]);
    crease(l, 2, 0, bob, [CX + 7 + lean, 110], [CX + 6 - drag * 0.1, 126], [CX + 1 - drag * 0.1, 140]);
  });
  lit(ctx, RIM, 2, 3, (l) => {
    knot(l, CX - 11 + lean, 101 + bob);
    wrap(l, CX + 4 + lean, 99 + bob, 22);
  }, 0.55);
  lit(ctx, RIM, 2, 3, (l) => {
    // The hood is most of the wanderer, and its tip droops like a wilted leaf.
    const tail = drag * 0.6;
    l.fillStyle = hood(l, y);
    shape(l, hx, y, [[29, -2], [24, -21], [8, -35], [-12, -36], [-32 - tail * 0.5, -32 + flap(0.6, 3)], [-50 - tail * 0.9, -18 + flap(0.3, 6)], [-57 - tail, 2 + flap(0, 10)], [-49 - tail * 0.9, 5 + flap(0, 9)],
      [-43 - tail * 0.7, -7 + flap(0.4, 5)], [-31 - tail * 0.2, -9], [-28, 6], [-19, 23], [0, 30], [19, 25]]);
    crease(l, 2, hx, y, [-16, -31], [-27, -20], [-29, -6]);
    crease(l, 1.8, hx, y, [-15, 10], [-9, 14]);
    crease(l, 1.8, hx, y, [-15, 14], [-9, 10]);
    l.fillStyle = '#5f739c';
    ellipse(l, hx + 10, y + 5, 19.5, 21, -0.06);
    l.fillStyle = linear(l, hx, y - 16, hx, y + 24, ...FACE);
    ellipse(l, hx + 11.5, y + 5.5, 17, 18.6, -0.06);
  });
  if (arm) lit(ctx, RIM, 1.5, 2, (l) => drawArm(l, CX + 10 + lean, 113 + bob, arm), 0.55);
}

function body(l: Ctx, { p, bob, near, far, drag, flutter }: Pose, sway: number): void {
  const spread = (x: number) => Math.min(9, Math.max(0, Math.abs(x) - 8) * 0.4);
  leg(l, CX - 9, 136 + bob, CX - 9 - spread(far[0]), GROUND - far[1] * 0.8, false, 0);
  leg(l, CX + 9, 136 + bob, CX + 9 + spread(near[0]), GROUND - near[1] * 0.8, false, 0);
  const hem = (k: number) => (Math.sin(p * 2 + k) * flutter) / 1.5 - Math.abs(drag) * 0.12;
  const flare = Math.abs(drag) * 0.35;
  l.fillStyle = cloth(l, 92 + bob);
  l.beginPath();
  l.moveTo(CX - 11, 94 + bob);
  l.bezierCurveTo(CX - 18, 110 + bob, CX - 26 - flare, 128 + bob, CX - 36 - flare + sway, 146 + bob + hem(0));
  l.quadraticCurveTo(CX - 26 + sway, 144 + bob, CX - 20 + sway, 140 + bob + hem(1));
  l.quadraticCurveTo(CX - 15 + sway, 149 + bob, CX - 11 + sway, 155 + bob + hem(2));
  l.quadraticCurveTo(CX - 5 + sway, 147 + bob, CX + sway, 142 + bob + hem(3));
  l.quadraticCurveTo(CX + 6 + sway, 149 + bob, CX + 12 + sway, 153 + bob + hem(4));
  l.quadraticCurveTo(CX + 16 + sway, 145 + bob, CX + 21 + sway, 140 + bob + hem(5));
  l.quadraticCurveTo(CX + 27 + sway, 144 + bob, CX + 36 + flare + sway, 146 + bob + hem(6));
  l.bezierCurveTo(CX + 26 + flare, 128 + bob, CX + 18, 110 + bob, CX + 11, 94 + bob);
  l.closePath();
  l.fill();
  for (const k of [-1.1, 0.2, 1.3]) crease(l, 2, 0, bob, [CX + k * 7, 110], [CX + k * 11, 126], [CX + k * 14 + sway, 138]);
}

/** Hood from the front or the back. The tip hangs to one side. */
function hoodShape(l: Ctx, y: number, sway: number): void {
  l.fillStyle = hood(l, y);
  shape(l, CX, y, [[31, 3], [28, -18], [12, -34], [-8, -37], [-26 + sway * 0.4, -39], [-43 + sway, -27], [-48 + sway * 1.6, -8], [-41 + sway * 1.4, -7], [-37 + sway, -17], [-29, -17], [-31, 3], [-22, 23], [0, 30], [22, 23]]);
  crease(l, 2, CX, y, [-10, -33], [-22, -27], [-29, -17]);
}

function front(ctx: Ctx, pose: Pose): void {
  const { p, bob, arm, flutter } = pose;
  const y = 71 + bob;
  const sway = Math.sin(p) * flutter * 0.6;
  lit(ctx, RIM, 2, 3, (l) => body(l, pose, sway * 0.75));
  lit(ctx, RIM, 2, 3, (l) => {
    knot(l, CX - 14, 102 + bob);
    wrap(l, CX, 100 + bob, 23);
  }, 0.55);
  lit(ctx, RIM, 2, 3, (l) => {
    hoodShape(l, y, sway);
    l.fillStyle = '#5f739c';
    ellipse(l, CX, y + 6, 24, 20.5);
    l.fillStyle = linear(l, 0, y - 16, 0, y + 24, ...FACE);
    ellipse(l, CX, y + 7, 21.5, 18.4);
  });
  if (arm) lit(ctx, RIM, 1.5, 2, (l) => drawArm(l, CX + 10, 113 + bob, arm, Math.PI / 2), 0.55);
}

function back(ctx: Ctx, pose: Pose): void {
  const { p, bob, arm, flutter } = pose;
  const y = 71 + bob;
  const sway = Math.sin(p) * flutter * 0.6;
  if (arm) lit(ctx, RIM, 1.5, 2, (l) => drawArm(l, CX - 6, 106 + bob, arm, -Math.PI / 2), 0.55);
  lit(ctx, RIM, 2, 3, (l) => body(l, pose, sway * 0.75));
  lit(ctx, RIM, 2, 3, (l) => {
    wrap(l, CX, 100 + bob, 23);
    knot(l, CX + 6, 103 + bob);
  }, 0.55);
  lit(ctx, RIM, 2, 3, (l) => {
    hoodShape(l, y, sway);
    crease(l, 2.2, CX, y, [0, -30], [6, 0], [1, 26]);
    for (const k of [-10, 0, 10]) crease(l, 1.7, CX + 5, y + k, [-4, 1], [4, -1]);
  });
}

export function paintWisp(ctx: Ctx, col: number): void {
  const p = (col / 8) * TAU;
  glow(ctx, 48, 48, 46 + Math.sin(p) * 2, '150,255,226', 0.75);
  ctx.fillStyle = 'rgba(190,255,238,0.55)';
  for (const s of [-1, 1]) {
    const spread = 15 + Math.sin(p * 2) * 6;
    blade(ctx, 48, 48, 48 + s * spread, 34, 48 + s * (spread + 9), 28 + Math.sin(p * 2) * 7, 8);
    blade(ctx, 48, 50, 48 + s * spread * 0.7, 58, 48 + s * spread, 66 - Math.sin(p * 2) * 4, 5);
  }
  ctx.fillStyle = '#f4fffb';
  ellipse(ctx, 48, 48, 7 + Math.sin(p), 8 + Math.cos(p));
}

export function paintMoth(ctx: Ctx, col: number): void {
  const open = 0.35 + 0.65 * Math.abs(Math.cos((col / 6) * Math.PI));
  glow(ctx, 32, 32, 28, '220,235,255', 0.28);
  for (const s of [-1, 1]) {
    ctx.fillStyle = 'rgba(226,238,255,0.85)';
    blade(ctx, 32, 31, 32 + s * 14 * open, 16, 32 + s * 22 * open, 21, 12);
    ctx.fillStyle = 'rgba(160,185,225,0.8)';
    blade(ctx, 32, 33, 32 + s * 11 * open, 40, 32 + s * 14 * open, 47, 9);
  }
  ctx.fillStyle = '#39415e';
  ellipse(ctx, 32, 32, 2.6, 8);
}

export function paintDust(ctx: Ctx, col: number): void {
  const t = col / 5;
  const fade = (1 - t) ** 1.4 * 0.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4;
    const d = 6 + t * 24;
    glow(ctx, 48 + Math.cos(a) * d, 56 + Math.sin(a) * d * 0.45 - t * 12, 10 + t * 12, '176,190,206', fade);
  }
}
