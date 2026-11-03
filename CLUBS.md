# Club boards: a daily top ten for each community

> **Off the menus since 2026-11-03 (Nelson).** The community clubs and the group clubs are gone from Boards, You, the result card, the share text and the share link, in all three games and the hub. A `?club=` link does nothing (the address is still cleaned). Rivals and the automatic rival league replace them as the social layer (`SOCIAL.md`, "Rivals"). The club code, the API routes and the tables stay, unused, for later. "Clubs" in Swing now means golf clubs as equipment. `tools/clubs_ui.test.mjs` locks this.

Design, 2026-10-25. Branch `clubs`. Asked by Nelson: "Can we create leaderboards for each subreddit a user is subscribed to? Ie. the top ten in r/cricket".

## The short version

- Reading a player's Reddit subscriptions needs "Sign in with Reddit" (the `mysubreddits` scope) and Reddit API approval. So the first version needs no Reddit login at all: **the player picks their clubs**, or a **club link** picks one for them.
- A **club** is a community on a short list that Nelson approves, for example `r-cricket` (shown as r/Cricket). Free-text club names are not possible, so no moderation queue is needed.
- A player is in **up to 3 clubs**. The clubs are saved with the player's MM Studios identity (the anonymous player id), so both games and every device with the recovery code see them.
- Each game shows **the club boards next to the global board**: today's top ten in the club, the player's own rank, and how many players the club has.
- **Only verified results** (the server's replay check matched) count on a club board. A result that is `submitted` (no input log), `abandoned` (left early) or `flagged` stays off the club boards. The global board does not change.
- The **share text** says "3rd in r/Cricket today" when that is true, and the share link carries `?club=r-cricket`, so a friend who opens it joins the same board.

## How a player joins a club

1. **A club link.** The Reddit post in r/Cricket links to `https://mmstudios.games/sixes/?club=r-cricket`. When the page opens, the core reads `club`, checks it against the list, makes the anonymous player if there is none, and joins. A toast says "You joined r/Cricket". The address bar loses `?club=`, so a reload after "Leave club" does not join again.
   - Already in 3 clubs: a sheet asks "Swap a club for r/Cricket?" and lists the 3. Nothing changes until the player picks one, or closes the sheet.
   - A slug that is not on the list does nothing (no error for the player).
   - A 6-character code (`?club=ABC234`) still joins a group club, as today.
2. **The club picker** in the You tab: "Clubs, 2 of 3". It has a search box, the player's clubs with "Leave club", and the list with the player count of each club. Clubs for the game's sport come first (cricket in Sixes, tennis in Smash).

## Where the boards show (Matchday menus)

| Place | What |
|---|---|
| Boards tab, "Today" | The global board as now. Under it, "Your clubs": one row per club with the player's rank ("3rd of 41") and the club's players. A tap opens that club's board |
| Boards tab, "Clubs" | One chip per club (your open clubs, then your group clubs), then the board: "r/Cricket" heading, "41 played today, 112 members", the top ten, your row, "Copy the club link" and "Leave club". With no clubs: the picker's list |
| Result screen | Under the percentile line: "3rd in r/Cricket today" (best club rank, only when verified) |
| Share text and image | The line "3rd in r/Cricket today" after the result line; the link carries `?club=r-cricket` |
| You tab | A "Clubs" row that opens the picker |
| Hub | The hub board gets the same Clubs tab (it uses the same core board) |

## Data model (migration `002_open_clubs.sql`)

```
club_picks                               -- a player's open clubs (at most 3)
  player_id   uuid -> players (on delete cascade)
  slug        text                       -- 'r-cricket'; must be on the list in core (checked by the API)
  via         text                       -- 'link' | 'picker' (which way brought the player; for the launch numbers)
  joined_at   timestamptz
  primary key (player_id, slug)
club_joins                               -- the join log for the rate limit; rows older than 2 days are deleted
  player_id   uuid -> players (on delete cascade)
  slug        text
  at          timestamptz
```

The list of clubs lives in code (`core/mm-studios-core.js`, `MMStudios.clubs.LIST`), not in the database, so the hub, the games and the API agree, and a change is a reviewed commit. A slug removed from the list stops showing at once; its rows stay until the player leaves or is deleted.

The group clubs (6-character codes, `clubs` and `club_members`, from migration 001) stay as they are.

## API (all under `/api/v1`)

| Call | Does |
|---|---|
| `GET /open-clubs` | The list with each club's member count. With a token, also `mine` (the player's slugs) and `max` (3) |
| `POST /open-clubs/:slug` | Joins. Body `{ via }`. 404 `unknown_club` (not on the list), 409 `too_many_clubs` (already 3), 429 `slow_down` (rate limit) |
| `DELETE /open-clubs/:slug` | Leaves |
| `GET /boards/:game?scope=open&club=r-cricket` | The club board: the top ten verified results today in the player's division, the player's own row and rank, `total` (played today) and `members` |
| `GET /boards/:game/clubs` | One call for the "Your clubs" rows: each of the player's clubs with the player's rank, `total`, `members` and the top three |
| `POST /daily/:game/submit` | The answer adds `clubs: [{ slug, name, rank, total }]` when the result is verified |
| `GET /me` | Adds `openClubs` |

**Rate limits:** at most 3 clubs at once; at most 6 joins per player in any 24 hours (a join to a club the player is already in does not count). Leaving is never limited. A new anonymous player per join is the way round the limit; if that shows in the numbers, add a Vercel firewall rule on `/api/v1/open-clubs` per IP address.

## Privacy

- We store only the slug the player picked, the way they picked it (link or picker) and the time. We never read anything from Reddit, and a club does not prove that the player reads that subreddit.
- A club board shows only the handle and today's result, the same as the global board. No call lists a club's members.
- "Delete my player" deletes the club picks and the join log (on delete cascade).
- The privacy notice gets one line: "If you join a club, we keep which clubs you joined."

## Moderation

- Club names come only from the approved list. The API test checks every entry: the slug shape (`r-` plus 2-21 letters, numbers or `_`), the label, no blocked word, no brand or reserved word (the same checks as handles).
- No reserved or offensive slugs can exist, because there is no free text.

## The list (approved 2026-10-26)

Checklist subreddits (`launch/CHECKLIST.md`): r/WebGames, r/IndieGaming, r/IndieDev, r/playmygame, r/CricketGames, r/tennis, r/10s, r/Cricket.
Extra cricket communities, approved by Nelson on 2026-10-26 and checked on search sites: r/ipl, r/IndiaCricket (the proposed "r/IndianCricket" could not be found), r/EnglandCricket. r/WTA could not be confirmed and is not on the list.

## Later options (not built now)

1. **Sign in with Reddit.** Verifies that a player is subscribed to a subreddit, and could suggest clubs. It needs Reddit API approval (Reddit's Data API terms for commercial use), an OAuth app, and the `identity` and `mysubreddits` scopes. Privacy cost: we would hold a Reddit user name and see the full list of a player's subscriptions, which can be sensitive. Keep only the matches with the club list, never the full list.
2. **A Devvit app.** The game runs inside a Reddit post, and Reddit gives a board per subreddit with no sign-in (see the older plan in `sixes/launch/`). This needs the game in Devvit's web view and its own storage, so it is a second build target, not a change to this one.
