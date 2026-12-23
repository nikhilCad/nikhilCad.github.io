import Phaser from 'phaser';
import type { Vec } from './combat/Battle';
import { BRANCHES, LEVEL_CAP, SKILLS, isOpen, levelCost, levelPreview, levelsTaken, type Levels, type Skill } from './combat/skills';
import { VIEW_H, VIEW_W } from './config';
import { DEPTH } from './depth';
import { playOnce } from './effects';
import { FONT, WAYS, closest, type Menu } from './menu';
import { ACCENT } from './palette';
import { ROOTS, TREE, limbPoint, nodeShare } from './treeShape';

const AT = { x: (VIEW_W - TREE.w) / 2, y: 74 };
const FIRE = 0xff9a4a;
const SAP_GAP = 0.034;
const ICON = { size: 0.56, chosen: 0.72 };
const BOWL = { size: 1, chosen: 1.22 };
const LABEL_LIFT = 52;

/** A skill on a limb, or the root that carries the levels of that limb. */
interface Node { branch: number; skill: Skill | null; x: number; y: number; icon: Phaser.GameObjects.Image | Phaser.GameObjects.Text; halo: Phaser.GameObjects.Image; sap: Phaser.GameObjects.Image[] }
interface Hooks {
  breath(): number;
  embers(): number;
  levels(): Levels;
  worn(): readonly string[];
  /** Both return true if the price was paid. */
  raise(branch: number): boolean;
  kindle(skill: Skill): boolean;
  browse(): void;
  closed(): void;
}

/** The ash tree that shows in a campfire. Fire climbs each limb as its skills are kindled. */
export class SkillTree implements Menu {
  open = false;
  private readonly group: Phaser.GameObjects.Container;
  private readonly nodes: Node[];
  private readonly level: Phaser.GameObjects.Text;
  private readonly name: Phaser.GameObjects.Text;
  private readonly line: Phaser.GameObjects.Text;
  private readonly effect: Phaser.GameObjects.Text;
  private readonly price: Phaser.GameObjects.Text;
  private chosen: Node;

  constructor(private readonly scene: Phaser.Scene, private readonly owned: ReadonlySet<string>, private readonly hooks: Hooks) {
    const text = (x: number, y: number, size: number, colour = '#e6f2f4') =>
      scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: colour, align: 'center' }).setOrigin(0.5).setShadow(0, 2, '#000000', 10);
    const glow = (x: number, y: number, scale: number, tint: number) =>
      scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(scale).setAlpha(0);

    const back = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x03060c, 0.9).setInteractive();
    const hearth = glow(VIEW_W / 2, AT.y + TREE.base.y - 40, 2.6, FIRE).setAlpha(0.4);
    const tree = scene.add.image(AT.x, AT.y, 'tree').setOrigin(0);
    this.nodes = SKILLS.map((skill, frame) => {
      const { x, y } = this.place(skill.branch, nodeShare(skill.step));
      const sap: Phaser.GameObjects.Image[] = [];
      for (let t = Math.max(0.03, nodeShare(skill.step - 1)); t < nodeShare(skill.step); t += SAP_GAP) {
        const at = this.place(skill.branch, t);
        sap.push(glow(at.x, at.y, 0.2 - t * 0.07, FIRE));
      }
      const icon = scene.add.image(x, y, 'relics', frame).setInteractive({ useHandCursor: true });
      return { branch: skill.branch, skill, x, y, icon, halo: glow(x, y, 0.36, FIRE), sap };
    });
    ROOTS.forEach((root, branch) => {
      const [x, y] = [AT.x + root.x, AT.y + root.y];
      const icon = text(x, y, 38, '#fff0c8').setText('00').setPadding(14, 12, 14, 12).setInteractive({ useHandCursor: true });
      this.nodes.push({ branch, skill: null, x, y, icon, halo: glow(x, y, 0.5, FIRE), sap: [] });
    });
    const names = BRANCHES.map((branch, i) => {
      const { x, y } = this.place(i, 1);
      return text(x, y - LABEL_LIFT, 26, '#b9ae9a').setText(branch).setLetterSpacing(4);
    });
    names.push(...ROOTS.map(({ x, y }, i) => text(AT.x + x, AT.y + y + 68, 22, '#b9ae9a').setText(BRANCHES[i]).setLetterSpacing(3)));
    this.level = text(VIEW_W / 2, 32, 28).setLetterSpacing(3);
    this.name = text(VIEW_W / 2, 922, 34).setLetterSpacing(2);
    this.line = text(VIEW_W / 2, 957, 21, '#93a3b0').setFontStyle('italic');
    this.effect = text(VIEW_W / 2, 991, 25);
    this.price = text(VIEW_W / 2, 1030, 24, '#fff0c8');
    const help = text(VIEW_W - 40, VIEW_H - 36, 20, '#93a3b0').setOrigin(1, 0.5).setText('Tab  ·  charms       Esc  ·  rise');

    this.group = scene.add.container(0, 0, [
      back, hearth, tree, ...this.nodes.flatMap(({ sap }) => sap), ...this.nodes.flatMap(({ halo, icon }) => [halo, icon]),
      ...names, this.level, this.name, this.line, this.effect, this.price, help,
    ]).setScrollFactor(0).setDepth(DEPTH.menu).setAlpha(0).setVisible(false);
    // The pointer test reads the scroll factor of each child, not that of the container.
    for (const child of this.group.list) (child as Phaser.GameObjects.Image).setScrollFactor(0);
    this.chosen = this.nodes[0];

    for (const node of this.nodes) {
      node.icon.on('pointerover', () => this.choose(node));
      node.icon.on('pointerdown', () => { this.choose(node); this.confirm(); });
    }
    scene.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (!this.open) return;
      if (event.code === 'Escape') this.close();
      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) this.confirm();
      const way = WAYS[event.code];
      const next = way && closest(this.chosen, this.nodes, way);
      if (next) this.choose(next);
    });
  }

  show(): void {
    this.open = true;
    this.chosen = this.nodes.find(({ skill, branch }) => !skill && branch === this.chosen.branch)!;
    this.describe();
    this.group.setVisible(true);
  }

  confirm(): void {
    const { skill, branch, x, y } = this.chosen;
    if (!this.open || !(skill ? this.hooks.kindle(skill) : this.hooks.raise(branch))) return;
    this.describe();
    for (const [effect, scale] of [['burst', 1.1], ['spark', 1.6]] as const) {
      playOnce(this.scene, effect, x, y, DEPTH.menu + 1, effect === 'burst' ? FIRE : ACCENT.breath).setScale(scale).setScrollFactor(0);
    }
  }

  update(time: number): void {
    const { group } = this;
    group.alpha += ((this.open ? 1 : 0) - group.alpha) * 0.18;
    if (!this.open && group.alpha < 0.02) group.setVisible(false);
    if (!group.visible) return;
    const levels = this.hooks.levels();
    const canRaise = this.hooks.breath() >= levelCost(levelsTaken(levels));
    const canKindle = this.hooks.embers() > 0;
    for (const [i, node] of this.nodes.entries()) {
      const { skill, branch, icon, halo, sap } = node;
      if (!skill) (icon as Phaser.GameObjects.Text).setText(String(levels[branch]));
      const lit = skill ? this.owned.has(skill.id) : levels[branch] > 0;
      const open = skill ? isOpen(skill, this.owned) : levels[branch] < LEVEL_CAP;
      const affordable = skill ? canKindle : canRaise;
      const chosen = node === this.chosen;
      const pulse = 0.5 + 0.5 * Math.sin(time / 420 + i);
      icon.setTint(lit ? 0xffffff : open ? 0x9fb0c4 : 0x414d60);
      const size = skill ? ICON : BOWL;
      icon.setScale(icon.scale + ((chosen ? size.chosen : size.size) - icon.scale) * 0.2);
      halo.setTint(lit ? FIRE : ACCENT.breath).setAlpha(lit ? (skill ? 0.62 : 0.16 + (0.5 * levels[branch]) / LEVEL_CAP) + pulse * 0.1 : (open && affordable ? 0.16 + pulse * 0.22 : 0) + (chosen ? 0.22 : 0));
      sap.forEach((drop, n) => { drop.alpha += ((lit ? 0.6 + 0.3 * Math.sin(time / 240 - n * 0.9) : 0) - drop.alpha) * 0.07; });
    }
  }

  close(): void {
    this.open = false;
    this.hooks.closed();
  }

  private place(branch: number, t: number): Vec {
    const { x, y } = limbPoint(branch, t);
    return { x: AT.x + x, y: AT.y + y };
  }

  private choose(node: Node): void {
    if (!this.open || node === this.chosen) return;
    this.chosen = node;
    this.hooks.browse();
    this.describe();
  }

  private describe(): void {
    const { skill, branch } = this.chosen;
    const levels = this.hooks.levels();
    const [breath, embers] = [this.hooks.breath(), this.hooks.embers()];
    this.level.setText(`Level ${1 + levelsTaken(levels)}   ·   ${breath} breaths   ·   ${embers} ${embers === 1 ? 'ember' : 'embers'}`);
    if (!skill) {
      const cost = levelCost(levelsTaken(levels));
      const full = levels[branch] >= LEVEL_CAP;
      this.name.setText(`Root of ${BRANCHES[branch]}  ${levels[branch]}`);
      this.line.setText(ROOT_LINES[branch]);
      this.effect.setText(levelPreview(branch, this.owned, levels, this.hooks.worn()).map(([name, now, next]) => (full ? `${name} ${now}` : `${name} ${now} → ${next}`)).join('   ·   '));
      this.price.setText(full ? 'It can hold no more' : breath < cost ? `${cost} breaths. You carry ${breath}` : `${cost} breaths  ·  E`);
      return;
    }
    this.name.setText(skill.name);
    this.line.setText(skill.line);
    this.effect.setText(skill.effect);
    this.price.setText(
      this.owned.has(skill.id) ? 'It burns already'
        : !isOpen(skill, this.owned) ? 'The fire has not climbed this far'
          : embers < 1 ? 'It needs an ember. Every fifth level leaves one, and so does every boss'
            : '1 ember  ·  E',
    );
  }
}

const ROOT_LINES = ['It asks how long you can burn.', 'It asks how hard you can hold.', 'It asks how much you can bury.', 'It asks how little of you is there.'];
