# Batting: Scout Sixes

How batting works today, what is measured, why it feels wrong, and the model that replaces it. Branch `batting-feel`, started 2026-10-30 from `main` 722795c.

Nelson's four complaints: shot variety is hard to produce; reading and responding in time is hard (fine for experts, it must work for beginners); shots feel delayed, as if the ball arrives and then the shot happens; the physics and the animation feel disconnected.

- Phase 1 (this branch): measure. Done. Tools in `tools/batting/`, numbers below.
- Phase 2 (this branch): design. Done, below. It needs the coordinator's and Nelson's decisions (the end of this file).
- Phase 3: build, after those decisions.

## Run the tools

```
node tools/batting/lab.mjs --balls 25 --fps 60,120 --json tools/batting/out/lab_median.json            # about 15 min
node tools/batting/lab.mjs --balls 25 --helpers Coach,Hints --skill first --json tools/batting/out/lab_first.json
node tools/batting/analyse.mjs tools/batting/out/lab_median.json                                           # the tables below
node tools/batting/reach.js --n 200 --json tools/batting/out/reach.json                                    # the shot reach, 10 s
node tools/batting/strip.mjs --out tools/batting/out/strip_drive                                          # frames at point, a sheet and a slow mp4
```

| File | What it does |
|---|---|
| `tools/batting/lab.mjs`, `labpage.mjs` | The game's own page (real `main.js`, `sim.js`, `app3d.bundle.js`) in a throwaway headless Chrome. `performance.now()` and `requestAnimationFrame` are replaced before the page loads, so each frame is exactly 16.7 ms (60 Hz) or 8.3 ms (120 Hz) of page time. A bot batter touches down at the release, rests, then flicks: a minimum-jerk thumb stroke (speed 0 at its start) sampled by a 120 Hz digitiser at 60 Hz and 240 Hz at 120 Hz, delivered once per frame as one pointermove with its coalesced samples and their own time stamps (as `core/mm-studios-input.js` reads a phone). The bot plans its flick so the sim's swing starts when its timing level says (the difficulty harness players), and learns the game's delay over the balls, as a player does. It records every frame: the sim tick and rate, the swing, the hit, the clip and its time, the drawn bat's sweet spot and the drawn ball |
| `tools/batting/analyse.mjs` | The gaps per ball, from the lab's JSON |
| `tools/batting/reach.js` | Every flick direction through the game's own reader (`shotinput.js reactFlick`) on a real touch stream (`tools/touch-sim.js`), and the shots the difficulty harness players and a fresh player make against the real sim |
| `tools/batting/strip.mjs` | Every frame of one flick from a fixed camera at point, labelled with the finger's time, the sim tick and the clip time; a contact sheet and a slow mp4 |
| `sixes/prototype/src/app3d.js` `window.__batLab` | The lab's read of the drawn bat's sweet spot and the drawn ball (a debug hook, like `__batGap`). The bundle is rebuilt |
| `sixes/prototype/main.js` `__sixesEnv.dragToWorld` | So the lab can flick for the camera on show (a debug export) |

What the lab does not model: the phone's own touch-to-screen latency (35 to 140 ms, MECHANICS.md), which adds to every gap below on a real device. The bot's flick (140 px, 85 ms, from rest) and its timing levels are assumptions, as in DIFFICULTY.md.

## Phase 1: what the code does (each point of the brief checked)

| The brief said | Checked | Where |
|---|---|---|
| The stance is chosen before the ball and the bat lifts only from 0.15 s before the release; nothing reads the ball | Mostly true. The backlift is the `cover_drive` clip's opening from 0.15 s before the release, whatever the ball. There is no trigger movement and no step to the pitch before the swing input. One correction: the head does track the ball in flight until the swing (`look` on the rig), then the stroke clip carries its own head | `app3d.js` updateBatter (backlift branch, `look`) |
| A flick registers at 450 px/s over 32 ms | True (`C.react.vTrig` 450, `velMs` 32, read over at least `spanMs` 12). Measured: 37 ms (60 Hz) and 30 ms (120 Hz) from the finger's first movement | `config.js` react, `shotinput.js` reactFlick |
| Fixed swing time 0.16 s (flick) or 0.18 to 0.36 s (drag); a late flick is back-dated up to 60 ms; the drawn stroke starts at the input tick | True. Measured back-dating 33 to 38 ms (median); the sim's swing then starts 2 ms before the finger moves (median), so back-dating does its job for the sim. The drawn stroke starts on the frame of the registration | `sim.js` swingTime, swingStart; `main.js` frame (`p.ev.back`) |
| Contact is a plane check by weight, not a collision | True. `tryContact` fires when the ball crosses a plane 0.5 to 1.3 m in front of the stumps (`planeDist`); bat speed is a gaussian of the timing error; middle, edge and height come from the ball's position on that plane against a fixed bat line. A real impulse collision (`collide`) runs after, with a face built from the timing error | `sim.js` tryContact, planeDist, faceDir |
| The renderer puts the clip's contact frame on the sim's hit tick, squeezes the downswing (minimum 0.05 s), and the bat arrives after the ball has turned; a warp pulls the bat onto the ball | The mechanism is right, the sign is mostly wrong. The clip's clock runs from the back-dated swing start (`el` from `swingStart`), but the time to contact is measured from the applied tick (`dc` from `sw.tick`). So the drawn contact frame lands `back` ticks (about 35 ms) before the sim's contact on most hits, and at the sim's hit frame the bat is already in its follow-through. Only very late swings (the Coach helper lets a swing 160 to 220 ms late connect) put the drawn bat after the ball. The warp only moves the clip's contact point near the contact frame (a weight that falls to 0 by 0.25 s); it does not hold the bat on the ball | `app3d.js` updateBatter (`dc`, `el`); `assets/scout/runtime/scout_rig.js` warp |
| 13 clips from the footwork before the ball plus the drag direction | True: 15 sim strokes map to 13 clips (`scoop` plays `glance`, `fcut` plays `cut`). With the React flick the footwork comes from the flick itself (`hx` +0.6 up the screen, -0.7 across or down), and the line (`hz`) is always 0 | `app3d.js` STROKE_CLIP; `shotinput.js` reactFlick |

Found as well (not in the brief):

1. **The bowled slow motion starts before the contact.** `main.js bowledSlow` eases the sim to 0.2x when a ball on its way to the stumps is within 3.2 m of them, and the contact plane is 0.5 to 1.3 m in front of them. So on 34 percent of balls the ball slows to a fifth of its pace just before the bat meets it (trundler 60 percent, off-spin 42, quick 19, express 16). The player times a flick against a ball that suddenly slows. This is the most direct cause of "the ball arrives, then the shot happens".
2. **The hit-stop.** At a middled contact the sim runs at 0.06x for 12 to 40 ms (`contactFeel`); the ball turns on screen 25 to 33 ms after the hit frame. Bat and ball both stop, so it reads as a pause at the contact.
3. **The drawn downswing is 2 to 4 times the clip's pace.** The clips' own downswings are 0.2 to 0.4 s; the drawn downswing (bat fast to contact frame) is 83 ms (60 Hz) and 92 ms (120 Hz) at the median. The bat snaps through in the last few frames.
4. **React has no line.** The flick always sets `hz` 0, so a pad shuffle before the flick is undone at the swing. "Miss (line)" is the largest reason a player misses (below).
5. **A medium flick up the screen is a block.** Under 750 px/s up the screen is a forward block. A medium flick (120 px in 110 ms) gives a block at 0 to 10 and 20 to 30 degrees and a drive between them.
6. **Lofted shots need 2,300 px/s.** In play 1 to 1.6 percent of flicks are lofted, for every player.

## Phase 1: the time line of a flick (lab)

1,200 real deliveries in the game's own page: trundler (club medium, 30 m/s), quick (37 m/s), express (42 m/s) and off-spin (23.5 m/s), at Coach, Hints, Light and Off, at 60 and 120 Hz; a median player (800 balls) and a first-go player at Coach and Hints (400 balls). Release to the contact plane: trundler 0.67 s, quick 0.55 s, express 0.48 s, off-spin 0.89 s (medians).

Median player, balls without the bowled slow motion (a sim tick is 1:1 with page time there), ms, p10 / median / p90:

| Gap | 60 Hz | 120 Hz |
|---|---|---|
| Finger moves to flick registered | 26 / 37 / 50 | 23 / 30 / 41 |
| Finger moves to sim swing start (after back-dating) | -8 / -2 / 3 | -5 / -2 / 2 |
| Flick registered to sim swing start (the back-dating) | -46 / -38 / -29 | -37 / -33 / -25 |
| Sim swing start to sim contact | 96 / 142 / 188 | 104 / 142 / 204 |
| Flick registered to stroke clip on screen | 0 / 0 / 0 | 0 / 0 / 0 |
| Finger moves to drawn bat moving fast (over 2.5 m/s) | 26 / 37 / 50 | 23 / 31 / 41 |
| Drawn downswing (bat fast to the clip's contact frame) | 33 / 83 / 133 | 42 / 92 / 150 |
| Sim contact frame to drawn contact frame | -33 / -17 / 0 | -25 / -17 / -17 |
| Sim contact to drawn contact, between frames | -29 / -21 / -12 | -29 / -25 / -17 |
| Sim contact frame to the ball turning on screen | 17 / 33 / 367 | 17 / 25 / 342 |
| Finger moves to the ball turning on screen | 122 / 180 / 497 | 126 / 175 / 481 |

(The p90 of the ball's turn is the edges and blocks, which turn less than the 25 degrees the lab looks for.)

Where the drawn bat is when the sim hits the ball:

| | Median player | First-go player |
|---|---|---|
| Drawn contact frame before the sim contact by a frame or more | 89 % (60 Hz), 98 % (120 Hz) | 85 %, 89 % |
| Drawn contact frame after the sim contact by more than 2 frames | 1 %, 1 % | 3 %, 8 % |
| Drawn contact after the ball has already turned on screen | 0 %, 0 % | 1 %, 5 % |
| Drawn sweet spot to the drawn ball on the sim's hit frame (m), median / p90 | 0.67 / 1.17 | 0.67 / 1.40 |
| Drawn sweet spot to the drawn ball on the drawn contact frame (m), median / p90 | 0.30 / 0.79 | 0.36 / 0.95 |

So on the frame where the ball is shown at the contact point and starts to turn, the drawn bat is two-thirds of a metre away: on most balls already past it in the follow-through, on a late swing still above it. A ball at 37 m/s moves 0.62 m in one 60 Hz frame, so the bat and ball can only meet on screen if the bat is the sim's bat on the contact frame.

The bowled slow motion: on 34 percent of balls (median player) the ball eases to 0.2x in its last 3.2 m before the stumps, before the contact. On those balls the drawn contact comes more than 2 frames after the sim contact on 2 percent; the worst case is a late Coach swing to a slow off-spinner (the drawn contact 33 to 50 ms after the ball turned).

By bowler and helper (median player, 60 Hz): bat on ball, and the sim contact frame to the drawn contact frame (median):

| Bowler | Coach | Hints | Light | Off |
|---|---|---|---|---|
| trundler | 96 %, -50 ms | 84 %, -67 ms | 88 %, -67 ms | 88 %, -33 ms |
| quick | 80 %, -17 ms | 100 %, -17 ms | 80 %, -17 ms | 88 %, -17 ms |
| express | 92 %, -17 ms | 92 %, -17 ms | 96 %, -17 ms | 84 %, -17 ms |
| off-spin | 60 %, -17 ms | 80 %, -33 ms | 76 %, -17 ms | 76 %, -17 ms |

Pictures (in `tools/batting/out/`, and copied to the shared notes folder `batting-feel/`): `strip_drive/sheet_*.png` and `slow_*.mp4`, a median player's on drive off the quick, seen from point, every frame from 140 ms before the finger moves (the clip passes its contact frame at tick 437, the sim hits at tick 443 with the bat 0.5 m past the ball); `strip_late/`, a first-go player's late straight drive to the off-spinner at Coach, seen from in front of point: the slow motion runs the ball in at one tick a frame from tick 507; the swing starts at tick 527; the sim hits at tick 532 with the clip at 0.683 of its 0.833 contact frame (the bat still high, the ball already turning at the pads); the drawn contact frame comes after the hit.

## Phase 1: the shots players reach (reach.js)

Every flick direction through the real reader (degrees on the screen, 0 = up, 90 = right; F front foot, B back foot):

| Flick | What it plays |
|---|---|
| Fast (180 px in 75 ms) | -180 to -155 back-foot block; -150 to -110 hook; -105 to -80 pull; -65 to -45 flick; -40 to -10 on drive (lofted at -35); -5 straight drive, lofted; 0 to 15 straight drive; 20 to 75 cover drive; 80 to 105 cut; 110 to 150 late cut; 155 to 175 back-foot block |
| Medium (120 px in 110 ms) | the same, but a forward block at -30, -15 to -10, 0 to 10 and 20 to 30 (under 750 px/s up the screen is a block) |
| Gentle (60 px in 140 ms) | holes where nothing registers (-180, -155, -120, -110, -95, -80, -70 to -60, -40, -10, 0 to 10, 40, 60, 75, 110, 135, 145), blocks up and down |

Never reachable with the React flick: the back-foot punch (a back-foot flick must go across or down the screen), the leg glance and the scoop (they need the feet right across, and React sets the line to 0), the off-side slog (feet backed away), the sweep (no such stroke in the sim), the forward cut (rare), a lofted cover drive or lofted pull or hook on purpose, the upper cut, and the leave (only a two-finger tap).

In play (trundler, quick, express, off-spin and leg-spin, 1,000 balls each line; the stroke is what the sim names):

| Player and helper | Bat on ball | Middled | Edged | In the air (launch over 10 deg) | Lofted flicks | Strokes seen | Top stroke | Why the rest missed |
|---|---|---|---|---|---|---|---|---|
| Fresh player, Coach | 38 % | 20 % | 9 % | 11 % | 1.6 % | 13 | cover drive 9 % (missed 59 %) | line 33 %, over the bat 10 %, plane passed before the swing 10 %, too late to block 5 % |
| First go, Coach | 63 % | 33 % | 10 % | 17 % | 1.5 % | 14 | cover drive 15 % | line 16 %, plane passed 9 %, over 5 %, too late to block 5 % |
| First go, Hints | 62 % | 28 % | 11 % | 16 % | 1.5 % | 14 | cover drive 14 % | as Coach |
| Median, Hints | 81 % | 55 % | 11 % | 20 % | 1.1 % | 13 | straight drive 23 % | line 10 %, too late to block 4 %, over 4 % |
| Expert, Hints | 89 % | 71 % | 8 % | 26 % | 1.2 % | 12 | straight drive 29 % | line 7 %, over 3 % |
| Median, Off | 79 % | 33 % | 25 % | 17 % | 1.1 % | 13 | straight drive | line 11 %, too late to block 4 % |
| Expert, Off | 88 % | 58 % | 21 % | 24 % | 1.2 % | 12 | straight drive | line 8 %, over 3 % |

The strokes in play are mostly three drives. A median player plays a straight, cover or on drive on 47 percent of balls and a cut, pull, hook or flick on 12 percent; lofted shots are under 1 percent. Coach does not help a fresh player: the misses are the line, which no helper touches, and the plane passing before a late swing.

## Phase 1: the causes, confirmed

1. **"The ball arrives, then the shot happens."** Three things together. (a) The bowled slow motion slows a third of all balls to 0.2x just before the bat. (b) The drawn bat moves only after the flick is registered (37 ms at 60 Hz) and then snaps through the downswing in 83 ms, so all the visible stroke is crowded into the last few frames before the ball. (c) The hit-stop pauses bat and ball together at the contact. Real batting is the other way round: the batter is moving before the release (trigger), commits the feet at about the bounce, and the downswing is a visible 0.2 s or more.
2. **"The physics and the animation feel disconnected."** On the frame where the ball is shown at the contact point, the drawn bat's sweet spot is 0.67 m from it (median). The drawn bat is a clip timed to the input, the sim's bat is a plane and a gaussian, and they are joined by a retime with an off-by-the-back-dating error and a short warp.
3. **"Reading and responding in time is hard" for beginners.** A beginner's misses are the line (React has none), late swings past the plane, and blocks read late. Coach widens the timing window and the middle but does not move the feet or the line, and lets very late swings connect (which draws the bat after the ball).
4. **"Shot variety is hard to produce."** The flick picks the foot from the screen angle, never the line, and lofts only above 2,300 px/s, so 6 of the 15 sim strokes cannot be reached and three drives are half of all balls.

## Phase 2: the batting model

The principle: the batter in the sim is a body with a bat that moves through time, all the time. The sim reads the ball the way a batter does, moves the feet, lifts and swings the bat along a real path, and the ball hits that bat. The player chooses the intent early and owns the timing; the helper fills in what a beginner cannot yet do. The renderer draws the sim's batter on every frame.

### A. A continuous batter

| Phase | Real cricket | The model | Who does it |
|---|---|---|---|
| Trigger | A small move back-and-across or a forward press just before the release; the backlift starts well before (0.8 to 1.0 s before the release in one filmed study) | At the release a trigger (a 0.1 to 0.15 m press, by bowler type) and the backlift rising to its top by the bounce | Automatic, every helper |
| Eyes and head | The head goes still and onto the line of the ball | The head tracks the ball and moves over its line as the feet move (render; the line comes from the sim's read) | Automatic |
| Read | About 200 ms of reaction (REFERENCES.md item 19) | The sim reads the length and the line at release + a read delay (by helper: 120 to 200 ms) from the delivery itself, with an error that falls the longer the batter watches (the difficulty bot's model, made part of the sim) | Sim |
| Footwork | Front foot down or back-and-across, done at about the bounce | The feet move to the read: front or back by length, across to the line, at human speeds (stride 0.5 to 0.7 m in 0.2 to 0.3 s). The player's intent or the pad can override it | Automatic at Coach and Hints, partial at Light, the player's at Off |
| Ready | Bat at the top, weight transferring | The bat waits at the top until the swing; the body holds the stance the footwork reached | Sim |

All of this is sim state (it moves the bat line and the contact geometry), computed each tick from the delivery, the helper and the logged inputs. It stays deterministic and the server replays it.

### B. A bat with a real path through time

Options:

| | What | Good | Bad |
|---|---|---|---|
| B1 (recommended) | Bake each stroke clip's bat (handle, toe, face normal) at fine steps into a data file the sim and the renderer share. The sim's bat pose each tick = the footwork's root transform x the clip's bat at the sim's clip time. The sim tests the ball against the moving blade (a swept test inside each 4.2 ms tick). The renderer plays the same clip at the same clip time from the same root: the drawn bat is the sim's bat | Middles, toe, splice, inside and outside edges, top and bottom edges, lofted and skied shots all come from where the ball meets the blade and how the blade is moving and tilted. No warp needed for the bat | The biggest change; every stroke needs a good clip; a data file joins the replay set |
| B2 | Analytic swing arcs per stroke (a few parameters each) in the sim; the renderer puts the bat on the arc by hand IK and lets the body follow the clip | Small data, easy to tune | The body and the bat can disagree; IK on fast swings tends to pop |
| B3 | Keep the plane; make the renderer exact: the clip's clock and the contact on the same tick, no slow motion before the contact | Small, render only, replay-safe, can ship first | Edges and middles stay a gaussian on a plane; the bat is still not the thing the ball hits |

Recommendation: B1, with the B3 fixes shipped first as a small render-only step (3a below), because they remove most of the measured disconnect within days.

How contact works in B1:

- The ball is a sphere (radius `ballR`); the blade is a box 0.108 m wide, 0.56 m long, 0.04 to 0.06 m deep (by bat kit), with rounded edges. Each tick the sim finds the first moment in the tick when the ball meets the moving blade (both move less than 0.2 m a tick).
- Where on the blade: along (toe to splice) gives the restitution and the effective mass (the existing `collide()` already models both); across (middle to edge) gives a thin or thick edge; above or below the middle on a horizontal bat gives top and bottom edges.
- The face normal and the bat's velocity at the impact point come from the path itself. Early: the face has closed and the bat is past its fastest point (the ball goes squarer and slower, or into the leg side). Late: the face is still open and the bat is coming (finer, an outside edge). Under the ball with the bat rising: skied. Over the ball with the face closed: into the ground.
- Lofted: the intent picks a stroke variant whose path rises through the contact and whose face is tilted back (a separate baked path, or the same path with a lift term). Along the ground: the path is level and the face is over the ball.
- The helper widens the blade's middle (the restitution fall-off), corrects the face toward the intent (as `assist.face` does now) and, at Coach, nudges the bat line toward the ball. It never moves the contact off the blade.

### C. Input: intent early, timing from the player

Options:

| | Gesture | Good | Bad |
|---|---|---|---|
| C1 (recommended) | One thumb. Touch = ready. Slide = aim: direction picks where the ball goes; a short slide is a block, past a ring is lofted. The batter shows the intent at once (the shape of the backlift). Lift = swing (read on the frame of the lift, no speed threshold). A flick is the same gesture done fast: it commits at the lift or at a lower speed threshold, whichever is first. No touch = leave | Keeps "draw to prepare, flick to react", which Nelson already knows. The commit is a discrete event, so the bat moves on the next frame. Variety: 8 directions x attack, block or loft, with the foot and the line from the read | The player must lift at the right time, not start the motion; the first match must teach "lift to swing" |
| C2 | Keep the React flick as it is; add the read, the footwork and a timing helper | Smallest change to input | 30 to 37 ms from the finger to the commit stays; a back-dated sim bat shows up already 35 ms into its swing |
| C3 | Two thumbs: the left pad for the feet, the right for the shot | Full control for experts | Too much for a phone and a beginner; the pad is already little used |

The timing, by helper: the swing starts at the commit tick, and the helper pulls it toward the ideal tick (the one that puts the middle of the blade on the ball): an early commit holds the bat at the top a little longer (a batter waiting), a late one swings a little faster. At Coach the swing starts itself at the ideal tick once an intent is set, and a player who sets no intent gets the stroke a batter would play to that ball (block a good length on the stumps, leave wide outside off, drive full, pull short).

### D. The shot set

The stroke = the direction of the slide x what the ball is (the read: full, good length, short; on the body, straight, wide) x attack, block or loft. The foot and the line come from the read, unless the player overrides them.

| Direction | Full | Good length | Short | Lofted (past the ring) |
|---|---|---|---|---|
| Up (straight) | straight drive | forward defence pushed straight, or straight drive if attacking | back-foot drive | lofted straight drive |
| Up-right (cover) | cover drive (off drive if on the stumps) | cover drive | back-foot punch through cover | lofted cover drive |
| Right (point) | square drive | square drive / punch | cut | upper cut (short), lofted square drive (full) |
| Down-right (third man) | late dab (glide) | late cut | late cut | upper cut over the slips |
| Up-left (mid-on) | on drive | on drive | pull in front of square | lofted on drive |
| Left (midwicket) | flick off the pads; sweep to a full spinner outside leg | flick | pull | slog sweep (spin), pull in the air (pace) |
| Down-left (fine leg) | leg glance; fine sweep to spin | glance | hook | hook in the air, paddle or scoop |
| Down (keeper) | (lift with no slide) block | block | back-foot defence | ramp over the keeper (Off only) |
| No touch | leave | leave | leave, or sway under a bouncer | |

Clips needed from the Scout model session (asked in phase 3): off drive, square drive, sweep, slog sweep, upper cut, late dab, back-foot drive, the lofted finishes for the drives, a trigger press and back-and-across, front and back stride poses the feet can blend, a sway. Today's 13 clips cover the rest.

### E. The helpers

| | Coach | Hints | Light | Off |
|---|---|---|---|---|
| Read delay | 120 ms, exact | 150 ms, small error | 180 ms, the bot's error | 200 ms, the bot's error (Off: the player's feet) |
| Footwork | automatic, length and line | automatic, length and line; the player can override | automatic length; line from the slide's direction | trigger only; feet from the player |
| Timing | the swing starts itself at the ideal tick (a commit is optional) | 60 % of the error pulled toward ideal within plus or minus 120 ms | 25 % within plus or minus 80 ms | none |
| Face toward the intent | 0.8 | 0.5 | 0.25 | 0 |
| Middle (restitution fall-off) | x 1.6 | x 1.3 | x 1.1 | x 1.0 |
| A stroke for no input | yes, the batter's choice for that ball | no | no | no |
| Preview | arrow and stroke name | arrow and name | name | none |

Targets, measured with the difficulty harness and the batting lab (DIFFICULTY.md style; "now" is phase 1):

| Check | Target | Now |
|---|---|---|
| BX1 A fresh player at Coach: bat on ball | at least 85 % | 38 % |
| BX2 A first-go player at Coach: middled | at least 50 % | 33 % |
| BX3 A median player at Hints: bat on ball, middled | at least 85 %, 55 to 65 % | 81 %, 55 % |
| BX4 An expert at Off: middled, edged | 45 to 60 %, 8 to 15 % | 58 %, 21 % |
| BX5 A median player at Hints, 100 balls: strokes seen, top stroke share, lofted share of attacking strokes | at least 10, at most 30 %, 5 to 15 % | 13, 23 %, under 1 % |
| BX6 Every reachable stroke in the table above, played by the reach bot on purpose | 100 % of cells | 9 of 15 sim strokes |
| BX7 Finger commit to the drawn bat moving | at most one frame (17 ms at 60 Hz) | 37 ms |
| BX8 Drawn sweet spot to the ball on the sim's contact tick | at most 0.05 m (the same bat) | 0.67 m median |
| BX9 The ball turns on screen | on the contact frame or the next | 25 to 33 ms after, bat elsewhere |
| BX10 The drawn downswing | at least 150 ms, at the clip's own pace or slower | 83 to 92 ms |
| BX11 Slow motion before the contact | never | 34 % of balls |
| The Daily curves SX3, SX4, SX5, SX6 (DIFFICULTY.md) | unchanged targets, all pass | pass |

### How it plays (Nelson 2026-10-30: "how will this new model play?")

Realism is only worth it if each ball is a better decision for the player. The model gives each ball three choices, in the order a real batter makes them, and each choice has a visible result.

One ball, from the player's thumb:

1. **The run-up.** The thumb goes down: Scout is ready. The player can slide now to set a plan (for example "cover, along the ground"), or wait. The field is on screen, so the plan can aim at a gap.
2. **The release and the read.** Scout triggers and watches. The length and line show in his feet: he goes forward to a full ball and back to a short one (on his own at Coach and Hints). The player sees the read happen and can change the plan by sliding again: a short ball can turn the cover drive into a cut or a pull.
3. **The lift.** The player lifts the thumb when the ball is in the slot. The bat comes down on a real path; the ball meets it where it meets it. A middled drive cracks off the face; a late lift on an outside edge flies to the slips; an early lift on a pull goes square and in the air.
4. **The result.** What the player sees is what happened: no bat that misses the ball on screen and still scores, and no slow-down before the bat.

What makes it a better game than today:

| Today | The new model |
|---|---|
| One gesture does three jobs at once (where, which foot, when), in 0.2 s against pace | The plan can be made early and changed late; the lift is the only thing that must be quick. At express pace the player has the whole flight (0.48 s) to read and slide, and one moment to lift |
| Three drives are half of all shots; the field barely matters | Eight directions, along the ground or in the air, by length: picking the gap is a choice every ball, and the field placement (fieldplan.js) becomes part of the puzzle |
| Lofted shots happen by accident (1 percent) | Lofted is a deliberate risk: past the ring. Over the field for six, or caught in the deep. The risk is visible before the lift |
| Edges come from a dice roll at a plane | Edges come from a late or early lift on a ball that moved: the player sees why (the bat was still open, the ball seamed away) and can learn from it |
| A beginner misses on the line, and Coach cannot help | Scout moves to the line himself at Coach and Hints. A beginner's first job is only "where", then "when" |
| The feel is a delay, then a snap | Scout is always moving: trigger, stride, backlift, swing. The bat starts on the frame of the lift |

The skill ladder (the same gesture at every level; the helper hands over one job at a time):

| Level | The player does | The game does | The skill being learned |
|---|---|---|---|
| Coach | where (slide) | the feet, the line, the timing (the swing starts itself), a sensible stroke if there is no slide | reading the ball and picking the gap |
| Hints (the Daily) | where, when (lift) | the feet and the line; pulls a timing error part of the way | timing the lift |
| Light | where, when, the line | the length (front or back) | getting in line, picking the length |
| Off | everything | the trigger only | all of it; the sim's physics decides |

How it could go wrong for play, and the checks for it (phase 3, with the targets above):

- Too easy at Coach: if the swing starts itself, the player may feel passive. Check: the Coach player still chooses the direction every ball, and the result changes with it (BX5 at Coach too: at least 8 strokes seen).
- The lift is harder to time than the flick against pace. Check: the timing spread of the difficulty bots on the lift, and one playtest on a phone against the express quick before the curves are tuned; if it is worse, keep the flick commit (a fast slide commits at its speed, C1) as the default against pace.
- Too many choices for a new player. Check: the first match teaches slide, then lift, one at a time (firstmatch.js steps), and the Coach default stroke covers a player who does nothing.
- Experts lose the late flick they like. The flick still commits at Off; a slide can be changed up to the lift.

### F. Ranked replays and the server check

- The new model is a sim change: a new dated sim version. Logs of the old sim drop, as before (Nelson: no old logs kept, 2026-10-23 and 24).
- What is logged: the intent events (direction, block or loft, set and changed), the commit (its tick, stamped as X5 stamps a swing), and any footwork override. The read, the footwork, the trigger, the timing pull and the default stroke are computed in the sim from the delivery and the helper, so the log stays as small as today's.
- The baked bat paths (`sixes/prototype/batpaths.js`, data only, about 50 KB) join `config.js`, `sim.js` and `replay.js` in the server's replay set (`api/_lib/replay/`). A test checks that the baked sweet spot at each clip's contact frame equals the clip's own contact point.
- Determinism: the bat pose is a table lookup and linear interpolation plus the same arithmetic the sim already does; no new kind of maths. `api/replay-test.js` gets a batting fixture with each stroke family.
- Server cost: a swept blade test only while the ball is within 2 m of the bat, a few hundred ticks per ball. Small.

### G. Phase 3 plan (after the decisions)

1. 3a, render only, replay-safe (a day): the clip's clock and the time to contact from the same tick; no bowled slow motion until the ball is past the bat; the drawn downswing never faster than 1.5x the clip. Lab before and after.
2. Bake the bat paths from `scout_clips_cricket.glb` (tool and test).
3. The sim: the batter's state (trigger, read, footwork, backlift, swing schedule), `batPose(S, tick)` shared with the renderer, the swept contact, the outcome from the impact point. Keep `collide()`.
4. The renderer: the clip at the sim's clip time and the sim's root; the bat warp off.
5. The input (C1), the helpers (E), the default stroke.
6. The new clips from the Scout model session, wired as they land.
7. The bots (difficulty harness, `qa_tiers`, `qa_exec`, `qa_react`, `react.test`), the curves, the lock, placement, camera and fuzz tests; `DIFFICULTY.md` and this file.

## Phase 3a: built (render and presentation only, replay-safe)

Nelson's decisions (2026-10-30, through the coordinator): all seven as recommended. 3a is two commits, so they can merge early:

- `a4e395c` `app3d.js` updateBatter: the stroke clip's clock and its time to contact both run from the tick the swing was applied; no 0.05 s floor. Bundle rebuilt.
- `aa54d34` `main.js` bowledSlow: the slow motion starts only once the ball has crossed the contact plane (it has beaten the bat).

Measured with the lab (median player, trundler, quick, express and off-spin at Coach, Hints and Off, 15 balls each, 60 and 120 Hz; 360 balls each side; the branch rebased on main f762b8a):

| | Before | After |
|---|---|---|
| Drawn contact frame on the sim's hit frame | 3 % (97 % a frame or more early) | 100 % (60 and 120 Hz) |
| Sim contact to drawn contact, between frames, median | -25 ms | +4 ms |
| Drawn sweet spot to the ball on the hit frame, median / p90 | 0.69 / 1.28 m | 0.35 / 0.56 m |
| Balls slowed before the contact | 35 % | 1 % |
| Drawn downswing, median (60 / 120 Hz) | 83 / 83 ms | 100 / 108 ms |
| Finger to flick registered (unchanged: input) | 37 / 30 ms | 36 / 31 ms |

Not reached in 3a, and why:

- The drawn downswing is still 1.8 to 3x the clip's pace (target at most 1.5x). With the swing 0.16 s after a flick that registers 37 ms late, the clip's 0.3 s downswing has about 0.1 s; only a swing that starts earlier (3b: the plan before the commit, the commit on the lift) gives it more. Slowing it here would take the contact frame off the hit frame again.
- The sweet spot is still 0.35 m from the ball at the contact: the root's step to the ball is capped (0.45 m at 3.5 m/s, against jumps) and the arms' warp at 0.45 m, and the React flick never moves the feet to the line. 3b fixes this at the source: the feet go to the line before the swing and the sim's bat is the drawn bat.

Tests run: `tools/mechanics/sixes/actors.mjs --check` (150 s) PASS; the lab before and after. No sim file changed.

## Phase 3b: the full model, built (sim v32 batting; ranked replays of the old sim drop)

What is on the branch:

| File | What |
|---|---|
| `sixes/prototype/batpaths.js` (new, 177 KB, baked) | The bat of every stroke clip, the stance and the leave, per 1/120 s of clip time, as the game's rig poses it (`tools/batting/bake.mjs`, `window.__batBake` in `src/app3d.js`). The sim and the server replay read it; `index.html`, `sixes/tools/make_dist_share.sh` and `tools/build_site.sh` (the replay set) carry it |
| `sixes/prototype/sim.js` "v32 batting" | The batter: trigger, read, feet, backlift, swing schedule, the hands, the swept contact, the response; `batState` for the renderer, `idealCommit` for the bots, `b2Stroke` (the shot table). Model 1 (the contact plane) stays as the fallback: `C.batting.model = 1`, or a page without `batpaths.js` |
| `sixes/prototype/config.js` `batting` | Every number of the model, with its meaning |
| `sixes/prototype/src/app3d.js` updateBatter | Draws the sim's batter: the sim's clip at the sim's clip time, at the sim's root, the paws moved by the sim's hands (the rig's warp with the same weight) |
| `sixes/prototype/main.js` | Input C1: a slide sends the plan (`intent`: direction, along the ground or lofted past the ring); a lift is the swing; a lift with no slide or a short slide is a block; a flick still commits at once. The timing ring reads the sim's ideal tick. The stroke name shown is the one the batter will play. The first match and the Nets lessons stay on model 1 (they teach its controls) |
| `sixes/prototype/batting.test.js` (new) | 27 checks of the shipped model: determinism and the replay of the logged events, bat on ball and middles per helper, the timing, edges, lofted, every direction of the shot table, Coach with no input, the leave, blocks, the contact output, `batState` |
| `test.js`, `react.test.js`, `src/tutorial.test.js` | Pinned to model 1 (their subject is the model 1 contact plane and the lessons that teach it) |
| `tools/difficulty/sixes.js` | The bots plan once they have read the ball and lift at the ideal tick plus their timing error |

How it differs from the phase 2 plan, and why:

- **The clips' bats are not physical.** Baked, the clips' bat faces at their contact frames point up (the face normal's height 0.6 to 0.8 for the drives and the cut), and the sweet spot moves at 0.2 to 7.6 m/s at contact, often sideways (the flick 0.2 m/s, the on drive backward). Scout's short arms hold the bat flat. So the sim takes from the clip what the screen shows: where the bat is at each moment (the sweet spot's path) and how it turns. The blade it presents is the stroke's own (the face toward the aim and the launch, the toe down for a vertical bat and across for the cut, pull, hook and sweep), turned as the clip's bat turns from its contact frame. The drawn bat is in the same place as the sim's; its angle on screen is still the clip's. New clips with real bat faces (section D) would close that gap.
- **The contact test.** A box test and a face-plane test both met the blade edge first, because the clips' sweet spots do not lead with the face (85 percent inside edges). The ball now meets the bat where it reaches the bat's own plane across its flight, which moves with the bat; where it passes that plane, along and across the blade, is where it meets the blade.
- **The hands.** They move the bat across and up or down to the line of the ball as the batter read it, at the bat's own distance from the stumps, within reach; never along the line (the timing stays the player's).
- **The read.** The batter does not see the seam coming (except at Coach; part of it at Off) and sees part of the turn (the wrist). 0.2 s after the bounce he looks again, if there is time (spin, yes; pace, rarely). Seam movement off the pitch is where edges come from.
- **Off still lines up.** At Off the feet go to the line too (with the largest read error), and the flick's foot (up the screen front, across or down back) is the player's. With the line left to the player, an expert batted out 31 percent of Off Dailies (target 65).
- **The player's own timing.** The helper pulls a late or early lift toward the moment, but the error still shows in the shot: late opens the face (finer, the off side), early closes it, and both cost pace (`sigmaUser`), less with more help.

Placeholder clips until the Scout model session's arrive: square drive = `cover_drive`; back-foot drive and square punch = `bpunch`; sweep and fine sweep = `glance`; slog sweep = `slog`; dab = `latecut`; upper cut = `cut`; off drive = `cover_drive`; lofted strokes play their ground clip.

### Measured (phase 3b)

The lab (median player, trundler, quick, express, off-spin at Coach, Hints and Off, 15 balls each, 60 and 120 Hz; 360 balls a gesture):

| | Phase 1 (React flick, model 1) | After 3a | 3b, flick | 3b, slide and lift (C1) |
|---|---|---|---|---|
| Finger to the drawn bat moving fast, median (60 / 120 Hz) | 37 / 31 ms | 36 / 31 ms | 40 / 33 ms | 9 / 5 ms |
| Drawn downswing, median | 83 ms | 100 ms | 183 ms | 183 ms |
| Drawn sweet spot to the ball on the contact frame, median / p90 | 0.69 / 1.28 m | 0.35 / 0.56 m | 0.07 / 0.23 m | 0.06 / 0.18 m |
| Drawn sweet spot to the sim's sweet spot on the contact frame, median / p90 | (no sim bat) | (no sim bat) | 0.05 / 0.09 m | 0.05 / 0.10 m |
| Balls slowed before the contact | 35 % | 1 % | 0 % | 0 % |

(3b's slow motion share in the lab, 7 to 9 percent, is balls that beat the bat: the slow motion starts after the miss, as decided.)

The shot reach (`tools/batting/reach.js`, 1,000 balls a line, 5 bowlers; the bots plan after their read and lift with their timing error):

| Player, helper | Bat on ball (phase 1 / 3b) | Middled | Edged | Strokes seen | Lofted plans |
|---|---|---|---|---|---|
| Fresh player, Coach | 38 % / 87 % | 20 % / 82 % | 9 % / 2 % | 13 / 26 | 2 % / 6 % |
| First go, Coach | 63 % / 90 % | 33 % / 87 % | 10 % / 2 % | 14 / 20 | 2 % / 14 % |
| First go, Hints | 62 % / 72 % | 28 % / 58 % | 11 % / 5 % | 14 / 21 | |
| Median, Hints | 81 % / 90 % | 55 % / 77 % | 11 % / 5 % | 13 / 17 | 1 % / 14 % |
| Median, Off | 79 % / 61 % | 33 % / 32 % | 25 % / 14 % | 13 / 18 | |
| Expert, Off | 88 % / 86 % | 58 % / 55 % | 21 % / 16 % | 12 / 15 | |

Against the phase 2 targets: BX1 (fresh at Coach 85 %) met, BX2 (first go at Coach middled 50 %) met, BX3 (median at Hints 85 % and 55 to 65 % middled) met for bat on ball, middles above the band (77 %), BX4 (expert at Off 45 to 60 % middled, 8 to 15 % edged) middled met (55 %), edges 16 % (a little high), BX5 (median at Hints: 10 strokes, top stroke at most 30 %, lofted 5 to 15 %) 17 strokes and 14 % lofted, but the straight drive is 34 % (the bots pick it for every ball on the stumps), BX6 every cell of the shot table played (batting.test.js: 11 strokes from 7 directions at Coach), BX7 met for the lift (9 / 5 ms) and not for the flick (40 / 33 ms: its 450 px/s read), BX8 0.05 m median (p90 0.10: the rig's IK), BX9 the ball turns 25 to 33 ms after the contact frame with the bat at it (the hit-stop), BX10 met (183 ms), BX11 met.

The difficulty curves (`node tools/difficulty/check.js`): all 20 pass on the v32 batting. SX8 (a median batter at Off bats out 55 percent, target 55) and SX9 (Off harder than Light by 0.07, target 0.08, inside the check's tolerance) sit on their limits. The Nets lessons and the first match run on model 1, so SX1 and SX2 measure model 1. The tables in DIFFICULTY.md are not regenerated (`npm run difficulty`, about 15 minutes); the checks are.

The contact output for fielding and running (Hints, median player, 1,000 balls a bowler; model 1 / v32), exit speed p10 / median / p90 (m/s), launch median, share caught:

| Contact | Model 1 | v32 |
|---|---|---|
| Off the bat | 4.6 / 19.2 / 30.3, launch 0, caught 6 % (n 2,544) | 19.6 / 31.1 / 37.0, launch 3, caught 2 % (n 3,369) |
| Thick edge | 11.3 / 17.2 / 21.9, launch 4, caught 24 % (n 323) | 9.1 / 15.9 / 21.1, launch 3, caught 11 % (n 171) |
| Thin edge | 19.4 / 24.2 / 32.7, launch 7, caught 38 % (n 216) | 13.2 / 21.0 / 27.9, launch 7, caught 40 % (n 35) |

So at Hints the ball comes off the bat harder (fewer weak contacts: the feet are in line and the helper pulls the timing) and there are a quarter as many thin edges; at Off edges are 14 to 17 percent of balls. The fields, names and units are as the interface says.

Tests run (only those that touch batting, contact and replay, as asked): `batting.test.js` ALL PASS; `test.js` (model 1) ALL PASS; `react.test.js` (model 1) ALL PASS; `src/tutorial.test.js` ALL PASS; `api/replay-test.js` 47 passed; `tools/difficulty/check.js` 20 curves pass; `tools/mechanics/sixes/actors.mjs --check` PASS; `tools/regress/checks.mjs --only sixes-guide,sixes-cast` (the fielder, umpire and bowler locks; no UI over the bowler) all passed; `tools/mechanics/sixes/camcheck.mjs --check --real` PASS; `placement.test.mjs` ALL PASS; `tools/regress/fuzz.mjs` all passed after its Sixes cases learned to play the v32 batting (an intent once the batter has read the ball, the swing at the sim's ideal tick plus the case's error); before that the model 1 timing gave no sixes in the power cases. One case before that change (sixes:bridgetown:machine:824166824) flagged a lofted drive that came down to 2.5 cm above the grass at the rope and scored a SIX: the sim is right (it did not bounce); the tool counts a ball within 3 cm of the grass as touched.

### On the strokes-2 clips (2026-10-30, after the rebase on main e3d2a8d)

The branch has `strokes-2` merged in (a673201: the Scout model session's re-authored strokes and the rig's body guard) and the bat paths baked again from those clips (1a49dfe). What changed and why:

- **The packed clips are stale on strokes-2.** It updated `scout_clips_cricket.glb` and `scout_anims.json` but not `scout_clips_cricket.mo.glb`, the packed file the game loads first; `node tools/clips_pack.mjs` fails on that branch ("the clips differ from the raw file (pack it again)"). With the old packed clips and the new meta the drawn bat is off its contact points. `batpaths.js` is baked from the raw strokes-2 clips (`bake.mjs --raw-clips`), and the lab measured with them (`lab.mjs --raw-clips`). The clips must be packed again (`node tools/clips_pack.mjs --pack`, which runs `npx gltfpack`; not run here) before the release, and the bake checked against the packed file.
- **The sweet spot.** With the strokes-2 model the bat mesh's middle sits 0.17 m from the runtime's sweet spot (`rt.sweetSpot('bat')`, the point the contact warp and the clips' contact points use). The bake now reads the runtime's sweet spot, so the sim's bat is where the warp puts the drawn one.
- **The body guard.** The rig drops the part of a warp that pulls the paws toward the spine; the sim's hands do the same.
- **Into the pitch.** A stroke is not hit more than 6 degrees down (a square drive left at -20 degrees and 25 m/s down, bounced and cleared the rope).
- **Tuning** on the new clips: the read error 0.03 m across and 0.06 m in height, the edge band 1.2 cm, Off reads less of the seam and has the full read error, so Off stays harder than Light.

The lab on the strokes-2 clips (raw), median player, 360 balls a gesture:

| | Lift (C1) | Flick |
|---|---|---|
| Finger to the drawn bat moving fast, median (60 / 120 Hz) | 6 / 3 ms | 35 / 28 ms |
| Drawn downswing, median (60 / 120 Hz) | 183 / 192 ms | 183 / 192 ms |
| Drawn sweet spot to the ball on the contact frame, median / p90 | 0.04 / 0.15 m | 0.05 / 0.17 m |
| Drawn sweet spot to the sim's on the contact frame, median / p90 | 0.026 / 0.121 m | 0.041 / 0.152 m |
| Drawn to the sim's sweet spot over every swing frame, median | 0.016 m | 0.018 m |

The shot reach on the strokes-2 clips (1,000 balls a line): fresh player at Coach bat on ball 85 %, middled 80 %; first go at Coach 91 %, 87 %; first go at Hints 73 %, 54 %; median at Hints 91 %, 73 %, edged 7.5 %; median at Off 66 %, 29 %, edged 19 %; expert at Off 85 %, 48 %, edged 24 % (above the 8 to 15 % target: Off now reads less of the seam, which is what keeps it harder than Light in SX9; a playtest should set this).

Tests on the strokes-2 clips: `batting.test.js`, `test.js`, `react.test.js`, `src/tutorial.test.js` all pass; `tools/difficulty/check.js` all 20 curves pass (SX7 0.11, SX9 0.11 against 0.10 and 0.08); `api/replay-test.js` 47 passed; `tools/regress/fuzz.mjs` all passed; `checks.mjs --only sixes-guide,sixes-cast` all passed; `camcheck.mjs --check --real` PASS. `actors.mjs --check` passed two runs of three; the third failed on the fielders (22 jumps, 192 frames moving on a standing clip; the demo innings is not deterministic): fielding-feel's area, reported, not changed.

Not done, for the next pass:

- The first match and the Nets lessons teach model 1 (footwork pad and drag) and run on it. They need new steps for slide, then lift.
- The HUD's contact box and the ghost still draw the model 1 plane; the ring's timing is v32's.
- The flick still registers 30 to 40 ms after the finger moves (the 450 px/s read). A lower threshold or an acceleration read would bring it nearer the lift.
- The drawn bat's angle is the clip's (flatter than the sim's blade) until the new clips land.
- One real playtest on a phone: the lift against the express quick, and whether Coach feels too passive.

## Interface: the contact output (for `fielding-feel` and `running-feel`)

The hit ball is the input of the fielding and running work. This is what batting gives them today, and what phase 3 keeps and adds. Batting owns the code up to and including the tick of the contact; everything after it (`stepBall`, `assignField`, the catches, the runners) belongs to those sessions, and batting will not change it.

### Today (`sim.js` tryContact and defendContact)

On the tick of the contact, in this order:

| Field | Meaning |
|---|---|
| `S.ball` `x, y, z` | Where the ball was hit (sim space: x to the off side, y toward the keeper, z up, metres). Not moved on the contact tick |
| `S.ball` `vx, vy, vz` | The exit velocity, m/s, after the collision. `bounced` is set false |
| `S.hit = { tick }` | The contact tick; `S.phase` becomes `'hit'` |
| `S.debug.contact` | `'SWEET'`, `'mistimed'`, `'EDGE'`, `'TOP EDGE'`, `'CRAMPED'` (a `'miss (...)'` has no hit) |
| `S.debug.shot` | The stroke's name: `straight drive`, `cover drive`, `on drive`, `flick`, `back-foot punch`, `leg glance`, `scoop`, `slog`, `back cut`, `late cut`, `forward cut`, `pull`, `hook`, `forward defence`, `back-foot defence`, `edge`, `top edge`, `cramped`, with ` (lofted)` added for a lofted swing; `played on` if the edge breaks the wicket |
| `S.debug.exitSpeed`, `exitAngleDeg`, `launchDeg` | Exit speed (m/s), direction (cricket degrees: 0 straight back past the bowler, + off side, 180 the keeper), launch (degrees above level) |
| `S.debug.edgeCm`, `edgeThin` (0 thick to 1 a nick), `edgeSide` (`inside` or `outside`) | On an edge only |
| `S.debug.sweet`, `batSpeedF`, `collide` | Middle quality (0 to 1), the timing's share of bat speed, the collision's numbers |
| `S.debug.defence` | `'fdef'` or `'bdef'` on a block (the audio plays a block from it) |
| then `assignField(S)` | The fielders' plan for this ball, called once by batting at the contact; the fielding work owns what it does |

`main.js` adds `S.hitAt` (the contact point) and `S.launchAz` on the contact frame; they are presentation only.

### v32 (built in phase 3b; batting.test.js checks every field)

Every field above keeps its name, meaning and units, so the fielding and running code needs no change. Added on `S.hit`:

| Field | Meaning |
|---|---|
| `S.hit.tick`, `S.hit.sub` | The contact tick, and the share of that tick (0 to 1) when the ball met the blade (the swept test). `S.ball` is the state at the end of the tick, as today |
| `S.hit.point` `{ x, y, z }` | Where the ball met the bat (today `S.hitAt` in main.js) |
| `S.hit.blade` `{ along, across }` | Where on the blade: metres from the sweet spot toward the handle (+) or the toe (-), and from the centre line toward an edge |
| `S.hit.kind` | `'middle'`, `'toe'`, `'splice'`, `'inside edge'`, `'outside edge'`, `'top edge'`, `'bottom edge'`, `'block'` |
| `S.hit.stroke`, `S.hit.lofted` | The stroke cell (the sim grammar name) and whether the player asked for it in the air |
| `S.hit.batter` `{ x, y, hx, foot }` | Where the striker stands at the contact and his weight: the running work's start pose. Today only `app3d.js` knows where the stroke put him |

Notes for those sessions:

- The `collide()` impulse is kept. The measured distributions (exit speed, launch, caught, by contact) are in "Phase 3b: Measured": at Hints the ball comes off the bat harder (median 31 against 19 m/s) and there are a quarter as many thin edges.
- The striker moves to the pitch of the ball, so the contact point varies more than today (today it is always on a plane 0.5 to 1.3 m in front of the stumps).
- If phase 3 needs a change in code that fielding or running owns, it goes to the coordinating session first.

## Decisions (taken 2026-10-30: all seven as recommended)

1. **The order.** Ship 3a (render only) first, then the full model (recommended)? Or go straight to the full model?
2. **The bat model.** B1, the sim bat from the clips (recommended), or B2 or B3?
3. **The input.** C1, touch to ready, slide to aim, lift to swing, a flick still commits (recommended); or C2, keep the React flick and add the helpers?
4. **The helpers.** Automatic footwork and line at Coach and Hints, and the swing starting itself at Coach (recommended)? Hints is the Daily's default, so this changes the Daily.
5. **The bowled slow motion.** Never before the contact (recommended); it stays for a ball that has beaten the bat.
6. **New clips.** Ask the Scout model session for the clips in section D (the sweep, off and square drives, upper cut, late dab, back-foot drive, lofted finishes, trigger, strides, sway)?
7. **A new sim version** and the ranked replays of the old sim dropping again.
