// node golf/test.js            the Scout Golf v2 checks: the flight engine, the strike point, putts, the rules, the replay, the 10 holes, the share text
// node golf/test.js --solve    also re-runs the solver on every hole and rewrites golf/solutions.json
const fs = require('fs'), path = require('path'), vm = require('vm');
const F = require('./flight.js'), HOLES = require('./holes.js'), Rules = require('./rules.js'), Games = require('../core/games.js'), Core = require('../core/mm-studios-core.js');
const Solver = require('./solver.js')(F), { replay } = require('../api/_lib/replay/golf.js');
let pass = 0, fail = 0; const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const J = JSON.stringify, clone = x => JSON.parse(J(x)), G = Games.get('golf');
const S = (a, p, sx, sy, ms) => Rules.pack(a, p, sx, sy, ms || 420);
const open = { id: 'o', par: 4, size: [60, 140], tee: [30, 4], cup: [30, 135], fairway: [{ rect: [0, 0, 60, 140] }] };
const run = (inp, o) => F.runStroke(open, [30, 4], inp, o || {});
const dy = r => r.end[1] - 4, dx = r => r.end[0] - 30;

// ---- 1. power, strike point and wind ----
{ const a = run(S(0, 400, 0, 0)), b = run(S(0, 1000, 0, 0)); ok(dy(b) > dy(a) + 15, `a longer swipe hits further (40%: ${dy(a).toFixed(1)} m, full: ${dy(b).toFixed(1)} m)`);
  const st = run(S(0, 1000, 0, 0)), lob = run(S(0, 1000, 0, 10)), pun = run(S(0, 1000, 0, -10)), apex = r => Math.max(...r.trace.map(t => t[2]));
  ok(apex(lob) > apex(st) * 1.5 && apex(pun) < apex(st) * 0.5, `under the ball flies high, over flies low (apex lob ${apex(lob).toFixed(1)}, stock ${apex(st).toFixed(1)}, punch ${apex(pun).toFixed(1)} m)`);
  const roll = r => dy(r) - r.carry;
  ok(roll(lob) < roll(st) && roll(st) < roll(pun), `backspin stops it, topspin runs (roll lob ${roll(lob).toFixed(1)}, stock ${roll(st).toFixed(1)}, punch ${roll(pun).toFixed(1)} m)`);
  const dr = run(S(0, 1000, -10, 0)), fa = run(S(0, 1000, 10, 0)); ok(dx(dr) < -3 && dx(fa) > 3, `the left side draws, the right side fades (${dx(dr).toFixed(1)} / ${dx(fa).toFixed(1)} m)`);
  const cw = o => run(S(0, 1000, 0, o), { wind: [5, 0] }).landings[0][0] - run(S(0, 1000, 0, o)).landings[0][0];
  ok(cw(10) > cw(0) && cw(0) > cw(-10) && cw(-10) > 0, `a crosswind moves a lob most and a punch least (${cw(10).toFixed(1)}, ${cw(0).toFixed(1)}, ${cw(-10).toFixed(1)} m)`);
  const mid = run(S(0, 1000, 0, 5)); ok(apex(mid) > apex(st) && apex(mid) < apex(lob), 'a half strike gives a shot between the two');
  ok(F.shotName(S(0, 1, 0, 0)) === 'Stock' && F.shotName(S(0, 1, 0, 10)) === 'Lob' && F.shotName(S(0, 1, 8, -8)) === 'Punch fade', 'the shot names read the strike point');
  const aim = run(S(9000, 600, 0, 0)); ok(dx(aim) > 20 && Math.abs(dy(aim)) < 1, 'aim 90 degrees goes right');
  const r1 = run(S(0, 1000, 0, 0, 40), { seed: 3 }), r2 = run(S(0, 1000, 0, 0, 40), { seed: 4 }); ok(r1.rushed && Math.abs(dx(r1)) > 1 && Math.abs(dx(r2)) > 1 && Math.abs(dx(run(S(0, 1000, 0, 0, 400)))) < 1e-6, `a rushed swipe slips the aim (${r1.slipDeg} deg, ${r2.slipDeg} deg)`); }
// ---- 2. surfaces, trees, water ----
{ const mk = s => Object.assign(clone(open), s), land = (h, i) => F.runStroke(h, [30, 4], i, {});
  const sand = land(mk({ sand: [{ rect: [0, 40, 60, 40] }] }), S(0, 900, 0, 0)), fw = land(open, S(0, 900, 0, 0));
  ok(sand.end[1] < fw.end[1] - 3, `sand stops the ball (${(sand.end[1] - 4).toFixed(1)} against ${(fw.end[1] - 4).toFixed(1)} m)`);
  const wet = mk({ water: [{ rect: [0, 30, 60, 30] }] }), w = land(wet, S(0, 900, 0, 0)); ok(w.water && J(w.end) === J([30, 4]), 'water: the ball comes back to where it was hit');
  ok(F.playHole(wet, [S(0, 900, 0, 0)]).strokes === 2, 'water adds a penalty stroke');
  const trees = mk({ posts: [[24, 30, 1.7], [27.5, 30, 1.7], [31, 30, 1.7], [34.5, 30, 1.7]] });
  const tl = land(trees, S(0, 850, 0, 10)), tp = land(trees, S(0, 850, 0, -10)); ok(!tl.tree && tl.end[1] > 34 && tp.tree, 'a lob clears a row of trees, a punch hits them'); }
// ---- 3. putts: roll, slope, the generous cup ----
{ const gr = { id: 'g', par: 3, size: [20, 40], tee: [10, 2], cup: [10, 12], green: { rect: [0, 0, 20, 40] } };
  const pu = p => F.runStroke(gr, [10, 2], S(0, p, 7, 7), {}); ok(pu(300).putt && pu(300).trace.every(t => t[2] <= 0), 'on the green it is a putt: it only rolls and the strike point does nothing');
  const want = Solver.candidates(F.course(gr), [10, 2]).filter(c => c.a === 0).map(c => [c.p, F.runStroke(gr, [10, 2], c, {})]).filter(x => x[1].holed).map(x => x[0]);
  ok(want.length >= 4, `the cup is generous: ${want.length} putt powers in steps of 2 per cent drop from 10 m (${want[0] / 10}% to ${want[want.length - 1] / 10}%)`);
  ok(!F.runStroke(gr, [10, 2], S(0, 1000, 0, 0), {}).holed, 'a full-power putt runs over the cup');
  const side = Object.assign(clone(gr), { slopes: [{ rect: [0, 0, 20, 40], g: [0.3, 0] }] }), sp = F.runStroke(side, [10, 2], S(0, 450, 0, 0), {});
  ok(sp.end[0] > 10.4, `a side slope breaks a putt (ends ${(sp.end[0] - 10).toFixed(2)} m right)`);
  const off = Object.assign(clone(open), { cup: [30, 52] }); let ace = 0; for (let p = 700; p <= 1000; p += 5) for (const sy of [-10, 0, 10]) if (F.runStroke(off, [30, 4], S(0, p, 0, sy), {}).holed) ace++;
  ok(ace <= 5, `a full shot has to roll in slowly: ${ace} of 183 straight shots at a 48 m cup drop`); }
// ---- 4. the aim guide ----
{ const pv = F.preview(open, [30, 4], S(0, 1000, -10, 10), 'hints'), real = run(S(0, 1000, -10, 10), { wind: [0, 0] });
  ok(pv.land && Math.abs(pv.land[0] - real.landings[0][0]) < 1e-9, 'the guide shows the shaped flight to the landing spot');
  const pw = F.preview(open, [30, 4], S(0, 1000, 0, 0), 'hints'), w = run(S(0, 1000, 0, 0), { wind: [5, 0] }); ok(Math.abs(pw.land[0] - w.landings[0][0]) > 1, 'the guide does not show the wind: reading it is the skill');
  const co = F.preview(open, [30, 4], S(0, 1000, 0, 0), 'coach'), hi = F.preview(open, [30, 4], S(0, 1000, 0, 0), 'hints'), of = F.preview(open, [30, 4], S(0, 1000, 0, 0), 'off');
  ok(co.trace.length > hi.trace.length && hi.trace.length > of.trace.length, 'Coach shows the roll, Hints the flight, Off only the start'); }
// ---- 5. determinism ----
{ const src = fs.readFileSync(path.join(__dirname, 'flight.js'), 'utf8'), ctx = { module: { exports: {} } }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); const F2 = ctx.module.exports;
  let same = true, n = 0; const rr = F.rng(99);
  for (const h of HOLES.list) for (let k = 0; k < 6; k++) { const inp = S(rr() * 36000, rr() * 1000, rr() * 20 - 10, rr() * 20 - 10, 60 + rr() * 900), o = { seed: 1234 + k, wind: [rr() * 8 - 4, rr() * 8 - 4] };
    const x = J(F.runStroke(h, h.tee, inp, o)), y = J(F.runStroke(h, h.tee, clone(inp), o)), z = J(F2.runStroke(clone(h), h.tee.slice(), clone(inp), clone(o))); if (x !== y || x !== z) same = false; n++; }
  ok(same, `determinism: ${n} random strokes on all 10 holes are identical, twice and in a second engine instance`);
  ok([0.1, 1, 2.5, -3, 7].every(x => Math.abs(F.dsin(x) - Math.sin(x)) < 1e-12), 'the engine sine (only + - * /) matches Math.sin'); }
// ---- 6. the holes: par 3, 4 and 5, solvable in par, not a 1-stroke hole ----
const SOLF = path.join(__dirname, 'solutions.json'); let SOL = fs.existsSync(SOLF) ? JSON.parse(fs.readFileSync(SOLF, 'utf8')) : {};
if (process.argv.includes('--solve') || HOLES.list.some(h => !SOL[h.id] || !SOL[h.id].v2)) {
  for (const h of HOLES.list) { const s = Solver.playGreedy(h, { seed: Rules.holeSeed(0, 0), wind: [0, 0] }); SOL[h.id] = { v2: 1, strokes: s.strokes, inputs: s.inputs }; }
  fs.writeFileSync(SOLF, J(SOL)); }
ok(new Set(HOLES.list.map(h => h.par)).size === 3 && HOLES.list.every(h => h.par >= 3 && h.par <= 5), 'pars: ' + HOLES.list.map(h => h.par).join(' '));
for (const h of HOLES.list) { const s = SOL[h.id], r = F.playHole(h, s.inputs, { seed: Rules.holeSeed(0, 0), wind: [0, 0], cap: Rules.cap(h) });
  ok(r.holed && r.strokes <= h.par, `${h.n} ${h.name} (par ${h.par}): the recorded play holes out in ${r.strokes} (${r.log.map(x => x.shot).join(', ')})`); }
// a golfer with a small hand wobble (1.5 degrees, 4 per cent power) who knows the wind: the average is near par, never a sure 1
{ const rows = []; let fine = true;
  for (const h of HOLES.list) { const C = F.course(h); let tot = 0, aces = 0; const N = 3;
    for (let k = 0; k < N; k++) { const r = F.rng(100 + k), gs = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / 0.707; }, wind = [(r() - .5) * 8, (r() - .5) * 8]; let ball = h.tee.slice(), st = 0, n = 0;
      while (st < h.par + 4) { const g = Solver.greedy(C, ball, { seed: n, wind }), i = clone(g.input), pt = F.isPutt(C, ball); i.a = Math.round((i.a + gs() * (pt ? 80 : 150) + 36000) % 36000); i.p = Math.max(1, Math.min(1000, Math.round(i.p * (1 + gs() * (pt ? .05 : .04)))));
        const res = F.runStroke(C, ball, i, { seed: n, wind }); n++; st += 1 + (res.water ? 1 : 0); ball = res.end; if (res.holed) break; }
      tot += st; if (st === 1) aces++; }
    const avg = tot / N; rows.push(`${h.id} ${avg.toFixed(1)}`); if (aces || avg < h.par - 1.5 || avg > h.par + 1.5) fine = false; }
  ok(fine, 'a wobbly golfer scores near par on every hole: ' + rows.join(', ')); }
// ---- 7. the daily ----
{ const keys = []; for (let i = 0; i < 40; i++) keys.push(Core.addDays('2026-10-26', i)); const days = keys.map(k => Games.today('golf', k));
  ok(days.every(d => d.holes.length === 3 && d.holes.every(id => HOLES.byId(id))), 'every daily has 3 real holes');
  ok(days.every(d => d.pars.every((p, i) => p === HOLES.byId(d.holes[i]).par)), 'the registry pars match golf/holes.js'); global.__keys = keys; }
// ---- 8. a played round: record, check, replay, share ----
function playRound(key) { const R = Rules.round(key), log = []; let tick = 0;
  R.holeList.forEach((h, i) => { const s = Solver.playGreedy(h, { seed: Rules.holeSeed(R.seed, i), wind: R.wind, cap: Rules.cap(h) }); s.inputs.forEach(x => log.push(Object.assign({ tick: tick += 900, hole: i + 1, type: 'stroke' }, x))); });
  return { R, log, rec: Rules.recordFrom(R, log) }; }
{ const rounds = ['2026-10-26', '2026-10-28'].map(playRound);
  for (const { rec, log } of rounds) {
    ok(!rec.abandoned && G.check(rec).length === 0, `${rec.key}: a played round passes the registry check (${rec.strokes.join(',')}, putts ${rec.putts.join(',')}, ${G.shotsText(rec)})`);
    const rp = replay(rec, log); ok(rp.matched, `${rec.key}: the server replay matches (${rp.cpuMs} ms)` + (rp.problems.length ? ' ' + rp.problems.join('; ') : ''));
    const t1 = clone(rec); t1.strokes[0] = Math.max(1, t1.strokes[0] - 1); t1.total--; t1.toPar--; ok(!replay(t1, log).matched, `${rec.key}: a better score than the log is flagged`);
    const l3 = clone(log); l3[0].sy = 11; ok(!replay(rec, l3).matched, `${rec.key}: a strike point out of range is refused`);
    const text = Core.share.forGame('golf', rec, { url: 'https://example.test/golf/' }); ok(Core.share.check(text).length === 0 && /Shots: /.test(text) && !/\p{Extended_Pictographic}/u.test(text), `${rec.key}: the share text: ${J(text)}`); }
  const a = clone(rounds[0].rec), b = clone(a); b.total++; b.toPar++; b.strokes[2]++; const c = clone(a); c.puttsTotal++; c.putts[0]++;
  ok(G.rankKey(a) > G.rankKey(b) && G.rankKey(a) > G.rankKey(c), 'the board ranks fewer strokes first, then fewer putts');
  ok(G.check(Object.assign(clone(a), { puttsTotal: a.puttsTotal + 3 })).length > 0, 'the registry check catches putts that do not add up');
  const left = Rules.recordFrom(rounds[0].R, rounds[0].log.filter(e => e.hole === 1)); ok(left.abandoned && left.strokes.length === 1 && G.check(left).length === 0, 'a round left after hole 1 counts as it stands'); }
// ---- 9. the challenge link ----
{ const h = HOLES.byId('the-moat'), PR = Rules.practice(h.id, '2026-10-28'), s = Solver.playGreedy(h, { seed: Rules.holeSeed(PR.seed, 0), wind: PR.wind });
  const hash = Rules.challengeHash({ hole: h.id, key: '2026-10-28', name: 'Nelson', strokes: Rules.playHole(PR, 0, s.inputs).strokes, inputs: s.inputs }), c = Rules.readChallenge(hash);
  ok(c && J(c.inputs) === J(s.inputs) && c.verified, `the challenge link round-trips and is verified (${hash.length} characters)`);
  const f = Rules.readChallenge(Rules.challengeHash({ hole: h.id, key: '2026-10-28', name: 'X', strokes: 1, inputs: s.inputs.slice(0, 1) })); ok(f && !f.verified, 'a link with a false score is flagged');
  ok(Rules.readChallenge('#c=!!!') === null && Rules.readChallenge('#c=e30') === null, 'a broken link is ignored'); }
(async () => { try { const P = await import(path.join(__dirname, '../artmock-a2/presets.js')); ok(global.__keys.every(k => J(P.pickForDay(k)) === J(G.sky(k))), 'the daily sky is the same as the A2 art mock'); }
  catch (e) { ok(false, 'the A2 presets load: ' + e.message); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); })();
