# Scout Golf: handback (v1, mechanics first)

## What works
- Shared engine `line/engine.js`: 240 Hz and deterministic. It covers ink, smoothing and resampling, speed from draw speed and line length, carry-on momentum, rail bounces, friction per surface, slopes, water penalty and reset, chips with seeded wind, and replay from the log.
- Rules: strokes, par, ink as the tiebreak, cap at par + 4. Daily of 3 seeded holes (one per difficulty band), practice on all 10 holes.
- Core integration: the games.js entry, the server replay, the shared title, board, result and tab bar, acceptLinks, share text.
- Challenge link `#c=`: one hole, the day (for the wind) and the friend's lines. The game replays the lines to verify the score, shows them as blue ghost lines, then gives a verdict and a "Send it back" link.
- Render: the A2 scene with sky and weather from the seed. Scout and Pip use stand-in clips. The view has a live ink meter, line preview, chip arcs, ball trace, splash and sand effects. Mobile first, and desktop works.
- Minimal hole editor (`editor.html`), with a par check by the solver.

## Stand-ins
- Clips: see CLIPS-NEEDED.md. No club prop yet.
- Hole art is procedural (canvas ground texture). There is no icon set for the manifest.

## Open
- Tuning by hand on a real phone. The numbers come from the solver and are not tested by feel.
- On desktop the course is small in a wide window. The camera frames the full hole only.
- The fog and rain skies are washed out over the course.
- No sound.
- The challenge name is "A friend" until a name setting exists (localStorage golf_name).
- No git: the repo copy is not a git repo, so there are no commits and no branch.

## Files changed outside golf/
See CORE-CHANGES.md: `core/games.js`, `api/_lib/app.js`, new `api/_lib/replay/golf.js`, new `line/engine.js`.
