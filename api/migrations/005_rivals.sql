-- 005: rivals, rematch, send it back, and challenges from any round (SOCIAL.md "Rivals", 2026-11-03).
-- New tables and new columns. One constraint is relaxed: challenges.attempt_id may be empty for a challenge made from a practice or
-- archive round (it points at a row of rounds instead). No table, column or row is dropped.

-- a practice or archive round of a daily, sent with its input log and re-run by the replay check (a challenge target, or a reply)
create table if not exists rounds (
  id          uuid primary key default gen_random_uuid(),
  game        text not null,
  day         date not null,
  player_id   uuid not null references players(id) on delete cascade,
  record      jsonb not null,
  inputs      jsonb,
  rank_key    bigint not null,
  summary     text not null,
  division    text not null default '',
  status      text not null,               -- verified | flagged
  checks      jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists rounds_player on rounds (player_id, game, day);

-- a challenge from a round: round_id instead of attempt_id (exactly one of the two)
alter table challenges add column if not exists round_id uuid references rounds(id) on delete cascade;
alter table challenges alter column attempt_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'challenges_one_target') then
    alter table challenges add constraint challenges_one_target check ((attempt_id is null) <> (round_id is null));
  end if;
end $$;
create index if not exists challenges_round on challenges (round_id);

-- a practice reply keeps its round (with the input log), so the replier can send it back
alter table challenge_players add column if not exists round_id uuid references rounds(id) on delete set null;

-- a challenge sent to one rival in the game (a rematch, or a win sent back to the sender); it waits in the rival's list until replied
create table if not exists challenge_invites (
  code        text not null references challenges(code) on delete cascade,
  from_id     uuid not null references players(id) on delete cascade,
  to_id       uuid not null references players(id) on delete cascade,
  kind        text not null,              -- rematch | back
  parent      text,                       -- the challenge this one answers
  created_at  timestamptz not null default now(),
  primary key (code, to_id)
);
create index if not exists challenge_invites_to on challenge_invites (to_id, created_at desc);
