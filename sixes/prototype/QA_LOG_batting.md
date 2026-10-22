
## v20 (2026-10-16) — shot executability + anim smoothness
- New input pipeline shotinput.js (dead-zones, hysteresis, cell snap, key→hip snap, 0.12s hip grace); pull+hook merged cell; horizontal-bat contact fix (ball offset = along blade); fcut drop 0.45.
- qa_exec (noisy human) gated in test.js; anim_smooth.qa gated in build.sh. Contact match 0.0000 cm / 0.0000°.
- Results/plots: shots/bat_v3/. Gaps: back cut beginner 74% (<80), no wrist lag / elbow pole work, filmstrips not rendered.

## v21 (2026-10-16)
- shotinput: tier lateCutBias (Beginner 12°, Intermediate 6°) — a square-ish cut drag just past the 110° border stays a back cut. Back cut Beginner 76→93%.
- anim: wrist lag (blade trails hands about the swing axis, released to 0 at contact), softer first 12% of the downswing. scout: elbow-plane continuity fallback in two-bone IK; head bone dropped 3.5 cm (shorter neck).
- Sim untouched: fingerprint 5d97e8ff71891453cb6a845d99b8c639.
