# Scout Golf v3 clubs and strike model (v3h)

## The bag
Launch numbers are TrackMan LPGA Tour averages, used as a stand-in for a good amateur (around a 5 handicap man).
The GW, SW and LW rows are extrapolated. Distances are in metres, speeds in mph.
"Sim" columns are what `node golf-v3/test.js` measures for a flush strike in still air on a flat fairway.

| Club | Loft | Lie | Length | Club speed | AoA | Ball speed | Smash | Launch | Spin rpm | Apex table/sim | Descent table/sim | Carry table/sim | Total (sim) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Driver | 10.5 | 58 | 45.5" | 94 | +3.0 | 140 | 1.49 | 13.2 | 2611 | 23 / 23.5 | 37 / 36 | 199 / 199 | 218 |
| 3 wood | 15 | 58.5 | 43" | 90 | -0.9 | 132 | 1.47 | 11.2 | 2704 | 21 / 21.6 | 39 / 38 | 178 / 178 | 193 |
| 5 wood | 18 | 59 | 42" | 88 | -1.8 | 128 | 1.45 | 12.1 | 4501 | 24 / 24.4 | 43 / 43 | 169 / 169 | 181 |
| 4 iron | 21 | 61 | 38.75" | 80 | -1.7 | 116 | 1.45 | 14.3 | 4801 | 22 / 22.5 | 43 / 41 | 155 / 155 | 167 |
| 5 iron | 24 | 61.5 | 38.25" | 79 | -1.9 | 112 | 1.42 | 14.8 | 5081 | 21 / 22.0 | 45 / 42 | 147 / 147 | 158 |
| 6 iron | 27 | 62 | 37.75" | 78 | -2.3 | 109 | 1.40 | 17.1 | 5943 | 23 / 23.7 | 46 / 44 | 139 / 139 | 149 |
| 7 iron | 31 | 62.5 | 37.25" | 76 | -2.3 | 104 | 1.37 | 19.0 | 6699 | 24 / 24.2 | 47 / 46 | 129 / 129 | 138 |
| 8 iron | 35 | 63 | 36.75" | 74 | -3.1 | 100 | 1.35 | 20.8 | 7494 | 23 / 23.1 | 47 / 47 | 119 / 119 | 127 |
| 9 iron | 40 | 63.5 | 36.25" | 72 | -3.1 | 93 | 1.29 | 23.9 | 7589 | 24 / 23.8 | 47 / 48 | 109 / 109 | 116 |
| PW | 45 | 64 | 35.75" | 70 | -2.8 | 86 | 1.23 | 25.7 | 8403 | 21 / 21.0 | 48 / 47 | 98 / 98 | 105 |
| GW* | 50 | 64 | 35.5" | 68 | -3.0 | 80 | 1.18 | 28 | 9000 | 20 / 20.2 | 49 / 48 | 88 / 88 | 94 |
| SW* | 56 | 64 | 35.25" | 66 | -3.5 | 72 | 1.09 | 31 | 9500 | 18 / 18.3 | 50 / 48 | 76 / 76 | 81 |
| LW* | 60 | 64 | 35" | 63 | -4.0 | 64 | 1.02 | 34 | 9800 | 16 / 16.2 | 51 / 49 | 63 / 63 | 67 |
| Putter | 3 | 70 | 34" | | | | | | | | | | |

\* extrapolated. Every carry and apex is within 5% of the table. Descent angles run 0-3° shallow, the worst being the 5 iron at 42 vs 45. The test allows 10% on descent.

## Flight
- Drag acceleration is -k·Cd·|v|·v, where k = ρA/2m = 0.01909 and the ball radius is 21.34 mm.
- The spin ratio is S = rω/|v|.
  - Cd = 0.216 + 0.189·S + 0.196·max(0, 1 - v/50)
  - Cl = 3.05·S / (1 + 6.47·S)
  - Spin decays by 9%/s.
- Lift is perpendicular to the velocity and the tilted spin axis, so a tilted axis curves the ball.
- Wind is applied as the air's velocity relative to the ball.
- Each club has drag and lift trims (kd and kl, 0.87-1.17). They absorb what a single global fit can't, such as the low-spin 3W row.
- Everything stays deterministic: + - * / sqrt, polynomial sin/cos/atan and a 120 Hz step.

## Strike (sim.js `strike`)
1. **Power.** Each club has a 21-point speed table built at load, so a flush strike at pullback fraction p carries p × the table carry, within 2%. The sweet-spot tick bisects on that same flush shot.
2. **Path and face.**
   - Club path = the gesture path × 0.3, clamped to ±12°, plus scatter.
   - Face-to-path = strike shape sx × 0.45°, plus scatter.
   - Scatter grows as the swing quality q falls.
3. **Impact point.** The miss on the face (mm) is pseudo-normal with σ = 3 + 13·(1−q). Fighting the swing pushes it toward the toe. The pad's high/low pushes it up or down.
4. **D-plane.**
   - Start direction = 0.8 face + 0.2 path for irons, and 0.85/0.15 for woods.
   - Spin axis tilt = atan(face-to-path / spin loft).
   - Gear effect: a toe hit adds draw tilt (woods 0.8°/mm, irons 0.15°/mm).
5. **Loft and spin.**
   - Dynamic loft is set so a flush strike reproduces the table launch, using launch ≈ 0.85·dynamic loft + 0.15·AoA.
   - Pad sy adds ±6° of dynamic loft.
   - A high strike adds launch through vertical gear and lowers spin.
   - Spin scales with spin loft and club speed.
6. **Smash loss.** Smash falls with off-centre distance: about 13% at 15 mm toe and more for high or low strikes.
7. **Mishits** are drawn from q and the lie, deterministically.
   - Fat: 0.62-0.82 smash. Probability 0.35·(1−q), plus 12% in sand and 4% in rough.
   - Thin: low launch, 60% spin. Probability 0.3·(1−q).
   - Top: 0.55 smash, about 2° launch. Only when q < 0.5.
   - Shank: about 30-40° right, half smash. Irons only, q < 0.4.
8. **Lies.** The lie's `pow` scales club speed and its `spin` scales rpm. Rough at 0.45 spin plus 1° launch makes a flyer. Sand adds loft and fat chances.

Run `node golf-v3/test.js --quick` to print the sweep and the dispersion numbers. Add ?dev=1 to the game URL to get a launch-monitor readout after each shot.

## Known gaps / next pass
- Descent angles are 1-3° shallow on the long irons. The fix is a Reynolds-dependent Cd or per-club spin decay.
- Attack angle doesn't come from the gesture yet. Pad sy is the only lever for under/over.
- Slopes act only through the swing's loft and path. The ball-above or below-feet lie angle and the face's effective loft aren't modelled yet.
- The mishit chance is the same 13% at q 0.8 for every club. Long irons should be harder than wedges.
- Putter strike: no impact or face model yet.
- Total distance depends on the existing bounce/roll code, which has no club-dependent check-up besides spin.

## v3i model pass

**Flight.** Each club row has its own aero trims: `kd` (drag), `kl` (lift) and `kw` (spin decay). Spin is now normalised to the club's own speed table (`spd[20]`). With a flush strike in still air, the sweep gives these numbers (sim / table):

| Club | Carry m | Apex m | Land ° |
|---|---|---|---|
| D | 199 | 23.5/23 | 36.5/37 |
| 3W | 178 | 21.4/21 | 38.3/39 |
| 5W | 169 | 24.2/24 | 42.8/43 |
| 4i | 155 | 22.5/22 | 41.8/43 |
| 5i | 147 | 21.7/21 | 42.3/45 (the table row's apex and descent conflict) |
| 6i | 139 | 23.3/23 | 44.6/46 |
| 7i | 129 | 24.3/24 | 46.6/47 |
| 8i | 119 | 22.9/23 | 46.9/47 |
| 9i | 109 | 23.7/24 | 48.4/47 |
| PW | 98 | 21.1/21 | 47.7/48 |
| GW | 88 | 20.0/20 | 48.6/49 |
| SW | 79 | 18.3/18 | 49.1/50 |
| LW | 68 | 17.1/17 | 50.4/51 |

**Strike.**
- Each club has a difficulty factor `dif`, running from 0.9 for the wedges to 1.35 for the 4i: `bad = min(1, (1-q)·dif)`. At q .75 the mishit rate is 23% with a 4i and 16% with a PW.
- Attack angle comes from the gesture path (path·.12, up to ±4°). A mishit adds up to 3° more steep, and an upward strike adds lift.
- Ball above or below the feet changes the face: `-atan(side·sin(dl))`.

**Putter.**
- Face error σ = .35° + 2.5°·bad. Pace σ = 1.2% + 4%·bad.
- Off-centre strikes lose speed (gear loss of .0007·ix²).
- Start direction is 90% face, 10% path. The push gesture sends path and wobble, which are replayed and validated.
- From 5.9 m: a smooth stroke gives ±0.02 m side and ±0.09 m pace; a shaky stroke gives ±0.10 m side and ±0.28 m pace.

**Landing (Penner-style).**
- Each surface has a restitution `cr`, a friction `fr` and a softness `soft`. Softness controls how far the crater tilts.
- The friction impulse is capped by 2/7 of the slip. Roll speed is (5v−2Rω)/7; if that is negative, the ball spins back.
- Typical flush roll on the green: 4i 15 m, 5i 12 m, 6i 5 m (checks), 7i 1 m, 8i −0.4 m, GW −1.3 m, SW −1.7 m, LW −1.9 m.

**Flagstick.** The pin is 1.27 cm radius and 2.13 m tall. The hit test sweeps the whole step, so a fast ball cannot pass through it.
- In flight: the ball reflects and keeps 55% of its speed.
- Rolling over 0.9 m/s: the ball is cut to 25% of its speed.
- Feedback shows "off the pin".

**Water.** The logical hazard is the drawn mesh outline plus 0.6 m (`WPAD`).

## v3n pass

**Long-iron descent.** The long-iron trims were retuned. Carry stays pinned by the speed table.

| Club | kd / kl | Land ° (sim / table) | Apex m (sim / table) |
|---|---|---|---|
| 4i | 1.09 / .89 | 43.1 / 43 | 22.9 / 22 |
| 5i | 1.15 / .85 | 43.5 / 45 | 21.9 / 21 |
| 6i | 1.10 / .88 | 46.0 / 46 | 23.7 / 23 |

- The 5i's table row is inconsistent (a 21 m apex with a 45° descent), so it is held to the 5% apex limit.
- Ball speed now runs a little hot on the long irons (124/124/116 mph against a table of 116/112/109).

**Flagstick.**
- In flight, the pin returns e .3 of the normal speed and keeps .7 of the glancing speed.
- On the green, a putt under 1.5 m/s is deadened (e .1, glancing .3) and usually drops. A firmer one rattles out (e .35, glancing .85).
- In a 60 m wedge sweep, the share of pin hits that hole out fell from 8% to 3%; a dead-centre hit drops 10% of the time, down from 22%. Median leave after a pin hit is 3.9 m.

**Club character.** These are gesture features in the browser and go into the logged `wob`, so the replay is unchanged.
- **Woods:** a jerky takeaway costs up to 12 wob. This is measured as the variation in backswing speed, with a CV over .6 penalised.
- **Irons:** a back-to-down tempo between 2:1 and 4.5:1 earns 4 wob. Snatching it (under 1.2:1) costs 6.
- **Wedges:** a flick has to accelerate through. An end speed under 60% of the peak costs up to 25 wob.

## v3o
- Wedge flick and putt push: p = (v/vFull)^FEXP (flick 1.4, push 1.2), giving more control at the short end. Per-wedge vFull: PW .016, GW .017, SW .018, LW .021 px/ms (LW was .012, which made it overhit). Putts read a 120 ms speed window and their aim is halved. A push counts from p ≥ 6.
- Putting aids: a "X m long/short · Y m left/right" readout and a dashed blue ghost tick for the last putt's pace on the same hole. There is no aim line.
- Long irons: 4i kd 1.04/kl .92, 5i 1.03/.94, 6i 1.02/.97. Ball speed is now 121/116/111 mph (table: 116/112/109). Descent is 42/42/45°.
- Lies (seeded by ball position, so the replay agrees): flier (rough 35%, semi 15%; not wedges): rpm ×.55, la +1, smash ×1.02. Plugged (bunker 15%, pot 30%): smash ×.72, rpm ×.35, la −3.
- Punch (iron with sy ≤ −6): la −3, rpm ×.8, smash ×.97.
- Wind at 10 mph: 7i −6.8% / +4.1% (matches TrackMan). Driver −3.5% / +2.3% (too weak). Crosswind drift ~25% high. The profile is unchanged.
- Pools: a single versioned pool of all 27 holes from day one (pre-launch). The weekend round picks 3 of each par, favouring a home course. Harness: game id swing in core/games.js. Only today's Daily Round is ranked; it is submitted via MMStudios.serverStore with the stroke log for the replay check.
- Easing: wob ×.7 for players with fewer than 2 rounds and ×.85 for fewer than 5.

## Touch speed (Oct 2026)
Flick and push pace come from `strokeSpeed()` in swing.js: samples are cleaned (out-of-order times dropped, single-sample spikes
removed against the line through their neighbours, the hold before release trimmed), then the best displacement/time over a
70 ms (flick) or 100 ms (push) window is blended with the stroke average. game.js records every coalesced pointer sample with its own
`timeStamp`. Previously only the last ~70 ms of handler-stamped points counted, so how you ended the stroke (lift while moving vs. ease
off) decided between full power and a tap. Flicks and pushes are refused only below p 6 (swings still need 20).

## Club sets (v3r)

Clubs are data. `sim.js` `SETS[id]` holds each set: `name`, `rarity` (common, rare, epic, legendary), `look` (finish per head family: wood, hybrid, iron, wedge, putter, plus shaft, grip, and `longIron`: whether the 4 is a hybrid or an iron) and `mods`. Head shapes (sizes, sweet spot, hosel, lie, loft, shaft lean, posture) come from the club table and `scout.js` `clubSpec`; the set only changes the finish and the iron/putter style (`kind`: cavity, blade, wedge, mallet).

Mods are a small, bounded layer on the TrackMan baseline (`MOD_BOUNDS`, clamped by `modsFor`):

| mod | bounds | effect |
|---|---|---|
| forg | -0.15 to 0.35 | forgiveness: shrinks off-centre scatter, the smash loss off the sweet spot and mishit odds |
| work | 0 to 0.3 | workability: more curve from the same path/shape input |
| spin | -0.06 to 0.06 | backspin x (1 + spin) |
| dist | 0 to 0.03 | ball speed x (1 + dist): 3% at most |
| feel | 0 to 1 | visual/audio only |

The putter stroke is not affected by mods yet.

The set id is logged on every stroke (`e.set`; challenge links carry it when not starter). `rules.stroke` passes it to `sim.shoot`, so the server replay (api/_lib/replay/swing.js, which rejects unknown ids) resolves the same mods. Starter mods are all zero, so starter strokes are bit-identical to before.

Sets now: `starter` (default), `tour-blade` (rare: chrome muscle-backs, black PVD wedges, carbon woods, blade putter; forg -0.1, work 0.25, spin 0.04) and `gold-forged` (legendary: forged gold; forg 0.25, dist 0.03, spin -0.02, work 0.1). Try them with `?set=tour-blade` or `?set=gold-forged` (dev flag).

To add a set: add an entry to `SETS` in sim.js with a lower-case dashed id, a name, a rarity, a full `look` (copy starter's and change colours, metal, rough, kinds) and `mods` within the bounds. Nothing else is needed: the club models, the beauty card, the log and the server replay all read it from there. Add the id to the bounds test in test.js if it needs special checks.

## Strike audit against TrackMan (v3r)

- Start line: the face share now falls with loft (0.88 - 0.003 x loft: driver 85%, 7 iron 79%, lob wedge 70%; TrackMan is about 85% for driver and 75% for irons). It used to be a flat 85% for woods and 80% for irons.
- Gear effect: a toe strike used to start the ball left. It now starts right (the face twists open) and draws back with the toe-draw axis tilt. Heel strikes are the mirror image.
- Kept: dynamic loft and attack angle per club (launch = 0.85 x dynamic loft + 0.15 x attack angle), the D-plane spin axis atan(face-to-path / spin loft), vertical gear (high on the face: more launch, less spin) and smash per club from the table (driver 1.49, 7 iron 1.37, wedges 1.1 to 1.23) with a quadratic off-centre loss.

## v7 clubs pass (2026-12-02)

**Club vs lie fit** (`sim.js` FIT / `clubFit`, versioned: `rules.js` `clubsV`, `CLUBS_FROM = '2026-12-07'`). Ranked Dailies and Weekends
before CLUBS_FROM play version 1 (no fit), so every replay and the lie/drop goldens are unchanged; Free play and the Range play version 2.
Each entry is `[pow, dif, fat]`: club speed kept on top of the surface's own `pow`, a multiplier on the club's strike difficulty, and an added fat chance.
- Driver: a tee club. Off the deck 94% and 1.5x as hard; from the rough 86% and 1.8x (+10% fat); from a bunker 78% and 2x (+20% fat).
- 3 wood chokes in the rough (90%) and sand (82%); the 5 wood's shallow sole is the long club out of the rough (96%).
- Sand and lob wedges: bounce glides through sand, 110% / 106% speed kept in a bunker (115% / 110% in a pot) and less fat; SW/LW are steadier in the rough.
- Flush full carries (`node tools/swing/clubs-diag.js`): from a bunker D 88, 3W 85, 5W 100, 4i 106 m; from the rough D 100, 3W 93, 5W 111 m.

**Auto club** (`SIM.pick`, used by game.js; `SIM.suggest` stays as it was for rules.js's bad-club fallback). The shortest club whose full,
flush carry in these conditions covers 97% of the plays-like distance. Carries come from this sim on flat ground (cached): the lie, the lie
kind (flier, buried, plugged ...), the fit, and at the assisted levels the wind along the shot and the elevation (`playsLike`, now on every
course, not only the relief ones). Pro and Elite get the lie only. Never the driver off the deck; no D/3W from the rough, no wood from sand
when a shorter club reaches; the sand wedge for a bunker shot of 45 m or less.

**HUD.** The carry under the club is what it really carries here (lie, kind, fit; wind and slope at the assisted levels) and says `auto`
when the game picked it. A note line says why a club is weak from this lie (⚠ Driver off the deck, ⚠ 3 wood from the rough: 90% power),
when one is built for it (✓ Sand wedge: built for sand), a flier, and the auto pick when the player overrode it. Keyboard: Q / ← shorter,
E / → longer, A back to the auto club; tapping the club name also goes back to auto.
