import Phaser from 'phaser';
import { Campfire } from '../Campfire';
import { TILE, WALL_HEIGHT } from '../config';
import { Shop } from '../Shop';
import { Decor, type Wreck } from '../Decor';
import { DEPTH } from '../depth';
import { cornerMask, tileIndex } from './autotile';
import { Place } from '../Place';
import { BIOMES, blend, dominant, type Weights } from './biome';
import { CAPS, COVERS, covered, placePuddles, type Puddle } from './ground';
import { CHUNK, Cave } from './cave';
import { shopStock } from './shops';
import { findVault, type Vault } from './vaults';

const CHUNK_PX = CHUNK * TILE;
const LOAD_RADIUS = 1;
const KEEP_RADIUS = 2;

const LAYERS = [
  { texture: 'rock-shade', depth: DEPTH.shade, offsetY: 12, tinted: false },
  { texture: 'rock-face', depth: DEPTH.face, offsetY: 0, tinted: true },
  { texture: 'rock-top', depth: DEPTH.top, offsetY: -WALL_HEIGHT, tinted: true },
];

/** A region starts to change the ground at this share, and has changed it at the second one. */
const FADE = [0.12, 0.55];
const COBBLES = 8.2;
const SNOW = COVERS.indexOf('snow');
const CORNERS = [{ mask: 1, dx: 0, dy: 0 }, { mask: 2, dx: 1, dy: 0 }, { mask: 4, dx: 0, dy: 1 }, { mask: 8, dx: 1, dy: 1 }];

interface LoadedChunk {
  cx: number;
  cy: number;
  /** As the cave made them. A broken wall does not change them. */
  cells: boolean[][];
  vault: Vault | null;
  maps: Phaser.Tilemaps.Tilemap[];
  decor: Decor;
  campfire: Campfire | null;
  shop: Shop | null;
  place: Place | null;
  solids: Set<string>;
  puddles: Puddle[];
}

export interface ChunkHooks {
  loaded(cx: number, cy: number, cells: boolean[][]): void;
  unloaded(key: string): void;
}

export const chunkKey = (cx: number, cy: number) => `${cx},${cy}`;

export class ChunkManager {
  private readonly loaded = new Map<string, LoadedChunk>();
  /** Standing water of all loaded chunks. */
  puddles: Puddle[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cave: Cave,
    private readonly litCampfires: Set<string>,
    private readonly fallenBosses: Set<string>,
    private readonly ownedGuns: Set<string>,
    private readonly broken: Set<string>,
    private readonly hooks: ChunkHooks,
  ) {}

  forEachLoaded(visit: ChunkHooks['loaded']): void {
    for (const { cx, cy, cells } of this.loaded.values()) visit(cx, cy, cells);
  }

  /** Opens the room behind a cracked wall. */
  breakWall(key: string): void {
    this.broken.add(key);
    const chunk = this.loaded.get(key);
    if (!chunk) return;
    chunk.maps.forEach((map) => map.destroy());
    chunk.maps = this.ground(chunk);
  }

  /** Blackens the plants of a cell for a while. */
  scorch(x: number, y: number): void {
    this.loaded.get(chunkKey(Math.floor(x / CHUNK_PX), Math.floor(y / CHUNK_PX)))?.decor.scorch(x, y);
  }

  /** Hits the scenery around a point. */
  blow(at: { x: number; y: number }, reach: number, force: number, by: string): Wreck[] {
    const wrecks: Wreck[] = [];
    for (const { cx, cy, decor } of this.loaded.values()) {
      const outside = Math.max(cx * CHUNK_PX - at.x, at.x - (cx + 1) * CHUNK_PX, cy * CHUNK_PX - at.y, at.y - (cy + 1) * CHUNK_PX);
      if (outside < reach + TILE) wrecks.push(...decor.blow(at, reach, force, by));
    }
    return wrecks;
  }

  isCut(x: number, y: number): boolean {
    return this.loaded.get(chunkKey(Math.floor(x / CHUNK_PX), Math.floor(y / CHUNK_PX)))?.decor.isCut(x, y) ?? false;
  }

  regrow(): void {
    for (const { decor } of this.loaded.values()) decor.regrow();
  }

  isLoaded(key: string): boolean {
    return this.loaded.has(key);
  }

  /** A beaten lair gets its own campfire. */
  raiseCampfire(key: string): void {
    const chunk = this.loaded.get(key);
    if (chunk && !chunk.campfire) chunk.campfire = this.campfire(chunk.cx, chunk.cy);
  }

  /** Loads everything around a point at once. Use it for spawns and teleports. */
  loadAll(x: number, y: number): void {
    while (this.stream(x, y));
  }

  update(time: number, view: Phaser.Geom.Rectangle, player: { x: number; y: number }): void {
    this.stream(player.x, player.y);
    for (const { decor, campfire, shop, place } of this.loaded.values()) {
      decor.update(time, view, player);
      campfire?.update(time);
      shop?.update(time, player);
      place?.update(player);
    }
  }

  campfireNear(x: number, y: number, radius: number): Campfire | null {
    for (const { campfire } of this.loaded.values()) {
      if (campfire && Math.hypot(campfire.x - x, campfire.y - y) < radius) return campfire;
    }
    return null;
  }

  shopNear(x: number, y: number, radius: number): Shop | null {
    for (const { shop } of this.loaded.values()) {
      if (shop && Math.hypot(shop.x - x, shop.y - y) < radius) return shop;
    }
    return null;
  }

  /** The town around a point, with its chunk. */
  townNear(x: number, y: number, radius: number): (LoadedChunk & { place: Place }) | null {
    for (const chunk of this.loaded.values()) {
      const town = chunk.place?.town;
      if (town && Math.hypot(town.x * TILE - x, town.y * TILE - y) < radius) return chunk as LoadedChunk & { place: Place };
    }
    return null;
  }

  onBlaze(x: number, y: number, radius: number): { x: number; y: number } | null {
    for (const { decor } of this.loaded.values()) {
      const blaze = decor.blazes.find((b) => Math.hypot(b.x - x, (b.y - y) * 1.5) < radius);
      if (blaze) return blaze;
    }
    return null;
  }

  readonly isRock = (x: number, y: number): boolean => {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const chunk = this.loaded.get(chunkKey(cx, cy));
    if (!chunk) return true;
    if (chunk.cells[y - cy * CHUNK][x - cx * CHUNK]) return !(chunk.vault && this.broken.has(chunkKey(cx, cy)) && chunk.vault.opens.has(`${x},${y}`));
    return chunk.solids.size > 0 && chunk.solids.has(`${x},${y}`);
  };

  /** Loads at most one chunk per call to avoid frame spikes. Returns true if it loaded one. */
  private stream(x: number, y: number): boolean {
    const px = Math.floor(x / CHUNK_PX);
    const py = Math.floor(y / CHUNK_PX);

    for (const [key, chunk] of this.loaded) {
      if (Math.max(Math.abs(chunk.cx - px), Math.abs(chunk.cy - py)) <= KEEP_RADIUS) continue;
      chunk.maps.forEach((map) => map.destroy());
      chunk.decor.destroy(this.scene);
      chunk.campfire?.destroy();
      chunk.shop?.destroy();
      chunk.place?.destroy();
      this.loaded.delete(key);
      this.gatherWater();
      this.hooks.unloaded(key);
    }
    for (let cy = py - LOAD_RADIUS; cy <= py + LOAD_RADIUS; cy++) {
      for (let cx = px - LOAD_RADIUS; cx <= px + LOAD_RADIUS; cx++) {
        if (this.loaded.has(chunkKey(cx, cy))) continue;
        this.load(cx, cy);
        return true;
      }
    }
    return false;
  }

  private load(cx: number, cy: number): void {
    const cells = this.cave.cells(cx, cy);
    const vault = findVault(this.cave, cx, cy, cells);
    const regionOf = (x: number, y: number) => dominant(this.cave.biome(x, y));
    const town = this.cave.town(cx, cy);
    const landmark = town?.landmark ?? this.cave.landmark(cx, cy);
    this.loaded.set(chunkKey(cx, cy), {
      cx, cy, cells, vault, maps: this.ground({ cx, cy, cells, vault }),
      decor: new Decor(this.scene, this.cave, cx, cy, cells), campfire: this.campfire(cx, cy), shop: this.shop(cx, cy),
      place: landmark && new Place(this.scene, regionOf(landmark.x, landmark.y), town, landmark),
      solids: this.cave.solids(cx, cy),
      puddles: placePuddles(this.cave, cx, cy, cells, regionOf),
    });
    this.gatherWater();
    this.hooks.loaded(cx, cy, cells);
  }

  private gatherWater(): void {
    this.puddles = [...this.loaded.values()].flatMap((chunk) => chunk.puddles);
  }

  private ground({ cx, cy, cells: made, vault }: Pick<LoadedChunk, 'cx' | 'cy' | 'cells' | 'vault'>): Phaser.Tilemaps.Tilemap[] {
    const cells = vault && this.broken.has(chunkKey(cx, cy)) ? made.map((line, row) => line.map((rock, col) => rock && !vault.opens.has(`${cx * CHUNK + col},${cy * CHUNK + row}`))) : made;
    const data = Array.from({ length: CHUNK }, (_, row) =>
      Array.from({ length: CHUNK }, (_, col) => {
        const mask = cornerMask(cells[row][col], cells[row][col + 1], cells[row + 1][col], cells[row + 1][col + 1]);
        return mask === 0 ? -1 : tileIndex(mask, col, row);
      }),
    );
    // One more than the chunk on each side, because a tile sits between four cells.
    const regions = Array.from({ length: CHUNK + 1 }, (_, row) => Array.from({ length: CHUNK + 1 }, (_, col) => this.cave.biome(cx * CHUNK + col, cy * CHUNK + row)));
    const tints = data.map((line, row) => line.map((_, col) => blend(regions[row][col], 'rock')));

    const maps = LAYERS.map(({ texture, depth, offsetY, tinted }) => {
      const map = this.scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
      const layer = map.createLayer(0, map.addTilesetImage(texture)!, cx * CHUNK_PX + TILE / 2, cy * CHUNK_PX + TILE / 2 + offsetY)!;
      layer.setDepth(depth);
      if (tinted) layer.forEachTile((tile) => { tile.tint = tints[tile.y][tile.x]; });
      return map;
    });

    maps.push(...this.dress(cx, cy, cells, data, regions));
    return maps;
  }

  /** Ground cover and rock caps. Each region has its own, and they fade where regions meet. */
  private dress(cx: number, cy: number, cells: boolean[][], rock: number[][], regions: Weights[][]): Phaser.Tilemaps.Tilemap[] {
    const maps: Phaser.Tilemaps.Tilemap[] = [];
    const lay = (texture: string, data: number[][], depth: number, offsetY: number, alpha: (col: number, row: number) => number) => {
      const map = this.scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
      const layer = map.createLayer(0, map.addTilesetImage(texture)!, cx * CHUNK_PX + TILE / 2, cy * CHUNK_PX + TILE / 2 + offsetY)!;
      layer.setDepth(depth).forEachTile((tile) => { tile.alpha = alpha(tile.x, tile.y); });
      maps.push(map);
    };
    const patch = (inside: (x: number, y: number) => boolean) => {
      const at = Array.from({ length: CHUNK + 1 }, (_, row) => Array.from({ length: CHUNK + 1 }, (_, col) => inside(cx * CHUNK + col, cy * CHUNK + row)));
      return rock.map((line, row) => line.map((_, col) => {
        const mask = cornerMask(at[row][col], at[row][col + 1], at[row + 1][col], at[row + 1][col + 1]);
        return mask === 0 ? -1 : tileIndex(mask, col, row);
      }));
    };
    const solid = (col: number, row: number) => cells[row]?.[col] ?? this.cave.rockAt(cx * CHUNK + col, cy * CHUNK + row);
    const alone = (col: number, row: number) => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => (!dx && !dy) || !solid(col + dx, row + dy)));
    // A tile with one rocky corner may belong to a boulder, which has rows of its own at the end of the sheet.
    const caps = rock.map((line, row) => line.map((index, col) => {
      const corner = CORNERS.findIndex(({ mask }) => index >= 0 && index === tileIndex(mask, col, row));
      if (corner < 0) return index;
      const { dx, dy, mask } = CORNERS[corner];
      return alone(col + dx, row + dy) ? tileIndex(16 + Math.log2(mask), col, row) : index;
    }));
    BIOMES.forEach((_, region) => {
      const share = (col: number, row: number) => Phaser.Math.SmoothStep(regions[row][col][region], FADE[0], FADE[1]);
      if (!regions.some((line) => line.some((weights) => weights[region] > FADE[0]))) return;
      lay(`cover-${COVERS[region]}`, patch((x, y) => covered(this.cave, region, x, y)), DEPTH.cover, 0, share);
      lay(`cap-${CAPS[region]}`, caps, DEPTH.cap, -WALL_HEIGHT, share);
    });
    const town = this.cave.town(cx, cy);
    if (town) lay('cover-cobble', patch((x, y) => Math.hypot(x + 0.5 - town.x, y + 0.5 - town.y) < COBBLES), DEPTH.cover + 0.1, 0, () => 1);
    return maps;
  }

  private shop(cx: number, cy: number): Shop | null {
    const at = this.cave.shop(cx, cy);
    return at && new Shop(this.scene, at.x * TILE, at.y * TILE, shopStock(this.cave, cx, cy), this.ownedGuns);
  }

  private campfire(cx: number, cy: number): Campfire | null {
    const key = chunkKey(cx, cy);
    const at = this.cave.campfire(cx, cy) ?? (this.fallenBosses.has(key) ? this.cave.lair(cx, cy) : null);
    return at && new Campfire(this.scene, key, at.x * TILE, at.y * TILE, this.litCampfires.has(key), this.cave.biome(at.x, at.y)[SNOW]);
  }
}
