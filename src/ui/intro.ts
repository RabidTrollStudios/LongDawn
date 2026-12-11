// Intro cards: short notes that introduce each part of the game the first time it matters.
// They live in the page only: they read the world, never change it, and are not saved with it.
import { debtRatio } from '../sim/economy';
import { PLAYER } from '../sim/parties';
import { nationTotals } from '../sim/stats';
import type { World } from '../sim/world';
import type { Tab } from './dashboard';
import { escapeHtml } from './format';

export interface IntroCard {
  id: string;
  title: string;
  text: string;
  // The dashboard tab that "Show me" opens, if any.
  tab?: Tab;
  when(w: World): boolean;
}

const YEAR = 52;
const jobless = (w: World) => nationTotals(w).unemployment;

export const CARDS: readonly IntroCard[] = [
  {
    id: 'welcome', title: 'The long dawn begins',
    text: 'Machines are about to do most of the work people do. You lead New Dawn, a small movement with a big idea: let the machines work, and share what they make. You have one generation, forty years. Space pauses and resumes; 1, 2 and 3 set the speed.',
    when: () => true,
  },
  {
    id: 'map', title: 'Seven regions, seven problems',
    text: 'Each region of the nation has its own trouble, from Silverbay\'s rents to Slate Hollow\'s forgotten towns. Click a region to see its people, needs and work. The buttons above the tabs change what the map shows.',
    tab: 'region', when: (w) => w.tick >= 4,
  },
  {
    id: 'influence', title: 'Influence',
    text: 'New Dawn earns influence every week from its seats, its regions and its fame. Spend it on campaigns, media pushes, raising your people\'s profiles and winning other parties\' goodwill.',
    tab: 'politics', when: (w) => w.politics.influence >= 150,
  },
  {
    id: 'saves', title: 'Saved as you go',
    text: 'The game saves itself at the start of every year. Use Saves to keep a game in a slot of its own, or to share one as text.',
    when: (w) => w.tick >= YEAR,
  },
  {
    id: 'election', title: 'Election night',
    text: 'Seats are won region by region, and governments are coalitions. Small parties can decide who rules: goodwill makes New Dawn a partner others will choose.',
    tab: 'politics', when: (w) => w.politics.elections >= 2,
  },
  {
    id: 'laws', title: 'Bringing a law',
    text: 'From opposition, New Dawn can bring private bills, but they pass only with wide support. The Laws tab shows the likely votes, what each law changes, and what Meridian, the national advisor, predicts. Meridian can be wrong.',
    tab: 'laws', when: (w) => w.politics.seats[PLAYER] >= 12 || w.tick >= 3 * YEAR,
  },
  {
    id: 'machines', title: 'The machines arrive',
    text: 'Machines are now doing a real share of the work. Watch the Economy and Trends tabs: joblessness will rise before the benefits reach everyone. That gap is the valley you must cross.',
    tab: 'trends', when: (w) => w.economy.capability >= 200_000,
  },
  {
    id: 'valley', title: 'The valley',
    text: 'One worker in ten has no job. Mood and trust will follow unless people can still afford a decent life. Free provision, a dividend, purpose programmes and a shorter week are all ways across; each has a cost.',
    tab: 'nation', when: (w) => jobless(w) >= 100,
  },
  {
    id: 'rents', title: 'Rents are climbing',
    text: 'Where homes are scarce, rents rise and everyone feels poorer. The state can build homes, tax land held empty, or cover part of the rent.',
    tab: 'region', when: (w) => w.regions.some((r) => r.needs.price[1] >= 1200),
  },
  {
    id: 'government', title: 'In government',
    text: 'New Dawn is in government. Your bills are now government bills, and partners usually back them. Crises now wait on the cabinet: when one arrives, the clock stops until you answer.',
    tab: 'laws', when: (w) => w.politics.government.includes(PLAYER),
  },
  {
    id: 'pilots', title: 'A region of your own',
    text: 'New Dawn governs a region. Laws marked with a half circle can be piloted there first; a pilot that works makes the law far easier to pass everywhere.',
    tab: 'laws', when: (w) => w.politics.regionGov.includes(PLAYER),
  },
  {
    id: 'debt', title: 'The debt is rising',
    text: 'Public debt has passed 120% of a year\'s output. Above 250% the state defaults, and its creditors take what the nation owns. Pay for what you give: taxes on profits, land and wealth, or the Commons budget.',
    tab: 'economy', when: (w) => debtRatio(w.economy) >= 1200,
  },
  {
    id: 'trust', title: 'Trust is running out',
    text: 'Trust is low and falling. If the nation stays in deep crisis for a year, it breaks. Being heard helps: citizens\' assemblies, a public broadcaster and open government all hold trust up.',
    tab: 'laws', when: (w) => nationTotals(w).trust < 250,
  },
];

const KEY = 'longDawn.tips';

export function tipsOn(): boolean {
  return localStorage.getItem(KEY) !== 'off';
}

export function setTips(on: boolean): void {
  localStorage.setItem(KEY, on ? 'on' : 'off');
}

// Which cards have been seen in this game. Cards already true when a game is opened partway
// through count as seen, so a loaded game does not flood the screen.
export class Intro {
  private seen = new Set<string>();
  current: IntroCard | null = null;

  constructor(w: World) {
    this.reset(w);
  }

  reset(w: World): void {
    this.seen.clear();
    this.current = null;
    if (w.tick > 0) for (const c of CARDS) if (c.when(w)) this.seen.add(c.id);
  }

  // The next card due, if none is showing. Returns true when a new card appears.
  check(w: World): boolean {
    if (this.current || !tipsOn() || w.verdict) return false;
    const next = CARDS.find((c) => !this.seen.has(c.id) && c.when(w));
    if (!next) return false;
    this.seen.add(next.id);
    this.current = next;
    return true;
  }

  dismiss(): void {
    this.current = null;
  }

  seenCount(): number {
    return this.seen.size;
  }
}

export function introCard(card: IntroCard): string {
  const show = card.tab ? `<button class="mini" data-intro="show" data-testid="intro-show">Show me</button>` : '';
  return `<div class="intro" data-testid="intro-card" data-card="${card.id}">
    <div class="kind">${CARDS.indexOf(card) + 1} of ${CARDS.length}</div>
    <h3>${escapeHtml(card.title)}</h3>
    <p>${escapeHtml(card.text)}</p>
    <div class="law-acts">
      <button class="mini" data-intro="ok" data-testid="intro-ok">Got it</button>
      ${show}
      <button class="mini" data-intro="off" data-testid="intro-off">No more tips</button>
    </div>
  </div>`;
}
