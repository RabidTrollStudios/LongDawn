// A simple autopilot for New Dawn: grow the movement, then pass a plan of laws in order, and answer
// crises with the most generous response. It is not clever, and it is meant not to be: it shows what
// a steady, ordinary hand achieves, and gives balance studies something to compare with idleness.
import { campaign, mediaPush, proposeLaw, respond } from './actions';
import { debtRatio } from './economy';
import { EVENTS } from './events';
import { LAWS } from './laws';
import { available, lawState } from './legislation';
import { PLAYER } from './parties';
import { REGIONS } from './regions';
import type { World } from './world';

export const AUTOPILOT_PLAN: readonly string[] = [
  'automation_levy',
  'dividend_fund',
  'civic_service',
  'build_homes',
  'citizens_dividend',
  'retraining_corps',
  'wellbeing_measure',
  'oversight_board',
  'windfall_tax',
  'commons_budget',
  'universal_health',
  'renaissance',
  'public_stake',
  'free_transit',
  'food_guarantee',
];

// Debt, per mille of a year's output, above which the autopilot pays its way before spending more.
const CAREFUL_DEBT = 1000;
// Seats New Dawn wants before it starts bringing bills.
const READY_SEATS = 20;
// Influence it keeps in hand before acting.
const BILL_RESERVE = 200;
const PUSH_RESERVE = 140;

// The next law in the plan; when debt runs high, a law that raises money comes first.
export function nextPlannedLaw(world: World): string | undefined {
  if (debtRatio(world.economy) > CAREFUL_DEBT) {
    const raise = LAWS.find((l) => l.fiscal === 'raise' && available(world.legislation, l));
    return raise?.id;
  }
  return AUTOPILOT_PLAN.find((id) => !lawState(world.legislation, id));
}

// The response whose position gives most to provision.
export function generousOption(event: number): number {
  return EVENTS[event].options.reduce((best, o, i, all) => (o.position[2] > all[best].position[2] ? i : best), 0);
}

// One turn of the autopilot; call it every four weeks.
export function autopilot(world: World): void {
  if (world.events.pending) respond(world, generousOption(world.events.pending.event));
  const pol = world.politics;
  const next = nextPlannedLaw(world);
  if (next && pol.influence >= BILL_RESERVE && pol.seats[PLAYER] > READY_SEATS) {
    proposeLaw(world, next);
    return;
  }
  if (pol.influence < PUSH_RESERVE) return;
  if ((world.tick / 4) % 2 === 1) mediaPush(world);
  else campaign(world, Math.floor(world.tick / 4) % REGIONS.length);
}
