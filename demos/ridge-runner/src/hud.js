import * as THREE from 'three';
import { BURNER } from './aero.js';

const COLOR = 'rgba(190, 255, 214, 0.92)';
const FONT = 'ui-monospace, "SF Mono", Menlo, monospace';
const FRIEND = 'rgba(120, 200, 255, 0.95)';
const TASK = 'rgba(255, 196, 92, 0.96)';
const WARN = 'rgba(255, 104, 72, 0.98)';
const e = new THREE.Euler(0, 0, 0, 'YXZ');
const v = new THREE.Vector3();
const p = new THREE.Vector3();

/** True when the present descent meets the ground within a few seconds. */
export const sinking = (flight, ground) => flight.position.y - ground < Math.max(35, -flight.velocity.y * 3.2);

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.visible = true;
  }

  resize(w, h) {
    // More pixels than the 3D view cost a quarter of the frame rate on Retina screens.
    const r = Math.min(devicePixelRatio, 1920 / w);
    this.w = w;
    this.h = h;
    this.canvas.width = w * r;
    this.canvas.height = h * r;
    this.ctx.setTransform(r, 0, 0, r, 0, 0);
  }

  toggle() {
    this.visible = !this.visible;
  }

  draw(flight, mode, ground, combat, camera, aim) {
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);
    if (!this.visible) return;
    this.vision(flight);
    this.mission(combat);
    this.banner(combat);
    if (mode === 1 || !flight.alive) return;
    this.markers(flight, combat, camera);
    if (aim) this.pointer(flight, aim, camera);
    this.targets(flight, combat, camera);
    if (mode === 2) {
      this.combiner(flight, combat, camera);
      return;
    }
    const s = Math.min(1, w / 1100);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, s);
    ctx.strokeStyle = ctx.fillStyle = COLOR;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(40, 255, 140, 0.45)';
    ctx.shadowBlur = 5;
    e.setFromQuaternion(flight.quaternion);

    this.tape(-330, (flight.speed * 1.94384), 10, 'KT', 'right');
    this.tape(330, flight.position.y * 3.28084, 100, 'FT', 'left');
    this.compass(flight.heading, -250, 190);
    this.readouts(flight, ground);
    this.weapons(combat);
    ctx.restore();
  }

  /** Heavy load narrows the pilot's view to a tunnel. */
  vision(flight) {
    const s = flight.alive ? flight.strain : 0;
    if (s < 0.3) return;
    const { ctx, w, h } = this;
    const k = (s - 0.3) / 0.7;
    const size = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, size * (0.62 - 0.55 * k), w / 2, h / 2, size * (1.1 - 0.55 * k));
    g.addColorStop(0, `rgba(4, 4, 6, ${0.35 * k * k})`);
    g.addColorStop(1, `rgba(2, 2, 3, ${Math.min(1, 0.4 + k)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** Current task at the top left, radio at the bottom. */
  mission(combat) {
    const { director } = combat;
    if (!director?.status) return;
    const { ctx, w, h } = this;
    ctx.save();
    ctx.shadowColor = '#000c';
    ctx.shadowBlur = 4;
    director.status.forEach((line, i) => {
      ctx.fillStyle = i ? '#dfe7ea' : TASK;
      this.text(line, 24, 30 + i * 20, i ? 13 : 15, 'left');
    });
    if (director.radio) {
      const { who, text } = director.radio;
      ctx.fillStyle = TASK;
      this.text(who, w / 2, h - 78, 13);
      ctx.fillStyle = '#ffffff';
      this.text(text, w / 2, h - 56, Math.min(16, w / 48));
    }
    ctx.restore();
  }

  markers(flight, combat, camera) {
    const { ctx } = this;
    ctx.save();
    for (const m of combat.director?.markers ?? []) {
      const s = this.screen(m.position, camera);
      const dist = m.position.distanceTo(flight.position);
      ctx.strokeStyle = ctx.fillStyle = TASK;
      ctx.globalAlpha = m.next ? 1 : 0.4;
      ctx.lineWidth = m.next ? 3 : 1.5;
      if (this.outside(s)) {
        if (m.next) this.arrow(s, dist);
        continue;
      }
      if (m.gate) {
        const r = Math.min((m.gate * 0.8 * this.h) / (2 * Math.tan((camera.fov * Math.PI) / 360) * dist), this.h);
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) ctx.lineTo(s.x + Math.cos((i * Math.PI) / 3) * r, s.y + Math.sin((i * Math.PI) / 3) * r);
        ctx.stroke();
        this.text(`${(dist / 1000).toFixed(1)}K`, s.x, s.y + r + 14, 12);
      } else {
        this.line(s.x, s.y - 12, s.x + 12, s.y, s.x, s.y + 12, s.x - 12, s.y, s.x, s.y - 12);
        this.text(`${m.label} ${(dist / 1000).toFixed(1)}K`, s.x, s.y + 26, 12);
      }
    }
    ctx.restore();
  }

  outside({ x, y, behind }) {
    return behind || x < 20 || x > this.w - 20 || y < 20 || y > this.h - 20;
  }

  /** Where the mouse points: the jet flies towards this circle. */
  pointer(flight, aim, camera) {
    const s = this.screen(p.copy(flight.position).addScaledVector(aim, 900), camera);
    if (s.behind) return;
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  banner(combat) {
    const { ctx, w, h } = this;
    const { alive } = combat.flight;
    ctx.save();
    if (combat.clock - (combat.hurt ?? -9) < 0.35) {
      ctx.fillStyle = 'rgba(200, 20, 0, 0.16)';
      ctx.fillRect(0, 0, w, h);
    }
    if (combat.clock < combat.message.until) {
      ctx.fillStyle = alive ? '#ffffff' : WARN;
      this.text(combat.message.text, w / 2, h * 0.27, alive ? 22 : 44);
      if (!alive) this.text('R to try again', w / 2, h * 0.27 + 42, 15);
    }
    ctx.restore();
  }

  screen(point, camera) {
    v.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const behind = v.z > 0;
    v.applyMatrix4(camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h, behind };
  }

  targets(flight, combat, camera) {
    const { ctx } = this;
    ctx.save();
    ctx.lineWidth = 1.5;
    for (const enemy of combat.living) this.box(enemy, flight, combat, camera);
    for (const friend of combat.friends) this.friend(friend, flight, camera);
    ctx.strokeStyle = COLOR;
    this.reticle(flight, combat, camera);
    ctx.restore();
  }

  friend(unit, flight, camera) {
    const { ctx } = this;
    const s = this.screen(unit.position, camera);
    const dist = unit.position.distanceTo(flight.position);
    ctx.strokeStyle = ctx.fillStyle = FRIEND;
    if (this.outside(s)) {
      this.arrow(s, dist);
      return;
    }
    ctx.beginPath();
    ctx.arc(s.x, s.y, 16, 0, Math.PI * 2);
    ctx.stroke();
    this.line(s.x - 16, s.y - 24, s.x - 16 + (32 * unit.hp) / unit.health, s.y - 24);
    this.text(`${unit.label} ${(dist / 1000).toFixed(1)}K`, s.x, s.y + 30, 12);
  }

  box(enemy, flight, combat, camera) {
    const { ctx } = this;
    const picked = enemy === combat.target;
    const s = this.screen(enemy.position, camera);
    const dist = enemy.position.distanceTo(flight.position);
    ctx.strokeStyle = ctx.fillStyle = picked && combat.locked ? WARN : COLOR;
    if (this.outside(s)) {
      if (picked) this.arrow(s, dist);
      return;
    }
    const r = Math.min(Math.max(9000 / dist, 11), 46);
    if (enemy.air) ctx.strokeRect(s.x - r, s.y - r, r * 2, r * 2);
    else this.line(s.x, s.y - r, s.x + r, s.y + r, s.x - r, s.y + r, s.x, s.y - r);
    if (enemy.label) this.text(enemy.label, s.x, s.y + r + 26, 11);
    this.text(dist > 1000 ? `${(dist / 1000).toFixed(1)}K` : Math.round(dist / 10) * 10, s.x, s.y + r + 12, 12);
    if (!picked) return;
    this.line(s.x - r, s.y - r - 6, s.x - r + (2 * r * enemy.hp) / enemy.health, s.y - r - 6);
    if (combat.lock > 0) {
      const k = r + 5 + (1 - combat.lock / 0.9) * 60;
      this.line(s.x, s.y - k, s.x + k, s.y, s.x, s.y + k, s.x - k, s.y, s.x, s.y - k);
    }
  }

  reticle(flight, combat, camera) {
    const { ctx } = this;
    const aim = this.screen(p.copy(flight.position).addScaledVector(flight.forward, 900), camera);
    if (!aim.behind) {
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, 13, 0, Math.PI * 2);
      ctx.stroke();
      this.line(aim.x - 20, aim.y, aim.x - 13, aim.y);
      this.line(aim.x + 13, aim.y, aim.x + 20, aim.y);
      if (combat.clock - (combat.hitMark ?? -9) < 0.15) {
        this.line(aim.x - 9, aim.y - 9, aim.x + 9, aim.y + 9);
        this.line(aim.x + 9, aim.y - 9, aim.x - 9, aim.y + 9);
      }
    }
    if (!combat.leadFor(p)) return;
    const lead = this.screen(p, camera);
    if (lead.behind) return;
    ctx.fillStyle = WARN;
    ctx.beginPath();
    ctx.arc(lead.x, lead.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  arrow(s, dist) {
    const { ctx, w, h } = this;
    const flip = s.behind ? -1 : 1;
    const angle = Math.atan2((s.y - h / 2) * flip, (s.x - w / 2) * flip);
    const r = Math.min(w, h) * 0.36;
    ctx.save();
    ctx.translate(w / 2 + Math.cos(angle) * r, h / 2 + Math.sin(angle) * r);
    this.text(`${(dist / 1000).toFixed(1)}K`, -Math.cos(angle) * 30, -Math.sin(angle) * 24, 12);
    ctx.rotate(angle);
    this.line(-10, -9, 8, 0, -10, 9);
    ctx.restore();
  }

  weapons(combat) {
    const { ctx } = this;
    this.text(`${combat.ground ? '' : '>'}AIR ${combat.aam}`, 422, 176, 14, 'right');
    if (combat.agm || combat.ground) this.text(`${combat.ground ? '>' : ''}GND ${combat.agm}`, 422, 196, 14, 'right');
    this.text(`GUN ${Math.floor(combat.rounds / 10) * 10}`, 422, 216, 14, 'right');
    this.text(`FLR ${combat.flareCount}`, 422, 236, 14, 'right');
    if (combat.painted > 0.05 && !combat.incoming) this.text(combat.painted > 0.98 ? 'RADAR LOCK' : 'RADAR', 0, 160, 16);
    this.text(`KILLS ${combat.score}`, 422, -215, 14, 'right');
    if (combat.director?.endless) this.text(`WAVE ${combat.wave}`, -422, -215, 14, 'left');
    if (combat.hp < 40) ctx.fillStyle = WARN;
    this.text(`DMG ${Math.round(100 - combat.hp)}%`, -422, 216, 14, 'left');
    if (combat.incoming && Math.floor(combat.clock * 6) % 2) {
      ctx.fillStyle = WARN;
      this.text('MISSILE  G: FLARES', 0, 160, 20);
    }
    ctx.fillStyle = COLOR;
  }

  text(str, x, y, size = 14, align = 'center') {
    this.ctx.font = `600 ${size}px ${FONT}`;
    this.ctx.textAlign = align;
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText(str, x, y);
  }

  line(...pts) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }

  /** Symbology collimated onto the head-up display glass, at the scale of the outside world. */
  combiner(flight, combat, camera) {
    const { ctx, h } = this;
    const bore = this.screen(p.copy(flight.position).addScaledVector(flight.forward, 5000), camera);
    if (bore.behind) return;
    const s = h / (2 * Math.tan((camera.fov * Math.PI) / 360)) / 648;
    e.setFromQuaternion(flight.quaternion);
    ctx.save();
    ctx.translate(bore.x, bore.y);
    ctx.scale(s, s);
    ctx.strokeStyle = ctx.fillStyle = COLOR;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = 'rgba(40, 255, 140, 0.5)';
    ctx.shadowBlur = 5;
    this.ladder(e.x, e.z);
    this.compass(flight.heading, -44, 46);
    this.value(-57, 22, Math.round(flight.speed * 1.94384));
    this.value(57, 22, Math.round(flight.position.y * 3.28084));
    this.text(`G ${flight.g.toFixed(1)}`, -78, 66, 9, 'left');
    this.text(`M ${(flight.speed / 335).toFixed(2)}`, -78, 78, 9, 'left');
    this.text(`MSL ${combat.ammo}`, 78, 66, 9, 'right');
    this.text(`FLR ${combat.flareCount}`, 78, 78, 9, 'right');
    if (flight.auto) this.text('AUTO', 0, 78, 9);
    if (combat.incoming && Math.floor(combat.clock * 6) % 2) {
      ctx.fillStyle = WARN;
      this.text('MISSILE', 0, 62, 14);
    }
    ctx.restore();
  }

  value(x, y, n) {
    this.ctx.strokeRect(x - 20, y - 8, 40, 15);
    this.text(n, x, y, 10);
  }

  ladder(pitch, roll) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-74, -34, 148, 92);
    ctx.clip();
    ctx.rotate(roll);
    const px = 11.3;
    const deg = (pitch * 180) / Math.PI;
    for (let a = -90; a <= 90; a += 5) {
      const y = (deg - a) * px;
      if (Math.abs(y) > 190) continue;
      const half = a === 0 ? 70 : 34;
      ctx.setLineDash(a < 0 ? [7, 5] : []);
      this.line(-half, y + (a ? Math.sign(a) * 6 : 0), -half, y, -14, y);
      this.line(half, y + (a ? Math.sign(a) * 6 : 0), half, y, 14, y);
      if (a) this.text(Math.abs(a), half + 9, y, 9);
    }
    ctx.restore();
  }

  tape(x, value, step, unit, align) {
    const { ctx } = this;
    const dir = align === 'right' ? -1 : 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 90, -130, 180, 260);
    ctx.clip();
    this.line(x, -130, x, 130);
    const base = Math.round(value / step);
    for (let i = base - 11; i <= base + 11; i++) {
      const y = (value / step - i) * 14;
      const major = i % 5 === 0;
      this.line(x, y, x + dir * (major ? 12 : 6), y);
      if (major && Math.abs(y) > 20) this.text(i * step, x + dir * 20, y, 12, align);
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(4, 18, 12, 0.6)';
    const bx = dir < 0 ? x - 92 : x + 8;
    ctx.fillRect(bx, -14, 84, 28);
    ctx.strokeRect(bx, -14, 84, 28);
    ctx.restore();
    this.text(Math.round(value), bx + 42, 1, 17);
    this.text(unit, bx + 42, -146, 12);
  }

  compass(heading, y, half) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-half, y - 30, half * 2, 60);
    ctx.clip();
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    const start = Math.floor(heading / 5) * 5;
    for (let a = start - 50; a <= start + 50; a += 5) {
      const x = (a - heading) * 4.6;
      const wrapped = (a + 360) % 360;
      const major = wrapped % 15 === 0;
      this.line(x, y, x, y - (major ? 10 : 5));
      if (major) this.text(names[wrapped] ?? String(wrapped).padStart(3, '0'), x, y - 20, 12);
    }
    ctx.restore();
    this.line(-6, y + 10, 0, y + 2, 6, y + 10);
  }

  readouts(flight, ground) {
    const agl = Math.round((flight.position.y - ground) * 3.28084);
    this.text(`G ${flight.g.toFixed(1)}`, -422, 156, 14, 'left');
    this.text(`M ${(flight.speed / 335).toFixed(2)}`, -422, 176, 14, 'left');
    this.text(flight.throttle > BURNER ? `AB  ${Math.round(((flight.throttle - BURNER) / (1 - BURNER)) * 100)}` : `THR ${Math.round((flight.throttle / BURNER) * 100)}`, -422, 196, 14, 'left');
    if (flight.stalled) {
      this.ctx.save();
      this.ctx.fillStyle = WARN;
      this.text('STALL', 0, 92, 22);
      this.ctx.restore();
    }
    this.text(`AGL ${agl}`, 422, 156, 14, 'right');
    if (flight.auto) this.text('AUTO', 0, 208, 14);
    if (sinking(flight, ground) && Math.floor(performance.now() / 180) % 2) {
      this.ctx.save();
      this.ctx.fillStyle = WARN;
      this.text('PULL UP', 0, 120, 22);
      this.ctx.restore();
    }
  }
}
