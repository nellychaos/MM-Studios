# Scout Smash: greybox tennis prototype

A physics and mechanics test for Scout Smash, the tennis game in the Scout family (Scout Sixes is the cricket game). Plain JS, no build step, no dependencies.

## Run it

```
python3 -m http.server 8765 --directory .
```

Open http://localhost:8765/ for the game and http://localhost:8765/lab.html for the Rally Lab. URL flags: `?play` skips the menu, `?demo` lets a perfect-timing bot play as Scout, `?debug` opens the debug panel.

Tests: `node test.js` (41 checks: physics, shot model, rules, scoring, AI, determinism, balance). Balance sweep: `node tools/balance.js 25 clay` (a 25 ms timing-noise bot against every opponent on one surface).

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Move | Assist runs you to the ball | WASD. With Assist: W takes it early, S drops back, A/D run around it |
| Groundstroke | Drag: direction = aim, length = pace, release = swing | Hold J drive, K slice, L lob, U drop, I flat. Release to swing. Hold time = pace. Arrow keys aim |
| Shot shape | Shift = slice, flick up at the end = lob, Alt = flat, tiny tap = drop | (keys above) |
| Serve | Click to toss, then drag and release near the top. Left/right = wide or T. Shift = slice, flick up = kick | Space to toss, then hold J flat / K slice / L kick and release |
| Other | | C camera, G debug, Z slow-mo, Esc menu |

Timing is the core skill: release early and the ball is pulled across your body, release late and it is pushed the other way. The timing ring (Beginner and Intermediate guides) closes onto the ball and turns green at the moment to release.

## Files

| File | What it holds |
|---|---|
| `config.js` | All tuning: court, ball, surfaces, racquets, hitting, serve, guides, opponents, formats |
| `physics.js` | Ball flight (drag, Magnus), bounce (COR + friction with grip), net, shot aiming solver. Pure, deterministic |
| `sim.js` | One point: serve, faults and lets, rally rules, movement assist, contact model (`shotModel`, `serveModel`), opponent AI, demo bot |
| `scoring.js` | Tennis scoring: deuce and advantage, tiebreaks, sets, break/set/match point calls |
| `game.js`, `index.html` | Canvas renderer (perspective, five cameras), input, HUD, match flow |
| `lab.js`, `lab.html` | Rally Lab: side view, top view with scatter, timing sweep, surface and racquet comparisons |
| `test.js`, `tools/balance.js` | Checks and the balance sweep |

## How the model works (short version)

- **Ball:** drag `kDrag = 0.0206 /m` (Cd 0.55) and Magnus lift `CL = S / (1 + 2S)`. A 180 km/h serve reaches the box in 0.43 s and keeps 70% of its speed.
- **Bounce:** vertical COR per surface, then sliding friction that can grip (hollow-sphere spin transfer). Grass: low COR, low friction, so slice skids. Clay: high COR, high friction, so topspin kicks up and the ball slows.
- **Contact:** the ball crosses the player's contact plane. Timing error turns the shot (3 rad/s, scaled by guides). Off-centre distance on the strings (lateral, height, timing) sets quality, pace loss and random scatter. Beyond the racquet head is a frame shot.
- **Aim:** the solver finds the launch angle that lands on the target with the chosen pace and spin. If that path hits the net, it takes the lowest angle that clears the net, so a hard flat ball at a short target goes long.
- **Racquets:** sweet spot from head size, power from head, mass, stiffness and balance, swing time from a swingweight proxy, spin from the string pattern, stability from mass.
- **AI:** each opponent plans an intercept, picks a shot by style and situation, and commits its contact plane to the plan. Its error grows with stretch, incoming pace, awkward height and time pressure.

## Known gaps (greybox)

- Surfaces change the ball correctly (see the Rally Lab), but rally length still varies only a little by surface in the balance sweep. The AI error model needs more surface pressure.
- Mouse drag mapping assumes the Broadcast or Follow camera.
- No change of ends, no doubles, no wind, no sound, no art. Scout is a capsule with ears.
- No leaderboard or daily mode yet. The sim is deterministic, so a server can replay a seed plus an input log to verify a score.
