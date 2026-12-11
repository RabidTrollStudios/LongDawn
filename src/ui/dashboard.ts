// The dashboard column: the map overlay choice, then tabs for the nation, the economy, trends and the chosen region.
import { debtRatio, labourShare, ownerShare } from '../sim/economy';
import { freeShare, NEED_COUNT, NEEDS, SAFETY, security, type NeedsState } from '../sim/needs';
import { BANDS } from '../sim/people';
import { REGIONS } from '../sim/regions';
import { SECTORS } from '../sim/sectors';
import { allSectorTotals, nationTotals, regionTotals, type Totals } from '../sim/stats';
import type { World } from '../sim/world';
import { trendsBlock } from './charts';
import { escapeHtml, fmtIndex, fmtMoney, fmtPct, fmtPeople, fmtScore, fmtWage } from './format';
import { OVERLAYS, type Overlay } from './overlays';
import { newsTab, PARTY_COLOURS, politicsTab } from './politicsView';
import { lawsTab } from './lawsView';
import { PARTIES, PLAYER } from '../sim/parties';

export const TABS = ['nation', 'economy', 'trends', 'region', 'politics', 'laws', 'news'] as const;
export type Tab = (typeof TABS)[number];
const TAB_NAMES: Record<Tab, string> = {
  nation: 'Nation',
  economy: 'Economy',
  trends: 'Trends',
  region: 'Region',
  politics: 'Politics',
  laws: 'Laws',
  news: 'News',
};

const AGE_COLOURS = ['#7fb3d5', '#9bd1a5', '#e8c46a', '#e39b5b', '#b48ac9'];

function meter(v: number, id: string): string {
  return `<div class="meter" data-testid="${id}"><span style="width:${Math.round(v / 10)}%"></span></div>`;
}

function row(label: string, value: string, id: string, title = ''): string {
  const tip = title ? ` title="${escapeHtml(title)}"` : '';
  return `<div class="row"${tip}><span>${label}</span><b data-testid="${id}">${value}</b></div>`;
}

function totalsBlock(t: Totals, prefix: string): string {
  return [
    row('People', fmtPeople(t.population), `${prefix}-population`),
    row('Working age', fmtPeople(t.workforce), `${prefix}-workforce`),
    row('Jobless', fmtPct(t.unemployment), `${prefix}-jobless`),
    row('Average wage', fmtWage(t.wage), `${prefix}-wage`),
    row('Work automated', fmtPct(t.automation), `${prefix}-automation`),
    row('Mood', fmtScore(t.mood), `${prefix}-mood`),
    meter(t.mood, `${prefix}-mood-meter`),
    row('Trust', fmtScore(t.trust), `${prefix}-trust`),
    meter(t.trust, `${prefix}-trust-meter`),
  ].join('');
}

function ageBar(world: World, region: number): string {
  const r = world.regions[region];
  const bands = [0, 1, 2].map((b) => r.cohorts.filter((_, i) => i % BANDS.length === b).reduce((s, c) => s + c.people, 0));
  const parts = [r.children, ...bands, r.retired];
  const total = parts.reduce((a, b) => a + b, 0);
  const names = ['Children', ...BANDS.map((b) => `${b.name} ${b.ages}`), 'Retired'];
  const segs = parts
    .map((n, i) => `<span style="width:${(n * 100) / total}%;background:${AGE_COLOURS[i]}" title="${names[i]}: ${fmtPeople(n)}"></span>`)
    .join('');
  const key = parts
    .map((n, i) => `<li><i style="background:${AGE_COLOURS[i]}"></i>${names[i]} <b>${fmtPct(Math.floor((n * 1000) / total))}</b></li>`)
    .join('');
  return `<div class="ages" data-testid="age-bar">${segs}</div><ul class="age-key">${key}</ul>`;
}

function sectorTable(world: World, region?: number): string {
  const rows = allSectorTotals(world, region)
    .map(
      (t, s) =>
        `<tr title="${escapeHtml(SECTORS[s].blurb)}"><td>${SECTORS[s].name}</td><td>${fmtPeople(t.workforce)}</td><td>${fmtPct(t.unemployment)}</td><td>${fmtPct(t.automation)}</td><td>${t.wage.toLocaleString('en-US')}</td></tr>`,
    )
    .join('');
  return `<table class="sectors" data-testid="sector-table"><thead><tr><th>Sector</th><th>Workers</th><th>Jobless</th><th>Auto</th><th>Wage</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// Population-weighted needs across regions, for the nation view.
function nationNeeds(world: World): NeedsState {
  const first = world.regions[0].needs;
  const sum = { ...first, price: first.price.map(() => 0), capacity: first.capacity.map(() => 0), afford: 0, safety: 0 };
  let people = 0;
  for (const r of world.regions) {
    const p = regionTotals(r).population;
    people += p;
    for (let n = 0; n < NEED_COUNT; n++) {
      sum.price[n] += r.needs.price[n] * p;
      sum.capacity[n] += r.needs.capacity[n] * p;
    }
    sum.afford += r.needs.afford * p;
    sum.safety += r.needs.safety * p;
  }
  return {
    ...sum,
    price: sum.price.map((v) => Math.floor(v / people)),
    capacity: sum.capacity.map((v) => Math.floor(v / people)),
    afford: Math.floor(sum.afford / people),
    safety: Math.floor(sum.safety / people),
  };
}

function needsTable(world: World, needs: NeedsState, id: string): string {
  const rows = NEEDS.map((def, n) => {
    const safety = n === SAFETY;
    const cells = safety
      ? '<td>-</td><td>-</td><td>-</td>'
      : `<td>${fmtPct(needs.capacity[n])}</td><td>${fmtIndex(needs.price[n])}</td><td>${fmtPct(freeShare(world.policy, n))}</td>`;
    return `<tr title="${escapeHtml(def.blurb)}"><td>${def.name}</td>${cells}<td>${fmtPct(security(needs, world.policy, n))}</td></tr>`;
  }).join('');
  return `<table class="sectors" data-testid="${id}"><thead><tr><th>Need</th><th title="Supply against what is needed">Supply</th><th title="Price; 100 at the start">Price</th><th title="Share the state provides free">Free</th><th title="Share people can count on">Secure</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function livingRows(t: Totals, prefix: string): string {
  return [
    row('Cost of a decent week', fmtWage(t.cost), `${prefix}-cost`, 'For one adult, after anything the state provides free.'),
    row('Needs incomes cover', fmtPct(t.afford), `${prefix}-afford`, 'On average, how much of that cost people can pay from their income.'),
  ].join('');
}

function nationTab(world: World): string {
  const t = nationTotals(world);
  return `<section data-testid="nation-panel"><h2>The nation</h2>${totalsBlock(t, 'nation')}
    <h3>Needs</h3>${livingRows(t, 'nation')}${needsTable(world, nationNeeds(world), 'needs-table')}
    <h3>Work</h3>${sectorTable(world)}</section>`;
}

function economyTab(world: World): string {
  const e = world.economy;
  const balance = e.revenue - e.spending;
  return `<section data-testid="economy-panel">
    <h2>Machines</h2>
    ${row('Machine capability', `${Math.round(e.capability / 10_000)}%`, 'economy-capability', 'What machines can do, against everything people do for work.')}
    ${row('Work automated', fmtPct(nationTotals(world).automation), 'economy-automation', 'Share of the work there was at the start that machines now do.')}
    <h3>Production</h3>
    ${row('Output', `${fmtMoney(e.output)}/wk`, 'economy-output')}
    ${row("Workers' share", fmtPct(labourShare(e)), 'economy-labour', 'Wages as a share of everything produced. The rest goes to owners.')}
    ${row('Wealth held by owners', fmtPct(ownerShare(e)), 'economy-owners', 'Owners of firms and machines, against everyone else.')}
    ${row('Prices', fmtIndex(e.priceLevel), 'economy-prices', 'Cost of everyday goods; 100 at the start.')}
    <h3>Government</h3>
    ${row('Revenue', `${fmtMoney(e.revenue)}/wk`, 'economy-revenue')}
    ${row('Spending', `${fmtMoney(e.spending)}/wk`, 'economy-spending')}
    ${row(balance >= 0 ? 'Surplus' : 'Deficit', `${fmtMoney(Math.abs(balance))}/wk`, 'economy-balance')}
    ${row('Debt', `${fmtPct(debtRatio(e))} of a year's output`, 'economy-debt')}
    ${row('National fund', fmtMoney(e.fund), 'economy-fund')}
    ${row('Dividend', `${e.paid}/wk per adult`, 'economy-dividend')}
  </section>`;
}

function trendsTab(world: World): string {
  return `<section data-testid="trends-panel"><h2>Over the generation</h2>${trendsBlock(world.history)}</section>`;
}

function regionPolitics(world: World, region: number): string {
  const pol = world.politics;
  const gov = pol.regionGov[region];
  const support = pol.regionPoll[region][PLAYER];
  const seats = pol.regionSeats[region].reduce((a, b) => a + b, 0);
  return `${row('Governed by', `<i class="chip" style="background:${PARTY_COLOURS[gov]}"></i>${escapeHtml(PARTIES[gov].name)}`, 'region-gov')}
    ${row('New Dawn support', fmtPct(support), 'region-support')}
    ${row('Seats', `${pol.regionSeats[region][PLAYER]} of ${seats} are New Dawn`, 'region-seats')}`;
}

function regionTab(world: World, region: number): string {
  if (region < 0) return `<section data-testid="region-panel"><p class="hint">Click a region on the map.</p></section>`;
  const def = REGIONS[region];
  return `<section data-testid="region-panel">
    <h2 data-testid="region-name">${escapeHtml(def.name)}</h2>
    <div class="kind">${escapeHtml(def.kind)}</div>
    <p class="problem">${escapeHtml(def.problem)}</p>
    ${regionPolitics(world, region)}
    ${totalsBlock(regionTotals(world.regions[region]), 'region')}
    <h3>Needs</h3>${livingRows(regionTotals(world.regions[region]), 'region')}${needsTable(world, world.regions[region].needs, 'region-needs-table')}
    <h3>Ages</h3>${ageBar(world, region)}
    <h3>Work</h3>${sectorTable(world, region)}
  </section>`;
}

export function renderDashboard(el: HTMLElement, world: World, overlay: Overlay, region: number, tab: Tab): void {
  const buttons = OVERLAYS.map(
    (o) => `<button data-overlay="${o.id}" data-testid="overlay-${o.id}" class="${o.id === overlay.id ? 'active' : ''}">${o.name}</button>`,
  ).join('');
  const tabs = TABS.map(
    (t) => `<button data-tab="${t}" data-testid="tab-${t}" class="${t === tab ? 'active' : ''}">${TAB_NAMES[t]}</button>`,
  ).join('');
  const body =
    tab === 'economy'
      ? economyTab(world)
      : tab === 'trends'
        ? trendsTab(world)
        : tab === 'region'
          ? regionTab(world, region)
          : tab === 'politics'
            ? politicsTab(world, region)
            : tab === 'laws'
              ? lawsTab(world, region)
            : tab === 'news'
              ? newsTab(world)
              : nationTab(world);
  el.innerHTML = `<section><h3>Map shows</h3><div class="overlays">${buttons}</div></section>
    <nav class="tabs">${tabs}</nav>
    ${body}`;
}
