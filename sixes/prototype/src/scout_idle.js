// v24 character layer for Scout, applied around anim.js's applyFrame (anim.js untouched):
//  pre  (edits the frame before IK so the hands follow): bat twirl between balls.
//  post (bones without IK only): ear flicks on the bowler's run-up, idle ear twitches, ears perk on a boundary / flatten when out,
//        head down when out, focused squint in the stance, small breath in the chest. (Stance tap, weight rock, raise-bat celebrations live in anim.js.)
import * as THREE from 'three';
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0);
const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function idlePre(sc, fr, S, C) {
  if (!sc || !fr || !S || fr.phase !== 'stance' || S.phase !== 'runup') return fr; const t = S.tick / C.hz;
  // between balls: one flourish twirl of the bat in the fingers (≈ 3/4 turn and back) before settling for the run-up
  const u = (t - 0.05) / 0.75; if (u > 0 && u < 1) { const a = Math.sin(Math.PI * sm(u)) * 2.2; fr.bat = { ...fr.bat, q: fr.bat.q.clone().multiply(_q.setFromAxisAngle(Y, a)) }; }
  return fr; }
export function idlePost(sc, fr, S, C, dt) {
  if (!sc || !fr) return; const B = sc.bones, st = sc._idle || (sc._idle = { tw: 0, next: 2.5, side: 'L', clock: 0 }); st.clock += dt; const tt = st.clock;
  const ph = fr.phase || '', out = fr.earDroop || 0, joy = /celebration|admire/.test(ph) ? 1 : 0, t = S ? S.tick / C.hz : 0;
  st.joy = (st.joy || 0) + (joy - (st.joy || 0)) * Math.min(1, dt * 6);
  // ears: flick on the run-up (alert), idle twitch every few seconds, perk on a good shot, flatten when out
  let flick = 0; if (S && S.phase === 'runup') { const r = (C.runupS || 2.5), u = (t - r * 0.55) / 0.28; if (u > 0 && u < 1) flick = Math.sin(Math.PI * u); }
  st.tw -= dt; if (st.tw < -0.35) { st.tw = st.next; st.next = 2.5 + ((tt * 7.13) % 3); st.side = st.side === 'L' ? 'R' : 'L'; } const tw = st.tw < 0 ? Math.sin(Math.PI * -st.tw / 0.35) : 0;
  for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1;
    for (let i = 0; i < 3; i++) { const b = B[`ear${s}${i}`]; if (!b) continue;
      const x = -0.18 * flick * (i + 1) / 3 + (s === st.side ? 0.22 * tw * (i === 2 ? 1 : 0.3) : 0) - 0.12 * st.joy + out * 0.35 * (1 + i * 0.5), z = k * 0.12 * st.joy * (i === 0 ? 1 : 0.5) + (s === 'L' ? 0.1 : -0.06) * flick;
      b.quaternion.multiply(_q.setFromEuler(_e.set(x, 0, z))); } }
  // head down when out (on top of anim's slump), small breath
  if (out > 0 && B.neck) B.neck.quaternion.multiply(_q.setFromEuler(_e.set(0.45 * out, 0, 0)));
  if (B.chest && ph === 'stance') B.chest.quaternion.multiply(_q.setFromEuler(_e.set(Math.sin(tt * 1.6) * 0.012, 0, 0)));
  // focused squint once the bowler is running in
  if (sc.lids && ph === 'stance' && S && (S.phase === 'runup' || S.phase === 'flight')) { const q = S.phase === 'flight' ? 1 : sm((t - 0.8) / 0.6);
    for (const s of ['L', 'R']) { const up = sc.lids['up' + s], lo = sc.lids['lo' + s]; up.rotation.x += (-0.62 - up.rotation.x) * q; lo.rotation.x += (0.9 - lo.rotation.x) * q; } }
  B.root.updateMatrixWorld(true); }
