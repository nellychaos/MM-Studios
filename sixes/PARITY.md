# Scout Sixes: parity with Scout Smash

Audit of the live Sixes (build `v26.2-share`, 2026-10-17, Vercel deployment `dpl_DUu4vErdXZwYuwZy1c7Cxp6meXrr`, recovered unchanged in commit `bca4b33`) against Scout Smash (`main` `ff136fc`). Written 2026-10-21 for Nelson's approval. Nothing below is built yet.

## What the live Sixes is

| Part | File | State |
|---|---|---|
| Tuning | `config.js` (27 KB) | Readable source. 6 bowlers in 4 tiers, 4 grounds (nets, subcontinent, english, aussie), 3 bats with real specs, full field settings (Test and T20 presets), fielding errors, catching, running |
| Sim | `sim.js` (97 KB) | Readable source. Deterministic, 240 Hz, every random roll is `hash01(seed, tick, salt)`. Swing, seam, drift, dip, turn, bounce per bowler and ground; bat physics (mass, balance, sweet spot, edges, COR); LBW, bowled, caught, stumped, run out; 11 fielders with throws, backing up and overthrows |
| Input | `shotinput.js` (15 KB) | Readable source. Footwork (W/S weight, A/D shuffle), the drag-to-stroke grammar, the tier assists |
| Game loop and 2D overlay | `main.js` (83 KB) | Readable source. Cameras, HUD, shot preview, guides, demo bot, slow motion, the feedback card |
| 3D renderer, menus, tutorial, nets UI | `app3d.bundle.js` (1 MB) | **Minified. Its source is not on this computer.** `~/scout-smash-v22/prototype/src/` holds an older version of the same modules |
| Sound | `assets/audio.bundle.js` and 30 `.ogg` files | A bundle plus CC0 samples (`assets/LICENSES.md`) |
| Art | `assets/models/scout.glb`, `fielder.glb`, photo textures, lightmaps (`assets/textures.js`, 2 MB) | The older Scout and a separate fielder model; the old venue look |

The old test file (`~/scout-smash-v22/prototype/test.js`, 61 checks) runs against the live sim: 58 pass, 3 fail (the three that predate the v26 footwork change).

## Parity table

State: **Has** = Sixes already has it. **Part** = has some of it. **None** = missing.

### Sim and physics

| # | Smash feature | Sixes today | State | Plan |
|---|---|---|---|---|
| 1 | Deterministic fixed-step sim, seeded randomness, replay check | 240 Hz, `hash01` rolls, `Sim.run(C, seed, bowler, events)` replays | Has | Keep. Add a replay test of a whole ranked innings from its input log |
| 2 | Real ball and impact physics | Swing, seam, drift, dip, turn, bounce COR and friction per ground; bat mass, balance, sweet spot, edges, COR (`batKit`) | Has | Keep. This is the Sixes feel. No retune unless a test shows a fault |
| 3 | Pure contact model (`shotModel`): geometry + timing + intent in, target, pace, error and 1-sigma scatter out; the game and the lab call the same function | `Sim.predict`, `collide`, `contactGeom` exist, but the contact runs inside `step` | Part | Add `Sim.shotModel()` as a pure wrapper over the existing contact code, used by the game, the coach and the lab |
| 4 | Opponent AI and tiers | 6 bowlers with variations, jaffas and pace changes; fielders and keeper with deterministic errors | Has | Keep. Check NOTES.md lesson 3 (commit the AI to its plan) on the fielders |
| 5 | Balance bot (25 ms timing noise, win rate per opponent) | None | None | `tools/balance.js`: runs and wickets per 12 balls for a 25 ms batter against each bowler and ground |
| 6 | Reading bot against a neutral bot (proves that choices matter) | None | None | In `test.js` and `tools/balance.js`: a bot that reads line and length beats a bot that always drives |
| 7 | `node test.js` with PASS/FAIL lines | Not in the live build. 61 old checks, 58 pass | Part | `sixes/test.js`: port the old checks, fix or retire the 3 stale ones, add daily, input log, replay and core checks |

### MM Studios core (daily, storage, screens, share)

| # | Smash feature | Sixes today | State | Plan |
|---|---|---|---|---|
| 8 | One daily per UTC day, the same for every player (`core/games.js`) | "Daily Field" uses the fixed seed `20261015` every day, and the player picks the ground, the bowlers and the bat. It is the same puzzle every day and it differs between players | Part | The registry picks today's ground and bowling attack from the date; the seed comes from the date. The player picks only the bat and the helper level |
| 9 | The first attempt that starts is the ranked one; an open attempt closes after 30 minutes | Every completed innings counts for the streak and the bests | None | `MMStudios.localStore` / `serverStore` with `game: 'sixes'` |
| 10 | Input log with sim ticks; ranked play turns off slow motion, demo and debug | "Copy feedback info" copies the seed and the last ball | None | Log every `Sim.input` event with its tick and ball number. Ranked turns off bowled slow motion, `?demo`, `?debug` and `?assist` |
| 11 | Title screen from the core | Its own title in the same layout (Smash copied it from Sixes) | Part | `MMStudiosUI.title` with the Sixes logo set, the venue scene behind it |
| 12 | Result card with a share button, share text with no emoji | The innings scorecard (verdict, total, fours, sixes, dots, strike rate, batters, bowlers, over by over). No share button | Part | Keep the scorecard as the Sixes result detail. Add the core result card and share: `Scout Sixes #3 · Daily Field`, `Melbourne · Curtly Ambrabbit`, `27 for 2 off 12 balls`, `1 . 4 W 6 . 2 1 . W 4 6` |
| 13 | Boards (Today, Friends, Clubs, Week) | "Your best innings", top 8 on the device | Part | `MMStudiosUI.board`. In a static build it says the boards are not in this build yet. Keep "Your best innings" as a personal list |
| 14 | Streak from saved results; old keys migrated | `ss_streak`, `ss_streak_day` | Has | The core already carries `ss_streak` into the shared streak, on the same origin only (see hosting) |

### Renderer and art

| # | Smash feature | Sixes today | State | Plan |
|---|---|---|---|---|
| 15 | three.js 0.170 from an import map, ES modules, no build step | A minified bundle with three.js inside; no source | None | New `sixes/render3d.js` in the Smash pattern. The 2D overlay from `main.js` stays on top with the same camera |
| 16 | The Scout model: toon, crease outline, rim, face morphs, 1.45x scale | An older Scout model | None | `art/scout/scout.glb` through the Smash `toonFrom` and hull code. Scale to be measured against the Sixes contact heights (1.45x is the tennis value) |
| 17 | Strokes timed by the sim (clip contact frame on the contact tick) and the contact warp | Procedural batting IK in the bundle | None | Clips plus the warp. Only `bat_stance` and `cover_drive` exist. The other strokes, the bowler, the fielders and the runners need clips (request list below) |
| 18 | The venue style (`venue3d.js`) | Photo textures and lightmaps | None | `buildVenue(THREE, 'kolkata' / 'nw8' / 'mcg')` in a parent group turned 180 degrees (Sixes has the batter at y = +10, the module at y = -10). The nets ground is not built yet (request) |
| 19 | The kit style (`kit3d.js`) | Bats and balls in the old style, inside the bundle | Part | Cricket bats, balls, stumps and bails in `kit3d.js` style (request to the venue art session) |
| 20 | Ball readability: ring, 6 px minimum, sightscreen | Red ball on a tan pitch | None | `decorateBall`, `ballMinSize`, the venue's sightscreen |
| 21 | Opponent model | Bowler, keeper, 9 fielders, umpires, non-striker from `fielder.glb` | Has (old art) | Scout clones in cream (SIXES-SPEC section 4); the far fielders on `scout_lod2.glb` to hold the phone budget |

### Phones, sound, practice, tools

| # | Smash feature | Sixes today | State | Plan |
|---|---|---|---|---|
| 22 | Phone touch controls | Footwork pad, drag to swing, two-finger leave, RUN and BACK buttons | Has | Keep |
| 23 | LOD1 and `scout_clips.glb` on phones | Quality tiers (low, med, high) | Part | LOD1 and the clips file on phones, as Smash |
| 24 | Web manifest, icons | Manifest, icons, launch images, OG image | Has | Keep |
| 25 | Sound | Samples, crowd, fielder calls, volume sliders | Has | Keep the Sixes sound (a different method from Smash, the same feature) |
| 26 | Drills with a coach and 1-3 stars | Nets: pick the delivery or a drill, a ghost shot map after every ball, and a Tutorial | Part | A coach that reads each ball (full: drive; short: back foot; wide: leave or cut), and stars and a best score per drill, saved on the device. Keep the Tutorial and the ghost map |
| 27 | Lab page | `shotlab.html` existed in v22, not deployed | None | `sixes/lab.html` on `Sim.shotModel`: side and top view, a timing sweep, scatter, and "four or six N% of the time" |
| 28 | Helper levels are difficulty, not features; Pro and Assisted boards | The tier sets the bowlers and the guides together | Part | Split them: the daily fixes the bowlers; the helper (Coach, Hints, Light, Off) sets only the windows and guides. Pro and Assisted boards as Smash |
| 29 | Equipment choice in the record | 3 bats with physics | Has | Keep. The daily record stores the bat |
| 30 | `tools/build_playtest.sh` | None | None | `sixes/tools/build_playtest.sh` in the Smash pattern |
| 31 | `README.md` | None in the build | None | `sixes/README.md` |

## Names to fix (legal)

| In the live build | Change to |
|---|---|
| "Boxing Day Test", "MELBOURNE · BOXING DAY" | "Melbourne Test" |
| "Kookaburra" (the Melbourne ball), "Dukes red ball" (London NW8) | The parody ball names (Hopaburra already exists; a new one for London) |
| `pitchChar.ref`: "Eden Gardens", "Lord's", "MCG" (comments only, not on screen) | City names |
| Parody names not in `LEGAL-NAMES.md`: Jasprit Bunrah, Anil Bunble, Wasim Hakram, and the team sheet (Adam Gilchrabbit, Alastair Cookbun, Herschelle Gibunny, Ian Bellbunny, Jacques Kallhop, Paul Collingwarren, Rahul Dravidbun, Ravi Jadhopa, S Dhonibun) | Report to the platform session for the legal brief |

## Requests to other sessions

**Scout model session (`art/scout/`): cricket clips.** Each with a contact frame and `contact_time`, as the tennis strokes:

1. Batting strokes: forward defence, back defence, straight drive, on drive, leg glance and flick, square cut, late cut, pull, hook, back-foot punch, lofted drive (slog), and the leave (bat raised).
2. Running between the wickets: a run cycle with the bat, a turn, a dive to make the ground.
3. Bowler: a pace run-up and delivery, and a spin delivery, with the release frame marked.
4. Fielders and keeper: ready crouch, a run cycle, a pick-up and throw, a catch (chest height, high, dive), the keeper's crouch and take.
5. Celebrations: a raised bat (fifty), and the existing face morphs.

**Venue art session (`art/venues/`, `art/kit/`): cricket kit and the nets.**

1. `kit3d.js`: the three bats (Hopaburra Kahuna Carrot, Grey-Nibbles Scoop Hop, MRB Burrow Force) on `hand_R_prop`, a ball per ground (red Test ball, white T20 ball, a practice ball) with a seam that spins, stumps and bails, and a bat hero picture for the bat menu.
2. `venue3d.js`: the nets ground (SIXES-SPEC section 7 says it is not built).

## Order of work

1. Layout and names: split the live files into `sixes/` source the repo can read, write `README.md`, fix the names above.
2. Tests first: port `test.js`, add `tools/balance.js` and the reading bot, so the rebuild cannot change the feel without a failing line.
3. The core: today's daily from the registry, the ranked attempt, the input log, the title, result and board screens, the share text.
4. The renderer: `render3d.js` with the venues, Scout, the cream cast, the ball rules, and the clips that exist (more clips drop in as they arrive).
5. Practice: the coach, drill stars, the lab page.
6. Phones: LOD1 and clips, a budget check on the phone tier.
7. The build script, then publishing (a separate plan, needs Nelson's yes for each step).
