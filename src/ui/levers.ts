// What each policy lever is called on screen, and how to show its value, so a law can say in plain
// words what it changes.
import type { LawDef } from '../sim/laws';
import type { Policy } from '../sim/policy';
import { REGIONS } from '../sim/regions';
import { fmtPct } from './format';

type Show = (v: number) => string;
const pct: Show = (v) => fmtPct(v);
const weekly: Show = (v) => `${v}/wk`;
const times: Show = (v) => `${(v / 1000).toFixed(1)}x`;

const LEVERS: Record<keyof Policy, { name: string; show: Show }> = {
  pace: { name: 'automation pace', show: times },
  incomeTax: { name: 'income tax', show: pct },
  capitalTax: { name: 'tax on profits', show: pct },
  benefit: { name: 'jobless benefit', show: weekly },
  pension: { name: 'pension', show: weekly },
  minWage: { name: 'minimum wage', show: weekly },
  retraining: { name: 'retraining', show: times },
  fundShare: { name: 'profits to the fund', show: pct },
  dividend: { name: 'dividend', show: weekly },
  fundToBudget: { name: 'fund income to services', show: pct },
  freeFood: { name: 'free food', show: pct },
  freeHousing: { name: 'free housing', show: pct },
  freeHealth: { name: 'free health care', show: pct },
  freeEnergy: { name: 'free energy', show: pct },
  freeTransit: { name: 'free transit', show: pct },
  housingBuild: { name: 'public homes a year', show: (v) => `${(v / 10).toFixed(1)}% more` },
  policing: { name: 'policing', show: weekly },
  ubi: { name: 'basic income', show: weekly },
  workweek: { name: 'working week', show: (v) => `${(v / 200).toFixed(1)} days` },
  purpose: { name: 'purpose programmes', show: pct },
  oversight: { name: 'oversight', show: pct },
  measure: { name: 'nation measured by', show: (v) => (v === 1 ? 'wellbeing' : 'output') },
  wealthTax: { name: 'wealth tax', show: (v) => `${(v / 10).toFixed(1)}% a year` },
  landTax: { name: 'land tax', show: pct },
  jobGuarantee: { name: 'job guarantee', show: pct },
  codetermination: { name: 'workers on boards', show: pct },
  voice: { name: 'public voice', show: pct },
  healthBuild: { name: 'health building', show: pct },
  transitBuild: { name: 'transit building', show: pct },
  gridBuild: { name: 'clean grid', show: (v) => `${(v / 10).toFixed(1)}% cheaper a year` },
  ruralAid: { name: 'rural aid', show: weekly },
};

// "Sets tax on profits to 32.0%; adds 2.0% a year to wealth tax", and where, for a regional law.
export function lawEffects(def: LawDef): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(def.set)) {
    const l = LEVERS[k as keyof Policy];
    parts.push(`${l.name} ${l.show(v)}`);
  }
  for (const [k, v] of Object.entries(def.add ?? {})) {
    const l = LEVERS[k as keyof Policy];
    parts.push(`${l.name} ${v > 0 ? '+' : ''}${l.show(v)}`);
  }
  const where = def.region ? ` (${REGIONS.find((r) => r.id === def.region)?.name} only)` : '';
  return parts.length ? `${parts.join('; ')}${where}` : '';
}
