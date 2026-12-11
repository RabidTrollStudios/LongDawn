// The end-of-generation report: what became of each region, what New Dawn did, and the turning
// points of the years between. Built from the world as it stands; nothing here changes it.
import { WEEKS_PER_YEAR } from './clock';
import { lawById } from './laws';
import { HOUSING } from './needs';
import { PLAYER } from './parties';
import { REGIONS } from './regions';
import { regionTotals, type Totals } from './stats';
import type { NewsItem, NewsKind, World } from './world';

export type Fortune = 'thriving' | 'mixed' | 'broken';

// What became of each region, by how it fared: in REGIONS order.
const REGION_FATES: readonly Record<Fortune, string>[] = [
  {
    thriving: 'Silverbay built the machines and, in the end, shared them: its teachers and nurses live in the city again.',
    mixed: 'Silverbay still makes the machines. Its towers gleam; its rents still drive out the people who keep it running.',
    broken: 'Silverbay became a fortress of the very rich, ringed by the tents of everyone it priced out.',
  },
  {
    thriving: 'Harrow Plains filled its emptied towns with newcomers who came for space and stayed for the quiet.',
    mixed: 'Harrow Plains feeds the nation with machines and a handful of people. The towns hold on, just.',
    broken: 'Harrow Plains is fields and machines and boarded windows. The last school closed years ago.',
  },
  {
    thriving: 'Ironvale\'s union halls became workshops and studios; the old pride found new things to make.',
    mixed: 'Ironvale\'s factories run themselves. Its people get by, and miss the work more than the wages.',
    broken: 'Ironvale is the angriest place in the country, and has every reason to be.',
  },
  {
    thriving: 'Port Calloway\'s docks are run by machines and its waterfront by the people, who turned it into the liveliest harbour on the coast.',
    mixed: 'Port Calloway moves more freight than ever with almost no one. The drivers\' cafes are museums now.',
    broken: 'Port Calloway\'s depots are fenced and guarded; its former drivers sit idle in sight of the trucks that replaced them.',
  },
  {
    thriving: 'Corvel\'s ministries shrank to a fraction, and its people found better uses for their days than paperwork.',
    mixed: 'Corvel runs on software now. The capital still argues about everything; fewer people listen.',
    broken: 'Corvel governs from behind barriers. Its squares belong to protesters by day and to no one by night.',
  },
  {
    thriving: 'Slate Hollow, of all places, came back: the young returned, and the old were finally remembered.',
    mixed: 'Slate Hollow is quieter than ever. It is no longer forgotten, but it is not much helped either.',
    broken: 'Slate Hollow was left behind twice: once by the mines, once by the machines.',
  },
  {
    thriving: 'Sunmeadow\'s malls became care homes, gardens and schools; its retirees teach the young what they know.',
    mixed: 'Sunmeadow ages gracefully enough, though care is stretched and the malls stand empty.',
    broken: 'Sunmeadow\'s young drift and its old wait for care that does not come.',
  },
];

export function fortune(t: Totals): Fortune {
  if (t.mood >= 580 && t.trust >= 450) return 'thriving';
  if (t.mood < 400 || t.trust < 220) return 'broken';
  return 'mixed';
}

export interface RegionFate {
  region: number;
  fortune: Fortune;
  text: string;
  totals: Totals;
  rents: number;
}

export function regionFates(w: World): RegionFate[] {
  return w.regions.map((r, i) => {
    const totals = regionTotals(r);
    const f = fortune(totals);
    return { region: i, fortune: f, text: REGION_FATES[i][f], totals, rents: r.needs.price[HOUSING] };
  });
}

export interface MovementRecord {
  leaders: { name: string; from: number; to: number }[];
  yearsInGovernment: number;
  bestSeats: number;
  finalSeats: number;
  lawsPassed: string[];
  lawsDefeated: number;
  pilots: number;
  pilotSuccesses: number;
}

export function movementRecord(w: World): MovementRecord {
  const pol = w.politics;
  const votes = w.legislation.votes.filter((v) => v.sponsor === 'player' && !v.repeal);
  return {
    leaders: pol.dawnLeaders.map((l) => ({ name: l.name, from: Math.floor(l.from / WEEKS_PER_YEAR) + 1, to: Math.floor((l.to ?? w.tick) / WEEKS_PER_YEAR) + 1 })),
    yearsInGovernment: Math.round(pol.govWeeks / WEEKS_PER_YEAR),
    bestSeats: Math.max(...w.history.map((s) => s.seats), pol.seats[PLAYER]),
    finalSeats: pol.seats[PLAYER],
    lawsPassed: votes.filter((v) => v.passed).map((v) => lawById(v.law)?.name ?? v.law),
    lawsDefeated: votes.filter((v) => !v.passed).length,
    pilots: w.news.filter((n) => n.kind === 'pilot' && n.text.includes('begins a pilot')).length,
    pilotSuccesses: w.news.filter((n) => n.kind === 'pilot' && n.text.includes('is a success')).length,
  };
}

// The kinds of news that make the chronicle; campaigning and the advisor's notes are left out.
const CHRONICLE: readonly NewsKind[] = ['law', 'election', 'crisis', 'pilot', 'people', 'warning'];

export interface ChronicleYear {
  year: number;
  items: NewsItem[];
}

// The turning points, year by year: laws, elections, crises, pilots and the comings and goings of
// New Dawn's own people (other parties' are left out unless they led their party).
export function chronicle(w: World): ChronicleYear[] {
  const years = new Map<number, NewsItem[]>();
  for (const n of w.news) {
    if (!CHRONICLE.includes(n.kind)) continue;
    if (n.kind === 'people' && n.tone !== 'bad' && !n.text.includes('leader of')) continue;
    if (n.kind === 'law' && n.text.includes('defeated') && !n.text.startsWith('New Dawn')) continue;
    const y = Math.floor(n.tick / WEEKS_PER_YEAR) + 1;
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push(n);
  }
  return [...years.entries()].sort((a, b) => a[0] - b[0]).map(([year, items]) => ({ year, items }));
}

export function regionName(i: number): string {
  return REGIONS[i].name;
}
