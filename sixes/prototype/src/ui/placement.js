// Scout Sixes overlay placement, pure (no DOM, node can test it: placement.test.mjs). The Grok build's rule (v26.2, main.js): the
// PROTECTED CORRIDOR is the screen rect of the pitch from the batter's crease to the bowler's stumps plus the bowler's run-up, and no
// overlay may sit on it. main.js uses corridor() for its own cards; the first match's step card uses cardSpot() during the delivery.

// the overlay camera (main.js camBasis and proj): { eye, tgt, fov } -> a projector (x, y, z) -> [sx, sy, depth] or null behind the eye
export function projector(cam, W, H) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const f = norm(sub(cam.tgt, cam.eye)), rr = cross([0, 0, 1], f), r = Math.hypot(rr[0], rr[1]) < 1e-4 ? [1, 0, 0] : norm(rr), u = cross(f, r), k = (H / 2) / Math.tan(cam.fov * Math.PI / 360), e = cam.eye;
  return (x, y, z) => { const dx = x - e[0], dy = y - e[1], dz = z - e[2], cz = dx * f[0] + dy * f[1] + dz * f[2]; if (cz < 0.2) return null; const s = k / cz;
    return [W / 2 + (dx * r[0] + dy * r[1] + dz * r[2]) * s, H / 2 - (dx * u[0] + dy * u[1] + dz * u[2]) * s, cz]; };
}

// the corridor (main.js corridorRects, unchanged): slices along the pitch, x +-1.5 m, from the grass to the ball-flight height
export function corridor(proj, C, W, H) {
  const out = [], yN = C.stumpsY - 1.0, yB = C.stumpsY - 20.12, yR = yB - 16, cuts = [yN, yN - 1.5, yN - 3.5, yN - 6.5, yN - 10.5, yB + 2.5, yB, yB - 5, yB - 10, yR];
  const zt = y => 1.9 + 0.7 * Math.min(1, (yN - y) / (yN - yB));
  for (let i = 0; i + 1 < cuts.length; i++) { const ya = cuts[i], yb = cuts[i + 1]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, ok = true;
    for (const y of [ya, yb]) for (const x of [-1.5, 1.5]) for (const z of [0, zt(y)]) { const q = proj(x, y, z); if (!q || !(q[2] > 0)) { ok = false; break; } x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    if (!ok) continue; x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1); if (x1 > x0 && y1 > y0) out.push({ id: 'corridor' + i, x0, y0, x1, y1 }); }
  return out;
}

// the bowler at the release (src/bowler.js: the body at x 0.85 near the bowling crease, the paw at x 0.6, up to 2.5 m with the leap)
export function bowlerBox(proj, C) {
  let b = null; for (const x of [-0.3, 1.5]) for (const y of [C.releaseY - 1.5, C.releaseY + 0.5]) for (const z of [0, 2.5]) { const q = proj(x, y, z); if (!q || !(q[2] > 0)) return null;
    b = b ? { x0: Math.min(b.x0, q[0]), y0: Math.min(b.y0, q[1]), x1: Math.max(b.x1, q[0]), y1: Math.max(b.y1, q[1]) } : { x0: q[0], y0: q[1], x1: q[0], y1: q[1] }; }
  return b;
}
export const overlaps = (a, b) => !!(a && b && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);

// free vertical intervals in the column [x0, x1] between lo and hi, minus the blocks that touch the column (8 px margin)
export function freeSlots(blocks, x0, x1, lo, hi, m = 8) {
  const blk = blocks.filter(c => c.x1 > x0 - m && c.x0 < x1 + m).map(c => [c.y0 - m, c.y1 + m]).sort((a, b) => a[0] - b[0]), out = []; let y = lo;
  for (const [a, b] of blk) { if (a > y) out.push([y, Math.min(a, hi)]); y = Math.max(y, b); } if (y < hi) out.push([y, hi]); return out.filter(s => s[1] - s[0] > 0);
}
// a spot for a card clear of every protected rect: the widest that fits, left column first, then right, as high as it fits.
// measure(width) -> the card's height at that width. Returns { top, left, width } or null (nothing fits).
export function cardSpot({ W, H, safe, prot, measure, widths }) {
  const m = 8, lo = safe.t + 6, hi = H - safe.b - 6, full = Math.min(380, W - safe.l - safe.r - 2 * m);
  for (const w of [...new Set((widths || [full, 240, 200, 170]).map(v => Math.min(v, full)))]) {
    const h = measure(w);
    for (const x0 of [safe.l + m, W - safe.r - m - w]) { const s = freeSlots(prot, x0, x0 + w, lo, hi).find(q => q[1] - q[0] >= h); if (s) return { top: s[0], left: x0, width: w }; }
  }
  return null;
}
