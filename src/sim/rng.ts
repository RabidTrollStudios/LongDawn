// Seeded, integer-only random numbers (mulberry32). Its state lives in the World, so a run replays exactly.
export interface Rng {
  state: number;
}

export function makeRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

export function nextU32(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

// A whole number in [0, n).
export function nextInt(rng: Rng, n: number): number {
  if (n <= 0) throw new Error('nextInt needs n > 0');
  return nextU32(rng) % n;
}
