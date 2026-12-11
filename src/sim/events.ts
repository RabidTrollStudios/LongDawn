// Crises and turning points. Each event has the conditions it can happen under, a monthly chance,
// and two or three responses with their effects as plain data. When New Dawn is in government the
// player chooses; otherwise the party leading the government picks the response closest to its views.
import { CAP_MAX } from './automation';
import { WEEKS_PER_YEAR } from './clock';
import { ownerShare } from './economy';
import { lawIndex } from './laws';
import { ENERGY, FOOD, HEALTH, HOUSING } from './needs';
import { clamp } from './people';
import { distance, PLAYER } from './parties';
import { regionIndex, REGIONS } from './regions';
import { nextInt } from './rng';
import { nationTotals } from './stats';
import type { World } from './world';

export interface Effect {
  // Added straight to every adult's mood or trust, then fading as they drift back.
  mood?: number;
  trust?: number;
  // Debt added, in weeks of output.
  debtWeeks?: number;
  capability?: number;
  // A need's price moves, everywhere or in the named regions.
  price?: { need: number; by: number; regions?: readonly string[] };
  // Homes lost or gained in a region, per mille of its stock.
  homes?: { region: string; by: number };
  // Owners' wealth changes, per mille.
  ownerWealth?: number;
  // Evidence for or against a law, which moves how parties vote on it.
  evidence?: { law: string; by: number };
  recognition?: number;
  influence?: number;
}

export interface EventOption {
  label: string;
  position: readonly [number, number, number];
  effect: Effect;
  result: string;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  // Chance per month while the event can happen, per mille.
  chance: number;
  // Years before it can happen again.
  cooldown: number;
  when(w: World): boolean;
  options: readonly EventOption[];
}

const cap = (w: World) => w.economy.capability;
const year = (w: World) => Math.floor(w.tick / WEEKS_PER_YEAR);

export const EVENTS: readonly EventDef[] = [
  {
    id: 'freight_crash', title: 'Convoy crash on the coast road', chance: 40, cooldown: 6,
    text: 'A convoy of driverless freight trucks jack-knifes near Port Calloway. Eleven people are hurt. Truckers who lost their jobs to these machines are on every news channel.',
    when: (w) => cap(w) > 200_000,
    options: [
      { label: 'Ground the fleet for an inquiry', position: [100, -600, 100], effect: { capability: -20_000, trust: 15 }, result: 'The fleet is grounded while inspectors look into the crash.' },
      { label: 'Keep the trucks rolling', position: [-400, 600, -200], effect: { trust: -20, mood: -10 }, result: 'The trucks keep rolling; the families are offered compensation.' },
    ],
  },
  {
    id: 'data_outage', title: 'The payments go dark', chance: 30, cooldown: 8,
    text: 'A fire at a single data centre takes card payments, wages and benefits offline for nine days. Shops close; people queue for cash.',
    when: (w) => cap(w) > 300_000,
    options: [
      { label: 'Emergency payments from the state', position: [400, 0, 600], effect: { debtWeeks: 1, trust: 15 }, result: 'Emergency payments keep households afloat until the systems return.' },
      { label: 'Leave it to the banks', position: [-600, 300, -500], effect: { mood: -25, trust: -15 }, result: 'The banks restore service in their own time.' },
    ],
  },
  {
    id: 'general_strike', title: 'General strike', chance: 80, cooldown: 4,
    text: 'The unions call the country out. Docks, depots and offices stand empty. Their demand: a share of what the machines make.',
    when: (w) => nationTotals(w).unemployment > 150 && nationTotals(w).trust < 380,
    options: [
      { label: 'Negotiate a settlement', position: [500, -300, 500], effect: { trust: 25, debtWeeks: 1, evidence: { law: 'dividend_fund', by: 150 } }, result: 'A settlement is reached; talk of a national fund grows louder.' },
      { label: 'Face them down', position: [-600, 400, -500], effect: { mood: -30, trust: -30 }, result: 'The strike is broken. The bitterness is not.' },
    ],
  },
  {
    id: 'breakthrough', title: 'A machine that does the junior lawyer\'s job', chance: 50, cooldown: 7,
    text: 'A lab unveils a system that drafts contracts, briefs and appeals as well as a newly qualified lawyer, at a thousandth of the cost.',
    when: (w) => cap(w) > 250_000 && cap(w) < 750_000,
    options: [
      { label: 'Welcome it', position: [-200, 800, 0], effect: { capability: 40_000, trust: -10 }, result: 'Firms rush to adopt it.' },
      { label: 'Call for caution and oversight', position: [100, -300, 200], effect: { capability: 15_000, evidence: { law: 'oversight_board', by: 200 } }, result: 'Calls for public oversight of the machines grow.' },
    ],
  },
  {
    id: 'capital_flight', title: 'Capital takes flight', chance: 60, cooldown: 5,
    text: 'Owners move money abroad, warning that taxes on automation have gone too far.',
    when: (w) => w.policy.capitalTax >= 300,
    options: [
      { label: 'Hold firm', position: [600, 0, 400], effect: { ownerWealth: -60, mood: -10 }, result: 'The government holds firm. Some money leaves for good.' },
      { label: 'Offer reliefs quietly', position: [-500, 200, -300], effect: { trust: -20, evidence: { law: 'automation_levy', by: -150 } }, result: 'Quiet reliefs are offered, and noticed.' },
    ],
  },
  {
    id: 'drought', title: 'Drought on the plains', chance: 25, cooldown: 5,
    text: 'The rains fail across Harrow Plains. Harvests are down by a third and food prices climb.',
    when: () => true,
    options: [
      { label: 'Release reserves and subsidise', position: [300, 0, 500], effect: { debtWeeks: 1, price: { need: FOOD, by: 80 } }, result: 'Reserves soften the blow.' },
      { label: 'Let prices find their level', position: [-500, 0, -400], effect: { price: { need: FOOD, by: 250 }, mood: -10 }, result: 'Food prices soar for a season.' },
    ],
  },
  {
    id: 'rent_protest', title: 'Tent city in Silverbay', chance: 60, cooldown: 4,
    text: 'Thousands camp in Silverbay\'s central park: nurses, teachers and bus drivers priced out of the city they keep running.',
    when: (w) => w.regions[regionIndex('silverbay')].needs.price[HOUSING] > 1300,
    options: [
      { label: 'Promise homes', position: [300, 200, 600], effect: { trust: 10, evidence: { law: 'build_homes', by: 200 } }, result: 'A promise of homes calms the park, for now.' },
      { label: 'Clear the park', position: [-500, 0, -400], effect: { trust: -25, mood: -10 }, result: 'Police clear the park at dawn.' },
    ],
  },
  {
    id: 'care_crisis', title: 'Care homes at breaking point', chance: 60, cooldown: 4,
    text: 'Waiting lists for care stretch to years; the old wait in hospital corridors.',
    when: (w) => w.regions.some((r) => r.needs.capacity[HEALTH] < 880),
    options: [
      { label: 'Emergency recruitment drive', position: [300, 0, 500], effect: { debtWeeks: 1, mood: 10 }, result: 'An emergency drive brings in carers.' },
      { label: 'Let families cope', position: [-500, 0, -500], effect: { mood: -20, trust: -10 }, result: 'Families are left to cope.' },
    ],
  },
  {
    id: 'grid_failure', title: 'Blackout', chance: 20, cooldown: 6,
    text: 'A heatwave overloads the grid. Cities go dark for two days; energy prices spike.',
    when: () => true,
    options: [
      { label: 'Cap prices and invest', position: [400, 100, 400], effect: { debtWeeks: 1, price: { need: ENERGY, by: 50 } }, result: 'Prices are capped while the grid is rebuilt.' },
      { label: 'Let the market ration power', position: [-500, 100, -400], effect: { price: { need: ENERGY, by: 250 }, mood: -10 }, result: 'Energy bills double for a while.' },
    ],
  },
  {
    id: 'cyberattack', title: 'Systems hijacked', chance: 40, cooldown: 6,
    text: 'An attack seizes the systems that schedule hospitals and freight. Nobody can say who, or how.',
    when: (w) => w.policy.oversight < 500 && cap(w) > 400_000,
    options: [
      { label: 'Fund public oversight', position: [200, -200, 200], effect: { debtWeeks: 1, evidence: { law: 'oversight_board', by: 250 } }, result: 'Oversight becomes the talk of parliament.' },
      { label: 'Trust the vendors to fix it', position: [-400, 500, -200], effect: { trust: -25 }, result: 'The vendors patch the hole and say little.' },
    ],
  },
  {
    id: 'rival_nation', title: 'Our neighbour goes all in', chance: 30, cooldown: 8,
    text: 'The neighbouring republic abolishes all limits on automation and promises to outproduce everyone.',
    when: (w) => year(w) > 4,
    options: [
      { label: 'Match them', position: [-300, 800, -100], effect: { capability: 30_000, trust: -5 }, result: 'Firms are told to keep pace.' },
      { label: 'Stay our own course', position: [100, -200, 200], effect: { trust: 5 }, result: 'The government keeps its own course.' },
    ],
  },
  {
    id: 'tax_scandal', title: 'Platform boss in tax scandal', chance: 50, cooldown: 5,
    text: 'Leaked papers show the richest owner of automated freight paid less tax than a bus driver.',
    when: (w) => ownerShare(w.economy) > 550,
    options: [
      { label: 'Prosecute', position: [500, 0, 300], effect: { trust: 25, ownerWealth: -30 }, result: 'Charges are brought.' },
      { label: 'Look away', position: [-600, 200, -300], effect: { trust: -25 }, result: 'Nothing happens, and everyone notices.' },
    ],
  },
  {
    id: 'robot_doctors', title: 'Machines that diagnose', chance: 40, cooldown: 8,
    text: 'Diagnostic systems now match the best specialists. Doctors\' unions want limits.',
    when: (w) => cap(w) > 550_000,
    options: [
      { label: 'Approve them everywhere', position: [-100, 700, 200], effect: { price: { need: HEALTH, by: -150 }, trust: -5 }, result: 'Clinics adopt the machines; waiting times fall.' },
      { label: 'Phase them in slowly', position: [200, -500, 200], effect: { price: { need: HEALTH, by: -50 }, trust: 10 }, result: 'The machines are phased in under doctors\' supervision.' },
    ],
  },
  {
    id: 'youth_unrest', title: 'Riots in the suburbs', chance: 60, cooldown: 4,
    text: 'Young people with no work and nothing to do take to the streets of Sunmeadow.',
    when: (w) => nationTotals(w).unemployment > 250 && w.policy.purpose < 400,
    options: [
      { label: 'Open the community centres', position: [300, 0, 500], effect: { debtWeeks: 1, evidence: { law: 'civic_service', by: 200 } }, result: 'Programmes for the young are set up in a hurry.' },
      { label: 'More police', position: [-500, 0, -300], effect: { trust: -15, evidence: { law: 'policing_up', by: 200 } }, result: 'Police patrols are doubled.' },
    ],
  },
  {
    id: 'festival', title: 'The festival of the long dawn', chance: 80, cooldown: 3,
    text: 'People with time on their hands have built something remarkable: a month-long festival of music, craft and invention in every town.',
    when: (w) => w.policy.purpose >= 400 && nationTotals(w).mood > 450,
    options: [
      { label: 'Fund it as a national celebration', position: [300, 200, 500], effect: { mood: 25, trust: 15, recognition: 30 }, result: 'The festival becomes a national celebration.' },
      { label: 'Let it grow on its own', position: [-200, 0, -100], effect: { mood: 15 }, result: 'The festival grows on its own.' },
    ],
  },
  {
    id: 'flood', title: 'Storm surge', chance: 20, cooldown: 6,
    text: 'A storm surge floods the harbour districts of Port Calloway.',
    when: () => true,
    options: [
      { label: 'Rebuild with public money', position: [400, 0, 500], effect: { debtWeeks: 1, homes: { region: 'calloway', by: -10 } }, result: 'Rebuilding begins at once.' },
      { label: 'Leave it to the insurers', position: [-500, 0, -500], effect: { homes: { region: 'calloway', by: -40 }, trust: -15 }, result: 'Insurers pay slowly, and many cannot afford to rebuild.' },
    ],
  },
  {
    id: 'dividend_day', title: 'The first dividend day', chance: 1000, cooldown: 40,
    text: 'For the first time, every adult in the nation receives a share of what the machines have made.',
    when: (w) => w.economy.paid > 0,
    options: [
      { label: 'Make it a public holiday', position: [400, 200, 600], effect: { mood: 20, trust: 20, recognition: 20 }, result: 'Dividend Day becomes a holiday.' },
      { label: 'Keep it quiet', position: [-300, 0, -100], effect: { trust: 10 }, result: 'The money arrives without fanfare.' },
    ],
  },
  {
    id: 'model_refusal', title: 'The advisor says no', chance: 30, cooldown: 10,
    text: 'The government\'s own advisory system refuses to model a plan, calling it a danger to public trust. Ministers are furious; the public is curious.',
    when: (w) => cap(w) > 600_000,
    options: [
      { label: 'Publish the refusal', position: [300, -100, 300], effect: { trust: 15, evidence: { law: 'oversight_board', by: 150 } }, result: 'The refusal is published in full.' },
      { label: 'Override and bury it', position: [-300, 400, -200], effect: { trust: -15, capability: 10_000 }, result: 'The refusal is overridden and kept quiet.' },
    ],
  },
];

export interface Pending {
  event: number;
  tick: number;
}

export interface EventLog {
  last: number[];
  pending: Pending | null;
}

export function startEvents(): EventLog {
  return { last: EVENTS.map(() => -1_000_000), pending: null };
}

// Monthly: at most one new event, the first in the list whose time has come.
export function rollEvent(w: World): number {
  for (let i = 0; i < EVENTS.length; i++) {
    const e = EVENTS[i];
    if (w.tick - w.events.last[i] < e.cooldown * WEEKS_PER_YEAR) continue;
    if (!e.when(w)) continue;
    if (nextInt(w.rng, 1000) >= e.chance) continue;
    w.events.last[i] = w.tick;
    return i;
  }
  return -1;
}

// The response a government led by another party picks: the one closest to its views.
export function governmentChoice(w: World, event: number, head: number): number {
  const platform = w.politics.parties[head].platform;
  let best = 0;
  EVENTS[event].options.forEach((o, i) => {
    if (distance(o.position, platform) < distance(EVENTS[event].options[best].position, platform)) best = i;
  });
  return best;
}

function nudge(w: World, mood: number, trust: number): void {
  for (const r of w.regions) {
    for (const c of r.cohorts) {
      c.mood = clamp(c.mood + mood, 0, 1000);
      c.trust = clamp(c.trust + trust, 0, 1000);
    }
    r.retiredMood = clamp(r.retiredMood + mood, 0, 1000);
    r.retiredTrust = clamp(r.retiredTrust + trust, 0, 1000);
  }
}

export function applyEffect(w: World, fx: Effect): void {
  nudge(w, fx.mood ?? 0, fx.trust ?? 0);
  if (fx.debtWeeks) w.economy.debt = Math.max(0, w.economy.debt + w.economy.output * fx.debtWeeks);
  if (fx.capability) w.economy.capability = clamp(w.economy.capability + fx.capability, 0, CAP_MAX);
  if (fx.price) {
    const { need, by, regions } = fx.price;
    w.regions.forEach((r, i) => {
      if (!regions || regions.includes(REGIONS[i].id)) r.needs.price[need] = clamp(r.needs.price[need] + by, 300, 3500);
    });
  }
  if (fx.homes) {
    const n = w.regions[regionIndex(fx.homes.region)].needs;
    n.housingStock = Math.floor((n.housingStock * (1000 + fx.homes.by)) / 1000);
  }
  if (fx.ownerWealth) w.economy.ownerWealth = Math.floor((w.economy.ownerWealth * (1000 + fx.ownerWealth)) / 1000);
  if (fx.evidence) {
    const i = lawIndex(fx.evidence.law);
    w.legislation.evidence[i] = clamp(w.legislation.evidence[i] + fx.evidence.by, -300, 600);
  }
  const me = w.politics.parties[PLAYER];
  if (fx.recognition) me.recognition = clamp(me.recognition + fx.recognition, 0, 1000);
  if (fx.influence) w.politics.influence = Math.max(0, w.politics.influence + fx.influence);
}

// How long a decision may wait for the player before the cabinet decides without them.
export const DECISION_WEEKS = 8;
