// Scout Golf v3 holes: hand-designed, true scale. Each hole is a small data spec; build() turns it into a playable hole.
// Terrain = a soft base + a list of elevation features (lift[]) + the green model. The feature list is open: a new type
// (a ridge, a cliff, a fantasy shape) is one more case in liftAt(), and nothing else changes. Elevation is kept moderate on purpose.
// Deterministic (own sin from sim.js, polynomial bumps, lazy grids), so the server replay gets the same ground as the browser.
(function (root) {
  const SIM = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.GolfSim, { msin, mcos } = SIM.DM;
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const bump = (d, r) => { d = Math.abs(d); if (d >= r) return 0; const q = 1 - (d * d) / (r * r); return q * q; };
  const ell = (e, x, y) => { const a = e.a || 0, c = mcos(a), s = msin(a), dx = x - e.x, dy = y - e.y, u = (dx * c + dy * s) / e.rx, v = (-dx * s + dy * c) / e.ry; return Math.sqrt(u * u + v * v); };
  function segDist(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))), ex = px - a[0] - t * dx, ey = py - a[1] - t * dy; return Math.sqrt(ex * ex + ey * ey); }
  const polyDist = (P, x, y) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segDist(x, y, P[i - 1], P[i])); return d; };
  // a shape is an ellipse {x,y,rx,ry,a} or a path {pts,w}; inside() is < 1
  const inside = (sh, x, y) => sh.pts ? polyDist(sh.pts, x, y) / (sh.w / 2) : ell(sh, x, y);
  const WPAD = .6, insideW = (sh, x, y) => sh.pts ? polyDist(sh.pts, x, y) / (sh.w / 2 + WPAD) : ell({ ...sh, rx: sh.rx + WPAD, ry: sh.ry + WPAD }, x, y);
  // ---------- v3q organic shapes ----------
  // Every drawn feature outline (water, bunkers, waste, rough bands, fairways, greens, tees) is the spec's simple shape
  // warped by deterministic multi-scale value noise (integer hash, no trig, no atan2), so the sim, the server replay and the
  // renderer all get the same edge. Ellipses get lobes, coves and points around their rim; paths get varying width and, for
  // water, a meander. The renderer reads these same functions (H.wE, H.surf), so what is drawn is the hazard.
  const hq = (i, j, sd) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(sd | 0, 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vn2 = (x, y, sd) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = hq(i, j, sd), b = hq(i + 1, j, sd), c = hq(i, j + 1, sd), d = hq(i + 1, j + 1, sd); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fb2 = (x, y, sd) => (vn2(x, y, sd) - .5) + (vn2(x * 2.03 + 3.1, y * 2.03 + 1.7, sd + 1) - .5) * .5 + (vn2(x * 4.11 + 9.3, y * 4.11 + 5.9, sd + 2) - .5) * .25;   // about ±.6
  const ORG = { water: .34, island: .3, bunker: .24, pot: .07, waste: .3, fescue: .3, semi: .22, rough: .28, ob: 0, path: 0 }, MEA = { water: .55 };
  function pnear(P, x, y) { let bd = 1e9, bs = 0, bsd = 1, acc = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2) || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l2 || 1e-9))), ex = x - a[0] - t * dx, ey = y - a[1] - t * dy, d = Math.sqrt(ex * ex + ey * ey);
      if (d < bd) { bd = d; bs = acc + t * l; bsd = dx * (y - a[1]) - dy * (x - a[0]) >= 0 ? 1 : -1; } acc += l; } return [bd, bs, bsd]; }
  // organic metric: < 1 inside. pad widens the shape by metres (the drawn water runs 0.6 m past it)
  // v11 (Pebble Beach): a polygon shape {poly: [[x,y],...], sc}, the real OSM coastline closed out to sea. The metric is 1 + the signed distance
  // to the outline (negative inside) over sc metres (24), the rim pushed in and out by up to ~0.6 x A x 8 m of noise (a ragged rocky shore)
  function polySD(P, x, y) { let d = 1e9, inn = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i]; d = Math.min(d, segDist(x, y, a, b));
      if ((b[1] > y) !== (a[1] > y) && x < (a[0] - b[0]) * (y - b[1]) / (a[1] - b[1]) + b[0]) inn = !inn; } return inn ? -d : d; }
  function org(sh, x, y, sd, A, M, pad) { pad = pad || 0;
    if (sh.poly) return 1 + (polySD(sh.poly, x, y) + (A ? A * 8 * fb2(x / 14, y / 14, sd) : 0) - pad) / (sh.sc || 24);
    if (sh.pts) { const [d, s, side] = pnear(sh.pts, x, y), hw = sh.w / 2, off = M ? M * hw * fb2(s / 30, sd * .37, sd + 11) * 2 : 0, wf = 1 + A * fb2(s / 17, sd * .21, sd + 5) * 1.6; return Math.abs(d * side - off) / (hw * Math.max(.45, wf) + pad); }
    const a = sh.a || 0, c = mcos(a), sn = msin(a), dx = x - sh.x, dy = y - sh.y, u = (dx * c + dy * sn) / (sh.rx + pad), v = (-dx * sn + dy * c) / (sh.ry + pad), r = Math.sqrt(u * u + v * v);
    if (r < 1e-9 || !A) return r; const f = 1 + A * fb2(u / r * 1.15 + 20, v / r * 1.15 + 20, sd) * 1.7; return r / Math.max(.4, f); }
  const lsd = (S, k) => S.sd_ * 131 + k * 17 + 3;
  const insO = (S, L, k, x, y, pad) => org(L, x, y, lsd(S, k), L.org != null ? L.org : (ORG[L.s] == null ? .2 : ORG[L.s]), L.mea != null ? L.mea : (MEA[L.s] || 0), pad);
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const SID = ['tee', 'fairway', 'semi', 'rough', 'fescue', 'fringe', 'green', 'bunker', 'pot', 'waste', 'path', 'water', 'ob'];

  function build(S) {
    if (S.sd_ == null) { let h = 7; for (const ch of String(S.id || '')) h = Math.imul(h, 31) + ch.charCodeAt(0) | 0; S.sd_ = S.seed || (h >>> 0) % 9973 + 1; }
    const H = { spec: S, id: S.id, name: S.name, par: S.par, tee: S.tee, cup: S.cup, bounds: S.bounds, green: S.green, bearing: S.bearing || 0, exposure: S.exposure || 1, crowd: S.crowd || [] };
    const g = S.green, FW = S.fair, semiW = S.semi == null ? 4 : S.semi;
    const fwD0 = (x, y) => { let d = 1e9; for (const f of FW) d = Math.min(d, polyDist(f.pts, x, y) - f.w / 2); return d; };
    // v3q: fairways flow, with width that swells and pinches and a slight drift; the green and tee have natural outlines
    const fwD = (x, y) => { let d = 1e9; FW.forEach((f, k) => { const [pd, s, side] = pnear(f.pts, x, y), hw = f.w / 2, off = (f.mea != null ? f.mea : .12) * hw * fb2(s / 40, k, S.sd_ * 7 + k) * 2, wf = 1 + (f.org != null ? f.org : .2) * fb2(s / 22, k * .3, S.sd_ * 7 + k + 50) * 1.6; d = Math.min(d, Math.abs(pd * side - off) - hw * wf); }); return d; };
    const gE = (x, y) => org(g, x, y, S.sd_ * 977 + 1, g.org != null ? g.org : .08, 0, 0);
    const teeIn = (x, y) => { const u = Math.abs(x - S.tee[0]) / 6, v = Math.abs(y - S.tee[1]) / 9, r = Math.sqrt(Math.sqrt(u ** 4 + v ** 4)); if (r < 1e-9) return 0; return r / (1 + .1 * fb2(u / r * 2 + 3, v / r * 2 + 3, S.sd_ * 5 + 2) * 1.7); };
    const islands = S.layers.filter(L => L.s === 'island');
    const islB = islands.find(L => L.bulk); // v9: an island ringed by a wall (water bulk, below)
    const isl = (x, y) => { let e = 9; islands.forEach(L => { e = Math.min(e, insO(S, L, S.layers.indexOf(L), x, y)); }); return e; };
    const wE = (L, k, x, y, pad) => { let e = insO(S, L, k, x, y, pad); if (islands.length) e = Math.max(e, 2.1 - isl(x, y) * (pad ? 1.1 : 1)); return e; };
    // ---------- height ----------
    // v3q: the green surface, and a softened cup area. Where the pin sits on a slope over 2.8 %, the slope is eased to 2.5 % for 2.5 m round the hole at
    // the hole and grows back smoothly (a radial profile whose slope never jumps: no ring), reaching the designed contour 26 m out.
    // ---------- v5d: green contours ----------
    // Each green gets its own contour from composable features laid out in the green's frame (f: depth from the approach, + = back; s: across, + = right):
    // crown, bowl (round bumps), ridge / swale (lines), tier with a ramp, false front, run-off at an edge, back-to-front set, and a fine links rumple.
    // The mix follows the course: Saltmarsh links firm and rumpled with run-offs and false fronts, Heron Pines classic tiers set back to front, the
    // Scout course rolling crowns, bowls and swales. A spec can give its own list (green.contour) or 0 for none. The generated part is scaled so the
    // green stays puttable: the added contour alone keeps 75 % of the surface under 2 % and 95 % under 4.5 % (false fronts and run-offs are the steep 5 %), and the median slope of the whole green stays under 2.5 % (hand-placed tier ramps may be steeper). Integer-hash noise and polynomials
    // only, so the sim, the server replay and the renderer agree.
    const CF = (() => { if (g.contour === 0) return { list: [], ax: 0, ay: 1, D: g.ry, W: g.rx, hz: 1 };
      const P = (FW[0] && FW[0].pts) || [S.tee]; let ap = S.tee; for (const q of P) if (Math.hypot(q[0] - g.x, q[1] - g.y) > Math.max(g.rx, g.ry) + 12) ap = q;
      let ax = g.x - ap[0], ay = g.y - ap[1]; const al = Math.sqrt(ax * ax + ay * ay) || 1; ax /= al; ay /= al;
      const ext = (dx, dy) => { let t = 0; while (t < 40 && gE(g.x + dx * t, g.y + dy * t) < 1) t += .25; return t; };
      const D = (ext(ax, ay) + ext(-ax, -ay)) / 2, W = (ext(ay, -ax) + ext(-ay, ax)) / 2;
      if (Array.isArray(g.contour)) return { list: g.contour, ax, ay, D, W, hz: 1 };
      const r = rng(S.sd_ * 7919 + 13), R = (a, b) => a + (b - a) * r(), sg = () => r() < .5 ? -1 : 1, L = [], c = S.course || 'scout', m = Math.min(D, W);
      let hz = null, hd = 1e9; S.layers.forEach(Ly => { if ((Ly.s === 'bunker' || Ly.s === 'pot' || Ly.s === 'water') && Ly.x != null) { const d = Math.hypot(Ly.x - g.x, Ly.y - g.y); if (d < hd) { hd = d; hz = Ly; } } });
      const hzS = hz && hd < Math.max(D, W) + 14 ? Math.sign((hz.x - g.x) * ay - (hz.y - g.y) * ax) || 1 : sg();
      if (c === 'saltmarsh') {
        L.push({ t: 'rumple', h: R(.05, .08), l: R(3.2, 4.5) });
        L.push({ t: 'crown', f: R(-.2, .35) * D, s: R(-.45, .45) * W, r: R(.35, .55) * m, h: R(.14, .24) });
        L.push({ t: 'runoff', side: hzS, h: R(.22, .34) });
        if (r() < .6) L.push({ t: 'falsefront', h: R(.18, .28) }); else L.push({ t: 'runoff', side: 0, h: R(.18, .26) }); // false front, or the back falls away
        L.push({ t: r() < .5 ? 'swale' : 'ridge', f0: R(-.6, -.1) * D, s0: -W * .9 * sg(), f1: R(.1, .6) * D, s1: W * .9, w: R(2.8, 4), h: R(.1, .16) });
      } else if (c === 'heron') {
        L.push({ t: 'set', g: R(.008, .014) });
        if (!(g.tiers && g.tiers.length)) L.push({ t: 'tier', f: R(-.15, .25) * D, k: R(-.25, .25), h: R(.28, .4) * (r() < .8 ? 1 : -1), soft: R(2.2, 3) });
        L.push({ t: r() < .5 ? 'bowl' : 'crown', f: R(-.45, -.1) * D * sg(), s: R(.3, .55) * W * hzS, r: R(.3, .45) * m, h: R(.12, .2) });
        if (r() < .55) L.push({ t: 'falsefront', h: R(.15, .24) });
        L.push({ t: 'ridge', f0: R(.2, .5) * D, s0: -W * .2 * sg(), f1: R(.55, .9) * D, s1: W * .7 * sg(), w: R(3, 4.2), h: R(.08, .14) });
      } else {
        L.push({ t: r() < .5 ? 'crown' : 'bowl', f: R(-.3, .3) * D, s: R(-.35, .35) * W, r: R(.45, .65) * m, h: R(.16, .28) });
        L.push({ t: r() < .5 ? 'swale' : 'ridge', f0: -D * .9, s0: R(-.6, .2) * W, f1: D * .9, s1: R(-.2, .6) * W, w: R(3, 4.5), h: R(.1, .18) });
        L.push({ t: 'crown', f: R(.3, .6) * D * sg(), s: R(.35, .6) * W * hzS, r: R(.25, .4) * m, h: R(.08, .15) });
        if (r() < .4) L.push({ t: 'runoff', side: -hzS, h: R(.15, .25) }); else if (r() < .5) L.push({ t: 'falsefront', h: R(.15, .22) });
      }
      return { list: L, ax, ay, D, W, hz: hzS }; })();
    const cAt = (x, y) => { const dx = x - g.x, dy = y - g.y, f = dx * CF.ax + dy * CF.ay, sd = dx * CF.ay - dy * CF.ax; let v = 0;
      for (const F of CF.list) { const t = F.t;
        if (t === 'crown' || t === 'bowl') v += (t === 'bowl' ? -F.h : F.h) * bump(Math.sqrt((f - F.f) ** 2 + (sd - F.s) ** 2), F.r);
        else if (t === 'ridge' || t === 'swale') v += (t === 'swale' ? -F.h : F.h) * bump(segDist(f, sd, [F.f0, F.s0], [F.f1, F.s1]), F.w);
        else if (t === 'tier') v += F.h * ss(-F.soft, F.soft, f - F.f + F.k * sd);
        else if (t === 'set') v += F.g * f;
        else if (t === 'falsefront') v -= F.h * (1 - ss(-.92 * CF.D, -.5 * CF.D, f));
        else if (t === 'runoff') { const q = F.side ? F.side * sd / CF.W : f / CF.D; v -= F.h * ss(.35, 1.05, q); }
        else if (t === 'rumple') v += F.h * ((vn2(x / F.l, y / F.l, S.sd_ + 301) - .5) * 1.4 + (vn2(x / (F.l * .5), y / (F.l * .5), S.sd_ + 302) - .5) * .6); }
      return v; };
    // v5e: hand-placed swales right across the green (green.swales: [{ f, w, h }]: f metres along the approach from the green's centre, half
    // width w, depth h). A Biarritz is one deep swale between a front and a back plateau. Hand placed like tiers, so the puttability scaling
    // of the generated contour leaves it at its full depth
    const swalesAt = (x, y) => { let v = 0; for (const W of g.swales || []) v -= W.h * bump((x - g.x) * CF.ax + (y - g.y) * CF.ay - W.f, W.w); return v; };
    let CK = null; const gz0 = (x, y) => { let v = base(g.x, g.y) + (g.up || 0) + g.tilt[0] * (x - g.x) + g.tilt[1] * (y - g.y);
      for (const T of g.tiers || []) v += T.h * ss(-Math.max(3, T.soft), Math.max(3, T.soft), (x - g.x) * T.d[0] + (y - g.y) * T.d[1] - T.at);
      for (const b of g.bumps || []) v += b[2] * bump(Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2), b[3]); return v + swalesAt(x, y); };
    const slopes = (k, only) => { const out = [], R0 = Math.max(g.rx, g.ry) + 1; for (let x = g.x - R0; x <= g.x + R0; x += 1) for (let y = g.y - R0; y <= g.y + R0; y += 1) { if (gE(x, y) > .9) continue;
        const z = (px, py) => (only ? 0 : gz0(px, py)) + k * cAt(px, py); out.push(Math.hypot((z(x + .5, y) - z(x - .5, y)), (z(x, y + .5) - z(x, y - .5)))); } return out.sort((a, b) => a - b); };
    const cInit = () => { CK = 0; if (!CF.list.length) return; for (let k = 1.3; k >= .15; k -= .05) { const sl = slopes(k, 1), sa = slopes(k), q = (A, p) => A[Math.min(A.length - 1, Math.floor(A.length * p))]; if (q(sl, .75) <= .02 && q(sl, .95) <= .045 && q(sa, .5) <= .025) { CK = k; return; } } CK = .15; };
    // v5d: named pin positions on reasonably flat cup areas: front, middle, back and one tucked toward the nearest hazard. Each is the flattest spot
    // (worst slope within 1.5 m, aiming at or under 2.5 %) near its target, at least 3 m inside the green edge and 5 m from the other pins.
    let PINS = null; H.setPins = P => { if (!PINS && Array.isArray(P)) PINS = P; return PINS; }; // set by golf-v3/hole-worker.js (the same search)
    H.pinList = () => { if (PINS) return PINS; if (CK == null) cInit(); const out = [], R0 = Math.max(g.rx, g.ry), cand = [];
      const gr = (x, y) => Math.max(Math.hypot(gzF(x + .25, y) - gzF(x - .25, y), gzF(x, y + .25) - gzF(x, y - .25)) / .5, H.grad ? Math.hypot(...H.grad(x, y)) : 0, H.surf && H.surf(x, y) !== 'green' ? 1 : 0); /* the finished surface too, so a bunker lip or bank cutting into the green rules a spot out */
      for (let x = g.x - R0; x <= g.x + R0; x += .5) for (let y = g.y - R0; y <= g.y + R0; y += .5) { if (gE(x, y) > .8) continue; let inn = true; for (let q = 0; q < 8 && inn; q++) if (gE(x + 3 * mcos(q * .7854), y + 3 * msin(q * .7854)) >= 1) inn = false; if (!inn) continue;
        let m = gr(x, y); for (let q = 0; q < 8; q++) m = Math.max(m, gr(x + 1.5 * mcos(q * .7854), y + 1.5 * msin(q * .7854))); const dx = x - g.x, dy = y - g.y; cand.push({ x, y, m, f: dx * CF.ax + dy * CF.ay, s: dx * CF.ay - dy * CF.ax }); }
      const T = [['F', 'Front pin', -.5 * CF.D, 0], ['M', 'Middle pin', 0, 0], ['B', 'Back pin', .5 * CF.D, 0], ['T', CF.hz > 0 ? 'Tucked right' : 'Tucked left', .15 * CF.D, .62 * CF.W * CF.hz]];
      for (const [k, name, tf, ts] of T) { let best = null, bs = 1e9; for (const c of cand) { if (out.some(o => Math.hypot(o.c[0] - c.x, o.c[1] - c.y) < 5)) continue; const sc = Math.hypot(c.f - tf, c.s - ts) + 400 * Math.max(0, c.m - .018) + 4000 * Math.max(0, c.m - .025); if (sc < bs) { bs = sc; best = c; } }
        if (best) out.push({ k, name, c: [Math.round(best.x * 2) / 2, Math.round(best.y * 2) / 2], slope: Math.round(best.m * 1000) / 1000 }); }
      return PINS = out; };
    H.contour = () => { if (CK == null) cInit(); return { k: CK, ...CF }; };
    H.contourK = k => { if (CK == null && typeof k === 'number') CK = k; return CK; }; // set by golf-v3/hole-worker.js (the same cInit, off the main thread); null while unknown
    const gzF = (x, y) => { if (CK == null) cInit(); let v = base(g.x, g.y) + (g.up || 0) + g.tilt[0] * (x - g.x) + g.tilt[1] * (y - g.y) + (CK ? CK * cAt(x, y) : 0);
      for (const T of g.tiers || []) v += T.h * ss(-Math.max(3, T.soft), Math.max(3, T.soft), (x - g.x) * T.d[0] + (y - g.y) * T.d[1] - T.at); // a tier: a step across a line
      for (const b of g.bumps || []) v += b[2] * bump(Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2), b[3]); return v + swalesAt(x, y); };
    const RF = 2.5, PR = 7, PR2 = 26, PHW = (PR2 - PR) / 2;
    let pinG = null, pinF = 1, pinI = false, pinZ = 0; const pinInit = () => { pinI = true; const c = S.cup, G = [(gzF(c[0] + 1, c[1]) - gzF(c[0] - 1, c[1])) / 2, (gzF(c[0], c[1] + 1) - gzF(c[0], c[1] - 1)) / 2]; let m = 0; for (let rr = 0; rr <= 3; rr += .75) for (let q = 0; q < 8; q++) { const px = c[0] + rr * mcos(q * .7854), py = c[1] + rr * msin(q * .7854), gx = (gzF(px + .25, py) - gzF(px - .25, py)) * 2, gy = (gzF(px, py + .25) - gzF(px, py - .25)) * 2; m = Math.max(m, Math.sqrt(gx * gx + gy * gy)); } pinZ = gzF(c[0], c[1]); if (m > .025) { pinG = G; pinF = .025 / m; } };
    const pinH = r => { const f = pinF, W = PR - RF, a = (1 - f) * (2 * RF + W) / (PR2 - PR), m = PR + PHW; if (r <= RF) return f * r; if (r <= PR) { const q = (r - RF) / W; return f * r + (1 - f) * W * (q * q * q - q * q * q * q / 2); }
      let h = f * r + (1 - f) * (W / 2 + r - PR); if (r <= m) h += a * (r - PR) * (r - PR) / (2 * PHW); else if (r <= PR2) h += a * PHW / 2 + a * ((r - m) - (r - m) * (r - m) / (2 * PHW)); else h += a * PHW; return h; };
    function liftAt(L, x, y) {
      if (L.type === 'plane') return L.gx * (x - (L.x || 0)) + L.gy * (y - (L.y || 0));
      if (L.type === 'mound') return L.h * bump(Math.sqrt((x - L.x) ** 2 + (y - L.y) ** 2), L.r);
      if (L.type === 'plateau') { const d = inside(L, x, y); return L.h * (1 - ss(1, 1 + (L.edge || .5), d)); }
      if (L.type === 'ridge') return L.h * bump(L.top ? Math.max(0, polyDist(L.pts, x, y) - L.top / 2) : polyDist(L.pts, x, y), L.w); // v9 top: a flat top top metres wide (an esker)
      if (L.type === 'swale') return -L.h * bump(polyDist(L.pts, x, y), L.w);
      // v6 relief (Arvenwald): big elevation in the same polynomial maths. None of these is on the first 27 holes, so their ground is unchanged.
      // profile: the hole's long section, heights z at stations s along a direction d (default down the hole), smooth between (flat at each station)
      if (L.type === 'profile') { const d = L.d || [0, 1], s = (x - (L.x || 0)) * d[0] + (y - (L.y || 0)) * d[1], P = L.pts; if (s <= P[0][0]) return P[0][1];
        for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const t = (s - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), k = L.k == null ? 1 : L.k; return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (t * (1 - k) + t * t * (3 - 2 * t) * k); }
        return P[P.length - 1][1]; }
      // step: a rise of h across a line over 2 w metres, the high side on the left of the line's direction (a terrace edge, a shelf or a cliff)
      if (L.type === 'step') { const q = pnear(L.pts, x, y); let v = L.h * ss(-L.w, L.w, q[0] * q[2]);
        if (L.fade) { const P = L.pts, n = P.length, b0 = ((P[0][0] - x) * (P[1][0] - P[0][0]) + (P[0][1] - y) * (P[1][1] - P[0][1])) / Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),   // fade: the step dies out over fade metres past its two ends
            b1 = ((x - P[n - 1][0]) * (P[n - 1][0] - P[n - 2][0]) + (y - P[n - 1][1]) * (P[n - 1][1] - P[n - 2][1])) / Math.hypot(P[n - 1][0] - P[n - 2][0], P[n - 1][1] - P[n - 2][1]);
          v *= (1 - ss(0, L.fade, b0)) * (1 - ss(0, L.fade, b1)); }
        return v; }
      // gorge: a flat floor (half width floor) h deep and walls over wall metres either side of a path
      // v9 jag: the line wanders by up to jag metres of noise along its length (a ravine), so the rims are not straight
      if (L.type === 'gorge') { if (!L.jag) return -L.h * (1 - ss(L.floor, L.floor + L.wall, polyDist(L.pts, x, y)));
        const q = pnear(L.pts, x, y), sd = q[0] * q[2] + L.jag * fb2(q[1] / 30, 3.5, S.sd_ + 521) * 1.6; return -L.h * (1 - ss(L.floor, L.floor + L.wall, Math.abs(sd))); }
      // ring: a bank round a point (the rim of a punchbowl)
      if (L.type === 'ring') return L.h * bump(Math.sqrt((x - L.x) ** 2 + (y - L.y) ** 2) - L.r, L.w);
      // v8 links relief (Saltmarsh v2, 2026-11-13). No older hole uses these types, so their ground is unchanged.
      // rumple: links humps and hollows, h metres of value noise at a wavelength of l metres, over the whole hole or inside a region
      // (an ellipse {x,y,rx,ry,a} or a path {pts,w}) that fades out over edge (a share of its size)
      if (L.type === 'rumple') { const m = L.rx || L.pts ? 1 - ss(1, 1 + (L.edge || .4), inside(L, x, y)) : 1; if (!m) return 0; const sd = S.sd_ + 503 + (L.k || 0) * 7;
        return m * L.h * ((vn2(x / L.l, y / L.l, sd) - .5) * 1.5 + (vn2(x / (L.l * .43) + 7.3, y / (L.l * .43) + 2.1, sd + 1) - .5) * .6); }
      // cliff: the land falls h metres past a ragged line (the high side on the left of its direction, as step) over a face 2 w metres wide,
      // with a turf lip of lip metres on the top edge and the line pushed in and out by up to jag metres of noise along its length
      if (L.type === 'cliff') { const q = pnear(L.pts, x, y), sd = q[0] * q[2] + (L.jag ? L.jag * fb2(q[1] / 26, .5, S.sd_ + 511) * 1.6 : 0);
        return fadeEnds(L, x, y, -L.h * (1 - ss(-L.w, L.w, sd)) + (L.lip || 0) * bump(sd - L.w - 1.5, 3)); }
      // crest: a cross ridge h high along a line, its face on the near side (the right of the line's direction) wf metres wide and its back
      // wb metres wide (a sharp face and a long back hide what is past it). jag: the line wanders by up to jag metres; hv: its height by up to that share
      if (L.type === 'crest') { const q = pnear(L.pts, x, y), sd = q[0] * q[2] + (L.jag ? L.jag * fb2(q[1] / 26, 1.5, S.sd_ + 513) * 1.6 : 0), hh = L.h * (1 + (L.hv || 0) * fb2(q[1] / 34, 2.5, S.sd_ + 514) * 1.6);
        return fadeEnds(L, x, y, hh * bump(sd, sd > 0 ? L.wb : L.wf)); }
      // tiers: raised beaches up a direction d from (x, y): each step [s, h, w] rises h metres over 2 w metres, centred s metres along d; jag: each bank wanders by up to jag metres
      if (L.type === 'tiers') { const d = L.d || [0, 1], s = (x - (L.x || 0)) * d[0] + (y - (L.y || 0)) * d[1], c = (y - (L.y || 0)) * d[0] - (x - (L.x || 0)) * d[1]; let v = 0;
        L.steps.forEach((T, i) => { const j = L.jag ? L.jag * fb2(c / 30, i * 3.7, S.sd_ + 515) * 1.6 : 0; v += T[1] * ss(T[0] - T[2], T[0] + T[2], s - j); }); return v; }
      // bowl: a punchbowl h deep with a flat floor out to floor x r metres, its banks rising to r, and a rim of rim metres (rw wide) round it; jag: the outline swells and pinches by up to that share
      if (L.type === 'bowl') { let d = Math.sqrt((x - L.x) ** 2 + (y - L.y) ** 2); if (L.jag && d > 1e-6) d /= Math.max(.5, 1 + L.jag * fb2((x - L.x) / d * 1.15 + 20, (y - L.y) / d * 1.15 + 20, S.sd_ + 517) * 1.7); return -L.h * (1 - ss(L.r * (L.floor || .5), L.r, d)) + (L.rim || 0) * bump(d - L.r, L.rw || 8); }
      // v9 parkland, heath and alpine relief (Longwater, Heron Pines and Arvenwald v2, 2026-11-13). No older hole uses these types.
      // quarry: a pit h deep inside an ellipse {x,y,rx,ry,a}. Its side toward d (a unit direction, the far side) is a sheer face wall metres
      // wide; the near side is a slope of slope metres; the sides blend between the two
      if (L.type === 'quarry') { const e = ell(L, x, y); if (e >= 1) return 0; const r = Math.sqrt((x - L.x) ** 2 + (y - L.y) ** 2) || 1e-6, d = L.d || [0, 1], k = ss(-.35, .35, ((x - L.x) * d[0] + (y - L.y) * d[1]) / r);
        return -L.h * ss(0, L.slope + (L.wall - L.slope) * k, (1 - e) * Math.min(L.rx, L.ry)); }
      // haha: a sunken ditch along a line, h deep with a floor floor metres wide: a grass slope of slope metres on the near side and a wall of
      // wall metres on the far side (the right of the line's direction: draw it from right to left as seen from the tee). Hidden until the edge
      if (L.type === 'haha') { const q = pnear(L.pts, x, y), sd = -q[0] * q[2], f = (L.floor || 2) / 2; // sd > 0: the far side
        return fadeEnds(L, x, y, sd > 0 ? -L.h * (1 - ss(f, f + L.wall, sd)) : -L.h * (1 - ss(f, f + L.slope, -sd))); }
      // cant: a cross slope g (rise per metre, + = the ground falls to the right of the line's direction) inside a corridor along a line, w metres
      // each side and level at its centre line, so the slope stays across the line where the line bends. It fades past the ends over fade metres
      if (L.type === 'cant') { const q = pnear(L.pts, x, y), sd = -q[0] * q[2], c = L.w * (sd / L.w - ((sd / L.w) ** 3) / 3) * (Math.abs(sd) < L.w ? 1 : 0) + (Math.abs(sd) >= L.w ? Math.sign(sd) * L.w * 2 / 3 : 0);
        return fadeEnds(L, x, y, -L.g * c); }
      // fan: an alluvial fan. Inside the angle of half width cw (its cosine) round the axis d from the apex (x, y), the height falls from h at
      // the apex to 0 at r metres out, so the ground tilts away from the apex; the edges of the angle blend out
      if (L.type === 'fan') { const dx = x - L.x, dy = y - L.y, r = Math.sqrt(dx * dx + dy * dy); if (r >= L.r) return 0; const m = r < 1e-6 ? 1 : ss(L.cw - .2, L.cw + .05, (dx * L.d[0] + dy * L.d[1]) / r);
        return L.h * m * (1 - r / L.r); }
      // knoll: a dome h high with a flat top r metres round (x, y): a ramp of front metres toward -d (the tee side), sides of side metres and a
      // face of back metres toward d (a cliff behind)
      if (L.type === 'knoll') { const dx = x - L.x, dy = y - L.y, r = Math.sqrt(dx * dx + dy * dy), d = L.d || [0, 1], c = r < 1e-6 ? 0 : (dx * d[0] + dy * d[1]) / r, W = L.side + ((c >= 0 ? L.back : L.front) - L.side) * c * c;
        return L.h * (1 - ss(L.r, L.r + W, r)); }
      return 0; }
    // fade: a line feature dies out over fade metres past its two ends (step, cliff, crest)
    function fadeEnds(L, x, y, v) { if (!L.fade) return v; const P = L.pts, n = P.length, b0 = ((P[0][0] - x) * (P[1][0] - P[0][0]) + (P[0][1] - y) * (P[1][1] - P[0][1])) / Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),
        b1 = ((x - P[n - 1][0]) * (P[n - 1][0] - P[n - 2][0]) + (y - P[n - 1][1]) * (P[n - 1][1] - P[n - 2][1])) / Math.hypot(P[n - 1][0] - P[n - 2][0], P[n - 1][1] - P[n - 2][1]);
      return v * (1 - ss(0, L.fade, b0)) * (1 - ss(0, L.fade, b1)); }
    // v6 relief: shelves flatten the ground to a set height inside an ellipse (a landing terrace, a green shelf) after the features above;
    // walls lift the land outside the bounds into mountain sides (seen from the course, never played: the ball is out of bounds there)
    const shelves = (S.lift || []).filter(L => L.type === 'shelf'), walls = (S.lift || []).find(L => L.type === 'walls');
    const wallAt = (x, y) => { const [X0, X1, Y0, Y1] = S.bounds, o = Math.max(X0 - x, x - X1, Y0 - y, y - Y1); if (o <= 0) return 0; const n = vn2(x / 140, y / 140, S.sd_ + 401) * .7 + vn2(x / 55, y / 55, S.sd_ + 402) * .3;
      return walls.h * ss(0, walls.r, o) * (.55 + .9 * n); };
    const base = (x, y) => { let z = (S.roll || 1) * (msin(x / 23 + .4) * mcos(y / 41) + .6 * msin((x + y) / 57) + .35 * mcos(x / 11 - y / 17)) * .7;
      const d = fwD(x, y); if (d > 10) z += Math.min(S.bank == null ? 4 : S.bank, (d - 10) * (d - 10) * .004); // the ground rises a little away from play
      for (const L of S.lift || []) z += liftAt(L, x, y);
      for (const L of shelves) z += (L.z - z) * (1 - ss(1, 1 + (L.edge || .4), inside(L, x, y)));
      if (walls) z += wallAt(x, y);
      if (S.mounds !== 0) z += (S.mounds || .9) * ss(8, 22, d) * ((vn2(x / 19, y / 19, S.sd_ + 71) - .5) * 1.4 + (vn2(x / 8, y / 8, S.sd_ + 72) - .5) * .5);   // v3q: gentle mounding in the rough, none on the playing lines
      return z; };
    // ---------- v7 bunkers (2026-11-10): shaped like golf bunkers, not craters ----------
    // Before v7 every bunker was the same carve in the shape's own scale: sand 0.6 m and pots 1.3 m deep, over the outer 30 % and 10 % of the
    // radius, with a thin ring lip: walls of 50 to 80 degrees, so pots read as vertical craters (Nelson's playtest). Now each bunker is built in
    // metres from its outline (t = metres inside the line, along the ray from its centre), with the side toward the green told apart:
    //  - sand bunker: a flat sand floor 0.45 m down; the face eases in over 2.2 m on the entry side and climbs over 1.4 m on the green side
    //    (a flashed sand face), at most 35 degrees; a raised grass lip 0.3 m high just outside on the green side; on the entry side a shallow
    //    grass dish (12 cm) that slopes down to the sand
    //  - pot on the links (Saltmarsh), the shape of a real links pot: a sloped grass approach on the fairway side (35 cm down over 3.4 m), a flat
    //    sand floor, and a steep revetted face only toward the green, under a 35 cm lip: about 0.95 m from the lip to the floor. No wall all round
    //  - pot on the other courses: the same shape, gentler (a 15 cm approach, 0.55 m of sand, a 28 cm lip toward the green)
    // No face is vertical: the steepest, a links pot's face toward the green, is about 55 degrees. The lip and the dish never touch the green or fringe (their surface stays the green's own). H.carveAt
    // reports the sand carve and the lip; the 'labels match the hollow' rule (v5e) uses it, so a ball on a sand face is in the bunker
    const BK = S.layers.map((L, k) => { if (L.s !== 'pot' && L.s !== 'bunker') return null; const P2 = L.pts || [[L.x, L.y]], cx = P2.reduce((a, q) => a + q[0], 0) / P2.length, cy = P2.reduce((a, q) => a + q[1], 0) / P2.length;
      const links = S.course === 'saltmarsh', pot = L.s === 'pot', rmin = L.pts ? L.w / 2 : Math.min(L.rx, L.ry), gl = Math.hypot(g.x - cx, g.y - cy) || 1;
      const P = pot ? (links ? { D: .6, Wg: .95, We: 1.6, lip: .35, ring: 0, dish: .35, dw: 3.4 } : { D: .55, Wg: 1, We: 1.5, lip: .28, ring: 0, dish: .15, dw: 2.6 }) : { D: .45, Wg: 1.4, We: 2.2, lip: .3, ring: 0, dish: .12, dw: 2.4 };
      const Wg = Math.min(P.Wg, .45 * rmin), We = Math.min(P.We, .6 * rmin), cap = pot ? (links ? .7 : .6) : .45, D = Math.min(P.D, cap * Math.min(Wg, We));   // the steepest sand face: 1.5 D / W
      const pad = L.pts ? (L.w || 0) + 4 : Math.max(L.rx, L.ry) * 1.6 + 4;
      return { L, k, cx, cy, ux: (g.x - cx) / gl, uy: (g.y - cy) / gl, D, Wg, We, P, x0: Math.min(...P2.map(q => q[0])) - pad, x1: Math.max(...P2.map(q => q[0])) + pad, y0: Math.min(...P2.map(q => q[1])) - pad, y1: Math.max(...P2.map(q => q[1])) + pad }; }).filter(Boolean);
    const bunkerAt = (x, y) => { let d = 0, s = null, lip = 0, ls = null, dish = 0; if (!BK.length) return { d, s, lip, ls, dish };
      for (const b of BK) { if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue; const L = b.L, e = insO(S, L, b.k, x, y), dx = x - b.cx, dy = y - b.cy, r = Math.sqrt(dx * dx + dy * dy);
        const R = L.pts ? L.w / 2 + 1 : (e > .05 ? r / e : Math.min(L.rx, L.ry)), t = (1 - e) * R, gs = r > 1e-6 ? ss(-.2, .7, (dx * b.ux + dy * b.uy) / r) : .5, P = b.P;
        const W = b.We + (b.Wg - b.We) * gs, q = t > 0 ? b.D * ss(0, W, t) : 0;
        const l = P.ring ? P.lip * (P.ring + (1 - P.ring) * gs) * bump(t + .9, .9) : P.lip * gs * bump(t + 1.5, 1.5) /* the lip stands just outside the line */, di = P.dish * (1 - gs) * ss(-P.dw, 0, t);
        if (q > d) { d = q; s = L.s; } if (l > lip) { lip = l; ls = L.s; } if (di > dish) dish = di; }
      if (lip || dish) { const k = ss(g.fringe || 1.16, (g.fringe || 1.16) + .35, gE(x, y)); lip *= k; dish *= k; } // never on the green or fringe
      return { d, s, lip, ls, dish }; };
    function hExact(x, y) {
      let z = base(x, y);
      const eg = gE(x, y), gz = base(g.x, g.y) + (g.up || 0);
      let gzh = gzF(x, y);
      if (!pinI) pinInit(); if (pinG) { const dx = x - S.cup[0], dy = y - S.cup[1], r = Math.sqrt(dx * dx + dy * dy), dev = gzh - pinZ; if (r < PR2) gzh = pinZ + dev * (r > 1e-6 ? pinH(r) / r : pinF); }
      z = z + (gzh - z) * (1 - ss(1.05, 1.8, eg));
      const tz = base(S.tee[0], S.tee[1]) + .5, tx = Math.abs(x - S.tee[0]) - 6, ty = Math.abs(y - S.tee[1]) - 9;
      z += (tz - z) * (1 - ss(0, 5, Math.max(tx, ty)));
      { const b = bunkerAt(x, y); z += b.lip - b.d - b.dish; } // v7 bunkers (above)
      S.layers.forEach((L, k) => {
        // v9 bulkhead (water bulk: wall metres, with a set level): a sleeper or stone wall at the water's edge. The bank keeps its height to the
        // drawn waterline, then falls in a wall to the water (level) and a bed 1 m down: a short ball hits the face and goes in (Longwater 6, 7)
        // An island with bulk (and a water layer with a set level round it) gets the wall on the island's edge only (Longwater 6)
        let bw = L.s === 'water' && L.bulk; if (L.s === 'water' && !bw && islB && typeof L.level === 'number') { const e0 = insO(S, L, k, x, y, WPAD); if (e0 < 1.6 && 2.1 - isl(x, y) * 1.1 >= e0) bw = islB.bulk; }
        if (bw) { const e = wE(L, k, x, y, WPAD); if (e < .7) z = Math.min(z, L.level - 1 - (L.poly ? Math.min(9, (.7 - e) * (L.sc || 24) * .25) : 0)); /* v11: the open sea shelves off below the far backdrop */ else if (e < 1.6) {
          const ge = Math.hypot(wE(L, k, x + .25, y, WPAD) - wE(L, k, x - .25, y, WPAD), wE(L, k, x, y + .25, WPAD) - wE(L, k, x, y - .25, WPAD)) / .5, m = (e - 1) / Math.max(ge, 1e-4);
          z = m <= 0 ? Math.min(z, L.level - ss(0, .8, -m)) : L.level + (z - L.level) * ss(0, bw, m); } return; }
        if (L.s === 'water') { const e = wE(L, k, x, y), lv = L.level == null ? base(L.x || L.pts[0][0], L.y || L.pts[0][1]) - .6 : L.level === 'bed' ? base(x, y) - .6 : L.level; /* v6: 'bed' = a creek that runs down its own bed */ z = Math.min(z, z + (lv - 1 - z) * (1 - ss(.92, 1.25, e))); } });
      return z; }
    // lazy height grid: exact values at nodes (1 m; 0.25 m on and around the green), bilinear between (the same in every engine)
    const [X0, X1, Y0, Y1] = S.bounds, P = 160, gx0 = X0 - P, gy0 = Y0 - P, gw = Math.ceil(X1 - X0 + 2 * P) + 2, gh = Math.ceil(Y1 - Y0 + 2 * P) + 2;
    const HG = new Float64Array(gw * gh).fill(NaN), GR = Math.max(g.rx, g.ry) * 2.2, fx0 = g.x - GR, fy0 = g.y - GR, fn = Math.ceil(GR * 2 * 4) + 2, FG = new Float64Array(fn * fn).fill(NaN);
    const nodeC = (i, j) => { if (i < 0 || j < 0 || i >= gw || j >= gh) return hExact(gx0 + i, gy0 + j); const k = j * gw + i; let v = HG[k]; if (v !== v) v = HG[k] = hExact(gx0 + i, gy0 + j); return v; };
    const nodeF = (i, j) => { const k = j * fn + i; let v = FG[k]; if (v !== v) v = FG[k] = hExact(fx0 + i / 4, fy0 + j / 4); return v; };
    // v7: every bunker and pot has the 0.25 m grid too (on the green grid's own lattice, from fx0, fy0), over its sand, face, lip and dish, so
    // a ball meets the shaped face and the drawn bunker (world.js, at the same nodes) sits on H.h. On the 1 m grid a 0.45 m hollow lost its shape
    const FB = BK.map(b => { const i0 = Math.floor((b.x0 - fx0) * 4), j0 = Math.floor((b.y0 - fy0) * 4), nx = Math.ceil((b.x1 - fx0) * 4) - i0 + 2, ny = Math.ceil((b.y1 - fy0) * 4) - j0 + 2, A = new Float64Array(nx * ny).fill(NaN);
      return { i0, j0, nx, ny, x0: fx0 + i0 / 4 + .5, y0: fy0 + j0 / 4 + .5, x1: fx0 + (i0 + nx - 1) / 4 - .5, y1: fy0 + (j0 + ny - 1) / 4 - .5,
        node: (i, j) => { const k = (j - j0) * nx + (i - i0); let v = A[k]; if (v !== v) v = A[k] = hExact(fx0 + i / 4, fy0 + j / 4); return v; } }; });
    const inGF = (x, y) => x > fx0 + .5 && y > fy0 + .5 && x < fx0 + GR * 2 - .5 && y < fy0 + GR * 2 - .5, boxAt = (x, y) => { for (const B of FB) if (x > B.x0 && y > B.y0 && x < B.x1 && y < B.y1) return B; return null; };
    function hb(x, y) { let fx, fy, N, s, B;
      if (inGF(x, y)) { fx = (x - fx0) * 4; fy = (y - fy0) * 4; N = nodeF; } else if ((B = boxAt(x, y))) { fx = (x - fx0) * 4; fy = (y - fy0) * 4; N = B.node; } else { fx = x - gx0; fy = y - gy0; N = nodeC; }
      const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = N(i, j), b = N(i + 1, j), c = N(i, j + 1), d = N(i + 1, j + 1);
      s = N === nodeC ? 1 : 4; return { z: a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v, gx: ((b - a) + (a - b - c + d) * v) * s, gy: ((c - a) + (a - b - c + d) * u) * s }; }
    H.hGrid = { x0: fx0, y0: fy0, step: .25 }; // read only: world.js lays the drawn green and bunkers on these nodes, so they match H.h
    // the nodes hb reads for a point (the 0.25 m grid on and around the green and every bunker, else the 1 m grid), as course points
    const inFine = (x, y) => inGF(x, y) || !!boxAt(x, y); // the green's grid or a bunker's (v7), both on one 0.25 m lattice
    const nodesIn = (x, y, st, ox, oy) => { const i = Math.floor((x - ox) / st), j = Math.floor((y - oy) / st);
      return [[ox + i * st, oy + j * st], [ox + (i + 1) * st, oy + j * st], [ox + i * st, oy + (j + 1) * st], [ox + (i + 1) * st, oy + (j + 1) * st]]; };
    H.nodesAt = (x, y) => (inFine(x, y) ? nodesIn(x, y, .25, fx0, fy0) : nodesIn(x, y, 1, gx0, gy0));
    // swing-engine-perf: H.h without the object hb returns (the flight reads it 2-3 times a 5 ms step), and a one-entry memo (the step reads
    // the same point again). The same nodes and the same sum in the same order as hb, so the same number to the last bit
    let mX = NaN, mY = NaN, mZ = 0;
    function hz(x, y) { if (x === mX && y === mY) return mZ; let fx, fy, N, B;
      if (inGF(x, y)) { fx = (x - fx0) * 4; fy = (y - fy0) * 4; N = nodeF; } else if ((B = boxAt(x, y))) { fx = (x - fx0) * 4; fy = (y - fy0) * 4; N = B.node; } else { fx = x - gx0; fy = y - gy0; N = nodeC; }
      const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = N(i, j), b = N(i + 1, j), c = N(i, j + 1), d = N(i + 1, j + 1);
      mX = x; mY = y; return (mZ = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v); }
    H.h = hz; H.grad = (x, y) => { const r = hb(x, y); return [r.gx, r.gy]; };
    H.normal = (x, y) => { const r = hb(x, y), l = Math.sqrt(r.gx * r.gx + r.gy * r.gy + 1); return [-r.gx / l, -r.gy / l, 1 / l]; };
    H.hExact = hExact;
    // ---------- surface ----------
    function surfExact(x, y) {
      if (!(x > X0 && x < X1 && y > Y0 && y < Y1)) return 'ob';
      for (const L of S.layers) if (L.s === 'ob' && inside(L, x, y) < 1) return 'ob';
      for (let k = 0; k < S.layers.length; k++) { const L = S.layers[k]; if (L.s === 'water' && wE(L, k, x, y, WPAD) < 1) return 'water'; } // the drawn water (world.js) runs 0.6 m past the shape: the hazard matches what you see
      for (let k = 0; k < S.layers.length; k++) { const L = S.layers[k]; if ((L.s === 'pot' || L.s === 'bunker') && insO(S, L, k, x, y) < .96) return L.s; }
      const eg = gE(x, y); if (eg < 1) return 'green'; if (eg < (g.fringe || 1.16)) return 'fringe';
      if (teeIn(x, y) < 1) return 'tee';
      for (let k = 0; k < S.layers.length; k++) { const L = S.layers[k]; if (!L.under && (L.s === 'path' || L.s === 'waste' || L.s === 'fescue' || L.s === 'semi' || L.s === 'rough') && insO(S, L, k, x, y) < 1) return L.s; }
      const d = fwD(x, y) + (2.4 * (vn2(x / 17, y / 17, S.sd_ + 90) - .5) + .9 * (vn2(x / 7.5, y / 7.5, S.sd_ + 91) - .5)); if (d < 0) return 'fairway'; if (d < semiW) return 'semi';
      // v9b under: 1 (the first cut round a v2 green): the layer only takes ground that would be rough, so the fairway runs up to the fringe.
      // Before, the ring cut a darker band of semi across the approach between the fairway and the fringe, which read as a lip (Nelson, 2026-11-13)
      for (let k = 0; k < S.layers.length; k++) { const L = S.layers[k]; if (L.under && insO(S, L, k, x, y) < 1) return L.s; }
      return S.fill || 'rough'; }
    // v5e: the labels and the hollow agree. A pot or bunker carves the ground a little past its label line (the carve fades out at 1.02 of
    // its size, the label stops at 0.96) and raises a lip ring round it (at 1.1), and H.h blends the height nodes around a point. So a
    // 0.5 m label cell is the hazard when any height node H.h reads inside it is carved more than 2 cm; a green or fringe cell is the
    // hazard on its lip too. A ball on a pit wall or a lip face is in the hazard, and every green or fringe cell reads the green's own
    // surface. H.carveAt gives the carve depth and the lip height at a point (test.js checks all 135 layouts)
    const HZ = BK, carveAt = bunkerAt; // v7: the same bunker model as the ground (holes.js bunkerAt)
    H.carveAt = (x, y) => { const c = carveAt(x, y); return { depth: c.d, lip: c.lip }; };
    const CARVE = .02, cellHazard = (cx, cy, onGreen) => { let s = null; const at = (x, y) => { const c = carveAt(x, y), w = c.d > CARVE ? c.s : onGreen && c.lip > CARVE ? c.ls : null; if (w && (!s || w === 'pot')) s = w; };
      const C4 = [[cx - .25, cy - .25], [cx + .249, cy - .25], [cx - .25, cy + .249], [cx + .249, cy + .249]], fine = C4.some(q => inFine(q[0], q[1]));
      for (const [px, py] of C4) { for (const n of nodesIn(px, py, 1, gx0, gy0)) at(n[0], n[1]); if (fine) for (const n of nodesIn(px, py, .25, fx0, fy0)) at(n[0], n[1]); } // both grids where they meet
      return s; };
    const SG = new Int8Array(gw * gh * 4).fill(-1), sw = gw * 2;
    H.surf = (x, y) => { const i = Math.floor((x - gx0) * 2), j = Math.floor((y - gy0) * 2); if (i < 0 || j < 0 || i >= sw || j >= gh * 2) return 'ob';
      const k = j * sw + i; let v = SG[k]; if (v < 0) { const cx = gx0 + (i + .5) / 2, cy = gy0 + (j + .5) / 2; let sf = surfExact(cx, cy);
        if (sf !== 'pot' && sf !== 'bunker' && sf !== 'water' && sf !== 'ob' && HZ.length) sf = cellHazard(cx, cy, sf === 'green' || sf === 'fringe') || sf; v = SG[k] = SID.indexOf(sf); } return SID[v]; };
    // v3q: the water shape for the renderer (world.js meshes exactly this, 0.6 m pad included) and the stream direction
    H.wE = (k, x, y) => wE(S.layers[k], k, x, y, WPAD);
    H.wFlow = (k, x, y) => { const L = S.layers[k]; if (!L.pts) return [0, 0]; let bd = 1e9, f = [0, 0]; for (let i = 1; i < L.pts.length; i++) { const a = L.pts[i - 1], b = L.pts[i], d = segDist(x, y, a, b); if (d < bd) { bd = d; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; f = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } } return f; };
    H.gE = gE;
    H.inBounds = (x, y) => x > X0 && x < X1 && y > Y0 && y < Y1;
    H.inCup = (x, y) => (x - S.cup[0]) ** 2 + (y - S.cup[1]) ** 2 < .054 * .054; // true-scale cup (sim.js RC)
    // ---------- trees from groves (seeded) and single trees; a 10 m bucket grid for the flight test ----------
    // v6 relief: no tree on a rock face (ground steeper than 80 %); the first 27 holes have no relief flag, so their trees are unchanged
    const rock = (x, y) => { if (!S.relief) return false; const gx = base(x + 1, y) - base(x - 1, y), gy = base(x, y + 1) - base(x, y - 1); return gx * gx + gy * gy > 2.56; };
    const r = rng(S.seed || 1), T = [];
    for (const gv of S.trees || []) {
      if (Array.isArray(gv)) { T.push(gv.slice()); continue; } // a single tree [x, y, r, h], v9: [x, y, r, h, species] (0 pine, 1 broadleaf, 2 birch)
      const n = gv.n, tall = gv.h || [10, 16], wide = gv.r || [1.8, 3];
      for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) { let x, y;
        if (gv.pts) { const k = Math.floor(r() * (gv.pts.length - 1)), t = r(), a = gv.pts[k], b = gv.pts[k + 1], off = (r() * 2 - 1) * gv.w / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          x = a[0] + (b[0] - a[0]) * t + (-(b[1] - a[1]) / L) * off; y = a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / L) * off; }
        else { x = gv.x0 + r() * (gv.x1 - gv.x0); y = gv.y0 + r() * (gv.y1 - gv.y0); }
        const s = surfExact(x, y); if (s === 'fairway' || s === 'green' || s === 'fringe' || s === 'tee' || s === 'water' || s === 'pot' || s === 'bunker' || s === 'path') continue;
        if (fwD(x, y) < (gv.clear == null ? 3 : gv.clear) || gE(x, y) < 1.7 || rock(x, y)) continue;
        T.push([x, y, wide[0] + r() * (wide[1] - wide[0]), tall[0] + r() * (tall[1] - tall[0])]); i++; } }
    // species (v3j): 0 pine (cone collider), 1 broadleaf, 2 birch (ellipsoid crowns). The mix follows the hole's look; a
    // position hash keeps it stable and leaves the grove RNG untouched. world.js draws each tree inside this collider.
    const MIX = { lakeside: [.25, .6, .15], gap: [.8, .1, .1], dunes: [.6, .4, 0], dogleg: [.2, .7, .1], narrows: [.5, .2, .3], ridge: [.6, .3, .1], longwater: [.2, .5, .3], creek: [.3, .5, .2], home: [.3, .6, .1] }[S.id] || (S.course === 'alpine' ? [.78, .04, .18] : [.3, .6, .1]); // v6: Arvenwald is spruce and larch (cones) with a few birch
    for (const t of T) if (t[4] == null) { let q = Math.sin(t[0] * 12.9898 + t[1] * 78.233 + (S.seed || 1) * 3.7) * 43758.5453; q = (q - Math.floor(q)) * (MIX[0] + MIX[1] + MIX[2]); t[4] = q < MIX[0] ? 0 : q < MIX[0] + MIX[1] ? 1 : 2;
      if (t[4] === 1 && t[2] < 3.5) { t[2] *= 1.7; t[3] *= .82; } else if (t[4] === 2 && t[2] < 3.5) t[2] *= 1.15; }   // grove broadleaves: real crown width
    // clumps (v3k): trees gather into irregular groves instead of an even spread. A low-frequency field thins the gaps;
    // each kept tree gets 1-3 overlapping neighbours of mixed size (mostly its own species) and small understory saplings on
    // the side facing play. Every added plant is a full sim tree (cone or ellipsoid collider), so what is drawn is what is hit.
    { const cr = rng((S.seed || 1) * 31 + 7), sd = S.seed || 1, base = T.splice(0), fixed = new Set((S.trees || []).filter(gv => Array.isArray(gv)).map(gv => gv[0] + ',' + gv[1]));
      const ok = (x, y, cl) => { const s = surfExact(x, y); if (s === 'fairway' || s === 'green' || s === 'fringe' || s === 'tee' || s === 'water' || s === 'pot' || s === 'bunker' || s === 'path') return false; return fwD(x, y) >= cl && gE(x, y) >= 1.7 && !rock(x, y); };
      const pick = () => { const q = cr() * (MIX[0] + MIX[1] + MIX[2]); return q < MIX[0] ? 0 : q < MIX[0] + MIX[1] ? 1 : 2; };
      base.forEach((t, ci) => { const nz = Math.sin(t[0] * .043 + sd * 1.3) * Math.cos(t[1] * .037 - sd * .7) + .35 * Math.sin((t[0] + t[1]) * .11 + sd);
        if (nz < -.3 && !fixed.has(t[0] + ',' + t[1])) return; t[6] = ci; T.push(t); if (fixed.has(t[0] + ',' + t[1])) return;
        const ns = nz > .45 ? 2 : nz > -.05 ? 1 : 0;
        for (let k = 0; k < ns; k++) { const r2 = t[2] * (.5 + cr() * .4), h2 = t[3] * (.55 + cr() * .35), a = cr() * 6.283, d = (t[2] + r2) * (.5 + cr() * .3), x = t[0] + Math.cos(a) * d, y = t[1] + Math.sin(a) * d;
          if (!ok(x, y, 3)) continue; const sp = cr() < .7 ? t[4] : pick(); T.push([x, y, sp === 1 && r2 < 2 ? r2 * 1.3 : r2, h2, sp, 0, ci]); }
        // understory toward play: the direction where the fairway is nearest
        let bx = 0, by = 0, bd = 1e9; for (let q = 0; q < 8; q++) { const a = q * .785, dd = fwD(t[0] + Math.cos(a) * 6, t[1] + Math.sin(a) * 6); if (dd < bd) { bd = dd; bx = Math.cos(a); by = Math.sin(a); } }
        const nu = cr() < .35 ? 1 : 0;
        for (let k = 0; k < nu; k++) { const a = Math.atan2(by, bx) + (cr() - .5) * 1.6, d = t[2] * (.9 + cr() * .5) + .6, x = t[0] + Math.cos(a) * d, y = t[1] + Math.sin(a) * d;
          if (ok(x, y, 2.5)) T.push([x, y, 1.1 + cr() * .6, 2.4 + cr() * 1.4, cr() < .8 ? 1 : 2, 1, ci]); } }); }
    H.trees = T; const TB = new Map(), key = (i, j) => i * 100003 + j;
    for (const t of T) for (let i = Math.floor((t[0] - t[2]) / 10); i <= Math.floor((t[0] + t[2]) / 10); i++) for (let j = Math.floor((t[1] - t[2]) / 10); j <= Math.floor((t[1] + t[2]) / 10); j++) { const k = key(i, j); if (!TB.has(k)) TB.set(k, []); TB.get(k).push(t); }
    const NONE = []; H.treesNear = (x, y) => TB.get(key(Math.floor(x / 10), Math.floor(y / 10))) || NONE;
    // lay-up help: a point down the fairway about d metres from p (the default aim when the pin is out of reach)
    H.alongFairway = (p, d) => { let best = null, bd = 1e9;
      for (const f of FW) { const Q = f.pts; for (let i = 1; i < Q.length; i++) for (let t = 0; t <= 1; t += .02) { const q = [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * t, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t];
        const e = Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - d) + (q[1] < p[1] + 5 ? 999 : 0); if (e < bd) { bd = e; best = q; } } } return best; };
    H.length = Math.round(S.fair.length ? lenAlong(S) : Math.hypot(S.cup[0] - S.tee[0], S.cup[1] - S.tee[1]));
    return H; }
  // playing length: tee → along the main fairway line → cup
  function lenAlong(S) { const P = [S.tee, ...S.fair[0].pts.filter(p => p[1] > S.tee[1] + 20 && p[1] < S.cup[1] - 20), S.cup]; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }

  // ================== the pool: 3 par 3, 3 par 4, 3 par 5 ==================
  // v9 a row of trees (an avenue): single broadleaf trees every step metres along a path
  const rowT = (P, step, r, h) => { const out = []; let carry = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = carry; t <= L; t += step) out.push([Math.round((a[0] + (b[0] - a[0]) * t / L) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * t / L) * 10) / 10, r, h, 1]); carry = (carry - L) % step; if (carry < 0) carry += step; } return out; };
  const SPECS = [
  // ================== v9: Longwater v2 (2026-11-13). Nine new parkland holes with new ids (lwNv2), so new boards and new Daily picks ==================
  // The first nine holes (lakeside to home, course 'scout') stay for the replays of their days with 'retired'. An old estate park in autumn:
  // soft smooth ground and up to 14 m of relief; the strategy comes from water at angles, big single trees and estate features: an island green
  // with a sleeper wall (water 'bulk'), an old quarry ('quarry', flooded), a stone canal ('bulk'), a ha-ha ('haha', a wet ditch) and a lime avenue (rowT)
  { id: 'lw1v2', course: 'scout', theme: 'dogleg', name: 'Lone Oak', par: 4, seed: 501, bearing: 40, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-30, 364], bounds: [-100, 95, -20, 410],
    note: 'The opener with an oak in the fairway. Left of the Oak is narrow, past a bunker, but it opens the green; right is wide, but the Oak then stands between the ball and the green. A false front and an upper tier at the back left.',
    fair: [{ pts: [[0, 40], [2, 150], [-4, 235], [-16, 300], [-26, 336]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 8], [0, 8], [60, 6], [150, 3], [226, 1.5], [300, .8], [330, 1.2], [345, 2.2], [364, 2.4], [420, 2.6]] }],
    green: { x: -30, y: 362, rx: 12, ry: 16, a: -.25, up: .3, tilt: [-.002, .006], tiers: [{ d: [-.49, .87], at: 4, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .3 }, { t: 'crown', f: -2, s: 3, r: 6, h: .16 }, { t: 'swale', f0: -8, s0: -6, f1: 2, s1: 6, w: 3, h: .1 }] },
    layers: [{ s: 'bunker', x: -31, y: 212, rx: 6, ry: 9, a: .2 }, { s: 'bunker', x: -14, y: 368, rx: 5, ry: 8, a: -.3 }, { s: 'pot', x: -44, y: 347, rx: 3.4, ry: 3 },
      { s: 'semi', x: -30, y: 362, rx: 19, ry: 22, a: -.25, under: 1 }, { s: 'path', pts: [[24, 6], [30, 200], [14, 300], [6, 400]], w: 2.6 }],
    trees: [[2, 232, 8, 22, 1], { x0: -100, x1: -50, y0: 20, y1: 350, n: 80, h: [14, 20] }, { x0: 40, x1: 95, y0: 20, y1: 380, n: 80, h: [14, 20] }, { x0: -95, x1: 40, y0: 383, y1: 410, n: 30 }] },
  { id: 'lw2v2', course: 'scout', theme: 'creek', name: 'Brookside', par: 5, seed: 509, bearing: 150, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-14, 478], bounds: [-95, 95, -20, 520],
    note: 'A three-shot rollercoaster. Down 14 m to the brook in the valley (a driver runs to it; a 3 wood stays up), then up past two cross bunkers to a green on a terrace 3 m above the fairway.',
    fair: [{ pts: [[0, 40], [6, 160], [8, 255]], w: 30 }, { pts: [[6, 305], [-2, 400], [-10, 446]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 14], [0, 14], [80, 11], [180, 5], [250, 1.5], [282, 0], [310, 2], [370, 6], [430, 9], [446, 10], [456, 13], [478, 13.4], [540, 13.8]] }],
    green: { x: -14, y: 476, rx: 13, ry: 17, a: .1, up: .2, tilt: [0, .004], tiers: [{ d: [-.14, .99], at: -5, h: .35, soft: 3 }, { d: [-.33, .94], at: 6, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: -3, r: 7, h: .14 }, { t: 'ridge', f0: -10, s0: 6, f1: 10, s1: 2, w: 3, h: .1 }] },
    layers: [{ s: 'water', pts: [[-95, 286], [-30, 280], [20, 284], [95, 276]], w: 7, level: 'bed' }, { s: 'bunker', x: -20, y: 376, rx: 6, ry: 10, a: .3 }, { s: 'bunker', x: 20, y: 398, rx: 6, ry: 10, a: -.3 },
      { s: 'bunker', x: -2, y: 443, rx: 8, ry: 2.8 }, { s: 'pot', x: -20, y: 500, rx: 3, ry: 3 }, { s: 'semi', x: -14, y: 476, rx: 20, ry: 23, a: .1, under: 1 }, { s: 'path', pts: [[-26, 6], [-36, 270], [-40, 300], [-34, 500]], w: 2.6 }],
    trees: [{ x0: -95, x1: -52, y0: 20, y1: 480, n: 110, h: [14, 20] }, { x0: 52, x1: 95, y0: 20, y1: 490, n: 110, h: [14, 20] }, { x0: -60, x1: 50, y0: 505, y1: 520, n: 24 }] },
  { id: 'lw3v2', course: 'scout', theme: 'gap', name: 'Sentinels', par: 3, seed: 517, bearing: 260, exposure: .9, bank: 1.5, tee: [0, 0], cup: [6, 186], bounds: [-90, 95, -20, 245],
    note: 'A long par 3 uphill, 8 m up, through two old oaks. The green sits on a hill with a big false front: a short ball comes back down. Long is a pot.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[2, 128], [5, 160]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [90, 2.5], [140, 5], [160, 7], [168, 8.6], [176, 9.6], [186, 10], [200, 10.4], [260, 10.6]] }],
    green: { x: 6, y: 184, rx: 11, ry: 17, a: .05, up: .2, tilt: [0, .004], tiers: [{ d: [.04, 1], at: 3, h: .45, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .4 }, { t: 'bowl', f: 8, s: -3, r: 5, h: .12 }] },
    layers: [{ s: 'bunker', x: 20, y: 172, rx: 5, ry: 8, a: -.2 }, { s: 'bunker', x: -9, y: 194, rx: 4, ry: 7 }, { s: 'pot', x: 10, y: 207, rx: 3, ry: 3 },
      { s: 'semi', x: 6, y: 184, rx: 17, ry: 23, a: .05, under: 1 }, { s: 'path', pts: [[22, 6], [36, 120], [30, 230]], w: 2.6 }],
    trees: [[-18, 142, 7, 20, 1], [26, 132, 6.5, 19, 1], { x0: -90, x1: -38, y0: 0, y1: 230, n: 60, h: [14, 20] }, { x0: 42, x1: 95, y0: 0, y1: 230, n: 60, h: [14, 20] }, { x0: -45, x1: 55, y0: 220, y1: 245, n: 24 }] },
  { id: 'lw4v2', course: 'scout', theme: 'longwater', name: 'The Mere', par: 4, seed: 521, bearing: 200, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [84, 244], bounds: [-90, 160, -20, 290],
    note: 'Drivable, round the lake. Straight at the green is a carry of 200 m over the corner of the lake to the apron; the safe drive goes up the left to the corner and leaves a pitch of about 110 m over the end of the water.',
    fair: [{ pts: [[0, 30], [0, 130], [16, 185], [48, 222]], w: 28 }, { pts: [[58, 200], [72, 226]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [20, 5], [40, .8], [180, .8], [195, 2], [240, 2.2], [258, 2.6], [320, 2.8]] }],
    green: { x: 84, y: 244, rx: 12, ry: 10, a: .75, up: .2, tilt: [.004, .002], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'ridge', f0: -6, s0: -7, f1: 6, s1: 5, w: 3, h: .14 }, { t: 'runoff', side: -1, h: .18 }] },
    layers: [{ s: 'water', pts: [[42, 30], [46, 100], [56, 148], [80, 172]], w: 44, level: -.2 }, { s: 'bunker', x: -14, y: 188, rx: 6, ry: 9 }, { s: 'bunker', x: 97, y: 256, rx: 5, ry: 4, a: .7 }, { s: 'bunker', x: 68, y: 257, rx: 4, ry: 6, a: .3 },
      { s: 'semi', x: 84, y: 244, rx: 18, ry: 16, a: .75, under: 1 }, { s: 'path', pts: [[-22, 6], [-30, 200], [10, 250], [60, 280]], w: 2.6 }],
    trees: [[20, 0, 5, 12, 1], { x0: -90, x1: -36, y0: 0, y1: 290, n: 80, h: [14, 20] }, { x0: 112, x1: 160, y0: 120, y1: 290, n: 50, h: [14, 20] }, { x0: 106, x1: 160, y0: 0, y1: 120, n: 24 }, { x0: -36, x1: 112, y0: 272, y1: 290, n: 24 }] },
  { id: 'lw5v2', course: 'scout', theme: 'ridge', relief: 1, name: 'Quarry', par: 4, seed: 527, bearing: 330, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-32, 348], bounds: [-105, 85, -20, 400],
    note: 'An approach over the old quarry. The drive down the right leaves a short iron over the quarry, 9 m deep and flooded, to a green on its far lip; the drive down the left goes round the end of it to a narrow pocket and a pitch.',
    fair: [{ pts: [[0, 30], [-2, 140], [-12, 230], [-24, 262]], w: 30 }, { pts: [[-50, 292], [-50, 316]], w: 14 }],
    lift: [{ type: 'profile', pts: [[-30, 3], [0, 3], [120, 2.2], [236, 3], [262, 3.5], [330, 4.5], [357, 4.8], [420, 5]] }, { type: 'quarry', x: -2, y: 304, rx: 36, ry: 19, a: -.2, h: 9, d: [-.37, .93], slope: 9, wall: 2.5 }],
    green: { x: -32, y: 346, rx: 10, ry: 15, a: .6, up: .2, tilt: [0, .004], tiers: [{ d: [-.09, .996], at: 2, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: -3, s: -2, r: 6, h: .14 }, { t: 'runoff', side: 1, h: .16 }] },
    layers: [{ s: 'water', x: -2, y: 305, rx: 24, ry: 9, a: -.2, org: .18 }, { s: 'bunker', x: 24, y: 214, rx: 6, ry: 10 }, { s: 'bunker', x: -46, y: 362, rx: 4, ry: 7, a: .6 },
      { s: 'semi', x: -32, y: 346, rx: 16, ry: 20, a: .6, under: 1 }, { s: 'path', pts: [[22, 6], [30, 200], [44, 300], [10, 390]], w: 2.6 }],
    trees: [{ x0: -105, x1: -60, y0: 20, y1: 340, n: 80, h: [14, 20] }, { x0: 42, x1: 85, y0: 20, y1: 390, n: 80, h: [14, 20] }, { x0: -90, x1: 30, y0: 372, y1: 400, n: 30 }] },
  { id: 'lw6v2', course: 'scout', theme: 'lakeside', name: 'The Island', par: 3, seed: 533, bearing: 100, exposure: 1.2, bank: 0, tee: [0, 0], cup: [-4, 140], bounds: [-90, 90, -20, 215],
    note: 'The signature hole: an island green in the Long Water, from a tee 6 m up. A 9 iron or an 8 iron, all carry; a sleeper wall rings the island, so a short ball hits the wall and goes in. The drop is on the near bank.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 7], [0, 7], [30, 6], [46, 1.4], [60, 1.2], [260, 1.2]] }],
    green: { x: -4, y: 139, rx: 14, ry: 11, a: .2, up: .1, tilt: [.002, .004], tiers: [{ d: [-.4, .92], at: 1, h: .3, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: -3, s: 4, r: 5, h: .12 }, { t: 'swale', f0: -6, s0: -9, f1: 5, s1: -2, w: 2.6, h: .1 }] },
    layers: [{ s: 'island', x: -4, y: 139, rx: 21, ry: 17.5, a: .2, org: .06, bulk: .6 }, { s: 'water', x: -2, y: 110, rx: 66, ry: 58, a: .05, level: .5, org: .2 }, { s: 'water', x: -26, y: 168, rx: 58, ry: 26, level: .5, org: .2 },
      { s: 'pot', x: -16, y: 147, rx: 3, ry: 2.6 }, { s: 'semi', x: -4, y: 139, rx: 21, ry: 17.5, a: .2, under: 1 }, { s: 'path', pts: [[-22, 6], [-60, 40], [-80, 120], [-60, 205]], w: 2.6 }],
    trees: [{ x0: -90, x1: -62, y0: 0, y1: 215, n: 40, h: [14, 20] }, { x0: 62, x1: 90, y0: 0, y1: 215, n: 40, h: [14, 20] }, { x0: -60, x1: 60, y0: 200, y1: 215, n: 20 }] },
  { id: 'lw7v2', course: 'scout', theme: 'narrows', name: 'Towpath', par: 5, seed: 541, bearing: 280, exposure: 1, bank: 0, roll: .4, tee: [0, 0], cup: [-64, 440], bounds: [-150, 95, -20, 480],
    note: 'The gamble. A good drive leaves a 3 wood of about 207 m over the old stone canal to a wide, shallow green on its far wall; short is in the canal. Or lay up down the bend and pitch 80 m over it.',
    fair: [{ pts: [[0, 30], [-2, 140], [-10, 240], [-36, 330], [-52, 372]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [120, 4.5], [240, 3], [380, 1.4], [414, 1.2], [430, 1.5], [447, 1.6], [500, 1.8]] }],
    green: { x: -64, y: 438, rx: 17, ry: 9, a: -.25, up: .2, tilt: [0, .004], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'ridge', f0: -4, s0: -2, f1: 5, s1: 4, w: 3, h: .12 }, { t: 'crown', f: 0, s: -9, r: 5, h: .14 }] },
    layers: [{ s: 'water', pts: [[-170, 433], [40, 407]], w: 9, org: 0, mea: 0, level: .6, bulk: .6 }, { s: 'bunker', x: -82, y: 451, rx: 6, ry: 3.6, a: -.25 }, { s: 'bunker', x: -46, y: 452, rx: 5, ry: 3.6 }, { s: 'bunker', x: 18, y: 236, rx: 6, ry: 10 },
      { s: 'semi', x: -64, y: 440, rx: 23, ry: 13, a: -.25, under: 1 }, { s: 'path', pts: [[24, 6], [30, 250], [10, 380], [-10, 470]], w: 2.6 }],
    trees: [{ x0: -112, x1: -52, y0: 160, y1: 320, n: 70, h: [15, 21] }, { x0: -150, x1: -40, y0: 0, y1: 160, n: 50, h: [14, 20] }, { x0: 40, x1: 95, y0: 20, y1: 470, n: 100, h: [14, 20] }, { x0: -150, x1: -110, y0: 320, y1: 420, n: 30 }, { x0: -150, x1: 40, y0: 462, y1: 480, n: 30 }] },
  { id: 'lw8v2', course: 'scout', theme: 'dogleg', name: 'Beechwood', par: 4, seed: 547, bearing: 20, exposure: .9, bank: 1.5, tee: [0, 0], cup: [44, 388], bounds: [-90, 115, -20, 430],
    note: 'The long hard four, uphill 7 m round a beech wood on the right. A fade past the wood shortens it; then a long iron to a long, narrow three-level green between two bunkers.',
    fair: [{ pts: [[0, 30], [0, 160], [8, 240], [28, 316], [38, 356]], w: 24 }],
    lift: [{ type: 'profile', pts: [[-30, 0], [0, 0], [120, 1.5], [236, 3], [320, 5], [362, 5.6], [370, 6.4], [382, 7], [394, 7.2], [450, 7.4]] }, { type: 'plateau', x: 44, y: 388, rx: 16, ry: 25, a: -.15, h: .8, edge: .5 }],
    green: { x: 44, y: 386, rx: 9, ry: 18, a: -.15, up: .2, tilt: [0, .003], tiers: [{ d: [.2, .98], at: -6, h: .3, soft: 3 }, { d: [.2, .98], at: 6, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .25 }, { t: 'crown', f: 0, s: 3, r: 5, h: .1 }] },
    layers: [{ s: 'bunker', x: -18, y: 232, rx: 6, ry: 10 }, { s: 'bunker', x: -10, y: 264, rx: 5, ry: 8 }, { s: 'bunker', x: 31, y: 376, rx: 4, ry: 8, a: -.2 }, { s: 'bunker', x: 58, y: 394, rx: 4, ry: 9 },
      { s: 'semi', x: 44, y: 386, rx: 15, ry: 24, a: -.15, under: 1 }, { s: 'path', pts: [[-22, 6], [-30, 200], [-4, 330], [14, 420]], w: 2.6 }],
    trees: [{ x0: 34, x1: 105, y0: 110, y1: 300, n: 120, h: [16, 22] }, { x0: -90, x1: -34, y0: 20, y1: 420, n: 100, h: [14, 20] }, { x0: 30, x1: 115, y0: 0, y1: 110, n: 30 }, { x0: 70, x1: 115, y0: 300, y1: 430, n: 30 }, { x0: -20, x1: 100, y0: 414, y1: 430, n: 24 }] },
  { id: 'lw9v2', course: 'scout', theme: 'home', name: 'Lime Avenue', par: 4, seed: 553, bearing: 320, exposure: .9, bank: 1.5, tee: [0, 0], cup: [2, 370], bounds: [-90, 90, -20, 420],
    note: 'Home, an S through the lime avenue to the clubhouse. The ha-ha, a sunken ditch with a wall on its far side, crosses 20 m short of the green and is hidden from the fairway: a short ball rolls into it.',
    fair: [{ pts: [[0, 30], [8, 120], [-6, 200], [-22, 250], [-10, 318]], w: 24 }, { pts: [[0, 344], [2, 352]], w: 20 }],
    lift: [{ type: 'profile', pts: [[-30, 5], [0, 5], [120, 3.8], [250, 3], [330, 3.2], [355, 4], [372, 4.2], [440, 4.4]] }, { type: 'haha', pts: [[100, 338], [0, 334], [-100, 336]], h: 2.5, floor: 2, wall: .8, slope: 6, fade: 6 }],
    green: { x: 2, y: 368, rx: 15, ry: 12, a: 0, up: .2, tilt: [0, .004], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'bowl', f: 0, s: 0, r: 8, h: .16 }, { t: 'ridge', f0: 6, s0: -10, f1: 8, s1: 8, w: 3, h: .1 }] },
    layers: [{ s: 'water', pts: [[100, 338], [0, 334], [-100, 336]], w: 2.4, level: 'bed', org: 0, mea: 0 }, { s: 'bunker', x: 22, y: 128, rx: 5, ry: 9 }, { s: 'bunker', x: -38, y: 236, rx: 6, ry: 9, a: .4 },
      { s: 'bunker', x: -16, y: 376, rx: 4, ry: 7 }, { s: 'bunker', x: 20, y: 378, rx: 4, ry: 7 }, { s: 'semi', x: 2, y: 368, rx: 21, ry: 17, under: 1 }, { s: 'path', pts: [[-50, 6], [-60, 200], [-70, 330], [-40, 410]], w: 2.6 }],
    trees: [...rowT([[-30, 40], [-38, 200], [-52, 300]], 14, 3.6, 15), ...rowT([[34, 40], [30, 190], [22, 312]], 14, 3.6, 15), { x0: -90, x1: -64, y0: 0, y1: 420, n: 40 }, { x0: 60, x1: 90, y0: 0, y1: 420, n: 40 }], crowd: [{ x: 2, y: 398, r: 8, n: 40 }, { x: 32, y: 386, r: 6, n: 20 }] },
  { id: 'lakeside', retired: 'lw1v2', name: 'Lakeside', par: 3, seed: 7, bearing: 20, exposure: 1, tee: [0, 0], cup: [9, 156], bounds: [-80, 85, -20, 205],
    note: 'All carry over the pond to a fast two-tier green. Long is a pot bunker.',
    fair: [{ pts: [[0, 14], [1, 60]], w: 22 }, { pts: [[4, 134], [6, 140]], w: 18 }],
    green: { x: 7, y: 152, rx: 15, ry: 11, a: .2, up: .5, tilt: [-.008, -.012], tiers: [{ d: [0, 1], at: -5, h: .4, soft: 3 }], bumps: [[-1, 158, .2, 5]], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'water', x: 8, y: 112, rx: 30, ry: 17, a: .1 }, { s: 'pot', x: -10, y: 147, rx: 3.6, ry: 3 }, { s: 'pot', x: 15, y: 167, rx: 3.4, ry: 3 }, { s: 'pot', x: 23, y: 146, rx: 3, ry: 3 },
      { s: 'fescue', x: -48, y: 120, rx: 18, ry: 40 }, { s: 'path', pts: [[-18, 6], [-24, 60], [-30, 130], [-24, 170]], w: 2.6 }, { s: 'water', x: -16, y: 124, rx: 15, ry: 10, a: -.4 }, { s: 'water', x: 30, y: 104, rx: 10, ry: 8, a: .5, org: .4 }, { s: 'island', x: 12, y: 116, rx: 4.5, ry: 3, a: .3 } /*v3q+*/],
    trees: [{ x0: -80, x1: -36, y0: -10, y1: 205, n: 60 }, { x0: 38, x1: 85, y0: -10, y1: 205, n: 60 }, { x0: -40, x1: 50, y0: 182, y1: 205, n: 30 }], crowd: [{ x: 32, y: 158, r: 6, n: 24 }] },
  { id: 'gap', retired: 'lw2v2', name: 'The Gap', par: 3, seed: 21, bearing: 300, exposure: .8, tee: [0, 0], cup: [-8, 133], bounds: [-75, 75, -20, 185],
    note: 'Two old oaks frame the raised green. Draw it through the gap or go high over the top.',
    fair: [{ pts: [[0, 14], [6, 70], [-2, 112]], w: 20 }],
    lift: [{ type: 'plateau', x: -7, y: 133, rx: 22, ry: 18, h: 3, edge: .6 }],
    green: { x: -7, y: 132, rx: 13, ry: 10, a: -.3, up: 0, tilt: [.01, -.016], bumps: [[-12, 128, .25, 4]], speed: 'slow', grain: [.3, 0] },
    layers: [{ s: 'pot', x: -1, y: 119, rx: 3.2, ry: 2.6 }, { s: 'bunker', x: -22, y: 136, rx: 4, ry: 7, a: .2 }, { s: 'semi', x: -7, y: 132, rx: 24, ry: 20 }],
    trees: [[-17, 108, 6, 22], [-24, 100, 5, 19], [-13, 97, 4.5, 17], [10, 112, 5.5, 20], [16, 103, 5, 18], { x0: -75, x1: -30, y0: -10, y1: 185, n: 55, h: [12, 18] }, { x0: 26, x1: 75, y0: -10, y1: 185, n: 55, h: [12, 18] }, { x0: -40, x1: 40, y0: 155, y1: 185, n: 30 }] },
  { id: 'dunes', retired: 'lw3v2', name: 'Dune Wind', par: 3, seed: 33, bearing: 90, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [12, 171], bounds: [-70, 90, -20, 215],
    note: 'Open links. Wind is 50 percent stronger here. Fescue all the way, a ridge splits the green.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[6, 130], [10, 150]], w: 20 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -26, y: 90, r: 22, h: 2.5 }, { type: 'mound', x: 40, y: 60, r: 18, h: 2 }],
    green: { x: 11, y: 170, rx: 16, ry: 12, a: .4, up: .3, tilt: [.006, -.01], bumps: [[11, 170, 0, 1]], tiers: [{ d: [.7, -.7], at: -6, h: .35, soft: 3 }], speed: 'slow', grain: [.4, .1] },
    layers: [{ s: 'semi', x: 11, y: 170, rx: 24, ry: 19, a: .4 }, { s: 'waste', x: 45, y: 140, rx: 14, ry: 34, a: -.2 }, { s: 'pot', x: 3, y: 153, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 19, y: 155, rx: 3, ry: 2.8 }, { s: 'pot', x: 15, y: 186, rx: 3.6, ry: 3 },
      { s: 'path', pts: [[-12, 8], [-14, 80], [-6, 190]], w: 2.6 }],
    trees: [{ x0: -70, x1: -50, y0: -10, y1: 215, n: 14, h: [6, 9] }, { x0: 70, x1: 90, y0: -10, y1: 215, n: 14, h: [6, 9] }] },
  { id: 'dogleg', retired: 'lw4v2', name: 'The Dogleg', par: 4, seed: 11, bearing: 160, exposure: 1, tee: [0, 0], cup: [58, 340], bounds: [-65, 125, -20, 385],
    note: 'Dogleg right. Fade the drive around the corner trees or play safe to the bunkers.',
    fair: [{ pts: [[0, 30], [0, 120], [5, 198], [30, 262], [52, 318]], w: 24 }],
    green: { x: 56, y: 338, rx: 16, ry: 12, a: -.4, up: .6, tilt: [.012, -.01], bumps: [[50, 342, .35, 6]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 22, y: 212, rx: 9, ry: 5, a: .6 }, { s: 'bunker', x: -15, y: 186, rx: 6, ry: 10 }, { s: 'pot', x: 40, y: 330, rx: 3.6, ry: 4.6, a: .3 }, { s: 'pot', x: 71, y: 347, rx: 4.2, ry: 3, a: -.5 },
      { s: 'water', x: 88, y: 300, rx: 14, ry: 24, a: .3 }, { s: 'path', pts: [[-20, 10], [-22, 180], [-6, 250], [30, 300], [36, 360]], w: 2.6 }, { s: 'fescue', x: -40, y: 240, rx: 18, ry: 40 }, { s: 'water', x: 80, y: 280, rx: 9, ry: 12, a: .6 } /*v3q+*/],
    trees: [{ x0: -65, x1: -27, y0: -10, y1: 385, n: 110 }, { x0: 24, x1: 125, y0: 40, y1: 175, n: 120, h: [14, 20] }, { x0: 32, x1: 80, y0: 140, y1: 240, n: 40 }, { x0: -40, x1: 12, y0: 238, y1: 262, n: 30, h: [13, 18], clear: -20 }, { x0: -65, x1: 25, y0: 250, y1: 385, n: 80 }, { x0: 104, x1: 125, y0: 175, y1: 385, n: 30 }, { x0: -10, x1: 125, y0: 362, y1: 385, n: 30 }] },
  { id: 'narrows', retired: 'lw5v2', name: 'The Narrows', par: 4, seed: 45, bearing: 210, exposure: 1.1, tee: [0, 0], cup: [-44, 306], bounds: [-95, 70, -20, 345],
    note: 'v4: a tree-lined angle. The creek runs on the diagonal; the longer you carry it down the left, the shorter the wedge. Bail right and the oaks block the green.',
    fair: [{ pts: [[0, 30], [4, 120], [-2, 190], [-14, 214]], w: 22 }, { pts: [[-22, 250], [-36, 280]], w: 20 }], bank: 3,
    lift: [{ type: 'plane', gx: 0, gy: -.012, y: 0 }, { type: 'swale', pts: [[-95, 244], [-20, 232], [70, 206]], w: 14, h: 1.5 }],
    green: { x: -44, y: 304, rx: 14, ry: 10, a: .5, up: .4, tilt: [.006, -.01], tiers: [{ d: [.45, .9], at: -3, h: .35, soft: 3 }], speed: 'fast', grain: [0, -.2] },
    layers: [{ s: 'water', pts: [[-95, 246], [-40, 236], [10, 222], [70, 208]], w: 9 }, { s: 'fescue', pts: [[-30, 40], [-26, 170]], w: 14 }, { s: 'fescue', pts: [[28, 40], [26, 160]], w: 14 }, { s: 'pot', x: -30, y: 296, rx: 3.4, ry: 3 }, { s: 'pot', x: -58, y: 314, rx: 3.2, ry: 3 }, { s: 'bunker', x: 16, y: 182, rx: 5, ry: 9, a: -.3 },
      { s: 'path', pts: [[-16, 6], [-18, 200], [-60, 330]], w: 2.6 }, { s: 'water', x: -70, y: 238, rx: 10, ry: 6, a: .15 }],
    trees: [{ x0: -95, x1: -38, y0: -10, y1: 220, n: 90 }, { x0: 36, x1: 70, y0: -10, y1: 345, n: 70 }, { x0: -2, x1: 30, y0: 252, y1: 300, n: 20, h: [15, 20] }, [-12, 268, 5.5, 19], { x0: -95, x1: -66, y0: 262, y1: 345, n: 24 }, { x0: -60, x1: 30, y0: 325, y1: 345, n: 22 }] },
  { id: 'ridge', retired: 'lw6v2', name: 'Ridge Line', par: 4, seed: 57, bearing: 20, exposure: 1.2, tee: [0, 0], cup: [-46, 360], bounds: [-115, 60, -20, 400],
    note: 'Uphill dogleg left to a raised green with a false front. Take one more club.',
    fair: [{ pts: [[0, 30], [2, 150], [-10, 230], [-38, 300], [-44, 335]], w: 22 }],
    lift: [{ type: 'plane', gx: 0, gy: .02, y: 0 }, { type: 'plateau', x: -46, y: 362, rx: 22, ry: 18, h: 1.5, edge: .5 }],
    green: { x: -46, y: 360, rx: 14, ry: 12, a: .2, up: 0, tilt: [-.008, .01], tiers: [{ d: [0, -1], at: 7, h: -.45, soft: 3 }], speed: 'medium', grain: [-.2, 0] },
    layers: [{ s: 'bunker', x: 20, y: 215, rx: 6, ry: 11 }, { s: 'bunker', x: 18, y: 245, rx: 5, ry: 7 }, { s: 'pot', x: -30, y: 345, rx: 3, ry: 3 }, { s: 'pot', x: -60, y: 352, rx: 3.4, ry: 3 },
      { s: 'waste', x: 30, y: 300, rx: 16, ry: 30 }, { s: 'path', pts: [[18, 6], [24, 160], [36, 330]], w: 2.6 }],
    trees: [{ x0: -115, x1: -20, y0: 110, y1: 270, n: 140, h: [14, 20] }, { x0: -115, x1: -26, y0: -10, y1: 110, n: 60 }, { x0: 40, x1: 60, y0: -10, y1: 400, n: 40 }, { x0: -115, x1: -66, y0: 270, y1: 400, n: 50 }, { x0: -80, x1: 50, y0: 382, y1: 400, n: 30 }] },
  { id: 'longwater', retired: 'lw7v2', name: 'Long Water', par: 5, seed: 69, bearing: 140, exposure: 1.1, tee: [0, 0], cup: [-22, 476], bounds: [-90, 75, -20, 515],
    note: 'Water runs down the left. The braver your line, the shorter the hole. Three-tier green.',
    fair: [{ pts: [[0, 30], [4, 160], [0, 290]], w: 26 }, { pts: [[0, 290], [-14, 400]], w: 18 }, { pts: [[-14, 400], [-20, 455]], w: 22 }], // v5e: the second shot lands between the water and a bunker
    green: { x: -22, y: 476, rx: 13, ry: 16, a: .1, up: .4, tilt: [.008, 0], tiers: [{ d: [0, 1], at: -8, h: .35, soft: 3 }, { d: [0, 1], at: 8, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-36, 250], [-44, 360], [-46, 420], [-42, 470]], w: 22 }, { s: 'waste', pts: [[34, 180], [36, 330]], w: 18 }, { s: 'path', pts: [[24, 6], [24, 170], [52, 340], [10, 500]], w: 2.6 },
      { s: 'pot', x: -6, y: 470, rx: 3.2, ry: 3 }, { s: 'pot', x: -20, y: 498, rx: 3.6, ry: 3 }, { s: 'bunker', x: 22, y: 250, rx: 6, ry: 10 }, { s: 'bunker', x: 6, y: 372, rx: 5, ry: 9, a: .2 }, { s: 'water', x: -56, y: 300, rx: 12, ry: 22, a: .1 }, { s: 'water', x: -60, y: 445, rx: 12, ry: 18, a: -.2 }, { s: 'island', x: -50, y: 392, rx: 4, ry: 8, a: .1 } /*v3q+*/],
    trees: [{ x0: -90, x1: -30, y0: -10, y1: 240, n: 70 }, { x0: 50, x1: 75, y0: -10, y1: 515, n: 60 }, { x0: -90, x1: -62, y0: 240, y1: 515, n: 40 }, { x0: -60, x1: 60, y0: 500, y1: 515, n: 30 }], crowd: [{ x: 4, y: 495, r: 7, n: 30 }] },
  { id: 'creek', retired: 'lw8v2', name: 'Creek Bend', par: 5, seed: 81, bearing: 250, exposure: 1, tee: [0, 0], cup: [24, 448], bounds: [-80, 100, -20, 485],
    note: 'An S-shaped par 5. The creek at 300 m asks for a lay-up or a brave carry. Pot bunkers guard the green.',
    fair: [{ pts: [[0, 30], [-14, 140], [-10, 230], [12, 290]], w: 22 }, { pts: [[16, 322], [26, 400], [24, 430]], w: 20 }],
    lift: [{ type: 'swale', pts: [[-80, 306], [100, 306]], w: 16, h: 1.2 }, { type: 'mound', x: 50, y: 200, r: 30, h: 3 }],
    green: { x: 24, y: 447, rx: 14, ry: 9, a: -.2, up: .5, tilt: [-.008, .012], bumps: [[33, 452, .25, 6]], speed: 'fast', grain: [.2, .2] },
    layers: [{ s: 'water', pts: [[-80, 309], [0, 304], [50, 311], [100, 305]], w: 8 }, { s: 'pot', x: 12, y: 438, rx: 3.2, ry: 3 }, { s: 'pot', x: 37, y: 440, rx: 3, ry: 3.4 }, { s: 'pot', x: 24, y: 465, rx: 3.6, ry: 3 }, { s: 'pot', x: 18, y: 398, rx: 3.4, ry: 3 }, { s: 'pot', x: 34, y: 410, rx: 3.4, ry: 3 }, { s: 'pot', x: 24, y: 380, rx: 3, ry: 2.8 },
      { s: 'fescue', x: 50, y: 210, rx: 26, ry: 50 }, { s: 'fescue', x: -40, y: 380, rx: 20, ry: 50 }, { s: 'bunker', x: -30, y: 200, rx: 6, ry: 10 }, { s: 'path', pts: [[22, 6], [24, 120], [32, 300], [50, 470]], w: 2.6 }, { s: 'water', x: 72, y: 300, rx: 12, ry: 7, a: -.15 }, { s: 'water', x: -50, y: 312, rx: 8, ry: 5, a: .2 } /*v3q+*/],
    trees: [{ x0: -80, x1: -36, y0: -10, y1: 300, n: 80 }, { x0: 30, x1: 100, y0: -10, y1: 140, n: 60 }, { x0: 76, x1: 100, y0: 140, y1: 485, n: 50 }, { x0: -80, x1: -60, y0: 300, y1: 485, n: 30 }, { x0: -60, x1: 80, y0: 470, y1: 485, n: 30 }] },
  { id: 'home', retired: 'lw9v2', name: 'Home', par: 5, seed: 93, bearing: 330, exposure: 1, tee: [0, 0], cup: [-10, 486], bounds: [-90, 95, -20, 530],
    note: 'Down the hill to the clubhouse. Thread the second shot through the tree gap, then a bowl green with the crowd around it.',
    fair: [{ pts: [[0, 30], [10, 140], [30, 230], [24, 290], [0, 350]], w: 20 }, { pts: [[0, 350], [-12, 410]], w: 13 }, { pts: [[-12, 410], [-10, 470]], w: 18 }], // v5e: the lay-up zone narrows to 13 m between the waste and a pot
    lift: [{ type: 'plane', gx: 0, gy: -.014, y: 0 }],
    green: { x: -10, y: 484, rx: 13, ry: 10, a: 0, up: .3, tilt: [0, 0], bumps: [[-6, 487, -.25, 10]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 50, y: 225, rx: 7, ry: 12 }, { s: 'bunker', x: -4, y: 212, rx: 6, ry: 8 }, { s: 'pot', x: -28, y: 478, rx: 3.6, ry: 3.2 }, { s: 'pot', x: 8, y: 494, rx: 3.4, ry: 3 }, { s: 'pot', x: -14, y: 469, rx: 3, ry: 2.6 }, { s: 'pot', x: 1, y: 471, rx: 2.8, ry: 2.4 }, { s: 'pot', x: 4, y: 388, rx: 3.2, ry: 2.8 },
      { s: 'waste', x: -40, y: 400, rx: 14, ry: 30 }, { s: 'path', pts: [[-20, 6], [-20, 200], [50, 300], [30, 470]], w: 2.6 }],
    trees: [{ x0: -90, x1: -18, y0: -10, y1: 240, n: 90 }, { x0: 40, x1: 95, y0: -10, y1: 190, n: 60 }, { x0: 62, x1: 95, y0: 190, y1: 530, n: 50 }, { x0: -90, x1: -56, y0: 240, y1: 530, n: 60 },
      [-14, 300, 5, 19], [-22, 312, 5.5, 20], [-28, 296, 5, 18], [40, 320, 5.5, 19], [48, 332, 5, 20], [36, 340, 4.5, 17], { x0: -60, x1: 70, y0: 515, y1: 530, n: 30 }],
    crowd: [{ x: 18, y: 496, r: 8, n: 40 }, { x: -38, y: 500, r: 7, n: 30 }, { x: -10, y: 520, r: 8, n: 40 }] },  // ================== v2 pool (from POOL_V2 day): two more courses, 9 holes each, each with its own feel ==================
  // ================== v8: Saltmarsh v2 (2026-11-13). Nine new links holes with new ids (smNv2), so new boards and new Daily picks ==================
  // The v5 Saltmarsh holes (sm1 to sm9, below) stay for the replays of the days they were played (POOLS); 'retired' keeps them out of Free
  // play and the Range. These holes come first, so a hole's number on the course (world.js) is 1 to 9. Links ground: rumpled fairways
  // (lift 'rumple'), sea cliffs and coves ('cliff'), raised-beach terraces ('tiers'), cross dunes ('crest'), a punchbowl ('bowl'). firm: the
  // fairways run (sim.js). sea: the wind swings and changes strength hole by hole, from the day's seed (rules.js seaWind)
  { id: 'sm1v2', course: 'saltmarsh', name: 'The Strand', par: 4, seed: 401, bearing: 250, exposure: 1.2, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [2, 338], bounds: [-75, 100, -20, 380],
    note: 'An angled opener along the beach. The fairway rumples; the line down the right by the sand and the sea opens the green, which runs front right to back left behind a pot on its left.',
    fair: [{ pts: [[0, 30], [4, 130], [16, 220], [14, 290], [6, 318]], w: 30 }], semi: 3, bank: 2,
    lift: [{ type: 'plane', gx: -.012, gy: 0 }, { type: 'rumple', h: .55, l: 15 }, { type: 'crest', pts: [[-64, 96], [-34, 106], [-4, 112], [16, 106]], h: 1.7, wf: 6, wb: 12, fade: 14, jag: 4, hv: .35 }],
    green: { x: 2, y: 336, rx: 15, ry: 10, a: -.55, up: .2, tilt: [-.006, -.006], speed: 'fast', grain: [.3, 0],
      contour: [{ t: 'rumple', h: .06, l: 3.6 }, { t: 'falsefront', h: .3 }, { t: 'runoff', side: 1, h: .25 }, { t: 'crown', f: 2, s: -3, r: 6, h: .18 }] },
    layers: [{ s: 'water', pts: [[82, -40], [86, 120], [80, 240], [88, 400]], w: 36, level: -1.6, org: .2 }, { s: 'waste', pts: [[58, -20], [60, 120], [56, 240], [62, 380]], w: 18, org: .3 },
      { s: 'pot', x: -8, y: 226, rx: 3.3, ry: 3 }, { s: 'pot', x: 2, y: 244, rx: 3.1, ry: 2.8 }, { s: 'pot', x: -14, y: 326, rx: 3.4, ry: 3 }, { s: 'pot', x: 14, y: 352, rx: 3, ry: 2.8 },
      { s: 'semi', x: 2, y: 336, rx: 22, ry: 17, a: -.55, under: 1 }, { s: 'path', pts: [[-24, 6], [-30, 200], [-18, 370]], w: 2.6 }],
    trees: [] },
  { id: 'sm2v2', course: 'saltmarsh', name: 'Thimble', par: 3, seed: 409, bearing: 160, exposure: 1.3, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [-3, 124], bounds: [-70, 70, -20, 175],
    note: 'A short par 3 to a small green on a dune top, ringed by six pots. A wedge, but a false front throws a short ball back down and the back falls into a hollow.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[-2, 92], [-3, 104]], w: 14 }], semi: 3, bank: 2,
    lift: [{ type: 'plateau', x: -3, y: 126, rx: 21, ry: 17, h: 3.2, edge: .5 }, { type: 'swale', pts: [[-40, 152], [30, 150]], w: 10, h: 1.2 }, { type: 'rumple', h: .35, l: 12 }],
    green: { x: -3, y: 125, rx: 10, ry: 8, a: .25, up: .1, tilt: [.004, -.006], speed: 'fast', grain: [.2, 0],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'falsefront', h: .38 }, { t: 'runoff', side: 0, h: .28 }, { t: 'ridge', f0: -2, s0: -8, f1: 3, s1: 8, w: 3, h: .14 }] },
    layers: [{ s: 'pot', x: -6, y: 110, rx: 3, ry: 2.6 }, { s: 'pot', x: -18, y: 118, rx: 3, ry: 2.8 }, { s: 'pot', x: 12, y: 116, rx: 3, ry: 2.8 }, { s: 'pot', x: -19, y: 133, rx: 2.8, ry: 2.6 }, { s: 'pot', x: 13, y: 134, rx: 2.8, ry: 2.6 }, { s: 'pot', x: -2, y: 141, rx: 3, ry: 2.6 },
      { s: 'waste', x: -18, y: 70, rx: 12, ry: 18, a: .3 }, { s: 'path', pts: [[18, 6], [24, 90], [20, 165]], w: 2.6 }],
    trees: [] },
  { id: 'sm3v2', course: 'saltmarsh', relief: 1, name: 'Smugglers Cove', par: 5, seed: 419, bearing: 200, exposure: 1.2, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [112, 392], bounds: [-75, 200, -20, 440],
    note: 'The gamble. The fairway swings right round a sea cove under a cliff 9 m high. From a good drive the green on the far headland is 185 m away over the cove; miss right and it is the sea. Or go round by the fairway and pitch.',
    fair: [{ pts: [[0, 30], [6, 140], [16, 232], [16, 298], [34, 356], [90, 388]], w: 26 }], semi: 3, bank: 2,
    lift: [{ type: 'rumple', h: .5, l: 16 }, { type: 'cliff', pts: [[160, -40], [158, 180], [128, 212], [76, 234], [58, 282], [72, 332], [118, 352], [160, 372], [162, 480]], h: 9, w: 3, jag: 4, lip: .7 }, { type: 'step', pts: [[208, 540], [208, -100]], h: 9, w: 5 }],
    green: { x: 112, y: 390, rx: 16, ry: 10, a: .05, up: .2, tilt: [-.006, -.006], speed: 'fast', grain: [.3, .1],
      contour: [{ t: 'rumple', h: .06, l: 3.6 }, { t: 'falsefront', h: .26 }, { t: 'runoff', side: 1, h: .3 }, { t: 'swale', f0: -6, s0: -2, f1: 6, s1: 4, w: 3, h: .14 }] },
    layers: [{ s: 'water', x: 112, y: 286, rx: 54, ry: 60, a: .1, level: -9.6, org: .2 }, { s: 'water', pts: [[176, -60], [176, 500]], w: 40, level: -9.6, org: .15 },
      { s: 'pot', x: -14, y: 250, rx: 3.3, ry: 3 }, { s: 'pot', x: 14, y: 266, rx: 3.2, ry: 3 }, { s: 'pot', x: 24, y: 352, rx: 3.4, ry: 3 }, { s: 'pot', x: 96, y: 378, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 127, y: 400, rx: 3, ry: 2.8 },
      { s: 'waste', x: -40, y: 330, rx: 14, ry: 34 }, { s: 'semi', x: 112, y: 390, rx: 22, ry: 16, under: 1 }, { s: 'path', pts: [[-24, 6], [-34, 200], [-20, 380], [60, 420]], w: 2.6 }],
    trees: [] },
  { id: 'sm4v2', course: 'saltmarsh', relief: 1, name: 'Kestrel', par: 4, seed: 421, bearing: 320, exposure: 1.2, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [8, 278], bounds: [-80, 80, -20, 330],
    note: 'Drivable, from a dune top 9 m up. Straight at it is a carry over a sand-faced cross dune to a green on a spit, sea behind and left. The safe drive goes left to the low fairway and leaves a pitch.',
    fair: [{ pts: [[0, 30], [-10, 140], [-14, 200], [0, 246]], w: 30 }], semi: 3, bank: 2,
    lift: [{ type: 'plateau', x: 0, y: 4, rx: 20, ry: 22, h: 9, edge: .9 }, { type: 'rumple', h: .45, l: 14 }, { type: 'crest', pts: [[-8, 220], [20, 228], [46, 224], [64, 214]], h: 2.4, wf: 6, wb: 10, fade: 10, jag: 3, hv: .3 }],
    green: { x: 8, y: 276, rx: 14, ry: 9, a: .2, up: .2, tilt: [.004, -.004], speed: 'fast', grain: [-.2, .2],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'runoff', side: 0, h: .3 }, { t: 'runoff', side: -1, h: .22 }, { t: 'crown', f: -2, s: 2, r: 6, h: .16 }] },
    layers: [{ s: 'water', pts: [[-140, 320], [-40, 330], [60, 326], [140, 334]], w: 46, level: -1.6, org: .2 }, { s: 'water', x: -70, y: 280, rx: 26, ry: 40, level: -1.6 },
      { s: 'bunker', x: 26, y: 222, rx: 9, ry: 4, a: -.06 }, { s: 'pot', x: 24, y: 268, rx: 3, ry: 2.8 }, { s: 'pot', x: -6, y: 256, rx: 3.2, ry: 2.8 }, { s: 'waste', x: 30, y: 160, rx: 14, ry: 36 },
      { s: 'semi', x: 8, y: 276, rx: 20, ry: 15, a: .2, under: 1 }, { s: 'path', pts: [[22, 8], [36, 150], [30, 300]], w: 2.6 }],
    trees: [] },
  { id: 'sm5v2', course: 'saltmarsh', relief: 1, name: 'Punchbowl', par: 4, seed: 431, bearing: 20, exposure: 1.2, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [-10, 354], bounds: [-80, 75, -20, 400], post: [-6, 304],
    note: 'Blind punchbowl. A big sandhill crosses the hole at 300 m and the green sits in a bowl behind it. Aim the approach over the post; the banks feed a good one in. A pot line splits the drive zone.',
    fair: [{ pts: [[0, 30], [6, 150], [2, 240], [-4, 278]], w: 32 }, { pts: [[-10, 330], [-10, 336]], w: 20 }], semi: 3, bank: 2,
    lift: [{ type: 'rumple', h: .5, l: 15 }, { type: 'crest', pts: [[-80, 300], [-40, 308], [0, 304], [40, 298], [75, 304]], h: 6.5, wf: 11, wb: 20, jag: 5, hv: .25 }, { type: 'bowl', x: -10, y: 352, r: 40, h: 3.5, floor: .55, rim: 1.2, rw: 9, jag: .12 }],
    green: { x: -10, y: 352, rx: 14, ry: 12, a: .2, up: .1, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'bowl', f: 0, s: 0, r: 9, h: .14 }, { t: 'ridge', f0: -8, s0: -4, f1: 8, s1: 6, w: 3, h: .12 }] },
    layers: [{ s: 'pot', x: 2, y: 214, rx: 3.2, ry: 3 }, { s: 'pot', x: -6, y: 230, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 8, y: 246, rx: 3, ry: 2.8 },
      { s: 'waste', x: 30, y: 300, rx: 22, ry: 8 }, { s: 'semi', x: -10, y: 352, rx: 22, ry: 20, under: 1 }, { s: 'path', pts: [[22, 6], [34, 200], [30, 390]], w: 2.6 }],
    trees: [] },
  { id: 'sm6v2', course: 'saltmarsh', relief: 1, name: 'Headland', par: 3, seed: 439, bearing: 300, exposure: 1.3, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [24, 184], bounds: [-80, 150, -20, 230],
    note: 'The signature hole. Headland to headland over a sea cove, the lighthouse on the green\'s point. A long iron or a wood all carry; the safe miss is short left, round the head of the cove.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[-52, 92], [-46, 140], [-20, 165]], w: 18 }, { pts: [[14, 162], [18, 168]], w: 16 }], semi: 3, bank: 2,
    lift: [{ type: 'rumple', h: .35, l: 13 }, { type: 'plateau', x: 0, y: 4, rx: 16, ry: 14, h: 3, edge: .8 }, { type: 'cliff', pts: [[92, -40], [84, 22], [40, 26], [-8, 36], [-30, 84], [-12, 142], [30, 152], [76, 142], [96, 176], [100, 280]], h: 9, w: 3, jag: 3, lip: .6 }, { type: 'step', pts: [[158, 320], [158, -100]], h: 9, w: 5 }],
    green: { x: 24, y: 182, rx: 15, ry: 11, a: .3, up: .2, tilt: [-.004, -.008], speed: 'fast', grain: [.3, .1],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'falsefront', h: .25 }, { t: 'runoff', side: 1, h: .3 }, { t: 'crown', f: 3, s: -4, r: 7, h: .16 }] },
    layers: [{ s: 'water', x: 40, y: 90, rx: 60, ry: 56, a: -.1, level: -9.6, org: .2 }, { s: 'water', x: 100, y: 86, rx: 26, ry: 48, level: -9.6, org: .2 }, { s: 'water', pts: [[126, -60], [124, 120], [128, 280]], w: 50, level: -9.6, org: .15 },
      { s: 'pot', x: 8, y: 168, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 42, y: 192, rx: 3, ry: 2.8 }, { s: 'pot', x: -10, y: 182, rx: 3, ry: 2.6 },
      { s: 'semi', x: 24, y: 182, rx: 22, ry: 17, a: .3, under: 1 }, { s: 'path', pts: [[-24, 6], [-54, 80], [-66, 150], [-30, 210]], w: 2.6 }],
    trees: [] },
  { id: 'sm7v2', course: 'saltmarsh', relief: 1, name: 'Raised Beach', par: 5, seed: 443, bearing: 110, exposure: 1.2, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [12, 470], bounds: [-80, 85, -20, 510],
    note: 'Up three raised beaches. A bank of 3 m at 205 m: lay up below it or carry it to the middle terrace. A burn runs along the foot of the second bank at 372 m, below a two-tier green with a false front.',
    fair: [{ pts: [[0, 30], [8, 140], [-4, 190], [-8, 232], [2, 300], [16, 350], [20, 410], [14, 444]], w: 28 }], semi: 3, bank: 2,
    lift: [{ type: 'tiers', d: [0, 1], steps: [[205, 3.2, 7], [385, 3, 6]], jag: 6 }, { type: 'rumple', h: .45, l: 15 }],
    green: { x: 12, y: 468, rx: 14, ry: 12, a: -.1, up: .25, tilt: [.004, -.008], tiers: [{ d: [0, 1], at: 2, h: .45, soft: 3 }], speed: 'fast', grain: [0, -.2],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'falsefront', h: .3 }, { t: 'runoff', side: -1, h: .22 }] },
    layers: [{ s: 'water', pts: [[-80, 370], [0, 374], [85, 368]], w: 5, level: 'bed' }, { s: 'pot', x: -20, y: 296, rx: 3.3, ry: 3 }, { s: 'pot', x: 28, y: 330, rx: 3.2, ry: 3 }, { s: 'pot', x: 26, y: 458, rx: 3, ry: 2.8 }, { s: 'pot', x: -2, y: 482, rx: 3, ry: 2.6 },
      { s: 'waste', x: 40, y: 150, rx: 14, ry: 40 }, { s: 'semi', x: 12, y: 468, rx: 20, ry: 18, under: 1 }, { s: 'path', pts: [[-24, 6], [-34, 250], [-20, 500]], w: 2.6 }],
    trees: [] },
  { id: 'sm8v2', course: 'saltmarsh', name: 'Shoreline', par: 4, seed: 449, bearing: 280, exposure: 1.3, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [-14, 394], bounds: [-110, 70, -20, 440],
    note: 'The long hard four. The estuary bites in from the left all the way. A cross dune with three pots in its face at 255 m: stop short or carry it. The raised green has a false front and runs off left to the water.',
    fair: [{ pts: [[0, 30], [4, 150], [-4, 240], [-10, 300], [-14, 366]], w: 28 }], semi: 3, bank: 2,
    lift: [{ type: 'rumple', h: .5, l: 15 }, { type: 'crest', pts: [[-52, 264], [-10, 258], [30, 262], [60, 256]], h: 1.7, wf: 5, wb: 9, fade: 8, jag: 3, hv: .3 }, { type: 'plateau', x: -14, y: 396, rx: 24, ry: 19, h: 1.4, edge: .7 }],
    green: { x: -14, y: 394, rx: 15, ry: 12, a: .15, up: .1, tilt: [.004, -.006], speed: 'fast', grain: [-.3, 0],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'falsefront', h: .3 }, { t: 'runoff', side: -1, h: .3 }, { t: 'ridge', f0: -6, s0: 6, f1: 6, s1: -2, w: 3, h: .12 }] },
    layers: [{ s: 'water', pts: [[-120, 150], [-80, 240], [-56, 320], [-50, 390], [-60, 460]], w: 28, mea: .25, level: -1.6 }, { s: 'pot', x: -16, y: 254, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 4, y: 252, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 24, y: 255, rx: 3, ry: 2.8 },
      { s: 'pot', x: 2, y: 384, rx: 3.2, ry: 2.8 }, { s: 'waste', x: 40, y: 330, rx: 14, ry: 34 }, { s: 'semi', x: -14, y: 394, rx: 21, ry: 17, under: 1 }, { s: 'path', pts: [[20, 6], [30, 220], [14, 430]], w: 2.6 }],
    trees: [] },
  { id: 'sm9v2', course: 'saltmarsh', name: 'Burnside', par: 4, seed: 457, bearing: 30, exposure: 1.1, fill: 'fescue', firm: .7, sea: { turn: 50, lo: .8, hi: 1.35, min: 6 }, tee: [0, 0], cup: [8, 372], bounds: [-80, 95, -20, 420],
    note: 'Home, split by a dune spine. The low left fairway is wide but blind and leaves the burn on the diagonal; the high right one is narrow by the beach and opens the two-tier green in front of the clubhouse.',
    fair: [{ pts: [[-4, 30], [-14, 150], [-22, 240], [-12, 300]], w: 26 }, { pts: [[18, 180], [30, 250], [24, 300]], w: 16 }], semi: 3, bank: 2,
    lift: [{ type: 'rumple', h: .45, l: 15 }, { type: 'crest', pts: [[4, 150], [8, 220], [2, 292]], h: 3.4, wf: 8, wb: 8, jag: 3, hv: .4, fade: 20 }, { type: 'crest', pts: [[22, 160], [30, 250], [24, 316]], h: 1.8, wf: 16, wb: 16, jag: 3, fade: 25 }],
    green: { x: 8, y: 370, rx: 15, ry: 12, a: -.1, up: .2, tilt: [.002, -.006], tiers: [{ d: [.2, .98], at: 1, h: .5, soft: 3 }], speed: 'medium', grain: [0, -.2],
      contour: [{ t: 'rumple', h: .05, l: 3.4 }, { t: 'runoff', side: 1, h: .22 }] },
    layers: [{ s: 'water', pts: [[-80, 330], [0, 334], [80, 328]], w: 6, level: 'bed' }, { s: 'water', pts: [[80, -40], [82, 200], [78, 460]], w: 30, level: -1.6, org: .2 }, { s: 'waste', pts: [[56, -20], [58, 200], [54, 420]], w: 14, org: .3 }, { s: 'pot', x: -10, y: 358, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 24, y: 384, rx: 3, ry: 2.8 }, { s: 'pot', x: -30, y: 250, rx: 3.3, ry: 3 },
      { s: 'semi', x: 8, y: 370, rx: 22, ry: 18, under: 1 }, { s: 'path', pts: [[-30, 6], [-40, 300], [-20, 410]], w: 2.6 }],
    trees: [], crowd: [{ x: 32, y: 380, r: 7, n: 30 }] },
  // Saltmarsh Links: coastal links. Firm fescue, revetted pots, wind off the sea, almost no trees, greens running fast and grained to the sea.
  { id: 'sm1', retired: 'sm1v2', course: 'saltmarsh', name: 'Sea Gate', par: 4, seed: 101, bearing: 250, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [-22, 310], bounds: [-80, 70, -20, 350],
    note: 'v5c: an angled links opener into the sea wind. A pair of pots splits the landing zone; the fairway bends left to a Redan green that runs away from front right to back left behind a deep pot.', fair: [{ pts: [[0, 30], [8, 120], [8, 196], [-6, 252], [-16, 284]], w: 22 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: 30, y: 180, r: 18, h: 2 }, { type: 'mound', x: -40, y: 240, r: 16, h: 1.8 }, { type: 'mound', x: -2, y: 300, r: 9, h: .9 }],
    green: { x: -21, y: 309, rx: 16, ry: 10, a: -.7, up: .2, tilt: [.012, -.007], bumps: [[-10, 301, .3, 6]], speed: 'fast', grain: [-.3, .1] },
    layers: [{ s: 'pot', x: 18, y: 206, rx: 3.4, ry: 3 }, { s: 'pot', x: -6, y: 218, rx: 3.2, ry: 2.8 }, { s: 'pot', x: -34, y: 298, rx: 3.6, ry: 3.2 }, { s: 'pot', x: -32, y: 323, rx: 3, ry: 2.6 }, { s: 'waste', x: 40, y: 286, rx: 13, ry: 28, a: .2 }, { s: 'path', pts: [[18, 6], [26, 160], [20, 340]], w: 2.6 }],
    trees: [{ x0: -80, x1: -66, y0: -10, y1: 350, n: 8, h: [5, 8] }] },
  { id: 'sm2', retired: 'sm2v2', course: 'saltmarsh', name: 'Marram', par: 3, seed: 113, bearing: 160, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [5, 143], bounds: [-70, 75, -20, 190],
    note: 'v5e: a Biarritz over the dune grass. A deep swale crosses the long green between a front and a back plateau; a deep pot short left, a pot right.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[2, 118], [5, 132]], w: 20 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -24, y: 70, r: 20, h: 3 }, { type: 'mound', x: 30, y: 100, r: 16, h: 2.4 }],
    green: { x: 6, y: 153, rx: 11, ry: 19, a: -.12, up: .3, tilt: [.006, -.004], swales: [{ f: 0, w: 7, h: .45 }], speed: 'fast', grain: [.3, 0] },
    layers: [{ s: 'semi', x: 6, y: 153, rx: 17, ry: 26 }, { s: 'pot', x: -9, y: 130, rx: 3.6, ry: 3.2 }, { s: 'pot', x: 21, y: 160, rx: 3, ry: 2.8 }, { s: 'waste', x: -40, y: 140, rx: 14, ry: 26 }, { s: 'path', pts: [[-14, 6], [-18, 90], [-20, 175]], w: 2.6 }],
    trees: [] },
  { id: 'sm3', retired: 'sm3v2', course: 'saltmarsh', name: 'The Spit', par: 5, seed: 127, bearing: 200, exposure: 1.3, fill: 'fescue', tee: [0, 37], cup: [26, 470], bounds: [-75, 100, 17, 505],
    note: 'v5e: par 5 out along the spit, now a reachable gamble. The marsh runs all down the right; the green sits on the point, open in two for a brave line along the marsh.', fair: [{ pts: [[0, 67], [-6, 150], [0, 270], [16, 380], [24, 450]], w: 26 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -40, y: 200, r: 22, h: 2.5 }, { type: 'swale', pts: [[-75, 330], [40, 336]], w: 12, h: .9 }],
    green: { x: 26, y: 468, rx: 14, ry: 12, a: .3, up: .3, tilt: [-.008, -.01], tiers: [{ d: [1, 0], at: 3, h: .35, soft: 3 }], speed: 'fast', grain: [.2, .2] },
    layers: [{ s: 'water', pts: [[52, 120], [58, 260], [66, 400], [76, 500]], w: 18 }, { s: 'pot', x: -16, y: 260, rx: 3.4, ry: 3 }, { s: 'pot', x: 8, y: 362, rx: 3.6, ry: 3 }, { s: 'pot', x: 12, y: 462, rx: 3.2, ry: 3 }, { s: 'pot', x: 38, y: 480, rx: 3, ry: 2.8 },
      { s: 'waste', x: -44, y: 400, rx: 14, ry: 40 }, { s: 'path', pts: [[-20, 43], [-28, 200], [-10, 380], [6, 495]], w: 2.6 }, { s: 'water', pts: [[56, 190], [44, 250], [47, 315], [63, 372]], w: 7, mea: .7 }, { s: 'water', pts: [[64, 320], [84, 372], [80, 440], [74, 490]], w: 6, mea: .8 }, { s: 'water', pts: [[46, 290], [30, 300]], w: 4 }, { s: 'water', x: 66, y: 220, rx: 9, ry: 14, a: .1 } /*v3q+*/],
    trees: [] },
  { id: 'sm4', retired: 'sm4v2', course: 'saltmarsh', name: 'Lighthouse', par: 4, seed: 131, bearing: 320, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [34, 332], bounds: [-60, 100, -20, 372],
    note: 'Dogleg right around the old lighthouse dunes. Cut the corner over the waste or play out left.', fair: [{ pts: [[0, 30], [-4, 140], [6, 220], [26, 312]], w: 25 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: 44, y: 170, r: 26, h: 3.5 }],
    green: { x: 34, y: 330, rx: 13, ry: 11, a: -.4, up: .4, tilt: [-.01, -.008], bumps: [[40, 334, .3, 5]], speed: 'medium', grain: [-.2, 0] },
    layers: [{ s: 'waste', x: 40, y: 190, rx: 16, ry: 34, a: .3 }, { s: 'pot', x: 14, y: 236, rx: 3.4, ry: 3 }, { s: 'pot', x: 22, y: 324, rx: 3, ry: 3 }, { s: 'pot', x: 46, y: 342, rx: 3.2, ry: 2.8 }, { s: 'path', pts: [[-20, 6], [-26, 200], [10, 362]], w: 2.6 }],
    trees: [{ x0: 80, x1: 100, y0: -10, y1: 372, n: 8, h: [5, 8] }] },
  { id: 'sm5', retired: 'sm5v2', course: 'saltmarsh', name: 'Tide Pool', par: 3, seed: 139, bearing: 60, exposure: 1.3, fill: 'fescue', tee: [0, 0], cup: [-6, 172], bounds: [-75, 75, -20, 210],
    note: 'Long iron across the tidal pool to a wide shallow green. Bail out right.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[6, 140], [0, 152]], w: 22 }], semi: 3, bank: 2,
    green: { x: -6, y: 171, rx: 18, ry: 10, a: .1, up: .2, tilt: [.006, -.01], bumps: [[-12, 172, .2, 6]], speed: 'medium', grain: [0, .2] },
    layers: [{ s: 'water', x: -14, y: 112, rx: 26, ry: 16, a: .2 }, { s: 'pot', x: -26, y: 166, rx: 3.2, ry: 3 }, { s: 'pot', x: 10, y: 184, rx: 3.4, ry: 3 }, { s: 'semi', x: 20, y: 150, rx: 18, ry: 16 }, { s: 'path', pts: [[20, 6], [36, 100], [24, 195]], w: 2.6 }, { s: 'water', pts: [[-34, 118], [-56, 136], [-82, 142]], w: 6, mea: .7 }, { s: 'water', pts: [[-28, 100], [-48, 82], [-60, 60]], w: 4, mea: .8 }, { s: 'water', x: 4, y: 104, rx: 9, ry: 8, a: .3 } /*v3q+*/],
    trees: [] },
  { id: 'sm6', retired: 'sm6v2', course: 'saltmarsh', name: 'Long Dunes', par: 5, seed: 149, bearing: 110, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [-58, 452], bounds: [-125, 70, -20, 490],
    note: 'v4: a cape hole. Over a dune ridge, then the tidal inlet bites into the left. Bite off as much as you dare: go for the punchbowl in two, or lay up right.', fair: [{ pts: [[0, 30], [8, 150], [2, 255], [-22, 345], [-46, 420]], w: 25 }], semi: 3, bank: 2,
    lift: [{ type: 'swale', pts: [[-125, 200], [70, 206]], w: 30, h: -2.2 }, { type: 'plateau', x: -58, y: 454, rx: 24, ry: 20, h: -1.2, edge: .6 }],
    green: { x: -58, y: 450, rx: 15, ry: 12, a: .4, up: 0, tilt: [0, 0], bumps: [[-58, 450, -.3, 12]], speed: 'medium', grain: [.1, 0] },
    layers: [{ s: 'water', pts: [[-125, 300], [-82, 330], [-74, 380], [-96, 420]], w: 22, mea: .3 }, { s: 'pot', x: 22, y: 298, rx: 3.4, ry: 3 }, { s: 'pot', x: -16, y: 290, rx: 3.2, ry: 3 }, { s: 'pot', x: -40, y: 432, rx: 3.4, ry: 3 }, { s: 'pot', x: -6, y: 382, rx: 3.6, ry: 3 }, { s: 'waste', x: 26, y: 400, rx: 14, ry: 36 },
      { s: 'path', pts: [[24, 6], [32, 250], [-20, 480]], w: 2.6 }, { s: 'water', pts: [[-110, 350], [-118, 400]], w: 5, mea: .8 }],
    trees: [] },
  { id: 'sm7', retired: 'sm7v2', course: 'saltmarsh', name: 'Kettle', par: 4, seed: 157, bearing: 20, exposure: 1.3, fill: 'fescue', tee: [0, 0], cup: [-6, 276], bounds: [-75, 70, -20, 312],
    note: 'v4: a drivable short four. Straight at it means a carry over the waste and a kettle of pots; the safe line swings out left and leaves a pitch over them.', fair: [{ pts: [[0, 30], [-14, 130], [-24, 200], [-18, 248]], w: 22 }, { pts: [[12, 150], [8, 205]], w: 14 }], semi: 3, bank: 2,
    green: { x: -6, y: 274, rx: 12, ry: 9, a: .5, up: .5, tilt: [.012, -.012], tiers: [{ d: [0, 1], at: -3, h: .3, soft: 3 }], speed: 'fast', grain: [.2, -.1] },
    layers: [{ s: 'waste', x: 6, y: 112, rx: 12, ry: 26, a: -.1 }, { s: 'pot', x: -2, y: 252, rx: 3, ry: 2.8 }, { s: 'pot', x: 10, y: 262, rx: 3, ry: 2.8 }, { s: 'pot', x: 4, y: 240, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 8, y: 288, rx: 3, ry: 2.8 }, { s: 'pot', x: -6, y: 224, rx: 3.4, ry: 3 }, { s: 'pot', x: -36, y: 182, rx: 3.4, ry: 3 },
      { s: 'path', pts: [[-30, 6], [-40, 160], [-30, 300]], w: 2.6 }],
    trees: [] },
  { id: 'sm8', retired: 'sm8v2', mounds: 0, course: 'saltmarsh', name: 'Estuary', par: 4, seed: 163, bearing: 280, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [-30, 352], bounds: [-100, 60, -20, 390],
    note: 'Hardest on the links. The estuary cuts in from the left; the green hangs on its bank.', fair: [{ pts: [[0, 30], [2, 150], [-8, 260], [-24, 330]], w: 24 }], semi: 3, bank: 2,
    green: { x: -29, y: 350, rx: 13, ry: 12, a: .3, up: .3, tilt: [-.012, -.006], bumps: [[-24, 354, .25, 5]], speed: 'fast', grain: [-.3, 0] },
    layers: [{ s: 'water', pts: [[-104, 220], [-64, 270], [-58, 340], [-64, 390]], w: 20, mea: .2, org: .18 }, { s: 'pot', x: 16, y: 230, rx: 3.4, ry: 3 }, { s: 'pot', x: -12, y: 344, rx: 3, ry: 2.8 }, { s: 'waste', x: 36, y: 300, rx: 14, ry: 30 }, { s: 'path', pts: [[20, 6], [30, 200], [6, 380]], w: 2.6 }, { s: 'water', pts: [[-86, 238], [-92, 300], [-80, 360]], w: 6, mea: .8 }, { s: 'water', pts: [[-55, 300], [-72, 315], [-90, 318]], w: 4, mea: .7 }, { s: 'water', x: -98, y: 225, rx: 14, ry: 10, a: .4 } /*v3q+*/],
    trees: [] },
  { id: 'sm9', retired: 'sm9v2', course: 'saltmarsh', name: 'Clubhouse Links', par: 5, seed: 173, bearing: 30, exposure: 1.2, fill: 'fescue', tee: [0, 0], cup: [14, 466], bounds: [-80, 90, -20, 505],
    note: 'Home along the burn to the old stone clubhouse. Reachable in two with a brave carry over the burn.', fair: [{ pts: [[0, 30], [-8, 160], [-2, 300]], w: 26 }, { pts: [[6, 352], [12, 440]], w: 24 }], semi: 3, bank: 2,
    lift: [{ type: 'swale', pts: [[-80, 330], [90, 334]], w: 14, h: 1.2 }],
    green: { x: 14, y: 464, rx: 15, ry: 12, a: -.1, up: .3, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: -3, h: .35, soft: 3 }], speed: 'medium', grain: [0, -.2] },
    layers: [{ s: 'water', pts: [[-80, 334], [0, 330], [90, 336]], w: 8 }, { s: 'pot', x: -2, y: 452, rx: 3.2, ry: 3 }, { s: 'pot', x: 28, y: 476, rx: 3, ry: 2.8 }, { s: 'pot', x: 20, y: 250, rx: 3.4, ry: 3 }, { s: 'path', pts: [[-24, 6], [-32, 300], [-10, 490]], w: 2.6 }, { s: 'water', pts: [[-30, 333], [-44, 352], [-72, 360]], w: 4, mea: .8 }, { s: 'water', pts: [[40, 333], [56, 316], [84, 310]], w: 4, mea: .8 }, { s: 'water', x: -66, y: 334, rx: 10, ry: 6 } /*v3q+*/],
    trees: [], crowd: [{ x: 36, y: 474, r: 7, n: 30 }] },
  // ================== v9: Heron Pines v2 (2026-11-13). Nine new heathland holes with new ids (hpNv2) ==================
  // The v5 Heron holes (hp1 to hp9) stay for their replays with 'retired'. Sandy ridges used nine ways (a trough, a crown, a ridge behind the
  // green, an esker with a flat top: ridge 'top', a notch between two ridges), diagonal heather bands (fescue), sand scars on the slopes
  // (bunkers on the faces), a ravine on the diagonal (gorge 'jag'), a sunken Sahara (bowl of waste). Sheltered: exposure 0.5 to 0.8
  { id: 'hp1v2', course: 'heron', name: 'Glen', par: 4, seed: 601, bearing: 15, exposure: .5, tee: [0, 0], cup: [32, 354], bounds: [-95, 105, -20, 400],
    note: 'An opener in a trough between two sandy ridges, 8 m and 6 m high, with sand scars on their faces. The trough feeds a fair drive back to the middle; the green sits angled behind a front bunker.',
    fair: [{ pts: [[0, 30], [0, 150], [8, 240], [22, 310]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [60, 2], [150, .4], [236, 0], [300, .8], [340, 1.6], [357, 2], [420, 2.2]] },
      { type: 'ridge', pts: [[-44, -20], [-42, 180], [-32, 300], [-22, 400]], h: 8, w: 34 }, { type: 'ridge', pts: [[48, -20], [50, 170], [64, 280], [76, 400]], h: 6, w: 32 }],
    green: { x: 32, y: 352, rx: 13, ry: 12, a: .3, up: .3, tilt: [0, 0], tiers: [{ d: [.4, .92], at: 2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: -24, y: 200, rx: 6, ry: 14, a: .1 }, { s: 'bunker', x: 44, y: 262, rx: 6, ry: 12, a: -.3 }, { s: 'bunker', x: 38, y: 371, rx: 8, ry: 3.6 }, { s: 'bunker', x: 18, y: 338, rx: 4, ry: 6 },
      { s: 'semi', x: 32, y: 352, rx: 19, ry: 18, a: .3, under: 1 }, { s: 'path', pts: [[-22, 6], [-26, 150], [-10, 300], [6, 390]], w: 2.4 }],
    trees: [{ x0: -95, x1: -58, y0: 0, y1: 400, n: 80, h: [14, 20] }, { x0: 72, x1: 105, y0: 0, y1: 400, n: 70, h: [14, 20] }, { x0: -20, x1: 90, y0: 384, y1: 400, n: 20 }] },
  { id: 'hp2v2', course: 'heron', name: 'Crown', par: 3, seed: 609, bearing: 290, exposure: .7, tee: [0, 0], cup: [-2, 122], bounds: [-85, 85, -20, 165],
    note: 'A short par 3 to a long, shallow green on the crown of a sand ridge, 5 m up, all carry over heather and the sand scar on its face. Long runs down the back into heather; the bail-out is a pocket short left.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[-32, 96], [-28, 106]], w: 14 }],
    lift: [{ type: 'profile', pts: [[-30, 0], [0, 0], [60, .3], [100, 1], [140, 1.4], [200, 1.6]] }, { type: 'ridge', pts: [[-90, 116], [0, 121], [90, 128]], h: 3.8, w: 9, top: 13 }],
    green: { x: -2, y: 121, rx: 17, ry: 8, a: -.05, up: .1, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 9, h: .16 }, { t: 'falsefront', h: .3 }, { t: 'ridge', f0: 0, s0: -14, f1: 1, s1: -4, w: 3, h: .1 }] },
    layers: [{ s: 'fescue', x: 0, y: 64, rx: 34, ry: 32 }, { s: 'fescue', x: 0, y: 146, rx: 46, ry: 9 }, { s: 'bunker', x: 0, y: 109, rx: 13, ry: 3.6, a: -.05 },
      { s: 'semi', x: -2, y: 121, rx: 23, ry: 12, a: -.05, under: 1 }, { s: 'path', pts: [[20, 6], [34, 80], [30, 155]], w: 2.4 }],
    trees: [[-30, 132, 4, 16, 0], { x0: -85, x1: -50, y0: 0, y1: 165, n: 40, h: [14, 20] }, { x0: 48, x1: 85, y0: 0, y1: 165, n: 40, h: [14, 20] }, { x0: -50, x1: 48, y0: 156, y1: 165, n: 12 }] },
  { id: 'hp3v2', course: 'heron', name: 'Switchback', par: 5, seed: 617, bearing: 70, exposure: .7, tee: [0, 0], cup: [8, 506], bounds: [-95, 100, -20, 545],
    note: 'A three-shot zig-zag over three diagonal bands of heather. The drive picks a side: right makes band two longer to carry, left makes band three longer. Each band has a sandy strip in its middle.',
    fair: [{ pts: [[0, 30], [0, 120], [12, 190], [18, 248]], w: 30 }, { pts: [[4, 300], [-12, 390]], w: 26 }, { pts: [[-6, 440], [4, 482]], w: 24 }],
    lift: [{ type: 'plane', gx: 0, gy: .004 }],
    green: { x: 8, y: 504, rx: 13, ry: 15, a: -.2, up: .3, tilt: [0, 0], tiers: [{ d: [.4, .92], at: 0, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'fescue', pts: [[-95, 56], [95, 86]], w: 24 }, { s: 'waste', pts: [[-40, 246], [50, 286]], w: 6 }, { s: 'fescue', pts: [[-95, 220], [95, 307]], w: 22 }, { s: 'waste', pts: [[-50, 430], [40, 400]], w: 6 }, { s: 'fescue', pts: [[-95, 446], [95, 386]], w: 22 },
      { s: 'bunker', x: 22, y: 490, rx: 5, ry: 7 }, { s: 'bunker', x: -6, y: 521, rx: 5, ry: 4 }, { s: 'semi', x: 8, y: 504, rx: 19, ry: 21, a: -.2, under: 1 }, { s: 'path', pts: [[24, 6], [36, 250], [30, 530]], w: 2.4 }],
    trees: [{ x0: -95, x1: -62, y0: 0, y1: 545, n: 110, h: [14, 20] }, { x0: 66, x1: 100, y0: 0, y1: 545, n: 110, h: [14, 20] }, { x0: -40, x1: 60, y0: 532, y1: 545, n: 16 }] },
  { id: 'hp4v2', course: 'heron', name: 'Fir Corner', par: 4, seed: 621, bearing: 130, exposure: .6, tee: [0, 0], cup: [-80, 236], bounds: [-125, 90, -20, 300],
    note: 'Drivable, from a tee 6 m up: high over the corner pines, 18 m tall, straight at the green in a saddle; or an iron to the corner and a short pitch. A pot short of the green and a bunker past it.',
    fair: [{ pts: [[0, 30], [2, 140], [-14, 200], [-50, 226]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 9], [0, 9], [60, 7], [140, 5], [200, 4], [230, 3.4], [249, 3.2], [300, 3.2]] }, { type: 'mound', x: -72, y: 252, r: 11, h: 1.6 }, { type: 'mound', x: -86, y: 220, r: 11, h: 1.6 }],
    green: { x: -78, y: 236, rx: 12, ry: 10, a: .9, up: .2, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'swale', f0: -9, s0: 0, f1: 9, s1: 0, w: 4, h: .12 }, { t: 'set', g: .008 }] },
    layers: [{ s: 'pot', x: -62, y: 226, rx: 3, ry: 3 }, { s: 'bunker', x: -94, y: 246, rx: 4, ry: 6 }, { s: 'semi', x: -78, y: 236, rx: 18, ry: 16, a: .9, under: 1 }, { s: 'path', pts: [[24, 6], [30, 200], [-30, 280]], w: 2.4 }],
    trees: [{ x0: -56, x1: -16, y0: 112, y1: 170, n: 40, h: [17, 20], clear: 2 }, { x0: -125, x1: -60, y0: 0, y1: 200, n: 60 }, { x0: 36, x1: 90, y0: 0, y1: 290, n: 80, h: [14, 20] }, { x0: -125, x1: 36, y0: 266, y1: 300, n: 40 }] },
  { id: 'hp5v2', course: 'heron', relief: 1, name: 'Ghyll', par: 4, seed: 627, bearing: 200, exposure: .6, tee: [0, 0], cup: [30, 370], bounds: [-105, 120, -20, 415],
    note: 'The signature hole. A wooded ravine, 16 m deep with a beck at the bottom, runs across the hole on the diagonal. The further right you carry it, the shorter the approach: 152 m carry leaves 186 m, 204 m carry leaves 122 m.',
    fair: [{ pts: [[2, 226], [22, 280], [28, 340]], w: 36 }, { pts: [[-62, 196], [-12, 236]], w: 28 }, { pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 14], [0, 14], [100, 13.4], [226, 14.5], [300, 16], [345, 16.6], [373, 17], [430, 17.4]] },
      { type: 'gorge', pts: [[-190, 16], [-110, 70], [-40, 120], [20, 165], [110, 232], [190, 292]], floor: 4, wall: 19, h: 16, jag: 5 }, { type: 'plateau', x: 0, y: 4, rx: 16, ry: 14, h: 3, edge: .8 }],
    green: { x: 30, y: 368, rx: 13, ry: 14, a: -.2, up: .3, tilt: [0, 0], tiers: [{ d: [.4, .92], at: 1, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-190, 16], [-110, 70], [-40, 120], [20, 165], [110, 232], [190, 292]], w: 4, level: 'bed', org: .12, mea: .25 }, { s: 'bunker', x: 16, y: 372, rx: 4, ry: 7 }, { s: 'bunker', x: 44, y: 384, rx: 5, ry: 4 },
      { s: 'semi', x: 30, y: 368, rx: 19, ry: 20, a: -.2, under: 1 }, { s: 'path', pts: [[-24, 6], [-40, 90], [-60, 200], [-10, 300], [0, 405]], w: 2.4 }],
    trees: [{ pts: [[-190, 16], [-110, 70], [-40, 120], [20, 165], [110, 232], [190, 292]], w: 30, n: 60, h: [15, 20] }, { x0: 70, x1: 120, y0: 250, y1: 415, n: 50, h: [14, 20] }, { x0: -105, x1: -62, y0: 230, y1: 415, n: 40 }, { x0: -30, x1: 90, y0: 398, y1: 415, n: 20 }, { x0: 40, x1: 120, y0: 0, y1: 120, n: 40 }, { x0: -105, x1: -40, y0: -10, y1: 40, n: 20 }] },
  { id: 'hp6v2', course: 'heron', name: 'Sand Scar', par: 3, seed: 633, bearing: 340, exposure: .7, tee: [0, 0], cup: [-8, 182], bounds: [-85, 85, -20, 235],
    note: 'A long par 3 down 11 m off one ridge toward the next. Heather fills the hollow in front; a sand scar on the ridge behind the green catches anything long. Short runs up onto the front.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[-2, 132], [-6, 160]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 12], [0, 12], [30, 11], [80, 6], [130, 2], [165, 1], [182, 1.4], [195, 2], [204, 6], [212, 9], [260, 9.4]] }],
    green: { x: -8, y: 180, rx: 13, ry: 14, a: .1, up: .2, tilt: [0, 0], tiers: [{ d: [.25, .97], at: 3, h: .45, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'fescue', x: 0, y: 84, rx: 40, ry: 40 }, { s: 'fescue', x: -28, y: 150, rx: 14, ry: 10 }, { s: 'bunker', x: 4, y: 203, rx: 15, ry: 5, a: -.1 }, { s: 'bunker', x: 9, y: 166, rx: 5, ry: 6 },
      { s: 'semi', x: -8, y: 180, rx: 19, ry: 20, a: .1, under: 1 }, { s: 'path', pts: [[-22, 6], [-40, 100], [-34, 220]], w: 2.4 }],
    trees: [{ x0: -85, x1: -48, y0: 0, y1: 235, n: 50, h: [14, 20] }, { x0: 46, x1: 85, y0: 0, y1: 235, n: 50, h: [14, 20] }, { x0: -48, x1: 46, y0: 222, y1: 235, n: 14 }] },
  { id: 'hp7v2', course: 'heron', name: 'Sahara', par: 5, seed: 641, bearing: 100, exposure: .7, bank: 1, tee: [0, 0], cup: [-6, 452], bounds: [-105, 100, -20, 490],
    note: 'The gamble. From the corner, the green is 200 m away over the Sahara, a sunken sand waste 4 m deep with a scar on its far wall. Or go round it on the fairway to the left and pitch 90 m.',
    fair: [{ pts: [[0, 30], [6, 150], [2, 250], [-24, 300], [-40, 360], [-36, 410]], w: 28 }, { pts: [[-30, 420], [-20, 432]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 5], [0, 5], [120, 4], [250, 3], [320, 3], [420, 4], [452, 4.2], [510, 4.4]] }, { type: 'bowl', x: 14, y: 360, r: 40, h: 5.5, floor: .55, jag: .12 }],
    green: { x: -6, y: 450, rx: 11, ry: 17, a: -.6, up: .3, tilt: [0, 0], tiers: [{ d: [.63, .78], at: 0, h: .3, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', x: 14, y: 360, rx: 30, ry: 36, a: .1, org: .25 }, { s: 'bunker', x: 10, y: 398, rx: 14, ry: 4, a: .2 }, { s: 'fescue', x: 50, y: 300, rx: 20, ry: 50 }, { s: 'bunker', x: 8, y: 470, rx: 5, ry: 6 }, { s: 'pot', x: -22, y: 436, rx: 3, ry: 3 },
      { s: 'semi', x: -6, y: 450, rx: 17, ry: 23, a: -.6, under: 1 }, { s: 'path', pts: [[-24, 6], [-30, 250], [-70, 380], [-40, 480]], w: 2.4 }],
    trees: [{ x0: -105, x1: -64, y0: 0, y1: 470, n: 100, h: [14, 20] }, { x0: 72, x1: 100, y0: 0, y1: 490, n: 70, h: [14, 20] }, { x0: -60, x1: 70, y0: 476, y1: 490, n: 20 }] },
  { id: 'hp8v2', course: 'heron', relief: 1, name: 'Esker', par: 4, seed: 647, bearing: 250, exposure: .8, tee: [0, 0], cup: [-28, 396], bounds: [-95, 75, -20, 440],
    note: 'The long hard four, along the flat top of an esker 6 m high and 26 m wide. Carry up onto the spine; off either side the ball runs down the flank into the sand scars and the heather. The green runs off both sides.',
    fair: [{ pts: [[0, 30], [0, 120], [-4, 200], [-14, 300], [-24, 360]], w: 24 }],
    lift: [{ type: 'profile', pts: [[-30, 3], [0, 3], [100, 3.4], [226, 3.6], [330, 3.8], [398, 3.9], [460, 4]] }, { type: 'ridge', pts: [[2, 134], [-4, 200], [-14, 300], [-27, 410]], h: 5.6, w: 15, top: 24 }],
    green: { x: -28, y: 394, rx: 11, ry: 15, a: .1, up: .2, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .01 }, { t: 'runoff', side: 1, h: .2 }, { t: 'runoff', side: -1, h: .2 }, { t: 'crown', f: -3, s: 0, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: -31, y: 240, rx: 5, ry: 18, a: .1 }, { s: 'bunker', x: 17, y: 284, rx: 5, ry: 16, a: .1 }, { s: 'bunker', x: -49, y: 360, rx: 4, ry: 12 }, { s: 'pot', x: -42, y: 381, rx: 3, ry: 3 },
      { s: 'fescue', pts: [[-58, 150], [-60, 260], [-66, 380]], w: 14 }, { s: 'fescue', pts: [[38, 150], [32, 260], [22, 380]], w: 14 }, { s: 'semi', x: -28, y: 394, rx: 16, ry: 20, a: .1, under: 1 }, { s: 'path', pts: [[24, 6], [44, 200], [30, 430]], w: 2.4 }],
    trees: [{ x0: -95, x1: -70, y0: 0, y1: 440, n: 60, h: [14, 20] }, { x0: 44, x1: 75, y0: 0, y1: 440, n: 60, h: [14, 20] }, { x0: -70, x1: 44, y0: 424, y1: 440, n: 16 }] },
  { id: 'hp9v2', course: 'heron', name: 'The Notch', par: 5, seed: 653, bearing: 300, exposure: .6, tee: [0, 0], cup: [-66, 472], bounds: [-125, 90, -20, 510],
    note: 'Home, up 12 m to the lodge. A sand ridge 9 m high crosses at 320 m with a notch in it: a good second goes through the notch and sees the green; short of it, the third is blind over the ridge. The heron pond guards the green front right.',
    fair: [{ pts: [[0, 30], [4, 150], [0, 250], [-24, 320], [-50, 390], [-62, 440]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, -2], [0, -2], [120, 0], [248, 2], [300, 4], [330, 5], [368, 6], [440, 8.5], [482, 10], [540, 10.4]] },
      { type: 'ridge', pts: [[-160, 332], [-56, 322]], h: 9, w: 15 }, { type: 'ridge', pts: [[8, 318], [120, 332]], h: 9, w: 15 }],
    green: { x: -66, y: 470, rx: 13, ry: 14, a: .3, up: .3, tilt: [0, 0], tiers: [{ d: [-.1, .99], at: 3, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', x: -40, y: 456, rx: 13, ry: 10, a: .4 }, { s: 'fescue', x: -100, y: 326, rx: 44, ry: 10 }, { s: 'fescue', x: 62, y: 325, rx: 50, ry: 10 }, { s: 'bunker', x: -51, y: 321, rx: 4, ry: 9 }, { s: 'bunker', x: 3, y: 320, rx: 4, ry: 9 },
      { s: 'bunker', x: -82, y: 478, rx: 4, ry: 7 }, { s: 'bunker', x: -22, y: 236, rx: 6, ry: 9 }, { s: 'semi', x: -66, y: 470, rx: 19, ry: 20, a: .3, under: 1 }, { s: 'path', pts: [[24, 6], [30, 250], [10, 380], [-30, 500]], w: 2.4 }],
    trees: [{ x0: -125, x1: -84, y0: 0, y1: 470, n: 100, h: [14, 20] }, { x0: 48, x1: 90, y0: 0, y1: 300, n: 70, h: [14, 20] }, { x0: 20, x1: 90, y0: 340, y1: 510, n: 40 }, { x0: -110, x1: 20, y0: 496, y1: 510, n: 20 }], crowd: [{ x: -40, y: 488, r: 7, n: 30 }] },
  // Heron Pines: inland heathland. Tight pine corridors, sandy waste, still air, slower greens with heavy tiers.
  { id: 'hp1', retired: 'hp1v2', course: 'heron', name: 'First Pines', par: 4, seed: 201, bearing: 10, exposure: .7, tee: [0, 0], cup: [18, 322], bounds: [-65, 80, -20, 360],
    note: 'v5c: an easy opener with a question. Carry a short band of heather, then the fairway drifts right past the sandy waste to a green angled behind a front-left bunker.', fair: [{ pts: [[0, 92], [2, 160], [10, 240], [16, 298]], w: 26 }],
    green: { x: 18, y: 320, rx: 15, ry: 10, a: .6, up: .3, tilt: [-.004, -.008], tiers: [{ d: [.6, .8], at: 2, h: .3, soft: 3 }], speed: 'slow', grain: [0, 0] },
    layers: [{ s: 'waste', pts: [[-28, 66], [0, 70], [30, 76]], w: 16 }, { s: 'waste', x: 40, y: 206, rx: 9, ry: 34, a: .1 }, { s: 'bunker', x: 4, y: 306, rx: 4, ry: 7, a: .5 }, { s: 'bunker', x: 34, y: 334, rx: 5, ry: 3.4, a: .5 }, { s: 'path', pts: [[-20, 6], [-24, 200], [-10, 345]], w: 2.6 }],
    trees: [{ x0: -65, x1: -30, y0: -10, y1: 360, n: 100, sp: 2 }, { x0: 52, x1: 80, y0: -10, y1: 360, n: 80 }, { x0: -24, x1: 52, y0: 344, y1: 360, n: 24 }, { x0: -26, x1: -14, y0: 220, y1: 280, n: 7 }] },
  { id: 'hp2', retired: 'hp2v2', course: 'heron', name: 'Heron Pond', par: 3, seed: 211, bearing: 300, exposure: .6, tee: [0, 0], cup: [-10, 140], bounds: [-70, 70, -20, 180],
    note: 'All carry over the heron pond to a green tilted toward the water.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }],
    green: { x: -10, y: 139, rx: 14, ry: 11, a: -.2, up: .3, tilt: [0, -.014], bumps: [[-14, 144, .2, 5]], speed: 'medium', grain: [0, -.2] },
    layers: [{ s: 'water', x: -6, y: 100, rx: 28, ry: 22, a: -.1 }, { s: 'bunker', x: -28, y: 146, rx: 4, ry: 7 }, { s: 'bunker', x: 6, y: 154, rx: 6, ry: 3.6 }, { s: 'path', pts: [[22, 6], [32, 90], [10, 170]], w: 2.6 }, { s: 'water', x: 16, y: 110, rx: 12, ry: 9, a: .4 }, { s: 'island', x: -14, y: 94, rx: 6, ry: 4, a: .2 }, { s: 'waste', x: 22, y: 140, rx: 5, ry: 3, a: .5 } /*v3q+*/],
    trees: [{ x0: -70, x1: -38, y0: -10, y1: 180, n: 50 }, { x0: 30, x1: 70, y0: 30, y1: 180, n: 50 }, { x0: -38, x1: 30, y0: 164, y1: 180, n: 20 }] },
  { id: 'hp3', retired: 'hp3v2', course: 'heron', name: 'The Chute', par: 4, seed: 223, bearing: 90, exposure: .6, tee: [0, 0], cup: [44, 318], bounds: [-55, 100, -20, 355],
    note: 'v4: a tight dogleg right through tall pines. Heather to carry off the tee; cut the corner over the pines or take the long way and come in over the front bunker.', fair: [{ pts: [[0, 30], [-4, 140], [2, 215], [28, 275]], w: 24 }],
    green: { x: 44, y: 316, rx: 13, ry: 11, a: -.5, up: .3, tilt: [-.006, -.008], bumps: [[48, 320, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', pts: [[-30, 62], [30, 66]], w: 22 }, { s: 'bunker', x: 30, y: 300, rx: 4, ry: 6, a: -.4 }, { s: 'bunker', x: 60, y: 328, rx: 4, ry: 5 }, { s: 'bunker', x: -18, y: 232, rx: 5, ry: 9, a: .2 }, { s: 'waste', x: 24, y: 200, rx: 6, ry: 12, a: .3 },
      { s: 'path', pts: [[-18, 6], [-24, 240], [20, 340]], w: 2.4 }],
    trees: [{ x0: -55, x1: -25, y0: -10, y1: 355, n: 110, h: [16, 22] }, { x0: 22, x1: 100, y0: 40, y1: 190, n: 130, h: [16, 22] }, { x0: 30, x1: 100, y0: -10, y1: 40, n: 20 }, { x0: 70, x1: 100, y0: 190, y1: 355, n: 40 }, { x0: -25, x1: 70, y0: 338, y1: 355, n: 18 }, { x0: -25, x1: 10, y0: 270, y1: 338, n: 20 }] },
  { id: 'hp4', retired: 'hp4v2', course: 'heron', name: 'Heather Bowl', par: 5, seed: 233, bearing: 160, exposure: .7, tee: [0, 0], cup: [40, 478], bounds: [-70, 110, -20, 513],
    note: 'v5e: sweeping right-to-left, then back right, now a reachable gamble. Heather waste crosses at 260 m; carry it and go for the bowl green in two past its bunkers, or lay up short.', fair: [{ pts: [[0, 30], [-10, 150], [-6, 240]], w: 24 }, { pts: [[6, 290], [26, 405], [38, 458]], w: 24 }],
    lift: [{ type: 'plateau', x: 40, y: 478, rx: 24, ry: 20, h: .6, edge: .6 }],
    green: { x: 40, y: 476, rx: 14, ry: 12, a: .3, up: .3, tilt: [.006, -.01], bumps: [[44, 480, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', pts: [[-70, 266], [0, 262], [110, 270]], w: 16 }, { s: 'bunker', x: 26, y: 468, rx: 4, ry: 7 }, { s: 'bunker', x: 54, y: 486, rx: 4, ry: 6 }, { s: 'bunker', x: -24, y: 160, rx: 5, ry: 10 }, { s: 'path', pts: [[22, 6], [22, 250], [70, 498]], w: 2.6 }],
    trees: [{ x0: -70, x1: -40, y0: -10, y1: 513, n: 84 }, { x0: 30, x1: 110, y0: -10, y1: 250, n: 110 }, { x0: 72, x1: 110, y0: 250, y1: 513, n: 53 }, { x0: -40, x1: 0, y0: 300, y1: 513, n: 43 }, { x0: 0, x1: 72, y0: 460, y1: 513, n: 18 }] },
  { id: 'hp5', retired: 'hp5v2', course: 'heron', name: 'Old Cedar', par: 3, seed: 241, bearing: 40, exposure: .6, tee: [0, 0], cup: [12, 128], bounds: [-60, 70, -20, 165],
    note: 'A lone cedar guards the left of a tiny raised green. Short iron, all precision.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[4, 96], [6, 110]], w: 18 }],
    lift: [{ type: 'plateau', x: 8, y: 126, rx: 18, ry: 15, h: 1.8, edge: .6 }],
    green: { x: 8, y: 125, rx: 10, ry: 8.5, a: .2, up: 0, tilt: [-.01, -.012], bumps: [[5, 122, .2, 4]], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 22, y: 122, rx: 3.6, ry: 6 }, { s: 'bunker', x: 2, y: 140, rx: 6, ry: 3.4 }, { s: 'semi', x: 8, y: 125, rx: 18, ry: 15 }, { s: 'waste', x: -14, y: 70, rx: 7, ry: 4, a: .3 } /*v3q+*/],
    trees: [[-8, 112, 6, 22], { x0: -60, x1: -26, y0: -10, y1: 165, n: 50 }, { x0: 34, x1: 70, y0: -10, y1: 165, n: 50 }, { x0: -26, x1: 34, y0: 150, y1: 165, n: 16 }] },
  { id: 'hp6', retired: 'hp6v2', course: 'heron', name: 'Long Pines', par: 5, seed: 251, bearing: 230, exposure: .7, tee: [0, 0], cup: [-16, 450], bounds: [-100, 70, -20, 485],
    note: 'v4: a reachable gamble. Carry the heather, turn left at the corner pines, then the stream and a pond guard the green: go for it in two or lay up short of the water.', fair: [{ pts: [[0, 30], [2, 150], [-14, 236], [-38, 292]], w: 24 }, { pts: [[-40, 352], [-28, 395], [-18, 428]], w: 22 }],
    lift: [{ type: 'swale', pts: [[-100, 326], [-40, 330], [70, 340]], w: 12, h: 1.1 }],
    green: { x: -16, y: 448, rx: 14, ry: 12, a: -.2, up: .4, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: 2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-100, 328], [-40, 332], [10, 336], [70, 344]], w: 7 }, { s: 'water', x: 6, y: 424, rx: 12, ry: 9, a: .4 }, { s: 'waste', pts: [[-40, 78], [40, 84]], w: 26 }, { s: 'bunker', x: 14, y: 246, rx: 5, ry: 9, a: -.3 }, { s: 'bunker', x: -32, y: 456, rx: 4, ry: 6 }, { s: 'bunker', x: -14, y: 468, rx: 6, ry: 3.4 },
      { s: 'path', pts: [[24, 6], [30, 300], [10, 480]], w: 2.6 }],
    trees: [{ x0: -100, x1: -32, y0: -10, y1: 230, n: 150 }, { x0: 34, x1: 70, y0: -10, y1: 320, n: 90 }, { x0: -100, x1: -70, y0: 260, y1: 485, n: 50 }, { x0: 22, x1: 70, y0: 352, y1: 485, n: 50 }, { x0: -60, x1: 20, y0: 470, y1: 485, n: 18 }] },
  { id: 'hp7', retired: 'hp7v2', course: 'heron', name: 'Sandhills', par: 4, seed: 263, bearing: 130, exposure: .8, fill: 'waste', tee: [0, 0], cup: [26, 312], bounds: [-60, 90, -20, 350],
    note: 'Fairway islands in the sandhills. Find grass off the tee and the rest is simple.', fair: [{ pts: [[0, 30], [4, 90]], w: 22 }, { pts: [[10, 170], [16, 260], [24, 292]], w: 26 }],
    green: { x: 26, y: 310, rx: 14, ry: 11, a: .2, up: .3, tilt: [-.008, -.01], bumps: [[30, 314, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'semi', x: 26, y: 310, rx: 21, ry: 17 }, { s: 'bunker', x: 12, y: 304, rx: 4, ry: 6 }, { s: 'path', pts: [[-18, 6], [-14, 330]], w: 2.4 }, { s: 'waste', x: -18, y: 200, rx: 7, ry: 16, a: .1 } /*v3q+*/],
    trees: [{ x0: -60, x1: -34, y0: -10, y1: 350, n: 50, h: [10, 14] }, { x0: 60, x1: 90, y0: -10, y1: 350, n: 50, h: [10, 14] }] },
  { id: 'hp8', retired: 'hp8v2', course: 'heron', name: 'Ravine', par: 4, seed: 271, bearing: 350, exposure: .7, tee: [0, 0], cup: [-20, 300], bounds: [-80, 60, -20, 335],
    note: 'Downhill tee shot, then a short iron across a wooded ravine to a two-tier green.', fair: [{ pts: [[0, 30], [0, 140], [-8, 200]], w: 24 }, { pts: [[-16, 262], [-20, 282]], w: 20 }],
    lift: [{ type: 'plane', gx: 0, gy: -.012, y: 0 }, { type: 'swale', pts: [[-80, 232], [60, 230]], w: 30, h: 4 }],
    green: { x: -20, y: 298, rx: 13, ry: 11, a: 0, up: .3, tilt: [0, -.01], tiers: [{ d: [0, 1], at: 0, h: .45, soft: 3 }], speed: 'slow', grain: [0, 0] },
    layers: [{ s: 'rough', pts: [[-80, 232], [60, 230]], w: 22 }, { s: 'bunker', x: -6, y: 292, rx: 4, ry: 6 }, { s: 'path', pts: [[20, 6], [24, 320]], w: 2.4 }, { s: 'waste', x: 20, y: 160, rx: 6, ry: 12, a: -.1 } /*v3q+*/],
    trees: [{ x0: -80, x1: -40, y0: -10, y1: 335, n: 90 }, { x0: 30, x1: 60, y0: -10, y1: 335, n: 60 }, { x0: -40, x1: 30, y0: 220, y1: 244, n: 40, h: [14, 20] }, { x0: -40, x1: 30, y0: 320, y1: 335, n: 16 }] },
  { id: 'hp9', retired: 'hp9v2', course: 'heron', name: 'Heron Home', par: 5, seed: 281, bearing: 280, exposure: .7, tee: [0, 0], cup: [6, 474], bounds: [-80, 85, -20, 510],
    note: 'Up the hill to the lodge. Two bunkers at the turn; a lake short right of the green tempts the brave.', fair: [{ pts: [[0, 30], [-14, 150], [-10, 270], [0, 380], [6, 452]], w: 24 }],
    lift: [{ type: 'plane', gx: 0, gy: .01, y: 0 }],
    green: { x: 6, y: 472, rx: 14, ry: 12, a: .1, up: .4, tilt: [-.006, -.01], tiers: [{ d: [0, 1], at: -2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', x: 34, y: 436, rx: 16, ry: 18, a: .2 }, { s: 'bunker', x: -32, y: 260, rx: 5, ry: 9 }, { s: 'bunker', x: 8, y: 270, rx: 5, ry: 8 }, { s: 'bunker', x: -10, y: 480, rx: 4, ry: 6 }, { s: 'path', pts: [[-28, 6], [-36, 300], [-20, 495]], w: 2.6 }, { s: 'water', x: 46, y: 446, rx: 8, ry: 11, a: -.3 }, { s: 'waste', x: -34, y: 240, rx: 5, ry: 12, a: .1 } /*v3q+*/],
    trees: [{ x0: -80, x1: -44, y0: -10, y1: 510, n: 120 }, { x0: 30, x1: 85, y0: -10, y1: 400, n: 120 }, { x0: 60, x1: 85, y0: 400, y1: 510, n: 30 }, { x0: -44, x1: 60, y0: 496, y1: 510, n: 20 }], crowd: [{ x: 26, y: 488, r: 7, n: 30 }] },

  // ================== v9: Arvenwald v2 (2026-11-13). Nine new alpine holes with new ids (myNv2) ==================
  // The v6 Arvenwald holes (my1 to my9) stay for any replay with 'retired'. Drops of 40 to 90 m from high tees, a valley in a V, an alluvial fan
  // ('fan'), a granite knoll ('knoll'), a rock band with a ramp (two 'step's that hand over), a side slope that follows the fairway ('cant'),
  // a pulpit-rock drop shot and a couloir. Scree and rock are sand waste (grey on this course). All relief: 1 (trees off rock, safe drops, lie cap)
  { id: 'my1v2', course: 'alpine', relief: 1, name: 'Glacier', par: 4, seed: 701, bearing: 190, exposure: 1.1, bank: 8, tee: [0, 0], cup: [28, 345], bounds: [-100, 100, -20, 390],
    note: 'Off the crag, 46 m down, onto a tilted alluvial fan. The fan falls 7 % to the right toward the glacier river: aim left and let it kick back. The green sits on the fan with a run-off to the right.',
    fair: [{ pts: [[-4, 120], [-6, 180], [2, 260], [20, 318]], w: 42 }, { pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 52], [0, 52], [20, 51], [50, 38], [90, 20], [130, 14], [236, 9], [300, 7], [352, 6], [420, 5.6]], k: .85 }, { type: 'fan', x: -110, y: 200, r: 160, h: 11, d: [1, 0], cw: .4 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 28, y: 343, rx: 14, ry: 12, a: -.3, up: .3, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: -2, r: 8, h: .16 }, { t: 'runoff', side: 1, h: .22 }] },
    layers: [{ s: 'waste', x: 0, y: 66, rx: 34, ry: 30 }, { s: 'waste', x: -100, y: 190, rx: 14, ry: 30 }, { s: 'water', pts: [[88, -20], [82, 150], [70, 300], [76, 420]], w: 20, level: 'bed', org: .15, mea: .3 },
      { s: 'bunker', x: 12, y: 350, rx: 4, ry: 7 }, { s: 'bunker', x: -27, y: 248, rx: 6, ry: 9 }, { s: 'semi', x: 28, y: 343, rx: 20, ry: 18, a: -.3, under: 1 }],
    trees: [{ x0: -100, x1: -76, y0: 260, y1: 390, n: 40, h: [14, 24] }, { x0: -100, x1: -64, y0: 0, y1: 160, n: 30, h: [14, 24] }, { x0: 92, x1: 100, y0: 0, y1: 390, n: 10, h: [14, 22] }, { x0: -60, x1: 60, y0: 376, y1: 390, n: 16, h: [12, 20] }] },
  // v9c Granite Knoll redesigned (Nelson, 2026-11-16: my2v2 'unplayable'; believable natural features with options). New id my2v3, so the
  // rounds on my2v2 (live from 2026-11-09) still replay; my2v2 stays, retired. A long par 3 up the valley to a green on a gentle shelf
  // against the shoulder of a granite knoll (behind right), a glacial stream down the left past the back-left corner, a moraine short right
  { id: 'my2v3', course: 'alpine', relief: 1, name: 'Granite Knoll', par: 3, seed: 709, bearing: 140, exposure: 1.2, bank: 1, tee: [0, 0], cup: [-6, 182], bounds: [-90, 90, -20, 235],
    note: 'A long iron or a hybrid, 7 m uphill, to a green angled from front right to back left on a shelf against a granite knoll. The safe shot finds the wide front right or the apron past the moraine; the bold one goes at a back-left pin by the glacial stream. The knoll behind right turns a ball back toward the green.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[8, 140], [10, 160]], w: 20 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [100, 8], [150, 11], [180, 13], [220, 15], [280, 16]] }, { type: 'ridge', pts: [[4, 116], [28, 126], [50, 122]], h: 1.6, w: 9 },
      { type: 'knoll', x: 36, y: 202, r: 8, h: 9, front: 24, side: 18, back: 14 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -4, y: 180, rx: 15, ry: 11, a: -.45, up: .2, tilt: [0, 0], tiers: [{ d: [.4, .92], at: 3, h: .3, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .012 }, { t: 'crown', f: -4, s: 5, r: 6, h: .1 }] },
    layers: [{ s: 'water', pts: [[-58, 240], [-34, 206], [-25, 190], [-27, 170], [-36, 140], [-46, 100], [-54, 50], [-60, 0], [-62, -20]], w: 6, level: 'bed', mea: .2 },
      { s: 'bunker', x: -14, y: 166, rx: 4, ry: 6, a: .3 }, { s: 'pot', x: 14, y: 194, rx: 3, ry: 3 }, { s: 'waste', x: 40, y: 210, rx: 12, ry: 9 },
      { s: 'semi', x: -4, y: 180, rx: 21, ry: 16, a: -.45, under: 1 }],
    trees: [{ x0: -90, x1: -62, y0: 0, y1: 235, n: 40, h: [14, 22] }, { x0: 58, x1: 90, y0: 0, y1: 235, n: 30, h: [14, 22] }, { x0: -40, x1: 20, y0: 212, y1: 235, n: 16, h: [14, 20] }] },
  { id: 'my2v2', retired: 'my2v3', course: 'alpine', relief: 1, name: 'The Tor', par: 3, seed: 709, bearing: 140, exposure: 1.2, bank: 6, tee: [0, 0], cup: [4, 150], bounds: [-80, 80, -20, 200],
    note: 'Uphill 21 m to a green on the flat top of a granite knoll. The front is a steep grass ramp: short rolls back to its foot. Behind the green the knoll is a plucked rock face, 15 m down.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[0, 60], [2, 110]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [80, 6.5], [110, 8], [200, 11], [260, 12]] }, { type: 'knoll', x: 4, y: 152, r: 15, h: 18.5, front: 24, side: 16, back: 6 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 4, y: 150, rx: 12, ry: 10, a: 0, up: .1, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .008 }, { t: 'falsefront', h: .3 }, { t: 'crown', f: 2, s: -3, r: 5, h: .1 }] },
    layers: [{ s: 'waste', x: -20, y: 126, rx: 9, ry: 7 }, { s: 'waste', x: 4, y: 178, rx: 40, ry: 6 }, { s: 'bunker', x: 17, y: 147, rx: 3.4, ry: 4.6 }, { s: 'semi', x: 4, y: 150, rx: 16, ry: 14, under: 1 }],
    trees: [{ x0: -80, x1: -42, y0: 0, y1: 200, n: 40, h: [14, 22] }, { x0: 44, x1: 80, y0: 0, y1: 200, n: 40, h: [14, 22] }] },
  { id: 'my3v2', course: 'alpine', relief: 1, name: 'Ramparts', par: 5, seed: 717, bearing: 100, exposure: 1.1, bank: 8, tee: [0, 0], cup: [-46, 432], bounds: [-100, 100, -20, 475],
    note: 'The gamble. The green sits on a shelf above a rock band 10 m high. From a good drive it is 186 m, playing 200, straight over the band; or go right up the grass ramp at the end of the band and wedge across the shelf.',
    fair: [{ pts: [[0, 40], [2, 150], [-6, 250], [10, 320], [24, 370], [-6, 412]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 10], [0, 10], [150, 11], [250, 12], [340, 12.6], [480, 13], [540, 13.2]] },
      { type: 'step', pts: [[-160, 350], [-60, 357], [-6, 364]], h: 10, w: 2.2, fade: 12 }, { type: 'step', pts: [[6, 366], [60, 372], [140, 380]], h: 10, w: 20, fade: 12 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -44, y: 432, rx: 13, ry: 11, a: -.4, up: .3, tilt: [0, 0], tiers: [{ d: [-.5, .87], at: 2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', x: -80, y: 336, rx: 40, ry: 10 }, { s: 'waste', x: -46, y: 462, rx: 44, ry: 8 }, { s: 'bunker', x: -26, y: 422, rx: 4, ry: 6 }, { s: 'semi', x: -44, y: 432, rx: 19, ry: 17, a: -.4, under: 1 }],
    trees: [{ x0: -100, x1: -68, y0: 60, y1: 320, n: 60, h: [14, 24] }, { x0: 46, x1: 100, y0: 60, y1: 340, n: 60, h: [14, 24] }, { x0: 50, x1: 100, y0: 400, y1: 475, n: 30, h: [14, 24] }, { x0: -100, x1: 30, y0: 470, y1: 475, n: 10 }] },
  { id: 'my4v2', course: 'alpine', relief: 1, name: 'Moraine', par: 4, seed: 721, bearing: 240, exposure: 1.2, bank: 8, tee: [0, 0], cup: [70, 258], bounds: [-85, 120, -20, 300],
    note: 'Drivable, 40 m down over a scree field to a bench green under a rock wall. Straight at it carries the scree; the iron down the left and a pitch of 120 m is the safe way. A pot guards the front left.',
    fair: [{ pts: [[0, 100], [-2, 160], [14, 205], [44, 240]], w: 30 }, { pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 48], [0, 48], [30, 47], [60, 36], [110, 20], [170, 14], [220, 10], [250, 8.4], [267, 8], [320, 8]] }, { type: 'shelf', x: 70, y: 256, rx: 20, ry: 16, a: .9, z: 8.6, edge: .4 },
      { type: 'step', pts: [[20, 296], [80, 286], [130, 256]], h: 8, w: 3 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 70, y: 256, rx: 12, ry: 9, a: .9, up: .1, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .009 }, { t: 'crown', f: -2, s: 2, r: 5, h: .12 }] },
    layers: [{ s: 'waste', x: 0, y: 56, rx: 26, ry: 34 }, { s: 'waste', x: 46, y: 168, rx: 28, ry: 44, a: -.4 }, { s: 'pot', x: 56, y: 246, rx: 3, ry: 3 }, { s: 'semi', x: 70, y: 256, rx: 18, ry: 14, a: .9, under: 1 }],
    trees: [{ x0: -85, x1: -40, y0: 80, y1: 300, n: 50, h: [14, 24] }, { x0: 96, x1: 120, y0: 60, y1: 230, n: 20, h: [14, 22] }] },
  { id: 'my5v2', course: 'alpine', relief: 1, name: 'The Falls', par: 3, seed: 727, bearing: 60, exposure: .9, bank: 6, tee: [0, 0], cup: [-6, 158], bounds: [-80, 80, -20, 210],
    note: 'A mid iron to the foot of the waterfall. The plunge pool guards the front left and the stream runs back toward the tee; the falls drop 28 m behind the green. Right, a rock wall kicks a bail-out back toward the green.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[4, 110], [2, 136]], w: 20 }],
    lift: [{ type: 'profile', pts: [[-30, 14], [0, 14], [40, 13], [100, 10], [136, 8], [150, 8], [158, 8.2], [170, 8.4], [180, 9], [260, 9.4]] },
      { type: 'step', pts: [[-90, 192], [-20, 186], [20, 188], [90, 194]], h: 28, w: 3 }, { type: 'step', pts: [[31, 230], [30, 166], [34, 110]], h: 6, w: 3, fade: 16 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -6, y: 158, rx: 12, ry: 11, a: .2, up: .2, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .008 }, { t: 'runoff', side: -1, h: .2 }, { t: 'swale', f0: -6, s0: 4, f1: 6, s1: 1, w: 3, h: .1 }] },
    layers: [{ s: 'water', x: -22, y: 134, rx: 13, ry: 9, a: .3 }, { s: 'water', pts: [[-24, 128], [-40, 80], [-60, 20], [-70, -20]], w: 5, level: 'bed' }, { s: 'waste', x: 36, y: 166, rx: 6, ry: 24 }, { s: 'semi', x: -6, y: 158, rx: 18, ry: 16, a: .2, under: 1 }],
    trees: [{ x0: 44, x1: 80, y0: 0, y1: 150, n: 30, h: [14, 22] }, { x0: -80, x1: -64, y0: 60, y1: 180, n: 14, h: [14, 22] }] },
  { id: 'my6v2', course: 'alpine', relief: 1, name: 'The Vale', par: 4, seed: 733, bearing: 20, exposure: 1.4, bank: 6, tee: [0, 0], cup: [6, 382], bounds: [-90, 90, -20, 425],
    note: 'The signature hole: down into the valley, across the braided river, up the far side. From the crag 62 m above the river, a hybrid stays short of the water; the approach climbs 21 m to the green and plays a club or two longer.',
    fair: [{ pts: [[0, 120], [4, 200], [-2, 250]], w: 36 }, { pts: [[-4, 298], [2, 350]], w: 26 }, { pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 62], [0, 62], [30, 60], [70, 44], [120, 24], [180, 8], [232, 3], [262, 1], [272, 0], [290, .5], [300, 3], [330, 10], [355, 17], [372, 22], [382, 24], [400, 25], [460, 26]], k: .8 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 6, y: 380, rx: 13, ry: 11, a: .1, up: .2, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .008 }, { t: 'falsefront', h: .3 }, { t: 'crown', f: 2, s: 3, r: 5, h: .1 }] },
    layers: [{ s: 'waste', x: 0, y: 62, rx: 32, ry: 40 }, { s: 'waste', pts: [[-100, 271], [0, 278], [100, 274]], w: 24, org: .3 }, { s: 'water', pts: [[-100, 266], [-40, 270], [40, 276], [100, 268]], w: 10, level: 'bed', mea: .3 },
      { s: 'water', pts: [[-100, 282], [0, 287], [100, 281]], w: 5, level: 'bed', mea: .4 }, { s: 'bunker', x: -8, y: 366, rx: 4, ry: 6 }, { s: 'waste', x: 6, y: 408, rx: 40, ry: 8 }, { s: 'semi', x: 6, y: 380, rx: 19, ry: 17, a: .1, under: 1 }],
    trees: [{ x0: -90, x1: -50, y0: 290, y1: 425, n: 40, h: [14, 24] }, { x0: 50, x1: 90, y0: 290, y1: 425, n: 40, h: [14, 24] }, { x0: -90, x1: -56, y0: 100, y1: 250, n: 30, h: [14, 24] }, { x0: 56, x1: 90, y0: 100, y1: 250, n: 30, h: [14, 24] }] },
  { id: 'my7v2', course: 'alpine', relief: 1, name: 'Hillside', par: 4, seed: 741, bearing: 280, exposure: 1.2, bank: 8, tee: [0, 0], cup: [-34, 394], bounds: [-95, 85, -20, 440],
    note: 'The long hard four, along a hillside that falls 7 % to the right all the way, toward a stream in a gully. Hold the high left side: a ball on the right runs off and leaves it below the feet. The green is cut level into the slope.',
    fair: [{ pts: [[0, 30], [2, 150], [-8, 260], [-24, 340]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 20], [0, 20], [100, 21.5], [232, 24], [320, 26], [396, 28], [460, 29]] }, { type: 'cant', pts: [[0, 0], [2, 150], [-8, 260], [-24, 340]], w: 34, g: .09, fade: 24 },
      { type: 'shelf', x: -34, y: 392, rx: 22, ry: 24, a: .15, z: 28.4, edge: .5 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -34, y: 392, rx: 12, ry: 14, a: .15, up: .1, tilt: [0, 0], tiers: [{ d: [-.1, .99], at: 4, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'set', g: .006 }, { t: 'runoff', side: 1, h: .2 }] },
    layers: [{ s: 'water', pts: [[60, -20], [50, 150], [32, 300], [18, 440]], w: 6, level: 'bed' }, { s: 'bunker', x: 18, y: 228, rx: 6, ry: 10 }, { s: 'bunker', x: -50, y: 392, rx: 4, ry: 8 }, { s: 'semi', x: -34, y: 392, rx: 18, ry: 20, a: .15, under: 1 }],
    trees: [{ x0: -95, x1: -50, y0: 0, y1: 440, n: 80, h: [14, 24] }, { x0: 62, x1: 85, y0: 0, y1: 440, n: 30, h: [14, 22] }, { x0: -50, x1: 30, y0: 424, y1: 440, n: 12 }] },
  { id: 'my8v2', course: 'alpine', relief: 1, name: 'Pulpit', par: 3, seed: 747, bearing: 330, exposure: 1.5, bank: 6, tee: [0, 0], cup: [8, 172], bounds: [-85, 85, -20, 225],
    note: 'The drop shot, a wedge from the pulpit rock 62 m above the green. The ball hangs in the air a long time, so the wind counts double. The river wraps round the right and the back; a gravel bar lies left.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[2, 138], [5, 152]], w: 20 }],
    lift: [{ type: 'profile', pts: [[-30, 66], [0, 66], [30, 65], [68, 60], [80, 30], [110, 12], [150, 5], [172, 4], [190, 3.6], [200, 2], [260, 2]] }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 8, y: 170, rx: 14, ry: 12, a: -.2, up: .3, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'swale', f0: -8, s0: -1, f1: 8, s1: 2, w: 3, h: .12 }, { t: 'set', g: .006 }] },
    layers: [{ s: 'waste', x: 0, y: 44, rx: 26, ry: 30 }, { s: 'water', pts: [[60, 90], [44, 168], [22, 198], [-85, 210]], w: 14, level: 'bed', mea: .3 }, { s: 'waste', x: -20, y: 166, rx: 9, ry: 17 }, { s: 'bunker', x: -5, y: 156, rx: 4, ry: 5 },
      { s: 'semi', x: 8, y: 170, rx: 20, ry: 18, a: -.2, under: 1 }],
    trees: [{ x0: -85, x1: -52, y0: 90, y1: 200, n: 30, h: [14, 22] }, { x0: 64, x1: 85, y0: 100, y1: 225, n: 14, h: [14, 22] }] },
  { id: 'my9v2', course: 'alpine', relief: 1, name: 'Couloir', par: 5, seed: 753, bearing: 210, exposure: 1.3, bank: 8, tee: [0, 0], cup: [-30, 494], bounds: [-100, 100, -20, 535],
    note: 'Home, 90 m down a couloir between two scree runs; the funnel feeds a drive back to the middle. Then over the glacier river to the green by the village, or lay up right of it and pitch 80 m.',
    fair: [{ pts: [[0, 60], [2, 160], [0, 260], [6, 340], [14, 410], [4, 446]], w: 34 }, { pts: [[0, 10], [0, 22]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 96], [0, 96], [20, 95], [60, 80], [120, 50], [200, 22], [290, 9], [400, 6], [470, 4], [476, 3.2], [482, 5], [496, 6], [560, 6.4]], k: .7 },
      { type: 'swale', pts: [[0, 40], [2, 160], [0, 280]], w: 40, h: 5 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -30, y: 492, rx: 13, ry: 12, a: .1, up: .3, tilt: [0, 0], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 7, h: .14 }, { t: 'runoff', side: -1, h: .2 }] },
    layers: [{ s: 'waste', x: -44, y: 140, rx: 14, ry: 90 }, { s: 'waste', x: 46, y: 140, rx: 14, ry: 90 }, { s: 'waste', pts: [[-110, 306], [-62, 380], [-40, 450], [-12, 474], [100, 484]], w: 18, org: .3 },
      { s: 'water', pts: [[-110, 300], [-56, 380], [-34, 450], [-6, 466], [100, 472]], w: 10, level: 'bed', mea: .3 }, { s: 'bunker', x: -12, y: 504, rx: 4, ry: 6 }, { s: 'semi', x: -30, y: 492, rx: 19, ry: 18, a: .1, under: 1 }],
    trees: [{ x0: -100, x1: -72, y0: 140, y1: 400, n: 50, h: [14, 24] }, { x0: 62, x1: 100, y0: 160, y1: 440, n: 50, h: [14, 24] }, { x0: -100, x1: -60, y0: 500, y1: 535, n: 14 }] },
  // ================== v11: Pebble Beach Golf Links (2026-12-02). All 18 real holes, traced from OpenStreetMap (golf=hole ways, greens, bunkers, fairways, natural=coastline and beach), heights from the USGS 3DEP 1 m DEM (EPQS: 9 points tee to green, a 13 m ring round each pin, cross-sections toward the sea). ==================
  // The Pacific is one polygon water layer per hole ('poly': the real coastline closed out to sea, with the Carmel beach), level -1 (the DEM's sea surface), its edge a cliff (bulk 2.6 m; the 18th's seawall 1.2 m).
  // On the coastal holes 'profile' heights are the DEM above the sea; inland the lowest point is 1 m. Lengths scaled into the playable band (0.92 of the real card; #7 up to 122 m, #9 and #10 down to 398 m). A dated pool from REAL_FROM.
  // Front nine (course 'pebble_front'): holes 1-9, par 36 (4-5-4-4-3-5-3-4-4), the cliffs of Stillwater Cove and Carmel Bay from 4 to 10.
  { id: 'pbf1', course: 'pebble_front', name: 'Del Monte', par: 4, seed: 1108, bearing: 51, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [79, 296], bounds: [-75, 155, -20, 346],
    note: "The opener leaves the Lodge and bends right round the trees. Keep the drive left of the corner bunkers; the small green is guarded by sand on the right and a long bunker short left.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [18, 214], [54.1, 262], [68.4, 281]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 1], [0, 1], [40.2, 1.2], [80.5, 1.7], [120.7, 2.7], [160.9, 3.7], [198.9, 4.6], [231.1, 5.1], [263.2, 6.1], [295.4, 7.2], [356, 7.2]] }],
    green: { x: 79, y: 296, rx: 12.4, ry: 8, a: .65, up: .2, tilt: [-.0034, .0061], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: 83.4, y: 281.3, rx: 3.8, ry: 3.4, a: 1.4 },
      { s: 'bunker', x: 92.7, y: 290.1, rx: 4.1, ry: 3.2, a: .81 },
      { s: 'bunker', x: 6.3, y: 218.3, rx: 7.9, ry: 5.1, a: .95 },
      { s: 'bunker', x: 28.7, y: 246.9, rx: 7.3, ry: 4.1, a: 1.2 },
      { s: 'bunker', x: 66.4, y: 303, rx: 2.6, ry: 2.2, a: .86 },
      { s: 'semi', x: 79, y: 296, rx: 19.4, ry: 15, a: .65, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 189.9], [52.6, 316]], w: 2.6 }],
    trees: [[38.5, 174, 4.6, 13.5, 0], [35.3, 168.5, 4.6, 14.6, 0], [43.8, 195.3, 4.6, 14.5, 0], [48.6, 195.2, 4.6, 12.8, 0], [-2.4, 224.6, 4.6, 14, 0], [-9.7, 218.3, 4.6, 14, 0], [10.6, 241.5, 4.6, 15.7, 0], [17.4, 247.8, 4.6, 12.2, 0], { x0: -71, x1: -45, y0: 10, y1: 316, n: 32, h: [12, 20] }, { x0: 125, x1: 151, y0: 10, y1: 316, n: 32, h: [12, 20] }] },
  { id: 'pbf2', course: 'pebble_front', name: 'Barranca', par: 5, seed: 1115, bearing: 101, exposure: 1.1, bank: 1, tee: [0, 0], cup: [-2, 433], bounds: [-79, 75, -20, 483],
    note: "A gentle par 5 heading for the sea. Fairway bunkers line the right of the drive; a barranca cuts across short of the narrow green, so lay up short of it or carry it all.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [-.5, 280], [-1.6, 340], [-2.6, 400], [-2.9, 415.2]], w: 29 }],
    lift: [{ type: 'profile', pts: [[-30, 4.4], [0, 4.4], [54.2, 3.5], [108.3, 2.4], [162.4, 1.1], [216.6, 1], [270.7, 1.5], [324.9, 2.4], [379, 1], [433.2, 4.4], [493, 4.4]] }, { type: 'swale', pts: [[-70, 371], [70, 369]], w: 9, h: 1.6 }],
    green: { x: -2, y: 433, rx: 12.4, ry: 8, a: 1.3, up: .2, tilt: [-.0051, .0048], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', pts: [[-70, 377], [-20, 369], [20, 374], [70, 367]], w: 5, level: 'bed', org: .2 },
      { s: 'bunker', x: 16.4, y: 194.2, rx: 8.5, ry: 6, a: 1.07 },
      { s: 'bunker', x: 21.7, y: 401.4, rx: 7.1, ry: 2.7, a: 2.02 },
      { s: 'bunker', x: 21.6, y: 224.1, rx: 8.2, ry: 4.3, a: 1.66 },
      { s: 'bunker', x: 8.5, y: 373.4, rx: 18.6, ry: 4.6, a: 2.98 },
      { s: 'bunker', x: 19, y: 256.9, rx: 12.7, ry: 4.8, a: 1.87 },
      { s: 'bunker', x: -15.1, y: 424.2, rx: 2.6, ry: 2.4, a: 1.53 },
      { s: 'bunker', x: 12, y: 429.6, rx: 2.6, ry: 2.2, a: 1.28 },
      { s: 'bunker', x: 6.1, y: 416, rx: 4.7, ry: 3.6, a: 2.83 },
      { s: 'semi', x: -2, y: 433, rx: 19.4, ry: 15, a: 1.3, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 249.7], [-28.4, 453]], w: 2.6 }],
    trees: [[-25.2, 357.6, 4.6, 13.4, 0], [21.6, 337.7, 4.6, 16.3, 0], [19.3, 348.4, 4.6, 12.3, 0], [20.4, 358.3, 4.6, 14.7, 0], [29.9, 357.2, 4.6, 12.9, 0], [28.8, 379.9, 4.6, 13.3, 0], [41.1, 480.5, 4.6, 16.2, 0], [42.7, 472.9, 4.6, 14.6, 0], [-44.4, 11.4, 4.6, 15.4, 0], [-44.4, -4.4, 4.6, 13, 0], [-47.8, 393.8, 4.6, 13.8, 0], [-38.3, 379.8, 4.6, 13.3, 0], [-37.4, 361, 4.6, 13.2, 0], [-38.3, 340.8, 4.6, 16.3, 0], [16.1, 457.7, 4.6, 12.8, 0], [7.5, 457.4, 4.6, 16.7, 0], [63.2, 440.7, 4.6, 16.5, 0], [57.9, 454.8, 4.6, 16.7, 0], [69.5, 448, 4.6, 12.5, 0], { x0: -75, x1: -49, y0: 10, y1: 453, n: 48, h: [12, 20] }, { x0: 45, x1: 71, y0: 10, y1: 453, n: 48, h: [12, 20] }] },
  { id: 'pbf3', course: 'pebble_front', name: 'Ocean Glimpse', par: 4, seed: 1122, bearing: 248, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [-58.5, 315.5], bounds: [-136, 75, -20, 366],
    note: "Down off the high ground, dogleg left past a cluster of bunkers, with the first glimpse of Stillwater Cove beyond. The green sits low with sand left and short.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [-30.7, 271.1], [-51.3, 303.4]], w: 27 }],
    lift: [{ type: 'profile', pts: [[-30, 14], [0, 14], [42, 11.5], [84.1, 9.6], [126.1, 7.5], [168.2, 4], [210.2, 3.9], [247.7, 1.8], [283.1, 1], [318.6, 1], [375.5, 1]] }],
    green: { x: -58.5, y: 315.5, rx: 11.1, ry: 8, a: -1.62, up: .2, tilt: [.0068, .0018], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: -44.4, y: 316.5, rx: 2.6, ry: 2.2, a: -2.15 },
      { s: 'bunker', x: 3.5, y: 194.7, rx: 4.4, ry: 2.4, a: -3.1 },
      { s: 'bunker', x: -44.2, y: 306.7, rx: 5, ry: 4.5, a: -1.1 },
      { s: 'bunker', x: -69.6, y: 305.4, rx: 4, ry: 2.6, a: -.91 },
      { s: 'bunker', x: 7.9, y: 172.6, rx: 5.9, ry: 3.5, a: -.52 },
      { s: 'bunker', x: 24.4, y: 226.7, rx: 7.3, ry: 6.1, a: -1.1 },
      { s: 'bunker', x: 12.1, y: 241.2, rx: 9.3, ry: 5, a: -1.44 },
      { s: 'bunker', x: -3.2, y: 257.1, rx: 17.4, ry: 4.2, a: -.95 },
      { s: 'semi', x: -58.5, y: 315.5, rx: 18.1, ry: 15, a: -1.62, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 222.8], [-83.6, 335.5]], w: 2.6 }],
    trees: [[-132.1, 284.7, 4.6, 16.4, 0], [70.1, 120.1, 4.6, 13, 0], [58.5, 100.6, 4.6, 13.3, 0], [-52.3, 151, 4.6, 13.9, 0], [-77.3, 157.3, 4.6, 12.8, 0], [-88.5, 160.7, 4.6, 14.6, 0], [-82.2, 164.1, 4.6, 13.9, 0], [-52.4, 228.5, 4.6, 15.7, 0], [-38.3, 200.4, 4.6, 15.1, 0], [-78.8, 202.3, 4.6, 12.3, 0], [61.3, 20, 4.6, 16.1, 0], [26, 28.7, 4.6, 15.1, 0], [33.3, 24.2, 4.6, 12.7, 0], [-35.9, 163.5, 4.6, 16.2, 0], [-25.3, 183.1, 4.6, 14.2, 0], [-28.3, 157.7, 4.6, 12, 0], [-26.7, 318.6, 4.6, 15.9, 0], [-32.1, 326.2, 4.6, 15.9, 0], [-40.3, 339.2, 4.6, 12.5, 0], [-7.4, 302.3, 4.6, 12.1, 0], [-87.3, 218.9, 4.6, 12.6, 0], [-81.2, 205.7, 4.6, 15.7, 0], [-95.2, 203.5, 4.6, 16.1, 0], [-110.8, 210.5, 4.6, 12.9, 0], [-107.6, 216.8, 4.6, 14.2, 0], [-80, 233.2, 4.6, 16.6, 0], [-72.1, 238.1, 4.6, 16.6, 0], [-91, 237.3, 4.6, 16.9, 0], [-89, 248.2, 4.6, 13.6, 0], [-77.5, 250.7, 4.6, 16.6, 0], [-97.7, 222.3, 4.6, 15, 0], [-105.9, 223.5, 4.6, 16.2, 0], [-117.5, 226.3, 4.6, 13.4, 0], [-31.8, 179.7, 4.6, 13.5, 0], [-104.1, 180.3, 4.6, 14.2, 0], [-95.8, 172.5, 4.6, 13.9, 0], [-33.6, 77.2, 4.6, 13.4, 0], [-28.8, 84.4, 4.6, 13.6, 0], { x0: -132, x1: -106, y0: 10, y1: 335, n: 35, h: [12, 20] }, { x0: 45, x1: 71, y0: 10, y1: 335, n: 35, h: [12, 20] }] },
  { id: 'pbf4', course: 'pebble_front', relief: 1, name: 'Stillwater', par: 4, seed: 1129, bearing: 113, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [12, 285.5], bounds: [-75, 87, -20, 336],
    note: "A short four along the top of Stillwater Cove: the cliff and the Pacific all down the right. Iron off the tee to the wide part, then a wedge to a tiny green ringed by sand.",
    fair: [{ pts: [[.2, 40], [1.8, 100], [3.4, 160], [5.2, 219.9], [9.9, 267.2]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 7.5], [0, 7.5], [35.7, 7.1], [71.4, 5.2], [107, 5.3], [142.7, 6.5], [178.4, 7.6], [214.1, 9.2], [249.6, 10.6], [285.1, 12.9], [345.5, 12.9]] }],
    green: { x: 12, y: 285.5, rx: 10.1, ry: 8, a: 1.33, up: .2, tilt: [.005, .0049], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[176.7, -420], [165.4, -394.5], [161.2, -376], [152.9, -300.3], [155.4, -226.2], [166.2, -175.1], [163.1, -136.1], [174.8, -125.6], [172.8, -103.1], [181.5, -85.2], [205.2, -57.2], [197.8, -44.5], [215.6, -35.6], [226.1, -17.4], [234.1, -22.8], [252.5, -19.5], [264.1, -11.1], [288, 12.8], [279.4, 20], [278.7, 30.6], [271.5, 31.5], [256.6, 8.7], [247.8, 9.5], [258.6, 22.1], [265.1, 33.4], [265.2, 37.6], [261.2, 43.7], [244, 43], [236.8, 28.4], [236.9, 19.9], [231.1, 8.7], [226.7, 7.1], [186.2, 31.4], [172.6, 31.7], [163.1, 34.4], [155.3, 26.8], [146.7, 32.5], [146.5, 46.2], [139.3, 51.3], [125.3, 39.6], [114.4, 44.3], [77.1, 80.6], [63.5, 103.8], [52, 135.8], [49.9, 157.4], [54.4, 165], [58.9, 209.1], [63.9, 335.1], [93, 403.1], [138.9, 470.6], [150, 481.6], [251.7, 506], [261.6, 505.6], [267.2, 503.4], [273.9, 496.9], [277.1, 482.7], [275.2, 469.5], [278.5, 461.6], [293.2, 463.3], [315.6, 460.5], [320.5, 462.6], [327.9, 470.4], [328.6, 475.4], [337.4, 479.2], [348.1, 474.5], [364.6, 461.4], [365.7, 454.1], [372.4, 447.6], [382.2, 447.2], [391.7, 454.4], [397.3, 466.1], [417.9, 482.9], [451.6, 498.9], [467, 500.9], [480.6, 505.2], [487, 513.2], [487, -420]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: -8.4, y: 204.3, rx: 5.5, ry: 3, a: 1.35 },
      { s: 'bunker', x: -23.8, y: 218.2, rx: 17.6, ry: 7.4, a: .99 },
      { s: 'bunker', x: -2.4, y: 161.2, rx: 14.1, ry: 4.9, a: 2.78 },
      { s: 'bunker', x: -18.4, y: 238.8, rx: 4, ry: 3.2, a: 1.48 },
      { s: 'bunker', x: -12.3, y: 253.5, rx: 6.3, ry: 4.4, a: 1.31 },
      { s: 'bunker', x: -1.1, y: 280.6, rx: 3.2, ry: 2.3, a: 1.5 },
      { s: 'bunker', x: 18.4, y: 262.2, rx: 11.5, ry: 3.7, a: 1.79 },
      { s: 'bunker', x: 25.2, y: 281.8, rx: 2.6, ry: 2.2, a: 1.32 },
      { s: 'bunker', x: 18.9, y: 300.3, rx: 2.6, ry: 2.2, a: 2.76 },
      { s: 'semi', x: 12, y: 285.5, rx: 17.1, ry: 15, a: 1.33, under: 1 },
      { s: 'path', pts: [[-22, 6], [-21.1, 216.5], [-12.1, 305.5]], w: 2.6 }],
    trees: [[39.9, 53.6, 4.6, 12.1, 0], [52.8, 35.6, 4.6, 13.4, 0], [39.4, 30.1, 4.6, 13.1, 0], [-56.5, 12.5, 4.6, 14, 0], [-56.7, 49.7, 4.6, 14.2, 0], [-38.9, 44.1, 4.6, 12, 0], [-52.7, 49, 4.6, 15.1, 0], [-44.5, 60.5, 4.6, 12, 0], [-28.6, 66.8, 4.6, 12.2, 0], [-26.3, 60.1, 4.6, 13.2, 0], [-33.9, 28.9, 4.6, 16.4, 0], [-35.9, 19.8, 4.6, 15.1, 0], [-23.2, 34, 4.6, 16.6, 0], [-23.1, 14.9, 4.6, 15, 0], [-29.2, 49.2, 4.6, 15.2, 0], [-22.7, 54.2, 4.6, 15.7, 0], [-54.8, 83.1, 4.6, 12.7, 0], [-66.2, 82.7, 4.6, 16.7, 0]] },
  { id: 'pbf5', course: 'pebble_front', relief: 1, name: 'Bluff', par: 3, seed: 1136, bearing: 141, exposure: 1.3, bank: 0, tee: [0, 0], cup: [0, 165.5], bounds: [-75, 75, -20, 216],
    note: "The cliff-top par 3: the Pacific right of the green the whole way. Bunkers short and left; anything right is on the rocks.",
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 14.2], [0, 14.2], [20.7, 13.8], [41.4, 13.3], [62.2, 13.3], [82.9, 12.6], [103.6, 11.8], [124.3, 12.6], [145.1, 12], [165.8, 12.6], [225.5, 12.6]] }],
    green: { x: 0, y: 165.5, rx: 12.1, ry: 8, a: 1.12, up: .2, tilt: [-.0069, .0012], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[387.8, -391], [373.7, -340.8], [352.9, -307.7], [358.4, -292.9], [346.2, -273.9], [345.6, -253.9], [353.6, -218.2], [341.2, -210.4], [352.9, -194.2], [353.8, -173.2], [363.3, -174.3], [378.2, -162.8], [384.6, -150.1], [394.7, -117.8], [383.8, -115.4], [378.2, -106.3], [371.4, -108.8], [368.8, -136], [360.6, -139.4], [364.3, -123.2], [364.8, -110.2], [363, -106.4], [356.6, -102.8], [341.7, -111.4], [342.1, -127.7], [346.1, -135.1], [346.2, -147.8], [343, -151.2], [295.8, -148.4], [283.6, -154.4], [274, -156.5], [270.6, -166.8], [260.3, -165.7], [253.8, -153.7], [245, -152.5], [238, -169.4], [226.2, -170.2], [176.3, -155.3], [153.6, -141], [128.6, -117.9], [116.7, -99.8], [117.2, -91], [100.7, -49.8], [51, 53.4], [46.8, 64.2], [45.1, 75.8], [41.3, 138], [50.7, 219.1], [55.4, 233.9], [134.3, 302.6], [143.2, 306.8], [149.3, 307.5], [158.2, 304.8], [167.6, 293.7], [172, 281.1], [178.6, 275.6], [190.9, 284], [212, 291.8], [215.3, 295.9], [218.3, 306.3], [216.6, 311], [222.7, 318.5], [234.3, 319.3], [255, 315.3], [259.3, 309.3], [268.3, 306.7], [277.2, 310.9], [282.3, 321.7], [281.8, 334.6], [292.4, 359], [314.8, 388.9], [327.5, 397.7], [337.6, 407.9], [339.9, 419.7], [309.4, 441.1], [295.5, 439.9], [285.4, 441.1], [279.4, 444.9], [271.6, 444.5], [255.5, 454], [243.3, 454.9], [230.6, 461.8], [221.6, 464.5], [214.4, 464.5], [188.2, 457.2], [174.3, 447], [166.6, 453.4], [166, 461.7], [151.5, 462], [144.9, 465.2], [119.9, 470.6], [109.4, 484.8], [94.4, 475.4], [85.5, 478.1], [81.6, 475.6], [63.6, 435.2], [45.6, 439.9], [36.3, 445.5], [13.6, 466.7], [12.3, 481.6], [-7.8, 499.1], [-15.5, 516.8], [-17.7, 539], [-14.8, 565.3], [-40.2, 596.6], [-44.5, 607.5], [-45.2, 616], [475, 616], [475, -420], [401.7, -420]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: 9.6, y: 182.5, rx: 2.8, ry: 2.5, a: 1.52 },
      { s: 'bunker', x: 4.7, y: 150.9, rx: 2.6, ry: 2.2, a: 1.35 },
      { s: 'bunker', x: -11.4, y: 174.2, rx: 2.6, ry: 2.2, a: 1.03 },
      { s: 'bunker', x: 14.5, y: 174.7, rx: 2.6, ry: 2.2, a: 1.45 },
      { s: 'semi', x: 0, y: 165.5, rx: 19.1, ry: 15, a: 1.12, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 165.8], [-26.1, 185.5]], w: 2.6 }],
    trees: [] },
  { id: 'pbf6', course: 'pebble_front', relief: 1, name: 'Arrowhead Point', par: 5, seed: 1143, bearing: 204, exposure: 1.3, bank: 1, tee: [0, 0], cup: [1.5, 436.5], bounds: [-75, 79, -20, 487],
    note: "The cliff-side par 5. The drive runs along the bluff with the ocean right, then the hole climbs steeply up onto Arrowhead Point to a green on the edge, sea right and behind.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [.9, 280], [1.8, 340], [2.7, 400], [2.9, 419.3]], w: 29 }],
    lift: [{ type: 'profile', pts: [[-30, 23.9], [0, 23.9], [54.7, 19.9], [109.4, 15.2], [164.1, 12], [218.8, 9.3], [273.4, 7.3], [382.8, 17.7], [437.5, 18.8], [496.5, 18.8]] }],
    green: { x: 1.5, y: 436.5, rx: 11, ry: 8.2, a: -1.8, up: .2, tilt: [.0038, .0056], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[475.7, 342.8], [469.6, 338.8], [470.4, 321.6], [479, 317.4], [479, 224.5], [467.9, 224.1], [462.8, 216.8], [474.6, 202.9], [470, 192], [433.9, 154.4], [410.8, 140.7], [378.9, 129], [357.3, 126.8], [349.7, 131.2], [305.6, 135.4], [190.9, 138.3], [179.5, 139.6], [168.4, 143.4], [111.3, 168.3], [43.5, 213.8], [32.4, 224.7], [7.4, 326.3], [7.7, 336.2], [9.9, 341.9], [16.3, 348.6], [30.5, 351.9], [43.8, 350], [51.6, 353.4], [49.9, 368.1], [52.5, 390.5], [50.4, 395.3], [42.5, 402.7], [37.5, 403.4], [33.6, 412.2], [38.3, 422.9], [51.3, 439.5], [58.6, 440.6], [65, 447.3], [65.4, 457.2], [58.1, 466.6], [46.3, 472.1], [29.5, 492.7], [13.2, 526.3], [11.1, 541.6], [6.7, 555.3], [-2.8, 562.7], [-35.8, 545.4], [-41, 532.4], [-46.6, 524], [-52.8, 520.4], [-56, 513.3], [-71.8, 503.3], [-78.2, 492.8], [-90.2, 484.7], [-96.6, 478], [-100, 471.6], [-105.5, 445], [-102.7, 427.9], [-111.9, 424], [-119.5, 427.2], [-126.5, 414.5], [-132.3, 410], [-148.6, 390.3], [-166, 387.4], [-164.5, 369.8], [-171, 363.1], [-170.5, 358.5], [-142.9, 324], [-155.2, 310.2], [-164.5, 304.5], [-193.7, 294], [-207.5, 299.6], [-232.3, 289.7], [-251.6, 291], [-272.4, 299.2], [-294.4, 313.8], [-333.8, 305.4], [-345.5, 306.7], [-359.4, 312.4], [-360.1, 321.5], [-381.1, 363.6], [-385.4, 364.8], [-375.8, 374.9], [-371.1, 374.9], [-352.2, 385.2], [-355.5, 392.5], [-365.7, 394.6], [-383.9, 393.4], [-396.9, 394.6], [-405.1, 391.9], [-404.4, 358.4], [-415.4, 358.5], [-427.2, 368.9], [-434.5, 379.1], [-442.9, 382.1], [-448.7, 379.5], [-446.4, 372.8], [-456.5, 368.9], [-455.9, 349.6], [-475, 342.1], [-475, 887], [479, 887], [479, 342.7]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: -12.5, y: 435.6, rx: 2.6, ry: 2.2, a: -1.9 },
      { s: 'bunker', x: -25, y: 397.9, rx: 6.6, ry: 4.2, a: -1.94 },
      { s: 'bunker', x: 13.2, y: 430.6, rx: 2.6, ry: 1.6, a: -2.22 },
      { s: 'bunker', x: 13.6, y: 418.9, rx: 5.8, ry: 3.6, a: -1.77 },
      { s: 'bunker', x: -37.5, y: 357.9, rx: 20, ry: 4.3, a: -1.76 },
      { s: 'bunker', x: -26.9, y: 234.4, rx: 8.5, ry: 5.7, a: -1.78 },
      { s: 'bunker', x: -26.6, y: 252, rx: 10, ry: 4.8, a: -2.34 },
      { s: 'bunker', x: -33.6, y: 262.6, rx: 3.7, ry: 2.9, a: -1.22 },
      { s: 'bunker', x: -24.9, y: 271.6, rx: 6.9, ry: 4.7, a: -2 },
      { s: 'bunker', x: -28.2, y: 284.3, rx: 5.9, ry: 3.6, a: -2.39 },
      { s: 'semi', x: 1.5, y: 436.5, rx: 18, ry: 15.2, a: -1.8, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 222.1], [-23.5, 456.7]], w: 2.6 }],
    trees: [[25.8, 20.5, 4.6, 14.1, 0]] },
  { id: 'pbf7', course: 'pebble_front', relief: 1, name: 'Pacific Drop', par: 3, seed: 1150, bearing: 174, exposure: 1.3, bank: 0, tee: [0, 0], cup: [.5, 121.5], bounds: [-75, 76, -20, 172],
    note: "The famous little par 3 tumbling down to a green on the tip of the point, the Pacific on three sides and sand all round. A wedge, but the wind off Carmel Bay picks the club.",
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 16.6], [0, 16.6], [15.2, 15.6], [30.5, 14.5], [45.7, 12.6], [61, 11], [76.2, 8.8], [91.5, 7.4], [106.7, 7.9], [122, 7.7], [181.5, 7.7]] }],
    green: { x: .5, y: 121.5, rx: 11.5, ry: 8.8, a: -1.73, up: .2, tilt: [-.0066, -.0024], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[465.1, -407.2], [452.2, -401], [446.4, -408.7], [452.2, -420], [442.9, -420], [440, -415], [435.1, -412], [425.4, -412.6], [421.5, -420], [-66.5, -420], [-103.7, -369.2], [-151.7, -271], [-157.1, -250.9], [-117.8, -116.6], [-110.9, -105.4], [-104.5, -100.3], [-92.5, -96.8], [-74, -102.5], [-59.9, -113.5], [-48.5, -115], [-40.6, -96.7], [-22.6, -72.6], [-21.8, -65.5], [-25.9, -51.7], [-31.2, -47.6], [-29.8, -34.8], [-17.3, -25.5], [9, -15.1], [18.1, -18.7], [30.1, -15.2], [37.1, -4], [35.1, 11.8], [25.1, 26], [21.2, 42], [19.4, 61.2], [23.1, 111], [31.1, 130.1], [35.1, 148.9], [29.1, 163.9], [-20.7, 166], [-35.4, 154.5], [-47.6, 148.6], [-57.2, 148.5], [-65.6, 142.4], [-90.7, 141.5], [-105.1, 133.7], [-124.4, 132.3], [-136.4, 128.9], [-144.6, 123.7], [-168.8, 96.6], [-177.1, 75], [-190.3, 76.6], [-197, 85.5], [-213.6, 75.5], [-223.3, 74.2], [-255.4, 62.3], [-277.5, 70.7], [-287.6, 49.3], [-299.6, 45.8], [-302.1, 40.2], [-293.8, -6.1], [-293.3, -18.3], [-316.9, -26], [-331.5, -26.4], [-372.3, -18.9], [-384.6, -3.1], [-419.9, 2.1], [-441.3, 16.5], [-459.9, 39.9], [-475, 70.5], [-475, 572], [476, 572], [476, -403.1]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: 5.7, y: 102.3, rx: 7.3, ry: 5, a: -2.2 },
      { s: 'bunker', x: -16.2, y: 113.7, rx: 6.5, ry: 5.5, a: -1.84 },
      { s: 'bunker', x: 15, y: 120.7, rx: 2.6, ry: 2.2, a: -1.83 },
      { s: 'bunker', x: 10, y: 134.9, rx: 5.8, ry: 2.4, a: 2.18 },
      { s: 'bunker', x: -.2, y: 138.5, rx: 2.6, ry: 2.2, a: -2.45 },
      { s: 'semi', x: .5, y: 121.5, rx: 18.5, ry: 15.8, a: -1.73, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 122], [-25, 142.3]], w: 2.6 }],
    trees: [] },
  { id: 'pbf8', course: 'pebble_front', relief: 1, name: 'Chasm', par: 4, seed: 1157, bearing: 49, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [58, 345], bounds: [-75, 133, -20, 395],
    note: "The great second shot in golf. Drive up to the cliff top (the blind tee shot runs out of land), then carry the ocean chasm to a small green sloping hard toward the sea, 20 m above the surf.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [11.4, 218.1], [31.3, 274.7], [50.5, 329.3]], w: 33 }],
    lift: [{ type: 'profile', pts: [[-30, 7.5], [0, 7.5], [44.5, 10.1], [89.1, 14.3], [133.6, 18.1], [178.1, 19.6], [220.6, 19.7], [304.6, 13.1], [346.6, 16.7], [405, 16.7]] }],
    green: { x: 58, y: 345, rx: 9.8, ry: 8.4, a: .56, up: .2, tilt: [-.001, .0069], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[-475, 202.1], [-348.8, 257.2], [-275, 260.9], [-194.1, 249.4], [-179.4, 244.3], [-112.7, 163.7], [-108.7, 154.7], [-108.2, 148.6], [-111.1, 139.8], [-122.4, 130.7], [-135.2, 126.6], [-140.8, 120.1], [-132.8, 107.6], [-125.4, 86.3], [-121.4, 82.9], [-111.1, 79.7], [-106.4, 81.2], [-99, 75], [-98.5, 63.3], [-103.1, 42.7], [-109.1, 38.6], [-112, 29.7], [-108, 20.6], [-97.4, 15.3], [-84.4, 15.5], [-60.3, 4.3], [-31, -18.9], [-22.5, -31.8], [-12.6, -42.1], [-.8, -44.7], [21.4, -14.8], [20.4, -.9], [21.9, 9.1], [25.9, 15.1], [25.6, 22.9], [35.6, 38.8], [36.7, 50.9], [44, 63.5], [46.9, 72.3], [47.2, 79.6], [40.5, 105.9], [30.6, 120.1], [37.2, 127.6], [45.5, 128], [46.2, 142.5], [49.5, 149], [55.6, 173.9], [70.1, 184], [61, 199.3], [63.9, 208.1], [61.5, 212], [21.7, 231.1], [26.8, 248.9], [32.6, 258.1], [54.4, 280.2], [69.3, 281.2], [87.3, 300.9], [105.2, 308.1], [127.5, 309.8], [153.7, 306.2], [185.6, 330.8], [196.6, 334.8], [211.7, 335.6], [216.2, 327.7], [253.4, 299], [257.8, 299.7], [253.5, 286.5], [249.3, 284.5], [236.7, 267], [242.9, 261.8], [253, 264.3], [268.9, 273.4], [281.1, 277.9], [287.3, 283.9], [272.2, 313.8], [282.1, 318.5], [297.2, 314.2], [308.3, 308.3], [317.1, 309.2], [321.2, 314], [316.2, 319.1], [323.7, 327], [314.7, 344], [338.6, 369.2], [351.7, 362.2], [383.4, 368.8], [394.5, 363.9], [413.7, 362], [424.3, 350.9], [437.9, 349.7], [466.7, 384.2], [482.8, 379.5], [497.6, 386.7], [514.3, 386.7], [533, 383.2], [533, -420], [-475, -420]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: 33.3, y: 309.4, rx: 9.1, ry: 3.2, a: .15 },
      { s: 'bunker', x: 69.4, y: 336.3, rx: 2.6, ry: 2.2, a: .67 },
      { s: 'bunker', x: 31.4, y: 337.3, rx: 7.9, ry: 4.7, a: .65 },
      { s: 'bunker', x: 28, y: 267, rx: 16.2, ry: 7.6, a: 1.01 },
      { s: 'bunker', x: 80.6, y: 312, rx: 20, ry: 8.2, a: .43 },
      { s: 'semi', x: 58, y: 345, rx: 16.8, ry: 15.4, a: .56, under: 1 },
      { s: 'path', pts: [[-22, 6], [-11.9, 225.7], [34.2, 365.4]], w: 2.6 }],
    trees: [[130, 353.6, 4.6, 12.8, 0]] },
  { id: 'pbf9', course: 'pebble_front', relief: 1, name: 'Carmel', par: 4, seed: 1164, bearing: 129, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [39.5, 392.5], bounds: [-75, 116, -20, 443],
    note: "A long par 4 along the bluffs above Carmel Beach, the fairway tilting toward the cliff on the right. The green sits right on the edge with a bunker short.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [9.3, 278.8], [25, 336.7], [35.3, 374.6]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 21.7], [0, 21.7], [49.7, 19.3], [99.5, 18.8], [149.2, 17.3], [199, 18.4], [248.6, 18.3], [296.6, 12.6], [344.6, 11.5], [392.6, 10.6], [452.5, 10.6]] }],
    green: { x: 39.5, y: 392.5, rx: 9.5, ry: 8.6, a: 1.98, up: .2, tilt: [-.0043, .0055], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[51.8, -420], [32.3, -342.1], [31.4, -321.3], [39.7, -265.8], [63.3, -195.9], [70.2, -183.8], [152.8, -138], [161.4, -136], [166.9, -136.5], [174.3, -140.5], [180.5, -152.1], [182, -164.1], [186.8, -170.2], [199.2, -165.1], [219.3, -162.2], [223, -159.2], [227.6, -150.6], [227, -146.1], [233.8, -140.6], [244.2, -142.1], [261.7, -149.6], [264.3, -155.7], [271.7, -159.7], [280.4, -157.6], [286.9, -149.1], [288.9, -137.6], [302.8, -118], [328.2, -95.9], [341.1, -90.5], [352, -83.4], [356.2, -73.4], [333.4, -48.8], [320.9, -47.3], [312.2, -44.3], [307.6, -39.8], [300.7, -38.7], [288.2, -27.3], [277.6, -24.2], [260.3, -11.7], [253.9, -10.2], [229.5, -11.7], [215.3, -18.2], [209.7, -11.1], [210.7, -3.7], [198, -.6], [171.8, 12.9], [165.1, 27.4], [150.1, 22], [142.7, 26], [138.9, 24.5], [115.3, -7.7], [100.4, -.2], [93.2, 6.5], [77.2, 29.5], [78.8, 42.9], [64.4, 62.1], [61, 79.2], [63.2, 99.2], [70.7, 121.9], [54.2, 154.2], [52.5, 164.7], [54.2, 178.2], [62, 180.9], [93.7, 209.1], [93.7, 213.1], [104.7, 207.1], [105.8, 203.1], [119.3, 189], [124.9, 193.6], [124.3, 203], [116.9, 230.2], [112.7, 236.7], [83.7, 228.2], [81.1, 237.8], [87.4, 250.5], [94.5, 259.3], [95.2, 267.3], [91.6, 271.7], [86.3, 268.1], [80.5, 276.1], [63.9, 270.9], [45.6, 296.3], [54, 306.8], [53.3, 336], [59.6, 345], [64.4, 361.7], [76, 369.3], [79.3, 381.1], [53.5, 412.4], [60.4, 425.9], [56.5, 440.2], [59.2, 455], [67.6, 476.5], [76.7, 493.6], [97.7, 523.7], [114.3, 528.1], [125, 540.2], [135.3, 557.4], [142.4, 577.4], [144.1, 592.3], [170.5, 619.4], [175.7, 632.8], [183.4, 664.9], [202.2, 654.6], [212.5, 678.7], [233.4, 746.5], [275.5, 819.9], [306.3, 784.3], [343.9, 843], [516, 843], [516, -420]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: 12.4, y: 54.9, rx: 5.1, ry: 2.6, a: .77 },
      { s: 'bunker', x: 6.1, y: 42.6, rx: 5, ry: 2.8, a: .99 },
      { s: 'bunker', x: -25.2, y: 233.6, rx: 8.2, ry: 4.6, a: 1.49 },
      { s: 'bunker', x: -1.7, y: 312.9, rx: 8.7, ry: 5.4, a: 3.01 },
      { s: 'bunker', x: 3.9, y: 322.5, rx: 5.6, ry: 3.7, a: 2.9 },
      { s: 'bunker', x: 30.1, y: 380.6, rx: 4.2, ry: 2.9, a: 2.98 },
      { s: 'semi', x: 39.5, y: 392.5, rx: 16.5, ry: 15.6, a: 1.98, under: 1 },
      { s: 'path', pts: [[-22, 6], [11.9, 384.3], [16, 413.1]], w: 2.6 }],
    trees: [[-52.7, 126.3, 4.6, 17, 0], [-45.9, 122.3, 4.6, 12.6, 0], [-43.6, 116.2, 4.6, 15.4, 0], [24.7, 108.8, 4.6, 16.3, 0], [36.4, 112.3, 4.6, 13.7, 0], [-29.3, 430.4, 4.6, 13.1, 0], [-25, 419.9, 4.6, 16.7, 0], [-32.1, 408.8, 4.6, 13.7, 0], [-27.6, 410.4, 4.6, 15, 0], [-28, 406.4, 4.6, 15.2, 0], [-13.1, 439.6, 4.6, 14.1, 0], [-17.1, 430.3, 4.6, 13.2, 0]] },
  // Back nine (course 'pebble'): holes 10-18, par 36 (4-4-3-4-5-4-4-3-5): the Carmel bluffs on 10, inland 11-16, then Hourglass and Seawall along the bay.
  { id: 'pb1', course: 'pebble', relief: 1, name: 'Surfline', par: 4, seed: 1171, bearing: 151, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [43, 392.5], bounds: [-75, 118, -20, 443],
    note: "The back nine opens along the Carmel bluffs again: a long four with the beach and surf below on the right and the fairway sloping to the cliff. Bunkers left of the landing and by the green.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [7.8, 278.9], [24.9, 336.4], [36.3, 374.8]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 16.6], [0, 16.6], [49.8, 14.6], [99.5, 9.4], [149.3, 11.5], [199, 11.9], [248.8, 12.8], [296.7, 10.8], [344.4, 9.3], [392.1, 9.7], [452.5, 9.7]] }],
    green: { x: 43, y: 392.5, rx: 11.2, ry: 8, a: 1.64, up: .2, tilt: [-.0053, .0045], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[497.6, -204.1], [484.7, -207.7], [474.9, -208.3], [468.6, -205.7], [461.3, -207.4], [444.4, -201.1], [432.7, -202.4], [410.6, -197], [403.7, -198.1], [380.2, -209.5], [368.8, -221.5], [360.5, -216.8], [358.5, -209.1], [344.7, -211.2], [337.9, -209.3], [313.4, -208.4], [301, -196.8], [288.4, -208.2], [279.5, -207.2], [276.3, -210.2], [266.1, -251.4], [248.3, -250.1], [238.5, -246.3], [213.5, -230.1], [209.7, -216.3], [187.7, -203.1], [177.5, -187.7], [171.6, -167], [169.9, -141.7], [140.5, -116.4], [134.7, -106.8], [131, -92.8], [137.5, -87], [157.4, -46.4], [155.8, -42.5], [169.1, -43.9], [171.8, -47.5], [190.7, -55.9], [194.4, -49.1], [190.1, -40.1], [171.8, -16.2], [165, -11.6], [139.8, -31.6], [133.5, -23.2], [134.5, -8.1], [138, 3.4], [135.5, 11.6], [130.2, 14.5], [126.3, 8.8], [117.5, 14.3], [103.1, 2.5], [74.8, 20.2], [78.9, 33.9], [66.5, 62.4], [69, 73.8], [67, 92.3], [75.5, 104.4], [74, 117.4], [35.9, 137.9], [37.2, 153.9], [27.6, 166.5], [24.4, 182.2], [24, 206.7], [26.1, 227.3], [34.7, 265.4], [49.2, 276.4], [55, 292.7], [58.2, 313.7], [57.1, 336.4], [52.8, 351.8], [67.9, 389.1], [67.6, 404.4], [62.3, 439.2], [85, 436.5], [85.4, 464.5], [78.8, 539.7], [90.7, 629.1], [135.4, 606.3], [147.1, 671.8], [159.8, 727.8], [184.3, 797.3], [197, 843], [518, 843], [518, -213.6]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: -25.9, y: 245.7, rx: 7.3, ry: 3.2, a: 1.34 },
      { s: 'bunker', x: -18, y: 270.8, rx: 12.3, ry: 8.3, a: 1.35 },
      { s: 'bunker', x: -7.1, y: 292.6, rx: 4.8, ry: 4.2, a: 2.31 },
      { s: 'bunker', x: 23.6, y: 390, rx: 7.7, ry: 5.3, a: 1.82 },
      { s: 'bunker', x: 44.2, y: 409.1, rx: 2.6, ry: 2.2, a: 2.93 },
      { s: 'semi', x: 43, y: 392.5, rx: 18.2, ry: 15, a: 1.64, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 252.6], [17.8, 412.5]], w: 2.6 }],
    trees: [[-53.2, 170.6, 4.6, 16.4, 0], [-62.4, 133.9, 4.6, 16.9, 0], [-52.9, 122.1, 4.6, 13, 0], [-44.5, 113.6, 4.6, 16.3, 0], [-47, 99.8, 4.6, 12.4, 0], [-43.2, 103.1, 4.6, 13.9, 0], [-42, 99, 4.6, 15, 0], [-53.4, 145.8, 4.6, 15.6, 0], [-40.7, 137.8, 4.6, 15.5, 0], [-40.9, 127, 4.6, 16.7, 0], [-71.6, 227.1, 4.6, 12.1, 0]] },
  { id: 'pb2', course: 'pebble', relief: 1, name: 'Inland', par: 4, seed: 1178, bearing: 20, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [22, 321], bounds: [-76, 98, -20, 371],
    note: "Away from the sea and up the hill. A blind drive over the rise, then a short iron to a small green that slopes from back to front, bunkered right and short left.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [-.1, 220], [11.8, 278.6], [18.1, 305]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 11.1], [0, 11.1], [40.6, 14.2], [81.3, 16.9], [121.9, 20.2], [162.6, 23.9], [203.2, 26.3], [243.4, 28], [283, 29.9], [322.5, 32.6], [381, 32.6]] }],
    green: { x: 22, y: 321, rx: 11, ry: 8, a: .75, up: .2, tilt: [.0036, .006], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[-470, 180.3], [-451.8, 180.3], [-438.9, 178.3], [-430.6, 180.4], [-429, 213.9], [-418.1, 213.1], [-407, 201.9], [-400.3, 191.3], [-392.2, 187.8], [-386.3, 189.9], [-388.1, 196.8], [-377.7, 200], [-377.1, 219.3], [-343.9, 229.4], [-336, 216.8], [-305.1, 207], [-297.9, 197.3], [-282.1, 186.2], [-278.3, 171.3], [-267.1, 163.6], [-225, 179.4], [-213.3, 167.4], [-196.9, 166.3], [-182.4, 158.1], [-162.9, 141.7], [-148.2, 126], [-124.2, 93.2], [-125.4, 74.2], [-116.7, 58.6], [-102.3, 41.6], [-83.8, 27], [-68.8, 19.8], [-49.9, -17.6], [-37.7, -27.8], [-6.8, -47.4], [-24.4, -63.4], [-2.8, -82.9], [60.8, -129.2], [122.7, -199.7], [74.3, -219.1], [117.6, -273.1], [152.8, -321.4], [190.6, -388.2], [211.6, -420], [-476, -420], [-476, 181.9]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: -21.5, y: 153.8, rx: 12.2, ry: 6.5, a: -.81 },
      { s: 'bunker', x: 15.7, y: 290.4, rx: 5.5, ry: 4.2, a: .69 },
      { s: 'bunker', x: 29.6, y: 309.6, rx: 2.6, ry: 2.2, a: .77 },
      { s: 'bunker', x: 32.1, y: 333.2, rx: 3.2, ry: 1.8, a: -.86 },
      { s: 'bunker', x: 14.2, y: 332.5, rx: 2.6, ry: 2.2, a: .68 },
      { s: 'semi', x: 22, y: 321, rx: 18, ry: 15, a: .75, under: 1 },
      { s: 'path', pts: [[22, 6], [25.9, 228.5], [47, 341]], w: 2.6 }],
    trees: [[-59.5, 191.1, 4.6, 13.8, 0], [-47.1, 201.9, 4.6, 13, 0], [-55.8, 217, 4.6, 12.4, 0], [33.5, 109, 4.6, 13.5, 0], [39.2, 118.8, 4.6, 12.8, 0]] },
  { id: 'pb3', course: 'pebble', name: 'Shallows', par: 3, seed: 1185, bearing: 287, exposure: 1.1, bank: 0, tee: [0, 0], cup: [0, 176], bounds: [-75, 75, -20, 226],
    note: "A long par 3 to the shallowest green on the course, sand front left and right. Long is no good; short is in the sand.",
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 9.9], [0, 9.9], [22.2, 7.7], [44.3, 6.3], [66.5, 4.5], [88.6, 3.6], [110.8, 3.1], [132.9, 2.4], [155.1, 1.3], [177.2, 1], [236, 1]] }],
    green: { x: 0, y: 176, rx: 9.5, ry: 8, a: -.61, up: .2, tilt: [-.0031, -.0063], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: -1.1, y: 121, rx: 7.4, ry: 4.8, a: -2.52 },
      { s: 'bunker', x: 13, y: 155.4, rx: 7, ry: 3.5, a: -1.63 },
      { s: 'bunker', x: -9.6, y: 165.5, rx: 4.6, ry: 3.1, a: -.56 },
      { s: 'bunker', x: 3.6, y: 191.6, rx: 5, ry: 3, a: -.25 },
      { s: 'bunker', x: 13, y: 181, rx: 2.6, ry: 2.2, a: -1.45 },
      { s: 'semi', x: 0, y: 176, rx: 16.5, ry: 15, a: -.61, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 177.2], [-23.5, 196]], w: 2.6 }],
    trees: [{ x0: -71, x1: -45, y0: 10, y1: 196, n: 19, h: [12, 20] }, { x0: 45, x1: 71, y0: 10, y1: 196, n: 19, h: [12, 20] }] },
  { id: 'pb4', course: 'pebble', name: 'Sidehill', par: 4, seed: 1192, bearing: 304, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [3.5, 375.5], bounds: [-75, 79, -20, 426],
    note: "A four bending gently uphill past the bunkers on the right. The green is steep from back to front: stay below the hole.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [.4, 280], [1.4, 340], [1.6, 354.5]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 6], [0, 6], [46.7, 3.4], [93.4, 2.6], [140.1, 2.3], [186.8, 1], [233.5, 2.1], [280.2, 3.8], [326.9, 4.7], [373.6, 6.1], [435.5, 6.1]] }],
    green: { x: 3.5, y: 375.5, rx: 10.9, ry: 9.1, a: -2.48, up: .2, tilt: [.0049, .005], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: 19.1, y: 251.2, rx: 4.7, ry: 3.7, a: .54 },
      { s: 'bunker', x: 19.8, y: 262, rx: 3.7, ry: 3.4, a: .25 },
      { s: 'bunker', x: 14.2, y: 271.5, rx: 5.9, ry: 4.9, a: .33 },
      { s: 'bunker', x: 13, y: 335.4, rx: 3.4, ry: 2.7, a: -.25 },
      { s: 'bunker', x: 16.1, y: 342.9, rx: 4.3, ry: 2.8, a: -.4 },
      { s: 'bunker', x: -10.1, y: 365.4, rx: 5.2, ry: 2.9, a: -1.05 },
      { s: 'bunker', x: 14.1, y: 363.3, rx: 2.6, ry: 2.5, a: -1.89 },
      { s: 'semi', x: 3.5, y: 375.5, rx: 17.9, ry: 16.1, a: -2.48, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 258.5], [-21.4, 396.6]], w: 2.6 }],
    trees: [[29.6, 124, 4.6, 16.2, 0], [44.5, 121.5, 4.6, 13, 0], [61.2, 149.6, 4.6, 14.2, 0], [46.8, 232.3, 4.6, 16.5, 0], [-16.6, 396.9, 4.6, 16.5, 0], [-18.6, 403.9, 4.6, 13.5, 0], [-60, 42.8, 4.6, 15.4, 0], [-63.2, 58.2, 4.6, 14.2, 0], [-67, 70.1, 4.6, 13.3, 0], [-58.2, 81.7, 4.6, 14.7, 0], [-63.2, 80.5, 4.6, 16.1, 0], [-62.5, 84.8, 4.6, 13.9, 0], [-74, 36, 4.6, 12, 0], { x0: -71, x1: -45, y0: 10, y1: 395, n: 41, h: [12, 20] }, { x0: 49, x1: 75, y0: 10, y1: 395, n: 41, h: [12, 20] }] },
  { id: 'pb5', course: 'pebble', name: 'Uphill Haul', par: 5, seed: 1199, bearing: 316, exposure: 1.1, bank: 1, tee: [0, 0], cup: [166, 415], bounds: [-75, 244, -20, 465],
    note: "The longest hole: a par 5 that climbs and turns right. Lay up past the corner bunkers; the elevated green has a deep bunker in front and falls away at the back.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [21.6, 271], [64.2, 313.3], [106.7, 355.6], [149.3, 397.9], [154.8, 403.4]], w: 34 }],
    lift: [{ type: 'profile', pts: [[-30, 1.6], [0, 1.6], [60.9, 3], [121.7, 3.1], [182.5, 2.6], [243.4, 1], [288.1, 2.4], [331, 4.4], [373.9, 7.4], [416.8, 12.1], [475, 12.1]] }],
    green: { x: 166, y: 415, rx: 10.4, ry: 9, a: -1.77, up: .2, tilt: [.0069, -.0009], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: -45.6, y: 197.4, rx: 6.5, ry: 3.8, a: -1.75 },
      { s: 'bunker', x: -41.4, y: 221.3, rx: 4.3, ry: 3, a: -1.98 },
      { s: 'bunker', x: -26.4, y: 239.6, rx: 4.9, ry: 3.3, a: -1.77 },
      { s: 'bunker', x: 9.3, y: 183.4, rx: 20, ry: 5.2, a: -1.75 },
      { s: 'bunker', x: 14.2, y: 233.7, rx: 11.3, ry: 5.2, a: -1.78 },
      { s: 'bunker', x: 151.2, y: 411, rx: 2.6, ry: 2.9, a: .22 },
      { s: 'bunker', x: 170.1, y: 398.5, rx: 5.8, ry: 3.7, a: .47 },
      { s: 'bunker', x: 89.2, y: 280.5, rx: 3.1, ry: 3.1, a: -1.61 },
      { s: 'bunker', x: 81.7, y: 274.1, rx: 2.7, ry: 2.2, a: -2.28 },
      { s: 'bunker', x: 76.3, y: 260.6, rx: 3.6, ry: 2.2, a: -1.89 },
      { s: 'semi', x: 166, y: 415, rx: 17.4, ry: 16, a: -1.77, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 249.5], [141.6, 436]], w: 2.6 }],
    trees: [[41.8, 198.9, 4.6, 16.3, 0], [177.1, 394.8, 4.6, 16.1, 0], [32.3, 385.3, 4.6, 14, 0], [-70.3, -1.1, 4.6, 16.6, 0], [-53.9, -9.6, 4.6, 15.9, 0], { x0: -71, x1: -45, y0: 10, y1: 435, n: 46, h: [12, 20] }, { x0: 214, x1: 240, y0: 10, y1: 435, n: 46, h: [12, 20] }] },
  { id: 'pb6', course: 'pebble', name: 'Monterey', par: 4, seed: 1206, bearing: 310, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [-4.5, 334], bounds: [-81, 76, -20, 384],
    note: "Straight downhill between the pines, a cluster of bunkers left of the drive. The green is small, with sand left and right.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [0, 220], [-2.4, 279.9], [-4.3, 315.1]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 14], [0, 14], [41.7, 11.3], [83.4, 10.1], [125.1, 8.9], [166.8, 7.2], [208.5, 4.4], [250.2, 2.4], [291.9, 1], [333.5, 1.1], [394, 1.1]] }],
    green: { x: -4.5, y: 334, rx: 9.5, ry: 8.4, a: -2.13, up: .2, tilt: [.0053, .0045], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: -9.1, y: 248.8, rx: 6.9, ry: 3.1, a: -1.98 },
      { s: 'bunker', x: -21.6, y: 255.9, rx: 5.5, ry: 3.9, a: -.59 },
      { s: 'bunker', x: -19, y: 242.5, rx: 7.7, ry: 3.8, a: -1.35 },
      { s: 'bunker', x: 8.4, y: 325.7, rx: 4, ry: 3.9, a: -1.88 },
      { s: 'bunker', x: 10.7, y: 292, rx: 4.7, ry: 4.9, a: -.58 },
      { s: 'bunker', x: -16, y: 321.3, rx: 5.8, ry: 4.1, a: -1.33 },
      { s: 'bunker', x: -19.8, y: 266.4, rx: 8.1, ry: 4.2, a: -1.16 },
      { s: 'bunker', x: -18.2, y: 214.7, rx: 8.8, ry: 5.1, a: -1.7 },
      { s: 'semi', x: -4.5, y: 334, rx: 16.5, ry: 15.4, a: -2.13, under: 1 },
      { s: 'path', pts: [[-22, 6], [-26, 236.8], [-28, 354.4]], w: 2.6 }],
    trees: [[-21.6, 159.5, 4.6, 14.3, 0], [22.7, 255.9, 4.6, 13.6, 0], [28.1, 249.6, 4.6, 12.5, 0], [36.9, 257.1, 4.6, 16.6, 0], [31.8, 266.8, 4.6, 15, 0], [20.4, 343.3, 4.6, 14.7, 0], [24.1, 373.3, 4.6, 15.6, 0], { x0: -77, x1: -51, y0: 10, y1: 354, n: 37, h: [12, 20] }, { x0: 46, x1: 72, y0: 10, y1: 354, n: 37, h: [12, 20] }] },
  { id: 'pb7', course: 'pebble', relief: 1, name: 'Arroyo', par: 4, seed: 1213, bearing: 228, exposure: 1.1, bank: 1.5, tee: [0, 0], cup: [45.5, 331.5], bounds: [-76, 122, -20, 382],
    note: "Down the hill and over the arroyo. A drive to the plateau, then a short iron over the deep bunker front right to a green tucked in the cypress.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [5.9, 219], [26.2, 275.4], [39.9, 313.4]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 21.7], [0, 21.7], [42.3, 18.7], [84.6, 16], [126.9, 13.7], [169.2, 11.8], [211, 9.4], [250.8, 5.1], [290.6, 1], [330.4, 2.6], [391.5, 2.6]] }],
    green: { x: 45.5, y: 331.5, rx: 10.3, ry: 8, a: -1.58, up: .2, tilt: [.0069, -.0012], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: 34.2, y: 302.1, rx: 15.2, ry: 9, a: -.75 },
      { s: 'bunker', x: 29.7, y: 220.2, rx: 4.3, ry: 3.4, a: -1.6 },
      { s: 'bunker', x: 19, y: 226, rx: 5.8, ry: 3.8, a: -2.85 },
      { s: 'bunker', x: -14.3, y: 38.6, rx: 5.8, ry: 3.8, a: -1.76 },
      { s: 'bunker', x: 58.4, y: 341.8, rx: 6.1, ry: 3.9, a: 2.53 },
      { s: 'bunker', x: 31.6, y: 321.1, rx: 4.8, ry: 4.1, a: -2.1 },
      { s: 'semi', x: 45.5, y: 331.5, rx: 17.3, ry: 15, a: -1.58, under: 1 },
      { s: 'path', pts: [[-22, 6], [11.7, 307.4], [21.2, 351.5]], w: 2.6 }],
    trees: [[36.8, 126.8, 4.6, 15, 0], [37.7, 139.8, 4.6, 15.3, 0], [42.8, 145.7, 4.6, 13.7, 0], [7, 296.2, 4.6, 14.6, 0], [63.5, 348, 4.6, 15.5, 0], [67.5, 316.9, 4.6, 15.2, 0], [76.5, 255.8, 4.6, 14.9, 0], [70.2, 264.9, 4.6, 13.1, 0], [101.3, 113.6, 4.6, 16.9, 0], [70.9, 133.6, 4.6, 14.1, 0], [76.3, 126.9, 4.6, 16.8, 0], [77.7, 275.3, 4.6, 16.8, 0], [90.3, 289.9, 4.6, 13.8, 0], [57.4, 281.3, 4.6, 12.7, 0], [74, 296.2, 4.6, 13.6, 0], [77, 286.5, 4.6, 15.5, 0], [89, 271.6, 4.6, 14.8, 0], [62.7, 273.3, 4.6, 15.8, 0], [65, 248.1, 4.6, 16.3, 0], [83.6, 297.5, 4.6, 14.7, 0], [27.4, 350.7, 4.6, 15.9, 0], [14.9, 338.8, 4.6, 12.7, 0], [2.5, 350.5, 4.6, 16, 0], [7.6, 355.4, 4.6, 16.4, 0], [39.1, 361.7, 4.6, 15.8, 0], [48.1, 363.7, 4.6, 14.8, 0], [30, 369.2, 4.6, 14.6, 0], [35.6, 378.8, 4.6, 12.6, 0], [47.3, 377.4, 4.6, 15.3, 0], [18.7, 357.3, 4.6, 14.8, 0], [11.4, 361.2, 4.6, 15.4, 0], [1.4, 367.7, 4.6, 14.9, 0], [66.7, 295.2, 4.6, 14.5, 0], [-1.2, 319.9, 4.6, 13.3, 0], [4, 309.7, 4.6, 14.1, 0], [56.2, 181.4, 4.6, 14.6, 0], [48.1, 168.7, 4.6, 14.8, 0], [46.6, 182, 4.6, 14.2, 0], [30.9, 199.1, 4.6, 15.6, 0], [37.8, 204.3, 4.6, 14.5, 0], { x0: -72, x1: -46, y0: 10, y1: 351, n: 36, h: [12, 20] }, { x0: 92, x1: 118, y0: 10, y1: 351, n: 36, h: [12, 20] }] },
  { id: 'pb8', course: 'pebble', relief: 1, name: 'Hourglass', par: 3, seed: 1220, bearing: 207, exposure: 1.3, bank: 0, tee: [0, 0], cup: [0, 150], bounds: [-75, 75, -20, 200],
    note: "The long par 3 out to the sea: an hourglass green across the line, a big bunker short and the Pacific left and behind. Stillwater Cove and the rocks beyond.",
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 6.9], [0, 6.9], [18.7, 6.2], [37.5, 5.5], [56.3, 5.3], [75, 5.1], [93.8, 4.2], [112.5, 4.1], [131.3, 3.2], [150, 4.2], [210, 4.2]] }],
    green: { x: 0, y: 150, rx: 17, ry: 7.5, a: 2.35, up: .2, tilt: [.0014, .0069], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[392.4, 592.1], [396.3, 581.3], [398.5, 558.4], [391.2, 547.7], [371.5, 548.4], [367.6, 534.3], [379.8, 507.7], [387, 496.7], [397, 486.8], [428.6, 469.2], [434.4, 461.3], [439.8, 429], [437.1, 421.8], [421.5, 414.7], [419.7, 408.8], [424.3, 400.1], [435.1, 397.8], [436.6, 388.5], [426, 378], [429.2, 365.7], [459.1, 351.4], [475, 332], [475, 264.7], [468.1, 253.2], [455.2, 216.6], [426.5, 187.6], [406.9, 172.6], [387.5, 163.6], [369.4, 158.1], [294.4, 144.5], [220.3, 141.8], [168.6, 149], [130, 143.1], [118.6, 154], [96.3, 150.4], [77.8, 157.9], [48.2, 179.5], [36.1, 171.3], [25.9, 188.4], [7, 197.6], [11.9, 205.9], [7.3, 224.1], [-1.9, 235.1], [-27.4, 257.3], [-34, 248.2], [-44.5, 246.7], [-44.9, 239.5], [-21.1, 226.2], [-21.2, 217.3], [-34.6, 227.2], [-46.3, 232.9], [-50.6, 232.7], [-56.4, 228.3], [-54.5, 211.2], [-39.4, 205], [-30.9, 205.8], [-19.3, 200.8], [-17.4, 196.4], [-38.8, 154.3], [-38.2, 140.7], [-40.1, 131.1], [-32, 123.9], [-37.1, 114.9], [-50.7, 113.7], [-55.4, 106.1], [-42.7, 93], [-46.6, 81.9], [-80.2, 42], [-102.4, 26.9], [-133.5, 13.2], [-154.9, 9.5], [-162.8, 13.5], [-207.1, 14.8], [-333.2, 10.9], [-403, 35.2], [-475, 77.5], [-475, 303.2], [-467.1, 310.7], [-467.4, 320.6], [-475, 329.3], [-475, 600], [386.3, 600]], level: -1, bulk: 2.6, org: .2 },
      { s: 'bunker', x: -8.5, y: 137.2, rx: 7.9, ry: 4.1, a: 2.18 },
      { s: 'bunker', x: 3.8, y: 164.6, rx: 2.6, ry: 2.2, a: -1.64 },
      { s: 'bunker', x: 9, y: 160.2, rx: 2.6, ry: 2.2, a: -2.31 },
      { s: 'bunker', x: 14.2, y: 152.3, rx: 3.9, ry: 1.9, a: 2.48 },
      { s: 'bunker', x: 18.1, y: 143.8, rx: 3.8, ry: 2.3, a: -1.51 },
      { s: 'bunker', x: -16.2, y: 165.6, rx: 5.7, ry: 2.4, a: -2.2 },
      { s: 'bunker', x: -3.8, y: 168.2, rx: 5.9, ry: 2.5, a: 2.47 },
      { s: 'semi', x: 0, y: 150, rx: 24, ry: 14.5, a: 2.35, under: 1 },
      { s: 'path', pts: [[22, 6], [26, 150], [31, 169.5]], w: 2.6 }],
    trees: [[-50.6, 6.8, 4.6, 13.2, 0], [-33.6, 21, 4.6, 14.8, 0], [-27.2, 8, 4.6, 15.6, 0]] },
  { id: 'pb9', course: 'pebble', relief: 1, name: 'Seawall', par: 5, seed: 1227, bearing: 319, exposure: 1.3, bank: 1, tee: [0, 0], cup: [-137, 400], bounds: [-213, 75, -20, 450],
    note: "The great closing par 5: Carmel Bay and the seawall down the whole left side. Cut off as much bay as you dare off the tee; the lone cypress guards the right of the fairway and another the green.",
    fair: [{ pts: [[0, 40], [0, 100], [0, 160], [-5.9, 218.7], [-30.8, 273.3], [-55.7, 327.9], [-91.8, 372.5], [-121.9, 390.6]], w: 34 }],
    lift: [{ type: 'profile', pts: [[-30, 3.4], [0, 3.4], [56.7, 1.1], [113.4, 2.7], [170.1, 4.9], [224.9, 5], [276.4, 4.8], [328, 4.9], [370.9, 5.3], [400.1, 6.7], [460, 6.7]] }],
    green: { x: -137, y: 400, rx: 11.2, ry: 8.4, a: -.79, up: .2, tilt: [.0021, .0067], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 1, r: 6, h: .1 }] },
    layers: [{ s: 'water', poly: [[-577.1, 120.1], [-568.9, 129.5], [-552.5, 168.1], [-545.4, 178.4], [-529.3, 194.9], [-521, 208.8], [-512.4, 216.5], [-492, 227], [-479.4, 224.1], [-472.7, 205.6], [-458.2, 207.2], [-438, 228.3], [-430.4, 239.1], [-424.9, 252.1], [-420.3, 287.9], [-415, 296.2], [-387.1, 313.2], [-379.3, 313.4], [-367, 301.5], [-360.9, 302], [-354.4, 309.5], [-356.3, 320.4], [-348.3, 325.2], [-334.6, 319.3], [-324.3, 326.8], [-322.1, 359.8], [-305.5, 390], [-283.1, 404.9], [-270.7, 410.5], [-234.2, 404.6], [-195.5, 406.1], [-157.9, 390.2], [-136.7, 377.6], [-121.1, 362.8], [-109.3, 348.1], [-69, 283.4], [-39, 215.6], [-26.6, 164.9], [-6.8, 131.2], [-12.7, 116.6], [-1.2, 97.2], [-1.2, 77.3], [-10.4, 41.8], [1.8, 33.6], [-10.3, 17.8], [-11.9, -3.2], [-21.4, -1.8], [-36.6, -12.7], [-43.4, -25.3], [-54.6, -57.2], [-43.7, -60], [-38.4, -69.2], [-31.6, -66.9], [-28.1, -39.9], [-19.8, -36.7], [-24, -52.8], [-25, -65.8], [-23.2, -69.7], [-16.9, -73.4], [-1.8, -65.3], [-1.6, -49], [-5.5, -41.5], [-5.1, -28.8], [-1.8, -25.4], [45.2, -29.7], [57.6, -24.1], [67.3, -22.4], [71, -12.2], [81.3, -13.6], [87.4, -25.8], [96.2, -27.3], [103.7, -10.6], [115.5, -10.2], [164.9, -26.6], [187.2, -41.6], [211.4, -65.5], [222.7, -84], [221.9, -92.8], [237.1, -134.4], [287.4, -250.1], [290.7, -324], [278.7, -404.8], [273.5, -419.5], [-613, -420], [-613, 91.3]], level: -1, bulk: 1.2, org: .2 },
      { s: 'bunker', x: 39.9, y: 169.8, rx: 20, ry: 7.8, a: -1.64 },
      { s: 'bunker', x: -150.5, y: 393.2, rx: 2.6, ry: 2.2, a: -.62 },
      { s: 'bunker', x: -119.9, y: 399.9, rx: 9.6, ry: 4.1, a: -1.59 },
      { s: 'bunker', x: -131, y: 415.2, rx: 4.2, ry: 4.4, a: -.8 },
      { s: 'bunker', x: 17.6, y: 219.7, rx: 15.7, ry: 5.8, a: -1.13 },
      { s: 'bunker', x: -92.7, y: 345.1, rx: 20, ry: 7.5, a: -.84 },
      { s: 'semi', x: -137, y: 400, rx: 18.2, ry: 15.4, a: -.79, under: 1 },
      { s: 'path', pts: [[-26, 206], [-162.2, 420.4]], w: 2.6 }],
    trees: [[-101.1, 419.1, 4.6, 16.6, 0], [16, 214, 5.2, 15, 0], [-117, 378, 6, 17, 0]] },
  // ================== v10c: Augusta National and The Lakes front nines (2026-12-02). Real-world holes 1-9, traced from OSM (way 871993734 and 605447062 holes), Augusta's heights from the USGS 3DEP 1 m DEM (EPQS, 8 points tee to green and a 13 m ring round each pin). Scaled into the playable band; a dated pool from REAL_FROM. ==================
  // Augusta National front nine (course 'augusta_front', drawn with the 'augusta' theme): holes 1-9, par 36. 'profile' heights are the real 1 m DEM section (lowest point = 1 m), the length scaled; green tilt and tiers follow the DEM ring, eased to stay puttable on fast greens.
  { id: 'auf1', course: 'augusta_front', relief: 1, name: 'Tea Olive', par: 4, seed: 921, bearing: 300, exposure: 1, bank: 1.5, tee: [0, 0], cup: [34, 360], bounds: [-110, 105, -20, 410],
    note: 'The opener drops into a valley and climbs again to the green, a slight move right. The big bunker on the right of the hill swallows a drive that leaks; the green is raised and severe, falling hard from back to front with a bunker short left.',
    fair: [{ pts: [[0, 40], [0, 140], [2, 230], [16, 290], [28, 330]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 8.6], [0, 8.6], [53, 5.8], [105, 1], [158, 1.6], [210, 7], [262, 9.7], [313, 10], [360, 12.4], [420, 12.6]] }],
    green: { x: 34, y: 360, rx: 14, ry: 15, a: .2, up: .2, tilt: [.0015, .007], tiers: [{ d: [.15, .99], at: 3, h: .3, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .25 }, { t: 'crown', f: -2, s: 2, r: 6, h: .12 }] },
    layers: [{ s: 'bunker', x: 20, y: 244, rx: 6, ry: 11, a: -.15 }, { s: 'bunker', x: 17, y: 350, rx: 4.5, ry: 7, a: .3 },
      { s: 'waste', x: -40, y: 190, rx: 12, ry: 45 }, { s: 'waste', x: 52, y: 140, rx: 12, ry: 40 }, { s: 'semi', x: 34, y: 360, rx: 21, ry: 22, a: .2, under: 1 }, { s: 'path', pts: [[-24, 6], [-30, 200], [0, 330], [10, 400]], w: 2.6 }],
    trees: [{ x0: -110, x1: -55, y0: 10, y1: 400, n: 90, h: [16, 24] }, { x0: 65, x1: 105, y0: 10, y1: 400, n: 70, h: [16, 24] }, { x0: -40, x1: 100, y0: 388, y1: 410, n: 22, h: [16, 22] }] },
  { id: 'auf2', course: 'augusta_front', relief: 1, name: 'Pink Dogwood', par: 5, seed: 929, bearing: 190, exposure: 1, bank: 1, tee: [0, 0], cup: [-131, 421], bounds: [-185, 90, -20, 470],
    note: 'From the highest tee on the course the hole tumbles 27 m down and bends left through the pines. A bunker guards the right of the drive; the second can run on to a wide green set between two huge bunkers, front left and right.',
    fair: [{ pts: [[0, 40], [0, 150], [0, 248], [-40, 318], [-80, 380], [-112, 410]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 28.1], [0, 28.1], [67, 25], [134, 21.2], [202, 18.6], [266, 13.7], [325, 5.7], [383, 1.8], [421, 1], [480, 1.2]] }],
    green: { x: -131, y: 421, rx: 16, ry: 12, a: -.5, up: .2, tilt: [-.005, .0035], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'crown', f: 1, s: -3, r: 6, h: .12 }, { t: 'runoff', side: 1, h: .2 }] },
    layers: [{ s: 'bunker', x: 26, y: 256, rx: 7, ry: 11, a: .2 }, { s: 'bunker', x: -146, y: 404, rx: 9, ry: 5, a: -.4 }, { s: 'bunker', x: -110, y: 434, rx: 5.5, ry: 9, a: -.3 },
      { s: 'waste', x: -40, y: 180, rx: 12, ry: 50 }, { s: 'waste', x: 40, y: 120, rx: 12, ry: 50 }, { s: 'semi', x: -131, y: 421, rx: 23, ry: 19, a: -.5, under: 1 }, { s: 'path', pts: [[24, 6], [30, 250], [-30, 360], [-90, 455]], w: 2.6 }],
    trees: [{ x0: 45, x1: 90, y0: 10, y1: 360, n: 80, h: [16, 24] }, { x0: -185, x1: -55, y0: 10, y1: 250, n: 80, h: [16, 24] }, { x0: -185, x1: -110, y0: 250, y1: 380, n: 30, h: [14, 22] }, { x0: -185, x1: -60, y0: 445, y1: 470, n: 24, h: [16, 22] }] },
  { id: 'auf3', course: 'augusta_front', name: 'Flowering Peach', par: 4, seed: 937, bearing: 308, exposure: 1, bank: 1.5, tee: [0, 0], cup: [17, 298], bounds: [-90, 90, -20, 345],
    note: 'The short four: a cluster of bunkers on the left of the drive, then a little pitch up to a narrow, raised green that slopes hard from right to left. Too long and you face a pitch back down the slope; short and the false front sends it back.',
    fair: [{ pts: [[0, 40], [0, 120], [0, 200], [8, 250], [14, 278]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 3], [0, 3], [44, 1], [88, 1.2], [131, 2.8], [175, 4], [219, 6.2], [262, 6.4], [298, 7.8], [350, 8.2]] }],
    green: { x: 17, y: 298, rx: 13, ry: 12, a: .3, up: .25, tilt: [.006, .003], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .3 }, { t: 'crown', f: 2, s: 2, r: 5, h: .1 }] },
    layers: [{ s: 'bunker', x: -19, y: 202, rx: 6, ry: 4, a: .3 }, { s: 'bunker', x: -25, y: 213, rx: 5, ry: 4 }, { s: 'bunker', x: -18, y: 224, rx: 6, ry: 4, a: -.3 }, { s: 'bunker', x: -22, y: 236, rx: 5, ry: 4 },
      { s: 'bunker', x: 1, y: 296, rx: 4.5, ry: 6.5, a: .2 }, { s: 'waste', x: 40, y: 150, rx: 12, ry: 50 }, { s: 'semi', x: 17, y: 298, rx: 20, ry: 19, a: .3, under: 1 }, { s: 'path', pts: [[24, 6], [32, 200], [36, 330]], w: 2.6 }],
    trees: [{ x0: -90, x1: -40, y0: 10, y1: 330, n: 70, h: [16, 24] }, { x0: 55, x1: 90, y0: 10, y1: 330, n: 60, h: [16, 24] }, { x0: -30, x1: 80, y0: 325, y1: 345, n: 18, h: [16, 22] }] },
  { id: 'auf4', course: 'augusta_front', relief: 1, name: 'Flowering Crab Apple', par: 3, seed: 941, bearing: 266, exposure: 1.1, bank: 0, tee: [0, 0], cup: [0, 185], bounds: [-90, 90, -20, 235],
    note: 'A long three from a high tee, 9 m down to a raised two-tier green. Two deep bunkers cover the front, so the ball has to carry all the way; the back tier is a full step up from the front.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 12.5], [0, 12.5], [27, 10.2], [53, 7.2], [80, 2.9], [106, 1.7], [133, 1.4], [159, 1], [172, 2.4], [185, 3.5], [235, 4]] }],
    green: { x: 0, y: 185, rx: 15, ry: 13, a: .1, up: .2, tilt: [.005, .004], tiers: [{ d: [0, 1], at: 1, h: .35, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'crown', f: -3, s: 0, r: 6, h: .1 }] },
    layers: [{ s: 'bunker', x: 5, y: 167, rx: 7, ry: 3.5, a: .1 }, { s: 'bunker', x: -12, y: 169, rx: 5.5, ry: 3.5, a: .4 },
      { s: 'semi', x: 0, y: 185, rx: 22, ry: 20, a: .1, under: 1 }, { s: 'path', pts: [[22, 6], [40, 100], [26, 225]], w: 2.4 }],
    trees: [{ x0: -90, x1: -45, y0: 0, y1: 235, n: 50, h: [16, 24] }, { x0: 45, x1: 90, y0: 0, y1: 235, n: 50, h: [16, 24] }, { x0: -40, x1: 40, y0: 212, y1: 235, n: 16, h: [14, 20] }] },
  { id: 'auf5', course: 'augusta_front', name: 'Magnolia', par: 4, seed: 947, bearing: 177, exposure: .95, bank: 1.5, tee: [0, 0], cup: [-67, 358], bounds: [-130, 80, -20, 405],
    note: 'Uphill and doglegging left, with two deep bunkers in the left corner that a drive cutting the dogleg must clear. The green climbs in two levels from front to back, a bunker behind; anything short rolls back down the slope.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 230], [-16, 264], [-40, 318], [-56, 342]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 5.9], [0, 5.9], [54, 3.3], [108, 1], [162, 3.5], [216, 7.3], [265, 7.2], [313, 6.9], [358, 7.1], [410, 7.3]] }],
    green: { x: -67, y: 358, rx: 14, ry: 12, a: -.4, up: .2, tilt: [0, .005], tiers: [{ d: [-.4, .92], at: 3, h: .25, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -3, s: 0, r: 5, h: .1 }] },
    layers: [{ s: 'bunker', x: -21, y: 216, rx: 6, ry: 7, a: .2 }, { s: 'bunker', x: -25, y: 236, rx: 6, ry: 7, a: .2 }, { s: 'bunker', x: -80, y: 374, rx: 6, ry: 4, a: -.4 },
      { s: 'waste', x: 40, y: 200, rx: 12, ry: 60 }, { s: 'semi', x: -67, y: 358, rx: 21, ry: 19, a: -.4, under: 1 }, { s: 'path', pts: [[22, 6], [28, 260], [-30, 380]], w: 2.6 }],
    trees: [{ x0: 55, x1: 80, y0: 10, y1: 360, n: 50, h: [16, 24] }, { x0: -130, x1: -40, y0: 10, y1: 180, n: 60, h: [16, 24] }, { x0: -130, x1: -65, y0: 180, y1: 320, n: 40, h: [16, 24] }, { x0: -130, x1: 10, y0: 385, y1: 405, n: 22, h: [16, 22] }] },
  { id: 'auf6', course: 'augusta_front', relief: 1, name: 'Juniper', par: 3, seed: 953, bearing: 14, exposure: 1.2, bank: 0, tee: [0, 0], cup: [0, 158], bounds: [-90, 105, -20, 210],
    note: 'From a high tee the shot falls across the valley to a big, multi-tiered green, the pond on the sixteenth glinting off to the right of the tee. A bunker guards the front left; the top-right shelf is the hardest pin on the course.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 12.4], [0, 12.4], [23, 12.1], [46, 6], [70, 1.9], [93, 1], [116, 2], [139, 3.6], [158, 5.1], [210, 5.6]] }],
    green: { x: 0, y: 158, rx: 15, ry: 13, a: .2, up: .2, tilt: [.005, .005], tiers: [{ d: [.3, .95], at: 4, h: .3, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: -3, r: 6, h: .1 }] },
    layers: [{ s: 'water', x: 70, y: 40, rx: 22, ry: 14, a: .1, level: .2, org: .2 }, { s: 'bunker', x: -10, y: 141, rx: 8, ry: 4, a: .3 },
      { s: 'semi', x: 0, y: 158, rx: 22, ry: 20, a: .2, under: 1 }, { s: 'path', pts: [[-22, 6], [-36, 90], [-24, 200]], w: 2.4 }],
    trees: [{ x0: -90, x1: -45, y0: 0, y1: 210, n: 45, h: [16, 24] }, { x0: 45, x1: 105, y0: 70, y1: 210, n: 40, h: [16, 24] }, { x0: -40, x1: 40, y0: 188, y1: 210, n: 14, h: [14, 20] }] },
  { id: 'auf7', course: 'augusta_front', name: 'Pampas', par: 4, seed: 959, bearing: 112, exposure: .9, bank: 1.5, tee: [0, 0], cup: [5, 350], bounds: [-90, 90, -20, 400],
    note: 'A straight drive down a narrow chute of pines, then a short iron up to a shallow, raised green ringed by five bunkers. Accuracy over power; the green is the smallest target on the front nine.',
    fair: [{ pts: [[0, 40], [0, 150], [2, 250], [4, 318]], w: 26 }],
    lift: [{ type: 'profile', pts: [[-30, 3.1], [0, 3.1], [50, 2.3], [101, 3], [151, 2.5], [201, 2.6], [252, 1.6], [302, 2.6], [326, 4.6], [350, 6.6], [400, 7]] }],
    green: { x: 5, y: 350, rx: 14, ry: 10, a: .05, up: .3, tilt: [0, .005], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .3 }, { t: 'crown', f: 0, s: 3, r: 5, h: .1 }] },
    layers: [{ s: 'bunker', x: -5, y: 336, rx: 6, ry: 3.2 }, { s: 'bunker', x: 10, y: 336, rx: 5, ry: 3.2 }, { s: 'bunker', x: 21, y: 345, rx: 3.5, ry: 5 },
      { s: 'bunker', x: -6, y: 364, rx: 5, ry: 3 }, { s: 'bunker', x: 13, y: 364, rx: 5.5, ry: 3 },
      { s: 'semi', x: 5, y: 350, rx: 21, ry: 16, a: .05, under: 1 }, { s: 'path', pts: [[22, 6], [28, 200], [30, 390]], w: 2.4 }],
    trees: [{ x0: -90, x1: -28, y0: 10, y1: 330, n: 90, h: [16, 24] }, { x0: 28, x1: 90, y0: 10, y1: 330, n: 90, h: [16, 24] }, { x0: -60, x1: 70, y0: 375, y1: 400, n: 22, h: [16, 22] }] },
  { id: 'auf8', course: 'augusta_front', relief: 1, name: 'Yellow Jasmine', par: 5, seed: 967, bearing: 342, exposure: 1, bank: 1, tee: [0, 0], cup: [29, 463], bounds: [-90, 110, -20, 515],
    note: 'The long climb: 19 m uphill from tee to green, a big bunker on the right of the drive. The green has no bunkers at all; grassy mounds guard both sides and the putting surface sits in a punchbowl, so the ball feeds in from the hills.',
    fair: [{ pts: [[0, 40], [0, 150], [0, 259], [18, 330], [36, 400], [32, 440]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 3.1], [0, 3.1], [67, 1.1], [135, 1], [202, 1.9], [269, 7], [334, 14.9], [399, 19.5], [463, 22], [520, 22.4]] },
      { type: 'mound', x: 2, y: 440, r: 9, h: 1.8 }, { type: 'mound', x: 6, y: 470, r: 8, h: 1.6 }, { type: 'mound', x: 58, y: 448, r: 9, h: 1.8 }, { type: 'mound', x: 56, y: 476, r: 8, h: 1.6 }],
    green: { x: 29, y: 463, rx: 15, ry: 12, a: -.2, up: .1, tilt: [0, .004], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'bowl', f: 0, s: 0, r: 7, h: .15 }] },
    layers: [{ s: 'bunker', x: 26, y: 240, rx: 8, ry: 12, a: .1 }, { s: 'waste', x: -40, y: 160, rx: 12, ry: 60 }, { s: 'waste', x: 72, y: 330, rx: 12, ry: 50 },
      { s: 'semi', x: 29, y: 463, rx: 22, ry: 19, a: -.2, under: 1 }, { s: 'path', pts: [[-24, 6], [-30, 250], [0, 420], [-10, 505]], w: 2.6 }],
    trees: [{ x0: -90, x1: -55, y0: 10, y1: 505, n: 90, h: [16, 24] }, { x0: 50, x1: 110, y0: 10, y1: 260, n: 50, h: [16, 24] }, { x0: 88, x1: 110, y0: 260, y1: 505, n: 30, h: [16, 24] }, { x0: -40, x1: 90, y0: 492, y1: 515, n: 22, h: [16, 22] }] },
  { id: 'auf9', course: 'augusta_front', relief: 1, name: 'Carolina Cherry', par: 4, seed: 971, bearing: 140, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-73, 342], bounds: [-135, 80, -20, 390],
    note: 'Downhill off the tee and round to the left, then a steep climb to a three-tier green that runs hard from back to front. Two bunkers wait short left; an approach that stops on the front tier can roll 20 m back down the hill.',
    fair: [{ pts: [[0, 40], [0, 150], [0, 248], [-30, 290], [-58, 322]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 14.7], [0, 14.7], [53, 13.5], [106, 11.5], [159, 10.5], [212, 6.4], [264, 1.4], [290, 1.6], [312, 3.2], [328, 5.4], [342, 7.5], [400, 7.8]] }],
    green: { x: -73, y: 342, rx: 15, ry: 11, a: -.3, up: .2, tilt: [-.002, .006], tiers: [{ d: [-.3, .95], at: -3.5, h: .22, soft: 3 }, { d: [-.3, .95], at: 4, h: .22, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .25 }] },
    layers: [{ s: 'bunker', x: -24, y: 252, rx: 6, ry: 9, a: .5 }, { s: 'bunker', x: -89, y: 328, rx: 6, ry: 3.8, a: .4 }, { s: 'bunker', x: -97, y: 341, rx: 4, ry: 6, a: .2 },
      { s: 'waste', x: 42, y: 180, rx: 12, ry: 60 }, { s: 'semi', x: -73, y: 342, rx: 22, ry: 18, a: -.3, under: 1 }, { s: 'path', pts: [[22, 6], [28, 260], [-40, 370]], w: 2.6 }],
    trees: [{ x0: 50, x1: 80, y0: 10, y1: 380, n: 50, h: [16, 24] }, { x0: -135, x1: -40, y0: 10, y1: 210, n: 70, h: [16, 24] }, { x0: -135, x1: -90, y0: 210, y1: 310, n: 25, h: [16, 22] }, { x0: -135, x1: 20, y0: 368, y1: 390, n: 22, h: [16, 22] }] },
  // The Lakes front nine (course 'lakes_front', drawn with the 'lakes' theme): holes 1-9 at Eastlakes, Sydney, par 35. OSM routings and hazards (the Mill Pond left of 1, sandy waste and sandbelt bunkers on 2-7, the pond on 8) scaled into the band; rolling dune ground and the Botany Bay wind.
  { id: 'lkf1', course: 'lakes_front', name: 'Millpond', par: 4, seed: 981, bearing: 257, exposure: 1.25, bank: 1.5, tee: [0, 0], cup: [-60, 314], bounds: [-140, 110, -20, 365],
    note: 'The opener bends left round the lake. The water hugs the left of the drive all the way to the corner; bail right and the sandy waste waits. A green ringed by small sandbelt bunkers, the wind off Botany Bay in your face.',
    fair: [{ pts: [[0, 40], [0, 130], [0, 211], [-30, 258], [-50, 292]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [100, 2.2], [200, 2.8], [260, 3.4], [314, 3.6], [370, 3.8]] }, { type: 'rumple', h: .25, l: 16 }],
    green: { x: -60, y: 314, rx: 14, ry: 12, a: -.5, up: .15, tilt: [.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 6, h: .12 }, { t: 'falsefront', h: .18 }] },
    layers: [{ s: 'water', pts: [[-36, -20], [-34, 40], [-46, 100], [-74, 160], [-118, 205]], w: 22, level: .2, org: .25 },
      { s: 'waste', x: 52, y: 180, rx: 16, ry: 60 }, { s: 'bunker', x: 9, y: 236, rx: 6, ry: 4, a: .4 }, { s: 'bunker', x: -6, y: 262, rx: 6, ry: 4, a: .6 },
      { s: 'bunker', x: -41, y: 297, rx: 6.5, ry: 3.5, a: .5 }, { s: 'bunker', x: -49, y: 331, rx: 6, ry: 3 }, { s: 'bunker', x: -75, y: 328, rx: 5, ry: 3, a: -.4 },
      { s: 'semi', x: -60, y: 314, rx: 21, ry: 18, a: -.5, under: 1 }, { s: 'path', pts: [[22, 6], [30, 220], [-20, 340]], w: 2.4 }],
    trees: [{ x0: 70, x1: 110, y0: 10, y1: 330, n: 30, h: [12, 18] }, { x0: -140, x1: -80, y0: 230, y1: 300, n: 16, h: [12, 16] }, { x0: -130, x1: 0, y0: 345, y1: 365, n: 14, h: [12, 16] }] },
  { id: 'lkf2', course: 'lakes_front', name: 'Kikuyu', par: 4, seed: 987, bearing: 271, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [3, 355], bounds: [-120, 110, -20, 405],
    note: 'Straight into the dunes: a carry over sandy waste from the tee, sandbelt bunkers either side of the landing and a cross bunker 45 m short of the green. A pond sits far left; the green is wide and shallow, bunkered on three sides.',
    fair: [{ pts: [[0, 40], [0, 150], [0, 250], [2, 325]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [60, 3], [150, 2.4], [250, 3.2], [355, 4], [410, 4.2]] }, { type: 'rumple', h: .3, l: 14 }],
    green: { x: 3, y: 355, rx: 15, ry: 12, a: .3, up: .15, tilt: [-.002, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 1, s: -2, r: 6, h: .12 }, { t: 'runoff', side: 1, h: .18 }] },
    layers: [{ s: 'waste', x: 12, y: 50, rx: 30, ry: 18 }, { s: 'waste', x: 52, y: 190, rx: 16, ry: 90 }, { s: 'water', x: -80, y: 250, rx: 16, ry: 38, a: .1, level: .2, org: .2 },
      { s: 'bunker', x: -20, y: 168, rx: 8, ry: 4 }, { s: 'bunker', x: 20, y: 224, rx: 6, ry: 4, a: .3 }, { s: 'bunker', x: 5, y: 308, rx: 7, ry: 3.5 },
      { s: 'bunker', x: -17, y: 358, rx: 4.5, ry: 6 }, { s: 'bunker', x: 21, y: 345, rx: 5, ry: 4, a: .3 }, { s: 'bunker', x: 23, y: 362, rx: 4.5, ry: 4 },
      { s: 'semi', x: 3, y: 355, rx: 22, ry: 18, a: .3, under: 1 }, { s: 'path', pts: [[-22, 6], [-36, 200], [-30, 390]], w: 2.4 }],
    trees: [{ x0: -120, x1: -60, y0: 10, y1: 200, n: 24, h: [12, 16] }, { x0: 75, x1: 110, y0: 10, y1: 380, n: 26, h: [12, 18] }, { x0: -100, x1: 80, y0: 385, y1: 405, n: 14, h: [12, 16] }] },
  { id: 'lkf3', course: 'lakes_front', name: 'Wattle', par: 4, seed: 991, bearing: 86, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [60, 370], bounds: [-90, 130, -20, 420],
    note: 'The longest four on the front, a dogleg right across the dunes. Sandy waste lines the left; a bunker sits inside the corner to punish the brave line. The green is open at the front, bunkers left, right and long.',
    fair: [{ pts: [[0, 40], [0, 130], [0, 201], [24, 260], [44, 318], [54, 345]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2.4], [0, 2.4], [120, 3], [200, 3.6], [280, 3], [370, 4], [430, 4.2]] }, { type: 'rumple', h: .3, l: 15 }],
    green: { x: 60, y: 370, rx: 14, ry: 13, a: .35, up: .15, tilt: [.002, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: -1, s: 2, r: 6, h: .12 }, { t: 'falsefront', h: .15 }] },
    layers: [{ s: 'waste', x: -42, y: 200, rx: 16, ry: 70 }, { s: 'waste', x: 72, y: 150, rx: 18, ry: 60 },
      { s: 'bunker', x: -25, y: 188, rx: 7, ry: 4 }, { s: 'bunker', x: -31, y: 198, rx: 5, ry: 3 }, { s: 'bunker', x: 26, y: 200, rx: 5, ry: 4, a: .4 },
      { s: 'bunker', x: 78, y: 358, rx: 4.5, ry: 6 }, { s: 'bunker', x: 43, y: 360, rx: 5, ry: 4, a: .4 }, { s: 'bunker', x: 56, y: 387, rx: 6, ry: 3 },
      { s: 'semi', x: 60, y: 370, rx: 21, ry: 20, a: .35, under: 1 }, { s: 'path', pts: [[-22, 6], [-30, 220], [20, 400]], w: 2.4 }],
    trees: [{ x0: -90, x1: -60, y0: 10, y1: 400, n: 30, h: [12, 16] }, { x0: 95, x1: 130, y0: 10, y1: 400, n: 26, h: [12, 18] }, { x0: 0, x1: 130, y0: 400, y1: 420, n: 12, h: [12, 16] }] },
  { id: 'lkf4', course: 'lakes_front', name: 'Grevillea', par: 4, seed: 997, bearing: 289, exposure: 1.25, bank: 1.5, tee: [0, 0], cup: [-78, 293], bounds: [-130, 80, -20, 340],
    note: 'A carry over a sandy blowout from the tee, then the hole swings left round a big waste area in the corner. Short but tight: the green is guarded front left, left and long, and the wind pushes everything toward the sand.',
    fair: [{ pts: [[0, 40], [0, 120], [0, 165], [-25, 218], [-52, 262], [-66, 280]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 3], [0, 3], [100, 2.2], [165, 2.8], [240, 3.6], [293, 4.2], [350, 4.4]] }, { type: 'rumple', h: .3, l: 14 }],
    green: { x: -78, y: 293, rx: 14, ry: 12, a: -.5, up: .15, tilt: [.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 1, s: -2, r: 6, h: .12 }, { t: 'runoff', side: -1, h: .18 }] },
    layers: [{ s: 'waste', x: -10, y: 70, rx: 24, ry: 15 }, { s: 'waste', x: -40, y: 222, rx: 12, ry: 22, a: .5 },
      { s: 'bunker', x: 14, y: 196, rx: 6, ry: 4 }, { s: 'bunker', x: -45, y: 264, rx: 5, ry: 3.5, a: .5 },
      { s: 'bunker', x: -88, y: 277, rx: 5.5, ry: 3.5, a: -.4 }, { s: 'bunker', x: -95, y: 298, rx: 4, ry: 6 }, { s: 'bunker', x: -73, y: 310, rx: 6, ry: 3 },
      { s: 'semi', x: -78, y: 293, rx: 21, ry: 18, a: -.5, under: 1 }, { s: 'path', pts: [[22, 6], [26, 200], [-40, 320]], w: 2.4 }],
    trees: [{ x0: 40, x1: 80, y0: 10, y1: 320, n: 26, h: [12, 18] }, { x0: -130, x1: -70, y0: 10, y1: 200, n: 22, h: [12, 16] }, { x0: -130, x1: -20, y0: 322, y1: 340, n: 12, h: [12, 16] }] },
  { id: 'lkf5', course: 'lakes_front', name: 'Bottlebrush', par: 4, seed: 1003, bearing: 252, exposure: 1.3, bank: 1.5, tee: [0, 0], cup: [40, 328], bounds: [-110, 110, -20, 380],
    note: 'A dune ridge down the left, sandy waste below it, and the hole kinks right at the landing past a bunker on the inside corner. The green is bunkered all round, the tightest target on the front nine for its length.',
    fair: [{ pts: [[0, 40], [0, 130], [0, 216], [18, 260], [32, 300]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [110, 2.8], [216, 3.4], [280, 3], [328, 3.6], [390, 3.8]] }, { type: 'ridge', pts: [[-55, 60], [-60, 200], [-55, 320]], h: 2.2, w: 12 }, { type: 'rumple', h: .25, l: 15 }],
    green: { x: 40, y: 328, rx: 14, ry: 12, a: .3, up: .15, tilt: [-.002, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: -2, r: 6, h: .12 }, { t: 'falsefront', h: .16 }] },
    layers: [{ s: 'waste', x: -36, y: 160, rx: 14, ry: 70 }, { s: 'bunker', x: 20, y: 74, rx: 7, ry: 5 },
      { s: 'bunker', x: 24, y: 205, rx: 6, ry: 9 }, { s: 'bunker', x: -20, y: 172, rx: 6, ry: 4.5 },
      { s: 'bunker', x: 50, y: 313, rx: 6, ry: 3, a: .3 }, { s: 'bunker', x: 24, y: 330, rx: 4, ry: 6 }, { s: 'bunker', x: 57, y: 340, rx: 4, ry: 5 }, { s: 'bunker', x: 42, y: 345, rx: 6, ry: 3 },
      { s: 'semi', x: 40, y: 328, rx: 21, ry: 18, a: .3, under: 1 }, { s: 'path', pts: [[22, 6], [30, 180], [70, 300], [60, 370]], w: 2.4 }],
    trees: [{ x0: -110, x1: -70, y0: 10, y1: 360, n: 28, h: [12, 16] }, { x0: 65, x1: 110, y0: 10, y1: 260, n: 22, h: [12, 18] }, { x0: -40, x1: 110, y0: 360, y1: 380, n: 12, h: [12, 16] }] },
  { id: 'lkf6', course: 'lakes_front', name: 'Saltbush', par: 4, seed: 1009, bearing: 98, exposure: 1.25, bank: 1.5, tee: [0, 0], cup: [-59, 275], bounds: [-120, 90, -20, 320],
    note: 'The short four. Sandy waste from the tee and all down the left, where the hole turns; the bold line over it leaves a flick, the safe one right a full pitch over bunkers. A small green, sand front, left and right.',
    fair: [{ pts: [[0, 40], [0, 120], [0, 200], [-25, 238], [-46, 258]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [90, 2.6], [200, 3.2], [275, 3.8], [330, 4]] }, { type: 'rumple', h: .3, l: 14 }],
    green: { x: -59, y: 275, rx: 13, ry: 11, a: -.6, up: .15, tilt: [.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 5, h: .12 }, { t: 'runoff', side: -1, h: .16 }] },
    layers: [{ s: 'waste', x: -10, y: 78, rx: 22, ry: 14 }, { s: 'waste', x: -48, y: 186, rx: 16, ry: 50 },
      { s: 'bunker', x: -26, y: 144, rx: 7, ry: 4 }, { s: 'bunker', x: -36, y: 268, rx: 6, ry: 4, a: .3 }, { s: 'bunker', x: -58, y: 258, rx: 6, ry: 3 },
      { s: 'bunker', x: -42, y: 290, rx: 5, ry: 3.5 }, { s: 'bunker', x: -76, y: 270, rx: 4, ry: 6 },
      { s: 'semi', x: -59, y: 275, rx: 20, ry: 17, a: -.6, under: 1 }, { s: 'path', pts: [[22, 6], [28, 200], [-10, 300]], w: 2.4 }],
    trees: [{ x0: 45, x1: 90, y0: 10, y1: 300, n: 24, h: [12, 18] }, { x0: -120, x1: -80, y0: 10, y1: 230, n: 18, h: [12, 16] }, { x0: -120, x1: 0, y0: 300, y1: 320, n: 12, h: [12, 16] }] },
  { id: 'lkf7', course: 'lakes_front', name: 'Sandstone', par: 3, seed: 1013, bearing: 220, exposure: 1.3, bank: 0, tee: [0, 0], cup: [0, 150], bounds: [-90, 90, -20, 200],
    note: 'A mid iron uphill over a broad sweep of sandy waste to a green perched on the dune, bunkers short and right. Nothing short survives; the bail-out is long and left.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [60, 2], [110, 3.4], [150, 5], [200, 5.4]] }],
    green: { x: 0, y: 150, rx: 14, ry: 12, a: .2, up: .15, tilt: [.002, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: -2, r: 6, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'waste', x: -6, y: 86, rx: 28, ry: 22 }, { s: 'waste', x: -48, y: 126, rx: 14, ry: 20 },
      { s: 'bunker', x: 18, y: 139, rx: 6, ry: 4, a: .4 }, { s: 'bunker', x: 19, y: 154, rx: 4, ry: 5 }, { s: 'bunker', x: 3, y: 134, rx: 6, ry: 3 }, { s: 'bunker', x: -11, y: 165, rx: 5, ry: 3 },
      { s: 'semi', x: 0, y: 150, rx: 21, ry: 18, a: .2, under: 1 }, { s: 'path', pts: [[22, 6], [36, 90], [26, 190]], w: 2.4 }],
    trees: [{ x0: -90, x1: -60, y0: 0, y1: 200, n: 20, h: [12, 16] }, { x0: 50, x1: 90, y0: 0, y1: 200, n: 22, h: [12, 18] }] },
  { id: 'lkf8', course: 'lakes_front', name: 'Serpentine', par: 5, seed: 1019, bearing: 87, exposure: 1.4, bank: 1, tee: [0, 0], cup: [7, 455], bounds: [-110, 110, -20, 505],
    note: 'The par 5 snakes between sandy waste on the left and a pond on the right, each shot asking for a different side of the fairway. A cross bunker short of the green stops the run-up; the green is open only from the right.',
    fair: [{ pts: [[0, 40], [-6, 120], [-2, 200], [-10, 262], [-4, 330], [4, 400], [6, 430]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [100, 2.6], [200, 3], [300, 3.4], [400, 3.8], [455, 4.2], [510, 4.4]] }, { type: 'rumple', h: .25, l: 16 }],
    green: { x: 7, y: 455, rx: 15, ry: 12, a: -.1, up: .15, tilt: [.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 6, h: .12 }, { t: 'falsefront', h: .18 }] },
    layers: [{ s: 'water', x: 36, y: 236, rx: 16, ry: 38, a: .1, level: .2, org: .2 },
      { s: 'waste', x: -36, y: 92, rx: 14, ry: 26 }, { s: 'waste', x: -34, y: 165, rx: 12, ry: 20 }, { s: 'waste', x: -32, y: 350, rx: 12, ry: 22 },
      { s: 'bunker', x: 24, y: 404, rx: 6, ry: 4 }, { s: 'bunker', x: -1, y: 428, rx: 9, ry: 3 }, { s: 'bunker', x: -17, y: 420, rx: 6, ry: 4 },
      { s: 'bunker', x: 25, y: 452, rx: 4, ry: 6 }, { s: 'bunker', x: -11, y: 463, rx: 4, ry: 5 },
      { s: 'semi', x: 7, y: 455, rx: 22, ry: 18, a: -.1, under: 1 }, { s: 'path', pts: [[22, 6], [60, 150], [60, 300], [40, 490]], w: 2.4 }],
    trees: [{ x0: -110, x1: -60, y0: 10, y1: 480, n: 34, h: [12, 16] }, { x0: 70, x1: 110, y0: 10, y1: 480, n: 30, h: [12, 18] }, { x0: -60, x1: 70, y0: 485, y1: 505, n: 12, h: [12, 16] }] },
  { id: 'lkf9', course: 'lakes_front', name: 'Flight Path', par: 3, seed: 1021, bearing: 74, exposure: 1.5, bank: 0, tee: [0, 0], cup: [0, 160], bounds: [-90, 90, -20, 210],
    note: 'The front nine closes on the most exposed tee on the course, the jets climbing out of Mascot overhead. A long iron over a band of sandy waste to a green bunkered on every side; the wind off the bay decides the club.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [80, 2], [160, 2.6], [210, 2.8]] }],
    green: { x: 0, y: 160, rx: 14, ry: 12, a: .1, up: .15, tilt: [.003, .002], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 6, h: .12 }, { t: 'falsefront', h: .18 }] },
    layers: [{ s: 'waste', x: 0, y: 79, rx: 30, ry: 14 }, { s: 'bunker', x: -26, y: 123, rx: 8, ry: 3.5 }, { s: 'bunker', x: 2, y: 143, rx: 4, ry: 2.5 },
      { s: 'bunker', x: 20, y: 147, rx: 4, ry: 3 }, { s: 'bunker', x: 20, y: 163, rx: 4, ry: 5 }, { s: 'bunker', x: -17, y: 174, rx: 6, ry: 3 }, { s: 'bunker', x: 15, y: 176, rx: 6, ry: 3 },
      { s: 'semi', x: 0, y: 160, rx: 21, ry: 18, a: .1, under: 1 }, { s: 'path', pts: [[22, 6], [36, 100], [26, 200]], w: 2.4 }],
    trees: [{ x0: -90, x1: -60, y0: 0, y1: 210, n: 16, h: [12, 16] }, { x0: 60, x1: 90, y0: 0, y1: 210, n: 16, h: [12, 18] }] },
  // ================== v10: Augusta National and The Lakes (2026-12-01). Real-world back nines, hand-traced from OSM (and USGS 3DEP relief for Augusta), scaled into the playable band. New ids, a dated pool from REAL_FROM. ==================
  // Augusta National (course 'augusta'): the Masters back nine, holes 10-18, par 36. Georgia pines, white sand, Rae's Creek, fast greens. Lengths are a touch short of the championship card so a median golfer can still make par.
  { id: 'au1', course: 'augusta', relief: 1, name: 'Camellia', par: 4, seed: 801, bearing: 202, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-80, 358], bounds: [-130, 70, -20, 410],
    note: 'The back nine opens downhill and doglegs left. A drive that catches the slope runs on; miss the fairway bunker on the right and you face a downhill approach to a green that falls from right to left, a bunker guarding the right.',
    fair: [{ pts: [[0, 40], [2, 120], [0, 204], [-36, 280], [-68, 330]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 26.2], [0, 26.2], [57, 22.6], [113, 16.3], [189, 11.5], [259, 4.1], [308, 1.1], [358, 1], [420, 1.4]], k: .6 },   // USGS 1 m: 97.1 -> 66.2 m, 30.8 m down
      { type: 'cant', pts: [[0, 150], [-6, 240], [-40, 290]], w: 30, g: -.03, fade: 30 }],
    green: { x: -80, y: 358, rx: 13, ry: 15, a: -.4, up: .2, tilt: [.0034, .0036], tiers: [{ d: [-.2, .98], at: 3, h: .28, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .25 }, { t: 'crown', f: 2, s: -3, r: 6, h: .12 }] },
    layers: [{ s: 'bunker', x: 22, y: 196, rx: 8, ry: 5, a: .3 }, { s: 'bunker', x: -30, y: 296, rx: 12, ry: 6.5, a: .5 }, { s: 'bunker', x: -66, y: 353, rx: 8, ry: 5, a: .2 },   // r2: the giant fairway bunker (MacKenzie's old green site) right of the approach
      { s: 'waste', x: -20, y: 250, rx: 16, ry: 8, a: .5 }, { s: 'semi', x: -80, y: 358, rx: 20, ry: 22, a: -.4, under: 1 }, { s: 'path', pts: [[24, 6], [32, 200], [8, 330], [-20, 400]], w: 2.6 },
      { s: 'waste', x: -58, y: 150, rx: 8, ry: 80 }, { s: 'waste', x: 33, y: 120, rx: 5.5, ry: 70 }],
    trees: [{ x0: -130, x1: -55, y0: 10, y1: 300, n: 90, h: [16, 24] }, { x0: 28, x1: 70, y0: 10, y1: 380, n: 80, h: [16, 24] }, { x0: -130, x1: 20, y0: 385, y1: 410, n: 28, h: [16, 22] }],
    blooms: [{ x: -16, y: -8, r: 7, n: 10, c: 3 }, { x: 18, y: -6, r: 6, n: 8, c: 3 }, { x: -96, y: 380, r: 9, n: 12 }, { x: -62, y: 384, r: 8, n: 10, c: 1 }] },
  { id: 'au2', course: 'augusta', relief: 1, name: 'White Dogwood', par: 4, seed: 809, bearing: 214, exposure: 1, bank: 1, tee: [0, 0], cup: [29, 393], bounds: [-80, 90, -20, 450],
    note: 'Amen Corner begins here. A long downhill four: the tee shot must find the crest, then the approach falls toward a pond that guards the left of the green. The safe miss is short right, leaving a tricky pitch. A bunker sits back right.',
    fair: [{ pts: [[0, 40], [0, 150], [0, 270], [14, 340], [22, 370]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 16.4], [0, 16.4], [59, 11.3], [119, 8.6], [198, 9.7], [277, 6.7], [336, 2.7], [393, 1], [450, 1.2]], k: .6 }],   // USGS 1 m: 69.6 -> 50.8 m, 18.8 m down
    green: { x: 29, y: 393, rx: 14, ry: 13, a: .2, up: .25, tilt: [.0029, .0017], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: 2, s: -2, r: 5, h: .1 }] },
    layers: [{ s: 'water', x: -14, y: 384, rx: 18, ry: 14, a: .2, level: .2, org: .2 }, { s: 'bunker', x: 38, y: 406, rx: 6, ry: 5.5, a: .2 },
      { s: 'semi', x: 29, y: 393, rx: 21, ry: 20, a: .2, under: 1 }, { s: 'path', pts: [[26, 6], [34, 250], [48, 400]], w: 2.6 },
      { s: 'waste', x: -41, y: 200, rx: 6.5, ry: 90 }, { s: 'waste', x: 45, y: 180, rx: 6.5, ry: 80 }],
    trees: [{ x0: -80, x1: -36, y0: 10, y1: 420, n: 90, h: [16, 24] }, { x0: 40, x1: 90, y0: 10, y1: 360, n: 70, h: [16, 24] }, { x0: -50, x1: 90, y0: 425, y1: 450, n: 24, h: [16, 22] }],
    blooms: [{ x: 30, y: 418, r: 10, n: 12 }, { x: 56, y: 400, r: 7, n: 8, c: 2 }] },
  { id: 'au3', course: 'augusta', name: 'Golden Bell', par: 3, seed: 817, bearing: 210, exposure: 1.45, bank: 0, tee: [0, 0], cup: [0, 148], bounds: [-90, 90, -20, 200],
    note: "The shortest hole, and the most famous par 3. A short iron over Rae's Creek to a long, shallow green. A bunker sits in front and two behind; the wind swirls in the valley and club choice is the whole riddle.",
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 5.9], [0, 5.9], [22, 4.6], [44, 2.9], [74, 2.1], [104, 1.7], [126, 1], [148, 2.8], [200, 3.4]], k: .6 }],   // USGS 1 m: 53.7 -> 50.7 m, 3.1 m down to Rae's Creek and up 1.7 m to the green
    green: { x: 0, y: 148, rx: 17, ry: 7.5, a: .32, up: .1, tilt: [.0015, .0047], speed: 'fast', grain: [0, 0],   // r2: the long, shallow green set on the diagonal, front left to back right, so the right pins are the longer carry
      contour: [{ t: 'crown', f: 0, s: 0, r: 7, h: .1 }, { t: 'runoff', side: 1, h: .22 }] },
    layers: [{ s: 'water', pts: [[-58, 119], [-30, 122], [-6, 126], [18, 131], [40, 137], [58, 140]], w: 13, level: .3, org: .25 }, { s: 'bunker', x: -3, y: 136.5, rx: 6, ry: 3.2, a: .32 },   // r2: Rae's Creek runs along the shaved bank, parallel to the green
      { s: 'bunker', x: -13, y: 151, rx: 4.5, ry: 3.2, a: .3 }, { s: 'bunker', x: 6, y: 159.5, rx: 4.2, ry: 3, a: .4 },
      { s: 'semi', x: 0, y: 148, rx: 23, ry: 12, a: .32, under: 1 }, { s: 'path', pts: [[-22, 6], [-34, 80], [-33, 121], [-30, 170], [-24, 194]], w: 2.4 }],
    trees: [{ x0: -90, x1: -48, y0: 0, y1: 200, n: 50, h: [16, 24] }, { x0: 48, x1: 90, y0: 0, y1: 200, n: 50, h: [16, 24] }, { x0: -40, x1: 40, y0: 175, y1: 200, n: 16, h: [14, 20] }],
    bridges: [{ x: -33, y: 121, a: 2, name: 'Hogan Bridge' }],   // v10b: Hogan Bridge, the stone footbridge over Rae's Creek to the green (left)
    blooms: [{ x: -22, y: 170, r: 9, n: 16 }, { x: 4, y: 176, r: 10, n: 18 }, { x: 30, y: 174, r: 9, n: 16 }, { x: -44, y: 158, r: 6, n: 9, c: 0 }, { x: 44, y: 160, r: 7, n: 10, c: 1 }, { x: 46, y: 112, r: 7, n: 8, c: 2 },
      { x: -16, y: -10, r: 6, n: 9, c: 5 }, { x: 17, y: -8, r: 6, n: 9, c: 5 }, { x: -48, y: 136, r: 5, n: 6, c: 5 }] },   // r2: the azalea bank behind the green, and golden bell (forsythia) at the tee and by Hogan Bridge
  { id: 'au4', course: 'augusta', relief: 1, name: 'Azalea', par: 5, seed: 821, bearing: 360, exposure: .95, bank: 1, tee: [0, 0], cup: [-180, 356], bounds: [-230, 70, -20, 410],
    note: "A sweeping dogleg left along a tributary of Rae's Creek, azaleas on the banks. The corner can be cut, but the second or third must carry the creek that fronts the green; four bunkers wait behind. A reachable gamble for a brave two.",
    fair: [{ pts: [[0, 40], [0, 150], [0, 256], [-50, 300], [-110, 318]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 8.3], [0, 8.3], [70, 1.6], [139, 1], [232, 3.6], [301, 5.7], [323, 8.4], [356, 8.7], [410, 9]], k: .6 },   // USGS 1 m: 58.3 -> 50.5 -> 58.7 m, down 7.7 m to the creek and back up
      { type: 'cant', pts: [[0, 60], [0, 250]], w: 34, g: -.03, fade: 30 }],
    green: { x: -180, y: 356, rx: 14, ry: 12, a: -.5, up: .22, tilt: [-.004, .0021], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .2 }, { t: 'crown', f: -2, s: 3, r: 6, h: .12 }] },
    layers: [{ s: 'water', pts: [[-40, 80], [-28, 200], [-60, 280], [-140, 318], [-200, 326]], w: 10, level: 'bed', org: .25 },
      { s: 'water', pts: [[-210, 326], [-180, 322], [-150, 326]], w: 8, level: 'bed', org: .2 },
      { s: 'bunker', x: -150, y: 308, rx: 6, ry: 4.5, a: .4 }, { s: 'bunker', x: -196, y: 348, rx: 5.5, ry: 5, a: .4 },
      { s: 'bunker', x: -204, y: 360, rx: 5.5, ry: 4.8 }, { s: 'bunker', x: -200, y: 372, rx: 6, ry: 4.8, a: -.3 },
      { s: 'semi', x: -180, y: 356, rx: 21, ry: 18, a: -.5, under: 1 }, { s: 'path', pts: [[24, 6], [28, 250], [-40, 340], [-80, 400]], w: 2.6 }],
    trees: [{ x0: 24, x1: 70, y0: 10, y1: 340, n: 80, h: [16, 24] }, { x0: -230, x1: -90, y0: 10, y1: 300, n: 70, h: [14, 22] }, { x0: -230, x1: -40, y0: 385, y1: 410, n: 30, h: [16, 22] }],
    bridges: [{ x: -39, y: 92, a: 90, name: 'Nelson Bridge' }],   // v10b: Nelson Bridge over the creek beside the tee
    blooms: [{ x: -56, y: 140, r: 8, n: 12 }, { x: -50, y: 200, r: 8, n: 12, c: 1 }, { x: -74, y: 262, r: 9, n: 14 }, { x: -100, y: 296, r: 8, n: 12, c: 4 }, { x: -150, y: 296, r: 9, n: 12 }, { x: -200, y: 300, r: 9, n: 12, c: 2 }, { x: -170, y: 380, r: 9, n: 12, c: 1 }, { x: 30, y: 280, r: 7, n: 9 }] },
  { id: 'au5', course: 'augusta', name: 'Chinese Fir', par: 4, seed: 829, bearing: 98, exposure: .9, bank: 1.5, tee: [0, 0], cup: [-38, 342], bounds: [-100, 70, -20, 390],
    note: 'The only hole on the course with no bunkers at all. A slight move left to a large, rolling, terraced green; the defence is the putting surface itself, which falls away on every side.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 218], [-8, 260], [-24, 310]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 1], [0, 1], [52, 1.6], [104, 3.9], [174, 5.1], [243, 7.7], [294, 7.7], [342, 9.1], [390, 9.4]], k: .6 }, { type: 'rumple', h: .3, l: 18 }],   // USGS 1 m: 60.0 -> 69.3 m, 9.3 m up
    green: { x: -38, y: 342, rx: 14, ry: 16, a: -.3, up: .2, tilt: [-.005, .0013], tiers: [{ d: [-.3, .95], at: 0, h: .32, soft: 4 }, { d: [-.3, .95], at: 6, h: .28, soft: 4 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 8, h: .14 }, { t: 'falsefront', h: .22 }] },
    layers: [{ s: 'semi', x: -38, y: 342, rx: 22, ry: 23, a: -.3, under: 1 }, { s: 'path', pts: [[24, 6], [30, 200], [16, 370]], w: 2.6 },
      { s: 'waste', x: -47, y: 170, rx: 7, ry: 80 }, { s: 'waste', x: 33, y: 160, rx: 5.5, ry: 70 }],
    trees: [{ x0: -100, x1: -42, y0: 10, y1: 320, n: 80, h: [16, 24] }, { x0: 28, x1: 70, y0: 10, y1: 370, n: 80, h: [16, 24] }, { x0: -90, x1: 40, y0: 365, y1: 390, n: 24, h: [16, 22] }] },
  { id: 'au6', course: 'augusta', relief: 1, name: 'Firethorn', par: 5, seed: 833, bearing: 287, exposure: 1, bank: 1, tee: [0, 0], cup: [-1, 482], bounds: [-90, 90, -20, 530],
    note: 'A straight, downhill par 5. The second can reach, but a pond guards the front of the green and a bunker sits to the right. A tidy lay-up short of the water leaves a short pitch; a greedy long iron can find the drink.',
    fair: [{ pts: [[0, 40], [0, 160], [0, 280], [0, 400], [-1, 438]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 1], [0, 1], [72, 6.9], [145, 9], [241, 10.3], [337, 7.6], [410, 3.2], [482, 2.4], [530, 2.6]], k: .6 }],   // USGS 1 m: 63.9 -> 73.6 (the crest) -> 65.3 m
    green: { x: -1, y: 482, rx: 13, ry: 12, a: 0, up: .25, tilt: [.0031, .0037], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: 2, s: 0, r: 6, h: .12 }] },
    layers: [{ s: 'water', x: -6, y: 458, rx: 24, ry: 10, a: 0, level: 2, org: .2 }, { s: 'bunker', x: 18, y: 476, rx: 7, ry: 4.5, a: .4 },
      { s: 'semi', x: -1, y: 482, rx: 20, ry: 18, under: 1 }, { s: 'path', pts: [[26, 6], [32, 300], [24, 520]], w: 2.6 },
      { s: 'waste', x: -45, y: 250, rx: 7, ry: 110 }, { s: 'waste', x: 43, y: 240, rx: 7, ry: 110 }],
    trees: [{ x0: -90, x1: -40, y0: 10, y1: 500, n: 100, h: [16, 24] }, { x0: 38, x1: 90, y0: 10, y1: 500, n: 90, h: [16, 24] }, { x0: -60, x1: 60, y0: 505, y1: 530, n: 22, h: [16, 22] }],
    bridges: [{ x: -26, y: 458, a: 0, name: 'Sarazen Bridge' }],   // v10b: Sarazen Bridge over the left end of the pond
    blooms: [{ x: -30, y: 500, r: 8, n: 10 }, { x: 28, y: 498, r: 8, n: 10, c: 1 }] },
  { id: 'au7', course: 'augusta', name: 'Redbud', par: 3, seed: 841, bearing: 335, exposure: 1.15, bank: 0, tee: [0, 0], cup: [0, 160], bounds: [-90, 90, -20, 210],
    note: 'Played entirely over water to a green that sits just beyond the pond and bends a little left. Bunkers right and back catch the long miss; anything short is wet.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 1.4], [0, 1.4], [24, 1.5], [48, 1], [112, 1], [136, 1.5], [160, 2.5], [210, 2.8]], k: .6 }],   // USGS 1 m: 63.3 -> 64.5 m, the pond in the hollow
    green: { x: 0, y: 160, rx: 15, ry: 12, a: -.2, up: .22, tilt: [.011, .003], speed: 'fast', grain: [0, 0],   // r2: the green falls hard from the right shelf to the left, toward the pond (the Sunday pin, bottom left)
      contour: [{ t: 'crown', f: -2, s: 3, r: 5, h: .1 }, { t: 'runoff', side: -1, h: .16 }] },
    layers: [{ s: 'water', x: -6, y: 72, rx: 46, ry: 50, a: 0, level: .2, org: .2 }, { s: 'water', x: -24, y: 128, rx: 13, ry: 11, a: -.3, level: .2, org: .2 }, { s: 'bunker', x: 16, y: 140, rx: 6, ry: 4.5, a: .3 },   // r2: the pond runs on up the left to the front-left of the green
      { s: 'bunker', x: -12, y: 164, rx: 6, ry: 3.6, a: .3 }, { s: 'bunker', x: 10, y: 174, rx: 8, ry: 5, a: .4 },
      { s: 'semi', x: 0, y: 160, rx: 20, ry: 17, a: -.2, under: 1 }, { s: 'path', pts: [[24, 6], [50, 80], [32, 200]], w: 2.4 }],
    trees: [{ x0: -90, x1: -52, y0: 0, y1: 210, n: 45, h: [16, 24] }, { x0: 52, x1: 90, y0: 0, y1: 210, n: 45, h: [16, 24] }, { x0: -40, x1: 40, y0: 188, y1: 210, n: 14, h: [14, 20] }],
    blooms: [{ x: -14, y: 186, r: 9, n: 14 }, { x: 22, y: 190, r: 8, n: 12, c: 4 }, { x: -48, y: 150, r: 7, n: 10, c: 3 }, { x: 50, y: 24, r: 7, n: 9, c: 0 }, { x: 46, y: 120, r: 6, n: 8, c: 4 }] },   // r2: redbud and azalea round the pond
  { id: 'au8', course: 'augusta', name: 'Nandina', par: 4, seed: 847, bearing: 10, exposure: 1, bank: 1.5, tee: [0, 0], cup: [-15, 357], bounds: [-90, 80, -20, 405],
    note: 'A nearly straight four that climbs a little. A fairway bunker left of the landing, then two greenside bunkers short of a generous green. The Ike Tree used to stand in the fairway; the line is still the one to hold.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 222], [-8, 290], [-12, 330]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 1.4], [0, 1.4], [54, 1.4], [107, 1], [179, 3.7], [250, 8], [304, 8.7], [357, 9.6], [405, 9.9]], k: .6 }],   // USGS 1 m: 67.0 -> 76.5 m, 9.5 m up
    green: { x: -15, y: 357, rx: 13, ry: 14, a: .2, up: .2, tilt: [-.001, .002], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: 0, s: -2, r: 6, h: .12 }] },
    layers: [{ s: 'bunker', x: -36, y: 236, rx: 6.5, ry: 6, a: .2 }, { s: 'bunker', x: -9, y: 346, rx: 7, ry: 5, a: .2 }, { s: 'bunker', x: -27, y: 346, rx: 6.5, ry: 5, a: .3 },
      { s: 'semi', x: -15, y: 357, rx: 20, ry: 20, a: .2, under: 1 }, { s: 'path', pts: [[24, 6], [30, 220], [20, 390]], w: 2.6 },
      { s: 'waste', x: -47, y: 150, rx: 7, ry: 60 }, { s: 'waste', x: 29, y: 170, rx: 5, ry: 70 }],
    trees: [[-6, 200, 5, 18, 1], { x0: -90, x1: -42, y0: 10, y1: 380, n: 85, h: [16, 24] }, { x0: 24, x1: 80, y0: 10, y1: 390, n: 85, h: [16, 24] }, { x0: -80, x1: 50, y0: 380, y1: 405, n: 22, h: [16, 22] }] },
  { id: 'au9', course: 'augusta', relief: 1, name: 'Holly', par: 4, seed: 853, bearing: 20, exposure: 1, bank: 1.5, tee: [0, 0], cup: [68, 350], bounds: [-80, 130, -20, 400],
    note: 'The closer: an uphill dogleg right through a chute of Georgia pines. Two bunkers sit on the left of the elbow; cut the corner and they are in play. The green is two-tiered, bunkers short-left and right, and the clubhouse sits beyond.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 226], [20, 280], [48, 320]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [55, 3.3], [111, 1], [184, 3.9], [256, 10], [304, 12.7], [350, 17.5], [400, 18]], k: .6 },   // USGS 1 m: 73.7 -> 92.0 m, 18.3 m up the hill
      { type: 'shelf', x: 68, y: 350, rx: 19, ry: 17, a: .3, z: 17.5, edge: .5 }],
    green: { x: 68, y: 350, rx: 13, ry: 12, a: .3, up: .25, tilt: [.0028, .0033], tiers: [{ d: [-.15, .99], at: 1, h: .4, soft: 3 }], speed: 'fast', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .26 }, { t: 'crown', f: 2, s: 0, r: 5, h: .12 }] },
    layers: [{ s: 'bunker', x: -24, y: 248, rx: 7, ry: 5.5, a: .3 }, { s: 'bunker', x: -20, y: 262, rx: 7, ry: 6, a: .2 },
      { s: 'bunker', x: 52, y: 334, rx: 6.5, ry: 4.5, a: .3 }, { s: 'bunker', x: 80, y: 340, rx: 6, ry: 4.5, a: .2 },
      { s: 'semi', x: 68, y: 350, rx: 20, ry: 18, a: .3, under: 1 }, { s: 'path', pts: [[-22, 6], [-28, 200], [10, 390]], w: 2.6 },
      { s: 'waste', x: -41, y: 140, rx: 6.5, ry: 80 }, { s: 'waste', x: 45, y: 120, rx: 6, ry: 70 }],
    trees: [{ x0: -80, x1: -36, y0: 10, y1: 300, n: 90, h: [16, 26] }, { x0: 40, x1: 80, y0: 10, y1: 210, n: 55, h: [16, 26] }, { x0: -60, x1: 40, y0: 375, y1: 400, n: 22, h: [16, 22] }, { x0: 100, x1: 130, y0: 260, y1: 400, n: 36, h: [16, 24] }] },

  // The Lakes (course 'lakes'): the Eastlakes back nine, holes 10-18, par 37. Sydney sandbelt-meets-wetlands: bold bunkering, water on the par 5s, Botany Bay wind.
  { id: 'lk1', course: 'lakes', name: 'Paperbark', par: 4, seed: 861, bearing: 107, exposure: 1.2, bank: 1.5, tee: [0, 0], cup: [-38, 305], bounds: [-100, 80, -20, 355],
    note: 'A short strategic four. The fairway doglegs left; heavy bunkering short and around the green means a lay-up off the tee and a wedge to a tricky surface is often the play.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 230], [-20, 270]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [120, 2.6], [200, 3.2], [270, 3.6], [305, 4], [355, 4.2]] }, { type: 'rumple', h: .38, l: 16 },
      { type: 'mound', x: -4, y: 284, r: 8, h: .9 }, { type: 'mound', x: -58, y: 296, r: 9, h: 1.1 }, { type: 'mound', x: -40, y: 334, r: 9, h: 1 }],   // v10b sandbelt: the green bunkers cut into mounds
    green: { x: -38, y: 305, rx: 13, ry: 12, a: -.3, up: .2, tilt: [.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 6, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'bunker', x: 17, y: 20, rx: 7, ry: 4.5, a: .3 }, { s: 'waste', x: 24, y: 80, rx: 14, ry: 10, a: .2 },
      { s: 'bunker', x: -17, y: 237, rx: 8, ry: 5, a: .2 }, { s: 'bunker', x: -19, y: 288, rx: 7, ry: 3.8 },
      { s: 'bunker', x: -38, y: 288, rx: 10, ry: 5, a: -.2 }, { s: 'bunker', x: -38, y: 319, rx: 9, ry: 4.8, a: -.2 },
      { s: 'semi', x: -38, y: 305, rx: 20, ry: 18, a: -.3, under: 1 }, { s: 'path', pts: [[24, 6], [30, 200], [10, 345]], w: 2.5 }],
    trees: [{ x0: -100, x1: -48, y0: 10, y1: 280, n: 50, h: [12, 18] }, { x0: 30, x1: 80, y0: 10, y1: 330, n: 45, h: [12, 18] }, { x0: -90, x1: 20, y0: 335, y1: 355, n: 16, h: [12, 16] }] },
  { id: 'lk2', course: 'lakes', name: 'Botany Lake', par: 5, seed: 869, bearing: 291, exposure: 1.3, bank: 0, tee: [0, 0], cup: [153, 403], bounds: [-80, 210, -20, 460],
    note: "The signature hole: a long dogleg right that wraps around the big lake. The bold line cuts the water; the safe one tacks down the left and still has to flirt with the water on the second and the pitch. A right pin wants a shot from close to the lake.",
    fair: [{ pts: [[0, 40], [0, 160], [0, 289], [50, 360], [80, 390], [120, 398]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [160, 2.4], [289, 3], [360, 3.4], [403, 3.6], [460, 3.8]] }, { type: 'rumple', h: .34, l: 16 },
      { type: 'plateau', x: 150, y: 405, rx: 22, ry: 19, a: .2, h: .9, edge: .6 }, { type: 'mound', x: -40, y: 278, r: 12, h: 1.4 }, { type: 'mound', x: 10, y: 382, r: 9, h: 1 }],   // v10b: the green on a shelf over the lake; dune mounds on the safe left
    green: { x: 153, y: 403, rx: 14, ry: 12, a: .2, up: .22, tilt: [-.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 2, s: -2, r: 6, h: .12 }, { t: 'falsefront', h: .18 }] },
    layers: [{ s: 'water', x: 110, y: 230, rx: 72, ry: 120, a: -.35, level: .2, org: .22 }, { s: 'water', x: 220, y: 400, rx: 28, ry: 24, a: .2, level: .2, org: .2 },
      { s: 'bunker', x: -24, y: 254, rx: 7, ry: 5, a: .3 }, { s: 'bunker', x: -20, y: 302, rx: 6, ry: 4 },
      { s: 'bunker', x: 70, y: 360, rx: 8, ry: 4.5, a: .2 }, { s: 'bunker', x: 27, y: 364, rx: 7, ry: 4.5 },
      { s: 'bunker', x: 172, y: 411, rx: 8, ry: 4.5, a: .3 }, { s: 'bunker', x: 151, y: 416, rx: 6.5, ry: 3.2 },
      { s: 'semi', x: 153, y: 403, rx: 21, ry: 18, a: .2, under: 1 }, { s: 'path', pts: [[-24, 6], [-32, 250], [20, 400], [80, 450]], w: 2.5 }],
    trees: [{ x0: -80, x1: -32, y0: 10, y1: 360, n: 55, h: [12, 18] }, { x0: -40, x1: 80, y0: 430, y1: 460, n: 18, h: [12, 16] }],
    blooms: [{ x: -52, y: 300, r: 8, n: 9 }, { x: 196, y: 446, r: 8, n: 8, c: 1 }, { x: 40, y: 440, r: 7, n: 7 }]   // v10b: bottlebrush and wattle on the banks
  },
  { id: 'lk3', course: 'lakes', name: 'Sandbelt Run', par: 4, seed: 877, bearing: 40, exposure: 1.25, bank: 1.5, tee: [0, 0], cup: [-20, 375], bounds: [-90, 80, -20, 425],
    note: 'A long, almost straight four framed by bold sandbelt bunkers and sandy waste. The drive wants the left-centre so the approach can see a green ringed by sand.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 222], [-10, 300], [-16, 345]], w: 32 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [150, 2.2], [250, 2.8], [340, 3.4], [375, 3.8], [425, 4]] }, { type: 'rumple', h: .4, l: 15 },
      { type: 'mound', x: -52, y: 170, r: 14, h: 1.8 }, { type: 'mound', x: 48, y: 214, r: 13, h: 1.6 }, { type: 'mound', x: -44, y: 352, r: 9, h: 1.1 }, { type: 'mound', x: -46, y: 392, r: 8, h: .9 }],   // v10b sandbelt dunes
    green: { x: -20, y: 375, rx: 13, ry: 12, a: -.2, up: .2, tilt: [.002, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 6, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'waste', x: -36, y: 160, rx: 16, ry: 22, a: .2 }, { s: 'waste', x: 32, y: 200, rx: 14, ry: 18, a: -.2 },
      { s: 'bunker', x: 20, y: 230, rx: 8, ry: 5, a: .3 }, { s: 'bunker', x: -28, y: 348, rx: 8, ry: 5, a: .2 },
      { s: 'bunker', x: -8, y: 362, rx: 7, ry: 4.5 }, { s: 'bunker', x: -32, y: 386, rx: 7, ry: 4.5 },
      { s: 'semi', x: -20, y: 375, rx: 20, ry: 18, a: -.2, under: 1 }, { s: 'path', pts: [[24, 6], [30, 220], [16, 415]], w: 2.5 }],
    trees: [{ x0: -90, x1: -48, y0: 10, y1: 400, n: 50, h: [12, 18] }, { x0: 32, x1: 80, y0: 10, y1: 400, n: 50, h: [12, 18] }, { x0: -80, x1: 40, y0: 400, y1: 425, n: 16, h: [12, 16] }] },
  { id: 'lk4', course: 'lakes', name: 'Banksia Pocket', par: 4, seed: 881, bearing: 200, exposure: 1.2, bank: 1.5, tee: [0, 0], cup: [36, 283], bounds: [-80, 100, -20, 335],
    note: 'A short risk-reward four that kinks right. Sandy waste and bunkers pinch the landing; take on the green from the tee and the sand around it is a difficult up-and-down.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 213], [18, 250]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 1], [0, 1], [120, 1.8], [200, 2.4], [250, 2.8], [283, 3.2], [335, 3.4]] }, { type: 'rumple', h: .4, l: 14 },
      { type: 'mound', x: 62, y: 280, r: 8, h: 1 }, { type: 'mound', x: 40, y: 310, r: 9, h: 1.1 }, { type: 'mound', x: -38, y: 150, r: 12, h: 1.4 }],   // v10b sandbelt mounding
    green: { x: 36, y: 283, rx: 13, ry: 10, a: .2, up: .2, tilt: [-.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 2, s: 0, r: 5, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'waste', x: -24, y: 140, rx: 16, ry: 20, a: .15 }, { s: 'waste', x: 28, y: 170, rx: 12, ry: 16 },
      { s: 'bunker', x: 22, y: 230, rx: 7, ry: 5, a: .2 }, { s: 'bunker', x: 24, y: 268, rx: 7, ry: 4.5 },
      { s: 'bunker', x: 48, y: 274, rx: 6.5, ry: 4.5, a: .2 }, { s: 'bunker', x: 36, y: 296, rx: 6, ry: 4 },
      { s: 'semi', x: 36, y: 283, rx: 20, ry: 16, a: .2, under: 1 }, { s: 'path', pts: [[-22, 6], [-28, 180], [0, 325]], w: 2.5 }],
    trees: [{ x0: -80, x1: -36, y0: 10, y1: 310, n: 40, h: [12, 18] }, { x0: 50, x1: 100, y0: 10, y1: 240, n: 30, h: [12, 18] }, { x0: -60, x1: 80, y0: 315, y1: 335, n: 14, h: [12, 16] }] },
  { id: 'lk5', course: 'lakes', name: 'Lakeshore', par: 5, seed: 889, bearing: 250, exposure: 1.3, bank: 0, tee: [0, 0], cup: [-148, 344], bounds: [-210, 80, -20, 400],
    note: 'The second of the water par 5s. A slight move left, then a sharp turn to a green perched on the water. The long second has to carry the lake; a lay-up still leaves a pitch over the drink to a shallow target.',
    fair: [{ pts: [[0, 40], [0, 160], [0, 255], [-20, 310], [-35, 323]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [160, 2.4], [255, 2.8], [320, 3], [344, 3.2], [400, 3.4]] }, { type: 'rumple', h: .32, l: 16 },
      { type: 'plateau', x: -146, y: 344, rx: 21, ry: 17, a: .4, h: 1.2, edge: .55 }, { type: 'mound', x: 34, y: 190, r: 12, h: 1.4 }],   // v10b: the green on a shelf over the lake
    green: { x: -148, y: 344, rx: 14, ry: 11, a: .4, up: .22, tilt: [.003, .002], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'falsefront', h: .22 }, { t: 'crown', f: -2, s: 2, r: 5, h: .1 }] },
    layers: [{ s: 'water', x: -90, y: 370, rx: 40, ry: 26, a: .15, level: .2, org: .22 }, { s: 'water', x: -175, y: 290, rx: 32, ry: 36, a: .4, level: .2, org: .2 },
      { s: 'bunker', x: 16, y: 200, rx: 7, ry: 5, a: .2 }, { s: 'bunker', x: -40, y: 320, rx: 7, ry: 4.5 },
      { s: 'bunker', x: -132, y: 330, rx: 6.5, ry: 4 }, { s: 'bunker', x: -148, y: 360, rx: 7, ry: 4.5 },
      { s: 'semi', x: -148, y: 344, rx: 21, ry: 17, a: .4, under: 1 }, { s: 'path', pts: [[24, 6], [28, 240], [-20, 390]], w: 2.5 }],
    trees: [{ x0: 28, x1: 80, y0: 10, y1: 340, n: 45, h: [12, 18] }, { x0: -210, x1: -40, y0: 10, y1: 240, n: 35, h: [12, 16] }, { x0: -210, x1: -40, y0: 380, y1: 400, n: 14, h: [12, 16] }],
    blooms: [{ x: -196, y: 384, r: 8, n: 9 }, { x: 44, y: 300, r: 7, n: 7, c: 1 }, { x: -60, y: 392, r: 7, n: 7 }]   // v10b: bottlebrush and wattle on the banks
  },
  { id: 'lk6', course: 'lakes', name: 'Reed Carry', par: 3, seed: 893, bearing: 80, exposure: 1.2, bank: 0, tee: [0, 0], cup: [0, 154], bounds: [-90, 90, -20, 210],
    note: 'A mid-long par 3 with water left and behind, and deep bunkers short and right of a wide green. The wind off Botany Bay can turn a short iron into a long one.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [80, 2.2], [126, 2.4], [154, 2.6], [210, 2.8]] }, { type: 'rumple', h: .25, l: 14 },
      { type: 'plateau', x: 0, y: 154, rx: 22, ry: 17, a: -.15, h: .7, edge: .6 }, { type: 'mound', x: 34, y: 150, r: 8, h: .9 }],   // v10b: the green lifted over the lake
    green: { x: 0, y: 154, rx: 16, ry: 12, a: -.15, up: .2, tilt: [.002, .001], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 6, h: .08 }, { t: 'falsefront', h: .12 }] },
    layers: [{ s: 'water', x: -70, y: 154, rx: 24, ry: 26, a: .2, level: .2, org: .2 }, { s: 'water', x: -24, y: 196, rx: 28, ry: 14, level: .2, org: .2 },
      { s: 'bunker', x: 22, y: 136, rx: 5.5, ry: 3.6, a: .2 }, { s: 'bunker', x: -22, y: 136, rx: 5, ry: 3.4 },
      { s: 'bunker', x: 22, y: 170, rx: 5.5, ry: 3.6 }, { s: 'bunker', x: -20, y: 172, rx: 5.5, ry: 3.6 },
      { s: 'semi', x: 0, y: 154, rx: 23, ry: 18, a: -.15, under: 1 }, { s: 'path', pts: [[22, 6], [36, 100], [24, 200]], w: 2.4 }],
    trees: [{ x0: -90, x1: -55, y0: 0, y1: 126, n: 24, h: [12, 16] }, { x0: 48, x1: 90, y0: 0, y1: 210, n: 30, h: [12, 18] }, { x0: -40, x1: 40, y0: 186, y1: 210, n: 10, h: [12, 16] }],
    blooms: [{ x: 50, y: 120, r: 7, n: 7 }, { x: 30, y: 196, r: 7, n: 7, c: 1 }]   // v10b: bottlebrush and wattle on the banks
  },
  { id: 'lk7', course: 'lakes', name: 'Southerly', par: 4, seed: 901, bearing: 130, exposure: 1.5, bank: 1.5, tee: [0, 0], cup: [104, 318], bounds: [-80, 160, -20, 370],
    note: 'A strong four that doglegs right into the Botany Bay wind. Bold bunkering down both sides of the landing, then a long approach to a large green. The miss is long or short, not wide.',
    fair: [{ pts: [[0, 40], [0, 140], [0, 224], [50, 270], [80, 296]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [140, 2], [224, 2.6], [280, 3.2], [318, 3.6], [370, 3.8]] }, { type: 'rumple', h: .4, l: 15 },
      { type: 'mound', x: -40, y: 150, r: 13, h: 1.6 }, { type: 'mound', x: 42, y: 196, r: 12, h: 1.4 }, { type: 'mound', x: 130, y: 300, r: 9, h: 1 }],   // v10b sandbelt dunes
    green: { x: 104, y: 318, rx: 13, ry: 13, a: .3, up: .2, tilt: [-.003, .003], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 7, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'waste', x: -28, y: 140, rx: 14, ry: 18 }, { s: 'bunker', x: 22, y: 180, rx: 7, ry: 5, a: .2 }, { s: 'bunker', x: -22, y: 200, rx: 7, ry: 5 },
      { s: 'bunker', x: 90, y: 300, rx: 7, ry: 4.5, a: .3 }, { s: 'bunker', x: 118, y: 308, rx: 6.5, ry: 4.5 },
      { s: 'semi', x: 104, y: 318, rx: 20, ry: 20, a: .3, under: 1 }, { s: 'path', pts: [[-22, 6], [-28, 200], [40, 360]], w: 2.5 }],
    trees: [{ x0: -80, x1: -32, y0: 10, y1: 260, n: 40, h: [12, 18] }, { x0: 28, x1: 70, y0: 10, y1: 200, n: 28, h: [12, 16] }, { x0: 130, x1: 160, y0: 240, y1: 370, n: 24, h: [12, 18] }, { x0: -40, x1: 80, y0: 345, y1: 370, n: 14, h: [12, 16] }] },
  { id: 'lk8', course: 'lakes', name: 'Double Crossing', par: 5, seed: 907, bearing: 310, exposure: 1.4, bank: 0, tee: [0, 0], cup: [-34, 440], bounds: [-120, 120, -20, 490],
    note: 'A double water-carry par 5. The tee shot has to clear the first lake, or lay up short of it; the second faces water again down the left and short of the green. In a southerly most players are two lay-ups and a pitch.',
    fair: [{ pts: [[0, 40], [0, 80], [0, 209], [-6, 300], [-9, 386], [-20, 415]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 2], [0, 2], [80, 2.2], [209, 2.6], [320, 3], [386, 3.2], [440, 3.4], [490, 3.6]] }, { type: 'rumple', h: .32, l: 16 },
      { type: 'plateau', x: 0, y: 4, rx: 16, ry: 14, h: 1.4, edge: .8 }, { type: 'plateau', x: -34, y: 442, rx: 21, ry: 18, a: -.2, h: 1, edge: .6 }],   // v10b: tee lifted over the first lake, the green on a shelf above the second
    green: { x: -34, y: 440, rx: 13, ry: 12, a: -.2, up: .15, tilt: [.003, .002], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 2, r: 6, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'water', x: 40, y: 100, rx: 58, ry: 32, a: -.2, level: .2, org: .22 }, { s: 'water', pts: [[-20, 88], [100, 110]], w: 22, level: .2, org: .2 },
      { s: 'water', x: -70, y: 378, rx: 22, ry: 16, a: .2, level: .2, org: .2 }, { s: 'water', x: 20, y: 400, rx: 40, ry: 18, a: .1, level: .2, org: .2 },
      { s: 'bunker', x: 22, y: 200, rx: 7, ry: 5 }, { s: 'bunker', x: -12, y: 420, rx: 8, ry: 5, a: .2 }, { s: 'bunker', x: -34, y: 456, rx: 6.5, ry: 4.5 },
      { s: 'semi', x: -34, y: 440, rx: 20, ry: 18, a: -.2, under: 1 }, { s: 'path', pts: [[-24, 6], [-36, 200], [-50, 480]], w: 2.5 }],
    trees: [{ x0: -120, x1: -60, y0: 10, y1: 350, n: 40, h: [12, 16] }, { x0: 60, x1: 120, y0: 10, y1: 90, n: 16, h: [12, 16] }, { x0: 50, x1: 120, y0: 200, y1: 360, n: 28, h: [12, 16] }, { x0: -100, x1: 40, y0: 465, y1: 490, n: 14, h: [12, 16] }],
    blooms: [{ x: -80, y: 120, r: 8, n: 8 }, { x: 70, y: 380, r: 8, n: 8, c: 1 }]   // v10b: bottlebrush and wattle on the banks
  },
  { id: 'lk9', course: 'lakes', name: 'Kingfisher', par: 3, seed: 911, bearing: 160, exposure: 1.3, bank: 0, tee: [0, 0], cup: [0, 182], bounds: [-90, 90, -20, 235],
    note: 'The closing par 3. Water short and left, a heavily bunkered green, and the clubhouse behind. A mid or long iron, all carry if the pin is tight to the sand or the water; the bail-out is short right.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 1.5], [0, 1.5], [80, 2], [140, 2.6], [182, 3], [235, 3.2]] }, { type: 'rumple', h: .25, l: 14 },
      { type: 'plateau', x: 0, y: 4, rx: 15, ry: 13, h: 1.2, edge: .8 }, { type: 'plateau', x: 0, y: 183, rx: 21, ry: 18, a: .1, h: 1.1, edge: .6 }],   // v10b: the green on a shelf above the lake, the clubhouse tee lifted
    green: { x: 0, y: 182, rx: 14, ry: 12, a: .1, up: .15, tilt: [.003, .002], speed: 'medium', grain: [0, 0],
      contour: [{ t: 'crown', f: 0, s: 0, r: 6, h: .12 }, { t: 'falsefront', h: .2 }] },
    layers: [{ s: 'water', x: -36, y: 150, rx: 28, ry: 22, a: .2, level: .2, org: .2 }, { s: 'water', x: -40, y: 200, rx: 22, ry: 16, level: .2, org: .2 },
      { s: 'bunker', x: -17, y: 172, rx: 8, ry: 5, a: .2 }, { s: 'bunker', x: 15, y: 175, rx: 8, ry: 3.5, a: .2 },
      { s: 'bunker', x: -39, y: 175, rx: 6, ry: 3.5 }, { s: 'bunker', x: 14, y: 188, rx: 6, ry: 3 },
      { s: 'bunker', x: -14, y: 195, rx: 6.5, ry: 3.6 }, { s: 'bunker', x: 3, y: 200, rx: 5.5, ry: 3 },
      { s: 'semi', x: 0, y: 182, rx: 21, ry: 18, a: .1, under: 1 }, { s: 'path', pts: [[22, 6], [36, 100], [24, 225]], w: 2.4 }],
    trees: [{ x0: -90, x1: -55, y0: 0, y1: 140, n: 22, h: [12, 16] }, { x0: 48, x1: 90, y0: 0, y1: 235, n: 30, h: [12, 18] }, { x0: -50, x1: 50, y0: 215, y1: 235, n: 12, h: [12, 16] }],
    blooms: [{ x: -62, y: 226, r: 8, n: 9 }, { x: 46, y: 206, r: 7, n: 7, c: 1 }, { x: 40, y: 120, r: 6, n: 6 }]   // v10b: bottlebrush and wattle on the banks
  },

  // ================== v6: Arvenwald Golf Club, an alpine valley (2026-11-03). Elevation is the course: crags, a gorge, a waterfall, a tarn ==================
  // relief: 1 turns on the big-relief rules (holes.js trees off rock faces, sim.js drops off cliff faces, rules.js lie cap, game.js camera and
  // 'plays like'). Heights: 'profile' sets the long section; walls lift the land outside the bounds into mountain sides.
  { id: 'my1', retired: 'my1v2', course: 'alpine', relief: 1, name: 'The Plunge', par: 4, seed: 301, bearing: 200, exposure: 1.1, bank: 8, tee: [0, 0], cup: [-6, 338], bounds: [-80, 85, -20, 380],
    note: 'From the crag the drive falls 25 m to the valley. The glacier creek runs down the right; the left is longer but dry.',
    fair: [{ pts: [[0, 140], [-2, 230], [-6, 318]], w: 30 }],
    lift: [{ type: 'profile', pts: [[-30, 40], [12, 40], [46, 25], [150, 15], [240, 13], [340, 12], [420, 14]], k: .85 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -6, y: 336, rx: 15, ry: 12, a: .15, up: .3, tilt: [.006, -.01], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[64, 80], [40, 170], [31, 250], [25, 320], [38, 385]], w: 8, level: 'bed' }, { s: 'bunker', x: -30, y: 248, rx: 5, ry: 10 }, { s: 'pot', x: -22, y: 330, rx: 3.4, ry: 3 },
      { s: 'bunker', x: 12, y: 350, rx: 4, ry: 6, a: .3 }, { s: 'waste', x: -44, y: 86, rx: 14, ry: 36, a: .2 }],
    trees: [{ x0: -80, x1: -42, y0: 120, y1: 380, n: 70, h: [14, 24] }, { x0: 48, x1: 85, y0: -10, y1: 380, n: 60, h: [14, 24] }, { x0: -40, x1: 30, y0: 362, y1: 380, n: 20, h: [14, 22] }] },
  { id: 'my2', retired: 'my2v2', course: 'alpine', relief: 1, name: 'Scree Shelf', par: 3, seed: 311, bearing: 160, exposure: 1, bank: 6, tee: [0, 0], cup: [4, 160], bounds: [-70, 75, -20, 200],
    note: 'Uphill to a shelf cut into the scree, 12 m up. Take more club: a short ball rolls back down the slope.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[0, 94], [2, 114]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 12], [70, 13], [120, 19], [146, 22], [200, 24]] }, { type: 'step', pts: [[-80, 139], [80, 143]], h: 2.5, w: 4 },
      { type: 'shelf', x: 4, y: 160, rx: 22, ry: 15, z: 25, edge: .35 }, { type: 'step', pts: [[-80, 182], [80, 184]], h: 10, w: 5 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 4, y: 160, rx: 14, ry: 11, a: .1, up: 0, tilt: [-.006, -.012], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', x: 2, y: 129, rx: 42, ry: 10 }, { s: 'pot', x: -14, y: 157, rx: 3, ry: 3 }, { s: 'bunker', x: 22, y: 164, rx: 3.5, ry: 6 }],
    trees: [{ x0: -70, x1: -34, y0: -10, y1: 200, n: 40, h: [12, 20] }, { x0: 36, x1: 75, y0: -10, y1: 200, n: 40, h: [12, 20] }] },
  { id: 'my3', retired: 'my3v2', course: 'alpine', relief: 1, name: 'Split Decision', par: 5, seed: 321, bearing: 120, exposure: 1, bank: 8, tee: [0, 0], cup: [-6, 468], bounds: [-95, 95, -20, 505],
    note: 'Two fairways. The upper terrace on the left is 7 m higher, shorter and narrow, with a view of the green; the lower right is wide and safe but blind. The creek crosses at 350 m.',
    fair: [{ pts: [[0, 40], [16, 150], [20, 260], [12, 330], [0, 380], [-4, 440]], w: 28 }, { pts: [[-26, 150], [-28, 250], [-26, 312]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 20], [150, 21], [330, 25], [470, 30], [520, 31]] }, { type: 'step', pts: [[-70, 70], [-14, 128], [-6, 200], [-10, 290], [-70, 340]], h: 7, w: 5, fade: 30 },
      { type: 'swale', pts: [[-95, 352], [-30, 348], [20, 352], [95, 344]], w: 12, h: 1.2 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -6, y: 466, rx: 14, ry: 12, a: -.1, up: .4, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: 2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-95, 352], [-30, 348], [20, 352], [95, 344]], w: 7, level: 'bed' }, { s: 'bunker', x: 42, y: 240, rx: 5, ry: 10 }, { s: 'bunker', x: -24, y: 458, rx: 4, ry: 7 },
      { s: 'bunker', x: 12, y: 478, rx: 5, ry: 3.5 }],
    trees: [{ x0: -95, x1: -56, y0: -10, y1: 505, n: 90, h: [14, 24] }, { x0: 62, x1: 95, y0: -10, y1: 505, n: 70, h: [14, 24] }, { x0: -50, x1: 40, y0: 488, y1: 505, n: 20, h: [14, 22] }] },
  { id: 'my4', retired: 'my4v2', course: 'alpine', relief: 1, name: 'Tarn It', par: 4, seed: 331, bearing: 250, exposure: 1.2, bank: 8, tee: [0, 0], cup: [8, 282], bounds: [-80, 75, -20, 320],
    note: 'Drivable, 40 m downhill. The tarn guards the front left of a raised green; lay up to the flat and wedge it on.',
    fair: [{ pts: [[0, 130], [4, 200], [6, 248]], w: 26 }, { pts: [[6, 248], [8, 262]], w: 16 }],
    lift: [{ type: 'profile', pts: [[-30, 62], [13, 62], [56, 40], [130, 29], [200, 23], [285, 22], [330, 24]] }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 8, y: 280, rx: 14, ry: 11, a: .25, up: 1.2, tilt: [-.006, -.012], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'water', x: -26, y: 236, rx: 22, ry: 20, a: .3, level: 20.5 }, { s: 'bunker', x: 26, y: 272, rx: 4, ry: 8 }, { s: 'pot', x: 18, y: 258, rx: 3, ry: 2.8 },
      { s: 'waste', x: 32, y: 78, rx: 16, ry: 40 }],
    trees: [{ x0: -80, x1: -36, y0: -10, y1: 200, n: 50, h: [14, 24] }, { x0: 40, x1: 75, y0: -10, y1: 320, n: 60, h: [14, 24] }, { x0: -60, x1: 30, y0: 300, y1: 320, n: 18, h: [14, 22] }] },
  { id: 'my5', retired: 'my5v2', course: 'alpine', relief: 1, name: 'Mind the Gorge', par: 3, seed: 341, bearing: 80, exposure: 1.3, bank: 6, tee: [0, 0], cup: [0, 174], bounds: [-70, 70, -20, 210],
    note: 'All carry over a gorge 30 m deep to a green on the far rim. Short is the creek. Bail out right.',
    fair: [{ pts: [[0, 10], [0, 24]], w: 18 }, { pts: [[0, 134], [0, 150]], w: 22 }],
    lift: [{ type: 'profile', pts: [[-30, 58], [30, 57], [150, 34], [180, 32], [230, 34]] }, { type: 'gorge', pts: [[-90, 92], [0, 96], [90, 104]], floor: 4, wall: 26, h: 24 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 0, y: 172, rx: 11.5, ry: 9, a: 0, up: .3, tilt: [0, -.012], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-90, 92], [0, 96], [90, 104]], w: 10, level: 'bed', org: .12, mea: .2 }, { s: 'semi', x: 24, y: 160, rx: 12, ry: 14 }, { s: 'bunker', x: -18, y: 170, rx: 4, ry: 7 }, { s: 'pot', x: 4, y: 188, rx: 3.4, ry: 3 }],
    trees: [{ x0: -70, x1: -30, y0: -10, y1: 210, n: 45, h: [14, 22] }, { x0: 40, x1: 70, y0: -10, y1: 210, n: 40, h: [14, 22] }, { x0: -30, x1: 40, y0: 196, y1: 210, n: 14, h: [12, 20] }] },
  { id: 'my6', retired: 'my6v2', course: 'alpine', relief: 1, name: 'Hogback', par: 5, seed: 351, bearing: 30, exposure: 1.3, bank: 6, tee: [0, 0], cup: [6, 488], bounds: [-95, 95, -20, 525],
    note: 'A ridge-top fairway with fall-offs both sides, climbing to a green on the saddle. Miss it and you play up from the hollows.',
    fair: [{ pts: [[0, 40], [-6, 150], [-6, 250], [2, 380], [6, 460]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 30], [100, 31], [300, 38], [440, 43], [490, 44], [540, 46]] }, { type: 'ridge', pts: [[0, 40], [-6, 250], [4, 430], [6, 470]], h: 8, w: 44 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 6, y: 486, rx: 14, ry: 12, a: .1, up: .3, tilt: [.006, -.01], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', x: 44, y: 300, rx: 12, ry: 22, a: .1 }, { s: 'pot', x: -20, y: 290, rx: 3, ry: 3 }, { s: 'bunker', x: -12, y: 478, rx: 4, ry: 7 }, { s: 'bunker', x: 22, y: 494, rx: 4, ry: 6 }],
    trees: [{ x0: -95, x1: -48, y0: -10, y1: 525, n: 80, h: [14, 24] }, { x0: 56, x1: 95, y0: -10, y1: 525, n: 70, h: [14, 24] }, { x0: -46, x1: 46, y0: 508, y1: 525, n: 16, h: [12, 20] }] },
  { id: 'my7', retired: 'my7v2', course: 'alpine', relief: 1, name: 'Cowbell Crest', par: 4, seed: 361, bearing: 300, exposure: 1.2, bank: 8, tee: [0, 0], cup: [-4, 356], bounds: [-80, 80, -20, 400], post: [0, 214],
    note: 'Blind drive over the crest: aim at the cowbell post. Past the crest it runs down a long slope to a green in a punchbowl.',
    fair: [{ pts: [[0, 40], [2, 180], [0, 280], [-4, 330]], w: 28 }],
    lift: [{ type: 'profile', pts: [[-30, 44], [60, 44], [210, 50], [255, 42], [325, 22], [358, 20], [420, 24]] }, { type: 'ring', x: -4, y: 356, r: 22, w: 9, h: 3 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -4, y: 354, rx: 15, ry: 12, a: 0, up: 0, tilt: [.004, -.008], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 24, y: 205, rx: 5, ry: 9 }, { s: 'bunker', x: -26, y: 215, rx: 4, ry: 8 }, { s: 'pot', x: -22, y: 344, rx: 3, ry: 3 }],
    trees: [{ x0: -80, x1: -40, y0: -10, y1: 400, n: 70, h: [14, 24] }, { x0: 42, x1: 80, y0: -10, y1: 400, n: 70, h: [14, 24] }, { x0: -40, x1: 40, y0: 384, y1: 400, n: 16, h: [12, 20] }] },
  { id: 'my8', retired: 'my8v2', course: 'alpine', relief: 1, name: 'Ledge End', par: 3, seed: 371, bearing: 340, exposure: 1.4, bank: 6, tee: [0, 0], cup: [-2, 135], bounds: [-90, 70, -20, 175],
    note: 'A green on the cliff edge. The tarn is 25 m below on the left. The rock wall right kicks a bail-out back.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[8, 98], [8, 112]], w: 18 }],
    lift: [{ type: 'profile', pts: [[-30, 34], [30, 33], [115, 27], [135, 26], [180, 27]] }, { type: 'step', pts: [[-20, -40], [-17, 90], [-19, 220]], h: -26, w: 5 },
      { type: 'step', pts: [[36, 220], [36, -40]], h: 8, w: 6 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: 2, y: 132, rx: 11, ry: 9.5, a: -.1, up: .2, tilt: [.008, -.01], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'water', x: -51, y: 110, rx: 33, ry: 84, level: 4, org: .1 }, { s: 'bunker', x: 18, y: 128, rx: 3.6, ry: 6 }, { s: 'pot', x: 6, y: 148, rx: 3, ry: 2.8 }],
    trees: [{ x0: 44, x1: 70, y0: -10, y1: 175, n: 34, h: [14, 22] }, { x0: -14, x1: 40, y0: 160, y1: 175, n: 12, h: [12, 18] }] },
  { id: 'my9', retired: 'my9v2', course: 'alpine', relief: 1, name: 'Alp and Away', par: 5, seed: 381, bearing: 210, exposure: 1.2, bank: 8, tee: [0, 0], cup: [-10, 517], bounds: [-95, 100, -20, 545],
    note: 'The crag tee: carry the gorge to a fairway 45 m below. The waterfall creek crosses at 435 m. The hut green sits on a gentle rise past the creek: go for it in two, or lay up short of the creek and pitch.',
    fair: [{ pts: [[-4, 175], [0, 300], [-6, 400]], w: 30 }, { pts: [[-8, 448], [-10, 498]], w: 24 }],
    lift: [{ type: 'profile', pts: [[-30, 92], [12, 92], [62, 60], [190, 46], [330, 36], [425, 24], [452, 25], [512, 33], [570, 35]], k: .6 }, { type: 'gorge', pts: [[-100, 108], [0, 112], [100, 122]], floor: 4, wall: 28, h: 22 },
      { type: 'step', pts: [[62, 470], [62, 380]], h: 10, w: 4, fade: 40 }, { type: 'walls', h: 220, r: 520 }],
    green: { x: -10, y: 515, rx: 14, ry: 12, a: 0, up: .4, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: -1, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-100, 108], [0, 112], [100, 122]], w: 10, level: 'bed', org: .12, mea: .2 }, { s: 'water', pts: [[100, 404], [50, 424], [0, 436], [-95, 446]], w: 8, level: 'bed' },
      { s: 'bunker', x: -26, y: 290, rx: 5, ry: 10 }, { s: 'bunker', x: -28, y: 508, rx: 4, ry: 7 }, { s: 'bunker', x: 8, y: 510, rx: 3.6, ry: 7, a: -.2 }, { s: 'pot', x: 10, y: 528, rx: 3, ry: 2.8 }],
    trees: [{ x0: -95, x1: -46, y0: 140, y1: 545, n: 80, h: [14, 24] }, { x0: 48, x1: 100, y0: 140, y1: 545, n: 70, h: [14, 24] }, { x0: -50, x1: 40, y0: 528, y1: 545, n: 16, h: [12, 20] }] },
  ];
  for (const s of SPECS) if (!s.course) s.course = 'scout'; // the original nine
  // clean drop zones (swing-drops, 2026-11-13; rules.js dropAt): a hole may name where a ball that goes into its water is dropped, in place of
  // the automatic search. { at: [x, y], box: [x0, x1, y0, y1] } takes the balls that went in inside the box (or near: R, within R m of at).
  // Used where the automatic spot is poor: across a gorge it is a scatter along the rim; behind a cliff green it is stroke and distance.
  // A zone may be nearer the hole than where the ball went in (as on a real course). Kept here, apart from the hole specs, so a hole spec can
  // change without touching its zones. golf-v3/drops.test.js checks every zone is a clean spot
  const DROP_ZONES = {
    my5: [{ at: [0, 62], box: [-90, 90, 84, 114] }],   // Mind the Gorge: the gorge and its creek; drop on the tee side of the rim
    my8: [{ at: [8, 106], box: [-90, -15, 110, 175] }], // Ledge End: the tarn below the green; drop on the fairway short right
    my9: [{ at: [0, 79], box: [-100, 100, 100, 130] }],  // Alp and Away: the gorge below the crag tee; drop on the tee side of the rim
    lk8: [{ at: [8, 141], box: [-4, 34, 124, 137] }] }; // Double Crossing (swing-qa-drops, 2026-12-02): a tee shot that carries the first lake and rolls back
    // off the far bank; the automatic search scattered it 18-28 m along the bank (no nearer the hole). Drop on the fairway just over the bank
  for (const s of SPECS) if (DROP_ZONES[s.id] && !s.drops) s.drops = DROP_ZONES[s.id];
  // pool versions: a day plays from the pool that was live that day, so old dailies and challenges replay the same holes
  // versioned hole pools: a day draws from the last entry whose 'from' is on or before it. Pre-launch (Nelson, 2026-10-27): all 27
  // holes from day one; to change the pool after launch, append { from: '<future day>', ids: [...] } and never edit an old entry.
  // v6: the ids are written out, so a new course (Arvenwald) joins neither the ranked Daily nor the Weekend. It plays in Free play and the
  // Range until Nelson has played it; then it joins the Daily and the Weekend together (Nelson, 2026-11-03; the pools reset in December).
  const POOL27 = ['lakeside', 'gap', 'dunes', 'dogleg', 'narrows', 'ridge', 'longwater', 'creek', 'home', 'sm1', 'sm2', 'sm3', 'sm4', 'sm5', 'sm6', 'sm7', 'sm8', 'sm9',
    'hp1', 'hp2', 'hp3', 'hp4', 'hp5', 'hp6', 'hp7', 'hp8', 'hp9'];
  // v8 Saltmarsh v2 (2026-11-13): from SM2_FROM the Daily and the Weekend draw the nine new Saltmarsh holes (smNv2) in place of sm1 to sm9.
  // New ids, so new boards and new personal bests; every day before SM2_FROM keeps the old holes, so its ranked replays still verify.
  // swing-augusta-r2 (2026-12-02): Augusta to the Masters card, club for club. The traced holes were each scaled into the playable band on
  // its own (0.77 to 1.04 of the real length), so #12 and #16 played a 5-6 iron and #5 a wedge. Scout's clubs (driver 199 m carry / 229 m
  // total, 7 iron 129 m) are ~0.83 of a tour player's (300 yd driver, 172 yd 7 iron), so every hole is fitted to AUG_K x its Masters yardage:
  // the same club in as on Sunday (8 iron at 12, driver and a mid iron at 1, 10, 11 and 18, a 3 wood to reach 13 and 15 in two).
  // fitReal shortens the hole along its tee-to-cup axis only (the corridor keeps its width) and carries the green complex (everything within
  // FIT_R0 m of the cup along that axis: creek, bridge, greenside bunkers, the azalea bank) through untouched, blending out to FIT_R1 m;
  // bunkers keep their real size, a big pond or waste area keeps its edges where they fall.
  // The same pass adds the realism round two: #12's diagonal green and the creek along its bank, #16's pond up the left and the green falling
  // to it, #10's big fairway bunker, and pine-straw beds (waste) under the pines of the back nine.
  // Par 5s at AUG_K5: a tour player reaches all four in two, Scout's good player needs a big drive and a 3 wood, so they stay a touch longer
  // (0.90) to keep the lay-up a real choice and the four still in the Masters order (13, 15, 8, 2).
  const AUG_K = .83, AUG_K5 = .9, YD = .9144, FIT_R0 = 38, FIT_R1 = 85;
  const MASTERS = { auf1: 445, auf2: 585, auf3: 350, auf4: 240, auf5: 495, auf6: 180, auf7: 450, auf8: 570, auf9: 460, au1: 495, au2: 520, au3: 155, au4: 545, au5: 495, au6: 550, au7: 170, au8: 440, au9: 465 };
  function fitReal(S0, target) { const c0 = S0.cup, ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    // along the tee-to-cup axis only (the tee is at 0, 0), so the widths across the hole (fairway to pines, the corridor) stay as traced
    const C = Math.hypot(c0[0], c0[1]), ux = c0[0] / C, uy = c0[1] / C;
    const once = k => { const A = a => k * a + (1 - k) * (1 - ss(FIT_R0, FIT_R1, Math.abs(a - C))) * (a - C), P = (x, y) => { const a = x * ux + y * uy, d = A(a) - a; return [x + d * ux, y + d * uy]; };
      const r1 = v => Math.round(v * 10) / 10, Q = q => { const m = P(q[0], q[1]); return [r1(m[0]), r1(m[1])].concat(q.slice(2)); }, S = JSON.parse(JSON.stringify(S0));
      const s1 = v => r1(A(v / uy) * uy);   // the profile is a section along y: map it where the tee-to-cup line crosses that y
      const pos = o => { const m = P(o.x, o.y); o.x = r1(m[0]); o.y = r1(m[1]); };
      const ell = o => { if (Math.max(o.rx, o.ry) <= 12) return pos(o); const ys = [P(o.x, o.y - o.ry)[1], P(o.x, o.y + o.ry)[1]], xs = [P(o.x - o.rx, o.y)[0], P(o.x + o.rx, o.y)[0]];   // a big pond or waste keeps its edges where they fall
        o.x = r1((xs[0] + xs[1]) / 2); o.y = r1((ys[0] + ys[1]) / 2); o.rx = r1(Math.abs(xs[1] - xs[0]) / 2); o.ry = r1(Math.abs(ys[1] - ys[0]) / 2); };
      S.cup = Q(S.cup); S.tee = Q(S.tee); for (const f of S.fair) f.pts = f.pts.map(Q);
      { const [X0, X1, Y0, Y1] = S.bounds, C = [[X0, Y0], [X1, Y0], [X0, Y1], [X1, Y1], [X0, c0[1]], [X1, c0[1]], [c0[0], Y1]].map(q => P(...q));
        S.bounds = [Math.floor(Math.min(...C.map(q => q[0]))), Math.ceil(Math.max(...C.map(q => q[0]))), Y0, Math.ceil(Math.max(...C.map(q => q[1])))]; }
      for (const L of S.lift || []) { if (L.type === 'profile') L.pts = L.pts.map(q => [s1(q[0]), q[1]]); else if (L.pts) L.pts = L.pts.map(Q); if (L.x != null) pos(L); }
      pos(S.green); for (const L of S.layers) { if (L.pts) L.pts = L.pts.map(Q); else if (L.s === 'semi' || L.s === 'bunker' || L.s === 'pot') pos(L); else ell(L); }
      S.trees = (S.trees || []).map(t => { if (Array.isArray(t)) return Q(t); const C = [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]].map(q => P(...q)), o = Object.assign({}, t);
        o.x0 = r1(Math.min(...C.map(q => q[0]))); o.x1 = r1(Math.max(...C.map(q => q[0]))); o.y0 = Math.max(0, r1(Math.min(...C.map(q => q[1])))); o.y1 = r1(Math.max(...C.map(q => q[1])));
        o.n = Math.max(6, Math.round(t.n * ((o.x1 - o.x0) * (o.y1 - o.y0)) / ((t.x1 - t.x0) * (t.y1 - t.y0)))); return o; });   // the same density of pines
      for (const k2 of ['blooms', 'bridges', 'straw']) if (S[k2]) S[k2].forEach(pos);
      return S; };
    let k = target / lenAlong(S0), S = once(k); for (let i = 0; i < 4; i++) { k *= target / lenAlong(S); S = once(k); } return S; }
  for (let i = 0; i < SPECS.length; i++) { const S = SPECS[i], yd = MASTERS[S.id]; if (!yd) continue; const target = yd * YD * (S.par === 5 ? AUG_K5 : AUG_K);
    const F = Math.abs(lenAlong(S) / target - 1) < .012 ? JSON.parse(JSON.stringify(S)) : fitReal(S, target); F.real = yd; F.traced = Math.round(lenAlong(S)); SPECS[i] = F; }
  // SM2_FROM must be a future Monday on or after the day this ships (a Daily changes only from a future Monday, VENUE-AUDIT.md)
  const SM2_FROM = '2026-11-09', POOL27B = POOL27.map(id => /^sm\d$/.test(id) ? id + 'v2' : id);
  // v9 the other courses' v2 holes, one Monday apart, so the four courses do not all change on one day. Each pool swaps a course's old ids for
  // the ids that retired them (spec.retired). Like SM2_FROM, each date must be a future Monday on or after the day it ships
  const swapTo = (ids, re) => ids.map(id => { const s = SPECS.find(q => q.id === id); return s && s.retired && re.test(s.retired) ? s.retired : id; });
  const LW2_FROM = '2026-11-09', POOL27C = swapTo(POOL27B, /^lw\dv2$/);
  const HP2_FROM = '2026-11-09', POOL27D = swapTo(POOL27C, /^hp\dv2$/);
  // Arvenwald (v6) stayed out of the ranked pools until Nelson had played it (2026-11-03). From MY2_FROM the v2 course joins them: 36 holes
  // Nelson, 2026-11-13: the four v2 courses start together on 2026-11-09 (the new Daily now; the live boards were cleared for the launch)
  const MY2_FROM = '2026-11-09', POOL36 = POOL27D.concat(SPECS.filter(s => /^my\dv2$/.test(s.id)).map(s => s.id));
  // v9c (Nelson, 2026-11-16): Granite Knoll redesigned with a new id. From MY3_FROM (a Monday) my2v3 replaces my2v2; every day before keeps my2v2
  // (Nelson, 2026-11-19: swap it in now: MY3_FROM moved from 2026-11-23 to Monday 2026-11-16; rounds of 2026-11-16 to 2026-11-19 on The Tor
  // no longer replay exactly)
  const MY3_FROM = '2026-11-16', POOL36B = POOL36.map(id => id === 'my2v2' ? 'my2v3' : id);
  // v10 (2026-12-01): Augusta National and The Lakes join the ranked Daily and Weekend from REAL_FROM (a Monday). Days before keep the 36-hole pool, so old replays still verify.
  const REAL_FROM = '2026-12-07', POOL54 = POOL36B.concat(SPECS.filter(s => /^(au|lk)\d$/.test(s.id)).map(s => s.id), SPECS.filter(s => /^(auf|lkf)\d$/.test(s.id)).map(s => s.id), SPECS.filter(s => /^pbf?\d$/.test(s.id)).map(s => s.id)); // v10c: plus the two front nines (auf1-auf9, lkf1-lkf9), 72 holes; v11: plus Pebble Beach (pbf1-pbf9, pb1-pb9), 90
  const POOLS = [{ from: '0000-00-00', ids: POOL27 }, { from: SM2_FROM, ids: POOL27B }, { from: LW2_FROM, ids: POOL27C }, { from: HP2_FROM, ids: POOL27D }, { from: MY2_FROM, ids: POOL36 }, { from: MY3_FROM, ids: POOL36B }, { from: REAL_FROM, ids: POOL54 }];
  const poolFor = key => { let P = POOLS[0]; for (const q of POOLS) if (String(key) >= q.from) P = q; return P; };
  const cache = {};
  // v5d: 'sm1' is the designed hole; 'sm1@B' is the same hole with one of its named pins (F front, M middle, B back, T tucked). Daily and Weekend
  // rounds play pinned ids, so the server replay (which builds holes from the round's ids) gets the same cup with no other change.
  const PIN_KEYS = ['F', 'M', 'B', 'T'];
  const hole = id => { if (cache[id]) return cache[id]; const at = String(id).indexOf('@'); if (at < 0) return cache[id] = build(SPECS.find(s => s.id === id));
    const b = id.slice(0, at), k = id.slice(at + 1), base = hole(b), P = base.pinList(), pin = P.find(q => q.k === k) || P[0];
    const H = build(Object.assign({}, base.spec, { cup: pin.c })); H.id = id; H.baseId = b; H.pin = pin; return cache[id] = H; };
  const setSpec = spec => { const i = SPECS.findIndex(s => s.id === spec.id); if (i >= 0) SPECS[i] = spec; else SPECS.push(spec); delete cache[spec.id]; return hole(spec.id); }; // the editor
  const API = { SPECS, POOLS, SM2_FROM, LW2_FROM, HP2_FROM, MY2_FROM, MY3_FROM, REAL_FROM, poolFor, build, hole, setSpec, PIN_KEYS, GREENS: 'v5d', SID, ell, polyDist, inside, org, fb2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfHoles = API;
})(typeof window !== 'undefined' ? window : globalThis);
