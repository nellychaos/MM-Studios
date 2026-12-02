# Scout Swing ball, version 2 (bounce and roll)

Nelson (2026-12-02): "the ball has felt like it's skipping or over-rolling a lot on some courses."

The code is in `sim.js` (`penCR`, `SETTLE`, `SLOPE_K`, `FW_DIE`, and `shoot`/`roll` through `o.ballV`) and in `rules.js` (`BALL_FROM`, `ballV`). The tests are the `v11 ball` block in `test.js`.

## What was wrong (version 1)

1. **Pop-up skips on every landing.** The landing restitution was the surface `cr` times `1 - vn/60`, so a full-speed landing kept about 75% of `cr`. Penner's turf measurements show restitution falling to about 0.12 at 20 m/s and above. Version 1 was about 1.6 to 1.9 times too bouncy at iron and driver speeds. On flat ground, the second hop was:
   - PW into a green: 0.71 m
   - 7i into a green: 0.96 m
   - PW on a fairway: 0.98 m
   - drive on a fairway: 2.4 m

   The crater tilt (Penner) then turned some of the forward speed into height, which made it worse.
2. **Micro-hops.** A bounce became a roll only when the restitution part of the rebound was under 1.1 m/s. That test left out the upward part of the forward (tangential) speed. So 7i, PW and SW shots on a fairway made a third hop of 10 to 15 cm (3 landings) before they rolled.
3. **Runaway downhill rolls off the green.** The roll used 0.9 g times the slope. A rolling ball feels 5/7 g (0.714 g), so the downhill pull was about 26% too strong. On the steep real-world and relief fairways and fringes this matters: Augusta has 33 to 37% of its fairway area over 6%, and Arvenwald has 64%. Examples: an Alpine SW pitch ran 31 m, and Augusta pitches ran 13 m.
4. **Fairway release.** The green (0.62) and the fringe (0.75) took the first skid out of a landing ball. The fairway did not. A drive released 30 m on a flat fairway (35 m on links-firm Saltmarsh), against about 25 m for the LPGA TrackMan table the clubs are built on.

## Version 2

| Change | Version 1 | Version 2 |
|---|---|---|
| Landing restitution | `cr` x (1 - vn/60) | `cr` x Penner e(v) / 0.26 (e = .51 - .0375 v + .000903 v^2 up to 20 m/s, then .12). A green (cr .26) is Penner's green, and a cart path is still about twice as lively |
| Bounce to roll | normal rebound < 1.1 m/s | also when the real rebound speed off the ground is < 2 m/s (a hop under about 20 cm) |
| Slope pull, off the green | 0.9 g | 5/7 g |
| Slope pull, on the green | 0.9 g | 0.9 g (unchanged: stimp, break, the pin-hold rule and every putt are as before) |
| Fairway first skid | none | x 0.85 (links `firm` still runs further) |

## Numbers (flat ground, still air, flush)

| Shot | Version 1 | Version 2 |
|---|---|---|
| Drive, fairway | hops 2.42 m then 0.44 m, 30.0 m from first bounce to rest | hops 1.73 m then 0.29 m, 26.0 m |
| Drive, links-firm fairway | 35.0 m | 30.2 m |
| 7i, fairway | 3 landings (1.21 m, then 0.15 m), 6.5 m | 2 landings (0.69 m), 4.7 m |
| PW, fairway | 3 landings (0.98 m, then 0.11 m), 2.8 m | 2 landings (0.51 m), 2.0 m |
| 7i into a green | hop 0.96 m, 2.7 m | hop 0.58 m, 3.2 m |
| PW into a green | hop 0.71 m, 0.2 m | hop 0.38 m, 0.6 m |
| SW 43 m pitch onto a green | hop 0.64 m, 5.7 m | hop 0.36 m, 5.9 m |

The real-hole sweep is in the commit message. It covers 358 shots: D, 7i from 125 m, PW from 95 m, SW from 45 m and SW from 20 m on every live hole of the 8 courses. In that sweep:
- second hops over 0.5 m: 205 → 36
- shots with 3 or more landings: 22 → 16 (what is left is drives)
- Alpine SW from 45 m, longest run: 31.3 → 10.3 m
- Augusta back 9 drive, longest run: 36.3 → 27.0 m
- Augusta SW from 45 m, longest run: 13.4 → 9.6 m

## Versioning

The change alters ranked replays, so it is versioned by day like the lie (LIES.md) and the drops (DROPS.md):
- A ranked Daily or Weekend with a day key before `BALL_FROM` (2026-12-07, the first Monday after this shipped) plays ball version 1, bit for bit.
- Free play and the Range play version 2 at once.
- `rules.js stroke` passes `ballV` to every `SIM.shoot`, and so does the putting assist in `assisted`. The game's previews, `solver.js` and `tools/difficulty/swing.js` pass it too.
- A direct `SIM.shoot` with no `ballV` plays version 2.

If this ships later than 2026-12-06, move `BALL_FROM` to the first Monday after it ships.
