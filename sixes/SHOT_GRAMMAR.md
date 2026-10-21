# Scout Smash — Shot Selection Grammar (design only)

**Status:** design, not implemented. Do not change `sim.js` gameplay until Nelson signs off.  
**Audience:** engineering + Nelson.  
**Handedness:** RHB only. **Default scheme:** Flick (§3.2 design.md).  
**Stamp:** 2026-10-16 08:09 HKT · v0.1 draft  
**Related:** `design.md` §3.1–3.2, `prototype/sim.js` `tryContact` / `faceDir`, `prototype/config.js`, `prototype/src/anim.js` `classify`, `QA_LOG_batting.md`  
**Feel prototype:** `prototype/shotlab.html` (static, `file://` OK)

---

## 0. Principle

> The shot name is a *label* derived from continuous platform + bat inputs. It is never a menu pick.

Nelson's three examples **must** hold after implementation:

| Platform | Bat | Shot |
|---|---|---|
| Front foot (weight forward) | Small drag **back** (toward keeper / short backlift) | **Forward defence / block** |
| Step back (weight back) | Short drag **forward** (toward bowler, soft) | **Back-foot high defence** |
| Quick **late** hip flick that **opens** the body + drag **right and behind** | **Late cut** |

The whole game rests on this grammar feeling like cricket, not like picking icons.

---

## 1. Input model (continuous)

Two layers, sampled every sim tick (240 Hz), quantized for determinism. Shot family is derived at **swing commit** (pointer-up / release).

### 1.1 Platform — WASD / hips (`hx`, `hz`, plus derived)

Existing analog hips (`config.hips`, `main.js` `hipTick`) stay the transport. We **read more meaning** from them than today.

| Symbol | Range | Meaning | How the player sets it |
|---|---|---|---|
| `hx` | −1…+1 | **Weight / foot** | W = front (+), S = back (−). At release: `hx ≥ 0` → front foot plant; `hx < 0` → back. Magnitude = stride depth. |
| `stride` | 0…1 | **Stride length** | `abs(hx)` after a short EMA. Front: 0 = check step, 1 = full stretch to the pitch of the ball. Back: 0 = rock back, 1 = deep back-and-across. |
| `hz` | −1…+1 | **Crease line** | A/D (or thumb pad). −1 = leg, +1 = off. Maps to `shift = hz × shiftMax` (0.6 m). Gets Scout **in line**. |
| `open` | −1…+1 | **Body open / closed** | **New derived channel** (see §1.3). −1 = closed (chest toward midwicket), 0 = side-on neutral, +1 = open (chest toward point / slips). Enables late cut, square cut, flick. |
| `headOver` | 0…1 | **Head over the ball** | Match of platform to ideal for ball length at release (front for full, back for short). Already approximated by `hipQuality` in sim; keep continuous. |
| `hipEarly` | 0…1 | **When the platform committed** | Fraction of run-up spent with `|hx|` or `|open|` above a threshold. Early plant = more balance, less time to adjust; late = reactive. |

**Leave / stay:** no swing event → leave. Optional Space / no-touch. Platform can still be front or back (e.g. leave on the front foot vs sway back).

### 1.2 Bat — mouse / right thumb (Flick scheme default)

| Symbol | Range | Meaning | How the player sets it |
|---|---|---|---|
| `baseDir` `(ax,ay)` | unit vec | **Bat path / face aim** | Drag from press → position ~`flickCtl.windowMs` (110 ms) before release. 0° = straight back past bowler; + = off; − = leg. |
| `dragLen` → `speed` | 0…1 | **Swing size / backlift** | Drag length / `dragMaxPx` (160 px). 0 ≈ dead bat; ~0.15–0.35 = block / check; ≥0.55 = full swing. |
| `flickVel` `(fx,fy)`, `flickSpd` | px/s | **Late re-aim** | Velocity in the final Flick window. Steers face by up to `maxBendDeg` (70°). |
| `adj`, `late` | deg, 0.5…1 | **Cost of late change** | Already logged on the swing event. Scatter on contact grows with `adj × late`. |
| `loft` | 0…1 | **Launch intent** | Shift, or a fast flick **along** aim ("punch through"). |
| `behind` | 0…1 | **How much aim is behind square** | From `baseDir` + flick: angle past ±90° from straight (toward keeper). High + off = late cut / upper cut; high + leg = paddle / fine glance. |

**Classic scheme** (K toggle) remains: whole drag at release = aim + power; no `adj`/`late`. Grammar labels still apply; Flick is just higher ceiling.

### 1.3 Opening the body (new, critical for late cut)

Today `hz` only shifts crease line. Nelson's late cut needs **open ≠ line**.

**Proposal (design):**

1. Keep `hz` as crease line (get behind the ball).
2. Derive `open` from **late lateral hip velocity** near release:
   - `open += k × clamp(hzVel / maxSpeed, −1, 1)` when commit happens in the last ~180 ms of run-up / pre-swing.
   - Early A/D mostly moves line; a **quick flick** of A or D late adds open/close without fully relocating the feet.
3. Soft spring: `open` decays toward 0 when hips are held still (like crease spring), so you must time the open.

**Open direction (RHB, design assumption — confirm with Nelson, Q1):**

- **Open (+)** = chest toward **off / point / slips** (enables cut, late cut, square drive).
- **Closed (−)** = chest toward **leg / midwicket** (enables on-drive, flick, glance).
- Nelson's phrase *"late hip flick left … opens the body"* is interpreted in the **behind-batter camera** as flick toward the **off** side of the screen (Scout's left = off for RHB). That is **D / +hz velocity** in current code, **not** A. If Nelson meant keyboard-left = A, we flip the mapping — see §6 questions.

### 1.4 Continuous → discrete labels (for UI / anim only)

Buckets for the **grid** below are *regions* of continuous space, not buttons. Boundaries are soft (blend poses, blend `hipQuality`); the sim still uses continuous numbers.

**Platform rows (release):**

| Row id | Condition (approx) |
|---|---|
| `FF-closed` | `hx ≥ 0.25`, `open ≤ −0.35` |
| `FF-neutral` | `hx ≥ 0.25`, `|open| < 0.35` |
| `FF-open` | `hx ≥ 0.25`, `open ≥ 0.35` |
| `BF-closed` | `hx ≤ −0.25`, `open ≤ −0.35` |
| `BF-neutral` | `hx ≤ −0.25`, `|open| < 0.35` |
| `BF-open` | `hx ≤ −0.25`, `open ≥ 0.35` |
| `leave` | no swing |

**Drag columns (at commit):**

| Col id | Condition (approx) |
|---|---|
| `tiny-back` | `speed < 0.18`, aim within ~35° of **back** (toward keeper, −bowler) |
| `short-fwd` | `speed < 0.28`, aim within ~40° of **straight toward bowler** |
| `long-straight` | `speed ≥ 0.55`, `|aimDeg| < 18°` |
| `long-off` | `speed ≥ 0.5`, `aimDeg` +18…+70° (cover / off) |
| `long-leg` | `speed ≥ 0.5`, `aimDeg` −18…−70° (on / midwicket) |
| `short-behind-off` | any speed, `behind > 0.45` and off (`aimDeg > 90°` or flick to behind-square off) |
| `short-behind-leg` | behind-square leg (fine glance / paddle) |
| `across-off` | horizontal intent: `|aimDeg| ≥ horizMin` (~50°) off, often with back weight |
| `across-leg` | horizontal intent leg (pull / hook) |
| `up-loft` | `loft > 0.35` (or punch-through flick) on an otherwise matching cell |
| `sweep-arc` | front foot + curl/across under spin (modifier; see §2.2) |
| `rev-sweep` | reverse arc |

---

## 2. Shot grid

Ideal ball: **line** (off stump / middle / leg / wide), **length** (yorker / full / good / short / bouncer), **height at contact** (ankle / shin / knee / waist / chest / shoulder+).

Cells list the **primary** label. Soft neighbours blend. `(L)` = lofted sibling when `loft` high.

### 2.1 Main grid (pace + stock spin)

| Platform ↓ \\ Bat → | tiny-back | short-fwd | long-straight | long-off | long-leg | short-behind-off | across-off | across-leg | up-loft overlay |
|---|---|---|---|---|---|---|---|---|---|
| **FF-closed** | forward defence (closed face) | check drive / push to mid-on | on-drive | mistimed cover (closed) → inside edge risk | **on-drive** / whip | leave-ish nudge fine | forced cut on front foot → top edge | pull on front foot → top edge / mishit | lofted on-drive |
| **FF-neutral** | **forward defence / block** ★ | check drive | **straight drive** | **cover drive** | on-drive | late dab (risky) | square drive (half) | front-foot pull (risky) | lofted straight / cover |
| **FF-open** | forward defence (open face → off) | push into covers | off drive | **cover drive** (full face) | across the line → leading edge | **guide / late dab** | square drive / open-face cut | mismatch | lofted cover |
| **BF-closed** | leave / drop hands | **back defence (low)** | back-foot punch (leg) | thick inside | **flick / glance** | paddle fine | cut closed → bottom edge | **pull** (chest) | lofted pull |
| **BF-neutral** | sway / leave | **back-foot high defence** ★ | **back-foot punch** | square punch | back-foot on | late cut (needs more open) | **square cut** | **pull** | lofted punch / cut |
| **BF-open** | leave wide | high defence (open) | back punch off | square punch | mismatch | **late cut** ★ | **square cut** / upper cut if high | hook if shoulder+ | upper cut (L) |
| **leave** | — | — | — | — | — | — | — | — | — |

★ = Nelson's required examples.

### 2.2 Spin extras (front foot + slow ball)

| Platform | Gesture | Shot | Ideal ball |
|---|---|---|---|
| FF any | sweep-arc (drag across leg, low loft) | **sweep** | full / good, middle→leg, spin |
| FF-open | reverse arc (across off, low) | **reverse sweep** | full outside off |
| FF + loft up behind | ramp / scoop | **ramp** | shortish, middle–leg |
| BF + soft hands | dead bat spin | **back defence** | turning from rough |

### 2.3 Short-ball overlay (contact height)

Independent of grid cell; height at plane gates the label (matches current `anim.classify` / `sim` horiz rules):

| Height at contact | across-leg | across-off | else |
|---|---|---|---|
| waist–chest (~0.9–1.35 m) | **pull** | **cut** | vert zone or miss |
| above ~1.4 m | **hook** | **upper cut** | glove / miss / top edge |
| below knee on horiz intent | bottom edge / miss under | — | — |

Horizontal bat still requires `hx ≤ horizMaxHx` (0.25) and `|aim| ≥ minAngleDeg` (+ penalty if weight forward) — keep that gate so front-foot pulls are hard and punished.

### 2.4 Ideal ball cheat-sheet (for coaching UI / nets)

| Shot | Line | Length | Height |
|---|---|---|---|
| Forward defence | off→middle | full / good | shin–knee |
| Back defence (high) | off | good / short | waist–chest |
| Straight drive | middle | full | knee |
| Cover drive | off | full / good | knee |
| On drive | middle→leg | full | knee |
| Flick / glance | leg | full / good | shin–knee |
| Square cut | wide off | short | waist |
| Late cut | off / 5th stump | good / short | waist |
| Pull | middle→leg | short | chest |
| Hook | middle→leg | bouncer | shoulder+ |
| Sweep | middle→leg | full | ankle–shin |
| Leave | wide off | any | — |

---

## 3. Mismatch rules (no auto-correct)

Skill ceiling stays high: wrong platform or bat for the ball **degrades continuously**. Labels do not rewrite physics; physics exposes the error.

### 3.1 Graded outcomes

| Error class | Trigger (examples) | Outcome band |
|---|---|---|
| **Line miss** | `|e| > 1` after shift + reach | miss (through to keeper) |
| **Thin edge** | `edgeAbs < \|e\| ≤ halfW` | EDGE: low energy, carry ↑ with thinness → slip / keeper / gully |
| **Played on** | inside edge + stumps volume | bowled (new explicit path; today mostly "edge" + luck) |
| **Timing miss** | `|err| > missWindow` | bat not there |
| **Mistimed middle** | sweet low, still on face | soft exit, fieldable |
| **Top edge** | horiz + contact above sweet, or front foot vs short | steep launch → fine leg / third / sky |
| **Leading edge** | closed face / early, or across-the-line front foot | pop to cover / midwicket |
| **LBW risk** | no bat contact, pad, pitching in line, hitting | LBW / umpire's call (`config.lbw`) |
| **Stumped** | spin, weight past crease (`outCreaseHx`), keeper gather | stumped |
| **Body quality** | `hipQuality` mismatch | −exit speed up to 25% (existing) |
| **Late re-aim tax** | Flick `adj × late` | deterministic scatter on `e` and `c` (existing) |
| **Open too late / too much** | high `|open|` + huge `adj` | stack scatter; late cut becomes nick if line wrong |
| **Front foot vs bouncer** | `hx` high, ball z > vert.hi | miss / glove / pop |
| **Back foot vs yorker** | `hx` low, ball very full | dig out / jam / bowled |

### 3.2 Realism grading (design targets)

- Small errors → soft hands / check / single fielded.
- Medium → mistimed, in-field catchable, or thick edge dying short.
- Large → nick to cordon, top edge, LBW, bowled.
- **Never** snap a wrong drag onto the "correct" shot. If Scout is forward and the player drag-cuts, they get a front-foot cut attempt with top-edge physics — not an auto back-foot square cut.

### 3.3 Soft-hands & dead bat

`speed ≈ 0` or down-flick at release (future Classic modifier): high damping, kill edge carry. Defence cells should prefer this.

---

## 4. Mapping into the existing sim

### 4.1 What already drives outcomes (keep)

| Outcome | Source today |
|---|---|
| Contact plane distance | `planeDist(C, hx)` ← `contactFront/Mid/Back` |
| Front vs back foot | `b.foot` from `hx ≥ 0` |
| Horizontal bat gate | `hx ≤ horizMaxHx` + `aimDeg ≥ minAngleDeg + hx×penalty` |
| Face azimuth / elev | `faceDir(C, sw, err, horiz, c, sweetC, z)` |
| Timing → bat speed | Gaussian `timingSigmaPace/Spin`, `missWindow` |
| Edge | `edgeAbs` (7 cm) vs lateral `e` |
| Body quality | `hipQuality` × weight mismatch |
| Flick scatter | `flickCtl` × `adj` × `late` |
| Shot **label** (debug/UI) | coarse string in `tryContact` ~L151; richer in `anim.classify` |

### 4.2 What must change (when implementing — not now)

1. **`open` channel** — derive + log quantized `open` on `hips` events (or a sibling event) for replay/server.
2. **Richer `classify` / label** — replace speed/aim/hx tree with the grid in §2; still pure function of `(hx, open, ax, ay, speed, loft, behind, contactZ, hipEarly)`.
3. **Defence direction** — tiny-back vs short-fwd must map to different `ax,ay` conventions:
   - **Forward block:** small drag **toward keeper** (back) with front foot → dead-bat face, low speed (Nelson's example 1). Today "drag back" may feel like aiming behind; define screen mapping so "small drag back" = short backlift / soft face, not a reverse hit.
   - **Back high defence:** short drag **toward bowler** with weight back → high soft bat (example 2).
4. **Late cut cell** — require `BF-open` + `short-behind-off` (or across-off with high `behind`). Today `latecut` is only `horiz && aimDeg > 112`. Keep that as the bat half; add open requirement so early-open + behind ≠ automatic late cut without the hip flick.
5. **Sweep / reverse / ramp** — not in sim labels yet; add modifier bits on swing event (or detect arc in `flickSteer` history).
6. **Played-on** — if inside-edge exit intersects stumps, `how: 'played on'`.
7. **Animation** — `anim.js` already has families `fdef, bdef, bpunch, straight, cover, ondrive, flick, cut, latecut, pull, hook, leave`. Add sweep/reverse/ramp poses later; blend with `open` (see §5).

### 4.3 Deterministic constraints

- All new channels quantized (`hips.quant` 0.02; `open` same).
- Scatter only via `hash01(seed, swingTick, salt)` — no `Math.random`.
- Grammar label **must not** alter physics fingerprint unless Nelson accepts a version bump; prefer label-only change first, then tune `edgeAbs` / sigmas in the parallel rules retune.
- Server re-sim: same event log ⇒ same `open`, same contact.

### 4.4 Drag semantics note (implementation footgun)

Screen drag → world via `dragToWorld` (camera-relative). Grammar docs use **cricket directions** (off / leg / behind / bowler). Shotlab and teaching UI must show both "screen arrow" and "field sector" so Nelson's "drag back" always means the same cricket thing across cameras.

---

## 5. Animation selection (blend, don't snap)

`anim.js` already lerps stance → trigger → backlift → contact → finish from a **family** key. Grammar upgrade:

1. **Family pick** = grid label at commit (`classifyGrammar(...)`).
2. **Pose blend weights** (continuous):
   - Foot plant: lerp front-foot keys ↔ back-foot keys by `smooth(hx)`.
   - Hip open: add `hipR.y` / chest yaw toward off proportional to `open` (cut/latecut poses already encode open; scale them).
   - Stride: `contactPose` already plants front foot beside contact; scale plant distance by `stride`.
   - Backlift height: scale TOP bat key lift by `speed` (defence uses low ARC already).
   - Bat path: existing swing-arc about handle; twist preview from Flick `adj` during the window (gold trail).
3. **Defence soft hands:** keep decelerate-to-zero at contact for `fdef`/`bdef` (`DEF` branch).
4. **Late cut:** prefer `latecut` pose when `open` high and `behind` high; otherwise `cut`. Don't play `latecut` finish if physics was a nick — reaction layer can flinch.
5. **Mismatch:** still play the *attempted* family (so a front-foot cut looks like a front-foot cut) even when physics top-edges — authenticity for cricket fans.

---

## 6. Diagram + questions for Nelson

### 6.1 Grid (mermaid)

```mermaid
flowchart LR
  subgraph PLATFORM["Platform at release"]
    FF["Front foot<br/>hx ≥ 0"]
    BF["Back foot<br/>hx < 0"]
    OP["open −1…+1<br/>closed ← → open"]
  end

  subgraph BAT["Bat at commit (Flick)"]
    TB["tiny-back<br/>speed≪ · aim back"]
    SF["short-fwd<br/>speed≪ · aim bowler"]
    LS["long-straight / off / leg"]
    BH["behind-square off"]
    AX["across horiz"]
  end

  FF --> TB
  FF --> SF
  FF --> LS
  BF --> SF
  BF --> BH
  BF --> AX
  OP -.-> BH

  TB -->|"FF + tiny-back"| FDEF["★ forward defence"]
  SF -->|"BF + short-fwd"| BDEF["★ back-foot high defence"]
  BH -->|"BF-open + behind-off"| LCUT["★ late cut"]
  LS --> DRV["drives / punch"]
  AX --> PH["pull / cut / hook"]
```

Interactive matrix: open `prototype/shotlab.html`.

### 6.2 Design questions (answered — see 6.3)

1. **Open = which way on the keys?** In the behind-batter view, Scout's left = off. Should a late hip flick **left** (keyboard A / screen-left) open the body for the late cut, or did you mean cricket-left = off = **D** in today's code? (Grammar currently assumes open = toward off = +hz velocity.)
2. **"Small drag back" for the forward block** — confirm you mean a short mouse move **toward the bottom of the screen / keeper** (short backlift, dead bat), not aiming a shot to fine leg. OK to teach that as "cushion" rather than "hit behind"?
3. **Sweep / reverse / ramp in MVP?** Include in the grammar now (spin venues) or ship pace grid first and add arcs in a second pass?
4. **Should `open` also nudge crease line**, or stay a pure rotation so you can open while staying middle-stump? (Recommendation: pure rotation + separate `hz` line.)
5. **Auto leave:** if the ball is wide and there is no drag, always leave — or require an explicit Space / lift-hands gesture so a panic dab is still possible?

---

## 6.3 Decisions (v16, Nelson t57u) — implemented

| # | Decision | Implementation |
|---|---|---|
| 1 | **Cuts:** direction from the mouse drag; hip held at contact picks the type. **A (left hip) = back cut** — rocking back; dragged behind square (> 105°) = **late cut**. **D (right hip) = forward cut**, stepping into it. | `sim.grammar()` → `cut` / `latecut` / `fcut`. Back cut forces a horizontal bat regardless of weight (rocking back), forward cut gets a horizontal bat with front weight and a lower contact zone (fuller ball). No hip = legacy square cut (unchanged). `open` is now −1 = A, +1 = D (old §1.3 assumption reversed and replaced). Shotlab presets: late cut, back cut, forward cut. |
| 2 | **Blocks must be reliable** and distinct from attacking shots. | `speed < 0.3` + front weight + drag **back** (≥110° toward keeper) = forward block; back weight + short drag toward bowler (≤55°) = back-foot defence; any `speed < 0.12` = dead bat. Defence bypasses the swing-timing gaussian: the bat is *placed* 0.16 s after release and held, so any release ≥0.1 s before the ball works; effective face ±24 cm (bat + pad line), auto-lines ±12 cm toward the ball, edge only past 10 cm, ball is pushed down dead (≤ ~4 m/s). Tests: 100% / 98% bat-on-ball with sloppy timing (0.12–0.55 s) and ±8 cm line, 0% out. Short ball on the front foot still beats you (no auto-correct). |
| 2b | **Leave** for straight and wide balls. | New `leave` event: bat lifted / shouldered arms, commits (no swing after). Wide = safe; straight = can be bowled or LBW (`result.leaving`). Tests: 32/32 wide safe, 258/283 straight ones out. |
| 3 | **Pace shots only** for now. | Sweep / reverse / ramp removed from scope; no sim labels added. |
| 4 | **WASD at contact = late hip twist + weight, not a step.** A late flick in the run-up may shift guard. | `main.js hipTick`: during the run-up A/D move the crease line (as before). From ball release A/D no longer move the feet: they drive `open` (rate 9/s, decays 6/s on release) and the line freezes. W/S stay weight. `open` is quantised (0.02) and logged on `hips` events → replays/server identical. Anim: hips/chest twist scaled by `open`, no stride change. |
| 5 | **Leave needs its own gesture.** | **Mouse: right-click (Space as keyboard alt). Touch: two-finger tap.** Why: (a) zero-length, so it can never be confused with a drag/flick (every drag direction is already a shot); (b) right-click is free in-game and reachable without moving the hand from the mouse while the left hand holds WASD; (c) Space is the natural "do nothing" key and already "next ball" between deliveries, so one key; (d) on Android one thumb is on the hip pad and the other drags, so a second-finger tap anywhere is the only gesture that doesn't steal either thumb's job, and it's fast enough for a late leave. Leave is a commitment, like a swing — you can't leave then swing. |
| 6 | **Bowled = clattered stumps.** | Presentation only (`src/stumps.js`): sim already finished, reads `result.impact`. Pre-impact the real-time clock eases to 0.2× as the ball homes in on the stumps (sim ticks unchanged), then hit-stop: 0.3× for 80 ms, near-freeze (0.03×) to 0.6 s, smooth ramp to 1× by 1.35 s. Struck stump gets a rigid-body impulse at the hit height (cartwheels out), neighbours get delayed knock-on impulses, bails fly with seeded spin, ball deflects. 5 bodies, ground contact with restitution/friction, no per-frame allocation in the hot loop. Audio `clatter()`: hard transient + stump knock + two bail ticks; groan lands after the pause. Fielders/bowler/cast also run on the slowed clock. |

**Fingerprint:** physics retune (defence, cuts, bats) → explicit bump. v14 `a45afeb1…` → **v16 `c44faf5f6dba83f78b5fc5146a3c4ab4`**.

**Bats (v16):** `config.bats` — Hopaburra Kahuna Carrot (sweet ×1.12, pick-up ×1.03, power ×0.97), Grey-Nibbles Scoop Hop (×1.0, ×0.94, ×0.96), MRB Burrow Force (×0.9, ×1.04, ×1.06). Pick-up scales swing duration, sweet scales sweet-spot sigma, power scales bat speed. Persisted in `ss_bat`; `?bat=` URL override.

## 7. Acceptance checks (when implementing)

- [ ] Nelson's three examples produce the ★ labels in shotlab and in-game debug.
- [ ] Late cut without open labels as square cut or thick edge attempt, not late cut.
- [ ] Forward defence does not generate drive power (`speed` low, soft COR).
- [ ] Wrong length (front vs bouncer, back vs yorker) punishes via existing height zones + new mismatch table — no auto foot swap.
- [ ] `node test.js` fingerprint policy: label-only change = fingerprint unchanged; physics retune = explicit bump + QA_LOG note.
- [ ] Replays with logged `open` re-sim identical on server.

---

## 8. Files

| Path | Role |
|---|---|
| `/workspace/scout-smash/SHOT_GRAMMAR.md` | This design |
| `/workspace/scout-smash/prototype/shotlab.html` | Interactive feel prototype (no `sim.js` changes) |

---

## 6.4 v18 core physics (2026-10-16) — implemented

Test matrix: `prototype/qa_core.js` (31 grammar cells × line/length/timing with direction/height/outcome expectations, plus a 1,300-play sanity sweep). Wired into `node test.js`. Result: **31/31 pass, 0 invalid**. Full dump: `prototype/QA_CORE.json`.

| Change | Rule |
|---|---|
| **Timing sign bug fixed** | `faceDir` skew was reversed (bat early sent the ball off side). Now early = face closed = leg side; late = face open = off side / finer. `debug.timingErrMs` is now **+ = late** (the HUD was labelling late swings "EARLY"). Skew 480°/s (≈15° per 30 ms). |
| **Sweet spot** | Hands adjust height within a band (front 0.30 m, back 0.35, horizontal 0.30) around the zone's natural sweet height, so a perfectly timed shot at a normal height is middled. Band shrinks with pace above 30 m/s (half at 42 m/s). |
| **Front-foot cross-bat** | Pull/cut aimed ≥75° with weight forward is played horizontally but **cramped**: the arc sits 0.55 m low → TOP EDGE (32–62° launch, ~20 m/s, finer than aimed). |
| **Top edge (any horizontal bat)** | Ball above the hands' band → top edge. |
| **Jammed / played on** | Back-foot vertical bat to a ball below 0.30 m → bottom/inside edge into the ground; any edge whose path reaches the stumps = `BOWLED (played on)`. |
| **Across the line** | Vertical bat aimed >45° from the ball's natural direction (≈220°/m of line) narrows the middle (edge zone −35%), loses up to 45% of the sweet factor and drags the aim back up to 25°. |
| **Incoming ball** | 8% of the ball's tangential pace carries through off the face (glances and cuts run finer, mistimed drives squarer). |
| **Bats are physical** | mass, balance point, sweet-spot height and size, edge thickness, COR → pick-up ∝ √I (swing time + late-flick scatter), bat speed ∝ I^-0.12, effective mass at the strike point, exit transfer, sweet height on the blade (±4.5 cm), edge zone (±0.9 cm). |
| **Forward cut pose** | `fcut` family in `anim.js` (front foot across to the line, horizontal bat, follow-through). |
| **Anim = sim** | `Sim.contactGeom()` gives plane, zone, strike point and face; `liveInput` and the pose viewer use it. Δ face 0.00° on all 13 families (`shots/core/contact_sheet_front.png`). |

Fingerprint: v16 `c44faf5f…` → **v18 `5f9f6f462efb8b2cf09da5cec3f0d5a6`** (deliberate).

## §6.5 v19 — real collision decides the exit (bat2 pass, 2026-10-16)
- The swing now sets only: bat path (aim azimuth + lift), face normal (aim + timing skew + across-the-line drag), bat speed (drag × timing × body quality × bat MOI) and timing.
- `sim.collide()`: impulse at the impact point. n = face normal incl. **dome/edge curvature** (asin(eX/0.3 m)); Vb = bat velocity at the impact radius (ω×r about the hands, toe = longer lever); e = bat COR × along-blade falloff (gaussian, 0.17 m × sweet size) × across-blade loss; Meff = rotational mass at that radius combined with roll about the spine (Iroll 0.0016). Incoming ball velocity (and spinner turn as a small tangential kick) enters directly. Edges, top edges and jams keep their v18 branches.
- **Tier assists** (`config.assist`, `sim.assistOf`): level 1 Beginner, 0.6 Intermediate, 0.25 Advanced, 0.05 Elite, default 0.5 (lab bowler). Level scales: face correction toward intent (≤50%; never undoes across-the-line), middle size (+80%), timing window (+40%). Deterministic. Shotlab: Assist slider, intent (blue dashed) vs actual arrow, collision readout.
- Tests: `qa_core.js` 31/31 at default **and** at assist 0; `qa_collide.js` (in test.js) – Newton checks, toe < middle, dome, assist monotonic, bats differ, determinism. At assist 1 one case (30 ms-late pull) lands at square rather than in front: by design.
