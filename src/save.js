// save.js — the one localStorage save (UI agent owns). Every storage access is wrapped: a private
// window, blocked storage or a full quota must never break the game — it just forgets.
//
//   localStorage['otrSave'] = {
//     v: 1,
//     unlocked: { star: false, paint: false },   // secret tracks by id; paint = the gold/rainbow kart paints (C-T-R on every track)
//     cupWins: { easy: 0, medium: 0, hard: 0 },   // Orion Cup wins per difficulty
//     best: { <trackId>: { lap: s, race: s, racer } },   // Time Trial + every race count
//     shortcuts: { <trackId>: [branchId, …] },          // branches the player has driven (minimap shows them)
//     letters: { <trackId>: true },                     // C-T-R: all three letters collected in one finished race
//     relic: { <trackId>: { medal: 'bronze'|'gold'|'plat', time: s } },   // Time Crates: best medal + best relic time
//     dad: { <trackId>: s },                            // King Dad's ghost beaten (your race time that did it)
//     settings: { master, music, sfx (0..1), autoAccel: 'easy'|'on'|'off', kidAssist: bool,
//                 hd: bool, difficulty: 'easy'|'medium'|'hard', quality: 'auto'|'high'|'low',
//                 mpAuto: [p1, p2], mpHelper: [p1, p2] (2 PLAYERS join screen, per player; absent until toggled),
//                 paint: 'std'|'gold'|'rainbow' (the player's kart, once unlocked),
//                 ttCrates: bool (Time Trial: Time Crates on), ttDad: bool (Time Trial: race King Dad's ghost) },
//     lastRacer, lastTrack,
//   }
//   localStorage['otrGhost:<trackId>'] = { v:1, racer, time, hz, d: [x,y,z,yaw, x,y,z,yaw, …] (dm / mrad ints) }
//
// Pure-ish: no DOM besides localStorage, importable in node (falls back to an in-memory object).

const KEY = 'otrSave';
const GHOST = id => 'otrGhost:' + id;

export const DEFAULTS = () => ({
  v: 1,
  unlocked: { star: false, paint: false },
  cupWins: { easy: 0, medium: 0, hard: 0 },
  best: {},
  shortcuts: {},
  letters: {},
  relic: {}, dad: {},
  settings: { master: 0.9, music: 0.7, sfx: 1, autoAccel: 'easy', kidAssist: true, hd: true, hdDefaultV: 1, difficulty: 'easy', quality: 'auto', paint: 'std', ttCrates: false, ttDad: true },
  lastRacer: 'orion', lastTrack: null,
});

const mem = new Map();
const store = {
  get(k) { try { return globalThis.localStorage ? localStorage.getItem(k) : (mem.get(k) ?? null); } catch { return mem.get(k) ?? null; } },
  set(k, v) { try { if (globalThis.localStorage) localStorage.setItem(k, v); else mem.set(k, v); return true; } catch { mem.set(k, v); return false; } },
  del(k) { try { if (globalThis.localStorage) localStorage.removeItem(k); } catch { /* ignore */ } mem.delete(k); },
};

let data = null;

function merge(base, over) {
  if (!over || typeof over !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in over)) continue;
    const b = base[k], o = over[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) base[k] = merge(b, o);
    else if (typeof o === typeof b || b == null) base[k] = o;
  }
  // keep extra keys (best times per track, unlocked ids we don't know about yet)
  for (const k of Object.keys(over)) if (!(k in base)) base[k] = over[k];
  return base;
}

/** The live save object (loaded once). Mutate through the helpers below, or mutate + save(). */
export function load() {
  if (data) return data;
  data = DEFAULTS();
  try {
    const raw = store.get(KEY);
    if (raw) {
      const stored = JSON.parse(raw);
      data = merge(DEFAULTS(), stored);
      // 2026-09-25: FANCY RACERS became the default (switching it on later hitches while the GLBs load).
      // One-time flip for saves written while the default was off. Read the flag off the RAW stored object —
      // after merge() the defaults would make it look already migrated.
      if (!stored.settings || stored.settings.hdDefaultV !== 1) { data.settings.hd = true; data.settings.hdDefaultV = 1; save(); }
    }
  } catch (e) { console.warn('[save] unreadable save, starting fresh', e); }
  return data;
}
export function save() { try { store.set(KEY, JSON.stringify(load())); } catch (e) { console.warn('[save] could not save', e); } }
export const get = () => load();
export const settings = () => load().settings;
export function setSetting(k, v) { load().settings[k] = v; save(); }

export const isUnlocked = id => !!load().unlocked[id];
export function unlock(id) { const d = load(); const was = !!d.unlocked[id]; d.unlocked[id] = true; save(); return !was; }
export function addCupWin(diff) { const d = load(); d.cupWins[diff] = (d.cupWins[diff] || 0) + 1; save(); }
export const cupWins = () => { const c = load().cupWins; return (c.easy || 0) + (c.medium || 0) + (c.hard || 0); };

/** Record a finished race for the player. Returns { newLap, newRace, prev } (prev = old best). */
export function recordRace(trackId, { time, lapTimes = [], racer } = {}) {
  const d = load();
  const prev = { ...(d.best[trackId] || {}) };
  const b = d.best[trackId] || (d.best[trackId] = {});
  const lap = lapTimes.length ? Math.min(...lapTimes) : null;
  let newLap = false, newRace = false;
  if (lap && isFinite(lap) && (!b.lap || lap < b.lap)) { b.lap = lap; newLap = true; }
  if (time && isFinite(time) && (!b.race || time < b.race)) { b.race = time; b.racer = racer; newRace = true; }
  save();
  return { newLap, newRace, prev };
}
export const best = trackId => load().best[trackId] || {};

/* ------------------------------------------------------------------ shortcuts (track branches) */
/** The branch ids the player has driven on this track (a Set; empty if none / unreadable). */
export function shortcutsSeen(trackId) {
  try { const a = load().shortcuts?.[trackId]; return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
}
/** Remember a driven branch. Returns true the first time (the HUD's "SHORTCUT!" callout). */
export function markShortcut(trackId, branchId) {
  try {
    const d = load(), sc = d.shortcuts && typeof d.shortcuts === 'object' ? d.shortcuts : (d.shortcuts = {});
    const a = Array.isArray(sc[trackId]) ? sc[trackId] : (sc[trackId] = []);
    if (a.includes(branchId)) return false;
    a.push(branchId); save(); return true;
  } catch (e) { console.warn('[save] shortcut not saved', e); return false; }
}

/* ------------------------------------------------------------------ C-T-R letters */
// URL ?ctr=all | ?ctr=<id,id…> fakes completed tracks (and, for all, the paint unlock) for screenshots. URL-only:
// it is read here, never written to the save.
const CTR_Q = (() => { try { return new URLSearchParams(globalThis.location?.search || '').get('ctr'); } catch { return null; } })();
const ctrFake = id => !!CTR_Q && (CTR_Q === 'all' || CTR_Q.split(',').includes(id));
/** Has the player collected all three letters on this track in one race? */
export function lettersDone(trackId) {
  if (ctrFake(trackId)) return true;
  try { return !!load().letters?.[trackId]; } catch { return false; }
}
/** Record a C-T-R on this track. Returns true the first time. */
export function markLetters(trackId) {
  try {
    const d = load(), l = d.letters && typeof d.letters === 'object' ? d.letters : (d.letters = {});
    if (l[trackId]) return false;
    l[trackId] = true; save(); return true;
  } catch (e) { console.warn('[save] letters not saved', e); return false; }
}
/** the gold / rainbow kart paints: unlocked once every track has its C-T-R (menu.js unlocks 'paint') */
export const paintUnlocked = () => CTR_Q === 'all' || isUnlocked('paint');

/* ------------------------------------------------------------------ Time Trial extras: Time Crates medals, King Dad */
// URL ?medals=plat|gold|bronze (every track) or ?medals=<id>:<medal>,… and ?crowns=all|<id,id…> fake them for screenshots.
// URL-only: read here, never written to the save.
const QS = (() => { try { return new URLSearchParams(globalThis.location?.search || ''); } catch { return new URLSearchParams(''); } })();
const MEDAL_Q = QS.get('medals'), CROWN_Q = QS.get('crowns');
const RANK = { bronze: 1, gold: 2, plat: 3 };
function medalFake(id) {
  if (!MEDAL_Q) return null;
  if (RANK[MEDAL_Q]) return MEDAL_Q;
  const hit = MEDAL_Q.split(',').map(x => x.split(':')).find(([t]) => t === id);
  return hit && RANK[hit[1]] ? hit[1] : null;
}
/** best Time Crates result on this track: { medal, time } (or {}) */
export function relicBest(trackId) {
  const f = medalFake(trackId); if (f) return { medal: f, time: null, fake: true };
  try { const r = load().relic?.[trackId]; return r && typeof r === 'object' ? r : {}; } catch { return {}; }
}
/** Record a finished Time Crates race. Returns { newMedal (a better medal than before), newTime, prev }. */
export function recordRelic(trackId, time, medal) {
  try {
    const d = load(), rl = d.relic && typeof d.relic === 'object' ? d.relic : (d.relic = {});
    const prev = { ...(rl[trackId] || {}) }, r = rl[trackId] || (rl[trackId] = {});
    const newMedal = (RANK[medal] || 0) > (RANK[r.medal] || 0), newTime = isFinite(time) && (!r.time || time < r.time);
    if (newMedal) r.medal = medal;
    if (newTime) r.time = time;
    save();
    return { newMedal, newTime, prev };
  } catch (e) { console.warn('[save] relic not saved', e); return { newMedal: false, newTime: false, prev: {} }; }
}
/** has the player beaten King Dad's ghost on this track? */
export function dadBeaten(trackId) {
  if (CROWN_Q && (CROWN_Q === 'all' || CROWN_Q.split(',').includes(trackId))) return true;
  try { return !!load().dad?.[trackId]; } catch { return false; }
}
/** Record a King Dad win. Returns true the first time on this track. */
export function markDad(trackId, time) {
  try {
    const d = load(), m = d.dad && typeof d.dad === 'object' ? d.dad : (d.dad = {});
    const fresh = !m[trackId];
    if (fresh || time < m[trackId]) { m[trackId] = time; save(); }
    return fresh;
  } catch (e) { console.warn('[save] King Dad win not saved', e); return false; }
}

/* ------------------------------------------------------------------ ghosts (Time Trial) */
// Positions quantised: x,y,z in decimetres, yaw in milliradians → ~20 KB for a 3-lap race at 10 Hz.
export function saveGhost(trackId, g) {
  try {
    const d = [];
    for (const s of g.samples) d.push(Math.round(s[0] * 10), Math.round(s[1] * 10), Math.round(s[2] * 10), Math.round(s[3] * 1000));
    return store.set(GHOST(trackId), JSON.stringify({ v: 1, racer: g.racer, time: g.time, hz: g.hz, d }));
  } catch (e) { console.warn('[save] ghost not saved', e); return false; }
}
export function loadGhost(trackId) {
  try {
    const raw = store.get(GHOST(trackId)); if (!raw) return null;
    const j = JSON.parse(raw); if (!j || j.v !== 1 || !Array.isArray(j.d)) return null;
    const samples = [];
    for (let i = 0; i + 3 < j.d.length; i += 4) samples.push([j.d[i] / 10, j.d[i + 1] / 10, j.d[i + 2] / 10, j.d[i + 3] / 1000]);
    return { racer: j.racer, time: j.time, hz: j.hz, samples };
  } catch { return null; }
}

/** Tests / a "reset save" button. */
export function reset() { data = DEFAULTS(); store.del(KEY); save(); }
