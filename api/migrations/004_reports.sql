-- 004: player feedback and browser error reports (core/TELEMETRY.md, 2026-10-29). New tables only.
-- Feedback: the text a player sends from a game, with the game, the version, the screen and the device. Linked to the player
-- when the device has one, so "delete my player" deletes it too. Deleted after 365 days (api/_lib/reports.js).
create table if not exists feedback (
  id         uuid primary key default gen_random_uuid(),
  at         timestamptz not null default now(),
  game       text not null,
  player_id  uuid references players(id) on delete cascade,
  text       text not null,
  screen     text not null default '',
  version    text not null default '',
  build      text not null default '',
  device     jsonb not null default '{}',      -- { w, h, dpr, touch, renderer, quality, fps, ua }
  status     text not null default 'new'       -- new | read | done (set by hand)
);
create index if not exists feedback_at on feedback (at desc);
-- Error reports: one row per distinct error per page session (the client dedupes). No player id, no IP. Deleted after 90 days.
create table if not exists error_reports (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  game       text not null,
  kind       text not null,                    -- error | rejection | resource
  message    text not null default '',
  stack      text not null default '',
  source     text not null default '',         -- file:line:col, no query string
  page       text not null default '',         -- the path, no query string
  build      text not null default '',
  version    text not null default '',
  ua         text not null default ''
);
create index if not exists error_reports_at on error_reports (at desc);
create index if not exists error_reports_msg on error_reports (game, message);
-- the rate limit for both routes: a keyed hash of the client address (never the address), kept for one day
create table if not exists report_limits (
  k     text not null,
  kind  text not null,                         -- feedback | error
  at    timestamptz not null default now()
);
create index if not exists report_limits_k on report_limits (k, kind, at);
