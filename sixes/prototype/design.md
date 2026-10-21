
## v0.8 changelog
- Pre-delivery routine (anim.js computeFrame). It is timed as a fraction of the run-up (tB = time to release), so it stays in sync for every bowler type and is a pure function of time. Sequence: two bat taps on the crease (u 0.08 to 0.38), initial lift with the toe toward slips (u 0.5 to 0.72), then the trigger and main back-lift at release.
- Ears: the head look-at is now roll-free (head up stays near world up). Ear bases are counter-rotated 50% toward world up. Springs have lower gain, a tighter clamp (±0.18 to 0.34 rad) and more damping. Ears trail and flop and no longer splay flat on drives.
- Belly slimmer and more teardrop-shaped (narrower lathe, z 0.86, smaller belly patch).
- Flick is the default control scheme. Classic is on K, or use ?scheme=classic.
- Straight and pull finishes raised toward the reference (hands over the front shoulder).
- Reference comparisons: ../art/refs/batting (internal only, see SOURCES.md). Pose viewer camera: ?vcam=az,h,dist,fov.
