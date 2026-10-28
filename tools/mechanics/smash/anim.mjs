// Smash animation bench driver: serves the repo, starts a throwaway headless Chrome (tools/mechanics/cdp.mjs), runs anim_bench.js
// in anim.html and sums the measurements. node tools/mechanics/smash/anim.mjs [--json out.json] [--quick]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { serve, launch } from '../cdp.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const before = process.argv.includes('--before'), quick = process.argv.includes('--quick'), argJson = process.argv.indexOf('--json');
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const r3 = x => x == null ? null : Math.round(x * 1000) / 1000;

// --before: the renderer as it is on main (from git), measured the same way
const over = before ? { '/smash/render3d_before.js': execFileSync('git', ['show', 'main:smash/render3d.js'], { cwd: ROOT, encoding: 'utf8' }) } : {};
const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.goto(srv.url + '/tools/mechanics/smash/anim.html' + (before ? '?r3=render3d_before.js' : ''));
  for (let i = 0; i < 300 && !(await ch.page.eval('!!window.benchReady')); i++) await new Promise(r => setTimeout(r, 200));
  if (!(await ch.page.eval('!!window.benchReady'))) throw new Error('bench page did not load: ' + ch.page.errors.join(' | '));
  const runs = [];
  const P = quick ? 3 : 8;
  for (const [opp, surface] of [['borg', 'hard'], ['steffi', 'grass'], ['chomp', 'clay']]) {
    for (const warp of [true, false]) runs.push({ name: `${opp} ${surface} 60fps warp ${warp}`, o: { opp, surface, points: P, fps: 60, warp, contact: true, seed0: 3 } });
    for (const fps of [45, 30]) runs.push({ name: `${opp} ${surface} ${fps}fps`, o: { opp, surface, points: P, fps, warp: true, contact: false, seed0: 3 } });
  }
  const out = { runs: {} };
  for (const r of runs) {
    const t0 = Date.now(), x = await ch.page.eval(`runBench(${JSON.stringify(r.o)})`);
    out.runs[r.name] = x; console.error(r.name, 'frames', x.frames, 'contacts', x.contact.length, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  }
  // sums
  const sum = { contact: {}, clipChoice: {}, seen: {}, feet: {}, move: {}, pops: {} };
  for (const warp of [true, false]) {
    const cs = Object.entries(out.runs).filter(([n]) => n.includes('warp ' + warp)).flatMap(([, x]) => x.contact);
    const by = {}; for (const c of cs) (by[c.clip] = by[c.clip] || []).push(c);
    sum.contact[warp ? 'warp' : 'raw'] = Object.fromEntries(Object.entries(by).map(([k, a]) => [k, { n: a.length, strMed: r3(pct(a.map(c => c.dStr), 0.5)), strP90: r3(pct(a.map(c => c.dStr), 0.9)),
      sweetMed: r3(pct(a.map(c => c.dSweet), 0.5)), sweetP90: r3(pct(a.map(c => c.dSweet), 0.9)), errSmall: r3(pct(a.filter(c => Math.abs(c.err) <= 10).map(c => c.dStr), 0.5)), errBig: r3(pct(a.filter(c => Math.abs(c.err) >= 30).map(c => c.dStr), 0.5)) }]));
    if (warp) { const mm = cs.filter(c => c.clip !== c.want); sum.clipChoice = { contacts: cs.length, mismatch: mm.length, cases: mm.slice(0, 12).map(c => `${c.who} ${c.kind} z${c.z}: drew ${c.clip}, shot wants ${c.want}`) }; }
  }
  for (const fps of [60, 45, 30]) { const a = Object.entries(out.runs).filter(([n]) => n.includes(fps + 'fps') && !n.includes('warp false')).flatMap(([, x]) => x.seen.map(s => s.dBall)); sum.seen[fps] = { n: a.length, med: r3(pct(a, 0.5)), p90: r3(pct(a, 0.9)) }; }
  const all60 = Object.entries(out.runs).filter(([n]) => n.includes('warp true')).map(([, x]) => x);
  const feet = {}; for (const x of all60) for (const [k, a] of Object.entries(x.feet)) (feet[k] = feet[k] || []).push(...a);
  sum.feet = Object.fromEntries(Object.entries(feet).filter(([, a]) => a.length >= 10).map(([k, a]) => [k, { frames: a.length, medMm: r3(pct(a, 0.5) * 1000), p95Mm: r3(pct(a, 0.95) * 1000), maxMm: r3(Math.max(...a) * 1000) }]));
  const mv = {}; for (const x of all60) for (const [k, a] of Object.entries(x.move)) (mv[k] = mv[k] || []).push(...a);
  const slip = a => a.length ? r3(pct(a.map(q => q[0] / Math.max(0.3, q[1])), 0.5)) : null; // planted-toe speed over ground speed
  // split by cause: facing the run (within 0.15 rad) on a steady gait, facing away from the run (over 0.5 rad), in a gait cross-fade
  sum.move = Object.fromEntries(Object.entries(mv).map(([k, a]) => [k, { frames: a.length, footSpeedMed: r3(pct(a.map(q => q[0]), 0.5)), groundSpeedMed: r3(pct(a.map(q => q[1]), 0.5)), slipShare: slip(a),
    slipFacingSteady: slip(a.filter(q => q[2] < 0.15 && q[3] > 0.97)), slipFacingAway: slip(a.filter(q => q[2] > 0.5)), slipBlending: slip(a.filter(q => q[3] <= 0.97)) }]));
  const ch_ = all60.flatMap(x => x.pops.change), st = all60.flatMap(x => x.pops.steady), p99 = pct(st.map(p => p.pop), 0.99);
  const big = ch_.filter(p => p.pop > 3 * p99), tr = {}; for (const p of big) { const k = p.from + ' > ' + p.to; tr[k] = (tr[k] || 0) + 1; }
  sum.pops = { steadyP99: r3(p99), changeP99: r3(pct(ch_.map(p => p.pop), 0.99)), changeMax: r3(Math.max(...ch_.map(p => p.pop))), changes: ch_.length, over3x: big.length, worst: Object.entries(tr).sort((a, b) => b[1] - a[1]).slice(0, 10) };
  sum.clipSpeed = {}; for (const n of ['walk', 'run', 'run_carry', 'stride', 'sprint', 'sprint_carry', 'backpedal', 'shuffle_L', 'shuffle_R']) sum.clipSpeed[n] = await ch.page.eval(`clipSpeed(${JSON.stringify(n)})`);
  out.sum = sum; out.errors = ch.page.errors.slice(0, 10);
  const txt = JSON.stringify(argJson > 0 ? out : sum, null, 1);
  if (argJson > 0) fs.writeFileSync(process.argv[argJson + 1], txt); console.log(JSON.stringify(sum, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
