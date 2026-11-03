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

## What to click (family UI)

- Title CTA is **Tee off** (starts today's Daily). Tab bar: Today · Practice · Bag · You.
- Practice → Free play = 9-hole course; Practice → Range = single-hole unlimited balls.
- Results land in `#ssres` (family card). Per-hole card is still `#card` / `#nx`.
- Challenge links still wire `#bDaily` under the hood; title shows **Play the challenge**.

## Perf / infra checks

- Loading overlay `#ss-load` (skip with `?noloader`).
- Meshopt clips: `golf/assets/scout/scout_clips.mo.glb` + vendored `meshopt_decoder.module.js` (falls back to raw `scout_clips.glb`).
- Shader warm-up: `renderer.compileAsync` on each hole (`?nowarm` skips). `V3.warmMs` after first compile.
- API down: `/api/v1/health` 5xx → `?noapi` within 10 minutes. Expected without a DB.
- Cache: `.m4a` 30d; icons/glb 7d; js/webmanifest must-revalidate; `/favicon.ico` → icon-32.

## Manual share checklist

1. Cold load on phone + desktop: title → Tee off → finish Daily → Share.
2. Practice Range: one hole, pause → Restart / Re-tee.
3. Free play: full 9, confirm scorecard holes 1–9.
4. Add to Home Screen (manifest + icons).
5. With network blocked after first load: game still plays (noapi path).
