// The Politics tab: the chamber, the parties, the government, and the player's own movement.
import { WEEKS_PER_YEAR } from '../sim/clock';
import { ACTIONS } from '../sim/actions';
import { EVENTS } from '../sim/events';
import { AXES, PARTIES, PLAYER } from '../sim/parties';
import { influenceIncome, MAJORITY, SEATS } from '../sim/politics';
import { REGIONS } from '../sim/regions';
import type { World } from '../sim/world';
import { escapeHtml, fmtPct } from './format';

export const PARTY_COLOURS = ['#f2a65a', '#5b8fd9', '#d9534f', '#7cae5b', '#b48ac9'];

function chip(party: number): string {
  return `<i class="chip" style="background:${PARTY_COLOURS[party]}"></i>`;
}

// Seats laid out in a half circle, filled party by party from left to right.
export function chamber(seats: readonly number[]): string {
  const rows = 8;
  const spots: { x: number; y: number; a: number }[] = [];
  for (let row = 0; row < rows; row++) {
    const radius = 60 + row * 10;
    const count = Math.round((SEATS * radius) / (rows * 60 + 10 * ((rows * (rows - 1)) / 2)));
    for (let k = 0; k < count; k++) {
      const a = Math.PI - (Math.PI * (k + 0.5)) / count;
      spots.push({ x: 150 + radius * Math.cos(a), y: 140 - radius * Math.sin(a), a });
    }
  }
  spots.sort((p, q) => q.a - p.a);
  const colours: string[] = [];
  seats.forEach((n, p) => {
    for (let i = 0; i < n; i++) colours.push(PARTY_COLOURS[p]);
  });
  const dots = spots
    .slice(0, SEATS)
    .map((s, i) => `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="3.4" fill="${colours[i] ?? '#2e3442'}"/>`)
    .join('');
  return `<svg class="chamber" viewBox="0 0 300 150" data-testid="chamber">${dots}<text x="150" y="138" text-anchor="middle" class="chamber-label">${MAJORITY} for a majority</text></svg>`;
}

function platformBars(platform: readonly number[]): string {
  return AXES.map((axis, a) => {
    const v = platform[a];
    const left = v < 0 ? 50 + v / 20 : 50;
    const width = Math.abs(v) / 20;
    return `<div class="axis" title="${axis.name}: ${axis.low} to ${axis.high}"><span class="axis-name">${axis.name}</span><span class="axis-track"><span style="left:${left}%;width:${width}%"></span></span></div>`;
  }).join('');
}

function partyTable(world: World): string {
  const pol = world.politics;
  const rows = PARTIES.map((p, i) => {
    const gov = pol.government.includes(i) ? ' class="in-gov"' : '';
    return `<tr${gov} title="${escapeHtml(p.blurb)}"><td>${chip(i)}${escapeHtml(p.name)}</td><td>${fmtPct(pol.poll[i])}</td><td>${pol.seats[i]}</td></tr>`;
  }).join('');
  return `<table class="sectors" data-testid="party-table"><thead><tr><th>Party</th><th>Poll</th><th>Seats</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function governmentLine(world: World): string {
  const pol = world.politics;
  const seats = pol.government.reduce((a, p) => a + pol.seats[p], 0);
  const names = pol.government.map((p) => PARTIES[p].name).join(' + ');
  const lead = pol.government.reduce((best, p) => (pol.seats[p] > pol.seats[best] ? p : best), pol.government[0]);
  const head = pol.politicians.find((x) => x.party === lead && x.leader);
  return `${escapeHtml(names)} (${seats} seats)${head ? `, led by ${escapeHtml(head.name)}` : ''}`;
}

export function weeksToElection(world: World): string {
  const weeks = world.politics.nextElection - world.tick;
  const years = Math.floor(weeks / WEEKS_PER_YEAR);
  return years > 0 ? `${years}y ${weeks % WEEKS_PER_YEAR}w` : `${weeks}w`;
}

function rosterTable(world: World): string {
  const pol = world.politics;
  const rows = pol.politicians
    .filter((p) => p.party === PLAYER)
    .sort((a, b) => Number(b.leader) - Number(a.leader) || b.profile - a.profile)
    .map((p) => {
      const conviction = `${p.lean > 0 ? AXES[p.axis].high : AXES[p.axis].low}`;
      return `<tr title="Charisma ${Math.round(p.charisma / 10)}, integrity ${Math.round(p.integrity / 10)}; cares most about ${AXES[p.axis].name.toLowerCase()}"><td>${p.leader ? '<b>' : ''}${escapeHtml(p.name)}${p.leader ? '</b> (leader)' : ''}</td><td>${p.age}</td><td>${escapeHtml(conviction)}</td><td>${Math.round(p.profile / 10)}</td><td><button class="mini" data-action="groom" data-id="${p.id}" data-testid="groom-${p.id}">+</button></td></tr>`;
    })
    .join('');
  return `<table class="sectors roster" data-testid="roster"><thead><tr><th>Name</th><th>Age</th><th>Cares about</th><th title="How well known">Profile</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function relations(world: World): string {
  const pol = world.politics;
  return PARTIES.map((p, i) => {
    if (i === PLAYER) return '';
    const r = pol.parties[i].relation;
    return `<div class="row"><span>${chip(i)}${escapeHtml(p.name)}</span><b>${Math.round(r / 10)} <button class="mini" data-action="sway" data-party="${i}" data-testid="sway-${p.id}" title="${escapeHtml(ACTIONS.sway.blurb)}">+</button></b></div>`;
  }).join('');
}

function costButton(action: keyof typeof ACTIONS, extra: string, label: string, world: World, enabled = true): string {
  const def = ACTIONS[action];
  const off = !enabled || world.politics.influence < def.cost ? ' disabled' : '';
  return `<button class="act" data-action="${action}" ${extra} data-testid="act-${action}" title="${escapeHtml(def.blurb)}"${off}>${label} <small>${def.cost}</small></button>`;
}

export function politicsTab(world: World, region: number): string {
  const pol = world.politics;
  const me = pol.parties[PLAYER];
  const status = pol.government.includes(PLAYER) ? 'In government' : 'In opposition';
  const governed = pol.regionGov.map((p, r) => (p === PLAYER ? REGIONS[r].name : '')).filter(Boolean);
  const where = region >= 0 ? REGIONS[region].name : 'a region';
  return `<section data-testid="politics-panel">
    <h2>The chamber</h2>
    ${chamber(pol.seats)}
    ${partyTable(world)}
    <div class="row"><span>Government</span></div><p class="gov" data-testid="government">${governmentLine(world)}</p>
    <div class="row"><span>Next election</span><b data-testid="next-election">${weeksToElection(world)}</b></div>
  </section>
  <section data-testid="party-panel">
    <h2>${chip(PLAYER)}New Dawn</h2>
    <div class="row"><span>Standing</span><b data-testid="party-standing">${status}</b></div>
    <div class="row"><span>Influence</span><b data-testid="influence">${pol.influence} <small>+${influenceIncome(pol)}/wk</small></b></div>
    <div class="row"><span>Name recognition</span><b>${fmtPct(me.recognition)}</b></div>
    <div class="row"><span>Regions governed</span><b data-testid="regions-governed">${governed.length ? governed.map(escapeHtml).join(', ') : 'None'}</b></div>
    <h3>Platform</h3>${platformBars(me.platform)}
    <h3>Act</h3>
    <div class="acts">
      ${costButton('campaign', `data-region="${region}"`, `Campaign in ${escapeHtml(where)}`, world, region >= 0)}
      ${costButton('media', '', 'Media push', world)}
    </div>
    <h3>Your people</h3>${rosterTable(world)}
    <h3>Goodwill</h3>${relations(world)}
  </section>`;
}

// Every crisis so far, with the answer given the last time it came up.
function crisesAnswered(world: World): string {
  const rows = EVENTS.map((e, i) => ({ e, i, when: world.events.last[i], choice: world.events.chosen[i] }))
    .filter((x) => x.choice >= 0)
    .sort((a, b) => b.when - a.when)
    .map((x) => `<li><span>Y${Math.floor(x.when / WEEKS_PER_YEAR) + 1}</span><b>${escapeHtml(x.e.title)}</b>: ${escapeHtml(x.e.options[x.choice].label)}</li>`)
    .join('');
  return rows ? `<h3>Crises and the answers given</h3><ul class="news" data-testid="crises-answered">${rows}</ul>` : '';
}

export function newsTab(world: World): string {
  const items = world.news
    .slice(-60)
    .reverse()
    .map((n) => {
      const year = Math.floor(n.tick / WEEKS_PER_YEAR) + 1;
      const week = (n.tick % WEEKS_PER_YEAR) + 1;
      return `<li class="${n.tone}"><span>Y${year} W${week}</span>${escapeHtml(n.text)}</li>`;
    })
    .join('');
  return `<section data-testid="news-panel"><h2>News</h2><ul class="news">${items || '<li>Nothing yet.</li>'}</ul>${crisesAnswered(world)}</section>`;
}
