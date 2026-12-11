// The Laws tab: every law in the catalog, where it stands, what it would take to pass, and what
// the advisor thinks it would do. Also the crisis decision and the ending screens.
import { ADVISOR_NAME, latestForecast, type Forecast } from '../sim/advisor';
import { WEEKS_PER_YEAR } from '../sim/clock';
import { EARLY_TEXT, endingById, type Verdict } from '../sim/endings';
import { EVENTS } from '../sim/events';
import { LAWS, type LawCategory, type LawDef } from '../sim/laws';
import { available, canPilot, lawState, partyBacks, proposalCost, REPEAL_COST, PILOT_COST } from '../sim/legislation';
import { PARTIES, PLAYER } from '../sim/parties';
import { MAJORITY } from '../sim/politics';
import { REGIONS } from '../sim/regions';
import { nationTotals } from '../sim/stats';
import type { World } from '../sim/world';
import { chronicle, movementRecord, regionFates } from '../sim/epilogue';
import { regionTrends, sparkline, trendsBlock } from './charts';
import { escapeHtml, fmtIndex, fmtPct } from './format';
import { lawEffects } from './levers';
import { PARTY_COLOURS } from './politicsView';

const CATEGORIES: readonly LawCategory[] = ['Money', 'Work', 'Needs', 'Machines', 'Democracy', 'Regions'];

// How many seats would back a bill from the player today.
export function likelyVotes(world: World, def: LawDef): number {
  const pol = world.politics;
  return PARTIES.reduce((a, _, p) => a + (partyBacks(pol, world.legislation, p, def, 'player') ? pol.seats[p] : 0), 0);
}

function signed(n: number, unit = ''): string {
  return `${n > 0 ? '+' : ''}${n}${unit}`;
}

function forecastLine(f: Forecast): string {
  return `<div class="forecast" data-testid="forecast-${f.law}">${ADVISOR_NAME}: mood ${signed(Math.round(f.mood / 10))}, trust ${signed(Math.round(f.trust / 10))}, jobless ${signed(Math.round(f.jobless / 10))} pts, debt ${signed(Math.round(f.debt / 10))}% <small>(sure ${fmtPct(f.confidence)})</small></div>`;
}

function status(world: World, def: LawDef): string {
  const s = lawState(world.legislation, def.id);
  if (s) {
    if (s.effective > world.tick) return `<span class="badge pending">In ${s.effective - world.tick}w</span>`;
    return `<span class="badge active" title="How hard it would be to repeal">Law · dug in ${Math.round(s.entrenchment / 10)}</span>`;
  }
  const pilots = world.legislation.pilots.filter((x) => x.law === def.id);
  if (pilots.length) return `<span class="badge pilot">Pilot: ${pilots.map((x) => escapeHtml(REGIONS[x.region].name)).join(', ')}</span>`;
  if (!available(world.legislation, def)) return `<span class="badge locked">Needs ${(def.requires ?? []).map((r) => escapeHtml(LAWS.find((l) => l.id === r)?.name ?? r)).join(', ')}</span>`;
  return '';
}

function lawRow(world: World, def: LawDef, region: number): string {
  const pol = world.politics;
  const leg = world.legislation;
  const passed = !!lawState(leg, def.id);
  const buttons: string[] = [];
  if (!passed && available(leg, def)) {
    const cost = proposalCost(pol, def);
    const votes = likelyVotes(world, def);
    const off = pol.influence < cost ? ' disabled' : '';
    buttons.push(`<button class="mini" data-law="propose" data-id="${def.id}" data-testid="propose-${def.id}" title="Likely ${votes} of ${MAJORITY} needed"${off}>Vote ${cost}</button>`);
    buttons.push(`<span class="votes ${votes >= MAJORITY ? 'enough' : ''}" data-testid="votes-${def.id}">${votes}/${MAJORITY}</span>`);
    buttons.push(`<button class="mini" data-law="ask" data-id="${def.id}" data-testid="ask-${def.id}" title="Ask ${ADVISOR_NAME} for a four-year forecast">Ask</button>`);
  }
  if (def.pilot && !passed && region >= 0 && !canPilot(pol, leg, def, region)) {
    const off = pol.influence < PILOT_COST ? ' disabled' : '';
    buttons.push(`<button class="mini" data-law="pilot" data-id="${def.id}" data-region="${region}" data-testid="pilot-${def.id}"${off}>Pilot ${PILOT_COST}</button>`);
  }
  if (passed && pol.government.includes(PLAYER)) {
    const off = pol.influence < REPEAL_COST ? ' disabled' : '';
    buttons.push(`<button class="mini" data-law="repeal" data-id="${def.id}" data-testid="repeal-${def.id}"${off}>Repeal ${REPEAL_COST}</button>`);
  }
  const f = latestForecast(world, def.id);
  return `<li class="law" data-testid="law-${def.id}">
    <div class="law-head"><span title="${escapeHtml(def.blurb)}">${escapeHtml(def.name)}${def.pilot ? ' <small title="Can be piloted in one region">◐</small>' : ''}</span>${status(world, def)}</div>
    <div class="law-blurb">${escapeHtml(def.blurb)}</div>
    <div class="law-sets" data-testid="sets-${def.id}">${escapeHtml(lawEffects(def))}</div>
    <div class="law-acts">${buttons.join('')}</div>
    ${f && !passed ? forecastLine(f) : ''}
  </li>`;
}

export function lawsTab(world: World, region: number): string {
  const pol = world.politics;
  const a = world.advisor;
  const inGov = pol.government.includes(PLAYER);
  const how = inGov
    ? 'New Dawn is in government: your bills are government bills, and partners usually back them.'
    : 'New Dawn is in opposition: your bills are private bills, and need goodwill across the chamber.';
  const groups = CATEGORIES.map((c) => {
    const rows = LAWS.filter((l) => l.category === c)
      .map((l) => lawRow(world, l, region))
      .join('');
    return `<h3>${c}</h3><ul class="laws">${rows}</ul>`;
  }).join('');
  return `<section data-testid="laws-panel">
    <h2>Laws</h2>
    <p class="hint">${how} Influence: <b data-testid="laws-influence">${pol.influence}</b>.${region >= 0 && pol.regionGov[region] === PLAYER ? ` New Dawn governs ${escapeHtml(REGIONS[region].name)}: laws marked ◐ can be piloted there.` : ' Choose a region New Dawn governs to pilot laws there.'}</p>
    <div class="advisor" data-testid="advisor"><b>${ADVISOR_NAME}</b>, the national advisor. Reliability ${fmtPct(a.reliability)}; forecasts right ${a.hits}, wrong ${a.misses}. It runs the nation four years ahead with and without a law, and it can be wrong.</div>
    ${groups}
  </section>`;
}

export function eventModal(world: World): string {
  const p = world.events.pending;
  if (!p) return '';
  const ev = EVENTS[p.event];
  const options = ev.options
    .map((o, i) => `<button class="act" data-respond="${i}" data-testid="respond-${i}">${escapeHtml(o.label)}</button>`)
    .join('');
  return `<div class="modal-card" data-testid="event-card">
    <div class="kind">The cabinet must decide</div>
    <h2>${escapeHtml(ev.title)}</h2>
    <p>${escapeHtml(ev.text)}</p>
    <div class="acts">${options}</div>
  </div>`;
}

function stat(label: string, value: string): string {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

export const END_TABS = ['story', 'regions', 'movement', 'chronicle', 'charts'] as const;
export type EndTab = (typeof END_TABS)[number];
const END_TAB_NAMES: Record<EndTab, string> = {
  story: 'Story',
  regions: 'Regions',
  movement: 'New Dawn',
  chronicle: 'Chronicle',
  charts: 'Charts',
};

function storyPage(world: World, v: Verdict): string {
  const e = endingById(v.ending);
  const t = nationTotals(world);
  const story = [...(v.early ? [EARLY_TEXT[v.early]] : []), ...e.story].map((s) => `<p>${escapeHtml(s)}</p>`).join('');
  return `${story}
    <div class="stats">
      ${stat('Mood', `${Math.round(t.mood / 10)}`)}
      ${stat('Trust', `${Math.round(t.trust / 10)}`)}
      ${stat('Jobless', fmtPct(t.unemployment))}
      ${stat('New Dawn seats', `${world.politics.seats[PLAYER]}`)}
      ${stat('Laws in force', `${world.legislation.laws.length}`)}
    </div>`;
}

function regionsPage(world: World): string {
  return regionFates(world)
    .map(
      (f) => `<div class="fate ${f.fortune}" data-testid="fate-${REGIONS[f.region].id}">
        <div class="law-head"><b>${escapeHtml(REGIONS[f.region].name)}</b><span class="badge">${f.fortune}</span></div>
        <p>${escapeHtml(f.text)}</p>
        <div class="slot-info">Mood ${Math.round(f.totals.mood / 10)} · trust ${Math.round(f.totals.trust / 10)} · jobless ${fmtPct(f.totals.unemployment)} · rents ${fmtIndex(f.rents)} · governed by ${escapeHtml(PARTIES[world.politics.regionGov[f.region]].name)}</div>
      </div>`,
    )
    .join('');
}

function movementPage(world: World): string {
  const m = movementRecord(world);
  const leaders = m.leaders.map((l) => `<li>${escapeHtml(l.name)} <small>years ${l.from}-${l.to}</small></li>`).join('');
  const laws = m.lawsPassed.length ? m.lawsPassed.map((l) => `<li>${escapeHtml(l)}</li>`).join('') : '<li>None</li>';
  return `<div class="stats">
      ${stat('Years in government', `${m.yearsInGovernment}`)}
      ${stat('Most seats', `${m.bestSeats}`)}
      ${stat('Seats at the end', `${m.finalSeats}`)}
      ${stat('Bills defeated', `${m.lawsDefeated}`)}
      ${stat('Pilots that worked', `${m.pilotSuccesses} of ${m.pilots}`)}
    </div>
    <h3>Leaders</h3><ul class="plain" data-testid="dawn-leaders">${leaders}</ul>
    <h3>Laws New Dawn passed</h3><ul class="plain" data-testid="dawn-laws">${laws}</ul>
    <h3>New Dawn in the polls</h3>${sparkline(world.history, { id: 'support-end', name: '', colour: PARTY_COLOURS[PLAYER], lo: 0, hi: 500, value: (s) => s.support, format: fmtPct })}`;
}

function chroniclePage(world: World): string {
  const years = chronicle(world)
    .map(
      (y) =>
        `<li><b>Year ${y.year}</b><ul class="news">${y.items.map((n) => `<li class="${n.tone}">${escapeHtml(n.text)}</li>`).join('')}</ul></li>`,
    )
    .join('');
  return `<ul class="chronicle" data-testid="chronicle">${years || '<li>Nothing happened.</li>'}</ul>`;
}

function chartsPage(world: World): string {
  return `<h3>The nation</h3><div class="ending-trends">${trendsBlock(world.history)}</div>
    <h3>Mood by region</h3><div class="ending-trends" data-testid="region-trends">${regionTrends(world.history)}</div>`;
}

export function endingScreen(world: World, v: Verdict, tab: EndTab = 'story'): string {
  const e = endingById(v.ending);
  const year = Math.floor(v.tick / WEEKS_PER_YEAR) + 1;
  const tabs = END_TABS.map(
    (t) => `<button data-endtab="${t}" data-testid="end-${t}" class="${t === tab ? 'active' : ''}">${END_TAB_NAMES[t]}</button>`,
  ).join('');
  const page =
    tab === 'regions'
      ? regionsPage(world)
      : tab === 'movement'
        ? movementPage(world)
        : tab === 'chronicle'
          ? chroniclePage(world)
          : tab === 'charts'
            ? chartsPage(world)
            : storyPage(world, v);
  return `<div class="modal-card ending ${e.tone}" data-testid="ending-card">
    <div class="kind">${v.early ? `The generation ends early, in year ${year}` : `The generation ends, seed ${world.seed}`}</div>
    <h2 data-testid="ending-title">${escapeHtml(e.title)}</h2>
    <nav class="tabs end-tabs">${tabs}</nav>
    <div data-testid="end-page">${page}</div>
    <div class="acts"><button class="act" data-testid="new-generation" data-new="1">A new generation</button></div>
  </div>`;
}
