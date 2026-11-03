# Scout Swing on main: port notes

Branch `swing-on-main` = `main` (722795c, the polish batch) plus Scout Swing, playable at `/swing/` on https://mmstudios.games, on main's core and API.
Written 2026-10-29 and 2026-10-30 by the port session for the Swing session to review.

## Source

- Synced to `origin/swing` at **e804a7c** (Scout Swing v5d2). No newer commit was on `swing` at the 2026-10-30 fetch. The first port commit (cf24218) took 9121397 (v5b); 4f82a55 carries every `golf-v3/` change from 9121397 to e804a7c (v5c, v5d, v5d2). No `golf/` file changed on `swing` in that range.
- `main` 722795c is merged in (4bccb89). It brings `core/mm-studios-infra.js` (Swing's infra, now in the core), the core meshopt decoder 1.3, the deploy gate and the nightly run.
- The `swing` branch has no history in common with `main`. The port copies files; it does not merge the branch.
- `swing` added its own `golf-v3/PORT-NOTES.md` in v5c. This file replaces it: its requests and notes are in "Requests from the swing branch" below, with what the port did about each.

## See every change to your files

```
git fetch origin
git diff origin/swing origin/swing-on-main -- golf-v3
```

The same for the `golf/` files Swing still loads: `git diff origin/swing origin/swing-on-main -- golf`.

## Decisions from the coordinating session (2026-10-30)

- **The game id is `swing`, not `golf3`.** The live server has no `golf3` records, and the id can never change after the first live round. It is the id in the registry, the API replay check (`api/_lib/replay/swing.js`), the server boards, the hub, `data-game`, the core's device keys (`mms.daily.swing` and the like) and `CLIENT` in `game.js` (`swing-v3o`). Not renamed: the seed salts in `rules.js` (`'golf3-pin:'`, `'golf3-weekend:'`, `'golf3-holes:'`), because they pick the holes and pins of every day; and Swing's own device settings (`ss.*`, `g3.*`), so testers keep their settings and personal bests.
- **Daily #1 is the go-live day.** The launch date is the one constant `SWING_LAUNCH` at the top of `core/games.js` (now `'2026-10-30'`). The coordinating session sets it to the deploy day. A day before it shows a number below 1; nothing rejects it.

## Files changed inside golf-v3/

| File | Change | Why |
|---|---|---|
| `index.html` | The head loads `ui/boot.js`, then `window.MMS_INFRA` (game `swing`, the loader title "Scout Swing", the tip, the asset weights and the ready test from the old `infra.js`), then `../core/mm-studios-infra.js`. `ui/boot.js` moved up from the end of the head | The core infra replaces `infra.js`. It reads `?lowfx` once, when it loads, so `boot.js` (which turns the saved Low FX setting into `?lowfx=1`) must run first |
| `index.html` | One `<script>` block before `</body>`: registers `sw.js` (https only, or `?sw`; never with `?nosw`) | The site gives every game a service worker stamped with the commit, like Smash and Sixes |
| `index.html`, `ui/ui.js` | `data-game="golf3"` and `[data-game='golf3']` are now `swing` | The id rename |
| `infra.js` | Deleted | Now `core/mm-studios-infra.js` (global `MMStudiosInfra`) |
| `game.js:289`, `world.js:36`, `:92`, `:228`, `:434`, `:685` | The low-effects tests read `MMStudiosInfra.lite` | The core decides lite graphics: `?lowfx=1`, a weak device (memory, cores, Save-Data, no WebGL, an old or software GPU) or slow frames on an earlier visit. `?lowfx=0` forces full graphics |
| `game.js:17`, `ui/ui.js:23` | `MM.connect({ base: '/api/v1' })` (no `noapi` switch) | The core `connect()` reads `MMStudiosInfra.noApi` itself. When the API is down it sends no requests, and a ranked result waits in the outbox (the old `base: false` was local-only mode, which kept the result on the device only). `?noapi` still forces it |
| `game.js`, `ui/ui.js` | `serverStore({ game: 'swing' })`, `MMG.today('swing')`, `MMG.get('swing')`, `CLIENT = 'swing-v3o'` | The id rename |
| `scout.js:6` | `MeshoptDecoder` from `'../core/vendor/meshopt_decoder.module.js'` (meshoptimizer 1.3) | One decoder for every game. It reads the current `scout_clips.mo.glb` (checked: only the packed file loads, no fallback to the raw file) |
| `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs`, `qa-v5c.mjs` | The loader waits look for `mms-load` (was `ss-load`); `qa-live.mjs` reads `MMStudiosInfra.loadMs` (was `__ssLoadMs`) | The core loader |
| `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs`, `qa-v5c.mjs` | `serve(decodeURIComponent(new URL('..', import.meta.url).pathname))` | The repo here is under `~/MM Studios/`. The URL path keeps the space as `%20`, so the file server found no files |
| `qa-smoke.mjs` | Screenshots go to `/workspace/mm-studios-shots` where `/workspace` exists, else the temp folder (`OUT` overrides). `SWING_URL` plays another build of the game (the gate's site step uses it for the built site's `/swing/`) | `/workspace` exists only on the Swing session's machine. Your default is unchanged |
| `test.js`, `rules.js`, `game.js`, `CLUBS.md`, `BRAND-NOTES.md` | Comments and notes name `api/_lib/replay/swing.js` and the id `swing` | The id rename |
| `sw.js` | New file. The Smash service worker: code and pages network first, art (`/assets/`, glb, jpg, png, m4a) cache first. `VERSION = 'swing-dev'` is stamped `swing-<commit>` by `tools/build_site.sh`. It deletes only old `swing-*` caches | The three games share one origin. `tools/sw.test.js` now checks Swing with Smash and Sixes |
| `PORT-NOTES.md` | This file | Review notes |
| `bundle.js` | Left out | A stale concatenation of sim.js, holes.js, swing.js and rules.js. Nothing loads it |
| `shots*.mjs` (24), `green-v4.mjs`, `splash-v4.mjs`, `survey-v4art.mjs`, `verify-art4.mjs`, `plays-check.mjs` | Moved to `tools/swing/` | One-off screenshot and verify scripts, not deployed. Path edits only: `'../mechanics/cdp.mjs'` and `decodeURIComponent(new URL('../..', import.meta.url).pathname)`. They still write to `/workspace/mm-studios-shots/` |

Not changed: the sim, the holes, the rules logic, `swing.js`, `decor.js`, `solver.js` and the round play in `game.js` are the e804a7c (v5d2) files. The menus and the end of a round in `ui/ui.js` changed for the board and social system (below).

Kept in `golf-v3/`: the game, `test.js`, `solver.js` (the API replay test uses it), `touch-sim.js`, `editor.html` (not deployed), `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs`, `qa-v5c.mjs` and the notes (`*.md`).

## golf/: what came in and what was left out

Swing still loads these from `../golf/`, unchanged:

- `golf/input.js`, `golf/audio.js`, `golf/presets.js`
- `golf/assets/scout/scout_lod1.glb`, `scout_clips.mo.glb`, `scout_clips.glb` (the fallback when the packed file fails)
- `golf/assets/vendor/three-0.170.0/`: `build/three.module.min.js`, `examples/jsm/loaders/GLTFLoader.js`, `examples/jsm/utils/BufferGeometryUtils.js` (GLTFLoader imports it), `LICENSE`

Left out:

- The old Scout Golf game: `golf/index.html`, `game.js`, `flight.js`, `holes.js`, `rules.js`, `render3d.js`, `config.js`, `editor.html`, `playtest.mjs`, `solver.js`, `solutions.json`, `sw.js`, `manifest.webmanifest`, `test.js` and its notes
- `golf/assets/audio/`: a copy of `golf-v3/assets/audio/`. `golf/audio.js` loads `assets/audio/` from the page, so Swing uses the `golf-v3` copy
- The vendored meshopt decoder 0.22 and its licence (now the core decoder), `Sky.js` and `SkeletonUtils.js` (nothing imports them)

## Shared files: main's versions, plus only what Swing needs

- `core/games.js`: the `swing` entry after `smash`, and the constant `SWING_LAUNCH`. The scorecard functions (rank, summary with "1 stroke" and "1 putt", strip, share, check) are written out, because main has no old `golf` entry to inherit from. `path` is `/swing/`, `liveUrl` is `https://mmstudios.games/swing/`. Swing has no daily rules or weekly events (main's `ruleOf` and `event` skip a game without them).
- `core/brand/mm-studios.css`: `[data-game='swing'] { --mms-game: #5A9B44; }`.
- `core/brand/favicon-32.png`: new, the MM Studios favicon (the orange Scout silhouette on Easter Brown). `vercel.json` and `dev.js` serve it at `/favicon.ico`, which was a 404.
- `api/_lib/app.js`: one line registers `replay/swing.js`. The routes stay main's `[a-z]+` (the old id `golf3` needed digits).
- `api/_lib/replay/swing.js`: Swing's `golf3.js`, renamed, with `game: 'swing'` in its output.
- `api/test.js`, `api/replay-test.js`: Swing's test additions, with the id `swing`.
- `tools/build_site.sh`: builds `/swing/` in both `--ci` and local modes, and checks the Swing files, the favicon and the Swing replay check.
- `tools/sw.test.js`: Swing's service worker beside Smash and Sixes on one origin.
- `tools/regress/gate.mjs`, `tools/regress/nightly.mjs`, `REGRESSION.md`, `package.json`: see "Gate and nightly".
- `vercel.json`: the `/swing` redirect, the `/favicon.ico` rewrite, and three cache rules (`/golf/assets/vendor/` one year immutable; `/golf/assets/scout/` and `/swing/(audio|hdri|icons|assets)/` seven days).
- `dev.js`: `/swing/...` serves `golf-v3/...`, `/swing` redirects, `/favicon.ico` serves the MM Studios icon.
- Hub (`index.html`, `hub/swing-icon.svg`): a Swing tile from the registry, a Swing streak (the stats are 2x2 on phones), a Swing tab on the boards.

## How the site serves Swing

`tools/build_site.sh` copies:

- `golf-v3/` to `/swing/`: `index.html`, `manifest.webmanifest`, `sw.js` (stamped), every `*.js` except `test.js`, `solver.js`, `touch-sim.js`, and the folders `ui/`, `icons/`, `hdri/`, `audio/`, `assets/`
- the `golf/` files above to `/golf/`, so `../golf/` from `/swing/` resolves
- `golf-v3/rules.js`, `sim.js`, `holes.js`, `swing.js` to `/golf-v3/` for the API replay (the same pattern as Sixes)

It changes three things in the built copy only: the sample folder in `golf/audio.js` (`../swing/audio/`), `og:url` and `og:image` in `swing/index.html` (`https://mmstudios.games/swing/`), and the manifest `"id"` (`/swing/`).

## Gate and nightly

- `npm run gate` has a `swing` step: `node golf-v3/test.js --quick`, `golf-v3/playtest.mjs` and `golf-v3/qa-smoke.mjs`. Its `site` step also plays `qa-smoke.mjs` on the built site's `/swing/`. The `unit` step (`npm test`) runs the Swing replay checks and the Swing ranked round through the API.
- `npm run nightly` has a `swing` step: the full `golf-v3/test.js` with the solver par and birdie checks (12-15 minutes).
- `npm run test:swing` (quick tests and playtest) and `npm run test:swing:nightly` (the full run) run them alone.

## Requests from the swing branch (its PORT-NOTES.md, v5c to v5d2)

| Request or note | What the port did |
|---|---|
| 1. `core/games.js`: "1 stroke" and "1 putt" in the round text | On main from the first port commit (the entry was written from the 9121397 copy) |
| v5d named pins (`sm1@B`): core and API must split hole ids on `@` before a name lookup | Checked: the registry calls only `HO.hole(id).par`, which takes pinned ids, and the API stores the hole list as the record sends it. The replay and API tests pass with pinned ids |
| v5c, v5d, v5d2 game changes | Carried as they are |
| Deploy check: quick tests, playtest, replay, conformance | In the gate (above) |
| Use core's infra, input, touch-sim and personal bests modules | Infra: done (below). Main now has a core input module (`core/mm-studios-input.js`) and a bests module (`core/mm-studios-bests.js`). The port did not move Swing to them: that changes how Swing reads gestures and stores bests, which is the Swing session's work. If bests move to the core key, migrate `ss.pb.v1` so testers keep their bests |

## The perf checklist (core infra), as applied

1. Load the core infra; `infra.js` deleted: **done** (see the table above).
2. `MMStudiosInfra.lite`: **done**. `ui/boot.js:5` (the Low FX setting) still adds `?lowfx=1`, which the core reads; that is why `boot.js` now runs first. `ui/ui.js:71` still compares the setting with the URL.
3. No `noapi` switch: **done**.
4. `MMStudiosInfra.loaded()`: **done** through the `ready` test in `MMS_INFRA` (the stage canvas, `window.__scoutClips`, the page loaded). The old names: `__ssLoadMs`, `__ssLowfxAuto`, `__ssApiDown` are now `MMStudiosInfra.loadMs`, `.liteReason`, `.apiDown`; `ss.autolowfx` is now `mms.slowframes.swing`; `ss.apiDown` is now `mms.apiDown`.
5. `MMStudiosInfra.warm`: **done** (branch `swing-perf`, 2026-11-03). `game.js` `warmShaders` and `world.js` (the load overlay, `warmHole`) use it; `world.js` `safeCompile` is gone. The old "stops at Tee off" did not happen again on `main` 7570f32 (the playtest passed with it, and the failing edit was never committed). The real gap was different: the tracer and puffs (`flightFx`) and the impact spray's material are made at the first shot, so no warm-up saw them, and two programs linked in the first shot. `warmShaders` now makes `flightFx` first and shows the compile one mesh with the spray's material: 0 links in the first shot (2 with `?nowarm`), on a phone profile at CPU 4x.
6. Core meshopt decoder: **done**. Clips: **done** (branch `swing-perf`): the golf pack `golf-v3/assets/scout/scout_clips_golf.mo.glb`, the 8 clips Swing plays, cut from `art/scout/scout_clips.glb` by `tools/clips_pack.mjs --pack` (198 KB, 34 KB gzip; was 2.1 MB, about 333 KB gzip). The raw cut is the fallback.
7. One-colour loader title: **done** (the core loader draws the title in cream).
8. MM Studios favicon: **done** for the site's `/favicon.ico`. Swing's page keeps its own `icons/favicon-32.png`, as Smash and Sixes keep theirs.

## The board and social system (core/GAME-CONTRACT.md, 2026-10-30)

The coordinating session asked Swing to use the same board and social system as Smash and Sixes. Changes:

| File | Change |
|---|---|
| `ui/ui.js` | The tab bar is Today, Practice, Boards, You. Boards is `MMStudiosUI.board` (Today, Friends, Clubs, Week with the league chips). The bag is a row: "Your bag" at the top of Practice, and "Bag" in You (not during a round, so a set changes only between rounds); its screen has Back |
| `ui/ui.js` | You is `MMStudiosUI.settings`: Play (Bag, Units, Left-handed, Low FX, Tutorial), Sound, Access, More (How to play, Your player, Clubs, Leagues, Send feedback, Privacy), the build. The personal bests stay above it |
| `ui/ui.js` | The end of a Daily Round is `MMStudiosUI.result`: the verdict, the golf scorecard as its panel, the percentile line, the streaks, one orange Share (the core challenge link and card), Boards (opens today's board) and Play again, and the head-to-head of a challenge. Any other round is `MMStudiosUI.resultCard`: Play again in orange, then Share (Swing's score image) and Menu |
| `ui/ui.js` | Challenges are the core links (`/c/<code>`, `UI.acceptLinks`, the challenge sheet, the target on the daily card). Swing's part: the challenge view now carries the sender's stroke log, and the round that answers it draws the sender's real ball flights as the ghost (`daily()` in `ui/ui.js`, `ghostFrom` in `game.js`). A challenge from an earlier day is a practice round of that day |
| `ui/ui.js` | Personal bests are `core/mm-studios-bests.js` (`game: 'swing'`). The key is the hole id and pin plus a hash of the hole's spec without the name and note, plus `GolfHoles.GREENS`: the same rule as `pb.js`. At the first load the old bests in `ss.pb.v1` move to the core store once (`mms.bests.swing.moved`), so testers keep them. `ui/pb.js` is deleted |
| `ui/ui.js` | Telemetry (`core/mm-studios-telemetry.js`): init with the store (daily start and finish events), play start, end and quit, the result link, the Send feedback sheet, error reports |
| `game.js` | One connection and store for the page (`V3.conn`, `V3.mstore`; `ui/ui.js` uses them). The `?c=` ghost links are gone: no link in the share text, no reader. A challenge for today is answered by the ranked go (the ghost plays along); a practice round of a daily goes to `mstore.reply` (the challenge reply). `RU.pack` and `RU.unpack` stay in `rules.js` for `test.js` |
| `index.html` | The Boards screen (`#s-board`), `core/mm-studios-bests.js` and `core/mm-studios-telemetry.js` loaded, `ui/pb.js` not loaded |
| `playtest.mjs` | The share-text check no longer looks for `?c=`; a new check: the Daily Round ends on the core result card. The challenge check now sets a core challenge on the device and the challenge view the API gives, and checks that the ghost draws |

Shared files: `api/_lib/social.js` (the challenge view has `target.ghost`, the target's input log, for a game with `ghost: true`), `core/games.js` (`swing.ghost`, `swing.same: 'holes and wind'`), `core/mm-studios-core.js` (the Swing key moments and margins), `core/mm-studios-ui.js` (the challenge sheet and the share image say "holes and wind" for Swing; leagues are "in every game"), `core/mm-studios-telemetry.js` (the Swing daily fields, `/swing/` in the game guess). Tests: `core/conformance.js`, `core/consistency-test.js`, `api/social-test.js`, `tools/social_ui.test.mjs`, `tools/clubs_ui.test.mjs`.

## Open questions for the Swing session

1. The `/golf/` folder on the site holds the files Swing still loads from `../golf/`. Move them into `golf-v3/` (and change the paths in `index.html`, `scout.js`, `world.js`, `golf/audio.js`) when convenient, so the site has one Swing folder.
2. The service worker is new to Swing. Check that it suits your asset loading (the raw clip fallback, the hdri sky).
3. Pause and How to play are still Swing's own (its pause has Restart and Re-tee, which the core pause has no place for). Touch input is still Swing's own (`golf/input.js` and the gesture code in `game.js`), not `core/mm-studios-input.js`: a move changes how a swing reads, so it is yours to make.
4. The open-club list has no golf communities. Swing results show on every club board a player is in (the test uses r/WebGames). Adding r/golf or similar is a decision for Nelson.
5. Copy rules: the shipped Swing files have no em dash, en dash or emoji. `golf-v3/TESTING.md` and `golf-v3/CHANGELOG-feel.md` (not shipped) still have dashes.
