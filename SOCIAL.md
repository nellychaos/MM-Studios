# Social: challenge links, friend leagues, share cards

Design and build, 2026-10-27 to 2026-10-29. Branch `social`. Item 9 of Nelson's polish batch. Builds on the club boards (`CLUBS.md`).

## The short version

- **"Beat my score" challenges.** Every ranked result can be a challenge. Its link is `https://mmstudios.games/c/<code>`. The person who opens it needs no sign-up: the game makes an anonymous player, shows the sender's name and result as the target, and the receiver's ranked daily that day is the reply. After the go, the result card shows the head-to-head ("You beat Ace_Rabbit by 3 runs").
- **A challenge from an earlier day** is answered with a practice round of that day's daily (same seed, same deliveries or opponent). It never touches today's ranked go. The server re-runs the round from its input log with the replay check, like a ranked go. A round the replay check flags never wins ("Your reply is under review").
- **Friend leagues.** A private week board for up to 20 players, in both games, made from a link (`?league=<code>`). The board is the MM Studios week (each day earns the % you beat) and starts again each Monday, 00:00 UTC. It names last week's winner.
- **Share cards.** One 1200 x 630 PNG per challenge, drawn by the API in the MM Studios design: the score, the key moment, the standing, "Can you beat <name>?" and the link. The `/c/<code>` page carries the Open Graph and X card tags, so Reddit, X and chat apps show the card. The in-game share uses the same card and link.

## Challenges

| Step | What happens |
|---|---|
| The sender taps Share on a ranked result | The result screen has already made the challenge (`POST /challenges`) and fetched its card, because a phone shares only straight from the tap. The share text is the same as before; its link is now `/c/<code>`, with the friend code (`?f=`), which the page passes on to the game (the club left the link on 2026-11-03) |
| A robot reads the link (Reddit, X, WhatsApp) | `GET /c/<code>` answers with `og:*` and `twitter:card summary_large_image` tags; the image is `/api/v1/cards/<code>.png` (cached for an hour) |
| A person opens the link | The same page sends them on to `/smash/?challenge=<code>` (or `/sixes/`) |
| The game loads | `UI.acceptLinks` takes the challenge (`POST /challenges/<code>/take`) and opens its sheet: "Beat Ace_Rabbit", the target, the key moment, and one action: "Take it on" (today), "Play the round" (an earlier day), or the head-to-head (already played that day) |
| The daily card | Shows "Beat Ace_Rabbit · Won 7-2" until the player drops it (the x) or takes another challenge |
| The go ends | A ranked go: the server already has it. A practice round: `store.reply()` sends it with its input log (`POST /challenges/<code>/reply`). The result card shows the head-to-head |

Rules:
- One challenge per result: sharing twice gives the same link. A result under review (flagged) cannot be a challenge.
- The reply is the receiver's ranked go on the challenge's day when there is one; otherwise their first practice round of that day. A second round changes nothing.
- A practice reply needs its input log; the record's day must be the challenge's day; the sender cannot answer their own challenge.
- The head-to-head compares the boards' rank key. The margin is in the sport's words: "by 3 runs", "on wickets", "on the margin", "on errors".
- `GET /challenges/<code>` lists who took it on (the top 10 replies) and how many beat the target.

Game hooks (small, in each game's own files):
- The input log now also runs in a practice round of a daily (Smash `game.js`; Sixes `main.js`, until the innings is over).
- A practice daily result goes to `mstore.reply(rec, { inputs })`. With no challenge for that game and day, it sends nothing.
- `startDaily()`: a challenge from an earlier day starts a practice round of that day ("Challenge round") and skips `mstore.start`.

## Friend leagues

- `POST /leagues { name }` (3-24 characters, the word check), `GET /leagues`, `GET /leagues/<code>` (members see the members; anyone with the link sees the name and size), `POST /leagues/<code>/join`, `DELETE /leagues/<code>/members/me` (the last player out deletes the league), `GET /leagues/<code>/week`.
- At most 20 players in a league, and 5 leagues per player. The board is members only (`scope=league` on the week and daily boards).
- UI: Boards, Week has "Everyone", one chip per league and "+ League". You has a Leagues row. Both open the league sheet (start a league, copy its link, leave).

## The share card

- `api/_lib/card/card.js` builds an SVG (Easter Brown ground, cream type, one orange note: the key moment and Scout) and draws it with `@resvg/resvg-js` 2.6.2 and TTF copies of the brand fonts (Inter 600 and 800, Instrument Serif 400, latin only). About 55 KB; 64-86 ms to draw on this Mac (the first card of a new function instance also loads the fonts).
- The key moment (`MMStudios.challenge.moment`): Sixes: "4 sixes, one off the last ball", "A six off the last ball", "A six off ball 7", "2 fours", "Not out after 12 balls". Smash: "Came back from 2-5 down", "Won without dropping a point", "5 points in a row", "2 aces", "3 winners".
- Checked at the real preview sizes (`tools/social_ui.test.mjs` screenshot): X timeline 506 x 265 and the Reddit feed card read well. **Known limit:** the old Reddit layout makes a 140 x 140 thumbnail from the centre of the image, which is mostly the empty ground between the text and Scout.

## Data model (migration `003_social.sql`, new tables only)

```
challenges          code (7) pk, game, day, player_id (sender), attempt_id unique (the target), created_at
challenge_players   code, player_id, taken_at, then the practice reply: record, rank_key, summary, division, status (verified | flagged), checks, replied_at
leagues             id, code (8) unique, name, owner_id, created_at
league_members      league_id, player_id, joined_at
```

Every table cascades from `players`, so "Delete my player" removes the player's challenges, replies and league places. The migration applies on the API's first query after the deploy, as 001 and 002 did. **It has not run on Neon.**

## Privacy

- A challenge page shows the sender's handle and that day's result: the same facts the public board shows.
- A league's members are visible to its members only. Anyone with a league link sees only its name and size.
- The privacy line in the account sheet already covers handles and results; leagues and challenges add no new kind of personal data.

## Tests

- `api/social-test.js` (in `npm test`): challenges on real Daily Tiebreaks and Sixes innings with their input logs, the replay check on practice replies, the link page and its tags, the card PNG, leagues (caps, members only, last week).
- `core/conformance.js`: the key moments, the margins, the head-to-head lines, the copy check.
- `tools/social_ui.test.mjs` (`npm run test:social-ui`): the challenge sheet, the target on the daily card, the challenge round, the head-to-head card, leagues in Boards and You, the prepared share, at phone and desktop size.

## Rivals (2026-11-03)

Nelson's answers 7 and 10 (`docs/systems-design.md` 3.2 and 5a). Built on the live challenges: one challenge system.

| Feature | How it works |
|---|---|
| **Rivals** | Anyone you challenged, who took your challenge, or who sent you a challenge (or you sent one) is a rival. No friend request and no new table: `rivalSql` reads `challenges`, `challenge_players` and `challenge_invites` |
| **Head-to-head** | Across all games. One game for each day you both played a ranked daily of the same game; one game for each challenge between you with a practice or archive round on one side. A reply the replay check flagged never counts. Shown as "You lead 7-4", "Ace_Rabbit leads 4-7" or "Level 3-3" |
| **Today against your rivals** | On a ranked result: "You beat 3 of your 5 rivals today" (the rivals with a ranked go in that game that day). `GET /rivals/today/<game>` |
| **Rematch** | On every challenge result. One tap: the next round of that day ("Play again", a practice round) becomes a challenge sent to that rival. It waits in the rival's Rivals list (no link needed), and Share sends its link too |
| **Send it back** | After you beat a challenge: your go (ranked, or your practice round) goes to the sender as a challenge, with the card. `POST /challenges { reply }`, then `POST /challenges/<code>/invite { to, kind: 'back' }` |
| **Challenge from any result** | A practice or archive round of any day (not in the future) is a challenge: the server re-runs it with the replay check first. On a practice result the orange button is "Make a challenge", then "Share the challenge" (two taps, because a phone shares only straight from a tap) |
| **Rival league** | Boards, Week: the Rivals chip is you and your rivals, this week or this month (`scope=rivals`). Friend leagues made by link stay |
| **Sending to a rival** | Rivals only (403 `not_rival`), by the rival's friend code. A ranked go on that day made after the challenge was sent answers it by itself; answered ones stay in the list for 30 days with the head-to-head |
| **Challenge round** (2026-11-17) | A challenge sent to you after your ranked go of that day (a same-day Rematch or Send it back) is never answered by that go (`challenge_invites.created_at` against the go's `submitted_at`). It waits in your Rivals list ("Bogey_Man sent you a rematch", Play) and on your result cards in that game. You answer it with a challenge round: a practice round of that day, re-run by the replay check like a challenge from an earlier day. The round answers it, counts as a game of its own in the head-to-head, and never touches the board. After the round the result shows the answer, the head-to-head with that rival and the next step (Send it back after a win, Rematch again). A challenge opened from a link (no invite) is answered by your ranked go of that day, as before |

### Week and month boards

- **The week** (Monday to Sunday, UTC): in each game a player's best 5 Dailies of 7 count, each worth the % of that day's board they beat. Up to 500 per game; MM Studios overall adds the games (up to 1,500 with three games).
- **The month**: the weeks whose Monday falls in the month (4 or 5). In each game a player's best 3 weeks count: up to 1,500 per game. `GET /month?month=YYYY-MM`.
- Both work for Everyone, the rival league, friend leagues and friends (and, in the API, the clubs, which are off the menus). In the UI: Boards, Week, with "This week" and "This month".

### Clubs off the menus (2026-11-03)

Nelson's answer: the community clubs leave the menus and the share text in all three games; rivals and the rival league replace them. No Clubs tab, no Clubs row in You, no club line on the result card, the share text or the card, no club in a shared link, and a `?club=` link does nothing. The code, routes and tables stay (`CLUBS.md`).

### Migration `005_rivals.sql` (not run on Neon)

- `rounds`: a practice or archive round with its input log, its replay check and its rank key. A challenge target, or a practice reply.
- `challenges.round_id` (new column), and `challenges.attempt_id` may now be empty: a challenge has exactly one target (the check constraint `challenges_one_target`). This relaxes a NOT NULL constraint; no table, column or row is dropped.
- `challenge_players.round_id` (new column): a practice reply keeps its round, so it can be sent back.
- `challenge_invites`: a challenge sent to one rival (rematch or back), with the challenge it answers.

The accounts branch plans `005_accounts.sql` and its own `challenges` table (`core/GAME-CONTRACT.md`). If both land, the second to merge takes the next number, and the accounts work builds on these tables.

### Tests

- `api/rivals-test.js` (in `npm test`): the migration, rivals, head-to-head from both sides and across games, today's line, round and archive challenges (and a flagged round), rematch, send it back, the challenge round (a same-day send-back and rematch wait for it; a ranked go after the invite still answers), the guards, the rival league, the week (best 5 of 7) and the month (best 3 weeks).
- `api/social-test.js` (in `npm test`): the challenge round in Sixes and Swing, checked by each game's replay.
- `core/conformance.js`: the round kept for a challenge, the rematch state.
- `tools/rivals_ui.test.mjs` (`npm run test:rivals-ui`): Boards, Week (week, month, Rivals), You, Rivals (waiting, records, Play), the result card (the rivals line, Send it back, Rematch, Make a challenge), the Rivals row in all three games, phone and desktop.

## Friends and rivals, where players look (2026-11-17)

The social review of 2026-11-17 found that the features work but are hidden. Branch `social-rivals-visible` puts them where players look (the review's items 2, 3, 5 and 7). No migration.

| Piece | How it works |
|---|---|
| **One group** | Friends and rivals are one group, "Friends and rivals". A friend link (`?f=`, Copy my link) puts the friend in it at once. A challenge puts the two players in it only when a reply exists (a ranked go of that game and day, or a practice reply): a link that was only opened makes nobody a rival. The friend code in a challenge link no longer adds a friend. An invite (Rematch, Send it back, Challenge) counts as before. The Friends board (`scope=friends`), the rival league (`scope=rivals`), "You beat 3 of your 5 rivals today" and the invite check all read this one group (`rivalSql`) |
| **The strip** | On each game's title, above the daily card, and on the hub, above the games: what waits for the player ("Ace_Rabbit wants a rematch", "Ace_Rabbit sent a challenge", Play) and the replies to the player's challenges since the last look ("Baseliner beat your Smash score on the margin", "Baseliner: Won 7-2 · You: Won 7-3", Reply). Also a rematch the player chose and has not played, and a go the player chose to send. Nothing shows when nothing waits. Two rows on a title, four on the hub, then "N more" |
| **The badge** | A count on the Boards tab in all three games (the tab with the boards icon): the challenges waiting plus the replies since the last look |
| **The Boards tab** | Boards has Today, Friends and rivals, Week (Rivals left You, Settings). The tab shows the strip's rows, each friend and rival with the record and **Challenge**, Copy my link, then today's board for the group. Opening it marks the replies as seen. The Week chip is "Friends and rivals" too |
| **The last look** | The device keeps the server's time of the last look (`mms.rivals.seen`). `GET /rivals/activity?since=` lists the replies to my challenges after it, at most 30 days back, newest first, at most 20. A reply's time is the later of the go and the moment the challenge reached the player (a go played before they opened the link answers it when they open it) |
| **Reply** | On a reply that beat my score: a rematch round of that day (the next practice round), sent to that player as a challenge (`startRematch`, as Rematch on a result). From the hub it opens the game, whose title then offers "Rematch Baseliner" with Play |
| **Challenge** | On each row: today's ranked go in this game goes to that friend or rival and waits in their list (`POST /challenges { game, day, to, kind: 'challenge' }`). With no go yet the device keeps the wish (`mms.sendto`), the Daily starts, and the result sends the go once the server has it. On the hub the game is the board's game tab |
| **The detail sheet** | A tap on a name: the record across all games, the record in each game, the last 10 games (both results, won or lost), and Challenge in each game (`GET /rivals/<code>`) |
| **Names** | The first time a player shares a result, or takes a challenge, the device asks once: "Your friend sees Guest 98KT. Pick a name, and the challenge shows it." or "Ace_Rabbit sees you as Guest 98KT. Pick a name?" (`mms.nameAsked`). Not now goes on as before. After a saved name, Share runs from the sheet's own tap, with the card made again. The card address carries the sender's name (`cards/<code>.png?n=<name>`), so a new name is never an old cached card |

API: `GET /rivals/activity`, `GET /rivals/<code>` (8 characters, the friend code), and `kind: 'challenge'` on an invite. `GET /rivals` adds `last` (the day of the last game) to each row. Tests: `api/rivals-test.js` (the group rule, activity, Challenge from the list, the detail) on a real Postgres; `tools/rivals_ui.test.mjs` (the strip, the badge, the tab, the detail sheet, Reply, Challenge, the name prompts, the hub, all three games, phone and desktop).

Not in this branch: Rematch and Send it back on the same day still arrive answered (the review's item 4), and one challenge per device (item 6). Both are other branches.

## Later options

- The target on the in-match scorebug (now it is on the daily card only).
- Ghosts in Smash and Sixes (the friend's score after each game or over), as Swing has (`docs/systems-design.md` 3.2).
- A redesign of the card for square thumbnails (old Reddit), with the score at the centre.
