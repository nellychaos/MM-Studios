# Mechanics: Scout Smash and Scout Sixes

The spec, the measurements and the fixes for the animations, the physics and the core mechanics of both games. Everything here comes from the mechanics bench: real sim runs (the games' own `sim.js`, unchanged) and, for Smash, the game's own renderer (`smash/render3d.js`) in a headless Chrome. The real-world reference values and their sources are in [tools/mechanics/REFERENCES.md](tools/mechanics/REFERENCES.md); each value there is marked CONFIRMED, SEARCH-ONLY, DERIVED or UNCONFIRMED.

Branch `mechanics`, started 2026-10-22.

## Run the bench

```
node tools/mechanics/run.mjs            # everything, about 10 minutes; rewrites the measured tables at the end of this file
node tools/mechanics/run.mjs --quick    # a smaller sample, about 3 minutes
node tools/mechanics/run.mjs --no-browser --game smash
```

| Part | File | What it measures |
|---|---|---|
| Smash physics | `tools/mechanics/smash/physics.js` | The ITF court pace test per surface, rally balls on each surface, serves, aerodynamics, the shots of real rallies |
| Smash timing | `tools/mechanics/smash/timing.js` | The timing window per helper and stroke (the formula, and measured on machine balls), what the ring and the coach show, frame-rate effects, the touch swipe at 120 / 60 / 45 / 30 fps |
| Smash feel | `tools/mechanics/smash/feel.js` | The win ladder per opponent and surface at 15 / 25 / 40 ms human timing noise, rally length and tempo, why well-timed swings still lose the point |
| Smash animation | `tools/mechanics/smash/anim.mjs` (with `anim.html`, `anim_bench.js`) | The racquet against the ball at the contact tick, the clip choice, planted-foot drift, the movement clips' own speed, pops at clip changes. `--before` measures the renderer as it is on `main` |
| Smash candidates | `tools/mechanics/smash/candidate.js <name>` | A proposed sim change, applied in memory only, against the current config |
| Sixes physics and timing | `tools/mechanics/sixes/physics.js` | Deliveries per bowler and ground, bounce height by length, bat on ball, the boundary, the timing windows and the ring, frame rate |
| Sixes clips | `tools/mechanics/sixes/clips.mjs` | The batting clips around contact: how far the bat's sweet spot moves per 10 ms of clip time |
| Sixes feet | `tools/mechanics/sixes/feet.mjs [--before-loop]` | The fielders' planted-toe slip in the demo innings, through the game's `window.__fieldDbg()` hook |
| Sixes actors | `tools/mechanics/sixes/actors.mjs [--check]` | Every actor each frame: jumps, blinks, facing snaps, clip flicker, sliding statues, running on the spot, foot slip, the batters' sim state against the clip (`--check` locks the rules) |
| Sixes filmstrip | `tools/mechanics/sixes/filmstrip.mjs` | A contact sheet of frames from the game, with a fixed camera, to check by eye |
| Sixes difficulty | `sixes/qa_tiers.js --rollup` (existing) | Runs per ball and wickets per tier |

Headless Chrome: the bench starts its own Chrome with `--remote-debugging-port=0` in a new temp profile, checks that it reached that browser (one page, at about:blank) before it sends anything, and kills it at the end (`tools/mechanics/cdp.mjs`). Its static server also takes a free port.

## The ranked replay rule

The server replays ranked dailies with each game's sim (`api/_lib/replay/`): for Smash `smash/config.js`, `sim.js`, `physics.js`, `racquet.js` and `scoring.js`; for Sixes `sixes/prototype/config.js`, `sim.js` and `replay.js`. A change there that alters an outcome breaks the replay of older logs, so it needs a dated sim version first (the platform session). Every proposal below has a tag:

- **render**: the renderer or the art only. Safe for the replay. The Smash render fixes are on this branch.
- **HUD**: what the player is shown (ring, coach, labels). Safe for the replay; it changes how people play, so it needs Nelson's yes.
- **input**: how the game stamps inputs onto sim ticks. The logged ticks replay exactly, so it is safe for the replay; it changes the timing feel, so it needs Nelson's yes.
- **sim**: changes outcomes. Needs Nelson's yes and a dated sim version before it ships.

## Summary for Nelson

The physics of both games is mostly inside the real-world ranges. The biggest problems were visual, and the main one is fixed on this branch.

1. **Fixed (render): the racquet missed the ball on screen.** At the tick the sim hits the ball, Scout's racquet was 0.80 m (serve), 0.62 m (smash), 0.44 m (forehand) and 0.29 m (backhand) from it (medians). The stroke clips were timed to the swing's ideal moment, not to the real contact, so every timing error put the racquet somewhere else. Now the clip's contact frame lands on the real contact tick, the arm reaches for the contact point (not the ball flying away), and on a serve or smash the body steps and jumps to the sim's height. Medians now (full run, 361 contacts): serve 0.05 m, forehand 0.05 m, backhand 0.01 m, smash 0.04 m, backhand slice 0.01 m, and the new low forehand and low backhand 0.06 and 0.02 m.
2. **Feet slide less when Scout moves (render and art, on this branch).** The clip speeds are right. Scout now side-shuffles facing the net (new clips from the Scout model session): the planted toe drifts 22 mm per frame (median) against 44 mm in the walk it replaces. Loops no longer hold their first frame (a 4 to 11 percent stall per cycle): the steady sprint slip is down from 11 to 8 percent. The rest of the slide is the body turning while it runs, and the blends out of strokes (S2).
3. **Sixes had the same contact problem** in its batting clips (0.1 to 0.8 m off for 25 to 50 ms of clip offset, before the warp) and a timing-ring bug: the ring ignored the bat, so a green release was 29 ms late with the MRB Big Dig and 24 ms early with the Gray-Nuzzles Scoop Thump. The Sixes session fixed both on main (2690c7c, not deployed).
4. **Decisions for you (sim or input; nothing changed):**
   - Smash court pace: grass and carpet are far faster than any real court (ITF pace rating 98 and 79; real grass about 46; the fast band starts at 45), and hard is a little fast (49; the hard band is 35 to 44). The fix (S4) puts every court in its real band and hardly changes the tempo.
   - Smash stroke windows have no effect on whether the ball lands in (S5): the timing error sends the ball wide before a stroke's own window ends.
   - Sixes spin turns 2 to 4 times more than real spin (11 degrees on the Big bowl, about 20 on the Dustbowl; real big turn is 5 to 6).
   - Sixes bat speeds are 25 to 35 percent above real power hitting, and the 60 m boundary is the ICC minimum at every ground, so sixes come easily.
   - Novak Jogovic (Advanced) is harder than both Elite opponents; a measured fix puts him between the tiers (S10).
   - Both games stamp an input on the tick of the previous frame: a swing lands 10 ms early at 60 fps and 19 ms early at 30 fps. Phones add 35 to 140 ms of their own latency, which matters more. A timing calibration in Settings would fix both.

## The spec

Targets come from REFERENCES.md where a real value exists. Where the game deliberately differs from real tennis or cricket (a human on a phone needs more time), the target says so. "Now" is the measured value; the full tables are at the end.

### Smash physics

| Mechanic | Target and tolerance | Reference | Now | Status |
|---|---|---|---|---|
| Ball drag | Cd 0.50 to 0.60 | free flight 0.507, wind tunnel 0.55 to 0.7 | 0.56 | OK |
| Magnus lift | CL 0.1 to 0.3 over S 0.14 to 0.53 | Cross and Lindsey | 0.10 at S 0.1, 0.25 at S 0.5 | OK |
| Court pace (ITF test) | clay 29 or less; hard 35 to 44; grass and carpet 45 to 55 | ITF bands; Lisi 2025 (clay 23, hard 35 to 39, grass 46) | clay 25, hard 49, carpet 79, grass 98 | Off: grass, carpet, hard (S4) |
| Bounce: speed kept, heavy topspin | 0.83 to 0.89 | Pallis 2002 | 0.86 to 0.88 | OK |
| Bounce: speed kept, slice on hard | 0.52 to 0.58 | Pallis 2002 | 0.73 | High (follows the hard-court friction, S4) |
| Flat serve, full effort | 185 to 200 km/h, 1000 to 1500 rpm | Sato 2021: 191 km/h, 1233 rpm | 192 km/h, 1026 rpm | OK |
| Slice serve, full effort | about 160 km/h, 2500 to 3500 rpm | Sato 2021: 161 km/h, 3071 rpm | 164 km/h, 4905 rpm | Spin 1.6x (S8) |
| Kick serve, full effort | about 140 km/h, 3800 to 4800 rpm | Sato 2021: 138 km/h, 4371 rpm | 152 km/h, 5726 rpm | Spin 1.3x (S8) |
| Opponents' first / second serve | 150 to 210 / 130 to 165 km/h by tier | Hawk-Eye median 179 (men); Slams 184 / 150 | 122 to 209 / 97 to 162 | OK |
| Groundstroke pace | 90 to 120 km/h median (club to pro) | AO forehand median 119 (men), 111 (women) | Scout 96 to 101, opponents 104 to 110 | OK for a mixed-level game |
| Topspin | 2000 to 3200 rpm | WTA top-100 forehand about 2121; heavy 3200 | 2100 to 2750 | OK |
| Net clearance, groundstrokes | median 0.5 to 1.5 m | AO forehand 1.04 m (men), backhand 0.72 m | Scout 1.8 to 2.3 m, opponents 1.2 to 2.4 m | High: slower pace needs a higher arc (design) |
| Serve contact height | 2.6 to 3.0 m | 3.03 m (pros 1.87 m tall) | 2.75 m | OK (Scout is smaller) |

### Smash animation

| Mechanic | Target and tolerance | Before | After (this branch) |
|---|---|---|---|
| Racquet string-bed centre to the ball at the contact tick | median 0.06 m or less; p90 0.15 m or less | median 0.17 to 0.80 m by clip | every stroke clip 0.01 to 0.06 m (low forehand and low backhand added) |
| Stroke clip against the shot played | no mismatch | 0 of 133 | 0 of 361 (with the low clips) |
| Pops at clip changes | no clip-change frame above 3x the steady p99 | 0 | 0 |
| Stored contact point against the drawn racquet | 1 cm or less | 6 mm | 6 mm |
| Planted toe, the ready | median 5 mm per 60 fps frame or less | 0.1 mm (p95 42) | 0.1 mm (p95 34) |
| Movement clips: planted toe against ground speed | under 10 percent of the ground speed | sideways: the walk (toe drift median 44 mm per frame); sprint facing the run, steady: 11 percent | sideways: the shuffle (22 mm per frame); sprint facing the run, steady: 8 percent; facing away and in blends still 50 to 75 percent (S2) |

### Smash input and timing

| Mechanic | Target and tolerance | Now | Status |
|---|---|---|---|
| Timing window (miss), drive | Coach 160, Hints 130, Light 105, Off 100 ms either side (the README table) | as the formula, within one tick (4 ms) | OK |
| Window where the ball still lands in, drive | wider for easier helpers; centred on 0 within 10 ms | Coach -110 to +100, Hints -80 to +70, Light -60 to +50, Off -60 to +40 ms | OK; 5 to 10 ms early bias |
| Stroke windows (half-volley 0.6x to slice 1.15x) change outcomes | a riskier stroke lands in over a narrower window | every stroke lands in over the same window | Off (S5) |
| Ring green against the sim | inside the "lands in" window at every helper | plus or minus 25 ms at every helper | OK (it marks the sweet part) |
| Feedback PERFECT against the ring | the same band | PERFECT 20 ms, ring 25 ms | Small mismatch (S7) |
| Frame-rate effect on timing | under 5 ms between 60 and 30 fps | -10 ms at 60, -19 ms at 30 | Off (S6) |
| Touch swipe read at 30 to 120 fps | the same stroke at every frame rate | the same stroke; whip spin within 0.05 | OK |

### Smash difficulty and feel

Targets: each tier is harder than the one before on every surface; at 25 ms timing noise Scout wins most points against the beginner, about half against the intermediates and about a third against the elite. Rally pace about 1.3x the real pace (a human needs the time; real pro pace is 1.2 to 1.35 s per shot), with the real order of surfaces (grass fastest, clay slowest) and a grass-to-clay gap within 25 percent. The findings are under S9 and the numbers in the tables at the end.

### Sixes physics

| Mechanic | Target and tolerance | Reference | Now | Status |
|---|---|---|---|---|
| Delivery speed: express / fast / club fast-medium / spin | over 146 / 130 to 146 / 98 to 117 / 80 to 90 km/h | Glazier bands; Wickington 2017; BCCI tracking | 151 / 132 / 108 / 76 to 79 | OK (spin a little slow) |
| Release height | 2.0 to 2.2 m | about 2.0 to 2.1 m (fast) | 1.95 to 2.3 m | OK |
| Swing at the bounce | 0.2 to 0.6 m | Cs 0.1 to 0.3 | 21 to 47 cm | OK |
| Seam off the pitch | 0.5 to 1.3 degrees median | CricViz examples | 0.15 to 0.49 (p90 up to 0.92) | A little low, most on the Dustbowl |
| Spin turn | 1.5 to 6 degrees | CricViz examples | about 11 (Big bowl, Shire), 19 to 21 (Dustbowl) | 2 to 4x too much (X3) |
| Speed kept, release to batter | about 0.78 | machine test 32.4 to 25.2 m/s | 0.89 to 0.94 (no air drag before the bounce) | High (X6) |
| Height at the stumps, good length | 0.5 to 0.8 m | UNCONFIRMED | 0.47 to 0.72 m | OK |
| Exit speed, perfect full swing | up to about 120 to 130 km/h | power hitting launch 33.5 m/s (121 km/h) | straight drive 147, lofted drive 162 km/h | 25 to 35 percent high (X4) |
| Boundary | 59 to 82 m, by ground | ICC 59.43 to 82.29 m | 60 m at every ground | At the minimum (X4) |

### Sixes timing and animation

| Mechanic | Target | Now | Status |
|---|---|---|---|
| Ring green against the sim | the band the sim rewards, for the bat in hand and the helper | was plus or minus 21.6 ms and ignored the bat (Gray-Nuzzles 24 ms early, MRB 29 ms late) and the helper; now the bat's swing time and 0.6 x the assisted sigma: plus or minus 24 ms (Off), 33 (Hints), 53 (Coach) | Fixed on main 2690c7c (X1) |
| Bat on ball at the contact tick | as Smash | was on the ideal moment (0.1 to 0.8 m off for 25 to 50 ms of clip offset, before the warp); now on the real contact tick: the bat's sweet spot to the ball 0 to 0.02 m (median about 0.005 m) over 12 contacts with swings 30 ms early to 40 ms late, and misses are not warped (the Sixes session's `window.__batGap()`, on main) | Fixed on main 2690c7c (X2) |
| Frame-rate effect | as Smash | -10 ms at 60, -19 ms at 30 | Off (X5) |
| Fielders: planted toe against ground speed | under 10 percent | run 7 percent; sprint 23 to 32 percent (two 120 s demo samples). The loop fix (main 5b7d73c) made no difference that two samples can show; the demo is not deterministic | Run OK; sprint open (turns while sprinting, as in Smash S2) |

## Findings and proposed fixes

In order of impact on feel.

### Smash

**S1 (render, done on this branch). The racquet now meets the ball on screen.** `smash/render3d.js`:
- `contactOf()` finds the tick the sim meets the ball for this stroke: the real contact once it has happened (with the contact point); before that the plan's crossing tick (Scout), the AI's timed swing, or the toss (serve). `strokeState()` scales the clip so its contact frame lands on that tick (at most 1.6x faster or slower than planned).
- The arm warp targets the contact point, not the live ball (after contact it used to chase the ball for 0.2 s).
- A gap larger than the arm can take (the smash clip meets the ball overhead, the sim beside the body; the serve clip reaches 2.40 m, the sim 2.75 m) moves the body on the warp's own bell: a step of up to 0.7 m, and on a serve or smash a jump of up to 0.4 m.
- Before and after, measured the same way (`anim.mjs --quick --before` against `anim.mjs --quick`; 60 fps; Bjorn Boing on hard, Steffi Grass on grass, Novak Jogovic on clay):

| Clip | Contacts | Median m (before / after) | p90 m | timing error 10 ms or less: median | 30 ms or more: median |
|---|---|---|---|---|---|
| serve | 9 | 0.801 / 0.047 | 1.024 / 0.047 | 0.371 / 0.047 | 1.024 / 0.047 |
| forehand | 50 | 0.444 / 0.049 | 0.902 / 0.408 | 0.213 / 0.047 | 0.681 / 0.09 |
| backhand | 42 | 0.288 / 0.129 | 0.984 / 0.384 | 0.201 / 0.129 | 0.929 / 0.356 |
| smash | 12 | 0.621 / 0.039 | 1.115 / 0.043 | 0.465 / 0.039 | 0.741 / 0.034 |
| backhand_slice | 20 | 0.165 / 0.012 | 0.445 / 0.137 | 0.114 / 0.012 | - / - |

The first drawn frame after a contact (racquet to the ball as it flies off, what the player sees) at 60 fps: median 0.27 to 0.25 m, p90 0.88 to 0.41 m.

**S2 (render, decision for the game session). Feet slide when Scout moves.** The clip speed values in `scout_anims.json` are right: played in place, the grounded toe moves at 0.643 (walk), 1.329 (run) and 4.869 m/s (sprint) at the drawn size, against 0.644, 1.330 and 4.943 stored. (The first version of this probe averaged the lower foot over every frame, including the run's and sprint's flight phase, and read the speeds wrong; the Scout model session pointed it out.) In play the planted toe slides because of two things, measured with the toe on the court (`anim.mjs`, the gait table below):
- Facing: Scout keeps facing the net when he walks sideways or backwards, so the walk's feet move along the body while the body moves another way. Facing away by more than 0.5 rad, the toe slides at 42 percent (walk) and 80 percent (sprint) of the ground speed (the run, rarely steady, more).
- Gait cross-fades: walk, run and sprint blend over several frames at the same cycle phase; the toe slides at 42 to 56 percent during a blend. The run is mostly a blend (the player passes through it while speeding up).
- Facing the run on a steady gait: 11 percent (sprint) and 18 percent (walk), the floor of this measurement.
Done on this branch (render): sideways movement below 3 m/s plays the new `shuffle_L` / `shuffle_R` facing the net, and every loop plays over its keys from frame 1 (1/30 s) to its last frame, which repeats frame 1 (before, each cycle held frame 1 for 1/30 s: a stall of 4 percent of the walk cycle, 6 of the run, 8 of the sprint and 11 of the shuffle, while the body moved on). Tried and dropped: a fast, time-based fade into movement clips (0.015 s): the median drift fell but the p95 rose from 133 to 215 mm, sharper snaps. Still open (the game session): the body turning while it runs, and the blends out of a stroke into the run back.

**S3 (art, done: the Scout model session's clips, wired on this branch). Tennis movement and low balls.** Tennis players move sideways facing the net; Scout has walk, run and sprint, which turn the body. A side shuffle (left and right) would remove most of the slide in the ready and the short steps. Low forehand and low backhand clips (contact 0.46 and 0.48 m drawn) close the gap on low balls: the renderer plays them for a groundstroke met below 0.74 m. Median racquet-to-ball gap: low forehand 0.06 m, low backhand 0.02 m; the standard backhand went from 0.13 to 0.01 m.

**S4 (sim, decision). Court pace.** On the ITF test grass (98) and carpet (79) are far above any real court, and hard (49) is above the hard-court band. The cause is the sliding friction: grass 0.30 and carpet 0.40, against about 0.55 to 0.6 on real grass. The candidate `surfaces` puts every court in its band (grass 51, carpet 49, hard 42, clay 25 unchanged) and hardly changes the tempo (table below): the time between shots comes from where the players stand and the pace of the shots. Recommended: `surfaces`, with a dated sim version.

**S5 (sim, decision). The stroke windows do not change outcomes.** The ball's direction turns 0.22 m (Coach) to 0.43 m (Off) sideways per 10 ms of timing error, the same for every stroke. So the ball goes wide before a stroke's own window ends: drive, flat, slice and lob land in over the same window (Off: -60 to +40 ms), and the 0.6x to 1.15x stroke windows only matter for a complete miss. Proposal: scale the timing direction error by stroke (`kTiming` x flat 1.3, half-volley 1.4, drive 1.0, slice 0.8, lob 0.8), so a flat ball is riskier and a slice safer, as the README says. Volleys turn only 0.02 to 0.05 m per 10 ms: very forgiving, which suits a volley.

**S6 (input, decision). Input stamping and device latency.** `game.js` applies every queued input before the first tick of the next frame's batch, so a swing lands on the tick of the previous frame: on average 10 ms early at 60 fps and 19 ms early at 30 fps, with 5 to 10 ms of added spread. Proposal: stamp each input with its event time and apply it at that tick less a fixed 12 ms allowance (never before the batch start): -8 to -10 ms at every frame rate and 3.5 to 4.5 ms of spread. The logged ticks are what the server replays, so the ranked replay stays safe. Bigger: phones add 35 to 140 ms of display and touch latency (Nicosia 2023), more than half the Off window. A one-off "tap to the beat" calibration in Settings, stored per device and added to the allowance, would make the windows the same on every phone.

**S7 (HUD). PERFECT and the green ring.** The ring is green for plus or minus 25 ms; the feedback line says PERFECT within 20 ms (`sim.js` writes the label, which is not an outcome and not replayed). Make both 25 ms. On a 30 fps phone the green ring shows for 1.5 frames; its double-ring shape carries it.

**S8 (sim, not ready). Serve spin.** At full effort Scout's slice serve spins 4905 rpm and the kick 5726 rpm, 1.6x and 1.3x the TRACKMAN pro values. Less brush (candidate `serveSpin`) brings the spin to the pro values but makes those serves faster than real, so it also needs a lower head speed. Low priority.

**S9 (design, decision). Tempo and rally length.** The time between shots is 1.56 s (grass) to 2.13 s (clay) with the bots, against 1.2 to 1.35 s on the pro tour, and the gap between grass and clay is 37 percent (real: about 10 percent). Rallies with the bots run 10 to 13 shots (real median 4 to 5); human players miss more than the bot, so this number is high by nature. I would keep a slower-than-real tempo for a human on a phone, and narrow the gap through the court positions (`standBack`, `deep`) if you want clay closer to the others.

**S10 (sim, decision). The ladder has one outlier: Novak Jogovic.** At 25 ms noise Scout wins 23 to 42 percent of points against him (an Advanced opponent, Light helper), fewer than against Pete Hopras (32 to 53) and Steffi Grass (27 to 38), who are Elite; the other Advanced opponents give 57 to 73 percent. In a tiebreak that is the difference between a fair and a lost match. Candidate (in memory, 60 points per surface): `timingSd` 11 to 14, `err` 1.8 to 2.3, `speed` 6.8 to 6.4, `react` 0.15 to 0.17 gives 45 to 50 percent, between Martina (55 to 60) and Pete (35 to 48). He keeps his style (deep, heavy, counterpunching). `candidate.js jogovic` repeats it.

The rest of the ladder is in order: Tim Henmunch is very easy (98 percent of points at 25 ms; it is the beginner and drills tier), the Intermediates give 68 to 87 percent, Martina and Andy Furry 57 to 73, the Elite 27 to 53. At 25 ms noise only 3 percent of well-timed groundstrokes (inside the green band) lose the point on that shot: wide 111, long 23, frame 40, net 6 of 5756. The wide misses come from the timing direction error (S5); the frame hits from far reach or awkward heights. Swings with no contact at all are rare (39 "out of reach" in 8177 groundstrokes).

### Sixes (the Sixes session owns `sixes/`; sent there)

**X1 (HUD, bug; fixed by the Sixes session on main 2690c7c, not deployed). The timing ring ignored the bat and the helper.** The ring in `main.js` (about line 402) uses `Sim.swingDur(C, spd)` without the bat kit, so a green release with the MRB Big Dig is 29 ms late and with the Gray-Nuzzles Scoop Thump 24 ms early. The green band is plus or minus 21.6 ms at every helper, while the sim's sigma runs from 39 ms (Off) to 88 ms (Coach). Fix: `Sim.swingDur(C, spd, S.bat.kit)`, and a green band of 0.6 x the assisted sigma.

**X2 (render; fixed by the Sixes session on main 2690c7c, not deployed). The batting clip's contact was on the ideal moment.** `app3d.js updateBatter` puts the clip's contact frame on `swing.tick + swingDur` and runs the clip's last 0.35 s in the swing time, so a timing error e moves the clip by e x 0.35 / dur (1.3 to 1.9 x e). Per 10 ms of clip time the bat's sweet spot moves 1 to 13 cm (the slog 13); at 25 to 50 ms of clip offset the drives are 0.2 to 0.8 m off before the warp (Sixes clips table below). The warp also chases the ball on a play-and-miss. Fix: the Smash pattern (S1): the clip's contact on the real contact tick (`S.hit` tick, or the predicted crossing before it), the warp on the contact point, no warp on a miss.

**X3 (sim, decision). Spin turns too much.** The off-break (-3.8 m/s) and leg-break (+3.6 m/s) at the bounce turn 11 degrees on the Big bowl and 19 to 21 degrees on the Dustbowl; real big turn is 5 to 6 degrees (Moeen Ali 5.2, Indore "massive turn" 4.8). Scaling `turn` by about 0.4 gives 4 to 5 degrees (8 on the Dustbowl). That takes threat from the spinners, so it needs other changes with it (drift, dip, flight): a design decision for you and the Sixes session.

**X4 (sim, decision). Bat speed and boundaries.** A perfect straight drive leaves at 147 km/h and a lofted drive at 162 km/h, against a measured maximum launch of 121 km/h in power hitting. With the 60 m boundary (the ICC minimum) at every ground, a ball leaving at 101 km/h at 40 degrees clears the rope. Options: per-ground boundaries (the Big bowl about 72 m, the Shire 66 m, the Dustbowl 62 m), or `batMax` from 38 to about 33 m/s, or both. The post-hit drag (`airDrag` 0.004) is also about 60 percent of a real cricket ball's.

**X5 (input). The same frame stamping as Smash (S6).** `main.js send()` stamps an input with the last tick already run.

**X6 (sim, small).** No air drag before the bounce (the ball keeps 0.89 to 0.94 of its release speed to the batter; real about 0.78), and the Dustbowl seam is low (0.15 degrees median; real about 0.5).

## Sixes animation: the batters' running, the bowler and the fielders (2026-10-23, Nelson's ask)

Render only (`sixes/prototype/src/app3d.js`, `cast.js`, `bowler.js`, `fielders.js`, `rig.js` and the bundle): the sim and the ranked replay are unchanged. Measured with `node tools/mechanics/sixes/actors.mjs` (the game's own page in a headless Chrome, the demo innings with run calls: two runs, "go" then "no", no run, greedy runs; 150 s, about 35 balls). `--check` locks the rules below (exit 1 when one breaks); `filmstrip.mjs` makes a contact sheet to check by eye.

| Actor | Before | After | What was wrong |
|---|---|---|---|
| Striker | 21 jumps, 14 facing snaps, 858 frames sliding in the batting stance | 1 jump, 0 snaps, 0 frames sliding, 45 frames of run cycle while stopping | The sim reports a speed of 0 at the live end of its run track, so the run clip never played; the run started 0.4 m from where the stroke left him; the turn flipped his facing |
| Non-striker | 26 jumps, 14 snaps, 1,017 frames sliding on idle; his dive drawn as idle | 0 jumps, 0 snaps, 0 sliding, 85 frames of run cycle while stopping | The same speed fault; a 1.5 m jump at the run's start; no turn clip, and no dive clip on his rig |
| Bowler | jogged on the spot for the whole time after each delivery; feet slid in the run-up and at the front-foot plant | 0 jumps, 0 snaps, 0 sliding, 0 jogging on the spot | After the clip the old walk-back pose played a run cycle with no movement; the root moved at the old 7.2 m/s while the clip's feet move at 3.5 to 5 m/s |
| Fielders | 50 jumps (back to their mark at up to 18 m/s), run and sprint flicker | 0 jumps, 0 flicker, 0 sliding | The return to the mark was a blend over the run-up, not a run; no gait hysteresis; a chaser jumped onto the sim's spot |
| Umpires | 0 | 0 | |

The fixes:
- The run track is recorded 30 times a second; the renderer now carries both runners on from the last key at its speed (`runnerNow`), so they move every frame and have a real speed. The run clips follow the drawn body speed.
- The turn: `run_turn` plays from 0.08 s before its ground event to its end in 0.55 s (the sim's 0.32 s turn and the first steps back), so its 180-degree turn ends as the run goes back; its last frame is `run_bat` frame 0, so the switch is a cut. Both batters.
- The run starts from where the batter stood (a 0.3 s ease).
- The bowler's root follows the delivery clip's own foot travel (sampled from the clip, the leap at the bound speed), so the feet stay planted. After the clip: a hold, a turn and a jog back to the mark. If the next ball comes before he is back, he runs in from where he is (a shorter run-up, joining the clip where its run-up has that distance to go); when the next ball comes while he is still in front of the crease (the demo's 1.5 s gap), he resets to his mark (30 of 34 demo balls; a human tapping later gives him time).
- Fielders: the gait from the real displacement speed (it used to decay over 0.3 s after a stop); walk below 0.9 m/s, sprint above 2.6 (back below 2.2), with hysteresis; the return to the mark at 7 m/s at most, and from 1.0 s after the ball instead of 3.2 s; a chaser closes on the sim's spot at 9 m/s.
- Fielder foot slide (`feet.mjs`): run 6 percent, sprint 27 percent (touchdowns and turns while sprinting).

## After the ball and after the point (2026-10-23, Nelson's second ask)

Render only again (Sixes `main.js`, `app3d.js`, `cast.js`, `fielders.js`; Smash `render3d.js`); the sims and the ranked replays are unchanged. The Scout model session's new clips (8528942) are synced into both games.

Sixes, a ball through to the keeper:
- The camera: a ball past the stumps' line without a hit (left, beaten, stumped; not bowled) cuts to a view from the off side behind the keeper (the batter, the ball's path and the take in one frame), and cuts back at the next ball. Only the two presets behind the batter, which stood about where the keeper does: the ball went off screen there and the take was never seen. A cut, not a pull: a pull passes through the keeper and slips, and they popped in at the edge of the frame.
- The keeper: he played his crouch loop through the take; now `keeper_take`, its take event on the ball's arrival, a glance at the gloves, then back up the pitch. He moves across to the ball's line from the pitch on at 5 m/s at most (it was 0.5 to 0.85 m in one frame, unseen while he was hidden). A fielder shown again after being hidden cuts to his clip (no blend from the one he held while hidden). Near him he steps across under 1 m/s and the gloves reach the rest; wider than 0.6 m he dives (`dive_catch_L` / `_R`, the contact on the arrival, 0.9 m of travel at most, clear of the slip); a ball past his reach bends into the gloves over the last 2.5 m, after the sim has ended it (the Sixes branch's wider deliveries had him sliding across at 5 m/s in the crouch).

Sixes, the batters:
- No run: the batter with the view calls it, a paw up to his partner (`call_no`): the striker for a ball in front of square, the non-striker behind it.
- A close run-out: the bat slides over the line (`run_slide_bat`, its bat_down on the sim's dive) for both batters; the dive only on a rig without it.
- Out: bowled or stumped, a look back at the stumps (`bowled_react`); caught, the slump from the moment it is held (`caught_react`); lbw, the slump. Where he stands, running or not.
- Between balls: the sim stops its tick when a ball is dead, so a stroke or a leave froze on its frame (the bat in the air for the whole wait); now the clips go on. Then one move with his kit (`adjust_gloves`, `wipe_brow`, `tap_pads`; never the same twice running); a play and miss first looks round at the take (`watch_through`). At the next ball he eases back to his mark from where the stroke stepped him (it was a jump of up to 0.53 m), and now and then (the first ball, after a wicket or a boundary, one ball in four) takes guard, timed to end as the backlift starts.

Smash, after a point:
- His eyes leave the ball once it is past him (and he is not running back after it) or the point is over.
- The sim stands both players still at the point's end and starts the next point on their marks (a jump of up to 10 m; 1.5 m after a fault). The drawn player lets the run die out, maybe reacts, then walks back to his baseline turned the way he goes (a jog from the net, 2.6 m/s at most), and on to his mark: a run once the toss is up, and anything left at the serve closes in 0.2 s. Measured over 150 s of a match: no frame moves a player more than a step.
- Reactions vary: picked per point, often none (a lost point mostly gets none), never the same clip twice running, the dejected slump rarely; a cast reaction stays likely. The first steps back can be a walk-back gesture (fist pump, head shake, strings, two bounces, shrug), by the point's result, never twice running.

Measured on the merge with the Sixes branch (aec9671), 400 s: every actor 0 jumps, 0 snaps, 0 statues, 0 blinks, 0 flicker; the bat slide played for both batters in an earlier 400 s run.

Watch: the striker's jumps at a new ball (2 in the last 150 s check, at the limit) should now be 0 with the ease to the mark. Between balls the demo gives 1.6 s, so the kit move is often cut short there; a player who taps for the next ball later sees all of it.

## Sixes pacing (2026-10-23, Nelson: "the fielding and bowling all looks too sped up")

Branch `pacing` (from main 2220b04), not merged. Measured with `node tools/mechanics/sixes/pacing.mjs` (the demo with run calls, 100 s); a before / after video with `tools/mechanics/sixes/video.mjs --ref <commit>`.

| Per ball | Before | After | Real cricket |
|---|---|---|---|
| Bowler's run-up (time) | 1.28 s | 2.7 s pace, 2.0 s spin | pace 3 to 4 s, spin 2 to 2.5 s |
| Bowler's run-up (length) | 5.3 m (the clip's last strides) | 8.4 m, a build-up from a stand to the clip's speed | pace 15 to 25 m, spin 5 to 8 m |
| Fielders off their mark at the release | at most 3.4 m, 3 still running | at most 0.1 m, none running | all set |
| Fielders back on their mark after the dead ball | 1.5 s (p90 2.9), at 4.5 m/s then 7 m/s | 2.9 s (p90 4.6), a jog then the pace that gets them there in time | they walk back |
| Fielders' walk-in during the run-up | 4 m in about 1.2 s (3.3 m/s) | 4 m over the 2.7 s run-up (about 1.5 m/s) | a walk |
| Ball to ball (demo) | 4.5 s (p90 7.5) | 6.0 s (p90 9) | about 40 s |
| Tap "next" to the release | 1.3 s | 2.7 s pace, 2.0 s spin | |

What changed (presentation only; the sim, its ticks and the ranked replay are unchanged):
- A run-up pre-roll: each new ball holds the sim at tick 0 for 1.4 s (pace) or 0.7 s (spin) while the bowler runs in from a longer mark, from a stand up to the delivery clip's own entry speed (walk, jog, sprint, then the clip). The sim's 1.3 s run-up was the clip's last strides only.
- A camera cut at a new ball after a shot (the camera out wide or on the keeper), as television cuts there. On that frame the bowler stands at the top of his mark and a fielder farther than 5 m from his mark stands 5 m away on his line; the rest is walked and run in view.
- The field's walk-in runs over the whole visible run-up. Between balls the fielders jog back from 0.4 s after the dead ball at 1.6 m/s, then close at the pace that gets them there 0.3 s before the release: a jog up to 1.7 m/s, else the sprint clip at its own 4.94 m/s, never between (no clip fits there).
- The batter's take-guard and walk back count the pre-roll.

Still fast: the chases in play. The sim's fielders run at 6.7 m/s (a real sprint); the clips are a jog authored at 1.33 m/s and a sprint at 4.94 m/s, so between them a clip plays at up to 1.9x (the jog) or 0.7x (the sprint). Asked of the Scout session: a `stride` run at 3.0 m/s; with it every speed is within 1.3x of a clip. No sim change is proposed: fielder speed, throw speed (26 m/s) and reaction (0.2 s) are realistic.

Decisions for Nelson:
- The pre-roll length (1.4 s pace, 0.7 s spin): the time from "next" to the release goes from 1.3 s to 2.7 s. Shorter is possible (1.0 s: 2.3 s, a 6.5 m run-up).
- A tap during the run-up to skip it (the bowler joins the clip at once, behind a cut): not built.
- A sim change is not needed for any of this. Making the sim's own run-up longer (runupS) would change ranked replays and need a dated sim version.

## Sixes fielders' walk-in (2026-10-24, Nelson: "the rabbits wiggle a lot on their walk-in as fielder which is distracting")

Branch `sixes-walkin` (from main d1906db), not merged. Visual only: the sim and ranked replays are unchanged. Measured with `node tools/mechanics/sixes/walkin.mjs --seconds 400` (the demo innings; every fielder who moves before the hit: the walk-in and the carry back to the mark), before = `--bundle main`.

| 400 s of the demo | Before (main) | After |
|---|---|---|
| Clips in the walk-in (frames) | sprint 11444, run (jog) 8879, walk 155 | walk_brisk 10002, stride 6564, walk 1401, sprint 1306 |
| Body speed over the clip's drawn speed, median (1.0 = the legs match the ground) | sprint 0.55, run 1.07 (p90 1.26), walk 0.72 | 0.90 to 0.91 for every clip, p90 at most 1.01 |
| Head sway across the line of travel, peak to peak | 14.1 cm (p90 22) | 4.0 cm (p90 15) |
| Hips' yaw swing on the body, peak to peak | 13.6 deg | 5.9 deg |
| Gait changes per walk-in | 2 (max 4) | 1 (max 2) |
| Toe slip, median (toe speed over body speed while planted) | sprint 1.17, run 0.37, walk 0.78 | stride 0.11, walk_brisk 0.17, walk 0.29 |

Why it wiggled: most fielders reach the walk-in from the last ball's spot (the carry). The rig got the walk-in point's speed (2.5 to 3 m/s), not the body's (about 1.5), so the sprint clip played at half its pace, with a big slow swing of the head and hips. And the walk-in itself peaked at about 2.8 m/s (4 m in a smoothstep over about 2 s).

What changed:
- `rig.js` runCycle: two gait ladders. run: walk, run, stride, sprint. calm (the walks): walk, walk_brisk, stride, sprint. A gait changes at the geometric mean of two neighbours' drawn paces, with a 10 percent band. The gait follows the speed up over 0.15 s and down over 0.05 s, and at once under walking pace. The phase is kept as a share of the cycle (every gait lands the right foot on frame 1), so a gait change never jumps. The batters keep walk_bat and run_bat.
- `rig.js` animate `sway`: the hips go toward the clip's mean hips pose, keeping a share of the swing. The spine and thighs keep their drawn world pose, so the feet's plants and the upper body are as drawn. The walks keep 35 percent.
- `fielders.js`: the walk-in is a flat brisk walk at walk_brisk's own 1.45 m/s, eased in and out over 0.5 s, from p 0.12 to the set at p 0.84. The distance is the old walk-in (4.0 m ring, 3.5 m deep) or what that walk covers in the time: about 2.1 m on a 2.7 s pace run-up. The carry back to the mark uses one calm gait at its own pace (plus or minus 10 percent), is chosen once and only changed up, and the rig gets the body's own speed. The return between balls is a brisk walk (1.45 m/s, was a 1.6 m/s jog). A calm tag holds 0.3 s, so a tag that comes and goes cannot swap the ladder.
- Actors check (150 s, `--check`): PASS. Fielders 0 jumps, 0 statues, 4 flickers (main today: 261, a stride > walk_brisk > stride swap), treadmill 147 (limit 250; it varies run to run, main 65 to 73).

Video: `walkin_before.mp4` and `walkin_after.mp4` in the notes folder (a fixed camera beside cover, 14 s each).

## Sixes batting: the jump to the contact and the stroke's pace (2026-10-24, Nelson on live sixes-768169f)

"the warp means that if you move across your wicket left to right then play a shot scout jumps over to the area of contact?" and "hitting a shot seems to slow down, then play really late? It seems a bit glitchy?". Branch `sixes-stroke` (on `sixes-walkin`), not merged. Measured with `node tools/mechanics/sixes/stroke.mjs --seconds 90` (the demo innings: plain; `--noise 0.08`, the swing up to 80 ms early or late; `--across --noise 0.05`, Scout shuffles across his crease before he plays), before = `--bundle main`.

| Per stroke (swing to 0.4 s after contact) | Before (main) | After |
|---|---|---|
| Largest root move in one frame (plain) | 0.24 m (15 m/s) | 0.044 m (2.6 m/s) |
| Same, swing timing noise | 0.24 m | 0.04 m (max 0.065) |
| Same, after a move across | 0.38 m (23 m/s) | 0.07 m (p90 0.08; one stroke in 18 at 0.30 m, not seen again in 36 more) |
| Downswing clip rate, on time | 1.79x, then 1.0x at once | 1.54x, easing to 1.0x over 0.25 s |
| Backlift | cover_drive 0 to 0.35 s at 0.6x, then a hold until the swing | to its top (0.53 s) when the swing is due, at most 1.0x |
| Hit-stop on a middled drive (sim at 0.06x) | 67 ms | 33 ms (12 to 40 ms by quality) |
| Longest frame in a stroke | 17 ms | 17 ms (no load hitch) |

Causes:
- The jump: the root's step toward the contact used a smoothstep on the clip time, k = time / (tc - 0.15). The stroke clip starts at tc - 0.35, so k was 0.69 and the step was 78 percent done on the first frame. It is now spread over the downswing (from where the backlift was to 0.05 s before contact) and capped at 0.45 m (the Smash cap). The arms' warp reaches the rest.
- The pace: the backlift stopped at 0.35 s and held. The swing then jumped the clip to tc - 0.35 and played 0.35 s of clip over the sim's 0.2 s swing, then dropped to 1.0x at the contact, with the hit-stop between. So the stroke stalled, rushed, stopped and went on slower.
- No sim cause: the contact tick and the swing are the sim's own and unchanged. The hit-stop is presentation (main.js contactFeel); a ranked daily has none.

Video: `stroke_before.mp4` and `stroke_after.mp4` (a fixed camera at square leg, 10 s each).

## Smash facing while he moves (2026-10-24, the polish session's jitter numbers)

Branch `smash-gaits`. Visual only. `node tools/mechanics/smash/jitter.mjs --seconds 60` (the demo match is deterministic: two runs of the same build agree), before = `--ref` the commit before. The new `yawAccelDeg` is the change of the turn from one frame to the next: a turn that starts, stops or wobbles at once. `yawJerkDeg` counts a clean fast turn too (the walk frames are mostly the turn as he sets off, from the net to the travel line).

| Per clip | Turn per frame, p90 (deg) | Change of turn per frame, p90 / max (deg) |
|---|---|---|
| walk | 9.97 to 6.24 | 1.58 / 3.39 to 0.96 / 0.99 |
| shuffle_L / shuffle_R | 5.13 / 6.25 to 4.52 / 4.54 | 0.85 / 0.93 to 0.91 / 0.93; max 2.62 to 1.01 |
| sprint_carry | 5.45 to 6.89 | 0.93 / 3.28 to 0.91 / 1.00 |
| stride | 0.93 to 1.16 | max 5.63 to 1.00 |

What changed (render3d.js updatePlayer): the walk and run facing reads the ground velocity through a 0.12 s low-pass; outside strokes, dives, the run_turn and the slide, the facing turns on a critically damped spring (14 rad/s) with a top rate of 9 rad/s and a top change of rate of 60 rad/s2, and it takes over at the rate the stroke left. A fast turn now spreads over a few more frames (sprint's turn per frame p90 is higher for that reason). Contact gaps: within 0.01 m of before (raw), warp unchanged. Not changed: the racquet's turn against the body while walking (p90 about 530 to 600 deg/s) comes from the clip and the arm hold, not the facing.

## Camera pass, both games (2026-10-25, Nelson: "fix the camera work across all elements of play, especially seeing the whole field in cricket, and knowing whether to run or not after making a shot")

Branch `camera`: react 0798822 with main 34fff92 merged in (d01c53e), then d08276e (Sixes) and 7a524e1 (Smash). Visual only: no sim, no ranked replay change. Sixes targetCam and the presets stay the Grok rule (placement.test passes).

### Sixes (`tools/mechanics/sixes/camera.mjs --shots`: the demo bot plays round the wicket, aim 0 to 165 deg either side)
"Read" = seconds from contact until the ball, its fielder and the striker's crease are all in frame (8 percent margin) for 0.25 s.

| Desktop, 90 s | Before | After |
|---|---|---|
| Read, in front of square (median) | 0.12 s | 0.06 s |
| Read, square | 0.38 s | 0.42 s |
| Read, behind the wicket | never (4 of 5) | 0.02 s (a cut) |
| Ball out of frame, first 2 s after contact (p90) | 66 percent | 0 |
| Field seen before the release (most) | 20 percent | 100 percent (the over's first ball) |
| Aim turn after contact, p90 / max | 17 / 140 deg/s | 11 / 81 deg/s |
| Aim jerk after contact, p90 | 128 | 43 |

Phone (390 x 844): before, 2 drives and 2 square shots never read; after, every zone within 0.45 s. The other presets (high, side, broadcast, top): behind the wicket was never readable in 3 of the balls on side and broadcast; after, 0.01 to 0.02 s; the ball is never out of frame. Reduce motion: the camera never moves (eye and aim 0), it only cuts.

What changed (main.js, ahead of targetCam):
- readCam: after contact it frames the ball, where it will be fielded, the fielder who fields it and both creases on any screen shape. A drive that the batting view's own pull-out already shows keeps that view. Behind the wicket (past 115 deg from straight; 75 on a tall screen) it cuts to the far end, high, looking back at the batter, as television cuts to the wide shot.
- overviewCam: the first ball of each over and a new field open on the whole field for 1.2 s of the pre-roll, then a cut to the run-up. Hold F before the release to see it.
- The move: a critically damped spring with top speeds (the eye 45 m/s, or 1.2 times its distance a second in the read views; the aim 0.8 rad/s; the fov 60 deg/s). It was an exponential ease, which starts at its top speed (221 m/s, 3 m in the first frame of the pull-out).
- Reduce motion: a change of view is a cut, and the read views hold where they cut to.
- The keeper view (a ball through to the keeper) is unchanged. A nick or an edge is a hit, so it gets the far-end cut. Sixes has no in-game replay.

### Smash (`tools/mechanics/smash/camera.mjs`, 60 s per camera)
Share of rally frames with a player out of frame, before to after: Broadcast desktop 0 to 0; Broadcast phone 13 to 3 percent (camera.js: a tall screen at least 50 deg across, was 42); Follow phone 28 to 1 (follows Scout across more); Low 40 to 2 (lob 56 to 0; 6 m further back); Side 12 to 0 (further out); Top 27 to 0 (wider). The ball was in frame in every phase on Broadcast and Follow. Not changed: the change of ends' 180 deg orbit (about 2.2 s, peak about 120 deg/s; a cut under Reduce motion), during which the players walk out of frame for part of the turn.

Frames: `camera/` in the notes folder.

## Sixes camera fixes (2026-10-26, Nelson on live 4f6d299: "the camera got stuck in overhead after a four"; "the camera of a ball behind scout reverses 180 degrees, which is a bit disorienting")

Branch `camera-fix` from main 4f6d299. Visual only. Checked with `node tools/mechanics/sixes/camcheck.mjs --real --check` (the title's Play, a real innings; a page bot bats round the wicket and calls the next ball 4 s after each dead ball), on desktop and on a phone, and with `--check` on the demo. Three rules: the batting view at every release; no turn of the view's direction over 60 deg within 0.5 s after contact, cuts included; from 2.5 s after a hit ball is dead, the batting view.

- The 180 deg turn: the far-end cut for a ball behind the wicket looked back at the batter (179 deg in one frame on 6 of 26 phone balls). It is now a cut to a high view along the batting view's own direction (70 deg down; 78 on a tall screen), so the bowler stays up the screen and the keeper down it; behind the wicket the far crease is not framed (it put the camera 20 m higher). Worst turn within 0.5 s: 179 deg to 9 (desktop), 5 (phone). Behind the wicket still reads in 0.01 to 0.02 s; the ball is never out of frame.
- Stuck overhead: no delivery started in the wrong view, but after a four the high read view stayed up until the next ball was asked for. settleCam: 1.6 s after a hit ball is dead, back to the batting view (a cut from a far view, an ease from a near one). Every four in the real innings now ends base > read > settle; the batting view at all 22 releases.
- Not seen: a six (the bot hits along the ground); it takes the same dead-ball path.

## Candidates (Smash, measured in memory; nothing changed)

`node tools/mechanics/smash/candidate.js surfaces` (also `surfacesHalf`, `serveSpin`). Last run 2026-10-22:

| Candidate | ITF pace grass / carpet / hard / clay | Time between shots s, grass / carpet / hard / clay | Rally shots, grass / carpet / hard / clay | Scout's point share, grass / carpet / hard / clay |
|---|---|---|---|---|
| Now | 98 / 79 / 49 / 25 | 1.53 / 1.56 / 1.84 / 2.10 | 12.2 / 10.8 / 12.1 / 10.5 | 0.50 / 0.57 / 0.60 / 0.50 |
| `surfaces` (hard e 0.80 mu 0.62; grass e 0.74 mu 0.62; carpet e 0.78 mu 0.58) | 51 / 49 / 42 / 25 | 1.52 / 1.62 / 1.81 / 2.10 | 12.0 / 11.0 / 8.6 / 10.5 | 0.60 / 0.50 / 0.64 / 0.50 |
| `surfacesHalf` (hard as above; grass e 0.69 mu 0.46; carpet e 0.74 mu 0.50) | 75 / 63 / 42 / 25 | 1.53 / 1.62 / 1.81 / 2.10 | 13.0 / 12.5 / 8.6 / 10.5 | 0.54 / 0.55 / 0.64 / 0.50 |

80 points per surface each (Bjorn Boing and Steffi Grass, 25 ms noise), so the point shares move by about 0.05 by chance. The court pace hardly changes the tempo: the time between shots comes from where the players stand (`standBack`, `deep`) and the pace of the shots, not from the bounce. So the `surfaces` candidate makes the courts physically right at little cost to the feel; the fast-court feel stays with the court positions.

`serveSpin` (brush angles kick 29, slice 22 degrees): spin comes down to the pro values (slice 3467 rpm, kick 4509 rpm) but the serves get faster (slice 179, kick 169 km/h against the pro 161 and 138), because less brush means more of the swing goes into pace. It needs a lower head speed for those serves as well, so it is not ready.

## Sixes clips around contact

`node tools/mechanics/sixes/clips.mjs`. The stored contact point matches the bat's sweet spot at the contact frame in every clip (0 mm). Distance of the sweet spot from its contact position when the clip is that far off contact, drawn size:

| Clip | m per 10 ms | 50 ms early | 25 ms early | 25 ms late | 50 ms late |
|---|---|---|---|---|---|
| cover_drive | 0.018 | 0.629 | 0.204 | 0.136 | 0.39 |
| fdef | 0.022 | 0.178 | 0.087 | 0.02 | 0.037 |
| bdef | 0.022 | 0.16 | 0.094 | 0.012 | 0.022 |
| straight | 0.028 | 0.785 | 0.272 | 0.137 | 0.439 |
| ondrive | 0.011 | 0.662 | 0.194 | 0.148 | 0.467 |
| flick | 0.036 | 0.103 | 0.062 | 0.118 | 0.242 |
| glance | 0.045 | 0.546 | 0.18 | 0.067 | 0.137 |
| cut | 0.06 | 0.762 | 0.305 | 0.044 | 0.149 |
| latecut | 0.048 | 0.572 | 0.193 | 0.046 | 0.091 |
| pull | 0.038 | 0.299 | 0.113 | 0.092 | 0.191 |
| hook | 0.039 | 0.144 | 0.081 | 0.143 | 0.358 |
| bpunch | 0.042 | 0.832 | 0.327 | 0.164 | 0.475 |
| slog | 0.126 | 0.752 | 0.31 | 0.329 | 0.723 |

## Measured tables

<!-- bench:start -->
_Generated by `node tools/mechanics/run.mjs` on 2026-10-22. Do not edit by hand: rerun the bench._

#### Smash: the ITF court pace test (30 m/s, 16 degrees, no spin)

| Surface | e | mu | CPR | Speed kept | Angle out |
|---|---|---|---|---|---|
| grass | 0.62 | 0.3 | 97.9 | 0.84 | 11.8 deg |
| carpet | 0.69 | 0.4 | 78.7 | 0.8 | 13.7 deg |
| hard | 0.76 | 0.58 | 48.9 | 0.71 | 17.2 deg |
| clay | 0.79 | 0.78 | 25.4 | 0.62 | 20.6 deg |

#### Smash: rally balls on each surface (hit from 1 m behind the far baseline at a deep target)

| Surface | Ball | Launch km/h | rpm | Net clearance m | In km/h | Angle in | Out km/h | Kept | Angle out | Bounce apex m | Height at baseline m |
|---|---|---|---|---|---|---|---|---|---|---|---|
| grass | topspin | 108 | 2500 | 1.08 | 70 | 20.3 | 56 | 0.8 | 16 | 0.72 | 0.56 |
| grass | heavy | 97 | 3600 | 1.53 | 64 | 25 | 55 | 0.86 | 18 | 0.86 | 0.64 |
| grass | flat | 119 | 700 | 0.57 | 77 | 14.8 | 66 | 0.86 | 11 | 0.49 | 0.39 |
| grass | slice | 94 | -1800 | 0.51 | 61 | 14.7 | 53 | 0.86 | 10.9 | 0.44 | 0.36 |
| carpet | topspin | 108 | 2500 | 1.08 | 70 | 20.3 | 55 | 0.77 | 18.1 | 0.86 | 0.65 |
| carpet | heavy | 97 | 3600 | 1.53 | 64 | 25 | 56 | 0.87 | 19.6 | 1.03 | 0.71 |
| carpet | flat | 119 | 700 | 0.57 | 77 | 14.8 | 62 | 0.81 | 12.7 | 0.58 | 0.45 |
| carpet | slice | 94 | -1800 | 0.51 | 61 | 14.7 | 50 | 0.81 | 12.6 | 0.5 | 0.41 |
| hard | topspin | 108 | 2500 | 1.08 | 70 | 20.3 | 55 | 0.78 | 20 | 1.06 | 0.74 |
| hard | heavy | 97 | 3600 | 1.53 | 64 | 25 | 56 | 0.88 | 21.7 | 1.26 | 0.81 |
| hard | flat | 119 | 700 | 0.57 | 77 | 14.8 | 56 | 0.73 | 15.8 | 0.71 | 0.55 |
| hard | slice | 94 | -1800 | 0.51 | 61 | 14.7 | 45 | 0.73 | 15.7 | 0.56 | 0.49 |
| clay | topspin | 108 | 2500 | 1.08 | 70 | 20.3 | 55 | 0.79 | 20.6 | 1.11 | 0.76 |
| clay | heavy | 97 | 3600 | 1.53 | 64 | 25 | 57 | 0.88 | 22.3 | 1.33 | 0.84 |
| clay | flat | 119 | 700 | 0.57 | 77 | 14.8 | 51 | 0.66 | 18.1 | 0.77 | 0.62 |
| clay | slice | 94 | -1800 | 0.51 | 61 | 14.7 | 36 | 0.58 | 20.5 | 0.57 | 0.55 |

#### Smash: serves (Scout, perfect timing, Cabbagehead; opponents' first and second serves)

| Serve | km/h | rpm | Net clearance m | To the bounce s | Bounce apex m |
|---|---|---|---|---|---|
| flat@0.3 | 132 | 705 | 0.33 | 0.56 | 1.09 |
| flat@0.6 | 158 | 843 | 0.29 | 0.48 | 1.07 |
| flat@1 | 192 | 1026 | 0.27 | 0.4 | 1.08 |
| slice@0.3 | 113 | 3369 | 0.5 | 0.66 | 1.15 |
| slice@0.6 | 135 | 4027 | 0.41 | 0.57 | 1.12 |
| slice@1 | 164 | 4905 | 0.36 | 0.48 | 1.12 |
| kick@0.3 | 105 | 3933 | 0.78 | 0.71 | 1.35 |
| kick@0.6 | 125 | 4701 | 0.66 | 0.61 | 1.35 |
| kick@1 | 152 | 5726 | 0.63 | 0.51 | 1.34 |

| Opponent serve | km/h | rpm |
|---|---|---|
| dusty 1 | 122 | 1400 |
| dusty 2 | 97 | 3451 |
| borg 1 | 169 | 1400 |
| borg 2 | 137 | 4012 |
| chewitt 1 | 158 | 1400 |
| chewitt 2 | 130 | 4488 |
| martina 1 | 180 | 1400 |
| martina 2 | 144 | 3478 |
| chomp 1 | 166 | 1400 |
| chomp 2 | 133 | 4505 |
| furry 1 | 176 | 1400 |
| furry 2 | 137 | 3766 |
| pete 1 | 209 | 1400 |
| pete 2 | 162 | 3432 |
| steffi 1 | 187 | 1400 |
| steffi 2 | 148 | 3717 |

Aerodynamics: drag coefficient 0.56; lift coefficient S=0.1 0.08, S=0.2 0.14, S=0.3 0.19, S=0.5 0.25; a 180 km/h serve covers 18 m in 0.45 s and keeps 0.69 of its speed.

#### Smash: shots in real rallies (reading bot, 25 ms timing noise, against Bjorn Boing and Steffi Grass)

| Surface | Hitter | FH km/h | BH km/h | p90 km/h | Topspin rpm | Slice rpm | Net clearance median m (p10-p90) | Contact height m | Time between shots s |
|---|---|---|---|---|---|---|---|---|---|
| grass | Scout | 98 | 97 | 118 | 2600 | - | 1.77 (0.4-2.77) | 0.7 | 1.56 |
| grass | opponent | 104 | 92 | 145 | 2639 | 2113 | 1.34 (0.4-3.6) | 0.9 | 1.56 |
| carpet | Scout | 98 | 98 | 118 | 2458 | - | 1.81 (0.55-2.63) | 0.77 | 1.6 |
| carpet | opponent | 107 | 92 | 145 | 2303 | 2119 | 1.22 (0.51-3.7) | 1.1 | 1.6 |
| hard | Scout | 96 | 95 | 120 | 2648 | - | 2.25 (0.91-6.63) | 1.01 | 1.84 |
| hard | opponent | 110 | 104 | 145 | 2099 | 2126 | 1.58 (0.71-3.7) | 1.52 | 1.84 |
| clay | Scout | 101 | 99 | 145 | 2558 | - | 2.32 (0.87-6.09) | 1.07 | 2.13 |
| clay | opponent | 106 | 95 | 136 | 2752 | 2138 | 2.38 (0.91-4.65) | 1.35 | 2.13 |

#### Smash: the timing window, plus or minus ms (sim formula)

| Helper | drive | flat | slice | lob | drop | volley | smash | half-volley | block | drive W | drive S |
|---|---|---|---|---|---|---|---|---|---|---|---|
| beginner | 160 | 140 | 172 | 168 | 144 | 152 | 148 | 128 | 184 | 144 | 176 |
| intermediate | 130 | 106 | 145 | 140 | 111 | 120 | 115 | 91 | 159 | 111 | 150 |
| advanced | 105 | 79 | 121 | 116 | 84 | 95 | 89 | 63 | 137 | 84 | 126 |
| elite | 100 | 75 | 115 | 110 | 80 | 90 | 85 | 60 | 130 | 80 | 120 |

| Helper | Serve flat (W) | slice | kick (S) | no footwork |
|---|---|---|---|---|
| beginner | 178 | 192 | 216 | 192 |
| intermediate | 138 | 156 | 185 | 156 |
| advanced | 107 | 126 | 158 | 126 |
| elite | 102 | 120 | 150 | 120 |

#### Smash: measured windows on machine balls (swing that many ms late; hit = contact on at least half the balls, in = lands in)

| Helper | Stroke | Hit from..to ms | In from..to ms | Sideways metres per 10 ms |
|---|---|---|---|---|
| beginner | drive | -150..150 | -110..100 | 0.22 |
| beginner | flat | -140..130 | -110..100 | 0.22 |
| beginner | slice | -150..150 | -110..100 | 0.22 |
| beginner | volley | -150..140 | -150..140 | 0.02 |
| beginner | lob | -150..150 | -110..100 | 0.21 |
| intermediate | drive | -130..120 | -80..70 | 0.3 |
| intermediate | flat | -110..100 | -80..70 | 0.3 |
| intermediate | slice | -140..130 | -80..70 | 0.3 |
| intermediate | volley | -110..110 | -110..110 | 0.03 |
| intermediate | lob | -140..130 | -80..70 | 0.3 |
| advanced | drive | -110..100 | -60..50 | 0.39 |
| advanced | flat | -80..70 | -60..50 | 0.39 |
| advanced | slice | -120..110 | -60..50 | 0.39 |
| advanced | volley | -90..80 | -90..80 | 0.04 |
| advanced | lob | -110..110 | -60..50 | 0.38 |
| elite | drive | -100..90 | -60..40 | 0.43 |
| elite | flat | -80..70 | -60..40 | 0.43 |
| elite | slice | -110..110 | -60..40 | 0.43 |
| elite | volley | -80..80 | -80..80 | 0.05 |
| elite | lob | -110..100 | -60..40 | 0.42 |

What the player sees: the ring is green for plus or minus 25 ms at every helper and stroke, the tutorial says "Let go" for 25 ms, and the feedback says PERFECT within 20 ms.

#### Smash: frame rate (a human at 25 ms timing noise; the game loop stamps an input with the tick of the previous frame)

| fps | Mean shift now ms | Added spread now ms | Mean shift with event-time stamping ms | Added spread then ms | Frames the green ring shows |
|---|---|---|---|---|---|
| 30 | -18.8 | 9.7 | -9.8 | 3.5 | 1.5 |
| 45 | -13.1 | 6.9 | -8.7 | 4.5 | 2.3 |
| 60 | -10.4 | 5.3 | -7.7 | 4.5 | 3 |
| 120 | -6.2 | 1 | -4.1 | 1.1 | 6 |

#### Smash: the touch swipe read at different frame rates (8 frame phases each)

| Gesture | 120 fps | 60 fps | 45 fps | 30 fps |
|---|---|---|---|---|
| steady swipe up (topspin) | drive 0.45 x8 | drive 0.45 x8 | drive 0.45 x8 | drive 0.45 x8 |
| whip at the end (heavy topspin) | drive 0.83 x6, drive 0.82 x2 | drive 0.83 x3, drive 0.82 x4, drive 0.81 x1 | drive 0.83 x3, drive 0.82 x2, drive 0.81 x2, drive 0.8 x1 | drive 0.83 x2, drive 0.82 x2, drive 0.81 x1, drive 0.8 x1, drive 0.79 x1, drive 0.78 x1 |
| stop before release (flat) | flat x8 | flat x8 | flat x8 | flat x8 |
| hook down at the end (slice) | slice x8 | slice x8 | slice x8 | slice x8 |
| short hook (drop) | drop x8 | drop x8 | drop x8 | drop x8 |
| pull back (lob) | lob x8 | lob x8 | lob x8 | lob x8 |

#### Smash: share of points Scout wins (reading bot at 15 / 25 / 40 ms timing noise, the tier's own helper)

| Opponent | grass | carpet | hard | clay |
|---|---|---|---|---|
| dusty | 1 / 0.98 / 0.92 | 1 / 0.98 / 0.95 | 1 / 0.98 / 0.97 | 1 / 0.98 / 0.92 |
| borg | 0.97 / 0.82 / 0.62 | 0.98 / 0.87 / 0.78 | 0.92 / 0.85 / 0.55 | 0.87 / 0.7 / 0.6 |
| chewitt | 0.91 / 0.78 / 0.6 | 0.97 / 0.82 / 0.6 | 0.85 / 0.68 / 0.32 | 0.93 / 0.78 / 0.6 |
| martina | 0.73 / 0.62 / 0.42 | 0.76 / 0.58 / 0.4 | 0.8 / 0.58 / 0.4 | 0.72 / 0.72 / 0.5 |
| chomp | 0.6 / 0.42 / 0.4 | 0.4 / 0.23 / 0.3 | 0.48 / 0.32 / 0.18 | 0.46 / 0.28 / 0.18 |
| furry | 0.77 / 0.57 / 0.47 | 0.8 / 0.73 / 0.55 | 0.73 / 0.65 / 0.38 | 0.78 / 0.65 / 0.43 |
| pete | 0.5 / 0.32 / 0.25 | 0.63 / 0.37 / 0.27 | 0.63 / 0.5 / 0.3 | 0.63 / 0.53 / 0.23 |
| steffi | 0.4 / 0.27 / 0.17 | 0.59 / 0.33 / 0.18 | 0.64 / 0.38 / 0.32 | 0.71 / 0.38 / 0.2 |

| Opponent | grass tiebreak | carpet tiebreak | hard tiebreak | clay tiebreak |
|---|---|---|---|---|
| dusty | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| borg | 1 / 1 / 0.82 | 1 / 1 / 0.99 | 1 / 1 / 0.65 | 1 / 0.95 / 0.79 |
| chewitt | 1 / 0.99 / 0.79 | 1 / 1 / 0.79 | 1 / 0.93 / 0.07 | 1 / 0.99 / 0.79 |
| martina | 0.97 / 0.82 / 0.25 | 0.99 / 0.75 / 0.21 | 1 / 0.75 / 0.21 | 0.96 / 0.96 / 0.5 |
| chomp | 0.79 / 0.27 / 0.21 | 0.2 / 0.01 / 0.05 | 0.44 / 0.07 / 0 | 0.39 / 0.04 / 0 |
| furry | 0.99 / 0.7 / 0.4 | 1 / 0.97 / 0.65 | 0.97 / 0.89 / 0.18 | 0.99 / 0.89 / 0.3 |
| pete | 0.5 / 0.07 / 0.02 | 0.86 / 0.14 / 0.03 | 0.86 / 0.5 / 0.05 | 0.86 / 0.6 / 0.01 |
| steffi | 0.21 / 0.03 / 0 | 0.75 / 0.09 / 0 | 0.88 / 0.18 / 0.07 | 0.96 / 0.18 / 0 |

| Surface | Rally length (shots) | p90 | Time between shots s | p10 | p90 |
|---|---|---|---|---|---|
| grass | 9.9 | 25 | 1.62 | 0.98 | 2.24 |
| carpet | 9.9 | 25 | 1.71 | 1.04 | 2.42 |
| hard | 9.8 | 24 | 1.95 | 1.11 | 3.19 |
| clay | 8.7 | 21 | 2.13 | 1.12 | 3.78 |

Misses: of 8177 Scout groundstrokes, 5756 were inside the green band (plus or minus 25 ms); 3% of those still lost the point on that shot: net (scatter) 6, long 23, wide 111, frame 40. All errors: wide 604, net (scatter) 8, long 33, frame 60. Swings with no contact: MISSED: out of reach 39.

#### Smash: animation against the sim (real renderer, 60 fps; distance from the racquet's string-bed centre to the ball at the contact tick, m)

| Clip | Contacts | Median | p90 | Timing error 10 ms or less | Timing error 30 ms or more | Without the warp: median |
|---|---|---|---|---|---|---|
| serve | 27 | 0.047 | 0.047 | 0.047 | 0.047 | 0.591 |
| forehand | 113 | 0.047 | 0.466 | 0.047 | 0.048 | 0.385 |
| backhand | 70 | 0.013 | 0.532 | 0.013 | 0.012 | 0.383 |
| smash | 38 | 0.039 | 0.047 | 0.039 | 0.034 | 0.869 |
| backhand_slice | 41 | 0.012 | 0.028 | 0.012 | 0.199 | 0.409 |
| forehand_low | 38 | 0.058 | 0.081 | 0.057 | 0.059 | 0.323 |
| backhand_low | 34 | 0.024 | 0.039 | 0.024 | 0.038 | 0.201 |

Clip choice: 0 of 361 contacts drew a different stroke clip from the shot the sim played. The first drawn frame after a contact (racquet to ball, m): 30 fps median 0.425, p90 0.892; 45 fps median 0.284, p90 0.545; 60 fps median 0.21, p90 0.448.

| Clip | Planted-toe frames | Toe drift median mm per 60 fps frame | p95 | max |
|---|---|---|---|---|
| ready | 60566 | 0.1 | 33.9 | 1631.3 |
| idle | 6001 | 0.1 | 13.9 | 1713 |
| serve | 2161 | 11.7 | 103.9 | 509.6 |
| split_step | 4890 | 6 | 38.4 | 278.8 |
| shuffle_L | 2162 | 21.6 | 84.9 | 197.9 |
| run | 783 | 61.1 | 152.6 | 291.6 |
| sprint | 8060 | 34.4 | 151.2 | 353 |
| forehand | 8177 | 40.8 | 132.5 | 372.6 |
| walk | 2249 | 42.3 | 115.4 | 369.4 |
| run_turn | 4709 | 44 | 133 | 302.2 |
| backhand | 4663 | 43.8 | 119.4 | 347.6 |
| shuffle_R | 2279 | 24.5 | 127.8 | 238.1 |
| smash | 1565 | 12.2 | 106.3 | 293.8 |
| celebrate | 591 | 0 | 51.6 | 91.6 |
| backhand_slice | 2015 | 38.6 | 110.6 | 382.6 |
| backhand_low | 2546 | 39.9 | 100.3 | 349 |
| groan | 2271 | 0 | 21.2 | 197.8 |
| forehand_low | 2666 | 38.9 | 116.1 | 275 |
| slide | 3058 | 34.6 | 179.2 | 285.9 |

| Gait | Frames | Planted toe speed median m/s | Ground speed median m/s | Slip share (toe / ground) | Facing the run, steady gait | Facing away (over 0.5 rad) | In a gait cross-fade |
|---|---|---|---|---|---|---|---|
| shuffle_L | 926 | 0.86 | 1.29 | 0.608 | - | 0.608 | 0.688 |
| run | 81 | 1.721 | 0 | 4.44 | - | 5.743 | 0.511 |
| sprint | 5126 | 1.225 | 6 | 0.204 | 0.084 | 0.74 | 0.529 |
| walk | 406 | 0.7 | 1.95 | 0.362 | - | 0.362 | 0.362 |
| shuffle_R | 910 | 0.968 | 1.37 | 0.631 | 2.481 | 0.63 | 0.655 |

| Clip | Grounded toe speed in place at 1x, m/s (drawn size) | Share of frames with a toe down | scout_anims.json speed x 1.45 |
|---|---|---|---|
| walk | 0.643 | 0.64 | 0.644 |
| run | 1.329 | 0.44 | 1.33 |
| sprint | 4.869 | 0.27 | 4.943 |
| shuffle_L | 1.105 | 0.64 | 1.105 |
| shuffle_R | 1.105 | 0.64 | 1.105 |

Pops at clip changes: the largest second difference of a key bone per 60 fps frame is 1.65 m at a clip change (p99 0.727) against p99 0.516 in steady play; 2 of 8046 clip changes are above 3x the steady p99.

#### Sixes: deliveries (ball left alone; swing and drift = sideways metres at the bounce, seam and turn = degrees off the pitch)

| Bowler @ ground | km/h (2-98%) | Release m | Swing cm | Drift cm | Seam deg (p90) | Turn deg | Pitch COR | Speed kept | To the front plane s | Height at stumps m |
|---|---|---|---|---|---|---|---|---|---|---|
| machine @ aussie | 83 (83-83) | 2 | - | - | 0 (0) | - | 0.65 | 0.94 | 0.82 | 0.63 |
| trundler @ aussie | 108 (92-111) | 2.1 | 26 | - | 0.33 (0.61) | - | 0.68 | 0.93 | 0.63 | 0.64 |
| quick @ aussie | 133 (117-138) | 2.2 | 27 | - | 0.35 (0.63) | - | 0.73 | 0.92 | 0.52 | 0.72 |
| offspin @ aussie | 79 (79-79) | 2 | - | 26 | - | off -10.9, arm 2.6 | 0.57 | 0.8 | 0.88 | 0.65 |
| clubspin @ aussie | 76 (76-76) | 1.95 | - | 7 | - | off -2.9, arm 0.9 | 0.59 | 0.83 | 0.93 | 0.7 |
| express @ aussie | 152 (129-159) | 2.3 | 26 | - | 0.25 (0.47) | - | 0.78 | 0.93 | 0.45 | 0.77 |
| legspin @ aussie | 76 (76-76) | 2 | - | 31 | - | leg 11, googly -12.2, top 1.6 | 0.59 | 0.78 | 0.93 | 0.76 |
| mystery @ aussie | 94 (94-94) | 2 | - | 6 | - | off -3.3, carrom 3.1, top 0.2 | 0.61 | 0.84 | 0.75 | 0.67 |
| bouncer @ aussie | 155 (132-161) | 2.3 | 20 | - | 0.36 (0.65) | - | 0.85 | 0.94 | 0.45 | 1.91 |
| machine @ english | 83 (83-83) | 2 | - | - | 0 (0) | - | 0.52 | 0.93 | 0.82 | 0.46 |
| trundler @ english | 108 (92-111) | 2.1 | 42 | - | 0.47 (0.86) | - | 0.55 | 0.92 | 0.63 | 0.47 |
| quick @ english | 133 (117-138) | 2.2 | 44 | - | 0.49 (0.9) | - | 0.59 | 0.91 | 0.52 | 0.57 |
| offspin @ english | 79 (79-79) | 2 | - | 26 | - | off -10.8, arm 2.6 | 0.46 | 0.76 | 0.89 | 0.47 |
| clubspin @ english | 76 (76-76) | 1.95 | - | 7 | - | off -2.8, arm 0.8 | 0.48 | 0.8 | 0.93 | 0.47 |
| express @ english | 152 (129-159) | 2.3 | 42 | - | 0.35 (0.66) | - | 0.63 | 0.91 | 0.45 | 0.61 |
| legspin @ english | 76 (76-76) | 2 | - | 31 | - | leg 10.9, googly -12.1, top 1.5 | 0.48 | 0.74 | 0.94 | 0.54 |
| mystery @ english | 94 (94-94) | 2 | - | 6 | - | off -3.2, carrom 3, top 0.2 | 0.49 | 0.81 | 0.75 | 0.49 |
| bouncer @ english | 155 (132-161) | 2.3 | 32 | - | 0.5 (0.92) | - | 0.68 | 0.92 | 0.45 | 1.51 |
| machine @ subcontinent | 83 (83-83) | 2 | - | - | 0 (0) | - | 0.48 | 0.91 | 0.82 | 0.41 |
| trundler @ subcontinent | 108 (92-111) | 2.1 | 20 | - | 0.21 (0.38) | - | 0.51 | 0.9 | 0.63 | 0.43 |
| quick @ subcontinent | 133 (117-138) | 2.2 | 21 | - | 0.22 (0.39) | - | 0.55 | 0.89 | 0.52 | 0.52 |
| offspin @ subcontinent | 79 (79-79) | 2 | - | 26 | - | off -19.3, arm 4.8 | 0.42 | 0.72 | 0.9 | 0.42 |
| clubspin @ subcontinent | 76 (76-76) | 1.95 | - | 7 | - | off -5.1, arm 1.5 | 0.44 | 0.75 | 0.95 | 0.4 |
| express @ subcontinent | 152 (129-159) | 2.3 | 20 | - | 0.15 (0.29) | - | 0.58 | 0.89 | 0.46 | 0.57 |
| legspin @ subcontinent | 76 (76-76) | 2 | - | 31 | - | leg 19.7, googly -21.6, top 2.9 | 0.44 | 0.69 | 0.95 | 0.47 |
| mystery @ subcontinent | 94 (94-94) | 2 | - | 5 | - | off -5.8, carrom 5.4, top 0.4 | 0.46 | 0.76 | 0.76 | 0.43 |
| bouncer @ subcontinent | 155 (132-161) | 2.3 | 16 | - | 0.22 (0.4) | - | 0.63 | 0.9 | 0.45 | 1.4 |

| Pace bowler @ ground | full (0-3.5 m) | good (3.5-6 m) | back of a length (6-8 m) | short (8-12 m) |
|---|---|---|---|---|
| machine @ aussie | 0.48 m | 0.66 m | - | - |
| trundler @ aussie | 0.39 m | 0.66 m | - | - |
| quick @ aussie | 0.36 m | 0.7 m | - | 1.67 m |
| express @ aussie | 0.32 m | 0.75 m | 0.96 m | 2.13 m |
| bouncer @ aussie | 0.4 m | 0.83 m | 1.01 m | 2.27 m |
| machine @ english | 0.37 m | 0.47 m | - | - |
| trundler @ english | 0.31 m | 0.5 m | - | - |
| quick @ english | 0.28 m | 0.54 m | - | 1.26 m |
| express @ english | 0.26 m | 0.59 m | 0.75 m | 1.67 m |
| bouncer @ english | 0.33 m | 0.67 m | 0.79 m | 1.77 m |
| machine @ subcontinent | 0.33 m | 0.42 m | - | - |
| trundler @ subcontinent | 0.29 m | 0.45 m | - | - |
| quick @ subcontinent | 0.26 m | 0.5 m | - | 1.15 m |
| express @ subcontinent | 0.24 m | 0.55 m | 0.7 m | 1.54 m |
| bouncer @ subcontinent | 0.3 m | 0.61 m | 0.74 m | 1.64 m |

#### Sixes: bat on ball (QA lab ball at 135 km/h, ideal guard; exit km/h and the result at 30 ms early / on time / 30 ms late)

no assist:

| Shot | -30 ms | 0 ms | +30 ms |
|---|---|---|---|
| fdef | 12 km/h, launch -3, fielded by point | 12 km/h, launch -3, fielded by point | 12 km/h, launch -3, fielded by point |
| bdef | 12 km/h, launch -6, fielded by point | 12 km/h, launch -6, fielded by point | 12 km/h, launch -6, fielded by point |
| straight | 86 km/h, launch -4, fielded by mid-on | 147 km/h, launch -2, FOUR | 86 km/h, launch -4, fielded by mid-off |
| cover | 81 km/h, launch -3, FOUR | 136 km/h, launch -2, fielded by cover | 70 km/h, launch -2, fielded by cover |
| ondrive | 77 km/h, launch -3, fielded by mid-on | 137 km/h, launch -2, FOUR | 82 km/h, launch -4, fielded by mid-on |
| flick | 38 km/h, launch 1, fielded by square leg | 76 km/h, launch -1, fielded by square leg | 51 km/h, launch -3, fielded by square leg |
| bpunch | 73 km/h, launch -5, fielded by mid-off | 109 km/h, launch -3, FOUR | 67 km/h, launch -4, fielded by cover |
| cut | 58 km/h, launch 0, fielded by point | 108 km/h, launch 1, FOUR | 43 km/h, launch 3, fielded by gully |
| latecut | 37 km/h, launch 3, fielded by gully | 70 km/h, launch 3, fielded by gully | 36 km/h, launch 3, fielded by second slip |
| fcut | 59 km/h, launch 10, fielded by point | 105 km/h, launch 10, FOUR | 44 km/h, launch 12, fielded by point |
| pull | 86 km/h, launch 2, fielded by square leg | 84 km/h, launch 1, fielded by square leg | 24 km/h, launch 0, fielded by square leg |
| hook | 82 km/h, launch 3, FOUR | 79 km/h, launch 3, FOUR | 21 km/h, launch 4, fielded by keeper |
| loftdrive | 96 km/h, launch 41, FOUR | 162 km/h, launch 40, SIX | 95 km/h, launch 41, FOUR |
| glance | 89 km/h, launch 2, fielded by fine leg | 91 km/h, launch 0, FOUR | 84 km/h, launch -1, FOUR |
| slog | 81 km/h, launch 41, FOUR | 131 km/h, launch 40, SIX | 70 km/h, launch 40, fielded by point |

Hints:

| Shot | -30 ms | 0 ms | +30 ms |
|---|---|---|---|
| fdef | 12 km/h, launch -3, fielded by point | 12 km/h, launch -3, fielded by point | 12 km/h, launch -3, fielded by point |
| bdef | 12 km/h, launch -6, fielded by point | 12 km/h, launch -6, fielded by point | 12 km/h, launch -6, fielded by point |
| straight | 116 km/h, launch -3, fielded by mid-on | 147 km/h, launch -2, FOUR | 116 km/h, launch -3, fielded by mid-off |
| cover | 109 km/h, launch -2, FOUR | 136 km/h, launch -2, fielded by cover | 101 km/h, launch -2, fielded by cover |
| ondrive | 106 km/h, launch -3, FOUR | 137 km/h, launch -2, FOUR | 109 km/h, launch -3, fielded by mid-on |
| flick | 55 km/h, launch 0, fielded by square leg | 76 km/h, launch -1, fielded by square leg | 65 km/h, launch -2, fielded by square leg |
| bpunch | 95 km/h, launch -4, fielded by mid-off | 112 km/h, launch -3, FOUR | 90 km/h, launch -3, FOUR |
| cut | 85 km/h, launch 0, fielded by point | 109 km/h, launch 1, FOUR | 75 km/h, launch 2, fielded by gully |
| latecut | 53 km/h, launch 3, fielded by gully | 70 km/h, launch 3, fielded by gully | 53 km/h, launch 3, fielded by second slip |
| fcut | 82 km/h, launch 10, CAUGHT (point) | 105 km/h, launch 10, FOUR | 72 km/h, launch 11, fielded by gully |
| pull | 96 km/h, launch 2, fielded by square leg | 95 km/h, launch 2, fielded by square leg | 54 km/h, launch 1, fielded by square leg |
| hook | 91 km/h, launch 3, FOUR | 90 km/h, launch 3, FOUR | 49 km/h, launch 3, fielded by square leg |
| loftdrive | 129 km/h, launch 40, SIX | 162 km/h, launch 40, SIX | 128 km/h, launch 40, SIX |
| glance | 90 km/h, launch 2, fielded by fine leg | 91 km/h, launch 0, FOUR | 86 km/h, launch -1, FOUR |
| slog | 107 km/h, launch 40, SIX | 131 km/h, launch 40, SIX | 99 km/h, launch 40, SIX |

Boundary 60 m from the pitch centre at every ground. Exit speed that just clears it: 20 deg 124 km/h, 30 deg 107 km/h, 40 deg 101 km/h, 50 deg 102 km/h. A perfect lofted drive leaves at 162 km/h (peak height 41 m).

#### Sixes: timing

| Helper | Assist level | Sigma ms | Half bat speed at ms | Miss beyond ms | Ring green ms |
|---|---|---|---|---|---|
| beginner | 1.6 | 87.8 | 73.1 | 224 | - |
| intermediate | 0.6 | 55.4 | 46.2 | 140 | - |
| advanced | 0.35 | 47.3 | 39.4 | 140 | - |
| elite | 0.1 | 39.2 | 32.7 | 140 | - |

| Bat | Swing at speed 0.5, ms | The ring assumes, ms |
|---|---|---|
| hopaburra | 269 | 270 |
| greynibbles | 246 | 270 |
| mrb | 299 | 270 |

| fps | Mean shift ms | Added spread ms |
|---|---|---|
| 30 | -18.7 | 9.6 |
| 45 | -13.5 | 6.2 |
| 60 | -10.3 | 5.6 |

#### Sixes: difficulty (sixes/qa_tiers.js rollup)

```
qa_tiers rollup: 2000 balls per bowler

--- tier rollup (human bot: timing σ 32 ms, line σ 7 cm, 8% misjudged length, 10% impatient slog; auto-run) ---
beginner       RPB 2.24 (target 2.1) out% 0.3 (target 1%) {"4":558,"6":39,"1-3":1315,"dot":82,"BOWLED":4,"CAUGHT":2}
intermediate   RPB 1.51 (target 1.6) out% 6.0 (target 6%) {"4":685,"6":62,"1-3":2130,"dot":883,"BOWLED":72,"CAUGHT":160,"LBW":8}
advanced       RPB 1.28 (target 1.2) out% 9.9 (target 10%) {"4":912,"6":104,"1-3":2248,"dot":2139,"CAUGHT":507,"BOWLED":86,"LBW":4}
elite          RPB 0.93 (target 1) out% 12.7 (target 15%) {"4":380,"6":51,"dot":2280,"1-3":2527,"BOWLED":195,"CAUGHT":562,"LBW":5}
let-offs (beginner assist): 0 nudged just over, 12 just past · hit the stumps but not out: 0 · unrealistic result text: 0
```

<!-- bench:end -->
