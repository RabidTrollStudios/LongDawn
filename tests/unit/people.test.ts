import { describe, expect, it } from 'vitest';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { approach, cohortTarget, FAIR_SHARE, incomeMood, INSECURITY, JOBLESS_PENALTY, joblessMood, trustTarget, type Living } from '../../src/sim/mood';
import { ageOneYear, BAND_COUNT, cohortIndex, createRegion, populationOf, split } from '../../src/sim/people';
import { REGIONS } from '../../src/sim/regions';
import { makeRng } from '../../src/sim/rng';
import { nationPopulation, nationTotals, regionTotals } from '../../src/sim/stats';
import { advance, createWorld, hashWorld } from '../../src/sim/world';

describe('split', () => {
  it('always adds up to the total', () => {
    for (const total of [0, 1, 7, 999, 123_457]) {
      const parts = split(total, [300, 300, 400]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('gives the remainder to the largest weight, earliest first on a tie', () => {
    expect(split(2, [1, 1, 1])).toEqual([1, 1, 0]);
    expect(split(1, [1, 5, 1])).toEqual([0, 1, 0]);
  });
});

describe('creating the nation', () => {
  it('keeps each region within 4% of its designed population', () => {
    const world = createWorld(3);
    world.regions.forEach((r, i) => {
      const designed = REGIONS[i].population;
      expect(Math.abs(populationOf(r) - designed)).toBeLessThanOrEqual(Math.ceil(designed * 0.04) + 100);
    });
  });

  it('employs no more people than a cohort holds', () => {
    for (const r of createWorld(9).regions) {
      for (const c of r.cohorts) {
        expect(c.employed).toBeGreaterThanOrEqual(0);
        expect(c.employed).toBeLessThanOrEqual(c.people);
      }
    }
  });

  it('starts the old mining country with the most joblessness and the least trust', () => {
    const world = createWorld(1);
    const slate = REGIONS.findIndex((r) => r.id === 'slate');
    const totals = world.regions.map(regionTotals);
    const maxJobless = Math.max(...totals.map((t) => t.unemployment));
    const minTrust = Math.min(...totals.map((t) => t.trust));
    expect(totals[slate].unemployment).toBe(maxJobless);
    expect(totals[slate].trust).toBe(minTrust);
  });

  it('opens with every mood settled at its target', () => {
    const world = createWorld(5);
    const before = nationTotals(world).mood;
    advance(world, 4);
    expect(Math.abs(nationTotals(world).mood - before)).toBeLessThanOrEqual(2);
  });

  it('differs between seeds and repeats for the same seed', () => {
    expect(hashWorld(createWorld(1))).not.toBe(hashWorld(createWorld(2)));
    expect(hashWorld(createWorld(2))).toBe(hashWorld(createWorld(2)));
  });
});

describe('ageing', () => {
  it('changes the population by exactly births minus deaths', () => {
    const region = createRegion(REGIONS[0], makeRng(4));
    for (let year = 0; year < 10; year++) {
      const before = populationOf(region);
      const change = ageOneYear(region, REGIONS[0]);
      expect(populationOf(region)).toBe(before + change);
    }
  });

  it('moves people up the bands and into retirement', () => {
    const region = createRegion(REGIONS[5], makeRng(4));
    const retired = region.retired;
    const youngTech = region.cohorts[cohortIndex(9, 0)].people;
    region.children = 0;
    ageOneYear(region, REGIONS[5]);
    expect(region.retired).toBeGreaterThan(retired * 0.9);
    expect(region.cohorts[cohortIndex(9, 0)].people).toBeLessThan(youngTech);
  });

  it('keeps jobs within each cohort over a generation', () => {
    const world = createWorld(11);
    advance(world, WEEKS_PER_YEAR * 40);
    for (const r of world.regions) {
      expect(r.cohorts.length).toBe(BAND_COUNT * 10);
      for (const c of r.cohorts) expect(c.employed).toBeLessThanOrEqual(c.people);
    }
  });

  it('ages the nation when nothing else changes', () => {
    const world = createWorld(1);
    const before = nationTotals(world);
    advance(world, WEEKS_PER_YEAR * 20);
    const after = nationTotals(world);
    expect(after.retired * before.population).toBeGreaterThan(before.retired * after.population);
    expect(nationPopulation(world)).toBe(after.population);
  });
});

describe('mood', () => {
  it('scores income against the cost of living', () => {
    expect(incomeMood(900, 900)).toBe(500);
    expect(incomeMood(1800, 900)).toBe(800);
    expect(incomeMood(5000, 900)).toBe(800);
    expect(incomeMood(450, 900)).toBe(350);
    expect(incomeMood(0, 900)).toBe(200);
  });

  const bare: Living = { incomeTax: 0, benefit: 0, pension: 0, dividend: 0, ownerShare: FAIR_SHARE, workweek: 1000, purpose: 0, guarantee: 0, minWage: 0, voice: 0, aid: 0 };

  it('weighs the jobless into a cohort target', () => {
    const cost = 800;
    const full = cohortTarget({ people: 100, employed: 100, wage: cost, mood: 0, trust: 0 }, cost, bare);
    const half = cohortTarget({ people: 100, employed: 50, wage: cost, mood: 0, trust: 0 }, cost, bare);
    expect(full).toBe(500);
    expect(half).toBe(250);
  });

  it('counts tax, benefits and the dividend in what people take home', () => {
    const cost = 1000;
    const taxed = { ...bare, incomeTax: 200 };
    expect(cohortTarget({ people: 10, employed: 10, wage: 1000, mood: 0, trust: 0 }, cost, taxed)).toBe(440);
    expect(joblessMood(cost, { ...bare, benefit: 1000 })).toBe(500 - JOBLESS_PENALTY);
    expect(joblessMood(cost, { ...bare, benefit: 500, dividend: 500 })).toBe(500 - JOBLESS_PENALTY);
  });

  it('makes workers in automating sectors worry', () => {
    const c = { people: 10, employed: 10, wage: 1000, mood: 0, trust: 0 };
    expect(cohortTarget(c, 1000, bare, 500)).toBe(500 - INSECURITY / 2);
  });

  it('wears trust away as owners gather wealth', () => {
    expect(trustTarget(500, bare)).toBe(500);
    expect(trustTarget(500, { ...bare, ownerShare: FAIR_SHARE + 200 })).toBe(400);
  });

  it('takes shortages off the target', () => {
    const c = { people: 10, employed: 10, wage: 1000, mood: 0, trust: 0 };
    expect(cohortTarget(c, 1000, bare, 0, 120)).toBe(380);
  });

  it('approaches its target without overshooting', () => {
    let v = 0;
    for (let i = 0; i < 500; i++) {
      v = approach(v, 300, 26);
      expect(v).toBeLessThanOrEqual(300);
    }
    expect(v).toBe(300);
    expect(approach(10, 9, 26)).toBe(9);
  });
});
