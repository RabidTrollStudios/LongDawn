// How people feel (mood) and whether they believe the system works for them (trust), both 0-1000.
// Mood follows income against the local cost of living, and work; trust follows mood, slowly.
import { clamp, type Cohort, type RegionState } from './people';
import type { RegionDef } from './regions';

// Weekly cost of a decent life at the national average (cost index 1000).
export const COST_BASE = 900;
export const JOBLESS_MOOD = 180;
// Mood closes 1/26 of its gap each week (about half a year); trust 1/156 (about three years).
const MOOD_PACE = 26;
const TRUST_PACE = 156;

export function costOfLiving(def: RegionDef): number {
  return Math.floor((COST_BASE * def.costIndex) / 1000);
}

// 500 when income just covers the cost of living; up to 800 when it is double, down to 200 when it is half or less.
export function incomeMood(income: number, cost: number): number {
  const ratio = Math.floor((income * 1000) / cost);
  return 500 + clamp(Math.trunc((ratio - 1000) * 3 / 10), -300, 300);
}

export function cohortTarget(c: Cohort, cost: number): number {
  if (c.people <= 0) return c.mood;
  const working = incomeMood(c.wage, cost);
  return Math.floor((c.employed * working + (c.people - c.employed) * JOBLESS_MOOD) / c.people);
}

// Moves value a share of the way to target, always at least one step, never past it.
export function approach(value: number, target: number, pace: number): number {
  const gap = target - value;
  if (gap === 0) return value;
  const stepBy = Math.trunc(gap / pace);
  return value + (stepBy !== 0 ? stepBy : Math.sign(gap));
}

export function updateMood(region: RegionState, def: RegionDef): void {
  const cost = costOfLiving(def);
  for (const c of region.cohorts) {
    c.mood = approach(c.mood, cohortTarget(c, cost), MOOD_PACE);
    c.trust = approach(c.trust, c.mood, TRUST_PACE);
  }
  region.retiredMood = approach(region.retiredMood, incomeMood(region.pension, cost), MOOD_PACE);
  region.retiredTrust = approach(region.retiredTrust, region.retiredMood, TRUST_PACE);
}

// Starts every mood at its target, so a new game opens in a settled state rather than drifting.
export function settleMood(region: RegionState, def: RegionDef): void {
  const cost = costOfLiving(def);
  for (const c of region.cohorts) c.mood = cohortTarget(c, cost);
  region.retiredMood = incomeMood(region.pension, cost);
}
