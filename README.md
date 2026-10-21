# scout-games

MM Studios games starring Scout.

| Folder | Game | Status |
|---|---|---|
| `smash/` | Scout Smash (tennis) | Greybox: physics, rules, AI, Rally Lab. See `smash/README.md` and `smash/BRIEF.md` |
| `core/` | MM Studios core | The shared platform for every game: game registry, dailies, accounts, boards, clubs, friends, sharing and the design system. See `core/CORE.md` |
| `api/` | MM Studios API | One Vercel Function on Postgres for players, ranked dailies and boards |
| `index.html` | MM Studios hub | Both games, today's dailies, streaks and boards |
| (not here) | Scout Sixes (cricket) | Live at scout-sixes.vercel.app. Built in the Grok bot environment; local copies are the `~/scout-smash-v*` folders (v22 is older than the live build) |

`NOTES.md` holds what the two games share and what each project has learned, so the Sixes and Smash work can feed each other.

`PLATFORM.md` is the plan for the shared MM Studios platform (hosting, accounts, leaderboard, verified scores, rollout).

Run everything locally: `npm install`, then `node dev.js` (needs a local Postgres database `mmstudios_dev`) and open http://localhost:8780/. The sandbox at `/core/sandbox.html` plays a stand-in daily. Tests: `npm test` (needs `mmstudios_test`).
