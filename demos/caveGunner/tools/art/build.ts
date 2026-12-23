import { mkdir, writeFile } from 'node:fs/promises';
import type { Canvas } from '@napi-rs/canvas';
import { SHEETS, type SheetName } from '../../src/art.ts';
import { paintSheet, type Paint } from './draw.ts';
import { paintDust, paintHero, paintMoth, paintScarf, paintWisp } from './hero.ts';
import { paintAbbot, paintChoir, paintHuntsman, paintMatron, paintOverseer, paintWeigher } from './bosses.ts';
import { paintHeroEyes } from './expressions.ts';
import { paintBullet, paintCast, paintGun } from './shop.ts';
import { paintAltar, paintKeeper } from './widow.ts';
import { paintBurst, paintGust, paintHit, paintImpact, paintOrb, paintPip, paintSlash, paintSpark } from './effects.ts';
import { paintCandle, paintGrim, paintHag, paintHeike, paintJiangshi, paintPenanggal, paintPreta, paintRootling, paintTenaga, paintVetala } from './monsters.ts';
import { paintCampfire, paintCanopy, paintCrystal, paintFern, paintFlower, paintGrass, paintLitter, paintMushroom, paintPillar, paintStone, paintVine } from './props.ts';
import { paintChest, paintCoffer, paintCrown, paintDart, paintFetch, paintGaze, paintMouth, paintTrap, paintWatcher } from './secrets.ts';
import { paintCaps, paintCovers } from './covers.ts';
import { paintBlaze, paintDrop, paintFrost, paintGhost, paintPuddle, paintReed } from './places.ts';
import { paintBolt, paintCharm, paintCrack, paintKeepsake, paintMark, paintNeighbour, paintParchment, paintParry, paintStele } from './keepsakes.ts';
import { paintFireCloud, paintScrap } from './wreckage.ts';
import { paintHouse, paintLandmark } from './towns.ts';
import { paintSign } from './neon.ts';
import { paintBreath, paintRelics, paintTree } from './tree.ts';
import { paintDarkness, paintFloor, paintFog, paintGlow, paintRock, paintShaft, paintSigil } from './terrain.ts';

const OUT = new URL('../../public/art/', import.meta.url);

const PAINTERS: Record<SheetName, Paint> = {
  hero: paintHero,
  scarf: paintScarf,
  'hero-eyes': paintHeroEyes,
  keeper: paintKeeper,
  altar: paintAltar,
  guns: paintGun,
  bullet: paintBullet,
  cast: paintCast,
  preta: paintPreta,
  vetala: paintVetala,
  candle: paintCandle,
  rootling: paintRootling,
  abbot: paintAbbot,
  choir: paintChoir,
  weigher: paintWeigher,
  jiangshi: paintJiangshi,
  penanggal: paintPenanggal,
  overseer: paintOverseer,
  sign: paintSign,
  crack: paintCrack,
  stele: paintStele,
  keepsake: paintKeepsake,
  neighbour: paintNeighbour,
  charm: paintCharm,
  mark: paintMark,
  parchment: paintParchment,
  bolt: paintBolt,
  parry: paintParry,
  heike: paintHeike,
  tenaga: paintTenaga,
  hag: paintHag,
  grim: paintGrim,
  huntsman: paintHuntsman,
  matron: paintMatron,
  house: paintHouse,
  landmark: paintLandmark,
  puddle: paintPuddle,
  ghost: paintGhost,
  blaze: paintBlaze,
  frost: paintFrost,
  reed: paintReed,
  coffer: paintCoffer,
  fetch: paintFetch,
  chest: paintChest,
  trap: paintTrap,
  mouth: paintMouth,
  watcher: paintWatcher,
  dart: paintDart,
  gaze: paintGaze,
  crown: paintCrown,
  slash: paintSlash,
  hit: paintHit,
  impact: paintImpact,
  gust: paintGust,
  spark: paintSpark,
  burst: paintBurst,
  orb: paintOrb,
  breath: paintBreath,
  tree: paintTree,
  relics: paintRelics,
  pip: paintPip,
  wisp: paintWisp,
  moth: paintMoth,
  dust: paintDust,
  mushroom: paintMushroom,
  flower: paintFlower,
  grass: paintGrass,
  fern: paintFern,
  crystal: paintCrystal,
  stone: paintStone,
  vine: paintVine,
  pillar: paintPillar,
  canopy: paintCanopy,
  litter: paintLitter,
  campfire: paintCampfire,
  scrap: paintScrap,
  firecloud: paintFireCloud,
};

/** Stroke size per sheet. Large subjects take a larger brush. Pure light is not painted. */
const BRUSH: Partial<Record<SheetName, number | null>> = {
  overseer: 1.3, sign: 0.6, crack: 0.6, stele: 0.8, keepsake: 0.4, neighbour: 0.7, charm: 0.4, mark: 0.35, parchment: null, bolt: null, parry: null,
  hero: 0.75, fetch: 0.75, dart: 0.4, crown: 0.5, mouth: 0.7, gaze: null, scarf: 0.6, abbot: 1.35, choir: 1.2, weigher: 1.35, huntsman: 1.3, matron: 1.3, house: 1.2, landmark: 1.4, puddle: null, ghost: 0.6, blaze: null, frost: 0.6, keeper: 1.2, guns: 0.6, breath: null, tree: 1.1, relics: 0.5, pip: null, moth: 0.4, grass: 0.8, vine: 0.6, litter: 0.6, scrap: 0.4, firecloud: 1.6,
  'hero-eyes': null, wisp: null, dust: null, slash: 0.55, hit: 0.5, impact: 0.8, gust: null, spark: null, burst: null, orb: null, bullet: null, cast: 0.4, canopy: null,
};

const GROUPS: Record<string, () => Record<string, Canvas>> = {
  ...Object.fromEntries(
    (Object.keys(PAINTERS) as SheetName[]).map((name) => [name, () => ({ [name]: paintSheet(SHEETS[name], PAINTERS[name], BRUSH[name] === undefined ? 1 : BRUSH[name]) })]),
  ),
  rock: paintRock,
  caps: paintCaps,
  covers: paintCovers,
  floor: () => ({ floor: paintFloor() }),
  fog: () => ({ fog: paintFog() }),
  light: () => ({ glow: paintGlow(512, 2.2), mote: paintGlow(32, 1.6), shaft: paintShaft(), drop: paintDrop(), darkness: paintDarkness(), sigil: paintSigil() }),
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in GROUPS));
if (unknown.length) throw new Error(`Unknown art: ${unknown.join(', ')}. Use: ${Object.keys(GROUPS).join(', ')}`);

await mkdir(OUT, { recursive: true });
for (const name of wanted.length ? wanted : Object.keys(GROUPS)) {
  for (const [file, canvas] of Object.entries(GROUPS[name]())) {
    const data = await canvas.encode('webp', 92);
    await writeFile(new URL(`${file}.webp`, OUT), data);
    console.log(`${file}.webp  ${canvas.width}x${canvas.height}  ${Math.round(data.length / 1024)} KB`);
  }
}
