import * as THREE from 'three';
import { WORLD, BASE_POS, clamp } from './config.js';
import { SEEKER_ANGLE } from './weapons.js';

const COLORS = {
  green: 'rgba(140,255,170,0.95)',
  dim: 'rgba(140,255,170,0.5)',
  red: 'rgba(255,72,60,0.98)',
  amber: 'rgba(255,200,80,0.98)',
  blue: 'rgba(120,200,255,0.95)',
};
const FONT = 'Menlo, Consolas, monospace';
const RADAR_RANGE = 9000;

const vP = new THREE.Vector3();
const vD = new THREE.Vector3();
const qInv = new THREE.Quaternion();

export class HUD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.msg = null;
    this.blink = 0;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  message(text, color = 'green', dur = 1.6) {
    this.msg = { text, color: COLORS[color], t: 0, dur };
  }

  project(v, camera) {
    vP.copy(v).project(camera);
    return {
      x: (vP.x * 0.5 + 0.5) * this.w,
      y: (-vP.y * 0.5 + 0.5) * this.h,
      behind: vP.z > 1,
    };
  }

  font(px, weight = '') {
    this.ctx.font = `${weight} ${px}px ${FONT}`;
  }

  text(s, x, y, color = COLORS.green, align = 'left', px = 13) {
    const c = this.ctx;
    this.font(px);
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y);
  }

  line(x0, y0, x1, y1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  }

  clear() {
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  draw(game, dt) {
    const c = this.ctx;
    this.clear();
    this.blink += dt;
    if (game.state !== 'playing' && game.state !== 'ended') return;
    const p = game.player;
    const cam = game.camera;

    c.save();
    c.lineWidth = 1.5;
    c.strokeStyle = COLORS.green;
    c.shadowColor = 'rgba(0,0,0,0.75)';
    c.shadowBlur = 3;

    if (p.alive) {
      this.drawLadder(p, cam);
      this.drawCenter(p, cam);
      this.drawTapes(p, game);
      this.drawHeading(p);
      this.drawTargets(game);
    }
    this.drawRadar(game);
    this.drawWeapons(game);
    this.drawStatus(game);
    this.drawWarnings(game);
    this.drawRadio(game);
    this.drawMessage(dt);
    c.restore();

    if (game.alert && p.alive) this.drawAlertEdge();
  }

  hdir(p) {
    const h = new THREE.Vector3(p.forward.x, 0, p.forward.z);
    if (h.lengthSq() < 1e-4) h.set(-p.up.x, 0, -p.up.z);
    return h.normalize();
  }

  drawLadder(p, cam) {
    const c = this.ctx;
    const cx = this.w / 2, cy = this.h / 2;
    const hd = this.hdir(p);
    const right = new THREE.Vector3().crossVectors(hd, new THREE.Vector3(0, 1, 0)).normalize();
    const pitchDeg = (Math.asin(clamp(p.forward.y, -1, 1)) * 180) / Math.PI;
    c.save();
    c.beginPath();
    c.rect(cx - 260, cy - 210, 520, 420);
    c.clip();
    c.lineWidth = 1.2;
    const start = Math.ceil((pitchDeg - 30) / 5) * 5;
    for (let a = start; a <= pitchDeg + 30; a += 5) {
      if (Math.abs(a) > 85) continue;
      const r = (a * Math.PI) / 180;
      const dir = hd.clone().multiplyScalar(Math.cos(r)).add(new THREE.Vector3(0, Math.sin(r), 0));
      const center = cam.position.clone().addScaledVector(dir, 1000);
      const half = a === 0 ? 260 : 110;
      const gap = a === 0 ? 50 : 40;
      const L0 = this.project(center.clone().addScaledVector(right, -half), cam);
      const L1 = this.project(center.clone().addScaledVector(right, -gap), cam);
      const R0 = this.project(center.clone().addScaledVector(right, gap), cam);
      const R1 = this.project(center.clone().addScaledVector(right, half), cam);
      if (L0.behind || R1.behind) continue;
      c.strokeStyle = a === 0 ? COLORS.green : COLORS.dim;
      c.setLineDash(a < 0 ? [8, 6] : []);
      this.line(L0.x, L0.y, L1.x, L1.y);
      this.line(R0.x, R0.y, R1.x, R1.y);
      c.setLineDash([]);
      if (a !== 0) {
        const tick = a > 0 ? 8 : -8;
        const ang = Math.atan2(R1.y - L0.y, R1.x - L0.x);
        const tx = -Math.sin(ang) * tick, ty = Math.cos(ang) * tick;
        this.line(L0.x, L0.y, L0.x + tx, L0.y + ty);
        this.line(R1.x, R1.y, R1.x + tx, R1.y + ty);
        this.text(String(Math.abs(a)), R1.x + 6, R1.y + 4, COLORS.dim, 'left', 11);
      }
    }
    c.restore();
  }

  drawCenter(p, cam) {
    const c = this.ctx;
    const bore = this.project(p.pos.clone().addScaledVector(p.forward, 1500), cam);
    if (!bore.behind) {
      const { x, y } = bore;
      c.beginPath();
      c.moveTo(x - 18, y - 4); c.lineTo(x - 9, y + 6); c.lineTo(x, y - 2);
      c.lineTo(x + 9, y + 6); c.lineTo(x + 18, y - 4);
      c.stroke();
    }
    const fpm = this.project(p.pos.clone().addScaledVector(p.vel, 6), cam);
    if (!fpm.behind) {
      const { x, y } = fpm;
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.stroke();
      this.line(x - 16, y, x - 6, y);
      this.line(x + 6, y, x + 16, y);
      this.line(x, y - 6, x, y - 12);
    }
  }

  drawTapes(p, game) {
    const c = this.ctx;
    const cx = this.w / 2, cy = this.h / 2;
    const spd = p.speed * 3.6;
    const alt = p.pos.y * 3.281;
    const sx = cx - 250, ax = cx + 250;

    c.save();
    c.beginPath();
    c.rect(sx - 90, cy - 120, 100, 240);
    c.rect(ax - 10, cy - 120, 100, 240);
    c.clip();
    c.strokeStyle = COLORS.dim;
    for (let v = Math.floor((spd - 200) / 20) * 20; v < spd + 200; v += 20) {
      const y = cy - (v - spd) * 0.55;
      this.line(sx, y, sx - (v % 100 === 0 ? 14 : 7), y);
      if (v % 100 === 0) this.text(String(v), sx - 18, y + 4, COLORS.dim, 'right', 10);
    }
    for (let v = Math.floor((alt - 2000) / 100) * 100; v < alt + 2000; v += 100) {
      const y = cy - (v - alt) * 0.055;
      this.line(ax, y, ax + (v % 500 === 0 ? 14 : 7), y);
      if (v % 500 === 0) this.text(String(v), ax + 18, y + 4, COLORS.dim, 'left', 10);
    }
    c.restore();

    c.fillStyle = 'rgba(0,20,8,0.55)';
    c.fillRect(sx - 78, cy - 13, 74, 26);
    c.fillRect(ax + 4, cy - 13, 84, 26);
    c.strokeRect(sx - 78, cy - 13, 74, 26);
    c.strokeRect(ax + 4, cy - 13, 84, 26);
    this.font(17);
    this.text(String(Math.round(spd)), sx - 10, cy + 6, COLORS.green, 'right', 17);
    this.text(String(Math.round(alt)), ax + 82, cy + 6, COLORS.green, 'right', 17);
    this.text('SPEED', sx - 78, cy - 20, COLORS.dim, 'left', 11);
    this.text('ALT', ax + 4, cy - 20, COLORS.dim, 'left', 11);

    const g = p.gLoad;
    this.text(`G ${g.toFixed(1)}`, sx - 78, cy + 34, Math.abs(g) > 7 ? COLORS.amber : COLORS.dim, 'left', 12);
    const thr = p.throttle;
    let thrLabel = 'MIL';
    if (thr > 0.4) thrLabel = 'AB';
    else if (thr < -0.4) thrLabel = 'BRK';
    this.text(thrLabel, sx - 78, cy + 50, thr > 0.4 ? COLORS.amber : COLORS.dim, 'left', 12);
    const agl = p.pos.y - game.terrain.floorAt(p.pos.x, p.pos.z);
    this.text(`R ${Math.round(agl * 3.281)}`, ax + 4, cy + 34, agl < 300 ? COLORS.amber : COLORS.dim, 'left', 12);
  }

  drawHeading(p) {
    const c = this.ctx;
    const cx = this.w / 2, y = 46;
    const hd = this.hdir(p);
    const hdg = ((Math.atan2(hd.x, -hd.z) * 180) / Math.PI + 360) % 360;
    c.save();
    c.beginPath();
    c.rect(cx - 180, y - 24, 360, 40);
    c.clip();
    c.strokeStyle = COLORS.dim;
    for (let a = Math.floor((hdg - 40) / 5) * 5; a <= hdg + 40; a += 5) {
      const x = cx + (a - hdg) * 4.5;
      const major = a % 10 === 0;
      this.line(x, y, x, y + (major ? 10 : 5));
      if (a % 30 === 0) {
        const n = ((a % 360) + 360) % 360;
        const lbl = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n / 10).padStart(2, '0');
        this.text(lbl, x, y - 4, COLORS.dim, 'center', 11);
      }
    }
    c.restore();
    this.text(String(Math.round(hdg) % 360).padStart(3, '0'), cx, y + 28, COLORS.green, 'center', 14);
    c.beginPath();
    c.moveTo(cx - 5, y + 14); c.lineTo(cx, y + 8); c.lineTo(cx + 5, y + 14);
    c.stroke();
  }

  drawTargets(game) {
    const c = this.ctx;
    const cam = game.camera;
    const p = game.player;
    const w = game.weapons;
    const cx = this.w / 2, cy = this.h / 2;
    const fovR = THREE.MathUtils.degToRad(cam.fov) / 2;
    const seekR = (Math.tan(SEEKER_ANGLE) / Math.tan(fovR)) * (this.h / 2);

    const tgt = w.target;
    if (tgt) {
      c.strokeStyle = w.lockState === 'none' ? COLORS.dim : COLORS.green;
      c.setLineDash([3, 7]);
      c.beginPath();
      c.arc(cx, cy, seekR, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    }

    for (const e of game.enemies.list) {
      if (!e.alive) continue;
      const s = this.project(e.pos, cam);
      const d = e.pos.distanceTo(p.pos);
      const isT = e === tgt;
      const onScreen = !s.behind && s.x > 0 && s.x < this.w && s.y > 0 && s.y < this.h;
      if (!onScreen) continue;
      const locked = isT && w.locked;
      let col = COLORS.green;
      if (locked) col = COLORS.red;
      else if (e.type === 'ace') col = COLORS.amber;
      c.strokeStyle = col;
      const r = isT ? 14 : 9;
      c.strokeRect(s.x - r, s.y - r, r * 2, r * 2);
      if (isT) {
        const k = r + 6;
        c.beginPath();
        c.moveTo(s.x - k, s.y - k + 6); c.lineTo(s.x - k, s.y - k); c.lineTo(s.x - k + 6, s.y - k);
        c.moveTo(s.x + k - 6, s.y - k); c.lineTo(s.x + k, s.y - k); c.lineTo(s.x + k, s.y - k + 6);
        c.moveTo(s.x - k, s.y + k - 6); c.lineTo(s.x - k, s.y + k); c.lineTo(s.x - k + 6, s.y + k);
        c.moveTo(s.x + k - 6, s.y + k); c.lineTo(s.x + k, s.y + k); c.lineTo(s.x + k, s.y + k - 6);
        c.stroke();
      }
      this.text(`${e.def.label}`, s.x + r + 4, s.y - 2, col, 'left', 11);
      this.text(`${Math.round(d)}`, s.x + r + 4, s.y + 11, col, 'left', 11);
      if (isT || e.type === 'ace') this.text(e.name, s.x, s.y - r - 8, col, 'center', 11);
      if (locked) this.text('LOCK', s.x, s.y + r + 16, COLORS.red, 'center', 12);
    }

    if (!tgt) return;
    const ts = this.project(tgt.pos, cam);
    const onScreen = !ts.behind && ts.x > 0 && ts.x < this.w && ts.y > 0 && ts.y < this.h;
    if (onScreen && w.lockProgress > 0) {
      const k = w.lockProgress;
      const x = cx + (ts.x - cx) * k, y = cy + (ts.y - cy) * k;
      c.strokeStyle = w.locked ? COLORS.red : COLORS.green;
      c.beginPath();
      c.moveTo(x, y - 20); c.lineTo(x + 20, y); c.lineTo(x, y + 20); c.lineTo(x - 20, y); c.closePath();
      c.stroke();
    }
    if (!onScreen) this.drawOffscreenArrow(tgt, cam, cx, cy, tgt.pos.distanceTo(p.pos));
  }

  drawOffscreenArrow(tgt, cam, cx, cy, dist) {
    const c = this.ctx;
    qInv.copy(cam.quaternion).invert();
    vD.copy(tgt.pos).sub(cam.position).applyQuaternion(qInv);
    const ang = Math.atan2(-vD.y, vD.x);
    const R = Math.min(this.w, this.h) * 0.32;
    const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.fillStyle = tgt.type === 'ace' ? COLORS.amber : COLORS.green;
    c.beginPath();
    c.moveTo(14, 0); c.lineTo(-6, -9); c.lineTo(-2, 0); c.lineTo(-6, 9); c.closePath();
    c.fill();
    c.restore();
    this.text(`${Math.round(dist)}`, x, y + 22, COLORS.green, 'center', 11);
  }

  drawRadar(game) {
    const c = this.ctx;
    const p = game.player;
    const R = 88, rx = 28 + R, ry = this.h - 28 - R;
    const hd = this.hdir(p);
    const fx = hd.x, fz = hd.z;
    const toR = (x, z) => {
      const dx = x - p.pos.x, dz = z - p.pos.z;
      return [((dx * -fz + dz * fx) / RADAR_RANGE) * R, (-(dx * fx + dz * fz) / RADAR_RANGE) * R];
    };

    c.save();
    c.fillStyle = 'rgba(0,25,10,0.45)';
    c.beginPath();
    c.arc(rx, ry, R, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = COLORS.dim;
    c.stroke();
    c.beginPath();
    c.arc(rx, ry, R / 2, 0, Math.PI * 2);
    c.stroke();
    c.clip();

    const [bx, by] = toR(0, 0);
    c.strokeStyle = 'rgba(255,200,80,0.6)';
    c.beginPath();
    c.arc(rx + bx, ry + by, (WORLD.areaRadius / RADAR_RANGE) * R, 0, Math.PI * 2);
    c.stroke();

    const [hx, hy] = toR(BASE_POS.x, BASE_POS.z);
    c.fillStyle = COLORS.blue;
    c.fillRect(rx + hx - 4, ry + hy - 4, 8, 8);

    for (const e of game.enemies.list) {
      if (!e.alive) continue;
      let [ex, ey] = toR(e.pos.x, e.pos.z);
      const l = Math.hypot(ex, ey);
      if (l > R - 4) { ex *= (R - 4) / l; ey *= (R - 4) / l; }
      c.fillStyle = e.type === 'ace' ? COLORS.amber : COLORS.red;
      if (e === game.weapons.target) {
        c.strokeStyle = c.fillStyle;
        c.strokeRect(rx + ex - 5, ry + ey - 5, 10, 10);
      }
      c.fillRect(rx + ex - 2.5, ry + ey - 2.5, 5, 5);
    }
    for (const m of game.weapons.missiles) {
      const [mx, my] = toR(m.pos.x, m.pos.z);
      c.fillStyle = m.owner === 'player' ? COLORS.green : COLORS.red;
      c.fillRect(rx + mx - 1, ry + my - 1, 2, 2);
    }
    c.restore();

    c.fillStyle = COLORS.green;
    c.beginPath();
    c.moveTo(rx, ry - 7); c.lineTo(rx + 5, ry + 5); c.lineTo(rx - 5, ry + 5); c.closePath();
    c.fill();
    this.text(`${RADAR_RANGE / 1000}km`, rx + R - 4, ry + R + 2, COLORS.dim, 'right', 10);
  }

  drawWeapons(game) {
    const w = game.weapons;
    const p = game.player;
    const x = this.w - 200, y = this.h - 120;
    const c = this.ctx;
    c.fillStyle = 'rgba(0,20,8,0.45)';
    c.fillRect(x - 10, y - 22, 190, 112);
    c.strokeStyle = COLORS.dim;
    c.strokeRect(x - 10, y - 22, 190, 112);
    this.text('GUN', x, y, COLORS.dim, 'left', 13);
    this.text(String(w.gunAmmo), x + 160, y, COLORS.green, 'right', 16);
    this.text('MSL', x, y + 26, COLORS.dim, 'left', 13);
    this.text(String(w.missileAmmo), x + 160, y + 26, COLORS.green, 'right', 16);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = w.pylonReady[i] <= 0 ? COLORS.green : 'rgba(140,255,170,0.15)';
      c.fillRect(x + 44 + i * 16, y + 16, 10, 12);
    }
    const dmg = Math.round(p.damage);
    let dmgCol = COLORS.green;
    if (dmg >= 60) dmgCol = COLORS.red;
    else if (dmg >= 30) dmgCol = COLORS.amber;
    this.text('DMG', x, y + 52, COLORS.dim, 'left', 13);
    this.text(`${dmg}%`, x + 160, y + 52, dmgCol, 'right', 16);
    c.fillStyle = 'rgba(140,255,170,0.15)';
    c.fillRect(x, y + 62, 160, 5);
    c.fillStyle = dmgCol;
    c.fillRect(x, y + 62, 160 * (dmg / 100), 5);
  }

  drawStatus(game) {
    const m = game.mission;
    const t = m.timeLeft;
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(Math.floor(t % 60)).padStart(2, '0');
    const ms = String(Math.floor((t % 1) * 100)).padStart(2, '0');
    this.text('TIME', 24, 30, COLORS.dim, 'left', 11);
    this.text(`${mm}:${ss}:${ms}`, 24, 50, t < 60 ? COLORS.amber : COLORS.green, 'left', 18);
    this.text('SCORE', 24, 74, COLORS.dim, 'left', 11);
    this.text(String(m.score), 24, 92, COLORS.green, 'left', 16);
    this.text('TGT', this.w - 24, 30, COLORS.dim, 'right', 11);
    this.text(String(m.remaining), this.w - 24, 52, COLORS.green, 'right', 20);
  }

  drawWarnings(game) {
    const p = game.player;
    if (!p.alive) return;
    const cx = this.w / 2;
    const on = this.blink % 0.5 < 0.3;
    let y = this.h / 2 - 150;
    if (game.alert && on) {
      this.text('MISSILE ALERT', cx, y, COLORS.red, 'center', 22);
      y += 26;
    }
    const agl = p.pos.y - game.terrain.floorAt(p.pos.x, p.pos.z);
    if (agl < 250 && p.forward.y < 0 && on) {
      this.text('PULL UP', cx, y, COLORS.red, 'center', 22);
      y += 26;
    }
    if (p.speed < 100 && on) {
      this.text('STALL', cx, y, COLORS.amber, 'center', 18);
      y += 24;
    }
    const m = game.mission;
    if (m.outTime > 0) {
      this.text(`RETURN TO MISSION AREA  ${Math.ceil(15 - m.outTime)}`, cx, this.h / 2 + 140, COLORS.amber, 'center', 16);
    }
  }

  drawRadio(game) {
    const r = game.mission.radio;
    if (!r) return;
    const c = this.ctx;
    const cx = this.w / 2, y = this.h - 70;
    this.font(14);
    const w = Math.max(c.measureText(r.text).width, 200) + 40;
    c.fillStyle = 'rgba(0,15,6,0.55)';
    c.fillRect(cx - w / 2, y - 30, w, 48);
    let col = COLORS.red;
    if (r.who.startsWith('KESTREL')) col = COLORS.green;
    else if (r.who === 'OVERWATCH') col = COLORS.blue;
    this.text(r.who, cx - w / 2 + 12, y - 12, col, 'left', 11);
    this.text(r.text, cx, y + 8, 'rgba(230,255,235,0.95)', 'center', 14);
  }

  drawMessage(dt) {
    if (!this.msg) return;
    this.msg.t += dt;
    if (this.msg.t > this.msg.dur) {
      this.msg = null;
      return;
    }
    const a = this.msg.t < 0.1 ? this.msg.t / 0.1 : 1;
    const c = this.ctx;
    c.globalAlpha = a;
    this.font(26, 'bold');
    c.textAlign = 'center';
    c.fillStyle = this.msg.color;
    c.fillText(this.msg.text, this.w / 2, this.h / 2 + 95);
    c.globalAlpha = 1;
  }

  drawAlertEdge() {
    const c = this.ctx;
    const a = 0.18 + 0.12 * Math.sin(this.blink * 18);
    const g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
    g.addColorStop(0, 'rgba(255,0,0,0)');
    g.addColorStop(1, `rgba(255,20,10,${a})`);
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, this.h);
  }
}
