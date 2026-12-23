import * as THREE from 'three';
import { EngineAudio } from './audio.js';
import { CameraRig } from './cameras.js';
import { loadCockpit } from './cockpit.js';
import { Combat, Waves } from './combat.js';
import { SUN, SUN_NAME, WATER } from './config.js';
import { Flight } from './flight.js';
import { Forest, loadTrees } from './forest.js';
import { GroundDetail } from './ground.js';
import { Hud, sinking } from './hud.js';
import { Input } from './input.js';
import { createJet, loadJet, NOZZLE_Z, WINGTIP } from './jet.js';
import { Landmarks } from './landmarks.js';
import { loadMaterials } from './materials.js';
import { Menu } from './menu.js';
import { Mission } from './mission.js';
import { MISSIONS } from './missions.js';
import { Particles } from './particles.js';
import { Pipeline } from './post.js';
import { Precipitation } from './precipitation.js';
import { Progress } from './progress.js';
import { Recorder } from './recorder.js';
import { Resolution } from './resolution.js';
import { loadRocks, Rocks } from './rocks.js';
import { createSky, Environment } from './sky.js';
import { Terrain } from './terrain.js';
import { Town } from './town.js';
import { Trail } from './trails.js';
import { Weather } from './weather.js';
import { generateWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1080;
const FRAME_MS = 1000 / 60;
const COCKPIT = 2;
const CINEMATIC = 1;
// How far the mouse may point away from the nose: in the cockpit it must stay in view.
const REACH = { [COCKPIT]: 0.42 };
const DECK = new THREE.Vector3(0, 0.6, -4.5);

async function start() {
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  if (!renderer.getContext().getExtension('OES_texture_float_linear')) {
    throw new Error('This GPU does not support linear filtering of float textures.');
  }
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const [world, materials, trees, stones] = await Promise.all([
    generateWorld((p, label) => {
      $('bar').style.transform = `scaleX(${p})`;
      $('status').textContent = label;
    }, renderer.capabilities.maxTextureSize),
    loadMaterials(),
    loadTrees(renderer),
    loadRocks(renderer),
    loadJet(),
  ]);

  const shared = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uHeight: { value: world.heightTex },
    uSurf: { value: world.surfTex },
    uNoise: { value: world.noiseTex },
    uCloudTex: { value: world.cloudTex },
    uAlbedo: { value: materials.albedoTex },
    uSurface: { value: materials.surfaceTex },
    uMeans: { value: materials.means },
    uGround: { value: world.groundTex },
    uFine: { value: null },
    uFineRadius: { value: 0 },
    uMist: { value: new THREE.Vector3() },
    uTown: { value: world.townTex },
    uJet: { value: new THREE.Vector3() },
    uJetInv: { value: new THREE.Matrix4() },
    uSharp: { value: 1 },
  };
  const audio = new EngineAudio();
  const weather = new Weather(shared, world, audio);

  const scene = new THREE.Scene();
  const environment = new Environment(renderer, scene, shared);
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 70000);
  const ground = new GroundDetail(renderer, shared);
  const terrain = new Terrain(shared);
  const forest = new Forest(shared, world, trees);
  const rocks = new Rocks(shared, world, stones);
  const town = new Town(shared, world);
  const landmarks = new Landmarks(shared, world);
  scene.add(createSky(shared), terrain.mesh, forest.group, rocks.group, town.group, landmarks.group);

  const jet = createJet(world.noiseTex, shared);
  scene.add(jet.group);
  const cockpit = await loadCockpit(jet, world);

  const sun = new THREE.DirectionalLight(new THREE.Color(), 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target);
  // The cockpit view needs millimetre shadow texels, so the shadow box shrinks around it.
  const fitShadow = (inside) => {
    const r = inside ? 1.5 : 9;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = inside ? 0.002 : 0.03;
    sun.shadow.bias = inside ? -0.00008 : -0.0006;
  };

  const flight = new Flight(world);
  const pipeline = new Pipeline(renderer, shared);
  const input = new Input(canvas);
  const rig = new CameraRig(camera, flight, world, input, () => pipeline.cut());
  const hud = new Hud($('hud'));
  const trails = [1, -1].map((s) => new Trail(WINGTIP.clone().multiply(new THREE.Vector3(s, 1, 1)), shared));
  scene.add(...trails.map((t) => t.mesh));
  const particles = new Particles(shared);
  const precipitation = new Precipitation(shared);
  scene.add(particles.mesh, precipitation.mesh);
  const combat = new Combat({ scene, shared, world, flight, input, particles, audio });
  combat.onArm = () => jet.setStores(combat.aam, combat.agm);
  combat.onArm();
  /** `whole` is a mission that failed while the jet still flies. */
  combat.onDeath = (whole = false) => {
    jet.group.visible = whole;
    rig.startWreck();
  };
  combat.onRespawn = () => {
    jet.group.visible = true;
    for (const t of trails) t.points.length = 0;
    rig.setMode(rig.mode);
    forest.update(flight.position, 12);
    rocks.update(flight.position, 12);
  };

  const setMode = (m) => {
    rig.setMode(m);
    const inside = rig.mode === COCKPIT;
    jet.setCockpitView(inside);
    cockpit.setView(inside);
    fitShadow(inside);
  };
  const recorder = new Recorder(canvas, $('hud'), audio, $('rec'));
  setMode(CINEMATIC);

  // Resizing clears the canvas, so it must happen just before a frame is drawn.
  let stale = false;
  const detail = new Resolution(() => {
    stale = true;
  });
  // Renders at 1080p and lets the browser scale the canvas to the window.
  const resize = () => {
    const scale = Math.min(MAX_WIDTH / innerWidth, MAX_HEIGHT / innerHeight);
    const width = Math.round(innerWidth * scale);
    const height = Math.round(innerHeight * scale);
    renderer.setSize(width, height, false);
    pipeline.setSize(Math.round(width * detail.scale), Math.round(height * detail.scale), width, height);
    camera.aspect = innerWidth / innerHeight;
    hud.resize(innerWidth, innerHeight);
  };
  addEventListener('resize', () => {
    stale = true;
  });
  resize();

  let paused = false;
  let playing = false;
  let view = Number(params.get('cam') ?? 0);
  let played = null;
  const progress = new Progress();

  /** The jet flies itself behind the menu. */
  const attract = (start) => {
    playing = false;
    paused = false;
    input.enabled = false;
    input.unlock();
    combat.director = null;
    combat.reset();
    flight.spawn(start);
    flight.auto = true;
    combat.onRespawn();
    setMode(CINEMATIC);
    hud.visible = false;
    $('hint').hidden = true;
    audio.hush(true);
  };
  /** Another time of day needs other shaders and shadows, so the page loads again. */
  const reload = (query) => {
    location.search = new URLSearchParams(query);
  };
  const play = (makeDirector) => {
    combat.loadout = menu.loadout;
    combat.director = null;
    flight.auto = false;
    combat.director = makeDirector();
    combat.onRespawn();
    menu.hide();
    playing = true;
    paused = false;
    input.enabled = true;
    hud.visible = true;
    $('hud').hidden = false;
    setMode(view);
    audio.set(progress.data.sound);
    audio.hush(false);
    canvas.requestPointerLock()?.catch?.(() => {});
  };
  const pause = (on) => {
    if (!playing || on === paused) return;
    paused = on;
    audio.hush(on);
    $('hud').hidden = on;
    if (on) {
      input.unlock();
      menu.pause(played !== null);
    } else {
      menu.hide();
      canvas.requestPointerLock()?.catch?.(() => {});
    }
  };
  const actions = {
    home: () => {
      attract();
      menu.home();
    },
    brief: (index) => {
      const plan = MISSIONS[index];
      if (plan.sun !== SUN_NAME) {
        reload({ sun: plan.sun, mission: index + 1 });
        return;
      }
      attract(plan.steps[0].start);
      weather.set(plan.weather, true);
      menu.brief(index);
    },
    sun: (sun) => {
      if (sun !== SUN_NAME) reload({ sun, free: 1 });
    },
    free: () => {
      played = null;
      weather.fixed = false;
      play(() => new Waves(combat));
    },
    mission: (index) => {
      played = index;
      weather.fixed = true;
      weather.set(MISSIONS[index].weather, true);
      play(() => new Mission(MISSIONS[index], { combat, audio, onEnd: (result) => finish(index, result) }));
    },
    resume: () => pause(false),
    retry: () => {
      combat.revive();
      pause(false);
    },
    livery: (i) => jet.setLivery(i),
  };
  const menu = new Menu($('menu'), { progress, photo: world.groundTex.image, actions });
  const finish = (index, result) => {
    const better = progress.record(MISSIONS[index].id, result);
    flight.auto = true;
    setTimeout(() => {
      if (combat.director?.plan !== MISSIONS[index]) return;
      attract(MISSIONS[index].steps[0].start);
      menu.debrief(index, result, better);
    }, 4000);
  };
  jet.setLivery(progress.data.livery);

  input.on('camera', () => {
    setMode(rig.mode + 1);
    view = rig.mode;
  });
  input.on('hud', () => hud.toggle());
  input.on('weather', () => {
    if (weather.fixed) return;
    weather.set(weather.index + 1);
    combat.say(weather.name.toUpperCase(), 2);
  });
  input.on('record', () => recorder.toggle());
  input.on('sound', () => {
    audio.toggle();
    progress.set({ sound: audio.audible });
  });
  input.on('blur', () => {
    pipeline.motionBlur = !pipeline.motionBlur;
  });
  input.on('autopilot', () => {
    flight.auto = !flight.auto;
  });
  input.on('padlock', () => {
    rig.padlock = rig.padlock ? null : combat.target;
  });
  input.on('pause', () => pause(!paused));
  // Esc releases the mouse, and the browser does not report that key.
  input.on('unlocked', () => pause(true));
  addEventListener('blur', () => pause(true));

  const wake = new THREE.Vector3();
  /** A low pass over a lake throws up water behind the jet. */
  const spray = (floor) => {
    const { position: p, velocity } = flight;
    const height = p.y - WATER;
    if (!flight.alive || floor > WATER || height > 32) return;
    for (const side of [-1, 1]) {
      wake.copy(p).addScaledVector(flight.right, side * (3 + Math.random() * 5)).addScaledVector(flight.forward, -9 - Math.random() * 12).setY(WATER + 0.5);
      const push = wake.clone().sub(p).setY(0).normalize().multiplyScalar(9);
      particles.emit(wake, push.addScaledVector(velocity, 0.05).setY(9 * (1 - height / 40)), { size: 9 * (1 - height / 50), life: 1.5, shade: 0.97 });
    }
  };

  let away = 0;
  const listen = (dt, floor) => {
    const distance = camera.position.distanceTo(flight.position);
    const closing = rig.mode === CINEMATIC ? THREE.MathUtils.clamp((away - distance) / dt, -300, 300) : 0;
    away = distance;
    audio.update({
      throttle: flight.alive ? flight.throttle : 0, distance, closing, speed: flight.speed, alpha: flight.alpha,
      lock: combat.target?.air ? combat.lock / 0.9 : 0, painted: combat.painted, inside: rig.mode === COCKPIT,
    });
    if (!playing || !flight.alive) return;
    if (sinking(flight, floor)) audio.warn('pull');
    else if (flight.stalled) audio.warn('stall');
    else if (combat.hp < 40) audio.warn('damage');
    else if (combat.rounds < 60 && !combat.aam && !combat.agm) audio.warn('bingo');
  };

  const nozzles = [new THREE.Vector3(), new THREE.Vector3(0, -1e6, 0)];
  let light = 1;

  const frame = (dt) => {
    shared.uTime.value += dt;
    input.update(flight, REACH[rig.mode] ?? 3);
    if (combat.director?.ended) input.fire = false;
    flight.hunt = combat.director?.endless ? combat.target : null;
    flight.update(dt, input.controls);
    combat.update(dt);
    const { position: p } = flight;
    jet.group.position.copy(p);
    jet.group.quaternion.copy(flight.quaternion);
    jet.group.updateMatrixWorld();
    shared.uJet.value.copy(p);
    shared.uJetInv.value.copy(jet.group.matrixWorld).invert();
    jet.update(flight);
    cockpit.update(flight, combat);
    rig.update(dt);
    shared.uCam.value.copy(camera.position);
    weather.update(dt, camera.position.y);
    precipitation.update(camera, dt);

    const floor = world.heightAt(p.x, p.z);
    const shade = THREE.MathUtils.lerp(world.sunAt(p.x, p.z), 1, THREE.MathUtils.smoothstep(p.y - floor, 150, 900));
    light = THREE.MathUtils.damp(light, shade, 5, dt);
    const { uSunCol, uSkyAmb, uMist, uPrecip } = shared;
    const power = Math.max(uSunCol.value.x, uSunCol.value.y, uSunCol.value.z);
    sun.color.setRGB(uSunCol.value.x / power, uSunCol.value.y / power, uSunCol.value.z / power);
    sun.intensity = power * (0.04 + 0.96 * light) * weather.sun;
    uMist.value.copy(uSunCol.value).multiplyScalar(0.12 * weather.sun).addScaledVector(uSkyAmb.value, 1.3);
    environment.update();
    if (rig.mode === COCKPIT) jet.group.localToWorld(sun.target.position.copy(DECK));
    else sun.target.position.copy(p);
    sun.position.copy(sun.target.position).addScaledVector(SUN, 30);

    const pull = THREE.MathUtils.smoothstep(flight.g, 4.2 - shared.uWet.value * 1.4, 8.2) * 0.7;
    for (const t of trails) t.update(jet.group, camera, flight.alive ? pull : 0, dt);
    ground.update(camera.position, dt);
    terrain.update(camera);
    forest.update(camera.position);
    rocks.update(camera.position);
    town.update(camera.position);
    landmarks.update(camera.position);
    spray(floor);

    jet.group.localToWorld(nozzles[0].set(0, 0, NOZZLE_Z + 2));
    // Snow is dry, so less of it sticks to the canopy.
    const drops = rig.mode !== COCKPIT ? 0 : uPrecip.value * 0.6 * (1 - 0.6 * shared.uCold.value);
    pipeline.render(scene, camera, { heat: flight.alive ? 0.35 + flight.throttle * 0.65 : 0, nozzles, dt, drops, forward: flight.forward, jet: jet.group.matrixWorld });
    hud.draw(flight, rig.mode, floor, combat, camera, input.aim);
    listen(dt, floor);
    recorder.update();
  };

  const asked = Number(params.get('mission')) - 1;
  if (MISSIONS[asked]?.sun === SUN_NAME && progress.open(asked)) actions.brief(asked);
  else {
    actions.home();
    if (params.has('free')) menu.free();
  }
  // The nearest ground is planted before the first frame, the rest during flight.
  forest.update(flight.position, 60);
  rocks.update(flight.position, 30);
  setMode(COCKPIT);
  frame(1 / 60);
  setMode(CINEMATIC);
  frame(1 / 60);
  const tidy = combat.rehearse(camera);
  pipeline.render(scene, camera, { heat: 0, nozzles, dt: 1 / 60, drops: 0, forward: flight.forward, jet: jet.group.matrixWorld });
  tidy();
  pipeline.cut();
  $('loader').classList.add('done');

  let last = performance.now();
  let due = last;
  const loop = (now) => {
    requestAnimationFrame(loop);
    // Slack, because display ticks jitter around the deadline.
    if (now < due - 4) return;
    due = now - due > FRAME_MS ? now + FRAME_MS : due + FRAME_MS;
    const ms = now - last;
    last = now;
    if (stale) {
      stale = false;
      resize();
      if (paused) frame(1e-4);
    }
    if (!paused) detail.update(ms);
    if (!paused && ms > 0) frame(Math.min(ms / 1000, 0.05));
  };
  if (import.meta.env.DEV) {
    window.demo = { flight, combat, input, menu, actions, progress, town, landmarks, audio, world, rig, setMode, frame, renderer, camera, terrain, forest, rocks, detail, pipeline, cockpit, weather, ground, hud, recorder, shared, scene, jet, setPaused: (v) => { paused = v; }, isPaused: () => paused };
  }
  requestAnimationFrame(loop);
}

start().catch((err) => {
  console.error(err);
  $('status').textContent = err.message;
});
