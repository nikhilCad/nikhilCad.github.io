import Phaser from 'phaser';
import { ANIMS, IMAGES, SHEETS } from '../art';
import { Soundscape } from '../audio/Soundscape';
import type { BossKind } from '../audio/score';
import type { SfxName } from '../audio/sfx';
import { Atmosphere } from '../Atmosphere';
import type { Campfire } from '../Campfire';
import { CharmRack } from '../CharmRack';
import { Chart } from '../Chart';
import { ARMS, gunById, relicOf, temper, wield } from '../combat/armoury';
import { Battle, type BattleEvent, type Enemy, type Vec } from '../combat/Battle';
import { BESTIARY, BIOME_BEASTS } from '../combat/bestiary';
import { charmById, CHARMS, nextCharm, toggled } from '../combat/charms';
import { heft } from '../combat/combo';
import { Elements, type ElementEvent } from '../combat/Elements';
import { LEVEL_CAP, embersLeft, isOpen, levelCost, levelsTaken, statsOf, type Skill, type Stats } from '../combat/skills';
import { depthAt, dreadAt, powerAt } from '../combat/threat';
import { EYE_HEIGHT, Traps, type TrapEvent } from '../combat/Traps';
import { CAMPFIRE_SEAT, PLAYER_RADIUS, TILE } from '../config';
import { DEPTH } from '../depth';
import { playOnce } from '../effects';
import { Errands } from '../Errands';
import { drawBolt, Flames } from '../Flames';
import { HINTS, HINT_LIMIT_MS, hintFor, type HintId } from '../hints';
import { FireClouds } from '../FireClouds';
import { Hud } from '../Hud';
import { Loot } from '../Loot';
import type { Menu } from '../menu';
import { Monsters } from '../Monsters';
import { ACCENT } from '../palette';
import { Spring } from '../motion';
import { HEAVY } from '../Decor';
import { Player, normal } from '../Player';
import { CHEST_REACH, Secrets } from '../Secrets';
import { ShutRooms, WALL_STRENGTH, roomKey } from '../ShutRooms';
import { Sidearm } from '../Sidearm';
import { Rubble } from '../Rubble';
import { SkillTree } from '../SkillTree';
import { Voices } from '../Voices';
import { SHOP } from '../world/shops';
import { loadSave, newSave, writeSave, type Save } from '../save';
import { Cave, CHUNK } from '../world/cave';
import { reveal } from '../world/chart';
import { covered, fuel, inPuddle, thicket } from '../world/ground';
import { LANDMARKS, rumour, wayTo } from '../world/places';
import { questAt } from '../world/quests';
import { WARDENS, carving } from '../world/vaults';
import { Water } from '../Water';
import { Weather } from '../Weather';
import { blend, dominant, share } from '../world/biome';
import { relicRanks } from '../world/relics';
import { ChunkManager, chunkKey } from '../world/ChunkManager';

const CAMPFIRE_REACH = 130;
const FIRE_EARSHOT = 620;
const TRAMPLE = { boss: 80, common: 44 };
const BULLET_CUT = 34;
const DEATH_PAUSE_MS = 2900;
const PUNCH = { hit: 0.25, kill: 0.45, bossKill: 0.9 };
const MAX_PUNCH = 0.035;
const SHOP_REACH = 700;
/** Damage of the thorns, as a share of the slam that calls them. */
const THORN_SHARE = 0.8;
/** Levels behind the dark at which the HUD warns. */
const OUTMATCHED = 10;
/** Towns are safe up to this distance, in pixels. */
const TOWN_REACH = 10 * TILE;
const LANDMARK_REACH = 6.5 * TILE;
const BLAZE = { radius: 44, damage: 16 };
const WADE_MS = 230;
/** Force of a light swing and of a bullet against a cracked wall. */
const CHIP = { swing: 2, bullet: 1, reach: 100 };
const WARDEN_HP = 1.8;
const REWARD_BREATH = 60;
const PARRY_GUARD_MS = 320;
/** Quiet time before grass closes over the wanderer. */
const HIDE_AFTER_MS = 700;
const TRAIL_GAP = 110;
/** Chance that a spent bullet sets grass on fire. */
const HOT_LEAD = 0.33;
const GLANCE_MS = 260;
const HINT_REACH = 520;
const IMPACT = { speed: 0.04, hit: 60, slam: 110, parry: 130, kill: 120, bossKill: 700 };

export class CaveScene extends Phaser.Scene {
  private cave!: Cave;
  private battle!: Battle;
  private monsters!: Monsters;
  private loot!: Loot;
  private soundscape!: Soundscape;
  private player!: Player;
  private sidearm!: Sidearm;
  private guns!: Set<string>;
  private fireKeys!: Phaser.Input.Keyboard.Key[];
  private chunks!: ChunkManager;
  private atmosphere!: Atmosphere;
  private hud!: Hud;
  private start!: Phaser.Math.Vector2;
  private progress!: Save;
  private lit!: Set<string>;
  private bosses!: Set<string>;
  private water!: Water;
  private weather!: Weather;
  private wadeAt = 0;
  private rubble!: Rubble;
  private fireClouds!: FireClouds;
  private swings = 0;
  private readonly found = new Set<string>();
  /** The campfire in reach, lit or cold. */
  private fire: Campfire | null = null;
  private area = '';
  private travelling = false;
  private gameTime = 0;
  private slowUntil = 0;
  private combo = 0;
  private skills!: Set<string>;
  private stats!: Stats;
  private pages!: { tree: SkillTree; charms: CharmRack; chart: Chart };
  private charms!: Set<string>;
  private heard!: Set<string>;
  private broken!: Set<string>;
  private rooms!: ShutRooms;
  private errands!: Errands;
  private elements!: Elements;
  private flames!: Flames;
  /** Monsters that were shut in, by id, with the chunk key of their room. */
  private readonly wardens = new Map<number, string>();
  private glanceAt = 0;
  private learned!: Set<string>;
  private hint: HintId | null = null;
  private readonly hintShown: Record<HintId, number> = { parry: 0, charms: 0, map: 0 };
  private voices!: Voices;
  private traps!: Traps;
  private secrets!: Secrets;
  private opened!: Set<string>;
  /** True once `unburnt` has saved the player since the last rest. */
  private spared = false;
  private grazed = new Set<number>();
  /** Quick push of the camera toward the action. */
  private readonly punch = new Spring(260, 20);

  constructor(private readonly seed: string) {
    super('cave');
  }

  preload(): void {
    this.load.setPath('art/');
    for (const name of IMAGES) this.load.image(name, `${name}.webp`);
    for (const [name, { w, h }] of Object.entries(SHEETS)) {
      this.load.spritesheet(name, `${name}.webp`, { frameWidth: w, frameHeight: h });
    }
  }

  create(): void {
    for (const { key, sheet, from, count, fps, loop } of ANIMS) {
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(sheet, { start: from, end: from + count - 1 }),
        frameRate: fps,
        repeat: loop ? -1 : 0,
      });
    }

    this.cave = new Cave(this.seed);
    this.progress = this.restoreProgress();
    this.lit = new Set(this.progress.lit);
    this.bosses = new Set(this.progress.bosses);
    this.guns = new Set([...this.progress.guns, ...relicRanks(this.cave, this.bosses).keys()]);
    this.skills = new Set(this.progress.skills);
    this.opened = new Set(this.progress.opened);
    this.charms = new Set(this.progress.charms);
    this.heard = new Set(this.progress.heard);
    this.broken = new Set(this.progress.broken);
    this.learned = new Set(this.progress.learned);
    this.stats = this.reckon();

    const origin = this.cave.node(0, 0);
    this.start = new Phaser.Math.Vector2(origin.x * TILE, origin.y * TILE);
    const spawn = this.spawnPoint();

    this.soundscape = new Soundscape(this.sound);
    this.voices = new Voices(this.soundscape);
    this.atmosphere = new Atmosphere(this);
    this.water = new Water(this);
    this.weather = new Weather(this, () => this.soundscape.play('thunder'));
    this.battle = new Battle((x, y) => this.chunks.isRock(x, y), Math.random, (at) => this.chunks.shopNear(at.x, at.y, SHOP.haven) !== null || this.chunks.townNear(at.x, at.y, TOWN_REACH) !== null, (at) => this.onIce(at.x, at.y));
    this.elements = new Elements((x, y) => (this.chunks.isRock(x, y) || this.chunks.isCut((x + 0.5) * TILE, (y + 0.5) * TILE) ? 0 : fuel(this.cave, dominant(this.cave.biome(x, y)), x, y)), Math.random);
    this.flames = new Flames(this, this.elements);
    this.rubble = new Rubble(this, (sound, at) => this.soundscape.play(sound, at));
    this.fireClouds = new FireClouds(this);
    this.rooms = new ShutRooms(this, this.cave, this.broken, this.opened);
    this.errands = new Errands(this, this.cave, this.battle, { states: this.progress.quests, lit: this.lit, bosses: this.bosses });
    this.monsters = new Monsters(this, this.cave, this.battle, this.bosses, this.opened);
    this.traps = new Traps((x, y) => this.chunks.isRock(x, y));
    this.secrets = new Secrets(this, this.cave, this.traps, this.opened);
    this.chunks = new ChunkManager(this, this.cave, this.lit, this.bosses, this.guns, this.broken, {
      loaded: (cx, cy, cells) => {
        this.monsters.enterChunk(cx, cy, cells);
        this.secrets.enterChunk(cx, cy, cells);
        this.rooms.enterChunk(cx, cy, cells);
        this.people(chunkKey(cx, cy));
      },
      unloaded: (key) => {
        this.monsters.leaveChunk(key);
        this.secrets.leaveChunk(key);
        this.rooms.leaveChunk(key);
        this.errands.leaveChunk(key);
      },
    });
    this.chunks.loadAll(spawn.x, spawn.y);
    this.player = new Player(this, spawn.x, spawn.y, this.chunks.isRock, (aim, combo) => this.swing(aim, combo), (sound) => {
      if (sound === 'step') return this.tread();
      this.soundscape.play(sound);
      if (sound === 'swing' || sound === 'heave') this.sidearm.brandish(this.gameTime, this.player.facingAim, sound === 'heave');
    }, this.stats, (x, y) => this.onIce(x, y));
    this.player.teleport(spawn.x, spawn.y);
    this.player.sit();
    this.sidearm = new Sidearm(this, (gun, muzzle, aim) => {
      this.battle.shoot(muzzle, aim, gun);
      this.soundscape.play(gun.id as SfxName);
    }, () => this.soundscape.play('reload'));
    this.arm(this.progress.gun);
    this.loot = new Loot(this, (amount, fromRemnant) => this.earn(amount, fromRemnant));
    this.loot.setRemnant(this.progress.remnant);
    this.hud = new Hud(this);
    this.hud.setBreath(this.progress.breath);
    this.hud.setCharms(this.wornFrames());
    const closed = () => this.player.settle();
    const browse = () => this.soundscape.play('browse');
    const tree = new SkillTree(this, this.skills, {
      breath: () => this.progress.breath,
      embers: () => this.embers,
      levels: () => this.progress.levels,
      worn: () => this.progress.worn,
      raise: (branch) => this.raise(branch),
      kindle: (skill) => this.kindle(skill),
      browse, closed,
    });
    const charms = new CharmRack(this, { owned: this.charms, worn: () => this.progress.worn, toggle: ({ id }) => this.wear(id), browse, closed });
    const { cave, lit, bosses, broken, heard } = this;
    const chart = new Chart(this, {
      cave, lit, bosses, broken, heard, seen: this.progress.seen, browse, closed,
      player: () => ({ x: this.player.x / TILE, y: this.player.y / TILE }),
      errands: () => this.errands.open.map((quest) => ({ at: this.errands.aimOf(quest), goal: this.errands.isReady(quest) ? 'A door that waits for you' : quest.goal })),
      remnant: () => { const left = this.progress.remnant; return left && { x: left.x / TILE, y: left.y / TILE }; },
      seesCracks: () => this.stats.sees,
      restingAt: () => (this.canKindle() ? this.fire!.key : null),
      travel: (key) => this.travel(key),
    });
    this.pages = { tree, charms, chart };

    this.cameras.main.startFollow(this.player, true, 0.09, 0.09, 0, 40).fadeIn(900, 2, 6, 10);
    this.fireKeys = [this.input.keyboard!.addKey('L')];
    this.input.keyboard!.on('keydown-E', (event: KeyboardEvent) => this.use(event.repeat));
    this.input.keyboard!.on('keydown-F', () => { if (!this.page && !this.travelling) this.player.drink(); });
    this.input.keyboard!.on('keydown-M', () => this.hud.showToast(this.soundscape.toggleMute() ? 'Silence' : 'The cave breathes again'));
    this.input.keyboard!.on('keydown-Q', () => { if (!this.page) this.cycleGun(1); });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (!this.page) this.cycleGun(Math.sign(dy)); });
    this.input.keyboard!.on('keydown-R', () => { if (this.player.hp > 0 && !this.page) this.returnToCampfire(); });
    this.input.keyboard!.addCapture('TAB');
    this.input.keyboard!.on('keydown-TAB', (event: KeyboardEvent) => { if (!event.repeat) this.turnPage(); });
  }

  update(time: number, frameDelta: number): void {
    for (const page of Object.values(this.pages)) page.update(time);
    if (this.page) {
      this.cameras.main.setZoom(1);
      this.chunks.update(time, this.cameras.main.worldView, this.player);
      this.hud.setHealth(this.player.hp, this.stats.life, this.player.sips, this.stats.sips);
      this.hud.setPrompt(null);
      this.listen();
      return;
    }
    const frozen = time < this.slowUntil;
    const pace = frozen ? IMPACT.speed : 1;
    const delta = Math.min(frameDelta, 40) * pace;
    this.gameTime += delta;
    this.anims.globalTimeScale = pace;
    this.cameras.main.setZoom(1 + Phaser.Math.Clamp(this.punch.step(Math.min(frameDelta, 40) / 1000), 0, MAX_PUNCH));

    if (!this.travelling) {
      this.player.tick(this.gameTime, delta);
      if (this.player.hp > 0) {
        this.keepOffKeeper();
        this.pullTrigger();
        this.burnPath();
        this.touchBlaze(time);
        for (const event of this.traps.update(delta / 1000, this.player, this.player.vulnerable, this.stats.quiet, this.battle)) this.spring(event, time);
        for (const bullet of this.battle.bullets) this.blind(bullet, 6);
        this.feelGround(delta / 1000, time);
        for (const event of this.battle.update(delta / 1000, this.player, this.player.vulnerable, this.player.hidden ? this.stats.cover : 1)) this.react(event, time);
        this.trample();
        this.loot.update(this.gameTime, delta, this.player, this.stats.pull);
        this.touchCampfire();
      }
    }
    this.monsters.update(this.gameTime, frozen);
    this.secrets.update(this.gameTime);
    this.flames.update(this.gameTime);
    this.rubble.update(delta / 1000);
    this.hud.setHidden(this.player.hidden);
    this.glance();
    this.teach(delta);
    this.sidearm.update(this.gameTime, this.player, this.player.facingAim, this.player.hp > 0 && !this.player.sitting);
    this.player.express(this.closestThreat(), this.canKindle());

    const view = this.cameras.main.worldView;
    this.chunks.update(time, view, this.player);
    const area = this.atmosphere.update(time, this.cameras.main, this.cave.biome(this.player.x / TILE, this.player.y / TILE));
    this.nameArea(area);
    const weights = this.cave.biome(this.player.x / TILE, this.player.y / TILE);
    this.player.dim(share(weights, 'snow'));
    this.weather.update(time, this.cameras.main, weights);
    this.wade();
    this.water.update(this.gameTime, delta / 1000, this.cameras.main, this.chunks.puddles, this.weather.wetness, blend(weights, 'fog'), blend(weights, 'dark'), this.player);

    const dread = dreadAt(depthAt(this.player.x / TILE, this.player.y / TILE));
    this.hud.setStatus(`${this.seed}  ·  ${Math.floor(this.start.distance(this.player) / TILE)} m  ·  dread ${dread}`, dread > this.level + OUTMATCHED);
    this.hud.setHealth(this.player.hp, this.stats.life, this.player.sips, this.stats.sips);
    this.hud.setPrompt(this.prompt());
    this.voices.update(this.gameTime, this.player.hp > 0 ? this.battle.enemies : [], this.player);
    this.hud.setGun(this.sidearm.gun, this.sidearm.rounds, this.sidearm.reloadProgress(this.gameTime));
    this.listen();
    const boss = this.battle.activeBoss;
    const foe = boss ?? this.battle.enemies.find((e) => e.title && e.state !== 'idle') ?? null;
    this.hud.setBoss(foe && { name: foe.title ?? BESTIARY[foe.kind].name, health: foe.hp / foe.maxHp, colour: ACCENT[foe.kind] });
  }

  private listen(): void {
    const boss = this.battle.activeBoss;
    const fire = this.chunks.campfireNear(this.player.x, this.player.y, FIRE_EARSHOT);
    this.soundscape.update({
      weights: this.cave.biome(this.player.x / TILE, this.player.y / TILE),
      warmth: fire?.lit ? 1 - Math.hypot(fire.x - this.player.x, fire.y - this.player.y) / FIRE_EARSHOT : 0,
      rain: this.weather.wetness,
      boss: boss && this.player.hp > 0 ? (boss.kind as BossKind) : null,
      rage: Boolean(boss && this.battle.isEnraged(boss)),
      listener: this.player,
    });
  }

  private swing(aim: Vec, combo: number): void {
    this.combo = combo;
    const blow = this.player.stats.combo[combo];
    const fury = this.player.weak ? this.stats.fury : 1;
    // Only a fresh swing turns a blow aside, so that hammering the button does not.
    const parry = combo === 0 ? this.stats.parry : 0;
    if (this.battle.strike(this.player, aim, { ...blow, damage: blow.damage * fury, parry, riposte: this.stats.riposte })) this.player.heal(this.stats.swingHeal);
    this.chip({ x: this.player.x + aim.x * 70, y: this.player.y + aim.y * 70 }, combo === 2 ? WALL_STRENGTH : CHIP.swing);
    this.blind(this.player, blow.reach);
    const middle = { x: this.player.x + aim.x * blow.reach * 0.5, y: this.player.y + aim.y * blow.reach * 0.5 };
    this.wreck(middle, blow.reach * 0.7, combo === 2 ? HEAVY : 1, `swing${this.swings++}`);
    if (combo === 2 && this.sidearm.gun?.melee) this.battle.thorn(this.player, aim, blow.damage * THORN_SHARE);
  }

  /** Scenery breaks for whoever hits it. It holds nothing, and stands again after a rest. */
  private wreck(at: Vec, reach: number, force: number, by: string): void {
    this.rubble.scatter(this.chunks.blow(at, reach, force, by), at);
  }

  /** Shots, lunges and heavy feet go through scenery without slowing down. */
  private trample(): void {
    for (const { id, x, y, damage } of this.battle.bullets) this.wreck({ x, y }, BULLET_CUT, damage > 30 ? HEAVY : 1, `shot${id}`);
    for (const { id, x, y, kind, state } of this.battle.enemies) {
      const { boss } = BESTIARY[kind];
      if (state === 'strike' || (boss && state !== 'idle')) this.wreck({ x, y }, boss ? TRAMPLE.boss : TRAMPLE.common, boss ? HEAVY : 1, `beast${id}`);
    }
  }

  private pullTrigger(): void {
    const pointer = this.input.activePointer;
    const byMouse = pointer.isDown && !this.player.clickSwings;
    if (!byMouse && !this.fireKeys.some((key) => key.isDown)) return;
    const at = pointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const aim = byMouse ? normal(at.x - this.player.x, at.y - (this.player.y - 46)) : this.player.facingAim;
    if (this.sidearm.trigger(this.gameTime, this.player, aim)) {
      this.cameras.main.shake(60, 0.0012 + heft(this.sidearm.gun!.damage) * 0.0007);
    }
    if (this.sidearm.gun && !this.sidearm.gun.melee) this.player.lookToward(aim);
  }

  private arm(id: string | null): void {
    const found = gunById(id);
    const gun = found?.relicOf ? temper(found, relicRanks(this.cave, this.bosses).get(found.id) ?? 1) : found;
    this.sidearm.equip(gun && this.stats.tune(gun));
    const { melee } = gun ?? {};
    this.player.stats = melee ? { ...this.stats, combo: this.stats.combo.map((blow) => wield(melee, blow)) } : this.stats;
    this.progress.gun = id;
    this.player.clickSwings = !gun || Boolean(melee);
  }

  private cycleGun(step: number): void {
    const owned = ARMS.filter((gun) => this.guns.has(gun.id));
    if (owned.length < 2 || !step) return;
    const now = owned.findIndex((gun) => gun.id === this.progress.gun);
    this.arm(owned[(now + step + owned.length) % owned.length].id);
    this.store();
  }

  private canKindle(): boolean {
    return Boolean(this.fire?.lit) && this.player.hp > 0 && !this.travelling;
  }

  private use(held: boolean): void {
    if (this.page) this.page.confirm();
    else if (held || this.travelling || this.player.hp <= 0) return;
    else if (this.fire) this.restAt(this.fire);
    else if (!this.openChest() && !this.search() && !this.knock()) this.buy();
  }

  private door(): { cx: number; cy: number; house: number; answer(): void } | null {
    const chunk = this.chunks.townNear(this.player.x, this.player.y, TOWN_REACH);
    const house = chunk?.place.doorNear(this.player) ?? -1;
    return chunk && house >= 0 ? { cx: chunk.cx, cy: chunk.cy, house, answer: () => chunk.place.answer(house) } : null;
  }

  private get page(): Menu | null {
    return Object.values(this.pages).find((page) => page.open) ?? null;
  }

  /** The map opens anywhere. A burning fire opens the ash tree first, then the charms and the map. */
  private turnPage(): void {
    const pages = Object.values(this.pages) as Menu[];
    const now = this.page;
    if (!now && (this.player.hp <= 0 || this.travelling)) return;
    this.soundscape.play('page');
    if (!now) {
      if (this.canKindle()) return this.pages.tree.show();
      this.learn('map');
      return this.pages.chart.show();
    }
    now.close();
    if (this.canKindle()) pages[(pages.indexOf(now) + 1) % pages.length].show();
  }

  private prompt(): string | null {
    if (this.travelling || this.player.hp <= 0) return null;
    if (this.fire) return this.fire.lit ? 'E  ·  Rest       Tab  ·  Ash tree, charms, map' : 'E  ·  Light the fire';
    if (this.chestInReach()) return 'E  ·  Open';
    const room = this.rooms.near(this.player);
    if (room) return room.vault.kind === 'lore' ? 'E  ·  Read' : 'E  ·  Open';
    if (this.errands.near(this.player)) return 'E  ·  Take';
    return this.door() ? 'E  ·  Knock' : null;
  }

  private reckon(): Stats {
    return statsOf(this.skills, this.progress.levels, this.progress.worn);
  }

  private wornFrames(): number[] {
    return this.progress.worn.map((id) => CHARMS.indexOf(charmById(id)!));
  }

  private wear(id: string): boolean {
    const worn = toggled(this.progress.worn, id);
    this.soundscape.play(worn ? 'wear' : 'refuse');
    if (!worn) return false;
    this.progress.worn = worn;
    this.learn('charms');
    this.stats = this.reckon();
    this.arm(this.progress.gun);
    this.hud.setCharms(this.wornFrames());
    this.store();
    return true;
  }

  /** Gives a charm that is not yet owned. Once all are found, an ember takes its place. */
  private findCharm(at: Vec): void {
    const charm = nextCharm(this.charms, Math.random());
    if (!charm) return this.findEmber();
    this.charms.add(charm.id);
    this.raiseFound('charm', CHARMS.indexOf(charm), at.x, at.y);
    this.hud.showToast(`${charm.name}. ${charm.effect}. Wear it at a fire`);
  }

  private onIce(x: number, y: number): boolean {
    return this.chunks.puddles.some((p) => p.ice && inPuddle(p, x / TILE, y / TILE));
  }

  private teach(delta: number): void {
    if (this.hint) {
      this.hintShown[this.hint] += delta;
      if (this.hintShown[this.hint] > HINT_LIMIT_MS) this.learn(this.hint);
    }
    this.hud.setHint(this.hint && HINTS[this.hint]);
  }

  private learn(id: HintId): void {
    if (this.hint === id) this.hint = null;
    if (this.learned.has(id)) return;
    this.learned.add(id);
    this.store();
  }

  private findHint(): HintId | null {
    if (this.player.hp <= 0 || this.travelling) return null;
    const awake = this.battle.enemies.filter((e) => e.state !== 'idle');
    const threatened = awake.some((e) => {
      const { boss, attacks } = BESTIARY[e.kind];
      return !boss && Math.hypot(e.x - this.player.x, e.y - this.player.y) < HINT_REACH && attacks.some(({ type }) => type === 'lunge' || type === 'slam');
    });
    return hintFor(this.learned, { threatened, hunted: awake.length > 0, resting: this.canKindle(), charms: this.charms.size, worn: this.progress.worn.length });
  }

  /** Writes what is in view on the map, and points to the closest promise. */
  private glance(): void {
    if (this.gameTime < this.glanceAt) return;
    this.glanceAt = this.gameTime + GLANCE_MS;
    this.hint = this.findHint();
    const me = { x: this.player.x / TILE, y: this.player.y / TILE };
    reveal(this.progress.seen, me.x, me.y);
    const far = (at: Vec) => Math.hypot(at.x - me.x, at.y - me.y);
    const [next] = this.errands.open.map((quest) => ({ quest, at: this.errands.aimOf(quest) })).sort((a, b) => far(a.at) - far(b.at));
    const town = next && this.errands.isReady(next.quest) ? this.cave.town(Math.floor(next.at.x / CHUNK), Math.floor(next.at.y / CHUNK)) : null;
    this.hud.setGoal(next ? `${town ? `Back to the door in ${town.name}` : next.quest.goal}\n${wayTo(me, next.at)}` : null);
  }

  /** Grass that hides and burns, water that heals and strikes. */
  private feelGround(seconds: number, time: number): void {
    const { player } = this;
    const [x, y] = [Math.floor(player.x / TILE), Math.floor(player.y / TILE)];
    player.hidden = player.stillness > HIDE_AFTER_MS && !this.elements.isBurnt(player.x, player.y) && !this.chunks.isCut(player.x, player.y) && thicket(this.cave, dominant(this.cave.biome(x, y)), x, y);
    if (this.stats.soak && this.water.wet(player.x, player.y)) player.heal(this.stats.soak * this.stats.life * seconds);
    const power = powerAt(depthAt(x, y)).damage;
    for (const event of this.elements.update(seconds, player, player.vulnerable, this.weather.charge, this.chunks.puddles, power, this.battle)) this.kindleGround(event, time);
  }

  private kindleGround(event: ElementEvent, time: number): void {
    switch (event.type) {
      case 'caught':
        this.chunks.scorch(event.at.x, event.at.y);
        this.soundscape.play('catch', event.at);
        return;
      case 'crackling':
        this.soundscape.play('crackle', { x: event.pool.puddle.x * TILE, y: event.pool.puddle.y * TILE });
        return;
      case 'struck':
        this.flames.strike(event.pool);
        this.soundscape.play('strike', { x: event.pool.puddle.x * TILE, y: event.pool.puddle.y * TILE });
        this.cameras.main.shake(200, 0.004);
        return;
      case 'playerHit':
        if (!this.stats.grounded && this.player.hp > 0) this.takeHit(event.from, event.damage, time);
    }
  }

  private ignite(at: Vec, force = false): void {
    if (this.elements.ignite(at, force)) this.kindleGround({ type: 'caught', at }, 0);
  }

  /** A blow lands on rock. Some rock is only a wall. */
  private chip(at: Vec, force: number): void {
    const found = this.rooms.hit(at, CHIP.reach, force);
    if (!found) return;
    this.soundscape.play(found.broke ? 'crumble' : 'chip', found);
    playOnce(this, 'dust', found.x, found.y - 10, DEPTH.motes).setScale(found.broke ? 3 : 1.4);
    if (!found.broke) return;
    for (const dx of [-60, 60]) playOnce(this, 'dust', found.x + dx, found.y - 40, DEPTH.motes).setScale(2.4);
    this.cameras.main.shake(420, 0.007);
    this.chunks.breakWall(found.key);
    this.people(found.key);
    this.store();
  }

  /** Puts what promises and shut rooms call for into a chunk. */
  private people(key: string): void {
    this.errands.enterChunk(key);
    const at = this.rooms.wardenOf(key);
    if (!at || this.battle.enemies.some((e) => this.wardens.get(e.id) === key)) return;
    const [x, y] = [at.x / TILE, at.y / TILE];
    const region = dominant(this.cave.biome(x, y));
    const power = powerAt(depthAt(x, y));
    const enemy = this.battle.spawn(BIOME_BEASTS[region][1], at.x, at.y, key, { ...power, hp: power.hp * WARDEN_HP }, true);
    enemy.title = WARDENS[region];
    this.wardens.set(enemy.id, key);
  }

  /** Stones to read, chests in shut rooms, and things that somebody wants back. */
  private search(): boolean {
    if (this.player.hp <= 0 || this.travelling) return false;
    const quest = this.errands.near(this.player);
    if (quest) {
      this.errands.take(quest);
      this.soundscape.play('relic', this.player);
      this.player.delight();
      this.hud.showToast('Somebody still waits for this');
      this.store();
      return true;
    }
    const room = this.rooms.near(this.player);
    if (!room) return false;
    const key = roomKey(room.key);
    const fresh = !this.opened.has(key);
    this.opened.add(key);
    if (room.vault.kind === 'lore') {
      this.soundscape.play('read', room);
      this.hud.showSpeech(carving(this.cave, ...(room.key.split(',').map(Number) as [number, number])));
      if (fresh) this.findEmber();
    } else {
      this.rooms.take(room.key);
      this.soundscape.play('open', room);
      this.findCharm(room);
      this.player.delight();
    }
    this.store();
    return true;
  }

  /** Steps into one fire and out of another. */
  private travel(key: string): void {
    this.progress.at = key.split(',').map(Number) as Save['at'];
    this.soundscape.play('kindle');
    this.returnToCampfire();
    this.store();
  }

  /** Most doors stay shut and only speak. A few open. */
  private knock(): boolean {
    const door = this.player.hp > 0 && !this.travelling ? this.door() : null;
    if (!door) return false;
    this.soundscape.play('knock');
    const quest = questAt(this.cave, door.cx, door.cy, door.house);
    if (!quest || this.errands.stateOf(quest) === 'done') {
      const { line, about } = rumour(this.cave, door.cx, door.cy, door.house, this.bosses);
      if (about) this.heard.add(about);
      this.hud.showToast(line);
      this.store();
      return true;
    }
    door.answer();
    this.soundscape.play('hinge');
    if (this.errands.isReady(quest)) {
      this.errands.settle(quest);
      this.hud.showSpeech(quest.thanks);
      this.findCharm(this.player);
      this.loot.scatter({ x: this.player.x, y: this.player.y + 60 }, Math.round(REWARD_BREATH * powerAt(depthAt(quest.at.x, quest.at.y)).breath * this.stats.breath));
      this.player.delight();
    } else {
      this.errands.accept(quest);
      this.errands.enterChunk(quest.target);
      this.heard.add(quest.target);
      this.hud.showSpeech(quest.ask);
    }
    this.store();
    return true;
  }

  /** Towns and landmarks have names of their own. */
  private nameArea(region: string | null): void {
    if (this.battle.activeBoss) return;
    const { x, y } = this.player;
    const [cx, cy] = [Math.floor(x / TILE / CHUNK), Math.floor(y / TILE / CHUNK)];
    const mark = this.cave.landmark(cx, cy);
    const key = chunkKey(cx, cy);
    if (mark && !this.found.has(key) && Math.hypot(mark.x * TILE - x, mark.y * TILE - y) < LANDMARK_REACH) {
      this.found.add(key);
      // Or the name of the region would follow at once and hide this one.
      this.area = region ?? this.area;
      this.hud.showArea(LANDMARKS[dominant(this.cave.biome(mark.x, mark.y))]);
      return;
    }
    const name = this.chunks.townNear(x, y, TOWN_REACH)?.place.town?.name ?? region;
    if (name && name !== this.area) this.hud.showArea((this.area = name));
  }

  /** Each ground answers a footstep in its own way. */
  private tread(): void {
    const { x, y } = this.player;
    if (this.water.wet(x, y)) {
      this.soundscape.play('splash');
      this.water.ripple({ x, y }, 1.5);
      playOnce(this, 'dust', x, y - 8, DEPTH.ground, 0xbfe0f0).setScale(0.9).setAlpha(0.7);
      return;
    }
    const region = dominant(this.cave.biome(x / TILE, y / TILE));
    const cobbles = this.chunks.townNear(x, y, 8 * TILE);
    const soft = !cobbles && covered(this.cave, region, Math.floor(x / TILE), Math.floor(y / TILE));
    this.soundscape.play(soft && region === 3 ? 'crunch' : soft && region === 0 ? 'rustle' : 'step');
    if (!soft || region !== 3) return;
    const { facingAim: aim } = this.player;
    const side = (this.found.size + Math.floor(this.gameTime / 180)) % 2 ? 7 : -7;
    const print = this.add.ellipse(x - aim.y * side, y + aim.x * side * 0.6, 17, 9, 0x2c4068, 0.55).setRotation(Math.atan2(aim.y, aim.x)).setDepth(DEPTH.cover + 0.05);
    this.tweens.add({ targets: print, alpha: 0, delay: 5000, duration: 3000, onComplete: () => print.destroy() });
  }

  /** Whatever moves through water leaves rings behind. */
  private wade(): void {
    if (this.gameTime < this.wadeAt) return;
    this.wadeAt = this.gameTime + WADE_MS;
    for (const e of this.battle.enemies) {
      if (e.state !== 'idle' && this.cameras.main.worldView.contains(e.x, e.y) && this.water.wet(e.x, e.y)) this.water.ripple(e, BESTIARY[e.kind].boss ? 2 : 1.1);
    }
    if (this.player.dashing && this.water.wet(this.player.x, this.player.y)) this.water.ripple(this.player, 2.2);
  }

  private touchBlaze(time: number): void {
    if (!this.player.vulnerable || this.stats.grounded) return;
    const blaze = this.chunks.onBlaze(this.player.x, this.player.y, BLAZE.radius);
    if (blaze) this.takeHit(blaze, BLAZE.damage * powerAt(depthAt(this.player.x / TILE, this.player.y / TILE)).damage, time);
  }

  private get level(): number {
    return 1 + levelsTaken(this.progress.levels);
  }

  private get embers(): number {
    return embersLeft(this.progress.levels, this.bosses.size, this.progress.embers, this.skills.size);
  }

  /** Burns breath in a root of the tree. Returns false if it costs too much. */
  private raise(branch: number): boolean {
    const { levels } = this.progress;
    const price = levelCost(levelsTaken(levels));
    if (levels[branch] >= LEVEL_CAP || this.progress.breath < price) {
      this.soundscape.play('refuse');
      return false;
    }
    this.progress.breath -= price;
    levels[branch]++;
    this.grow();
    return true;
  }

  private grow(): void {
    const { life, sips } = this.stats;
    this.stats = this.player.stats = this.reckon();
    // Only what is new comes full. The rest has to be rested for, which wakes the dark.
    this.player.hp += this.stats.life - life;
    this.player.sips += this.stats.sips - sips;
    this.arm(this.progress.gun);
    this.sidearm.refill();
    this.hud.setBreath(this.progress.breath);
    this.soundscape.play('level');
    this.player.delight();
    this.store();
  }

  /** A chest in reach, or something that would like to be taken for one. */
  private chestInReach(): Vec | null {
    const mimic = this.battle.enemies.find((e) => e.state === 'idle' && BESTIARY[e.kind].hides && Math.hypot(e.x - this.player.x, e.y - this.player.y) < CHEST_REACH);
    return mimic ?? this.secrets.chestNear(this.player);
  }

  private openChest(): boolean {
    if (this.player.hp <= 0 || this.travelling) return false;
    const found = this.chestInReach();
    if (!found) return false;
    const chest = this.secrets.chestNear(this.player);
    if (chest !== found) {
      this.battle.wake(found as Enemy);
      this.player.fright();
      this.cameras.main.shake(220, 0.006);
      return true;
    }
    this.secrets.open(chest);
    this.soundscape.play('open', chest);
    this.loot.scatter(chest, Math.round(chest.breath * this.stats.breath));
    if (chest.ember) this.findEmber();
    if (chest.charm) this.findCharm(chest);
    this.player.delight();
    this.store();
    return true;
  }

  private findEmber(): void {
    this.progress.embers++;
    this.hud.showToast('An ember, still warm');
  }

  /** Pays for a skill at the fire with one ember. */
  private kindle(skill: Skill): boolean {
    if (!isOpen(skill, this.skills) || this.embers < 1) {
      this.soundscape.play('refuse');
      return false;
    }
    this.skills.add(skill.id);
    this.grow();
    return true;
  }

  private burnPath(): void {
    if (!this.player.dashing) this.grazed.clear();
    else if (this.stats.dashDamage) this.battle.graze(this.player, this.stats.dashDamage, this.grazed);
    if (!this.player.dashing || !this.stats.trail) return;
    const { facingAim: aim, x, y } = this.player;
    const behind = { x: x - aim.x * TRAIL_GAP, y: y - aim.y * TRAIL_GAP };
    if (!this.chunks.isRock(Math.floor(behind.x / TILE), Math.floor(behind.y / TILE)) && !this.water.wet(behind.x, behind.y)) this.ignite(behind, true);
  }

  private buy(): void {
    if (this.player.hp <= 0 || this.travelling) return;
    const shop = this.chunks.shopNear(this.player.x, this.player.y, SHOP_REACH);
    const gun = shop?.offerNear(this.player);
    if (!shop || !gun) return;
    const affordable = this.progress.breath >= gun.price;
    shop.react(affordable);
    this.soundscape.play(affordable ? 'buy' : 'refuse');
    if (!affordable) {
      this.hud.showToast('The dead do not lend');
      return;
    }
    this.progress.breath -= gun.price;
    this.guns.add(gun.id);
    this.arm(gun.id);
    this.hud.setBreath(this.progress.breath);
    this.player.delight();
    this.store();
    this.hud.showToast(`${gun.name}. Click or L to fire, Q to change`);
  }

  private keepOffKeeper(): void {
    const shop = this.chunks.shopNear(this.player.x, this.player.y, SHOP_REACH);
    if (!shop) return;
    const dx = this.player.x - shop.keeper.x;
    const dy = this.player.y - shop.keeper.y;
    const gap = SHOP.keeper.radius + PLAYER_RADIUS - Math.hypot(dx, dy);
    if (gap <= 0) return;
    const out = normal(dx, dy);
    this.player.setPosition(this.player.x + out.x * gap, this.player.y + out.y * gap);
  }

  private closestThreat(): Vec | null {
    const distance = (e: Vec) => Math.hypot(e.x - this.player.x, e.y - this.player.y);
    const awake = this.battle.enemies.filter((e) => e.state !== 'idle');
    return awake.length ? awake.reduce((a, b) => (distance(a) < distance(b) ? a : b)) : null;
  }

  /** Shuts the eye of any watcher this close. */
  private blind(at: Vec, reach: number): void {
    for (const trap of this.traps.strike(at, reach)) {
      this.soundscape.play('hit', trap);
      playOnce(this, 'impact', trap.x, trap.y - EYE_HEIGHT, DEPTH.glow).setScale(0.5);
    }
  }

  private spring(event: TrapEvent, time: number): void {
    switch (event.type) {
      case 'playerHit':
        if (this.player.hp > 0) this.takeHit(event.from, event.damage, time);
        return;
      case 'trapArmed':
        this.soundscape.play(event.trap.kind === 'watcher' ? 'stir' : 'click', event.trap);
        return;
      case 'trapSprung':
        this.soundscape.play(event.trap.kind === 'teeth' ? 'teeth' : 'darts', event.trap.kind === 'teeth' ? event.trap : event.trap.mouth);
        if (event.trap.kind === 'teeth') playOnce(this, 'dust', event.trap.x, event.trap.y - 6, DEPTH.ground).setScale(1.8);
        return;
      case 'spotted':
        this.soundscape.play('spotted', event.trap);
        this.player.fright();
        this.cameras.main.shake(160, 0.004);
        playOnce(this, 'burst', event.trap.x, event.trap.y - EYE_HEIGHT, DEPTH.glow, ACCENT.trap).setScale(1.1);
        return;
      case 'dartStopped':
        this.soundscape.play('ricochet', event.at);
        playOnce(this, 'spark', event.at.x, event.at.y - 40, DEPTH.glow, ACCENT.trap).setScale(0.35);
    }
  }

  private react(event: BattleEvent, time: number): void {
    const camera = this.cameras.main;
    switch (event.type) {
      case 'playerHit':
        if (this.player.hp > 0) this.takeHit(event.from, event.damage, time);
        return;
      case 'wounded':
        this.soundscape.cry(event.enemy.kind, 'hurt', event.enemy);
        this.monsters.wound(event.enemy, event.way, event.damage, this.gameTime);
        if (event.quiet) return;
        this.soundscape.play(this.combo === 2 && !this.battle.bullets.length ? 'slam' : 'hit', event.enemy);
        // Fast guns would turn the pause into constant slow motion.
        if (!this.battle.bullets.length) {
          const slam = this.combo === 2;
          this.slowUntil = time + (slam ? IMPACT.slam : IMPACT.hit);
          this.punch.kick(PUNCH.hit * (slam ? 2 : 1));
          if (slam) playOnce(this, 'impact', event.enemy.x, event.enemy.y - 50, DEPTH.glow).setScale(0.38).setRotation(Math.random() * 6);
        }
        camera.shake(70, 0.0025);
        return;
      case 'charging':
        this.soundscape.cry(event.enemy.kind, 'warn', event.enemy);
        return;
      case 'released':
        this.soundscape.cry(event.enemy.kind, 'strike', event.enemy);
        if (event.enemy.attack?.type === 'lunge') {
          this.monsters.lunge(event.enemy);
          this.soundscape.play('heave', event.enemy);
        }
        return;
      case 'slain': {
        const { enemy, breath } = event;
        const isBoss = Boolean(BESTIARY[enemy.kind].boss);
        this.monsters.die(enemy, event.way);
        this.punch.kick(isBoss ? PUNCH.bossKill : PUNCH.kill);
        this.loot.scatter(enemy, Math.round(breath * this.stats.breath * (enemy.crowned ? this.stats.crowned : 1)));
        if (enemy.title) this.layToRest(enemy);
        this.soundscape.cry(enemy.kind, 'death', enemy);
        this.player.heal(this.stats.killHeal);
        if (enemy.kind === 'coffer') this.emptyMimic(enemy.home);
        this.soundscape.play('burn', enemy);
        if (isBoss) this.soundscape.play('bossDown', enemy);
        this.slowUntil = time + (isBoss ? IMPACT.bossKill : IMPACT.kill);
        camera.shake(isBoss ? 700 : 110, isBoss ? 0.009 : 0.004);
        if (isBoss) this.fellBoss(enemy);
        return;
      }
      case 'noticed':
        this.soundscape.cry(event.enemy.kind, 'notice', event.enemy);
        return;
      case 'bossWoke':
        this.hud.showToast('Something old has noticed you');
        this.player.fright();
        this.soundscape.cry(event.enemy.kind, 'roar', event.enemy);
        camera.shake(500, 0.005);
        return;
      case 'bossEnraged':
        this.soundscape.cry(event.enemy.kind, 'roar', event.enemy);
        playOnce(this, 'burst', event.enemy.x, event.enemy.y, DEPTH.glow, ACCENT[event.enemy.kind]).setScale(3);
        camera.shake(400, 0.007);
        return;
      case 'blinked':
        this.soundscape.play('blink', event.to);
        for (const at of [event.from, event.to]) playOnce(this, 'burst', at.x, at.y - 30, DEPTH.glow, ACCENT[event.enemy.kind]).setScale(1.3).setAlpha(0.7);
        return;
      case 'caught':
        this.sidearm.caught(event.gun);
        this.soundscape.play('caught');
        return;
      case 'parried': {
        this.learn('parry');
        const at = event.enemy;
        this.soundscape.play('parry', at);
        playOnce(this, 'parry', (at.x + this.player.x) / 2, (at.y + this.player.y) / 2 - 50, DEPTH.glow, event.open ? 0xfff0c8 : 0xbfe0f0).setScale(event.open ? 0.95 : 0.75);
        this.player.guard(PARRY_GUARD_MS);
        this.slowUntil = time + IMPACT.parry;
        this.punch.kick(PUNCH.kill);
        camera.shake(120, 0.005);
        if (!this.stats.parryHeal) return;
        this.player.heal(this.stats.parryHeal * this.stats.life);
        this.sidearm.refill();
        return;
      }
      case 'riposte':
        this.soundscape.play('riposte', event.enemy);
        playOnce(this, 'impact', event.enemy.x, event.enemy.y - 50, DEPTH.glow).setScale(0.72).setRotation(Math.random() * 6);
        this.punch.kick(PUNCH.bossKill);
        return;
      case 'deflected':
        this.soundscape.play('deflect', event.at);
        playOnce(this, 'parry', event.at.x, event.at.y - 30, DEPTH.glow, 0xbfe0f0).setScale(0.6);
        return;
      case 'arced':
        drawBolt(this, { x: event.from.x, y: event.from.y - 46 }, { x: event.to.x, y: event.to.y - 46 }, ACCENT.storm, 1.1);
        return;
      case 'spent':
        if (event.hot && (Math.random() < HOT_LEAD)) this.ignite(event.at);
        return;
      case 'struckRock':
        this.chip(event.at, CHIP.bullet);
        this.soundscape.play('ricochet', event.at);
        playOnce(this, 'spark', event.at.x, event.at.y - 46, DEPTH.glow, ACCENT.wanderer).setScale(0.35);
        return;
      case 'erupted':
        this.monsters.erupt(event.hazard);
        this.wreck(event.hazard, event.hazard.radius, HEAVY, `burst${event.hazard.id}`);
        this.soundscape.play('erupt', event.hazard);
        camera.shake(90, 0.002);
    }
  }

  /** One with a name of its own is dead: a promise kept, or a guard relieved. */
  private layToRest(enemy: Enemy): void {
    if (this.errands.slain(enemy)) this.hud.showToast('It is done. Somebody should be told');
    const room = this.wardens.get(enemy.id);
    if (room) {
      this.wardens.delete(enemy.id);
      this.opened.add(roomKey(room));
      this.progress.embers++;
      this.findCharm(enemy);
    }
    this.store();
  }

  /** A dead mimic stays dead, and always holds the ember it was guarding. */
  private emptyMimic(key: string): void {
    this.opened.add(key);
    this.findEmber();
    this.store();
  }

  private takeHit(from: Vec, damage: number, time: number): void {
    let taken = Math.max(1, Math.round(damage * this.stats.taken));
    if (taken >= this.player.hp && this.stats.unburnt && !this.spared) {
      this.spared = true;
      taken = this.player.hp - 1;
      this.hud.showToast('The dark lets go, once');
    }
    const died = this.player.hurt(from, taken);
    this.soundscape.play(died ? 'toll' : 'hurt');
    playOnce(this, 'impact', this.player.x, this.player.y - 50, DEPTH.glow).setScale(0.42);
    this.punch.kick(PUNCH.kill);
    this.cameras.main.shake(180, 0.008);
    this.slowUntil = time + IMPACT.kill;
    if (!died) return;

    const kept = Math.floor(this.progress.breath * this.stats.keep);
    const breath = this.progress.breath - kept;
    this.progress.remnant = breath ? { x: this.player.x, y: this.player.y, breath } : null;
    this.progress.breath = kept;
    this.hud.setBreath(kept);
    this.store();
    this.hud.showBanner('THE DARK KEEPS YOU', '#c9584e');
    this.time.delayedCall(DEATH_PAUSE_MS, () => this.returnToCampfire());
  }

  private fellBoss({ kind, home, x, y }: Enemy): void {
    this.bosses.add(home);
    this.chunks.raiseCampfire(home);
    const relic = relicOf(kind)!;
    const known = this.guns.has(relic.id);
    this.guns.add(relic.id);
    this.arm(known ? this.progress.gun : relic.id);
    this.raiseFound('guns', relic.frame, x, y);
    this.player.rest();
    this.store();
    this.hud.showBanner('LAID TO REST', '#f0dcae');
    this.hud.showToast(known ? `${relic.name} is tempered. An ember is left` : `${relic.name}. ${relic.line}`);
  }

  /** What was found hangs in the air, then goes to the hand that earned it. */
  private raiseFound(sheet: 'guns' | 'charm', frame: number, x: number, y: number): void {
    const light = this.add.image(x, y - 60, 'glow').setTint(ACCENT.breath).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.glow).setScale(0.2);
    const relic = this.add.image(x, y - 40, sheet, frame).setDepth(DEPTH.motes).setScale(0.4);
    this.soundscape.play('relic', { x, y });
    this.tweens.add({ targets: light, scale: 1.3, y: y - 150, duration: 1100, ease: 'Cubic.out' });
    this.tweens.add({
      targets: relic, scale: 1.5, y: y - 150, duration: 1100, ease: 'Cubic.out',
      onComplete: () => {
        const from = { x: relic.x, y: relic.y };
        this.tweens.addCounter({
          from: 0, to: 1, delay: 700, duration: 450, ease: 'Cubic.in',
          onUpdate: (tween) => {
            const t = tween.getValue() ?? 1;
            relic.setPosition(from.x + (this.player.x - from.x) * t, from.y + (this.player.y - 48 - from.y) * t).setScale(1.5 - 0.9 * t);
            light.setPosition(relic.x, relic.y).setAlpha(1 - t * 0.6);
          },
          onComplete: () => { relic.destroy(); light.destroy(); this.player.delight(); },
        });
      },
    });
  }

  private earn(amount: number, fromRemnant: boolean): void {
    this.progress.breath += amount;
    this.soundscape.play('breath');
    if (fromRemnant) {
      this.progress.remnant = null;
      this.hud.showToast(`${amount} breaths returned to you`);
    }
    this.player.delight();
    this.hud.setBreath(this.progress.breath);
    this.store();
  }

  /** Fire takes the wanderer, and gives them back at the last campfire. */
  private returnToCampfire(): void {
    if (this.travelling) return;
    this.travelling = true;
    this.soundscape.play('engulf');
    this.fireClouds.roll(() => {
      const { x, y } = this.spawnPoint();
      this.chunks.loadAll(x, y);
      this.player.revive();
      this.player.teleport(x, y);
      this.player.sit();
      this.rest();
      this.loot.setRemnant(this.progress.remnant);
      this.hud.setBreath(this.progress.breath);
      this.cameras.main.centerOn(x, y - 40);
      this.chunks.regrow();
      this.travelling = false;
    });
  }

  /** Resting heals the player, and wakes every common monster again. */
  private rest(): void {
    this.player.rest();
    this.spared = false;
    this.sidearm.refill();
    this.elements.clear();
    this.monsters.reset();
    this.wardens.clear();
    this.chunks.forEachLoaded((cx, cy, cells) => {
      this.monsters.enterChunk(cx, cy, cells);
      this.people(chunkKey(cx, cy));
    });
  }

  /** Nothing happens at a fire until the wanderer asks for it. */
  private touchCampfire(): void {
    this.fire = this.chunks.campfireNear(this.player.x, this.player.y, CAMPFIRE_REACH);
  }

  /** Saves the way back here, heals, and wakes the dark again behind clouds of fire. */
  private restAt(fire: Campfire): void {
    this.travelling = true;
    this.player.settle();
    this.soundscape.play('engulf');
    if (!fire.lit) {
      fire.ignite();
      this.soundscape.play('kindle');
    }
    this.fireClouds.roll(() => {
      this.lit.add(fire.key);
      this.progress.at = fire.key.split(',').map(Number) as Save['at'];
      const { x, y } = this.spawnPoint();
      this.player.teleport(x, y);
      this.player.sit();
      this.rest();
      this.chunks.regrow();
      this.travelling = false;
      this.hud.showToast(this.store() ? 'Checkpoint saved' : 'Checkpoint set, but this browser blocked saving');
    });
  }

  private spawnPoint(): Vec {
    const fire = this.cave.node(...this.progress.at);
    return { x: fire.x * TILE + CAMPFIRE_SEAT.x, y: fire.y * TILE + CAMPFIRE_SEAT.y };
  }

  private restoreProgress(): Save {
    const saved = loadSave(this.seed, window.localStorage) ?? newSave();
    // A save can point to a campfire that no longer exists after a worldgen change.
    const exists = this.cave.campfire(...saved.at) || saved.bosses.includes(chunkKey(...saved.at));
    return { ...saved, at: exists ? saved.at : [0, 0], lit: [...new Set([chunkKey(0, 0), ...saved.lit])] };
  }

  private store(): boolean {
    this.progress.lit = [...this.lit];
    this.progress.bosses = [...this.bosses];
    this.progress.guns = [...this.guns];
    this.progress.skills = [...this.skills];
    this.progress.opened = [...this.opened];
    this.progress.charms = [...this.charms];
    this.progress.heard = [...this.heard];
    this.progress.broken = [...this.broken];
    this.progress.learned = [...this.learned];
    return writeSave(this.seed, this.progress, window.localStorage);
  }
}
