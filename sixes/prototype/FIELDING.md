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
