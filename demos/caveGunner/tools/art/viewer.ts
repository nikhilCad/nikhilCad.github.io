import { ANIMS, IMAGES, SHEETS, type AnimSpec } from '../../src/art.ts';
import { HERO_COLS } from '../../src/heroPose.ts';

/** The game picks hero frames from elapsed time and distance, so they are not animations there. */
const HERO: AnimSpec[] = ['idle', 'run', 'forehand', 'backhand', 'overhead', 'dash and skid'].flatMap((name, i) =>
  ['side', 'down', 'up'].map((view, v) => ({ key: `hero ${name} ${view}`, sheet: 'hero' as const, from: (i * 3 + v) * HERO_COLS, count: [12, 12, 7, 7, 8, 10][i], fps: i === 0 ? 9.5 : i === 1 ? 35 : 20, loop: true })));

const speed = document.querySelector<HTMLInputElement>('#speed')!;
const card = (parent: string, caption: string, child: HTMLElement) => {
  const figure = document.createElement('figure');
  const label = document.createElement('figcaption');
  label.textContent = caption;
  figure.append(child, label);
  document.querySelector(parent)!.append(figure);
};

for (const { key, sheet, from, count, fps } of [...HERO, ...ANIMS]) {
  const { w, h, cols } = SHEETS[sheet];
  const view = document.createElement('div');
  view.style.cssText = `width:${w}px;height:${h}px;background-image:url(/art/${sheet}.webp)`;
  card('#anims', `${key} · ${count} frames · ${fps} fps`, view);
  let frame = 0;
  let last = performance.now();
  const step = (now: number) => {
    frame = (frame + ((now - last) / 1000) * fps * Number(speed.value)) % count;
    last = now;
    const index = from + Math.floor(frame);
    view.style.backgroundPosition = `-${(index % cols) * w}px -${Math.floor(index / cols) * h}px`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

for (const name of [...Object.keys(SHEETS), ...IMAGES]) {
  const image = new Image();
  image.src = `/art/${name}.webp`;
  card('#sheets', name, image);
}
