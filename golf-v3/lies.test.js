// Scout Swing lies: node golf-v3/lies.test.js. The lie at the ball (LIES.md): the lie kind from the ball's spot and the slope at the ball.
// Part 1 locks the old lie: every ranked day before LIES_FROM must play exactly as it did, so the strokes and rounds in lies-golden.json
// (made by tools/swing/lies-lock.js on main 4dfd69f, before the change) must never change.
const RU = require('./rules.js'), HO = require('./holes.js'), REP = require('../api/_lib/replay/swing.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('-v')) console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m); } };
const GOLD = require('./lies-golden.json'), old = R => RU.liesV ? Object.assign(R, { liesV: 1 }) : R;
// ---------- 1. the old lie, locked ----------
{ const R = old(RU.round(GOLD.key, 'daily')); let bad = 0, n = 0; const kinds = {};
  for (const s of GOLD.strokes) { const nx = RU.stroke(R, s.id, { ball: s.b, strokes: 1, putts: 0, done: false }, { hole: 1, type: 'stroke', ...s.e }); n++;
    const same = Math.abs(nx.ball[0] - s.ball[0]) < 2e-6 && Math.abs(nx.ball[1] - s.ball[1]) < 2e-6 && nx.strokes === s.strokes && (nx.pen || '') === s.pen && (nx.last.lieKind || '') === s.lk;
    kinds[s.lk || 'clean'] = (kinds[s.lk || 'clean'] || 0) + 1;
    if (!same) { bad++; if (bad <= 5) console.log(`  ${s.id} ${s.b} ${s.e.club}: now ${nx.ball.map(v => v.toFixed(3))} ${nx.last.lieKind}, locked ${s.ball} ${s.lk}`); } }
  ok(n > 1000 && bad === 0, `old lie: ${n} strokes from every surface on the ${new Set(GOLD.strokes.map(s => s.id)).size} live holes keep their results (${bad} changed; kinds ${JSON.stringify(kinds)})`); }
for (const g of GOLD.rounds) { const R = old(Object.assign(RU.round(g.key, g.mode), { level: g.level })), r = RU.recordFrom(R, g.inputs);
  ok(JSON.stringify(r.strokes) === JSON.stringify(g.strokes) && JSON.stringify(r.putts) === JSON.stringify(g.putts) && JSON.stringify(r.holes) === JSON.stringify(g.holes), `old lie: the ${g.skill} ${g.mode} of ${g.key} keeps its card ${g.strokes.join('-')} (now ${r.strokes.join('-')})`);
  if (!RU.LIES_FROM || g.key < RU.LIES_FROM) { const x = REP.replay({ key: g.key, mode: g.mode, level: g.level, holes: g.holes, strokes: g.strokes, putts: g.putts, total: g.total, toPar: g.total - g.holes.reduce((a, id) => a + HO.hole(id).par, 0) }, g.inputs);
    ok(x.matched, `old lie: the server replay still verifies the ${g.mode} of ${g.key}: ${x.problems.join('; ') || 'ok'}`); } }
// ---------- 2. the lie at the ball (lie version 2) ----------
const SIM = require('./sim.js'), SWG = require('./swing.js'), SWB = require('../tools/difficulty/swing.js');
const dayAt = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10), PRE = dayAt(RU.LIES_FROM, -1);
ok(new Date(RU.LIES_FROM + 'T00:00:00Z').getUTCDay() === 1 && RU.LIES_FROM >= '2026-11-23', `LIES_FROM is a Monday after the change was made (${RU.LIES_FROM})`);
ok(RU.liesV(RU.round(PRE, 'daily')) === 1 && RU.liesV(RU.round(PRE, 'weekend')) === 1 && RU.liesV(RU.round(RU.LIES_FROM, 'daily')) === 2 && RU.liesV(RU.round(RU.LIES_FROM, 'weekend')) === 2, `the lie changes on ${RU.LIES_FROM}, not on ${PRE}`);
ok(RU.liesV({ ...RU.round(PRE, 'daily'), mode: 'practice' }) === 2 && RU.liesV({ ...RU.round(PRE, 'daily'), mode: 'course' }) === 2, 'the Range and Free play always play the new lie');
// the odds: every kind comes up at its written share (40 000 spots per surface)
for (const [s, T] of Object.entries(SIM.LIE_ODDS)) { const n = {}; let N = 0; for (let i = 0; i < 200; i++) for (let j = 0; j < 200; j++) { const k = SIM.lieKind(s, [i * .37 - 30, j * .53 + 4], 2) || 'clean'; n[k] = (n[k] || 0) + 1; N++; }
  const want = Object.fromEntries(T); want.clean = 1 - T.reduce((a, b) => a + b[1], 0); const bad = Object.keys(want).filter(k => Math.abs((n[k] || 0) / N - want[k]) > .012);
  ok(!bad.length && Object.keys(n).every(k => k in want), `${s}: the lie kinds come up at their odds (${Object.keys(n).map(k => k + ' ' + ((n[k] / N) * 100).toFixed(1) + '%').join(', ')})`); }
for (const s of ['tee', 'fringe', 'green', 'fescue']) { let any = 0; for (let i = 0; i < 2000; i++) if (SIM.lieKind(s, [i * .41, i * .29], 2)) any++; ok(!any, `${s}: always a clean lie`); }
{ const b = [12.34, 56.78], a = SIM.lieKind('rough', b, 2); let same = true; for (let i = 0; i < 5; i++) same = same && SIM.lieKind('rough', b.slice(), 2) === a; ok(same, 'determinism: the same spot always has the same lie kind'); }
// the effect of each kind, from a flat spot, the same strike: [surface, kind, club]
const flat = surf => ({ h: () => 0, surf: () => surf, treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] });
const spot = (surf, kind) => { for (let i = 0; i < 1e5; i++) { const b = [i * .05, 3]; if ((SIM.lieKind(surf, b, 2) || '') === kind) return b; } };
const hit = (surf, kind, club, st, lv = 2) => { const b = spot(surf, kind), r = SIM.shoot(flat(surf), b, 0, club, 1, 0, 0, [0, 0], { lie: surf, strike: Object.assign({ q: 1, path: 0, fight: 0 }, st), lieV: lv });
  return { carry: r.carry, tot: Math.hypot(r.end[0] - b[0], r.end[1] - b[1]), x: r.end[0] - b[0], la: r.launch.la, rpm: r.launch.rpm, v: r.launch.v }; };
{ const C = hit('fairway', '', '7i'), D = hit('fairway', 'down', '7i'), V = hit('fairway', 'divot', '7i');
  ok(D.carry < C.carry && D.carry > C.carry * .93 && D.rpm < C.rpm, `sitting down in the fairway: a little less power and spin (carry ${C.carry.toFixed(0)} to ${D.carry.toFixed(0)} m, spin ${C.rpm.toFixed(0)} to ${D.rpm.toFixed(0)})`);
  ok(V.la < C.la - 1.5 && V.carry < C.carry && V.carry > C.carry * .85, `in a divot: it comes out low (launch ${C.la.toFixed(1)} to ${V.la.toFixed(1)} deg, carry ${V.carry.toFixed(0)} m)`); }
{ const C = hit('rough', '', '7i'), F = hit('rough', 'flier', '7i'), B = hit('rough', 'buried', '7i'), FW = hit('rough', 'flier', 'PW'), CW = hit('rough', 'flier', 'PW', {}, 1);
  ok(F.rpm < C.rpm * .6 && F.la > C.la, `sitting up in the rough (a flier): less spin, a higher launch (spin ${C.rpm.toFixed(0)} to ${F.rpm.toFixed(0)})`);
  ok(B.carry < C.carry * .88 && B.carry > C.carry * .7, `buried in the rough: less power (carry ${C.carry.toFixed(0)} to ${B.carry.toFixed(0)} m)`);
  ok(Math.abs(FW.carry - CW.carry) < 1e-9 && Math.abs(FW.rpm - CW.rpm) < 1e-9, 'a wedge cuts through a flier lie (as before)'); }
{ const C = hit('bunker', '', '9i'), E = hit('bunker', 'egg', '9i'), P = hit('bunker', 'plugged', '9i');
  ok(E.carry < C.carry * .9 && E.rpm < C.rpm * .6 && P.carry < E.carry, `sand: a fried egg is weak with little spin, a plugged ball weaker (carry ${C.carry.toFixed(0)}, ${E.carry.toFixed(0)}, ${P.carry.toFixed(0)} m)`); }
{ const C = hit('waste', '', '7i'), B = hit('waste', 'bare', '7i'); ok(B.la < C.la - 1.5, `bare ground: it comes out low (launch ${C.la.toFixed(1)} to ${B.la.toFixed(1)} deg)`); }
{ const a = hit('bunker', 'plugged', '9i', {}, 2), b = hit('bunker', 'plugged', '9i', {}, 1); ok(Math.abs(a.v - b.v) < 1e-9, 'a plugged ball has the old numbers'); }
// the slope at the ball: [club, slope] against a flat lie
for (const club of ['D', '7i', 'PW']) { const F = hit('fairway', '', club), A = hit('fairway', '', club, { side: .1 }), B = hit('fairway', '', club, { side: -.1 }), U = hit('fairway', '', club, { up: .1 }), W = hit('fairway', '', club, { up: -.1 });
  const pull = Math.atan2(F.x - A.x, F.tot) * 180 / Math.PI, push = Math.atan2(B.x - F.x, F.tot) * 180 / Math.PI;
  ok(pull > .8 && pull < 5 && push > .8 && push < 5, `${club}: 10 % with the ball above the feet pulls it left ${(F.x - A.x).toFixed(1)} m (${pull.toFixed(1)} deg), below pushes it right ${(B.x - F.x).toFixed(1)} m`);
  ok(U.la > F.la + 2 && U.carry < F.carry && U.carry > F.carry * .9, `${club}: 10 % uphill launches higher and carries shorter (launch ${F.la.toFixed(1)} to ${U.la.toFixed(1)}, carry ${F.carry.toFixed(0)} to ${U.carry.toFixed(0)} m)`);
  ok(W.la < F.la - 2 && W.rpm < F.rpm && W.tot - W.carry > F.tot - F.carry, `${club}: 10 % downhill launches lower with less spin and runs (roll ${(F.tot - F.carry).toFixed(1)} to ${(W.tot - W.carry).toFixed(1)} m)`); }
{ const L = (o, lv) => hit('fairway', '', '7i', o, lv); ok(L({ side: .4 }).x === L({ side: .15 }).x && L({ up: -.4 }).la === L({ up: -.15 }).la, `the slope is read at most ${SIM.SLOPE_MAX * 100} % each way`); }
// the swing reads the slope only for contact (version 2): no bend of the path, no change of the strike height
{ const e = { c: 'swing', p: 900, sx: 0, sy: 0, path: 0, wob: 20, club: '7i' }, f = SWG.resolve(e, { up: 0, side: 0, v: 2 }), s = SWG.resolve(e, { up: .1, side: .1, v: 2 }), o = SWG.resolve(e, { up: .1, side: .1 });
  ok(s.sx === f.sx && s.sy === f.sy && s.path === f.path && s.q < f.q, 'version 2: the slope makes contact harder but does not bend the swing path');
  ok(o.sx !== f.sx && o.sy !== f.sy, 'version 1: the slope still bends the path and the strike height'); }
// the words in the HUD (rules.js lieInfo)
{ const H = HO.hole('lakeside'), R = { ...RU.round(RU.LIES_FROM, 'daily') }; const seen = {};
  const [X0, X1, Y0, Y1] = H.bounds; for (let y = Y0 + 2; y < Y1; y += .7) for (let x = X0 + 2; x < X1; x += .9) { const I = RU.lieInfo(H, [x, y], 0, R); if (I.kind && !seen[I.kind]) seen[I.kind] = I.lie; }
  ok(Object.keys(seen).length >= 6 && Object.entries(seen).every(([k, w]) => w === RU.LIE_WORDS[k] && w.length <= 36), `the HUD says each lie kind in plain words (${Object.values(seen).join('; ')})`);
  const fake = (g, s) => ({ grad: () => g, surf: () => s || 'fairway', h: () => 0, spec: {} }), W = (g, a) => RU.lieInfo(fake(g), [0, 0], a || 0, R).slope;
  ok(/above your feet: it pulls left/.test(W([.08, 0])) && /below your feet: it pushes right/.test(W([-.08, 0])) && /^Uphill/.test(W([0, .08])) && /^Downhill/.test(W([0, -.08])) && W([.01, .01]) === '', 'the HUD says the slope: above or below the feet, uphill or downhill, nothing on flat ground');
  ok(/pulls left/.test(W([0, .08], 270)) && /pushes right/.test(W([0, .08], 90)), 'the slope words follow the aim');
  ok(RU.lieInfo(fake([.1, 0], 'green'), [0, 0], 0, R).slope === '', 'no slope words on the green (the putt read shows the break)'); }
// the change alters play, so it must be versioned: the frozen rounds play out another way on the new lie
{ let changed = 0; for (const g of GOLD.rounds) { const R = Object.assign(RU.round(g.key, g.mode), { level: g.level, liesV: 2 }), r = RU.recordFrom(R, g.inputs); if (JSON.stringify(r.strokes) !== JSON.stringify(g.strokes)) changed++; }
  ok(changed > 0, `the new lie changes the play of the frozen rounds (${changed} of ${GOLD.rounds.length}), so it is versioned by day`); }
// rounds on the new lie: the solver golfers play Dailies and Weekends from LIES_FROM; each replays on the server, and a card worked out with the old lie is caught
{ let n = 0, kinds = {};
  for (let k = 0; k < 6; k++) { const key = dayAt(RU.LIES_FROM, k), mode = k % 3 === 2 ? 'weekend' : 'daily', R = Object.assign(RU.round(key, mode), { level: 'intermediate' }), P = SWB.golfer(k % 2 ? 'novice' : 'median', k + 11, 'intermediate'), inputs = [];
    R.holes.forEach((id, h) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, h + 1), { hole: h + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); if (st.last.lieKind) kinds[st.last.lieKind] = (kinds[st.last.lieKind] || 0) + 1; } });
    const r = RU.recordFrom(R, inputs), par = R.holes.reduce((a, id) => a + HO.hole(id).par, 0), rec = { key, mode, level: 'intermediate', holes: r.holes, strokes: r.strokes, putts: r.putts, total: r.total, toPar: r.total - par };
    const x = REP.replay(rec, inputs); ok(x.matched, `new lie: the ${mode} of ${key} replays on the server (${r.strokes.join('-')}): ${x.problems.join('; ') || 'ok'}`); n++;
    const o = RU.recordFrom(Object.assign(RU.round(key, mode), { level: 'intermediate', liesV: 1 }), inputs);
    if (o.strokes.join() !== r.strokes.join()) ok(!REP.replay(Object.assign({}, rec, { strokes: o.strokes, putts: o.putts, total: o.total, toPar: o.total - par }), inputs).matched, `new lie: a card of ${key} worked out with the old lie is caught`); }
  ok(n === 6 && Object.keys(kinds).length >= 4, `new lie: 6 rounds replayed, with the lie kinds ${JSON.stringify(kinds)}`); }
console.log(`\n${pass} passed, ${fail} failed (Scout Swing lies)`); if (fail) process.exit(1);
