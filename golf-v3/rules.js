// Scout Golf v3 rules: which holes a day uses, the wind for each stroke, and how a stroke log becomes a scorecard.
// Shared by the game, the solver, the tests and the server replay (api/_lib/replay/swing.js).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, SIM = node ? require('./sim.js') : root.GolfSim, HO = node ? require('./holes.js') : root.GolfHoles, SW = node ? require('./swing.js') : root.GolfSwing;
  const { msin, mcos, rad, matan, PI } = SIM.DM;
  function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // the day's sky: the same tables and weights as golf-v3/presets.js (A2), kept here as plain numbers so the server can run it
  const WIND = { clear: [2, 7], overcast: [4, 10], rain: [8, 14], wind: [12, 18], fog: [0, 3] };
  const pick = (r, w) => { let x = r() * w.reduce((a, b) => a + b[1], 0); for (const [k, v] of w) if ((x -= v) < 0) return k; return w[0][0]; };
  function skyFor(key) { const r = rng(hash('golf-sky:' + key)), time = pick(r, [['dawn', 2], ['midday', 4], ['golden', 3], ['dusk', 1]]);
    const weather = pick(r, [['clear', 5], ['overcast', 2], ['wind', 2], ['rain', 1.2], ['fog', time === 'dawn' ? 2.5 : .6]]), W = WIND[weather];
    return { time, weather, mph: Math.round(W[0] + r() * (W[1] - W[0])), dir: Math.round(r() * 360) }; }
  // the hole pool is versioned by day (holes.js POOLS): a key always draws from the pool that was live on that day, so a round replays with the pool of its own day.
  const poolIds = key => HO.poolFor ? HO.poolFor(key).ids : HO.SPECS.map(s => s.id), v1 = key => poolIds(key).length <= 9; // a nine-hole pool plays all nine; a larger pool picks nine
  const byPar = (p, key) => HO.SPECS.filter(s => s.par === p && poolIds(key).includes(s.id)).map(s => s.id);
  // a daily: one par 3, one par 4, one par 5 from the seed. weekend: v1 = all nine in pool order; v2 = nine from the larger pool
  // (3 of each par, one course's holes favoured so the round has one setting's feel, then ordered 4-3-5-4-3-5-4-3-5... by par mix).
  // v5d: every Daily and Weekend hole is played at one of its named pins (holes.js 'id@K'), seeded by the day, the mode and the hole; the hole picks are unchanged
  const pinned = (key, mode, R) => { if (!HO.PIN_KEYS) return R; R.holes = R.holes.map(id => id + '@' + HO.PIN_KEYS[Math.floor(rng(hash('golf3-pin:' + mode + ':' + key + ':' + id))() * HO.PIN_KEYS.length)]); return R; };
  function round(key, mode) { return pinned(key, mode === 'weekend' ? 'weekend' : 'daily', round0(key, mode)); }
  function round0(key, mode) { const sky = skyFor(key);
    if (mode === 'weekend') { if (v1(key)) return { key, mode, sky, holes: poolIds(key) };
      const r = rng(hash('golf3-weekend:' + key)), ids = poolIds(key), cs = [...new Set(ids.map(id => HO.SPECS.find(s => s.id === id).course))], home = cs[Math.floor(r() * cs.length)], pick = {};
      for (const p of [3, 4, 5]) { const L = byPar(p, key), own = L.filter(id => HO.SPECS.find(s => s.id === id).course === home), rest = L.filter(id => !own.includes(id)), out = [];
        const take = A => { const i = Math.floor(r() * A.length); out.push(A.splice(i, 1)[0]); }; const A = own.slice(), B = rest.slice();
        while (out.length < 3 && A.length) take(A); while (out.length < 3 && B.length) take(B); pick[p] = out; }
      const order = [4, 3, 5, 4, 3, 5, 4, 3, 5], k = { 3: 0, 4: 0, 5: 0 }; return { key, mode, sky, holes: order.map(p => pick[p][k[p]++]) }; }
    const r = rng(hash('golf3-holes:' + key)); return { key, mode: 'daily', sky, holes: [3, 4, 5].map(p => { const L = byPar(p, key); return L[Math.floor(r() * L.length)]; }) }; }
  // the wind for one stroke: the day's wind turned into the hole's frame, times the hole's exposure, with a gust from the seed
  // v8 sea wind (spec.sea, Saltmarsh v2 only): on the links the day's wind also swings by up to sea.turn degrees and changes strength
  // (x sea.lo to sea.hi) from hole to hole, with a sea breeze of at least sea.min mph. Seeded by the day and the base hole (not the pin or
  // the stroke), so every golfer and every replay of the day gets the same wind on that hole
  function seaWind(R, H) { const s = H.spec && H.spec.sea; if (!s) return { mph: R.sky.mph, dir: R.sky.dir };
    const q = rng(hash(`seawind:${R.key}:${H.baseId || H.id}`)), turn = (q() * 2 - 1) * s.turn, k = s.lo + q() * (s.hi - s.lo); return { mph: Math.max(R.sky.mph, s.min || 0) * k, dir: R.sky.dir + turn }; }
  function windFor(R, holeId, stroke) { const H = HO.hole(holeId), r = rng(hash(`gust:${R.key}:${holeId}:${stroke}`)), gust = .75 + r() * .5, turn = (r() * 2 - 1) * 12, sw = seaWind(R, H);
    const mps = sw.mph * .44704 * H.exposure * gust, a = rad(sw.dir + turn - H.bearing);
    return { v: [Math.round(msin(a) * mps * 100) / 100, Math.round(mcos(a) * mps * 100) / 100], mph: Math.round(sw.mph * H.exposure * gust), gust }; }
  const puttMax = d => Math.max(8, Math.min(32, d * 2 + 4));
  // the flagstick comes out for a putt from inside FLAG_OUT m; long putts and every other shot play with the pin in
  const FLAG_OUT = 7, flagOut = (d, club) => club === 'P' && d < FLAG_OUT;
  // the assist levels (docs/systems-design.md sections 1 and 5a, Nelson 2026-11-03). The stored ids match Smash and Sixes. aids = what the
  // game shows (game.js): ring = the target ring and line, tick = the sweet-spot tick on the pullback, preview = the landing preview on the
  // map, distance = the drag-distance ring and the putt's "plays X m", chip = the green-read chip by the cup. No level shows the wind or the
  // break line. Beginner and Amateur also help the strike in the sim, so the round's level is part of the replay (R.level, from the record):
  //   aim   a swipe that misses the target line by less than win degrees is drawn toward it by up to pull (less near the edge of the window)
  //   putt  steady: the putting stroke's wobble and path are cut by this share (a steadier start line); pace: a putt within win of the pace
  //         that rolls the putt's length plus 30 cm is drawn toward it by up to pull; line: a start line within lineWin degrees of the line
  //         that finishes nearest the hole at that pace is drawn toward it by up to linePull. Help in the sim only: nothing draws the break
  // A round with no level (every round before levels) has no help, so its replay is unchanged.
  const LEVELS = {
    beginner:     { name: 'Beginner', aids: { ring: 1, tick: 1, preview: 1, distance: 1, chip: 1 }, aim: { win: 8, pull: .6 }, putt: { steady: .6, win: .4, pull: .5, lineWin: 3, linePull: .35 } },
    intermediate: { name: 'Amateur',  aids: { ring: 1, distance: 1, chip: 1 }, aim: { win: 5, pull: .35 }, putt: { steady: .35, win: .25, pull: .3, lineWin: 2, linePull: .2 } },
    advanced:     { name: 'Pro',      aids: { ring: 1 } },
    elite:        { name: 'Elite',    aids: {} } };
  const LEVEL_IDS = Object.keys(LEVELS), levelOf = R => (R && LEVELS[R.level]) || null;
  const atan2d = (y, x) => (x > 0 ? matan(y / x) : x < 0 ? matan(y / x) + (y >= 0 ? PI : -PI) : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0) * 180 / PI; // the sim's own arctangent
  // the help of a level for one stroke: the stroke as the sim takes it (the log keeps what the player did)
  function assisted(L, H, b, club, e, d, lie, ballVer) {
    if (!L || !e.c) return e;
    if (club !== 'P' && L.aim && e.tx != null) { const tb = atan2d(e.tx / 10 - b[0], e.ty / 10 - b[1]), a = e.a / 100, off = ((a - tb) % 360 + 540) % 360 - 180, m = off < 0 ? -off : off;
      if (m < L.aim.win) return { ...e, a: Math.round(((a - off * L.aim.pull * (1 - m / L.aim.win)) % 360 + 360) % 360 * 100) }; return e; }
    if (club === 'P' && L.putt) { const P = L.putt, x = { ...e, path: Math.round((e.path || 0) * (1 - P.steady)), wob: Math.round((e.wob || 0) * (1 - P.steady)) }, pm = puttMax(d), want = d + .3, nP = flagOut(d, 'P');
      const roll = (a, p) => SIM.shoot(H, b, a, 'P', p, 0, 0, [0, 0], { puttMax: pm, lie, calm: true, noPin: nP, ballV: ballVer }), far = (q, c) => Math.sqrt((q[0] - c[0]) * (q[0] - c[0]) + (q[1] - c[1]) * (q[1] - c[1]));
      const a = e.a / 100; let lo = .02, hi = 1; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (far(roll(a, m).end, b) < want) lo = m; else hi = m; }
      const ref = (lo + hi) / 2, p = e.p / 1000, dr = p / ref - 1, m = dr < 0 ? -dr : dr;
      if (m < P.win) x.p = Math.round((p + (ref - p) * P.pull * (1 - m / P.win)) * 1000);
      // the line that finishes nearest the hole at the reference pace, searched within lineWin of the struck line (a holed putt scores 0)
      const miss = t => { const r = roll(t, ref); return r.holed ? 0 : far(r.end, H.cup); }; let best = a, bv = miss(a);
      for (let s = P.lineWin / 4, it = 0; it < 3; it++, s /= 2) { const c = best; for (const t of [c - 2 * s, c - s, c + s, c + 2 * s]) { const off = t - a; if (off < -P.lineWin || off > P.lineWin) continue; const v = miss(t); if (v < bv) { bv = v; best = t; } } }
      const off = best - a, mo = off < 0 ? -off : off; if (mo > 0) x.a = Math.round(((a + off * P.linePull * (1 - mo / (P.lineWin * 1.25))) % 360 + 360) % 360 * 100);
      return x; }
    return e; }
  // ---------- clean drops (swing-drops, Nelson 2026-11-13: "a clean drop area for hitting water or unplayable terrain") ----------
  // After water or an unplayable lie the next shot is played from a clean, fair spot: Scout never stands on a cliff, a steep bank, in a tree
  // or by the water's edge. The rule (DROPS.md has the full text):
  //   water       1 stroke. The reference point E is where the ball last crossed into the water (sim.js out.entry). The drop is the hole's
  //               drop zone when it names one for that place (spec.drops), else the nearest clean spot within DROP.reach m of E that is no
  //               nearer the hole than E (lateral relief), else the first clean spot back on the line from the hole through E, else the spot
  //               the stroke was played from (stroke and distance)
  //   unplayable  1 stroke, automatic: the ball stops on a face steeper than 45 %, at a drop-off where Scout cannot stand, or against a
  //               trunk. E = where it stopped; the same search
  //   out of bounds  1 stroke, played again from the same spot (stroke and distance, as before)
  // A clean spot (dropCheck): in bounds by DROP.edge m; fairway, first cut, rough, waste, fescue, tee or fringe (not sand, water, a path
  // or the green); ball slope under DROP.slope; the stance disc (DROP.stance m) dry, out of sand and within DROP.rise m of the ball's height;
  // no water within DROP.water m; no drop-off or wall of more than DROP.lipRise m within DROP.lip m; no trunk or low crown in the swing
  // space; and the line toward the hole climbs no wall a wedge cannot clear in the first DROP.play m. The cost is the distance from E plus
  // a small charge for a worse grass (DROP_SURF), so the drop is close to where the ball went in, on the best grass nearby.
  // Deterministic for the server replay: integer grid offsets, Math.sqrt only, the hole's own h, grad, surf and trees.
  // Versioned like the hole pools: a ranked Daily or Weekend before DROPS_FROM keeps the old rule (sim.js backOff), so its replay is
  // unchanged; Free play and the Range always play the new rule.
  const DROPS_FROM = HO.SM2_FROM || '2026-11-30';
  const dropsV = R => R && R.dropsV ? R.dropsV : (R && (R.mode === 'daily' || R.mode === 'weekend') && String(R.key) < DROPS_FROM) ? 1 : 2; // R.dropsV: the tools and tests only (the server builds R from the key)
  const DROP = { reach: 40, edge: 3, slope: .25, stance: 1.2, rise: .4, water: 3, lip: 4, lipRise: 1.6, trunk: 2.5, crown: .5, play: 24, wall: .6, line: 200, steep: .45, cliff: 1, inTrunk: .6 };
  const DROP_SURF = { fairway: 0, tee: 0, semi: .5, fringe: 1, rough: 2, waste: 3, fescue: 6 }; // the charge, in metres of distance, for a worse grass
  const RING = [[1, 0], [.9239, .3827], [.7071, .7071], [.3827, .9239], [0, 1], [-.3827, .9239], [-.7071, .7071], [-.9239, .3827], [-1, 0], [-.9239, -.3827], [-.7071, -.7071], [-.3827, -.9239], [0, -1], [.3827, -.9239], [.7071, -.7071], [.9239, -.3827]]; // 16 ways round, written out (no trig)
  const OFFS = (() => { const L = [], n = DROP.reach; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d2 = i * i + j * j; if (d2 <= n * n) L.push([i, j, Math.sqrt(d2)]); }
    return L.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]); })(); // nearest first; a total order, so every engine walks it the same way
  const d2 = (a, b) => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]);
  // trees near (x, y): the 10 m buckets round it, so a wide crown in the next bucket counts too
  function treesBy(H, x, y, fn) { for (const dx of [-5, 0, 5]) for (const dy of [-5, 0, 5]) for (const t of H.treesNear(x + dx, y + dy)) if (fn(t)) return true; return false; }
  // the surface charge of a clean spot (0 best), or -1 when (x, y) is not a clean drop. near2: the drop must be at least this far (squared) from the cup
  function dropCheck(H, x, y, near2) {
    const C = H.cup, E = DROP.edge; if (!(H.inBounds(x - E, y - E) && H.inBounds(x + E, y + E))) return -1;
    if (near2 != null && (x - C[0]) * (x - C[0]) + (y - C[1]) * (y - C[1]) < near2) return -1;
    const pen = DROP_SURF[H.surf(x, y)]; if (pen == null) return -1;
    const g = H.grad(x, y); if (g[0] * g[0] + g[1] * g[1] > DROP.slope * DROP.slope) return -1;
    const z = H.h(x, y);
    for (const [ux, uy] of RING) { const sx = x + ux * DROP.stance, sy = y + uy * DROP.stance, ss = H.surf(sx, sy);
      if (ss === 'water' || ss === 'ob' || ss === 'bunker' || ss === 'pot' || !(H.h(sx, sy) - z <= DROP.rise && z - H.h(sx, sy) <= DROP.rise)) return -1;
      if (H.surf(x + ux * DROP.water, y + uy * DROP.water) === 'water' || H.surf(x + ux * DROP.water / 2, y + uy * DROP.water / 2) === 'water') return -1;
      const lz = H.h(x + ux * DROP.lip, y + uy * DROP.lip) - z; if (lz > DROP.lipRise || lz < -DROP.lipRise) return -1; }
    if (treesBy(H, x, y, t => { const r = DROP.trunk + DROP.crown * t[2]; return d2(t, [x, y]) < r * r; })) return -1;
    const dx = C[0] - x, dy = C[1] - y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
    for (let s = 2; s <= DROP.play && s < dl; s += 2) if (H.h(x + dx / dl * s, y + dy / dl * s) - z > DROP.wall * s + 1) return -1;
    return pen; }
  // where the ball is dropped. E: the reference point; O: where the stroke was played from (stroke and distance, the last resort)
  function dropAt(H, E, O) {
    const near2 = d2(E, H.cup), Z = H.spec && H.spec.drops;
    if (Z) { let best = null, bd = Infinity; for (const z of Z) { const d = d2(E, z.at), b = z.box, hit = b ? E[0] >= b[0] && E[0] <= b[1] && E[1] >= b[2] && E[1] <= b[3] : d <= z.near * z.near; if (hit && d < bd) { bd = d; best = z; } } if (best) return { at: best.at.slice(), kind: 'zone' }; } // holes.js DROP_ZONES
    let best = null, bc = Infinity;
    for (const o of OFFS) { if (o[2] > bc) break; const x = E[0] + o[0], y = E[1] + o[1], pen = dropCheck(H, x, y, near2); if (pen < 0) continue; if (o[2] + pen < bc) { bc = o[2] + pen; best = [x, y]; } }
    if (best) return { at: best, kind: 'near' };
    const dx = E[0] - H.cup[0], dy = E[1] - H.cup[1], dl = Math.sqrt(dx * dx + dy * dy) || 1;
    for (let s = DROP.reach + 2; s <= DROP.line; s += 2) { const x = E[0] + dx / dl * s, y = E[1] + dy / dl * s; if (!H.inBounds(x, y)) break; if (dropCheck(H, x, y, near2) >= 0) return { at: [x, y], kind: 'line' }; }
    return { at: O.slice(), kind: 'back' }; }
  // an unplayable lie (clean drops, automatic): a face steeper than DROP.steep, a drop-off of more than DROP.cliff m within a metre (where Scout would
  // stand), or against a trunk. Never on the green or the fringe, and never in sand (a pot's face is played: that is the hazard)
  function unplayable(H, b) { const s = H.surf(b[0], b[1]); if (s === 'green' || s === 'fringe' || s === 'pot' || s === 'bunker') return false;
    const g = H.grad(b[0], b[1]); if (g[0] * g[0] + g[1] * g[1] > DROP.steep * DROP.steep) return true;
    const z = H.h(b[0], b[1]); for (const [ux, uy] of RING) if (z - H.h(b[0] + ux * .9, b[1] + uy * .9) > DROP.cliff) return true;
    return treesBy(H, b[0], b[1], t => d2(t, b) < DROP.inTrunk * DROP.inTrunk); }
  // ---------- the lie at the ball (swing-lie, Nelson 2026-11-16, LIES.md) ----------
  // Lie version 2: more lie kinds (sim.js LIE_ODDS, LIES: sitting down, a divot, buried, a fried egg, bare ground) and the slope at the
  // ball read on its own (sim.js slopeFx: above the feet pulls, below pushes, uphill launches higher and carries shorter, downhill runs).
  // Versioned like the drops: a ranked Daily or Weekend before LIES_FROM keeps the old lie (version 1), so its replay is unchanged; Free
  // play and the Range always play the new lie. LIES_FROM must be a future Monday on or after the day this ships (VENUE-AUDIT.md)
  const LIES_FROM = '2026-11-23';
  // the ball version (BALL.md, sim.js penCR/SETTLE/SLOPE_K; Nelson 2026-12-02): 2 = the bounce and roll fix (no skipping hops, no runaway downhill
  // rolls off the green). Versioned like the lie: a ranked Daily or Weekend before BALL_FROM (the first Monday after it ships) keeps ball version 1,
  // so its replay is unchanged; Free play and the Range play version 2 at once. R.ballV: the tools and tests only (the server builds R from the key)
  const BALL_FROM = '2026-12-07';
  const ballV = R => R && R.ballV ? R.ballV : (R && (R.mode === 'daily' || R.mode === 'weekend') && String(R.key) < BALL_FROM) ? 1 : 2;
  // The club vs lie fit (sim.js FIT, CLUBS.md v7): versioned the same way. A ranked Daily or Weekend before CLUBS_FROM plays version 1 (no
  // fit), so its replay is unchanged; Free play and the Range play version 2 now. CLUBS_FROM is the Monday after this shipped (2026-12-02)
  const CLUBS_FROM = '2026-12-07';
  const clubsV = R => R && R.clubsV ? R.clubsV : (R && (R.mode === 'daily' || R.mode === 'weekend') && String(R.key) < CLUBS_FROM) ? 1 : 2; // R.clubsV: the tools and tests only
  const liesV = R => R && R.liesV ? R.liesV : (R && (R.mode === 'daily' || R.mode === 'weekend') && String(R.key) < LIES_FROM) ? 1 : 2; // R.liesV: the tools and tests only (the server builds R from the key)
  // the lie in plain words for the HUD (game.js hud; LIES.md): { kind, lie, slope }. lie: the lie kind and its effect ('' for a clean lie on
  // good grass); slope: the strongest slope effect at the ball for this aim ('' under SLOPE_SHOW). Lie version 2 only (version 1 rounds
  // show the old HUD). The words say what the sim does, nothing more
  const LIE_WORDS = { flier: 'Sitting up: less spin, it runs', down: 'Sitting down: less power, less spin', divot: 'In a divot: it comes out low',
    buried: 'Buried: less power, less control', egg: 'Fried egg: less power, no spin', plugged: 'Plugged: it comes out low and weak', bare: 'Bare ground: it comes out low' };
  const CLEAN_WORDS = { rough: LIE_WORDS.down, semi: 'A little less spin', fescue: 'Long grass: wedge it out', bunker: 'Clean in the sand', pot: 'Steep face: get it out', waste: 'Sandy scrub: it runs' };
  const SLOPE_SHOW = .03;
  function lieInfo(H, b, aimDeg, R) { const s = H.surf(b[0], b[1]), kind = SIM.lieKind(s, b, 2), sl = slopeAt(H, b, aimDeg, 2), m = SIM.SLOPE_MAX, c = q => Math.max(-m, Math.min(m, q));
    const up = c(sl.up), side = c(sl.side), su = up < 0 ? -up : up, ss = side < 0 ? -side : side; let slope = '';
    if (s !== 'green' && (su > SLOPE_SHOW || ss > SLOPE_SHOW)) slope = ss * 1.4 >= su ? (side > 0 ? 'Ball above your feet: it pulls left' : 'Ball below your feet: it pushes right') : (up > 0 ? 'Uphill: it flies higher and shorter' : 'Downhill: it flies lower and runs');
    return { kind, lie: kind ? LIE_WORDS[kind] : CLEAN_WORDS[s] || '', slope, v: liesV(R) }; }
  // one stroke. st = { ball, strokes, done, picked }. e = { a (centidegrees), p 0..1000, sx, sy -10..10, club, ms }. R.level = the round's assist level
  function stroke(R, holeId, st, e0) {
    const H = HO.hole(holeId), lie = H.surf(st.ball[0], st.ball[1]), d = Math.hypot(H.cup[0] - st.ball[0], H.cup[1] - st.ball[1]);
    let club = e0.club; if (!SIM.CLUBS.some(c => c.id === club) || !SIM.allowed(club, lie)) club = SIM.suggest(d, lie);
    const w = windFor(R, holeId, st.strokes), bv = ballV(R), e = assisted(levelOf(R), H, st.ball, club, e0, d, lie, bv), lv = liesV(R); let res, sk = null;
    if (e.c) { sk = SW.resolve({ ...e, c: club === 'P' ? 'push' : e.c }, slopeAt(H, st.ball, e.a / 100, lv)); // new controls: gesture integers + the lie -> the strike
      res = SIM.shoot(H, st.ball, e.a / 100, club, sk.p, club === 'P' ? 0 : sk.sx, club === 'P' ? 0 : sk.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie, acc: sk.acc, strike: sk, noPin: flagOut(d, club), set: e.set, up: e.up, lieV: lv, ballV: bv, clubV: clubsV(R) }); res.swing = sk; }
    else res = SIM.shoot(H, st.ball, e.a / 100, club, e.p / 1000, e.sx, e.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie, noPin: flagOut(d, club), set: e.set, up: e.up, lieV: lv, ballV: bv, clubV: clubsV(R) });
    // landing target precision (decimetres in the log): the first bounce, or where it stopped / went in
    if (e !== e0) res.assist = { a: e.a, p: e.p }; // what the level changed (game.js may show it)
    if (e.tx != null && club !== 'P' && !res.ob) { const L0 = res.landings[0] || res.drop || res.end; res.miss = Math.round(Math.hypot(L0[0] - e.tx / 10, L0[1] - e.ty / 10) * 10) / 10; }
    if (e.tx != null && club !== 'P' && res.ob) res.miss = 99;
    const n = { ball: st.ball, strokes: st.strokes + 1, putts: st.putts + (club === 'P' ? 1 : 0), done: false, picked: false, last: res };
    if (dropsV(R) === 1) { if (res.water) { n.strokes++; n.ball = res.drop; n.pen = 'water'; } else if (res.ob) { n.strokes++; n.pen = 'ob'; } else n.ball = res.end; }
    else if (res.water) { const E = res.entry || res.drop, D = dropAt(H, E, st.ball); n.strokes++; n.pen = 'water'; n.ball = D.at; n.drop = { at: D.at, from: E, kind: D.kind }; }
    else if (res.ob) { n.strokes++; n.pen = 'ob'; n.drop = { at: st.ball, from: res.end, kind: 'back' }; }
    else if (!res.holed && unplayable(H, res.end)) { const D = dropAt(H, res.end, st.ball); n.strokes++; n.pen = 'unplayable'; n.ball = D.at; n.drop = { at: D.at, from: res.end, kind: D.kind }; }
    else n.ball = res.end;
    if (!(isFinite(n.ball[0]) && isFinite(n.ball[1])) || !H.inBounds(n.ball[0], n.ball[1]) || H.surf(n.ball[0], n.ball[1]) === 'water') { n.ball = st.ball; n.pen = n.pen || 'reset'; } // v4 safety net: never leave the ball somewhere unplayable
    if (res.holed) n.done = true; else if (n.strokes >= H.par + 4) { n.done = true; n.picked = true; n.strokes = H.par + 4; } // pick up at par + 4
    return n; }
  // v: the lie version (liesV), carried to swing.js resolve, which reads the slope one way or the other
  function slopeAt(H, b, aimDeg, v) { const g = H.grad(b[0], b[1]), a = rad(aimDeg), f = [msin(a), mcos(a)];
    const up = g[0] * f[0] + g[1] * f[1], side = g[0] * f[1] - g[1] * f[0];
    // v6 relief: on a hole with big relief a lie reads at most 10 % each way, at 0.6 strength (up to 6 %): steep hillsides stay playable and the
    // effect stays small and readable. The first 27 holes have no relief flag and read the slope as before
    if (H.spec && H.spec.relief) { const c = q => Math.max(-.1, Math.min(.1, q)) * .6; return v === 2 ? { up: c(up), side: c(side), v } : { up: c(up), side: c(side) }; }
    return v === 2 ? { up, side, v } : { up, side }; }
  const start = holeId => ({ ball: HO.hole(holeId).tee.slice(), strokes: 0, putts: 0, done: false });
  // the scorecard from a log: entries { hole: 1-based index in the round, a, p, sx, sy, club, ms }
  function recordFrom(R, inputs) { // R.level: the round's assist level (the help in the sim)
    const strokes = [], putts = [], picked = [], miss = []; let i = 0, abandoned = false;
    R.holes.forEach((id, k) => { let st = start(id); const M = []; while (!st.done && i < inputs.length && inputs[i].hole === k + 1) { st = stroke(R, id, st, inputs[i++]); if (st.last.miss != null) M.push(st.last.miss); } miss.push(M);
      if (!st.done) abandoned = true; strokes.push(st.strokes); putts.push(st.putts); picked.push(!!st.picked); });
    const par = R.holes.reduce((a, id) => a + HO.hole(id).par, 0), total = strokes.reduce((a, b) => a + b, 0);
    const all = miss.flat(), precision = all.length ? { shots: all.length, avg: Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10, best: Math.min(...all) } : null;
    return { holes: R.holes, strokes, putts, picked, total, toPar: total - par, abandoned: abandoned || i < inputs.length, miss, precision, level: levelOf(R) ? R.level : undefined }; }
  // a challenge link: the round key, mode, name and the stroke log, packed small
  function pack(o) { const s = JSON.stringify([o.key, o.mode, o.name || '', o.inputs.map(e => e.c ? [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms, SW.KINDS.indexOf(e.c), e.path, e.wob, e.tx == null ? null : e.tx, e.ty == null ? null : e.ty].concat(e.set && e.set !== 'starter' ? [e.set] : []) : [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms])].concat(LEVELS[o.level] ? [o.level] : [])); // the level last, so a link from before levels unpacks as before
    return (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s).toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unpack(t) { try { const b = t.replace(/-/g, '+').replace(/_/g, '/'), s = typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString();
    const [key, mode, name, L, level] = JSON.parse(s); return { key, mode, name, level: LEVELS[level] ? level : undefined, inputs: L.map(([hole, a, p, sx, sy, club, ms, c, path, wob, tx, ty, set], i) => { const e = { tick: i, hole, type: 'stroke', a, p, sx, sy, club, ms };
      if (c != null) { e.c = SW.KINDS[c]; e.path = path; e.wob = wob; if (tx != null) { e.tx = tx; e.ty = ty; } if (set) e.set = set; } return e; }) }; } catch (e) { return null; } }
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const API = { LEVELS, LEVEL_IDS, levelOf, assisted, hash, rng, skyFor, round, windFor, stroke, slopeAt, start, recordFrom, puttMax, flagOut, FLAG_OUT, pack, unpack, dayKey, DROPS_FROM, DROP, DROP_SURF, dropsV, dropCheck, dropAt, unplayable, LIES_FROM, liesV, CLUBS_FROM, clubsV, lieInfo, LIE_WORDS, BALL_FROM, ballV };
  if (node) module.exports = API; else root.GolfRules = API;
})(typeof window !== 'undefined' ? window : globalThis);
