# MM Studios platform account and sharing

Built 2026-10-29 on branch `core-design`, from the core design page. Decisions: Better Auth; the anonymous device player
is the root (play with no account); sign-in with an email link only (decided 2026-10-29: no Google or Apple); the recovery code stays as the
fallback; a guest merges into the signed-in player on sign-in; no X or Reddit connections and no posting from the game.

## Pieces

| File | What |
|---|---|
| `api/migrations/003_accounts.sql` | `players.auth_user_id`, `age_ok`, `merged_into`, `deleted_at`; Better Auth's `auth_user`, `auth_session`, `auth_account`, `auth_verification`; `login_identities`, `sessions` (one token per extra device), `progress`, `bests`, `inventory`, `merges`, `challenges`, `challenge_results`, `shares` |
| `api/_lib/auth.js` | Better Auth 1.7.14 (pinned), mounted at `/api/v1/auth/*`, with the magic link plugin only. No social providers. On only when its env vars are set |
| `api/_lib/accounts.js` | Link, merge, sign out, age, export, delete; bests and progress sync; inventory; challenges; share counts; the challenge page with Open Graph tags |
| `api/_lib/og.js`, `api/_lib/og/*.ttf` | The 1200x630 preview PNG (resvg, brand fonts converted from `core/brand/fonts`) |
| `core/mm-studios-account.js` | Client: `conn.account` (config, emailLink, resume, merge, signOut, sync, exportData) and `MMStudiosAccount.share` (X intent, Reddit submit, WhatsApp, Web Share with files, copy, challenge, loadChallenge, replyChallenge) |
| `core/mm-studios-ui.js` | `account()` sheet gets the "Save your player" plate (`signinPlate`), the merge question (`resumeSignIn`, run on its own when a page comes back with `?mms_signin=1`) and `shareSheet()` |
| `api/account-test.js` | 48 checks against local Postgres: email link end to end, no social sign-in, merge, sync, challenges, preview image, shares, export, delete |

## API (under /api/v1)

- `auth/*`: Better Auth. `POST auth/sign-in/magic-link {email, callbackURL}`, `GET auth/magic-link/verify`, `POST auth/sign-out`
- `GET account/config`: `{ enabled, providers: { email } }`, no token needed
- `GET account`; `POST account/age {ok}`; `POST account/link` (after a sign-in: `linked` or `merge` with a preview); `POST account/merge`; `POST account/sign-out`. One login per player (the email address), so there is nothing to remove; to change the address, delete or move the player
- `GET players/me/export`; `DELETE players/me` (also its merged guests and the Better Auth user)
- `GET|PUT bests/:game` (`[{ key, best, low }]`, the better one is kept), `GET|PUT progress/:game` (joined with `mm-studios-progress` merge), `GET inventory` (server grants only; nothing grants yet)
- `POST challenges {game, attemptId}` or `{game, record, inputs}` (checked by the registry, and by the replay when the game has one); `GET challenges/:id` (record and input log for the ghost, replies); `POST challenges/:id/result`; `GET challenges/:id/og.png`; `GET challenges/:id/page`
- `/<smash|sixes|swing>/c/:id` is rewritten to the page (vercel.json, dev.js): preview tags, then the game at `<path>?c=<id>`
- `POST shares {game, kind, via, challengeId}`: counts the path only

## Merge rules

The guest on this device joins the signed-in player after a preview (an empty guest joins without asking). Per game and
day the attempt started first stays; the other is dropped and the count logged in `merges`. Bests keep the better score.
Progress joins with `MMStudiosProgress.merge`. Inventory, clubs (open clubs up to the cap) and friends join. The guest's
token becomes a session of the signed-in player, so its other tabs follow. Its handle and recovery code move over when
the signed-in player has none.

## What Nelson must set up (none exist yet; without them sign-in shows "coming soon" and everything else works)

| Env var (Vercel project, Production and Preview) | Where it comes from |
|---|---|
| `BETTER_AUTH_SECRET` | 32+ random characters (`openssl rand -base64 32`). Required for any sign-in |
| `BETTER_AUTH_URL` | The public origin, `https://mmstudios.games` |
| `RESEND_API_KEY`, `MAIL_FROM` | Resend account, a verified sending domain (SPF, DKIM, DMARC on e.g. `mail.mmstudios.games`), and the from address, e.g. `MM Studios <play@mmstudios.games>` |
| `DATABASE_URL` | Exists (Neon). Migration 003 runs on the first request after deploy, or with `npm run migrate` |

Optional: `SITE_URL` (absolute links in preview tags, else the request host), `MAIL_DEV_LOG=1` (dev only: links kept in memory, no mail).

## Open

- Under 13: a birth-year question before the first sign-in; under 13 cannot sign in. Confirm the approach with counsel.
- Changing the email address on a player is not offered yet.
- Rare items: the table and `GET inventory` exist; nothing grants items yet.
- The hub does not have its own account home yet; the You tab sheet in each game is the account screen.
