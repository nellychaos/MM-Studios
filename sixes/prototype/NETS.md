# Nets (v20): practice ground

Nets is its own ground (`config.venues.nets`; it is listed first in the venue list, with a **Practice** chip). There are no fielders, no running and no leaderboard.

## Sim (deterministic, `sim.js`)
- `applyVenue(C, 'nets')` sets `D.nets` (the net box) and `D.fielders = []`.
- `assignField` stops early and stores `S.netProj = netsProject(S)`. This is the shot projected on an open 60 m field using the same `ballPath` integrator. It includes:
  - direction, carry, rest point, whether it reaches the rope in the air or along the ground;
  - practice runs: 0–3 by distance, or 4/6;
  - an imaginary keeper (0, 13.2) and slip (1.9, 13.8): an edge that carries within 1.5 m of either becomes `WOULD BE CAUGHT (keeper|slip)` with `out: true`;
  - a `quality` block: contact, cm from the sweet spot along the blade, cm across the face, timing ms, the detected shot, and a plain-words *why* (foot, bat plane, aim, timing).
- `netsStep` replaces the fielding loop. The ball flies inside a netted lane (side nets at |x| = 1.6 m, roof at 3.2 m, back net behind the keeper). Nets absorb most of the speed, so the ball drops and stops in the net.
- The result is `{ runs: 0, how: 'NETS', practice: true, practiceRuns, nets }`.
- Bowled, LBW and stumped still count. Run calls are ignored.
- **Chosen delivery:** `C.netsPick = { bowler, bounceY, line, speed }` overrides length, line and pace in `makeDelivery`. The rng order is unchanged, so random balls are identical to before.
- **Assist slider:** sets `C.assistLevel` (`null` = tier default).

## Renderer
- **`src/venues/nets.js`** builds the scene. It is about 90 meshes and runs at the same quality levels as the other grounds.
  - **Lanes:** a club ground with three netted lanes (galvanised poles, canvas diamond-mesh nets on the sides, roof and back) and artificial green-top strips with creases.
  - **Surroundings:** a concrete apron, a brick pavilion (CC0 brick, roof and wood textures, CC0 grass), a white sightscreen, a picket fence, low-poly trees, daylight.
  - **Machine:** a tripod bowling machine.
- **`app3d`:** fielders, the non-striker and the square-leg umpire are hidden. The bowler's-end umpire can be switched on or off. Machine mode hides the rabbit bowler.
- **`src/ui/nets.js`:**
  - a control card: Machine/Rabbit, Umpire, deliveries (Random / Choose with type, line, length and pace / Drill with 5 drills), Assist (tier or 0–100%);
  - the after-ball ghost card: a mini field map with the dotted projected path, carry ring and would-be catchers, plus contact, timing, shot and why;
  - a practice tally: balls, middled, edges, beaten, out, projected runs.
- **HUD:** the format reads "Practice", and the run prompt and innings end are disabled.

## Menu
- Nets appears at the top of the ground list.
- The title-screen **Nets** button and the Team-sheet **Nets** row both select the Nets ground.
- Picking the Nets ground sets mode to nets.

## Tests
See the `v20 nets` section of `test.js`: no fielders, no runs, ball ends in the lane, projections span 0–6, dismissals count, deterministic, chosen delivery bowled exactly.

## v20 final retune
Fingerprint 5d97e8ff71891453cb6a845d99b8c639. Tiers (N=1000/bowler): Beg 2.05 rpb/3.3% out, Int 1.61/6.7%, Adv 1.21/9.8%, Elite 0.99/15.4%. fieldErr tierK 3.3/1.2/1.15/1.15. Practice dismissals no longer count as wickets in Nets.

## v21 camera
- Our lane has no back net (camera side, behind the batter); the sim's back net still stops the ball. Side and roof nets stay.
- `window.__netsFade(camera)` runs every frame before render: each net rectangle fades to nothing within ~1 m of the camera (0.35–1.0 m ramp), and a net that sits between an outside camera and the batter is ghosted to 10%. Upright poles hide inside 0.8 m. ~12 nets + ~40 poles, a few multiplies each.

## v23 Nets tutorial (`src/ui/tutorial.js`)
Title screen **Tutorial** button → Nets ground with the tutorial card (right-handed batter, no fielders). Hooks: `src/ui/nets.js` `prepare`/`afterBall` defer to `window.__tutorial` while it is open; `src/app3d.js` creates it; `src/ui/menu.js` adds the button. The sim is untouched (fingerprint f0ba9c6f4945c85a24eeee9a84844de3).

**Curriculum** (unlocks in order; mastered lessons replay): leave, forward defence, back-foot defence, straight drive, cover drive, on drive, flick, back cut, forward cut, late cut, pull, hook. Exam (after all 12 gold at Beginner): 6 balls from random lessons, pass 5 of 6.

**Stages:** Learn (shot card + ghost demo of drag and timing; awards bronze) → Practise (6 ideal balls, coach feedback per ball: detected shot vs intended, timing ms, middle/edge, face angle and direction, feet, one tip; silver) → Master (8 of the last 10 correct; gold). A ball is correct when the shot cell is the intended one, the foot is right, it is middled (`SWEET`), it goes in the shot's direction window and is not out. Blocks: bat on ball and exit < 8 m/s (timing not graded, the sim's block is deliberately forgiving). Leave: leave gesture, not hit, not bowled/LBW. Stars per tier in `localStorage.ss_tutorial`; the tutorial defaults to Beginner and the tier chips (Intermediate/Advanced/Elite) set both the assist and the input help for extra stars.

**Delivery spec** (bowling machine: no swing, no seam; bowled exactly via `C.netsPick`). Length = metres from the batter's stumps where it pitches. Arrival measured headlessly 1 m in front of the stumps (`src/tutorial.test.js`).

| Lesson | Ball | Line at stumps | Length | Pace | Arrives at the batter (x, height) |
|---|---|---|---|---|---|
| Leave (a) | good length outside off | +0.40 m | 6.0 m | 125 km/h | 0.41 m off, 0.47 m |
| Leave (b) | back of a length at the stumps, over them | +0.04 m | 9.5 m | 145 km/h | 0.07 m, 0.85 m (0.92 m at stumps > 0.72 m stumps) |
| Forward defence | full on the stumps | +0.02 | 3.6 | 120 | 0.05, 0.26 |
| Back-foot defence | back of a length at the stumps | +0.03 | 7.5 | 130 | 0.06, 0.60 |
| Straight drive | full on middle | 0.00 | 3.0 | 115 | 0.03, 0.21 |
| Cover drive | full, a fraction outside off | +0.18 | 3.2 | 115 | 0.20, 0.23 |
| On drive | full, middle and leg | −0.06 | 3.0 | 115 | −0.03, 0.21 |
| Flick | full on the pads (just outside leg stump) | −0.14 | 3.2 | 115 | −0.10, 0.23 |
| Back cut | short and wide outside off | +0.50 | 10.3 | 130 | 0.50, 0.94 |
| Forward cut | fullish, wide outside off | +0.50 | 5.0 | 120 | 0.50, 0.39 |
| Late cut | short and wide, a bit fuller and quicker | +0.50 | 10.0 | 145 | 0.50, 0.93 |
| Pull | short, hip / waist high | +0.02 | 10.0 | 145 | 0.05, 0.93 |
| Hook | short and rising, shoulder high | +0.02 | 12.0 | 150 | 0.05, 1.36 |

Mastery balls vary line ±3 cm, length ±0.3 m, pace ±4 km/h around these (seeded). Note: the sim bottom-edges the back and late cut when the ball is below ~0.85 m at the batter (machine bounce), so both cut balls are bowled shorter than a classic 8 m cut length.

**Tests:** `src/tutorial.test.js` (in build.sh): every spec bowled exactly and arriving in its box; scripted ideal input masters every lesson at Beginner and Elite; a combined bad input and each single fault (60 ms late, wrong drag direction, wrong foot) fails. Results: `shots/tutorial/mastery_table.json`.
Flick help (v23, `shotinput.js`): at Beginner (12°) and Intermediate (6°) a front-foot leg-side drag that would read as a pull just past the ~−72° border is kept as a flick (re-aimed to −68°); none at Advanced/Elite. Coach tip when a flick still becomes a pull: "Keep it in front of square". Auto-bowl: the next lesson ball comes 1.5 s after the feedback, with a Pause auto-bowl button.
