// Politics: what each group of voters wants, how they vote, how seats are won region by region,
// which parties form a government, and how platforms drift over a generation.
import { WEEKS_PER_YEAR } from './clock';
import { BAND_COUNT, clamp, cohortIndex, split, type RegionState } from './people';
import { AXIS_COUNT, distance, PARTIES, PARTY_COUNT, PLAYER } from './parties';
import { agePoliticians, leaderAppeal, startingPoliticians, type Departure, type Politician } from './politicians';
import { REGIONS } from './regions';
import type { Rng } from './rng';
import { SECTOR_COUNT, SECTORS } from './sectors';

export const SEATS = 200;
export const MAJORITY = SEATS / 2 + 1;
export const TERM_WEEKS = 4 * WEEKS_PER_YEAR;
export const POLL_WEEKS = 4;
// Influence the player can bank at most.
export const INFLUENCE_CAP = 999;

export interface PartyState {
  platform: number[];
  recognition: number;
  // Extra appeal from campaigning, per region, per mille above 1000.
  boost: number[];
  // Weeks left under a scandal's shadow.
  scandal: number;
  // Goodwill toward the player's party, per mille (500 = neutral).
  relation: number;
}

export interface Politics {
  parties: PartyState[];
  seats: number[];
  regionSeats: number[][];
  // Latest poll, per mille of the vote: nationally and per region.
  poll: number[];
  regionPoll: number[][];
  government: number[];
  regionGov: number[];
  politicians: Politician[];
  nextPolitician: number;
  influence: number;
  nextElection: number;
  // Mood and output when the government took office, to judge it by.
  moodAtElection: number;
  outputAtElection: number;
  elections: number;
  // A record, not read by the simulation: New Dawn's leaders over the years, and its weeks in government.
  dawnLeaders: LeaderTerm[];
  govWeeks: number;
}

export interface LeaderTerm {
  name: string;
  from: number;
  to: number | null;
}

// Notes a change of New Dawn's leader in the record.
export function recordLeader(pol: Politics, tick: number): void {
  const leader = pol.politicians.find((x) => x.party === PLAYER && x.leader);
  const last = pol.dawnLeaders[pol.dawnLeaders.length - 1];
  if (!leader || (last && last.name === leader.name && last.to === null)) return;
  if (last && last.to === null) last.to = tick;
  pol.dawnLeaders.push({ name: leader.name, from: tick, to: null });
}

export interface VoterGroup {
  people: number;
  ideal: number[];
  trust: number;
}

export function startPolitics(rng: Rng): Politics {
  const politicians = startingPoliticians(rng);
  return {
    parties: PARTIES.map((p) => ({ platform: [...p.platform], recognition: p.recognition, boost: REGIONS.map(() => 0), scandal: 0, relation: 500 })),
    seats: PARTIES.map(() => 0),
    regionSeats: REGIONS.map(() => PARTIES.map(() => 0)),
    poll: PARTIES.map(() => 0),
    regionPoll: REGIONS.map(() => PARTIES.map(() => 0)),
    government: [],
    regionGov: REGIONS.map(() => 0),
    politicians,
    nextPolitician: politicians.length,
    influence: 100,
    nextElection: TERM_WEEKS,
    moodAtElection: 0,
    outputAtElection: 1000,
    elections: 0,
    dawnLeaders: [],
    govWeeks: 0,
  };
}

// What a group of voters wants, from where they stand: work, pay, whether machines threaten them,
// and whether they can afford a decent life.
export function voterGroups(region: RegionState): VoterGroup[] {
  const groups: VoterGroup[] = [];
  const afford = region.needs.afford;
  const welfareNeed = 100 + Math.floor(((1000 - afford) * 800) / 1000);
  for (let s = 0; s < SECTOR_COUNT; s++) {
    const fear = 300 - SECTORS[s].exposure * 6 + (SECTORS[s].id === 'tech' ? 300 : 0);
    for (let b = 0; b < BAND_COUNT; b++) {
      const c = region.cohorts[cohortIndex(s, b)];
      if (c.employed > 0) {
        const rich = c.wage > 2000 ? 300 : 0;
        groups.push({
          people: c.employed,
          ideal: [clamp(Math.floor(((1300 - c.wage) * 4) / 10), -800, 600), fear, clamp(welfareNeed - rich, -600, 900)],
          trust: c.trust,
        });
      }
      if (c.people > c.employed) groups.push({ people: c.people - c.employed, ideal: [500, -600, 700], trust: c.trust });
    }
  }
  groups.push({ people: region.retired, ideal: [100, -300, 500], trust: region.retiredTrust });
  return groups;
}

// How strongly each party appeals, per mille, before platforms are compared.
function appeal(pol: Politics, party: number, region: number, govMood: number): number {
  const p = pol.parties[party];
  let a = Math.floor((p.recognition * leaderAppeal(pol.politicians, party)) / 1000);
  a = Math.floor((a * (1000 + p.boost[region])) / 1000);
  if (p.scandal > 0) a = Math.floor((a * 800) / 1000);
  if (pol.government.includes(party)) a = Math.floor((a * clamp(1000 + govMood * 2, 700, 1300)) / 1000);
  return Math.max(1, a);
}

// Low trust drives voters away from the parties in power, more the longer they have held it (term is
// the share of the term served, per mille), and toward outsiders.
function trustFactor(party: number, gov: readonly number[], trust: number, term: number): number {
  if (gov.includes(party)) {
    const full = 1000 - clamp(600 + Math.floor((trust * 8) / 10), 600, 1000);
    return 1000 - Math.floor((full * term) / 1000);
  }
  if (party === PLAYER || PARTIES[party].id === 'heartland') return 1000 + Math.max(0, 450 - trust);
  return 1000;
}

// Each party's votes in a region. govMood is how much mood has moved since the government took office;
// term is how much of its term it has served, per mille.
export function regionVotes(pol: Politics, region: RegionState, r: number, govMood: number, term = 1000): number[] {
  const votes = PARTIES.map(() => 0);
  const appeals = PARTIES.map((_, p) => appeal(pol, p, r, govMood));
  for (const g of voterGroups(region)) {
    const turnout = 400 + Math.floor(g.trust / 2);
    const voters = Math.floor((g.people * turnout) / 1000);
    const weights = pol.parties.map((ps, p) => {
      const close = 2100 - distance(g.ideal, ps.platform);
      return Math.floor((Math.floor((close * close) / 100) * appeals[p] * trustFactor(p, pol.government, g.trust, term)) / 1_000_000);
    });
    split(voters, weights).forEach((v, p) => (votes[p] += v));
  }
  return votes;
}

function shares(votes: readonly number[]): number[] {
  const total = votes.reduce((a, b) => a + b, 0);
  return votes.map((v) => (total > 0 ? Math.floor((v * 1000) / total) : 0));
}

export function takePoll(pol: Politics, regions: readonly RegionState[], govMood: number, term = 1000): number[][] {
  const byRegion = regions.map((r, i) => regionVotes(pol, r, i, govMood, term));
  const national = PARTIES.map((_, p) => byRegion.reduce((a, v) => a + v[p], 0));
  pol.regionPoll = byRegion.map(shares);
  pol.poll = shares(national);
  return byRegion;
}

// Seats per region follow its adult population; then each region's seats go to parties by the D'Hondt method.
export function apportion(regions: readonly RegionState[]): number[] {
  return split(
    SEATS,
    regions.map((r) => r.retired + r.cohorts.reduce((a, c) => a + c.people, 0)),
  );
}

export function dHondt(seats: number, votes: readonly number[]): number[] {
  const won = votes.map(() => 0);
  for (let k = 0; k < seats; k++) {
    let best = 0;
    for (let p = 1; p < votes.length; p++) {
      if (votes[p] * (won[best] + 1) > votes[best] * (won[p] + 1)) best = p;
    }
    won[best] += 1;
  }
  return won;
}

// The largest party leads; it picks the majority coalition closest to its own platform, preferring
// fewer partners. Goodwill toward the player makes the player's party an easier partner.
export function formGovernment(pol: Politics): number[] {
  const order = PARTIES.map((_, p) => p).sort((a, b) => pol.seats[b] - pol.seats[a] || a - b);
  const lead = order[0];
  let best: number[] = [lead];
  let bestScore = Number.MAX_SAFE_INTEGER;
  for (let mask = 0; mask < 1 << PARTY_COUNT; mask++) {
    if (!(mask & (1 << lead))) continue;
    const members = PARTIES.map((_, p) => p).filter((p) => mask & (1 << p));
    const seats = members.reduce((a, p) => a + pol.seats[p], 0);
    if (seats < MAJORITY) continue;
    let score = 400 * (members.length - 1);
    for (const p of members) {
      score += distance(pol.parties[p].platform, pol.parties[lead].platform);
      if (p === PLAYER && lead !== PLAYER) score -= pol.parties[PLAYER].relation - 500;
    }
    if (score < bestScore) {
      bestScore = score;
      best = members;
    }
  }
  return best;
}

// govMood is how the government is judged (mood or output since it took office, by the nation's chosen measure).
export function holdElection(pol: Politics, regions: readonly RegionState[], govMood: number, mood: number, output = 1000): void {
  const byRegion = takePoll(pol, regions, govMood);
  const perRegion = apportion(regions);
  pol.regionSeats = byRegion.map((v, r) => dHondt(perRegion[r], v));
  pol.seats = PARTIES.map((_, p) => pol.regionSeats.reduce((a, s) => a + s[p], 0));
  pol.regionGov = byRegion.map((v) => v.indexOf(Math.max(...v)));
  pol.government = formGovernment(pol);
  pol.moodAtElection = mood;
  pol.outputAtElection = output;
  pol.elections += 1;
}

// Weekly influence for the player: from seats, regions governed, a place in government, and fame.
export function influenceIncome(pol: Politics): number {
  const regions = pol.regionGov.filter((p) => p === PLAYER).length;
  const inGov = pol.government.includes(PLAYER) ? 200 : 0;
  return Math.floor((pol.seats[PLAYER] * 10 + regions * 150 + inGov + Math.floor(pol.parties[PLAYER].recognition / 2)) / 100);
}

// How much of the current term has been served, per mille.
export function termServed(pol: Politics, tick: number): number {
  return clamp(1000 - Math.floor(((pol.nextElection - tick) * 1000) / TERM_WEEKS), 0, 1000);
}

export function inGovernment(pol: Politics): boolean {
  return pol.government.includes(PLAYER);
}

function weightedIdeal(regions: readonly RegionState[], pol: Politics, party: number): number[] | null {
  const sum = [0, 0, 0];
  let weight = 0;
  regions.forEach((r, i) => {
    const share = pol.regionPoll[i][party];
    for (const g of voterGroups(r)) {
      const w = Math.floor((g.people * share) / 1000);
      for (let a = 0; a < AXIS_COUNT; a++) sum[a] += g.ideal[a] * w;
      weight += w;
    }
  });
  return weight > 0 ? sum.map((v) => Math.floor(v / weight)) : null;
}

// Once a year every party drifts toward what its own voters want. The other parties are also pulled
// back toward what they were founded on; the player's party leans toward its leader's convictions instead.
export function driftPlatforms(pol: Politics, regions: readonly RegionState[]): void {
  pol.parties.forEach((ps, p) => {
    const ideal = weightedIdeal(regions, pol, p);
    if (!ideal) return;
    for (let a = 0; a < AXIS_COUNT; a++) {
      ps.platform[a] += Math.trunc((ideal[a] - ps.platform[a]) / (p === PLAYER ? 10 : 20));
      if (p !== PLAYER) ps.platform[a] += Math.trunc((PARTIES[p].platform[a] - ps.platform[a]) / 8);
    }
    if (p === PLAYER) {
      const leader = pol.politicians.find((x) => x.party === PLAYER && x.leader);
      if (leader) ps.platform[leader.axis] = clamp(ps.platform[leader.axis] + leader.lean * 25, -1000, 1000);
    }
  });
}

// The yearly round: politicians age and leave, scandals start, campaign boosts fade, platforms drift.
export function politicalYear(pol: Politics, regions: readonly RegionState[], rng: Rng): Departure[] {
  const gone = agePoliticians(pol.politicians, rng, () => pol.nextPolitician++);
  for (const d of gone) {
    if (d.reason === 'scandal' && d.politician.leader) pol.parties[d.politician.party].scandal = WEEKS_PER_YEAR;
  }
  for (const ps of pol.parties) ps.boost = ps.boost.map((b) => Math.floor((b * 85) / 100));
  driftPlatforms(pol, regions);
  return gone;
}

// Fame follows support: recognition drifts toward what the party's poll share earns it, a little each month.
export function settleRecognition(pol: Politics): void {
  const ps = pol.parties[PLAYER];
  const earned = clamp(150 + pol.poll[PLAYER] * 2, 150, 1000);
  if (ps.recognition < earned) ps.recognition += Math.max(1, Math.floor((earned - ps.recognition) / 48));
  else if (ps.recognition > earned) ps.recognition -= Math.max(1, Math.floor((ps.recognition - earned) / 48));
  for (const p of pol.parties) if (p.scandal > 0) p.scandal = Math.max(0, p.scandal - POLL_WEEKS);
}

export function partyIndex(id: string): number {
  return PARTIES.findIndex((p) => p.id === id);
}

export { PARTY_COUNT };
