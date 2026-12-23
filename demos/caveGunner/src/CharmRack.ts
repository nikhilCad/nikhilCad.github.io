import Phaser from 'phaser';
import { CHARMS, WORN_LIMIT, type Charm } from './combat/charms';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';
import { FONT, WAYS, closest, type Menu } from './menu';
import { ACCENT } from './palette';

const ROW = 8;
const GRID = { y: 560, gap: 168, line: 170 };
const HOOK = { y: 262, gap: 230 };
const SIZE = { icon: 0.95, chosen: 1.2, worn: 1.5 };
const FIRE = 0xff9a4a;

interface Peg { charm: Charm; x: number; y: number; icon: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image }
interface Hooks {
  owned: ReadonlySet<string>;
  worn(): readonly string[];
  /** Returns false if three are worn already. */
  toggle(charm: Charm): boolean;
  browse(): void;
  closed(): void;
}

/** What hangs by the fire: every charm that was found, and three hooks for those that go along. */
export class CharmRack implements Menu {
  open = false;
  private readonly group: Phaser.GameObjects.Container;
  private readonly pegs: Peg[];
  private readonly hung: { icon: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image }[];
  private readonly count: Phaser.GameObjects.Text;
  private readonly name: Phaser.GameObjects.Text;
  private readonly line: Phaser.GameObjects.Text;
  private readonly effect: Phaser.GameObjects.Text;
  private readonly deed: Phaser.GameObjects.Text;
  private chosen: Peg;

  constructor(scene: Phaser.Scene, private readonly hooks: Hooks) {
    const text = (x: number, y: number, size: number, colour = '#e6f2f4') =>
      scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: colour, align: 'center' }).setOrigin(0.5).setShadow(0, 2, '#000000', 10);
    const glow = (x: number, y: number, scale: number, tint: number) => scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(scale).setAlpha(0);
    const back = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x03060c, 0.9).setInteractive();
    const hearth = glow(VIEW_W / 2, VIEW_H + 40, 3.4, FIRE).setAlpha(0.34);

    this.hung = Array.from({ length: WORN_LIMIT }, (_, i) => {
      const x = VIEW_W / 2 + (i - (WORN_LIMIT - 1) / 2) * HOOK.gap;
      return { halo: glow(x, HOOK.y + 16, 0.9, FIRE), icon: scene.add.image(x, HOOK.y, 'charm', 0).setScale(SIZE.worn) };
    });
    const nails = this.hung.map(({ icon }) => scene.add.ellipse(icon.x, HOOK.y - 82, 13, 13, 0x8f9ab4));
    const beam = scene.add.rectangle(VIEW_W / 2, HOOK.y - 84, HOOK.gap * 3.2, 3, 0x59657c, 0.7);
    this.pegs = CHARMS.map((charm, frame) => {
      const x = VIEW_W / 2 + ((frame % ROW) - (ROW - 1) / 2) * GRID.gap;
      const y = GRID.y + Math.floor(frame / ROW) * GRID.line;
      const icon = scene.add.image(x, y, 'charm', frame).setScale(SIZE.icon).setInteractive({ useHandCursor: true });
      return { charm, x, y, icon, halo: glow(x, y + 12, 0.55, ACCENT.breath) };
    });
    this.count = text(VIEW_W / 2, 84, 28).setLetterSpacing(3);
    this.name = text(VIEW_W / 2, 872, 34).setLetterSpacing(2);
    this.line = text(VIEW_W / 2, 910, 21, '#93a3b0').setFontStyle('italic');
    this.effect = text(VIEW_W / 2, 948, 25);
    this.deed = text(VIEW_W / 2, 992, 24, '#fff0c8');
    const help = text(VIEW_W - 40, VIEW_H - 36, 20, '#93a3b0').setOrigin(1, 0.5).setText('Tab  ·  map       Esc  ·  rise');

    this.group = scene.add.container(0, 0, [
      back, hearth, beam, ...nails, ...this.hung.flatMap(({ halo, icon }) => [halo, icon]), ...this.pegs.flatMap(({ halo, icon }) => [halo, icon]),
      this.count, this.name, this.line, this.effect, this.deed, help,
    ]).setScrollFactor(0).setDepth(DEPTH.menu).setAlpha(0).setVisible(false);
    // The pointer test reads the scroll factor of each child, not that of the container.
    for (const child of this.group.list) (child as Phaser.GameObjects.Image).setScrollFactor(0);
    this.chosen = this.pegs[0];

    for (const peg of this.pegs) {
      peg.icon.on('pointerover', () => this.choose(peg));
      peg.icon.on('pointerdown', () => { this.choose(peg); this.confirm(); });
    }
    scene.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (!this.open) return;
      if (event.code === 'Escape') this.close();
      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) this.confirm();
      const way = WAYS[event.code];
      const next = way && closest(this.chosen, this.pegs, way);
      if (next) this.choose(next);
    });
  }

  show(): void {
    this.open = true;
    this.chosen = this.pegs.find(({ charm }) => this.hooks.owned.has(charm.id)) ?? this.pegs[0];
    this.describe();
    this.group.setVisible(true);
  }

  confirm(): void {
    const { charm } = this.chosen;
    if (!this.open || !this.hooks.owned.has(charm.id)) return;
    const done = this.hooks.toggle(charm);
    this.describe();
    if (!done) this.deed.setText('Three is all a neck can carry');
  }

  close(): void {
    this.open = false;
    this.hooks.closed();
  }

  update(time: number): void {
    const { group } = this;
    group.alpha += ((this.open ? 1 : 0) - group.alpha) * 0.18;
    if (!this.open && group.alpha < 0.02) group.setVisible(false);
    if (!group.visible) return;
    const worn = this.hooks.worn();
    this.hung.forEach(({ icon, halo }, i) => {
      const frame = CHARMS.findIndex(({ id }) => id === worn[i]);
      icon.setVisible(frame >= 0).setFrame(Math.max(0, frame)).setRotation(Math.sin(time / 900 + i) * 0.04);
      halo.setAlpha(frame >= 0 ? 0.34 + Math.sin(time / 420 + i) * 0.06 : 0);
    });
    for (const [i, peg] of this.pegs.entries()) {
      const found = this.hooks.owned.has(peg.charm.id);
      const on = worn.includes(peg.charm.id);
      const chosen = peg === this.chosen;
      if (found) peg.icon.setTintMode(Phaser.TintModes.MULTIPLY).setTint(on ? 0x7a6a5c : 0xffffff);
      else peg.icon.setTintMode(Phaser.TintModes.FILL).setTint(0x141b28);
      peg.icon.setAlpha(on ? 0.6 : 1).setScale(peg.icon.scale + ((chosen ? SIZE.chosen : SIZE.icon) - peg.icon.scale) * 0.2);
      peg.halo.setAlpha((chosen ? 0.4 : 0) + (found && !on ? 0.1 + 0.05 * Math.sin(time / 500 + i) : 0));
    }
  }

  private choose(peg: Peg): void {
    if (!this.open || peg === this.chosen) return;
    this.chosen = peg;
    this.hooks.browse();
    this.describe();
  }

  private describe(): void {
    const { charm } = this.chosen;
    const { owned } = this.hooks;
    const worn = this.hooks.worn();
    this.count.setText(`${owned.size} of ${CHARMS.length} charms   ·   ${worn.length} of ${WORN_LIMIT} worn`);
    if (!owned.has(charm.id)) {
      this.name.setText('An empty peg');
      this.line.setText('Something hung here. You can see where.');
      this.effect.setText('Look in chests, behind cracked walls, and behind doors that open');
      this.deed.setText('');
      return;
    }
    this.name.setText(charm.name);
    this.line.setText(charm.line);
    this.effect.setText(charm.effect);
    this.deed.setText(worn.includes(charm.id) ? 'E  ·  Take it off' : worn.length < WORN_LIMIT ? 'E  ·  Wear it' : 'Three is all a neck can carry');
  }
}
