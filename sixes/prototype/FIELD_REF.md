# Field settings reference (v25)

How Scout Sixes places the fielding side, and the sources used to sanity-check it. The data is in `config.js → fieldSets`, the
geometry in `sim.js → fieldLayout / fieldCheck / inCircle`, the debug map in `fieldmap.html`, the checks in `field.qa.cjs` (run by build.sh).

## Who is on the field
11 fielding players: the **bowler** (visual cast, runs in and follows through to the off side of the danger area, about 4.5 m down the
pitch), the **wicketkeeper** and **9 fielders**. The sim fields with the keeper + 9 (index 0 is always the keeper); the bowler backs up at
his end (`backersBowlerEnd`). Nets has no fielders. Right-handed batter only, bowling over the wicket.

## Geometry
- Sim axes: +x = off side for a right-hander, -y = toward the bowler, middle stumps at y = ±10, rope `boundaryR` = 60 m from the middle.
- A position is an angle and a distance **from the striker** (middle of the popping crease, y = 8.78): 0° = straight back past the
  bowler, +90° = square on the off side (point), -90° = square leg, ±180° = straight behind. This is how the position names work
  (angle word + distance word: silly / short / - / deep or long; Wikipedia, *Fielding (cricket)*).
- Deep positions are set **5 m inside the rope** along the striker's ray, so they scale with each venue's boundary (all three venues
  use 60 m today; a per-venue `boundaryR` would move them automatically).
- Slips are placed off the keeper: first slip 1.9 m wide and 0.5 m finer, each further slip ~1.8 m wider and ~0.6 m squarer
  (a slanted cordon). Gully 122°, 14 m. Bat-pad: short leg -86°, 3.8 m; silly point 84°, 3.6 m (both clear of the pitch, Law 28.5).
- Ring: point 92° / 19 m, backward point 110° / 18 m, cover point 72° / 22 m, cover 58° / 24 m, extra cover 40° / 25 m, mid-off 13° /
  27 m, mid-on -13° / 27 m, midwicket -52° / 24 m, square leg -95° / 22 m, backward square leg -118° / 20 m, short fine leg -150° / 17 m,
  short third man 140° / 22 m.
- Deep: long-off 10°, long-on -10°, deep extra cover 42°, deep cover (sweeper) 62°, deep point 95°, third man 142°, fine leg -152°,
  deep square leg -98°, deep backward square -120°, deep midwicket -58°, cow corner -36°.

### Keeper
- **Up to the stumps** for spin and slow bowling (< 22 m/s): 0.9 m behind, 0.3 m outside off. Coaching guidance is "an arm's
  distance" behind, inside foot just outside off stump (ESPNcricinfo, Aakash Chopra). Standing up the keeper has reflex takes only
  (catch reach × 0.65, +0.08 drop chance).
- **Back** for pace. Real keepers stand 15-20 m back to quicks, ~18-20 yd for genuinely fast new-ball bowling and ~14 yd for
  medium-fast (dangermouse.net; cricketforindia.com, S.P. Bhatia), at "the spot at which he receives a ball pitching on good length
  at about waist height" (Chopra). In this sim edges lose more pace than real ones: thin edges first bounce a median 8.7 / 10.7 / 12.5 m
  behind the stumps at 30 / 37 / 42 m/s (measured with the qa_tiers bot, 1,500 balls each). Using the coaching rule on the sim's own
  ball, the keeper stands 7 m (club medium), 9.5 m (quick) and 11 m (express) back, plus 6 m for the bowling machine. That's shallower than
  TV, but it means an edge carries to the keeper. If edge carry is made realistic later, raise `fieldSets.keeper.back` to 15-20 m.

## Laws and playing conditions enforced (`fieldCheck`, `field.qa.cjs`)
- **Law 28.4 (all cricket):** at the instant of delivery no more than **two** fielders other than the keeper behind the popping crease
  on the on side. A fielder counts as behind unless wholly in front of the line. Every preset has at most 2, and most have exactly 2
  (fine leg + square leg, or short fine leg + deep square leg).
- **Law 28.5:** no fielder on or over the pitch before the ball reaches the bat.
- **T20 clause 28.7:** two semicircles of **30 yards (27.43 m)** centred on each middle stump, joined by parallel straight lines.
  Powerplay (overs 1-6): only **2** fielders outside at delivery. Afterwards: **no more than 5**. Clause 28.4.1: at most **5 on the leg
  side**. The over-rate penalty (4 outside) is not modelled.
- The stadium marking (`src/venues/stadium.js`) is now that shape. It used to be a single 27 m circle round the pitch centre, which
  was 10 m short at each end.
- No overlaps: ≥ 1.5 m between any two fielders (slips are ~1.8 m apart), ≥ 4 m between outfielders, ≥ 3 m from the umpires, the
  non-striker and the bowler's follow-through. The walk-in start spots are checked too.

## Presets
| id | field (9) | out | source check |
|---|---|---|---|
| test_pace_attack | 1st, 2nd, 3rd slip, gully, point, cover, mid-off, mid-on, fine leg | 1 | Wikipedia's "7-2" attacking field: 3-4 slips + gully with mid-off, mid-on, fine leg. Used for quicks when the ball swings (England venue) or `fieldSit: 'newball'` |
| test_pace_standard | 1st, 2nd slip, gully, point, cover, mid-off, mid-on, square leg, fine leg | 1 | "keeper well back, two or three slips, gully, point, cover, mid-off, mid-on, fine leg" (teambranch field board, To pace). Quicks elsewhere |
| test_pace_medium | 1st slip, point, cover, extra cover, mid-off, mid-on, midwicket, square leg, fine leg | 1 | "as the ball softens, drop a slip into the ring, push men to ... midwicket" (same). Club medium and the machine |
| test_pace_slow | slip, point, cover, extra cover, mid-off, mid-on, midwicket, square leg, fine leg, keeper up | 1 | Keeper standing up to slow medium (cricketforindia.com) |
| test_offspin | slip, short leg, silly point, cover, mid-off, mid-on, midwicket, backward square leg, long-on | 1 | bat-pad catchers for spin on a turning pitch (GeoCric; Wikipedia) |
| test_legspin | slip, short leg, point, cover, mid-off, mid-on, midwicket, backward square leg, deep cover | 1 | slip + bat-pad, sweeper for the cut and drive |
| t20_pace_powerplay | 1st slip, point, cover, mid-off, mid-on, midwicket, backward square leg · third man, fine leg | 2 | "Only third man and fine leg on the rope - the legal maximum of 2 out for overs 1-6" (teambranch) |
| t20_pace_middle | point, cover, mid-off, square leg · third man, fine leg, deep midwicket, deep cover, long-on | 5 | five riders after the powerplay (Sportstar) |
| t20_pace_death | short fine leg, point, cover, midwicket · deep cover, long-off, long-on, deep midwicket, deep square leg | 5 | straight-yorker death field: in = point, cover, midwicket, short fine leg; out = long-on, long-off, deep midwicket, deep square leg, deep cover (stumpscope). Sportstar's version is similar, with fine leg back |
| t20_spin_powerplay | slip, point, cover, mid-off, mid-on, midwicket, short fine leg · long-on, deep square leg | 2 | |
| t20_spin_middle | point, cover, mid-on, short fine leg · long-off, long-on, deep midwicket, deep square leg, deep cover | 5 | spin T20: protect the straight and slog-sweep boundaries |

**Automatic pick** (`fieldPresetFor`): Test = by bowler (quick and express: attack in England, standard elsewhere; club medium and the
machine: medium; spin: off- or leg-spin). T20 = by situation: `C.fieldSit` ('powerplay' | 'middle' | 'death') or `C.fieldOver`
(1-6 / 7-15 / 16-20). The default is death, because the game's 2-over innings plays like the last two overs. `C.fieldPreset` forces
any preset. Test fields are checked against the Laws; T20 fields are also checked against clause 28.7 and the 5-on-the-leg-side limit.

## Movement
- **Walk-in:** ring fielders walk in 4 m, deep fielders 3.5 m, as the bowler runs up, and arrive on their mark at release. The keeper and
  close catchers don't walk; they're already crouched before the bowler reaches the crease.
- **Return:** 3.2 s after the ball is dead, everyone except the fielder who gathered (and the backer-up) jogs back toward their mark.
  The next ball's run-up finishes the trip. A fielder more than 14 m away snaps back to his mark.
- The keeper takes the balls the batter misses (the sim ends those 3.5 m behind the stumps, and the visual carries the ball on into the gloves).

## Sources
- MCC Laws of Cricket, Law 28 (The Fielder), 28.4 and 28.5: https://www.lords.org/mcc/the-laws/the-fielder
- ICC Men's T20I Playing Conditions, clause 28 (28.4.1, 28.7.3-28.7.5): https://www.icc-cricket.com/news/mens-t20i-match-clause-28-the-fielder
- ICC Men's T20I Playing Conditions PDF, 13.8.2 over-rate penalty: https://images.icc-cricket.com/image/upload/prd/qfnsie8fz6vhyl1pmcli.pdf
- Wikipedia, Fielding (cricket), on naming and the attacking 7-2 field: https://en.wikipedia.org/wiki/Fielding_(cricket)
- Wikipedia, Off side (orientation for a right-hander): https://en.wikipedia.org/wiki/Off_side
- ESPNcricinfo fielding positions chart: https://img.cricinfo.com/db/ABOUT_CRICKET/fielding-positions.pdf
- GeoCric interactive fielding positions (off side on the right with the batter at the bottom; close catchers 2-3 m): https://geocric.com/learn/cricket-fielding-positions
- Te Ara, Positions on a cricket field (square-leg umpire, 11 players): https://teara.govt.nz/en/diagram/38278/positions-on-a-cricket-field
- Keeper depth: https://www.dangermouse.net/cricket/fielding.html · https://cricketforindia.com/articles/sp-bhatia/keeping-wickets-fast-bowlersII · https://cricketforindia.com/coaching/Wicketkeeping/Drills-PartI · https://www.espncricinfo.com/story/aakash-chopra-on-wicketkeeping-478286
- T20 fields: https://sportstar.thehindu.com/cricket/ipl/field-placements-twenty20s-subtle-art/article23906314.ece · https://stumpscope.com/article/best-death-overs-field-settings · https://teambranch.io/hk/cricket-team/tactique · https://www.thehindu.com/sport/cricket/The-evolution-of-field-placements-and-changing-thought-process-in-the-Twenty20-format/article11632858.ece
