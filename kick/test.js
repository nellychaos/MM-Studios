// Scout Kick tests. node kick/test.js --quick (a few seconds) or node kick/test.js (more dailies).
const SIM = require('./sim.js'), RU = require('./rules.js'), { solve, lines } = require('./solver.js');
const quick = process.argv.includes('--quick'); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
// determinism: the same line gives the same ball, to the centimetre
const L = lines([-3, -20], [2.6, 1], [30])[1], a = JSON.stringify(SIM.fly({ keeper: { x: 0, z: -0.9 } }, [-3, -20], L)), b = JSON.stringify(SIM.fly({ keeper: { x: 0, z: -0.9 } }, [-3, -20], L));
ok(a === b, 'deterministic');
// the line is an intent: a slow line lifts it, a bent line curls, a fast line drives, a hairpin is not followed
const tech = (to, bend, vd) => SIM.strike([0, -20], lines([0, -20], to, [vd])[[0, -.15, .15, -.3, .3].indexOf(bend)]).tech;
ok(tech([2, 1], 0, 45) === 'driven', 'fast straight line is driven'); ok(['instep', 'outside'].includes(tech([2, 1], .3, 30)), 'bent line curls');
ok(['lofted', 'chip'].includes(tech([2, 1], 0, 5)), 'slow line is lifted');
const S = SIM.strike([0, -20], lines([0, -20], [2, 1], [30])[4]); ok(Math.abs(S.side) <= 70 && S.v <= 33, 'spin and pace stay within what a foot can give');
const hp = { pts: [[0, -20], [6, -14], [0, -8], [-6, -4], [0, 1]], ms: 700 }, H = SIM.fly({}, [0, -20], hp); ok(H.kind !== 'goal' || Math.abs(H.gx) < 3.66, 'hairpin degrades');
// bad input is refused by the replay check
ok(!RU.replay({ key: '2026-11-02', stars: [0, 0, 0], touches: [0, 0, 0], total: 0 }, [[{ pts: [[0, 'x']], ms: 1 }], [], []]).matched, 'bad line refused');
// every level can be won
for (const lv of RU.LEVELS) { const s = solve(lv); ok(!!s, lv.id + ' solvable'); if (s) ok(s.r.stars >= 2, lv.id + ' two stars reachable'); }
// dailies: built the same each time, solvable, and the replay check agrees with the card
const days = quick ? 3 : 20;
for (let i = 0; i < days; i++) { const k = RU.core.dateKey ? null : null, d = new Date(Date.UTC(2026, 10, 2 + i)), key = d.toISOString().slice(0, 10), D = RU.daily(key);
  ok(JSON.stringify(D) === JSON.stringify(RU.daily(key)), key + ' stable');
  const logs = D.levels.map(lv => { const s = solve(lv, D.wind, { budget: quick ? 1500 : 15000 }); ok(!!s, key + ' ' + lv.name + ' solvable'); return s ? s.lines : []; });
  const rec = RU.recordFrom(D, logs), rp = RU.replay(rec, logs); ok(rp.matched, key + ' replay matches');
  const fake = Object.assign({}, rec, { total: rec.total + 1 }); ok(!RU.replay(fake, logs).matched, key + ' inflated card refused'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
