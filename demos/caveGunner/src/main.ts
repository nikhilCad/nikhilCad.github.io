import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './config';
import { CaveScene } from './scenes/CaveScene';

function seedFromUrl(): string {
  const url = new URL(window.location.href);
  const existing = url.searchParams.get('seed');
  if (existing) return existing;

  const seed = Math.random().toString(36).slice(2, 10);
  url.searchParams.set('seed', seed);
  window.history.replaceState(null, '', url);
  return seed;
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  roundPixels: true,
  backgroundColor: '#04070d',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: new CaveScene(seedFromUrl()),
});

if (import.meta.env.DEV) Object.assign(window, { game });
