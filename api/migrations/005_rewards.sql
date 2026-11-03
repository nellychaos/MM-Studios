-- 005: the cross-game rewards (REWARDS.md, docs/systems-design.md 2.2 and 5b, 2026-11-03). New tables only, never a drop.
-- The names start with mms_ so they cannot clash with the core-design branch's progress, bests and inventory tables
-- (core/GAME-CONTRACT.md). Every row belongs to the anonymous player id, so "delete my player" deletes it too.

-- experience points: one row per grant. The id says what earned it (daily:smash:2026-11-03, practice:sixes:2026-11-03:2, ...), so a
-- grant counts once on any device. The server sets every amount (api/_lib/rewards.js), never the device.
create table if not exists mms_xp (
  player_id  uuid not null references players(id) on delete cascade,
  id         text not null,
  src        text not null,                     -- daily | streak | practice | goal | event | star | ach | challenge
  xp         int not null,
  at         timestamptz not null default now(),
  primary key (player_id, id)
);
create index if not exists mms_xp_src on mms_xp (player_id, src, at);

-- thread: the point currency from duplicates and level-ups. It buys a chosen item or an upgrade step. It can never be bought.
create table if not exists mms_wallet (
  player_id  uuid primary key references players(id) on delete cascade,
  thread     int not null default 0 check (thread >= 0),
  earned     int not null default 0,
  spent      int not null default 0,
  updated_at timestamptz not null default now()
);

-- kit bags: earned by a level-up (lvl:<n>), 5 Dailies in a week (week:<monday>) or a streak (streak:<first day>:<days>).
-- items is the roll, kept when the bag opens: [{ id, rarity } | { dup: true, rarity, thread }]
create table if not exists mms_bags (
  player_id  uuid not null references players(id) on delete cascade,
  id         text not null,
  kind       text not null,                     -- lvl | week | streak
  earned_at  timestamptz not null default now(),
  opened_at  timestamptz,
  items      jsonb,
  primary key (player_id, id)
);

-- the items a player owns (from a bag or thread), and the upgrade steps of equipment: up = { stat: steps }. An item every player
-- has from the start gets a row only when it is upgraded (via = 'start').
create table if not exists mms_items (
  player_id  uuid not null references players(id) on delete cascade,
  item       text not null,
  via        text not null,                     -- bag | thread | start
  up         jsonb not null default '{}',
  got_at     timestamptz not null default now(),
  primary key (player_id, item)
);
