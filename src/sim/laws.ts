// The laws a government can pass. Each is plain data: where it sits on the three questions that
// divide the parties, which policy levers it sets, what it needs first, and whether a region can try
// it on its own. A law takes effect after a delay; laws passed later override earlier ones.
import type { Policy } from './policy';

export type LawCategory = 'Money' | 'Work' | 'Needs' | 'Machines' | 'Democracy' | 'Regions';

export interface LawDef {
  id: string;
  name: string;
  category: LawCategory;
  blurb: string;
  // On the axes: ownership, automation pace, provision (-1000 to 1000).
  position: readonly [number, number, number];
  set: Partial<Policy>;
  // Levers this law adds to rather than sets, so several laws can build on each other.
  add?: Partial<Policy>;
  // Weeks from passing to taking effect.
  delay: number;
  // A region governed by the player's party can pilot it alone.
  pilot: boolean;
  requires?: readonly string[];
  // Passing this law repeals these.
  replaces?: readonly string[];
  // Laws that raise money or cut spending, which governments reach for when debt is high.
  fiscal?: 'raise' | 'cut';
  // A law for one region: passed by the national parliament, in force only there.
  region?: string;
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
  {
    id: 'wealth_tax', name: 'Wealth tax', category: 'Money', delay: 52, pilot: false,
    blurb: 'Two per cent a year on the largest fortunes, most of them made by machines.',
    position: [600, 0, 400], set: {}, add: { wealthTax: 20 }, fiscal: 'raise',
  },
  {
    id: 'inheritance_tax', name: 'Inheritance tax', category: 'Money', delay: 52, pilot: false,
    blurb: 'Great fortunes pay their way when they pass to the next generation.',
    position: [500, 0, 300], set: {}, add: { wealthTax: 10 }, requires: ['wealth_tax'], fiscal: 'raise',
  },
  {
    id: 'land_tax', name: 'Land value tax', category: 'Money', delay: 52, pilot: false,
    blurb: 'Tax land, not work: holding homes empty for profit stops paying.',
    position: [300, 100, 300], set: { landTax: 300 }, fiscal: 'raise',
  },
  {
    id: 'data_dividend', name: 'Data dividend', category: 'Money', delay: 26, pilot: true,
    blurb: 'The machines learned from everyone\'s lives; everyone gets a small weekly share of what that earns.',
    position: [400, 400, 500], set: {}, add: { ubi: 40, capitalTax: 20 },
  },
  {
    id: 'job_guarantee', name: 'Job guarantee', category: 'Work', delay: 52, pilot: true,
    blurb: 'Paid public work at the minimum wage for most who want it: parks, care, repair, teaching.',
    position: [400, -200, 500], set: { jobGuarantee: 600 },
  },
  {
    id: 'full_guarantee', name: 'Full job guarantee', category: 'Work', delay: 52, pilot: true,
    blurb: 'A public job for everyone who wants one.',
    position: [500, -300, 600], set: { jobGuarantee: 1000 }, requires: ['job_guarantee'],
  },
  {
    id: 'codetermination', name: 'Workers on the board', category: 'Work', delay: 52, pilot: false,
    blurb: 'A third of every large firm\'s board elected by its workers.',
    position: [500, -100, 300], set: { codetermination: 300 },
  },
  {
    id: 'profit_sharing', name: 'Profit sharing', category: 'Work', delay: 52, pilot: false,
    blurb: 'Half the board, and a share of the profits, for the people who still work there.',
    position: [700, 0, 400], set: { codetermination: 600 }, requires: ['codetermination'],
  },
  {
    id: 'sabbaticals', name: 'Sabbatical rights', category: 'Work', delay: 26, pilot: false,
    blurb: 'A paid year off every decade, to learn, make or care.',
    position: [300, 100, 400], set: {}, add: { purpose: 150, workweek: -50 },
  },
  {
    id: 'lifelong_learning', name: 'Lifelong learning', category: 'Work', delay: 26, pilot: true,
    blurb: 'Free study at any age, with a living grant, for anyone.',
    position: [200, 300, 400], set: { retraining: 3500 }, requires: ['retraining_corps'],
  },
  {
    id: 'hospital_build', name: 'Hospitals and care homes', category: 'Needs', delay: 104, pilot: false,
    blurb: 'Build the places an older nation needs, and staff them with people and machines.',
    position: [200, 100, 500], set: { healthBuild: 200 },
  },
  {
    id: 'transit_build', name: 'Rails and routes', category: 'Needs', delay: 104, pilot: false,
    blurb: 'New lines and driverless shuttles to every town that lost its bus.',
    position: [200, 300, 300], set: { transitBuild: 200 },
  },
  {
    id: 'grid_build', name: 'Clean grid', category: 'Needs', delay: 104, pilot: false,
    blurb: 'Public investment in clean power, so energy gets cheaper faster.',
    position: [200, 300, 200], set: { gridBuild: 15 },
  },
  {
    id: 'rural_revival', name: 'Rural revival', category: 'Needs', delay: 26, pilot: false,
    blurb: 'Weekly support for everyone in the farm belt and the old mining country.',
    position: [100, -300, 400], set: { ruralAid: 60 },
  },
  {
    id: 'robot_registry', name: 'Machine registry', category: 'Machines', delay: 26, pilot: false,
    blurb: 'Every system that makes decisions about people is registered and can be inspected.',
    position: [0, -200, 100], set: {}, add: { oversight: 150 },
  },
  {
    id: 'safety_testing', name: 'Safety testing', category: 'Machines', delay: 26, pilot: false,
    blurb: 'New systems are tested before they are released, as medicines are.',
    position: [100, -400, 100], set: { pace: 850 }, add: { oversight: 100 }, replaces: ['innovation_push', 'moratorium'],
  },
  {
    id: 'citizens_assemblies', name: "Citizens' assemblies", category: 'Democracy', delay: 26, pilot: false,
    blurb: 'Randomly chosen citizens deliberate on the hardest questions; parliament must answer them.',
    position: [300, 0, 200], set: {}, add: { voice: 250 },
  },
  {
    id: 'public_broadcaster', name: 'Public broadcaster', category: 'Democracy', delay: 26, pilot: false,
    blurb: 'News that answers to the public, not to the owners of the platforms.',
    position: [300, -100, 200], set: {}, add: { voice: 150 },
  },
  {
    id: 'lobbying_ban', name: 'Lobbying ban', category: 'Democracy', delay: 13, pilot: false,
    blurb: 'No more private dinners for platform owners with ministers.',
    position: [500, -100, 200], set: {}, add: { voice: 100 },
  },
  {
    id: 'open_government', name: 'Open government', category: 'Democracy', delay: 26, pilot: false,
    blurb: 'Every decision, and every model behind it, published for anyone to check.',
    position: [200, 0, 100], set: {}, add: { voice: 100, oversight: 100 },
  },
  {
    id: 'silverbay_compact', name: 'Silverbay housing compact', category: 'Regions', delay: 52, pilot: false, region: 'silverbay',
    blurb: 'Silverbay builds homes at speed and taxes the land its towers stand on.',
    position: [300, 300, 400], set: {}, add: { housingBuild: 40, landTax: 300 },
  },
  {
    id: 'harrow_land_trust', name: 'Harrow land trust', category: 'Regions', delay: 26, pilot: false, region: 'harrow',
    blurb: 'A trust buys failing farms for the towns around them, and shares out what the machines grow.',
    position: [400, 100, 300], set: {}, add: { ruralAid: 80 },
  },
  {
    id: 'ironvale_renewal', name: 'Ironvale renewal zone', category: 'Regions', delay: 26, pilot: false, region: 'ironvale',
    blurb: 'The old works become colleges, studios and workshops, with a stipend for anyone who joins.',
    position: [300, 0, 400], set: {}, add: { purpose: 400, retraining: 1500 },
  },
  {
    id: 'calloway_freight', name: 'Calloway freight dividend', category: 'Regions', delay: 26, pilot: false, region: 'calloway',
    blurb: 'Every driverless lorry through the port pays a toll, shared among the people of Port Calloway.',
    position: [400, 300, 400], set: {}, add: { ubi: 60 },
  },
  {
    id: 'corvel_conversion', name: 'Corvel civic conversion', category: 'Regions', delay: 26, pilot: false, region: 'corvel',
    blurb: 'Clerks whose work is automated move to paid public work in the capital.',
    position: [300, 0, 400], set: {}, add: { jobGuarantee: 500 },
  },
  {
    id: 'slate_heritage', name: 'Slate Hollow heritage fund', category: 'Regions', delay: 26, pilot: false, region: 'slate',
    blurb: 'Money and purpose for the forgotten valleys: museums, trails, crafts and the people who keep them.',
    position: [200, -200, 400], set: {}, add: { purpose: 500, ruralAid: 40 },
  },
  {
    id: 'sunmeadow_villages', name: 'Sunmeadow care villages', category: 'Regions', delay: 52, pilot: false, region: 'sunmeadow',
    blurb: 'The dead malls become villages where the old are cared for and the young are paid to help.',
    position: [200, 100, 500], set: {}, add: { healthBuild: 300 },
  },
];

export function lawIndex(id: string): number {
  return LAWS.findIndex((l) => l.id === id);
}

export function lawById(id: string): LawDef | undefined {
  return LAWS.find((l) => l.id === id);
}
