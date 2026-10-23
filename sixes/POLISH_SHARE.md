# Scout Smash — polish list for a friend-test web build (audit 16 Oct 2026, HKT)

Smoke test: served `prototype/` over HTTP (python http.server) and ran headless Chrome (390x844, SwiftShader) on `/` and `?nomenu`.
Result: it loads and the menu renders, with **no JS errors and no 404s apart from /favicon.ico**. Plain script tags only (no ES modules, fetch or CORS), so https hosting should work as-is.
Console noise: `[scout] procedural rabbits (?model=gltf…)` log, "GPU stall due to ReadPixels" (renderer readback), and an AudioContext autoplay warning on `?nomenu`.
Note: `build.sh` (full QA) went over 13 min in one shell call and was killed; it needs to run in the background before the deploy.

## Must-fix (before sharing)
| # | Item | Evidence | Effort |
|---|------|----------|--------|
| 1 | **Deploy only the game, not the dev folder.** prototype/ is 772 MB (shots/ 740 MB); it also has 16 QA/sheet pages (arms, bats, cast, pose, shotlab, bake_export, index2d…), `*.bak*` files and .md docs | `du`, `ls` | 0.5 h (dist/ copy script: index.html, *.js bundles, config/sim/shotinput/main, assets/, vendor if used ≈ 12 MB) |
| 2 | **WebGL-unsupported/crash fallback.** `new THREE.WebGLRenderer` in src/app3d.js:25 is unguarded, and there's no window.onerror, so failures show a black screen | grep | 1 h (try/catch + friendly card + "copy error" button) |
| 3 | **Loading screen.** ~12 MB is loaded synchronously by script tags (textures.js 2 MB, lightmaps 2.8 MB, scout 1.5 MB), with nothing visible until it's parsed. On phones this looks broken | index.html | 1–2 h (inline splash in HTML; load only the selected venue/quality lightmap) |
| 4 | **Audio unlock on first tap.** AudioContext is created before a gesture; Chrome warning seen | console | 0.5 h (resume() on first pointerdown/keydown) |
| 5 | **Pause on tab blur/visibility.** main.js only clears keys on `blur`; there's no visibilitychange handler, so the ball keeps going and audio keeps playing when backgrounded | grep | 1 h (pause sim + suspend audio + resume card) |
| 6 | **Stray NEXT button under the menu.** "NEXT ▶" shows through bottom-right on the title screen | screenshot | 0.25 h |
| 7 | **Placeholder stats.** main.js:453 `sweet = 35 + runs // placeholder stats` shows in the end card | grep | 0.5 h (real value or hide) |
| 8 | **Ranked / Day Streak overpromise.** "Ranked" has no leaderboard backend (local only). Relabel it as a local best or hide it for the friend build | menu.js:27,111 | 0.5 h |
| 9 | **First-run onboarding.** Nothing points new players to the tutorial; "Walk out to bat" is the main CTA. Add a one-time "New? Try the Tutorial" prompt (localStorage flag) | menu.js | 1 h |
| 10 | **Title/favicon/OG.** Title is "Scout Smash — 3D prototype"; no favicon (404); no og:title/og:image/description, so shared links unfurl blank | index.html | 1 h (favicon from Scout silhouette, 1200x630 OG image from a game screenshot, no taglines) |
| 11 | **Quality auto-detect.** Defaults to 'med' for everyone; `powerPreference: high-performance`; DPR not capped for low end | menu.js:51 | 2 h (pick low/med from GPU renderer string, screen size and a first-seconds FPS probe; cap DPR at 2 or 1.5 on low) |
| 12 | **Version label + feedback.** No visible build/version. Add a small "v23 · build hash" in Settings and a "Copy feedback info" button (version, seed, tier, venue, UA, last ball) that copies to the clipboard; no external posting | grep | 1 h |
| 13 | **Remove console logs.** Drop the `[scout] procedural rabbits` log; check the ReadPixels path (likely the lightmap/shade sampling or a pick each frame), which costs mobile frame time | console | 0.5–1 h |

## Nice-to-have
| Item | Effort |
|------|--------|
| Dev keys (G debug, P pose viewer, Z slow, L, V venue) still active without `?debug`; gate them like the toolbar (main.js:105 already gates buttons) | 0.5 h |
| Help text mentions "P pose viewer · G debug"; trim it for players | 0.25 h |
| Mobile: test landscape vs portrait, safe-area insets (notch), iOS Safari 100vh; `user-scalable=no` is already set, plus touch-action:none | 1–2 h |
| Settings persistence works (ss_* keys); add "Reset progress" and wrap storage in try/catch (Safari private mode) | 0.5 h |
| Vercel caching headers (immutable for assets) + gzip/brotli check of the .js texture/lightmap blobs (base64 in JS: consider binary webp/ktx2 later) | 1 h |
| Password/unlisted URL (Vercel deployment protection or share link) so it's only friends | 0.25 h |
| Android mid-range real-device FPS pass (still pending) | 2 h |
| Drop the `?model=gltf` path or make the sculpt glb the default once it's ready | — |

Total must-fix ≈ 11–13 h of work.

## Status (16 Oct 2026, ~18:30 HKT)
All 13 must-fix items are done, plus dev keys gated behind ?debug, help text trimmed, and guarded localStorage. The sculpt only loads with ?sculpt=1 and is stubbed out of dist-share.
build.sh passes everything; fingerprint 77602e95c2b3969788bfd93844ceb5a3. dist-share is rebuilt by tools/make_dist_share.sh (12 MB, 104 files).
Live at https://scout-smash.vercel.app (production alias, no custom domain). Per-deployment URLs sit behind Vercel SSO; share the production URL.
Still open: FPS-probe quality downgrade (heuristic only for now), real-device Android pass, safe-area insets.
