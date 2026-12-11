// The dashboard column: the nation at a glance, the map overlay choice, and the chosen region.
import { BANDS } from '../sim/people';
import { REGIONS } from '../sim/regions';
import { SECTORS } from '../sim/sectors';
import { allSectorTotals, nationTotals, regionTotals, type Totals } from '../sim/stats';
import type { World } from '../sim/world';
import { escapeHtml, fmtPct, fmtPeople, fmtScore, fmtWage } from './format';
import { OVERLAYS, type Overlay } from './overlays';

const AGE_COLOURS = ['#7fb3d5', '#9bd1a5', '#e8c46a', '#e39b5b', '#b48ac9'];

function meter(v: number, id: string): string {
  return `<div class="meter" data-testid="${id}"><span style="width:${Math.round(v / 10)}%"></span></div>`;
}

function row(label: string, value: string, id: string): string {
  return `<div class="row"><span>${label}</span><b data-testid="${id}">${value}</b></div>`;
}

function totalsBlock(t: Totals, prefix: string): string {
  return [
    row('People', fmtPeople(t.population), `${prefix}-population`),
    row('Working age', fmtPeople(t.workforce), `${prefix}-workforce`),
    row('Jobless', fmtPct(t.unemployment), `${prefix}-jobless`),
    row('Average wage', fmtWage(t.wage), `${prefix}-wage`),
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

function sectorTable(world: World, region: number): string {
  const rows = allSectorTotals(world, region)
    .map((t, s) => `<tr title="${escapeHtml(SECTORS[s].blurb)}"><td>${SECTORS[s].name}</td><td>${fmtPeople(t.workforce)}</td><td>${fmtPct(t.unemployment)}</td><td>${t.wage.toLocaleString('en-US')}</td></tr>`)
    .join('');
  return `<table class="sectors" data-testid="sector-table"><thead><tr><th>Sector</th><th>Workers</th><th>Jobless</th><th>Wage/wk</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function regionPanel(world: World, region: number): string {
  if (region < 0) return `<section data-testid="region-panel"><p class="hint">Click a region on the map.</p></section>`;
  const def = REGIONS[region];
  return `<section data-testid="region-panel">
    <h2 data-testid="region-name">${escapeHtml(def.name)}</h2>
    <div class="kind">${escapeHtml(def.kind)}</div>
    <p class="problem">${escapeHtml(def.problem)}</p>
    ${totalsBlock(regionTotals(world.regions[region]), 'region')}
    <h3>Ages</h3>${ageBar(world, region)}
    <h3>Work</h3>${sectorTable(world, region)}
  </section>`;
}

export function renderDashboard(el: HTMLElement, world: World, overlay: Overlay, region: number): void {
  const buttons = OVERLAYS.map(
    (o) => `<button data-overlay="${o.id}" data-testid="overlay-${o.id}" class="${o.id === overlay.id ? 'active' : ''}">${o.name}</button>`,
  ).join('');
  el.innerHTML = `<section data-testid="nation-panel"><h2>The nation</h2>${totalsBlock(nationTotals(world), 'nation')}</section>
    <section><h3>Map shows</h3><div class="overlays">${buttons}</div></section>
    ${regionPanel(world, region)}`;
}
