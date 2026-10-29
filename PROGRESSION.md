# MM Studios progression: a tour, unlocks and achievements

Design approved by Nelson 2026-10-22 (the defaults). Sixes built its part on main (section 7). Smash is on branch `progression-v2` (2026-10-24), placed in the Matchday menus: see section 2a. The shared core parts are on main (section 6).

The aim: give players reasons to come back besides the daily. The next layer (daily rules, weekly events, Sixes at the Smash level, the planned opponents) is `DEPTH.md`. A tour to climb, things to earn and wear, and funny achievements to collect.

## 0. The decisions for Nelson

Each line has a default. Reply "go with the defaults", or change a line.

| # | Decision | Default |
|---|---|---|
| 1 | Unlocks are for looks only. Racquets, strings, tension and the helper stay open to everyone, because they change the sim and the daily uses them | Yes |
| 2 | The tour is "The Jumbo Ears Tour": 7 stops and a final, each opponent once, Steffi Grass in the final | Yes |
| 3 | Each stop has 3 stars: win it, meet its goal, win it at the Light or Off helper | Yes |
| 4 | After the final, Season 2 opens: the same stops, one format longer | Yes |
| 5 | Scout's unlocks: a souvenir from each opponent he beats (a hat or bands in Scout's colours), celebration styles, item colours and a title | Yes |
| 6 | 20 achievements, 3 of them secret until earned | Yes |
| 7 | In a ranked daily, achievements wait quietly and show on the result card, never in the middle of a point | Yes |
| 8 | Phase 2 (later, with the venue art session): racquet finishes and venue times of day. Venue times of day never apply to the daily | Yes |

## 1. The rule that keeps the daily fair

The ranked daily must be the same for everyone. So:

- **No unlock reaches the sim.** The sim setup for a point is the seed, the opponent, the surface, the racquet, the strings, the tension and the helper. None of these is ever locked. Every unlock is presentation: something Scout wears, how he celebrates, a word under his name.
- **The tour and the achievements never touch the daily store.** They read finished results; they never call `store.start`, `progress`, `save` or `leave`, and they add nothing to the input log.
- **Nothing pops up in a ranked point.** Achievements earned in the ranked daily show on the result card.
- **A test proves it.** `node smash/test.js` replays a ranked daily with an empty and a full progression save and checks the two runs are the same, tick for tick.

## 2. The Smash tour: The Jumbo Ears Tour

"Big Ears" is the old nickname for the Davis Cup trophy, and Scout has very big ears. "Big" is already in the MRB Big Dig bat, and the names rule allows no shared word, so the tour is "Jumbo Ears".

### The stops (Season 1)

A stop opens when you win the stop before it. You can replay any open stop for stars. Each opponent plays once; Steffi Grass waits in the final.

| # | Stop | Opponent | Venue | Format | Goal (the second star) |
|---|---|---|---|---|---|
| 1 | The Sandwich Invitational | Tim Henmunch | Grass, London SW19 | Tiebreak | Win by 4 points or more |
| 2 | The Net Post Cup | Lleyton Chewitt | Hard court, Melbourne | Tiebreak | Hit a winner off his serve (a return winner) |
| 3 | The Poker Face Trophy | Bjorn Boing | Clay, Paris | Short set | Win a rally of 12 shots or more |
| 4 | The Wrong Way Round Robin | Martina Netratilova | Grass, London SW19 | Short set | Pass her with a winner while she is at the net |
| 5 | The Changeover Snack Masters | Novak Jogovic | Hard court, Melbourne | Short set | Win with 3 errors or fewer |
| 6 | The Woolly Hat Marathon | Andy Furry | Clay, Paris | One set | Win a point with a drop shot or a lob |
| 7 | The Yawning Grand Prix | Pete Hopras | Hard court, Melbourne | One set | Break his serve |
| Final | The Chompionships | Steffi Grass | Grass, London SW19 | One set | Hit 3 aces or more |

Each event name is a joke about that opponent's `cast` line in `smash/config.js`. The names go into `NAMES.md`, so `tools/names-check.js` checks them against every other name in both games.

### Stars

| Star | How |
|---|---|
| 1 | Win the stop |
| 2 | Win it and meet its goal in the same match |
| 3 | Win it with the helper at Light or Off |

8 stops x 3 stars = 24 stars a season. The best result at each stop is kept.

### Seasons

- Winning the Chompionships makes Scout the Jumbo Ears champion (season 1).
- Season 2 then opens. The same eight stops, each **one format longer** (Tiebreak to Short set, Short set to One set, One set to Best of three; Best of three stays). Stars start again for the new season; the best of each earlier season stays on the record.
- The title screen shows "Season 2, stop 3 of 8".
- There is no end. Season 4 and later are all Best of three at the last stops.

### The tour screen

A ladder on paper, one row per stop: the event name, the opponent, the venue, the format, the three stars, and a state (won, next, locked). The next stop is the one orange action: "Play the Poker Face Trophy". A locked stop says what opens it ("Win the Net Post Cup"). Each row opens a short card with the goal and the opponent's line, then "Walk on court".

A tour match is a normal match (the `match` mode) with the stop's opponent, surface and format, and the player's own kit and helper.

### 2a. As built on the Matchday menus (branch `progression-v2`, 2026-10-24)

The first build (branch `progression`) was for the old menus: a "Tour" button on the title and its own screen. `progression-v2` places it in the Matchday layout (`core/MENUS-REDESIGN.md`), the same way Sixes places The Little Urn Series:

- **Practice:** the top row is "The Jumbo Ears Tour" with where you are ("Stop 3 of 8", "Season 2, stop 3", "Champion"). Today (the title) is unchanged.
- **The tour page** (a full page with Back, as How to play): tabs Tour, Achievements and Locker. Tour: the season and stars, Scout's title, the ladder. Only the next stop shows its goal; a tap on a locked stop says what opens it. A champion gets "Start season N".
- **A stop:** a sheet with the opponent, court and format, the opponent's line, three star rows (win, the goal, win at Light or Off with the helper you would play at now) and "Walk on court".
- **The tour result:** the match result layout (verdict, scorebug, numbers), the three star rows and one line ("2 new stars. The Net Post Cup is open."). One orange action: "Next stop" (opens that stop's sheet), "Play it again" or "See the locker"; Tour and Stats are quiet.
- **Awards:** a toast during a match for a point award. Awards at match point and at the end of the match have no toast; every result (match, tour, daily) lists them under its actions, so the orange action stays in view. In a ranked daily nothing shows until the result card.
- **The title under Scout's name** shows on the tour page only. The Matchday title has no name line, so it is not on Today.
- **The leap** (the default celebration) sets nothing, so Scout's reactions stay as on main until the player picks another one.

## 3. Unlocks: Scout's locker

All for looks. Everything is earned in play; nothing is bought.

### Souvenirs (what Scout wears)

Beat an opponent on the tour for the first time and Scout keeps a souvenir: that opponent's signature item, made in Scout's colours (Easter Brown and Snow Bunny, so it reads on his orange fur). The items already exist in `smash/cast3d.js`; Scout wears them on the same rig.

| From | Souvenir | Slot |
|---|---|---|
| Tim Henmunch | Bucket hat | Head |
| Lleyton Chewitt | Backwards cap | Head |
| Bjorn Boing | Headband | Head |
| Martina Netratilova | Visor | Head |
| Novak Jogovic | Cap | Head |
| Andy Furry | Woolly hat | Head |
| Pete Hopras | Wristbands | Wrists |
| Steffi Grass | Scrunchie | Head |

One head item and the wristbands can be worn together. "Nothing" is always a choice.

### Item colours

| Colours | How |
|---|---|
| Brown and cream | From the start |
| Cream and brown | A 7-day daily streak |
| Court green (the Smash colour, `#6CBFA0`) | A 30-day daily streak |
| Champion gold | Win the Chompionships |

### Celebrations (after Scout wins a point)

Built from the clips Scout already has, so no new animation is needed.

| Celebration | Clip | How |
|---|---|---|
| The leap | `celebrate` | From the start |
| Air smash | `smash` | Achievement "Title track" |
| Hop, hop, hop | `split_step`, 3 times | 6 tour stars |
| Shadow forehand | `forehand` | 12 tour stars |
| Lap of honour | `run`, twice | Achievement "Passport stamped" |
| Poker face | `idle`, no face | Three stars at the Poker Face Trophy |
| Volley salute | `volley_fh` | 18 drill stars |

### Titles (a word under Scout's name)

Shown on the title screen and the result card. When accounts go live, the boards can show them too.

| Title | How |
|---|---|
| Club hitter | From the start |
| Tour regular | Win 3 tour stops |
| Finalist | Reach the Chompionships |
| Jumbo Ears champion | Win the Chompionships |
| Two-time champion (and up) | Win it again in a later season |
| Machine whisperer | Three stars on every drill |
| Creature of habit | A 7-day daily streak |

### Phase 2 (later, with the venue art session)

- **Racquet finishes:** a champion finish for each racquet (the same frame, a new paint job). Needs a livery option in `kit3d.js`.
- **Venue times of day:** Melbourne in the day, SW19 at dusk, Paris under the lights. Needs a lighting option in `venue3d.js`. For matches and the tour only; the daily keeps the standard look, so every player sees the same court.

## 4. Achievements (Smash)

20 achievements. They count in matches, tour stops and the daily (practice, drills and the guided match do not count, except the drill one). Secret ones show as "Secret" until earned.

| # | Name | How to earn it |
|---|---|---|
| 1 | Serve and goodnight | Win the match with an ace on match point |
| 2 | Passport stamped | Win a match on grass, on hard court and on clay |
| 3 | Bagel with everything | Win without the opponent scoring: 7-0 in a tiebreak, or a set to love |
| 4 | Rabbit's foot | Win a match after facing a match point |
| 5 | Pen pals | Play a rally of 20 shots or more |
| 6 | Floor show | Dive for a ball and still win the point |
| 7 | Feather duster | Hit a drop shot winner |
| 8 | Over the top | Lob an opponent who is at the net, for a winner |
| 9 | Title track | Hit a smash winner |
| 10 | Net worth | Win 5 points at the net (volley, half-volley or smash) in one match |
| 11 | Speeding fine | Land a serve at 180 km/h or more |
| 12 | Not a hair out of place | Win a match with no errors and no double faults |
| 13 | Ace stack | Hit 5 aces in one match |
| 14 | The yips (secret) | Hit 3 double faults in one game |
| 15 | Full house | Beat all eight opponents |
| 16 | Jumbo Ears | Win the Chompionships |
| 17 | Teacher's pet | Earn all 24 stars in one season |
| 18 | Machine whisperer | Three stars on every drill |
| 19 | Creature of habit (secret) | Play the daily 7 days in a row |
| 20 | No stabilisers (secret) | Win a match with the helper Off |

The thresholds (20 shots, 180 km/h) are checked against the sim before the build: each one must be possible at every helper level and not easy.

An earned achievement shows a toast in a match ("Achievement: Feather duster"), or a row on the result card after a ranked daily. The achievements screen lists all 20: name, the line, and the date earned.

## 5. Storage: device first, ready for the server

One save per game in the core store: `mms.progress.<game>`. Everything has a date, so two copies (two devices, or the device and the server) merge without a conflict.

```js
{
  v: 1, game: 'smash', updated: '2026-10-22T09:14:03Z',
  tour: {
    season: 2,
    stops: { s1: { 1: { stars: [1, 1, 0], best: '7-3', at: '...' }, 2: { stars: [1, 0, 0], at: '...' } } }, // by stop id, then by season
    titles: [{ season: 1, at: '...' }]                                                                       // each Chompionships won
  },
  ach:  { mp_ace: { at: '...' } },                       // earned achievements
  have: { 'head.bucket': { at: '...', from: 'stop:s1' } }, // unlocked items, by slot and id
  wear: { head: 'bucket', wrists: null, colours: 'brown', celebrate: 'smash', title: 'finalist', at: '...' },
  seen: { won: { grass: 1, clay: 1 }, beat: { dusty: 1 } } // counters some achievements need
}
```

**The merge rule** (a pure function in the core, tested in Node): achievements and unlocks join (the earlier date wins); stars take the higher value of each star; the season and the counters take the higher value; `wear` takes the newer copy. So the same function serves two devices now and the server later.

**The server, when accounts go live:** `GET` and `PUT /api/v1/progress/:game`. The client sends its copy, the server merges and sends the result back. Progression is not ranked, so the server keeps it but does not replay it. A recovery code moves it with the player.

## 6. The shared parts in the core

The platform session owns `core/`. The parts below go there with that session's review.

| Part | File | What it does |
|---|---|---|
| The progress store | `core/mm-studios-progress.js` (global `MMStudiosProgress`) | Load, save and merge `mms.progress.<game>`. `award(id)`, `has(id)`, `earn(unlockId)`, `wear(slot, id)`, `stop(id)` and `recordStop(id, { won, goal, pro, best })`, `newSeason()`, the queue of new awards for the UI. Plain JS, runs in Node |
| The achievement engine | the same file | A game passes its list: `{ id, name, text, secret, check(ctx) }`. The game calls `check(event, ctx)` at its own moments (a point, a match, a daily, a drill, a tour stop). The engine runs each unearned achievement once, saves new ones, and returns them |
| The unlock rules | the same file | A game passes `{ id, slot, name, from }`, where `from` is an achievement, a stop, a star total, a drill-star total or a daily streak. `refresh(ctx)` earns every unlock whose rule is now true |
| The screens | `core/mm-studios-ui.js` | `UI.ladder(stops)` (the tour), `UI.achievements(list, state)`, `UI.locker(slots, state, onWear)`, and `UI.earned(list)` (the rows on a result card). Classes `mms-ladder`, `mms-ach`, `mms-locker` in `brand/mm-studios.css` |

Each game keeps its own content: its stops, its achievements and how it detects them, and how Scout wears an item.

## 7. Scout Sixes: the same pattern (the Sixes session builds it)

### The series: The Little Urn Series

A ladder of 7 fixtures and a final across the three grounds (Kolkata, Lord's NW8, the Melbourne Test). Each fixture is an innings against one attack with a target. Win it (meet the target) to open the next.

| # | Fixture | Attack | Ground | Target (the first star) | Goal (the second star) |
|---|---|---|---|---|---|
| 1 | Throwdowns at dawn | Fred Truehutch (machine) | Nets | 15 off 12 balls | No wicket lost |
| 2 | First morning | Glenn McGrass (trundler) | Lord's NW8 | 20 off 12 | Hit a four through the off side |
| 3 | Turning pitch | Muttiah Muralitwitch (offspin) | Kolkata | 18 off 12 | Hit a six over long-on |
| 4 | Swing and a prayer | Jimmy Andersprout | Lord's NW8 | 22 off 12 | Leave 2 balls outside off |
| 5 | Dust bowl | Anil Crumble and Wasim Hakram | Kolkata | 24 off 12 | Hit 2 sixes |
| 6 | The leg-spin riddle | Shane Lawn (legspin) | Melbourne Test | 26 off 12 | No dot balls in the last over |
| 7 | Chin music | Jasprit Binkrah (express) | Melbourne Test | 28 off 12 | Hit a six off a bouncer |
| Final | The Boxing Day Brawl | Curtly Ambush and Dale Burrow | Melbourne Test | 32 off 12 | Six off the last ball to win |

The third star is the same as Smash: meet the target at the Light or Off helper. Season 2 raises each target by 4 runs. The Sixes session may rename the fixtures; every name goes through `NAMES.md`.

### Sixes unlocks (looks only)

- **Bats stay open.** The bats have feel numbers in the sim (`config.bats`), and the daily lets the player pick the bat, so a bat is never locked. Bat stickers and grip colours can be unlocks.
- **Scout's kit:** cap and helmet colours, a sweatband, pad straps in the unlock colours.
- **Celebrations** after a six or a fifty: a bat raise, a helmet off, a bat twirl, from the clips the Sixes rig has.
- **Titles:** Net bowler's nightmare, Little Urn winner, and so on.

### Sixes achievements (a starting list for the Sixes session)

| Name | How |
|---|---|
| Last-ball hero | A six off the last ball of an innings |
| Out of the ground | A six of 90 m or more |
| Sticky wicket | Bat out 12 balls without scoring a boundary and without losing a wicket |
| Run like the wind | Run 3 in one ball |
| Ran out of luck (secret) | Get run out going for a third |
| Hat-trick ducker | Survive three balls in a row from the express bowler |
| Six sixes | Hit 6 sixes in one innings |
| Full set | Win a fixture at every ground |
| Boxing Day | Win the Boxing Day Brawl |
| Daily regular | A 7-day Daily Field streak |

## 8. What the build covers (after approval)

1. `core/mm-studios-progress.js`, the UI parts and the CSS, with Node tests, reviewed by the platform session.
2. `smash/progress.js`: the stops, the achievements, the unlocks and the detection from the sim's point log and the match.
3. Hooks in `smash/game.js`: the tour row on Practice, the tour page (tour, achievements and locker tabs), the tour match, the achievement toasts and result rows, and Scout's worn item and celebration in `render3d.js`.
4. Tests: every achievement trigger driven from the sim, tour progress, unlocks, save and resume, the merge, and the ranked daily unchanged. On a desktop and in the phone view.
5. Sixes: the core parts and this section 7 go to the Sixes session.

Branch `progression-v2`, worktree `~/MM Studios/worktrees/progression-v2` (the first build, branch `progression`, was for the old menus). Not merged, not deployed.
