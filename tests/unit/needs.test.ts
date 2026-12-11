import { describe, expect, it } from 'vitest';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { crime, ENERGY, FOOD, HEALTH, HOUSING, NEED_COUNT, NEEDS, OTHER_SHARE, SAFETY, security, shortage } from '../../src/sim/needs';
import { regionIndex } from '../../src/sim/regions';
import { nationTotals, regionTotals } from '../../src/sim/stats';
import { advance, createWorld, type World } from '../../src/sim/world';

const YEAR = WEEKS_PER_YEAR;

// The nation with no other party's agenda and no events, to watch the economy alone.
const quietWorld = (seed: number, policy = {}) => createWorld(seed, policy, { agenda: false, events: false });

function yearsOf(world: World, years: number): World {
  advance(world, years * YEAR);
  return world;
}

describe('need data', () => {
  it('splits a decent week of life into shares that sum to 1000', () => {
    expect(NEEDS.reduce((a, n) => a + n.share, 0) + OTHER_SHARE).toBe(1000);
    expect(NEEDS[SAFETY].share).toBe(0);
  });
});

describe('needs at the start', () => {
  it('opens with every need in supply and at its starting price', () => {
    const world = quietWorld(1);
    for (const r of world.regions) {
      for (let n = 0; n < NEED_COUNT; n++) {
        expect(r.needs.price[n]).toBe(1000);
        if (n !== SAFETY) expect(r.needs.capacity[n]).toBe(1000);
      }
      expect(shortage(r.needs)).toBe(Math.floor((NEEDS[SAFETY].weight * (1000 - r.needs.safety)) / 1000));
    }
  });

  it('costs most to live in the tech coast', () => {
    const world = quietWorld(1);
    const costs = world.regions.map((r) => r.needs.cost);
    expect(Math.max(...costs)).toBe(world.regions[regionIndex('silverbay')].needs.cost);
  });

  it('takes free provision off what households pay, and puts it on the state', () => {
    const paying = quietWorld(1, { freeHealth: 0, freeTransit: 0 });
    const free = quietWorld(1, { freeHealth: 1000, freeTransit: 1000 });
    const r = regionIndex('ironvale');
    expect(free.regions[r].needs.cost).toBeLessThan(paying.regions[r].needs.cost);
    expect(paying.regions[r].needs.publicCost).toBe(0);
    expect(free.regions[r].needs.publicCost).toBeGreaterThan(0);
    expect(free.economy.spending).toBeGreaterThan(paying.economy.spending);
  });
});

describe('needs over time', () => {
  it('runs short of homes where demand outpaces building, and prices follow', () => {
    const world = yearsOf(quietWorld(1), 15);
    const silver = world.regions[regionIndex('silverbay')].needs;
    const slate = world.regions[regionIndex('slate')].needs;
    expect(silver.capacity[HOUSING]).toBeLessThan(900);
    expect(silver.price[HOUSING]).toBeGreaterThan(1100);
    expect(slate.price[HOUSING]).toBeLessThanOrEqual(1000);
  });

  it('eases the housing shortage when the state builds', () => {
    const plain = yearsOf(quietWorld(1), 15);
    const built = yearsOf(quietWorld(1, { housingBuild: 30 }), 15);
    const r = regionIndex('silverbay');
    expect(built.regions[r].needs.price[HOUSING]).toBeLessThan(plain.regions[r].needs.price[HOUSING]);
  });

  it('makes energy cheaper as clean power spreads, to a floor', () => {
    const world = yearsOf(quietWorld(1), 40);
    for (const r of world.regions) {
      expect(r.needs.price[ENERGY]).toBeLessThan(700);
      expect(r.needs.price[ENERGY]).toBeGreaterThanOrEqual(450);
    }
  });

  it('makes food cheaper once farming, freight and shops are automated', () => {
    const world = yearsOf(quietWorld(1), 30);
    expect(world.regions[regionIndex('harrow')].needs.price[FOOD]).toBeLessThan(900);
  });

  it('strains health care as the nation ages', () => {
    const world = yearsOf(quietWorld(1), 12);
    const slate = world.regions[regionIndex('slate')].needs;
    expect(slate.price[HEALTH]).toBeGreaterThan(1000);
  });

  it('grows less safe as joblessness rises and trust falls; policing helps', () => {
    expect(crime(400, 200, 20)).toBeGreaterThan(crime(50, 450, 20));
    expect(crime(400, 200, 40)).toBeLessThan(crime(400, 200, 20));
    const world = yearsOf(quietWorld(1), 22);
    expect(nationTotals(world).safety).toBeLessThan(700);
  });

  it('counts free provision as secure even for those who cannot pay', () => {
    const world = yearsOf(quietWorld(1, { freeFood: 1000 }), 20);
    const r = world.regions[regionIndex('slate')];
    expect(security(r.needs, world.policy, FOOD)).toBe(Math.min(1000, r.needs.capacity[FOOD]));
  });

  it('lifts mood when the basics are free', () => {
    const plain = yearsOf(quietWorld(1), 20);
    const free = yearsOf(quietWorld(1, { freeFood: 1000, freeHousing: 500, freeHealth: 1000, freeTransit: 1000 }), 20);
    expect(nationTotals(free).mood).toBeGreaterThan(nationTotals(plain).mood + 100);
    expect(regionTotals(free.regions[0]).afford).toBeGreaterThan(regionTotals(plain.regions[0]).afford);
  });
});
