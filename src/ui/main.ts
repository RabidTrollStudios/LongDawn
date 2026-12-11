// Page entry: runs the World on a fixed clock and draws the map and dashboard. Draws only; nothing feeds back into the sim.
import './style.css';
import { formatDate } from '../sim/clock';
import { regionIndex, REGIONS } from '../sim/regions';
import { nationTotals, regionTotals } from '../sim/stats';
import { POLICY_KEYS, type Policy } from '../sim/policy';
import { advance, createWorld, hashWorld, isOver, step, type World } from '../sim/world';
import { campaign, groom, mediaPush, sway, type Outcome } from '../sim/actions';
import { PLAYER } from '../sim/parties';
import { renderDashboard, TABS, type Tab } from './dashboard';
import { weeksToElection } from './politicsView';
import { drawMap, regionAt, regionScreenPoint } from './map';
import { overlayById, shades, type Overlay } from './overlays';

const SPEEDS = [0, 1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];
// Real milliseconds per game week at 1x.
const MS_PER_TICK = 4000;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) >>> 0;
// Any policy lever can be set from the address for testing, e.g. ?pace=1500&dividend=100.
const policy: Partial<Policy> = {};
for (const k of POLICY_KEYS) {
  const v = params.get(k);
  if (v !== null && Number.isFinite(Number(v))) policy[k] = Math.floor(Number(v));
}
const world: World = createWorld(seed, policy);
advance(world, Number(params.get('tick') ?? 0));
let speed: Speed = toSpeed(Number(params.get('speed') ?? 0));
let overlay: Overlay = overlayById(params.get('overlay'));
let selected = regionIndex(params.get('select') ?? '');
let tab: Tab = toTab(params.get('tab') ?? (selected >= 0 ? 'region' : 'nation'));
let hover = -1;
let carry = 0;

function toTab(t: string): Tab {
  return (TABS as readonly string[]).includes(t) ? (t as Tab) : 'nation';
}

function toSpeed(n: number): Speed {
  return (SPEEDS as readonly number[]).includes(n) ? (n as Speed) : 0;
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="map"]')!;
const dateEl = document.querySelector<HTMLElement>('[data-testid="date"]')!;
const statusEl = document.querySelector<HTMLElement>('[data-testid="party-status"]')!;
const toastEl = document.querySelector<HTMLElement>('[data-testid="toast"]')!;
let toastTimer = 0;
let elections = world.politics.elections;
const dashboard = document.querySelector<HTMLElement>('[data-testid="dashboard"]')!;
const speedButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-speed]')];

for (const b of speedButtons) {
  b.addEventListener('click', () => setSpeed(toSpeed(Number(b.dataset.speed))));
}
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    setSpeed(speed === 0 ? 1 : 0);
  } else if (e.key >= '1' && e.key <= '3') setSpeed(SPEEDS[Number(e.key)]);
  else if (e.key === 'Escape') select(-1);
});

dashboard.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const o = target.closest<HTMLButtonElement>('[data-overlay]');
  const t = target.closest<HTMLButtonElement>('[data-tab]');
  const a = target.closest<HTMLButtonElement>('[data-action]');
  if (o) overlay = overlayById(o.dataset.overlay ?? null);
  else if (t) tab = toTab(t.dataset.tab ?? '');
  else if (a) toast(act(a));
  else return;
  render();
});

// Runs a player action from a dashboard button. Actions change the world only between weeks.
function act(b: HTMLButtonElement): Outcome {
  const d = b.dataset;
  if (d.action === 'campaign') return campaign(world, Number(d.region));
  if (d.action === 'media') return mediaPush(world);
  if (d.action === 'groom') return groom(world, Number(d.id));
  if (d.action === 'sway') return sway(world, Number(d.party));
  return { ok: false, message: 'Nothing to do.' };
}

function toast(o: Outcome): void {
  toastEl.textContent = o.message;
  toastEl.classList.toggle('bad', !o.ok);
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 3000);
}

function canvasPoint(e: MouseEvent): [number, number] {
  const rect = canvas.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

canvas.addEventListener('mousemove', (e) => {
  const [x, y] = canvasPoint(e);
  const r = regionAt(x, y, canvas.width, canvas.height);
  if (r !== hover) {
    hover = r;
    canvas.style.cursor = r >= 0 ? 'pointer' : 'default';
    drawNation();
  }
});
canvas.addEventListener('mouseleave', () => {
  hover = -1;
  drawNation();
});
canvas.addEventListener('click', (e) => {
  const [x, y] = canvasPoint(e);
  select(regionAt(x, y, canvas.width, canvas.height));
});

function select(r: number): void {
  selected = r;
  if (r >= 0) tab = 'region';
  else if (tab === 'region') tab = 'nation';
  render();
}

function setSpeed(s: Speed): void {
  speed = s;
  carry = 0;
  render();
}

function render(): void {
  dateEl.textContent = formatDate(world.tick);
  const pol = world.politics;
  const seats = pol.seats[PLAYER];
  statusEl.textContent = `New Dawn · ${seats} seat${seats === 1 ? '' : 's'} · ${pol.government.includes(PLAYER) ? 'In government' : 'Opposition'} · Influence ${pol.influence} · Election in ${weeksToElection(world)}`;
  for (const b of speedButtons) b.classList.toggle('active', Number(b.dataset.speed) === speed);
  const scroll = dashboard.scrollTop;
  renderDashboard(dashboard, world, overlay, selected, tab);
  dashboard.scrollTop = scroll;
  drawNation();
}

function drawNation(): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const values = world.regions.map((r, i) => overlay.value(regionTotals(r), world, i));
  drawMap(canvas.getContext('2d')!, w, h, {
    shades: shades(overlay, values),
    labels: values.map((v) => overlay.format(v)),
    neutral: overlay.better === 'none',
    selected,
    hover,
    legend: overlay.name,
  });
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.max(0, now - last);
  last = now;
  if (speed > 0 && !isOver(world)) {
    carry += dt * speed;
    let stepped = false;
    while (carry >= MS_PER_TICK && !isOver(world)) {
      carry -= MS_PER_TICK;
      step(world);
      stepped = true;
    }
    if (world.politics.elections !== elections) {
      // Pause on election night, so the result can be read.
      elections = world.politics.elections;
      speed = 0;
      tab = 'politics';
    }
    if (stepped) render();
  }
  requestAnimationFrame(frame);
}

// Test and debug hook: read state without poking at the canvas.
(window as unknown as { longDawn: object }).longDawn = {
  tick: () => world.tick,
  hash: () => hashWorld(world),
  speed: () => speed,
  overlay: () => overlay.id,
  tab: () => tab,
  politics: () => ({ seats: [...world.politics.seats], government: [...world.politics.government], influence: world.politics.influence }),
  setInfluence: (n: number) => {
    world.politics.influence = n;
    render();
  },
  economy: () => ({ ...world.economy }),
  policy: () => ({ ...world.policy }),
  selected: () => (selected >= 0 ? REGIONS[selected].id : null),
  nation: () => nationTotals(world),
  region: (id: string) => regionTotals(world.regions[regionIndex(id)]),
  // Where a region's label sits, in page pixels, so tests can click it.
  regionPoint: (id: string) => {
    const rect = canvas.getBoundingClientRect();
    const [x, y] = regionScreenPoint(regionIndex(id), canvas.width, canvas.height);
    return { x: rect.left + x, y: rect.top + y };
  },
};

window.addEventListener('resize', render);
render();
requestAnimationFrame(frame);
