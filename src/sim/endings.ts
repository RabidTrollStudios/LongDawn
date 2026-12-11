// How the generation ends. The five endings are loose types, not tests: the nation is scored against
// each and the closest one tells its story. A run can also end early if the country breaks, goes
// broke, or the movement fades away.
import { CAP_MAX } from './automation';
import { debtRatio, ownerShare } from './economy';
import { partyIndex } from './politics';
import { nationTotals } from './stats';
import type { World } from './world';

export type EndingId = 'renaissance' | 'comfortable' | 'lords' | 'breaking' | 'wait';
export type EarlyEnd = 'revolt' | 'bankrupt' | 'faded';

export interface EndingDef {
  id: EndingId;
  title: string;
  tone: 'hopeful' | 'bittersweet' | 'dark';
  story: readonly string[];
}

export const ENDINGS: readonly EndingDef[] = [
  {
    id: 'renaissance', title: 'The Second Renaissance', tone: 'hopeful',
    story: [
      'The machines do the work now: the fields, the freight, the forms. What they make belongs, in a real way, to everyone.',
      'Nobody goes hungry or homeless. People spend their days on what used to be called hobbies: building, teaching, caring, making music, arguing about philosophy in the square.',
      'Historians will call the hard years the long dawn. Those who lived through them call it something else: the time we chose each other.',
    ],
  },
  {
    id: 'comfortable', title: 'The Comfortable Sleep', tone: 'bittersweet',
    story: [
      'Everyone is fed, housed and entertained. The dividends arrive and the screens glow.',
      'But the machines and the fortunes they make belong to a few, and the many have stopped asking questions. Elections come and go; few bother to vote.',
      'It is not a bad life. It is just not quite anyone\'s own.',
    ],
  },
  {
    id: 'lords', title: 'The New Lords', tone: 'dark',
    story: [
      'The machines made the nation richer than ever, and nearly all of it belongs to the people who own them.',
      'Behind the gates, the owners live like no one in history. Outside, people scrape by on what is handed down, and on each other.',
      'The machines work beautifully. They just do not work for most people.',
    ],
  },
  {
    id: 'breaking', title: 'The Breaking', tone: 'dark',
    story: [
      'Trust ran out before the money did. The streets filled, the depots burned, and the machines were switched off by people who had nothing left to lose.',
      'Some say the country threw away its future. Others say it refused one that was never meant for them.',
      'Either way, the long dawn will have to start again.',
    ],
  },
  {
    id: 'wait', title: 'The Long Wait', tone: 'bittersweet',
    story: [
      'The nation held the machines at arm\'s length and changed as little as it could.',
      'Nobody fell too far, but nobody rose either. Elsewhere the world moved on, and the young moved with it.',
      'The dawn is still coming. It has simply been postponed.',
    ],
  },
];

// What is said first when a run ends early, before the ending's own story.
export const EARLY_TEXT: Record<EarlyEnd, string> = {
  revolt: 'Year after year of hardship and broken promises finally broke the country\'s patience.',
  bankrupt: 'The state ran out of money. Its creditors took the national fund and the public machines in settlement, and the people who own the debt now own the future.',
  faded: 'New Dawn faded from memory. Whatever came next, it came without the movement.',
};

export interface Verdict {
  ending: EndingId;
  early: EarlyEnd | null;
  tick: number;
  scores: Record<EndingId, number>;
}

export function scoreEndings(w: World): Record<EndingId, number> {
  const t = nationTotals(w);
  const own = ownerShare(w.economy);
  const cap = Math.floor((w.economy.capability * 1000) / CAP_MAX);
  const purpose = w.policy.purpose;
  const heartland = w.politics.government.includes(partyIndex('heartland')) ? 100 : 0;
  return {
    renaissance: t.mood - 550 + (t.trust - 450) + (550 - own) + Math.floor((t.afford - 900) / 2) + Math.floor(purpose / 4) + (cap > 700 ? 50 : -200),
    comfortable: t.mood - 450 + (450 - t.trust) + Math.floor((own - 500) / 2) + Math.floor((400 - purpose) / 4),
    lords: own - 650 + (450 - t.mood) + Math.floor((850 - t.afford) / 2),
    breaking: 300 - t.trust + (w.policy.pace < 800 ? 150 : 0) + heartland,
    wait: Math.floor((650 - cap) / 2) + 100 - Math.floor(Math.abs(t.mood - 450) / 2),
  };
}

export function judge(w: World, early: EarlyEnd | null): Verdict {
  const scores = scoreEndings(w);
  let ending: EndingId;
  if (early === 'revolt') ending = 'breaking';
  else if (early === 'bankrupt') ending = 'lords';
  else {
    const ids = Object.keys(scores) as EndingId[];
    ending = ids.reduce((best, id) => (scores[id] > scores[best] ? id : best), ids[0]);
  }
  return { ending, early, tick: w.tick, scores };
}

export function endingById(id: EndingId): EndingDef {
  return ENDINGS.find((e) => e.id === id)!;
}

// Weeks of deep crisis (very low trust and mood) a nation can stand before it breaks.
export const BREAKING_WEEKS = 52;
// Debt above this many per mille of a year's output bankrupts the state.
export const BANKRUPT_DEBT = 2500;
// The movement fades if, after this many years, it holds no seats and polls under 2%.
export const FADE_YEARS = 12;

// Checks for an early end. strain counts consecutive weeks of crisis.
export function earlyEnd(w: World, strain: number): EarlyEnd | null {
  if (strain >= BREAKING_WEEKS) return 'revolt';
  if (debtRatio(w.economy) > BANKRUPT_DEBT) return 'bankrupt';
  const years = Math.floor(w.tick / 52);
  if (years >= FADE_YEARS && w.politics.seats[0] === 0 && w.politics.poll[0] < 20) return 'faded';
  return null;
}

export function inCrisis(w: World): boolean {
  const t = nationTotals(w);
  return t.trust < 120 && t.mood < 250;
}
