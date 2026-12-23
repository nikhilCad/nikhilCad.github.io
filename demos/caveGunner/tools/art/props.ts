import { createCanvas } from '@napi-rs/canvas';
import { TAU, blade, ellipse, glow, limb, linear, lit, plant, rngFor, rope, shape, type Ctx } from './draw.ts';

export function paintGrass(ctx: Ctx, col: number): void {
  const rng = rngFor('grass', col);
  lit(ctx, 'rgba(190,255,232,0.5)', 1, 2, (l) => {
    const n = 11 + Math.floor(rng() * 5);
    const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => (i % 2) - (j % 2));
    for (const i of order) {
      const t = i / (n - 1) - 0.5;
      const back = i % 2 === 0;
      const x = 64 + t * 30;
      const y = 104 - t * t * 14;
      const height = (1 - Math.abs(t) * 0.95) * 56 + rng() * 24;
      const lean = t * 74 + (rng() - 0.5) * 20;
      const droop = Math.abs(lean) * 0.22;
      l.fillStyle = linear(l, x, y, x + lean, y - height, '#0a1c22', back ? '#16444a' : '#1f6460', back ? '#2c7a74' : '#66bfa6');
      blade(l, x, y, x + lean * 0.12, y - height * 0.85, x + lean, y - height + droop, 5.5 + rng() * 2);
    }
  }, 0.4);
  plant(ctx, 104);
}

/** Fern leaf: a bent stem, pointed leaflets that shrink toward the tip, and a tip that rolls up like a young fern. */
function frond(l: Ctx, x: number, y: number, angle: number, length: number, curl: number, colours: [string, string]): void {
  const n = 13;
  const roll = Math.sign(curl || 1);
  let px = x;
  let py = y;
  let a = angle;
  const spine: { x: number; y: number; a: number; t: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    px += Math.cos(a) * (length / n);
    py += Math.sin(a) * (length / n);
    spine.push({ x: px, y: py, a, t });
    a += curl / n;
  }
  for (const s of spine) {
    if (s.t < 0.12) continue;
    const leaf = length * 0.31 * Math.sin(Math.PI * (0.16 + s.t * 0.8)) ** 0.8;
    for (const side of [-1, 1]) {
      const la = s.a + side * (1.12 - s.t * 0.25);
      const tx = s.x + Math.cos(la) * leaf;
      const ty = s.y + Math.sin(la) * leaf + leaf * 0.22;
      l.fillStyle = side === roll ? colours[0] : colours[1];
      blade(l, s.x, s.y, (s.x + tx) / 2 + Math.cos(s.a) * leaf * 0.18, (s.y + ty) / 2 + Math.sin(s.a) * leaf * 0.18, tx, ty, Math.max(2, leaf * 0.13));
    }
  }
  l.strokeStyle = colours[0];
  l.lineWidth = 3;
  l.beginPath();
  l.moveTo(x, y);
  for (const s of spine) l.lineTo(s.x, s.y);
  let r = length * 0.075;
  for (let i = 0; i < 16; i++) {
    a += roll * 0.42;
    px += Math.cos(a) * r * 0.42;
    py += Math.sin(a) * r * 0.42;
    r *= 0.93;
    l.lineTo(px, py);
  }
  l.stroke();
}

export function paintFern(ctx: Ctx, col: number): void {
  const rng = rngFor('fern', col);
  const n = 4 + (col % 2);
  const order = Array.from({ length: n }, (_, i) => i / (n - 1) - 0.5).sort((a, b) => Math.abs(b) - Math.abs(a));
  order.forEach((t, i) => {
    const tone: [string, string] = i / n < 0.5 ? ['#17484a', '#236360'] : ['#2c7a70', '#5fb896'];
    // Each leaf has its own outline, so the plant does not melt into one lump.
    lit(ctx, 'rgba(190,255,225,0.6)', 1, 1.5, (l) => frond(l, 120 + t * 14, 166, -Math.PI / 2 + t * 2, (92 + rng() * 34) * (1 - Math.abs(t) * 0.62), (t || 0.12) * 1.7, tone), 0.45);
  });
  plant(ctx, 190, 34);
}

/** One-off drawings on bare ground. Each row belongs to a region: pebbles, a crack, a keepsake of the dead, a trace of the place. */
export function paintLitter(ctx: Ctx, col: number, row: number): void {
  const rng = rngFor('litter', row * 4 + col);
  const paint = [['#6f9a8c', '#3b6a62'], ['#9486c8', '#5a4c94'], ['#8a6a62', '#533c40'], ['#a8bcdc', '#6c84b0'], ['#84885e', '#525a40'], ['#8088b4', '#4a5080']][row];
  const line = (points: number[][], width: number) => {
    ctx.strokeStyle = 'rgba(12,14,28,0.8)';
    for (let i = 1; i < points.length; i++) {
      ctx.lineWidth = width * (1 - (i - 1) / points.length);
      ctx.beginPath();
      ctx.moveTo(points[i - 1][0], points[i - 1][1]);
      ctx.lineTo(points[i][0], points[i][1]);
      ctx.stroke();
    }
  };
  if (col === 0) {
    lit(ctx, 'rgba(226,236,246,0.6)', 1, 1.5, (l) => {
      for (let i = 0; i < 6; i++) {
        l.fillStyle = paint[i % 2];
        const r = i === 0 ? 11 : 2.5 + rng() * 4.5;
        ellipse(l, 64 + (rng() - 0.5) * 78, 52 + (rng() - 0.5) * 34, r, r * 0.66, (rng() - 0.5) * 0.6);
      }
    }, 0.45);
  } else if (col === 1) {
    const split = (x: number, y: number, a: number, length: number, width: number) => {
      const points = [[x, y]];
      for (let i = 0; i < length; i++) {
        a += (rng() - 0.5) * 1.3;
        x += Math.cos(a) * 11;
        y += Math.sin(a) * 6;
        points.push([x, y]);
        if (width > 2 && rng() < 0.4) split(x, y, a + (rng() < 0.5 ? 1 : -1), 2, width * 0.55);
      }
      line(points, width);
    };
    split(18, 44 + rng() * 12, 0, 8, 3.4);
  } else if (col === 2) {
    lit(ctx, 'rgba(255,250,235,0.6)', 1, 1.5, (l) => {
      l.fillStyle = '#b8ae9c';
      if (row % 2) {
        limb(l, 40, 58, 62, 44, 88, 46, 5, 5);
        for (const [x, y] of [[38, 55], [39, 62], [90, 43], [91, 50]]) ellipse(l, x, y, 4.4, 3.8);
      } else {
        for (let i = 0; i < 4; i++) limb(l, 42 + i * 12, 62, 38 + i * 12, 38 - (i % 2) * 4, 54 + i * 12, 34, 3.6, 2);
        limb(l, 36, 62, 60, 66, 92, 60, 4.5, 3);
      }
    }, 0.45);
  } else if (row === 0 || row === 4) {
    lit(ctx, 'rgba(230,255,220,0.5)', 1, 1.5, (l) => {
      for (let i = 0; i < 5; i++) {
        const x = 30 + rng() * 68;
        const y = 34 + rng() * 34;
        const a = rng() * TAU;
        l.fillStyle = [paint[0], '#a89a5c', paint[1]][i % 3];
        blade(l, x, y, x + Math.cos(a) * 7 + 3, y + Math.sin(a) * 5 - 3, x + Math.cos(a) * 16, y + Math.sin(a) * 10, 6);
      }
    }, 0.4);
  } else if (row === 5) {
    ctx.strokeStyle = '#14122a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(14, 60);
    ctx.bezierCurveTo(60, 20, 96, 80, 62, 66);
    ctx.bezierCurveTo(34, 52, 90, 36, 116, 50);
    ctx.stroke();
    ctx.strokeStyle = '#6a64a4';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    // An old ring of signs, half worn away.
    ctx.strokeStyle = row === 3 ? 'rgba(70,92,140,0.75)' : 'rgba(16,14,32,0.7)';
    for (let i = 0; i < 13; i++) {
      if (rng() < 0.3) continue;
      const a = (i / 13) * TAU;
      ctx.lineWidth = 1.5 + rng() * 2;
      ctx.beginPath();
      ctx.ellipse(64, 48, 46, 26, 0, a, a + 0.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 34, 48 + Math.sin(a) * 19);
      ctx.lineTo(64 + Math.cos(a) * 40, 48 + Math.sin(a) * 22.5);
      ctx.stroke();
    }
  }
}

export function paintMushroom(ctx: Ctx, col: number, row: number): void {
  const rng = rngFor('mushroom', row);
  const p = (col / 8) * TAU;
  const caps = Array.from({ length: 3 + row }, (_, i) => ({
    x: 80 + (i === 0 ? 0 : (i % 2 ? -1 : 1) * (20 + i * 7 + rng() * 4)),
    h: i === 0 ? 80 + rng() * 14 : 28 + rng() * 30,
    r: i === 0 ? 29 + rng() * 6 : 13 + rng() * 8,
    phase: rng() * TAU,
    lean: (rng() - 0.5) * 16,
  })).sort((a, b) => b.h - a.h);

  for (const c of caps) {
    const breathe = Math.sin(p + c.phase);
    const top = 152 - c.h - breathe * 1.5;
    const tx = c.x + c.lean + breathe * 1.2;
    glow(ctx, tx, top + 8, c.r * 1.8, '96,255,214', 0.28 + breathe * 0.06);
    lit(ctx, 'rgba(226,255,246,0.9)', 1.5, 2.5, (l) => {
      l.strokeStyle = linear(l, 0, top, 0, 152, '#c9fff0', '#4f8f92', '#16323c');
      l.lineWidth = c.r * 0.3;
      l.beginPath();
      l.moveTo(c.x, 151);
      l.quadraticCurveTo(c.x - c.lean * 0.4, (152 + top) / 2, tx, top + 4);
      l.stroke();
      const r = c.r * (1 + breathe * 0.03);
      l.fillStyle = '#9dffe4';
      ellipse(l, tx, top + 5, r * 0.93, r * 0.27);
      l.strokeStyle = 'rgba(24,110,110,0.55)';
      l.lineWidth = 1.2;
      for (let g = -4; g <= 4; g++) {
        l.beginPath();
        l.moveTo(tx, top + 3);
        l.lineTo(tx + (g / 4.6) * r * 0.88, top + 5 + Math.sqrt(1 - (g / 4.6) ** 2) * r * 0.24);
        l.stroke();
      }
      l.fillStyle = linear(l, tx - r, top - r, tx + r, top + 6, '#7fe9d2', '#2c8f93', '#184a66');
      l.beginPath();
      l.moveTo(tx - r, top + 4);
      l.bezierCurveTo(tx - r * 0.95, top - r * 0.85, tx + r * 0.95, top - r * 0.85, tx + r, top + 4);
      l.quadraticCurveTo(tx, top - r * 0.12 + 4, tx - r, top + 4);
      l.fill();
      l.fillStyle = 'rgba(215,255,244,0.8)';
      for (const [sx, sy, sr] of [[-0.42, -0.24, 0.09], [0.05, -0.42, 0.12], [0.46, -0.2, 0.08]]) {
        ellipse(l, tx + sx * r, top + sy * r, sr * r, sr * r * 0.7);
      }
    }, 0.6);
  }
  plant(ctx, 152, 12);
}

export function paintFlower(ctx: Ctx, col: number, row: number): void {
  const p = (col / 8) * TAU;
  const stems = row === 0
    ? [{ x: 80, dx: 36, h: 146, r: 17 }, { x: 74, dx: -32, h: 104, r: 13 }]
    : [{ x: 80, dx: -38, h: 138, r: 16 }, { x: 84, dx: 36, h: 114, r: 14 }, { x: 78, dx: -20, h: 66, r: 10 }];
  for (const [i, s] of stems.entries()) {
    const sway = Math.sin(p + i * 1.7) * 3;
    const top = 184 - s.h;
    const bx = s.x + s.dx + sway;
    const by = top + 26;
    lit(ctx, 'rgba(255,236,196,0.7)', 1.5, 2, (l) => {
      l.strokeStyle = linear(l, 0, top, 0, 184, '#7a6a4c', '#2c3a34', '#0f1a1c');
      l.lineWidth = 4;
      l.beginPath();
      l.moveTo(s.x, 184);
      l.bezierCurveTo(s.x - s.dx * 0.35, 184 - s.h * 0.6, s.x + s.dx * 0.1, top - 10, bx, by - s.r);
      l.stroke();
      l.fillStyle = linear(l, 0, 130, 0, 184, '#4d7a5a', '#12262a');
      blade(l, s.x, 182, s.x + s.dx * 0.5, 160, s.x + s.dx * 0.95, 152, 8);
    }, 0.5);
    glow(ctx, bx, by + 6, s.r * 2.6, '255,176,84', 0.5 + Math.sin(p + i) * 0.1);
    lit(ctx, 'rgba(255,248,220,0.95)', 1.5, 2, (l) => {
      l.fillStyle = linear(l, 0, by - s.r, 0, by + s.r * 1.4, '#a8542f', '#f0913f', '#ffe3a0');
      l.beginPath();
      l.moveTo(bx, by - s.r);
      l.bezierCurveTo(bx - s.r * 1.3, by - s.r * 0.4, bx - s.r * 0.9, by + s.r, bx - s.r * 0.7, by + s.r * 1.3);
      l.lineTo(bx - s.r * 0.3, by + s.r);
      l.lineTo(bx, by + s.r * 1.5);
      l.lineTo(bx + s.r * 0.3, by + s.r);
      l.lineTo(bx + s.r * 0.7, by + s.r * 1.3);
      l.bezierCurveTo(bx + s.r * 0.9, by + s.r, bx + s.r * 1.3, by - s.r * 0.4, bx, by - s.r);
      l.fill();
      l.strokeStyle = 'rgba(130,50,30,0.5)';
      l.lineWidth = 1.5;
      for (const k of [-0.4, 0.4]) {
        l.beginPath();
        l.moveTo(bx, by - s.r + 2);
        l.quadraticCurveTo(bx + k * s.r * 1.4, by, bx + k * s.r, by + s.r);
        l.stroke();
      }
    }, 0.4);
  }
  plant(ctx, 184, 14);
}

export function paintCrystal(ctx: Ctx, col: number): void {
  const rng = rngFor('crystal', col + 3);
  const n = 5 + (col % 3);
  const shards = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1) - 0.5;
    return { t, length: (1 - Math.abs(t) * 1.15) * 112 + rng() * 34, w: 11 + rng() * 9 };
  }).sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  glow(ctx, 88, 120, 84, '176,120,255', 0.35);
  for (const s of shards) {
    ctx.save();
    ctx.translate(88 + s.t * 58, 182);
    ctx.rotate(s.t * 1.15 + (rng() - 0.5) * 0.14);
    const { length: h, w } = s;
    const facet = (fill: ReturnType<typeof linear>, points: number[][]) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fill();
    };
    ctx.shadowColor = 'rgba(8,4,20,0.7)';
    ctx.shadowBlur = 8;
    facet(linear(ctx, 0, 0, 0, -h, '#1c1238', '#6a45c2', '#d9b8ff'), [[-w * 0.8, 0], [-w, -h * 0.74], [-w * 0.1, -h], [w * 0.95, -h * 0.68], [w * 0.7, 0]]);
    ctx.shadowBlur = 0;
    facet(linear(ctx, 0, 0, 0, -h, '#120a28', '#3d2688', '#8d64e0'), [[w * 0.2, 0], [w * 0.3, -h * 0.66], [-w * 0.1, -h], [w * 0.95, -h * 0.68], [w * 0.7, 0]]);
    facet(linear(ctx, 0, 0, 0, -h, 'rgba(160,110,255,0)', 'rgba(220,190,255,0.35)', 'rgba(255,250,255,0.95)'), [[-w * 0.8, 0], [-w, -h * 0.74], [-w * 0.1, -h], [-w * 0.5, -h * 0.7], [-w * 0.5, 0]]);
    ctx.strokeStyle = 'rgba(255,240,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.74);
    ctx.lineTo(-w * 0.1, -h);
    ctx.lineTo(w * 0.95, -h * 0.68);
    ctx.stroke();
    ctx.restore();
  }
  plant(ctx, 183, 18);
}

export function paintStone(ctx: Ctx, col: number): void {
  const rng = rngFor('stone', col + 9);
  const stones = Array.from({ length: 2 + (col % 3) }, (_, i) => ({ x: 64 + (i ? (rng() - 0.5) * 78 : 0), r: i ? 9 + rng() * 9 : 21 + rng() * 9 }));
  for (const s of stones) {
    lit(ctx, 'rgba(196,218,236,0.75)', 1.5, 2.5, (l) => {
      const y = 86 - s.r * 0.6;
      const points = Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * TAU;
        const r = s.r * (0.86 + rng() * 0.24);
        return [s.x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72];
      });
      l.fillStyle = linear(l, s.x - s.r, y - s.r, s.x + s.r * 0.6, y + s.r, '#6d7c91', '#38435a', '#161c2b');
      l.beginPath();
      l.moveTo((points[8][0] + points[0][0]) / 2, (points[8][1] + points[0][1]) / 2);
      points.forEach(([x, py], i) => {
        const [nx, ny] = points[(i + 1) % 9];
        l.quadraticCurveTo(x, py, (x + nx) / 2, (py + ny) / 2);
      });
      l.closePath();
      l.fill();
      l.fillStyle = 'rgba(74,140,122,0.55)';
      ellipse(l, s.x - s.r * 0.25, y - s.r * 0.5, s.r * 0.4, s.r * 0.15, -0.2);
    });
  }
}

export function paintVine(ctx: Ctx, col: number): void {
  const rng = rngFor('vine', col);
  lit(ctx, 'rgba(180,255,226,0.45)', 1, 2, (l) => {
    for (let s = 0; s < 4 + (col % 2); s++) {
      const x = 20 + s * 15 + rng() * 7;
      const length = 62 + rng() * 100;
      const amp = 4 + rng() * 5;
      const at = (t: number) => ({ x: x + Math.sin(t * 5 + s) * amp * t, y: 4 + t * length });
      l.strokeStyle = linear(l, 0, 0, 0, length, '#12302f', '#2b6a5c');
      l.lineWidth = 2.4;
      l.beginPath();
      for (let i = 0; i <= 20; i++) l.lineTo(at(i / 20).x, at(i / 20).y);
      l.stroke();
      for (let i = 1; i < 10; i++) {
        const q = at(i / 10);
        const side = i % 2 ? 1 : -1;
        const size = 9 + rng() * 6;
        l.fillStyle = linear(l, q.x, q.y, q.x + side * size, q.y + size, '#1c4a45', '#59ab8d');
        blade(l, q.x, q.y, q.x + side * size * 0.8, q.y + 1, q.x + side * size, q.y + size, 5);
      }
    }
  }, 0.5);
}

export function paintPillar(ctx: Ctx, col: number): void {
  const rng = rngFor('pillar', col + 1);
  const top = [38, 96, 66][col];
  const half = 31;
  lit(ctx, 'rgba(204,226,244,0.8)', 2, 3, (l) => {
    l.fillStyle = linear(l, 88 - half, 0, 88 + half, 0, '#66758c', '#3f4b63', '#171d2e');
    l.beginPath();
    l.moveTo(88 - half, 236);
    l.lineTo(88 - half + 4, top + 22);
    for (let i = 0; i <= 6; i++) l.lineTo(88 - half + 4 + i * 9, top + (i % 2 ? 0 : 16) + rng() * 16);
    l.lineTo(88 + half, 236);
    l.closePath();
    l.fill();
    l.fillStyle = linear(l, 40, 0, 136, 0, '#71819a', '#445069', '#191f31');
    l.beginPath();
    l.roundRect(88 - half - 13, 224, half * 2 + 26, 22, 4);
    l.roundRect(88 - half - 6, 212, half * 2 + 12, 14, 3);
    l.fill();
    l.strokeStyle = 'rgba(10,14,26,0.55)';
    l.lineWidth = 2.5;
    for (const k of [-14, 0, 14]) {
      l.beginPath();
      l.moveTo(88 + k, top + 34);
      l.lineTo(88 + k, 210);
      l.stroke();
    }
    l.lineWidth = 1.6;
    l.beginPath();
    l.moveTo(104, top + 40);
    l.lineTo(94, top + 62);
    l.lineTo(101, top + 78);
    l.lineTo(86, top + 104);
    l.stroke();
    l.fillStyle = 'rgba(66,132,112,0.8)';
    for (let i = 0; i < 11; i++) ellipse(l, 48 + i * 8, 225 - rng() * 4, 8, 3 + rng() * 4);
  });
  const gy = Math.max(top + 74, 146);
  glow(ctx, 88, gy, 40, '130,245,230', 0.5);
  ctx.strokeStyle = 'rgba(206,255,246,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(88, gy, 13, 0.5, TAU - 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(88, gy - 6);
  ctx.lineTo(88, gy + 22);
  ctx.stroke();
}

/** Out-of-focus foliage that hangs between the camera and the cave. */
export function paintCanopy(ctx: Ctx, col: number): void {
  const { width, height } = ctx.canvas;
  const layer = createCanvas(width, height);
  const l = layer.getContext('2d');
  l.scale(2, 2);
  l.lineCap = 'round';
  const rng = rngFor('canopy', col);
  l.fillStyle = '#05070d';
  l.strokeStyle = '#05070d';
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5;
    const x = 224 + t * 90;
    const tall = (150 + rng() * 110) * (1 - Math.abs(t) * 0.5);
    const lean = t * 230 + (rng() - 0.5) * 40;
    if (i % 3 === 1) {
      // A stem that ends in a curl.
      const side = lean < 0 ? -1 : 1;
      let [px, py, a, r] = [x + lean * 0.55, 306 - tall * 0.8, -Math.PI / 2 + side * 0.5, 9];
      l.lineWidth = 5;
      l.beginPath();
      l.moveTo(x, 306);
      l.quadraticCurveTo(x + lean * 0.1, 306 - tall * 0.5, px, py);
      for (let k = 0; k < 22; k++) {
        a += side * 0.36;
        px += Math.cos(a) * r;
        py += Math.sin(a) * r;
        r *= 0.93;
        l.lineTo(px, py);
      }
      l.stroke();
    } else blade(l, x, 306, x + lean * 0.15, 306 - tall * 0.8, x + lean * 0.8, 306 - tall, 9 + rng() * 5);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = 'blur(7px)';
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  plant(ctx, 304, 90);
}

/** The heart of the game: a burial ring of stones, a sword left as a kettle hook, and a fire that somebody always feeds. */
export function paintCampfire(ctx: Ctx, col: number, row: number): void {
  const p = (col / 8) * TAU;
  const burning = row === 1;
  const rng = rngFor('campfire', 1);
  const rim = burning ? 'rgba(255,214,150,0.9)' : 'rgba(196,218,236,0.65)';
  const ring = Array.from({ length: 10 }, (_, i) => ({ a: (i / 10) * TAU + 0.3, r: 12 + rng() * 6, k: rng() }));
  const stones = (front: boolean) => lit(ctx, rim, 1.5, 2.5, (l) => {
    for (const { a, r, k } of ring) {
      if (Math.sin(a) >= 0 !== front) continue;
      const [x, y] = [96 + Math.cos(a) * 54, 158 + Math.sin(a) * 18];
      l.fillStyle = linear(l, x - r, y - r, x + r, y + r, burning ? '#b08c78' : '#75849a', '#3c4459', '#161b29');
      shape(l, x, y, [[-r, 3], [-r * 0.8, -r * 0.6], [-r * 0.1 + k * 4, -r * 0.95], [r * 0.8, -r * 0.5], [r, 4], [r * 0.4, r * 0.62], [-r * 0.6, r * 0.6]]);
    }
  });
  if (burning) glow(ctx, 96, 118, 74, '255,150,64', 0.5 + Math.sin(p * 2) * 0.05);
  stones(false);
  lit(ctx, rim, 1.5, 2, (l) => {
    // The sword stands where the first one who rested here left it.
    l.fillStyle = linear(l, 116, 40, 134, 150, burning ? '#d8c0a4' : '#a3afc0', '#5b6478', '#2a3040');
    rope(l, [[112, 156], [122, 108], [131, 62]], 6, 9);
    l.fillStyle = '#7a5a42';
    rope(l, [[116, 58], [132, 62], [148, 68]], 7, 6);
    rope(l, [[133, 58], [136, 44], [139, 32]], 7, 6);
    ellipse(l, 140, 28, 6, 6);
    l.fillStyle = linear(l, 0, 132, 0, 168, '#7a5644', '#2a1d20');
    for (const [x0, y0, x1, y1] of [[58, 160, 112, 138], [134, 162, 78, 136], [94, 168, 100, 134]]) rope(l, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2 - 3], [x1, y1]], 13, 9);
  });
  if (burning) {
    // Flames are drawn like leaves: flat tones, one inside the other, with tips that curl.
    const flames: [x: number, h: number, w: number, k: number][] = [[72, 58, 15, 0.4], [120, 64, 15, 2.2], [96, 112, 25, 1.1]];
    for (const [tone, size, drop] of [['#a92f22', 1.14, 0], ['#ee6a2c', 0.92, 1], ['#ffb04e', 0.64, 2], ['#fff0c0', 0.36, 3]] as const) {
      ctx.fillStyle = tone;
      for (const [x, tall, wide, k] of flames) {
        const h = tall * size * (1 + Math.sin(p * 2 + k * 2) * 0.09);
        const w = wide * size;
        const sway = Math.sin(p + k) * w * 0.5;
        const y = 160 - drop;
        shape(ctx, x, y, [[-w * 0.8, -2], [-w, -h * 0.26], [-w * 0.42 + sway * 0.3, -h * 0.56], [-w * 0.1 + sway, -h * 0.8], [sway * 1.7, -h], [w * 0.3 + sway * 0.8, -h * 0.72], [w * 0.62 + sway * 0.3, -h * 0.48], [w, -h * 0.24], [w * 0.8, -2], [0, 4]]);
      }
    }
    for (let i = 0; i < 5; i++) {
      const t = (col / 8 + i / 5) % 1;
      const [x, y] = [96 + Math.sin(i * 2.4 + t * 5) * 26, 112 - t * 88];
      glow(ctx, x, y, 7 * (1 - t) + 2, '255,176,90', 1 - t);
      ctx.fillStyle = `rgba(255,226,160,${1 - t})`;
      ellipse(ctx, x, y, 2.2 * (1 - t) + 0.4, 3 * (1 - t) + 0.4);
    }
  } else {
    lit(ctx, rim, 1.5, 2, (l) => {
      l.fillStyle = linear(l, 0, 150, 0, 170, '#6c7385', '#2c3244');
      shape(l, 96, 164, [[-34, 3], [-18, -8], [2, -11], [22, -7], [34, 3], [0, 8]]);
    }, 0.4);
  }
  stones(true);
}
