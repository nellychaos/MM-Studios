# MM Studios menus: the redesign plan (Scout Smash and Scout Sixes)

Branch `menus-redesign`, 2026-10-23. Nelson's request: "the menus are clunky and verbose and don't look great, improve them end to end on both games".

Status: audit done, four directions mocked. Nelson asked for a mix of A, B and C (2026-10-23): direction D, "Matchday" (section 6b). Nothing is built until Nelson confirms D.

Screenshots are outside the repo, in the shared notes folder `side-session-notes/local_0f8557ed-3c42-46fc-8b58-a23bcc0f7eff/menus-redesign/`:
- `before/`: 82 screens, both games, 375 x 812 (touch) and 1280 x 800, with a `-full` image for each screen that scrolls, and `metrics.json` (words, controls, orange buttons, small targets per screen).
- `before-sheet.png`: the phone screens on one sheet with their numbers.
- `mocks/direction-A-tight.png`, `direction-B-broadcast.png`, `direction-C-scorecard.png`, and `mocks.html` (the source; real fonts, real colours, the real venues behind).

## 1. Audit

Measured on main `bcac918`. "Screens" is the scroll length at 375 x 812.

| Screen | Smash | Sixes |
|---|---|---|
| Title | 80 words, 14 controls, 1.1 screens | 67 words, 15 controls, 1.1 screens |
| Practice / Nets | 218 words, 1.5 screens | in the play view |
| Match setup | 4 steps, 5 taps to play; step 1 is 204 words and 1.4 screens | 4 steps, 5 taps to play; Ground is 151 words |
| Settings | 271 words, 23 controls, 2.5 screens | 120 words, 29 controls, 2.0 screens |
| How to play | 234 words, 1.8 screens | 940 words, 5.1 screens |
| Stats | 216 words, 2.8 screens | 70 words |
| Daily result | 87 words, 5 actions in 3 rows | 76 words, the score shown twice |

What is clunky:

1. **Too many levels of control on the title.** One orange button, then three buttons, then four links (Smash) or six links (Sixes), then two chips. Sixes has nine places to go from the title. The eye has no second stop.
2. **The daily is in four pieces.** The daily card, a quote line, a helper plate and a "New to" plate stack up before the button. A new player sees a "0 Day streak" tile. The "Tennis" and "Cricket" chips say nothing the logo does not.
3. **Every sub-screen spends its first third on a header.** Kicker, a 44 px serif headline (with a visible orange focus ring on it after each screen change), then hint paragraphs, then an orange "Done" at the bottom that only goes back.
4. **Every row says everything.** Each helper level, camera, opponent and ground shows its full description at all times. The opponent list is eight rows of four lines.
5. **Setup is a wizard.** Both games make you step through four screens to start a match, even when your last choices are saved. Five taps for a match you played yesterday.
6. **Settings are long.** On/Off as two-button segments, three lines of text under each access row, five volume sliders in Sixes, and "Device / On / Off" segments that are 36 px tall (under the 44 px target).
7. **How to bat is a manual.** 940 words over five screens. How to play in Smash is shorter but repeats itself per input type.
8. **Results have three rows of actions.** Share (orange), then Board, Practice, Menu, then "Your stats". Kit chips and the stats grid repeat what the match just showed.
9. **The two games still differ.** Title links (Tutorial, Shot Lab, Series in Sixes; Rally Lab in Smash), the result (Sixes has its own scorecard and "Back to the pavilion"), the setup step dots (24 px wide in Sixes), the empty Boards plate in Sixes, and `ss-cta` against `mms-cta`.
10. **Small targets:** the "Pick a name" chip (32 px tall), the "Stats" link (39 px wide), the Sixes step dots (24 x 44), the Sixes access segments (36 px).

Seen in passing (not a menu problem, not fixed here): on main, leaving a ranked Sixes daily takes one tap and gives no warning. This is the `sixes/prototype/main.js:581` bug that the Sixes session already fixed on `sixes-audit`.

## 2. Screen map (the same slots in both games)

```
Title
 ├─ Daily            orange button on the daily card: 1 tap from the title
 ├─ First match      shown until it is done (or 3 dailies), as today
 ├─ Practice         Smash: free practice + drills   Sixes: Nets + drills + the Tutorial
 ├─ Match            Smash: opponent, court, format, kit   Sixes: mode, ground, bowling, bat
 ├─ Series           Sixes now (The Little Urn Series); Smash when the progression branch lands
 ├─ Boards           Today, Friends, Clubs, Week (core)
 ├─ Stats            this device: daily history, records, drills
 ├─ How to play      one short page; touch or keys set by the device
 └─ Settings         helper, camera, sound, graphics, access, about (build, feedback, Lab)
In a match: Pause sheet → Resume (orange), Settings, How to play, Leave (second tap in a ranked daily)
After a match: Result → one orange action, two quiet ones
```

The Labs (Rally Lab, Shot Lab) move from the title into Settings, About.

## 3. Tap counts

| Task | Now (Smash / Sixes) | Target |
|---|---|---|
| Start today's daily from the title | 1 / 1 | 1 |
| Start a match with the last choices | 5 / 5 | 2 (Match, Play) |
| Change one setup choice and play | 5 / 5 | 4 (Match, the row, the choice, Play) |
| Start a drill | 2 / 3 | 2 |
| Change the helper for the daily | 1 / 1 | 1 (B) or 2 (A, C: the row opens a sheet) |
| Change the camera in a match | 1 (HUD button) | 1 (unchanged) |

## 4. Copy budget

- Title: at most 40 words on the first screen.
- A sub-screen: at most 60 words above the fold. No paragraph of hints under a list.
- A list row: a title and one short meta line (6 words at most). A description shows only for the chosen row (15 words at most).
- A rule that changes what the player does stays in full: the ranked or practice note, the leave warning, the board a helper puts you on.
- Labels keep the game words: "Walk on court", "Walk out to bat", "Pad up again".
- The MM Studios voice (`MM Brand Assets/design.md` section 9): composed and terse in product. No em or en dashes, no emojis, no exclamation marks in UI steps, no duotone headings, "MagicMarkets" as one word, "MM Studios" as the publisher label. The approved parody names stay.

## 5. Components (core, shared by both games)

All in `core/mm-studios-ui.js` and `core/brand/mm-studios.css`, so a change reaches both games. Names keep the `mms-` prefix.

| Part | What it is | Replaces |
|---|---|---|
| `mms-appbar` | Back, the title at 28-30 px, an optional right action. One line | `mms-head` with kicker and 44 px headline |
| Daily card with its button | The card holds the kicker, the headline, one meta line, the helper control and the orange button | Card, quote, helper plate and the separate button |
| `mms-nav` | The places to go from the title (tiles in A, tab bar in B, an icon list in C) | Trio buttons and the link row |
| `mms-rows` | A grouped list: label left, value or control right, 52 px rows, a chevron where the row opens something | Radio lists with descriptions, `sm-rows`, `ss-list` |
| `mms-picker` | A sheet with a radio list. The chosen row shows its description | Full-page radio lists in setup and settings |
| `mms-switch` | A true on or off switch, 44 px target, `role=switch` | On/Off segments |
| Match summary | One screen of setup rows from the saved choices, with the orange Play button always in view | The four-step wizard |
| Result actions | One orange action and two quiet ones in a single row | Three rows of buttons |

Kept as they are: the boards, the percentile line, the share card, the scorebug, the pause sheet's rules, the stars, the calendar, the ladder, the locker, the guided first match step card.

## 6. The three directions (mocks)

| | A. Tight | B. Broadcast | C. Scorecard |
|---|---|---|---|
| Idea | Today's look, cut hard | The court is the screen; the daily is a TV lower third | The daily is a printed fixture card on cream paper |
| Title | Daily card with its own button, then four tiles | Lower third at the bottom, a tab bar (Today, Practice, Boards, You) | Cream ticket with a stub (streak), then one icon list |
| Sub-screens | Full screen, compact header | Sheets over the live venue; the tab bar stays | Paper forms; rows open in place |
| Helper on the title | One row that opens a picker (2 taps) | Four pills (1 tap) | One row in the ticket (2 taps) |
| Risk | Lowest. Closest to what works now | The lower third uses the HUD face (Barlow Condensed) on a menu, which CORE.md keeps for in-game graphics. A tab bar is a new pattern for both games | Cream for the main card turns the "paper is for lists" rule round |
| Work | Smallest | Largest (tab bar, sheet navigation in both games) | Medium |

## 6b. Direction D: Matchday (the mix)

Mock: `mocks/direction-D-matchday.png` (source `mocks/mockD.html`). Nelson's brief: tighter graphic design, more mature language, authentic to the sport, simple and clean, icons and drawings in place of descriptions.

| Taken from | What |
|---|---|
| B | The venue stays on screen. The daily is a lower third at the bottom. A tab bar: Today, Practice, Boards, You. Sub-screens are sheets over the venue |
| C | The daily is a fixture: facts as icons (surface swatch, format, ball, wickets, the bowlers with a pace or spin dot) in place of sentences. The streak sits in a cream cell, as on the scorebug |
| A | One compact header per screen. Rows are a label and a value. Switches for on and off |

New in D:
- Sport words, not instructions. The opponent carries a seed, as on a draw sheet: "Pete Hopras (1)", "(8)", "Q" for a beginner. Cricket shows the bowlers by name and type, and the result is a scorecard with the ball-by-ball line.
- Drills are a grid of drawn ball paths (side view: the net, the path, the bounce) with stars.
- How to play and How to bat are four drawings with a five-word caption each. The full shot map sits behind one row.
- The result shows the score as a big scorebug (Smash) or a scorecard (Sixes), once. Share is the one orange action; Board and Again are quiet.
- The Labs and "Copy feedback info" move under You ("Report a problem").

Open questions for Nelson: the seeds (an invented number per tier), the main button words ("Play" in Smash, "Bat" in Sixes), and the HUD face on the scorebug parts of menus (the pause and the result).

## 7. Build constraints

- Sixes ships its menus inside `sixes/prototype/app3d.bundle.js` (esbuild, three 0.169). A change to `src/ui/menu.js` needs a bundle rebuild, and the bundle also holds the sim, the rig and the venue code. The plan: put as much as possible in the core (loaded unbundled by both games), keep the `menu.js` change to markup, and agree the rebuild with the Sixes session before it lands.
- Smash `game.js` has open changes on `progression`, `onboarding-clear` and `qa-fixes`. The menu change stays inside the menu functions so a merge is local.
- No sim, physics, rig or venue code changes.

## 8. Behaviour to keep (checklist for the build)

- The daily: the first attempt that starts is ranked; later attempts are practice; leaving a ranked go ends it as it stood; the leave needs a second tap with the warning.
- Saved settings: every `sm_*` and `ss_*` key, read and written as now.
- Access: Larger text (zoom 1.25 on menus), Reduce motion (no slides), High-contrast, screen-reader labels and live regions, the device default until the player picks.
- Keyboard: Esc (pause, back, nothing on the title), arrow keys in radio groups, focus kept through redraws, focus moved to the screen title on a screen change (without a visible ring on a heading). Touch: 44 px targets at least.
- The guided first match entry on the title and in How to play.
- The HUD hides while a menu is open and comes back on resume.
