# Scout Smash accessibility: audit and fixes

Branch `smash-a11y`, 2026-10-22. The audit uses WCAG 2.2 AA where it applies to a real-time game. The game rules, the sim, the timing windows and the daily did not change. Every fix is presentation, menus or input help.

Status: "Done" is fixed on this branch. "Done (core)" was a request to the platform session (`core/` is not owned here), and the platform session fixed it on main in 5e2761f. "Core" is a request that is still open (the list is in the shared notes folder, `a11y-core-requests.md`, items 17-22). "Decision" needs a product decision and is not done.

How it was checked: the in-app browser (Chromium) at 1280x800, 800x500, 640x400 (a 1280x800 window at 200% zoom) and the phone view (375x812, touch), keyboard only. Contrast is the WCAG relative-luminance ratio. Court and scene colours were read from the WebGL frame (`gl.readPixels`) on all three venues, not guessed. Colour-blind checks use the Machado (2009) simulation for protan, deutan and tritan vision, and a CIE Lab colour difference (dE). `smash/a11y.js` holds the maths and `node smash/test.js` runs the checks.

## The settings (Settings, "Accessibility")

Three On/Off rows. Each follows the device until the player picks one, and the note under the row says so.

| Setting | Follows the device | What it changes |
|---|---|---|
| Reduce motion | `prefers-reduced-motion: reduce` | No camera shake. The Follow camera eases after Scout (about 0.4 s). The change of ends is one cut, not the 180 degree swing. Menu sheets and toasts do not slide or fade. |
| Larger text | A browser text size of 19 px or more | The HUD at 125% (laid out for a smaller screen, so it still keeps clear of the buttons), the labels on the court, and the menus at 125%. |
| High-contrast HUD | `prefers-contrast: more` or `forced-colors` | Solid plates with a brighter edge, dim labels one step brighter, thicker rings with a dark rim, thicker timing ring, and the bounce marks on every court (clay too). |

The settings started in Smash and now live in the core: `MMStudios.access` (`init()`, `read()`, `set()`, `apply()`), shared with Sixes and the hub. Storage keys `mms.access.motion`, `mms.access.text`, `mms.access.contrast`; the first Smash keys (`sm_motion`, `sm_text`, `sm_contrast`) move over once. The page gets `data-mms-motion="reduce"`, `data-mms-text="large"` and `data-mms-contrast="high"` on `<html>`, and `mm-studios.css` keys on them (each menu screen has the class `mms-scale` for the 125% zoom). `smash/a11y.js` keeps only what is Smash's own: the HUD colours, the colour-vision maths for the tests and the live-region words. The high-contrast HUD in `game.js` is Smash's own too; the core's high contrast also lifts the menu inks, lines, scrim and plates.

## 1. Colour contrast

Measured backgrounds (relative luminance, broadcast camera): court medians grass 0.10, hard 0.10, clay 0.08; the stands up to 0.34; white lines and bright sky up to 0.79.

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 1.1 | HUD text with no plate: the venue and camera lines, the last-shot line, PERFECT / LATE and its detail line, the tag under Scout, the contact label, the aim label, MOVE under the thumb pad | Cream at 75% or a colour straight on the scene. About 3.3:1 on the mean background, 1.9:1 on the stands, under 1.5:1 on a white line (1.4.3). | A solid dark outline round each letter (`halo()` in `game.js`), and full-strength colours. Every text colour is 4.5:1 or more on the outline (test). | Done |
| 1.2 | Phase ring on the court | Orange FOOTWORK ring 2.5:1 on clay, 2.2:1 on grass and hard (1.4.11 needs 3:1). Blue passes (3.2 to 4.2:1). | A cream edge under the colour ring: 6.2:1 or more on every court (test). The high-contrast HUD adds a dark rim. 2D (`phaseRing2D`) and 3D (`render3d.js`). | Done |
| 1.3 | Timing ring round the ball | Cream at 75% with no edge, over the stands and the sky. | A dark edge under each ring. | Done |
| 1.4 | Bounce marks (Hawk-Eye style) | White at 35%: about 2:1 on the court. | Cream at 80% with a dark edge. The high-contrast HUD makes them solid and shows them on clay too (on clay the venue's real ball marks are 1.2:1). | Done |
| 1.5 | Drill and free-practice box kickers | `ink-3` on the plate: 4.4:1 on a court, 3.4:1 on the brightest scene. | `ink-2` (7.4:1). | Done |
| 1.6 | Scorebug, the numbers of a lost set | `ink-3` (19-22 px, weight 600, not large text): 3.4 to 4.4:1. The colour is the shared `MMStudiosUI.BUG.ink3`. | The high-contrast HUD lifts it to `ink-2`. The core made the shared value `#A0938F` (4.76:1). | Done (core) |
| 1.7 | Menu text on the scrim, not on a plate (hints, Smash section labels) | `ink-3` on the scrim: 3.5:1 over the real venue, 1.4:1 over a white scene. | Smash: `ink-2` for `.sm-label` and `.mms-hint` in the menu (local rule in `index.html`). The same change for every game is asked of the core. | Done, Done (core) |
| 1.8 | Paper radio rows | Unchecked radio ring 1.6:1 on cream. The checked orange dot and side bar 2.7:1 on cream (1.4.11). | Asked of the core: a `warm` ring when unchecked, a brown ring round the orange dot when checked. | Done (core) |
| 1.9 | Focus outline on paper lists | Orange on cream 2.7:1. | Asked of the core: a brown outline on paper. | Done (core) |
| 1.10 | Step dots (Kit and match) | 1.3 to 1.4:1 for the steps not yet done and done. | Asked of the core. | Done (core) |
| 1.11 | Stars on paper | Off star 1.2:1, on star 2.2:1 on cream. Each star group has a text name ("2 of 3 stars"). | Asked of the core: an outline for the off star and a darker gold on paper. | Done (core) |
| 1.12 | Menu text on plates, buttons, the orange action | Pass: cream 16:1, `ink-2` 9.9:1, `ink-3` 4.6:1 on a plate, brown on orange 6.2:1. | None | Pass |

## 2. Focus and keyboard

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 2.1 | Radio lists: helper, camera, opponent, surface, format, racquet, strings | Every row was a tab stop and the arrow keys did nothing (the ARIA radio pattern). | One tab stop for each group (the checked row). Arrow keys move and pick, Home and End jump (`rove()`, `roveKey()` in `game.js`). | Done |
| 2.2 | Segmented choices: Sound, Graphics, the title helper picker, the three access rows | They were `role="tab"` with no tab panel. | Radio groups (`seg()`). How to play keeps real tabs, with arrow keys. | Done |
| 2.3 | A pick in Settings, Kit and match or the title helper | The screen redraws and the focus fell to the page. The title also redraws when the server answers. | The focus stays on the same control (`refill()`). A new setup step moves the focus to its headline, so a screen reader reads the step. The helper picker keeps its focus through the server redraw. The core title drops the focus of any other title button on that redraw: asked of the core. | Done, Done (core) |
| 2.4 | Start of a match | The focus stayed on a hidden menu button. | The focus leaves the menu, so Space is the toss. | Done |
| 2.5 | Pause sheet | Pass: Esc opens it, the focus goes to Resume, Tab stays in the sheet, Esc resumes. The core moves the focus 30 ms after it opens, so a fast Tab can land on Close and then jump back. | Asked of the core (minor). | Pass, Done (core) |
| 2.6 | Visible focus | Pass on dark: a 2 px orange outline. On paper see 1.9. | None | Pass |
| 2.7 | Focus order | Pass: it follows the visual order on every screen. | None | Pass |
| 2.8 | In a match | Pass: every action has a key (WASD, J K L O U I, arrows, Shift, Space, Esc, C, M, Z). No keyboard trap. | None | Pass |

## 3. Screen reader labels and the live region

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 3.1 | No score for a screen reader | The score, the calls and the banners are canvas drawings only. | A polite live region (`#sr`). One sentence after each point, for example "Point Scout, ace. 15-love. Games Scout 0, Bjorn Boing 0. Scout to serve." An error names who made it: "Point Bjorn Boing: Scout hit into the net." Game, set, match, tiebreak points and break, set or match point are read too (`A11Y.scoreLine`, tested). Drills read "Ball 3 of 10: good. 2 good." | Done |
| 3.2 | The canvases | No name. | The 3D canvas is hidden from screen readers. The 2D canvas is an image named "The court. The score and the calls are read out after each point." | Done |
| 3.3 | Drill list | The buttons had `role="listitem"`, so they lost the button role. | Plain buttons in a group named "Drills". | Done |
| 3.4 | Labels on plain spans and divs (tier marks, ball dots, the point strip) | An `aria-label` there is ignored or not allowed. | Tier marks are hidden (the tier name is in the row text). Ball dots are an image named "Ball by ball: good, missed, ...". The point strip is hidden, with a sentence in its place ("Scout won 18 of 30 points"). The core daily result has the same strip: asked of the core. | Done, Done (core) |
| 3.5 | Sound button | The label changed ("Sound on", "Sound off") and `aria-pressed` changed too, so it read twice. | The label stays "Sound" and `aria-pressed` says on or off. | Done |
| 3.6 | HUD buttons | `role="toolbar"` with no arrow keys. | `role="group"`, named "Game controls". | Done |
| 3.7 | Tension stepper | The value is drawn again at each step, so its live region did not read. | The live region reads "Tension 52 lb". | Done |
| 3.8 | Strings list | The tension row sat inside the strings radio group. | The radio group holds the strings only; tension is its own group. | Done |
| 3.9 | Result screens, toasts, dialogs | Pass: the result card is a polite live region, the toast is a status, the pause sheet is a modal dialog with a name. | None | Pass |

## 4. Touch target size (44 x 44 px)

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 4.1 | Sound and Graphics segments, the title helper picker, How to play tabs | 34-100 x 38 px. | 64 x 44 px or more. | Done |
| 4.2 | Copy feedback info | 36 px high. | The normal button, 48 px. | Done |
| 4.3 | Core parts: title links (40 px high), step dots (30 px wide), sheet close (40 x 40), "Start the drills" (36 px), the guide's Skip (36 px) | Over the 24 px of WCAG 2.2 AA (2.5.8), under the 44 px aim. | Asked of the core. | Done (core) |
| 4.4 | HUD buttons, back buttons, rows, the stepper, the thumb pad | Pass: 44 px or more (the pad is 112 px). | None | Pass |

## 5. Motion and flashes

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 5.1 | Camera shake | Smashes, hard hits, frame hits and the fence shake the camera. | Reduce motion: none. | Done |
| 5.2 | Change of ends | A 2.8 s, 180 degree camera swing round the court. | Reduce motion: one cut half way. The players still walk round the net. | Done |
| 5.3 | Follow camera | It moves with every step Scout takes. | Reduce motion: it eases after Scout. | Done |
| 5.4 | Menus | The sheet and toast slide, the loading pulse, the guide nudge. The core honours `prefers-reduced-motion` only. | The setting also stops them (local rule on `data-mms-motion`). Asked of the core, so the rule is shared. | Done, Done (core) |
| 5.5 | Flashes | Pass: no full-screen flash and nothing that flashes 3 times a second. The biggest sudden change is the ball squash at a bounce (70 ms, ball size). | None | Pass |
| 5.6 | Crowd, flags, the ball trail, the ears | Small and slow, not a camera move. | Kept | Pass |

## 6. Text size and zoom

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 6.1 | Viewport | `user-scalable=no` stopped pinch zoom on Android, and the menu's `touch-action: pan-y` stopped it too (1.4.4). | Both removed. The menu allows pinch zoom. The court keeps `touch-action: none`, so play never zooms. | Done |
| 6.2 | 200% zoom (640 x 400) | Pass: Title, Settings, How to play and Results reflow with no sideways scroll. The HUD uses its narrow layout. The pause sheet fits. | None | Pass |
| 6.3 | A larger system or browser text size | All sizes are in px, so a larger browser text size changed nothing. iOS Dynamic Type does not reach a web page in px. | Larger text, which turns on by itself at a browser text size of 19 px or more. Checked on the phone view: no sideways scroll at 125%. | Done |
| 6.4 | Smallest HUD text | 11 px (tags, kickers). | 14 px with Larger text. | Done |

## 7. Colour-only signals

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| 7.1 | Phase ring: blue POSITION, orange FOOTWORK | The word under Scout shows only when the helper shows the path (Coach, Hints). At Light and Off the colour was the only cue. | FOOTWORK adds four marks round the ring, in 2D and 3D. Blue and orange stay far apart for all three colour-vision types (dE 93, test). | Done |
| 7.2 | Timing ring: white, then green at the release window, red when late | Red and green were close for deutan vision (dE 14). Green was only 1 px thicker. | Three shapes: a thin ring, a thick double ring at the release window (let go now), a dashed ring when late. Late is magenta `#FF4FD8` now (dE 35 or more from the other two for every vision type, test). | Done |
| 7.3 | Drill balls (HUD and drill result) | Good green and missed red, the same dot. | Missed is a cross. | Done |
| 7.4 | Bounce marks, calls, feedback words, the scorebug | Pass: the marks are one colour, the calls and feedback are words, Scout is named as well as orange, the server has the ball dot and the live region. | None | Pass |

## 7b. The guided first match (tutorial.js, the core guide kit; added after the merge of main)

| # | Where | Finding | Fix | Status |
|---|---|---|---|---|
| G.1 | Step card text | The card sits on the live scene with no scrim. Its kicker ("FIRST MATCH · 1 OF 8") and goal line use `ink-3`: 4.0:1 on the plate over a bright sky (11-12 px needs 4.5:1). The title and text pass. | `ink-2` for the card's kicker and goal (local rule in `index.html`). Asked of the core for every game. | Done, Done (core) |
| G.2 | Step card with Larger text | The HUD is drawn at 125%, but the card took the HUD's numbers as screen pixels, so it sat in the wrong place, and its text stayed small. | The card is zoomed by the same 125% and takes the HUD's numbers; its bottom comes back in screen px. Checked on the phone view: the card clears the button column, Skip is 66 x 45 px. | Done |
| G.3 | Skip by keyboard | Pass: Skip is a real button with a visible focus, the 4th tab stop in a match (after the three HUD buttons), and Enter skips. Space stays the toss. | None | Pass |
| G.4 | Skip size | 36 px high (`mms-btn--sm`, core). 45 px with Larger text. | Asked of the core (with 4.3). | Done (core) |
| G.5 | Step dots | Done is a filled dot, not done a ring, so the shape says it too. The dots' `aria-label` sits on a plain span (core). | Asked of the core: `role="img"` on the dots. | Pass (shape), Core (label, item 18) |
| G.6 | Screen reader | The card is a polite live region, so each new step and each mark is read. In the guided match the score line is not read (the card is the one voice, as designed). | None | Pass |
| G.7 | Ghost hints (canvas) | The pulses and blinks run at 0.6 to 1.3 Hz on small areas: no flash risk (2.3.1 pass). With Reduce motion they still loop and pulse. | Reduce motion: the ghosts run at half speed (the timing hints still follow the sim's clock, not the animation clock). A calm mode in the core kit (steady rings, a swipe that plays once and holds) is asked of the core. | Done (half speed), Core (item 20) |
| G.8 | Ghost colours | Orange strokes (rings, arrows, the finger edge) on the court are 1.9 to 2.5:1, as the phase ring was. Captions are cream on a dark plate (4.9:1 or more). | Asked of the core: a cream or dark edge under the orange strokes, as Smash did for the phase ring. | Core (item 19) |
| G.9 | How to play, the "Guided first match" plate | "Carry on" or "Play it" was 36 px high. | The normal 48 px button (`tutorial.js`). | Done |
| G.10 | Ghost captions with Larger text | The ghosts draw at screen points (the pad, the ball), so they are not scaled. Captions stay 13 px. | Left as it is; noted. | Open |

## 8. Sound-only cues

Pass. Every sound has a picture: hits (the swing, PERFECT / LATE / FRAME), bounces (the ball and the marks), the net and a net cord (the net moves, LET), fault and out (FAULT, OUT on screen), a dive (DIVE), and the crowd and shoe squeaks (ambience only). Haptics on Android are extra.

## 9. Needs a product decision (not done)

- Timing. A hit needs fast, timed input. WCAG exempts real-time games (2.2.1, essential), and a slower ranked daily would not be fair. Practice already has slow motion (Z, not in a ranked daily), but a touch screen has no button for it. A slow-motion button in practice on touch is a possible next step.
- Other input. Key remapping, one-handed play and switch access.
- High contrast for the menus. The request was the HUD. The menus pass AA on plates, and the core requests above cover paper.

## 10. Seen in passing (not accessibility)

- `onResult` in `game.js`: in a ranked daily the `else if (ranked())` branch runs before the change-of-ends check, so a ranked daily never sets `pendingEnds`. The players do not change ends in a ranked daily tiebreak. For the game session or `qa-fixes`.

## 11. Tests (2026-10-22)

- After the merges of main (f6196f4, then 5e2761f with the core access pass): `node smash/test.js` and `node core/conformance.js` pass: Smash 186 PASS lines, all passed; conformance 84 passed, 0 failed. Before the merges: `node smash/test.js` all 141 passed, with the new access checks (settings defaults, colour-vision distance of the ring colours, contrast of the ring edge, labels and plates, the live-region sentences).
- Keyboard only, in the in-app browser: the title (helper picker with arrows, one tab stop), Settings (every row, the three access rows, Done), Kit and match (arrows in each list, Next, the step dots, Shift+Tab, Play the match), the match (Space to toss), Esc to the pause sheet, Enter to resume.
- 200% zoom (640 x 400): no sideways scroll on four screens. Phone view (375 x 812, touch) with Larger text and Reduce motion: title, Settings, the HUD in a match.
- Reduce motion: the change-of-ends camera takes two values only (0 and 180 degrees), shake stays 0. The device default was checked in node with a fake `matchMedia` (the in-app browser cannot emulate `prefers-reduced-motion`).
- The guided first match on the phone view with Larger text and Reduce motion: the card placement and size, Tab to Skip, Enter skips a step.
- After the switch to `MMStudios.access`: the old `sm_` choices moved to the `mms.access` keys, the three Settings rows write the core keys and set the `<html>` attributes, the menu screen zooms to 125% through the core rule, the core tabs are 44 px or more. No new console errors (only the expected 501 replies from the static server, which has no API).
- High-contrast HUD on clay: the FOOTWORK ring with its marks, the POSITION ring without them, the haloed labels.
- The new timing ring shapes (double, dashed) were not caught on screen in the release window; they are checked by the code and the colour test only.
- Not tested with a real screen reader (VoiceOver or TalkBack) or on a real phone.
