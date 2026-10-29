# Scout Smash cast sheet

The six Smash opponents as characters. Each one has one signature item (a small 3D prop on a bone of their own skeleton), one habit after a point won and one after a point lost (Scout clips), and one line for the menus.

Status: approved by Nelson and built, 2026-10-22 (branch `characters`). Eight opponents: Andy Furry and Lleyton Chewitt were added the same day (Nelson approved both); they join the daily pool on 2026-10-26 (a dated pool, so no past day changes). Names: Nelson kept Bjorn Boing, Pete Hopras and Steffi Grass, and picked Tim Henmunch (was Dusty Moonballer), Martina Netratilova (was Martina Navrabbitova) and Novak Jogovic (was Michael Chomp). The config ids `dusty`, `martina` and `chomp` stay, because the daily pick uses them.

## Rules

- The reactions use only clips in the Smash clip file (`smash/assets/scout/scout_clips.glb`): `idle`, `ready`, `split_step`, `walk`, `run`, `sprint`, `forehand`, `backhand`, `backhand_slice`, `volley_fh`, `volley_bh`, `serve`, `smash`, `celebrate`, `dejected`, `groan`, `slide`, `run_turn`, `dive_L`, `dive_R`. A reaction can set the clip, a speed, a number of repeats and the face.
- "After an error" means the opponent lost the point with a ball out, into the net or a fault. "After a winner" means you hit a ball they did not reach. The game already tells these apart (`G.vis.mood.how`).
- Items: no real logos, no brand marks, no stripe patterns copied from a real brand. Each item is one mesh with one toon material and one outline hull (2 draw calls), under 1,000 triangles.
- Item colours stay clear of Scout's orange and the ball's yellow-green, and contrast with the opponent's fur.
- Scout and the ball machine keep the default reactions and wear nothing.

## The cast

### Tim Henmunch (beginner, club hitter)

- **Item:** a faded denim bucket hat with a cream moon patch on the front. The ears come out through two holes in the top.
- **After a point won:** `split_step` three times in a row. Three giddy hops. Every point is a final at his club.
- **After an error:** `groan`.
- **After your winner:** `celebrate` with a happy face. He hops for your shot. He is just happy to be here.
- **Line:** "Hits it high, hits it slow, hits it again. Packs sandwiches for a tiebreak."

### Bjorn Boing (intermediate, topspin baseliner)

- **Item:** a sky-blue terry headband with two thin navy stripes, worn low across the forehead under the ears.
- **After a point won:** `idle`, and the face does not change.
- **After a point lost:** `idle`, and the face does not change. You cannot tell a won point from a lost one. (In play `idle` shows as his ready stance: he does not move at all.)
- **Line:** "Shows no feelings. Shows a lot of topspin."

### Martina Netratilova (advanced, lefty serve and volley)

- **Item:** a white sun visor with a teal brim. The only hat made for ears: the top is open.
- **After a point won:** `volley_fh` as a shadow stroke. She punches one more volley at the air.
- **After an error:** `volley_bh` as a slow shadow stroke (0.6x). She practises the volley she just missed.
- **After your winner:** `dejected`.
- **Line:** "At the net before the ball lands. Lefty, so it all curls the wrong way."

### Novak Jogovic (advanced, counterpuncher)

- **Item:** a red baseball cap, peak forward, with a small carrot stitched on the front.
- **After a point won:** `run` on the spot, fast (1.3x), for about one second. A victory jog. He does not stop running.
- **After a point lost:** `groan`, both times. Paws on the head. It is the cramp.
- **Line:** "Gets every ball back. Eats a carrot at every changeover."

### Pete Hopras (elite, big server)

- **Item:** oversized white terry wristbands with a thin navy stripe, one on each wrist.
- **After a point won:** `smash` as a shadow stroke. The slam dunk, with no ball.
- **After a point lost:** `dejected`, both times. The famous slump. He walks like this when he wins too.
- **Line:** "Aces you, then looks bored about it."

### Steffi Grass (elite, forehand hunter)

- **Item:** a hot-pink scrunchie round the root of the left ear, like a ponytail.
- **After a point won:** `forehand` as a shadow stroke. One more forehand, for practice.
- **After an error:** `groan`.
- **After your winner:** `split_step` at 1.3x. She is already bouncing for the next point.
- **Line:** "Runs round her backhand to hit forehands. All of them."

### Andy Furry (advanced, slice and lob grinder)

- **Fur:** slate grey.
- **Item:** a navy woolly bobble hat with a white turn-up stripe and a white bobble. The ears come out through two holes. It might rain.
- **After a point won:** `dejected`, and the face does not change. He wins the point and looks as if he lost it.
- **After an error:** `groan` twice, fast (1.3x). A long talk with himself.
- **After your winner:** `celebrate`, slow (0.6x), with a sad face. Sarcastic applause.
- **Line:** "Runs down every ball and moans about each one. Brings a woolly hat, just in case."
- **Game:** slices a lot of backhands, lobs often and drops now and then (Novak Jogovic plays deep, heavy balls instead).

### Lleyton Chewitt (intermediate, returner and runner)

- **Fur:** silver grey (agouti brown read too close to Novak at range).
- **Item:** a plain white cap worn backwards (peak at the back, no badge). Nelson chose it over sunglasses. Novak's cap is red, faces forward and has the carrot.
- **After a point won:** `celebrate` twice, fast (1.5x), with a happy face, and a "C'mon!" speech label above his head.
- **After an error:** `groan`, fast (1.4x).
- **After your winner:** `backhand` as a fast shadow stroke (1.3x). He shows you how he would have hit it.
- **Line:** "Takes your serve on the rise. Shouts C'mon at the umpire, the crowd and the net post."
- **Game:** flat drives, fast legs, a big lob. The second intermediate, between Bjorn Boing and the advanced players.

### Balance of the two new opponents (smash/tools/balance.js, a bot with 25 ms timing noise, 100 points; Scout's win rate)

| Opponent | Hard | Clay | Grass |
|---|---|---|---|
| Tim Henmunch (beginner) | 97% | 96% | 91% |
| Bjorn Boing (intermediate) | 62% | 71% | 61% |
| **Lleyton Chewitt (intermediate)** | **63%** | **68%** | **63%** |
| Martina Netratilova (advanced) | 46% | 57% | 47% |
| **Andy Furry (advanced)** | **38%** | **52%** | **45%** |
| Novak Jogovic (advanced) | 30% | 23% | 34% |
| Pete Hopras (elite) | 32% | 40% | 21% |
| Steffi Grass (elite) | 28% | 36% | 20% |

Andy's first numbers (err 2.0, timing 12 ms) made him as hard as the elite players on hard and grass (28%, 26%). He now has err 2.6, depthErr 1.05 and timing 14 ms.

## Builds (added 2026-10-29, art polish)

Each opponent also has a build: a width and a height factor on the family scale (`CAST_BUILDS` in `smash/cast3d.js`; the renderer sets them on the opponent's holder in `setCast`). So the cast differs in silhouette as well as in fur and item. The factors are small, so the racquet still meets the sim's contact points.

| Opponent | Width | Height | Silhouette |
|---|---|---|---|
| Tim Henmunch | 1.08 | 0.94 | short and round |
| Bjorn Boing | 1.03 | 1.00 | square and solid |
| Martina Netratilova | 0.96 | 1.04 | tall and lean |
| Novak Jogovic | 0.95 | 1.01 | lean |
| Pete Hopras | 1.00 | 1.07 | the tallest |
| Steffi Grass | 0.97 | 1.03 | long and athletic |
| Andy Furry | 1.02 | 0.99 | a grinder's frame |
| Lleyton Chewitt | 0.94 | 0.96 | small and wiry |

One signature item each, as before. A new kind, `sunhat` (a floppy cricket sun hat), is for the Sixes fielders.

## Where it shows

- **In every match:** the item on the opponent, at all three venues, on desktop and phone.
- **After each point:** their own won and lost reactions.
- **Kit and match:** the line under each opponent in the opponent list.
- **Daily:** the line on today's daily card (before you play) and on the daily result.

## Data (config.js)

Each opponent gets a `cast` block. The renderer and the menus read only this.

```js
cast: {
  item: { kind: 'bucket', colours: { main: '#5b78a0', trim: '#f3e7b5' } },
  win:  { clip: 'split_step', reps: 3 },
  error:  { clip: 'groan' },
  winner: { clip: 'celebrate', face: 'happy' },
  line: 'Hits it high, hits it slow, hits it again. Packs sandwiches for a tiebreak.'
}
```

Reaction fields: `clip`, `rate` (default 1), `reps` (default 1; the last frame holds after the last repeat), `face` (`happy`, `sad` or `none`; default by the point). A reaction whose clip is missing falls back to the default (`celebrate`, `groan`, `dejected`).

A reaction can also carry `shout` (text): a speech label above the head while it plays (Lleyton's "C'mon!").

Item kinds in `smash/cast3d.js`: `bucket`, `headband` (`badge: 'RF'` stitched letters), `visor`, `cap` (`back: true` worn backwards, `badge: false` no carrot), `beanie`, `wristbands`, `scrunchie` (`ear: 'L'` or `'R'`), `sunhat`, and for the depth cast `bandana`, `shorts`, `braids`, `headphones`, `cardigan`. Each kind skins to bones of the rig (`head`, `lowerArmTwistL`, `lowerArmTwistR`, `earL0`, `earR0`), so Scout Sixes can use the same module for its bowlers and fielders.

## Measured (2026-10-22)

| Item | Desktop triangles | Phone triangles | Draw calls |
|---|---|---|---|
| bucket (Tim) | 452 | 302 | 2 |
| headband (Bjorn) | 528 | 352 | 2 |
| visor (Martina) | 312 | 208 | 2 |
| cap (Novak) | 464 | 344 | 2 |
| wristbands, both (Pete) | 392 | 280 | 2 |
| scrunchie (Steffi) | 720 | 320 | 2 |
| beanie (Andy) | 752 | 472 | 2 |
| cap, backwards, no badge (Lleyton) | 408 | 288 | 2 |
| "C'mon!" label (Lleyton's win, while it shows) | 2 | 2 | 1 |

Every opponent at all three venues, in a match: desktop 34-36 draw calls a frame (192-243k triangles), phone 32-34 calls (70-87k triangles, LOD1 body). Andy and Lleyton measured after the main merge: desktop 35-36, phone 33-34. The phone tier (touch devices) uses 16 lathe segments, desktop 24. No console errors (the local static server rejects the API POSTs; that is not the game).

## The depth cast (added 2026-10-29, branch `smash-cast`)

The five planned opponents from `DEPTH.md` section 6. Each has a build, a fur colour, one signature item in play and, for two of them, a walk-on item. They are not in the daily pool yet (a dated pool change from a future Monday). Their souvenirs are in the locker (`smash/progress.js` PLANNED): beat the opponent to unlock it.

### Roger Fluffderer (elite, all-court, one-handed backhand)

- **Fur:** fawn. **Build:** 0.98 x 1.03, tall and easy.
- **Item:** a white headband with RF stitched on the front in navy (plain block letters, not a logo).
- **Walk-on:** a cream cardigan with a gold-beige hem, cuffs and placket and four buttons, over the headband. It shows before the first point and at the change of ends.
- **After a point won:** `backhand_slice` as a slow shadow stroke (0.8x), happy. He admires the one-hander.
- **After an error:** `idle`, poker face. **After your winner:** `idle`, a gracious smile.
- **Line:** "Makes it look easy. Walks on in a cardigan, wins in a headband."

### Rafa Nadill (elite, lefty topspin grinder)

- **Fur:** tan. **Build:** 1.07 x 1.02, broad.
- **Left-handed** in the sim (config `hand: -1`) and in the render: the model is drawn mirrored, so the racquet is in his left paw and his forehand is on his left (see "Left-handers" below). Martina Netratilova, the other lefty, now renders left-handed too.
- **Item:** a purple bandana with a white hem stripe, a knot and two tails at the back, and long white shorts to the knee with a purple hem (one merged mesh).
- **After every point** (`always: true`): the shorts tug. His free paw goes to the back of the waistband and pulls, twice (`tug: true`, a hand IK pose on top of the reaction clip). Happy after a point won, a poker face after a point lost.
- **Line:** "Tugs his shorts after every point. Then hits it with more topspin."

### Serena Willyams (elite, power baseliner, big first serve)

- **Fur:** cocoa. **Build:** 1.06 x 1.04, big and strong.
- **Item:** a gold visor, and beaded braids from under it to the shoulders, each braid with a white and a gold bead (one merged mesh).
- **After a point won:** `celebrate`, happy. **After an error:** `groan`, slow (0.8x). **After your winner:** `split_step` twice, a sad face: already set for the next one.
- **Line:** "Serves at the speed of a sports car. Straightens the gold visor first."

### John McBunroe (advanced, serve and volley)

- **Fur:** rosy brown. **Build:** 0.95 x 0.99, wiry. Right-handed (Martina is the lefty serve and volley player).
- **Item:** a red terry headband with two white stripes.
- **After an error:** `groan` (1.2x), a sad face, and the speech label "You cannot be serious!" (the label widens for a long line and stays up 2.2 s).
- **After a point won:** `volley_fh` as a quick shadow volley (1.2x). **After your winner:** `dejected`.
- **Line:** "Serves, volleys, then argues about it. Every call is a bad call."

### Naomi Oatsaka (advanced, first-strike hitter)

- **Fur:** mauve. **Build:** 0.96 x 1.06, long and tall.
- **Item:** a white visor with a black underside.
- **Walk-on:** black headphones with pink cushions over the visor, the band in front of the ears.
- **After a point won:** `serve` as a shadow serve, poker face. **After an error:** `groan`, slow (0.7x), sad. **After your winner:** `idle`, sad.
- **Line:** "Hits the first ball hard and the next one harder. The headphones come off at the last moment."

### Ladder

Measured with `tools/difficulty/ladder.js` (DIFFICULTY.md, "The opponent ladder"): a good player at Light wins 47-49 percent of points against Roger, Rafa and Serena (the Elites 39-49), 64 percent against John and 58 against Naomi (the Advanced 58-68).

### New data fields

- `calls: false`: the opponent has no recorded umpire calls yet. `smash/audio.js` still calls the score and Scout's name, and leaves out theirs (no "Advantage Fluffderer", no "Game, Fluffderer"). The five need 25 Chatterbox clips each across the five venue sprites (`art/sound/tools/make_calls_chatterbox.py`); then remove the flag.

- `cast.walkOn`: an item spec worn only at the walk-on (before the first point of a match and during the change of ends). The renderer builds the main item and a second copy with the walk-on merged in, and shows one of them, so the opponent stays at 2 draw calls.
- `item.with`: more item specs merged into the same mesh, each with its own colours (Rafa's bandana and shorts, Serena's visor and braids).
- `item.badge` on a `headband`: stitched letters on a plain band (`'RF'`; the letters R and F are drawn).
- Reaction `tug: true`: the shorts tug on top of the clip. `cast.always: true`: the cast reaction plays after every point (otherwise half of them).
- New kinds in `smash/cast3d.js`: `bandana`, `shorts`, `braids`, `headphones`, `cardigan`. The shorts and the cardigan skin to the hips, thighs, spine, chest and arms, so they move with the legs and the body.

### Left-handers

The sim plays a left-hander mirrored (`hand: -1`). The renderer now does the same: before the rig runs, it reflects the contact point, the hand targets and the look target in the player's own side-to-side plane and solves a right-hander against them; after the rig, it reflects the drawn model (holder scale x -1) about that plane. The rig reads world matrices, so it never sees a negative scale. Measured in a bot rally: the contact warp misses by 8 mm at the median for Rafa (12 mm for a right-hander), and the racquet socket sits 0.14 m to the player's left.

### Measured (2026-10-29, desktop, 24 lathe segments)

| Item | Triangles | Draw calls |
|---|---|---|
| RF headband (Roger) | 212 | 2 |
| RF headband and cardigan, the walk-on (Roger) | 1,268 | 2 |
| bandana and shorts (Rafa) | 1,240 | 2 |
| gold visor and braids (Serena) | about 1,000 | 2 |
| red headband (John) | 528 | 2 |
| white visor (Naomi) | 312 | 2 |
| white visor and headphones, the walk-on (Naomi) | 816 | 2 |
| "You cannot be serious!" label (John's error, while it shows) | 2 | 1 |

The merged items (Rafa's, Serena's and both walk-ons) are over the 1,000-triangle guideline for one prop by a little: each is two or three props in one mesh, still 2 draw calls. The phone tier uses 16 segments and fewer braids (5, not 6) and bead facets.

## How to check

On a local server, open `/smash/` and run `await import('./tools/cast_check.js')` in the console. Then `cast.hold('pete', 'clay')` starts a paused match, `cast.face()` puts a close camera on the opponent, `cast.react('win' | 'error' | 'winner')` plays a reaction, and `cast.info()` gives the item and the frame's draw calls. `node smash/test.js` checks that every opponent has an item kind, three reactions from the Smash clip file and a clean line.
