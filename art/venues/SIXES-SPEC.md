# Scout Sixes: venue style hand-off

For the Grok bot that builds Scout Sixes (live at scout-sixes.vercel.app). This spec applies the MM Studios venue style (`STYLE.md`) to a cricket ground, so Sixes and Smash look like one family.

Status: v1, 2026-10-21. The style ("falloff") was chosen by Nelson on 2026-10-21. Sixes is not on this computer, so nothing in the live game has changed. This file, the reference renders and a working reference build are the hand-off.

---

## 1. What to build, in one paragraph

**Realism falls off with distance from the batter.** The pitch, the creases and the stumps get real material detail: a dry, cracked strip with footmarks, the rough outside off stump, guard marks, a polished length area and some live grass. The outfield is mown grass in stripes, with less detail. Everything behind the boundary boards is flat, cel shaded and quieter with distance: stepped stands, a crowd of abstract dots in seat rows, a rim, light towers and a low skyline. The ball and Scout are always the highest-contrast things on screen, and the **sightscreen** is the device that makes the ball readable.

## 2. Reference build (use it or port it)

The reference is real code, not a mock-up. It runs in the same three.js version as Sixes (0.170.0) and uses the shared Scout model.

| File (in `~/scout-games`, branch `venues`) | What |
|---|---|
| `smash/venue3d.js` | The venue module. `buildVenue(THREE, 'kolkata' \| 'nw8' \| 'mcg', {}, { scene, renderer, keyLight })` builds a whole cricket ground. It also builds the Smash courts (`grass`, `hard`, `clay`) |
| `smash/assets/venues/` | Runtime textures. A cricket ground loads `detail_grass`, `detail_pitch` (each in 512 px for phones and `_hi` 1024 px), `wear_pitch`, `mark_clay` and its sky (`sky_*_2k` or `_4k`) |
| `art/venues/sixes-ref/index.html` | A standalone page: the ground, Scout batting (`bat_stance`), a cream bowler, a ball on a good length, three cameras. Open `/art/venues/sixes-ref/?ground=kolkata&cam=batter` from a server at the repository root |
| `art/venues/scripts/gen_textures.py` | Generates every texture from seeded noise, so the textures are free of licence questions and repeatable |
| `art/venues/renders/sixes_*.webp` | The reference renders (section 9) |

**Option 1, use the module (recommended).** Copy `venue3d.js` and the ground's textures and sky into Sixes. Then:

```js
import { buildVenue, decorateBall, ballMinSize, CRICKET_BALL } from './venue3d.js';
const venue = buildVenue(THREE, 'mcg', {}, { scene, renderer, keyLight, base: 'assets/venues/' });
scene.add(venue.group);
// every frame, after the camera moves:
venue.update(dt, { now, camera, W: innerWidth, H: innerHeight });
// when the score changes (two lines):
venue.updateScoreboard('SCOUT XI  212/4\n61.2 OVERS');
```

Coordinates in the module: x across the pitch, y along it (the batter's stumps at y = -10.06, the bowler's at +10.06), z up, in metres. three.js gets `(x, z, -y)`. If Sixes uses another frame, put `venue.group` in a parent group and rotate or offset that group; do not edit the module.

**Option 2, port the rules.** If the module does not fit the Sixes code, port the rules in sections 3 to 8. The court shader's cricket branch (`uSurf > 2.5`) and `linesC` hold the pitch recipe.

## 2b. The cricket kit

Bats, balls and stumps are in `smash/kit3d.js` (`art/kit/KIT.md` section 6): `buildBat`, `batHeroCanvas`, `cricketBallFor`, `cricketBallMaterial`, `cricketBallHero`, `spinMesh`, `buildStumps` (separate bails, LED option). Build a ground with `{ stumps: false }` when the game uses `buildStumps`, and `{ umpires: false }` when the game draws its own umpires. `{ boundary: 60 }` makes the rope a circle of exactly that radius (the sim's boundary), with the boards and stands on a circle just outside it.

## 3. The ball and the sightscreen

The ball is the subject. It must have the highest contrast in the frame from the batting camera.

| Format | Ball | Ring (1.5 px, screen space) | Sightscreen |
|---|---|---|---|
| Test (red ball) | `#c3142c`, unlit | Cream `#f6efe2` | White `#f2efe6` |
| T20 under lights (white ball) | `#f7f5ef`, unlit | Dark `#14161c` | Black `#101116` |

- `decorateBall(THREE, ballMesh)` adds the ring; `ballMinSize(ball, camera, viewHeight, radius, { soft: true })` gives the soft size floor: the square root of the factor that would make the ball 6 px wide. Use the soft floor, so the ball keeps growing as it comes toward the batter (a hard 6 px floor makes a far ball shrink as it comes in, as Smash found).
- The sightscreen sits behind the bowler's arm, beyond the boundary, flat and unlit, 14 m wide and 7.5 m tall. From the batting camera the ball comes out of it.
- **No other object may share the ball's colour at high saturation.** No red or white crowd clusters right behind the bowler; no red boards.

Today the live Sixes draws a red ball on a tan, photographic pitch, which is the lowest-contrast pair in the frame. The ring and the sightscreen fix this.

## 4. Layers on a cricket ground

| Layer | Contents | Treatment |
|---|---|---|
| **L0 Play** | The strip, the creases, the stumps and bails | Full material detail (section 5). Stumps toon-shaded with an outline |
| **L0b The square and the outfield** | The square (paler, shorter grass round the strips) and the outfield | Mown stripes (3.0-3.4 m), grass detail, the sun shadow of the stand. No wear |
| **L1 Inside the boundary** | Umpires, fielders, the rope | Two-band toon (shade 0.62), rim, 1.5 px outline, as Scout |
| **L2 Boundary line** | Boundary boards, the wall | Toon, no outline, slight compression |
| **L3 Bowl** | Stepped stands, aisles, the crowd | Toon 0.76, colours pulled toward the ground's background lightness, no outline |
| **L4 Rim** | Roof edge, light towers, the pavilion | Toon, 55% saturation |
| **L5 Distance** | Skyline, sky, clouds | Flat, unlit, half-way to the air colour; towers capped low over the rim |

The outline marks what is in play: Scout, fielders, umpires, stumps, the rope. The bowl has no outlines.

## 5. The pitch (the character of each ground)

Nelson on 2026-10-21: he likes the worn approach on the Smash grass, and it "will allow cricket pitches with character". The strip is where each ground shows its personality.

| Part | Rule |
|---|---|
| Strip | 3.05 m wide, 22 m long, centred. Base colour per ground (`pitch`, `pitch2`), the cracked earth detail tile at 2.2 m and 7 m scales |
| Creases | Bowling crease 2.64 m, popping crease 1.22 m in front of the stumps (painted 3.66 m wide), return creases. Off-white `#f1f0ea`, drawn as signed distances so they stay crisp |
| Wear map (`wear_pitch`, pitch space 4 m x 24 m) | R: bowlers' front-foot landings round the popping crease, the rough outside off stump from follow-throughs, the batter's guard mark, the polished length area. G: live grass left on the strip. B: crack emphasis |
| Live grass (`live`) | 0.12 Kolkata (a dry, spinning deck), 0.6 London NW8 (a green top), 0.22 Melbourne (hard and bare) |
| Cracks | Shown more on dry strips, less under grass |
| Edge | A thin worn edge round the strip, never a wide halo |
| Fielding circle | T20 only: a dashed white circle 27.43 m from each set of stumps |

Wear is in two stages, as on the Smash grass: thin and discoloured first, bare and dark only in the core. Never a solid brown blob.

## 6. The crowd

- Abstract dots, one per seat, on the tread of each stand row, aisles empty. Nelson prefers this to figures.
- 0.26 m dots (bigger than in Smash, because the crowd is 60-80 m away), cel shaded, a weighted ground palette taken 30% toward the seat colour.
- An idle bob and a ripple of hops after a boundary or a wicket, in the vertex shader. Call `venue.cheer(1)` on a boundary or a wicket (0.5 for a smaller moment).
- Density: about 4.4-6.4k dots on desktop, 2.4k on phones.

## 6b. The sky

The sky is the one photoreal part of the background (`STYLE.md` section 4.1): a CC0 HDRI, tone-mapped offline into a small equirect of the upper hemisphere (6-50 KB). The venue turns it to match its key light, takes the fog and air colours from its horizon, and cuts its contrast near the horizon, where the ball is seen in the air. Kolkata uses the cloudy night sky, London NW8 the overcast sky, Melbourne the clear day sky. Nether Snuffling grades the clear day sky warmer, and Bridgetown grades the dusk sky pinker and more saturated (`ATMOS` `tint` and `sat`), so they need no new files. Copy `sky_melbourne_night`, `sky_sw19` and `sky_melbourne_day` (`_2k` for phones, `_4k` for desktop) with the other textures.

## 7. The grounds (and the nets)

City labels only. No event, club or sponsor names, no real logos (`LEGAL-NAMES.md`).

| Ground | Mood | Signatures |
|---|---|---|
| **Kolkata** (`kolkata`) | T20 under lights | Navy bowl with pale-blue trims, four light towers with bright lamp banks, a black sightscreen and a white ball, a dashed fielding circle, a dry spinning strip, a dense mid-rise skyline with palms, a night sky with a warm city glow |
| **London NW8** (`nw8`) | Test, cloud cover | A red-brick pavilion with cream trim and two towers behind the far sightscreen, cream stands, a green-top strip, a grey cloudy sky, a tree line and one spire |
| **Melbourne** (`mcg`) | Test, hot clear day | A big navy and grey bowl, six light towers, a white sightscreen, a hard, bare strip, a low city skyline, a clear blue sky |
| **Nets** (`nets`, built 2026-10-21) | Practice | A club ground: a low grass bank in mown bands in place of stands, no crowd and no boards, a timber clubhouse beyond the far bank, practice net lanes round the batter's end (poles outlined as L1, netting as a light veil; desktop adds a lane each side), a worn practice strip, the clear day sky. `venue.backNet` hides itself when the camera is behind it |
| **Nether Snuffling** (`village`, built 2026-10-22) | Village green, Sunday afternoon | No stands and no boards: a low grass bank with spectators in striped deckchairs and on rugs, a hedge on top of the bank and fields past it, big oaks (the ends behind the sightscreens stay open), a cream timber pavilion with a white veranda, a clock cupola and a flag square of the wicket, a timber score hut beside the far sightscreen, a tree line with cottages and a church spire, a slow strip with live grass. Red ball (BUCKS) |
| **Bridgetown** (`bridgetown`, built 2026-10-22) | T20 at sunset, lights on | Low stands with blue seats and pastel canopies (coral, mint, cream, sky blue, pink, one colour for each bay), no stand on the sunset side: a grass bank, a beach and the sea with a glitter path under the sun, palms round the outside, four light towers, green hills and pastel houses on the skyline, a hard, true strip, a dashed fielding circle, a black sightscreen. White ball (BOOMERANG) |
| **Wellington** (`wellington`, built 2026-10-29) | Test, a strong crosswind | A grass bank all round with spectators in deckchairs and on rugs, one covered stand square of the wicket, a timber score hut beside the far sightscreen, flags on 5-6 m poles round the bank that all stream the way the sim's wind blows (they ripple in the flat mesh's vertex shader: no draw call), green hills with houses, and trees bent downwind |
| **Cape Town** (`capetown`, built 2026-10-29) | Test, clear afternoon | Navy stands with a truss roof, a grass bank at the bowler's end in place of a stand, a score hut, and behind it a flat-topped mountain with a cliff band and a white cloud on its top; oaks and houses stay low below it |
| **Dharamsala** (`dharamsala`, built 2026-10-29) | Test, mountain light | Stands with a colour for each bay of seats (blue, gold, green, sky blue, violet; never red, the ball's colour) under slate canopies, a grass bank at the bowler's end, a score hut, pine hills with deodars and a range of snow peaks behind the far sightscreen (above it, never in front of it) |

**Sized to the game cameras (2026-10-29).** From behind the batter, a phone frame ends about 3 degrees above the top of the far sightscreen and a desktop frame about 1 degree above it (measured from the game camera). So a backdrop behind the bowler's end must be low to be seen in play: the Cape Town mountain's level top is at 9 m and the Dharamsala snow at 7-10 m, 134 m out, over a grass bank in place of the far stand (`openAt`, the Bridgetown method made general). A tall stand at the bowler's end hides any backdrop in play.

## 8. Budgets

The same two tiers as Smash (`STYLE.md` section 9). Measured with the reference page (headless Chrome, desktop GPU):

| Ground | Tier | Draw calls (whole frame) | Triangles (whole frame) | Venue textures |
|---|---|---|---|---|
| Kolkata | desktop | 28 | 302k | 31.5 MB |
| London NW8 | desktop | 27 | 245k | 31.5 MB |
| Melbourne | desktop | 28 | 327k | 31.5 MB |
| Kolkata | phone (390 x 844) | 28 | 112k | 11.5 MB |
| Nether Snuffling | desktop / phone | 24 / 23 | 68k / 30k | 31.5 / 11.5 MB |
| Bridgetown | desktop / phone | 24 / 23 | 157k / 58k | 31.5 / 11.5 MB |
| Wellington / Cape Town / Dharamsala | phone (375 x 812), whole frame in play | 37 / 37 / 37 | 18k / 53k / 43k (venue) | the same maps |

Limits: phone 40 calls, 150k triangles, 12 MB venue textures; desktop 80 calls, 400k triangles, 48 MB. Most triangles are crowd dots; lower `rows` or raise the dot spacing first if a device struggles. A frame-rate check on real phones is still to do.

## 9. Reference renders

In `art/venues/renders/`:

| File | View |
|---|---|
| `sixes_kolkata_batter.webp` | Kolkata, batting camera: the black sightscreen, the white ball, the lights |
| `sixes_nw8_batter.webp` | London NW8, batting camera: the pavilion, the green-top strip |
| `sixes_mcg_batter.webp` | Melbourne, batting camera |
| `sixes_nw8_broadcast.webp` | London NW8, the TV view from behind the bowler's end |
| `sixes_mcg_wide.webp`, `sixes_mcg_broadcast.webp` | Melbourne, wide and TV views |
| `sixes_kolkata_phone.webp` | Kolkata on a phone (portrait) |
| `venues_sheet.webp` | Smash and Sixes together, for the family resemblance |

Reference for the live game today: `refs/sixes_live_melbourne.jpg` (2026-10-21).

## 10. Changes against the live Sixes

| Live today | Change |
|---|---|
| A photographic pitch texture with dark smudges | The generated strip: cracks, footmarks, rough, live grass, crisp creases (section 5) |
| A red ball on a tan pitch, hard to see | The ball ring, the soft size floor and the sightscreen pairing (section 3) |
| Dark stands with sparse figures | Stepped, cel-shaded stands and the dot crowd in seat rows (sections 4 and 6) |
| Generic boards | Ground-coloured boards, cream or pale text, no orange blocks behind the bowler |
| One look for every ground | Three grounds with their own light, sky, skyline and signature objects (section 7) |

**Names to fix (legal).** The live ground list and HUD use "Boxing Day Test", which is a real event name. Use "Melbourne Test" (or "Melbourne, Day 1"). The `NOTES.md` list of "Scout Smash" leftovers in Sixes still applies (config header, README title, Shot Lab title, a stadium board).

## 11. Acceptance checks

1. From the batting camera, the ball is the highest-contrast object at every point of its flight, on desktop and on a phone.
2. The strip shows footmarks, the rough and the guard marks, and each ground's strip looks different (dry, green, hard).
3. Only Scout, fielders, umpires, stumps and the rope have outlines.
4. The bowl is darker and less saturated than the outfield; the crowd reads as a calm texture.
5. Budgets in section 8 hold on the phone tier.
6. No real event, club, sponsor or player names in the venue art.
