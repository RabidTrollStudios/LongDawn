import { describe, expect, it } from 'vitest';
import { advance, createWorld } from '../../src/sim/world';
import { CARDS } from '../../src/ui/intro';

describe('intro cards', () => {
  it('have unique ids, short titles and something to say', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    for (const c of CARDS) {
      expect(c.title.length).toBeLessThan(40);
      expect(c.text.length).toBeGreaterThan(60);
    }
  });

  it('start with the welcome, and only the welcome is due at the start', () => {
    const w = createWorld(1);
    expect(CARDS[0].id).toBe('welcome');
    expect(CARDS.filter((c) => c.when(w)).map((c) => c.id)).toEqual(['welcome']);
  });

  it('mostly come due over a generation, without changing the nation', () => {
    const w = createWorld(1);
    const due = new Set<string>();
    for (let y = 0; y < 40; y++) {
      advance(w, 52);
      for (const c of CARDS) if (c.when(w)) due.add(c.id);
    }
    expect(due.size).toBeGreaterThanOrEqual(8);
  });
});
