# Art polish: crowds, light per venue, cast variety

MM Studios, Scout Smash and Scout Sixes. Branch `art-polish`, 2026-10-29. Item 10 of the polish batch.

Every screenshot here is the same moment in the same build, taken by `art/venues/scripts/polish_shots.mjs` in headless Chrome (Metal): "Before" is `main` (9990b96) with two debug hooks added (the camera and the venue handle, so the tool can find the ball); "After" is this branch. Phone is 375 x 812 with touch (the phone tier); desktop is 1280 x 800. A still cannot show motion, so the crowd also has a time strip (section 2).

## 1. What changed

| Area | Change | Cost |
|---|---|---|
| Crowd | Every dot has its own habits (breath, a slow lean, bursts of nods, now and then up and down). Tennis hushes while the ball is in play. Reactions ripple out from where the play ended, swell, hold and settle seat by seat; big moments bring the seats up. Sixes adds cards for a four or a six and a Mexican wave after a quiet spell. A low crowd detail for slow phones (`?crowd=low` or `localStorage mms.crowd = 'low'`) | Vertex shader only: no new draw call, no CPU work per dot |
| Light | A colour grade per venue (lift, gain, saturation, contrast) on every venue material, the sky, the fog and the clear colour. Never on Scout, the cast or the ball | No draw call; a few shader instructions per pixel |
| Smash cast | A build per opponent (width and height): Tim Henmunch short and round, Pete Hopras the tallest, Lleyton Chewitt small and wiry, and so on. One signature item each, as before | None |
| Sixes cast | Every fielder and every bowler has their own pale fur tone (snow, cream, silver, fawn, blush, ash), inner-ear tone and build. Desktop fielders get two new items: a floppy sun hat (a new kind, `sunhat`) and a cap worn backwards | Fur and build: none. Items: desktop only, as before |

Specs: `art/venues/STYLE.md` sections 4.3 (the grade) and 7 (the crowd), `smash/CAST.md` (builds), `sixes/prototype/src/looks.js` (the Sixes looks).

## 2. The crowd over time (Smash, Melbourne, desktop)

The left stand from 0 to 4.2 s after a game is won. Before: all dots hop together and stop together. After: the seats near the play react first, the stand comes up, and the dots sit down one by one.

| | 0 s | 0.4 s | 0.9 s | 1.6 s | 2.6 s | 4.2 s |
|---|---|---|---|---|---|---|
| Before | ![](polish/before/strip-hard-0.jpg) | ![](polish/before/strip-hard-0.4.jpg) | ![](polish/before/strip-hard-0.9.jpg) | ![](polish/before/strip-hard-1.6.jpg) | ![](polish/before/strip-hard-2.6.jpg) | ![](polish/before/strip-hard-4.2.jpg) |
| After | ![](polish/after/strip-hard-0.jpg) | ![](polish/after/strip-hard-0.4.jpg) | ![](polish/after/strip-hard-0.9.jpg) | ![](polish/after/strip-hard-1.6.jpg) | ![](polish/after/strip-hard-2.6.jpg) | ![](polish/after/strip-hard-4.2.jpg) |

## 3. Every venue

### London SW19 (grass, overcast afternoon)

Softer contrast and a cool green shade. The grey sky and the bottle green bowl now sit together.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/smash-grass-phone.jpg) | ![](polish/after/smash-grass-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/smash-grass-desktop.jpg) | ![](polish/after/smash-grass-desktop.jpg) |
| Desktop, 1.2 s after a game won | ![](polish/before/smash-grass-desktop-react.jpg) | ![](polish/after/smash-grass-desktop-react.jpg) |

### Melbourne (hard court, night session)

Blue shade and a crisper contrast under the floods.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/smash-hard-phone.jpg) | ![](polish/after/smash-hard-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/smash-hard-desktop.jpg) | ![](polish/after/smash-hard-desktop.jpg) |
| Desktop, 1.2 s after a game won | ![](polish/before/smash-hard-desktop-react.jpg) | ![](polish/after/smash-hard-desktop-react.jpg) |

### Paris (clay, low evening sun)

Gold light and a violet shade. The warm grade is held back, so no part of the bowl turns orange.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/smash-clay-phone.jpg) | ![](polish/after/smash-clay-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/smash-clay-desktop.jpg) | ![](polish/after/smash-clay-desktop.jpg) |
| Desktop, 1.2 s after a game won | ![](polish/before/smash-clay-desktop-react.jpg) | ![](polish/after/smash-clay-desktop-react.jpg) |

### New York (hard court, hot hazy afternoon)

Lifted darks, a warm cast and a flatter contrast: the haze.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/smash-nyc-phone.jpg) | ![](polish/after/smash-nyc-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/smash-nyc-desktop.jpg) | ![](polish/after/smash-nyc-desktop.jpg) |
| Desktop, 1.2 s after a game won | ![](polish/before/smash-nyc-desktop-react.jpg) | ![](polish/after/smash-nyc-desktop-react.jpg) |

### Stockholm (carpet, indoors)

A teal shade and a hard stage contrast in the dark arena.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/smash-carpet-phone.jpg) | ![](polish/after/smash-carpet-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/smash-carpet-desktop.jpg) | ![](polish/after/smash-carpet-desktop.jpg) |
| Desktop, 1.2 s after a game won | ![](polish/before/smash-carpet-desktop-react.jpg) | ![](polish/after/smash-carpet-desktop-react.jpg) |

### Kolkata (T20 under lights)

A warm smog glow. Before, it shared the Melbourne night look.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-kolkata-phone.jpg) | ![](polish/after/sixes-kolkata-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-kolkata-desktop.jpg) | ![](polish/after/sixes-kolkata-desktop.jpg) |
| Desktop, 1.2 s after a six | ![](polish/before/sixes-kolkata-desktop-react.jpg) | ![](polish/after/sixes-kolkata-desktop-react.jpg) |

### London NW8 (Test match, cloud cover)

Muted and soft.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-nw8-phone.jpg) | ![](polish/after/sixes-nw8-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-nw8-desktop.jpg) | ![](polish/after/sixes-nw8-desktop.jpg) |
| Desktop, 1.2 s after a six | ![](polish/before/sixes-nw8-desktop-react.jpg) | ![](polish/after/sixes-nw8-desktop-react.jpg) |

### Melbourne (Test match, hot clear day)

Bright and punchy.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-mcg-phone.jpg) | ![](polish/after/sixes-mcg-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-mcg-desktop.jpg) | ![](polish/after/sixes-mcg-desktop.jpg) |
| Desktop, 1.2 s after a six | ![](polish/before/sixes-mcg-desktop-react.jpg) | ![](polish/after/sixes-mcg-desktop-react.jpg) |

### Nether Snuffling (village green, Sunday afternoon)

Warm and gentle.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-village-phone.jpg) | ![](polish/after/sixes-village-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-village-desktop.jpg) | ![](polish/after/sixes-village-desktop.jpg) |
| Desktop, 1.2 s after a six | ![](polish/before/sixes-village-desktop-react.jpg) | ![](polish/after/sixes-village-desktop-react.jpg) |

### Bridgetown (T20 at sunset)

Warm light and a magenta shade. The first version was too orange and was taken back.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-bridgetown-phone.jpg) | ![](polish/after/sixes-bridgetown-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-bridgetown-desktop.jpg) | ![](polish/after/sixes-bridgetown-desktop.jpg) |
| Desktop, 1.2 s after a six | ![](polish/before/sixes-bridgetown-desktop-react.jpg) | ![](polish/after/sixes-bridgetown-desktop-react.jpg) |

### Scout Nets (club practice)

Fresh and a little cool. No crowd here, so no reaction shot.

| | Before (main) | After (art-polish) |
|---|---|---|
| Phone 375 x 812 | ![](polish/before/sixes-nets-phone.jpg) | ![](polish/after/sixes-nets-phone.jpg) |
| Desktop 1280 x 800 | ![](polish/before/sixes-nets-desktop.jpg) | ![](polish/after/sixes-nets-desktop.jpg) |

## 4. Cast variety

The Smash opponents on the hard court, the same camera, before and after the builds. Fur and item are unchanged.

| | Tim Henmunch | Bjorn Boing | Martina Netratilova | Novak Jogovic | Pete Hopras | Steffi Grass | Andy Furry | Lleyton Chewitt |
|---|---|---|---|---|---|---|---|---|
| Before | ![](polish/before/cast-dusty.jpg) | ![](polish/before/cast-borg.jpg) | ![](polish/before/cast-martina.jpg) | ![](polish/before/cast-chomp.jpg) | ![](polish/before/cast-pete.jpg) | ![](polish/before/cast-steffi.jpg) | ![](polish/before/cast-furry.jpg) | ![](polish/before/cast-chewitt.jpg) |
| After | ![](polish/after/cast-dusty.jpg) | ![](polish/after/cast-borg.jpg) | ![](polish/after/cast-martina.jpg) | ![](polish/after/cast-chomp.jpg) | ![](polish/after/cast-pete.jpg) | ![](polish/after/cast-steffi.jpg) | ![](polish/after/cast-furry.jpg) | ![](polish/after/cast-chewitt.jpg) |

The Sixes fielders and bowlers show their own tones and builds in the Sixes shots above (desktop: also the sun hats and the backwards cap). The fielding side stays a side of pale rabbits (SIXES-SPEC section 4); no fur is near the umpires' oat or Scout's orange.

New names: none. The new items are descriptions, not names (`NAMES.md` rule), so `NAMES.md` does not change.

## 5. Ball visibility in every venue's light

The score is the ball's contrast against what is just behind it, from the screenshot: the larger of its core against the ground and the ground against its ring (`art/venues/scripts/ball_contrast.py`). 3 or more reads at a glance; under 1.5 is a problem. Each row is a different moment of play, so small changes between before and after are the moment, not the light.

| Game | Venue | Phone before | Phone after | Desktop before | Desktop after |
|---|---|---|---|---|---|
| Smash | London SW19 (grass) | 5.8 | 5.0 | 7.2 | 6.0 |
| Smash | Melbourne (hard, night) | 5.8 | 6.1 | 6.0 | 5.9 |
| Smash | Paris (clay) | 9.0 | 8.8 | 10.0 | 8.8 |
| Smash | New York (hard) | 8.4 | 6.9 | 8.1 | 6.4 |
| Smash | Stockholm (carpet, indoors) | 8.0 | 8.0 | 4.9 | 7.7 |
| Sixes | Kolkata | 4.3 | 4.9 | 5.4 | 5.8 |
| Sixes | London NW8 | 4.5 | 4.2 | 4.5 | 3.3 |
| Sixes | Melbourne | 2.5 | 3.0 | 3.0 | 5.0 |
| Sixes | Nether Snuffling | 2.9 | 2.7 | 4.0 | 5.4 |
| Sixes | Bridgetown | 3.8 | 5.1 | 3.8 | 4.2 |
| Sixes | Scout Nets | 3.5 | 3.1 | 4.5 | 3.8 |

- Every venue reads on a phone. The tennis ball is 5.0-8.8 on a phone.
- The lowest scores are the cricket balls on a phone (2.7-3.1 after, 2.5-2.9 before): the ball is about 5 px wide at the bowler's end. That is the ball's size and material (the kit), not the venue light. A follow-up for the kit owner: the soft size floor that the tennis ball has (`ballMinSize`) on the cricket ball on phones.

## 6. Budgets

| Measure | main | art-polish | Budget |
|---|---|---|---|
| Smash phone draw calls (median / max) | 33 / 41 | 33-40 / 41-42 | 50 (perf-budgets) |
| Smash desktop draw calls | 33 / 41 | 33 / 41 | 50 |
| Sixes phone draw calls | 27-30 / 36-37 | 30 / 36-37 | 40 |
| Sixes desktop draw calls | 67 / 93 | 67-69 / 93-96 | 110 |
| Triangles (all four) | 126k / 85k / 377k / 134k | the same | |

The crowd and the grade add no draw call and no CPU work per frame (a few uniforms). The fur tones are textures made once (a 256 px palette per tone); a bowler change recolours one palette.

`node tools/perf.mjs --check` could not be judged on 2026-10-29: other sessions ran heavy jobs on the machine (two node processes at about 200% CPU and another Chrome), and `main` itself broke 9 time budgets in the same conditions (long tasks, 3D ready, first ball, p95). Back to back, the branch broke 11 and main 9, with the same kinds of failure in both and the noise larger than the difference (for example Sixes phone long tasks: main 39, branch 16). The draw-call budgets hold. Run `node tools/perf.mjs --check` again on a quiet machine before the merge.

## 7. Files

- `smash/venue3d.js`: the crowd shader and its reactions (`react`, `cheer(v, { kind, at })`), the grade (`GRADE`), the low crowd detail.
- `smash/cast3d.js` (and its Sixes copy `sixes/prototype/src/cast3d.js`, synced): `sunhat`, `CAST_BUILDS`.
- `smash/render3d.js`: the opponent's build in `setCast`; `R.venue()` and `R.cam()` for the art checks.
- `sixes/prototype/src/looks.js` (new), `rig.js` (`setRabbitLook`), `fielders.js` and `bowler.js` (apply the looks), `app3d.js` (the cheer kinds; `window.__cam3` for the checks), `config.js` (two more fielder items), `app3d.bundle.js` (rebuilt).
- `art/venues/scripts/polish_shots.mjs`, `art/venues/scripts/ball_contrast.py`: the tools for this page.
- Not touched: Scout's model and clips, the cameras, the sound, tuning, menus, progression. The Sixes field positions, fielder clips, umpire placement are unchanged (looks only).

## 8. For other sessions

- Consistency (menus): a "Crowd detail: full / low" setting can write `localStorage mms.crowd` (`'low'` or `'full'`); the venue reads it when a ground is built.
- Sound: the crowd's visual reactions start from `cheer(v, { kind, at })` and from Smash's `G.vis.mood`; the crowd audio can use the same moments and strengths.
