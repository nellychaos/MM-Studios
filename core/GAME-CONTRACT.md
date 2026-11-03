# MM Studios game contract: what every Scout game shares

Set 2026-10-30 by Nelson: every MM Studios game (Smash, Sixes, Swing and any later game) uses the same board and social system. A game may add its own sport on top, but it never keeps a second copy of a shared system.

This file is the checklist. `core/CORE.md` on `main` has the detail of each piece, and `core/ACCOUNTS.md` has the account design on this branch.

## The checklist for a game

| Area | The rule | Where it lives on `main` |
|---|---|---|
| Game id | Lower-case letters only (`smash`, `sixes`, `swing`). The id is permanent after the first live round, because the server stores it with every record. | `core/games.js` |
| Daily | One ranked go per game per UTC day, through the core harness: `today(id)`, then `start`, `progress` and `submit` on the store. The first go that starts is the ranked one. | `core/mm-studios-core.js`, `core/games.js` |
| Server check | Each ranked record has a replay check in `api/_lib/replay/<id>.js`, registered in `api/_lib/app.js`. A record that fails is kept off the board. | `api/_lib/replay/`, `api/_lib/app.js` |
| Tab bar | Today / Practice / Boards / You, drawn with `MMStudiosUI.tabbar`. Game extras (for example the Swing bag) are rows or sheets, not extra tabs. | `core/mm-studios-ui.js` |
| Boards | The Boards tab uses `MMStudiosUI.board` with the shared scopes: Today, Friends, Clubs, Leagues and Week. | `core/mm-studios-ui.js` (`board`), `conn.social` |
| Results | Every result uses `MMStudiosUI.resultCard`. Its board button opens today's board. One orange Share. | `core/mm-studios-ui.js` |
| Challenges | Challenge links and their API come from the social module. A game may add its own part on top, such as the Swing ghost that replays the friend's real ball flights. | `api/_lib/social.js`, `conn.social` |
| Leagues and clubs | Wired through `conn.social`, the same as the other games. | `api/_lib/social.js` |
| Rewards | One player level, kit bags, thread and equipment upgrades for every game: `core/mm-studios-rewards.js` (`MMStudiosRewards`), the server in `api/_lib/rewards.js`. A game loads the module, reports what only it sees (the core already reports the Daily, practice, tour stars, achievements and events), and puts its equipment and upgrade levels in every ranked record as `equip: { id, up }`, with the same mods passed to its sim and its replay. | `REWARDS.md` |
| Personal bests | `core/mm-studios-bests.js`, keyed to the item id plus a hash of its layout, so a redesigned item starts fresh. | `core/mm-studios-bests.js` |
| Hub | A tile, a streak and a tab on the hub board. | `index.html` |
| Infra | Load `core/mm-studios-infra.js` first (loader, lite graphics, API health fallback, context-loss screen). Touch input through `core/mm-studios-input.js`. | `core/` |
| Telemetry and reports | The shared events in `core/TELEMETRY.md`, the "Send feedback" row, browser error reports and the Privacy link. | `core/mm-studios-telemetry.js` |
| Offline | The service worker deletes only caches with its own prefix (`<id>-`), because all games share one domain. | `<game>/sw.js`, `tools/sw.test.js` |
| Tests | The game is in `npm run gate` (unit, game suite, fuzz, site smoke, baselines) and in `npm run nightly`. | `tools/regress/` |
| Copy | No em dashes, no en dashes, no emojis, no exclamation marks in player copy, and one colour per heading. Parody names stay unique across all games (`tools/names-check.js`). | `core/CORE.md` |

## Accounts on this branch

When accounts merge, every game takes its identity from the core player and `core/mm-studios-account.js`. No game keeps its own sign-in or its own player id.

## Before this branch merges into `main`

`main` already has the social and report tables live in production (since 2026-10-30, commit 722795c):

- `api/migrations/003_social.sql` created `challenges`, `challenge_players`, `leagues` and `league_members`.
- `api/migrations/004_reports.sql` created `feedback`, `error_reports` and `report_limits`.

This branch's `003_accounts.sql` also creates a table named `challenges`, with different columns, and a second challenge system (`challenge_results`, the challenge routes in `api/_lib/accounts.js` and `MMStudiosAccount.share` challenge calls). On the live database, `create table if not exists challenges` would do nothing, and the account challenge code would then use the social table with the wrong columns.

So, before a merge:

1. Renumber the migration to the next free number: `007_accounts.sql` (release-6, 2026-11-03, took `005_rivals.sql` and `006_rewards.sql`). Migrations are tracked by file name, so the number only sets the order.
2. Use one challenge system. Build the account features on the live social challenges (`api/_lib/social.js`), or move the social challenges into the account design in one migration that keeps the live rows. Do not create a second `challenges` table.
3. Check the other new tables (`bests`, `progress`, `inventory`, `shares`, `sessions`) against `main` the same way, and test the migration on a copy of the live schema with data in every table.
4. The rewards (`api/migrations/006_rewards.sql`, branch `rewards`, 2026-11-03) already keep each player's experience points, kit bags, thread, items and upgrade levels on the server in `mms_xp`, `mms_bags`, `mms_wallet` and `mms_items`, keyed to `players.id`. The names cannot clash with this branch's `inventory`, `progress` and `bests`. Do not make a second inventory: either point the account at the same `players.id` (the rows then follow the account as they are), or move these four tables under the account in one migration that keeps every row. The accounts migration (branch `core-design`) must become `007_accounts.sql`, after `005_rivals.sql` and `006_rewards.sql`.
