// crates.js — PURE (no THREE, no DOM): the Time Crates (CTR's relic race; DESIGN.md "Modes and UI" → Time Trial
// extras). Time Trial only, solo human, offline: main.js decides (menu.js G.crates or the URL) and calls attachCrates.
//
// Every track has ~15–19 crates as data (`def.crates`, see DESIGN.md "Track data format" → Time crates) — clusters
// along the racing line plus a few on the hidden shortcut. Drive through one → it smashes and the RACE CLOCK
// FREEZES for CRATE.FREEZE s (stacking). Smash every one → CRATE.ALL_BONUS s more. The physics, laps, lap splits and
// the ghost all keep the real sim time (race.t); only the shown clock and the result ("relic time") subtract
// the freeze. Medals by relic time: def.relic = { plat, gold } (s), else BRONZE — finishing always earns one.
//
//   const C = attachCrates(race);   // race.crates = C; a system checks the player every step
//   C.list   [{ i, route, routeId, rs, s, lat, x, y (road), z }]
//   C.got[i]; C.n; C.total; C.all; C.credit (s of freeze earned); C.frozen (s of it already spent); C.freezeLeft
//   C.clock()  → the clock to show (relic time so far; the final relic time once the kart has finished)
//   C.time()   → the final relic time (null until the kart finishes)
//   race.events ← { type: 'crate', kart, i, n, total } and { type: 'crates_all', kart, bonus }
//   C.collect(i, quiet) — tests / ?cratesgot=
// medalFor(def, relicTime) → 'plat' | 'gold' | 'bronze'.  crateSVG() / medalSVG(m) / clockSVG(): menu + HUD art.

export const CRATE = {
  SIZE: 1.5,        // crate edge (m); its centre sits SIZE/2 + LIFT above the road
  LIFT: 0.25,       // floats a little, bobbing (crateviews.js)
  R: 2.1,           // pick-up radius, horizontal (kart centre ↔ crate centre): kart half-width ~0.9 + crate half 0.75 + slack
  DY: 2.2,          // …and vertical (stacked decks are ≥ 8 m apart)
  FREEZE: 1,        // s the clock stops per crate (stacks)
  ALL_BONUS: 3,     // s more for smashing every crate in the race
};
export const MEDALS = ['bronze', 'gold', 'plat'];
export const MEDAL_RANK = { bronze: 1, gold: 2, plat: 3 };

/** The crates of a track resolved to world spots. `route` = branch id → `at` is that branch's point index + fraction. */
export function resolveCrates(track) {
  const out = [];
  (track.def?.crates || []).forEach((c, i) => {
    let rt = track, route = 0;
    if (c.route) { const br = track.branchById?.(c.route); if (!br) return; rt = br; route = br.route; }
    const rs = rt.sOf(c.at), lat = c.lat ?? 0, p = rt.pointAt(rs, lat);
    out.push({ i: out.length, src: i, route, routeId: c.route || null, rs, s: route ? rt.mainS(rs) : rs, lat, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  });
  return out;
}

/** Is kart k smashing crate e? (the kart's origin is on its wheels; the crate's centre ~1 m up) */
export const touches = (k, e) => (k.pos.x - e.x) ** 2 + (k.pos.z - e.z) ** 2 < CRATE.R * CRATE.R && Math.abs(k.pos.y + 0.6 - (e.y + CRATE.SIZE / 2 + CRATE.LIFT)) < CRATE.DY;

/** The medal a relic time earns on this track (def.relic = { plat, gold } in s; no targets → bronze for finishing). */
export function medalFor(def, time) {
  const m = def?.relic;
  if (!(time > 0) || !m) return 'bronze';
  return time <= m.plat ? 'plat' : time <= m.gold ? 'gold' : 'bronze';
}

/** Put the crates in this race (main.js: a solo human in Time Trial only). Returns race.crates. */
export function attachCrates(race, { kart = race.player } = {}) {
  const list = resolveCrates(race.track);
  const C = {
    list, got: list.map(() => false), n: 0, total: list.length, all: false, kart,
    credit: 0, frozen: 0, freezeLeft: 0,
    get frozenNow() { return C.freezeLeft > 0; },
    collect(i, quiet = false) {
      if (C.got[i] == null || C.got[i]) return false;
      C.got[i] = true; C.n++;
      C.credit += CRATE.FREEZE; C.freezeLeft += CRATE.FREEZE;
      if (!quiet) race.events.push({ type: 'crate', kart: C.kart, i, n: C.n, total: C.total });
      if (C.n >= C.total && !C.all) {
        C.all = true; C.credit += CRATE.ALL_BONUS; C.freezeLeft += CRATE.ALL_BONUS;
        if (!quiet) race.events.push({ type: 'crates_all', kart: C.kart, bonus: CRATE.ALL_BONUS });
      }
      return true;
    },
    time() { const k = C.kart; return k?.finished && isFinite(k.finishTime) ? Math.max(0, k.finishTime - C.credit) : null; },
    clock() { const t = C.time(); return t != null ? t : Math.max(0, Math.max(0, race.t) - C.frozen); },
  };
  race.crates = C;
  if (!kart || !list.length) return C;
  race.addSystem((r, dt) => {
    if (r.crates !== C || r.phase !== 'race') return;
    const k = C.kart;
    if (k.finished) return;
    if (C.freezeLeft > 0) { const d = Math.min(dt, C.freezeLeft); C.freezeLeft -= d; C.frozen += d; }
    if (k.respawnT > 0) return;
    for (const e of C.list) if (!C.got[e.i] && touches(k, e)) C.collect(e.i);
  });
  return C;
}

/* ------------------------------------------------------------------ art (SVG strings: no font, no emoji) */
/** a wooden crate with a blue clock face (menus, HUD counter) */
export const crateSVG = (cls = '') => `<svg class="crsvg ${cls}" viewBox="0 0 64 64"><rect x="5" y="5" width="54" height="54" rx="6" fill="#d98a3a" stroke="#6a3a10" stroke-width="4"/><path d="M5 18h54M5 46h54" stroke="#6a3a10" stroke-width="3"/><path d="M9 9l46 46M55 9L9 55" stroke="#b86a24" stroke-width="5" opacity=".55"/><circle cx="32" cy="32" r="15" fill="#e8f7ff" stroke="#2f8fe0" stroke-width="4.5"/><path d="M32 32V22M32 32l7 4" stroke="#163a6a" stroke-width="4" stroke-linecap="round"/></svg>`;
/** the freeze clock (callout + HUD) */
export const clockSVG = (cls = '') => `<svg class="clsvg ${cls}" viewBox="0 0 64 64"><circle cx="32" cy="35" r="24" fill="#e8f7ff" stroke="#2fa8ff" stroke-width="6"/><path d="M25 6h14M32 6v7M50 15l4-4M14 15l-4-4" stroke="#bfe8ff" stroke-width="5" stroke-linecap="round"/><path d="M32 35V20M32 35l9 6" stroke="#163a6a" stroke-width="5" stroke-linecap="round"/><path d="M14 52l-6 6M50 52l6 6M32 61v-4" stroke="#bfe8ff" stroke-width="3" stroke-linecap="round" opacity=".8"/></svg>`;
const MEDAL_COL = { bronze: ['#e59a5a', '#a8642a', '#5a3010'], gold: ['#ffe066', '#e2a91e', '#7a5200'], plat: ['#f4fbff', '#9fd8ff', '#2f5a8a'] };
/** a medal disc on a ribbon: 'bronze' | 'gold' | 'plat' (null = an empty dashed slot) */
export function medalSVG(m, cls = '') {
  if (!m) return `<svg class="mdsvg none ${cls}" viewBox="0 0 64 64"><circle cx="32" cy="38" r="20" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.5)" stroke-width="3" stroke-dasharray="6 5"/></svg>`;
  const [a, b, c] = MEDAL_COL[m] || MEDAL_COL.bronze, n = MEDAL_RANK[m] || 1;
  const stars = [...Array(n)].map((_, j) => { const x = 32 + (j - (n - 1) / 2) * 11; return `<path d="M${x} ${31}l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4 5.7-.8z" fill="${c}" opacity=".85"/>`; }).join('');
  return `<svg class="mdsvg ${m} ${cls}" viewBox="0 0 64 64"><path d="M18 2h12l6 16H24zM34 2h12l-6 16H28z" fill="${m === 'plat' ? '#4ec5f1' : m === 'gold' ? '#ff4f8a' : '#7ed957'}" stroke="#0b1020" stroke-width="2"/><circle cx="32" cy="40" r="21" fill="${b}" stroke="${c}" stroke-width="3"/><circle cx="32" cy="40" r="15.5" fill="${a}"/><path d="M20 33a14 14 0 0 1 16-8" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>${stars}</svg>`;
}
/** King Dad's crown (the beaten-King-Dad badge) */
export const crownSVG = (cls = '', on = true) => `<svg class="cwsvg ${on ? 'on' : 'off'} ${cls}" viewBox="0 0 64 64"><path d="M6 22l13 12 13-22 13 22 13-12-5 30H11z" fill="${on ? '#ffd23f' : 'rgba(255,255,255,.12)'}" stroke="${on ? '#7a5200' : 'rgba(255,255,255,.55)'}" stroke-width="3.5" stroke-linejoin="round"/>${on ? '<circle cx="32" cy="41" r="4.5" fill="#ff4f8a"/><circle cx="19" cy="44" r="3" fill="#4ec5f1"/><circle cx="45" cy="44" r="3" fill="#7ed957"/><path d="M11 52h42v6H11z" fill="#e2a91e" stroke="#7a5200" stroke-width="3"/>' : ''}</svg>`;
