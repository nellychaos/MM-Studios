# Scout Smash: greybox tennis prototype

A physics and mechanics test for Scout Smash, the tennis game in the Scout family (Scout Sixes is the cricket game). Plain JS, no build step, no dependencies.

## Run it

```
python3 -m http.server 8765 --directory .
```

Open http://localhost:8765/ for the game and http://localhost:8765/lab.html for the Rally Lab. URL flags: `?play` skips the menu, `?demo` lets a perfect-timing bot play as Scout, `?debug` opens the debug panel.

Tests: `node test.js` (physics, shot model, rules, scoring, footwork, strokes, opponent variety, AI, determinism, balance). Balance sweep: `node tools/balance.js 25 clay` (a 25 ms timing-noise bot against every opponent on one surface).

## Controls

The assist always runs Scout to the ball. WASD has two meanings, shown by the ring around Scout:

| Phase | Ring | WASD |
|---|---|---|
| The ball goes away (your hit until theirs) | Blue: POSITION | Hold W to rush the net, S to drop back, A/D to shade. Let go and Scout holds that spot |
| The ball comes to you (their hit until yours) | Orange: FOOTWORK | W = step in, take it on the rise (more pace, smaller window). S = drop back, let it fall (more time and topspin). Tap A/D = stance (away from the ball = open, cross-court; toward it = closed, down the line); a tap never moves Scout. Hold A/D early to run round the ball. From 0.35 s before contact the feet are SET: W/S/A/D then change the stroke but not where Scout stands |

- **Split step:** be still when the opponent hits. Still moving with keys held = wrong-footed (+0.22 s to react).
- **Dive:** double-tap toward a ball the assist marks as out of reach. More speed and reach, an automatic weak block, then about 1 s on the floor.

| Swing | Mouse / touch drag | Keyboard |
|---|---|---|
| Aim, pace, timing | Direction = aim, length = pace, release = swing | Hold to load pace, release to swing, arrow keys aim |
| Topspin | Whip the end of the drag upward (harder whip = more spin, less pace) | J (O = heavy topspin) |
| Flat | Stop before you release | I |
| Slice | Hook back down at the end (or hold Shift) | K |
| Drop shot | Short drag with a hook, or a tiny tap | U (or a quick tap of K) |
| Lob | Drag toward yourself | L |
| Serve position and footwork | Before the toss: hold A/D to walk along the baseline (centre mark to singles sideline); tap W = flat (toss in front, 5% more pace, 0.85x window) or S = kick (toss behind the head, 1.25x window). During the toss: tap A/D = slice. Without footwork, Shift = slice and flick up = kick | (WASD as for the mouse) |
| Serve | Click or Space to toss, drag and release near the top. Left/right = wide or T | Space, then J flat / K slice / L kick |

Each stroke has its own timing window (half-volley 0.6x, flat 0.75x, topspin 1x, slice 1.15x). A flat ball from below 0.75 m needs lift, so it gets extra height scatter; topspin cancels it. Hitting while still running adds scatter. Other keys: C camera, G debug, Z slow-mo, Esc menu.

## Sound, animation and the living ball

- **Sound** (`audio.js`, synthesised with WebAudio, no files): racquet strike (pitch and weight follow pace; frame shots clack; slice and touch are softer), a bounce for each surface, net thump and net-cord tick, fence rattle, shoe squeaks on hard court and scrapes on clay, a toss whoosh, line calls, and a crowd that builds through a long rally, says "ooh" at net cords and applauds after the point. M toggles sound.
- **The ball keeps living:** a ball into the net slows in the mesh and drops on the hitter's side; a ball that catches the tape pops up and trickles over or falls back depending on where it met the tape. After a fault, a miss or the end of a point, the ball carries on flying, bouncing and rolling, and rebounds off the back and side fences. A ball that hits a fence on the full is out.
- **Change of ends** (real rules: after odd games, at the end of a set with an odd number of games, every 6 points in a tiebreak): the players walk past each other round the net post while the camera swings 180 degrees. The stadium (umpire's chair, scoreboard, end boards) swaps sides, so you can tell which end you are at.
- **Animation:** Scout's movement clips in 3D (walk, run, sprint, braking steps and a hop-turn, dives, a clay slide, celebrate, groan and dejected); in 2D a running bob and legs; ears on springs (they flop with movement and droop after a lost point), a split-step hop when the opponent strikes, celebration hops, swing trails, net wobble, ball squash on the bounce, clay dust and ball marks that stay for the point, grass flecks, and a small camera shake on smashes and frame shots.

## Practice drills

Pick a drill in the menu ("Practice drill"). The ball machine feeds 10 balls that show one pattern, and the drill counts a ball as good only when it lands in and you played the pattern. 5, 7 and 9 good earn 1, 2 and 3 stars, and your best score is saved on the device.

| Drill | Feed | Counts as good when |
|---|---|---|
| Rally: deep topspin | Rally balls | It lands past the service line |
| High ball: drop back | High kicking loopers | You pressed S, or met it below 1.5 m |
| Short ball: step in | Short balls | You pressed W and hit flat or above 108 km/h |
| Low slice: lift it | Low skidding slice | You did not hit it flat |
| Wide ball: open stance | Wide forehands and backhands | It goes cross-court |
| At the net: volleys | Passing balls, Scout starts at the net | You took it before the bounce |
| Drop shot touch | Mid-court balls | It lands within 4.5 m of the net |
| Serve: first serve in | (you serve, deuce and ad alternate) | The serve lands in the box (no second serve) |
| Second serve: kick it in | (you serve) | A kick serve (S footwork) lands in the box |

The checks live in `sim.drillCheck`. In the tests, the reading bot scores 19-20 of 20 on the high and short drills and the neutral bot scores 0, so each drill measures its pattern.

## Daily Tiebreak, menus and phones

- **Title screen** in the Scout Sixes layout: the Scout Smash logo (the logo set from `assets/ui/logo`, made when Sixes was called Scout Smash), today's Daily Tiebreak card with the day streak, a "New to Scout Smash?" card that starts the drills, Walk on court, Practice / Best results / Kit and match, How to play / Rally Lab / Settings, "Published by MM Studios". A demo rally on today's court plays behind it.
- **Daily Tiebreak** (`daily.js`): one opponent, surface and seed per UTC day, the same for every player (Daily #1 = 2026-10-20). A tiebreak to 7. Only the first completed attempt counts; replays are marked practice. The day streak counts days in a row with a daily played (the Sixes rule). The result card shows the score, a point strip (a filled square per point won, an open one per point lost, grouped by change of ends), the helper level, racquet and strings, and a Share button (the phone share sheet, or the clipboard) with no emoji. Results live on the device until MM Studios accounts exist.
- **Stats** (`stats.js`, the Stats link on the title and "Your stats" on each result; it took over the old Results screen): the daily from the core's records (days played, wins, win rate, the day streak and the best streak, the best score, a calendar of the last 30 days, the last 10 dailies), matches (played, won, the best win against the highest tier, head to head against every opponent), shots per match (winners, errors, aces, double faults: the last 10 as bars, their average against the 10 before, and the average of the whole log), personal records (the fastest serve that landed in, the longest rally, the most aces in a match) and the drill stars. Device only. `game.js` writes one compact record per finished match or daily to `sm_match_log` (the last 200) and keeps the all-time head to head and records in `sm_records`, so they outlive the log. The serve and rally come from each point's sim log (`Stats.notePoint` in `onResult`).
- **The Jumbo Ears Tour, achievements and the locker** (`progress.js`, `PROGRESSION.md` section 2a; the top row on Practice): 7 stops and a final (The Chompionships), each with a format, a goal and 3 stars; seasons after the final, one format longer; 20 achievements; Scout's locker of souvenirs, item colours, celebrations and titles. Looks only: nothing reaches the sim, and nothing calls the daily store. The save is the core's `mms.progress.smash` (`../core/mm-studios-progress.js`). `game.js` reads each point and match after the fact (`PR.prePoint`, `PR.point`, `progMatchOver`); in a ranked daily the awards wait for the result card. `render3d.js` `setScout` puts the worn items on Scout and plays his celebration.
- **Phones**: a floating left-thumb pad (touch anywhere in the lower-left) drives WASD, a swipe anywhere else is the swing (both at once), a tap tosses and moves on; a double-tap on the pad dives. Cam / Sound / Menu buttons sit top right. In portrait the camera widens so the court fits, panels wrap, and the coach and prompts use pad wording.

## Surfaces and tempo

Grass plays fast and clay slow, from two real effects: the bounce (grass: low COR and low friction, so the ball skids through low and keeps its pace; clay: high friction, so the ball grips, slows and sits up) and court position (players hug the baseline on grass and play from well back on clay, so they meet the ball earlier or later). `node tools/tempo.js steffi` measures it: about 1.5 s between shots on grass, 1.75 s on hard and 2.0 s on clay. Each legend also has a favourite surface (`comfort` in the opponent config): Pete Hopras and Martina are at home on grass, Bjorn Boing and Michael Chomp on clay.

Racquet names are puns on the real brands: Cabbagehead Speed MP 100 (Head), Wilsnout Pro Stalk 97 (Wilson), Rabbolat Pure Hare-o 100 (Babolat) and Prance Hyper Nibbler 110 (Prince). The balls are SLAZENGRAZER (grass), DUNLOPEAR (hard) and PENNY BUN (clay). Names rule (Nelson, 2026-10-21): every name is unique, funny and not repetitive; no name part is used twice across players, racquets and balls.

## Difficulty is a helper, not a feature list

Every tier has every shot and mechanic: footwork, positioning, split step, dive and swing shapes. The tier only changes how forgiving it is (`config.guides`). By default the helper matches the opponent's tier, and the menu can override it.

| Helper | Timing window | Timing turn | Sweet spot | Stroke window gaps | Penalties (low ball, running, wrong foot) | Guides | Coach |
|---|---|---|---|---|---|---|---|
| Coach (Beginner) | 1.6x | 0.5x | 1.4x | half | 0.4-0.5x | path, ring, bounce | reads the ball and tells you the pattern, then reviews your shot |
| Hints (Intermediate) | 1.45x | 0.6x | 1.3x | three quarters | 0.6-0.65x | path, ring, bounce | names the ball (HIGH BALL, SHORT BALL...) |
| Light (Advanced) | 1.05x | 0.9x | 1.05x | full | 0.9x | bounce only | reviews your shot afterwards |
| Off (Elite) | 1x | 1x | 1x | full | 1x | none | none |

The measured curves for each helper (and the bots that measure them) are in `DIFFICULTY.md` at the repo root; `node tools/difficulty/check.js` locks them.

The coach and the reading test bot use the same read (`sim.readBall`): high ball = S and whip up, short ball = W and flatten it, low ball = lift it, wide ball = open stance cross-court, rally ball = deep topspin.

## Opponents send different problems

Each opponent has a neutral-ball shot mix (rally, heavy topspin, flat, slice, short angle, deep moonball). `node tools/variety.js` prints what each one sends Scout. On hard court the median contact height is about 0.86 m against Steffi Grass (flat and slice) and about 1.77 m against Bjorn Boing (heavy topspin). The test bot that reads the ball (S against high balls, W on short balls, lift on low balls, flat on comfortable balls inside the court) beats the neutral bot against Borg and Chomp, 58% to 49%.

## Files

| File | What it holds |
|---|---|
| `config.js` | All tuning: court, ball, surfaces, racquets, hitting, serve, guides, opponents, formats |
| `physics.js` | Ball flight (drag, Magnus), bounce (COR + friction with grip), net, fences, shot aiming solver. Pure, deterministic |
| `racquet.js` | Racquet impact physics: effective mass, apparent COR, pace, spin, twist, strings and tension. Pure, deterministic |
| `sim.js` | One point: serve, faults and lets, rally rules, movement assist, two-phase WASD, split step, dive, contact model (`shotModel`, `serveModel`), opponent AI with shot mixes, demo bot (`read: true` = reads the ball) |
| `scoring.js` | Tennis scoring: deuce and advantage, tiebreaks, sets, break/set/match point calls |
| `game.js`, `index.html` | The 2D greybox renderer (perspective, five cameras), input, HUD, overlays, screens, match flow |
| `render3d.js` | The three.js renderer: the Scout model with toon shading, sim-timed stroke clips, the stadium. It draws the world; `game.js` keeps drawing the overlays on top with the same camera |
| `assets/scout/`, `tools/sync_scout.sh` | A copy of the Scout model, clips and rig runtime. The source of truth is `../art/scout/` (the art session). Run `sh tools/sync_scout.sh` to copy the newest export |
| `touch.js` | The phone thumb pad |
| `camera.js` | The camera maths (the view, the projection, the Broadcast camera and the two ends of the court on screen), shared by `game.js` and the layout tests |
| `tutorial.js` | The guided first match (`ONBOARDING.md`): the Smash steps. The step runner, ghost hints and step card are the core guide kit, `../core/mm-studios-guide.js` |
| `progress.js` | Progression (`PROGRESSION.md`): the tour stops, the achievements, the unlocks, and the facts each point and match give them. The store and the screens are the core's (`../core/mm-studios-progress.js`, `UI.ladder`, `UI.achievements`, `UI.locker`, `UI.earned`) |
| `../core/` (MM Studios core) | The daily rules, device and server storage, the title, result and board screens, and the share text. See `core/CORE.md`. `config.js` `api` is the API path; `tools/build_playtest.sh` sets it to `false` for a static build, so every daily rule runs on the device and no requests go out |
| `daily.js` | The old Daily Tiebreak helpers. The game no longer loads it; `test.js` and `core/conformance.js` keep it as the reference for the daily picks and seeds |
| `lab.js`, `lab.html` | Rally Lab: side view, top view with scatter, timing sweep, surface and racquet comparisons |
| `test.js`, `tools/balance.js`, `tools/variety.js`, `tools/tempo.js` | Checks, the balance sweep, what each opponent sends Scout, and rally tempo per surface |

## How the model works (short version)

- **Ball:** drag `kDrag = 0.0206 /m` (Cd 0.55) and Magnus lift `CL = S / (1 + 2S)`. A 180 km/h serve reaches the box in 0.43 s and keeps 70% of its speed.
- **Bounce:** vertical COR per surface, then sliding friction that can grip (hollow-sphere spin transfer). Grass: low COR, low friction, so slice skids. Clay: high COR, high friction, so topspin kicks up and the ball slows.
- **Contact:** the ball crosses the player's contact plane. Timing error turns the shot (3 rad/s, scaled by guides). Off-centre distance on the strings (lateral, height, timing) sets quality, pace loss and random scatter. Beyond the racquet head is a frame shot.
- **Aim:** the solver finds the launch angle that lands on the target with the chosen pace and spin. If that path hits the net, it takes the lowest angle that clears the net, so a hard flat ball at a short target goes long.
- **Racquets** (`racquet.js`, after Brody and Cross): each racquet has a real-style spec sheet (strung mass, balance, swingweight, twistweight, stiffness, head size, string pattern) plus a string type and tension. The ball meets the strings at an impact point: along the axis (too far from the body = toward the tip, cramped = toward the throat, late = lower) and across it (a small random spread that grows on awkward balls). There the racquet has an effective mass Me (1/Me = 1/M + b^2/I_cm + v^2/I_twist), which sets the apparent COR e_A = (e Me - m)/(Me + m): about 0.41 at the head centre and 0.45 at the power point 3 cm toward the throat. Outgoing pace = e_A x incoming pace + (1 + e_A) x head speed at the impact point (the head is faster toward the tip, so on a serve the power point moves 1 cm toward the tip). Spin comes from the swing path sliding up or down the ball (the drag shape sets the path from 3 to 40 degrees), part of the incoming spin, and the string grip. Off-axis hits twist the face (the ball goes high or low, less with more twistweight); hits toward the tip push the ball and toward the throat pull it. The string bed is liveliest in the middle; flexible frames lose more energy away from the node. Looser strings add a little power and launch, and cost control. The Rally Lab draws the whole string bed as a map of pace kept.
- **AI:** each opponent plans an intercept, picks a shot by style and situation, and commits its contact plane to the plan. Its error grows with stretch, incoming pace, awkward height and time pressure.

## Known gaps (greybox)

- The test bots do not feel time pressure, so grass rallies stay long in the balance numbers even though the tempo is faster. A human player feels the rush.
- Mouse drag mapping assumes the Broadcast or Follow camera.
- The drag-shape thresholds (whip ratio 1.3, stop ratio 0.35, hook 5 px) are first guesses and need a playtest.
- No change of ends, no doubles, no wind, no sound, no art. Scout is a capsule with ears.
- No shared leaderboard yet: daily results stay on the device. The sim is deterministic, so a server can replay a seed plus an input log to verify a score.

## The 3D renderer

- **On by default.** Settings > Graphics switches to the 2D greybox, and `?2d` forces it for one visit. In 2D mode the page does not download three.js or the model. If WebGL or the network fails, the 2D renderer draws everything.
- **three.js 0.170.0**, shipped with the game in `assets/vendor/three-0.170.0/` (no CDN), through an import map in `index.html`. No build step. Sim coordinates map to three.js as `(x, y, z) -> (x, z, -y)`.
- **Scout** is a mesh-only LOD (`scout_lod0.glb` on desktop, `scout_lod1.glb` on phones) plus `scout_clips.glb`, a copy of art/scout's `scout_clips_tennis.glb` with every clip Smash plays (`tools/sync_scout.sh`). The game falls back to the full `scout.glb` if either file fails. The look is MeshToonMaterial with two bands, a rim light and an inverted-hull outline. Each opponent (and the ball machine's feeder) is the same model with its own fur and inner-ear colours: `look` on each opponent in `config.js`, applied by `setLook()`. The game draws Scout at 1.45x the model size (`SCOUT_SCALE`): the model's short limbs then meet the sim's human contact heights (forehand about 1.0 m, serve 2.75 m with the rig's contact warp). During a stroke the clip keeps its own eye line; the look-at runs only between strokes.
- **Clips:** forehand, backhand, backhand slice, forehand and backhand volley, smash and serve. The clip is chosen from the plan when the swing starts, by the same rules as the sim's `strokeOf` (a ball above `smashZ` on the volley = smash; a volley = volley; a backhand slice = backhand slice; a groundstroke met below 0.74 m = `forehand_low` or `backhand_low`, which meet the ball at 0.46 / 0.48 m), and kept through the follow-through.
- **Movement clips** (`updatePlayer`, in this order: a stroke, the dive, a reaction, a turn or slide, walk / run / sprint, the ready loop). A stroke wins over movement until 0.3 s after contact; then a run back takes over. The clips run in place and the sim moves the root. Below 3 m/s, when at least three quarters of the motion is sideways to the net, Scout plays `shuffle_L` or `shuffle_R` facing the net (a tennis player keeps the chest to the net). Otherwise walk, run and sprint are chosen by ground speed (with hysteresis), and the clip rate is the sim speed over the clip's `speed` x `SCOUT_SCALE`, so the feet do not slide (a loop plays over its keys from frame 1 at 1/30 s to its last frame, which repeats frame 1, so it never holds a pose); the body turns toward the run and back to the net for a stroke. Moving backwards at a walking pace plays the walk in reverse, facing the net. A hard stop from a sprint plays the braking steps of `run_turn`; if the run reverses, the clip continues into its 180-degree hop-turn. On clay a hard stop (the venue's slide-mark rule) plays the start of `slide`. The sim dive plays `dive_L` or `dive_R` (Scout's left or right) from the dive start, with the paw warped to the ball at the clip's contact event. After a point the winner plays `celebrate` and the loser `groan` (an error) or `dejected` (beaten by a winner), once the player is at rest. Movement runs on sim time, so slow motion and pause stop the feet too.
- **Strokes are timed by the sim, not the clock.** Every stroke clip is scrubbed so that the clip's contact frame (from `scout_anims.json`) lands on the tick the sim makes contact: the real contact once it has happened, before that the plan's crossing tick, the AI's timed swing or the toss (`contactOf` in `render3d.js`). An early or late swing still meets the ball on screen. The rig runtime then bends the arm toward the contact point (contact warp); a gap larger than the arm can take (the smash and serve heights) moves the body a step, and up off the ground on a serve or smash. `MECHANICS.md` at the repo root has the measurements (`node tools/mechanics/run.mjs`).
- **The stadium** turns 180 degrees at the change of ends; the court does not. A stand the camera sits in or behind is hidden, as a TV camera in the stands never shows the seats under it (the Follow camera is 6.5 m behind Scout, and the Broadcast camera is behind the end stand).
- **The venues** are being redesigned by the venue art session into `venue3d.js` (`art/venues/STYLE.md`). The current stadium in `buildWorld` is a placeholder.
- **The kit** comes from `kit3d.js` (the venue art session's module; spec `art/kit/KIT.md`): each player's racquet (with its strings) on the `hand_R_prop` socket in place of the model's `prop_racquet`, rebuilt when the racquet, the strings or the opponent changes; the ball style for each venue (the practice ball for drills and the machine), spun with the sim's spin axis; and the racquet picture in Kit and match.

## Phones

- **App icons:** option D from `art/icons/BRIEF.md` (Scout with a racquet on the plate), made by `art/icons/make_icons.py`, with a maskable icon for Android and a 32 px favicon.
- **Service worker (`sw.js`):** on the live https site only (`?sw` turns it on locally, `?nosw` off). Code and pages are network first, so a deploy shows at once; art and the pinned three.js files come from the cache and refresh in the background. The game opens offline after one visit. The build stamps the cache name with the commit, so each deploy starts fresh caches. Kill switch if it ever misbehaves: deploy a `sw.js` that calls `self.registration.unregister()` and deletes all caches.
- **Weak signal:** each model file gets three tries with a pause; if 3D still fails, a toast says the game runs in 2D.
- **Frame rate:** the pixel ratio steps down by 0.25 (to 1x) when the frame rate falls below about 45 fps, and back up when it is smooth for 6 s. Settings shows the last frame rate and resolution, for real-phone checks.
- **Haptics:** a short vibration when Scout hits the ball (Android; iOS has no web vibration).
