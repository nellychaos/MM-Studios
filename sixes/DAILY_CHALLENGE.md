# Scout Smash: Daily Challenge, Leaderboards, Scorecards and Streaks (design v1)

Status: proposal for Nelson's review. Nothing here is built. No game code changed.

## 0. Constraints (non-negotiable)
- No gambling, betting, odds, wagering, loot boxes, paid rerolls or chance-based rewards. All rewards are earned by fixed, published milestones.
- No "made by"/MagicMarkets text anywhere (including share cards). No slogans or taglines.
- Fielders in Test whites. Right-handed batter only. Over-the-wicket bowling only. Scenario generator must never emit anything else.
- Nothing is posted anywhere without Nelson's approval (this includes creating the Devvit app/subreddit post).

## Context used
- Sim: `prototype/sim.js` is a deterministic 240 Hz fixed-step sim (`create(C, seed, bowlerId)`, mulberry-style `rng(seed)`, `hash01(seed,tick,k)`), checked by the build fingerprint (currently `de7d9005…`).
- Tiers (`config.js`): Beginner (machine, full guides), Intermediate (club medium, full), Advanced (swing quick + off-spin, zone guides), Elite (express + leg-spin, no guides).
- Venues: `subcontinent`, `english`, `aussie` (+ `nets`), with formats Test (Dukes red), Boxing Day Test (Kookaburra), T20 under lights (pink/white). Default innings 12 balls / 3 wickets.
- Bats: Kookalaugha Kahuna Carrot, Gray-Nuzzles Scoop Thump, MRB Big Dig. Nets tutorial already detects shots (`quality.shot`) and gives a plain-words why.

## 1. Daily Challenge

### 1.1 Shape
One scenario per UTC day (rollover 00:00 UTC = 08:00 HKT), identical for every player **within a tier**. Four tier variants share the same venue, ball, conditions and scenario type; the bowler, guides and target scale with tier. Players pick a tier before their scored attempt and it is locked for the day.

A scenario is fully described by a small JSON object:
```json
{ "id": "2026-10-18", "v": 1, "simVersion": "de7d9005", "type": "chase",
  "venue": "english", "format": "test", "ball": "dukes_red", "conditions": {"overcast": 0.7, "pitchWear": 0.2},
  "balls": 12, "wickets": 2, "bat": "player_choice",
  "tiers": { "beginner": {"bowler":"machine","target":18}, "intermediate": {"bowler":"trundler","target":20},
             "advanced": {"bowler":"quick","target":22}, "elite": {"bowler":"express","target":24} },
  "seedBase": 2843391042 }
```
Ball `i` of the innings uses seed `hash(seedBase, tier, i)`, so the delivery sequence is the same for everyone on that tier regardless of how they bat.

### 1.2 Scenario types (rotating weekly calendar)
| Type | Goal | Fail | Example copy |
|---|---|---|---|
| Chase | Score ≥ target in N balls with W wickets | Balls run out or all out | "24 off 12, 2 wickets in hand. English ground, overcast, Dukes." |
| Survive | Bat out N balls without losing W wickets; bonus for runs | Losing W wickets | "Last session, express quick, 18 balls, don't lose 2." |
| Boundary hunt | Hit X fours/sixes in N balls | Fewer than X | "4 boundaries off 12 at the aussie ground, Kookaburra." |
| Shot drill | Score with a specific shot (cover drive, pull, cut, flick, sweep-free list from Nets) on balls bowled for it | < X clean executions | "Pull 5 short balls for runs. Back foot only." |
| Scenario (Sundays) | Hand-authored themed situation | per scenario | "Boxing Day, new Kookaburra, slips in, see off 2 overs." |

Suggested week: Mon drill, Tue chase, Wed survive, Thu boundary hunt, Fri chase, Sat drill, Sun authored scenario. Drill days reuse the Nets `netsPick` lesson ball logic, so the right ball is bowled for the shot.

### 1.3 Seed and scenario generation
- `seedBase = fnv1a32("scout-smash-daily:" + dateUTC + ":" + SECRET_SALT)`. Salt is server-side so future days can't be precomputed or solved offline.
- Generator is a pure function `genScenario(dateUTC, seedBase, calendar)` drawing venue, format/ball, conditions and type from weighted tables (no venue/type repeat on consecutive days).
- Targets are calibrated, not guessed: at generation time the server runs the existing tier bots (`qa_tiers`-style, N≈300 simulated innings per tier) on that day's seeds and sets the target at a percentile (Beginner p30 so ~70% succeed, Intermediate p50, Advanced p60, Elite p70). This keeps difficulty consistent across venues.
- Days are generated 7 days ahead and stored; a hand-authored override can replace any day.
- The scenario stores `simVersion`. If the sim fingerprint changes, old days are still validated against the sim build they were generated with (keep the last few sim bundles server-side).

### 1.4 Attempts
- **Practice runs:** unlimited, but on a different seed stream (`seedBase ^ PRACTICE_MASK` + run counter), same venue/ball/bowler/conditions. So you learn the conditions but can't memorise the exact balls.
- **Scored attempt:** exactly one per player per day. Starts when the first ball is bowled. Quitting, closing the tab or backgrounding counts: the attempt resumes from the saved input log if possible (auto-pause already exists), otherwise it is submitted as-is.
- After the scored attempt, the player can keep playing the real seed "for fun" (unranked) and view the replay.

### 1.5 Scoring
Primary leaderboard key is the challenge result, with tie-breakers. Score = integer points:
- **Completion:** chase won / survived / X boundaries hit / drill passed = +1000.
- **Runs:** +10 per run (chase: runs scored; capped at target+12 for chase so slogging after the win doesn't dominate; balls remaining after a won chase +25 each).
- **Wickets in hand:** +100 each at the end.
- **Style bonus (authentic cricket):** per ball, from the sim's shot detection and contact quality:
  - Correct shot for the ball (drive to a full ball, pull/hook to short, cut to short-wide, flick to straight on the pads, leave outside off): +15.
  - Sweet-spot contact: +10. Along-the-ground boundary off a textbook shot: +10. Good leave of a ball outside off: +5.
  - Cross-bat slog to a full ball, edges, playing-and-missing: 0 (no penalties beyond the natural cost).
  - Style is capped at 30% of the total so it never outranks actually winning.
- **Tie-breakers:** higher strike rate, then fewer dot balls, then earliest submission.
- Displayed result is cricket-native first ("Won with 3 balls to spare, 26/1"), points second.

### 1.6 Anti-cheat basics
- Client records an **input log**: per-ball list of `{tick, event, payload}` (drag start/move/end samples quantised to the sim tick, FRONT/BACK, shift, run calls, tier, bat). Typical size 2–6 KB gzipped.
- Submit `{date, tier, bat, simVersion, inputs, claimedResult, clientFingerprint}`.
- Server re-sims headless (sim.js has no DOM) with the day's seeds and the same 240 Hz step. Accept if the re-simmed result equals the claim; the server's result is authoritative either way.
- Reject if: `simVersion` unknown, the input stream has impossible timing (inputs before ball creation, >N events per tick), or the tier rules were violated (e.g. guides forced on in a no-guides tier via `assist`).
- Tolerance: zero. Determinism is the contract; `build.sh` already guards the fingerprint. Add a cross-browser determinism test (Chrome/Safari/Firefox, iOS/Android) before launch because floating-point `Math.*` functions can differ between engines; if they do, the server sim falls back to accepting the client-reported per-ball outcome only if it's within the set of outcomes reached by the server sim and flags for review.
- Rate limits: one scored submission per user per day; submissions after the day ends + 2 h grace are unranked.
- Not covered (accept for v1): perfect-input bots built from the open sim. Mitigation later: outlier review on top-10 entries, salted seeds only revealed at the day's start.

## 2. Leaderboards
Boards: **Daily** (per tier), **Weekly** (sum of best 5 of 7 daily scores, per tier), **All-time** (per tier: total completions, longest streak, best single-day score), and **Friends** (filter of any board).

### 2.1 Devvit implementation
- Redis sorted sets:
  - `lb:d:{date}:{tier}` → member `t2_userId`, score = points (ZADD only if no existing entry, i.e. `ZADD NX`).
  - `lb:w:{isoWeek}:{tier}`, `lb:a:{tier}:completions`, `lb:a:{tier}:streak`.
  - Hash `res:{date}:{userId}` → result JSON (scorecard grid, runs/wkts, balls, style). Hash `user:{userId}` → streak, last date, unlocks, nickname/flair settings.
  - Ranks via `ZREVRANK`, top 50 via `ZRANGE … REV`, "around me" via rank ±5.
- Identity: Reddit user from the Devvit context (`context.userId`, username for display). No extra login.
- **Scheduler job** (`Devvit.addSchedulerJob`, cron `0 0 * * *` UTC): generate/load the day's scenario, write `scn:{date}`, create the day's custom post ("Daily Challenge, 18 Oct: Chase 24 off 12 at the English ground"), sticky it, unsticky yesterday's. Post creation is automated only after Nelson approves the subreddit and launch.
- Re-sim validation runs in a Devvit server function (sim.js is pure JS); if the CPU budget is too tight for 240 Hz over 12–18 balls, validate asynchronously in a scheduler job and show "verifying" until done.
- Friends on Reddit: Devvit has no friend graph, so "Friends" = users you've added via a **Rival** button (stored set `friends:{userId}`), plus "players in this thread" (commenters on the daily post).
- Weekly/all-time updated in the same transaction as the daily submit. Keys expire (daily 60 days, weekly 1 year).

### 2.2 Vercel interim (friend testing)
- Storage: Upstash Redis via Vercel Marketplace (Vercel KV is now Upstash). Same key layout as Devvit so the code ports.
- API routes: `GET /api/daily` (scenario for today), `POST /api/submit` (re-sim + ZADD), `GET /api/board?scope=d|w|a&tier=&around=`.
- Identity: anonymous. On first open the client creates a random `playerId` (localStorage) and asks for a nickname (3–16 chars, profanity filter, no uniqueness guarantee; display `nick#1a2b`). Optional **group code** (e.g. `NELSON-7K`) acts as the friends board: create one and share it in your group chat.
- Server re-sim uses the same sim.js in a Node function; same validation rules. Lost localStorage = new player (acceptable for testing). Show a short note that test boards will be wiped at Reddit launch.

## 3. Shareable scorecard (spoiler-free)
Text grid, one symbol per ball, never revealing the target/seed details beyond the day and tier:
```
Scout Smash Daily · 18 Oct · Advanced
Chase ✅ 26/1 (11)
🟩🟩⬜6️⃣🟨4️⃣
⬜🟩🟥4️⃣🟩🟩
Style ⭐⭐⭐  🔥 Streak 5
```
Legend: ⬜ dot, 🟩 1–3 runs, 4️⃣ four, 6️⃣ six, 🟥 wicket, 🟨 edge/streaky runs, 🟦 good leave (survive days). Shot type is hidden (spoils the drill day). The share text includes the plain game link only (Vercel now, Reddit post later). No hashtags or taglines.
- **Image card** (1080×1350 portrait): rendered client-side to a canvas. Scout pose from the best shot (snapshot from the existing renderer), venue name, tier, result, the ball grid, wagon-wheel of scoring shots (shown only after the day ends, or blurred until then). Uses brand orange #FF5408, no "made by" text. Share via Web Share API, fallback download.
- On Reddit: "Share result as comment" posts the text grid as a comment on the daily post (user-initiated button only).

## 4. Streaks and light rewards
- **Streak** = consecutive UTC days with a scored attempt (completing isn't required; showing up counts). Separate "win streak" shown on profile only.
- One **streak freeze** earned per 7-day streak (max 2 held), used automatically on a missed day. No purchase.
- **Cosmetic unlocks only**, fixed milestones, no randomness, no gameplay stats on cosmetics (existing bats keep their published stats and are all available from day one):
  - 3 days: bat grip colours. 7: bat sticker set (Kookalaugha / Gray-Nuzzles / MRB livery variants). 14: ball style for the bowler-select hero ball (aged red, practice ball). 30: Scout kit trims (cap, sweatband, pad straps). 50: venue sightscreen/scoreboard theme. 100: gold-leaf bat edition.
  - Completion milestones per tier (10/25/50 completions) give badges shown on the leaderboard.
  - Kits stay cricket-authentic: whites for Scout's kit, coloured kit only on T20 days. Fielders always remain in Test whites.
- No XP shop, currency, odds, chests or ads tied to rewards.

## 5. UI flows (phone portrait)
1. **Title → Daily card** (top of title screen): date, scenario one-liner, venue thumbnail, tier picker, streak flame, "Practice" and "Play scored" buttons, countdown to next day. If already played: result + "View board" + "Share".
2. **Briefing sheet** (bottom sheet): venue, ball, conditions icons (overcast, wear), bowler, balls/wickets, goal and how points work (3 lines). Confirm tier lock: "Your scored attempt uses Advanced. One attempt today."
3. **In innings HUD:** existing scorebar plus a goal chip ("Need 14 off 7 · 2 wkts") and a ball-grid strip that fills in live. Practice mode shows a "PRACTICE" chip and different-coloured strip.
4. **Result screen:** cricket result, points breakdown (completion / runs / wickets / style), ball grid, rank ("#34 of 812 today, Advanced"), buttons Share, Board, Replay, Watch best shot.
5. **Leaderboard screen:** tabs Daily / Weekly / All-time, tier segmented control, Friends toggle, "around me" pinned row, top 50 list with nickname, result, strike rate.
6. **Profile/Locker:** streak, freezes, badges, cosmetic unlocks with progress bars to next milestone.
7. **First run:** if the player hasn't finished the Nets basics, the Daily card suggests Beginner and a 30-second Nets warm-up (skippable).
- Layout: safe-area insets (notch/home bar) as done for the Nets panel; thumb zone kept clear during play; all sheets dismiss with swipe-down.

## 6. Phased build plan
| Phase | Scope | Effort |
|---|---|---|
| 0 | Input-log recorder + headless replay harness; cross-browser/device determinism test; confirm fingerprint holds | 1.5–2 days |
| 1 | Scenario schema, generator, calibration bots, 7-day pre-generation; scenario mode in game (goal chip, ball strip, tier lock, practice seed stream) | 3–4 days |
| 2 | Scoring + style detection mapping; result screen; text share grid | 2 days |
| 3 | Vercel interim: Upstash, `/api/daily|submit|board`, server re-sim, nickname + group code, leaderboard screen | 2.5–3 days |
| 4 | Streaks, freezes, cosmetic unlocks (grip, stickers, ball styles, kit trims), locker screen | 2.5–3 days |
| 5 | Image card renderer + Web Share | 1.5 days |
| 6 | Devvit port: app shell, Redis keys, scheduler job + daily post, Reddit identity, Rival friends, comment share, async validation | 4–5 days |
| 7 | QA and balance pass: target calibration review, anti-cheat abuse tests, phone testing (Android + iPhone) | 2–3 days |
Total ≈ 19–24 working days. Phases 0–3 (≈9–11 days) give friends a playable daily challenge with a shared leaderboard on Vercel.

## 7. Open questions
1. Rollover time: 00:00 UTC (08:00 HKT) or a fixed HKT/UK time?
2. Tier locked per day (as proposed) or allow one scored attempt per tier?
3. Should a quit/backgrounded scored attempt count as submitted, or allow one resume?
4. Style bonus weight: 30% cap OK, or keep it as a separate "Style" board?
5. Streak counting attempts (proposed) or only completions?
6. Friend testing identity: anonymous nickname + group code OK, or a simple invite list?
7. Which subreddit hosts the Devvit app, and approval to auto-create daily posts once launched?
8. Can real bat-maker-style liveries be used on unlock stickers, or keep to the in-game fictional brands only?
