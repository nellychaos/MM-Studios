# Scout Sixes physics and gameplay update (2026-10-23)

Nelson, 2026-10-23: "no previous data is real, let's get the physics and gameplay improved as much as possible - no need to make it backwards compatible". This update takes the mechanics session's Sixes findings X3 to X6 (MECHANICS.md on the `mechanics` branch, references in `tools/mechanics/REFERENCES.md`) and the Grok build's dead-bat bug (REGRESSION-AUDIT.md rule 51). Branch `sixes-audit`.

The numbers come from the mechanics bench (`tools/mechanics/sixes/physics.js`) and the difficulty bot (`node sixes/qa_tiers.js --rollup`), before (main `d7cc226`) and after.

## What changed

| Item | Before (Grok) | After | Reference |
|---|---|---|---|
| Air drag on the delivery (X6) | None: the ball kept 0.89-0.94 of its release pace to the batter | `deliveryDrag` 0.0068 per metre (a cricket ball: Cd 0.45, 72 mm, 160 g): it keeps about 0.81 | Machine test: 32.4 to 25.2 m/s (0.78) |
| How the bowler aims | Closed form, no drag; seam not in the aim | The plan shoots with the stepper's own tick, so the ball still pitches on its length and reaches the bowler's line. The bowler aims for swing, drift and turn, not for the seam | |
| Air drag after the hit (X4) | 0.004 | 0.005: drag less the lift of backspin, set so a 33.5 m/s hit at 35 degrees carries 80 m | Power hitting: 33.5 m/s launch, 80.7 m carry (McErlain-Naylor 2021) |
| Bat speed (X4) | `batMax` 38 | 36 | Real power hitting is 121 km/h mean, about 140 at the top |
| Boundaries (X4) | 60 m everywhere (the ICC minimum) | The Dustbowl 62 m, the Shire 66 m, the Big bowl 72 m (the village 50 m and Bridgetown 65 m are unchanged) | ICC 59.43-82.29 m |
| Spin turn (X3) | Off-spin and leg-spin about 11 degrees (19-21 on the Dustbowl) | x0.4: about 4.5 degrees (8.3 on the Dustbowl) | Big real turn 5-6 degrees (Moeen Ali 5.2, Indore 4.8) |
| Spin pace | Off-spin and leg-spin 76-79 km/h | 83-85 km/h | Test spinners 84-90 km/h |
| Seam off the pitch (X6) | Median 0.22-0.49 degrees (0.15 on the Dustbowl) | Seam x1.3 and the Dustbowl multiplier 0.6 to 1.0: median 0.49-0.70 | 0.5-1.3 degrees |
| Input timing (X5) | A swing applied at the last tick already run: on average 10 ms early at 60 fps and 19 ms at 30 fps | A swing applies at the tick of its event, less a 12 ms allowance (never before the frame's first tick). The log keeps the tick it applied at, so the server replays it unchanged | The Smash S6 proposal |
| Defensive edges | A defensive edge off a ball that had pitched could never be caught (a comment swallowed `B.bounced = false`) | A defensive edge can carry to a catcher | |
| Timing spread | 36 / 38 ms (pace / spin) | 43 / 45 ms: a game lever, so scoring holds with the real bat speed and drag | Real elite batters work in 4-5 ms |
| Overthrow roll | x1.0 | x1.1: the Beginner overthrow stays at its Grok size | |

## What the player sees

| Measure | Before | After |
|---|---|---|
| Perfect straight drive | 147 km/h, four | 137 km/h, four |
| Perfect lofted drive | 162 km/h, six | 151 km/h, six |
| Perfect slog | 131 km/h, six | 122 km/h, six |
| Slowest six at 40 degrees | 101 km/h (60 m) | 109 km/h (66 m) |
| A good-length ball at the stumps | 0.47-0.72 m | 0.44-0.72 m |
| A bouncer pitched 10.5 m out at 135 km/h | head height | chest height (a bouncer now pitches about 11 m out) |

Difficulty (the qa_tiers human bot: 32 ms timing noise, 10 percent impatient slogs; runs per ball / out percent; the design targets in brackets):

| Tier | Before | After |
|---|---|---|
| Beginner | 2.27 / 0.0 (2.1 / 1) | 2.13 / 0.3 |
| Intermediate | 1.46 / 5.8 (1.6 / 6) | 1.38 / 5.1 |
| Advanced | 1.27 / 10.1 (1.2 / 10) | 1.23 / 9.7 |
| Elite | 0.92 / 15.8 (1.0 / 15) | 0.88 / 13.4 |

Sixes need better timing now. A batter who lofts every ball keeps about 60-80 percent of the Grok build's sixes (Beginner 159 to 117, Elite 111 to 73 per 800-1,200 balls); the rest go for four.

## Tests changed with it

- `qa_core.js`: the matrix's bouncer pitches 11.0 m out (it was 10.5 m), because with drag a 10.5 m ball reaches the batter at chest height.
- `test.js`, "no clustering": the catcher who dropped a catch, and a chaser stopped by a misfield, are not counted (they ran before the re-plan). The new physics produced one such play in 3,318.
- The Sixes browser logs (`api/fixtures/sixes-browser-*.json`) are gone: Nelson, 2026-10-24, keeps no old replays for either game, so a sim change needs no new fixture (575e547). The Sixes rule tests in `api/replay-test.js` stay.
- `placement.test.mjs`: compares the Grok field layouts at the Grok rope (60 m).

## Deploy note

The server replays a ranked daily with `sixes/prototype` from its own deploy (`api/_lib/replay/sixes.js`). Deploy the API from the same commit as the game, or every ranked daily from the new game fails its check.
