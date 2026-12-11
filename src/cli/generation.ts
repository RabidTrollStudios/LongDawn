// Headless balance study: plays whole generations without a screen and reports how they end.
// npm run generation -- [runs] [--autopilot] [--quiet]
//   runs         how many seeds to play, from 1 (default 10)
//   --autopilot  New Dawn plays itself (see src/sim/autopilot.ts); otherwise it does nothing
//   --quiet      no agendas from other parties' governments and no events
import { autopilot } from '../sim/autopilot';
import { WEEKS_PER_YEAR } from '../sim/clock';
import { ownerShare } from '../sim/economy';
import { ENDINGS, type EndingId } from '../sim/endings';
import { PLAYER } from '../sim/parties';
import { nationTotals } from '../sim/stats';
import { advance, createWorld } from '../sim/world';

const args = process.argv.slice(2);
const runs = Number(args.find((a) => /^\d+$/.test(a)) ?? 10);
const auto = args.includes('--autopilot');
const quiet = args.includes('--quiet');

const counts = new Map<EndingId, number>(ENDINGS.map((e) => [e.id, 0]));
let early = 0;
const rows: string[] = [];
const started = Date.now();

for (let seed = 1; seed <= runs; seed++) {
  const w = createWorld(seed, {}, quiet ? { agenda: false, events: false } : {});
  while (!w.verdict) {
    advance(w, 4);
    if (auto) autopilot(w);
  }
  const v = w.verdict;
  counts.set(v.ending, (counts.get(v.ending) ?? 0) + 1);
  if (v.early) early++;
  const t = nationTotals(w);
  rows.push(
    [
      `seed ${String(seed).padStart(3)}`,
      `${ENDINGS.find((e) => e.id === v.ending)!.title.padEnd(24)}`,
      v.early ? `early (${v.early}) in year ${Math.floor(v.tick / WEEKS_PER_YEAR) + 1}` : 'full generation'.padEnd(26),
      `mood ${Math.round(t.mood / 10)}`,
      `trust ${Math.round(t.trust / 10)}`,
      `jobless ${(t.unemployment / 10).toFixed(1)}%`,
      `owners ${(ownerShare(w.economy) / 10).toFixed(0)}%`,
      `New Dawn ${w.politics.seats[PLAYER]} seats`,
      `${w.legislation.laws.length} laws`,
    ].join('  '),
  );
}

console.log(`${runs} generations, New Dawn ${auto ? 'on autopilot' : 'idle'}${quiet ? ', quiet' : ''}\n`);
console.log(rows.join('\n'));
console.log('\nEndings:');
for (const e of ENDINGS) console.log(`  ${e.title.padEnd(24)} ${counts.get(e.id)}`);
console.log(`  (ended early: ${early})`);
console.log(`\n${((Date.now() - started) / 1000).toFixed(1)}s`);
