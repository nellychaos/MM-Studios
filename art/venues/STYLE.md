# MM Studios venue style

The art style for every ground in the MM Studios games: the Scout Smash courts now, the Scout Sixes cricket grounds next (see `SIXES-SPEC.md`). Code: `smash/venue3d.js`. Source assets and tools: this folder.

Status: v1.1, 2026-10-21. Style A ("falloff") chosen by Nelson on 2026-10-21 from three explorations (`explorations/explorations_sheet.webp`). Photo sky boxes added the same day at Nelson's request, chosen over a procedural sky (`explorations/sky_comparison.webp`).

---

## 1. The idea: the play is the subject

**Realism falls off with distance from the play.** The playing surface gets real material detail: grain, wear, mowing, marks, sun and shadow. Everything behind the fence is flat, cel shaded and quieter the further it is from the ball. The ball and Scout are always the highest-contrast things on screen.

**The sky is the one exception.** It is a real, photographic sky (section 4.1), so the frame is real at both ends, the surface and the sky, with the stylised stands and crowd between them. The sky sets the time of day and most of the location mood, and it is kept calm near the horizon, where the ball flies.

Why this and not the alternatives (tested on London SW19, same frame, same rally, both game cameras):

| Option | What it is | Result |
|---|---|---|
| **A. Falloff (chosen)** | Detailed court; flat, cel-shaded bowl that loses saturation and contrast with distance; dot crowd in seat rows | The court reads as a real place and the eye goes to the ball and Scout. The bowl frames the play and never competes |
| B. Graphic | Flat colour everywhere, the court too | Clean and the cheapest to draw, but the court loses the texture that gives each venue its charm. Grass, clay and hard court become three colours |
| C. Real everywhere | Detailed court, plus smooth light and full colour on the stands and crowd | The crowd turns into confetti that competes with the ball. Dark, heavy stands. Costs the same as A and looks worse |

Nelson's notes on A (2026-10-21): he likes the worn approach and wants it for the cricket pitches too, but the bare brown on the grass was too strong. Wear is now in two stages (section 6.1).

## 2. Layers

Every object belongs to one layer. The layer sets its material, how much colour it keeps, and whether it has an outline. The numbers are the `LAYER` table in `venue3d.js`.

| Layer | Contents | Material | Saturation kept | Lean to air colour | Value compression to the venue's background lightness | Outline |
|---|---|---|---|---|---|---|
| **L0 Play** | Court or pitch, lines, net, net tape, ball marks, footprints, stumps | Court shader: detail tile, wear map, micro bump, sun, sky ambient, stand shadow, lines as signed distances (crisp at any size) | 100% | 0 | 0 | Stumps only |
| **L1 Inside the fence** | Net posts, umpire chair, umpire, ball kids, benches, rope | Two-band toon, shade 0.62, rim, as on Scout | 92% | 2% | 0 | Yes, 1.5 px |
| **L2 Fence line** | Front walls, boards, trims, ivy, flower boxes | Two-band toon, shade 0.76, or flat | 85% | 3% | 15% | No |
| **L3 Bowl** | Stepped stands, aisles, portals, the crowd | Toon 0.76 (crowd 0.70) | 70% | 4% | 50% | No |
| **L4 Rim** | Roof, truss, back wall, pennants, pylons, pavilion | Toon 0.76 | 55% | 10% | 55% | No |
| **L5 Distance** | Skyline silhouettes | Flat, unlit, no fog, leaning to the sky's horizon colour | 35% | 50% | 0 | No |
| **Sky** | The sky box | Photo (CC0 HDRI), contrast reduced near the horizon (section 4.1) | as shot | | | No |

Rules:

1. **Detail only where the ball goes.** Texture, grain and wear exist only in L0. From L1 outwards, shapes carry the charm, not texture.
2. **The outline marks what is in play.** Only Scout, the ball and the props inside the fence (L1, plus the stumps) have outlines. The bowl has none. This keeps the eye inside the fence.
3. **The bowl is darker than the court.** Value compression pulls every bowl colour toward the venue's background lightness `bgL` (0.17-0.26). The court is the brightest large area, like a lit stage.
4. **Distance means air.** L4 and L5 lean toward the venue's air colour, so far objects sit back. Skylines stay low over the rim (towers are capped so they never fill the sky).
5. **One draw call per layer material.** All static geometry in a layer is merged, with colour in the vertices (section 9).

## 3. Palette

### 3.1 The ball owns its hue

- The tennis ball is `#e6ff3a` (unlit), with a **1.5 px dark ring** `#1b2208` (screen-space hull) and a **soft size floor** (`decorateBall`, `ballMinSize(..., { soft: true })`): the ball is scaled by the square root of the factor that would make it 6 px wide. A hard 6 px floor drew the far ball about 3x its true size, so it shrank as it came in and lost its perspective against the far player (Nelson, 2026-10-21). With the soft floor a far ball is about 1.8x its true size and always grows as it comes toward the camera; the ring keeps it visible. The ring separates it from white lines, the bright sky and the cream crowd.
- **No other object may use the yellow-green hue (about 60-80 degrees) at high saturation.** Grass is a blue-leaning green and darker than the ball. Crowd palettes leave out yellow-green.
- Cricket balls follow the same rule with their own colours (`CRICKET_BALL`): red `#c3142c` with a cream ring, white `#f7f5ef` with a dark ring. The sightscreen is the backdrop that makes this work (SIXES-SPEC section 3).

### 3.2 Scout owns brand orange

- No saturated orange in the crowd, on the boards or in the sky. Board colours are the venue's own (bottle green, navy, dark green); text is cream or pale blue.
- MagicMarkets orange appears only in small accents. The old r3 boards in solid orange behind the far player are gone.

### 3.3 The court must read

- Lines are off-white (`#e9e8de` to `#efe9de`), never pure white. On clay they carry dust; on worn grass they fade with the grass.
- Court colours sit in the middle values, so Scout (lit `#FF5408`, shade `#D23F00`, outline) and the cream opponent both read on them.
- The hard court is two-tone: the playing area darker than the surround, so the court boundary reads without lines.

### 3.4 Venue palettes

| Venue | Court | Bowl | Air and sky | Accent |
|---|---|---|---|---|
| London SW19 | Grass `#3f7d34` / `#4d8f3e` stripes, worn `#b2a175` | Bottle green seats `#1f4a33`, dark green risers | Overcast photo sky, air `#888c95` | Cream trims, ivy, pale pink flowers |
| Melbourne | Blue `#2f5f9e` court, `#4f86c0` surround | Navy `#1d2f5c` | Cloudy night photo sky with a few stars, air `#2f3441` | Cyan `#5fb6e0` trims, white flood lamps |
| Paris | Clay `#b5603a`, dust `#c98a63` | Dark green `#2b4f3c`, warm stone risers | Dusk photo sky, low warm sun, air `#a0848b` | Cream and terracotta pennants |
| New York | Violet `#5c4d96` court, teal `#3b6d6a` surround | Royal blue `#2a4f9a` seats, a deep bowl | The clear photo sky graded warm and hazy, air `#dcd8cc` | A white open-roof ring, a tower skyline, a bridge |
| Stockholm (indoors) | Teal carpet `#2f6f73`, charcoal `#2a3239` surround | Near-black seats `#1b1d24` | No sky: a dark arena, air `#0e1016` | Birch panels `#c9b48e`, a cyan LED ribbon, a light rig |
| Monte Carlo (2026-10-29) | Clay `#c46a3c`, the Paris clay maps | Teal-green `#2f6a5a` seats, a low bowl (9 rows) | The clear photo sky, cooler and more saturated, air `#d6e1e6` | The harbour and boats past the stands on one side, a pastel town on the hill, pennants in sea blue |
| Tokyo (indoors, 2026-10-29) | Indigo `#34508f` court, green `#3d7a6b` surround | Deep indigo seats `#232a45`, vermilion trim | No sky: a dark arena, air `#111219` | Cedar panels, a pink LED ribbon, rows of roof light panels and a ring truss, cherry-blossom banners, blossom clusters on the court wall |

## 4. Lighting and sky

### 4.1 The sky box

| Venue | Sky (CC0 HDRI, `sky_src/SOURCES.md`) | Time and light |
|---|---|---|
| London SW19 | `kloofendal_overcast_puresky` | Soft overcast afternoon: high ambient, weak soft stand shadow |
| Melbourne | `kloppenheim_07_puresky` | Night session: a dark, cloudy sky with a few stars, lit by the floods |
| Paris | `qwantani_dusk_2_puresky` | Low, warm evening sun (12 degrees): a long sun-side shadow, warm key light |
| Sixes: Kolkata / London NW8 / Melbourne | night / overcast / `kloofendal_43d_clear_puresky` (a hard, bright day) | As the ground's mood |
| New York (2026-10-22) | `kloofendal_43d_clear_puresky`, graded warm and less saturated | A hot, hazy afternoon: a high sun, a firm stand shadow |
| Stockholm (2026-10-22) | none (indoors) | A dark sky dome, a ceiling, the court lit from above (`pool`), no stand shadow |
| Monte Carlo (2026-10-29) | `kloofendal_43d_clear_puresky`, graded cooler and more saturated | Bright Mediterranean light: a high sun, a firm stand shadow |
| Tokyo (2026-10-29) | none (indoors) | Lit from the roof: a ceiling of light panels, a ring truss, a pool of light on the court |
| Sixes: Nether Snuffling / Bridgetown (2026-10-22) | the clear sky graded warm / the dusk sky graded pinker and more saturated | A Sunday afternoon / a sunset T20 with the lights on |
| Sixes: Wellington / Cape Town / Dharamsala (2026-10-29) | the overcast photo, cooler / the clear photo graded warm / the clear photo graded cold and saturated | A cold windy Test / a clear Cape afternoon / bright mountain light |

- **Source:** each HDRI is tone-mapped once, offline (`scripts/convert_skies.py`): exposure set from its median sky, ACES curve, a little less contrast, a white-balance tint per venue. Only the upper hemisphere is kept, as an equirect: 4096 x 1024 (desktop) and 2048 x 512 (phone). The files are 6-50 KB each.
- **Matching light:** the script finds the sun (or the bright patch under overcast). The venue turns the sky so that patch sits where the venue's key light comes from, and takes the sun height from the photo. The fog, the air colour (bowl and skyline lean) and the clear colour come from the photo's horizon. Overcast venues raise the court's ambient light and soften the stand shadow.
- **The horizon calm:** below 23 degrees of elevation the sky's contrast is cut by up to 45% toward its horizon colour. That band is where the ball is seen against the sky in the Follow and Broadcast cameras.
- **Fallbacks:** `opts.sky = 'procedural'` draws the three.js `Sky` addon plus a lit cloud layer once into a cube at load (no files; it could later move through the time of day). `opts.sky = 'toon'` is the first cel sky.
- **One photo, several venues:** a venue can grade a shared photo (`ATMOS[key].tint`, `.sat`), so a new venue does not need a new download. The four photos cover the seven outdoor venues.
- **Phones in portrait** see much more sky than landscape. The photo sky fills that area with no extra cost.

### 4.2 Light

- **One key light per venue,** a directional light: the sun (its height from the sky photo), or the floods at night. The venue sets the renderer's key light (`opts.keyLight`): direction, colour (always near white, so Scout stays brand orange) and intensity `PI`.
- **The court shader lights itself** with the same sun direction: sky ambient 0.30, direct 0.74, a micro bump from the detail tile's height channel, and a sheen on the hard court.
- **One analytic shadow:** the stand on the sun side throws a soft-edged shadow across the court (a half-plane in the court shader, from the sun direction). No shadow maps: they cost too much on phones and would put noise on Scout. Scout and the ball keep their blob shadows. Scout receives no shadow (brand rule).
- **Change of ends:** the stadium, its shadow, the sky and the sun turn 180 degrees together, so the light on Scout stays consistent with the world.
- **Night (Melbourne, Kolkata):** a high key light, a pool of light on the court (`pool`), lamp banks as unlit bright geometry, a dark sky with small stars.

### 4.3 The colour grade (added 2026-10-29, art polish)

Each venue has its own grade (`GRADE` in `venue3d.js`): a lift (a tint added to the darks), a gain (a tint on the lights), a saturation and a contrast about mid grey. It runs at the end of every venue material (court, bowl, crowd, skyline, sky) and on the fog and clear colours, so the whole ground shifts together. It never touches Scout, the cast or the ball: Scout stays brand orange and the ball keeps its hue. The numbers are small; a grade is a mood, not a filter.

| Venue | Time and grade |
|---|---|
| London SW19 | Overcast afternoon: soft contrast, a cool green shade |
| Melbourne | Night under LED floods: blue shade, crisp contrast |
| Paris | Low evening sun: gold light, violet shade |
| New York | Hot haze: lifted darks, warm, flat contrast |
| Stockholm | Indoor arena: teal shade, a hard stage contrast |
| Monte Carlo | Mediterranean noon: clean, saturated, a sea-blue shade |
| Tokyo | Indoor arena: a warm stage light, a plum shade |
| Kolkata | T20 night in a warm smog: a sodium glow (so it no longer reads as the Melbourne night) |
| London NW8 | Test match under cloud: muted and soft |
| Scout Nets | Early nets: fresh and a little cool |
| Melbourne cricket | Hot clear day: bright and punchy |
| Nether Snuffling | Sunday afternoon: warm and gentle |
| Bridgetown | Sunset T20: warm light, magenta shade |
| Wellington | A cold wind: cool, clear, a little grey |
| Cape Town | Clear Cape afternoon: warm and bright |
| Dharamsala | Mountain air: crisp, a cold blue shade |

`opts.grade = false` turns it off. Ball contrast at every venue on a phone is measured in `art/POLISH.md`.

## 5. Toon and outline (shared with the Scout model)

| | Scout (renderer) | Venue L1 props | Venue L2-L4 |
|---|---|---|---|
| Ramp | 2 texels, shade 0.62, nearest | Same (0.62) | 0.76 (crowd 0.70): softer form far away |
| Rim | `#ffd2b0`, where facing < 0.3, mix 0.35 | Same, mix 0.25 | None |
| Outline | Inverted hull, world offset 0.009 m, `#3a1a0a` | Inverted hull, **screen space 1.5 px**, the venue's darkest tone (`kit.outline`) | None |
| Ambient | None (lit band = albedo) | None | None |

The venue hull is in screen space so a chair 30 m away keeps the same line weight as one 5 m away. Scout's hull is in world units (the art session's choice); 0.009 m gives about 1-2 px at game distances, so the two read as one family.

## 6. Surfaces (L0 recipes)

All surfaces use one shader (`courtMat`) with: a tiling **detail texture** (512 px phone, 1024 px desktop; R = albedo variation, G = a second pattern, B = height), a **wear map** in court space (R = wear, G = marks, B = macro tone), and lines as signed distance fields with derivative anti-aliasing. Two detail scales are mixed (1x and 0.27x) to hide tiling.

### 6.1 Grass (SW19)

- Mown stripes across the court (1.34 m), soft-edged, with blade grain and clumps.
- **Wear in two stages:** thin, yellowed grass over most of a worn patch; bare earth only in its core, broken up by the detail texture. Worn areas: the baseline centre, a little at the service T. Lines fade where the grass is bare. (Nelson 2026-10-21: the first version's bare brown was too strong.)

### 6.2 Hard court (Melbourne)

- Two-tone acrylic, very fine sand grain, faint squeegee arcs.
- Wear: shoe-polished paint (smoother, a stronger sheen) and dark rubber scuffs behind the baselines and near the sidelines.

### 6.3 Clay (Paris)

- Crushed brick granules, loose dust that collects in low spots, drag-mat loops, slide streaks, a darker compacted zone behind the baselines.
- Live marks: the sim's ball marks (an oval with a compacted rim), **footprints** that follow both players, and **slide marks** when a player brakes hard. One instanced draw call each.
- Tape lines carry clay dust.

### 6.4 Carpet (Stockholm, added 2026-10-22)

- A dense needle-punch pile (very fine fibres, small loops) with a slow nap, so large areas shift tone a little. Two-tone like the hard court, with almost no sheen (`court.sheen` 0.12).
- Wear: pile flattened behind the baselines and at the T, and a few light burn marks from sliding shoes (`detail_carpet`, `wear_carpet`; `gen_textures.py --carpet`).

### 6.5 Cricket pitch (Sixes)

See `SIXES-SPEC.md` section 2. The same two-stage idea: footmarks, the rough outside off stump, guard marks and the polished length area on a dry, cracked strip, with live grass left on it per ground.

## 7. The crowd

Nelson's abstract dots, kept and organised:

- **One dot per seat**, seated on the tread of each stand row (not a random scatter), with aisles left empty. Occupancy 84% desktop, 62% phone.
- **Cel shaded** with the crowd ramp (0.70), so each dot is a small ball with a lit side and a shade side.
- **Colour:** a weighted venue palette (whites, creams, venue blues and greens, a few muted warm tones), then taken 30% toward the seat colour. The crowd reads as a texture, not as confetti. No ball hue, no Scout orange.
- **Motion in the vertex shader** (no CPU cost, still one draw call; reworked 2026-10-29, `art/POLISH.md`). Every dot takes its habits from a hash of its instance id, so no two move in step:
  - **Idle:** everyone breathes at their own rate; then about 30% lean slowly from side to side, 16% nod in bursts (a chat), and 5% stand up now and then and sit down again.
  - **The rally hush (tennis):** while the ball is in play the fidgets drop by 75% and nobody stands up.
  - **Reactions:** a reaction starts on the side of the bowl where the play ended and ripples round it (0.3 s per radian, plus up to 0.4 s per dot). Applause is a fast shimmer; a cheer adds hops with a stretch and a squash; a big moment brings the seats up. Each dot holds for its own time (0.6-3.8 s) and then sits down, so a reaction swells and settles. More dots join a bigger moment.
  - **Smash:** the opponent's point gets polite applause (0.42), Scout's point a cheer (0.68), a long rally up to 0.25 more, a game won 0.95 (standing), a set 1.1 and the match 1.25.
  - **Sixes:** a six 1.25 (standing, and about one seat in eight holds up a card), a four 0.95 (cards), a wicket 0.85, two runs or more 0.45. After 14 s with no reaction, a Mexican wave runs two laps of the bowl every 1-2 minutes (not at the nets or the village green).
  - The game calls `venue.cheer(v, { kind, at })` (`kind`: `point`, `game`, `four`, `six`, `wicket`; `at`: sim [x, y]); Smash's own reactions come from `G.vis.mood`, `G.rally` and `G.match` in `update`.
- **Crowd detail:** `opts.crowd = 'low'`, `?crowd=low` or `localStorage mms.crowd = 'low'` keeps 60% of the dots and rounder spheres, for a slow phone. A settings toggle can write the key.
- Dots within 5 m of the camera are hidden, and a whole side is hidden when the camera sits in or behind it (section 10).
- Cricket uses bigger dots (0.26 m against 0.17 m), because the crowd is 60-80 m away.

## 8. Venue signatures

Location charm comes from shape, colour and a few signature objects, never from real branding. City labels only; no event, club or sponsor names; board texts are game and studio phrases (`LEGAL-NAMES.md`).

| Venue | Signatures |
|---|---|
| **London SW19** (grass, overcast afternoon) | Bottle green and cream bowl; ivy on the end walls behind the baselines; pale flower boxes at the corners; a roof truss band over the side stands; a scoreboard with a plain analogue clock that shows the player's local time; a soft stand shadow under the overcast sky; a tree line and one spire on the skyline |
| **Melbourne** (hard, night session) | Two-tone blue court with a sheen; navy bowl with cyan trims; a canopy over the side stands with a ring of flood lamps; a pool of light on the court; a low city skyline with lit windows and a few stars |
| **New York** (hard, hot hazy afternoon; added 2026-10-22) | A violet court on a teal surround; a deep, steep royal-blue bowl (24 rows); the white frame of an open retractable roof over the side stands; a tower skyline across the river on one side, low boroughs elsewhere, and a suspension bridge; an airliner that crosses high over the bowl now and then |
| **Stockholm** (carpet, indoors, winter; added 2026-10-22) | A teal carpet court in a dark arena; near-black seats; birch-panelled walls up to a ceiling that faces down only (the Top camera looks straight through it); a cyan LED ribbon round the bowl; a light rig with lamp rows over the side and far fences (the near end stays clear for the cameras); no sky and no stand shadow |
| **Monte Carlo** (clay, bright Mediterranean afternoon; added 2026-10-29) | The Paris clay maps in a warmer brick; a low teal-green bowl (9 rows) with pennants; past the stands on one side the harbour: a sea that rises toward its horizon (so it reads over the low stands) and falls to the shore at both ends, an olive hillside and a quay below it, white boats at anchor (some with masts); a pastel town and umbrella pines climb the hill on the land side |
| **Tokyo** (hard, indoors; added 2026-10-29) | An indigo court on a green surround in a dark arena; deep indigo seats with vermilion trim; cedar panels to a ceiling with rows of light panels and a ring truss hung over the court (never over the near end, where the cameras sit); cherry-blossom banners on the back wall (indigo cloth, dark branches, pink blossoms; in the bowl mesh, so the banner over the near stand hides with it); blossom clusters along the court wall for the broadcast camera, which never sees the back wall |
| **Paris** (clay, low evening sun) | Terracotta clay with dust, footprints and slide marks; dark green walls with cream lettering; an open, lower bowl; pennants on the rim; a long low-sun shadow down the sun-side alley; zinc-roofed blocks, plane-tree silhouettes and a distant iron lattice tower on the skyline |

## 9. Device budgets

Two tiers. `tier` is automatic (coarse pointer or a small screen = phone) and can be forced (`opts.tier`, `?tier=phone` in the preview).

| Budget (whole frame, Scout included) | Phone | Desktop |
|---|---|---|
| Draw calls | 40 or fewer | 80 or fewer |
| Triangles | 150k or fewer | 400k or fewer |
| Venue texture memory (sky included) | 12 MB or less | 48 MB or less |
| Detail tile | 512 px | 1024 px |
| Crowd dots (tennis / cricket) | about 1.0-1.5k / 2.5k | about 3.7k / 4.4-6.4k |
| Stand rows | 70% of the venue's rows | All rows |
| Extras | No corner ball kids, no flower heads, no skyline windows, fewer skyline shapes and net columns | All |

Measured on 2026-10-21 with `scripts/capture.mjs` (headless Chrome on Nelson's Mac, Metal; the game's own renderer with the venue swapped in):

| Venue | Tier | Calls | Triangles | Venue textures (with the sky) | Frame rate |
|---|---|---|---|---|---|
| London SW19 | desktop | 34 | 226k | 26.7 MB | 60 (vsync) |
| Melbourne | desktop | 35 | 222k | 26.3 MB | 60 |
| Paris | desktop | 32 | 175k | 26.4 MB | 60 |
| London SW19 | phone (390 x 844, DPR 2) | 31 | 82k | 10.7 MB | 60 |
| Melbourne | phone | 31 | 81k | 10.3 MB | 60 |
| Paris | phone | 32 | 66k | 10.4 MB | 60 |
| Kolkata (Sixes reference) | desktop / phone | 28 / 28 | 302k / 112k | 31.5 / 11.5 MB | |
| Melbourne cricket (Sixes reference) | desktop | 28 | 327k | 31.5 MB | |

The photo sky adds 16 MB on desktop and 4 MB on phones (one RGBA texture, no mipmaps). The procedural sky instead uses a half-float cube: 12.6 MB on desktop, 3.1 MB on phones.

The phone figures come from an emulated phone viewport on a desktop GPU. They prove the budget (calls, triangles, memory), not the frame rate on a real phone. A real-device check is an open item (section 12).

Where the triangles go (desktop SW19): crowd about 157k (3.7k dots x 42), Scout and opponent about 48k, bowl and props about 20k, court 2 triangles. (The phone triangle count fell from about 111k to 82k after the game session's renderer update on main.)

## 10. Cameras

- **The near end stays clear.** The game cameras (Follow, Broadcast, Low) sit above and behind the near baseline, and the stadium turns at the change of ends. So nothing tall stands at either end: no roof over the end stands, no scoreboard at the near end, no ball kids in the near corners.
- **Stand hiding:** every bowl triangle and crowd dot carries its side (east, west, far, near). A side the camera sits in or behind collapses in the vertex shader, so the whole bowl stays one draw call. `buildVenue` also returns `stands: [{ g, axis, sign, front }]`, the shape the renderer's `hideStands()` expects; setting `g.visible` drives the same switch.
- **The scoreboard** is fixed at the far end (it does not turn with the ends) and hides when the camera is behind that end.

## 11. Integration (the renderer)

```js
import { buildVenue, decorateBall, ballMinSize } from './venue3d.js';
// once a surface is chosen (replaces buildWorld):
venue = buildVenue(THREE, surfaceKey, C, { scene, renderer, keyLight });   // sets fog, clear colour and the key light
scene.add(venue.group);
// each frame, after the camera is set (replaces props.rotation, hideStands, updateNet, updateScoreboard and the marks loop):
venue.update(dt, { G, S, now, score, W, H, camera });
```

`buildVenue(THREE, surfaceKey, cfg, opts)` returns `{ group, props, stands, update(dt, state), updateScoreboard(score), setNet(fn), cheer(v), env, info(), dispose(), venue, sky }`.

| Hook | Input | What it does |
|---|---|---|
| Change of ends | `G.ends` | Turns `props` 180 degrees, flips the court shadow and the sky, mirrors the key light |
| Net wobble | `G.vis.net` `{ x0, t0, amp, dir }` | The same impulse formula as the 2D renderer, on a 44 x 5 net grid and the tape |
| Scoreboard | `score` string | Redraws only when the text changes (and once a minute for the SW19 clock). `"A x y : y x B"` is laid out as two rows; a string with a newline is two free lines |
| Clay marks | `G.vis.marks` `[{ x, y, ang }]` | Up to 48 instanced ball marks; a new array (a new match) also clears the footprints |
| Footprints, slides | `S.pl.H`, `S.pl.O` positions and velocities | Clay only; stamped every 0.55 m of travel, slides on hard braking |
| Crowd | `G.vis.mood` | A hop after each point |
| Stand hiding | `camera` | Section 10 |
| Line weight | `W`, `H` | Keeps the screen-space outline at 1.5 px |

`opts.sky` is `photo` (default), `procedural` or `toon`; the procedural sky needs `opts.renderer`. `opts.style` (`falloff`, `graphic`, `real`) exists only to repeat the explorations. `opts.tier` forces a tier. `opts.base` is the asset folder (default `assets/venues/`).

## 12. Files and tools

| Path | What |
|---|---|
| `smash/venue3d.js` | The module: the five Smash venues (grass, hard, clay, nyc, carpet) and the six Sixes grounds (kolkata, nw8, mcg, nets, village, bridgetown) |
| `smash/assets/venues/*.webp` | Runtime textures and skies (about 2.3 MB in total; a venue loads 4 or 5 of them) |
| `art/venues/scripts/convert_skies.py`, `art/venues/sky_src/` | The sky converter (run with `Blender -b --python`), the HDRI source record (`SOURCES.md`) and `skies.json`. The `.hdr` files are not in git |
| `art/venues/scripts/gen_textures.py` | Makes every texture from seeded noise (repeatable, no photo sources to license). Run with Blender's Python: `/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 art/venues/scripts/gen_textures.py` |
| `art/venues/textures/*.png` | Lossless sources of the runtime textures |
| `art/venues/scripts/capture.mjs` | Headless Chrome capture of game frames and budget figures (`node capture.mjs <url> <jobs.json>`) |
| `art/venues/explorations/` | The three style explorations, the comparison sheet and the sky comparison |
| `art/venues/renders/` | Reference renders of the chosen style, all venues, both cameras, phone and desktop |
| `art/venues/sixes-ref/` | A standalone page that builds the cricket grounds with the same module (SIXES-SPEC) |
| `art/venues/scripts/polish_shots.mjs` | The same moment at every venue of both games, phone and desktop, as screenshots (`--react`, `--strip`, `--cast`, `--ball`); for `art/POLISH.md` |
| `art/venues/scripts/ball_contrast.py` | The ball's contrast in those screenshots (core and ring against the ground behind it) |
| `art/venues/smash-ref/` | A standalone page that builds the Smash venues with the game's cameras and prints the budget figures (`?venue=nyc&cam=top&tier=phone`) |

## 13. Open items

1. A frame-rate check on a real phone (an older iPhone and a mid-range Android). The budgets hold; the frame rate is not yet measured on a device.
2. The opponent's cream fur sits close to the SW19 crowd creams in the Follow camera. If that hurts readability, darken the far-end wall band or give the opponent a light outline boost.
3. Integrated into `smash/render3d.js` on main (2026-10-21, `a6968d6`). The live playtest on Vercel is not rebuilt yet: run `smash/tools/build_playtest.sh` and deploy when Nelson wants it out.
4. Hard-court scuffs and grass footprints are baked into the wear maps only; live marks exist on clay.
5. New York and Stockholm (2026-10-22) are built and measured; the game must add their config surfaces before they can be played. Neither may join a daily pool without a dated change to the daily pools (the platform session's rule).
