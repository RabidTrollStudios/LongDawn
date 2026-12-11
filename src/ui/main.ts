// Page entry: runs the World on a fixed clock and draws the map and dashboard. Draws only; nothing feeds back into the sim.
import './style.css';
import { formatDate } from '../sim/clock';
import { advance, createWorld, hashWorld, isOver, step, type World } from '../sim/world';

const SPEEDS = [0, 1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];
// Real milliseconds per game week at 1x.
const MS_PER_TICK = 4000;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) >>> 0;
const world: World = createWorld(seed);
advance(world, Number(params.get('tick') ?? 0));
let speed: Speed = toSpeed(Number(params.get('speed') ?? 0));
let carry = 0;

function toSpeed(n: number): Speed {
  return (SPEEDS as readonly number[]).includes(n) ? (n as Speed) : 0;
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="map"]')!;
const dateEl = document.querySelector<HTMLElement>('[data-testid="date"]')!;
const speedButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-speed]')];

for (const b of speedButtons) {
  b.addEventListener('click', () => setSpeed(toSpeed(Number(b.dataset.speed))));
}
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') setSpeed(speed === 0 ? 1 : 0);
  else if (e.key >= '1' && e.key <= '3') setSpeed(SPEEDS[Number(e.key)]);
});

function setSpeed(s: Speed): void {
  speed = s;
  carry = 0;
  render();
}

function render(): void {
  dateEl.textContent = formatDate(world.tick);
  for (const b of speedButtons) b.classList.toggle('active', Number(b.dataset.speed) === speed);
  drawMap();
}

function drawMap(): void {
  const rect = canvas.getBoundingClientRect();
  if (canvas.width !== rect.width || canvas.height !== rect.height) {
    canvas.width = rect.width;
    canvas.height = rect.height;
  }
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1b2230';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#5d6b80';
  g.font = '16px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('The nation', canvas.width / 2, canvas.height / 2);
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
};

window.addEventListener('resize', render);
render();
requestAnimationFrame(frame);
