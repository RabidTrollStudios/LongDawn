// The population, held as groups: one cohort per region, sector and working-age band, plus
// each region's children and retirees. All counts are whole people; all rates are per mille.
import { createNeeds, type NeedsState } from './needs';
import { nextInt, type Rng } from './rng';
import type { RegionDef } from './regions';
import { SECTOR_COUNT, SECTORS } from './sectors';

export const BANDS = [
  { name: 'Young', ages: '18-29', years: 12, wage: 800, jobless: 1600 },
  { name: 'Prime', ages: '30-49', years: 20, wage: 1050, jobless: 800 },
  { name: 'Older', ages: '50-66', years: 17, wage: 1100, jobless: 1000 },
] as const;
export const BAND_COUNT = BANDS.length;
export const CHILD_YEARS = 18;
// Share of retirees who die each year, per mille.
export const RETIRED_DEATHS = 55;

export interface Cohort {
  people: number;
  employed: number;
  wage: number;
  mood: number;
  trust: number;
}

export interface RegionState {
  children: number;
  retired: number;
  retiredMood: number;
  retiredTrust: number;
  // Index with cohortIndex(sector, band).
  cohorts: Cohort[];
  // Per sector: the jobs there were at the start, and the share of that work automated (per mille).
  baseJobs: number[];
  adoption: number[];
  needs: NeedsState;
}

export function cohortIndex(sector: number, band: number): number {
  return sector * BAND_COUNT + band;
}

export function perMille(value: number, rate: number): number {
  return Math.floor((value * rate) / 1000);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// Splits a whole number across weights so the parts add up exactly; the remainder goes to the
// largest weights first (earliest wins a tie), so the split never depends on anything but the input.
export function split(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const parts = weights.map((w) => Math.floor((total * w) / sum));
  let left = total - parts.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => ({ w, i })).sort((a, b) => b.w - a.w || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) parts[order[k].i] += 1;
  return parts;
}

// Each seed varies the nation a little: population within 4%, joblessness within 1 point, trust within 3 points.
export function createRegion(def: RegionDef, rng: Rng): RegionState {
  const population = perMille(def.population, 960 + nextInt(rng, 81));
  const unemployment = Math.max(5, def.unemployment - 10 + nextInt(rng, 21));
  const trust = def.trust - 30 + nextInt(rng, 61);
  const ages = split(population, def.ageMix);
  const cohorts: Cohort[] = [];
  for (let s = 0; s < SECTOR_COUNT; s++) {
    for (let b = 0; b < BAND_COUNT; b++) {
      const people = perMille(ages[b + 1], def.sectorMix[s]);
      const jobless = clamp(perMille(perMille(unemployment, BANDS[b].jobless), SECTORS[s].jobless), 0, 1000);
      cohorts.push({
        people,
        employed: people - perMille(people, jobless),
        wage: perMille(perMille(SECTORS[s].wage, def.wageIndex), BANDS[b].wage),
        mood: 500,
        trust,
      });
    }
  }
  const baseJobs: number[] = [];
  for (let s = 0; s < SECTOR_COUNT; s++) {
    let jobs = 0;
    for (let b = 0; b < BAND_COUNT; b++) jobs += cohorts[cohortIndex(s, b)].employed;
    baseJobs.push(jobs);
  }
  const region: RegionState = {
    children: ages[0],
    retired: ages[4],
    retiredMood: 500,
    retiredTrust: trust,
    cohorts,
    baseJobs,
    adoption: baseJobs.map(() => 0),
    needs: undefined as unknown as NeedsState,
  };
  region.needs = createNeeds(region);
  return region;
}

export function workingAge(region: RegionState): number {
  let n = 0;
  for (const c of region.cohorts) n += c.people;
  return n;
}

export function populationOf(region: RegionState): number {
  return region.children + region.retired + workingAge(region);
}

// Weighted average of two whole-number values, rounded down.
export function blend(a: number, na: number, b: number, nb: number): number {
  return na + nb > 0 ? Math.floor((a * na + b * nb) / (na + nb)) : a;
}

// Moves a share of one cohort into the next band, taking the same share of its jobs.
function moveUp(from: Cohort, to: Cohort, count: number): void {
  if (count <= 0 || from.people <= 0) return;
  const jobs = Math.floor((count * from.employed) / from.people);
  to.mood = blend(to.mood, to.people, from.mood, count);
  to.trust = blend(to.trust, to.people, from.trust, count);
  from.people -= count;
  from.employed -= jobs;
  to.people += count;
  to.employed += jobs;
}

// One year of ageing: the oldest band retires first, so nobody moves twice in a year.
// Returns births minus deaths, so callers can check the books balance.
export function ageOneYear(region: RegionState, def: RegionDef): number {
  const before = populationOf(region);
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const older = region.cohorts[cohortIndex(s, 2)];
    const leaving = Math.floor(older.people / BANDS[2].years);
    if (leaving > 0) {
      const jobs = Math.floor((leaving * older.employed) / older.people);
      region.retiredMood = blend(region.retiredMood, region.retired, older.mood, leaving);
      region.retiredTrust = blend(region.retiredTrust, region.retired, older.trust, leaving);
      older.people -= leaving;
      older.employed -= jobs;
      region.retired += leaving;
    }
    for (let b = BAND_COUNT - 2; b >= 0; b--) {
      const from = region.cohorts[cohortIndex(s, b)];
      moveUp(from, region.cohorts[cohortIndex(s, b + 1)], Math.floor(from.people / BANDS[b].years));
    }
  }
  const deaths = perMille(region.retired, RETIRED_DEATHS);
  region.retired -= deaths;
  const births = perMille(before, def.birthRate);
  const grown = Math.floor(region.children / CHILD_YEARS);
  region.children += births - grown;
  const entrants = split(grown, def.sectorMix);
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const young = region.cohorts[cohortIndex(s, 0)];
    const n = entrants[s];
    if (n <= 0) continue;
    // Newcomers find work at the rate their sector's young already do.
    const hired = young.people > 0 ? Math.floor((n * young.employed) / young.people) : n;
    young.mood = blend(young.mood, young.people, 500, n);
    young.trust = blend(young.trust, young.people, 500, n);
    young.people += n;
    young.employed += hired;
  }
  return births - deaths;
}
