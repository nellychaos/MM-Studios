// Scout Kick tests: node kick/test.js
const G = require('./moments.js'), RU = require('./rules.js'), SIM = require('./sim.js'); let fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const J = JSON.stringify;
// generator: same seed, same moment; a thousand seeds all make a real moment, with variety
const seen = { phase: {}, af: {}, df: {} }; let tries = 0, spreadOk = 0, viable = 0;
for (let s = 1; s <= 1000; s++) { const M = G.make(s); tries += M.k + 1; ok(M.real.ok, 'seed ' + s + ' passes the filter');
  seen.phase[M.phase] = 1; seen.af[M.attF] = 1; seen.df[M.defF + M.block] = 1; const E = G.options(M, 0), v = E.list.filter(o => o.p >= .5 && o.value >= .4 * E.best.value).sort((a, b) => b.value - a.value);
  if (v.length >= 2) viable++; if (v.length >= 2 && v[0].value <= 1.8 * v[1].value + 1e-9) spreadOk++; }
ok(viable === 1000, 'every moment has two viable options ' + viable); ok(spreadOk === 1000, 'no option trivially dominant ' + spreadOk);
ok(Object.keys(seen.phase).length === 6 && Object.keys(seen.af).length >= 4 && Object.keys(seen.df).length >= 5, 'phases and shapes vary ' + J(seen));
ok(tries / 1000 < 6, 'the filter does not reject most shapes ' + tries / 1000);
for (const s of [1, 77, 4242, 999999]) ok(J(G.make(s)) === J(G.make(s)), 'same seed same moment ' + s);
ok(J(G.make(5)) !== J(G.make(6)), 'different seeds differ');
// the filter rejects an impossible shape
{ const M = JSON.parse(J(G.make(12))); M.D[1].x = M.D[0].x; M.D[1].z = M.D[0].z; ok(!G.real(M).ok, 'two defenders on one spot refused');
  const M2 = JSON.parse(J(G.make(12))); M2.D.forEach(d => { d.x *= .2; }); ok(!G.real(M2).ok, 'a back line squeezed to nothing refused');
  const M3 = JSON.parse(J(G.make(12))); const j = M3.A.findIndex((a, i) => i && i !== M3.carrier); M3.A[j].x = 0; M3.A[j].z = -2; ok(!G.real(M3).ok, 'a man starting offside refused'); }
// difficulty tightens the windows
{ let e = 0, h = 0; for (let s = 1; s <= 120; s++) { const a = G.make(s, { difficulty: 0 }), b = G.make(s, { difficulty: 1 }); e += G.options(a, 0).list.filter(o => o.p > .6).length; h += G.options(b, 0).list.filter(o => o.p > .6).length; }
  ok(h < e, 'hard closes windows ' + e + ' ' + h); }
// evaluator sanity: an open runner in behind rates above a backward pass
{ let n = 0, good = 0; for (let s = 1; s <= 400; s++) { const M = G.make(s), E = G.options(M, 0), B = E.B;
    const run = E.list.find(o => o.label === 'the run in behind' && o.p > .75 && !o.offside), back = E.list.find(o => o.kind === 'pass' && o.target[1] < B[1] - 6);
    if (run && back) { n++; if (run.value > back.value) good++; } }
  ok(n > 20 && good / n > .95, 'open run in behind beats a backward pass ' + good + '/' + n); }
// a hand built case: an open runner clean through against the safe ball back
{ const M = G.make(3); const E = G.options(M, 0); ok(E.list.some(o => o.kind === 'shot') || E.B[1] < -35, 'the shot is offered in range');
  const far = G.make(3); far.A.forEach(a => { a.run = { type: 'hold', d0: 0, dur: 0, vx: 0, vz: 0 }; }); ok(G.options(far, 0).list.length > 0, 'still options with nobody running'); }
// offside
{ const M = JSON.parse(J(G.make(40))), S = G.stateAt(M, 0, G.start(M)), B = S.ball, j = M.A.findIndex((a, i) => i && i !== M.carrier);
  const dz = S.D.map(d => d[1]).concat([S.K[1]]).sort((a, b) => b - a), last2 = dz[1];
  S.A[j] = [0, Math.max(last2, B[1]) + 2]; ok(G.offside(S, j, B), 'beyond the last man and the ball is offside');
  S.A[j] = [0, last2 - .5]; ok(!G.offside(S, j, B) || B[1] > last2 - .5, 'level or behind is onside');
  S.A[j] = [0, -60]; ok(!G.offside(S, j, [0, -70]), 'in his own half is never offside');
  S.A[j] = [0, Math.max(last2, B[1]) + 2]; ok(!G.offside(S, j, [0, S.A[j][1] + 1]), 'behind the ball is onside'); }
{ let hit = 0; for (let s = 1; s <= 300 && !hit; s++) { const M = G.make(s); for (let w = 0; w <= 6 && !hit; w += .5) { const r = RU.play(M, []), E = G.options(M, w, r.ev, r.h), o = E.list.find(q => q.offside);
      if (o) { const l = RU.lineFor(E.B, o); l.t = w; const d = RU.play(M, [l]).dec[0]; if (d.out === 'pass' || d.out === 'offside') { ok(d.out === 'offside', 'a pass to a man caught offside is called ' + s); hit = 1; } } } }
  ok(hit, 'found an offside run to test'); }
// play: deterministic, scores in range, waiting closes the gaps, the chain ends
{ for (const s of [2, 9, 31]) { const M = G.make(s), a = RU.bot(M), b = RU.bot(M); ok(J(a.r.dec) === J(b.r.dec), 'play is deterministic ' + s); ok(a.r.end !== 'open', 'the chain ends ' + a.r.end); }
  let fine = 0, all = 0; for (let s = 1; s <= 80; s++) { const r = RU.bot(G.make(s)).r; for (const d of r.dec) { all++; if (d.dec >= 0 && d.dec <= 100 && d.exe >= 0 && d.exe <= 100) fine++; } } ok(fine === all, 'scores in range');
  let closed = 0; for (let s = 1; s <= 40; s++) { const r = RU.play(G.make(s), [{ pts: [], ms: 0, t: 8 }]); if (r.end === 'closed' || r.end === 'time') closed++; } ok(closed === 40, 'holding the ball gets you closed down');
  let worse = 0, n = 0; for (let s = 1; s <= 80; s++) { const M = G.make(s), r = RU.play(M, []), a = G.options(M, 0, r.ev, r.h), b = G.options(M, 2.5, r.ev, r.h); n++; if (b.best.value <= a.best.value * 1.05 || b.list.filter(o => o.p > .6).length <= a.list.filter(o => o.p > .6).length) worse++; }
  ok(worse / n > .6, 'waiting tends to close windows ' + worse + '/' + n);
  let good = 0, bad = 0; for (let s = 1; s <= 60; s++) { const M = G.make(s), E = G.options(M, 0), w = E.list.slice().sort((a, b) => a.value - b.value)[0];
    const g = RU.play(M, [Object.assign(RU.lineFor(E.B, E.best), { t: 0 })]).dec[0], x = RU.play(M, [Object.assign(RU.lineFor(E.B, w), { t: 0 })]).dec[0]; good += g.dec; bad += x.dec; }
  ok(good > bad * 1.5, 'best option scores a better decision than the worst ' + good + ' ' + bad);
  // a good decision gets credit when the finish misses
  let cred = 0; for (let s = 1; s <= 200; s++) { const r = RU.bot(G.make(s)).r; for (const d of r.dec) if (d.dec >= 80 && d.exe < 50) cred++; } ok(cred > 0, 'good decision credited despite poor execution ' + cred); }
// the daily: stable, three phases, replay matched, tampered refused, bad lines refused
{ const D = RU.daily('2026-11-03'), D2 = RU.daily('2026-11-03'); ok(J(D) === J(D2), 'the daily is the same for everyone'); ok(new Set(D.moments.map(m => m.phase)).size === 3, 'three phases a day'); ok(D.no === 2, 'day number');
  ok(J(RU.daily('2026-11-04').moments) !== J(D.moments), 'a new day a new set');
  const logs = D.moments.map(M => RU.bot(M).lines), rec = RU.recordFrom(D, logs); ok(RU.replay(rec, logs).matched, 'replay matches the card');
  const fake = JSON.parse(J(rec)); fake.dec[0] = 100; fake.exe[0] = 100; ok(!RU.replay(fake, logs).matched || J(fake.dec) === J(rec.dec), 'a doctored card is refused');
  ok(!RU.replay(rec, [[{ pts: [[0, 'x']], ms: 1, t: 0 }], [], []]).matched, 'a bad line is refused'); ok(!RU.replay(rec, [[]]).matched, 'a short log is refused');
  ok(!/[-–—!]/.test(RU.share(rec).replace(/\d{4}-\d\d-\d\d/g, '')), 'share line has no dashes or exclamation marks: ' + RU.share(rec));
  for (const k of ['2026-11-14', '2026-11-21', '2026-12-25', '2027-01-01']) { const d = RU.daily(k); ok(d.moments.every(m => m.real.ok), 'daily ' + k + ' is real'); } }
// player copy
{ const words = Object.values(RU.WORD).concat(...[1, 2, 3, 4, 5, 6, 7, 8].map(s => { const M = G.make(s); return [M.name, M.stateTxt].concat(G.options(M, 0).list.map(o => o.label)); }));
  ok(words.every(w => typeof w === 'string' && !/[–—!]|\s-\s|^-/.test(w)), 'player copy has no dashes or exclamation marks'); }
// decision is relative to the best ball, so a good second best scores well
{ let n = 0, good = 0; for (let s = 1; s <= 300; s++) { const r = RU.bot(G.make(s)).r; for (const D of r.dec) if (D.chosen && D.chosen !== D.best) { const a = D.opts.find(q => q.id === D.chosen), b = D.opts.find(q => q.id === D.best); if (a && b && b.value > 0 && a.value / b.value > .75) { n++; if (D.dec >= 70) good++; } } }
  ok(n === 0 || good / n > .9, 'a close second best scores 70 or more'); }
// bot conversion with the positioned keeper sits in a real range
{ const e = {}; for (let s = 1; s <= 600; s++) { const k = RU.bot(G.make(s, .5)).r.end; e[k] = (e[k] || 0) + 1; } const sh = (e.goal || 0) + (e.saved || 0) + (e.wide || 0) + (e.over || 0), c = (e.goal || 0) / (sh || 1); ok(sh > 15 && c >= .08 && c <= .35, 'bot goals per shot ' + (100 * c).toFixed(1) + ' is plausible'); }
// pro mode: any ball is valued, the best found includes balls into space, only balls that really arrive count, and scoring stays relative
{ const BM = require('./bigmoments.js'); let beat = 0, arrive = 0, n = 0, rel = 0, det = 1, touch = 0, ownBest = 0;
  for (let s = 1; s <= 120; s++) { const M = G.make(s), ev = G.start(M), S = G.stateAt(M, 0, ev), E = G.options(M, 0, ev, M.carrier), fb = RU.found(M, S, 0, ev, M.carrier, E);
    ok(fb && fb.value >= E.best.value - 1e-12, 'best found is never below the listed best ' + s);
    if (fb.found) { n++; beat++; const r = RU.play(M, [{ t: 0, ...RU.lineFor(E.B, fb) }], { pro: 1 }), d = r.dec[0]; if (d.out === 'pass' && r.h === fb.to) arrive++; if (d.dec >= 95) ownBest++; }
    const r1 = RU.play(M, [{ t: 0, ...RU.lineFor(E.B, E.best) }], { pro: 1 }), d1 = r1.dec[0]; if (d1.dec >= 0 && d1.dec <= 100 && d1.found && d1.mine) rel++;
    if (s <= 10) { const r2 = RU.play(M, [{ t: 0, ...RU.lineFor(E.B, E.best) }], { pro: 1 }); if (J(r2.dec[0]) !== J(d1)) det = 0; }
    const tl = { t: 0, pts: [[E.B[0], E.B[1]], [E.B[0] + .5, E.B[1] + 1], [E.B[0] + 1, E.B[1] + 2]], ms: 400 }, rt = RU.play(M, [tl], { pro: 1 }); if (rt.dec[0] && rt.dec[0].touch) touch++; }
  ok(beat >= 20, 'a creative ball beats the listed best in some moments ' + beat); ok(arrive === n, 'every best found ball arrives in the sim ' + arrive + '/' + n);
  ok(ownBest / Math.max(1, n) > .85, 'playing the best found scores about 100 ' + ownBest + '/' + n); ok(rel === 120, 'pro decisions carry the ball played and the best found'); ok(det, 'pro scoring is deterministic'); ok(touch >= 100, 'a short touch is a set up touch ' + touch);
  { const M = G.make(7), v = G.valueAt(M, 0, null, null, [40, -50]); ok(v.kind === 'out' && v.value === 0, 'a ball out of play is worth nothing'); }
  { const M = G.make(7), E = G.options(M, 0), sh = E.list.find(o => o.kind === 'shot'); if (sh) { const v = G.valueAt(M, 0, null, null, [sh.target[0], 0]); ok(v.kind === 'shot' && Math.abs(v.p - sh.p) < .15, 'a ball at goal is valued as the shot'); } }
  // a set up touch does not count toward the decision average
  { const M = G.make(9), E = G.options(M, 0), tl = { t: 0, pts: [[E.B[0], E.B[1]], [E.B[0] + .6, E.B[1] + 1.5]], ms: 400 }, r = RU.play(M, [tl, { t: 0, ...RU.lineFor(E.B, E.best) }], { pro: 1 });
    const sc = r.dec.filter(d => !d.touch); ok(r.dec[0].touch && r.decision === (sc.length ? Math.round(sc.reduce((a, d) => a + d.dec, 0) / sc.length) : 0), 'touch left out of the average'); }
  // non pro play is unchanged by pro mode existing
  { const M = G.make(5), E = G.options(M, 0), a = RU.play(M, [{ t: 0, ...RU.lineFor(E.B, E.best) }]); ok(a.dec[0].mine === undefined && a.dec[0].found === undefined, 'normal play has no pro fields'); }
  // big moments: the converter, the illustrative moments, the judge and the local split
  ok(J(BM.toPitch([120, 40])) === J([0, 0]) && J(BM.toPitch([0, 0])) === J([34, -105]) && BM.toPitch([60, 80])[0] === -34, 'StatsBomb to pitch frame');
  const L = BM.samples(); ok(L.length >= 3, 'illustrative big moments ship');
  for (const b of L) { const M = b.M; ok(M.A.length >= 8 && M.A.length <= 11 && M.D.length >= 8 && M.D.length <= 10, 'big moment players ' + b.id); ok(M.A[M.carrier] && Math.abs(M.A[M.carrier].x) <= 34 && M.A[M.carrier].z < 0 && M.A[M.carrier].z > -105, 'carrier on the pitch ' + b.id);
    ok(M.A.some(a => a.run.type !== 'hold'), 'runs inferred from the later events ' + b.id); ok(b.real && b.real.label && b.real.value >= 0, 'real choice valued ' + b.id); ok(b.source === 'illustrative' && /Illustrative/.test(b.note), 'shipped moments are marked illustrative ' + b.id);
    const Jd = BM.judge(b); ok(Jd.best && Jd.realScore >= 0 && Jd.realScore <= 100, 'judge ' + b.id); ok(!/[–—!]|\s-\s/.test(b.title + b.note + b.real.label), 'big moment copy ' + b.id);
    ok(BM.bucket(b, Jd, b.real.target) === 'the real ball', 'the real ball buckets as itself ' + b.id);
    const r = RU.play(M, [{ t: 0, ...RU.lineFor(Jd.E.B, Jd.best) }], { pro: 1 }); ok(r.dec[0] && r.dec[0].mine, 'big moment plays ' + b.id); }
  { const st = {}; BM.split(st, 'x', 'a'); BM.split(st, 'x', 'a'); const sp = BM.split(st, 'x', 'b'); ok(sp[0].label === 'a' && sp[0].pct === 67 && sp[1].pct === 33, 'community split'); }
  // no licensed data in the repo: nothing under kick/ but data/local (gitignored) may hold StatsBomb files
  { const fs = require('fs'), cp = require('child_process'); let tracked = ''; try { tracked = cp.execSync('git ls-files kick', { cwd: __dirname + '/..' }).toString(); } catch (e) { tracked = ''; }
    ok(!/data\/local|three-sixty|statsbomb.*\.json/i.test(tracked), 'no StatsBomb data tracked'); ok(fs.readFileSync(__dirname + '/../.gitignore', 'utf8').includes('kick/data/local/'), 'local data folder ignored'); } }
// the aimed ball: a vector, a curve and a type, played by the same sim; deterministic, capped, and as good as the drawn line for the same option
{ let same = 0, n = 0, det = 1; for (let s = 1; s <= 100; s++) { const M = G.make(s), E = G.options(M, 0); n++; const a = RU.play(M, [{ t: 0, ...RU.aimFor(E.B, E.best) }]).dec[0]; if (a.chosen === E.best.id) same++;
    if (s <= 10 && J(RU.play(M, [{ t: 0, ...RU.aimFor(E.B, E.best) }]).dec) !== J([a])) det = 0; }
  ok(same / n > .95, 'an aimed ball at the best option finds it ' + same + '/' + n); ok(det, 'aimed play is deterministic');
  const B = [0, -50], st = ty => SIM.strike(B, SIM.clean({ pts: [B, [0, -25]], aim: { dx: 0, dz: 25, curve: 0, type: ty } }));
  ok(st('ground').el < st('lofted').el && st('lofted').el < st('chip').el, 'pass types launch low to high'); ok(st('driven').tech === 'driven' && st('through').arrive > st('ground').arrive && st('driven').arrive > st('through').arrive, 'ground, through and driven weights rise');
  const W = { mates: [], defs: [], wind: [0, 0] }, path = c => SIM.fly(W, B, SIM.clean({ pts: [B, [0, -25]], aim: { dx: 0, dz: 25, curve: c, type: 'ground' } }), { path: 1 }).path;
  const pl = path(.8), pr = path(-.8), mid = p => p[Math.min(p.length - 1, 120)][0]; ok(Math.sign(mid(pl)) === -Math.sign(mid(pr)) && Math.abs(mid(pl)) > .3, 'curve bends the ball either way ' + mid(pl) + ' ' + mid(pr));
  const cap = SIM.aimOf({ dx: 500, dz: 500, curve: 9, type: 'rocket' }); ok(Math.hypot(cap.dx, cap.dz) < SIM.MAXLEN && cap.curve === 1 && cap.type === 'auto', 'aim is capped and cleaned');
  const D = RU.daily('2026-11-05'), logs = D.moments.map(M => { const E = G.options(M, 0); return [{ t: 0, ...RU.aimFor(E.B, E.best) }]; }), rec = RU.recordFrom(D, logs); ok(RU.replay(rec, logs).matched, 'aimed lines replay');
  ok(!RU.replay(rec, [[{ t: 0, aim: { dx: 'x', dz: 1, curve: 0, type: 'ground' } }], [], []]).matched, 'a bad aim is refused');
  let early = 0; for (let s = 1; s <= 200; s++) { const M = G.make(s), r = RU.play(M, []), c = RU.closedAt(M, r.ev, r.h, 0, 8); if (c != null && c < 1.8) early++; } ok(early === 0, 'no touch is closed down inside its first 1.8 s'); }
// play on: a clean ball or a loose ball won by a mate keeps the move going, a dead ball ends it with the restart, never more than four touches
{ const o = {}; let cont = 0, cap = 1; for (let s = 1; s <= 300; s++) { const r = RU.bot(G.make(s)).r; if (r.dec.length > RU.MAXDEC) cap = 0; r.dec.forEach((d, k) => { o[d.out] = (o[d.out] || 0) + 1; if ((d.out === 'pass' || d.out === 'loose') && k < r.dec.length - 1) cont++; }); }
  ok(cont > 100 && (o.throw || 0) + (o.goalkick || 0) > 0 && cap, 'the move plays on and restarts are called ' + JSON.stringify(o)); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
