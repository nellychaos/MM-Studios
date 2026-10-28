// Scout Golf input (v2, shared by any course style): the strike-point pad and the swipe. DOM only, no physics.
// The strike pad mirrors Scout Sixes footwork: a pre-shot 2D choice on the left thumb, quantized for the log (-10..10 each way),
// that springs back to the centre after each shot. The swipe mirrors the Sixes drag: direction = aim, length = power, release = go.
// Browser global: window.GolfInput.
(function (root) {
  const q = v => Math.max(-10, Math.min(10, Math.round(v * 10)));
  function strikeName(sx, sy) { const m = Math.hypot(sx, sy) / 10; if (m < 0.15) return 'Stock';
    const v = sy > 3 ? 'Lob' : sy < -3 ? 'Punch' : '', h = sx > 3 ? 'fade' : sx < -3 ? 'draw' : '';
    return (v && h ? `${v} ${h}` : v || (h ? h[0].toUpperCase() + h.slice(1) : 'Stock')) + (m < 0.95 ? ` ${Math.round(m * 100)}%` : ''); }
  // pad: a big ball icon. Tap or drag a spot; under = lob, over = punch, left / right side = draw / fade.
  function strikePad(el, o) {
    o = o || {}; const st = { sx: 0, sy: 0, locked: false };
    el.innerHTML = `<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" fill="#F2EBE8" stroke="#0A0805" stroke-width="3"/>
      <path d="M-46 0H46M0 -46V46" stroke="rgba(10,8,5,.18)" stroke-width="2"/><circle data-dot r="9" fill="#FF5408" stroke="#0A0805" stroke-width="2"/></svg><b data-lab>Stock</b>`;
    el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Strike point on the ball'); el.style.touchAction = 'none';
    const dot = el.querySelector('[data-dot]'), lab = el.querySelector('[data-lab]');
    function draw() { dot.setAttribute('cx', st.sx * 3.7); dot.setAttribute('cy', st.sy * 3.7); lab.textContent = strikeName(st.sx, st.sy); el.setAttribute('aria-valuetext', lab.textContent); }
    function set(sx, sy) { if (st.locked) return; let m = Math.hypot(sx, sy); if (m > 10) { sx = sx * 10 / m; sy = sy * 10 / m; } if (Math.hypot(sx, sy) < 1.6) { sx = 0; sy = 0; } st.sx = q(sx / 10); st.sy = q(sy / 10); draw(); o.onChange && o.onChange(get()); }
    // screen down on the icon = under the ball = sy > 0
    const at = e => { const r = el.querySelector('svg').getBoundingClientRect(); set((e.clientX - (r.left + r.width / 2)) / (r.width * 0.46) * 10, (e.clientY - (r.top + r.height / 2)) / (r.height * 0.46) * 10); };
    let id = null;
    el.addEventListener('pointerdown', e => { e.stopPropagation(); id = e.pointerId; el.setPointerCapture(id); at(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
    el.addEventListener('pointerup', e => { if (e.pointerId === id) id = null; });
    const get = () => ({ sx: st.sx, sy: st.sy, name: strikeName(st.sx, st.sy) });
    draw();
    return { get, set: (sx, sy) => set(sx, sy), reset: () => { st.locked = false; set(0, 0); }, lock: on => { st.locked = !!on; el.classList.toggle('locked', !!on); }, show: on => { el.style.display = on ? '' : 'none'; } };
  }
  // swipe: on stage. o: { fullPx, pullBack(): bool (a putt pulls back), onMove(v), onShot(v), onCancel() }
  // v = { dx, dy (screen px, the way the ball goes), power 0..1000, ms }
  function swipe(stage, o) {
    let d = null;
    const vec = e => { let dx = e.clientX - d.x, dy = e.clientY - d.y; if (o.pullBack && o.pullBack()) { dx = -dx; dy = -dy; } const L = Math.hypot(dx, dy), full = o.fullPx ? o.fullPx() : 150;
      return { dx, dy, len: L, power: Math.max(0, Math.min(1000, Math.round(L / full * 1000))), ms: Math.max(1, Math.round(performance.now() - d.t)) }; };
    stage.addEventListener('pointerdown', e => { if (d || (o.enabled && !o.enabled())) return; d = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', e => { if (d && e.pointerId === d.id) o.onMove && o.onMove(vec(e)); });
    stage.addEventListener('pointerup', e => { if (!d || e.pointerId !== d.id) return; const v = vec(e); d = null; if (v.len < 14) o.onCancel && o.onCancel(); else o.onShot && o.onShot(v); });
    stage.addEventListener('pointercancel', () => { if (d) { d = null; o.onCancel && o.onCancel(); } });
  }
  // screen swipe to a logged aim: course direction from the view (toCourse), as centidegrees (0 = up the course)
  function aimFrom(view, ball, v) { const s = view.toScreen(ball[0], ball[1]), p = view.toCourse(s[0] + v.dx, s[1] + v.dy); if (!p) return 0;
    let a = Math.atan2(p[0] - ball[0], p[1] - ball[1]) * 180 / Math.PI; if (a < 0) a += 360; return Math.round(a * 100) % 36000; }
  root.GolfInput = { strikePad, swipe, aimFrom, strikeName };
})(typeof window !== 'undefined' ? window : globalThis);
