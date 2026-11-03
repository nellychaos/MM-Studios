# MM Studios rewards: player level, kit bags, thread and equipment upgrades

Built 2026-11-03 on the branch `rewards`, from `docs/systems-design.md` section 2.2 (layers 1 and 2) and section 5b, with Nelson's answers 4, 5, 6 and 7. One system for every game. Light and casual: the weekly kit bag is the main reward beat, and nothing asks for more play than a Daily.

| Part | File |
|---|---|
| The rules, the item pool, the roll, the prices, the device store | `core/mm-studios-rewards.js` (global `MMStudiosRewards`) |
| The server: points, bags, thread, items, upgrades, the ranked check | `api/_lib/rewards.js`, migration `api/migrations/005_rewards.sql` |
| Tests | `node core/rewards-test.js`, `node api/rewards-test.js` (its own database) |

## 1. Experience points and the player level

The server sets every amount. A game only says what happened.

| Source | Points | Who decides |
|---|---|---|
| The Daily, first go | (100 + percentile) x the level: Beginner 1.0, Amateur 1.1, Pro 1.25, Elite 1.5 | The server, from its own attempt (flagged results earn nothing) |
| Streak | +10 a day of the MM Studios streak, at most +100, once a day | The server |
| Daily goal | 30 each, 3 a day | A claim (`goal:<day>:<n>`), for the `daily-loop` goals |
| Weekly event | 50 an attempt, 3 a week per game; 150 for the week's win | A claim. The core reports it from `MMStudiosProgress.check('event')` |
| Tour stop or series fixture | 50 a star, at most 24 a day | A claim. The core reports it from `recordStop` |
| Achievement | 100, or 250 for a secret one (500 is kept for a later server list) | A claim. The core reports it from `check` and `award` |
| Challenges | 25 for one you sent that someone answered; 50 for beating one | The server, from the social tables |
| Practice | 5 a round, at most 50 a day per game | A claim. The core reports it from `store.save` of a practice round |

Every grant has a key (`daily:smash:2026-11-03`, `practice:sixes:2026-11-03:2`), so it counts once on any device. A claim with a made-up Daily, streak or challenge key earns nothing. Daily points are given for the last 14 days at most, so the launch gives no large backfill.

The level curve: the step to level L+1 costs 150 + 30 x (L - 1), at most 1000. Level 2 comes after one Daily, level 10 after about a week of one game a day (2,430 points), level 30 after about two months (16,530).

## 2. Kit bags and thread

- **Earned only.** A bag comes with each level-up, with a 7-day and a 30-day MM Studios streak (then each further 30 days), and with Dailies on 5 days of a week (the weekly bag). A bag can never be bought. Thread can never be bought. No item can be traded.
- **3 items a bag**, each from a tier by the odds: Common 70%, Rare 22%, Epic 6.5%, Legend 1.5%. Every bag shows its odds before it opens.
- **No duplicates.** An item comes only from the items the player does not have. When a tier has nothing left, that slot is thread: Common 10, Rare 25, Epic 60, Legend 150.
- **Thread buys a chosen item** (Common 60, Rare 150, Epic 360, Legend 900) or an upgrade step. Each level-up also gives 20 thread.
- **The server rolls** every bag with its own random numbers (`crypto.randomInt`), once. Opening a bag twice gives the same items.
- **The pool is built to grow** (`POOL` in the module): one entry per item, with `cat` (equipment, kit, colours, celebration, title), `slot`, `rarity`. Equipment needs its sim id in `equip` and its slot's stats in `STATS`. To add a racquet, bat, club set or boots: add the item to the game's config, then one entry here.
- **What is in it today:** the Smash and Sixes locker items that a tour stop, a streak or stars earn (a bag gives them early; the game wears them as before, through `MMStudiosProgress.grant`), MM Studios titles shown with the level, and the Swing club sets Tour Blade and Gold Forged. Prestige stays out: start items, tour titles, event prizes and achievement rewards.
- Every racquet and bat that a player can pick today stays theirs from the start, so nothing that is free today goes into a bag.

## 3. Equipment and stat upgrades (section 5b, Nelson's decision 6)

| Slot | Stats (each 5 steps) | A step |
|---|---|---|
| Smash racquet | Power (head speed), Control (less scatter), Sweet spot (a cleaner contact) | +1% |
| Sixes bat | Power (exit speed), Sweet spot (a bigger middle), Pick-up (a quicker swing) | +1% |
| Swing club set | Distance (ball speed), Forgiveness (off-centre strikes) | +0.6% distance (3% at most), +1% forgiveness |

- A step costs 40, 60, 80, 100, 120 thread: 400 for one full stat. Upgrades come from thread, and so from duplicates and level-ups. Never from money.
- Every ranked record carries `equip: { id, up }`. The server replays the record with the same mods, and rejects (flags, off the board) a record that claims equipment or upgrade steps the player does not own.
- A board row shows the equipment and its steps ("MRB Big Dig +3").
- Until the server keeps the inventory, and on a build with no API, a ranked round plays the base item. Upgrades then work in practice and the tours only. The server says `rankedEquip: true` once it answers `/rewards`; `MMS_RANKED_EQUIP=0` on the API turns ranked upgrades off.

## 4. The API

All under `/api/v1`, with the player's token.

| Call | Does |
|---|---|
| `GET rewards` | Works out the Daily, streak and challenge points and the earned bags, then returns `{ xp, level, into, need, thread, items, bags, recent, odds, rankedEquip }` |
| `POST rewards/claim` | `{ grants: [id or { id, tier }] }`: what only the game sees. Checked, capped, then the state |
| `POST rewards/bags/:id/open` | Rolls the bag once: `{ items, state }` |
| `POST rewards/buy` | `{ item }`: thread for a chosen item |
| `POST rewards/upgrade` | `{ item, stat }`: thread for one step |
| `GET rewards/pool` | The pool, the odds, the prices and the stats |

## 5. The migration

`api/migrations/005_rewards.sql` makes four new tables and changes nothing that exists: `mms_xp`, `mms_wallet`, `mms_bags`, `mms_items`. All rows belong to `players.id` with `on delete cascade`. The names cannot clash with the `core-design` branch's `inventory`, `progress` and `bests` (see `core/GAME-CONTRACT.md`). The migration runs by itself on the first API query after a deploy; tell the coordinating session before it runs.

## 6. Open questions for Nelson

1. The Gold Forged club set (`golf-v3/sim.js`) gives +25% forgiveness and +3% distance, over the 5% cap of section 5b. It is a Legend item for practice and the Weekend 9 now, and the server rejects it on a ranked round. Cut its mods to the cap for the Daily, or keep it out of ranked?
2. A Daily's points use the percentile when the player asks for their rewards, so an early player on a quiet day gets the 100th percentile. Keep that (simple, the same as the result screen), or settle the points the next day?
