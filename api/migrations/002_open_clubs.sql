-- 002: open clubs, a daily board for each community on the approved list (CLUBS.md, 2026-10-25).
-- The list itself is code (MMStudios.clubs.LIST); a slug here is checked against it by the API.
create table if not exists club_picks (
  player_id  uuid not null references players(id) on delete cascade,
  slug       text not null,
  via        text not null default 'picker',     -- link | picker
  joined_at  timestamptz not null default now(),
  primary key (player_id, slug)
);
create index if not exists club_picks_slug on club_picks (slug);
-- the join log for the rate limit (joins per player per 24 hours); rows older than 2 days are deleted on the next join
create table if not exists club_joins (
  player_id  uuid not null references players(id) on delete cascade,
  slug       text not null,
  at         timestamptz not null default now()
);
create index if not exists club_joins_player on club_joins (player_id, at);
