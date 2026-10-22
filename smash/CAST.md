# Scout Smash cast sheet

The six Smash opponents as characters. Each one has one signature item (a small 3D prop on a bone of their own skeleton), one habit after a point won and one after a point lost (Scout clips), and one line for the menus.

Status: draft for Nelson, 2026-10-22. Nothing below is built yet.

## Rules

- The reactions use only clips in the Smash clip file (`smash/assets/scout/scout_clips.glb`): `idle`, `ready`, `split_step`, `walk`, `run`, `sprint`, `forehand`, `backhand`, `backhand_slice`, `volley_fh`, `volley_bh`, `serve`, `smash`, `celebrate`, `dejected`, `groan`, `slide`, `run_turn`, `dive_L`, `dive_R`. A reaction can set the clip, a speed, a number of repeats and the face.
- "After an error" means the opponent lost the point with a ball out, into the net or a fault. "After a winner" means you hit a ball they did not reach. The game already tells these apart (`G.vis.mood.how`).
- Items: no real logos, no brand marks, no stripe patterns copied from a real brand. Each item is one mesh with one toon material and one outline hull (2 draw calls), under 1,000 triangles.
- Item colours stay clear of Scout's orange and the ball's yellow-green, and contrast with the opponent's fur.
- Scout and the ball machine keep the default reactions and wear nothing.

## The cast

### Dusty Moonballer (beginner, club hitter)

- **Item:** a faded denim bucket hat with a cream moon patch on the front. The ears come out through two holes in the top.
- **After a point won:** `split_step` three times in a row. Three giddy hops. Every point is a final at his club.
- **After an error:** `groan`.
- **After your winner:** `celebrate` with a happy face. He hops for your shot. He is just happy to be here.
- **Line:** "Hits it high, hits it slow, hits it again. Packs sandwiches for a tiebreak."

### Bjorn Boing (intermediate, topspin baseliner)

- **Item:** a sky-blue terry headband with two thin navy stripes, worn low across the forehead under the ears.
- **After a point won:** `idle`, and the face does not change.
- **After a point lost:** `idle`, and the face does not change. You cannot tell a won point from a lost one.
- **Line:** "Shows no feelings. Shows a lot of topspin."

### Martina Navrabbitova (advanced, lefty serve and volley)

- **Item:** a white sun visor with a teal brim. The only hat made for ears: the top is open.
- **After a point won:** `volley_fh` as a shadow stroke. She punches one more volley at the air.
- **After an error:** `volley_bh` as a slow shadow stroke (0.6x). She practises the volley she just missed.
- **After your winner:** `dejected`.
- **Line:** "At the net before the ball lands. Lefty, so it all curls the wrong way."

### Michael Chomp (advanced, counterpuncher)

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

Item kinds in `smash/cast3d.js`: `bucket`, `headband`, `visor`, `cap`, `wristbands`, `scrunchie`. Each kind takes its bones from the rig (`head`, `handL`, `handR`, `earL0`), so Scout Sixes can use the same module for its bowlers and fielders.
