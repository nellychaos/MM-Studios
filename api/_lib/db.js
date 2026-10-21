// Postgres access for the MM Studios API. DATABASE_URL (Neon on Vercel, local Postgres in dev).
// The schema creates itself on first use, so a fresh database needs no migration step.
const { Pool, types } = require('pg');
types.setTypeParser(1082, v => v); // a date column comes back as 'YYYY-MM-DD', never shifted by the server time zone

let pool = null, ready = null;
function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw Object.assign(new Error('DATABASE_URL is not set'), { status: 503, code: 'no_database' });
    const local = /@(localhost|127\.0\.0\.1)[:/]|^postgres(ql)?:\/\/\/|^postgres(ql)?:\/\/localhost/.test(url);
    pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000, ssl: local ? false : true });
  }
  return pool;
}

const SCHEMA = `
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
`;

async function query(text, params) {
  const p = getPool();
  if (!ready) ready = p.query(SCHEMA).catch(e => { ready = null; throw e; });
  await ready;
  return (await p.query(text, params)).rows;
}
const one = async (text, params) => (await query(text, params))[0] || null;
async function end() { if (pool) await pool.end(); pool = null; ready = null; }

module.exports = { query, one, end, SCHEMA };
