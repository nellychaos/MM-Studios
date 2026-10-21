// v24 controls wording + input-type detection; v26 model: FOOTWORK (front/back weight + the A/D shuffle that opens/closes the hips)
// + SHOT (the drag: direction, power, timing, loft) combine into the stroke. Touch devices never see key names; desktop shows keys next to the same terms.
// DOM text: dual(touch, desk) renders both spans and CSS on <html data-input> shows one, so a switch is live without re-rendering.
// Canvas / transient text: call isTouch() at draw time. Node (tests): defaults to desktop wording.
const hasWin = typeof window !== 'undefined';
let mode = 'desk'; const subs = new Set();
function set(m) { if (m === mode) return; mode = m; if (hasWin) { document.documentElement.dataset.input = m; window.dispatchEvent(new CustomEvent('ss-input', { detail: m })); } subs.forEach(f => { try { f(m); } catch (e) {} }); }
export function isTouch() { return mode === 'touch'; }
export function inputMode() { return mode; }
export function onInputChange(f) { subs.add(f); return () => subs.delete(f); }
if (hasWin) {
  const q = new URLSearchParams(location.search), mq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  mode = q.has('touch') ? 'touch' : q.has('desk') ? 'desk' : (mq && mq.matches) || (navigator.maxTouchPoints > 0 && !(window.matchMedia && matchMedia('(pointer: fine)').matches)) ? 'touch' : 'desk';
  document.documentElement.dataset.input = mode;
  if (mq && mq.addEventListener) mq.addEventListener('change', e => set(e.matches ? 'touch' : 'desk'));
  // the last real input wins: a tap means touch, a mouse click or a key means desktop (a hybrid laptop switches live)
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') set('touch'); else if (e.pointerType === 'mouse') set('desk'); }, true);
  addEventListener('keydown', e => { if (!e.isTrusted) return; if (/^(w|a|s|d|r|b|h|c| |arrow\w+|shift)$/i.test(e.key)) set('desk'); }, true);
  const st = document.createElement('style'); st.textContent = 'html[data-input=touch] .t-desk,html:not([data-input=touch]) .t-touch{display:none!important}kbd{font:600 11px/1 Inter,system-ui,sans-serif;padding:2px 5px;border-radius:4px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25)}';
  document.head.appendChild(st);
}
// ---- the model (v26) ----
// FOOTWORK = the body moving while the ball comes down: weight (Front foot / Back foot: W/S, pad up/down) + the shuffle across the crease
// (A/D, pad left/right), which turns the hips and the bat face: D = across toward off stump, hips CLOSED (leg-side shots);
// A = back away toward leg, hips OPEN (off-side shots). A tap is one step, holding goes further. Commit before the ball arrives.
// SHOT = the drag: direction = where it goes, length = power, letting go = timing, a flick up at the end = lofted.
export const FOOT = { front: 'Front foot', back: 'Back foot' };
export const FOOT_KEY = { front: 'W', back: 'S' };
export const FOOT_PAD = { front: 'up', back: 'down' };
export const FOOT_WHY = { front: 'step forward into the ball, weight forward', back: 'rock back, weight back' };
export const HIPS = { open: 'open', closed: 'closed', neutral: 'neutral' };
export const HIPS_KEY = { open: 'A', closed: 'D' }, HIPS_PAD = { open: 'left', closed: 'right' };
export const HIPS_WHY = { open: 'back away toward leg, hips and face open: off-side shots', closed: 'shuffle across toward off stump, hips and face closed: leg-side shots', neutral: 'stay where you are, square on' };
// kept for older readers (v24 SHOT names); the v26 Shot is the drag
export const SHOT = { open: 'Open', closed: 'Closed', straight: 'Straight', defend: 'Defend', leave: 'Leave' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function dual(touch, desk) { return `<span class="t-touch">${touch}</span><span class="t-desk">${desk}</span>`; }
export const pick = (touch, desk) => (isTouch() ? touch : desk);
// o = { foot: 'front'|'back'|null, hips: 'open'|'closed'|'neutral'|null, move: 'tap'|'hold'|null }
function hipsWord(o) { if (!o.hips) return o.foot ? '' : 'stay square'; if (o.hips === 'neutral') return 'square on'; return o.move === 'hold' ? (o.hips === 'closed' ? 'right across' : 'well away') : o.hips; }
function fwParts(o, html) { const k = x => html ? `<kbd>${x}</kbd>` : x, hw = hipsWord(o), H = o.hips && o.hips !== 'neutral';
  const name = [o.foot ? FOOT[o.foot] : '', hw].filter(Boolean).join(' + ') || 'Stay square';
  const desk = [o.foot ? k(FOOT_KEY[o.foot]) : '', H ? (o.move === 'hold' ? 'hold ' : '') + k(HIPS_KEY[o.hips]) : ''].filter(Boolean).join(' + ');
  const touch = [o.foot ? 'pad ' + FOOT_PAD[o.foot] : '', H ? (o.move === 'hold' ? 'far ' : '') + (o.foot ? '' : 'pad ') + HIPS_PAD[o.hips] : ''].filter(Boolean).join(' + ');
  return { name, desk, touch }; }
export function footworkText(o) { if (!o || (!o.foot && !o.hips)) return ''; const p = fwParts(o, false); return `${p.name} (${pick(p.touch, p.desk)})`; }
export function footworkHTML(o) { if (!o || (!o.foot && !o.hips)) return ''; const p = fwParts(o, true); return `${esc(p.name)} ${dual('(' + p.touch + ')', '(' + p.desk + ')')}`; }
// legacy helpers (v24 callers): weight only
export function footHTML(foot) { return footworkHTML({ foot }); }
export function footText(foot) { return footworkText({ foot }); }
export const LOFT = { touch: 'flick up at the end of the drag', desk: 'flick up at the end, or hold <kbd>Shift</kbd>' }, LOFT_TXT = { touch: 'flick up at the end of the drag', desk: 'flick up at the end, or hold Shift' };
export const leaveText = () => pick('two-finger tap', 'right-click or Space');
// "Footwork + Shot" line for a lesson or shot card: { foot, hips, move, drag, loft }
export function comboHTML(o) {
  if (o.shot === 'leave') return `<b>Shot:</b> Leave · ${dual('two-finger tap', 'right-click or <kbd>Space</kbd>')}`;
  return `<b>Footwork:</b> ${footworkHTML(o)} &nbsp;+&nbsp; <b>Shot:</b> ${esc(o.drag || 'drag where you want it to go')}${o.loft ? ', ' + dual(LOFT.touch, LOFT.desk) : ''}`; }
export function comboText(o) {
  if (o.shot === 'leave') return 'Leave: ' + leaveText();
  return `${footworkText(o)} + drag ${o.dragShort || ''}`.trim() + (o.loft ? ', ' + pick(LOFT_TXT.touch, LOFT_TXT.desk) : ''); }
export function twistText() { return ''; } // v24 late twist is gone: the hips follow the shuffle (A/D) now
export function hipsHint(hips, move) { if (!hips || hips === 'neutral') return pick('keep the Footwork pad centred left-right', 'no A or D: stay square'); const far = move === 'hold';
  return hips === 'open' ? pick(`slide the Footwork pad ${far ? 'well ' : ''}left to back away and open your hips`, `${far ? 'hold' : 'tap'} A to back away and open your hips`)
    : pick(`slide the Footwork pad ${far ? 'far ' : ''}right to get across and close your hips`, `${far ? 'hold' : 'tap'} D to shuffle across and close your hips`); }
// the model, taught first (tutorial + How to bat)
export function modelHTML() {
  return `<p><b>Every stroke = Footwork + Shot.</b></p>
  <p><b>1. Footwork</b> is your body moving while the ball comes down. Commit before it reaches you.<br>
  <b>Front foot</b> steps into the ball (weight forward), <b>Back foot</b> rocks back (weight back): ${dual('Footwork pad (bottom left) <b>up</b> / <b>down</b>.', '<kbd>W</kbd> / <kbd>S</kbd>.')}<br>
  <b>Shuffle</b> across the crease ${dual('(pad <b>left</b> / <b>right</b>)', '(<kbd>A</kbd> / <kbd>D</kbd>)')}: it turns your hips, and your hips set the bat face.
  ${dual('<b>Right</b>', '<kbd>D</kbd>')} = across toward off stump, hips <b>closed</b>: leg-side shots (flick, on drive, pull, hook, glance).
  ${dual('<b>Left</b>', '<kbd>A</kbd>')} = back away toward leg, hips <b>open</b>: off-side shots (cover drive, cut, late cut, room to slog).
  ${dual('A short slide is one step; slide further to go further.', 'A tap is one step; hold to go further.')} Your paw prints (bottom left) show where your feet are.</p>
  <p><b>2. Shot</b> is the drag. ${dual('Drag anywhere on the pitch:', 'Drag with the mouse:')} direction is where it goes, length is power, letting go is your timing, ${dual('a flick up at the end', 'a flick up at the end (or <kbd>Shift</kbd>)')} lofts it. Or <b>Defend</b> (tiny drag) or <b>Leave</b> (${dual('two-finger tap', 'right-click or <kbd>Space</kbd>')}).</p>
  <p class="muted">Front + square on + straight = straight drive. Front + closed + leg = flick or on drive. Front + open + off = cover drive. Back + square on + off = back-foot punch. Back + open + square = cut, fine = late cut. Back + closed + square leg = pull, behind square = hook. Right across + fine = glance. Well away + off + lofted = slog.</p>
  <p class="muted">Risks: get across to a straight ball and miss, and your pads are in line (LBW). Back away from a ball at your body and you are cramped. Go too far across and you are stretching for wide ones (edges).</p>`; }
const API = { isTouch, inputMode, onInputChange, dual, pick, FOOT, HIPS, SHOT, footText, footworkText, comboText, twistText, leaveText, hipsHint, modelHTML };
if (hasWin) window.__ctl = API;
export default API;
