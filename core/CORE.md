# MM Studios core: the guide for every Scout game

The shared platform for MM Studios games: Scout Sixes (cricket) and Scout Smash (tennis). One daily-challenge model, one player across all games, one set of boards and clubs, and one design system. Written so the Grok bot that builds Sixes can adopt it without access to this repo. The plan behind it is `PLATFORM.md`.

Every game follows `core/GAME-CONTRACT.md`: the checklist of what each game shares (the same boards, social system, infra, telemetry, offline rule and tests). Set by Nelson, 2026-10-30.

Version 0.6.0 (2026-11-03). Added since 0.5.0: rivals (`social.rivals`, `rivalsToday`, `invite`, `startRematch`, `rematchFor`), challenges from any round (`createChallenge(game, null, { round })`, `serverStore.lastRound`), send it back (`createChallenge(null, null, { reply })`), and the month board (`social.month`). The week board now counts the best 5 days of 7. In the UI: the Rivals row in settings, `rivalsSheet`, the rivals line, Rematch and Send it back on the result card, "Make a challenge" on a practice round, and "This week", "This month" and Rivals in Boards, Week. No game code changed. See `SOCIAL.md`, "Rivals".

Version 0.5.0 (2026-10-29). Added since 0.4.0: challenge links and friend leagues (`MMStudios.challenge` for the key moment and the head-to-head; the `social` calls `createChallenge`, `challenge`, `takeChallenge`, `replyChallenge`, `activeChallenge`, `leagues`, `createLeague`, `joinLeague`, `leaveLeague`, `leagueWeek`; `serverStore.reply` and `challengeResult` for a practice round). A game passes `onChallenge` (its startDaily) to `MMStudiosUI.acceptLinks`, logs inputs in a practice daily, sends that round to `mstore.reply`, and puts `MMStudiosUI.leaguesRow(conn)` in You. See `SOCIAL.md`.

Version 0.4.0 (2026-10-26). Added since 0.3.0: open clubs, a daily top ten for each community on an approved list (`MMStudios.clubs`, the `social` calls `openClubs`, `myClubs`, `joinOpen`, `leaveOpen`, `clubBoards`, the board scope `open`, and the share line "3rd in r/Cricket today"). A game calls `MMStudiosUI.acceptLinks(conn)` once at load and puts `MMStudiosUI.clubsRow(conn)` in its You settings, opening `MMStudiosUI.clubPicker(conn, { sport })`. See `CLUBS.md`.

Version 0.3.0 (2026-10-22). Added since 0.2.0: the local-only mode for static builds, the `afterCard` slot, the leave rule (`running`, `leave`, `onResume`), the shared screen parts, the scorebug spec, Sixes run-outs (`W<n>`), dated daily pools, and the guide kit.

**Caching:** a game's service worker must load `core/*.js` and `core/brand/*.css` network first, like its own code. Only fonts, images and audio may come from the cache first. Otherwise a player keeps an old core after a deploy.

## What is in it

| File | What it does |
|---|---|
| `games.js` | The game registry. The one definition of each game's daily: launch day, rules, what today's challenge is, how a result ranks, how it reads, how it is checked, its boards. The games, the hub and the server all read it |
| `mm-studios-core.js` | Logic, no DOM: days and seeds, device storage, accounts, the server store, social calls, share text with the copy-rule check |
| `mm-studios-ui.js` | Screens and parts: title screen, daily card, result card with the percentile line, boards, account, clubs, sheets, toasts, sharing with an image card |
| `brand/mm-studios.css` | The design system: tokens, type, surfaces, buttons, boards, sheets |
| `mm-studios-progress.js` | Progression for any game (`PROGRESSION.md`): a tour of stops with stars and seasons, achievements, and unlocks for looks. Global `MMStudiosProgress` |
| `mm-studios-input.js` | The touch stream for any game: every pointer sample between frames (`getCoalescedEvents`, else the event itself), each with its own event time, kept for a time span. Phones deliver touch in bursts, so one point per frame stamped in the handler made the same swipe read differently (the Scout Swing lesson). `tools/touch-sim.js` simulates phone streams; `tools/touch.test.js` locks the shot spread in both games. Global `MMStudiosInput` |
| `mm-studios-bests.js` | Personal bests for any game (`DEPTH.md` section 8): one best per challenge, keyed to the id plus a fingerprint of what makes the challenge; practice bests apart; the "New best" chip. Global `MMStudiosBests`. `node core/bests-test.js` (20 checks) |
| `loop-test.js` | `node core/loop-test.js`: the Daily loop (34 checks): the streak freeze, the daily goals, the archive. In `npm test` |
| `mm-studios-guide.js` | The guided first match, for any game: the step runner (marks, skip, save and resume), ghost hints drawn on a canvas, and the step card. Global `MMStudiosGuide` |
| `mm-studios-telemetry.js` | Play events to PostHog (only with a project key), browser error reports and the Send feedback sheet (both to the API). Global `MMStudiosTelemetry`. See `TELEMETRY.md` |
| `brand/fonts/`, `brand/*.svg`, `brand/*.png` | Inter, Instrument Serif (the display fallback for Feature Deck Condensed), Barlow Condensed (in-game HUD only), the Scout silhouette, the MM ears mark |
| `mm-studios-infra.js` | The device and network safety net, loaded first (from Scout Swing): lite graphics, the API health probe, the context-loss screen, the loader, the shader warm-up. Global `MMStudiosInfra`. See "Infra" below |
| `scout-look.js` | The Scout look (the Smash style): a two-band toon, a warm rim on the shade side and the inverted-hull outline with the crease mask. An ES module that takes the game's own `THREE`: `scoutLook(THREE, opts)` gives `toon(map, crease)`, `hull`, and `dress(root, { outline })` for a loaded Scout. Sixes (`src/rig.js`) uses the defaults; Swing (`golf-v3/scout.js`) passes its own tuning. Phones get no outline |
| `vendor/meshopt_decoder.module.js` | The meshopt decoder (meshoptimizer 1.3, MIT) for the packed Scout clip files. One copy for every game |
| `conformance.js` | `node core/conformance.js`: the device rules (89 checks) |
| `progress-test.js` | `node core/progress-test.js`: the progression rules (24 checks), in their own file. `npm test` runs it after conformance |
| `audio/mm-studios-audio.js`, `audio/shared/`, `audio/test.js` | The shared audio engine (global `MMStudiosAudio`), the shared crowd and menu music clips, and its checks (`node core/audio/test.js`). See "Audio" below |
| `parts.html` | A reference page for the shared parts below. Local only |
| `sandbox.html` | A stand-in game for testing the screens against the real API. Runs on a local dev server only |

The server is `api/` (one Vercel Function) and its end-to-end test is `node api/test.js` (49 checks against a real Postgres).

Load order in a page: `mm-studios-infra.js` first (in the head, after the game's `window.MMS_INFRA`), then `games.js`, then `mm-studios-core.js`, then `mm-studios-ui.js`, plus the stylesheet.

## The Daily loop (docs/systems-design.md 2.4, 2026-11-03)

Light by design: no penalty screen, no pressure message. Nothing here reaches a sim or a ranked record.

- **Streak freeze** (`MMStudios.settleFreeze`, `store.freeze(day)`, save `mms.freeze.<game>`): one is earned on each 7th played day of a run, at most 2 are held. When the streak is read and days up to yesterday were missed, a freeze covers each missed day if there are enough and a run to keep; otherwise nothing is spent. A covered day keeps the streak but adds nothing. The title's streak cell shows "1 freeze", "2 freezes" or "Freeze used" in small text. The MM Studios streak counts covered days as kept.
- **Daily goals** (`MMStudios.goals`, the pools in `games.js` `goals`, save `mms.goals` and `mms.xp`): one goal from each game a day, the same for every player, new at 00:00 UTC. A game reports what happened, after the point, the innings or the hole (`goals.note(backend, game, kind, n)`); a goal done gives 30 experience points once (for the player level, systems-design 2.2). The title row "Today's goals" opens the list; a finished goal is a "Goal" row on the result card (in a ranked Daily, there only).
- **The archive** (`MMStudios.archive`): every earlier Daily of a game, from Daily #1 to yesterday, as a practice round (never ranked). The title row "Earlier Dailies" (the game passes `onArchive(day)` to `UI.title`), and a link `?day=YYYY-MM-DD` that opens a one-tap sheet. A game's `startDaily(day)` plays `archive.past(game, conn, day)`: the day asked for, else a challenge taken for an earlier day. The result card of an earlier day shows that day's board (top five) when the API is there.
- **Open today**: `MMStudios.openToday(backend, day)`, the Dailies not played today on this device. The hub shows them under its intro; every daily result card of today shows "Still open today" with links (`gameHref`).

## The rules every game shares

- **One daily per game per UTC day.** The same seed and the same challenge for every player. The day turns at 00:00 UTC.
- **The first attempt that starts is the ranked one.** Every later attempt that day is practice and never changes the board.
- **Leaving a ranked go ends it, and it counts as it stood** (2026-10-22). Leaving means a quit to the menu, a reload or a closed page, because a match cannot resume in a new page. The title screen ends a go that is not running in this page (`store.running(key)` is false) with `store.leave(key)`, and the board shows it at once as "Left early at 3-5". A go left early never ranks as a win. The 30-minute close stays as a backstop for a page that never comes back.
- **One player across all games.** The player is anonymous: a random id, a token on the device, and a handle when they pick one. No email. A recovery code moves the player to another device.
- **Assist** (docs/systems-design.md 1.1, 2026-11-03; one word for one meaning, Nelson 2026-11-09): the setting is "Assist" in every game, with the values Beginner, Amateur, Pro, Elite. "Level" means only the player level from the rewards ("Level 7"). A record keeps the helper id it was played with (Smash and Sixes: Coach, Hints, Light, Off), so no ranked record or replay changes; `MMStudiosGames.levelName(helper)` gives the level for every screen (it also takes the new ids `beginner`, `amateur`, `pro`, `elite`), and `MMStudiosUI.assistText(helper)` gives "Assist: Amateur" for a result (`levelText` is the old name).
- **Boards:** Today, Friends, Clubs and Week, for each game. One board per Daily with two chips (`MMStudiosGames.BOARD_CHIPS`): Everyone (`division=all`, every level in one list) and Pro and Elite (the stored `pro` division: Light and Off). Each row shows its level badge (`row.level`). The stored divisions (`pro`, `assisted`) do not change; the percentile and the Week points stay inside them. A board asked for with no division keeps the old default (the player's own division).
- **The percentile line:** "You beat 73% of today's players. Rank 4 of 15."
- **The Week:** each day earns the percentage of players you beat (0-100). One game is worth up to 700 a week. The MM Studios week adds every game.
- **Streaks:** a day streak per game, and an MM Studios streak for days with any daily played. Streaks come from the saved results, so they cannot drift.
- **Checks:** the server checks each result against its own log and rules, and against the time the attempt took. A result that fails is kept off the board and marked "under review".
- **Copy rules:** share text with an emoji, an em dash, an en dash or the brand written as two words does not build. Write ranges with a hyphen (`7-5`).

## The design system

Built on the MagicMarkets V3 palette and type rules (`MM Brand Assets/design.md` sections 5, 6 and 9).

- **Colour.** Easter Brown `#0A0805` is the ground. Snow Bunny `#F2EBE8` is the text and the "scorecard paper" for anything you read down, such as boards. Carrot Orange `#FF5408` is the one accent: Scout and the single main action on a screen (Easter Brown text on it). Each game has its own colour for chips and tile edges only (Sixes `#196B8E`, Smash `#6CBFA0`). It never colours a heading or the main action.
- **Type.** Inter for every control, label and list. The display face (Feature Deck Condensed where installed, else Instrument Serif) for headlines and big numbers only. Barlow Condensed is for in-game broadcast graphics, never menus.
- **One colour per heading.** Never set part of a heading in orange.
- **Scout** is a solid one-colour rabbit: orange on dark.
- **Phones first.** 48 px tap targets, safe-area padding, bottom sheets on phones, visible focus rings, and no motion when the player asks for reduced motion.

What changed from the two games: the menus use Inter (Sixes used Barlow Condensed), board ranks use Inter (the display serif "1" reads as a bracket at small sizes), dialogs are one sheet component, and the result has a real percentile line.

### The menus: Matchday (2026-10-23)

Both games use one menu system, direction D in `core/MENUS-REDESIGN.md` (Nelson chose it on 2026-10-23).

- **The title** (`MMStudiosUI.title`): the logo and the player button at the top; the daily at the bottom as a lower third. The card holds the kicker (`Daily Tiebreak · No. 4`), the headline (`o.headline`), an optional seed (`o.seed`), the facts as icons (`o.facts(t)` gives `[{ icon | swatch | pip, text }]`), the streak in a cream cell, the game's row (`o.inCard`, for example the helper) and the one orange button (`o.cta`). `o.newTo` is one row above the card. After the ranked go the button is "See the board" and a quiet "Practice replay" calls `o.onReplay`.
- **The tab bar** (`MMStudiosUI.tabbar`): Today, Practice, Boards, You. The game adds it and hides it in play.
- **Pages**: `.mms-page` is a sheet over the venue (`--tall` higher, `--bare` with no tab bar). The game's menu layer takes `mms-stage--title`, `--sheet` or `--full`.
- **Parts**: `appbar`, `rows` and `row` (a label and a value; `attrs` makes the row a button with a chevron), `switchHtml` (`role=switch`), `qb` (a quiet button with an icon), `bars` (tier bars), `picker` (a sheet with a radio list; the chosen row shows its description), `bigbug` (the scorebug at menu size), `howCards` (drawn help cards), `foot` (the publisher line and the build).
- **The result** (`MMStudiosUI.result`): the kicker and a close button, the headline (`o.head`, the game's verdict), the game's score panel (`o.panel`), the streak and the board, the percentile line, Share as the one orange action, then Boards and Play again.
- **The shared surfaces** (2026-10-29, `CONSISTENCY.md` at the repo root): every game builds these with the core, and keeps only its sport inside them.
  - `resultCard(mount, { game, kicker, head, panel, sr, meta: [left, right], cta: { label, icon, attrs, onClick }, quiet: [two buttons], onHome, before })`: every result. `result()` (the daily) is built on it.
  - `pause({ where, ranked, standing, onClose, onSettings, onHelp, onLeave, extra })`: the pause sheet. `extra` is one action of the game's own, a quiet button under Resume (`{ label, icon, disabled, onClick }`, for example Swing's Restart or Re-tee). `onClose(v)` gets `'resume'` (or nothing, for Escape, the close button or a tap outside), `'nav'` or `'quit'`.
  - `howto(mount, { mode, onMode, onBack, cards: mode => howCards items, after: (box, mode) => {} })`: How to play. The Touch and Desktop choice redraws the cards in place.
  - `settings(mount, { conn, sport, play, sound, lab: { title, onClick }, onHowto, onAccess, onChange, details, feedback, leagueUrl, foot })`: the You settings in one order: Play, Sound (the game's sound rows as given), Access, More (How to play, the lab, Your player, Clubs, Leagues, Send feedback, Privacy), the foot. Send feedback opens the telemetry sheet (`feedback()` gives its screen and device) with Copy details (`details()`) in it; with no telemetry module it copies the details. The core binds its own rows.
  - `WORDS`: the shared button words (Play, Play again, Share, Boards, Practice, Stats, Settings, How to play, Paused, Resume, Leave, Tap again to leave, Menu, Send feedback, Helper). A game uses them for the same thing.
  - `node core/consistency-test.js` (in `npm test`) and `npm run test:consistency-ui` lock them.
- **Copy**: a row is a label and a value. No notes under lists; a picker says what each choice does. Sport words in the facts (the surface, the ball, the seed).

## The game registry (`games.js`)

Each game defines:

| Field | Example (Smash) |
|---|---|
| `id`, `name`, `sport`, `mode`, `path` | `smash`, `Scout Smash`, `tennis`, `Tiebreak`, `/smash/` |
| `launch` | `2026-10-20` (Daily #1) |
| `pickSalt`, `seedSalt` | Smash keeps the salts it already used, so its dailies did not change |
| `rules` | `{ to: 7, by: 2 }` |
| `liveUrl` | The game's own address until the games share one domain (the hub links there) |
| `describe(pick)` | Today's challenge: `{ headline: 'Steffi Grass', context: 'Hard court · Melbourne', label: 'Daily Tiebreak', opp, surface, firstServer }` |
| `rankKey(rec)` | One number, higher is better. Smash: wins, then the margin, then fewer unforced errors |
| `summary`, `headline`, `subline`, `context`, `result`, `strip` | How the result reads on boards, the result card and the share text |
| `check(rec)`, `minSeconds(rec)` | The server's checks. Returns the list of problems |
| `divisions`, `division(rec)` | The stored ranking divisions (`pro`: Pro and Elite; `assisted`: Beginner and Amateur). The board shows them as the chips Everyone and Pro and Elite |

`MMStudiosGames.today('smash')` gives today's daily for any page.

**Changing a daily pool.** Smash keeps its opponents in `daily.pools`, a list of `{ from, pool, surfaces }`. A day uses the last entry whose `from` is on or before it, so a new pool never changes a past day. To add opponents: append an entry with a `from` date that is still in the future when the change is live in every place (the game, the hub, the server), usually the next Monday UTC. Never edit or remove an old entry. `smash/config.js` must hold the same list, and `smash/daily.js` must choose the pool the same way; conformance compares all three and proves that a new entry keeps every earlier day.

**Sixes bowler names:** `cast` (by bowler type) and `castAt` (a ground's own bowlers), checked against `sixes/prototype/src/formats.js`; `describe` returns `bowlers`, for example 'Dale Burrow and Shane Lawn'.

**Sixes Daily Field** (Nelson, 2026-10-21): the date fixes the ground (`kolkata`, `nw8`, `mcg`) and a two-bowler attack, the same for every batter. The player picks only the bat and the helper level. Pro and Assisted boards, as in Smash. `describe` returns `{ ground, attack, headline: '12 balls, 3 wickets', context: 'Melbourne Test', label: 'Daily Field' }`. The record is `{ key, no, runs, wkts, balls, ground, venueLabel, bowlerName, bat, helper, log }`, where `log` has one entry per ball: the runs, `'W'` for a wicket, or `'W<n>'` for a wicket after n completed runs (a run-out, for example `'W2'`). The strip shows `W2`. An innings ends at 12 balls or 3 wickets. In `sixes/config.js` (branch `sixes`) the grounds are the keys of `venues` (`kolkata`, `nw8`, `mcg`, plus `nets`), the bowler types are the keys of `bowlers`, and each ball's seed is the daily seed + ball number x 7919. When that file reaches `main`, conformance gets a drift check against it, as Smash has.

## Audio

`audio/mm-studios-audio.js` is the one WebAudio engine for every game. Each game keeps its own sound bank on top of it (Smash: `smash/audio.js`). The plan, the sources and the licences are in `art/sound/`.

- **No sound before the first tap or key.** There is no AudioContext until then. Files load after the first tap, the menu music first.
- **Silent mode.** The Safari audio session is `ambient`, so an iPhone on silent stays silent. Music plays through WebAudio, never an `<audio>` tag.
- **Buses and the mix.** Master, sfx, crowd, calls and music. A call ducks the crowd by 10 dB and the music by 12 dB. Calls queue and never overlap.
- **Settings.** One JSON key, `mms.audio` = `{ vol, sound, music, calls }`, through the core storage adapter when the core is loaded (else `localStorage` behind a try). A game's old keys move over once (`legacy`).
- **Files.** AAC (`.m4a`). Many short clips go in one sprite with a `.json` index (the calls). A source can be lazy: the game asks for it with `need()` (a venue's umpire and crowd beds).
- **Size.** Under 1.5 MB of audio for one match on a phone. `node core/audio/test.js` checks it.

## Infra (`mm-studios-infra.js`, 2026-10-29)

The lessons of Scout Swing's load and weak-device work, for every game. The game sets `window.MMS_INFRA` and loads the script before anything else.

- **Lite graphics.** `MMStudiosInfra.lite` (and `html.mms-lite`) is true on a weak device: memory of 2 GB or less, two cores or fewer, Save-Data, no WebGL, a software or old GPU, or slow frames on an earlier visit (over half the frames over 45 ms in the first 8 s; the next load is lite, for 14 days). `liteReason` says why. `?lowfx=1` forces lite, `?lowfx=0` forces full graphics and clears the slow-frame flag. Smash: pixel ratio 1, no antialiasing. Sixes: the automatic Stadium detail goes Low (a choice in Settings wins).
- **API health.** One probe of `/api/v1/health` per load. After a 5xx or no answer, the next loads in that tab for 10 minutes act as offline (`MMStudiosInfra.noApi`): `connect()` sends no requests, and a ranked result waits in the outbox, so it reaches the board later. `?noapi` forces it, `?noapi=0` forces the API. `api: false` skips the probe.
- **Context loss.** A "Graphics paused" screen; a tap reloads. `contextLoss: false` keeps the game's own.
- **The loader.** `loader: { title, tip, assets, ready }` draws the loading screen (the Scout silhouette, the title in one colour, an orange bar, the tip, the publisher line). `assets` maps a file name to its weight in KB over the wire, for the bar. `ready()` is polled every 100 ms, or the game calls `MMStudiosInfra.loaded()` (better: the screen lets taps through in the same moment). The cap is 20 s. A game with its own boot screen gives `loader: { el, bar }` and the core drives its bar and ends it (Sixes). `?noloader` skips it. `MMStudiosInfra.loadMs` is when it ended.
- **Shader warm-up.** `MMStudiosInfra.warm(renderer, scene, camera)` links every shader of a scene in parallel, hidden objects too, and resolves with the ms. Smash calls it once Scout is in and on each court. `?nowarm` skips it.
- **Packed clips.** Scout's clip files load as `<name>.mo.glb` (gltfpack, meshopt, about a tenth of the raw file after gzip) with `vendor/meshopt_decoder.module.js`, and the raw file if that fails. After a new clip build: `node tools/clips_pack.mjs --pack`. `npm test` runs `node tools/clips_pack.mjs`, which fails on a packed file that no longer matches its raw file (key error over 1 degree, or a paw on a contact frame over 6 mm).

## Using the core in a game

```html
<link rel="stylesheet" href="../core/brand/mm-studios.css">
<script src="../core/games.js"></script>
<script src="../core/mm-studios-core.js"></script>
<script src="../core/mm-studios-ui.js"></script>
```

```js
const conn = MMStudios.connect();                                  // the API at /api/v1 on the same site
const store = MMStudios.serverStore({ game: 'smash', conn });      // the device copy plus the server
conn.social.acceptLinks();                                         // a friend or club link opened this page

// title screen
MMStudiosUI.title(menuEl, { game: 'smash', store, conn, logo: { src: 'assets/ui/logo/logo-a-transparent-light.svg' },
  onPlay: startDaily, onBoard: showBoards,
  afterCard: (slot, { key, record, live }) => { /* fill the slot under the daily card, for example the helper picker */ },
  newTo: { text: 'Three drills teach the shots.', label: 'Start', onClick: startDrills },
  secondary: [{ label: 'Practice', onClick: practice }, { label: 'Boards', onClick: showBoards }, { label: 'Kit', onClick: kit }],
  links: [{ label: 'How to play', onClick: help }, { label: 'Your player', onClick: () => MMStudiosUI.account(conn) }, { label: 'Settings', onClick: settings }] });

// the daily
async function startDaily() {
  const today = MMStudiosGames.today('smash');                     // { key, no, seed, opp, surface, firstServer, ... }
  const { ranked } = await store.start(today.key);                 // false = practice
  runMatch({ seed: today.seed, opp: today.opp, surface: today.surface, practice: !ranked });
}
// after each point or ball: the result so far (it counts as it stands if the player leaves)
store.progress(recordSoFar);
// at the end
await store.save(record, { inputs: inputLog, clientVersion: 'smash-1.0' });
MMStudiosUI.result(menuEl, { game: 'smash', rec: record, store, conn, practice, onBoard: showBoards, onAgain: practice, onHome: showTitle });

// boards
MMStudiosUI.board(boardEl, { conn, game: 'smash' });
```

### A static build with no API

The core works on a static site with no API, for example a playtest build of one game.

- `MMStudios.connect({ base: false })` turns the API off on purpose. With the default connection, a static host that answers `/api/v1` with a non-JSON 404, 405 or 501 counts as "no API" too (`conn.noApi` becomes true).
- Every rule still runs on the device: the daily pick, the first-started ranked attempt, the 30-minute close, practice, the streaks and the share text.
- No player id is made, and nothing goes into the outbox, because a result from a build with no API can never count on a board later.
- The result says "Saved on this device. Boards are not in this build yet." The board screen says the same. The name chip is hidden.
- When the same game later runs next to the API, it uses the API with no code change.

**Pause menus.** If a game shows the title screen while its ranked match is still running in the page (a pause menu), pass `onResume`. The main button then reads "Back to the match". Without `onResume`, the title screen ends the go.

**Shared parts for game screens** (classes in `brand/mm-studios.css`, builders in `mm-studios-ui.js`, all on `core/parts.html`):

| Part | Classes | Builder |
|---|---|---|
| Screen header: back, kicker, headline on its own line | `mms-head`, `mms-back` | `UI.head({ kicker, title, onBack, level })` |
| Step dots ("Step 2 of 4") | `mms-steps` | `UI.steps({ count, current, names, onStep })` |
| Radio list on paper: title, meta, description, a right-hand mark, a radio | `mms-list`, `mms-opt`, `mms-opt__t/__m/__d/__r`, `mms-radio` | `UI.options(mount, { label, items, value, onChange })`: arrow keys move and choose; one tab stop |
| A paper row with a label and a control (tabs restyle on paper) | `mms-prow` | none |
| Drawn stars | `mms-stars`, `mms-stars--big` | `UI.stars(on, of, big)` |
| Key caps | `mms-keys`, `mms-key` | none |
| In-game icon buttons (44 px, a column on a narrow screen) | `mms-hudb`, `.on` | `UI.icon('camera' or 'sound', 'mute', 'menu', 'back', 'close', 'next', 'check', 'share', 'help')` |

**The scorebug** (agreed by both games, 2026-10-22; Smash draws it on a canvas, Sixes builds it as page elements):

| Part | Value |
|---|---|
| Plate | `rgba(10, 8, 5, 0.86)`, a 1 px `rgba(242, 235, 232, 0.14)` line, radius 10 px, top left inside the safe area |
| Divider between rows | 1 px `rgba(242, 235, 232, 0.1)` |
| Face | The HUD face (Barlow Condensed, `--mms-font-hud`): 700 for names, 800 for numbers, upper case, tabular numbers |
| Names | Scout in Carrot Orange; every other name in Snow Bunny. Orange marks only Scout |
| Finished parts (sets, overs) | Dim: `#C2BAB8` for a part the player won, `#877A78` for one they lost |
| The live score | A Snow Bunny cell with Easter Brown numbers, inset 3 px, radius 7 px |
| The tag under it (deuce, break point, need 12 off 5) | The same plate, radius 8 px, 24 px high, Inter 600 12 px upper case; orange only when the big point is Scout's |
| In-game buttons | Top right (`mms-hudb`), a column on a narrow screen so the scorebug keeps the top-left corner |

CSS tokens: `--mms-bug-plate`, `--mms-bug-line`, `--mms-bug-divider`, `--mms-bug-r`, `--mms-bug-cell-r`, `--mms-bug-tag-r`. Classes for a page-element scorebug: `mms-bug`, `mms-bug__rows`, `mms-bug__row`, `mms-bug__name` (`--scout`), `mms-bug__done` (`--won`), `mms-bug__score`, `mms-bug__tag` (`--scout`). For a canvas scorebug: `MMStudiosUI.BUG` holds the same numbers and colours.

**The toast in a match.** Set `--mms-toast-bottom` on `:root` (for example `120px`) while a bottom prompt is on screen, so the toast sits above it. Reset it after the match.

**The guided first match** (`mm-studios-guide.js`, from the Smash onboarding work):

- `MMStudiosGuide.runner({ key: 'mms.guide.<game>', steps: [{ id, target }], store })`: `begin(fresh)`, `mark(k)`, `miss()`, `met()`, `nudge()`, `next()`, `skip()`, `finish()`, `status()` ('new', 'part' or 'done'), `on(fn)`. It saves after each step, never inside one, so a reload carries on from the step it was on. `store` is a core storage function (`MMStudios.browserBackend()`, the default when the core is loaded) or `{ get, set }`. It runs in Node, so a game can test its steps.
- `MMStudiosGuide.ghost`: canvas hints in screen pixels, in Carrot Orange and Snow Bunny: `swipe`, `pad`, `tap` (and double tap), `pulse`, `release`, `key`, `keys`, `wasd`, `groundRing`, `caption`.
- `MMStudiosGuide.card({ onSkip, parent })`: the step card (`mms-guide` classes in the stylesheet): `set({ kicker, title, text, marks, goal, met, nudge, skip })`, `show(on)`, `place(top, left, width)`, `bottom()`. The game places it clear of its HUD.
- The game keeps its own steps: how each one is set up, what counts toward its target, its words and its ghost.

**Daily stats.** `store.stats(today, { days })` (or `MMStudios.dailyStats(records, today, game)`) gives `{ played, wins, rate, best, current, longest, cal }`. `wins` and `rate` are null for a game with no winner (Sixes). `best` is the best go by the registry `rankKey`. `current` uses the same streak rule as the title screen (with the carried Sixes streak). `cal` is the last 30 days, oldest first, each `{ key, state, rec }`, where the state comes from the registry `dayState`: `won`, `lost`, `left` or `none` in Smash, and `played`, `left` or `none` in Sixes. Show them with `UI.statTiles([[value, label], ...])` and `UI.calendar(cal, { game, today })` (classes `mms-cal`, `mms-legend`); the calendar legend shows only the states the game uses, and screen readers get a one-line summary.

**Progression** (`mm-studios-progress.js`, global `MMStudiosProgress`; the design is `PROGRESSION.md` at the repo root):

- `MMStudiosProgress.create({ game, defs: { stops, achievements, unlocks }, backend })`. One save per game: `mms.progress.<game>`. Every entry has a date.
- **The tour:** `stops` is a list `{ id, final }` in order. `stopState(id)` is `next`, `won` or `locked`; `recordStop(id, { won, goal, pro, best })` keeps the best three stars (win, the stop's goal, a Pro helper) and returns `{ stars, gained, opened, champion }`. Winning the `final` stop adds a title; `newSeason()` then starts the stops again. The game sets each stop's opponent, ground and format, and how a season changes them.
- **Achievements:** `{ id, name, text, secret, on, test(ctx, P) }`. The game calls `check(event, ctx)` at its own moments (Smash: `point`, `match`, `stop`, `drill`, `title`); each unearned achievement whose `on` names that event runs once. It returns the new achievements and unlocks.
- **Unlocks:** `{ id, slot, name, text, how, from }`, where `from` is `{ start: true }`, `{ ach }`, `{ stop }`, `{ stars }` (one season), `{ drillStars }`, `{ streak }`, `{ titles }` or `{ test(ctx, P) }`. `wear(slot, id)` and `wearing(slot)`; only an unlocked item can be worn. `locker(slots)` and `list()` feed the screens.
- **The rule:** unlocks are for looks only. Nothing in the module calls the daily store or a sim; `core/progress-test.js` checks the source.
- **The hand-over:** a save that moved from an old address before the module loaded waits in `mms.pending.progress.<game>` (`MMStudiosProgress.PENDING(game)`). `create()` merges it into the save with `merge()`, saves, and removes the key. An unreadable copy is dropped.
- **Two copies:** `MMStudiosProgress.merge(a, b)` joins achievements and unlocks (the earlier date wins), takes the higher stars, counters and season, and the newer worn items. It is pure: `merge(a, b)` equals `merge(b, a)` (a tie on a date goes to the smaller JSON), and `merge(a, a)` equals `a`. **The size limit** (`MMStudiosProgress.LIMITS`): the stop records of the last 20 seasons, 100 titles, 100 achievements, 100 unlocks, 20 counters of 100 keys; a save at every limit is about 55 KB, under 64 KB. `clean()` and `merge()` apply it. The server will use the same function for `GET` and `PUT /api/v1/progress/:game` when accounts go live (not built yet).
- **Screens** (`mm-studios-ui.js`, classes in the stylesheet): `UI.ladder(rows, { onPick, onLocked })` (`mms-ladder`), `UI.achievements(list)` (`mms-ach`, `mms-medal`), `UI.locker(groups, { onWear, onLocked })` (`mms-locker`), and `UI.earned(list)` for a result card (`mms-earned`). Four title-screen buttons sit two by two.

**The late server answer.** The title screen redraws when `store.sync()` answers. It never ends a ranked go that started after the screen was made, and it stops redrawing once the player taps an action on it. On a quit to the title, call `store.leave(key)` yourself, or make a new title screen; a refresh of the old one keeps a go it started.

**Accessibility** (from the Smash accessibility pass, 2026-10-22):

- **Contrast on the worst background** (a white scene behind the scrim or the plate): text on the scrim uses `ink-2` (5.6:1); `--mms-ink-3` is a UI tint, `#A0938F` (5.4:1 on a plate; Warm grey was 3.9:1); the scrim is 0.78. On paper: the radio ring is Warm grey (3.5:1), a checked ring is Easter Brown, the focus ring is Easter Brown (orange is 2.7:1 on cream), and a lit star is `#A86A12` (3.8:1). The scorebug's dim numbers are `#A0938F` (4.8:1). Conformance reads these from the stylesheet and checks every ratio.
- **Targets of at least 44 px:** tabs, text links, step dots, icon buttons, small buttons, the guide's Skip, and chips (by an invisible margin).
- **Keyboard and screen reader:** the title screen keeps the focus across a redraw; a sheet focuses its first control at once; the result's point strip is hidden from screen readers and replaced by one sentence from the registry `stripText` ("Scout won 18 of 30 points"; "12 balls: 2 fours, 1 six, 1 wicket"); `UI.segmented({ label, items, value, onChange })` makes an On/Off choice a radio group.
- **Shared access settings:** `MMStudios.access.init()` at page load reads the player's choice (`mms.access.motion`, `.text`, `.contrast`; the old Smash keys move over once), else the device, and sets `data-mms-motion="reduce"`, `data-mms-text="large"` and `data-mms-contrast="high"` on `<html>`. `access.set(backend, 'motion', true | false | null)` changes one (null follows the device again). The stylesheet then stops motion, zooms the menus, sheets and toasts to 125% (mark a game's own screen with `mms-scale`), and raises the contrast. `access.ratio(a, b)` and `access.over(fg, alpha, bg)` give WCAG contrast for tests.

**The hand-over and sound.** The hand-over moves the one sound settings key, `mms.audio` (a JSON object with volume, sound, music and umpire calls), that `core/audio` writes. It does not move keys outside the `mms.*` names, such as `mms_vol`.

**The hand-over and progress.** `mms.progress.<game>` moves with the hand-over. If the new address has no save, the old one moves as it is. If both have one and `MMStudiosProgress` is loaded, they merge with its `merge()`. If it is not loaded yet (the core receives the move at load, before the progress module), the old save waits in `mms.pending.progress.<game>`, and the progress module should merge it the first time it starts and then remove it.

**The `afterCard` slot.** `title()` redraws the whole screen when the server answers (`store.sync`), so a node a game inserts by hand disappears. Put the game's own controls under the daily card with `afterCard(slot, { key, record, live, game })` instead. The core calls it on every draw with an empty slot; an empty slot is removed. `core/sandbox.html` uses it for a helper picker.

### The input log

Verified scores (`PLATFORM.md` section 4) replay the game on the server later. Every game logs its inputs now, in this format:

```js
{ tick: 1234, point: 5, type: 'keys', w: 1, a: 0, s: 0, d: 0 }
```

- `tick` is the sim tick at which the game passed the input to the sim, not the time of the key press. In Smash, log where `game.js` drains `G.queue` into `Sim.input`.
- `point` (or `ball`) is the number of the point or ball the input belongs to.
- `ms` (recommended): `Math.round(performance.now())` when the input reached the sim. The server compares real time with game time to catch slow motion.
- Send the kit ids with the record (`rec.kit = { racquet, strings, tension, guides }` in Smash), so the replay does not depend on display names.
- The server replays the log: a match gives `verified` (a check mark on the board), a mismatch gives `flagged` (under review), no log gives an unverified result.
- The rest is the input exactly as the sim received it.

A ranked daily turns off slow motion, demo bots and debug panels. A replay cannot see slow motion.

### Smash: the switch

`smash/daily.js` and its `sm_*` keys are replaced by the core. The first time the core runs, it copies `sm_daily` into the shared store (the old key stays). The daily picks, seeds and day numbers stay the same: the conformance test checks 400 days. The changes in `game.js`:

1. Load the core files in `index.html` and use `MMStudiosUI.title`, `result` and `board` for those screens.
2. `startDaily`: `await store.start(key)`; the answer decides ranked or practice.
3. After each point: `store.progress(rec)`.
4. `matchOver`: `store.save(rec, { inputs })`, then `MMStudiosUI.result`.
5. Log the inputs with ticks, and turn off slow motion, `?demo` and `?debug` in a ranked daily.

Run Smash locally with `node dev.js` from the repo root (not from `smash/`), so `../core/` and `/api/v1` resolve.

### Sixes: the switch (for the Grok bot)

1. Take these files from the MM Studios site at `/core/` (or from Nelson): `games.js`, `mm-studios-core.js`, `mm-studios-ui.js`, `brand/`.
2. Use `MMStudios.serverStore({ game: 'sixes', conn })` for the Daily Field. The first run carries the `ss_streak` count into the shared streak.
3. Send the record in the registry shape above, with the ball log.
4. Use the shared title, result and board screens, and keep the Sixes venue scene behind them.
5. Run `node conformance.js` until every line passes.
6. Until Sixes runs on the same site as the API, set `ALLOWED_ORIGINS` on the API to the Sixes address and call `MMStudios.connect({ base: 'https://<platform>/api/v1' })`. On the same site, the player is shared with Smash automatically.

## API (v1)

All under `/api/v1`. JSON in and out. `Authorization: Bearer <token>` for a player.

| Call | Does |
|---|---|
| `GET health` | Today's day key, version, games |
| `POST players` | A new anonymous player: id, token, friend code |
| `GET`, `PATCH`, `DELETE players/me` | Read, set the handle, delete the player and all their results |
| `POST players/me/recovery`, `POST recover` | Make a recovery code; move the player to this device |
| `GET me` | Streaks per game, the MM Studios streak, today per game, clubs, friends |
| `GET daily/:game` | Today's daily and your attempt |
| `POST daily/:game/start`, `progress`, `submit` | The ranked attempt |
| `GET boards/:game?scope=today\|friends\|club&club=CODE&division=` | A board |
| `GET week?game=all\|sixes\|smash` | The week |
| `GET`, `POST clubs`; `POST clubs/:code/join`; `DELETE clubs/:code/members/me` | Clubs (6-character codes, 10 per player, 200 members) |
| `GET`, `POST friends`; `DELETE friends/:code` | Friends (both ways) |

The schema creates itself in an empty Postgres database on first use (`api/_lib/db.js`).
