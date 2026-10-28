# Scout Golf v3 design (true scale courses)

Status: step 1, design and greybox. Not deployed. The prototype is at http://localhost:8799/golf-v3/ (folder golf-v3/). Version 2 (golf/) is not changed.

## Pitch
Real golf holes in your pocket. A daily round of 3 holes (a par 3, a par 4, a par 5) at real size. You pick a club, choose where to strike the ball, and swipe. The camera stands behind you, follows the ball through the air, shows where it lands, and drops low on the green to read the slope. One round takes about 3 minutes, and everyone plays the same holes and the same wind that day.

## 1. Scale and pace
| Hole | Length | Normal shots | Time |
|---|---|---|---|
| Par 3 | 120 to 180 m | tee shot, 1 chip or 0, 1 to 2 putts | about 45 s |
| Par 4 | 250 to 380 m | drive, approach, 1 to 2 putts | about 60 s |
| Par 5 | 420 to 500 m | drive, second, wedge, putts | about 75 s |
- A daily round is 3 holes: par 3, par 4, par 5 (par 12). About 10 to 13 shots.
- Each shot is about 6 to 9 s: 2 s aim, 4 s flight with the follow cam, 1 s reveal. The flight plays at 1.35 times real speed. Step 2 adds tap to skip a flight.
- A hole stops at par plus 4 (pick up), so a bad hole does not take long.
- The hole overview is 4.5 s and you can skip it.

## 2. Terrain
- Each hole is an analytic heightfield h(x, y) in metres: soft rolling ground, a raised tee box, banks that rise at the edge of the hole corridor.
- Surfaces come from shapes: fairway (a polyline with a width), green and fringe (ellipses), bunkers (sunk ellipses with a lip), water (ponds below the ground level), rough (everything else).
- Greens have a tilt plus one or two bumps, so every green has a clear read. The slope is 1 to 2.5 percent.
- Trees are placed from a seed outside the fairway. Each tree is a cylinder that stops the ball.
- Out of bounds is a rectangle per hole: 1 stroke penalty, play again from the last spot. Water: 1 stroke penalty, drop at the point where the ball crossed into the hazard.
- Each surface has its own bounce, roll and friction (green, fringe, tee, fairway, rough, sand). The values are in golf-v3/sim.js.
- The data stays small (one short spec for each hole), so a daily seed can make holes later, and the replay check on the server can run the same code.

## 3. Clubs
- Seven clubs plus the putter: Driver 205 m, 3 wood 185, 5 iron 160, 7 iron 140, 9 iron 115, PW 92, SW 65 (full stock carry in still air).
- The game suggests the club for the distance and lie. The ‹ › buttons let you change it. The label says "Suggested" or "Your pick".
- Power is the swipe length. Full power gives the club's full carry. Short swipes give less (power curve p^0.62 on the launch speed), so a half swipe with a wedge is a chip.
- If the club cannot reach the pin, the aim point goes to the fairway at the club's carry. You turn the swipe left or right (up to 40 degrees) to aim somewhere else.
- The putter uses the pull back from v2. Its power maps to how far the ball rolls on a flat green, and its range grows with the distance to the cup (6 to 30 m), so short putts get fine control.

## 4. Strike point, wind and lie at this scale
- The v2 strike pad stays the same and has a larger effect at this scale:
  - Under the ball: a higher launch, more backspin and less roll. Use it to stop on the green or to go over trees.
  - Over the ball: a low punch that stays under the wind and runs out.
  - Left or right: draw or fade. The curve is 10 to 20 m with a long club, so you can play around the dogleg corner.
- Wind: one wind per hole, 0 to 6 m/s. It is stronger higher up, so high shots move more. Into the wind, a 7 iron loses about one club. A crosswind moves a long shot 5 to 15 m. The preview line does not show the wind, so you must allow for it.
- Lie: rough gives 85 percent power and less spin (the ball does not stop). Sand gives 70 percent power and a higher launch. Fringe and green suggest the putter or a short chip.
- Rushed swipes (less than 140 ms) get a "Rushed" warning. Recommendation: add a small random spread for rushed swipes.

## 5. Camera system
One camera rig. Each mode gives a wanted eye point and a look point. Each frame, the camera moves part of the way to them (exponential ease), so all mode changes are smooth and no cut is necessary.
| Mode | When | Position |
|---|---|---|
| Overview | start of the hole | high plan view of the whole hole, then a flyover from the green back to the tee |
| Aim | each full shot | 6.5 m behind the ball, 2.3 m high, looking along the aim line |
| Flight | after the strike | chase cam 16 m behind the ball, a little lower than the ball |
| Landing | ball comes down | to the side of the landing spot, looking at the ball as it bounces and rolls |
| Putt | on the green | low behind the ball, looking at the cup, with the slope arrows on |
- The field of view is wider in portrait (62 degrees) than in landscape (46 degrees).
- The ball and the flag get bigger with distance from the camera, so you can always see them.
- The aim line shows the carry with no wind, with a ring at the landing spot.
- To add in step 2: pinch or drag to look around in the aim mode, a top down map button, and a camera that stays to look at the green when the ball stops near it.

## 6. Fast and social
- Same daily holes, wind and pin for everybody (seed from the date), the same as v2.
- 3 holes in about 3 minutes. Score to par, with shot tracers shared as ghost lines.
- The share card shows the 3 hole shapes with your tracers drawn on them.
- A challenge link replays a friend's round with their ghost ball.

## 7. What we keep from v2 and what we rebuild
Keep:
- Input: strikePad and swipe from golf/input.js (no change; v3 loads the same file).
- Flight model: the same idea (drag, lift from spin, side force, wind). sim.js is a version at true scale with clubs and surfaces.
- Audio: golf/audio.js (music, ambience, sound effects) can be used as it is.
- UI parts: the HUD, the strike pad, the feedback text, the end card, the How to play panel.
- Daily seed, results, the replay check on the server (it must run the v3 sim), share and challenge.
Rebuild:
- Holes and terrain (heightfield, surfaces, trees, hazards).
- The camera rig.
- The renderer scale: a 2 m terrain mesh with vertex colours, fog, a horizon ring, instanced trees. Step 2 needs level of detail for trees and terrain (far trees as cards), shadows only near the ball, and a test on low phones.
- Art: the A2 style at large scale. Mown stripes, a soft fog colour that matches the sky, low hills on the horizon, and a few large shapes in place of a lot of detail.
- The editor and the solver, which must now use clubs and terrain.

## 8. Open questions for Nelson
1. Round format: 3 holes (par 3, 4, 5) each day, or 3 holes plus an optional 9 hole weekend round?
2. Clubs: is an auto club with an override correct, or do you want no club choice (power only)?
3. Wind: show the number and the arrow only (current), or also show a "plays like" distance?
4. Fixed real courses that we design by hand, or holes made from the daily seed?
5. Art: realistic grass and trees, or the A2 low poly look at large scale (current greybox)?
6. Penalties: is a pick up at par plus 4 correct?

## Step 2 decisions and build (2026-10-26)

Decisions from Nelson:
- Daily round: 3 holes (par 3, par 4, par 5), picked by the date seed from a pool of 9. Weekend 9 plays the full pool.
- The game suggests a club. The player can change it.
- Wind: an arrow and mph only. No plays-like distance.
- Courses are hand-made. Holes are tight and technical. Elevation is moderate and believable (no cliffs, no fantasy features). Realistic versus fantastical is parked; the `lift` list in each hole spec (plane, mound, plateau, ridge, swale) is the place to add bigger landforms later.
- Art: A2 at true scale, with fog, horizon hills and a sky preset by seed.
- Pick up at par plus 4.

Files (golf-v3/): sim.js (flight, roll and lies), holes.js (9 hole specs, height and surface), rules.js (round, wind gusts, strokes, penalties, challenge links), solver.js (test player), world.js (renderer), game.js and index.html (the game), editor.html (hole editor with solver), test.js and playtest.mjs (tests), shots.mjs (screenshots). Server replay: api/_lib/replay/golf3.js.

Surfaces (each has its own physics and lie effect): tee, fairway (mown stripes), first cut, rough, deep fescue, fringe, green (fast, medium or slow, with grain), fairway bunker, greenside pot bunker, waste area, cart path, water (penalty and drop), OB (penalty, replay from the same spot).
