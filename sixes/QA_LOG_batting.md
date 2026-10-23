# Batting/game-loop QA — 2026-10-16 (v14 retune)

Headless: `qa_tiers.js` (300 balls/bowler + tier rollup 400×bowlers, gap-aim lined-up bot, ±40 ms timing + gaussian ±10 cm line, auto-run). Sim fingerprint bumped to v14 — see `prototype/FIELDING_SIM.md`. `node test.js`: all pass.

## Nelson decisions implemented
1. **Edges** at ~7 cm (`edgeAbs: 0.07`). Thin nicks → keeper/slips; fat edges stay down.
2. **LBW** (projection + umpire's call), **stumpings** (spin, past crease), **run-outs**; bowler `lineSpread` scaled by tier.
3. **Player running** (`run` go/back), strike rotation; both batters orange (cast owns mesh).
4. **Tier targets** measured below.
5. **Camera** lower/tighter default; stronger shadow + faint trail; power-based pull-out kept.

## Measured tier table (±40 ms ±10 cm gauss, gap-aim, auto-run)

| Tier | Bowlers | RPB | Target | Out%/ball | Target | Notes |
|------|---------|-----|--------|-----------|--------|-------|
| Beginner | machine | **1.57** | 2.0 | **1.5%** | 3% | Safe vs lined-up bat; RPB a touch low |
| Intermediate | trundler | **1.50** | 1.6 | **0.8%** | 6% | RPB close; outs still scarce when lined up |
| Advanced | quick+offspin | **1.41** | 1.2 | **8.9%** | 10% | Near target; spin now hurts on misread |
| Elite | express+legspin | **1.14** | 1.0 | **13.4%** | 15% | Near target |

Spin is harder than the machine (legspin ~22% out @ ±40 ms ±10 cm vs machine ~1.5%). Full per-bowler dump: `QA_TIERS_v14.txt`.

## Known gaps vs targets
- Beginner/Intermediate **out%** under target: a carefully lined-up bat still rarely nicks the machine/trundler. Raising outs further without also crushing RPB needs more deceptive movement or a less oracle bot.
- Beginner **RPB** ~0.4 under target: ring fielding converts many gap-aims to singles rather than fours.
- Advanced **RPB** ~0.2 over target.

## Tests added
edges @ 7 cm, thin-edge cordon carry, LBW, stumpings, run calls + run-outs + determinism, strikeRotated, line variance ladder.

# v18 core retune — 2026-10-16
- Contact physics: see SHOT_GRAMMAR.md §6.4. Matrix `prototype/qa_core.js`: 31/31; sweep 1,300 plays, 0 invalid.
- Running: kinematic batters (accel 4.2 m/s², vmax 7.0, plant-brake 7.5, turn 0.32 s, bat grounded 1.15 m ahead, non-striker backs up 1.0 m, dive +0.9 m when the throw would beat them running). Single 3.18 s from setting off (3.48 s from contact); two 7.2 s.
- Run-outs: the throw releases 0.62 s after the gather (same as the fielder pick-up anim), aimed at the end where a batter is most in danger; the runners are integrated tick by tick to its arrival; out if the batter nearer that end is short of ground. `S.run.track` is replayed by the renderer (Scout + non-striker).
- Tiers (qa_tiers.js, oracle bot): beginner 1.58 RPB / 2.0% · intermediate 1.61 / 0.5% · advanced 1.57 / 10.6% · elite 1.33 / 15.4%. Out% on target for advanced and elite; RPB now 0.3–0.4 high at advanced and elite (middled shots score more). Beginner and intermediate outs still too low (as before).
- Fingerprint v18 5f9f6f462efb8b2cf09da5cec3f0d5a6 (deliberate; old replays won't verify).
