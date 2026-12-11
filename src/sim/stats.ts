// Totals and averages for a region or the whole nation, read by the dashboard and the map.
import { BAND_COUNT, cohortIndex, populationOf, type RegionState } from './people';
import { SECTOR_COUNT } from './sectors';
import type { World } from './world';

export interface Totals {
  population: number;
  children: number;
  retired: number;
  workforce: number;
  employed: number;
  // Per mille of the workforce without a job.
  unemployment: number;
  // Average weekly wage of those in work.
  wage: number;
  // Adult-weighted, 0-1000.
  mood: number;
  trust: number;
}

export interface SectorTotals {
  workforce: number;
  employed: number;
  unemployment: number;
  wage: number;
}

interface Sums {
  children: number;
  retired: number;
  workforce: number;
  employed: number;
  pay: number;
  mood: number;
  trust: number;
}

function emptySums(): Sums {
  return { children: 0, retired: 0, workforce: 0, employed: 0, pay: 0, mood: 0, trust: 0 };
}

function addRegion(sums: Sums, r: RegionState): void {
  sums.children += r.children;
  sums.retired += r.retired;
  sums.mood += r.retiredMood * r.retired;
  sums.trust += r.retiredTrust * r.retired;
  for (const c of r.cohorts) {
    sums.workforce += c.people;
    sums.employed += c.employed;
    sums.pay += c.wage * c.employed;
    sums.mood += c.mood * c.people;
    sums.trust += c.trust * c.people;
  }
}

function finish(s: Sums): Totals {
  const adults = s.workforce + s.retired;
  return {
    population: s.children + adults,
    children: s.children,
    retired: s.retired,
    workforce: s.workforce,
    employed: s.employed,
    unemployment: s.workforce > 0 ? Math.floor(((s.workforce - s.employed) * 1000) / s.workforce) : 0,
    wage: s.employed > 0 ? Math.floor(s.pay / s.employed) : 0,
    mood: adults > 0 ? Math.floor(s.mood / adults) : 0,
    trust: adults > 0 ? Math.floor(s.trust / adults) : 0,
  };
}

export function regionTotals(r: RegionState): Totals {
  const s = emptySums();
  addRegion(s, r);
  return finish(s);
}

export function nationTotals(world: World): Totals {
  const s = emptySums();
  for (const r of world.regions) addRegion(s, r);
  return finish(s);
}

export function nationPopulation(world: World): number {
  let n = 0;
  for (const r of world.regions) n += populationOf(r);
  return n;
}

// One sector across the bands of a region, or across the nation when region is omitted.
export function sectorTotals(world: World, sector: number, region?: number): SectorTotals {
  let workforce = 0;
  let employed = 0;
  let pay = 0;
  const regions = region === undefined ? world.regions : [world.regions[region]];
  for (const r of regions) {
    for (let b = 0; b < BAND_COUNT; b++) {
      const c = r.cohorts[cohortIndex(sector, b)];
      workforce += c.people;
      employed += c.employed;
      pay += c.wage * c.employed;
    }
  }
  return {
    workforce,
    employed,
    unemployment: workforce > 0 ? Math.floor(((workforce - employed) * 1000) / workforce) : 0,
    wage: employed > 0 ? Math.floor(pay / employed) : 0,
  };
}

export function allSectorTotals(world: World, region?: number): SectorTotals[] {
  const out: SectorTotals[] = [];
  for (let s = 0; s < SECTOR_COUNT; s++) out.push(sectorTotals(world, s, region));
  return out;
}
