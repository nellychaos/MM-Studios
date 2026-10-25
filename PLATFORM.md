# MM Studios platform plan: one home for Scout Sixes and Scout Smash

Draft plan, 2026-10-21. This is a plan only. Nothing here is built or deployed. It ends with the decisions Nelson must make (section 8).

Read with `NOTES.md` (shared patterns), `smash/BRIEF.md` and `smash/daily.js`.

## The plan in brief

1. **One domain, one origin, paths per game.** A dedicated MM Studios domain with the hub at `/`, Sixes at `/sixes/`, Smash at `/smash/` and the service at `/api/`. One origin means one device id and one storage area for both games, so the two games share an identity with no sign-in.
2. **Anonymous first.** The server gives each device a player id and a secret token. The player picks a handle. That is all the personal data we keep. A recovery code moves a player to a new device without an email. Email sign-in comes later, and only if the numbers show players need it.
3. **Vercel Functions plus Postgres (Neon)** for the leaderboard. Same platform as the hosting, same origin as the games, a Node runtime that can replay a match, and SQL for clubs, friends and weekly sums.
4. **The server owns the daily.** The server hands out the seed, records the start of the one ranked attempt, and accepts one result per player per game per day.
5. **Verified scores by replay.** The client sends the per-point setup and a tick-stamped input log. The server re-runs the sim. Measured on Smash today: 40 of 40 points replayed bit for bit, at about 9 ms of CPU per second of play.
6. **A shared core module, `mm-studios-core`,** holds the daily rules, the storage adapter, identity, the share text, the result card, the title screen parts, the seeded RNG and a deterministic maths library. Each game keeps a pinned copy.
7. **Sixes first** on the service (it has live players), then Smash. Verification is proven on Smash first, because its sim is in this repo.

## What exists today

| Item | Fact |
|---|---|
| Scout Sixes | Live at `scout-sixes.vercel.app`, build `v26.2-share` (2026-10-17). Three.js renderer, about 12 MB on first load, installable (web manifest). Built by a Grok bot. The source is not on this machine. An older copy is at `~/scout-smash-v22/prototype` |
| Sixes Vercel project | Named `scout-smash` (an old name), team `nelsons-projects`. Deployed from the CLI. No git link |
| Sixes storage | `localStorage`, `ss_*` keys (`ss_bests` top 8, `ss_streak`, `ss_streak_day`, settings). Daily Field on the UTC day, with a streak. No limit to one ranked attempt |
| Scout Smash | Greybox in `~/scout-games/smash`. Plain JS, no build step. Daily Tiebreak in `daily.js`. Not deployed |
| Smash storage | `sm_daily` (map by date key), `sm_daily_streak`, `sm_daily_last` |
| Smash daily record | `{ key, no, opp, oppName, surface, surfaceLabel, won, score, log, sets, helper, racquet, strings, stats: { winners, errors, aces, df } }`. `log` is the point winners in order |
| Both sims | Fixed step at 240 Hz, seeded mulberry RNG, pure JS, run in Node. Smash points use seed `baseSeed + pointNo * 7919` |

## 1. Hosting and addresses

### Recommendation

- **Buy a short MM Studios domain** (Nelson picks the name; check availability and trademarks first).
- **Layout by path, not by subdomain:**

| Path | What |
|---|---|
| `/` | The hub: both games, today's two dailies, your streaks, the MM Studios week board |
| `/sixes/` | Scout Sixes |
| `/smash/` | Scout Smash |
| `/api/v1/` | The leaderboard and identity service |
| `/core/v1/` | The published copy of `mm-studios-core` (for the Grok bot to fetch) |
| `/privacy` | The privacy notice |

- **Why paths:** browser storage belongs to an origin. With paths, both games share one device id, one token and one handle with no extra work. With subdomains (`sixes.example`, `smash.example`) each game has its own storage, so the shared identity needs cookies on the parent domain or a sign-in. Paths also mean the API is same-origin, so no CORS in production.

### Vercel layout

| Project | Role | Change |
|---|---|---|
| `scout-smash` (today serves Sixes) | Scout Sixes | Rename to `scout-sixes`. The Grok bot's CLI link uses the project id, not the name, so its deploys keep working. After the rename, check that `scout-sixes.vercel.app` is still in the project's domain list |
| new `scout-smash` | Scout Smash (tennis) | Create after the rename frees the name |
| new `mm-studios` | Hub page, `/api`, `/core`, the database link | Owns the custom domain. Rewrites `/sixes/*` and `/smash/*` to the two game projects |

Each game stays its own project with its own deploys, so the Grok bot can ship Sixes without touching the hub. The hub uses Vercel rewrites (or Vercel microfrontends, which does the same job with more tooling) to serve each game under its path.

What each game must do to live under a path:

- Use relative asset paths. Live Sixes already does (`assets/ui.css`).
- Register its service worker and manifest with a scope of `/sixes/` (or `/smash/`), not `/`.
- Change the canonical link and the share URL from `scout-sixes.vercel.app` to the new address.

### The old address

`scout-sixes.vercel.app` must keep working: players have it in group chats and on home screens. A plain server redirect loses their streak, because `localStorage` stays with the old origin. So the old address serves a small hand-over page:

1. The page reads the `ss_*` keys.
2. It redirects to `https://<domain>/sixes/#import=<base64 of the keys>`. The fragment never reaches a server.
3. The new site imports the keys once, then clears the fragment.

Run the hand-over page for at least 90 days, then switch to a plain redirect.

**Superseded 2026-10-25 (Nelson):** no hand-over. Players start fresh on mmstudios.games, and the old addresses stay as they are for now.

### Preview and production

- **Production:** `vercel deploy --prod` per project. The hub rewrites point only at the production address of each game.
- **Preview:** `vercel deploy` (without `--prod`) gives a private preview address per deploy. Keep Vercel deployment protection on previews.
- **Two API environments:** Production uses the main database. Preview uses a separate database branch (Neon branches are cheap). A game preview finds the staging API through a config value. The staging API allows CORS only from the team's own `*.vercel.app` preview addresses.
- **Check the Vercel plan.** The Vercel Hobby plan is for non-commercial use only. MM Studios is a commercial label, so the team needs Pro.

### Options considered

| Option | For | Against |
|---|---|---|
| **Dedicated MM Studios domain, paths (recommended)** | Shared storage and identity, one API origin, keeps casual games and parody names away from the MagicMarkets trading domain | A new domain to buy and run |
| `games.magicmarkets.com` | Uses the MagicMarkets brand and audience directly | Ties a casual, all-ages game to an 18+ trading product; any legal issue with parody names lands on the main brand; care needed so game code never shares cookies with the trading app |
| Stay on `*.vercel.app` | Free, no work | No shared storage between games, looks temporary, no brand |

## 2. Accounts and identity

### Recommendation: three steps, each optional on top of the last

1. **Anonymous device player (launch).** On first visit the client calls `POST /api/v1/players`. The server returns `player_id` (UUID) and a random token. The client stores both in `localStorage` (one store for both games, because one origin). The server keeps only a hash of the token. Every write sends the token.
2. **Handle (launch).** The player picks a handle the first time a board shows them. Rules: 3-16 characters, letters, numbers and underscore, unique ignoring case, a word filter, and a reserved list (`MagicMarkets`, `MM Studios`, `Scout`, staff names, the legends' real and rabbit names). The handle is the only personal data we hold.
3. **Recovery code (launch).** Settings shows a 12-character code and a QR code. On a new device, "I have a code" moves the player id over. No email, no third party.
4. **Optional sign-in (later, only if data shows a need).** Players who lose a device and have no code lose their history. If that becomes a real complaint, add one sign-in method. See the comparison below.

### Sign-in options compared

| | Email magic link | Privy | MagicMarkets account |
|---|---|---|---|
| Friction | Medium. The player leaves the game to open an email | Low to medium. A modal with email, social or wallet login | High for anyone without a MagicMarkets account |
| Cost | Very low. A mail API free tier covers early volume; Supabase Auth includes it | Free tier, then priced per monthly active user. Check current pricing | No licence cost, but needs Chaos backend work: MagicMarkets has no public sign-in provider for third parties today |
| Privacy | We hold emails. That brings a privacy notice, deletion on request, and breach duty | Privy holds the email or social identity as a processor. It adds a third party and a crypto-wallet flavour | Links a free game to a trading account. MagicMarkets is 18+; the games are cartoon and all-ages. Needs a legal and responsible-trading view first |
| Fit | Simple, universal | Already used with Zoop, so the team knows it. Heavier SDK than the games need | Best for the funnel into MagicMarkets |

**Recommendation:** launch with no sign-in (steps 1-3). If sign-in becomes necessary, add the email magic link first. Offer "Link your MagicMarkets account" later as a separate, opt-in step, only after the legal and age questions have answers. Do not use Privy unless wallet features become part of the games.

The anonymous id is still personal data under GDPR (it is an online identifier). The privacy notice must say what we store, why, and how long, and the API needs a "delete my player" call from day one.

## 3. Leaderboard service

### Rules the server enforces

- **One daily per game per UTC day.** The server computes the day key and the seed. The client still computes them for offline play, with the same code from the core.
- **One ranked attempt per day, counted from the start.** Today both games count the first *completed* attempt. On a server that rule invites "quit when losing, then restart". The server should record the attempt when it starts (`POST .../start`). If the player abandons it, the attempt closes after 30 minutes and counts as it stood (decision 4).
- **Practice is unlimited** and never ranks.
- **Ranked mode turns off the tools that change real time or play for you:** slow-mo (`Z` in Smash runs the sim at 0.25x speed, which gives four times the reaction time and cannot show in a replay), the `?demo` bot and the `?debug` panel. Pause stays, but the clock stops only between points.
- **Streak** is computed on the server from the result rows, with the same rule as today (days in a row with a daily played).

### Boards

| Board | What it shows |
|---|---|
| **Today** | Every ranked result for today's daily in one game. The top 100, plus your row and the 5 rows above and below it |
| **Friends** | Today's results for players you added. You add a friend from a link in their share text or from a club |
| **Club** | Today's results for one club. A club has a 6-character code (`SCOUT7` style) that a group chat shares. A player can be in up to 10 clubs |
| **Week** | Monday-Sunday UTC. Each day earns your percentile on that day (0-100), so a week is worth up to 700 per game. A combined MM Studios week board adds both games (up to 1,400) |

**Percentile line:** "You beat 73% of today's players." It counts verified results that rank below yours, out of all verified results. It shows as "provisional" until verification finishes.

**Rank order** comes from each game through one number, `rankKey(record)`, defined in the game's part of the core. Higher is better.

- Smash, from `BRIEF.md`: wins first, then the margin (7-0 beats 7-5), then the fewest unforced errors. `rankKey = won * 1,000,000 + (margin + 100) * 1,000 + (999 - errors)`.
- Sixes defines its own key from its Daily Field result.

**Helper level (Smash)** changes timing tolerance a lot (Coach gives a 1.6x window). Decision 5 covers how the boards treat it.

### Store options

| Option | For | Against |
|---|---|---|
| **Vercel Functions (Node) + Neon Postgres (recommended)** | One platform with the hosting; same-origin API; the Node runtime runs the replay with no tight CPU limit; SQL handles friends, clubs and week sums; Neon branches give a cheap staging copy; free tier is enough for launch | We write the token auth ourselves (small: about 50 lines) |
| Vercel Functions + Redis (Upstash, the old "Vercel KV") | Sorted sets make ranks and percentiles cheap | Friends, clubs and history are awkward without SQL. Better as a cache in front of Postgres later, and for rate limits |
| Supabase | Postgres plus built-in auth (anonymous sign-in and magic link), row-level security, realtime. Nelson has used it on Intel | Free projects pause when idle. Edge Functions have a short CPU limit per request, too short for a 2-4 second replay, so the replay needs a second host. Client-side database access needs careful row-level security |

### Data model

Built from the existing Smash daily record. Postgres tables, simplified:

```
players
  id            uuid primary key
  handle        citext unique            -- the only personal data
  token_hash    text                      -- hash of the device token
  recovery_hash text                      -- hash of the recovery code
  created_at    timestamptz
  flags         text[]                    -- 'banned', 'review'

dailies                                    -- one row per game per day, written by the server
  game          text                      -- 'sixes' | 'smash'
  day           date                      -- UTC day key
  no            int                       -- Daily #n
  seed          bigint
  setup         jsonb                     -- Smash: { opp, surface, firstServer }
  sim_version   text                      -- the sim version this day runs on
  primary key (game, day)

attempts                                   -- the one ranked attempt
  id            uuid primary key
  game, day     -> dailies
  player_id     -> players
  started_at    timestamptz
  submitted_at  timestamptz
  status        text                      -- started | submitted | verified | rejected | abandoned
  record        jsonb                     -- the daily record as the client built it
  won           boolean
  score_for     int
  score_against int
  rank_key      bigint                    -- from the game's rankKey()
  helper        text                      -- Smash helper level
  kit           text                      -- racquet and strings (a tag, and a filter later)
  client_ver    text
  inputs        bytea                     -- gzipped tick-stamped input log (or a Blob store key)
  replay        jsonb                     -- server result: matched, cpu_ms, reason
  unique (game, day, player_id)           -- one ranked attempt, enforced by the database

clubs           id uuid, code text unique, name text, owner_id uuid, created_at
club_members    club_id, player_id, joined_at, primary key (club_id, player_id)
friends         player_id, friend_id, created_at, primary key (player_id, friend_id)
```

Week boards and streaks are queries over `attempts`. At this scale (thousands of rows a day) no extra tables are needed. Keep input logs for 90 days, then drop the `inputs` column data and keep the result.

### API

| Call | Does |
|---|---|
| `POST /api/v1/players` | Creates an anonymous player. Returns id and token |
| `PATCH /api/v1/players/me` | Sets the handle |
| `POST /api/v1/players/me/recover` | Moves a player to this device with a recovery code |
| `DELETE /api/v1/players/me` | Deletes the player and their results |
| `GET /api/v1/daily/:game` | Today's daily: number, seed, setup, and your attempt state |
| `POST /api/v1/daily/:game/start` | Claims today's ranked attempt. A second call returns "already played" |
| `POST /api/v1/daily/:game/submit` | Sends the record and the input log. Returns a provisional rank and percentile |
| `GET /api/v1/boards/:game/:day?scope=today\|friends\|club:CODE\|week` | A board |
| `POST /api/v1/clubs`, `POST /api/v1/clubs/:code/join` | Clubs |
| `POST /api/v1/friends/:player_id` | Adds a friend from a share link |

Rate limits per token and per IP (Upstash or the Vercel firewall). The client keeps working offline: results go to a local queue and send when the network returns. The ranked attempt still needs a `start` call, so a ranked daily needs a connection at the start.

## 4. Verified scores

### How it works

Both sims are deterministic: same seed plus same inputs gives the same result. So the client sends what it did, not what it scored, and the server works out the score.

1. At `start`, the server returns the seed and the setup.
2. The client logs every input at the tick it reaches the sim, plus the setup of each point.
3. At `submit`, the client sends the record and the log.
4. The server re-runs the match with the game's replay pack (see below), then compares its record with the client's record.
5. If they match, the result is `verified`. If not, it is `rejected` (the reason is stored).

Replay runs after the response, so the player sees a provisional rank at once. Verification normally finishes in a few seconds.

### What each game needs

| Need | Smash today | Sixes |
|---|---|---|
| Sim runs headless in Node | Yes (`config.js`, `sim.js`, `physics.js`, `racquet.js`, `scoring.js`) | Yes in v22 (`node test.js`). Confirm for the live build |
| No `Math.random` or clock in the sim | Yes (checked: none in the sim files) | Check |
| Inputs stamped with the sim tick | **No.** `game.js` drains `G.queue` into `Sim.input` without the tick. Fix: log `{ tick: S.tick, ...ev }` where the queue drains. `Sim.run` already replays an event list by tick | Check |
| Match-level replay | Needs a small `replayMatch(daily, points)` that loops points with `scoring.js` and `Sim.run`, using `baseSeed + pointNo * 7919` and the server and side that scoring decides | Needs the same for a Daily Field innings |
| Same maths on every browser | **Risk.** The sim uses `Math.hypot` (24 times), `Math.cos`, `Math.sin`, `Math.pow`, `Math.atan2`, `Math.log`. JavaScript does not require these to give the same last bit on every engine. Safari, Chrome and Firefox can differ, and a small difference grows in a long rally | Same risk |
| Fix for the maths risk | A `dmath` module in the core: `hypot` as `sqrt(x*x + y*y)`, and `sin`, `cos`, `atan2`, `pow`, `log` as fixed pure-JS versions built only from `+ - * /` and `sqrt` (these are exact in IEEE 754, so every engine agrees). Then a test: record points in Safari on iPhone, Chrome on Android and desktop Firefox, and replay them in Node | Same |
| A sim version per day | Not used during the playtest (Nelson, 2026-10-23). The server checks every result with the live sim only, and a sim change drops the replays of the old sim. No old replay packs or old logs are kept | Same |

**Replay packs.** The server must run the exact sim the player ran. Each game release that changes the sim publishes one file, `replay-<game>-<version>.js`, that exports `replayDaily(daily, points) -> record`. The hub repo keeps all packs. For Sixes, the Grok bot builds the pack with its esbuild step, and Nelson (or a session here) copies it into the hub repo.

### Measured cost

Measured on this Mac on 2026-10-21 with the Smash sim: 40 bot points against Bunny Borg on hard court, recorded, then replayed from the input log alone.

- 40 of 40 points replayed identically (same log, same final tick).
- 745 seconds of play replayed in 7.0 seconds of CPU: **about 9.4 ms of CPU per second of play.**
- The input log was 4.6 events and 325 bytes of JSON per point. Human players make more events (every key down and up, every drag), so expect 2-5 KB per point and about 10 KB per tiebreak after gzip.

For one Daily Tiebreak of about 3 minutes, that is about 1.7 seconds of CPU on this Mac, or 2-4 seconds on a serverless CPU. At Vercel's active-CPU rates that is roughly $0.0002 per replay, so 10,000 players a day cost under $2 a day. Check current prices before relying on this. The replay can skip the gaps between points if it needs to be faster.

Sixes needs its own measurement. A cricket innings has more balls but short ones.

### Fallback when replay is not possible

- **Plausibility checks** run on every result and are enough to launch the Sixes board before its replay pack exists:
  - The score agrees with the point log (Smash: `log` gives the score; 7-0 has 7 entries).
  - The duration is possible (a 7-0 tiebreak cannot take 20 seconds).
  - The event counts per point are in a human range.
  - Each shot's timing error (`err`, which the Smash sim already logs) is in a human range.
- **Unverified results** stay on the board with a mark, rank below verified ones, and never count for a prize or a top-10 call-out.
- **Daily review** of the top 10 per game, by hand, until replay covers the game.
- **A replay mismatch** first triggers a check on whether the engine maths is the cause (decide on the client's browser and version) before the result is rejected. Log every mismatch to find maths drift early.

### What replay cannot catch

- **An input bot.** A script that sends perfect inputs passes replay, because its inputs are valid. The timing-error distribution shows it: a person has 20-30 ms of noise, and a bot is near zero. Flag results whose average timing error is below a threshold for review.
- **Rehearsal on a second account.** Everyone gets the same seed, so a player can practise today's daily on a fresh anonymous player and then play on the main one. Rallies still differ with the inputs, so the gain is small. Accept it at launch. If prizes ever exist, they need sign-in and a minimum account age.

## 5. Shared code core: `mm-studios-core`

One small plain-JS module (ES module plus a `window.MMStudios` global, no dependencies, no build step needed) in `~/scout-games/core/`. Smash uses it directly. Sixes bundles it with esbuild.

| Part | Contents | Source |
|---|---|---|
| `daily` | `dateKey`, `dayNo(launch, key)`, `prevKey`, `pick(game, key, pools)` (the FNV hash from `smash/daily.js`), the streak rule, the one-attempt rule | Lift from `smash/daily.js` and generalise |
| `store` | One interface: `getRecord(key)`, `saveRecord(rec)`, `streak(today)`, `history(n)`, `startAttempt(game)`. `LocalStore` keeps today's keys (`ss_*`, `sm_*`) so no player loses data. `ServerStore` calls the API, caches locally and queues offline writes. The game never knows which one it has | `smash/daily.js` already takes a `store` function, so this is a small step |
| `identity` | Device player id, token, handle, recovery code | New |
| `share` | `shareText({ game, no, mode, context, result, strip, url })` in the agreed four-line shape. It refuses to output emoji (checks for `\p{Extended_Pictographic}`) and writes the brand as one word, "MagicMarkets" | Lift from `smash/daily.js` |
| `card` | The result card (DOM) and a share image (canvas, 1080x1350) with the same layout for both games | Lift from Smash `showResult` |
| `title` | Title-screen parts from `NOTES.md`: logo card, daily card with the DAY STREAK box, "New to ...?" card, the orange call to action, three secondary buttons, three text links, "PUBLISHED BY MM STUDIOS". Shared CSS tokens (Easter Brown `#0A0805` background, the orange accent, Inter) | Lift from the Smash title screen, checked against live Sixes |
| `rng`, `dmath` | The mulberry `rng(seed)`, `gauss`, and the deterministic maths functions | Lift `rng` from `sim.js`; `dmath` is new |
| `replay` | The contract for replay packs: `replayDaily(daily, points) -> record` and the input-log format `{ tick, type, ... }` | New |
| `conformance.js` | `node conformance.js` prints PASS/FAIL for each rule: day numbers, streaks across a missed day, one attempt, share text shape, no emoji, store round trips | New |

**Versioning.** Semantic versions. Each game copies one pinned file (`mm-studios-core-1.2.0.js`) into its own folder, so a game never breaks when the core changes, and the installed game still works offline. The hub also serves each version at `/core/v1/`.

### How Sixes adopts it (the Grok bot)

The Grok bot cannot read this repo. So:

1. Write `core/CORE.md`: a short contract the bot reads (what each part does, the storage keys, the share text shape, the input-log format).
2. Publish the module at `https://<domain>/core/v1/mm-studios-core-<version>.js`. Nelson gives the bot the URL and `CORE.md`.
3. The bot vendors the file, swaps its own daily and streak code for `core.daily` and `core.store` (keeping `ss_*` keys), and runs `node conformance.js` until every line passes.
4. Later steps in the same way: the one-attempt rule, tick-stamped input logs, the replay pack, the title parts.
5. Each Sixes release that the bot ships: Nelson keeps a copy of the source and the replay pack in `~/scout-games/sixes/` (local only). This also ends the risk that the Sixes source exists in one place only.

## 6. Rollout

Effort is in focused working days with an agent, as a rough guide. Sixes steps also depend on Grok bot time.

| # | Milestone | Contents | Effort |
|---|---|---|---|
| M0 | Decisions and setup | Section 8 decisions; domain bought; Vercel plan checked (Pro); project rename `scout-smash` to `scout-sixes`; legal check on names started | 0.5-1 |
| M1 | New home | Hub project and page; `/sixes/` rewrite; Sixes paths, manifest and service worker scoped to `/sixes/`; hand-over page on `scout-sixes.vercel.app`; privacy notice | 1-2 (+ bot) |
| M2 | Core v0.1, local only | `daily`, `store` (LocalStore), `share`, `card`, `title`, `conformance.js`, `CORE.md`. Smash adopts it. Sixes adopts it through the bot | 2-3 (+ bot 2-3) |
| M3 | Service v1 on Sixes | Neon database (production plus staging branch); players, handles, recovery codes; `start` and `submit`; Today board and percentile line; server one-attempt rule; plausibility checks (results marked unverified); rate limits; delete call | 3-5 (+ bot 1-2) |
| M4 | Smash goes public | `scout-smash` project at `/smash/`; Smash on ServerStore; Friends, Club and Week boards, and the MM Studios week board | 2-4 |
| M5 | Verified scores | `dmath` in the core; tick-stamped input logs; `replayMatch` and the Smash replay pack; cross-browser record and replay test; async verification; timing-error flags. Smash first, then the Sixes pack through the bot | 3-6 (+ bot 2-4) |
| M6 | Later, on evidence | Share image cards; challenge links (play a friend's day); ghost replays; Scout Rankings (rolling 4 weeks); optional email sign-in; optional MagicMarkets link after legal | as needed |

Sixes goes first on the service (M3) because it has players today. Verification (M5) is proven on Smash first, because its sim is in this repo and already replays exactly.

## 7. Risks

### Cheating

| Risk | Control |
|---|---|
| Edited client sends a fake score | Server replay (M5); plausibility checks and unverified marks before then |
| Quit and restart when losing | The attempt counts from `start` (decision 4) |
| Slow-mo or the demo bot in a ranked daily | Ranked mode turns them off. Replay cannot see slow-mo, so this must be a client rule, and the result records it |
| Input bot | Timing-error flags and a daily top-10 review |
| Many anonymous players for many attempts or rehearsal | Rate limits per IP; accept the rest at launch; no prizes without sign-in |
| Spam and abuse of the API | Token on every write, rate limits, the Vercel firewall |
| Offensive or impersonating handles | Word filter, reserved list, a report link, a `flags` field to hide a handle |

### Privacy

- Keep personal data to the handle. The device id and IP address still count as personal data under GDPR, so publish a privacy notice and support deletion from day one.
- Do not put the games' analytics into the MagicMarkets PostHog project (552454). Use a separate project, or none at launch, so game players are not mixed with trading customers.
- Input logs are kept for 90 days, then dropped.
- Children: a cartoon game attracts young players. Collecting no email and no birth date keeps the risk low. Any link to MagicMarkets (an 18+ product) changes this and needs an age gate.

### Parody players and brand names

- The legends are rabbit-name puns on real, living players (the current names are in `NAMES.md`). The racquets are puns on Head, Wilson and Babolat. Sixes has the same pattern for cricket. A legal check is already flagged.
- A public leaderboard and share text spread these names further: "Steffi Grass" appears in every shared Smash result. Hold public share images and any paid promotion until the legal check is done. **Superseded 2026-10-21:** no legal check; the rule is now unique, funny and not repetitive (`NAMES.md`).
- Keep every name in `config.js` (Smash already does), so a rename is a config change and a new deploy. Keep the share text built from those config names, never typed in.
- MM Studios and MagicMarkets: all copy follows the MagicMarkets rules (no emoji, no em dashes, "MagicMarkets" one word). The core's share check enforces the first and last.

### Costs

| Item | Rough cost | Note |
|---|---|---|
| Vercel Pro | About $20 per member per month | Needed for commercial use |
| Bandwidth | Sixes is about 12 MB on first load. 10,000 new players a day is about 3.6 TB a month. Vercel Pro includes about 1 TB; the rest at about $0.15 per GB is about $390 a month | **The largest cost risk.** Long cache headers, the service worker, smaller assets, or a cheaper CDN for the large files (for example Cloudflare R2, which has no egress fee) |
| Neon Postgres | Free tier at launch; paid plans from tens of dollars a month | Thousands of rows a day is small |
| Replay CPU | About $0.0002 per replay | Under $2 a day at 10,000 players |
| Domain | Tens of dollars a year | |
| Sign-in (later) | Email: near zero at this scale. Privy: per active user above the free tier | |

All prices are approximate list prices from memory. Check them before committing.

### Delivery

- **One builder for Sixes.** The Grok bot builds Sixes and the source is not here. Keep a local copy of every Sixes release and replay pack (`~/scout-games/sixes/`).
- **Sim changes break old replays.** Accepted for the playtest (Nelson, 2026-10-23): old replays are dropped, not versioned. A daily played on the old sim and sent after a sim release is flagged. Release sim changes between dailies to keep this small.
- **Maths drift between browsers.** `dmath` and the cross-browser test before verification goes live; log every mismatch.

## 8. Decisions for Nelson

**Decided 2026-10-21: Nelson accepted every recommendation below.** Still open inside decision 1: the exact domain name (see M0 status).



1. **Home domain.** A dedicated MM Studios domain with paths (`/sixes/`, `/smash/`) (recommended), or `games.magicmarkets.com`. If dedicated: which name.
2. **Vercel plan and projects.** Confirm the team moves to Pro (needed for commercial use), the rename of project `scout-smash` to `scout-sixes`, and a new `mm-studios` hub project.
3. **Sign-in.** Launch anonymous with a handle and a recovery code and no email (recommended). Add email magic link only if lost-device complaints appear. Privy only if wallet features come. A MagicMarkets account link only after legal and age review.
4. **Which attempt counts.** The first *started* ranked attempt, with an abandoned attempt closing after 30 minutes as it stood (recommended), or keep today's rule of the first *completed* attempt.
5. **Smash helper levels on the boards.** Two boards, Assisted (Coach, Hints) and Pro (Light, Off) (recommended); one board with the helper as a badge; or one fixed helper level for the ranked daily.
6. **Store.** Vercel Functions with Neon Postgres (recommended), or Supabase.
7. **Unverified scores at launch.** Launch the Sixes board with plausibility checks and an "unverified" mark before replay exists (recommended), or wait for full replay.
8. **Analytics.** A separate analytics project for MM Studios (recommended), none at launch, or the MagicMarkets PostHog project.
9. **Names before going public.** Hold Smash's public launch, share images and any promotion until the legal check on the parody players and racquet brands is done (recommended), or launch with names that can be changed by config. **Superseded 2026-10-21:** Nelson: "Ignore legal names issues, just make them unique, funny and not repetitive." No hold for a legal check; names follow `NAMES.md`.
10. **Prizes.** No prizes at launch (recommended). Any prize later needs sign-in, a minimum account age and a legal view on skill-game and promotion rules.


## M0 status (started 2026-10-21)

| Step | Owner | Status |
|---|---|---|
| Section 8 decisions | Nelson | Done: all recommendations accepted |
| Domain name | Nelson picks, then the agent buys it on Vercel with his yes | Shortlist checked on the Vercel registry on 2026-10-21 (see below) |
| Vercel plan | Nelson (dashboard, Settings, Billing) | To check: the API does not report the plan. Pro is needed for commercial use |
| Rename project `scout-smash` to `scout-sixes` | The agent, with Nelson's yes | Waiting for his yes. Tell the Grok bot first; its CLI link uses the project id, so deploys keep working |
| Legal check on names | Nelson | Not needed (Nelson, 2026-10-21): "Ignore legal names issues, just make them unique, funny and not repetitive." The names list is `NAMES.md`, checked by `node tools/names-check.js` |

**Domain shortlist** (available on 2026-10-21, Vercel registry prices in USD):

| Domain | First year | Renewal | Note |
|---|---|---|---|
| mmstudios.games | 14.99 | 31.82 | Recommended: says what it is, short |
| mmstudios.app | 9.99 | 15.00 | Cheapest long term; .app forces HTTPS (fine on Vercel) |
| playmmstudios.com | 11.25 | 11.25 | A .com, but longer |
| mmstudios.club | 6.99 | 18.46 | Fits clubs and friends boards; less clear |
| mmstudios.gg | 129.99 | 129.99 | Gaming feel, costly |

Taken: mm-studios.com, mmstudios.co, mmstudios.io, scout.games, scoutandfriends.com. (The plan to have legal check the name "MM Studios" fell away with the legal check, 2026-10-21.)

## M2 status (started 2026-10-21)

M2 does not depend on M0, so it started while the M0 steps wait for Nelson.

| Step | Status |
|---|---|
| `core/mm-studios-core.js` 0.1.0: daily, LocalStore with the first-started rule and 30-minute abandon, streak, history, share text with the copy check, rng | Done. `node core/conformance.js`: 25 checks pass, including the same daily picks, seeds, storage and share text as Smash today (400 days) |
| `core/CORE.md`: the contract for the Grok bot, including the input-log format | Done |
| Smash adopts the core | Not started. The Smash game session owns `smash/`; the switch is a small change in `daily.js` and `game.js` (`start()` when the daily starts, `progress()` after each point) |
| Sixes adopts the core | Waits for M1 (the core is published at `/core/v1/` on the new domain), or Nelson gives the file and `CORE.md` to the Grok bot directly |
| `card` and `title` parts | Moved to core 0.4, after Smash and Sixes agree the shared layout |

## Core build status (2026-10-21)

Nelson asked for the common core (daily challenges, accounts, social, brand) to be built now, unified and improved, ready for a playtest deploy on a plain `*.vercel.app` address. Domains and public launch come later.

| Part | Status |
|---|---|
| Game registry `core/games.js` | Done. One definition per game of the daily, rank, summaries, checks and boards; read by the games, the hub and the server |
| Core logic `core/mm-studios-core.js` 0.2.0 | Done. Shared `mms.*` storage with a one-time move from `sm_*` and `ss_*`, derived streaks plus an MM Studios streak, anonymous accounts, the server store with an offline outbox, social calls, share text |
| Design system and screens (`core/brand/`, `core/mm-studios-ui.js`) | Done. Title, daily card, result with the percentile line, boards (Today, Friends, Clubs, Week, Pro and Assisted), account, clubs, share image card |
| API `api/` (Vercel Function, Postgres) | Done. Players, handles, recovery codes, ranked attempts with the 30-minute close, checks, boards, week, clubs, friends, CORS for Sixes |
| Hub `index.html` | Done. Both games, today's dailies, streaks, boards |
| Tests | `node core/conformance.js` 50 pass; `node api/test.js` 46 pass (end to end on local Postgres) |
| Browser check | Done on the local dev server, phone and desktop widths |
| Smash adopts the core | Not started. The Smash game session owns `smash/`; the steps are in `core/CORE.md` |
| Sixes adopts the core | Waits for the Grok bot; the steps are in `core/CORE.md` |
| Playtest deploy | Waits for Nelson's yes: a new Vercel project for this repo and a Neon Postgres database from the Vercel Marketplace (`DATABASE_URL`) |

### Facts from the Smash session (2026-10-21)

- Vercel has no project named `scout-sixes`. The project `scout-smash` owns `scout-sixes.vercel.app` and serves the live Sixes. Do not deploy Smash to it. The Smash mobile playtest goes to a new project (proposed: `scout-smash-playtest`). The rename of `scout-smash` to `scout-sixes` is still an open M0 step.
- Smash now has home-screen icons, a web manifest and `smash/tools/build_playtest.sh` (commit 8b243b7). The build copies the player files to `~/scout-games-deploy/smash`, outside the repo. When Smash moves to `/smash/` on the platform project, its `manifest.webmanifest` and `assets/icons/` must be served at that path, with the manifest scope set to `/smash/`.
- The core works in a static build with no API (local-only mode, tested 2026-10-21), so the Smash playtest build can use the core before the API is hosted.

### Facts from the Sixes rebuild session (2026-10-21)

- The Vercel team is on the **Hobby** plan, which is for non-commercial use only. M0 step "Vercel plan" is now answered: the team needs Pro before any public MM Studios launch.
- The project `scout-smash` serves Sixes on both `scout-sixes.vercel.app` and `scout-smash.vercel.app`.
- The live "Daily Field" was never a daily: it used the fixed seed 20261015 every day, and the player picked the ground, the bowlers and the bat. Sixes is being rebuilt on the core in `sixes/` (branch `sixes`). The registry now holds the Daily Field Nelson approved: the date fixes the ground and a two-bowler attack; the player picks the bat and the helper level; Pro and Assisted boards.
- The Sixes hosting plan draft is `sixes/HOSTING.md` on the `sixes` branch (worktree `~/scout-games-sixes`). It is not approved and nothing has run. Nelson paused the Sixes rebuild on 2026-10-21 to discuss the approach.

### Platform decision (2026-10-22): leaving a ranked go ends it

The Smash menus session found a dead end: after a reload during a ranked go, the title screen locked the daily for up to 30 minutes, and the game cannot resume a match in a new page. The Smash session left the rule to the platform owner. The rule is now: leaving a ranked go (a quit, a reload or a closed page) ends it at once, and it counts as it stood. The title screen does this for any go that is not running in the page; the server records it with `POST /daily/:game/leave`; the board shows it at once. A go left early never ranks as a win, and the server now checks every progress record. The 30-minute close stays as a backstop. Tests: conformance 56 pass, API 49 pass.

## Verified scores status (2026-10-22)

Built for Scout Smash (`api/_lib/replay/smash.js`), local only. A ranked Daily Tiebreak sent with its input log is re-run on the server with the game's own sim (`smash/config.js`, `sim.js`, `scoring.js`), following `smash/game.js`: the daily's first server, point p on seed (daily seed + (p - 1) x 7919), the match's kit and helper, and the server and side the score gives.

| Result | Status | Board |
|---|---|---|
| The replay gives the same point log, score, winner and unforced errors | `verified` | shown, with a check mark |
| The replay disagrees, or the log is malformed, truncated or slowed down | `flagged` (the reasons are stored) | hidden, "under review" for the player |
| No input log (an old client), or the replay code itself fails | `submitted` (unverified) | shown, no mark |

**Measured (this Mac, Node 23):** 0.6-0.9 s of CPU per Daily Tiebreak (about 2 ms per second of play; 10-12 points, 365-390 s of play). The input log is 11-14 KB of JSON (130-150 inputs). On Vercel's active-CPU pricing that is well under $0.001 per daily.

**Tested** (`node api/replay-test.js`, 13 checks; `node api/test.js` adds 4 through the API): an honest log, an edited score, an edited error count, an edited input log, a truncated log, a slow-motion log (4x real time), malformed entries, ticks that run backwards, an unknown racquet, kit ids sent with the record, a second day with another opponent and helper, and a log from the real game: `smash/game.js` played a ranked daily in Chrome through its logged input queue, and Node replayed it to the same 5-7 (`api/fixtures/`).

**Open points:**
- **Slow motion** is caught only when each logged input carries a wall-clock `ms` stamp. Smash does not send `ms` yet (asked).
- **Other browsers:** Safari and Firefox may round `Math.sin`, `Math.hypot` and similar at the last bit. Chrome and Node agree. A Safari log that drifts would be flagged, not lost: check one Safari log before launch, and add the `dmath` module if it drifts.
- **Sim changes:** a change to the Smash sim breaks the replay of logs from before the change. The browser fixture test fails first. Before such a change goes live, give the sim a dated version, so a day replays with the sim it was played on.
- **Sixes** is wired in too (2026-10-22): `api/_lib/replay/sixes.js` calls the Sixes session's `sixes/prototype/replay.js` and compares the ball log (runs, `W`, `W<n>`), runs, wickets and balls; the log checks and slow-motion check are shared (`api/_lib/replay/common.js`). Six Sixes checks pass on an innings with no batting inputs. A real innings from the browser (`api/fixtures/sixes-browser-2026-10-22.json`, 768 inputs with swings, 0/2 off 12) replays exactly, in about 3 ms of CPU. One Sixes finding from it: the game logged two inputs after the innings, numbered ball 0, which would have flagged an honest player's daily; the Sixes session fixed it (32c4c4b). (A second report, that `replayInnings` changed the shared config, was a mistake: `batId` is the config default, and the replay works on a copy.) A second real innings with runs (`api/fixtures/sixes-browser-runs.json`, 18/0 with three fours and a six) replays in about 20 ms; removing the swing of any scoring ball, or adding a six to a dot ball, is caught. `replay.js` now copies the config on every call, so an unknown ground cannot change the shared config. That innings scored no runs, so a fixture with runs and a run-out is asked for, to test swings. **Removed 2026-10-24 (Nelson):** both Sixes browser logs and the Smash browser log are gone, with their tests. No old replays are kept for either game; the tests play innings and matches on the live sim.

## M1 hub status (2026-10-22)

The MM Studios hub (`index.html`, icons in `hub/`) is built and tested locally. Nothing is deployed.

- **What it shows:** both games with their plate icons, today's daily for each (Smash: the opponent and the court; Sixes: the attack, the ground and the format), and a Play link (Practice after today's ranked go).
- **Now (each game on its own address):** `<html data-links="urls">` links to https://scout-smash.vercel.app and https://scout-sixes.vercel.app. Each address has its own device storage, so a separate hub cannot read the games' streaks. It shows only what it knows: today's dailies and the links. It probes the API once, then stops.
- **Later (one domain):** set `data-links="paths"`. The links become `/smash/` and `/sixes/`, the device streaks show (the MM Studios streak and one per game), and with the API next to it the hub also shows the boards (Today, Friends, Clubs, Week), the player's name and friend and club links.
- **Checked** in the browser at phone size, in both modes (`?links=urls` forces the separate-address mode for a test).

**What Nelson needs to decide when he picks the domain:**
1. The domain (shortlist in "M0 status"); buying it on Vercel needs his yes, because it uses the card on file.
2. Vercel Pro for the team (Hobby is for non-commercial use only).
3. One Vercel project for the hub, the API and both games from this repo (recommended; the repo already has that layout), or a hub project that rewrites `/smash/` and `/sixes/` to the two game projects.
4. A Neon Postgres database from the Vercel Marketplace (its terms need his acceptance), for `DATABASE_URL`.

Then the work is mechanical: set `data-links="paths"`, put the hand-over page on the old game addresses (it moves the device data), and set `ALLOWED_ORIGINS` for the old addresses during the move.

## Launch on mmstudios.games: ready, and the steps (2026-10-22)

Nelson's decisions: the domain mmstudios.games; the Hobby plan for the playtest (Pro before any public promotion); Neon Postgres.

**Ready and tested locally** (nothing deployed, bought or created):

- **One Vercel project for the whole site** (the hub, the core, the API and both games), built from one commit by `tools/build_site.sh`. Each game is built by its own script in a clean worktree, with the API on and the hub's `/core/`. One project means the server's replay check always runs the same game code the players have. (A hub that proxies to the two game projects was considered and dropped: the replay could then run a different game version and flag honest players.) Tested: the built site, served locally with its API, loads the hub, `/smash/` and `/sixes/` with every file found, and both games use the API.
- **The database:** `api/migrations/` (001: players, attempts, clubs, friends), applied in order and tracked in `schema_migrations`, on the API's first query (under a lock) and with `npm run migrate`. Tested on an empty and on an existing database.
- **The hand-over:** the core moves a player's dailies, streaks and settings from a game's old address in the link's #fragment (`MMStudios.handover.go(...)` on the old address; the new page receives it at load). It never moves the player id, never overwrites, merges dailies by day, and accepts only the two old addresses. Tested across two local addresses. Not used: Nelson dropped the hand-over on 2026-10-25.
- **Environment variables:** `DATABASE_URL`, set by the Neon integration (the API also reads `POSTGRES_URL`). Nothing else is needed on one domain; `ALLOWED_ORIGINS` stays unset.

**Nelson's steps, in order** (each is his action: buying, creating accounts, accepting terms, or changing account settings), **and what the platform session does after each:**

| # | Nelson | Then the platform session |
|---|---|---|
| 1 | Confirm and buy mmstudios.games on Vercel (the game session is checking the price). | Nothing yet. |
| 2 | Say yes to a new Vercel project, `mm-studios`, in "Nelson's projects" (Hobby). | Build the site, create the project from the build folder, and deploy a preview (previews stay behind Vercel's login). Report the preview address. |
| 3 | In Vercel: project `mm-studios`, Storage, Create, Neon. Accept Neon's terms, pick the region (Singapore is closest to Hong Kong), connect it to Production and Preview, and turn on a separate database branch for previews if Neon offers it. | Read the variable names (`vercel env ls`), run `npm run migrate` on the database, redeploy the preview, and smoke-test it: a player, a ranked daily for each game, a verified replay, a board. Report the results. |
| 4 | In Vercel: project `mm-studios`, Settings, Domains: add mmstudios.games (and www, sent to it). | Deploy to production, then check https://mmstudios.games, `/api/v1/health`, `/smash/` and `/sixes/` on a phone-size screen. |
| 5 | ~~Hand-over builds on the old addresses~~. Dropped 2026-10-25 (Nelson: "don't worry about the handover, we can start fresh"): players start fresh on mmstudios.games. The old projects stay unchanged; whether they redirect to mmstudios.games before the launch is still Nelson's question. | Nothing. |
| 6 | Later, before any public promotion: Vercel Pro (Hobby is for non-commercial use). | Nothing. |

**Status 2026-10-24.** Step 2 is done (Nelson: "yes, create mm-studios"). The project `mm-studios` (prj_lFXGD79p3iA6jMPmzVvK4rd5zcNe) is in "Nelson's projects" on Hobby, linked to `~/MM Studios/deploy/site`, and the API runs in Singapore (`sin1`, vercel.json). The first deploy (e19d173) became the production deploy, because the project had none: https://mm-studios-kappa.vercel.app serves the hub, `/smash/` and `/sixes/`, and `/api/v1/health` answers. Until step 3 the API answers 503 `no_database`, and the games keep ranked results on the device. The domain mmstudios.games was registered on 2026-10-24 through Name.com (Vercel's registrar) with Vercel DNS, but it is in a different Vercel account, not in "Nelson's projects": step 4 starts with moving it into this team. **2026-10-25:** Nelson kept the domain in his other Vercel account and verified it with a TXT record; the game session added https://mmstudios.games (and www, a 308 to the apex, which needs a second TXT value) to `mm-studios`. Production is 34fff92: on a phone-size screen the hub links to `/smash/` and `/sixes/` by path, each game's service worker has its own scope (`/smash/`, `/sixes/`), the API is never cached, and Smash's share and invite links and both games' link previews name mmstudios.games (the site build rewrites them; the games' own builds keep their vercel.app addresses). Left: Neon (step 3, the boards answer 503 until then) and the second TXT value for www, both Nelson's. No hand-over (step 5 is dropped). The core still receives a hand-over link at load (`MMStudios.handover`), but nothing sends one; it can be removed later. **2026-10-25, step 3 done:** Nelson added Neon. Vercel keeps the Neon variables as sensitive, so they cannot be pulled to a laptop; the API applied migration 001 itself on its first query. Production is 9ad3df6. A smoke test on https://mmstudios.games/api/v1 passed: health; an honest Smash daily and an honest Sixes innings came back `verified` and read back on `/me` and the boards; a Smash result with the score reversed and a Sixes result with a six added came back `flagged` and are not on the boards; the hub shows the board with the verified mark. The test players were removed with `DELETE /players/me` (their results go with them), and both boards are empty again. www.mmstudios.games is verified too (Nelson added the TXT value) and answers 308 to the apex with the path kept. No launch step is left; Vercel Pro (step 6) comes before any public promotion.

## Club boards (2026-10-26)

Built on branch `clubs`, approved by Nelson ("approve the clubs"). Design and API in `CLUBS.md`. A club is a community on an approved list in the core (r/Cricket, r/tennis and 9 more); a player joins up to 3 by a club link (`/sixes/?club=r-cricket`) or the picker in You. A club board is today's top ten verified results. Migration `002_open_clubs.sql` adds two tables only (`club_picks`, `club_joins`); the API applies it on its first query after the deploy, as it did 001. Tested on a copy made by main's code: 002 applies once and old rows stay. After the deploy, `GET /api/v1/open-clubs` lists the clubs with 0 members when the tables are there.

