// What the map colours the regions by. Warm always means better; "none" is a neutral scale.
// Overlays with a range keep a fixed scale, so small differences look small; the rest stretch
// across the regions shown.
import { PLAYER } from '../sim/parties';
import type { Totals } from '../sim/stats';
import type { World } from '../sim/world';
import { fmtIndex, fmtPct, fmtPeople, fmtScore, fmtWage } from './format';

export interface Overlay {
  id: string;
  name: string;
  better: 'high' | 'low' | 'none';
  range?: readonly [number, number];
  value(t: Totals, world: World, region: number): number;
  format(v: number): string;
}

export const OVERLAYS: readonly Overlay[] = [
  { id: 'support', name: 'New Dawn', better: 'high', range: [0, 400], value: (_t, w, r) => w.politics.regionPoll[r][PLAYER], format: fmtPct },
  { id: 'mood', name: 'Mood', better: 'high', range: [250, 750], value: (t) => t.mood, format: fmtScore },
  { id: 'trust', name: 'Trust', better: 'high', range: [200, 700], value: (t) => t.trust, format: fmtScore },
  { id: 'jobless', name: 'Jobless', better: 'low', range: [0, 150], value: (t) => t.unemployment, format: fmtPct },
  { id: 'wage', name: 'Wages', better: 'high', value: (t) => t.wage, format: fmtWage },
  { id: 'housing', name: 'Rents', better: 'low', range: [800, 2000], value: (t) => t.housing, format: fmtIndex },
  { id: 'afford', name: 'Getting by', better: 'high', range: [600, 1000], value: (t) => t.afford, format: fmtPct },
  { id: 'safety', name: 'Safety', better: 'high', range: [400, 950], value: (t) => t.safety, format: fmtPct },
  { id: 'automation', name: 'Automation', better: 'none', range: [0, 600], value: (t) => t.automation, format: fmtPct },
  { id: 'population', name: 'People', better: 'none', value: (t) => t.population, format: fmtPeople },
];

export function overlayById(id: string | null): Overlay {
  return OVERLAYS.find((o) => o.id === id) ?? OVERLAYS[0];
}

// 0 (worst) to 1 (best) for each value, scaled across the regions shown.
export function shades(overlay: Overlay, values: readonly number[]): number[] {
  const [lo, hi] = overlay.range ?? [Math.min(...values), Math.max(...values)];
  return values.map((v) => {
    const t = hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0.5;
    return overlay.better === 'low' ? 1 - t : t;
  });
}
