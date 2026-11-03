#!/bin/sh
# Builds the Scout Sixes share build (MM Studios): game files only, no sculpt data, no QA pages/shots/backups.
# In the scout-games repo: sixes/tools/make_dist_share.sh [out dir, default ~/scout-games-deploy/sixes]. Needs three@0.169.0 and esbuild@0.24
# in a node_modules on NODE_PATH. The deploy folder is outside the repo; its .vercel link stays there.
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd); REPO=$(cd "$HERE/.." && pwd)
P=${P:-$HERE/prototype}; D=${1:-$HOME/scout-games-deploy/sixes}; SHARE=$HERE/art/share
export NODE_PATH=${NODE_PATH:-/tmp/pp/node_modules}
mkdir -p "$D"; find "$D" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} +; mkdir -p "$D/assets/ui"
cd "$P"
HASH=$(cat config.js batpaths.js sim.js shotinput.js main.js src/*.js src/ui/*.js src/venues/*.js 2>/dev/null | (md5sum 2>/dev/null || md5) | cut -c1-7)
VER="v27.0-share · $(date +%Y-%m-%d) · $HASH"
# app3d bundle with the Blender sculpt stubbed out (v24 body only)
cat > /tmp/share_build.cjs <<'J'
const { build } = require(process.env.NODE_PATH + '/esbuild');
(async () => {
const stub = { name: 'no-sculpt', setup(b) {
  b.onResolve({ filter: /scout_sculpt_(data|tex)\.js$/ }, a => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ contents: /tex/.test(a.path) ? 'export const SCULPT_TEX = {};' : 'export const SCULPT_DATA = { ear: null };', loader: 'js' })); } };
await build({ entryPoints: ['src/app3d.js'], bundle: true, format: 'iife', minify: true, outfile: process.env.OUT, plugins: [stub],
  define: { 'process.env.ARMDBG': 'undefined' }, logLevel: 'warning', nodePaths: [process.env.NODE_PATH] });
})().catch(e => { console.error(e); process.exit(1); });
J
cp /tmp/share_build.cjs "$P/.share_build.cjs"; OUT="$D/app3d.bundle.js" node "$P/.share_build.cjs"; rm "$P/.share_build.cjs"
cp config.js batpaths.js sim.js shotinput.js main.js "$D/"
sed "s|window.SS_VERSION = window.SS_VERSION \|\| 'v23-share (dev)'|window.SS_VERSION = '$VER'|" index.html > "$D/index.html"
cp assets/textures.js assets/audio.bundle.js assets/ui.css assets/LICENSES.md "$D/assets/"
cp -r assets/lightmaps assets/audio assets/fonts assets/textures "$D/assets/"; [ -d assets/models ] && cp -r assets/models "$D/assets/" # the old glTF rabbits (?model=gltf) only
rm -f "$D"/assets/textures/*.md
cp -r assets/ui/logo "$D/assets/ui/"
cp assets/ui/mm-ears.png assets/ui/mm-ears-cream.png "$D/assets/ui/"  # publisher credit mark (never the wordmark)
cp "$SHARE"/favicon-32.png "$SHARE"/apple-touch-icon.png "$SHARE"/og.png "$SHARE"/icon-192.png "$SHARE"/icon-512.png "$D/"
cp "$SHARE"/apple-touch-icon-167.png "$SHARE"/apple-touch-icon-152.png "$SHARE"/icon-512-maskable.png "$SHARE"/icon.svg "$SHARE"/icon-maskable.svg "$D/"  # the Plate icons (option D, Nelson 2026-10-21; from art/icons/sixes)
mkdir -p "$D/launch" && cp "$SHARE"/launch/launch-*.png "$D/launch/"  # v26.1 iOS home-screen launch images
cp manifest.webmanifest "$D/"  # v25.1 Scout Sixes
# the service worker: its VERSION carries the commit, so each deploy starts fresh caches (the Smash pattern)
if [ -n "$VERCEL_GIT_COMMIT_SHA" ]; then V="sixes-$(echo "$VERCEL_GIT_COMMIT_SHA" | cut -c1-7)"; else V="sixes-$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- . || echo -dirty)"; fi; sed "s/const VERSION = 'sixes-dev'/const VERSION = '$V'/" sw.js > "$D/sw.js"
cat > "$D/vercel.json" <<'J'
{ "headers": [
  { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=86400" }] },
  { "source": "/(.*).js", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] },
  { "source": "/", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
  { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] } ] }
J
# the shared pieces: the Scout rig (assets/scout), the MM Studios core at /core/ and the venue textures at /smash/assets/venues/
# (../../core/ and ../../smash/ from the game's index.html resolve there on the site root)
cp -r assets/scout "$D/assets/"; [ -f "$D/assets/scout/scout_clips_cricket.glb" ] && rm -f "$D/assets/scout/scout_clips.glb" "$D/assets/scout/scout_clips_tennis.glb"; [ -f "$D/assets/scout/scout_lod0.glb" ] && rm -f "$D/assets/scout/scout.glb" # Sixes plays only the cricket clips (rig.js falls back to the full file)
mkdir -p "$D/core" && cp "$REPO"/core/mm-studios-infra.js "$REPO"/core/games.js "$REPO"/core/mm-studios-core.js "$REPO"/core/mm-studios-ui.js "$REPO"/core/mm-studios-guide.js "$REPO"/core/mm-studios-input.js "$REPO"/core/mm-studios-progress.js "$REPO"/core/mm-studios-rewards.js "$REPO"/core/mm-studios-telemetry.js "$REPO"/core/mm-studios-bests.js "$D/core/" && cp -r "$REPO"/core/brand "$REPO"/core/vendor "$D/core/" && mkdir -p "$D/core/audio" && cp "$REPO"/core/audio/mm-studios-audio.js "$D/core/audio/" && cp -r "$REPO"/core/audio/shared "$D/core/audio/" # the shared audio engine, crowd and menu music
mkdir -p "$D/smash/assets" && cp -r "$REPO"/smash/assets/venues "$D/smash/assets/"
cp shotlab.html "$D/"
printf '.env*\n.gitignore\n.vercel\n' > "$D/.vercelignore"; rm -f "$D/.env.local" # the CLI writes a token into .env.local on link: never upload it
find "$D" -name '*.bak*' -delete
! grep -rl "SCULPT_DATA = {" "$D" >/dev/null || { echo "sculpt data leaked"; exit 1; }
# Sixes's own files only: the bundle also carries the shared venue module's tennis text and the shared rig's comments
! grep -rIil "magicmarkets\|scout smash" "$D" --exclude-dir=core --exclude-dir=smash --exclude-dir=scout --exclude=app3d.bundle.js || { echo "old brand text in dist"; exit 1; }
! grep -il "magicmarkets" "$D/app3d.bundle.js" || { echo "MagicMarkets text in the bundle"; exit 1; }
grep -q '"SCOUT SIXES"' "$D/app3d.bundle.js" || { echo "the cricket boards lack SCOUT SIXES (venue3d)"; exit 1; }
# real ball brands only; event names such as Boxing Day are fine (Nelson 2026-10-21: ignore legal name checks, keep names unique and funny)
! grep -rIl "Kookaburra\|Dukes" "$D" --exclude-dir=core --exclude-dir=smash --include='*.js' --include='*.html' --include='*.css' || { echo "real ball brand names in dist"; exit 1; }
! ls "$D"/assets/ui/mm-wordmark* >/dev/null 2>&1 || { echo "wordmark shipped"; exit 1; }
echo "$VER"; du -sh "$D"; find "$D" -type f | wc -l
