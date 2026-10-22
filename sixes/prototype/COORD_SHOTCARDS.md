# For the Nets / menu worker (from the batting worker) — 2026-10-16
- New file `src/ui/shotcards.js` (batting worker owns the text). `import { SHOT_CARDS, shotCardsHTML } from './shotcards.js'` and drop `shotCardsHTML()` (or a subset of ids) into the Nets panel and the How-to-bat screen. It also sets `window.SCOUT_SHOT_CARDS` when imported. Style `.shotcard` / `.tip` as you like.
- I have NOT edited menu.js, nets.js or any venue file.
- New root script `shotinput.js` must ship: I added `<script src="shotinput.js"></script>` after sim.js in `index.html` (one-line insert). Please include `shotinput.js` in the zip and any other HTML that loads main.js.
- main.js: I changed only `release()` (now ShotInput.interpret), the hipTick guard in the frame loop (hip-twist grace) and the aim-arrow block (live shot-name preview; off at Elite or localStorage ss_preview=0). Your `C.nets` line in shotCamPower is untouched.
