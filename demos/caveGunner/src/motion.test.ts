import { describe, expect, it } from 'vitest';
import { Chain, Flesh, Spring } from './motion';

describe('motion', () => {
  it('overshoots, then settles', () => {
    const spring = new Spring(300, 12);
    let highest = 0;
    for (let i = 0; i < 180; i++) highest = Math.max(highest, spring.step(1 / 60, 1));
    expect(highest).toBeGreaterThan(1.05);
    expect(spring.value).toBeCloseTo(1, 2);
  });

  it('stands still while time is frozen by an impact', () => {
    const flesh = new Flesh();
    flesh.hit({ x: 1, y: 0 }, 1);
    const pose = flesh.update(1 / 60);
    expect(flesh.update(0)).toEqual(pose);
  });

  it('recoils along the blow, squashes, keeps its volume and recovers', () => {
    const flesh = new Flesh();
    flesh.hit({ x: -1, y: 0 }, 1);
    const pose = flesh.update(1 / 30);
    expect(pose.x).toBeLessThan(0);
    expect(pose.rotation).toBeLessThan(0);
    expect(pose.scaleY).toBeLessThan(1);
    expect(pose.scaleX * pose.scaleY).toBeCloseTo(1);
    for (let i = 0; i < 120; i++) flesh.update(1 / 60);
    const rest = flesh.update(1 / 60);
    expect(Math.abs(rest.x) + Math.abs(rest.rotation) + Math.abs(rest.scaleY - 1)).toBeLessThan(0.02);
  });

  it.each([30, 60, 144])('trails cloth behind a runner without tearing it, at %i fps', (fps) => {
    const chain = new Chain(11, 10, 700);
    let x = 0;
    for (let t = 0; t < 1.5; t += 1 / fps) {
      x += 440 / fps;
      chain.update(1 / fps, t * 1000, { x, y: 0 }, 62);
    }
    const tip = chain.points[10];
    expect(tip.x).toBeLessThan(x - 45);
    chain.points.slice(1).forEach((p, i) => {
      expect(Math.hypot(p.x - chain.points[i].x, p.y - chain.points[i].y)).toBeLessThan(18);
      expect(p.y).toBeLessThanOrEqual(62);
    });
  });

  it.each([1, -1])('swings cloth behind the wearer after a turn, side %i', (side) => {
    const chain = new Chain(11, 10, 1300);
    chain.reset({ x: 0, y: 0 });
    let time = 0;
    const rest = (breeze: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) chain.update(1 / 60, (time += 1000 / 60), { x: 0, y: 0 }, 62, breeze);
      return chain.points[10].x * Math.sign(breeze);
    };
    expect(rest(1000 * side, 1.5)).toBeGreaterThan(20);
    expect(rest(-1000 * side, 0.7)).toBeGreaterThan(20);
  });
});
