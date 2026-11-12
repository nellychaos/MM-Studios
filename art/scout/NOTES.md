# Scout hero model: build notes

MM Studios, 2026-10-21. The spec is `ART_BRIEF.md`. This file records what was built, what changed during the build and why, the open questions, and the bone mapping for Scout Sixes.

## 1. Result

| Check (brief section 16) | Target | Result |
|---|---|---|
| Front silhouette IoU against the official mark | 0.90 or more | **0.918** in the signature pose (`renders/silhouette_compare_front.png`); 0.945 in the bind pose. v1 was 0.937: the v2 elbow at mid-arm bends the idle arm a little higher |
| 60 px test | Two separate ears, reads as a rabbit, in front, three-quarter and side | Pass (`renders/silhouette_60px.png`). Side view is the weakest: the two ears separate only at the tips |
| LOD0 / LOD1 / LOD2 triangles | 8-15k / about 4k / about 1.5k | 11,584 / 4,112 / 1,480 body, plus 108 face and 248 racquet |
| Bones | about 40 | 38 (30 deform): v2 adds the two forearm twist bones |
| Weights | at most 4 per vertex, normalised, none empty | Pass (limit 4, normalise all; 0 vertices needed the fallback weights) |
| `scout.glb` size | under 1 MB | 759 KB with the rig, 11 morph targets, 8 clips, the racquet and the bat. LOD1 191 KB and LOD2 108 KB are mesh only: they share the clips in `scout.glb` (same skeleton) |
| Scale and facing | 1.64 m to the ear tips; +Z front in three.js | 1.635 m in the bind pose; faces +Z |
| Web | Loads in `viewer.html` with no console errors | Pass (tested in a browser: idle, forehand, every expression, every toggle) |

## 2. Files

| File | What it is |
|---|---|
| `scout.blend` | The source scene: the quad cage with a Subdivision modifier, the armature, the face decals with shape keys, the toon and outline materials, the racquet and bat props, the two clips (in NLA tracks), a key light and a camera. The LOD meshes are in the hidden `Export_LODs` collection |
| `scout_clips.glb` | The 8 clips on the skeleton, no mesh (for phones, with `scout_lod1.glb`) |
| `scout.glb`, `scout_lod1.glb`, `scout_lod2.glb` | glTF 2.0 exports. Meshes `Scout_Body`, `Scout_Face` (morph targets), `prop_racquet` and `prop_bat` (children of the `hand_R_prop` joint). Clips in `scout.glb`: `idle`, `ready`, `split_step`, `forehand`, `backhand`, `serve`, `bat_stance`, `cover_drive` |
| `RIGGING.md` | The rigging system: rabbit constraints, skeleton v2, motion engine, sport model, results, runtime layer |
| `runtime/scout_rig.js` | Runtime layer for the games (contact warp, eyes on the ball, ear and tail springs) |
| `scout_anims.json` | Clip metadata: frames, loop flags, contact frame and `contact_time` (glTF clock), the contact point, solver metrics, the morph target names, the socket convention |
| `scout_palette.png` | 256 px palette atlas (embedded in the glb as well) |
| `viewer.html` | three.js r170 viewer (pinned `three@0.170.0` from jsdelivr) with the toon look, rim light, inverted-hull outline, expressions, ear spring, clips, grounds and LODs |
| `scripts/` | The whole build is scripted. See section 3 |
| `renders/` | Review sheets (section 4) |
| `refs/` | The official silhouette and its row measurements |

## 3. How to rebuild and view

```
/Applications/Blender.app/Contents/MacOS/Blender -b --python ~/scout-games/art/scout/scripts/build_scout.py
/Applications/Blender.app/Contents/MacOS/Blender -b --python ~/scout-games/art/scout/scripts/render_sheets.py
```

- The build takes about 10 seconds. It writes `scout.blend`, the three glb files, the palette and `scout_anims.json`.
- The sheets take 5-30 minutes (each label is its own small render). `SHEETS=turnaround,expressions` renders a subset.
- `scripts/geo_test.py` is the fast loop for shape work: it builds the cage only and prints the front IoU.
- `scripts/inspect_glb.py file.glb` prints the meshes, morph targets, joints and clips of a glb.
- Every number lives in `scripts/scout_params.py`. Edits made by hand in `scout.blend` do not survive a rebuild.

Viewer: browsers block a page from loading a local file, so serve the folder.

```
cd ~/scout-games/art/scout && python3 -m http.server 8765
```

Then open `http://localhost:8765/viewer.html`. The page also offers a file picker if it is opened straight from disk.

## 4. Renders

| Sheet | Shows |
|---|---|
| `turnaround.png`, `turnaround_dark.png` | Front, three-quarter, side and back in the signature pose, on Snow Bunny and on Easter Brown |
| `hero_ready_dark.png`, `hero_ready_light.png` | A portrait in the tennis ready stance |
| `silhouette_compare_front.png` | Official mark, 3D front mask, and the overlay with the IoU |
| `silhouette_side_by_side.png` | The 2D mark and the 3D front render at the same scale on Easter Brown |
| `silhouette_60px.png` | Solid black at 60 px, front, three-quarter and side (true size in the top-left corner) |
| `expressions.png`, `expressions_128px.png` | Neutral, focused, happy, cheeky, surprised, dejected, blink, and brand mode with no face; then the six at a 128 px crop |
| `deform_forehand.png` | Six frames of the forehand clip |
| `deform_extremes.png`, `deform_closeups.png` | Serve trophy, deep crouch, run stride, full reach with a head turn; close-ups of the shoulder, elbow, hips and neck |
| `look_options.png` | Options A, B and C on Easter Brown, a clay court, a grass court and Snow Bunny |
| `topology.png` | The cage and the subdivided mesh as wireframes |
| `lods.png` | LOD0, LOD1, LOD2 |
| `prop_sockets.png` | The bat and the racquet on `hand_R_prop` |

## 5. The look and why

**Recommended: option B, two-band cel shading with a rim light and a burnt-orange outline.**

- The lit band is exactly Carrot Orange `#FF5408`. The shade band is a deeper orange (about `#D23F00`). The step is hard, so there is no gradient: Scout still reads as one flat colour block, the 2D mark seen in 3D.
- The rim light (`#FFB48A`) appears only on the shade side. On Easter Brown it separates Scout from the dark ground; on light grounds it is weaker.
- The outline is `#5A1D00`, the same tone Sixes already uses, not black ink. It reads as the edge of the colour block, not a drawn line.
- Why not A (flat): at forehand contact the arm and paw cross the belly. Flat orange on flat orange makes the arm disappear, and the swing is the most important thing to read in both games (`look_options.png`, top row). A clay court is close to Scout's orange, so flat Scout also melts into the court.
- Why not C (three bands and black ink): it is heavier and more "cartoon", and black ink is a second colour. The brand asks for one colour and no outlines; B breaks those rules less.
- In three.js: `MeshToonMaterial` with a 2-texel gradient (nearest filter), a key light at intensity PI so the lit band equals the palette colour, a rim term added in `onBeforeCompile`, and the outline as an inverted hull (a back-face clone pushed out along the bind-pose normals, so it follows skinning). `OutlineEffect` from three.js was tried first and rejected: it pushes the hull in clip space, so flat surfaces facing away from the camera (the soles) came forward and painted the feet brown.

## 6. What changed during the build, and why

| Step | Change | Why |
|---|---|---|
| Method | A quad cage generated from the measured silhouette (a 24-segment loft with 8x4 grid caps, 8-segment limb tubes bridged into holes, ear and foot lofts), subdivided once | Clean quads and edge loops exactly where the brief asks; the shape stays editable as numbers; every result is repeatable |
| Iteration 1 (IoU 0.915) | First cage | Ears too short; arms bowed out instead of running in a straight line to the paws; feet too small and too far in; the muzzle read as a beak in the side view |
| Iteration 2 (0.922) | Ears 11% longer and 6% wider; arms re-pathed; feet turned out to 36 degrees; muzzle softened | As above |
| Iteration 3 (0.946) | The shoulder hole moved down one ring and the torso narrowed under the arms | In the mark, the torso itself makes the sloped shoulder and the arm starts lower. Before this, the upper arm made a bump at the shoulder |
| Look 1 | The Solidify outline used "even thickness" | It made long spikes under the feet and at the armpits; turned off |
| Look 2 | The shade threshold went from 0.18 to 0.08; eyes 16% larger; the inner-ear tone made subtler (`#FF7E40`) and kept off the ear rims | The shade band covered too much of the belly; the eyes were too small for phones; the inner ear looked like a sticker |
| Ears | Turned out 30 degrees; in the signature pose Scout's right ear leans slightly forward and his left ear back | In the side view the two ears merged into one spike. The trade-off cost about 0.008 IoU in the front view |
| Idle arms | The idle clip drives the arms with small FK rotations instead of IK | The IK pulled the paws up and in, away from the hang of the mark (IoU went down to 0.913; back to 0.937 after the change) |
| Feet | Each foot became its own loft shell; the leg is now a short stub into the foot | The leg tube had to turn 90 degrees within 5 cm of the ground. It folded through itself and turned the feet inside out (found in the viewer, where the soles lit up as if they faced up) |
| Face | The decal offset now always points out of the face, and the head normals are refreshed before the projection | The BVH normals were stale, so the decals sat 1.6 mm inside the head. The thin catchlights disappeared completely |
| Viewer | The viewer restores the bind pose before each mixer update | The glTF exporter drops constant tracks, so in the forehand the ear bones had no track, and the additive ear pose built up frame after frame |

### v2 (2026-10-21): the sport rig

| Change | Why |
|---|---|
| Face and outline kept on | Nelson's decision |
| Elbow moved to mid-arm; forearm twist bones added | The elbow is the main lever of a stroke; pronation needs a twist bone or the wrist collapses |
| Motion engine and clip library (`scout_motion.py`, `scout_clips.py`) replace the hand-posed forehand | Sport-accurate order of movement (kinetic chain lead), foot roll, hips over the base of support, eyes on the ball, joint limits, baked ear and tail overlap, measurable results |
| Arm solver searches the elbow swivel, the face roll and (at contact) the shaft cone, and clamps to the joint limits; at contact it re-solves so the sweet spot stays on the ball | The v1 forehand bent the wrist 106 degrees. Now no frame of any clip goes past the wrist limits (70 flexion, 30 deviation, 85 twist) and every contact is within 0.6 cm of its ball |
| Socket rest is a handshake grip (shaft 95 degrees from the forearm) | The v1 socket pointed 35 degrees too far down, which made most tennis angles hard for the wrist |
| Shape keys start at 0 | Blender 5 starts a new shape key at 1.0, so every expression was on at once in the glb defaults (the viewer had hidden this) |
| LOD1 and LOD2 ship without clips | They share the clips in `scout.glb`; the files went from 265 and 182 KB to 191 and 108 KB |
| Runtime protocol: snapshot and restore the mixer output; `contact_time` on the glTF clock | Both found by measuring in the browser; see `RIGGING.md` section 6 |

### v2.1 (2026-10-21): re-authored keys, smooth swings, no belt

| Change | Why |
|---|---|
| Thigh weights fade in smoothly below 0.38 m and stay weak on the front of the belly | A hard weight edge at 0.36 m showed as a belt across the belly whenever the knees bent (`renders/belt_fix_before_after.png`). A small fold remains on the forehand's deepest right-leg load |
| The baker solves only key poses; the arm joints are interpolated between them; the body is solved every frame | The bat in the stance and the cover drive and the racquet in the strokes twitched: per-frame solves near the wrist limits picked different arm configurations on neighbouring frames (bat stance spike 13.9 to 0.40 cm per frame squared) |
| Continuity between key solves, keep-side twist clamp, continuous wrist clamp on interpolated frames | No flips from +85 to -85 degrees of forearm twist; every frame inside the limits |
| Racquet and bat orientation is one rotation track | Separate shaft and face vectors passed near zero between keys far apart, and the racquet swung |
| Re-authored keys: bat stance hands at 0.73 m (the bat went through the ground), back feet dragged in (backhand, cover drive), the left paw's `two` blend keyed off through the serve and forehand, every remaining clamped key and every contact key projected onto the pose the solver reached (`scripts/scout_clips_tuned.json`) | Keys now ask at most 8 degrees beyond the wrist limits (v2: 59); no foot error; the serve's left paw no longer drifts toward the racquet |
| Runtime: spring drive low-pass filtered, springs reset on a clip change | Uneven browser frame rates made finite-difference accelerations noisy |

### v3 (2026-10-21): shape pass from the game session and Nelson

| Change | Why |
|---|---|
| Softer pear: less seat and belly bulge, fuller upper back and chest, the neck filled at the back and under the chin, cheek puffs halved | In the game's Follow camera (behind and above) the body read as an upside-down light bulb with a waist ridge, the head as a ball on a thin neck, and the chin cast a dark band across the chest. The front neck waist stays because the official mark has it (front IoU 0.944 in the bind pose) |
| Arm 2 cm longer (elbow and wrist lower), paws smaller (paw radius 6.0 to 5.4 cm) | At game distance the racquet arm read as a stub with big paws |
| New `scout_clips.glb` (348 KB): the skeleton and the 8 clips, no mesh, material or morph target | Phones load `scout_lod1.glb` plus this file instead of the 782 KB `scout.glb`. All 38 animated bones bind by name to the LOD skeleton |
| `scripts/compare_versions.py` and `renders/shape_pass_before_after.png` | Front and side silhouettes and the Follow view, before and after |

### v4 (2026-10-21): balance, shoulders, creases

| Change | Why |
|---|---|
| Bottom narrower and shallower (belly half-width 0.293 to 0.276 m, seat depth 0.232 to 0.214 m), mid torso back toward v2, a slightly wider arm root, the tail moved onto the seat | Nelson: v3 read as an hourglass with no shoulder, too bottom-heavy, and had lost the upright balance of the original. v4 keeps v3's fuller neck and smaller cheeks (`renders/shape_pass_v21_v3_v4.png`) |
| Outline width map: vertex group `outline_w` in Blender (Solidify thickness), float attribute `_OUTLINE` (0..1) in the glb | Inside creases (armpits, between the legs, ear roots) one part's inverted hull showed through the gap as a sliver. Only surfaces that face each other across a crease lose the line, so silhouettes and joints keep it |
| The same map switches the rim light off inside creases (colour attribute `crease` in Blender, `_OUTLINE` in the viewer) | The last armpit sliver was the rim light catching the grazing surfaces in the crease |
| Hip and thigh weights Laplacian-smoothed over the lower body | The fold on the forehand's deep right-leg load (`renders/armpit_fold_v3_v4.png`) |

### v4.1 (2026-10-21): four new tennis clips

| Change | Why |
|---|---|
| New clips `backhand_slice` (40 frames, contact frame 23, `contact_time` 0.76667), `volley_fh` and `volley_bh` (24 frames, contact frame 13, `contact_time` 0.43333), `smash` (46 frames, contact frame 27, `contact_time` 0.9) | Nelson asked for the slice, the volleys and the smash. The sport model is in RIGGING.md section 4; the strips are `renders/clip_<name>.png` |
| The volleys use a new net ready base (`NET_READY`): lower, with the racquet head up | A volley has no backswing; the punch starts from a different ready position than the baseline strokes |
| Keys re-authored with `WRITE=1 key_report.py` before the final bake | Every frame stays inside the wrist limits; no key asks more than 1 degree beyond them in the new clips |
| `scout.glb`, `scout_clips.glb` and `scout_anims.json` regenerated with 12 clips (idle plus 11) | The game loads the new clips by name; `contact_time` is in `scout_anims.json` |

### v4.2 (2026-10-21): batting strokes for Sixes, batch 1

| Change | Why |
|---|---|
| 13 batting clips named with the Sixes sim's stroke names: `fdef`, `bdef`, `straight`, `ondrive`, `flick`, `glance`, `cut`, `latecut`, `pull`, `hook`, `bpunch`, `slog`, `leave` | The Sixes rebuild asked for them in priority order (batting first). The sport model is in RIGGING.md section 4; the strips are `renders/clip_<name>.png` |
| `events` in `scout_anims.json`: named frames that are not a contact (`leave` has `events.ball_passes`) | The leave has no contact, but the game still needs a sync point. The bowler's release frame will use the same field |
| The defences turn the bat over a flatter mid-backswing key | The first bake turned the bat from straight up to straight down in 4 frames: a twitch on a stroke that should look calm |
| `scout.glb` and `scout_clips.glb` now carry 25 clips (idle plus 24) | The clips file is now about 1 MB. A cricket-only and a tennis-only clips file would halve it for each game, if load size matters |

### v4.3 (2026-10-21): running, and hand targets in the runtime

| Change | Why |
|---|---|
| `run`, `sprint`, `run_bat`, `run_turn`, `run_dive` | Sixes batch 2 (running between the wickets), and a generic run for Smash and the Sixes fielders. RIGGING.md section 4 has the gait model |
| `speed` and `root_yaw_deg` in the sidecar | The game scales the cycle's playback rate to the sim speed, and turns the root by the clip's own yaw |
| Clips with an empty paw (`prop` = `none`) | The viewer hides both props for them |
| Event paw positions and `handTargets` / `warpHand()` in `runtime/scout_rig.js` | The Sixes fielders and the bowler need the paw on the sim's ball at a named event, as the bat warp does at contact |

### v4.4 (2026-10-21): bowler and fielding cast for Sixes

| Change | Why |
|---|---|
| `bowl_pace`, `bowl_spin` with the Sixes phase events (gather, coil, plant, release, follow, settle) | The Sixes bowler timeline, now on the shared rig. RIGGING.md section 4 |
| 27 cast clips: fielders (ready, walk, pickup throw, five catches, dives both ways with and without the hug, slide, fumble, drop, reactions), keeper (two crouches, take), umpire (stand, four signals), non-striker (backing up, walk with the bat) | Nelson: every Sixes character uses the new rig and clips. Event times follow FIELD_ANIM.md |
| `pickup_throw` starts 0.1 s before the reach | The Sixes pose code runs the throw at 0.1 s + THROW_T, so the release lands at 0.83 s as in the game |
| `scripts/export_split.py`: `scout_clips_tennis.glb` and `scout_clips_cricket.glb` | 59 clips make the all-clips file 2.3 MB; the tennis file is 0.52 MB (13 clips) and the cricket file 1.96 MB (50 clips) |
| Known limits | Scout's short arms keep the high catch near head height (the bowler's release height is solved by the leap in v4.6). The side dive reads as a dark shape from a low, close camera, because the head turns away; it reads from the broadcast camera |

### v4.5 (2026-10-21): raised-bat celebration, slide miss and dive drop

| Change | Why |
|---|---|
| `celebrate_bat` (events raise, wave, lower; happy face), `slide_miss` (events slide, miss, getUp, groan), `dive_drop_L` and `dive_drop_R` (events contact, nearMiss, land, getUp, recover, groan) | Nelson asked for the raised-bat celebration (Sixes item 5), the slide miss (Sixes slideMiss) and the dive drop (Sixes diveDrop). 63 clips in total |

### v4.6 (2026-10-22): the bowler leaps

| Change | Why |
|---|---|
| `bowl_pace` and `bowl_spin` re-authored as a leap: load on the back foot, spring, release at the top with the arm straight over the top, land on the front foot | At the shared 1.45x scale the release paw now reaches 2.10 m (pace) and 1.99 m (spin), the sim's release heights, so Sixes can draw the bowler at 1.45x like the rest of the cast instead of 1.18x. The flight times follow real physics at 1.45x |
| Events: `takeoff` added; `plant` is now the front-foot landing after release | The release time (1.3333 s) is unchanged |
| A `games` list on a clip; `run_turn`, `dive_L`, `dive_R`, `slide`, `celebrate`, `dejected` and `groan` list both games | Smash plays these too, so `export_split.py` puts them in `scout_clips_tennis.glb` as well |
| `scout_lod0.glb`: the full mesh, no clips | Desktop Smash loads the full mesh plus the tennis clip file instead of `scout.glb` with every clip |

### v4.7 (2026-10-22): low groundstrokes and side shuffles for Smash

| Change | Why |
|---|---|
| `forehand_low` and `backhand_low` (contact at 0.32 m and 0.33 m) | The mechanics bench: balls below 0.5 m drawn were out of the warp's reach from the 0.70 m contact of the normal strokes |
| `shuffle_L` and `shuffle_R` (speed 0.762, measured on the baked feet) | Most tennis movement is sideways; walk and run turn the body, so the ready position and short steps slid |
| The speed values were checked again | The bench's first probe counted flight frames; gated on the foot being on the ground, it matches the stored `speed` values |

### v4.8 (2026-10-23): batter calls and reactions, between-ball moves, tennis walk-backs

| Change | Why |
|---|---|
| `call_no`, `run_slide_bat` | Running between the wickets (the mechanics bench, Nelson's asks of 2026-10-23) |
| `bowled_react`, `caught_react`, `adjust_gloves`, `wipe_brow`, `tap_pads`, `take_guard`, `watch_through` | Batter reactions and between-ball micro moves that chain through the bat-carry stand or the batting stance |
| `walkback_shake`, `walkback_strings`, `walkback_fist`, `walkback_shrug`, `walkback_bounce` | Varied, not dejected, tennis walk-backs after a point; in-place walks with `speed` |
| `overlay()` in scout_clips.py | Blends an upper-body gesture into a walk over a time window, so the legs keep walking |
| Limit | A bat tucked under the arm is past the wrist range: `bowled_react` drops the bat to the carry instead |

### v4.9 (2026-10-23): stride and brisk walk

| Change | Why |
|---|---|
| `stride` (speed 2.10) and `walk_brisk` (speed 1.00), in phase with the other cycles, in both game files | Nelson: the Sixes fielding looked sped up. Between the jog (0.92) and the bound (3.41) the jog played at up to 1.9 times its rate. The mechanics bench switches gait at walk below 1.1, stride 1.1 to 3.8, sprint above 3.8 m/s drawn |

### v5.0 (2026-10-24): volume from behind, steady hips, tennis gaits, batting stance

| Change | Why |
|---|---|
| Skin weights: a bug in `weight_body` left some bone-heat weights in place (removing from `v.groups` while iterating it shifts the array). About 70 waist and belly vertices kept arm and thigh weights (weight sums up to 1.67) | Nelson: from behind, the ready stance looked "like a wrung out sock with an hourglass waist" after the plump stand. With the arms forward the arm bones pulled the waist forward and in. Fixed, plus a cap on the shoulder and upper-arm share of the upper chest and back. `renders/back_views_before_after.png` (idle, ready, split step, forehand from behind at the Follow and Broadcast cameras) |
| The gait generator holds the hips steady against the root; the weight share is smooth; the shuffles hold the middle | The hips slid about 0.2 m and snapped back once per step (the "jerk" Nelson saw, measured by the mechanics bench). Now 0.000 fore and aft on every cycle |
| `backpedal`, `run_carry`, `sprint_carry` | Nelson: the racquet wagged with every step, and Scout should step backwards rather than turn and run |
| The batting stance holds the paws and the bat out in front of the belly (`bat_stance`, `take_guard`, `watch_through`): the bat is clear of the body on every frame (`renders/stance_before_after.png`) | Nelson (Sixes live play): "the model is broken at the 'at bat' position, with shoulders and bat handle up inside the body" |
| The strokes keep their authored paws (`STROKE_STANCE`, the old stance) | Moving every stroke key out with the stance, and the automatic key moves of `scripts/clear_keys.py`, made the swings jerk (bat-head peaks up to 148 against about 40). The game cross-fades from bat_stance into a stroke. Open follow-up: in the strokes the bat still passes through the body on 11 to 35 frames, mostly the backlift (the handle into Scout's head, which fills 0.85-1.28 m and leans over the hands) and the finish. That needs a hand-authored, Scout-specific backlift path per stroke; `scripts/clearance.py` lists the frames |
| New tools: `scripts/back_views.py`, `scripts/gait_probe.py`, `scripts/clearance.py`, `scripts/clear_keys.py` (an automatic key mover, kept for the stroke follow-up; its output was not used) | Repeatable checks for the next round |

### v5.1 (2026-10-24): Scout-shaped cover drive and straight drive

| Change | Why |
|---|---|
| `cover_drive` and `straight` start from the new stance; the paws stay out in front of the belly through the backlift; the raised bat leans out over the off side; the top of the backlift has no bat key (the angle there is out of the wrist's reach, and the projection flipped it); the finish stays high in front, out to the off side | Sixes flagged these two: the bat passed through the body. Bat inside the body: cover drive 5 of 40 frames (was 24), straight 10 of 40 (was 22). Bat-head peaks 35 and 35 (were 37 and 40) |
| `clearance.py` tests from 0.12 m below the grip | Scout's own right paw wraps the handle to about 0.09 m below the socket; points closer in read as inside the body |
| What is left | The first frames of the lift (frames 7-11, about 0.13 s) and, in the straight drive, the contact: with two paws on the handle, Scout's short arms and wrist range put the paws near the belly when the bat is upright, so the bat brushes the front leg and belly. The other strokes and `call_no` are not yet redone |

### v5.2 (2026-10-25): an angled batting stance

| Change | Why |
|---|---|
| `STANCE`: the paws 0.10 m lower and 0.09 m further out (grip (-0.40, -0.04, 0.62)); the arms reach down and forward and the handle carries on their line; the bat leans 40 degrees, the toe grounded out past the back foot on the off side. `bat_stance` taps and the `take_guard` scrape move with it. `renders/stance_angled_before_after.png` (top: before; bowler, off side, above, keeper) | Nelson: "he has his arms straight and the bat upright. In reality the arms and the handle are more in line and angled." Before, the paws were at shoulder height (0.72 m) and the toe was 6 cm under the ground |
| The grip on the handle is unchanged | The left paw at the top of the handle is right for cricket. The handle is 36% of the bat, as on a real bat (0.32 of 0.885 m). The bat itself is long for Scout: 0.885 m against a crouched shoulder height of 0.73 m (a real batter: 0.86 m against about 1.4 m). With the toe grounded, a long bat needs a steep lean, so the toe sits about 0.5 m out in front of his toes |
| `cover_drive` and `straight`: the trigger is 2 frames earlier, and a pick-up key (`BACKLIFT_MID`, the old upright stance) comes before the backlift | Straight from the angled stance, the arm joints turned the other way and the bat head swung round behind Scout's back (bat-head peaks 163). Now 36 and 41 (were 35 and 39). Bat inside the body: cover 4 of 40 frames, straight 10 of 40 (unchanged) |
| `take_guard`: a grip-only key at frame 10 | The bat brushed the body at frame 8 on the way into the new stance. Now clear on every frame |
| Option, not done: a shorter bat | A bat about 15% shorter (0.75 m, a junior size for Scout's height) would let the toe rest beside the back foot with less lean. It is the shared kit bat (`smash/kit3d.js` `buildBat`, owned by the Sixes and kit work) and moves every batting contact point, so it needs Nelson's call |

### v5.3 (2026-10-26): the real guard and a junior bat

| Change | Why |
|---|---|
| `STANCE`: the bat toe rests on the ground beside the toes of the back foot, just outside them (toe (-0.30, 0.18)); both paws together at the top of the handle by the front thigh (grip (-0.27, -0.08, 0.48), at hip height); the arms hang close to the body; the handle leans 29 degrees toward the bowler. `bat_stance` taps and the `take_guard` scrape move with it. `renders/stance_guard_before_after.png` (side, bowler's view, Sixes game camera; top: v5.2) | Nelson, Sixes live play: "The crease stance is still wrong with the arms and bat too far away from the body, rather than the toe of the bat on the toes, as is realistic." |
| The bat is scaled 0.68 about the grip (`scout_params.BAT_SCALE`): 0.60 m long, 0.54 m below the paws; the sweet spot moves to 0.34 m (`SWEET`). The left paw sits 0.065 m up the handle in the batting stance (was 0.09; the handle top is at 0.061 m) | With the adult bat (0.885 m, 0.795 m below the paws) a toe by the back foot puts the paws at shoulder height. Scout's crouched shoulders are at 0.73 m and his hip at 0.31 m. Every batting clip's contact point moves in toward the paws; `scout_anims.json` carries the new points |
| The face is open toward cover, 70 degrees off the bowler line; the stance solves the face to 10 degrees (`ftol`) | A face square to the bowler is beyond Scout's right wrist with the toe grounded: the solver then lifts the toe 7-13 cm. With a loose face tolerance, `take_guard` ended on another elbow turn than `bat_stance` (a pop when the game changes clip). `STROKE_STANCE` and the drives' pick-up key return to the default tolerance, so the other strokes are unchanged |
| Checks | Bat inside the body: `bat_stance`, `take_guard`, `watch_through` 0 frames; cover drive 4 of 40, straight 9 of 40 (as before). The toe is on the ground on every frame of `watch_through` and of `bat_stance` except the taps |
| For the games | The Sixes kit bat (`smash/kit3d.js` `buildBat`) must use the same 0.68 scale about the grip (and `sweetY` times 0.68), or the toe goes 0.21 m into the ground (Scout scale). `art/kit/KIT.md` section 6 gives the old socket-frame sizes |

### v5.4 (2026-10-29): strokes out of the body

| Change | Why |
|---|---|
| `scripts/stroke_check.py` (with `scripts/body_probe.py`): every frame of every clip with a bat or racquet, on the body as the games skin it. Paws: the Sixes stance check's torso model (the heads of handR, handL and hand_R_prop against the hips-spine-chest-neck vertices). Prop: points along the bat or racquet from 0.12 m past the grip to the tip against the whole body; a point inside a paw is the grip. Writes `renders/stroke_check.json` | The Sixes stance check found a paw or the bat inside Scout in `cover_drive`, `straight`, `cut` and `call_no`, on every ball. A full measure found 888 bad frames in 51 clips (527 in the 27 strokes) |
| `art/scout/stroke_check_test.js` in `npm test`: it reads the check result and fails on a stale result, an unchecked stroke, and any bad frame not in `stroke_check_allow.json`. A listed frame that is clean now also fails, so the list only shrinks | A ratchet: 163 frames in 20 strokes are still to fix (below) |
| Every batting stroke starts and ends in the guard (`STANCE`): the trigger at frame 2, the pick-up (`BACKLIFT_MID`, now out in front: grip (-0.38, 0.0, 0.66)) at 5. `STROKE_STANCE` (the old close-in pose, its grip 0.16 m inside the chest) is gone. `NET_READY` grip 4 cm further out | Frames 6-7 of almost every batting stroke had the grip socket inside the chest; the pick-up passed the bat through the hips |
| `scripts/fix_strokes.py`: bakes, measures, and moves the nearest key out (the grip away from the spine, the bat toward the nearest surface, the chest bend less over the paws), or adds a key from the baked pose; a key every 5 frames on a long run; the guard and pick-up keys stay; a pass that makes the bat head more than 1.5 times (or 25 cm per frame squared) jerkier than the stroke was is undone. Results in `scout_clips_tuned.json` | The strokes: 527 bad frames -> 163. Clear: `cut`, `call_no`, `slog`, `smash`, `forehand_low` and the guard clips. Before and after strips: `renders/strokes/<clip>.png` |
| What is left (163 frames) | Mostly at contact and in the defences: Scout's arms are short and his body is a pear, so with two paws low on the bat the wrists sink into the belly (`bdef` 23, `fdef` 24, `backhand` 16, `glance` 14, `latecut` 13, `backhand_slice` 12, `hook` 10). The fixer stops there: the paws are at full reach and the chest bend is at its floor. These need hand re-authoring per stroke (hands further ahead of the body at contact, a more upright trunk). The other 24 prop clips (runs, reactions, walk-backs) are measured too (361 frames) but not yet in the test |

### v5.5 (2026-10-30): strokes for Scout's shape, round 2

| Change | Why |
|---|---|
| `scripts/reauthor_strokes.py`: per stroke, from the authored keys, each key in turn tries the grip ahead of the body (along the way the hips face, 0-0.30 m, with the eye line), a more upright chest, the bat tilted, the grip up or down or across, and keeps a move when the cost falls (10 per bad frame, plus bat-head jerk above 1.5 times the stroke's pre-fix jerk or 25 more, plus twice any head jerk above its own plus 3). Results in `scout_clips_tuned.json`; `fix_strokes.py` then adds keys for the isolated frames left. Both now leave only frame 0, the guard and the pick-up as authored (a follow-through's last key may move) | The strokes were posed for a thin body: their grips sat about 0.12 m out from the spine, inside Scout's belly (0.22 m). Moving one key at a time flipped the elbow and jerked the bat (round 1); moving the keys ahead together keeps the arm's solution |
| `cut` ends in the guard (frame 37), its frame 32 out from the belly; `tap_pads` re-authored (32 -> 16 bad frames; the rest is the tap itself) | In the game the cut's last frames (grip 0.14 m out, just inside the belly line) failed the stance check, and its end blended badly into the call |
| The 28 stroke clips: 163 bad frames -> 18. Clear now: `cover_drive`, `straight` (one head touch left), `glance`, `hook`, `pull`, `serve`, `forehand`, `backhand`, `backhand_low`, both volleys, `leave`, `take_guard`. Left (`stroke_check_allow.json`): `backhand_slice` 7 (the racquet arm across the chest at contact), `bdef` 3 (the left wrist under 2 cm in), `fdef` 2, `straight`, `ondrive`, `latecut` 1 each (one bat point at the head when he looks down at contact), `flick`, `bpunch` and `cut` 1 each | Before and after strips (`strokes` build 6137b68 against this one): `renders/strokes/<clip>.webp` |
| `call_no_guard`: the striker's "no" call from the batting guard (the pick-up at frame 3, square to the bowler at 6, then `call_no`). Sixes plays it for the striker; the non-striker keeps `call_no` | Sixes cross-fades from the stroke into the call 0.6 s after contact. The strokes end in the guard, `call_no` starts from the bat-carry stand, and that blend put a paw through the belly in 11 of 13 strokes (in the game: `call_no` at 0.05 s). From the guard: 2 of 13 (`cut`, briefly) |
| Runtime body guard (`runtime/scout_rig.js`, RIGGING.md): the contact warp never pulls the paws toward the spine; a paw target inside the torso (the Sixes stance check's model, on the skinned body) moves out to its surface plus 0.02 m, both paws together; a last pass after the look tests where the wrists and the grip socket ended. It runs when a warp acts, and on every clip with `bodyGuardAlways` (Sixes: both batters). `rt.lastGuard` gives the push; `bodyGuard: false` turns it off. `sweetSpot()` uses the junior bat's 0.34 m | In the game, `cut`, `ondrive` and `straight` failed the stance check at contact because the warp pulled the paws into the belly to meet the sim's ball (pushes up to 0.58 m), and the between-ball clips (`tap_pads`, `adjust_gloves`) hold the bat by the belly. The Sixes stance and stumps checks now pass (5 runs of 5); the pose probe (59 of 59) and the arms QA (137, bat through the body 4) are unchanged |
| `SCOUT_NO_TUNED=1` loads the authored keys without `scout_clips_tuned.json` | For the re-authoring tools |

### v6.0 (2026-10-30): clips-feel batch 1, running between the wickets

For `running-feel` (RUNNING.md section 9). Both batters use these clips; the bat is carried out in front of the belly (a new `bat_out` carry in the run cycle), the strokes-2 lesson.

| Clip | Frames | Events | Notes |
|---|---|---|---|
| `sprint_bat` | 10, loop | | `speed` 5.167 Scout m/s = 7.5 m/s in the game, so top speed plays near 1.0x (gait_probe: planted feet 5.167, hips steady) |
| `run_start_bat` | 21 | push 3, step1 5, step2 10, step3 15 | From the guard: the hips turn, the back foot pushes, three driving strides with the body low; ends at sprint_bat frame 5 |
| `run_turn_L`, `run_turn_R` | 34 | bat_down 9, over 11, plant 13, pushoff 22 | 0.43 s from the bat down to the push-off; `root_yaw_deg` +180 / -180. The bat stays in the right paw (the game hangs its bat there) |
| `turn_watch_L`, `turn_watch_R` | 26 | bat_down 9, over 11, set 19 | Ends set, facing the ball, the bat grounded ahead |
| `watch` | 36, loop | | The set pose, weight forward, a small sway |
| `run_in_finish` | 48 | bat_down 6, over 9 | The bat slid in at speed, run through, ease to a walk |
| `dive_bat` | 56 | launch 7, bat_down 13, over 15, land 16, getUp 30, up 50 | The toe 1.24 m ahead of the hips at full stretch (1.80 m in the game): Scout's longest reach; the 2.0 m asked would need longer arms |
| `sent_back_L`, `sent_back_R` | 28 | brake 4, plant 8, turn 10, pushoff 18 | Brake mid pitch, hop-turn to face the ball, back |
| `call_yes`, `call_wait` | 30 | call 8 | Upper-body layers (`layer: 'upper'` in scout_anims.json): only the chest-and-up channels are in the .glb files (78 tracks, no hips or legs), so the game plays them over a run or a stand. `scripts/strip_layers.py` (run by export_split.py) drops the rest, because the glTF exporter samples every bone |
| `backing_up_set` | 24 | set 12 | From backing_up frame 39: stop and set, the bat grounded ahead |
| `backing_up_walk` | 20, loop | | Backing up as an in-place walk at 0.83 Scout m/s (1.2 m/s in the game). `backing_up` itself steps forward on the spot (its planted feet move at only 0.08 m/s), so the root must stand still while it plays |

The body check (stroke_check.py): `sprint_bat`, `run_start_bat`, `backing_up_walk`, `watch`, `run_in_finish`, `dive_bat`, both calls and `backing_up_set` are clear; the turns and `sent_back` keep 1 or 2 frames each under 1 cm deep.

### v6.1 (2026-10-30): clips-feel batches 2 and 3, batting and fielding

Batch 2, batting (for `batting-feel`, BATTING.md section D). Each stroke starts and ends in the guard, has a `contact` frame and a `contact_point_gltf` (the junior bat's sweet spot, 0.34 m), and was cleared of the body with `reauthor_strokes.py` and `fix_strokes.py`.

| Clip | Frames | Contact | Notes |
|---|---|---|---|
| `off_drive` | 40 | 24 | The cover drive played straighter, the face to mid-off |
| `square_drive` | 40 | 24 | The front foot across, the face to point, a high finish over the off side |
| `bfdrive` | 38 | 23 | Back-foot drive: back and across, a vertical bat straight down the ground |
| `upper_cut` | 38 | 22 | Short and wide: the bat from below with the face open, over the slips |
| `late_dab` | 36 | 21 | A short backlift, soft hands, the face opened late to third man |
| `straight_lofted`, `cover_lofted`, `ondrive_lofted`, `square_lofted` | 40 | 24 | The drive with the face opened up at contact, the bat rising through the ball, a high finish |
| `sweep`, `slog_sweep` | 42 | 22 | Down on the back knee, the bat across in front of the front pad; the slog sweep swings higher, over midwicket |
| `trigger_press`, `trigger_back` | 12 | | The forward press and back-and-across from the guard, held from events.done (6) |
| `stride_front`, `stride_back` | 10, loop | | Poses at the top of the backlift, for the game's foot blend from bat_stance |
| `sway` | 30 | | Under a bouncer: back and away, the bat high out of the way (events.evade 10) |

Body check: all clear except `bfdrive` (9 frames: a vertical bat close to his face at contact) and 1 frame each in `off_drive`, `cover_lofted`, `straight_lofted`.

Batch 3, fielding (for `fielding-feel`). L / R = toward the fielder's left or right. Throws go toward -Y, as `pickup_throw`; the game turns the root to the target.

| Clip | Frames | Events |
|---|---|---|
| `field_start_L`, `field_start_R` | 14 | push 4; `root_yaw_deg` +90 / -90 |
| `field_plant_turn_L`, `field_plant_turn_R` | 16 | plant 4; `root_yaw_deg` +90 / -90 |
| `dive_stop_L`, `dive_stop_R` | 56 | launch 8, contact 11, land 16, getUp 28, recover 40 (the leading paw low at the ball) |
| `dive_stop_throw_L`, `dive_stop_throw_R` | 78 | launch 8, contact 11, land 16, release 53 (1.4 s after the contact) |
| `slide_stop_throw` | 60 | slide 5, sweep 13, release 44 |
| `attack_pickup_throw_L`, `attack_pickup_throw_R` | 36 | gather 8, release 24 (0.53 s) |
| `underarm_flick` | 26 | gather 6, release 16 (0.33 s) |
| `long_barrier` | 56 | gather 10, release 48 (1.27 s) |
| `turn_pickup_throw` | 44 | gather 6, release 28 (0.73 s); `root_yaw_deg` 180 |
| `crow_hop_long` | 36 | release 16 |
| `return_lob` | 28 | release 14 |
| `keeper_run_stumps` | 30 | arrive 24 |
| `keeper_take_break_L`, `keeper_take_break_R`, `bowler_take_break_L`, `bowler_take_break_R` | 26 | take 8, break 12 (0.13 s) |
| `field_watch` | 72, loop | |

Solver notes: the trailing right paw in `dive_stop_L` falls up to 17 cm short of its target (it reaches across the body), and the kneel in `long_barrier` folds the knee to 152 degrees (the limit is 145).

## 7. Open questions for Nelson

1. **The face. Decided 2026-10-21 (Nelson): keep the face on.** Brand mode (no face) stays available as one switch.
2. **The outline. Decided 2026-10-21 (Nelson): keep the outline.**
3. **Scale.** The task said about 1.0-1.1 m to the ear tips. The model is 1.64 m to match the live Sixes rig and the human-scale sims (the Smash net is 0.914 m high). One constant (`SCALE` in `scout_params.py`) changes it; the games could also scale the root.
4. **Handedness.** Scout is right-handed in the forehand (racquet in `hand_R_prop`). Confirm, or the clip needs a mirrored copy.
5. **Inner-ear tone.** One light orange tint (`#FF7E40`) is used inside the ears so they read as cupped. The brand says one colour. Keep the tint, or set it to the fur colour in the palette (no rebuild needed beyond the palette)?

## 8. Known limits and follow-ups

- **Wrist bends: fixed.** No frame goes past the limits, and after re-authoring the keys ask at most 5 degrees beyond them.
- **Left paw.** The free left paw can trail its target by a few centimetres between keys (a relaxed paw, by design). On the bat and the two-handed racquet it stays on the handle.
- **Serve peak.** The racquet drive out of the drop is the fastest moment (70 cm per frame squared at frame 28). It is a real acceleration, but a hand-polish pass could add one more key there.
- **Separate shells.** The ears, feet and tail are separate shells rooted inside the body. This keeps clean grids and allows swaps (hats, boots). The cel shading does not draw a line where they meet; at very close range the join can show.
- **No painted texture.** UV0 is the palette only. A full unwrap (UV1) is needed if Nelson later wants painted detail (for example the "imperfect edge" texture of the 2D mark).
- **Constant tracks.** The exporter drops tracks that do not change. A game must reset the skeleton to the bind pose (or keep every track) before it plays a clip. `viewer.html` shows the fix.
- **Animation backlog.** Built: `idle`, `ready`, `split_step`, `forehand`, `backhand`, `backhand_slice`, `volley_fh`, `volley_bh`, `serve`, `smash`, `bat_stance`, `cover_drive` the 13 batting strokes (v4.2), the running clips (v4.3), and the bowler and fielding cast (v4.4). The rest of the list for both games is in ART_BRIEF.md section 14.
- **Sixes rest pose.** See section 9. The Sixes runtime will need a retarget step before it can use this rig.

## 9. Sixes bone mapping

All bone names are the Sixes names from `~/MM Studios/art-sources/scout-smash-blender/art/blender/BONE_MAP.md`, so no renaming is needed. Positions are bone heads in three.js world space (Y up, +Z front) in the bind pose, in metres.

| Bone | Sixes head | New head | Note |
|---|---|---|---|
| `root` | 0, 0, 0 | 0, 0, 0 | Same |
| `hips` | 0, 0.48, 0 | 0, 0.40, -0.01 | Lower: the pear body is heavy at the bottom |
| `spine` | 0, 0.62, 0 | 0, 0.56, -0.01 | |
| `chest` | 0, 0.80, 0 | 0, 0.72, -0.01 | |
| `neck` | 0, 0.96, 0 | 0, 0.905, 0 | |
| `head` | 0, 1.01, 0 | 0, 0.985, 0 | |
| `headTop` | 0, 1.28, 0 | 0, 1.30, 0 | Helper |
| `earL0` / `earR0` | +-0.055, 1.23, -0.01 | +-0.087, 1.266, -0.014 | Ears splay 15 degrees and lean back 9 degrees in the bind pose |
| `earL1` / `earR1` | +-0.055, 1.37, -0.01 | +-0.121, 1.393, -0.035 | |
| `earL2` / `earR2` | +-0.055, 1.51, -0.01 | +-0.155, 1.520, -0.056 | |
| `earL3` / `earR3` | +-0.055, 1.64, -0.01 | +-0.188, 1.645, -0.076 | Tip helper |
| `shoulderL` / `R` | +-0.12, 0.89, 0 | +-0.045, 0.85, 0 | Starts nearer the spine (a clavicle) |
| `upperArmL` / `R` | +-0.155, 0.89, 0 | +-0.130, 0.85, 0 | **Rest direction changed:** the arm hangs 30 degrees out and a little forward (the mark's pose). Sixes arms point straight down |
| `lowerArmL` / `R` | +-0.155, 0.66, 0 | +-0.214, 0.735, 0.020 | v2: elbow at mid-arm; the bone ends at mid-forearm |
| `lowerArmTwistL` / `R` | none | +-0.244, 0.670, 0.039 | **New in v2**, child of `lowerArm`: half of the pronation and supination |
| `handL` / `R` | +-0.155, 0.44, 0 | +-0.274, 0.606, 0.058 | The hand bone covers the whole paw (0.15 m) |
| `handEndL` / `R` | +-0.155, 0.38, 0 | +-0.318, 0.470, 0.111 | Helper |
| `hand_L_prop` / `hand_R_prop` | none | +-0.306, 0.536, 0.088 | **New** prop sockets: +Y along the grip, +Z the hitting face |
| `thighL` / `R` | +-0.09, 0.45, 0 | +-0.110, 0.36, 0 | |
| `shinL` / `R` | +-0.09, 0.22, 0 | +-0.140, 0.19, 0.02 | The knee is inside the pear body |
| `footL` / `R` | +-0.09, 0.01, 0 | +-0.162, 0.068, -0.012 | Feet turned out 40 degrees |
| `toeL` / `R` | +-0.09, -0.02, 0.10 | +-0.242, 0.030, 0.084 | |
| `tail` | none | 0, 0.262, -0.200 | **New**, one bone, for spring motion |

**Roll convention.** Sixes used `calculate_roll(GLOBAL_POS_Z)`. The new rig aligns every bone's local Z with Scout's front (feet and toes: Z up; prop sockets: Z = palm normal). So for spine bones local X is Scout's left, Y is up, Z is front. Local Euler rotations from the Sixes code will not map one to one.

**How Sixes can adopt it.**
1. Arms and batting use IK in Sixes (`applyFrame`). IK targets are in world space, so they carry over. Re-measure the bone lengths from the new skeleton at load time instead of using the hard-coded offsets.
2. For the FK parts (hips, spine, chest, ears), convert each Sixes rotation through the rest pose: `q_new = inverse(restNew) * restOld * q_old`, per bone, done once at load.
3. Attach the bat to `hand_R_prop` (grip centre at the origin, blade along +Y, face along +Z) instead of placing it from the sim.
4. Ear springs: the same three chain bones (`ear*0..2`) plus the `ear*3` tip.
5. The fielder variant (`fielder.glb`) can become a palette swap of this model (Snow Bunny fur) with no new mesh.
