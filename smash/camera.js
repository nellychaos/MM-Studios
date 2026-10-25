// Scout Smash camera maths (pure): the view from a camera position and target, the projection from court metres to screen pixels,
// the broadcast camera, and the far end of the court on screen. game.js draws with it; test.js checks screen layouts with it.
(function (root) {
  // the default (Broadcast) camera: high behind Scout's baseline, the TV view
  const broadcast = K => ({ pos: [0, -K.L - 16, 10.5], tgt: [0, -2, 0], fov: 44 });
  // p = camera position, t = target, up = up vector, fov0 = vertical field of view (deg); portrait screens widen it so the court fits
  function view(p, t, up, fov0, W, H) {
    let f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const asp = W / H, fov = asp < 1.3 ? Math.max(fov0, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / asp) * 180 / Math.PI) : fov0; // at least 50 deg across (42 lost Scout off the side in 13 percent of a phone's rally frames, running wide behind the baseline)
    return { p, f, r, u, t, up, fov, cx: W / 2, cy: H / 2, focal: (H / 2) / Math.tan(fov * Math.PI / 360) };
  }
  // court metres (x right, y toward the far end, z up) to [screen x, screen y, depth]; null behind the camera
  function project(V, x, y, z) {
    const dx = x - V.p[0], dy = y - V.p[1], dz = z - V.p[2];
    const zc = dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; if (zc < 0.2) return null;
    return [V.cx + V.focal * (dx * V.r[0] + dy * V.r[1] + dz * V.r[2]) / zc, V.cy - V.focal * (dx * V.u[0] + dy * V.u[1] + dz * V.u[2]) / zc, zc];
  }
  // the screen box [left, top, right, bottom] round some court points
  function box(V, pts) { const P = pts.map(q => project(V, q[0], q[1], q[2])).filter(Boolean); if (!P.length) return null; return [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))]; }
  // the far end: where the opponent serves, tosses and hits, and where the ball machine feeds (singles court plus the doubles alleys,
  // from 9 m out to 4.5 m behind the baseline, where a moonballer plays from, up to the top of the toss). The guided match keeps its card and words out of it.
  function farZone(V, K) { const xs = [-(K.WD + 0.2), K.WD + 0.2], ys = [9, K.L + 4.5], zs = [0, 3.4], pts = []; for (const x of xs) for (const y of ys) for (const z of zs) pts.push([x, y, z]); return box(V, pts); }
  // Scout's end: where Scout serves, tosses and hits (the same box, mirrored)
  function nearZone(V, K) { const xs = [-(K.WD + 0.2), K.WD + 0.2], ys = [-(K.L + 2.6), -9], zs = [0, 3.4], pts = []; for (const x of xs) for (const y of ys) for (const z of zs) pts.push([x, y, z]); return box(V, pts); }
  // one player's box: 0.6 m either side, from the feet to z (the top of a toss or a raised racquet)
  const playerBox = (V, x, y, z) => box(V, [[x - 0.6, y, 0], [x + 0.6, y, 0], [x - 0.6, y, z], [x + 0.6, y, z]]);
  const API = { broadcast, view, project, box, farZone, nearZone, playerBox };
  root.SmashCam = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : this);
