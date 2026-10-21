# sixes/ui: port notes

Readable source for the in-game UI of the live Scout Sixes build (`v26.2-share`). Ported from the minified `app3d.bundle.js`, using the beautified copy `scratchpad/pretty/app3d.js` (line numbers below refer to that copy). Older names and comments came from `~/scout-smash-v22/prototype/src/ui/`.

Classic scripts, one IIFE each, no build step. Load order, after `config.js`, `sim.js`, `shotinput.js` and before `main.js`:

`ui/names.js`, `ui/common.js`, `ui/controls.js`, `ui/hud.js`, `ui/card.js`, `ui/nets.js`, `ui/tutorial.js`

`index.html` still loads `app3d.bundle.js`. Until the bundle goes, do not load both: the bundle sets the same globals and builds the same DOM ids.

## Test

`scratchpad/equiv.js` runs the original bundle code (extracted to `scratchpad/orig2.js`) and these modules side by side in two `vm` contexts with a stub DOM. It feeds both the same 240 balls from the real sim (four grounds, random footwork, swings and leaves) and compares the HTML and state they produce: per-ball card, scorebug, broadcast graphics, innings tracker, nets panel and ghost text, tally, prepare picks, tutorial menu, Learn cards, grading, feedback, stars, exam, controls text in desk and touch mode, shot cards, formats and bowler puns. Result: about 3,340 checks equal after the intended text changes below are normalised. The one listed difference is the venue label for `nets`, which comes from the test, not the port (see common.js).

A browser smoke test (config, sim, shotinput, these seven files and `main.js`, no bundle) loaded with no errors: the scorebug, the per-ball card, the nets panel and the tutorial all built and updated.

Not tested: the mastery 3-star branch (random balls rarely pass 8 of 10), real touch devices.

## names.js

- Source: names from 35569-35630 (`ro`, `KA`, `p1`), 38167 (`Ul`), 38249-38284 (`J1`), 37742-37790 (`Z0` print text), 37795-37805 (`J0` labels); HUD team name from 38439.
- API: `window.SIXES_NAMES` = `{ team, batters, bowlers, bowlersByGround, fielders, grounds, ballBrands, ballLabels }`.
- `grounds[id]` holds every word the format table shows: `city`, `region`, `fmtLabel`, `ballName`, `boardLine`, `hud` (scorebug format tab, new field), `blurb`.
- `ballBrands` and `ballLabels` are for the renderer and menu agent: the bundle printed them on the 3D ball (`Z0`) and in the menu (`J0`). Nothing in ui/ draws the ball.
- Names still hard-coded outside ui/: `config.js` bowler `name` fields ("Bowling machine", "Club medium") and bat names ("Hopaburra Kahuna Carrot", "Grey-Nibbles Scoop Hop", "MRB Burrow Force"). `config.js` was out of scope.

## common.js

- Source: 35569-35634 (`ro`, `Il`, `KA`, `p1`, `m1`, `g1`), 37500-37693 (`Bs`, `Vu`, `Nl`, `SCOUT_SHOT_CARDS`), 37795-37805 (`J0`), 38167-38306 (`Ul`, `X1`, `yr`, `ua`, `q1`, `SR`, `Y1`, `J1`, `K1`, `ER`, `Z1`), 39187-39290 (`kR`, `In`, `lo`, `DR`), 41208-41211 (bootstrap).
- API: `window.SixesUI = { NAMES, esc, FORMATS, getFormat, applyVenueLabels, bowlerPun, ballStyle, BATTER_NAMES, BOWLER_ABBR, overs, bowlerName, fielderPos, fielderName, dismissal, howOut, createInnings, SHOT_CARDS, shotCardsHTML, shotIdFromName, DRILLS, DELIVERY_TYPES }`.
- Legacy globals: `window.__bowlerPun`, `window.__formats`, `window.__getFormat`, `window.SCOUT_SHOT_CARDS`. At load it runs `applyVenueLabels(window.SCOUT_CFG)` as the bundle did (`g1`): every venue label becomes "City (Region)". With the new keys this now also matches `nets`, so its label is "Nets (Club ground)". The live bundle gave the same result.
- Reads: `window.SCOUT_CFG`, `window.__ctl` (lazily, for shot card keys and HTML).
- The menu (`sv`, not ported) used `yr`, `Nl`, `Dl`, `nn`, `J0` and the HUD's `innings`. Their replacements: `SixesUI.overs`, `SixesUI.shotCardsHTML`, `__ctl.modelHTML`, `__ctl.dual`, `SixesUI.ballStyle`, `__scoutHUD.innings`.
- The renderer used `Il` and `m1` directly (36800, 37045, 41645: kit, ball and seam colours, umpire, sightscreen, board line). It must now call `window.__getFormat` / `window.__bowlerPun`. All fields of the old table are kept, plus `hud`.

## controls.js

- Source: 37339-37499 (`q0`, `ca`, `Ou`, `H1`, `cR`, `hR`, input detection block, `z1`..`V1`, `nn`, `ao`, `xR`, `G1`, `Fs`, `X0`, `yR`, `B1`, `O1`, `Hu`, `zu`, `Y0`, `vR`, `K0`, `Dl`, `bR`).
- API: `window.__ctl = { isTouch, inputMode, onInputChange, dual, pick, FOOT, HIPS, SHOT, footText, footworkText, comboText, twistText, leaveText, hipsHint, modelHTML, footworkHTML, shotHTML }`. The last two are new keys: the bundle kept them private (`X0`, `zu`), and the tutorial and shot cards now reach them through `__ctl`.
- Sets `html[data-input=touch|desk]`, fires the `ss-input` window event, adds a style element for `.t-touch` / `.t-desk` and `kbd`.
- Listens (capture) to `pointerdown` and `keydown` on window, and to the `(pointer: coarse)` media query. URL `?touch` / `?desk` forces the start mode.
- main.js reads `__ctl.isTouch()` for `G.touchUI`.

## hud.js

- Source: 38307-38432 (`TR` CSS, `j1` broadcast), 38433-38510 (`AR`, `Q1` scorebug). The bundle built the scorebug inside the menu (38556: `window.__scoutHUD || (window.__scoutHUD = Q1())`).
- API: `window.__scoutHUD = { el, update(G, S, C, venue), innings, hide() }`, created at load. `update` returns false when G, S or C is missing, otherwise true (also while hidden under a menu). `window.__scoutBroadcast = { el, update, hide, banner, howOut }`. New: `window.createScoutHUD`, `window.createScoutBroadcast` (factories, for the menu agent).
- Visibility: hidden while `window.__scoutMenu.isBlocking()` is true, as in the bundle. The FOUR / SIX band and the wicket card do nothing while `window.__ssCard` exists (true since v26.2), so in the live game only the speed readout shows. Kept as is.
- DOM: `#ss-hud` (styles in `assets/ui.css` 202-230), `#ss-bc` (inline style element). Selectors used from `assets/ui.css`: `#ss-hud`, `#ss-hud.on`, `.hud-bug`, `.hud-tab`, `.hud-tab img`, `.hud-team`, `.hud-score`, `.hud-ov`, `.hud-ov b`, `.hud-left`, `.hud-fmt`, `.hud-line2`, `.hud-need`, `.hud-bowl`, `.hud-bowl i`, `.hud-bowl i u`, `.hud-over`, `.hud-over span`, `.hud-over span.e/.b4/.b6/.bw`, `.hud-roll` and its keyframes, and the `:root` variables `--bug`, `--plate`, `--orange`, `--cream`, `--cream-200`, `--cream-300`, `--brown`, `--gold`, `--danger`, `--ease`.
- Asset: `assets/ui/logo/scout-silhouette-cream.svg`.
- Reads: `window.__scoutMenu`, `window.__getFormat`, `window.__bowlerPun`, `window.__ssCard`, `C.hz`, `C.nets`, `C.ballsPerInnings`.

## card.js

- Source: 40280-40494 (`VR` CSS, `$u`, `tm`, `fv`, `fa`, `co`, `em`, `GR`, `WR`, `$R`, `qR`, `XR`, `uv`, `dv`, `YR`, `KR`, `ZR`, `JR`, `jR`), 40495-40590 (`nm`), 41193-41194 (bootstrap).
- API: `window.createBallCard()`, `window.__ssCard = { el, fromBall(S, C, opts), render(model), show(model), shrink(), hide(), state(), model() }`, created on window `load` as in the bundle.
- DOM: `#ss-card` with inline CSS; classes `on`, `pill`, `tight`, `tighter` (main.js `placeCard` sets the last two and the position).
- Reads: `html[data-input]`, `window.__ctl.isTouch()`.

## nets.js

- Source: 39291-39574 (`rv`), data from common.js (`lo`, `DR`, `Bs`, `Nl`, `kR`, `In`). 41192 (bootstrap).
- API: `window.createNetsUI({ getC, getG })` returns `{ show(on), prepare(C, ballNo, bowlerId) -> bowler id, afterBall(S, C), newBall(), state, tally }`.
- Globals set: `window.__netsMachine`, `window.__netsUmpire` (renderer), `window.__netsGhostOn` (main.js). Reads `window.__tutorial`, `window.__ssCard`.
- DOM: `#ss-nets` with `.tally`, `.ctl`, `.ghost` (`canvas`, `.gt`), inline CSS. main.js `fitOverlays` and the tutorial (`#ss-nets .ctl, #ss-nets .tally`) select these.
- Storage: `localStorage.ss_nets`.

## tutorial.js

- Source: 39575-39947 (`lv`, `cv`, `rs`, `kn`, `ov`, `NR`, `UR`, `FR`, `BR`, `OR`, `av`, `hv`, `HR`, `da`, `Wu`, `j0`, `zR`), 39948-40279 (`Q0`), 41195-41207 (bootstrap).
- API: `window.createTutorialUI({ getG, onOpen, onClose })`, `window.__tutorial = { open, close, reset, prepare, afterBall, active, blocking, progress, _learn, _stage, _cur }`, created on window `load` with the same `onOpen` / `onClose` as the bundle (hide and show `#ss-nets .ctl, #ss-nets .tally`). New: `window.SixesTutorial` (lesson data, `grade`, `mastery`, `ballSpec` for tests).
- Reads: `window.__ctl`, `window.ShotInput.shotCell`, `window.ScoutSim` (`hipsOf`), `window.__G`, `window.__getC`, `window.__newBall`, `window.__drawPaws` (main.js), `window.__ssCard`, `C.assist.tier`, `C.tiers`, `C.stumpsY`.
- DOM: `#ss-tut` with inline CSS. Storage: `localStorage.ss_tutorial`.
- The menu agent opens it with `window.__tutorial.open()` and closes it on screen changes (bundle 38583, 38624, 39047, 39092).

## Not ported (as briefed)

Menu `sv` (38548-39290), its constants `ev`, `RR`, `tv`, `nv`, `CR`, `LR`, `PR`, `IR`, `iv`, `Rt`; the 3D ball widget `$1`, `Z0`, `W1`, `wR`, `MR`; the renderer, venues, stumps, bowler, umpire, audio. Nothing in ui/ calls into them, so no `if (window.x)` guards were needed beyond the existing ones (`__scoutMenu`, `__drawPaws`, `__newBall`, `__getC`, `__G`).

## Changes from the bundle

Text:
- Ground keys `subcontinent`, `english`, `aussie` are now `kolkata`, `nw8`, `mcg` (formats, puns, `ballStyle`). Unknown grounds still fall back to Melbourne.
- Melbourne: `fmtLabel` "Boxing Day Test · Kookaburra" is "Melbourne Test · Hopaburra"; `ballName` "Kookaburra" is "Hopaburra"; `boardLine` "MELBOURNE · BOXING DAY" is "MELBOURNE TEST"; blurb starts "Melbourne Test." instead of "Boxing Day Test.".
- London NW8: "Dukes" is "Bucks" in `fmtLabel`, `ballName` and the blurb.
- Scorebug format tab for Melbourne: "Boxing Day Test" is "Melbourne Test" (now `grounds.mcg.hud`).
- Scorebug bowler figures: the en dash (U+2013) in "1-12" is now a hyphen. The empty bowler placeholder (an em dash, U+2014) is now "-".
- Per-ball card timing bar with no timing: the en dash is now "-".
- Tutorial feedback: the empty Timing and Footwork values (en dash) are now "-".
- Nets ghost card: the empty shot value (em dash) is now "-". The panel footer had an em dash after "Unscored practice"; it now reads "Unscored practice: no leaderboard."
- Tutorial pause button: the play glyph U+25B6 now has the text variation selector U+FE0E, so iOS does not draw it as an emoji. Visible shape is the same elsewhere.
- `ballStyle` palette key `dukesRed` is now `bucksRed`. The renderer's ball palette (`W1` in the bundle) must use the new key.

Code:
- The scorebug and broadcast are created at script load, not inside the menu.
- One `esc` helper replaces `Vu`, `In`, `co`, `V1`, `Rt`. `Vu` did not escape `"`; shot card text has no quotes, so output is the same. `co(null)` printed "null"; `esc(null)` prints "". No call passes null.
- `__ctl` has two extra keys (`footworkHTML`, `shotHTML`). New globals: `createScoutHUD`, `createScoutBroadcast`, `SixesTutorial`.
- Dead code dropped: an unused variable in the nets `input` handler, `.replace("edge", "edge")` in the tutorial contact text, the comma expressions `(/WOULD BE/.test(s), "Caught")` and `(i.bat && i.bat.leave, "Left")`.

## Open questions

1. The rabbit-pun names (bowlers, fielders, "Hopaburra Kahuna Carrot" and the other bats in config.js) wait for legal review. Only names.js needs to change for the UI; config.js bat and bowler names are separate.
2. "Bucks" for the London ball: the brief named it. The bundle's 3D ball print already used BUCKS, so the two now agree.
3. The Melbourne blurb keeps "2/47 on the board" (an Australian wickets/runs score, not a range). Change it if the hyphen rule should apply to scores too.
4. `ballStyle` and `ballBrands` live here for the renderer and menu; confirm the renderer agent reads them instead of its own copy.
5. The renderer and menu must not be loaded from the old bundle at the same time as these files.
