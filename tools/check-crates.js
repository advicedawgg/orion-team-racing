// tools/check-crates.js — the Time Trial extras part of THE GATE (run by tools/check.js for every shipped track):
// the Time Crates (src/crates.js) and King Dad's ghost (assets/ghosts/<id>.json).
//
// Crates (DESIGN.md "Track data format" → Time crates):
//   - 12–22 of them, every one resolves (its branch exists), ≥ 2 on each hidden shortcut;
//   - each ON the road (|lat| ≤ half-width − 1.2 m), not within 6 m of a gap or a jump run-up, ≥ 4 m from a `fall`
//     edge, nothing overhead within 5 m, none on the start line, none two on top of each other (≥ 4 m apart);
//   - the medal targets def.relic = { plat, gold } hold against scripted solo 3-lap runs (relicRun):
//       hard AI through the shortcut every lap, steering for every crate      → ≤ plat (and it smashes them all)
//       hard AI, same, but never the shortcut                                  → > plat  (PLATINUM needs the shortcut)
//       hard AI through the shortcut, NOT steering for crates                  → info (what "most crates" means)
//       the "good kid" (KID: an easy brain that slides + fires turbos ~half the time, Easy + kid assist, no
//       shortcut, steering only for crates near its line)                     → ≤ gold
//     and plat < gold. BRONZE = finishing (always).
// King Dad's ghost (DESIGN.md "Modes and UI" → King Dad's ghost):
//   - assets/ghosts/<id>.json exists, is the save.js ghost format (v 1, hz 10, d = x,y,z,yaw dm/mrad ints),
//     who: 'kingdad', covers the whole race (samples ≈ time × hz), and every sample is inside the drivable corridor
//     of the route it projects onto (|lat| within the walls + 0.6 m, height within the road's −2.5..+14 m) with no
//     jump > 4.5 m between samples (≤ 45 m/s);
//   - the ghost's time is beatable: the TURBO KID (a kid bot that slides and fires turbos, Easy + kid assist, the
//     shortcut every lap) beats it, and it's slower than the hard AI through the shortcut.
//
//   node tools/check-crates.js [trackId]              # the checks
//   node tools/check-crates.js [trackId] --measure    # print the runs + proposed relic targets (authoring)
import fs from 'node:fs';
import { buildTrack } from '../src/track.js';
import { createRace } from '../src/race.js';
import { createBrain, drive, DIFFICULTY } from '../src/ai.js';
import { resolveCrates, attachCrates, CRATE } from '../src/crates.js';

const f1 = v => v == null ? '—' : v.toFixed(1);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const ROOT = new URL('..', import.meta.url).pathname;
export const DAD_STATS = { speed: 5, accel: 2, turn: 2 };         // src/racers.js RACERS kingdad (racers.js imports THREE)
const ONE = [{ racerId: 'c', stats: { speed: 3, accel: 3, turn: 3 } }];

/** The drivers (brain difficulty + cfg overrides + race difficulty / assists). */
export const DRIVERS = {
  hard: { brain: 'hard', diff: 'hard', assist: false },
  medium: { brain: 'medium', diff: 'hard', assist: false },
  // a good kid: slides the big corners and lands about half the turbos, Easy with the kid helper
  kid: { brain: 'easy', cfg: { slide: 0.7, turbo: 0.5, line: 0.6, wobble: 2.2 }, diff: 'easy', assist: true, seekR: 4 },
  // a kid who uses turbos + the shortcut (King Dad's ghost must lose to him)
  turbokid: { brain: 'easy', cfg: { slide: 0.85, turbo: 0.65, line: 0.7, wobble: 1.8 }, diff: 'easy', assist: true },
};

/**
 * One solo race, a scripted driver. opts: driver (DRIVERS key), branch (id | '-' = never | null = the brain's own odds),
 * crates (attach them), seek (steer for crates on the path ahead), seed, laps, stats, cfg (brain cfg overrides), diff
 * (race difficulty override), onStep(race).
 * → { raw, relic, got, total, respawns, walls, laps }
 */
export function relicRun(tr, { driver = 'hard', branch = '-', crates = true, seek = true, seed = 1, laps, stats, cfg, diff, onStep } = {}) {
  const D = DRIVERS[driver];
  const race = createRace({ track: tr, entrants: [{ ...ONE[0], stats: stats || ONE[0].stats }], playerIndex: 0, difficulty: diff || D.diff, seed, easyBoost: D.assist, assist: D.assist, laps });
  race.noItems = true;
  const P = race.player;
  const C = crates ? attachCrates(race) : null;
  const brain = createBrain(P, tr, D.brain, seed);
  if (D.cfg || cfg) brain.cfg = { ...DIFFICULTY[D.brain], ...D.cfg, ...cfg };
  if (branch) brain.forceBranch = branch;
  let respawns = 0, walls = 0;
  const seekR = D.seekR ?? 99;
  const ctrl = r => {
    const c = drive(brain, r);
    if (!C || !seek || r.phase !== 'race') return c;
    const route = P.route | 0, rs = route ? P.rs : P.s, v = Math.max(8, P.speed);
    const plan = brain.pick?.take ? brain.pick.b : -1;
    let tgt = null, td = Infinity;
    for (const e of C.list) {
      if (C.got[e.i]) continue;
      let d;
      if (e.route === route) d = route ? e.rs - rs : tr.dS(rs, e.rs);
      else if (!route && e.route && plan === e.route - 1) { const br = tr.routes[e.route]; d = tr.dS(rs, br.sEntry) + e.rs; }
      else continue;
      if (d > -1 && d < 32 && d < td) {
        const q = tr.pathAt(route, rs, Math.max(0, d), plan), ail = q.rt.AIL[q.rt.idx(q.s)];
        if (Math.abs(e.lat - ail) > seekR) continue;
        td = d; tgt = e;
      }
    }
    if (!tgt) return c;
    let px, pz;
    const la = 5 + v * 0.45;
    if (td < la) { px = tgt.x; pz = tgt.z; }
    else {
      const q = tr.pathAt(route, rs, la, plan);
      const hw = q.rt.HW[q.rt.idx(q.s)], p = q.rt.pointAt(q.s, clamp(tgt.lat, -(hw - 1), hw - 1));
      px = p.x; pz = p.z;
    }
    const err = wrapA(Math.atan2(px - P.pos.x, pz - P.pos.z) - P.yaw);
    if (Math.abs(err) < 0.25 && brain.sliding) return c;          // already lined up: keep the slide
    brain.sliding = false;
    return { ...c, hopA: false, hopB: false, steer: clamp(err * 2.6, -1, 1), throttle: Math.abs(err) > 0.9 && v > 12 ? 0.3 : 1, brake: 0 };
  };
  while (race.t < 400 && !P.finished) {
    race.step(ctrl(race));
    for (const e of race.events) if (e.type === 'kart' && e.kart === P) { if (e.e === 'respawn') respawns++; else if (e.e === 'wall') walls++; }
    onStep?.(race);
  }
  return { raw: P.finished ? P.finishTime : null, relic: C ? C.time() : null, got: C ? C.n : 0, total: C ? C.total : 0, respawns, walls, laps: P.lapTimes.slice(), shortcuts: race.stats[0].shortcuts };
}

/** the measured runs behind the medal targets (cached per track: the gate and --measure share them) */
const runsCache = new Map();
export function relicRuns(tr, seed = 1) {
  const key = tr.def.id + ':' + seed;
  if (runsCache.has(key)) return runsCache.get(key);
  const br = tr.branches[0]?.id || '-';
  const R = {
    hardSC: relicRun(tr, { driver: 'hard', branch: br, seed }),
    hardNoSC: relicRun(tr, { driver: 'hard', branch: '-', seed }),
    hardSCnoSeek: relicRun(tr, { driver: 'hard', branch: br, seek: false, seed }),
    kid: relicRun(tr, { driver: 'kid', branch: '-', seed }),
  };
  runsCache.set(key, R);
  return R;
}
/** proposed targets from the runs: PLATINUM = the hard AI's shortcut run + 5 s, GOLD = the good kid + 4 s (½ s steps) */
// (PLATINUM leaves room for 2 missed crates — the all-crates bonus goes with the first one: 2 + ALL_BONUS s)
export const proposeRelic = R => ({ plat: Math.ceil((R.hardSC.relic + 2 + CRATE.ALL_BONUS) * 2) / 2, gold: Math.ceil((R.kid.relic + 4) * 2) / 2 });

/** King Dad's ghost file for a track (null if missing / unreadable) */
export function loadDadGhost(id) {
  try { return JSON.parse(fs.readFileSync(`${ROOT}assets/ghosts/${id}.json`, 'utf8')); } catch { return null; }
}

export function runCrateChecks(tr, ok, warn, { SEED = 1, QUIET = false } = {}) {
  const def = tr.def, defs = def.crates;
  ok('crates: 12–22 in the data', Array.isArray(defs) && defs.length >= 12 && defs.length <= 22, defs ? `${defs.length}` : 'none');
  if (!Array.isArray(defs) || !defs.length) return;
  const list = resolveCrates(tr);
  ok('crates: every one resolves (its route exists)', list.length === defs.length, `${list.length}/${defs.length}`);
  for (const br of tr.branches) ok(`crates: ≥ 2 on the ${br.id} shortcut`, list.filter(e => e.routeId === br.id).length >= 2, `${list.filter(e => e.routeId === br.id).length}`);
  const badOnes = [];
  for (const e of list) {
    const rt = e.route ? tr.routes[e.route] : tr, k = rt.idx(e.rs), hw = rt.HW[k], pr = rt.props[k];
    const why = [];
    if (Math.abs(e.lat) > hw - 1.2) why.push(`lat ${f1(e.lat)} of ±${f1(hw)}`);
    for (let d = -6; d <= 6; d += 0.5) { const kk = rt.idx(e.rs + d); if (rt.FLAG[kk] & 17) { why.push('gap/jump run-up within 6 m'); break; } }
    const side = e.lat >= 0 ? pr.wallL : pr.wallR, off = e.lat >= 0 ? rt.OFFL[k] : rt.OFFR[k];
    if (side === 'fall' && hw + off - Math.abs(e.lat) < 4) why.push('near a fall edge');
    if (!e.route && (e.s < 12 || e.s > tr.length - 8)) why.push('on the start line');
    let over = Infinity;
    for (const R of tr.routes) for (let j = 0; j < R.n; j += 2) {
      if (R === rt && Math.abs(j - k) < 30) continue;
      if (Math.hypot(R.X[j] - e.x, R.Z[j] - e.z) < R.HW[j] + 1 && R.Y[j] > e.y + 0.5) over = Math.min(over, R.Y[j] - e.y);
    }
    if (over < 5) why.push(`deck ${f1(over)} m above`);
    for (const o of list) if (o.i < e.i && Math.hypot(o.x - e.x, o.z - e.z) < 4 && Math.abs(o.y - e.y) < 3) why.push(`on top of crate ${o.i}`);
    if (why.length) badOnes.push(`#${e.i} ${e.routeId || 'main'} s=${f1(e.rs)}: ${why.join(', ')}`);
  }
  ok('crates: all on the road (no gap / jump / fall edge / deck / start line / overlap)', !badOnes.length, badOnes.slice(0, 4).join('; ') || `${list.length} crates`);
  // medal targets vs the scripted runs
  const R = relicRuns(tr, SEED), m = def.relic;
  const fmt = r => `${f1(r.relic)} s (raw ${f1(r.raw)}, ${r.got}/${r.total} crates, ${r.respawns} rescues)`;
  ok('relic: medal targets in the data (relic: { plat, gold }, plat < gold)', !!m && m.plat > 0 && m.gold > m.plat, m ? `plat ${m.plat} / gold ${m.gold}` : 'none');
  if (!m) return;
  ok('relic: the hard AI through the shortcut, every crate → PLATINUM', R.hardSC.relic != null && R.hardSC.relic <= m.plat && R.hardSC.got === R.hardSC.total, fmt(R.hardSC));
  ok('relic: …never taking the shortcut → no PLATINUM (it needs the shortcut)', R.hardNoSC.relic == null || R.hardNoSC.relic > m.plat, fmt(R.hardNoSC));
  ok('relic: the good kid (Easy + kid helper, no shortcut) → GOLD', R.kid.relic != null && R.kid.relic <= m.gold, fmt(R.kid));
  if (!QUIET) console.log(`  info  relic: hard through the shortcut NOT steering for crates — ${fmt(R.hardSCnoSeek)} → ${R.hardSCnoSeek.relic <= m.plat ? 'PLATINUM' : R.hardSCnoSeek.relic <= m.gold ? 'GOLD' : 'BRONZE'}`);
  const p = proposeRelic(R);
  if (Math.abs(p.plat - m.plat) > 1.5 || Math.abs(p.gold - m.gold) > 2.5) warn('relic: targets drifted from the measured runs', `data plat ${m.plat} / gold ${m.gold}, measured → plat ${p.plat} / gold ${p.gold}`);

  // King Dad's ghost
  const g = loadDadGhost(def.id);
  ok(`King Dad: assets/ghosts/${def.id}.json exists in the save.js ghost format`, !!g && g.v === 1 && g.hz === 10 && Array.isArray(g.d) && g.d.length % 4 === 0 && g.who === 'kingdad' && g.time > 0, g ? `v ${g.v}, hz ${g.hz}, ${g.d?.length / 4} samples, ${f1(g.time)} s, ${(JSON.stringify(g).length / 1024).toFixed(1)} KB` : 'missing');
  if (!g || !Array.isArray(g.d)) return;
  const n = g.d.length / 4, want = Math.floor(g.time * g.hz);
  ok('King Dad: the ghost covers the whole race', Math.abs(n - want) <= 2, `${n} samples for ${f1(g.time)} s × ${g.hz} Hz`);
  let hint = -1, worst = null, maxStep = 0, laps = 0, prevS = null;
  const o = {};
  for (let i = 0; i < n; i++) {
    const x = g.d[4 * i] / 10, y = g.d[4 * i + 1] / 10, z = g.d[4 * i + 2] / 10;
    if (i) maxStep = Math.max(maxStep, Math.hypot(x - g.d[4 * i - 4] / 10, z - g.d[4 * i - 2] / 10));
    const q = tr.project({ x, y, z }, hint); Object.assign(o, q); hint = q.i;
    const out = Math.max(o.lat - (isFinite(o.limL) ? o.limL : 1e9), -(isFinite(o.limR) ? o.limR : 1e9) - o.lat, 0);
    const dy = y - o.cy;
    if ((out > 0.6 || dy < -2.5 || dy > 14) && (!worst || out > worst.out)) worst = { i, out, dy, route: o.route, s: o.rs };
    if (!o.route) { if (prevS != null && prevS > tr.length - 80 && o.s < 80 && i > 5 * g.hz) laps++; prevS = o.s; }   // (a grid behind the line crosses it at the start)
  }
  ok('King Dad: every sample inside the drivable corridor, no teleports', !worst && maxStep <= 4.5, worst ? `sample ${worst.i} route ${worst.route} s=${f1(worst.s)}: ${f1(worst.out)} m past the wall, dy ${f1(worst.dy)}` : `max step ${f1(maxStep)} m, ${laps} line crossings`);
  // sampling stops at the finish (menu.js does the same): the last sample sits within a few m of the line, before it
  // (then the finish is the last crossing: laps − 1 counted) or just past it (laps counted)
  const before = prevS > tr.length - 30, after = prevS < 30, LAPS = def.laps ?? 3;
  ok('King Dad: the ghost laps the whole race and ends at the line', (before && laps === LAPS - 1) || (after && laps === LAPS), `${laps} line crossings, last sample ${f1(before ? tr.length - prevS : prevS)} m ${before ? 'before' : after ? 'past' : 'away from'} the line`);
  const br = tr.branches[0]?.id || '-';
  const kid = relicRun(tr, { driver: 'turbokid', branch: br, crates: false, seed: SEED });
  const hard = R.hardSCraw ?? relicRun(tr, { driver: 'hard', branch: br, crates: false, seed: SEED, stats: DAD_STATS });
  ok('King Dad: beatable — a kid who slides, turbos and takes the shortcut beats him', kid.raw != null && kid.raw < g.time, `turbo kid ${f1(kid.raw)} s vs King Dad ${f1(g.time)} s (${f1(g.time - (kid.raw ?? 0))} s to spare); hard AI as King Dad ${f1(hard.raw)} s`);
  if (hard.raw != null && hard.raw > g.time) warn('King Dad: the ghost is faster than the hard AI', `${f1(g.time)} vs ${f1(hard.raw)}`);
}

// standalone: node tools/check-crates.js [trackId] [--measure]
if (import.meta.url === `file://${process.argv[1]}`) {
  const { TRACKS } = await import('../src/tracks/index.js');
  const only = process.argv.slice(2).find(a => !a.startsWith('--'));
  const MEASURE = process.argv.includes('--measure');
  let fails = 0, warns = 0;
  for (const def of TRACKS) {
    if (only && def.id !== only) continue;
    console.log(`\n== ${def.id}`);
    const tr = buildTrack(def);
    if (MEASURE) {
      const R = relicRuns(tr);
      for (const [k, r] of Object.entries(R)) console.log(`  ${k.padEnd(13)} relic ${f1(r.relic)}  raw ${f1(r.raw)}  crates ${r.got}/${r.total}  rescues ${r.respawns}  walls ${r.walls}  shortcuts ${r.shortcuts}  laps ${r.laps.map(f1).join(' / ')}`);
      const p = proposeRelic(R);
      console.log(`  proposed relic: { plat: ${p.plat}, gold: ${p.gold} }   (data: ${def.relic ? `plat ${def.relic.plat}, gold ${def.relic.gold}` : 'none'})`);
      continue;
    }
    runCrateChecks(tr, (n, p, i = '') => { console.log(`  ${p ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!p) fails++; }, (n, i) => { console.log(`  WARN  ${n}  — ${i}`); warns++; });
  }
  if (!MEASURE) console.log(`\n${fails ? 'FAIL' : 'PASS'} — ${fails} failing, ${warns} warnings`);
  if (fails) process.exitCode = 1;
}
