# Augusta National: distance alignment and realism, round 2 (swing-augusta-r2, 2026-12-02)

## The distance model

World units are metres; the HUD shows metres or yards (x 1.09361, `ss.units`). Scout's bag is a good amateur's, not a tour player's:
driver 199 m carry / 229 m total, 3 wood 178 / 202, 7 iron 129, 8 iron 119, PW 98 (sim.js CLUBS, flat fairway, still air).
Against a tour player (driver ~300 yd total = 274 m, 7 iron ~172 yd = 157 m, 8 iron 146 m) that is **0.82 to 0.84, club for club**.

So "real alignment" here does not mean the Masters yardage in metres (Scout's driver would then need a 3 wood after it on every par 4);
it means **every hole is the same fraction of its Masters yardage, the fraction the clubs are of a tour player's**. Then the club you
hit in is the club they hit in.

Before this pass each traced hole had been squeezed into the playable band on its own, at 0.77 to 1.04 of the card. The par 3s were the
worst: #12 Golden Bell played a 5 iron (148 m, longer than the real 155 yd), #16 Redbud a 5 wood, #6 Juniper a 4 iron, while #14 Chinese
Fir (a 495 yd par 4) was the shortest four on the back nine.

**The fit** (holes.js, `fitReal`): length = Masters yards x 0.9144 x `AUG_K` (0.83); par 5s use `AUG_K5` (0.90) so the good player
still faces a real go-or-lay-up choice (a tour player reaches all four in two; Scout's reaches 13 with a big drive and a 3 wood, and the
solver's par-5 averages stay 4.6-5.1). Holes already within 1.2% (#5, #10, #11, #8) are left exactly as traced.
The fit shortens a hole along its tee-to-cup axis only, so the corridor keeps its width (a first try that scaled both axes squeezed the
pines in on #17 and #18, and the solver's #18 average went from 4.63 to 5.38), and carries the green complex (everything within 38 m of
the cup along the axis: the creek, the bridges, greenside bunkers, the azalea banks) through untouched, blending out to 85 m. Bunkers keep
their real size; a big pond or waste area keeps its edges where they fall. Heights are the USGS 1 m relief, unchanged.
`spec.real` keeps the card yardage (the HUD shows it beside the played length: "Par 3 · 129 yd · real 155 yd") and `spec.traced` the traced length.

| # | Hole | Par | Masters | Before (m, yd, x card) | Before: the clubs | After (m, yd, x card) | After: the clubs |
|---|---|---|---|---|---|---|---|
| 1 | Tea Olive | 4 | 445 yd | 364 m (398 yd) · 0.89 | D ~234 m, 130 m in: 6i | **338 m (370 yd)** · 0.83 | **D ~233 m, 105 m in: PW** |
| 2 | Pink Dogwood | 5 | 585 yd | 468 m (512 yd) · 0.87 | D ~239 m, 224 m to go: lay up (in reach +22 m) | **481 m (526 yd)** · 0.90 | **D ~239 m, 237 m to go: lay up (in reach +35 m)** |
| 3 | Flowering Peach | 4 | 350 yd | 299 m (327 yd) · 0.93 | D ~228 m, 71 m in: LW | **266 m (291 yd)** · 0.83 | **D ~225 m, 41 m in: LW** |
| 4 | Flowering Crab Apple | 3 | 240 yd | 185 m (202 yd) · 0.84 | 5W | **182 m (199 yd)** · 0.83 | **5W** |
| 5 | Magnolia | 4 | 495 yd | 375 m (410 yd) · 0.83 | D ~230 m, 144 m in: 5i | **375 m (410 yd)** · 0.83 | **D ~230 m, 144 m in: 5i** |
| 6 | Juniper | 3 | 180 yd | 158 m (173 yd) · 0.96 | 4i | **137 m (150 yd)** · 0.83 | **7i** |
| 7 | Pampas | 4 | 450 yd | 350 m (383 yd) · 0.85 | D ~231 m, 119 m in: 7i | **341 m (373 yd)** · 0.83 | **D ~231 m, 110 m in: 8i** |
| 8 | Yellow Jasmine | 5 | 570 yd | 468 m (512 yd) · 0.90 | D ~231 m, 234 m to go: lay up (in reach +32 m) | **468 m (512 yd)** · 0.90 | **D ~231 m, 234 m to go: lay up (in reach +32 m)** |
| 9 | Carolina Cherry | 4 | 460 yd | 367 m (401 yd) · 0.87 | D ~238 m, 127 m in: 7i | **349 m (382 yd)** · 0.83 | **D ~238 m, 111 m in: 8i** |
| 10 | Camellia | 4 | 495 yd | 378 m (413 yd) · 0.84 | D ~245 m, 133 m in: 7i | **378 m (413 yd)** · 0.84 | **D ~245 m, 133 m in: 7i** |
| 11 | White Dogwood | 4 | 520 yd | 396 m (433 yd) · 0.83 | D ~237 m, 159 m in: 4i | **396 m (433 yd)** · 0.83 | **D ~237 m, 159 m in: 4i** |
| 12 | Golden Bell | 3 | 155 yd | 148 m (162 yd) · 1.04 | 5i | **118 m (129 yd)** · 0.83 | **8i** |
| 13 | Azalea | 5 | 545 yd | 465 m (509 yd) · 0.93 | D ~236 m, 216 m to go: lay up (in reach +14 m) | **449 m (491 yd)** · 0.90 | **D ~236 m, 204 m to go: reach with 3W+** |
| 14 | Chinese Fir | 4 | 495 yd | 348 m (381 yd) · 0.77 | D ~225 m, 123 m in: 7i | **376 m (411 yd)** · 0.83 | **D ~226 m, 149 m in: 4i** |
| 15 | Firethorn | 5 | 550 yd | 482 m (527 yd) · 0.96 | D ~217 m, 265 m to go: lay up (in reach +63 m) | **453 m (495 yd)** · 0.90 | **D ~216 m, 237 m to go: lay up (in reach +35 m)** |
| 16 | Redbud | 3 | 170 yd | 160 m (175 yd) · 1.03 | 5W | **129 m (141 yd)** · 0.83 | **7i** |
| 17 | Nandina | 4 | 440 yd | 358 m (392 yd) · 0.89 | D ~227 m, 131 m in: 6i | **334 m (365 yd)** · 0.83 | **D ~224 m, 110 m in: PW** |
| 18 | Holly | 4 | 465 yd | 368 m (402 yd) · 0.87 | D ~228 m, 139 m in: 5i | **353 m (386 yd)** · 0.83 | **D ~226 m, 126 m in: 6i** |

"Before/After: the clubs" is the plain carry table (driver total adjusted for the fall to the landing area with `elevK`, the approach by
`playsLike`), so the reading is the club the auto club suggests. The solver (16 plays a hole, 'full' mode) agrees:
#12 now 7-8 iron (was 5 iron / 5 wood), #16 6-7 iron (was 4 iron / driver), #6 4-6 iron in the solver, 7 iron on the carry table (was 4 iron / 3 wood / 5 wood).

Solver averages after (before), par band par-0.6 .. par+1.2: 1 3.81, 2 4.63 (4.56), 3 3.75, 4 3.44, 6 2.75 (2.88), 7 4.56, 8 4.44 (4.44),
9 4.06, 10 4.00 (3.94), 11 4.63 (4.63), 12 3.19 (3.56), 13 4.81 (5.00), 14 4.13 (4.25), 15 5.06 (4.94), 16 2.88 (3.06), 17 4.44 (4.25),
18 4.44 (4.63). Total length: 5,923 m (6,477 yd) for the 18 (before 6,137 m), par 72, against the Masters 7,555 yd.

## Realism, round 2

- **#12 Golden Bell**: the long, shallow green now sits on the diagonal (front left to back right, `a` .32, 17 x 7.5 m), so the right pins
  are the longer carry; Rae's Creek follows the shaved bank in front of it instead of a straight line; the front bunker and the two behind
  turn with the green; Hogan Bridge sits on the creek's new line; a denser azalea bank behind, and golden bell (forsythia) yellow at the
  tee and by the bridge.
- **#16 Redbud**: the pond runs on up the left to the front-left of the green, and the green falls from the right shelf toward it
  (tilt .011 across, 1.1%: the Sunday bottom-left pin feeds); redbud and azalea round the pond.
- **#10 Camellia**: the big fairway bunker (MacKenzie's old green site) sits right of the approach, 12 x 6.5 m, not in the middle of the
  fairway line.
- **Pine straw** (waste) beds under the pines on 10, 11, 14, 15, 17 and 18, outside the fairway and its first cut.
- **Theme**: brilliant white silica sand (#FBFAF5 / #F3F1EA), rust-brown pine straw (#A8703F / #96613A) for the waste, a sixth bloom
  colour (golden bell #F2C230).
- Green slopes checked on all 18 (0.5 m lattice): medians 0.2-2.1%, cups 0.3-2.5%, steep cells only on the tier faces; #16 rises from a
  0.6% median to 1.1% with nothing over 3.6%.
