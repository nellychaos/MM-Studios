#!/bin/sh
# Build the MM Studios site for ONE Vercel project: the hub, the core, the API and both games, from the commit HEAD, into a clean
# folder outside the repo (default ~/scout-games-deploy/site). Each game is built by its own script (smash/tools/build_playtest.sh,
# sixes/tools/make_dist_share.sh) in a clean worktree, so the site never carries uncommitted files and the API's replay check
# runs exactly the game code the players get. Needs three@0.169.0 and esbuild@0.24 on NODE_PATH for the Sixes bundle.
# The .vercel link stays in the folder between builds.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="${1:-$HOME/scout-games-deploy/site}"
SHA=$(git -C "$ROOT" rev-parse --short HEAD)
WT=$(mktemp -d "${TMPDIR:-/tmp}/mms-site-XXXXXX"); trap 'git -C "$ROOT" worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
git -C "$ROOT" worktree add --detach "$WT" HEAD >/dev/null
mkdir -p "$OUT"; find "$OUT" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} +

# the hub, the core and the API
cp -R "$WT/index.html" "$WT/hub" "$WT/core" "$WT/api" "$WT/package.json" "$WT/package-lock.json" "$WT/vercel.json" "$OUT/"
rm -rf "$OUT/core/conformance.js" "$OUT/core/sandbox.html" "$OUT/core/parts.html" "$OUT/core/clubs-mock.html" "$OUT/api/test.js" "$OUT/api/replay-test.js" "$OUT/api/fixtures"

# Scout Smash, by its own build; on the site it uses the API next to it and the hub's /core/
(cd "$WT/smash" && sh tools/build_playtest.sh "$OUT/smash" >/dev/null)
sed -i '' "s|api: false,|api: '/api/v1',|" "$OUT/smash/config.js" && grep -q "api: '/api/v1'," "$OUT/smash/config.js"
rm -rf "$OUT/smash/core" "$OUT/smash/.vercel" "$OUT/smash/.vercelignore" "$OUT/smash/vercel.json"

# Scout Sixes, by its own build; the same, plus the replay files the API loads (sixes/prototype/replay.js, config.js, sim.js)
(cd "$WT/sixes" && sh tools/make_dist_share.sh "$OUT/sixes" >/dev/null)
sed -i '' "s|<script src=\"../../core/games.js\"></script>|<script>window.SIXES_API = '/api/v1';</script><script src=\"../../core/games.js\"></script>|" "$OUT/sixes/index.html"
grep -q "window.SIXES_API = '/api/v1'" "$OUT/sixes/index.html"
rm -rf "$OUT/sixes/core" "$OUT/sixes/smash" "$OUT/sixes/.vercel" "$OUT/sixes/.vercelignore" "$OUT/sixes/vercel.json"
mkdir -p "$OUT/sixes/prototype" && cp "$WT/sixes/prototype/replay.js" "$WT/sixes/prototype/config.js" "$WT/sixes/prototype/sim.js" "$OUT/sixes/prototype/"

# on the site everything lives on https://mmstudios.games: the hub links by path, and Smash's share and invite links, and both games'
# link previews (og:url, og:image), name the site and not the games' own vercel.app addresses (those builds keep their own)
SITE=https://mmstudios.games
sed -i '' 's|data-links="urls"|data-links="paths"|' "$OUT/index.html" && grep -q 'data-links="paths"' "$OUT/index.html"
sed -i '' "s|shareUrl: 'https://scout-smash.vercel.app'|shareUrl: '$SITE/smash/'|" "$OUT/smash/config.js" && grep -q "shareUrl: '$SITE/smash/'" "$OUT/smash/config.js"
sed -i '' "s|https://scout-smash.vercel.app/|$SITE/smash/|g" "$OUT/smash/index.html"
sed -i '' "s|https://scout-sixes.vercel.app/|$SITE/sixes/|g" "$OUT/sixes/index.html"
! grep -lE "https://[a-z0-9-]+\.vercel\.app" "$OUT/index.html" "$OUT/smash/index.html" "$OUT/smash/config.js" "$OUT/sixes/index.html" || { echo "an old vercel.app address is left in the site pages"; exit 1; }

# what the site is, and what Vercel must never upload
printf '{ "commit": "%s", "built": "%s" }\n' "$SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUT/build.json"
printf '.env*\n.gitignore\nnode_modules\n*.md\n' > "$OUT/.vercelignore"
# checks: the API loads both games' replay code from the site layout, and every file the pages ask for is there
node -e "require('$OUT/api/_lib/replay/smash.js'); require('$OUT/api/_lib/replay/sixes.js')" || { echo "the API cannot load the games' replay code from the site layout"; exit 1; }
for f in index.html core/mm-studios-core.js core/brand/mm-studios.css smash/index.html smash/sw.js sixes/index.html sixes/app3d.bundle.js sixes/sw.js smash/assets/venues api/v1.js; do [ -e "$OUT/$f" ] || { echo "missing in the site: $f"; exit 1; }; done
! ls "$OUT"/api/*.js | grep -v "/v1.js$" || { echo "a stray function in api/"; exit 1; }
echo "Built $OUT from $SHA ($(du -sh "$OUT" | cut -f1))."
echo "Preview: cd $OUT && vercel deploy        Production: cd $OUT && vercel deploy --prod"
