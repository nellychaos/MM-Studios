#!/bin/sh
# Copy the files players need into a deploy folder outside the repo (default ~/scout-games-deploy/sixes).
# The .vercel link stays in that folder, so deploys never touch the repo.
set -e
cd "$(dirname "$0")/.."
OUT="${1:-$HOME/scout-games-deploy/sixes}"
mkdir -p "$OUT"
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} +
cp index.html lab.html manifest.webmanifest favicon.svg favicon-32.png apple-touch-icon*.png icon-*.png og.png "$OUT"/
cp -R launch "$OUT"/
cp config.js sim.js shotinput.js main.js menu.js render3d.js "$OUT"/
mkdir -p "$OUT/ui" && cp ui/*.js "$OUT/ui/" && { cp ui/*.css "$OUT/ui/" 2>/dev/null || true; }
mkdir -p "$OUT/assets" && cp -R assets/ui assets/audio assets/scout "$OUT/assets/" && cp assets/ui.css assets/audio.bundle.js assets/LICENSES.md "$OUT/assets/"
[ -d assets/fonts ] && cp -R assets/fonts "$OUT/assets/"
# shared modules: the MM Studios core at /core/, and the venue and kit modules at /smash/ (../ from the game's index.html resolves there on the site root)
mkdir -p "$OUT/core" && cp ../core/games.js ../core/mm-studios-core.js ../core/mm-studios-ui.js "$OUT/core/" && cp -R ../core/brand "$OUT/core/"
mkdir -p "$OUT/smash/assets" && cp ../smash/venue3d.js ../smash/kit3d.js "$OUT/smash/" && cp -R ../smash/assets/venues "$OUT/smash/assets/" && { cp -R ../smash/assets/kit "$OUT/smash/assets/" 2>/dev/null || true; }
# a static build has no API: every daily rule runs on the device, and no requests go out (menu.js reads window.SIXES_API, default false)
grep -q "SIXES_API === undefined ? false" "$OUT/menu.js"
printf '.env*\n.gitignore\n.vercel\n' > "$OUT/.vercelignore" # the CLI writes a token into .env.local on link: never upload it
rm -f "$OUT/.env.local"
cat > "$OUT/vercel.json" <<'JSON'
{
  "headers": [
    { "source": "/(.*)\\.(html|webmanifest)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] },
    { "source": "/", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] },
    { "source": "/(.*)\\.js", "headers": [{ "key": "Cache-Control", "value": "public, max-age=300, must-revalidate" }] },
    { "source": "/(.*)/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] },
    { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] }
  ]
}
JSON
echo "built $(du -sh "$OUT" | cut -f1) into $OUT"
