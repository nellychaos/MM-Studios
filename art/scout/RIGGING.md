# Scout rigging system

MM Studios, 2026-10-21. How Scout moves like a tennis player and a cricketer, within the body of a rabbit.

The system has three layers. Each layer does one job.

| Layer | Where | Job |
|---|---|---|
| 1. Skeleton | `scout.glb` (built by `scripts/build_scout.py`, `scripts/scout_rig.py`) | 38 bones that deform the mesh. Sixes bone names, a forearm twist bone, prop sockets, joint limits |
| 2. Motion engine | `scripts/scout_motion.py`, clips in `scripts/scout_clips.py` | Writes sport clips from biomechanical controls (feet, weight, hips, trunk, eyes, racquet), solves every frame with the joint limits, bakes ear and tail overlap, and measures the result |
| 3. Runtime layer | `runtime/scout_rig.js` | In the game, every frame: puts the racquet or bat sweet spot on the sim's ball (contact warp), keeps the eyes on the ball, springs the ears and tail as the player runs |

Why this split: a sport looks right when the order of the movement is right (feet, then hips, then trunk, then arm, then racquet) and when the contact happens exactly where the ball is. Layer 2 gets the order right once, offline, with measurable checks. Layer 3 gets the contact right every time, at runtime, because no fixed clip can know where the next ball will be.

---

## 1. What a rabbit body allows

Scout's proportions come from the official mark. They change how the sports must look. These numbers drive every clip.

| Fact | Value | Consequence |
|---|---|---|
| Leg reach (hip joint to ankle) | 0.30 m (thigh 0.17, shin 0.12) | The knees sit inside the pear body. Stances are narrower and deeper than a human's (feet at most about 0.30 m either side of the centre). If a foot is too far away, the heel rises by itself (the solver does what a real foot does). Big moves are hops, which is natural for a rabbit |
| Feet | 0.23 m, turned out 40 degrees in the bind pose | Long levers. Footwork reads from the feet: heel lifts, pivots on the ball of the foot, a dragging back toe |
| Hip height | 0.40 m | The centre of mass is low (heavy pear). Weight shifts show as the belly moving over a foot |
| Arm reach (shoulder joint to wrist) | 0.29 m (upper arm 0.144, forearm 0.147), plus 0.08 m to the paw centre | The trunk and the racquet do more of the reach than on a human. Contact points are closer to the body |
| Shoulder height | 0.85 m | Contact heights are scaled to this: a rally forehand at about 0.70 m, a serve at about 1.66 m (with a hop) |
| Paw | A mitten, no fingers | The paw holds the handle in a socket. The wrist is a little stiffer than a human wrist (see the limits) |
| Ears | 0.36 m, 3 bones each | The ears show effort and follow-through (overlapping action). They lag behind every acceleration of the head |

## 2. Layer 1: the skeleton

38 bones (30 deform). The names follow the Sixes `BONE_MAP.md`; `NOTES.md` section 9 maps every bone.

Changes in v2 for sport:

- **The elbow is at mid-arm.** In v1 the forearm was 0.08 m and the elbow sat low. The elbow is the main lever of a stroke, so the upper arm and forearm are now 0.144 m and 0.147 m.
- **A forearm twist bone** (`lowerArmTwistL`, `lowerArmTwistR`) from the middle of the forearm to the wrist. Pronation and supination (the "windshield wiper" of a topspin forehand, the pronation of a serve) are split: half on the twist bone, half at the wrist. The forearm skin twists along its length and does not collapse at the wrist.
- **Prop sockets** `hand_R_prop` and `hand_L_prop`: +Y along the shaft, +Z the hitting face (the forehand face for a racquet, the blade face for a bat). The rest grip is a handshake grip: the shaft is about 95 degrees from the hanging forearm.
- **Clavicle lift:** the `shoulder` bones rise with the arm once the paw goes above the shoulder line (serve, smash, high follow-through).

Joint limits (degrees), used by the solvers and checked by the metrics:

| Joint | Limit |
|---|---|
| Wrist flexion and extension | 70 either way |
| Wrist radial and ulnar deviation | 30 either way |
| Forearm pronation and supination | 85 either way |
| Upper arm twist (humeral rotation) | 115 either way |
| Elbow flexion | 150 |
| Knee flexion | 145 |
| Head yaw | 80 either way; pitch 45 down, 35 up |

## 3. Layer 2: the motion engine

A clip is data: key poses at frames. Each key sets any of these controls (all in metres and degrees).

| Control | Meaning |
|---|---|
| `footL`, `footR` | The ball of the foot on the ground: position, heading, heel lift, lift off the ground (`air`), toe bend |
| `w` | Weight share on the right foot (0 to 1). The hips go over this point between the ankles |
| `crouch`, `offset` | How far the hips drop (negative = a hop), and a lean over a foot |
| `pelvis` | Hip yaw, forward tilt, and roll |
| `trunk` | Hip-shoulder separation (X-factor), forward bend and side bend, relative to the pelvis (40 percent to the spine bone, 60 percent to the chest) |
| `look`, `tilt` | The point the eyes follow (the ball), and head roll |
| `grip`, `shaft`, `face` | The racquet or bat in the right paw: socket centre, shaft direction, face direction |
| `pole` | Where the right elbow should point (a hint only) |
| `two` | The left paw on the handle: offset along the shaft and an on or off blend (two-handed backhand, bat) |
| `free`, `freeDir`, `freePole` | The left paw when it is free (pointing at the ball, balancing, catching the throat) |
| `ears` | Extra ear pose (alert, flattened) on top of the signature ears |
| `root` | Root motion on the ground (the serve lands 0.3 m inside the court) |
| `ftol` | How far the solver may roll the face about the shaft to protect the wrist (degrees) |

**Solve order per frame:**
1. Root, then the feet: each foot target becomes an ankle target through foot roll about the ball of the foot.
2. Hips over the base of support (`w` and `offset`), then pelvis rotation, then the trunk split over spine and chest.
3. Eyes on the ball: neck 35 percent, head 65 percent, inside the head limits.
4. Legs: two-bone IK to each ankle, knee toward the foot; the heel rises by itself if the leg cannot reach.
5. Right arm with the racquet. The arm has one free movement that real players use all the time: the elbow can swing around the line from shoulder to wrist. The solver searches that swivel, small rolls of the face about the shaft, and (at contact) small changes of the shaft direction, and picks the pose with the wrist and forearm inside their limits. Priority: at contact the sweet spot stays on the ball; elsewhere the grip position; then the shaft direction; then the face. What the wrist still cannot do is clamped to the limit.
6. Left arm: on the handle (its palm faces the other way) or free and relaxed (a neutral wrist, bent at most 35 degrees toward its aim).
7. Ears in the signature pose plus the clip's ear control.

**How a clip is built (v2.1).** Solving the arm afresh on every frame made the racquet and the bat twitch: where a pose sat at the edge of the wrist's range, neighbouring frames could pick different arm configurations. The baker now works the way an animator keys a swing:
1. The arms are solved only at the authored key frames and at contact, in order, with a strong preference for the previous key's elbow swivel, face roll and shaft choice (so neighbouring keys share one arm configuration whenever the wrist allows it). A clamped forearm twist keeps the side it was on; it never flips from +85 to -85 degrees.
2. Every frame, the body, legs and eyes are solved from the controls (smooth inputs, unique analytic leg IK, feet planted). The arm joints are interpolated between the solved key poses as rotations (aligned quaternions on monotone cubic curves), then held inside the wrist and forearm limits by a continuous clamp.
3. A left paw that is fully on the handle (two-handed backhand, bat) is re-solved every frame so it stays on the handle; while it joins or leaves the handle it is interpolated, so it does not jump.
4. The racquet or bat orientation in the controls is one rotation track (aligned quaternions), not two direction vectors interpolated separately: between keys that differ by a large angle, separate vectors pass near zero and the direction swings.

**Kinetic chain timing.** In the swing window of a stroke the pelvis and trunk tracks are read 3 and 1.5 frames ahead of the arm (100 ms and 50 ms at 30 fps). The hips start the forward swing, the trunk follows, and the racquet comes last: the proximal-to-distal sequence that drives racquet speed in real players (sources 1 and 3).

**Secondary motion.** After the body is solved, the engine measures the acceleration of each ear root in the head frame and of the tail root in the hip frame, and runs damped springs (ears: three segments at 4.2, 3.4 and 2.7 Hz, softer toward the tip, damping 0.32; tail at 3 Hz). The result is baked into the clip. Looping clips run the springs for three loops so the loop has no seam.

**Metrics** (in `scout_anims.json` per clip, and per frame in `renders/clip_metrics.json`): the largest wrist flexion, deviation and forearm twist after the limits, how far the clip asked beyond the limits, grip and sweet-spot error, arm reach used, knee flexion, foot error, and the contact point (in Blender and in glTF axes).

## 4. The sport model

What each clip encodes. The values are scaled to Scout's body; the order and the shape of each movement follow the coaching and biomechanics sources.

**Forehand** (open stance, topspin), 42 frames, contact at frame 23:
- Ready, then the right foot steps out and loads (weight 0.66 on the right, hips drop 0.11 m).
- Unit turn: pelvis 45 degrees, shoulders 85 degrees (X-factor 40), racquet up and back, left paw points across at the ball.
- Racquet drop below the hand ("pat the dog").
- Forward swing led by the hips (100 ms lead), then the trunk; contact in front of the right hip with the sweet spot on the ball, eyes on the contact point.
- Pronation through the ball (forearm twist), the right heel rises as the hips rotate, finish over the left shoulder with the left paw catching the throat, the back toe drags.

**Two-handed backhand**, 42 frames, contact at frame 23: the right foot steps across, unit turn to the left with both paws on the handle (left paw above), drop, the left arm drives through contact in front of the right hip, finish over the right shoulder, the back heel lifts.

**Backhand slice** (one-handed), 40 frames, contact at frame 23: the right foot steps across, the shoulders turn fully side-on with the racquet high behind the left shoulder and the left paw on the throat; a high-to-low swing with an open face; contact in front of the right foot; the hips stay closed (a smaller hip lead than the drives); the left arm goes back for balance; the follow-through extends toward the target.

**Forehand volley** and **backhand volley**, 24 frames each, contact at frame 13: at the net, from a lower ready position; a small shoulder turn and no backswing; the racquet head stays up; a short punch in front of the body while the opposite foot steps into the ball (left foot on the forehand, right foot across on the backhand); on the backhand the left paw guides the racquet back on the throat, then goes back for balance; a short follow-through and back to the net ready position.

**Smash**, 46 frames, contact at frame 27: turn side-on as the right foot drops back; the racquet goes straight up behind the head while the left arm points at the ball; trophy; racquet drop; a hop off both feet; contact high in front at full reach with the left arm pulled down; pronation; land on the left foot with the right leg kicking back; recover to ready. It shares the trophy and drop mechanics with the serve.

**Serve** (flat, deuce court), 56 frames, contact at frame 33: platform stance side-on; rock back; both arms drop together; toss arm fully up; trophy position with the knees bent and the trunk leaning back and tilted (sources 4 to 6: front knee about 60 to 65 degrees, trunk about 25 degrees at the trophy); racquet drop behind the back (maximum shoulder external rotation); leg drive into a hop; contact at full reach in front; pronation; landing on the left foot inside the court with the right leg kicking back.

**Split step**, 18 frames: load, a small hop on the toes, land wide on the balls of the feet, settle the heels. Timed in the game with the opponent's contact.

**Ready**, 24-frame loop: weight on the balls of the feet, a small bounce and sway.

**Batting stance**, 48-frame loop: side-on, feet either side of the crease line, knees flexed, head level and turned fully to the bowler, both paws on the handle (left on top), bat tapping behind the back toe.

**Cover drive**, 40 frames, contact at frame 25: high backlift with the face open; the front foot strides late to the pitch of the ball, landing just before impact with the ankle inside the line (source 7); head over the front knee (source 8); high front elbow; pelvis-thorax separation at the start of the downswing (source 9); contact under the eyes beside the front pad; bat face to cover; hands through to a high finish; the back toe drags.

**Low groundstrokes and side shuffles** (Smash):

| Clip | Frames | Contact or speed | What it encodes |
|---|---|---|---|
| `forehand_low` | 42 | contact 0.767 s at 0.32 m (0.46 m at 1.45x) | The forehand to a knee-high ball: deeper knee and hip bend, a lower drop, the racquet head below the wrist, the face a little open |
| `backhand_low` | 42 | contact 0.767 s at 0.33 m (0.48 m at 1.45x) | The two-handed backhand to a knee-high ball; two paws on the handle shorten the reach, so the body gets lower at contact |
| `shuffle_L`, `shuffle_R` | 9 loop | speed 0.762 (1.10 m/s at 1.45x), sideways | Facing the net, racquet ready: the lead foot reaches out, the trail foot closes, a small bounce, the weight near the middle. L moves toward Scout's left (+X) |

Tennis walk-backs after a point (`walkback_shake`, `walkback_strings`, `walkback_fist`, `walkback_shrug`, `walkback_bounce`; 48 frames each): an in-place walk at `speed` 0.444 with the racquet carried and a gesture over it (a head shake; the racquet up to look at and straighten the strings; a small low fist pump; a shrug with the paws turned out; two light bounces on the toes before the walk starts at events.walk 0.57 s). They end in step with `walk` frame 0.

The run cycles share one phase: the right foot lands at cycle fraction 0 and the left foot at 0.5 in `walk`, `run`, `sprint` and `run_bat`, so a renderer can cross-fade them at the same normalized time.

**Batting strokes for Sixes** (clip names are the sim's stroke names). All start from `bat_stance`, use the same trigger (a small back-and-across step at frame 4) and keep both paws on the handle. Clip space: the bowler is at -Y, the off side is -X, Scout's guard is at the origin.

| Clip | Frames | Contact | Footwork | What the stroke encodes |
|---|---|---|---|---|
| `fdef` | 36 | 23 | Front foot to the pitch | Small backlift, head over the front knee, the bat straight beside the front pad with the handle ahead of the blade (a dead bat), held |
| `bdef` | 36 | 23 | Back and across | Tall and side-on, high front elbow, the bat straight under the eyes in front of the back pad, held |
| `straight` | 40 | 25 | Front foot down the line | High backlift, full face down the line, contact beside the front pad, a high straight finish |
| `ondrive` | 40 | 25 | Front foot straighter, toe down the pitch | The hips open earlier than the cover drive, the face closes toward mid-on, finish over the left shoulder |
| `flick` | 36 | 23 | Front foot a little across | Straight bat, the wrists roll the face to square leg at contact in front of the pad, a low wristy finish |
| `glance` | 34 | 21 | Back foot back and a little across | Tall, the face turned to fine leg late in front of the hip, almost no follow-through |
| `cut` | 38 | 23 | Back and across | High backlift, the arms extend away from the body, an angled bat chopped down and out to point, the wrists roll to keep the ball down |
| `latecut` | 36 | 22 | Back and across | The ball is let past the body, then a late dab with an open face toward third man, no follow-through |
| `pull` | 38 | 23 | Back foot pivots, front foot opens | The chest turns square to the bowler, a horizontal bat at chest height in front of the body, face to midwicket, the bat wraps round |
| `hook` | 40 | 24 | Back and across inside the line | Head to the off side of the ball, a full turn, contact at head height later than the pull, face to fine leg |
| `bpunch` | 38 | 24 | Back and across, up on the toes | A vertical bat punched through cover with a short, checked follow-through |
| `slog` | 44 | 27 | Front leg cleared to the leg side | A very high backlift, the hips lead, a big arc under the ball with the face open to the sky, a full finish |
| `leave` | 40 | none | Front foot to the line, pads in line | Hands and bat high above the head, the eyes follow the ball past off stump. `events.ball_passes` (frame 19) replaces the contact |

Scout's contact heights follow his body: vertical-bat front-foot contacts at 0.13-0.19 m, back-foot at 0.24-0.27 m, the cut at 0.52 m, the late cut at 0.36 m, the pull at 0.70 m, the hook at 0.95 m. The runtime contact warp moves the sweet spot to the sim's ball, as for the tennis strokes. `contact_point_gltf` in `scout_anims.json` gives each clip's own contact point.

**Running** (for both games; in place, the game moves the root). Each cycle stores its ground `speed` in Scout metres per second at 1.0x scale: multiply by the draw scale for sim metres, and set the playback rate to the sim speed divided by that.

| Clip | Frames | Loop | Speed | What it encodes |
|---|---|---|---|---|
| `run` | 18 | yes | 0.92 | A jog: alternating steps with a short flight, fists swinging opposite the legs, ears back |
| `sprint` | 12 | yes | 3.41 | A rabbit bound: short ground contacts (22 percent of the cycle per foot), a long flight, a 30-degree lean, ears flat |
| `walk_brisk` | 14 | yes | 1.00 | A quick walk with a short double support |
| `backpedal` | 8 | yes | 1.50 | Tennis: stepping backwards facing the net, short quick steps on the balls of the feet, racquet in the ready carry |
| `run_carry` | 18 | yes | 0.92 | Tennis jog with the racquet held steady in the ready carry (no wag) |
| `sprint_carry` | 12 | yes | 3.41 | Tennis sprint: the left arm drives, the racquet arm stays bent with the head up |
| `stride` | 15 | yes | 2.10 | A purposeful run between the jog and the bound: a long stride with a short flight, the arms driving, a 22-degree lean |
| `run_bat` | 12 | yes | 3.41 | The sprint with the bat carried in the right paw, angled forward and down, the left arm driving |
| `run_turn` | 34 | no | | Two braking steps, a lunge with the bat grounded over the line (`ground`), a hop-turn of 180 degrees to the left in the air (`turn` to `pushoff`; the root yaw carries it, `root_yaw_deg` 180), then the first strides of `run_bat` |
| `run_dive` | 56 | no | | A flat launch (`launch`), the bat lands first (`bat_down`), then the belly (`land`); a slide, a push-up (`getUp`) and back to standing (`up`) |

Hips in the cycles: the engine puts the hips over a point between the ankles, set by the weight share. In a gait that point slides with the planted foot and jumps when the weight changes feet, so the hips slid about 0.2 m back and snapped forward on every step (Nelson: "the model jerks back and forth with each step"). The generator now sets the hip offset each frame to cancel that motion: the hips hold a steady fore-and-aft position against the root (measured range 0.000 on every cycle, `scripts/gait_probe.py`), with a smooth sideways sway of 1.4 cm, and the weight share changes smoothly. The shuffles hold the hips in the middle the same way, sideways.

Short legs set the gait. A leg reaches about 0.30 m, so a stride on the ground is short; speed comes from cadence and flight, which is how real rabbits run. In the dive, the bat lies flat on the ground beside the head because the right arm stretches out to the side: with the arm stretched straight ahead, the paw's wrist range cannot bring the bat level.

**Bowling** (`bowl_pace`, `bowl_spin`; in place, the game moves the root along the run-up). A rabbit's delivery is a leap. Scout's arm reaches 1.13 m standing tall, below the sim's release height (2.0-2.3 m, which is 1.38-1.59 m on his own scale at 1.45x). So he loads on the back foot side-on, springs (`takeoff`), releases at the top of the leap with the arm straight over the top and the chest turning to the batter (`release`), lands on the front foot (`plant`), follows through across the body and runs off. The flight times follow the rise at 1.45x (t = sqrt(2h/g)): the pace hips rise 0.32 m with 9 frames up and 9 down, the spin hips 0.24 m with 8 and 8. Release paw height: pace 1.45 m (2.10 m at 1.45x), spin 1.37 m (1.99 m). `release` stays at 1.3333 s from the start of the run-up and is the sync point and the hand-target event (`pre` = `post` = 0.14 for the release lock). Events (s): pace gather 0.73, coil 0.93, takeoff 1.03, release 1.33, plant 1.63, follow 2.10, settle 2.97; spin gather 0.87, coil 1.00, takeoff 1.07, release 1.33, plant 1.60, follow 1.97, settle 2.83.

**Fielding cast** (empty paws; event times from FIELD_ANIM.md, time = (frame + 1) / 30):

| Clip | Frames | Events | What it encodes |
|---|---|---|---|
| `field_ready` | 24 loop | | Ready crouch, paws low |
| `walk` | 24 loop | | Walk (`speed` 0.44), walking in and back |
| `pickup_throw` | 49 | reach, gather, hop, plant, cock, release 0.83, done | Pick up and crow-hop throw toward -Y; starts 0.1 s before the reach, as the Sixes pose code |
| `catch` | 34 | take 0.30, hug | Standing catch |
| `run_catch` | 36 | take 0.30, hug | Take at full pace, momentum steps |
| `high_catch` | 34 | take 0.37, land, celebrate | Dip, spring, take at the top |
| `boundary_catch` | 56 | take 0.30, teeter, steady, celebrate | Step back, teeter on the toes, steady, ball up |
| `dive_L`, `dive_R` | 56 | contact 0.40, land, getUp, recover | Side dive to stop (L = Scout's left, +X) |
| `dive_catch_L`, `dive_catch_R` | 56 | contact 0.40, land, getUp, recover | The same with the hug |
| `slide` | 56 | slide, sweep 0.47, getUp, recover | Feet-first slide, the right paw sweeps |
| `fumble` | 34 | contact, gather | Ball off the paws, second gather |
| `drop` | 54 | take 0.30, groan | Paws burst open, juggle, paws to the head |
| `groan`, `dejected`, `celebrate` | 36, 40, 36 | groan, down, top | Reactions |
| `keeper_crouch`, `keeper_up` | 24 loop | | Keeper standing back and standing up |
| `keeper_take` | 30 | take 0.20, hug | Rise, soft hands, hug |
| `ump_stand` | 48 loop | | Umpire, paws clasped |
| `signal_four`, `signal_six`, `signal_out`, `signal_wide` | 45 | signal 0.37 | Umpire signals (names as the Sixes cast code expects) |
| `backing_up` | 40 | release 0.83 | Non-striker backing up with the bat |
| `walk_bat` | 24 loop | | Walk with the bat |
| `call_no` | 36 | up 0.27, hold 0.43, down 0.97 | "No run": the left paw out, palm to the partner, a firm push; legs only shift weight, so it plays over braking |
| `run_slide_bat` | 32 | bat_down 0.33, over 0.43, lift 0.57 | Making the ground without a dive: a long last stride, the bat toe slides over the crease, run on through. `speed` 3.41 is the run-in (frames 1-8) and the run-on (frames 21-32); during the slide (frames 9-16) the planted foot moves at about 1.1, so the root slows there |
| `bowled_react` | 84 | look 0.30, drop 1.17, turn 1.70 | Look back at the stumps, the head drops, the bat to the carry, turn 180 degrees (`root_yaw_deg`) and walk off. A bat tucked under the arm needs about 90 degrees of wrist bend, past the 70-degree limit |
| `caught_react` | 96 | watch 0.23, held 0.90, walk 1.97 | Watch the ball up, slump when held, a bat swish, turn 180 degrees and walk off |
| `adjust_gloves`, `wipe_brow`, `tap_pads` | 60, 54, 60 | grab 0.37, wipe 0.57, strap 0.57 | Between-ball moves; start and end in the bat-carry stand |
| `take_guard` | 96 | guard 0.50, look_umpire 0.83, mark 1.37, look_field 2.03, ready 2.97 | From the carry stand into the stance, look at the umpire, scrape the mark, look round the field; ends in the batting stance |
| `watch_through` | 48 | follow 0.23, back 1.17 | From the stance, the head follows the ball through to the keeper and back |
| `dive_drop_L`, `dive_drop_R` | 72 | contact 0.40, nearMiss 0.47, land, getUp, recover, groan 1.90 | The dive without the hug: the ball bursts out of the paws, land spread, slap the turf, get up, paws on the head |
| `slide_miss` | 60 | slide, miss 0.47, getUp, groan 1.50 | The slide, an empty sweep, a look back after the ball, a slap at the turf, get up, paws on the head |
| `celebrate_bat` | 72 | raise 0.57, wave 1.03, lower 1.90 | Raised bat for a fifty: bat and other paw up, a turn to the crowd with two waves, bat down (hold between wave and lower for longer) |

Catch and throw events are hand-target events: pass the sim's ball with `hand: 'both'` for catches, `'R'` for the throw release. The keeper's gloves are the game's own meshes on `handL` and `handR`.

## 5. Results (v4 build of 2026-10-21)

From `scout_anims.json` and `renders/clip_metrics.json`. Wrist columns are the largest values in the clip, every frame (limits: flexion 70, deviation 30, twist 85). The contact error is how far the sweet spot misses the solved contact target at the contact frame. "Asked over" is how far any key pose still asks beyond those limits after re-authoring (v2 asked up to 59 degrees over). The left paw error is how far the free or top paw falls short of its target.

| Clip | Frames | Contact | Contact error (cm) | Wrist flex / dev / twist (deg) | Asked over (deg) | Left paw short (cm) | Knee max (deg) | Foot error (cm) |
|---|---|---|---|---|---|---|---|---|
| `ready` | 24 | - | - | 20 / 3 / 58 | 0 | 0.1 | 95 | 0.0 |
| `split_step` | 18 | - | - | 16 / 29 / 32 | 0 | 0.2 | 99 | 0.0 |
| `forehand` | 42 | 23 | 0.1 | 68 / 30 / 85 | 5 | 4.0 | 114 | 0.0 |
| `backhand` | 42 | 23 | 0.1 | 70 / 30 / 85 | 2 | 3.8 | 109 | 0.0 |
| `backhand_slice` | 40 | 23 | 0.1 | 68 / 30 / 85 | 0 | 4.5 | 110 | 0.0 |
| `volley_fh` | 24 | 13 | 0.1 | 64 / 30 / 85 | 0 | 0.1 | 103 | 0.0 |
| `volley_bh` | 24 | 13 | 0.1 | 60 / 29 / 85 | 0 | 0.1 | 106 | 0.0 |
| `serve` | 56 | 33 | 0.1 | 69 / 30 / 79 | 0 | 0.1 | 124 | 0.0 |
| `smash` | 46 | 27 | 0.1 | 70 / 30 / 83 | 1 | 0.1 | 124 | 0.8 |
| `bat_stance` | 48 | - | - | 66 / 10 / 60 | 0 | 0.1 | 94 | 0.0 |
| `cover_drive` | 40 | 25 | 0.8 | 68 / 30 / 85 | 5 | 1.2 | 118 | 0.2 |
| `fdef` | 36 | 23 | 0.1 | 70 / 30 / 85 | 0 | 2.4 | 136 | 0.0 |
| `bdef` | 36 | 23 | 0.1 | 67 / 30 / 84 | 0 | 0.2 | 92 | 0.0 |
| `straight` | 40 | 25 | 0.1 | 66 / 30 / 85 | 2 | 0.5 | 121 | 0.0 |
| `ondrive` | 40 | 25 | 0.1 | 67 / 30 / 85 | 1 | 3.5 | 120 | 0.0 |
| `flick` | 36 | 23 | 0.6 | 70 / 30 / 85 | 1 | 0.8 | 124 | 0.0 |
| `glance` | 34 | 21 | 0.2 | 70 / 30 / 81 | 1 | 0.2 | 94 | 0.0 |
| `cut` | 38 | 23 | 0.1 | 68 / 30 / 84 | 0 | 0.4 | 92 | 0.0 |
| `latecut` | 36 | 22 | 0.1 | 70 / 30 / 82 | 0 | 3.2 | 92 | 0.0 |
| `pull` | 38 | 23 | 0.1 | 66 / 30 / 85 | 1 | 0.1 | 99 | 0.0 |
| `hook` | 40 | 24 | 0.1 | 70 / 30 / 84 | 0 | 0.1 | 92 | 0.0 |
| `bpunch` | 38 | 24 | 0.9 | 69 / 30 / 85 | 0 | 0.3 | 94 | 0.0 |
| `slog` | 44 | 27 | 0.1 | 66 / 30 / 85 | 0 | 3.2 | 124 | 0.0 |
| `leave` | 40 | - | - | 66 / 30 / 85 | 1 | 4.3 | 116 | 0.0 |

The smash foot error (0.8 cm) is the right foot in frames 34-35, where the right leg is straight as it kicks back after the landing. The foot slides less than 1 cm.

Smoothness (v2.1), from `scripts/jitter.py`: the largest frame-to-frame acceleration of the racquet or bat head, in cm per frame squared, away from contact. The four new clips were measured on the v4 build. v2 solved the arm afresh every frame; v2.1 solves the key poses and interpolates the arm joints.

| Clip | v2 | v2.1 | Where the v2.1 peak is |
|---|---|---|---|
| `ready` | 0.30 | 0.31 | the bounce (already smooth in the clip; the jitter seen in the viewer came from the bind-pose reset, fixed in section 6) |
| `split_step` | 26.7 | 5.2 | the hop |
| `forehand` | 58.4 | 29.6 | the racquet drop |
| `backhand` | 104.3 | 29.2 | the racquet drop |
| `serve` | 83.9 | 69.8 | the drive up out of the racquet drop, the fastest real moment of a serve |
| `bat_stance` | 13.9 | 0.40 | the bat tap |
| `cover_drive` | 77.2 | 37.3 | the downswing into contact |
| `backhand_slice` | new | 23.7 | the takeback high behind the left shoulder (frame 8) |
| `volley_fh` | new | 7.9 | the punch into contact |
| `volley_bh` | new | 8.5 | the punch into contact |
| `smash` | new | 50.0 | the drive up out of the racquet drop (frame 23), as on the serve |
| batting strokes (13) | new | 29-58 | the backlift (frame 8) on most strokes; the downswing into the block on `fdef` (40) and `bdef` (39); the finish on `slog` (58). The cover drive peaks at 37 |

Runtime contact warp, measured in `viewer.html` (three.js r170) at the contact time:

| Ball moved from the clip's contact point | Miss without the warp | Miss with the warp | Feet moved |
|---|---|---|---|
| 0 cm (forehand, backhand, serve, cover drive) | 0.0 cm | 0.0 cm | 0 cm |
| 9-14 cm (backhand, serve, cover drive) | 9-14 cm | 0.0 cm | 0 cm |
| 19 cm (forehand, lower and further in front) | 18.7 cm | 8.8 cm | 0 cm |
| 24 cm (forehand, higher and wider) | 23.5 cm | 6.4 cm | 0 cm |

Beyond about 15 cm the arm reaches its limit (Scout's reach is short): the game should choose a different clip (a low or a wide variant) or start the stroke from a different spot. The renders of every clip are in `renders/clip_<name>.png`.

## 6. Layer 3: runtime (`runtime/scout_rig.js`)

```js
import { ScoutRuntime } from './runtime/scout_rig.js';
const rt = new ScoutRuntime(THREE, gltf.scene, meta);   // meta = scout_anims.json
// every frame
rt.restore('forehand');                               // undo last frame's layers (see the note below)
mixer.update(dt);
rt.apply(dt, { clip: 'forehand', time: action.time, contactTarget: ballAtContact, lookTarget: ballNow });
```

Two three.js facts this protocol handles (both found by measuring, not assumed):
- **The mixer only writes changed values.** `THREE.PropertyMixer` skips a bone when its mixed value did not change since the last write. Anything that edits bones after `mixer.update()` (IK, look-at, springs) must therefore put the mixer's own output back before the next update. `apply()` snapshots that output; `restore(clip)` puts it back, and skips the first frame of a new clip, when three.js resets and re-saves its bindings. Resetting to the bind pose every frame is wrong: a held channel (ears, a planted foot) would stay at the bind pose.
- **The glTF clock.** The exporter puts Blender frame f at t = f / 30, so frame 1 plays at 0.033 s. Use `contact_time` from `scout_anims.json` (seconds on the glTF clock), not the frame number. One frame early is about 15 cm of racquet travel at contact.

- **Contact warp.** In a bell from 0.30 s before to 0.20 s after the clip's contact time, the offset between the clip's sweet spot at contact (`contact_point_gltf`) and the sim's contact point is applied: up to 35 percent by the hips (with leg IK, so the feet stay planted; the share backs off if a leg could not reach its foot) and the rest by the arm (two-bone IK, the racquet keeps its orientation). The offset is capped at 0.45 m; beyond that the game should pick another clip (a lower or a wider stroke). For two-handed clips both paws move.
- **Body guard (in the contact warp and the hand targets).** Before the arms reach, each paw target is tested against Scout's torso, measured as the Sixes stance check measures it: every second skinned body vertex whose largest weight is hips, spine, chest or neck; for the paw's height slice (0.05 m) and direction (a 20 degree cone), the furthest torso vertex is the surface. The warp never pulls the paws toward the spine: that part of the offset is dropped before the hips and arms move (a ball close to the body is met a little short). A target inside the surface plus `bodyMargin` (0.02 m) moves straight out to it, and both paws move by the larger push, so a bat keeps its shape. A last pass after the look tests where the wrists and the grip socket ended and reaches both arms out again if one is inside; it runs when a warp acted, and on every clip with `bodyGuardAlways: true` (Sixes sets it for both batters). The bat then misses the sim's point by that much (`rt.lastGuard`, in metres) rather than pass through the belly. `bodyGuard: false` turns it off.
- **Hand targets.** `apply(dt, { clip, time, handTargets: [{ event, hand, target, pre, post }] })` does the same warp for a named event in the clip's `events`: `hand` is `'R'`, `'L'` or `'both'` (the midpoint of the paws), `target` is the sim's ball in world space, and the bell runs from `pre` seconds before the event to `post` seconds after it (defaults 0.30 and 0.20). Each event in `scout_anims.json` stores both paw positions (`hand_R_gltf`, `hand_L_gltf`) for this. `warpHand(clip, time, hand, event, target, pre, post)` is the same call on its own. Use it for catches and throws, and for the bowler's release lock (`pre` and `post` 0.14). Measured in `viewer.html`: one paw reaches targets up to 19 cm away with at most 7 cm of miss; both paws together miss more when the arms are already at full stretch.
- **Eyes on the ball** through the neck and head, inside the head limits.
- **Ear and tail springs** with the same constants as the baked springs, driven by the real motion of the player in the game (runs, stops, turns).
- `viewer.html` shows all three: pick a stroke, move the ball with the sliders, and Scout hits it.

Files for the games: `scout.glb` (full model and clips), `scout_lod1.glb` and `scout_lod2.glb` (mesh only), `scout_clips.glb` (clips only; bind it to any LOD, the bone names are identical), `scout_anims.json`, `runtime/scout_rig.js`.

The body mesh carries a float attribute `_OUTLINE` (0..1; three.js loads it as `geometry.attributes._outline`). Multiply the outline hull's push-out by it, and the rim light too: it is 0 inside creases (armpits, between the legs, ear roots), where a full-width line or rim shows as a sliver, and 1 everywhere else. `viewer.html` shows both (`makeHull`, `toonFrom`).

How the games should use it:
- **Smash:** the sim already knows the contact tick, point and stroke. Start the clip so its `contact_time` lands on the contact tick, and pass the sim's contact point as `contactTarget`. Drive running and shuffles from the sim (root motion is in place for these), and fire `split_step` on the opponent's contact.
- **Sixes:** the batting IK in `applyFrame` can be replaced by the clips plus the warp (the bat is on `hand_R_prop`, the top paw is solved by the warp as well). Sixes needs the retarget notes in `NOTES.md` section 9 for its own FK code.

## 7. Adding or changing a clip

1. Add a dict to `scripts/scout_clips.py` (copy the closest clip). Put keys at the phases a coach would name (ready, unit turn, drop, contact, extension, finish, recover). Mark `contact` and give the `chain` window. Key the left paw's `two` blend explicitly at every phase where it should stay off or on: a blend keyed only far apart ramps slowly through the whole stroke and drags the free paw toward the handle.
2. Run `CLIPS=name Blender -b --python scripts/key_report.py`. It lists every key with how far it asked beyond the joint limits, the paw's shortfall, the foot error, and the pose the solver actually reached.
3. Re-author: fix the coaching intent in `scout_clips.py` where the key is simply wrong (a foot beyond leg reach, a bat through the ground), then run with `WRITE=1`. That projects each remaining clamped key (and the contact key) onto the nearest pose Scout can reach and stores it in `scripts/scout_clips_tuned.json`, which overrides the authored values at those key frames only. The authored file keeps the intent; the JSON keeps the fit.
4. Check smoothness with `REBAKE=name Blender -b --python scripts/jitter.py`. It reports the largest frame-to-frame acceleration of the racquet or bat head, the left paw and an ear tip, away from contact, against the clip's median. A twitch shows as a spike several times the median that is not the swing into contact. `PATHCLIP=name` prints the head velocity per frame: a twitch reverses direction from one frame to the next.
5. Run `build_scout.py`, `export_split.py` (the per-game clip files) and `render_sheets.py`.

## 8. What would make it more accurate

- **Reference video per stroke.** Slow-motion side and front footage of one model player per stroke (for example a modern open-stance forehand), traced at the key phases, would replace my phase values with measured ones. The controls in section 3 are the same numbers a coach reads from video.
- **Motion capture, retargeted.** Licensed motion capture of a tennis player and a batter can drive this rig: the trunk, arm and racquet rotations transfer directly; the feet and hips are re-solved with the leg IK at Scout's scale. The solvers here are the retarget step. This needs a mocap source and licence decision from Nelson.
- **A Blender control rig** for an animator who wants to hand-key polish (IK feet with heel and toe pivots, a racquet control) on top of the baked clips.

## Sources

1. Reid, Elliott and Crespo, mechanics of the tennis forehand (review): [jssm.org/jssm-12-225](https://jssm.org/jssm-12-225.xml>abst)
2. Forehand kinematics, elite and high-performance players: [jssm.org/jssm-09-643](https://www.jssm.org/jssm-09-643.xml-Fulltext)
3. Pelvis and trunk coordination and racket speed in the forehand: [peerj.com/articles/20321](https://peerj.com/articles/20321.pdf)
4. Tennis serve key-point kinematics, systematic review and meta-analysis: [PMC11260724](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11260724/)
5. Serve leg drive and finish types, elite juniors: [frontiersin.org fspor.2024.1432030](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1432030/pdf)
6. Serve kinematics: [frontiersin.org fspor.2024.1451174](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1451174/pdf)
7. Off-side front-foot drives in international batters: [research.usc.edu.au](https://research.usc.edu.au/esploro/outputs/journalArticle/Off-side-front-foot-drives-in-mens/99448906702621)
8. Cover drive technique (coaching guide): [itsonlycricket.com](https://www.itsonlycricket.com/?p=5124)
9. Loughborough batting biomechanics (power hitting, pelvis-thorax separation): [lboro.ac.uk](https://lboro.ac.uk/microsites/ssehs/biomechanics/cricket/batting.html)
