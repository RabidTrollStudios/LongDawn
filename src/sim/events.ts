// Crises and turning points. Each event has the conditions it can happen under, a monthly chance,
// and two or three responses with their effects as plain data. When New Dawn is in government the
// player chooses; otherwise the party leading the government picks the response closest to its views.
import { CAP_MAX } from './automation';
import { WEEKS_PER_YEAR } from './clock';
import { debtRatio, ownerShare } from './economy';
import { lawIndex } from './laws';
import { ENERGY, FOOD, HEALTH, HOUSING, TRANSIT } from './needs';
import { clamp } from './people';
import { distance, PLAYER } from './parties';
import { regionIndex, REGIONS } from './regions';
import { nextInt } from './rng';
import { nationTotals, regionTotals } from './stats';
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
  // Mood and trust moved in one region only.
  local?: { region: string; mood?: number; trust?: number };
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
const jobless = (w: World) => nationTotals(w).unemployment;
const region = (w: World, id: string) => w.regions[regionIndex(id)];
const adopted = (w: World, id: string, sector: number) => region(w, id).adoption[sector];
const year = (w: World) => Math.floor(w.tick / WEEKS_PER_YEAR);

export const EVENTS: readonly EventDef[] = [
  {
    id: 'freight_crash', title: 'Convoy crash on the coast road', chance: 40, cooldown: 6,
    text: 'A convoy of driverless freight trucks jack-knifes near Port Calloway. Eleven people are hurt. Truckers who lost their jobs to these machines are on every news channel.',
    when: (w) => cap(w) > 200_000,
    options: [
      { label: 'Ground the fleet for an inquiry', position: [100, -600, 100], effect: { capability: -20_000, trust: 15 }, result: 'The fleet is grounded while inspectors look into the crash.' },
      { label: 'Keep the trucks rolling', position: [-400, 600, -200], effect: { trust: -20, mood: -10 }, result: 'The trucks keep rolling; the families are offered compensation.' },
      { label: 'Keep them rolling with a human aboard', position: [100, 100, 200], effect: { trust: 5, debtWeeks: 1 }, result: 'Every truck carries a paid human steward for now.' },
    ],
  },
  {
    id: 'data_outage', title: 'The payments go dark', chance: 30, cooldown: 8,
    text: 'A fire at a single data centre takes card payments, wages and benefits offline for nine days. Shops close; people queue for cash.',
    when: (w) => cap(w) > 300_000,
    options: [
      { label: 'Emergency payments from the state', position: [400, 0, 600], effect: { debtWeeks: 1, trust: 15 }, result: 'Emergency payments keep households afloat until the systems return.' },
      { label: 'Leave it to the banks', position: [-600, 300, -500], effect: { mood: -25, trust: -15 }, result: 'The banks restore service in their own time.' },
      { label: 'A public backup system', position: [500, 100, 300], effect: { debtWeeks: 2, trust: 20, evidence: { law: 'open_models', by: 150 } }, result: 'The state builds a public backup for payments.' },
    ],
  },
  {
    id: 'general_strike', title: 'General strike', chance: 80, cooldown: 4,
    text: 'The unions call the country out. Docks, depots and offices stand empty. Their demand: a share of what the machines make.',
    when: (w) => nationTotals(w).unemployment > 150 && nationTotals(w).trust < 380,
    options: [
      { label: 'Negotiate a settlement', position: [500, -300, 500], effect: { trust: 25, debtWeeks: 1, evidence: { law: 'dividend_fund', by: 150 } }, result: 'A settlement is reached; talk of a national fund grows louder.' },
      { label: 'Face them down', position: [-600, 400, -500], effect: { mood: -30, trust: -30 }, result: 'The strike is broken. The bitterness is not.' },
      { label: 'Call a citizens\' assembly on the machines', position: [300, -100, 300], effect: { trust: 10, evidence: { law: 'citizens_assemblies', by: 200 } }, result: 'The strike pauses while a citizens\' assembly deliberates.' },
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
      { label: 'Invite them to the fund instead', position: [300, 100, 200], effect: { ownerWealth: -20, evidence: { law: 'public_stake', by: 100 } }, result: 'Owners are offered shares in the national fund.' },
    ],
  },
  {
    id: 'drought', title: 'Drought on the plains', chance: 25, cooldown: 5,
    text: 'The rains fail across Harrow Plains. Harvests are down by a third and food prices climb.',
    when: () => true,
    options: [
      { label: 'Release reserves and subsidise', position: [300, 0, 500], effect: { debtWeeks: 1, price: { need: FOOD, by: 80 } }, result: 'Reserves soften the blow.' },
      { label: 'Let prices find their level', position: [-500, 0, -400], effect: { price: { need: FOOD, by: 250 }, mood: -10 }, result: 'Food prices soar for a season.' },
      { label: 'Indoor farms in every town', position: [300, 500, 300], effect: { debtWeeks: 2, price: { need: FOOD, by: -50 } }, result: 'Automated indoor farms are built across the country.' },
    ],
  },
  {
    id: 'rent_protest', title: 'Tent city in Silverbay', chance: 60, cooldown: 4,
    text: 'Thousands camp in Silverbay\'s central park: nurses, teachers and bus drivers priced out of the city they keep running.',
    when: (w) => w.regions[regionIndex('silverbay')].needs.price[HOUSING] > 1300,
    options: [
      { label: 'Promise homes', position: [300, 200, 600], effect: { trust: 10, evidence: { law: 'build_homes', by: 200 } }, result: 'A promise of homes calms the park, for now.' },
      { label: 'Clear the park', position: [-500, 0, -400], effect: { trust: -25, mood: -10 }, result: 'Police clear the park at dawn.' },
      { label: 'Tax empty homes', position: [400, 100, 400], effect: { evidence: { law: 'land_tax', by: 200 }, homes: { region: 'silverbay', by: 15 } }, result: 'A tax on empty homes brings some back onto the market.' },
    ],
  },
  {
    id: 'care_crisis', title: 'Care homes at breaking point', chance: 60, cooldown: 4,
    text: 'Waiting lists for care stretch to years; the old wait in hospital corridors.',
    when: (w) => w.regions.some((r) => r.needs.capacity[HEALTH] < 880),
    options: [
      { label: 'Emergency recruitment drive', position: [300, 0, 500], effect: { debtWeeks: 1, mood: 10 }, result: 'An emergency drive brings in carers.' },
      { label: 'Let families cope', position: [-500, 0, -500], effect: { mood: -20, trust: -10 }, result: 'Families are left to cope.' },
      { label: 'Plan new care homes', position: [200, 100, 500], effect: { evidence: { law: 'hospital_build', by: 250 } }, result: 'A building programme for care is drawn up.' },
    ],
  },
  {
    id: 'grid_failure', title: 'Blackout', chance: 20, cooldown: 6,
    text: 'A heatwave overloads the grid. Cities go dark for two days; energy prices spike.',
    when: () => true,
    options: [
      { label: 'Cap prices and invest', position: [400, 100, 400], effect: { debtWeeks: 1, price: { need: ENERGY, by: 50 } }, result: 'Prices are capped while the grid is rebuilt.' },
      { label: 'Let the market ration power', position: [-500, 100, -400], effect: { price: { need: ENERGY, by: 250 }, mood: -10 }, result: 'Energy bills double for a while.' },
      { label: 'Build a cleaner grid', position: [200, 300, 200], effect: { debtWeeks: 1, evidence: { law: 'grid_build', by: 250 } }, result: 'A clean grid programme is drawn up.' },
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
      { label: 'Propose a joint treaty on the machines', position: [300, -100, 200], effect: { trust: 10, recognition: 10 }, result: 'Talks begin on a treaty to govern the machines together.' },
    ],
  },
  {
    id: 'tax_scandal', title: 'Platform boss in tax scandal', chance: 50, cooldown: 5,
    text: 'Leaked papers show the richest owner of automated freight paid less tax than a bus driver.',
    when: (w) => ownerShare(w.economy) > 550,
    options: [
      { label: 'Prosecute', position: [500, 0, 300], effect: { trust: 25, ownerWealth: -30 }, result: 'Charges are brought.' },
      { label: 'Look away', position: [-600, 200, -300], effect: { trust: -25 }, result: 'Nothing happens, and everyone notices.' },
      { label: 'Close the loopholes for everyone', position: [400, 0, 300], effect: { trust: 15, evidence: { law: 'wealth_tax', by: 150 } }, result: 'The loopholes are closed.' },
    ],
  },
  {
    id: 'robot_doctors', title: 'Machines that diagnose', chance: 40, cooldown: 8,
    text: 'Diagnostic systems now match the best specialists. Doctors\' unions want limits.',
    when: (w) => cap(w) > 550_000,
    options: [
      { label: 'Approve them everywhere', position: [-100, 700, 200], effect: { price: { need: HEALTH, by: -150 }, trust: -5 }, result: 'Clinics adopt the machines; waiting times fall.' },
      { label: 'Phase them in slowly', position: [200, -500, 200], effect: { price: { need: HEALTH, by: -50 }, trust: 10 }, result: 'The machines are phased in under doctors\' supervision.' },
      { label: 'Free diagnosis for everyone', position: [400, 400, 600], effect: { price: { need: HEALTH, by: -100 }, debtWeeks: 1, mood: 10 }, result: 'Machine diagnosis becomes free for all.' },
    ],
  },
  {
    id: 'youth_unrest', title: 'Riots in the suburbs', chance: 60, cooldown: 4,
    text: 'Young people with no work and nothing to do take to the streets of Sunmeadow.',
    when: (w) => nationTotals(w).unemployment > 250 && w.policy.purpose < 400,
    options: [
      { label: 'Open the community centres', position: [300, 0, 500], effect: { debtWeeks: 1, evidence: { law: 'civic_service', by: 200 } }, result: 'Programmes for the young are set up in a hurry.' },
      { label: 'More police', position: [-500, 0, -300], effect: { trust: -15, evidence: { law: 'policing_up', by: 200 } }, result: 'Police patrols are doubled.' },
      { label: 'Guarantee them work', position: [400, -100, 500], effect: { evidence: { law: 'job_guarantee', by: 250 }, local: { region: 'sunmeadow', trust: 10 } }, result: 'A youth job guarantee is promised.' },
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
      { label: 'Rebuild higher, with machines', position: [200, 400, 400], effect: { debtWeeks: 2, homes: { region: 'calloway', by: 10 } }, result: 'Machines rebuild the harbour stronger than before.' },
    ],
  },
  {
    id: 'dividend_day', title: 'The first dividend day', chance: 1000, cooldown: 40,
    text: 'For the first time, every adult in the nation receives a share of what the machines have made.',
    when: (w) => w.economy.paid > 0,
    options: [
      { label: 'Make it a public holiday', position: [400, 200, 600], effect: { mood: 20, trust: 20, recognition: 20 }, result: 'Dividend Day becomes a holiday.' },
      { label: 'Keep it quiet', position: [-300, 0, -100], effect: { trust: 10 }, result: 'The money arrives without fanfare.' },
      { label: 'Invite everyone to say what they will do with it', position: [300, 100, 400], effect: { mood: 15, trust: 15, recognition: 10 }, result: 'The nation shares its plans: lessons, tools, trips, gifts.' },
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
  {
    id: 'silverbay_exodus', title: 'The coders leave Silverbay', chance: 50, cooldown: 6,
    text: 'Even the engineers who build the machines can no longer afford Silverbay. A thousand a month are leaving for cheaper towns.',
    when: (w) => region(w, 'silverbay').needs.price[HOUSING] > 1500,
    options: [
      { label: 'Rent controls, now', position: [500, 0, 500], effect: { local: { region: 'silverbay', mood: 20, trust: 10 }, evidence: { law: 'land_tax', by: 150 } }, result: 'Emergency rent controls are passed for Silverbay.' },
      { label: 'Let the market adjust', position: [-500, 200, -400], effect: { local: { region: 'silverbay', mood: -20 }, homes: { region: 'silverbay', by: 20 } }, result: 'Builders move in; rents stay high.' },
    ],
  },
  {
    id: 'harrow_coop', title: 'Farmers buy the machines together', chance: 40, cooldown: 10,
    text: 'Two hundred families in Harrow Plains pool their land to buy automated harvesters, and share the profits.',
    when: (w) => cap(w) > 400_000,
    options: [
      { label: 'Back co-operatives with cheap loans', position: [500, 200, 300], effect: { debtWeeks: 1, local: { region: 'harrow', mood: 25, trust: 20 }, evidence: { law: 'public_stake', by: 150 } }, result: 'Co-operatives spread across the plains.' },
      { label: 'Leave it to them', position: [-300, 200, -100], effect: { local: { region: 'harrow', mood: 10 } }, result: 'The co-operative does well on its own.' },
    ],
  },
  {
    id: 'ironvale_plant', title: 'The plant that hired forty', chance: 50, cooldown: 8,
    text: 'A gleaming new factory opens in Ironvale. It replaces the one that employed four thousand. It hires forty.',
    when: (w) => adopted(w, 'ironvale', 3) > 300,
    options: [
      { label: 'Demand a local jobs pledge', position: [300, -400, 300], effect: { local: { region: 'ironvale', trust: 15 }, capability: -5_000 }, result: 'The firm grudgingly promises training places.' },
      { label: 'Welcome the investment', position: [-400, 500, -200], effect: { local: { region: 'ironvale', mood: -15, trust: -20 } }, result: 'Ministers cut the ribbon; the town watches.' },
      { label: 'Tax it to fund the town', position: [500, 0, 500], effect: { local: { region: 'ironvale', mood: 10 }, evidence: { law: 'automation_levy', by: 150 } }, result: 'A local levy funds Ironvale\'s new college.' },
    ],
  },
  {
    id: 'dock_strike', title: 'The docks go dark', chance: 60, cooldown: 5,
    text: 'Port Calloway\'s last human dockers walk out against the automated cranes. Shelves empty within a week.',
    when: (w) => regionTotals(region(w, 'calloway')).unemployment > 150,
    options: [
      { label: 'Guarantee their jobs for ten years', position: [300, -600, 300], effect: { capability: -10_000, local: { region: 'calloway', trust: 25 } }, result: 'The dockers win a ten-year guarantee.' },
      { label: 'Buy them out generously', position: [200, 300, 400], effect: { debtWeeks: 1, local: { region: 'calloway', mood: 15 } }, result: 'Generous buy-outs end the strike.' },
      { label: 'Bring in the troops to move freight', position: [-600, 400, -500], effect: { trust: -20, local: { region: 'calloway', mood: -30 } }, result: 'Soldiers unload the ships. Nobody forgets.' },
    ],
  },
  {
    id: 'corvel_offices', title: 'The ministries automate', chance: 60, cooldown: 10,
    text: 'Software now does most of the civil service\'s work. Forty thousand clerks in Corvel wait to hear their fate.',
    when: (w) => adopted(w, 'corvel', 2) > 400,
    options: [
      { label: 'Redeploy them to public services', position: [400, 0, 500], effect: { debtWeeks: 1, local: { region: 'corvel', trust: 20 }, evidence: { law: 'job_guarantee', by: 150 } }, result: 'The clerks retrain as carers, teachers and inspectors.' },
      { label: 'Cut and save', position: [-500, 400, -500], effect: { debtWeeks: -1, local: { region: 'corvel', mood: -25, trust: -15 } }, result: 'The savings are large; so is the anger.' },
    ],
  },
  {
    id: 'slate_revival', title: 'Slate Hollow\'s mine reopens, as a museum', chance: 60, cooldown: 12,
    text: 'Former miners, with time on their hands, have turned the old pit into a museum, a festival ground and a hostel. Visitors are coming.',
    when: (w) => w.policy.purpose >= 300 || w.policy.ruralAid > 0,
    options: [
      { label: 'Fund it as national heritage', position: [300, 0, 400], effect: { local: { region: 'slate', mood: 30, trust: 25 }, recognition: 15 }, result: 'Slate Hollow becomes a national treasure.' },
      { label: 'Wish them luck', position: [-200, 0, -100], effect: { local: { region: 'slate', mood: 15 } }, result: 'The museum gets by on donations.' },
    ],
  },
  {
    id: 'care_robots', title: 'Robots in the care homes', chance: 50, cooldown: 10,
    text: 'Machines can now lift, wash and feed the frail. Families in Sunmeadow are divided: dignity, or neglect?',
    when: (w) => cap(w) > 690_000,
    options: [
      { label: 'Machines for the lifting, people for the caring', position: [200, 200, 400], effect: { price: { need: HEALTH, by: -100 }, local: { region: 'sunmeadow', mood: 15 } }, result: 'Machines take the heavy work; carers stay at the bedside.' },
      { label: 'Let homes cut staff', position: [-500, 600, -400], effect: { price: { need: HEALTH, by: -200 }, local: { region: 'sunmeadow', trust: -25 } }, result: 'Care gets cheaper, and lonelier.' },
    ],
  },
  {
    id: 'tutors', title: 'A tutor for every child', chance: 40, cooldown: 10,
    text: 'Machine tutors now teach maths and languages one to one, tirelessly. Teachers fear for their jobs; parents are delighted.',
    when: (w) => cap(w) > 450_000,
    options: [
      { label: 'Free tutors in every school, teachers kept', position: [300, 300, 500], effect: { debtWeeks: 1, mood: 10 }, result: 'Every child gets a tutor; teachers lead the classroom.' },
      { label: 'Let schools choose', position: [-300, 400, -200], effect: { trust: -5 }, result: 'Rich schools get tutors first.' },
    ],
  },
  {
    id: 'loneliness', title: 'The quiet epidemic', chance: 60, cooldown: 5,
    text: 'Doctors report an epidemic of loneliness among people who lost their work: nowhere to go, no one to see.',
    when: (w) => jobless(w) > 250 && w.policy.purpose < 300,
    options: [
      { label: 'Fund clubs, sport and libraries', position: [300, 0, 400], effect: { debtWeeks: 1, mood: 15, evidence: { law: 'civic_service', by: 200 } }, result: 'Libraries and clubs reopen in every town.' },
      { label: 'It is a private matter', position: [-400, 0, -400], effect: { mood: -15 }, result: 'The government says nothing.' },
    ],
  },
  {
    id: 'deepfake', title: 'A fake video of New Dawn\'s leader', chance: 40, cooldown: 6,
    text: 'A convincing fake shows New Dawn\'s leader mocking the jobless. It spreads faster than any correction.',
    when: (w) => cap(w) > 500_000 && w.politics.seats[0] > 15,
    options: [
      { label: 'Answer it head on, everywhere', position: [200, 0, 200], effect: { influence: -40, recognition: 20 }, result: 'New Dawn spends heavily to set the record straight.' },
      { label: 'Ignore it', position: [0, 0, 0], effect: { recognition: -60 }, result: 'The fake does its damage.' },
    ],
  },
  {
    id: 'open_model', title: 'A free machine for everyone', chance: 40, cooldown: 10,
    text: 'A group of researchers releases a system as capable as the best commercial ones, free for anyone to use.',
    when: (w) => cap(w) > 350_000 && cap(w) < 850_000,
    options: [
      { label: 'Adopt it across public services', position: [500, 500, 400], effect: { capability: 20_000, ownerWealth: -40 }, result: 'Public services switch to the free system.' },
      { label: 'Restrict it as unsafe', position: [-200, -500, 0], effect: { trust: -10, evidence: { law: 'safety_testing', by: 150 } }, result: 'The free system is restricted pending review.' },
    ],
  },
  {
    id: 'pledge', title: 'The owners\' pledge', chance: 40, cooldown: 10,
    text: 'The ten richest owners of automated firms pledge half their fortunes to charity, on their own terms.',
    when: (w) => ownerShare(w.economy) > 600,
    options: [
      { label: 'Welcome it', position: [-400, 200, -100], effect: { trust: 5, ownerWealth: -20 }, result: 'The pledge is welcomed; the details stay vague.' },
      { label: 'Charity is not a tax', position: [500, 0, 400], effect: { evidence: { law: 'wealth_tax', by: 200 } }, result: 'Parliament debates a wealth tax instead.' },
    ],
  },
  {
    id: 'factory_accident', title: 'Accident at an automated plant', chance: 30, cooldown: 7,
    text: 'A robotic line malfunctions at night. Two maintenance workers are killed. Nobody can explain why the safeguards failed.',
    when: (w) => cap(w) > 300_000,
    options: [
      { label: 'Independent investigation', position: [200, -300, 200], effect: { trust: 10, evidence: { law: 'robot_registry', by: 200 } }, result: 'An independent inquiry is opened.' },
      { label: 'Leave it to the company', position: [-400, 400, -200], effect: { trust: -20 }, result: 'The company investigates itself.' },
    ],
  },
  {
    id: 'food_glut', title: 'Too much food', chance: 40, cooldown: 8,
    text: 'Automated farms are producing more than the nation can eat. Prices collapse; growers want the state to buy the surplus.',
    when: (w) => adopted(w, 'harrow', 4) > 350,
    options: [
      { label: 'Give the surplus away', position: [500, 200, 700], effect: { price: { need: FOOD, by: -150 }, mood: 10, evidence: { law: 'food_guarantee', by: 200 } }, result: 'Free food stalls open in every town.' },
      { label: 'Buy and store it', position: [100, -100, 200], effect: { debtWeeks: 1, local: { region: 'harrow', mood: 15 } }, result: 'The state buys the surplus.' },
      { label: 'Let prices fall', position: [-500, 300, -400], effect: { price: { need: FOOD, by: -250 }, local: { region: 'harrow', mood: -25 } }, result: 'Food is cheap; farm towns suffer.' },
    ],
  },
  {
    id: 'heat_dome', title: 'The heat dome', chance: 25, cooldown: 4,
    text: 'Three weeks over forty degrees. Hospitals overflow with the old and the frail.',
    when: () => true,
    options: [
      { label: 'Open cooling centres everywhere', position: [300, 0, 500], effect: { debtWeeks: 1, trust: 10 }, result: 'Cooling centres save thousands of lives.' },
      { label: 'Advise people to stay indoors', position: [-400, 0, -400], effect: { mood: -20, local: { region: 'sunmeadow', trust: -20 } }, result: 'The old suffer most, in Sunmeadow above all.' },
    ],
  },
  {
    id: 'outbreak', title: 'A new virus', chance: 15, cooldown: 12,
    text: 'A new respiratory virus spreads fast. The machines design a vaccine in days; producing it takes longer.',
    when: (w) => year(w) > 3,
    options: [
      { label: 'Free vaccines, paid sick leave', position: [400, 100, 600], effect: { debtWeeks: 2, trust: 20 }, result: 'The outbreak is contained quickly.' },
      { label: 'Keep the economy open', position: [-500, 200, -400], effect: { mood: -25, price: { need: HEALTH, by: 150 } }, result: 'The virus runs its course.' },
    ],
  },
  {
    id: 'retirement_wave', title: 'The great retirement', chance: 50, cooldown: 10,
    text: 'The largest generation in history is retiring all at once. Pension costs are climbing every year.',
    when: (w) => nationTotals(w).retired * 5 > nationTotals(w).population,
    options: [
      { label: 'Keep pensions whole', position: [200, 0, 500], effect: { trust: 15, debtWeeks: 1 }, result: 'Pensions are protected.' },
      { label: 'Raise the retirement age', position: [-400, 0, -400], effect: { trust: -20, evidence: { law: 'pension_cut', by: 150 } }, result: 'The retirement age goes up; the old are furious.' },
    ],
  },
  {
    id: 'brain_drain', title: 'The young are leaving', chance: 50, cooldown: 6,
    text: 'With no work for them at home, a hundred thousand young people a year are emigrating.',
    when: (w) => jobless(w) > 300,
    options: [
      { label: 'A stake for every young person', position: [400, 200, 500], effect: { debtWeeks: 1, mood: 10, evidence: { law: 'lifelong_learning', by: 150 } }, result: 'Every young adult gets a grant to study or start something.' },
      { label: 'Let them go', position: [-300, 0, -300], effect: { trust: -15 }, result: 'Airports fill with farewells.' },
    ],
  },
  {
    id: 'commons_library', title: 'The universal library', chance: 40, cooldown: 12,
    text: 'Volunteers propose putting every book, film and course ever made into a free public library, run by machines.',
    when: (w) => cap(w) > 500_000,
    options: [
      { label: 'Make it law', position: [500, 300, 500], effect: { mood: 15, ownerWealth: -20, recognition: 10 }, result: 'The universal library opens to everyone.' },
      { label: 'Protect the publishers', position: [-500, 0, -300], effect: { trust: -10 }, result: 'Copyright holders win; the library stays a dream.' },
    ],
  },
  {
    id: 'makers', title: 'The makers\' movement', chance: 60, cooldown: 6,
    text: 'Workshops full of people with time to spare are building furniture, bicycles, instruments and solar roofs, and teaching each other.',
    when: (w) => w.policy.purpose >= 400,
    options: [
      { label: 'A workshop in every town', position: [300, 200, 400], effect: { debtWeeks: 1, mood: 20, trust: 10 }, result: 'Public workshops open nationwide.' },
      { label: 'Admire it from afar', position: [-200, 0, 0], effect: { mood: 10 }, result: 'The movement grows on its own.' },
    ],
  },
  {
    id: 'neighbour_fund', title: 'Our neighbour copies the fund', chance: 50, cooldown: 15,
    text: 'The republic next door sets up its own dividend fund, modelled on ours, and proposes investing them together.',
    when: (w) => w.economy.fund > 0,
    options: [
      { label: 'Join forces', position: [500, 200, 300], effect: { trust: 10, recognition: 20 }, result: 'The two funds invest together.' },
      { label: 'Keep ours to ourselves', position: [-200, 0, 0], effect: {}, result: 'The government declines politely.' },
    ],
  },
  {
    id: 'downgrade', title: 'Credit downgrade', chance: 70, cooldown: 4,
    text: 'The rating agencies downgrade the nation\'s debt. Borrowing costs jump.',
    when: (w) => debtRatio(w.economy) > 1500,
    options: [
      { label: 'Raise taxes on wealth', position: [500, 0, 300], effect: { trust: 5, evidence: { law: 'wealth_tax', by: 200 } }, result: 'A wealth tax is put before parliament.' },
      { label: 'Cut spending hard', position: [-600, 100, -700], effect: { mood: -20, evidence: { law: 'austerity', by: 300 } }, result: 'Austerity is on the table.' },
      { label: 'Borrow anyway', position: [200, 0, 300], effect: { debtWeeks: 1 }, result: 'The government borrows at the higher rate.' },
    ],
  },
  {
    id: 'bubble', title: 'The housing bubble bursts', chance: 40, cooldown: 10,
    text: 'House prices in the cities fall by a fifth in a month. Owners panic; renters wonder if they can finally buy.',
    when: (w) => w.regions.some((r) => r.needs.price[HOUSING] > 1600),
    options: [
      { label: 'Buy up empty homes for public housing', position: [500, 100, 600], effect: { debtWeeks: 2, homes: { region: 'silverbay', by: 40 }, evidence: { law: 'housing_guarantee', by: 150 } }, result: 'The state buys thousands of empty homes.' },
      { label: 'Prop up prices', position: [-500, 0, -300], effect: { debtWeeks: 1, trust: -15 }, result: 'The bubble is reinflated.' },
    ],
  },
  {
    id: 'union_courtship', title: 'The unions come calling', chance: 50, cooldown: 10,
    text: 'The national union federation offers to back New Dawn at the next election, in return for a seat at the table.',
    when: (w) => w.politics.seats[0] > 30,
    options: [
      { label: 'Accept the alliance', position: [400, -300, 400], effect: { recognition: 50, influence: 60 }, result: 'The unions campaign for New Dawn.' },
      { label: 'Stay independent', position: [0, 200, 0], effect: { recognition: 10 }, result: 'New Dawn keeps its distance.' },
    ],
  },
  {
    id: 'data_leak', title: 'Everyone\'s records, for sale', chance: 30, cooldown: 8,
    text: 'The health and tax records of half the country turn up for sale on the open net.',
    when: (w) => w.policy.oversight < 400 && cap(w) > 350_000,
    options: [
      { label: 'Fine the firms responsible heavily', position: [400, -100, 200], effect: { trust: 10, ownerWealth: -10, evidence: { law: 'robot_registry', by: 150 } }, result: 'Record fines are levied.' },
      { label: 'Warn people to be careful', position: [-300, 200, -200], effect: { trust: -25 }, result: 'People are told to change their passwords.' },
    ],
  },
  {
    id: 'rural_net', title: 'The plains get connected', chance: 40, cooldown: 15,
    text: 'Remote work, remote medicine and remote school could revive the farm belt and the old mining towns, if they had a decent connection.',
    when: (w) => cap(w) > 300_000,
    options: [
      { label: 'Connect every home', position: [300, 300, 400], effect: { debtWeeks: 1, local: { region: 'harrow', mood: 20 } }, result: 'Fibre and satellites reach every farm.' },
      { label: 'Leave it to the providers', position: [-400, 200, -300], effect: { local: { region: 'slate', trust: -15 } }, result: 'The providers wire the profitable towns first.' },
    ],
  },
  {
    id: 'lazy_debate', title: '"Paid to do nothing"', chance: 60, cooldown: 6,
    text: 'A newspaper campaign attacks the dividend as money for nothing. Polls show the country split down the middle.',
    when: (w) => w.economy.paid > 0 || w.policy.ubi > 0,
    options: [
      { label: 'Defend it proudly', position: [400, 200, 600], effect: { recognition: 20, trust: 5 }, result: 'New Dawn and its allies defend the dividend in every studio.' },
      { label: 'Add conditions', position: [-200, 0, -200], effect: { mood: -10 }, result: 'Conditions are added; the paperwork returns.' },
    ],
  },
  {
    id: 'short_week', title: 'Four days, and happier', chance: 70, cooldown: 12,
    text: 'A year into the shorter week, studies show people healthier, families closer and output barely changed.',
    when: (w) => w.policy.workweek < 1000,
    options: [
      { label: 'Celebrate it', position: [300, 0, 300], effect: { mood: 15, trust: 10 }, result: 'The four-day week becomes a point of national pride.' },
      { label: 'Say nothing', position: [-200, 0, -100], effect: { mood: 5 }, result: 'The results speak quietly for themselves.' },
    ],
  },
  {
    id: 'transit_strike', title: 'Driverless buses', chance: 40, cooldown: 8,
    text: 'The bus companies want to replace every driver with a machine within a year.',
    when: (w) => cap(w) > 260_000,
    options: [
      { label: 'Phase it in, retrain the drivers', position: [200, -100, 300], effect: { debtWeeks: 1, trust: 10, price: { need: TRANSIT, by: -50 } }, result: 'Drivers become route stewards and mechanics.' },
      { label: 'Allow it at once', position: [-400, 600, -300], effect: { price: { need: TRANSIT, by: -150 }, trust: -15 }, result: 'The buses run themselves; fares fall.' },
      { label: 'Ban it', position: [0, -800, 100], effect: { capability: -5_000, local: { region: 'calloway', trust: 15 } }, result: 'Driverless buses are banned for now.' },
    ],
  },
  {
    id: 'assembly_verdict', title: 'The assembly reports', chance: 70, cooldown: 6,
    text: 'A citizens\' assembly of a thousand ordinary people delivers its verdict on the machines: share them, slow them a little, and never let one company own them.',
    when: (w) => w.policy.voice >= 200,
    options: [
      { label: 'Adopt its recommendations', position: [400, -100, 400], effect: { trust: 25, evidence: { law: 'public_stake', by: 200 } }, result: 'Parliament promises to act on the assembly\'s report.' },
      { label: 'Thank it and shelve it', position: [-300, 200, -200], effect: { trust: -25 }, result: 'The report gathers dust, and people notice.' },
    ],
  },
  {
    id: 'calloway_riots', title: 'Calloway remembers', chance: 80, cooldown: 20,
    text: 'Years after soldiers broke the dock strike, Port Calloway erupts. The depot gates burn.',
    when: (w) => answered(w, 'dock_strike') === 2 && regionTotals(region(w, 'calloway')).trust < 350,
    options: [
      { label: 'A truth commission and an apology', position: [300, -100, 300], effect: { local: { region: 'calloway', trust: 40, mood: 10 } }, result: 'The state apologises for the strike-breaking.' },
      { label: 'Restore order', position: [-500, 200, -400], effect: { local: { region: 'calloway', trust: -40, mood: -20 }, trust: -10 }, result: 'Order is restored. Calloway votes against every government for a generation.' },
    ],
  },
  {
    id: 'strike_dividend', title: 'The settlement pays off', chance: 80, cooldown: 30,
    text: 'The general strike\'s settlement created a fund in all but name. Workers now ask for the real thing.',
    when: (w) => answered(w, 'general_strike') === 0 && !w.legislation.laws.some((l) => l.id === 'dividend_fund'),
    options: [
      { label: 'Promise a national fund', position: [500, 200, 300], effect: { evidence: { law: 'dividend_fund', by: 250 }, trust: 10 }, result: 'A national fund moves to the top of the agenda.' },
      { label: 'The settlement was enough', position: [-300, 0, -200], effect: { trust: -15 }, result: 'The unions feel cheated.' },
    ],
  },
  {
    id: 'park_return', title: 'The tents return', chance: 70, cooldown: 8,
    text: 'The promised homes never came. The tents are back in Silverbay\'s park, twice as many as before.',
    when: (w) => answered(w, 'rent_protest') === 0 && !w.legislation.laws.some((l) => l.id === 'build_homes') && region(w, 'silverbay').needs.price[HOUSING] > 1400,
    options: [
      { label: 'Requisition empty offices as homes', position: [600, 0, 600], effect: { homes: { region: 'silverbay', by: 30 }, ownerWealth: -10, local: { region: 'silverbay', trust: 20 } }, result: 'Empty offices become homes overnight.' },
      { label: 'Clear the park again', position: [-500, 0, -400], effect: { trust: -30, local: { region: 'silverbay', mood: -20 } }, result: 'The park is cleared again. Trust is not restored.' },
    ],
  },
  {
    id: 'fleet_verdict', title: 'The convoy inquiry reports', chance: 90, cooldown: 30,
    text: 'The inquiry into the coast-road crash finds the trucks\' software was rushed out untested.',
    when: (w) => answered(w, 'freight_crash') === 0 && year(w) > 3,
    options: [
      { label: 'Make testing law', position: [100, -400, 100], effect: { evidence: { law: 'safety_testing', by: 250 }, trust: 15 }, result: 'Safety testing for machines becomes a cause.' },
      { label: 'Fine the maker and move on', position: [-300, 300, -100], effect: { ownerWealth: -5 }, result: 'The maker pays a fine.' },
    ],
  },
  {
    id: 'override_leak', title: 'The buried refusal leaks', chance: 70, cooldown: 30,
    text: 'The advisor\'s refusal, buried by ministers, leaks in full. It warned of exactly what has since happened.',
    when: (w) => answered(w, 'model_refusal') === 1,
    options: [
      { label: 'Apologise and open the archives', position: [300, -100, 300], effect: { trust: 10, evidence: { law: 'open_government', by: 250 } }, result: 'The government opens its archives.' },
      { label: 'Deny everything', position: [-400, 300, -200], effect: { trust: -35 }, result: 'The denial convinces no one.' },
    ],
  },
  {
    id: 'cooperative_wave', title: 'Co-operatives everywhere', chance: 60, cooldown: 30,
    text: 'The farm co-operatives have spread to freight, care and shops. Their members own the machines they work beside.',
    when: (w) => answered(w, 'harrow_coop') === 0 && year(w) > 10,
    options: [
      { label: 'Give co-operatives first claim on public contracts', position: [600, 200, 400], effect: { ownerWealth: -60, mood: 15 }, result: 'Co-operatives win a growing share of the economy.' },
      { label: 'Treat them like any business', position: [-200, 200, -100], effect: { mood: 5 }, result: 'The co-operatives compete on their own.' },
    ],
  },
  {
    id: 'compact_success', title: 'Silverbay\'s cranes', chance: 80, cooldown: 30,
    text: 'Under the housing compact, machines are raising homes in Silverbay faster than anyone thought possible. Other cities want the same.',
    when: (w) => w.legislation.laws.some((l) => l.id === 'silverbay_compact' && l.effective <= w.tick),
    options: [
      { label: 'Take it nationwide', position: [300, 300, 400], effect: { evidence: { law: 'build_homes', by: 300 }, recognition: 15 }, result: 'Public home building is proposed for the whole nation.' },
      { label: 'Let Silverbay be the exception', position: [-100, 0, 0], effect: { local: { region: 'silverbay', mood: 10 } }, result: 'Silverbay keeps its compact to itself.' },
    ],
  },
  {
    id: 'guarantee_parks', title: 'The guarantee\'s gardens', chance: 70, cooldown: 20,
    text: 'People in guaranteed public work have restored every park, canal and footpath in the country. Even critics are impressed.',
    when: (w) => w.policy.jobGuarantee > 0,
    options: [
      { label: 'Celebrate the work', position: [400, -100, 400], effect: { mood: 15, trust: 15 }, result: 'A national day honours the guarantee\'s workers.' },
      { label: 'Ask what it costs', position: [-400, 100, -300], effect: { trust: -5, evidence: { law: 'job_guarantee', by: -100 } }, result: 'The cost of the guarantee becomes a talking point.' },
    ],
  },
  {
    id: 'wealth_flight', title: 'Fortunes on the move', chance: 60, cooldown: 8,
    text: 'With a wealth tax coming, the richest families shift their fortunes abroad through a maze of shell companies.',
    when: (w) => w.policy.wealthTax > 0,
    options: [
      { label: 'An exit tax, and treaties to follow the money', position: [600, 0, 300], effect: { ownerWealth: -40, trust: 15 }, result: 'Most of the money is caught at the border.' },
      { label: 'Let them go', position: [-400, 0, -200], effect: { ownerWealth: -80, debtWeeks: 1 }, result: 'Billions leave, and so does a year of revenue.' },
    ],
  },
  {
    id: 'board_success', title: 'Workers in the boardroom', chance: 60, cooldown: 20,
    text: 'Firms with workers on the board are automating as fast as any, but retraining their people instead of firing them.',
    when: (w) => w.policy.codetermination > 0,
    options: [
      { label: 'Publish the evidence', position: [400, 0, 300], effect: { trust: 10, evidence: { law: 'profit_sharing', by: 250 } }, result: 'The evidence makes the case for profit sharing.' },
      { label: 'Keep it low key', position: [-200, 0, 0], effect: {}, result: 'The results circulate quietly.' },
    ],
  },
  {
    id: 'assembly_capture', title: 'Lobbyists in the assembly', chance: 40, cooldown: 10,
    text: 'Platform owners are caught paying consultants to coach members of a citizens\' assembly.',
    when: (w) => w.policy.voice >= 200 && ownerShare(w.economy) > 500,
    options: [
      { label: 'Ban lobbying outright', position: [500, -100, 200], effect: { trust: 15, evidence: { law: 'lobbying_ban', by: 300 } }, result: 'A lobbying ban is put to parliament.' },
      { label: 'Tighten the rules a little', position: [0, 0, 0], effect: { trust: -10 }, result: 'New rules are drafted; nobody is satisfied.' },
    ],
  },
  {
    id: 'cheap_power', title: 'Power too cheap to meter', chance: 70, cooldown: 30,
    text: 'On sunny, windy days the grid now gives power away. Factories, greenhouses and homes run free.',
    when: (w) => w.regions.every((r) => r.needs.price[ENERGY] <= 550),
    options: [
      { label: 'Free power for every home', position: [500, 300, 500], effect: { evidence: { law: 'energy_commons', by: 300 }, mood: 10 }, result: 'Energy for homes becomes a public good.' },
      { label: 'Let firms profit from it', position: [-400, 400, -300], effect: { ownerWealth: 20 }, result: 'Energy firms report record profits.' },
    ],
  },
  {
    id: 'old_tech', title: 'The repair cafes', chance: 50, cooldown: 12,
    text: 'People are fixing things again: phones, bikes, washing machines. Manufacturers say repair threatens their machines\' safety.',
    when: (w) => w.policy.purpose >= 200,
    options: [
      { label: 'A right to repair', position: [400, -100, 300], effect: { mood: 10, ownerWealth: -10 }, result: 'The right to repair becomes law in all but name.' },
      { label: 'Side with the manufacturers', position: [-400, 300, -200], effect: { trust: -10 }, result: 'Repair cafes face lawsuits.' },
    ],
  },
  {
    id: 'pension_fund_raid', title: 'Raid the fund?', chance: 60, cooldown: 8,
    text: 'With debt climbing, ministers eye the national fund. Spend it now, or keep it for the generations it was meant for?',
    when: (w) => w.economy.fund > w.economy.output * 20 && debtRatio(w.economy) > 1200,
    options: [
      { label: 'Keep the fund whole', position: [400, 0, 400], effect: { trust: 10 }, result: 'The fund is left untouched.' },
      { label: 'Use it to pay down debt', position: [-200, 0, -100], effect: { debtWeeks: -4, trust: -15 }, result: 'A slice of the fund pays down the debt.' },
    ],
  },
  {
    id: 'heartland_rally', title: 'The great rally', chance: 50, cooldown: 6,
    text: 'Half a million people march on Corvel behind the Heartland League: stop the machines, bring back the jobs.',
    when: (w) => jobless(w) > 250 && nationTotals(w).trust < 350,
    options: [
      { label: 'Meet the marchers', position: [100, -400, 200], effect: { trust: 15, evidence: { law: 'safety_testing', by: 150 } }, result: 'Ministers meet the marchers in the square.' },
      { label: 'Wait for them to go home', position: [-300, 300, -200], effect: { trust: -15, recognition: -10 }, result: 'The marchers go home angrier.' },
    ],
  },
  {
    id: 'renaissance_prize', title: 'A prize for the long dawn', chance: 60, cooldown: 40,
    text: 'An international prize honours the nation for showing how a society can live well alongside its machines.',
    when: (w) => nationTotals(w).mood > 600 && nationTotals(w).trust > 550,
    options: [
      { label: 'Share it with everyone', position: [400, 200, 500], effect: { mood: 20, trust: 20, recognition: 30 }, result: 'The prize is dedicated to everyone who lived through the hard years.' },
      { label: 'Accept it quietly', position: [0, 0, 0], effect: { mood: 10 }, result: 'Ministers accept the prize at a quiet ceremony.' },
    ],
  },
  {
    id: 'tunnel_vision', title: 'Machines that only see profit', chance: 30, cooldown: 12,
    text: 'An audit finds the systems approving loans and leases quietly favour the already rich.',
    when: (w) => w.policy.oversight < 500 && cap(w) > 450_000,
    options: [
      { label: 'Audit every public decision system', position: [300, -200, 300], effect: { trust: 10, evidence: { law: 'open_government', by: 200 } }, result: 'Every decision system is to be audited.' },
      { label: 'The machines are neutral', position: [-400, 400, -200], effect: { trust: -20 }, result: 'Ministers insist the machines are neutral.' },
    ],
  },
  {
    id: 'sunmeadow_young', title: 'The young of Sunmeadow', chance: 70, cooldown: 30,
    text: 'The care villages have done something unexpected: young people paid to help the old are staying in Sunmeadow, and starting families.',
    when: (w) => w.legislation.laws.some((l) => l.id === 'sunmeadow_villages' && l.effective <= w.tick),
    options: [
      { label: 'Fund new schools there', position: [300, 100, 400], effect: { local: { region: 'sunmeadow', mood: 25, trust: 15 } }, result: 'Sunmeadow opens its first new schools in decades.' },
      { label: 'Let it be', position: [-100, 0, 0], effect: { local: { region: 'sunmeadow', mood: 10 } }, result: 'Sunmeadow grows a little younger.' },
    ],
  },
  {
    id: 'grandparents', title: 'The grandparent generation', chance: 50, cooldown: 15,
    text: 'Retirees with time and skills are teaching trades, minding children and mentoring the young out of work.',
    when: (w) => w.policy.purpose >= 300 && nationTotals(w).retired * 6 > nationTotals(w).population,
    options: [
      { label: 'Pay them a mentor\'s stipend', position: [300, 0, 400], effect: { debtWeeks: 1, mood: 15, trust: 10 }, result: 'Mentors are paid for their time.' },
      { label: 'Thank them', position: [0, 0, 0], effect: { mood: 5 }, result: 'Their work continues unpaid, and appreciated.' },
    ],
  },
  {
    id: 'autonomous_weapons', title: 'Machines at the border', chance: 20, cooldown: 20,
    text: 'The neighbouring republic deploys autonomous patrols on the border. Generals want our own.',
    when: (w) => cap(w) > 600_000,
    options: [
      { label: 'Refuse, and push for a ban abroad', position: [300, -500, 200], effect: { trust: 10, recognition: 10 }, result: 'The nation campaigns for a ban on autonomous weapons.' },
      { label: 'Match them', position: [-400, 700, -300], effect: { debtWeeks: 2, trust: -15 }, result: 'Autonomous patrols are ordered.' },
    ],
  },
  {
    id: 'empty_offices', title: 'Empty towers', chance: 50, cooldown: 12,
    text: 'Half the office towers in Corvel and Silverbay stand empty now that software does the paperwork.',
    when: (w) => adopted(w, 'corvel', 2) > 500,
    options: [
      { label: 'Turn them into homes', position: [500, 200, 500], effect: { debtWeeks: 1, homes: { region: 'silverbay', by: 30 } }, result: 'The towers are converted into homes.' },
      { label: 'Let owners decide', position: [-400, 200, -300], effect: { ownerWealth: -10 }, result: 'Most towers stay empty.' },
    ],
  },
  {
    id: 'sports_league', title: 'Everyone plays', chance: 60, cooldown: 15,
    text: 'With shorter weeks and steady incomes, amateur sport has exploded: leagues in every town, crowds every weekend.',
    when: (w) => w.policy.workweek < 1000 || w.economy.paid > 100,
    options: [
      { label: 'Build pitches and pools', position: [300, 100, 400], effect: { debtWeeks: 1, mood: 20 }, result: 'New pitches and pools open everywhere.' },
      { label: 'Enjoy the matches', position: [0, 0, 0], effect: { mood: 10 }, result: 'The leagues thrive on their own.' },
    ],
  },
  {
    id: 'algorithm_strike', title: 'The schedulers walk out', chance: 40, cooldown: 10,
    text: 'The last human supervisors of the freight and hospital scheduling systems go on strike. Nobody else knows how to override the machines.',
    when: (w) => cap(w) > 700_000 && w.policy.oversight < 600,
    options: [
      { label: 'Meet their demands and train more', position: [300, -200, 300], effect: { debtWeeks: 1, trust: 10, evidence: { law: 'oversight_board', by: 200 } }, result: 'The supervisors win, and train a new generation.' },
      { label: 'Let the machines run alone', position: [-300, 600, -200], effect: { trust: -25, capability: 10_000 }, result: 'The machines run unsupervised. For now, nothing breaks.' },
    ],
  },
  {
    id: 'second_spring', title: 'Births are rising again', chance: 60, cooldown: 30,
    text: 'For the first time in a generation, more babies are being born. Demographers credit secure incomes and shorter weeks.',
    when: (w) => nationTotals(w).mood > 580 && nationTotals(w).afford > 950,
    options: [
      { label: 'Free childcare for all', position: [400, 100, 600], effect: { debtWeeks: 1, mood: 20, trust: 10 }, result: 'Childcare becomes free everywhere.' },
      { label: 'Congratulate the parents', position: [0, 0, 0], effect: { mood: 10 }, result: 'The nation celebrates its babies.' },
    ],
  },
];

export interface Pending {
  event: number;
  tick: number;
}

export interface EventLog {
  last: number[];
  // The response taken the last time each event happened, or -1.
  chosen: number[];
  pending: Pending | null;
}

export function startEvents(): EventLog {
  return { last: EVENTS.map(() => -1_000_000), chosen: EVENTS.map(() => -1), pending: null };
}

// How an earlier crisis was answered, for the ones that follow from it: the response's index, or -1.
export function answered(w: World, id: string): number {
  return w.events.chosen[EVENTS.findIndex((e) => e.id === id)] ?? -1;
}

// Records a response and applies its effect.
export function settle(w: World, event: number, option: number): void {
  w.events.chosen[event] = option;
  applyEffect(w, EVENTS[event].options[option].effect);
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

function nudge(w: World, mood: number, trust: number, only = -1): void {
  for (const [i, r] of w.regions.entries()) {
    if (only >= 0 && i !== only) continue;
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
  if (fx.local) nudge(w, fx.local.mood ?? 0, fx.local.trust ?? 0, regionIndex(fx.local.region));
}

// How long a decision may wait for the player before the cabinet decides without them.
export const DECISION_WEEKS = 8;
