# Scout Sixes

The cricket game of MM Studios, starring Scout. This folder is the Grok bot's workspace for Sixes (Nelson's export of 2026-10-21), with the MM Studios changes on top. The game is `prototype/`; `prototype/README.md` is the original guide.

- Run: serve the repository root (for example `python3 -m http.server 8793` in `~/scout-games`) and open `/sixes/prototype/`. The core loads from `../../core/` and the grounds from `../../smash/`.
- Build the bundle after a change in `prototype/src/`: `prototype/build.sh` (full QA) or the share build below. Both need three@0.169.0 and esbuild@0.24 on `NODE_PATH`.
- Tests: `node prototype/test.js`, `node prototype/qa_exec.js`, `node prototype/field.qa.cjs`, `node qa_tiers.js --rollup --n 2000`.
- Scout assets: `sh prototype/tools/sync_scout.sh` copies `art/scout/` (the source of truth) into `prototype/assets/scout/`.
- Share build: `sh tools/make_dist_share.sh [out]` (default `~/scout-games-deploy/sixes`).
- QA flags: `?play&demo` (bot bats), `?stopat=N` (freeze on tick N), `?oldground` (the old stadium), `?noattract`.

`PARITY.md` is the parity state with Scout Smash; `HOSTING.md` is the publishing plan (not started).
