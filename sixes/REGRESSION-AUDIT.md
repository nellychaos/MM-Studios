# Scout Sixes regression audit: placement, cast and framing

Date: 2026-10-22. Branch: `sixes-audit` (from main `d7cc226`). Not deployed.

The original is the Grok bot's source of the live build, commit `492edc5` ("the Grok bot's source for the live build, unchanged"). Its rules come from its code and its notes: `FIELD_REF.md`, `FIELD_ANIM.md`, `BOWLER_ANIM.md`, `FIELDING_SIM.md`, `src/cast.js`, `src/bowler.js`, `src/fielders.js` and `main.js`.

## Summary

- **The placement code was not lost.** The sim's field layouts, the umpire and non-striker spots, the bowler's run-up timeline and the camera presets are the same as in the Grok build. 54 field layouts and every cast spot match, value for value. With the same bowler at the release, every visible fielder, both umpires and the non-striker stand on the same spot with the same heading in both builds.
- **The look of the cast was lost when the shared rig came in.** The rig hid the old rabbit's own meshes and used one tan fur for everybody. So the fielding side lost their white fur, the non-striker lost his orange, the umpires lost their oat fur, white coat and trousers, the keeper lost his gloves, and the bowler lost the ball in his paw. The keeper also always played the "standing up" stance, and his take of a missed ball played a crouch loop. All of this is restored.
- **The first match's step card covered the bowler on phones.** The new card ignored the Grok rule that no overlay sits on the protected corridor (the pitch and the run-up). It now finds a spot clear of the corridor, drops its text when it must, and waits for the end of the ball when nothing fits. The nets lessons were already clear.
- **A high-severity bug on main, found by this audit.** In `main.js` a line comment swallowed the code that sets the attack, the helper, the Daily Field and the ranked flag (`40eb30e`, the progression commit). On main, a Daily Field is not ranked and the bowling choice is ignored. It is not on the live site (the live build is `778d926`). It is fixed on this branch. **Do not deploy main without this branch.**

Counts at the audit: 52 rules. 31 kept, 9 lost and restored, 4 wrong and fixed, 8 changed on purpose (marked). After Nelson's answers of 2026-10-23, rules 20, 31, 51 and 52 are also fixed. The section "Not in the original" lists 2 rules that the Grok build never had.

## The table

Status: **kept** (the same as Grok), **lost, restored** (Grok had it, main did not, this branch puts it back), **wrong, fixed** (new code broke a Grok rule), **changed** (an intentional change, for Nelson to confirm).

### Field positions (sim.js, config.js fieldSets)

| # | Rule | Original (492edc5) | Current (main) | Status |
|---|---|---|---|---|
| 1 | Who is on the field | Bowler, keeper and 9 fielders; index 0 is the keeper | Same | kept |
| 2 | Position geometry | Angle and distance from the striker (y 8.78); deep spots 5 m inside the rope; slips placed off the keeper (1st slip 1.9 m wide, 0.5 m finer, a slanted cordon) | Same | kept |
| 3 | The 11 presets | Test: pace attack, standard, medium, slow, off-spin, leg-spin. T20: pace powerplay, middle, death; spin powerplay, middle | Same (54 layouts identical) | kept |
| 4 | Automatic pick | Test by bowler (quicks attack in England); T20 by over (1-6, 7-15, 16-20) | Same | kept |
| 5 | Keeper depth | Up to the stumps for spin and below 22 m/s (0.9 m back, 0.3 m outside off); back 7 / 9.5 / 11 m for club medium / quick / express, +6 m for the machine | Same | kept |
| 6 | Laws | 28.4 (2 behind square on the leg side), 28.5 (off the pitch), T20 28.7 circle, 5 on the leg side, no overlaps (1.5 m, 4 m outfield, 3 m from officials) | Same; also legal for the 3 new bowlers and 2 new grounds | kept |
| 7 | Ground size | 60 m rope at every ground; the notes say a per-ground rope would move the deep fielders | Village 50 m, Bridgetown 65 m (the new grounds); deep fielders move with the rope and stay inside it | changed (new grounds) |
| 8 | Fields for the new bowlers | Not in Grok | Clubspin, Mystery and Bouncer get the field of their kind and pace | changed (new bowlers) |

### Fielder movement and animation (src/fielders.js, src/fieldplan.js)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 9 | Walk-in | Ring 4 m, deep 3.5 m, on the mark at the release; close catchers and the keeper do not walk | Same (measured on the mark at the release) | kept |
| 10 | Return between balls | After 3.2 s, jog at 3.4 m/s, snap back beyond 14 m | Same | kept |
| 11 | Fielders behind the stumps | Hidden in the behind and high cameras | Same | kept |
| 12 | Ready, chase, run | Procedural poses: ready crouch at the set, a run cycle by speed | The rig's clips: field_ready, and walk, run or sprint by ground speed | changed (Nelson: the new rig for every character) |
| 13 | Dive, slide, pick-up and crow-hop throw | Timelines in FIELD_ANIM.md (dive contact 0.40 s, slide 0.48 s, throw release 0.74 s after the gather) | The rig's clips carry the same events; the sim still picks the action and its side | kept |
| 14 | Catches and misses | Standing, running, high, boundary and diving catches; drop, dive-drop, slide-miss with a groan | Same actions, each its own clip; the paws go to the ball at the take | kept |
| 15 | Catch celebration | Nearby fielders celebrate a catch | Same | kept |
| 16 | Keeper stance | Crouch; standing up or standing back by the sim | Always the "standing up" clip (the old squat pose mapped to keeper_up) | **lost, restored**: keeper_crouch standing back, keeper_up up to the stumps, by the sim's `up` flag |
| 17 | Keeper takes a missed ball | Present, take at 0.18 s, hug, stand | The crouch loop, no take | **lost, restored**: keeper_take, timed to the ball |
| 18 | Keeper's gloves | Team blue gloves on both hands | None (on the hidden old rabbit) | **lost, restored** on the rig's paws |
| 19 | Fielding side colour | White rabbits (`TOK.white` #f7f4ef) | Tan (#d9cfc4), close to the umpires | **lost, restored** |
| 20 | No headbands | "NO headbands on any rabbits" | Fielders and bowlers wear caps, sun hats and headbands on desktop (v27.3 cast items) | **restored for the fielders** (Nelson 2026-10-23: the rule was for the fielders): no headband and no visor; caps, sun hats and wristbands stay. The bowlers keep their items |
| 21 | Format kit vest | A coloured vest for white-ball formats | The rig shows no vest. Every format is Test whites since 16 Oct, so nothing shows today | kept in effect; if T20 colours come back, the rig needs a vest |

### Umpires (src/cast.js)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 22 | Bowler's-end umpire spot | x -0.55, 3 m behind the bowler's stumps, leg side, clear of the right-arm-over path, facing the batter | Same | kept |
| 23 | Square-leg umpire spot | x -17.5, 0.8 m in front of the striker's stumps, facing the pitch | Same | kept |
| 24 | Umpire fur | Oat-grey (`TOK.oat` #bfb3a7): "never confusable with white fielders or orange batters" | Tan (#cdbfa8), like the fielders | **lost, restored** |
| 25 | Umpire dress | Test: long white coat and black trousers; white-ball: a dark shirt | None (on the hidden old rabbit) | **lost, restored**: a skinned coat, sleeves and trousers on the rig, coloured by the format |
| 26 | Signals | Four, six, out (every dismissal), wide | The rig's signal clips for the same calls | kept |
| 27 | Umpire's hat | None | A white sun hat on desktop | changed (cast items); kept (the headband rule is for the fielders) |
| 28 | Nets | No umpire unless the nets ask for one | Same | kept |

### Non-striker (src/cast.js)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 29 | Spot | Inside the bowling crease, leg side (x -2.05) | Same | kept |
| 30 | Backing up | Backs up with the bowler's release, runs after a hit | Same, with the rig's backing_up clip | kept |
| 31 | Look | An orange rabbit of Scout's family with a different bat, a touch shorter than Scout | Tan; the different bat; the same height as Scout | **lost, restored**: orange, and 0.93x Scout's height (Nelson 2026-10-23) |

### Bowler (src/bowler.js)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 32 | Run-up and delivery timeline | Pace 7 m/s, spin 3 m/s; gather and bound, back-foot coil, front-foot plant, release on the sim's release tick; follow-through veers 1.4 m to the off side | Same (the timeline is identical at 10 sample times for pace and spin) | kept |
| 33 | Line of the run-up | x 0.85 on the off side (right-arm over the wicket) | Same | kept |
| 34 | Release lock | The bowling hand on the sim's release point (x 0.6, the release height) | Same rule; the rig's paw reaches 2.18 m against the 2.2 m target (Grok's hand stopped at 1.96 m) | kept, more exact |
| 35 | Size and stance | 1.18x, so the hand reaches the release height | The rig at 1.45x with a leaping delivery, standing 0.39 m nearer so the paw meets the release point | changed (the Scout session's rig); kept (Nelson 2026-10-23) |
| 36 | Ball in the hand | The venue's ball in the bowling hand until the release | None | **lost, restored** on the rig's paw |
| 37 | Bowler colour | White rabbit (fielding side) | Tan | **lost, restored** |
| 38 | Bowler items and reactions | None | A signature item and a reaction to a wicket or a six | changed (cast items), for Nelson |
| 39 | Who bowls | Bowlers change every ball | Bowlers change each over (from the Daily Field of 2026-10-23) | changed (Nelson, 2026-10-22) |

### Camera framing of the bowler (main.js)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 40 | The five presets | behind 3/4, high 3/4, square leg, broadcast front-on, top-down (eye, target, field of view, hit pull-out) | Same values | kept |
| 41 | Camera target | Portrait pulls back (+9 m, +3.5 m up, +6 degrees); a hit pulls out by shot power | Same code | kept |
| 42 | Bowler in frame at the release | behind, high, top: the whole bowler; broadcast: the release paw (the body is cut at the bottom); square leg: no bowler rule | Same (tested at 4 screen shapes) | kept |
| 43 | Default camera and the list | behind; all five in Settings | Same | kept |

### Overlays over the bowler (main.js, src/ui)

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 44 | Protected corridor | No overlay on the pitch and the run-up (v26.2) | Same for the per-ball card, the nets chips and the lesson bar | kept |
| 45 | Per-ball card | Shrinks to a pill in the run-up, gone at the release | Same | kept |
| 46 | First match step card | Not in Grok | At the top, full width: on a 390 x 844 phone it covered the bowler's release (card bottom y 234-253, bowler top y 231) | **wrong, fixed**: clear of the corridor, the HUD and the controls; without its text when needed; waits when nothing fits |
| 47 | First match ghost hints | Not in Grok | Clear in the behind camera; the aim ring drew 24 copies of one point (main.js's projector returns one shared array) | **wrong, fixed**: a guard keeps the swipe off the bowler in any camera, and the ring is a ring again |
| 48 | Nets lesson cards | The lesson bar fits round the corridor; the feedback goes into the per-ball card | Same, measured clear on desktop and phones | kept |

### Other regressions found by the audit

| # | Rule | Original | Current | Status |
|---|---|---|---|---|
| 49 | The start of a match sets the attack, the helper, the Daily Field and the ranked flag | Not in Grok | `main.js:581`: a line comment swallowed the code (`40eb30e`). On main, a daily is not ranked and the bowling choice is ignored. Not live | **wrong, fixed** (high) |
| 50 | Pose viewer | Not in Grok | `app3d.js:310`: a comment swallowed the line that hides the old debug arrows | **wrong, fixed** |
| 51 | Grok's own swallowed line, physics | `sim.js:406`: `B.bounced = false` after a dead-bat push never runs | Same | **fixed** (Nelson 2026-10-23: no backward compatibility): a defensive edge can carry to a catcher. See PHYSICS.md |
| 52 | Grok's own swallowed line, release cam | `main.js:528`: the release-cam backdrop circle is never drawn | Same | **fixed** (2026-10-23) |

### Not in the original

- **Per batter hand.** The Grok build is right-handed only (FIELD_REF.md: "Right-handed batter only, bowling over the wicket"). No field, umpire or camera rule changes with the batter's hand.
- **Per bowler hand, over or round the wicket.** Every bowler is right-arm over. BOWLER_ANIM.md lists left-arm and round the wicket as known gaps ("they'd be a mirror flag").

## Nelson's answers (2026-10-23)

1. Headbands: the Grok rule was for the fielders only. The fielders wear no headband (and no visor, which reads as one from the stands); the bowlers keep their items.
2. The rig bowler's size and leap: keep.
3. The dead-bat bug: fix it, with no backward compatibility, and improve the physics and gameplay as much as possible. That work is in PHYSICS.md.
4. The non-striker: shorter (0.93x Scout).

## What changed on this branch

- `main.js`: the start line (rule 49); the corridor now comes from `src/ui/placement.js`; `cardSpot()` for the first match.
- `src/rig.js`: the Grok cast colours (rules 19, 24, 31, 37).
- `src/dress.js` (new): the keeper's gloves, the ball in the bowler's paw, the umpire's dress, all on the rig.
- `src/fielders.js`: the keeper's gloves; the keeper's stance and take clips (rules 16-18).
- `src/bowler.js`: the ball in the paw until the release (rule 36).
- `src/cast.js`: the umpire's dress and its format colours (rule 25).
- `src/ui/placement.js` (new): the corridor, the bowler's box at the release and the card spot, pure and under test.
- `src/ui/firstmatch.js`: the card placement and the ghost guard (rules 46, 47).
- `src/app3d.js`: exposes the placement module; the pose viewer line (rule 50).
- `placement.test.mjs` (new) and `placement.grok.json` (new, from `sixes/tools/grok_placement_golden.cjs`).

## How it was checked

- `node placement.test.mjs`: 261 checks. The field layouts, the cast spots, the bowler's timeline, the presets and the camera target rule against `placement.grok.json`; the bowler in frame and the card clear of the bowler and the corridor for every preset at 1280 x 720, 390 x 844, 844 x 390 and 768 x 1024; the clip for each action; the cast colours; a scan for line comments that swallow code. Run against main `d7cc226`, it fails 11 checks, one for each regression above.
- The gate: `test.js`, `progress.test.mjs`, `field.qa.cjs`, `core/conformance.js`, `tools/names-check.js`, `api/replay-test.js` and `core/progress-test.js` all pass.
- In the browser (headless Chrome): the Grok build and this branch side by side at the release with the same bowler; close-ups of the umpire, the keeper (before the ball and at the take) and the bowler; the first match's card at three moments of each delivery of every step on desktop, a portrait phone and a landscape phone, all clear; the nets lessons clear.
- Draw calls in a match: phone median 38 (the budget is 40), desktop 63.
