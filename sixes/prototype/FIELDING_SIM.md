fielding fingerprint v14 (md5 over 120 seeds × 4 bowlers × 8 shots of [result, tick], computed in test.js): a45afeb19096cc622575bc8aa94bab6e
— DELIBERATE CHANGE from v13 (714f29302f7336d681b2560ed3be8fa1): batting retune (edgeAbs 7 cm, LBW, stumpings, run-outs, player running, bowler lineSpread bumps, timing/edge physics). Field assignment/catch model unchanged in structure; outcomes shift because post-contact ball paths change (especially edges).
Old replays recorded before v14 will not verify against this sim; bump the server's sim version together with this file.

## v13 fielding model (sim.js, all deterministic at 240 Hz)
**Assignment (`assignField`, at contact and again after a drop).** The ball's post-contact flight is predicted with the exact
same integrator the sim uses (`stepBall`/`ballPath`). For every fielder the earliest feasible intercept is found: airborne inside
the catch envelope (standing reach 0.85 m, dive reach 2.4 m after a 0.12 s wind-up, up to 2.85 m high), or on the ground. When a
skier can be reached with time to spare the fielder targets the point where it has come down to chest height (comfortZ 1.5 m).
- **Primary**: exactly one, best intercept time (if nobody can intercept before the rope, the fielder with the best run to where it crosses).
- **Secondary** (≤1, only when useful): a cut-off 9 m behind the primary's intercept when the primary must dive, or the ball is fast (>12 m/s)
  along the ground past 8 m, or it is racing to the rope. Must be within 26 m of the cut-off point; never the keeper.
- **Everyone else**: keeper → behind the stumps (role `stumps`); ring fielders take ≤1.8 m walking steps toward the ball line (role `adjust`),
  measured from their set position so a re-plan never accumulates. The bowler covers his own stumps (visual cast, not a sim fielder).

**Catching (`catchCheck`, every fielder, every tick).** One attempt per fielder per ball, at the ball's closest approach inside the
envelope (a ball dropping onto a fielder is allowed to come down to the hands first). Type: `diving` (beyond standing reach), `keeper`,
`boundary` (fielder >52 m out), `high` (take above 1.85 m), `running` (fielder was moving >2.5 m/s in the last 0.45 s), else `standing`.
Drop chance p = base[type] + 0.28·(reach/maxReach)² + 0.014·max(0, relSpeed−14 m/s) (+0.15/m above 1.85 m for high), clamped 0.02–0.8;
base (v14): standing .03, keeper .035, running .08, high .10, boundary .16, diving .28. Roll = hash01(seed, tick, 977+fielder) → fully replayable.
Caught → `{ out: true, how: 'CAUGHT (name)', catchType, pDrop }`. Dropped → ball spills (deterministic direction/speed), `S.drop` +
`S.catches[]` recorded, chase is re-planned, result later carries `dropped: name`.
All constants live in `config.js → catching`.

## v14 batting / dismissals / running (sim.js)
- **Edges**: `edgeAbs: 0.07` m from bat centreline (was `edgeT 0.8 × halfW 0.2` = 16 cm). True nicks loop fine to keeper/slips; fat edges stay down for runs.
- **LBW**: pad zone + pitched not outside leg + impact in line + projected to hit stumps; umpire's-call band (`lbw.umpireCall`) → not out. No full-toss LBW.
- **Stumping**: spin only, batter's contact plane past the popping crease, keeper gathers behind. Deterministic.
- **Running**: `run` input events (`go`/`back`/`stop`). Runners step at `runnerSpeed`; throw aims at the endangered end; run-out if throw beats the crease. No call → auto-judge fallback (`runTime`) for bots/QA. `strikeRotated` on odd completed runs.
- **Line variance**: per-delivery seeded `lineSpread` bumped up the ladder (machine 0.14 … legspin 0.70).

Test (test.js): edges @ ~7 cm, LBW, stumpings, run-outs, running determinism, line variance; fielding clustering/catch tests still green.
- v18 (2026-10-16): fingerprint 5f9f6f462efb8b2cf09da5cec3f0d5a6 — DELIBERATE: core contact physics + kinematic running/run-outs (see QA_LOG_batting.md).

## v19 — fielding errors, backing up, overthrows (sim-decided, deterministic)

Every roll is `hash01(seed, tick, salt)`, so a replay is identical. Tunables live in `config.fieldErr`.

- **Who is good:** each error chance is × `tierK` (club fielders on Beginner 1.6 … Elite 0.6) and ÷ the fielder's `skill` (keeper 1.4, slip 1.25, ring 1.0–1.15, deep fine leg/third man 0.85).
- **Dropped catches:** the v13 base (by catch type) plus reach and pace terms, with three additions:
  - shin-height catches (`shinAdd`);
  - rushed reaction (`catchRushed` when the time after reaction is under `rushS`);
  - sun or floodlight glare: the venue has `glare.az`, applied when the fielder looks into it at a skier above 6 m.

  Sitters (standing or running, at the body, slow, chest height) are capped at `sitterMax` = 3%. In the tests, 4/110 sitters were dropped and 126/204 full-stretch dives were missed.
- **Misfields (ground stops):** the chance grows with ball speed above 12 m/s, stretch (squared), a slide at the rope, a ball still bouncing, and a rushed stop. The type then decides the physics:
  - **through the hands / legs:** the ball keeps 55–78% of its speed with up to ±14° deflection;
  - **fumble:** pops 1.2–3 m/s back or sideways;
  - **bobble:** 0.7 m/s.

  The fielder is stunned for 0.55, 0.45 or 0.25 s respectively. After a through, `assignField` re-plans (so the cut-off or another fielder chases). After a fumble or bobble, the same fielder recovers. Misfields are stored in `S.misfields`, and `result.misfield` names them.
- **Throws (called runs):** the lateral error at the stumps is σ = (0.35 + 0.022·distance) × tierK ÷ skill, × 1.6 after a misfield. The outcome depends on |error|:
  - ≤ 1.1 m: clean (small delay);
  - ≤ 3.0 m: wide (0.25 s+ delay, so fewer run-outs);
  - more, or a collector fumble: **overthrow**.
- **Backing up:** on every throw, a backer-up runs to a point 5 m beyond the stumps in line with the throw:
  - keeper's end: fine leg, slip, third man or square leg;
  - bowler's end: the bowler (virtual, from the follow-through), mid-on or mid-off, whoever arrives first.

  A deeper helper runs 9 m behind the chaser's line. Both are only visual targets; they never chase the ball, so there is still no clustering. The result is in `runPlan.backer {name, i, from, to, t, inPlace}` and `runPlan.helper`.
- **Overthrows:** no run-out happens at that instant. An in-place backer within 2.6 m of the line stops the ball (and fumbles 8%×tierK). Otherwise the ball rolls on along the throw line:
  - if it reaches the rope, the score is **runs completed + the run in progress if both batters have crossed + 4** (Law 19.8);
  - otherwise, extra runs = ⌊retrieve time ÷ 3.0 s⌋.
- **Presentation:** `fieldplan` passes `misfields`, `backer`, `helper`, `throwErr` and `overthrow` through. `fielders.js` adds the action kinds `fumble`, `through` (spine snaps round, then turn-and-chase via locomotion), `bobble` and `backerCollect` (crouch, then gather if the backer saved it). It emits the `scout-fielder` events `misfield`, `backerUp`, `overthrow` and `backerSave`. `audio.js` answers them with gasp, chirp or cheer. After the stumps, the overthrow ball keeps rolling along the throw line.
- **Tests:** see the "v19 fielding errors" section of `test.js`.

### v19 tier retune (human bot in `../qa_tiers.js --rollup`, N=1000 per bowler)
The bot is no longer an oracle: timing noise σ 24 ms, line noise σ 6 cm, 4% misjudged length (wrong foot), 6% impatient lofted slogs, and it misreads the spinner's variation 40–50% of the time.

Levers used:
- per-tier `fieldErr.tierK`: beginner 2.4, intermediate 1.1, advanced 1.3, elite 2.1;
- tier `outfield` (roll-decel multiplier): beginner 0.75, intermediate 0.92;
- tier `fielderSpeed`: beginner 0.8, intermediate 0.92, advanced 1.06, elite 1.14;
- assist levels: 1.0 / 0.6 / 0.35 / 0.1.

The tier overrides are applied in `Sim.create` on a shallow config copy, so predict, fielding and the sim stay consistent.

| Tier | Runs a ball (target) | Out % (target) |
|---|---|---|
| Beginner | 2.03 (2.0) | 3.6 (3) |
| Intermediate | 1.65 (1.6) | 5.4 (6) |
| Advanced | 1.23 (1.2) | 10.8 (10) |
| Elite | 0.98 (1.0) | 14.9 (15) |

Fingerprint after the v19 retune: `433994a6d3b9231ce6d2f47a0a2714a1`.

### v22 pull/hook contact plane + tier check
- `C.horiz.legFwd = 0.65`: leg-side horizontal shots (pull/hook, i.e. `Sim.legHoriz`) meet the ball 0.65 m further toward the bowler than the base plane — in front of the front hip at arm's length. `planeDist(C, hx, sw)`, `predict/crossTick(..., hx, sw)` take the planned swing; body/pad/LBW logic still uses the base plane.
- Tier "drift" (Int 1.54/7.8%, Adv 1.13) was sample size: `qa_tiers.js --rollup` defaults to N=400; at the documented N=1000 the v21 sim reproduced 1.61/6.7, 1.21/9.8 exactly.
- Retune after the plane move: `fieldErr.tierK.intermediate` 1.2 → 1.6. N=1000: Beg 2.05/3.4%, Int 1.64/6.4%, Adv 1.22/9.8%, Elite 0.99/15.6%.
- Fingerprint: `f0ba9c6f4945c85a24eeee9a84844de3` (was 5d97e8ff…).
