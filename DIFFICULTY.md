# Difficulty and the first five minutes: Scout Smash and Scout Sixes

The target curves for each helper level, the bots that measure them on the real sims, and the tuning that meets them. Branch `difficulty`, 2026-10-29.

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
- **SX5: the Daily at Coach is safe for a first go.**
- **SM5, SX6, SM10: the top stays hard.** An expert at Off wins at most 60 percent of points against the Elite opponent, serves at most 15 percent aces there, and loses at least 1.5 wickets in the Daily Field at Off.
- **SM6, SM7, SX7: each step up is harder.** The tiers are in order (Novak Jogovic no harder than the Elite), and each helper is clearly easier than the one above it.
- **SM8, SM9: the drop shot and the volley are learnable** at Hints (Nelson: the drop was too hard, the volley unclear): a median player gets 2 stars (7 of 10).

## What changed

| Change | File | Why (measured) |
|---|---|---|
| Sixes Hints assist level 0.6 to 1.1 | `sixes/prototype/config.js` `assist.tier` | At 0.6 a median batter lost 2.0 of 3 wickets in the Daily Field, and a third of innings ended all out before 12 balls (Nelson: the Daily was too hard). Coach (1.6) had a let-off and Hints none, so the step from Coach to Hints was a cliff: out on 2 to 6 percent of balls at Coach, 14 to 26 percent at Hints. 1.1 brings a small let-off and a wider timing window |
| Sixes `assist.floor`: the bowler's own tier level, kept at the old values | `config.js`, `sim.js` assistOf, `main.js` helpOrTier | Free innings and the nets use the higher of the helper and the bowler's tier. Without a separate floor, the Hints change would also make the club bowlers easier at Light and Off |
| Smash Hints: timing window 1.3 to 1.45, timing turn 0.7 to 0.6, sweet spot 1.2 to 1.3, penalties 0.7 to 0.6-0.65 | `smash/config.js` `guides.intermediate` | Hints is the Daily's default. A first-go player scored 1 point or fewer in 31 percent of Dailies at Hints. Hints now sits halfway between Coach and Light |
| Novak Jogovic: err 1.8 to 2.3, timing 11 to 14 ms, speed 6.8 to 6.4, reaction 0.15 to 0.17 | `smash/config.js` | The Advanced opponent was harder than both Elite opponents (MECHANICS.md S10). The mechanics bench's measured fix |
| Smash guided serve step: 2 serves in (the toss and the swing), not a flat, a kick and a slice | `smash/tutorial.js` | The step taught three things. The kick and the slice are the Practice drills' |
| Smash guided aim step: 2 cross-court, not 3 | `smash/tutorial.js` | A first-go player's timing error turns the ball as much as the aim does: the median first-go player needed 7 balls (p90 11) for 3, past the Skip nudge |
| Sixes guided aim step: the machine pitches just outside off stump (0.2 m) | `sixes/prototype/src/ui/firstmatch.js` | A drive into the off side from a ball on the stumps is across the line: a first-go player landed 44 percent of balls there; from just outside off, 85 percent |

The two sim constant changes (the helpers, Novak) change ranked replays. No old logs are kept (Nelson, 2026-10-23 and 24); `api/replay-test.js` plays the live sims, and the Sixes replay reads the levels from `config.js`.

## The guided first matches, step by step

Each step must teach one thing, the player must succeed early, and nothing may cover the bowler or the server.

Smash (`smash/tutorial.js`, 8 steps): move, timing, aim, serve, split step, dive, scoring, the Daily card. Serve taught three serves in one step; now one. The split step asks the player to move after the shot and then be still: one idea, the split step. The card placement rule (clear of the far end: the server, the toss, the opponent's contact) is unchanged and its test passes at 11 screen sizes.

Sixes (`src/ui/firstmatch.js`, 7 steps): footwork, timing, aim, leave, running, an over, the Daily card. Each teaches one thing. The card and the ghosts keep clear of the bowler's corridor (unchanged).

## Decisions for Nelson

- **The first Daily at Hints against an Elite opponent.** A first-go player wins nothing against Pete Hopras or Steffi Grass at either helper, and the Daily is the main button. The helpers cannot fix that and keep the top hard. Options: offer Coach as the Daily helper until the player finishes the guided match or wins a match (Coach and Hints share the Assisted board), or point a brand-new player to the guided match before the Daily. Not changed: the Daily's default helper (Hints) is your call of 2026-10-22.
- **Sixes Light and Off are close.** A median batter loses about 2.3 wickets at Light and 2.5 at Off. If you want Light to be a real middle step, its level (0.35) can go up the same way.
- The bot levels are assumptions. One real playtest with a few new players (balls to the first hit, Dailies finished) would calibrate them.

## Measured

<!-- difficulty:start -->
<!-- difficulty:end -->
