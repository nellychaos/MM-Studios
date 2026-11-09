# Consistency: Scout Smash and Scout Sixes as one studio

Item 6 of the polish batch (2026-10-29, branch `consistency`). The audit of each shared surface in both games, at 375x812 and at 1280x800, and the one pattern both games now use. The core parts are in `core/mm-studios-ui.js`; the design rules are in `core/CORE.md`.

Pictures: before (`main` 9990b96) and after (this branch), each surface in each game at both sizes, are in the shared session notes folder under `consistency/before` and `consistency/after`.

## The rule

One word for one thing, one layout for one surface. A game keeps its sport: its drawings, its score panel, its rows, its names. The frame around them is the core's.

## The surfaces

| Surface | Smash before | Sixes before | The one shared pattern (now) |
|---|---|---|---|
| Title (Today) | Core `title()`, button "Play" | Core `title()`, button "Bat" | Core `title()`. The orange button is "Play" in both (`WORDS.play`). The facts, the seed and the helper row stay the game's |
| Practice | Appbar, Tour row, opponent cards, court, format, kit, "Play \<name\>", drills | Appbar, Series row, mode tabs, ground, bowling, bat, "Bat", Tutorial row | Same frame (appbar, rows, one orange button). The orange button says "Play" (Smash adds the opponent's name). The content stays sport-specific |
| How to play | Own appbar "How to play", Touch/Desktop as a radio group, seven drawn cards, the key list, the first match row | Own appbar "How to bat", Touch/Desktop as tabs (`role=tab`, no tab panel), four drawn cards, Shot map and first match rows | Core `howto()`: the header "How to play", the Touch and Desktop choice (`segmented`, a radio group with arrow keys), the game's cards, then the game's own block. The choice redraws the cards in place. Every route says "How to play" |
| Result: the daily | Core `result()`, buttons Share, "Board", "Again"; meta "Helper Hints" | Core `result()`, the same buttons; meta "Hints helper" | Core `result()`, now built on `resultCard()`. Share, then "Boards" and "Play again". The meta reads "Helper \<level\>" in both |
| Result: a match or an innings | Its own copy of the card markup: "Play again", "New match", "Stats" | Its own copy: "Pad up again", "Boards", "Menu" (and a close button that also goes to the menu) | Core `resultCard()`: "Play again", then "Practice" and "Stats". The close button goes to Today. Meta: "Helper \<level\>" and the racquet or the bat. The panel is the game's (the scorebug, the scorecard) |
| Result: a drill (Smash) | Its own card, "Go again" | (no drills) | Core `resultCard()` (wave 2): the score and the stars in the panel, what the next star needs in the status slot, "Play again", then the next drill and "All drills" |
| Result: a tour stop or a weekly event | Its own card: the scorebug, then the stars rows or the week's best, "Play it again" | The series or event plate above the innings card, the awards inside it, so the close button and Play again moved down | Core `resultCard()` (wave 2) in both games. Where the stop or the week stands goes in the status slot (`o.status`) under the score; new awards go under the buttons (`o.earned`). The close button stays at the top right, and Play again stays on the first screen at 375x667 |
| Settings (You) | Rows in three groups and an Access group; only "Access" had a label; Helper, Camera, 3D; Your player; the foot's build stamp overwrote "Published by MM Studios" | Rows in four groups; Swing, Sensitivity, Camera, then Detail alone; no Your player row; no Helper row; the report status in a line under the rows | Core `settings()`: the groups Play, Sound, Access, More, each with its label, then the publisher line and the build. Play holds the game's rows (both now have Helper first). Sound holds the game's sound rows as they are (the sound session's controls). More: How to play, the lab, Your player, Clubs, Leagues, Send feedback (the feedback sheet, with Copy details in it), Privacy (2026-10-29: one feedback row). The core binds Access, More and the feedback row; "Copied. Paste it into your message." in both |
| Access options | Own rows and own handler | Own rows and own handler | In the core settings panel: Reduce motion, Larger text, High-contrast HUD, "Auto" while they follow the device. The game gets the new values through `onAccess` |
| Pause | Core sheet built by hand: "Paused", Resume, Settings, How to play, "Leave the court" | Its own plate over a glass layer (not the core sheet: no close button, where the match stands to the right of the title): Resume, Settings, "How to bat", "Walk back to the pavilion" | Core `pause()`: a sheet titled "Paused", where the match stands, Resume (the one orange button), Settings and How to play, then "Leave". A ranked go asks twice ("Tap again to leave") and says it counts as it stands. Escape, the close button or a tap outside resume |
| Share sheet | Core `share()` from the daily result | The same | Unchanged: core `share()` from the daily result, the same entry points for the club boards session. The button is "Share" ("Share the ranked result" after a practice replay) |
| Boards tab | Appbar "Boards", core `board()`, a "Practice replay" button after the daily | Appbar "Boards", core `board()`, then "Your best innings" saved on the device | Core `board()` in both. The extra under it stays the game's (the Best innings list is a Sixes mode) |
| You tab | Appbar "You", Stats and Settings tabs, Settings first | The same | The same (already shared) |
| Loading and errors | Core board states (skeleton rows, "Try again", the no-API line); the game's own loading veil | The same board states; the game's own loading veil | Unchanged: the core board and sheet states are shared; each veil stays with its renderer |
| Button words | Play, Board, Again, Play again, New match, Stats, Leave the court, Go again | Bat, Board, Again, Pad up again, Boards, Menu, Walk back to the pavilion, How to bat | `MMStudiosUI.WORDS`: Play, Play again, Share, Boards, Practice, Stats, Settings, How to play, Paused, Resume, Leave, Tap again to leave, Menu, Send feedback, Helper |
| Icons | Core icons; Stats used the Boards icon | Core icons; Menu used the Today icon | Core icons. Boards = `boards`, Stats = `you` (Stats lives under You), Practice = `practice`, Play again = `again` |
| Spacing and type | Core classes (`mms-res`, `mms-rows`, `mms-sect`, `mms-cta`, `mms-qb`) | The same classes, with its own pause plate (`.ss-pause`) | The core classes only on these surfaces. Groups in settings have a section label each |

## Copy rules (checked by `core/consistency-test.js`)

- No em or en dashes and no emojis in the core UI, `smash/game.js` or `sixes/prototype/src/ui/menu.js`.
- No exclamation marks in the copy.
- No heading in two colours (the browser test reads the computed colour of every part of every heading on these surfaces).
- The label is "MM Studios": "Published by MM Studios" in the foot of the settings.

## Wave 2: phone screens (2026-10-29)

`tools/screen_audit.mjs` walks every screen in both games at 375x667 and 390x844 (the title, Today, Practice, Boards and Week, You, the settings to the end, How to play, Your player, Clubs, Leagues, Send feedback, the kit or the bat, the tour, the pause, the match or innings result, the daily, the tour stop, the weekly event, the drill, a challenge link and a league link). On each one it lists text cut off or wider than the screen, controls off the side or covered, tap targets under 44 px, focus traps, text contrast (laid over white where the stack is see-through), bars on the top or bottom edge with no safe-area padding, and headings with part in orange. `npm run test:screens` runs it and fails on any finding.

- The tour, event and drill results now use the core card (above).
- A toast sits above the tab bar while the tab bar shows (a club or league link lands on Today). Before, the league toast covered the tabs.
- Send feedback: one row in both games, "Copied. Paste it into your message." for Copy details online and in a static build.
- The copy scan (strings and page text in the core, both games, the hub and the privacy page) finds no em or en dashes and no emojis. The Sixes tutorial uses text stars (★) and check marks, which are not emoji. "C'mon!" is a cast shout, not an instruction.

## Scout Swing (2026-11-03)

- **Pause:** Swing built its own copy of the core sheet ("Restart" or "Re-tee", Settings, "Leave the course", no How to play). It now uses the core `pause()`. The core pause takes one action of the game's own (`o.extra`): a quiet button under Resume, which is "Restart" in a round and "Re-tee" on the range. Swing also gets How to play on the pause, and "Leave" with the core two-tap guard.
- **How to play:** Swing had its own header and four small cards (Aim, Swing, Wedge, Putt). It now uses the core `howto()` screen with the Touch and Desktop choice and six cards in the core drawing style: Aim, Swing (with wedges), Strike pad, Tempo, Putt and Green read. Swing plays the same way with a thumb or a mouse; only the words change.
- **Phone screens** (32 screens at 375x667 and 390x844, `tools/screen_audit.mjs --game swing`): before, 76 findings. The 27 range hole buttons were 32 px wide, the m and yd units 32 px, the quiet par cells 4.4:1, and on a fast round end the last hole's card turned on under the result card, with the play HUD still under it (both reachable by the keyboard). After: 0 findings. Hole buttons wrap, five or six to a row; segmented tabs are at least 44 px wide (core); the quiet par colour is #A0938F; the round-end card hides the old card and the HUD.
- **Copy:** the Swing strings and page text have no em or en dashes, no emojis and no exclamation marks. The HUD re-tee button uses the core icon instead of a text arrow.

## Assist levels and one board (2026-11-03, docs/systems-design.md 1.1 and 1.2)

- **Levels:** Beginner, Amateur, Pro, Elite in Smash and Sixes (was Coach, Hints, Light, Off): the daily card, the settings row and picker, the result meta ("Amateur level"), the Smash share text and match log, the tour stars ("Win at Pro or Elite"), the Sixes series hint and two achievements ("at Elite"). The records keep their stored helper ids; `games.js` maps them for display (`levelName`), so no ranked record or replay changes. The word "Helper" is now "Level" (`WORDS.helper`).
- **Boards:** the division tabs ("Pro board", "Assisted board") are now two chips on one board: Everyone (chosen first) and Pro and Elite. Every row has a level badge. The API takes `division=all` for Everyone and adds `level` and `chips` to a board; with no division it keeps the old default, so the hub and live clients do not change.
- **Swing:** no levels yet (the difficulty session adds them). The badge and the chips work for any game with divisions, and the level map takes the new ids Swing will store.
- **Tests:** `api/levels-test.js` (in `npm test`), `core/consistency-test.js`, and the board chips in `tools/consistency_ui.test.mjs`.

## Assist, not level (2026-11-09)

Nelson: one word for one meaning. The setting is "Assist" in every game (Beginner, Amateur, Pro, Elite); "Level" means only the player level from the rewards ("Level 7"). Smash and Sixes now say "Assist" on the daily card, the settings row and picker, and the result meta ("Assist: Amateur"); the Smash share line, HUD line and match log say "Assist: Amateur"; the board badge's title says "Assist: Elite". Swing already said "Assist". Stored ids and replays do not change. `core/consistency-test.js` scans the player copy of the three games and the hub, and fails on any use of "level" for the assist.

## Tests

- `node core/consistency-test.js` (in `npm test`): the core exports the shared parts, both games call them, the Sixes bundle carries them, no game builds its own copy, the old words are gone, and the copy rules hold.
- `npm run test:consistency-ui` (`tools/consistency_ui.test.mjs`): both games in headless Chrome at phone and desktop size. The settings panel, How to play, the pause, the match result and the daily result are the core parts, they show the same words in both games, no heading mixes colours, nothing scrolls sideways, and the console has no errors. `--shots <dir>` saves a picture of each surface.

## Not changed here (other sessions own them)

- The guided first match, the coach and the drills' layout (difficulty), the cameras (mechanics), progression and the tour results (progression), share cards and club links (club boards), venues and the cast (art), the sound controls (sound). The sound rows sit in the settings panel's Sound group exactly as the games pass them.
- The old Grok QA scripts `sixes/prototype/tut_exit.qa.cjs` and `sweep.qa.cjs` now click the core pause sheet (`[data-core="pause"] [data-resume]`, `[data-set]`, `[data-help]`, `[data-quit]`).
