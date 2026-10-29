# MM Studios depth: reasons to come back after the first week

Branch `depth`, 2026-10-29. Nelson's polish batch, item 8: depth that brings players back after the first week, in both games. Built on both games; not merged, not deployed. The progression design it extends is `PROGRESSION.md`.

## 0. Decisions for Nelson

Each line has a default. Reply "go with the defaults", or change a line.

| # | Decision | Default |
|---|---|---|
| 1 | Daily rules change by the day of the week, from Monday 2026-11-02. Days before it keep the standard rule | Yes |
| 2 | Three standard days a week in each game (Mon, Wed, Fri) | Yes |
| 3 | One weekly event per game, Monday to Sunday (UTC), as often as you like; the best result of the week counts | Yes |
| 4 | Win the week's event once to keep its reward. A missed reward comes round again when the event does (every 6 weeks) | Yes |
| 5 | Event results are never ranked dailies and never go on the daily board | Yes |
| 6 | Sixes gets the Smash level of progression: 20 achievements, a souvenir from every fixture, item colours, more celebrations and titles | Yes |
| 7 | The planned opponents and bowlers (section 6) wait for their art and config; their souvenirs appear in the locker on the day they land | Yes |
| 8 | Sixes (branches `new-venues` and `sixes-cast`): from 2026-12-14 the three new grounds get an event each in weeks 7 to 9 and the three new bowlers in weeks 10 to 12, so the Sixes list comes round every 12 weeks, not 6. A missed reward then waits 12 weeks | Yes |

## 1. The rules that keep the daily fair

- **A daily rule uses only what the games already play**: a format, a start score, the balls and the wickets. No sim change, so a ranked go replays on the server with the same sim (`api/_lib/replay/`).
- **No past daily changes.** `core/games.js` `ruleOf(key)` gives the standard rule to every day before 2026-11-02. The replay check uses the rule of the record's own day.
- **An event is its own challenge.** Each week has one seed (`Games.event(game, day)`), so every attempt of the week plays the same deliveries or points, and the server can replay any attempt (`rec.event` = the week). An event never calls the daily store.
- **Unlocks stay looks only.** Event rewards are colours, titles, celebrations and souvenirs.

## 2. The player loop, week one to week four

| Week | Smash | Sixes | What brings the player back |
|---|---|---|---|
| 1 | The daily each day (a different rule most days). The guided first match. Tour stops 1-3 (the bucket hat, the backwards cap). The first event | The Daily Field each day. Series fixtures 1-3 (the white sweatbands, the sun hat, the leap). The first event | A new rule tomorrow; the next stop is one tap away; the event ends on Sunday |
| 2 | A 7-day streak: Creature of habit, the cream colours. Tour stops 4-6. The second event (a new court: Stockholm) | A 7-day streak: Daily regular, Test whites. Fixtures 4-6. The second event (Bridgetown) | Streak rewards; a new event and reward every Monday |
| 3 | Stop 7 and the Chompionships; Jumbo Ears champion; season 2 opens. Drill stars toward the volley salute | Fixture 7 and the Boxing Day Brawl; Keeper of the ashtray; season 2 opens | A season 2 ladder, one format longer; the champion's gold |
| 4 | Season 2 stops; the fourth different event win: Season ticket. Full house (all eight opponents) | Season 2 fixtures; Grand tour (all five grounds); 24 stars: Full marks | Collections: achievements, the locker, the six event rewards |
| 5+ | Season 3 and later; the events come round again; a 30-day streak: court green | The same, with pitch green at 30 days | The planned opponents and grounds (section 6) add new stops, souvenirs and events |

## 3. What unlocks when

### Smash (`smash/progress.js`): 22 achievements, 32 unlocks

| From | Unlocks |
|---|---|
| The tour | A souvenir from each opponent (8), titles Tour regular, Finalist, Jumbo Ears champion, Two-time champion; celebrations at 6 and 12 stars; the poker face at 3 stars in stop 3 |
| Streaks | Cream and brown (7 days), court green (30 days) |
| Drills | The volley salute (18 stars), Machine whisperer (all 27) |
| Weekly events | Night session navy, Some assembly required, The shrug, Terre battue, Sun cream optional, The fist pump. Achievements: Guest appearance (an event win), Season ticket (four different event wins) |
| Planned opponents | Their souvenirs, once they are in `config.js` (section 6) |

### Sixes (`sixes/prototype/src/progress.js`): 20 achievements, 33 unlocks

| From | Unlocks |
|---|---|
| The series | A souvenir from every fixture: white sweatbands (1), sun hat (2), the leap (3), ear scrunchie (4), dust hat (5), baggy green (6), maroon cap (7), gold visor and urn gold (final). Titles Machine breaker, Middle order (3 fixtures), Keeper of the ashtray, Two-time urn keeper |
| Stars | Fist pump (6 a season), shadow drive (12 a season), take guard again (3 stars at fixture 6) |
| Achievements | Red sweatband (Run like the wind), orange wristbands (Six sixes), signal it yourself (Last-ball hero), air slog (Half-century), Creature of the crease (Daily regular) |
| Streaks | Test whites (7 days), pitch green (30 days) |
| Weekly events | Vicar's straw hat, Calypso maroon, puddle hop, Scone appreciator, sauce-red wristbands, crowd wave; from 2026-12-14 also Seam reader, wipe the brow, Garden party hat. Achievement: Overseas pro |
| The new bowlers (section 6) | Captain's armbands, Sunglasses cap, Long-sleeve sun hat: face the bowler in any innings (free play, an event, a fixture) |

The ten new Sixes achievements: Half-century, Golden duck (secret), Boundary rider, Strike rotator, With balls to spare, Grand tour, Super Over hero, Bare paws (secret), Full marks, Overseas pro.

## 4. Daily rules (from Monday 2026-11-02, by the day of the week, UTC)

| Day | Smash | Sixes |
|---|---|---|
| Mon | Standard: first to 7 | Standard: 12 balls, 3 wickets |
| Tue | Sprint: first to 5 | Last pair: 12 balls, 1 wicket |
| Wed | Standard | Standard |
| Thu | Comeback: from 2-4 down, first to 7 | Blitz: 6 balls, 2 wickets |
| Fri | Standard | Standard |
| Sat | Super tiebreak: first to 10 | Long handle: 18 balls, 3 wickets |
| Sun | Sprint: first to 5 | Last pair: 12 balls, 1 wicket |

- Smash: the formats are `smash/config.js` `tiebreak`, `tb5` and `tb10` (the last two are daily-only, off the Practice list). A comeback starts the scorebug at 2-4; the point log holds only the points played; the registry check adds the start score.
- Sixes: the day's balls and wickets go to the game as limits, as a series fixture's do.
- **For the difficulty session:** the new daily formats are Smash Sprint (first to 5), Super tiebreak (first to 10) and Comeback (from 2-4 down), and Sixes Last pair (1 wicket), Blitz (6 balls, 2 wickets) and Long handle (18 balls). They use the day's opponent or attack and the player's helper, as the standard daily does.

## 5. Weekly events (Monday to Sunday, UTC)

Practice has a row for the week's event under the tour or series row. Its card shows the opponent or attack, the court or ground, the format, your best this week and the reward; then Walk on court or Walk out to bat. Smash events are a match (the best: a win, then the point margin, then the fewest errors). Sixes events are a chase (the best: a chase won, then the most balls to spare, then wickets in hand; a lost chase ranks by runs).

| Week of | No. | Smash | Format | Sixes | Chase |
|---|---|---|---|---|---|
| 2026-11-02 | 1 | The Pretzel Night Session (New York) | Lleyton Chewitt, a short set | The Vicarage Tea Interval (Nether Snuffling) | 30 off 12, 3 wickets |
| 2026-11-09 | 2 | The Flatpack Indoor Classic (Stockholm carpet) | Steffi Grass, first to 10 | The Calypso Slogfest (Bridgetown) | 28 off 12, 3 wickets |
| 2026-11-16 | 3 | The Lawnmower Shootout (grass) | Pete Hopras, from 2-4 down, first to 7 | The Monsoon Mayhem (Kolkata) | 36 off 18, 3 wickets |
| 2026-11-23 | 4 | The Croissant Crawl (clay) | Bjorn Boing, a short set | The Pavilion Picnic (London NW8) | 24 off 12, 2 wickets |
| 2026-11-30 | 5 | The Heatwave Hustle (Melbourne) | Novak Jogovic, a short set | The Barbecue Bash (Melbourne) | 16 off 6, 2 wickets |
| 2026-12-07 | 6 | The Rain Delay Rumble (grass) | Martina Netratilova, first to 5 | The Floodlit Frenzy (Kolkata) | 32 off 12, 3 wickets |
| 2026-12-14 | 7 | The Yacht Rock Grind (Monte Carlo) | Andy Furry, first to 10 | The Gale Force Gamble (Wellington) | 26 off 12, 3 wickets |
| 2026-12-21 | 8 | The Bento Box Open (Tokyo) | Martina Netratilova, a short set | The Tablecloth Tussle (Cape Town) | 24 off 12, 3 wickets |
| 2026-12-28 | 9 | The list starts again: The Pretzel Night Session | | The High Altitude Hoick (Dharamsala) | 30 off 12, 3 wickets |
| 2027-01-04 | 10 | | | The Grey Sky Grind (London NW8; Pat Cummquat and the club medium) | 24 off 12, 2 wickets |
| 2027-01-11 | 11 | | | The Sightscreen Sprint (Bridgetown; Kagiso Rhubarba and the bouncer specialist) | 26 off 12, 3 wickets |
| 2027-01-18 | 12 | | | The Googly Garden Party (Kolkata; Rashid Kale and the off-spinner) | 34 off 18, 3 wickets |
| 2027-01-25 | 13 | | | The Sixes list starts again: The Vicarage Tea Interval | |

From 2026-12-14 (branches `new-venues` and `sixes-cast`) each game has a second calendar entry: the six events in the same order, then the new events. Smash: the two new venues (8 weeks). Sixes: the three new grounds, then the three new bowlers (12 weeks). The week number still counts from 2026-11-02, so week 7 is the first new event and no earlier week changes. Rewards: Riviera blue (colours) and Hanami regular (title) in Smash; Weathervane (title), Cape slate (colours), Thin air specialist (title), Seam reader (title), Wipe the brow (six celebration) and Garden party hat (head) in Sixes.

`Games.events(game, day, n)` prints the calendar from any day. To change it, append `{ from: '<a future Monday>', list: [...] }` to the game's `events` in `core/games.js`; never edit an old entry.

**The event board.** The live builds have no API (`api: false`), so the board is your best of the week on this device (the progress counter `ev<year>`, which a merge keeps at the higher value, and the summary in `sm_event_best` or `ss_event_best`). The server board is the next step: a route `GET boards/<game>/event?week=` over a new attempts kind, and `POST event/<game>/submit` with the input log; `api/_lib/replay` already replays an event attempt (`rec.event`). Not built: it touches `api/_lib/app.js` and the database, which need Nelson's go-ahead.

## 6. Planned opponents and grounds (for the art polish session)

Names checked with `tools/names-check.js` (no shared word with any other name). The data is in `smash/progress.js` and `sixes/prototype/src/progress.js` (PLANNED): each souvenir joins the locker the day its opponent or bowler type is in `config.js`, and a new event can use them from a future Monday.

### Smash opponents

Built 2026-10-29 (branch `smash-cast`): all five are in `smash/config.js` with their art, reactions and lines (`smash/CAST.md`, "The depth cast"), their souvenirs are in the locker, and `core/games.js` names them, so a weekly event from a future Monday can use them. Not in the daily pool yet.

| Name | Style (for config) | Signature item (the art) | Souvenir for Scout |
|---|---|---|---|
| Roger Fluffderer | All-court artist, one-handed backhand | A cream cardigan for the walk-on and a monogram headband (RF) | Monogram headband (`headband` with a badge) |
| Rafa Nadill | Lefty heavy-topspin grinder | A bandana and long shorts he tugs after every point | Bandana (a new `bandana` kind) |
| Serena Willyams | Power baseliner, big first serve | A gold visor and beaded braids | Gold visor (`visor`) |
| John McBunroe | Serve and volley, argues with the umpire | A red headband and a speech label: "You cannot be serious" | Red wristbands (`wristbands`) |
| Naomi Oatsaka | First-strike hitter | Walk-on headphones and a white visor | Walk-on headphones (a new `headphones` kind) |

### Smash courts

New York (`nyc`) and Stockholm carpet (`carpet`) are built and now have events. Built on branch `new-venues` (2026-10-29): Monte Carlo clay (`montecarlo`, the harbour behind the stands) and Tokyo hard court (`tokyo`, indoors, cherry-blossom banners). Their events start 2026-12-14 (section 5). Conditions and measurements: `VENUE-AUDIT.md`, "New venues".

### Sixes bowlers

Built on branch `sixes-cast` (2026-10-29), all three in free play (not the Daily Field: its attacks are fixed in `core/games.js`). The sim types and their tells are in `sixes/prototype/config.js` (bowlers, cast) and `sim.js`; the actions in `src/bowler.js`; the items in `src/cast3d.js`; the placement in `DIFFICULTY.md`, "The bowlers by tier".


| Name | Type (for config) | Signature item (the art) | Souvenir for Scout |
|---|---|---|---|
| Pat Cummquat | `swingbowler`: right-arm fast, swings it late | A captain's armband and a calm face | Captain's armbands (wristbands, navy and gold) |
| Kagiso Rhubarba | `tearaway`: express pace, short and sharp | Sunglasses pushed up on the cap peak | Sunglasses cap (cap, pink) |
| Rashid Kale | `wristspin`: leg-spin and the googly | Long sleeves, a sun hat and a whirl of the wrist before each ball | Long-sleeve sun hat (sun hat, green) |

| Type | Tier | How it plays | The tell | The action |
|---|---|---|---|---|
| `swingbowler` | Advanced | 36 m/s, pitched up. The swing starts 30 percent of the way to the pitch and is full from 70 percent: by two thirds of the way 10 percent of the movement is done (the Swing quick: 44 percent) | The seam leans the way it will swing, upright for the straight one: in the release cam, on the wrist and on the ball all the way (0.8 s before the release) | The pace clip at 0.9 speed (smooth), a medium run (1.6 s). Captain's armband (navy, gold edges, a C) on the left arm |
| `tearaway` | Elite | 45.5 m/s, half short. No slower ball | The short ball leaves the hand 0.14 m higher: a bigger leap, and "arm high" in the release cam (0.6 s) | The pace clip at 1.1 speed, the longest run (2.4 s). A pink cap with the sunglasses on the peak |
| `wristspin` | Elite | 25.5 m/s, flat. Leg-break, googly (35 percent), top-spinner | The googly comes out of the back of the hand (the hand turns over 0.6 s before the release) and the ball spins the other way in the air; the release cam shows it too | The spin clip at 1.15 speed, four quick steps (0.5 s run). The wrist rolls the ball round at the mark. A green sun hat and long sleeves |

### Sixes grounds

Nether Snuffling (`village`) and Bridgetown (`bridgetown`) are built and now have events. Built on branch `new-venues` (2026-10-29): Wellington (`wellington`, a crosswind in the sim and in the flags), Cape Town (`capetown`, the mountain behind the bank at the bowler's end) and Dharamsala (`dharamsala`, snow peaks behind the sightscreen, thin air). Their events start 2026-12-14 (section 5).

## 7. What is built and tested

- `core/games.js`: `ruleOf`, the rules in `describe()` and in `check()`, `Games.event`, `Games.events`.
- `api/_lib/replay/smash.js` and `sixes.js`: the day's rule and event attempts; `sixes/prototype/replay.js` ends a chase at its target. `api/replay-test.js`: 13 new checks (each rule replays and passes the registry check; an event attempt replays; a wrong week is refused).
- Smash: `game.js` (the daily rule, the event row, card and result), `progress.js`, `config.js` (`tb5`, `tb10`), `test.js` (21 checks).
- Sixes: `src/progress.js`, `src/app3d.js` (colour sets, the worn celebration clip), `src/ui/menu.js` (the daily rule, the event row, card, chase and result), `app3d.bundle.js` rebuilt, `progress.test.mjs` (15 checks).
- `NAMES.md`: the events and the planned opponents and bowlers.
- Personal bests (section 8): `core/mm-studios-bests.js`, `core/bests-test.js` (20 checks, in `npm test`), Smash drills and matches, Sixes nets drills and innings; 7 Smash and 6 Sixes checks.

## 8. Personal bests (the Scout Swing pattern)

One best per challenge, on the device (`core/mm-studios-bests.js`, global `MMStudiosBests`, save `mms.bests.<game>`). The key is the challenge id plus a fingerprint of the settings that make the challenge, so a changed challenge starts fresh and a renamed one keeps its best (names, labels, cast lines and colours are left out of the fingerprint; object key order does not matter; a rule written as a function counts by its source). A daily replayed as practice is a practice best, kept apart from the main best.

| Game | Challenge | Id | What is in the fingerprint | Best |
|---|---|---|---|---|
| Smash | A drill | `drill:<id>` | The drill's feed, the ball count, the ball machine's numbers, the drill rules (`Sim.drillCheck`), the helper | The most good balls |
| Smash | A match | `vs:<opponent>` | The opponent's numbers, the court id and physics, the format, a start score, the helper | A win, then the point margin, then the fewest errors |
| Sixes | A nets drill | `drill:<id>` | The bowler and the balls, the rule for a good ball, 10 balls, the assist setting | The most good balls |
| Sixes | An innings | `innings:<ground>` | The ground's config, the attack's bowler configs, the balls, the wickets, a target, the helper | Runs, then wickets in hand; a chase: won, then balls to spare |

The result screens show the core chip "New best" when an old best is beaten (not on a first go): the Smash score panel (matches, the daily, the tour and the events), the Smash drill result, the Sixes innings result and the Sixes nets card. The newest 400 bests per game are kept. Nothing here reaches a sim or the daily store.

