// menu.js — every screen that isn't the race: title, main menu, character select, track select,
// results, Orion Cup standings + podium + unlock, pause, settings, controls help. UI agent owns.
//
// main.js calls initMenu(api, { skip }) once at boot (api = G, Q, scene, renderer, audio, hud, In, R,
// loadTrack, startRace, endRace, setState, onState, advance). This module never imports main.js (no
// import cycle); it drives the game only through that api and main's onState() states:
//   title (every menu screen) → countdown → race → finished → results.
// Screens are DOM in #ui (CSS in ui.css). One small three.js "stage" renderer (its own canvas) draws
// the character-select turntable, the podium and the title fallback line-up.
//
// Input: menus read the keyboard (keydown) and the Gamepad API themselves, with their own edge
// detection — input.js's `confirm` merges A/B/Enter/Space, and a menu needs B = back. Touch/mouse
// = tap. Every focusable element has [data-nav]; arrows move spatially between them.
//
// URL: ?screen=title|menu|select|tracks|results|standings|podium|unlock|pause|settings|controls|join
// jumps straight to a screen (screenshots). ?skip=1 etc. still go straight into a race. &unlock=paint shows the
// kart-paint unlock; &ctr=all fakes every track's O-T-R (badges, paints), &ctrgot=1 a race with all three (save.js, main.js).
//
// O-T-R letters (DESIGN.md "Modes and UI"): G.letters is on for 1P Quick Race and Time Trial. A finished race with
// all three → save.js markLetters (the gold O-T-R badge on that track's card) and a results-screen O-T-R badge +
// fanfare; the last track's → the kart paints unlock (unlock screen), picked with the swatches on the racer screen.
//
// TIME TRIAL EXTRAS (DESIGN.md "Modes and UI" → Time Trial extras): two chips on the Time Trial tracks screen (no main-menu
// change). CRATES (crates.js) → a relic race: Time Crates on the track freeze the clock, the result is a BRONZE / GOLD /
// PLATINUM medal (save.js recordRelic, shown on the track cards). KING DAD → his gold ghost (assets/ghosts/<id>.json,
// fetched by launch()) races you in a plain Time Trial; beat him → "YOU BEAT KING DAD!" + a crown on the card
// (save.js markDad). Settings ttCrates / ttDad remember the chips (King Dad defaults ON; he sits out a crate race).
// URL (never saved): &crates=1|0, &dad=1|0, &medals=plat|gold|bronze|<id:medal,…>, &crowns=all|<ids>.
// 2 PLAYERS (multiplayer agent): main menu → `join` (P2 presses A/Start on another pad or a key on
// the keyboard's right half; per-player AUTO-GO + KID HELPER) → QUICK RACE or ORION CUP → racer
// select for P1, then P2 (P1's racer is taken) → tracks / cup → a split-screen race (main.js). Results,
// cup standings and the podium mark both players with P1 (gold) / P2 (cyan) badges. Time Trial is 1P.
// M.players (1|2), M.racer2, M.devs ([P1, P2] input.js device ids), M.mp = { auto: [b,b], helper: [b,b] }.
//
// ONLINE (online agent): main menu ONLINE (under 2 PLAYERS) → online.js, loaded lazily so a problem
// there can never break the offline game. It builds its screens with this module's framework through
// menuKit(); while an online race is up (api.G.net) the pause menu and the results buttons are its own.
import * as THREE from 'three';
import * as S from './save.js';
import { portraitURL, racerName, racerColor, clock, ordSuffix, racersReady, PN_COL } from './hud.js';
import { TRACKS } from './tracks/index.js';
import { ctrSVG } from './letters.js';
import { crateSVG, clockSVG, medalSVG, crownSVG, medalFor, MEDAL_RANK } from './crates.js';

let HDM = null;
const hdp = import('./hdracers.js').then(m => { HDM = m; }).catch(() => { /* optional */ });

export const CUP_ORDER = ['beach', 'ice', 'volcano', 'castle'];
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const DIFFS = ['easy', 'medium', 'hard'];
const PAINTS = ['std', 'gold', 'rainbow'];        // racers.js PAINTS (the kart paints the O-T-R letters unlock)
const DIFF_LABEL = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' };
const isSecret = t => !!t.secret || t.id === 'star';
const trackDef = id => TRACKS.find(t => t.id === id);
const THEME_COL = { beach: ['#36c2f0', '#ffd98a'], ice: ['#bfe9ff', '#ff9ed8'], volcano: ['#ff6a2a', '#5a1a10'], castle: ['#9b7bd8', '#3a2f6a'], star: ['#2a1a6a', '#ff6fff'], jungle: ['#5cc850', '#1f5a2a'], bedroom: ['#ff9a3a', '#2a2f6a'] };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cheers = ["You're awesome!", 'Great racing!', 'What a driver!', 'Super zooming!', 'Brilliant driving!', 'You did it!'];
const pick = a => a[(Math.random() * a.length) | 0];

/* ------------------------------------------------------------------ SVG pictures (emoji don't render everywhere) */
const FACE = {
  easy: `<svg viewBox="0 0 64 64" class="face"><circle cx="32" cy="34" r="26" fill="#6ff08f" stroke="#1d5a2c" stroke-width="4"/><circle cx="23" cy="29" r="4" fill="#1d3a24"/><circle cx="41" cy="29" r="4" fill="#1d3a24"/><path d="M19 40q13 12 26 0" fill="none" stroke="#1d3a24" stroke-width="4.5" stroke-linecap="round"/><circle cx="16" cy="39" r="4" fill="#ff9aa8" opacity=".7"/><circle cx="48" cy="39" r="4" fill="#ff9aa8" opacity=".7"/></svg>`,
  medium: `<svg viewBox="0 0 64 64" class="face"><circle cx="32" cy="34" r="26" fill="#ffd23f" stroke="#7a5200" stroke-width="4"/><path d="M12 27h40v4q-2 9-10 9t-9-8h-2q-1 8-9 8t-10-9z" fill="#1b1b2a"/><path d="M17 30l6-2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M36 30l6-2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M22 47q10 5 21-3" fill="none" stroke="#3a2600" stroke-width="4.5" stroke-linecap="round"/></svg>`,
  hard: `<svg viewBox="0 0 64 64" class="face"><path d="M20 16q-2-10 6-14 0 7 6 8 1-7 8-9-2 8 4 12 3-5 6-4-2 6 0 10z" fill="#ffb02e" stroke="#b33a00" stroke-width="2.5"/><circle cx="32" cy="36" r="24" fill="#ff5d4a" stroke="#6a1200" stroke-width="4"/><path d="M17 26l11 5M47 26l-11 5" stroke="#3a0800" stroke-width="4.5" stroke-linecap="round"/><circle cx="24" cy="35" r="3.6" fill="#3a0800"/><circle cx="40" cy="35" r="3.6" fill="#3a0800"/><path d="M20 44q12 10 24 0z" fill="#fff" stroke="#3a0800" stroke-width="3.5" stroke-linejoin="round"/></svg>`,
};
const ICON = {
  autogo: `<svg viewBox="0 0 64 64"><path d="M4 26h14M8 34h12M4 42h14" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M22 40l4-13q1-4 5-4h14q4 0 6 4l6 9v6q0 3-3 3H25q-4 0-3-5z" fill="#4ec5f1" stroke="#15506a" stroke-width="3.5"/><circle cx="31" cy="46" r="6" fill="#1b1b2a" stroke="#fff" stroke-width="2.5"/><circle cx="51" cy="46" r="6" fill="#1b1b2a" stroke="#fff" stroke-width="2.5"/></svg>`,
  flag: `<svg viewBox="0 0 64 64"><path d="M14 58V6" stroke="#fff6e0" stroke-width="5" stroke-linecap="round"/><path d="M16 8h38v28H16z" fill="#fff"/><path d="M16 8h9.5v7H16zM35 8h9.5v7H35zM25.5 15H35v7h-9.5zM44.5 15H54v7h-9.5zM16 22h9.5v7H16zM35 22h9.5v7H35zM25.5 29H35v7h-9.5zM44.5 29H54v7h-9.5z" fill="#1b1b2a"/></svg>`,
  cup: `<svg viewBox="0 0 64 64"><path d="M18 6h28v14a14 14 0 0 1-28 0z" fill="#ffd23f" stroke="#8a5a00" stroke-width="3"/><path d="M18 11H8q0 13 12 14M46 11h10q0 13-12 14" fill="none" stroke="#ffd23f" stroke-width="4.5"/><path d="M28 33h8v10h-8z" fill="#e2a91e"/><path d="M18 45h28l3 11H15z" fill="#ffd23f" stroke="#8a5a00" stroke-width="3"/><path d="M32 11l2.4 5 5.4.6-4 3.7 1.1 5.3L32 23l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" fill="#fff6c0"/></svg>`,
  clock: `<svg viewBox="0 0 64 64"><circle cx="32" cy="36" r="23" fill="#fff" stroke="#4ec5f1" stroke-width="6"/><path d="M26 6h12M32 6v7M50 15l4-4" stroke="#fff6e0" stroke-width="5" stroke-linecap="round"/><path d="M32 36V21M32 36l9 6" stroke="#1b1b2a" stroke-width="5" stroke-linecap="round"/></svg>`,
  gear: `<svg viewBox="0 0 64 64"><path d="M27 4h10l1.6 7.6 5.4 2.3 6.5-4.3 7 7-4.3 6.5 2.3 5.4L63 30v10l-7.6 1.6-2.3 5.4 4.3 6.5-7 7-6.5-4.3-5.4 2.3L37 66H27l-1.6-7.6-5.4-2.3-6.5 4.3-7-7 4.3-6.5-2.3-5.4L1 40V30l7.6-1.6 2.3-5.4-4.3-6.5 7-7 6.5 4.3 5.4-2.3z" transform="translate(0 -3)" fill="#b7c4ea" stroke="#3d4d8f" stroke-width="3"/><circle cx="32" cy="32" r="10" fill="#232e5c"/></svg>`,
  lock: `<svg viewBox="0 0 64 64"><path d="M20 28v-8a12 12 0 0 1 24 0v8" fill="none" stroke="#dce6ff" stroke-width="7"/><rect x="12" y="27" width="40" height="31" rx="7" fill="#ffd23f" stroke="#8a5a00" stroke-width="3"/><circle cx="32" cy="40" r="4.5" fill="#5a3a00"/><path d="M32 42v8" stroke="#5a3a00" stroke-width="4.5" stroke-linecap="round"/></svg>`,
  ghost: `<svg viewBox="0 0 64 64"><path d="M12 58V30a20 20 0 0 1 40 0v28l-7-6-6 6-7-6-7 6-6-6z" fill="#dff4ff" opacity=".9"/><circle cx="25" cy="30" r="4" fill="#233"/><circle cx="39" cy="30" r="4" fill="#233"/></svg>`,
  globe: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#4ec5f1" stroke="#15506a" stroke-width="4"/><path d="M14 22q7 3 9 10t-3 12q-3 3-1 7M34 7q-4 6 1 10t10 1q6-2 9 4M40 57q-2-8 4-12t9-10" fill="none" stroke="#7ed957" stroke-width="7" stroke-linecap="round"/><path d="M6 32h52M32 6q-13 12-13 26t13 26M32 6q13 12 13 26T32 58" fill="none" stroke="#e8f8ff" stroke-width="2" opacity=".55"/><circle cx="32" cy="32" r="26" fill="none" stroke="#15506a" stroke-width="4"/></svg>`,
  two: `<svg viewBox="0 0 64 64"><rect x="3" y="12" width="32" height="21" rx="10.5" fill="#ffd23f" stroke="#7a5200" stroke-width="3"/><path d="M10 22.5h8M14 18.5v8" stroke="#7a5200" stroke-width="3" stroke-linecap="round"/><circle cx="26" cy="20" r="2.4" fill="#7a5200"/><circle cx="29.5" cy="25.5" r="2.4" fill="#7a5200"/><rect x="29" y="31" width="32" height="21" rx="10.5" fill="#4ec5f1" stroke="#15506a" stroke-width="3"/><path d="M36 41.5h8M40 37.5v8" stroke="#15506a" stroke-width="3" stroke-linecap="round"/><circle cx="52" cy="39" r="2.4" fill="#15506a"/><circle cx="55.5" cy="44.5" r="2.4" fill="#15506a"/></svg>`,
  pad: c => `<svg viewBox="0 0 64 40"><rect x="2" y="4" width="60" height="32" rx="16" fill="${c}" stroke="#0b1020" stroke-width="3"/><path d="M13 20h12M19 14v12" stroke="#0b1020" stroke-width="4" stroke-linecap="round"/><circle cx="44" cy="16" r="3.4" fill="#0b1020"/><circle cx="51" cy="23" r="3.4" fill="#0b1020"/></svg>`,
  kb: (c, half) => `<svg viewBox="0 0 64 40"><rect x="2" y="6" width="60" height="28" rx="5" fill="#232e5c" stroke="${c}" stroke-width="3"/>${[0, 1, 2].map(r => [0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="${7 + i * 7.3}" y="${11 + r * 7}" width="5.3" height="5" rx="1" fill="${(half === 'L' && i < 3) || (half === 'R' && i > 3) || !half ? c : '#556'}"/>`).join('')).join('')}</svg>`,
};
// gamepad button glyph / keyboard key / touch glyph for the controls screen
const PAD = (t, cls = '') => `<span class="pad ${cls}">${t}</span>`;
const KEY = t => `<kbd>${t}</kbd>`;
const TCH = t => `<span class="tch">${t}</span>`;

/* ------------------------------------------------------------------ module state */
let api = null, root = null, cur = null;
const M = {
  screen: null, mode: 'quick', diff: 'easy', racer: 'orion', track: 'beach',
  cup: null, lastResults: null, resultsShown: false, finishTimer: 0, ghost: null, rec: null, record: null,
  focusMem: {}, pauseFrom: null, settingsFrom: 'menu', pendingUnlock: false,
  players: 1, racer2: null, devs: ['kb', null], mp: { auto: [true, false], helper: [true, false] },
  stagePaint: null, ctr: null,     // O-T-R: the turntable's kart paint (racer screen / unlock), this race's letters result
  dad: null, relic: null, dadRes: null,   // TT extras: King Dad's ghost in the scene, this race's Time Crates result, the King Dad result
};
const dadCache = new Map();         // trackId → King Dad's decoded ghost (or null: missing)
const two = () => M.players === 2 && M.mode !== 'tt';

/* ================================================================== stage (3D preview renderer) */
const stage = (() => {
  let r = null, scene, cam, canvas, mode = null, t = 0, actors = [], extra = null, w = 0, h = 0, hopT = 2.2;
  const mats = [];
  function init() {
    canvas = document.createElement('canvas'); canvas.className = 'stage-cv';
    r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    r.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xe6f2ff, 0x806a58, 1.5));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(3, 6, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0xa8d0ff, 1.6); rim.position.set(-4, 3, -4); scene.add(rim);
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  }
  function clear() {
    for (const a of actors) { scene.remove(a.root); try { api.R.disposeTree?.(a.root); } catch { /* shared mats */ } }
    actors = [];
    if (extra) { scene.remove(extra); extra.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } }); extra = null; }
    for (const m of mats.splice(0)) { m.map?.dispose(); m.dispose(); }
  }
  function actor(id, x = 0, y = 0, z = 0, ry = 0, extraS = {}) {
    let b = null;
    try { b = api.R.buildRacer(id, { hd: api.G.hd !== false, paint: M.stagePaint || null }); } catch (e) { console.warn('[menu] buildRacer', id, e); }
    if (!b) return null;
    b.root.position.set(x, y, z); b.root.rotation.y = ry;
    scene.add(b.root);
    const a = { id, root: b.root, rig: b.rig, y0: y, phase: Math.random() * 6, s: { speed: 0, maxSpeed: 22, steer: 0, throttle: 0, drift: 0, driftAngle: 0, charge: 0, boostT: 0, air: false, airT: 0, landT: 9, hitT: 0, hitKind: null, spinT: 0, cheer: false, sad: false, t: 0, ...extraS } };
    actors.push(a);
    return a;
  }
  const mat = (o) => { const m = new THREE.MeshStandardMaterial(o); mats.push(m); return m; };
  function numTex(n, bg) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
    g.font = '900 96px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeText(n, 64, 70); g.fillStyle = '#fff'; g.fillText(n, 64, 70);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  }
  function turntable(rad = 1.9, col = 0x3d4d8f) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.04, 0.22, 48), mat({ color: col, roughness: .5, metalness: .2 }));
    top.position.y = -0.11; g.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.06, 8, 64), mat({ color: 0xffd23f, emissive: 0x6a4a00, roughness: .3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.0; g.add(ring);
    return g;
  }
  function trophy() {
    const g = new THREE.Group();
    const gold = mat({ color: 0xffc83a, metalness: .35, roughness: .3, emissive: 0x7a5200, emissiveIntensity: .7 });   // qa: .85 metal with no env map rendered dark brown
    const pts = [[0, 0], [.42, 0], [.42, .1], [.16, .16], [.12, .42], [.1, .55], [.2, .62], [.46, .84], [.56, 1.25], [.52, 1.3], [0, 1.3]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gold));
    for (const s of [-1, 1]) { const hdl = new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 8, 20, Math.PI * 1.2), gold); hdl.position.set(s * .56, 1.02, 0); hdl.rotation.z = s > 0 ? -Math.PI * .6 : Math.PI * 1.6; g.add(hdl); }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.16, 0), mat({ color: 0xffffff, emissive: 0xfff2a0, emissiveIntensity: 1 }));
    star.position.y = 1.5; star.name = 'tstar'; g.add(star);
    return g;
  }
  return {
    get canvas() { return canvas; },
    mount(slot) { if (!r) init(); if (slot && canvas.parentElement !== slot) slot.appendChild(canvas); },
    one(id) {
      if (!r) init();
      clear(); mode = 'one'; hopT = 2.2;
      extra = new THREE.Group(); extra.add(turntable()); scene.add(extra);
      actor(id, 0, 0, 0, 0.5);
      cam.fov = 30; cam.position.set(0, 1.9, 5.4); cam.lookAt(0, 0.7, 0); cam.userData.look = [0, 0.7, 0];
    },
    cheer() { const a = actors[0]; if (a) { a.cheerT = 2.4; } },
    podium(order, playerId) {   // playerId: the player's racer (2P: an array of both) — they always cheer
      const isP = id => Array.isArray(playerId) ? playerId.includes(id) : id === playerId;
      if (!r) init();
      clear(); mode = 'podium';
      extra = new THREE.Group(); scene.add(extra);
      const ground = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.2, 48), mat({ color: 0x3d4d8f, roughness: .8 }));
      ground.position.y = -0.1; extra.add(ground);
      const spots = [[0, 1.5, 0xffd23f, '1'], [-2.5, 1.0, 0xcfd8ea, '2'], [2.5, 0.6, 0xff9d4a, '3']];
      spots.forEach(([x, hgt, col, n], i) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.3, hgt, 2.3), [mat({ color: col, roughness: .45 }), mat({ color: col, roughness: .45 }), mat({ color: col, roughness: .45 }), mat({ color: col, roughness: .45 }), mat({ map: numTex(n, '#' + new THREE.Color(col).getHexString()), roughness: .5 }), mat({ color: col, roughness: .45 })]);
        box.position.set(x, hgt / 2, 0); extra.add(box);
        if (order[i]) actor(order[i], x, hgt, 0, 0, { cheer: true });
      });
      const tr = trophy(); tr.position.set(0, 3.9, 0.2); tr.name = 'trophy'; extra.add(tr);
      // everyone else on the floor either side — the player always cheers, never sulks
      const rest = order.slice(3);
      rest.forEach((id, i) => {
        const side = i % 2 ? 1 : -1, k = (i >> 1);
        const x = side * (4.9 + k * 1.9), z = 0.9 + k * 0.5;
        actor(id, x, 0, z, -side * 0.45, { cheer: isP(id), sad: !isP(id) && i >= 3 });
      });
      cam.fov = 38; cam.position.set(0, 3.4, 14); cam.lookAt(0, 2.3, 0); cam.userData.look = [0, 2.3, 0];
    },
    lineup(ids) {
      if (!r) init();
      clear(); mode = 'lineup';
      ids.forEach((id, i) => actor(id, (i - (ids.length - 1) / 2) * 1.9, 0, -Math.abs(i - (ids.length - 1) / 2) * .35, 0.25 - i * 0.07));
      cam.fov = 32; cam.position.set(0, 2.4, 15); cam.lookAt(0, 0.8, 0); cam.userData.look = [0, 0.8, 0];
    },
    clear() { clear(); mode = null; },
    render(dt) {
      if (!r || !canvas.isConnected || !mode) return;
      const pw = canvas.clientWidth | 0, ph = canvas.clientHeight | 0;
      if (!pw || !ph) return;
      if (pw !== w || ph !== h) { w = pw; h = ph; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      t += dt;
      if (mode === 'one') {
        const a = actors[0];
        if (extra) extra.rotation.y = 0;
        if (a) {
          a.root.rotation.y = 0.5 + Math.sin(t * 0.6) * 0.75;
          hopT -= dt;
          const s = a.s; s.t = t; s.steer = Math.sin(t * 1.7) * 0.5; s.throttle = 0.5 + 0.5 * Math.sin(t * 3.1);
          a.cheerT = Math.max(0, (a.cheerT || 0) - dt); s.cheer = a.cheerT > 0;
          if (hopT < 0 && !s.cheer) { hopT = 2.6; a.hop = 0; }
          if (a.hop != null) { a.hop += dt; const u = a.hop / 0.42; s.air = u < 1; a.root.position.y = u < 1 ? Math.sin(u * Math.PI) * 0.45 : 0; if (u >= 1) { a.hop = null; s.landT = 0; } }
          s.landT += dt;
        }
      } else if (mode === 'podium') {
        const tr = extra?.getObjectByName('trophy');
        if (tr) { tr.rotation.y = t * 1.2; tr.position.y = 3.9 + Math.sin(t * 2) * 0.12; }
        cam.position.x = Math.sin(t * 0.25) * 2.2; cam.lookAt(...cam.userData.look);
      } else if (mode === 'lineup') {
        actors.forEach((a, i) => { a.root.position.y = Math.max(0, Math.sin(t * 4 + i * 0.9)) * 0.25; a.s.air = a.root.position.y > 0.02; });
      }
      for (const a of actors) {
        a.s.t = t + a.phase;
        if (mode !== 'one') { a.s.steer = Math.sin(t * 1.3 + a.phase) * 0.3; a.s.throttle = 0.5; }
        try { api.R.animateRacer?.(a.rig, a.s, dt); } catch { /* keep the menu alive */ }
      }
      r.render(scene, cam);
    },
  };
})();

/* ================================================================== confetti (2D overlay) */
const confetti = (() => {
  let cv = null, g = null, parts = [], rainT = 0;
  const COLS = ['#ffd23f', '#ff5d73', '#4ec5f1', '#6ff08f', '#b54dff', '#ff9d2f', '#ffffff'];
  function ensure() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'confetti'; document.body.appendChild(cv); g = cv.getContext('2d');
  }
  function spawn(x, y, vx, vy) { parts.push({ x, y, vx, vy, r: Math.random() * 6, vr: (Math.random() - .5) * 12, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, c: COLS[(Math.random() * COLS.length) | 0], life: 5 }); }
  return {
    burst(n = 120) { ensure(); const W = innerWidth, H = innerHeight; for (let i = 0; i < n; i++) spawn(W * (0.2 + Math.random() * 0.6), H * 0.35, (Math.random() - .5) * 900, -300 - Math.random() * 700); },
    rain(secs = 4) { ensure(); rainT = Math.max(rainT, secs); },
    stop() { rainT = 0; parts = []; if (g) g.clearRect(0, 0, cv.width, cv.height); },
    update(dt) {
      if (!cv) return;
      if (rainT > 0) { rainT -= dt; const W = innerWidth; for (let i = 0; i < 90 * dt; i++) spawn(Math.random() * W, -20, (Math.random() - .5) * 80, 60 + Math.random() * 120); }
      if (!parts.length) { if (cv.width) { cv.width = 0; } return; }
      if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
      g.clearRect(0, 0, cv.width, cv.height);
      const sc = Math.max(0.7, Math.min(innerWidth, innerHeight) / 700);
      parts = parts.filter(p => (p.life -= dt) > 0 && p.y < innerHeight + 40);
      for (const p of parts) {
        p.vy += 520 * dt; p.vx *= 1 - 1.6 * dt; p.vy = Math.min(p.vy, 260); p.x += p.vx * dt + Math.sin(p.r * 2) * 30 * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(sc, Math.abs(Math.cos(p.r * 1.3)) * sc + 0.1);
        g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      }
    },
  };
})();

/* ================================================================== screen framework */
function mount(name, html, opts = {}) {
  unmount(false);
  const el = document.createElement('div');
  el.className = `scr scr-${name} ${opts.cls || ''}`;
  el.innerHTML = html;
  root.appendChild(el);
  root.className = 'on' + (opts.overlay ? ' overlay' : '');
  document.body.classList.add('menu-open');
  api.G.menuCovers = !opts.overlay;
  cur = { name, el, ...opts, focus: null, want: opts.focus };
  M.screen = name;
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]');
    if (d && cur?.adj) { const row = d.closest('[data-nav]'); setFocus(row); cur.adj(row, +d.dataset.d); return; }
    const t = e.target.closest('[data-nav]');
    if (t && el.contains(t)) { setFocus(t, true); activate(t); }
  });
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const t = e.target.closest('[data-nav]'); if (t && t !== cur?.focus) setFocus(t, true, true); });
  opts.onShow?.(el);
  const mem = M.focusMem[name];
  const f = (typeof opts.focus === 'string' ? el.querySelector(opts.focus) : opts.focus) || (mem && el.querySelector(`[data-key="${mem}"]`)) || el.querySelector('[data-nav]');
  if (f) setFocus(f, true);
  if (opts.music !== undefined) api.audio.music(opts.music);
  return el;
}
function unmount(hide = true) {
  if (cur) { cur.onHide?.(); cur.el.remove(); cur = null; }
  if (hide) { root.className = ''; document.body.classList.remove('menu-open'); api.G.menuCovers = false; M.screen = null; }
}
function setFocus(t, silent, byMouse = false) {
  if (!cur || !t) return;
  if (cur.focus === t) return;
  cur.focus?.classList.remove('focus');
  cur.focus = t; t.classList.add('focus');
  if (t.dataset.key) M.focusMem[cur.name] = t.dataset.key;
  if (!silent) sfx('menu_move');
  cur.onFocus?.(t, byMouse);
}
function activate(t) {
  if (!cur || !t) return;
  if (t.classList.contains('locked')) { sfx('menu_back'); t.classList.remove('nope'); void t.offsetWidth; t.classList.add('nope'); return; }
  const fn = cur.acts?.[t.dataset.act];
  if (fn) { if (!t.dataset.quiet) sfx('menu_ok'); fn(t); }
}
function goBack() { if (cur?.back) { sfx('menu_back'); cur.back(); } }
function move(dir) {
  if (!cur) return;
  const f = cur.focus;
  if (f && f.hasAttribute('data-adj') && (dir === 'left' || dir === 'right') && cur.adj) { cur.adj(f, dir === 'left' ? -1 : 1); return; }
  const els = [...cur.el.querySelectorAll('[data-nav]')].filter(e => e.offsetParent !== null);
  if (!els.length) return;
  if (!f) { setFocus(els[0]); return; }
  const a = f.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity;
  for (const e of els) {
    if (e === f) continue;
    const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    const prim = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
    const sec = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    // overlap on the other axis counts as "in line"
    const overl = dir === 'left' || dir === 'right' ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
    if (prim <= 2) continue;
    const sc = prim + (overl > 0 ? 0 : sec * 2.2);
    if (sc < bs) { bs = sc; best = e; }
  }
  if (!best && cur.wrap) {   // wrap vertically in lists
    if (dir === 'down' || dir === 'up') {   // the top (or bottom) row, then the one whose left edge lines up best (Up from QUICK RACE = EASY)
      const cy = e => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; };
      const edge = dir === 'down' ? Math.min(...els.map(cy)) : Math.max(...els.map(cy));
      const row = els.filter(e => Math.abs(cy(e) - edge) < 12);
      const dl = e => Math.abs(e.getBoundingClientRect().left - a.left);
      best = row.reduce((p, q) => dl(q) < dl(p) ? q : p);
    }
  }
  if (best) setFocus(best);
}
const sfx = n => { try { api.audio.play(n); } catch { /* silent */ } };
const vo = n => { try { api.audio.play(n); } catch { /* silent */ } };

/* ================================================================== input */
const pad = { prev: new Set(), rep: 0, repKey: null };
function action(a, repeat = false) {
  if (!cur) {
    // in a race: only pause
    if (a === 'pause' && inRace()) openPause();
    return;
  }
  if (repeat && (a === 'ok' || a === 'back' || a === 'pause')) return;
  if (cur.onAction && cur.onAction(a) === true) return;
  if (a === 'up' || a === 'down' || a === 'left' || a === 'right') move(a);
  else if (a === 'ok') activate(cur.focus);
  else if (a === 'back') goBack();
  else if (a === 'pause') { if (cur.name === 'pause') resume(); else if (cur.name === 'title') cur.acts.start(); }
}
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'ok', Space: 'ok', KeyE: 'ok', NumpadEnter: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'pause' };
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  let a = KEYS[e.code];
  if (!a) return;
  if (!cur) { if (e.code === 'Escape' || e.code === 'KeyP') { if (inRace()) { e.preventDefault(); action('pause'); } } return; }
  if (cur.name === 'title') { e.preventDefault(); if (!e.repeat) cur.acts.start(); return; }
  if (e.code === 'Escape' && cur.name === 'pause') a = 'pause';
  e.preventDefault();
  action(a, e.repeat);
}
function pollPad(dt) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const now = new Set();
  for (const p of pads) {
    const b = i => !!p.buttons[i]?.pressed;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    if (b(12) || ay < -0.55) now.add('up');
    if (b(13) || ay > 0.55) now.add('down');
    if (b(14) || ax < -0.55) now.add('left');
    if (b(15) || ax > 0.55) now.add('right');
    if (b(0)) now.add('ok');
    if (b(1)) now.add('back');
    if (b(9)) now.add('pause');
  }
  for (const a of now) if (!pad.prev.has(a)) {
    if (!cur) { if (a === 'pause') action('pause'); }
    else if (cur.name === 'title' && (a === 'ok' || a === 'pause')) cur.acts.start();
    else action(a);
    if (['up', 'down', 'left', 'right'].includes(a)) { pad.repKey = a; pad.rep = 0.38; }
  }
  if (pad.repKey && now.has(pad.repKey) && cur) { pad.rep -= dt; if (pad.rep <= 0) { pad.rep = 0.13; action(pad.repKey, true); } }
  else if (pad.repKey && !now.has(pad.repKey)) pad.repKey = null;
  pad.prev = now;
}
const inRace = () => !!api.G.race && ['countdown', 'race', 'finished'].includes(api.G.state) && !cur;

/* ================================================================== helpers */
const racers = () => api.R.RACERS || [];
const cupTracks = () => CUP_ORDER.filter(id => trackDef(id));
const unlockedTracks = () => TRACKS.filter(t => !isSecret(t) || S.isUnlocked(t.id));
function trackCard(t, { locked = false, small = false, extraHtml = '' } = {}) {
  const [c1, c2] = THEME_COL[t.theme] || THEME_COL[t.id] || ['#4ec5f1', '#232e5c'];
  const b = S.best(t.id);
  return `<div class="tcard${locked ? ' locked' : ''}${small ? ' small' : ''}" data-nav data-act="track" data-id="${t.id}" data-key="t-${t.id}" style="--c1:${c1};--c2:${c2}">
    <div class="thumb"><img src="assets/ui/track_${t.id}.jpg" alt="" onerror="this.remove()">${locked ? `<div class="lockv">${ICON.lock}</div>` : ''}${!locked && S.lettersDone(t.id) ? `<div class="tctr">${ctrSVG()}</div>` : ''}</div>
    <div class="tname">${locked ? '?????' : esc(t.name)}</div>
    ${locked ? `<div class="tsub">Win the Orion Cup!</div>` : (!small && b.lap ? `<div class="tsub">Best lap ${clock(b.lap)}</div>` : '')}
    ${extraHtml}
  </div>`;
}
/** AUTO-GO in effect for difficulty d (the setting, or a touch screen with no pad, input.js) — the chip's badge */
function autoGoFor(s, d) {
  return s.autoAccel === 'on' || (s.autoAccel === 'easy' && d === 'easy') || !!(api.In?.settings?.touchUI && !api.In?.padIndices?.().length);
}
function applyRaceSettings() {
  const s = S.settings(), G = api.G;
  G.difficulty = M.diff;
  G.racerId = M.racer;
  G.autoAccel = s.autoAccel === 'on' || (s.autoAccel === 'easy' && M.diff === 'easy');
  G.easyBoost = s.kidAssist !== false;   // OFF means off on Easy too (2P already passes explicit booleans)
  G.solo = M.mode === 'tt';
  G.sitOut = M.mode === 'cup' ? M.cup?.sitOut : undefined;   // the cup keeps the same 8 racers all cup
  G.noItems = M.mode === 'tt';
  // Time Trial extras: the CRATES chip (main.js also reads ?crates=) — King Dad sits out a crate race
  G.crates = M.mode === 'tt' && (api.Q.has('crates') ? api.Q.get('crates') === '1' : !!s.ttCrates);
  // O-T-R letters: 1P Quick Race + Time Trial only (never the cup or 2P — main.js also keeps them out of online races)
  G.letters = (M.mode === 'quick' || M.mode === 'tt') && !two();
  G.paint = api.Q.has('paint') ? api.Q.get('paint') : !two() && S.paintUnlocked() ? (s.paint || 'std') : 'std';
  if (M.mode !== 'tt' && !api.Q.has('laps')) G.laps = undefined;
  // 2P: both racers, both devices, per-player AUTO-GO + KID HELPER (join screen)
  G.players = two() ? 2 : 1;
  if (two()) {
    G.racerId2 = M.racer2; G.devs = M.devs.map(d => d || 'auto');
    G.autoAccel = !!M.mp.auto[0];
    G.pcfg = [{ autoAccel: !!M.mp.auto[0], helper: !!M.mp.helper[0] }, { autoAccel: !!M.mp.auto[1], helper: !!M.mp.helper[1] }];
  }
}
async function launch(trackId) {
  M.track = trackId;
  const d = S.get(); d.lastRacer = M.racer; d.lastTrack = trackId; S.save();
  applyRaceSettings();
  const t = trackDef(trackId) || TRACKS[0];
  mount('loading', `<div class="load">
      <div class="lcard">${trackCard(t, { small: false }).replace('data-nav', '')}</div>
      <div class="lget">GET READY!</div><div class="dots"><i></i><i></i><i></i></div></div>`, { cls: 'bg-dark', music: undefined });
  M.resultsShown = false; clearTimeout(M.finishTimer); confetti.stop();
  await new Promise(r => setTimeout(r, 30));       // let the loading card paint
  try {
    if (api.G.race) api.endRace();
    if (!api.G.track || api.G.track.id !== trackId) { await api.loadTrack(trackId); }
    api.G.trackId = trackId;
    if (wantDad()) await loadDad(trackId);       // King Dad's ghost (small JSON) before the warm-up
    await api.startRace();
  } catch (e) {
    console.error('[menu] could not start the race', e);
    showMenu();
  }
}

/* ================================================================== screens */
function showTitle() {
  const touch = document.body.classList.contains('touch');
  const sparks = Array.from({ length: 14 }, (_, i) => `<i class="spark" style="left:${(i * 37) % 100}%;top:${(i * 53) % 70 + 3}%;animation-delay:${(i * 0.37) % 2.4}s"></i>`).join('');
  mount('title', `
    <div class="art"><img src="assets/ui/title.jpg" alt="" id="titleArt"><div class="lines"></div>${sparks}</div>
    <div class="stage-slot" id="titleStage"></div>
    <a class="gamesq" href="https://orion.advicedawg.com/" data-quiet>◀ GAMES</a>
    <div class="tlogo">
      <img src="assets/ui/logo.png" alt="Orion Team Racing" id="titleLogo">
      <h1 class="txtlogo"><span class="o">ORION</span><span class="r">TEAM RACING</span></h1>
    </div>
    <div class="press">${touch ? 'TAP TO START!' : 'PRESS START!'}</div>`, {
    music: 'title', cls: 'title',
    acts: {
      start() {
        if (M.screen !== 'title') return;
        sfx('menu_ok'); vo('vo_title');
        showMenu();
      },
    },
    onShow(el) {
      if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') el.querySelector('.gamesq').href = '../';
      el.querySelector('.gamesq').addEventListener('click', e => e.stopPropagation());
      const logo = el.querySelector('#titleLogo');
      logo.onload = () => el.classList.add('haslogo');
      logo.onerror = () => logo.remove();
      const art = el.querySelector('#titleArt');
      art.onerror = () => { art.remove(); el.classList.add('noart'); stage.mount(el.querySelector('#titleStage')); stage.lineup(racers().map(r => r.id)); };
      el.addEventListener('pointerdown', e => { if (!e.target.closest('.gamesq')) cur?.acts?.start(); });
    },
  });
}

function showMenu(focusKey) {
  api.setState?.('title');
  const s = S.settings();
  M.diff = s.difficulty || 'easy';
  const wins = S.get().cupWins;
  const trophies = DIFFS.filter(d => wins[d] > 0).map(d => `<span class="troph ${d}" title="${d}">${ICON.cup}${wins[d] > 1 ? `<b>${wins[d]}</b>` : ''}</span>`).join('');
  const mem = M.focusMem.menu;
  if (!focusKey && mem?.startsWith('d-')) focusKey = 'quick';   // A after the title = QUICK RACE, not re-picking a difficulty
  const el = mount('menu', `
    <div class="mlogo"><img src="assets/ui/logo.png" alt="" onerror="this.remove()"><h1 class="txtlogo sm"><span class="o">ORION</span><span class="r">TEAM RACING</span></h1></div>
    <div class="mcol">
      <button class="mbtn big" data-nav data-act="quick" data-key="quick"><i>${ICON.flag}</i><span>QUICK RACE</span></button>
      <button class="mbtn" data-nav data-act="cup" data-key="cup"><i>${ICON.cup}</i><span>ORION CUP</span><em class="trophies">${trophies}</em></button>
      <button class="mbtn" data-nav data-act="tt" data-key="tt"><i>${ICON.clock}</i><span>TIME TRIAL</span></button>
      <button class="mbtn" data-nav data-act="two" data-key="two"><i>${ICON.two}</i><span>2 PLAYERS</span></button>
      <button class="mbtn" data-nav data-act="online" data-key="online"><i>${ICON.globe}</i><span>ONLINE</span></button>
      <button class="mbtn" data-nav data-act="settings" data-key="settings"><i>${ICON.gear}</i><span>SETTINGS</span></button>
    </div>
    <div class="diffs">
      ${DIFFS.map(d => `<button class="diff ${d}${d === M.diff ? ' sel' : ''}" data-nav data-act="diff" data-v="${d}" data-key="d-${d}">${FACE[d]}<span>${DIFF_LABEL[d]}</span>${autoGoFor(s, d) ? `<b class="autogo">${ICON.autogo}</b>` : ''}</button>`).join('')}
    </div>`, {
    cls: 'bg-art', music: 'title', focus: focusKey ? `[data-key="${focusKey}"]` : null, wrap: true,
    acts: {
      quick() { M.players = 1; M.mode = 'quick'; showSelect(); },
      two() { showJoin(); },
      online() { M.players = 1; openOnline(); },
      cup() { M.players = 1; M.mode = 'cup'; showSelect(); },
      tt() { M.players = 1; M.mode = 'tt'; showSelect(); },
      settings() { M.settingsFrom = 'menu'; showSettings(); },
      diff(t) {
        M.diff = t.dataset.v; S.setSetting('difficulty', M.diff);
        cur.el.querySelectorAll('.diff').forEach(b => b.classList.toggle('sel', b === t));
      },
    },
    back() { showTitle(); },
  });
  return el;
}

function statBars(st) {
  const row = (lbl, v, cls) => `<div class="stat ${cls}"><span>${lbl}</span><div class="bar">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= v ? 'on' : ''}"></i>`).join('')}</div></div>`;
  return row('SPEED', st.speed, 'spd') + row('ZOOM', st.accel, 'acc') + row('TURN', st.turn, 'trn');
}
function showSelect(pn = 0) {
  const list = racers();
  if (!list.find(r => r.id === M.racer)) M.racer = S.get().lastRacer || 'orion';
  if (!list.find(r => r.id === M.racer)) M.racer = list[0]?.id;
  const mp = two();
  // 2P: P1 picks, then P2 (P1's racer is taken — one of each racer on the grid)
  const taken = mp && pn === 1 ? M.racer : null;
  if (mp && pn === 1 && (!M.racer2 || M.racer2 === taken || !list.find(r => r.id === M.racer2))) M.racer2 = (list.find(r => r.id === 'kingdad' && r.id !== taken) || list.find(r => r.id !== taken))?.id;
  const cur0 = pn === 1 ? M.racer2 : M.racer;
  const title = { quick: 'QUICK RACE', cup: 'ORION CUP', tt: 'TIME TRIAL' }[M.mode];
  const who = mp ? `<b class="pbadge pb${pn + 1}">P${pn + 1}</b> ` : '';
  // kart paints (unlocked by every track's O-T-R): three swatches under the stats, 1P only; the turntable shows the pick
  const paints = !mp && S.paintUnlocked();
  M.stagePaint = paints ? (S.settings().paint || 'std') : null;
  const swatches = paints ? `<div class="paints">${PAINTS.map(p => `<button class="pnt pnt-${p}${p === M.stagePaint ? ' sel' : ''}" data-nav data-act="paint" data-v="${p}" data-key="paint-${p}"><i></i></button>`).join('')}</div>` : '';
  let el = null;
  el = mount('select', `
    <div class="shead"><h2>${who}CHOOSE YOUR RACER!</h2><small>${mp ? '2 PLAYERS · ' : ''}${title} · ${FACE[M.diff]} ${DIFF_LABEL[M.diff]}</small></div>
    <div class="sgrid">${list.map(r => `
      <button class="rtile${r.id === taken ? ' locked taken' : ''}" data-nav data-act="pick" data-id="${r.id}" data-key="${r.id}" style="--rc:${racerColor(r.id)}">
        <img src="${portraitURL(r.id, 128)}" alt=""><span>${esc(r.name)}</span>${r.id === taken ? '<b class="pbadge pb1">P1</b>' : ''}</button>`).join('')}
    </div>
    <div class="spanel">
      <div class="stage-slot" id="selStage"></div>
      <div class="sinfo"><h3 id="sName"></h3><p id="sBlurb"></p><div class="stats" id="sStats"></div>${swatches}</div>
      <button class="gobtn" data-nav data-act="go" data-key="go">GO! ▶</button>
    </div>
    <button class="backbtn" data-nav data-act="back" data-key="back">◀ BACK</button>`, {
    cls: 'bg-dark' + (mp ? ' sel-p' + (pn + 1) : ''), music: 'title', focus: `[data-key="${cur0}"]`,
    onShow(el) {
      stage.mount(el.querySelector('#selStage'));
      racersReady.then(() => el.querySelectorAll('.rtile img').forEach((img, i) => { img.src = portraitURL(list[i].id, 128); }));
      if (pn === 0) setTimeout(() => vo('vo_choose'), 250);
    },
    // Mouse HOVER must not change the pick: Prickles' tile sits between King Dad and GO!, so gliding to the
    // button re-picked him (user report 2026-09-25). Hover only highlights; click/tap, keys and pad pick.
    onFocus(t, byMouse) { if (t.dataset.id && !byMouse) preview(t.dataset.id); },
    onHide() { M.stagePaint = null; },
    acts: {
      pick(t) { preview(t.dataset.id); choose(); },
      paint(t) {
        if (chosen) return;
        M.stagePaint = t.dataset.v; S.setSetting('paint', t.dataset.v);
        el.querySelectorAll('.pnt').forEach(b => b.classList.toggle('sel', b === t));
        stage.one(pn === 1 ? M.racer2 : M.racer); stage.cheer();
      },
      go() { choose(); },
      back() { goBack(); },
    },
    back() { if (mp) { if (pn === 1) showSelect(0); else showJoin(true); } else showMenu(M.mode === 'cup' ? 'cup' : M.mode === 'tt' ? 'tt' : 'quick'); },
  });
  let chosen = false;
  preview(cur0, true);
  function preview(id, force) {
    if (!el || chosen) return;                 // locked in: nothing may change the pick during the cheer
    if (id === taken) return;
    if (id === (pn === 1 ? M.racer2 : M.racer) && !force && el.dataset.shown === id) return;
    if (pn === 1) M.racer2 = id; else M.racer = id;
    el.dataset.shown = id;
    const r = list.find(x => x.id === id) || list[0];
    el.querySelector('#sName').textContent = r.name;
    el.querySelector('#sName').style.color = racerColor(id);
    el.querySelector('#sBlurb').textContent = r.blurb || '';
    el.querySelector('#sStats').innerHTML = statBars(r.stats || { speed: 3, accel: 3, turn: 3 });
    el.querySelector('.pnt-std')?.style.setProperty('--rc', racerColor(id));
    el.querySelectorAll('.rtile').forEach(b => b.classList.toggle('sel', b.dataset.id === id));
    stage.one(id);
  }
  function choose() {
    if (chosen) return; chosen = true;
    stage.cheer();
    try { api.audio.bark?.(pn === 1 ? M.racer2 : M.racer, 'win', { force: true }); } catch { /* */ }
    el.classList.add('chosen');
    setTimeout(() => {
      if (M.screen !== 'select') return;
      if (mp && pn === 0) showSelect(1);
      else if (M.mode === 'cup') startCup();
      else showTracks();
    }, 750);
  }
}

/* ---------------------------------------------------------------- Time Trial extras: chips, card badges, King Dad's ghost */
/** race King Dad this time? (URL ?dad= wins; else the TT chip — never in a crate race) */
function wantDad(race = null) {
  if (race?.crates) return false;
  if (api.Q.has('dad')) return api.Q.get('dad') === '1';
  if (M.skip) return false;                                  // ?skip races: only the URL decides (tests stay deterministic)
  return M.mode === 'tt' && S.settings().ttDad !== false && !api.G.crates;
}
/** the two chips on the Time Trial tracks screen: CRATES (crate + clock) and KING DAD (his face + crown); a lit dot = on */
function ttChipsHtml() {
  return `<div class="ttchips">
    <button class="ttchip" data-nav data-act="ttc" data-key="ttc" aria-label="Time crates">${crateSVG()}<i class="cl">${clockSVG()}</i><u></u></button>
    <button class="ttchip dad" data-nav data-act="ttd" data-key="ttd" aria-label="Race King Dad"><img src="${portraitURL('kingdad', 96)}" alt=""><i class="cw">${crownSVG()}</i><u></u></button>
  </div>`;
}
function ttChipsPaint(el) {
  const st = S.settings(), c = !!st.ttCrates, d = st.ttDad !== false;
  el.querySelector('[data-key="ttc"]')?.classList.toggle('on', c);
  const dc = el.querySelector('[data-key="ttd"]');
  dc?.classList.toggle('on', d); dc?.classList.toggle('na', d && c);        // on, but sitting out the crate race
  el.classList.toggle('crates', c);
}
/** a Time Trial card's badges: the best Time Crates medal + King Dad's crown */
function ttBadges(id) {
  const r = S.relicBest(id), dad = S.dadBeaten(id);
  if (!r.medal && !dad) return '';
  return `<div class="tmeds">${r.medal ? medalSVG(r.medal) : ''}${dad ? crownSVG() : ''}</div>`;
}
/** fetch + decode King Dad's ghost for a track (assets/ghosts/<id>.json, save.js's ghost format); cached, null if missing */
async function loadDad(id) {
  if (dadCache.has(id)) return dadCache.get(id);
  let g = null;
  try {
    const r = await fetch(`assets/ghosts/${id}.json`);
    if (r.ok) {
      const j = await r.json();
      if (j && j.v === 1 && Array.isArray(j.d)) {
        const samples = [];
        for (let i = 0; i + 3 < j.d.length; i += 4) samples.push([j.d[i] / 10, j.d[i + 1] / 10, j.d[i + 2] / 10, j.d[i + 3] / 1000]);
        g = { racer: j.racer || 'kingdad', time: j.time, hz: j.hz || 10, samples };
      }
    }
  } catch (e) { console.warn('[menu] King Dad ghost', id, e); }
  dadCache.set(id, g);
  return g;
}

function showTracks() {
  const vis = TRACKS.filter(t => !isSecret(t) || true);
  let focus = `[data-key="t-${M.track}"]`;
  if (!vis.find(t => t.id === M.track && (!isSecret(t) || S.isUnlocked(t.id)))) focus = null;
  mount('tracks', `
    <div class="shead"><h2>PICK A TRACK!</h2><small>${M.mode === 'tt' ? 'TIME TRIAL · race the clock' : two() ? '2 PLAYERS' : 'QUICK RACE'} · <img src="${portraitURL(M.racer, 64)}" class="mini" alt=""> ${esc(racerName(M.racer))}${two() ? ` <b class="pbadge pb1 sm">P1</b> · <img src="${portraitURL(M.racer2, 64)}" class="mini" alt=""> ${esc(racerName(M.racer2))} <b class="pbadge pb2 sm">P2</b>` : ''}</small>${M.mode === 'tt' ? ttChipsHtml() : ''}</div>
    <div class="tgrid n${vis.length}">${vis.map(t => {
      const locked = isSecret(t) && !S.isUnlocked(t.id);
      const gh = M.mode === 'tt' && !locked && S.loadGhost(t.id);
      return trackCard(t, { locked, extraHtml: (gh ? `<div class="gh">${ICON.ghost}<span>${clock(gh.time)}</span></div>` : '') + (M.mode === 'tt' && !locked ? ttBadges(t.id) : '') });
    }).join('')}
    </div>
    <button class="backbtn" data-nav data-act="back" data-key="back">◀ BACK</button>`, {
    cls: 'bg-dark' + (M.mode === 'tt' ? ' tt' : ''), music: 'title', focus,
    onShow(el) {
      if (M.mode !== 'tt') return;
      ttChipsPaint(el);
      racersReady.then(() => { const im = el.querySelector('.ttchip.dad img'); if (im) im.src = portraitURL('kingdad', 96); });   // the HD portrait, once it's in
    },
    acts: {
      track(t) { launch(t.dataset.id); },
      ttc() { S.setSetting('ttCrates', !S.settings().ttCrates); ttChipsPaint(cur.el); },
      ttd() { S.setSetting('ttDad', S.settings().ttDad === false); ttChipsPaint(cur.el); if (S.settings().ttDad !== false) setTimeout(() => vo('vo_kingdad_haha'), 120); },
      back() { goBack(); },
    },
    back() { showSelect(two() ? 1 : 0); },
  });
}

/* ---------------------------------------------------------------- 2 PLAYERS: join screen */
// P1 = the device that opened this screen (a pad, or the whole keyboard). P2 joins by pressing A /
// Start on another pad, or Enter / Right Shift / '/' / '.' on the keyboard: with one keyboard it
// splits into halves (P1 left: WASD, P2 right: arrows). A pad joining after a keyboard split gives the
// keyboard back to P1. Settings per player: AUTO-GO and KID HELPER (saved as settings.mpAuto/mpHelper).
const KEYS_OF = {
  kb: () => `${KEY('←')}${KEY('→')} ${KEY('↑')} · ${KEY('SPACE')} hop · ${KEY('SHIFT')} turbo · ${KEY('E')} item`,
  kbL: () => `${KEY('A')}${KEY('D')} ${KEY('W')} ${KEY('S')} · ${KEY('SPACE')} hop · ${KEY('L-SHIFT')} turbo · ${KEY('E')} item`,
  kbR: () => `${KEY('←')}${KEY('→')} ${KEY('↑')} ${KEY('↓')} · ${KEY('R-SHIFT')} or ${KEY('/')} hop · ${KEY('.')} turbo · ${KEY('ENTER')} item`,
  pad: () => `${PAD('L', 'stick')} steer · ${PAD('A', 'a')} go · ${PAD('RB', 'sh')} hop · ${PAD('LB', 'sh')} turbo · ${PAD('B', 'b')} item`,
};
const devIcon = (d, i) => d.startsWith('pad') ? ICON.pad(PN_COL[i]) : ICON.kb(PN_COL[i], d === 'kbL' ? 'L' : d === 'kbR' ? 'R' : '');
const devLabel = d => api.In?.deviceLabel?.(d) || d;
function mpDefaults() {
  const s = S.settings();
  const autoP1 = s.autoAccel === 'on' || (s.autoAccel === 'easy' && M.diff === 'easy');
  M.mp.auto = Array.isArray(s.mpAuto) && s.mpAuto.length === 2 ? s.mpAuto.map(Boolean) : [autoP1, false];
  M.mp.helper = Array.isArray(s.mpHelper) && s.mpHelper.length === 2 ? s.mpHelper.map(Boolean) : [s.kidAssist !== false, false];
}
function showJoin(keep = false) {
  M.players = 2;
  if (!keep || !M.devs[0]) {
    let d1 = api.In?.deviceId?.() || 'kb'; if (d1 === 'touch') d1 = 'kb';
    M.devs = [d1, null];
    mpDefaults();
  }
  if (M.mode !== 'cup') M.mode = 'quick';
  const tog = (i, k, lbl, hint) => `<div class="opt tog" data-nav data-adj data-act="tog" data-p="${i}" data-k="${k}" data-key="j${i}${k}"><span class="lbl">${lbl}<small>${hint}</small></span>
      <button class="nudge" data-d="-1">◀</button><span class="val">${M.mp[k][i] ? 'ON' : 'OFF'}</span><button class="nudge" data-d="1">▶</button></div>`;
  const panel = i => `<div class="jp jp${i + 1}" id="jp${i}"><b class="pbadge pb${i + 1} big">P${i + 1}</b><div class="jdev"></div><div class="jkeys"></div>
      ${tog(i, 'auto', 'AUTO-GO', 'drives forward by itself')}${tog(i, 'helper', 'KID HELPER', 'easy turbos + steering help')}</div>`;
  const el = mount('join', `
    <div class="shead"><h2>2 PLAYERS</h2><small>RACE EACH OTHER ON ONE SCREEN!</small></div>
    <div class="jcols">${panel(0)}${panel(1)}</div>
    <div class="res-btns">
      <button class="mbtn big" data-nav data-act="quick" data-key="j-quick"><i>${ICON.flag}</i><span>QUICK RACE ▶</span></button>
      <button class="mbtn" data-nav data-act="cup" data-key="j-cup"><i>${ICON.cup}</i><span>ORION CUP ▶</span></button>
    </div>
    <button class="backbtn" data-nav data-act="back" data-key="back">◀ BACK</button>`, {
    cls: 'bg-dark', music: 'title', focus: M.mode === 'cup' ? '[data-key="j-cup"]' : '[data-key="j-quick"]',
    onShow() { api.In?.takeJoins?.(); },
    tick() { for (const d of api.In?.takeJoins?.() || []) join(d); },
    // the press that joins P2 (Enter, A on the new pad) must not also press the focused button
    onAction(a) { if (a !== 'ok') return false; let sw = false; for (const d of api.In?.takeJoins?.() || []) if (join(d)) sw = true; return sw; },
    adj(row, d) { flip(row); },
    acts: {
      tog(row) { flip(row); },
      quick() { go('quick'); },
      cup() { go('cup'); },
      back() { goBack(); },
    },
    back() { M.players = 1; showMenu('two'); },
  });
  paint();
  function paint() {
    for (const i of [0, 1]) {
      const p = el.querySelector('#jp' + i), d = M.devs[i];
      p.classList.toggle('in', !!d); p.classList.toggle('wait', !d);
      p.querySelector('.jdev').innerHTML = d ? `<i>${devIcon(d, i)}</i><span>${esc(devLabel(d))}</span>`
        : `<span class="jpress">PRESS ${PAD('A', 'a')} ON ANOTHER PAD<br>or ${KEY('ENTER')} ON THE KEYBOARD</span>`;
      p.querySelector('.jkeys').innerHTML = d ? (KEYS_OF[d.startsWith('pad') ? 'pad' : d] || KEYS_OF.kb)() : '';
    }
    el.querySelectorAll('[data-act="quick"],[data-act="cup"]').forEach(b => b.classList.toggle('locked', !M.devs[1]));
  }
  function join(d) {
    const [p1, p2] = M.devs;
    if (!d || d === p1 || d === p2) return false;
    if (d.startsWith('kb')) {
      if (p1.startsWith('kb')) { if (d !== 'kbR' || p2 === 'kbR') return false; M.devs = ['kbL', 'kbR']; }   // one keyboard: split it
      else { if (p2 === 'kb') return false; M.devs = [p1, 'kb']; }                                            // P1 on a pad: P2 gets the keyboard
    } else M.devs = p1.startsWith('kb') && p2 === 'kbR' ? ['kb', d] : [p1, d];                                // a pad: P2 (P1 gets the whole keyboard back)
    sfx('menu_ok'); try { api.audio.bark?.('orion', 'win', { force: true }); } catch { /* */ }
    paint();
    const jp = el.querySelector('#jp1'); jp.classList.remove('pop'); void jp.offsetWidth; jp.classList.add('pop');
    return true;
  }
  function flip(row) {
    const i = +row.dataset.p, k = row.dataset.k;
    M.mp[k][i] = !M.mp[k][i];
    row.querySelector('.val').textContent = M.mp[k][i] ? 'ON' : 'OFF';
    S.setSetting(k === 'auto' ? 'mpAuto' : 'mpHelper', M.mp[k].slice());
    sfx('menu_move');
  }
  function go(mode) {
    if (!M.devs[1]) return;
    M.mode = mode;
    showSelect(0);
  }
}

/* ---------------------------------------------------------------- Orion Cup */
function startCup() {
  const ids = cupTracks();
  const humans = two() ? [M.racer, M.racer2] : [M.racer];   // 2P: both players' racers (badges, podium, unlock)
  // more racers than karts: one bench baddie sits the whole cup out (main.js fieldOf)
  const bench = (api.R.BENCH || []).filter(id => !humans.includes(id) && racers().some(r => r.id === id));
  const sitOut = racers().length > 8 && bench.length ? bench[Math.random() * bench.length | 0] : undefined;
  M.cup = { tracks: ids.length ? ids : [TRACKS[0].id], i: 0, points: Object.fromEntries(racers().filter(r => r.id !== sitOut).map(r => [r.id, 0])), last: {}, prevOrder: null, diff: M.diff, racer: M.racer,
    humans, sitOut };
  vo('vo_orion_cup');
  showStandings(true);
}
function cupStandings() {
  const c = M.cup;
  const hi = id => { const j = (c.humans || [c.racer]).indexOf(id); return j < 0 ? 9 : j; };   // ties: humans first (P1, P2)
  return Object.keys(c.points).sort((a, b) => (c.points[b] - c.points[a]) || ((c.last[b] || 0) - (c.last[a] || 0)) || (hi(a) - hi(b)));
}
/** 2P: which player (0/1) races as this racer in the cup, else -1 */
const cupPn = id => { const h = M.cup?.humans || []; return h.length > 1 ? h.indexOf(id) : -1; };
const pBadge = (j, cls = '') => j >= 0 ? `<b class="pbadge pb${j + 1} ${cls}">P${j + 1}</b>` : '';
function showStandings(intro = false) {
  const c = M.cup, done = c.i >= c.tracks.length;
  const order = cupStandings();
  const prev = c.prevOrder || order;
  const nextT = !done && trackDef(c.tracks[c.i]);
  const strip = c.tracks.map((id, i) => { const t = trackDef(id); return `<div class="cstep${i < c.i ? ' done' : ''}${i === c.i ? ' next' : ''}"><img src="assets/ui/track_${id}.jpg" alt="" onerror="this.remove()"><span>${esc(t?.name || id)}</span>${i < c.i ? '<b>✓</b>' : ''}</div>`; }).join('');
  const el = mount('standings', `
    <div class="shead"><h2>ORION CUP</h2><small>${intro ? `${c.tracks.length} RACES · WIN THE MOST POINTS!` : done ? 'FINAL STANDINGS' : `AFTER RACE ${c.i} OF ${c.tracks.length}`}</small></div>
    <div class="cstrip">${strip}</div>
    <div class="stand"><ol id="standList">${prev.map((id, i) => `
      <li class="${(c.humans || [c.racer]).includes(id) ? 'me' : ''}${cupPn(id) === 1 ? ' mp2' : ''}" data-id="${id}" style="--i:${i}"><b class="pl">${i + 1}</b><img src="${portraitURL(id, 96)}" alt=""><span class="nm">${esc(racerName(id))} ${pBadge(cupPn(id), 'sm')}</span>
      <em class="gain">${c.last[id] ? '+' + c.last[id] : ''}</em><span class="pts">${c.points[id] - (intro ? 0 : (c.last[id] || 0))}</span></li>`).join('')}</ol></div>
    <div class="res-btns">
      <button class="mbtn big" data-nav data-act="next" data-key="next">${done ? 'TO THE PODIUM! ▶' : intro ? `START! ▶` : 'NEXT RACE ▶'}</button>
      ${intro ? '' : `<button class="mbtn sm" data-nav data-act="quit" data-key="quit">QUIT CUP</button>`}
    </div>`, {
    cls: 'bg-dark', music: intro ? 'title' : 'results', focus: '[data-key="next"]',
    acts: {
      next() { if (done) showPodium(); else launch(c.tracks[c.i]); },
      quit() { M.cup = null; showMenu('cup'); },
    },
    back() { if (intro) showSelect(); },
  });
  if (!intro) {
    // count the points up and slide rows into their new order
    setTimeout(() => {
      if (M.screen !== 'standings') return;
      const lis = [...el.querySelectorAll('#standList li')];
      for (const li of lis) {
        const id = li.dataset.id, idx = order.indexOf(id);
        li.style.setProperty('--i', idx); li.querySelector('.pl').textContent = idx + 1;
        const pts = li.querySelector('.pts'), from = +pts.textContent, to = c.points[id];
        if (to !== from) { li.classList.add('up'); countUp(pts, from, to); }
      }
      sfx('star');
    }, 650);
  }
  if (nextT) el.querySelector('.cstep.next')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
}
function countUp(elm, from, to) {
  const t0 = performance.now(), d = 700;
  const step = () => { const u = Math.min(1, (performance.now() - t0) / d); elm.textContent = Math.round(from + (to - from) * u); if (u < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function cupAddRace(results) {
  const c = M.cup;
  c.prevOrder = cupStandings();
  c.last = {};
  for (const r of results) { const p = POINTS[r.place - 1] || 0; c.points[r.racerId] = (c.points[r.racerId] || 0) + p; c.last[r.racerId] = p; }
  c.i++;
}
function showPodium() {
  const c = M.cup;
  const order = cupStandings();
  const hs = c.humans || [c.racer], mpc = hs.length > 1;
  const won = hs.includes(order[0]);
  const myPlace = order.indexOf(c.racer) + 1;
  if (won && !c.recorded) {
    c.recorded = true; S.addCupWin(c.diff);
    M.pendingUnlock = S.unlock('star');
  }
  if (api.G.race) api.endRace();
  mount('podium', `
    <div class="stage-slot full" id="podStage"></div>
    <div class="podtop"><h2>${mpc ? (won ? `${pBadge(cupPn(order[0]))} WINS THE ORION CUP!` : 'ORION CUP CHAMPION!') : won ? 'YOU WON THE ORION CUP!' : 'ORION CUP CHAMPION!'}</h2>
      <p>${mpc ? `${esc(racerName(order[0]))} is the champion! ${hs.map((id, j) => `${pBadge(j, 'sm')} ${esc(racerName(id))} ${order.indexOf(id) + 1}${ordSuffix(order.indexOf(id) + 1)}`).join(' · ')} — ${pick(cheers)}`
        : won ? `${esc(racerName(order[0]))} is the champion!` : `${esc(racerName(order[0]))} wins! You came ${myPlace}${ordSuffix(myPlace)} — ${pick(cheers)}`}</p></div>
    <div class="res-btns bottom"><button class="mbtn big" data-nav data-act="ok" data-key="ok">${M.pendingUnlock ? 'WHAT\'S THIS?! ▶' : 'HOORAY! ▶'}</button></div>`, {
    cls: 'bg-podium', music: 'results',
    onShow(el) { stage.mount(el.querySelector('#podStage')); stage.podium(order, hs); confetti.burst(160); confetti.rain(won ? 9 : 4); sfx('cheer'); setTimeout(() => { vo(`vo_${order[0]}_wins`); sfx('win'); }, 500); setTimeout(() => { try { api.audio.bark?.(order[0], 'win', { force: true }); } catch { /* */ } }, 2600); },
    onHide() { confetti.stop(); },
    acts: { ok() { if (M.pendingUnlock) showUnlock(); else { M.cup = null; showMenu('cup'); } } },
    back() { cur.acts.ok(); },
  });
}
function showUnlock(kind = 'star') {
  if (kind === 'paint') return showPaintUnlock();
  M.pendingUnlock = false; M.cup = null;
  const st = trackDef('star') || TRACKS.find(isSecret) || { id: 'star', name: 'Star Road', theme: 'star' };
  mount('unlock', `
    <div class="unl">
      <h2 class="rainbow">STAR ROAD<br>UNLOCKED!</h2>
      <div class="ucard"><img src="assets/ui/track_${st.id}.jpg" alt="" onerror="this.remove()"><span>${esc(st.name)}</span></div>
      <p>A secret rainbow road in space! Find it in Quick Race.</p>
      <button class="mbtn big" data-nav data-act="ok" data-key="ok">YAY! ▶</button>
    </div>`, {
    cls: 'bg-space', music: 'results',
    onShow() { confetti.burst(200); confetti.rain(5); sfx('win'); sfx('super_star'); },
    onHide() { confetti.stop(); },
    acts: { ok() { M.mode = 'quick'; M.track = st.id; showMenu('quick'); } },
    back() { cur.acts.ok(); },
  });
}

/** O-T-R on every track: the gold + rainbow kart paints. The player's racer spins on the turntable, flipping
 *  between the two; YAY goes to the racer screen, where the new swatches are. */
function showPaintUnlock() {
  M.pendingUnlock = false;
  const id = M.racer || S.get().lastRacer || 'orion';
  let flipT = 0, k = 0;
  mount('unlock', `
    <div class="unl unl-paint">
      <h2 class="rainbow">GOLD KARTS<br>UNLOCKED!</h2>
      <div class="ustage"><div class="stage-slot" id="unlStage"></div></div>
      <div class="paints big"><span class="pnt pnt-gold sel"><i></i></span><span class="pnt pnt-rainbow"><i></i></span></div>
      <p>${ctrSVG()} on every track! Pick a shiny kart on the racer screen.</p>
      <button class="mbtn big" data-nav data-act="ok" data-key="ok">YAY! ▶</button>
    </div>`, {
    cls: 'bg-space', music: 'results',
    onShow(el) { stage.mount(el.querySelector('#unlStage')); M.stagePaint = 'gold'; stage.one(id); stage.cheer(); confetti.burst(200); confetti.rain(5); sfx('ctr_fanfare'); setTimeout(() => sfx('super_star'), 900); },
    tick(dt) {
      if ((flipT += dt) < 2.4) return;
      flipT = 0; k ^= 1; M.stagePaint = k ? 'rainbow' : 'gold'; stage.one(id);
      cur?.el.querySelectorAll('.pnt').forEach((b, i) => b.classList.toggle('sel', i === k));
    },
    onHide() { confetti.stop(); M.stagePaint = null; },
    acts: { ok() { M.players = 1; M.mode = 'quick'; M.racer = id; showSelect(); } },
    back() { cur.acts.ok(); },
  });
}

/* ---------------------------------------------------------------- results */
function resultRows() {
  const race = api.G.race;
  if (!race) return [];
  const mp = (race.humans?.length || 1) > 1;
  return race.order.map((k, i) => ({ place: i + 1, racerId: k.racerId, name: racerName(k.racerId), time: k.finishTime, finished: k.finished, estimated: !!k.estimated, isPlayer: k.isPlayer, pn: mp && k.isPlayer ? k.pn : -1, lapTimes: k.lapTimes,
    net: !!api.G.net && !!k.netHuman && !k.isPlayer }));   // online: another human
}
const MEDAL_NAME = { plat: 'PLATINUM!', gold: 'GOLD!', bronze: 'BRONZE!' };
/** Time Crates results: the big medal (+ NEW!), the relic time, crates smashed + seconds frozen, the medal ladder */
function relicBox(rl) {
  const tg = rl.targets || {}, mine = MEDAL_RANK[rl.medal] || 1;
  const step = m => `<span class="${MEDAL_RANK[m] <= mine ? 'got' : ''}">${medalSVG(m)}<small>${m === 'bronze' ? ICON.flag : clock(tg[m])}</small></span>`;
  return `<div class="relbox">
    <div class="relmed">${medalSVG(rl.medal, 'big')}${rl.newMedal ? '<em>NEW!</em>' : ''}</div>
    <div class="relinfo">
      <div class="big">${clock(rl.time)}</div>
      <div class="relrow"><span class="${rl.all ? 'all' : ''}">${crateSVG()}<b>${rl.n}/${rl.total}</b></span><span class="fz">${clockSVG()}<b>-${Math.round(rl.credit)}</b></span></div>
      <div class="relladder">${step('bronze')}${step('gold')}${step('plat')}</div>
    </div></div>`;
}
/** plain Time Trial with King Dad's ghost: his face, the crown (lit when beaten) and his time */
function dadRow(dr) {
  return `<div class="dadrow${dr.beat ? ' beat' : ''}"><img src="${portraitURL('kingdad', 128)}" alt=""><i>${crownSVG('', dr.beat)}</i><b>${clock(dr.time)}</b>${dr.fresh ? '<em>NEW!</em>' : ''}</div>`;
}
function showResults() {
  const race = api.G.race; if (!race) return;
  M.resultsShown = true; clearTimeout(M.finishTimer);
  api.hud.show(false); api.hud2?.show(false);
  const P = race.player, place = P.finishPlace || P.place;
  const tt = M.mode === 'tt' || race.karts.length === 1;
  const cup = M.mode === 'cup' && M.cup;
  const rec = M.record || {};
  const H = race.humans || [P], mp = H.length > 1;
  const hPlace = k => k.finishPlace || k.place;
  let title, sub, cls = 'p' + Math.min(place, 4);
  if (tt) { title = rec.newRace ? 'NEW RECORD!' : 'FINISH!'; sub = rec.newRace ? 'Fastest ever on this track!' : pick(cheers); cls = rec.newRace ? 'p1' : 'p2'; }
  else if (mp) {
    // 2P: celebrate both — the better-placed human leads the headline, the other still gets a cheer
    const best = H.slice().sort((a, b) => hPlace(a) - hPlace(b))[0], bp = hPlace(best);
    cls = 'p' + Math.min(bp, 4) + ' mpres';
    title = bp === 1 ? `P${best.pn + 1} WINS!` : bp <= 3 ? `P${best.pn + 1} ON THE PODIUM!` : 'GREAT RACE!';
    sub = bp === 1 ? `${racerName(best.racerId)} is the champion! ${pick(cheers)}` : `Brilliant racing, both of you! ${pick(cheers)}`;
  }
  else if (place === 1) { title = 'YOU WIN!'; sub = 'Champion driving!'; }
  else if (place === 2) { title = '2nd PLACE!'; sub = 'So close — brilliant racing!'; }
  else if (place === 3) { title = '3rd PLACE!'; sub = 'On the podium! Awesome!'; }
  else { title = 'GREAT RACE!'; sub = `You came ${place}${ordSuffix(place)} — ${pick(cheers)}`; }
  const rl = tt ? M.relic : null, dr = tt && !rl ? M.dadRes : null;      // Time Trial extras (the headline: the medal / beating King Dad)
  if (rl) { title = MEDAL_NAME[rl.medal]; sub = rl.newMedal ? 'A shiny new medal!' : pick(cheers); cls = 'p1 rmedal ' + rl.medal; }
  else if (dr?.beat) { title = 'YOU BEAT KING DAD!'; sub = 'The King bows to the champion!'; cls = 'p1 rdad'; }
  const b = S.best(M.track);
  const online = !!api.G.net && ON;
  if (online && ON.spectating()) { title = 'RACE OVER!'; sub = 'What a race! You\'re in the next one!'; cls = 'p2'; }
  const ctr = !online && M.ctr, unl = !online && !cup && M.pendingUnlock === 'paint';
  const btns = online ? ON.resultButtons() : unl ? `<button class="mbtn big" data-nav data-act="unl" data-key="unl">WHAT'S THIS?! ▶</button>` : cup
    ? `<button class="mbtn big" data-nav data-act="cont" data-key="cont">CONTINUE ▶</button>`
    : `<button class="mbtn" data-nav data-act="retry" data-key="retry">${tt ? 'TRY AGAIN' : 'RACE AGAIN'}</button>
       <button class="mbtn big" data-nav data-act="next" data-key="next">NEXT TRACK ▶</button>
       <button class="mbtn" data-nav data-act="menu" data-key="menu">MENU</button>`;
  const el = mount('results', `
    <div class="rpanel ${cls}">
      ${mp ? `<div class="rhead mp"><div><h2>${title}</h2><p>${esc(sub)}</p></div>
        <div class="rduo">${H.map((k, j) => `<div class="rone rp${j + 1} pl${Math.min(4, hPlace(k))}"><b class="pbadge pb${j + 1}">P${j + 1}</b><img class="rport" src="${portraitURL(k.racerId, 128)}" alt=""><div class="rbadge"><b>${hPlace(k)}</b><sup>${ordSuffix(hPlace(k))}</sup></div></div>`).join('')}</div></div>`
      : `<div class="rhead"><img class="rport" src="${portraitURL(P.racerId, 128)}" alt=""><div><h2>${title}</h2><p>${esc(sub)}</p></div>
        ${tt ? '' : `<div class="rbadge"><b>${place}</b><sup>${ordSuffix(place)}</sup></div>`}</div>`}
      ${ctr ? `<div class="rctr">${ctrSVG('big')}${ctr.fresh ? '<em>NEW!</em>' : ''}</div>` : ''}
      ${rl ? relicBox(rl) : tt ? `${dr ? dadRow(dr) : ''}<div class="ttbox"><div class="big">${clock(P.finishTime)}</div>
          <ol class="ttlaps">${(P.lapTimes || []).map((t, i) => `<li${t === Math.min(...P.lapTimes) ? ' class="best"' : ''}><small>LAP ${i + 1}</small>${clock(t)}</li>`).join('')}</ol>
          <div class="ttbest"><span>BEST LAP <b>${clock(b.lap)}</b>${rec.newLap ? ' <em>NEW!</em>' : ''}</span><span>BEST RACE <b>${clock(b.race)}</b>${rec.newRace ? ' <em>NEW!</em>' : ''}</span></div></div>`
      : `<ol class="rlist" id="resList"></ol>`}
      <div class="res-btns">${btns}</div>
    </div>`, {
    cls: 'res' + (ctr ? ' res-ctr' : ''), overlay: true, music: 'results', focus: online ? '[data-key="stay"]' : unl ? '[data-key="unl"]' : cup ? '[data-key="cont"]' : '[data-key="next"]',
    acts: {
      unl() { api.endRace(); showUnlock('paint'); },
      leave() { ON?.leave(); },
      stay() { sfx('star'); },               // online: the next race starts by itself — this is the safe default button
      retry() { if (M.mode === 'cup') return; launch(M.track); },
      next() {
        const list = unlockedTracks(); const i = list.findIndex(t => t.id === M.track);
        launch((list[(i + 1) % list.length] || list[0]).id);
      },
      menu() { api.endRace(); showMenu(M.mode === 'tt' ? 'tt' : 'quick'); },
      cont() {
        const r = api.G.race;
        if (r && r.phase !== 'done') api.advance(40);     // finish the race silently for the points
        cupAddRace(resultRows());
        api.endRace();
        showStandings(false);
      },
    },
    back() { },
  });
  if (!tt) paintResultRows(el);
  const topPlace = mp ? Math.min(...H.map(hPlace)) : place;
  if (!tt && topPlace === 1) { confetti.burst(140); confetti.rain(3); }
  if (ctr) { confetti.burst(160); confetti.rain(3); setTimeout(() => { if (cur?.name === 'results') sfx('ctr_fanfare'); }, 650); }
  if (rl) {   // every medal celebrates; the better the medal, the bigger the party
    confetti.burst(rl.medal === 'plat' ? 220 : rl.medal === 'gold' ? 160 : 110); confetti.rain(rl.medal === 'bronze' ? 2 : 4);
    sfx(rl.medal === 'bronze' ? 'win' : 'ctr_fanfare');
    setTimeout(() => vo(rl.medal === 'bronze' ? 'vo_great_race' : rl.newMedal || rl.newTime ? 'vo_new_record' : 'vo_you_win'), 700);
  } else if (dr?.beat) {
    confetti.burst(200); confetti.rain(4); sfx('ctr_fanfare');
    setTimeout(() => vo('vo_kingdad_beat'), 600);                  // King Dad himself (gen-vo.mjs, his voice)
  } else if (tt && rec.newRace) { confetti.burst(120); vo('vo_new_record'); }
  else if (dr) setTimeout(() => vo('vo_so_close'), 500);
  else if (!tt) {
    const winner = race.order[0];
    setTimeout(() => { if (topPlace === 1) return; vo(topPlace <= 3 ? 'vo_so_close' : 'vo_great_race'); }, 400);
    if (winner && (!winner.isPlayer || mp)) setTimeout(() => vo(`vo_${winner.racerId}_wins`), 1900);
  }
}
let resSig = '';
function paintResultRows(el = cur?.el) {
  const list = el?.querySelector('#resList'); if (!list) return;
  const rows = resultRows();
  const sig = rows.map(r => r.racerId + (r.finished ? r.time?.toFixed(2) : '')).join('|');
  if (sig === resSig && list.children.length) return;
  resSig = sig;
  const cup = M.mode === 'cup';
  list.innerHTML = rows.map(r => `<li class="${r.isPlayer ? 'me' : ''}${r.pn === 1 ? ' mp2' : ''}${r.net ? ' mpn' : ''}${r.place <= 3 ? ' top' + r.place : ''}"><b class="pl">${r.place}<sup>${ordSuffix(r.place)}</sup></b><img src="${portraitURL(r.racerId, 96)}" alt="">
    <span class="nm">${esc(r.name)}${r.pn >= 0 ? ` <b class="pbadge pb${r.pn + 1} sm">P${r.pn + 1}</b>` : ''}${r.net ? ' <b class="pbadge pbn sm">P</b>' : ''}${r.isPlayer && api.G.net ? ' <b class="pbadge sm">YOU</b>' : ''}</span><span class="tm${r.estimated ? ' est' : ''}">${r.finished ? clock(r.time) : '<i class="racing">racing…</i>'}</span>${cup ? `<em class="gain">+${POINTS[r.place - 1] || 0}</em>` : ''}</li>`).join('');
}

/* ---------------------------------------------------------------- pause */
function openPause() {
  const G = api.G; if (!G.race) return;
  if (G.net && ON) { ON.openPause(); return; }       // online: the race can't pause (online.js's overlay)
  G.paused = true; api.audio.pause?.(true);
  clearTimeout(M.finishTimer);
  mount('pause', `
    <div class="ppanel"><h2>PAUSED</h2>
      <button class="mbtn big" data-nav data-act="resume" data-key="resume">▶ KEEP RACING</button>
      ${M.mode === 'cup' ? '' : `<button class="mbtn" data-nav data-act="restart" data-key="restart">START AGAIN</button>`}
      <button class="mbtn" data-nav data-act="settings" data-key="settings">SETTINGS</button>
      <button class="mbtn" data-nav data-act="quit" data-key="quit">QUIT TO MENU</button>
    </div>`, {
    cls: 'res', overlay: true, focus: '[data-key="resume"]', wrap: true,
    acts: {
      resume() { resume(); },
      restart() { resume(true); launch(M.track); },
      settings() { M.settingsFrom = 'pause'; showSettings(); },
      quit() { resume(true); api.endRace(); M.cup = null; showMenu(); },
    },
    back() { resume(); },
  });
  M.focusMem.pause = 'resume';
}
function resume(silent) {
  const G = api.G;
  G.paused = false; api.audio.pause?.(false);
  unmount();
  if (!silent) sfx('menu_back');
  if (G.state === 'finished' && !M.resultsShown) M.finishTimer = setTimeout(() => { if (api.G.state === 'finished' || api.G.state === 'results') showResults(); }, 1200);
}

/* ---------------------------------------------------------------- settings + controls */
const AUTO_LBL = { easy: 'EASY ONLY', on: 'ALWAYS', off: 'OFF' };
const QUAL_LBL = { auto: 'AUTO', ultra: 'ULTRA', high: 'FANCY', low: 'FAST' };   // qa agent: main.js setQuality()
function showSettings() {
  const s = S.settings();
  const vol = (k, lbl) => `<div class="opt" data-nav data-adj data-k="${k}" data-key="${k}"><span class="lbl">${lbl}</span>
      <button class="nudge" data-d="-1">−</button><span class="meter" data-k="${k}"><i style="transform:scaleX(${s[k]})"></i></span><button class="nudge" data-d="1">+</button><span class="pct">${Math.round(s[k] * 100)}%</span></div>`;
  const tog = (k, lbl, val, hint) => `<div class="opt tog" data-nav data-adj data-act="tog" data-k="${k}" data-key="${k}"><span class="lbl">${lbl}<small>${hint}</small></span>
      <button class="nudge" data-d="-1">◀</button><span class="val">${val}</span><button class="nudge" data-d="1">▶</button></div>`;
  const pause = M.settingsFrom === 'pause';
  const el = mount('settings', `
    <div class="setp"><h2>SETTINGS</h2>
      <div class="opts">
        ${vol('master', 'VOLUME')}${vol('music', 'MUSIC')}${vol('sfx', 'EFFECTS')}
        ${tog('autoAccel', 'AUTO-GO', AUTO_LBL[s.autoAccel] || 'EASY ONLY', 'kart drives forward by itself')}
        ${tog('kidAssist', 'KID HELPER', s.kidAssist ? 'ON' : 'OFF', 'easy turbos + steering help')}
        ${tog('quality', 'GRAPHICS', QUAL_LBL[s.quality] || 'AUTO', 'ULTRA = extra shiny · FAST = smoother')}
      </div>
      <div class="res-btns"><button class="mbtn" data-nav data-act="controls" data-key="controls">CONTROLS</button><button class="mbtn big" data-nav data-act="back" data-key="back">◀ BACK</button></div>
    </div>`, {
    cls: pause ? 'res' : 'bg-dark', overlay: pause, music: pause ? undefined : 'title', wrap: true,
    adj(row, d) { change(row, d); },
    acts: {
      tog(row) { change(row, 1); },
      controls() { showControls(); },
      back() { goBack(); },
    },
    back() { if (M.settingsFrom === 'pause') openPause(); else showMenu('settings'); },
    onShow(el) {
      // drag/tap a volume bar to set it outright
      el.querySelectorAll('.meter').forEach(m => {
        const setX = e => { const b = m.getBoundingClientRect(); const k = m.dataset.k; setVal(k, Math.max(0, Math.min(1, (e.clientX - b.left) / b.width))); };
        m.addEventListener('pointerdown', e => { e.stopPropagation(); m.setPointerCapture?.(e.pointerId); setX(e); const mv = ev => setX(ev); m.addEventListener('pointermove', mv); m.addEventListener('pointerup', () => m.removeEventListener('pointermove', mv), { once: true }); });
      });
    },
  });
  function setVal(k, v) {
    v = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;
    S.setSetting(k, v); api.audio.setVolumes({ [k]: v });
    const row = el.querySelector(`.opt[data-k="${k}"]`);
    row.querySelector('.meter i').style.transform = `scaleX(${v})`; row.querySelector('.pct').textContent = Math.round(v * 100) + '%';
  }
  function change(row, d) {
    const k = row.dataset.k, s2 = S.settings();
    if (k === 'master' || k === 'music' || k === 'sfx') { setVal(k, s2[k] + d * 0.1); sfx(k === 'music' ? 'menu_move' : 'star'); return; }
    if (k === 'autoAccel') { const o = ['easy', 'on', 'off']; const v = o[(o.indexOf(s2.autoAccel) + d + 3) % 3]; S.setSetting(k, v); row.querySelector('.val').textContent = AUTO_LBL[v]; }
    else if (k === 'quality') { const o = ['auto', 'ultra', 'high', 'low']; const v = o[(Math.max(0, o.indexOf(s2.quality)) + d + o.length) % o.length]; S.setSetting(k, v); row.querySelector('.val').textContent = QUAL_LBL[v]; if (!api.Q.has('q')) api.setQuality?.(v); }
    else { const v = !s2[k]; S.setSetting(k, v); row.querySelector('.val').textContent = v ? 'ON' : 'OFF'; }
    sfx('menu_move');
  }
}
function showControls() {
  const rows = [
    ['STEER', KEY('←') + KEY('→'), PAD('✥', 'dpad') + PAD('L', 'stick'), TCH('◀') + TCH('▶')],
    ['GO!', KEY('↑'), PAD('A', 'a') + PAD('RT', 'trig'), '<small>by itself</small>'],
    ['BRAKE', KEY('↓'), PAD('X', 'x') + PAD('LT', 'trig'), TCH('▼')],
    ['HOP + SLIDE', KEY('SPACE', 'w'), PAD('RB', 'sh'), TCH('⤴')],
    ['TURBO!', KEY('SHIFT'), PAD('LB', 'sh'), TCH('⚡')],
    ['USE ITEM', KEY('E') + KEY('ENTER'), PAD('B', 'b') + PAD('Y', 'y'), TCH('◆')],
    ['PAUSE', KEY('ESC') + KEY('P'), PAD('START', 'st'), TCH('❚❚')],
  ];
  mount('controls', `
    <div class="setp wide"><h2>CONTROLS</h2>
      <table class="ctab"><thead><tr><th></th><th>KEYBOARD</th><th>GAMEPAD</th><th>TOUCH</th></tr></thead>
      <tbody>${rows.map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table>
      <div class="howto"><b>TURBO TRICK:</b> hold HOP to slide round a corner · when the bar goes
        <span class="redbar"><i></i></span> press TURBO! · do it 3 times for an <em>ULTRA TURBO!!!</em></div>
      <h3 class="c2h">2 PLAYERS <small>each on their own pad (same buttons) — or share ONE keyboard:</small></h3>
      <table class="ctab c2"><tbody>
        <tr><th><b class="pbadge pb1 sm">P1</b> LEFT</th><td>${KEY('A')}${KEY('D')} steer · ${KEY('W')} go · ${KEY('S')} brake · ${KEY('SPACE')} hop · ${KEY('L-SHIFT')} turbo · ${KEY('E')} item</td></tr>
        <tr><th><b class="pbadge pb2 sm">P2</b> RIGHT</th><td>${KEY('←')}${KEY('→')} steer · ${KEY('↑')} go · ${KEY('↓')} brake · ${KEY('R-SHIFT')} or ${KEY('/')} hop · ${KEY('.')} turbo · ${KEY('ENTER')} item</td></tr>
      </tbody></table>
      <div class="res-btns"><button class="mbtn big" data-nav data-act="back" data-key="back">◀ BACK</button></div>
    </div>`, {
    cls: M.settingsFrom === 'pause' ? 'res' : 'bg-dark', overlay: M.settingsFrom === 'pause',
    acts: { back() { goBack(); } },
    back() { showSettings(); },
  });
}

/* ================================================================== race hooks */
function onState(s, prev) {
  const G = api.G;
  if (s === 'countdown') {
    unmount(); confetti.stop();
    M.resultsShown = false; M.record = null; resSig = ''; M.ctr = null; M.relic = null; M.dadRes = null;
    clearTimeout(M.finishTimer);
    if (G.race && G.noItems) G.race.noItems = true;   // Time Trial: items.js may skip boxes (DESIGN.md)
    setupGhost();
  } else if (s === 'finished') {
    const P = G.race?.player;
    if (P) {
      const tid = G.track?.id || M.track;
      M.track = tid;
      for (const h of G.race.humans || []) if (h !== P) S.recordRace(tid, { time: h.finishTime, lapTimes: h.lapTimes, racer: h.racerId });   // 2P: P2's times count too
      M.record = S.recordRace(tid, { time: P.finishTime, lapTimes: P.lapTimes, racer: P.racerId });
      if ((M.mode === 'tt' || G.race.karts.length === 1) && M.rec && M.record.newRace) {
        M.rec.time = P.finishTime; S.saveGhost(tid, M.rec);
      }
      // Time Trial extras: the Time Crates medal (relic time = the frozen clock) and the race against King Dad's ghost
      const Cr = G.race.crates;
      if (Cr && Cr.kart === P) {
        const time = Cr.time(), medal = medalFor(G.track.def, time);
        const rr = Cr.fake ? { newMedal: false, newTime: false, prev: S.relicBest(tid) } : S.recordRelic(tid, time, medal);
        M.relic = { time, medal, n: Cr.n, total: Cr.total, all: Cr.all, credit: Cr.credit, raw: P.finishTime, targets: G.track.def.relic || null, ...rr };
      }
      if (M.dad && G.race.karts.length === 1 && isFinite(M.dad.data.time)) {
        const beat = P.finishTime < M.dad.data.time;
        M.dadRes = { beat, time: M.dad.data.time, fresh: beat && S.markDad(tid, P.finishTime) };
      }
      if (M.mode === 'tt' || G.race.karts.length === 1) api.hud.banner(M.relic ? MEDAL_NAME[M.relic.medal] : M.dadRes?.beat ? 'YOU BEAT KING DAD!' : M.record.newRace ? 'NEW RECORD!' : 'FINISH!', 2500);
      // O-T-R: all three letters this race → the track's badge (save.js); every track → the kart paints unlock
      const L = G.race.letters;
      if (L?.all && L.kart === P) {
        M.ctr = { fresh: !L.fake && S.markLetters(tid) };
        if (!L.fake && !S.isUnlocked('paint') && TRACKS.every(t => S.lettersDone(t.id))) { S.unlock('paint'); M.pendingUnlock = 'paint'; }
      }
    }
    clearTimeout(M.finishTimer);
    M.finishTimer = setTimeout(() => { if (!cur && (api.G.state === 'finished' || api.G.state === 'results')) showResults(); }, 2600);
  } else if (s === 'results') {
    if (!M.resultsShown && !cur) { clearTimeout(M.finishTimer); showResults(); }
    else if (cur?.name === 'results') paintResultRows();
  } else if (s === 'title') {
    removeGhost();
  }
}

/* ---------------------------------------------------------------- Time Trial ghost */
function removeGhost() {
  for (const k of ['ghost', 'dad']) {
    const g = M[k]; if (!g) continue;
    api.scene.remove(g.root);
    g.root.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (o.userData.ghost) m.dispose(); }); });
    api.R.disposeTree?.(g.root);   // geometry (not the HD template's) + the HD skeleton's bone texture
    M[k] = null;
  }
}
/** a ghost kart: racer `id`, materials cloned transparent and tinted (own ghost: pale blue; King Dad: gold) */
function ghostKart(id, { tint, mix = 0.5, opacity, paint = null, glow = null }) {
  const b = api.R.buildRacer(id, { hd: api.G.hd !== false, paint });
  const ghostify = () => b.root.traverse(o => {
    if (!o.isMesh || o.userData.ghost) return;
    o.userData.ghost = true;
    o.castShadow = false;
    const clone = m => { const c = m.clone(); c.transparent = true; c.opacity = opacity; c.depthWrite = false; if (c.color) c.color.lerp(new THREE.Color(tint), mix); if (glow && c.emissive) { c.emissive.set(glow); c.emissiveIntensity = 0.7; } return c; };
    o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    o.renderOrder = 2;
  });
  ghostify(); b.rig.hdReady?.then(ghostify);   // the HD driver arrives a moment later: see-through too
  b.root.visible = false;
  api.scene.add(b.root);
  return b.root;
}
/** move a ghost to race time t (10 Hz samples, lerped); returns its position, or null once it has finished */
function placeGhost(gh, t) {
  const sm = gh.data.samples, f = t * gh.data.hz, i = Math.floor(f), a = f - i;
  if (i >= sm.length - 1) { gh.root.visible = false; return null; }
  const p = sm[i], q = sm[i + 1];
  let dy = q[3] - p[3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  gh.root.position.set(p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a, p[2] + (q[2] - p[2]) * a);
  gh.root.rotation.set(0, p[3] + dy * a, 0);
  gh.root.visible = true;
  return gh.root.position;
}
function setupGhost() {
  removeGhost(); M.rec = null;
  const G = api.G, race = G.race;
  if (!race || race.karts.length !== 1) return;
  const tid = G.track.id;
  M.rec = { racer: race.player.racerId, hz: 10, samples: [], time: 0 };
  const data = S.loadGhost(tid);
  race.bestTime = S.best(tid).race || null;
  if (data && data.samples.length > 2) {
    try { M.ghost = { root: ghostKart(data.racer || 'orion', { tint: 0xbfe8ff, opacity: 0.38 }), data }; } catch (e) { console.warn('[menu] ghost build failed', e); }
  }
  // King Dad's ghost (Time Trial extras): his shipped lap, in gold — launch() fetched it (never in a crate race)
  const dd = wantDad(race) ? dadCache.get(tid) : null;
  if (dd && dd.samples.length > 2) {
    try { M.dad = { root: ghostKart(dd.racer || 'kingdad', { tint: 0xffd23f, mix: 0.75, opacity: 0.66, paint: 'gold', glow: 0xb07a00 }), data: dd }; race.dadTime = dd.time; } catch (e) { console.warn('[menu] King Dad ghost build failed', e); }
  }
  let n = 0;
  const rec = M.rec, gh = M.ghost, dg = M.dad;
  race.addSystem(r => {
    if (r.t < 0 || r !== api.G.race) return;
    const P = r.player;
    if (!P.finished && (n++ % 6) === 0) rec.samples.push([P.pos.x, P.pos.y, P.pos.z, P.yaw + P.drift * P.driftAngle]);
    if (gh && gh === M.ghost) r.ghostPos = placeGhost(gh, r.t);
    if (dg && dg === M.dad) r.dadPos = placeGhost(dg, r.t);
  });
}

/* ================================================================== loop */
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  pollPad(dt);
  cur?.tick?.(dt);
  stage.render(dt);
  confetti.update(dt);
  if (cur?.name === 'results') paintResultRows();
}

/* ================================================================== debug screens (?screen=) */
async function debugScreen(name) {
  const G = api.G;
  const fakeCup = (i) => {
    M.mode = 'cup'; M.racer = M.racer || 'orion';
    M.cup = { tracks: cupTracks().length ? cupTracks() : [TRACKS[0].id], i: 0, points: {}, last: {}, prevOrder: null, diff: M.diff, racer: M.racer };
    const ids = racers().map(r => r.id);
    const pts = [36, 30, 27, 20, 14, 12, 9, 6];
    ids.forEach((id, k) => { M.cup.points[id] = Math.round(pts[(k + 2) % 8] * i / 4); M.cup.last[id] = POINTS[(k + 3) % 8]; });
    if (i >= 4) { M.cup.points[M.racer] = 40; }
    M.cup.i = Math.min(i, M.cup.tracks.length);
    M.cup.prevOrder = ids.slice().reverse();
    if (api.Q.get('players') === '2') { M.players = 2; M.racer2 = api.Q.get('racer2') || (M.racer === 'kingdad' ? 'orion' : 'kingdad'); M.cup.humans = [M.racer, M.racer2]; if (i >= 4) M.cup.points[M.racer2] = 38; }
  };
  switch (name) {
    case 'menu': showMenu(); break;
    case 'select': M.mode = 'quick'; showSelect(); break;
    case 'tracks': M.mode = api.Q.get('mode') || 'quick'; showTracks(); break;
    case 'settings': M.settingsFrom = 'menu'; showSettings(); break;
    case 'controls': M.settingsFrom = 'menu'; showControls(); break;
    case 'join': showJoin(); break;
    case 'online': openOnline(); break;
    case 'standings': fakeCup(+(api.Q.get('race') || 2)); showStandings(false); break;
    case 'podium': fakeCup(4); showPodium(); break;
    case 'unlock': { const kind = api.Q.get('unlock') || 'star'; M.pendingUnlock = kind === 'paint' ? 'paint' : true; showUnlock(kind); break; }
    case 'results': case 'pause': {
      M.mode = api.Q.get('mode') || 'quick';
      if (api.Q.get('players') === '2') { M.players = 2; M.racer2 = api.Q.get('racer2') || 'kingdad'; M.devs = [G.devs[0], G.devs[1]]; }
      applyRaceSettings();
      G.difficulty = M.diff;
      if (wantDad()) await loadDad(G.trackId);     // &mode=tt (&dad=1): King Dad's ghost in the race
      await api.startRace();
      G.race.autoPlayer = true;
      if (name === 'pause') { api.advance(3.6 + 12); G.race.autoPlayer = false; openPause(); }
      else { api.advance(3.6 + 400); }
      break;
    }
    default: showTitle();
  }
}

/* ================================================================== online (online.js, lazy) */
let ON = null;
/** The screen framework for online.js (it never imports this module: no cycle). */
export function menuKit() {
  return { api, M, mount, unmount, setFocus, sfx, vo, esc, FACE, ICON, DIFF_LABEL, trackCard, trackDef, stage, confetti, pick, cheers, statBars,
    showMenu, showResults, showSettings: () => { M.settingsFrom = 'pause'; showSettings(); }, get cur() { return cur; }, racers };
}
async function openOnline() {
  try {
    if (!ON) { ON = await import('./online.js'); ON.init(menuKit()); }
    ON.showLobbies();
  } catch (e) { console.error('[menu] online.js failed', e); ON = null; showMenu('online'); }
}

/* ================================================================== init */
export async function initMenu(a, { skip = false } = {}) {
  api = a;
  root = document.createElement('div'); root.id = 'ui'; document.body.appendChild(root);
  document.getElementById('screens')?.classList.add('hide');
  api.hud.menuOwnsResults = true;
  const s = S.settings();
  try { api.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx }); } catch { /* */ }
  if (!skip && !api.Q.has('q')) api.setQuality?.(s.quality || 'auto');
  M.track = api.G.track?.id || api.G.trackId || TRACKS[0].id;
  M.skip = skip;
  if (skip && api.Q.get('dad') === '1') await loadDad(api.G.trackId);   // ?skip=1&solo=1&dad=1: King Dad's ghost in a test race
  if (skip) {
    // ?skip=1 / ?t= / ?ai=1 (other agents' tests): the race is exactly what the URL says — core's
    // defaults, never the saved racer/difficulty/assists (the test browser profile has a save too).
    // Saved settings only apply from the next race launched through the menus.
    M.mode = 'quick'; M.racer = api.G.racerId; M.diff = api.G.difficulty;
    if (api.G.players === 2) {   // ?players=2 tests: RACE AGAIN / NEXT TRACK stay 2P with the URL's setup
      M.players = 2; M.racer2 = api.G.racerId2; M.devs = api.G.devs.slice();
      M.mp = { auto: [!!api.Q.get('auto') && api.Q.get('auto') === '1', api.G.pcfg[1].autoAccel ?? (api.Q.get('auto') === '1')], helper: [api.G.pcfg[0].helper ?? true, api.G.pcfg[1].helper ?? true] };
    }
  } else {
    M.diff = api.Q.get('diff') || s.difficulty || 'easy';
    M.racer = api.Q.get('racer') || S.get().lastRacer || 'orion';
  }
  addEventListener('keydown', onKey);
  document.querySelector('[data-btn="pause"]')?.addEventListener('pointerdown', () => { if (inRace()) openPause(); });
  api.onState(onState);
  api.G.onRaceEnd = removeGhost;   // main.js endRace: the ghost karts (yours, King Dad's) go with the race, whoever ends it
  requestAnimationFrame(loop);
  window.__OTR && (window.__OTR.menu = { M, get screen() { return M.screen; }, show: debugScreen, action, launch, save: S, stage, confetti, openOnline, get online() { return ON; } });
  if (!skip) {
    api.setState('title');
    const scr = api.Q.get('screen');
    await debugScreen(scr || 'title');
  }
  hdp.then(() => { if (cur?.name === 'settings') showSettings(); });
}
