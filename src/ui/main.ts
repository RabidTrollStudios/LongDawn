// Page entry: runs the World on a fixed clock and draws the map and dashboard. Draws only; nothing feeds back into the sim.
import './style.css';
import { formatDate } from '../sim/clock';
import { regionIndex, REGIONS } from '../sim/regions';
import { nationTotals, regionTotals } from '../sim/stats';
import { POLICY_KEYS, type Policy } from '../sim/policy';
import { advance, createWorld, hashWorld, isOver, step, type World } from '../sim/world';
import { renderDashboard, TABS, type Tab } from './dashboard';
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
  if (o) overlay = overlayById(o.dataset.overlay ?? null);
  else if (t) tab = toTab(t.dataset.tab ?? '');
  else return;
  render();
});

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
  const values = world.regions.map((r) => overlay.value(regionTotals(r)));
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
