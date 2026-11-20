# Orion Team Racing

A Crash Team Racing-style kart racer for Orion (a young kid) and his family: the third Super
Orion game, after Super Orion 1 (2D platformer) and Super Orion 2 (3D platformer). Eight
racers, seven tracks, the CTR power slide with 3-stage turbos, a full set of silly items, the
Orion Cup, Time Trial with ghosts, a hidden shortcut on every track (follow the star trail), 2-player split screen, online lobbies, and an announcer. No reading is needed to play: title,
Quick Race, racer, track is four presses of A.

It is plain ES modules and three.js r185 (vendored), with no build step. The repo is the
deployable artifact.

![tour](shots/tour.jpg) *(`shots/tour.jpg` is local only; `shots/` isn't committed)*

## Run it

```sh
node tools/serve.mjs 8960        # no-cache static server; any static server works
# open http://localhost:8960/
```

`file://` doesn't work because ES modules need http. On the Steam Deck, copy the repo, serve it
over `http://localhost` and open it in the browser (full-screen with **F**). The Deck's controls
show up as a standard Xbox 360 pad.

Handy URLs:
- `?track=castle&racer=kingdad&skip=1` jumps straight into a race.
- `&diff=hard`, `&ai=1` (the AI drives you), `&t=30` (fast-forward), `&laps=1`, `&hud=0`.
- `&q=low|high|auto` sets graphics quality. `&hd=0` swaps the HD racers for the old procedural ones (debugging only).
- `&players=2` races two players split-screen (`&racer2=kingdad`, `&dev1=`/`&dev2=` `auto|kb|kbL|kbR|pad:N`,
  `&auto2=1`, `&helper1=0|1`, `&helper2=0|1`).
- `?screen=podium|select|tracks|settings|…` opens one menu screen.

The full list is in DESIGN.md under "Verification".

## Controls

| action | keyboard | gamepad (Steam Deck / Xbox) | touch |
|---|---|---|---|
| steer | ← → or A D | left stick / d-pad | ◀ ▶ |
| go | ↑ or W (or AUTO-GO) | A or RT | automatic |
| brake / reverse | ↓ or S | X or LT | ▼ |
| hop + power slide | Space | RB | ⤴ |
| turbo during a slide (when the bar is red) | Shift | LB | ⚡ |
| use item (hold ↓ to throw it backwards) | E or Enter | B or Y | ◆ |
| look behind you (fire an item while looking back = it goes backwards) | | stick or d-pad ↓ | |
| pause | Esc or P | Start | ❚❚ |
| mute / full-screen | M / F | | |

Either shoulder starts a slide and the other one fires the turbo, so both hands work. Up to three
turbos per slide gives an ULTRA TURBO. Nothing is bound to Ctrl, and arrows and Space never
scroll the page.

**2 players.** Each player on their own pad uses the pad column above. On the join screen P1 is
the device that opened it and P2 is whoever presses A or Start on another pad, so a Steam Deck
plus one external pad works. If P1 is on a pad and P2 presses a key, P2 gets the whole keyboard.
With one keyboard and no pads, the keyboard splits in half (`KeyboardEvent.code` tells the two
Shift keys apart):

| action | P1: left side | P2: right side |
|---|---|---|
| steer | A D | ← → |
| go / brake | W / S | ↑ / ↓ |
| hop + power slide | Space | Right Shift or / |
| turbo | Left Shift | . |
| use item | E | Enter |
| pause (both) | Esc or P | Esc or P |

Start on either pad pauses. The join screen shows which device each player has.

## Modes

- **Quick Race**: pick a racer and a track, 8 karts, 3 laps. Easy, Medium or Hard is picked on
  the main menu. Easy is the default.
- **Orion Cup**: Bubbly Beach, Ice Cream Peaks, Taco Volcano, then King Dad's Castle. Points go
  10/8/6/5/4/3/2/1 and the cup ends on a 3D podium. Winning it unlocks **Star Road**.
- **Time Trial**: you race alone with no items. Your best race is saved as a ghost.
- **2 Players**: split screen, P1 on top and P2 below, plus 6 AI karts. On the join screen P2
  presses A or Start on another pad, or Enter on the keyboard. Each player gets their own
  **AUTO-GO** and **KID HELPER**, so Orion can have both while Dad has neither. Then pick Quick
  Race or Orion Cup. P1 picks a racer, then P2 (one of each racer). Results, cup standings and the
  podium mark both players with P1 (gold) and P2 (cyan) badges. On Easy the AI goes easy on both
  players. The race waits for the second player, for up to 90 s after the first one finishes.
  Time Trial is 1-player only.
- **Online**: three public lobbies (EASY / MEDIUM / HARD), up to 4 players each on an 8-kart grid with
  bots in the other slots. Pick a lobby, then a racer (racers another player has are greyed with a
  **P**). The race starts about 12 s after the first player is ready, and after the results the next
  track starts by itself. Join mid-race and you watch until the next one (◀ ▶ to watch someone
  else). No names, no chat: other players show as their racer with a cyan **P**, and you are **YOU**.
  The race can't pause (Esc / Start / ❚❚ = keep racing or LEAVE). A lobby goes back to sleep when the
  last player leaves. The game server is `server/` (see `server/README.md`). Until it's deployed,
  ONLINE says the online track is closed.
- **Settings**:
  - volumes
  - AUTO-GO (drive forward by itself: on in Easy by default)
  - KID HELPER (easy turbos, no overheating)
  - GRAPHICS (AUTO / FANCY / FAST, see Performance below)

## Tracks

| track | theme | notes |
|---|---|---|
| Bubbly Beach | palms, lagoon jump | easy, wide sweepers |
| Ice Cream Peaks | strawberry snow, candy canes | hairpins that teach sliding, the Cherry Scoop jump |
| Taco Volcano | lava, cacti, papel picado | two lava leaps, the Taco Tunnel, the Rock Bridge (you can fall in) |
| King Dad's Castle | twilight, bunting | Great Hall, spiral ramp round the Remote Tower, battlements, moat jump, hedge maze |
| Jungle Jumble | waterfall, hippos, parrots | the Sootie Temple tunnel, the rope bridge, the Hippo Hop over the river, a cave behind the waterfall |
| Toy Box Turbo | a giant bedroom at night, glow stars | the book ramp, the desk jump onto the bed, Sootie asleep on the pillow, the slide, a secret run under the bed past the lost socks |
| Star Road *(secret)* | rainbow road in space | the helix, the Moon Loop, open edges |

## Racers

| racer | speed / zoom / turn | |
|---|---|---|
| Orion | 3/3/3 | the hero, a rocket-powered kid |
| Sootie | 2/3/4 | the family cat |
| King Dad | 5/2/2 | big, fast, has the TV remote |
| Mum | 2/4/3 | smooth and speedy off the line |
| Grumbles | 4/2/3 | grumpy green gremlin |
| Wibble | 2/2/5 | wobbly jellyfish |
| Zappy | 2/5/2 | buzzy robot |
| Prickles | 4/3/2 | spiky burr-hog |

**Items** come out of ? boxes: Taco Bomb, Cosmic Rocket, TNT (hop 5 times to shake it off) and
Nitro, Ice Cream Splat, Bubble Shield, Turbo Rocket, Super Star, King Dad's TV Remote (pauses
everyone) and Warp Star. **Stars** work like Wumpa fruit: 10 of them make you Super.

## The gates

```sh
node src/physics.js      # physics self-test: slide/turbo timing, top speeds, hang time → PASS
node tools/check.js      # THE GATE: every track's geometry + 8-AI races on every difficulty + item checks → PASS
```

Both run in plain node, with no browser. Browser checks run through the GPU headless Chrome on
Unraid (CDP `http://192.168.15.100:9333`; the dev server must be reachable from it):

```sh
node tools/realflow.mjs          # the whole game in ONE page session, driven by real keys
                                 # (title → race → results → next → Orion Cup ×4 → podium → unlock → Star Road);
                                 # checks memory, engines, pause, compile hitches
node tools/input-test.mjs        # fake Xbox pad + keyboard in a race: steer/slide/turbo/item/pause, no scroll, no Ctrl
node tools/twoplayer-test.mjs    # 2P: two fake pads through the menus (join, P1/P2 select) into a split-screen race,
                                 # each pad drives only its own kart, per-player HUD, results; one keyboard split in
                                 # half; Enter-to-join; a whole 2P Orion Cup; 2P → 1P cleanup → TWO PLAYER TEST: PASS
node tools/shot-2p.mjs [tracks]  # 2P screenshots per track: start grid, mid-race with items, results → shots/mp/
node server/selftest.js          # ONLINE gate, in-process: lobby lifecycle, codecs, hits on reported humans, real NetRace clients → SELFTEST: PASS
node tools/online-test.mjs [--lag 100 --jitter 30 --loss 0.05]
                                 # ONLINE end to end: own server (:8975/udp 8976) + 3 netbots + the GPU browser: lobbies, taken
                                 # racers, lobby full, race, smoothness, results, rotation, pause, spectate, reconnect, idle reset,
                                 # CPU → shots/online/ → ONLINE TEST: PASS
node tools/netbot.mjs --server http://127.0.0.1:8955 [--lobby medium] [--net rtc|ws] [--races N]   # one headless online player
node tools/leakcheck.mjs 2       # switch through all 7 tracks twice: geometries/textures must stay flat (--query players=2)
node tools/playtest.mjs [tracks] [--perf] [--throttle 4] [--query q=low]
                                 # AI-driven live race per track: chase shots every 4 s + contact sheet,
                                 # --perf = draw calls / tris / CPU ms in render() / GPU ms (timer query)
node tools/ui-test.mjs screens|flow|cup|hud|tt|pad|tap [--size 844x390 --touch]   # menus/HUD
node tools/shot.mjs '<query>' out.png [--eval js] [--info]                          # one screenshot
```

## Performance (Steam Deck, 1280×800)

Measured on the GPU headless Chrome on an Arc B60. The box is vsync-locked, so the numbers are
GPU timer queries and CPU time inside `renderer.render()`, not frame rate
(`tools/playtest.mjs --perf`).

| track | draw calls (start grid) | draw calls mid-race p50/max | ktris mid | render() CPU ms p50 | GPU ms p50 |
|---|---|---|---|---|---|
| Bubbly Beach | 158 | 60 / 74 | 184 | 2.2 | 0.68 |
| Ice Cream Peaks | 151 | 58 / 68 | 307 | 1.8 | 0.71 |
| Taco Volcano | 151 | 68 / 104 | 269 | 1.9 | 0.72 |
| King Dad's Castle | 167 | 71 / 97 | 303 | 2.4 | 0.80 |
| Star Road | 149 | 62 / 73 | 130 | 1.8 | 0.62 |
| Jungle Jumble *(2026-10-29)* | 155 | 67 / 123 | 429 | 2.0 | 0.90 |
| Toy Box Turbo *(2026-10-29)* | 154 | 61 / 113 | 153 | 1.7 | 0.70 |

The whole game frame (input, sim, particles, HUD and render) takes 2–2.5 ms of CPU at p50.

**GRAPHICS** setting (`src/main.js` `QUAL`):
- **FAST** renders at 0.85 scale with no real-time shadow (the player gets a blob shadow like
  everyone else), half the particles, and draws AI karts out to 150 m instead of 230 m. On the
  castle that is 141 draw calls at the grid (down from 167), 48 mid-race (down from 71), and GPU
  0.68 ms (down from 0.86).
- **FANCY** is the picture the game had before ULTRA existed, at the cost in the table above.
- **ULTRA** *(2026-11-20)* adds post-processing (bloom on flames, sparks, boost pads and item glows;
  the picture's edges streak during a boost; a vignette and a light grade — `src/postfx.js`),
  relief-mapped road, shoulders and terrain with a sun sheen (`src/trackmesh.js` `SURF`, normal maps
  from `tools/normalgen.py`), and a wider sun shadow (±60 m at 3072² instead of ±42 m at 2048²).
  1 player only: split screen keeps its own lean settings.
- **AUTO** starts at ULTRA and steps down one level for the rest of the session (ULTRA → FANCY →
  FAST) if the median frame time stays above ~20 ms for 4 s of racing; at ULTRA also if more than
  1 frame in 8 is late, so a machine that can't hold it lands on FANCY, exactly as before. Phones and
  tablets start at FANCY.

ULTRA against FANCY, same session (2026-11-20, `tools/playtest.mjs --perf --max 60 --query q=ultra|high`).
The card is shared, so read the GPU column as a delta (about +0.3 to +0.4 ms on the B60):

| track | draw calls grid FANCY → ULTRA | draw calls mid-race p50 FANCY → ULTRA | GPU ms p50 FANCY → ULTRA |
|---|---|---|---|
| Bubbly Beach | 152 → 160 | 63 → 74 | 0.76 → 1.10 |
| Ice Cream Peaks | 143 → 151 | 62 → 70 | 0.78 → 1.12 |
| Taco Volcano | 142 → 150 | 65 → 75 | 0.98 → 1.17 |
| King Dad's Castle | 158 → 166 | 72 → 80 | 0.97 → 1.33 |
| Star Road | 142 → 150 | 59 → 70 | 0.74 → 1.03 |
| Jungle Jumble | 145 → 153 | 69 → 78 | 0.95 → 1.35 |
| Toy Box Turbo | 144 → 152 | 63 → 72 | 1.18 → 1.14 (noise) |

Where ULTRA's cost goes (castle, GPU ms p50): post +0.31, the bigger shadow map +0.1 to +0.17, relief
surfaces +0.07. The 8 extra draw calls are the post passes. Not yet measured on the Steam Deck itself.

**2 players** (`tools/playtest.mjs --perf --query players=2`, AI driving both players; same session
as the 1P numbers above). Two views mean about twice the draw calls, so 2P always runs without
the real-time shadow, with half the particles, and culls AI karts at 120 m. The GPU number is ONE
timer query around both views. A query per view read the second view about 3× too high, because
ANGLE's deferred submission lands in whichever query is open.

| track | draw calls (start grid) | draw calls mid-race p50/max | ktris mid | render() CPU ms p50 (both views) | GPU ms p50 (frame) | whole frame CPU p50 |
|---|---|---|---|---|---|---|
| Bubbly Beach | 276 | 103 / 180 | 284 | 2.9 | 1.06 | 2.9 |
| Ice Cream Peaks | 266 | 106 / 169 | 526 | 2.6 | 1.22 | 2.6 |
| Taco Volcano | 272 | 113 / 196 | 374 | 2.9 | 1.19 | 2.9 |
| King Dad's Castle | 291 | 119 / 214 | 411 | 3.3–4.0 | 1.23 | 3.3–3.8 |
| Star Road | 268 | 113 / 237 | 255 | 3.8 | 1.01 | 3.4 |
| Jungle Jumble *(2026-10-29)* | 277 | 115 / 167 | 646 | 2.7 | 1.38 | 2.5 |
| Toy Box Turbo *(2026-10-29)* | 281 | 105 / 156 | 285 | 2.4 | 1.07 | 2.3 |

So 2P costs about 1.6× 1P's CPU and 1.5× its GPU mid-race. The start grid breaks the ~200-call
guideline: every racer is in both views, and racers are 12–16 calls each. That only lasts for
the 3.6 s countdown. With `--throttle 4` (a pessimistic stand-in for the Steam Deck) on the
castle, 2P's whole frame is 12.9 / 34.7 ms (p50/p95), against 1P's 5.6 / 19.6. It hasn't been
tried on a real Deck yet.

A cold start downloads about 5 MB to reach the title screen and about 9 MB to reach the first
race. Music is fetched per track, when it's needed.

## Files

```
index.html            import map, canvas, HUD/menu roots, touch buttons
ui.css                HUD + menu styles
src/main.js           boot, renderer, loop, state machine, quality, race start/teardown
src/physics.js        PURE kart physics (+ self-test)       src/track.js     PURE track model
src/race.js           PURE race manager                      src/ai.js        PURE AI driver
src/items.js          PURE item sim + AI item brain          src/itemviews.js item meshes/fx/sounds
src/input.js          keyboard + Gamepad API + touch, 2P per-player controllers   src/camera.js    chase camera (wall/tunnel clamp)
src/fx.js             particles + skid marks (2+1 draw calls)
src/trackmesh.js      track → road/walls/terrain/sky meshes, texture loader
src/scenery/*.js      per-theme props (beach, ice, volcano, castle, star, jungle, bedroom; kit.js/propkit.js helpers)
src/tracks/*.js       track data (one file each) + index.js registry
src/racers.js         8 procedural racers + animation         src/hdracers.js  the HD driver models
src/hud.js src/itemhud.js src/menu.js src/save.js    HUD, menus, save (localStorage)
src/audio.js          SFX, VO, music, synthesised engines
src/protocol.js       online wire contract (PURE)            src/netgame.js   online race, client half (PURE)
src/net.js            geckos.io WebRTC + WebSocket fallback  src/online.js    ONLINE screens + main.js hooks
server/               the online game server (node, imports the pure src/ modules; own package.json, Dockerfile, README)
vendor/               three.js r185 (+ GLTFLoader, meshopt), geckos.io client bundle (tools/build-geckos.mjs)
assets/               tex/ sfx/ audio/ ui/ models/ (generated art, sound, music, HD models)
tools/                gates, browser drivers, asset generators (not shipped)
DESIGN.md             the contract between modules: read it before changing an interface
AGENTS.md             the short version for whoever works on this next
```

## Deploying

The Cloudflare Worker static-assets setup is ready (`wrangler.jsonc`, worker
`orion-team-racing`), the same as Super Orion 2. `.assetsignore` ships only `index.html`,
`ui.css`, `src/`, `vendor/` and `assets/`, which comes to about 40.7 MB in 234 files. It
hasn't been deployed. Run `npx wrangler deploy` when it should be, and add a custom domain in
`wrangler.jsonc`.

About 20 MB of that is audio duplicates that most players never download:
- **MP3 copies** (13 MB) of every Opus track, for browsers without Opus.
- **Super Orion 2 fallback tracks** (`*.so2.*`, 7.5 MB), used if a track fails to load.

`audio.js` lists all of them as fallbacks, so they stay. Dropping them would shrink the deploy
but not what a player downloads.
