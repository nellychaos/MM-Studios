// Scout Kick: Big Moments. A real match situation (all the players the camera saw, the ball, the runs, what the player on the ball did)
// set as "What would you do?". The player's ball is compared with the real choice, the evaluator's best and the local community split.
// The format reads StatsBomb style events and 360 freeze frames. StatsBomb open data may not be redistributed (see DATA-LICENSES.md),
// so real moments are only ever imported on a local machine by tools/sb-import.mjs into data/local/ (gitignored). The repo and the
// preview ship only ILLUSTRATIVE moments: invented frames in the same schema, never real data.
(function (root) {
  const N = typeof module !== 'undefined';
  const G = N ? require('./moments.js') : root.KickMoments, RU = N ? require('./rules.js') : root.KickRules;
  const { cm, hyp, clamp } = G;
  // StatsBomb pitch: 120 x 80 yards, the team on the ball attacking toward x = 120, y = 0 on its left touchline.
  // Kick frame: metres, goal line at z = 0, z from -105 to 0, x across from -34 to 34 with the attacker's left at +x.
  const toPitch = l => [cm((40 - l[1]) * 68 / 80), cm((l[0] - 120) * 105 / 120)];
  const secs = (ts, period) => { const [h, m, s] = ts.split(':').map(Number); return period * 10000 + h * 3600 + m * 60 + s; };
  function roleOf(p, mine, keeper) { if (keeper) return 'GK'; const [x, z] = p, L = x > 0;
    if (z < -78) return Math.abs(x) > 18 ? (L ? 'LB' : 'RB') : 'CB'; if (Math.abs(x) > 22) return L ? 'LW' : 'RW'; if (z > -30) return 'ST'; return 'CM'; }
  // one moment from the event on the ball, its freeze frame and the events after it (the runs are read from where teammates next touch the ball)
  function toMoment(ev, frame, after, meta = {}) {
    const ff = frame.freeze_frame, B = toPitch(ev.location), t0 = secs(ev.timestamp, ev.period);
    let mates = ff.filter(f => f.teammate).map(f => ({ p: toPitch(f.location), actor: !!f.actor, keeper: !!f.keeper })), opp = ff.filter(f => !f.teammate && !f.keeper).map(f => ({ p: toPitch(f.location) }));
    if (!mates.some(m => m.actor)) { let bi = -1, bd = 3; mates.forEach((m, i) => { const d = hyp(m.p[0] - B[0], m.p[1] - B[1]); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) mates[bi].actor = true; else mates.push({ p: B.slice(), actor: true }); }
    const inferred = []; if (!mates.some(m => m.keeper)) { mates.push({ p: [0, -100], keeper: true, inferred: true }); inferred.push('keeper'); }
    mates = mates.slice(0, 11); opp = opp.sort((a, b) => hyp(a.p[0] - B[0], a.p[1] - B[1]) - hyp(b.p[0] - B[0], b.p[1] - B[1])).slice(0, 10);
    const A = mates.map(m => ({ role: roleOf(m.p, true, m.keeper), x: m.p[0], z: m.p[1], inferred: !!m.inferred, run: { type: 'hold', d0: 0, dur: 0, vx: 0, vz: 0 } })), ci = mates.findIndex(m => m.actor);
    // runs: each later touch by the same side within 5 s goes to the nearest teammate not yet given one, as a straight run that gets there in time
    const used = new Set([ci]);
    for (const e of after) { if (!e.location || e.team.id !== ev.team.id) continue; const dt = secs(e.timestamp, e.period) - t0; if (dt <= .2 || dt > 5) continue;
      if (!/Ball Receipt|Carry|Shot|Pass|Dribble/.test(e.type.name)) continue; const q = toPitch(e.location); let bi = -1, bd = 9 * dt + 3;
      A.forEach((a, i) => { if (used.has(i) || a.role === 'GK') return; const d = hyp(a.x - q[0], a.z - q[1]); if (d < bd) { bd = d; bi = i; } }); if (bi < 0) continue; used.add(bi);
      const a = A[bi], d = hyp(q[0] - a.x, q[1] - a.z); if (d < 1) continue; const dur = Math.max(dt, d / 8.5);
      a.run = { type: q[1] > a.z + 4 ? 'behind' : q[1] < a.z - 3 ? 'check' : 'support', d0: 0, dur: cm(dur), vx: cm((q[0] - a.x) / dur), vz: cm((q[1] - a.z) / dur) }; }
    // the defence: back line from the deepest men, rows by depth; each keeps his place relative to the line as it shifts
    const zs = opp.map(o => o.p[1]).sort((a, b) => b - a), lineZ = cm(zs.length ? zs[Math.min(1, zs.length - 1)] : -20), sh = clamp(B[0] * .5, -12, 12);
    const D = opp.map(o => { const dz = lineZ - o.p[1], row = dz < 6 ? 0 : dz < 18 ? 1 : 2; return { role: row === 0 ? 'CB' : row === 1 ? 'CM' : 'ST', row, ox: cm(o.p[0] - sh), oz: cm(o.p[1] - lineZ), x: o.p[0], z: o.p[1] }; });
    let pi = 0, pd = 1e9; D.forEach((d, i) => { const e = hyp(d.x - B[0], d.z - B[1]); if (e < pd) { pd = e; pi = i; } });
    const minute = ev.minute + 1, gd = meta.gd || 0, stateTxt = (gd === 0 ? 'Level' : gd > 0 ? (gd === 1 ? 'One up' : 'Two up') : gd === -1 ? 'One down' : 'Two down') + ', ' + minute + ' min';
    const M = { seed: RU.hash(ev.id), k: 0, phase: 'big', name: meta.title || 'Big moment', attF: '', defF: '', block: 'mid', lineZ, cw: 1, shiftK: .5, A, D, carrier: ci, presser: pi, trig: .2,
      pressure: cm(clamp(1 - (pd - 1) / 8, 0, 1)), wind: [0, 0], mph: 0, minute, gd, stateTxt, diff: .5, limit: 14, vdef: 5.9, vpress: 6.3, react: .34, unseen: Math.max(0, 22 - ff.length), inferred };
    // what the real player did
    let real = null; const t = ev.type.name;
    if (t === 'Pass' && ev.pass.end_location) { const q = toPitch(ev.pass.end_location), air = !!ev.pass.height && ev.pass.height.name !== 'Ground Pass'; real = { kind: 'pass', target: q, air }; }
    else if (t === 'Shot') { const q = ev.shot.end_location ? toPitch(ev.shot.end_location) : [0, 0]; real = { kind: 'shot', target: [clamp(q[0], -3.6, 3.6), 0] }; }
    else if (t === 'Carry' && ev.carry) real = { kind: 'carry', target: toPitch(ev.carry.end_location) };
    if (real) { const v = G.valueAt(M, 0, null, null, real.target, { air: real.air }); real.label = v.label; real.value = v.value; real.p = v.p; real.to = v.to; }
    return { id: meta.id || ev.id, title: meta.title || 'A big moment', note: meta.note || '', source: meta.source || 'statsbomb', M, real }; }
  // the evaluator's view of a moment: the best ball found and where the real one sits against it
  function judge(bm) { const M = bm.M, ev = G.start(M), S = G.stateAt(M, 0, ev), E = G.options(M, 0, ev, M.carrier), best = RU.found(M, S, 0, ev, M.carrier, E);
    const top = Math.max(best ? best.value : 0, bm.real ? bm.real.value : 0, 1e-6); return { best, E, realScore: bm.real ? Math.round(100 * Math.pow(clamp(bm.real.value / top, 0, 1), 1.1)) : null }; }
  // the community split, kept locally for now: which kind of ball each player chose (the real one, the best found, or another listed option)
  function bucket(bm, J, target) { const c = [['the real ball', bm.real && bm.real.target], ['the best found', J.best && J.best.target]].concat(J.E.list.map(o => [o.label, o.target]));
    let k = 'something else', bd = 4; for (const [lab, t] of c) { if (!t) continue; const d = hyp(t[0] - target[0], t[1] - target[1]); if (d < bd) { bd = d; k = lab; } } return k; }
  function split(store, id, k) { const s = store[id] = store[id] || {}; if (k) s[k] = (s[k] || 0) + 1; const n = Object.values(s).reduce((a, b) => a + b, 0);
    return Object.entries(s).map(([label, c]) => ({ label, pct: Math.round(100 * c / n) })).sort((a, b) => b.pct - a.pct); }
  // ---- illustrative moments: invented frames in the StatsBomb schema so the format runs without any licensed data ----
  const ff = (me, mates, opps) => [{ teammate: true, actor: true, keeper: false, location: me }].concat(mates.map(l => ({ teammate: true, actor: false, keeper: false, location: l })), opps.map(l => ({ teammate: false, actor: false, keeper: false, location: l })), [{ teammate: false, actor: false, keeper: true, location: [118, 40] }]);
  const mk = (id, minute, at, act, extra) => Object.assign({ id, index: 0, period: 2, timestamp: `00:${String(minute - 45).padStart(2, '0')}:10.000`, minute, second: 10, team: { id: 1 }, location: at }, act, extra || {});
  const after = (minute, list) => list.map(([dt, loc, name]) => ({ id: 'a' + dt, period: 2, timestamp: `00:${String(minute - 45).padStart(2, '0')}:${String(10 + Math.floor(dt)).padStart(2, '0')}.${String(Math.round((dt % 1) * 1000)).padStart(3, '0')}`, team: { id: 1 }, location: loc, type: { name: name || 'Ball Receipt*' } }));
  const SAMPLES = [
    { meta: { id: 'ill-late-winner', title: 'A late winner, a final', note: 'Illustrative moment, invented for the format', gd: 0 },
      ev: mk('ill-1', 88, [84, 30], { type: { name: 'Pass' }, pass: { end_location: [109, 44], height: { name: 'Ground Pass' } } }),
      frame: ff([84, 30], [[96, 52], [101, 40], [92, 18], [78, 46], [70, 62], [62, 20], [50, 34], [48, 50], [8, 40]], [[103, 46], [104, 34], [101, 22], [100, 58], [90, 36], [91, 28], [88, 46], [84, 56], [80, 20], [70, 40]]),
      after: after(88, [[1.2, [109, 44]], [2.1, [104, 26]], [2.4, [100, 60]]]) },
    { meta: { id: 'ill-switch', title: 'Chasing the game, a semi final', note: 'Illustrative moment, invented for the format', gd: -1 },
      ev: mk('ill-2', 81, [70, 66], { type: { name: 'Pass' }, pass: { end_location: [92, 10], height: { name: 'High Pass' } } }),
      frame: ff([70, 66], [[90, 12], [96, 36], [94, 50], [78, 48], [74, 30], [60, 56], [52, 40], [46, 22], [6, 40]], [[100, 30], [101, 40], [100, 50], [98, 62], [86, 60], [84, 48], [87, 38], [80, 66], [74, 58], [66, 50]]),
      after: after(81, [[1.8, [92, 10]], [2.6, [104, 38]]]) },
    { meta: { id: 'ill-cutback', title: 'One shot to level, a quarter final', note: 'Illustrative moment, invented for the format', gd: -1 },
      ev: mk('ill-3', 90, [113, 66], { type: { name: 'Pass' }, pass: { end_location: [104, 44], height: { name: 'Ground Pass' } } }),
      frame: ff([113, 66], [[107, 46], [111, 38], [100, 52], [96, 34], [88, 60], [80, 44], [70, 30], [60, 50], [6, 40]], [[114, 60], [115, 46], [114, 36], [112, 30], [108, 52], [106, 40], [104, 58], [100, 44], [96, 54], [92, 38]]),
      after: after(90, [[.9, [104, 44]], [1.0, [109, 41]]]) }];
  const samples = () => SAMPLES.map(s => toMoment(s.ev, { freeze_frame: s.frame }, s.after, Object.assign({ source: 'illustrative' }, s.meta)));
  // a moment saved by the local importer is plain JSON of { id, title, note, source, M, real }
  const API = { toPitch, toMoment, judge, bucket, split, samples, SAMPLES };
  root.KickBig = API; if (N) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
