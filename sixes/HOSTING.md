# Publishing Scout Sixes and Scout Smash

Plan for Nelson's approval, 2026-10-21. Each outward step needs Nelson's yes in chat, and each one is followed by a read-back. Nelson said yes to steps 1-6 and no to the hand-over link on 2026-10-21; the record of what ran is at the end.

## The facts today (read on 2026-10-21, nothing changed)

| Item | State |
|---|---|
| Vercel team | `nelsons-projects-087f4064` ("Nelson's projects"), plan **Hobby** |
| Project `scout-smash` (`prj_u8UE145IF8vTemZeNkmg5gQXIVHZ`) | Serves the live Sixes (build v26.2, deployment `dpl_DUu4vErdXZwYuwZy1c7Cxp6meXrr`, 2026-10-17). Domains: `scout-sixes.vercel.app` and `scout-smash.vercel.app`. Every deployment is made as user nelson-5936 (the Grok bot uses that login) |
| Project `scout-smash-playtest` | Serves the Smash playtest at `scout-smash-playtest.vercel.app` |
| Project `scout-sixes` | Does not exist |
| Players' data | `localStorage` per origin. Sixes keys `ss_*` (streak, bests, settings). A player keeps them only on the same address |

Two findings change the plan in `PLATFORM.md`:

1. **`scout-smash.vercel.app` serves Sixes too.** After the rename it stays on the renamed project. It must move to the Smash project before Smash can use the name, and any Sixes player who used that address loses their Sixes streak there.
2. **The Hobby plan is for non-commercial use only.** MM Studios promotes MagicMarkets, so Vercel can treat both games as commercial. Moving the team to Pro is Nelson's purchase to make; I cannot do it.

## The plan

| Step | What I do | Who | Read-back |
|---|---|---|---|
| 0 | Stop the Grok bot from deploying to `prj_u8UE145IF8vTemZeNkmg5gQXIVHZ` (it deploys by project id, so the rename does not stop it, and its next deploy would replace the new Sixes) | **Nelson** | Nelson confirms in chat |
| 1 | Rename project `scout-smash` to `scout-sixes` | Me, with Nelson's yes | Project name, and both domains still in its domain list |
| 2 | Build Sixes (`sixes/tools/make_dist_share.sh`), link the deploy folder to project `scout-sixes`, deploy to production | Me, with Nelson's yes | `scout-sixes.vercel.app` serves build v27.0; title, Daily Field and 3D load; old streaks carry over (same origin) |
| 3 | Remove `scout-smash.vercel.app` from project `scout-sixes` | Me, with Nelson's yes | Gone from the `scout-sixes` domain list |
| 4 | Rename project `scout-smash-playtest` to `scout-smash`, and add the domain `scout-smash.vercel.app` to it | Me, with Nelson's yes | Project name; the domain is verified and serves Smash |
| 5 | Deploy the current Smash (main) to project `scout-smash` with `smash/tools/build_playtest.sh` | Me, with Nelson's yes (the Smash session owns `smash/`; I tell it first) | `scout-smash.vercel.app` serves the current Smash build |
| 6 | Send Nelson the links by Slack DM to himself | Me, with Nelson's yes | Read the DM back |

Step 4 keeps `scout-smash-playtest.vercel.app` working as a second address for Smash, so testers' links do not break.

## Players

- `scout-sixes.vercel.app` keeps the same origin, so every Sixes streak, best innings and setting stays. The MM Studios core carries the old `ss_streak` into the shared streak on the first load.
- A player who used `scout-smash.vercel.app` for Sixes reaches Smash after step 4, and their Sixes data stays on that origin. Option: the Smash page shows a one-line link "Looking for Scout Sixes?" when it finds `ss_*` keys, and passes them to Sixes in the address fragment (the hand-over page in `PLATFORM.md` section 1). It needs the Smash session. Without it, those players start a new streak.

## Decisions (Nelson, 2026-10-21)

- The Grok bot is already stopped (step 0 done).
- Stay on the Hobby plan for now.
- Publish both games now: Sixes as `scout-sixes`, Smash as `scout-smash` (this overrides the legal hold in `PLATFORM.md` decision 9).
- Wait for the Scout session's cast clips before publishing. The cricket boards' text must also be fixed first (the build stops on SCOUT SMASH).
- Each outward step still needs Nelson's yes in chat when it is due.

## Questions that were asked

1. **Grok bot:** stop it before step 2 (required).
2. **Vercel plan:** stay on Hobby for now, or move the team to Pro before the links are shared.
3. **Smash in public:** `PLATFORM.md` decision 9 says Smash stays private until legal answers on the parody names. Publishing it as `scout-smash` makes it public. Confirm that you want this now.
4. **Hand-over link** for Sixes players on `scout-smash.vercel.app`: yes or no.

## What ran (2026-10-21)

| Step | Result | Read-back |
|---|---|---|
| 1 | Project `prj_u8UE145IF8vTemZeNkmg5gQXIVHZ` renamed `scout-smash` to `scout-sixes` | Name `scout-sixes`; both domains still on it, both served Sixes v26.2 |
| 2 | Sixes v27.0 built with `make_dist_share.sh` into `~/scout-games-deploy/sixes` (16 MB, 145 files, no `.env` file), deployed as `dpl_D7A3LazcpRExnamwvvUZUE9FvPvB` | READY on production; `scout-sixes.vercel.app` serves v27.0, the Plate icons and the cricket clips; `.env.local` and `.vercel/` return 404; the title, Daily Field and a 3D game load (60 fps headless) |
| 3 | `scout-smash.vercel.app` removed from `scout-sixes` | Only `scout-sixes.vercel.app` is left on it |
| 4 | Project `prj_F8RoYRINpzBaom2Ga8jP4okZXFW1` renamed `scout-smash-playtest` to `scout-smash`; `scout-smash.vercel.app` added | Both `scout-smash.vercel.app` and `scout-smash-playtest.vercel.app` are verified on it and serve Smash |
| 5 | The Smash session set the share link to `scout-smash.vercel.app` (main 53d71bb) and deployed Smash to the project | Both Smash addresses serve Smash with the new share link; `.env.local` is 404; `scout-smash-playtest.vercel.app` stays on the project for playtesters' streaks |
| 6 | Slack DM to Nelson with the links (2026-10-21 22:55) | Read back from DM D08G0JXNQ7Q: the text matches |
| Redeploy (Nelson's yes, 2026-10-22) | Sixes at 5142b8e (soft ball floor, celebrate_bat, dive drop and slide miss clips) deployed as `dpl_4vx3hdg8vRzHYSfcjfV22DPGLjbo` | READY; `scout-sixes.vercel.app` serves stamp `aadf5a3` with `celebrate_bat` and the soft floor in the bundle; `.env.local` is 404; a Melbourne game loads at 61 fps with 15 rigged players; both Smash addresses still serve Smash |
| Deploy (Nelson's yes in this session, 2026-10-22) | Sixes at 0bdb83c (shadows, menus, share art, leaping bowler, LOD0, run-out log) as `dpl_4eabh7j89cJnWdoFc7L4Ldk6wFin` | READY; stamp `6de6317`; the plate og.png matches share-art byte for byte; launch screens, icon.svg, LOD0 and the cricket clips 200; scout.glb, `.env.local` and `.vercel/` 404; the title has the helper in the core slot; a London NW8 game at 61 fps with 15 rigs, 54 clips and the bowler at 1.45x |
| Deploy (Nelson's yes in this session, 2026-10-22) | Sixes at d97c60f (difficulty restored: assist, nets machine, ball size) as `dpl_39DasscSEHtvmYB2iPJ5zc3fFetg` | READY; stamp `1434c36`; `.env.local` 404; live menu test: nets Beginner = machine at assist 1.6, innings Beginner = machine at 1.6, innings Elite = express at 0.6 (helper Hints); the nets machine hook is live (the model itself checked in the same build locally) |
| Deploy (Nelson: 'Deploy with the first match', 2026-10-22) | Sixes at f6196f4 (first match, bowler items, x-ray ball, ?perf, venue phone cut) as `dpl_EMMyaMQQUr3VddaVNLbHuCSgsT43` | READY; stamp `7077817`; core/mm-studios-guide.js 200; `.env.local` 404; the title offers the first match and Start opens step 1 of 7 (Footwork) in the nets; `?perf` shows the overlay (one run with `?play&demo&perf` did not, cause not found) |
| Deploy (Nelson: 'After X4 and X6', 2026-10-22) | Sixes at a546c91 from a clean worktree (logging fix, accessibility, replay logging, QA fixes, perf, the service worker, the second Intermediate bowler) as `dpl_98XL9rawjs6Yb15PCqXNUJMfzzYt` | READY; sw.js 200 with VERSION sixes-a546c91 and no-cache; `.env.local` 404; the QA smoke test passes on desktop and phone (title, 3D, a ranked record saved, the practice replay leaves it, no script errors) |
| Deploy (Nelson: '2 yes', 2026-10-22) | Sixes at 778d926 from a clean worktree (Stats, fielding items, the Super Over, two bowlers, two grounds, over-by-over bowling) as `dpl_85xLXo9xxCCLJATG3cxWZ62GL6b4` | READY; sw.js VERSION sixes-778d926; `.env.local` 404; the six grounds, the Super Over mode and Stats are on the live menus; the QA smoke test passes on desktop and phone (a first run timed out once while a second browser ran beside it) |
| Deploy (Nelson: 'yes, merge into main and deploy Sixes', 2026-10-23) | Sixes at 7bf2d10 from a clean worktree (the regression audit, the physics update, the mechanics animation work, the shared audio engine with the cricket kit and the umpire calls, the menu redesign) as `dpl_2MxRckHPPGwEPq6DxHJXpsW6aC2i` (a first deploy of the same files ran just before it) | READY; sw.js VERSION sixes-7bf2d10; `.env.local` 404; core/audio and assets/audio/calls 200; live config batMax 36, deliveryDrag 0.0068; QA smoke 2 of 2 passed (ranked daily, replay as practice, no 404, no console errors). Phone draw calls 44-45 (max 49), above the 40-call guideline: a follow-up. No API on the site (/api/v1 404), so ranked records wait on the device |
| Hand-over link | Not made (Nelson: no link) | |
