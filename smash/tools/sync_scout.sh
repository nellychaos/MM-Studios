#!/bin/sh
# Copy the current Scout model and runtime from the art folder (the source of truth) into the game.
set -e
cd "$(dirname "$0")/.."
A=../art/scout
cp "$A/scout.glb" "$A/scout_lod1.glb" "$A/scout_anims.json" assets/scout/
cp "$A/runtime/scout_rig.js" assets/scout/runtime/
echo "synced Scout from $A"
