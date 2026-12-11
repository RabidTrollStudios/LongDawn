// The labour market: how many jobs each sector offers, who is hired and let go, who retrains, and wages.
import { WEEKS_PER_YEAR } from './clock';
import { BAND_COUNT, blend, clamp, cohortIndex, split, type Cohort, type RegionState } from './people';
import type { Policy } from './policy';
import { SECTOR_COUNT, SECTORS } from './sectors';

// Employment closes 1/8 of its gap to the jobs on offer each week.
const HIRING_PACE = 8;
// Who gets hired first among the jobless, per band (young, prime, older).
const HIRE_WEIGHT = [1500, 1000, 600] as const;
// Share of the jobless who retrain into a hiring sector each year, per band, per mille.
const RETRAIN_RATE = [250, 120, 40] as const;
// Wages are reset every quarter.
export const WAGE_WEEKS = 13;
// Joblessness at which a sector's wages hold steady, per mille; and the most they move in a year.
const STEADY_JOBLESS = 50;
const WAGE_STEP_MAX = 60;

// Growth in what people want levels off: a richer nation wants more care and teaching, not endlessly more.
// The most demand can grow, per mille, and the output growth at which it is halfway there.
const DEMAND_MAX = 600;
const DEMAND_HALF = 1500;

// How much the need for a sector's work has grown with the economy, per mille (1000 = as at the start).
export function demandIndex(sector: number, outputIndex: number): number {
  const growth = outputIndex - 1000;
  const felt = growth > 0 ? Math.floor((growth * DEMAND_MAX) / (growth + DEMAND_HALF)) : growth;
  return Math.max(200, 1000 + Math.floor((SECTORS[sector].demand * felt) / 1000));
}

// A shorter working week shares the same work among more people.
export function jobsOnOffer(region: RegionState, sector: number, outputIndex: number, workweek = 1000): number {
  const human = 1000 - region.adoption[sector];
  const jobs = Math.floor((Math.floor((region.baseJobs[sector] * human) / 1000) * demandIndex(sector, outputIndex)) / 1000);
  return Math.floor((jobs * 1000) / Math.max(500, workweek));
}

function sectorCohorts(region: RegionState, sector: number): Cohort[] {
  const out: Cohort[] = [];
  for (let b = 0; b < BAND_COUNT; b++) out.push(region.cohorts[cohortIndex(sector, b)]);
  return out;
}

// Moves employment a step toward the jobs on offer: lay-offs fall on every band alike, hiring favours the young.
export function adjustEmployment(region: RegionState, outputIndex: number, workweek = 1000): void {
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const cs = sectorCohorts(region, s);
    const employed = cs.reduce((a, c) => a + c.employed, 0);
    const gap = jobsOnOffer(region, s, outputIndex, workweek) - employed;
    if (gap === 0) continue;
    const move = Math.trunc(gap / HIRING_PACE) || Math.sign(gap);
    if (move < 0) {
      const cuts = split(Math.min(-move, employed), cs.map((c) => c.employed));
      cs.forEach((c, b) => (c.employed -= cuts[b]));
    } else {
      const jobless = cs.map((c) => c.people - c.employed);
      const total = jobless.reduce((a, b) => a + b, 0);
      const hires = split(Math.min(move, total), jobless.map((j, b) => Math.floor((j * HIRE_WEIGHT[b]) / 1000)));
      cs.forEach((c, b) => (c.employed += Math.min(hires[b], jobless[b])));
    }
  }
}

// Each week some jobless people retrain into sectors with open jobs in their own region.
// They arrive still jobless; the new sector hires them over the following weeks.
export function retrain(region: RegionState, outputIndex: number, policy: Policy): number {
  const openings: number[] = [];
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const cs = sectorCohorts(region, s);
    const people = cs.reduce((a, c) => a + c.people, 0);
    openings.push(Math.max(0, jobsOnOffer(region, s, outputIndex, policy.workweek) - people));
  }
  let roomLeft = openings.reduce((a, b) => a + b, 0);
  let moved = 0;
  for (let b = 0; b < BAND_COUNT && roomLeft > 0; b++) {
    const rate = Math.floor((RETRAIN_RATE[b] * policy.retraining) / 1000);
    for (let s = 0; s < SECTOR_COUNT && roomLeft > 0; s++) {
      if (openings[s] > 0) continue;
      const from = region.cohorts[cohortIndex(s, b)];
      const jobless = from.people - from.employed;
      const leaving = Math.min(roomLeft, Math.floor((jobless * rate) / 1000 / WEEKS_PER_YEAR));
      if (leaving <= 0) continue;
      const arrivals = split(leaving, openings);
      arrivals.forEach((n, t) => {
        if (n <= 0) return;
        const to = region.cohorts[cohortIndex(t, b)];
        to.mood = blend(to.mood, to.people, from.mood, n);
        to.trust = blend(to.trust, to.people, from.trust, n);
        to.people += n;
        openings[t] -= n;
      });
      from.people -= leaving;
      roomLeft -= leaving;
      moved += leaving;
    }
  }
  return moved;
}

// Quarterly: wages rise where workers are scarce and fall where they are not, never below the minimum.
export function adjustWages(region: RegionState, policy: Policy): void {
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const cs = sectorCohorts(region, s);
    const people = cs.reduce((a, c) => a + c.people, 0);
    if (people <= 0) continue;
    const employed = cs.reduce((a, c) => a + c.employed, 0);
    const jobless = Math.floor(((people - employed) * 1000) / people);
    // Workers with seats on the board win a little more every year, slack or not.
    const yearly = clamp(STEADY_JOBLESS - jobless + Math.floor(policy.codetermination / 20), -WAGE_STEP_MAX, WAGE_STEP_MAX);
    for (const c of cs) {
      const change = Math.trunc((c.wage * yearly) / 1000 / (WEEKS_PER_YEAR / WAGE_WEEKS));
      c.wage = Math.max(policy.minWage, c.wage + change);
    }
  }
}
