// node tools/relic-spread.mjs [trackId,…] [--seeds 6]
//
// How robust are the Time Crates medal targets and King Dad's ghost times to the run? (authoring; DESIGN.md "Time
// crates" records the numbers.) tools/check-crates.js gates on ONE seed; this runs the same scripted drivers over
// several seeds and prints, per track: the medal each run earns against def.relic and the margin to King Dad's ghost.
//   plain kid   an untouched Easy brain (no power-slides to speak of), Easy + kid helper, no shortcut, crates near its line
//   good kid    check-crates' KID (slides + ~half the turbos), no shortcut                      → the GOLD target's driver
//   hard / hard+SC   the hard AI seeking every crate, without / with the shortcut every lap     → the PLATINUM driver
//   turbo kid / good kid (raw, no crates) vs King Dad's ghost time
import { TRACKS } from '../src/tracks/index.js';
import { buildTrack } from '../src/track.js';
import { medalFor } from '../src/crates.js';
import { relicRun, loadDadGhost, DRIVERS } from './check-crates.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ids = (args.find(a => !a.startsWith('--') && isNaN(+a)) || TRACKS.map(t => t.id).join(',')).split(',');
const N = +opt('seeds', 6);
DRIVERS.plainkid = { brain: 'easy', diff: 'easy', assist: true, seekR: 4 };
const f = v => v.toFixed(1), rng = a => `${f(Math.min(...a))}–${f(Math.max(...a))}`;
const tally = (def, a) => { const c = { plat: 0, gold: 0, bronze: 0 }; for (const t of a) c[medalFor(def, t)]++; return `P${c.plat} G${c.gold} B${c.bronze}`; };
for (const id of ids) {
  const def = TRACKS.find(t => t.id === id), tr = buildTrack(def), br = tr.branches[0]?.id || '-';
  const dad = loadDadGhost(id)?.time;
  const run = (o) => [...Array(N)].map((_, i) => relicRun(tr, { seed: i + 1, ...o }));
  const plain = run({ driver: 'plainkid', branch: '-' }), kid = run({ driver: 'kid', branch: '-' });
  const hard = run({ driver: 'hard', branch: '-' }), hardSC = run({ driver: 'hard', branch: br });
  const tk = run({ driver: 'turbokid', branch: br, crates: false }), gk = run({ driver: 'kid', branch: '-', crates: false }), pk = run({ driver: 'plainkid', branch: '-', crates: false });
  const R = a => a.map(r => r.relic), W = a => a.map(r => r.raw);
  console.log(`== ${id}  targets plat ${def.relic.plat} / gold ${def.relic.gold}  King Dad ${dad?.toFixed(2)}  (${N} seeds)`);
  console.log(`  plain kid   relic ${rng(R(plain))}  crates ${Math.min(...plain.map(r => r.got))}–${Math.max(...plain.map(r => r.got))}/${plain[0].total}  → ${tally(def, R(plain))}  rescues ${plain.reduce((s, r) => s + r.respawns, 0)}`);
  console.log(`  good kid    relic ${rng(R(kid))}  crates ${Math.min(...kid.map(r => r.got))}–${Math.max(...kid.map(r => r.got))}  → ${tally(def, R(kid))}`);
  console.log(`  hard no SC  relic ${rng(R(hard))}  → ${tally(def, R(hard))}`);
  console.log(`  hard + SC   relic ${rng(R(hardSC))}  crates ${Math.min(...hardSC.map(r => r.got))}–${Math.max(...hardSC.map(r => r.got))}  → ${tally(def, R(hardSC))}`);
  if (dad) console.log(`  vs King Dad: turbo kid + SC ${rng(W(tk))} (wins ${W(tk).filter(t => t < dad).length}/${N})   good kid no SC ${rng(W(gk))} (wins ${W(gk).filter(t => t < dad).length}/${N})   plain kid ${rng(W(pk))} (wins ${W(pk).filter(t => t < dad).length}/${N})`);
}
