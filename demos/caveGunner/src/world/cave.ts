import type { Weights } from './biome';
import { townName } from './places';
import { hash, hashString, mulberry32, valueNoise, type Rng } from './rng';

export const CHUNK = 32;

const EXTRA_LINK_CHANCE = 0.3;
const CHAMBER_CHANCE = 0.35;
const BOULDER_CHANCE = 0.1;
const MIN_RADIUS = 1.2;
const RADIUS_RANGE = 1.3;
const BOULDER_CLEARANCE = 1.8;
const LAIR_CHANCE = 0.12;
const LAIR_MIN_CHUNKS = 2;
const LAIR_RADIUS = 8;
const SHOP_CHANCE = 0.09;
const SHOP_RADIUS = 6;
const TOWN_CHANCE = 0.05;
const TOWN_RADIUS = 10;
/** Houses stay this close to the middle, where the edge of the clearing cannot reach them. */
const TOWN_CORE = 7.4;
const MOST_HOUSES = 6;
const TOWN_PLANS = 14;
const LANDMARK_CHANCE = 0.16;
const LANDMARK_RADIUS = 6.5;
/** Cells that a house or a landmark stands on: half its width, and its depth to the north. */
const FOOT = { half: 1, deep: 2 };
const STREET = 2.3;
const BIOME_SIZE = 90;
const RING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const BEND = 0.25;
const BEND_LEVELS = 3;

const enum Salt { Parent, LinkX, LinkY, PortalX, PortalY, Node, Tunnel, Radius, Boulder, Props, Biome, Lair, Monsters, Shop, FirstShop, Secrets, Town, FirstTown, Landmark, Cover, Puddles, Vaults, Quests, Gifts }

export interface Point { x: number; y: number }
/** Stands on the south edge of its cells, with the door in the middle. */
export interface House extends Point { variant: number; flip: boolean }
export interface Town extends Point { name: string; houses: House[]; landmark: Point }
interface Segment { a: Point; b: Point }
interface Skeleton { node: Point; chamber: number; clear: number; segments: Segment[] }

export class Cave {
  private readonly seed: number;
  private readonly towns = new Map<string, Town | null>();

  constructor(seed: string) {
    this.seed = hashString(seed);
  }

  /** Junction where all tunnels of a chunk meet, in cells. */
  node(cx: number, cy: number): Point {
    if (cx === 0 && cy === 0) return { x: CHUNK / 2, y: CHUNK / 2 };
    const rng = this.rng(Salt.Node, cx, cy);
    return {
      x: (cx + 0.3 + rng() * 0.4) * CHUNK,
      y: (cy + 0.3 + rng() * 0.4) * CHUNK,
    };
  }

  /** Campfires stand in the middle of chambers. A lair has none until its boss falls. */
  campfire(cx: number, cy: number): Point | null {
    const { node, chamber } = this.skeleton(cx, cy);
    return chamber && !this.lair(cx, cy) && !this.shop(cx, cy) && !this.landmark(cx, cy) ? node : null;
  }

  /** One shop always stands next to the start chunk. */
  isFirstShop(cx: number, cy: number): boolean {
    const [x, y] = RING[Math.floor(this.rng(Salt.FirstShop, 0, 0)() * RING.length)];
    return cx === x && cy === y;
  }

  shop(cx: number, cy: number): Point | null {
    if (this.isFirstShop(cx, cy)) return this.node(cx, cy);
    const farEnough = Math.max(Math.abs(cx), Math.abs(cy)) >= LAIR_MIN_CHUNKS;
    return farEnough && !this.lair(cx, cy) && this.rng(Salt.Shop, cx, cy)() < SHOP_CHANCE ? this.node(cx, cy) : null;
  }

  shopRng(cx: number, cy: number): Rng {
    return mulberry32(hash(this.seed, Salt.Shop, cx, cy, 1));
  }

  /** Centre of a boss arena. */
  lair(cx: number, cy: number): Point | null {
    const farEnough = Math.max(Math.abs(cx), Math.abs(cy)) >= LAIR_MIN_CHUNKS;
    return farEnough && this.rng(Salt.Lair, cx, cy)() < LAIR_CHANCE ? this.node(cx, cy) : null;
  }

  /** One town always stands two chunks from the start. */
  private isFirstTown(cx: number, cy: number): boolean {
    if (Math.max(Math.abs(cx), Math.abs(cy)) !== 2) return false;
    const spots: Point[] = [];
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.max(Math.abs(x), Math.abs(y)) === 2 && !this.lair(x, y) && !this.shop(x, y)) spots.push({ x, y });
    const first = spots[Math.floor(this.rng(Salt.FirstTown, 0, 0)() * spots.length)];
    return first?.x === cx && first.y === cy;
  }

  private hasTown(cx: number, cy: number): boolean {
    if (Math.max(Math.abs(cx), Math.abs(cy)) < LAIR_MIN_CHUNKS || this.lair(cx, cy) || this.shop(cx, cy)) return false;
    return this.rng(Salt.Town, cx, cy)() < TOWN_CHANCE || this.isFirstTown(cx, cy);
  }

  /** Houses around a campfire. They never stand on a tunnel, so every way in stays open. */
  town(cx: number, cy: number): Town | null {
    const key = `${cx},${cy}`;
    let town = this.towns.get(key);
    if (town === undefined) this.towns.set(key, (town = this.hasTown(cx, cy) ? this.build(cx, cy) : null));
    return town;
  }

  private build(cx: number, cy: number): Town {
    const node = this.node(cx, cy);
    const { segments } = this.skeleton(cx, cy);
    const rng = mulberry32(hash(this.seed, Salt.Town, cx, cy, 1));
    const name = townName(rng);
    const spots: Point[] = [];
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const at = { x: Math.floor(node.x) + dx + 0.5, y: Math.floor(node.y) + dy };
        const foot = footprint(at).map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }));
        const fits = foot.every((p) => Math.hypot(p.x - node.x, p.y - node.y) < TOWN_CORE && Math.hypot(p.x - node.x, p.y - node.y) > 2.6 && segments.every((s) => distance(p, s) > STREET - 0.5));
        if (fits) spots.push(at);
      }
    }
    // The first houses can stand in the way of all others, so the fullest of several plans wins.
    let taken: Point[] = [];
    for (let plan = 0; plan < TOWN_PLANS && taken.length <= MOST_HOUSES; plan++) {
      const left = [...spots];
      const next: Point[] = [];
      while (left.length && next.length <= MOST_HOUSES) {
        const [at] = left.splice(Math.floor(rng() * left.length), 1);
        if (next.every((t) => Math.abs(t.x - at.x) >= 5 || Math.abs(t.y - at.y) >= 4)) next.push(at);
      }
      if (next.length > taken.length) taken = next;
    }
    // The landmark needs the most sky, so it takes the spot furthest to the north.
    taken.sort((a, b) => a.y - b.y);
    const [landmark = node, ...rest] = taken;
    return { ...node, name, landmark, houses: rest.map((at) => ({ ...at, variant: Math.floor(rng() * 3), flip: rng() < 0.5 })) };
  }

  /** A landmark that stands alone in the wild. */
  landmark(cx: number, cy: number): Point | null {
    if ((cx === 0 && cy === 0) || this.lair(cx, cy) || this.shop(cx, cy) || this.hasTown(cx, cy)) return null;
    if (this.rng(Salt.Landmark, cx, cy)() >= LANDMARK_CHANCE) return null;
    const node = this.node(cx, cy);
    return { x: Math.floor(node.x) + 0.5, y: Math.floor(node.y) + 1 };
  }

  /** Cells ("x,y") of a chunk that are blocked by something that was built. */
  solids(cx: number, cy: number): Set<string> {
    const town = this.town(cx, cy);
    const landmark = this.landmark(cx, cy);
    const built = town ? [town.landmark, ...town.houses] : landmark ? [landmark] : [];
    return new Set(built.flatMap(footprint).map(({ x, y }) => `${x},${y}`));
  }

  coverSeed(region: number): number {
    return hash(this.seed, Salt.Cover, region);
  }

  puddleRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Puddles, cx, cy);
  }

  monsterRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Monsters, cx, cy);
  }

  vaultRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Vaults, cx, cy);
  }

  questRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Quests, cx, cy);
  }

  /** Decides which charm lies in a chunk. */
  giftRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Gifts, cx, cy);
  }

  secretRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Secrets, cx, cy);
  }

  /**
   * Rock flags for a chunk, indexed [row][col]. Has one extra row and column,
   * because each autotile needs the cells to its right and below.
   */
  cells(cx: number, cy: number): boolean[][] {
    const skeletons = this.around(cx, cy);
    // A tunnel this far from the chunk can neither open a cell nor hold off a boulder.
    const [left, top, far] = [cx * CHUNK, cy * CHUNK, MIN_RADIUS + RADIUS_RANGE];
    const near = skeletons.flatMap((s) => s.segments).filter(({ a, b }) =>
      Math.max(a.x, b.x) > left - far && Math.min(a.x, b.x) < left + CHUNK + 1 + far && Math.max(a.y, b.y) > top - far && Math.min(a.y, b.y) < top + CHUNK + 1 + far);
    return Array.from({ length: CHUNK + 1 }, (_, row) =>
      Array.from({ length: CHUNK + 1 }, (_, col) =>
        this.isRock(cx * CHUNK + col, cy * CHUNK + row, skeletons, near),
      ),
    );
  }

  /** One cell of any chunk. Slow, so use it only for the few cells just outside a loaded chunk. */
  rockAt(x: number, y: number): boolean {
    const skeletons = this.around(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    return this.isRock(x, y, skeletons, skeletons.flatMap((s) => s.segments));
  }

  private around(cx: number, cy: number): Skeleton[] {
    return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => this.skeleton(cx + dx, cy + dy)));
  }

  propRng(cx: number, cy: number): Rng {
    return this.rng(Salt.Props, cx, cy);
  }

  /** Share of each biome at a cell, blended so regions fade into each other. Sums to 1. */
  biome(x: number, y: number): Weights {
    const weight = (n: number) => valueNoise(hash(this.seed, Salt.Biome, n), x / BIOME_SIZE, y / BIOME_SIZE) ** 8;
    const weights: Weights = [weight(0), weight(1), weight(2), weight(3), weight(4), weight(5)];
    const total = weights.reduce((sum, w) => sum + w, 0) || 1;
    return weights.map((w) => w / total) as Weights;
  }

  private isRock(x: number, y: number, skeletons: Skeleton[], tunnels: Segment[]): boolean {
    const p = { x: x + 0.5, y: y + 0.5 };
    let tunnel = Infinity;
    let chamber = Infinity;
    let tidy = false;
    for (const segment of tunnels) tunnel = Math.min(tunnel, distance(p, segment));
    for (const s of skeletons) {
      if (s.clear && Math.hypot(p.x - s.node.x, p.y - s.node.y) < s.clear) tidy = true;
      if (s.chamber) chamber = Math.min(chamber, Math.hypot(p.x - s.node.x, p.y - s.node.y) - s.chamber);
    }

    const noise = valueNoise(hash(this.seed, Salt.Radius), x / 3.5, y / 3.5);
    if (tunnel < MIN_RADIUS + noise * RADIUS_RANGE) return false;
    if (chamber > (noise - 0.5) * 4) return true;
    return !tidy && tunnel > BOULDER_CLEARANCE && this.rng(Salt.Boulder, x, y)() < BOULDER_CHANCE;
  }

  private skeleton(cx: number, cy: number): Skeleton {
    const node = this.node(cx, cy);
    const rng = this.rng(Salt.Tunnel, cx, cy);
    const segments: Segment[] = [];
    if (this.linkedRight(cx, cy)) bend(node, this.portalRight(cx, cy), BEND_LEVELS, rng, segments);
    if (this.linkedRight(cx - 1, cy)) bend(node, this.portalRight(cx - 1, cy), BEND_LEVELS, rng, segments);
    if (this.linkedDown(cx, cy)) bend(node, this.portalDown(cx, cy), BEND_LEVELS, rng, segments);
    if (this.linkedDown(cx, cy - 1)) bend(node, this.portalDown(cx, cy - 1), BEND_LEVELS, rng, segments);

    const isStart = cx === 0 && cy === 0;
    const common = isStart || rng() < CHAMBER_CHANCE ? 3.5 + rng() * 2.5 : 0;
    const built = this.shop(cx, cy) ? SHOP_RADIUS : this.hasTown(cx, cy) ? TOWN_RADIUS : this.landmark(cx, cy) ? LANDMARK_RADIUS : 0;
    const chamber = this.lair(cx, cy) ? LAIR_RADIUS : built || common;
    return { node, chamber, clear: built, segments };
  }

  /**
   * Every chunk links to one neighbour that is closer to the start chunk.
   * This keeps the whole infinite cave connected without a global pass.
   */
  private parent(cx: number, cy: number): Point {
    const alongX = cy === 0 || (cx !== 0 && this.rng(Salt.Parent, cx, cy)() < 0.5);
    return alongX ? { x: cx - Math.sign(cx), y: cy } : { x: cx, y: cy - Math.sign(cy) };
  }

  private linkedRight(cx: number, cy: number): boolean {
    return (
      this.parent(cx, cy).x === cx + 1 ||
      this.parent(cx + 1, cy).x === cx ||
      this.rng(Salt.LinkX, cx, cy)() < EXTRA_LINK_CHANCE
    );
  }

  private linkedDown(cx: number, cy: number): boolean {
    return (
      this.parent(cx, cy).y === cy + 1 ||
      this.parent(cx, cy + 1).y === cy ||
      this.rng(Salt.LinkY, cx, cy)() < EXTRA_LINK_CHANCE
    );
  }

  private portalRight(cx: number, cy: number): Point {
    return { x: (cx + 1) * CHUNK, y: (cy + 0.2 + this.rng(Salt.PortalX, cx, cy)() * 0.6) * CHUNK };
  }

  private portalDown(cx: number, cy: number): Point {
    return { x: (cx + 0.2 + this.rng(Salt.PortalY, cx, cy)() * 0.6) * CHUNK, y: (cy + 1) * CHUNK };
  }

  private rng(salt: Salt, x: number, y: number): Rng {
    return mulberry32(hash(this.seed, salt, x, y));
  }
}

/** Cells under a building whose foot is at `at`. */
export function footprint(at: Point): Point[] {
  const cells: Point[] = [];
  for (let row = 1; row <= FOOT.deep; row++) for (let col = -FOOT.half; col <= FOOT.half; col++) cells.push({ x: Math.floor(at.x) + col, y: at.y - row });
  return cells;
}

function bend(a: Point, b: Point, level: number, rng: Rng, out: Segment[]): void {
  if (level === 0) {
    out.push({ a, b });
    return;
  }
  const offset = (rng() * 2 - 1) * BEND;
  const mid = {
    x: (a.x + b.x) / 2 - (b.y - a.y) * offset,
    y: (a.y + b.y) / 2 + (b.x - a.x) * offset,
  };
  bend(a, mid, level - 1, rng, out);
  bend(mid, b, level - 1, rng, out);
}

function distance(p: Point, { a, b }: Segment): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const clamped = Math.max(0, Math.min(1, t));
  // Math.hypot is several times slower, and this runs for every cell and tunnel.
  return Math.sqrt((p.x - a.x - dx * clamped) ** 2 + (p.y - a.y - dy * clamped) ** 2);
}
