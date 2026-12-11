// Small trend charts drawn as inline SVG from the sim's history.
import { WEEKS_PER_YEAR } from '../sim/clock';
import type { History, Sample } from '../sim/history';
import { REGIONS } from '../sim/regions';
import { fmtIndex, fmtPct, fmtScore } from './format';

export interface Trend {
  id: string;
  name: string;
  colour: string;
  // Fixed vertical scale, so lines can be compared run to run.
  lo: number;
  hi: number;
  value(s: Sample): number;
  format(v: number): string;
}

export const TRENDS: readonly Trend[] = [
  { id: 'capability', name: 'Machine capability', colour: '#9fc3ea', lo: 0, hi: 1_000_000, value: (s) => s.capability, format: (v) => `${Math.round(v / 10_000)}%` },
  { id: 'jobless', name: 'Jobless', colour: '#e07a6a', lo: 0, hi: 600, value: (s) => s.jobless, format: fmtPct },
  { id: 'labour', name: "Workers' share of output", colour: '#9bd1a5', lo: 0, hi: 1000, value: (s) => s.labourShare, format: fmtPct },
  { id: 'owners', name: 'Wealth held by owners', colour: '#c9a0dc', lo: 0, hi: 1000, value: (s) => s.ownerShare, format: fmtPct },
  { id: 'prices', name: 'Prices (start = 100)', colour: '#e8c46a', lo: 400, hi: 1200, value: (s) => s.priceLevel, format: fmtIndex },
  { id: 'housing', name: 'Rents (start = 100)', colour: '#e39b5b', lo: 500, hi: 2500, value: (s) => s.housing, format: fmtIndex },
  { id: 'afford', name: 'Needs incomes cover', colour: '#b5d99c', lo: 0, hi: 1000, value: (s) => s.afford, format: fmtPct },
  { id: 'safety', name: 'Safety', colour: '#a8b8d0', lo: 0, hi: 1000, value: (s) => s.safety, format: fmtPct },
  { id: 'support', name: 'New Dawn in the polls', colour: '#f2a65a', lo: 0, hi: 500, value: (s) => s.support, format: fmtPct },
  { id: 'mood', name: 'Mood', colour: '#f2a65a', lo: 0, hi: 1000, value: (s) => s.mood, format: fmtScore },
  { id: 'trust', name: 'Trust', colour: '#7fb3d5', lo: 0, hi: 1000, value: (s) => s.trust, format: fmtScore },
];

const W = 288;
const H = 34;
// The x axis always spans the whole generation, so the line grows from left to right as years pass.
const SPAN_WEEKS = 40 * WEEKS_PER_YEAR;

function y(v: number, lo: number, hi: number): string {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return (H - 2 - t * (H - 4)).toFixed(1);
}

export function sparkline(history: History, trend: Trend): string {
  const pts = history.map((s) => `${((s.tick / SPAN_WEEKS) * W).toFixed(1)},${y(trend.value(s), trend.lo, trend.hi)}`).join(' ');
  const now = history[history.length - 1];
  const x = ((now.tick / SPAN_WEEKS) * W).toFixed(1);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-testid="trend-${trend.id}">
    <rect x="0" y="0" width="${W}" height="${H}" rx="3" class="spark-bg"/>
    <polyline points="${pts}" fill="none" stroke="${trend.colour}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="${x}" cy="${y(trend.value(now), trend.lo, trend.hi)}" r="2.4" fill="${trend.colour}"/>
  </svg>`;
}

const REGION_COLOURS = ['#9fc3ea', '#e8c46a', '#e07a6a', '#7fb3d5', '#c9a0dc', '#a8b8d0', '#9bd1a5'];

// Mood in each region over the generation, one small chart each.
export function regionTrends(history: History): string {
  return REGIONS.map((r, i) => {
    const t: Trend = { id: `mood-${r.id}`, name: r.name, colour: REGION_COLOURS[i], lo: 0, hi: 1000, value: (s) => s.regionMood[i] ?? 0, format: fmtScore };
    const now = history[history.length - 1];
    return `<div class="trend"><div class="row"><span>${r.name}</span><b>${t.format(t.value(now))}</b></div>${sparkline(history, t)}</div>`;
  }).join('');
}

export function trendsBlock(history: History): string {
  const now = history[history.length - 1];
  return TRENDS.map(
    (t) => `<div class="trend"><div class="row"><span>${t.name}</span><b>${t.format(t.value(now))}</b></div>${sparkline(history, t)}</div>`,
  ).join('');
}
