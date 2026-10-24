# scout-games

MM Studios games starring Scout.

| Folder | Game | Status |
|---|---|---|
| `smash/` | Scout Smash (tennis) | Greybox: physics, rules, AI, Rally Lab. See `smash/README.md` and `smash/BRIEF.md` |
| `core/` | MM Studios core | The shared platform for every game: game registry, dailies, accounts, boards, clubs, friends, sharing and the design system. See `core/CORE.md` |
| `api/` | MM Studios API | One Vercel Function on Postgres for players, ranked dailies and boards |
| `index.html` | MM Studios hub | Both games, today's dailies, streaks and boards |
| (not here) | Scout Sixes (cricket) | Live at scout-sixes.vercel.app. Built in the Grok bot environment; local copies are the `~/scout-smash-v*` folders (v22 is older than the live build) |

`NOTES.md` holds what the two games share and what each project has learned, so the Sixes and Smash work can feed each other.

`PLATFORM.md` is the plan for the shared MM Studios platform (hosting, accounts, leaderboard, verified scores, rollout).

Run everything locally: `npm install`, then `node dev.js` (needs a local Postgres database `mmstudios_dev`) and open http://localhost:8780/. The sandbox at `/core/sandbox.html` plays a stand-in daily. Tests: `npm test` (needs `mmstudios_test`).

## Before a deploy: the smoke test

`tools/smoke.mjs` plays both games in a throwaway headless Chrome (no npm packages; Node 22 or later and Google Chrome). Run it on the local build before a deploy, and on the live site after it:

```
sh smash/tools/build_playtest.sh /tmp/smash-build && (cd /tmp/smash-build && python3 -m http.server 8840 --bind 127.0.0.1) &
node tools/smoke.mjs http://127.0.0.1:8840/ --game smash
node tools/smoke.mjs https://scout-smash.vercel.app https://scout-sixes.vercel.app
```

- Each URL runs twice: desktop (1280x800) and phone (375x812, touch, CPU 4x slower).
- It checks: `sw.js` is stamped with the commit (not `smash-dev`), every request loads (a 404 or a failed request fails the run, for example a module the build left out), the title renders, the 3D renderer is ready, the game's own sim tick moves while it measures (a dead game loop fails, even when the browser still paints), the console has no errors, the game's bot plays points or balls, the first daily of the day saves a ranked record, a practice replay leaves that record alone, and the service worker registers (https only; Sixes has none, so it warns).
- It prints the frame rate, the frame time that 95% of frames meet, and the draw calls. It exits 1 on a failure.
- `--venues` also measures every venue. `--profile` prints the top CPU costs of the play window. `--only phone` runs one profile. `--shots <dir>` saves a screenshot of each step. `--game smash|sixes` is needed when the URL does not name the game.
- A game's own build (`build_playtest.sh`, `make_dist_share.sh`) runs on any static server. The site build (`tools/build_site.sh`) calls the API, so serve it with `SITE_ROOT=<site folder> node dev.js` (it needs the local Postgres): on a plain static server its `/api/v1` requests fail, and the request check fails the run. `--allow <regex>` skips known misses, such as the icons when you serve `sixes/prototype/` from the repo.
- Headless Chrome draws with the Mac's GPU. The 4x CPU slowdown models a slow phone's CPU, not its GPU, so check a real phone with `?perf` (Sixes) or Settings > Graphics (Smash) too.
- When a tab crashes or Chrome exits, the run fails at once with a line that says so. When a page is stuck, the failure names the functions it is stuck in. Each run prints the JS heap after each step.
- Chrome picks its own free debugging port, the tool checks that it talks only to the Chrome it started, and it deletes that Chrome's temp profile at the end.
