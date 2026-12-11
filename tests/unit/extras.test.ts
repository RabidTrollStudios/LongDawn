import { describe, expect, it } from 'vitest';
import { respond } from '../../src/sim/actions';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { ownerShare } from '../../src/sim/economy';
import { chronicle, fortune, movementRecord, regionFates } from '../../src/sim/epilogue';
import { answered, EVENTS } from '../../src/sim/events';
import { lawById, LAWS } from '../../src/sim/laws';
import { derivePolicy, enact, regionPolicy, startLegislation } from '../../src/sim/legislation';
import { HOUSING } from '../../src/sim/needs';
import { PLAYER } from '../../src/sim/parties';
import { startingPolicy } from '../../src/sim/policy';
import { regionIndex } from '../../src/sim/regions';
import { nationTotals, regionTotals } from '../../src/sim/stats';
import { advance, createWorld, type World } from '../../src/sim/world';
import { lawEffects } from '../../src/ui/levers';

const YEAR = WEEKS_PER_YEAR;
const quiet = (policy = {}) => createWorld(1, policy, { agenda: false, events: false });
const yearsOf = (w: World, n: number) => {
  advance(w, n * YEAR);
  return w;
};

describe('new levers', () => {
  it('a wealth tax raises money and thins the largest fortunes', () => {
    const plain = yearsOf(quiet(), 10);
    const taxed = yearsOf(quiet({ wealthTax: 20 }), 10);
    expect(ownerShare(taxed.economy)).toBeLessThan(ownerShare(plain.economy));
  });

  it('a land tax cools rents where demand runs hot', () => {
    const plain = yearsOf(quiet(), 15);
    const taxed = yearsOf(quiet({ landTax: 400 }), 15);
    const r = regionIndex('silverbay');
    expect(taxed.regions[r].needs.price[HOUSING]).toBeLessThan(plain.regions[r].needs.price[HOUSING]);
  });

  it('a job guarantee lifts the jobless and costs the budget', () => {
    const plain = yearsOf(quiet(), 20);
    const guaranteed = yearsOf(quiet({ jobGuarantee: 1000 }), 20);
    expect(nationTotals(guaranteed).mood).toBeGreaterThan(nationTotals(plain).mood);
    expect(guaranteed.economy.spending).toBeGreaterThan(plain.economy.spending);
  });

  it('being heard holds trust up', () => {
    const plain = yearsOf(quiet(), 10);
    const heard = yearsOf(quiet({ voice: 400 }), 10);
    expect(nationTotals(heard).trust).toBeGreaterThan(nationTotals(plain).trust);
  });

  it('workers on boards win wages even in slack years', () => {
    const plain = yearsOf(quiet(), 20);
    const boards = yearsOf(quiet({ codetermination: 600 }), 20);
    expect(nationTotals(boards).wage).toBeGreaterThan(nationTotals(plain).wage);
  });

  it('rural aid reaches only the farm belt and the mining country', () => {
    const w = yearsOf(quiet({ ruralAid: 100 }), 5);
    const p = yearsOf(quiet(), 5);
    expect(regionTotals(w.regions[regionIndex('slate')]).mood).toBeGreaterThan(regionTotals(p.regions[regionIndex('slate')]).mood);
    expect(regionTotals(w.regions[regionIndex('corvel')]).mood).toBe(regionTotals(p.regions[regionIndex('corvel')]).mood);
  });
});

describe('laws that build on each other', () => {
  it('adds levers instead of setting them', () => {
    const leg = startLegislation();
    enact(leg, lawById('wealth_tax')!, 0, 500);
    enact(leg, lawById('inheritance_tax')!, 0, 500);
    expect(derivePolicy(startingPolicy(), leg, 100).wealthTax).toBe(30);
  });

  it('puts regional laws in force in their own region only', () => {
    const leg = startLegislation();
    enact(leg, lawById('calloway_freight')!, 0, 500);
    const national = derivePolicy(startingPolicy(), leg, 100);
    expect(national.ubi).toBe(0);
    expect(regionPolicy(national, leg, regionIndex('calloway'), 100).ubi).toBe(60);
    expect(regionPolicy(national, leg, regionIndex('corvel'), 100).ubi).toBe(0);
  });

  it('says in plain words what each law changes', () => {
    for (const l of LAWS) expect(lawEffects(l).length).toBeGreaterThan(0);
    expect(lawEffects(lawById('automation_levy')!)).toBe('tax on profits 32.0%');
    expect(lawEffects(lawById('calloway_freight')!)).toContain('Port Calloway only');
  });
});

describe('crises that remember', () => {
  it('records the answer given', () => {
    const w = quiet();
    w.politics.government = [PLAYER];
    const i = EVENTS.findIndex((e) => e.id === 'dock_strike');
    w.events.pending = { event: i, tick: w.tick };
    respond(w, 2);
    expect(answered(w, 'dock_strike')).toBe(2);
  });

  it('can follow from an earlier answer', () => {
    const w = quiet();
    const riots = EVENTS.find((e) => e.id === 'calloway_riots')!;
    expect(riots.when(w)).toBe(false);
    w.events.chosen[EVENTS.findIndex((e) => e.id === 'dock_strike')] = 2;
    for (const c of w.regions[regionIndex('calloway')].cohorts) c.trust = 100;
    w.regions[regionIndex('calloway')].retiredTrust = 100;
    expect(riots.when(w)).toBe(true);
  });

  it('gives every crisis two or three answers, each with something to say', () => {
    for (const e of EVENTS) {
      expect(e.options.length).toBeGreaterThanOrEqual(2);
      expect(e.options.length).toBeLessThanOrEqual(3);
      for (const o of e.options) expect(o.result.length).toBeGreaterThan(5);
    }
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
  });
});

describe('the end report', () => {
  it('tells what became of every region', () => {
    const w = yearsOf(createWorld(1), 41);
    const fates = regionFates(w);
    expect(fates.length).toBe(7);
    for (const f of fates) expect(f.text.length).toBeGreaterThan(20);
    expect(fortune({ ...regionTotals(w.regions[0]), mood: 700, trust: 600 })).toBe('thriving');
    expect(fortune({ ...regionTotals(w.regions[0]), mood: 300, trust: 600 })).toBe('broken');
  });

  it('keeps New Dawn\'s record: leaders, years in power, laws', () => {
    const w = createWorld(1);
    w.politics.government = [PLAYER];
    w.politics.seats = [120, 20, 20, 20, 20];
    w.politics.influence = 999;
    advance(w, 30 * YEAR);
    const m = movementRecord(w);
    expect(m.leaders.length).toBeGreaterThanOrEqual(1);
    expect(m.leaders[0].from).toBe(1);
  });

  it('builds a year-by-year chronicle of turning points', () => {
    const w = yearsOf(createWorld(2), 20);
    const years = chronicle(w);
    expect(years.length).toBeGreaterThan(3);
    for (let i = 1; i < years.length; i++) expect(years[i].year).toBeGreaterThan(years[i - 1].year);
    expect(years.some((y) => y.items.some((n) => n.kind === 'election'))).toBe(true);
  });

  it('records each region\'s mood over the generation', () => {
    const w = yearsOf(createWorld(1), 2);
    expect(w.history[w.history.length - 1].regionMood.length).toBe(7);
  });
});
