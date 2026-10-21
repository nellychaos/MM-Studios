# Scout hero model: build notes

MM Studios, 2026-10-21. The spec is `ART_BRIEF.md`. This file records what was built, what changed during the build and why, the open questions, and the bone mapping for Scout Sixes.

## 1. Result

| Check (brief section 16) | Target | Result |
|---|---|---|
| Front silhouette IoU against the official mark | 0.90 or more | **0.937** in the signature pose (`renders/silhouette_compare_front.png`); 0.945 in the bind pose |
| 60 px test | Two separate ears, reads as a rabbit, in front, three-quarter and side | Pass (`renders/silhouette_60px.png`). Side view is the weakest: the two ears separate only at the tips |
| LOD0 / LOD1 / LOD2 triangles | 8-15k / about 4k / about 1.5k | 11,584 / 4,112 / 1,480 body, plus 108 face and 248 racquet |
| Bones | about 40 | 36 (28 deform) |
| Weights | at most 4 per vertex, normalised, none empty | Pass (limit 4, normalise all; 0 vertices needed the fallback weights) |
| `scout.glb` size | under 1 MB | 501 KB (LOD1 265 KB, LOD2 182 KB), with the rig, 11 morph targets, 2 clips and the racquet |
| Scale and facing | 1.64 m to the ear tips; +Z front in three.js | 1.635 m in the bind pose; faces +Z |
| Web | Loads in `viewer.html` with no console errors | Pass (tested in a browser: idle, forehand, every expression, every toggle) |

## 2. Files

| File | What it is |
|---|---|
| `scout.blend` | The source scene: the quad cage with a Subdivision modifier, the armature, the face decals with shape keys, the toon and outline materials, the racquet and bat props, the two clips (in NLA tracks), a key light and a camera. The LOD meshes are in the hidden `Export_LODs` collection |
| `scout.glb`, `scout_lod1.glb`, `scout_lod2.glb` | glTF 2.0 exports. Meshes `Scout_Body`, `Scout_Face` (morph targets), `prop_racquet` (child of the `hand_R_prop` joint). Clips `idle` (61 frames, loop) and `forehand` (40 frames) |
| `scout_anims.json` | Clip metadata: frames, loop flags, the forehand contact frame (19), the morph target names, the socket convention |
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

## 7. Open questions for Nelson

1. **The face.** The brand guide says Scout has no face and no expressions (design.md section 8, don'ts 2). The model has a game face (two eyes with catchlights, a nose, a mouth only when needed) that can be hidden as one mesh ("brand mode"). Should the games ship with the face on, or only use it in close-ups and celebrations?
2. **The outline.** The brand guide says no outlines. The recommended look uses a thin burnt-orange outline for readability on courts. Keep it, or ship option A (flat) for menus and stills?
3. **Scale.** The task said about 1.0-1.1 m to the ear tips. The model is 1.64 m to match the live Sixes rig and the human-scale sims (the Smash net is 0.914 m high). One constant (`SCALE` in `scout_params.py`) changes it; the games could also scale the root.
4. **Handedness.** Scout is right-handed in the forehand (racquet in `hand_R_prop`). Confirm, or the clip needs a mirrored copy.
5. **Inner-ear tone.** One light orange tint (`#FF7E40`) is used inside the ears so they read as cupped. The brand says one colour. Keep the tint, or set it to the fur colour in the palette (no rebuild needed beyond the palette)?

## 8. Known limits and follow-ups

- **Short forearm.** The forearm bone is 0.08 m (the upper arm is 0.21 m, the hand and paw 0.15 m) because the mark's arm is short and the paw is large. The elbow bend therefore sits low. It reads well in the renders; a longer forearm would need a smaller paw.
- **Wrist bends.** In the forehand the wrist bends 106 degrees at the racquet drop (frame 14) and 88 degrees in the follow-through (frame 25). The mitten paw hides it, but a hand-keyed pass should bring both under 70 degrees.
- **Separate shells.** The ears, feet and tail are separate shells rooted inside the body. This keeps clean grids and allows swaps (hats, boots). The cel shading does not draw a line where they meet; at very close range the join can show.
- **No painted texture.** UV0 is the palette only. A full unwrap (UV1) is needed if Nelson later wants painted detail (for example the "imperfect edge" texture of the 2D mark).
- **Constant tracks.** The exporter drops tracks that do not change. A game must reset the skeleton to the bind pose (or keep every track) before it plays a clip. `viewer.html` shows the fix.
- **Animation backlog.** Only `idle` and `forehand` exist. The full list for both games is in ART_BRIEF.md section 14.
- **Sixes rest pose.** See section 9. The Sixes runtime will need a retarget step before it can use this rig.

## 9. Sixes bone mapping

All bone names are the Sixes names from `~/scout-smash-blender/art/blender/BONE_MAP.md`, so no renaming is needed. Positions are bone heads in three.js world space (Y up, +Z front) in the bind pose, in metres.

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
| `lowerArmL` / `R` | +-0.155, 0.66, 0 | +-0.242, 0.675, 0.034 | Forearm 0.08 m (Sixes 0.22 m) |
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
