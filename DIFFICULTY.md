# Difficulty and the first five minutes: Scout Smash and Scout Sixes

The target curves for each helper level, the bots that measure them on the real sims, and the tuning that meets them. Branch `difficulty`, 2026-10-29.

## Summary

- Measured on main, 5 of the 17 curves were off target; on this branch all 17 are on target. `npm test` now fails if one goes off.
- Sixes: the Daily Field at Hints (the default helper) was too hard. A median batter lost 2.0 of 3 wickets and batted out the 12 balls in 68 percent of innings. Now 1.5 wickets and 93 percent. Light and Off are unchanged.
- Smash: the Daily Tiebreak at Hints is easier for new and median players (a median player wins 68 percent of Dailies, was 48). Novak Jogovic is no longer harder than the Elite opponents.
- The guided first matches: every step now gives a first-go player a success within 3 tries (the Sixes aim step was at 70 percent of players). The Smash serve step teaches one thing.
- 2026-10-30 (branch `difficulty-2`, Nelson's two decisions): a new Smash player's Dailies play at Coach until the guided match is done; Sixes Off is easier (an expert bats out most Off innings, a median batter has a real chance) and stays clearly harder than Light. The curves now number 20, and the harness plays the new weekday rules of the Daily.

## Run it

```
node tools/difficulty/check.js           # the curves, quick samples (part of npm test)
node tools/difficulty/check.js --only SX3,SM2 --k 2
node tools/difficulty/run.js             # every table below, full samples; rewrites the measured part of this file
DIFF_ROOT=<a checkout> node tools/difficulty/run.js --json before.json --no-doc   # measure other code (the "before" numbers)
```

| File | What |
|---|---|
| `tools/difficulty/lib.js` | The bot players: five skill levels, each a population of players with their own lasting timing bias |
| `tools/difficulty/smash.js` | Smash: the bots swipe through the real swipe grammar (`smash/coach.js` shape and serveShape) and play the real sim. The guided first match through `smash/tutorial.js` itself, the Practice drills, matches, the Daily Tiebreak |
| `tools/difficulty/sixes.js` | Sixes: a reaction-limited batter (the `qa_react.js` model) with the default React swing; the guided first match with the Flick drag; the Daily Field played as `replay.js` plays it |
| `tools/difficulty/curves.js` | The target curves and the measurement for each |
| `tools/difficulty/check.js`, `run.js` | The quick lock (npm test) and the full report |
| `core/mm-studios-input.js`, `tools/touch-sim.js`, `tools/touch.test.js` | Touch input: the whole pointer stream with its own times, the phone stream simulator (from Scout Swing) and the shot spread test (section "Touch input") |

## The bot players

Real people differ in two ways: the spread of one swing to the next, and a lasting bias of their own (device lag, a habit of being early). Each bot player gets both. The values are assumptions, not measurements of people; they bracket the mechanics bench's 15 / 25 / 40 ms bots.

| Level | Timing spread per swing | Mean lateness, and the spread of one player's own bias | Swipe size spread | Aim spread | Plays the right footwork and shot for the ball | Sixes: misreads the length |
|---|---|---|---|---|---|---|
| First go | 75 ms | +25 ms, 25 ms | 35 % | 14 deg | never | 30 % |
| Novice | 55 ms | +15 ms, 20 ms | 25 % | 10 deg | 25 % | 20 % |
| Median | 40 ms | +8 ms, 15 ms | 18 % | 7 deg | 50 % | 12 % |
| Good | 26 ms | +4 ms, 10 ms | 12 % | 5 deg | 80 % | 6 % |
| Expert | 16 ms | 0, 6 ms | 7 % | 3 deg | 95 % | 3 % |

Smash: every swing is a swipe drawn from the drill coach's ideal swipe for the shot, with the level's size, speed and angle noise, and read by the game's own grammar. A drop swipe drawn too long is a slice, as for a person. A first-go player swipes plainly up (no whip, no hook). The assist runs Scout to the ball, so the bots do not move.

Sixes: the batter sees only what a person could see 260 ms (first go) to 160 ms (expert) before the commit. It reads the length and line with an error that falls the longer it watches, picks the stroke a player would, and swings with the React flick (the game's default). It has no line-up (React has none). Runs are the sim's own automatic runs; the bot never calls.

## The target curves

The principle: the default helper lets a new player succeed in the first minute, the default Daily is finishable by a median player, and the top helper stays hard for an expert. The checks and their numbers are in the first table of the measured part. Why each one:

- **SM1, SX1, SX2: the first success comes in the first 3 tries.** The guided match is the first thing a new player does. A player who misses 3 balls in a row on the first step learns that the game is hard.
- **SM2: every guided step is met within 8 tries.** The Skip button pulses after 8 tries without the target (the core runner), so a step that a median first-go player needs more than 8 tries for teaches Skip, not the skill.
- **SM3, SM4, SX3, SX4: the Daily at Hints (the default helper in both games) is finishable.** A median player wins most points against the Intermediate tier, and a first-go player half the points against the Beginner. A median batter bats out the 12 balls and loses at most 1.7 wickets. The Daily is the main button on both title screens, so it is a new player's first real match.
- **SX5, SM11: the Daily at Coach is safe for a first go.** Since 2026-10-30 a new Smash player's Dailies play at Coach until the guided match is done (Nelson): a first-go player then scores 1 point or fewer in at most a quarter of them (SM11; at Hints it was about a third).
- **Since 2026-11-02 the Dailies change rule by weekday** (core/games.js ruleOf: Sixes Last pair, Blitz and Long handle; Smash Sprint, Comeback and Super tiebreak). The harness plays each day under its own rule. The Sixes Daily curves measure Standard days, so they stay comparable; the tables show every rule.
- **SM5, SM10: the Smash top stays hard.** A good player at Off wins at most 40 percent of points against the Elite opponent (the mechanics bench's target: about a third at 25 ms timing noise). An expert there serves at most 15 percent aces. An expert (16 ms) still wins about 60 percent of points against the Elite at Off: the measured tables show it.
- **SX6, SX8, SX9: Sixes Off is hard but fair (Nelson, 2026-10-30: Off was too hard).** The old curve asked only that Off stay hard (an expert loses at least 1.5 wickets), and Off was much harder than that: an expert batted out the 12 balls in 47 percent of Dailies and a median batter in 43 percent (the 2026-10-29 tables, a smaller sample of the older days). On the full sample of the new content (20 players, 15 Standard days) the old levels gave 58 and 51 percent. Now an expert bats out most Off innings (at least 65 percent, SX6; measured 72), a median batter has a real chance (more than half: at least 55 percent, SX8; measured 61), and Off stays clearly harder than Light: on average median and expert batters bat out at least 8 points fewer innings at Off (SX9). The share of innings batted out is the measure, because a median batter's wickets hardly move between the low levels (about 2.0 to 2.2 at every level from 0.1 to 0.45).
- **SM6, SM7, SX7: each step up is harder.** The tiers are in order (Novak Jogovic no harder than the Elite), and each helper is clearly easier than the one above it (Sixes, SX7: a median batter bats out at least 10 points more Standard innings at Hints than at Light; it was measured in wickets before Light moved up).
- **SM8, SM9: the drop shot and the volley are learnable** at Hints (Nelson: the drop was too hard, the volley unclear): a median player gets 2 stars (7 of 10).

## What changed

| Change | File | Why (measured) |
|---|---|---|
| Sixes Hints assist level 0.6 to 1.1 | `sixes/prototype/config.js` `assist.tier` | At 0.6 a median batter lost 2.0 of 3 wickets in the Daily Field and batted out the 12 balls in 68 percent of innings (Nelson: the Daily was too hard). Coach (1.6) had a let-off and Hints none, so the step from Coach to Hints was a cliff: out on 2 to 5 percent of balls at Coach, 13 to 25 percent at Hints. 1.1 brings a small let-off and a wider timing window: 1.5 wickets, 93 percent bat out the 12 balls, out on 8 to 18 percent of balls |
| Sixes `assist.floor`: the bowler's own tier level, kept at the old values | `config.js`, `sim.js` assistOf, `main.js` helpOrTier | Free innings and the nets use the higher of the helper and the bowler's tier. Without a separate floor, the Hints change would also make the club bowlers easier at Light and Off |
| Smash Hints: timing window 1.3 to 1.45, timing turn 0.7 to 0.6, sweet spot 1.2 to 1.3, penalties 0.7 to 0.6-0.65 | `smash/config.js` `guides.intermediate` | Hints is the Daily's default, and it sat close to Light. Now halfway between Coach and Light: Dailies won at Hints, novice 23 to 38 percent, median 48 to 68 percent. A first-go player still scores 1 point or fewer in a third of Dailies (the Elite days; see the decisions) |
| Novak Jogovic: err 1.8 to 2.3, timing 11 to 14 ms, speed 6.8 to 6.4, reaction 0.15 to 0.17 | `smash/config.js` | The Advanced opponent was harder than both Elite opponents (MECHANICS.md S10). The mechanics bench's measured fix |
| Smash guided serve step: 2 serves in (the toss and the swing), not a flat, a kick and a slice | `smash/tutorial.js` | The step taught three things. The kick and the slice are the Practice drills' |
| Smash guided aim step: 2 cross-court, not 3 | `smash/tutorial.js` | A first-go player's timing error turns the ball as much as the aim does: the median first-go player needed 7 balls (p90 12) for 3; the p90 was past the Skip nudge at 8. Now 5 (p90 9) |
| Sixes guided aim step: the machine pitches just outside off stump (0.2 m) | `sixes/prototype/src/ui/firstmatch.js` | A drive into the off side from a ball on the stumps is across the line: a first-go player landed 44 percent of balls there; from just outside off, 85 percent |

The two sim constant changes (the helpers, Novak) change ranked replays. No old logs are kept (Nelson, 2026-10-23 and 24); `api/replay-test.js` plays the live sims, and the Sixes replay reads the levels from `config.js`.

## The guided first matches, step by step

Each step must teach one thing, the player must succeed early, and nothing may cover the bowler or the server.

Smash (`smash/tutorial.js`, 8 steps): move, timing, aim, serve, split step, dive, scoring, the Daily card. Serve taught three serves in one step; now one. The split step asks the player to move after the shot and then be still: one idea, the split step. The card placement rule (clear of the far end: the server, the toss, the opponent's contact) is unchanged and its test passes at 11 screen sizes.

Sixes (`src/ui/firstmatch.js`, 7 steps): footwork, timing, aim, leave, running, an over, the Daily card. Each teaches one thing. The card and the ghosts keep clear of the bowler's corridor (unchanged).

## The opponent ladder (2026-10-29, the depth cast)

`node tools/difficulty/ladder.js` (6 good players at Light, 24 points each, on hard, clay and grass; the share of points Scout wins). The five new opponents are placed by it: an Advanced opponent is never as hard as the easiest Elite, and an Elite never as easy as the hardest Advanced. Samples of 144 points a court: about 4 points of noise. The 17 curves are unchanged and all pass (`node tools/difficulty/check.js`).

| Opponent | Tier | Hard | Clay | Grass | Mean |
|---|---|---|---|---|---|
| Tim Henmunch | Beginner | 90% | 81% | 92% | 88% |
| Lleyton Chewitt | Intermediate | 69% | 67% | 67% | 68% |
| Bjorn Boing | Intermediate | 73% | 58% | 65% | 65% |
| Andy Furry | Advanced | 72% | 68% | 65% | 68% |
| **John McBunroe** | Advanced | 63% | 70% | 58% | 64% |
| Martina Netratilova | Advanced | 67% | 63% | 58% | 62% |
| Novak Jogovic | Advanced | 66% | 52% | 67% | 61% |
| **Naomi Oatsaka** | Advanced | 59% | 63% | 53% | 58% |
| **Roger Fluffderer** | Elite | 44% | 63% | 41% | 49% |
| **Rafa Nadill** | Elite | 44% | 38% | 61% | 48% |
| Pete Hopras | Elite | 51% | 55% | 37% | 48% |
| **Serena Willyams** | Elite | 55% | 51% | 37% | 47% |
| Steffi Grass | Elite | 45% | 40% | 33% | 39% |

- Naomi Oatsaka's first numbers (err 2.6, depthErr 1.1, timing 14 ms) made her the easiest Advanced opponent (69 percent), easier than both Intermediates. Now err 2.2, depthErr 1.0, timing 12 ms: the hardest Advanced, still well clear of the Elites.
- Each one's court shows in the table: Rafa Nadill is hardest on clay (38 percent), Roger Fluffderer and Serena Willyams on grass (41 and 37), John McBunroe on grass (58).
- Steffi Grass stays the hardest opponent, so SM5 and SM10 (measured against her) still describe the top.

## Decisions for Nelson

Decided 2026-10-30:
- **Smash: Coach for new players (done on branch `difficulty-2`).** A brand-new player's Daily uses Coach until the guided match is done; then the normal helper choice applies (Hints by default). A helper the player picks always wins. The Daily card says "Coach, first daily: until your first match is done." (the card above it is "Your first match"; the line fits a phone in one row) The record keeps the helper used ("Coach", so the board shows Coach on the Assisted board) and `firstDaily`, and the result line reads "Helper Coach, first daily". The ranked replay check plays it (api/replay-test.js). Code: smash/game.js `firstDaily`, `dailyHelper`; the Daily's helper is fixed at its start.
- **Sixes: Off easier (done on branch `difficulty-2`).** Off 0.1 to 0.3 and Light 0.35 to 0.6 (sixes/prototype/config.js `assist.tier`; the bowler-tier floor is unchanged, so free innings against the club bowlers keep their old help). The measured curves are SX6 to SX9. The Off helper note no longer says "Pure physics": it reads "The smallest timing window. No guides, no preview."

Still open:
- **The Smash wide-ball drill is hard below Coach** (a median player 75 percent at Hints, 45 percent at Light and Off). It needs the open stance and the cross-court swipe together.
- A new player who never finishes the guided match plays every Daily at Coach. The title card stops offering the guided match after 3 Dailies; How to play still has it.
- The bot levels are assumptions. One real playtest with a few new players (balls to the first hit, Dailies finished) would calibrate them.

## Touch input (2026-10-29, the Scout Swing lesson)

Phones deliver touch points in bursts: the digitiser samples at 60 to 240 Hz, and the page gets one pointermove per display frame. Both games read one point per pointermove and stamped it with `performance.now()` in the handler. Scout Swing found that this alone gave up to 7.7 percent spread on a flick. Now both games read every sample with its own event time (`core/mm-studios-input.js`; without `getCoalescedEvents`, the event itself with its own time stamp), and keep the drag for a time span (Smash 1 s, Sixes 0.8 s), not a count. The swipe grammar is the same.

`node tools/touch.test.js` (in `npm test`) plays each Smash swipe (the drill coach's ideal swipes, a slice and a lob, at phone size) and each Sixes drag and React flick through `tools/touch-sim.js`: 120 seeded phone streams each, at a 60 and a 120 Hz digitiser, with the player's own 4 percent repeatability, 0.7 px of touch noise and the odd spurious sample. It reads them as the game does and checks the spread against limits set from these measurements. `--table` prints this table. Three numbers = before (one point per frame, handler time) / fallback (no coalesced events) / after (every sample); the worst of 60 and 120 Hz.

| Input | Gesture | Right shot (before / fallback / after) | Power spread | Aim sd (deg) | Timing sd (ms) |
|---|---|---|---|---|---|
| Smash swipe | rally | 98% / 98% / 98% | 8% / 8% / 8% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | high | 98% / 98% / 98% | 8% / 8% / 8% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | short | 98% / 98% / 98% | 4% / 4% / 4% | 0.7 / 0.7 / 0.7 | - |
| Smash swipe | low | 99% / 99% / 99% | 8% / 8% / 8% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | wide | 95% / 95% / 95% | 7% / 7% / 7% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | net | 95% / 95% / 95% | 5% / 5% / 5% | 1.3 / 1.3 / 1.3 | - |
| Smash swipe | drop | 100% / 100% / 100% | 6% / 6% / 6% | 2.1 / 2.1 / 2.1 | - |
| Smash swipe | serve | 100% / 100% / 100% | 5% / 5% / 5% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | kick | 98% / 98% / 98% | 8% / 8% / 8% | 0.8 / 0.8 / 0.8 | - |
| Smash swipe | slice | 100% / 100% / 100% | 5% / 5% / 5% | 0.7 / 0.7 / 0.7 | - |
| Smash swipe | lob | 100% / 100% / 100% | 6% / 6% / 6% | 0.7 / 0.7 / 0.7 | - |
| Sixes drag (Flick) | straight | 100% / 100% / 100% | 4% / 5% / 5% | 0.0 / 0.0 / 0.0 | 4.6 / 0.0 / 0.0 |
| Sixes drag (Flick) | cover | 100% / 100% / 100% | 4% / 5% / 5% | 0.3 / 0.3 / 0.3 | 4.6 / 0.0 / 0.0 |
| Sixes drag (Flick) | pull | 100% / 100% / 100% | 5% / 5% / 5% | 0.0 / 0.0 / 0.0 | 4.9 / 0.0 / 0.0 |
| Sixes drag (Flick) | cut | 100% / 100% / 100% | 5% / 5% / 5% | 0.0 / 0.0 / 0.0 | 4.9 / 0.0 / 0.0 |
| Sixes drag (Flick) | hook | 100% / 100% / 100% | 5% / 5% / 5% | 0.6 / 0.6 / 0.6 | 4.9 / 0.0 / 0.0 |
| Sixes flick (React) | drive | 100% / 100% / 100% | 13% / 12% / 13% | 0.3 / 0.3 / 0.3 | 5.1 / 4.5 / 1.8 |
| Sixes flick (React) | cut | 100% / 100% / 100% | 12% / 11% / 12% | 0.8 / 0.8 / 0.8 | 5.3 / 4.8 / 1.9 |
| Sixes flick (React) | pull | 99% / 99% / 99% | 13% / 13% / 13% | 0.0 / 0.0 / 0.0 | 5.1 / 4.5 / 1.7 |
| Sixes flick (React) | hook | 99% / 99% / 99% | 13% / 11% / 12% | 0.8 / 0.8 / 0.8 | 5.1 / 4.3 / 1.5 |
| Sixes flick (React) | block | 86% / 92% / 87% | 0% / 0% / 0% | 0.0 / 0.0 / 0.0 | 6.3 / 5.6 / 3.6 |

What the table says:
- **Smash reads the same before and after.** Its grammar uses the swipe's shape and the ratio of its speeds, so the bursts did not move it. The spreads that are left are the player's own and the lift falling between two 60 Hz samples. The drop shot's ideal swipe is read as a drop every time, and the volley swipe as a punch (95 percent). So the drop and the volley were hard because of the shot (the difficulty tables above), not the touch reading.
- **Sixes Flick drag: the release time spread falls from about 5 ms to 0.** Sixes times each swing from its own clock time (main.js `send` at: the mechanics X5 fix), so the release now lands on the tick of the real lift. The read power spread rises from 4 to 5 percent: every sample shows the real end of the drag.
- **Sixes React flick: the flick's start (which back-dates the swing) is found to 1.5 to 1.9 ms, was about 5 ms.** With every sample, two neighbouring 120 Hz samples are only 8 ms apart, and their touch noise made the read speed jumpy (6 ms spread, and a spurious pair could turn a block into a drive). `shotinput.js reactFlick` now reads speeds over at least 12 ms (`C.react.spanMs`): a 120 Hz stream reads like a 60 Hz one, and 60 Hz reads as before.
- **The React block is a narrow band:** a push between 450 and 750 px/s (`C.react` vTrig, blockVMax). A gentle push in the middle of it is read as a block 86 to 93 percent of the time, before and after. Worth a look on real thumbs.
- The difficulty curves do not move: the bots play the sims directly. `tools/difficulty/check.js` passes unchanged.
- Not changed: Smash still applies a swing on the first tick of the next frame (MECHANICS.md S6, about 10 ms early at 60 fps). With the event times now in the drag list, the S6 fix (stamp the swing with the release's own time, as Sixes does) is one step; it changes the timing feel, so it is a decision for Nelson.

## The bowlers by tier (2026-10-29, branch `sixes-cast`)

The three planned bowlers of DEPTH.md section 6 are placed with `node tools/difficulty/place.js` (the median bot of `sixes.js`, at Melbourne, every bowler at every helper). A bowler belongs in the tier whose band (its bowlers at the tier's own helper) holds its numbers. Free play only: the Daily Field's attacks are fixed in `core/games.js`, so none of the 17 curves can move (`check.js`: 17 of 17 on target on this branch).

| Bowler | Tier | Coach | Hints | Light | Off |
|---|---|---|---|---|---|
| Club medium (`trundler`) | Intermediate | 1.08, 6% | 1.20, 14% | 1.06, 21% | 0.92, 30% |
| Swing quick (`quick`) | Advanced | 1.58, 2% | 1.69, 8% | 1.48, 10% | 1.24, 17% |
| Off-spinner (`offspin`) | Advanced | 1.04, 3% | 0.91, 16% | 0.72, 26% | 0.51, 29% |
| Club off-spin (`clubspin`) | Intermediate | 1.31, 3% | 1.03, 13% | 0.74, 9% | 0.60, 12% |
| Express quick (`express`) | Elite | 1.38, 6% | 1.18, 13% | 0.92, 22% | 0.72, 22% |
| Leg-spinner (`legspin`) | Elite | 1.18, 6% | 1.11, 12% | 0.76, 18% | 0.53, 24% |
| Mystery spinner (`mystery`) | Elite | 1.29, 4% | 1.08, 14% | 0.78, 20% | 0.58, 21% |
| Bouncer specialist (`bouncer`) | Advanced | 1.29, 3% | 1.13, 11% | 0.84, 14% | 0.66, 21% |
| Late swing (`swingbowler`) | Advanced | 1.50, 1% | 1.61, 9% | 1.36, 17% | 1.17, 19% |
| Tearaway (`tearaway`) | Elite | 0.83, 7% | 0.67, 18% | 0.77, 16% | 0.61, 21% |
| Wrist-spinner (`wristspin`) | Elite | 1.03, 4% | 0.88, 7% | 0.73, 17% | 0.58, 23% |

Re-run on 2026-10-30 (branch `difficulty-2`) with the new Light (0.6) and Off (0.3) levels. The bands, at each tier's own helper (all bowlers of the tier):

- Intermediate (Hints): out 13% to 14%, runs 1.03 to 1.20
- Advanced (Light): out 10% to 26%, runs 0.72 to 1.48
- Elite (Off): out 21% to 24%, runs 0.53 to 0.72

Every bowler still sits in its tier's band. The notes below quote the first placement run (2026-10-29, Light 0.35 and Off 0.1), so their Light and Off numbers are lower than the table's.

- **Late swing (Pat Cummquat), Advanced:** at Light 23 percent out and 1.07 runs a ball, inside the Advanced band and close to the Swing quick. The swing comes late (10 percent of the movement by two thirds of the way, the Swing quick 44 percent), so the batter must read the seam, not the flight. The bot reads only the flight, so for a person who reads the seam it plays easier than this.
- **Tearaway (Kagiso Rhubarba), Elite:** at Off 22 percent out and 0.49 runs a ball, inside the Elite band. The fewest runs of any bowler at Coach and Hints (0.81 and 0.69): the pace and the short ball keep a new player quiet, and the tell (a bigger leap for the short one) is honest.
- **Wrist-spinner (Rashid Kale), Elite:** at Off 22 percent out and 0.53 runs, inside the Elite band. At Hints he gets the fewest wickets of any bowler (6 percent): flat and quick through the air, he is hard to score off but rarely beats a helped bat.
- Sample: 6 players x 30 balls per cell, so a cell moves by about 3 points of out percentage from run to run.

## Measured

<!-- difficulty:start -->
_Generated by `node tools/difficulty/run.js` on 2026-10-30 (sample scale 2, 7 min). Do not edit by hand: run it again. Two numbers = before / after (before: 2026-10-30, the code on main before this branch)._

### The curves

| Curve | What it checks | Target | Measured |
|---|---|---|---|
| SM1 | Guided match, timing step (Coach): a first-go player lands a ball in within 3 tries (share of players) | >= 0.9 | 1 / 1 |
| SM2 | Guided match: the median first-go player meets every step's target (timing, aim, serve) within 8 tries, before Skip pulses (tries, worst step) | <= 8 | 4 / 4 |
| SM3 | Daily Tiebreak at Hints (the default): a median player wins the points of a rally game against the Intermediate opponent (points won vs Bjorn Boing) | >= 0.6 | 0.69 / 0.69 |
| SM4 | Daily Tiebreak at Hints: a first-go player wins half the points against the Beginner opponent (points won vs Tim Henmunch) | >= 0.5 | 0.53 / 0.53 |
| SM5 | The top stays hard: a good player at Off wins no more than 40 percent of points against the Elite opponent (MECHANICS.md: about a third at 25 ms) (points won vs Steffi Grass) | <= 0.4 | 0.33 / 0.33 |
| SM6 | The ladder: Novak Jogovic (Advanced) is no harder than Steffi Grass (Elite) for a good player at Light (points won vs Novak minus vs Steffi) | >= 0 | 0.16 / 0.16 |
| SM7 | Each helper is easier than the next: a median player wins more points at Coach than at Off against the same opponent (Coach minus Off, vs Bjorn Boing) | >= 0.15 | 0.26 / 0.26 |
| SM8 | Drop shot drill at Hints: a median player lands at least 7 of 10 (2 stars) (share of balls) | >= 0.7 | 0.98 / 0.98 |
| SM9 | Volley drill at Hints: a median player lands at least 7 of 10 (2 stars) (share of balls) | >= 0.7 | 0.98 / 0.98 |
| SM10 | Aces are earned: an expert at Off serves no more than 15 percent aces against the Elite opponent (aces per service point) | <= 0.15 | 0 / 0 |
| SM11 | A new player's first Dailies play at Coach (Nelson, 2026-10-30): a first-go player scores 1 point or fewer in no more than a quarter of them (share of Dailies) | <= 0.25 | 0.21 / 0.21 |
| SX1 | Guided match, timing step (Coach, Flick): a first-go player puts bat on ball within 3 balls (share of players) | >= 0.9 | 1 / 1 |
| SX2 | Guided match, aim step: a first-go player hits the off side within 3 balls (share of players) | >= 0.8 | 1 / 1 |
| SX3 | Daily Field at Hints (the default), Standard days: a median batter bats out the 12 balls (share of innings) | >= 0.8 | 0.85 / 0.85 |
| SX4 | Daily Field at Hints: a median batter loses no more than 1.7 wickets (wickets per innings) | <= 1.7 | 1.37 / 1.37 |
| SX5 | Daily Field at Coach: a first-go batter bats out the 12 balls (share of innings) | >= 0.85 | 0.96 / 0.96 |
| SX6 | Off, Standard days: an expert batter bats out the 12 balls in most innings (at least 65 percent; the old levels gave 58) (share of innings) | >= 0.65 | 0.58 / 0.72 |
| SX7 | Each helper is easier than the next: a median batter bats out more Standard innings at Hints than at Light (Hints minus Light, share of innings) | >= 0.1 | 0.24 / 0.15 |
| SX8 | Off, Standard days: a median batter has a real chance (bats out the 12 balls in more than half the innings: at least 55 percent; the old levels gave 51) (share of innings) | >= 0.55 | 0.51 / 0.61 |
| SX9 | Off stays clearly harder than Light: median and expert batters bat out fewer Standard innings at Off (the mean gap) (Light minus Off, share of innings) | >= 0.08 | 0.13 / 0.1 |

### Smash: the guided first match (Coach helper; a try is one ball, one serve or one point)

| Player | Step | Tries to the first success (median) | First success within 3 tries | Tries to the target (median, p90) |
|---|---|---|---|---|
| First go | timing | 1 / 1 | 100% / 100% | 4, 6 / 4, 6 |
| First go | aim | 1 / 1 | 85% / 85% | 5, 9 / 5, 9 |
| First go | serve | 1 / 1 | 100% / 100% | 2, 3 / 2, 3 |
| First go | dive | 1 / 1 | 100% / 100% | 1, 1 / 1, 1 |
| First go | score | 4 / 4 | 0% / 0% | 4, 5 / 4, 5 |
| Novice | timing | 1 / 1 | 100% / 100% | 4, 5 / 4, 5 |
| Novice | aim | 1 / 1 | 100% / 100% | 3, 5 / 3, 5 |
| Novice | serve | 1 / 1 | 100% / 100% | 2, 3 / 2, 3 |
| Novice | dive | 1 / 1 | 100% / 100% | 1, 1 / 1, 1 |
| Novice | score | 4 / 4 | 0% / 0% | 4, 6 / 4, 6 |
| Median | timing | 1 / 1 | 100% / 100% | 3, 4 / 3, 4 |
| Median | aim | 1 / 1 | 100% / 100% | 3, 5 / 3, 5 |
| Median | serve | 1 / 1 | 100% / 100% | 2, 3 / 2, 3 |
| Median | dive | 1 / 1 | 100% / 100% | 1, 1 / 1, 1 |
| Median | score | 4 / 4 | 0% / 0% | 4, 4 / 4, 4 |

### Smash: Practice drills, share of balls that do what the drill teaches

| Helper | Player | rally | high | short | low | wide | net | drop | serve | kick |
|---|---|---|---|---|---|---|---|---|---|---|
| Coach | First go | 85% / 85% | 80% / 80% | 80% / 80% | 90% / 90% | 45% / 45% | 98% / 98% | 88% / 88% | 85% / 85% | 95% / 95% |
| Coach | Median | 98% / 98% | 98% / 98% | 85% / 85% | 100% / 100% | 80% / 80% | 100% / 100% | 98% / 98% | 95% / 95% | 100% / 100% |
| Coach | Expert | 100% / 100% | 100% / 100% | 85% / 85% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% |
| Hints | First go | 75% / 75% | 73% / 73% | 73% / 73% | 83% / 83% | 40% / 40% | 93% / 93% | 85% / 85% | 83% / 83% | 95% / 95% |
| Hints | Median | 95% / 95% | 95% / 95% | 85% / 85% | 98% / 98% | 75% / 75% | 100% / 100% | 98% / 98% | 95% / 95% | 100% / 100% |
| Hints | Expert | 100% / 100% | 100% / 100% | 85% / 85% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% |
| Light | First go | 55% / 55% | 48% / 48% | 43% / 43% | 60% / 60% | 23% / 23% | 83% / 83% | 60% / 60% | 65% / 65% | 93% / 93% |
| Light | Median | 78% / 78% | 70% / 70% | 75% / 75% | 85% / 85% | 45% / 45% | 95% / 95% | 85% / 85% | 93% / 93% | 100% / 100% |
| Light | Expert | 100% / 100% | 100% / 100% | 85% / 85% | 100% / 100% | 95% / 95% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% |
| Off | First go | 48% / 48% | 48% / 48% | 43% / 43% | 55% / 55% | 15% / 15% | 78% / 78% | 57% / 57% | 63% / 63% | 93% / 93% |
| Off | Median | 70% / 70% | 63% / 63% | 65% / 65% | 80% / 80% | 45% / 45% | 95% / 95% | 83% / 83% | 90% / 90% | 100% / 100% |
| Off | Expert | 100% / 100% | 100% / 100% | 85% / 85% | 100% / 100% | 93% / 93% | 100% / 100% | 100% / 100% | 100% / 100% | 100% / 100% |

### Smash: points won against each opponent, at the opponent's own helper

| Player | Tim Henmunch (Coach) | Bjorn Boing (Hints) | Martina Netratilova (Light) | Novak Jogovic (Light) | Pete Hopras (Off) | Steffi Grass (Off) | Rally length (Bjorn Boing) |
|---|---|---|---|---|---|---|---|
| First go | 64% / 64% | 38% / 38% | 20% / 20% | 14% / 14% | 15% / 15% | 8% / 8% | 4.44 / 4.44 |
| Novice | 75% / 75% | 47% / 47% | 33% / 33% | 30% / 30% | 22% / 22% | 14% / 14% | 5.87 / 5.87 |
| Median | 93% / 93% | 71% / 71% | 49% / 49% | 53% / 53% | 25% / 25% | 20% / 20% | 7.08 / 7.08 |
| Good | 99% / 99% | 91% / 91% | 63% / 63% | 61% / 61% | 42% / 42% | 25% / 25% | 7.57 / 7.57 |
| Expert | 100% / 100% | 93% / 93% | 80% / 80% | 87% / 87% | 54% / 54% | 57% / 57% | 8.15 / 8.15 |

Aces per service point against the Elite opponent (Steffi Grass, Off): Scout First go 0% / 0%, Novice 0% / 0%, Median 0% / 0%, Good 0% / 0%, Expert 0% / 0%. Hers against Scout: First go 8% / 8%, Novice 13% / 13%, Median 10% / 10%, Good 3% / 3%, Expert 0% / 0%.

### Smash: points won against Bjorn Boing (Intermediate) at each helper

| Player | Coach | Hints | Light | Off |
|---|---|---|---|---|
| First go | 41% / 41% | 38% / 38% | 29% / 29% | 26% / 26% |
| Median | 74% / 74% | 71% / 71% | 47% / 47% | 41% / 41% |
| Expert | 96% / 96% | 93% / 93% | 85% / 85% | 75% / 75% |

### Smash: the Daily (21 real days from 2026-11-02, each under its own rule)

| Helper | Player | Dailies won | Points scored (p10, median, p90) | 1 point or fewer | Won against Beginner, Intermediate, Advanced, Elite | Won by rule: Standard, Sprint, Comeback, Super |
|---|---|---|---|---|---|---|
| Coach | First go | 17% / 17% | 1, 3, 7 / 1, 3, 7 | 14% / 14% | 75%, 17%, 17%, 0% / 75%, 17%, 17%, 0% | 17%, 33%, 0%, 0% / 17%, 33%, 0%, 0% |
| Coach | Novice | 33% / 33% | 2, 5, 9 / 2, 5, 9 | 7% / 7% | 100%, 50%, 39%, 0% / 100%, 50%, 39%, 0% | 33%, 42%, 17%, 33% / 33%, 42%, 17%, 33% |
| Coach | Median | 74% / 74% | 4, 6, 10 / 4, 6, 10 | 2% / 2% | 100%, 83%, 89%, 43% / 100%, 83%, 89%, 43% | 72%, 92%, 33%, 83% / 72%, 92%, 33%, 83% |
| Coach | Good | 79% / 79% | 5, 7, 8 / 5, 7, 8 | 0% / 0% | 100%, 100%, 89%, 50% / 100%, 100%, 89%, 50% | 78%, 92%, 67%, 67% / 78%, 92%, 67%, 67% |
| Hints | First go | 12% / 12% | 0, 2, 6 / 0, 2, 6 | 38% / 38% | 100%, 0%, 6%, 0% / 100%, 0%, 6%, 0% | 11%, 25%, 0%, 0% / 11%, 25%, 0%, 0% |
| Hints | Novice | 31% / 31% | 1, 4, 8 / 1, 4, 8 | 17% / 17% | 100%, 33%, 39%, 0% / 100%, 33%, 39%, 0% | 28%, 42%, 0%, 50% / 28%, 42%, 0%, 50% |
| Hints | Median | 57% / 57% | 2, 6, 9 / 2, 6, 9 | 7% / 7% | 100%, 83%, 72%, 14% / 100%, 83%, 72%, 14% | 61%, 75%, 17%, 50% / 61%, 75%, 17%, 50% |
| Hints | Good | 81% / 81% | 4, 7, 10 / 4, 7, 10 | 2% / 2% | 100%, 100%, 89%, 57% / 100%, 100%, 89%, 57% | 83%, 83%, 67%, 83% / 83%, 83%, 67%, 83% |

### Sixes: the guided first match (Coach helper, the Flick drag; a try is one ball)

| Player | Step | Balls to the first success (median) | First success within 3 balls | Balls to the target (median, p90) |
|---|---|---|---|---|
| First go | timing | 1 / 1 | 100% / 100% | 3, 5 / 3, 5 |
| First go | aim | 1 / 1 | 100% / 100% | 3, 5 / 3, 5 |
| Novice | timing | 1 / 1 | 100% / 100% | 3, 5 / 3, 5 |
| Novice | aim | 1 / 1 | 100% / 100% | 3, 4 / 3, 4 |
| Median | timing | 1 / 1 | 97% / 97% | 3, 5 / 3, 5 |
| Median | aim | 1 / 1 | 100% / 100% | 3, 3 / 3, 3 |

### Sixes: a median batter against each bowler (React swing), runs per ball and out per ball

| Bowler | Coach | Hints | Light | Off |
|---|---|---|---|---|
| Club medium | 0.99 / 0.99 runs, 5% / 5% out | 1.09 / 1.09 runs, 18% / 18% out | 0.88 / 1.01 runs, 34% / 25% out | 0.96 / 0.87 runs, 37% / 33% out |
| Swing quick | 1.6 / 1.6 runs, 2% / 2% out | 1.68 / 1.68 runs, 8% / 8% out | 1.26 / 1.43 runs, 19% / 13% out | 1.05 / 1.16 runs, 23% / 21% out |
| Off-spinner | 1.08 / 1.08 runs, 3% / 3% out | 0.95 / 0.95 runs, 14% / 14% out | 0.57 / 0.74 runs, 23% / 23% out | 0.38 / 0.5 runs, 30% / 26% out |
| Express quick | 1.33 / 1.33 runs, 5% / 5% out | 1.17 / 1.17 runs, 14% / 14% out | 0.73 / 0.94 runs, 28% / 24% out | 0.74 / 0.74 runs, 28% / 25% out |
| Leg-spinner | 1.21 / 1.21 runs, 4% / 4% out | 1.14 / 1.14 runs, 11% / 11% out | 0.62 / 0.81 runs, 27% / 15% out | 0.41 / 0.58 runs, 26% / 23% out |
| Late swing | 1.54 / 1.54 runs, 3% / 3% out | 1.59 / 1.59 runs, 9% / 9% out | 1.05 / 1.3 runs, 20% / 19% out | 0.89 / 1.07 runs, 23% / 21% out |
| Tearaway | 0.8 / 0.8 runs, 5% / 5% out | 0.69 / 0.69 runs, 14% / 14% out | 0.63 / 0.69 runs, 18% / 15% out | 0.56 / 0.54 runs, 23% / 19% out |
| Wrist-spinner | 1.08 / 1.08 runs, 4% / 4% out | 0.96 / 0.96 runs, 8% / 8% out | 0.66 / 0.82 runs, 23% / 17% out | 0.52 / 0.63 runs, 23% / 23% out |
| Mystery spinner | 1.24 / 1.24 runs, 3% / 3% out | 1.12 / 1.12 runs, 13% / 13% out | 0.68 / 0.79 runs, 23% / 21% out | 0.42 / 0.62 runs, 23% / 22% out |
| Bouncer specialist | 1.27 / 1.27 runs, 3% / 3% out | 1.13 / 1.13 runs, 12% / 12% out | 0.66 / 0.83 runs, 19% / 17% out | 0.55 / 0.64 runs, 23% / 21% out |

### Sixes: the Daily Field (28 real days from 2026-11-02, each under its own rule; the first columns are all days)

| Helper | Player | Runs (p10, median, p90) | Wickets per innings | Bats out the innings | Bat on ball | Bats out, by rule: Standard (12 balls, 3 wickets), Last pair (12, 1), Blitz (6, 2), Long handle (18, 3) |
|---|---|---|---|---|---|---|
| Coach | First go | 3, 8, 17 / 3, 8, 17 | 0.56 / 0.56 | 81% / 81% | 69% / 69% | 96%, 47%, 88%, 100% / 96%, 47%, 88%, 100% |
| Coach | Novice | 4, 12, 18 / 4, 12, 18 | 0.44 / 0.44 | 87% / 87% | 74% / 74% | 100%, 56%, 94%, 100% / 100%, 56%, 94%, 100% |
| Coach | Median | 4, 14, 21 / 4, 14, 21 | 0.38 / 0.38 | 91% / 91% | 79% / 79% | 100%, 69%, 100%, 100% / 100%, 69%, 100%, 100% |
| Coach | Good | 5, 16, 26 / 5, 16, 26 | 0.3 / 0.3 | 90% / 90% | 81% / 81% | 100%, 69%, 94%, 100% / 100%, 69%, 94%, 100% |
| Coach | Expert | 8, 18, 29 / 8, 18, 29 | 0.31 / 0.31 | 88% / 88% | 86% / 86% | 100%, 59%, 100%, 94% / 100%, 59%, 100%, 94% |
| Hints | First go | 1, 7, 12 / 1, 7, 12 | 1.54 / 1.54 | 50% / 50% | 67% / 67% | 75%, 6%, 88%, 25% / 75%, 6%, 88%, 25% |
| Hints | Novice | 1, 9, 16 / 1, 9, 16 | 1.4 / 1.4 | 59% / 59% | 74% / 74% | 77%, 19%, 94%, 50% / 77%, 19%, 94%, 50% |
| Hints | Median | 1, 11, 20 / 1, 11, 20 | 1.21 / 1.21 | 65% / 65% | 79% / 79% | 85%, 16%, 100%, 69% / 85%, 16%, 100%, 69% |
| Hints | Good | 1, 13, 24 / 1, 13, 24 | 1.18 / 1.18 | 69% / 69% | 81% / 81% | 88%, 22%, 100%, 75% / 88%, 22%, 100%, 75% |
| Hints | Expert | 4, 16, 28 / 4, 16, 28 | 0.92 / 0.92 | 81% / 81% | 86% / 86% | 98%, 50%, 88%, 88% / 98%, 50%, 88%, 88% |
| Light | First go | 0, 4, 9 / 0, 5, 10 | 1.91 / 1.82 | 32% / 35% | 58% / 60% | 46%, 0%, 81%, 6% / 46%, 3%, 88%, 13% |
| Light | Novice | 0, 6, 10 / 1, 7, 12 | 1.82 / 1.63 | 34% / 44% | 67% / 71% | 48%, 0%, 88%, 6% / 63%, 0%, 94%, 25% |
| Light | Median | 0, 7, 13 / 0, 8, 15 | 1.68 / 1.54 | 39% / 49% | 75% / 77% | 56%, 0%, 75%, 31% / 65%, 13%, 100%, 25% |
| Light | Good | 0, 8, 18 / 1, 9, 20 | 1.67 / 1.44 | 45% / 58% | 78% / 80% | 60%, 6%, 88%, 31% / 71%, 19%, 100%, 56% |
| Light | Expert | 0, 10, 22 / 1, 12, 23 | 1.45 / 1.21 | 57% / 65% | 84% / 85% | 81%, 9%, 81%, 56% / 90%, 22%, 81%, 63% |
| Off | First go | 0, 3, 8 / 0, 4, 8 | 1.97 / 1.88 | 25% / 34% | 56% / 58% | 33%, 0%, 75%, 0% / 48%, 0%, 81%, 13% |
| Off | Novice | 0, 4, 10 / 0, 6, 10 | 1.94 / 1.84 | 28% / 35% | 67% / 67% | 38%, 3%, 69%, 6% / 50%, 3%, 81%, 6% |
| Off | Median | 0, 5, 11 / 0, 7, 12 | 1.83 / 1.78 | 32% / 37% | 73% / 74% | 48%, 3%, 69%, 6% / 54%, 0%, 75%, 19% |
| Off | Good | 0, 6, 14 / 0, 9, 17 | 1.81 / 1.67 | 37% / 47% | 76% / 78% | 52%, 3%, 81%, 13% / 69%, 6%, 81%, 31% |
| Off | Expert | 0, 7, 16 / 0, 10, 20 | 1.74 / 1.48 | 43% / 53% | 82% / 83% | 58%, 6%, 88%, 25% / 73%, 19%, 75%, 38% |
<!-- difficulty:end -->
