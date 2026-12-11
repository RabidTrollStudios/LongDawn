import { describe, expect, it } from 'vitest';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { adoptionTarget, CAP_MAX, CAP_START, ceiling, growCapability, threshold } from '../../src/sim/automation';
import { labourShare, ownerShare } from '../../src/sim/economy';
import { demandIndex, retrain } from '../../src/sim/labour';
import { populationOf } from '../../src/sim/people';
import { startingPolicy } from '../../src/sim/policy';
import { regionIndex } from '../../src/sim/regions';
import { SECTORS } from '../../src/sim/sectors';
import { nationTotals, regionTotals, sectorTotals } from '../../src/sim/stats';
import { advance, createWorld, hashWorld, type World } from '../../src/sim/world';

const YEAR = WEEKS_PER_YEAR;

// The nation with no other party's agenda and no events, to watch the economy alone.
const quietWorld = (seed: number, policy = {}) => createWorld(seed, policy, { agenda: false, events: false });
const sector = (id: string) => SECTORS.findIndex((s) => s.id === id);

function yearsOf(world: World, years: number): World {
  advance(world, years * YEAR);
  return world;
}

function weeksToReach(cap: number, pace: number): number {
  const policy = { ...startingPolicy(), pace };
  let c = CAP_START;
  let weeks = 0;
  while (c < cap) {
    c = growCapability(c, policy);
    weeks++;
  }
  return weeks;
}

describe('machine capability', () => {
  it('grows on an S-curve: slow, then fast, then levelling off', () => {
    let c = CAP_START;
    const policy = startingPolicy();
    const byYear: number[] = [c];
    for (let w = 1; w <= 40 * YEAR; w++) {
      const next = growCapability(c, policy);
      expect(next).toBeGreaterThanOrEqual(c);
      c = next;
      if (w % YEAR === 0) byYear.push(c);
    }
    expect(byYear[10]).toBeGreaterThan(150_000);
    expect(byYear[10]).toBeLessThan(400_000);
    expect(byYear[30]).toBeGreaterThan(900_000);
    expect(byYear[40]).toBeLessThanOrEqual(CAP_MAX);
    const early = byYear[5] - byYear[0];
    const middle = byYear[17] - byYear[12];
    const late = byYear[40] - byYear[35];
    expect(middle).toBeGreaterThan(early);
    expect(middle).toBeGreaterThan(late);
  });

  it('runs faster or slower with the pace lever', () => {
    const natural = weeksToReach(500_000, 1000);
    expect(weeksToReach(500_000, 2000)).toBeLessThan(natural);
    expect(weeksToReach(500_000, 500)).toBeGreaterThan(natural);
  });
});

describe('automating sectors', () => {
  it('reaches office work first and care last', () => {
    const order = SECTORS.map((_, s) => threshold(s));
    expect(Math.min(...order)).toBe(threshold(sector('admin')));
    expect(Math.max(...order)).toBe(threshold(sector('care')));
  });

  it('touches nothing below its threshold and never passes its ceiling', () => {
    for (let s = 0; s < SECTORS.length; s++) {
      expect(adoptionTarget(s, threshold(s))).toBe(0);
      expect(adoptionTarget(s, CAP_MAX)).toBeLessThanOrEqual(ceiling(s));
    }
  });

  it('spreads faster in the tech coast than in the old mining country', () => {
    const world = yearsOf(quietWorld(1), 15);
    const silver = regionTotals(world.regions[regionIndex('silverbay')]).automation;
    const slate = regionTotals(world.regions[regionIndex('slate')]).automation;
    expect(silver).toBeGreaterThan(slate);
  });

  it('cuts office jobs as it spreads', () => {
    const world = quietWorld(1);
    const before = sectorTotals(world, sector('admin')).employed;
    yearsOf(world, 20);
    expect(sectorTotals(world, sector('admin')).employed).toBeLessThan(before / 2);
  });
});

describe('the labour market', () => {
  it('grows demand for care faster than for retail as the nation gets richer, but not forever', () => {
    expect(demandIndex(sector('care'), 2000)).toBeGreaterThan(demandIndex(sector('retail'), 2000));
    expect(demandIndex(sector('care'), 100_000)).toBeLessThan(2000);
    expect(demandIndex(sector('retail'), 1000)).toBe(1000);
  });

  it('retrains people without losing anyone', () => {
    const world = yearsOf(quietWorld(2), 18);
    const policy = { ...world.policy, retraining: 3000 };
    for (const r of world.regions) {
      const before = populationOf(r);
      retrain(r, 1500, policy);
      expect(populationOf(r)).toBe(before);
    }
  });

  it('never pays below the minimum wage', () => {
    const world = yearsOf(quietWorld(3, { minWage: 700 }), 30);
    for (const r of world.regions) for (const c of r.cohorts) expect(c.wage).toBeGreaterThanOrEqual(700);
  });

  it('opens a valley: joblessness climbs as machines spread, if nobody acts', () => {
    const world = quietWorld(1);
    const start = nationTotals(world).unemployment;
    yearsOf(world, 20);
    expect(nationTotals(world).unemployment).toBeGreaterThan(start * 4);
  });
});

describe('the economy', () => {
  it('moves income from workers to owners, if nobody acts', () => {
    const world = quietWorld(1);
    const labour = labourShare(world.economy);
    const owners = ownerShare(world.economy);
    yearsOf(world, 30);
    expect(labourShare(world.economy)).toBeLessThan(labour / 2);
    expect(ownerShare(world.economy)).toBeGreaterThan(owners + 300);
  });

  it('makes everyday goods cheaper once they are automated', () => {
    const world = quietWorld(1);
    expect(world.economy.priceLevel).toBe(1000);
    yearsOf(world, 25);
    expect(world.economy.priceLevel).toBeLessThan(800);
  });

  it('adds each deficit to the debt', () => {
    const world = yearsOf(quietWorld(1), 3);
    const debt = world.economy.debt;
    advance(world, 1);
    const e = world.economy;
    expect(e.debt).toBe(Math.max(0, debt + e.spending - e.revenue));
  });

  it('pays a dividend from a national fund once it can afford one, and it lifts trust', () => {
    const plain = yearsOf(quietWorld(1), 30);
    const funded = yearsOf(quietWorld(1, { fundShare: 300, dividend: 120 }), 30);
    expect(funded.economy.fund).toBeGreaterThan(0);
    expect(funded.economy.paid).toBe(120);
    expect(nationTotals(funded).mood).toBeGreaterThan(nationTotals(plain).mood);
  });

  it('pays no dividend while the fund is empty', () => {
    const world = quietWorld(1, { dividend: 100 });
    advance(world, 1);
    expect(world.economy.paid).toBe(0);
  });

  it('records a sample every four weeks', () => {
    const world = yearsOf(quietWorld(1), 1);
    expect(world.history.length).toBe(1 + YEAR / 4);
    expect(world.history[world.history.length - 1].tick).toBe(YEAR);
  });

  it('repeats exactly, and policy changes the outcome', () => {
    const a = yearsOf(quietWorld(4), 12);
    const b = yearsOf(quietWorld(4), 12);
    const c = yearsOf(quietWorld(4, { pace: 1300 }), 12);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(hashWorld(c)).not.toBe(hashWorld(a));
  });
});
