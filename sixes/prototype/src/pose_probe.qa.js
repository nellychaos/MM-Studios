// v22 pose audit: world-space joints at the 5 key moments vs the coaching spec (SHOT_POSE_SPEC.md). Sim coords: +x off, -y bowler, z up.
import * as THREE from 'three';
import { buildScout, applyFrame } from './scout.js';
import { computeFrame, contactPoint } from './anim.js';
import { placeScout } from './place.js';
const C = require('../config.js'), Sim = require('../sim.js');
const SHOTS = [['fdef', 1, 0.05, -1, 0.08, 0, 0.5, 'fdef'], ['bdef', -1, 0.05, -1, 0.08, 0, 0.95, 'bdef'], ['leave', 0, 0, 0, 0, 0, 0.9, null],
  ['cover', 1, 0.6, -0.8, 0.85, 0, 0.45], ['straight', 1, 0, -1, 0.85, 0, 0.45], ['ondrive', 1, -0.35, -0.94, 0.85, 0, 0.45],
  ['pull', -1, -0.95, -0.3, 0.9, 0, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 0, 1.55], ['cut', -1, 1, 0.1, 0.85, 0, 0.95, 'cut'],
  ['latecut', -1, 0.8, 0.6, 0.6, 0, 0.85, 'latecut'], ['fcut', 0.6, 1, 0.1, 0.8, 0, 0.55, 'fcut'], ['flick', 0.8, -0.92, -0.4, 0.7, 0, 0.4]];
const sc = buildScout(), toS = v => [v.x, -v.y, v.z], J = n => { const v = new THREE.Vector3(); sc.bones[n].getWorldPosition(v); return toS(v); };
const bp = (fr, y) => toS(new THREE.Vector3(0, y, 0).applyQuaternion(fr.bat.q).add(fr.bat.H).applyQuaternion(sc.group.quaternion).add(sc.group.position));
const res = {}; let fails = 0; const spec = []; const ok = (c, m) => { spec.push((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
for (const v of SHOTS) { const [name, hx, ax0, ay0, speed, loft, bz, gram] = v, tB = C.runupS, st = tB + 0.5; let inp, T, look;
  if (name === 'leave') { inp = t => ({ C, t, tB, hx: 0, hz: 0, shift: 0, cross: { t: st + 0.25, z: bz }, swing: null, leave: { t: st - 0.1 }, react: null, ballZ: bz }); T = [tB - 0.6, tB + 0.05, st, st + 0.25, st + 0.6]; look = [C.batX, C.stumpsY - 2, 0.9]; }
  else { const l = Math.hypot(ax0, ay0), ax = ax0 / l, ay = ay0 / l, kit = Sim.batKit(C), dur = Sim.swingDur(C, Math.max(0.05, speed), kit), sw0 = { ax, ay, speed, loft, gram: gram || null };
    const geom = Sim.contactGeom(C, hx, 0, sw0, kit, { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
    inp = t => ({ C, t, tB, hx, hz: 0, shift: 0, cross: { t: st + dur, z: bz }, swing: { t: st, dur, ax, ay, speed, loft, gram: gram || null, plane: geom.plane }, contactSim: cp.sim, contactD: cp.d, react: null, ballZ: bz, face: geom.face });
    T = [tB - 0.6, st, st + dur * 0.6, st + dur, st + dur + 0.55]; look = cp.sim; }
  const ks = T.map(t => { let fr; for (let k = 0; k < 40; k++) { fr = computeFrame(inp(t - (39 - k) / 60)); /* v23: the arm rig is stateful (rate-limited pole/roll, filtered governor): play 40 frames of history into each sample */ placeScout(sc, C, 0, fr.root); applyFrame(sc, fr, 1 / 60, new THREE.Vector3(look[0], -look[1], look[2])); }
    const g = bp(fr, 0), toe = bp(fr, -0.86), d = [toe[0] - g[0], toe[1] - g[1], toe[2] - g[2]], len = Math.hypot(...d);
    if (process.env.PDBG) console.log('PDBG', fr.phase, 'bias', sc.arm.L.biasW.toArray().map(x => x.toFixed(2)), 'wd', sc.arm.L.wd.toArray().map(x => x.toFixed(2)), 'w', sc.arm.L.wFinal.toArray().map(x => x.toFixed(2)), 'shL', J('upperArmL').map(x => x.toFixed(2)), 'medK', (sc.arm.L.medK || 0).toFixed(2));
    return { phase: fr.phase, head: J('head'), shL: J('upperArmL'), shR: J('upperArmR'), elL: J('lowerArmL'), elR: J('lowerArmR'), hL: J('handL'), hR: J('handR'), fL: J('footL'), grip: g, toe,
      batElev: Math.asin(-d[2] / len) * 180 / Math.PI /* + = toe down */, faceN: toS(fr.faceN.clone().applyQuaternion(sc.group.quaternion)) }; });
  res[name] = ks; }
const f = a => a.map(x => x.toFixed(2)).join(',');
for (const k in res) { console.log(k); res[k].forEach((m, i) => console.log(`  ${['stance', 'top', 'down', 'contact', 'finish'][i].padEnd(8)} elL-hL dz ${(m.elL[2] - m.hL[2]).toFixed(2)} elR-hR dz ${(m.elR[2] - m.hR[2]).toFixed(2)} elL ${f(m.elL)} elR ${f(m.elR)} hL ${f(m.hL)} grip ${f(m.grip)} toe ${f(m.toe)} batElev ${m.batElev.toFixed(0)} head ${f(m.head)} fL ${f(m.fL)}`)); }
// ---- coaching spec checks (contact = index 3, finish = 4, top = 1) ----
const ST = ['fdef', 'bdef', 'cover', 'straight', 'ondrive', 'flick'], CR = ['pull', 'hook', 'cut', 'latecut', 'fcut'];
for (const s of ['fdef', 'bdef', 'cover', 'straight', 'ondrive']) { const c = res[s][3];
  ok(c.batElev > 55, `${s}: vertical bat at contact (blade ${c.batElev.toFixed(0)}° below horizontal, want >55°)`);
  ok(c.elL[2] > c.hL[2] + 0.04, `${s}: front (left) elbow high, above the top hand at contact (Δz ${(c.elL[2] - c.hL[2]).toFixed(2)})`);
  ok(c.toe[1] > c.grip[1] - 0.02, `${s}: hands ahead of the blade (handle toward bowler) at contact`); }
for (const s of ['fdef', 'cover', 'straight', 'ondrive', 'flick', 'fcut']) { const c = res[s][3]; ok(c.head[1] < c.fL[1] + 0.25, `${s}: head over/near the front knee at contact (head y ${c.head[1].toFixed(2)} vs front foot ${c.fL[1].toFixed(2)})`); }
for (const s of ['pull', 'hook']) { const c = res[s][3]; ok(Math.abs(c.batElev) < 25, `${s}: horizontal bat at contact (${c.batElev.toFixed(0)}°)`); const reachL = Math.hypot(c.hL[0] - c.shL[0], c.hL[1] - c.shL[1], c.hL[2] - c.shL[2]), reachR = Math.hypot(c.hR[0] - c.shR[0], c.hR[1] - c.shR[1], c.hR[2] - c.shR[2]); ok(reachR > 0.45 && reachL > 0.28, `${s}: arms out at the ball — bottom arm extended, front arm pulling (shoulder→hand R ${reachR.toFixed(2)} / L ${reachL.toFixed(2)} m of 0.63)`);
  ok(c.grip[1] < c.shL[1] - 0.1, `${s}: hands in front of the front shoulder (toward the bowler) at contact`);
  if (s === 'pull') ok(Math.abs(c.elL[2] - c.hL[2]) < 0.25 && Math.abs(c.elR[2] - c.hR[2]) < 0.25, `${s}: elbows level-ish with the bat (within 25 cm of hand height)`);
  if (s === 'pull') ok(c.faceN[2] < 0.05, `${s}: rolled wrists — face closed/over the ball at contact (face z ${c.faceN[2].toFixed(2)})`);
  ok(c.grip[1] < c.head[1] + 0.15, `${s}: contact in front of the body`); ok(res[s][4].grip[0] < res[s][3].grip[0] - 0.15 || res[s][4].toe[0] < -0.2, `${s}: finish wraps round to the leg side`); }
for (const s of ['cut', 'latecut', 'fcut']) { const c = res[s][3], t = res[s][1]; ok(c.elR[2] < c.elL[2] + 0.05, `${s}: back elbow below the front elbow`); ok(t.grip[2] > 1.25, `${s}: high hands at the top (${t.grip[2].toFixed(2)} m)`); ok(c.batElev > 5, `${s}: bat comes DOWN over the ball (toe below hands, ${c.batElev.toFixed(0)}°)`); ok(c.grip[2] > c.toe[2], `${s}: hands above the blade at contact`);
  ok(c.elL[2] > c.hL[2] - 0.05, `${s}: front elbow up at contact (Δz ${(c.elL[2] - c.hL[2]).toFixed(2)})`); }
for (const s of ['cover', 'straight', 'ondrive']) ok(res[s][3].elR[2] < res[s][3].hR[2] + 0.02, `${s}: back elbow down/tucked at contact`), ok(res[s][4].grip[2] > 1.35, `${s}: high finish (grip ${res[s][4].grip[2].toFixed(2)} m)`);
for (const s of ['fdef', 'bdef']) ok(Math.abs(res[s][4].grip[1] - res[s][3].grip[1]) < 0.12, `${s}: no follow-through, soft hands (grip moves ${(Math.abs(res[s][4].grip[1] - res[s][3].grip[1]) * 100).toFixed(0)} cm)`);
{ const l = res.leave[3]; ok(l.grip[2] > 1.3 && l.grip[2] < 1.65 && l.toe[2] > 1.6, `leave: hands and bat high, out of the line (grip ${l.grip[2].toFixed(2)}, toe ${l.toe[2].toFixed(2)})`); }
for (const s of ['flick']) { const c = res[s][3]; ok(c.batElev > 40, `flick: bat still vertical-ish at contact (${c.batElev.toFixed(0)}°)`); ok(c.faceN[0] < -0.3, `flick: face turned to leg by the wrists (${c.faceN[0].toFixed(2)})`); }
spec.forEach(s => console.log(s)); console.log(`${spec.length - fails}/${spec.length} pose-spec checks pass`); require('fs').writeFileSync(process.env.OUT || '/tmp/pose_probe.json', JSON.stringify(res));
