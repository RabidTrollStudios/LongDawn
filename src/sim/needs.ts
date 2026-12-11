// The six needs: food, housing, health, energy, transit and safety. Each region tracks whether there
// is enough of each (capacity), what it costs (price), and so what a decent week of life costs a
// household once the state's free provision is taken off. Updated every four weeks.
import { WEEKS_PER_YEAR } from './clock';
import { BAND_COUNT, clamp, cohortIndex, type RegionState } from './people';
import type { Policy } from './policy';
import type { RegionDef } from './regions';
import { SECTORS } from './sectors';

export interface NeedDef {
  id: string;
  name: string;
  // Share of the cost of a decent week, per mille (safety is paid for through policing instead).
  share: number;
  // Sectors whose work (people and machines) supplies it.
  sectors: readonly string[];
  // How much a shortage hurts mood at its worst.
  weight: number;
  blurb: string;
}

export const NEEDS: readonly NeedDef[] = [
  { id: 'food', name: 'Food', share: 180, sectors: ['agriculture', 'transport', 'retail'], weight: 300, blurb: 'Groceries and meals.' },
  { id: 'housing', name: 'Housing', share: 330, sectors: ['construction'], weight: 220, blurb: 'Rent or mortgage, and enough homes to go round.' },
  { id: 'health', name: 'Health', share: 110, sectors: ['health', 'care'], weight: 220, blurb: 'Doctors, nurses, medicine and care.' },
  { id: 'energy', name: 'Energy', share: 90, sectors: [], weight: 120, blurb: 'Power and heat.' },
  { id: 'transit', name: 'Transit', share: 110, sectors: ['transport'], weight: 60, blurb: 'Getting to work, school and each other.' },
  { id: 'safety', name: 'Safety', share: 0, sectors: [], weight: 200, blurb: 'Freedom from crime and fear.' },
];
export const NEED_COUNT = NEEDS.length;
export const FOOD = 0;
export const HOUSING = 1;
export const HEALTH = 2;
export const ENERGY = 3;
export const TRANSIT = 4;
export const SAFETY = 5;
// Everything else a household buys, priced by the national goods price level.
export const OTHER_SHARE = 180;
// Weekly cost of a decent life for one adult at the national average (cost index 1000).
export const COST_BASE = 840;
export const NEED_WEEKS = 4;
// Millionths: housing stock and demand start at one million each.
const HOUSING_START = 1_000_000;
// Homes built each year in the normal course of things, per mille of the stock.
const BUILD_RATE = 15;
// Demand for homes grows this much a year everywhere, per mille, plus the region's own pressure.
const HOUSEHOLD_GROWTH = 15;
// Yearly rise in the price of health care as medicine advances, per mille.
const HEALTH_DRIFT = 15;
// Yearly fall in the price of energy as clean power gets cheaper, per mille, to a floor.
const ENERGY_FALL = 13;
const ENERGY_FLOOR = 450;
// Price closes 1/6 of its gap every four weeks: about half a year.
const PRICE_PACE = 6;
// What it costs the state to build a home for one person.
export const HOME_COST = 30_000;

export interface NeedsState {
  // Per need, per mille: price against the start, and supply against what is needed.
  price: number[];
  capacity: number[];
  // Per need: the work supplying it, and the demand for it, at the start.
  work0: number[];
  demand0: number[];
  housingStock: number;
  housingDemand: number;
  // Weekly cost of a decent life for one adult: as bought, and after free provision.
  fullCost: number;
  cost: number;
  // What free provision costs the state each week in this region.
  publicCost: number;
  // Share of income needs covered on average, per mille; and safety, per mille.
  afford: number;
  safety: number;
}

function sectorIds(n: number): number[] {
  return NEEDS[n].sectors.map((id) => SECTORS.findIndex((s) => s.id === id));
}

// People and machines at work in the sectors that supply a need, in jobs.
export function needWork(region: RegionState, n: number, machine = 1000): number {
  let work = 0;
  for (const s of sectorIds(n)) {
    for (let b = 0; b < BAND_COUNT; b++) work += region.cohorts[cohortIndex(s, b)].employed;
    work += Math.floor((Math.floor((region.baseJobs[s] * region.adoption[s]) / 1000) * machine) / 1000);
  }
  return work;
}

export function adults(region: RegionState): number {
  let n = region.retired;
  for (const c of region.cohorts) n += c.people;
  return n;
}

// How much of a need the region's people want, in people (the old need more health care).
export function needDemand(region: RegionState, n: number): number {
  const grown = adults(region);
  if (n === HEALTH) return grown + region.children + region.retired * 2;
  if (n === TRANSIT) return grown;
  return grown + region.children;
}

export function freeShare(policy: Policy, n: number): number {
  return [policy.freeFood, policy.freeHousing, policy.freeHealth, policy.freeEnergy, policy.freeTransit, 0][n];
}

function adoptionOf(region: RegionState, n: number): number {
  const ids = sectorIds(n);
  if (ids.length === 0) return 0;
  return Math.floor(ids.reduce((a, s) => a + region.adoption[s], 0) / ids.length);
}

export function createNeeds(region: RegionState): NeedsState {
  const work0 = NEEDS.map((_, n) => Math.max(1, needWork(region, n)));
  const demand0 = NEEDS.map((_, n) => Math.max(1, needDemand(region, n)));
  return {
    price: NEEDS.map(() => 1000),
    capacity: NEEDS.map(() => 1000),
    work0,
    demand0,
    housingStock: HOUSING_START,
    housingDemand: HOUSING_START,
    fullCost: 0,
    cost: 0,
    publicCost: 0,
    afford: 1000,
    safety: 1000,
  };
}

// Supply against demand, both against the start: 1000 means as well supplied as at the start.
function supplyRatio(region: RegionState, needs: NeedsState, n: number): number {
  const work = needWork(region, n);
  const demand = Math.max(1, needDemand(region, n));
  return clamp(Math.floor((work * needs.demand0[n] * 1000) / (needs.work0[n] * demand)), 0, 1500);
}

export interface NeedsContext {
  policy: Policy;
  tick: number;
  priceLevel: number;
  machine: number;
  // Region-wide joblessness and trust, per mille.
  jobless: number;
  trust: number;
}

function grow(value: number, perMilleYear: number): number {
  return value + Math.trunc((value * perMilleYear) / 1000 / (WEEKS_PER_YEAR / NEED_WEEKS));
}

// Extra supply from public building programmes, per mille.
function built(policy: Policy, n: number): number {
  if (n === HEALTH) return Math.floor(policy.healthBuild / 2);
  if (n === TRANSIT) return Math.floor(policy.transitBuild / 2);
  return 0;
}

// The price a need is heading for, per mille, before it eases there. grid is the extra yearly fall
// in energy prices from public investment in clean power.
function priceTarget(region: RegionState, needs: NeedsState, n: number, years: number, grid: number): number {
  const scarcity = Math.floor((1000 * 1000) / Math.max(300, needs.capacity[n]));
  const adopted = adoptionOf(region, n);
  if (n === FOOD) return Math.floor(((1000 - Math.floor((adopted * 450) / 1000)) * scarcity) / 1000);
  if (n === HOUSING) return clamp(scarcity, 500, 3000);
  if (n === HEALTH) return Math.floor(((1000 + HEALTH_DRIFT * years - Math.floor((adopted * 350) / 1000)) * scarcity) / 1000);
  if (n === ENERGY) return Math.max(ENERGY_FLOOR, 1000 - (ENERGY_FALL + grid) * years);
  if (n === TRANSIT) return 1000 - Math.floor((adopted * 500) / 1000);
  return 1000;
}

export function crime(jobless: number, trust: number, policing: number): number {
  return clamp(80 + Math.floor((jobless * 600) / 1000) + Math.floor((Math.max(0, 450 - trust) * 400) / 1000) - (policing - 20) * 4, 0, 1000);
}

export function updateNeeds(region: RegionState, def: RegionDef, ctx: NeedsContext): void {
  const needs = region.needs;
  const years = Math.floor(ctx.tick / WEEKS_PER_YEAR);
  if (ctx.tick > 0) {
    const built = needWork(region, HOUSING, ctx.machine);
    needs.housingStock = grow(needs.housingStock, Math.floor((BUILD_RATE * built) / needs.work0[HOUSING]) + ctx.policy.housingBuild);
    // A land tax takes the profit out of holding homes empty, cooling demand.
    needs.housingDemand = grow(needs.housingDemand, HOUSEHOLD_GROWTH + def.housingPressure - Math.floor(ctx.policy.landTax / 20));
  }
  for (let n = 0; n < NEED_COUNT; n++) {
    if (n === HOUSING) needs.capacity[n] = clamp(Math.floor((needs.housingStock * 1000) / needs.housingDemand), 0, 1500);
    else if (n === FOOD || n === HEALTH || n === TRANSIT) needs.capacity[n] = Math.min(1500, supplyRatio(region, needs, n) + built(ctx.policy, n));
    else needs.capacity[n] = 1000;
    needs.price[n] = approachPrice(needs.price[n], priceTarget(region, needs, n, years, ctx.policy.gridBuild));
  }
  needs.safety = 1000 - crime(ctx.jobless, ctx.trust, ctx.policy.policing);
  priceNeeds(region, def, ctx.policy, ctx.priceLevel);
}

function approachPrice(value: number, target: number): number {
  const gap = target - value;
  if (gap === 0) return value;
  return value + (Math.trunc(gap / PRICE_PACE) || Math.sign(gap));
}

// One adult's weekly cost of a need at today's price, before free provision.
export function needCost(def: RegionDef, needs: NeedsState, n: number): number {
  return Math.floor((Math.floor((COST_BASE * def.costIndex) / 1000) * NEEDS[n].share * needs.price[n]) / 1_000_000);
}

// Works out the cost of living after free provision, and what that provision costs the state.
export function priceNeeds(region: RegionState, def: RegionDef, policy: Policy, priceLevel: number): void {
  const needs = region.needs;
  const other = Math.floor((Math.floor((COST_BASE * def.costIndex) / 1000) * OTHER_SHARE * priceLevel) / 1_000_000);
  let full = other;
  let paid = other;
  let free = 0;
  for (let n = 0; n < NEED_COUNT; n++) {
    const c = needCost(def, needs, n);
    const given = Math.floor((c * freeShare(policy, n)) / 1000);
    full += c;
    paid += c - given;
    free += given;
  }
  needs.fullCost = full;
  needs.cost = Math.max(1, paid);
  // Children count as half a person.
  needs.publicCost = free * (adults(region) + Math.floor(region.children / 2));
}

// How much shortages of needs (not money) weigh on mood, from 0 up to the sum of the weights.
export function shortage(needs: NeedsState): number {
  let hurt = 0;
  for (let n = 0; n < NEED_COUNT; n++) {
    const have = n === SAFETY ? needs.safety : needs.capacity[n];
    hurt += Math.floor((NEEDS[n].weight * Math.max(0, 1000 - have)) / 1000);
  }
  return hurt;
}

// Share of a need people can count on, per mille: limited by supply, and by money for whatever is not free.
export function security(needs: NeedsState, policy: Policy, n: number): number {
  if (n === SAFETY) return needs.safety;
  const free = freeShare(policy, n);
  const reach = free + Math.floor(((1000 - free) * needs.afford) / 1000);
  return Math.min(Math.min(1000, needs.capacity[n]), reach);
}
