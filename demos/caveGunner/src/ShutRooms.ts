import Phaser from 'phaser';
import { SHEETS } from './art';
import type { Vec } from './combat/Battle';
import { TILE } from './config';
import { DEPTH, sortedDepth } from './depth';
import { CHEST_ORIGIN } from './Secrets';
import type { Cave } from './world/cave';
import { chunkKey } from './world/ChunkManager';
import { findVault, type Vault } from './world/vaults';

/** A slam breaks a cracked wall at once. Anything else has to chip at it. */
export const WALL_STRENGTH = 6;
const REACH = 105;

interface Room { key: string; vault: Vault; strength: number; crack: Phaser.GameObjects.Image; things: Phaser.GameObjects.Image[] }
export type Found = Pick<Room, 'key' | 'vault'> & Vec;

/** Key of a shut room in the list of opened things. */
export const roomKey = (key: string) => `room:${key}`;

/** Cracked walls, and what stands in the rooms behind them. */
export class ShutRooms {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly scene: Phaser.Scene, private readonly cave: Cave, private readonly broken: ReadonlySet<string>, private readonly opened: ReadonlySet<string>) {}

  /** `cells` are the untouched cells of the chunk. */
  enterChunk(cx: number, cy: number, cells: boolean[][]): void {
    const key = chunkKey(cx, cy);
    const vault = findVault(this.cave, cx, cy, cells);
    if (!vault || this.rooms.has(key)) return;
    const open = this.broken.has(key);
    const crack = this.scene.add.image(vault.door.x * TILE, vault.door.y * TILE + 4, 'crack', open ? 2 : 0).setOrigin(0.5, 188 / 192).setScale(0.86, open ? 0.8 : 0.72).setDepth(open ? DEPTH.ground : DEPTH.cap + 0.1);
    const room: Room = { key, vault, strength: WALL_STRENGTH, crack, things: [] };
    this.rooms.set(key, room);
    if (open) this.furnish(room);
  }

  leaveChunk(key: string): void {
    const room = this.rooms.get(key);
    if (!room) return;
    for (const image of [room.crack, ...room.things]) image.destroy();
    this.rooms.delete(key);
  }

  /** A blow lands near a wall. Returns the room if it was cracked, and says whether it gave way. */
  hit(at: Vec, reach: number, force: number): (Found & { broke: boolean }) | null {
    for (const room of this.rooms.values()) {
      const { key, vault } = room;
      const door = { x: vault.door.x * TILE, y: vault.door.y * TILE };
      if (this.broken.has(key) || Math.hypot(door.x - at.x, door.y - 20 - at.y) > reach) continue;
      room.strength -= force;
      room.crack.setFrame(1);
      const broke = room.strength <= 0;
      if (broke) {
        room.crack.setFrame(2).setScale(0.86, 0.8).setDepth(DEPTH.ground);
        this.furnish(room);
      }
      return { key, vault, ...door, broke };
    }
    return null;
  }

  /** Something in an open room that can still be read or taken. */
  near(at: Vec): Found | null {
    for (const { key, vault } of this.rooms.values()) {
      const spot = { x: vault.room.x * TILE, y: vault.room.y * TILE };
      if (vault.kind === 'warden' || !this.broken.has(key) || Math.hypot(spot.x - at.x, spot.y - at.y) > REACH) continue;
      if (vault.kind === 'lore' || !this.opened.has(roomKey(key))) return { key, vault, ...spot };
    }
    return null;
  }

  /** Wardens that still wait in the loaded rooms. */
  wardenOf(key: string): Vec | null {
    const room = this.rooms.get(key);
    if (room?.vault.kind !== 'warden' || !this.broken.has(key) || this.opened.has(roomKey(key))) return null;
    return { x: room.vault.room.x * TILE, y: room.vault.room.y * TILE };
  }

  take(key: string): void {
    this.rooms.get(key)?.things[0]?.setFrame(3);
  }

  private furnish(room: Room): void {
    const { kind, room: at } = room.vault;
    const [x, y] = [at.x * TILE, at.y * TILE];
    if (kind !== 'warden') {
      const stele = kind === 'lore';
      const thing = stele
        ? this.scene.add.image(x, y, 'stele').setOrigin(0.5, SHEETS.stele.ground / SHEETS.stele.h)
        : this.scene.add.image(x, y, 'chest', this.opened.has(roomKey(room.key)) ? 3 : 0).setOrigin(0.5, CHEST_ORIGIN);
      room.things.push(thing.setDepth(sortedDepth(y)));
    }
    room.things.push(this.scene.add.image(x, y - 30, 'glow').setTint(0xffb870).setScale(2.2).setAlpha(0.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.groundLight));
  }
}
