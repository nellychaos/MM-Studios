// FROZEN v22 reference copy (for before/after sheets only). Scout v21 "single-mesh": ONE continuous skinned body (SDF -> surface nets -> smoothed + re-projected), same 33-bone rig and
// bone names as scout.js so applyFrame()/anim.js drive it unchanged. Eyes only (small almond, no nose), solid #FF5408 (no white,
// no catchlights), no headband/helmet, no neck ring, shorter neck. Pads/gloves/bat = separate attached meshes, merged per material.
// Toggle in game: ?scoutmesh=1   (old procedural model stays the default)
import * as THREE from 'three';
import { BODY_S } from './anim.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addBattingKit, buildBat, furMats, toonGradient, EXPR, OUTLINE_LIGHT } from './scout.js';
import { toonOutline } from './toon.js';

export const MESH_NECK = 0.045; // head bone sits 4.5 cm lower than the original bind (old v21 drop = 3.5 cm)
const BONES = [
  ['root', null, [0, 0, 0]], ['hips', 'root', [0, 0.48, 0]], ['spine', 'hips', [0, 0.14, 0]], ['chest', 'spine', [0, 0.18, 0]], ['neck', 'chest', [0, 0.16, 0]], ['head', 'neck', [0, 0.05 - MESH_NECK, 0]], ['headTop', 'head', [0, 0.27, 0]],
  ...['L', 'R'].flatMap(s => { const k = s === 'L' ? 1 : -1; return [
    [`ear${s}0`, 'head', [0.055 * k, 0.22, -0.01]], [`ear${s}1`, `ear${s}0`, [0, 0.14, 0]], [`ear${s}2`, `ear${s}1`, [0, 0.14, 0]], [`ear${s}3`, `ear${s}2`, [0, 0.13, 0]],
    [`shoulder${s}`, 'chest', [0.12 * k, 0.09, 0.0]], [`upperArm${s}`, `shoulder${s}`, [0.035 * k, 0, 0]], [`lowerArm${s}`, `upperArm${s}`, [0, -0.23, 0]], [`hand${s}`, `lowerArm${s}`, [0, -0.22, 0]], [`handEnd${s}`, `hand${s}`, [0, -0.06, 0]],
    [`thigh${s}`, 'hips', [0.09 * k, -0.03, 0]], [`shin${s}`, `thigh${s}`, [0, -0.23, 0]], [`foot${s}`, `shin${s}`, [0, -0.21, 0]], [`toe${s}`, `foot${s}`, [0, -0.03, 0.1]] ]; }) ];

export function useScoutMesh() { try { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('scoutmesh') !== '0'; } catch (e) { return true; } } // default ON (v21, Nelson picked face C); ?scoutmesh=0 = old procedural model
const GEO_CACHE = new Map();

// ---------- SDF helpers ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function cone(a, b, ra, rb) { const ba = b.clone().sub(a), L2 = ba.lengthSq();
  return (x, y, z) => { const px = x - a.x, py = y - a.y, pz = z - a.z; const h = Math.max(0, Math.min(1, (px * ba.x + py * ba.y + pz * ba.z) / L2));
    return Math.hypot(px - ba.x * h, py - ba.y * h, pz - ba.z * h) - (ra + (rb - ra) * h); }; }
function ellip(c, r) { return (x, y, z) => { const qx = (x - c.x) / r[0], qy = (y - c.y) / r[1], qz = (z - c.z) / r[2], k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / r[0], qy / r[1], qz / r[2]); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; }; }
// torso: original teardrop lathe profile; the part above the shoulders is compressed (shorter neck, no stalk)
const PROF = [[0, 0.18], [0.105, 0.20], [0.175, 0.26], [0.208, 0.34], [0.206, 0.42], [0.190, 0.52], [0.162, 0.62], [0.135, 0.72], [0.108, 0.82], [0.082, 0.91], [0.058, 0.98], [0.045, 1.05], [0.038, 1.10], [0, 1.12]]
  .map(([r, y]) => [r, y > 0.82 ? 0.82 + (y - 0.82) * 0.85 : y]);
function torso(x, y, z) { const q = Math.hypot(x, z / 0.88), y0 = PROF[0][1], y1 = PROF[PROF.length - 1][1];
  if (y <= y0) return Math.hypot(q, y0 - y); if (y >= y1) return Math.hypot(q, y - y1);
  let i = 0; while (PROF[i + 1][1] < y) i++; const t = (y - PROF[i][1]) / (PROF[i + 1][1] - PROF[i][1]);
  // Catmull-Rom radius (smooth gradient -> no cel-shade banding at profile knots)
  const r = j => PROF[Math.max(0, Math.min(PROF.length - 1, j))][0], p0 = r(i - 1), p1 = r(i), p2 = r(i + 1), p3 = r(i + 2), t2 = t * t, t3 = t2 * t;
  const R = Math.max(0, 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)); return (q - R) * 0.9; }

// rabbit-face variants (Nelson: "more alien than rabbit"): '' = v21 current, A subtle, B medium, C stronger
export const FACE = { '': 0, '0': 0, A: 0.4, B: 0.7, C: 1.0 };
const faceParam = () => { try { return new URLSearchParams(location.search).get('face') || 'C'; } catch (e) { return 'C'; } }; // default C; ?face=0 = pre-rabbit v21 face
export function buildScoutMesh(opts = {}) {
  const fk = FACE[opts.face != null ? opts.face : faceParam()] || 0;
  const bones = {}, list = [];
  for (const [n, p, o] of BONES) { const b = new THREE.Bone(); b.name = n; b.position.set(...o); bones[n] = b; list.push(b); if (p) bones[p].add(b); }
  // sculpt/bind in an A-pose (arms out, legs slightly apart) so limbs never fuse with the body; anims set identity = arms down, as before
  const SCULPT = { upperArmL: [0, 0, 0.785], upperArmR: [0, 0, -0.785], thighL: [0, 0, 0.10], thighR: [0, 0, -0.10] };
  // shoulder correction helpers (not in sc.bones, so anim.js never touches them): child of shoulder at the arm socket,
  // driven every frame to HALF the upper-arm rotation (from the sculpt pose) -> deltoid/armpit skin rotates instead of linearly collapsing
  const helpers = {}; for (const s of ['L', 'R']) { const h = new THREE.Bone(); h.name = `shoulderFix${s}`; h.position.copy(bones[`upperArm${s}`].position); bones[`shoulder${s}`].add(h); helpers[s] = h; list.push(h); bones[h.name] = h; }
  for (const n in SCULPT) bones[n].rotation.set(...SCULPT[n]);
  for (const s of ['L', 'R']) helpers[s].rotation.set(...SCULPT[`upperArm${s}`]);
  bones.root.updateMatrixWorld(true);
  const W = n => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld), idx = n => list.indexOf(bones[n]);
  const chainY = ['hips', 'spine', 'chest', 'neck', 'head'].map(n => [n, W(n).y]);
  const along = y => { for (let i = 0; i < chainY.length - 1; i++) if (y <= chainY[i + 1][1] || i === chainY.length - 2) { const t = Math.max(0, Math.min(1, (y - chainY[i][1]) / (chainY[i + 1][1] - chainY[i][1]))); return [[chainY[i][0], 1 - t], [chainY[i + 1][0], t]]; } };
  const ckey = fk + '|' + (opts.cell || 0.022); let G = GEO_CACHE.get(ckey); if (!G) { G = (() => { // geometry is identical per variant: build once, share (fielders/umpires/bowlers)
  const hc = W('head').clone().add(new THREE.Vector3(0, 1.1975 - 1.01, 0)); // head centre (old 1.1975 rel. to old head bone 1.01)
  const HR = [0.168, 0.1375 * (1 - 0.12 * fk), 0.138]; hc.y -= 0.1375 * 0.06 * fk; // shorter, less domed cranium (top comes down; chin stays)
  // primitives: [sdf, weightsFn(x,y,z), blendK]
  const P = [];
  const sock = ['L', 'R'].map(s => [s, W(`upperArm${s}`)]);
  P.push([torso, (x, y, z) => { const w = along(y); for (const [s, c] of sock) { const d = Math.hypot(x - c.x, y - c.y, z - c.z), u = Math.max(0, 1 - d / 0.13), k = u * u * (3 - 2 * u) * 0.45; if (k > 0) { w.forEach(e => e[1] *= 1 - k); w.push([`shoulderFix${s}`, k]); } } return w; }, 0]);
  P.push([ellip(new THREE.Vector3(0, 0.42, 0.098), [0.108, 0.159, 0.062]), (x, y) => along(y), 0.04]);
  P.push([ellip(hc, HR), () => [['head', 1]], 0.045]);
  P.push([ellip(new THREE.Vector3(0, 0.30, -0.20 - 0.035 * fk), [0.055 + 0.012 * fk, 0.055 + 0.012 * fk, 0.055 + 0.01 * fk]), () => [['hips', 1]], 0.03]); // tail: bigger, sits proud of the bum
  if (fk > 0) { // rabbit cues: round cheek pads + soft muzzle bulge (no nose), all head-rigid
    for (const k of [1, -1]) P.push([ellip(new THREE.Vector3(0.085 * k, hc.y - 0.055, hc.z + 0.065), [0.072 * fk + 0.01, 0.058 * fk + 0.01, 0.06 * fk + 0.01]), () => [['head', 1]], 0.05]);
    P.push([ellip(new THREE.Vector3(0, hc.y - 0.062, hc.z + HR[2] - 0.028), [0.075 * fk + 0.01, 0.045 * fk + 0.008, 0.05 * fk + 0.01]), () => [['head', 1]], 0.045]); }
  for (const s of ['L', 'R']) {
    const e0 = W(`ear${s}0`); P.push([ellip(new THREE.Vector3(e0.x, e0.y - 0.02, e0.z), [0.046, 0.034, 0.038]), () => [[`ear${s}0`, 0.6], ['head', 0.4]], 0.03]);
    P.push([cone(W(`shoulder${s}`), W(`upperArm${s}`), 0.034, 0.04), () => [[`shoulderFix${s}`, 0.55], [`shoulder${s}`, 0.3], ['chest', 0.15]], 0.014]);
    { const a = W(`upperArm${s}`), b = W(`lowerArm${s}`), ab = b.clone().sub(a), L2 = ab.lengthSq();
      // shoulder stretch correction: the top third of the upper arm shares weight with the shoulder + chest so the deltoid stretches instead of bunching
      P.push([cone(a, b, 0.052, 0.042), (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - a.x) * ab.x + (y - a.y) * ab.y + (z - a.z) * ab.z) / L2)), u = 1 - Math.min(1, t / 0.45), w = u * u * (3 - 2 * u) * 0.55;
        return [[`upperArm${s}`, 1 - w], [`shoulderFix${s}`, w]]; }, 0.014]); }
    P.push([cone(W(`lowerArm${s}`), W(`hand${s}`), 0.043, 0.038), () => [[`lowerArm${s}`, 1]], 0.025]);
    const h = W(`hand${s}`), he = W(`handEnd${s}`); P.push([ellip(h.clone().lerp(he, 0.4), [0.044, 0.046, 0.042]), () => [[`hand${s}`, 1]], 0.02]);
    const th = W(`thigh${s}`); P.push([ellip(new THREE.Vector3(th.x, th.y + 0.02, th.z), [0.071, 0.061, 0.068]), () => [['hips', 0.45], [`thigh${s}`, 0.55]], 0.04]);
    P.push([cone(W(`thigh${s}`), W(`shin${s}`), 0.072, 0.058), () => [[`thigh${s}`, 1]], 0.03]);
    P.push([cone(W(`shin${s}`), W(`foot${s}`), 0.056, 0.048), () => [[`shin${s}`, 1]], 0.025]);
    const f = W(`foot${s}`); P.push([ellip(new THREE.Vector3(f.x, f.y - 0.01, f.z + 0.055), [0.048, 0.028, 0.105]), () => [[`foot${s}`, 1]], 0.025]);
  }
  const sdf = (x, y, z) => { let d = P[0][0](x, y, z); for (let i = 1; i < P.length; i++) d = smin(d, P[i][0](x, y, z), P[i][2]); return d; };
  // eyes: almond, a bit larger / wider / lower with the variant, pressed onto the real face surface (raymarch along -z)
  const eyeS = 0.0165 * (1 + 0.28 * fk), eyeX = 0.05 + 0.014 * fk, eyeY = hc.y - 0.004 - 0.016 * fk; let eyeZ = 0.3; while (eyeZ > 0 && sdf(eyeX, eyeY, eyeZ) > 0) eyeZ -= 0.0005;
  if (fk > 0) for (const k of [1, -1]) P.push([ellip(new THREE.Vector3(eyeX * k, eyeY + eyeS * 0.62, eyeZ - 0.004), [eyeS * 1.55, eyeS * 0.42, eyeS * 0.55]), () => [['head', 1]], 0.012 + 0.004 * fk]); // soft orange upper-lid fold
  const body = surfaceNets(sdf, [-0.46, -0.07, -0.30], [0.46, 1.36, 0.26], opts.cell || 0.022);
  // smooth skin weights: soft-min over primitive distances, each primitive contributing its own bone weights
  const pos = body.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const ds = P.map(p => p[0](x, y, z)), dm = Math.min(...ds); const acc = {};
    ds.forEach((d, j) => { const w = Math.exp(-(d - dm) / 0.016); if (w < 0.02) return; for (const [b, bw] of P[j][1](x, y, z)) acc[b] = (acc[b] || 0) + w * bw; });
    const top = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 4), tot = top.reduce((a, b) => a + b[1], 0);
    top.forEach(([b, w], j) => { si[i * 4 + j] = idx(b); sw[i * 4 + j] = w / tot; }); }
  body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // ears: original leaf shapes (thin, need more resolution than the SDF grid), same draw call as the body
  const parts = [body], eyes = [];
  const skinRigid = (g, fn) => { g.deleteAttribute('uv'); const c = g.attributes.position.count, a = new Uint16Array(c * 4), w = new Float32Array(c * 4), v = new THREE.Vector3();
    for (let i = 0; i < c; i++) { v.fromBufferAttribute(g.attributes.position, i); fn(v).forEach(([b, x], j) => { a[i * 4 + j] = idx(b); w[i * 4 + j] = x; }); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); return g; };
  for (const s of ['L', 'R']) { const base = W(`ear${s}0`), ch = [0, 1, 2, 3].map(i => [`ear${s}${i}`, W(`ear${s}${i}`).y]), len = ch[3][1] - base.y, k = s === 'L' ? 1 : -1;
    const tall = s === 'R', wMax = (tall ? 0.049 : 0.060) * (1 - 0.06 * fk), L2 = len * (tall ? 1.08 : 0.97) * (1 + 0.16 * fk), peak = tall ? 0.42 : 0.55, leaf = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; const w = t < peak ? Math.pow(Math.sin(Math.PI / 2 * t / peak), 0.8) : Math.pow(Math.cos(Math.PI / 2 * (t - peak) / (1 - peak)), 0.65); leaf.push(new THREE.Vector2(0.011 + wMax * w, t * L2)); } leaf[12].x = 0.003;
    const ear = new THREE.LatheGeometry(leaf, 12); ear.scale(1, 1, 0.34);
    { const ep = ear.attributes.position; for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i), t = y / L2; let zz = z - 0.9 * x * x / wMax, xx = x; if (!tall && t > 0.62) { const u = (t - 0.62) / 0.38; xx += k * 0.045 * (1 - 0.5 * fk) * u * u; zz += 0.022 * u * u; } ep.setXYZ(i, xx, y, zz); } }
    ear.rotateZ(-k * 0.10 * fk * (tall ? 0.6 : 1)); /* slight outward tilt, still upright */ ear.translate(base.x, base.y - 0.01, base.z); ear.computeVertexNormals();
    parts.push(skinRigid(ear, v => { for (let i = 0; i < 3; i++) if (v.y <= ch[i + 1][1] || i === 2) { const t = Math.max(0, Math.min(1, (v.y - ch[i][1]) / (ch[i + 1][1] - ch[i][1]))); return [[ch[i][0], 1 - t], [ch[i + 1][0], t]]; } })); }
  // eyes: small almond disks pressed onto the face (dark only — no catchlights / no white)
  for (const k of [1, -1]) { const e = new THREE.SphereGeometry(eyeS, 12, 8); e.scale(1.5, 0.66, 0.42); e.rotateY((0.34 + 0.16 * fk) * k); e.rotateZ(0.22 * k); e.translate(eyeX * k, eyeY, eyeZ - 0.001); e.computeVertexNormals(); eyes.push(skinRigid(e, () => [['head', 1]])); }
  const strip = g => { for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(a)) g.deleteAttribute(a); return g.index ? g : g; };
  const geo = mergeGeometries([mergeGeometries(parts.map(strip)), mergeGeometries(eyes.map(strip))], true);
  shadeAO(geo, W, hc, HR, fk);
  // armpit fill: pose-space morph (one per side) sliding side-chest skin out toward the arm; driven by how far the arm hangs down
  { const ps = geo.attributes.position, bodyN = geo.groups[0].count ? geo.groups[0] : null, M = { L: new Float32Array(ps.count * 3), R: new Float32Array(ps.count * 3) };
    for (const [s, c] of sock) { const k = s === 'L' ? 1 : -1, a = M[s];
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i) * k, y = ps.getY(i), z = ps.getZ(i); if (x < 0.04 || x > c.x * k + 0.01 || Math.abs(z) > 0.09) continue;
        const dy = c.y - y; if (dy < 0.0 || dy > 0.22) continue; const fy = Math.sin(Math.PI * dy / 0.22), fz = 1 - Math.abs(z) / 0.09; a[i * 3] = k * 0.022 * fy * fz * fz; } }
    geo.morphAttributes.position = [new THREE.Float32BufferAttribute(M.L, 3), new THREE.Float32BufferAttribute(M.R, 3)]; geo.morphTargetsRelative = true; }
  geo.groups[1].materialIndex = 2; // furMats() order: fur, accent, eyes, catchlights
  return { geo, eyeX, eyeY, eyeZ, eyeS }; })(); GEO_CACHE.set(ckey, G); } const { geo, eyeX, eyeY, eyeZ, eyeS } = G;
  const mats = furMats('orange'), eyeMat = mats[2];
  const mesh = new THREE.SkinnedMesh(geo, mats); mesh.add(bones.root); const skel = new THREE.Skeleton(list); mesh.bind(skel); mesh.frustumCulled = false;
  const outline = new THREE.SkinnedMesh(geo, toonOutline(OUTLINE_LIGHT, 0.0036, true)); outline.bind(skel, mesh.bindMatrix); outline.frustumCulled = false; outline.name = 'scoutOutline';
  for (const b of list) b.quaternion.identity(); bones.root.updateMatrixWorld(true);
  const qA = { L: new THREE.Quaternion().setFromEuler(new THREE.Euler(...SCULPT.upperArmL)), R: new THREE.Quaternion().setFromEuler(new THREE.Euler(...SCULPT.upperArmR)) };
  const _dn = new THREE.Vector3(); mesh.updateMorphTargets(); outline.updateMorphTargets(); let fixFrame = -1; const fix = (r) => { const f = r.info.render.frame; if (f === fixFrame) return; fixFrame = f;
    ['L', 'R'].forEach((s, j) => { const q = bones[`upperArm${s}`].quaternion; helpers[s].quaternion.copy(qA[s]).slerp(q, 0.5); helpers[s].updateMatrixWorld(true);
      const down = -_dn.set(0, -1, 0).applyQuaternion(q).y, ang = Math.acos(Math.max(-1, Math.min(1, down))); mesh.morphTargetInfluences[j] = outline.morphTargetInfluences[j] = Math.max(0, Math.min(1, 1 - ang / 0.785)); }); skel.update(); };
  mesh.onBeforeRender = fix; outline.onBeforeRender = fix; // after renderer's own skeleton.update(); ~2 slerps + 1 bone-texture upload per frame
  const group = new THREE.Group(); group.add(mesh, outline); group.userData.scoutMesh = true;
  const lids = opts.lids !== false && !opts.creamAccents ? addLids(bones, mats[0], new THREE.Vector3(eyeX, eyeY, eyeZ), eyeS / 0.0165, 0.34 + 0.16 * fk) : null;
  const bat = buildBat(); group.add(bat);
  const kit = opts.kit !== false ? addBattingKit(bones, toonGradient(), opts).map(mergeByMaterial) : [];
  const ears = { L: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })), R: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })) };
  bones.root.scale.setScalar(BODY_S); bones.root.updateMatrixWorld(true); let first = true;
  return { group, mesh, bones, bat, kit, ears, lids, source: 'mesh', expr: null, exprCur: { up: EXPR.open.up, lo: EXPR.open.lo, tilt: 0 }, prevHead: new THREE.Vector3(), prevVel: new THREE.Vector3(), get first() { return first; }, set first(v) { first = v; } };
}

// ---------- surface nets (dual contouring-lite), then Laplacian smooth + project back onto the SDF ----------
function surfaceNets(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, N = nx * ny * nz;
  const F = new Float32Array(N), I = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const cell = new Int32Array(N).fill(-1), P = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], co = [...Array(8)].map((_, c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = co.map(([a, b, c]) => F[I(i + a, j + b, k + c)]); let m = 0; for (const x of v) if (x < 0) m++; if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, c = 0; for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += co[a][0] + (co[b][0] - co[a][0]) * t; sy += co[a][1] + (co[b][1] - co[a][1]) * t; sz += co[a][2] + (co[b][2] - co[a][2]) * t; c++; }
    cell[I(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  const T = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[I(i, j, k)] < 0;
    const q = (c0, c1, c2, c3, flip) => { if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return; if (flip) T.push(c0, c2, c1, c0, c3, c2); else T.push(c0, c1, c2, c0, c2, c3); };
    if (a !== (F[I(i + 1, j, k)] < 0)) q(cell[I(i, j - 1, k - 1)], cell[I(i, j, k - 1)], cell[I(i, j, k)], cell[I(i, j - 1, k)], !a);
    if (a !== (F[I(i, j + 1, k)] < 0)) q(cell[I(i - 1, j, k - 1)], cell[I(i - 1, j, k)], cell[I(i, j, k)], cell[I(i, j, k - 1)], !a);
    if (a !== (F[I(i, j, k + 1)] < 0)) q(cell[I(i - 1, j - 1, k)], cell[I(i, j - 1, k)], cell[I(i, j, k)], cell[I(i - 1, j, k)], !a); }
  // smooth + project
  const nv = P.length / 3, nb = [...Array(nv)].map(() => new Set()); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { nb[T[t + e]].add(T[t + (e + 1) % 3]); nb[T[t + e]].add(T[t + (e + 2) % 3]); }
  const grad = (x, y, z, e = 0.002) => [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)].map(g => g / (2 * e));
  for (let it = 0; it < 3; it++) { const Q = P.slice();
    for (let v = 0; v < nv; v++) { let sx = 0, sy = 0, sz = 0; for (const u of nb[v]) { sx += P[u * 3]; sy += P[u * 3 + 1]; sz += P[u * 3 + 2]; } const c = nb[v].size || 1; Q[v * 3] = P[v * 3] * 0.4 + sx / c * 0.6; Q[v * 3 + 1] = P[v * 3 + 1] * 0.4 + sy / c * 0.6; Q[v * 3 + 2] = P[v * 3 + 2] * 0.4 + sz / c * 0.6; }
    for (let v = 0; v < nv; v++) { const x = Q[v * 3], y = Q[v * 3 + 1], z = Q[v * 3 + 2], d = f(x, y, z), g = grad(x, y, z), g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1; const s = it === 2 ? 1 : 0.6;
      P[v * 3] = x - s * d * g[0] / g2; P[v * 3 + 1] = y - s * d * g[1] / g2; P[v * 3 + 2] = z - s * d * g[2] / g2; } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(T); geo.computeVertexNormals();
  // orientation check: normals must point along +grad
  let agree = 0; const nr = geo.attributes.normal; for (let v = 0; v < nv; v += 17) { const g = grad(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); agree += Math.sign(g[0] * nr.getX(v) + g[1] * nr.getY(v) + g[2] * nr.getZ(v)); }
  if (agree < 0) { const ix = geo.index.array; for (let t = 0; t < ix.length; t += 3) { const s = ix[t]; ix[t] = ix[t + 1]; ix[t + 1] = s; } geo.computeVertexNormals(); }
  // final normals from the analytic gradient (cel shading wants clean bands, not facet noise)
  for (let v = 0; v < nv; v++) { const g = grad(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), l = Math.hypot(...g) || 1; nr.setXYZ(v, g[0] / l, g[1] / l, g[2] / l); }
  return geo; }

// vertex-colour AO + depth gradient (same recipe as scout.js §12.2) and a single clean sphere-shaded head
function shadeAO(geo, W, hc, HR, fk = 0) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, col = new Float32Array(n * 3), v = new THREE.Vector3(), occ = [0.66, 0.56, 0.5];
  const earB = ['L', 'R'].map(s => W(`ear${s}0`)), shB = ['L', 'R'].map(s => W(`shoulder${s}`));
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i);
    const ex = v.x / HR[0], ey = (v.y - hc.y) / HR[1], ez = (v.z - hc.z) / HR[2], e = Math.hypot(ex, ey, ez);
    if (Math.abs(e - 1) < 0.08 && v.y > hc.y - 0.07 + 0.09 * fk) { const a = Math.min(1, (v.y - (hc.y - 0.07 + 0.09 * fk)) / 0.10), nx = ex / HR[0], ny = ey / HR[1], nz = ez / HR[2], l = Math.hypot(nx, ny, nz) || 1;
      const ox = nor.getX(i), oy = nor.getY(i), oz = nor.getZ(i), mx = ox + (nx / l - ox) * a, my = oy + (ny / l - oy) * a, mz = oz + (nz / l - oz) * a, ml = Math.hypot(mx, my, mz) || 1; nor.setXYZ(i, mx / ml, my / ml, mz / ml); }
    const bump = (d, r) => Math.max(0, 1 - d / r); let f = 0;
    f = Math.max(f, 0.0 * bump(Math.abs(v.y - (hc.y - 0.135)), 0.045) * (Math.hypot(v.x, v.z) < 0.13 ? 1 : 0));
    for (const b of earB) f = Math.max(f, 0.55 * bump(v.distanceTo(b), 0.06));
    for (const b of shB) f = Math.max(f, 0.22 * bump(Math.hypot(v.x - b.x, v.y - b.y + 0.07, v.z - b.z), 0.12));
    f = Math.max(f, 0.7 * bump(v.y + 0.03, 0.06));
    const g = 0.86 + 0.14 * Math.min(1, Math.max(0, v.y)); for (let c = 0; c < 3; c++) col[i * 3 + c] = g * (1 + (occ[c] - 1) * f); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); nor.needsUpdate = true; }

// eyelids in body colour (expressions/blink from scout.js updateLids), sized to the smaller almond eyes
function addLids(bones, furMat, eye, sc = 1, eyeRY = 0.34) {
  const head = bones.head; head.updateWorldMatrix(true, false); const hw = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld), lids = {};
  const mk = top => { const g = new THREE.SphereGeometry(0.018 * sc, 12, 6, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2); g.scale(1.5, 0.72, 0.58); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  const gu = mk(true), gl = mk(false);
  for (const k of [1, -1]) { const s = k > 0 ? 'L' : 'R';
    for (const [nm, g] of [['up', gu], ['lo', gl]]) { const piv = new THREE.Object3D(); piv.position.set(eye.x * k - hw.x, eye.y - hw.y, eye.z - 0.004 - hw.z); piv.rotation.y = eyeRY * k; const m = new THREE.Mesh(g, furMat); m.frustumCulled = false; piv.add(m); head.add(piv); lids[nm + s] = piv; } }
  return lids; }

// collapse a kit group (pad / glove) into one mesh per material: same look, ~55% fewer draw calls
function mergeByMaterial(grp) {
  grp.updateMatrix(); const by = new Map(); grp.children.slice().forEach(m => { if (!m.isMesh) return; m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    const key = m.material.uuid; if (!by.has(key)) by.set(key, { mat: m.material, geos: [], name: '' }); const e = by.get(key); e.geos.push(g.index ? g.toNonIndexed() : g); if (m.name) e.name = m.name; grp.remove(m); });
  for (const { mat, geos, name } of by.values()) { const mm = new THREE.Mesh(mergeGeometries(geos), mat); if (name) mm.name = name; grp.add(mm); }
  return grp; }
