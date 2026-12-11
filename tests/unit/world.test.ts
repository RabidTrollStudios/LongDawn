import { describe, expect, it } from 'vitest';
import { dateOf, formatDate, GENERATION_TICKS } from '../../src/sim/clock';
import { nextInt, makeRng } from '../../src/sim/rng';
import { advance, createWorld, hashWorld, isOver } from '../../src/sim/world';

describe('clock', () => {
  it('starts in year 1, week 1 and rolls over each year', () => {
    expect(formatDate(0)).toBe('Year 1, Week 1');
    expect(dateOf(51)).toEqual({ year: 1, week: 52 });
    expect(dateOf(52)).toEqual({ year: 2, week: 1 });
  });
});

describe('rng', () => {
  it('repeats exactly for the same seed', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const xs = Array.from({ length: 20 }, () => nextInt(a, 1000));
    const ys = Array.from({ length: 20 }, () => nextInt(b, 1000));
    expect(xs).toEqual(ys);
  });
});

describe('world', () => {
  it('replays to the same hash', () => {
    const a = createWorld(7);
    const b = createWorld(7);
    advance(a, 300);
    advance(b, 300);
    expect(hashWorld(a)).toBe(hashWorld(b));
  });

  it('stops at the end of the generation', () => {
    const w = createWorld(1);
    advance(w, GENERATION_TICKS + 10);
    expect(w.tick).toBe(GENERATION_TICKS);
    expect(isOver(w)).toBe(true);
  });
});
