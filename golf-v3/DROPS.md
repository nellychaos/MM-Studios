# Scout Swing drops

Nelson (2026-11-13): "designate a clean drop area for hitting water or unplayable terrain, so the model doesn't sit on a cliff".

The code is in `rules.js` (`dropAt`, `dropCheck`, `unplayable`, `DROP`). The tests are in `drops.test.js` and `api/replay-test.js`. The survey of every hole is `tools/swing/drops-survey.mjs`. The frames are `tools/swing/drops-frames.mjs`.

## The old rule (before DROPS_FROM)

| Case | Penalty | Where the next shot is played |
|---|---|---|
| Water, in flight | 1 stroke | `sim.js backOff`: from the last dry point under the flight, walk back toward where the stroke was played, then 2 m more. On a relief hole the spot is never on a face steeper than 45 %. |
| Water, rolling | 1 stroke | The same walk back, from the point where the ball rolled in. |
| Out of bounds | 1 stroke | The spot the stroke was played from (stroke and distance). |
| Safety net | none | The spot the stroke was played from, when the result is not finite, out of bounds or in water. |
| Lost ball | not a case | The sim never loses a ball. A ball in a tree drops out of the crown. |
| Unplayable | not a case | The ball is played where it stops, on any slope, at any cliff lip, against any trunk. |

The old water drop is only 2 m past the water's edge. It is often on the bank, on a slope, at a cliff lip or by a trunk. The survey found 2765 of 3038 old drops that fail the clean-spot test below.

## The new rule (from DROPS_FROM)

| Case | Penalty | Reference point E | Where the next shot is played |
|---|---|---|---|
| Water | 1 stroke | The last point over dry ground before the water (`sim.js out.entry`) | The drop (below) |
| Unplayable (automatic) | 1 stroke | Where the ball stopped | The drop (below) |
| Out of bounds | 1 stroke | | The spot the stroke was played from (stroke and distance, as before) |
| Safety net | none | | As before |

The ball is unplayable when it stops:

- on a face steeper than 45 %, or
- where the ground falls more than 1 m within 0.9 m (Scout would stand in the air), or
- within 0.6 m of a trunk.

A ball on the green, on the fringe or in sand is never unplayable. The face of a pot is the hazard, so it is played.

### The drop

The search uses these steps, in this order:

1. The drop zone of the hole, when the hole names one for that place (`holes.js DROP_ZONES`). A zone can be nearer the hole than E.
2. The nearest clean spot within 40 m of E that is no nearer the hole than E (lateral relief). The cost is the distance from E plus a charge for a worse grass: fairway and tee 0, first cut 0.5, fringe 1, rough 2, waste 3, fescue 6 (in metres).
3. The first clean spot back on the line from the hole through E, from 42 m to 200 m.
4. The spot the stroke was played from (stroke and distance).

### A clean spot

All of these conditions must be true (`rules.js DROP`):

- The spot is at least 3 m inside the bounds.
- The surface is fairway, first cut, rough, waste, fescue, tee or fringe. It is not a bunker, a pot, water, a path or the green.
- The slope at the ball is 25 % or less.
- The stance disc (1.2 m round the ball, 16 ways) has no water, no sand and no out of bounds. Each point is within 0.4 m of the ball's height.
- There is no water within 3 m (16 ways, at 1.5 m and 3 m).
- No ground within 4 m is more than 1.6 m above or below the ball (no cliff lip, no wall, no steep bank).
- No tree is nearer than 2.5 m plus half its crown radius (the swing space).
- On the line to the hole, in the first 24 m, the ground never rises more than 1 m plus 60 % of the distance (a wedge can clear it).

### Determinism

The server replays every stroke, so the search is deterministic. It uses integer grid offsets in a fixed order, written-out ring directions (no trigonometry), `Math.sqrt` only, and the hole's own `h`, `grad`, `surf` and trees.

### Versioning

The rule changes ranked replays. So it is versioned by day, as the hole pools are. A ranked Daily or Weekend with a day key before `DROPS_FROM` keeps the old rule. `DROPS_FROM` is `holes.js SM2_FROM` (2026-11-09, moved from 2026-11-30 by Nelson on 2026-11-13): the drops come in with the Saltmarsh v2 holes. Free play and the Range always play the new rule. `drops.test.js` locks the old rule: 44 tee shots and 9 real rounds with water, frozen before the change, must keep their results.

## In play

After a penalty the game (`game.js penaltyShow`) shows:

- a message: "Water", "Unplayable lie" or "Out of bounds", with "Penalty: 1 stroke, drop" (or "drop zone", or "play again from the same spot"),
- an orange mark where the ball went in or stopped,
- a dashed line from that mark to the drop,
- a white ring round the drop area.

The landing camera turns to look from the mark to the drop. The marks stay until the next stroke.

## Survey (2026-11-13, `node tools/swing/drops-survey.mjs`)

45 holes (all four courses, the retired Saltmarsh v1 holes too), 3038 reference points within 45 m of the line of play: every water edge and every unplayable spot, up to 80 and 40 a hole. Every new drop passes the clean-spot test. 2765 old drops fail it (most are on the bank by the water, on a slope or at a cliff lip).

Holes where some drops are poor (more than 25 m from E outside a drop zone, back on the line, or stroke and distance):

| Hole | Poor | Why |
|---|---|---|
| my9 Alp and Away | 14 | The gorge below the crag tee. The zone takes the gorge; 6 spots on the steep crag slope go back on the line. |
| sm3v2 Cove Actually | 8 | The sea cove right of the green headland: the nearest clean spot is 26 m to 36 m back. |
| my4 Tarn It | 6 | The tarn bank: up to 31 m. |
| my7 Cowbell Crest | 4 | Unplayable spots on the crest: up to 30 m. |
| my5 Mind the Gorge | 2 | Two spots outside the zone's box: up to 38 m. |
| lakeside | 2 | The far bank of the lake: 26 m. |
| sm4v2 Drive-In | 1 | 27 m. |

No hole is left with no clean spot. The v2 holes of swing-courses-v2b (Longwater, Heron Pines, Arvenwald v2) were not in this branch. Run the survey again after they merge.
