#!/bin/sh
# Copy the current Scout model and runtime from the art folder (the source of truth) into the game.
# The art folder is read from the main checkout, so this also works from a git worktree.
set -e
cd "$(dirname "$0")/.."
A="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)/art/scout"
# The game loads a mesh-only LOD (lod0 on desktop, lod1 on phones) plus the tennis clip file, which art/scout's
# export_split.py writes with every clip Smash plays (strokes, movement, dives, slide, reactions). scout.glb is the fallback.
cp "$A/scout.glb" "$A/scout_lod0.glb" "$A/scout_lod1.glb" "$A/scout_anims.json" assets/scout/
cp "$A/runtime/scout_rig.js" assets/scout/runtime/
cp "$A/scout_clips_tennis.glb" assets/scout/scout_clips.glb
echo "synced Scout from $A"
