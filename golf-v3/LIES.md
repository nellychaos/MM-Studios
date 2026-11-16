# Scout Swing lies

Nelson (2026-11-16): improve the ground detail of the courses, graphics and texture for gameplay. Item 1: "the lie at the ball".

The code is in `sim.js` (`LIE_ODDS`, `LIES`, `lieKind`, `slopeFx`, `strike`), `rules.js` (`LIES_FROM`, `liesV`, `lieInfo`, `LIE_WORDS`) and `swing.js` (`resolve`). The look is in `lie3d.js`. The tests are in `lies.test.js` and `api/replay-test.js`. The effect on play is `tools/swing/lies-solve.mjs`.

## The lie kind

Each spot has one lie kind. A fixed number from the spot (5 cm cells, `sim.js u01`) picks it, so the same spot always has the same lie and the server replay agrees. The kinds are on top of the surface: the surface numbers (`SURF`: power, spin, spread) stay as they are.

| Surface | Lie kinds (share of spots) |
|---|---|
| Tee | Clean 100 % |
| Fairway | Clean 88 %, sitting down 7 %, in a divot 5 % |
| First cut | Clean 70 %, sitting up 15 %, sitting down 15 % |
| Rough | Sitting down 50 % (the rough's own numbers), sitting up 30 %, buried 20 % |
| Deep fescue | Clean 100 % (the fescue's own numbers are already severe) |
| Fairway bunker | Clean 70 %, fried egg 18 %, plugged 12 % |
| Pot bunker | Clean 55 %, fried egg 25 %, plugged 20 % |
| Waste area | Clean 50 %, bare ground 50 % |
| Cart path | Bare ground 100 % |
| Fringe, green | Clean 100 % |

The effect of each kind, on top of the surface (`sim.js LIES`):

| Lie kind | Ball speed | Spin | Launch | Direction spread | In the HUD |
|---|---|---|---|---|---|
| Sitting up (flier) | x 1.02 | x 0.55 | +1 deg | none | Sitting up: less spin, it runs |
| Sitting down | x 0.97 | x 0.85 | none | +/- 0.8 deg | Sitting down: less power, less spin |
| In a divot | x 0.95 | x 0.8 | -2 deg | +/- 1.2 deg | In a divot: it comes out low |
| Buried | x 0.9 | x 0.65 | none | +/- 2 deg | Buried: less power, less control |
| Fried egg | x 0.9 | x 0.5 | -1 deg | +/- 1 deg | Fried egg: less power, no spin |
| Plugged | x 0.72 | x 0.35 | -3 deg | none | Plugged: it comes out low and weak |
| Bare ground | x 0.98 | none | -2 deg | +/- 1 deg | Bare ground: it comes out low |

- A wedge (PW, GW, SW, LW) cuts through a flier lie: sitting up does nothing to a wedge.
- In the rough, "sitting down" is the rough's own numbers (power 85 %, spin 45 %), so it has no extra effect.
- A plugged ball keeps the old numbers.
- The spread is a fixed number from the shot (as the surface spread), so it replays.

For a 7 iron (a full, flush strike from a flat spot): sitting down in the fairway carries 125 m (clean 128 m), a divot 120 m, buried in the rough 79 m (sitting down 98 m), a fried egg with a 9 iron 66 m (clean in the sand 80 m), plugged 41 m.

## The slope at the ball

`rules.js slopeAt` reads the ground at the ball along the aim: up (+ = uphill) and side (+ = the ball is above the feet of a right-handed golfer). `sim.js slopeFx` uses each at most 15 % (on Arvenwald `slopeAt` already caps the lie at 6 %).

| Slope | Effect | At 10 % | In the HUD |
|---|---|---|---|
| Ball above the feet | The start line turns left by side x (6 + loft x 0.6) degrees | Driver 1.2 deg, 7 iron 2.5 deg, PW 3.3 deg: about 5 m left | Ball above your feet: it pulls left |
| Ball below the feet | The same to the right | About 5 m right | Ball below your feet: it pushes right |
| Uphill | Launch + up x 30 degrees, ball speed x (1 - up x 0.5) | 7 iron +3 deg, carries 119 m (flat 128 m) | Uphill: it flies higher and shorter |
| Downhill | Launch lower by the same, spin x (1 + up x 1.5) | 7 iron -3 deg, spin x 0.85, rolls 9 m (flat 3 m) | Downhill: it flies lower and runs |

A sloping stance also makes clean contact harder (`swing.js resolve`, as before). The slope no longer bends the swing path or the strike height: the old lie did that, so a ball above the feet started right and drew. Now it simply pulls.

The HUD shows the strongest slope effect over 3 %. It shows none on the green, where the putt read shows the break.

## The HUD

The lie panel (inside the club panel) keeps the surface name and its power ("ROUGH 85%"). Below it, on one or two short lines: the lie kind in plain words, and the slope at the ball. Both follow the aim. A clean lie on good grass shows no line. The words are `rules.js LIE_WORDS`, and they say only what the sim does.

## The look at the ball (lie3d.js)

Presentation only: the sim and the server never read it.

- A ground patch round the ball and Scout's feet: grass blades by surface (short on the fairway and the first cut, longer and wilder in the rough, long fescue), or nothing in the sand and on a path. One instanced draw call. The terrain shader adds fine detail near the ball: blade streaks, sand grains, bare earth, and the marks of the lie (a divot scar, the crater of a fried egg, the rim round a plugged ball). That costs no draw call.
- The ball sits up on the grass, sits down in it, sits in the divot, half in its crater (fried egg) or nearly under the sand (plugged).
- The switches are `quality.js lieBlades` (blades per tier: phone 700, laptop 1500, desktop 2000; lite 250) and `lieDetail` (the shader detail; lite off).
- The blades are cleared when a new hole comes in (`game.js holeIn`), so none stands in water on the next hole.

## Versioning

The lie changes ranked replays. So it is versioned by day, like the clean drops. A ranked Daily or Weekend with a day key before `LIES_FROM` (2026-11-23, the first Monday after the change) plays the old lie: version 1, the old `lieKind` (fliers and plugged balls only) and the old slope (it bends the swing path and the strike height). Free play and the Range always play the new lie. `lies.test.js` part 1 locks the old lie: 1092 strokes from every surface on the 36 live holes and 8 solver rounds, frozen before the change (`lies-golden.json`, made by `tools/swing/lies-lock.js`), must keep their results.

If the change ships later than 2026-11-22, move `LIES_FROM` to the first Monday after it ships.

## Effect on play

`node tools/swing/lies-solve.mjs --n 10` (2026-11-16): the difficulty harness's golfers at Amateur, every hole of the 36-hole pool, 10 golfers a hole, the same seeds on the old and the new lie.

| Golfer | Old lie (strokes to par per hole) | New lie | Change | Picked up (old, new) |
|---|---|---|---|---|
| Median | +1.072 | +1.086 | +0.014 | 18, 19 of 360 |
| Novice | +1.653 | +1.678 | +0.025 | 22, 24 of 360 |

By course the change is between -0.09 and +0.22 a hole (the samples are small: 90 holes a course). Of the full shots, 15 % (median) and 17 % (novice) come from a lie kind other than clean, and 36 % to 38 % have a slope over 3 % at the ball.

## Frames

`node tools/swing/lie-frames.mjs <out dir>` (and `--root <main checkout> --tag before`): fairway clean, rough sitting down, a fried egg, the ball above the feet, a divot, a putt and an approach, at the address view and close by, on a phone and a desktop.
