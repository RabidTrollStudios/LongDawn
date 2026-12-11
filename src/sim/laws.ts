// The laws a government can pass. Each is plain data: where it sits on the three questions that
// divide the parties, which policy levers it sets, what it needs first, and whether a region can try
// it on its own. A law takes effect after a delay; laws passed later override earlier ones.
import type { Policy } from './policy';

export type LawCategory = 'Money' | 'Work' | 'Needs' | 'Machines' | 'Democracy';

export interface LawDef {
  id: string;
  name: string;
  category: LawCategory;
  blurb: string;
  // On the axes: ownership, automation pace, provision (-1000 to 1000).
  position: readonly [number, number, number];
  set: Partial<Policy>;
  // Weeks from passing to taking effect.
  delay: number;
  // A region governed by the player's party can pilot it alone.
  pilot: boolean;
  requires?: readonly string[];
  // Passing this law repeals these.
  replaces?: readonly string[];
  // Laws that raise money or cut spending, which governments reach for when debt is high.
  fiscal?: 'raise' | 'cut';
}

export const LAWS: readonly LawDef[] = [
  {
    id: 'automation_levy', name: 'Automation levy', category: 'Money', delay: 26, pilot: false,
    blurb: 'Tax the profits machines make at a higher rate than wages.',
    position: [400, -100, 300], set: { capitalTax: 320 }, replaces: ['tax_cut'], fiscal: 'raise',
  },
  {
    id: 'windfall_tax', name: 'Windfall tax', category: 'Money', delay: 26, pilot: false,
    blurb: 'Owners of automated firms pay nearly half their profits back to the nation that made them possible.',
    position: [700, 0, 500], set: { capitalTax: 450 }, requires: ['automation_levy'], fiscal: 'raise',
  },
  {
    id: 'tax_cut', name: 'Growth tax cut', category: 'Money', delay: 13, pilot: false,
    blurb: 'Cut taxes on profits and pay to let firms invest and hire.',
    position: [-700, 400, -500], set: { capitalTax: 120, incomeTax: 180 }, replaces: ['automation_levy', 'income_tax_rise'],
  },
  {
    id: 'income_tax_rise', name: 'Higher income tax', category: 'Money', delay: 26, pilot: false,
    blurb: 'Everyone in work pays a little more toward what everyone gets.',
    position: [300, 0, 400], set: { incomeTax: 280 }, replaces: ['tax_cut'], fiscal: 'raise',
  },
  {
    id: 'dividend_fund', name: 'National dividend fund', category: 'Money', delay: 52, pilot: false,
    blurb: 'A share of what machines earn goes into a fund the whole nation owns.',
    position: [500, 200, 300], set: { fundShare: 150 },
  },
  {
    id: 'public_stake', name: 'Public stake in the machines', category: 'Money', delay: 78, pilot: false,
    blurb: 'The fund takes a much larger share of automated profits.',
    position: [800, 200, 400], set: { fundShare: 350 }, requires: ['dividend_fund'],
  },
  {
    id: 'commons_budget', name: 'Commons budget', category: 'Money', delay: 26, pilot: false,
    blurb: 'Half of what flows into the national fund pays for public services instead of piling up.',
    position: [600, 100, 600], set: { fundToBudget: 500 }, requires: ['dividend_fund'], fiscal: 'raise',
  },
  {
    id: 'citizens_dividend', name: "Citizens' dividend", category: 'Money', delay: 26, pilot: true,
    blurb: 'The fund pays every adult a small weekly dividend, when it can afford to.',
    position: [400, 300, 600], set: { dividend: 80 }, requires: ['dividend_fund'],
  },
  {
    id: 'full_dividend', name: 'Full dividend', category: 'Money', delay: 26, pilot: true,
    blurb: 'A dividend large enough to live on, paid from the fund.',
    position: [600, 400, 800], set: { dividend: 220 }, requires: ['citizens_dividend'],
  },
  {
    id: 'ubi', name: 'Universal basic income', category: 'Money', delay: 52, pilot: true,
    blurb: 'Every adult gets a weekly income from the budget, no questions asked.',
    position: [300, 300, 800], set: { ubi: 150 },
  },
  {
    id: 'benefit_rise', name: 'Decent jobless benefit', category: 'Work', delay: 13, pilot: true,
    blurb: 'Raise support for those out of work to something a person can live on.',
    position: [300, -100, 600], set: { benefit: 550 }, replaces: ['benefit_cut'],
  },
  {
    id: 'benefit_cut', name: 'Benefit reform', category: 'Work', delay: 13, pilot: false,
    blurb: 'Cut jobless benefit to push people back into work.',
    position: [-500, 200, -600], set: { benefit: 260 }, replaces: ['benefit_rise'], fiscal: 'cut',
  },
  {
    id: 'min_wage_rise', name: 'Higher minimum wage', category: 'Work', delay: 26, pilot: false,
    blurb: 'Lift the floor under every wage.',
    position: [400, -300, 300], set: { minWage: 650 },
  },
  {
    id: 'retraining_corps', name: 'Retraining corps', category: 'Work', delay: 26, pilot: true,
    blurb: 'Free, paid retraining for anyone whose work the machines have taken.',
    position: [100, 200, 300], set: { retraining: 2500 },
  },
  {
    id: 'four_day_week', name: 'Four-day week', category: 'Work', delay: 52, pilot: false,
    blurb: 'Share the remaining work: a full week becomes four days, for a little less pay.',
    position: [300, 0, 300], set: { workweek: 800 },
  },
  {
    id: 'pension_rise', name: 'Better pensions', category: 'Work', delay: 26, pilot: false,
    blurb: 'Raise the state pension.',
    position: [200, -100, 500], set: { pension: 750 }, replaces: ['pension_cut'],
  },
  {
    id: 'pension_cut', name: 'Pension reform', category: 'Work', delay: 26, pilot: false,
    blurb: 'Trim the state pension to balance the books.',
    position: [-400, 100, -500], set: { pension: 500 }, replaces: ['pension_rise'], fiscal: 'cut',
  },
  {
    id: 'civic_service', name: 'Civic service', category: 'Work', delay: 26, pilot: true,
    blurb: 'Paid community, care and conservation work for anyone who wants it.',
    position: [200, 100, 400], set: { purpose: 400 },
  },
  {
    id: 'renaissance', name: 'Renaissance stipend', category: 'Work', delay: 26, pilot: true,
    blurb: 'Support for art, study, craft and invention as work worth doing.',
    position: [400, 300, 700], set: { purpose: 800 }, requires: ['civic_service'],
  },
  {
    id: 'moratorium', name: 'Automation moratorium', category: 'Machines', delay: 13, pilot: false,
    blurb: 'Slow the rollout of new machines while people catch up.',
    position: [0, -900, 0], set: { pace: 550 }, replaces: ['innovation_push'],
  },
  {
    id: 'innovation_push', name: 'Innovation push', category: 'Machines', delay: 26, pilot: false,
    blurb: 'Public money and lighter rules to speed the machines up.',
    position: [-300, 900, -100], set: { pace: 1450 }, replaces: ['moratorium'],
  },
  {
    id: 'oversight_board', name: 'Machine oversight board', category: 'Machines', delay: 26, pilot: false,
    blurb: 'Independent inspectors for the systems that run the country, and its advisor.',
    position: [100, -100, 100], set: { oversight: 600 },
  },
  {
    id: 'open_models', name: 'Public machines', category: 'Machines', delay: 52, pilot: false,
    blurb: 'The state builds open systems anyone can use, under full public oversight.',
    position: [600, 400, 300], set: { oversight: 900, pace: 1150 }, requires: ['oversight_board'],
  },
  {
    id: 'free_transit', name: 'Free transit', category: 'Needs', delay: 26, pilot: true,
    blurb: 'Buses, trains and shared cars, free at the point of use.',
    position: [300, 100, 500], set: { freeTransit: 1000 }, replaces: ['austerity'],
  },
  {
    id: 'universal_health', name: 'Universal health care', category: 'Needs', delay: 52, pilot: true,
    blurb: 'All health care free for everyone.',
    position: [300, 0, 600], set: { freeHealth: 1000 }, replaces: ['austerity'],
  },
  {
    id: 'food_guarantee', name: 'Food guarantee', category: 'Needs', delay: 26, pilot: true,
    blurb: 'Basic food for every household, paid for by the state.',
    position: [400, 100, 700], set: { freeFood: 1000 },
  },
  {
    id: 'energy_commons', name: 'Energy commons', category: 'Needs', delay: 52, pilot: true,
    blurb: 'Household energy as a public service, free up to a fair amount.',
    position: [500, 200, 600], set: { freeEnergy: 1000 },
  },
  {
    id: 'build_homes', name: 'Public home building', category: 'Needs', delay: 52, pilot: true,
    blurb: 'The state builds homes where they are needed, with the newest machines.',
    position: [200, 200, 400], set: { housingBuild: 25 },
  },
  {
    id: 'housing_guarantee', name: 'Housing guarantee', category: 'Needs', delay: 52, pilot: true,
    blurb: 'Most of the cost of a decent home met by the state.',
    position: [600, 200, 800], set: { freeHousing: 600 }, requires: ['build_homes'],
  },
  {
    id: 'policing_up', name: 'Safer streets', category: 'Needs', delay: 13, pilot: true,
    blurb: 'More police, courts and community safety.',
    position: [-300, 0, -100], set: { policing: 35 },
  },
  {
    id: 'austerity', name: 'Austerity budget', category: 'Needs', delay: 13, pilot: false,
    blurb: 'Cut public services to cut the debt.',
    position: [-700, 200, -800], set: { freeHealth: 400, freeTransit: 0, policing: 15 }, replaces: ['universal_health', 'free_transit'], fiscal: 'cut',
  },
  {
    id: 'wellbeing_measure', name: 'Measure wellbeing', category: 'Democracy', delay: 13, pilot: false,
    blurb: 'Judge governments by how people live, not by how much is made.',
    position: [200, 0, 300], set: { measure: 1 },
  },
];

export function lawIndex(id: string): number {
  return LAWS.findIndex((l) => l.id === id);
}

export function lawById(id: string): LawDef | undefined {
  return LAWS.find((l) => l.id === id);
}
