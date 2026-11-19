# Difficulty and the first five minutes: Scout Smash, Scout Sixes and Scout Swing

The target curves for each helper level, the bots that measure them on the real sims, and the tuning that meets them. Branch `difficulty`, 2026-10-29.

## Summary

- Measured on main, 5 of the 17 curves were off target; on this branch all 17 are on target. `npm test` now fails if one goes off.
- Sixes: the Daily Field at Hints (the default helper) was too hard. A median batter lost 2.0 of 3 wickets and batted out the 12 balls in 68 percent of innings. Now 1.5 wickets and 93 percent. Light and Off are unchanged.
- Smash: the Daily Tiebreak at Hints is easier for new and median players (a median player wins 68 percent of Dailies, was 48). Novak Jogovic is no longer harder than the Elite opponents.
- The guided first matches: every step now gives a first-go player a success within 3 tries (the Sixes aim step was at 70 percent of players). The Smash serve step teaches one thing.
- 2026-10-30 (branch `difficulty-2`, Nelson's two decisions): a new Smash player's Dailies play at Coach until the guided match is done; Sixes Off is easier (an expert bats out most Off innings, a median batter has a real chance) and stays clearly harder than Light. The curves now number 20, and the harness plays the new weekday rules of the Daily.
- 2026-10-31 (branch `difficulty-3`, the Sixes rebuild on `sixes-feel` 8fa3162): Sixes has no automatic runs (sim v31) and a new batting model (v32). The harness bats with v32 and calls its own runs. All 22 curves pass with the helper levels unchanged. Two new curves: SX10 (the run light is honest) and SX11 (the batting alone keeps the helper order). The tier bot and the Beginner build gate have new run targets.
- 2026-11-03 (branch `swing-difficulty`): Scout Swing joins the harness. Bot golfers draw real swipes and play the real Swing sim in the Daily Round, the Weekend 9, the Range and the guided hole. Swing has the four shared levels (Beginner, Amateur, Pro, Elite); Beginner and Amateur help the aim and the putts in the sim, and the record keeps the level for the replay. Eight curves (SW1 to SW8) all pass. Tide Pool's water drop needs a hole change. Section "Scout Swing".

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

### The four assist levels

Nelson decided on 2026-11-03 (`docs/systems-design.md` sections 1 and 5a) that every game has the same four levels, and that Swing's Beginner and Amateur get real help in the sim, "especially around putting". The stored ids match Smash and Sixes. The levels live in `golf-v3/rules.js` `LEVELS`, so the game, the server replay and the harness read one table.

| Level (id) | What the game shows | Help in the sim |
|---|---|---|
| Beginner (`beginner`) | Target ring, sweet-spot tick, landing preview, distance ring and "plays X m", green-read chip | Aim: a swipe within 8 deg of the target line is drawn toward it, by up to 60 percent. Putts: the stroke's wobble and path cut by 60 percent; a pace within 40 percent of the pace that rolls the putt's length plus 30 cm is drawn toward it, by up to 50 percent; a start line within 3 deg of the line that finishes nearest the hole is drawn toward it, by up to 35 percent |
| Amateur (`intermediate`) | Target ring, distance ring and "plays X m", green-read chip | Aim: within 5 deg, up to 35 percent. Putts: wobble and path cut by 35 percent; pace within 25 percent, up to 30 percent; line within 2 deg, up to 20 percent |
| Pro (`advanced`) | Target ring | None |
| Elite (`elite`) | Nothing | None |

- No level shows the wind or the break line. The putting line help works inside the sim and draws nothing.
- Every help fades to nothing at the edge of its window, so a bad shot stays a bad shot. The help is minor: a good golfer at Elite still scores about the same as a median golfer at Beginner.
- A round keeps the level it started with. The Daily record stores it (`level`), and `api/_lib/replay/swing.js` replays at the record's level. A record with no level (every round before levels) gets no help, so its replay is unchanged. The registry check and the replay reject an unknown level. A challenge ghost plays at the sender's level (`api/_lib/social.js` `ghostLevel`, `rules.js` pack and unpack).
- The player picks the level in Settings (Assist; Amateur until then). A new golfer's first Daily plays at Beginner until the guided first hole is done (`game.js` `levelFor`; the guided hole is that Daily's first hole).
- The green slope grid stays at every level: it is the green itself, not a guide.
- Boards: the badges and the Everyone and Pro and Elite chips belong to the `levels` branch (the consistency session). This branch only stores the level.

The `game.js` `easeK` stays as it was: a new golfer's logged swing wobble is multiplied by 0.7 in the first two rounds and by 0.85 up to round five. It is applied before the stroke is logged, so a replay sees the same integers.

### The bot golfers

Each stroke is a real gesture:
- For a full swing, the bot draws the pull back and the swing up through the ball as 120 Hz screen points with their own times.
- For a wedge (the flick) and a putt (the push), it uses `golf-v3/touch-sim.js`, the phone stream simulator.
- The game's own reader (`golf-v3/swing.js` `features`) turns the points into the logged numbers, and `rules.js` `stroke()` plays them at the round's level.

The bot sees what its level shows: the suggested club, the target ring, the sweet-spot tick, the landing preview, and on the green the pace number and the chip. The values below are assumptions, not measurements of people, as for the Smash and Sixes bots.

| Level | Aim spread | Power spread (own bias) | Swing curve, wobble | Eases off through the ball | Backswing, downswing | Aims off for the crosswind | Plans the finish, not the carry | Plays the break (spread) | Putt pace spread | Wobble ease (`easeK`) |
|---|---|---|---|---|---|---|---|---|---|---|
| First go | 6 deg | 14% (8%) | 4 px, 8 px | 45% | 300 ms, 160 ms | none | no | 35% (50%) | 20% | 0.7 |
| Novice | 4.5 deg | 10% (6%) | 3 px, 6 px | 30% | 380 ms, 145 ms | 25% | 30% | 55% (40%) | 15% | 0.85 |
| Median | 3.2 deg | 7% (4%) | 2.5 px, 4 px | 18% | 450 ms, 130 ms | 50% | 60% | 75% (30%) | 11% | 1 |
| Good | 2.2 deg | 5% (3%) | 2 px, 3 px | 8% | 500 ms, 125 ms | 70% | 85% | 90% (20%) | 8% | 1 |
| Expert | 1.4 deg | 3.5% (2%) | 1.5 px, 2 px | 3% | 520 ms, 120 ms | 85% | all | 100% (12%) | 5.5% | 1 |

The swipe sizes are for a 390 px wide phone held upright (a full swing is 164 px). The game reads the bots' swings (an iron and a driver, 600 swings) as these strikes:

| Level | Flush | Solid | Thin | Path spread |
|---|---|---|---|---|
| First go | 46% | 37% | 17% | 13 deg |
| Median | 77% | 17% | 6% | 7.5 deg |
| Expert | 96% | 4% | 0% | 5 deg |

A golfer who plans also lays up: when a calm strike with the suggested club would finish in water or out of bounds, it takes less club. When a level does not show an aid, the matching judgement is rougher:
- No target ring: the aim spreads 15 percent more.
- No sweet-spot tick: the power is judged from the club's carry, with the power spread again on top.
- No landing preview: the golfer plans the finish 40 percent less.
- No distance ring: the putt pace spreads 35 percent more, and a wedge's power 30 percent more.
- No green-read chip: the golfer plays 15 percent less of the break, with 30 percent more spread.

### The target curves, and why

- **SW1: the guided hole, at Beginner.** A first-go golfer finishes the first hole of the first Daily without a pick-up (at least 90 percent). The three guided steps (tap a target, swing, putt) run on that hole and are hints only, so it is a real hole. A pick-up there teaches that the game is too hard.
- **SW2: the first Daily, at Beginner.** A first-go golfer picks up (par plus 4) on at most 12 percent of holes.
- **SW3: skill shows on the card, at Amateur (the Daily's default).** A median golfer scores at least 1 stroke a Daily lower than a first-go golfer, and a good golfer at least 1 stroke lower than a median one. The board ranks strokes, so a better golfer must score better. The novice and the expert are left out on purpose: a novice scores like a first-go golfer (who has the stronger ease of the first rounds), and an expert scores close to a good golfer.
- **SW4: a fair board, at Amateur.** The Daily scores of a field of novice, median and good golfers spread with a standard deviation of at least 1.5 strokes. A three-hole round has few possible scores; with a narrow spread most of the board ties.
- **SW5: the top stays hard, at Elite.** An expert does not average under par in the Daily.
- **SW6: every hole is fair, at Amateur.** On the Range (each hole at its middle pin) a median golfer picks up on no hole more than 1 try in 4. The pick-up share is the measure, because the pick-up limit hides how bad a hole is in the average score. The quick sample plays 4 tries a hole, so 1 in 4 is the finest step it can measure. The harness plays the Range as the game does (`game.js startRound`: a round of mode `practice`): only the holes that are not retired, the clean drops and the new lies always, and the wind of the day. Each try plays on its own day, so the 4 tries see 4 winds: one windy day can make a hole hard (Quarry, lw5v2, with the 6.4 m/s wind of 2026-11-23: 7 of 24 tries picked up), and the curve is about the hole, not one day's wind. Until 2026-11-19 every try played the Daily of 2026-11-04 with the old drops, and Tide Pool was left out by name.
- **SW7: each level that helps is easier than the next.** A median golfer scores at least 0.4 strokes a Daily lower at Beginner than at Amateur, and at Amateur than at Pro. This is the same ladder rule as Smash and Sixes. A step of 0.4 strokes needs 60 rounds a level to see, so this curve plays 60.
- **SW9: Elite is not easier than Pro.** Elite takes away only the target ring of Pro. On the old holes the ring was worth about half a stroke a Daily to a median golfer (0.58). On the v2 holes (the Daily from 2026-11-09) it is worth about nothing: Elite minus Pro is 0.03 strokes a Daily, with a standard error of 0.15 (240 rounds a level, the Dailies from 2026-11-23). SW7 asked for 0.4 on this step too, and failed from 2026-11-09. A clear step needs a game change at Elite (a decision for Nelson). Until then SW9 only stops Elite from playing easier than Pro.
- **SW8: the putting help.** A median golfer three-putts at least 15 points fewer holes at Beginner than at Elite (Nelson: "especially around putting").

### What the measures say (2026-11-03)

The tables below come from `run.js --games swing --k 1` (60 Dailies a level for the ladder, 20 a row elsewhere).

- **The ladder:** a median golfer scores about +1.9 a Daily at Beginner, +2.6 at Amateur, +3.5 at Pro and +4.1 at Elite. Most of the help is on the green: three-putts fall from 44 percent of holes at Elite to 16 percent at Beginner.
- **First go:** a first-go golfer at Beginner scores about +6 a Daily and picks up on 6 to 8 percent of holes. 93 to 97 percent finish the guided hole without a pick-up.
- **The top end:** an expert at Elite scores about +1.4 to +2.2 a Daily. With the strike mostly flush, the score comes from the plan and the green, so an expert gains little over a good golfer.
- **A hole problem (Tide Pool, sm5):** the water drop of Tide Pool (par 3) is in fescue. From fescue the longest club allowed is the 7-iron, at 55 percent power, and only a near-full 7-iron carries the water. A median golfer at Amateur picks up on 83 percent of tries at the middle pin (6 tries), and a first-go golfer goes into the water again and again. No assist value fixes this: SW6 can only pass with a hole change. The drop needs to move to a lie where a wedge carries the water (the `swing-sim` branch owns the holes). Until then SW6 leaves Tide Pool out by name. (2026-11-19: the clean drops moved it, a median golfer picks up 0 of 24 tries, and it is retired with Saltmarsh v1.)
- No other hole goes over 1 pick-up in 6 tries for a median golfer at Amateur. The hardest are Ridge Line, Creek Bend, Home, Sea Gate and Long Pines.
- **Time:** the eight Swing curves take about 90 s in `check.js` (part of `npm test`) on this machine at a low load.

<!-- swing:start -->
_Generated by `node tools/difficulty/run.js` (or `--games swing`) on 2026-11-03 (sample scale 1). Do not edit by hand: run it again._

### Swing: the curves

| Curve | What it checks | Target | Measured |
|---|---|---|---|
| SW1 | The guided hole (Beginner): a first-go golfer finishes the first hole of the first Daily without a pick-up (share of players) | >= 0.9 | 0.96 |
| SW2 | The first Daily (Beginner): a first-go golfer picks up on few holes (share of holes picked up) | <= 0.12 | 0.07 |
| SW3 | Skill shows on the card (Amateur): a median golfer scores clearly lower than a first-go golfer in the Daily, and a good golfer clearly lower than a median one (the smaller step) (strokes per Daily, smaller step) | >= 1 | 1.5 |
| SW4 | A fair board (Amateur): the Daily scores of a field of novice, median and good golfers spread wide (standard deviation) (strokes) | >= 1.5 | 2.38 |
| SW5 | The top stays hard (Elite): an expert does not average under par in the Daily (strokes to par per Daily) | >= 0 | 2.17 |
| SW6 | Every hole is fair (the Range at Amateur, the middle pin): a median golfer picks up on no hole more than 1 try in 4 (the worst hole; Tide Pool left out until its drop moves) (share of tries picked up, worst hole) | <= 0.25 | 0.25 |
| SW7 | Each level is easier than the next: a median golfer scores clearly lower at Beginner than Amateur, at Amateur than Pro, and at Pro than Elite (the smallest step) (strokes per Daily, smallest step) | >= 0.4 | 0.58 |
| SW8 | The putting help (Nelson: "especially around putting"): a median golfer three-putts clearly fewer holes at Beginner than at Elite (Elite minus Beginner, share of holes) | >= 0.15 | 0.29 |

### Swing: a median golfer at each assist level (the Daily Round, 60 rounds each: the same golfers and days)

| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |
|---|---|---|---|---|---|---|---|---|---|
| Beginner | +1.93 (0, +2, +4) | 1.71 | 2% | 1.83 | 16% | 54% | 39% | 83% | +0.53, +0.65, +0.75 |
| Amateur | +2.55 (0, +3, +5) | 1.79 | 1% | 2.06 | 22% | 42% | 42% | 80% | +0.7, +0.85, +1 |
| Pro | +3.5 (+1, +4, +6) | 1.87 | 2% | 2.36 | 43% | 51% | 36% | 80% | +1.13, +1.25, +1.12 |
| Elite | +4.08 (+1, +4, +7) | 2.06 | 4% | 2.49 | 44% | 45% | 41% | 82% | +1.28, +1.52, +1.28 |
| Expert at Elite | +2.05 (0, +2, +5) | 2.04 | 0% | 2.22 | 32% | 57% | 45% | 96% | +1.2, +0.3, +0.55 |

### Swing: the Daily Round at Amateur (the Daily's default; 3 holes, 10 real days from 2026-11-04)

| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |
|---|---|---|---|---|---|---|---|---|---|
| First go | +6.55 (+3, +7, +9) | 2.18 | 8% | 2.5 | 45% | 33% | 10% | 60% | +1.95, +2.2, +2.4 |
| Novice | +4.8 (+2, +5, +7) | 1.72 | 2% | 2.45 | 47% | 45% | 13% | 67% | +1.65, +1.3, +1.85 |
| Median | +2.95 (+1, +3, +6) | 1.88 | 3% | 2.12 | 27% | 50% | 42% | 79% | +0.85, +0.8, +1.3 |
| Good | +1.6 (0, +1, +4) | 1.69 | 2% | 1.8 | 12% | 53% | 38% | 93% | +0.3, +0.6, +0.7 |
| Expert | +0.85 (-1, +1, +3) | 1.8 | 2% | 1.72 | 15% | 75% | 53% | 99% | +0.5, +0.1, +0.25 |
| First go, first Daily at Beginner (the guided hole first) | +6.23 (+4, +7, +9) | 1.89 | 7% | 2.61 | 50% | 42% | 11% | 64% | +2.2, +1.9, +2.13 |

The guided hole (the first hole of a new golfer's first Daily) is finished without a pick-up by 97% of first-go golfers.

### Swing: the Weekend 9 at Amateur

| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |
|---|---|---|---|---|---|---|---|---|---|
| First go | +23.33 (+17, +24, +29) | 4.92 | 15% | 2.15 | 41% | 39% | 7% | 55% | +2.67, +2.56, +2.56 |
| Median | +7 (+4, +6, +11) | 2.94 | 4% | 1.89 | 15% | 67% | 44% | 88% | +0.78, +0.56, +1 |
| Expert | +6 (+4, +5, +9) | 2.16 | 4% | 1.63 | 11% | 72% | 41% | 92% | +1, +0.89, +0.11 |

### Swing: the Range at Amateur, every hole at its middle pin (strokes to par; picked up, if any)

| Hole | Par | First go | Median | Expert |
|---|---|---|---|---|
| Lakeside (lakeside) | 3 | +1 | +0.5 | 0 |
| The Gap (gap) | 3 | +1.5 | +0.5 | -0.5 |
| Dune Wind (dunes) | 3 | +3 | +1.5 | +1 |
| The Dogleg (dogleg) | 4 | +3, 50% picked up | +0.5 | +0.5 |
| The Narrows (narrows) | 4 | +3 | +0.5 | 0 |
| Ridge Line (ridge) | 4 | +4, 100% picked up | +3.5, 50% picked up | +1 |
| Long Water (longwater) | 5 | +2.5, 50% picked up | 0 | 0 |
| Creek Bend (creek) | 5 | +2 | 0 | 0 |
| Home (home) | 5 | +2 | +2, 50% picked up | 0 |
| Sea Gate (sm1) | 4 | +1 | +2, 50% picked up | -0.5 |
| Marram (sm2) | 3 | +1.5 | +0.5 | 0 |
| The Spit (sm3) | 5 | +3, 50% picked up | -1 | -1 |
| Lighthouse (sm4) | 4 | +2.5 | +1.5 | 0 |
| Tide Pool (sm5) | 3 | +3, 50% picked up | +4, 100% picked up | +3, 50% picked up |
| Long Dunes (sm6) | 5 | +2.5 | +3 | +0.5 |
| Kettle (sm7) | 4 | +2.5 | +0.5 | 0 |
| Estuary (sm8) | 4 | +2.5 | 0 | -1 |
| Clubhouse Links (sm9) | 5 | +3.5, 50% picked up | +2.5 | 0 |
| First Pines (hp1) | 4 | +2 | 0 | 0 |
| Heron Pond (hp2) | 3 | +2 | +1.5 | 0 |
| The Chute (hp3) | 4 | +2 | 0 | +0.5 |
| Heather Bowl (hp4) | 5 | +2 | +2.5 | -1 |
| Old Cedar (hp5) | 3 | +2 | +0.5 | 0 |
| Long Pines (hp6) | 5 | +1.5 | +2.5, 50% picked up | -1 |
| Sandhills (hp7) | 4 | +1 | 0 | +0.5 |
| Ravine (hp8) | 4 | +3 | +1 | 0 |
| Heron Home (hp9) | 5 | +1.5 | -0.5 | -0.5 |
<!-- swing:end -->
