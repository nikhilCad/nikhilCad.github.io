import Phaser from 'phaser';
import type { Vec } from '../combat/Battle';
import type { Weights } from '../world/biome';
import { Ambience } from './Ambience';
import type { Kind } from '../combat/bestiary';
import { cry, CRIES, VOICES, type Cry } from './voices';
import { Kit } from './Kit';
import { Music } from './Music';
import type { BossKind } from './score';
import { SFX, type SfxName } from './sfx';

const MIX = { effects: 0.8, voices: 0.9, ambience: 0.8, music: 0.48 };
const EARSHOT = 1500;
const REPEAT_GAP_S = 0.035;
const MUTE_KEY = 'cave-gunner:mute';

interface Moment { weights: Weights; warmth: number; /** 0..1 */ rain: number; boss: BossKind | null; rage: boolean; listener: Vec }

/** Everything the player hears. Silent, but harmless, in a browser without Web Audio. */
export class Soundscape {
  private readonly rig: { kit: Kit; ambience: Ambience; music: Music } | null = null;
  private readonly lastAt = new Map<string, number>();
  private listener: Vec = { x: 0, y: 0 };

  constructor(private readonly manager: Phaser.Sound.BaseSoundManager) {
    manager.mute = readMute();
    if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return;
    const { context, destination } = manager;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.connect(destination);
    const kit = new Kit(context, limiter);
    this.rig = { kit, ambience: new Ambience(kit, MIX.ambience), music: new Music(kit, MIX.music) };
  }

  play(name: SfxName, from?: Vec): void {
    const { gain, wet, play } = SFX[name];
    this.emit(name, gain * MIX.effects, wet, REPEAT_GAP_S, from, play);
  }

  cry(kind: Kind, name: Cry, from: Vec): void {
    const { gain, wet } = VOICES[kind];
    if (name === 'roar') this.rig?.music.duck(CRIES.roar.length * VOICES[kind].slow);
    this.emit(`${kind}:${name}`, gain * MIX.voices, wet, CRIES[name].gap, from, (kit, out, vary) => cry(kit, out, kind, name, vary));
  }

  private emit(key: string, gain: number, wet: number, gap: number, from: Vec | undefined, play: (kit: Kit, out: AudioNode, vary: number) => void): void {
    // Browsers keep audio stopped until the first key or click. Sounds from before that would all play at once.
    if (this.rig?.kit.ctx.state !== 'running') return;
    const { kit } = this.rig;
    const now = kit.ctx.currentTime;
    if (now - (this.lastAt.get(key) ?? -Infinity) < gap) return;
    const dx = from ? from.x - this.listener.x : 0;
    const distance = from ? Math.hypot(dx, from.y - this.listener.y) : 0;
    if (distance > EARSHOT) return;
    this.lastAt.set(key, now);
    const near = (1 - distance / EARSHOT) ** 1.4;
    play(kit, kit.channel(gain * near, dx / 1100, wet * (1.3 - near * 0.3)), 0.94 + Math.random() * 0.12);
  }

  update({ weights, warmth, rain, boss, rage, listener }: Moment): void {
    this.listener = listener;
    if (this.rig?.kit.ctx.state !== 'running') return;
    this.rig.ambience.update(weights, warmth, boss !== null, rain);
    this.rig.music.update(boss, rage);
  }

  /** Returns true if the sound is now off. */
  toggleMute(): boolean {
    const mute = !this.manager.mute;
    this.manager.mute = mute;
    try {
      window.localStorage.setItem(MUTE_KEY, String(mute));
    } catch {
      // Blocked storage only means that the choice is not remembered.
    }
    return mute;
  }
}

function readMute(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}
