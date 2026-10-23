#!/bin/sh
# Copy the current Scout model, clips and rig runtime from the art folder (the source of truth, art/scout/) into Sixes.
# The art folder is read from the main checkout, so this also works from a git worktree.
set -e
cd "$(dirname "$0")/.."
A="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/art/scout"
cp "$A/scout.glb" "$A/scout_lod1.glb" "$A/scout_lod2.glb" "$A/scout_anims.json" assets/scout/
cp "$A/runtime/scout_rig.js" assets/scout/runtime/
[ -f "$A/scout_clips.glb" ] && cp "$A/scout_clips.glb" assets/scout/
[ -f "$A/scout_lod0.glb" ] && cp "$A/scout_lod0.glb" assets/scout/ # the full mesh without clips
[ -f "$A/scout_clips_cricket.glb" ] && cp "$A/scout_clips_cricket.glb" assets/scout/ # Sixes loads the cricket clips only
echo "synced Scout from $A"
