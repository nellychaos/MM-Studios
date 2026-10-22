-- 001: players, daily attempts, clubs and friends (the first MM Studios schema, 2026-10-21)
create table if not exists players (
  id            uuid primary key default gen_random_uuid(),
  handle        text,
  handle_lc     text unique,
  friend_code   text unique not null,
  token_hash    text not null,
  recovery_hash text unique,
  flags         text[] not null default '{}',
  created_at    timestamptz not null default now(),
  seen_at       timestamptz not null default now()
);
create table if not exists attempts (
  id            uuid primary key default gen_random_uuid(),
  game          text not null,
  day           date not null,
  player_id     uuid not null references players(id) on delete cascade,
  status        text not null,                 -- started | submitted | verified | flagged | abandoned
  division      text not null default '',
  started_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  offline       boolean not null default false,
  record        jsonb,
  rank_key      bigint not null default 0,
  summary       text not null default '',
  checks        jsonb,
  inputs        jsonb,
  client_ver    text,
  unique (game, day, player_id)
);
create index if not exists attempts_board on attempts (game, day, division, rank_key desc);
create index if not exists attempts_open on attempts (started_at) where status = 'started';
create table if not exists clubs (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,
  name       text not null,
  owner_id   uuid references players(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists club_members (
  club_id   uuid not null references clubs(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (club_id, player_id)
);
create table if not exists friends (
  player_id  uuid not null references players(id) on delete cascade,
  friend_id  uuid not null references players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id)
);
