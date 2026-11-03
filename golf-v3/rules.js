// Scout Golf v3 rules: which holes a day uses, the wind for each stroke, and how a stroke log becomes a scorecard.
// Shared by the game, the solver, the tests and the server replay (api/_lib/replay/swing.js).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, SIM = node ? require('./sim.js') : root.GolfSim, HO = node ? require('./holes.js') : root.GolfHoles, SW = node ? require('./swing.js') : root.GolfSwing;
  const { msin, mcos, rad } = SIM.DM;
  function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // the day's sky: the same tables and weights as golf/presets.js (A2), kept here as plain numbers so the server can run it
  const WIND = { clear: [2, 7], overcast: [4, 10], rain: [8, 14], wind: [12, 18], fog: [0, 3] };
  const pick = (r, w) => { let x = r() * w.reduce((a, b) => a + b[1], 0); for (const [k, v] of w) if ((x -= v) < 0) return k; return w[0][0]; };
  function skyFor(key) { const r = rng(hash('golf-sky:' + key)), time = pick(r, [['dawn', 2], ['midday', 4], ['golden', 3], ['dusk', 1]]);
    const weather = pick(r, [['clear', 5], ['overcast', 2], ['wind', 2], ['rain', 1.2], ['fog', time === 'dawn' ? 2.5 : .6]]), W = WIND[weather];
    return { time, weather, mph: Math.round(W[0] + r() * (W[1] - W[0])), dir: Math.round(r() * 360) }; }
  // the hole pool is versioned by day (holes.js POOLS): a key always draws from the pool that was live on that day, so a round replays with the pool of its own day.
  const poolIds = key => HO.poolFor ? HO.poolFor(key).ids : HO.SPECS.map(s => s.id), v1 = key => poolIds(key).length <= 9; // a nine-hole pool plays all nine; a larger pool picks nine
  const byPar = (p, key, ids) => { ids = ids || poolIds(key); return HO.SPECS.filter(s => s.par === p && ids.includes(s.id)).map(s => s.id); };
  const weekIds = key => (HO.poolFor && HO.poolFor(key).weekend) || poolIds(key); // v6: the Weekend may draw from a larger list than the Daily
  // a daily: one par 3, one par 4, one par 5 from the seed. weekend: v1 = all nine in pool order; v2 = nine from the larger pool
  // (3 of each par, one course's holes favoured so the round has one setting's feel, then ordered 4-3-5-4-3-5-4-3-5... by par mix).
  // v5d: every Daily and Weekend hole is played at one of its named pins (holes.js 'id@K'), seeded by the day, the mode and the hole; the hole picks are unchanged
  const pinned = (key, mode, R) => { if (!HO.PIN_KEYS) return R; R.holes = R.holes.map(id => id + '@' + HO.PIN_KEYS[Math.floor(rng(hash('golf3-pin:' + mode + ':' + key + ':' + id))() * HO.PIN_KEYS.length)]); return R; };
  function round(key, mode) { return pinned(key, mode === 'weekend' ? 'weekend' : 'daily', round0(key, mode)); }
  function round0(key, mode) { const sky = skyFor(key);
    if (mode === 'weekend') { if (v1(key)) return { key, mode, sky, holes: poolIds(key) };
      const r = rng(hash('golf3-weekend:' + key)), ids = weekIds(key), cs = [...new Set(ids.map(id => HO.SPECS.find(s => s.id === id).course))], home = cs[Math.floor(r() * cs.length)], pick = {};
      for (const p of [3, 4, 5]) { const L = byPar(p, key, ids), own = L.filter(id => HO.SPECS.find(s => s.id === id).course === home), rest = L.filter(id => !own.includes(id)), out = [];
        const take = A => { const i = Math.floor(r() * A.length); out.push(A.splice(i, 1)[0]); }; const A = own.slice(), B = rest.slice();
        while (out.length < 3 && A.length) take(A); while (out.length < 3 && B.length) take(B); pick[p] = out; }
      const order = [4, 3, 5, 4, 3, 5, 4, 3, 5], k = { 3: 0, 4: 0, 5: 0 }; return { key, mode, sky, holes: order.map(p => pick[p][k[p]++]) }; }
    const r = rng(hash('golf3-holes:' + key)); return { key, mode: 'daily', sky, holes: [3, 4, 5].map(p => { const L = byPar(p, key); return L[Math.floor(r() * L.length)]; }) }; }
  // the wind for one stroke: the day's wind turned into the hole's frame, times the hole's exposure, with a gust from the seed
  function windFor(R, holeId, stroke) { const H = HO.hole(holeId), r = rng(hash(`gust:${R.key}:${holeId}:${stroke}`)), gust = .75 + r() * .5, turn = (r() * 2 - 1) * 12;
    const mps = R.sky.mph * .44704 * H.exposure * gust, a = rad(R.sky.dir + turn - H.bearing);
    return { v: [Math.round(msin(a) * mps * 100) / 100, Math.round(mcos(a) * mps * 100) / 100], mph: Math.round(R.sky.mph * H.exposure * gust), gust }; }
  const puttMax = d => Math.max(8, Math.min(32, d * 2 + 4));
  // the flagstick comes out for a putt from inside FLAG_OUT m; long putts and every other shot play with the pin in
  const FLAG_OUT = 7, flagOut = (d, club) => club === 'P' && d < FLAG_OUT;
  // one stroke. st = { ball, strokes, done, picked }. e = { a (centidegrees), p 0..1000, sx, sy -10..10, club, ms }
  function stroke(R, holeId, st, e) {
    const H = HO.hole(holeId), lie = H.surf(st.ball[0], st.ball[1]), d = Math.hypot(H.cup[0] - st.ball[0], H.cup[1] - st.ball[1]);
    let club = e.club; if (!SIM.CLUBS.some(c => c.id === club) || !SIM.allowed(club, lie)) club = SIM.suggest(d, lie);
    const w = windFor(R, holeId, st.strokes); let res, sk = null;
    if (e.c) { sk = SW.resolve({ ...e, c: club === 'P' ? 'push' : e.c }, slopeAt(H, st.ball, e.a / 100)); // new controls: gesture integers + the lie -> the strike
      res = SIM.shoot(H, st.ball, e.a / 100, club, sk.p, club === 'P' ? 0 : sk.sx, club === 'P' ? 0 : sk.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie, acc: sk.acc, strike: sk, noPin: flagOut(d, club), set: e.set }); res.swing = sk; }
    else res = SIM.shoot(H, st.ball, e.a / 100, club, e.p / 1000, e.sx, e.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie, noPin: flagOut(d, club), set: e.set });
    // landing target precision (decimetres in the log): the first bounce, or where it stopped / went in
    if (e.tx != null && club !== 'P' && !res.ob) { const L0 = res.landings[0] || res.drop || res.end; res.miss = Math.round(Math.hypot(L0[0] - e.tx / 10, L0[1] - e.ty / 10) * 10) / 10; }
    if (e.tx != null && club !== 'P' && res.ob) res.miss = 99;
    const n = { ball: st.ball, strokes: st.strokes + 1, putts: st.putts + (club === 'P' ? 1 : 0), done: false, picked: false, last: res };
    if (res.water) { n.strokes++; n.ball = res.drop; n.pen = 'water'; } else if (res.ob) { n.strokes++; n.pen = 'ob'; } else n.ball = res.end;
    if (!(isFinite(n.ball[0]) && isFinite(n.ball[1])) || !H.inBounds(n.ball[0], n.ball[1]) || H.surf(n.ball[0], n.ball[1]) === 'water') { n.ball = st.ball; n.pen = n.pen || 'reset'; } // v4 safety net: never leave the ball somewhere unplayable
    if (res.holed) n.done = true; else if (n.strokes >= H.par + 4) { n.done = true; n.picked = true; n.strokes = H.par + 4; } // pick up at par + 4
    return n; }
  function slopeAt(H, b, aimDeg) { const g = H.grad(b[0], b[1]), a = rad(aimDeg), f = [msin(a), mcos(a)];
    const up = g[0] * f[0] + g[1] * f[1], side = g[0] * f[1] - g[1] * f[0];
    // v6 relief: on a hole with big relief a lie reads at most 10 % each way, at 0.6 strength (up to 6 %): steep hillsides stay playable and the
    // effect stays small and readable. The first 27 holes have no relief flag and read the slope as before
    if (H.spec && H.spec.relief) { const c = v => Math.max(-.1, Math.min(.1, v)) * .6; return { up: c(up), side: c(side) }; }
    return { up, side }; }
  const start = holeId => ({ ball: HO.hole(holeId).tee.slice(), strokes: 0, putts: 0, done: false });
  // the scorecard from a log: entries { hole: 1-based index in the round, a, p, sx, sy, club, ms }
  function recordFrom(R, inputs) {
    const strokes = [], putts = [], picked = [], miss = []; let i = 0, abandoned = false;
    R.holes.forEach((id, k) => { let st = start(id); const M = []; while (!st.done && i < inputs.length && inputs[i].hole === k + 1) { st = stroke(R, id, st, inputs[i++]); if (st.last.miss != null) M.push(st.last.miss); } miss.push(M);
      if (!st.done) abandoned = true; strokes.push(st.strokes); putts.push(st.putts); picked.push(!!st.picked); });
    const par = R.holes.reduce((a, id) => a + HO.hole(id).par, 0), total = strokes.reduce((a, b) => a + b, 0);
    const all = miss.flat(), precision = all.length ? { shots: all.length, avg: Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10, best: Math.min(...all) } : null;
    return { holes: R.holes, strokes, putts, picked, total, toPar: total - par, abandoned: abandoned || i < inputs.length, miss, precision }; }
  // a challenge link: the round key, mode, name and the stroke log, packed small
  function pack(o) { const s = JSON.stringify([o.key, o.mode, o.name || '', o.inputs.map(e => e.c ? [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms, SW.KINDS.indexOf(e.c), e.path, e.wob, e.tx == null ? null : e.tx, e.ty == null ? null : e.ty].concat(e.set && e.set !== 'starter' ? [e.set] : []) : [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms])]);
    return (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s).toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unpack(t) { try { const b = t.replace(/-/g, '+').replace(/_/g, '/'), s = typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString();
    const [key, mode, name, L] = JSON.parse(s); return { key, mode, name, inputs: L.map(([hole, a, p, sx, sy, club, ms, c, path, wob, tx, ty, set], i) => { const e = { tick: i, hole, type: 'stroke', a, p, sx, sy, club, ms };
      if (c != null) { e.c = SW.KINDS[c]; e.path = path; e.wob = wob; if (tx != null) { e.tx = tx; e.ty = ty; } if (set) e.set = set; } return e; }) }; } catch (e) { return null; } }
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const API = { hash, rng, skyFor, round, windFor, stroke, slopeAt, start, recordFrom, puttMax, flagOut, FLAG_OUT, pack, unpack, dayKey };
  if (node) module.exports = API; else root.GolfRules = API;
})(typeof window !== 'undefined' ? window : globalThis);
