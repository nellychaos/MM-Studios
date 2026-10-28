# Scout Swing: QA / performance audit (v4 polish build)

Audit date 2026-10-28 (HKT). Live build `dpl_7BFUnLkrFm6mN14tzaHPAfctkhuV` plus the local v4 working copies. Headless Chrome (SwiftShader software GL) at 390x844 (mobile emulation, DPR 3) and 1440x900.
Frame times from headless are software rendering and **not** representative of a phone GPU; real-device numbers are still needed (see TESTING.md).

## Live build findings (before v4)
| # | Pri | Finding | Status |
|---|-----|---------|--------|
| 1 | P1 | No loading screen: ~4-6 s on phone (throttled), and the 3.3 MB `scout_clips.glb` (1.27 MB brotli) arrives last, so the Scout pops in after the menu | **Fixed**: `infra.js` loader with progress bar; fades out once the stage has drawn and the clips are in (20 s cap) |
| 2 | P1 | Every asset served `max-age=0, must-revalidate`, so repeat visits revalidate ~2 MB | **Fixed**: `vercel.json` caching, vendor three.js immutable 1 yr; glb/m4a/hdri/icons/audio 7 days + SWR; game JS stays revalidate (no hashed names) |
| 3 | P1 | API returns 500 on every call (no DB env vars, expected). Core catches the errors, so the player sees none, but every call still spends a round trip and logs a red network error | **Fixed**: `infra.js` probes `/api/v1/health` and, if it's down, boots later loads in the same tab session with `?noapi` (10 min memory). `?noapi=0` overrides |
| 4 | P2 | No PWA manifest, icons, favicon (`/favicon.ico` 404) | **Fixed**: `manifest.webmanifest`, 192/512/maskable/apple-touch icons, favicon redirect |
| 5 | P2 | No OG/Twitter share meta, so shared links unfurl blank | **Fixed**: og:title/description/image (1200x630 `icons/og.jpg`) and summary_large_image |
| 6 | P2 | No WebGL context-loss handling (canvas goes black after a phone backgrounds the tab or a GPU reset) | **Fixed**: overlay "Graphics paused: tap to reload"; restored context reloads |
| 7 | P2 | lowfx auto only on `hardwareConcurrency<=2` | **Fixed**: also deviceMemory<=2, Save-Data, software or old GPUs (SwiftShader/llvmpipe/Mali-4xx/T6-7xx/Adreno 3xx-4xx/SGX), and a slow-frame watchdog (>50% frames >45 ms in the first 8 s, so next load uses lite). `?lowfx=0` overrides |
| 8 | P2 | No console errors or page errors on either viewport | OK |
| 9 | P2 | `scout_clips.glb` 3.3 MB raw: mesh+anim not quantized/meshopt'd | **Fixed**: `scout_clips.mo.glb` (gltfpack -cc, ~333 KB gzip, <1° key error) + vendored `meshopt_decoder.module.js`; scout.js falls back to raw |
| 10 | P3 | Shader compile stutter on first swing/putt (materials compile lazily) | **Fixed**: `warmShaders()` via `renderer.compileAsync` on each hole (+ Scout when ready); `?nowarm` skips; `V3.warmMs` |
| 11 | P3 | JS heap ~27-32 MB; fine | OK |

## v4 integration log
- Desktop vs mobile scorecard (reported 7,0,0 on desktop): **not reproduced**. `qa-smoke.mjs` full Daily on 1440x900 and 390x844 both show all three holes on the card (7/8/9). It was a test-script artifact.
- `playtest.mjs` predated the new title → Play → Daily flow: updated to drive it, and the precision check accepts the new `◎` card. It passes 34/34.
- The smoke autoplayer is crude and usually hits the par+4 pickup on every hole (scores 7/8/9). This is a tooling limit, not a game bug; the test.js bot gives realistic per-hole averages.

- 2026-10-28 19:35 HKT: deployed v4 (stage-v4a) dpl_Ci86vwL2Ybh7od9wRpCqzdZByV4g, matches commit 73e59f3 on swing. Live checks: m4a 30d cache, icons 7d, js must-revalidate, favicon 307, manifest/OG/infra present, API 500 (expected, no DB).

- 2026-10-28 20:56 HKT: final integration snapshot stage-final (feel+UI family+art+audio+meshopt+compileAsync). Suites: playtest 34/0, replay 33/0, api 87/0, conf 104/0, qa-smoke Daily ok; test.js full solver ~12min.

- 2026-10-28 21:08 HKT: FINAL deploy dpl_EfVNGpGo2i2oAt5dmgJqWN1D3kov (SHA fded916 on swing). Suites: test 626/0, playtest 34/0, replay 33/0, api 87/0, conf 104/0, qa-smoke Daily ok, live Daily Tee-off→results (warm+meshopt).
