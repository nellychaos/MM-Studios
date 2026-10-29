# Scout Swing port notes (from the swing branch)

Notes for the port onto main ("swing-on-main"). The swing branch carries stale copies of shared files (core/, api/, vercel.json, tools/build_site.sh). From v5c on, Swing work does not add or change those copies. Shared changes are requested here instead.

## Requested shared changes

### 1. core/games.js: singular and plural counts in Swing round text (requested, not applied)
Commit 9121397 (v5b) changed the swing branch copy of core/games.js. Commit v5c reverted it, so the swing copy is back to its 1838eea state. Please make the change in main's core if you agree:
- `golf3.summary(r)`: `${n} strokes` should read `1 stroke` when the total is 1.
- `golf3.subline(r)` and `golf3.result(r)`: the same for strokes, and `1 putt` for puttsTotal 1.
Pattern: `${n} stroke${n === 1 ? '' : 's'}`. A 1-stroke round is only possible on a single-hole round (Range or a challenge of one hole), so this is low priority. Swing's own UI (game.js, ui/ui.js) already handles the plurals.

## Swing-side changes the port should carry (golf-v3 only)
- v5c: loader title (infra.js) and the legacy menu h1 (index.html) are one colour, no orange "Swing".
- v5c: green read chip uses drawn SVG icons and words ("up 3 cm", "breaks left" plus three CSS pips) instead of Unicode triangles and dots, which iOS can render as emoji. "Horseshoe!" is now "Horseshoe".
- v5c: sm1 Sea Gate and hp1 First Pines redesigned (see HOLE-AUDIT.md). Personal bests are keyed to a layout fingerprint (ui/pb.js), so both holes start with fresh bests; renamed holes keep theirs.
- v5b: putter full-stroke speed .008 to .010 in swing.js (input side only, the replay stores p).
- Deploy check: `node golf-v3/test.js --quick`, playtest.mjs, api/replay-test.js and core/conformance.js. The full solver run is nightly.

## Open questions
- After the move, Swing should use core's infra, input, touch-sim and personal bests modules and delete its copies (games session request). Swing's pb.js uses `ss.pb.v1` in localStorage; a migration to the core key would keep testers' bests.
