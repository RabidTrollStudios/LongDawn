// The whole simulation state. No browser code here: integers only, seeded randomness, no wall-clock time.
import { GENERATION_TICKS } from './clock';
import { makeRng, type Rng } from './rng';

export interface World {
  seed: number;
  tick: number;
  rng: Rng;
}

export function createWorld(seed: number): World {
  return { seed, tick: 0, rng: makeRng(seed) };
}

export function isOver(world: World): boolean {
  return world.tick >= GENERATION_TICKS;
}

export function step(world: World): void {
  if (isOver(world)) return;
  world.tick += 1;
}

export function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks && !isOver(world); i++) step(world);
}

// FNV-1a over the state, so two runs (or browser and Node) can be compared exactly.
export function hashWorld(world: World): number {
  let h = 0x811c9dc5;
  for (const v of [world.seed, world.tick, world.rng.state]) {
    h = Math.imul(h ^ (v >>> 0), 0x01000193) >>> 0;
  }
  return h;
}
