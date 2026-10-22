// Floating left-thumb pad for phones: touch anywhere in the lower-left zone and the pad appears under the thumb.
// It drives the same WASD keys as the keyboard (position while the ball goes away, footwork while it comes to you),
// and a double-tap toward a ball out of reach is a dive. Presentation and input only: the sim never sees it directly.
(function (root) {
  function create(onKeys, onDive) {
    const T = { enabled: false, id: null, cx: 0, cy: 0, x: 0, y: 0, R: 56, keys: { w: 0, a: 0, s: 0, d: 0 }, lastEnd: 0, dbl: false, dove: false, t0: 0, used: false };
    const DEAD = 0.35;
    T.zone = (x, y, W, H) => T.enabled && x < W * 0.42 && y > H * 0.38;
    function setKeys(k) { if (k.w !== T.keys.w || k.a !== T.keys.a || k.s !== T.keys.s || k.d !== T.keys.d) { T.keys = k; onKeys(k); } }
    function dirKeys() { const dx = (T.x - T.cx) / T.R, dy = (T.y - T.cy) / T.R; return { w: +(dy < -DEAD), s: +(dy > DEAD), a: +(dx < -DEAD), d: +(dx > DEAD) }; }
    T.start = e => { T.id = e.pointerId; T.cx = T.x = e.clientX; T.cy = T.y = e.clientY; T.dbl = performance.now() - T.lastEnd < 300; T.dove = false; T.t0 = performance.now(); T.used = false; };
    T.move = e => {
      if (e.pointerId !== T.id) return;
      const dx = e.clientX - T.cx, dy = e.clientY - T.cy, l = Math.hypot(dx, dy), k = l > T.R ? T.R / l : 1;
      T.x = T.cx + dx * k; T.y = T.cy + dy * k;
      const keys = dirKeys(); setKeys(keys); if (keys.w || keys.a || keys.s || keys.d) T.used = true;
      if (T.dbl && !T.dove && (keys.w || keys.a || keys.s || keys.d)) { T.dove = true; onDive(keys.a ? 'a' : keys.d ? 'd' : keys.w ? 'w' : 's'); }
    };
    // returns true for a tap (short, and the pad never left the dead zone), so the game can treat it as a tap on the court
    T.end = e => { if (e.pointerId !== T.id) return false; T.id = null; T.lastEnd = performance.now(); setKeys({ w: 0, a: 0, s: 0, d: 0 }); return !T.used && T.lastEnd - T.t0 < 300; };
    T.home = (W, H) => [24 + T.R + 10, H - T.R - 46, T.R]; // where the idle pad sits (the guided first match draws its ghost there)
    // drawn by the game each frame (canvas 2D, screen pixels)
    T.draw = (ctx, W, H) => {
      if (!T.enabled) return;
      const active = T.id != null, home = T.home(W, H), cx = active ? T.cx : home[0], cy = active ? T.cy : home[1];
      ctx.lineWidth = 2; ctx.strokeStyle = active ? 'rgba(242,235,232,0.6)' : 'rgba(242,235,232,0.22)'; ctx.fillStyle = 'rgba(10,8,5,0.25)';
      ctx.beginPath(); ctx.arc(cx, cy, T.R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = active ? 'rgba(255,84,8,0.85)' : 'rgba(242,235,232,0.25)'; ctx.beginPath(); ctx.arc(active ? T.x : cx, active ? T.y : cy, T.R * 0.42, 0, Math.PI * 2); ctx.fill();
      if (!active) { ctx.font = '600 11px Inter, system-ui'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(10,8,5,0.85)'; ctx.strokeText('MOVE', cx, cy + T.R + 14); // a dark edge: readable on every court
        ctx.fillStyle = T.hc ? '#F2EBE8' : 'rgba(242,235,232,0.85)'; ctx.fillText('MOVE', cx, cy + T.R + 14); ctx.textAlign = 'left'; }
    };
    return T;
  }
  root.SmashTouch = { create };
})(this);
