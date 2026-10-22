# Fielder animation timelines (procedural FK → Blender clip map)

Procedural poses in `src/fielders.js` are temporary stand-ins for shared Blender-rigged `.glb` clips.
Bone names match Scout's rig (`hips..footR`, `earL0..2`, `earR0..2`). When GLB lands, map these
timelines to named actions; keep `fieldplan.js` kind selection and `__FIELD_EVENTS` timestamps.

## Dive / diveCatch (ACTIONS.dive.lead = 0.40s → contact)
| t (s) | phase | notes |
|------:|-------|-------|
| 0.00–0.12 | load | coil toward dive side, weight on plant foot |
| 0.12–0.40 | launch | airborne stretch; contact ≈ 0.40 |
| 0.40–0.95 | land | body slide; hug on diveCatch; ear impact impulse |
| 0.95–1.35 | getUp | to kneel |
| 1.35–1.85 | recover | stand, or celebrate on diveCatch; then crow-hop throw from 1.85 |

## Slide / slideMiss (lead = 0.48s)
| t (s) | phase | notes |
|------:|-------|-------|
| 0.00–0.18 | run-in | sprint loco |
| 0.18–0.95 | slide | feet-first; sweep gather ~0.32–0.62 (slide only) |
| 0.95–1.45 | getUp | kneel |
| 1.45–1.85 | recover / groan | stand + throw, or dejected→groan on miss |

## Pickup throw (THROW_T)
reach 0 → gather 0.16 → hop 0.30 → plant 0.46 → cock 0.60 → release 0.74 → done 1.18
Crow-hop carries weight transfer (hips yaw) before cock.

## Keeper
present → gloveTake (~0.18 ball in hand) → hug → stand. Soft-hands absorb.

Do **not** invent new procedural mesh; animation data + fieldplan only until Blender GLB is wired.

## v13 catch set (fieldplan.js kind ← sim `result.catchType`)
| kind | lead (s) | timeline |
|------|---------:|----------|
| catch (standing) | 0.30 | present 0–0.28 → take/hug → celebrate |
| runCatch | 0.30 | sprint legs + hands present → take 0.30 with momentum carry (decel over 0.6 s) → celebrate 0.9 |
| highCatch | 0.36 | dip 0–0.14 → spring/reach 0.14–0.36 (lift 0.38 m) → take at top → land 0.62 → secure → celebrate 0.95 |
| boundaryCatch | 0.30 | take 0.30 → momentum step back toward rope + teeter on toes, arms out 0.4–1.4 → celebrate |
| diveCatch | 0.40 | existing dive timeline |
| keeperCatch | 0.15 | existing keeper soft hands |
| drop | 0.30 | present → ball bursts out 0.30 (hands snap open) → juggle-grab 0.45–0.75 → hands-on-head groan 0.8–1.7 |
| diveDrop | 0.40 | dive timeline without the hug; nearMiss + groan events |
Events added: `drop` (with catchType, pDrop), `groan` +0.85 s, and `runCatch` / `highCatch` / `boundaryCatch` at the take.
Non-chasers now follow sim positions (supportTargets returns the sim's own holder/backup positions) — no visual-only clustering.
