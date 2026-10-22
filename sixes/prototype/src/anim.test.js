// Bat vs sim, numerically: (1) strike point on sim contact point, (2) drawn face normal == Sim.faceDir face (<1 deg) at contact,
// (3) through the arc (last 45% of downswing + early follow-through) the face stays square to the swing plane, (4) face azimuth matches
// the actual exit direction of the ball in a real Sim.run hit (<1 deg), including timing skew.
import { Vector3 } from 'three';
import { computeFrame, contactPoint, faceNormalLocal } from './anim.js';
const C = require('../config.js'), Sim = require('../sim.js');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const shots = [['straight', 1, 0, -1, 0.85, 0.5], ['cover', 1, 0.6, -0.8, 0.85, 0.5], ['fdef', 1, 0.05, -1, 0.08, 0.5], ['bdef', -1, 0.05, -1, 0.08, 0.95], ['cut', -1, 1, 0.1, 0.85, 0.95],
  ['latecut', -1, 0.8, 0.6, 0.6, 0.85], ['pull', -1, -0.95, -0.3, 0.9, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 1.55], ['flick', 0.8, -0.92, -0.4, 0.7, 0.4], ['fcut', 0.6, 1, 0.1, 0.8, 0.55], ['pull', 1, -1, -0.15, 0.9, 0.9]]; // v18: forward cut + cramped front-foot pull
const deg = (a, b) => a.angleTo(b) * 180 / Math.PI;
for (const [want, hx, ax0, ay0, sp, bz] of shots) { const l = Math.hypot(ax0, ay0), ax = ax0 / l, ay = ay0 / l, dur = Sim.swingDur(C, sp, Sim.batKit(C)); const GR = { fdef: 'fdef', bdef: 'bdef', cut: 'cut', latecut: 'latecut', fcut: 'fcut' }[want] || null, geom0 = Sim.contactGeom(C, hx, 0, { ax, ay, speed: sp, loft: 0, gram: GR }, Sim.batKit(C), { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom0);
  for (const err of [0, -0.03, 0.03]) { // early / late: face azimuth skews exactly like the sim
    const sw = { t: 1, dur, ax, ay, speed: sp, loft: 0, gram: GR, plane: geom0.plane }, face = Sim.contactGeom(C, hx, 0, sw, Sim.batKit(C), { x: C.batX, z: bz, vx: 0, vy: 30 }, err).face, F = t => computeFrame({ C, t, tB: 0.5, hx, hz: 0, shift: 0, cross: { t: 1 + dur, z: bz }, ballZ: bz, swing: sw, contactSim: cp.sim, contactD: cp.d, face, react: null });
    const fr = F(1 + dur), strike = new Vector3(0, -cp.d, 0).applyQuaternion(fr.bat.q).add(fr.bat.H), want3 = faceNormalLocal(face);
    let sq = 0; for (const t of [1 + dur * 0.8, 1 + dur * 0.95, 1 + dur + 0.02, 1 + dur + 0.05]) { const f2 = F(t); sq = Math.max(sq, Math.abs(90 - deg(f2.faceN, fr.plane.A))); }
    ok(fr.fam === want && fr.phase === 'contact' && strike.distanceTo(fr.contactL) < 0.02 && deg(fr.faceN, want3) < 1 && sq < 1,
      `${want} [${fr.fam}/${fr.phase}] err ${err * 1000}ms: strike ${(strike.distanceTo(fr.contactL) * 100).toFixed(1)}cm, face vs sim ${deg(fr.faceN, want3).toFixed(3)}°, face-to-plane ${sq.toFixed(3)}°`); } }
// real sim hits: exit azimuth == rendered face azimuth
{ let worst = 0, n = 0; for (let s = 1; s < 60; s++) for (const [hx, ax, ay, sp] of [[1, 0, -1, 0.8], [1, 0.6, -0.8, 0.8], [-1, 1, 0.1, 0.9], [-1, -0.95, -0.3, 0.9]]) {
    const L = Math.hypot(ax, ay), a = ax / L, b = ay / L, ct = Sim.crossTick(C, s, 'quick', hx < 0 ? 'back' : 'front', hx, { ax: a, ay: b, speed: sp }) /* v22: the shot's own plane */, rel = Math.round(ct.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz) + (s % 5) - 2;
    const horizShift = (hx <= C.horizMaxHx && Math.abs(Math.atan2(a, -b) * 180 / Math.PI) >= C.horiz.minAngleDeg) ? C.horiz.reach : C.vert.reach;
    const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'hips', hx, hz: (ct.ball.x - C.batX - a * horizShift) / C.shiftMax }, { tick: rel, type: 'swing', ax: a, ay: b, speed: sp }]);
    if (!S.hit || S.debug.contact === 'EDGE') continue; const P = Sim.predict(C, s, 'quick', hx < 0 ? 'back' : 'front', hx, S.bat.swing); // v22: as app3d (predFor(hx, sw))
    const err = P.cross.tick / C.hz - (rel / C.hz + Sim.swingDur(C, sp, Sim.batKit(C))), g = Sim.contactGeom(C, hx, S.bat.shift, S.bat.swing, S.bat.kit, { x: P.cross.x, z: P.cross.z, vx: 0, vy: S.d.vy0 }, err, 'quick');
    if (S.debug.acrossLine || S.debug.contact === 'TOP EDGE' || S.debug.jam) continue; // these deliberately deflect off the drawn face
    const fn = faceNormalLocal(g.face), faz = Math.atan2(fn.z, fn.x) * 180 / Math.PI;
    const exitAz = Math.atan2(Math.sin(S.debug.faceAngDeg * Math.PI / 180), Math.cos(S.debug.faceAngDeg * Math.PI / 180)) * 180 / Math.PI;
    worst = Math.max(worst, Math.abs(((faz - exitAz + 540) % 360) - 180)); n++; }
  ok(n > 50 && worst < 1.0, `rendered face azimuth vs sim bat face at contact over ${n} real hits: worst ${worst.toFixed(2)}° (exit angle is integer-rounded in debug)`); }
process.exit(fails ? 1 : 0);
