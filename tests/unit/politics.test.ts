import { describe, expect, it } from 'vitest';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { ACTIONS, campaign, groom, mediaPush, sway } from '../../src/sim/actions';
import { distance, PARTIES, PARTY_COUNT, PLAYER } from '../../src/sim/parties';
import { rosterSize } from '../../src/sim/politicians';
import { apportion, dHondt, formGovernment, MAJORITY, SEATS, TERM_WEEKS, voterGroups } from '../../src/sim/politics';
import { regionIndex } from '../../src/sim/regions';
import { advance, createWorld, hashWorld } from '../../src/sim/world';

const YEAR = WEEKS_PER_YEAR;

describe('counting seats', () => {
  it('shares seats by the D\'Hondt method', () => {
    expect(dHondt(7, [100, 80, 30, 20])).toEqual([3, 3, 1, 0]);
    expect(dHondt(5, [0, 0, 10])).toEqual([0, 0, 5]);
  });

  it('gives every seat to some region, more to the bigger ones', () => {
    const world = createWorld(1);
    const seats = apportion(world.regions);
    expect(seats.reduce((a, b) => a + b, 0)).toBe(SEATS);
    expect(seats[regionIndex('silverbay')]).toBeGreaterThan(seats[regionIndex('slate')]);
  });
});

describe('the first parliament', () => {
  it('starts New Dawn as a fringe movement, outside government', () => {
    const pol = createWorld(1).politics;
    expect(pol.seats.reduce((a, b) => a + b, 0)).toBe(SEATS);
    expect(pol.seats[PLAYER]).toBeLessThan(15);
    expect(pol.government).not.toContain(PLAYER);
  });

  it('forms a government with a majority', () => {
    const pol = createWorld(1).politics;
    expect(pol.government.reduce((a, p) => a + pol.seats[p], 0)).toBeGreaterThanOrEqual(MAJORITY);
  });

  it('makes the coalition leader the biggest party in it', () => {
    const pol = createWorld(2).politics;
    const biggest = Math.max(...pol.seats);
    expect(pol.government.some((p) => pol.seats[p] === biggest)).toBe(true);
  });

  it('takes the party a coalition leader dislikes less, other things equal', () => {
    const pol = createWorld(1).politics;
    pol.seats = [60, 80, 10, 10, 40];
    pol.parties[PLAYER].platform = [...pol.parties[4].platform];
    pol.parties[PLAYER].relation = 1000;
    expect(formGovernment(pol)).toContain(PLAYER);
  });
});

describe('voters', () => {
  it('makes the jobless want universal provision and slower machines', () => {
    const world = createWorld(1);
    const groups = voterGroups(world.regions[regionIndex('ironvale')]);
    const jobless = groups.find((g) => g.ideal[1] === -600)!;
    expect(jobless.ideal[2]).toBeGreaterThan(500);
  });
});

describe('over the years', () => {
  it('holds an election every four years', () => {
    const world = createWorld(1);
    advance(world, 8 * YEAR);
    expect(world.politics.elections).toBe(3);
    expect(world.politics.nextElection).toBe(3 * TERM_WEEKS);
  });

  it('keeps every roster full, with exactly one leader per party', () => {
    const world = createWorld(5);
    advance(world, 30 * YEAR);
    for (let p = 0; p < PARTY_COUNT; p++) {
      const members = world.politics.politicians.filter((x) => x.party === p);
      expect(members.length).toBe(rosterSize(p));
      expect(members.filter((x) => x.leader).length).toBe(1);
    }
    expect(world.news.some((n) => n.text.includes('retires') || n.text.includes('resigns') || n.text.includes('died'))).toBe(true);
  });

  it('lets platforms drift toward their voters', () => {
    const world = createWorld(1);
    const start = [...world.politics.parties[PLAYER].platform];
    advance(world, 10 * YEAR);
    expect(distance(start, world.politics.parties[PLAYER].platform)).toBeGreaterThan(50);
  });

  it('earns the player influence every week', () => {
    const world = createWorld(1);
    const before = world.politics.influence;
    advance(world, 10);
    expect(world.politics.influence).toBeGreaterThan(before);
  });
});

describe('the player\'s actions', () => {
  it('spends influence, and refuses when there is not enough', () => {
    const world = createWorld(1);
    world.politics.influence = ACTIONS.campaign.cost;
    expect(campaign(world, 0).ok).toBe(true);
    expect(world.politics.influence).toBe(0);
    expect(campaign(world, 0).ok).toBe(false);
  });

  it('grows support where the party campaigns', () => {
    const plain = createWorld(1);
    const busy = createWorld(1);
    const r = regionIndex('slate');
    busy.politics.influence = 999;
    for (let i = 0; i < 4; i++) campaign(busy, r);
    advance(plain, 8);
    advance(busy, 8);
    expect(busy.politics.regionPoll[r][PLAYER]).toBeGreaterThan(plain.politics.regionPoll[r][PLAYER]);
  });

  it('raises a politician\'s profile, and only the player\'s own', () => {
    const world = createWorld(1);
    world.politics.influence = 999;
    const mine = world.politics.politicians.find((p) => p.party === PLAYER)!;
    const theirs = world.politics.politicians.find((p) => p.party !== PLAYER)!;
    const before = mine.profile;
    expect(groom(world, mine.id).ok).toBe(true);
    expect(mine.profile).toBe(Math.min(1000, before + 150));
    expect(groom(world, theirs.id).ok).toBe(false);
  });

  it('wins goodwill and fame', () => {
    const world = createWorld(1);
    world.politics.influence = 999;
    sway(world, 4);
    mediaPush(world);
    expect(world.politics.parties[4].relation).toBe(620);
    expect(world.politics.parties[PLAYER].recognition).toBe(PARTIES[PLAYER].recognition + 60);
    expect(sway(world, PLAYER).ok).toBe(false);
  });

  it('replays exactly with the same actions', () => {
    const run = () => {
      const w = createWorld(3);
      w.politics.influence = 999;
      campaign(w, 2);
      advance(w, 6 * YEAR);
      mediaPush(w);
      advance(w, 2 * YEAR);
      return hashWorld(w);
    };
    expect(run()).toBe(run());
  });
});
