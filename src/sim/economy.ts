// The national economy: what is produced, who it pays (workers or owners), what government
// collects and spends, the national fund, who holds the wealth, and what things cost.
// All amounts are weekly and in whole currency units unless noted.
import { WEEKS_PER_YEAR } from './clock';
import { CAP_MAX } from './automation';
import { demandIndex } from './labour';
import { HOME_COST } from './needs';
import { BAND_COUNT, cohortIndex, perMille, type RegionState } from './people';
import type { Policy } from './policy';
import { REGIONS } from './regions';
import { SECTOR_COUNT, SECTORS } from './sectors';

// Value a worker adds for each unit of a typical wage in their sector, per mille.
const VALUE_PER_WAGE = 1500;
// Yearly rates, per mille: interest on public debt, the fund's return, wealth spent down.
const DEBT_INTEREST = 30;
const FUND_RETURN = 40;
const WEALTH_SPEND = 30;
// Share of income saved as wealth, per mille: owners keep far more of what they earn.
const OWNER_SAVING = 300;
const HOUSEHOLD_SAVING = 50;
// Weekly cost of purpose programmes for each jobless person, at full strength.
export const PURPOSE_COST = 240;
// Land tax raised per person each week is the lever divided by this.
const LAND_TAX_SCALE = 20;
// The regions rural aid reaches (kept in step with world.ts).
const RURAL_IDS = ['harrow', 'slate'];
// How far fully automated goods production cuts the cost of living, per mille.
const GOODS_DISCOUNT = 400;
const GOODS_SECTORS = ['transport', 'retail', 'manufacturing', 'agriculture'];
// Owners' starting share of all wealth, per mille, and starting debt and wealth in weeks of output.
const OWNER_START = 330;
const DEBT_WEEKS = 31;
const WEALTH_WEEKS = 200;

export interface Economy {
  // 0-1,000,000; see automation.ts.
  capability: number;
  // Cost of living against the start, per mille.
  priceLevel: number;
  output: number;
  startOutput: number;
  labourIncome: number;
  capitalIncome: number;
  revenue: number;
  spending: number;
  debt: number;
  fund: number;
  // The dividend actually paid to each adult last week.
  paid: number;
  ownerWealth: number;
  householdWealth: number;
}

export interface Flows {
  output: number;
  labourIncome: number;
  capitalIncome: number;
  adults: number;
  jobless: number;
  retired: number;
  population: number;
  goodsAdoption: number;
}

// A sector's reference wage in a region: what its work is worth, whatever wages are paid today.
export function refWage(region: number, sector: number): number {
  return perMille(SECTORS[sector].wage, REGIONS[region].wageIndex);
}

// How much more a machine produces than the worker it replaced, per mille: up to three times as much
// as capability grows. This is where abundance comes from.
export function machineProductivity(cap: number): number {
  return 1000 + Math.floor((cap * 2000) / CAP_MAX);
}

export function outputIndex(e: Economy): number {
  return e.startOutput > 0 ? Math.floor((e.output * 1000) / e.startOutput) : 1000;
}

// workweek scales what each worker produces and is paid: a four-day week makes four days' worth.
export function measure(regions: readonly RegionState[], e: Economy, workweek = 1000): Flows {
  const index = outputIndex(e);
  const machine = machineProductivity(e.capability);
  const goods = GOODS_SECTORS.map((id) => SECTORS.findIndex((s) => s.id === id));
  let output = 0;
  let labour = 0;
  let adults = 0;
  let jobless = 0;
  let retired = 0;
  let population = 0;
  let goodsWeight = 0;
  let goodsAdopted = 0;
  regions.forEach((r, ri) => {
    retired += r.retired;
    population += r.children + r.retired;
    adults += r.retired;
    for (let s = 0; s < SECTOR_COUNT; s++) {
      const value = Math.floor((refWage(ri, s) * VALUE_PER_WAGE) / 1000);
      for (let b = 0; b < BAND_COUNT; b++) {
        const c = r.cohorts[cohortIndex(s, b)];
        output += Math.floor((c.employed * value * workweek) / 1000);
        labour += Math.floor((c.employed * c.wage * workweek) / 1000);
        jobless += c.people - c.employed;
        adults += c.people;
        population += c.people;
      }
      const automated = Math.floor((Math.floor((r.baseJobs[s] * r.adoption[s]) / 1000) * demandIndex(s, index)) / 1000);
      output += Math.floor((automated * value * machine) / 1000);
      if (goods.includes(s)) {
        goodsWeight += r.baseJobs[s];
        goodsAdopted += r.baseJobs[s] * r.adoption[s];
      }
    }
  });
  return {
    output,
    labourIncome: labour,
    capitalIncome: Math.max(0, output - labour),
    adults,
    jobless,
    retired,
    population,
    goodsAdoption: goodsWeight > 0 ? Math.floor(goodsAdopted / goodsWeight) : 0,
  };
}

export function priceLevel(goodsAdoption: number): number {
  return 1000 - Math.floor((goodsAdoption * GOODS_DISCOUNT) / 1000);
}

export function createEconomy(regions: readonly RegionState[], capability: number): Economy {
  const e: Economy = {
    capability,
    priceLevel: 1000,
    output: 0,
    startOutput: 0,
    labourIncome: 0,
    capitalIncome: 0,
    revenue: 0,
    spending: 0,
    debt: 0,
    fund: 0,
    paid: 0,
    ownerWealth: 0,
    householdWealth: 0,
  };
  const f = measure(regions, e);
  e.output = f.output;
  e.startOutput = f.output;
  e.labourIncome = f.labourIncome;
  e.capitalIncome = f.capitalIncome;
  e.priceLevel = priceLevel(f.goodsAdoption);
  e.debt = f.output * DEBT_WEEKS;
  const wealth = f.output * WEALTH_WEEKS;
  e.ownerWealth = perMille(wealth, OWNER_START);
  e.householdWealth = wealth - e.ownerWealth;
  return e;
}

function yearly(amount: number, rate: number): number {
  return Math.floor((amount * rate) / 1000 / WEEKS_PER_YEAR);
}

// This week's taxes and spending, without paying anything yet. toFund is what goes to the national fund untaxed;
// extra is spending decided elsewhere (regional pilots).
export function budget(regions: readonly RegionState[], e: Economy, policy: Policy, f: Flows, toFund: number, extra = 0): void {
  e.revenue =
    perMille(f.labourIncome, policy.incomeTax) +
    perMille(f.capitalIncome - toFund, policy.capitalTax) +
    yearly(e.ownerWealth, policy.wealthTax) +
    Math.floor((f.population * policy.landTax) / LAND_TAX_SCALE);
  let provision = 0;
  let rural = 0;
  regions.forEach((r, i) => {
    provision += r.needs.publicCost;
    if (RURAL_IDS.includes(REGIONS[i].id)) rural += r.children + r.retired + r.cohorts.reduce((a, c) => a + c.people, 0);
  });
  const guaranteed = Math.floor((f.jobless * policy.jobGuarantee) / 1000);
  const building = Math.floor((f.population * HOME_COST * policy.housingBuild) / 1000 / WEEKS_PER_YEAR);
  e.spending =
    f.retired * policy.pension +
    (f.jobless - guaranteed) * policy.benefit +
    guaranteed * policy.minWage +
    rural * policy.ruralAid +
    Math.floor((f.population * (policy.healthBuild * 2 + policy.transitBuild)) / 20) +
    f.population * policy.gridBuild +
    f.population * policy.policing +
    provision +
    building +
    f.adults * policy.ubi +
    Math.floor((f.jobless * policy.purpose * PURPOSE_COST) / 1000) +
    extra +
    yearly(e.debt, DEBT_INTEREST);
}

// One week of the economy: production, taxes, spending, the fund and wealth.
export function runEconomy(regions: readonly RegionState[], e: Economy, policy: Policy, extra = 0): Flows {
  const f = measure(regions, e, policy.workweek);
  e.output = f.output;
  e.labourIncome = f.labourIncome;
  e.capitalIncome = f.capitalIncome;
  e.priceLevel = priceLevel(f.goodsAdoption);

  const toFund = perMille(f.capitalIncome, policy.fundShare);
  const toBudget = perMille(toFund, policy.fundToBudget);
  e.fund += toFund - toBudget + yearly(e.fund, FUND_RETURN);
  const owed = policy.dividend * f.adults;
  e.paid = owed > 0 && e.fund >= owed ? policy.dividend : 0;
  e.fund -= e.paid * f.adults;

  budget(regions, e, policy, f, toFund, extra);
  e.revenue += toBudget;
  e.ownerWealth -= yearly(e.ownerWealth, policy.wealthTax);
  e.debt = Math.max(0, e.debt + e.spending - e.revenue);

  const ownersKeep = f.capitalIncome - toFund - perMille(f.capitalIncome - toFund, policy.capitalTax);
  const householdsKeep = f.labourIncome - perMille(f.labourIncome, policy.incomeTax);
  e.ownerWealth += perMille(ownersKeep, OWNER_SAVING) - yearly(e.ownerWealth, WEALTH_SPEND);
  e.householdWealth += perMille(householdsKeep, HOUSEHOLD_SAVING) - yearly(e.householdWealth, WEALTH_SPEND);
  return f;
}

// Workers' share of what is produced, per mille.
export function labourShare(e: Economy): number {
  return e.output > 0 ? Math.floor((e.labourIncome * 1000) / e.output) : 0;
}

// Owners' share of all wealth, per mille: the measure of concentration. The national fund belongs to
// everyone, so it counts against the owners' share.
export function ownerShare(e: Economy): number {
  const total = e.ownerWealth + e.householdWealth + e.fund;
  return total > 0 ? Math.floor((e.ownerWealth * 1000) / total) : 0;
}

// Public debt against a year's output, per mille.
export function debtRatio(e: Economy): number {
  return e.output > 0 ? Math.floor((e.debt * 1000) / (e.output * WEEKS_PER_YEAR)) : 0;
}
