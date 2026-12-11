// The whole simulation state. No browser code here: integers only, seeded randomness, no wall-clock time.
import { GENERATION_TICKS, WEEKS_PER_YEAR } from './clock';
import { CAP_START, growCapability, updateAdoption } from './automation';
import { budget, createEconomy, debtRatio, labourShare, machineProductivity, measure, outputIndex, ownerShare, runEconomy, type Economy } from './economy';
import { SAMPLE_WEEKS, type History } from './history';
import { adjustEmployment, adjustWages, retrain, WAGE_WEEKS } from './labour';
import { settleMood, updateMood, type Living } from './mood';
import { NEED_WEEKS, priceNeeds, updateNeeds } from './needs';
import { ageOneYear, createRegion, type RegionState } from './people';
import { startingPolicy, POLICY_KEYS, type Policy } from './policy';
import { REGIONS } from './regions';
import { makeRng, type Rng } from './rng';
import { nationTotals, regionTotals } from './stats';

export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  // In REGIONS order.
  regions: RegionState[];
  economy: Economy;
  policy: Policy;
  // Not hashed: a record for the charts.
  history: History;
}

export function living(world: World): Living {
  const p = world.policy;
  return {
    incomeTax: p.incomeTax,
    benefit: p.benefit,
    pension: p.pension,
    dividend: world.economy.paid,
    ownerShare: ownerShare(world.economy),
  };
}

export function createWorld(seed: number, policy: Partial<Policy> = {}): World {
  const rng = makeRng(seed);
  const regions = REGIONS.map((def) => createRegion(def, rng));
  const world: World = {
    seed,
    tick: 0,
    rng,
    regions,
    economy: createEconomy(regions, CAP_START),
    policy: { ...startingPolicy(), ...policy },
    history: [],
  };
  checkNeeds(world);
  budget(regions, world.economy, world.policy, measure(regions, world.economy), 0);
  const l = living(world);
  regions.forEach((r) => settleMood(r, l));
  record(world);
  return world;
}

export function isOver(world: World): boolean {
  return world.tick >= GENERATION_TICKS;
}

// Supply, prices and safety in every region, from where the economy stands now.
function checkNeeds(world: World): void {
  const e = world.economy;
  world.regions.forEach((r, i) => {
    const t = regionTotals(r);
    updateNeeds(r, REGIONS[i], {
      policy: world.policy,
      tick: world.tick,
      priceLevel: e.priceLevel,
      machine: machineProductivity(e.capability),
      jobless: t.unemployment,
      trust: t.trust,
    });
  });
}

function record(world: World): void {
  const t = nationTotals(world);
  const e = world.economy;
  world.history.push({
    tick: world.tick,
    capability: e.capability,
    jobless: t.unemployment,
    labourShare: labourShare(e),
    ownerShare: ownerShare(e),
    mood: t.mood,
    trust: t.trust,
    priceLevel: e.priceLevel,
    debtRatio: debtRatio(e),
    housing: t.housing,
    afford: t.afford,
    safety: t.safety,
  });
}

// One week: automation advances, the labour market moves, needs are re-priced, the economy runs,
// moods follow; supply and prices of needs move every four weeks, wages each quarter, and people
// age at the turn of the year.
export function step(world: World): void {
  if (isOver(world)) return;
  world.tick += 1;
  const e = world.economy;
  e.capability = growCapability(e.capability, world.policy);
  const index = outputIndex(e);
  world.regions.forEach((r, i) => {
    updateAdoption(r, i, e.capability, world.policy);
    adjustEmployment(r, index);
    retrain(r, index, world.policy);
    if (world.tick % WAGE_WEEKS === 0) adjustWages(r, world.policy);
  });
  if (world.tick % NEED_WEEKS === 0) checkNeeds(world);
  else world.regions.forEach((r, i) => priceNeeds(r, REGIONS[i], world.policy, e.priceLevel));
  runEconomy(world.regions, e, world.policy);
  const l = living(world);
  world.regions.forEach((r) => updateMood(r, l));
  if (world.tick % WEEKS_PER_YEAR === 0) world.regions.forEach((r, i) => ageOneYear(r, REGIONS[i]));
  if (world.tick % SAMPLE_WEEKS === 0) record(world);
}

export function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks && !isOver(world); i++) step(world);
}

// FNV-1a over every number in the state, so two runs (or browser and Node) can be compared exactly.
export function hashWorld(world: World): number {
  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h = Math.imul(h ^ (v >>> 0), 0x01000193) >>> 0;
    h = Math.imul(h ^ Math.floor(v / 0x100000000), 0x01000193) >>> 0;
  };
  mix(world.seed);
  mix(world.tick);
  mix(world.rng.state);
  for (const r of world.regions) {
    mix(r.children);
    mix(r.retired);
    mix(r.retiredMood);
    mix(r.retiredTrust);
    for (const c of r.cohorts) {
      mix(c.people);
      mix(c.employed);
      mix(c.wage);
      mix(c.mood);
      mix(c.trust);
    }
    for (const v of r.baseJobs) mix(v);
    for (const v of r.adoption) mix(v);
    const n = r.needs;
    for (const v of [...n.price, ...n.capacity, n.housingStock, n.housingDemand, n.cost, n.publicCost, n.afford, n.safety]) mix(v);
  }
  for (const v of Object.values(world.economy)) mix(v);
  for (const k of POLICY_KEYS) mix(world.policy[k]);
  return h;
}
