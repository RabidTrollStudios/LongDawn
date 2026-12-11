// How people feel (mood) and whether they believe the system works for them (trust), both 0-1000.
// Mood follows take-home income against the local cost of living, and having work at all.
// Trust follows mood slowly, and wears away as wealth gathers in fewer hands.
import { shortage } from './needs';
import { BAND_COUNT, clamp, type Cohort, type RegionState } from './people';
// Being without work hurts beyond the lost income.
export const JOBLESS_PENALTY = 220;
// Workers in a sector machines are taking over worry for their jobs: the most it costs, at full adoption.
export const INSECURITY = 200;
// Owners' share of wealth at which trust takes no hit, per mille; above it, trust falls by half the excess.
export const FAIR_SHARE = 330;
// Mood closes 1/26 of its gap each week (about half a year); trust 1/156 (about three years).
const MOOD_PACE = 26;
const TRUST_PACE = 156;

// What people take home this week, besides their wages. The cost of living is each region's own (see needs.ts).
export interface Living {
  incomeTax: number;
  benefit: number;
  pension: number;
  // Everything paid to every adult alike: the fund's dividend and any basic income.
  dividend: number;
  ownerShare: number;
  // Paid hours against a full week, and how much purpose programmes ease joblessness, per mille.
  workweek: number;
  purpose: number;
  // Share of the jobless in guaranteed public work, per mille, and the wage it pays.
  guarantee: number;
  minWage: number;
  // How much people are heard, per mille; and weekly aid paid where the region qualifies.
  voice: number;
  aid: number;
}

// Shorter weeks give people time back: the most it adds to a worker's mood, at no work at all.
export const LEISURE = 150;

// 500 when income just covers the cost of living; up to 800 when it is double, down to 200 when it is half or less.
export function incomeMood(income: number, cost: number): number {
  const ratio = Math.floor((income * 1000) / cost);
  return 500 + clamp(Math.trunc(((ratio - 1000) * 3) / 10), -300, 300);
}

export function takeHome(wage: number, l: Living): number {
  const paid = Math.floor((wage * l.workweek) / 1000);
  return paid - Math.floor((paid * l.incomeTax) / 1000) + l.dividend + l.aid;
}

// The jobless: some on benefit, eased by purpose programmes; some in guaranteed public work at the minimum wage.
export function joblessMood(cost: number, l: Living): number {
  const hurt = Math.floor((JOBLESS_PENALTY * (1000 - l.purpose)) / 1000);
  const idle = Math.max(0, incomeMood(l.benefit + l.dividend + l.aid, cost) - hurt);
  if (l.guarantee <= 0) return idle;
  const working = incomeMood(takeHome(l.minWage, { ...l, workweek: 1000 }) + l.aid, cost);
  return Math.floor((idle * (1000 - l.guarantee) + working * l.guarantee) / 1000);
}

// adoption is the share of the cohort's sector already automated in its region, per mille;
// short is how much shortages of food, homes, health care, energy, transit and safety hurt.
export function cohortTarget(c: Cohort, cost: number, l: Living, adoption = 0, short = 0): number {
  if (c.people <= 0) return c.mood;
  const leisure = Math.floor(((1000 - l.workweek) * LEISURE) / 1000);
  const working = Math.max(0, incomeMood(takeHome(c.wage, l), cost) + leisure - Math.floor((adoption * INSECURITY) / 1000));
  return Math.max(0, Math.floor((c.employed * working + (c.people - c.employed) * joblessMood(cost, l)) / c.people) - short);
}

// Being heard between elections holds trust up, by up to an eighth of the voice lever.
export function trustTarget(mood: number, l: Living): number {
  return clamp(mood - Math.floor(Math.max(0, l.ownerShare - FAIR_SHARE) / 2) + Math.floor(l.voice / 8), 0, 1000);
}

// Moves value a share of the way to target, always at least one step, never past it.
export function approach(value: number, target: number, pace: number): number {
  const gap = target - value;
  if (gap === 0) return value;
  const stepBy = Math.trunc(gap / pace);
  return value + (stepBy !== 0 ? stepBy : Math.sign(gap));
}

function retiredTarget(cost: number, l: Living, short: number): number {
  return Math.max(0, incomeMood(l.pension + l.dividend + l.aid, cost) - short);
}

// Share of a decent life people's incomes cover, averaged over every adult, per mille.
export function affordability(region: RegionState, l: Living): number {
  const cost = region.needs.cost;
  const cover = (income: number) => Math.min(1000, Math.floor((income * 1000) / cost));
  let sum = region.retired * cover(l.pension + l.dividend + l.aid);
  let people = region.retired;
  const idle = cover(l.benefit + l.dividend + l.aid);
  const jobless = Math.floor((idle * (1000 - l.guarantee) + cover(takeHome(l.minWage, l)) * l.guarantee) / 1000);
  for (const c of region.cohorts) {
    sum += c.employed * cover(takeHome(c.wage, l)) + (c.people - c.employed) * jobless;
    people += c.people;
  }
  return people > 0 ? Math.floor(sum / people) : 1000;
}

export function updateMood(region: RegionState, l: Living): void {
  region.needs.afford = affordability(region, l);
  const cost = region.needs.cost;
  const short = shortage(region.needs);
  region.cohorts.forEach((c, i) => {
    c.mood = approach(c.mood, cohortTarget(c, cost, l, region.adoption[Math.floor(i / BAND_COUNT)], short), MOOD_PACE);
    c.trust = approach(c.trust, trustTarget(c.mood, l), TRUST_PACE);
  });
  region.retiredMood = approach(region.retiredMood, retiredTarget(cost, l, short), MOOD_PACE);
  region.retiredTrust = approach(region.retiredTrust, trustTarget(region.retiredMood, l), TRUST_PACE);
}

// Starts every mood at its target, so a new game opens in a settled state rather than drifting.
export function settleMood(region: RegionState, l: Living): void {
  region.needs.afford = affordability(region, l);
  const cost = region.needs.cost;
  const short = shortage(region.needs);
  region.cohorts.forEach((c, i) => (c.mood = cohortTarget(c, cost, l, region.adoption[Math.floor(i / BAND_COUNT)], short)));
  region.retiredMood = retiredTarget(cost, l, short);
}
