// Scout Swing lies: node golf-v3/lies.test.js. The lie at the ball (LIES.md): the lie kind from the ball's spot and the slope at the ball.
// Part 1 locks the old lie: every ranked day before LIES_FROM must play exactly as it did, so the strokes and rounds in lies-golden.json
// (made by tools/swing/lies-lock.js on main 4dfd69f, before the change) must never change.
const RU = require('./rules.js'), HO = require('./holes.js'), REP = require('../api/_lib/replay/swing.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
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
console.log(`\n${pass} passed, ${fail} failed (Scout Swing lies)`); if (fail) process.exit(1);
