# Scout Sixes fielding: measure, design, build

Owner: the `fielding-feel` session (branch `fielding-feel`). Started 2026-10-30. Nelson's complaint: fielders run at where the ball is, not
at where it is going, and the way they throw and move the ball around is wrong. Goal: fielding that looks and feels like real cricket.

This file has three parts. Phase 1 (this version) measures what the fielding side does now and names the causes. Phase 2 will
propose the model. Phase 3 builds it after the coordinator confirms phase 2.

## Phase 1: measure

### 1.1 The lab

Three read-only tools. None of them changes the game.

| Tool | What it does |
|---|---|
| `tools/fielding_lab.mjs` | Plays real hit balls through the sim on all five grounds (subcontinent, english, aussie, village, bridgetown), five bowlers (trundler, quick, express, offspin, legspin), 13 strokes, 4 timing offsets, a run called 0.25 s after the hit on every second ball. It records every fielder each 2 ticks, plans each ball the way the renderer does (`fieldplan.js planBall`) and measures the chase, the gather, the throw, the backer-up and everyone else. |
| `tools/fielding_strip.mjs` | One ball from above: every fielder's path, the ball with a dot each 0.25 s, the primary chaser with a dot at the same times and a faint line to the ball at that moment, the best cut-off point for his own speed, the throw and the backer-up. |
| `tools/fielding_frames.mjs` | The drawn side, in a throwaway headless Chrome on the game's own page: each frame it records every drawn fielder (position, heading, clip, clip speed), and it freezes the game's own camera at fixed times after the hit for frame strips. |

```
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON sixes/prototype/tools/fielding_lab.mjs --seeds 10 --json lab.json
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON sixes/prototype/tools/fielding_strip.mjs out.svg subcontinent trundler 103 front 0.55 -0.85 0.6 0 30 0
node sixes/prototype/tools/fielding_frames.mjs <outDir> --balls 24 --strips 4
```

Sample for the numbers below: 3,250 balls played, 2,752 hit (1,696 along the ground, 477 lofted, 200 skied, 379 edges), 903 with a
run called. The raw rows, the strips and the frames are in the shared notes folder `fielding/` (outside the repo).

### 1.2 What real fielding looks like

| Behaviour | Real cricket | Source |
|---|---|---|
| Start | The fielder reads the ball off the bat, takes a first step 0.25-0.35 s after the hit (close catchers sooner) and accelerates. | Estimate. No cricket study of first-step time found. |
| Acceleration and top speed | International cricketers from a standing start: 5 m in 1.09 s, 10 m in 1.84 s, 20 m in 3.13 s. That fits a top speed near 8.5-9 m/s, reached after about 2 s. | Weldon et al. 2021, *Biology of Sport* 38(4) 507-515 |
| Turning | A sprinter cannot turn sharply. At 7 m/s a body turns at about 40-60 deg/s on a curve; a sharp change of direction needs a plant and costs 0.3-0.6 s. | Physics estimate (lateral grip 5-7 m/s2); the sim's own batters turn in 0.32 s |
| Path | The fielder runs to cut the ball off where it will be when he gets there, on a straight or gently curved line, and never leaves that line to chase the ball. | Coaching practice |
| Attack the ball | With a run on, the ring fielder runs in to meet the ball, takes it one-handed or two-handed on the move and throws in one movement. With no run on, he gets his body behind a hard-hit ball (the long barrier). | Coaching practice |
| Gather to release (estimate) | Underarm flick at the stumps 0.3-0.5 s; pick-up and throw on the run 0.5-0.8 s; long barrier and throw 1.2-1.6 s; slide and throw 1.5-2.0 s; dive, get up and throw 1.8-2.5 s. | Estimate from coaching video timing; to be checked in phase 2 |
| Throw speed | Mean 98.9 km/h (27.5 m/s) at maximum effort over 20 m, amateur and elite South African cricketers (n = 32). Elite cricketers throw faster than sub-elite. Cricketers lose more accuracy than baseball players as they throw harder. | Ahmed (UCT thesis); Freeston et al. 2007; Freeston and Rooney 2014 |
| Throw shape | A throw is a ballistic arc. From the deep it comes in flat on one bounce or as a high arc to the keeper. | Physics |
| Throw target | To the end where the run-out is likely, usually the keeper's end over the stumps. With no run on, back to the keeper or the bowler at chest height. | Coaching practice; Pete Langman, ESPNcricinfo |
| Keeper and bowler | When the ball goes into the field, the keeper sprints to the stumps and the bowler runs to his stumps. | Coaching practice |
| Backing up | The fielders nearest the line of the throw run behind the stumps as soon as the ball is hit, not after the gather. Another fielder backs up the chaser. | Coaching practice |
| Direct-hit rate | No reliable published figure found. | |

### 1.3 The numbers

The chaser (the fielder the sim sends first). Medians unless marked.

| Measure | Sim now | Real (1.2) |
|---|---|---|
| Reaction after the hit | 0.19 s, the same for every fielder (0.08 s keeper and close catchers) | 0.25-0.35 s |
| Speed reached 0.1 s after the start | 6.7 m/s (67 m/s2: full speed in one tick) | about 1 m/s |
| Top speed | 6.7 m/s (7.03 near his target), the same for every fielder | 8.5-9 m/s |
| Time to cover 5 m / 10 m / 20 m after the hit | 0.95 / 1.69 / 3.18 s | 1.34 / 2.09 / 3.38 s (Weldon plus 0.25 s) |
| Turn rate of the heading, p50 / p95 of each run's maximum | 5,577 / 21,379 deg/s (ground balls) | 40-60 deg/s at a sprint |
| Ground chases that turn more than 90 deg late in the run | 36% (edges 20%) | near 0 |
| Path length / straight line, ground chases | 1.28 (p75 2.06) | about 1.0-1.1 |
| Gather later than his own best cut-off | 0.23 s (edges 0.41 s) | 0 |
| Ground gathers taken at a full sprint | 98% (speed at the gather 7.0 m/s; ball at 4.8 m/s) | a sprint in, then a gather on the move or set in front of the ball |

The gather and the throw.

| Measure | Sim now | Real |
|---|---|---|
| Gather kinds (renderer) | pick-up 1,431, dive stop 259, slide stop 65, keeper take 103; catches 228 (standing 69, running 82, diving 70, boundary 6, high 1) | add the long barrier and the pick-up and throw on the run |
| Gather to release, sim | 0.62 s for every gather | 0.3-2.5 s by gather type |
| Gather to release, drawn | 0.62 s pick-up, 1.89 s dive stop, 1.81 s slide stop | same as the sim |
| Called throws where the drawn release is more than 0.5 s later than the sim's | 21 of 903 (slide stops at the rope: the sim decided the run-out with 0.62 s) | 0 |
| Throw speed | 26 m/s for every fielder and every distance; a return with no run on is drawn at 14.3 m/s | 25-33 m/s by fielder and effort |
| Throw distance p50 / p90 | 13.8 / 38.6 m | |
| Drawn throw arc against a ballistic arc with the same flight time | shies 2.3x higher, returns 1.5x higher; a sine hump on a straight line at constant speed, no gravity, no bounce | gravity, a flat throw or one bounce from the deep |
| Throw end on a called run | the sim projects both batters to each end and throws at the end where the batter is shortest of his ground: 286 of 903 to the far end; 674 shies, 229 returns; risk weighed (v27) | the same idea |
| Throw error sigma at the stumps p50 / p90 | 0.60 / 1.09 m; 758 clean, 116 wide, 29 overthrows | |
| Keeper to the stumps on a called throw to his end | he walks at 1.6 m/s (role `stumps` uses `holdSpeed`); 10.5 m to go; still 4.5 m short when the throw arrives (p90 6.5 m) | he sprints and is there first |
| Backer-up | starts after the gather (sim and drawn); in place on 379 of 903 throws (42%); chosen from a name list, up to 63 m away | moves at the hit, in place on most throws |

Everyone else.

| Measure | Sim now | Real |
|---|---|---|
| Other fielders who move more than 1 m | 9 (all of them) on a typical ball: each walks up to 1.8 m toward the ball's line at 1.6 m/s | the fielders near the play move with purpose (back up the chaser, cover the stumps, close the angle); the rest walk in a few steps and stay set |
| Other fielders who move more than 3 m | 1 (the secondary, on 34% of balls; only a cut-off 9 m behind the chaser) | 2-4 |
| Primary chaser is the one who gathers | 2,136 of 2,174 | |

The drawn fielders (`fielding_frames.mjs`, english, trundler, 11 balls of one innings, desktop, 267 frames of the gatherer running):
the body faces 1.5 deg off the direction of travel at p50 and 43 deg at p90; 9% of the run frames are a side-step (45-120 deg off) and
1% run backward. The renderer smooths the sim's heading snaps (`fielders.js`, exponential at 9/s), so the drawn heading turns at up to
627 deg/s (p95) and lags the body's path, which is where the side-steps come from. Drawn top speed 7.1 m/s. The run clip is timed to the
ground speed (ratio 1.01, p90 1.12), so the feet do not slide.

### 1.4 Strips

Top-down strips are in `fielding/strips/` (SVG, made by `fielding_strip.mjs`). Frame strips from the game (frozen at 0.3, 0.6,
0.9, 1.2, 1.6 and 2.1 s after the hit; the debug build's high camera) are in the shared notes folder `fielding/frames/`.

- S1 `s1_cover_turns_back.svg` (subcontinent, trundler, seed 103, a drive at 21.5 m/s). Cover runs toward the right cut-off point for 0.6 s,
  then with the ball 6 m away he turns round and runs back along the ball's line. The ball reaches him 1.22 s after the hit; his best
  cut-off was 1.00 s.
- S7 `s7_straight_mid_off.svg` (aussie, quick, seed 390, a straight drive at 39.6 m/s, run called). Mid-off runs toward the cut-off, then
  backs off toward long-off as the target jumps 30 m downstream, and gathers 0.7 s after the hit.
- S2 `s2_midwicket_runout.svg` (subcontinent, trundler, seed 584). Midwicket turns 150 deg late; the bowler, as backer-up, is late.

### 1.5 Confirmed causes

Each cause is confirmed by the lab and by the code.

1. **The chaser leaves the cut-off line and runs with the ball** (`sim.js:878`). The chase targets the right cut-off point (`interceptFor`,
   the sim's own ball path), but when the ball is within 6 m, or he reaches the point, the target becomes the ball's position plus its
   velocity times up to 1.4 s, with no friction. A fast ball moves the target 10-30 m downstream, so he turns and runs with the ball.
   This is Nelson's "run at where the ball is". 36% of ground chases, path 28% longer, gather 0.23 s late.
2. **No reaction spread, acceleration or turn limit** (`sim.js:871-886`, `config.js:144`). Every fielder starts at 0.2 s at 6.7 m/s and can
   reverse in one tick. The drawn rabbit follows the sim spot, so he snaps to a sprint and spins.
3. **Wrong speed profile.** Over 5 m he arrives 0.4 s sooner than a real cricketer; over 30 m and more he is slower (6.7 against 8.5 m/s).
   Short balls are fielded too easily and long chases look slow.
4. **No deceleration into the gather.** 98% of ground balls are gathered at a full sprint; the pick-up clip starts from the run.
5. **One gather-to-release time.** The sim releases 0.62 s after every gather. The drawn dive and slide stops release 1.2-1.3 s later.
   For a called run `fieldplan.js:41` turns a dive stop into a pick-up but not a slide stop, so on 2.3% of called throws the ball is
   drawn arriving 1.2 s after the sim judged the run-out.
6. **Throw physics.** One speed (26 m/s) for every fielder and distance. The drawn ball moves on a straight line at constant speed with a
   sine hump (`fielders.js:567`), 1.5-2.3x the height of a real arc for the same flight time, and never bounces, although the sim marks
   throws over 32 m as one-bounce.
7. **The keeper walks to the stumps** (`sim.js:883`: role `stumps` moves at `holdSpeed` 1.6 m/s). On a called throw to his end he is
   4.5 m short of the stumps when the ball arrives. The drawn ball goes into his gloves wherever he stands, but the run-out is judged at
   the stumps.
8. **Backing up starts after the gather** (`sim.js:692` times the backer from the gather; `fielders.js:502` moves him only when the sim
   is done). In place on 42% of throws. The name list can send a fielder 63 m.
9. **The other fielders all shuffle the same way** (`sim.js:516-520`: every holder walks up to 1.8 m toward the ball's line). Nobody
   covers the chaser except a cut-off on 34% of balls, nobody but the keeper goes to the stumps in the sim, and the bowler is not a sim
   fielder.
10. **After the gather, a second chaser runs to the gather spot** for 2.2 s (`fielders.js:484`): a visible "run at the ball" after the play.

What is already right and stays: the cut-off point itself (`interceptFor` uses the sim's own ball path), the choice of the end in most
danger (both batters projected to each end, `sim.js:660`), the v27 risk of a shy against a return, the catch model with reach, height,
pace, glare and skill, and the misfield kinds.

### 1.6 What the lock tests lock

| Test | What it locks for fielding |
|---|---|
| `test.js` fielding v13 | No clustering: at most 2 fielders end more than 3 m from their mark toward the ball (the keeper going to the stumps excluded). Exactly one primary chaser and at most one backup. More than 50 aerial catches of at least 3 types and more than 10 drops. Drop base: diving > running > standing. Catches, drops and fielder paths replay the same. Roles assigned on seed 8. It prints the fielding fingerprint (the server replay check is in `api/replay-test.js`). |
| `test.js` v19 | Misfields of at least 3 kinds; club fielders misfield more than elite; sitters dropped at most 3%; throws are clean, wide and overthrow; every throw has a backer-up at the right end from `backersKeeperEnd` / `backersBowlerEnd`; overthrows happen, at most 3% of throws cost runs with a mean of at most 1.5; a boundary overthrow scores runs + 4; all deterministic. |
| `test.js` v27 and running | A shy only when the run-out chance is worth the risk; a return is never an overthrow. Run-outs happen; batters dive; the runners' track is recorded to the throw's arrival. Nets: no fielders, no runs. |
| `placement.test.mjs` | The 54 Grok field layouts, legal fields inside the rope; the umpires' and non-striker's spots; the bowler's run-up, release and follow-through timeline; the camera presets; the clip for each action (keeper stance and take, umpire signals, dives to the side the sim picks, every fielding action its own clip); keeper stance from `F.up`; the white fielding side, oat-grey umpires, keeper's gloves. |
| `field.qa.cjs` | Every preset legal (Law 28.4, 28.5, the T20 circle, no overlaps), the sim spawns exactly the layout. |
| `tools/regress/checks.mjs` sixes-cast, sixes-guide | At the release every fielder on his spot, drawn by the rig, clip playing; umpires and non-striker on their marks; no UI covers the bowler. |
| `tools/live_fixes_check.mjs` | throws: a shy never stops dead at the stumps; freeze: the drawn ball never sits still near the stumps unless held; fielding: the holder looks up and away, a return with no run on, a shy only on a run-out chance; umpire: the finger for caught and LBW; non-striker rules. |
| `REGRESSION-AUDIT.md` rules 9-19 | Walk-in, the return between balls, fielders hidden behind the stumps in two cameras, the dive, slide and throw timelines (contact 0.40 s, 0.48 s, release 0.74 s after the gather), catches and celebrations, the keeper's stance, take and gloves. |

The phase 2 design will say which of these must change. Expected: the clustering rule (backers-up and a cover fielder move more than
3 m), "at most one backup", the dive, slide and throw timelines, and the fingerprint (every ranked replay changes). Each change to a
locked rule needs Nelson's yes through the coordinator.

## Phase 2: design

Inputs that change what the fielders face (the coordinator, 2026-10-30, from Nelson's running decisions):

- No auto-runs. With no call nobody runs; runs come only from the batters running.
- The ball stays alive after the gather, so throws and run-out chances are frequent and must look right.
- The batters are faster in the first metres, run the bat in, slide it, dive bat first, turn facing the ball, and can take an early second
  run. The non-striker backs up as the bowler bowls, so the two runners are on different timings.
- A run-out is decided by bat or body over the crease at the instant the bails come off.
- The hit ball comes from batting's contact output (`BATTING.md` "Interface: the contact output", `batting-feel` 18b0a1f). Every field
  there keeps its name; the fielding code starts at `assignField(S)` on the contact tick.

### 2.1 The options

| Option | What it is | For | Against |
|---|---|---|---|
| F1 Fix in place | Keep the ball ending at the gather. Remove the late switch to the ball, add acceleration and turning, the keeper sprints, backers move at the hit, release times by gather type, a ballistic drawn throw. | Smallest change; fewer lock tests move | Cannot do what running now needs: calls after the gather, a run-out decided when the bails come off, overthrows that play out |
| **F2 The live ball (recommended)** | The ball is a sim object until it is dead: chase, gather, hold, throw (a real flight), take at the stumps or a direct hit, or a miss that runs on. Every fielder has a body with reaction, acceleration, top speed and a turn rate. Roles (chaser, cover, backers, keeper and bowler at the stumps) are set at the hit and updated on events. | Fixes every cause in 1.5; matches running's model; overthrows and backing up come out of the physics, not a formula | A larger change in `sim.js`; most fielding lock tests need new numbers; a new sim version |
| F3 Every fielder thinks each tick | A utility score per fielder per tick (chase, cover, back up, hold) | The most natural crowd motion | Hard to keep stable and readable, more server time per ranked ball, harder to lock with tests |

**Recommendation: F2.** Running's decisions need a live ball; F1 would be built twice.

### 2.2 The fielder's body (sim, every fielder, deterministic)

Each fielder gets a velocity vector, not a position that jumps. Per tick: steer toward the desired velocity within these limits.

| Quantity | Model | Values (tunable in `config.js` `fielding`) |
|---|---|---|
| Reaction | from the hit until the first step; a skill-scaled value per position kind, plus a seeded jitter of 0.03 s | close catchers 0.12 s, keeper 0.10 s, ring 0.25 s, deep 0.30 s |
| Acceleration | v(t) = vmax (1 - e^(-t/tau)) from rest; any change of speed limited to accel 6.5 m/s2 and decel 7 m/s2 | start tau 0.8 s; with vmax 8.6 m/s this gives about 4.3 m in 1.1 s, 9.7 m in 1.85 s, 20.2 m in 3.13 s against Weldon's 5, 10 and 20 m; phase 3 fits tau and vmax to Weldon |
| Top speed | per fielder: skill x tier | ring 8.0, deep 8.6, keeper 7.0, slips 7.2 m/s; tier `fielderSpeed` keeps its meaning as a multiplier |
| Turning | heading rate limited to a_lat / v with a_lat 6 m/s2 (about 45 deg/s at a sprint); below 2.5 m/s a plant-and-turn of 0.25-0.4 s | no instant reversal |
| The drawn body | the sim gives position, heading and speed each tick; `fielders.js` draws them and stops guessing | the heading is the body's own, so the side-steps go |

### 2.3 The chase: cut it off, never run at the ball

- At the hit and again every 0.1 s, each chaser solves the earliest point on the predicted ball path (`ballPath`, the same integrator
  with drag, bounce `groundE` and rolling friction `rollDecel`) that his body can reach first, using 2.2 (reaction, acceleration,
  the turn to that heading). He runs to that point. The late switch to "ball plus velocity times 1.4 s" (`sim.js:878`) is removed.
- Close to the ball he only moves across its line: the last 1.5 m is a step to put his hands on the ball's line, never a move along it.
- **Attack or barrier.** A run on, or likely (the batters running, from `runnerProject`, 2.6), and the ball slow enough: the earliest
  reachable point, arriving at speed (attack). No run and a hard ball: a point where he arrives 0.3 s early and sets (long barrier).
- **A ball he cannot cut off** (racing to the rope, or past him): he runs a curved path to the rope point or chases it from behind, and
  the cover fielder (2.5) runs the other angle.
- **The air.** Catches keep the current envelope and the drop model. The chaser for a skier runs to where the ball comes to chest height,
  as now, but with 2.2's body, so a long run to a skier is a real sprint and a misjudged one shows.

### 2.4 The gather, then the release

The sim picks the gather from the ball's speed and height, his offset from its line, his speed and the run situation. Each kind has its
own gather-to-release time, misfield chance and clip. The drawn clip and the sim release use the same time.

| Gather | When | Release after the gather |
|---|---|---|
| Underarm flick | attack, within 12 m of the stumps | 0.35 s |
| Pick-up and throw on the run | attack, ball under 9 m/s | 0.55 s |
| Set pick-up and throw | default | 0.75 s |
| Long barrier | no run on, ball over 14 m/s, on his line | 1.25 s |
| Dive stop | ball wider than his standing reach and fast | 1.4 s (throw from the knees) or 1.9 s (get up) |
| Slide stop | at the rope, ball running away from him | 1.6 s |
| Turn and pick-up | ball rolling away from him | 1.0 s |
| Keeper take | ball to the keeper | 0.3 s to a throw or 0.15 s to break the wicket |

Add 0.2 s for a crow-hop on throws over 30 m. These are estimates (1.2); phase 3 checks them against video timing before they are fixed.

### 2.5 Roles at the hit

Set at the hit and updated on each event (a catch chance passes, a misfield, a gather, a throw):

- **Chaser:** one (as now).
- **Cover:** at most one, behind the chaser on the ball's line, only when the ball can pass him or go to the rope (as the secondary today,
  but with 2.2's body and with a reason each time).
- **Keeper:** to the stumps at full speed as soon as the ball is past the close catchers, to stand over the bails on the line of the
  likely throw. He gets there first on almost every throw.
- **Bowler:** becomes a sim body after his follow-through (`S.bowler`, not in `S.fielders`, so the field layouts and `field.qa.cjs` keep
  10 fielders). He runs to his stumps when the ball goes into the off or on side in front of square.
- **Backers:** at the hit, not the gather. For each end, the nearest suitable fielder runs to a point 8-10 m behind the stumps on the
  line from the predicted gather point. No name list; a cap of 30 m on the run.
- **Everyone else:** stays set, turns to watch, and walks in 1-2 m only if within 20 m of the play. No more uniform shuffle of 9 fielders.

### 2.6 The throw: read both runners, fly the ball, break the wicket

**Which end.** At the gather, and again until the release, the thrower reads both batters through `runnerProject` (2.7): for each end,
how far the batter who must reach it will be short of his ground when a throw there could break the wicket (release time + flight +
the take). He throws to the end with the better chance. With no chance at either end, a return: to the keeper over the stumps, or to the
bowler for a straight ball. The v27 risk rule stays: a shy only when the wicket is worth the overthrow risk.

**How.** Three kinds:
- **Shy** at the stumps: the thrower is close (under 15 m) or nobody is at that end's stumps yet.
- **To the collector over the stumps:** the keeper or the bowler takes it and breaks the wicket (0.15-0.3 s, with a fumble chance).
- **Return:** a chest-height throw or a lob, no run on.

**Flight.** The throw is a ball in the sim, stepped by `stepBall` (gravity and drag). Speed by fielder and effort: 24-31 m/s for a
called run, 15-20 m/s for a return. The launch angle is solved to reach the target height; throws over 35 m come in on one bounce.
The error is a seeded gaussian across and up, growing with distance and with effort (Freeston's speed-accuracy trade-off) and shrinking
with skill. The drawn ball is the sim's ball, so the hump and the "frozen at the stumps" cases go.

**The wicket.** A direct hit is the ball passing through the stumps' volume. A take and break is the collector's hands reaching the
bails. Either sets `S.wicketDown = { end, tick, by, how }` and asks running's `groundCheck` (2.7) whether a batter is out. A miss is a
loose ball: the backers and the others field it with the same chase and gather (overthrows play out; the Law 19.8 boundary rule stays).

**Dead ball.** The ball is dead when it is held by the keeper or the bowler at the stumps, or a fielder near the pitch, and running
reports both batters grounded and not running (Law 20, "finally settled"), or on a boundary, a catch or a wicket.

### 2.7 The interface with running (for the coordinator to agree with `running-feel`)

All sim-side, deterministic, read only in each direction.

Fielding gives running (on `S.field`, updated each tick):

| Field | Meaning |
|---|---|
| `S.field.state` | `'chase'`, `'held'`, `'throw'`, `'loose'`, `'dead'` |
| `S.field.holder` | fielder index (or `'bowler'`), when held |
| `S.field.throw` | `{ end, from, releaseTick, arriveTick }` once released (`arriveTick` predicted) |
| `S.field.ready` | `[keeperAtStumps, bowlerAtStumps]`: a collector is there to take a throw |
| `S.wicketDown` | `{ end, tick, how: 'direct' | 'take', by }`, the instant the bails come off |

Running gives fielding:

| Function | Meaning |
|---|---|
| `Sim.runnerProject(S, end, dtS)` | the batter who must reach `end`: his distance from making his ground (bat or body grounded, metres, positive = short) `dtS` seconds ahead, if both keep to their current calls |
| `Sim.groundCheck(S, end)` | at `S.wicketDown.tick`: `{ out, batter: 'striker' | 'non-striker', short, part: 'bat' | 'body' | 'dive' }` |
| `S.run` fields | `going`, `intent`, `completed`, each runner's `p`, `v`, `goal`, `end`, `state`; same meaning as today |

Ownership: fielding owns the fielders, the bowler's body after the follow-through, the ball after the contact (chase, gather, throw,
the wicket broken) and the dead-ball signal from the ball's side. Running owns the batters, the calls, the grounding and the run-out
verdict. Fielding does not touch `stepRunner`, `stepRunners`, `runCall`; running does not touch the ball or the fielders. `S.result`
and its fields (`runs`, `out`, `how`, `runOut`, `runPlan`) keep their names for the HUD, audio and replays; `runPlan` gains the throw
kind and the gather kind.

### 2.8 The drawn side (`fieldplan.js`, `fielders.js`)

- The fielders are drawn from the sim's position, heading and speed each tick. The look-ahead (`planBall`) stays only to start an
  action before the sim's event (a dive's take-off, a slide), and it plans again on each call, as now.
- Each sim action (`S.fielders[i].act = { kind, tick }`) picks its clip; the clip's key moment (the take, the release) is the sim's tick.
- The throw is drawn as the sim's ball. The keeper and the bowler take it over the stumps and break the wicket with the clip; the bails
  come off on `S.wicketDown.tick`.
- No second chaser running to the gather spot after the play; the cover stops and returns.

### 2.9 Animation clips

On the rig today and used by fielding: `field_ready`, `walk`, `walk_brisk`, `run`, `sprint`, `stride`, `pickup_throw`, `catch`,
`run_catch`, `high_catch`, `boundary_catch`, `dive_L/R`, `dive_catch_L/R`, `dive_drop_L/R`, `slide`, `slide_miss`, `fumble`, `drop`,
`groan`, `dejected`, `celebrate`, `keeper_crouch`, `keeper_up`, `keeper_take`. On the rig and not yet used: `backing_up`, `backpedal`,
`shuffle_L/R`, `run_carry`, `sprint_carry`.

To ask of the Scout model session (each with its key moment marked: take, release, wicket):

| Clip | For |
|---|---|
| `field_start_L/R` | the first step from the ready crouch (a drop step or a crossover) |
| `field_plant_turn_L/R` | a sharp plant and turn at speed |
| `attack_pickup_throw_L/R` | one-handed pick-up on the run and a side-arm throw |
| `underarm_flick` | close to the stumps, on the run |
| `long_barrier` | knee down side-on, gather, get up, throw |
| `dive_stop_throw_L/R` | a dive stop and a throw from the knees |
| `turn_pickup_throw` | a ball rolling away: scoop, plant, turn, throw |
| `crow_hop_long` | a long throw from the deep |
| `return_lob` | a calm return, no run on |
| `keeper_run_stumps`, `keeper_take_break_L/R` | the keeper to the stumps; take over the stumps and break the wicket |
| `bowler_take_break_L/R` | the bowler takes a throw at his stumps and breaks the wicket |
| `field_watch` | an idle that turns the head with the play |

Until each clip lands, the nearest existing clip plays at the sim's timing.

### 2.10 What changes in ranked replays

Everything after the contact changes: who fields, when, the gather, the throw and the runs. The fielding fingerprint changes and
**every ranked replay recorded on the old sim stops verifying**. One sim version bump for batting, running and fielding together is
the least disruptive (the server's sim version and `FIELDING_SIM.md` go with it). The tier rates (runs a ball, out percent) and the Daily
difficulty will move: fielders are slower over 5 m and faster over 30 m, and the live ball creates run-outs. A retune with
`qa_tiers.js --rollup` (N = 1000) and the `difficulty` session's checks follows the build.

### 2.11 Lock tests that change (each needs Nelson's yes)

| Lock | Today | Proposed |
|---|---|---|
| `test.js` no clustering | at most 2 fielders end more than 3 m toward the ball | the same limit counts only the fielders whose role is chase or cover; the keeper, the bowler and the backers move toward the stumps, which is the point of backing up |
| `test.js` one chaser, at most one backup | exactly one `chase`, at most one `backup` | exactly one chaser, at most one cover, at most one backer per end |
| `test.js` v19 backer | from the name lists `backersKeeperEnd` / `backersBowlerEnd` | the nearest suitable fielder to the line, chosen at the hit, in place on at least 85% of throws over 20 m |
| `test.js` v19 overthrows | formula outcomes: at most 3% of throws cost runs, mean at most 1.5 | the same limits, now measured on the live ball |
| `test.js` running and run-outs | runner track to the throw's arrival; run-outs and dives happen | rewritten with `running-feel`: run-outs happen and most are close |
| `REGRESSION-AUDIT.md` rule 13 | dive contact 0.40 s, slide 0.48 s, release 0.74 s after the gather | the release time by gather kind (2.4); the dive and slide contact times stay |
| `placement.test.mjs` clip map | every fielding action has its own clip | kept, with the new actions added |

Locks that stay as they are: the field layouts and their laws, the walk-in and the return between balls, the fielders hidden behind the
stumps, the keeper's stance, take and gloves, the catch model and its tests, "a shy only when worth the risk", "a return is never an
overthrow", "a shy never stops dead at the stumps", "the ball never sits still unless held", "the holder looks away from the ball",
umpire and non-striker spots, no UI over the bowler, the camera.

### 2.12 Targets for phase 3 (the lab measures them)

| Measure | Now | Target |
|---|---|---|
| Ground chases that turn more than 90 deg late | 36% | under 2% |
| Path / straight line, ground chases | 1.28 | under 1.1 |
| 5 / 10 / 20 m after the hit | 0.95 / 1.69 / 3.18 s | 1.35 / 2.1 / 3.4 s, within 0.1 s |
| Drawn turn rate p95 | 627 deg/s | under 150 deg/s at a run |
| Drawn side-step share of run frames | 9% | under 2% |
| Keeper at the stumps before a throw to his end arrives | about 0% (4.5 m short) | 95% |
| Backer in place, throws over 20 m | 42% | 85% |
| Drawn release against the sim's release | up to 1.3 s apart | the same tick |
| Drawn throw against a ballistic arc | 1.5-2.3x higher | the sim's ball |
| Other fielders moving more than 1 m | 9 | 4 or fewer |

### 2.13 Build order (phase 3, after the coordinator confirms)

1. The body (2.2) and the chase (2.3), with the ball still ending at the gather: the biggest visible fix, testable alone.
2. Keeper and bowler to the stumps, backers at the hit, everyone else set (2.5).
3. The gather kinds and release times (2.4), sim and drawn together.
4. The live ball: the throw as a sim ball, the wicket broken, the loose ball (2.6), behind the agreed interface with running (2.7).
5. The drawn side (2.8), the clips as they land (2.9), the lock tests (2.11), the tier retune (2.10).

Steps 1-3 do not depend on running and can start at once. Step 4 waits for the interface.

### 2.14 Decisions needed

1. F2, the live ball (recommended), or F1?
2. The interface in 2.7, to agree with `running-feel` through the coordinator.
3. The lock changes in 2.11 (Nelson's yes for each).
4. One sim version bump with batting and running (recommended), and the ranked replays of the old sim stop verifying.
5. Ask the Scout model session for the clips in 2.9.
6. May steps 1-3 of 2.13 start before the interface is agreed?

## Phase 3: build

Nelson said yes to all six decisions in 2.14 on 2026-10-30. Steps 1-3 of 2.13 are built (sim v31, `FIELDING_SIM.md`). Step 4 (the live
throw) waits for the interface with `running-feel`; step 5 follows.

### 3.1 Steps 1-3: what changed

- `sim.js`, `config.js` (`body`, `gather`, `catching.groundDiveR`, `footFirstS`): the fielder's body, the cut-off chase with a re-plan every
  0.1 s and no switch to the ball, ground dive stops, the roles at the hit (keeper and bowler to the stumps, a backer per end, the rest
  set or a short walk), the gather kinds with their release times, backers timed with their bodies.
- `src/fieldplan.js`: the gather kind and its release time come from the sim (`result.gather`); the old "dive becomes a pick-up when a
  run is called" rule is gone, since the sim's release time now matches the clip.
- `src/fielders.js`: the drawn heading is the sim body's heading; the pick-up clip runs to the sim's release time; the other fielders
  follow their sim bodies during the play; after the play a second chaser brakes to a stop instead of running to the gather spot.
- Lock changes made (2.11, Nelson's yes): `test.js` clustering counts the chaser and the cover; fielders not in the play stay within
  1.8 m; at most one backer per end; a backer is the hit's backer for its end or a preset name.

### 3.2 The numbers after steps 1-3 (lab, the same 3,250 balls; drawn: 11 balls)

| Measure | Phase 1 | Now | Target (2.12) |
|---|---|---|---|
| Ground chases that turn more than 90 deg late | 36% | 0% | under 2% |
| Path / straight line, ground chases | 1.28 | 1.00 | under 1.1 |
| Speed 0.1 s after the start | 6.7 m/s (instant) | 1.1 m/s | about 1 m/s |
| Reaction, median | 0.19 s, all the same | 0.28 s (by position, +-0.03) | 0.25-0.35 s |
| Turn rate of each run's maximum, p50 / p95 | 5,577 / 21,379 deg/s | 87 / 516 deg/s (516 = the plant turn below 2.5 m/s) | |
| Drawn side-steps / backward runs | 9% / 1% of run frames | 0% / 0% | under 2% |
| Drawn body against the direction of travel, p90 | 43 deg | 0.3 deg | |
| Drawn turn rate p95 | 627 deg/s | 238 deg/s (plant turns) | under 150 at a run |
| Keeper at his stumps before a throw to his end | 4.5 m short (median) | 505 of 508 | 95% |
| Backer in place, throws over 20 m | 42% (all throws) | 306 of 316 (97%) | 85% |
| Drawn release against the sim's release | up to 1.3 s apart | the same (0 called throws more than 0.5 s apart) | the same tick |
| Other fielders moving more than 1 m | 9 | 5 (2 are the backers) | 4 or fewer |
| Gather kinds | pick-up, dive, slide by rules in the renderer | set 875, dive 552, flick 257, keeper 87, turn 87, attack 75, slide 13, barrier 3 | |

Still open:
- The drawn throw is still a sine hump at constant speed (2.0x a ballistic arc): step 4 makes it the sim's ball.
- Dive stops are 28% of ground gathers. The fielders are now as slow over 5 m as real cricketers, so more balls are reached only with a
  dive. To check in the tier retune.
- The long barrier is rare (3): it needs the fielder set before a hard ball with no run on; most hard balls are reached late. To tune.
- Ground balls are gathered later (median 2.5 s after the hit, was 1.9 s): more runs per ball. The tier rates and the Daily difficulty
  move; the retune is step 5, after running's changes land, because no-call auto-runs go away.
- The bowler is a sim body (`S.bowler`) but the drawn bowler does not follow it yet (step 5).

### 3.3 Step 4: the live ball (built 2026-10-30, against RUNNING.md section 7)

Built to running's names: `S.throwPlan` (`gatherTick`, `releaseTick`, `end`, `target`, `arriveTick`, `breakTick`, `kind`, `from`,
`collector`), `Sim.wicketDown` (called on the tick the wicket is put down), `S.ballDeadTick`, `Sim.runnerProject`. Running's functions are
reached through stubs guarded with `typeof` (today's `stepRunner`, `outOfGround`, `groundMargin`), so the merge deletes the stubs. The
details are in `FIELDING_SIM.md` v32.

Lab (1,950 balls, a run called on half): 233 called balls died in the gatherer's hands (the batters had stopped), 322 had a throw (282 at
the stumps, 40 returns). The wicket was put down 202 times by the take at the stumps and 2 times by a direct hit. The keeper was at his
stumps on 65 of 69 throws to his end; the backer was in place on 137 of 146 throws over 20 m. Flight median 0.42 s (p90 1.03 s).
Run-outs: 204 of 555 called balls (the lab calls "yes" blindly at 0.25 s), median 3.2 m short, 9 within 0.3 m: the closeness is for
running's faster batters to bring.

Tests: `test.js` all pass (overthrows: 4 of 4,242 throws cost runs, 4 to the rope on 6,548 plays; a return never runs on), `field.qa.cjs`,
`placement.test.mjs`, `qa_running.cjs` pass.

### 3.4 Step 4 to running's contract (running-feel b851747) and the checks

- Built to running's actual API: `Sim.runnerProject(S, end, dtS, plan)` (the margin), `groundCheck`, `runnersSettled`. Fielding sets
  `S.wicketDown` and running judges it in `stepRunners` on that tick; fielding sets `S.field.state = 'dead'` and running ends the ball;
  `S.field.breakAt`, `at`, `throw`, `byName` as running reads them. Stubs (guarded with `typeof`) keep this branch working alone.
- The shy for a live throw: only at an end a batter is running to; declined when he is projected in by more than 0.3 m (a batter who
  has made his ground stands about 0.4 m in) or the overthrow risk is not worth it. This fixes running's report of 0 declined shies.
- The collector stands 0.7 m behind the stumps on the throw's line; a shy is taken, or stretched for, only at the stumps line. The drawn
  ball goes from the take point into the paw over 0.12 s (soft hands), and stays in the holder's paws after the dead ball.
- A trial merge of running's b851747 onto this branch (a throwaway worktree, nothing committed there): three small conflicts
  (`resolveFielded`: this branch's, without the no-call auto-run branch; the API list: both; one test label). On the merged tree
  `test.js`, `qa_running.cjs` and `field.qa.cjs` pass, with 352 declined shies.
- A soft-hands blend into the paw was tried (69fff99) and reverted; it did not fix `throws`. A direct hit is now deflected off the stumps
  before the verdict, and the drawn ball carries on after a direct-hit run-out (the last `freeze` failure).
- Browser checks (`live_fixes_check.mjs`, desktop and phone): `freeze` (on the final build), `fielding` and `nonstriker` pass. `throws` still reports
  "the ball stopped at the stumps (0.05-0.46 m on after 0.4 s)" for a shy the keeper or the bowler takes over the stumps. The locked rule
  allows the ball to go "into the collector's gloves"; the check's measure (0.5 m on) was written for the old drawn throw, where the
  ball always ran 0.9 m on. Changing that measure is a lock change and waits for Nelson's yes (decision below).

### 3.5 Step 5: the new fielding clips (clips-feel e9f44e1, batch 3)

- Assets: `scout.glb`, `scout_anims.json`, `scout_clips.glb`, `scout_clips_cricket.glb` taken as they are from e9f44e1 (so the merge sees
  the same bytes); `scout_clips_cricket.mo.glb` packed again (`node tools/clips_pack.mjs --pack`). The pack check passes every fielding
  clip and fails two batting pose clips (`stride_front`, `stride_back`: gltfpack shortens a one-key clip from 0.33 s to 0.03 s), for the
  batting and model sessions.
- Wired (`fielders.js` `GATHER_CLIP`, `CAST_CLIP`; `bowler.js`): each sim gather kind plays its clip, with the clip's gather (or contact)
  event on the sim's gather tick and its release event on the sim's release tick (stretched or squeezed between, its own pace after):
  attack `attack_pickup_throw_L/R`, flick `underarm_flick`, barrier `long_barrier`, turn `turn_pickup_throw`, dive `dive_stop_throw_L/R`
  (`dive_stop_L/R` when no throw follows), slide `slide_stop_throw`; set keeps `pickup_throw`. The keeper plays `keeper_take_break_L/R`
  and the bowler `bowler_take_break_L/R` with the take event on the sim's take tick. A fielder starting a run plays `field_start_L/R`
  (to the side he turns); a fielder out of the play plays `field_watch`.
- The sim's release times for a dive and a slide are now the clips' own: 1.4 s (contact to release) and 1.05 s (sweep to release).
- Seen in the game (two 11-ball samples, desktop): `field_start` 635 frames, `field_watch` 15,648, `attack_pickup_throw_R` 762,
  `underarm_flick` 591, `turn_pickup_throw` 146, `dive_stop_throw_L/R` 223, `pickup_throw` 1,395, `bowler_take_break_L/R` 109. No throw
  went to the keeper's end in the samples, so `keeper_take_break` was not seen. Side-steps and backward runs stay at 0%.
- Not yet used: `field_plant_turn_L/R`, `crow_hop_long`, `return_lob`, `keeper_run_stumps` (the run clips play there now).
- Tests: `test.js`, `placement.test.mjs`, the anim and conventions tests pass.
