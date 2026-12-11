// Saving a game: the world is fully determined by its seed, its starting levers, its rules and the
// player's actions, so a save is just those, plus a fingerprint to prove the replay came out the same.
// Every player action records itself here as it is taken.
import { campaign, groom, mediaPush, pilotLaw, proposeLaw, repealByPlayer, respond, sway, type Outcome } from './actions';
import { forecast } from './advisor';
import { POLICY_KEYS, startingPolicy, type Policy } from './policy';
import { advance, createWorld, hashWorld, type Rules, type World } from './world';

export type Command =
  | { t: number; a: 'campaign'; region: number }
  | { t: number; a: 'media' }
  | { t: number; a: 'groom'; id: number }
  | { t: number; a: 'sway'; party: number }
  | { t: number; a: 'propose'; law: string }
  | { t: number; a: 'repeal'; law: string }
  | { t: number; a: 'pilot'; law: string; region: number }
  | { t: number; a: 'respond'; option: number }
  | { t: number; a: 'ask'; law: string };

export const SAVE_VERSION = 1;

export interface Save {
  version: number;
  seed: number;
  // Only the levers that differ from the usual start.
  policy: Partial<Policy>;
  rules: Rules;
  tick: number;
  journal: Command[];
  hash: number;
}

// Carries out a recorded command. The action records itself again, so a replayed world ends up
// with the same journal it was saved with.
export function perform(world: World, c: Command): Outcome {
  switch (c.a) {
    case 'campaign':
      return campaign(world, c.region);
    case 'media':
      return mediaPush(world);
    case 'groom':
      return groom(world, c.id);
    case 'sway':
      return sway(world, c.party);
    case 'propose':
      return proposeLaw(world, c.law);
    case 'repeal':
      return repealByPlayer(world, c.law);
    case 'pilot':
      return pilotLaw(world, c.law, c.region);
    case 'respond':
      return respond(world, c.option);
    case 'ask': {
      world.journal.push({ t: world.tick, a: 'ask', law: c.law });
      return forecast(world, c.law) ? { ok: true, message: 'Forecast ready.' } : { ok: false, message: 'Nothing to forecast.' };
    }
  }
}

function changedLevers(base: Policy): Partial<Policy> {
  const start = startingPolicy();
  const out: Partial<Policy> = {};
  for (const k of POLICY_KEYS) if (base[k] !== start[k]) out[k] = base[k];
  return out;
}

export function makeSave(world: World): Save {
  return {
    version: SAVE_VERSION,
    seed: world.seed,
    policy: changedLevers(world.basePolicy),
    rules: { ...world.rules },
    tick: world.tick,
    journal: world.journal.map((c) => ({ ...c })),
    hash: hashWorld(world),
  };
}

export interface Restored {
  world: World | null;
  error: string | null;
}

// Rebuilds a world from a save by replaying it week by week, and checks it arrived at the same place.
export function restore(save: Save): Restored {
  if (!save || save.version !== SAVE_VERSION) return { world: null, error: 'This save is from a different version of the game.' };
  const world = createWorld(save.seed, save.policy, save.rules);
  for (const c of save.journal) {
    if (c.t < world.tick) return { world: null, error: 'This save is damaged: its actions are out of order.' };
    advance(world, c.t - world.tick);
    perform(world, c);
  }
  advance(world, save.tick - world.tick);
  if (world.tick !== save.tick || hashWorld(world) !== save.hash) {
    return { world: null, error: 'This save does not replay to the same nation; it may be from another version.' };
  }
  return { world, error: null };
}

export function encodeSave(save: Save): string {
  return JSON.stringify(save);
}

export function decodeSave(text: string): Save | null {
  try {
    const s = JSON.parse(text) as Save;
    return typeof s.seed === 'number' && Array.isArray(s.journal) ? s : null;
  } catch {
    return null;
  }
}
