# The regression net: Scout Smash and Scout Sixes

The gate runs every check that must pass before a push to `main` (a production deploy) and before a CLI deploy of `scout-smash` or `scout-sixes`. It catches the regressions that Nelson found in playtests before he sees them again.

## Run it

```
npm run gate
```

- The gate runs the steps one after another and prints one line for each step, then a table of the time of each step, then `GATE PASSED` or `GATE FAILED`. A full run takes about 20 minutes on a quiet machine.
- One heavy job at a time on this machine: the gate, `tools/perf.mjs`, the baselines and the nightly take the lock file `~/.mms-heavy.lock` (`tools/regress/lock.mjs`). A job that finds it taken waits and prints who holds it. `--no-wait` stops at once instead. A job inside the gate (perf, the baselines) does not wait for its own gate. A lock whose process has ended is taken over.
- Each tool starts its own headless Chrome and static server on free ports and stops them at the end. Only one Chrome runs at a time.
- Every test Chrome is silent: it takes its flags from `tools/chrome.cjs` (`--mute-audio --disable-audio-output`), so no output device opens, and the pages' Web Audio still runs on a fake output. `tools/mute_check.js` (in `npm test`) fails on a Chrome started any other way.
- The `site` step builds the committed `HEAD`, so commit before you run the gate. The other steps read the checkout.
- Logs go to `<tmp>/mms-gate-<id>/<step>.log`. The summary gives the path.
- Before the first step, the gate checks that `node_modules` has every package of `package.json` at its declared version. If one is missing or different, it stops with the list and asks for `npm ci`.
- Each run of the API tests (`api/test.js`, `api/social-test.js`) and of the browser tests against the API (`tools/clubs_ui.test.mjs`, `consistency_ui`, `social_ui`) makes its own local database, named `mmstudios_test_<pid>_<time>` or `mmstudios_uitest_<pid>_<time>`, and drops it at the end, also when the run fails or is stopped (`tools/testdb.js`). So sessions that test at the same time never empty each other's tables. `TEST_DATABASE_URL` still overrides: that database is used as it is and never dropped.
- `npm run gate -- --only checks,baselines` runs some steps. `npm run gate -- --skip perf` leaves a step out. Do not skip a step before a deploy.
- `npm run gate -- --since <commit>` runs only the steps whose inputs changed since a green commit: committed, uncommitted and new files. The `unit` step always runs. A change to a shared input (`core/`, `package.json`, the launchers `tools/smoke.mjs`, `tools/mechanics/cdp.mjs`, `tools/chrome.cjs`, the gate and its lock) runs every step. `--since last` takes the commit of the last full `GATE PASSED` in this repository (the gate writes it to `.git/mms-gate-green`). Use it on a branch. Before a push to `main`, run the full gate, or `--since` the commit that the last full gate passed on.
- `npm run gate -- --plan --since <commit>` prints the steps that would run and stops. `--files a,b` plans for a list of files in place of a commit.

| Step | Runs when one of these changed (with `--since`) |
|---|---|
| `unit` | always |
| `curves`, `game`, `checks`, `perf` | `smash/`, `sixes/` (and `tools/difficulty/`, `tools/regress/checks.mjs`, `tools/perf.mjs` for their own step) |
| `swing` | `golf-v3/`, `golf/`, `tools/swing/` |
| `fuzz` | Smash, Sixes or Swing files, `tools/regress/fuzz.mjs` |
| `bundle` | `sixes/prototype/`, `tools/regress/bundle_fresh.mjs` |
| `site`, `layout` | Smash, Sixes or Swing files, `index.html`, `hub/`, `privacy/`, `api/`, `vercel.json`, `dev.js` |
| `ghost`, `nonstriker`, `camera` | `sixes/` (`camera`: and `tools/mechanics/sixes/`) |
| `baselines` | Smash, Sixes or Swing files, the baseline frames and tools |

| Step | What it runs |
|---|---|
| `unit` | `npm test`: the mute check, core conformance, progression, API, replays, audio, the quick difficulty curves (`check.js --quick`), the nets tutorial |
| `curves` | `tools/difficulty/check.js`: every difficulty curve, the heavy Sixes Daily curves too |
| `game` | `smash/test.js`, `sixes/prototype/test.js`, `sixes/prototype/placement.test.mjs` |
| `swing` | Scout Swing: `golf-v3/test.js --quick` (no solver), `golf-v3/playtest.mjs` (a round by real touch), `golf-v3/surface.test.mjs` (every hole: no decor in water, the drawn green on the true surface, the flyby on the green, no x-ray in the cup) and `golf-v3/qa-smoke.mjs` (a Daily Round on desktop and phone, the Weekend 9) |
| `fuzz` | `tools/regress/fuzz.mjs`: the physics fuzz, quick mode |
| `bundle` | `tools/regress/bundle_fresh.mjs`: the Sixes bundles are clean builds of `src/` |
| `site` | `tools/build_site.sh` into a temp folder, then `tools/smoke.mjs` on its Smash and Sixes, `tools/regress/hooks_check.mjs` on its Sixes and `golf-v3/qa-smoke.mjs` (`SWING_URL`) on its `/swing/` |
| `perf` | `tools/perf.mjs --check` against `tools/perf-budgets.json`. It needs a quiet machine: with other sessions running tests, its frame times and load times break the budgets. Close other heavy work before the gate |
| `layout` | `tools/webapp_layout.test.mjs`: the iOS home-screen app |
| `checks` | `tools/regress/checks.mjs`: scene-graph and layout checks |
| `ghost` | `sixes/prototype/tools/pitch_ghost.mjs --quick` |
| `nonstriker` | `sixes/prototype/tools/live_fixes_check.mjs --only nonstriker` |
| `camera` | `tools/mechanics/sixes/camcheck.mjs --check --real` (a real innings: the demo bowls at once and never reaches the settle rule) |
| `baselines` | `tools/regress/baselines.mjs`: the screenshot baselines |

## The screenshot baselines

`tools/regress/baselines/` holds 56 frames: each game at 375x812 (phone, touch) and 1280x800 (kept at 640x400, a quarter of the bytes in git). Smash: the title, three steps of the guided first match, a serve, a contact, the end of a point and the result screen. Sixes: the title, three steps of the guided first match, a delivery, a contact, a ball in the air to the rope, the view 4 s after a four, the keeper view after a ball that is left, and the result screen. Swing (a practice round of one hole for each frame, the day fixed at 2026-11-03): the title, the intro flyby when it starts on the green, the tee address, a drive in flight, the approach from the fairway, the green read on the most contoured green (Long Water), a putt rolling, a holed ball in the cup, the Estuary hole from above with its water in view (no trees in the water), and the result screen. Scout's club showcase, which starts 2.6 s after the first tee on the real clock, is turned off for these frames, and a shot is stepped one frame at a time until it is in flight, then a fixed number of frames. The hint (`#tip`) and the shot feedback (`#fb`) are hidden in the Swing frames: they come and go on the real clock (2.6 s and 1.4-1.8 s), so a frame would hold them or not by the machine's speed.

The frames are the same on every run. `tools/regress/clock.mjs` puts a fixed clock into the page before the game loads: time moves only when the tool steps a frame, the date is fixed, and `Math.random` is seeded. The games need no code change for this. Each moment starts its own Chrome and page, blocks every request to the internet (the fonts are local), sets its state through the games' own debug hooks (`window.__smash.api`, `window.__scoutMenu`, `window.__firstMatch`), and steps a fixed number of frames. Frames of zero time draw the scene without moving any clock: the tool uses them while the models and the ground load, and before the moment starts and before each shot it draws them until three screenshots in a row are the same, so a texture or a model that arrives late never shows in one run and not in another. Sixes holds its sim while it builds or warms a ground; for the Sixes title and first-match frames the tool steps each frame itself, only while the ground is ready, and waits out a hold with frames of zero time, so the sim is always at the same tick when the shot is taken. Before those frames, the first-match ball starts again after every wait, and 120 zero-time frames bring the game's frame-time remainder to the same value, because Sixes changes that remainder, and the bowler's pre-roll, on every frame, zero-time frames too. On a `?demo` page the tool stops the game's real-time interval that bowls the next ball, so only the tool's frames move the innings on. If a moment's Chrome ends (a busy machine), the tool tries that moment once more.

A moment fails when more than 0.4% of its pixels change, or when one connected patch of more than 160 changed pixels (40 on the half-size desktop frames) appears: a small object that should not be there. A failure writes the new frame and a diff image (the baseline dimmed, the changed pixels red) to the gate's `frames` folder.

### Update a baseline on purpose

Do this only after a change that you want to see in the frames, for example a merge of the parallel sessions.

1. Run `npm run baselines`, and look at every `*.diff.png` and the new frame next to it.
2. If each change is intended, run `npm run baselines:update`. This writes all 56 frames again.
3. Look at the new frames in `tools/regress/baselines/` before you commit them.
4. Commit the frames in the same commit as the change, and say in the message why they changed.

To update some frames only: `node tools/regress/baselines.mjs --update --game sixes --only phone --moment result`.

## The physics fuzz

`tools/regress/fuzz.mjs` plays seeded random points and balls through the real sims (`smash/sim.js`, `sixes/prototype/sim.js`) in Node, with no browser. It is the Scout Swing lesson: 3,152 random golf shots found 16 bad ends that no test had found.

- Smash: points against each opponent on each court. Half of them have a skilled Scout (the bot's own read), so long rallies happen. The other half have random serves and shots: kind, power, spin, aim, timing, wild swings, dives and random footwork. Each tick: every number is finite, the ball is never below the court, never held in the net for 1 s, never frozen in the air for 1 s, and the players stay inside the venue. Each point must move on (a shot or a change of phase at least every 20 s) and end with one result, won by Scout or the opponent. A rally over 120 s is counted, not failed.
- Sixes: balls from each kind of bowler on each ground, with random footwork, aim, speed, loft, timing, leaves, no stroke, and random running calls. Each tick: every number is finite, the ball is never below the ground, and no fielder goes more than 4 m past the rope. Each ball must become dead within 60 s, with its result set once, whole runs that fit the result (FOUR 4, SIX 6, an out is a dismissal), and the ball inside the ground unless the result is a boundary.
- Swing: each of the 27 holes at its own pin and at the 4 named daily pins (135 layouts), played to the end through `golf-v3/rules.js` (the real sim and the rules). Half the cases aim at the pin with the suggested club and small errors; the other half play any club at any power, strike and pace, with the new swing controls on some strokes. Each stroke: every number is finite; the ball is never below the surface (a landing may show one trace point below, by the fall and the ground's rise since the last point; a rising ball inside the ground is always a fault; the cup is excepted); the flight never reaches its 20 s cap and the roll never its 40 s cap; no jitter; water and out of bounds take their penalty, the ball never rests in either, and the safety net (`pen: 'reset'`) never fires; no rest on a slope that its friction cannot hold. Every hole must end. A replay with `FUZZ_DUMP=<stroke>` prints that stroke's trace.
- Sixes power cases: on each ground with a rope, against each bowler, a straight, full-power lofted drive timed on the ball, so balls clear the rope. The tool watches the rope itself: it records whether the hit ball touched the ground before it first crossed the rope. On the full, the result must be SIX for 6. After a bounce, it must be FOUR for 4. A ball that never crossed the rope must not score a boundary. Each ground must give at least one six on the full, so the SIX rule is always played.

| Command | Use |
|---|---|
| `npm run fuzz` | Quick mode, in the gate: 315 points, 558 balls (180 of them power cases) and 405 Swing holes, about 35 s |
| `npm run fuzz:full` | Full mode (`npm run nightly` runs it with the date as its seed): 5,400 points, 8,280 balls (1,800 power cases) and 4,050 Swing holes, about 11 minutes. A new seed each night plays new random points |
| `node tools/regress/fuzz.mjs --seed 7` | Another master seed: other random play |
| `node tools/regress/fuzz.mjs --replay <id>` | One failed case again, with a trace. The id is in the FAIL line, for example `smash:steffi:carpet:665120551` |
| `node tools/regress/fuzz.mjs --fault nan` | The proof: every 10th case gets a bad end on purpose (`nan`, `below` or `twice`), and each of them fails. `six-as-four` and `four-as-six` change every boundary's score, and each of them fails |

The fuzz changes nothing in the sims. A failure goes to the owner of that sim with its case id.

## The nightly run

`npm run nightly` (`tools/regress/nightly.mjs`) runs the long checks that do not fit the gate, in Node, with no browser. It takes about an hour.

- The physics fuzz in full mode, with the date as its seed (for example `20261029`), so each night plays new random points and balls.
- The difficulty harness with its full samples (`tools/difficulty/run.js --no-doc`: the tables go to `difficulty.md` in the output folder, and `DIFFICULTY.md` does not change), and the difficulty curves at a bigger sample (`check.js --k 2`).
- The full Scout Swing suite with the solver par and birdie checks (`golf-v3/test.js`, 12-15 minutes).
- The full Smash and Sixes suites: `smash/test.js`; for Sixes, `test.js`, `placement.test.mjs`, the nets tutorial test, the shot execution table (`qa_exec.js`), the field settings (`field.qa.cjs`), running between the wickets (`qa_running.cjs`) and overthrows (`overthrow.qa.cjs`).

It writes `~/MM Studios/nightly/<date>/summary.md`: one line for each step, the lines of each failure, the fuzz counts, and the command that plays that night's fuzz again. Each step has its own log in the same folder. `--out <dir>`, `--seed <n>` and `--skip <steps>` change these. It exits 1 when a step fails.

## Tests on each weekday

The Daily rule changes by weekday (`core/games.js` `dailyRules`, from 2026-11-02): Smash plays Sprint (first to 5), Comeback (from 2-4) or Super (first to 10), and Sixes plays Last pair, Blitz or Long handle. Monday, Wednesday and Friday are standard for both games. A test must not expect the standard rule on today's key.

- A test that plays the Daily with fixed scores (`api/test.js`, a 7-4 tiebreak) pins "today" to the latest standard day with `require('../tools/standardday.js')(M)`. Only the day key moves; the clock does not, so the server's time checks stay right.
- A test that plays a real round (`api/social-test.js`, `tools/smoke.mjs`) uses the rule of its day: `Games.today(game, key).rules` or `.rule`.
- The rules of each day are checked in `api/replay-test.js`.

To prove a change on each weekday, set the date with `tools/fakeday.cjs` (the time of day stays real). For the site step, `tools/smoke.mjs` moves the page's date the same way.

```bash
for d in 2026-11-03 2026-11-04 2026-11-05 2026-11-06 2026-11-07 2026-11-08 2026-11-09; do MMS_FAKE_DAY=$d NODE_OPTIONS="--require \"$PWD/tools/fakeday.cjs\"" npm test || echo "FAIL on $d"; done
```

Use the seven days from today (the dates above are an example). Do not use a day in the past: the server compares `Date.now()` with the Postgres clock, so it flags every result as too fast.

## The checks against past regressions

Each regression that Nelson found has one check or more. "Proved" says how the check was shown to fail on the old fault (2026-10-28, on `regression-net`, from `main` 9990b96).

| Regression | Check | Proved |
|---|---|---|
| A grey "ghost" rabbit mid-pitch in Sixes (a stale old-skeleton mesh, a3d3f6b) | `ghost`: no old rabbit mesh shows, nobody stands on the pitch strip. The ghost shows only in some frames, so no baseline catches it | The fix reverted in a scratch tree: `ghost` fails (the keeper and slips) |
| A black circle mid-pitch in Sixes (the fielders' shadows on the frozen old skeleton, 09a9f65) | `ghost`: every shadow lies under a character, no shadows stack | The fix reverted in a scratch tree: `ghost` fails |
| The tutorial covers the server (Smash, 19c10d4) | `checks` smash-guide: every guided step at 5 screen sizes, no UI element over the server or the far player | `--fault card-over-server`: 35 of 35 fail |
| The tutorial covers the bowler (Sixes, 672c70c) | `checks` sixes-guide: every guided step at 5 sizes, no UI element over the release box or the bowler | `--fault card-over-bowler`: 30 of 30 fail |
| Smash stuck on the 2D greybox after a failed 3D import (bcac918) | `checks` smash-3d; `site` (smoke stops on the 2D fallback) | `--fault no-three`: both sizes fail |
| A page script on the live site reads the Sixes sim (`window.__G.S`: the ball, the phase, the release tick) and times every touch of a ranked Daily (the Flicco teardown, 2026-11-02) | `site` hooks_check.mjs: under a live-like host name the demo innings plays, `window.__G` is undefined, ScoutSim is frozen and no object shaped like the sim state is reachable from `window`; at 127.0.0.1 the hooks are there for the tools (`sixes/prototype/src/hooks.js`) | The old build: `window.__G` is defined and the walk finds `window.__G.S` |
| A stale minified Sixes bundle (2bdf4b1) | `bundle`: a fresh build of `src/` must match the committed bundle byte for byte | The bundle from before 2bdf4b1: fails |
| The Sixes cast looks lost: field positions, fielder clips, umpire placement (672c70c) | `checks` sixes-cast: 5 grounds and bowler kinds, 3 cameras; `game` placement.test.mjs (the 52 audited rules) | `--fault fielders-frozen` and `--fault umpire-off`: fail |
| The non-striker leaves his crease after each shot (500e315) | `nonstriker` | The fix reverted in a scratch tree: fails (4.4 m out of his ground) |
| The camera stuck overhead after a four (d3f8b74) | `camera` (`--real`); the baselines `sixes-*-boundary` | The fix reverted in a scratch tree: `camera --real` has 8 rule breaks, and the four boundary frames fail |
| The iOS home-screen black bar (3bfc2d3) | `layout` | The CSS and page fix reverted in a scratch tree: 4 failures |
| A shy stopped dead in the air at the stumps, where nobody stood (live sixes-768169f, Nelson 2026-10-24) | `sixes/prototype/tools/live_fixes_check.mjs --only throws` (desktop and phone). The measure since the live throw (Nelson 2026-10-31): a shy passes when the drawn ball is taken in a keeper's or bowler's paw (within 0.3 m, as `freeze`'s "in a player's hand") at the stumps (within 1.6 m across and 2.2 m along of either set), a bowler's-end take just in front of the line included. A ball not taken must reach the stumps line (within 0.3 m of the sim's stumps, or across the line through them square to the throw: a miss wide of them is legal cricket and runs on as an overthrow) and run on at least 0.5 m from there in the next 0.4 s (the drawn ball watched from the sim's first release to 5 s after the dead ball); a direct hit at the striker's end must move the bails. `freeze` keeps the rule that a ball never sits still near either set of stumps unless it is in a player's hand | Before the live throw: the old drawn throw stopped at the stumps line |
| Each game's service worker deleted the other game's offline caches (both games share the mmstudios.games origin) | `unit`: `tools/sw.test.js` runs each sw.js, as written and as the builds stamp it, on one shared cache list | The old sw.js files: 13 of 29 checks fail |

### Run a check alone

```
node tools/regress/checks.mjs --only sixes-cast
node tools/regress/checks.mjs --only smash-guide --fault card-over-server
node tools/regress/bundle_fresh.mjs
node tools/regress/baselines.mjs --game smash --only phone
```

## Add a check for a new regression

1. Write the check so it fails on the fault: revert the fix in a scratch tree, or add a `--fault` to `checks.mjs`.
2. Add it to `checks.mjs`, or as a step in `tools/regress/gate.mjs`. In page code, copy each point that the Sixes `__sixesEnv.proj` returns (`.slice()`): it returns one shared array. The 3D world is the sim's x and -y.
3. Add a row to the table above.
