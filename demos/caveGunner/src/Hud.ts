import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './config';
import type { Gun } from './combat/armoury';
import { DEPTH } from './depth';

const FONT = 'Georgia, "Times New Roman", serif';
const LIFE = { x: 40, y: 46, height: 16, perPoint: 2.2, longest: 520 };
const BAR = { width: 960, height: 10, y: VIEW_H - 74 };

export class Hud {
  private readonly pips: Phaser.GameObjects.Image[] = [];
  private readonly life: Record<'frame' | 'lost' | 'fill' | 'shine', Phaser.GameObjects.Rectangle>;
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly breath: Phaser.GameObjects.Text;
  private readonly gun: Phaser.GameObjects.Image;
  private readonly rounds: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly toast: Phaser.GameObjects.Text;
  private readonly speech: Phaser.GameObjects.Text;
  private readonly speechBack: Phaser.GameObjects.Image;
  private readonly goal: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly unseen: Phaser.GameObjects.Text;
  private readonly charms: Phaser.GameObjects.Image[];
  private readonly banner: Phaser.GameObjects.Text;
  private readonly bannerBack: Phaser.GameObjects.Image;
  private readonly boss: { group: Phaser.GameObjects.Container; name: Phaser.GameObjects.Text; fill: Phaser.GameObjects.Rectangle; lost: Phaser.GameObjects.Rectangle };

  constructor(private readonly scene: Phaser.Scene) {
    const text = (x: number, y: number, size: number) =>
      scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: '#e6f2f4' })
        .setScrollFactor(0).setDepth(DEPTH.hud).setShadow(0, 2, '#000000', 10);
    const strip = (colour: number, height: number, width = 1) => scene.add.rectangle(LIFE.x, LIFE.y, width, height, colour).setOrigin(0, 0.5).setScrollFactor(0).setDepth(DEPTH.hud);
    this.life = {
      frame: strip(0x02050a, LIFE.height + 8, 1).setX(LIFE.x - 4).setAlpha(0.85).setStrokeStyle(1.5, 0xb9ae9a, 0.6),
      lost: strip(0xf1ead8, LIFE.height), fill: strip(0xe8793f, LIFE.height), shine: strip(0xffc98a, 3).setY(LIFE.y - 4).setAlpha(0.7),
    };
    scene.add.sprite(57, 142, 'breath').play('breath').setScrollFactor(0).setDepth(DEPTH.hud);
    this.breath = text(88, 128, 28);
    this.prompt = text(VIEW_W / 2, VIEW_H * 0.87, 24).setOrigin(0.5).setAlpha(0);
    this.gun = scene.add.image(80, 204, 'guns', 0).setScale(0.62).setScrollFactor(0).setDepth(DEPTH.hud).setVisible(false);
    this.rounds = text(136, 190, 24);
    this.status = text(VIEW_W - 40, 36, 22).setOrigin(1, 0).setAlpha(0.55);
    this.title = text(VIEW_W / 2, VIEW_H * 0.22, 64).setDepth(DEPTH.menu - 1).setOrigin(0.5).setAlpha(0).setLetterSpacing(8);
    // Passing words stay under an open page.
    this.toast = text(VIEW_W / 2, VIEW_H * 0.8, 30).setDepth(DEPTH.menu - 1).setOrigin(0.5).setAlpha(0).setLetterSpacing(2);
    this.speechBack = scene.add.image(VIEW_W / 2, VIEW_H * 0.72, 'glow').setTint(0x010306).setDisplaySize(1900, 330).setScrollFactor(0).setDepth(DEPTH.menu - 2).setAlpha(0);
    this.speech = text(VIEW_W / 2, VIEW_H * 0.72, 31).setDepth(DEPTH.menu - 1).setOrigin(0.5).setAlpha(0).setFontStyle('italic').setAlign('center').setWordWrapWidth(1100).setLineSpacing(10);
    this.goal = text(VIEW_W - 40, 72, 22).setOrigin(1, 0).setAlpha(0.75).setAlign('right').setColor('#f0dcae');
    this.hint = text(VIEW_W / 2, VIEW_H * 0.835, 28).setOrigin(0.5).setAlpha(0).setColor('#fff0c8');
    this.unseen = text(LIFE.x, 262, 21).setText('unseen').setFontStyle('italic').setAlpha(0);
    this.charms = [0, 1, 2].map((i) => scene.add.image(VIEW_W - 62 - i * 62, VIEW_H - 58, 'charm', 0).setScale(0.5).setScrollFactor(0).setDepth(DEPTH.menu - 1).setAlpha(0.85).setVisible(false));
    this.bannerBack = scene.add.image(VIEW_W / 2, VIEW_H * 0.46, 'glow').setTint(0x010306).setDisplaySize(VIEW_W * 2, 900).setScrollFactor(0).setDepth(DEPTH.banner).setAlpha(0);
    this.banner = text(VIEW_W / 2, VIEW_H * 0.46, 84).setOrigin(0.5).setAlpha(0).setLetterSpacing(10).setDepth(DEPTH.banner + 1);

    const left = VIEW_W / 2 - BAR.width / 2;
    const bar = (colour: number, width: number, height: number) => scene.add.rectangle(left, BAR.y, width, height, colour).setOrigin(0, 0.5);
    const frame = bar(0x02050a, BAR.width + 8, BAR.height + 8).setX(left - 4).setStrokeStyle(1.5, 0xb9ae9a, 0.6);
    const lost = bar(0xf1ead8, BAR.width, BAR.height);
    const fill = bar(0xffffff, BAR.width, BAR.height);
    const name = text(left, BAR.y - 50, 30).setLetterSpacing(3);
    this.boss = { group: scene.add.container(0, 0, [frame, lost, fill, name]).setScrollFactor(0, 0, true).setDepth(DEPTH.hud).setAlpha(0), name, fill, lost };
  }

  /** The bar grows with the life it holds. Sips of lamp oil burn below it. */
  setHealth(hp: number, life: number, sips: number, mostSips: number): void {
    const { frame, lost, fill, shine } = this.life;
    const scale = Math.min(LIFE.perPoint, LIFE.longest / life);
    frame.setSize(life * scale + 8, LIFE.height + 8);
    fill.setSize(hp * scale, LIFE.height);
    shine.setSize(hp * scale, 3);
    lost.setSize(Math.max(hp * scale, lost.width + (hp * scale - lost.width) * 0.06), LIFE.height);
    while (this.pips.length < mostSips) this.pips.push(this.scene.add.image(54 + this.pips.length * 34, 92, 'pip', 0).setScale(0.72).setScrollFactor(0).setDepth(DEPTH.hud));
    this.pips.forEach((pip, i) => pip.setFrame(i < sips ? 0 : 1));
  }

  setBreath(breath: number): void {
    this.breath.setText(String(breath));
  }

  /** `reload` is progress 0..1, or null when the gun is ready. */
  setGun(gun: Gun | null, rounds: number, reload: number | null): void {
    this.gun.setVisible(gun !== null).setAlpha(reload === null ? 1 : 0.35 + reload * 0.4);
    if (gun) this.gun.setFrame(gun.frame);
    const count = !gun || gun.melee ? '' : reload !== null ? 'reloading' : rounds === 0 ? 'returning' : `${rounds} / ${gun.magazine}`;
    this.rounds.setText([count, gun?.temper ? `+${gun.temper}` : ''].filter(Boolean).join('   ')).setAlpha(reload === null ? 1 : 0.6);
  }

  /** A quiet line about what E does here. Null hides it. */
  setPrompt(text: string | null): void {
    if (text) this.prompt.setText(text);
    this.prompt.alpha += ((text ? 0.8 : 0) - this.prompt.alpha) * 0.12;
  }

  /** Teaches one thing, while it is of use. Null hides it. */
  setHint(text: string | null): void {
    if (text) this.hint.setText(text);
    this.hint.alpha += ((text ? 0.9 : 0) - this.hint.alpha) * 0.08;
  }

  /** `outmatched` colours the line when the dark is far ahead of the wanderer. */
  setStatus(text: string, outmatched: boolean): void {
    this.status.setText(text).setColor(outmatched ? '#ff9a7a' : '#e6f2f4').setAlpha(outmatched ? 0.9 : 0.55);
  }

  /** Pass null when no boss is awake. */
  setBoss(boss: { name: string; health: number; colour: number } | null): void {
    const { group, name, fill, lost } = this.boss;
    group.alpha += ((boss ? 1 : 0) - group.alpha) * 0.1;
    if (!boss) return;
    name.setText(boss.name);
    fill.setFillStyle(boss.colour).setScale(boss.health, 1);
    lost.scaleX = boss.health > lost.scaleX ? boss.health : lost.scaleX + (boss.health - lost.scaleX) * 0.05;
  }

  showArea(name: string): void {
    this.flash([this.title], this.title, name, 2400);
  }

  showToast(message: string): void {
    this.flash([this.toast], this.toast, message, 1800);
  }

  /** Words from behind a door, or cut into a stone. They stay long enough to read twice. */
  showSpeech(message: string): void {
    this.flash([this.speech, this.speechBack], this.speech, message, 2600 + message.length * 45);
  }

  /** The closest promise and the way to it. Null hides it. */
  setGoal(text: string | null): void {
    this.goal.setText(text ?? '');
  }

  setHidden(hidden: boolean): void {
    this.unseen.alpha += ((hidden ? 0.8 : 0) - this.unseen.alpha) * 0.12;
  }

  /** Frames of the worn charms. */
  setCharms(frames: number[]): void {
    this.charms.forEach((charm, i) => charm.setVisible(i < frames.length).setFrame(frames[i] ?? 0));
  }

  showBanner(message: string, colour: string): void {
    this.banner.setColor(colour);
    this.flash([this.banner, this.bannerBack], this.banner, message, 1500);
  }

  private flash(targets: (Phaser.GameObjects.Text | Phaser.GameObjects.Image)[], label: Phaser.GameObjects.Text, message: string, hold: number): void {
    this.scene.tweens.killTweensOf(targets);
    targets.forEach((target) => target.setAlpha(0));
    label.setText(message);
    this.scene.tweens.add({ targets, alpha: 0.95, duration: 700, hold, yoyo: true, ease: 'Sine.inOut' });
  }
}
