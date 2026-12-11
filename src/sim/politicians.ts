// Politicians: people with their own charisma, integrity and convictions. They age, retire, fall to
// scandal and are replaced; each party's leader is whoever stands highest when the post falls vacant.
import { personName } from './names';
import { AXIS_COUNT, PARTY_COUNT, PLAYER } from './parties';
import { nextInt, type Rng } from './rng';

export interface Politician {
  id: number;
  name: string;
  party: number;
  age: number;
  // 0-1000 each. Charisma wins votes; integrity keeps scandal away; profile is how well known they are.
  charisma: number;
  integrity: number;
  profile: number;
  // The question they care most about, and which way they lean on it (-1 or 1).
  axis: number;
  lean: number;
  leader: boolean;
}

// How many notable politicians each party keeps: the player's movement has a bigger cast to follow.
export const PLAYER_ROSTER = 6;
export const OTHER_ROSTER = 3;
const RETIRE_FROM = 66;

export function makePolitician(rng: Rng, id: number, party: number, minAge: number, maxAge: number): Politician {
  return {
    id,
    name: personName(rng),
    party,
    age: minAge + nextInt(rng, maxAge - minAge + 1),
    charisma: 250 + nextInt(rng, 651),
    integrity: 250 + nextInt(rng, 701),
    profile: 100 + nextInt(rng, 301),
    axis: nextInt(rng, AXIS_COUNT),
    lean: nextInt(rng, 2) === 0 ? -1 : 1,
    leader: false,
  };
}

export function rosterSize(party: number): number {
  return party === PLAYER ? PLAYER_ROSTER : OTHER_ROSTER;
}

export function leaderOf(list: readonly Politician[], party: number): Politician | undefined {
  return list.find((p) => p.party === party && p.leader);
}

// The member with the highest profile plus charisma takes over; the earliest id wins a tie.
export function chooseLeader(list: Politician[], party: number): Politician | undefined {
  let best: Politician | undefined;
  for (const p of list) {
    if (p.party !== party) continue;
    p.leader = false;
    if (!best || p.profile + p.charisma > best.profile + best.charisma) best = p;
  }
  if (best) best.leader = true;
  return best;
}

export function startingPoliticians(rng: Rng): Politician[] {
  const list: Politician[] = [];
  for (let party = 0; party < PARTY_COUNT; party++) {
    for (let i = 0; i < rosterSize(party); i++) list.push(makePolitician(rng, list.length, party, 32, 62));
    chooseLeader(list, party);
  }
  return list;
}

export interface Departure {
  politician: Politician;
  reason: 'retired' | 'scandal' | 'died';
}

// A year passes for every politician. Some retire, some fall to scandal, a few die; each is replaced by a
// newcomer, and any party that lost its leader chooses another. Returns who left and why.
export function agePoliticians(list: Politician[], rng: Rng, nextId: () => number): Departure[] {
  const gone: Departure[] = [];
  for (const p of list) {
    p.age += 1;
    let reason: Departure['reason'] | null = null;
    if (p.age >= RETIRE_FROM + (p.id % 6)) reason = 'retired';
    else if (nextInt(rng, 1000) < Math.floor((1000 - p.integrity) / 30)) reason = 'scandal';
    else if (p.age > 70 && nextInt(rng, 1000) < (p.age - 70) * 8) reason = 'died';
    if (reason) gone.push({ politician: { ...p }, reason });
  }
  for (const d of gone) {
    const i = list.findIndex((p) => p.id === d.politician.id);
    list.splice(i, 1, makePolitician(rng, nextId(), d.politician.party, 28, 45));
  }
  for (let party = 0; party < PARTY_COUNT; party++) {
    if (!leaderOf(list, party)) chooseLeader(list, party);
  }
  return gone;
}

// How much a party's leader adds to its appeal, per mille (900 for the dullest, 1100 for the most charismatic).
export function leaderAppeal(list: readonly Politician[], party: number): number {
  const l = leaderOf(list, party);
  return 900 + Math.floor((l ? l.charisma : 500) / 5);
}
