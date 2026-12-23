import { SUN_NAME, SUNS, TILE } from './config.js';
import { LOADOUTS } from './combat.js';
import { MISSIONS } from './missions.js';
import { LIVERIES } from './progress.js';

const KEYS = [
  ['Mouse', 'Click the view, then point where to fly'],
  ['W A S D', 'Stick: push, roll left, pull, roll right'],
  ['Shift / X', 'Throttle up / down, then air brake'],
  ['Q E', 'Rudder'],
  ['Left button / Space', 'Gun'],
  ['F, G, T', 'Missile, flares, next target'],
  ['Z, Tab', 'Watch the target, look back'],
  ['Right button', 'Look around'],
  ['K', 'Autopilot on or off'],
  ['C, H, M', 'Camera, HUD, sound'],
  ['V, B, O', 'Weather (free flight), motion blur, record'],
  ['P / Esc', 'Pause'],
  ['Gamepad', 'Left stick fly, triggers throttle, bumpers rudder, A gun, X missile, B flares, Y target'],
];
const MEDAL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const MAP = 480;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function el(tag, props = {}, ...children) {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(data ?? {})) node.setAttribute(k, v);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

/** Start screen, briefing, pause and result. */
export class Menu {
  constructor(root, { progress, photo, actions }) {
    Object.assign(this, { root, progress, photo, actions });
  }

  hide() {
    this.root.hidden = true;
  }

  show(...content) {
    this.root.replaceChildren(...content.filter(Boolean), el('footer', {}, 'Terrain and aerial photos © swisstopo. Buildings, roads and cable cars © OpenStreetMap contributors.'));
    this.root.hidden = false;
    this.root.scrollTop = 0;
    this.root.querySelector('button.main')?.focus({ preventScroll: true });
  }

  button(label, onclick, props = {}) {
    return el('button', { type: 'button', onclick, ...props }, label);
  }

  home() {
    const next = MISSIONS.findIndex((m, i) => this.progress.open(i) && !this.progress.medal(m.id));
    const list = el('ul', { className: 'missions' }, ...MISSIONS.map((m, i) => el('li', {}, this.entry(m, i))));
    this.show(
      el('h1', {}, 'Ridge Runner'),
      el('div', { className: 'row' },
        next >= 0 ? this.button(next ? 'Continue campaign' : 'Start campaign', () => this.actions.brief(next), { className: 'main' }) : null,
        this.button('Free flight', () => this.free(), next < 0 ? { className: 'main' } : {}),
        this.button('Controls', () => this.controls(() => this.home()))),
      el('section', {}, el('h3', {}, `Campaign, ${this.progress.won} of ${MISSIONS.length} missions won`), list),
    );
  }

  entry(m, i) {
    const medal = this.progress.medal(m.id);
    const open = this.progress.open(i);
    const state = open ? 'Open' : 'Locked';
    const row = this.button('', () => this.actions.brief(i), { disabled: !open, title: open ? '' : 'Win the mission before this one' });
    row.replaceChildren(
      el('span', { className: 'dim' }, String(i + 1)),
      el('span', {}, m.title, el('small', {}, m.place)),
      el('span', { className: medal ?? 'dim' }, MEDAL[medal] ?? state),
    );
    return row;
  }

  free() {
    this.show(
      el('h2', {}, 'Free flight'),
      el('p', {}, 'Endless waves of fighters over the Bernese Alps. Each wave is larger and better than the last.'),
      el('section', {}, el('h3', {}, 'Time of day'), el('div', { className: 'row' }, ...Object.entries(SUNS).map(([id, { label }]) =>
        this.button(label, () => this.actions.sun(id), { data: { 'aria-pressed': id === SUN_NAME } })))),
      this.hangar(null, () => this.free()),
      this.launch('Fly', () => this.actions.free()),
    );
  }

  brief(index) {
    const m = MISSIONS[index];
    this.show(
      el('div', {}, el('h2', {}, `${index + 1}. ${m.title}`), el('div', { className: 'dim' }, `${m.place}, ${SUNS[m.sun].label.toLowerCase()}`)),
      el('p', {}, m.brief),
      this.map(m),
      el('dl', {}, el('dt', {}, 'New'), el('dd', {}, m.learn), el('dt', {}, 'Time for gold'), el('dd', {}, clock(m.par))),
      this.hangar(m, () => this.brief(index)),
      this.launch('Take off', () => this.actions.mission(index)),
    );
  }

  launch(label, go) {
    return el('div', { className: 'row launch' }, this.button(label, go, { className: 'main' }), this.button('Back', () => this.actions.home()));
  }

  hangar(plan, redraw) {
    const { progress } = this;
    const options = progress.loadouts(plan);
    const wish = options.find((o) => o.id === progress.data.loadout && o.open);
    this.loadout = plan?.loadout && !LOADOUTS[wish?.id]?.agm ? plan.loadout : wish?.id ?? 'fighter';
    const loads = options.map(({ id, open, how }) => {
      const { label, aam, agm } = LOADOUTS[id];
      return this.button(`${label}: ${aam} air, ${agm} ground${open ? '' : ` (${how})`}`, () => {
        progress.set({ loadout: id });
        redraw();
      }, { disabled: !open || Boolean(plan?.loadout && !agm), data: { 'aria-pressed': id === this.loadout } });
    });
    const paints = LIVERIES.map(({ label, needs, how }, i) => this.button(needs(progress) ? label : `${label} (${how})`, () => {
      progress.set({ livery: i });
      this.actions.livery(i);
      redraw();
    }, { disabled: !needs(progress), data: { 'aria-pressed': i === progress.data.livery } }));
    return el('section', {}, el('h3', {}, 'Weapons'), el('div', { className: 'row' }, ...loads), el('h3', { style: 'margin-top:14px' }, 'Paint'), el('div', { className: 'row' }, ...paints));
  }

  /** Part of the aerial photo with the route of the mission. */
  map(m) {
    const canvas = el('canvas', { width: MAP * 2, height: MAP });
    const ctx = canvas.getContext('2d');
    const route = m.steps.flatMap(({ start, goal }) => [start?.at, ...(goal.gates ?? []), goal.reach]).filter(Boolean);
    const xs = route.map((p) => p[0]);
    const zs = route.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const span = Math.max((Math.max(...xs) - Math.min(...xs)) / 2, Math.max(...zs) - Math.min(...zs), 4500) * 1.35;
    const image = this.photo;
    // The landscape repeats, so the photo does too.
    const size = (TILE / span) * MAP;
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) ctx.drawImage(image, (dx * TILE - cx) / span * MAP + MAP, (dz * TILE - cz) / span * MAP + MAP / 2, size, size);
    ctx.fillStyle = '#0b0f1440';
    ctx.fillRect(0, 0, MAP * 2, MAP);
    const at = ([x, z]) => [((x - cx) / span + 1) * MAP, ((z - cz) / span + 0.5) * MAP];
    ctx.strokeStyle = '#ffc45c';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    for (const p of route) ctx.lineTo(...at(p));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 20px ui-monospace, Menlo, monospace';
    route.forEach((p, i) => {
      const [x, y] = at(p);
      ctx.fillStyle = i ? '#ffc45c' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, i ? 7 : 10, 0, Math.PI * 2);
      ctx.fill();
      if (!i) ctx.fillText('START', x + 16, y + 7);
    });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Map of the route near ${m.place}`);
    return canvas;
  }

  controls(back) {
    this.show(el('h2', {}, 'Controls'), el('dl', {}, ...KEYS.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])), el('div', { className: 'row' }, this.button('Back', back, { className: 'main' })));
  }

  pause(inMission) {
    this.show(
      el('h2', {}, 'Paused'),
      el('div', { className: 'row' },
        this.button('Resume', () => this.actions.resume(), { className: 'main' }),
        inMission ? this.button('Restart from checkpoint', () => this.actions.retry()) : null,
        this.button('Controls', () => this.controls(() => this.pause(inMission))),
        this.button('Leave', () => this.actions.home())),
    );
  }

  debrief(index, { medal, score, time, kills, retries }, better) {
    const more = index + 1 < MISSIONS.length;
    this.show(
      el('div', {}, el('h2', {}, `${MISSIONS[index].title}: mission complete`), el('div', { className: medal }, `${MEDAL[medal]} medal${better ? '' : ', your best result stays'}`)),
      el('dl', {}, el('dt', {}, 'Score'), el('dd', {}, `${score} of 100`), el('dt', {}, 'Time'), el('dd', {}, `${clock(time)} (gold time ${clock(MISSIONS[index].par)})`), el('dt', {}, 'Destroyed'), el('dd', {}, String(kills)), el('dt', {}, 'Retries'), el('dd', {}, String(retries))),
      more ? null : el('p', {}, 'The valleys are quiet again. You won the campaign.'),
      el('div', { className: 'row' },
        more ? this.button('Next mission', () => this.actions.brief(index + 1), { className: 'main' }) : null,
        this.button('Fly again', () => this.actions.brief(index), more ? {} : { className: 'main' }),
        this.button('Menu', () => this.actions.home())),
    );
  }
}
