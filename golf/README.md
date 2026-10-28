# Scout Golf v2 (swipe golf)

v2 replaces draw-a-path with swipe golf: pick a strike point on the ball, swipe to aim and set power, then putt with a pull back. Physics: golf/flight.js. Input: golf/input.js. See SIXES-NOTES.md. Tests: node golf/test.js; playthrough: node --experimental-websocket golf/playtest.mjs. The notes below the line are from v1 and can be out of date.

---

# Scout Golf

Draw the line, Scout plays it. A daily round of 3 holes from a pool of 10, plus practice on any hole.

## Run
- Serve the repo root (any static server), open `/golf/`. Tests: `node golf/test.js` (engine, rules, replay, solver) and
  `node --experimental-websocket golf/playtest.mjs` (a headless browser plays the daily, then a challenge link; screenshots to $SHOTS).
- URL options: `?hole=<id>` practice one hole, `&day=YYYY-MM-DD` that day's sky and wind, `?play` start the daily, `?fast` 8x ball replay,
  `#c=...` a challenge link, `?hole=custom` the hole from editor.html.

## How to play
1. Put a finger on the ball (the pulsing ring) and draw the path to the cup. Lift to hit.
2. Speed is power: the launch speed comes from the line length and how fast you drew it. The ball follows the line, then rolls on with its momentum.
3. Each hole has a fixed amount of ink. The meter shows what the line will use. Out of ink means you pick up (scored at the cap).
4. Chip lifts the first part of the line (75%, up to 16 m) over sand, water and walls. It costs 1.5x ink, and the wind moves it.
5. Surfaces: green fast, fairway normal, rough slow, sand very slow. Water: +1 stroke and play again from the same spot. Rails bounce.
6. Score: strokes, then ink as the tiebreak. Cap is par + 4.

## Files
| File | What |
|---|---|
| `../line/engine.js` | MMLine: the shared, render-free 240 Hz line engine (TUNE holds every physics knob). Football can reuse it. |
| `holes.js` | The 10 holes (data only). |
| `rules.js` | Round, practice, record from the log, the challenge link. Shared by the page and the server replay. |
| `solver.js` | A beam-search bot: proves each hole is solvable within par, and drives tests. |
| `game.js`, `index.html`, `config.js` | The page: input, HUD, menus (core UI), flow. |
| `render3d.js`, `presets.js` | The A2 scene in three.js (sky and weather from the seed), Scout and Pip. |
| `editor.html` | Minimal hole editor: drag the tee and cup, add rails and trees, check par with the solver, play it. |
| `test.js`, `playtest.mjs`, `solutions.json` | Tests and the recorded solutions. |
