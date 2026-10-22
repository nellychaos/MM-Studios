// v23 arm-rig QA: drives the REAL sim with randomized gameplay inputs (12 canonical shots + noise, random swings, late flicks,
// hip twists inside the grace window, aborted/mistimed swings, leaves, post-contact follow-through into the run), builds the frame input
// exactly like app3d.liveInput, renders the rig at 60 fps through applyFrame and logs per-frame arm metrics + discontinuity flags.
// node: N=2000 OUT=shots/arms_v23/arms_after.json node /tmp/arms.qa.cjs
import * as THREE from 'three';
import { torsoFK } from './anim.js';
import { buildScout, applyFrame } from './scout.js';
import { computeFrame, contactPoint, springFrame } from './anim.js';
import { placeScout } from './place.js';
const C = require('../config.js'), Sim = require('../sim.js'), fs = require('fs');
const N = +(process.env.N || 2000), FPS = 60, TPF = C.hz / FPS, dt = 1 / FPS;
let rs = 12345; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; }, rr = (a, b) => a + (b - a) * rnd();
const SHOTS = [['fdef', 1, 0.05, -1, 0.08, 0, 'front'], ['bdef', -1, 0.05, -1, 0.08, 0, 'back'], ['cover', 1, 0.6, -0.8, 0.85, 0, 'front'], ['straight', 1, 0, -1, 0.85, 0, 'front'],
  ['ondrive', 1, -0.35, -0.94, 0.85, 0, 'front'], ['pull', -1, -0.95, -0.3, 0.9, 0, 'back'], ['hook', -1, -0.9, -0.1, 0.9, 0, 'back'], ['cut', -1, 1, 0.1, 0.85, -1, 'back'],
  ['latecut', -1, 0.8, 0.6, 0.6, -1, 'back'], ['fcut', 0.6, 1, 0.1, 0.8, 1, 'front'], ['flick', 0.8, -0.92, -0.4, 0.7, 0, 'front'], ['leave', 0.3, 0, 0, 0, 0, 'front']];
const KINDS = ['shot', 'shot', 'shot', 'random', 'flick', 'twist', 'aborted', 'leave'];
const sc = buildScout(), B = sc.bones, wp = n => new THREE.Vector3().setFromMatrixPosition(B[n].matrixWorld), wq = n => B[n].getWorldQuaternion(new THREE.Quaternion());
const runV = { t: null, p: 0, v: 0, S: null }; // mirrors app3d.runVel
function runVel(R, t, S) { if (runV.S !== S) { runV.S = S; runV.t = null; runV.v = 0; }   if (runV.t == null) { runV.t = t; runV.p = R.s; return (runV.v = R.sv); } // finite difference of the runner position (R.sv is 0 at the live end of the track)
  if (t > runV.t + 1e-6) { const v = (R.s - runV.p) / (t - runV.t); runV.v += (v - runV.v) * Math.min(1, (t - runV.t) / 0.06); runV.t = t; runV.p = R.s; } return runV.v; }
const FKE = [], CPH = {}; let SCREF = null; process.on('exit', () => { console.log('rig correction: mean', (stats.corrSum / stats.frames * 100).toFixed(2), 'cm, max', ((stats.corrMax || 0) * 100).toFixed(1), 'cm, frames >2cm', stats.corrN || 0, JSON.stringify(CPH), 'why', JSON.stringify(SCREF && SCREF.why)); if (FKE.length) console.log('FK shoulder err m', FKE.slice(0, 20).join(' ')); });
const NEARC = {}, TOPB = {}, BR = {}, HV = {}, FAST = {}; process.on('exit', () => { if (process.env.BATROT) console.log('batrot deg/frame', JSON.stringify(BR), '\nhandle m/s', JSON.stringify(HV), '\nfast', JSON.stringify(FAST)); }); process.on('exit', () => { if (process.env.TOPB) console.log(Object.entries(TOPB).sort((a, b) => b[1] - a[1]).slice(0, +process.env.TOPB).map(e => 'TOPB ' + e.join(' ')).join('\n')); }); process.on('exit', () => { if (process.env.NEAR) console.log(Object.entries(NEARC).sort((a, b) => b[1] - a[1]).slice(0, 25).map(e => e.join(' ')).join('\n')); });
const flags = { poleFlip: 0, elbowBackward: 0, elbowInward: 0, elbowOverflex: 0, forearmTwist: 0, handOffHandle: 0, handsApart: 0, batThroughBody: 0, batThroughArm: 0, armSnap: 0 }, byShot = {}, worst = {};
const stats = { frames: 0, swings: 0, maxGap: 0, maxTwist: 0, maxPoleJump: 0, maxSnap: 0 };
const segDist = (p1, q1, p2, q2) => { const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t; const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t)); };
const twistAbout = (q, axis) => { const p = new THREE.Vector3(q.x, q.y, q.z).projectOnVector(axis); const tw = new THREE.Quaternion(p.x, p.y, p.z, q.w).normalize(); let a = 2 * Math.acos(Math.min(1, Math.abs(tw.w))); return a; };
function ball(i) {
  const bowlers = Object.keys(C.bowlers), bw = bowlers[i % bowlers.length], kind = KINDS[Math.floor(rnd() * KINDS.length)], seed = 1000 + i * 7;
  const S = Sim.create(C, seed, bw); let shot = SHOTS[Math.floor(rnd() * SHOTS.length)], name = shot[0];
  let hx = shot[1] + rr(-0.15, 0.15), ax = shot[2] + rr(-0.12, 0.12), ay = shot[3] + rr(-0.12, 0.12), sp = Math.max(0.03, shot[4] + rr(-0.1, 0.1)), open = shot[5], loft = rnd() < 0.15 ? rr(0.2, 1) : 0, adj = 0;
  if (kind === 'random') { hx = rr(-1, 1); ax = rr(-1, 1); ay = rr(-1, 0.7); sp = rr(0, 1); open = rnd() < 0.3 ? (rnd() < 0.5 ? -1 : 1) : 0; name = 'random'; }
  if (kind === 'flick') adj = rr(10, 90);
  if (kind === 'leave' || name === 'leave') name = 'leave';
  hx = Math.max(-1, Math.min(1, hx)); const foot = hx >= 0 ? 'front' : 'back'; const P0 = Sim.predict(C, seed, bw, foot, hx, { ax, ay, speed: sp });
  const crossT = P0.cross ? P0.cross.tick : S.releaseTick + 150, dur = Sim.swingDur(C, sp, S.bat.kit);
  let swingTick = Math.round(crossT - dur * C.hz + rr(-12, 12)); if (kind === 'aborted') swingTick += Math.round(rr(-1, 1) < 0 ? -rr(40, 90) : rr(25, 60));
  const hipTick = S.releaseTick - Math.round(rr(10, 60)), hz = Math.max(-1, Math.min(1, ((P0.cross ? P0.cross.x : 0) - C.batX - ax * (hx < 0.25 ? C.horiz.reach : C.vert.reach)) / C.shiftMax + rr(-0.15, 0.15)));
  const ev = [{ tick: hipTick, type: 'hips', hx, hz, open: kind === 'twist' ? 0 : open }];
  if (name === 'leave') ev.push({ tick: Math.round(crossT - rr(40, 110)), type: 'leave' }); else ev.push({ tick: swingTick, type: 'swing', ax, ay, speed: sp, loft, adj, late: adj ? rnd() : undefined });
  if (kind === 'twist') ev.push({ tick: swingTick + Math.round(rr(2, 25)), type: 'hips', hx, hz, open: rnd() < 0.5 ? -1 : 1 });
  if (kind === 'random' && rnd() < 0.4) ev.push({ tick: hipTick + Math.round(rr(5, 40)), type: 'hips', hx: rr(-1, 1), hz: rr(-1, 1), open: 0 });
  ev.sort((a, b) => a.tick - b.tick); let k = 0, ranCall = false; const pc = {};
  const predFor = (hx, sw) => { const q = Math.round(hx * 10) / 10, lh = !!(sw && Sim.legHoriz(C, q, sw)), key = q + (lh ? 'L' : ''); return pc[key] || (pc[key] = Sim.predict(C, seed, bw, q >= 0 ? 'front' : 'back', q, lh ? sw : undefined)); };
  sc.first = true; const sst = { reset: true }; let prev = null, doneTick = null, hz2 = C.hz; const fam0 = {}; let tag = kind + ':' + name; stats.swings++;
  while (S.tick < 30 * C.hz) {
    while (k < ev.length && ev[k].tick <= S.tick) Sim.input(S, ev[k++]);
    if (S.hit && !ranCall && S.phase === 'hit') { Sim.input(S, { type: 'run', call: 'go' }); ranCall = true; }
    if (S.phase !== 'done' || doneTick == null) Sim.step(S); if (S.phase === 'done' && doneTick == null) doneTick = S.tick;
    const postT = doneTick != null ? (S.tick - doneTick) / C.hz : 0; if (doneTick != null) S.tick++; if (postT > 1.6) break;
    if (S.tick % TPF) continue; if (S.tick < S.releaseTick - 0.8 * C.hz) continue;
    // ---- liveInput mirror ----
    const sw = S.bat.swing, bhx = S.bat.hx, P = predFor(bhx, sw);
    const errC = sw && P.cross ? P.cross.tick / hz2 - (sw.tick / hz2 + Sim.swingDur(C, sw.speed, S.bat.kit)) : 0;
    const geom = sw && P.cross ? Sim.contactGeom(C, bhx, S.bat.shift, sw, S.bat.kit, { x: P.cross.x, z: P.cross.z, vx: 0, vy: S.d.vy0 }, errC, S.d.bowler) : null;
    const cpt = sw ? contactPoint(C, Sim.planeDist(C, bhx), bhx, S.bat.shift, sw.ax, sw.ay, P.cross ? P.cross.z : 0.5, geom) : null;
    let react = null; const hasRun = S.hit && S.run && S.run.track && S.run.track.length && S.run.s.start != null;
    const simTick = Math.min(S.tick, doneTick ?? S.tick);
    if (hasRun) { const R = Sim.runnerAt(S, S.tick); const rv = runVel(R, S.tick / hz2, S); react = { type: 'run', t: (S.tick - S.run.s.start) / hz2, sim: { p: R.s, v: rv, state: R.sState, L: R.L, home: R.end && Math.abs(rv) < 0.2 } }; }
    else if (sw && !S.hit && !S.bat.leave && S.ball.y > C.stumpsY - 0.25 && !(S.result && S.result.out)) react = { type: 'beaten', t: (S.tick - Math.round((C.stumpsY - 0.25 - 0) )) * 0 + Math.max(0, (S.tick - (S._beat ?? (S._beat = S.tick))) / hz2) };
    else if (doneTick != null && S.result) { const r = S.result, tr = postT; react = { type: r.out ? 'out' : r.runs === 6 ? 'six' : (S.hit && r.runs > 0) ? 'run' : 'none', t: tr }; if (react.type === 'none') react = null; }
    const inp = { buzz: 0, C, t: S.tick / hz2, tB: S.releaseTick / hz2, hx: bhx, hz: S.bat.hz, shift: S.bat.shift, cross: P.cross ? { t: P.cross.tick / hz2, z: P.cross.z } : null,
      swing: sw ? { t: sw.tick / hz2, dur: Sim.swingDur(C, sw.speed, S.bat.kit), ax: sw.ax, ay: sw.ay, speed: sw.speed, loft: sw.loft, gram: sw.gram, open: sw.open, plane: geom && geom.plane } : null,
      leave: S.bat.leave ? { t: S.bat.leave.tick / hz2 } : null, open: S.bat.open, contactSim: cpt && cpt.sim, contactD: cpt && cpt.d, react, ballZ: P.cross ? P.cross.z : 0.4, face: geom ? geom.face : null };
    if (process.env.RDBG && i === +process.env.RDBG && react) console.log('RDBG', inp.t.toFixed(3), JSON.stringify(react));
    const fr = process.env.NOSPRING ? computeFrame(inp) : springFrame(sst, computeFrame(inp), dt); placeScout(sc, C, inp.shift, fr.root); applyFrame(sc, fr, dt, new THREE.Vector3(S.ball.x, -S.ball.y, S.ball.z)); stats.frames++;
    if (sw && fr.fam && fr.fam !== 'stance') tag = kind + ':' + fr.fam; else if (S.bat.leave) tag = kind + ':leave';
    // ---- metrics ----
    const toW = v => v.clone().applyQuaternion(sc.group.quaternion).add(sc.group.position); const bq = fr.bat.q, bH = fr.bat.H;
    sc.bat.updateMatrixWorld(true); const gpt = y => new THREE.Vector3(0, y, 0).applyMatrix4(sc.bat.matrixWorld); // the DRAWN bat
    const cur = { t: inp.t, phase: fr.phase, bH: fr.bat.H.clone(), sbH: sc.bat.position.clone() };
    const f = (key, v, info) => { flags[key]++; TOPB[key + ' ' + i + ' ' + tag] = (TOPB[key + ' ' + i + ' ' + tag] || 0) + 1; const ph = (fr.phase || '').split(' ')[0].split(':')[0]; (stats.ph = stats.ph || {})[key + '|' + ph] = ((stats.ph || {})[key + '|' + ph] || 0) + 1; const ex = (stats.ex = stats.ex || {}), ek = key + '|' + ph; (ex[ek] = ex[ek] || new Set()).add(i); (byShot[tag] = byShot[tag] || {})[key] = ((byShot[tag] || {})[key] || 0) + 1; if (!worst[key] || v > worst[key].v) worst[key] = { v: +v.toFixed(3), tag, ball: i, t: +inp.t.toFixed(3), phase: fr.phase, info }; };
    if (process.env.NEAR) for (const [s, y] of [['L', 0.06], ['R', -0.06]]) { const A = wp('upperArm' + s), gpt0 = toW(new THREE.Vector3(0, y, 0).applyQuaternion(fr.bat.q).add(fr.bat.H)), dd = A.distanceTo(gpt0); if (dd < +(process.env.NEAR) && !(s === 'L' && (fr.releaseL || 0) > 0.5)) { const k = s + ' ' + tag + ' ' + (fr.phase || '').split(' ')[0]; NEARC[k] = (NEARC[k] || 0) + 1; } }
    for (const s of ['L', 'R']) { const sh = wp('upperArm' + s), el = wp('lowerArm' + s), ha = wp('hand' + s); const u = ha.clone().sub(sh), ul = u.length(); u.normalize();
      const off = el.clone().sub(sh); const w = off.clone().sub(u.clone().multiplyScalar(off.dot(u))); const wl = w.length(); w.normalize();
      const a1 = el.clone().sub(sh).normalize(), a2 = ha.clone().sub(el).normalize(), flex = Math.acos(Math.max(-1, Math.min(1, a1.dot(a2)))) * 180 / Math.PI; // 0 = straight
      cur['flex' + s] = flex; cur['w' + s] = wl > 0.01 ? w : null;
      // backward bend: forearm direction in the upper-arm bone frame must lean to the bone's +Z (front) when flexed
      const qU = wq('upperArm' + s), a2l = a2.clone().applyQuaternion(qU.clone().invert()); if (flex > 12 && a2l.z < -0.1) f('elbowBackward', -a2l.z, s);
      if (flex > 152) f('elbowOverflex', flex, s);
      { const ch = wp('chest'), med = ch.clone().sub(sh); med.sub(u.clone().multiplyScalar(med.dot(u))); if (flex > 20 && wl > 0.01 && med.length() > 0.02 && w.dot(med.normalize()) > 0.8) { f('elbowInward', w.dot(med), s); if (process.env.DBG) console.log('INW', inp.t.toFixed(3), s, w.dot(med).toFixed(2)); } } // anatomical: elbow pointing into the torso
      const qL = wq('lowerArm' + s), qH = wq('hand' + s), rel = qL.clone().invert().multiply(qH); const tw = twistAbout(rel, new THREE.Vector3(0, 1, 0)) * 180 / Math.PI; stats.maxTwist = Math.max(stats.maxTwist, tw); if (tw > 120) f('forearmTwist', tw, s);
      const tgt = gpt(s === 'L' ? 0.06 : -0.06); const gap = ha.distanceTo(tgt); const releasing = (fr.releaseR || 0) > 0.01 && s === 'R'; if (!releasing && !(fr.run && fr.run.state)) { stats.maxGap = Math.max(stats.maxGap, gap); if (gap > 0.025) { f('handOffHandle', gap, s); if (process.env.CAUSE) { const g = sc.arm[s].dbg; console.log('CAUSE handOff', s, fr.phase.split(' ')[0], i, inp.t.toFixed(3), 'gap', gap.toFixed(3), 'near', JSON.stringify((sc['nearD' + s]||[]).map(x=>+x.toFixed(2))), 'd0', sc.arm[s].d0.toFixed(2), 'raise', sc.arm[s].raise.toFixed(2), 'd', g.d.toFixed(2), 'dU', g.dU.toFixed(0), 'pin', (fr.pin ?? 1).toFixed(2)); } } }
      if (prev && prev['w' + s] && cur['w' + s] && flex > 15 && prev['flex' + s] > 15) { const j = Math.acos(Math.max(-1, Math.min(1, prev['w' + s].dot(cur['w' + s])))) * 180 / Math.PI; stats.maxPoleJump = Math.max(stats.maxPoleJump, j); if (j > 30) { f('poleFlip', j, s); if (process.env.CAUSE) { const g = sc.arm[s].dbg; console.log('CAUSE poleFlip', s, fr.phase.split(' ')[0], i, inp.t.toFixed(3), 'rel', (fr.releaseR||0).toFixed(2), (fr.releaseL||0).toFixed(2), 'dT', g.dT.toFixed(3), 'dBat', prev ? fr.bat.H.distanceTo(prev.bH).toFixed(3) : '-', 'dDrawn', prev ? sc.bat.position.distanceTo(prev.sbH).toFixed(3) : '-', 'pin', (fr.pin ?? 1).toFixed(2), 'dU', g.dU.toFixed(0), 'dW', g.dW.toFixed(0), 'd', g.d.toFixed(2), 'dA', g.A.toFixed(3), 'tw', (sc.arm[s].twDeg||0).toFixed(0)); } } }
      if (prev && prev['qU' + s]) { const j = qU.angleTo(prev['qU' + s]) * 180 / Math.PI, j2 = qL.angleTo(prev['qL' + s]) * 180 / Math.PI, jm = Math.max(j, j2); stats.maxSnap = Math.max(stats.maxSnap, jm); cur['snap' + s] = [j, j2]; if (jm > 45) { f('armSnap', jm, s); if (process.env.CAUSE) { const g = sc.arm[s].dbg; console.log('CAUSE armSnap', s, fr.phase.split(' ')[0], i, inp.t.toFixed(3), 'dT', g.dT.toFixed(3), 'dBat', prev ? fr.bat.H.distanceTo(prev.bH).toFixed(3) : '-', 'dDrawn', prev ? sc.bat.position.distanceTo(prev.sbH).toFixed(3) : '-', 'pin', (fr.pin ?? 1).toFixed(2), 'dU', g.dU.toFixed(0), 'dW', g.dW.toFixed(0), 'd', g.d.toFixed(2), 'dA', g.A.toFixed(3), 'jU', j.toFixed(0), 'jL', j2.toFixed(0), 'tw', (sc.arm[s].twDeg||0).toFixed(0)); } } }
      cur['qU' + s] = qU; cur['qL' + s] = qL; }
    if ((fr.releaseR || 0) < 0.01 && !(fr.run && fr.run.state)) { const hd = wp('handL').distanceTo(wp('handR')); if (hd > 0.2) f('handsApart', hd); }
    // bat through body (torso capsule) / through the upper arms (blade only, away from the grip)
    const b0 = gpt(-0.25), b1 = gpt(-0.84), hip = wp('spine'), nk = wp('neck'); const dB = segDist(b0, b1, hip, nk); if (dB < 0.13 * 1.4 * 0.75) { f('batThroughBody', 0.137 - dB); if (process.env.CAUSE) { const T = torsoFK(fr.pose), M = sc.group.matrixWorld; console.log('FKB', 'pin', (fr.pin ?? 1).toFixed(2), 'fkd', segDist(b0, b1, T.sp.clone().applyMatrix4(M), T.nk.clone().applyMatrix4(M)).toFixed(3), 'spErr', T.sp.clone().applyMatrix4(M).distanceTo(hip).toFixed(3), 'nkErr', T.nk.clone().applyMatrix4(M).distanceTo(nk).toFixed(3)); } console.log('CAUSE body', fr.phase, i, inp.t.toFixed(3), tag, 'dB', dB.toFixed(3), 'relL', (fr.releaseL||0).toFixed(2), 'H', fr.bat.H.toArray().map(x => x.toFixed(2)).join(','), 'b0', b0.toArray().map(x => x.toFixed(2)).join(','), 'b1', b1.toArray().map(x => x.toFixed(2)).join(','), 'hip', hip.toArray().map(x => x.toFixed(2)).join(','), 'nk', nk.toArray().map(x => x.toFixed(2)).join(',')); }
    for (const s of ['L', 'R']) { const dA = segDist(b0, b1, wp('upperArm' + s), wp('lowerArm' + s)); if (dA < 0.03) { f('batThroughArm', 0.03 - dA, s); if (process.env.CAUSE) console.log('CAUSE arm', s, fr.phase, i, inp.t.toFixed(3), tag, 'dA', dA.toFixed(3), 'flex', cur['flex' + s].toFixed(0), 'H', fr.bat.H.toArray().map(x => x.toFixed(2)).join(',')); } }
    if (process.env.DBG && +process.env.DBG === i) console.log(inp.t.toFixed(3), fr.phase, fr.fam, 'hx', inp.hx.toFixed(2), 'sw', inp.swing && [inp.swing.ax.toFixed(2), inp.swing.ay.toFixed(2), inp.swing.gram, inp.swing.plane].join(','), 'cL', fr.contactL && fr.contactL.toArray().map(x => x.toFixed(2)).join(','), 'shift', inp.shift.toFixed(2), 'reachL', sc.arm.L.reach.toFixed(2), 'gapL', sc.arm.L.gap.toFixed(3), 'reachR', sc.arm.R.reach.toFixed(2), 'gapR', sc.arm.R.gap.toFixed(3), 'flexL', cur.flexL.toFixed(0), 'flexR', cur.flexR.toFixed(0), 'snapL', (cur.snapL || []).map(x => x.toFixed(0)).join('/'), 'snapR', (cur.snapR || []).map(x => x.toFixed(0)).join('/'), 'mkL', (sc.arm.L.medK||0).toFixed(2), 'mkR', (sc.arm.R.medK||0).toFixed(2), 'swL', sc.arm.L.swingDeg.toFixed(0), 'twL', sc.arm.L.twDeg.toFixed(0), 'swR', sc.arm.R.swingDeg.toFixed(0), 'twR', sc.arm.R.twDeg.toFixed(0), 'H', fr.bat.H.toArray().map(x => x.toFixed(2)).join(','));
    cur.bq = fr.bat.q.clone(); if (process.env.BATROT && prev && prev.bq && /downswing|contact/.test(fr.phase || '')) { const r = Math.round(fr.bat.q.angleTo(prev.bq) * 180 / Math.PI / 5) * 5; BR[r] = (BR[r] || 0) + 1; const hv = Math.round(fr.bat.H.distanceTo(prev.bH) * 60); HV[hv] = (HV[hv] || 0) + 1; if (hv >= 10 || r >= 40) { const k = tag.split(':')[1] + ' ' + (fr.phase || '').split(' ')[0]; FAST[k] = (FAST[k] || 0) + 1; } }
    { const gc = sc.gov && sc.gov.corr ? sc.gov.corr.length() * (fr.pin ?? 1) : 0; stats.corrSum = (stats.corrSum || 0) + gc; stats.corrMax = Math.max(stats.corrMax || 0, gc); if (gc > 0.02) { stats.corrN = (stats.corrN || 0) + 1; const k = (fr.phase || '').split(' ')[0]; CPH[k] = (CPH[k] || 0) + 1; }
      if (process.env.FKCHK && stats.frames % 997 === 0) { const T = torsoFK(fr.pose), inv = sc.group.matrixWorld.clone().invert(); const a = wp('upperArmL').applyMatrix4(inv); FKE.push(+a.distanceTo(T.shL).toFixed(3)); } }
    SCREF = sc; prev = cur;
  }
}
const t0 = Date.now(); for (let i = 0; i < N; i++) ball(i);
const total = Object.values(flags).reduce((a, b) => a + b, 0);
const out = { N, frames: stats.frames, flags, total, stats, worst, byShot, ms: Date.now() - t0 }; fs.writeFileSync(process.env.OUT || '/tmp/arms.json', JSON.stringify(out, null, 1));
console.log(`arms QA: ${N} balls, ${stats.frames} frames @60fps, ${total} flagged frames`, JSON.stringify(flags)); console.log('max gap', stats.maxGap.toFixed(3), 'max wrist twist', stats.maxTwist.toFixed(0), 'max pole jump', stats.maxPoleJump.toFixed(0), 'max arm snap', stats.maxSnap.toFixed(0));
const top = Object.entries(byShot).map(([k, v]) => [k, Object.values(v).reduce((a, b) => a + b, 0), v]).sort((a, b) => b[1] - a[1]).slice(0, 12); top.forEach(x => console.log('  ', x[0].padEnd(20), x[1], JSON.stringify(x[2])));
if (process.env.PH) for (const k in stats.ex) if (stats.ph[k] > 60) console.log('  ex', k, [...stats.ex[k]].slice(0, 6).join(' '));
if (process.env.PH) console.log(Object.entries(stats.ph || {}).sort((a, b) => b[1] - a[1]).slice(0, 30).map(x => x.join(' ')).join('\n'));
for (const k in worst) console.log('  worst', k, JSON.stringify(worst[k]));
if (process.env.STRICT && total) process.exitCode = 1;
