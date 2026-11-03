#!/bin/sh
# Build the MM Studios site for ONE Vercel project: the hub, the core, the API and the three games, from the commit HEAD, into a clean
# folder outside the repo (default ~/scout-games-deploy/site). Each game is built by its own script (smash/tools/build_playtest.sh,
# sixes/tools/make_dist_share.sh) in a clean worktree, so the site never carries uncommitted files and the API's replay check
# runs exactly the game code the players get. Needs three@0.169.0 and esbuild@0.24 on NODE_PATH for the Sixes bundle.
# The .vercel link stays in the folder between builds.
#
# --ci: the Vercel git build (vercel.json buildCommand). Vercel checks out the pushed commit with no .git, so the build runs in the
# checkout itself and writes the static site to ./dist (vercel.json outputDirectory). The API is not copied: Vercel builds the
# functions from ./api in the checkout, where the replay modules find the game code at the same paths. three and esbuild come
# from the repo's devDependencies.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
sedi() { sed -i.bak "$1" "$2" && rm "$2.bak"; } # in-place sed on both macOS and Linux
if [ "$1" = "--ci" ]; then
  CI_BUILD=1; OUT="$ROOT/dist"; WT="$ROOT"; SHA=$(echo "${VERCEL_GIT_COMMIT_SHA:?the git build needs VERCEL_GIT_COMMIT_SHA}" | cut -c1-7)
  export NODE_PATH="$ROOT/node_modules"
  rm -rf "$OUT"; mkdir -p "$OUT"
else
  CI_BUILD=; OUT="${1:-$HOME/scout-games-deploy/site}"; SHA=$(git -C "$ROOT" rev-parse --short HEAD)
  WT=$(mktemp -d "${TMPDIR:-/tmp}/mms-site-XXXXXX"); trap 'git -C "$ROOT" worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
  git -C "$ROOT" worktree add --detach "$WT" HEAD >/dev/null
  mkdir -p "$OUT"; find "$OUT" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} +
fi

# the hub, the core and the API (the CLI upload carries the API; the git build makes it from ./api)
cp -R "$WT/index.html" "$WT/hub" "$WT/core" "$WT/privacy" "$OUT/"
# core/TELEMETRY.md: stamp the commit into the telemetry module, and the PostHog project key and host when the env var MMS_POSTHOG_KEY is
# set (Vercel: Production only). With no key the games send no analytics at all
TEL="$OUT/core/mm-studios-telemetry.js"
sedi "s|build: 'dev' };|build: '$SHA' };|" "$TEL" && grep -q "build: '$SHA' };" "$TEL"
if [ -n "$MMS_POSTHOG_KEY" ]; then
  PH_HOST="${MMS_POSTHOG_HOST:-https://us.i.posthog.com}"
  echo "$MMS_POSTHOG_KEY" | grep -Eq '^phc_[A-Za-z0-9_-]{20,80}$' || { echo "MMS_POSTHOG_KEY is not a PostHog project key (phc_...)"; exit 1; }
  echo "$PH_HOST" | grep -Eq '^https://[a-z0-9.-]+$' || { echo "MMS_POSTHOG_HOST must be an https host, for example https://us.i.posthog.com"; exit 1; }
  sedi "s|posthogKey: '', posthogHost: 'https://us.i.posthog.com',|posthogKey: '$MMS_POSTHOG_KEY', posthogHost: '$PH_HOST',|" "$TEL" && grep -q "posthogKey: '$MMS_POSTHOG_KEY'" "$TEL"
fi
rm -rf "$OUT/core/conformance.js" "$OUT/core/sandbox.html" "$OUT/core/parts.html" "$OUT/core/clubs-mock.html"
if [ -z "$CI_BUILD" ]; then
  cp -R "$WT/api" "$WT/package.json" "$WT/package-lock.json" "$OUT/"
  rm -rf "$OUT/api/test.js" "$OUT/api/social-test.js" "$OUT/api/replay-test.js" "$OUT/api/fixtures"
  # the CLI upload is already built: drop the git build's keys, or Vercel would run the build again in the folder
  node -e "const [a,b]=process.argv.slice(1),j=require(a);for(const k of ['buildCommand','installCommand','outputDirectory'])delete j[k];require('fs').writeFileSync(b,JSON.stringify(j,null,2)+'\\n')" "$WT/vercel.json" "$OUT/vercel.json"
fi

# Scout Smash, by its own build; on the site it uses the API next to it and the hub's /core/
(cd "$WT/smash" && sh tools/build_playtest.sh "$OUT/smash" >/dev/null)
sedi "s|api: false,|api: '/api/v1',|" "$OUT/smash/config.js" && grep -q "api: '/api/v1'," "$OUT/smash/config.js"
rm -rf "$OUT/smash/core" "$OUT/smash/.vercel" "$OUT/smash/.vercelignore" "$OUT/smash/vercel.json"

# Scout Sixes, by its own build; the same, plus the replay files the API loads (sixes/prototype/replay.js, config.js, batpaths.js, sim.js)
(cd "$WT/sixes" && sh tools/make_dist_share.sh "$OUT/sixes" >/dev/null)
sedi "s|<script src=\"../../core/games.js\"></script>|<script>window.SIXES_API = '/api/v1';</script><script src=\"../../core/games.js\"></script>|" "$OUT/sixes/index.html"
grep -q "window.SIXES_API = '/api/v1'" "$OUT/sixes/index.html"
rm -rf "$OUT/sixes/core" "$OUT/sixes/smash" "$OUT/sixes/.vercel" "$OUT/sixes/.vercelignore" "$OUT/sixes/vercel.json"
mkdir -p "$OUT/sixes/prototype" && cp "$WT/sixes/prototype/replay.js" "$WT/sixes/prototype/config.js" "$WT/sixes/prototype/batpaths.js" "$WT/sixes/prototype/sim.js" "$OUT/sixes/prototype/"

# Scout Swing: golf-v3/ is served at /swing/ (with its Scout files in assets/scout/), on Smash's pinned three.js (/smash/assets/vendor/,
# the same file for both games). /golf/ holds only golf/audio.js until Swing moves to the core audio engine. Every game script
# except the tests and the dev tools, so a new module can never be left out.
# The service worker carries the commit (the Smash pattern). Plus the replay files the API loads (golf-v3/rules.js, sim.js, holes.js, swing.js).
mkdir -p "$OUT/swing" "$OUT/golf" "$OUT/golf-v3"
(cd "$WT/golf-v3" && cp index.html manifest.webmanifest sw.js "$OUT/swing/" && for f in *.js; do case "$f" in test.js|solver.js|touch-sim.js|sw.js) ;; *) cp "$f" "$OUT/swing/" ;; esac; done && cp -R ui icons hdri audio assets "$OUT/swing/")
V="swing-$SHA"; sedi "s/const VERSION = 'swing-dev'/const VERSION = '$V'/" "$OUT/swing/sw.js" && grep -q "'$V'" "$OUT/swing/sw.js"
cp "$WT/golf/audio.js" "$OUT/golf/"
sedi "s|new URL('../golf-v3/audio/'|new URL('../swing/audio/'|" "$OUT/golf/audio.js" && grep -q "'../swing/audio/'" "$OUT/golf/audio.js"
sedi 's|"id": "/golf-v3/"|"id": "/swing/"|' "$OUT/swing/manifest.webmanifest" && grep -q '"id": "/swing/"' "$OUT/swing/manifest.webmanifest"
cp "$WT/golf-v3/rules.js" "$WT/golf-v3/sim.js" "$WT/golf-v3/holes.js" "$WT/golf-v3/swing.js" "$OUT/golf-v3/"

# Scout's clip and model files get content-hash names, and the games point at them (vercel.json caches them for a year)
node "$WT/tools/stamp_assets.mjs" "$OUT"

# on the site everything lives on https://mmstudios.games: the hub links by path, and Smash's share and invite links, and both games'
# link previews (og:url, og:image), name the site and not the games' own vercel.app addresses (those builds keep their own)
SITE=https://mmstudios.games
sedi 's|data-links="urls"|data-links="paths"|' "$OUT/index.html" && grep -q 'data-links="paths"' "$OUT/index.html"
sedi "s|shareUrl: 'https://scout-smash.vercel.app'|shareUrl: '$SITE/smash/'|" "$OUT/smash/config.js" && grep -q "shareUrl: '$SITE/smash/'" "$OUT/smash/config.js"
sedi "s|https://scout-smash.vercel.app/|$SITE/smash/|g" "$OUT/smash/index.html"
sedi "s|https://scout-sixes.vercel.app/|$SITE/sixes/|g" "$OUT/sixes/index.html"
sedi "s|https://mm-golf-preview.vercel.app/golf-v3/|$SITE/swing/|g" "$OUT/swing/index.html"
! grep -lE "https://[a-z0-9-]+\.vercel\.app" "$OUT/index.html" "$OUT/smash/index.html" "$OUT/smash/config.js" "$OUT/sixes/index.html" "$OUT/swing/index.html" || { echo "an old vercel.app address is left in the site pages"; exit 1; }

# what the site is, and what Vercel must never upload
printf '{ "commit": "%s", "built": "%s" }\n' "$SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUT/build.json"
printf '.env*\n.gitignore\nnode_modules\n*.md\n' > "$OUT/.vercelignore"
# checks: the API loads the games' replay code from the site layout, and every file the pages ask for is there
if [ -n "$CI_BUILD" ]; then API="$ROOT/api"; else API="$OUT/api"; fi
node -e "require('$API/_lib/replay/smash.js'); require('$API/_lib/replay/sixes.js'); require('$API/_lib/replay/swing.js')" || { echo "the API cannot load the games' replay code"; exit 1; }
for f in index.html privacy/index.html core/mm-studios-infra.js core/mm-studios-core.js core/mm-studios-telemetry.js core/vendor/meshopt_decoder.module.js core/brand/mm-studios.css core/brand/favicon-32.png smash/index.html smash/assets/scout/scout_clips.mo.glb sixes/assets/scout/scout_clips_cricket.mo.glb smash/sw.js sixes/index.html sixes/app3d.bundle.js sixes/sw.js smash/assets/venues swing/index.html swing/sw.js swing/game.js swing/ui/ui.js swing/input.js swing/presets.js swing/assets/scout/scout_clips_golf.mo.glb swing/assets/scout/scout_lod1.glb smash/assets/vendor/three-0.170.0/build/three.module.min.js golf/audio.js; do [ -e "$OUT/$f" ] || { echo "missing in the site: $f"; exit 1; }; done
[ -e "$API/v1.js" ] || { echo "missing: api/v1.js"; exit 1; }
[ -n "$CI_BUILD" ] || ! ls "$OUT"/api/*.js | grep -v "/v1.js$" || { echo "a stray function in api/"; exit 1; }
echo "Built $OUT from $SHA ($(du -sh "$OUT" | cut -f1))."
[ -n "$CI_BUILD" ] || echo "Preview: cd $OUT && vercel deploy        Production: cd $OUT && vercel deploy --prod"
