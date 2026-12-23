import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../models/cockpit.glb?url';
import { WATER } from './config.js';
import { nearProjection } from './jet.js';

const SIZE = 512;
const MAP_CELLS = 96;
const MAP_SPAN = 9000;
const MAP_ROWS_PER_TICK = 5;
// One screen per redraw; radar and compass get the most slots.
const REDRAW_EVERY = 2;
const SCREEN_ORDER = [0, 1, 2, 0, 3, 2, 0, 4, 2];
const GREEN = '#7dffb0';
const WHITE = '#e8f2ee';
const AMBER = '#ffb347';
const RED = '#ff5a48';
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

function glass(color, envMapIntensity, inside) {
  return nearProjection(
    new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: color,
      roughness: 0.03,
      envMapIntensity,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    inside,
  );
}

class Screen {
  constructor(mesh, inside, glow = 0.85) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 8;
    mesh.material = nearProjection(
      new THREE.MeshStandardMaterial({
        color: 0x050606,
        roughness: 0.16,
        emissive: 0xffffff,
        emissiveMap: this.texture,
        emissiveIntensity: glow,
        side: THREE.DoubleSide,
      }),
      inside,
    );
  }

  begin(title) {
    const { ctx } = this;
    ctx.fillStyle = '#020605';
    ctx.fillRect(0, 0, SIZE, SIZE);
    this.title = title;
  }

  end() {
    this.text(this.title, 256, 22, GREEN, 20);
    this.texture.needsUpdate = true;
  }

  text(str, x, y, color = WHITE, size = 24, align = 'center') {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.font = `600 ${size}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  line(color, width, ...pts) {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }
}

/** North-up terrain map, scanned a few rows per tick. */
class TerrainMap {
  constructor(world) {
    this.world = world;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = MAP_CELLS;
    this.ctx = this.canvas.getContext('2d');
    this.image = this.ctx.createImageData(MAP_CELLS, MAP_CELLS);
    this.shown = new THREE.Vector3();
    this.base = new THREE.Vector3();
    this.row = MAP_CELLS;
  }

  scan(position, rows) {
    if (this.row >= MAP_CELLS) {
      this.ctx.putImageData(this.image, 0, 0);
      this.shown.copy(this.base);
      this.base.copy(position);
      this.row = 0;
    }
    const step = MAP_SPAN / MAP_CELLS;
    const end = Math.min(this.row + rows, MAP_CELLS);
    for (; this.row < end; this.row++) {
      const z = this.base.z + (this.row - MAP_CELLS / 2) * step;
      let west = this.world.heightAt(this.base.x - MAP_SPAN / 2 - step, z);
      for (let i = 0; i < MAP_CELLS; i++) {
        const h = this.world.heightAt(this.base.x + (i - MAP_CELLS / 2) * step, z);
        this.paint((this.row * MAP_CELLS + i) * 4, h, Math.min(Math.max(1 + (west - h) * 0.006, 0.45), 1.6));
        west = h;
      }
    }
  }

  paint(o, h, relief) {
    const above = h - this.base.y;
    let rgb = [22, 62 + h * 0.02, 34];
    if (h <= WATER) rgb = [8, 34, 66];
    else if (above > -30) rgb = [150, 30, 20];
    else if (above > -180) rgb = [138, 98, 22];
    const { data } = this.image;
    for (let c = 0; c < 3; c++) data[o + c] = rgb[c] * (h <= WATER ? 1 : relief);
    data[o + 3] = 255;
  }
}

/** F-16 cockpit. It rides in the jet, so it also shows through the canopy from outside. */
export async function loadCockpit(jet, world) {
  const { scene: model } = await new GLTFLoader().loadAsync(modelUrl);
  const { inside } = jet;
  const part = (name) => model.getObjectByName(name);
  const done = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    // The world near plane is 1 m, so three would cull parts that sit closer.
    o.frustumCulled = false;
    o.receiveShadow = true;
    const m = o.material;
    if (done.has(m)) return;
    done.add(m);
    nearProjection(m, inside);
    m.envMapIntensity = 1.7;
    if (m.map) m.map.anisotropy = 8;
  });
  const see = (name, material, order) => part(name).traverse((o) => {
    if (!o.isMesh) return;
    o.material = material;
    o.renderOrder = order;
  });
  see('hud_glass', glass(new THREE.Color(0.0006, 0.0035, 0.0018), 0.5, inside), 21);
  see('glass_in', glass(new THREE.Color(0, 0, 0), 0.14, inside), 20);
  const casters = ['cockpit', 'canopy_inner', 'stick', 'throttle'].map(part);
  const inner = ['glass_in', 'canopy_inner', 'hud_glass'].map(part);

  const names = ['mfd_left', 'mfd_right', 'ehsi', 'rwr', 'ded'];
  const screens = names.map((n) => {
    let mesh = part(n);
    if (!mesh.isMesh) mesh = mesh.children[0];
    return new Screen(mesh, inside);
  });
  const draws = [drawRadar, drawMap, drawCompass, drawThreats, drawData];
  const map = new TerrainMap(world);
  const adi = part('adi');
  jet.group.add(model);
  // From outside only the large shapes show through the canopy, and each hidden part saves a draw call.
  const small = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius < 0.3) small.push(o);
  });

  let tick = 0;
  const throttleRest = part('throttle').position.z;

  return {
    model,
    setView(on) {
      for (const o of small) o.visible = on;
      for (const o of inner) o.visible = on;
      for (const c of casters) c.traverse((o) => { o.castShadow = on; });
    },
    update(flight, combat) {
      if (!inside.value) return;
      part('stick').rotation.set(flight.pitchInput * 0.07, 0, flight.rollInput * 0.07);
      part('throttle').position.z = throttleRest + 0.05 - flight.throttle * 0.1;
      euler.setFromQuaternion(flight.quaternion);
      adi.rotation.set(-euler.x, 0, -euler.z, 'ZXY');
      map.scan(flight.position, MAP_ROWS_PER_TICK);
      if (tick++ % REDRAW_EVERY) return;
      const i = SCREEN_ORDER[(tick / REDRAW_EVERY | 0) % SCREEN_ORDER.length];
      draws[i](screens[i], flight, combat, map);
    },
  };
}

/** B-scope: azimuth across, range up, 10 km on the full scale. */
function drawRadar(s, flight, combat) {
  const { ctx } = s;
  s.begin('CRM  RWS');
  euler.setFromQuaternion(flight.quaternion);
  s.line('#2c6b8c', 2, 256, 60, 256, 470);
  for (const y of [162, 265, 367]) s.line('#1d4258', 2, 60, y, 452, y);
  ctx.save();
  ctx.translate(256, 265);
  ctx.rotate(euler.z);
  s.line('#4fb4e8', 3, -120, 0, -40, 0, -40, 10);
  s.line('#4fb4e8', 3, 120, 0, 40, 0, 40, 10);
  ctx.restore();
  const sweep = Math.sin(combat.clock * 1.8) * 190;
  s.line('#4fb4e8', 3, 256 + sweep, 470, 256 + sweep, 456);
  const heading = Math.atan2(flight.forward.x, -flight.forward.z);
  for (const e of combat.living) {
    const dx = e.position.x - flight.position.x;
    const dz = e.position.z - flight.position.z;
    let az = Math.atan2(dx, -dz) - heading;
    az = Math.atan2(Math.sin(az), Math.cos(az));
    const range = Math.hypot(dx, dz);
    if (Math.abs(az) > 1.05 || range > 10000) continue;
    const x = 256 + (az / 1.05) * 190;
    const y = 470 - (range / 10000) * 410;
    const aimed = e === combat.target;
    ctx.fillStyle = aimed ? AMBER : WHITE;
    ctx.fillRect(x - 8, y - 8, 16, 16);
    if (!aimed) continue;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.stroke();
    s.text(String(Math.round(e.position.y * 0.00328)).padStart(2, '0'), x, y + 34, AMBER, 22);
  }
  s.text('10', 40, 110, WHITE, 26);
  s.text('A6', 40, 200, WHITE, 22);
  s.text('4B', 40, 240, WHITE, 22);
  s.text('FCR', 180, 494, WHITE, 24);
  s.text('SMS', 332, 494, WHITE, 24);
  s.end();
}

function drawCompass(s, flight, combat) {
  const { ctx } = s;
  s.begin('');
  ctx.save();
  ctx.translate(256, 256);
  ctx.save();
  ctx.rotate(THREE.MathUtils.degToRad(-flight.heading));
  for (let a = 0; a < 360; a += 10) {
    ctx.save();
    ctx.rotate(THREE.MathUtils.degToRad(a));
    s.line(WHITE, 3, 0, -190, 0, a % 30 ? -178 : -168);
    if (a % 30 === 0) s.text({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? a / 10, 0, -145, WHITE, 32);
    ctx.restore();
  }
  if (combat.target?.alive) {
    const t = combat.target.position;
    ctx.rotate(Math.atan2(t.x - flight.position.x, -(t.z - flight.position.z)));
    s.line(AMBER, 6, 0, 110, 0, -112, -14, -88, 14, -88, 0, -112);
  }
  ctx.restore();
  s.line(GREEN, 5, 0, -26, 0, 26);
  s.line(GREEN, 5, -22, -2, 22, -2);
  s.line(GREEN, 4, -9, 18, 9, 18);
  s.line(AMBER, 6, 0, -206, 0, -192);
  ctx.restore();
  s.text(String(Math.round(flight.heading) % 360).padStart(3, '0'), 256, 28, GREEN, 34);
  if (combat.target?.alive) s.text(`${(combat.target.position.distanceTo(flight.position) / 1852).toFixed(1)} NM`, 84, 28, AMBER, 26);
  s.end();
}

const threatName = (e) => (e.air ? '16' : { radar: 'S', sam: '6', flak: 'A' }[e.kind] ?? '');

function drawThreats(s, flight, combat) {
  const { ctx } = s;
  s.begin('');
  ctx.strokeStyle = '#1f7a45';
  ctx.lineWidth = 5;
  for (const r of [70, 215]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const heading = Math.atan2(flight.forward.x, -flight.forward.z);
  for (const e of combat.living) {
    const dx = e.position.x - flight.position.x;
    const dz = e.position.z - flight.position.z;
    const a = Math.atan2(dx, -dz) - heading;
    const r = 60 + Math.min(Math.hypot(dx, dz) / 6000, 1) * 140;
    s.text(threatName(e), 256 + Math.sin(a) * r, 256 - Math.cos(a) * r, GREEN, 54);
  }
  if (combat.incoming && Math.floor(combat.clock * 6) % 2) s.text('M', 256, 256, GREEN, 90);
  s.end();
}

function drawData(s, flight, combat) {
  s.begin('');
  const rows = [
    [`UHF 251.00    STPT ${(combat.director?.index ?? combat.wave) + 1}`, 110],
    [`FLR ${combat.flareCount}  MSL ${combat.ammo}`, 210],
    [`ALT ${Math.round(flight.position.y * 3.28084)}`, 310],
    [`KILL ${combat.score}  DMG ${100 - Math.max(0, Math.round(combat.hp))}%`, 410],
  ];
  for (const [text, y] of rows) s.text(text, 120, y, AMBER, 46, 'left');
  s.end();
}

function drawMap(s, flight, combat, map) {
  const { ctx } = s;
  const scale = SIZE / MAP_SPAN;
  const at = (p) => [256 + (p.x - map.shown.x) * scale, 256 + (p.z - map.shown.z) * scale];
  s.begin('TAWS  N UP');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(map.canvas, 0, 0, SIZE, SIZE);
  const [x, y] = at(flight.position);
  ctx.strokeStyle = 'rgba(125, 255, 176, 0.45)';
  ctx.lineWidth = 2;
  for (const r of [1000, 2500]) {
    ctx.beginPath();
    ctx.arc(x, y, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const e of combat.living) {
    const [ex, ey] = at(e.position);
    const a = Math.atan2(e.forward.x, -e.forward.z);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(a);
    s.line(e === combat.target ? '#ffffff' : RED, 5, -9, 9, 0, -11, 9, 9, -9, 9);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(THREE.MathUtils.degToRad(flight.heading));
  s.line(GREEN, 5, 0, -18, 0, 16);
  s.line(GREEN, 5, -15, 3, 15, 3);
  ctx.restore();
  s.end();
}
