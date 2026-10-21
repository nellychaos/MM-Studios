# Rabbit bowler — animation approach (recommendation)

## What's built (v15 cast pass)
`src/bowler.js`: one white-rabbit bowler (fielding side, same rig + toon look as the fielders, 1.18x scale so the hand reaches a real release height).
- **Authored key-pose timeline**, two variants:
  - **Pace:** 7 m/s run-up, gather/bound (32 cm air), side-on back-foot coil, front-foot plant, release just past vertical, long follow-through veering off the pitch.
  - **Spin:** 3 m/s skip-walk, small hop, more front-on coil, wristier release (hand turned), short pivoting follow-through.
- **Driven only by the sim's release tick:** `tr = (tick - releaseTick)/hz`. Every phase is a fixed offset from release, so it syncs with any `runupS` or bowler.
- **Release lock:** a ±0.14 s bell pulls the bowling hand onto the sim release point (x 0.6, y releaseY, z releaseZ). The ball leaves the hand you see. A red/white ball is held in the hand until release (it uses the venue's ball colour).
- **Arm path:** the bowling arm angle increases steadily: pendulum down, back, over the top, then down across the body. It never swings backwards through a blend.
- **Read-only:** no sim or camera code was touched. Sheets: `shots/cast_bowler-pace.png` and `shots/cast_bowler-spin.png`. Debug: `window.__BOWLER_KIND` / `__BOWLER_TR` freeze a pose.

## Why this option
| Option | Quality | Cost | Risk |
|---|---|---|---|
| **A. Authored key poses on the shared procedural rig (chosen)** | Good silhouette, readable; stylised | Low. Tune numbers in one file | Some stiffness between keys |
| B. Mocap/retarget a real bowling clip (e.g. Mixamo or Rokoko) onto the 33-bone rig | Most natural | Medium-high. Retarget, clean-up, rabbit proportions | Licensing; rabbit limbs ≠ human |
| C. Hide the action (cut to the batter's view at release, bowler mostly off-screen) | n/a | Lowest | Feels cheap; loses "read the hand" |
| D. Bowling machine | Easy | Lowest | Nelson wants a rabbit |

Recommendation: ship **A** now. The gameplay-critical part (hand position and timing at release) is exact, and the rest is about style. Later, upgrade the key poses by hand-keying in Blender on the same armature (Blender is on Nelson's Mac), or with a cleaned mocap pass, and export the clips as glTF animations. The game sync (tr-driven, with the release lock) stays the same.

## Camera / readability notes
- In the broadcast front-on view the bowler runs in from the camera side, off-line at x≈0.85. That keeps the ball and the hand visible against the far sightscreen.
- Black sightscreens in the white-ball venue and white sightscreens in Test venues keep the ball readable.
- If the bowler hides the release in a camera preset, the camera owner can raise the eye by about 0.5 m. I didn't change camera code here.

## Known gaps
- Left-arm and round-the-wicket bowlers aren't done; they'd be a mirror flag.
- No per-bowler action quirks yet. Signature pun actions, like a slingy "Dale Burrow" or a leaping "Jasprit Binkrah", would be a cheap layer on top of the keys.
- The feet aren't IK-planted, so there is slight foot slide in the plant frame.
