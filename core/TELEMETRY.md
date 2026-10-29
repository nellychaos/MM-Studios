# Telemetry: play events, error reports, feedback

What the games send, where it goes, and how a game hooks in. The module is `core/mm-studios-telemetry.js` (global `MMStudiosTelemetry`). The server side is `api/_lib/reports.js` and migration `api/migrations/004_reports.sql`. The player-facing page is `/privacy` (`privacy/index.html`). Change that page in the same commit as any change to what is sent or kept. Added 2026-10-29.

## The rules

- **Analytics goes to PostHog only when a project key is set.** The key comes from the Vercel env var `MMS_POSTHOG_KEY` (and `MMS_POSTHOG_HOST`, default `https://us.i.posthog.com`). `tools/build_site.sh` stamps both into the module on the site build. With no key, no event leaves the page. Never use the MagicMarkets PostHog project.
- **Anonymous.** Each device makes a random analytics id (`mms.tid` in local storage). It is not the player id. No event carries the name, the player id, the friend code or an IP field. Events set `$process_person_profile: false`, so PostHog makes no person profiles. Page addresses lose their query string (`?club=`, challenge codes).
- **Do Not Track and Global Privacy Control** turn analytics off. So does the switch on `/privacy` (local storage `mms.analytics = off`).
- **No cost to the frame rate.** Events wait in a queue and go in batches of 20, every 15 seconds, and when the page hides or closes, by `navigator.sendBeacon` (a keepalive `fetch` where there is no beacon). Nothing runs per frame except one flag check for the first frame.
- **To see the events while you work**, set `localStorage['mms.telemetry.debug'] = '1'` and reload: each event is logged to the console, with or without a key.
- **Error reports and feedback go to our API, not to PostHog.** They work with no PostHog key. Static builds with no API send neither.

## The event list (one list for both games)

Every event carries `game`, `build` (the commit), `version` (the client version), `$session_id` (one per page load), the browser, system and device class, the screen and viewport size, and `touch`.

| Event | When | Main properties |
|---|---|---|
| `session_start` | The game calls `init` | `entry` (direct, hub, same_site, link, club, challenge, friend, reload), `$referring_domain` (host only), `returning`, `standalone`, `dpr`, `reduced_motion`, `lang` |
| `game_loaded` | The first drawn frame | `first_frame_ms`, `dom_ms`, `load_ms`, `transfer_kb`, `hidden_at_start` (a background tab: no frames until it shows), `renderer` |
| `tutorial_step` | A guided-match step begins, ends or is skipped | `guide`, `step`, `index`, `of`, `action` (begin, done, skip), `tries` |
| `tutorial_end` | The guided match is done | `guide`, `result`, `skipped`, `of` |
| `play_start` | A match, innings, drill, tour stop, Daily or guided match starts | `mode`, `ranked`, `replay`, Smash: `opp`, `surface`, `format`, `drill`, `tour`, `helper`; Sixes: `ground`, `attack`, `helper`, `scheme`, `quality` |
| `play_end` | It reaches its end | `mode`, `result` (won, lost, done), `duration_s`, Smash: `score`, `points_won`, `points_lost`, drills `good`, `balls`; Sixes: `runs`, `wkts`, `balls` |
| `play_quit` | It stops before the end (a quit point) | `mode`, `how` (menu, closed, switched), `duration_s`, the score so far |
| `play_hidden` | The page hides during play (it may come back) | as `play_quit` |
| `daily_start` | The store starts today's Daily | `no`, `ranked`, `online` |
| `daily_finish` | A ranked Daily is saved | `no`, `summary`, `rank_key`, `left_early`, Smash: `won`, `score`, `helper`; Sixes: `runs`, `wkts`, `balls`, `helper`, `ground` |
| `daily_leave` | A ranked Daily is left while live | `no` |
| `setting_change` | A watched setting changes (sent 1.5 s after the last move) | `setting`, `value` |
| `share_click` | A share, challenge, invite or club-link button | `kind`, `screen` |
| `feedback_sent` | Feedback was stored | `screen`, `chars` |

Where players stop: `play_start` without `play_end`, with `play_quit`. Which Daily they finish: `daily_start` then `daily_finish` by `no`. Tuning: `daily_finish.rank_key` and `play_end` scores by `mode`, `opp`, `ground` and `helper`.

## Hooking a game in

Load the module after `mm-studios-guide.js` and before the game's own scripts. It then sees every `MMStudiosGuide.runner` (the tutorial steps), `error` and `unhandledrejection` events, writes to the watched settings keys, clicks on `[data-share]`, `[data-challenge]`, `[data-invite]` and `[data-link]`, and the page hiding or closing.

```js
const TM = window.MMStudiosTelemetry || null;
TM.init({ game: 'smash', conn, version: CLIENT, store: mstore,                 // the store: daily_start, daily_finish, daily_leave
  screen: () => curScreen(), settings: { sm_cam: ['camera', '0'] } });         // a storage key: [name, the default the game saves first]
TM.playStart('match', { opp, surface, progress: () => ({ points_won }) });     // progress() is read at a quit
TM.playEnd('won', { score: '7-4' });   TM.playQuit('menu');   TM.firstFrame({ renderer: '3d' });
TM.openFeedback({ screen: 'settings', device: { renderer, fps }, details });   // details(): the text a static build copies instead
TM.resultLink(resultColumn, { screen: 'daily result' });                       // a quiet Send feedback under the actions
```

The shared settings (`mms.audio`, `mms.access.*`) are watched for every game. A challenge button from the `social` branch is counted when it has `data-challenge`.

## Error reports: `POST /api/v1/reports/error`

The page sends each distinct error once (the key is the kind, the message and the top stack line), at most 10 a page. It drops noise it cannot act on: `Script error.` with no stack, `ResizeObserver loop`, and browser extensions. Before `init` it sends to `/api/v1` on mmstudios.games and localhost only, so a crash while loading still arrives. Sixes also reports its boot failures (no WebGL, a lost context, a file that did not load) as `boot: ...`.

Stored in `error_reports`: `game`, `kind` (error, rejection, resource), `message` (500), `stack` (4000), `source`, `page`, `build`, `version`, `ua` (300). Query strings are cut on the client and again on the server. No player id. Rows older than 90 days are deleted on the next report. 30 reports an hour from one address, then 429.

## Feedback: `POST /api/v1/feedback`

"Send feedback" in each game's settings and on each result screen opens a sheet: a text box (3-1000 characters) and Send. It sends `game`, `text`, `screen`, `version`, `build` and `device` (`w`, `h`, `dpr`, `touch`, `renderer`, `quality`, `fps`). The server adds the user agent and, when the request has the player's token, the player id, so Delete my player deletes the feedback. 5 an hour from one address, then 429. Rows older than 365 days are deleted on the next feedback. `status` (new, read, done) is for us to set by hand.

**Rate limits** key on a salted SHA-256 of the client address (`report_limits.k`, salt `REPORT_SALT` or one made from the database URL), kept for one day. No table stores an IP address.

## Reading the reports (Neon SQL editor)

```sql
select at, game, screen, version, text, device->>'ua' as ua from feedback where status = 'new' order by at desc;
select game, build, message, count(*) as n, max(at) as last from error_reports where at > now() - interval '7 days' group by 1, 2, 3 order by n desc;
```

## PostHog setup (Nelson, once)

1. Create a new PostHog project named **MM Studios** (not the MagicMarkets project 552454). US Cloud matches the default host; for EU Cloud also set `MMS_POSTHOG_HOST=https://eu.i.posthog.com`.
2. In the project settings, turn on **Discard client IP data**. `/privacy` says the project discards IP addresses, so do this before the key goes live.
3. Copy the **Project API key** (`phc_...`).
4. In Vercel, project `mm-studios`, Settings, Environment Variables: add `MMS_POSTHOG_KEY` = the key, for **Production** only (previews share the live database and must not send analytics). Redeploy `main`.
5. Check: `https://mmstudios.games/privacy/` now says where the events go, and PostHog Activity shows `session_start` after one visit.
