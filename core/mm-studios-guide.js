// mm-studios-guide: the parts of a guided first match that do not know the game (from the Smash onboarding work, 2026-10-22).
// runner = the step list, the target marks, skip, save and resume. ghost = canvas drawings that show a gesture. card = the step card (DOM).
// Browser global: window.MMStudiosGuide (MMGuide is an alias until the games switch). Node: require('./mm-studios-guide.js'). See core/CORE.md.
(function (root) {
  // ---------- the step runner ----------
  // steps: [{ id, target }] (target = how many marks the step needs; 0 = a card with no target)
  // key: the save key, by the core rule 'mms.guide.<game>'. store: { get(key), set(key, value) } with string values, or a core
  // storage function (key, value?) such as MMStudios.browserBackend(); saved after every step, never inside one
  function runner(o) {
    const steps = o.steps, key = o.key, store = toStore(o.store), listeners = [];
    const load = () => { try { const s = JSON.parse(store.get(key) || 'null'); if (s && s.v === 1 && s.step >= 0) return s; } catch (e) { /* a broken save starts fresh */ } return null; };
    const R = { steps, state: load() || { v: 1, step: 0, done: false, skipped: [], started: false }, marks: [], tries: 0 };
    const save = () => store.set(key, JSON.stringify(R.state));
    const emit = ev => listeners.forEach(f => f(ev, R));
    const fresh = () => { const t = steps[R.state.step] ? steps[R.state.step].target || 0 : 0; R.marks = new Array(t).fill(false); R.tries = 0; };
    R.on = f => { listeners.push(f); return R; };
    R.status = () => R.state.done ? 'done' : R.state.started ? 'part' : 'new';
    R.cur = () => steps[R.state.step] || null;
    R.index = () => R.state.step;
    // begin: from the saved step (a part-done run carries on), or from step 1 when fresh is true
    R.begin = freshRun => { if (freshRun || R.state.done) R.state = { v: 1, step: 0, done: false, skipped: [], started: true }; else R.state.started = true; save(); fresh(); emit('begin'); return R.cur(); };
    R.count = () => R.marks.filter(Boolean).length;
    R.met = () => R.marks.length > 0 && R.marks.every(Boolean);
    // mark one part of the target: k = which mark (ordered steps), or the first open one
    R.mark = k => { if (R.met()) return false; const i = k == null ? R.marks.indexOf(false) : k; if (i < 0 || i >= R.marks.length || R.marks[i]) return false; R.marks[i] = true; emit('mark'); if (R.met()) emit('met'); return true; };
    R.miss = () => { R.tries++; emit('try'); };
    R.nudge = () => !R.met() && R.tries >= (o.nudgeAfter || 8); // after this many tries the Skip button asks for attention
    R.next = how => { const s = R.cur(); if (!s) return null; if (how === 'skip' && !R.state.skipped.includes(s.id)) R.state.skipped.push(s.id);
      R.state.step++; if (R.state.step >= steps.length) { R.state.step = steps.length - 1; R.state.done = true; } save(); fresh(); emit(R.state.done ? 'done' : 'step'); return R.state.done ? null : R.cur(); };
    R.skip = () => R.next('skip');
    R.finish = () => { R.state.done = true; save(); emit('done'); };
    fresh();
    return R;
  }
  function toStore(s) {
    if (s && typeof s.get === 'function') return s;
    const fn = typeof s === 'function' ? s : root.MMStudios && root.MMStudios.browserBackend ? root.MMStudios.browserBackend() : null;
    return fn ? { get: k => fn(k), set: (k, v) => fn(k, v) } : localStore();
  }
  function localStore() { return { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode: progress lives for this visit only */ } } }; }

  // ---------- ghost hints (canvas 2D, screen pixels; t = seconds of presentation time) ----------
  const COL = { orange: '#FF5408', cream: '#F2EBE8', plate: 'rgba(10,8,5,0.62)', line: 'rgba(242,235,232,0.5)' };
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const ease = u => u * u * (3 - 2 * u);
  function arrowHead(ctx, x, y, ang, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s); ctx.lineTo(x + Math.cos(ang + 2.5) * s, y + Math.sin(ang + 2.5) * s); ctx.lineTo(x + Math.cos(ang - 2.5) * s, y + Math.sin(ang - 2.5) * s); ctx.closePath(); ctx.fill(); }
  function finger(ctx, x, y, a, down) { ctx.globalAlpha = a; ctx.fillStyle = 'rgba(242,235,232,0.9)'; ctx.strokeStyle = COL.orange; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, down ? 13 : 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; }
  // a swipe: the finger goes down at (x0, y0), travels to (x1, y1) and lets go. u = 0..1 drives it (or it loops on t).
  function swipe(ctx, x0, y0, x1, y1, t, u) {
    const loop = u == null, p = loop ? (t % 1.6) / 1.6 : u, k = loop ? ease(Math.min(1, Math.max(0, (p - 0.15) / 0.55))) : ease(Math.min(1, Math.max(0, p)));
    const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, ang = Math.atan2(y1 - y0, x1 - x0);
    ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash([6, 8]); ctx.strokeStyle = COL.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
    arrowHead(ctx, x1, y1, ang, 12, COL.line);
    if (k > 0.02) { ctx.strokeStyle = 'rgba(255,84,8,0.85)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke(); }
    const lift = loop ? p > 0.75 : p >= 1; finger(ctx, x, y, lift ? 0.35 : 1, !lift); ctx.restore();
  }
  // the thumb pad: a ring where the pad sits, and a thumb pushing toward dir ('up', 'down', 'left', 'right')
  function pad(ctx, x, y, R, dir, t) {
    const d = DIRS[dir] || [0, 0], p = (t % 1.2) / 1.2, k = ease(Math.min(1, p / 0.5)) * (p > 0.85 ? 1 - (p - 0.85) / 0.15 : 1);
    ctx.save(); ctx.strokeStyle = COL.orange; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5) ** 2; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    if (dir) { const ax = x + d[0] * (R + 16), ay = y + d[1] * (R + 16); arrowHead(ctx, ax, ay, Math.atan2(d[1], d[0]), 11, COL.orange); }
    finger(ctx, x + d[0] * R * 0.7 * k, y + d[1] * R * 0.7 * k, 1, true); ctx.restore();
  }
  // a tap (n = 1) or a double tap (n = 2): rings that spread from the point
  function tap(ctx, x, y, t, n) {
    const per = n === 2 ? 1.4 : 1.1, p = t % per; ctx.save();
    for (let i = 0; i < (n || 1); i++) { const s = p - i * 0.22; if (s < 0 || s > 0.6) continue; ctx.globalAlpha = 1 - s / 0.6; ctx.strokeStyle = COL.orange; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 14 + s * 60, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1; finger(ctx, x, y, 1, p < 0.5); ctx.restore();
  }
  // a breathing ring round a point or a box (r = radius, or a {x, y, w, h} box)
  function pulse(ctx, x, y, r, t) {
    ctx.save(); ctx.strokeStyle = COL.orange; ctx.lineWidth = 3; ctx.globalAlpha = 0.45 + 0.55 * Math.sin(t * 4) ** 2;
    if (typeof r === 'object') { const g = 4 + 3 * Math.sin(t * 4) ** 2; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(r.x - g, r.y - g, r.w + g * 2, r.h + g * 2, 12); else ctx.rect(r.x - g, r.y - g, r.w + g * 2, r.h + g * 2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.12 * Math.sin(t * 4)), 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  // "let go": a ring that opens out from the thumb
  function release(ctx, x, y, t) { const p = (t % 0.9) / 0.9; ctx.save(); ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#6CBFA0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 18 + p * 46, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  // a key cap; lit = orange
  function key(ctx, x, y, label, lit, t) {
    const w = Math.max(34, label.length * 9 + 18), h = 34, on = lit === 'blink' ? Math.sin(t * 8) > 0 : !!lit;
    ctx.save(); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 7); else ctx.rect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = on ? COL.orange : COL.plate; ctx.fill(); ctx.strokeStyle = on ? COL.orange : COL.line; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = on ? '#0A0805' : COL.cream; ctx.font = '700 15px "MMS Inter", Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.restore(); return w;
  }
  // a row of key caps centred on x: [[label, lit], ...]
  function keys(ctx, x, y, list, t) { const gap = 8, ws = list.map(([l]) => Math.max(34, l.length * 9 + 18)), tot = ws.reduce((a, b) => a + b, 0) + gap * (list.length - 1); let cx = x - tot / 2; list.forEach(([l, lit], i) => { key(ctx, cx + ws[i] / 2, y, l, lit, t); cx += ws[i] + gap; }); }
  // the WASD cluster, lit keys from a set
  function wasd(ctx, x, y, lit, t) { key(ctx, x, y - 20, 'W', lit.w, t); key(ctx, x - 42, y + 20, 'A', lit.a, t); key(ctx, x, y + 20, 'S', lit.s, t); key(ctx, x + 42, y + 20, 'D', lit.d, t); }
  // a ring lying on the court: pts = the projected points of a ground circle
  function groundRing(ctx, pts, t) { if (!pts || pts.some(p => !p)) return; ctx.save(); ctx.strokeStyle = COL.orange; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4) ** 2; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.stroke(); ctx.restore(); }
  // a small caption on a dark pill
  function caption(ctx, x, y, text) { ctx.save(); ctx.font = '600 13px "MMS Inter", Inter, system-ui, sans-serif'; const w = ctx.measureText(text).width + 20; ctx.fillStyle = COL.plate; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 13, w, 24, 12); else ctx.rect(x - w / 2, y - 13, w, 24); ctx.fill(); ctx.fillStyle = COL.cream; ctx.textAlign = 'center'; ctx.fillText(text, x, y + 4); ctx.restore(); }
  const ghost = { swipe, pad, tap, pulse, release, key, keys, wasd, groundRing, caption, COL };

  // ---------- the step card (DOM; its classes are mms-guide-* in brand/mm-studios.css) ----------
  // sits over the game; the game places it (top, left, width) clear of its own HUD
  function card(o) {
    o = o || {};
    const el = document.createElement('section'); el.className = 'mms mms-plate mms-plate--accent mms-guide'; el.hidden = true; el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="mms-guide__top"><p class="mms-kicker" data-k></p><button class="mms-btn mms-btn--sm mms-guide__skip" data-skip>Skip</button></div><p class="mms-guide__title" data-t></p><p class="mms-guide__text" data-x></p><div class="mms-guide__foot"><span class="mms-guide__dots" data-d></span><span class="mms-guide__goal" data-g></span></div>';
    (o.parent || document.body).appendChild(el);
    const q = s => el.querySelector(s);
    q('[data-skip]').onclick = e => { e.stopPropagation(); if (o.onSkip) o.onSkip(); };
    el.addEventListener('pointerdown', e => e.stopPropagation());
    let last = '';
    const C = {
      el,
      set(v) { // { kicker, title, text, marks: [bool], goal, met, nudge, skip: false hides the button }
        const sig = JSON.stringify(v); if (sig === last) return; last = sig;
        q('[data-k]').textContent = v.kicker || ''; q('[data-t]').textContent = v.title || ''; q('[data-x]').textContent = v.text || ''; q('[data-x]').hidden = !v.text;
        q('[data-d]').innerHTML = (v.marks || []).map(m => `<i class="${m ? 'on' : ''}"></i>`).join(''); q('[data-d]').setAttribute('aria-label', `${(v.marks || []).filter(Boolean).length} of ${(v.marks || []).length} done`); q('[data-g]').textContent = v.goal || '';
        q('[data-skip]').hidden = v.skip === false; q('[data-skip]').classList.toggle('nudge', !!v.nudge); el.classList.toggle('met', !!v.met);
      },
      show(on) { el.hidden = !on; },
      place(top, left, width) { el.style.top = Math.round(top) + 'px'; el.style.left = Math.round(left) + 'px'; el.style.width = Math.round(width) + 'px'; },
      bottom() { return el.hidden ? 0 : el.getBoundingClientRect().bottom; }
    };
    return C;
  }

  const API = { runner, ghost, card, localStore };
  root.MMStudiosGuide = API; root.MMGuide = API; // MMGuide: the kit's first name, kept until the games switch
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
