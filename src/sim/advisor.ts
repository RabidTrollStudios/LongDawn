// The national advisor: a machine that forecasts what a law would do by running the nation forward
// four years with and without it. It is useful, and not always right: its forecasts carry error that
// shrinks as its track record and public oversight grow, and without oversight it quietly leans
// toward faster automation. Advice never changes the simulation; only what the player reads.
import { WEEKS_PER_YEAR } from './clock';
import { debtRatio } from './economy';
import { enact, lawState } from './legislation';
import { lawById, lawIndex } from './laws';
import { clamp } from './people';
import { makeRng, nextInt } from './rng';
import { nationTotals } from './stats';
import { advance, type World } from './world';

export const ADVISOR_NAME = 'Meridian';
export const FORECAST_WEEKS = 4 * WEEKS_PER_YEAR;
export const START_RELIABILITY = 550;

export interface Forecast {
  law: string;
  tick: number;
  // Predicted differences after four years, with the law against without: mood and trust in points
  // of 1000, joblessness and debt in per mille.
  mood: number;
  trust: number;
  jobless: number;
  debt: number;
  // How sure the advisor says it is, per mille.
  confidence: number;
}

export interface Prediction {
  law: string;
  tick: number;
  moodFrom: number;
  predicted: number;
  checked: boolean;
}

export interface AdvisorState {
  reliability: number;
  hits: number;
  misses: number;
  predictions: Prediction[];
  forecasts: Forecast[];
}

export function startAdvisor(): AdvisorState {
  return { reliability: START_RELIABILITY, hits: 0, misses: 0, predictions: [], forecasts: [] };
}

function quietCopy(world: World): World {
  const copy = structuredClone({ ...world, history: [], news: [], journal: [] }) as World;
  copy.events.pending = null;
  return copy;
}

function outlook(w: World): { mood: number; trust: number; jobless: number; debt: number } {
  const t = nationTotals(w);
  return { mood: t.mood, trust: t.trust, jobless: t.unemployment, debt: debtRatio(w.economy) };
}

// What the advisor's error and lean would be for this law right now.
function skew(world: World, law: string, reliability: number): { error: number; lean: number } {
  const rng = makeRng((world.seed * 7919 + world.tick * 131 + lawIndex(law) * 17) >>> 0);
  const spread = Math.floor((1000 - reliability) / 8);
  const error = nextInt(rng, spread * 2 + 1) - spread;
  const def = lawById(law);
  const lean = def ? Math.floor((def.position[1] * (1000 - world.policy.oversight)) / 20000) : 0;
  return { error, lean };
}

export function forecast(world: World, law: string): Forecast | null {
  const def = lawById(law);
  if (!def || lawState(world.legislation, law)) return null;
  const without = quietCopy(world);
  const withLaw = quietCopy(world);
  enact(withLaw.legislation, def, withLaw.tick, nationTotals(withLaw).mood);
  advance(without, FORECAST_WEEKS);
  advance(withLaw, FORECAST_WEEKS);
  const a = outlook(withLaw);
  const b = outlook(without);
  const reliability = Math.min(world.advisor.reliability, 400 + Math.floor(world.policy.oversight / 2));
  const { error, lean } = skew(world, law, reliability);
  const f: Forecast = {
    law,
    tick: world.tick,
    mood: a.mood - b.mood + error + lean,
    trust: a.trust - b.trust + Math.trunc(error / 2),
    jobless: a.jobless - b.jobless,
    debt: a.debt - b.debt,
    confidence: reliability,
  };
  world.advisor.forecasts = [...world.advisor.forecasts.filter((x) => x.law !== law), f];
  return f;
}

export function latestForecast(world: World, law: string): Forecast | undefined {
  return world.advisor.forecasts.find((f) => f.law === law);
}

// When a law the advisor forecast is passed, it stakes its record on the forecast.
export function stake(world: World, law: string): void {
  const f = latestForecast(world, law);
  if (!f) return;
  world.advisor.predictions.push({ law, tick: world.tick, moodFrom: nationTotals(world).mood, predicted: f.mood, checked: false });
}

// Four years on, each staked forecast is checked against how mood actually moved. Returns the checked ones.
export function checkPredictions(world: World): { prediction: Prediction; hit: boolean }[] {
  const out: { prediction: Prediction; hit: boolean }[] = [];
  const mood = nationTotals(world).mood;
  for (const p of world.advisor.predictions) {
    if (p.checked || world.tick - p.tick < FORECAST_WEEKS) continue;
    p.checked = true;
    const actual = mood - p.moodFrom;
    const hit = Math.abs(actual - p.predicted) <= 40 || Math.sign(actual) === Math.sign(p.predicted);
    const a = world.advisor;
    a.reliability = clamp(a.reliability + (hit ? 50 : -60), 200, 950);
    if (hit) a.hits += 1;
    else a.misses += 1;
    out.push({ prediction: p, hit });
  }
  return out;
}
