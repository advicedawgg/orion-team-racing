# Orion Team Racing — design contract

The third Super Orion game: a **Crash Team Racing**-style kart racer for Orion (a young kid) and
his family. Sibling of Super Orion 1 (2D platformer, `advicedawgg/super-orion`) and Super Orion 2
(three.js 3D platformer, working copy `/home/ws/hub/so2`). Read `/home/ws/hub/so2/AGENTS.md` and
`/home/ws/hub/so2/README.md` once — this project inherits their house style and their habits:
**measure, don't assert; pure modules that a node gate can import; ship working and documented,
don't gold-plate.**

This file is the contract between the agents building it in parallel. If you change an
interface here, update this file in the same edit.

## Stack and layout

- three.js r185 vendored in `vendor/` (`three.module.js` + `three.core.js`), wired with an
  **import map** in `index.html` exactly like SO2. **No build step, no bundler, no npm runtime
  deps.** The repo is the deployable artifact (Cloudflare Worker static assets + Steam Deck
  local copy served over `http://localhost`, like SO2). `file://` is not supported.
- Dev server: `node tools/serve.mjs 8960` (no-store caching) — already running at
  **http://192.168.15.78:8960/** on the hub. Don't start another on the same port.
- Dev-only node deps (playwright-core etc.) may go in `devDependencies`; nothing under `src/`
  may import from `node_modules`.

```
index.html            import map, DOM for HUD/menus, CSS
src/main.js           boot, renderer, game loop, state machine wiring           (core)
src/physics.js        PURE kart dynamics: drive, hop, power slide, boosts, air (core)
src/track.js          PURE track model: spline, projection, laps, surfaces      (core)
src/race.js           PURE-ish race manager: countdown, laps, positions, finish (core)
src/ai.js             PURE AI driver (racing line, drifting, items)             (core → ai agent)
src/input.js          keyboard + Gamepad API + touch → abstract controls        (core)
src/camera.js         chase camera                                              (core)
src/fx.js             particles: drift sparks, exhaust flames, dust, skid marks (core)
src/postfx.js         ULTRA post-processing: bloom, boost streaks, vignette, grade; post.frame() draws every view (core)
src/trackmesh.js      track data → road/walls/terrain meshes                    (core → tracks agent)
src/tracks/*.js       one file per track (data only)                            (tracks agents)
src/tracks/index.js   track registry (TRACKS) — the gate races every entry      (core; tracks agents append)
src/scenery/*.js      per-theme scenery builders (beach.js: core placeholder)  (tracks agents)
src/kartbox.js        box-kart fallback if racers.js is missing/broken          (core)
src/racers.js         roster + procedural kart & character models + animation  (characters agent)
src/items.js          PURE item sim: boxes, stars, weapons, hits, AI item use    (items agent)
src/itemviews.js      item meshes/particles/sounds (THREE, browser only)        (items agent)
src/letters.js        PURE O-T-R letters: shapes, resolve, the player's pick-ups (ui)
src/letterviews.js    the O-T-R letter tokens in 3D (THREE, browser only)          (ui)
src/crates.js         PURE Time Crates (Time Trial): resolve, pick-ups, the frozen clock, medals + their SVG art (ui)
src/crateviews.js     the Time Crates in 3D: one instanced crate mesh + one instanced light beam (THREE, browser only) (ui)
assets/ghosts/<id>.json  King Dad's shipped Time Trial ghost per track (tools/record-ghosts.mjs)
src/itemhud.js        item slot + roulette widget (hud.js hosts it)             (items agent)
src/hud.js            in-race HUD: lap/place/rank list/minimap/meter/pops/banners (ui agent)
src/menu.js           title, menus, character/track select, results, cup, podium, pause, settings (ui agent)
src/audio.js          SFX + music + synthesized engines                          (audio agent)
src/save.js           localStorage save (unlocks, best times, settings, ghosts) (ui agent)
ui.css                HUD (.hx-*) + menu (#ui .scr-*) styles, linked from index.html (ui agent)
tools/check.js        THE GATE: track checks + headless 8-AI race sim           (core, extended by all)
tools/balance.js      win share / spread / star economy / kid bots over N races (balance agent)
tools/kidbots.js      kidBot + wobblyKid: models of a young player for the gate  (balance agent)
tools/check-letters.js  O-T-R letters gate (run by check.js) + tools/shot-letters.mjs chase shots (ui)
tools/check-crates.js   Time Trial extras gate (run by check.js): crates, medal targets, King Dad's ghost files; + place-crates.mjs,
                        record-ghosts.mjs (authoring), relic-spread.mjs (targets over several seeds), shot-relic.mjs (shots) (ui)
tools/shot.mjs        screenshot through the GPU headless Chrome                 (core)
tools/normalgen.py    albedo texture → tileable normal map (assets/tex/n/), for ULTRA's relief surfaces (core)
tools/slide-test.mjs  scripted power slide in the real browser, 3 turbos + shots (core)
tools/ui-test.mjs     menu/HUD browser driver: screens, key/pad/tap flows, cup, time trial (ui agent)
tools/twoplayer-test.mjs  2P split screen end to end: fake pads, keyboard split, join, cup (multiplayer agent)
tools/shot-2p.mjs     2P screenshots per track: grid / mid-race items / results                (multiplayer agent)
src/protocol.js       PURE wire contract: version, lobbies, rotation, messages, binary snapshot/state codecs (online agent)
src/netgame.js        PURE client half of an online race (interpolation, mirror, events)  (online agent)
src/net.js            client transport: geckos.io WebRTC + WebSocket fallback, clock sync (online agent)
src/online.js         ONLINE mode in the browser: screens, main.js hooks, markers, bars    (online agent)
vendor/geckos.client.js  the geckos.io browser client, one ESM bundle (tools/build-geckos.mjs)
server/               the game server: node ESM, imports ../src pure modules; own package.json (online agent)
tools/netbot.mjs      headless online player over the real transport                       (online agent)
tools/online-test.mjs ONLINE end to end: own server + 3 netbots + the GPU browser            (online agent)
tools/net-jitter.mjs  server-side reconstruction jitter of a remote human (in-process, bad-network knobs) (online agent)
tools/net-interp.mjs  client-side interpolation jitter of remote karts (offline snapshot stream)         (online agent)
tools/build-geckos.mjs  rebuilds vendor/geckos.client.js from server/node_modules                        (online agent)
assets/tex|ui|sfx|audio|models   generated assets
```

"Owner" = who writes the file first. Others may make **small, surgical** edits to wire their
feature in (use exact-string Edit, re-read the file right before editing — other agents are
editing in parallel). Never rewrite or reformat a file you don't own.

## Units and conventions (everyone)

- 1 unit = 1 metre. Y up. Gravity 30 m/s² (arcadey, CTR karts are floaty-but-snappy).
- **Every model faces +Z.** Kart origin = ground contact, centred under the kart. A kart is
  ~1.7 m long, ~1.2 m wide.
- Heading `yaw` is rotation about +Y; forward vector = `(sin yaw, 0, cos yaw)`.
  `steer` is −1..+1 with **+1 = turn left** (yaw increasing).
- Pure modules (`physics.js`, `track.js`, `race.js`, `ai.js`, the logic half of `items.js`)
  must not import THREE or touch the DOM, so `tools/check.js` can run a whole race in node.
  Use plain `{x,y,z}` objects / small vec helpers there.
- Fixed-step simulation at **60 Hz** (`DT = 1/60`), rendering interpolated. The same step
  functions run in the browser and in the node gate.

## The feel (non-negotiable — this is what makes it CTR)

**Power slide + 3-stage turbo.**
- Two "shoulder" buttons, HOP_A and HOP_B (keyboard: `Space` and `Shift`; pad: RB and LB; also
  RT/LT are NOT shoulders — see Controls). Pressing either shoulder while steering = **hop**;
  landing with steer held = **power slide** in that direction. Slide persists while that
  shoulder is held; releasing it ends the slide.
- While sliding a **charge meter** fills (~0.9 s to full). The meter goes green → yellow → **red**
  in the last ~25%. Pressing the **other** shoulder while the meter is in the red window fires a
  **turbo** (stage 1 small, 2 medium, 3 big), resets the meter, and the slide continues. Up to
  3 turbos per slide. Pressing too early does nothing but resets? **No** — too early = fizzle
  (meter resets, no boost, black puff); letting it fill completely = **overheat** (black smoke,
  meter locked until slide ends). Too late / too early both show clear feedback: every misfire
  (fizzle, overheat, start-line over-rev) **backfires** — a bang (`backfire` SFX) and a tongue of
  flame + sparks + a black puff out of the pipes (`fx.backfire`, main.js `backfire()`).
- **Exhaust smoke** (2026-11-09, user ask): soft white vapour puffs out of the pipes and grows with
  the slide charge (and with the start-line rev), then turns to thick black smoke once it's misfired
  (overheat, fizzle, over-rev, a start stall). Every kart, AI included; no new draw calls (the fx
  pools), `playtest.mjs beach --perf` unchanged (grid 162 calls, mid 64/101, CPU p50 1.9 ms, GPU 0.66).
- `easyBoost` (on by default in Easy difficulty and the kid-assist setting): wider red window
  (last 45%) and no overheat.
- Exhaust flame colour shows the charge: none → blue-white while charging → orange in the
  red window → purple flames during stage-3 turbo. The kart visibly swings out ~25–35° into the
  slide, counter-steer tightens/loosens the arc (steer into slide = tight, away = wide).
- **Boost reserve**: turbos add to a reserve (seconds) that decays; stacking turbos, pads, jump
  landings all feed it; it raises top speed above base (base ~22 m/s, boost cap ~30 m/s, "super"
  (10 stars) raises base by 4% — was 8%, see **Balance**).
- **Hang-time turbo**: landing from ≥0.5 s of air gives a small turbo, ≥1.0 s a medium one.
- **Start boost**: press accelerate as "GO!" appears = turbo. The window depends on difficulty
  (`ai.js cfg.startWin`): Easy −0.5..+0.45 s (a kid can react to GO!), Medium −0.35..+0.3, Hard
  −0.25..+0.1. Mashing early = stall briefly (CTR style; disabled on Easy); holding it since before the
  countdown is not a mash. **Rev gauge** (race.js `revGauge`, 2026-11-09): a fresh accelerate press
  during the countdown revs the engine — the slide meter fills white→orange over |startWin[0]| s
  (exactly the hold that still boosts at GO), white exhaust grows and the engine note climbs. Holding
  past full = **over-rev**: that press can't boost any more, so it misfires right then (dark shaking
  meter, OOPS!, black smoke, a backfire + a pop every 0.5 s while held) and stalls at GO (not on
  Easy). Let go and press again to retry. The rule itself is unchanged: a 3300-case press/release
  sweep over all three difficulties matched the old boost/stall outcomes exactly. Local only (rev
  state isn't on the wire); `tools/shot-rev.mjs` screenshots + checks it, `node tools/check-rev.mjs` is the sweep. Under AUTO-GO the kart rolls by itself and the raw A/RT/↑ press
  (`ctrl.rev`; touch: the hop button) earns the boost.
- **Turbo pads** on tracks: instant medium turbo.

**The lean.** Racers lean INTO corners (body roll toward the turn centre, head looks into the
turn), exaggerate during a slide, bob on bumps, squash on landing, tuck forward during boosts,
flail when hit, cheer at the finish. The kart body rolls/pitches slightly with the suspension
and the wheels steer and spin. This is `animateRacer()` in `racers.js`.

**Karts are forgiving.** No damage model. Wall contact deflects and scrubs speed, never stops
you dead. Falling off the course (only possible on tracks that allow it) = a friendly helper
(Sootie on a cloud? a crane? owner's call) drops you back on the centre line within 1.5 s.

## Controls

| action | keyboard | gamepad (standard mapping) | touch |
|---|---|---|---|
| steer | ←/→ or A/D | left stick / d-pad | left-side ◀ ▶ buttons |
| accelerate | ↑ or W | A (0) or RT (7) | auto (always on for touch) |
| brake / reverse | ↓ or S | X (2) or LT (6) | ▼ button |
| hop / slide (shoulder A) | Space | RB (5) | ⤴ big button |
| turbo in slide (shoulder B) | Shift | LB (4) | ⚡ button |
| use item (hold ↓ to throw backward) | E or Enter | B (1) or Y (3) | 🎁 button |
| look back (an item fired while looking back goes backward) | (↓ throws backward) | stick / d-pad **down** (13) | |
| pause | Esc or P | Start (9) | ⏸ |
| mute / fullscreen | M / F | | |

Look back (2026-11-09): on a pad, brake is X/LT, so stick/d-pad **down** was free — holding it
swings the chase camera to the kart's nose facing back (`ChaseCam.back`, a hard cut) and sets
`ctrl.lookBack`, which main.js folds into `itemBack`: a Taco Bomb rolls backward, the bubble fires
backward (rocket/TNT/splat are unchanged). The stick must point mostly down (`ay > 0.65 && ay > |ax|`), so
a hard steering diagonal doesn't flip the view; off while paused or once the AI has your kart. Per player in
2P; online it rides the existing `back` flag of USE (no wire change). `tools/input-test.mjs` checks it.

Either shoulder starts a slide and the *other* one boosts, so both hands work. **Never bind
Ctrl** (Ctrl+W closes the tab — DAWG ARENA lost a week to it). `preventDefault` arrow keys and
Space so the page doesn't scroll. **Auto-accelerate** is a setting, default ON in Easy.
2P bindings (one keyboard split, own pads) are in **Two players**.

## Racers (characters agent)

9 racers, all unlocked from the start (it's for a young kid). A grid is still 8 karts: one of `BENCH` (the four baddies) sits each race out, random per race, the same one for a whole cup (`main.js` `fieldOf`, `M.cup.sitOut`); online the server's bot shuffle drops one. Stats 1–5 each for `speed`,
`accel`, `turn`, summing to 9 (balanced) — physics maps them to small deltas worth about the same race
time per point (**Balance** has the mapping and the measurements).
Family first: **Orion** (the hero kid — match his look in SO2 `src/player.js`/`art.js`),
**Sootie** (the family's black cat — SO2 `art.js` SYMBOL.life: near-black #2b2431 with mint-green
eyes), **King Dad** (bald, short black beard, crown, TV remote — SO2 `world.js` king), **Mum**
(Gemma — the rescue character from SO1, repo advicedawgg/super-orion `1.html`), plus four
Super Orion baddies with strong silhouettes picked from SO2's `ENEMY` table (e.g. grumblin,
hardhat, jelly, zapdrone, flapjack, prickle, hopper).

Two model tiers:
1. **Procedural (always built)**: chunky N64/CTR-style low-poly built from boxes/cylinders/
   spheres with canvas-drawn texture atlases, like SO2's Orion. ~1–3k tris per racer incl. kart.
   Since 2026-11-09 (user: "the low def ones can be retired") its DRIVER is only a stand-in while the
   HD one loads, the fallback if a GLB is missing, and `?hd=0` for debugging; the kart body is still this.
2. **HD (THE drivers, charfab)**: AI-generated textured GLBs in `assets/models/<id>.glb`, rigged
   (mixamorig) or static. Always on: the FANCY RACERS setting is gone (old saves' `hd`/`hdDefaultV` are
   ignored), test URLs load them too, the Time Trial ghost is one, and the portraits (HUD, menus,
   results, online) are rendered from them (racers.js `renderPortrait`: a stand-in portrait isn't
   cached while its GLB loads; hud.js `racersReady` settles after `hdPortraitsReady()` and screens re-ask).
   The game must still run perfectly with no GLBs at all.
   **Teardown** (racers.js `disposeTree`): an HD instance's geometry is the template's (`geometry.userData.hdShared`)
   and is kept; its skeleton is per instance and its bone texture is disposed. Before 2026-11-09 nothing disposed
   the skeletons (one GPU texture leaked per rigged HD racer per race: `leakcheck.mjs 3` textures 84 → 119 → 154)
   and the shared geometry was re-uploaded every race; now textures 49/49/49, geometries 130/130/130.
   **HD cost** (`playtest.mjs beach --perf`, Arc B60, HD vs the old procedural drivers on 2026-11-09): load 3.2 s
   (1.8), grid 152 calls (162) / 399 ktris (198) / GPU p50 3.71 ms (0.69), mid-race 66/96 calls (64/101) / 232 ktris
   (175) / CPU p50 2.3 ms (1.9) / GPU p50 2.34 ms (0.66), whole frame p50/p95 3.0/6.8 ms (1.8/4.6). Players were
   already on HD by default since 2026-09-25 (FANCY RACERS default ON).
   **Cheer hands** (2026-11-09): the rigs have no finger bones, so each hand's palm normal is measured from
   its mesh at load (`measureHand`: the flattest axis of the Hand-skinned vertices; the rest pose has the
   palms to the thighs, which picks the sign) and the cheer rolls the straight arm (¼ upper, ¾ forearm) and
   then the wrist (≤ 0.6 rad) to put the palm to the front. The old "thumbs forward" guess left one hand
   edge-on on most racers. Sootie's `armsUp` 0.4 → 0.7; Taj stays 0.45 (0.75 drags hair strands up the arm).
   `src/hdracers.js` (HD agent): `HD_MODELS`, `hasHD(id)`, `loadHDRacer(id, opts) → Promise<{root, rig}>`
   (root origin = seat contact, +Z forward, parented to `rig.driver`), `animateHD(rig, s, dt)` (same state
   as `animateRacer`), `preloadHD(ids)`. Only the DRIVER is swapped; the kart stays procedural.
   Provenance, tri counts and the pipeline: `assets/models/README.md`; viewer `hd.html`, `tools/shot-hd.mjs`.

### Roster (as built — `src/racers.js` `RACERS`, order = menu order)

| id | name | speed/accel/turn | kart / accent / trim | source look | kart flourish |
|---|---|---|---|---|---|
| `orion` | Orion | 3/3/3 | blue `#2f6fdc` / yellow `#ffd23f` / red `#c22532` | SO2 `player.js` + `orionAtlas`: blue star hoodie (star on the back too), brown hair tuft, red shorts | red rocket fins (flight-suit red+gold), reactor headlight, hood star |
| `sootie` | Sootie | 2/3/4 | pink `#ff6fae` / mint `#8ff0b4` / fur `#2b2431` | SO2 `SYMBOL.life`: #2b2431 fur, mint slit eyes, pink nose, white whiskers; SO1's white chest | cat ears on the nose, paw print on the hood, fish-bone badge; her tail curls out over the right side |
| `kingdad` | King Dad | 5/2/2 | red `#d0342c` / gold `#ffd23f` / blue `#2f6fd0` | SO2 `world.js` king: bald, short black beard, crown, blue gown, TV remote in his right hand | **size 1.1** kart; velvet throne with gold arch + finials; crown on the nose |
| `mum` | Mum | 2/4/3 | purple `#9b59d0` / yellow `#ffe066` / lilac `#f4ecff` | SO1 `MUM_FRAMES`: long brown hair, purple dress `#c46fd4`, white shoes; flower in her hair | whitewall tyres, big flower on the hood, picnic basket |
| `taj` | Taj | 3/4/2 | yellow `#ffc93c` / teal `#1fa59a` / white `#f4f4f4` | a smaller kid: fair skin, blue eyes, very long straight blonde hair (fringe, curtains, a two-piece sheet down his back that streams out with speed — `extraRefs.hair`), teal tee with a lightning bolt, denim shorts | hood lightning bolt, surfboard down the right side |
| `grumblin` | Grumbles | 4/2/3 | orange `#ff8a2a` / green `#4caf50` / slate `#3a3f52` | SO2 grumblin: green box, big white eyes, cross brows, one tooth | spare tyre on the back, bolted patches |
| `jelly` | Wibble | 2/2/5 | aqua `#2ec4e0` / pink `#ff8ad8` / pale `#fff0fb` | SO2 jelly: translucent pink bell, pale cap, hot-pink tentacles; floats over the seat, steers with two tentacles | clam-shell seat, bubbles on the hood |
| `zapdrone` | Zappy | 2/5/2 | charcoal `#2d3142` / cyan `#8fe3ff` / yellow `#ffd23f` | SO2 zapdrone: grey octahedron, red eye (with a friendly glint), two spinning energy rings, antenna bobble; hovers | glowing cyan strips, hazard chevrons, tesla coil |
| `prickle` | Prickles | 4/3/2 | lime `#7ed957` / wood `#8a5a2b` / cream `#f7eccb` | SO2 prickle: brown ball, cream spikes (back + top only), cream face patch | leaf spoiler, acorn on the nose, wooden bumpers |

Blurbs are in `RACERS[i].blurb`. `getRacer(id)` returns the entry (falls back to Orion).

### Racer API details (beyond the stub in Cross-module APIs)

- `buildRacer(id, { hd, paint })` → `{ root, rig }` (`paint`: `'gold'` | `'rainbow'` re-colours the kart body — the
  kart paints the O-T-R letters unlock, see **Modes and UI**; `PAINTS` lists them). Hierarchy: `root` (core sets position + yaw incl.
  drift swing) → `rig.offset` (per-racer size) → `rig.flip` (hit flip / spin-out / wobble, pivot at
  the kart's middle) → `rig.base` → wheels + `rig.body` (= `rig.kart`, suspension) → `rig.driver`
  (hip pivot) → torso → head. Don't transform anything below `root` from outside.
- `rig.wheels` = 4 Object3D at the **wheel centres** `[frontL, frontR, rearL, rearR]` (L = +X);
  `wheel.userData.radius` gives the contact offset (ground = centre.y − radius, in kart space).
- `rig.exhausts` = 2 anchors at the pipe tips; each anchor's **local −Z** points out of the pipe
  (back and up). Flames/smoke go there.
- `rig.head` = head group (TNT-on-head: put things at its world position + ~`rig.headH·size`).
  If an HD driver loads, `rig.head` is re-pointed at the HD head tracker.
- `animateRacer(rig, s, dt)`: every render frame, any dt (springs are sub-stepped). Reads the
  DESIGN state fields plus optional `slowT` (TV-remote wobble). `s.t` optional (falls back to an
  internal clock). Landing squash / hop stretch are detected from `air` transitions (landT not
  required). `hitT` in (0,1) = flip + spin + pop-up of `rig.flip`; `spinT` (seconds left) spins
  it 2 turns/s so it lands at 0 when `spinT` reaches 0.
- `renderPortrait(id, size, { bg = true })` → cached canvas (head + shoulders, 3/4 front; `bg`
  paints a kart-colour disc with a white ring — pass `bg:false` for transparent). One shared
  offscreen renderer; `disposePortraits()` frees it.
- `racerStats(root)` → `{ tris, draws }`; `disposeTree(root)` frees per-racer geometry (materials
  are shared across all racers — never dispose them).
- Cost: **12–16 draw calls, ~2.4–3.3k tris per racer** incl. kart (King Dad is the 16: gold crown
  + throne). Materials: 4 shared (`racer-paint`, `racer-matte`, `racer-glow`, `racer-jelly`; + `racer-gold` for the gold paint) +
  one 512×256 face atlas per racer. Colour lives in vertex colours.
- Preview: `racers.html` (`?grid=roster|poses|sheet|one&id=&pose=&cam=&p=&still=1`, header
  comment lists everything); screenshots: `node tools/shot-racers.mjs '<query>' out.png [W H]`.

## Items (items agent) — CTR's set, Orion-themed

**Files:** `src/items.js` (PURE sim: boxes, stars, roulette, every item, hits, spills, AI item
brain — the gate runs it), `src/itemviews.js` (THREE meshes/particles/sounds/shake, browser only),
`src/itemhud.js` (the item-slot widget hud.js hosts in `.hx-item`), `tools/check-items.js` (unit
checks the gate runs per track), `tools/shot-items.mjs` (screenshot every item state).
All tuning is in `items.js`: `IT` (sizes, speeds, times), `ODDS` (roulette by place), `AI_ITEM`
(AI use by difficulty).

Collected from breakable **? item boxes** (`track.itemRows`; pickup radius 1.9 m — generous;
respawn 3 s; rainbow instanced boxes, 1 draw call). A box starts the **roulette** (1.5 s, icons
whizz and slow down in the HUD) only if your slot is empty. Odds by race position (`ODDS`,
8-kart field; other sizes are mapped onto it): 1st gets taco/TNT/ice cream/shield, never
warp/super star/remote (measured: 7 % catch-up items for 1st, 76 % for 8th). One remote "pause"
at a time; one warp star in the air at a time.

**Stars ⭐ = Wumpa fruit.** `track.starRows` (instanced, 1 draw call incl. spilled ones; pickup
radius 1.7 m; a collected star respawns after 14 s). `kart.stars` caps at 10; **10 = Super**:
+4 % top speed (physics `T.STAR_BONUS`) and every item juiced. **A full kart (10) drives through stars
without taking them** (`IT.FULL_PASS`), so they stay for the pack (**Balance**). Getting hit spills the stars physics took
(flip 3, spin 1) as real stars that bounce out and can be grabbed by anyone (the victim after
1.3 s, others after 0.45 s; they blink out after 9 s).

| item (`id` = icon `assets/ui/item_<id>.png`) | as built | super (10⭐) |
|---|---|---|
| Taco Bomb `taco_bomb` | rolls **line of sight**: straight out of the kart's nose over the ground (ramps launch it, gaps swallow it; never follows a curve) at ≥36 m/s (owner speed + 10), goes off against a wall; ↓ + item rolls it backward at 16 m/s; explodes on contact (r 1.4 m) or after 170 m / 6 s; press item again to set it off early. Blast r 4.5 m flips everyone in it except the thrower | blast 7.5 m, bigger bomb |
| Cosmic Rocket `rocket` | locks the racer directly ahead (place − 1) the moment it's fired (`target.lockedBy++` → HUD warning + red reticle over the target), flies **line of sight** at ≥ target speed + 12 m/s: straight, turning toward the target only while it can see it (no wall/crest in between, `IT.LOS`), bursts on a wall; rises to meet it over jumps; hits anyone it touches (flip). No one ahead = flies straight 150 m. AI rockets on Easy steer weaker when the target is the kid | 3 rockets (×3 badge) |
| TNT Crate `tnt` | dropped 2.6 m behind (owner immune 1.2 s). Touching it puts it **on your head** (`kart.tnt = {t, hops, need:5}`): ticks 3-2-1 (big world-space number + HUD), **5 hops shake it off**, else BOOM (flip). A super star or a shield (popped) just knocks it away | **Nitro** `nitro`: explodes on contact, r 3 m (catches the dropper too) |
| Ice Cream Splat `icecream` | puddle dropped behind (r 2 m hazard, drawn 2.4 m): spin-out, then it's gone; lasts 35 s | r 3.1 m |
| Bubble Shield `shield` | `shieldT` 10 s absorbs one hit (physics pops it); a kart that touches the bubble is spun out and the bubble pops (physics `collideKarts`); while armed, **item fires the bubble forward** (↓: backward) — it spins out the first kart it touches | **gold** (`kart.shieldSuper`, wire flag 64), never times out: lasts until a hit pops it or it's fired, bonks touching karts without popping |
| Turbo Rocket `turbo` | `addBoost(2.2 s, tier 3, kick 6)` (purple flames) | 3.0 s, kick 8 |
| Super Star `superstar` | `invincT` 7 s: immune, top speed, bumps others into spin-outs (physics); knocks TNT off your head. **Sootie's spirit** (a little black cat, mint eyes, glowing) orbits you, gold aura + rainbow sparkles | 10 s |
| TV Remote `remote` | everyone else (unless shielded/starred) `wobble` → `slowT` 3 s, "pause" sign over their heads; event `remote` with `text: 'PAUSE ATTACK!'`; the HUD names whoever pressed it ("MUM PRESSED PAUSE!"), King Dad's "Everybody... PAUSE!" plays only when he's the one using it | 4.5 s |
| Warp Star `warp` | flies up the course at 60 m/s to the **leader** (lock-on warning for them), swerves into anyone it's about to pass (flips everyone in its path), done when it hits the leader. Not rollable in 1st | 85 m/s |

Hit reactions (physics `applyHit`): bomb/rocket/TNT/Nitro/warp = flip (1.2 s, −3 stars); ice
cream / fired bubble / super-star bump = spin (1 s, −1 star); remote = wobble. Shield and super
star are respected everywhere (a blocked hit emits `blocked` with `why: 'shield'|'star'`).

**AI item brain** (`items.aiControl`, called from the end of `ai.js drive()` — one line): thinks
every 0.7/0.4/0.22 s (easy/medium/hard); fires rockets at the kart ahead within 140 m, bombs at
someone ahead in its lane (≤45 m) or backward at a close chaser, drops TNT/puddles when someone is
3–20 m behind, raises the shield when a rocket locks on (P 0.3/0.65/0.95), turbos on straights,
uses super star / remote / warp soon; hops a TNT off its head (easy hops slowly and sometimes
eats the boom); sets off its own bomb when someone is in the blast. **Easy is gentle with the
player**: `mercy` 0.05 × the use chance on attacks aimed at the kid, weaker rocket homing on
the kid, never force-fires a homing item at the kid, and a 25 s break after the kid was hit.
Measured over 15 kid-bot races per difficulty (all 5 tracks × 3 seeds): AI item hits on the kid
per race easy 1.8 (1.0 of which is the mild remote wobble) / medium 4.1 / hard 2.7; AI-on-AI ~4 per
kart per race on every difficulty. Items are a catch-up equaliser like CTR: kid-bot mean place
medium 3.6 → 2.3, hard 7.3 → 5.7 with items on.

### Items API (for other agents)

```js
import { createItems, IT, ITEMS, ITEM_IDS, ODDS, AI_ITEM, trackPoint } from './items.js';
const W = createItems(race, { seed });   // race.items = W; race.addSystem(step) — the gate + main do this
W.give(kart, id, count?)   W.use(kart, back?)   W.hitKart(kart, kind, byKart, itemId)   W.roll(kart)
W.boxes / W.stars / W.spills / W.projs / W.hazards / W.stats    // plain data, read by the views
// controls: the control object may carry  item (held; edge-detected per kart)  and  itemBack (throw backward)
```
Kart fields added: `item` (id | null), `itemCount`, `roulT`/`roulDur` (roulette seconds left),
`tnt` ({t, hops, need, by} | null), `lockedBy` (homing projectiles on you), `lockDist` (m to the
nearest), `bomb` (your rolling bomb), `shieldArmed`, `_hitByT`.

**Events** — pushed to `race.events` as `{ type: 'item', e, kart, ...}` inside the sim step (so a
listener that reads `race.events` after `race.step()` or from its own `race.addSystem` sees them):
`box` {pos, roulette} · `roulette` · `got` {item, count} · `use` {item, super, back} (item `nitro`
for a super TNT) · `drop` {item, pos} · `star` {n, pos} · `super` (reached 10) · `spill` {n, pos} ·
`hit` {by, item, kind} · `blocked` {by, item, why} · `explode` {pos, r, item, big} · `fizzle` {pos,
item} · `lock` {by, item} (kart = the target) · `tnt_on` {by} · `tnt_tick` {n: 3|2|1} · `tnt_hop`
{n, need} · `tnt_off` {why: 'shaken'|'star'|'gone'} · `splat` {pos, by} · `shield_up` · `shield_fire`
· `turbo` · `super_star` {t} · `remote` {text, super, t} · `warp` {target} · `warp_hit` {by, pos} ·
`detonate`. Physics also reports the victim's kart events `hit`, `stars_lost`, `shield_pop`.
hud.js (UI agent) turns `remote`/`hit`/`super`/`super_star`/`blocked`/`tnt_off` into callouts
and `lockedBy`/`tnt` into the flashing "ROCKET! WATCH OUT!" / "HOP! HOP! HOP!" warnings;
itemviews.js adds only the player's own hit callout (`BOOM!`, `ZAPPED!`, `SPLAT!` … via `race.ui`).

**Browser wiring** (main.js, 7 marked lines): `IV = createItemViews({scene, fx, audio, chase,
chaseFor (2P: kart → that player's ChaseCam), visuals})`; `IV.attach(race)` in startRace **before** `compileAsync` (it makes one of every item
mesh visible for that call so no shader compiles mid-race); `IV.step(race.events, G.ff)` after
each step; `IV.update(dt, alpha)` each rendered frame; `IV.detach()` in endRace; the player's
control object gets `item: In item held || latched tap (G.pendI)` and `itemBack: brake > 0.3`.
`window.__OTR.items` = W, `__OTR.itemViews` = IV (`IV.boom(pos, r)`, `IV.info()`).
Sounds used: `item_box roulette (ticks slow down) item_get + vo_<item> star star_spill
bomb_roll (loop, follows the bomb) explode nitro rocket rocket_lock (beeps faster as it closes)
tnt_drop tnt_on_head tnt_tick splat shield_up shield_pop super_star meow remote vo_kingdad_remote
warp turbo3 vo_ouch vo_nice_shot vo_ten_stars` + `audio.bark(racer, 'hit'|'item'|'boost')`.
Explosions = pooled fireball + smoke ball + ground ring + a comic "BOOM!" sprite + fx bursts, and
camera shake scaled by distance to the player. No lights anywhere.

**Debug URL params:** `items=0` (items off: no boxes/stars/AI items; `race.noItems = true` does the
same at runtime — Time Trial), `give=<id>` (the player
gets it at GO; `give=nitro` = TNT + 10 stars), `refill=1` (…again every time the slot empties),
`stars=N` (player starts with N stars). E.g.
`?track=beach&skip=1&give=rocket&refill=1`.

**Verify:** `node tools/check.js` races every track with items ON (prints item stats per race,
checks items get picked up/used/land hits) and runs `tools/check-items.js` per track (20 checks:
star cap/Super, box roulette + respawn, odds by place, shield absorbs one, shield fire, TNT 5
real hops / 3-2-1 boom, Nitro + triple rockets, rocket homing across lanes, bomb roll/detonate/
backward, puddle spin, star spill + re-collect, remote, super star, warp path hits). `--noitems`
for the old item-less races. Screenshots: `node tools/shot-items.mjs [scenario…]` → `shots/items/`
(`--list`). **Cost:** idle items = **2 draw calls** (158 vs 156 at the grid, 74 vs 72 mid-race,
measured by toggling the item group), +~9k triangles; each live projectile/crate/puddle/bubble/
explosion part adds 1. Sim cost ~33 µs per 60 Hz step for 8 karts in node.

## Balance (balance agent — `ai.js`, tuning in `physics.js`/`items.js`, `tools/balance.js`)

Everything here is measured with **`node tools/balance.js`** (N seeded headless 8-AI races per track per
difficulty through the real modules, the real roster parsed from `racers.js`, a rotated shuffled grid so
every racer starts from every slot; worker threads, ~0.4 s/race/core; `--kid`, `--wobbly`, `--regress`
(race time per stat point from random stats), `--flat` (all 3/3/3 control), `--set T.X=…` experiments —
header of the file). N=48 per track leaves ±5 % binomial noise per cell (±2 % on ALL): judge ALL and mean
place, re-run a noisy cell with fresh `--seed0`.

**Why it was broken.** Physics had no cost for cornering and the AI holds its line, so lap time was top
speed + boosts: `speed` was worth ~4 s/race per point, `accel` and `turn` ~0 (`--regress`). And the
leader took every star it drove through, reached 10 by lap 2 and kept a +8 % Super for good (only the
winner was ever Super: 1st 59 % of the race, 4th 1 %). King Dad (5/2/2) won 55–62 % of all races on
every difficulty, the 2-speed karts 0–2 %, and the field finished ~20 s apart.

**Stat mapping** (`T.STAT_*`, per point away from 3; tuned so a point of any stat is worth about the same
race time — `--regress` ≈ −0.6…−0.7 s/point each on Medium):
| stat | effect | 1 ↔ 5 |
|---|---|---|
| speed | top speed and boost cap `STAT_SPEED` 0.0065 | ±1.3 % (21.7 ↔ 22.3 m/s) |
| accel ("ZOOM") | acceleration `STAT_ACC` 0.13 (off the line, out of hits/spins/walls/sand), turbo/pad kick `STAT_KICK` 0.12, boost reserve seconds `STAT_BOOST` 0.12 | 0→90 % 2.4 s ↔ 1.4 s |
| turn | slide top speed `STAT_DRIFT` 0.02 (× `DRIFT_SPEED` 0.97, capped at 1), corner-scrub reduction `STAT_GRIP` 0.4; turn RATE stays `STAT` 0.03 (feel) | slide 20.5 ↔ 22.0 m/s |

**Corner scrub** (new, `T.CORNER`): outside a slide, lateral accel v·ω above 12 m/s² costs up to 7 % of top
speed at 32 m/s² (full lock at full speed); turn 5 loses 20 % of that, turn 1 140 %. The CTR feel is
untouched (slides/turbos/hops are the same numbers); it just means hauling the stick round a hairpin at
full speed isn't free, so the slide and the TURN stat pay. `cornerF` on the kart; self-tested.

**Star economy.** `T.STAR_BONUS` 0.08 → **0.04**, and **a kart at 10 stars drives through stars without
taking them** (`IT.FULL_PASS`, also spilled ones), so they're left for the pack; the AI now detours for
stars (below). Measured: Super time of the karts finishing 1st/4th/8th went 40/2/0 % → 42/9/2 % (Medium),
winner still usually Super (it's the reward), field spread below.

**AI** (`DIFFICULTY` in ai.js; the item brain is still `AI_ITEM` in items.js):
| | easy | medium | hard |
|---|---|---|---|
| pace / P(slide) / P(turbo) | 0.86 / 0.45 / 0.4 | 0.94 / 0.8 / 0.72 | 1.0 / 1.0 / 0.93 |
| rubber band vs the human (× pace at full effect) | ahead 0.84 by 60 m, behind 1.24 by 50 m | 0.92 / 1.1 over 100 / 110 m | 0.96 / 1.06 over 110 / 130 m |
| `catchup`: EVERY kart (AI or human, offline) behind the race leader gets top speed × (1 + lift), ramped from → full | +10 %, 25 → 140 m | +8 %, 30 → 160 m | +6 %, 40 → 180 m |
| `grab`: sideways detour for a ? box (empty slot) / star (< 10) | 2 m | 3.5 m | 5 m |
| `dodge`: P(notices a puddle/TNT/Nitro ahead, or a bomb/bubble rolling back, and steers round) | 0.25 | 0.7 | 0.95 |
- Slides end early when even full counter-steer would carry the kart into a wall / off a `fall` edge
  within 0.5 s (road curvature included) — castle hard walls went 6.1 → 0.5 per kart per race, no slide
  runs off Star Road. It swerves wider round a kart that's crashed/spinning/much slower (no pile-ups).
- Hard AI: ~2.0–2.6 turbos per slide (castle's maze ~1.0), 0 reversing, 0 stuck, ~0.1 walls/kart.

**Kid assist** (the player, `kart.assist` = KID HELPER, default on; Easy only when nothing says otherwise, e.g. test URLs; `ai.js kidAssist`, applied by race.js
before physics so the bots get exactly what a kid gets): (1) a nudge back toward the road when the kart
is predicted to leave it within 0.7 s (≤ 0.5 steer, never fights a kid already steering back harder);
(2) toward a `fall` edge (1.0 s ahead; on a jump run-up/in the air 1.9 s, i.e. aim the landing) it blends
up to 85 % of the stick toward the road — a firm hand; (3) sand/grass cost 70 % of their slowdown
(`T.ASSIST_OFFROAD`, sand 0.64 → 0.75). Auto-accelerate stays the menu's setting (on in Easy).
**Bots** (`tools/kidbots.js`): `kidBot` (the gate's kid: never slides, loose line) and `wobblyKid` (0.25 s
late, wandering ±0.5 noise, a full-lock yank every ~5 s, hop mashing). The gate races the wobbly kid on
Easy on every track: must finish, ≤ 1 fall, < 15 s behind the winner.

**Measured** (balance.js, items on, N=48/track/diff; before = commit a3c1047, N=24):
| | before | after |
|---|---|---|
| win share range, ALL tracks — easy / medium / hard | 0–55 % / 0–62 % / 0–57 % (King Dad) | 10–15 % / 7–17 % / 9–18 % |
| mean place range (4.5 = fair) — medium | 1.5 (King Dad) … 6.4 | 4.3 … 4.8 |
| AI field gap 1st→8th, mean — easy / medium / hard | 21 / 20 / 18 s | 8.9 / 8.5 / 8.7 s |
| kid bot on Easy: wins, margin, AI within 5 s of it | 83–100 %, by 8–14 s, 0–0.5 | 98–100 %, by 1.7–2.5 s, 4.6–5.9 |
| kid bot on Medium: wins / podium | 8–50 % / 50–88 % | 25–50 % / 58–79 % |
| kid bot on Hard: wins / mean place | 0–8 % / 4.2–6.8 | 0 % / 6.5–7.8 |
| wobbly kid on Easy: behind the winner, falls per race (Star Road) | 8–25 s, 5.3 | 1.9–2.9 s, 0.1 |
Per-track cells still show 20–30 % outliers at N=48 (e.g. Grumbles 29 % on ice medium); re-run with fresh
seeds at N=96 they come back 10–16 % — noise, not a racer. Castle stars are still collected less (its
rows sit off the slide lines): 6.6/kart vs ~11–13 elsewhere.

## Tracks (tracks agents)

Built from a closed spline of control points, each with `{x, y, z, w (road width), bank}`, plus
per-segment tags — see **Track data format** below (the contract for tracks agents). `track.js`
samples it (every ~1 m) and answers `project(pos, hint)` → `{i, s, lat, y, cy, onRoad, surface,
hw, limL, limR, wallL, wallR, gap, tx, tz, lx, lz, tb, slope, noRespawn, tunnel}`. Themes from the
Super Orion worlds:

1. **Bubbly Beach** — easy, wide, gentle sweepers, a jump over a lagoon inlet, palm trees.
   *As built:* 1004 m, road 16–18 m, anticlockwise. Hidden shortcut, the SANDCASTLE CAVE (`branches`
   id `cave`, 2026-10-29): a gap in the inside fence on the shore straight's last bend (`from` 5.25, side L)
   and a star trail lead to a giant sandcastle inside the Lighthouse Hairpin; a turbo pad shoots you through
   its crumbly sand door (scenery only: it bursts into sand chunks + a dust puff when a kart reaches it and
   builds itself back 3.5 s after nobody is within 26 m) into a 32 m straight, torch- and shell-lit cave
   (`tunnel`, roof 9.4 m, walls `none` with 1 m shoulders), a second pad shoots you out, and a r=80 m left
   rejoins the hairpin's exit (`to` 9.85). 140.6 m vs 211 m of main road, 12 m wide, tightest r=26 m, no
   gaps (nothing to fall into). Measured: solo lap saving hard 2.46 s (40.0 vs 42.5 s), medium 2.81 s (43.0
   vs 45.8 s); natural take rate over 6 seeds × 8 AI × 3 laps: easy 0 %, medium 28 %, hard 51 %, max stuck
   0.2 s. Scenery: castle (1 mesh, casts shadow) + glow (torch flames, shell lamps) + door, + chunks + dust
   only while bursting; `playtest.mjs beach --perf`: grid 160 → 162 calls, mid p50/max 63/98 → 64/101
   (67/101 forced through the cave), render CPU p50 1.7 → 1.8 ms, GPU p50 0.67 → 0.66 ms.
2. **Ice Cream Peaks** — snowy ice-cream mountain, hairpins that teach sliding, a big jump.
   *As built:* 1123 m, road 14–18 m, clockwise (mostly RIGHT turns). Vanilla Sweeper → a 0 → 21 m
   climb up Strawberry Peak (pad) → Sprinkle Hairpin (r≈19, 180°) → summit ridge → pad-fed jump
   off the Cherry Scoop (vy 10 into a downhill: ~1 s air = hang-time turbo) → downhill swoop and
   S-bends beside the chocolate river → Cherry Bend (180°) over the humped Wafer Bridge (`raised`).
   Offroad snow; candy-cane/waffle/wafer walls. AI laps 43–62 s. Hidden shortcut, the WAFER LEAP (`branches`
   id `wafer`, 2026-10-29): coming out of the S-bends, a gap in the inside (right) fence (`from` 18.75, side R)
   and a star trail lead to a pink-and-cream wafer-biscuit ramp behind a cluster of giant cherry-topped scoops
   inside Cherry Bend; its turbo pad (10 of the 12 m) flings you over the chocolate river (a `needsBoost` 19.7 m
   gap, vy 9 off a 3 m lip: needs ≥ 24 m/s, so no pad = splash, and the rescue drops you on the main road 6 m
   before the fence gap in 1.2 s) onto a wafer landing, and a r≈20 m right puts you on the start straight's
   right lane (`to` 23.85). 121.1 m vs 190.9 m of main road, 12 m wide, tightest r=17.8 m (before the pad).
   Measured: solo lap saving hard 2.79 s (44.5 vs 47.3 s), medium 3.46 s (47.8 vs 51.3 s); natural take rate
   over 6 seeds × 8 AI × 3 laps (items on): easy 0 %, medium 17 %, hard 49 %, max stuck 0.2 s; forced through
   it, hard AI splash 2/144 laps without items (they cut the r≈18 m turn and run the pad's inside edge) and
   ~6/144 with items (mostly item hits in mid-air). Scenery: wafer sides + front faces (1 textured mesh, no
   shadow), its candy-striped lip shares the Cherry Scoop's lip mesh, 6 scoops (2 stacked) + cherries join the
   instanced props, ramp rails use the `wafer` wall; `playtest.mjs ice --perf`: grid 153 → 153 calls, mid
   p50/max 58/81 → 61/76 (60/74 forced through it), render CPU p50 1.7 → 1.7 ms, GPU p50 0.71 → 0.73 ms.
3. **Taco Volcano** — lava rivers, rock bridges, ramps, a tunnel through the volcano.
   *As built:* 1152 m, road 15–18 m, anticlockwise. Salsa Sweeper → Lava Leap 1 (12 m gap, pad) →
   climb to the Chilli Hairpin mesa (y 10) → down past the volcano (pad) → the ~150 m Taco Tunnel
   through its flank → the Rock Bridge over the lava lake (`raised`, `wall: 'fall'` both sides —
   the only place you can fall in) → S-bends → Taco Turn → Lava Leap 2 onto the start straight.
   Offroad rock; basalt walls, chili hazard stripes by the lava. AI laps 42–63 s. Hidden shortcut, the CHILLI
   CRACK (`branches` id `crack`, 2026-10-29): just as the Chilli Hairpin starts its climb, a glowing gap in the inside
   (left) wall, flanked by two crystal-topped rock pillars, and a 5-star trail (`from` 7.7, side L) lead into a narrow
   crack between jagged lava-rock walls with a glowing seam (branch walls `none`, the scenery draws them: 6.2 m on
   the outside, 3.8 m on the inside so the chase cam on the chord isn't buried) that runs a flat (y ≈ 8) left U round
   a crystal-studded rock spire instead of climbing the mesa; a turbo pad (7 of the 10 m) shoots you out onto the
   hairpin's exit (`to` 11.9). 110.5 m vs 184.9 m of main road, 10 m wide, tightest r=18.4 m at the turn-in, then
   r≈27–33; no gaps (nothing to fall into); junction points banked along the branch's own heading (max Δy 0.20 m).
   Measured: solo lap saving hard 2.78 s (45.8 vs 48.5 s), medium 3.38 s (49.0 vs 52.4 s); natural take rate over
   6 seeds × 8 AI × 3 laps (items on): easy 0 %, medium 27 %, hard 44 %, everyone finishes, nobody stuck or
   rescued on the branch (max stuck 0.8 / 1.5 s medium / hard vs 0.2 s without it, and 9 vs 2 medium rescues, are
   race-to-race variance at the S-bends, Taco Turn and the lava leaps). Scenery `chilliCrack` (scenery/volcano.js):
   rock walls + spire + pillars in 1 textured mesh (no shadow), seams + crystals in 1 unlit mesh; `playtest.mjs
   volcano --perf`: grid 153 → 152 calls, mid p50/max 64/81 → 64/81 (64/79 forced through the crack), render CPU
   p50 1.7 → 1.7 ms, GPU p50 0.73 → 0.74 ms.
4. **King Dad's Castle** — courtyard + castle halls, banners of King Dad, tight technical turns.
   *As built:* 1102 m, road 13–15 m, twilight with a big smiling moon. Forecourt start (bunting in the
   family colours, BBQ, the LOST SOCKS pile, washing line) → DRAWBRIDGE over the moat (a small hop at
   its end) → gatehouse → the roofed GREAT HALL (`tunnel`; banquet tables are the barrier, torches,
   King Dad portraits + banners, chandeliers, his giant armchair throne with the TV remote, "DAD'S
   CHAIR — DO NOT SIT", a TV) → right out of the side door, under the tower bridge → the SPIRAL
   RAMP: a 300° climbing right-hander (r 27, 0.8 → 12 m, `raised`) round the Remote Tower (a giant
   TV remote on its roof) that exits OVER its own entrance (`bridge`) → north + east BATTLEMENTS
   (crenellated parapets, no falls) → sally ramp down and a pad-fed JUMP over the moat (13 m gap,
   ~1 s air) → the GARDEN MAZE (hedge walls, 90° zig-zags, Sootie topiary, fountain) → King's
   Hairpin → forecourt. Offroad grass (the hall's is `dirt` wearing the tiled floor). Walls are all
   `none`: the scenery draws the boundary to match a scenery-only `look` tag on the points
   (`court/drawbridge/gate/hall/ward/tower/battlement/ramp/hedge`). AI laps 41–61 s. Hidden shortcut, KING DAD'S SECRET
   GALLERY (`branches` id `gallery`, 2026-10-29): just past the spiral exit, the north battlements' inside (right)
   parapet has a gap between two gold-balled posts and a 5-star trail (`from` 21.2, side R). Behind it a covered
   portrait gallery on stone arches cuts diagonally across the inner ward, 12 m up, to the top of the sally ramp
   (`to` 27.7). Its door is a giant wide King Dad portrait (curtains, crown wallpaper) in a gold frame that swings up
   into the gallery when a kart on the branch comes within 34 m (scenery only, springy close 1.2 s after). Inside
   it's 65 m long (roof 9.4 m), with King Dad portraits, banners, torches, two chandeliers, lit windows outside, a
   tiled floor (`surf: 'dirt'`, no kerbs) and three turbo carpets (pads 8 of the 11 m). 164.0 m vs 203.2 m of main
   road (s 484 → 687), 11 m wide (offL 2.5 so a kart on main's shoulder past the long, shallow mouth goes back to
   main), tightest r=20.7 m, `raised`, no gaps. The main parapet opens where `track.OPENL/OPENR` say (scenery,
   inert on unbranched tracks). Measured: solo lap saving hard 1.75 s (42.4 vs 44.1 s), medium 2.33 s (45.4 vs
   47.7 s). Natural take rate over 6 seeds × 8 AI × 3 laps (items on): easy 0 %, medium 28 %, hard 46 %. Everyone
   finishes, max stuck 0.2 s. There was one easy moat-jump rescue (seed 3, a kart that never took the branch; 0
   without the branch, so it's race variance). Scenery `secretGallery` (scenery/castle.js): everything in
   existing buckets/instances. The door is its own mesh (+1 call). `playtest.mjs castle --perf`: grid 169 → 168
   calls, mid p50/max 71/98 → 70/89 (70/99 forced through the gallery), render CPU p50 2.1 → 2.1 ms, GPU p50
   0.80 → 0.83 ms.
5. **Star Road** (secret, unlocked by winning the Orion Cup) — rainbow road in space, can fall off.
   *As built:* 1227 m, road 14–17 m, `secret: true`, `terrain: false`. Two space-waves (a hop off
   the second) → Comet Hairpin (walled) → the RAINBOW DROP (`wall: 'fall'`, cloud shoulders, a star
   gate jump over a 10 m gap) → THE HELIX: a banked right-hand corkscrew winding 450° down round
   itself (8 m per turn, `bridge`) → the STARDUST BRIDGE (no walls) right under the start grid →
   the MOON LOOP (270° left round a moon with a face) → climb back to the start. The road is the
   engine ribbon with its Lambert material patched (`onBeforeCompile`, cached key) into rainbow bands
   + a scrolling glow; the scenery adds the road's glowing edges + dark underside (visible from the
   helix below), glowing rails where the data says `rail: 'glow'` (physical wall `none`), chase-
   light studs on `fall` edges, planets, a ringed planet, an asteroid ring, shooting stars, the
   giant Sootie constellation (mint eyes), rainbow hoops and floating stars. 24 collectible stars
   only: more and the leader's permanent 10-star Super split the easy field > 35 s (that was with the
   old +8 % Super; see **Balance** for the star economy now). AI laps 43–67 s. Hidden shortcut, the WARP RIBBON
   (`branches` id `warp`, 2026-10-29): landing off the second space-wave, the Comet Hairpin's inside (right) rail has a
   gap (`from` 6.3, side R) with a 5-star trail into it, under a big spinning rainbow STAR GATE (gold stars on its rim)
   that you can see from the run-in; behind it a narrow glowing ribbon (same rainbow road, glowing rails both sides,
   walls `none`) cuts straight across the inside of the hairpin through a tunnel of 7 warp rings whose colours chase
   toward the exit, over a turbo pad (7 of the 10 m), and rejoins on the right lane at the top of the Rainbow Drop
   (`to` 9.95). 124.2 m vs 171.0 m of main road (s 221 → 392), 10 m wide, climbs 5.9 → 15.0 m (≤ 12 %), tightest
   r=32 m, no gaps. Its points are a Hermite chord resampled every ~9 m, the ones over the main road sitting in main's
   banked surface plane along the ribbon's own heading (max Δy 0.236 m); `offL` 3 at both ends (the side facing the
   main road) lengthens the junction zones so a kart riding main's 1.5 m inside shoulder past a mouth slides back onto
   main instead of being carried down the ribbon. Measured: solo lap saving hard 2.19 s (48.1 vs 50.3 s), medium
   2.65 s (51.9 vs 54.5 s); drive-through 2.1 s / 50 m ahead; natural take rate over 6 seeds × 8 AI × 3 laps (items
   on): easy 0 %, medium 22 %, hard 53 %, everyone finishes, 0 rescues, max stuck 0.2 / 1.2 s medium / hard (1.2 s
   without the branch too). Scenery `warpRibbon` (scenery/star.js): body + rails join the existing buckets/posts, the
   main road's rail and glowing edge break across both mouths (`track.OPENL/OPENR`, inert unbranched), floating deco
   stars skip the ribbon; star gate +1 mesh, warp rings +1 instanced mesh; `playtest.mjs star --perf`: grid 151 → 152
   calls, mid p50/max 60/74 → 59/73 (58/77 forced through it), render CPU p50 1.8 → 1.7 ms, GPU p50 0.62 → 0.62 ms.
6. **Jungle Jumble** — a sunny, friendly jungle: a big waterfall, a temple with Sootie's face, a rope bridge, hippos.
   *As built (2026-10-29):* 1173 m, road 13–17 m (the rope bridge 13), clockwise (mostly RIGHT turns). Start straight
   north toward the WATERFALL ROCK → the Waterfall Hairpin (right, 180°, r≈33–41: a 3-turbo slide) → back south → the
   Parrot Sweeper (left, r≈29) → the straight ~50 m SOOTIE TEMPLE tunnel (`tunnel`, roof 9.6 m, walls `none`, a pad
   inside): a stepped sandstone temple with a big carved Sootie face over the door (charcoal fur, glowing mint eyes, pink
   nose, white whiskers, cat ears), two mint-eyed stone kitties by the door, her tail curling over the exit → the ROPE
   BRIDGE over Hippo River (`raised`, sags 2.2 → 1.9 m, walls `none`: the scenery's posts, sagging rope rails, nets and
   anchor posts) → the Coconut Hairpin (right, 180°, r≈28–33) → a pad-fed HIPPO HOP over the river (10 m gap, vy 9,
   clears from 14 m/s, 0.7 s air at 22 m/s) → the Banana S-bends (r≈25–30) → Mango Corner → the line. Offroad grass (the
   `jungle` texture), `mud` on the hop's run-up; walls `bamboo`, `mossy` on the hairpin's inside. Hippos bob in the
   river, turtles sit on logs in the creek the falls feed, lily pads, parrots perched and circling, flower garlands over
   the start straight. AI laps (gate, seed 1): easy 55–60 s, medium 48–55 s, hard 45–52 s. Hidden shortcut, BEHIND THE
   WATERFALL (`branches` id `falls`, 2026-10-29): on the start straight, as the hairpin comes up, a gap in the inside
   (right) bamboo fence (`from` 2.14, side R) between two mossy boulder piles and a 5-star trail lead onto a stone
   causeway across the waterfall's pool (`raised`, walls `none`, scenery kerb stones) and straight through the falling
   water (a scrolling transparent curtain; a kart crossing it throws up a burst of drops) into a wet, glow-lit cave
   (`tunnel`, roof 9.6 m, 1 m shoulders; glowing bracket fungi, glow-worms, mint crystals, walls lifted ×1.75 because the
   rock shades its own inside) that U-turns (r 23) inside the mossy rock filling the hairpin and lets you out onto the
   return straight (`to` 11.61). 197.1 m vs 265.5 m of main road (s 85 → 351), 11 m wide, tightest r=17.1 m (the S out
   of the fence gap), no gaps, no pads; junction points on main's banked surface (max Δy 0.052 m). The hairpin sits 50 m
   north of the first draft so the entry is 85 m after the line: the gate's drive-through test starts 80 m before the
   entry and failed with the entry 35 m after it. Measured: solo lap saving hard 2.77 s (46.5 vs 49.3 s), medium 2.54 s
   (50.5 vs 53.1 s); drive-through 2.3 s / 54 m ahead; natural take rate over 6 seeds × 8 AI × 3 laps (items on): easy
   0 %, medium 30 %, hard 51 %, everyone finishes, 0 rescues, max stuck 0.5 s. Scenery (`scenery/jungle.js`): 24 draws /
   235k tris (+1 Points only while a splash is flying). `playtest.mjs jungle --perf`: grid 155 calls, mid p50/max 67/123,
   429 ktris mid (the others 130–307: the instanced jungle trees + their shadow pass), render CPU p50 2.9 ms at the grid /
   2.0 ms mid, GPU p50 0.84 / 0.90 ms; 2P grid 277, mid 115/167, GPU 1.38 ms. Not in the Orion Cup (Quick Race, Time
   Trial, 2P and the online rotation).
7. **Toy Box Turbo** — racing tiny across a giant kid's bedroom at night-light time: an orange toy-car track, a book ramp, the desk, the bed, a slide.
   *As built (2026-10-29):* 1185 m, road 14–16 m, clockwise (mostly RIGHT turns), `theme: 'bedroom'`. The room is scenery
   (mx −180..180, z −150..160, ceiling 110 m: wallpaper, a dark-blue ceiling of glow-in-the-dark stars, the window with the
   real sky dome through it, curtains, posters, a moon night-light, door, bookshelf, toy box, teddy). The main road is laid
   like a toy track by a turtle in the data file (`lay()`: straights + arcs, a point every ≤ 14 m / ≤ 22.5° — three points per
   90° had turned the r 28 corners into r 16). Start straight north along the west wall → Block Corner (right) → the BOOK
   RAMP (67 m, 0.3 → 13 m, smoothstep, max 31 %, `raised`, pad at its foot, stacked books underneath, `books` fence) → along
   the DESK (giant crayons, studded bricks, a brick tower, the warm desk lamp with a light pool, a pencil cup, a drawing;
   `pencils` fence, offroad `dirt` wearing `wood`) → pad → the DESK JUMP onto the bed (10.5 m gap, 13 → 10.9 m, vy 10: clears
   from 10 m/s, 0.8 s air at 22) → over the quilt (offroad `quilt`, walls `none`, the quilt puffs only away from the road)
   past the pillow where SOOTIE sleeps curled up (charcoal, closed ‿ eyes, pink nose, tail round her, breathing) → Pillow
   Turn (right) → the SLIDE down beside the bed (52 m, 10.9 → 0.3, yellow chute + its tower and ladder, `slide` rails) →
   the floor beside the bed (the dangling quilt is the right-hand boundary) → the Foot-of-the-Bed Sweeper (180° right,
   r 61, round the bed's ROUND foot: a square foot's corners stuck into this road) → up the bed's other side → Desk Corner
   (left) → along the front of the desk → onto the PLAY RUG (a canvas town map) for the Rug Wiggles → Toy Box Turn → home.
   Offroad `carpet` (new surface 0.66; `quilt` 0.62), walls `blocks` (wooden toy blocks). The water plane is an invisible
   helper floor at −1.6 (falling into the desk jump's gap = the helper carries you across); the scenery hides it, the gap
   faces, and flattens the terrain's pit under the gap. AI laps (gate, seed 1): easy 54–59 s, medium 49–55 s, hard 47–54 s.
   Hidden shortcut, UNDER THE BED (`branches` id `underbed`, 2026-10-29): just off the slide, a 5-star trail leads to a gap in
   the dangling quilt on the right (`from` main `at` ≈ 37.2, side R); an S takes you in under the bed, a r 43 U-turn
   (concentric with the r 61 sweeper outside, so the junction projection stays continuous — a straight run across under the
   bed lost the main road's local minimum and failed the gate) runs through the dusky space under the slats past the lost
   toys, dust bunnies and the glow-in-the-dark LOST SOCKS pile lit by a toy torch, and an S out through the quilt on the
   other side rejoins the right lane going north (`to` ≈ 53.2). 234.7 m vs 285.1 m of main road (s 468 → 753), 11 m wide,
   tightest r 21.2, `tunnel` (slats 8.7 m over the road), walls `none`, no gaps, no pads; junctions on main's flat road
   (Δy ≤ 0.12 m). Measured: solo lap saving hard 2.51 s (47.5 vs 50.0 s), medium 2.45 s (50.9 vs 53.4 s); drive-through
   2.2 s / 57 m ahead; natural take rate over 6 seeds × 8 AI × 3 laps (items on): easy 0 %, medium 32 %, hard 45 %,
   everyone finishes, max stuck 0.6 s, 1 rescue each on easy and hard, 0 on medium. Scenery
   (`scenery/bedroom.js`): 20 draws / 74k tris, nothing adds a light (glow = MeshBasic). `playtest.mjs bedroom --perf`:
   grid 154 calls, mid p50/max 61/113, 153 ktris mid, render CPU p50 2.3 ms at the grid / 1.7 ms mid, GPU p50 0.65 / 0.70
   ms; 2P grid 281, mid 105/156, GPU 1.07 ms. Not in the Orion Cup (Quick Race, Time Trial, 2P and the online rotation).
   The tracks screen goes 4 across for 7–8 tracks (`.tgrid.n7`), else the 7th card fell off the bottom at 1280×800.

A **lap** = crossing the start line after passing all checkpoints in order (the track defines
them as `s` values). 3 laps. Race positions from `(lap, s)`. Offroad (grass/sand/snow) slows
you (~35%) but never stops you; each track tags its offroad surface.

## Track data format (core owns; tracks agents author against it)

A track is **one data-only module** `src/tracks/<id>.js` exporting a plain object, registered in
`src/tracks/index.js` (import it, append to `TRACKS`; the gate then races it). Worked example:
`src/tracks/beach.js`. Everything is metres; the loop is closed automatically (don't repeat point 0).

```js
export default {
  id: 'beach', name: 'Bubbly Beach', theme: 'beach',   // theme → src/scenery/<theme>.js + trackmesh THEMES
  music: 'beach', laps: 3,
  width: 17,                    // default road width (per-point `w` overrides, smoothly interpolated)
  offroad: 'sand',              // default offroad surface name (physics SURFACES in track.js: sand, grass,
                                //   snow, mud, dirt, ice, rock, lava, space — add yours there with a speed factor)
  defaults: { offL: 9, offR: 9, wallL: 'fence', wallR: 'fence' },   // inherited props, see below
  env: { skyTop, skyHorizon, fog, fogNear, fogFar, sunDir: [x,y,z], sunColor, sun, hemiSky, hemiGround, hemi,
         clouds: true,          // all optional; trackmesh THEMES[theme] gives the defaults
         sky: 'sky_beach', skyShift: 0 },   // optional painted 2:1 panorama (assets/tex/<sky>.jpg), see below
  tex: { road: 'road_beach', ground: 'sand', water: 'water', <surfaceName>: '<texName>' },   // optional
  water: { y: -1.4, color, tint },   // optional sea/lake plane. Touching it off-road = rescue. Omit for none.
  terrain: { base: 0.2, shore: 70, dunes: 1.6, cell: 4.5, grass: { above: 1.6, color },
             carve: [{ type: 'lake', x, z, r, depth }, { type: 'channel', pts: [[x,z],…], w, depth }],
             hills: [{ x, z, r, h, color? }],            // cos² domes (h < 0 = a crater), see below
             colors: { ground, wet, deep } },           // terrain vertex tints (default: beach sand/wet sand/teal)
  points: [ { x, z, y, w, bank, …inherited props }, … ],   // DRIVING ORDER. Point 0 = start line.
  start: 0,                     // optional: `at` of the start line (default point 0)
  gaps:  [{ from: 12.06, to: 12.4 }],      // no road here (jump over water/void); needs a jump lip just before
  jumps: [{ at: 12.04, vy: 9 }],           // ramp lip: a kart crossing it on the road is launched at ≥ vy m/s up
  pads:  [{ at: 11.45, lat: 0, len: 7, w: 4.5 }],          // turbo pads (medium turbo)
  items: [{ at: 1.3, n: 4, lat: 0 }],      // item-box ROWS across the road (n defaults from width)
  stars: [{ at: 7.1, lat: 4.5, n: 6, spacing: 3.5, curve: 1.5 }],   // star rows ALONG the road (curve = sideways bow, m)
  checkpoints: [2.5, 6, 9.5, 14],          // optional `at`s; default = checkpointCount (8) evenly spaced, never in a gap
  noRespawn: [{ from, to }],               // optional stretches where the rescue must not drop you
  branches: [{ id, points, … }],           // optional shortcuts — see "Branches (shortcuts)" below
  letters: [{ at, lat, y?, route? }, …],   // the O-T-R letters, in that order — see "O-T-R letters" below
  crates: [{ at, lat, route? }, …],        // Time Crates (Time Trial) — see "Time crates" below
  relic: { plat, gold },                   // Time Crates medal targets (relic time, s) — measured, see "Time crates"
};
```

**Positions along the track are authored as `at` = control-point index + fraction** (`12.5` =
halfway from point 12 to point 13) — you think in your own points, not in metres. `track.sOf(at)`
converts to `s` (metres from the start line).

**Control points** `{ x, z, y=0, w=width, bank=0 }`: centripetal Catmull-Rom through all of
them. `y` = road height (hills, ramps); `bank` in **degrees, + = leans into a LEFT turn** (left
edge low). Banking pivots on the low (inside) edge, which stays at `y`; the outside rises.
Beyond the road edges the offroad stays level at the edge height. `+x` is to the LEFT of a kart
driving `+z` (Y up, forward = `(sin yaw, 0, cos yaw)`, left = `(fz, 0, −fx)`, `lat` + = left).

**Inherited props** — set on a point, they hold for every following segment until changed
(like a pen), starting from `defaults`:
| prop | meaning |
|---|---|
| `offL`, `offR` (`off` = both) | metres of drivable offroad beyond each road edge, then the boundary |
| `wallL`, `wallR` (`wall` = both) | boundary kind: a visible style (`fence`, `beach`, `wood`, `rock`, `ice`, `castle`, `neon`, `candy`, `waffle`, `wafer`, `chili`, `basalt`, `bamboo`, `mossy` — `WALLS` in trackmesh.js, add yours), `'none'` = invisible wall, `'fall'` = no boundary, you can fall off (Star Road) |
| `surfL`, `surfR` (`surf` = both) | offroad surface name for that side |
| `kerb` | `'auto'` (default: red/white kerbs where the corner is tighter than r≈55 m), `true`, `false` |
| `bridge` | this stretch may pass over/under another stretch (≥5 m apart vertically) |
| `tunnel` | roof over the road (flag only — scenery draws it) |

**Resolved model** (`buildTrack(def)`): `length, n, ds` and per-sample typed arrays `X Y Z TX TZ
TY HW TB CURV HEAD AIL OFFL OFFR FLAG U` (AIL = AI racing-line lateral offset; FLAG bits: 1 gap,
2 bridge, 4 noRespawn, 8 tunnel, 16 jump run-up); `props[k]` (inherited props); `pads`,
`jumps`, `gaps`, `checkpoints` (s), `grid` (8 slots `{s, lat, x, y, z, yaw}`, 0 = pole,
two-wide staggered), and for the **items agent**:
- `itemRows: [{ s, slots: [{ lat, x, y, z }] }]` — put an item box at each slot (y = road surface).
- `starRows: [{ s, points: [{ s, lat, x, y, z }] }]` — put a star at each point.

Helpers: `project(pos, hint, out?)`, `pointAt(s, lat)` → `{x,y,z,yaw}`, `frameAt(s)` → `{x,y,z,
tx,tz,lx,lz,hw,tb,yaw,k}`, `sOf(at)`, `idx(s)`, `wrapS(s)`, `dS(a,b)` (signed shortest), 
`respawnS(s)`, `turnAhead(s, a, b)` (heading change between s+a and s+b), `bounds`, `water`,
`killY`. The gate checks: closed, 600–2000 m, widths 9–30, no self-overlap, slopes ≤35%,
radius ≥10 m, pads/items/stars/grid on the road, every gap has a lip and is clearable at
≤14 m/s, and an 8-AI race on easy/medium/hard finishes with nobody stuck.

**Authoring tips (measured on Bubbly Beach):** base speed 22 m/s, so a ~1000 m lap is ~45 s.
Corners of radius 25–45 m over 120°+ are the satisfying 3-turbo slides; radius < 20 m with a
17 m road is a wall-banger for kids. Put a turbo pad ~30 m before a jump so everyone clears it;
`vy` 9 over a 9 m gap gives ~0.7 s air (≥0.5 s = hang-time turbo). Keep `off` ≥ 5 on easy
tracks — the sand is the forgiveness. Iterate with `node tools/check.js <id>` and an overview
shot: `node tools/shot.mjs 'track=<id>&skip=1&hud=0&cam=x,y,z,tx,ty,tz' shots/o.png`
(add `--eval "__OTR.scene.fog.near=4000;__OTR.scene.fog.far=5000"` to see the whole map).

**Castle / Star Road extensions (tracks agent 2 — all opt-in):**
- `terrain: false` — no heightfield at all (space); `groundAt` falls back to −10⁴, `water` omitted →
  falls use the `cy − 8 m` rule, the rescue cloud drops you back.
- `secret: true` on the track object — the UI/save gate it behind the Orion Cup.
- Scenery-only inherited tags on points (track.js ignores them): castle `look`, star `rail`. Read
  them with `makeKit(ctx).inherited(key, dflt)(k)` (per sample, via `track.U`).
- trackmesh `groundAt(x, z, hint, y)` takes the asker's height, and the chase camera passes the
  kart's `si` + y: where the track passes over itself (castle spiral, star helix) the camera clamps
  to its OWN level, not the deck above.
- Stacked levels need ≥ 8 m between decks (camera 2 m up + the deck's 1.6 m underside), and a
  walled spiral needs a gap between the inside rail and any tower wall: the chase cam sits on the
  chord behind the kart (~0.9 m inside at r 27) and ended up inside the stone.
- Gate: the lap-time floor now allows the `T.STAR_BONUS` (was 8 %, now 4 %) of a 10-star Super leader when items run (the leader
  holds Super from lap 2 on every track; Star Road's legit laps tripped the old floor).

**Terrain, sky and water extensions (added for Ice Cream Peaks / Taco Volcano — all opt-in):**
- `terrain.hills` — smooth `h·cos²(π/2·d/r)` domes added to the natural ground. The drivable
  corridor still flattens to the road, and within 22 m the ground blends back up to the hill, so a
  road climbing a hill looks cut into its flank (Ice Cream Peaks climbs 0 → 21 m this way). A hill's
  `color` tints its dome. Mountains are data now — the scenery doesn't have to fake them.
- `terrain.colors` — the terrain's base / near-water / under-water vertex tints (× the ground texture).
- `env.sky` — a 2:1 equirect panorama with the horizon at mid-height (the art agent's
  `assets/tex/sky_<theme>.jpg`); its lower half fades into the fog colour so the terrain's far edge
  melts in. The skyTop→skyHorizon gradient is the instant fallback. The panoramas carry their own
  clouds, so those tracks set `clouds: false`. Pick `fog` ≈ the panorama's horizon colour.
- `water` doesn't have to be water: Ice Cream Peaks' is a chocolate river, Taco Volcano's is lava
  (a jump gap over it = the helper carries you across; falling off a `'fall'` edge into it = rescue).
  The scenery re-skins the `water` mesh (`group.getObjectByName('water')`) and shrinks it to the
  terrain rectangle; a far-ground frame hides the terrain's square edge.
- **Surfaces are a top-speed factor only** (`SURFACES` in track.js) — there is no grip model, so a
  slippery ice patch isn't possible without a physics change (Ice Cream Peaks has none).
- `raised` stretches (bridges): the terrain under them stays natural and a `carve` can run under
  them (trackmesh `corridorInfo` now counts distance ALONG the road past a skipped sample, else the
  ground under a bridge snapped up to the approach's height). The Wafer Bridge and the Rock Bridge
  are raised stretches over a carved river / lake.
- **Tunnels**: `tunnel: true` is still a flag only. The heightfield can't hold a hole, so the road
  cuts a V through the hill and `scenery/volcano.js` builds the inside (arch shell + glow strips),
  a rock cap that rebuilds the hill over the cutting (same texture/uv/tint as the terrain via
  `naturalAt` + `terrainTint`, edges sunk under the real ground) and portal faces. Keep the tunnel
  gently curved (r ≳ 80 m) and its roof ≥ 8.5 m: the chase camera sits 2 m up, 5–6 m behind.

### O-T-R letters (data)

`letters: [C, T, R]` — exactly three entries `{ at, lat = 0, y = 2.0, route }`: `at`/`lat` as everywhere else, on the
main road, or — with `route: '<branch id>'` — `at` is that branch's point index + fraction. `y` = the token's centre
above the road (the token is 3.2 m tall; a kart drives through it, pick-up radius 2.7 m). `src/letters.js`
`resolveLetters(track)` turns them into world spots. Every shipped track has them; the gate
(`tools/check-letters.js`, run by `check.js`) wants: three, at least one on the hidden shortcut, each ON the road
(|lat| ≤ half-width − 1.2 m), never within 8 m of a gap or 4 m of a `fall` edge, no deck within 5.6 m above, no
main-road letter in the stretch a shortcut skips (so one lap WITH the shortcut can take all three), and a scripted
solo run (the AI driving, steering for each letter over its last ~30 m) collecting all three in one race without a
rescue — once on Easy through the real kid assist, once on Hard. `node tools/check-letters.js [id]` runs just that
(~1 s); `node tools/shot-letters.mjs [ids] [--grab]` shoots each letter in chase view from ~18 m (+ just after
grabbing it) to `shots/ctr/`.

As placed (2026-10-29; "off line" = metres from the AI racing line; seek cost = Hard lap 1 steering for them vs
not, same branch):

| track | C | T | R | seek cost |
|---|---|---|---|---|
| beach | dune sweeper, outside (6.2 off line) | Sandcastle Cave, between its pads | Crab Bend apex, inside | 0.2 s |
| ice | Sprinkle Hairpin exit, inside | S-bends, outside of the right kink | end of the Wafer Leap (the sweep after the river) | 0.4 s |
| volcano | Salsa Sweeper, outside | Chilli Crack, top of the U round the spire | Taco Tunnel, left lane | 0.7 s |
| castle | Great Hall, left lane | the Secret Gallery after carpet 2 | King's Hairpin | 0.8 s |
| star | first space-wave crest | Warp Ribbon after its pad | Moon Loop, outside | 0.2 s |
| jungle | the cave behind the waterfall, outside of its U | Sootie Temple, right lane | Coconut Hairpin, inside | 1.0 s |
| bedroom | on the desk among the crayons | under the bed, outside of its curve | rug wiggles, outside of the right kink | 1.2 s |

All 21 collected by both scripted runs with 0 rescues and 0 wall hits, and by `shot-letters --grab` in the browser.
The letter checks add ~1 s to `check.js`. Draw calls with a letter in view: +2 to +5 (grid → castle 169 → 173, the C
is in view from the line; the most anywhere: 173). `node tools/ctr-test.mjs [id]` runs it end to end in the browser:
a 1-lap race collecting all three → the save marks the track, the paints unlock (the other six pre-marked), results
badge + NEW! with WHAT'S THIS?! focused → the unlock screen → the racer screen with the swatches (the profile's save is
restored after) — PASS on beach, 2026-10-29.

### Time crates (data)

`crates: [{ at, lat = 0, route }, …]` — CTR's relic-race crates, used only by the Time Trial CRATES mode (`src/crates.js`;
nothing else reads them). `at`/`lat` as everywhere; `route: '<branch id>'` → `at` is that branch's point index + fraction.
Clusters of 2–3 crates 10 m apart along the AI racing line (every third cluster ~3.6 m off the line, to reward steering),
none in the stretch a shortcut skips, plus 2–3 in a row on the shortcut. `node tools/place-crates.mjs [id]` PROPOSES them
(it only prints; the data is hand-tunable). `relic: { plat, gold }` = the medal targets (relic time = race time minus the
frozen seconds). The gate (`tools/check-crates.js`, run by `check.js`; `node tools/check-crates.js [id]` alone, ~3 s):
12–22 crates, every one resolves, ≥ 2 on each shortcut, each ON the road (|lat| ≤ half-width − 1.2), not within 6 m of a gap or
jump run-up, ≥ 4 m from a `fall` edge, no deck within 5 m above, not on the start line, no two within 4 m; then the targets
against scripted solo 3-lap runs (`relicRun`: the real AI drives the player's kart, steering for the next crate on its path
within 32 m): **hard AI through the shortcut every lap seeking every crate → ≤ plat and smashes them all; the same never
taking the shortcut → > plat** (PLATINUM needs the shortcut); **the "good kid"** (an easy brain that slides + fires turbos
about half the time, Easy + kid helper, no shortcut, only seeking crates within 4 m of its line) **→ ≤ gold**; BRONZE =
finishing. Targets = hard-with-shortcut + 5 s (room for 2 missed crates: the all-crates bonus goes with the first) and good
kid + 4 s, in ½ s steps (`--measure` prints the runs + the proposal; WARN if the data drifts > 1.5 / 2.5 s from it).

As measured (2026-10-29, seed 1; relic s, crates smashed in brackets):

| track | crates (main + shortcut) | PLATINUM ≤ | GOLD ≤ | hard + shortcut, seeking | hard, no shortcut | hard + shortcut, NOT seeking | good kid |
|---|---|---|---|---|---|---|---|
| beach | 12 + 3 cave | 1:49.0 | 2:03.5 | 104.0 (15/15) | 117.3 (12) | 111.3 (10) → gold | 119.2 (12) |
| ice | 15 + 2 wafer | 2:00.5 | 2:18.0 | 115.4 (17/17) | 129.2 (15) | 121.3 (14) → gold | 133.6 (13) |
| volcano | 16 + 3 crack | 2:04.0 | 2:18.5 | 118.8 (19/19) | 132.3 (16) | 126.9 (11) → gold | 134.5 (15) |
| castle | 15 + 3 gallery | 1:58.0 | 2:08.5 | 112.9 (18/18) | 124.1 (15) | 119.3 (9) → gold | 124.2 (14) |
| star | 15 + 3 warp | 2:12.0 | 2:26.5 | 127.0 (18/18) | 139.2 (15) | 131.3 (14) → **plat** | 142.2 (15) |
| jungle | 15 + 3 falls | 2:09.0 | 2:26.0 | 123.9 (18/18) | 137.6 (15) | 128.8 (12) → **plat** | 141.7 (13) |
| bedroom | 16 + 3 underbed | 2:13.5 | 2:24.5 | 128.2 (19/19) | 139.4 (16) | 135.1 (8) → gold | 140.4 (15) |

Seeking crates costs the hard AI 0–7 s of raw time over the race (bedroom 150.2 vs 143.1: the off-line clusters break its
slides) and earns 8–11 more crates; on star and jungle the hard AI's natural line already collects enough for PLATINUM.

Re-measured 2026-12-11 on master (after the rev gauge, HD racers and ULTRA): `--measure` proposes exactly the targets in
the data on all 7 tracks, so nothing moved. **How robust they are** — `node tools/relic-spread.mjs [ids] [--seeds 6]`
runs the same scripted drivers over seeds 1–6 (18 s for everything) and counts the medals; relic s, min–max:

| track | plain Easy brain + kid helper, no shortcut | good kid, no shortcut | hard AI, no shortcut | hard AI + shortcut, every crate |
|---|---|---|---|---|
| beach | 120.0–120.9 (12 crates) → GOLD 6/6 | 119.2–121.3 → GOLD 6/6 | 117.3–118.2 → GOLD 6/6 | 104.0–104.8 → PLATINUM 6/6 |
| ice | 132.8–135.2 (13–14) → GOLD 6/6 | 132.6–134.0 → GOLD 6/6 | 128.4–129.2 → GOLD 6/6 | 114.9–115.6 → PLATINUM 6/6 |
| volcano | 135.6–138.3 (14–15) → GOLD 6/6 | 134.5–138.3 → GOLD 6/6 | 131.7–133.2 → GOLD 6/6 | 118.0–118.8 → PLATINUM 6/6 |
| castle | 123.2–125.6 (14–15) → GOLD 6/6 | 123.2–125.1 → GOLD 6/6 | 123.2–124.6 → GOLD 6/6 | 111.7–112.9 → PLATINUM 6/6 |
| star | 142.6–145.3 (14–15) → GOLD 6/6 | 141.4–144.8 → GOLD 6/6 | 138.1–139.2 → GOLD 6/6 | 125.0–127.0 → PLATINUM 6/6 |
| jungle | 139.7–143.4 (12–14) → GOLD 6/6 | 141.0–142.2 → GOLD 6/6 | 136.7–137.6 → GOLD 6/6 | 123.3–123.9 → PLATINUM 6/6 |
| bedroom | 138.2–142.1 (14–16) → GOLD 6/6 | 138.4–140.4 → GOLD 6/6 | 138.3–139.6 → GOLD 6/6 | 125.2–128.2 → PLATINUM 6/6 |

So the ladder means: **BRONZE** = you finished (a small kid who bumps walls and misses crates — every run gets a medal
and the party); **GOLD** = a clean run on the racing line that picks up about three crates in four (even an untouched
Easy brain makes it, with 0.2–4 s to spare — volcano is the tight one; the hard AI can't do better without the shortcut);
**PLATINUM** = hard-AI pace AND the hidden shortcut every lap AND nearly every crate (5 s of slack = two missed crates).
The same six seeds against King Dad's ghost (raw race time, no crates): the turbo kid through the shortcut beats him 6/6
on every track (by 2.0–6.7 s) and the hard AI through the shortcut 6/6 (by 3.5–8 s); the good kid and the plain Easy
brain without the shortcut lose 6/6 (by 2.1–9.2 s), the medium AI without it loses 6/6, and the hard AI without it loses
6/6 on six tracks (by 0.4–4.4 s) and wins 3/6 on star (151.5–152.5 vs his 151.97). So **King Dad is beaten through the
shortcut** — his ghost drives it every lap, which is how a kid finds it — or by out-driving the hard AI.

### Branches (shortcuts)

Opt-in, data only: a track without `branches` builds, drives, races and goes over the wire exactly as
before (the gate's output for the five shipped tracks is byte-identical). A branch is an **open** spline
that leaves the main road and rejoins it later; `track.js` samples it with the same code as the main
road (`track.branches[b]` = `track.routes[b + 1]`: `X Y Z … HW AIL FLAG props`, `pads jumps gaps itemRows
starRows` in branch-local metres `u`, `frameAt/pointAt/idx`). Worked example: `tools/fixtures/branches.js`
(the gate's fixture — Bubbly Beach + "Crab Cut" across the inside of Crab Bend; never shipped).

```js
branches: [{
  id: 'crabcut', name: 'Crab Cut',          // name for DESIGN/debug only (nothing to read in game)
  from: 15.25, to: 19.7,                    // main-road `at` where it leaves / rejoins (anchor + gate check)
  side: 'L', sideTo: 'L',                   // which main edge it opens through (sideTo defaults to side)
  width: 11, offroad: 'sand',               // like the track's; per-point w/bank/inherited props as on main
  defaults: { offL: 3, offR: 3, wallL: 'beach', wallR: 'beach' },   // on top of the track's defaults
  points: [{ x, z, y, w, bank, … }, …],     // driving order; first/last ON the main road, matching its bank
  pads, jumps, gaps, items, stars, noRespawn,   // `at` = BRANCH point index + fraction, as on main
  needsBoost: true,                         // its gaps (or one gap: gaps: [{ from, to, needsBoost }]) need a boost
  ai: { easy: 0.15, medium: 0.4, hard: 0.7 },   // P(an AI takes it) per lap (defaults 0 / 0.25 / 0.5)
  hidden: true,                             // minimap shows it once the player has driven it (default)
}]
```

- **Junctions, resolved.** Where the two corridors overlap (`br.zoneIn/zoneOut` m at each end) the
  boundary on each route opens onto the other (`OPENL/OPENR`: the wall moves out along the lateral ray
  as far as the other corridor reaches; trackmesh leaves those wall samples out), so the drivable area
  is the union. The branch's road and shoulders are CLIPPED where they lie over the main road/corridor
  (one surface, no z-fighting; the clipped edge tucks 12 cm under main's) and main's kerb/edge line is
  left out across the mouth. All of it merges into the existing meshes: **0 extra draw calls**
  (fixture overview: 171 calls either way, +4.4k triangles).
- **Route state.** Sample indexes are combined across routes (main `0..n-1`, branch b from
  `br.off`; `track.nAll`), so `project(pos, hint)` answers on the hint's route and returns
  `route` (0 = main, b + 1) and `rs` (s on that route). Only on junction samples (`JR/JH`) does it also
  project onto the other route and switch when the kart is `ROUTE.HYST` (0.4 m) deeper inside the
  other road (|lat| − half-width), within `ROUTE.DY` in height — but a kart still ON the main road
  stays main (a branch that starts on the road is taken by leaving the main road onto it), and running
  past a branch's end puts you back on main. Everything that passes a kart's `si` (physics, camera
  ground clamp + wall push, items' line-of-sight projectiles, spills, hazards, the server's copy of a
  human) gets the right route for free. Karts carry `route` + `rs`; `s` stays the **main-equivalent s**.
- **u → s.** `br.mainS(u)` is monotonic: the projection of the branch centre while it's on the main
  road, linear in u between (projections deep inside a bend race ahead), and right at the junctions
  the kart's own main projection, blended over `ROUTE.BLEND` (8 m) — so s doesn't jump when a kart
  drives through. (A kart that slides onto a branch's mouth from the main road's shoulder and back off
  it further along the zone sees s jump a few metres — 7 m measured on the fixture, from the mapping's
  compression; harmless for checkpoints/laps, a brief position flicker.) Laps, positions, the rubber band and checkpoints keep working on s; checkpoints inside a
  branch's span are credited as s sweeps past them (no need to move them). Inverse: `br.uOfMainS(s)`.
- **Physics** reads the kart's route for jumps, pads, gaps (main-road features in the skipped span
  never fire for a branch kart) and the rescue: `lastGoodS` / `respawnAt` are COMBINED coordinates
  (`track.csOf(route, rs)`: main s, or `br.csOff + u` past the lap length; `csLoc`, `csPoint`,
  `respawnCS`). A rescue on a branch drops you back on the branch; falling into a **needsBoost** gap
  drops you on the main road just before the entry (`respawnS(sEntry − 2)`, RESPAWN_T 1.2 s). Leaving
  through the far end (rs > 60 % of its length) having come on near the start (`k.brIn` < 40 %) emits
  the kart event `['shortcut', b]` (race stats `shortcuts`); brushing the exit's mouth from the main
  road's shoulder, either way, is not a shortcut.
- **AI** (`ai.js`): ~150 m before a branch each brain decides once per lap (`br.ai[difficulty]`,
  `race.forceBranch` / `brain.forceBranch` override: an id, or `'-'` = never). Its path is
  `track.pathAt(route, rs, d, plan)` — the main road, then the chosen branch, then main after the exit —
  so the aim point, racing line (the branch's own `AIL`), pads, corner reading and wall prediction all
  follow the route it will drive; a brain that isn't taking it never leaves the main road there — and
  one that slides onto the mouth anyway (a drift past the edge, a bump) keeps steering along the main
  road while it's inside the entry zone, so the junction puts it back on main instead of it committing.
  Avoidance and item/hazard/box/star picking only look at its own route. Server bots run the same brain.
- **Items**: box/star rows of every route (`track.allItemRows/allStarRows`, main first; the
  snapshot's alive bits follow that order); projectiles fired on a branch start on it; warp stars /
  shield shots follow a target onto its branch (also when it turned off right after the projectile passed the
  entry: it joins inside the entry zone at its own projected spot — Bubbly Beach's warp-star check hit this); hazards carry `route`.
- **Camera / HUD**: `track.kartFrame(k, ahead)` (the kart's own road ahead; wrong-way uses it too).
  Minimap: a branch is drawn (gold, on top) once `save.js` `shortcuts[trackId]` has it; the first time
  a human comes out of the far end, a big **SHORTCUT!** callout with the star icon pops (`main.js`
  `foundShortcut`; 2P: both HUDs redraw). Scenery hook ctx gets `branches` (= `track.branches`) and
  `isClear`/`claim`/terrain flattening see every branch corridor; a branch gap is a pool the width of
  its corridor (beach water).
- **Online**: `PROTOCOL_VERSION` 3 (4 since Jungle Jumble joined `ROTATION`, 5 since Toy Box Turbo did) — the kart's route rides in flag bits 8–12 of the kart block, and
  the STATE packet's `si` is the combined index (the server checks it against `track.nAll`); clients
  rebuild `rs`/`si` of remote karts from `s` + route (`uOfMainS`). Unbranched tracks: identical bytes
  apart from the version byte.
- **Gate** (`tools/check-branches.js`, run by `node tools/check.js` for every track with branches; the
  fixture runs as track `beach-fx`): builds with junction zones at both ends; open, 40–600 m; leaves /
  rejoins ON the main road on `side` within 15 m of from/to and 35° of main's heading; width 8–30 m;
  slopes ≤ 35 %; radius ≥ 10 m and ≥ half-width + 3; no overlap with the main road (outside the
  junctions) or other branches, except tagged bridges ≥ 8 m apart; surfaces meet (Δy ≤ 0.25 m where
  the roads overlap); main's wall opens at both junctions; the skipped span doesn't contain the start
  line, is < half a lap and longer than the branch; pads/items/stars on the branch road; every gap has
  a lip; needsBoost gaps clear at `T.BOOST_MAX` with a pad ≤ 25 m before the lip (WARN if they also
  clear at base speed), other gaps at ≤ 14 m/s. Then: a solo hard and medium kart laps faster through
  it (seeds 1–3; target 1.5–3.5 s, WARN > 4 s); an 8-AI medium race forced through it counts every
  lap with nobody stuck > 3 s and no backward progress; a drive-through test (route 0 → b → 0,
  continuous progress, the branch kart ahead in place and progress, checkpoints + the lap counted);
  three medium 8-AI races with `forceBranch '-'` where nobody takes it; a kart on the main road's
  shoulder (half-width + 1.5 m, the branch side) past both mouths, forwards and backwards, with no
  `shortcut` event and nobody stuck (clamped to the drivable shoulder where it's narrower, and to the road's edge
  beside a `fall` edge; the backwards run reverses facing forward — it used to start facing backwards and spin
  round, the "max stuck 0.2 s" the other tracks used to show); the two rescues. The drive-through gets 40 s or
  enough to reach the line from 80 m before the entry (Star Road's entry is 1086 m from it). `server/selftest.js` codes route + si and races the fixture online (bots + the
  human's device through it, the server's copy follows, every lap counted).
- **Debug**: `&fixture=1` (with `track=beach`, dev server only — `tools/` isn't deployed) swaps in the
  fixture; `&branch=<id>` makes every brain (AI + the `ai=1`/`t=` autopilot) take that branch each lap
  (`-` = never). `node tools/shot-branch.mjs ['<query>'] [id]` writes an overview, both junctions from
  above and the autopilot's chase view through the branch to `shots/branch/` — look at them.
- **Measured (fixture, 2026-10-29)**: Crab Cut 153.8 m vs 210.0 m of main road (s 729 → 939, skips
  checkpoints 753 and 878), 11 m wide, junction zones 45 / 47 m, a needsBoost 18.0 m tide pool (needs
  ≥ 24 m/s: the 9 m pad on the 11 m road gives ~27 — a kart within 1 m of either edge misses it and
  lands in the pool; 21 m at the 30 m/s cap). Solo lap saving: hard 2.91 s
  (39.6 vs 42.6 s), medium 2.67 s (43.1 vs 45.8 s); drive-through: 2.7 s / 65 m ahead after the exit.
  Forced medium race: 24/24 laps through it, max stuck 0.2 s. `node tools/check.js` 32 → 47 s on the hub (the fixture's full track checks + these).
- **Branch QA (all five tracks, 2026-10-29, on `shortcuts` @ 470f91b)**: physics, check.js (0 fail / 0 warn,
  68 s), selftest (12/12 runs PASS — the one failure the ice agent saw in 7 runs is most likely the
  wall-clock "server step cost < 2 ms" check on a busy hub), realflow, input-test, twoplayer-test,
  leakcheck 2, online-test (clean and `--lag 100 --jitter 30 --loss 0.05`), ui-test flow + cup all PASS.
  Online, real tracks (Lobby + an in-process NetRace client, 2 laps): forced medium on beach/ice, every bot
  2/2 laps through it; natural hard on all five, 3–7 of 7 bots took it, every lap counted, max stuck
  0.22 s, ≤ 1 rescue, the client saw remote karts on the branch. Save: driving the cave pops SHORTCUT!
  once, `otrSave.shortcuts.beach = ['cave']`, and after a reload the race starts with it on the minimap;
  a second drive doesn't pop it again. `playtest --perf` grid / mid p50/max calls: beach 162 / 64/101,
  ice 153 / 61/76, volcano 152 / 64/81, castle 168 / 70/89, star 152 / 59/73 (all ≤ 200; render CPU p50
  1.6–2.1 ms, GPU p50 0.63–0.82 ms; castle's ~50 ms mid-race CPU max is on master too). `balance.js
  --n 12` vs master, same seeds: ALL win-share range easy 5–18 % (master 2–25), medium 3–20 % (8–15),
  hard 3–22 % (3–20) — noise at N=12; AI field gap 1→8 widens 4.7/5.5/6.8 → 5.4/6.6/7.5 s (some bots
  cut, some don't).

### Scenery hook (tracks agents)

`src/scenery/<theme>.js` default-exports `build(ctx)` (may be async) → optional `{ update(dt, t) }`.
A missing file is fine. `ctx = { THREE, group (add your meshes here), track, branches (track.branches — decorate them too), def, env, rng
(seeded), loadTex(name, fallbackCanvasFn?, {repeat, file, onload}), groundAt(x,z) (terrain height),
trackGroundAt(x,z) (road/offroad height where drivable, else terrain), isClear(x,z,r,margin)
(outside the drivable corridor — never block the road), aboveWater(x,z,h), corridorInfo(x,z),
naturalAt(x,z) (the ground before the corridor flattened it: dunes + hills), bounds {x0,z0,x1,z1} }`.
**Instance** repeated props, **merge** one-offs per material, and put props ON `groundAt` (nothing
floats). Two helper kits (not themes): `scenery/kit.js` (castle, star) and `scenery/propkit.js`
(beach, ice, volcano: `instanced` with per-instance colour, `merge`/`paint`/`paintBy`, `claim`/
`scatter` placement that never blocks the road, `lofted` strips along the track, `chevrons()` —
kid-readable arrow boards on the outside of every corner tighter than r≈40 m — `farGround`,
`fitWater`, `terrainTint`). Budgets as built (scenery only): beach 19 draws / 52k tris, ice 15 /
164k, volcano 23 / 98k, castle 27 / 164k, star 18 / 88k, jungle 24 / 235k, bedroom 20 / 74k (castle/star replace the sky material
themselves when `sky_castle` / `sky_star` load — the star sky keeps its painted lower half); ≤ 8 of them cast shadows (an InstancedMesh's shadow pass draws every
instance — keep small props shadowless).

## Modes and UI (ui agent — `menu.js`, `hud.js`, `save.js`, `ui.css`)

- **Quick Race** — pick racer, then track; 8 racers, 3 laps. Difficulty chips live on the main menu.
- **Orion Cup** — `CUP_ORDER = beach → ice → volcano → castle` (whichever are registered, in that
  order; missing ones are skipped; Jungle Jumble and Toy Box Turbo aren't in it). Points `POINTS = 10/8/6/5/4/3/2/1`; standings screen after every
  race (rows slide into the new order, points count up); **podium** at the end (3D: top 3 on the
  blocks cheering, trophy, confetti; 4th–8th at the sides, 6th–8th mildly `sad` — never the player).
  Winning (any difficulty) records `cupWins[diff]` and unlocks **Star Road** with a "STAR ROAD
  UNLOCKED!" screen the first time. No "restart" in the pause menu during a cup.
- **Time Trial** — solo race (`G.solo` → main races just the player; `G.noItems` and
  `race.noItems = true` are set — items.js skips its whole step and the AI item brain, itemviews hides
  everything while `race.noItems` is true).
  Best lap + best race saved per track; the best race is saved as a **ghost** (10 Hz pos/yaw) and
  replays as a translucent kart (cloned transparent materials) + a pale minimap dot; HUD shows "BEST".
- **O-T-R letters** (CTR's letter hunt, folded into the normal modes so there's nothing new to learn): three
  floating letter tokens per track (data: **Track data format → O-T-R letters**) appear in **1P Quick Race and Time
  Trial** — never in the Orion Cup, 2P or online, so those races stay the same for everyone (main.js also keeps
  them out of any `G.net` race; nothing goes over the wire). Only the human collects them; the AI, items and
  physics never see them (`src/letters.js` is a race system that checks `race.player` only). Each is a chunky
  extruded C / T / R (outlines, no font) in its own colour — C sky blue, T green, R pink — with a soft halo,
  spinning and bobbing 2 m over the road (`letterviews.js`: 3 meshes + 3 halo sprites, ≤ +6 draw calls while
  in view, no lights). Touch one → it swells and pops, a sparkle + colour burst, the `letter` chime (each one a
  step higher) and its HUD slot lights. All three → "ALL THREE!" and the slots go rainbow; finish the race with
  them → the results screen shows a big O-T-R badge (+ NEW! the first time on that track), confetti and the
  `ctr_fanfare`, and save.js marks the track. **Rewards** (no reading): the tracks screen's card gets a gold O-T-R
  badge; when every track has one (all 7, Star Road included), the results button becomes "WHAT'S THIS?! ▶" →
  a **"GOLD KARTS UNLOCKED!"** screen (the player's racer on the turntable flipping between the gold and rainbow
  paints, confetti, fanfare) → YAY goes to the racer screen. There, three paint swatches sit under the stats
  (own colours / gold / rainbow, 1P only; the turntable shows the pick, saved as `settings.paint`); the paint goes
  on the player's kart in every offline 1P race (`buildRacer(id, { paint })` — the body only; the driver and the
  racer's colour on the minimap and menus stay theirs). There's no secret bonus racer in the roster code (racers.js
  `BENCH` is just who sits out), so the paints are the reward.
- **Time Trial extras** (CTR's relic race + N. Tropy, `src/crates.js`, `src/crateviews.js`, menu.js): two big chips on the
  Time Trial tracks screen, top right (nothing new on the main menu): **CRATES** (a crate with a clock) and **KING DAD**
  (his portrait + crown); a lit green dot = on, remembered as `settings.ttCrates` (default off) / `settings.ttDad` (default
  ON). ↑ from the top row of cards reaches them. Offline 1P Time Trial only — never Quick Race, the cup, 2P or online, and
  nothing goes over the wire (no `PROTOCOL_VERSION` change).
  - **Time Crates** (relic race): the track's `crates` (data: **Track data format → Time crates**) float over the road as
    wooden crates with a blue clock face (ONE InstancedMesh = 1 draw call for all of them, a procedural canvas texture, no
    lights, bob + turn), each standing in a soft ice-blue **light beam** (a second InstancedMesh, +1 draw call: an open
    additive cylinder 4.6 m tall fading out upward — under the gate's 5 m "nothing overhead" rule; added 2026-12-11 after the
    first screenshots: a brown crate on the brown volcano / jungle / toy-track road was hard to pick out at speed, and FAST
    has no bloom to lean on. It goes out with the crate). Drive through one (2.1 m) → it swells and pops, splinters + a blue sparkle, the box-smash + a bright
    tick, a big clock-icon **"+1"** pop with the count ("3/18") and the **race clock freezes 1 s** (stacking): the HUD clock
    turns into a blue pill and the screen gets a frosty edge while frozen; a crate counter (crate icon n/N) sits under the
    clock on its own line (a solo race has no rank list there; it is the size of the clock so a kid can read it). Every crate → **"+3 ALL CRATES!"** (3 s more). Physics, laps, lap splits and ghosts keep the real time (race.t);
    only the shown clock and the result subtract the freeze (`C.clock()`, `C.time()` = finish − credit). Results: a big
    **BRONZE / GOLD / PLATINUM** medal (dropped in, NEW! when it beats the saved one), the relic time, crates n/N + the
    seconds frozen, and the medal ladder (flag = finish / gold target / platinum target, lit up to the one won); confetti
    and a fanfare for every medal (BRONZE: `win` + "Great race!"). Best medal + relic time per track → `save.relic`; the TT
    track cards show the medal (bottom-right of the picture). King Dad sits out a crate race (his chip dims).
  - **King Dad's ghost** (N. Tropy): in a plain Time Trial, a gold-tinted, translucent King Dad (his racer, `paint: 'gold'`,
    materials cloned at 0.66 opacity, lerped to gold + a gold glow; a gold dot on the minimap) drives a shipped race,
    `assets/ghosts/<id>.json` (save.js's ghost format + `who: 'kingdad'`, ~20–28 KB, fetched by launch() before the warm-up,
    replayed on race.t exactly like your own ghost, which still runs alongside). Finish ahead of him → **"YOU BEAT KING
    DAD!"** + his portrait with a lit crown (+ NEW! the first time), confetti, fanfare and King Dad himself
    (`vo_kingdad_beat`, his ElevenLabs voice: "Whaaat?! You beat the King! Hooray for the champion!"); `save.dad[id]` → a
    crown on the TT track card. Lose → the normal TT results with his row (dim crown + his time) and "So close!".
    Toggling his chip on plays his "Ha ha! The King is fast!". `node tools/record-ghosts.mjs [ids]` records them: the
    medium AI as an AI kart in King Dad's kart (stats 5/2/2), no items, the shortcut every lap, its top-speed pace walked
    0.90–1.00 × seeds 1–4 for the clean run closest to the **turbo kid + 4 s** (the turbo kid: an easy brain that slides
    and fires turbos most of the time, Easy + kid helper, the shortcut every lap). The gate checks every file: format, the
    whole race (samples ≈ time × 10 Hz), every sample inside the drivable corridor of the route it projects onto (walls +
    0.6 m, −2.5..+14 m in height), no step > 4.5 m, laps − 1 line crossings ending at the line, and that the turbo kid beats
    him while the hard AI in his kart is faster still:

    | track | King Dad | laps | recorded at | turbo kid (shortcut) | good kid, no shortcut | hard AI as King Dad |
    |---|---|---|---|---|---|---|
    | beach | 2:05.25 | 41.4 / 41.8 / 42.1 | pace 0.97, seed 2 | 2:01.30 | 2:10.8 | 2:01.3 |
    | ice | 2:21.65 | 48.2 / 46.8 / 46.7 | pace 0.96, seed 1 | 2:17.62 | 2:27.5 | 2:15.2 |
    | volcano | 2:22.90 | 48.5 / 47.4 / 47.0 | pace 0.97, seed 3 | 2:18.97 | 2:29.0 | 2:18.0 |
    | castle | 2:13.00 | 44.9 / 43.5 / 44.7 | pace 0.98, seed 1 | 2:09.15 | 2:17.1 | 2:10.0 |
    | star | 2:31.97 | 51.1 / 50.3 / 50.6 | pace 0.98, seed 3 | 2:27.98 | 2:36.5 | 2:26.9 |
    | jungle | 2:26.32 | 49.1 / 49.0 / 48.2 | pace 0.97, seed 3 | 2:22.17 | 2:32.8 | 2:20.8 |
    | bedroom | 2:29.38 | 49.9 / 50.1 / 49.4 | pace 0.96, seed 2 | 2:25.33 | 2:32.8 | 2:22.9 |

    So ~4 s to spare for a kid who turbos AND takes the shortcut; a kid who skips the shortcut loses by 3–7 s (six
    seeds of each: **Track data format → Time crates**). His ghost is his HD racer like every other kart (the low-def
    drivers are retired): `ghostKart()` in menu.js builds your own ghost and his the same way and re-tints when the HD
    driver arrives; the chip's portrait is re-asked after `racersReady` for the same reason. Both ghosts are removed in
    main.js `endRace` (`G.onRaceEnd`, set by menu.js), not at the next countdown: left in the scene through a track
    load, their cloned materials still pointed at the old track's sky reflection, which three re-uploaded after
    `setKartEnv` had freed it — `leakcheck.mjs 3 --query "solo=1&dad=1"` grew 4 textures a cycle (ice 46 → 50 → 54);
    now 42 → 44 → 44 (his HD model loads once and stays cached), geometries 58 → 59 → 59. With crates
    (`--query "solo=1&crates=1"`) it is flat from the first cycle.
  - Checked in the real browser 2026-12-11 (GPU Chrome, `tools/ui-test.mjs tt` + `ttx`, `tools/shot-relic.mjs` at FAST /
    FANCY / ULTRA and 844×390 touch): keyboard, a fake gamepad (d-pad ↑ reaches the chips, A toggles, mashing A there
    never leaves the screen) and taps; a save from before this feature loads with CRATES off / KING DAD on and takes a
    medal; `vo_kingdad_beat` plays on the win; the crown and the medal are on the cards afterwards.
  - `node tools/shot-relic.mjs [ids] [--results] [--q low|high|ultra] [--size 844x390 --touch] [--png] [--out dir]` →
    `shots/relic/`: crates in chase view, the freeze, King Dad ahead,
    (+ results: a relic race, a faked all-crates PLATINUM, beating King Dad; the TT tracks screen with faked medals/crowns
    and the chips both ways); it puts the profile's `otrSave` back after. Draw calls in those shots (2026-12-11, beams
    included): crates in view 45–52 FAST, 60–65 FANCY, 68–75 ULTRA on volcano / star (83–89 ULTRA on beach / castle with
    your own ghost alongside); King Dad 54–58 / 69–71 / 86–92 (105–113 ULTRA on beach / castle with your own ghost
    too) — a Time Trial is one kart, far under 200.
- **Difficulty**: Easy (default) / Medium / Hard, shown as drawn SVG faces (emoji don't render in the
  headless Chrome). Settings: volumes (master/music/sfx), **AUTO-GO** (auto-accelerate: `easy` =
  on in Easy only (default) / `on` / `off`; touch auto-accelerates while no pad is connected, and a pad
  hides the touch buttons), shown as a kart badge on each difficulty chip it applies to, **KID HELPER**
  (`kidAssist`, default on → `easyBoost` on every difficulty; OFF is off on Easy too), **GRAPHICS** (`quality`: `auto` (default) / `high` "FANCY" /
  `low` "FAST" → main.js `setQuality`, see **Quality**), CONTROLS help (keys / pad buttons / touch glyphs + turbo how-to).
- **Kid-first**: no reading needed — title (any key/tap) → Quick Race (focused) → racer (last one
  focused) → track → race is four presses of A. Results always celebrate: 1st = "YOU WIN!" +
  confetti, 2nd/3rd = podium messages, 4th+ = "GREAT RACE! You came 5th — Super zooming!".

**Screens** (`menu.js`, DOM in `#ui`, one at a time): `title` (key art `assets/ui/title.jpg` +
`logo.png`, sparkles, "PRESS START!"; fallback = 3D line-up of all racers + CSS text logo) →
`menu` (→ `join` for 2 PLAYERS, see **Two players**) → `select` (4×2 portrait grid + 3D turntable preview with hops, name, blurb, SPEED/ZOOM/TURN
bars; confirm = cheer + bark) → `tracks` (cards `assets/ui/track_<id>.jpg` read live from `TRACKS`;
a `secret: true` / id `star` track shows as a locked "?????" until unlocked; TT shows ghost times)
→ `loading` → race → `results` (overlay; the race keeps running behind; appears 2.6 s after the
player finishes, unfinished rows say "racing…" and fill in live; Race again / Next track / Menu,
or Continue in a cup) → `standings` → `podium` → `unlock`. `pause` (Esc/P/Start/❚❚: Keep racing,
Start again, Settings, Quit to menu), `settings`, `controls`. Music: `title` on menus, `results`
on results/standings/podium; SFX `menu_move/ok/back`; VO `vo_title`, `vo_choose`, `vo_orion_cup`,
`vo_<winner>_wins`, `vo_so_close`, `vo_great_race`, `vo_new_record`, podium `cheer` + winner bark.

**Menu input**: menus read the keyboard (arrows/WASD, Enter/Space/E = OK, Esc/Backspace = back)
and the Gamepad API themselves (d-pad/stick with repeat, A = OK, B = back, Start), because
input.js's `confirm` merges A/B. Focusables are `[data-nav]`; arrows move **spatially** to the
nearest one; `[data-adj]` rows take ←/→. Mouse hover focuses, tap/click activates. While a menu
is up, `body.menu-open` hides the touch buttons. With menu.js loaded, main.js's own pause/title/
results key handling is off (`!MENU` guards); without it core's placeholder title card returns.

**main.js hooks the UI uses** (all small, marked in main.js): `initMenu(api, {skip})` at boot
(awaited before `__OTR.ready`); `G.solo`, `G.autoAccel`, `G.easyBoost` (passed to `createRace`),
`G.hd`, `G.menuCovers` (an opaque screen is up → the idle orbit isn't rendered); `endRace()`
(tear down visuals/engines/HUD, `G.race = null`; also on `__OTR`); `hud.update(view, race)`.
All menu screens run in main's `title` state. `?skip=1` / `?t=` / `?ai=1` races use **only** the
URL (never the saved racer/difficulty/assists) so tests stay deterministic.

**Save** (`save.js`, every access in try/catch; a blocked/private storage just forgets):
```js
localStorage.otrSave = { v: 1, unlocked: { star: false }, cupWins: { easy, medium, hard },
  best: { <trackId>: { lap, race, racer } },            // every finished race counts, TT or not
  shortcuts: { <trackId>: [branchId …] },               // branches the player has driven (minimap)
  letters: { <trackId>: true },                         // O-T-R: all three letters in one finished race
  relic: { <trackId>: { medal: 'bronze'|'gold'|'plat', time } },   // Time Crates: best medal + best relic time
  dad: { <trackId>: s },                                // King Dad's ghost beaten (the race time that did it)
  // unlocked.paint: true once every track has its O-T-R (the gold / rainbow kart paints)
  settings: { master, music, sfx, autoAccel: 'easy'|'on'|'off', kidAssist, hd, difficulty, quality, paint: 'std'|'gold'|'rainbow', ttCrates, ttDad, mpAuto?: [p1,p2], mpHelper?: [p1,p2] },
  lastRacer, lastTrack }
localStorage['otrGhost:<trackId>'] = { v: 1, racer, time, hz: 10, d: [x,y,z,yaw …] }  // dm / mrad ints, ~20 KB
```

**HUD** (`hud.js`, `.hx-*` in ui.css): in a Time Crates race the clock shows the relic time (`view.frozen` → a blue pill +
`.hx-frost` edge), a crate counter under it, and `hud.freeze(text, { all, n, total })` pops the big clock "+1" (at the banner's height; it drops a row while a lap banner or an event pill is up — `.hx-banner.on ~ .hx-freeze` — so "FINAL LAP!" and "+1" never overprint); King Dad's
ghost is a gold minimap dot (`race.dadPos`). With O-T-R letters in the race, three letter slots left of the stars
(dim outlines → lit in each letter's colour, a bump on each, a rainbow glow with all three); LAP big top-left + race timer + lap splits (best green);
**rank list** of portraits down the left in live order (player ringed gold, rows slide);
position huge top-right coloured by place (gold/silver/bronze/blue) with a bump on change; stars
(`assets/ui/star.png`, glows at 10 = SUPER) + the items agent's `itemhud.js` slot top-centre;
minimap bottom-right (top-right under the position on touch) from the sampled centreline, gaps in
blue, a dot per racer in kart colour, player ringed + heading tick; slide meter + turbo pips +
boost bar bottom-centre; turbo pops "TURBO!" / "SUPER TURBO!!" / "ULTRA TURBO!!!" and "OOPS!"
(fizzle/overheat) from player state diffs; bouncy coloured 3-2-1-GO; banners (`LAP 2`, rainbow
`FINAL LAP!`); "TURN AROUND!" wrong-way (heading vs track tangent > ~115° for 0.9 s of **sim**
time); flashing warnings "ROCKET! WATCH OUT!" (`P.lockedBy > 0`) and "HOP! HOP! HOP! n"
(`P.tnt`). **Events into the HUD**: (1) `hud.banner(text, ms, cls)` (big, one at a time);
(2) `hud.event(text, {ms, cls: 'good'|'bad'|'item', icon})` — the callout line under the banner;
(3) `hud.warn(key, text|null)` — persistent flashing warning; (4) a pure module may push
`race.ui.push({ text, ms, cls, icon, kart })` (kart = only show for that kart; `warn:true, key,
on` = a warning) — drained every frame; (5) the HUD also listens to items.js events
`{type:'item', e, kart, by}` itself (collected per sim step by a `race.addSystem` hook): `remote`
→ "<RACER> PRESSED PAUSE!" (the user's name), player hits → "GOT 'EM!", `super` → "SUPER STARS!",
`super_star`, shield blocks, TNT shaken off.

**URL**: `?screen=title|menu|select|tracks|settings|controls|standings|podium|unlock|results|pause`
jumps to a screen (results/pause run a real race, fast-forwarded; standings/podium use a fake cup;
`&mode=tt|cup` for tracks/results; `&race=N` for standings; `&unlock=paint` for the kart-paint unlock). O-T-R test
params, URL-only and never saved: `&letters=1|0` (force the letters on/off in a `skip` race — off by default there),
`&ctrgot=1` (the race starts with all three collected: HUD + results badge, not recorded), `&ctr=all|<id,id>` (fake
those tracks' badges; `all` also unlocks the paint swatches), `&paint=gold|rainbow` (the player's kart). Time Trial extras, URL-only
and never saved: `&solo=1` (a `skip` race as a Time Trial: one kart, no items), `&crates=1|0` (Time Crates on/off — needs a solo
race: `solo=1` or `screen=results&mode=tt`), `&cratesgot=N` (start with N smashed, not recorded), `&dad=1|0` (King Dad's
ghost; a `skip` race only gets him with `dad=1`), `&medals=plat|gold|bronze|<id:medal,…>` and `&crowns=all|<id,…>` (fake the
track cards' medals / crowns). **Test driver**: `node
tools/ui-test.mjs screens|flow|cup|hud|tt|pad|tap [--size 844x390] [--touch] [--only a,b]` →
`shots/ui/*-<size>.png`; fails on page errors, console errors and failed requests. `pad` fakes a
standard gamepad through `navigator.getGamepads`; `cup` and `tt` clear `otrSave` first. `tt` = two plain runs (both with King
Dad's ghost; the first beats him) then a third with the CRATES chip switched on by keyboard (crates in the race, no King
Dad, a medal on the results screen and in the save). `ttx` = the same extras from an OLD save (no relic / dad / chip keys)
on the other inputs: a fake pad switches CRATES on and takes a medal on the secret track, then taps switch it off and beat
King Dad on beach (his voice line must play, the crown must be on the card); it puts the profile's save back.

## Two players (split screen — multiplayer agent)

Local 2P, CTR style: two humans + 6 AI on one screen, **top half P1, bottom half P2** (a
horizontal split: at 1280×800 each view is 1280×400; left/right would be two 640×800 slits).
Quick Race and the Orion Cup; Time Trial stays 1P.

**Flow** (`menu.js`): main menu **2 PLAYERS** (under TIME TRIAL — the old positions are kept, the
kid's muscle memory and realflow/ui-test's key paths depend on them) → **join** screen → QUICK
RACE ▶ / ORION CUP ▶ (locked until P2 joins) → racer select for P1, then P2 (P1's racer is greyed
with a P1 badge: one of each racer on the grid; default P2 = King Dad) → tracks / cup standings.
RACE AGAIN / NEXT TRACK / START AGAIN stay 2P; picking QUICK RACE / ORION CUP / TIME TRIAL on the
main menu is 1P again. `?screen=join`; `?players=2&screen=standings|podium|results` for the 2P
versions.

**Join screen.** P1 = the device that opened it (`In.deviceId()`: `pad:N` or `kb`; touch → kb).
P2 joins with A/Start on another pad (`pad:M`), or a right-half key (Enter, Right Shift, `/`, `.`):
if P1 is on the keyboard it splits (`kbL`/`kbR`), if P1 is on a pad P2 gets the whole keyboard
(`kb`). A pad joining after a keyboard split gives P1 the whole keyboard back. The press that
joins is **swallowed** — input.js queues it (`takeJoins()`) before menu.js sees the same key/button
as 'ok', and the join screen's `onAction('ok')` consumes the queue first, so Enter/A never also
clicks the focused button. Per player: **AUTO-GO** and **KID HELPER** toggles (saved as
`settings.mpAuto` / `settings.mpHelper`; defaults P1 = the 1P settings, P2 = off — Orion gets
help, Dad doesn't).

**Input** (`input.js`): `players[0|1]` are per-player controllers (`controls`, `hit`, `down`,
`autoAccel`, `device`) reading ONE device each; `multi(on)` switches their update on (startRace in
2P), `setDevices(d1, d2)`. `'auto'` (URL tests): 2+ pads → pad order; 1 pad → pad + keyboard;
none → `kbL` + `kbR`. The 1P `controls`/`hit` still merge every device exactly as before. Keyboard
state is per `KeyboardEvent.code`:
| | P1 left half (`kbL`) | P2 right half (`kbR`) |
|---|---|---|
| steer / go / brake | A D / W / S | ← → / ↑ / ↓ |
| hop (shoulder A) | Space | Right Shift or `/` |
| turbo (shoulder B) | Left Shift | `.` |
| item | E | Enter (NumpadEnter) |
Esc/P (and Start on any pad) pause for both — menu.js reads them as before. Never Ctrl.

**Race** (`race.js`): `createRace({ players: [{ index, easyBoost, assist }, …] })` → both karts are
`isPlayer` with `pn` 0/1; `race.player` = P1 (every 1P path keeps working), `race.humans` = both,
`race.step([ctrlP1, ctrlP2])`. Start boosts / stalls per human. **Rubber band:** an AI ahead of
every human is banded against the leading human, every other AI against the trailing one (the pack
stays round the kid; measured below). The race is called 20 s after the LAST human finishes, or
`MP_WAIT` 90 s after the first. main's `finished` state = every human home. **Items:** everything
that was "the player" is now "a human": on Easy both get the mercy (never force-homing, 25 s
break after a hit, weaker rockets), the remote's mercy counts any human; itemviews gives each human
their own sounds, callouts, camera shake (`chaseFor(kart)`), roulette ticks and lock beeps; `give=`
/ `stars=` go to both.

**Rendering** (`main.js`): one scene, two cameras (`views[j] = { cam, chase, hud }`), drawn with
`setViewport` + `setScissor` (three's viewport y is from the bottom: P1 at y = H/2). Per view:
kart visibility (`cullKarts`: far cull, and the hide-within-2.4 m rule now also hides the OTHER
player's kart from your lens), the sky dome follows that camera, and particles are re-billboarded
for the second camera with `fx.update(0, cam2)` (dt 0 = no sim step). Blob shadows show if a kart
is seen from either view. `renderer.info.autoReset` is off across the two views, so `info()` and
the perf tools see the whole frame. **2P quality override** (`QUAL_MP`, whatever GRAPHICS says):
no real-time shadow (every kart gets a blob), `fx.q` 0.5, AI karts culled at 120 m (~7 px tall in a
400 px view — FAST's 150 m in 1P). Render scale still follows the setting (two half views = one
full view of pixels). Camera: `ChaseCam.fovMul` 0.66 in 2P (1280×400 at 66° vertical is a 128°
fisheye sideways; 0.66 keeps ~1P's horizontal FOV). `startRace` also renders one real split frame
during the warm-up. `resize()` only runs when the split changes (setSize reallocates the buffer).

**HUD** (`hud.js`, `.hx-*` + `body.split2` rules in ui.css): `createHud(root, { pn })` follows
`race.humans[pn]`; `#hud` = the top half (P1), `#hud2` = the bottom half (P2), each laid out inside
its half at ~80 % of the 1P size, with a P1 (gold) / P2 (cyan) badge bottom-left. Lap, time,
place, rank list (own kart ringed in the player colour, the other human thin-ringed), stars, item
slot + roulette (smaller), meter, pops, banners/events/warnings (below the item slot), wrong-way —
all per half. **Shared:** the countdown (P1's, on the split line), the pause menu, and ONE minimap
(P1's HUD, bottom-right of the top half — straddling the split it covered P2's place) that rings
both humans with their number. `race.ui` entries reach both halves (`hud.drainsUi = false` on all
but the last HUD); each HUD registers its own item-event collector (`_hudSys<pn>`). The body class
is `split2`, NOT `p2`: ui.css already uses `.p2` for "2nd place" on the results panel.

**Audio:** each human kart gets its own engine voice (`audio.js` `S.playerVoices`); the listener
is the midpoint of the two cameras (P1's heading); each human's drift/offroad loops are their own.

**Results / cup:** the results header shows both players (badge, portrait, place); the headline
celebrates the better-placed one ("P1 WINS!" / "P2 ON THE PODIUM!" / "GREAT RACE!") and the sub-line
cheers both; both rows are highlighted (P1 gold, P2 cyan) with badges. Best times record for both.
`M.cup.humans = [p1Racer, p2Racer]`: standings highlight + badge both, ties list humans first, the
podium names both players' places, both cheer on the floor (`stage.podium(order, [ids])`), and
either one winning unlocks Star Road.

**Measured:** gate (`tools/check.js`, 2P on Easy on every track: each control drives only its
own kart, per-player assist, both finish, ≤ 5 flip/spin AI item hits each — measured 0–2). Band
probe (15 races, wobbly kid P1 + a medium-AI "dad" P2, Easy): kid's mean place 6.1 with the
trailing-human band vs 7.5 with a nearest-human band (1P wobbly kid ≈ 5.6); dad 1.0. Perf: README
"Performance" (2P table). Browser: `node tools/twoplayer-test.mjs` → TWO PLAYER TEST: PASS.

## Online (online agent — `src/protocol.js`, `src/netgame.js`, `src/net.js`, `src/online.js`, `server/`)

Three permanent public lobbies, **EASY 🙂 / MEDIUM 😎 / HARD 🔥** (the menu's faces; the difficulty
drives the bots and the item mercy). Each is an 8-kart grid: up to **4 humans** (one per device, no
split screen online) and bots in every other slot. No accounts, no chat, no names. Players are
shown by their racer, with a cyan **P** (a floating marker over the kart, a ring in the rank list,
minimap and results) and a gold **YOU** for yourself.

**Lobby lifecycle** (`server/lobby.js`):
1. **idle.** No timer, no simulation.
2. The first human joins → **waiting**. Once the first racer has picked, a 12 s countdown
   (`NET.WAIT_S`) starts. It drops to 3 s when all 4 are in and picked.
3. → **starting.** START is sent `LOAD_S` (4 s) before the 3.6 s countdown, so every client has
   time to load and warm up. The countdown runs on the synced clock.
4. → **racing** → **results.** Results stay up for 10 s, and the race keeps running behind them.
5. → the next track in `ROTATION` (beach → ice → volcano → castle → jungle → bedroom → **star**; Star Road is in, since
   online racing is its own reward).

Humans who join mid-race pick a racer and then **spectate**. The camera starts on the leader and
◀ ▶ (keys, pad or touch arrows) cycle through the karts. They race in the next one. **A human
leaving mid-race hands their kart to a bot** (same kart and place, the lobby's difficulty, no P
badge any more). If no human is left in the race, it is called at once. **The last human leaving
from any phase resets the lobby**: the race is dropped, the timer stops and it goes back to idle
(measured 0–0.4 % CPU). A member silent for 12 s is dropped, and a race is capped at laps × 100 +
75 s so an AFK kid can't hold a lobby.

**Authority** (Mario Kart style, the local feel is single player's):
- **Your own kart runs on your device** with the exact physics. It is created by the normal
  `createRace` for the server's grid and stepped by the normal `race.step` in main.js. It has zero
  input lag and is never corrected. The client sends its kart state 30 Hz, unreliable, 61 bytes.
- **The server owns everything else**, running the pure modules headlessly at 60 Hz: bots, items
  (boxes, stars, the roulette RNG, projectiles, hazards, hits, spills), laps and checkpoints,
  positions, the finish and the results.
  - Humans are `remote` karts there. Each report is brought forward to the step's time along an arc
    (the yaw rate comes from the last two reports), eased in (25 % of the error per step), and dead-
    reckoned between reports (≤ 0.5 s, so a hidden tab's kart waits).
  - A jump over 60 m with no respawn is refused, and speed is clamped at 45 m/s. That's loose on
    purpose: this is a family game, not anti-cheat.
- **Hits on a human.** The server decides the collision against the reconstructed position. The
  item `hit` event goes to everyone, and the victim's device applies `applyHit` to its own kart
  (clearing its mirrored shield/star first, because the server already decided). A super-star bump on
  a human goes through `items.hitKart` too (`race.starHit`), so the victim hears about it.
- **Items used by a human.** Pressing the item button sends `USE`, and the server fires the item.
  Self-effects come back as events the owner applies locally: Turbo Rocket → `addBoost`, Super Star
  → `invincT`, Bubble Shield. The TNT's hops are counted from a hop counter in the reports.
- **Kart-kart bumps.** Your device bumps your kart off the interpolated others (the normal
  `collideKarts`). The server bumps bots off the humans' reconstructed positions.

**Client** (`src/netgame.js`, PURE, shared by the browser and `tools/netbot.mjs`): `NetRace.attach(race)`
sets `race.netClient` and marks every other kart `remote`. It also sets `items.W.mirror`, which
stops the items world being simulated; it's filled from snapshots instead. It puts an injector first
in `race.systems`. Then:
- `preStep()`, before every step, sets remote karts from **snapshot interpolation**:
  - The view sits ~100 ms (`NET.INTERP`) behind the snapshot stream. The latency offset is the fastest
    (recv − t) over 3 s, slewed ≤ 1 ms per snapshot.
  - The view advances with the local sim clock, exactly DT per step. A wall-clock render time made
    frames that run 0 or 2 steps hitch every remote kart by ~35 cm.
  - x/z use a cubic Hermite through both snapshots' velocities. It extrapolates ≤ 250 ms when
    snapshots stop.
  - The snapshot carries every `animateRacer` field (drift, driftAngle, charge, boost, air, hit/spin,
    respawn), so leans, flames, flips and the rescue cloud show on remote karts.
  - It also mirrors your kart's server-owned fields (stars, item, roulette, shield, star, TNT, lap,
    place) and releases server events. Events about you go at once. Everyone else's wait until the
    view reaches them.
- The injector pushes those events into `race.events` inside the step, so main.js, hud.js and
  itemviews.js react exactly as offline.
- `postStep()` collects your cosmetic kart events and hops, and edge-detects the item button → USE.
- `correctClock(acc)` keeps `race.t` on the server's clock. It jumps when off by more than 0.25 s,
  and otherwise slews 2 ms per frame. This is how GO, the start boost and the race timer line up
  across devices.

**Hooks in shared files** (all small and commented; offline behaviour unchanged, all gates PASS):
- **race.js:** `kart.remote` skips physics, the start boost and the ev reset. `race.netClient` skips
  laps, positions, the rubber band and the end of the race. `race.starHit`.
- **physics.js:** `collideKarts(karts, starHit)`.
- **items.js:** `W.mirror` makes step() return early.
- **main.js:** `G.netGrid` (the server's grid in `entrantsFor`) and `G.net` = online.js's
  `{ setup(race) (after IV.attach), preStep, postStep, frame(dt) }`. `G.net` is null offline.
- **menu.js:** ONLINE under 2 PLAYERS; online.js is imported lazily so it can never break the offline
  game. `menuKit()` (the screen framework for online.js), the online pause, and the results buttons.
- **hud.js:** `k.netHuman` → `.hx-rank.net` and a cyan minimap ring.
- **ui.css:** the "ONLINE" section at the end. The main menu buttons shrank 3.8 → 3.25 vmin to fit
  6 buttons.

**Screens** (`src/online.js`, built with menu.js's framework, so keyboard, pad and touch work like
every other menu):
- **Lobby list.** Three cards: face, name, 4 human slots (portraits, `?` = choosing), and a state
  line: "EMPTY — BE THE FIRST!" / "STARTING IN 8" / "RACING · LAP 2/3 · Taco Volcano" / "FULL!".
  Live at 1 Hz.
- **Racer select.** The normal select look. Racers another human has are greyed with a P and can't be
  picked; the server refuses a race for one with `taken` too.
- **Waiting room.** "RACE STARTS IN 7", player cards (YOU / P / BOT), and the first/next track card.
  ▶ I'M READY! is a harmless focused button, and LEAVE is next to it.
- **Race / spectate.** A "WATCHING <racer> ◀ ▶ · YOU'RE IN THE NEXT RACE!" strip.
- **Online pause.** Esc / Start / ❚❚: "the race keeps going". KEEP RACING (focused), SETTINGS, LEAVE.
- **Results.** Other humans are ringed with P, you get YOU. "NEXT RACE IN 9" with **▶ NEXT RACE!
  focused** (a kid mashing A must never leave by accident) and LEAVE.
- **Connection pill.** Top-right on menus, bottom-left in a race: `ONLINE · 23 ms` (`· ws` on the
  fallback), `CONNECTING`, `OFFLINE`, `PLEASE REFRESH`. It's hidden in a touch race while healthy.
- **Problems.** An unreachable server gives "The online track is closed right now…" with auto-retry
  every 4 s and TRY AGAIN. A drop mid-race goes back to the lobby list with "Oops! We lost the
  connection…" and reconnects by itself. A protocol mismatch shows "please refresh the page!" with
  REFRESH.

**Wire** (`src/protocol.js`, `PROTOCOL_VERSION` 5, checked at HELLO; 3 = branches' kart route, see **Branches**; 4 = `jungle` in `ROTATION`, which an older client can't build; 5 = `bedroom` likewise):
- JSON messages `{t, …}` go over geckos `emit('m')`, where reliable = resent 4× every 50 ms, or over
  WebSocket text.
- The two hot paths are binary frames: SNAPSHOT at 20 Hz, unreliable, ~490 B for 8 karts plus items;
  and STATE at 30 Hz, unreliable, 61 B.
- Events (item events + lap/final_lap/finish/race_done) are batched per snapshot, reliable, with kart
  references as indexes.
- Transport is DAWG ARENA's: geckos.io v3, ICE mux on ONE UDP port, with a WebSocket fallback. The
  client picks WebRTC first (5 s timeout).
- Clock: a ping every second; the offset comes from the lowest-RTT of the last 12 and is slewed
  ≤ 1 ms per ping. A jumping offset moved each client's reported kart by v × jump on the server.
- Server URL: `?server=` wins; a private-IP page → same host :8955; anything else → `PROD_SERVER`
  (`https://orion3-net.advicedawg.com`). Ops and env: `server/README.md`.

**Measured** (`tools/online-test.mjs`: its own server + 3 netbots, 2 over WebRTC and 1 over WS, + the
GPU browser over WebRTC; 1-lap races):
- **Drawn-position jitter per rendered frame** (cm; distance from the time-weighted midpoint of the
  neighbouring frames):

  | network | remote humans p95 / max | bots p95 | your own kart p95 |
  |---|---|---|---|
  | LAN | 0.5–3.2 / ≤ 4.4 | 0.6–1.6 | 0.2–0.3 |
  | 100 ± 30 ms each way, 5 % loss | 1.1–2.8 / ≤ 5 | ≤ 1.9 | 0.2–0.4 |

  These are ranges across the final runs. A kart covers ~37 cm per frame at 22 m/s. Before the fixes
  it was 6–18 cm p95 on the LAN.
- **Snapshots:** 20.0 Hz, gap p95 54 ms on the LAN. On the bad network: 18.8 Hz, p95 97 ms, 6 % of
  steps extrapolated.
- **Items and hits resolve:** 9 netbot races had 9 hits on the netbots and 8 items fired; the browser
  saw 122 events in one race and 0 were released late.
- **Server:** 3 humans + 5 bots use 6–10 % of one core (the lobby's step is 0.3–0.4 ms at 60 Hz).
  Idle is 0–0.4 %.
- Gates: `node server/selftest.js` (in-process lifecycle + codecs + hits + real NetRace clients →
  SELFTEST: PASS) and `node tools/online-test.mjs [--lag 100 --jitter 30 --loss 0.05]` → ONLINE TEST:
  PASS.

## Verification (every agent)

- `node tools/check.js` — the gate. Must print PASS. It builds every track through the real
  `track.js`, checks geometry (closed, no self-overlap except tagged bridges, widths, item boxes
  and pads on the road, checkpoints ordered), and runs a **headless 8-AI race on each track**
  through the real `physics.js`/`ai.js`/`race.js`: every AI finishes 3 laps within a time
  limit, nobody is stuck > 3 s, lap times are sane. Add your own checks to it.
- `node src/physics.js` — physics self-test (slide/turbo timing, top speeds, hang-time boost, stat mapping).
- `node tools/balance.js [--n 48] [--kid] [--wobbly]` — the balance table (**Balance**); ~10 min for
  everything at N=48 on the hub, `--tracks`/`--diff` to narrow. Run it after any physics/AI/item tuning.
- Visual: `node tools/shot.mjs '<url query>' <out.png>` screenshots through the **GPU headless
  Chrome on Unraid** (CDP `http://192.168.15.100:9333`, real WebGL on an Arc B60 — see memory
  `reference_gpu_headless_browser`). **Always close your page in a `finally`** — leaked tabs
  hold VRAM. It is vsync-locked: rAF timing is meaningless there. The GPU Chrome reaches the hub
  dev server at `http://192.168.15.78:8960/`. Look at your screenshots (Read the PNG) — a
  feature isn't done until you've seen it.
- URL debug params (core provides, all extend): `?track=beach&racer=orion&skip=1` jumps straight
  into a race, `&cam=x,y,z,tx,ty,tz` pins the camera, `&t=12` fast-forwards the sim 12 s with AI
  driving the player, `&ai=1` lets AI drive the player, `&hud=0`. Also `&diff=easy|medium|hard`,
  `&slot=0..7` (player grid slot, default 6), `&laps=N`, `&seed=N`, `&touch=1` (force touch UI),
  `&auto=1` (auto-accelerate), `&hd=0` (debug: procedural drivers), `&shadows=0`, `&fx=0`, `&q=low|high|auto` (quality),
  `&players=2` (split screen; `&racer2=`, `&dev1=`/`&dev2=` `auto|kb|kbL|kbR|pad:N`, `&auto2=0|1`,
  `&helper1=`/`&helper2=0|1`), `&fixture=1` / `&branch=<id>` (shortcuts, see **Branches**), `&letters=1|0`,
  `&ctrgot=1`, `&ctr=all|<ids>`, `&paint=gold|rainbow` (O-T-R letters, see **Modes and UI**). `window.__OTR` exposes game
  state for tests (see **Core runtime APIs**). UI: `?screen=<name>` opens a menu screen (see
  **Modes and UI**); `__OTR.menu` = `{ M, screen, show(name), action('up'|'ok'|'back'…), launch(trackId) }`.
- `node tools/slide-test.mjs` drives the player through a real power slide in the browser
  (3 perfect turbos) and screenshots each flame colour to `shots/slide/`.

## Quality, camera, loading (QA agent)

- **Quality** (`main.js` `QUAL`, `setQuality(v)` also on `__OTR` and the menu api; URL `?q=low|high|ultra|auto`;
  save `settings.quality`; Settings → GRAPHICS shows AUTO / ULTRA / FANCY / FAST):
  - `low` (FAST) = pixel ratio ×0.85, no real-time shadow (player gets a blob), `fx.q = 0.5` (half the particles),
    AI karts culled at 150 m (230 m otherwise).
  - `high` (FANCY) = the picture the game had before 2026-11-20, unchanged.
  - `ultra` = `high` + the ULTRA picture below (post-processing, relief surfaces, a wider sun shadow).
  - `auto` = a ladder, ultra → high → low, one step DOWN for the session (never back up) when the median rAF
    interval over two consecutive 2 s windows of racing exceeds 20.5 ms; at ultra also when more than 1 frame in 8
    is late, so a machine that cannot hold ULTRA lands on exactly the old `high`. Touch devices
    (`pointer: coarse`, `?touch=1`) start the ladder at `high`.
  Pixel ratio, particles and post apply at once (post compiles nothing); shadows (on/off, range, map size) only in
  `startRace` (the toggle recompiles every shader; compileAsync pays); relief surfaces are chosen in `loadTrack`.
  2P split screen never gets post, relief surfaces or the real-time shadow (`QUAL_MP`).
- **The ULTRA picture** (2026-11-20; measured cost in README.md "Performance"):
  - **Post** (`src/postfx.js`, `post.frame(scene, cam)` — main.js draws EVERY view through it; off = plain
    `renderer.render`). On: scene → 4× MSAA target → bright pass ½ → ¼ → ⅛ → 1/16 → tent upsamples blended back
    (`scatter`) → composite (screen-blend bloom, boost streaks driven by `chase.fovK`, vignette, +6 % saturation,
    light S-curve, dither). The scene target carries three's XR flag and `internalFormat RGBA8`: three then renders
    into it exactly as into the canvas (per-material tone mapping + sRGB, `toneMapped:false` respected), so effects
    at 0 = the FANCY frame and the program cache key is the canvas's — no second set of shaders. What blooms:
    brightest channel over `thr`, ×`white` (0.22) when unsaturated, ×`sky` (0.08) on sky pixels — **the sky dome
    writes alpha 0** as that mask (the canvas has no alpha). Per track: env `bloom` / `bloomThr` / `vignette`
    (`post.setLook`). Test tools that time a frame wrap `post.frame`, not `renderer.render` (`playtest.mjs`).
  - **Relief surfaces** (`trackmesh.js` `SURF` / `surfaceMat`, `buildTrackMesh({ rich })`): road, shoulders and
    terrain become MeshPhong with a normal map and a per-texture specular (same diffuse term as Lambert).
    The normal maps are derived from the albedo by `tools/normalgen.py` → `assets/tex/n/<name>.jpg` (no
    generation; roads 1024 px, the rest 512 px, 2.9 MB in all, loaded only with their track and only in ULTRA).
    A texture with no `SURF` entry stays Lambert. `?rich=0` / `?post=0` switch either off for A/B.
  - **Sun shadow** ±60 m at 3072² (±42 m at 2048² otherwise): about the same texel size, 43 % more reach.
- **Kart paint reflects the sky, every tier** (`racerart.js` `setKartEnv`, `trackmesh.js` `skyEnvCanvas`):
  `MAT.paint/gold/jelly` get the track's sky as an equirect CANVAS texture (not a PMREM target: the race, menu
  stage and portrait renderers each prefilter their own copy), specular half only (`lights_fragment_maps` patched:
  no IBL irradiance, so racer colours stay as tuned), `envMapIntensity` 0.5–0.6 — the karts are flat-panelled and a
  strong reflection just fades a whole panel (tried 1.5; real-metal gold also tried: a painted LDR sky turns it
  cream). Tyres are a lathed profile with rolled shoulders, 24 sides (were 12-sided cylinders).
- **Race warm-up** (`startRace`): `compileAsync` → `renderer.initTexture` for every texture in the scene → one
  render with frustum culling off (uploads every vertex buffer). `loadTrack` awaits `texturesReady()` (trackmesh:
  every `loadTex` image in flight, 5 s cap) so a jpg can't land mid-race. `loadTrack` disposes the old track's
  geometries, materials and textures (`disposeGroup`).
- **Chase camera** (`camera.js`): slides sideways to stay `CAM.wallMargin` (0.9 m) inside the boundary line from
  `track.project` (no clamp on `'fall'` edges), eases back out; under `tunnel` samples caps height at
  `cy + CAM.tunnelCap` (5.5 m). main.js hides an AI kart that is within 2.4 m of the camera.
- **fx.js**: additive sprites fade out inside 5 m of the camera; every sprite's size is capped at 0.075 × its
  camera distance; exhaust flames are 0.17–0.4 m at alpha 0.55 (the old 0.55 m / 0.85 stacked to white over the kart).
- Tools: `tools/playtest.mjs` (AI-driven live race, chase shots every 4 s + contact sheet, `--perf` draw calls/
  tris/render() CPU/GPU timer ms/whole-frame CPU), `tools/realflow.mjs` (whole game in one session with real keys),
  `tools/input-test.mjs` (fake Xbox pad + keyboard), `tools/leakcheck.mjs` (memory across track switches).
  Measured numbers are in README.md "Performance".

## Hard-won rules inherited from the sibling projects

- three.js compiles a shader per material×light-count the first time it's drawn: **never
  add/remove/hide lights at runtime** (keep a fixed pool, set intensity 0), and warm up with
  `renderer.compileAsync(scene, camera)` before the race starts.
- A textured material multiplies colour by the texture's luma — a dark texture turns bright
  colours brown. Check it in a screenshot.
- `MeshBasicMaterial` + `toneMapped:false` for things that must keep their colour (HUD-ish
  world signs, item glows).
- Draw calls are the budget on the Steam Deck: merge static scenery per material, instance
  repeated props (palms, cones, stars, item boxes).
- Everything must work on keyboard, pad (Steam Deck 1280×800) and touch.
- Kid-first: big readable text, no reading required to play, nothing scary, generous timing.

## Cross-module APIs (stubs exist from the start so nobody blocks on anybody)

**`src/audio.js`** (audio agent owns; core calls it; every call must be safe before assets load
and when muted):
```js
export const audio = {
  init(),                 // idempotent; creates AudioContext lazily
  unlock(),               // call on first user gesture (keydown/pointerdown/gamepad press)
  play(name, { vol=1, rate=1, pan=0, at=null /* {x,y,z} world pos for distance falloff */ } = {}),
  music(name | null),     // crossfade to a track by name ('title','beach','ice','volcano','castle','star','results'), null = stop
  engineStart(id, isPlayer, racerId?), engineUpdate(id, { speed, maxSpeed, throttle, drift, boost, air, pos,
               /* optional: */ charge, offroad, racerId }), engineStop(id), enginesOff(),
  listener(pos, forward), // camera for distance falloff
  setVolumes({ master, music, sfx }), toggleMute(), muted,
  // added by the audio agent (all optional, all safe): see "## Audio" at the end of this file
  pause(on), bark(racerId, kind), preloadMusic(name), volumes, loaded,
};
// play() returns a handle { stop(fadeSec), set({ vol, rate, at, pan }), playing }; opts also take
// loop:true (for drift_loop/offroad/bomb_roll) and delay (s).
```
SFX names used by the game (audio agent provides all; unknown names are a silent no-op):
`countdown, go, hop, land, drift_start, drift_loop, charge_red, turbo1, turbo2, turbo3, fizzle,
overheat, pad, start_boost, wall, bump, offroad, star, item_box, roulette, item_get, bomb_roll,
explode, rocket, rocket_lock, tnt_drop, tnt_on_head, tnt_tick, nitro, splat, spinout, shield_up,
shield_pop, super_star, remote, warp, flip, lap, final_lap, finish, win, lose, menu_move,
menu_ok, menu_back, respawn` plus announcer VO: `vo_3, vo_2, vo_1, vo_go, vo_final_lap,
vo_you_win, vo_orion_wins …` — full lists in **## Audio** below.

**`src/racers.js`** (characters agent owns):
```js
export const RACERS = [{ id, name, blurb, stats: { speed, accel, turn }, colors: { kart, accent, trim } }, …];
export function buildRacer(id, { hd = false } = {}) // -> { root: THREE.Group, rig }  (sync; HD may swap in later)
export function animateRacer(rig, s, dt)
//  s = { speed, maxSpeed, steer (-1..1,+left), throttle, drift (-1|0|1), driftAngle (rad),
//        charge (0..1), boostT (s), air (bool), airT, landT (s since landing), hitT (0..1 flip/spin progress),
//        hitKind, spinT, cheer (bool), sad (bool), t (s) }
//  rig.exhausts : Object3D[]  (world anchors for flames), rig.wheels : Object3D[] (for skid marks),
//  rig.head : Object3D (for TNT-on-head), rig.body
export function renderPortrait(id, size) // -> HTMLCanvasElement (offscreen render, for HUD/menus)
```

**Kart state** (`physics.js`, core owns — other modules read these fields, and items add
effects through `physics.applyHit(kart, kind)` / `physics.addBoost(kart, secs, tier, kick)`):
`pos, vel, yaw, speed, steer, drift, driftAngle, charge, turbos, boostT, air, airT, onRoad,
surface, stars, item, itemCount, shieldT, invincT, hitT, hitKind, spinT, slowT, s, lap,
lapsDone, place, finished, finishTime, racerId, isPlayer`. Units/meaning:
- `yaw` = direction of TRAVEL; the body is drawn at `yaw + drift·driftAngle` (the slide swing).
  `speed` signed m/s along yaw; `vel` world m/s (incl. `push`, the decaying side-shove from walls
  and bumps); `vy`, `air`, `airT` (s in the air), `landT` (s since landing), `hop` (this air is a hop).
- slide: `drift` −1/0/+1 (+ = left), `driftBtn` 'a'|'b', `charge` 0..1, `inRed`, `turbos` 0..3
  this slide, `overheat`, `fizzleT` (s of smoke left).
- boost: `boostT` reserve seconds (decays 1/s, raises top speed, cap 3 s), `boostTier` 1..3
  (3 = purple flames).
- hits: `hitT` = **seconds left** of a flip (`hitDur` total; main passes progress `1 − hitT/hitDur`
  to animateRacer), `spinT` seconds left of a spin-out, `slowT` wobble seconds, `stallT` start stall,
  `shieldT`, `invincT` (super star: immune + knocks others aside + top speed), `stars` (≥10 = +`T.STAR_BONUS` top, 4 %), `cornerF` (corner scrub factor, 1 = none), `assist` (kid assist on:
the player on Easy / KID HELPER).
- track/race: `s` (main-equivalent on a branch), `si` (sample hint, combined across routes), `route` / `rs`
  (0 = main, b + 1 = a branch; s on it — see **Branches**), `lat`, `ground` (surface y under the kart), `nrm` (smoothed
  ground normal), `lap` (1-based current), `lapsDone`, `nextCp`, `progress` (m, for positions),
  `place`, `finished`, `finishPlace`, `finishTime`, `lapTimes[]`, `frozen` (grid), `respawnT` /
  `respawnAt` (rescue in progress and where it drops you), `ctrl` (last control used).
- `ev[]` — this step's events (strings or `[name, value]`), see Core runtime APIs.

## Core runtime APIs

**`physics.js`** (pure): `DT`, `T` (every tuning number — read these, don't copy them),
`createKart({racerId, stats, isPlayer, easyBoost, pace, index})`, `placeKart(k, slot, track)`,
`stepKart(k, ctrl, track)`, `collideKarts(karts)`, `topSpeed(k)`, `baseTop(k)`, `redStart(k)`,
`addBoost(k, secs, tier=1, kick=3)` (reserve + an instant speed kick), `applyHit(k, 'flip'|'spin'|
'wobble')` → true if it landed (false if shielded/invincible; a shield pops), `beginRespawn(k, why,
track, atS?)`. Control object (player and AI alike): `{ steer (−1..1, +left), throttle 0..1, brake
0..1, hopA, hopB }` (shoulders are HELD booleans; physics does its own edge detection).
Kart events (`k.ev`): `hop, land (air s), drift_start, drift_end, charge_red, turbo1, turbo2,
turbo3, fizzle, overheat, pad, ramp, hang1, hang2, wall (0..1), bump (0..1), respawn ('splash'|
'fall'), respawned, hit (kind), stars_lost (n), shield_pop`.

**`race.js`** (pure): `createRace({ track, entrants: [{racerId, stats}], playerIndex (−1 = all AI),
players ([{ index, easyBoost, assist }] — 2P, see **Two players**; then `race.humans`, kart `pn`,
`race.step([c1, c2])`), difficulty, laps, seed, easyBoost, noStall, assist })` (`assist` = kid assist for the player, default
`easyBoost ?? difficulty === 'easy'`) → `race` with `karts, brains, player, phase
('countdown'|'race'|'done'), t (s; negative during the countdown), order (by place), laps,
stats[] (per-kart gate stats), autoPlayer (AI drives the player)`, `race.step(playerCtrl)`,
`race.events` (this step: `{type:'count', n}`, `{type:'go'}`, `{type:'lap', kart, lap}`,
`{type:'final_lap', kart}`, `{type:'finish', kart, place}`, `{type:'race_done'}`, `{type:'stall',
kart}`, `{type:'kart', kart, e, v}` for every kart event incl. `start_boost`),
`race.addSystem(fn(race, dt))` (**items agent: hook item logic here** — runs every step after
physics and kart bumping, before laps), `race.results()`. Online: `kart.remote`, `race.netClient`,
`race.starHit(victim, by)` (see **Online**). `simulate(race, {maxT, playerCtrl, onStep})`
runs a whole race headless. Countdown = 3.6 s; start boost window `cfg.startWin` around GO (Hard
−0.25..+0.1 = `START_WINDOW`), edges read `ctrl.rev ?? ctrl.throttle` (early mash after the first
countdown step = stall, not on Easy). After the player finishes the AI drives their kart; the race is
called 20 s later (unfinished karts get estimated times).

**`ai.js`** (pure): `DIFFICULTY` table (pace, P(slide), P(turbo), reaction, start boost, rubber
band + its ramp distances, line, wobble, grab, dodge — see **Balance**), `createBrain(kart, track, difficulty,
seed)`, `drive(brain, race)` → control object, `kidAssist(kart, track, ctrl)` → the player's control with
the kid-assist steering nudge (race.js applies it when `kart.assist`), `ASSIST` (its tuning).

**`main.js`**: `setState(name)` / `onState(fn(state, prev))` — states `boot, title, countdown,
race, finished, results` (menu.js runs every menu screen inside `title`; see **Modes and UI**).
`window.__OTR`: `ready, state, race, track, player, humans, G, scene, camera, renderer, chase, fx, audio,
T, DT, In, camera2, chase2, hud2, views, override(ctrl|null, pn = 0)` (drive the player; pn 1 = P2), `advance(secs)` (fast-forward, silent),
`script(n, fn(k,i) → ctrl, {draw})` (step n frames with scripted controls; returns the player's
kart events), `hold(bool)` (freeze the live loop), `render()`, `info()` (`renderer.info` calls/
triangles), `loadTrack(id)`, `startRace()`, `endRace()`, `hud`, `menu`.

**`hud.js`** (UI agent): `createHud(el, { pn = 0 })` (pn: which human it follows, 2P) → `{ show(bool), update(view, race), count(n|'GO!'|null),
banner(text, ms, cls), event(text, {ms, cls, icon}), warn(key, text|null), pop(text, cls),
results(rows|null) }`; `view` = `{lap, laps, place, speed, charge, redStart, inRed, drift,
overheat, turbos, boostT, boostMaxT, stars, finished, raceTime, wrongWay}`; `race` feeds the rank
list, minimap, wrong-way, pops and item events. `menuOwnsResults` (set by menu.js) turns the stub
results panel off. Also exports `portraitURL(id, size)` (cached data URL of `renderPortrait`),
`clock(t)`, `ordSuffix(n)`.

**`input.js`**: `update()` once per frame; `controls` (same shape as the control object + `item`),
`hit(name)` edges (`hopA hopB item pause mute fullscreen confirm back up down left right`),
`settings.autoAccel`, `initTouch()` wires `[data-btn]` elements, `onGesture(fn)` (audio unlock).
2P: `players[0|1]` (`controls`, `hit`, `down`, `autoAccel`, `device`), `multi(on)`,
`setDevices(d1, d2)`, `autoDevices()`, `takeJoins()`, `deviceId()`, `deviceLabel(d)`,
`padIndices()`, `KEYMAP_L` / `KEYMAP_R` (see **Two players**).

**`trackmesh.js`**: `buildTrackMesh(track)` → `{ group, env, sky, groundAt, isClear, aboveWater,
update(dt,t) }`; `loadTex(name, fallback, opts)` (instant procedural canvas, upgrades to
`assets/tex/<name>.jpg|png` when it loads); `PROC` (procedural textures), `THEMES`, `WALLS`,
`mergeGeos(geos)`.

**`fx.js`**: `createFx(scene)` → `{ kart(k, rig, dt, camPos), burst(kind, pos, opts), update(dt, camera),
clearSkids() }` (`update(0, cam)` re-billboards for another camera without stepping — 2P's second view); burst kinds `land poof fizzle overheat wall splash turbo pad sparkle`; `FLAME`
colours. Two particle draw calls + one skid-mark mesh; no lights.

## Audio (audio agent)

Files: `src/audio.js` (runtime), `tools/gen-sfx.mjs` / `gen-vo.mjs` / `gen-music.mjs` (ElevenLabs,
key read from `/home/ws/studio/.env`, never printed), `tools/audio-lib.mjs` (shared trim/normalise/
index helpers), `tools/looppoints.mjs` (SO2's loop finder as a module), `tools/sfx-qa.mjs` (an
audio model "listens" and scores each file vs its prompt), `tools/mixprobe.mjs` (decode gate + mix
table), `audio-test.html` (button bench: every SFX/VO/music, engine sliders, 6 orbiting AI karts,
auto-drive demo; shift-click = hear the synth fallback). Assets: `assets/sfx/*.mp3` +
`assets/sfx/index.json`, `assets/audio/*.ogg|mp3` + `assets/audio/index.json`. Raw API responses in
`tools/sfx-raw/` (music raws in `tools/sfx-raw/music/`) so `--force` re-processing is free; `--regen`
re-bills and needs explicit names.

**Graph** (DAWG ARENA's measured lessons): one-shots, engines and VO → `sfxBus` (user SFX fader) →
`sfxOut` (master) → 4x-oversampled tanh **soft clipper** (linear below 0.72) → out. Music: `<audio>`
decks → `musicDuck` → `musicBus` (user music fader) → `musicOut` (master) → out — its own path, never
through the clipper. The same `buildMix()` builds the live graph and mixprobe's offline copy, so the
probe can't drift from the game. Balance = `TRIM` (dB per sound) in audio.js; files are mastered by
the generators to a per-category **loudest-100 ms** target (impacts -10, turbos -11..-13, pickups/
movement -15/-16, UI -16..-18, VO -14), synth fallbacks to the same targets.

**Measured mix** (`node tools/mixprobe.mjs`, output dBFS through the real graph, default faders
master 0.9 / music 0.7 / sfx 1): SFX loud100 median -19.4 (turbo3 -15.4, explode -14.4, menu blips
-24); VO -16.4 (sits on top, ducks music to 70%); player engine bed -23 dB rms at speed (-33 idle);
AI engine -25 @5 m, -33 @15 m, -42 @40 m; music -25..-26 dB rms (tracks normalised to -18 LUFS);
spatial explode -17.7 @10 m, -27.7 @30 m, -33.7 @60 m, culled >110 m. Player turbos/pads/super star/
explosions duck the music 20-40 % for the sound's length. All 138 files decode in Chrome 152.

**Engines** are synthesised, no samples: sawtooth + half-rate square through a tanh drive and a
resonant lowpass, amplitude "putt" at half the firing rate, 7 Hz FM wobble; pitch 52→150 Hz with 3
gear-ish rev dips; throttle opens the filter and the drive; boost adds a triangle whine at 7x;
air flares revs +14 %; drift adds band-passed tyre squeal whose pitch rises with `charge`;
`offroad` adds a low rumble. Per-racer pitch (`ENGINE_PITCH`: King Dad 0.82, Zappy 1.28 …) comes
from `racerId`. Player gets its own voice; the **4 nearest AI** within 60 m share a pooled set
(re-picked every 150 ms, mild doppler); everyone else is silent — ~5 voices max on a Steam Deck.

**Music** streams from `<audio loop>` through `createMediaElementSource` (never decoded into a
buffer). Each file is a **seamless loop body** cut by the loop finder (the intro is dropped), Opus
.ogg primary (measured gapless in Chrome; MP3/WAV drop ~6 ms per loop), MP3 for browsers without
Opus, Super Orion 2's track as a last fallback. Files are fetched whole into a blob: URL first,
because the dev server has no HTTP Range support and Chrome then can't seek/loop an Ogg stream.
Two decks crossfade 0.9 s. The context suspends and music pauses while the tab is hidden.

**Unlock**: `init()` also installs keydown/pointerdown/touchend/mousedown listeners that call
`unlock()`; gamepads need the caller (main.js's `In.onGesture` does it). `music()` asked before the
unlock is remembered and starts on unlock. Engines can be registered before init.

### SFX (all ElevenLabs sound-generation, every one with a synth fallback)
| name | when |
|---|---|
| `countdown`, `go` | 3-2-1 beeps, GO |
| `hop` (2 takes), `land` (2) | shoulder hop boing, landing thud |
| `drift_start`, `drift_loop` (seamless, `loop:true`) | tyre chirp, held slide squeal |
| `charge_red` | slide meter entered the red window (ding) |
| `turbo1`, `turbo2`, `turbo3` | slide turbos, rising size/length 0.8/1.0/1.5 s |
| `fizzle`, `overheat` | too-early puff, overheated steam + sputter |
| `pad`, `start_boost` | turbo pad zap-whoosh, start-line rocket launch |
| `wall` (2), `bump` (2) | wall bonk, kart-to-kart bonk |
| `offroad` (seamless loop) | gravel/grass rumble while off-road |
| `star`, `star_spill` | star pickup pop-twinkle, stars spilling when hit |
| `item_box`, `roulette`, `item_get` | box smash, one roulette tick (call per tick), item landed |
| `bomb_roll` (loop), `explode` (2) | Taco Bomb rolling, cartoon boom |
| `rocket`, `rocket_lock` | Cosmic Rocket launch, lock-on beep-beep |
| `tnt_drop`, `tnt_on_head`, `tnt_tick`, `nitro` | crate thunk, bonk-boing onto a head, one tick (call per second), Nitro glass+boom |
| `splat`, `spinout`, `flip` | Ice Cream Splat, spin-out slide whistle, flip whoosh-boing |
| `shield_up`, `shield_pop` | Bubble Shield on / popped |
| `super_star` | Super Star invincibility shimmer |
| `remote` | TV Remote click-bzzt |
| `warp` | Warp Star whoosh |
| `lap`, `final_lap`, `finish`, `win`, `lose` | lap chime, final-lap fanfare, finish fanfare, victory jingle, gentle sad trombone |
| `menu_move`, `menu_ok`, `menu_back` | UI blips |
| `respawn`, `splash` | helper drops you back (sparkle poof), kart into water |
| `meow` (2), `purr`, `cheer` | Sootie, podium kids cheering |
| `backfire` | a misfire out of the exhaust: slide fizzle / overheat, start-line over-rev (2026-11-09: kept take 2 of 2, sfx-qa 9–10 "two quick comical exhaust pops"; take 1 was an engine rev) |
| `letter`, `ctr_fanfare` | O-T-R letter chime (main.js plays it at rate 1 / 1.12 / 1.24 for the 1st / 2nd / 3rd), the set's fanfare on the results badge + the paint unlock (2026-10-29: Gemini sfx-qa 10/10 both; synth fallbacks in audio.js) |

### VO (ElevenLabs eleven_v3; `vo_*` play on a one-at-a-time announcer channel)
Announcer (Charlie, Australian, hyped): `vo_3 vo_2 vo_1 vo_go vo_ready vo_lap_2 vo_final_lap
vo_you_win vo_great_race vo_so_close vo_new_record vo_title` ("Orion Team Racing!") `vo_choose`
("Choose your racer!") `vo_orion_cup vo_great_slide vo_super_turbo vo_ouch vo_nice_shot vo_whoa
vo_boom vo_ten_stars`; item names `vo_taco_bomb vo_rocket vo_tnt vo_ice_cream vo_shield vo_turbo
vo_super_star vo_tv_remote vo_warp_star`; winners `vo_<racerId>_wins` for all 8 (spoken with the
display names: Grumbles, Wibble, Zappy, Prickles).
Barks via `audio.bark(racerId, 'win'|'boost'|'hit'|'item')` (rate-limited to one per 5 s, never cuts
the announcer): Orion `vo_orion_woohoo/yeah/uhoh` (pitched-up voice), King Dad (Russo) `vo_kingdad_count`
("Don't make me count to three!"), `vo_kingdad_back` ("Ooh, my back!"), `vo_kingdad_remote`
("Everybody... PAUSE!"), `vo_kingdad_haha`; Mum (Sophia) `vo_mum_goodjob` ("Good job, sweetheart!"),
`vo_mum_careful`, `vo_mum_wheee`; Sootie = `meow`/`purr`; `vo_grumblin_grr vo_prickle_huff
vo_jelly_wobble vo_zapdrone_zap` (vocal SFX).

### Music (ElevenLabs music_v1, instrumental, loop bodies at -18 LUFS; SO2 fallback in brackets)
`title` 63 s heroic brass/guitar (title) · `beach` 62 s surf guitar + steel drums (coast) · `ice`
60 s glockenspiel + sleigh bells (frost) · `volcano` 81 s marimba + mariachi brass (dunes) · `castle`
87 s silly medieval march (castle) · `star` 60 s synth arpeggios (cosmic) · `results` 40 s happy
podium groove (skyway). Two audio models scored all seven 8-10/10, no vocals. `jungle` 40 s marimba + kalimba +
bongos (jungle), 2026-10-29, 1250 credits, not model-scored. `bedroom` 58 s toy piano + music box + glockenspiel (hub),
2026-10-29, 1250 credits, not model-scored (raw 100 s, loop 34.9–93.4 s, 144 BPM measured, −18.0 LUFS, TP −5.2).

### Who should call what (not yet wired, as of this writing)
- **ui/menu**: `menu_move/ok/back`; `audio.music('title')` + `vo_title` on the title screen,
  `vo_choose` on racer select; `audio.setVolumes()` from settings; `vo_orion_cup` for the cup.
  (wired by the ui agent, incl. results/podium VO, `cheer`, winner bark and `vo_new_record`.)
- **core results**: `vo_<winnerRacerId>_wins` then `bark(winner, 'win')`; `vo_great_race` /
  `vo_so_close` when the player doesn't win; `cheer` on the podium; `vo_new_record` in time trial;
  `vo_lap_2` on lap 2.
- **items**: `item_box` + `roulette` ticks (~12/s) → `item_get` + the item's `vo_*` name; `star`
  per star, `star_spill` + `bark(racer,'hit')` on hits; `bomb_roll` with `{loop:true, at}` and
  `handle.set({at})` each frame; `explode`/`nitro`/`splat`/`shield_*`/`rocket*`/`tnt_*`/`remote`
  (+ `bark('kingdad','item')` when Dad fires it)/`warp`/`super_star`, all with `at` for other karts;
  `vo_ten_stars` at 10 stars; `vo_nice_shot` when the player's weapon hits.
- Regenerate: `node tools/gen-sfx.mjs <name> --regen`, then `node tools/sfx-qa.mjs <name>`, then
  `node tools/mixprobe.mjs`. ElevenLabs starter plan: max 4 concurrent requests; SFX/VO cost ~2 k
  credits for everything, music ~1 k credits/min (≈8 k for the set).
