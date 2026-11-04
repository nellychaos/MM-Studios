# Scout Kick port notes (requests for shared files; kick/ does not edit or copy them)
- api/_lib/replay/kick.js: server replay check. Until it exists, kick/rules.js `replay()` holds the logic (same sim, deterministic).
- core/games.js: add a `kick` entry (title, path /kick/) for the hub when the slice is approved.
- vercel.json / hub: no changes requested yet; preview is deployed from a separate project (mm-kick-preview), never mm-studios.

## Requests for the tactical rebuild (moments, coach scoring)
- **Choice stats endpoint** (needed for the share line "I played the switch, 71% went through the middle"): `POST /api/kick/choice {key, moment, option}` stores one pick per player per daily moment; `GET /api/kick/choice?key=YYYY-MM-DD` returns `{moments: [{option: count}]}`. Until it exists the game counts the player's own picks in localStorage (`kick.v2.stats`) and the share line uses those.
- **Replay endpoint** still wanted at `api/_lib/replay/kick.js`. It now calls `KickRules.replay(rec, logs)` where the record holds `dec`, `exe` and `picks` per moment, and each line is `{pts, ms, t}` (t is the wait before the strike, in tenths). The stars and par record is gone.
- moments.js is a new shared-free file in kick/ (generator, live state, offside, evaluator, realism filter). No core changes.

## Calibration data (request)
kick/calib.js fits the evaluator (CAL in moments.js) from records {kind: ground|air|carry|shot, f: FEAT vector, y: 0|1, src}.
Real tracking or event data (StatsBomb 360, Metrica, SkillCorner) can plug in as JSONL via `node calib.js --data real.jsonl [--real-weight w | --real-only] --write`.
The adapter needs freeze frames mapped to the pitch frame (attack toward z=0, goal centre at x=0, metres) as S = {A, D, K}, then FEAT.pass/carry/shot. Requesting a shared adapter if one exists.

## Pro mode and Big Moments (Nov 2026)

- `G.valueAt` values any target (any receiver who wins the race to the spot), `G.candidates` searches a ring of spots, `RU.found` keeps only balls that really arrive in the sim. Pro play uses `RU.play(M, lines, { pro: true })`, where receivers read a ball into space (`W.chase` in the sim). Normal play, the daily and replays are unchanged.
- Big Moments format: `kick/bigmoments.js` (StatsBomb style event + 360 freeze frame to a Kick moment). Licensed data stays local; see `DATA-LICENSES.md`. Request for core: a shared, per game community split store (today it is local only, `kick.v2` `big`).

## Replay record, 2026-11-03 (play on)
- A move is now at most 4 touches (MAXDEC 4, was 6). Logs of up to 4 lines replay; older 5 or 6 line logs no longer match.
- Lines may be aimed: { t, aim: { dx, dz, curve, type } } with type one of auto, ground, through, driven, lofted, chip. Drawn lines ({ t, pts, ms }) still replay.
- New outcomes: throw, goalkick (dead ball, ends the move), loose (a mate wins a loose ball, play goes on), lost (a defender wins it).
- No touch is closed down inside its first 1.8 s.

## Mechanics foundation (physics.js)
- The replay now needs physics.js, loaded before sim.js. Defenders are stepped as bodies at 1/20 s in stateAt and at 1/120 s in fly. Runs accelerate on the force velocity curve. A moment carries AP/DP player profiles and a wet flag, all hashed from the seed, so no moment's shape changed.
- The evaluator was recalibrated on the new mechanics (calib.js --write). See MECHANICS.md for the numbers.
