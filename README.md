# MM Studios

MM Studios games starring Scout. Live at **https://mmstudios.games**.

The site is one Vercel project: the hub (`/`), three games, the shared core and the API.

## Layout

| Path | What it is | Live |
|---|---|---|
| `index.html`, `hub/` | MM Studios hub: the games, today's dailies, streaks and boards | https://mmstudios.games/ |
| `golf-v3/` | **Scout Swing** (golf). Courses: Longwater, Saltmarsh, Heron Pines, Arvenwald Golf Club, and the real 18-hole Augusta National, The Lakes and Pebble Beach Golf Links (Front 9, Back 9, Full 18), plus the 3-hole Amen Corner challenge (`?mode=amen`). Served at `/swing/` | https://mmstudios.games/swing/ |
| `smash/` | **Scout Smash** (tennis) | https://mmstudios.games/smash/ |
| `sixes/` | **Scout Sixes** (cricket). The game is `sixes/prototype/`, served at `/sixes/` | https://mmstudios.games/sixes/ |
| `core/` | Shared platform for every game: game registry (`core/games.js`), dailies, accounts, boards, clubs, friends, rivals, rewards, sharing, telemetry and the design system. See `core/CORE.md` and `core/GAME-CONTRACT.md` | `/core/` |
| `api/` | MM Studios API: one Vercel Function (`api/v1.js`, `api/_lib/`) on Postgres for players, ranked dailies, boards, social and replay checks. SQL migrations in `api/migrations/` | `/api/v1/` |
| `tools/` | Build, test, smoke, perf and regression tooling | |
| `art/` | Art sources (Scout model and clips, icons, kit, venues). Not deployed | |
| `privacy/` | Privacy page | https://mmstudios.games/privacy/ |
| `dev.js` | Local dev server: the static site and the API on one origin, same layout as the deploy | |

Each game folder and most root `*.md` files carry their own design notes and test docs (for example `golf-v3/TESTING.md`, `smash/README.md`, `sixes/README.md`, `PLATFORM.md`, `SOCIAL.md`).

## Local development

Needs Node 20 or later (`package.json` `engines`) and a local Postgres.

```
npm ci
DATABASE_URL=postgres://localhost/mmstudios_dev npm run migrate   # apply api/migrations (dev.js uses this database by default)
npm run dev              # node dev.js, serves http://localhost:8780/
```

Locally, `/swing/` maps to `golf-v3/` and `/sixes/` to `sixes/prototype/`, the same as the deploy. `SITE_ROOT=<site folder> node dev.js` serves the output of `tools/build_site.sh` instead of the repo.

## Tests

```
npm test                 # core, API, tools and Sixes tutorial suites (uses a local Postgres test database; TEST_DATABASE_URL overrides)
npm run test:swing       # Scout Swing: node golf-v3/test.js --quick, drops, lies, headless playtest, surfaces
npm run test:swing:nightly   # node golf-v3/test.js (full run, includes the solver)
npm run gate             # regression gate (tools/regress/gate.mjs)
```

More Swing checks are listed in `golf-v3/TESTING.md` (for example `golf-v3/qa-smoke.mjs`, `golf-v3/qa-live.mjs`, `golf-v3/sharecard-check.mjs`).

### Before a deploy: the smoke test

`tools/smoke.mjs` plays Scout Smash and Scout Sixes in a throwaway headless Chrome (no npm packages; Node 22 or later and Google Chrome). Run it on the local build before a deploy, and on the live site after it:

```
sh smash/tools/build_playtest.sh /tmp/smash-build && (cd /tmp/smash-build && python3 -m http.server 8840 --bind 127.0.0.1) &
node tools/smoke.mjs http://127.0.0.1:8840/ --game smash
node tools/smoke.mjs https://mmstudios.games/smash/ https://mmstudios.games/sixes/
```

- Each URL runs twice: desktop (1280x800) and phone (375x812, touch, CPU 4x slower).
- It checks that every request loads, the title and 3D renderer are ready, the game loop moves, the console has no errors, the bot plays, the first daily saves a ranked record, and the service worker registers (https only). It exits 1 on a failure.
- Options: `--game smash|sixes` (needed when the URL does not name the game), `--only desktop|phone`, `--venues`, `--profile`, `--shots <dir>`, `--allow <regex>`, `--chrome <path>`.
- For Scout Swing, use the smoke and live checks in `golf-v3/TESTING.md`.

## Deployment

Vercel builds `main` on every push: `vercel.json` runs `npm ci` and `sh tools/build_site.sh --ci`, which writes the static site to `dist/`, and deploys the API from `api/`. Production is https://mmstudios.games. Database migrations are applied with `npm run migrate` against the production `DATABASE_URL`.

## Branches and tags

| Ref | Meaning |
|---|---|
| `main` | Live production (deployed by Vercel). Tagged `v1.0-handover` at handover |
| `kick`, `kick-eleven` | In-progress Scout Kick work (not merged into `main`) |
| `archive/*` tags | Preserved tips of historical unmerged branches that were deleted at handover (`archive/core-design`, `archive/core-design-doc`, `archive/core-design-swing`, `archive/kick-gfx`, `archive/menu-music`, `archive/progression`, `archive/sixes-port-attempt`, `archive/sound-v6`, `archive/swing`) |

Restore an archived branch with `git checkout -b <name> archive/<name>`.
