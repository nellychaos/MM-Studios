# Scout Golf: files changed outside golf/

| File | Change | Why |
|---|---|---|
| `core/games.js` | New `golf` entry after smash: rules (3 holes, cap par+4), daily pools (one hole per band), sky and wind from the seed (same picker as artmock-a2), rankKey, headline, share glyphs, check, dayState. | The shared registry drives the daily, the board, the share text and the server checks. |
| `api/_lib/replay/golf.js` | New: the shape check and the replay (holes, strokes, ink must match a rerun of the log). | The server rejects a record that the log does not make. |
| `api/_lib/app.js` | `golf` added to REPLAY. | Registration. |
| `line/engine.js` | New shared folder: MMLine, the deterministic line engine. | Shared for golf and any future line game. |

`node core/conformance.js` 104/104 and `node api/replay-test.js` 21/21 still pass.
Note: the share text uses geometric glyphs, not emoji, because `Core.share.forGame` blocks emoji.
