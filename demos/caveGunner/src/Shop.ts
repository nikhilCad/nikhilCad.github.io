import Phaser from 'phaser';
import type { Gun } from './combat/armoury';
import type { Vec } from './combat/Battle';
import { DEPTH, sortedDepth } from './depth';
import { ACCENT } from './palette';
import { SHOP } from './world/shops';

const OFFER_REACH = 88;
const FONT = 'Georgia, "Times New Roman", serif';

interface Stall { gun: Gun; x: number; y: number; ware: Phaser.GameObjects.Image; light: Phaser.GameObjects.Image }

/** The Obol Widow and her wares. */
export class Shop {
  readonly keeper: Vec;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly stalls: Stall[];
  private readonly fixed: Phaser.GameObjects.GameObject[] = [];
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, readonly x: number, readonly y: number, stock: Gun[], private readonly owned: Set<string>) {
    this.keeper = { x: x + SHOP.keeper.x, y: y + SHOP.keeper.y };
    this.sprite = scene.add.sprite(this.keeper.x, this.keeper.y, 'keeper').play('keeper-idle').setOrigin(0.5, 280 / 320).setDepth(sortedDepth(this.keeper.y));
    this.sprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.sprite.play('keeper-idle'));
    const glow = (gx: number, gy: number, tint: number, scale: number, alpha: number, depth: number) =>
      scene.add.image(gx, gy, 'glow').setTint(tint).setScale(scale).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
    this.fixed.push(glow(this.keeper.x, this.keeper.y - 40, 0xff9a4a, 3.4, 0.5, DEPTH.groundLight), glow(this.keeper.x, this.keeper.y - 120, 0xff9a4a, 1.9, 0.14, DEPTH.glow));

    this.stalls = stock.map((gun, i) => {
      const at = { x: x + SHOP.stalls[i].x, y: y + SHOP.stalls[i].y };
      this.fixed.push(scene.add.image(at.x, at.y, 'altar').setOrigin(0.5, 88 / 112).setDepth(sortedDepth(at.y)));
      return {
        gun, ...at,
        ware: scene.add.image(at.x, at.y - 66, 'guns', gun.frame).setScale(0.8).setDepth(sortedDepth(at.y + 1)),
        light: glow(at.x, at.y - 60, ACCENT.breath, 0.5, 0.35, DEPTH.glow),
      };
    });
    this.label = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '24px', color: '#e6f2f4', align: 'center', lineSpacing: 6 })
      .setOrigin(0.5, 1).setDepth(DEPTH.hud).setShadow(0, 2, '#000000', 12).setAlpha(0);
  }

  update(time: number, player: Vec): void {
    for (const [i, { gun, y, ware, light }] of this.stalls.entries()) {
      const sold = this.owned.has(gun.id);
      ware.setVisible(!sold).setY(y - 66 + Math.sin(time / 600 + i) * 5);
      light.setVisible(!sold);
    }
    const stall = this.stallNear(player);
    this.label.alpha += ((stall ? 1 : 0) - this.label.alpha) * 0.2;
    if (!stall) return;
    const { gun } = stall;
    this.label.setPosition(stall.x, stall.y - 108);
    this.label.setText(this.owned.has(gun.id) ? 'Yours' : `${gun.name}\n${gun.line}\n${gun.price} breaths  ·  E`);
  }

  offerNear(player: Vec): Gun | null {
    const gun = this.stallNear(player)?.gun;
    return gun && !this.owned.has(gun.id) ? gun : null;
  }

  react(sold: boolean): void {
    this.sprite.play(sold ? 'keeper-pleased' : 'keeper-sour');
  }

  destroy(): void {
    for (const object of [this.sprite, this.label, ...this.fixed, ...this.stalls.flatMap(({ ware, light }) => [ware, light])]) object.destroy();
  }

  private stallNear(player: Vec): Stall | null {
    const distance = (s: Stall) => Math.hypot(s.x - player.x, s.y - player.y);
    const [nearest] = [...this.stalls].sort((a, b) => distance(a) - distance(b));
    return nearest && distance(nearest) < OFFER_REACH ? nearest : null;
  }
}
