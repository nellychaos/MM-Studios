# Scout Smash — Game Design Doc (v0.5)

*A top-down, physics-driven cricket batting game for Reddit (Devvit Web). Starring Scout, the MagicMarkets orange rabbit. Published by u/magicmarkets.*

## Changelog
- **v0.8 (2026-10-16)**: batting retune (Nelson's decisions).
  - **Edges**: edgeAbs 7 cm from bat centre (was 16 cm). Thin nicks carry to keeper/slips; fat edges stay down.
  - **Dismissals**: LBW (ball-tracking + umpire's call), stumpings off spin (past popping crease), run-outs.
  - **Running**: player-controlled go/back with strike rotation; auto-judge fallback when no call.
  - **Bowler line**: seeded lineSpread scaled by tier (machine tight → legspin wide).
  - **Camera**: default lower/tighter 3/4; stronger ball shadow + faint trail; power-based post-contact pull retained.
  - **Tier targets** (good-player bot, ±40 ms ±10 cm gauss): see QA_TIERS_v14.txt / QA_LOG_batting.md.
- **v0.7 (2026-10-15)**: fixed the "reversed" animation.
  - **Cause**: v0.6 changed the bat-orientation helper to keep the face normal exact for *every* bat key, not just contact. On back-lift, top-of-swing and finish keys the face hint is only approximate, so the blade axis got re-derived from it. That swung the finishes and back-lift to the wrong places: the back-lift toe went over the leg side of the body instead of toward the slips, and the follow-throughs came out mirrored or twisted.
  - **Fix**: the exact-face mode is now used only at contact. Keys keep the blade axis exact.
  - **Head**: the head turn was only about 85% of the way and, in the pose viewer, aimed at the contact point. Scout looked off toward point in profile rather than at the bowler. The head now completes its turn and watches the bowler's hand until the swing.
  - **Cut**: re-shaped to come down from above the off side (steeper blade, shorter arc).
  - **Audit**: the conventions and rig audit is now an automated test (§16.3). Added a broadcast front-on camera to the game cameras (C cycles) and as the pose viewer's default angle (P).
- **v0.6 (2026-10-15)**: batting realism and bat accuracy pass, plus a second swing scheme.
  - **Bat face from the sim**: `Sim.faceDir` (a pure refactor; the outcome fingerprint is unchanged) is the single source of the face. It gives the azimuth (aim + timing skew) and the launch elevation. The face elevation is the launch angle minus a documented path lift (`faceLiftDeg`), so the handle is ahead on drives and defence and the face rolls over on cut and pull.
  - **Bat geometry**: the face normal is kept exact and the blade axis is made perpendicular to it. Tests show face error 0.000° at contact and 0.000° face-to-swing-plane through the arc, with the strike point within 0.0 cm. Over 166 real sim hits the rendered face azimuth is within 0.45° of the ball's exit direction.
  - **Swing**: per-shot top-of-swing bat keys, a swing arc about a pivot up the handle so the face stays square to the plane, and a twist that previews the drag aim on the bat face. Pose-viewer overlay shows the face normal (yellow), the sim face (green) and the swing plane (blue).
  - **Scout**: scaled ×1.4 so the sim contact heights land on the right body parts. Contact height is now the ball's height at the plane.
  - **Shot fixes**: cut at waist/chest, pull at chest, hook above the shoulder in its own pose. Defence decelerates into a soft-hands contact exactly at the contact time, with the front pad beside the bat.
  - **Body**: knee bend, front-knee flex, back-foot rise, foot lift and plant, back-foot pivot, wrist roll and bottom-hand release.
  - **Flick swing scheme** (K), see §3.2.
- **v0.5 (2026-10-15)** — Renderer ported to **Three.js** (r169 vendored in `prototype/vendor/`, app bundled by esbuild into `app3d.bundle.js` so `file://` works; `index2d.html` keeps the canvas fallback). `sim.js` stays deterministic and the 3D layer only reads it. Scout is now a **procedural rigged SkinnedMesh**, cel-shaded #FF5607 with an inverted-hull outline and cream inner ears/belly, with a teardrop head and a tail tuft. Added a pose library for 12 shot families, hand IK to the bat, foot IK/planting, spring ears, reactions and a pose viewer (P), see §16.1. **Analog hips** (WASD/arrows, plus a touch thumb-pad) replace the FRONT/BACK buttons, see §3.1. **Venues** added, see §17.3.
- **v0.4.1 (2026-10-15)** — Official Scout reference received (`art/refs/scout-official-silhouette.png`): Scout is a **full-body upright rabbit** — tall ears that flop outward near the tips (left more upright, right leaning out), round head, narrow neck, pear-shaped body with round belly, short arms at sides, small feet. This replaces the earlier "logo ears only" assumption. Prototype Scout rebuilt to match; portrait camera pulled back; feedback moved to a top band.
- **v0.4 (2026-10-15)** — Switched to a **3D three-quarter camera** (§17.1) so ball height, bounce, lofts and bouncers read clearly: elevated behind-batter view, blob ground shadow + optional height stalk, follow-cam after contact, camera presets incl. top-down. Guides moved into 3D (path, bounce, contact box at true height). Drag is now mapped relative to the camera. Added **photorealistic-stadium final target** and how to reach it on mobile Reddit (§17.2).
- **v0.3 (2026-10-15)** — Difficulty now = **who you bowl against** (bowler ladder, §11.1), not mainly timing tolerance. Added learnability layer (§12.1): predicted path/bounce, contact-zone marker, closing timing ring, swing-arc preview, instant per-ball feedback (PERFECT/EARLY/LATE by ms, SWEET/EDGE, face angle off), how-to-bat panel, guides that fade by tier with an assist override. Prototype perf pass (cached field layer, step cap, DPR cap).
- **v0.2.1 (2026-10-15)** — Added hook / upper-cut note (§4.6); greybox prototype in `prototype/`.
- **v0.2 (2026-10-15)** — Re-scoped for a very high skill ceiling. Replaced discrete timing windows with a continuous contact model (bat face, swing speed, contact point, sweet spot, edge physics). Added analog input layer (stance shift, footwork, shot families incl. check-drive, dead bat, late cut, sweep, reverse sweep, ramp). Added full ball model (seam, conventional/late/reverse swing, drift & dip, variable bounce, pitch wear & footmarks, outfield speed, wind). Bowler tells as the core "reading" skill. Reactive field settings + anticipating fielders. Running between wickets with calls, misfields, overthrows. Deterministic fixed-step sim spec for replays and server verification. Skill metrics, replays/ghosts, difficulty tiers, ranked mode, nets, staged teaching. Tuning table. MVP and milestones re-estimated honestly (≈6 → ≈12 weeks for a credible MVP).
- **v0.1** — Initial concept: top-down batting, drag-aim, pace vs spin, daily seeded field.

---

## 1. Pitch & pillars
**"Thread the gaps. Read the hand."** Scout bats from above. Bowlers swing it late, rag it out of the rough, and set fields to trap you. Anyone can nudge a single on ball one; mastering every delivery takes months.

Pillars:
1. **Easy to start, hard to master.** Default input (drag + release) always produces a plausible shot. Depth lives in *how* you drag, *when* you release, and *what you read*.
2. **Everything is physics, nothing is a dice roll.** Same inputs + same seed ⇒ same outcome. Skill is the only variance on ranked balls.
3. **Mastery = reading.** Every delivery is telegraphed by learnable, honest tells.
4. **One-minute sessions, endless depth.** Daily innings stays ~12 balls.
5. **Built for comments.** Results, replays and fields are content.

## 2. Core loop
```
Read field + bowler tells → set stance/footwork → shape shot (drag) →
release (swing) → continuous contact solve → ball flight/roll →
fielders anticipate/chase → running calls → outcome → field reacts → next ball
```
Meta: Daily ranked innings → share → watch top ghost → practise in Nets → tomorrow.

## 3. Input model (analog)
All inputs are continuous; the shot name is a *label* derived from inputs, not a menu.

### 3.1 Phases of one ball (mobile, portrait)
| Phase | Gesture | Controls |
|---|---|---|
| **Pre-delivery** (run-up, ~1.5 s) | Thumb left/right on lower strip | **Stance shift** along crease (−0.6…+0.6 m), commit **front/back foot** by sliding up/down (up = forward press, down = back & across). Late commitment = less balance penalty but less time. |
| **Shape** | Touch-hold & drag from Scout | Drag **direction** = intended **bat-face angle** (where ball goes). Drag **length** = **swing speed** intent (0 = dead bat, short = check-drive/push, long = full swing). |
| **Release** | Lift finger | Swing **trigger time** (continuous). Bat reaches contact plane after `swingDuration(speed)`. |
| **Modifiers** (gesture at release) | Flick up / flick down / curl / two-finger | Up flick = **loft** (bat angle up, launch angle scales with flick velocity). Down flick at release = **soft hands** (reduces energy transfer, kills edges carry). Curl across body (arc) = **sweep**; reverse arc = **reverse sweep**. Two-finger release behind Scout = **ramp/scoop**. Release very late with direction behind square off-side = **late cut** (emerges naturally from late trigger + open face). |
| **Leave** | No touch, or tap "Leave" | Bat withdrawn. |

### 3.2 Desktop
Mouse = same drag; WASD/arrows = stance & footwork; Shift = loft (hold amount via scroll/time held 0–300 ms = loft strength); Ctrl = soft hands; Q/E = sweep/reverse sweep; R = ramp; Space = leave. Gamepad optional later.

### 3.3 Input fidelity
- Sampled at 120 Hz, quantised to sim ticks (1/240 s). Stored as a compact event log: `(tick, type, x, y)` — this is the replay and the anti-cheat payload.
- **Input smoothing** is fixed and deterministic (EMA α=0.35) so server sees identical values.

### 3.4 Shot family derivation (for UI label & animations)
Computed from: footwork (front/back), face angle, swing speed, loft, modifier. E.g. front foot + straight face + medium speed + no loft = *straight drive*; back foot + square off + late trigger = *cut*; very late + fine off = *late cut*; speed≈0 = *dead bat/forward defence*; speed < 0.4 with front foot = *check-drive*.

### 3.1 Analog body control (hips), v0.5
- **W/S** moves the weight forward or back (hx ∈ [−1, 1]). **A/D** moves across the crease (hz ∈ [−1, 1], ×shiftMax metres). Movement uses acceleration (9/s²), a max speed (2.6/s) and damping. On release it springs back to neutral (k = 5). On touch, a left-thumb virtual pad does the same while the right thumb drags the bat.
- There's no explicit commit: the hip position at swing release decides everything.
  - **Contact plane distance** blends continuously from 0.5 m (back), through 0.85 m (neutral), to 1.3 m (front).
  - **Which foot plants**: front if hx ≥ 0.
  - **Horizontal bat**: only allowed when hx ≤ 0.25, and the minimum angle rises by 40° × max(0, hx).
  - **Body quality**: a mismatch between the hips and the ideal for the ball's length (front elbow / head over the ball) scales the bat term by up to −25% (`hipQuality`).
- **Determinism**: hips are integrated on the sim tick and logged as quantized (0.02) `hips` events, so replays and server re-sim stay exact.
- **UI**: a subtle foot-diagram dot shows the hip position.

### 3.2 Swing schemes: Classic and Flick (K toggles, saved per player)
- **Classic**: the drag vector at release gives direction and power. An upward flick at release, or Shift, lofts the shot.
- **Flick** (more responsive, higher skill ceiling):
  - **Base direction and power**: the drag up to about 110 ms before release (`flickCtl.windowMs`) sets the base face direction and power.
  - **Steering**: the flick velocity in that final window bends the swing toward the flick direction. The bend is the angle difference × strength × 0.85, where strength ramps from 500 to 2600 px/s; it is capped at 70° and adds up to +0.15 power.
  - **Loft**: Shift, or a fast flick straight along the aim (a "punch through").
  - **Cost of late changes**: the swing event logs `adj` (re-aim in degrees) and `late` (0.5 to 1, the share of the turn made in the last half of the window). The sim adds a deterministic scatter (hashed from seed + swing tick) to the lateral contact offset and the height-on-bat. Its size is `min(1.3, 0.022 × adj × late)` in edge units, which raises edge and miss rates; a test checks the rise.
  - **Timing** still decides how sweet the contact is.
  - **UI**: a short gold trail shows the flick window. Feedback adds a `late adjust +X° · control −Y%` line.
- **Tuning note**: in the current tuning, lateness has a weak effect at moderate angles. Measured edge+miss rates: none 26%, big re-aim early in the window 26%, big re-aim late 36%. Tune with playtests.

## 4. Contact model (continuous)
No windows. On each tick when the bat sweep volume overlaps ball path, solve contact.

### 4.1 Variables
- `Δt` = trigger error vs ideal → determines **where along the swing arc** contact happens → **effective face angle** (early = closed/leg, late = open/off) and **bat speed at contact** (bell curve peaking at arc mid).
- **Contact point on bat** `c ∈ [0,1]` from toe→handle (vertical, from ball height vs bat position) and **lateral offset** `e` from bat centreline (from stance shift + line error).
- **Sweet spot** at `c ≈ 0.25–0.35` (scaled by bat cosmetics? — **no**, cosmetics don't change physics).

### 4.2 Energy transfer
```
COR_eff = COR_max · sweet(c) · (1 − k_e·|e|/e_max)
v_out   = COR_eff · (v_bat_contact·(1+massRatio)) + (1−damping)·v_in_reflected
damping = softHands ? 0.7 : 0.15·(1 − swingSpeed)
```
`sweet(c)` = Gaussian, σ tunable (see table). Dead bat ⇒ ball drops near feet.

### 4.3 Direction
- Base direction = face normal at contact (from drag angle ± arc-rotation from Δt).
- **Deflection**: outgoing angle = reflect(in, face) blended with face normal by bat speed (fast swing → face dominates; soft/dead → reflection dominates). This is what makes glances and late cuts work.
- Spin on ball adds post-contact lateral kick: `Δθ = k_s·spin·(1−COR_eff)` (spun ball off a mistimed bat skews more).

### 4.4 Edges (v0.8)
If lateral offset from bat centre `|offset| > edgeAbs` (0.07 m ≈ 7 cm): edge regime. True nicks (far from centre) stay fine toward keeper/slips with carry; fat edges (just past 7 cm) squirt wider along the ground. Soft hands / dead bat still kill carry.

### 4.5 Bowled / LBW / stumped / run-out (v0.8)
- **Bowled**: ball path vs stumps volume if no bat contact.
- **LBW**: pad zone hit, pitched not outside leg, impact in line, projection hits stumps; umpire's-call clip band → not out. No full-toss LBW.
- **Stumped**: spin only, batter's contact plane past the popping crease, keeper gathers.
- **Run-out**: after contact, player `run` calls (go/back); throw to the endangered end; out if throw beats the crease. Odd completed runs flip strike.

### 4.6 Short-ball shots: pull, hook, upper cut
- Short balls arriving above ~0.9 m need **back foot + horizontal bat** (aim ≥50° from straight). Horizontal-bat zone covers 0.55–1.85 m, sweet spot ~1.15 m, wider lateral reach (the bat sweeps across the line).
- **Pull** (to leg, ball ≈ waist–chest): controllable; keep it down by contacting at/under the sweet spot.
- **Hook** (to leg, ball above ~1.4 m): contact is above the sweet spot so the ball rises automatically (top-edge physics) → six or catch at fine leg/deep square. High risk, high reward; a late hook top-edges toward fine leg.
- **Upper cut** (off side, short & wide, ball above ~1.3 m): bat face open and rising, ball goes aerial over point/third man/slips. Shallow contact flies to third man; a thin edge carries to the keeper or slip.
- Front foot vs a short ball meets it above the vertical-bat zone → miss, glove or pop-up. Getting this wrong is the main way pace bowlers punish bad reads.

## 5. Ball physics
Fixed-step 3D-lite: `pos(x,y,z)`, `vel(vx,vy,vz)`, `spin(ω_side, ω_top)`, `seamAngle`, `seamQuality`, `ballAge` (overs), `shineSide`.

### 5.1 In air (pace)
- **Conventional swing**: lateral accel `a = k_sw · shine · f(v) · sin(seamAngle)`, peaking at medium-fast speeds, decays with `ballAge`.
- **Late swing**: swing onset delayed (force ramp starts at distance d_onset); bowlers with *late* trait have larger d_onset.
- **Reverse swing**: when `ballAge > reverseAge` and `v > v_rev`, sign flips. Daily config sets ball age, so some days are reverse-swing days.
- **Wind**: constant vector + gentle deterministic gust curve (seeded). Affects swing magnitude, lofted carry, and spin drift.
- Gravity, simple drag `k_d·v²`.

### 5.2 In air (spin)
- **Drift**: Magnus side force from `ω_side` (away drift for leg-spin), **dip**: top-spin `ω_top` adds downward force → ball lands shorter than it looked.
- Flight/loop (vz at release) = more time to read but more dip.

### 5.3 Bounce
- `vz_out = −vz_in · e_pitch(x,y)`; `v_h_out = v_h_in·(1 − μ_pitch(x,y)·grip)`.
- **Seam movement off pitch**: deviation `±θ_seam · seamQuality · pitchGreen`.
- **Spin turn**: lateral `Δv = k_turn · ω_side · μ_pitch(x,y)`; top-spin adds bounce.
- **Variable bounce**: pitch has a seeded noise map (Perlin, low amplitude), amplified by wear.

### 5.4 Pitch wear & footmarks (across innings)
- Each delivery's landing point increments `wear(x,y)` (Gaussian splat). Bowler's follow-through adds **footmarks** outside off/leg for right/left-arm.
- `μ_pitch`, `e_pitch` variance and turn increase with wear ⇒ ball 10 behaves differently from ball 1. Visible as darker patches — readable, not hidden.

### 5.5 Ground / outfield
- Rolling friction `μ_roll` per surface map (square, outfield, rough, damp patches). Daily "outfield speed" (fast/slow/wet) scales it.
- Ball skids then rolls (spin decays to rolling condition) — affects how far edges and glances run.
- Rope = boundary. Aerial clearance = 6.

## 6. Bowlers & tells (reading = mastery)
### 6.1 Archetypes
| Archetype | Pace | Key variations |
|---|---|---|
| Swing pacer | 130–140 km/h feel | out/in-swinger, late swing, wobble seam |
| Hit-the-deck quick | 140–150 | bouncer, back-of-length, yorker, slower ball |
| Reverse specialist | 135–145 (old ball) | reverse in-dipper yorker |
| Off-spinner | slow | off-break, arm ball, carrom/doosra (later) |
| Leg-spinner | slow | leg-break, googly, top-spinner, flipper |
| Left-arm orthodox | slow | stock turn, arm ball, quicker one |
Each named critter bowler has traits (accuracy, variation frequency, deception = how subtle tells are).

### 6.2 Tells (all honest, all learnable)
| Tell | Window | Signals |
|---|---|---|
| Run-up rhythm/length | ~1 s pre-release | slower ball (stutter), bouncer (leaning back) |
| **Wrist position** at release | ~100 ms, zoomable inset "release cam" | leg-break vs googly (back of hand visible), upright vs scrambled seam |
| **Seam position** | release + first 0.2 s (ball sprite shows seam line) | swing direction, wobble = random seam deviation |
| Ball shine side | visible stripe | swing direction (and reverse on old ball) |
| Release height/angle | trajectory start | full vs short |
| Spin revs | rotation blur rate | amount of turn & dip |
Difficulty scales tell **duration & salience**, never removes them. Deception trait makes variations share more frames with stock ball.

## 7. Fielding
### 7.1 Field settings
- Real positions library (slips, gully, point, cover, mid-off/on, midwicket, square leg, fine leg, third man, long-on/off, deep square, short leg, silly point, leg slip).
- Preset fields per bowler/plan (e.g. "4th-stump swing", "leg-side bouncer trap", "spinner ring with rough").
- **Reactive captain AI**: tracks batter tendencies (rolling histogram of shot sectors, loft rate, weakness vs delivery types) and moves 1–2 fielders between overs/every 3 balls, and changes bowler plan. Moves are animated and visible (the batter can exploit the gap left behind). Deterministic given input history.

### 7.2 Fielder AI
- Stats: reaction (90–300 ms), sprint speed, acceleration, reach, dive range, catch skill, ground skill, throw power/accuracy.
- **Anticipation**: fielders read the batter's stance/footwork pre-contact (e.g. weight on back foot → point steps back), leaning ±0.5 m; better fielders anticipate earlier.
- **Intercept planning**: predict ball path with friction model; choose the earliest reachable point; second fielder backs up; others cover stumps.
- **Catches**: success = f(distance to ball at catch height, ball speed, fielder skill, sun/wind for skiers, dive). Deterministic: uses a seeded hash of (ball#, fielder#) per attempt, *not* fresh RNG, so replays match.
- **Misfields**: ground-skill vs ball speed & bobble (variable outfield) → fumble, ball deflects physically.
- **Throws**: aimed at the end the runner is heading to; accuracy error from skill; missed throw continues under physics ⇒ **overthrows** possible unless backing-up fielder present.

## 8. Running between wickets
- After contact, a **call bar** appears: tap **Yes** / **No** / **Wait** (or swipe up/down). Default auto-call on Easy.
- Runners (Scout + partner critter) have speed and turn time. Each additional run = tap again at the crease ("turn for 2").
- **Run-out**: throw arrives & stumps broken before runner grounds bat. Diving to make ground = last-moment tap.
- Partner calls on balls behind square (realistic etiquette: non-striker calls) — reading partner's call is part of the skill.
- Risk/reward: quick singles to fielders with weak arms, pushing 2s to the deep, exploiting overthrows.

## 9. Determinism, replays & verification
- **Fixed timestep 240 Hz**, integer/fixed-point math (Q16.16) for physics to avoid float drift across devices (JS floats are IEEE-754 deterministic per op, but use fixed-point for sqrt/trig via lookup tables to be safe across engines).
- Seeded PRNG (xoshiro128**) used only for daily generation; in-play stochastic events use hashed counters (no PRNG state drift).
- Sim module is pure TS, zero dependency on Phaser; Phaser only renders interpolated state.
- **Submission** = seed id + input event log (~1–3 KB). Server re-simulates (12 balls ≈ <200 ms CPU) and stores verified score. Mismatch ⇒ unranked.
- Same log = **replay** and **ghost**.

## 10. Skill expression & learning
### 10.1 Metrics (per ball & per innings)
- Timing error (ms), contact point (c, e), sweet-spot %, intended vs actual direction error (°), exit velocity, launch angle, false-shot %, read accuracy (did you play for turn/swing correctly), run-call efficiency, gap-thread count.
- Post-innings "Scorecard+" with these, plus wagon wheel and pitch map.
### 10.2 Replays & ghosts
- Replay any ball with slow-mo + release-cam inset + bat-contact zoom showing where it hit the bat.
- Ghost: overlay top player's input arrow/timing on your ball (same daily deliveries).
- "Coach Scout" tips: rule-based from metrics ("You're early on spin by 70 ms on average — wait for it").

## 11. Modes, difficulty & ranked
| Mode | Purpose |
|---|---|
| **Tutorial (Scout's Academy)** | 8 short lessons, see §12 |
| **Nets** | choose bowler, delivery, pitch wear, wind, ball age; loop a delivery; show tells slowed; metrics overlay |
| **Daily (ranked)** | one ranked attempt, same seed for all |
| **Daily (practice)** | unranked replays after ranked |
| **Challenges** | scenario: "Need 14 off 6, old ball reversing" |
Difficulty tiers: **Rookie** (assisted timing curve, auto-run, LBW off, salient tells), **Club**, **Pro**, **Legend** (narrower sweet spot, subtle tells, reactive captain aggressive, reverse swing + footmarks strong). Each tier has its own leaderboard; Daily ranked uses Pro by default with a Rookie board. Seasonal **ranked ladder** (skill rating via Glicko-2-like on daily percentile) with divisions → flair.

### 11.1 Bowler ladder (difficulty = bowler type)
Difficulty comes from **who is bowling**: speed, movement, variation and how subtle the tells are. Bat physics (sweet spot, timing curve) is the **same in every tier**, so skill carries over and the ceiling stays high.
| Tier | Bowlers | What changes | Guides (default) |
|---|---|---|---|
| **Beginner** | Bowling machine / club trundler (~85 km/h feel) | straight, good-to-full lengths, predictable bounce, no swing/seam | full: path, bounce, contact zone, timing ring |
| **Intermediate** | Club medium pace (~110) | mild swing & seam, line varies, no short balls | full |
| **Advanced** | Genuine swing quick (~135) + finger spinner | big swing, short balls/bouncers, off-break vs arm ball | contact zone + ring only after bounce |
| **Elite** | Express pace (~150) + wrist spinner | late/large swing, short-ball barrage, leg-break / googly / top-spinner, **subtle & short tells** | none (assist toggle only, scores flagged) |
Timing-tolerance tuning (§21) stays as a small secondary knob for accessibility, not the main difficulty lever. Ranked boards are per tier; the Daily picks a tier ladder (e.g. Mon Beginner … Sun Elite) or offers all four.

## 12. Teaching depth gradually
1. Lesson 1: tap-release timing vs a straight ball (only defence/drive).
2. Aim with drag direction; find a gap.
3. Swing speed: push vs drive; ground vs loft risk.
4. Pace: seam & swing tells (unlock swing pacer).
5. Spin: wrist cam & turn (unlock off-spinner, then leg-spin + googly at tier Club).
6. Footwork & stance shift; cut/pull.
7. Running & calls.
8. Advanced: soft hands, late cut, sweep/reverse sweep, ramp; reverse swing; footmarks.
Delivery types & shots unlock by lesson completion; Daily for new players uses Rookie with only unlocked variations replaced by stock balls (still ranked on Rookie board).

### 12.1 Making clean contact learnable
- **Contact zone**: a marker where the ball will cross your contact plane (front/back foot) plus its height — tells you *where* and *which foot*.
- **Timing ring**: shrinks around the zone; it accounts for your current drag power (more power = slower swing = release earlier). Green = release now.
- **Swing-arc preview**: while dragging, the bat face and an arrow show the intended direction, power % and straight vs horizontal bat. Release plays a visible swing.
- **Instant feedback** (big, ~2 s): PERFECT / EARLY / LATE by N ms; SWEET / OFF THE MIDDLE / EDGE / MISS (over, under, line) with a fix-it hint; face angle open/closed by N°; result.
- Guides fade by tier (§11.1); an assist toggle brings them back (unranked/flagged).

## 13. Scoring
- Runs (incl. overthrows), 4/6. **Thread bonus** ✨ (+1) for grounded shots between two fielders within 12 m. **Clean-hit bonus** for sweet-spot %, small, to reward craft but not dominate runs.
- Outs: bowled, caught, LBW (Club+), run-out, edged behind.
- Daily score = runs + bonuses; tiebreaks: wickets lost, balls faced.

## 14. Daily challenge — "Scout vs Today's Field"
- Scheduler creates post at 00:00 UTC: seed → bowler pair, sequence, pitch (greenness, wear start), ball age, outfield speed, wind, captain personality.
- Weekday themes: Mon Nets-easy, Tue Swing, Wed Bouncers, Thu Spin/rough, Fri Reverse, Sat Chase scenario, Sun Community Field.
- Reactive captain reacts to *your* inputs deterministically, so two players' fields diverge — fair because the policy is fixed and visible.

## 15. Social features
- Emoji result comment: `Scout Smash #42 · Pro · 47 (12) ✨5 🎯82% | 🟩🟩🟨⬛🟩6️⃣🟩4️⃣🟥🟩🟩🟩`.
- Share a **replay link** to a specific ball (post comment with deep link into the post's ghost viewer).
- Ghosts & leaderboards (daily/weekly/season, per tier).
- Community fields (Sunday) via field-editor; top-voted wins, credited.
- Streaks, flair tiers, ranked division flair, "Golden Carrot" weekly #1.
- Weekly "Ball of the Week" thread: top replays voted by community.

## 16. Scout — character & animations
**Official reference:** `art/refs/scout-official-silhouette.png` (from Nelson). Upright standing rabbit: tall floppy ears bending outward near the tips (asymmetric: left more upright, right leaning out), round head, narrow neck, pear body with round belly, short arms at sides, small feet. All Scout art must match this silhouette; colour MagicMarkets orange #FF5607 with cream #F2EBE8 inner ears. Ear motion (flop/bob, flick on sweet spot, droop on edge) is a key expressive channel.
Orange rabbit, big ears, cap, slightly-too-big bat. Animations: stance + shuffle (front/back foot), forward defence, dead bat, check-drive, full drive, cut, late cut, pull, hook, sweep, reverse sweep, ramp, loft follow-through, leave (bat up). Reactions: sweet-spot ear flick, edge ear droop, six binky, out flop. Partner runner and critter bowlers/fielders. Blend shot animations from input parameters (face angle, speed) using a small pose set + rotation, not hand-animated per shot.

### 16.1 Animation system (v0.5 prototype)
- **Rig**: procedural bones.
  - Core: hips, spine, chest, neck, head.
  - Ears: 2 × 4-bone ear chains, spring-driven by head acceleration (k 70, c 7), with idle bob and an "out" droop.
  - Arms: shoulder, upper/lower arm, hand.
  - Legs: thigh, shin, foot, toe.
  - Mesh is built from lathe and primitive parts merged into one SkinnedMesh (one draw call plus the outline).
- **Poses**: a keyframed library of contact poses (pelvis offset/rotation, spine/chest rotation, foot plants with yaw and heel lift) for stance, trigger, forward/back defence, back-foot punch, straight/cover/on drive, flick, square cut, late cut, pull, hook and leave. Each has finish offsets for the follow-through. Poses are blended by quaternion slerp and the family is picked by `classify(hx, aim, speed, ball height)`.
- **Timeline**, tied to the sim:
  - Trigger movement at release − 0.35 s.
  - Back-lift toward 2nd slip (shorter for defence).
  - Downswing over the sim's `swingDur(speed)`, ending exactly at the predicted crossing.
  - Follow-through 0.5 s.
  - Leave lifts the bat at cross − 0.38 s.
- **Bat comes from the sim**: at contact the bat's sweet spot sits exactly on the sim contact point. A unit test checks < 2 cm; it measures 0.0 cm. Hands reach the handle by two-bone IK, with the front-elbow pole up and toward the bowler for a high front elbow. Feet are planted by leg IK and the head tracks the ball.
- **Reactions**: running start after a scoring hit, a jump-twist for a six, and a slump with drooping ears when out.
- **References for technique**: standard coaching descriptions of side-on stance, back-lift toward the slips, head over the ball, high front elbow and front-foot/back-foot shot selection (MCC / ECB coaching material), checked by eye against broadcast footage. **Limits**: procedural keyframes read as cricket but are not mocap. For release, capture or hand-key the 12 families (about 2–3 s each) and retarget them onto an artist-built Scout rig, keeping the IK/bat-from-sim layer on top.

## 17. Art direction
Top-down, flat-shaded, bright. Mower stripes = outfield grain. Pitch shows wear & footmarks visibly. Ball trail colour by type (pace red, spin teal) **only on Rookie**; higher tiers must read seam/wrist. Release-cam inset (small circle) at bowler's hand. Target < 4 MB, 60 fps on mid-range Android; sim at 240 Hz decoupled from render.

### 17.1 Camera (3D three-quarter)
- **Default "3/4 tight"** (v0.8): eye ~15.5 m behind, ~4.6 m up, target near the bat (fov ~36°) — lower and tighter so ball height reads before bounce. Cycle with C for high 3/4 / square-leg / broadcast / top-down.
- **Height cues**: stronger contact shadow under the ball (darker when low), faint ball trail, thin stalk line ball→shadow, ball size by depth.
- **Follow-cam** after contact: eases back and up (~50 m out, ~40 m high) and drifts toward the ball so fielders' chases and the boundary stay in shot.
- **Presets** (C key / Cam button): 3/4 behind (default), high 3/4, square-leg side-on (best for reading bounce height), top-down (legacy/strategy).
- **Guides in world space**: predicted path as 3D dots, bounce ring on the pitch, contact box drawn at the true crossing height with a dashed drop line; timing ring, feedback and HUD stay in screen space.
- **Input**: screen drag is converted to a ground direction relative to the camera (project batter-local +x and toward-bowler axes to screen, invert the 2×2), so "drag toward where you want it to go" works in every preset.
- Prototype uses a lightweight perspective projection on a 2D canvas (no engine). Production: Three.js/Babylon or Phaser 3 with a 3D layer inside the Devvit web view.

### 17.2 Final-version target: photorealistic stadiums
Nelson's target for the shipped game is **photoreal-looking grounds**. The approach, given Reddit's in-feed mobile web view:
- **Default "stylised-realistic" tier** tuned for mobile: PBR grass with mower-stripe and wear masks, worn pitch decals, **baked lighting/lightmaps** + one dynamic sun for ball/player shadows (blob or single cheap shadow), stands as low-poly meshes with baked AO, **crowd as instanced impostors/sprite cards** (a few hundred instanced quads with animation atlases, not individual meshes), skybox/HDRI for sky and reflections.
- **Optional high-detail mode** on capable devices (auto-detected by GPU tier/frame-time probe, user toggle): higher-res textures, real-time shadow map for players, denser crowd, post-FX (tone mapping, bloom, light AO). Fall back automatically if frame time > 16 ms.
- **Asset size budget** (the main risk): web views download on every cold open. Target **< 8–10 MB initial** (compressed KTX2/Basis textures, Draco/meshopt geometry, one stadium in the first load), then **stream additional stadiums and high-detail textures lazily** and cache. Keep per-stadium packs ~3–5 MB. Watch Devvit asset/hosting limits and first-paint time in the feed (show a lightweight preview while loading).
- **Readability first**: Scout and critter characters stay **cartoon** (bright orange, strong silhouette, rim light/outline) so they pop against realistic grounds; ball gets a subtle outline/trail at distance; UI guides keep high contrast. Grade the stadium slightly desaturated/cooler so characters and the ball remain the focal points.
- Gameplay never depends on the high-detail mode; the physics/sim is identical.

### 16.2 Reference bat orientation per shot (what the renderer enforces)
| Shot | Top of swing | Contact (face from sim; blade) | Finish |
|---|---|---|---|
| Straight/cover/on drive | high toward 2nd slip, face open to point | vertical blade, handle ahead (face about 9° down), strike beside the front pad | high over the front shoulder, wrists rolled about 40°, bottom hand off on full-power drives |
| Forward/back defence | short lift | dead bat: face about 12° down, handle well ahead, zero bat speed at the ball | hands give about 4 cm, bat held |
| Square/late cut | high over the off stump | blade near horizontal (late cut angled down), waist to chest, face rolled about 9° down | over the front shoulder (cut) or short and low (late cut) |
| Pull | high, face toward mid-wicket | horizontal at chest, face rolled down about 9° | wraps round the front shoulder, wrists rolled about 90° |
| Hook | higher | horizontal above the shoulder, face open, body leaning away | round the head, bottom hand off |

### 16.3 Conventions (audited by `src/conventions.test.js` on the real rig)
- **Sim world**: +x = off side for a right-hander, −y = toward the bowler, z = up. This frame is left-handed; three.js world = (x, −y, z), which is right-handed. That data mapping is the only flip.
- **Scout handedness**: one transform, `src/place.js` BASIS, a proper rotation (det +1). Scout-local: +X toward the bowler, +Y up, +Z = the off side, which the chest faces in the stance. Character-left = +X, so the L limbs are toward the bowler. No per-pose mirroring.
- **RHB checks (all pass)**:
  - front foot = left foot, nearer the bowler
  - top hand = left hand
  - bat grounded on the off side of the body, body on the leg side of the stumps line
  - head turned to face the bowler
  - back-lift toe up and toward the slips, on the off side of the bat line and behind
  - drives finish high over the front (left) shoulder, toe pointing back
  - face at contact points where the sim sends the ball
- **Sim direction checks**: cover drive +37° (off, in front), pull −72° (leg), cut +96° (square off).
- **Time order**: stance → trigger → back-lift (ends about 0.12 s after the bowler releases) → downswing (from swing release to the predicted crossing) → contact → follow-through (0.55 s). Rendered from sim ticks, never reversed.
- **Front-on reference** (broadcast view from behind the bowler's arm, where the RHB's off side is on screen left):
  - Stance: side-on, left shoulder to camera, eyes level on the bowler, bat grounded off-side of the back toe.
  - Back-lift: bat rises behind the head with the toe toward the slips.
  - Cover drive: left foot strides toward camera and screen-left, head over the knee, bat straight down beside the pad, finishes high over the left shoulder.
  - Pull: chest opens to camera, bat comes horizontally across from screen-left (off) to right (leg), foreshortened at contact, wraps over the left shoulder.
  - Cut: back foot across to screen-left, bat comes down from high over off, contact at waist, foreshortened.

### 17.3 Venues (v0.8: real grounds decided; rights gate)
Nelson decided (16 Oct 2026) to use **real venues**, with **format set per ground**. The physics presets stay as tuned. Only labels, visuals and format rules change. For the full rights analysis see `art/direction/ART_DIRECTION_BRIEF.md` §6.3.

| id | Ground (target) | Fallback label until licensed | Format | Pitch | Outfield | Visual |
|---|---|---|---|---|---|---|
| subcontinent | **Eden Gardens, Kolkata** (alt. Wankhede) | "Kolkata" | **White-ball T20 under lights**: coloured kit, white ball, black sightscreens, 30-yard circle, powerplay fielding limits | bounce ×0.88, grip ×1.25, turn ×1.45, seam ×0.6 | slow (×0.9) | dusk into floodlights, packed stands |
| english | **Lord's, London** (alt. The Oval) | "London NW8" | **Red-ball Test**: whites, red Dukes, white screens | bounce ×0.95, swing ×1.45, seam ×1.4, slope parameter (Lord's slope is about 2.5 m across the ground) | lush and quick (×1.15) | overcast, pavilion |
| aussie | **MCG, Melbourne** (alt. SCG; Adelaide pink-ball later) | "Melbourne" | **Red-ball Boxing Day Test**: whites, red Kookaburra, `2/47` board | bounce ×1.18, grip ×0.85 | fast (×0.85) | hard sun, huge bowl |

Format rules to add to the sim and config later (no code change yet): ball colour and behaviour (the white ball swings early and softens; Dukes seams longer than Kookaburra), fielding restrictions (T20 powerplay: 2 outside the circle for overs 1–6, then 5), and kit and sightscreen swaps.

**Rights gate:** real names and closer likeness ship only with written permission from the Melbourne Cricket Club (MCG), Marylebone Cricket Club (Lord's) or the CAB (Eden Gardens). Until then, use city labels with an inspired-by look. Never use crests, club or team marks, or real sponsor boards.

**Bowlers:** rabbit bowlers with pun names of great bowlers (for example *Shane Warren*, *Glenn McGrass*, *Dale Burrow*); see brief §5.1. **Both batters are orange and padded. No left-handed Scout. Umpires are oat-grey rabbits.**

**Performance target:** Android at 60 fps. Budgets and the measurement method are in brief §13.

## 18. Progression
Cosmetic only (bats, caps, trails, celebrations). Unlocks via tutorial, streaks, ranked division. No stat upgrades; no payments in MVP.

## 19. Reddit policy safety (unchanged)
- Devvit Rules bar apps promoting/facilitating gambling or regulated financial/crypto products.
- **No** odds, prices, markets, bets, wagers, USDT, deposits, referral codes, or outbound links to magicmarkets.com in the app; no purchasable or exchangeable currency; no real-sport predictions.
- Brand: Scout + "made by MagicMarkets" on splash/about only.
- Submit for App Review; consider proactively asking Reddit given the publisher is a licensed betting operator; check promo rules for u/magicmarkets.

## 20. Tech architecture (Devvit Web)
- Template: `npm create devvit@latest --template=phaser` (Devvit + Vite + Phaser + Hono + TS).
- Packages: `sim/` (pure TS, fixed-point, shared client+server), `client/` (Phaser render, input capture, UI), `server/` (Hono endpoints).
- Endpoints: `GET /daily`, `POST /submit` (input log → re-sim → verified score), `GET /leaderboard?tier=`, `GET /ghost/:date/:rank`, `POST /field`, `POST /share-comment`, `GET /profile` (rating, streak, unlocks).
- Redis: `daily:{date}`, `lb:{date}:{tier}` zset, `lb:week`, `season:{s}:rating` hash, `user:{id}` hash (streak, unlocks, tutorial), `replay:{date}:{user}` (compressed log, TTL 30 d), `fields:pending`.
- Scheduler: daily post, weekly rollover, Sunday field pick, season close (≤4 of 10 recurring jobs).
- Constraints: 30 s request, 4 MB payload, no websockets/streaming, no client external calls; Redis 5 GB/install, 40k cmd/s; localStorage cleared on updates (store everything in Redis). Realtime optional/experimental.
- Re-sim cost: keep 12-ball sim < 1 s server-side; benchmark early.

## 21. Balance & tuning parameters
| Param | Rookie | Pro | Legend | Notes |
|---|---|---|---|---|
| Sweet spot σ (bat fraction) | 0.18 | 0.10 | 0.07 | Gaussian width |
| Timing tolerance for 90% bat speed (pace) | ±70 ms | ±35 ms | ±22 ms | arises from arc curve |
| Timing tolerance (spin) | ±120 ms | ±60 ms | ±40 ms | |
| Edge threshold e_edge | 0.9 | 0.8 | 0.75 | of half-width |
| Max swing (conventional) | 0.4 m | 0.6 m | 0.7 m | lateral at stumps |
| Reverse swing age / speed | off | 35 ov / 130 km/h | 30 ov / 128 | |
| Spin turn max | 6° | 10° | 14° | ×wear |
| Drift max | 0.1 m | 0.25 m | 0.35 m | |
| Seam deviation | ±1° | ±3° | ±4.5° | ×greenness |
| Wear growth per ball | 0.5× | 1× | 1.5× | |
| Wind max | 0 | 3 m/s | 6 m/s | |
| Outfield μ_roll | 0.8 | 0.6–1.4 | 0.5–1.8 | daily |
| Fielder reaction | 300 ms | 180 ms | 120 ms | mean |
| Catch skill | 0.6 | 0.8 | 0.92 | |
| Captain reaction interval | none | 3 balls | every ball | |
| Tell salience/duration | 1.6× | 1.0× | 0.7× | |
| Loft min safe exit velocity | — | 28 m/s | 31 m/s | to clear 65 m rope |
| Boundary radius | 55 m | 65 m | 70 m | |
Tuning process: telemetry of metrics (§10) per tier; target Daily Pro median ~25 runs, top 1% ~70; dot-ball % ~35; wickets per innings ~1.8.

## 22. MVP scope (honest revision)
Depth is the product, so MVP must prove the *feel* — but not every system.
**MVP (ranked-ready):**
- Deterministic fixed-point sim + server re-sim verification.
- Input: stance shift, front/back foot, drag face/speed, loft, soft hands, leave.
- Continuous contact model incl. sweet spot, edges, deflection.
- Ball: seam, conventional swing, off-spin w/ drift & dip, bounce variance, pitch wear (no footmarks yet), outfield speed. No wind, no reverse.
- 2 bowlers (swing pacer, off-spinner) with seam/wrist tells.
- Fielders: realistic positions, intercept + anticipation, catches, misfields; 2 preset fields + simple reactive rule (move one fielder to most-hit sector every over).
- Running: auto-run on Rookie, Yes/No calls on Pro; run-outs; overthrows.
- Modes: Tutorial lessons 1–5, Nets (basic), Daily ranked (Rookie + Pro boards).
- Metrics screen, emoji share, streaks, replays of own balls.
**v1.1:** sweep/reverse sweep/late cut/ramp, leg-spin + googly, hit-the-deck quick, footmarks, wind, ghosts, Legend tier, Coach Scout.
**v1.2:** reverse swing, full reactive captain, season ladder & divisions, community fields, Ball of the Week, challenges.
**Later:** bowling mode, async target chases, more critters.

## 23. Milestones (≈12 weeks to MVP, 1–2 devs + 1 artist)
| Weeks | Deliverable |
|---|---|
| 1–2 | Fixed-point deterministic sim core, ball flight/bounce/roll, server re-sim harness & cross-device determinism tests |
| 3–4 | Input model + contact solver (sweet spot, edges, deflection); greybox batting feels good — **go/no-go playtest** |
| 5 | Bowlers: swing pacer, off-spinner; tells + release cam; pitch wear |
| 6–7 | Fielding AI, catches, misfields, throws, running/calls, run-outs, overthrows |
| 8 | Scout + critter art, shot pose blending, juice |
| 9 | Server: daily seed, submit/verify, leaderboards, streaks, scheduler, share |
| 10 | Tutorial 1–5, Nets, metrics screen, replays |
| 11 | Tuning pass with telemetry on private subreddit; low-end Android perf |
| 12 | App Review submission, soft launch |
Risks: contact feel (mitigate with week-4 gate), determinism across devices (fixed-point + CI tests), mobile gesture ambiguity (playtest gesture modifiers; fall back to on-screen modifier buttons), scope creep (v1.1 list is firm).

## 24. References
- Stick Cricket Classic — https://www.sticksports.com/stick-cricket-classic/
- Stick Sports — https://www.sticksports.com/
- Cricket Through the Ages — https://store.steampowered.com/app/2657480/Cricket_Through_the_Ages/
- Desert Golfing — https://store.steampowered.com/app/757040/Desert_Golfing/
- Pixelary (Devvit) — https://github.com/reddit/devvit-pixelary
- Sword & Supper daily modes — https://www.reddit.com/r/SwordAndSupperGame/comments/1udzcr3/
- Devvit Phaser template — https://github.com/reddit/devvit-template-phaser/
- Devvit Web limits — https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_overview
- Redis — https://developers.reddit.com/docs/capabilities/server/redis
- Scheduler — https://developers.reddit.com/docs/capabilities/server/scheduler
- Realtime — https://developers.reddit.com/docs/realtime
- Devvit Rules — https://developers.reddit.com/docs/devvit_rules
