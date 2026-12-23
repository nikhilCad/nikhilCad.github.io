import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { BESTIARY, BIOME_BOSS } from './combat/bestiary';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';
import { FONT, WAYS, closest, type Menu } from './menu';
import { dominant } from './world/biome';
import { CHUNK, type Cave, type Point } from './world/cave';
import { MARKS, SQUARE, isSeen, marksOf, type Mark, type Seen } from './world/chart';
import { LANDMARKS, fireName, wayTo } from './world/places';
import { findVault } from './world/vaults';

/** The part of the parchment that carries the drawing. */
const PAGE = { x: 210, y: 138, w: 1500, h: 690 };
const CELL = 8;
const ZOOM = { least: 0.35, most: 1.6, start: 1 };
const INK = '46,32,26';
/** Thin washes of colour, by biome index. */
const WASH = ['88,122,58', '122,92,150', '172,84,40', '96,132,160', '70,112,104', '176,62,132'];
const HOVER = 34;
const CLICK = 7;
/** How far around the player the Glass Eye looks, in chunks. */
const SIGHT = 2;

export interface World {
  cave: Cave;
  seen: Seen;
  heard: ReadonlySet<string>;
  lit: ReadonlySet<string>;
  bosses: ReadonlySet<string>;
  broken: ReadonlySet<string>;
  /** In cells. */
  player(): Point;
  /** Promises that are still open. In cells. */
  errands(): { at: Point; goal: string }[];
  remnant(): Point | null;
  seesCracks(): boolean;
  /** Key of the campfire that the wanderer rests at. */
  restingAt(): string | null;
  travel(key: string): void;
  browse(): void;
  closed(): void;
}

interface Pin extends Omit<Mark, 'kind'>, Vec { kind: Mark['kind']; name: string }

/** The map: a parchment that fills in as the wanderer walks. At a campfire it is also the way to every other fire. */
export class Chart implements Menu {
  open = false;
  private readonly group: Phaser.GameObjects.Container;
  private readonly page: Phaser.Textures.CanvasTexture;
  private readonly title: Phaser.GameObjects.Text;
  private readonly name: Phaser.GameObjects.Text;
  private readonly deed: Phaser.GameObjects.Text;
  private readonly help: Phaser.GameObjects.Text;
  private readonly icons: Phaser.GameObjects.Image[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly ring: Phaser.GameObjects.Image;
  private readonly sketches = new Map<string, { bits: string; canvas: HTMLCanvasElement }>();
  private pins: Pin[] = [];
  private chosen: Pin | null = null;
  /** Middle of the page, in cells. */
  private middle: Vec = { x: 0, y: 0 };
  private goal: Vec = { x: 0, y: 0 };
  private zoom = ZOOM.start;
  private drawn = '';
  private grab: { x: number; y: number; from: Vec; moved: boolean } | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly world: World) {
    const text = (x: number, y: number, size: number, colour: string) =>
      scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: colour, align: 'center' }).setOrigin(0.5);
    this.page = scene.textures.createCanvas('chart-page', PAGE.w, PAGE.h)!;
    const back = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x03060c, 0.88).setInteractive();
    const parchment = scene.add.image(VIEW_W / 2, VIEW_H / 2 - 20, 'parchment');
    const drawing = scene.add.image(PAGE.x, PAGE.y, 'chart-page').setOrigin(0);
    this.title = text(VIEW_W / 2, 158, 26, '#2e201a').setLetterSpacing(4);
    this.name = text(VIEW_W / 2, 852, 32, '#2e201a').setLetterSpacing(1);
    this.deed = text(VIEW_W / 2, 890, 23, '#43291c').setFontStyle('italic');
    this.help = text(VIEW_W - 40, VIEW_H - 26, 20, '#93a3b0').setOrigin(1, 0.5).setShadow(0, 2, '#000000', 10);
    this.ring = scene.add.image(0, 0, 'mark', MARKS.indexOf('ring')).setVisible(false);
    this.group = scene.add.container(0, 0, [back, parchment, drawing, this.ring, this.title, this.name, this.deed, this.help])
      .setScrollFactor(0).setDepth(DEPTH.menu).setAlpha(0).setVisible(false);
    for (const child of this.group.list) (child as Phaser.GameObjects.Image).setScrollFactor(0);
    this.listen();
  }

  show(): void {
    const { player, restingAt } = this.world;
    this.open = true;
    this.drawn = '';
    this.goal = { ...player() };
    this.middle = { ...player() };
    this.pins = this.gather();
    this.chosen = this.pins.find(({ kind, key }) => kind === 'fire' && key === restingAt()) ?? this.pins.find(({ kind }) => kind === 'you')!;
    const lit = this.world.lit.size;
    this.title.setText(`${lit} ${lit === 1 ? 'fire' : 'fires'} lit`);
    this.help.setText(`${restingAt() ? 'Tab  ·  ash tree' : 'Tab  ·  fold'}       Wheel  ·  closer       Drag  ·  look around       Esc  ·  ${restingAt() ? 'rise' : 'fold'}`);
    this.group.setVisible(true);
    this.describe();
  }

  close(): void {
    this.open = false;
    this.grab = null;
    this.world.closed();
  }

  confirm(): void {
    if (!this.open || !this.chosen || !this.canTravel(this.chosen)) return;
    const { key } = this.chosen;
    this.close();
    this.world.travel(key);
  }

  update(time: number): void {
    const { group } = this;
    group.alpha += ((this.open ? 1 : 0) - group.alpha) * 0.18;
    if (!this.open && group.alpha < 0.02) group.setVisible(false);
    if (!group.visible) return;
    this.middle.x += (this.goal.x - this.middle.x) * 0.2;
    this.middle.y += (this.goal.y - this.middle.y) * 0.2;
    const view = `${this.middle.x.toFixed(1)},${this.middle.y.toFixed(1)},${this.zoom.toFixed(2)}`;
    if (view !== this.drawn) {
      this.drawn = view;
      this.draw();
    }
    this.place(time);
  }

  private listen(): void {
    const { input } = this.scene;
    input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (!this.open) return;
      if (event.code === 'Escape') this.close();
      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) this.confirm();
      const way = WAYS[event.code];
      if (!way) return;
      const from = this.chosen ?? { ...this.goal };
      const resting = this.world.restingAt();
      // At a fire the keys only step between fires, because those are the choices.
      const next = closest({ x: from.x * 12, y: from.y * 12 }, this.pins.filter(({ kind }) => !resting || kind === 'fire').map((pin) => ({ x: pin.x * 12, y: pin.y * 12, pin })), way);
      if (next) this.choose(next.pin, true);
    });
    input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.open) this.grab = { x: pointer.x, y: pointer.y, from: { ...this.goal }, moved: false };
    });
    input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.open) return;
      if (!this.grab || !pointer.isDown) {
        const pin = this.pinAt(pointer);
        if (pin) this.choose(pin, false);
        return;
      }
      const [dx, dy] = [pointer.x - this.grab.x, pointer.y - this.grab.y];
      this.grab.moved ||= Math.hypot(dx, dy) > CLICK;
      if (!this.grab.moved) return;
      this.goal = { x: this.grab.from.x - dx / this.scale, y: this.grab.from.y - dy / this.scale };
      this.middle = { ...this.goal };
    });
    input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const clicked = this.open && this.grab && !this.grab.moved;
      this.grab = null;
      const pin = clicked ? this.pinAt(pointer) : null;
      if (!pin) return;
      this.choose(pin, false);
      this.confirm();
    });
    input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (this.open) this.zoom = Phaser.Math.Clamp(this.zoom * (dy > 0 ? 0.86 : 1.16), ZOOM.least, ZOOM.most);
    });
  }

  private get scale(): number {
    return CELL * this.zoom;
  }

  private toPage(at: Vec): Vec {
    return { x: PAGE.x + PAGE.w / 2 + (at.x - this.middle.x) * this.scale, y: PAGE.y + PAGE.h / 2 + (at.y - this.middle.y) * this.scale };
  }

  private pinAt(pointer: Vec): Pin | null {
    let best: Pin | null = null;
    let least = HOVER;
    for (const pin of this.pins) {
      const at = this.toPage(pin);
      const gap = Math.hypot(at.x - pointer.x, at.y - pointer.y);
      if (gap >= least || !onPage(at)) continue;
      least = gap;
      best = pin;
    }
    return best;
  }

  private choose(pin: Pin, follow: boolean): void {
    if (follow) this.goal = { x: pin.x, y: pin.y };
    if (pin === this.chosen) return;
    this.chosen = pin;
    this.world.browse();
    this.describe();
  }

  private canTravel({ kind, key }: Pin): boolean {
    const here = this.world.restingAt();
    return kind === 'fire' && here !== null && key !== here;
  }

  private describe(): void {
    const pin = this.chosen!;
    const here = this.world.restingAt();
    this.name.setText(pin.name);
    const way = pin.kind === 'you' || pin.key === here ? '' : wayTo(this.world.player(), pin.at);
    const deed = this.canTravel(pin) ? 'E  ·  Walk through the ash to this fire'
      : pin.kind !== 'fire' ? ''
        : pin.key === here ? 'You rest here. Choose another fire to go to it'
          : 'Rest at a fire to walk to this one';
    this.deed.setText([pin.hearsay ? 'Somebody spoke of it' : '', way, deed].filter(Boolean).join('   ·   '));
  }

  private gather(): Pin[] {
    const { cave, seen, heard, lit, bosses, broken } = this.world;
    const pin = (mark: Mark, name: string): Pin => ({ ...mark, x: mark.at.x, y: mark.at.y, name });
    const extra = (kind: Mark['kind'], at: Point, name: string) => pin({ kind, key: '', at, hearsay: false }, name);
    const pins = marksOf(cave, seen, heard, lit, bosses).map((mark) => pin(mark, this.nameOf(mark)));
    const me = this.world.player();
    if (this.world.seesCracks()) {
      const [px, py] = [Math.floor(me.x / CHUNK), Math.floor(me.y / CHUNK)];
      for (let cy = py - SIGHT; cy <= py + SIGHT; cy++) for (let cx = px - SIGHT; cx <= px + SIGHT; cx++) {
        const vault = broken.has(`${cx},${cy}`) ? null : findVault(cave, cx, cy, cave.cells(cx, cy));
        if (vault) pins.push(extra('crack', vault.door, 'A wall that will not hold'));
      }
    }
    const left = this.world.remnant();
    if (left) pins.push(extra('remnant', left, 'Your breath, where you left it'));
    for (const { at, goal } of this.world.errands()) pins.push(extra('errand', { x: at.x, y: at.y - 4 }, goal));
    pins.push(extra('you', me, 'You'));
    return pins;
  }

  private nameOf({ kind, key, at }: Mark): string {
    const { cave } = this.world;
    const [cx, cy] = key.split(',').map(Number);
    const region = dominant(cave.biome(at.x, at.y));
    switch (kind) {
      case 'town': return cave.town(cx, cy)!.name;
      case 'shop': return 'The Widow';
      case 'lair': return BESTIARY[BIOME_BOSS[region]].name;
      case 'grave': return `${BESTIARY[BIOME_BOSS[region]].name}, laid to rest`;
      case 'landmark': return LANDMARKS[region];
      case 'cold': return 'A cold fire';
      default: return fireName(cave, key);
    }
  }

  private place(time: number): void {
    while (this.icons.length < this.pins.length) {
      const icon = this.scene.add.image(0, 0, 'mark', 0).setScrollFactor(0);
      const label = this.scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '19px', fontStyle: 'italic', color: '#3a2a22' }).setOrigin(0.5, 0).setScrollFactor(0);
      this.group.addAt(icon, this.group.getIndex(this.ring));
      this.group.addAt(label, this.group.getIndex(this.ring));
      this.icons.push(icon);
      this.labels.push(label);
    }
    this.icons.forEach((icon, i) => {
      const pin = this.pins[i];
      const label = this.labels[i];
      const at = pin && this.toPage(pin);
      const shown = Boolean(at && onPage(at));
      icon.setVisible(shown);
      const named = shown && (pin.kind === 'town' || pin.kind === 'landmark') && this.zoom > 0.6;
      label.setVisible(named);
      if (!shown) return;
      const far = 0.62 + Math.min(0.26, this.zoom * 0.2);
      icon.setPosition(at.x, at.y).setFrame(MARKS.indexOf(pin.kind)).setAlpha(pin.hearsay ? 0.5 : 1).setScale(far * (pin === this.chosen ? 1.22 : 1));
      if (named) label.setText(pin.name).setPosition(at.x, at.y + 24).setAlpha(pin.hearsay ? 0.5 : 0.85);
    });
    const at = this.chosen && this.toPage(this.chosen);
    this.ring.setVisible(Boolean(at && onPage(at)));
    if (at) this.ring.setPosition(at.x, at.y).setScale(0.95 + Math.sin(time / 300) * 0.05).setRotation(time / 2600);
  }

  private draw(): void {
    const { context: ctx } = this.page;
    const size = CHUNK * this.scale;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, PAGE.w, PAGE.h);
    const left = this.middle.x - PAGE.w / 2 / this.scale;
    const top = this.middle.y - PAGE.h / 2 / this.scale;
    for (let cy = Math.floor(top / CHUNK); cy * CHUNK < top + PAGE.h / this.scale; cy++) {
      for (let cx = Math.floor(left / CHUNK); cx * CHUNK < left + PAGE.w / this.scale; cx++) {
        const sketch = this.sketch(cx, cy);
        if (sketch) ctx.drawImage(sketch, (cx * CHUNK - left) * this.scale, (cy * CHUNK - top) * this.scale, size + 0.5, size + 0.5);
      }
    }
    // The drawing fades out before it reaches the burnt edge.
    ctx.globalCompositeOperation = 'destination-out';
    for (const [x0, y0, x1, y1] of [[0, 0, 70, 0], [PAGE.w, 0, PAGE.w - 70, 0], [0, 0, 0, 60], [0, PAGE.h, 0, PAGE.h - 60]]) {
      const fade = ctx.createLinearGradient(x0, y0, x1, y1);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, PAGE.w, PAGE.h);
    }
    this.page.refresh();
  }

  /** One chunk in ink: the seen floor as one ragged shape, with strokes for the rock above it. */
  private sketch(cx: number, cy: number): HTMLCanvasElement | null {
    const { cave, seen, broken } = this.world;
    const key = `${cx},${cy}`;
    if (!seen[key]) return null;
    const bits = `${seen[key]}${broken.has(key)}`;
    const known = this.sketches.get(key);
    if (known?.bits === bits) return known.canvas;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CHUNK * CELL;
    const ctx = canvas.getContext('2d')!;
    const cells = cave.cells(cx, cy);
    const opens = broken.has(key) ? findVault(cave, cx, cy, cells)?.opens : null;
    const rock = (col: number, row: number) => (cells[row]?.[col] ?? false) && !opens?.has(`${cx * CHUNK + col},${cy * CHUNK + row}`);
    const wobble = (col: number, row: number, n: number) => (((col * 73 + row * 151 + n * 37 + cx * 11 + cy * 7) % 17) / 16 - 0.5) * 2;
    const floor: [number, number][] = [];
    for (let row = 0; row < CHUNK; row++) for (let col = 0; col < CHUNK; col++) {
      if (!rock(col, row) && isSeen(seen, cx * CHUNK + col, cy * CHUNK + row)) floor.push([col, row]);
    }
    const blot = (grow: number) => {
      ctx.beginPath();
      for (const [col, row] of floor) {
        const [x, y, r] = [(col + 0.5) * CELL + wobble(col, row, 1), (row + 0.5) * CELL + wobble(col, row, 2), CELL * 0.74 + wobble(col, row, 3) * 0.7 + grow];
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    ctx.fillStyle = `rgb(${INK})`;
    blot(1.5);
    ctx.globalCompositeOperation = 'destination-out';
    blot(0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(224,206,166,0.42)';
    blot(0);
    for (let row = 0; row < CHUNK; row += SQUARE / 2) for (let col = 0; col < CHUNK; col += SQUARE / 2) {
      if (!isSeen(seen, cx * CHUNK + col, cy * CHUNK + row)) continue;
      const [x, y] = [(col + 2) * CELL, (row + 2) * CELL];
      const wash = ctx.createRadialGradient(x, y, 0, x, y, CELL * 4.4);
      const colour = WASH[dominant(cave.biome(cx * CHUNK + col + 2, cy * CHUNK + row + 2))];
      wash.addColorStop(0, `rgba(${colour},0.26)`);
      wash.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = wash;
      ctx.fillRect(x - CELL * 4.4, y - CELL * 4.4, CELL * 8.8, CELL * 8.8);
    }
    ctx.strokeStyle = `rgba(${INK},0.6)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const [col, row] of floor) {
      if (!rock(col, row - 1) || (col + row) % 2) continue;
      const [x, y] = [(col + 0.5) * CELL, row * CELL - 2];
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3 + wobble(col, row, 4), y - 6 - wobble(col, row, 5) * 2);
    }
    ctx.stroke();
    this.sketches.set(key, { bits, canvas });
    return canvas;
  }
}

const onPage = ({ x, y }: Vec) => x > PAGE.x + 14 && x < PAGE.x + PAGE.w - 14 && y > PAGE.y + 10 && y < PAGE.y + PAGE.h - 10;
