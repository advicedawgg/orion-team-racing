// node tools/record-ghosts.mjs [trackId,…] [--dry]
//
// Records King Dad's ghost for every track (DESIGN.md "Modes and UI" → King Dad's ghost) into assets/ghosts/<id>.json,
// in save.js's ghost format ({ v: 1, racer, time, hz: 10, d: [x,y,z,yaw …] dm / mrad ints }, plus who: 'kingdad').
// The driver is the real AI (src/ai.js, the medium brain) in King Dad's kart (stats 5/2/2), no items, taking the
// hidden shortcut EVERY lap. Its pace is set to be beatable: the target is the TURBO KID (tools/check-crates.js —
// an easy brain that slides and fires turbos, Easy + kid helper, the shortcut every lap) + 4 s, so a kid who uses
// turbos and the shortcut beats him with a few seconds to spare, and one who doesn't, doesn't. The recorder walks
// his top-speed pace 1.00 → 0.90 × seeds 1–4 and keeps the clean run (no rescue) whose
// time is closest to that target, inside [turbo kid + 2.5, + 6.5] s. Sampling = menu.js's: every 6th sim step
// from the first step at t ≥ 0, while not finished (replay index = race.t × hz).
import fs from 'node:fs/promises';
import { TRACKS } from '../src/tracks/index.js';
import { buildTrack } from '../src/track.js';
import { createRace } from '../src/race.js';
import { relicRun, DAD_STATS } from './check-crates.js';

const args = process.argv.slice(2);
const ids = (args.find(a => !a.startsWith('--')) || TRACKS.map(t => t.id).join(',')).split(',');
const DRY = args.includes('--dry');
const f1 = v => v == null ? '—' : v.toFixed(1);
// King Dad drives as an AI kart (the medium brain, no rubber band — there's nobody to band against) and his pace
// is the knob: race.cfg.pace = top-speed factor, walked down 1.00 → 0.90.
const PACES = [1, 0.99, 0.98, 0.97, 0.96, 0.95, 0.94, 0.93, 0.92, 0.91, 0.9];
function dadRun(tr, { pace, seed, branch, laps }) {
  const race = createRace({ track: tr, entrants: [{ racerId: 'kingdad', stats: DAD_STATS }], playerIndex: -1, difficulty: 'medium', seed, laps });
  race.noItems = true; race.cfg = { ...race.cfg, pace }; race.forceBranch = branch;
  const P = race.karts[0], samples = []; let n = 0, respawns = 0;
  race.addSystem(r => { if (r.t < 0 || P.finished) return; if ((n++ % 6) === 0) samples.push([P.pos.x, P.pos.y, P.pos.z, P.yaw + P.drift * P.driftAngle]); });
  while (race.t < 400 && !P.finished) { race.step(); for (const e of race.events) if (e.type === 'kart' && e.e === 'respawn') respawns++; }
  return { raw: P.finished ? P.finishTime : null, laps: P.lapTimes.slice(), respawns, shortcuts: race.stats[0].shortcuts, samples };
}
await fs.mkdir('assets/ghosts', { recursive: true });
for (const id of ids) {
  const def = TRACKS.find(t => t.id === id); if (!def) { console.error('no track', id); continue; }
  const tr = buildTrack(def), br = tr.branches[0]?.id || '-';
  const kid = relicRun(tr, { driver: 'turbokid', branch: br, crates: false });
  const target = kid.raw + 4, lo = kid.raw + 2.5, hi = kid.raw + 6.5;
  let best = null;
  for (const pace of PACES) for (let seed = 1; seed <= 4; seed++) {
    const r = dadRun(tr, { pace, seed, branch: br, laps: def.laps });
    if (r.raw == null || r.respawns || r.shortcuts < (def.laps ?? 3)) continue;
    const score = Math.abs(r.raw - target);
    if (r.raw >= lo && r.raw <= hi && (!best || score < best.score)) best = { score, r, pace, seed, samples: r.samples };
  }
  if (!best) { console.error(`${id}: no clean King Dad run inside ${f1(lo)}–${f1(hi)} s`); process.exitCode = 1; continue; }
  const d = [];
  for (const s of best.samples) d.push(Math.round(s[0] * 10), Math.round(s[1] * 10), Math.round(s[2] * 10), Math.round(s[3] * 1000));
  const out = { v: 1, racer: 'kingdad', who: 'kingdad', time: Math.round(best.r.raw * 1000) / 1000, hz: 10, laps: best.r.laps.map(t => Math.round(t * 1000) / 1000),
    rec: { driver: 'medium AI', pace: best.pace, seed: best.seed, branch: br, turboKid: Math.round(kid.raw * 100) / 100 }, d };
  const json = JSON.stringify(out);
  if (!DRY) await fs.writeFile(`assets/ghosts/${id}.json`, json);
  console.log(`${id.padEnd(8)} King Dad ${f1(best.r.raw)} s (laps ${best.r.laps.map(f1).join(' / ')}) — medium AI at pace ${best.pace}, seed ${best.seed}; turbo kid ${f1(kid.raw)} s (${f1(best.r.raw - kid.raw)} s to spare); ${best.samples.length} samples, ${(json.length / 1024).toFixed(1)} KB${DRY ? ' (dry)' : ''}`);
}
