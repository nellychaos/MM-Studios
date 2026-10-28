# QA: Scout Smash and Scout Sixes (2026-10-22)

Pre-deploy smoke test, a bug hunt on desktop and on the phone profile, and performance on the slow-phone profile. Branch `qa-fixes` (worktree `~/scout-games-qa`), from main `8a30235`, with main `7b69e1d` merged in for the second pass (below).

## How the games were played

- **Smoke test:** `node tools/smoke.mjs` (see `README.md`). It passes on both live sites and on local builds, at desktop size and at phone size.
- **Bug hunt:** QA drivers on the same DevTools client played every mode with the games' own bots, and I read the screenshots of each step.
  - **Smash:** every drill, free practice, the pause sheet, all 6 opponents on all 3 surfaces, all 4 formats to the end, a set tiebreak at 6-6, all 5 cameras, the 2D renderer, the ranked daily, its practice replay and leaving a ranked go.
  - **Sixes:** every menu screen, the Daily Field and its practice replay, Best Innings at every ground and every bowling tier, a full innings, the nets, the 3 stadium detail levels and all 5 cameras.
- **Profiles:** desktop is 1280x800 at 2x. The phone profile is 375x812 at 3x, touch, an Android user agent and the CPU slowed 4x.
- **Not covered:** a real phone's GPU (headless Chrome draws with the Mac's GPU), sound, iOS Safari, and the Sixes tutorial played through.

Severity: **High** = it breaks a daily or a record, **Medium** = a player sees it often or it breaks a rule, **Low** = cosmetic or rare.

## Scout Smash

| # | Severity | Bug | Steps to reproduce | Status |
|---|---|---|---|---|
| S1 | Medium | A ranked Daily Tiebreak never changes ends. The practice replay of the same daily does. | Play today's daily (first go). After 6 points the players stay at their ends; `__smash.match.ends` is 1, `__smash.ends` stays 0. In `onResult` the change-of-ends check was in an `else if` after the ranked progress save. | Fixed on `qa-fixes` (e735aaf). Checked: ranked daily after 7 points, rule 1, shown 1, one walk round the net |
| S2 | Medium (phone) | The shot feedback line under PERFECT runs under the Pause button and gets cut. | Phone, any match. Hit a long shot ("+0 ms · sweet spot · 100 km/h · 2,635 rpm forehand drive"). The line is centred on the full width and passes behind the button column. | Fixed (e735aaf): on a narrow screen it wraps to two lines between the button column and its mirror |
| S3 | Medium (phone) | A tap on the lower-left of the screen (the thumb-pad zone) does nothing, although the prompt says "Tap to toss" and "Tap for the next point". | Phone. Serve in the serve drill, or finish a point in a match. Tap the lower-left quarter: no toss, no next point. A tap elsewhere works. | Fixed (e735aaf): a short tap on the pad that never leaves the dead zone acts as a tap on the court (toss, next point, drill again). A drag on the pad still moves Scout |
| S4 | Low (desktop) | The venue and camera lines at the top right are cream on a pale sky and hard to read. | Desktop, clay or grass, Camera Follow or Low. | Fixed on main by the accessibility pass (`halo()` outlines); my shadow fix was dropped in the merge |
| S5 | Low | 2D renderer: the stadium scoreboard text (SCOUT 0 0 : 0 0 GRASS) runs into the PERFECT feedback at the top centre. | Settings > Graphics > 2D, Camera Broadcast, any rally. | Open (2D is the fallback renderer; move the 2D scoreboard or the feedback) |
| S6 | Low | The match result strip groups points in sixes in every format, but in a set a six-point group means nothing (the daily uses six because the tiebreak changes ends every 6 points). | Play a one-set match. The result strip shows groups of 6 squares. | Open: needs a decision (group by game, or by set, or no groups) |
| S7 | Low | The reading test bot scores 0 of 10 on the drop-shot drill (it never plays a drop). Not a game bug, but the drill has no bot check in `test.js`. | `node` QA driver: drill `drop`. | Note only |
| V1 | Low (venue, phone) | Grass venue on the phone tier: three small dark triangles float in the near foreground, below the court. | Phone profile, a match on grass (today's daily), Camera Broadcast. Look about two thirds down the screen. | Fixed by the venue session (2184c49: the SW19 flower boxes now hide with their stand) |
| V2 | Low (venue) | Camera Top: the net is not drawn, only the posts. | Settings > Camera > Top, any match. | Fixed by the venue session (2184c49: a flat cap on the tape) |

Checked and correct: tiebreak serve order, change of ends after odd games and at the end of a set with an odd number of games, a 7-6 set and the next set's server, all 4 formats to the end, leaving a ranked go (the record keeps the score as it stood and the title then says "See the board"), the practice replay record, drill stars and best scores, the pause sheet, 2D and 3D, all 5 cameras, the service worker (the game starts offline after one online visit). No console errors in any mode on either profile.

## Second pass: main 7b69e1d (eight opponents, the guided first match, accessibility, stats)

The game session asked for two more smoke checks and a bug hunt on the new build. Built from `qa-fixes` after the merge of main.

- **Smoke checks added:** every request must load (a 404 or a failed request fails the run), the 3D wait stops at once when the renderer import fails, and `sw.js` must carry the commit, not `smash-dev`. Proved on two broken copies of the build: one without `cast3d.js` (fails in 1 s: "3D renderer did not load", "404 cast3d.js") and one with the repo's unstamped `sw.js` (fails at the start: `VERSION = 'smash-dev'`).
- **Smoke results:** 8 of 8 runs pass (live Smash and Sixes, the local Smash build of `qa-fixes`, the local Sixes build, each at desktop and phone size). Live Smash reports `sw.js` version `smash-e35739d`; live Sixes `sixes-a546c91` (Sixes now has a service worker).
- **Smash, all modes again on both profiles:** every drill, the pause sheet, all **8 opponents** on all 3 surfaces, all 4 formats to the end, a set tiebreak, the cameras, 2D, and Reduce motion + Larger text + High contrast together. No script errors and no failed requests.
- **The guided first match on the phone, with real touch events:** pad drags (move), swipes released on the green ring (timing, aim), pad flicks, a tap to toss and a swipe at the top (flat, kick, slice serves), pad moves after the shot (split step), a pad double-tap toward the ball (dive), and the bot's swings for the scoring game. Every step was met without a skip; the done card offers "Play today's Daily (ranked)"; `mms.guide.smash` is `done`; the daily store stays empty. No script errors.
- **My fixes after the merge:** S1, S2 and S3 checked again on the merged build (ranked ends 1/1 with a walk, pad tap tosses and moves on, the long feedback line wraps).

| # | Severity | Bug | Steps to reproduce | Status |
|---|---|---|---|---|
| S8 | Low (phone, Larger text) | My S2 fix capped the feedback line at two lines. With Larger text it needs three, so the last word ("drive") was lost. | Settings > Larger text on, phone, a long shot readout. | Fixed (58900c4): every wrapped line shows |
| D1 | Low (docs) | `smash/ONBOARDING.md` names "Dusty Moonballer" for steps 5 and 7, but the game shows "Tim Henmunch" (the `dusty` opponent was renamed in `config.js`; `tutorial.js` reads the name live). | Play the guided match to step 5. | Open: update the doc |

**Third pass: main 150eb1c (Smash New York and Stockholm, Sixes Nether Snuffling, Bridgetown and the Super Over), merged into `qa-fixes`.** All 5 Smash venues pass the smoke test on both profiles at about 60 fps (phone 35-44 draw calls, 70-107k triangles; New York is the heaviest). The Sixes grounds switch and play on the phone.

| # | Severity | Bug | Steps to reproduce | Status |
|---|---|---|---|---|
| X8 | **High** (Sixes) | One exception in the audio code stops the Sixes game loop for good: the game freezes. `observeFielders` (`assets/audio.bundle.js` line 614) indexes `S.fielders` with an index taken from the presentation team, so `S.fielders[i]` can be undefined, and `spatialFrom` reads `.x` of it. `frame()` (`main.js` line 268) calls `audio.tick` before `requestAnimationFrame(frame)`, with no try. | Intermittent (a 35% roll during a chase). Seen once on the phone profile: after it, every ground measured the nets' numbers, because the ground never rebuilt. Proof: make `window.__scoutAudio.tick` throw once; the sim tick stays at 447 for 3 s. In the code since the Grok source, so it is on the live site too. | Fixed on main by the Sixes session (0091e4b): `spatialFrom` returns a centred call for a missing fielder, and `frame()` asks for the next frame first and runs `audio.tick` in a try. Checked in the code on main (one frame request, the guard in the rebuilt bundle). Not deployed yet |
| T1 | Medium (tool) | A smoke run on the phone once stopped with "evaluate timed out" after the match; the page target was gone, Chrome was still up. In a later QA script the whole Chrome was gone with no crash report. Not reproduced in three more full runs. A process that kills headless Chrome by pattern would explain both, but I have no proof. | Seen twice, 19:45-20:30. | The tool now fails at once with a clear line when the tab crashes or Chrome exits, prints the stack when a page is stuck, and logs the JS heap by step (9-35 MB in Smash, no growth) |
| V3 | Low (venue) | New York, Camera Broadcast: the stadium scoreboard sits above the top of the view (only its lower edge shows). | Desktop, Kit and match > Surface: New York. | Open, for the venue session |

Sixes fixes checked on the live site: X1 is live (`contactFeel` skips `navigator.vibrate` when `G.attract`). The 3 vibrate interventions left come from the smoke test's `?demo` load, where no tap ever happens; a player always taps first, so they are not a bug.

## Scout Sixes (sent to the Sixes session)

| # | Severity | Bug | Steps to reproduce |
|---|---|---|---|
| X1 | Medium (phone) | The demo innings behind the title vibrates the phone on each middled or edged shot, once the player has tapped anything. Before a tap, Chrome blocks the call and logs an intervention (12 in one smoke run). Found by reading the code and the interventions; I did not feel it on a device. | Phone. Open the title and tap any menu button, then wait on the title. `contactFeel()` (main.js line 200) calls `navigator.vibrate` for every contact, also when `G.attract` is true. Fix: skip the vibrate when `G.attract` (and call it only for a non-zero pattern) |
| X2 | Medium | Settings > Stadium detail (Low, Medium, High) changes nothing. The new ground (`venue3d.js` via `buildGround`) ignores the quality; only `?oldground` reads it. A change still rebuilds the ground under the "Rolling the pitch" veil. | Settings > Stadium detail, then play. Measured at the nets: 35-36 draw calls and 20k triangles at Low, Medium and High on the phone profile (36k on desktop). The code reads `stadiumQuality` only in the `?oldground` path (`src/app3d.js` line 50). A working Low setting is the lever for slow phones (Sixes uses twice the CPU time of Smash, see the performance section) |
| X3 | Low (phone) | On a 375x812 phone the title's main button "Walk out to bat" is below the fold. The player must scroll to find it. Smash fits its button on the same screen. | Phone, first visit, title screen. The helper text and "New to Scout Sixes?" card push the button down |
| X4 | Low | No service worker. The manifest makes the game installable, but a home-screen copy cannot start offline. | `https://scout-sixes.vercel.app/sw.js` is 404. Needs a decision (copy the Smash `sw.js` pattern) |
| X5 | Low | Nets: the scorebug names a bowler ("Glenn McGrass 0-0") while the bowling machine delivers. | Nets with the bowling tier at Elite, then look at the far end and the scorebug. Check which one is right |
| X6 | Low, decision | Best Innings at the Intermediate tier: one bowler bowls both overs in a row ("Jimmy Andersprout 0-24, 2.0 overs"). Real cricket does not allow consecutive overs. | Best Innings, London NW8, Intermediate, play 12 balls, read the scorecard |
| X7 | Low | Nets on the phone: the NETS PRACTICE / OPTIONS bar at the bottom left sits against the footwork pad labels ("FOOTWORK · locked" touches the bar). | Phone, nets, any ball |

No console errors in any Sixes mode on either profile (the vibrate interventions are browser warnings, not script errors).

Status from the Sixes session (main `798bd44`): X1, X2, X3, X5 and X7 are fixed, and its main-thread work is lower. X4 and X6 went to Nelson as decisions. The live Sixes now serves a stamped `sw.js` (`sixes-a546c91`), so X4 looks done; the Sixes session can confirm.

## Performance on the slow-phone profile

Live sites, headless Chrome, 375x812 at 3x, CPU 4x slower, the Mac's GPU, no other Chrome running (`node tools/smoke.mjs <urls> --only phone --venues --profile`). Frame rate over 6-8 s of play with the bot; draw calls are the median per frame (the maximum in brackets).

| Game | Venue | fps | 95% of frames within | Draw calls | Triangles |
|---|---|---|---|---|---|
| Smash | Title (attract rally) | 59.9 | 16.7 ms | 33 | 85k |
| Smash | Grass (London SW19) | 59.9 | 16.7 ms | 36 (44) | 86k |
| Smash | Hard (Melbourne) | 59.9 | 16.8 ms | 43 | 85k |
| Smash | Clay (Paris) | 60.0 | 16.8 ms | 38 (46) | 70k |
| Sixes | Title (demo innings) | 59.8 | 16.8 ms | 42 | 134k |
| Sixes | Nets | 60.1 | 16.7 ms | 36 | 20k |
| Sixes | Kolkata (subcontinent) | 59.9 | 16.7 ms | 40 (43) | 122k |
| Sixes | London NW8 (english) | 60.0 | 16.7 ms | 41 | 109k |
| Sixes | Melbourne (aussie) | 60.0 | 16.8 ms | 37 (43) | 124k |

Desktop: both games hold 60 fps (Smash 31-35 calls, Sixes 70 calls and 202k triangles).

- Smash never drops below 50 fps on the 4x profile, so no Smash fix was needed. Its CPU profile: the main thread is busy 24% of the time; the largest costs are three.js animation blending (`slerpFlat` 2.1%) and matrix updates.
- Sixes also holds 60 fps, but with half the headroom: the main thread is busy 49% of the time. The largest costs are scene-graph matrix updates (`updateMatrixWorld` 9.7%, `multiplyMatrices` 5.4%, `updateWorldMatrix` 1.8%), so about 17% of the time goes to the transforms of the fielders, the cast and the crowd. Static objects with `matrixAutoUpdate = false` are the usual cure. A slower phone, or a busy one, will drop frames in Sixes first.
- With other Chrome processes running on the same Mac, Sixes fell to 36-52 fps on the phone profile and Smash stayed at 60. This is a stress result, not a device measurement.
- A real phone's GPU is slower than the Mac's. Measure on a device with Settings > Graphics (Smash) or `?perf` (Sixes).

## Decisions for Nelson (via the game session)

1. S6: how the match result strip groups points in a set or a best-of-three.
2. X4: a service worker for Sixes (the live site now has one; confirm with the Sixes session).
3. X6: decided by Nelson on 2026-10-22: bowlers change ends each over (main 778d926).
