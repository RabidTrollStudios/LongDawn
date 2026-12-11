// Page entry: runs the World on a fixed clock and draws the map and dashboard. Draws only; nothing feeds back into the sim.
import './style.css';
import { formatDate } from '../sim/clock';
import { regionIndex, REGIONS } from '../sim/regions';
import { nationTotals, regionTotals } from '../sim/stats';
import { POLICY_KEYS, type Policy } from '../sim/policy';
import { advance, createWorld, hashWorld, isOver, step, type World } from '../sim/world';
import { campaign, groom, mediaPush, pilotLaw, proposeLaw, repealByPlayer, respond, sway, type Outcome } from '../sim/actions';
import { ADVISOR_NAME } from '../sim/advisor';
import { autopilot } from '../sim/autopilot';
import { outputIndex } from '../sim/economy';
import { lawById } from '../sim/laws';
import { END_TABS, endingScreen, eventModal, type EndTab } from './lawsView';
import { perform, restore, type Save } from '../sim/journal';
import { deleteSave, importText, readSaves, saveTo, savesPanel, SLOTS, type Slot } from './saves';
import { Intro, introCard, setTips } from './intro';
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
let seed = Number(params.get('seed') ?? 1) >>> 0;
// Any policy lever can be set from the address for testing, e.g. ?pace=1500&dividend=100.
const policy: Partial<Policy> = {};
for (const k of POLICY_KEYS) {
  const v = params.get(k);
  if (v !== null && Number.isFinite(Number(v))) policy[k] = Math.floor(Number(v));
}
let world: World = createWorld(seed, policy);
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
const modalEl = document.querySelector<HTMLElement>('[data-testid="modal"]')!;
const headlineEl = document.querySelector<HTMLElement>('[data-testid="headline"]')!;
const autoEl = document.querySelector<HTMLButtonElement>('[data-testid="autopilot"]')!;
let auto = params.get('autopilot') === '1';
let waiting = false;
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
  const l = target.closest<HTMLButtonElement>('[data-law]');
  if (o) overlay = overlayById(o.dataset.overlay ?? null);
  else if (t) tab = toTab(t.dataset.tab ?? '');
  else if (a) toast(act(a));
  else if (l) toast(law(l));
  else return;
  render();
});

modalEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const r = target.closest<HTMLButtonElement>('[data-respond]');
  if (r) {
    toast(respond(world, Number(r.dataset.respond)));
    render();
  } else if (target.closest('[data-endtab]')) {
    const t = target.closest<HTMLElement>('[data-endtab]')!.dataset.endtab ?? '';
    endTab = (END_TABS as readonly string[]).includes(t) ? (t as EndTab) : 'story';
    render();
  } else if (target.closest('[data-new]')) {
    location.search = `?seed=${(seed % 999) + 1}`;
  } else {
    savesClick(target);
  }
});

const introEl = document.querySelector<HTMLElement>('[data-testid="intro-slot"]')!;
const intro = new Intro(world);
introEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-intro]');
  if (!b) return;
  const card = intro.current;
  if (b.dataset.intro === 'show' && card?.tab) tab = card.tab;
  if (b.dataset.intro === 'off') setTips(false);
  intro.dismiss();
  render();
});

// Shows the next intro card when one is due; a new card pauses the clock so it can be read.
function renderIntro(): void {
  if (intro.check(world)) speed = 0;
  const html = intro.current ? introCard(intro.current) : '';
  if (html !== introEl.dataset.html) {
    introEl.innerHTML = html;
    introEl.dataset.html = html;
  }
}

const savesEl = document.querySelector<HTMLButtonElement>('[data-testid="saves"]')!;
let savesOpen = false;
let endTab: EndTab = 'story';
savesEl.addEventListener('click', () => {
  savesOpen = !savesOpen;
  if (savesOpen) speed = 0;
  render();
});

function toSlot(s: string | undefined): Slot | null {
  return (SLOTS as readonly string[]).includes(s ?? '') ? (s as Slot) : null;
}

function savesClick(target: HTMLElement): void {
  const b = target.closest<HTMLButtonElement>('button');
  if (!b) return;
  const d = b.dataset;
  if (d.close) savesOpen = false;
  else if (toSlot(d.save)) {
    saveTo(toSlot(d.save)!, world);
    toast({ ok: true, message: `Saved to slot ${d.save}.` });
  } else if (toSlot(d.delete)) deleteSave(toSlot(d.delete)!);
  else if (toSlot(d.load)) {
    const entry = readSaves()[toSlot(d.load)!];
    if (entry) load(entry.save);
  } else if (d.import) {
    const text = modalEl.querySelector<HTMLTextAreaElement>('[data-testid="save-text"]')!.value;
    const save = importText(text);
    if (save) load(save);
    else toast({ ok: false, message: 'That text is not a saved game.' });
  } else return;
  modalEl.dataset.html = '';
  render();
}

// Replaces the running game with a saved one, rebuilt by replaying it.
function load(save: Save): void {
  const r = restore(save);
  if (!r.world) {
    toast({ ok: false, message: r.error ?? 'Could not load.' });
    return;
  }
  world = r.world;
  seed = world.seed;
  intro.reset(world);
  elections = world.politics.elections;
  speed = 0;
  savesOpen = false;
  toast({ ok: true, message: `Loaded year ${Math.floor(world.tick / 52) + 1} of seed ${seed}.` });
}

autoEl.addEventListener('click', () => {
  auto = !auto;
  render();
});

function law(b: HTMLButtonElement): Outcome {
  const id = b.dataset.id ?? '';
  if (b.dataset.law === 'propose') return proposeLaw(world, id);
  if (b.dataset.law === 'repeal') return repealByPlayer(world, id);
  if (b.dataset.law === 'pilot') return pilotLaw(world, id, Number(b.dataset.region));
  if (b.dataset.law === 'ask') {
    const o = perform(world, { t: world.tick, a: 'ask', law: id });
    return o.ok ? { ok: true, message: `${ADVISOR_NAME} has modelled ${lawById(id)?.name}.` } : o;
  }
  return { ok: false, message: 'Nothing to do.' };
}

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
  headlineEl.textContent =
    world.policy.measure === 1 ? `Wellbeing ${Math.round(nationTotals(world).mood / 10)}` : `Output ${Math.round(outputIndex(world.economy) / 10)}`;
  headlineEl.title = world.policy.measure === 1 ? 'The nation measures itself by wellbeing' : 'The nation measures itself by output (start = 100)';
  autoEl.classList.toggle('active', auto);
  renderModal();
  renderIntro();
  for (const b of speedButtons) b.classList.toggle('active', Number(b.dataset.speed) === speed);
  statusEl.textContent = `New Dawn · ${seats} seat${seats === 1 ? '' : 's'} · ${pol.government.includes(PLAYER) ? 'In government' : 'Opposition'} · Influence ${pol.influence} · Election in ${weeksToElection(world)}`;
  for (const b of speedButtons) b.classList.toggle('active', Number(b.dataset.speed) === speed);
  const scroll = dashboard.scrollTop;
  renderDashboard(dashboard, world, overlay, selected, tab);
  dashboard.scrollTop = scroll;
  drawNation();
}

// The modal shows the saved games when asked for, else the ending, else the crisis waiting on the cabinet.
function renderModal(): void {
  const html = savesOpen ? savesPanel(world) : world.verdict ? endingScreen(world, world.verdict, endTab) : eventModal(world);
  if (html !== modalEl.dataset.html) {
    modalEl.innerHTML = html;
    modalEl.dataset.html = html;
  }
  modalEl.hidden = html === '';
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
    while (carry >= MS_PER_TICK && !isOver(world) && !world.events.pending) {
      carry -= MS_PER_TICK;
      step(world);
      if (auto && world.tick % 4 === 0) autopilot(world);
      if (world.tick % 52 === 0) saveTo('auto', world);
      stepped = true;
    }
    if (world.events.pending && !auto && !waiting) {
      // The cabinet must answer before time moves on.
      waiting = true;
      speed = 0;
    }
    if (!world.events.pending) waiting = false;
    if (isOver(world)) speed = 0;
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
  intro: () => intro.current?.id ?? null,
  politics: () => ({ seats: [...world.politics.seats], government: [...world.politics.government], influence: world.politics.influence }),
  verdict: () => world.verdict,
  // Test moments: put New Dawn in sole charge, or put a crisis before the cabinet.
  takePower: () => {
    world.politics.seats = [120, 20, 20, 20, 20];
    world.politics.government = [PLAYER];
    world.politics.regionGov = world.politics.regionGov.map(() => PLAYER);
    render();
  },
  crisis: (event: number) => {
    world.events.pending = { event, tick: world.tick };
    render();
  },
  pending: () => world.events.pending,
  autopilot: () => auto,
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
