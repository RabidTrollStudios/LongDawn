// What machines can do (capability), and how much of each sector's work they have taken over (adoption).
// Capability grows on an S-curve: slowly, then fast, then levelling off as the easy problems run out.
import { approach } from './mood';
import type { RegionState } from './people';
import type { Policy } from './policy';
import { REGIONS } from './regions';
import { SECTOR_COUNT, SECTORS } from './sectors';

export const CAP_MAX = 1_000_000;
export const CAP_START = 50_000;
// Weekly growth rate on the S-curve, in millionths (its midpoint lands about fifteen years in).
const CAP_GROWTH = 3_800;
// Capability needed beyond a sector's threshold before adoption can reach its ceiling.
const RAMP = 350_000;
// Adoption closes 1/52 of its gap each week at a tech index of 1000: about a year.
const ADOPTION_PACE = 52;

// The capability at which a sector's work starts to be automated: the more exposed, the sooner.
export function threshold(sector: number): number {
  return 50_000 + (100 - SECTORS[sector].exposure) * 8_000;
}

// The most of a sector's work machines will ever do, per mille.
export function ceiling(sector: number): number {
  return SECTORS[sector].exposure * 10;
}

export function growCapability(cap: number, policy: Policy): number {
  const natural = Math.floor((Math.floor((cap * (CAP_MAX - cap)) / CAP_MAX) * CAP_GROWTH) / 1_000_000);
  return Math.min(CAP_MAX, cap + Math.max(1, Math.floor((natural * policy.pace) / 1000)));
}

// The share of a sector's work machines could do today, per mille.
export function adoptionTarget(sector: number, cap: number): number {
  const over = cap - threshold(sector);
  if (over <= 0) return 0;
  return Math.floor((ceiling(sector) * Math.min(RAMP, over)) / RAMP);
}

export function updateAdoption(region: RegionState, regionIdx: number, cap: number, policy: Policy): void {
  const speed = Math.floor((REGIONS[regionIdx].techIndex * policy.pace) / 1000);
  const pace = Math.max(1, Math.floor((ADOPTION_PACE * 1000) / Math.max(1, speed)));
  for (let s = 0; s < SECTOR_COUNT; s++) {
    region.adoption[s] = approach(region.adoption[s], adoptionTarget(s, cap), pace);
  }
}
