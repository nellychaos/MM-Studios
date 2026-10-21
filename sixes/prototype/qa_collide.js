// v19 collision + assist tests. Zero-assist = pure physics. node qa_collide.js → exit 1 on failure. Wired into test.js.
const Q = require('./qa_core.js'), Sim = require('./sim.js'), C0 = require('./config.js');
const T = []; const ok = (name, cond, info) => T.push({ name, pass: !!cond, info });
const P = (sh, line, len, ms, a, bat) => Q.play(typeof sh === 'string' ? Q.SH[sh] : sh, Q.LINE[line], Q.LEN[len], ms, 135, true, bat, a);
const dAng = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
// 1. full 31-case matrix at ZERO assist (pure physics)
const m0 = Q.runMatrix(true, 0); ok('31-case matrix at assist 0', m0.fail === 0, m0.rows.filter(r => !r.pass).map(r => r.name).join('; '));
const m1 = Q.runMatrix(true, 1); ok('31-case matrix at assist 1 (Beginner): ≤1 timing-direction case softened by design', m1.fail <= 1 && m1.rows.every(r => r.pass || /ms (late|early)/.test(r.name)), m1.rows.filter(r => !r.pass).map(r => r.name).join('; '));
// 2. pure collide(): faster incoming ball → faster exit; static bat returns e·vin; middle beats toe (lower e, lower Meff)
const n = [0, -1, 0], Vb = [0, -20, 0];
const a = Sim.collide([0, 30, 0], n, Vb, 0.5, 0.87, 0.16, 0.08), b = Sim.collide([0, 40, 0], n, Vb, 0.5, 0.87, 0.16, 0.08);
ok('faster ball → faster exit (Newton)', Math.abs(b[1]) > Math.abs(a[1]), `${a[1].toFixed(1)} vs ${b[1].toFixed(1)}`);
const st = Sim.collide([0, 30, 0], n, [0, 0, 0], 0.5, 1e9, 0.16, 0.08); ok('rigid static wall returns e·vin', Math.abs(st[1] + 15) < 1e-6, st[1]);
const toe = Sim.collide([0, 30, 0], n, Vb, 0.3, 0.6, 0.16, 0.08); ok('toe (low e, low Meff) slower than middle', Math.abs(toe[1]) < Math.abs(a[1]) * 0.85, `${toe[1].toFixed(1)} vs ${a[1].toFixed(1)}`);
const tilt = Math.PI / 12, nt = [Math.sin(tilt), -Math.cos(tilt), 0], g = Sim.collide([0, 30, 0], nt, [20 * Math.sin(tilt), -20 * Math.cos(tilt), 0], 0.5, 0.87, 0.16, 0.08);
ok('ball leaves near the face normal (open face → off side)', g[0] > 0 && dAng(Math.atan2(g[0], -g[1]) * 180 / Math.PI, 15) < 6, Math.atan2(g[0], -g[1]) * 180 / Math.PI);
ok('separating bat/ball → no impact', Sim.collide([0, -30, 0], n, [0, 0, 0], 0.5, 0.87, 0.16, 0.08) === null);
// 3. assist actually assists: intent-vs-actual error at 30 ms late shrinks as assist rises (zero = physics owns it)
for (const [sh, line, len] of [['cover', 'off', 'full'], ['pull', 'middle', 'short'], ['straight', 'middle', 'full']]) {
  const e0 = dAng(P(sh, line, len, 30, 0).dir, Q.SH[sh].aim), e1 = dAng(P(sh, line, len, 30, 1).dir, Q.SH[sh].aim);
  ok(`${sh} 30ms late: |actual−intent| assist0 ${e0}° ≥ assist1 ${e1}°`, e0 >= e1 && e0 > 0); }
// 4. timing window: a 45 ms-late drive is weaker without assist
{ const r0 = P('straight', 'middle', 'full', 45, 0), r1 = P('straight', 'middle', 'full', 45, 1); ok('45ms late drive: assist1 faster than assist0', (r1.v || 0) > (r0.v || 0), `${r0.v} vs ${r1.v}`); }
// 5. off-centre strike: no auto-line → the dome turns the face (physics, not script)
{ const r = Q.play(Q.SH.straight, 0.05, Q.LEN.full, 0, 135, false, undefined, 0); ok('off-centre strike rotates exit via face dome', r.S.debug.collide && Math.abs(r.S.debug.collide.domeDeg) > 1, JSON.stringify(r.S.debug.collide)); }
// 6. bats differ through the collision: MRB (heavy, toe-weighted) hits a middled drive harder than Grey-Nibbles
{ const h = P('straight', 'middle', 'full', 0, 0, 'mrb'), l = P('straight', 'middle', 'full', 0, 0, 'greynibbles'); ok('MRB > Grey-Nibbles exit on a middled drive (assist 0)', h.v > l.v, `${h.v} vs ${l.v}`); }
// 7. deterministic
{ const x = P('cover', 'off', 'full', 17, 0.3), y = P('cover', 'off', 'full', 17, 0.3); ok('deterministic replay', x.v === y.v && x.dir === y.dir); }
// 8. tier mapping
{ const A = id => Sim.assistOf(C0, id).level; ok('assist: beginner > intermediate > advanced > elite ≈ 0', A('machine') > A('trundler') && A('trundler') > A('quick') && A('quick') > A('express') && A('express') <= 0.1); }
let f = 0; for (const t of T) { if (!t.pass) f++; if (require.main === module) console.log(`${t.pass ? 'PASS' : 'FAIL'} ${t.name}${t.info !== undefined ? '  [' + t.info + ']' : ''}`); }
if (require.main === module) process.exit(f ? 1 : 0); module.exports = { results: T, fails: f };
