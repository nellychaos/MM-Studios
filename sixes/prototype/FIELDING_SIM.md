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

## v31 the fielder's body, the cut-off chase, roles at the hit, gather kinds (FIELDING.md phase 3, steps 1-3; Nelson 2026-10-30)
- **Body** (`config.body`, `bodyOf / bodyReach / bodyStep / bodyTime`): reaction by kind (close 0.12, keeper 0.10, ring 0.25, deep 0.30 s,
  +-0.03 seeded), an exponential start (tau 0.85 s) to vmax by kind (ring 8.0, deep 8.6, keeper 7.0, close 7.2 m/s, times the tier's
  fielderSpeed / 6.7), braking 7 m/s2, turn rate 6 / v rad/s at speed, a plant turn under 2.5 m/s. Each fielder has `F.h` and `F.spd`.
- **Chase**: `interceptFor` uses the body; the chaser re-plans every 0.1 s and in the last 1.5 m steps across onto the ball's line. The
  old switch to "ball + velocity x 1.4 s" within 6 m is gone. A ground dive stop (`groundDiveR` 2.0 m) only when he cannot take it on his
  feet within `footFirstS` 0.4 s; a dive goes sideways from the ready stance (no turn first).
- **Roles at the hit** (`assignField`): chaser, cover (`backup`), the keeper sprints to his stumps, the bowler (`S.bowler`, not in
  `S.fielders`) to his when the ball goes in front of square, a `backer` per end (`F.end`) behind the stumps on the line from the gather
  point (within 30 m), `adjust` (a walk of up to 1.8 m) for fielders within 20 m of the ball's path, `set` for the rest.
- **Gather kinds** (`gatherKind`, `config.gather`): flick 0.35, attack 0.55, set 0.75, barrier 1.25, turn 1.0, keeper 0.3, dive 1.89,
  slide 1.81 s gather to release (+0.2 s crow-hop over 30 m); misfield factor by kind. `result.gather` and `runPlan.gather/releaseS`.
  `fieldplan.js` takes the kind and the time from the sim; `fielders.js` runs the pick-up clip to the sim's release time.
- **Throw backer**: the backer the hit sent to that end first, every candidate timed with his body (`bodyTime`).
- Lock changes (FIELDING.md 2.11, Nelson's yes): the clustering limit counts the chaser and the cover; fielders not in the play stay
  within 1.8 m; at most one backer per end; a backer is the hit's backer for that end or a preset name.
- Fingerprint (test.js): `5e32fc9a9f2e269583089f68db9c4417`. Every ranked replay recorded on the old sim stops verifying; the
  release bumps it together with batting and running.

## v32 the live ball (FIELDING.md 2.6, step 4; RUNNING.md section 7)
- A called run no longer ends at the gather. `resolveFielded` puts the ball in the gatherer's hands (`S.field.state 'held'`) to his
  release (the gather kind's time) and publishes a provisional `S.throwPlan`. At the release (`releaseThrow`) the end is decided again
  from both batters (`projMargin`, through running's `runnerProject` once it lands), and the throw is a ball in the sim: speed 27 m/s
  hard (x 0.92-1.0 by skill), 17 m/s a return, the error across from `throwError`, the elevation solved for the target height (the bails
  0.45 m, the gloves 1.0 m), one bounce over 35 m or on a wild shy (0.8x speed), bounce grip 0.35 on a thrown ball only (`stepThrow`).
  `S.throwPlan.arriveTick` comes from a pre-run of the same integrator.
- The collector (keeper, bowler as `S.bowler`, else the nearest fielder) moves to where the throw crosses the stumps line (2.5 m at most)
  and takes it within 1.2 m (a return 1.7 m), or stretches to stop it within 2.2 m (25% fingertip, the rest gathered, 0.7 s to the
  break). A direct hit is the ball through the stumps. The wicket is put down by `putDown` (`S.wicketDown`, `throwPlan.breakTick`), which
  asks running's `wicketDown` (a stub on `outOfGround` until it lands). A keeper or bowler holding it at his stumps puts it down on any
  tick a batter running to that end is out of his ground.
- A miss is a loose ball (`S.overthrown`, `runsAtMiss`): the field re-plans and fields it, and a second throw can follow (`runPlan.more`).
  A loose ball after a throw that reaches the rope: Law 19.8 (runs completed + the run in progress if crossed + 4).
- The dead ball (stub of running's rule): held, no run under way, both batters in their ground; runs = runs completed.
- No catch off a throw. The no-call branch of `resolveFielded` (auto-runs) is unchanged: running owns it.
- `runPlan` gains `live`, `gatherTick`, `releaseTick`, `arriveTick`, `takeTick`, `breakTick`, `target`, `collector`, `throws`, `heldBy`,
  `from`, `wicketDown`, `more`. Renderer: `fieldplan.js` times the gatherer from `gatherTick`; `fielders.js` draws the ball in the
  holder's paws while the sim holds it and the sim's ball after the release, plays the keeper's take on `takeTick`, and knocks the
  striker's-end stumps on the wicket-down tick; `bowler.js` draws the bowler at `S.bowler` after the hit.
- Lock change (FIELDING.md 2.11): the overthrow limits measured on the live ball (the mean extra counts stopped overthrows; boundary ones
  have the rope-rate limit); the runner track runs to the end of the ball.
- The fingerprint in test.js (`5e32fc9a...`) has no called runs, so it does not change; ranked innings with run calls do.

### v32 to running's contract (running-feel b851747, 2026-10-30)
- `Sim.runnerProject(S, end, dtS, plan)` returns the margin; `groundCheck(S, end)`; `runnersSettled(S)`; all reached through `typeof`
  so this branch runs alone and merged.
- Fielding sets `S.wicketDown = { end, tick, how, by, byName }` and running judges it in `stepRunners` on that tick, after the batters
  step (the live ball's checks run first, then `stepRunners`). Fielding sets `S.field.state = 'dead'` when the ball is held and
  `runnersSettled(S)`; running ends the ball. `S.field` carries `at`, `atStumps`, `throw { end, from, releaseTick, arriveTick, target,
  kind }`, `breakAt { end, tick }` (the batters' dive reads it) and `byName`.
- The shy for a live throw: the end is chosen only among the ends a batter is running to; the risk is weighed at that batter, and a
  shy is declined when he is projected in by more than `chanceLiveM` 0.3 m (a batter who has made his ground stands about 0.4 m in)
  or the overthrow risk is not worth the chance.
- The collector stands 0.7 m behind the stumps on the throw's line and takes a shy only at or past the line (the take over the bails).
- A trial merge of `running-feel` b851747 onto this branch (a throwaway worktree, not committed) has 3 small conflicts (resolveFielded:
  this branch's, without the no-call auto-run branch; the API list: both; one test label) and passes `test.js`, `qa_running.cjs`,
  `field.qa.cjs`.

### v32 the provisional throw (difficulty on sixes-feel a0108bc, 2026-10-31)
- The run read (running's `runRead`) uses `throwPlan.arriveTick`. The plan at the gather timed a straight line at the throw's speed
  (a return at 17 m/s when no shy was on yet), so it was about 0.5 s later than the shy that followed: the light showed green on balls
  that ended in a run-out (a median batter on green: 39% run out at Coach, 13% at Hints).
- `aimThrow(S, F, D, err, x, y)`: the release's aim, launch and pre-run in one place. The release calls it with the throw's error; the
  provisional plan (`provisionalArrN`) calls it without, as a hard shy, from where the holder will be at the release (he slows to a stop
  as in `liveBall`), for both ends. `throwPlan.arriveTick` is the named end's; `throwPlan.arriveBy [end0, end1]` is the earliest arrival
  at each end (fielding can still change the end at the release). A shy is the fastest throw he can make, so the plan is never later.
- Two fixes in the launch solver (they show at the release too): a throw on the bounce solves for where it first lands (the height at
  the aim point had a second root on a high lob, about 1 s slower); a target out of reach (a slow wild shy from the deep) takes the
  longest carry, not the lowest (it landed 15 m out and stopped short of the stumps).
- Lock (test.js): over 435 gathers of six kinds, the provisional arrival at the end he throws to is never more than 2 ticks later than
  the throw (worst 0). Fingerprint now `86c68dfbb612eaee43a122ccd919d563` (the solver fixes change long throws).
- With no run under way at the gather, the plan times the quicker gather a call would give (`gatherKind(..., ifGoing)`: a flick or an
  attack, not a set or a barrier), the earliest likely release. Green-light run-outs (median batter, difficulty-3 `greenCalls`, a
  throwaway merge on e21fd4e): Coach 33% to 9%, Hints 15% to 7% with this branch alone; 0% at both with three small changes to
  running's `gatherAhead` and `runRead` (the look-ahead copies `S.bowler`, plays the call, and reads `arriveBy`). See the shared notes.

### v32 the ball at the stumps (2026-10-31)

- The wicket is broken by hand only with the holder within `throwing.breakReachM` (1.2 m) of the stumps. A take or a stretch stop off the line carries the ball to the stumps first.
- A direct hit is the ball's path over the tick through the stumps themselves (`hitsStumps`): the row of three at x 0, half width plus the ball across, the ball plus 2 cm along the pitch. The old test was a band across the throw's line, and it gave a hit on an angled throw up to 1.8 m in front of the stumps (59 of 102 hits in a scan of 1125 balls were over 0.15 m off). After the fix: 37 hits, all at the stumps; run-outs 257 to 221 (takes 161 to 186, hits 96 to 35). test.js locks it ("a direct hit is at the stumps").
- A wild shy's error grows with the range: `min(wildSig, wildSigPerM x distance)` (0.25 m per m, so the full 4.5 m from 18 m). From 3 m a wild shy flew 60 degrees off the line to square leg.
- The drawn ball after a direct hit (fielders.js) takes its time from the hit. Before, its time ran from the gather, so it jumped at once to where it stops.
