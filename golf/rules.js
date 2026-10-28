// Scout Golf rules: a round from the daily, the scorecard from an input log, and the challenge link. No DOM.
// The game and the server replay both build the record with recordFrom(), so a fair log always matches.
// Browser global: window.GolfRules (needs MMFlight, GolfHoles, MMStudiosGames). Node: require('./rules.js').
(function (root) {
  const node = typeof module !== 'undefined';
  const L = node ? require('./flight.js') : root.MMFlight, HOLES = node ? require('./holes.js') : root.GolfHoles, Games = node ? require('../core/games.js') : root.MMStudiosGames;
  const G = Games.get('golf'), CLIENT_SIM = 'flight-' + L.VERSION;
  const holeSeed = (seed, i) => ((seed >>> 0) + (i + 1) * 104729) >>> 0;
  const cap = h => h.par + G.rules.capOver;

  // today's round (or any day's): the holes, the sky and the wind
  function round(key) { const T = Games.today('golf', key); return Object.assign(T, { holeList: T.holes.map(id => HOLES.byId(id)) }); }
  // the same hole in practice or from a challenge link: the given day's wind, a fixed seed per hole
  function practice(holeId, key) { const T = Games.today('golf', key); return Object.assign({}, T, { practice: true, holes: [holeId], pars: [HOLES.byId(holeId).par], par: HOLES.byId(holeId).par, holeList: [HOLES.byId(holeId)] }); }

  // a stroke input for the log: integers only. a: aim centidegrees, p: power 0..1000, sx / sy: strike point -10..10, ms: swipe time
  const pack = (a, p, sx, sy, ms) => ({ a: ((Math.round(a) % 36000) + 36000) % 36000, p: Math.max(0, Math.min(1000, Math.round(p))), sx: Math.max(-10, Math.min(10, Math.round(sx || 0))), sy: Math.max(-10, Math.min(10, Math.round(sy || 0))), ms: Math.max(1, Math.min(60000, Math.round(ms))) });
  const strokeSeed = (R, i, k) => (holeSeed(R.seed, i) + k * 7919) >>> 0;
  const playHole = (R, i, inputs) => L.playHole(R.holeList[i], inputs, { seed: holeSeed(R.seed, i), wind: R.wind, cap: cap(R.holeList[i]) });

  // the record from the full log: log entries { tick, hole (1-based), type: 'stroke', a, p, sx, sy, ms }
  function recordFrom(R, log, extra) {
    const per = R.holeList.map(() => []); for (const e of log || []) if (e && e.type === 'stroke' && per[e.hole - 1]) per[e.hole - 1].push(pack(e.a, e.p, e.sx, e.sy, e.ms));
    const strokes = [], putts = [], pars = [], done = [], shots = {};
    for (let i = 0; i < R.holeList.length; i++) { if (!per[i].length) break; const r = playHole(R, i, per[i]); done.push(r); strokes.push(r.strokes); putts.push(r.putts); pars.push(R.holeList[i].par);
      r.log.forEach(x => { if (x.ok && !x.putt) { const k = x.shot.split(' ')[0].toLowerCase(); shots[k] = (shots[k] || 0) + 1; } }); if (!r.holed && !r.picked) break; }
    const finished = done.length === R.holeList.length && done.every(r => r.holed || r.picked);
    const total = strokes.reduce((a, b) => a + b, 0), par = pars.reduce((a, b) => a + b, 0);
    const skyLabel = `${G.times[R.sky.time]} ${G.weathers[R.sky.weather][0].toLowerCase()}, ${R.sky.mph} mph`;
    return Object.assign({ key: R.key, no: R.no, holes: R.holes.slice(0, strokes.length), pars, strokes, putts, total, par, toPar: total - par, puttsTotal: putts.reduce((a, b) => a + b, 0),
      shots, picked: done.map(r => !!r.picked), skyLabel, sim: CLIENT_SIM }, finished ? {} : { abandoned: true }, extra || {});
  }

  // ---- the challenge link: #c=<base64url> carries one hole, the day (for the wind) and the friend's lines ----
  // compact: per stroke the five integers in base 36 ('a.p.sx.sy.ms'), strokes split by '_'
  const encodeLines = inputs => inputs.map(s => [s.a, s.p, s.sx, s.sy, s.ms].map(n => n.toString(36)).join('.')).join('_');
  const decodeLines = t => String(t || '').split('_').filter(Boolean).map(s => { const n = s.split('.').map(x => parseInt(x, 36)); return n.length === 5 && n.every(Number.isFinite) ? pack(n[0], n[1], n[2], n[3], n[4]) : null; });
  const b64e = s => (typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return typeof atob !== 'undefined' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8'); };
  function challengeHash(c) { return '#c=' + b64e(JSON.stringify({ v: 2, h: c.hole, k: c.key, n: String(c.name || 'A friend').slice(0, 24), s: c.strokes, l: encodeLines(c.inputs) })); }
  // returns { hole, key, name, strokes, inputs, verified } or null. verified: the friend's lines really make that score
  function readChallenge(hash) {
    const m = /[#&]c=([A-Za-z0-9_-]+)/.exec(hash || ''); if (!m) return null;
    let o; try { o = JSON.parse(b64d(m[1])); } catch (e) { return null; }
    if (!o || o.v !== 2 || !HOLES.byId(o.h) || !/^\d{4}-\d\d-\d\d$/.test(o.k)) return null;
    const inputs = decodeLines(o.l); if (!inputs.length || inputs.length > 12 || inputs.some(s => !s)) return null;
    const R = practice(o.h, o.k), r = playHole(R, 0, inputs);
    return { hole: o.h, key: o.k, name: o.n, strokes: o.s, inputs, verified: r.strokes === o.s && (r.holed || r.picked), result: r, R };
  }

  const API = { round, practice, pack, strokeSeed, playHole, recordFrom, holeSeed, cap, challengeHash, readChallenge, encodeLines, decodeLines, CLIENT_SIM };
  root.GolfRules = API;
  if (node) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
