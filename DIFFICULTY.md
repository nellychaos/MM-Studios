# Difficulty and the first five minutes: Scout Smash, Scout Sixes and Scout Swing

The target curves for each helper level, the bots that measure them on the real sims, and the tuning that meets them. Branch `difficulty`, 2026-10-29.

## Summary

- Measured on main, 5 of the 17 curves were off target; on this branch all 17 are on target. `npm test` now fails if one goes off.
- Sixes: the Daily Field at Hints (the default helper) was too hard. A median batter lost 2.0 of 3 wickets and batted out the 12 balls in 68 percent of innings. Now 1.5 wickets and 93 percent. Light and Off are unchanged.
- Smash: the Daily Tiebreak at Hints is easier for new and median players (a median player wins 68 percent of Dailies, was 48). Novak Jogovic is no longer harder than the Elite opponents.
- The guided first matches: every step now gives a first-go player a success within 3 tries (the Sixes aim step was at 70 percent of players). The Smash serve step teaches one thing.
- 2026-10-30 (branch `difficulty-2`, Nelson's two decisions): a new Smash player's Dailies play at Coach until the guided match is done; Sixes Off is easier (an expert bats out most Off innings, a median batter has a real chance) and stays clearly harder than Light. The curves now number 20, and the harness plays the new weekday rules of the Daily.
- 2026-10-31 (branch `difficulty-3`, the Sixes rebuild on `sixes-feel` 8fa3162): Sixes has no automatic runs (sim v31) and a new batting model (v32). The harness bats with v32 and calls its own runs. All 22 curves pass with the helper levels unchanged. Two new curves: SX10 (the run light is honest) and SX11 (the batting alone keeps the helper order). The tier bot and the Beginner build gate have new run targets.
- 2026-11-03 (branch `swing-difficulty`): Scout Swing joins the harness. Bot golfers draw real swipes and play the real Swing sim in the Daily Round, the Weekend 9, the Range and the guided hole. Six curves (SW1 to SW6) for the one assist level Swing has today; all pass with no helper value changed. The four shared levels (Beginner, Amateur, Pro, Elite) go into `swing.js` `LEVELS` when their design is agreed. Section "Scout Swing".

## Run it

```
node tools/difficulty/check.js           # the curves, quick samples (part of npm test)
node tools/difficulty/check.js --only SX3,SM2 --k 2
node tools/difficulty/run.js             # every table below, full samples; rewrites the measured parts of this file
node tools/difficulty/run.js --games swing --k 1   # only the Swing curves and tables (section "Scout Swing")
DIFF_ROOT=<a checkout> node tools/difficulty/run.js --json before.json --no-doc   # measure other code (the "before" numbers)
```

| File | What |
|---|---|
| `tools/difficulty/lib.js` | The bot players: five skill levels, each a population of players with their own lasting timing bias |
| `tools/difficulty/smash.js` | Smash: the bots swipe through the real swipe grammar (`smash/coach.js` shape and serveShape) and play the real sim. The guided first match through `smash/tutorial.js` itself, the Practice drills, matches, the Daily Tiebreak |
| `tools/difficulty/sixes.js` | Sixes: a reaction-limited batter (the `qa_react.js` model) with the default React swing; the guided first match with the Flick drag; the Daily Field played as `replay.js` plays it |
| `tools/difficulty/swing.js` | Swing: bot golfers draw each swipe as screen points (the swing; the flick and the push through `golf-v3/touch-sim.js`), the game's own reader logs it, and `golf-v3/rules.js` plays it, as the server replay does. The Daily Round, the Weekend 9, the Range and the guided hole. The assist levels in `LEVELS` (one today) |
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

Sixes: the batter sees only what a person could see 260 ms (first go) to 160 ms (expert) before the commit. It reads the length and line with an error that falls the longer it watches, picks the stroke a player would, and swings with the React flick (the game's default). It has no line-up (React has none). Since 2026-10-31 it bats with the v32 model (`Sim.idealCommit`: an intent, then the swing).

Sixes runs (since 2026-10-31, sim v31): there are no automatic runs. A run happens only when the batter calls it. The bot reads the partner's call (`Sim.runRead`: green, amber or red) every 0.1 s, as the game does, and calls Run after its own delay (0.45 s first go to 0.2 s expert). First-go and novice players run only on green. Median and good players also run on amber. Only an expert reads the second run. Where the game shows no light (Off; Light until a fielder has the ball) the bot reads the batters' shouts instead: 0.2 s later and with 0.6 m of error in the margin.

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
- **SX10: the run light is honest (2026-10-31).** A median batter at Hints who calls Run only on green, 0.3 s after the light, is run out on at most 3 percent of calls (RUNNING.md). A player who trusts the green light must not lose a wicket to it. Before the running fix (`running-read` 212427b) it was 9 percent at Coach and 6 percent at Hints; now 0.
- **SX11: the batting alone keeps the ladder (2026-10-31).** With no calls (so no run-outs), a median batter middles at least 8 points fewer balls at each step from Coach to Hints to Light to Off. The Daily curves mix batting and running; this one shows that the helpers still differ where the player swings.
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

## Difficulty 3: no automatic runs, the v32 batting (2026-10-31)

The Sixes rebuild (`sixes-feel`) changed two things that the old curves assumed. Runs are no longer automatic: a run happens only when the batter calls it (sim v31, RUNNING.md). The batting is the v32 model: an intent, then the swing, with the help of each helper level in `config.batting`. The harness now bats with v32 and calls runs as a player of its level would (section "The bot players").

The batting alone, a median batter with no calls (so no run-outs), 2026-10-31:

| | Coach | Hints | Light | Off |
|---|---|---|---|---|
| Bat on ball | 95% | 90% | 73% | 62% |
| Middled | 93% | 64% | 39% | 25% |
| Out per ball | 0% | 3.8% | 11.6% | 16.2% |

The run light, a median batter who calls only on green (Coach and Hints show the light from the contact), on `sixes-feel` 569e216 (the merge session's measure, 450 balls): run out on 0 percent of calls at both helpers, 1.10 runs a ball at Coach and 0.88 at Hints. A batter who never calls scores 0.89 and 0.60. Median batters who also run on amber: 1.13 at Coach and 0.92 at Hints, with 2.6 percent of calls run out at Hints. Amber means a near perfect throw beats you, so some amber run-outs are right.

Targets that assumed automatic runs, and their new values:

| Target | Old | New | Why |
|---|---|---|---|
| Tier bot (`sixes/qa_tiers.js --rollup`), runs per ball at least / out percent at most | 2.1, 1.6, 1.2, 1.0 runs (before 2026-10-31) | Beginner 1.5 / 1, Intermediate 1.1 / 6, Advanced 0.7 / 12, Elite 0.3 / 20 | Every fielded ball used to score by itself. Now runs come only from calls, so the targets sit about 20 percent under a median player's measured runs (1.78, 1.38, 0.87, 0.41) and over the measured outs (0.3, 3.8, 9.0, 16.0 percent). The four tiers keep their order in both |
| Beginner build gate (`sixes/prototype/build.sh`) | at least 1.9 runs per ball, out under 1 percent | at least 1.5 runs per ball, out under 1 percent | Same reason. On 600 balls the Beginner tier gives 1.78 runs and 0.3 percent out (2 run-outs on amber calls) |
| Daily curves SX3 to SX9 | unchanged | unchanged | They measure wickets and innings batted out, not runs. Calls add run-outs, so they were measured again with the calling bot: all pass |
| Runs in the measured tables | automatic runs | runs from calls | The tables below are regenerated with the calling bot |

No helper level changed: the curves pass with `assist.tier` at 1.6, 1.1, 0.6 and 0.3, so this branch changes no sim constant and no ranked replay.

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
- **Sixes Hints and Off are easier after the rebuild (2026-10-31).** At Hints a median batter now bats out 98 percent of Standard Dailies and loses 0.84 wickets (the targets are at least 80 percent and at most 1.7; it was 85 percent and 1.37 on 2026-10-30). At Off an expert bats out 87 percent and a median batter 73 (were 72 and 61). Off stays harder than Light by 10 points (target at least 8). All curves pass, so nothing changed here. If Nelson wants the old feel back, the place to tune is `config.batting` per helper band, not `assist.tier`.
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
_Generated by `node tools/difficulty/run.js` on 2026-10-31 (sample scale 1, 17 min). Do not edit by hand: run it again._

### The curves

| Curve | What it checks | Target | Measured |
|---|---|---|---|
| SM1 | Guided match, timing step (Coach): a first-go player lands a ball in within 3 tries (share of players) | >= 0.9 | 1 |
| SM2 | Guided match: the median first-go player meets every step's target (timing, aim, serve) within 8 tries, before Skip pulses (tries, worst step) | <= 8 | 4 |
| SM3 | Daily Tiebreak at Hints (the default): a median player wins the points of a rally game against the Intermediate opponent (points won vs Bjorn Boing) | >= 0.6 | 0.72 |
| SM4 | Daily Tiebreak at Hints: a first-go player wins half the points against the Beginner opponent (points won vs Tim Henmunch) | >= 0.5 | 0.6 |
| SM5 | The top stays hard: a good player at Off wins no more than 40 percent of points against the Elite opponent (MECHANICS.md: about a third at 25 ms) (points won vs Steffi Grass) | <= 0.4 | 0.28 |
| SM6 | The ladder: Novak Jogovic (Advanced) is no harder than Steffi Grass (Elite) for a good player at Light (points won vs Novak minus vs Steffi) | >= 0 | 0.12 |
| SM7 | Each helper is easier than the next: a median player wins more points at Coach than at Off against the same opponent (Coach minus Off, vs Bjorn Boing) | >= 0.15 | 0.3 |
| SM8 | Drop shot drill at Hints: a median player lands at least 7 of 10 (2 stars) (share of balls) | >= 0.7 | 0.97 |
| SM9 | Volley drill at Hints: a median player lands at least 7 of 10 (2 stars) (share of balls) | >= 0.7 | 1 |
| SM10 | Aces are earned: an expert at Off serves no more than 15 percent aces against the Elite opponent (aces per service point) | <= 0.15 | 0 |
| SM11 | A new player's first Dailies play at Coach (Nelson, 2026-10-30): a first-go player scores 1 point or fewer in no more than a quarter of them (share of Dailies) | <= 0.25 | 0.14 |
| SX1 | Guided match, timing step (Coach, Flick): a first-go player puts bat on ball within 3 balls (share of players) | >= 0.9 | 1 |
| SX2 | Guided match, aim step: a first-go player hits the off side within 3 balls (share of players) | >= 0.8 | 1 |
| SX3 | Daily Field at Hints (the default), Standard days: a median batter bats out the 12 balls (share of innings) | >= 0.8 | 0.98 |
| SX4 | Daily Field at Hints: a median batter loses no more than 1.7 wickets (wickets per innings) | <= 1.7 | 0.84 |
| SX5 | Daily Field at Coach: a first-go batter bats out the 12 balls (share of innings) | >= 0.85 | 1 |
| SX6 | Off, Standard days: an expert batter bats out the 12 balls in most innings (at least 65 percent; the old levels gave 58) (share of innings) | >= 0.65 | 0.87 |
| SX7 | Each helper is easier than the next: a median batter bats out more Standard innings at Hints than at Light (Hints minus Light, share of innings) | >= 0.1 | 0.13 |
| SX8 | Off, Standard days: a median batter has a real chance (bats out the 12 balls in more than half the innings: at least 55 percent; the old levels gave 51) (share of innings) | >= 0.55 | 0.73 |
| SX9 | Off stays clearly harder than Light: median and expert batters bat out fewer Standard innings at Off (the mean gap) (Light minus Off, share of innings) | >= 0.08 | 0.1 |
| SX11 | The batting alone keeps the ladder: a median batter middles clearly fewer balls at each step from Coach to Hints to Light to Off (the smallest of the three gaps) (share of balls, smallest gap) | >= 0.08 | 0.12 |
| SX10 | The read is honest: a median batter at Hints who calls Run only on green, 0.3 s after the light, is run out on at most 3 percent of calls (RUNNING.md target) (share of calls run out) | <= 0.03 | 0 |

### Smash: the guided first match (Coach helper; a try is one ball, one serve or one point)

| Player | Step | Tries to the first success (median) | First success within 3 tries | Tries to the target (median, p90) |
|---|---|---|---|---|
| First go | timing | 1 | 100% | 4, 5 |
| First go | aim | 1 | 90% | 4, 12 |
| First go | serve | 1 | 100% | 2, 3 |
| First go | dive | 1 | 100% | 1, 1 |
| First go | score | 5 | 0% | 5, 6 |
| Novice | timing | 2 | 100% | 4, 6 |
| Novice | aim | 2 | 100% | 3, 6 |
| Novice | serve | 1 | 100% | 2, 3 |
| Novice | dive | 1 | 100% | 1, 1 |
| Novice | score | 4 | 0% | 4, 8 |
| Median | timing | 1 | 100% | 3, 5 |
| Median | aim | 1 | 100% | 3, 7 |
| Median | serve | 1 | 100% | 2, 4 |
| Median | dive | 1 | 100% | 1, 1 |
| Median | score | 4 | 0% | 4, 5 |

### Smash: Practice drills, share of balls that do what the drill teaches

| Helper | Player | rally | high | short | low | wide | net | drop | serve | kick |
|---|---|---|---|---|---|---|---|---|---|---|
| Coach | First go | 85% | 75% | 90% | 90% | 35% | 95% | 80% | 95% | 95% |
| Coach | Median | 100% | 100% | 95% | 100% | 75% | 100% | 95% | 90% | 100% |
| Coach | Expert | 100% | 100% | 95% | 100% | 100% | 100% | 100% | 100% | 100% |
| Hints | First go | 70% | 70% | 75% | 80% | 35% | 85% | 80% | 90% | 95% |
| Hints | Median | 95% | 100% | 95% | 100% | 75% | 100% | 95% | 90% | 100% |
| Hints | Expert | 100% | 100% | 95% | 100% | 100% | 100% | 100% | 100% | 100% |
| Light | First go | 65% | 55% | 50% | 65% | 15% | 70% | 60% | 65% | 90% |
| Light | Median | 80% | 65% | 90% | 95% | 45% | 95% | 90% | 90% | 100% |
| Light | Expert | 100% | 100% | 95% | 100% | 90% | 100% | 100% | 100% | 100% |
| Off | First go | 55% | 55% | 50% | 65% | 5% | 60% | 60% | 65% | 90% |
| Off | Median | 70% | 60% | 75% | 85% | 45% | 95% | 85% | 90% | 100% |
| Off | Expert | 100% | 100% | 95% | 100% | 85% | 100% | 100% | 100% | 100% |

### Smash: points won against each opponent, at the opponent's own helper

| Player | Tim Henmunch (Coach) | Bjorn Boing (Hints) | Martina Netratilova (Light) | Novak Jogovic (Light) | Pete Hopras (Off) | Steffi Grass (Off) | Rally length (Bjorn Boing) |
|---|---|---|---|---|---|---|---|
| First go | 63% | 35% | 20% | 23% | 20% | 13% | 4.9 |
| Novice | 73% | 53% | 30% | 35% | 21% | 18% | 5.89 |
| Median | 95% | 73% | 50% | 63% | 25% | 18% | 7.24 |
| Good | 100% | 92% | 54% | 65% | 43% | 26% | 7.95 |
| Expert | 100% | 91% | 77% | 85% | 41% | 48% | 7.68 |

Aces per service point against the Elite opponent (Steffi Grass, Off): Scout First go 0%, Novice 0%, Median 0%, Good 0%, Expert 0%. Hers against Scout: First go 5%, Novice 10%, Median 10%, Good 6%, Expert 0%.

### Smash: points won against Bjorn Boing (Intermediate) at each helper

| Player | Coach | Hints | Light | Off |
|---|---|---|---|---|
| First go | 43% | 35% | 35% | 30% |
| Median | 66% | 73% | 49% | 48% |
| Expert | 93% | 91% | 74% | 67% |

### Smash: the Daily (21 real days from 2026-11-02, each under its own rule)

| Helper | Player | Dailies won | Points scored (p10, median, p90) | 1 point or fewer | Won against Beginner, Intermediate, Advanced, Elite | Won by rule: Standard, Sprint, Comeback, Super |
|---|---|---|---|---|---|---|
| Coach | First go | 14% | 2, 3, 7 | 0% | 50%, 33%, 11%, 0% | 11%, 33%, 0%, 0% |
| Coach | Novice | 38% | 2, 5, 7 | 5% | 100%, 67%, 44%, 0% | 33%, 67%, 0%, 33% |
| Coach | Median | 67% | 3, 5, 9 | 5% | 100%, 100%, 78%, 29% | 67%, 83%, 33%, 67% |
| Coach | Good | 76% | 5, 7, 8 | 0% | 100%, 100%, 89%, 43% | 67%, 83%, 100%, 67% |
| Hints | First go | 10% | 1, 2, 6 | 33% | 100%, 0%, 0%, 0% | 11%, 17%, 0%, 0% |
| Hints | Novice | 38% | 2, 4, 8 | 10% | 100%, 67%, 44%, 0% | 33%, 50%, 0%, 67% |
| Hints | Median | 57% | 2, 7, 9 | 5% | 100%, 100%, 56%, 29% | 67%, 67%, 33%, 33% |
| Hints | Good | 81% | 5, 7, 10 | 0% | 100%, 100%, 89%, 57% | 78%, 83%, 67%, 100% |

### Sixes: the guided first match (Coach helper, the Flick drag; a try is one ball)

| Player | Step | Balls to the first success (median) | First success within 3 balls | Balls to the target (median, p90) |
|---|---|---|---|---|
| First go | timing | 1 | 100% | 3, 5 |
| First go | aim | 1 | 100% | 3, 4 |
| Novice | timing | 1 | 100% | 3, 5 |
| Novice | aim | 1 | 100% | 3, 4 |
| Median | timing | 1 | 93% | 3, 5 |
| Median | aim | 1 | 100% | 3, 3 |

### Sixes: a median batter against each bowler (React swing), runs per ball and out per ball

| Bowler | Coach | Hints | Light | Off |
|---|---|---|---|---|
| Club medium | 1.33 runs, 0% out | 1.37 runs, 5% out | 0.65 runs, 17% out | 0.32 runs, 27% out |
| Swing quick | 1.77 runs, 0% out | 1.37 runs, 2% out | 0.98 runs, 8% out | 0.73 runs, 10% out |
| Off-spinner | 1.18 runs, 0% out | 1 runs, 7% out | 0.27 runs, 27% out | 0.22 runs, 23% out |
| Express quick | 1.15 runs, 0% out | 0.87 runs, 2% out | 0.88 runs, 7% out | 0.57 runs, 12% out |
| Leg-spinner | 0.93 runs, 0% out | 0.82 runs, 5% out | 0.45 runs, 23% out | 0.45 runs, 20% out |
| Late swing | 1.38 runs, 0% out | 1.33 runs, 0% out | 0.88 runs, 5% out | 0.42 runs, 12% out |
| Tearaway | 0.92 runs, 2% out | 0.92 runs, 3% out | 0.37 runs, 7% out | 0.35 runs, 5% out |
| Wrist-spinner | 0.75 runs, 0% out | 0.9 runs, 3% out | 0.4 runs, 30% out | 0.38 runs, 20% out |
| Mystery spinner | 1.05 runs, 0% out | 1.03 runs, 3% out | 0.58 runs, 15% out | 0.22 runs, 37% out |
| Bouncer specialist | 0.83 runs, 0% out | 0.53 runs, 2% out | 0.45 runs, 3% out | 0.28 runs, 5% out |

### Sixes: the Daily Field (28 real days from 2026-11-02, each under its own rule; the first columns are all days)

| Helper | Player | Runs (p10, median, p90) | Wickets per innings | Bats out the innings | Bat on ball | Bats out, by rule: Standard (12 balls, 3 wickets), Last pair (12, 1), Blitz (6, 2), Long handle (18, 3) |
|---|---|---|---|---|---|---|
| Coach | First go | 7, 13, 21 | 0.05 | 96% | 93% | 100%, 88%, 100%, 100% |
| Coach | Novice | 7, 15, 23 | 0.04 | 100% | 96% | 100%, 100%, 100%, 100% |
| Coach | Median | 9, 14, 22 | 0.02 | 100% | 98% | 100%, 100%, 100%, 100% |
| Coach | Good | 8, 13, 23 | 0.07 | 96% | 99% | 100%, 88%, 100%, 100% |
| Coach | Expert | 6, 14, 22 | 0.07 | 98% | 99% | 100%, 94%, 100%, 100% |
| Hints | First go | 1, 7, 15 | 1.13 | 71% | 60% | 96%, 19%, 100%, 75% |
| Hints | Novice | 4, 10, 19 | 0.84 | 77% | 76% | 96%, 31%, 100%, 88% |
| Hints | Median | 4, 11, 17 | 0.79 | 77% | 82% | 96%, 31%, 100%, 88% |
| Hints | Good | 6, 15, 22 | 0.59 | 84% | 91% | 96%, 50%, 100%, 100% |
| Hints | Expert | 10, 17, 27 | 0.5 | 93% | 95% | 100%, 75%, 100%, 100% |
| Light | First go | 0, 4, 12 | 1.46 | 55% | 46% | 75%, 13%, 88%, 50% |
| Light | Novice | 0, 5, 11 | 1.48 | 48% | 54% | 63%, 6%, 88%, 50% |
| Light | Median | 1, 6, 14 | 1.29 | 59% | 66% | 79%, 19%, 88%, 50% |
| Light | Good | 2, 10, 17 | 1.21 | 66% | 72% | 83%, 31%, 88%, 63% |
| Light | Expert | 3, 12, 24 | 0.89 | 77% | 82% | 96%, 25%, 100%, 100% |
| Off | First go | 0, 2, 9 | 1.61 | 46% | 39% | 58%, 13%, 75%, 50% |
| Off | Novice | 0, 3, 10 | 1.41 | 55% | 47% | 79%, 13%, 88%, 38% |
| Off | Median | 1, 5, 12 | 1.48 | 57% | 57% | 75%, 19%, 88%, 50% |
| Off | Good | 1, 6, 13 | 1.25 | 64% | 63% | 75%, 25%, 88%, 88% |
| Off | Expert | 2, 9, 18 | 1.05 | 63% | 77% | 88%, 0%, 100%, 75% |
<!-- difficulty:end -->

## Scout Swing (2026-11-03, branch `swing-difficulty`)

Swing has one assist level today. Its aids only show things: the target ring, the sweet-spot tick on the pullback, the drag-distance ring, and on the green the slope grid and the pace number ("plays X m"). None of them changes the sim or the replay. The one helper value is `game.js` `easeK`: a new golfer's logged swing wobble is multiplied by 0.7 in the first two rounds and by 0.85 up to round five. It is applied before the stroke is logged, so a replay sees the same integers. Nelson decided on 2026-11-03 that every game gets the same four assist levels (Beginner, Amateur, Pro and Elite). Their design is in progress, so this section measures the one level, and `tools/difficulty/swing.js` `LEVELS` is ready to take four.

### The bot golfers

Each stroke is a real gesture. For a full swing the bot draws the pull back and the swing up through the ball as 120 Hz screen points with their own times. For a wedge (the flick) and a putt (the push) it uses `golf-v3/touch-sim.js`, the phone stream simulator. The game's own reader (`golf-v3/swing.js` `features`) turns the points into the logged numbers: power, aim, path and wobble. The bot sees what the game shows a player: the suggested club, the target ring (the pin, or a spot down the fairway when the club does not reach), the sweet-spot tick, and on the green the pace number and the slope grid. The values below are assumptions, not measurements of people, as for the Smash and Sixes bots.

| Level | Aim spread | Power spread (own bias) | Swing curve, wobble | Eases off through the ball | Aims off for the crosswind | Plans the finish, not the carry | Plays the break (spread) | Putt pace spread | Wobble ease (`easeK`) |
|---|---|---|---|---|---|---|---|---|---|
| First go | 6 deg | 14% (8%) | 8 px, 12 px | 30% | none | no | 35% (50%) | 20% | 0.7 |
| Novice | 4.5 deg | 10% (6%) | 6 px, 9 px | 20% | 25% | 30% | 55% (40%) | 15% | 0.85 |
| Median | 3.2 deg | 7% (4%) | 4 px, 6 px | 12% | 50% | 60% | 75% (30%) | 11% | 1 |
| Good | 2.2 deg | 5% (3%) | 3 px, 4 px | 6% | 70% | 85% | 90% (20%) | 8% | 1 |
| Expert | 1.4 deg | 3.5% (2%) | 2 px, 2.5 px | 3% | 85% | all | 100% (12%) | 5.5% | 1 |

The swipe sizes are for a 390 px wide phone held upright (a full swing is 164 px). A golfer who plans also lays up: when a calm strike with the suggested club would finish in water or out of bounds, it takes less club. The game reads the bots' swings as these strikes (an iron and a driver, 600 swings): first go 38% flush, 48% solid, 13% thin; median 82%, 13%, 5%; expert 95%, 5%, 0%.

### The target curves, and why

- **SW1: the guided hole.** A first-go golfer finishes the first hole of the first Daily without a pick-up (at least 90 percent). The first hole is where the three guided steps run (tap a target, swing, putt). They are hints only, so the hole is a real hole. A pick-up on the first hole teaches that the game is too hard.
- **SW2: the first Daily.** A first-go golfer picks up (par plus 4) on at most 15 percent of holes. A new golfer finishes most holes of the first round.
- **SW3: skill shows on the card.** A median golfer scores at least 1 stroke a Daily lower than a first-go golfer, and a good golfer at least 1 stroke lower than a median one. The board ranks strokes, so a better golfer must score better. The novice and the expert are left out on purpose: a novice scores like a first-go golfer (the first-go golfer has the stronger ease of the first rounds), and an expert scores like a good golfer (see "What the measures say"). A step of 0.25 strokes cannot be measured in a quick sample.
- **SW4: a fair board.** The Daily scores of a field of novice, median and good golfers spread with a standard deviation of at least 1.5 strokes. A three-hole round has few possible scores; with a narrow spread most of the board ties.
- **SW5: the top stays hard.** An expert does not average under par in the Daily. The holes stay a challenge for the best golfers.
- **SW6: every hole is fair.** On the Range (each hole at its middle pin) a median golfer averages no worse than a triple bogey (+3) on the hardest hole. A hole over that is a hole problem, not an assist problem.

The Coach-to-Off style ladder curves (each assist level clearly easier than the next) come with the four shared levels.

### What the measures say (one level, 2026-11-03)

The tables below (`run.js --games swing --k 1`; 20 Dailies per level) and a first run of 40 Dailies per level agree:

- A first-go golfer scores about +6 a Daily (a double bogey a hole) and picks up on 10 to 12 percent of holes. 88 to 90 percent finish the guided hole without a pick-up, so SW1 sits on its target. The pick-ups come from the par 3s with a water carry (Tide Pool, Heron Pond): the guided hole is always the Daily's par 3. No helper value changes here. The Beginner level of the four is the place to help a first-go golfer over water, or a hole change can do it.
- The levels separate from first go (+5.8 to +6.3) to median (+2.9 to +3.7) and good (+1.0 to +1.2). A novice scores like a first-go golfer, and an expert like a good golfer (+1.0 to +1.2). With the strike mostly flush, the score comes from the plan and the green, and a steadier hand gains little more. The four levels may change that. It is a finding, not a fault in a curve.
- Putting is where most strokes go: a first-go golfer three-putts 30 to 51 percent of holes, a median golfer 23 to 37 percent, an expert 7 to 17 percent.
- The board spread is wide: a field of novice, median and good golfers spreads 2.6 strokes (SW4).
- The hardest holes for a median golfer at the middle pin are Long Water, Tide Pool, Lighthouse and Long Dunes (+2 to +2.5). No hole is over the SW6 limit, so no curve needs a hole change.
- The Weekend 9 is hard for a first-go golfer (+26 over 9 holes, 19 percent of holes picked up). The Weekend is not a first-round mode, so no curve covers it.
- Time: the six Swing curves took 77 s in `check.js` (part of `npm test`), with the machine at a load average of 113 to 249. A quiet machine is faster. Rounds that several curves share are measured once (`swing.js` caches them).

<!-- swing:start -->
_Generated by `node tools/difficulty/run.js` (or `--games swing`) on 2026-11-03 (sample scale 1). Do not edit by hand: run it again._

### Swing: the curves

| Curve | What it checks | Target | Measured |
|---|---|---|---|
| SW1 | The guided hole: a first-go golfer finishes the first hole of the first Daily without a pick-up (share of players) | >= 0.9 | 0.88 (off target) |
| SW2 | The first Daily: a first-go golfer picks up on few holes (share of holes picked up) | <= 0.15 | 0.1 |
| SW3 | Skill shows on the card: a median golfer scores clearly lower than a first-go golfer in the Daily, and a good golfer clearly lower than a median one (the smaller step) (strokes per Daily, smaller step) | >= 1 | 2.25 |
| SW4 | A fair board: the Daily scores of a field of novice, median and good golfers spread wide (standard deviation) (strokes) | >= 1.5 | 2.56 |
| SW5 | The top stays hard: an expert does not average under par in the Daily (strokes to par per Daily) | >= 0 | 0.92 |
| SW6 | Every hole is fair (the Range, the middle pin): a median golfer averages no worse than a triple bogey on the hardest hole (strokes to par, worst hole) | <= 3 | 2.25 |

### Swing: the Daily Round (3 holes, 10 real days from 2026-11-04, the one assist level)

| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |
|---|---|---|---|---|---|---|---|---|---|
| First go | +5.75 (+3, +6, +9) | 1.81 | 12% | 2.27 | 30% | 28% | 12% | 53% | +1.45, +1.85, +2.45 |
| Novice | +5.5 (+3, +6, +8) | 1.69 | 5% | 2.28 | 35% | 50% | 17% | 60% | +1.2, +2.05, +2.25 |
| Median | +2.85 (+1, +3, +5) | 1.59 | 0% | 2.15 | 23% | 40% | 25% | 86% | +0.9, +1.1, +0.85 |
| Good | +1.2 (-1, +1, +4) | 1.63 | 0% | 1.73 | 15% | 45% | 45% | 92% | +0.45, +0.35, +0.4 |
| Expert | +1 (-1, +1, +3) | 1.48 | 3% | 1.67 | 7% | 65% | 45% | 93% | +0.3, +0.55, +0.15 |
| First go, first Daily (the guided hole first) | +6.03 (+3, +6, +9) | 2.2 | 11% | 2.44 | 40% | 33% | 13% | 53% | +1.6, +1.93, +2.5 |

The guided hole (the first hole of a new golfer's first Daily) is finished without a pick-up by 90% of first-go golfers.

### Swing: the Weekend 9

| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |
|---|---|---|---|---|---|---|---|---|---|
| First go | +25.67 (+17, +27, +33) | 6.6 | 19% | 2.67 | 56% | 39% | 19% | 52% | +3, +2.44, +3.11 |
| Median | +10.33 (+7, +10, +14) | 2.87 | 4% | 1.7 | 7% | 50% | 15% | 81% | +1.56, +0.78, +1.11 |
| Expert | +4.33 (+2, +5, +6) | 1.7 | 0% | 1.67 | 11% | 61% | 41% | 97% | +0.67, +0.78, 0 |

### Swing: the Range, every hole at its middle pin (strokes to par; picked up, if any)

| Hole | Par | First go | Median | Expert |
|---|---|---|---|---|
| Lakeside (lakeside) | 3 | +1 | +0.5 | +0.5 |
| The Gap (gap) | 3 | +1 | +1 | 0 |
| Dune Wind (dunes) | 3 | +3 | +1 | +1.5 |
| The Dogleg (dogleg) | 4 | +3 | +1.5 | 0 |
| The Narrows (narrows) | 4 | +4, 100% picked up | 0 | +0.5 |
| Ridge Line (ridge) | 4 | +2.5 | +1 | +1 |
| Long Water (longwater) | 5 | +3, 50% picked up | +2, 50% picked up | +1 |
| Creek Bend (creek) | 5 | +2 | +1 | 0 |
| Home (home) | 5 | +2 | +0.5 | 0 |
| Sea Gate (sm1) | 4 | +4 | +0.5 | +0.5 |
| Marram (sm2) | 3 | +2 | +1 | +0.5 |
| The Spit (sm3) | 5 | +1.5 | 0 | -0.5 |
| Lighthouse (sm4) | 4 | +4 | +2 | 0 |
| Tide Pool (sm5) | 3 | +4, 100% picked up | +2.5, 50% picked up | +2 |
| Long Dunes (sm6) | 5 | +3 | +2 | +1.5 |
| Kettle (sm7) | 4 | +3.5 | +1 | +1 |
| Estuary (sm8) | 4 | +2.5 | +0.5 | 0 |
| Clubhouse Links (sm9) | 5 | +4, 50% picked up | +1.5 | +0.5 |
| First Pines (hp1) | 4 | +2.5 | +2 | +0.5 |
| Heron Pond (hp2) | 3 | +3.5, 50% picked up | +1.5 | +2.5, 50% picked up |
| The Chute (hp3) | 4 | +2.5 | +1 | 0 |
| Heather Bowl (hp4) | 5 | +3 | +0.5 | -0.5 |
| Old Cedar (hp5) | 3 | +1 | +0.5 | 0 |
| Long Pines (hp6) | 5 | +1.5 | 0 | -0.5 |
| Sandhills (hp7) | 4 | +3 | +0.5 | 0 |
| Ravine (hp8) | 4 | +4, 50% picked up | 0 | +1 |
| Heron Home (hp9) | 5 | +2 | +0.5 | -1 |
<!-- swing:end -->
