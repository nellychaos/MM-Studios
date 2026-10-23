// Scout: Blender-authored glTF skinned mesh (art/blender/scout.glb) with shared armature for fielders.
// Cel-shaded in Three.js; EYES ONLY (no nose/headband); solid orange; pads+gloves; spring ears; two-bone IK.
// Procedural buildScoutProcedural kept as sync fallback for node tests when glTF not loaded.
import * as THREE from 'three';
import { BODY_S } from './anim.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildScoutFromGltf, loadScoutAssets, scoutAssetsReady } from './scout_gltf.js';
export { loadScoutAssets, scoutAssetsReady };
import { charToon, toonOutline, TOK } from './toon.js';
export { charToon, toonOutline, TOK };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ORANGE = 0xff5408, CREAM = 0xf2ebe8, OUTLINE = 0x7a2a06, OUTLINE_LIGHT = 0xb5400c; // lighter line = default (Nelson)
export function toonGradient() { const d = new Uint8Array([70, 160, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }
export function outlineMaterial(color, thick) { const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position) + normal * ${thick.toFixed(4)};`); }; return m; }

export const NECK_DROP = 0.035;
// bone table: name, parent, offset (bind pose; all rest rotations identity)
const BONES = [
  ['root', null, [0, 0, 0]], ['hips', 'root', [0, 0.48, 0]], ['spine', 'hips', [0, 0.14, 0]], ['chest', 'spine', [0, 0.18, 0]], ['neck', 'chest', [0, 0.16, 0]], ['head', 'neck', [0, 0.05, 0]], ['headTop', 'head', [0, 0.27, 0]],
  ...['L', 'R'].flatMap(s => { const k = s === 'L' ? 1 : -1; return [
    [`ear${s}0`, 'head', [0.055 * k, 0.22, -0.01]], [`ear${s}1`, `ear${s}0`, [0, 0.14, 0]], [`ear${s}2`, `ear${s}1`, [0, 0.14, 0]], [`ear${s}3`, `ear${s}2`, [0, 0.13, 0]],
    [`shoulder${s}`, 'chest', [0.12 * k, 0.09, 0.0]], [`upperArm${s}`, `shoulder${s}`, [0.035 * k, 0, 0]], [`lowerArm${s}`, `upperArm${s}`, [0, -0.23, 0]], [`hand${s}`, `lowerArm${s}`, [0, -0.22, 0]], [`handEnd${s}`, `hand${s}`, [0, -0.06, 0]],
    [`thigh${s}`, 'hips', [0.09 * k, -0.03, 0]], [`shin${s}`, `thigh${s}`, [0, -0.23, 0]], [`foot${s}`, `shin${s}`, [0, -0.21, 0]], [`toe${s}`, `foot${s}`, [0, -0.03, 0.1]] ]; }) ];

// Default = procedural Three.js mesh (Nelson preferred it), skinned to the same 33-bone rig as BONE_MAP.md.
// Blender glb only with ?model=gltf (or opts.model==='gltf').
export function useGltfModel(opts = {}) { if (opts.model) return opts.model === 'gltf'; try { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('model') === 'gltf'; } catch (e) { return false; } }
export function buildScout(opts = {}) {
  const g = useGltfModel(opts) ? buildScoutFromGltf(opts) : null;
  if (g) return g;
  return buildScoutProcedural(opts);
}

export function buildScoutProcedural(opts = {}) {
  // Scout (default): solid brand orange — no cream face/ears/belly. Fielders pass { creamAccents: true } for pale inner ears.
  const creamAccents = opts.creamAccents === true;
  const bones = {}, list = [];
  for (const [n, p, o] of BONES) { const b = new THREE.Bone(); b.name = n; b.position.set(...o); bones[n] = b; list.push(b); if (p) bones[p].add(b); }
  bones.root.updateMatrixWorld(true);
  const W = n => { const v = new THREE.Vector3(); bones[n].getWorldPosition(v); return v; }, idx = n => list.indexOf(bones[n]);
  const parts = [[], []]; // material groups: 0 orange/fur, 1 cream, 2 dark (eyes only)
  parts.push([], []); // 3 = catchlights
  function skin(geo, fn) { geo.deleteAttribute('uv'); const pos = geo.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); const w = fn(v); w.forEach(([b, x], j) => { si[i * 4 + j] = idx(b); sw[i * 4 + j] = x; }); }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return geo; }
  const along = (v, chain) => { // linear blend along a vertical chain of bones by world y
    const ys = chain.map(c => W(c).y); for (let i = 0; i < chain.length - 1; i++) { if (v.y <= ys[i + 1] || i === chain.length - 2) { const t = Math.max(0, Math.min(1, (v.y - ys[i]) / (ys[i + 1] - ys[i]))); return [[chain[i], 1 - t], [chain[i + 1], t]]; } } return [[chain[0], 1]]; };
  const rigid = b => () => [[b, 1]];
  const blend2 = (a, b, wa) => () => [[a, wa], [b, 1 - wa]];
  // body: tall slim teardrop (official silhouette — slightly round hips, narrow chest, clean neck)
  const prof = [[0, 0.18], [0.105, 0.20], [0.175, 0.26], [0.208, 0.34], [0.206, 0.42], [0.190, 0.52], [0.162, 0.62], [0.135, 0.72], [0.108, 0.82], [0.082, 0.91], [0.058, 0.98], [0.045, 1.05], [0.038, 1.10], [0, 1.12]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 36); body.scale(1, 1, 0.88);
  parts[0].push(skin(body, v => along(v, ['hips', 'spine', 'chest', 'neck', 'head'])));
  // neck collar — cleaner chest→head join (avoids melted stump)
  const neckGeo = new THREE.SphereGeometry(0.068, 12, 10); neckGeo.scale(1.2, 0.58, 1.05); neckGeo.translate(0, 1.04, 0.01);
  /* neck collar removed: read as a ring (Nelson) */
  // head: round + flat face (NO muzzle / NO nose — eyes only). Slight cheek fullness, shallow depth.
  const hprof = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; const r = 0.145 * Math.sin(a) * (1 + 0.07 * Math.sin(a)); hprof.push(new THREE.Vector2(Math.max(0.001, r), 1.06 + 0.275 * (1 - Math.cos(a)) / 2)); }
  const head = new THREE.LatheGeometry(hprof, 32); head.scale(1.12, 1, 0.90); // wider than deep = flatter face silhouette
  const tail = new THREE.SphereGeometry(0.055, 10, 8); tail.translate(0, 0.3, -0.20); parts[0].push(skin(tail, rigid('hips'))); parts[0].push(skin(head, rigid('head')));
  // slim belly volume — cream only for fielders (creamAccents); Scout stays solid orange
  const belly = new THREE.SphereGeometry(0.135, 18, 14); belly.scale(0.80, 1.18, 0.46); belly.translate(0, 0.42, 0.098);
  (creamAccents ? parts[1] : parts[0]).push(skin(belly, v => along(v, ['hips', 'spine', 'chest'])));
  // eyes only (flattened against face for clean cel-shade disks)
  for (const k of [1, -1]) { const e = new THREE.SphereGeometry(0.02, 14, 10); e.scale(1.3, 0.78, 0.5); e.rotateZ(0.16 * k); e.translate(0.052 * k, 1.195, 0.137); parts[2].push(skin(e, rigid('head')));
    const cl = new THREE.SphereGeometry(0.0045, 6, 5); cl.scale(1, 1, 0.5); cl.translate(0.052 * k + 0.007, 1.2, 0.1468); parts[3].push(skin(cl, rigid('head'))); }
  // ears: soft root ball + leaf tube (floppy tips via springs); pale inner only when creamAccents (fielders)
  for (const s of ['L', 'R']) { const base = W(`ear${s}0`), len = W(`ear${s}3`).y - base.y; const k = s === 'L' ? 1 : -1;
    const root = new THREE.SphereGeometry(0.042, 10, 8); root.scale(1.15, 0.72, 0.9); root.translate(base.x, base.y - 0.015, base.z);
    parts[0].push(skin(root, blend2(`ear${s}0`, 'head', 0.75)));
    const tall = s === 'R', /* character R = viewer-LEFT when facing camera: taller & straighter */ wMax = tall ? 0.049 : 0.060, L2 = len * (tall ? 1.08 : 0.97), peak = tall ? 0.42 : 0.55;
    const leaf = []; for (let i = 0; i <= 14; i++) { const t = i / 14; const w = t < peak ? Math.pow(Math.sin(Math.PI / 2 * t / peak), 0.8) : Math.pow(Math.cos(Math.PI / 2 * (t - peak) / (1 - peak)), 0.65); leaf.push(new THREE.Vector2(0.011 + wMax * w, t * L2)); } leaf[14].x = 0.003;
    const ear = new THREE.LatheGeometry(leaf, 14); ear.scale(1, 1, 0.34);
    { const ep = ear.attributes.position; for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i), t = y / L2; // cup (front face concave) + R-ear tip fold
        let zz = z - 0.9 * x * x / wMax, xx = x; if (!tall && t > 0.62) { const u = (t - 0.62) / 0.38; xx += k * 0.045 * u * u; zz += 0.022 * u * u; } ep.setXYZ(i, xx, y, zz); } }
    ear.translate(base.x, base.y - 0.01, base.z);
    const inner = new THREE.LatheGeometry(leaf.map(p => new THREE.Vector2(p.x * 0.52, p.y)), 10); inner.scale(1, 0.96, 0.18); inner.translate(0, 0, -0.006); inner.translate(base.x, base.y + 0.012, base.z + 0.011);
    const ch = [`ear${s}0`, `ear${s}1`, `ear${s}2`, `ear${s}3`]; parts[0].push(skin(ear, v => along(v, ch)));
    (creamAccents ? parts[1] : parts[0]).push(skin(inner, v => along(v, ch))); }
  // arms + hip joins + legs + feet (no deltoid caps)
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? 1 : -1;
    const cyl = (a, b, r1, r2, segs = 10) => { const A = W(a), B = W(b), g = new THREE.CylinderGeometry(r2, r1, A.distanceTo(B) + 0.04, segs, 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
    // shoulders: simple arm cylinders into torso (deltoid caps reverted — Nelson found them worse)
    parts[0].push(skin(cyl(`upperArm${s}`, `lowerArm${s}`, 0.055, 0.042), v => v.y > W(`lowerArm${s}`).y + 0.03 ? [[`upperArm${s}`, 1]] : [[`upperArm${s}`, 0.5], [`lowerArm${s}`, 0.5]]));
    parts[0].push(skin(cyl(`lowerArm${s}`, `hand${s}`, 0.042, 0.038), rigid(`lowerArm${s}`)));
    if (opts.kit === false) { const h = new THREE.SphereGeometry(0.048, 10, 8); const hp = W(`hand${s}`); h.translate(hp.x, hp.y - 0.025, hp.z); parts[0].push(skin(h, rigid(`hand${s}`))); } // gloved batters: the glove IS the paw
    // hip ball — cleaner torso→leg join
    const thP = W(`thigh${s}`);
    const hip = new THREE.SphereGeometry(0.068, 10, 8); hip.scale(1.05, 0.9, 1.0); hip.translate(thP.x, thP.y + 0.02, thP.z);
    parts[0].push(skin(hip, () => [['hips', 0.45], [`thigh${s}`, 0.55]]));
    parts[0].push(skin(cyl(`thigh${s}`, `shin${s}`, 0.072, 0.058), rigid(`thigh${s}`)));
    parts[0].push(skin(cyl(`shin${s}`, `foot${s}`, 0.056, 0.048), rigid(`shin${s}`)));
    const f = new THREE.SphereGeometry(0.068, 12, 8); f.scale(0.70, 0.40, 1.55); const fp = W(`foot${s}`); f.translate(fp.x, fp.y - 0.01, fp.z + 0.055); parts[0].push(skin(f, rigid(`foot${s}`)));
  }
  // Always three material groups (orange / cream-or-orange / eyes). Empty cream group gets a tiny stub so merge stays valid.
  if (!parts[1].length) { const stub = new THREE.SphereGeometry(0.001, 4, 4); stub.translate(0, -10, 0); parts[1].push(skin(stub, rigid('hips'))); }
  const geo = mergeGeometries([mergeGeometries(parts[0]), mergeGeometries(parts[1]), mergeGeometries(parts[2]), mergeGeometries(parts[3])], true); geo.computeVertexNormals();
  shapeNormalsAndAO(geo, W);
  const grad = toonGradient();
  const mats = furMats(creamAccents ? 'white' : 'orange');
  const mesh = new THREE.SkinnedMesh(geo, mats); mesh.add(bones.root); const skel = new THREE.Skeleton(list); mesh.bind(skel); mesh.frustumCulled = false;
  const outline = new THREE.SkinnedMesh(geo, toonOutline(OUTLINE_LIGHT, 0.0045, true)); outline.bind(skel, mesh.bindMatrix); outline.frustumCulled = false;
  
  const group = new THREE.Group(); group.add(mesh, outline);
  const lids = opts.lids !== false && !creamAccents ? addEyelids(bones, mats[0]) : null;
  // v21 shorter neck (Nelson): drop the head bone 3.5 cm (rig units) AFTER bind, so head, eyes, lids and ears ride down together and the
  // neck-weighted body skin compresses (~30% of the visible neck). Shoulders/chest untouched.
  bones.head.position.y -= NECK_DROP; bones.root.updateMatrixWorld(true);
  // bat (grip origin; +Y toward handle top, -Y toward toe, +Z = face)
  const bat = buildBat(); group.add(bat);
  // batting kit: PUFFY cartoon pads (white, vertical cane ribs, knee roll, instep flap, dark straps) + gloves. Bare-headed.
  const kit = [];
  if (opts.kit !== false) kit.push(...addBattingKit(bones, grad, opts));
  // (bat livery lives in the blade atlas; see buildBat / setBatLivery)
  // ear springs
  const ears = { L: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })), R: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })) };
  const prevHead = new THREE.Vector3(), prevVel = new THREE.Vector3(); let first = true;
  bones.root.scale.setScalar(BODY_S); bones.root.updateMatrixWorld(true);
  return { group, mesh, bones, bat, kit, ears, lids, expr: null, exprCur: { up: EXPR.open.up, lo: EXPR.open.lo, tilt: 0 }, prevHead, prevVel, get first() { return first; }, set first(v) { first = v; } };
}

// ---------- IK helpers ----------
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
function aimBone(bone, childOffset, target) { // rotate bone so its child offset points at target (world)
  bone.updateWorldMatrix(true, false); const bw = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld); bone.getWorldQuaternion(_q);
  const cur = childOffset.clone().applyQuaternion(_q).normalize(), des = target.clone().sub(bw).normalize(); _q2.setFromUnitVectors(cur, des).multiply(_q);
  bone.parent.getWorldQuaternion(_q); bone.quaternion.copy(_q.invert().multiply(_q2)); bone.updateMatrixWorld(true); }
function setWorldQuat(bone, wq) { bone.parent.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(_q); bone.quaternion.copy(_q.invert().multiply(wq)); bone.updateMatrixWorld(true); }
function twoBone(upper, lower, end, target, pole) {
  upper.updateWorldMatrix(true, true); const A = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld); const a = lower.position.length(), b = end.position.length();
  const d = Math.min(a + b - 1e-3, Math.max(1e-3, A.distanceTo(target))); const u = target.clone().sub(A).normalize(); let w = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u)));
  // v21 elbow continuity: when the hand target lines up with the pole the elbow plane is undefined and used to flip; fall back to the
  // previous frame's elbow plane (re-orthogonalised) as the pole component vanishes, so the elbow sweeps instead of popping
  const wl = w.length() / Math.max(1e-6, pole.length()), prev = upper.userData.elbowW; w.normalize();
  if (prev) { const pw = prev.clone().sub(u.clone().multiplyScalar(prev.dot(u))); if (pw.lengthSq() > 1e-8) { pw.normalize(); const k = Math.min(1, Math.max(0, (0.45 - wl) / 0.35)); w.lerp(pw, k * k * (3 - 2 * k)).normalize(); } }
  upper.userData.elbowW = w.clone();
  const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA)); const knee = A.clone().addScaledVector(u, a * cosA).addScaledVector(w, a * sinA);
  aimBone(upper, lower.position, knee); aimBone(lower, end.position, A.clone().addScaledVector(u, d)); return d; }

// ---------- v23 arm solver ----------
export const GRIP_TOP = 0.06, GRIP_BOT = -0.06;              // grip points on the handle (bat-local Y, metres from grip origin)
export const ARM = { clrRate: 14, elbowMaxDeg: 150, softStart: 0.965, poleTau: 0.045, poleRate: 11, wristSwingMax: 1.35, wristTwistMax: 1.3, forearmTwistMax: 1.75, forearmShare: 0.55, rollRate: 16, gripMinR: 0.25, govTau: 0.04, reachRate: 40, bodyR: 0.16, corrRate: 4, bladeClear: 0.05, medMax: 0.62, hemiMin: 0.0, clavMax: 0.32 };
const _m = new THREE.Matrix4(), X_ = new THREE.Vector3(1, 0, 0), Y_ = new THREE.Vector3(0, 1, 0);
const wpos = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
function twistSplit(q, axis) { // swing-twist decomposition of q about unit axis (q = swing * twist); returns signed twist angle + swing quat
  const p = axis.clone().multiplyScalar(axis.x * q.x + axis.y * q.y + axis.z * q.z); let tw = new THREE.Quaternion(p.x, p.y, p.z, q.w);
  if (tw.lengthSq() < 1e-12) tw.identity(); else tw.normalize(); let a = 2 * Math.atan2(tw.x * axis.x + tw.y * axis.y + tw.z * axis.z, tw.w); a = Math.atan2(Math.sin(a), Math.cos(a));
  const sw = q.clone().multiply(tw.clone().invert()); return { twist: a, swing: sw }; }
function clampQuatAngle(q, max) { const w = Math.min(1, Math.abs(q.w)), a = 2 * Math.acos(w); if (a <= max) return q; return new THREE.Quaternion().slerp(q.w < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, max / a); }
// One arm. target = wrist goal on the handle (world), hq = desired hand world rotation, bias = per-shot pole (world dir), st = per-arm state.
function segClosest(p1, q1, p2, q2) { // closest points between segments p1q1 and p2q2 -> [c1, c2]
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let sN = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0, t = (b * sN + f) / e;
  if (t < 0) { t = 0; sN = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; sN = Math.max(0, Math.min(1, (b - c) / a)); }
  return [p1.clone().addScaledVector(d1, sN), p2.clone().addScaledVector(d2, t)];
}
function capDir(w, n, u, kmax, pref) { // w,n unit in plane normal to u; returns w rotated in-plane so w.n <= kmax (continuous, never collapses)
  const k = w.dot(n); if (k <= kmax) return w; let t = w.clone().addScaledVector(n, -k);
  if (t.lengthSq() < 1e-6) { t = new THREE.Vector3().crossVectors(u, n); if (pref && t.dot(pref) < 0) t.negate(); }
  t.normalize(); return n.clone().multiplyScalar(kmax).addScaledVector(t, Math.sqrt(1 - kmax * kmax));
}
function armIK(sc, s, target, hq, bias, dt, st, handWeight) {
  const B = sc.bones, sh = B['shoulder' + s], up = B['upperArm' + s], lo = B['lowerArm' + s], ha = B['hand' + s], ch = B.chest;
  ch.updateWorldMatrix(true, false); const chq = ch.getWorldQuaternion(new THREE.Quaternion());
  const out = new THREE.Vector3(s === 'L' ? 1 : -1, 0, 0).applyQuaternion(chq), down = new THREE.Vector3(0, -1, 0).applyQuaternion(chq);
  const scale = new THREE.Vector3().setFromMatrixScale(ch.matrixWorld).x, a = lo.position.length() * scale, b = ha.position.length() * scale, L = a + b;
  // 1) shoulder / clavicle compensation: shrug toward high grips + protract toward far grips (continuous in the target, limited)
  sh.quaternion.identity(); sh.updateMatrixWorld(true); let A = wpos(up);
  { const swp = wpos(sh), raise = Math.max(0, Math.min(0.55, (target.z - swp.z - 0.15) * 0.9)); const d0 = A.distanceTo(target), reachK = Math.max(0, Math.min(1, (d0 - 0.85 * L) / (0.3 * L))); st.d0 = d0; st.raise = raise;
    let q = new THREE.Quaternion().setFromAxisAngle(X_, -raise); // local -X lifts the socket (as before)
    if (reachK > 0) { const off = A.clone().sub(swp), dir = target.clone().sub(swp); const pq = sh.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const qa = new THREE.Quaternion().setFromUnitVectors(off.clone().applyQuaternion(pq).normalize(), dir.applyQuaternion(pq).normalize()); q = clampQuatAngle(new THREE.Quaternion().slerp(qa, reachK * 0.6), ARM.clavMax).multiply(q); }
    sh.quaternion.copy(q); sh.updateMatrixWorld(true); A = wpos(up); }
  // 2) reach: soft IK (never hyper-extends) + elbow flexion limit (0..150 deg)
  let u = target.clone().sub(A); let dRaw = Math.max(1e-4, u.length());
  u.divideScalar(dRaw);
  if (st.pU) { const ang = Math.acos(Math.max(-1, Math.min(1, u.dot(st.pU)))), mx = ARM.reachRate * dt * Math.max(1, dRaw / 0.22); // reach direction rate limit (only bites when the target swings past close to the shoulder)
    if (ang > mx) { const ax = new THREE.Vector3().crossVectors(st.pU, u); if (ax.lengthSq() < 1e-8) ax.copy(st.w || Y_).cross(st.pU); u.copy(st.pU).applyAxisAngle(ax.normalize(), mx); } }
  const ds = ARM.softStart * L; let d = dRaw > ds ? ds + (L - ds) * (1 - Math.exp(-(dRaw - ds) / (L - ds))) : dRaw;
  const ie = Math.PI - ARM.elbowMaxDeg * Math.PI / 180, dMin = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(ie)); d = Math.max(d, dMin) * 0.99999;
  // 3) pole: per-shot bias projected on the plane normal to the shoulder->hand line, hemisphere-locked (elbow never points into the body),
  //    then followed in time by rotating ABOUT u (rate-limited, low-passed) so it can never sign-flip between frames
  const hemi = s === 'L' ? out.clone() : out.clone().add(down).normalize();
  const perp = v => v.clone().sub(u.clone().multiplyScalar(v.dot(u)));
  let wd = perp(bias); if (wd.lengthSq() < 1e-6) wd = perp(hemi); if (wd.lengthSq() < 1e-6) wd = perp(down); wd.normalize();
  const hp = perp(hemi); if (hp.lengthSq() > 1e-4) { hp.normalize(); /* hemisphere seeds only (a hard lock flips when u passes the hemi axis) */ }
  let w = wd; if (st.w) { const wp = perp(st.w); if (wp.lengthSq() > 0.04) { wp.normalize(); const ang = Math.atan2(new THREE.Vector3().crossVectors(wp, wd).dot(u), wp.dot(wd));
      let step = ang * (1 - Math.exp(-dt / ARM.poleTau)); const mx = ARM.poleRate * dt; step = Math.max(-mx, Math.min(mx, step)); w = wp.applyAxisAngle(u, step).normalize(); } }
  if (hp.lengthSq() > 1e-4) {  } // lock again after the temporal filter
  { // anatomical lock: the elbow never points into the torso (w . medial <= medMax, medial = toward the chest centre, normal to u)
    const med = perp(wpos(sc.bones.chest).sub(A)), ml = med.length(); if (ml > 0.004) { med.normalize(); st.medK = w.dot(med); const fade = Math.min(1, (ml - 0.004) / 0.014); w = capDir(w, med, u, 1 - (1 - ARM.medMax) * fade, st.w || hemi); } }
  { // v23: the elbow swings clear of the blade (upper arm never passes through the bat): rotate the pole about u away from it
    const bm = sc.bat.matrixWorld, b0 = new THREE.Vector3(0, -0.25, 0).applyMatrix4(bm), b1 = new THREE.Vector3(0, -0.84, 0).applyMatrix4(bm);
    const cosA0 = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))), sinA0 = Math.sqrt(1 - cosA0 * cosA0);
    const clr = ww => { const E0 = A.clone().addScaledVector(u, a * cosA0).addScaledVector(ww, a * sinA0); const [c1, c2] = segClosest(b0, b1, A, E0); return c1.distanceTo(c2); };
    // search the needed rotation about u (signed), then FOLLOW it rate-limited (was applied raw: up to 55 deg in one frame)
    let ang = 0, ww = w.clone(); for (let it = 0; it < 8; it++) { const c0 = clr(ww); if (c0 >= ARM.bladeClear) break; const wp = ww.clone().applyAxisAngle(u, 0.12), wm = ww.clone().applyAxisAngle(u, -0.12);
      const cp = clr(wp), cm = clr(wm); if (Math.max(cp, cm) <= c0) break; if (cp >= cm) { ww = wp; ang += 0.12; } else { ww = wm; ang -= 0.12; } }
    const prevA = st.clrA ?? 0, mxA = ARM.clrRate * dt; st.clrA = prevA + Math.max(-mxA, Math.min(mxA, ang - prevA)); if (Math.abs(st.clrA) > 1e-4) w = w.clone().applyAxisAngle(u, st.clrA); }
  { const med = perp(wpos(sc.bones.chest).sub(A)), ml = med.length(); if (ml > 0.004) { med.normalize(); const fade = Math.min(1, (ml - 0.004) / 0.014); w = capDir(w, med, u, 1 - (1 - ARM.medMax) * fade, st.w || hemi); } }
  st.biasW = bias.clone(); st.wFinal = w.clone(); st.wd = wd.clone();
  st.dbg = { dT: st.pT ? target.distanceTo(st.pT) : 0, dU: st.pU ? Math.acos(Math.min(1, u.dot(st.pU))) * 57.3 : 0, dW: st.w ? Math.acos(Math.max(-1, Math.min(1, w.dot(st.w)))) * 57.3 : 0, d: dRaw, A: st.pA ? A.distanceTo(st.pA) : 0 };
  st.pT = target.clone(); st.pU = u.clone(); st.pA = A.clone();
  st.w = w.clone();
  // 4) analytic two-bone: elbow on the +w side; bones built from an explicit anatomical frame (hinge = plane normal), no minimal-arc roll
  const cosA = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))), sinA = Math.sqrt(1 - cosA * cosA);
  const E = A.clone().addScaledVector(u, a * cosA).addScaledVector(w, a * sinA), H = A.clone().addScaledVector(u, d);
  const yU = A.clone().sub(E).normalize(), zU = w.clone().negate().sub(yU.clone().multiplyScalar(-w.dot(yU))).normalize(), xU = new THREE.Vector3().crossVectors(yU, zU);
  const yL = E.clone().sub(H).normalize(), xL = xU.clone(), zL = new THREE.Vector3().crossVectors(xL, yL).normalize();
  setWorldQuat(up, new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(xU, yU, zU)));
  const qLo = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(xL, yL, zL));
  // 5) wrist + forearm: hand rotation relative to the forearm, split into swing (cock/hinge, limited) and twist (roll about the forearm);
  //    the roll is unwrapped against last frame (no ±180 wrap flips) and shared between forearm and wrist so the skin never candy-wraps
  { // two-handed grip: the handle runs through the fist along hand X (thumb side toward the toe), fingers continue the forearm;
    // roll about the handle is free, so the hand takes the roll that keeps it in line with the forearm (minimal wrist cock) -> no singular wrist
    const bd = new THREE.Vector3(0, 1, 0).applyQuaternion(hq); const xH = bd.multiplyScalar(s === 'L' ? -1 : 1);
    let yH = yL.clone().addScaledVector(xH, -yL.dot(xH)); if (yH.lengthSq() < 1e-6) yH = zL.clone().addScaledVector(xH, -zL.dot(xH)); yH.normalize();
    hq = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(xH, yH, xH.clone().cross(yH))); }
  let rel = qLo.clone().invert().multiply(hq); const ts = twistSplit(rel, Y_); let tw = ts.twist;
  if (st.tw != null) { while (tw - st.tw > Math.PI) tw -= 2 * Math.PI; while (tw - st.tw < -Math.PI) tw += 2 * Math.PI; } tw = Math.max(-(ARM.forearmTwistMax + ARM.wristTwistMax), Math.min(ARM.forearmTwistMax + ARM.wristTwistMax, tw)); st.tw = tw;
  let fT = Math.max(-ARM.forearmTwistMax, Math.min(ARM.forearmTwistMax, tw * ARM.forearmShare));
  if (st.fT != null) { const mx = ARM.rollRate * dt; fT = st.fT + Math.max(-mx, Math.min(mx, fT - st.fT)); } st.fT = fT; // forearm roll is rate-limited (pronation speed); the wrist takes the rest
  const wT = Math.max(-ARM.wristTwistMax, Math.min(ARM.wristTwistMax, tw - fT));
  const qLo2 = qLo.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y_, fT)); setWorldQuat(lo, qLo2);
  const swingC = clampQuatAngle(ts.swing.clone(), ARM.wristSwingMax); const handLocal = new THREE.Quaternion().setFromAxisAngle(Y_, -fT).multiply(swingC).multiply(new THREE.Quaternion().setFromAxisAngle(Y_, fT + wT));
  // (swing is expressed in the un-rolled forearm frame: conjugate by the forearm roll so the hand ends at qLo * swing * twist)
  const hw = qLo2.clone().multiply(handLocal); if (handWeight < 1) hw.slerp(qLo2, 1 - handWeight); setWorldQuat(ha, hw);
  st.swingDeg = 2 * Math.acos(Math.min(1, Math.abs(ts.swing.w))) * 180 / Math.PI; st.twDeg = tw * 180 / Math.PI;
  st.gap = wpos(ha).distanceTo(target); st.reach = dRaw / L; return st.gap; }

// ---------- apply a computed frame (pose/bat in Scout-local space) ----------
export function applyFrame(sc, fr, dt, lookAtWorld) {
  const B = sc.bones, g = sc.group; g.updateMatrixWorld(true);
  for (const k in B) B[k].quaternion.identity(); B.root.scale.setScalar(BODY_S);
  const p = fr.pose; B.hips.position.set(p.hip[0], p.hip[1], p.hip[2]); B.hips.rotation.set(p.hipR[0], p.hipR[1], p.hipR[2], 'YXZ');
  B.spine.rotation.set(p.spine[0], p.spine[1], p.spine[2], 'YXZ'); B.chest.rotation.set(p.chest[0], p.chest[1], p.chest[2], 'YXZ');
  B.root.updateMatrixWorld(true);
  // bat
  // v23 reach governor: the bat can't leave the hands. Away from contact (fr.pin > 0), if a grip point is beyond the arm's reach the
  // whole bat is drawn back toward that shoulder (orientation kept); at contact (pin 0) the bat is the physics bat exactly.
  { const toW0 = v => v.clone().applyMatrix4(g.matrixWorld); // body reach (v23: solved first, from the animated bat, so the governor/collision see the final torso): if a grip is beyond arm's length (+ clavicle), lean the hips toward it (continuous, limited) before the arms solve
    const Lw = (B.lowerArmL.position.length() + B.handL.position.length()) * BODY_S; let push = new THREE.Vector3(), n = 0;
    const rel0 = fr.releaseR || 0, relL0 = fr.releaseL || 0; for (const [s2, g] of [['L', toW0(new THREE.Vector3(0, GRIP_TOP, 0).applyQuaternion(fr.bat.q).add(fr.bat.H))], ['R', toW0(new THREE.Vector3(0, GRIP_BOT, 0).applyQuaternion(fr.bat.q).add(fr.bat.H))]]) { if ((s2 === 'R' && rel0 > 0.5) || (s2 === 'L' && relL0 > 0.5)) continue; B.root.updateMatrixWorld(true); const A = new THREE.Vector3().setFromMatrixPosition(B['upperArm' + s2].matrixWorld), dv = g.clone().sub(A), ex = dv.length() - 0.93 * Lw; if (ex > 0) { push.addScaledVector(dv.normalize(), ex); n++; } }
    if (n) { if (push.length() > 0.2) push.setLength(0.2); const hp = B.hips.getWorldPosition(new THREE.Vector3()).add(push); B.hips.position.copy(B.hips.parent.worldToLocal(hp)); B.root.updateMatrixWorld(true); } }
  // v23 bat constraints (the bat can't leave the hands, can't jam into a shoulder, can't pass through the torso). Solved by iterated
  // projection on the animated bat; the correction is low-passed in time (no frame-to-frame jumps) and scaled by fr.pin so the
  // contact bat (pin 0) is the physics bat exactly; a final unfiltered pass removes any residual violation.
  const batH = fr.bat.H.clone(); { const pin = fr.pin ?? 1; if (pin > 0) {
    const inv = g.matrixWorld.clone().invert(), Lw = (B.lowerArmL.position.length() + B.handL.position.length()) * BODY_S * 0.985, rMin = ARM.gripMinR * BODY_S;
    const loc = b => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv), sp = loc(B.spine), nk = loc(B.neck), front = new THREE.Vector3(0, 0, 1).transformDirection(B.chest.matrixWorld).transformDirection(inv);
    const Ash = { L: loc(B.upperArmL), R: loc(B.upperArmR) }, held = s2 => !((s2 === 'R' && (fr.releaseR || 0) > 0.5) || (s2 === 'L' && (fr.releaseL || 0) > 0.5));
    const gp = (h, y) => new THREE.Vector3(0, y, 0).applyQuaternion(fr.bat.q).add(h);
    const reach = (h, k) => { for (const [s2, y] of [['L', GRIP_TOP], ['R', GRIP_BOT]]) { if (!held(s2)) continue; const dv = gp(h, y).sub(Ash[s2]), ex = dv.length() - Lw; if (ex > 0) h.addScaledVector(dv.normalize(), -ex * k); } };
    const near = (h, k) => { for (const [s2, y] of [['L', GRIP_TOP], ['R', GRIP_BOT]]) { if (!held(s2)) continue; const dv = gp(h, y).sub(Ash[s2]), def = rMin - dv.length(); if (def > 0) h.addScaledVector(dv.addScaledVector(front, 0.1).normalize(), def * k); } };
    const body = (h, k) => { const [c1, c2] = segClosest(gp(h, -0.25), gp(h, -0.84), sp, nk), sep = c1.clone().sub(c2), dd = sep.length(), def = ARM.bodyR - dd; if (def <= 0) return; if (dd < 0.03) sep.addScaledVector(front, 0.03 - dd); h.addScaledVector(sep.normalize(), def * k); };
    const raw = fr.bat.H.clone(); const why = sc.why || (sc.why = {}); for (let it = 0; it < 4; it++) { let h0 = raw.clone(); near(raw, 1); if (it === 0 && raw.distanceTo(h0) > 0.01) why.near = (why.near || 0) + 1; h0 = raw.clone(); body(raw, 1); if (it === 0 && raw.distanceTo(h0) > 0.01) why.body = (why.body || 0) + 1; h0 = raw.clone(); reach(raw, 1); if (it === 0 && raw.distanceTo(h0) > 0.01) why.reach = (why.reach || 0) + 1; }
    const gs = sc.gov || (sc.gov = { off: raw.clone().sub(fr.bat.H) }); if (sc.first) gs.off.copy(raw).sub(fr.bat.H);
    gs.off.lerp(raw.clone().sub(fr.bat.H), 1 - Math.exp(-dt / ARM.govTau));
    // residual pass on the un-pinned correction, then a per-frame rate limit on the correction itself (the drawn bat never jumps
    // more than the animation does + corrMax), and finally x pin so the contact bat is exact
    const hb = fr.bat.H.clone().add(gs.off); for (let it = 0; it < 3; it++) { near(hb, 1); body(hb, 1); reach(hb, 1); }
    const corr = hb.sub(fr.bat.H); if (gs.corr && !sc.first) { const dc = corr.clone().sub(gs.corr), mx = ARM.corrRate * dt; if (dc.length() > mx) corr.copy(gs.corr).addScaledVector(dc.normalize(), mx); }
    gs.corr = corr.clone(); batH.copy(fr.bat.H).addScaledVector(corr, pin); } }
  sc.bat.position.copy(batH); sc.bat.quaternion.copy(fr.bat.q); sc.bat.updateMatrixWorld(true);
  const toW = v => v.clone().applyMatrix4(g.matrixWorld), dirW = v => v.clone().transformDirection(g.matrixWorld);
  // v23 two-handed bat rig: the bat is the driven object; both hands are pinned to fixed grip points on the handle (top hand L above,
  // bottom hand R below) and each arm is solved by armIK (continuous pole, hemisphere lock, soft reach, elbow/wrist limits, swing-twist).
  const grip = (y) => toW(new THREE.Vector3(0, y, 0).applyQuaternion(fr.bat.q).add(batH));
  const batW = new THREE.Quaternion(); sc.bat.getWorldQuaternion(batW);
  const hq = batW.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI)));
  const rel = fr.releaseR || 0, relL = fr.releaseL || 0, gL = grip(GRIP_TOP), gR = grip(GRIP_BOT); if (relL > 0) { // released top hand: swing it round the shoulder (direction slerp + length lerp), never straight through the joint
    B.root.updateMatrixWorld(true); const A0 = new THREE.Vector3().setFromMatrixPosition(B.upperArmL.matrixWorld), side = toW(V((0.05 + (fr.armSwing || 0) * 0.12) * BODY_S, 0.7 * BODY_S, -0.06 * BODY_S));
    const v0 = gL.clone().sub(A0), v1 = side.clone().sub(A0), l0 = v0.length(), l1 = v1.length();
    const q = new THREE.Quaternion().setFromUnitVectors(v0.clone().normalize(), v1.clone().normalize()), qs = new THREE.Quaternion().slerp(q, relL);
    gL.copy(A0).add(v0.normalize().applyQuaternion(qs).multiplyScalar(Math.max(l0 + (l1 - l0) * relL, 0.18 * BODY_S))); } // v23: running — top hand lets go, swings by the side
  if (rel > 0) gR.lerp(toW(V(0.12 * BODY_S, 0.72 * BODY_S, -0.02)), rel); // bottom hand lets go, drops to the hip
  const st = sc.arm || (sc.arm = { L: {}, R: {} }); if (sc.first) { st.L = {}; st.R = {}; }
  armIK(sc, 'L', gL, hq, dirW(V(...(fr.poleL || [0.6, 0.7, 0.3]))), dt, st.L, 1 - Math.min(1, relL * 2));
  armIK(sc, 'R', gR, hq, dirW(V(...(fr.poleR || [-0.5, -0.6, 0.4]))), dt, st.R, 1 - Math.min(1, rel * 2));
  // legs: planted feet (IK), knees point over toes
  for (const s of ['L', 'R']) { const f = s === 'L' ? p.fL : p.fR, heel = s === 'R' ? p.heelR : (p.heelL || 0); const tgt = toW(V(f[0] * BODY_S, (f[1] + heel) * BODY_S, f[2] * BODY_S));
    const fwd = dirW(V(Math.sin(f[3]), 0, Math.cos(f[3]))); twoBone(B['thigh' + s], B['shin' + s], B['foot' + s], tgt, fwd.clone().add(dirW(V(0, 0.3, 0))));
    const yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), f[3]); const gq = new THREE.Quaternion(); g.getWorldQuaternion(gq); setWorldQuat(B['foot' + s], gq.multiply(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -heel * 4))); }
  // head: look at the ball / contact point (eyes level-ish)
  if (lookAtWorld) { B.head.updateWorldMatrix(true, false); const hw = new THREE.Vector3().setFromMatrixPosition(B.head.matrixWorld); B.head.getWorldQuaternion(_q);
    const cur = V(0, 0, 1).applyQuaternion(_q).normalize(), des = lookAtWorld.clone().sub(hw).normalize(); const dq = new THREE.Quaternion().setFromUnitVectors(cur, des); dq.slerp(new THREE.Quaternion(), 0.25 * (1 - 0.8 * (fr.headStill || 0))); /* v19: still head = full turn to the ball */
    setWorldQuat(B.neck, _q2.copy(dq).multiply(B.neck.getWorldQuaternion(new THREE.Quaternion())).slerp(B.neck.getWorldQuaternion(new THREE.Quaternion()), 0.6));
    B.head.getWorldQuaternion(_q); const cur2 = V(0, 0, 1).applyQuaternion(_q).normalize(); const dq2 = new THREE.Quaternion().setFromUnitVectors(cur2, des); /* head finishes the turn: eyes on the ball / bowler */ { /* roll-free: keep the head's up near world-up (minimal-arc turns let it roll sideways and laid the ears flat) */
      const zA = des.clone(), xA = V(0, 0, 1).cross(zA).normalize(), yA = zA.clone().cross(xA); const qL = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
      setWorldQuat(B.head, dq2.multiply(_q).slerp(qL, 0.8)); } }
  // ears: rest flop (left more upright, right leaning out) + springs driven by head acceleration
  B.head.updateWorldMatrix(true, false); const hp = new THREE.Vector3().setFromMatrixPosition(B.head.matrixWorld);
  const vel = sc.first ? new THREE.Vector3() : hp.clone().sub(sc.prevHead).divideScalar(Math.max(1e-3, dt)); const acc = sc.first ? new THREE.Vector3() : vel.clone().sub(sc.prevVel).divideScalar(Math.max(1e-3, dt));
  sc.prevHead.copy(hp); sc.prevVel.copy(vel); sc.first = false; B.head.getWorldQuaternion(_q); const aL = acc.clone().applyQuaternion(_q.clone().invert());
  // ears hang from the head but stay ~60% world-upright (stiff bases, floppy tips) so a forward lean doesn't lay them flat;
  // springs (head acceleration, clamped) make the tips trail the motion instead of fanning out sideways.
  const upL = new THREE.Vector3(0, 0, 1).applyQuaternion(_q.clone().invert()); const qUp = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), upL), 0.5);
  const ex = sc.expr || autoExpr(fr), E = EXPR[ex] || EXPR.focus; updateLids(sc, E, dt, tt0());
  const restL = [-0.10, -0.18, -0.45], restR = [0.03, 0.05, 0.12]; const tt = performance.now() / 1000; // viewer-left (char R) tall & straight; viewer-right (char L) leans out and flops at the tip (never mirrored)
  for (const s of ['L', 'R']) { const sp = sc.ears[s], rest = s === 'L' ? restL : restR;
    for (let i = 0; i < 3; i++) { const e = sp[i], gain = 0.0018 * (i + 1), lim = 0.18 + 0.08 * i;
      const ev = E.ear, twitch = ev.still ? 0 : Math.sin(tt * 2.1 + i * 0.7 + (s === 'L' ? 0 : 1.3)) * 0.025 * (i + 1); const tx = Math.max(-lim, Math.min(lim, aL.z * gain)) + fr.earDroop * (0.35 + 0.25 * i) + ev.back * (0.3 + 0.2 * i) + (i === 1 && s === ev.kink ? 0.7 : 0), tz = Math.max(-lim * 0.5, Math.min(lim * 0.5, -aL.x * gain * 0.5)) + twitch + ev.up * (s === 'L' ? -1 : 1) * 0.5 * 0.12 * (i + 1) * (s === 'L' && i === 2 ? 2.5 : 1);
      const k = E.ear.up > 0 ? 140 : 60, c = E.ear.up > 0 ? 9 : 10; e.vx += (k * (tx - e.ox) - c * e.vx) * dt; e.vz += (k * (tz - e.oz) - c * e.vz) * dt; e.ox += e.vx * dt; e.oz += e.vz * dt;
      const droopSide = fr.earDroop * (s === 'L' ? -0.3 : 0.3), bone = B[`ear${s}${i}`]; bone.rotation.set(e.ox, 0, rest[i] + e.oz + droopSide * (i === 0 ? 1 : 0.5), 'XYZ');
      if (i === 0) bone.quaternion.premultiply(qUp); } }
  B.root.updateMatrixWorld(true);
}

// ---------- puffy cartoon pads + gloves (shared by both batters) ----------
// Bone-local frame of shin: +Y up the leg (toward knee), -Y toward ankle, +Z = front of the leg (character faces +Z).
export function addBattingKit(bones, grad, opts = {}) {
  const kit = [];
  // §4.6 / §12.4: off-white #F4F0E7 pads, ribs #D8D0C0 recess, straps #C9B89A, buckles on the OUTSIDE of the leg; spec only on kit
  const padMat = charToon(TOK.pad, { shade: TOK.padShade, spec: 0.25 }), recess = charToon(TOK.rib, { shade: 0xb5ab98 });
  const strapMat = charToon(opts.strap || TOK.strap, { shade: 0xa3926f }), buckleMat = charToon(TOK.buckle, { spec: 1.0, shade: 0x5d574e }), padOl = toonOutline(TOK.padLine, 0.0045);
  const cuff = opts.cuff || ORANGE, gloveMat = charToon(TOK.pad, { shade: TOK.padShade }), palmMat = charToon(TOK.leather, { shade: 0xa89a80, spec: 0.5 }), cuffMat = charToon(cuff, {}), glOl = toonOutline(TOK.padLine, 0.004);
  const add = (grp, geo, mat, pos, rot, scl, ol = true) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl); grp.add(m); if (ol) { const o = new THREE.Mesh(geo, padOl); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.copy(m.scale); grp.add(o); } return m; };
  // ribs merged into ONE mesh per pad (7 fat cane bolsters, each catches its own ramp band) -> fewer draw calls than before
  const N = 7, ribs = [];
  for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 2.5, r = 0.066, g = new THREE.CapsuleGeometry(0.0245, 0.17, 4, 10); g.scale(1, 1, 1.12); g.rotateY(a); g.translate(Math.sin(a) * r, -0.11, Math.cos(a) * r + 0.014); ribs.push(g); }
  const ribGeo = mergeGeometries(ribs);
  for (const s of ['L', 'R']) {
    const out = s === 'L' ? 1 : -1; // outside of leg = +X on left leg, -X on right
    const pad = new THREE.Group(); pad.name = 'pad' + s;
    add(pad, ribGeo, padMat, null);
    add(pad, new THREE.CylinderGeometry(0.066, 0.062, 0.2, 16, 1, true, -1.4, 2.8), recess, [0, -0.11, 0.004], null, null, false);
    add(pad, new THREE.CapsuleGeometry(0.034, 0.1, 4, 12), padMat, [0, 0.0, 0.062], [0, 0, Math.PI / 2], [1, 1, 1.1]); // chunky knee roll
    add(pad, new THREE.SphereGeometry(0.06, 14, 10), padMat, [0, 0.065, 0.05], null, [1.08, 0.92, 0.62]); // thigh flap
    add(pad, new THREE.SphereGeometry(0.052, 14, 8), padMat, [0, -0.218, 0.078], null, [1.08, 0.5, 0.78]); // instep flap
    // two straps round the back of the calf + buckles on the outside
    for (const y of [-0.05, -0.16]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 5, 18, Math.PI * 1.15), strapMat); st.rotation.set(Math.PI / 2, 0, Math.PI * 0.925); st.position.set(0, y, 0.0); pad.add(st);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.022), buckleMat); bk.position.set(0.071 * out, y, 0.0); pad.add(bk); }
    bones['shin' + s].add(pad); kit.push(pad);
    // glove: cloth back + leather palm + 3 sausage finger rolls + thumb guard on the inside + cuff band
    const gl = new THREE.Group(); gl.name = 'glove' + s;
    const palmG = new THREE.SphereGeometry(0.05, 14, 10); const palm = new THREE.Mesh(palmG, gloveMat); palm.scale.set(1.0, 0.85, 1.05); palm.position.set(0, -0.025, 0.004);
    const palmO = new THREE.Mesh(palmG, glOl); palmO.scale.copy(palm.scale); palmO.position.copy(palm.position);
    const lp = new THREE.Mesh(palmG, palmMat); lp.scale.set(0.84, 0.72, 0.6); lp.position.set(0, -0.026, -0.016);
    const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.04, 0.032, 12), cuffMat); cf.position.set(0, 0.022, 0); cf.scale.set(1.15, 1, 1.15); cf.name = 'cuff';
    gl.add(palm, palmO, lp, cf);
    for (let i = 0; i < 3; i++) { const fn = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.024, 3, 8), gloveMat); fn.position.set((i - 1) * 0.02, -0.06, 0.03); fn.rotation.x = 0.5; gl.add(fn); }
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.02, 3, 6), gloveMat); th.position.set(-0.044 * out, -0.026, 0.024); th.rotation.z = 0.6 * out; gl.add(th);
    
    bones['hand' + s].add(gl); kit.push(gl);
  }
  return kit;
}

// ---------- materials ----------
// fur: lit / art-directed shade band / sky-tinted rim; no specular on fur (§4.7). Group order: fur, accent, eyes, catchlights.
const FUR_SETS = {};
export function furMats(kind, lit, shade, rim) {
  const k = kind + (lit || ''); if (FUR_SETS[k]) return FUR_SETS[k];
  const P = kind === 'orange' ? [TOK.furLit, TOK.furShade, TOK.furRim, 0.5] : kind === 'oat' ? [TOK.oat, TOK.oatShade, 0xf1e8dd, 0.35] : [TOK.white, TOK.whiteShade, TOK.whiteRim, 0.3];
  const L = lit || P[0], Sh = shade || P[1];
  const fur = charToon(L, { shade: Sh, rim: rim || P[2], rimK: P[3], vc: true, sss: kind === 'orange' ? 0x4a1000 : 0x140c08 });
  const acc = kind === 'orange' ? fur : charToon(kind === 'white' ? 0xf2dcd6 : 0xd8ccbf, { shade: kind === 'white' ? 0xd2b9b2 : 0xb1a493, vc: true });
  return FUR_SETS[k] = [fur, acc, new THREE.MeshBasicMaterial({ color: 0x3a2318 }), new THREE.MeshBasicMaterial({ color: 0xe9cdb8 })];
}
// sphere-transferred head normals (one clean face-shadow shape) + vertex-colour AO under ears / chin / arms / feet (§12.2)
function shapeNormalsAndAO(geo, W) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, col = new Float32Array(n * 3), v = new THREE.Vector3();
  const C = new THREE.Vector3(0, 1.1975, 0), A = [0.1624, 0.1375, 0.1305];
  const earB = ['L', 'R'].map(s => W(`ear${s}0`)), shB = ['L', 'R'].map(s => W(`upperArm${s}`)), occ = [0.66, 0.56, 0.5];
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i);
    const ex = v.x / A[0], ey = (v.y - C.y) / A[1], ez = v.z / A[2], e = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (Math.abs(e - 1) < 0.07 && v.y < 1.325) { const nx = ex / A[0], ny = ey / A[1], nz = ez / A[2], l = Math.hypot(nx, ny, nz) || 1; nor.setXYZ(i, nx / l, ny / l, nz / l); }
    let f = 0; const bump = (d, r) => Math.max(0, 1 - d / r);
    f = Math.max(f, 0.75 * bump(Math.abs(v.y - 1.06), 0.05) * (Math.hypot(v.x, v.z) < 0.14 ? 1 : 0)); // chin / neck pinch
    for (const b of earB) f = Math.max(f, 0.6 * bump(v.distanceTo(b), 0.06));
    for (const b of shB) f = Math.max(f, 0.55 * bump(Math.hypot(v.x - b.x, v.y - b.y + 0.04, v.z - b.z), 0.08)); // armpit
    f = Math.max(f, 0.7 * bump(v.y, 0.06)); // under feet
    const grad = 0.86 + 0.14 * Math.min(1, Math.max(0, v.y / 1.0)); // deeper toward the feet, full #FF5408 on the upper body / head
    for (let c = 0; c < 3; c++) col[i * 3 + c] = grad * (1 + (occ[c] - 1) * f); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); nor.needsUpdate = true;
}
// ---------- bat v2: swept blade mesh (toe roll, rounded edges, spine hump, bow, sloped shoulders), one unwrapped
// livery+grain atlas, a ribbed-grip texture. 3 draws (blade, grip, outline). Dimensions = sim bat (0.108 x 0.56 blade, 0.32 handle).
import { BAT_SHAPE, BAT_UV, batAtlasCanvas, gripCanvas, spineDepth } from './bats.js';
const BAT_TEX = {};
function batTextures(id) { if (BAT_TEX[id]) return BAT_TEX[id]; if (typeof document === 'undefined') return null;
  const a = new THREE.CanvasTexture(batAtlasCanvas(id, 256, 1024)); a.colorSpace = THREE.SRGBColorSpace; a.anisotropy = 4;
  const gr = new THREE.CanvasTexture(gripCanvas(id)); gr.colorSpace = THREE.SRGBColorSpace; gr.wrapS = gr.wrapT = THREE.RepeatWrapping; gr.repeat.set(1, 4);
  return BAT_TEX[id] = { a, gr }; }
const BLADE_TOP = -0.19, BLADE_LEN = 0.56, HALF_W = 0.054;
export function bladeGeometry(id) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, KF = 12, KE = 4, rows = [];
  const NR = 40; for (let i = 0; i <= NR; i++) rows.push(i / NR); // t: 0 toe .. 1 shoulder
  const pos = [], uv = [];
  const sec = (t) => {
    let a = HALF_W, d = spineDepth(S, t), e = S.edge * (0.9 + 0.1 * Math.min(1, t / 0.05));
    const toe = Math.min(1, t / 0.022); a *= 0.86 + 0.14 * Math.sqrt(toe);
    const sh = Math.max(0, (t - 0.9) / 0.1); if (sh > 0) { const q = sh * sh * (3 - 2 * sh); /* smooth sloped shoulders */ a = a * (1 - q) + 0.021 * q; d = d * (1 - q) + 0.036 * q; e = e * (1 - q) + 0.034 * q; }
    const bow = 0.004 * Math.sin(Math.PI * t), zf = x => e * 0.42 + 0.0025 * (1 - (x / a) ** 2) + bow, zb = x => -(e * 0.58 + (d - e) * Math.pow(Math.max(0, 1 - (x / a) ** 2), 1.4)) + bow;
    const out = [], r = Math.min(0.006, e * 0.2);
    for (let i = 0; i <= KF; i++) { const x = -a + 2 * a * i / KF; out.push([x * (i === 0 || i === KF ? 0.985 : 1), zf(x), BAT_UV.face[0] + (BAT_UV.face[1] - BAT_UV.face[0]) * i / KF]); }
    for (let i = 1; i < KE; i++) { const q = i / KE; out.push([a + r * Math.sin(Math.PI * q), zf(a) * (1 - q) + zb(a) * q, BAT_UV.edgeA[0] + (BAT_UV.edgeA[1] - BAT_UV.edgeA[0]) * q]); }
    for (let i = 0; i <= KF; i++) { const x = a - 2 * a * i / KF; out.push([x * (i === 0 || i === KF ? 0.985 : 1), zb(x), BAT_UV.back[0] + (BAT_UV.back[1] - BAT_UV.back[0]) * i / KF]); }
    for (let i = 1; i <= KE; i++) { const q = i / KE; out.push(i === KE ? [-a * 0.985, zf(-a), 1] : [-a - r * Math.sin(Math.PI * q), zb(-a) * (1 - q) + zf(-a) * q, BAT_UV.edgeB[0] + (BAT_UV.edgeB[1] - BAT_UV.edgeB[0]) * q]); }
    return out; };
  const toeY = BLADE_TOP - BLADE_LEN;
  const cap = sec(0).map(([x, z, u]) => [x * 0.7, z * 0.45, u]), M = cap.length; for (const [x, z, u] of cap) { pos.push(x, toeY - 0.006, z); uv.push(u, 0); }
  for (const t of rows) for (const [x, z, u] of sec(t)) { pos.push(x, toeY + BLADE_LEN * t, z); uv.push(u, t); }
  const R = rows.length + 1, idx = [];
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < M - 1; c++) { const a = r * M + c, b = a + 1, d = a + M, e2 = d + 1; idx.push(a, d, b, b, d, e2); }
  const ci = pos.length / 3; pos.push(0, toeY - 0.008, 0); uv.push(0.2, 0); for (let c = 0; c < M - 1; c++) idx.push(ci, c + 1, c);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal, mid = M + Math.floor(rows.length / 2) * M + Math.floor(KF / 2); if (n.getZ(mid) < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; } g.computeVertexNormals(); }
  return g; }
export function buildBat(scale = 1, id = 'hopaburra') {
  const bat = new THREE.Group(); bat.userData.id = id; const T = batTextures(id);
  const bladeMat = charToon(0xffffff, { shade: 0xccbca8, spec: 0.35, unique: true }); if (T) bladeMat.map = T.a; else bladeMat.color.setHex(TOK.willow);
  const gripMat = charToon(0xffffff, { shade: 0x8c8c94, spec: 0.25, unique: true }); if (T) gripMat.map = T.gr; else gripMat.color.setHex(TOK.grip);
  const bg = bladeGeometry(id), blade = new THREE.Mesh(bg, bladeMat); blade.name = 'blade';
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0168, 0.32, 14, 1), gripMat); handle.position.y = -0.03; handle.name = 'grip';
  const bo = new THREE.Mesh(bg, toonOutline(TOK.batLine, 0.0035)); bo.name = 'bladeOutline';
  bat.add(blade, handle, bo); Object.assign(bat.userData, { blade, grip: handle, outline: bo });
  if (scale !== 1) bat.scale.setScalar(scale);
  return bat; }
export function restyleBat(bat, id) { if (!bat || !bat.userData.blade || bat.userData.id === id) return; bat.userData.id = id; const T = batTextures(id), bl = bat.userData.blade;
  const g = bladeGeometry(id); bl.geometry.dispose(); bl.geometry = g; bat.userData.outline.geometry = g;
  if (T) { bl.material.map = T.a; bat.userData.grip.material.map = T.gr; bl.material.needsUpdate = true; bat.userData.grip.material.needsUpdate = true; } }
// bat brand = blade atlas + grip texture + per-bat profile (replaces the old face-sticker box)
export function setBatLivery(THREE_, sc, id) { if (!sc || !sc.bat || sc._batId === id) return; sc._batId = id; restyleBat(sc.bat, id); }

// ---------- expressions: lids in BODY colour (eyes only — no brows/mouth), ears art-directed per event (§4.4, §4.5) ----------
// up = upper-lid angle (-1.45 fully open … 0 closed), lo = lower-lid angle (1.45 open … 0 closed), tilt = inner-corner slant
export const EXPR = {
  open:      { up: -1.40, lo: 1.40, tilt: 0,     ear: { up: 0, back: 0, still: false } },
  focus:     { up: -0.85, lo: 1.15, tilt: 0.18,  ear: { up: 0, back: 0, still: true } },   // head-still discipline: ears settle
  wince:     { up: -0.30, lo: 0.55, tilt: -0.25, ear: { up: 0, back: 0.15, still: true, kink: 'L' } }, // edge / hit on pad
  celebrate: { up: -1.45, lo: 0.45, tilt: -0.1,  ear: { up: 1, back: 0, still: false } },   // sweet spot / boundary: smiling eyes, ears spring up & out
  out:       { up: -0.45, lo: 1.30, tilt: -0.3,  ear: { up: 0, back: 0.1, still: false } },
};
const tt0 = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
export function autoExpr(fr) { const ph = fr.phase || '';
  if (fr.earDroop > 0.2) return 'out';
  if (/celebration/.test(ph)) return 'celebrate';
  if (/beaten/.test(ph) || fr.buzz > 0.3) return 'wince';
  if (/admire/.test(ph)) return 'celebrate';
  if (/contact|follow/.test(ph)) return 'focus';
  if (/running/.test(ph)) return 'open';
  return 'focus'; }
export function setExpression(sc, name) { sc.expr = name || null; }
function addEyelids(bones, furMat) {
  const head = bones.head; head.updateWorldMatrix(true, false); const hw = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld);
  const lids = {}, mk = (top) => { const g = new THREE.SphereGeometry(0.0225, 14, 7, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2); g.scale(1.4, 0.9, 0.66); g.rotateZ(0.16 * (top ? 1 : 1) * 0);
    const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const gu = mk(true), gl = mk(false);
  for (const k of [1, -1]) { const s = k > 0 ? 'L' : 'R';
    for (const [nm, g] of [['up', gu], ['lo', gl]]) { const piv = new THREE.Object3D(); piv.position.set(0.052 * k - hw.x, 1.195 - hw.y, 0.137 - hw.z); piv.userData.k = k; const m = new THREE.Mesh(g, furMat); m.frustumCulled = false; piv.add(m); head.add(piv); lids[nm + s] = piv; } }
  return lids; }
function updateLids(sc, E, dt, t) { if (!sc.lids) return; const c = sc.exprCur, a = 1 - Math.exp(-dt * 18);
  c.up += (E.up - c.up) * a; c.lo += (E.lo - c.lo) * a; c.tilt += (E.tilt - c.tilt) * a;
  const blinkPh = (t % 3.7) / 3.7, blink = blinkPh > 0.965 ? Math.sin((blinkPh - 0.965) / 0.035 * Math.PI) : 0; // ~120 ms blink every 3.7 s
  for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1;
    sc.lids['up' + s].rotation.set(c.up * (1 - blink), 0, -c.tilt * k + 0.16 * k);
    sc.lids['lo' + s].rotation.set(c.lo * (1 - blink * 0.4), 0, c.tilt * k * 0.5 + 0.16 * k); } }
