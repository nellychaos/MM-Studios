# Shared notes: Scout Sixes and Scout Smash

Written so either build environment (this repo, or the Grok bot that builds Sixes) can read it. Add to it when one game learns something the other can use.

## Patterns both games use

- **One tuning file.** `config.js` holds every number. The code reads it and never hard-codes tuning.
- **Deterministic fixed-step sim at 240 Hz.** Pure JS, no DOM. Same seed + same inputs = the same result, bit for bit. Inputs are events stamped with the sim tick.
- **Seeded RNG** (the same mulberry-style `rng(seed)` in both). Daily seed = `config.seed`. Smash points use `baseSeed + pointNo * 7919`, like Sixes balls.
- **A lab page that runs the real sim code** (Sixes `shotlab.html`, Smash `lab.html`), with a timing sweep from early to late.
- **`node test.js`** with PASS/FAIL lines, including a deterministic-replay check.
- **A perfect-timing demo bot** (`?demo`) for testing.

## What Smash learned that Sixes can use

1. **Pure contact model.** `sim.shotModel()` and `sim.serveModel()` take contact geometry + timing + intent and return target, pace, spin, deterministic error and the 1-sigma random scatter. The game adds the random draws, and the lab draws the scatter ellipse. If the Sixes Shot Lab ever drifts from the game, this split prevents it.
2. **A balance bot with human-like timing noise.** A perfect bot is superhuman and makes rallies never end. `tools/balance.js` runs a bot with Gaussian timing noise (25 ms) against every opponent and prints win rates. That gives a difficulty ladder in numbers: Dusty 90%, Borg 54-67%, Martina about 50%, Pete about 20%, Steffi 13-21%. Sixes could do the same per bowler tier (runs per over for a 25 ms batter).
3. **Commit the AI to its plan.** The first AI version re-measured its contact point from its body while it was still running, so the ball "passed" before it was set, and its timing error was 30-100 ms. Anchoring the contact plane to the planned contact point dropped the error to 8-13 ms. Position errors now cost off-centre contact instead of timing. The Sixes fielders and keeper may have the same issue.
4. **Players re-time while they move.** Both the AI and Scout's timing ring recompute the crossing tick every 4 ticks from the real flight.
5. **Two meanings for WASD, switched at the opponent's contact.** POSITION while the ball goes away, FOOTWORK while it comes to you. The switch moment is also the split step, which costs nothing to add. Sixes already uses WASD as footwork; a fielding or running phase could use the same switch.
6. **Measure that choices matter.** A "reading" bot (chooses footwork and swing shape from the incoming ball) is compared with a neutral bot. If reading does not win more, the skill ceiling is not real. Smash: 58% vs 49% against Borg and Chomp.
7. **Show risk as a make rate.** The Rally Lab samples the 1-sigma scatter and prints "lands in N% of the time". A flat ball from a low slice: 39%. The Sixes Shot Lab could print a boundary or out percentage the same way.

## MM Studios consistency (both games)

Nelson wants Sixes and Smash to feel like one family, published by MM Studios: the same menus and art direction, and later the same hosting, accounts and leaderboard. What Smash now follows, so Sixes can match it (or correct it):

- **Title screen**: logo card, the daily card (label "DAILY <MODE> · <CITY>", headline, "Same <deliveries / opponent> for every <batter / player> today", DAY STREAK box), a "New to ...?" card, one big orange call to action ("Walk out to bat" / "Walk on court"), three secondary buttons, three text links, "PUBLISHED BY MM STUDIOS". A live scene plays behind it.
- **Logo**: Smash uses the "Scout Smash." logo set that was made when Sixes had that name (`assets/ui/logo`). Sixes needs its own "Scout Sixes." set in the same style.
- **Daily rules**: one puzzle per UTC day (`toISOString().slice(0, 10)`); the same seed for everyone; only the first completed attempt counts; replays are practice; the day streak counts days in a row with a daily played; a result card with a share button. Sixes already has the UTC day and the streak; it does not yet limit the daily to one ranked attempt.
- **Share text**: no emoji (MagicMarkets copy rule). Title line "Scout <Game> #<n> · Daily <Mode>", a context line, a result line, a strip line.
- **Storage keys**: Sixes uses `ss_*`, Smash uses `sm_*`. Daily records in Smash: `sm_daily` (map by date key), `sm_daily_streak`, `sm_daily_last`. Each record: `{ key, no, opp, surface, won, score, log, helper, racquet, strings, stats }`. A shared service would take the same record plus the input log for a server replay.
- **Phones**: a left-thumb pad for footwork, a swipe or drag for the swing (Sixes already has a thumb pad and drag).

## Shared social layer (plan)

- One leaderboard service for both games: daily seed, one ranked attempt per day, Today / Friends / Week boards, percentile line, share card without emoji.
- Verified scores: the client sends `{ seed, inputs[] }` and the server re-runs the deterministic sim. Both games already have the sim needed for this.
- Sixes currently keeps `ss_bests` (top 8) and `ss_streak` in localStorage only, so no player can see another player's score yet. Sixes is live, so it is the place to test the service first.

## Naming to fix in Sixes

The name "Scout Smash" now belongs to the tennis game. The Sixes build still uses it in some places: the `config.js` header comment ("Scout Smash prototype"), the README title, the Shot Lab title ("Scout Smash, Live Shot Lab"), and a stadium board in the venue art.
