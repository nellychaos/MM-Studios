# Scout Swing: family brand notes

These notes come from Scout Sixes and Scout Smash, run locally with `?noapi` at 390x844 and 1440x900. I also read core/mm-studios-ui.js, core/brand/mm-studios.css and core/MENUS-REDESIGN.md (direction D, "Matchday"). Screenshots are in /workspace/mm-studios-shots/family/.

## Shared family conventions
- **Stack.** Every menu is built from core: `MMStudiosUI` components on `core/brand/mm-studios.css` tokens. Games don't draw their own menu chrome.
- **Palette.**
  - Easter Brown `#0A0805` for the ground, plus espresso and cocoa for panels and plates.
  - Cream `#F2EBE8` for type.
  - Orange `#FF5408` is used once per screen, for the primary CTA, plus Scout.
  - Each game gets one accent through `[data-game]` → `--mms-game`: Sixes `#196B8E`, Smash `#6CBFA0`. It's used only for small marks such as swatches and the active switch.
- **Type.**
  - MMS Display (Instrument Serif) for headlines, the wordmark and the big numbers.
  - MMS Inter for UI and labels.
  - Kickers are small, tracked and uppercase, in the form "Label · No. N".
  - MMS HUD (Barlow Condensed) appears only in the in-game HUD, never in menus.
- **Logo.** Top left: Scout's silhouette in orange, then "Scout / <Game>" stacked in the cream serif. It's drawn as outlined SVG.
- **Title (Matchday).**
  - The live scene sits behind the title.
  - The daily is a lower third: a kicker, a serif headline, a cream streak cell, icon facts and one orange pill CTA with a play icon.
- **Navigation.** A bottom tab bar with Today / Practice / Boards / You and line icons. Sub-screens are sheets with a grabber and a serif title.
- **Controls.** Segmented pills, row lists with an icon, label, value and chevron, and switches in the game accent.
- **You.**
  - Rows grouped into plates. Settings live here, not on a separate screen.
  - Ends with the footer "Published by MM Studios" and the ears image.
- **Pause.** A core sheet:
  - Serif "Paused", a kicker with where and the score, and an X to close.
  - An orange Resume CTA, then a Restart + Settings duo, then a quiet "Leave" (two taps in a ranked daily).
- **Results.** A kicker with a close X, a serif verdict, the number, a stats panel, one orange Share, then a duo of quiet buttons.
- **Copy.** Terse. No emojis, no exclamation marks, no em or en dashes.
- **Share image.** Easter Brown ground, cream type, orange accents and the wordmark.

## Where Swing v4 differed (before this pass)
- Menus were in uppercase Barlow (the HUD face), with custom gradient buttons.
- No tab bar: it used a stacked mode list and its own back buttons.
- The daily wasn't a lower third, and there was no family logo lockup, just a text title.
- Settings were a separate custom screen. There was no publisher footer.
- Pause and results were custom cards with no core sheet or result layout.
- Emojis and exclamations appeared in some labels.
- The share image was green and gold, not the family look.

## What changed
- **index.html**
  - Loads core/brand/mm-studios.css and core/mm-studios-ui.js.
  - Adds a `#fam` stage with title, practice, bag, you and how sections (the same structure as Smash's `#menu`), plus the `#ssres` result layer.
  - Swing's accent is `[data-game='golf3'] { --mms-game: #5A9B44 }`.
  - The game's old global button style is scoped out of `.mms`.
- **ui/ui.js**
  - **Title:** `UI.title` (Matchday) with "Daily Round · No. N", the facts "P3 P4 P5" and wind in mph, and a "Tee off" CTA. The Swing logo is drawn the family way (orange Scout and the outlined Instrument Serif) and inlined as a data URI.
  - **Tabs:** Today / Practice / Bag / You. Boards is left out because social features are on hold, and Bag takes its slot.
  - **Practice:** a segmented Free play / Range choice, course rows with swatches, and range hole grids.
  - **Bag:** set cards on `mms-plate` with `UI.bars` stats, and lock states.
  - **You:** switch rows (sound, music, left-handed, low FX), a units segment, How to play, Tutorial replay and the publisher footer.
  - **How to play:** `UI.howCards`.
  - **Pause:** the core-style sheet with a Resume CTA, a Restart + Settings duo and a quiet "Leave the course" (two taps in a ranked daily).
  - **Results:** a kicker and X, a serif verdict ("Under par" and so on), the to-par number in serif, a scorecard plate with birdies circled in orange, one orange Share, and an Again + Menu duo. There's no Board.
  - **Share image:** redrawn in the family look.
- **Kept:** the golf content, the HUD (Barlow is fine there), and the minimal rules. The tab bar and sheets hide during play, and nothing covers the flag or the landing area. Score submission and the game.js flow are unchanged.
