# Scout Smash — Devvit Web app shell
Based on reddit/devvit-template-phaser (Devvit 0.14.7, Phaser 4, Hono). Not uploaded/published.

## Run
npm install
npm run test:types   # tsc --build (client/server/shared)
npm run lint
npm run build        # vite build -> dist/client, dist/server/index.cjs
npm run test:unit    # vitest: schema, generator, submit/verify/leaderboards/streaks/flair/community field
# On Reddit (needs `devvit login`, NOT done here): npm run dev  (devvit playtest)

## Layout
src/shared/challenge.ts  Daily challenge schema v1 + validator + seeded generator (xoshiro128**). Shared with ../field-editor.
src/shared/api.ts        Request/response + InputLog/InningsResult types.   src/shared/share.ts  emoji result line.
src/server/core/game.ts  daily config in Redis, submit (one ranked attempt/day), leaderboards, streaks, weekly rollover, community fields.
src/server/core/verify.ts ReplayVerifier hook: StubVerifier (sanity checks, "provisional") / SimReplayVerifier(Simulator) — call setVerifier().
src/server/core/flair.ts  Flair hook: milestone policy + setFlairSink() (index.ts wires reddit.setUserFlair).
src/server/routes/*       /api/daily, /api/submit, /api/leaderboard?scope=daily|weekly|streak&tier=, /api/profile, /api/share-comment, /api/field;
                          /internal/scheduler/daily-post (cron 0 0 * * * UTC), /internal/scheduler/weekly-rollover (Mon 00:05 UTC), mod menu, on-install.
src/client/scenes/Game.ts PLACEHOLDER: draws today's field, plays a random fake innings to exercise the pipeline.

Coordinates: metres, origin pitch centre, striker at y=-10.06 facing +y; RH batter off side = +x.
