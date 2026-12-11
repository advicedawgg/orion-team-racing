// node tools/place-crates.mjs [trackId]
//
// Authoring helper for the Time Crates (DESIGN.md "Track data format" → Time crates): proposes a `crates: [...]`
// line per track — clusters of 2–3 along the AI racing line (every third cluster set off the line, to reward
// steering), none in the stretch a shortcut skips, near the start line, a gap / jump run-up, a pad or an O-T-R
// letter, plus 3 in a row on each shortcut. It only PRINTS the data; paste it into src/tracks/<id>.js (it's
// data, hand-tune freely — tools/check-crates.js is the gate).
import { TRACKS } from '../src/tracks/index.js';
import { buildTrack } from '../src/track.js';
import { resolveLetters } from '../src/letters.js';

const only = process.argv[2];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** s → `at` (control-point index + fraction) by bisection on the route's monotonic sOf */
function atOf(rt, s, nPts, closed) {
  let lo = 0, hi = nPts - (closed ? 0 : 1);
  const S = a => { const v = rt.sOf(a); return closed && v < 0 ? v + rt.length : v; };
  // closed loop: sOf wraps at the start line — unwrap relative to the start
  const s0 = closed ? S(0) : 0;
  const rel = v => closed ? ((v - s0) % rt.length + rt.length) % rt.length : v;
  const target = rel(s);
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (rel(S(m)) < target) lo = m; else hi = m; }
  return Math.round((lo + hi) / 2 * 100) / 100;
}
function bad(rt, s, lat, { letters, gapR = 12 }) {
  const k = rt.idx(s), hw = rt.HW[k];
  if (Math.abs(lat) > hw - 1.8) return 'edge';
  for (let d = -gapR; d <= gapR; d += 1) { const kk = rt.idx(rt.closed === false ? clamp(s + d, 0, rt.length) : s + d); if (rt.FLAG[kk] & 17) return 'gap/jump'; }
  const pr = rt.props[k];
  if ((lat >= 0 ? pr.wallL : pr.wallR) === 'fall' && hw + (lat >= 0 ? rt.OFFL[k] : rt.OFFR[k]) - Math.abs(lat) < 5) return 'fall';
  for (const p of rt.pads || []) { const ds = Math.abs(s - p.s); if (ds < (p.len || 7) / 2 + 4 && Math.abs((p.lat || 0) - lat) < 4) return 'pad'; }
  const pt = rt.pointAt(s, lat);
  for (const e of letters) if (Math.hypot(e.x - pt.x, e.z - pt.z) < 9 && Math.abs(e.y - pt.y) < 4) return 'letter';
  return null;
}

for (const def of TRACKS) {
  if (only && def.id !== only) continue;
  const tr = buildTrack(def), L = tr.length, letters = resolveLetters(tr);
  const out = [];
  // main road: allowed s, outside [start ± ], and outside each branch's skipped span
  const skip = s => tr.branches.some(br => tr.dS(br.sEntry, s) > -br.zoneIn - 10 && tr.dS(s, br.sExit) > -br.zoneOut - 10);
  const nClusters = clamp(Math.round(L / 125), 7, 10);
  const s0 = 45, s1 = L - 25, step = (s1 - s0) / nClusters;
  for (let c = 0; c < nClusters; c++) {
    const size = c % 2 ? 2 : 3, off = c % 3 === 2;
    let placed = false;
    for (let tryN = 0; tryN < 40 && !placed; tryN++) {
      const sc = s0 + step * (c + 0.5) + (tryN % 2 ? 1 : -1) * Math.ceil(tryN / 2) * 3;
      if (out.some(o => !o.route && Math.abs(tr.dS(o._s, sc)) < 30)) continue;
      const k = tr.idx(sc), hw = tr.HW[k], ail = tr.AIL[k];
      const side = off ? (ail > 0 ? -1 : 1) : 0;                        // off-line clusters: the other side of the line
      const latC = clamp(ail + side * 3.6, -(hw - 2.2), hw - 2.2);
      const pts = [];
      for (let j = 0; j < size; j++) {
        const s = sc + (j - (size - 1) / 2) * 10;
        const kk = tr.idx(s), lat = clamp((off ? latC : tr.AIL[kk]) + (j % 2 ? 1.1 : -1.1) * (size > 2 ? 1 : 0.6), -(tr.HW[kk] - 2), tr.HW[kk] - 2);
        if (s < s0 - 20 || s > s1 + 10 || skip(s) || bad(tr, s, lat, { letters })) { pts.length = 0; break; }
        pts.push({ s, lat });
      }
      if (pts.length) { for (const p of pts) out.push({ at: atOf(tr, p.s, def.points.length, true), lat: Math.round(p.lat * 10) / 10, _s: p.s }); placed = true; }
    }
    if (!placed) console.error(`${def.id}: cluster ${c} not placed`);
  }
  // at most 17 on the main road: drop clusters (the last ones first) until it fits
  while (out.length > 17) { const lastS = out[out.length - 1]._s; for (let j = out.length - 1; j >= 0 && Math.abs(out[j]._s - lastS) < 25; j--) out.splice(j, 1); }
  // shortcuts: 3 in a row down the middle third of each branch
  for (const br of tr.branches) {
    const n0 = out.length;
    const cand = [];
    for (let f = 0.12; f <= 0.88; f += 0.02) {
      const u = br.length * f, k = br.idx(u), lat = clamp(br.AIL[k], -(br.HW[k] - 2), br.HW[k] - 2);
      if (!bad(br, u, lat, { letters, gapR: 5 })) cand.push({ u, lat, w: Math.abs(f - 0.5) });
    }
    cand.sort((a, b) => a.w - b.w);
    const pick = [];
    for (const c of cand) { if (pick.length >= 3) break; if (pick.every(p => Math.abs(p.u - c.u) > 11)) pick.push(c); }
    pick.sort((a, b) => a.u - b.u);
    const nP = def.branches.find(b => b.id === br.id).points.length;
    for (const c of pick) out.push({ at: atOf(br, c.u, nP, false), lat: Math.round(c.lat * 10) / 10, route: br.id });
    if (out.length - n0 < 3) console.error(`${def.id}: only ${out.length - n0} crates on ${br.id}`);
  }
  const txt = out.map(o => `{ at: ${o.at}, lat: ${o.lat}${o.route ? `, route: '${o.route}'` : ''} }`).join(', ');
  console.log(`== ${def.id}  ${out.length} crates (${out.filter(o => o.route).length} on shortcuts), lap ${L.toFixed(0)} m`);
  console.log(`  crates: [${txt}],`);
}
