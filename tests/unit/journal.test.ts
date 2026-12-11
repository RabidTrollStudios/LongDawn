import { describe, expect, it } from 'vitest';
import { campaign, mediaPush, proposeLaw } from '../../src/sim/actions';
import { autopilot } from '../../src/sim/autopilot';
import { WEEKS_PER_YEAR } from '../../src/sim/clock';
import { decodeSave, encodeSave, makeSave, perform, restore } from '../../src/sim/journal';
import { advance, createWorld, hashWorld } from '../../src/sim/world';

const YEAR = WEEKS_PER_YEAR;

function played() {
  const w = createWorld(3);
  campaign(w, 2);
  advance(w, 30);
  mediaPush(w);
  perform(w, { t: w.tick, a: 'ask', law: 'dividend_fund' });
  for (let k = 0; k < 15 * 13; k++) {
    advance(w, 4);
    autopilot(w);
  }
  proposeLaw(w, 'free_transit');
  advance(w, 9);
  return w;
}

describe('saving and loading', () => {
  it('records every action the player takes', () => {
    const w = played();
    expect(w.journal.length).toBeGreaterThan(10);
    expect(w.journal[0]).toEqual({ t: 0, a: 'campaign', region: 2 });
    expect(w.journal.some((c) => c.a === 'ask')).toBe(true);
  });

  it('replays a save to exactly the same nation', () => {
    const w = played();
    const save = makeSave(w);
    const back = restore(decodeSave(encodeSave(save))!);
    expect(back.error).toBeNull();
    expect(back.world!.tick).toBe(w.tick);
    expect(hashWorld(back.world!)).toBe(hashWorld(w));
    expect(back.world!.journal).toEqual(w.journal);
    expect(back.world!.news.length).toBe(w.news.length);
    expect(back.world!.advisor.forecasts.length).toBe(w.advisor.forecasts.length);
  });

  it('keeps only the levers that differ from the usual start, and the rules', () => {
    const w = createWorld(2, { pace: 1300 }, { events: false });
    advance(w, YEAR);
    const save = makeSave(w);
    expect(save.policy).toEqual({ pace: 1300 });
    expect(save.rules.events).toBe(false);
    expect(hashWorld(restore(save).world!)).toBe(hashWorld(w));
  });

  it('refuses a save that does not replay to the same place', () => {
    const save = makeSave(played());
    expect(restore({ ...save, hash: save.hash ^ 1 }).error).toMatch(/does not replay/);
    expect(restore({ ...save, version: 99 }).error).toMatch(/different version/);
    const shuffled = { ...save, journal: [...save.journal].reverse() };
    expect(restore(shuffled).error).toMatch(/out of order/);
  });

  it('rejects text that is not a save', () => {
    expect(decodeSave('hello')).toBeNull();
    expect(decodeSave('{"a":1}')).toBeNull();
  });
});
