# Running between the wickets (Sixes)

Branch `running-feel` (from `main` 722795c). Nelson: "running between the wickets is broken". The aim: running that looks, feels and scores like real cricket.

Phase 1 (this part) measures what the game does now and names the causes. Phase 2 proposes the model. Phase 3 builds it after the coordinator confirms phase 2.

## The lab

| Tool | What it measures |
|---|---|
| `node tools/mechanics/sixes/running.mjs [--balls 1200] [--json out.json]` | The sim alone (`sixes/prototype/sim.js`), no browser, about 1 minute for 1,200 balls. Real hit balls (seven bowlers, every direction, a player's swing as in `qa_running.cjs`). Each hit ball is played again with ten call plans on the same seed: no call, a single called 0.0, 0.2, 0.5, 1.0 and 1.5 s after contact, two called at once, two called at the turn, three, and "yes" then "no". Both batters are read every tick. Also the run model alone (no ball, no throw), set against the Run-2 and Run-a-Three fitness tests. |
| `node tools/mechanics/sixes/runframes.mjs [--seconds 150] [--query demoloft] [--json out.json]` | The batters as they are drawn, in the game's own page (headless Chrome, the demo innings with run calls). Each frame: the drawn body against the sim's, the bat's toe when the sim puts a batter in his ground, the turn against the ball's side, the bat carried, batters left standing after the ball, the non-striker backing up, the no-call balls. It reads `batToe` and `run.n` from `window.__actorsDbg` (added on this branch, render debug only). |
| `node tools/mechanics/sixes/filmstrip.mjs` | Contact sheets, as before; now also `--scenario one` (one call) and `--query demoloft`. |

Data: 1,200 balls in the sim (1,006 hits: 958 fielded, 48 boundaries; the rest caught or played on) at the English ground, and 200 s of the demo in the browser twice (drives to mid-off; lofted drives). The raw data and the strips are in the group's notes folder, `running/`.

## Phase 1: what the game does, against real cricket

### The numbers

| What | Sixes now | Real cricket | Source |
|---|---|---|---|
| Two runs from the line, bat slid over at each end (Run-2 test, 35.4 m) | 6.92 s | international men 6.10 s (sd 0.16); club 6.15 to 6.40 s; elite under 5.95 s | [Run-2 test norms](https://www.topendsports.com/testing/tests/run-2-cricket.htm) |
| Three runs from the line (Run-a-Three, 53 m) | 10.68 s | professionals 8.5 to 9.0 s; club 9.5 to 10.5 s | [Run-a-Three norms](https://www.topendsports.com/testing/tests/run-a-three.htm) |
| One run from the line | 3.18 s | about 3.0 s (half a Run-2 less the turn) | derived |
| A single from contact (striker) | 3.48 s (0.3 s to recover from the stroke, then 3.18 s) | | |
| First 5 m | 1.54 s (a constant 4.2 m/s2) | about 1.0 to 1.1 s for trained team-sport athletes (not cricket data; to confirm) | general sprint testing |
| Top speed | 7.0 m/s, reached after 1.67 s and 5.8 m | about 7 to 8 m/s with pads and a bat (to confirm) | |
| Arrival at an end where they turn | brakes from 2.6 m out to a stop, the body 1.15 m short of the line, 0.33 s still, then accelerates from 0 | runs in hard, plants, slides the bat over, turns facing the ball, pushes off | Run-2 protocol: "slide the bat over the crease" |
| Arrival on the last run | brakes to a stop 0.45 to 1.1 m short of the line | runs through past the line, the bat slid in | |
| Run-outs | a single called at contact: 54 percent of fielded balls run out; median short by 4.9 m; 17 of 958 within 0.3 m | ODI 2019: about 0.4 run-outs per 300-ball innings (about 0.13 percent of balls), half the 2004 rate; mostly close calls | [Running out of run outs](https://criconometrics.substack.com/p/13-running-out-of-run-outs) |
| Direct hits | 502 of 609 shies at the stumps are clean (a hit, or a clean take and the wicket broken) | "relatively rare"; no public rate found | [Langman, ESPNcricinfo](https://www.espncricinfo.com/story/_/id/18589502/pete-langman-how-cricketers-far-more-efficient-way-attempt-run-outs) |
| Who calls | the player, every call | the striker for a ball in front of square, the non-striker behind it | |
| Hits behind square (the non-striker's call) | 34 percent | | |
| The non-striker during the delivery | sim: 1.0 m out from tick 0 (before the run-up). Drawn: 0.07 m behind his line at the release and at contact | walks out as the bowler bowls, about 1 to 2 m out at the release | Laws: leaving early is a run-out chance (Law 38.3) |

### Outcomes by call plan (958 fielded balls; runs per ball counts 0 for a run-out)

| Plan | Runs per ball | Run out | Short by (median) | Close (under 0.3 m) | Note |
|---|---|---|---|---|---|
| No call (the auto-judge) | 1.05 | 0 percent | | | 0: 354, 1: 321, 2: 163, 3: 120 |
| Single, called at contact | 0.32 | 66 percent | 5.5 m | 14 | |
| Single, called 0.2 s after contact | 0.32 | 54 percent | 4.9 m | 17 | |
| Single, called 0.5 s | 0.27 | 46 percent | 5.8 m | 13 | |
| Single, called 1.0 s | 0.22 | 42 percent | 6.0 m | 5 | |
| Single, called 1.5 s | 0.28 | 34 percent | 5.9 m | 4 | |
| Two, called at once | 0.23 | 66 percent | 4.7 m | 133 | made by a median 0.23 m |
| Two, called at the turn (2.9 s) | 0.30 | 61 percent | 4.9 m | 25 | |
| "Yes", then "no" at 0.9 s | 0.00 | 21 percent | 5.4 m | 6 | sent back and still run out |
| Best call per ball (most runs not out) | 0.39 | | | | |

A called single (at 0.2 s) by the time of the gather:

| Gather after contact | Balls | Run out | Auto-judge runs per ball | Called single, runs per ball |
|---|---|---|---|---|
| under 1 s | 229 | 98 percent | 0.12 | 0.00 |
| 1 to 2 s | 271 | 89 percent | 0.89 | 0.08 |
| 2 to 3 s | 176 | 28 percent | 1.73 | 0.68 |
| 3 to 4 s | 78 | 0 | 2.35 | 1.00 |
| over 4 s | 84 | 0 | 2.99 | 1.00 |

Run-outs by fielder (single at 0.2 s): keeper 119, first slip 65, short leg 51, mid-off 51, point 46, mid-on 46, midwicket 34, silly point 30, cover 25, the rest 48. Median gather 1.1 s after contact, the thrower 18 m from the stumps.

### The drawn batters (render probe, 200 s twice, 20 arrivals, 10 turns)

| What | Measured | Real |
|---|---|---|
| The bat when the sim says the batter is in | 20 of 20: the bat carried (`run_bat`), its toe 0.3 to 0.5 m in the air and 0.37 to 0.87 m short of the line (non-striker median 0.37 m, striker 0.83 m) | the bat slid along the ground over the line |
| The bat while running | toe 0.45 m up (median) | carried, then grounded and slid in the last stride |
| The drawn striker against the sim's | 0.6 m behind (median), up to 1.18 m: when the sim puts him in, his drawn body is 1.67 m short of the line | |
| The turn | always the same way (180 degrees to the left): the striker turned his back to the ball 5 of 5 times, the non-striker faced it 5 of 5 (the ball was on his side) | turn facing the ball, so the batter sees the fielder and the throw |
| The non-striker at the start of a run | slides 1.07 m forward and 1.05 m sideways in 0.3 s (sideways 3.3 m/s median, 5.2 m/s at most): from where he stood in his ground to the sim's spot, 1 m out | already backed up, he goes from a walk to a sprint |
| No call, runs scored | the striker jogs 2.7 to 3.4 m and stops; the non-striker does not run; the score adds the runs | |
| After a boundary with runs called | both stop dead in the middle of the pitch (2 of 2) | they ease up and walk |

Strips (notes folder, `running/`):
- `1-nonstriker-delivery.png`: the non-striker through a whole delivery. He stands on his line; he never backs up.
- `2-arrival-bat-carried.png`: the striker arriving at the bowler's end. The bat is carried in front, never grounded, and he crosses the line on his feet.
- `3-turn-goNo.png`: "yes" then "no", side on.
- `4-runout-single.png`: a single to mid-off, wide. The run-out comes with both batters near the middle of the pitch.

### The confirmed causes

1. **Calling a run lowers the score (sim: the auto-judge).** With no call, `resolveFielded` gives `floor((time to the gather + the throw) / 1.5 s)` runs, up to 3, never a run-out, and nobody runs. A real run takes 3.2 to 3.5 s, so the auto-judge runs twice as fast as the batters. No call gives 1.05 runs per fielded ball; the best call on each ball gives 0.39. On 63 percent of fielded balls runs are scored with no batter running (604 of 958). A ball gathered in 1 to 2 s gives 0.89 runs with no call and 0.08 with a called single. The tier bot plays with the auto-judge (`qa_tiers.js`, "auto-run"), so the bowling tiers and the Daily difficulty are tuned to it.
2. **The ball is decided at the gather (sim).** At the gather the sim runs the batters on to the throw's arrival with the plan they had, and ends the ball. A call after the gather does nothing, so "Back" cannot save a batter once the fielder has the ball. In 56 percent of twos the gather comes before the first run is done, so the second run cannot be judged where a real batter judges it: at the turn, from the fielder and the throw. A run in progress counts if both batters are past halfway when the throw misses (8 of 958 twos); in the Laws a run counts only when it is completed.
3. **No read of the risk, and the risk is a cliff (feel).** The player must call in the first half second, with nothing on screen to read, and the result is a step: a ball gathered inside 2 s is a run-out about 9 times in 10, after 3 s never. Run-outs are not close: a median of 4.9 m short, 2 percent within 0.3 m. Real run-outs are rare (about 0.13 percent of ODI balls) and mostly close.
4. **The run is slow and stiff (sim kinematics).** A constant 4.2 m/s2 to 7 m/s, so the first 5 m take 1.54 s. The batters brake to a stop before every line (from 2.6 m out), stand still 0.33 s at a turn, and start again from 0. Two runs take 0.8 s longer than international batters and 0.5 to 0.8 s longer than club batters; three take 1.2 to 2.2 s longer than professionals.
5. **The bat is always grounded in the sim.** A batter is in once his body is 1.15 m (2.05 m in a dive) from the line, whatever the bat does. No short run is possible. The Laws: in his ground means some part of him or his bat grounded behind the popping crease (Law 30); a run-out is the wicket put down while he is out of his ground (Law 38); a run not grounded at the turn is short (Law 18).
6. **The drawn bat never goes down (render).** At the moment the sim puts a batter in, the drawn bat is in the air and short of the line, 20 times in 20. The striker is also drawn 0.6 to 1.2 m behind the sim, so he looks run out when he is in.
7. **The turn ignores the ball (render).** `run_turn` always turns the same way, so one batter turns his back on the ball.
8. **The non-striker does not back up (sim and render).** The sim has him 1 m out from the start of the run-up; the drawn non-striker stays on his line, then slides to the sim's spot in 0.3 s when a run starts.
9. **No-call runs are not run (render).** The striker jogs a few metres, the non-striker stays, and the runs go on the board.
10. **The player calls everything.** One third of hits go behind square, where the non-striker would call. The batters have `call_no` only: no "yes", "wait" or "no" shout with the call.

Not a cause, for the record: the fielders' speed (6.7 m/s), reaction (0.2 s) and throw (26 m/s, released 0.62 s after the gather) are inside real ranges (MECHANICS.md, pacing). The run-out cliff comes from the batters' speed and the call timing, not from the fielders. The `fielding-feel` session owns the fielders and the throw.

### What the clips are now

Batter clips in `scout_anims.json`: `run_bat` (the run, bat carried), `walk_bat`, `run_turn` (one direction; events ground, turn, pushoff), `run_slide_bat` (events bat_down, over, lift), `run_dive`, `backing_up` (event release), `call_no` (up, hold, down), `take_guard`, the walk-backs.
