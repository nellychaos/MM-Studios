# Scout Sixes: menus and scorebug audit

Superseded 2026-10-23 by the Matchday redesign (`core/MENUS-REDESIGN.md`, direction D). The audit below is the record of the earlier pass.

2026-10-22. Phone view (390 x 844) and desktop. The aim: Sixes and Smash read as one MM Studios family, built on `core/brand/mm-studios.css` and `core/mm-studios-ui.js`. The Smash audit is `smash/MENUS.md` (smash-menus session). Shared patterns are agreed with that session; changes to `core/` go through the platform session.

## What Sixes has

| Screen | Where | State |
|---|---|---|
| Title | `src/ui/menu.js` `screenTitle`, core `MUI.title` | Core daily card and streak. The helper picker and the "Today" line sit below the fold on a phone |
| Team sheet: Mode, Ground, Bowling, Bat | `menu.js` | Four steps with a step bar. Cream paper rows, one orange action |
| Settings | `menu.js` `screenSettings` | Cream paper lists. Section kickers in Barlow Condensed. The build line reads `v23-share (dev)`, which is wrong |
| How to bat | `menu.js` `screenHowto` | One long block of text with `=` and `+` signs |
| Boards | `menu.js` `screenLeaderboard`, core `MUI.board` | Core tabs and board. The "Your best innings" plate below has no padding when it is empty |
| Pause | `menu.js` `screenPause` | Its own centred card. Not the core sheet |
| Result | `menu.js` `showResult`, core `MUI.result`, `src/ui/card.js` | The core card and the Sixes scorecard both show the score (0/3 twice). "off 1 balls" |
| Nets | `src/ui/nets.js` | Delivery and drill pickers in the play view |
| Tutorial | `src/ui/tutorial.js` | Step prompts in the play view |
| Scorebug | `src/ui/broadcast.js`, `src/ui/hud.js` | Barlow Condensed broadcast bug: score, overs, balls left, the format tag, then a batter and bowler row with ball dots. The NEXT button is a square orange block, not a pill |

## Findings

1. **Two token sets.** `assets/ui.css` defines its own palette (`--orange`, `--cream`) and its own font faces. They match the core values today but can drift. Fix: alias every Sixes token to the `--mms-*` token, and load the fonts once from core.
2. **Chips do not match.** Format tags use four styles: black Barlow (PRACTICE, T20, BEST), green fill (PRACTICE on Ground), outline (TEST), and blue pace or green spin pills. Fix: one chip, `mms-chip` style, Inter caps.
3. **Kickers in Barlow.** Section kickers (BATTING, SOUND) use the HUD face. The core rule is Inter for every label. Fix: `mms-kicker`.
4. **Pause is not the core sheet.** Fix: the pause screen uses the `mms-sheet` look (a bottom sheet on phones, a centred card on wide screens), with Resume as the one orange action.
5. **Settings build line is stale** (`v23-share (dev)`). Fix: read the build stamp the share build writes.
6. **How to bat is hard to read.** Fix: three short sections (Footwork, Shot, Defend and leave) and a shot map table (front or back foot by direction).
7. **The result repeats the score.** Fix: the core result card carries the score; the Sixes scorecard below keeps the batting, bowling and over-by-over parts without a second big score. "1 ball", not "1 balls".
8. **The empty best-innings plate** has no padding. Fix: the `mms-empty` pattern.
9. **The title pushes the helper picker below the fold** on a phone. Fix: the helper picker goes in a compact row under the daily card.
10. **The bat cards are tight** at 390 px (three columns, long specs). Fix: on narrow screens, one column with the art on the left, and the specs line hidden.
11. **The NEXT button** in play is a square orange block. Fix: the pill shape of the core buttons.

## Shared patterns (to agree with Smash)

| Pattern | Proposal |
|---|---|
| Pause | The core `mms-sheet` look. Title "Paused", the game's score line under it, Resume (orange), then Settings and How to play as two `mms-btn`, then the quit link as `mms-link` |
| Settings | Sections with an `mms-kicker` heading, each a dark `mms-plate` list: label on the left, control on the right, 48 px rows. Sections in this order: Controls, Camera, Sound, Graphics, About (build stamp, copy feedback info) |
| Scorebug | A dark plate top left, `--mms-font-hud`: the game's score in a cream block, then the context (overs or games), then a second row for the players. The orange tile only for Scout. The pause button is an `mms-iconbtn` top right |

## Matched to the Smash audit (smash/MENUS.md, smash-menus session)

| Smash pattern | Sixes now |
|---|---|
| Pause sheet with one orange Resume; Settings and How to play open from it | Same (bd23d58) |
| Leaving a ranked daily needs a second tap and says the result counts as it stands | "Walk back to the pavilion" turns into "Leave the innings" with that line (this commit) |
| Settings: segmented controls for short choices, a radio list for the camera | Swing scheme, Sound and Stadium detail are segmented; the five camera views are a radio list (this commit) |
| Scorebug: dark plate, HUD face, Scout in orange, the live score on a cream cell, context dim | The score cell is cream; the format tag is dim on the plate (this commit) |
| 44 px icon buttons in the HUD | The pause button is a 44 px round icon button (bd23d58) |

Agreed with smash-menus (2026-10-22): lists of choices are cream paper radio lists (as in the setup steps), and control rows are dark plates with 48 px rows. Order: Controls or Helper, Camera, Sound, Graphics, About. The leave control is a full-width ghost button; in a ranked daily the first tap turns it into "Tap again to leave" (danger) with the hint "Your ranked go counts as it stands: 24/1. Later goes today are practice." A tap on the backdrop resumes. The scorebug plate is rgba(10,8,5,.86) with a 1 px line and radius 10 in both games; the order inside follows the sport. Sixes has done all of this (this commit).

How to bat has Touch and Keyboard and mouse tabs, set to the device first, as in Smash. The helper picker hides once today's ranked go has started, as in Smash (this commit).

Status 2026-10-22: no differences left (smash-menus 28ed7b4). Control rows on dark plates are 48 px in both games; Smash reads the scorebug numbers from `MMStudiosUI.BUG`. Next step when wanted: move the Sixes `ss-` classes and the bug markup to the core `mms-` parts (core b40f2fe, a1c25d2).

## On the core parts (core b40f2fe, a1c25d2)

| Sixes before | Core part now | Sixes keeps (labelled block at the end of `assets/ui.css`) |
|---|---|---|
| `ss-top`, `ss-back`, `ss-label`, `ss-steps` | `mms-head`, `mms-back` (core back icon), `mms-kicker`, `mms-steps` (done steps go back; done dim, current bright) | the slim 18 x 3 px step bar, a 40 px back button |
| `ss-paper` + `ss-row-item` + `ss-tick` (Mode, Ground, Bowling, Camera) | `mms-list` + `mms-opt` (`role=radio`, `aria-checked`) + `mms-radio` | display-face titles, 72 px rows, white for the chosen row; one grid row |
| `ss-li` (settings control rows) | `mms-prow` | 48 px rows and the line colour on the dark plates |
| `#ss-pause-fab` | inside `mms-hudb` | the drawn pause bars (core has no pause icon) |
| `hud-bug`, `hud-score` | `mms-bug`, `mms-bug__score` (the inset cream cell) | the orange Scout tab, overs, balls left and format cells, a 21 px score |

Before and after screenshots (phone and desktop, every screen) match except: list rows about 4 px taller, the step bar dims done steps, the back arrow is the core icon, and the score sits in the core inset cell.

## Done

| Finding | Fix | Commit |
|---|---|---|
| 1 Two token sets | `ui.css` aliases every token to `--mms-*`; the font faces come from core only | bd23d58 |
| 2 Chips | One chip: Inter caps, pill outline; pace, spin and practice as a coloured dot | bd23d58 |
| 3 Kickers | Inter (`mms-kicker` size); Barlow stays only in the in-game scorebug | bd23d58 |
| 4 Pause | The core sheet look: a bottom sheet on phones, a centred card at 640 px and wider; the score line under the title | bd23d58 |
| 5 Settings | Dark plate lists, 48 px rows; sections Controls, Camera, Sound, Graphics, About (the build line is in About). The dev page still shows the placeholder build line; the share build writes the real stamp | bd23d58 |
| 6 How to bat | One list (Footwork, Shot, Leave, Run, Risks), each label above its text, and a shot map table; the long text that repeated the list is gone | bd23d58 |
| 7 Result | With the core card, the scorecard drops its own verdict and big score | this commit. "1 balls" is in `core/games.js` (platform session) |
| 8 Empty best innings | Padding and the `mms-empty` text colour | bd23d58 |
| 9 Title | The helper picker is a core segmented control on a plate, right under the daily card, with the board it plays for and today's bowlers. It fills the core title's `afterCard` slot (core 417f47a), so the CSS work-around is gone | bd23d58, this commit |
| 10 Bat cards | One column under 440 px, the art on the left, the specs line hidden | bd23d58 |
| 11 Canvas buttons | Pills: orange with Easter Brown text for the action, else a dark plate; "Next ball", "Run", "Back" in sentence case | bd23d58 |
| In-play overlays | The per-ball card, the nets panel, the tutorial panel and the speed graphic use the core font and palette (the neon timing colours are now the system good, gold and bad) | 2a631eb |
| Tutorial model text | The tutorial and How to bat share one shot map (`shotMapHTML` in `controls.js`); the tutorial text is three short lines | 2a631eb |
| Shot cards | Titles in the display face, Easter Brown (orange is for Scout and the main action only) | 2a631eb |
| Buttons | `ss-cta` is the core action (Easter Brown 800 text on orange); `ss-btn` is the core plate button | bd23d58 |

## Accessibility (2026-10-22, the Smash checklist a11y-checklist-for-sixes.md, core MMStudios.access)

| Point | Sixes now |
|---|---|
| Settings | Settings > Accessibility: Reduce motion, Larger text, High-contrast HUD, each Device / On / Off ("Set by your device until you choose"); the device follows `matchMedia` changes |
| Larger text | Every menu screen has `mms-scale` (125%); the HUD panels (scorebug, per-ball card, nets card, pause button) zoom too; on phones the large scorebug drops the balls-left and format cells |
| Contrast | High contrast: solid HUD plates with a brighter edge, dim HUD labels in cream (the core handles the menus) |
| Motion | Reduce motion: no camera kick on contact, no screen or roll animations, no press scale |
| Screen reader | A polite live region with one sentence after each ball ("Four. Scout 24 for 1. 7 balls left."); the canvas has a name, the WebGL canvas is hidden |
| Focus | Radio lists have one tab stop and arrow keys; a redraw keeps the focus on the same control; play takes the focus from the menu, so Space reaches the game |
| Targets | 44 px for the back button, step dots and segmented controls (the core parts) |
| Zoom | The viewport allows zoom; only the canvases keep `touch-action: none` |
| Not done | The canvas HUD (footwork pad, Next, Run and Back pills, coach line) does not scale with Larger text; no measured contrast pass on the WebGL frame; sound-only cues not audited (Sixes sounds are crowd, bat and calls, each with a picture already) |

