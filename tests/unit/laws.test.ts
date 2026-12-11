import { describe, expect, it } from 'vitest';
import { pilotLaw, proposeLaw, repealByPlayer, respond } from '../../src/sim/actions';
import { forecast } from '../../src/sim/advisor';
import { autopilot } from '../../src/sim/autopilot';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { judge, scoreEndings } from '../../src/sim/endings';
import { applyEffect, DECISION_WEEKS, EVENTS } from '../../src/sim/events';
import { jobsOnOffer } from '../../src/sim/labour';
import { lawById, LAWS } from '../../src/sim/laws';
import {
  derivePolicy,
  enact,
  entrench,
  holdVote,
  lawState,
  PILOT_WEEKS,
  repealLaw,
  repealVote,
  startLegislation,
} from '../../src/sim/legislation';
import { AXIS_COUNT, PLAYER } from '../../src/sim/parties';
import { POLICY_KEYS, startingPolicy } from '../../src/sim/policy';
import { regionIndex } from '../../src/sim/regions';
import { nationTotals } from '../../src/sim/stats';
import { advance, createWorld, hashWorld, policyIn, type World } from '../../src/sim/world';

const YEAR = WEEKS_PER_YEAR;
const law = (id: string) => lawById(id)!;

// A world where New Dawn leads a majority government and has influence to spend.
function inPower(seed = 1, rules = { agenda: false, events: false }): World {
  const w = createWorld(seed, {}, rules);
  w.politics.seats = [120, 20, 20, 20, 20];
  w.politics.government = [PLAYER];
  w.politics.regionGov = w.politics.regionGov.map(() => PLAYER);
  w.politics.influence = 999;
  return w;
}

describe('the catalog', () => {
  it('is plain, consistent data', () => {
    const ids = new Set(LAWS.map((l) => l.id));
    expect(ids.size).toBe(LAWS.length);
    for (const l of LAWS) {
      expect(l.position.length).toBe(AXIS_COUNT);
      for (const v of l.position) expect(Math.abs(v)).toBeLessThanOrEqual(1000);
      for (const k of Object.keys(l.set)) expect(POLICY_KEYS).toContain(k);
      for (const r of [...(l.requires ?? []), ...(l.replaces ?? [])]) expect(ids.has(r)).toBe(true);
      expect(JSON.parse(JSON.stringify(l))).toEqual(l);
    }
  });
});

describe('laws in force', () => {
  it('take effect only after their delay, later laws winning', () => {
    const leg = startLegislation();
    enact(leg, law('benefit_rise'), 0, 500);
    expect(derivePolicy(startingPolicy(), leg, 5).benefit).toBe(startingPolicy().benefit);
    expect(derivePolicy(startingPolicy(), leg, 13).benefit).toBe(550);
    enact(leg, law('benefit_cut'), 20, 500);
    expect(lawState(leg, 'benefit_rise')).toBeUndefined();
    expect(derivePolicy(startingPolicy(), leg, 40).benefit).toBe(260);
  });

  it('take down the laws that depended on a repealed one', () => {
    const leg = startLegislation();
    enact(leg, law('dividend_fund'), 0, 500);
    enact(leg, law('citizens_dividend'), 0, 500);
    repealLaw(leg, 'dividend_fund');
    expect(leg.laws).toEqual([]);
  });

  it('dig in over the years, more when mood rises', () => {
    const leg = startLegislation();
    enact(leg, law('free_transit'), 0, 500);
    entrench(leg, 400, 100);
    const flat = leg.laws[0].entrenchment;
    entrench(leg, 600, 200);
    expect(leg.laws[0].entrenchment - flat).toBeGreaterThan(flat);
  });
});

describe('votes', () => {
  it('passes a government bill the coalition can live with', () => {
    const w = inPower();
    const v = holdVote(w.politics, w.legislation, law('dividend_fund'), 'player', 0);
    expect(v.passed).toBe(true);
  });

  it('defeats a fringe party\'s private bill', () => {
    const w = createWorld(1);
    w.politics.influence = 999;
    const out = proposeLaw(w, 'full_dividend');
    expect(out.ok).toBe(false);
    const fund = proposeLaw(w, 'dividend_fund');
    expect(fund.message).toMatch(/passes|defeated/);
    expect(w.legislation.votes.length).toBe(1);
  });

  it('spends influence on a bill, and refuses one that needs other laws first', () => {
    const w = inPower();
    expect(proposeLaw(w, 'citizens_dividend').ok).toBe(false);
    expect(w.politics.influence).toBe(999);
    proposeLaw(w, 'dividend_fund');
    expect(w.politics.influence).toBeLessThan(999);
    expect(lawState(w.legislation, 'dividend_fund')).toBeDefined();
  });

  it('makes dug-in laws hard to repeal', () => {
    const w = inPower();
    enact(w.legislation, law('universal_health'), 0, 500);
    w.politics.seats = [20, 120, 20, 20, 20];
    expect(repealVote(w.politics, w.legislation, law('universal_health'), 0).passed).toBe(true);
    w.legislation.laws[0].entrenchment = 1000;
    expect(repealVote(w.politics, w.legislation, law('universal_health'), 0).passed).toBe(false);
  });

  it('lets only a government repeal', () => {
    const w = createWorld(1);
    enact(w.legislation, law('free_transit'), 0, 500);
    w.politics.influence = 999;
    expect(repealByPlayer(w, 'free_transit').ok).toBe(false);
  });
});

describe('pilots', () => {
  it('needs a region New Dawn governs', () => {
    const w = createWorld(1);
    w.politics.influence = 999;
    w.politics.regionGov = w.politics.regionGov.map(() => 1);
    expect(pilotLaw(w, 'free_transit', 0).ok).toBe(false);
  });

  it('applies the law in that region only, at the nation\'s expense, and is judged after two years', () => {
    const w = inPower();
    const r = regionIndex('slate');
    expect(pilotLaw(w, 'food_guarantee', r).ok).toBe(true);
    advance(w, 20);
    expect(policyIn(w, r).freeFood).toBe(1000);
    expect(policyIn(w, 0).freeFood).toBe(0);
    expect(w.regions[r].needs.publicCost).toBeGreaterThan(0);
    advance(w, PILOT_WEEKS);
    expect(w.legislation.pilots[0].judged).toBe(true);
    expect(w.news.some((n) => n.text.includes('pilot in Slate Hollow'))).toBe(true);
  });
});

describe('new levers', () => {
  it('shares work out with a shorter week', () => {
    const w = createWorld(1);
    expect(jobsOnOffer(w.regions[0], 1, 1000, 800)).toBeGreaterThan(jobsOnOffer(w.regions[0], 1, 1000, 1000));
  });

  it('sends part of the fund\'s income to the budget under the commons budget', () => {
    const plain = createWorld(1, { fundShare: 300 }, { agenda: false, events: false });
    const commons = createWorld(1, { fundShare: 300, fundToBudget: 500 }, { agenda: false, events: false });
    advance(plain, 10);
    advance(commons, 10);
    expect(commons.economy.revenue).toBeGreaterThan(plain.economy.revenue);
    expect(commons.economy.fund).toBeLessThan(plain.economy.fund);
  });
});

describe('events', () => {
  it('waits on the cabinet when New Dawn governs, and decides without it after a while', () => {
    const w = inPower(1, { agenda: false, events: true });
    w.events.pending = { event: 0, tick: w.tick };
    advance(w, 4);
    expect(w.events.pending).not.toBeNull();
    advance(w, DECISION_WEEKS);
    expect(w.events.pending).toBeNull();
  });

  it('applies the chosen response', () => {
    const w = inPower();
    const i = EVENTS.findIndex((e) => e.id === 'tax_scandal');
    w.events.pending = { event: i, tick: w.tick };
    const before = nationTotals(w).trust;
    expect(respond(w, 0).ok).toBe(true);
    expect(nationTotals(w).trust).toBeGreaterThan(before);
    expect(respond(w, 0).ok).toBe(false);
  });

  it('moves prices, homes and debt as described', () => {
    const w = createWorld(1);
    const debt = w.economy.debt;
    applyEffect(w, { debtWeeks: 2, price: { need: 3, by: 100, regions: ['slate'] }, homes: { region: 'calloway', by: -50 } });
    expect(w.economy.debt).toBe(debt + w.economy.output * 2);
    expect(w.regions[regionIndex('slate')].needs.price[3]).toBe(1100);
    expect(w.regions[0].needs.price[3]).toBe(1000);
    expect(w.regions[regionIndex('calloway')].needs.housingStock).toBe(950_000);
  });

  it('happen over a generation, and every one has a response', () => {
    const w = createWorld(2);
    advance(w, 20 * YEAR);
    expect(w.news.some((n) => EVENTS.some((e) => n.text.startsWith(e.title)))).toBe(true);
    for (const e of EVENTS) expect(e.options.length).toBeGreaterThanOrEqual(2);
  });
});

describe('the advisor', () => {
  it('forecasts without touching the nation', () => {
    const w = inPower();
    advance(w, YEAR);
    const before = hashWorld(w);
    const f = forecast(w, 'food_guarantee')!;
    expect(hashWorld(w)).toBe(before);
    expect(f.mood).toBeGreaterThan(0);
    expect(f.debt).toBeGreaterThan(0);
    expect(forecast(w, 'food_guarantee')).toEqual(f);
  });

  it('stakes its record on laws that pass, and is judged four years on', () => {
    const w = inPower();
    forecast(w, 'dividend_fund');
    proposeLaw(w, 'dividend_fund');
    expect(w.advisor.predictions.length).toBe(1);
    advance(w, 4 * YEAR + 4);
    expect(w.advisor.hits + w.advisor.misses).toBe(1);
    expect(w.advisor.reliability).not.toBe(550);
  });
});

describe('endings', () => {
  it('ends every generation with a verdict', () => {
    const w = createWorld(1);
    advance(w, 41 * YEAR);
    expect(w.verdict).not.toBeNull();
  });

  it('ends darkly when New Dawn does nothing', () => {
    const w = createWorld(1);
    advance(w, 41 * YEAR);
    expect(['comfortable', 'lords', 'breaking']).toContain(w.verdict!.ending);
  });

  it('reaches the second renaissance on a steady plan', () => {
    const w = createWorld(3);
    while (!w.verdict) {
      advance(w, 4);
      autopilot(w);
    }
    expect(w.verdict.ending).toBe('renaissance');
  });

  it('bankrupts a state that spends without paying', () => {
    const w = createWorld(1, { ubi: 600 }, { agenda: false, events: false });
    advance(w, 41 * YEAR);
    expect(w.verdict!.early).toBe('bankrupt');
    expect(w.verdict!.ending).toBe('lords');
  });

  it('breaks after a year of deep crisis', () => {
    const w = createWorld(1);
    w.strain = 48;
    for (const r of w.regions) {
      for (const c of r.cohorts) {
        c.mood = 0;
        c.trust = 0;
      }
      r.retiredMood = 0;
      r.retiredTrust = 0;
    }
    advance(w, 4);
    expect(w.verdict?.early).toBe('revolt');
    expect(judge(w, 'revolt').ending).toBe('breaking');
  });

  it('scores every ending', () => {
    const scores = scoreEndings(createWorld(1));
    expect(Object.keys(scores).sort()).toEqual(['breaking', 'comfortable', 'lords', 'renaissance', 'wait']);
  });
});
