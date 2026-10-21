# mm-studios-core: the contract

The shared code for the MM Studios games, Scout Sixes (cricket) and Scout Smash (tennis). Written so that the Grok bot that builds Sixes can adopt it without access to this repo. The plan behind it is `PLATFORM.md` section 5.

Version 0.1.0 (2026-10-21). One file, `mm-studios-core.js`. Plain JS, no DOM, no dependencies, no build step. It works as a browser global (`window.MMStudios`) and as a Node module (`require('./mm-studios-core.js')`). Sixes can also bundle it with esbuild.

## Rules for a game that uses it

1. Copy one pinned file into the game (for example `mm-studios-core-0.1.0.js`). Do not edit the copy. Ask for a new version instead.
2. Run `node conformance.js` next to it. Every line must say PASS.
3. Use the core for the daily, the storage, the streak and the share text. Do not keep a second copy of these rules in the game.

## What 0.1.0 contains

### Days and the daily

```js
const D = MMStudios.daily({ game: 'sixes', launch: '2026-09-01' });   // launch = the date of Daily #1
const key = MMStudios.dateKey();          // today's UTC day, '2026-10-21'
const P = D.pick(key);                    // { game, key, no, h, seed }
```

- One daily per UTC day. The day turns at 00:00 UTC.
- `no` is the daily number (#1 on the launch day).
- `seed` is the seed for the sim. Every player gets the same seed on the same day.
- `h` is a hash the game uses to choose today's set-up from its own pools. Smash: opponent `pool[h % n]`, surface `surfaces[(h >>> 8) % n]`, first server `(h >>> 16) & 1`. Sixes chooses its venue, bowler and conditions the same way.
- Each game gets different seeds from the same day, because the game name is part of the hash. Smash passes `seedSalt: 'seed-'` to keep the seeds it already uses.

### Storage, the ranked attempt and the streak

```js
const S = MMStudios.localStore({ prefix: 'ss', backend: store });   // store(key) gets, store(key, value) sets
const { ranked } = await S.start(key);    // call when the daily starts
S.progress(record);                       // call after each point or ball with the record so far
await S.save(record);                     // call when the daily ends; returns the saved ranked record
S.state(key);                             // 'open' | 'live' | 'done'
S.record(key); S.streak(key); S.history(10);
```

- **The first attempt that starts is the ranked one** (decided 2026-10-21). `start()` returns `ranked: false` for every later attempt that day. Those are practice and never replace the ranked record.
- **An abandoned attempt** closes after 30 minutes as it stood: the last `progress()` record, with `abandoned: true`. If no point was played, the record is `{ key, abandoned: true }`. The game shows it as a loss.
- **The streak** counts days in a row with a daily played (an abandoned daily counts). It still shows on the day after the last daily, and shows 0 after a missed day.
- **Storage keys** stay as they are today, so no player loses data: `<prefix>_daily` (a map of records by day), `<prefix>_daily_streak`, `<prefix>_daily_last`, and the new `<prefix>_daily_live` (the open attempt). Sixes keeps its own key names through the `keys` option, for example `keys: { streak: 'ss_streak', last: 'ss_streak_day' }`.
- `start()` and `save()` return promises. Always `await` them. The server store (0.2) has the same calls, and it needs the network for them. `record`, `state`, `streak` and `history` stay instant, because they read a local copy.
- The old rule (the first *finished* attempt counts) is available as `rule: 'first-completed'`. Do not use it for a ranked daily.

The record is the game's own object. It must have `key` (the day). Smash records are `{ key, no, opp, oppName, surface, surfaceLabel, won, score, log, sets, helper, racquet, strings, stats }`.

### Share text

```js
MMStudios.share.text({
  title: 'Scout Sixes', no: P.no, mode: 'Field',
  context: '<venue> · <bowler>',        // what the day was
  result: '42 off 12 balls',              // how it went
  strip: MMStudios.share.strip(log),      // a filled square per win, an open square per loss
  url: 'https://<domain>/sixes/',         // optional
});
```

- The shape is four lines: `Scout <Game> #<n> · Daily <Mode>`, the context, the result, the strip. Then the link, if there is one.
- `share.text()` throws an error if the text has an emoji, an em dash, an en dash, or the brand written as two words. These are the MagicMarkets copy rules. Write score ranges with a hyphen (`7-5`).
- `share.check(text)` returns the list of problems without throwing.
- `share.strip(log, group, winner)` puts a space every `group` entries (default 6). `winner` is the value in `log` that counts as a win (default 0).

### Randomness

- `MMStudios.rng(seed)` returns a function that gives numbers in [0, 1). It is the same mulberry generator both sims use, bit for bit.
- `MMStudios.gauss(r)` gives a normal random number from an `rng`.
- `MMStudios.hash(string)` is the daily hash.

## The input log (fixed now, used from core 0.3)

Verified scores (`PLATFORM.md` section 4) replay the game on the server. Every game logs its inputs in this format from now on, even before the server uses them:

```js
{ tick: 1234, type: 'keys', w: 1, a: 0, s: 0, d: 0 }   // tick = the sim tick at which the sim received the input
{ tick: 1290, type: 'swing', ax: -0.4, power: 0.8, kind: 'drive' }
```

- `tick` is the sim tick at which the game passed the input to the sim, not the time the key was pressed.
- The rest of the object is the input exactly as the sim received it.
- Log the set-up of each point or ball (seed and anything else the sim takes) next to its inputs.
- A ranked daily turns off anything that changes real time or plays for the player: slow motion, demo bots, debug panels.

## Coming next

| Version | Adds |
|---|---|
| 0.2 | `identity` (device player id, token, handle, recovery code) and `serverStore` with the same calls as `localStore` |
| 0.3 | `dmath` (sin, cos, atan2, pow, log, hypot that give the same bits on every browser) and the replay pack contract `replayDaily(daily, points) -> record` |
| 0.4 | `card` (result card and share image) and `title` (title screen parts and shared CSS tokens) |
