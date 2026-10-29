# CAMERA.md: camera and ball readability, both games

The camera and readability QA from Nelson's polish batch (item 7, 2026-10-29). Branch `camera-qa` from main 9990b96. Visual only: no sim change, no ranked replay change. Sixes `targetCam` and the presets stay the Grok rule (placement.test passes).

## How to check (the locks)

Each tool plays the game's own page in a throwaway headless Chrome. With `--check`, it exits 1 when a rule breaks. The machine must be quiet: under a load average of about 40, page calls time out and frame times are wrong.

| Tool | What it plays | Rules |
|---|---|---|
| `node tools/mechanics/sixes/camqa.mjs --check [--phone]` | The demo innings. The bot aims round the wicket, lofts every third ball, swings up to 70 ms early or late, plays two balls in five 0.13 m off the line (edges, nicks) and calls runs every fourth ball. | The batting view at each release. The ball in frame through the delivery (90 percent of frames). From 0.6 s after contact to the dead ball: the ball and its fielder in frame; at a throw's end, the stumps it goes to. No turn of the view over 60 deg within 0.5 s. At most 2 cuts from contact to the next ball. The ball at least 3 px wide. |
| `node tools/mechanics/sixes/camcheck.mjs --real --check [--phone]` | A real innings from the title's Play button. A page bot bats round the wicket and asks for the next ball 4 s after each dead ball. | The batting view at each release. No turn over 60 deg in 0.5 s. From 2.5 s after a hit ball is dead, the batting view (never stuck overhead). |
| `node tools/mechanics/smash/camqa.mjs --check [--cam 0..4] [--phone] [--surface clay]` | A match the bot plays. | In each situation: the ball in frame at least 97 percent of frames, each player at least 95 percent. The ball at least 3 px wide. No snap in play (a cut, or a turn over 60 deg in 0.5 s); cuts between points and the change of ends are allowed. |

All three also report the ball's colour difference against the ground round it (CIE76 delta E: the ball or its outline ring, whichever stands out). Luminance alone misleads for a red ball on green grass.

## The situation table (after the fixes)

The phone is 375 x 812 with touch; the desktop is 1280 x 720. "Read" is the camera answering "is there a run?": the ball, its fielder and the crease in frame.

### Sixes

| Situation | Balls seen (desktop / phone) | Framing | Worst turn in 0.5 s | Cuts (max) |
|---|---|---|---|---|
| Four | 4 / 4 | ball and fielder in frame; back to the batting view 1.6 s after the dead ball | 9 / 2 deg | 2 |
| Six | 1 / 1 (earlier runs) | as a four | 2 / 5 deg | 1 |
| Edge, nick | 0 / 2 (+1 edge caught) | ball, keeper or slips in frame | 1 deg | 2 |
| Catch | 5 / 5 | the catcher in frame at the catch | 12 / 1 deg | 2 |
| Run-out, throw | 2 / 6 | the throw's stumps in frame at its end (fixed: they left the frame on a phone) | 2 / 1 deg | 2 |
| Short ball | 1 / 3 | ball in frame through the delivery | 1 deg | 2 |
| Other shots | 19 / 11 | ball and fielder in frame | 10 / 1 deg | 2 |
| Walk-in, run-up | every ball | the bowler in frame at the release (placement.test); the field overview opens each over | none | 2 (overview in, back) |
| Return to the batting view | every ball | the batting view at all releases (desktop 30, phone 32, real innings 18) | | |

Ball, all Sixes runs: at least 4.0 px wide (median 4.2 to 4.8). Never covered by a player without the x-ray shells drawing it. Never under the HUD. Delta E p10 31 to 42, min 9.8.

### Smash

| Situation | Broadcast desktop | Broadcast phone | Follow desktop | Follow phone | Broadcast clay desktop / phone |
|---|---|---|---|---|---|
| Serve | all in frame | all in frame | all in frame | all in frame | all in frame |
| Rally | all in frame | all in frame | all in frame | all in frame | all in frame (Scout was out 40 percent) |
| Lob | all in frame | all in frame | all in frame | all in frame | all in frame (was 25 percent out) |
| Smash | all in frame | all in frame | all in frame | all in frame | all in frame (was 11 percent out) |
| Wide ball | all in frame | all in frame (was 17 percent out) | all in frame | all in frame (was 14 percent out) | all in frame (was 50 percent out) |
| Change of ends | a 180 deg orbit, 59 deg at most in 0.5 s | same | same | same | same |

Ball, all Smash runs: at least 4.0 px wide (was 2.4 px on a phone). Delta E p10 50 to 100; single frames as low as 3.8 (Follow) and 7.1 (grass), in passing.

Not seen by the bot's play: drop shots and net play (the bot rarely comes in). Their framing is the rally's, but it is not measured.

## What was fixed

| Fault (before) | Fix | Commit |
|---|---|---|
| Sixes ball 1.7 to 2.7 px wide in the wide views after a shot (soft size floor) | Never drawn under 4 px (`BALL_FLOOR_PX`, app3d.js); the soft floor stays | 1917ef6 |
| Smash ball 2.4 px on a phone, under 3 px in half the frames | The same 4 px floor (render3d.js) | 007aa89 |
| Smash Broadcast on clay: Scout plays 6 m behind his baseline, his feet below the frame (40 percent of a rally) | While the near player stands over 1 m back, the view aims 1.5 m nearer per metre, eased over 0.6 s (`nearShift`, game.js) | 007aa89, 21f6fe9 |
| Smash on a phone: a ball chased 8 m wide took Scout out of the frame's side (Broadcast 17, Follow 14 percent) | Tall screens only: Broadcast pans toward a near player over 4 m wide (eased 0.35 s); Follow aims more to his side | 21f6fe9 |
| Sixes on a phone: a throw to the batter's end left its stumps out of frame | readCam frames the throw's target too | 007aa89 |
| Earlier, now locked by these tools: stuck overhead after a four; a 180 deg turn behind the wicket; the 221 m/s pull-out | camera-fix (d3f8b74) and the camera pass (d08276e) | in main |

## Frames

Before (main 9990b96) and after, in the shared notes folder `camera-qa/`:
- `sixes_desktop_before.png`, `sixes_desktop_after.png`, `sixes_phone_before.png`, `sixes_phone_after.png`: per ball, the run-up, the contact, and 0.3, 0.6 and 1.2 s after it (`tools/mechanics/sixes/camshots.mjs`).
- `smash_clay_before_after.png` (top before, bottom after: the rally frame shows Scout cut off, then whole), `smash_phone_before.png`, `smash_phone_after.png`: one frame per case (`tools/mechanics/smash/camshots.mjs`).

## Light

No venue light makes the ball hard to see in these runs. Every ground, both games, keeps the delta E p10 at 31 or more. The low single frames are the ball passing a line or the fence. Nothing to pass to the art session.
