// Handedness / conventions audit on the REAL rig (no WebGL needed). Points are reported in SIM coordinates:
// +x = off side (RHB), -y = toward bowler, z = up. Run via build.sh.
import * as THREE from 'three';
import { buildScout, applyFrame } from './scout.js';
import { computeFrame, contactPoint, rootSim } from './anim.js';
import { placeScout } from './place.js';
const C = require('../config.js'), Sim = require('../sim.js');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const toSim = v => [v.x, -v.y, v.z], f2 = a => a.map(x => x.toFixed(2)).join(',');
const sc = buildScout(), W = n => { const v = new THREE.Vector3(); sc.bones[n].getWorldPosition(v); return toSim(v); };
const batPt = (fr, y) => { const v = new THREE.Vector3(0, y, 0).applyQuaternion(fr.bat.q).add(fr.bat.H).applyQuaternion(sc.group.quaternion).add(sc.group.position); return toSim(v); };
const SH = [['cover', 1, 0.6, -0.8, 0.85, 0.5], ['straight', 1, 0, -1, 0.85, 0.5], ['fdef', 1, 0.05, -1, 0.08, 0.5], ['cut', -1, 1, 0.1, 0.85, 0.95], ['pull', -1, -0.95, -0.3, 0.9, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 1.55], ['flick', 0.8, -0.92, -0.4, 0.7, 0.4], ['bdef', -1, 0.05, -1, 0.08, 0.95]];
const r = rootSim(C, 0);
for (const [fam, hx, ax0, ay0, sp, bz] of SH) { const l = Math.hypot(ax0, ay0), ax = ax0 / l, ay = ay0 / l, dur = Sim.swingDur(C, sp); const cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz); const sw = { t: 1, dur, ax, ay, speed: sp, loft: 0 };
  const face = Sim.faceDir(C, sw, 0, cp.horiz, cp.c, cp.sweetC, bz);
  const at = t => { const fr = computeFrame({ C, t, tB: 0.5, hx, hz: 0, shift: 0, cross: { t: 1 + dur, z: bz }, ballZ: bz, swing: sw, contactSim: cp.sim, contactD: cp.d, face, react: null }); placeScout(sc, C, 0, fr.root); for (let i = 0; i < 3; i++) applyFrame(sc, fr, 1 / 60, t < 0.9 ? new THREE.Vector3(0.5, C.stumpsY, 2.1) : new THREE.Vector3(cp.sim[0], -cp.sim[1], cp.sim[2])); return fr; };
  // stance
  let fr = at(0.1); const st = { toe: batPt(fr, -0.85), hL: W('handL'), hR: W('handR'), fL: W('footL'), fR: W('footR'), head: W('head'), chest: W('chest') };
  if (fam === 'cover') {
    console.log('stance  toe', f2(st.toe), ' handL', f2(st.hL), ' handR', f2(st.hR), ' footL', f2(st.fL), ' footR', f2(st.fR), ' chest', f2(st.chest), ' root', f2([r.x, r.y, 0]));
    ok(st.fL[1] < st.fR[1] - 0.15, 'front foot = LEFT foot, nearer the bowler (smaller sim y)');
    ok(st.toe[0] > st.chest[0] + 0.2, 'bat grounded on the OFF side of the body (RHB faces off side)');
    ok(st.hL[2] > st.hR[2], 'top hand = LEFT hand (higher on the handle)');
    const hq = new THREE.Quaternion(); sc.bones.head.getWorldQuaternion(hq); const fwd = toSim(new THREE.Vector3(0, 0, 1).applyQuaternion(hq));
    ok(fwd[1] < -0.85, `head turned toward the bowler (face dir sim ${f2(fwd)})`);
  }
  // top of back-lift (swing start)
  fr = at(1.0); const top = { toe: batPt(fr, -0.85), grip: batPt(fr, 0) };
  // contact
  fr = at(1 + dur); const ct = { strike: batPt(fr, -cp.d), toe: batPt(fr, -0.85), grip: batPt(fr, 0) }; const nW = toSim(fr.faceN.clone().applyQuaternion(sc.group.quaternion));
  // finish
  fr = at(1 + dur + 0.55); const fin = { toe: batPt(fr, -0.85), grip: batPt(fr, 0) };
  console.log(`${fam.padEnd(8)} top toe ${f2(top.toe)} | contact strike ${f2(ct.strike)} sim ${f2(cp.sim)} face ${f2(nW)} | finish grip ${f2(fin.grip)} toe ${f2(fin.toe)}`);
  ok(Math.hypot(ct.strike[0] - cp.sim[0], ct.strike[1] - cp.sim[1], ct.strike[2] - cp.sim[2]) < 0.02, `${fam}: rendered strike point == sim contact point (world)`);
  const exitAz = Math.atan2(face.ang === undefined ? 0 : Math.cos(face.ang), 0); // unused
  const fAz = Math.atan2(nW[0], -nW[1]) * 180 / Math.PI, aimAz = Math.atan2(ax, -ay) * 180 / Math.PI;
  ok(Math.abs(fAz - aimAz) < 1, `${fam}: face points where the ball goes (face az ${fAz.toFixed(1)}° vs aim ${aimAz.toFixed(1)}°; +off / -leg)`);
  ok(top.toe[1] > ct.toe[1] - 0.05 || /pull|hook|cut|latecut/.test(fam), `${fam}: back-lift is BEHIND the batter (keeper side) vs contact`);
  if (!/fdef|bdef/.test(fam)) ok(fin.grip[2] > 1.2, `${fam}: finish is high (grip z ${fin.grip[2].toFixed(2)})`);
  if (/cover|straight/.test(fam)) { ok(top.toe[0] > C.batX - 0.05 && top.toe[2] > 1.3, `${fam}: back-lift toe up and toward the OFF side (slips): ${f2(top.toe)}`); ok(fin.grip[1] < r.y + 0.3 && fin.toe[1] > fin.grip[1], `${fam}: finish over the front shoulder, toe pointing back`); }
}
// ball direction in the real sim: cover drive -> off side, pull -> leg side, cut -> square off
{ const hit = (hx, ax, ay, sp) => { let az = []; for (let s = 1; s < 40; s++) { const ct = Sim.crossTick(C, s, 'quick', hx < 0 ? 'back' : 'front', hx), rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz);
    const L = Math.hypot(ax, ay), a = ax / L, b = ay / L, reach = (hx <= C.horizMaxHx && Math.abs(Math.atan2(a, -b)) * 180 / Math.PI >= C.horiz.minAngleDeg) ? C.horiz.reach : C.vert.reach;
    const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'hips', hx, hz: (ct.ball.x - C.batX - a * reach) / C.shiftMax }, { tick: rel, type: 'swing', ax: a, ay: b, speed: sp }]); if (S.hit && S.debug.contact !== 'EDGE') az.push(S.debug.exitAngleDeg); } return az.reduce((p, q) => p + q, 0) / Math.max(1, az.length); };
  const cov = hit(1, 0.6, -0.8, 0.85), pul = hit(-1, -0.95, -0.3, 0.9), cut = hit(-1, 1, 0.1, 0.85);
  ok(cov > 20 && cov < 60, `sim: cover drive goes to the off side in front (mean exit ${cov.toFixed(0)}°, +off)`); ok(pul < -50, `sim: pull goes to the leg side (mean ${pul.toFixed(0)}°)`); ok(cut > 75, `sim: cut goes square on the off side (mean ${cut.toFixed(0)}°)`); }
process.exit(fails ? 1 : 0);
