# Scout: hero 3D model art brief

MM Studios, the MagicMarkets games label. Character: Scout, the orange rabbit. Used by Scout Smash (tennis) and Scout Sixes (cricket).

Status: v2, 2026-10-21. v1 was written before the build. v2 records Nelson's decisions (face on, outline on) and the sport rig (see `RIGGING.md`). Changes found during the build are logged in `NOTES.md`.

---

## 1. Purpose

One hero model of Scout that both games use, in place of the Sixes `scout.glb` and the Smash 2D greybox. The model must:

1. Read as Scout, the official 2D silhouette, from every game camera, down to 60 px tall on a phone.
2. Keep the charm of the 2D mark: broad leaf ears, a heavy round head with cheeks, a pear body, short arms with paws held forward, turned-out feet.
3. Move well: tennis and cricket swings, runs, dives, and ears with secondary motion.
4. Run on a phone in a browser (three.js), at a small file size.
5. Look like one family across both games: one mesh, one rig, one look.

## 2. Sources

| Source | Path | Use |
|---|---|---|
| Official 2D silhouette (front) | `refs/scout-official-silhouette.png` (copy of `~/MM Studios/art-sources/scout-smash-blender/art/refs/`) | Ground truth for the front silhouette and proportions |
| Vector logo silhouette | `~/scout-games/smash/assets/ui/logo/scout-silhouette.svg` | Same shape as the PNG, as a vector |
| Earlier procedural sculpt | `~/MM Studios/art-sources/scout-smash-sculpt/` | Mass reference. Lessons: stiff narrow ears, thin noodle arms, no face, noisy surface |
| Sixes rigged model | `~/MM Studios/art-sources/scout-smash-blender/art/blender/` (`BONE_MAP.md`) | Bone names, scale and facing that the live game uses |
| Brand guide | `MM Brand Assets/design.md` sections 3, 5 and 8 | Colours, personality, mascot rules |

Row measurements of the silhouette are in `refs/ref_rows.json` (made by `scripts/measure_ref.py`).

## 3. Character and personality

Scout is a rabbit first. He is not a person in a rabbit suit. The four brand traits drive how he holds himself and moves:

| Trait | In the model | In motion |
|---|---|---|
| **Sharp** | Ears up and alert. Clean, clear shapes with no fussy detail | Fast anticipation, then a snap. Holds stay short. Contact frames are crisp |
| **Cheeky** | The signature ear asymmetry: one ear near upright, one tipped out. A small smirk is possible | A wink or ear flick after a winner. A small hop of pride |
| **Restless** | Weight never fully centred in the idle pose | The idle never freezes: weight shifts, ear twitches, a glance |
| **Engaging** | Big readable eyes when the face is on. Faces the camera in menus | Celebrates to the player. Reacts to every point |

He is light and quick on his feet, but his body is heavy at the bottom (pear), so movement has a bottom-heavy bounce: the belly and the head lag a little behind fast moves.

## 4. Brand rules and how the 3D model handles them

The brand guide (section 8) was written for flat 2D illustration. Some rules cannot hold in a 3D game with a moving camera. This table records each rule and the decision. Items marked **Decision for Nelson** are open questions in `NOTES.md`.

| Brand rule (design.md section 8) | 3D decision |
|---|---|
| One solid colour, no gradients or shadows | Kept in spirit. The fur is one orange. Shading uses **hard bands** of the same orange (lit and shade), never a smooth gradient. No cast shadow on the body |
| No outlines | **Decided (Nelson, 2026-10-21): keep the outline.** a thin outline in a deep burnt orange (`#5A1D00`, the same tone Sixes uses), not black ink. It reads as the edge of the colour block, not a drawn line. It can be turned off per scene. Reason: in 3D the arm and racquet swing in front of the orange body. With no outline and no band, the arm disappears into the belly |
| No facial features; the face is a mystery | **Decided (Nelson, 2026-10-21): the face is on in the games.** The model keeps two face modes. **Brand mode:** no face, for stills, the logo and menus if wanted. **Game mode:** two eyes with a catchlight, a small nose, and a mouth only when an expression needs it. Ears and body carry the emotion first; the face supports them. The face is a separate mesh, so one switch hides it |
| No facial expressions | As above. In brand mode the expressions live in the ears and posture only |
| Imperfect edges, not too smooth | The silhouette keeps small asymmetries (ears, feet). The outline width varies slightly with view distance. No noise on the surface: the earlier sculpt's noisy surface broke the flat colour block |
| Tail only visible from side or back, never larger than the snout | Kept. Tail tuft diameter about 0.11 m, less than the muzzle width |
| Ear length 1:1 with the face | Kept. Measured: ear 0.35 m, head 0.33 m |
| Head : body about 2 : 3 (head counted with ears) | Kept. Head plus ears 0.68 m, body 0.96 m |
| Teardrop head and body; body chubbier at the bottom | Kept. Pear body, widest at 22% of the height |

## 5. Silhouette rules

1. **Front:** must match the official silhouette. Target: intersection over union (IoU) of 0.90 or more between a front orthographic mask render and the reference, in the signature pose, at the same framing.
2. **The two ears are always two separate shapes.** Never let them merge into one blob in front or three-quarter view. A notch must show between them at the head top.
3. **The ear pinch** where each ear joins the head must show in front and three-quarter view: the outline goes in, then out to the cheek.
4. **Cheeks** are the widest part of the head and sit low, just above the neck.
5. **The neck** is a visible waist between head and body (77% of the cheek width).
6. **Paws** break the side outline of the body. A small notch shows above each paw where the paw turns forward.
7. **Side view:** ears, round head with a muzzle bump, a forward belly curve, a round seat, the tail tuft and a foot that points forward. Ears turn out about 15 degrees so they never go fully edge-on in side view.
8. **Back view:** ears, head, the tail tuft centred low, heels.
9. **60 px test:** in solid black at 60 px tall (front, three-quarter, side), a player must say "rabbit" and see the two ears as two shapes. The ears are the key: they are broad and long on purpose.

## 6. Proportions

Scale: 1 Blender unit = 1 m. All heights are from the ground. Scout stands 1.64 m to the ear tips in the signature pose.

**Why 1.64 m and not 1.0-1.1 m:** the live Sixes rig is built at this size (head top 1.28 m, neck 0.96 m, ear tips about 1.64 m), and both game sims use human sizes (the Smash net is 0.914 m high at the centre; a racquet is 0.69 m long). At 1.05 m Scout would be shorter than the net post. The reference image is 820 px tall, so 1 px = 2.0 mm, which makes the measurements exact. One scale constant in the build script changes the size if Nelson wants a smaller rabbit.

| Landmark | Height z (m) | Width (m) | Notes |
|---|---|---|---|
| Ear tips | 1.64 | | Signature pose |
| Ear widest | 1.48-1.51 | 0.15 each ear | Broad leaf, widest at 20-30% of the ear length from the base |
| Ear base (head top, notch between ears) | 1.29 | ear base 0.115 | Ear centres at x = plus or minus 0.09 |
| Ear pinch (outer) | 1.24 | 0.25 across | The outline goes in here |
| Cheeks (head widest) | 1.06 | 0.37 | Low on the head |
| Neck (narrowest) | 0.96 | 0.29 | |
| Shoulders | 0.86-0.92 | | Sloped, no corner |
| Paws | 0.46-0.53 | 0.73 across the outer paw edges | Held forward at the sides |
| Belly (body widest) | 0.36 | 0.58 | Pear |
| Body bottom (crotch) | 0.10 | | Legs are mostly inside the body |
| Feet | 0.00-0.08 | 0.61 across both feet | Turned out about 25-30 degrees |

Ratios:

- Head (neck to head top): 0.33 m. Ears: 0.35 m (1.05 heads). Body (ground to neck): 0.96 m (2.9 heads). Total: 5.0 head heights. Head plus ears to body: 2 : 2.8.
- Depth (side view): body depth 0.85 of body width at the belly; head depth 0.90 of head width, plus a muzzle bump of 0.03 m.

## 7. Key shapes

| Part | Shape |
|---|---|
| **Ears** | Broad leaves, about 0.35 m long and 0.15 m wide. Widest low (20-30% from the base), narrow to a rounded tip. The outer edge is straighter than the inner edge. A clear pinch at the base (0.115 m). A shallow cup on the front face with a lighter inner tone. Thickness 0.035 m at the base, 0.02 m at the tip. Leaned back 10 degrees, turned out 15 degrees. **Signature pose:** Scout's right ear (viewer's left in front view) near upright; his left ear tipped out a further 10-15 degrees. The bind pose is symmetric; the asymmetry is a pose on the ear bones, so the game can animate it |
| **Head** | Round, wider than tall, heaviest at the bottom (cheeks). The top narrows into the two ear bases. A soft muzzle bump at the front, low |
| **Cheeks** | Two soft bulges at the sides of the lower head, so the head outline goes out below the eyes |
| **Neck** | Short and narrow. A clear waist |
| **Body** | Pear. Narrow at the shoulders, widest at the belly, with a round seat at the back. The belly is forward of the chest in side view |
| **Arms** | Short and thick (0.05 m radius at the shoulder, 0.04 m at the wrist). They hang close to the body, with a slight bend at the elbow. Not noodles: the earlier sculpt's thin arms lost all charm |
| **Paws** | Mitten paws (no fingers), held forward at the sides of the belly. Rounded, slightly larger than the wrist. A grip pose is a bone pose, not a separate mesh |
| **Legs** | Short. The thighs live inside the pear body; only the lower legs and feet show |
| **Feet** | Long rabbit feet (0.20 m), turned out about 25 degrees, rounded toes, flat soles |
| **Tail** | A round tuft, 0.11 m across, low on the back. Only seen from the side and back |

## 8. The face (game mode)

The face is a separate mesh (`Scout_Face`) that sits 1.5 mm off the head surface and is skinned 100% to the `head` bone. It uses shape keys (glTF morph targets). Hiding the mesh gives brand mode.

| Feature | Neutral form | Colour |
|---|---|---|
| Eyes | Tall ovals, 0.036 m wide by 0.052 m tall, set low and wide on the front of the head (eye centres at z = 1.10, x = plus or minus 0.075). Large enough to read at 60 px | Easter Brown `#0A0805` |
| Catchlight | One small dot in the upper outer part of each eye | Snow Bunny `#F2EBE8` |
| Nose | A small rounded triangle at the front of the muzzle | Easter Brown |
| Mouth | Hidden in neutral (a closed shape inside the nose). It opens for the expressions that need it | Easter Brown |

**How expressions work:** shape keys on the face mesh, combined with ear and head poses from the rig. Texture swaps were the other option: they are cheaper for many faces, but they blur at close range and need a flipbook atlas. Shape keys stay sharp at any size, blend smoothly between expressions, and add only a few kilobytes. If later we need many more faces (for example 20 or more), a 512 px flipbook atlas on the same face mesh is the fallback.

| Expression | Shape keys | Ears and body |
|---|---|---|
| Neutral | none | Signature ear pose |
| Focused | `focus` (upper lids flat and lowered, slanted in) | Both ears up and forward |
| Happy | `happy` (eyes become upturned arcs), `mouth_smile` | Ears up and spread |
| Cheeky | `cheeky` (one eye narrowed), `mouth_smirk` | One ear flicked out |
| Surprised | `surprised` (eyes bigger and round), `mouth_open` | Both ears straight up |
| Dejected | `sad` (outer lids drop), `mouth_frown` | Both ears droop back and out |
| Blink | `blink` | none; the game blinks every 2-5 s at random |

## 9. The look: 2D and 3D together

Goal: Scout reads as the flat orange brand mark from far away, and as a solid, lit character up close. The look must work on the dark brand ground (Easter Brown), on the light ground (Snow Bunny), on a green grass court, on a blue hard court and on a clay court.

### Options

| Option | What it is | For | Against |
|---|---|---|---|
| A. Flat unlit | One orange, no shading, no outline | Closest to the 2D brand | Overlapping parts vanish: an arm in front of the belly is invisible. No form in 3D. Swings do not read |
| **B. Two-band cel, rim, burnt-orange outline (recommended)** | Lit orange `#FF5408` and one shade orange with a hard step; a narrow rim light on the edge away from the light; a thin inverted-hull outline in `#5A1D00` | Reads as a flat colour block with one clean shade. Overlaps read. The outline separates Scout from a clay court. Cheap: one toon material plus one outline pass | Breaks the "no outline" rule (see section 4); the outline colour keeps it soft |
| C. Three-band cel with black ink line | Classic cartoon look | Strong form | Too "cartoon" for the brand. Black ink is a second colour |

Comparison renders: `renders/look_options.png`.

### Recommended look (option B)

| Element | Value |
|---|---|
| Ramp | Two bands. Lit: `#FF5408`. Shade: `#D23F00`. The step sits at N dot L = 0.15 with a soft edge of 0.02 (no visible gradient). Optional third band (`#A83000`) only for deep contact areas, off by default |
| Rim light | Warm light `#FFB48A`, Fresnel power 3, width 0.25, only on the shade side. Stronger on dark grounds (0.6) than on light grounds (0.3) |
| Outline | Inverted hull, `#5A1D00`, 2.5 mm in world units at hero distance. In the games, scale it with camera distance so it stays 1.5-2 px on screen. Off for brand stills if Nelson decides so |
| Specular | None |
| Shadows | Scout casts a simple blob shadow (games) or a soft contact shadow. No shadows received on the body |
| Inner ear | Light orange tint `#FF9A66`, same ramp |
| Face | Unlit Easter Brown and Snow Bunny |

**In Blender:** Shader to RGB into a constant colour ramp (EEVEE), plus a Solidify inverted hull with a back-face culled outline material.
**In three.js:** `MeshToonMaterial` with a 2-step gradient map (nearest filtering) and a rim term added in `onBeforeCompile`; the outline with `OutlineEffect` (it supports skinning and morph targets). `viewer.html` shows this setup.

## 10. Materials and textures

- One palette atlas, `scout_palette.png`, 256 x 256 px (limit 1024). Swatches: fur, inner ear, paw pad, face dark, catchlight, and spare swatches. UV islands are shrunk into their swatch, so the texture never shows seams.
- Two materials: `Scout_Toon` (body and ears) and `Scout_Face` (face). The outline material is Blender-only (the web uses a post or hull pass).
- A fielder or opponent variant is a palette swap (for example Snow Bunny fur), with no new mesh.

## 11. Topology for deformation

- Clean quads on the body, made from a quad cage with one Catmull-Clark subdivision. Triangles only at the poles (head top, tail, paw tips, toe tips).
- Edge loops at: shoulders (3 loops), elbows (3), wrists, hips (3), knees (3), ankles, the neck (3), the ear bases (3) and the ear midpoints (2).
- Ears: separate shells inside the head at the base (the pinch hides the join). This keeps a clean ear grid and allows ear swaps (hats, ear wraps).
- No n-gons. No faces smaller than 2 mm. Symmetric in the bind pose (x mirror).

## 12. Poly budgets (web)

| LOD | Triangles | Use |
|---|---|---|
| LOD0 hero | 8-15k (target 10-12k) | Menus, close-ups, the player's Scout on a phone |
| LOD1 | about 4k | Opponent Scout, mid-distance |
| LOD2 | about 1.5k | Far players, crowd, fielders |

Other limits: about 40 bones; at most 4 bone weights per vertex; one 256 px texture; hero `.glb` with the rig, morphs and two clips under 1 MB.

## 13. The rig

Bone names keep the Sixes names (`BONE_MAP.md`) so Sixes can adopt the model. Positions are refit to the new mesh. New bones are marked.

```
root                       ground, between the feet (root motion lives here)
 hips
  spine
   chest
    neck
     head
      headTop              end bone
      earL0 > earL1 > earL2 > earL3      3 deform bones + end bone (spring chain)
      earR0 > earR1 > earR2 > earR3
    shoulderL > upperArmL > lowerArmL > handL > handEndL
                                          handL > hand_L_prop   NEW prop socket
    shoulderR > upperArmR > lowerArmR > handR > handEndR
                                          handR > hand_R_prop   NEW prop socket
  thighL > shinL > footL > toeL
  thighR > shinR > footR > toeR
  tail                     NEW, one bone, spring
```

- **Facing:** Scout faces -Y in Blender. The glTF exporter turns this into +Z, which is three.js front. Sixes uses the same convention.
- **Side:** `L` is Scout's own left (+X).
- **Scale:** 1 unit = 1 m. Height 1.64 m to the ear tips in the signature pose.
- **Ears:** 3 deform bones per ear, for a spring chain in the game (Sixes already springs `ear*1..3`). The game adds spring motion on top of the clip pose.
- **v2 for sport (see `RIGGING.md`):** the elbow sits at mid-arm (upper arm 0.144 m, forearm 0.147 m), a forearm twist bone (`lowerArmTwistL`, `lowerArmTwistR`) carries pronation and supination, joint limits are enforced by the solvers, and the clips come from the motion engine.
- **Prop sockets:** `hand_R_prop` and `hand_L_prop` sit at the centre of the closed paw. Local +Y points along the grip towards the racquet head or the bat blade. Local +Z is the hitting face normal. A prop modelled with the grip centre at the origin, the shaft along +Y and the face along +Z attaches with an identity transform.
- **Face:** no face bones. The face is shape keys only.
- **Root motion:** in-place clips (idle, ready, run, shuffles) keep `root` at the origin. Clips that travel (dive, split step, serve step-in, cricket front-foot drive) move `root` on the ground plane; the game reads the root track, moves the player and zeroes `root`. `hips` carries all bob and sway.
- **Rest pose:** arms out 25 degrees from vertical (the natural hang in the silhouette), legs straight, ears symmetric. The signature ear asymmetry is in the idle clip.

## 14. Animation list

30 fps. Contact frames go in a sidecar file `scout_anims.json` (glTF has no clip markers). Clips marked Built are in `scout.glb` and `scout_clips.glb`. The rest is the backlog for both games.

| Clip | Game | Loop | Notes |
|---|---|---|---|
| `idle` | both | yes | Weight shift, breath, ear twitch, one glance. Signature ears. Built |
| `ready` | Smash | yes | Low ready stance, racquet in front, weight on the toes, small bounce. Built |
| `walk` | both | yes | Between points; to the crease. Built |
| `run`, `sprint` | both | yes | In place, with `speed` in the sidecar. Ears stream back. Built |
| `shuffle_L`, `shuffle_R` | Smash | yes | Side steps along the baseline, facing the net. Built |
| `forehand_low`, `backhand_low` | Smash | no | Groundstrokes to a knee-high ball. Built |
| `backpedal` | Smash | yes | |
| `split_step` | Smash | no | A small hop to land as the opponent hits. Root motion: none. Built |
| `forehand` | Smash | no | Topspin forehand: unit turn, low to high, follow-through over the left shoulder. Contact frame in the sidecar. Built |
| `backhand` | Smash | no | Two-handed drive (left paw on the grip). Built |
| `backhand_slice` | Smash | no | One-handed, high to low. Built |
| `serve` | Smash | no | Toss (left paw), trophy pose, swing up, land inside the court. Root motion forward. Built |
| `volley_fh`, `volley_bh` | Smash | no | Short punch, no swing. Built |
| `smash` | Smash | no | Overhead: point at the ball with the left paw, then swing. Built |
| `dive` | both | no | Full stretch, ears trail. Sixes: `dive_L`, `dive_R`, `run_dive`. Built |
| `celebrate` | both | no | Fist pump, ear flick, small hop. Faces the camera. Built |
| `dejected` | both | no | Ears droop, shoulders drop, head down. Built |
| `bat_stance` | Sixes | yes | Side on, bat tapped at the crease. Built |
| `cover_drive` | Sixes | no | Front-foot cover drive. Built |
| `fdef`, `bdef` | Sixes | no | Forward and back defence: dead bat, soft hands, head over the ball. Built |
| `straight`, `ondrive` | Sixes | no | Front-foot drives down the ground and through mid-on. Built |
| `flick`, `glance` | Sixes | no | Wristy leg-side strokes off the pads and the hip. Built |
| `cut`, `latecut` | Sixes | no | Back and across; an angled bat to point, and a late dab to third man. Built |
| `pull`, `hook` | Sixes | no | Horizontal bat to a short ball at chest and head height. Built |
| `bpunch` | Sixes | no | Back-foot punch through cover, up on the toes. Built |
| `slog` | Sixes | no | Lofted slog over midwicket, front leg cleared, full finish. Built |
| `leave` | Sixes | no | Bat raised high, pads in line; `events.ball_passes` in the sidecar. Built |
| `run_bat` | Sixes | yes | Run with the bat. Built |
| `run_turn`, `run_dive` | Sixes | no | Turn at the crease (hop-turn), and the dive to make the ground. Built |
| `celebrate_bat` | Sixes | no | Bat raised for a fifty, ears up, two waves. Built |
| `bowl_pace`, `bowl_spin` | Sixes | no | Bowler deliveries with the release event. Built |
| fielding cast | Sixes | mixed | Ready, walk, pickup throw, catches, dives, slide, fumble, drop, reactions, keeper, umpire signals, non-striker (27 clips, RIGGING.md section 4). Built |

## 15. Deliverables and file naming

All in `~/scout-games/art/scout/`:

| File | Content |
|---|---|
| `ART_BRIEF.md` | This file |
| `NOTES.md` | What was done, decisions, open questions, the Sixes bone mapping |
| `scout.blend` | Source scene: mesh, face, rig, materials, outline, clips, lights |
| `scout.glb` | glTF 2.0: LOD0 mesh, face with morphs, rig, `idle` and `forehand`, racquet prop |
| `scout_lod0.glb`, `scout_lod1.glb`, `scout_lod2.glb` | The same rig, mesh only (full, lighter, lightest); they share the clip files |
| `scout_clips.glb`, `scout_clips_tennis.glb`, `scout_clips_cricket.glb` | The skeleton and the clips, no mesh: all clips, the Smash set, the Sixes set |
| `scout_anims.json` | Clip metadata: frame counts, loop flags, contact frames |
| `scout_palette.png` | The palette atlas |
| `viewer.html` | three.js viewer (pinned version) with the toon look and outline |
| `scripts/` | `measure_ref.py`, `build_scout.py`, `render_sheets.py` and helpers. The build is fully scripted and repeatable |
| `renders/` | Turnaround, expressions, silhouette comparisons, the 60 px test, deformation tests, look options |
| `refs/` | The reference silhouette and its measurements |

Names: lower case with underscores for files; bones in the Sixes camelCase; shape keys in lower case with underscores.

## 16. Acceptance checks

| # | Check | Pass |
|---|---|---|
| 1 | Front mask IoU against the official silhouette (signature pose, same framing) | 0.90 or more |
| 2 | Landmarks (ear tips, ear notch, cheek width, neck, paws, belly, feet) | Within 3% of the height |
| 3 | 60 px silhouette sheet, front, three-quarter and side | Two separate ears in all three; reads as a rabbit |
| 4 | Triangle counts | LOD0 8-15k, LOD1 3.5-4.5k, LOD2 1.2-1.8k |
| 5 | Weights | At most 4 per vertex, normalised, no unweighted vertex |
| 6 | Deformation (forehand frames and extreme poses) | No collapse at shoulders, elbows, hips, knees, neck, ear bases; elbow keeps 70% of its volume |
| 7 | Expressions sheet | Six expressions read at a 128 px head crop; the face switch hides the face |
| 8 | Prop socket | The racquet follows the paw through the forehand, grip in the paw |
| 9 | Scale and facing | 1.64 m plus or minus 0.02 to the ear tips; faces +Z in three.js |
| 10 | Web | `scout.glb` under 1 MB; loads in `viewer.html` with no console errors; outline and toon on light and dark grounds |
