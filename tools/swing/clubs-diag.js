// Scout Swing clubs diagnostic (v7, CLUBS.md): node tools/swing/clubs-diag.js
// Every club's flush full-swing carry / total on flat ground from the fairway, rough and a fairway bunker (club fit version 2, and the
// version 1 carry for comparison), then the auto club (SIM.pick) over sample distances, lies, wind and elevation.
const path = require('path'), SIM = require(path.join(__dirname, '../../golf-v3/sim.js'));
const FLAT = s => ({ h: () => 0, surf: () => s, treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] });
const shot = (id, lie, cv) => { const r = SIM.shoot(FLAT('fairway'), [0, 0], 0, id, 1, 0, 0, [0, 0], { calm: true, lie, kind: '', lieV: 2, clubV: cv }); const e = r.end || r.trace[r.trace.length - 1]; return [r.carry || 0, Math.hypot(e[0], e[1])]; };
const f = v => String(Math.round(v)).padStart(4);
console.log('Club | Fairway carry/total | Rough carry (v1→v2) | Bunker carry (v1→v2) | gap');
let prev = null;
for (const c of SIM.CLUBS) { if (!c.carry) continue; const fw = shot(c.id, 'fairway', 2), r1 = shot(c.id, 'rough', 1), r2 = shot(c.id, 'rough', 2), b1 = shot(c.id, 'bunker', 1), b2 = shot(c.id, 'bunker', 2);
  console.log(`${c.id.padEnd(3)} | ${f(fw[0])} / ${f(fw[1])} | ${f(r1[0])} → ${f(r2[0])} | ${f(b1[0])} → ${f(b2[0])} | ${prev ? f(prev - fw[0]) : '   -'}`); prev = fw[0]; }
console.log('\nAuto club (SIM.pick, club fit v2) | old SIM.suggest');
const lies = ['tee', 'fairway', 'semi', 'rough', 'bunker', 'pot', 'fescue', 'fringe'];
console.log('dist  ' + lies.map(l => l.padEnd(11)).join(''));
for (const d of [10, 25, 40, 60, 80, 100, 120, 140, 160, 175, 190, 210, 260]) console.log(String(d).padEnd(6) + lies.map(l => (SIM.pick(d, l, { clubV: 2 }) + '|' + SIM.suggest(d, l)).padEnd(11)).join(''));
console.log('\nWind (m/s, + = helping) and elevation (m, + = uphill), 140 m from the fairway');
for (const [w, dz] of [[0, 0], [-5, 0], [-9, 0], [5, 0], [9, 0], [0, 10], [0, -15], [0, 25]]) console.log(`wind ${String(w).padStart(3)}  dz ${String(dz).padStart(3)}  → ${SIM.pick(140, 'fairway', { clubV: 2, wind: [0, w], aim: 0, dz })}`);
console.log('\nLie kinds, 140 m: clean ' + SIM.pick(140, 'rough', { clubV: 2 }) + ', flier ' + SIM.pick(140, 'rough', { clubV: 2, kind: 'flier' }) + ', buried ' + SIM.pick(140, 'rough', { clubV: 2, kind: 'buried' }) + '; bunker plugged ' + SIM.pick(100, 'bunker', { clubV: 2, kind: 'plugged' }) + ' (100 m)');
