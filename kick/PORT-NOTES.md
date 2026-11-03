# Scout Kick port notes (requests for shared files; kick/ does not edit or copy them)
- api/_lib/replay/kick.js: server replay check. Until it exists, kick/rules.js `replay()` holds the logic (same sim, deterministic).
- core/games.js: add a `kick` entry (title, path /kick/) for the hub when the slice is approved.
- vercel.json / hub: no changes requested yet; preview is deployed from a separate project (mm-kick-preview), never mm-studios.

## Requests for the tactical rebuild (moments, coach scoring)
- **Choice stats endpoint** (needed for the share line "I played the switch, 71% went through the middle"): `POST /api/kick/choice {key, moment, option}` stores one pick per player per daily moment; `GET /api/kick/choice?key=YYYY-MM-DD` returns `{moments: [{option: count}]}`. Until it exists the game counts the player's own picks in localStorage (`kick.v2.stats`) and the share line uses those.
- **Replay endpoint** still wanted at `api/_lib/replay/kick.js`. It now calls `KickRules.replay(rec, logs)` where the record holds `dec`, `exe` and `picks` per moment, and each line is `{pts, ms, t}` (t is the wait before the strike, in tenths). The stars and par record is gone.
- moments.js is a new shared-free file in kick/ (generator, live state, offside, evaluator, realism filter). No core changes.
