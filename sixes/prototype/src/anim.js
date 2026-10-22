// Batting animation logic: pose library + bat kinematics driven by sim state. Pure (no scene), testable in node.
// Scout-local frame (Y up): +X = toward bowler, +Z = off side (direction a RH batter's chest faces in the stance), -Z = leg side.
import { Vector3, Quaternion, Matrix4, Euler } from 'three';
const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const BODY_S = 1.4;                                   // rig scale: chest ~1.1 m, shoulder ~1.25 m, so sim contact heights land on the right body parts
export const ROOT_OFF = { x: -0.42, y: -0.62 };            // Scout root relative to (batX + shift, stumpsY) in sim metres
export const GRIP_TO_SWEET = 0.58;                           // grip-mid to sweet spot along the blade
const S = BODY_S, R = (x, y, z) => V(x * S, y * S, z * S);   // rig-unit point -> metres (Scout-local)
export const rootSim = (C, shift) => ({ x: C.batX + shift + ROOT_OFF.x, y: C.stumpsY + ROOT_OFF.y });
export const simToLocal = (C, shift, x, y, z) => { const r = rootSim(C, shift); return V(-(y - r.y), z, x - r.x); };
export const dirToLocal = (ax, ay) => V(-ay, 0, ax).normalize();
export function batQuat(D, N, keepN = false) { // D: handle->toe, N: face normal. keepN: face exact (contact, from sim) else blade axis exact (keys). bat local +Y = toe->handle, +Z = face
  let y, z; if (keepN) { z = N.clone().normalize(); const y0 = D.clone().negate(); y = y0.sub(z.clone().multiplyScalar(y0.dot(z))).normalize(); }
  else { y = D.clone().negate().normalize(); z = N.clone().sub(y.clone().multiplyScalar(N.dot(y))).normalize(); }
  const x = new Vector3().crossVectors(y, z); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); }
export const simDirToLocal = (vx, vy, vz) => V(-vy, vz, vx);
export function faceNormalLocal(face) { const ce = Math.cos(face.faceElev); return simDirToLocal(ce * Math.cos(face.ang), ce * Math.sin(face.ang), Math.sin(face.faceElev)).normalize(); }
export function batPoint(H, q, alongY) { return V(0, alongY, 0).applyQuaternion(q).add(H); } // point on bat axis (grip origin)

export function classify(C, hx, ax, ay, speed, contactZ, gram, plane) {
  if (gram) return gram; // v16 grammar (sim) wins: defence / back cut / late cut / forward cut (v18: fcut has its own pose)
  const aimDeg = Math.atan2(ax, -ay) * 180 / Math.PI; // + = off side, 0 = straight back
  if (plane === 'cramped') return aimDeg < 0 ? 'pull' : 'cut'; // v18: front-foot cross-bat attempt — play the attempted shot (it top-edges in the sim)
  const horiz = hx <= C.horizMaxHx && Math.abs(aimDeg) >= C.horiz.minAngleDeg + Math.max(0, hx) * C.horizHxPenaltyDeg;
  if (horiz) return aimDeg < 0 ? (contactZ > 1.4 ? 'hook' : 'pull') : (aimDeg > 112 ? 'latecut' : 'cut');
  if (speed < 0.15) return hx >= 0 ? 'fdef' : 'bdef';
  if (hx < 0) return 'bpunch';
  if (aimDeg < -45) return 'flick'; if (aimDeg > 22) return 'cover'; if (aimDeg < -10) return 'ondrive'; return 'straight';
}
export function isHoriz(C, hx, ax, ay) { const d = Math.abs(Math.atan2(ax, -ay) * 180 / Math.PI); return hx <= C.horizMaxHx && d >= C.horiz.minAngleDeg + Math.max(0, hx) * C.horizHxPenaltyDeg; }
// Where bat meets ball, from sim rules: plane = Sim plane for hx, x = bat line + aim*reach, z = ball height at the plane.
// d = distance from grip along the blade where the ball strikes (sim's along-zone coordinate c vs sweet), so off-sweet hits show on the blade.
export function contactPoint(C, planeDist, hx, shift, ax, ay, ballZ, geom) { // v18: pass Sim.contactGeom(...) so plane/zone/face are the sim's exactly
  const horiz = geom ? geom.horiz : isHoriz(C, hx, ax, ay), Z = geom ? geom.Z : horiz ? C.horiz : C.vert[hx >= 0 ? 'front' : 'back'], l = Math.hypot(ax, ay) || 1;
  const z = clamp(ballZ, Z.lo + 0.05, Z.hi), c = (z - Z.lo) / (Z.hi - Z.lo), sc = (Z.sweet - Z.lo) / (Z.hi - Z.lo);
  const d = clamp(horiz ? GRIP_TO_SWEET - (c - sc) * 0.35 : GRIP_TO_SWEET - (z - Z.sweet) * 0.45, 0.3, 0.8);
  return { sim: geom ? geom.sim : [C.batX + shift + ax * (horiz ? C.horiz.reach : C.vert.reach), C.stumpsY - planeDist, z], d, horiz, c, sweetC: sc, plane: geom ? geom.plane : horiz ? 'horizontal' : 'vertical' }; } // ax*reach exactly as sim.tryContact
export const FAMILY_LABEL = { fdef: 'forward defence', bdef: 'back defence', bpunch: 'back-foot punch', straight: 'straight drive', cover: 'cover drive', ondrive: 'on drive', flick: 'flick off the pads',
  cut: 'back cut', latecut: 'late cut', fcut: 'forward cut', pull: 'pull', hook: 'hook', leave: 'leave' };
const HORIZ = { pull: 1, hook: 1, cut: 1, latecut: 1, fcut: 1 };
// v22 elbow pole vectors (Scout-local: +X bowler, +Y up, +Z off) per shot at contact; L = front/top-hand elbow, R = back/bottom-hand elbow.
// Straight-bat shots: front elbow high and pointing at the bowler/cover (top-hand control), back elbow down and tucked (bottom hand only supports).
// Cuts: front elbow up and out toward point so the bat comes down over the ball. Pull/hook: arms extend at the ball, back elbow drives through.
export const POLE_STANCE = { L: [0.6, 0.7, 0.3], R: [-0.5, -0.6, 0.4] };
export const POLES = { fdef: { L: [0.55, 1.0, 0.0], R: [-0.25, -0.95, 0.25] }, bdef: { L: [0.15, 1.0, 0.1], R: [-0.25, -0.95, 0.3] }, straight: { L: [0.6, 1.0, 0.0], R: [-0.25, -0.95, 0.25] },
  cover: { L: [0.55, 1.0, 0.25], R: [-0.25, -0.95, 0.3] }, ondrive: { L: [0.6, 1.0, -0.15], R: [-0.25, -0.95, 0.2] }, flick: { L: [0.6, 0.9, -0.2], R: [-0.2, -0.9, 0.3] }, bpunch: { L: [0.5, 1.0, 0.1], R: [-0.25, -0.95, 0.3] },
  cut: { L: [0.25, 0.9, 0.55], R: [-0.15, -0.5, 0.8] }, latecut: { L: [0.1, 0.9, 0.5], R: [-0.25, -0.5, 0.8] }, fcut: { L: [0.35, 0.9, 0.5], R: [-0.2, -0.9, 0.4] },
  pull: { L: [0.3, -0.6, -0.5], R: [-0.6, -0.3, 0.6] }, hook: { L: [0.3, -0.4, -0.6], R: [-0.6, -0.1, 0.6] }, leave: { L: [0.3, 0.2, 0.9], R: [-0.3, 0.1, 0.9] } };
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

// ---------- body pose library (hip pos/rot, spine/chest rot, feet [x,y,z,yaw], heel lift) ----------
// angles: rot X = bend forward (toward +Z chest), rot Z negative = lean toward bowler (+X), rot Y positive = open chest toward bowler
const P = (o) => Object.assign({ hip: [0, 0.40, 0], hipR: [0, 0, 0], spine: [0.14, 0, 0], chest: [0.06, 0, 0], fL: [0.17, 0.05, 0.02, 0.25], fR: [-0.17, 0.05, 0.0, 0], heelR: 0, heelL: 0 }, o);
// Leg reach (hip joint to ankle) is 0.44 rig units; hip y ~0.40 in stance = soft knees; front-foot drives sink to ~0.34 (front-knee flex).
export const POSES = {
  stance:  P({}),
  trigger: P({ hip: [-0.04, 0.395, 0.04], fR: [-0.22, 0.05, 0.08, 0.05], spine: [0.16, 0, -0.02] }),  // small back-and-across trigger
  // front foot: stride to the pitch (foot placed beside the contact point in contactPose), head over front knee, back heel up
  fdef:    P({ hip: [0.16, 0.35, 0.06], hipR: [0, 0.12, -0.1], spine: [0.46, 0.05, -0.14], chest: [0.12, 0.08, -0.06], fL: [0.48, 0.05, 0.12, 0.7], fR: [-0.2, 0.05, 0.0, 0.1], heelR: 0.06 }),
  straight:P({ hip: [0.2, 0.35, 0.05], hipR: [0, 0.22, -0.1], spine: [0.42, 0.1, -0.14], chest: [0.1, 0.12, -0.06], fL: [0.5, 0.05, 0.1, 0.85], fR: [-0.2, 0.05, 0.0, 0.15], heelR: 0.08 }),
  cover:   P({ hip: [0.19, 0.35, 0.1], hipR: [0, 0.08, -0.1], spine: [0.46, 0.0, -0.14], chest: [0.12, 0.04, -0.06], fL: [0.48, 0.05, 0.22, 0.65], fR: [-0.2, 0.05, 0.0, 0.1], heelR: 0.08 }),
  ondrive: P({ hip: [0.19, 0.355, 0.0], hipR: [0, 0.3, -0.1], spine: [0.4, 0.1, -0.12], chest: [0.08, 0.1, -0.05], fL: [0.48, 0.05, -0.02, 1.05], fR: [-0.2, 0.05, 0.0, 0.25], heelR: 0.08 }),
  flick:   P({ hip: [0.17, 0.355, 0.0], hipR: [0, 0.5, -0.1], spine: [0.34, 0.2, -0.12], chest: [0.06, 0.2, 0], fL: [0.44, 0.05, -0.02, 1.15], fR: [-0.2, 0.05, 0.0, 0.3], heelR: 0.08 }),
  // back foot: back and across, front foot drawn back alongside; tall through the hips; dead bat under the eyes
  /* v23: back defence stands TALL (up on the toes, chest upright) so the front elbow can sit above the top hand with the hands truly on the handle */
  bdef:    P({ hip: [-0.16, 0.45, 0.1], hipR: [0, 0.08, 0.04], spine: [0.14, 0, -0.1], chest: [0.08, 0.05, 0], fL: [0.04, 0.05, 0.08, 0.45], fR: [-0.3, 0.05, 0.16, 0.1], heelL: 0.03 }),
  bpunch:  P({ hip: [-0.14, 0.42, 0.12], hipR: [0, 0.18, 0], spine: [0.22, 0.05, -0.06], chest: [0.06, 0.12, 0], fL: [0.05, 0.05, 0.08, 0.55], fR: [-0.3, 0.05, 0.18, 0.1], heelR: 0.03 }),
  // cut: back foot across to the off side, weight onto it, rise on the toes, bend at the waist toward point, arms extend
  cut:     P({ hip: [-0.12, 0.42, 0.2], hipR: [0, -0.2, 0.0], spine: [0.3, -0.15, 0.04], chest: [0.08, -0.1, 0], fL: [0.08, 0.05, 0.02, 0.35], fR: [-0.24, 0.05, 0.3, -0.3], heelR: 0.05, heelL: 0.04 }),
  // forward cut (D held): front foot steps toward the line of a wide ball (forward + across to off), weight onto the front knee,
  // hands extend away from the body, head over the front knee — the 'stepping into it' cut Nelson described
  fcut:    P({ hip: [0.1, 0.35, 0.2], hipR: [0, -0.12, -0.2], spine: [0.46, -0.12, -0.34], chest: [0.1, -0.1, -0.04], fL: [0.42, 0.05, 0.34, 0.2], fR: [-0.2, 0.05, 0.02, 0.05], heelR: 0.08 }),
  latecut: P({ hip: [-0.16, 0.39, 0.18], hipR: [0, -0.45, 0.05], spine: [0.4, -0.3, 0.05], chest: [0.12, -0.15, 0], fL: [0.02, 0.05, 0.0, 0.2], fR: [-0.28, 0.05, 0.28, -0.55], heelR: 0.04 }),
  // pull: back foot back & across, chest opens fully to the bowler, up on the back toes, front foot swings back to leg side
  pull:    P({ hip: [-0.3, 0.42, 0.02], hipR: [0, 0.8, 0.0], spine: [0.06, 0.25, 0.0], chest: [0.02, 0.35, 0], fL: [-0.1, 0.05, -0.16, 1.0], fR: [-0.38, 0.05, 0.08, 0.55], /* v22: deeper back-and-across so the ball is met at arm's length in front */ heelR: 0.05, heelL: 0.04 }),
  // hook: ball at/above shoulder - weight further back, lean away (spine back + to leg side), chin up, front foot nearly off the ground
  hook:    P({ hip: [-0.22, 0.43, -0.02], hipR: [0, 1.35, 0.18], spine: [-0.14, 0.32, 0.2], chest: [-0.12, 0.4, 0.08], fL: [-0.04, 0.09, -0.26, 1.45], fR: [-0.32, 0.05, 0.08, 1.0], heelR: 0.07, heelL: 0.06 }),
  leave:   P({ hip: [0.05, 0.40, 0.02], spine: [0.12, 0, -0.05], fL: [0.3, 0.05, 0.05, 0.5] }),
};
const DRIVE_FIN = { hip: [0.06, 0.04, 0], hipR: [0, 0.28, 0], spine: [-0.12, 0.05, 0], chest: [-0.18, 0.28, 0], fR: [0.08, 0, 0, 0.6], heelR: 0.1 };
const FINISH_EXTRA = { // added on top of contact pose during follow-through (weight carries through, back foot pivots onto the toe)
  straight: DRIVE_FIN, cover: { ...DRIVE_FIN, hipR: [0, 0.2, 0] }, ondrive: { ...DRIVE_FIN, hipR: [0, 0.3, 0], chest: [-0.06, 0.3, 0] },
  flick: { hipR: [0, 0.35, 0], chest: [0, 0.3, 0], fR: [0.05, 0, 0, 0.5], heelR: 0.08 },
  pull: { hipR: [0, 0.45, 0], spine: [-0.08, 0.05, 0], chest: [-0.1, 0.4, 0], fR: [0, 0, -0.04, 0.7], fL: [-0.06, 0, -0.06, 0.2], heelR: 0.05 },
  hook: { hipR: [0, 0.75, 0], chest: [0, 0.6, 0], fR: [0, 0, -0.04, 0.8], fL: [-0.06, -0.04, -0.04, 0.2] },
  cut: { chest: [0.0, 0.35, 0], hipR: [0, 0.2, 0], heelR: 0.03 }, fcut: { chest: [0.0, 0.3, 0], hipR: [0, 0.15, 0], heelR: 0.1 }, latecut: { chest: [0, 0.1, 0] }, bpunch: { chest: [0, 0.15, 0], heelR: 0.04 }, fdef: {}, bdef: {}, leave: {} };
function addPose(a, ex) { const o = JSON.parse(JSON.stringify(a)); for (const k in ex) o[k] = Array.isArray(o[k]) ? o[k].map((v, i) => v + ex[k][i]) : o[k] + ex[k]; return o; }
export function lerpPose(a, b, t) { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], t)) : lerp(a[k], b[k], t); return o; }
const FRONT = { fcut: [0.12, 0.34], fdef: [0.06, 0.13], straight: [0.06, 0.15], cover: [0.04, 0.14], ondrive: [0.08, 0.16], flick: [0.12, 0.17] }; // front foot: [behind ball, inside line] -> pad next to bat
function contactPose(fam, hx, contactL) { // adapt keyed pose to where the ball is: front foot strides to the pitch, beside the bat
  const p = JSON.parse(JSON.stringify(POSES[fam] || POSES.straight)), cx = contactL.x / S, cz = contactL.z / S, f = FRONT[fam];
  if (f) { const w = clamp(0.5 + hx * 0.5, 0.35, 1); p.fL[0] = clamp(cx - f[0], 0.18, 0.56); p.fL[2] = clamp(cz - f[1], -0.12, 0.3); p.hip[0] = p.fL[0] - 0.22 * w - 0.02; /* v22: weight further onto the front leg so head + front shoulder sit over the front knee */ p.hip[2] = lerp(p.hip[2], cz * 0.3, 0.5);
    p.hip[1] -= 0.04 * Math.max(0, (p.fL[0] - 0.3)); }
  return p; }

// ---------- bat keys ----------
const BAT_STANCE = () => { const H = R(-0.04, 0.6, 0.27), toe = V(-0.12 * S, 0.02, 0.42); return { H, q: batQuat(toe.clone().sub(H), V(1, 0, 0)) }; };
const BAT_BACKLIFT = (k) => { k = k === true ? 0 : k === false ? 1 : clamp(k, 0, 1.25); // v19: backlift height follows intent (0 = block, 1 = full drive, >1 = pull/hook/loft)
  const H = R(lerp(-0.04, -0.1, Math.min(1, k)), lerp(0.86, 0.96, k), lerp(0.24, 0.26, Math.min(1, k))), D = V(lerp(-0.35, -0.45, Math.min(1, k)), lerp(0.35, 0.75, k), lerp(0.6, 0.55, Math.min(1, k))); return { H, q: batQuat(D, V(0.2, 0.3, 1)) }; }; // toward 2nd slip
export function backliftK(swing, fam) { if (!swing) return 0.7; const big = fam === 'pull' || fam === 'hook' ? 0.2 : 0; return clamp((swing.speed - 0.1) / 0.75, 0, 1) + big + (swing.loft > 0 ? 0.15 : 0); }
const rollQ = (q, a) => q.clone().multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), a));
export function contactBat(fam, aimL, contactL, loft, d = GRIP_TO_SWEET, faceN = null, bodyRef = null) {
  const tilt = { fdef: -0.4, bdef: -0.35, bpunch: -0.12, straight: -0.08, cover: -0.1, ondrive: -0.08, flick: -0.1, cut: -0.3, latecut: -0.25, fcut: -0.28, pull: -0.35, hook: 0.0 }[fam] ?? 0;
  const N = faceN ? faceN.clone() : aimL.clone().add(V(0, loft ? 0.15 : tilt, 0)).normalize(); let D;
  if (HORIZ[fam]) {
    const drop = { pull: 0.08, hook: 0.02, cut: 0.6, latecut: 0.85, fcut: 0.5 }[fam];
    // pull/hook: toe toward the aim lateral (leg side) so the bat spans across the chest and stays visible from front-on;
    // cut/latecut: toe toward the keeper side of the off direction (existing cross product).
    // v22: pull/hook blade axis = the exact horizontal line perpendicular to the (sim) face.
    // The old toe-to-leg D was ~parallel to the face normal, so orthogonalising left a blade tilted 30-50° (toe up / toe down) instead of the
    // flat, rolled-wrist bat of a real pull/hook. Rotating D about N leaves the face (and the strike point) exactly where the sim has them.
    if ((fam === 'pull' || fam === 'hook') && bodyRef) { // v23: blade = the horizontal swing radius from the body to the ball, square to the (sim) face:
      // D is the projection of (body -> contact) onto the face plane with the vertical squashed, so the hands stay at the body (in reach)
      // whatever the face skew, and the bat stays near flat. Any D ⟂ N keeps the face (and strike point) exactly the sim's.
      const Nn = (faceN ? faceN.clone() : aimL.clone().add(V(0, tilt, 0))).normalize(), r = contactL.clone().sub(bodyRef); r.y -= drop * r.length();
      D = r.sub(Nn.clone().multiplyScalar(r.dot(Nn))); if (D.lengthSq() < 1e-6) D = new Vector3().crossVectors(Nn, V(0, 1, 0)); D.normalize(); }
    else    if (fam === 'pull' || fam === 'hook') { const Nn = (faceN ? faceN.clone() : aimL.clone().add(V(0, tilt, 0))).normalize(); D = new Vector3().crossVectors(Nn, V(0, 1, 0)); if (D.lengthSq() < 1e-6) D = V(1, 0, 0); D.normalize(); if (D.x < 0) D.negate(); /* v22: contact now in front of the body -> toe points out toward the bowler, hands nearer the body (radius of the horizontal swing) */ D.add(V(0, -drop, 0)).normalize(); }
    else { const side = aimL.z < 0 ? 1 : -1, cr = new Vector3().crossVectors(aimL, V(0, 1, 0)).multiplyScalar(side); D = cr.add(V(0, -drop, 0)).normalize(); }
  }
  else { const lean = { fdef: 0.55, bdef: 0.45, bpunch: 0.3, straight: 0.28, cover: 0.28, ondrive: 0.25, flick: 0.12 }[fam] * (loft ? 0.3 : 1); D = V(0, -1, 0).addScaledVector(aimL, -lean).normalize(); }
  const q = batQuat(D, N, true); D = V(0, -1, 0).applyQuaternion(q); const H = contactL.clone().addScaledVector(D, -d); return { H, q, D, N, d, bodyRef: (fam === 'pull' || fam === 'hook') ? bodyRef : null }; // D = actual blade axis after orthogonalising to the exact face
}
// follow-through keys: [grip (rig units), bat dir handle->toe, face normal, wrist roll about the bat axis]
const FIN = { // grip in rig units (×BODY_S → metres). y≤1.18 so arms can reach; D strongly up so the toe finishes high over the front shoulder
  straight: [[0.18, 1.12, 0.12], [-0.55, 0.75, -0.35], 0.55], cover: [[0.28, 1.10, 0.22], [-0.5, 0.78, -0.15], 0.6], ondrive: [[0.26, 1.10, 0.0], [-0.45, 0.78, -0.35], 0.6],
  flick: [[0.22, 1.02, -0.18], [-0.25, 0.65, -0.7], 1.1], pull: [[0.12, 1.18, -0.18], [-0.15, 0.95, -0.2], 1.0], hook: [[0.0, 1.18, -0.18], [-0.35, 0.85, -0.15], 1.15],
  cut: [[0.18, 1.05, 0.14], [-0.5, 0.55, -0.55], 1.1], fcut: [[0.3, 1.0, 0.24], [-0.45, 0.5, -0.5], 1.0], latecut: [[0.0, 0.8, 0.28], [-0.6, -0.65, 0.3], 0.4], bpunch: [[0.18, 1.02, 0.18], [-0.3, 0.78, -0.1], 0.5] };
function finishBat(fam, cb, loft) {
  const k = FIN[fam];
  if (!k) return { H: cb.H.clone().add(V(-0.04, 0.01, -0.01)), q: cb.q.clone() }; // defence: dead bat, hands give back a few cm
  const H = R(...k[0]), D = V(...k[1]).normalize(); if (loft) { H.y += 0.15 * S; D.y += 0.4; D.normalize(); }
  return { H, q: rollQ(batQuat(D, V(0.1, 0.4, 1)), k[2]) };
}
const BAT_LEAVE = () => ({ H: R(-0.08, 1.1, 0.06), q: batQuat(V(-0.35, 0.9, 0.15), V(0.5, 0, 0.8)) }); // v22: hands just above the head, bat high behind it (not arms locked straight up)
const BAT_GROUND = () => ({ H: R(0.3, 0.42, 0.12), q: batQuat(V(0.85, -0.5, 0.05), V(0, 1, 0)) }); // bat slid along the turf ahead, toe grounded over the line
const BAT_MID = () => ({ H: R(0.02, 1.0, 0.34), q: batQuat(V(-0.2, 0.75, 0.6), V(-1, 0, 0)) });
const BAT_CARRY = () => ({ H: R(-0.3, 0.74, 0.1), q: batQuat(V(-0.35, -0.7, 0.6), V(-1, 0, 0)) }); // v23: carried in the bottom hand at the side, blade angled ahead (was across the chest: blade through the leaning torso)
const BAT_RAISE = () => ({ H: R(0.05, 1.4, 0.08), q: batQuat(V(0, 1, 0.15), V(1, 0, 0)) });
const BAT_DROOP = () => ({ H: R(0.08, 0.55, 0.28), q: batQuat(V(0.05, -1, 0.15), V(1, 0, 0)) });
// Reference bat at the TOP of the swing per shot (grip rig units, blade dir handle->toe, face normal): drives/defence from a high
// back-lift toward 2nd slip with the face open to point; cut from high over the off stump; pull/hook from high with the face toward mid-wicket.
const TOP = { straight: [[-0.1, 1.0, 0.24], [-0.45, 0.75, 0.55], [0.2, 0.3, 1]], cover: [[-0.1, 1.0, 0.26], [-0.45, 0.75, 0.6], [0.25, 0.3, 1]], ondrive: [[-0.1, 1.0, 0.22], [-0.45, 0.75, 0.5], [0.1, 0.3, 1]],
  flick: [[-0.08, 0.95, 0.2], [-0.42, 0.7, 0.45], [0.1, 0.3, 1]], fdef: [[-0.02, 0.86, 0.14], [-0.35, 0.35, 0.5], [0.2, 0.3, 1]], bdef: [[-0.04, 0.9, 0.14], [-0.35, 0.4, 0.45], [0.2, 0.3, 1]],
  bpunch: [[-0.1, 0.98, 0.24], [-0.45, 0.72, 0.55], [0.2, 0.3, 1]], cut: [[-0.02, 1.12, 0.22], [-0.45, 0.85, 0.25], [0.5, 0.2, 0.8]], latecut: [[-0.04, 1.08, 0.2], [-0.4, 0.85, 0.3], [0.3, 0.2, 0.9]], fcut: [[0.0, 1.1, 0.24], [-0.42, 0.85, 0.3], [0.5, 0.2, 0.8]],
  pull: [[-0.02, 1.1, 0.02], [-0.6, 0.75, 0.15], [0.6, 0.1, -0.6]], hook: [[0.0, 1.18, 0.0], [-0.6, 0.78, 0.1], [0.6, 0.1, -0.6]] };
const topBat = fam => { const k = TOP[fam]; return k ? { H: R(...k[0]), q: batQuat(V(...k[1]), V(...k[2])) } : BAT_BACKLIFT(false); };
// Swing arc: the bat rotates about axis A = D x N through a pivot up the handle line (lead shoulder-ish), so the strike point moves along +N;
// the face therefore stays square to the swing plane through contact.
export const WRIST_LAG = { straight: 0.32, cover: 0.32, ondrive: 0.3, flick: 0.4, bpunch: 0.22, cut: 0.38, latecut: 0.3, fcut: 0.34, pull: 0.36, hook: 0.36 }; // rad, peak blade trail behind the hands
export const SWING_SHAPE = { pull: [1.1, 0.4], hook: [1.1, 0.4], cut: [1.12, 0.4], latecut: [1.12, 0.42], fcut: [1.12, 0.42] };
export const ARC = { straight: [0.95, 0.6], cover: [0.95, 0.6], ondrive: [0.95, 0.65], flick: [0.9, 0.8], fdef: [0.3, 0.04], bdef: [0.3, 0.04], bpunch: [0.7, 0.4], cut: [0.4, 0.7], latecut: [0.5, 0.35], fcut: [0.45, 0.6], pull: [0.85, 0.9], hook: [0.9, 0.85] };
export function arcFrame(cb) { const D = V(0, -1, 0).applyQuaternion(cb.q), N = V(0, 0, 1).applyQuaternion(cb.q), A = new Vector3().crossVectors(D, N).normalize(); let pivot = cb.H.clone().addScaledVector(D, -0.42);
  if (cb.bodyRef) { const k = clamp(cb.bodyRef.clone().sub(cb.H).dot(D), -0.6, 0); pivot = cb.H.clone().addScaledVector(D, k); } // v23 pull/hook: swing about the body (the radius), so the hands stay in reach through the arc
  return { A, pivot, D, N, r: cb.H.distanceTo(pivot) + cb.d }; }
function arcBat(cb, af, phi) { const rq = new Quaternion().setFromAxisAngle(af.A, phi); return { H: cb.H.clone().sub(af.pivot).applyQuaternion(rq).add(af.pivot), q: rq.multiply(cb.q) }; }
function twistBat(b, aimL, k) { // face preview: twist about the blade axis toward the aim (horizontal azimuth), limited
  const Y = V(0, 1, 0).applyQuaternion(b.q), N = V(0, 0, 1).applyQuaternion(b.q), a = aimL.clone().sub(Y.clone().multiplyScalar(aimL.dot(Y))); if (a.lengthSq() < 1e-6) return b;
  a.normalize(); const n = N.clone().sub(Y.clone().multiplyScalar(N.dot(Y))).normalize(); let ang = Math.atan2(new Vector3().crossVectors(n, a).dot(Y), n.dot(a)); ang = clamp(ang, -0.5, 0.5) * k;
  return { H: b.H, q: new Quaternion().setFromAxisAngle(Y, ang).multiply(b.q) }; }
function bez(a, c, b, t) { return a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * (1 - t) * t).addScaledVector(b, t * t); }
function blendBat(a, b, t, ctrl) { return { H: ctrl ? bez(a.H, ctrl, b.H, t) : a.H.clone().lerp(b.H, t), q: a.q.clone().slerp(b.q, t) }; }

// ---------- main: compute pose + bat for a moment of the delivery ----------
// inp: { C, t, tB (ball release s), cross: {t, z}, swing: {t, dur, ax, ay, speed, loft} | null, hx, hz, contactSim: [x,y,z], react: {type, t} | null }
// v23 bat-driven keyframes: the animated bat is projected out of the body BEFORE time smoothing, using a light FK of the rig's
// torso (same bone offsets as scout.js). Hands stay within reach, never jam into a shoulder, the blade never passes the torso.
// Weight 0 at contact (exact physics bat), so the Gaussian time kernel blends the correction in smoothly; the rig's own
// governor (scout.js) is then a near-idle safety net.
export const KEYC = { reach: 0.92, nearR: 0.27, bodyR: 0.23, iters: 4 };
const _m4 = () => new Matrix4();
export function torsoFK(pose) { const S = new Matrix4().makeScale(BODY_S, BODY_S, BODY_S);
  const R = (e, x, y, z) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(e[0], e[1], e[2], 'YXZ')), new Vector3(1, 1, 1));
  const hips = S.clone().multiply(R(pose.hipR, ...pose.hip)), spine = hips.clone().multiply(R(pose.spine, 0, 0.14, 0)), chest = spine.clone().multiply(R(pose.chest, 0, 0.18, 0));
  const P = (m, x, y, z) => new Vector3(x, y, z).applyMatrix4(m);
  return { sp: P(spine, 0, 0, 0), nk: P(chest, 0, 0.16, 0), shL: P(chest, 0.155, 0.09, 0), shR: P(chest, -0.155, 0.09, 0), front: new Vector3(0, 0, 1).transformDirection(chest) }; }
function segClosestA(p1, q1, p2, q2) { const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let sN = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * sN + f) / e; if (t < 0) { t = 0; sN = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; sN = clamp((b - c) / a, 0, 1); }
  return [p1.clone().addScaledVector(d1, sN), p2.clone().addScaledVector(d2, t)]; }
function constrainFrame(fr, inp, wOv, bodyOnly) { if (!fr || !fr.bat || !fr.pose) return fr; const sw = inp && inp.swing, tc = sw ? sw.t + sw.dur : null;
  const wgt = wOv != null ? wOv : tc == null ? 1 : smooth(Math.abs(inp.t - tc) / 0.06); if (wgt <= 1e-4) return fr;
  const T = torsoFK(fr.pose), Lw = (0.23 + 0.22) * BODY_S * KEYC.reach, rMin = KEYC.nearR * BODY_S, q = fr.bat.q, H = fr.bat.H.clone();
  const gp = (y) => new Vector3(0, y, 0).applyQuaternion(q).add(H), held = s => !((s === 'R' && (fr.releaseR || 0) > 0.5) || (s === 'L' && (fr.releaseL || 0) > 0.5));
  for (let it = 0; it < KEYC.iters; it++) {
    if (!bodyOnly) for (const [s, y, A] of [['L', 0.06, T.shL], ['R', -0.06, T.shR]]) { if (!held(s)) continue; const dv = gp(y).sub(A), d = dv.length();
      if (d > Lw) H.addScaledVector(dv.normalize(), -(d - Lw)); else if (d < rMin) H.addScaledVector(dv.addScaledVector(T.front, 0.1).normalize(), rMin - d); }
    const [c1, c2] = segClosestA(gp(-0.25), gp(-0.84), T.sp, T.nk), sep = c1.clone().sub(c2), dd = sep.length();
    if (dd < KEYC.bodyR) { if (dd < 0.03) sep.addScaledVector(T.front, 0.03 - dd); H.addScaledVector(sep.normalize(), KEYC.bodyR - dd); } }
  const out = { ...fr, bat: { H: fr.bat.H.clone().lerp(H, wgt), q: fr.bat.q } }; out.keyCorr = H.distanceTo(fr.bat.H) * wgt; return out; }
function computeFrameRaw(inp) { return constrainFrame(computeFrameRaw0(inp), inp); }
function computeFrameRaw0(inp) {
  const { C, t, tB, swing, hx } = inp; const out = { fam: 'stance', phase: 'stance', releaseR: 0 };
  const aim = swing ? dirToLocal(swing.ax, swing.ay) : V(1, 0, 0.2).normalize();
  const contactL = inp.contactSim ? simToLocal(C, inp.shiftAtSwing ?? inp.shift, inp.contactSim[0], inp.contactSim[1], inp.contactSim[2]) : V(0.6, 0.5, 0.42);
  const fam = swing ? classify(C, hx, swing.ax, swing.ay, swing.speed, inp.ballZ ?? (inp.contactSim ? inp.contactSim[2] : 0.4), swing.gram, swing.plane) : 'leave';
  out.fam = fam; const DEF = fam === 'fdef' || fam === 'bdef';
  // pre-delivery: stance -> trigger -> backlift; live hips preview the stride (forward press / back-and-across) as the trigger fires
  const trig = smooth((t - (tB - 0.35)) / 0.25), lift = smooth((t - (tB - 0.2)) / 0.32), w = lerp(0.35, 1, trig);
  const fw = Math.max(0, hx) * w, bw = Math.max(0, -hx) * w, hzv = inp.hz || 0;
  let pose = lerpPose(POSES.stance, POSES.trigger, trig * 0.8);
  pose = addPose(pose, { hip: [0.07 * fw - 0.06 * bw, -0.025 * fw + 0.01 * bw, 0.05 * hzv + 0.04 * bw], spine: [0.06 * fw, 0, -0.08 * fw], fL: [0.12 * fw, 0, 0, 0.1 * fw], fR: [-0.08 * bw, 0, 0.07 * bw, 0], heelR: 0.02 * fw });
  // pre-delivery routine, timed as fractions of the bowler's run-up (tB = release time, run-up starts at t=0) so it syncs for
  // every bowler: two taps of the bat on the crease, then a small initial lift (toe toward the slips) as the bowler nears the
  // crease, then trigger + main back-lift around release. Pure function of (t, tB): deterministic.
  const u = tB > 0.3 ? t / tB : 1, tapP = (u - 0.08) / 0.3, tap = tapP > 0 && tapP < 1 ? Math.pow(Math.sin(Math.PI * ((tapP * 2) % 1)), 2) * 0.05 : 0;
  const initLift = smooth((u - 0.5) / 0.22) * 0.32; out.routine = tapP > 0 && tapP < 1 ? 'tap' : initLift > 0.01 && lift < 0.05 ? 'initial lift' : null;
  let bat = blendBat(BAT_STANCE(), BAT_BACKLIFT(backliftK(swing, fam)), Math.max(lift, initLift));
  // v19 natural stance: slow breathing + weight rock before the trigger (pure function of t, so deterministic and replayable)
  if (t < tB - 0.2) { const k = 1 - trig, br = Math.sin(2 * Math.PI * t / 2.6), sway = Math.sin(2 * Math.PI * t / 3.9 + 0.7); pose = addPose(pose, { hip: [0.006 * sway * k, 0.004 * br * k, 0.004 * sway * k], spine: [0.012 * br * k, 0, 0.01 * sway * k], chest: [0.008 * br * k, 0, 0] }); }
  if (tap > 0) bat = { H: bat.H.clone().add(V(0.01, tap, 0)), q: bat.q.clone() };
  // label: keep 'initial lift' while the early raise dominates; only say trigger/backlift once the real lift window is moving
  out.phase = t < tB - 0.35 ? (out.routine || 'stance') : (lift < 0.12 && initLift > 0.05 ? 'initial lift' : lift < 1 ? 'trigger/backlift' : 'backlift');
  if (swing) {
    const faceN = inp.face ? faceNormalLocal(inp.face) : null; out.simFaceN = faceN;
    const cp = contactPose(fam, hx, contactL), cb = contactBat(fam, aim, contactL, swing.loft > 0, inp.contactD ?? GRIP_TO_SWEET, faceN, V(cp.hip[0] * S, 1.12, cp.hip[2] * S)); out.contactBat = cb;
    const af = arcFrame(cb), [th, thf] = ARC[fam] || [0.9, 0.6]; out.plane = af;
    const p = (t - swing.t) / swing.dur;
    if (p < 0) { const k = smooth((t - (swing.t - 0.25)) / 0.25); if (k > 0) bat = twistBat(bat, aim, 0.6 * k); } // late in back-lift the face turns toward the chosen aim
    if (p >= 0) {
      const top = bat, pre = pose;
      if (p < 0.9995) {
        // defence: decelerate into a soft-hands contact (zero bat speed at the ball); attacking shots accelerate through it
        const pc = clamp(p, 0, 1), ex = SWING_SHAPE[fam] ? SWING_SHAPE[fam][0] : 1.35, e = DEF ? smooth(p) : Math.pow(pc, ex) * smooth(pc / 0.12) + Math.pow(pc, ex + 0.9) * (1 - smooth(pc / 0.12)), ea = SWING_SHAPE[fam] ? SWING_SHAPE[fam][1] : 0.55; /* v23: pull/cut families use a flatter speed curve and give the arc more of the swing (realistic peak handle speed / blade rate; contact time and bat unchanged) */ /* v21: softer first 12% (no jag off the top of the backlift) */
        if (e < ea) { const u = e / ea, tb = topBat(fam), start = arcBat(cb, af, -th); const ctrl = tb.H; // v20: piecewise slerp top → reference top → arc start (the old nested slerp could pass near-antipodal and flip the blade, e.g. hook)
          const q1 = u < 0.5 ? top.q.clone().slerp(tb.q, u * 2) : tb.q.clone().slerp(start.q, (u - 0.5) * 2); /* v23: constant-rate segments (smooth() per half tripled the peak blade rate mid-segment) */
          bat = { H: bez(top.H, ctrl, start.H, u), q: q1 }; out.phase = 'downswing'; }
        else { bat = arcBat(cb, af, -th * (1 - (e - ea) / (1 - ea))); out.phase = 'downswing (arc, face square to plane)'; }
        // v21 wrist lag: hands lead, the blade trails (wrists cocked) about the swing axis through the grip, then whips square into contact
        // (lag -> 0 with zero slope at e = 1, so the contact bat is still exactly the physics bat)
        if (!DEF) { const L = (WRIST_LAG[fam] ?? 0.3) * smooth(e / 0.35) * Math.pow(1 - smooth((e - 0.45) / 0.55), 1); if (L > 1e-4) { const rq = new Quaternion().setFromAxisAngle(af.A, -L); bat = { H: bat.H, q: rq.multiply(bat.q) }; out.wristLag = L; } }
        pose = lerpPose(pre, cp, DEF ? smooth(p) : smooth(p / 0.8));
        // feet: lift and plant the moving foot early (front foot lands before the bat arrives)
        const s = smooth(p / 0.55), arc = Math.sin(Math.PI * s) * 0.06; pose.fL = pre.fL.map((v, i) => lerp(v, cp.fL[i], s)); pose.fR = pre.fR.map((v, i) => lerp(v, cp.fR[i], smooth(p / 0.5)));
        if (cp.fL[0] - pre.fL[0] > 0.05 || Math.abs(cp.fL[2] - pre.fL[2]) > 0.08) pose.fL[1] += arc; else pose.fR[1] += Math.sin(Math.PI * smooth(p / 0.5)) * 0.04;
        out.stride = s; }
      else { const fq = clamp((t - swing.t - swing.dur) / 0.55, 0, 1); const fb = finishBat(fam, cb, swing.loft > 0);
        // v19: punches and check drives stop the bat short (checked finish, hands out toward the target); full drives go all the way
        const checked = fam === 'bpunch' || (/straight|cover|ondrive/.test(fam) && swing.speed < 0.55 && !(swing.loft > 0)), ck = checked ? 0.42 : 1; out.checked = checked;
        // v20: the follow-through arc leaves contact at the downswing's own angular speed (no stall at the ball), then decays to the finish
        const w0 = DEF ? 0 : th * 1.7 / (1 - 0.55) / Math.max(0.05, swing.dur), tau = t - swing.t - swing.dur, A = thf * ck, kk = A > 1e-3 ? clamp(w0 / A, 2, 40) : 10;
        const arcB = arcBat(cb, af, DEF ? A * smooth(Math.min(1, fq / 0.25)) : A * (1 - Math.exp(-kk * Math.max(0, tau)))); bat = blendBat(arcB, fb, ck * smooth((fq - 0.12) / 0.88));
        if (DEF) { const g = smooth(fq / 0.18); bat = { H: bat.H.clone().add(V(-0.05 * g, -0.015 * g, 0)), q: new Quaternion().setFromAxisAngle(V(0, 0, 1), 0.09 * g).multiply(bat.q) }; out.softHands = g; } // soft hands: give back + face angles down
        pose = lerpPose(cp, addPose(cp, FINISH_EXTRA[fam] || {}), ck * (1 - (1 - fq) * (1 - fq))); out.phase = fq < 0.02 ? 'contact' : 'follow-through';
        if ((/straight|cover|ondrive/.test(fam) && (swing.loft > 0 || swing.speed > 0.8)) || fam === 'hook') out.releaseR = smooth((fq - 0.5) / 0.35); }
    }
  } else if (inp.aimPreview) { bat = twistBat(bat, dirToLocal(inp.aimPreview[0], inp.aimPreview[1]), 0.5 * lift);
  }
  const lv0 = inp.leave ? Math.min(inp.leave.t, inp.cross ? inp.cross.t - 0.38 : 1e9) : inp.cross ? inp.cross.t - 0.38 : 1e9; // explicit leave: hands up straight away
  if (!swing && inp.cross && t > lv0) { const e = smooth((t - lv0) / (inp.leave ? 0.16 : 0.22)); bat = blendBat(bat, BAT_LEAVE(), e); pose = lerpPose(pose, POSES.leave, e); out.phase = 'leave'; }
  // v16 late hip twist: A/D after release rotates hips/chest (open<0 rock back & open toward point; open>0 lean into the stride), no step
  // v26 footwork: A/D shuffle steps (feet lift as the body slides across the crease; trailing foot then lead foot)
  if (inp.hzVel && pose && pose.fL && pose.fR && !swing) { const k = clamp(Math.abs(inp.hzVel) / 2.5, 0, 1), ph = Math.sin(t * 2 * Math.PI * 3.2); pose = { ...pose, fR: [pose.fR[0], pose.fR[1] + 0.045 * k * Math.max(0.3, ph), pose.fR[2], pose.fR[3]], fL: [pose.fL[0], pose.fL[1] + 0.035 * k * Math.max(0.3, -ph), pose.fL[2], pose.fL[3]] }; }
  // v26: the hips turn as soon as the footwork commits (open = A, closed = D), before or during the delivery; a late twist still blends through the downswing
  if (inp.open && pose && pose.hipR && pose.chest) { const o = inp.open * (swing ? smooth((t - swing.t + 0.08) / Math.max(0.1, swing.dur * 0.7)) : 1); /* v19: twist blends in through the downswing */ pose = { ...pose, hipR: [pose.hipR[0], pose.hipR[1] + 0.22 * o, pose.hipR[2]], chest: [pose.chest[0] + 0.08 * o, pose.chest[1] + 0.16 * Math.abs(o), pose.chest[2]], hip: pose.hip ? [pose.hip[0] + 0.06 * o, pose.hip[1], pose.hip[2]] : pose.hip }; }
  // reactions
  out.root = { dx: 0, dy: 0, dz: 0, yaw: 0 }; out.earDroop = 0;
  if (inp.react) { const r = inp.react, tr = r.t;
    if (r.type === 'run' && r.sim) { // v18: sim-driven running — position, speed and state come from Sim.runnerAt (same integrator as the run-out decision)
      const R = r.sim, p = R.p, v = R.v, sp = Math.abs(v), dir = v < -0.3 ? -1 : v > 0.3 ? 1 : (p > (R.L || 17.56) / 2 ? 1 : -1), st = R.state;
      const e = smooth(tr / 0.25); out.root.dx = p - 0.6 * (1 - smooth(p / 2)); out.root.yaw = Math.PI / 2 * clamp(v / 1.2, -1, 1) * e; /* v23: yaw follows the run velocity continuously (was a ±90° snap at the start and at every turn) */ out.root.dz = 0;
      const cyc = Math.abs(p) / 3.0 * Math.PI * 2, amp = Math.min(1, sp / 6), swg = Math.sin(cyc) * 0.3 * amp, lift = 0.12 * amp;
      const lean = st === 'accel' ? 0.42 : st === 'brake' ? 0.05 : st === 'turn' ? 0.2 : 0.3; // drive out low, sit back to plant
      let rp = P({ hip: [0, 0.41 + Math.abs(Math.sin(cyc)) * 0.03 * amp - (st === 'brake' ? 0.04 : 0), 0.05], spine: [lean, 0, 0], fL: [0.1 + swg * 0.6, 0.05 + Math.max(0, Math.sin(cyc)) * lift, swg, 0], fR: [-0.1 - swg * 0.6, 0.05 + Math.max(0, -Math.sin(cyc)) * lift, -swg, 0] });
      if (st === 'brake' || st === 'turn') rp = P({ hip: [-0.05, 0.36, 0.04], spine: [0.45, 0, 0], chest: [0.15, 0, 0], fL: [0.42, 0.05, 0.05, 0.1], fR: [-0.25, 0.05, -0.05, 0], heelR: 0.06 }); // lunge: front foot planted, bat stretched to the line
      if (st === 'dive') { const k = 1; rp = lerpPose(rp, P({ hip: [0.2, 0.18, 0.0], spine: [1.25, 0, 0], chest: [0.25, 0, 0], fL: [-0.35, 0.12, 0.05, 0], fR: [-0.45, 0.2, -0.05, 0] }), k); out.root.dx += 0.6 * k; }
      pose = lerpPose(pose, rp, e);
      const grounded = st === 'brake' || st === 'turn' || st === 'dive' || R.home; const eb = smooth(tr / 0.6); /* v23: bat carry transition over 0.6 s (was 0.25 s: hands ripped through 6 m/s) */ bat = blendBat(blendBat(bat, BAT_MID(), smooth(Math.min(1, eb * 2))), grounded ? BAT_GROUND() : BAT_CARRY(), smooth(Math.max(0, eb * 2 - 1))); /* v23: finish -> bat held up in front -> carry (never swept through the torso) */ /* v23: bring the bat down IN FRONT of the chest (was a straight line through the front shoulder) */ out.phase = 'running:' + st; out.run = { p, v, state: st, grounded }; out.releaseL = grounded ? 0 : smooth(Math.max(0, eb * 2 - 1)) * (1 - smooth((st === 'brake' ? 1 : 0))); out.armSwing = -swg;
    } else if (r.type === 'run') { const e = smooth(tr / 0.35); out.root.yaw = Math.PI / 2 * e; const dist = Math.max(0, tr - 0.25) * 4.2 - Math.max(0, tr - 2.2) * 4.2; out.root.dx = dist; // run toward bowler's end
      const cyc = Math.max(0, tr - 0.2) * 9, sw = Math.sin(cyc) * 0.28 * e; pose = lerpPose(pose, P({ hip: [0, 0.41 + Math.abs(Math.sin(cyc)) * 0.03, 0.05], spine: [0.3, 0, 0], fL: [0.1, 0.05 + Math.max(0, Math.sin(cyc)) * 0.12, sw, 0], fR: [-0.1, 0.05 + Math.max(0, -Math.sin(cyc)) * 0.12, -sw, 0] }), e); bat = blendBat(blendBat(bat, BAT_MID(), smooth(Math.min(1, e * 2))), BAT_CARRY(), smooth(Math.max(0, e * 2 - 1))); out.phase = 'running'; }
    if (r.type === 'six') { const q = clamp((tr - 0.1) / 0.75, 0, 1); out.root.dy = Math.sin(Math.PI * q) * 0.55; out.root.yaw = 2 * Math.PI * smooth(q); const e = smooth(tr / 0.2);
      pose = lerpPose(pose, P({ hip: [0, 0.43, 0], spine: [-0.1, 0, 0], fL: [0.12, 0.05 + Math.sin(Math.PI * q) * 0.08, 0, 0], fR: [-0.12, 0.05 + Math.sin(Math.PI * q) * 0.08, 0, 0] }), e); bat = blendBat(bat, BAT_RAISE(), e); out.phase = 'six celebration'; }
    if (r.type === 'out') { const e = smooth(tr / 0.6); pose = lerpPose(pose, P({ hip: [0, 0.39, 0], spine: [0.55, 0, 0], chest: [0.25, 0, 0], fL: [0.12, 0.05, 0, 0.1], fR: [-0.12, 0.05, 0, -0.1] }), e); bat = blendBat(bat, BAT_DROOP(), e); out.earDroop = e; out.phase = 'out'; }
  }
  // v19 head discipline: eyes level and locked on the ball from the trigger through contact; released in the follow-through / reactions
  out.headStill = swing ? (/downswing|contact/.test(out.phase) ? 1 : out.phase === 'follow-through' ? 0.6 : 0.8) : (t > tB - 0.35 ? 0.85 : 0.3);
  if (inp.react && inp.react.type === 'admire') { const e = smooth(inp.react.t / 0.3); pose = addPose(pose, { spine: [-0.06 * e, 0, 0], chest: [-0.04 * e, 0, 0], heelR: 0.02 * e }); out.phase = 'admire'; out.headStill = 0.9; } // hold the finish, stand tall, watch it go
  if (inp.react && inp.react.type === 'beaten') { const e = smooth(inp.react.t / 0.25), b = Math.sin(Math.PI * clamp(inp.react.t / 0.9, 0, 1));
    pose = addPose(pose, { spine: [0.1 * e, -0.08 * e, 0.04 * e], chest: [0.08 * e, -0.1 * e, 0], hip: [0, -0.01 * e, 0] }); bat = blendBat(bat, { H: bat.H.clone().add(V(-0.06, -0.04 * b, 0.03)), q: bat.q }, e); out.phase = 'beaten (play and miss)'; out.headStill = 0.2; }
  if (inp.buzz > 0) { const w = Math.sin((inp.t || t) * 2 * Math.PI * 38) * 0.05 * inp.buzz; bat = { H: bat.H, q: bat.q.clone().multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), w)) }; out.buzz = inp.buzz; } // edge: the blade rings in the hands
  { // v22 elbow poles: blend stance -> shot pole through the downswing (full by 70%), hold through contact, relax half-way in the follow-through
    const pk = POLES[fam] || POLE_STANCE; let wv = 0; if (swing) { const pp = (t - swing.t) / swing.dur; wv = pp < 1 ? smooth(pp / 0.7) : 1 - 0.5 * smooth((t - swing.t - swing.dur - 0.15) / 0.4); }
    else if (/leave/.test(out.phase)) wv = smooth((t - lv0) / 0.2);
    if (inp.react) wv *= 1 - smooth(inp.react.t / 0.3); out.poleL = lerp3(POLE_STANCE.L, pk.L, wv); out.poleR = lerp3(POLE_STANCE.R, pk.R, wv);
    // v23 carry pole: running with the bat held low at the side, the arm hangs along the old (down) pole -> projection degenerate -> flips.
    // Running elbows point BACK and slightly out instead (well clear of the hanging-arm axis).
    if (inp.react && inp.react.type === 'run') { const k = smooth(inp.react.t / 0.3); out.poleL = lerp3(out.poleL, [0.35, 0.1, -0.93], k); out.poleR = lerp3(out.poleR, [-0.35, 0.1, -0.93], k); } }
  out.faceN = V(0, 0, 1).applyQuaternion(bat.q); out.pose = pose; out.bat = bat; out.contactL = contactL; out.aimL = aim; return out;
}

// ---------- v20 smoothing: zero-lag, contact-pinned, frame-rate independent ----------
// computeFrame is a pure function of (inputs, t), so we can low-pass the bat + body in TIME by evaluating the raw keyframed solve at a
// few neighbouring instants (Gaussian kernel, σ = SMOOTH_S) — no state, no frame-rate dependence, identical on replay. Key snaps and
// piecewise joins (top of backlift → arc, contact → follow-through, leave, reactions) become C2-smooth. Around contact the weight
// goes to 0 so the drawn bat is EXACTLY the physics bat (0°, 0 cm) at the instant of impact.
export const SMOOTH_S = 0.022;
const KER = [-2, -1.33, -0.67, 0, 0.67, 1.33, 2].map(k => [k, Math.exp(-0.5 * k * k)]);
function qAvg(qs, ws) { const r = qs[0].clone(); let acc = ws[0]; for (let i = 1; i < qs.length; i++) { const q = qs[i].clone(); if (q.dot(r) < 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; } acc += ws[i]; r.slerp(q, ws[i] / acc); } return r; }
export function computeFrame(inp) {
  const raw = computeFrameRaw(inp); if (inp.noSmooth) return raw;
  const sw = inp.swing, tc = sw ? sw.t + sw.dur : null;
  const pin = tc == null ? 1 : smooth(Math.abs(inp.t - tc) / 0.06); // 0 at contact → raw (exact), 1 away from it
  if (pin <= 1e-4) { raw.pin = 0; return raw; }
  const fr = [], ws = []; for (const [k, w] of KER) { const t = inp.t + k * SMOOTH_S * pin; /* kernel narrows into contact */ fr.push(k === 0 ? raw : computeFrameRaw({ ...inp, t })); ws.push(w); }
  const W = ws.reduce((a, b) => a + b, 0), H = V(0, 0, 0); fr.forEach((f, i) => H.addScaledVector(f.bat.H, ws[i] / W));
  const q = qAvg(fr.map(f => f.bat.q), ws);
  const pose = {}; for (const key in raw.pose) { const v = raw.pose[key]; pose[key] = Array.isArray(v) ? v.map((_, j) => fr.reduce((a, f, i) => a + (f.pose[key] ? f.pose[key][j] : v[j]) * ws[i] / W, 0)) : fr.reduce((a, f, i) => a + (f.pose[key] ?? v) * ws[i] / W, 0); }
  const out = { ...raw }; out.bat = { H: raw.bat.H.clone().lerp(H, pin), q: raw.bat.q.clone().slerp(q, pin) }; out.pose = lerpPose(raw.pose, pose, pin);
  for (const pk of ['poleL', 'poleR']) if (raw[pk]) { const av = [0, 1, 2].map(j => fr.reduce((a, f, i) => a + (f[pk] ? f[pk][j] : raw[pk][j]) * ws[i] / W, 0)); out[pk] = raw[pk].map((v, j) => lerp(v, av[j], pin)); }
  out.faceN = V(0, 0, 1).applyQuaternion(out.bat.q); out.smoothed = pin; out.pin = pin; return constrainFrame(out, inp); } // v23: re-project the time-smoothed bat (averaging constrained samples can dip back into the body)
export { computeFrameRaw };

// ---------- v23 frame spring: absorbs discontinuities (shot/keyframe/state changes mid-swing, reaction switches) ----------
// Stateful, per batter. Each channel predicts its next value from its own velocity; a jump beyond the channel threshold is absorbed into
// an offset that decays on a critically damped spring (no overshoot). Offsets are multiplied by fr.pin (0 at contact), so the drawn bat
// at the instant of impact is still exactly the physics bat (0 cm / 0°).
export const SPRING = { omega: 16, thr: { H: 0.07, q: 0.24, pose: 0.035, yaw: 0.2, root: 0.12, pole: 0.35 } };
export function springFrame(st, fr, dt) {
  dt = Math.max(1e-3, Math.min(0.1, dt)); const w = SPRING.omega, pin = fr.pin ?? 1, out = { ...fr };
  const chans = []; const add = (key, arr, thr) => chans.push([key, arr, thr]);
  add('H', [fr.bat.H.x, fr.bat.H.y, fr.bat.H.z], SPRING.thr.H);
  for (const k in fr.pose) add('p_' + k, Array.isArray(fr.pose[k]) ? fr.pose[k] : [fr.pose[k]], SPRING.thr.pose);
  add('yaw', [fr.root.yaw], SPRING.thr.yaw); add('root', [fr.root.dx, fr.root.dy, fr.root.dz], SPRING.thr.root);
  add('rel', [fr.releaseL || 0, fr.releaseR || 0, fr.armSwing || 0], 0.12);
  if (fr.poleL) add('poleL', fr.poleL, SPRING.thr.pole); if (fr.poleR) add('poleR', fr.poleR, SPRING.thr.pole);
  const res = {};
  for (const [key, x, thr] of chans) { let c = st[key]; if (!c || c.n !== x.length || st.reset) { c = st[key] = { n: x.length, prev: x.slice(), vel: x.map(() => 0), off: x.map(() => 0), offV: x.map(() => 0), y: x.slice() }; }
    let jump = 0; for (let i = 0; i < x.length; i++) jump = Math.max(jump, Math.abs(x[i] - (c.prev[i] + c.vel[i] * dt)));
    if (jump > thr) for (let i = 0; i < x.length; i++) { c.off[i] = c.y[i] + c.vel[i] * dt - x[i]; } else for (let i = 0; i < x.length; i++) c.vel[i] = lerp(c.vel[i], (x[i] - c.prev[i]) / dt, 0.6);
    for (let i = 0; i < x.length; i++) { const a = -2 * w * c.offV[i] - w * w * c.off[i]; c.offV[i] += a * dt; c.off[i] += c.offV[i] * dt; c.prev[i] = x[i]; c.y[i] = x[i] + c.off[i] * pin; }
    res[key] = c.y.slice(); }
  { // bat orientation: rotation-vector offset on the same spring
    let c = st.q; const q = fr.bat.q; if (!c || st.reset) c = st.q = { prev: q.clone(), y: q.clone(), r: V(0, 0, 0), rV: V(0, 0, 0), wv: V(0, 0, 0) };
    const step = 2 * Math.acos(Math.min(1, Math.abs(c.prev.dot(q)))), pred = c.wv.length() * dt;
    if (Math.abs(step - pred) > SPRING.thr.q) { const d = c.y.clone().multiply(q.clone().invert()); if (d.w < 0) { d.x = -d.x; d.y = -d.y; d.z = -d.z; d.w = -d.w; } const ang = 2 * Math.acos(Math.min(1, d.w)), sn = Math.sqrt(Math.max(1e-12, 1 - d.w * d.w)); c.r.set(d.x / sn * ang, d.y / sn * ang, d.z / sn * ang); }
    else c.wv.set(step / dt, 0, 0);
    const a = c.rV.clone().multiplyScalar(-2 * w).addScaledVector(c.r, -w * w); c.rV.addScaledVector(a, dt); c.r.addScaledVector(c.rV, dt); c.prev.copy(q);
    const rl = c.r.length() * pin; const oq = rl > 1e-7 ? new Quaternion().setFromAxisAngle(c.r.clone().normalize(), rl) : new Quaternion(); c.y = oq.multiply(q); }
  st.reset0 = st.reset; st.reset = false;
  out.bat = { H: V(...res.H), q: st.q.y.clone() }; const pose = {}; for (const k in fr.pose) pose[k] = Array.isArray(fr.pose[k]) ? res['p_' + k] : res['p_' + k][0]; out.pose = pose;
  out.root = { yaw: res.yaw[0], dx: res.root[0], dy: res.root[1], dz: res.root[2] }; [out.releaseL, out.releaseR, out.armSwing] = res.rel.map((v, i) => i < 2 ? clamp(v, 0, 1) : v); if (fr.poleL) out.poleL = res.poleL; if (fr.poleR) out.poleR = res.poleR;
  out.faceN = V(0, 0, 1).applyQuaternion(out.bat.q); const cf = constrainFrame(out, null, 1), corr = cf.bat.H.clone().sub(out.bat.H); // v23: re-project after the spring offsets — correction low-passed + rate-limited (no jumps), x pin
  if (!st.kc || st.reset0) st.kc = corr.clone(); else { const tgt = st.kc.clone().lerp(corr, 1 - Math.exp(-dt / 0.03)), dc = tgt.sub(st.kc), mx = 3 * dt; if (dc.length() > mx) dc.setLength(mx); st.kc.add(dc); }
  out.bat = { H: out.bat.H.clone().addScaledVector(st.kc, pin), q: out.bat.q };
  return pin > 1e-4 ? constrainFrame(out, null, pin * 0.999, true) : out; } // + hard body-only residual (the filtered correction can lag a fast blade into the torso)
