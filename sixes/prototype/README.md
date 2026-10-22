# Scout Sixes (published by MM Studios) — batting prototype
Open `index.html` directly, or `python3 -m http.server 8000` here and visit http://localhost:8000/.
- Hold & drag from anywhere: direction = bat face (where the ball goes), length = swing speed. Release = swing.
- Quick upward flick at release (or hold Shift) = lofted shot. Tap without dragging = dead bat.
- FRONT / BACK buttons (W/S) = footwork. ◀ shift / shift ▶ (A/D) = move across the crease.
- Back foot + aim wide of straight = horizontal bat (pull/hook to leg, cut/upper cut to off) — use vs short balls.
- Tells: RELEASE CAM shows seam tilt (pace: tilt = swing direction; "arm high" = short ball) or wrist spin arrow (off-break) vs upright seam (arm ball).
- [G] debug overlay, [Z] slow-mo, Space = next ball. `?demo` = perfect-timing bot.
- All tuning in `config.js`. Tests: `node test.js`.

## v0.3
- **Bowler** button (or keys 1-4): Beginner (bowling machine, default) → Intermediate (club medium) → Advanced (swing quick + off-spin) → Elite (express + leg-spin).
- Guides: predicted path, bounce, yellow contact box, timing ring (release when green). Auto by tier; **Guides ON** (U) forces them.
- Feedback after each ball: PERFECT/EARLY/LATE by ms, sweet/edge/miss with hint, face angle.
- `?` / H = how-to-bat panel. dbg / G = debug overlay (off by default).

## v0.4 (3D)
- 3D three-quarter camera (perspective projection on canvas, no dependencies, works on file://). **C** / Cam button cycles: 3/4 behind · high 3/4 · square leg · top-down. **L** toggles the ball height line.
- Ball shadow on the ground = height cue. Follow-cam pulls back after contact.
- Drag direction is relative to the camera (drag toward where you want the ball to go on the field).

## v0.4.1
- Scout rebuilt from the official silhouette (art/refs/scout-official-silhouette.png): floppy leaf ears (bob), round head, narrow neck, pear body + belly, short arms, feet, holding the bat.
- Portrait default camera pulled back; per-ball feedback moved to a top band.

## v0.5: Three.js renderer
- `index.html` is the 3D build, which loads the prebuilt `app3d.bundle.js` and works from file://. `index2d.html` is the old canvas renderer.
- Source is in `src/`: `anim.js` holds the poses, timeline and bat-from-sim logic; `scout.js` the rig, IK and ears; `app3d.js` the world, venues and pose viewer. Rebuild with `./build.sh`.
- Controls: **W/S** move weight forward/back, **A/D** move across the crease (analog, springs back when released). On touch, use the left-thumb pad. **V** cycles venues, **P** opens the pose viewer (**N** next shot, **[** next angle).
- Tests: `node test.js` for the sim (20 checks), plus the anim test in build.sh, which checks the bat sweet spot equals the sim contact point.

## v0.6
- Bat face and plane come from the sim (`Sim.faceDir`). In the pose viewer (P), the yellow arrow is the drawn face, the green arrow the sim face and the blue disc the swing plane.
- K switches between the **Classic** and **Flick** swing schemes (see design.md §3.2). `?scheme=flick` sets it from the URL.
- `node test.js` runs the sim tests (23). `./build.sh` rebuilds the bundle and runs the bat-vs-sim test (28 checks).
