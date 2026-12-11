// What the player's party can do with its influence, in or out of government.
// Every action is applied between weeks, so a run with the same actions replays exactly.
import { stake } from './advisor';
import { lawById } from './laws';
import {
  available,
  canPilot,
  enact,
  holdVote,
  lawState,
  PILOT_COST,
  proposalCost,
  repealLaw,
  REPEAL_COST,
  repealVote,
  startPilot,
} from './legislation';
import { PARTIES, PLAYER } from './parties';
import { REGIONS } from './regions';
import { nationTotals, regionTotals } from './stats';
import { decide, type NewsKind, type World } from './world';

export interface ActionDef {
  id: string;
  name: string;
  cost: number;
  blurb: string;
}

export const ACTIONS = {
  campaign: { id: 'campaign', name: 'Campaign', cost: 60, blurb: 'Rallies, doorsteps and local press in one region. Fades over a few years.' },
  media: { id: 'media', name: 'Media push', cost: 80, blurb: 'A national push to make the movement a household name.' },
  groom: { id: 'groom', name: 'Raise profile', cost: 40, blurb: 'Put one of your people in front of the cameras; the best known lead when the post falls vacant.' },
  sway: { id: 'sway', name: 'Court a party', cost: 50, blurb: 'Dinners, favours and quiet promises. Goodwill makes them likelier partners and allies.' },
} as const satisfies Record<string, ActionDef>;

export interface Outcome {
  ok: boolean;
  message: string;
}

export function note(world: World, text: string, tone: 'good' | 'bad' | 'neutral' = 'neutral', kind: NewsKind = 'movement'): void {
  world.news.push({ tick: world.tick, text, tone, kind });
}

function spend(world: World, cost: number): Outcome | null {
  if (world.politics.influence < cost) return { ok: false, message: `Needs ${cost} influence; you have ${world.politics.influence}.` };
  world.politics.influence -= cost;
  return null;
}

export function campaign(world: World, region: number): Outcome {
  world.journal.push({ t: world.tick, a: 'campaign', region });
  if (region < 0 || region >= REGIONS.length) return { ok: false, message: 'Choose a region first.' };
  const fail = spend(world, ACTIONS.campaign.cost);
  if (fail) return fail;
  const p = world.politics.parties[PLAYER];
  p.boost[region] = Math.min(600, p.boost[region] + 150);
  p.recognition = Math.min(1000, p.recognition + 15);
  note(world, `New Dawn campaigns across ${REGIONS[region].name}.`);
  return { ok: true, message: `Campaigning in ${REGIONS[region].name}.` };
}

export function mediaPush(world: World): Outcome {
  world.journal.push({ t: world.tick, a: 'media' });
  const fail = spend(world, ACTIONS.media.cost);
  if (fail) return fail;
  const p = world.politics.parties[PLAYER];
  p.recognition = Math.min(1000, p.recognition + 60);
  note(world, 'New Dawn is all over the news this week.');
  return { ok: true, message: 'The movement is in the headlines.' };
}

export function groom(world: World, politicianId: number): Outcome {
  world.journal.push({ t: world.tick, a: 'groom', id: politicianId });
  const who = world.politics.politicians.find((p) => p.id === politicianId && p.party === PLAYER);
  if (!who) return { ok: false, message: 'Only your own people can be put forward.' };
  const fail = spend(world, ACTIONS.groom.cost);
  if (fail) return fail;
  who.profile = Math.min(1000, who.profile + 150);
  return { ok: true, message: `${who.name} is getting noticed.` };
}

export function sway(world: World, party: number): Outcome {
  world.journal.push({ t: world.tick, a: 'sway', party });
  if (party === PLAYER || party < 0 || party >= PARTIES.length) return { ok: false, message: 'Choose another party.' };
  const fail = spend(world, ACTIONS.sway.cost);
  if (fail) return fail;
  const ps = world.politics.parties[party];
  ps.relation = Math.min(1000, ps.relation + 120);
  return { ok: true, message: `${PARTIES[party].name} warms to New Dawn.` };
}

// Brings a law to a vote. In government it is a government bill and partners tend to hold together;
// from opposition it is a private bill that needs wider goodwill.
export function proposeLaw(world: World, id: string): Outcome {
  world.journal.push({ t: world.tick, a: 'propose', law: id });
  const def = lawById(id);
  const leg = world.legislation;
  if (!def) return { ok: false, message: 'No such law.' };
  if (!available(leg, def)) return { ok: false, message: lawState(leg, id) ? `${def.name} is already law.` : `${def.name} needs other laws first.` };
  const fail = spend(world, proposalCost(world.politics, def));
  if (fail) return fail;
  const mood = nationTotals(world).mood;
  const v = holdVote(world.politics, leg, def, 'player', world.tick);
  if (v.passed) {
    enact(leg, def, world.tick, mood);
    stake(world, id);
    world.politics.parties[PLAYER].recognition = Math.min(1000, world.politics.parties[PLAYER].recognition + 20);
  }
  note(world, `New Dawn brings ${def.name} to a vote: ${v.passed ? 'passed' : 'defeated'}, ${v.yes} to ${v.no}.`, v.passed ? 'good' : 'bad', 'law');
  return { ok: v.passed, message: `${def.name} ${v.passed ? 'passes' : 'is defeated'}, ${v.yes} to ${v.no}.` };
}

// Only a government can repeal. Laws that have dug in are hard to shift.
export function repealByPlayer(world: World, id: string): Outcome {
  world.journal.push({ t: world.tick, a: 'repeal', law: id });
  const def = lawById(id);
  const leg = world.legislation;
  if (!def || !lawState(leg, id)) return { ok: false, message: 'That is not law.' };
  if (!world.politics.government.includes(PLAYER)) return { ok: false, message: 'Only a government can bring a repeal.' };
  const fail = spend(world, REPEAL_COST);
  if (fail) return fail;
  const v = repealVote(world.politics, leg, def, world.tick, 'player');
  if (v.passed) repealLaw(leg, id);
  note(world, `New Dawn moves to repeal ${def.name}: ${v.passed ? 'repealed' : 'the law survives'}, ${v.yes} to ${v.no}.`, 'neutral', 'law');
  return { ok: v.passed, message: `${def.name} ${v.passed ? 'is repealed' : 'survives'}, ${v.yes} to ${v.no}.` };
}

// A region New Dawn governs tries a law on its own, at national expense, and is judged after two years.
export function pilotLaw(world: World, id: string, region: number): Outcome {
  world.journal.push({ t: world.tick, a: 'pilot', law: id, region });
  const def = lawById(id);
  if (!def) return { ok: false, message: 'No such law.' };
  const why = canPilot(world.politics, world.legislation, def, region);
  if (why) return { ok: false, message: why };
  const fail = spend(world, PILOT_COST);
  if (fail) return fail;
  startPilot(world.legislation, def, region, world.tick, regionTotals(world.regions[region]).mood, nationTotals(world).mood);
  note(world, `${REGIONS[region].name} begins a pilot of ${def.name}.`, 'good', 'pilot');
  return { ok: true, message: `Piloting ${def.name} in ${REGIONS[region].name}.` };
}

// The cabinet's answer to the crisis waiting on it.
export function respond(world: World, option: number): Outcome {
  world.journal.push({ t: world.tick, a: 'respond', option });
  const ok = decide(world, option);
  return ok ? { ok: true, message: 'The cabinet has decided.' } : { ok: false, message: 'Nothing is waiting on the cabinet.' };
}
