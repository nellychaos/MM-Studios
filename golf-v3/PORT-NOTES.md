# Scout Swing on main: port notes

Branch `swing-on-main` = `main` (9990b96) plus Scout Swing, playable at `/swing/` on https://mmstudios.games, on main's core and API.
Written 2026-10-29 by the port session for the Swing session to review.

## Source

- Taken from `origin/swing` at **9121397** (Scout Swing v5b). The brief named 1838eea (v5); 9121397 was the tip when the port started, so v5b is in.
- The `swing` branch has no history in common with `main`. The port copies files; it does not merge the branch.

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
| `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs` | `serve(new URL('..', import.meta.url).pathname)` is now `serve(decodeURIComponent(new URL('..', import.meta.url).pathname))` | The repo on this Mac is under `~/MM Studios/`. The URL path keeps the space as `%20`, so the file server found no files and every page was a 404 (the playtest failed with a localStorage SecurityError on Chrome's error page) |
| `qa-smoke.mjs` | Screenshots go to `/workspace/mm-studios-shots` when `/workspace` exists, else the temp folder; `OUT` overrides | `/workspace` exists only on the Swing session's machine; the script stopped at `mkdir` here. Your default is unchanged |
| `PORT-NOTES.md` | New file (this one) | Review notes |
| `bundle.js` | Left out | A stale concatenation of sim.js, holes.js, swing.js and rules.js from the initial commit. Nothing loads it |
| `shots*.mjs` (23), `green-v4.mjs`, `splash-v4.mjs`, `survey-v4art.mjs`, `verify-art4.mjs`, `plays-check.mjs` | Moved to `tools/swing/` | One-off screenshot and verify scripts, not deployed. Path edits in each: `'../tools/mechanics/cdp.mjs'` is now `'../mechanics/cdp.mjs'`, and the served root `new URL('..', import.meta.url).pathname` is now `decodeURIComponent(new URL('../..', import.meta.url).pathname)` (the space fix below). They still write to `/workspace/mm-studios-shots/` |

No other file in `golf-v3/` changed. The game code, the sim, the holes, the rules, the UI, `test.js` and `solver.js` are byte for byte the v5b files.

Kept in `golf-v3/`: the game, `test.js`, `solver.js` (the API replay test uses it), `touch-sim.js`, `editor.html` (not deployed), `playtest.mjs`, `qa-smoke.mjs`, `qa-live.mjs`, `qa-v5live.mjs` and the notes (`*.md`).

`infra.js` stays as Swing's own copy. The `perf` branch is moving it into the core; when that lands, the Swing session decides when to switch.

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

## Platform account and challenge links (branch core-design-swing, 2026-10-29)

- `golf-v3/` game files synced to `origin/swing` **e804a7c** (game.js, holes.js, infra.js, rules.js, test.js, ui/pb.js, ui/ui.js, HOLE-AUDIT.md, qa-v5c.mjs; the title change in index.html). The port's sw.js and the service worker block stay.
- `index.html` loads `../core/mm-studios-account.js` before the core.
- You tab: the core "Save your player" plate (Apple, Google, email link; "coming soon" until the env vars exist, see core/ACCOUNTS.md). After a sign-in `ss.pb.v1` syncs with `/bests/golf3` (`SSPB.list()` and `SSPB.absorb()` in ui/pb.js; the server keeps the lower score).
- Results card Share: a Daily Round becomes a server challenge (`/swing/c/<id>`, its own preview image) and opens the core share sheet (share sheet with the score image, WhatsApp, X intent, Reddit submit, copy link). Weekend 9 and offline keep the packed `?c=` link and the device share.
- `?c=<8 letters>` loads the challenge from the server: same key, holes and pins, the sender's ghost from its stroke log. The finished round is sent as the reply and the result card says who won.
- `tools/swing/accounts-e2e.mjs`: 15 checks in headless Chrome against the dev server and a local Postgres (`npm run test:swing:accounts`).
