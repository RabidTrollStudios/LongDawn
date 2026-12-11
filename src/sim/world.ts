// The whole simulation state. No browser code here: integers only, seeded randomness, no wall-clock time.
import { checkPredictions, startAdvisor, stake, type AdvisorState } from './advisor';
import { CAP_START, growCapability, updateAdoption } from './automation';
import { GENERATION_TICKS, WEEKS_PER_YEAR } from './clock';
import {
  budget,
  createEconomy,
  debtRatio,
  labourShare,
  machineProductivity,
  measure,
  outputIndex,
  ownerShare,
  PURPOSE_COST,
  runEconomy,
  type Economy,
} from './economy';
import { earlyEnd, inCrisis, judge, type Verdict } from './endings';
import { DECISION_WEEKS, EVENTS, governmentChoice, rollEvent, settle, startEvents, type EventLog } from './events';
import { SAMPLE_WEEKS, type History } from './history';
import { adjustEmployment, adjustWages, retrain, WAGE_WEEKS } from './labour';
import { lawById, LAWS } from './laws';
import {
  derivePolicy,
  dropLostPilots,
  enact,
  entrench,
  governmentAgenda,
  governmentHead,
  holdVote,
  judgePilots,
  regionPolicy,
  repealLaw,
  repealVote,
  startLegislation,
  type Legislation,
} from './legislation';
import { settleMood, updateMood, type Living } from './mood';
import type { Command } from './journal';
import { HOME_COST, NEED_WEEKS, priceNeeds, updateNeeds } from './needs';
import { PARTIES, PLAYER } from './parties';
import { ageOneYear, createRegion, type RegionState } from './people';
import { startingPolicy, POLICY_KEYS, type Policy } from './policy';
import {
  holdElection,
  INFLUENCE_CAP,
  influenceIncome,
  politicalYear,
  POLL_WEEKS,
  recordLeader,
  settleRecognition,
  startPolitics,
  takePoll,
  termServed,
  TERM_WEEKS,
  type Politics,
} from './politics';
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
  // The starting levers (and any set for testing); policy is that plus every law in effect.
  basePolicy: Policy;
  policy: Policy;
  politics: Politics;
  legislation: Legislation;
  events: EventLog;
  // Consecutive weeks of deep crisis.
  strain: number;
  // Whether the other parties' governments pursue agendas and events happen; tests and headless
  // studies can switch them off to watch the economy alone.
  rules: Rules;
  verdict: Verdict | null;
  // Not hashed: every action the player has taken (for saving), the advisor's notes, a record for
  // the charts, and the news.
  journal: Command[];
  advisor: AdvisorState;
  history: History;
  news: NewsItem[];
}

export interface Rules {
  agenda: boolean;
  events: boolean;
}

export type NewsKind = 'law' | 'election' | 'crisis' | 'pilot' | 'people' | 'warning' | 'movement' | 'advisor';

export interface NewsItem {
  tick: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
  kind: NewsKind;
}

export function say(world: World, text: string, tone: NewsItem['tone'] = 'neutral', kind: NewsKind = 'crisis'): void {
  world.news.push({ tick: world.tick, text, tone, kind });
}

// Regions that rural aid reaches.
export const RURAL: readonly string[] = ['harrow', 'slate'];

export function policyIn(world: World, region: number): Policy {
  return regionPolicy(world.policy, world.legislation, region, world.tick);
}

// What people in a region take home besides wages, under the policy in force there.
export function livingIn(world: World, region: number): Living {
  const p = policyIn(world, region);
  const extraDividend = Math.max(0, p.dividend - world.policy.dividend);
  return {
    incomeTax: p.incomeTax,
    benefit: p.benefit,
    pension: p.pension,
    dividend: world.economy.paid + extraDividend + p.ubi,
    ownerShare: ownerShare(world.economy),
    workweek: world.policy.workweek,
    purpose: p.purpose,
    guarantee: p.jobGuarantee,
    minWage: p.minWage,
    voice: p.voice,
    aid: RURAL.includes(REGIONS[region].id) ? p.ruralAid : Math.max(0, p.ruralAid - world.policy.ruralAid),
  };
}

export function createWorld(seed: number, policy: Partial<Policy> = {}, rules: Partial<Rules> = {}): World {
  const rng = makeRng(seed);
  const regions = REGIONS.map((def) => createRegion(def, rng));
  const base = { ...startingPolicy(), ...policy };
  const world: World = {
    seed,
    tick: 0,
    rng,
    regions,
    economy: createEconomy(regions, CAP_START),
    basePolicy: base,
    policy: { ...base },
    politics: startPolitics(rng),
    legislation: startLegislation(),
    events: startEvents(),
    strain: 0,
    rules: { agenda: true, events: true, ...rules },
    verdict: null,
    journal: [],
    advisor: startAdvisor(),
    history: [],
    news: [],
  };
  checkNeeds(world);
  budget(regions, world.economy, world.policy, measure(regions, world.economy), 0);
  regions.forEach((r, i) => settleMood(r, livingIn(world, i)));
  holdElection(world.politics, regions, 0, nationTotals(world).mood);
  recordLeader(world.politics, 0);
  record(world);
  return world;
}

export function isOver(world: World): boolean {
  return world.tick >= GENERATION_TICKS || world.verdict !== null;
}

// Supply, prices and safety in every region, from where the economy stands now.
function checkNeeds(world: World): void {
  const e = world.economy;
  world.regions.forEach((r, i) => {
    const t = regionTotals(r);
    updateNeeds(r, REGIONS[i], {
      policy: policyIn(world, i),
      tick: world.tick,
      priceLevel: e.priceLevel,
      machine: machineProductivity(e.capability),
      jobless: t.unemployment,
      trust: t.trust,
    });
  });
}

// What pilots and regional laws cost the budget beyond national policy: payments and programmes in their regions.
function pilotCost(world: World): number {
  const p = world.policy;
  let extra = 0;
  world.regions.forEach((r, i) => {
    const rp = policyIn(world, i);
    if (rp === p) return;
    const t = regionTotals(r);
    const adults = t.workforce + t.retired;
    const jobless = t.workforce - t.employed;
    extra += adults * (Math.max(0, rp.ubi - p.ubi) + Math.max(0, rp.dividend - p.dividend));
    extra += jobless * Math.max(0, rp.benefit - p.benefit);
    extra += Math.floor((jobless * Math.max(0, rp.purpose - p.purpose) * PURPOSE_COST) / 1000);
    extra += t.population * Math.max(0, rp.policing - p.policing);
    extra += Math.floor((t.population * HOME_COST * Math.max(0, rp.housingBuild - p.housingBuild)) / 1000 / WEEKS_PER_YEAR);
    extra += Math.floor((jobless * Math.max(0, rp.jobGuarantee - p.jobGuarantee) * p.minWage) / 1000);
    extra += Math.floor((t.population * Math.max(0, rp.healthBuild - p.healthBuild)) / 10);
    extra += t.population * Math.max(0, rp.ruralAid - p.ruralAid);
  });
  return extra;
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
    support: world.politics.poll[PLAYER],
    seats: world.politics.seats[PLAYER],
    regionMood: world.regions.map((r) => regionTotals(r).mood),
  });
}

// One week: laws take effect, automation advances, the labour market moves, needs are re-priced, the
// economy runs and moods follow. Supply and prices of needs move every four weeks, wages each quarter,
// and people age at the turn of the year. Then politics, events and the check for an ending.
export function step(world: World): void {
  if (isOver(world)) return;
  world.tick += 1;
  world.policy = derivePolicy(world.basePolicy, world.legislation, world.tick);
  const e = world.economy;
  e.capability = growCapability(e.capability, world.policy);
  const index = outputIndex(e);
  world.regions.forEach((r, i) => {
    updateAdoption(r, i, e.capability, world.policy);
    adjustEmployment(r, index, world.policy.workweek);
    retrain(r, index, policyIn(world, i));
    if (world.tick % WAGE_WEEKS === 0) adjustWages(r, world.policy);
  });
  if (world.tick % NEED_WEEKS === 0) checkNeeds(world);
  else world.regions.forEach((r, i) => priceNeeds(r, REGIONS[i], policyIn(world, i), e.priceLevel));
  runEconomy(world.regions, e, world.policy, pilotCost(world));
  world.regions.forEach((r, i) => updateMood(r, livingIn(world, i)));
  if (world.tick % WEEKS_PER_YEAR === 0) world.regions.forEach((r, i) => ageOneYear(r, REGIONS[i]));
  runPolitics(world);
  if (world.tick % POLL_WEEKS === 0) monthly(world);
  if (world.tick % SAMPLE_WEEKS === 0) record(world);
  if (world.tick >= GENERATION_TICKS && !world.verdict) world.verdict = judge(world, null);
}

// How the government is judged at the polls: by mood, or by output, whichever the nation measures.
function governmentScore(world: World, mood: number): number {
  const pol = world.politics;
  if (world.policy.measure === 1) return mood - pol.moodAtElection;
  return Math.floor((outputIndex(world.economy) - pol.outputAtElection) / 4);
}

// Influence each week, polls each month, the political year, and elections every four years.
function runPolitics(world: World): void {
  const pol = world.politics;
  pol.influence = Math.min(INFLUENCE_CAP, pol.influence + influenceIncome(pol));
  if (pol.government.includes(PLAYER)) pol.govWeeks += 1;
  const mood = nationTotals(world).mood;
  const score = governmentScore(world, mood);
  if (world.tick % POLL_WEEKS === 0) {
    takePoll(pol, world.regions, score, termServed(pol, world.tick));
    settleRecognition(pol);
  }
  if (world.tick % WEEKS_PER_YEAR === 0) {
    for (const d of politicalYear(pol, world.regions, world.rng)) {
      const party = PARTIES[d.politician.party].name;
      const role = d.politician.leader ? `leader of ${party}` : `of ${party}`;
      const why = d.reason === 'retired' ? 'retires' : d.reason === 'died' ? 'has died' : 'resigns in disgrace';
      say(world, `${d.politician.name}, ${role}, ${why}.`, d.politician.party === PLAYER ? 'bad' : 'neutral', 'people');
    }
    recordLeader(pol, world.tick);
    entrench(world.legislation, mood, world.tick);
    // Governments led by other parties bring a law every other year.
    if (world.rules.agenda && (world.tick / WEEKS_PER_YEAR) % 2 === 0) governmentYear(world, mood);
  }
  if (world.tick >= pol.nextElection) {
    const before = pol.seats[PLAYER];
    holdElection(pol, world.regions, score, mood, outputIndex(world.economy));
    pol.nextElection += TERM_WEEKS;
    const gov = pol.government.map((p) => PARTIES[p].name).join(', ');
    const seats = pol.seats[PLAYER];
    say(world, `Election: New Dawn wins ${seats} seat${seats === 1 ? '' : 's'} (was ${before}). Government: ${gov}.`, seats > before ? 'good' : seats < before ? 'bad' : 'neutral', 'election');
    for (const x of dropLostPilots(world.legislation, pol)) {
      say(world, `The ${lawById(x.law)?.name} pilot in ${REGIONS[x.region].name} ends: New Dawn no longer governs there.`, 'bad', 'pilot');
    }
  }
}

// Once a year a government led by another party pursues its own agenda.
function governmentYear(world: World, mood: number): void {
  const pol = world.politics;
  const item = governmentAgenda(pol, world.legislation, debtRatio(world.economy));
  if (!item) return;
  const head = PARTIES[governmentHead(pol)].name;
  if (item.repeal) {
    const v = repealVote(pol, world.legislation, item.def, world.tick);
    if (v.passed) repealLaw(world.legislation, item.def.id);
    say(world, `${head} moves to repeal ${item.def.name}: ${v.passed ? 'repealed' : 'the law survives'} (${v.yes} to ${v.no}).`, v.passed ? 'bad' : 'good', 'law');
    return;
  }
  const v = holdVote(pol, world.legislation, item.def, 'government', world.tick);
  if (v.passed) {
    enact(world.legislation, item.def, world.tick, mood);
    stake(world, item.def.id);
  }
  say(world, `The government brings ${item.def.name}: ${v.passed ? 'passed' : 'defeated'} (${v.yes} to ${v.no}).`, 'neutral', 'law');
}

// Every four weeks: pilots are judged, the advisor's record is checked, events happen, and the
// country is checked for an early end.
function monthly(world: World): void {
  const leg = world.legislation;
  const nation = nationTotals(world).mood;
  for (const r of judgePilots(leg, world.tick, (i) => regionTotals(world.regions[i]).mood, nation)) {
    const name = lawById(r.pilot.law)?.name;
    const where = REGIONS[r.pilot.region].name;
    if (r.lift >= 15) {
      world.politics.parties[PLAYER].recognition = Math.min(1000, world.politics.parties[PLAYER].recognition + 40);
      say(world, `The ${name} pilot in ${where} is a success: mood there is up ${Math.round(r.lift / 10)} points on the rest of the country.`, 'good', 'pilot');
    } else if (r.lift <= -15) say(world, `The ${name} pilot in ${where} disappoints.`, 'bad', 'pilot');
    else say(world, `The ${name} pilot in ${where} makes little difference either way.`, 'neutral', 'pilot');
  }
  for (const c of checkPredictions(world)) {
    say(world, `Four years on, the advisor's forecast for ${lawById(c.prediction.law)?.name} ${c.hit ? 'held up' : 'was wrong'}.`, c.hit ? 'good' : 'bad', 'advisor');
  }
  const pending = world.events.pending;
  if (pending && world.tick - pending.tick >= DECISION_WEEKS) {
    decide(world, governmentChoice(world, pending.event, governmentHead(world.politics)));
  }
  if (!world.events.pending && world.rules.events) {
    const i = rollEvent(world);
    if (i >= 0) {
      if (world.politics.government.includes(PLAYER)) {
        world.events.pending = { event: i, tick: world.tick };
        say(world, `${EVENTS[i].title}. The cabinet must respond.`, 'bad');
      } else {
        const choice = governmentChoice(world, i, governmentHead(world.politics));
        settle(world, i, choice);
        say(world, `${EVENTS[i].title}. ${EVENTS[i].options[choice].result}`);
      }
    }
  }
  warnDebt(world);
  world.strain = inCrisis(world) ? world.strain + POLL_WEEKS : 0;
  const early = earlyEnd(world, world.strain);
  if (early) world.verdict = judge(world, early);
}

// The news warns once each time debt crosses a danger line on its way up.
function warnDebt(world: World): void {
  const d = debtRatio(world.economy);
  const before = world.history.length > 0 ? world.history[world.history.length - 1].debtRatio : 0;
  for (const line of [1200, 1800, 2200]) {
    if (before < line && d >= line) {
      say(world, `Public debt passes ${line / 10}% of a year's output. Lenders are nervous${line >= 2200 ? '; the state is close to default' : ''}.`, 'bad', 'warning');
    }
  }
}

// Settles the event waiting on the cabinet with the chosen response.
export function decide(world: World, option: number): boolean {
  const pending = world.events.pending;
  if (!pending) return false;
  const ev = EVENTS[pending.event];
  const o = ev.options[option];
  if (!o) return false;
  settle(world, pending.event, option);
  world.events.pending = null;
  say(world, `${ev.title}: ${o.result}`);
  return true;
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
  const pol = world.politics;
  for (const p of pol.parties) for (const v of [...p.platform, ...p.boost, p.recognition, p.scandal, p.relation]) mix(v);
  for (const v of [...pol.seats, ...pol.poll, ...pol.government, ...pol.regionGov, pol.influence, pol.nextElection, pol.moodAtElection, pol.outputAtElection]) mix(v);
  for (const p of pol.politicians) for (const v of [p.id, p.party, p.age, p.profile, p.leader ? 1 : 0]) mix(v);
  const leg = world.legislation;
  for (const l of leg.laws) for (const v of [LAWS.findIndex((d) => d.id === l.id), l.passed, l.effective, l.entrenchment, l.moodAtPassing]) mix(v);
  for (const x of leg.pilots) for (const v of [LAWS.findIndex((d) => d.id === x.law), x.region, x.started, x.judged ? 1 : 0]) mix(v);
  for (const v of leg.evidence) mix(v);
  for (const v of world.events.last) mix(v);
  for (const v of world.events.chosen) mix(v + 1);
  mix(world.events.pending ? world.events.pending.event + 1 : 0);
  mix(world.strain);
  return h;
}
