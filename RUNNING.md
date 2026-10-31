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

## Phase 2: the design

### Nelson's decisions (2026-10-30, through the coordinator)

"Remove the 'auto-runs' on each shot, but to do this running might need to become a little bit easier, so a bit faster especially over the first few metres, plus with a diving slide for close calls leading with the bat and logic to turn and wait/watch, or an early second run meaning a quick turnaround (and both runners might be on slightly different timings if one of them has walked down the pitch with the bowler a bit)."

So: no auto-runs (with no call, nobody runs and no runs score; boundaries stay automatic); a faster start; no stop before each line; a dive with the bat first for close calls; at a turn, wait and watch, or go again at once; the ball stays live after the gather; two runners on two timings; easy to play, with a clear read of the risk.

### 1. The ball stays live after the gather

| Option | What | For | Against |
|---|---|---|---|
| S1 | Keep the decision at the gather, with faster runners | small change | a late "no" and a second run judged at the turn stay impossible (cause 2) |
| **S2 (recommended)** | The gather schedules a throw (fielding's plan, in ticks). The ball stays live: the runners step every tick and every call counts until the ball is dead | real cricket; a late "no" saves a batter; the second run is judged at the turn | the largest change; a new sim version |

The flow with S2:
1. Contact. The striker recovers from his stroke; the non-striker is backed up and walking. Nobody runs until a call.
2. The player calls at any time while the ball is live. Each call changes the plan from that tick on.
3. The gather: fielding schedules the throw (release, flight, the end, the take or the hit, the tick the wicket is put down). The runners carry on, live.
4. The wicket is put down at an end: the batter whose ground it is (the nearer one, Law 30.2) is out if no part of him or his bat is grounded behind the popping crease (Law 30, Law 38). Else the ball stays live.
5. The dead ball (Law 20): the ball settled in the keeper's or bowler's hands with both batters in their ground and no run under way, a boundary, or a dismissal. Runs = the runs completed. A run in progress never counts (the old "past halfway" rule goes), except as Law 19.8 says for a boundary overthrow.
6. With no call on a fielded ball: no run, as in real cricket.

### 2. The calls

| Call | Keys / touch | What the batters do |
|---|---|---|
| **Run** ("yes") | R, Space, tap the pitch, the Run button | Both go. Pressed again during a run: another run, turned at once (the quick turn) |
| **No** ("no", "get back") | B, X, the No button | Before the batters cross (halfway): brake, turn facing the ball, go back. After they cross: finish this run and stop there (in real cricket a crossed batter does not turn back) |
| **Wait** | no key: it is the state with no call | After contact: the striker recovers and stands ready, the non-striker stops his backing up and stands ready. At the end of a run: ground the bat over the line, turn facing the ball, watch. A Run then pushes off; nothing means stay |

- Three states, two buttons. "Wait" needs no button, so the touch layout keeps its two buttons (labels Run and No; during a run, Run reads "Again").
- The drawn caller: the striker calls for a ball in front of square, the non-striker for a ball behind it (the batter with the view). Both shout and signal: "yes" (arm forward), "wait" (palm out), "no" (paw up, the existing `call_no`).
- The partner's own call is the read of the risk (section 3): he shouts what he would do. The player can always override it.
- The "No after crossing" rule removes the case where "yes" then "no" at 0.9 s still lost 21 percent of batters.

### 3. The read of the risk

| Option | What | For | Against |
|---|---|---|---|
| **R1 (recommended)** | The partner's call as a light on the Run button and a shout: green "Yes", amber "Wait", red "No". Live, refreshed every 0.1 s, and at each turn for the next run | one glance; no clutter on the field; it is what a real partner gives you | it hides the reason |
| R2 | Ghost marks on the pitch: where each batter will be when the throw arrives, against the crease | shows the margin | clutter in the scene; reads badly on a phone |
| R3 | Shouts and signals only, no light | the most real | too hard for a new player |

How the partner judges (display only; the sim never reads it, so it cannot change a result):
- `Sim.runnerProject(S, dt, 'goNow')` gives each batter's ground at any time ahead if Run were pressed now.
- Fielding's projected gather (`assignField` already plans the chaser and the intercept) and its throw model (release time by gather type, flight, take) give when the wicket could be put down at each end.
- The margin m is the worst batter's distance from his ground then (in = negative). Green if m <= -1.0 m, amber if -1.0 < m <= 0, red if m > 0.
- The real result can differ: a misfield, a wide throw, a fumble, a fielder who returns instead of shying. The light is a good partner, not an oracle.

### 4. The two batters' motion

The model: each batter has his own position p along the pitch, speed v, state and bat state. Going: a = A (1 - v / V) (a fast first step that falls away as he nears top speed). Braking into a turn: up to D. All in ticks, deterministic.

| Parameter | Now | Proposed |
|---|---|---|
| Top speed V | 7.0 m/s | 7.8 m/s |
| Start | constant 4.2 m/s2 | A = V / 0.65 s = 12 m/s2 at the first step, falling with speed |
| Braking D | 7.5 m/s2, to a stop before the line | 10 m/s2, to 3 m/s as the bat crosses the line (he runs in hard) |
| The turn | 0.33 s still, then from 0 | 0.27 s (plant, turn, push off), then from 0 |
| The last run | brakes to a stop short of the line | runs through 2 to 3 m past the line, then eases up |
| Striker's recovery from his stroke | 0.30 s for every stroke | by stroke: a defence 0.15 s, a push or drive 0.30 s, a cut, pull or hook 0.40 s, a sweep or scoop 0.50 s, a lofted swing +0.10 s (from `S.debug.shot`, the batting interface) |
| Non-striker before the ball | 1.0 m out from the start of the run-up | in his ground at the start; walks out with the bowler (1.2 m/s from 1.2 s before the release), about 1.5 m out at the release; slows to a stop about 2 m out by contact unless a run is called |
| Non-striker's start | from 0 | from his walking speed (about 1 m/s) |

What this gives (the run model alone, checked in a scratch model; phase 3 measures it in the real sim):

| | Now | Proposed | Real |
|---|---|---|---|
| First 5 m from a stand (striker) | 1.54 s | 1.18 s | about 1.0 to 1.2 s (to confirm) |
| First 5 m from the walk (non-striker) | 1.54 s | 1.09 s | |
| One run from the line | 3.18 s | 2.80 s | about 3.0 s |
| Run-2 | 6.92 s | 6.12 s | international 6.10, club 6.15 to 6.40 |
| Run-a-Three | 10.68 s | 9.43 s | professionals 8.5 to 9.0, club 9.5 to 10.5 |
| A single from contact: striker / non-striker | 3.48 / 3.03 s | about 3.1 / 2.5 s | |

Two timings: the non-striker starts 1.5 to 2 m out and walking; the striker starts at his crease and loses his recovery time. The non-striker is in his ground about 0.6 s before the striker on a single.

Running lines: the striker runs on the off side of the pitch (x about +0.9 m), the non-striker on the leg side (x about -1.0 m), off the protected area (Law 41.14). Each eases onto his line in the first 3 m (no sideways slide).

### 5. Grounding, the turn and the dive

The bat state per batter decides his ground (Law 30): in when some part of him or his bat is grounded behind the popping crease.

| Bat state | Reach ahead of the body point | When |
|---|---|---|
| Carried | 0.35 m (the front foot) | running |
| Grounded | 1.15 m (the arm and the bat), the toe on the ground | the last stride into a line: the bat goes down 1.5 m before the line and slides over |
| Dive | 2.0 m (full stretch, the bat leading) | a close call (below) |

- Law 30.1.2: once a batter running or diving has grounded his bat or body beyond the line, a bat that bounces up after does not make him out of his ground. The sim keeps "in" from that tick until he leaves the line for another run.
- No short runs come from the sim: it always grounds the bat at a turn. A test asserts it (Law 18).
- The turn faces the ball: at the turn the batter turns to the side the ball (or the fielder with it) is on. Left or right is chosen in the sim from that side, so the drawn turn and the sim agree.
- Turn and watch (no further call): ground the bat over the line, turn facing the ball, stand set. A Run within the watch pushes off (0.15 s to react).
- The quick turn (Run pressed during the run): the same turn without the set, 0.27 s.
- The dive: the sim dives a batter when a throw is coming to his end, it will arrive (the wicket put down) before he is in by running, and a dive gets the bat over first. The dive starts up to 2.0 m from the line; the body slides on and stops. Getting up takes 1.0 s, so a diving batter cannot turn for another run at once.
- Who decides the dive: the sim (the batter's instinct), not a key. At Coach the window is wider (section 8).

### 6. Runs and the run-out

- Runs: only runs completed by both batters (Law 18). A boundary: 4 or 6, or the runs completed if more, as now.
- A run-out: the wicket put down at an end (a direct hit or the take and the break) while the batter whose ground it is is out of it. Decided at that tick from his bat state and position (sections 4 and 5).
- Overthrows and second throws: the ball stays live; fielding decides the next throw; the batters may run again.
- The dead ball: running ends the ball (`finish`) when the ball is dead (section 1) or on a run-out; fielding ends it on a catch; boundaries as now.

### 7. The interface with fielding-feel

Fielding's phase 1 asks to read the batters, not drive them; this matches. Proposed, to agree through the coordinator:

Running gives (sim.js, deterministic):

| API | Meaning |
|---|---|
| `Sim.runnerProject(S, dtS, plan)` | Each batter `dtS` seconds ahead: `p`, `v`, `state`, `reach` (bat state), `end`, `goal`. `plan`: `'asCalled'` (default: the calls so far, Wait at a turn) or `'goNow'` (Run pressed now). A copy; never changes `S` |
| `Sim.groundMargin(S, end)` | Now: metres the batter at risk at `end` is short of his ground (+) or in by (-) |
| `Sim.wicketDown(S, end)` | Fielding calls it on the tick the wicket at `end` is put down. Returns `{ out, who, short }` and, if out, ends the ball as a run-out |
| `S.run` | `intent`, `completed`, `going`, and each runner's `p`, `v`, `end`, `goal`, `state` keep their meaning. Added: `bat` (`carried`, `grounded`, `dive`), `reach`, `inTick` (the tick he grounded beyond the line) |

Fielding gives:

| Field | Meaning |
|---|---|
| `S.throwPlan` at the gather | `{ gatherTick, releaseTick, end, target: 'stumps' or 'return', arriveTick, breakTick or null, kind, from, collector }`. The release time by gather type is fielding's (0.3 to 2.5 s) |
| `wicketDown` call | On `breakTick`, fielding calls `Sim.wicketDown(S, end)` |
| `S.ballDeadTick` | The tick the ball is settled in the keeper's or bowler's hands; running ends the ball there if no run is under way and both batters are in |
| A revised plan | After a fumble or an overthrow: a new `S.throwPlan` |

Files: running owns `newRun`, `runCall`, `stepRunner`, `stepRunners`, `outOfGround`, `groundMargin`, the new `runnerProject` and `wicketDown`, the backing up, the dead-ball runs, and the batters in `app3d.js` and `cast.js`. Fielding owns `assignField`, `interceptFor`, the chase, `resolveFielded` (which no longer ends the ball: it makes `S.throwPlan`), `throwError`, `overthrow`, the ball after the gather, `fieldplan.js` and `fielders.js`. The loop at `sim.js:675` that runs the batters on to the throw goes (fielding's function, after `runnerProject` exists). Until fielding's throw lands, running keeps today's throw numbers as a stub `S.throwPlan` so phase 3 can be tested alone.

Recommended: one new sim version for batting, fielding and running together, so ranked replays break once.

### 8. The helper levels

The run itself is the same at every level (the Daily boards are split by helper). The read, the dive and one let-off change:

| Helper | The read (R1) | Dive window | Close run-out |
|---|---|---|---|
| Coach (beginner) | light and shout from contact; the Run button glows on green; the second-run read at each turn | wide (0.5 s) | a run-out by under 0.3 m becomes a dive that makes it, for a share of balls (the existing `reprieve`, as for bowled and lbw) |
| Hints (intermediate; the Daily default) | light and shout from contact | normal (0.4 s) | out |
| Light (advanced) | light only once the fielder has the ball; shouts | normal | out |
| Off (elite) | shouts and signals only | normal | out |

### 9. The clips

What exists (`scout_anims.json`): `run_bat` (drawn at 4.87 m/s; at 7.8 m/s it plays at 1.6x), `walk_bat`, `run_turn` (one way only; events ground, turn, pushoff), `run_slide_bat` (bat_down, over, lift), `run_dive` (launch, bat_down, land, getUp, up), `backing_up` (release; in place), `call_no` (up, hold, down), `take_guard`, the walk-backs.

For the Scout 3D model session to make (both batters use the same rig):
1. `run_start_bat`: from the stance or the follow-through into three driving strides, body low, the bat carried (0.6 to 0.7 s).
2. `sprint_bat`: the run at about 7.5 m/s drawn, the bat carried, so the top speed plays near 1.0x.
3. `run_turn_L` and `run_turn_R`: run in, the bat slid over the line, the turn facing the ball to that side, push off. About 0.5 s from the bat down to the push-off. Events: bat_down, over, plant, pushoff. A turn to one side may need the bat to change hands; the model session decides.
4. `turn_watch_L` and `turn_watch_R`: the same turn ending set, facing the ball, the bat grounded over the line; then a `watch` loop (weight forward, ready to go). Event: set.
5. `run_in_finish`: the last run: the bat slid in at speed, run through 2 to 3 m, ease to a walk. Events: bat_down, over.
6. `dive_bat`: full stretch, the bat leading, slide on the ground; the bat's toe 2.0 m ahead of the hips at full stretch. Events: launch, bat_down, over, land, getUp, up. If `run_dive` already leads with the bat at that reach, only its reach needs measuring.
7. `sent_back_L` and `sent_back_R`: brake in the middle of the pitch, turn facing the ball, go back.
8. `call_yes` and `call_wait`, upper body only so they play over a run or a stand (`call_no` exists).
9. `backing_up`: confirm its foot speed (a walk of about 1.2 m/s) so the game moves the root to match, and add `backing_up_set` (the stop and set, weight forward, the bat grounded ahead).

Phase 3 can start on the existing clips (`run_bat` faster, `run_turn` one way, `run_slide_bat`, `run_dive`) and switch to the new ones when they arrive.

### 10. Ranked replays, the bot and the lock tests

| Item | Change |
|---|---|
| Ranked replays | A sim change: every Sixes ranked replay plays differently. Recommended: one new sim version with batting and fielding; old ranked replays are dropped, as for earlier sim versions. `api/replay-test.js` fixtures are remade |
| Input log | Run calls keep the event `{ type: 'run', call }`. `call: 'wait'` was the same as "no"; in the new version it is ignored (Wait is no call). Part of the version change |
| The tier bot (`qa_tiers.js`, "auto-run") and `tools/difficulty` | They score with the auto-judge. They need a bot that calls from the read. The Beginner gate in `build.sh` (runs per ball at least 1.9) will fail and must be set again by the difficulty session |
| `test.js` v27 running | "the runners' track is recorded to the throw's arrival" is replaced by live running; "run-outs happen; batters dive" stays |
| `qa_running.cjs` | Kept, plus: no runs without both batters running; no short runs; a run-out only from `wicketDown`; a "No" after crossing finishes the run |
| `tools/live_fixes_check.mjs` and `checks.mjs` (non-striker) | **Locked rule change, needs Nelson's yes.** Now: "in his ground at the start and end of each ball; out only when a run is likely" (Nelson, 2026-10-24, after "the non-striker moves out of his crease each shot"). Proposed: "in his ground at the start and end of each ball; with the bowler he backs up 1 to 2 m each ball; never more than 2.5 m out without a run call; back in his ground before the next ball" |
| `actors.mjs --check` (runner rules) | The new clip names (turn left and right, dive_bat) |
| Screenshot baselines | Frames with the batters after a hit change; update after a look |
| Camera rules | Unchanged. The read light sits on the Run button at the bottom, never over the bowler |

### 11. Targets for phase 3 (the lab must show them)

| What | Target |
|---|---|
| Run-2 / Run-a-Three / one run from the line | 6.1 to 6.3 s / 9.2 to 9.6 s / about 2.8 s |
| First 5 m from a stand / from the walk | about 1.2 s / about 1.1 s |
| Balls with runs but a batter who did not run | 0 |
| A player who runs only on the green light | run out on at most 3 percent of runs called; at least 0.55 runs per fielded ball |
| "Yes" on every fielded ball at contact | run out 25 to 45 percent (you should not run every ball) |
| Run-outs that are close | at least 30 percent within 0.3 m; median within 0.8 m |
| "Yes", then "No" at 0.9 s | run out at most 7 percent (now 21) |
| Drawn: the bat at every moment the sim puts a batter in | the toe on the ground and over the line, every time |
| Drawn: the body against the sim | within 0.1 m |
| Drawn: the turn | faces the ball every time |
| Non-striker | 1 to 2 m out at the release; in his ground at the start and end of each ball; no sideways slide over 1.5 m/s |

### 12. Build order (phase 3)

1. Sim: the run model (section 4), the bat state, the turn, the dive and the backing up; the ball live after the gather with a stub throw plan; no auto-judge; "No after crossing"; the dead ball. Check with `running.mjs` against section 11.
2. The read: `runnerProject` and the partner's call; the light on the Run button (`main.js`).
3. Render: the batters drawn from the sim's live state (no track replay); the striker's offset fixed; the running lines; the turn to the ball's side; the bat down by the sim's bat state; the dive; the backing up moving the root; the shouts. Check with `runframes.mjs`.
4. Tests that touch it: `qa_running.cjs`, the running parts of `test.js`, the runner rules in `actors.mjs`, the replay fixtures. The calling bot for the difficulty session.
5. Fielding's live throw replaces the stub when it lands (through the coordinator).

### Decisions needed (phase 2)

1. S2: the ball stays live after the gather (recommended), with the interface in section 7. Fielding-feel to agree.
2. The run model and its targets (section 4): two runs about 6.1 s, three about 9.4 s.
3. Calls: Run and No buttons, Wait as no call, "No after crossing" finishes the run.
4. The read R1 (the partner's light and shout) and the helper table (section 8), with a close run-out let-off at Coach only.
5. The locked non-striker rule change (section 10). Needs Nelson's yes.
6. One sim version for batting, fielding and running; old ranked replays dropped.
7. The clip list for the Scout 3D model session (section 9).
8. The difficulty session to retune the tiers with a calling bot (the Beginner gate of 1.9 runs per ball will fail).

## Phase 3: the build (Nelson: "let's build it", 2026-10-30)

Branch `running-feel`, local commits only. The sim version is the shared one (v31) with batting and fielding.

### What is built

| Part | Files | What |
|---|---|---|
| The run model | `sim.js` (running block), `config.js` `running` | a = vmax / tau (1 - v / vmax) with vmax 7.8 m/s, tau 0.65 s; brake (10 m/s2) to 3 m/s as the bat crosses where he turns or watches; a 0.27 s turn; the last run runs through and eases (7 m/s2). The striker sets off after his stroke (`recover` by stroke). The non-striker backs up with the bowler from 1.2 s before the release (`backUpAt`, about 1.4 m out at the release, 1.9 m by contact) |
| Grounding | `sim.js` `shortOf`, `groundCheck` | in his ground when the part grounded nearest the line is over it: the bat carried 0.35 m ahead of the body, grounded 1.15 m (the last 1.6 m into a line), a dive 2.0 m. Law 30.1.2: once in while running or diving in, a bat that bounces up does not put him out (`safe`) |
| Calls | `sim.js` `runCall` | Run (go; again during a run = the next run, turned at once); No (before crossing: back to the end they left; after crossing: finish this run and stop); Wait is no call. No call: no run. At most 5 runs |
| The turn and the watch | `sim.js` `stepRunner`, `endPlan` | with no more runs called he turns facing the ball and watches, unless the ball is coming to his end or is back over the stumps, then he runs through |
| The dive | `sim.js` `stepRunner` | when the wicket will go down at his end before he is in by running and a dive gets the bat there (window 0.4 s; 0.55 s at Coach); 1.0 s to get up |
| The ball after the gather | `sim.js` `resolveFielded`, `throwTo`, `stepLive`, `chooseEnd` | a stand-in for fielding's live ball: the fielder holds the ball, releases it after 0.62 s, it flies to the end chosen by `runnerProject`, and the wicket goes down there (`S.wicketDown`) on a shy, or the collector holds it; an overthrow runs loose, is gathered and comes back; the collector over the stumps breaks the wicket on a batter still short of it, or throws to the other end. Fielding's step 4 replaces it on the same fields |
| Run-out and dead ball | `sim.js` `stepRunners`, `deadBall` | the verdict on `S.wicketDown.tick` after the batters step; Coach lets off a run-out by under 0.3 m (the existing `reprieve`); the ball dead when `S.field.state` is `'dead'` (held over the stumps and `runnersSettled`); runs = runs completed |
| The read | `sim.js` `runRead`, `gatherAhead`, `finishTicks`; `main.js` | the partner's call: for each end, when the batter who finishes there grounds against the earliest the wicket can go down there (the gather from the sim run ahead once per ball, the throw, the take), in metres at top speed: green at 1.0 m or more to spare, amber within 1.0 m, red short. A dot on the Run button (touch) and a word on the keys bar; Coach and Hints from contact, Light once the fielder has the ball, Off none; at Coach the Run button lights orange on green. Labels: Run / Again, No |
| The drawn batters | `src/runners.js` (new), `src/app3d.js` `drawRunner`, `src/cast.js` | both drawn from the sim's live runner, on their own lines (striker x 0.9, non-striker x -1.0, eased over 3 m); `run_turn`'s ground on the tick the sim puts him in before a turn; `run_slide_bat` toe-down on that tick when he runs through or gets back; `run_dive` launch on the sim's dive; `backing_up` spread over his walk with the bowler; walk back behind his line after the ball |
| Drawn fielders, stand-in | `src/fielders.js` (`fdone`), `src/fieldplan.js` (`finishTick` = the gather) | the drawn fielders treat the gather as the end of their play, as before, until fielding draws the live throw |
| Copy | `src/ui/menu.js`, `src/ui/firstmatch.js` | the how-to-play and first-match lines for Run, again, No and the light |

### Clips: what plays now, until the Scout model session's clips land

| Moment | Now (nearest existing) | Wanted (RUNNING.md 2.9) |
|---|---|---|
| The turn, ball on his left | `run_turn` (spins left) | `run_turn_L` |
| The turn, ball on his right | `run_slide_bat` to the bat over the line, then a turn through the ball's side in `bat_stance` (striker) or the ready pose (non-striker) | `run_turn_R` |
| Turn and watch | `run_turn` to just before its push-off, then the stance | `turn_watch_L`, `turn_watch_R` |
| Run through on the last run, get back after "no" | `run_slide_bat` | `run_in_finish` |
| The dive | `run_dive` | `dive_bat` (2.0 m to the bat's toe) |
| The start | `run_bat` from the stroke's end | `run_start_bat` |
| Top speed 7.8 m/s | `run_bat` at about 1.6x | `sprint_bat` |
| Backing up | `backing_up` spread over the walk | `backing_up` foot speed confirmed, `backing_up_set` |
| Calls | `call_no` (no run, the batter with the view) | `call_yes`, `call_wait` (upper body) |

Measured in the game for the model session: at `run_turn`'s `ground` the kit bat's toe is 1.16 m ahead of the hips (the sim's 1.15 m) but 0.16 m above the grass; `run_slide_bat`'s toe is lowest at 0.33 to 0.40 s (0.24 m up, 1.16 to 1.24 m ahead) and lifting by its `over` event (0.433 s).

### Lock tests changed

- `sixes/prototype/tools/live_fixes_check.mjs --only nonstriker` (Nelson's yes, 2026-10-30, through the coordinator). It now locks: the non-striker starts each ball in his ground; he is 0.5 to 2.0 m out of his ground at the release (backing up with the bowler); with no run called he is never more than 2.5 m out; 2.5 s after the ball he is back behind his line. Was: out only when a run is likely.
- `tools/regress/checks.mjs` sixes-cast: the non-striker's mark allows 0 to 2.5 m up the pitch (backing up), 0.6 m across. Was: within 1.5 m of his mark.
- `test.js`: the running tests for the new model (single 2.7 to 3.1 s, two runs 5.8 to 6.4 s, "No" before and after crossing, no call no run); the old auto-judge test is gone.
- `qa_core.js`: the hit's height is measured to the gather, not through the throw.

### Results (2026-10-30)

The sim lab (`running.mjs --balls 1200`: 958 fielded balls, the English ground):

| What | Before | Now | Target |
|---|---|---|---|
| One run / Run-2 / Run-a-Three from the line | 3.18 / 6.92 / 10.68 s | 2.90 / 5.95 / 9.02 s | about 2.8 / 6.1 to 6.3 / 9.2 to 9.6 s (international Run-2 6.10, professional Run-a-Three 8.5 to 9.0) |
| First 5 m / 10 m from a stand; top speed | 1.54 s / 2.26 s; 7.0 m/s | 1.20 s / 1.91 s; 7.6 m/s | about 1.2 s |
| No call | 1.05 runs a fielded ball, nobody runs | 0 runs | 0 |
| A player who runs on the green light only | (no light) | 0.50 runs a fielded ball, 0 run-outs in 377 balls called | at least 0.55, run-outs at most 3 percent |
| A player who also runs on amber | | 0.53 runs a fielded ball, 1 run-out (short by 0.14 m) | |
| The best call on each ball (the lab's oracle) | 0.39 | 0.58 | |
| "Yes" at contact on every fielded ball | 54 percent run out, median 4.9 m short | 55 percent run out | 25 to 45 percent |
| "Yes", then "No" at 0.9 s | 21 percent run out | 33 percent run out | at most 7 percent |

Not met: the green-light player scores 0.50 (target 0.55; the lab's best possible is 0.58). Blind calls are still run out about as often as before: in this lab most balls go to fielders who gather inside 2 s (the keeper, the slips, short leg, the ring), and the faster runners do not change that. "Yes then No" is worse, because faster batters are further out after 0.7 s. With the read, a player who runs only on green or amber is almost never run out, and the few run-outs are close.

The render probe (`runframes.mjs`) and the locked checks:

| What | Before | Now |
|---|---|---|
| The drawn body against the sim's | striker 0.6 m behind (median), up to 1.2 m | 0.0 m (median), up to 0.56 m in the 0.3 s ease off the stroke |
| The bat's toe at the moment the sim puts a batter in | 0.37 to 0.87 m short of the line, run_bat (carried) | non-striker 0.00 m (at the line) on `run_turn`, 16 of 16; striker 0.06 to 0.22 m short on the stand-in right-hand turn. The toe is 0.26 to 0.37 m above the grass: the clips' lowest toe is 0.16 m (`run_turn`) and 0.24 m (`run_slide_bat`), a clip matter for the model session |
| The turn | always to his left; the striker turned his back on the ball | to the ball's side: `run_turn` when the ball is on his left (11 of 11 faced it), the stand-in turn through the ball's side when it is on his right |
| Non-striker at the release / at contact | 0.07 m behind his line / the same | 1.43 m out / 2.05 m out (sideways slide at the run's start 1.44 m/s at most, was 5.2) |
| Jumps (both batters) | 0 | 0 |
| `actors.mjs --check` | PASS on main | PASS (twice in a row; one run before the last fix had 3 snaps, from a run-out in mid-spin, now fixed) |
| `live_fixes_check --only nonstriker` (the new rule) | | PASS |
| `checks.mjs` sixes-cast | | PASS |

Other tests run (only those the work touches): `test.js` (one failure, below), `qa_running.cjs`, `qa_core.js` 35/35, `field.qa.cjs`, `overthrow.qa.cjs`, `progress.test.mjs`, `placement.test.mjs`, the tutorial test, `api/replay-test.js` 34/0.

### Open, for other sessions

- **fielding-feel:** `test.js` "a shy only when the chance is worth the risk" fails: 0 declined shies in 1,200 plays. A batter who turns and watches now stands in by about 0.4 m, so the v27 decline band (in by 1.6 to 2.5 m) never happens. The rule and its test are fielding's (the live throw rewrites them). Fielding's step 4 replaces my stand-in (`throwTo`, `stepLive`, `chooseEnd`, and the `S.field.stub` branch in `step`) and the drawn shim (`fdone` in `fielders.js`, `finishTick` in `fieldplan.js`). It should set `S.field.breakAt = { end, tick }` (the batters dive on it), `S.wicketDown`, and `S.field.state = 'dead'` when the ball is settled and `Sim.runnersSettled(S)`.
- **The Scout model session:** the clips in section 9, and the toe height: the bat is 0.16 m (`run_turn` at `ground`) and 0.24 m (`run_slide_bat`, 0.33 to 0.40 s) off the grass at its lowest.
- **difficulty:** the tier bot (`qa_tiers.js`) and `tools/difficulty` score with the old auto-judge. With no auto-runs they need a bot that calls from `Sim.runRead`. The Beginner gate in `build.sh` (at least 1.9 runs a ball) will fail until it is set again.
- **The ranked replays:** v31 changes every Sixes replay (one version with batting and fielding, as agreed).

### Follow-up (2026-10-30, coordinator)

**The interface with fielding-feel.** Fielding adopted the section 7 names. The sim now accepts both name sets:
- `S.throwPlan` { gatherTick, releaseTick, end, target, arriveTick, breakTick, kind, from, collector }: the batters read it (`throwOf`) for the dive (breakTick), the run-through (the throw's end) and the read. A provisional plan at the gather (end, releaseTick) is read with an arrival estimated from `from`; the final plan at the release is read exactly. Without it, the stand-in's `S.field` is read.
- `Sim.wicketDown(S, end, { how, by, byName })`: fielding calls it on any tick the wicket at `end` goes down (a direct hit, the take and break, or a keeper or bowler over his stumps while a batter running there is short). It sets `S.wicketDown` and returns the preview verdict; the verdict that counts is taken after the batters step on that tick, and a run-out ends the ball.
- `S.ballDeadTick`: from that tick the ball is dead and running ends it with the runs completed (as `S.field.state = 'dead'`).
- `Sim.groundMargin(S, end)`, `Sim.runnerProject(S, end, dtS, plan)`, `Sim.groundCheck(S, end)`, `Sim.runnersSettled(S)`: as before.

**The first 5 m (Nelson's 1.0 to 1.1 s).** Measured in play (785 hit balls, Run called 0.1 s after contact):

| Batter | Before this follow-up | Now |
|---|---|---|
| Non-striker, from the call | 1.18 s (he had stopped by contact: speed 0) | 1.12 s: he walks with the bowler until the ball is played (1.1 m/s from 1.0 s before the release, at most 1.0 s after it), so he is still moving at 0.85 m/s at the call. 1.03 m out at the release, at most 2.37 m out with no hit |
| Striker, from his first stride | 1.18 s | 1.18 s |
| Striker, from the call (his recovery from the stroke included) | 1.38 s | 1.38 s |

The striker from a standing start does not reach 1.0 to 1.1 s: with this model that needs a first step of about 14 m/s2, above what sprinters produce. The non-striker meets it when Run is pressed at contact (about 1.09 s) and is just above it 0.1 s later.

### The Scout running clips (clips-feel f2dc2d0, wired 2026-10-30)

The assets came from `clips-feel` f2dc2d0 (`sixes/prototype/assets/scout`: the rig runtime, the models, `scout_anims.json`, 81 clips). The game loads the meshopt-packed `scout_clips_cricket.mo.glb` first, and that branch did not repack it, so the new clips were not in the game there either: packed here with `node tools/clips_pack.mjs --pack` (81 clips, key error under 1 degree; PASS).

| Moment | Clip now | Pinned to the sim |
|---|---|---|
| Setting off from a stand | `run_start_bat` | its `push` on the tick he sets off |
| The run | `sprint_bat` at top speed, `run_bat` below about 6 m/s (`rig.js` runCycle, a 10 percent band) | his speed |
| The turn | `run_turn_L` / `_R` by the ball's side | the toe-down frame (9 to 10) on the tick the sim puts him in; `pushoff` as the sim's turn ends |
| Turn and watch | `turn_watch_L` / `_R`, then the `watch` loop | the toe-down frame on the in tick |
| Run through, get back after "no" | `run_in_finish` | its toe-down frame (8 to 11) on the in tick |
| Sent back mid pitch | `sent_back_L` / `_R` by the ball's side | `plant` on the tick the sim stops him; `pushoff` as the sim's turn ends |
| The dive | `dive_bat` | `launch` on the dive tick |
| Backing up | `backing_up_walk` at his walking pace (the root moves with the sim), `backing_up_set` as he stops | the sim's walk |
| Calls | `call_yes` on each Run, `call_wait` when no call 0.35 s after contact, by the batter with the view (upper-body layer, weight 3, `rig.js` animate `layer`) | the call's tick |

Sim changes to agree with the clips:
- The dive reaches 1.80 m (the clip's toe at full stretch; Nelson's decision through the coordinator, was 2.0), growing over 0.27 s from the launch (the clip's launch to its over). The dive starts at least 0.27 s before the wicket goes down.
- The bat slid in at speed (`run_in_finish`: the run through and the run home after "no") reaches 0.8 m (`throughReach`), measured 0.71 to 0.77 m; the lunge into a turn stays 1.15 m (measured 1.12 to 1.21 m).
- The non-striker walks with the bowler until the ball is played (1.1 m/s from 1.0 s before the release, at most 1.0 s after it).

`rig.js`: leaving a clip that spins the root (`root_yaw_deg`: the turns, sent back) is a cut, not a blend (a blend swept the hips through the spin). `animate` takes an upper-body `layer`.

Measured (`runframes.mjs`, 150 s of the lofted demo; `actors.mjs --check` three times):

| What | Phase 1 | The stand-in clips | Now |
|---|---|---|---|
| The toe at the tick the sim puts a batter in | 0.37 to 0.87 m short, 0.3 to 0.5 m up | at the line, 0.26 to 0.37 m up | 0.08 m short to 0.04 m over, 0.06 to 0.11 m up (23 arrivals) |
| Turns facing the ball | one batter always away | left turns only | 14 of 14 |
| Drawn body against the sim | 0.6 m behind (median) | 0.0 m | 0.0 m (up to 0.39 m in the 0.3 s ease off the stroke) |
| Non-striker at the release / sideways at the run's start | 0.07 m behind / 5.2 m/s | 1.43 m / 1.44 m/s | 1.03 m / 1.69 m/s (he angles across to his running line) |
| `actors.mjs --check` | PASS | PASS | PASS (3 runs) |

The lab (1,200 balls): one run 2.90 s, Run-2 5.95 s, Run-a-Three 9.02 s; no call 0 runs; the green-light player 0.50 runs a fielded ball, 0 run-outs in 382 called; amber too 0.53, 5 run-outs (median 0.15 m short); a "yes" on every ball 56 percent out; "yes then no" 37 percent out. First 5 m: the non-striker 1.12 s from the call (moving at 0.85 m/s), the striker 1.18 s from his first stride (1.38 s from the call).

### The read made honest (sim v32.1, 2026-10-31)

**The problem (the difficulty session, SX10, on `sixes-feel` ef364b7).** A median batter who calls Run only on green, 0.3 s after the light, was run out on 10.2 percent of calls at Coach and 6.7 percent at Hints. The target is at most 3 percent. The light went green at contact with 1.3 to 11 m to spare (once 62 m), and the run-outs were flick, attack and dive gathers. Two causes:
1. The look ahead to the gather ran with no run called, once per ball. With no run the fielder in the copy never attacks the ball or flicks it underarm (`gatherKind`: attack and flick need the batters running), so the read expected a later gather and a slower release than the batter's own call brings about.
2. The read was for Run pressed now. A batter who calls 0.3 s later starts 0.3 s later, about 2.3 m at top speed, and the green band was only 1.0 m.

**The fix (`sim.js` `runRead`, `gatherAhead`, `finishTicks`, `copyS`; `config.js` `running`).**
- `readReactS: 0.3`: the read is for Run pressed 0.3 s from now. Both batters are projected from that call (`finishTicks(S, 'goNow', delay)`).
- Before the gather, the look ahead runs the sim on a copy with Run pressed at that time, so a fielder who attacks or flicks because they are running is foreseen. The break at each end is fielding's provisional plan from that gather: `throwPlan.arriveBy`, a hard shy at once from where he holds the ball, with no error (the earliest the wicket can go down).
- After the gather and before the release, the read uses fielding's `arriveBy` at both ends (he can still throw to either). After the release it is the throw itself, as before.
- `readBoundS: 0.45`: a real throw is that perfect shy on few balls, so the earliest break plus 0.45 s (about 3.5 m) is what the green and amber thresholds (-1.0 m and 0, unchanged) are read against. Run-outs start when this allowance passes about 0.6 s (green beyond +4 m: Hints 3.7 percent of calls), so 0.45 s leaves about 1.5 m in hand.
- The look ahead runs on a full copy of the ball (`copyS`, structuredClone with a JSON fallback). The old copy shared `S.bowler` and `S.b2` with the real ball. Results did not change in the checks, but the read must never touch S, or a ranked replay (which shows no light) could differ.
- Cost: one look ahead at the first read of the ball and one more when a run starts (`S._gather`, keyed by `S.run.going`), about 0.3 to 0.8 ms a read on average in Node. A look ahead on every read gave the same calls (77 and 108 against 76 and 108) at 3 to 4 ms a read, with spikes to 19 ms.
- A caught ball or a boundary reads red with margin 99 (it was margin +1, which a wider green band would have shown as green).

**Results** (`tools/difficulty` `greenCalls` seeds: a median batter, green only, 0.3 s after the light, 5 Daily bowlers, Aussie ground, 450 balls a helper; English ground, 600 other balls):

| | Coach before | Coach now | Hints before | Hints now |
|---|---|---|---|---|
| Green-only run-outs (Aussie) | 8 of 85 calls (9.4%) | 0 of 95 (0%) | 8 of 130 (6.2%) | 0 of 131 (0%) |
| Green-only run-outs (English, other seeds) | | 0 of 158 | | 0 of 205 |
| Runs a ball (all balls, boundaries in) | 1.06 | 1.10 | 0.876 | 0.878 |
| Runs made by running, fielded balls | | 95 | | 123 |
| Perfect calls on the same balls: one call at the best moment (0 to 2 s, every 0.1 s, no reaction time) | | 277 | | 258 |
| Perfect calls: a second call too | | 330 | | 353 |

The green-only batter makes 34 percent (Coach) and 48 percent (Hints) of what perfect single calls allow. Perfect calls know the ball's future (a misfield, a wide throw) and call with no reaction time. A green-only batter cannot reach that, and the light has to cover the fastest throw any fielder can make. He now scores slightly more than with the old light, and is never run out on these balls.

**Lock test.** `sixes/prototype/runread.test.js` (in the gate's `game` step): the shipped batting model plays 300 balls a helper (60 from each Daily bowler), the read refreshed every 0.1 s as `main.js` does, Run 0.3 s after green. It locks:
- at Coach and at Hints, green-only run-outs at most 3 percent of calls (now 0 of 54 and 1 of 80);
- at least a tenth of the balls called on green (now 54 and 80 of 300), so the test cannot pass on a light that is never green;
- a called ball replays the same with no read (12 of 12): the read never changes the ball.
On the old read (ef364b7) it fails: Coach 5.7 percent, Hints 8.5 percent.

**For the difficulty session.** A level that runs on amber reads the same thresholds, but amber now means "a near perfect throw beats you". Retune `amberTo` against the new light. SX10 on the `greenCalls` seeds is 0 percent at Coach and at Hints.

### The non-striker walks back before the next ball (2026-10-31)

The `nonstriker` check failed on `sixes-feel` ef364b7 ("1.51 m out of his ground at the end"). Two causes:
- **The check measured the wrong ball.** At the end of an innings the game starts the next ball by itself within the check's 2.5 s window, so "the end" was measured on the next ball while he backed up for it.
- **A real snap.** When the next ball came before his walk back ended (a quick tap on Next, or the end of an innings), the drawn non-striker jumped to his crease, because the sim starts every ball with him in his ground.

The fix:
- **`src/cast.js`.** At a new ball he goes on from where he was drawn last. He walks back behind his line, or jogs up to 3 m/s when the next ball came quickly. He gets there 0.3 s before the run-up (the pre-roll), or before the sim backs him up again when the pre-roll is short. He is drawn wherever he is further out: on his walk back, or at the sim's back-up position. So he never jumps, and then he turns and backs up with the bowler.
- **`tools/live_fixes_check.mjs` nonstriker.** "At the end" is still 2.5 s after the dead ball. When the game starts the next ball first, he must be in his ground before the sim backs him up for that ball. That same measure is that ball's start. The check still requires him to start each ball in his ground, to be 0.5 to 2.0 m out at the release, and to be at most 2.5 m out with no call.

Results:
- `nonstriker` passed twice in a row.
- `actors.mjs --check`: the non-striker has 0 jumps, 0 snaps, 0 statues and 0 treadmill frames. The check fails on the bowler and the fielders, which this change does not touch.
