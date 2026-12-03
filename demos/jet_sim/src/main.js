import * as THREE from 'three';
import { QUALITY, WORLD, SUN_DIR, SUN_COLOR } from './config.js';
import { Weather } from './weather.js';
import { Terrain, makeWater, makeSky, makeAirBase, makeSharedUniforms } from './world.js';
import { makeCloudNoise } from './clouds.js';
import { Pipeline } from './pipeline.js';
import { ScreenRain } from './rain.js';
import { FX } from './particles.js';
import { Player } from './player.js';
import { ChaseCamera } from './camera.js';
import { EnemyManager } from './enemies.js';
import { Weapons } from './weapons.js';
import { Mission } from './mission.js';
import { HUD } from './hud.js';
import { AudioFX } from './audio.js';
import { Input } from './input.js';
import { loadModels } from './models.js';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => setTimeout(r, 30));
const PLAYER_START = new THREE.Vector3(0, 2900, 12000);

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(QUALITY.pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.autoClear = false;

  const game = {
    renderer,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 1.5, 260000),
    state: 'loading',
    time: 0,
    inCloud: 0,
    alert: null,
  };
  window.game = game;

  const loading = $('loading');
  loading.textContent = 'GENERATING WEATHER…';
  await nextFrame();
  game.weather = new Weather();
  const uniforms = makeSharedUniforms(game.weather);
  game.uniforms = uniforms;

  loading.textContent = 'GENERATING TERRAIN…';
  await nextFrame();
  game.terrain = new Terrain(uniforms);

  loading.textContent = 'LOADING AIRCRAFT…';
  await loadModels();

  loading.textContent = 'GENERATING CLOUD NOISE…';
  await nextFrame();
  const noise = makeCloudNoise();

  const scene = game.scene;
  scene.add(makeSky(uniforms), game.terrain.mesh, makeWater(uniforms), makeAirBase());
  scene.fog = new THREE.FogExp2(0x8fa6c4, 0.000035);

  const sun = new THREE.DirectionalLight(SUN_COLOR, 3.2);
  sun.position.copy(SUN_DIR).multiplyScalar(1000);
  scene.add(sun, new THREE.HemisphereLight(0x9fb8dd, 0x3a3f36, 0.9));
  game.sun = sun;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(makeSky(uniforms, 100));
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;

  game.rain = new ScreenRain();
  game.pipeline = new Pipeline(renderer, noise, game.weather, uniforms, game.rain);
  game.fx = new FX(scene);
  game.audio = new AudioFX();
  game.hud = new HUD($('hud'));
  game.input = new Input();
  game.chase = new ChaseCamera(game.camera);
  game.enemies = new EnemyManager(game);
  game.mission = new Mission(game);
  game.player = new Player(scene, game);
  game.weapons = new Weapons(game);
  game.player.reset(safeStart(game), 0);

  game.onMissionEnd = (result) => {
    setTimeout(() => {
      if (game.state !== 'playing') return;
      game.state = 'ended';
      $('resultTitle').textContent = result.success ? 'MISSION ACCOMPLISHED' : 'MISSION FAILED';
      const t = game.mission.time;
      $('resultStats').textContent = [
        result.reason,
        '',
        `SCORE   ${game.mission.score}`,
        `KILLS   ${game.mission.kills}`,
        `TIME    ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
        `DAMAGE  ${Math.round(game.player.damage)}%`,
      ].join('\n');
      $('result').classList.remove('hidden');
    }, result.success ? 4000 : 3000);
  };

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    game.camera.aspect = w / h;
    game.camera.updateProjectionMatrix();
    game.pipeline.setSize(w, h);
    game.hud.resize();
    game.fx.setScale(h * renderer.getPixelRatio(), game.camera.fov);
  };
  window.addEventListener('resize', resize);
  resize();

  loading.classList.add('hidden');
  $('startPrompt').classList.remove('hidden');
  game.state = 'title';

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => frame(game, Math.min(clock.getDelta(), 1 / 20)));
}

function safeStart(game) {
  const t = game.terrain;
  let ground = 0;
  for (let z = PLAYER_START.z; z > PLAYER_START.z - 6000; z -= 250) ground = Math.max(ground, t.floorAt(PLAYER_START.x, z));
  return PLAYER_START.clone().setY(Math.max(PLAYER_START.y, ground + 700));
}

function startMission(game) {
  game.audio.init();
  game.enemies.clear();
  game.weapons.reset();
  game.fx.clear();
  game.rain.clear();
  game.mission.reset();
  game.player.reset(safeStart(game), 0);
  game.chase.snap(game.player);
  game.mission.start();
  game.state = 'playing';
  $('title').classList.add('hidden');
  $('result').classList.add('hidden');
  $('pause').classList.add('hidden');
}

function handleMeta(game, input) {
  if (input.mute) game.audio.toggleMute();
  if (game.state === 'title' && input.start) startMission(game);
  else if (game.state === 'ended' && input.restart) startMission(game);
  else if (game.state === 'playing' && input.restart && !game.player.alive) startMission(game);
  else if (input.pause && (game.state === 'playing' || game.state === 'paused')) {
    game.state = game.state === 'playing' ? 'paused' : 'playing';
    $('pause').classList.toggle('hidden', game.state !== 'paused');
    if (game.audio.ctx) {
      if (game.state === 'paused') game.audio.ctx.suspend();
      else game.audio.ctx.resume();
    }
  }
}

const flowV = new THREE.Vector3();

function frame(game, dt) {
  const { input, player, camera } = game;
  input.poll();
  handleMeta(game, input);

  const running = game.state === 'playing' || game.state === 'ended';
  if (game.state !== 'paused') {
    game.time += dt;
    game.uniforms.uTime.value = game.time;

    if (game.state === 'title') {
      player.updateAuto(dt);
    } else if (running) {
      player.lookTarget = input.lookTarget;
      player.update(dt, game.state === 'playing' ? input : { pitch: 0, roll: 0, yaw: 0, throttle: 0 });
      game.weapons.update(dt, game.state === 'playing' ? input : {});
      game.enemies.update(dt, game.time);
      game.mission.update(dt);
      checkCollisions(game);
    }
    player.updateVisuals(dt, game.time, game.fx);
    game.fx.update(dt);

    game.chase.update(dt, player, game.weapons.target, game.state === 'title' ? 'title' : 'chase', game.inCloud);
    game.fx.setScale(window.innerHeight * game.renderer.getPixelRatio(), camera.fov);
    camera.updateMatrixWorld();
    game.uniforms.uCamPos.value.copy(camera.position);

    game.inCloud = game.weather.cloudAmount(camera.position);
    const am = running ? game.weapons.alertMissile : null;
    game.alert = am && am.dist < 4000 ? am : null;

    flowV.copy(player.pos).addScaledVector(player.forward, 2000).project(camera);
    const flow = flowV.z < 1 ? { x: flowV.x * 0.5 + 0.5, y: flowV.y * 0.5 + 0.5 } : { x: 0.5, y: 0.5 };
    game.rain.update(dt, game.inCloud, player.alive ? player.speed : 0, flow);
    const fu = game.pipeline.finalMat.uniforms;
    fu.uFlow.value.set(flow.x, flow.y);
    fu.uDamage.value = player.damageFlash;

    game.audio.update(dt, {
      throttle: player.throttle,
      speed: player.speed,
      inCloud: game.inCloud,
      alive: player.alive && running,
      lockState: game.state === 'playing' ? game.weapons.lockState : 'none',
      alertDist: game.alert ? game.alert.dist : null,
    });
  }

  game.pipeline.render(game.scene, camera);
  game.hud.draw(game, game.state === 'paused' ? 0 : dt);
  input.endFrame();
}

function checkCollisions(game) {
  const p = game.player;
  if (!p.alive) return;
  for (const e of game.enemies.list) {
    if (!e.alive) continue;
    if (e.pos.distanceTo(p.pos) < e.hitRadius + 6) {
      game.enemies.damage(e, 9999, true);
      p.applyDamage(999);
    }
  }
  const r = Math.hypot(p.pos.x, p.pos.z);
  if (r > WORLD.areaRadius * 1.6) p.applyDamage(999);
}

boot().catch((err) => {
  console.error(err);
  $('loading').textContent = `ERROR: ${err.message}`;
});
