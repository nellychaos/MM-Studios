# App icon brief: Scout Smash and Scout Sixes

Status: **decided 2026-10-21: option D (Plate)**, with Scout holding a racquet (Smash) or a bat with the stumps beside him (Sixes), and no balls. The final set is made by `make_icons.py` into `art/icons/smash/` and `art/icons/sixes/`. The options below are kept for the record. Sheet: [`options.png`](options.png). Mockups: `options/<option>-<game>.png`. Generator: `make_options.py`.

The share images (`og.png`, 1200x630) and the iPhone launch screens (`launch/launch-<w>x<h>.png`) use the same plate design. `make_share.py` makes them into `art/icons/<game>/` and copies the Smash set to `smash/assets/share/`. It also prints the head tags for each game.

## The job

The app icon is the first thing a player sees on the home screen, in the share sheet and in the browser tab. It must say "Scout" and say which game, at a glance.

## Where the icon appears

| Place | Size | Notes |
|---|---|---|
| iPhone home screen | 180 px (shown at about 60 px) | iOS rounds the corners itself. No transparency |
| Android home screen | 192 and 512 px, plus a maskable 512 | Android crops the maskable icon to a circle, squircle or square. Keep the art inside the central 80% circle |
| Browser tab | 32 px | A simplified version is allowed |
| Share card and launch screen | Larger | The same idea, with more room |

## Rules

1. **Readable at 60 px.** Test every option at real size on a phone wallpaper, not only at 512 px.
2. **One family.** The two icons must look like siblings from MM Studios: the same shape, layout and colours.
3. **Each game is clear.** A player with both games installed must tell them apart without reading the label.
4. **Scout is always there,** as the silhouette or as the 3D character.
5. **Brand colours:** MagicMarkets orange `#FF5408`, Easter Brown `#0A0805`, cream `#F2EBE8`. The ball colours are the only other colours: tennis felt `#E3F53C`, cricket red `#C3142C`.
6. **No emoji, no real logos, no duotone headings,** and only the game's one word if there is text.

## What did not work (the first attempt, now withdrawn)

- The sport cues in the background (court lines, pitch and stumps) made the icon busy at 60 px.
- The ball competed with Scout for the same space, and the cream Scout on orange had too little weight.
- It looked like clip art, not like a brand mark. The old roundel had more presence, because it was one strong shape.

## The options

| | Option | Idea | For | Against |
|---|---|---|---|---|
| A | **Roundel, refined** | The old roundel, kept: orange disc, dashed rings, a larger brown Scout, the game's one word ("SMASH" or "SIXES"), and the sport ball set into the top of the ring | Builds on what already worked; strongest family look; the word tells the games apart | Text at 60 px is small; the ball at the top is tiny |
| B | **Ball badge** | Scout set into the sport's own ball: the felt tennis ball or the red seamed cricket ball, on Easter Brown | Tells the games apart best (yellow or red at a glance); no text; bold at any size | Less orange, so less MagicMarkets; the brand sits in Scout only |
| C | **Character** | The 3D Scout, close and in character: the determined look over the racquet, or the batting stance | The most charm and personality; shows the game's real art | Needs dedicated renders from the model session (these mockups are crops); detail is lost at 60 px |
| D | **Plate** | The plate logo cut to a square: cream Scout on orange over a brown band with the game word, the ball where they meet | Clear, confident, closest to the existing logo set; the word is big enough to read | Text-led, like many apps; less of a mark than A or B |
| E | **Monogram** | One letter with Scout's ears: "S" for Smash, "6" for Sixes. The ball is the full stop, as in the "Scout Smash." logo | Very bold and simple; clever link to the logo's full stop | Scout appears only as ears; the "S" and "6" must be custom-drawn for the final |

## Recommendation

**A (Roundel, refined)** as the main icon, because it keeps the mark you liked and makes it work at 60 px. For the final version:
- Draw the word as custom lettering, as large as the ring allows.
- Make the ball in the ring larger, so it reads at 60 px.
- Add a 32 px version without the word for the browser tab.

**B** is the strongest alternative if telling the two games apart matters most. **C** is best for the share card and the launch screen in either case.

## Next steps

1. Nelson picks one option, or a mix, for example A with the ball colours of B.
2. Draw the final set for both games: 180, 192, 512, maskable 512 and 32 px. Smash goes in `smash/assets/icons/`, and the Sixes session copies its set into `sixes/`.
3. For C, the Scout model session renders two icon poses (a racquet and a bat), face on and close, on a plain ground.
