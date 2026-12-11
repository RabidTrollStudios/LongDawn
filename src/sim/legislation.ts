// Passing, repealing and piloting laws. Every bill goes to a vote: parties back what sits close to
// their own platforms, coalition partners hold together for government bills, and goodwill and
// evidence from pilots can carry a bill over the line. Laws that have run for years and visibly
// helped people dig in, and become hard to repeal.
import { WEEKS_PER_YEAR } from './clock';
import { lawById, lawIndex, LAWS, type LawDef } from './laws';
import { distance, PARTIES, PLAYER } from './parties';
import { leaderOf } from './politicians';
import type { Policy } from './policy';
import { MAJORITY, type Politics } from './politics';
import { REGIONS } from './regions';

export interface LawState {
  id: string;
  passed: number;
  effective: number;
  entrenchment: number;
  moodAtPassing: number;
}

export interface Pilot {
  law: string;
  region: number;
  started: number;
  regionMood: number;
  nationMood: number;
  judged: boolean;
}

export interface Vote {
  tick: number;
  law: string;
  repeal: boolean;
  sponsor: 'government' | 'player';
  yes: number;
  no: number;
  passed: boolean;
  // Per party: true for yes.
  ayes: boolean[];
}

export interface Legislation {
  laws: LawState[];
  pilots: Pilot[];
  // Extra tolerance each law has earned from pilots, by law index.
  evidence: number[];
  votes: Vote[];
}

export const PILOT_WEEKS = 2 * WEEKS_PER_YEAR;
// Debt, per mille of a year's output, at which governments turn to raising money or cutting.
export const DEBT_ALARM = 1200;
// How close to its own platform a law must sit for another party's government to bring it.
export const AGENDA_REACH = 250;
// Influence costs.
export const PROPOSE_COST = 100;
export const PRIVATE_BILL_COST = 150;
export const REPEAL_COST = 80;
export const PILOT_COST = 120;
// Extra cost when the player's own leader is against the bill.
export const CONVICTION_COST = 50;

export function startLegislation(): Legislation {
  return { laws: [], pilots: [], evidence: LAWS.map(() => 0), votes: [] };
}

export function lawState(leg: Legislation, id: string): LawState | undefined {
  return leg.laws.find((l) => l.id === id);
}

export function isActive(leg: Legislation, id: string, tick: number): boolean {
  const s = lawState(leg, id);
  return !!s && s.effective <= tick;
}

// A law can be brought forward if it has not passed and everything it needs has.
export function available(leg: Legislation, def: LawDef): boolean {
  if (lawState(leg, def.id)) return false;
  return (def.requires ?? []).every((r) => !!lawState(leg, r));
}

function applyLaw(p: Policy, def: LawDef): void {
  Object.assign(p, def.set);
  for (const [k, v] of Object.entries(def.add ?? {})) p[k as keyof Policy] += v;
}

// The policy in force: the base, then every law in effect in the order passed.
export function derivePolicy(base: Policy, leg: Legislation, tick: number): Policy {
  const p = { ...base };
  for (const l of leg.laws) {
    const def = lawById(l.id);
    if (def && !def.region && l.effective <= tick) applyLaw(p, def);
  }
  return p;
}

// The policy in force in one region: the nation's, plus any pilots running there and any law passed
// for that region alone.
export function regionPolicy(national: Policy, leg: Legislation, region: number, tick: number): Policy {
  const pilots = leg.pilots.filter((x) => x.region === region && x.started <= tick);
  const local = leg.laws.filter((l) => l.effective <= tick && lawById(l.id)?.region === REGIONS[region].id);
  if (pilots.length === 0 && local.length === 0) return national;
  const p = { ...national };
  for (const x of pilots) {
    const def = lawById(x.law);
    if (def) applyLaw(p, def);
  }
  for (const l of local) applyLaw(p, lawById(l.id)!);
  return p;
}

export function governmentHead(pol: Politics): number {
  return pol.government.reduce((best, p) => (pol.seats[p] > pol.seats[best] ? p : best), pol.government[0]);
}

// How a party votes. sponsor is who brought the bill: the government, or the player from opposition.
export function partyBacks(pol: Politics, leg: Legislation, party: number, def: LawDef, sponsor: 'government' | 'player'): boolean {
  const d = distance(def.position, pol.parties[party].platform) - leg.evidence[lawIndex(def.id)];
  if (party === PLAYER && sponsor === 'player') return true;
  const goodwill = party === PLAYER ? 0 : Math.floor((pol.parties[party].relation - 500) / 2);
  const inGov = pol.government.includes(party);
  if (sponsor === 'government') return inGov ? d < 700 : d < 350;
  const playerInGov = pol.government.includes(PLAYER);
  if (playerInGov && inGov) return d < 750 + goodwill;
  return d < 350 + goodwill;
}

export function holdVote(pol: Politics, leg: Legislation, def: LawDef, sponsor: 'government' | 'player', tick: number): Vote {
  const ayes = PARTIES.map((_, p) => partyBacks(pol, leg, p, def, sponsor));
  const yes = ayes.reduce((a, aye, p) => a + (aye ? pol.seats[p] : 0), 0);
  const vote: Vote = { tick, law: def.id, repeal: false, sponsor, yes, no: 200 - yes, passed: yes >= MAJORITY, ayes };
  leg.votes.push(vote);
  return vote;
}

export function enact(leg: Legislation, def: LawDef, tick: number, mood: number): void {
  for (const r of def.replaces ?? []) repealLaw(leg, r);
  leg.laws.push({ id: def.id, passed: tick, effective: tick + def.delay, entrenchment: 0, moodAtPassing: mood });
  leg.pilots = leg.pilots.filter((x) => x.law !== def.id);
}

export function repealLaw(leg: Legislation, id: string): void {
  leg.laws = leg.laws.filter((l) => l.id !== id);
  // Laws that needed this one fall with it.
  for (const def of LAWS) {
    if ((def.requires ?? []).includes(id) && lawState(leg, def.id)) repealLaw(leg, def.id);
  }
}

// A repeal passes if enough seats belong to parties that dislike the law more than it has dug in.
export function repealVote(pol: Politics, leg: Legislation, def: LawDef, tick: number, sponsor: Vote['sponsor'] = 'government'): Vote {
  const dug = lawState(leg, def.id)?.entrenchment ?? 0;
  const ayes = PARTIES.map((_, p) => distance(def.position, pol.parties[p].platform) > 600 + Math.floor(dug / 2));
  const yes = ayes.reduce((a, aye, p) => a + (aye ? pol.seats[p] : 0), 0);
  const vote: Vote = { tick, law: def.id, repeal: true, sponsor, yes, no: 200 - yes, passed: yes >= MAJORITY, ayes };
  leg.votes.push(vote);
  return vote;
}

// What the player pays to bring a bill: more from opposition, more if their own leader is against it.
export function proposalCost(pol: Politics, def: LawDef): number {
  const base = pol.government.includes(PLAYER) ? PROPOSE_COST : PRIVATE_BILL_COST;
  const leader = leaderOf(pol.politicians, PLAYER);
  const against = leader && leader.lean * def.position[leader.axis] < -300;
  return base + (against ? CONVICTION_COST : 0);
}

// Once a year laws in effect dig in: more if mood has risen since they passed.
export function entrench(leg: Legislation, mood: number, tick: number): void {
  for (const l of leg.laws) {
    if (l.effective > tick) continue;
    l.entrenchment = Math.min(1000, l.entrenchment + 80 + (mood > l.moodAtPassing ? 80 : 0));
  }
}

export interface AgendaItem {
  def: LawDef;
  repeal: boolean;
}

// What a government led by another party wants this year: repeal what it hates and has not dug in,
// else pass the law closest to its heart. With the debt dangerously high (debt per mille of a year's
// output), it looks only for laws that raise money or cut spending, and accepts ones further from its heart.
export function governmentAgenda(pol: Politics, leg: Legislation, debt = 0): AgendaItem | null {
  const head = governmentHead(pol);
  if (head === PLAYER) return null;
  const platform = pol.parties[head].platform;
  const squeezed = debt > DEBT_ALARM;
  for (const l of leg.laws) {
    const def = lawById(l.id);
    if (def && l.entrenchment < 400 && distance(def.position, platform) > 1000) return { def, repeal: true };
  }
  let best: LawDef | null = null;
  let bestDist = squeezed ? 900 : AGENDA_REACH;
  for (const def of LAWS) {
    if (!available(leg, def)) continue;
    if (squeezed && !def.fiscal) continue;
    const d = distance(def.position, platform);
    if (d < bestDist) {
      best = def;
      bestDist = d;
    }
  }
  return best ? { def: best, repeal: false } : null;
}

export function canPilot(pol: Politics, leg: Legislation, def: LawDef, region: number): string | null {
  if (!def.pilot) return 'This law cannot be tried in one region.';
  if (region < 0) return 'Choose a region first.';
  if (pol.regionGov[region] !== PLAYER) return `New Dawn does not govern ${REGIONS[region].name}.`;
  if (lawState(leg, def.id)) return 'This law already covers the whole nation.';
  if (leg.pilots.some((x) => x.law === def.id && x.region === region)) return 'Already piloting here.';
  return null;
}

export function startPilot(leg: Legislation, def: LawDef, region: number, tick: number, regionMood: number, nationMood: number): void {
  leg.pilots.push({ law: def.id, region, started: tick + Math.floor(def.delay / 2), regionMood, nationMood, judged: false });
}

export interface PilotResult {
  pilot: Pilot;
  // Region mood change beyond the nation's.
  lift: number;
}

// After two years a pilot is judged against the rest of the nation; a clear success makes the law
// easier to pass everywhere.
export function judgePilots(leg: Legislation, tick: number, regionMood: (r: number) => number, nationMood: number): PilotResult[] {
  const out: PilotResult[] = [];
  for (const x of leg.pilots) {
    if (x.judged || tick - x.started < PILOT_WEEKS) continue;
    x.judged = true;
    const lift = regionMood(x.region) - x.regionMood - (nationMood - x.nationMood);
    const i = lawIndex(x.law);
    if (lift >= 15) leg.evidence[i] = Math.min(600, leg.evidence[i] + 250);
    else if (lift <= -15) leg.evidence[i] = Math.max(-300, leg.evidence[i] - 100);
    out.push({ pilot: x, lift });
  }
  return out;
}

// Pilots end in regions the player's party no longer governs.
export function dropLostPilots(leg: Legislation, pol: Politics): Pilot[] {
  const lost = leg.pilots.filter((x) => pol.regionGov[x.region] !== PLAYER);
  leg.pilots = leg.pilots.filter((x) => pol.regionGov[x.region] === PLAYER);
  return lost;
}
