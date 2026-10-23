# Scout Smash menus and scoreboard: audit and changes

Superseded 2026-10-23 by the Matchday redesign (`core/MENUS-REDESIGN.md`, direction D). The audit below is the record of the earlier pass.

Branch `smash-menus`, 2026-10-22. Audited at 1280x800 (desktop) and 375x812 (phone, touch) in the in-app browser and in headless Chrome. Before and after screenshots are outside the repo (they are 20 MB), in the shared session notes folder: `side-session-notes/local_0f8557ed-3c42-46fc-8b58-a23bcc0f7eff/smash-menus/` (`before/`, `after/` and four `compare-*.png` sheets).

The title, the daily result and the boards already used the MM Studios core. Every other screen used the greybox styles (`.card`, `.quiet`, `.cta`). Live Scout Sixes was the reference for the shared patterns: a back arrow and a display headline on each screen, cream "paper" lists with radio rows, a stepped setup ("Step 2 of 4"), grouped settings rows, and a "Paused" card with one orange action.

Status: each item says what was done. "Core" means a request to the platform session, and "Venue" means a request to the venue art session, because those files are not owned here.

## 1. Out of family (look)

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 1.1 | Practice, Results, Kit and match, Settings, How to play, match result | Greybox cards, grey pills and native selects. Different radius, type and colours from the core screens. | Rebuild in the MM Studios classes: `mms-plate`, `mms-paper`, `mms-btn`, `mms-cta`, `mms-tabs`, `mms-chip`, `mms-stats`. | Done |
| 1.2 | Every sub-screen | The header is a small grey arrow and a grey kicker. Sixes uses a back arrow, a kicker and a display headline. | One header for every screen: back button, kicker, display headline (`sm-head`). | Done |
| 1.3 | Title, when paused | "Resume the match" is a greybox pill above the logo. The orange action on that screen is still "Walk on court", which starts a new daily. | A "Paused" sheet over the court (the Sixes pattern): "Resume" is the one orange action. | Done |
| 1.4 | Practice | Drills are plain pill buttons with "not played" on the right. The stars are only words ("2 of 3 stars"). The drill's lesson is hidden. | A paper list: drill name, the lesson in one line, three drawn stars and the best score. Free practice is its own row on top. | Done |
| 1.5 | Drill end | The score is drawn on the canvas, with "Space or click: go again · Esc: menu" on a phone too. There is no button to the next drill. | A drill result screen: score, three stars, the ball-by-ball dots, "Go again", "Next drill", "All drills", "Menu". | Done |
| 1.6 | Match result (not daily) | Greybox card. "1 winners". The share button is hidden, so the screen has no orange action. | The core result layout: kicker, Won or Lost, the set scores, the point strip, chips for helper and kit, a stats grid for both players. "Play again" is the orange action. Plurals fixed. | Done |
| 1.7 | Daily result | The kit and stats card under the core result card is greybox. | A plate with chips and the same stats grid as the match result. | Done |
| 1.8 | HUD buttons | "Cam", "Sound", "Menu" as small text pills, about 32 px high. | Icon buttons (camera, sound on or off, pause), 44 px, with labels for screen readers. | Done |
| 1.9 | Score box | System font, flat box, points in orange for both players, long names shrink to about 9 px. | A broadcast scorebug in the HUD face (Barlow Condensed, `--mms-font-hud`): a dark plate, Scout in orange, the serve ball, dim set columns, bold games, and the points on a cream cell. | Done |
| 1.10 | Banners, calls, coach | Square boxes, system font, mixed sizes. | Rounded plates in the same family, Inter for text, the HUD face for calls. | Done |
| 1.11 | Toast | Its own greybox toast. | The core toast (`MMStudiosUI.toast`). | Done |

## 2. Confusing

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 2.1 | Kit and match | It has a "Practice drill" select and the "Ball machine" in the opponent list. Both do the job of the Practice screen. "None: play a match" is a drill option. | Kit and match is for a match only. Drills and free practice stay on Practice. A saved "Ball machine" choice falls back to the default opponent. | Done |
| 2.2 | Kit and match | Six selects on one long card. On a phone the "Play this match" button is below the fold. | The Sixes stepped flow: Opponent, Surface, Format, Kit. One choice a step, "Next: surface" at the bottom. The step dots jump to any step, so the kit is one tap away. | Done |
| 2.3 | Kit and match, opponent | "Bjorn Boing (Intermediate)" in a select. The style, the hand and the serve speed show only after you pick. | Each opponent is a row: name, tier marks, style, hand, first serve. | Done |
| 2.4 | Kit and match, tension | A 24-option select (40-63 lb). | A stepper (minus, value, plus), with the range under it. | Done |
| 2.5 | Results | The link says "Results", the header says "Best results". The drills table repeats the Practice list. | Header "Results". Daily history as a paper list, with Played, Won and Day streak on top. Drills show as a total of stars, with a link to Practice. | Done |
| 2.6 | Settings | Sound is an On/Off select. Graphics is a select of two. The camera is a select of five. | Sound and graphics are segmented tabs. The camera is a radio list. | Done |
| 2.7 | Settings, helper | The helper text does not say which board you go on. | Each level says its board: Coach and Hints are the Assisted board, Light and Off the Pro board. | Done |
| 2.6b | Settings | Settings had no build stamp and no way to send device facts with a bug report. Paper and control rows were mixed. | Agreed with the Sixes menus session: choices are cream paper radio lists (Helper, Camera), control rows are dark plates with 48 px rows (Sound, Graphics), then About with the build (the client version and the deploy commit from `sw.js`) and "Copy feedback info" (build, screen size, input, graphics, frame rate, browser; nothing is sent). | Done |
| 2.7b | Title | The helper decides the Pro or Assisted board, but you can only pick it in Settings, away from the daily. | A helper picker (Coach, Hints, Light, Off, with the board it gives) under the daily card, in the core `afterCard` slot (main 417f47a). It hides once today's ranked go has started. Settings order now matches Sixes: Helper, Camera, Sound and graphics. | Done |
| 2.8 | How to play | One block of text. On a phone you can only read the touch version, on a desktop only the keys. | Sections with headings (Swing, Swing shape, Moving, Serve, Rhythm). Tabs for "Touch" and "Keyboard and mouse", set to the device first. Keys show as key caps. | Done |
| 2.9 | Drill HUD | The lesson uses key words ("Press S", "Tap A/D") on a phone. | The touch wording (`tw()`) now applies to the drill lesson too. | Done |
| 2.10 | Score box | "Tiebreak · Match point" does not say whose match point. | The call names the player: "Match point Netratilova". | Done |
| 2.11 | Banners | "Game" and "Set" do not say who won it. | "Game Scout", "Set Netratilova". | Done |

## 3. Does not work well

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 3.1 | Title | Esc on the title screen hides the menu and puts you into the attract rally with no match. This is also the `onResult` null error that the venue session saw. | Esc resumes a paused match, goes back from a sub-screen, and does nothing on the title. | Done |
| 3.2 | Pause | "Menu" during a ranked daily goes to the title, where "Walk on court", "Practice" and "Kit and match" start another game with no warning. The ranked go then counts as it stands. | The pause sheet. "Leave the court" asks for a second tap in a ranked daily and says the result counts as it stands. | Done |
| 3.3 | After you leave a match | The court behind the title stays frozen on the last frame. | The attract rally starts again behind the title. | Done |
| 3.4 | Settings from a match | Settings and How to play are only on the title, so you leave the match to change the camera. | The pause sheet opens Settings and How to play. Back returns to the pause sheet. | Done |
| 3.4b | Phone, serve | The two-line serve prompt ("...Flick the pad sideways now for a slice") runs into the thumb pad. | On touch the prompt is one line. The tag under Scout already says how to slice. | Done |
| 3.5 | Phone HUD | The score box, the drill box and the practice box run under the Cam, Sound and Menu buttons. The drill lesson runs off the screen. | The buttons stand in a column at the right edge on a narrow screen. The boxes keep clear of them and wrap their text. | Done |
| 3.6 | Phone HUD | The PERFECT / LATE feedback sits on top of the score box. | On a narrow screen it shows under the score box. | Done |
| 3.7 | Phone HUD | The bottom prompt ignores the home bar (safe area). | The prompt and the coach panel sit above the safe area. | Done |
| 3.7b | Phone HUD | The tag under Scout ("SERVE · pad: ...") runs off the screen when Scout is near the side. | The tag stays inside the screen. | Done |
| 3.7c | Touch wording | `tw()` made sentence starts lower case ("It kicks high. pull the pad down"). | It keeps the capital. | Done |
| 3.8 | Drill end, phone | Only "tap" goes again. There is no way to the next drill. | See 1.5. Space still goes again on a keyboard. | Done |
| 3.9 | Title after a reload in a live ranked go | The orange button read "Today's go is open" and was disabled for up to 30 minutes, with no practice option. A dead end. | Core (main b40f2fe): a go not running in the page ends at once, as it stood. The title shows "See the board", the hint and Practice. "Leave the court" calls `store.leave` itself. Checked after a reload with no point played ("Left before the first point"), after a reload at 2-1 ("Left early at 2-1", so the progress record is kept after each point) and after a quit. | Done (core) |
| 3.10 | Stadium scoreboard | It showed games and points only. No sets, no server, no tiebreak label. | Venue (main 4217b7c, dc5b36f): it reads `G.match`, with the finished sets, the serve dot, "TIEBREAK" or "DAILY TIEBREAK", and the points on a cream cell, in the HUD face. | Done (venue) |
| 3.11 | Toast in a match | The core toast covered the bottom prompt. | Core `--mms-toast-bottom`: 64 px in a match, 176 px on a touch screen (above the thumb pad), and back to the default in the menus. | Done |

## 4. Kept as it was

- Every function: drills with stars, free practice, opponent, surface, racquet, strings, tension, format and helper, the racquet picture (`window.SmashKit.racquetHeroCanvas`), the camera, sound and graphics settings with the frame-rate note, How to play with its touch version, the boards, the daily result, sharing.
- The keyboard: C camera, M sound, Esc pause, Z slow motion, G debug, Space toss and next point.
- The `sm_*` storage keys, so players keep their choices.
- The `<head>` of `index.html` (the share-art session edits it). Only the inline `<style>` block and the body changed.

## 5. Shared parts in the core

The platform session moved these Smash parts into `core/brand/mm-studios.css` (main b40f2fe). Smash now uses the core names: `mms-head`, `mms-back`, `mms-steps`, `mms-list`, `mms-opt`, `mms-radio`, `mms-prow`, `mms-stars`, `mms-keys`, `mms-key`, `mms-hudb` and `mms-icon`. Sixes moves to the same names.

Agreed with the Sixes menus session (2026-10-22): lists of choices are cream paper radio lists, and control rows are dark plates. The settings order is Helper or Controls, Camera, Sound, Graphics, About. The pause sheet has one orange Resume, and the leave button needs a second tap in a ranked daily. The scorebug plate is rgba(10,8,5,0.86) with a 1 px line and a radius of 10, and the order inside follows the sport. Smash reads these numbers from `MMStudiosUI.BUG` (main a1c25d2, CORE.md "The scorebug"). Control rows on dark plates are 48 px (the core tap size) in both games.

Still local to Smash (`sm-` in `index.html`): the tier marks, the surface swatch, the kit picture and bars, the tension stepper, the Scout-against-opponent stats grid, the ball-by-ball dots, the dark-plate control rows (`sm-rows`) and the help text.

## 6. Tests (2026-10-22)

- `node smash/test.js`: all passed. `node core/conformance.js`: 56 passed, 0 failed (after the merge of main b40f2fe). `node tools/names-check.js`: 0 to fix.
- Phone view (375x812, touch) in the in-app browser, by real taps: ranked daily start, toss and serve, the pause button, Settings from the pause, a camera change, Done back to the pause, Resume, the camera and sound buttons with the core toast.
- Scripted clicks on the real buttons (phone and desktop): daily result, Board, Esc back to the title (Esc on the title now does nothing), the board's practice replay, leaving a practice replay in one tap, leaving a ranked daily in two taps with the warning, every drill result button (Go again, Next drill, All drills, Menu), the star count, the four setup steps with back and the step dots, kit, strings and tension saved, Play the match with the chosen kit, the match result and New match, Results, How to play tabs, Settings for helper, graphics 2D and Done, Esc to pause and to resume, M for sound.
- Headless Chrome captures of 20 screens and states at both sizes, with no page errors.
- Not tested on a real phone. Copy checked for em dashes, en dashes, emojis and the two-word brand.
