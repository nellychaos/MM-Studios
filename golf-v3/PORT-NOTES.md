# Scout Swing on main: port notes

Branch `swing-on-main` = `main` (9990b96) plus Scout Swing, playable at `/swing/` on https://mmstudios.games, on main's core and API.
Written 2026-10-29 by the port session for the Swing session to review.

## Source

- Now synced to `origin/swing` at **e804a7c** (Scout Swing v5d2). The first port commit (cf24218) took 9121397 (v5b); the second commit carries every `golf-v3/` change from 9121397 to e804a7c (v5c, v5d, v5d2). No `golf/` file changed on `swing` in that range.
- The `swing` branch has no history in common with `main`. The port copies files; it does not merge the branch.
- `swing` added its own `golf-v3/PORT-NOTES.md` in v5c. This file replaces it: its requests and notes are in "Requests from the swing branch" below, with what the port did about each.

## See every change to your files

```
git fetch origin
git diff origin/swing origin/swing-on-main -- golf-v3
```

The same for the `golf/` files Swing still loads: `git diff origin/swing origin/swing-on-main -- golf`.
Every `golf/` file that is on both branches is unchanged; the diff shows only the files left out.

## Files changed inside golf-v3/

| File | Change | Why |
|---|---|---|
| `index.html` | One `<script>` block before `</body>`: registers `sw.js` (https only, or `?sw`; never with `?nosw`) | The site gives every game a service worker stamped with the commit, like Smash and Sixes |
| `sw.js` | New file. The Smash service worker: code and pages network first, art (`/assets/`, glb, jpg, png, m4a) cache first. `VERSION = 'swing-dev'` is stamped `swing-<commit>` by `tools/build_site.sh` | As above. It deletes only old `swing-*` caches, because the three games share one origin |
| `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs`, `qa-v5c.mjs` | `serve(new URL('..', import.meta.url).pathname)` is now `serve(decodeURIComponent(new URL('..', import.meta.url).pathname))` | The repo on this Mac is under `~/MM Studios/`. The URL path keeps the space as `%20`, so the file server found no files and every page was a 404 (the playtest failed with a localStorage SecurityError on Chrome's error page) |
| `qa-smoke.mjs` | Screenshots go to `/workspace/mm-studios-shots` when `/workspace` exists, else the temp folder; `OUT` overrides | `/workspace` exists only on the Swing session's machine; the script stopped at `mkdir` here. Your default is unchanged |
| `PORT-NOTES.md` | New file (this one) | Review notes |
| `bundle.js` | Left out | A stale concatenation of sim.js, holes.js, swing.js and rules.js from the initial commit. Nothing loads it |
| `shots*.mjs` (24, with `shots-v5d2.mjs` from v5d2), `green-v4.mjs`, `splash-v4.mjs`, `survey-v4art.mjs`, `verify-art4.mjs`, `plays-check.mjs` | Moved to `tools/swing/` | One-off screenshot and verify scripts, not deployed. Path edits in each: `'../tools/mechanics/cdp.mjs'` is now `'../mechanics/cdp.mjs'`, and the served root `new URL('..', import.meta.url).pathname` is now `decodeURIComponent(new URL('../..', import.meta.url).pathname)` (the space fix below). They still write to `/workspace/mm-studios-shots/` |

No other file in `golf-v3/` changed. The game code, the sim, the holes, the rules, the UI, `test.js` and `solver.js` are byte for byte the e804a7c (v5d2) files. `shots-slope.mjs` carries its v5d2 change in `tools/swing/`.

Kept in `golf-v3/`: the game, `test.js`, `solver.js` (the API replay test uses it), `touch-sim.js`, `editor.html` (not deployed), `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs`, `qa-v5c.mjs` and the notes (`*.md`).

`infra.js` stays as Swing's own copy. The `perf` branch moves it into the core; see "After perf merges" for the steps.

## golf/: what came in and what was left out

Swing still loads these from `../golf/`, so they came in unchanged:

- `golf/input.js`, `golf/audio.js`, `golf/presets.js`
- `golf/assets/scout/scout_lod1.glb`, `scout_clips.mo.glb`, `scout_clips.glb` (the fallback when the meshopt decoder fails)
- `golf/assets/vendor/three-0.170.0/`: `build/three.module.min.js`, `examples/jsm/loaders/GLTFLoader.js`, `examples/jsm/libs/meshopt_decoder.module.js`, `examples/jsm/utils/BufferGeometryUtils.js` (GLTFLoader imports it), `LICENSE`, `meshopt-LICENSE.md`

Left out:

- The old Scout Golf game: `golf/index.html`, `game.js`, `flight.js`, `holes.js`, `rules.js`, `render3d.js`, `config.js`, `editor.html`, `playtest.mjs`, `solver.js`, `solutions.json`, `sw.js`, `manifest.webmanifest`, `test.js` and its notes (`README.md`, `V3-DESIGN.md`, `HANDBACK.md`, `CORE-CHANGES.md`, `CLIPS-NEEDED.md`, `SIXES-NOTES.md`)
- `golf/assets/audio/`: a copy of `golf-v3/assets/audio/`. `golf/audio.js` loads `assets/audio/` from the page, so Swing uses the `golf-v3` copy
- `golf/assets/vendor/three-0.170.0/examples/jsm/objects/Sky.js` and `utils/SkeletonUtils.js`: nothing imports them
- The engine `line/` was not on the branch

## Shared files: main's versions, plus only what Swing needs

Swing's copies of `core/`, `api/`, `vercel.json`, `tools/build_site.sh`, `package.json` and `dev.js` were not taken. Swing's `core/` differed from main only in `games.js`. The additions on main:

- `core/games.js`: a `golf3` entry (Scout Swing). Swing's entry inherited from the old Scout Golf `golf` entry with `Object.assign`; main has no `golf` entry, so the scorecard functions (rank, summary, strip, share, check) are now written out in `golf3`, with the same code. Changed values: `path` is `/swing/` (was `/golf-v3/`) and `liveUrl` is `https://mmstudios.games/swing/` (was empty, so the hub had no link off the site). The `golf` (Scout Golf) entry was not added. Game id, launch date (2026-10-27) and rules are unchanged.
- `core/brand/mm-studios.css`: `[data-game='golf3'] { --mms-game: #5A9B44; }`, the colour Swing sets in its own page, so the hub tile and boards use it.
- `api/_lib/app.js`: registers `replay/golf3.js`, and the `daily/` and `boards/` routes accept digits in a game id (`golf3`). The same lines as on `swing`, without `golf`.
- `api/_lib/replay/golf3.js`: from `swing`, unchanged. `api/_lib/replay/golf.js` (the old Scout Golf replay) was not added.
- `api/test.js`, `api/replay-test.js`: Swing's test additions, unchanged (health and week maximum from the registry, the Scout Swing ranked round, the replay checks).
- `api/migrations/`: Swing has no migrations of its own (its `001` and `002` are main's), so none were added.
- `tools/build_site.sh`: builds `/swing/` in both `--ci` and local modes (see below).
- `vercel.json`: a `/swing` to `/swing/` redirect and three cache rules (`/golf/assets/vendor/` one year immutable; `/golf/assets/scout/` and `/swing/(audio|hdri|icons|assets)/` seven days). No rewrite is needed: the build puts the game at `/swing/`.
- `dev.js`: `/swing/...` serves `golf-v3/...` locally, and `/swing` redirects to `/swing/`.
- `package.json`: `npm run test:swing` (quick tests and playtest) and `npm run test:swing:nightly` (the full solver run, 12-15 minutes).
- Hub (`index.html`, `hub/golf3-icon.svg`): Swing gets a tile from the registry, a Swing streak, and a Swing tab on the hub boards. The icon is the Smash icon template with a club, a ball, a flag and "SWING".

## How the site serves Swing

`tools/build_site.sh` copies:

- `golf-v3/` to `/swing/`: `index.html`, `manifest.webmanifest`, `sw.js` (stamped), every `*.js` except `test.js`, `solver.js`, `touch-sim.js`, and the folders `ui/`, `icons/`, `hdri/`, `audio/`, `assets/`
- the `golf/` files above to `/golf/`, so `../golf/` from `/swing/` resolves
- `golf-v3/rules.js`, `sim.js`, `holes.js`, `swing.js` to `/golf-v3/` for the API replay (the same pattern as Sixes)

It changes three things in the built copy only (the repo files keep the `golf-v3` values):

- `golf/audio.js`: the sample folder `../golf-v3/audio/` becomes `../swing/audio/`
- `swing/index.html`: `og:url` and `og:image` name `https://mmstudios.games/swing/` instead of `mm-golf-preview.vercel.app/golf-v3/`
- `swing/manifest.webmanifest`: `"id"` is `/swing/` instead of `/golf-v3/`

## Tests on this branch

Run from the repo root:

- `npm test`: core conformance, progression, API (local test database only), replay (includes Scout Swing)
- `npm run test:swing`: `node golf-v3/test.js --quick`, then `node --experimental-websocket golf-v3/playtest.mjs`
- `node --experimental-websocket golf-v3/qa-smoke.mjs` (QUICK=1 for the Daily only)
- Nightly only: `npm run test:swing:nightly` (the full solver run)

## Requests from the swing branch (its PORT-NOTES.md, v5c to v5d2)

| Request or note | What the port did |
|---|---|
| 1. `core/games.js`: singular and plural ("1 stroke", "1 putt") in `golf3.summary`, `subline` and `result` | Already on this branch. The `golf3` entry on main was written from the 9121397 copy, which has the plural forms; the v5c revert on `swing` changed only Swing's stale copy. Nothing else to do |
| v5d named pins (`sm1@B`): core and API must split hole ids on `@` before a name lookup | Checked: `core/games.js` calls only `HO.hole(id).par` (pinned ids work), and the API stores the hole list as the record sends it. The hub shows the plain "3 holes" headline. No change needed. `api/replay-test.js` and `api/test.js` pass with pinned ids |
| v5c, v5d, v5d2 game changes (greens, pins, bests keys, read chip, sm1 and hp1, one-colour titles) | Carried as they are in the second port commit |
| Deploy check: `node golf-v3/test.js --quick`, `playtest.mjs`, `api/replay-test.js`, `core/conformance.js` | `npm test` runs the replay and conformance; `npm run test:swing` runs the quick tests and the playtest |
| After the move, use core's infra, input, touch-sim and personal bests modules | The core has only infra so far (on `perf`, below). Input, touch-sim and personal bests have no core module yet. If bests move to a core key, migrate `ss.pb.v1` so testers keep their bests |

## After perf merges (a checklist for the Swing session)

The `perf` branch (5ed3016, not in `main` yet) adds `core/mm-studios-infra.js` (global `MMStudiosInfra`, from Swing's `infra.js`) and `core/vendor/meshopt_decoder.module.js` (meshoptimizer 1.3). When `perf` is in `main`, make these changes in `golf-v3/`. The line numbers are for e804a7c.

1. **Load the core infra; delete `golf-v3/infra.js`.** `index.html:2`: replace `<script src="infra.js"></script>` (at the end of the line) with
   `<script>window.MMS_INFRA = { game: 'swing', loader: { title: 'Scout Swing', tip: 'Mowing the fairways…', assets: { 'three.module.min.js': 173, 'game.js': 26, 'world.js': 25, 'decor.js': 14, 'GLTFLoader.js': 25, 'scout_lod1.glb': 95, 'scout_clips.mo.glb': 330, 'meshopt_decoder.module.js': 8, 'holes.js': 16, 'sim.js': 13 }, ready: () => !!(document.querySelector('#stage canvas') && window.__scoutClips) } };</script><script src="../core/mm-studios-infra.js"></script>`.
   The weights and the ready test are the ones in `infra.js:61` and `infra.js:78`. Then delete `infra.js`, and remove it from `tools/build_site.sh` checks if one names it.
2. **Read `MMStudiosInfra.lite`.** Replace `/lowfx=1/.test(location.search) || (navigator.hardwareConcurrency || 8) <= 2` with `MMStudiosInfra.lite` at `game.js:289`, `world.js:36`, `world.js:92`, `world.js:228`, and the `/lowfx=1/` tests at `world.js:434` and `world.js:685`. The core reads `?lowfx=1` and `?lowfx=0` itself and never writes them into the URL. `ui/boot.js:5` (the Low FX setting, `ss.lowfx`) can stay: it adds `?lowfx=1`, which the core still reads. `ui/ui.js:71` compares the setting with the URL; keep it, or compare with `MMStudiosInfra.liteReason === 'url'` if you change boot.js.
3. **Drop the `noapi` switch.** `game.js:17` and `ui/ui.js:23`: `MM.connect({ base: qs.has('noapi') ? false : '/api/v1' })` becomes `MM.connect({ base: '/api/v1' })`. The core `connect()` reads `MMStudiosInfra.noApi` itself: it sends no requests and keeps a ranked result in the outbox for later (the old `base: false` was local-only mode, which drops the result).
4. **End the loader with `MMStudiosInfra.loaded()`.** The `ready` test in step 1 ends it; or call `MMStudiosInfra.loaded()` at `scout.js:13` when the clips are in (after `window.__scoutClips = true`) if the stage has drawn. `window.__ssLoaded`, `__ssLoadMs`, `__ssLowfxAuto`, `__ssApiDown` become `MMStudiosInfra.loaded`, `.loadMs`, `.liteReason`, `.apiDown`. Storage keys: `ss.autolowfx` is now `mms.slowframes.swing` (a time, 14 days); `ss.apiDown` is now `mms.apiDown`. The loader element id is now `mms-load`, not `ss-load`: change the waits in `qa-smoke.mjs:12`, `qa-live.mjs:19` and `:20` (`window.__ssLoadMs` to `MMStudiosInfra.loadMs`), `qa-v5live.mjs:11` and `qa-v5c.mjs:11`.
5. **Shader warm-up (optional).** `game.js:162-167` (`warmShaders`) and `world.js:26-27` (`safeCompile`) can use `MMStudiosInfra.warm(R3, world.scene, cam)`, which does the same safe poll. Keep the step that adds Scout to the scene for the compile.
6. **Use the core meshopt decoder and repack the clips.** `scout.js:6`: import `MeshoptDecoder` from `'../core/vendor/meshopt_decoder.module.js'` (meshoptimizer 1.3; Swing vendors 0.22 at `golf/assets/vendor/three-0.170.0/examples/jsm/libs/`). Repack `golf/assets/scout/scout_clips.glb` with the `tools/clips_pack.mjs` flags (`-cc -kn -ac -af 0`; Swing's file was resampled at 30 Hz) by adding it to `CLIPS` at `tools/clips_pack.mjs:20`, then `node tools/clips_pack.mjs --pack`. Better: a golf-only clip file (as tennis and cricket have), because Swing loads all 86 clips (`scout.js:13`). Then the old decoder and its licence in `golf/assets/vendor/` can go.
7. **One-colour loader title.** Done in v5c (`infra.js:65`); the core loader also draws one colour.
8. **Favicon.** Swing's own `vercel.json` redirected `/favicon.ico` to a golf icon. The port did not carry that rule. On the shared site `/favicon.ico` should be an MM Studios icon; that is a site change for the coordinating session, not a Swing file. Swing's page keeps its own `icons/favicon-32.png` link (`index.html:2`).

## For the merge (the coordinating session)

The gate (`tools/regress/gate.mjs`) is on the `regression-net` branch, not on `main`, so this branch cannot add Swing to it. After both merge, add to `STEPS` in `gate.mjs`:

- the `game` step command: `... && node golf-v3/test.js --quick && node --experimental-websocket golf-v3/playtest.mjs` (or `npm run test:swing`)
- a new step: `{ name: 'swing', what: 'golf-v3/qa-smoke.mjs: a Daily Round on desktop and phone, the Weekend 9 on desktop, scorecards and no page errors', cmd: ['node', '--experimental-websocket', 'golf-v3/qa-smoke.mjs'] }`
- the `unit` step already runs the Scout Swing replay and API checks through `npm test`
- nightly only, not in the gate: `npm run test:swing:nightly`

Other branches also edit `core/games.js` (append the `golf3` entry after `smash`), `api/_lib/app.js` (one `REPLAY` line and seven route regexes), `index.html` (one stat, one style pair, the boards list, two meta descriptions), `vercel.json`, `dev.js` and `tools/build_site.sh`. Each change is a small, separate block.

## Open questions for the Swing session

1. Daily numbering: `golf3` launch is 2026-10-27, so the first Daily on the live site shows a number above 1. Keep it, or move the launch date to the go-live day before the merge (it renumbers every daily)?
2. Game id: the id stays `golf3` (server boards, storage keys, `data-game`). It is the id the live API will store. Rename it to `swing` before the first live round, or keep it?
3. The `/golf/` folder on the site holds the files Swing still loads from `../golf/`. Move them into `golf-v3/` (and change the paths in `index.html`, `scout.js`, `world.js`, `golf/audio.js`) when convenient, so the site has one Swing folder.
4. The service worker is new to Swing. Check that it suits your asset loading (the meshopt fallback, the hdri sky).
5. Copy rules: the shipped Swing files have no em dash, en dash or emoji. `golf-v3/TESTING.md` and `golf-v3/CHANGELOG-feel.md` (not shipped) still have dashes; the port left them as they are.
