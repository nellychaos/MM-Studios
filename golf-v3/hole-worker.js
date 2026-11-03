// The one-shot part of a new hole off the main thread: its green's contour scale (holes.js cInit, up to 0.2 s on a desktop and 0.9 s on a
// 4x phone, in one piece). The same code as the page, so the same number; the page sets it with H.contourK before the hole's first height.
importScripts('sim.js', 'holes.js');
// A pinned id ('sm1@B') also needs its base hole's pin list (holes.js pinList, up to 0.35 s): sent too, for H.setPins.
onmessage = e => { const id = e.data && e.data.id; try { const at = String(id).indexOf('@'), base = at < 0 ? null : id.slice(0, at), pins = base ? GolfHoles.hole(base).pinList() : null;
  const H = GolfHoles.hole(id); postMessage({ id, base, pins, k: H.contour().k }); } catch (err) { postMessage({ id, k: null, error: String(err) }); } };
