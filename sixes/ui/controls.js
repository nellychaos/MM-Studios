// Scout Sixes UI: the live input type (touch or desk) and the control words for each. window.__ctl.
// The type starts from ?touch / ?desk or the pointer media query, then follows the last real input (touch, pen, mouse, game keys).
// It sets html[data-input] so CSS can show .t-touch or .t-desk text, and fires a "ss-input" window event on a change.
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let mode = 'desk';
  const listeners = new Set();
  function setMode(m) {
    if (m === mode) return;
    mode = m; document.documentElement.dataset.input = m; root.dispatchEvent(new CustomEvent('ss-input', { detail: m }));
    listeners.forEach(fn => { try { fn(m); } catch (e) {} });
  }
  const isTouch = () => mode === 'touch';
  const inputMode = () => mode;
  const onInputChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  {
    const q = new URLSearchParams(location.search), coarse = root.matchMedia ? root.matchMedia('(pointer: coarse)') : null;
    mode = q.has('touch') ? 'touch' : q.has('desk') ? 'desk'
      : (coarse && coarse.matches) || (navigator.maxTouchPoints > 0 && !(root.matchMedia && matchMedia('(pointer: fine)').matches)) ? 'touch' : 'desk';
    document.documentElement.dataset.input = mode;
    if (coarse && coarse.addEventListener) coarse.addEventListener('change', e => setMode(e.matches ? 'touch' : 'desk'));
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') setMode('touch'); else if (e.pointerType === 'mouse') setMode('desk'); }, true);
    addEventListener('keydown', e => { if (e.isTrusted && /^(w|a|s|d|r|b|h|c| |arrow\w+|shift)$/i.test(e.key)) setMode('desk'); }, true);
    const st = document.createElement('style');
    st.textContent = 'html[data-input=touch] .t-desk,html:not([data-input=touch]) .t-touch{display:none!important}kbd{font:600 11px/1 Inter,system-ui,sans-serif;padding:2px 5px;border-radius:4px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25)}';
    document.head.appendChild(st);
  }

  // ---- words for footwork and shots ----
  const FOOT = { front: 'Front foot', back: 'Back foot' }, FOOT_KEY = { front: 'W', back: 'S' }, FOOT_PAD = { front: 'up', back: 'down' };
  const HIPS = { open: 'open', closed: 'closed', neutral: 'neutral' }, HIPS_KEY = { open: 'A', closed: 'D' }, HIPS_PAD = { open: 'left', closed: 'right' };
  const SHOT = { open: 'Open', closed: 'Closed', straight: 'Straight', defend: 'Defend', leave: 'Leave' };
  const dual = (touch, desk) => `<span class="t-touch">${touch}</span><span class="t-desk">${desk}</span>`; // HTML for both, CSS shows one
  const pick = (touch, desk) => (isTouch() ? touch : desk); // plain text for the live input type
  // hips word for a lesson or card: square on / right across (hold closed) / well away (hold open)
  function hipsWord(c) {
    if (!c.hips) return c.foot ? '' : 'stay square';
    if (c.hips === 'neutral') return 'square on';
    if (c.move === 'hold') return c.hips === 'closed' ? 'right across' : 'well away';
    return c.hips;
  }
  // { name: "Front foot + open", desk: "W + A", touch: "pad up + pad left" }
  function comboParts(c, kbd) {
    const k = s => (kbd ? `<kbd>${s}</kbd>` : s), hips = hipsWord(c), moves = c.hips && c.hips !== 'neutral';
    const name = [c.foot ? FOOT[c.foot] : '', hips].filter(Boolean).join(' + ') || 'Stay square';
    const desk = [c.foot ? k(FOOT_KEY[c.foot]) : '', moves ? (c.move === 'hold' ? 'hold ' : '') + k(HIPS_KEY[c.hips]) : ''].filter(Boolean).join(' + ');
    const touch = [c.foot ? 'pad ' + FOOT_PAD[c.foot] : '', moves ? (c.move === 'hold' ? 'far ' : '') + (c.foot ? '' : 'pad ') + HIPS_PAD[c.hips] : ''].filter(Boolean).join(' + ');
    return { name, desk, touch };
  }
  // plain text: "Front foot + open (pad up + pad left)"
  function footworkText(c) { if (!c || (!c.foot && !c.hips)) return ''; const p = comboParts(c, false); return `${p.name} (${pick(p.touch, p.desk)})`; }
  // HTML with <kbd> keys and both input types
  function footworkHTML(c) { if (!c || (!c.foot && !c.hips)) return ''; const p = comboParts(c, true); return `${esc(p.name)} ${dual('(' + p.touch + ')', '(' + p.desk + ')')}`; }
  const footText = foot => footworkText({ foot });
  const LOFT_HTML = { touch: 'flick up at the end of the drag', desk: 'flick up at the end, or hold <kbd>Shift</kbd>' };
  const LOFT_TEXT = { touch: 'flick up at the end of the drag', desk: 'flick up at the end, or hold Shift' };
  const leaveText = () => pick('two-finger tap', 'right-click or Space');
  // shot card line: "Footwork: ... + Shot: drag ..."
  function shotHTML(c) {
    if (c.shot === 'leave') return `<b>Shot:</b> Leave · ${dual('two-finger tap', 'right-click or <kbd>Space</kbd>')}`;
    return `<b>Footwork:</b> ${footworkHTML(c)} &nbsp;+&nbsp; <b>Shot:</b> ${esc(c.drag || 'drag where you want it to go')}${c.loft ? ', ' + dual(LOFT_HTML.touch, LOFT_HTML.desk) : ''}`;
  }
  function comboText(c) {
    if (c.shot === 'leave') return 'Leave: ' + leaveText();
    return `${footworkText(c)} + drag ${c.dragShort || ''}`.trim() + (c.loft ? ', ' + pick(LOFT_TEXT.touch, LOFT_TEXT.desk) : '');
  }
  const twistText = () => '';
  // how to set the hips for a lesson tip
  function hipsHint(hips, move) {
    if (!hips || hips === 'neutral') return pick('keep the Footwork pad centred left-right', 'no A or D: stay square');
    const hold = move === 'hold';
    return hips === 'open'
      ? pick(`slide the Footwork pad ${hold ? 'well ' : ''}left to back away and open your hips`, `${hold ? 'hold' : 'tap'} A to back away and open your hips`)
      : pick(`slide the Footwork pad ${hold ? 'far ' : ''}right to get across and close your hips`, `${hold ? 'hold' : 'tap'} D to shuffle across and close your hips`);
  }
  // "How strokes work" explainer (tutorial menu, How to play)
  function modelHTML() {
    return `<p><b>Every stroke = Footwork + Shot.</b></p>
  <p><b>1. Footwork</b> is your body moving while the ball comes down. Commit before it reaches you.<br>
  <b>Front foot</b> steps into the ball (weight forward), <b>Back foot</b> rocks back (weight back): ${dual('Footwork pad (bottom left) <b>up</b> / <b>down</b>.', '<kbd>W</kbd> / <kbd>S</kbd>.')}<br>
  <b>Shuffle</b> across the crease ${dual('(pad <b>left</b> / <b>right</b>)', '(<kbd>A</kbd> / <kbd>D</kbd>)')}: it turns your hips, and your hips set the bat face.
  ${dual('<b>Right</b>', '<kbd>D</kbd>')} = across toward off stump, hips <b>closed</b>: leg-side shots (flick, on drive, pull, hook, glance).
  ${dual('<b>Left</b>', '<kbd>A</kbd>')} = back away toward leg, hips <b>open</b>: off-side shots (cover drive, cut, late cut, room to slog).
  ${dual('A short slide is one step; slide further to go further.', 'A tap is one step; hold to go further.')} Your paw prints (bottom left) show where your feet are.</p>
  <p><b>2. Shot</b> is the drag. ${dual('Drag anywhere on the pitch:', 'Drag with the mouse:')} direction is where it goes, length is power, letting go is your timing, ${dual('a flick up at the end', 'a flick up at the end (or <kbd>Shift</kbd>)')} lofts it. Or <b>Defend</b> (tiny drag) or <b>Leave</b> (${dual('two-finger tap', 'right-click or <kbd>Space</kbd>')}).</p>
  <p class="muted">Front + square on + straight = straight drive. Front + closed + leg = flick or on drive. Front + open + off = cover drive. Back + square on + off = back-foot punch. Back + open + square = cut, fine = late cut. Back + closed + square leg = pull, behind square = hook. Right across + fine = glance. Well away + off + lofted = slog.</p>
  <p class="muted">Risks: get across to a straight ball and miss, and your pads are in line (LBW). Back away from a ball at your body and you are cramped. Go too far across and you are stretching for wide ones (edges).</p>`;
  }

  // the bundle's API, plus footworkHTML and shotHTML (the bundle kept those private; the tutorial and shot cards use them)
  root.__ctl = { isTouch, inputMode, onInputChange, dual, pick, FOOT, HIPS, SHOT, footText, footworkText, comboText, twistText, leaveText, hipsHint, modelHTML,
    footworkHTML, shotHTML };
})(window);
