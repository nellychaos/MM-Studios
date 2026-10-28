// Scout Golf flight engine (v2): swipe to aim and set power, pick a strike point on the ball, and the ball flies, bounces and rolls.
// Render-free and deterministic. Plain JS, no DOM. Browser global: window.MMFlight. Node: require('./flight.js').
//
// Units: metres and seconds. The course is a flat plane (x right, y up the course) with height z for the ball in the air.
// The sim runs at a fixed 240 Hz and uses only + - * / and Math.sqrt (exact in IEEE 754), with its own sine and cosine,
// so the same hole + seed + input gives the same result bit for bit in every browser and in Node (the server replay).
//
// A stroke input (what the game logs and the server replays), all integers:
//   { a: aim in centidegrees (0 = straight up the course, 9000 = right), p: power 0..1000,
//     sx: strike point -10..10 (left .. right side of the ball), sy: strike point -10..10 (over/top .. under/bottom), ms: swipe time }
// Strike point (the golf version of Scout Sixes footwork): under = a high lob with backspin that stops; over = a low punch with
// topspin that runs and stays under the wind; left / right side = the ball bends left / right in the air; the centre = a stock shot.
// On the green the stroke is a putt: the strike point does nothing and the ball only rolls.
(function (root) {
  const HZ = 240, DT = 1 / HZ, PI = 3.141592653589793;
  const VERSION = 2;
  const TUNE = {
    g: 9.81,
    carryMax: 42,            // m: the power scale (a full stock shot carries about 50 m in still air)
    puttMax: 18,             // m: a full putt on a flat green
    launch: 24, launchUp: 20, launchDown: 14, // degrees: stock, + under, - over
    spinBase: 0.35, spinK: 0.65, // backspin: 0.35 stock, 1 full under, -0.3 full over (topspin)
    kd: 0.0042,              // drag per metre (on the speed through the air)
    kl: 0.032,               // backspin lift per m/s of ground speed
    kc: 0.14,               // side spin bend per m/s of ground speed
    spinKeep: 0.99875,       // spin kept per tick in the air (about 0.74 per second)
    windK: 1.0,              // how much the air moves the ball (1 = the drag sees the true air speed)
    kw: 0.11, kwBase: 0.35, kwZ: 0.12, // wind drift m/s^2 per m/s of wind, times (kwBase + kwZ * height): a lob drifts most, a punch least
    gustAmp: 0.18,           // wind strength wobble (seeded)
    surfaces: {              // mu: rolling drag m/s^2; e: bounce; keep: ground speed kept at a bounce; grab: how much backspin bites
      green: { mu: 0.62, e: 0.2, keep: 0.34, grab: 1.0 }, fairway: { mu: 2.1, e: 0.3, keep: 0.42, grab: 0.7 },
      rough: { mu: 3.6, e: 0.16, keep: 0.3, grab: 0.35 }, sand: { mu: 6.5, e: 0.03, keep: 0.1, grab: 0 }, water: { mu: 1, e: 0, keep: 0, grab: 0, hazard: true },
    },
    topRun: 0.35,            // extra ground speed kept at a bounce per unit of topspin
    skidV: 4.8, skid: 0.9,   // above skidV (faster than any putt) the ball skids: extra drag skid * (speed - skidV)
    rollOn: 1.1,             // m/s: a bounce smaller than this and the ball rolls
    treeH: 3.6,              // tree height = treeH * radius
    railH: 0.45,             // m: rails stop a ball lower than this
    wallE: 0.55, wallT: 0.9, ballR: 0.06,
    cupR: 0.36, cupMaxV: 2.3, // capture: inside cupR and slower than cupMaxV it drops
    wellR: 0.95, wellA: 1.3, wellV: 1.6, // generous capture: a slow ball near the cup is pulled to it
    dunkR: 0, dunkV: 0,      // no dunks: a full shot has to land and roll in
    shotCupR: 0.2, shotCupV: 1.0, // a full shot (not a putt) drops only if it rolls this slowly this close: hole-in-ones are rare
    stopV: 0.05, maxSeconds: 30, penalty: 1,
    rushMs: 140, rushDeg: 5, // tempo: a swipe faster than rushMs is rushed and the aim slips up to rushDeg (seeded side)
  };

  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // deterministic sine and cosine (Taylor series after range reduction: only + - * /)
  function dsin(x) { x = x - 2 * PI * Math.floor(x / (2 * PI)); if (x > PI) x -= 2 * PI; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
    const x2 = x * x; let t = x, s = x; for (let n = 1; n < 10; n++) { t *= -x2 / ((2 * n) * (2 * n + 1)); s += t; } return s; }
  const dcos = x => dsin(x + PI / 2), len2 = (x, y) => Math.sqrt(x * x + y * y), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---- geometry and the course ----
  function inPoly(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function inShape(p, s) {
    if (s.poly) return inPoly(p, s.poly);
    if (s.circle) { const dx = p[0] - s.circle[0], dy = p[1] - s.circle[1]; return dx * dx + dy * dy <= s.circle[2] * s.circle[2]; }
    if (s.rect) { const r = s.rect; return p[0] >= r[0] && p[0] <= r[0] + r[2] && p[1] >= r[1] && p[1] <= r[1] + r[3]; }
    return false;
  }
  function closest(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return [ax + dx * t, ay + dy * t]; }
  function course(hole) {
    if (hole && hole.__course) return hole;
    const [W, H] = hole.size, walls = [[0, 0, W, 0], [W, 0, W, H], [W, H, 0, H], [0, H, 0, 0]].concat(hole.walls || []), surfaces = [];
    (hole.fairway || []).forEach(s => surfaces.push(Object.assign({ type: 'fairway' }, s)));
    (hole.water || []).forEach(s => surfaces.push(Object.assign({ type: 'water' }, s)));
    (hole.sand || []).forEach(s => surfaces.push(Object.assign({ type: 'sand' }, s)));
    (hole.green ? [hole.green] : []).forEach(s => surfaces.push(Object.assign({ type: 'green' }, s)));
    return { __course: true, hole, W, H, walls, posts: (hole.posts || []).slice(), surfaces, slopes: hole.slopes || [], cup: hole.cup, tee: hole.tee };
  }
  function surfaceAt(C, p) { let t = 'rough'; for (const s of C.surfaces) if (inShape(p, s)) t = s.type; return t; }
  function slopeAt(C, p) { let gx = 0, gy = 0; for (const s of C.slopes) if (inShape(p, s)) { gx += s.g[0]; gy += s.g[1]; } return [gx, gy]; }

  // ---- the input ----
  // strike point to a shot: lift (+ under, - over), side (- left, + right), each -1..1, inside the unit disc
  function strike(input) { let sx = clamp((input.sx | 0) / 10, -1, 1), sy = clamp((input.sy | 0) / 10, -1, 1); const m = len2(sx, sy); if (m > 1) { sx /= m; sy /= m; } return { side: sx, lift: sy }; }
  function shotName(input, putt) {
    if (putt) return 'Putt'; const { side, lift } = strike(input), m = len2(side, lift); if (m < 0.15) return 'Stock';
    const v = lift > 0.3 ? 'Lob' : lift < -0.3 ? 'Punch' : '', h = side > 0.3 ? 'fade' : side < -0.3 ? 'draw' : '';
    return v && h ? `${v} ${h}` : v || (h ? h[0].toUpperCase() + h.slice(1) : 'Stock');
  }
  const isPutt = (C, ball) => surfaceAt(C, ball) === 'green';

  // ---- one stroke ----
  // opts: { seed, wind: [wx, wy] m/s, still: true (no wind, no slopes: what the aim guide shows), flight: true (stop at the first landing) }
  function runStroke(hole, ball, input, opts) {
    opts = opts || {}; const T = opts.tune || TUNE, C = course(hole), r = rng((opts.seed || 1) >>> 0), wind = opts.still ? [0, 0] : (opts.wind || [0, 0]);
    const gustPh = r() * 6.283, gustW = 0.6 + r() * 0.8, slip = r();
    const putt = isPutt(C, ball), ms = Math.max(1, input.ms | 0), p = clamp((input.p | 0) / 1000, 0, 1);
    // tempo (the timing part): a rushed swipe pulls the aim to one side (seeded), more the faster it was
    const rushed = !opts.still && ms < T.rushMs ? (T.rushMs - ms) / T.rushMs : 0, slipDeg = rushed ? (slip < 0.5 ? -1 : 1) * T.rushDeg * rushed * (putt ? 0.4 : 1) * (0.6 + 0.4 * r()) : 0;
    const aim = ((input.a | 0) / 100 + slipDeg) * PI / 180, ux = dsin(aim), uy = dcos(aim);
    const out = { ok: true, putt, shot: shotName(input, putt), rushed: rushed > 0, slipDeg: Math.round(slipDeg * 10) / 10, holed: false, water: false, trace: [[ball[0], ball[1], 0]], landings: [], bounces: 0, lipped: 0, tree: false, ticks: 0, carry: 0, end: ball.slice() };
    if (p <= 0) { out.ok = false; out.why = 'no power'; return out; }
    let x = ball[0], y = ball[1], z = 0, vx, vy, vz, air, spin = 0, side = 0, lastDry = [x, y], lip = false, tick = 0;
    if (putt) { const sf = T.surfaces.green, D = 0.4 + (T.puttMax - 0.4) * p, v0 = Math.sqrt(2 * sf.mu * D); vx = ux * v0; vy = uy * v0; vz = 0; air = false; }
    else { const s = strike(input), th = (T.launch + (s.lift > 0 ? T.launchUp : T.launchDown) * s.lift) * PI / 180;
      const D = T.carryMax * p * (1 - 0.12 * (s.lift > 0 ? s.lift : 0)) * (1 - 0.05 * (s.lift < 0 ? -s.lift : 0)), v0 = Math.sqrt(T.g * D / dsin(2 * th)) * (1 + 0.0035 * D);
      const vh = v0 * dcos(th); vx = ux * vh; vy = uy * vh; vz = v0 * dsin(th); air = true; spin = T.spinBase + T.spinK * s.lift; if (spin < T.spinBase) spin = T.spinBase + (s.lift) * 0.65; side = s.side; }
    const roll = (sp, sf) => { const sl = opts.still ? [0, 0] : slopeAt(C, [x, y]), mu = T.surfaces[sf].mu; return { sl, mu }; };
    function collideRail(nx, ny) { let hit = false;
      for (const w of C.walls) { const c = closest(nx, ny, w[0], w[1], w[2], w[3]); let dx = nx - c[0], dy = ny - c[1], d = len2(dx, dy);
        if (d < T.ballR) { if (d < 1e-9) { dx = -(w[3] - w[1]); dy = w[2] - w[0]; d = len2(dx, dy); if (dx * vx + dy * vy > 0) { dx = -dx; dy = -dy; } }
          const nxn = dx / d, nyn = dy / d, vn = vx * nxn + vy * nyn; if (vn < 0) { const tx = vx - vn * nxn, ty = vy - vn * nyn; vx = tx * T.wallT - vn * T.wallE * nxn; vy = ty * T.wallT - vn * T.wallE * nyn; hit = true; }
          nx = c[0] + nxn * T.ballR; ny = c[1] + nyn * T.ballR; } }
      return [nx, ny, hit]; }
    function collideTree(nx, ny, h) { for (const q of C.posts) { if (h > T.treeH * q[2]) continue; const dx = nx - q[0], dy = ny - q[1], d = len2(dx, dy), R = q[2] * (h > 0.3 ? 0.9 : 0.35) + T.ballR;
        if (d < R) { const nxn = dx / (d || 1e-9), nyn = dy / (d || 1e-9), vn = vx * nxn + vy * nyn;
          if (vn < 0) { const tx = vx - vn * nxn, ty = vy - vn * nyn; const k = h > 0.3 ? 0.25 : T.wallE; vx = tx * (h > 0.3 ? 0.3 : T.wallT) - vn * k * nxn; vy = ty * (h > 0.3 ? 0.3 : T.wallT) - vn * k * nyn; if (h > 0.3) { vz = vz > 0 ? 0 : vz; out.tree = true; } }
          return [q[0] + nxn * R, q[1] + nyn * R, true]; } } return [nx, ny, false]; }
    const maxT = T.maxSeconds * HZ;
    while (tick < maxT) {
      tick++;
      if (air) {
        const g = 1 + T.gustAmp * dsin(gustPh + tick * DT * gustW), wx = wind[0] * g * T.windK, wy = wind[1] * g * T.windK;
        const rx = vx - wx, ry = vy - wy, rs = Math.sqrt(rx * rx + ry * ry + vz * vz), gs = len2(vx, vy) || 1e-9;
        const lift = T.kwBase + z * T.kwZ; // a higher ball sits in stronger air
        let ax = -T.kd * rs * rx + T.kw * wx * lift, ay = -T.kd * rs * ry + T.kw * wy * lift, az = -T.g - T.kd * rs * vz;
        az += T.kl * spin * gs; ax += T.kc * side * gs * (vy / gs); ay += T.kc * side * gs * (-vx / gs); // side > 0 bends right of the flight
        vx += ax * DT; vy += ay * DT; vz += az * DT; spin *= T.spinKeep; side *= T.spinKeep;
        let nx = x + vx * DT, ny = y + vy * DT; z += vz * DT;
        if (z < T.railH) { const c = collideRail(nx, ny); nx = c[0]; ny = c[1]; if (c[2]) out.bounces++; }
        const t2 = collideTree(nx, ny, z); nx = t2[0]; ny = t2[1];
        x = nx; y = ny;
        if (z <= 0 && vz < 0) { // it lands
          z = 0; const sf = surfaceAt(C, [x, y]); out.landings.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, sf]);
          if (!out.carry) out.carry = Math.round(len2(x - ball[0], y - ball[1]) * 100) / 100;
          if (opts.flight) break;
          if (sf === 'water') { out.water = true; break; }
          const dx = x - C.cup[0], dy = y - C.cup[1];
          if (T.dunkR > 0 && dx * dx + dy * dy < T.dunkR * T.dunkR && len2(vx, vy) < T.dunkV) { out.holed = true; x = C.cup[0]; y = C.cup[1]; break; }
          const S = T.surfaces[sf], bite = spin > 0 ? spin * S.grab * 0.6 : 0, run = spin < 0 ? -spin * T.topRun : 0;
          const keep = Math.max(0.02, S.keep * (1 - bite) + run); vx *= keep; vy *= keep; vz = -vz * S.e; spin *= 0.4; side *= 0.3; out.bounces++;
          if (vz < T.rollOn) { vz = 0; air = false; }
        }
      } else {
        const sf = surfaceAt(C, [x, y]);
        if (sf === 'water') { out.water = true; break; }
        lastDry = [x, y];
        const sp = len2(vx, vy), rs0 = roll(0, sf), sl = rs0.sl, mu = rs0.mu + (sp > T.skidV ? T.skid * (sp - T.skidV) : 0);
        const dx = x - C.cup[0], dy = y - C.cup[1], dc = len2(dx, dy);
        const cR = putt ? T.cupR : T.shotCupR, cV = putt ? T.cupMaxV : T.shotCupV;
        if (dc < cR) { if (sp <= cV) { out.holed = true; x = C.cup[0]; y = C.cup[1]; break; } if (!lip) { out.lipped++; lip = true; } } else lip = false;
        let wx = 0, wy = 0; if (putt && dc < T.wellR && dc > 1e-6 && sp < T.wellV) { wx = -dx / dc * T.wellA; wy = -dy / dc * T.wellA; } // the generous cup
        const slm = len2(sl[0], sl[1]);
        if (sp < T.stopV && slm <= mu && !(wx || wy)) { vx = vy = 0; break; }
        const ux2 = sp > 1e-9 ? vx / sp : 0, uy2 = sp > 1e-9 ? vy / sp : 0;
        let nvx = vx + (sl[0] + wx - mu * ux2) * DT, nvy = vy + (sl[1] + wy - mu * uy2) * DT;
        if (sp > 1e-9 && nvx * ux2 + nvy * uy2 < 0 && slm <= mu && !(wx || wy)) { nvx = 0; nvy = 0; }
        vx = nvx; vy = nvy;
        let c = collideRail(x + vx * DT, y + vy * DT); if (c[2]) out.bounces++; const t2 = collideTree(c[0], c[1], 0); x = t2[0]; y = t2[1];
        if (sp < T.stopV && (wx || wy) && dc > T.wellR * 0.98) { vx = vy = 0; break; }
      }
      if (tick % 4 === 0) out.trace.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, Math.round(z * 1000) / 1000]);
    }
    out.trace.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, out.holed ? -0.2 : Math.round(z * 1000) / 1000]);
    out.ticks = tick; out.end = out.water ? ball.slice() : [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
    out.wetAt = out.water ? [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] : null; out.lastDry = lastDry;
    out.surface = out.holed ? 'cup' : out.water ? 'water' : surfaceAt(C, out.end);
    if (!out.carry && !putt) out.carry = Math.round(len2(x - ball[0], y - ball[1]) * 100) / 100;
    out.total = Math.round(len2(out.end[0] - ball[0], out.end[1] - ball[1]) * 100) / 100;
    return out;
  }

  // the aim guide: what the player sees while swiping. It is the same flight with no wind and no slopes (reading those is the game)
  function preview(hole, ball, input, level) {
    const C = course(hole), putt = isPutt(C, ball), r = runStroke(C, ball, Object.assign({}, input, { ms: 500 }), { still: true, seed: 1, flight: level !== 'coach' && !putt });
    let tr = r.trace;
    if (putt) { if (level === 'off') tr = tr.slice(0, Math.max(2, Math.ceil(tr.length * 0.2))); else if (level === 'hints') tr = tr.slice(0, Math.max(2, Math.ceil(tr.length * 0.5))); }
    else if (level === 'off') { const n = tr.findIndex(q => q[2] > 0 && q[2] >= Math.max(...tr.map(t => t[2])) - 1e-9); tr = tr.slice(0, Math.max(2, Math.round(n * 0.5))); }
    return { putt, trace: tr, carry: r.carry, land: r.landings[0] || null, end: r.end, shot: r.shot };
  }

  // a whole hole from its stroke inputs (what the replay runs). o: { seed, wind, cap }
  function playHole(hole, inputs, o) {
    o = o || {}; const T = o.tune || TUNE, C = course(hole), cap = o.cap || (hole.par + 4);
    let ball = hole.tee.slice(), strokes = 0, putts = 0, pens = 0, holed = false; const log = [];
    for (let i = 0; i < inputs.length && !holed && strokes < cap; i++) {
      const res = runStroke(C, ball, inputs[i], { seed: ((o.seed >>> 0) + i * 7919) >>> 0, wind: o.wind, tune: T });
      if (!res.ok) { log.push({ ok: false, why: res.why }); continue; }
      strokes += 1 + (res.water ? T.penalty : 0); if (res.water) pens++; if (res.putt) putts++;
      ball = res.end; holed = res.holed; log.push({ ok: true, end: res.end, holed, water: res.water, putt: res.putt, shot: res.shot, ticks: res.ticks });
    }
    const picked = !holed && strokes >= cap;
    return { strokes: holed ? strokes : picked ? cap : strokes, holed, picked, putts, penalties: pens, ball, log };
  }

  const API = { VERSION, HZ, TUNE, rng, dsin, dcos, course, surfaceAt, slopeAt, inShape, strike, shotName, isPutt, runStroke, preview, playHole };
  root.MMFlight = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
