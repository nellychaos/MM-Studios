# Scout Smash kit: racquets and balls

Status: v1, 2026-10-21, at Nelson's request ("do the tennis racquets, in a similar style to Scout Sixes", "and the balls used"). Code: `smash/kit3d.js`. Preview: `art/kit/index.html` (serve the repository root, open `/art/kit/`; `?strings=gut` and the other string types). Sheet: `renders/kit_sheet.webp`.

## 1. The Sixes kit style, applied to tennis

Scout Sixes builds its kit the same way for every item (`~/scout-smash-v22/prototype/src/bats.js` and `ball_hero.js`). Smash now follows it:

| Sixes | Smash |
|---|---|
| Parody bat brands with original marks drawn in code | Parody racquet brands (CABBAGEHEAD, WILSNOUT, RABBOLAT, PRANCE) with original marks drawn in code: a cabbage, a carrot stalk in a burrow arch, a paw print, a rearing rabbit |
| A livery atlas on a toon-shaded blade, a ribbed grip texture, an outline in a deep shade of the livery | A livery atlas swept round the racquet head and throat, a ribbed grip wrap with a brand stripe, the string bed with a painted stencil, a world-space hull outline in a deep shade of the frame |
| `batHeroCanvas`: face and edge views for the menu, vector-crisp | `racquetHeroCanvas`: face and side views for the kit menu |
| One ball per ground, a lit WebGL ball hero with seams and a gold stamp | One ball per venue (SLAZENGRAZER, DUNLOPEAR, PENNE ARRABBIATA) and a SCOUT practice ball, a lit WebGL hero with felt sheen, the seam and an ink stamp |

## 2. Racquets

| Config key | Name | Livery | Beam |
|---|---|---|---|
| `carrot100` | Cabbagehead Speed MP 100 | White frame, black ink, raspberry accent, cabbage mark | 23 mm |
| `prohop97` | Wilsnout Pro Stalk 97 | Bottle green, cream ink, gold accent, stalk mark | 21.5 mm |
| `burrow100` | Rabbolat Pure Hare-o 100 | Charcoal, white ink, teal accent, paw mark | 26 mm |
| `ears110` | Prance Hyper Nibbler 110 | Sky blue, navy ink and accent, rearing-rabbit mark | 29 mm |

- **Shape from the spec sheet:** the head's string bed comes from `head` (square inches, aspect 1.32), so the 97 is visibly smaller than the 110. Mains and crosses come from `mains` and `crosses`.
- **The sweet spot stays put:** the string-bed centre sits 0.48 m along +Y from the grip centre, where `prop_racquet` had it, because the rig's contact warp aims that point at the ball (`contact_point_gltf`). The head grows round that centre, so the drawn racquets are 3-6% longer than `config.length`, which still drives the physics.
- **Strings show the setup:** poly is grey, multifilament white, gut honey, hybrid gut mains with poly crosses (`STRING_LOOK`).
- **Colours:** no frame uses the ball's yellow-green or brand orange (Scout holds the racquet; it must read against his fur). The livery colours are chosen away from the real models' trade dress.
- **The model:** a rounded-rectangle profile swept round the head (one closed ring) and down two throat arms (an open throat), an octagonal shaft and handle, a flared butt, and an elliptical string bed. Everything is one mesh on one atlas (frame livery, a grip tile, the string bed): the strings are cut out by alpha with alpha to coverage, so they stay soft far away. Measured: **2 draw calls** (the racquet and its outline hull), 8.0k triangles with the outline (`lod: 'hi'`, a 2048 x 1024 atlas) or 2.7k (`lod: 'lo'`, phones, a 1024 x 512 atlas).
- **Brings its own material and outline:** the Smash toon (the same ramp and rim as `toonFrom`) and a world-space hull; it does not need `toonFrom` or `hullMat` from `render3d.js`. It is a plain group (not skinned), so it works on any cloned skeleton, LOD1 included: attach it to that clone's `hand_R_prop`. It is built at the model's own scale, like `prop_racquet`, and scales with Scout's 1.45x.
- **The frame:** `+Y` from the grip centre toward the head, `+Z` the hitting face: the prop-socket frame of the Scout rig (`art/scout/ART_BRIEF.md` section 13). It attaches to `hand_R_prop` with no offset and sits where `prop_racquet` sat (checked side by side).
- **The look:** the Smash toon (two bands, shade 0.62, the rim) with a small stepped highlight on the frame, as the Sixes kit; the outline is a deep shade of each frame colour, as the Sixes bats.

## 3. Balls

| Style | Venue | Stamp ink | Mark |
|---|---|---|---|
| SLAZENGRAZER, 1 (`slazenhare`) | London SW19 (grass) | Bottle green | A rabbit grazing at a tuft |
| DUNLOPEAR, 2 (`dunhop`) | Melbourne (hard) | Black | A lop-eared rabbit's head |
| PENNE ARRABBIATA, 3 (`rabbolat`) | Paris (clay) | Terracotta | Two crossed penne quills |
| SCOUT, PRACTICE | Drills and the ball machine | Grey | Two ears |

- **One base texture for all:** `smash/assets/kit/ball_felt.webp` (1024 x 512, 150 KB) and `ball_felt_s.webp` (256 x 128, 10 KB), made by `scripts/gen_ball.py`: felt tone, the seam mask (the classic tennis-ball curve, 3.8 mm wide), and height. The stamps are drawn at runtime on the felt panel farthest from the seam. The felt's mean tone matches the ball colour, so at 6-10 px the ball reads as one bright ball.
- **In game:** `ballMaterial(THREE, surfaceKey, { mode })` (or a style id) is unlit (the ball keeps the highest contrast in the frame, STYLE.md 3.1) and keeps the dark 1.5 px ring from `decorateBall`. `spinBall` turns it round the sim's spin axis, with the rate capped at 22 rad/s, so the seam shows the spin's direction without strobing.
- **In menus:** `createBallHero` is a small lit WebGL ball: physical felt with sheen, a normal map from the felt height, neutral tone mapping (it keeps optic yellow saturated). It renders only while the page is visible.

## 4. Names

Nelson, 2026-10-21: "Ignore legal names issues, just make them unique, funny and not repetitive". No name part repeats across the Smash and Sixes kit: racquets CABBAGEHEAD, WILSNOUT, RABBOLAT, PRANCE; tennis balls SLAZENGRAZER, DUNLOPEAR, PENNE ARRABBIATA, SCOUT; bats KOOKALAUGHA, GRAY-NUZZLES, MRB; cricket balls BOOMERANG, BUCKS, NETTLES. Smash uses none of the Sixes pun stems (bun, hop, warren, burrow, carrot, whisker, fluff) in its kit. The ids and style keys did not change (`carrot100`, `slazenhare`, `hopaburra` and the rest), so no game code changes. All names live in `kit3d.js` (`RACQUET_LIVERY`, `BALL_STYLES`, `BAT_LIVERY`, `CRICKET_BALL_STYLES`).

## 5. Files

| Path | What |
|---|---|
| `smash/kit3d.js` | The module (racquets, heroes, balls) |
| `smash/assets/kit/ball_felt*.webp` | The ball base textures |
| `art/kit/scripts/gen_ball.py` | Makes the ball textures (Blender's Python: `/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 art/kit/scripts/gen_ball.py`) |
| `art/kit/scripts/shot.mjs` | Full-page headless screenshot of the preview |
| `art/kit/index.html` | The preview page |
| `art/kit/renders/` | The kit sheets |

## 6. Cricket kit (Scout Sixes)

Added 2026-10-21 at the request of the Sixes rebuild session (approved by Nelson). The Sixes v2 kit art (the old Sixes `src/bats.js` and `src/ball_hero.js`) is ported into `kit3d.js` with only the names changed, and rebuilt on the shared Scout rig. Preview: `art/kit/cricket.html`; sheet: `renders/cricket_sheet.webp`.

| Function | What |
|---|---|
| `buildBat(THREE, id, { lod })` | One of the three bats (`hopaburra` KOOKALAUGHA Kahuna Carrot, `greynibbles` GRAY-NUZZLES Scoop Thump, `mrb` MRB Big Dig; the ids of `sixes/config.js` `bats`) for `hand_R_prop`: the Sixes blade profile per bat (peak, depth, edge from the spec: `sweetPos` and `edgeMm`), the face, edge and back livery atlas, a ribbed grip. In the socket frame of `prop_bat`: the grip end at y -0.09, the shoulders at 0.235, the toe at 0.795, the face +Z, so the contact points of the batting clips are unchanged. One mesh on one atlas plus one outline hull: 2 draw calls, 5.4k triangles with the outline. `userData.sweetY` gives the middle along +Y |
| `batHeroCanvas(id, W, H)` | The bat menu picture (face and edge), as in Sixes. `liveryCanvas(id)` is the small sticker swatch |
| `cricketBallFor(ground, format)` | `kolkata`, `bridgetown` or T20: BOOMERANG white; `nw8` and `village`: BUCKS red; `mcg`: BOOMERANG Turf red; `nets`: NETTLES |
| `cricketBallMaterial(THREE, ground or { style, colour })` | The unlit in-game ball (a brighter leather than the hero, the seam and the stamp, so the spin shows). Use with `decorateBall(THREE, ball, { color: null, outline: CRICKET_BALL.red.outline })` (or `.white.outline`) and `ballMinSize` from `venue3d.js` |
| `spinMesh(mesh, ax, ay, az, dt)` | Turns any mesh about a spin axis given in three.js world space (rad/s, capped at 22 rad/s): for a sim in any frame |
| `cricketBallHero(THREE, el, { ground, size })` | The lit menu ball with leather, seams and gold foil, as in Sixes |
| `buildStumps(THREE, { led })` | Three stumps (one merged mesh) and two separate bails, toon with outlines, Laws sizes. Returns `{ group, stumps, bails, reset(), light(on) }`; `led: true` gives LED bails that glow when `light(true)` (T20 under lights). 6 draw calls per set. Build the venue with `{ stumps: false }` to leave out its own static stumps |

Names follow section 4 (unique, funny, not repetitive).
