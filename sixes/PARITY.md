# Scout Sixes: parity with Scout Smash

Status on 2026-10-21. The work is on the Grok bot's own source (`prototype/`, from Nelson's export), not a rewrite. Commit `492edc5` is that source unchanged; every later commit on branch `sixes` is a change to it. The rebuild of the bundle from source is byte-identical to the live build (SHA1 `fcded556`), so each change can be checked.

## Done

| Smash feature | Sixes now | Where |
|---|---|---|
| Deterministic sim, real physics, AI and tiers | Unchanged: the Sixes sim already had them. `test.js` 138 checks, `qa_exec`, `field.qa`, `qa_running`, overthrow QA all pass | `prototype/sim.js` |
| Balance bot | Already in the source: `qa_tiers.js`, a noisy human bot per tier (timing 32 ms, line 7 cm). All four tiers hit their run and wicket targets | `qa_tiers.js` |
| One daily per UTC day, the same for everyone | The date fixes the ground and a two-bowler attack (`core/games.js`); the old daily used one fixed seed every day | `main.js`, `src/ui/menu.js` |
| First attempt that starts is ranked; 30-minute close; practice replays | The MM Studios core store | `src/ui/menu.js` |
| Input log; no slow motion, demo or debug in ranked play | Every input with its sim tick; progress after each ball; save only at the end | `main.js` |
| Core title, result and board screens; share text | Core title (daily card, streak), core result card above the Sixes scorecard, core boards above the device bests | `src/ui/menu.js`, `index.html` |
| Helper levels are difficulty, not features; Pro and Assisted boards | Coach, Hints, Light, Off set the assists and guides, never the bowlers | `main.js`, `src/ui/menu.js` |
| Coach | Coach names the ball and says the shot; Hints names the ball | `src/ui/coach.js`, `main.js` |
| Drills with stars | 10-ball drills, 1-3 stars at 5, 7 and 9 good, best per drill saved | `src/ui/nets.js` |
| Scout model, toon, crease outline, 1.45x | The shared rig for Scout and the whole cast | `src/rig.js` |
| Strokes timed by the sim, contact warp | 13 batting clips (Scout session batch 1); the clip's contact lands on the sim's contact, the bat is warped onto the ball | `src/app3d.js` |
| Venue style | `venue3d.js` grounds (Kolkata, London NW8, Melbourne, nets), rope on the sim's 60 m circle | `src/app3d.js` |
| Kit style | Kit bats (in the paw and in the team sheet), the ball per ground and format with ring and 6 px floor, kit stumps | `src/app3d.js`, `src/stumps.js` |
| Cast on the rig | Bowler (pace and spin deliveries, the paw on the sim's release point), fielders (ready, walk, run, sprint, catches, dives, dive catches, slides, pick-up throw, fumble, drop, celebrate), keeper (crouch, standing up, the take), partner (backing up, running with the bat), umpires (stand; four, six, wide and out signals). Each old pose carries its action, and the rig plays that action's clip on the sim's time | `src/fielders.js`, `src/bowler.js`, `src/cast.js` |
| Pose viewer (P) | On the Scout rig: the game's batting clips on Scout with the kit bat, the clip's contact point in yellow, five camera angles; `?viewer=cover_drive&vt=0.75` holds a clip at a time | `src/app3d.js` |
| LOD on phones | Scout LOD1, cast LOD2 without outline except the keeper | `src/rig.js`, `src/fielders.js` |
| Demo play behind the title | A demo innings on today's ground | `main.js` |
| Lab page, manifest, icons, build script | Shot Lab (`shotlab.html`), manifest, the Plate icons (option D, from `art/icons/sixes/`, maskable in the manifest); `tools/make_dist_share.sh` | |
| Names | Unique and funny (Nelson's rule, 2026-10-21): Melbourne Test; the kit as drawn (Kookalaugha, Gray-Nuzzles and MRB bats; Boomerang, Bucks and Nettles balls); 20 cast renames so no name part repeats across both games; no dashes in player-facing text | |

## Guided first match (v27.3, 2026-10-22)

The Smash pattern (onboarding session, core/mm-studios-guide.js), in `src/ui/firstmatch.js`: seven steps, about two minutes, in play.

| Step | Where | Target | Hint |
|---|---|---|---|
| Footwork | nets, the machine | front, back, across, away (a move by the player) | the pad push, or WASD |
| Timing | nets | 3 balls on the bat | a swipe up that lets go at the planned moment (G.predFor) |
| Aim | nets | 3 into the off side (30-125 degrees) | a swipe up and right, a ring on the off side |
| Leave | nets, 0.5 m wide of off stump | leave 2 | a two-finger tap, or Space |
| Running | Melbourne, the machine | 1 run | a pulse on Run, or the R key |
| An over | Melbourne | 6 balls, the coach on | |
| The Daily Field | a sheet: the daily, its one ranked go, and a button to play it | | |

The title's "New to Scout Sixes?" card starts it, then says "Step n of 7" with Carry on; it goes when the run is done or after 3 dailies. How to bat has a plate to play it again; the nets Tutorial stays. It never reaches the daily store, keeps the player's saved ground, uses the Beginner assist, hides the speed graphic and rolls on to the next ball by itself. Checked: every step by hand or with the demo bot (leave with real leave inputs), the finish sheet, the daily store untouched; test.js, the tutorial test and the core checks pass.

## Waiting on other sessions

| Item | Owner | State |
|---|---|---|
| Running clips | Scout model session | Done (batch 2): run, sprint, run_bat, run_turn, run_dive are in the game |
| Cast clips (bowler deliveries, fielding, keeper, umpire signals) | Scout model session | Done (art/scout fdad64b, 50 cricket clips in `scout_clips_cricket.glb`); all in the game |
| Launch screens and `og.png` in the Plate design | Smash session | Later; the old ones stay until then |
| Sixes text on the cricket boards | Venue session | Done (86bd92e); the share build passes |

## Difficulty restored (v27.2, 2026-10-22)

Nelson found batting harder after the rebuild. The sim was unchanged; three rebuild changes caused it, and are fixed:

| | Grok build (492edc5) | Rebuild before the fix | Now |
|---|---|---|---|
| Assist, free innings, Beginner bowling (helper Hints) | 1.6 (from the bowler's tier) | 0.6 (from the helper) | 1.6 (the higher of the two) |
| Miss window, Beginner | 0.224 s | 0.140 s | 0.224 s |
| Nets bowler (menu, default Beginner) | machine, 23 m/s | trundler, 30 m/s | machine, 23 m/s |
| Nets machine model | drawn | missing (the ball came out of empty air) | drawn (the Grok model at the bowler's crease) |
| Ball radius on screen, desktop, 11 m | 10.2 px | 6.3 px | 9.9 px (drawn 1.6x real, soft floor on top) |
| Ranked daily assist (helper Hints) | not in the Grok build | 0.6 | 0.6 (the helper's level; boards are split by helper) |

qa_tiers.js (2000 balls per bowler) hits its targets at every level. Frame rate 60 fps headless in both builds.

## Known gaps

- Draw calls, phone view, every frame over 40 s of the demo: median 56 at the start of 2026-10-22, 42 after the instanced player shadows (sixes 1d18e7d), 37-40 after the venue session's phone cut (venue 14 to 8 calls, main a75e2a3) with the bowler's item (+1). By ground: Melbourne median 37, max 43, 31% of frames over 40; Kolkata 39, 43, 14%; London NW8 40, 43, 39%. The rest is one skinned mesh per player. Desktop median 66.
- The bowler is on the 1.45x rig like the rest of the cast (art/scout bfa59c7, the leaping delivery), 0.39 m nearer the batter than the old rabbit. At the release tick the rig paw is at y 10.01 m, 2.18 m high for pace and y 10.04 m, 2.08 m high for spin (release point y 10.00 m), before the hand warp (checked 2026-10-22).
- Real-device frame rate: not measured. Open `https://scout-sixes.vercel.app/?perf` on a laptop or phone for fps, frame time and draw calls (the overlay works again since v27.2).
- Dead code: the old ground builders and the single-mesh test rabbit are about 60 KB of the 1.17 MB bundle (about 18 KB of the 357 KB sent with brotli); three.js is 742 KB. Not removed: the quality settings still use the old ground module.
