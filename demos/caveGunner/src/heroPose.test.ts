import { describe, expect, it } from 'vitest';
import { DEATH_ROW, HERO_COLS, HERO_FRAME, HERO_PIVOT, HERO_ROWS, RISE_MS, SWINGS, VIEWS, heroFace, heroNeck, heroPose, idleFrame, moveFrame, moveLength, riseFrame, runFrame, sitFrame, type Move } from './heroPose';
import { unwarpPoint, warpPoint } from './warp';

const MOVES: Move[] = [0, 1, 2, 'dash', 'skid', 'hurt'];

describe('hero frames', () => {
  it.each(MOVES)('move %s only uses painted frames, in order, and holds the last one', (move) => {
    for (const view of VIEWS) {
      let last = -1;
      for (let t = 0; t < moveLength(move) + 500; t += 4) {
        const frame = moveFrame(move, view, t);
        expect(heroPose(Math.floor(frame / HERO_COLS), frame % HERO_COLS)?.view).toBe(view);
        expect(frame).toBeGreaterThanOrEqual(last);
        last = frame;
      }
    }
  });

  it('gives every move its own frames', () => {
    const seen = [...MOVES.map((move) => moveFrame(move, 'side', 0)), idleFrame('side', 0), runFrame('side', 0), DEATH_ROW * HERO_COLS];
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('sits with a face, and gets up through frames of its own', () => {
    const [sat, rose] = [new Set<number>(), new Set<number>()];
    for (let t = 0; t < 4000; t += 10) sat.add(sitFrame(t));
    for (let t = 0; t < RISE_MS + 100; t += 5) rose.add(riseFrame(t));
    expect([...sat].some((frame) => rose.has(frame))).toBe(false);
    for (const frame of sat) {
      expect(heroPose(Math.floor(frame / HERO_COLS), frame % HERO_COLS)?.pose.seated).toBe(true);
      expect(heroFace(frame)).not.toBeNull();
    }
    for (const frame of rose) expect(frame).toBeLessThan(HERO_ROWS * HERO_COLS);
  });

  it('keeps the eyes and the scarf knot inside the frame', () => {
    for (let frame = 0; frame < HERO_ROWS * HERO_COLS; frame++) {
      for (const at of [heroFace(frame), heroNeck(frame)]) {
        if (!at) continue;
        expect(at.x > 20 && at.x < HERO_FRAME.w - 20 && at.y > 20 && at.y < HERO_FRAME.h - 20, `${frame}: ${at.x},${at.y}`).toBe(true);
      }
    }
  });

  it('lands each swing after its wind-up and before it ends', () => {
    SWINGS.forEach(({ lands, holds }, i) => {
      expect(lands).toBeGreaterThan(holds[0]);
      expect(lands).toBeLessThan(moveLength(i as Move) / 2);
    });
  });

  it('can undo a warp', () => {
    const warp = { bend: 31, stretch: 0.84, smear: [0, 0] as [number, number] };
    for (const [x, y] of [[96, 164], [40, 30], [150, 180]]) {
      const there = warpPoint(warp, HERO_PIVOT, x, y);
      const back = unwarpPoint(warp, HERO_PIVOT, there.x, there.y);
      expect(back.x).toBeCloseTo(x);
      expect(back.y).toBeCloseTo(y);
    }
  });
});
