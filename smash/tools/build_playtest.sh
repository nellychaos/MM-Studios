#!/bin/sh
# Copy the files players need into a deploy folder outside the repo (default ~/scout-games-deploy/smash).
# The .vercel link stays in that folder, so deploys never touch the repo.
set -e
cd "$(dirname "$0")/.."
OUT="${1:-$HOME/scout-games-deploy/smash}"
mkdir -p "$OUT"
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} +
cp index.html manifest.webmanifest lab.html sw.js "$OUT"/
# the service worker caches carry the commit, so each deploy starts fresh caches
V="smash-$(git rev-parse --short HEAD)$(git diff --quiet HEAD -- . || echo -dirty)"; sed -i '' "s/const VERSION = 'smash-dev'/const VERSION = '$V'/" "$OUT/sw.js" && grep -q "$V" "$OUT/sw.js"
# every game script except the tests, so a new module (cast3d.js, tutorial.js, ...) can never be left out of the build
for f in *.js; do case "$f" in test.js|sw.js) ;; *) cp "$f" "$OUT"/ ;; esac; done # sw.js is copied and stamped above
cp -R assets "$OUT"/
# the MM Studios core, at /core/ next to the game (../core/ from the game's index.html resolves there on the site root)
mkdir -p "$OUT/core" && cp ../core/games.js ../core/mm-studios-core.js ../core/mm-studios-ui.js ../core/mm-studios-guide.js ../core/mm-studios-progress.js "$OUT/core/" && cp -R ../core/brand ../core/audio "$OUT/core/"
# a static build has no API: every daily rule runs on the device, and no requests go out
sed -i '' "s|api: '/api/v1',|api: false,|" "$OUT/config.js" && grep -q "api: false," "$OUT/config.js"
printf '.env*\n.gitignore\n.vercel\n' > "$OUT/.vercelignore" # the CLI writes a token into .env.local on link: never upload it
rm -f "$OUT/.env.local"
cat > "$OUT/vercel.json" <<'JSON'
{
  "headers": [
    { "source": "/(.*)\\.(html|webmanifest)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] },
    { "source": "/", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] },
    { "source": "/(.*)\\.js", "headers": [{ "key": "Cache-Control", "value": "public, max-age=300, must-revalidate" }] },
    { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] },
    { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] }
  ]
}
JSON
echo "built $(du -sh "$OUT" | cut -f1) into $OUT"
