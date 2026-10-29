-- 003: challenge links ("beat my score") and friend leagues (SOCIAL.md, 2026-10-27). New tables only.
-- One challenge per result: its code is the share link /c/<code>
create table if not exists challenges (
  code        text primary key,
  game        text not null,
  day         date not null,
  player_id   uuid not null references players(id) on delete cascade,      -- the sender
  attempt_id  uuid not null unique references attempts(id) on delete cascade, -- the sender's ranked go: the target
  created_at  timestamptz not null default now()
);
-- the players who took a challenge. A ranked go on the challenge's day is the reply (read from attempts); a player with no
-- ranked go that day replies with a practice round of that day, kept here with its replay check
create table if not exists challenge_players (
  code        text not null references challenges(code) on delete cascade,
  player_id   uuid not null references players(id) on delete cascade,
  taken_at    timestamptz not null default now(),
  record      jsonb,
  rank_key    bigint,
  summary     text,
  division    text,
  status      text,                -- verified | flagged (the replay check), null before a practice reply
  checks      jsonb,
  replied_at  timestamptz,
  primary key (code, player_id)
);
create index if not exists challenges_player on challenges (player_id);
-- friend leagues: a small private board (a week of both games) for a group, made from a link
create table if not exists leagues (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,
  name        text not null,
  owner_id    uuid references players(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists league_members (
  league_id   uuid not null references leagues(id) on delete cascade,
  player_id   uuid not null references players(id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (league_id, player_id)
);
create index if not exists league_members_player on league_members (player_id);
