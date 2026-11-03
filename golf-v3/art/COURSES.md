# Scout Swing: light and sky per course

Branch `swing-art`, 2026-11-03. Part of item 10 of the Scout Swing improvements: each course gets its own light, as the Smash and Sixes venues have (`art/POLISH.md`).

## What changed

One table, `COURSE_LOOK` in `golf-v3/world.js`, applied in `world.setMood` for each hole by its course. It sets:

| | Longwater | Saltmarsh | Heron Pines |
|---|---|---|---|
| Sun height | 33 degrees (afternoon) | 56 degrees (high) | 41 degrees (late morning) |
| Sun colour | warm amber | cool silver | soft warm gold |
| Sky | warm horizon, blue top | pale silver top, more cloud | deep blue top, warm cream horizon, few clouds |
| Haze and fog | golden, nearer | cool sea mist, far | warm, through the pines |
| Shadows | long and soft (1536 map, 0.92) | crisp and pale (2048, 0.68) | the softest (1024, 0.8) |
| Ground | rough in an autumn straw tone | as before (golden fescue) | as before (heather) |
| Far backdrop | ochre and russet wooded hills | as before (dunes, the sea) | as before (pine ridges) |

The Saltmarsh and Heron Pines mood grades (v4-art2) stay; the course look adds to them. The time of day is still locked to a clear midday (`DAY_LOCK` in `game.js`), so the look is per course, not per day. Visual only: no change to the sim, the holes or the replays.

Known limit: the fog's warm glow toward the sun is set once when the world is built (a shader constant), so on a course with a different sun height that glow sits a few degrees off the sun. It is faint and was not visible in the shots.

## Ball, green and budget

- The ball is white at Scout's feet and reads on all three courses in the shots (phone and desktop).
- The green reads against the fringe and the rough on all three courses (the green views below).
- Draw calls do not change: the look uses only light, fog and sky values. `tools/perf-budgets.json` has no Swing entry yet; the phone frame is 41-60 draw calls on main and on this branch (measured at the address view, headless Chrome, Metal):

| Hole | Phone before | Phone after | Desktop before | Desktop after |
|---|---|---|---|---|
| Lakeside, par 3 | 60 | 59 | 59 | 59 |
| Long Water, par 5 | 57 | 57 | 57 | 56 |
| Marram, par 3 | 41 | 41 | 41 | 41 |
| Lighthouse | 42 | 42 | 43 | 42 |
| Heron Pond, par 3 | 58 | 58 | 58 | 58 |
| Heron Home, par 5 | 57 | 57 | 56 | 56 |

Shots: `golf-v3/art/course_shots.mjs` (`node --experimental-websocket golf-v3/art/course_shots.mjs --root <checkout> --out <dir>`).

## Longwater (autumn parkland)

A low autumn afternoon sun (33 degrees, was 47) in warm amber, so the shadows are long and soft (a 1536 shadow map). A golden haze closes in nearer (fog near 0.75x), the horizon is warm, the far wooded hills turn ochre and russet, and the rough takes a straw tone. The fairway and the green keep their greens, so the green still reads against the rough.

### Lakeside, par 3

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/lakeside-address-phone.jpg) | ![](after/lakeside-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/lakeside-address-desktop.jpg) | ![](after/lakeside-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/lakeside-green-phone.jpg) | ![](after/lakeside-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/lakeside-green-desktop.jpg) | ![](after/lakeside-green-desktop.jpg) |

### Long Water, par 5

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/longwater-address-phone.jpg) | ![](after/longwater-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/longwater-address-desktop.jpg) | ![](after/longwater-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/longwater-green-phone.jpg) | ![](after/longwater-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/longwater-green-desktop.jpg) | ![](after/longwater-green-desktop.jpg) |


## Saltmarsh (links)

A high, cool, silver sea light (sun at 56 degrees). The sky is paler and silver at the top with more cloud, and a cool sea mist sits far off. The shadows are crisp (2048 map) but pale (strength 0.68), as under a bright sea sky.

### Marram, par 3

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/sm2-address-phone.jpg) | ![](after/sm2-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/sm2-address-desktop.jpg) | ![](after/sm2-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/sm2-green-phone.jpg) | ![](after/sm2-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/sm2-green-desktop.jpg) | ![](after/sm2-green-desktop.jpg) |

### Lighthouse

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/sm4-address-phone.jpg) | ![](after/sm4-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/sm4-address-desktop.jpg) | ![](after/sm4-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/sm4-green-phone.jpg) | ![](after/sm4-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/sm4-green-desktop.jpg) | ![](after/sm4-green-desktop.jpg) |


## Heron Pines (heathland)

A soft, warm late-morning light (sun at 41 degrees). A deeper blue sky over a warm cream horizon, few clouds, a warm haze through the pines (fog near 0.7x), and the softest shadows (a 1024 map, strength 0.8).

### Heron Pond, par 3

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/hp2-address-phone.jpg) | ![](after/hp2-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/hp2-address-desktop.jpg) | ![](after/hp2-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/hp2-green-phone.jpg) | ![](after/hp2-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/hp2-green-desktop.jpg) | ![](after/hp2-green-desktop.jpg) |

### Heron Home, par 5

| | Before (main 7570f32) | After (swing-art) |
|---|---|---|
| At the ball (the game camera), phone 375 x 812 | ![](before/hp9-address-phone.jpg) | ![](after/hp9-address-phone.jpg) |
| At the ball (the game camera), desktop 1280 x 800 | ![](before/hp9-address-desktop.jpg) | ![](after/hp9-address-desktop.jpg) |
| The green, 38 m short, 7 m up, phone 375 x 812 | ![](before/hp9-green-phone.jpg) | ![](after/hp9-green-phone.jpg) |
| The green, 38 m short, 7 m up, desktop 1280 x 800 | ![](before/hp9-green-desktop.jpg) | ![](after/hp9-green-desktop.jpg) |

