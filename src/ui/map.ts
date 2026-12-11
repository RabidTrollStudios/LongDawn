// The stylized map of the nation: regions coloured by the chosen overlay, labelled, clickable.
// Drawing only; the map's geometry comes from the region data in the sim.
import { MAP_H, MAP_POINTS, MAP_W, REGIONS } from '../sim/regions';

export interface MapView {
  shades: readonly number[];
  labels: readonly string[];
  neutral: boolean;
  selected: number;
  hover: number;
  legend: string;
}

interface Fit {
  scale: number;
  x: number;
  y: number;
}

const PAD = 36;
const SEA = '#101722';
const BORDER = '#0b1018';
const SELECTED = '#ffd59a';
// Worse to better, and a neutral blue scale for values with no better direction.
const WORSE = [52, 66, 96];
const BETTER = [236, 164, 92];
const NEUTRAL_LO = [40, 56, 82];
const NEUTRAL_HI = [120, 160, 210];

function fit(w: number, h: number): Fit {
  const scale = Math.min((w - PAD * 2) / MAP_W, (h - PAD * 2) / MAP_H);
  return { scale, x: (w - MAP_W * scale) / 2, y: (h - MAP_H * scale) / 2 };
}

function mix(a: readonly number[], b: readonly number[], t: number): string {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

type Pt = readonly [number, number];

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

// A hand-drawn line from point a to point b: fixed at both ends, wavy between.
function wobble(a: number, b: number, amp: number): Pt[] {
  const [ax, ay] = MAP_POINTS[a];
  const [bx, by] = MAP_POINTS[b];
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(4, Math.round(len / 24));
  const pts: Pt[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const wave = 0.6 * Math.sin(t * 9.1 + a * 1.7 + b * 0.6) + 0.4 * Math.sin(t * 23.3 + a * 0.4 + b * 2.9);
    const off = amp * Math.sin(Math.PI * t) * wave;
    pts.push([ax + dx * t + nx * off, ay + dy * t + ny * off]);
  }
  return pts;
}

// Each region's outline in board units. Every edge is drawn from its lower-numbered point to its
// higher one, so both regions on a border trace the very same line; the coast wobbles more.
function buildShapes(): Pt[][] {
  const uses = new Map<string, number>();
  for (const r of REGIONS) {
    r.outline.forEach((p, i) => {
      const k = edgeKey(p, r.outline[(i + 1) % r.outline.length]);
      uses.set(k, (uses.get(k) ?? 0) + 1);
    });
  }
  return REGIONS.map((r) => {
    const out: Pt[] = [];
    r.outline.forEach((p, i) => {
      const q = r.outline[(i + 1) % r.outline.length];
      const pts = wobble(Math.min(p, q), Math.max(p, q), uses.get(edgeKey(p, q)) === 1 ? 16 : 7);
      out.push(...(p < q ? pts : pts.reverse()).slice(0, -1));
    });
    return out;
  });
}

const SHAPES = buildShapes();

function outlinePath(g: CanvasRenderingContext2D, f: Fit, region: number): void {
  g.beginPath();
  SHAPES[region].forEach(([x, y], i) => {
    const sx = f.x + x * f.scale;
    const sy = f.y + y * f.scale;
    if (i === 0) g.moveTo(sx, sy);
    else g.lineTo(sx, sy);
  });
  g.closePath();
}

// The average of a region's corners, in board units: where its label sits.
export function labelPoint(region: number): [number, number] {
  const pts = REGIONS[region].outline.map((p) => MAP_POINTS[p]);
  const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return [x, y];
}

// Label point in canvas pixels, for tests and tooltips.
export function regionScreenPoint(region: number, w: number, h: number): [number, number] {
  const f = fit(w, h);
  const [x, y] = labelPoint(region);
  return [f.x + x * f.scale, f.y + y * f.scale];
}

function inside(x: number, y: number, region: number): boolean {
  const pts = SHAPES[region];
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// The region under a canvas pixel, or -1 for the sea.
export function regionAt(px: number, py: number, w: number, h: number): number {
  const f = fit(w, h);
  const x = (px - f.x) / f.scale;
  const y = (py - f.y) / f.scale;
  for (let r = 0; r < REGIONS.length; r++) if (inside(x, y, r)) return r;
  return -1;
}

export function drawMap(g: CanvasRenderingContext2D, w: number, h: number, view: MapView): void {
  const f = fit(w, h);
  g.fillStyle = SEA;
  g.fillRect(0, 0, w, h);

  // A soft shore glow around the whole nation.
  g.save();
  g.shadowColor = 'rgba(120, 170, 220, 0.25)';
  g.shadowBlur = 24 * f.scale;
  g.fillStyle = '#1c2738';
  for (let r = 0; r < REGIONS.length; r++) {
    outlinePath(g, f, r);
    g.fill();
  }
  g.restore();

  for (let r = 0; r < REGIONS.length; r++) {
    const t = view.shades[r];
    outlinePath(g, f, r);
    g.fillStyle = view.neutral ? mix(NEUTRAL_LO, NEUTRAL_HI, t) : mix(WORSE, BETTER, t);
    g.fill();
    if (r === view.hover) {
      g.fillStyle = 'rgba(255, 255, 255, 0.10)';
      g.fill();
    }
    g.lineJoin = 'round';
    g.lineWidth = 2;
    g.strokeStyle = BORDER;
    g.stroke();
  }

  if (view.selected >= 0) {
    outlinePath(g, f, view.selected);
    g.lineWidth = 3;
    g.strokeStyle = SELECTED;
    g.stroke();
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let r = 0; r < REGIONS.length; r++) {
    const [x, y] = regionScreenPoint(r, w, h);
    g.font = '600 15px system-ui, sans-serif';
    g.fillStyle = 'rgba(8, 12, 18, 0.55)';
    g.fillText(REGIONS[r].name, x + 1, y - 8 + 1);
    g.fillStyle = '#f4efe6';
    g.fillText(REGIONS[r].name, x, y - 8);
    g.font = '13px system-ui, sans-serif';
    g.fillStyle = 'rgba(244, 239, 230, 0.85)';
    g.fillText(view.labels[r], x, y + 11);
  }

  drawLegend(g, h, view);
}

function drawLegend(g: CanvasRenderingContext2D, h: number, view: MapView): void {
  const x = 20;
  const y = h - 46;
  const bar = g.createLinearGradient(x, 0, x + 160, 0);
  bar.addColorStop(0, view.neutral ? mix(NEUTRAL_LO, NEUTRAL_HI, 0) : mix(WORSE, BETTER, 0));
  bar.addColorStop(1, view.neutral ? mix(NEUTRAL_LO, NEUTRAL_HI, 1) : mix(WORSE, BETTER, 1));
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = '600 13px system-ui, sans-serif';
  g.fillStyle = '#d9dde6';
  g.fillText(view.legend, x, y - 8);
  g.fillStyle = bar;
  g.fillRect(x, y, 160, 10);
  g.font = '12px system-ui, sans-serif';
  g.fillStyle = '#8a93a6';
  g.fillText(view.neutral ? 'fewer' : 'worse', x, y + 26);
  g.textAlign = 'right';
  g.fillText(view.neutral ? 'more' : 'better', x + 160, y + 26);
}
