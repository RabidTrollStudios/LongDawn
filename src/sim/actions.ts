// What the player's party can do with its influence, in or out of government.
// Every action is applied between weeks, so a run with the same actions replays exactly.
import { PARTIES, PLAYER } from './parties';
import { REGIONS } from './regions';
import type { World } from './world';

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

export function note(world: World, text: string, tone: 'good' | 'bad' | 'neutral' = 'neutral'): void {
  world.news.push({ tick: world.tick, text, tone });
}

function spend(world: World, cost: number): Outcome | null {
  if (world.politics.influence < cost) return { ok: false, message: `Needs ${cost} influence; you have ${world.politics.influence}.` };
  world.politics.influence -= cost;
  return null;
}

export function campaign(world: World, region: number): Outcome {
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
  const fail = spend(world, ACTIONS.media.cost);
  if (fail) return fail;
  const p = world.politics.parties[PLAYER];
  p.recognition = Math.min(1000, p.recognition + 60);
  note(world, 'New Dawn is all over the news this week.');
  return { ok: true, message: 'The movement is in the headlines.' };
}

export function groom(world: World, politicianId: number): Outcome {
  const who = world.politics.politicians.find((p) => p.id === politicianId && p.party === PLAYER);
  if (!who) return { ok: false, message: 'Only your own people can be put forward.' };
  const fail = spend(world, ACTIONS.groom.cost);
  if (fail) return fail;
  who.profile = Math.min(1000, who.profile + 150);
  return { ok: true, message: `${who.name} is getting noticed.` };
}

export function sway(world: World, party: number): Outcome {
  if (party === PLAYER || party < 0 || party >= PARTIES.length) return { ok: false, message: 'Choose another party.' };
  const fail = spend(world, ACTIONS.sway.cost);
  if (fail) return fail;
  const ps = world.politics.parties[party];
  ps.relation = Math.min(1000, ps.relation + 120);
  return { ok: true, message: `${PARTIES[party].name} warms to New Dawn.` };
}
