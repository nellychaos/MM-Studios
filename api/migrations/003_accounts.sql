-- 003: the platform account (core design, 2026-10-29). The anonymous device player stays the root: a sign-in (Apple,
-- Google, email link through Better Auth) attaches to a player, never replaces it. Also bests, progress, inventory,
-- merges, challenges and share counts. Better Auth keeps its own auth_* tables; players.auth_user_id maps one to one.
alter table players add column if not exists auth_user_id text unique;
alter table players add column if not exists age_ok boolean;
alter table players add column if not exists merged_into uuid references players(id) on delete set null;
alter table players add column if not exists deleted_at timestamptz;

-- Better Auth (better-auth 1.7, modelName auth_*; the same SQL its migrator writes)
create table if not exists "auth_user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table if not exists "auth_session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "auth_user" ("id") on delete cascade);
create table if not exists "auth_account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "auth_user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table if not exists "auth_verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create index if not exists "auth_session_userId_idx" on "auth_session" ("userId");
create index if not exists "auth_account_userId_idx" on "auth_account" ("userId");
create index if not exists "auth_verification_identifier_idx" on "auth_verification" ("identifier");

-- the ways in a player has, for the You tab and unlinking (a mirror of auth_account plus the email link)
create table if not exists login_identities (
  player_id  uuid not null references players(id) on delete cascade,
  provider   text not null,              -- apple | google | email
  subject    text not null,              -- the provider's account id, or the address for email
  email      text,
  linked_at  timestamptz not null default now(),
  primary key (provider, subject)
);
create index if not exists login_identities_player on login_identities (player_id);
-- more devices on one player: each device keeps its own token (the players.token_hash is the first device)
create table if not exists sessions (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references players(id) on delete cascade,
  token_hash  text not null unique,
  device      text not null default '',
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  revoked_at  timestamptz
);
create index if not exists sessions_player on sessions (player_id);
create table if not exists progress (
  player_id  uuid not null references players(id) on delete cascade,
  game       text not null,
  doc        jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (player_id, game)
);
create table if not exists bests (
  player_id  uuid not null references players(id) on delete cascade,
  game       text not null,
  level_key  text not null,              -- for Swing: hole id + layout hash + pin, from golf-v3/ui/pb.js
  best       integer not null,
  low        boolean not null default true, -- true: a lower number is better (strokes)
  attempt_ref text,
  at         timestamptz not null default now(),
  primary key (player_id, game, level_key)
);
create table if not exists inventory (
  player_id   uuid not null references players(id) on delete cascade,
  item_id     text not null,
  source      text not null default '',
  acquired_at timestamptz not null default now(),
  primary key (player_id, item_id)
);
create table if not exists merges (
  id          uuid primary key default gen_random_uuid(),
  from_player uuid not null,
  into_player uuid not null references players(id) on delete cascade,
  at          timestamptz not null default now(),
  summary     jsonb not null default '{}'
);
create table if not exists challenges (
  id          text primary key,           -- 8 letters and digits, in the link /<game>/c/<id>
  player_id   uuid not null references players(id) on delete cascade,
  game        text not null,
  key         text not null,              -- the day (or level) the round was played on: same holes and pins
  attempt_id  uuid references attempts(id) on delete set null,
  record      jsonb not null,
  inputs      jsonb,                      -- the shot log the ghost plays back
  rank_key    bigint not null default 0,
  summary     text not null default '',
  verified    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists challenges_player on challenges (player_id, created_at desc);
create table if not exists challenge_results (
  challenge_id text not null references challenges(id) on delete cascade,
  player_id    uuid not null references players(id) on delete cascade,
  rank_key     bigint not null,
  summary      text not null default '',
  verified     boolean not null default false,
  at           timestamptz not null default now(),
  primary key (challenge_id, player_id)
);
create table if not exists shares (
  id           bigserial primary key,
  player_id    uuid references players(id) on delete set null,
  game         text not null,
  kind         text not null,             -- challenge | clip | image | text
  via          text not null,             -- x_intent | reddit_submit | whatsapp | sheet | copy | download
  challenge_id text,
  at           timestamptz not null default now()
);
