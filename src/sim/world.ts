// The whole simulation state. No browser code here: integers only, seeded randomness, no wall-clock time.
import { GENERATION_TICKS, WEEKS_PER_YEAR } from './clock';
import { settleMood, updateMood } from './mood';
import { ageOneYear, createRegion, type RegionState } from './people';
import { REGIONS } from './regions';
import { makeRng, type Rng } from './rng';

export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  // In REGIONS order.
  regions: RegionState[];
}

export function createWorld(seed: number): World {
  const rng = makeRng(seed);
  const regions = REGIONS.map((def) => createRegion(def, rng));
  regions.forEach((r, i) => settleMood(r, REGIONS[i]));
  return { seed, tick: 0, rng, regions };
}

export function isOver(world: World): boolean {
  return world.tick >= GENERATION_TICKS;
}

// One week: moods move every week; people age once a year, at the turn of the year.
export function step(world: World): void {
  if (isOver(world)) return;
  world.tick += 1;
  world.regions.forEach((r, i) => updateMood(r, REGIONS[i]));
  if (world.tick % WEEKS_PER_YEAR === 0) world.regions.forEach((r, i) => ageOneYear(r, REGIONS[i]));
}

export function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks && !isOver(world); i++) step(world);
}

// FNV-1a over every number in the state, so two runs (or browser and Node) can be compared exactly.
export function hashWorld(world: World): number {
  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h = Math.imul(h ^ (v >>> 0), 0x01000193) >>> 0;
    h = Math.imul(h ^ Math.floor(v / 0x100000000), 0x01000193) >>> 0;
  };
  mix(world.seed);
  mix(world.tick);
  mix(world.rng.state);
  for (const r of world.regions) {
    mix(r.children);
    mix(r.retired);
    mix(r.retiredMood);
    mix(r.retiredTrust);
    mix(r.pension);
    for (const c of r.cohorts) {
      mix(c.people);
      mix(c.employed);
      mix(c.wage);
      mix(c.mood);
      mix(c.trust);
    }
  }
  return h;
}
