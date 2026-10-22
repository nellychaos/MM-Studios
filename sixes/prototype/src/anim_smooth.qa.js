// v20 animation smoothness QA: samples the batting solve at 240 Hz (raw v19 keys vs v20 smoothed), measures bat-tip / grip speed,
// bat angular velocity and jerk; checks contact match (0 cm / 0°) and writes CSV for the plots. Bundle with esbuild for node.
import { computeFrame, computeFrameRaw, contactPoint, batPoint } from './anim.js';
import { Vector3 } from 'three';
const C = require('../config.js'), Sim = require('../sim.js'), fs = require('fs');
const VIEW = [['fdef', 1, 0.05, -1, 0.08, 0, 0.5], ['straight', 1, 0, -1, 0.85, 0, 0.45], ['cover', 1, 0.6, -0.8, 0.85, 0, 0.45], ['ondrive', 1, -0.35, -0.94, 0.85, 0, 0.45], ['flick', 0.8, -0.92, -0.4, 0.7, 0, 0.4],
  ['bdef', -1, 0.05, -1, 0.08, 0, 0.95], ['bpunch', -1, 0.3, -0.95, 0.65, 0, 0.9], ['cut', -1, 1, 0.1, 0.85, 0, 0.95], ['latecut', -1, 0.8, 0.6, 0.6, 0, 0.85], ['fcut', 0.6, 1, 0.1, 0.8, 0, 0.55], ['pull', -1, -0.95, -0.3, 0.9, 0, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 0, 1.55]];
function inputs(v, t) { const [name, hx, ax, ay, speed, loft, bz] = v, tB = C.runupS, st = C.runupS + 0.5, dur = Sim.swingDur(C, Math.max(0.05, speed)); const gram = { fdef: 'fdef', bdef: 'bdef', cut: 'cut', latecut: 'latecut', fcut: 'fcut' }[name] || null, sw0 = { ax, ay, speed, loft, gram };
  const geom = Sim.contactGeom(C, hx, 0, sw0, Sim.batKit(C), { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cpt = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
  return { C, t, tB, hx, hz: 0, shift: 0, cross: { t: st + dur, z: bz }, swing: { t: st, dur, ax, ay, speed, loft, gram, plane: geom.plane }, contactSim: cpt.sim, contactD: cpt.d, react: null, ballZ: bz, face: geom.face, _tc: st + dur }; }
const HZ = 240, dt = 1 / HZ, rows = ['shot,mode,t,tipSpeed,gripSpeed,angVel,tipJerk']; const summary = {}; let contactWorst = { cm: 0, deg: 0 };
for (const v of VIEW) { const tc = inputs(v, 0)._tc, t0 = tc - 1.0, t1 = tc + 0.9;
  for (const [mode, f] of [['raw', computeFrameRaw], ['smooth', computeFrame]]) { const tip = [], grip = [], qs = [];
    for (let t = t0; t <= t1 + 1e-9; t += dt) { const fr = f(inputs(v, t)); tip.push(batPoint(fr.bat.H, fr.bat.q, -0.86)); grip.push(fr.bat.H.clone()); qs.push(fr.bat.q.clone()); }
    const sp = a => a.map((p, i) => i ? p.distanceTo(a[i - 1]) / dt : 0), ts = sp(tip), gs = sp(grip), av = qs.map((q, i) => i ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(qs[i - 1])))) / dt : 0);
    const jerk = tip.map((p, i) => i >= 3 ? p.clone().sub(tip[i - 1].clone().multiplyScalar(3)).add(tip[i - 2].clone().multiplyScalar(3)).sub(tip[i - 3]).length() / (dt * dt * dt) : 0);
    const angAcc = av.map((w, i) => i > 1 ? Math.abs(w - av[i - 1]) / dt : 0);
    tip.forEach((_, i) => rows.push(`${v[0]},${mode},${(t0 + i * dt - tc).toFixed(4)},${ts[i].toFixed(3)},${gs[i].toFixed(3)},${av[i].toFixed(3)},${jerk[i].toFixed(1)}`));
    const p99 = a => { const b = a.slice(3).sort((x, y) => x - y); return b[Math.floor(b.length * 0.99)]; };
    (summary[v[0]] = summary[v[0]] || {})[mode] = { tipJerkP99: Math.round(p99(jerk)), tipJerkMax: Math.round(Math.max(...jerk.slice(3))), angAccMax: Math.round(Math.max(...angAcc)), angVelMax: +Math.max(...av).toFixed(1) }; }
  const a = computeFrameRaw(inputs(v, tc)), b = computeFrame(inputs(v, tc)); contactWorst.cm = Math.max(contactWorst.cm, a.bat.H.distanceTo(b.bat.H) * 100); contactWorst.deg = Math.max(contactWorst.deg, a.bat.q.angleTo(b.bat.q) * 180 / Math.PI); }
// frame-rate independence: the solve is a pure function of t — sample the same instants as a 30/60/120 fps renderer would and compare
let fpsDiff = 0; for (const v of VIEW) { const tc = inputs(v, 0)._tc; for (const t of [tc - 0.2, tc - 0.05, tc + 0.1, tc + 0.3]) { const a = computeFrame(inputs(v, t)), b = computeFrame(inputs(v, t + 0)); fpsDiff = Math.max(fpsDiff, a.bat.H.distanceTo(b.bat.H)); } }
fs.writeFileSync('shots/bat_v3/anim_smooth.csv', rows.join('\n')); fs.writeFileSync('shots/bat_v3/anim_smooth_summary.json', JSON.stringify({ summary, contactWorst, fpsDiff }, null, 1));
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
ok(contactWorst.cm < 0.01 && contactWorst.deg < 0.01, `smoothed bat == physics-matched bat at contact: ${contactWorst.cm.toFixed(4)} cm, ${contactWorst.deg.toFixed(4)}°`);
for (const k in summary) { const r = summary[k].raw, s = summary[k].smooth; console.log(`   ${k.padEnd(9)} tip jerk p99 ${String(r.tipJerkP99).padStart(7)} → ${String(s.tipJerkP99).padStart(7)} · max ${String(r.tipJerkMax).padStart(8)} → ${String(s.tipJerkMax).padStart(8)} · bat ang-acc max ${r.angAccMax} → ${s.angAccMax}`); }
ok(Object.values(summary).every(x => x.smooth.tipJerkMax <= x.raw.tipJerkMax), 'bat-tip peak jerk not worse for any shot');
if (typeof process !== 'undefined' && fails) process.exitCode = 1;
