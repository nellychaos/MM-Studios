# MM Studios starter kit: build Scout Golf and Scout Football

This kit is the base for two new MM Studios games: a golf game and a football game, both starring Scout the rabbit. Build 80 to 90% of each game here. Nelson then brings the work back to the main games session, which makes it consistent with Scout Smash (tennis) and Scout Sixes (cricket) and ships it.

Base: the games repo at commit `6056590` (2026-10-26), the build that is live on https://mmstudios.games.

## What is in the kit

| Item | What |
|---|---|
| `repo/` | A full copy of the games repo, with history, on branch `base` (commit `6056590` plus this brief). It has no remote. Work here if you run on this Mac |
| `scout-games-base.bundle` | The same repo as one git bundle, for an agent on another machine: `git clone scout-games-base.bundle repo` |
| `scout-games-base.zip` | The tracked files only, with no history, for a tool that cannot use git |
| `STARTER-KIT.md` | This brief (also at `repo/STARTER-KIT.md`) |

Never push this repo anywhere and never add a remote. It belongs to Nelson's personal account. Commit locally.

## Read these first, in this order

1. `core/CORE.md`: the guide for every Scout game. It covers the shared rules, the design system, the Matchday menus, the game registry, audio, how a game uses the core, the input log and the API. It is the most important file in the kit.
2. `smash/README.md`, then `smash/`: the newest and cleanest game. Copy its structure.
3. The art: `art/venues/STYLE.md` (the venue and court style), `art/scout/ART_BRIEF.md` and `art/scout/RIGGING.md` (Scout and his rig), `art/kit/KIT.md` (props).
4. `MECHANICS.md`: how animation, the rig and the feel are measured and locked, and the faults already found and fixed.
5. `PLATFORM.md` and `CLUBS.md`: the server, the shared boards, the replay check and the club boards.
6. `NAMES.md` and `LEGAL-NAMES.md`: the parody names already used. New names must not repeat any part of them.

## What you can reuse as it is

| Part | Where | Notes |
|---|---|---|
| The MM Studios platform | `core/` | Identity, the daily and ranked rules, boards, clubs, the Matchday menus (`mm-studios-ui.js`), the guided first match runner and ghost hints (`mm-studios-guide.js`), progression (`mm-studios-progress.js`), the audio engine (`core/audio/`), the brand CSS (`core/brand/mm-studios.css`) |
| The game registry | `core/games.js` | Add one entry per new game: its daily rules, rank key, summary, share text and sanity check |
| Scout, the model | `art/scout/scout.glb`, `scout_lod0.glb` (desktop), `scout_lod1.glb` (phones), `scout_lod2.glb` | The Blender source is `art/scout/scout.blend`, with the build scripts in `art/scout/scripts/` |
| Scout's rig runtime | `art/scout/runtime/scout_rig.js` | Clip playback, blending, contact warp (capped), look targets, hand targets, springs. Smash and Sixes copy the model, the clips and the runtime into their assets with `smash/tools/sync_scout.sh` and `sixes/prototype/tools/sync_scout.sh` |
| Scout's clips | `art/scout/scout_clips.glb` (all), `scout_clips_tennis.glb`, `scout_clips_cricket.glb`, `scout_anims.json` (clip metadata, including `contact_time`) | 86 clips today, listed below |
| Venues | `smash/venue3d.js`, `sixes/prototype/src/venues/`, `art/venues/` | Stadium shells, crowds, the sky, lighting, the soft ball-size floor. Golf and football need new venues in the same style |
| Kit (props) | `smash/kit3d.js`, `art/kit/` | Racquets, bats, balls, `ballMaterial`, `spinBall`. Add clubs, a golf ball, a football and goal nets in the same toon style |
| Opponent items | `smash/cast3d.js`, `smash/CAST.md` | One signature item per opponent, skinned to rig bones |
| The site and API | `api/`, `hub/`, `index.html`, `tools/build_site.sh` | The API checks a ranked result by replaying the input log: see `api/_lib/replay/smash.js` |
| Build and tests | `smash/tools/build_playtest.sh`, `tools/build_site.sh`, `tools/perf.mjs`, `tools/smoke.mjs`, `tools/webapp_layout.test.mjs`, `tools/clubs_ui.test.mjs` | Copy the patterns for the new games |
| three.js | `smash/assets/vendor/three-0.170.0/` | Ship it with the game, never from a CDN |

### Scout's 86 clips today

adjust_gloves, backhand, backhand_low, backhand_slice, backing_up, backpedal, bat_stance, bdef, boundary_catch, bowl_pace, bowl_spin, bowled_react, bpunch, call_no, catch, caught_react, celebrate, celebrate_bat, cover_drive, cut, dejected, dive_L, dive_R, dive_catch_L, dive_catch_R, dive_drop_L, dive_drop_R, drop, fdef, field_ready, flick, forehand, forehand_low, fumble, glance, groan, high_catch, hook, idle, keeper_crouch, keeper_take, keeper_up, latecut, leave, ondrive, pickup_throw, pull, ready, run, run_bat, run_carry, run_catch, run_dive, run_slide_bat, run_turn, serve, shuffle_L, shuffle_R, signal_four, signal_out, signal_six, signal_wide, slide, slide_miss, slog, smash, split_step, sprint, sprint_carry, straight, stride, take_guard, tap_pads, ump_stand, volley_bh, volley_fh, walk, walk_bat, walk_brisk, walkback_bounce, walkback_fist, walkback_shake, walkback_shrug, walkback_strings, watch_through, wipe_brow

**New clips:** golf (address, backswing, downswing, follow-through, chip, putt, the putt read crouch) and football (shot, chip, curl, the run-up, keeper set, keeper dives, a celebration). If you can run Blender, author them with the scripts in `art/scout/scripts/` (`scout_clips.py`, `export_split.py`), in the same style. If you cannot, use the closest existing clip as a stand-in, and list every clip you need in `<game>/CLIPS-NEEDED.md`: the name, what it shows, its length, its contact frame and the bones that matter. The main session gives that list to the Scout model session.

## The two games: proposals to confirm with Nelson

These are starting points. Confirm the daily format with Nelson before you build the sim.

### Golf

- **Daily:** the same short course for every player each day, for example 3 holes (a par 3, a par 4 and a par 5) with fixed pins and fixed wind. The score is the strokes against par. The first go of the day is ranked, as in the other games.
- **Swing:** the Smash and Sixes grammar. The swipe direction aims, the swipe length sets the power, the release on the timing ring sets the strike quality, and the end of the swipe shapes the shot (a draw, a fade, height). Pick the club from a short bag.
- **Putting:** read the green (a slope arrow or a grid at the helper levels), then a short swipe for pace and line.
- **Physics:** carry with drag, spin (backspin, side spin), wind, then bounce and roll by surface (fairway, rough, bunker, green, water). It must be deterministic at a fixed tick rate, so that the server can replay the input log.
- **Opponents or cast:** parody golfers for a "playing partner" score to beat, each with one signature item.

### Football

- **Daily:** a set-piece challenge that is the same for every player each day. For example, "Daily Five": five free kicks or penalties against a parody keeper, with a wall on the free kicks. The score is the goals, then the shot quality as the tiebreak.
- **Strike:** the same grammar. The swipe aims, the length sets the power, the release sets the contact, and a curl at the end of the swipe bends the ball.
- **Keeper and wall:** the keeper reads the shot with human reaction limits (no wrong-way cheat dives, no perfect reads). The wall jumps.
- **Physics:** ball flight with drag and Magnus curl, the bounce, and the net. It must be deterministic for the replay check.
- **Cast:** parody keepers and players, each with one signature item.

## Rules every game follows

- **Copy:** no em or en dashes (write `14-60d` with a hyphen), no emojis, no exclamation marks in instructions, and no heading set in two colours. The label is "MM Studios". The register is sport, not gambling: no odds, bets or betting words.
- **Names:** parody names must be unique and funny. Do not run legal checks on them. No name part may repeat across players, kit, venues and boards in all the games (see `NAMES.md`).
- **Menus:** use the Matchday menus from the core (Today, Practice, Boards, You), not new menus.
- **Daily and replay:** a deterministic sim at a fixed tick rate. Record the input log as the core describes. Write a replay module in `api/_lib/replay/<game>.js` and add replay tests.
- **Phones first:**
  - test at 375x812 with touch;
  - on iOS home-screen apps, use the `html.mms-app` class rule, and size canvases from their own box (`clientWidth`, `clientHeight`), not from `innerHeight`;
  - keep the phone draw calls at 40 or fewer;
  - keep no long tasks over 50 ms in play.
- **Access:** support the core's Larger text, Reduce motion and High contrast options, and screen-reader labels.
- **Tests:** a `node <game>/test.js` suite, plus `npm test` in the repo. Lock the behaviour you build with tests.
- **Shared files:** prefer not to change `core/`, the rig runtime or the Scout art. If you must, list every change and its reason in `<game>/CORE-CHANGES.md`, so that the main session can reconcile it with Smash and Sixes.
- **Replies to Nelson:** write in ASD-STE100 Simplified Technical English. Use short sentences, the active voice and one word for one meaning.
- **No deploys:** do not deploy, do not create Vercel projects, and do not post anything anywhere.

## How to bring the work back

1. Make one folder per game at the repo root: `golf/` and `football/`, each laid out like `smash/`.
2. Work on one branch per game, from `base`: `golf` and `football`.
3. Commit locally, in small commits with clear messages.
4. When a game reaches 80 to 90%, write `<game>/HANDBACK.md`:
   - what works;
   - what is a stand-in, such as clips or art;
   - what is open;
   - the files changed outside the game folder.
5. Give Nelson the branch. On this Mac, the main session fetches it from `starter-kit/repo`. From another machine, send a git bundle of the branch: `git bundle create golf.bundle base..golf`.
