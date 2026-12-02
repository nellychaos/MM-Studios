# Scout Swing — testing (v4 final)

## Suites (run before every deploy)

| Suite | Command | Gate |
|---|---|---|
| Unit / solver / feel | `node golf-v3/test.js` (`--course alpine` runs the solver on one course only) | 626 passed (full run ~12-15 min; `--quick` skips solver) |
| Headless playtest | `node --experimental-websocket golf-v3/playtest.mjs` | 34/0 |
| Tee framing | `node --experimental-websocket golf-v3/tee-frame.test.mjs [--holes id,id]` | Scout and the ball in frame at the tee, all holes, phone and desktop (v6c) |
| Replay | `node api/replay-test.js` | 33/0 |
| API | `TEST_DATABASE_URL='postgres:///mmstudios_test?host=/var/run/postgresql' node api/test.js` | 87/0 |
| Core conformance | `node core/conformance.js` | 104/0 |
| Smoke rounds | `node --experimental-websocket golf-v3/qa-smoke.mjs` | Daily desktop+phone (QUICK=1); add Weekend without QUICK |
| Live / local session | `BASE=…` or `LOCAL=1 node --experimental-websocket golf-v3/qa-live.mjs` | Daily + Free play + Practice |
| Share card + tee preview | `node --experimental-websocket golf-v3/sharecard-check.mjs [outdir]` | 11/0: the 3/9/18-hole PNG cards (2400 x 1260), the tee mini-map, the elevation badge, the result-card thumbnail, no page errors |

## What to click (family UI)

- Title CTA is **Tee off** (starts today's Daily). Tab bar: Today · Practice · Bag · You.
- Practice → Free play = 9-hole course; Practice → Range = single-hole unlimited balls.
- Results land in `#ssres` (family card). Per-hole card is still `#card` / `#nx`.
- Challenge links still wire `#bDaily` under the hood; title shows **Play the challenge**.

## Perf / infra checks

- Loading overlay `#mms-load` (the core loader; skip with `?noloader`).
- Clips: the golf pack `golf-v3/assets/scout/scout_clips_golf.mo.glb` (the 8 clips Swing plays, cut from `art/scout/scout_clips.glb`), with the core decoder `core/vendor/meshopt_decoder.module.js`; falls back to the raw cut `scout_clips_golf.glb`. After a new clip build: `node tools/clips_pack.mjs --pack`; `node tools/clips_pack.mjs` checks it.
- three.js: Smash's pinned copy, `smash/assets/vendor/three-0.170.0/` (one file for both games).
- Shader warm-up: `MMStudiosInfra.warm` (core) on each hole, and once more when Scout is in (`?nowarm` skips). `V3.warmMs` after the first compile.
- Quality tier: `golf-v3/quality.js` picks phone, laptop or desktop (`?q=phone|laptop|desktop` or `localStorage ss.q` forces one; `window.SwingQ` shows it). Every effect reads its switch there; the core's lite flag adds its switches on top.
- Next hole: the card stages the next hole in slices (`world.js` stageHole); Next only swaps it in. `tools/perf.mjs --game swing` prints the longest task in the 3 s after each Next tap (`play.nextHoleMax`).
- Ground types: `golf-v3/surf-grid.js` reads `H.surf` cells into the terrain's splat textures (the worker makes it for the next hole). `test.js` checks the grid against `H.surf` on one hole of each course.
- API down: `/api/v1/health` 5xx → `?noapi` within 10 minutes. Expected without a DB.
- Cache: `.m4a` 30d; icons/glb 7d; js/webmanifest must-revalidate; `/favicon.ico` → icon-32.

## Manual share checklist

1. Cold load on phone + desktop: title → Tee off → finish Daily → Share.
2. Practice Range: one hole, pause → Restart / Re-tee.
3. Free play: full 9, confirm scorecard holes 1–9.
4. Add to Home Screen (manifest + icons).
5. With network blocked after first load: game still plays (noapi path).
