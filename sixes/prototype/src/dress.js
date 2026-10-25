// Scout Sixes: the game's own meshes on the shared rig, as the Grok build had them on the old rabbit (REGRESSION-AUDIT.md):
// the keeper's team gloves on both paws, the ball in the bowler's paw until the release, and the umpire's dress (Test: a long white
// coat and black trousers; white-ball: the format's shirt colour). The dress is skinned in the body's bind space, like src/cast3d.js.
import * as THREE from 'three';
import { castMaterials, rigTouch } from './rig.js';

const bodyOf = R => { let b = null; R.root.traverse(o => { if (!b && o.isSkinnedMesh && o.name.startsWith('Scout_Body')) b = o; }); return b; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// the keeper's gloves: team blue (fielders.js TEAM) on handL and handR, a little past the wrist, with the outline on desktop.
// Phones: both gloves as one skinned mesh on the body's skeleton (2 draw calls -> 1, the draw-call budget), the same size and place
export function keeperGloves(R, colour = 0x2f5fd8, shade = 0x1f3f95) {
  const M = castMaterials(), geo = new THREE.SphereGeometry(0.052, 10, 8), mat = M.toon(null); mat.color.setHex(colour);
  const out = [], body = rigTouch() ? bodyOf(R) : null;
  if (body && body.skeleton) { const sk = body.skeleton, local = new THREE.Matrix4().compose(V(0, 0.07, 0.015), new THREE.Quaternion(), V(1, 1.1, 0.85)), parts = [], SI = [], SW = [];
    for (const s of ['L', 'R']) { const i = sk.bones.findIndex(b => b.name === 'hand' + s); if (i < 0) continue;
      const g = geo.clone(); g.applyMatrix4(body.bindMatrixInverse.clone().multiply(sk.boneInverses[i].clone().invert()).multiply(local)); // into the body's bind space, on that paw
      for (let k = 0; k < g.attributes.position.count; k++) { SI.push(i, 0, 0, 0); SW.push(1, 0, 0, 0); } parts.push(g); }
    if (parts.length === 2) { const g = new THREE.BufferGeometry(), P = [], N = [], I = []; let base = 0;
      for (const p of parts) { P.push(...p.attributes.position.array); N.push(...p.attributes.normal.array); for (let k = 0; k < p.index.count; k++) I.push(p.index.getX(k) + base); base += p.attributes.position.count; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
      const m = new THREE.SkinnedMesh(g, mat); m.name = 'keeper_gloves'; m.frustumCulled = false; m.bind(sk, body.bindMatrix); body.parent.add(m); out.push(m); return out; } }
  for (const s of ['L', 'R']) { const b = R.bones['hand' + s]; if (!b) continue; const g = new THREE.Mesh(geo, mat); g.position.set(0, 0.07, 0.015); g.scale.set(1, 1.1, 0.85); g.frustumCulled = false;
    if (!rigTouch()) { const h = new THREE.Mesh(geo, M.hull); h.scale.setScalar(1.12); g.add(h); } b.add(g); out.push(g); }
  return out;
}

// the ball in the bowler's paw (the venue's ball colour), on the prop socket; the caller shows it until the release
export function ballInPaw(R, colour) {
  const s = R.socket || R.bones.handR; if (!s) return null;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshToonMaterial({ color: colour }));
  m.position.set(0, 0.02, 0.02); m.frustumCulled = false; s.add(m); return m;
}

// the umpire's dress in the bind pose (model units: the hips at y 0.40, the chest at 0.72, the arms hanging at x +-0.14 to 0.27).
// One skinned mesh: the coat on hips, spine and chest; sleeves on the upper arms; trousers on the shins. Colours from a 3-texel palette.
const KEYS = ['coat', 'sleeve', 'trouser'];
// the coat's rings, measured on the body's bind pose plus about 2 cm: [y, x radius, front depth, back depth] (the front is +z)
const COAT = [[0.16, 0.276, 0.278, 0.232], [0.24, 0.294, 0.286, 0.242], [0.34, 0.297, 0.276, 0.236], [0.44, 0.286, 0.248, 0.222], [0.54, 0.272, 0.232, 0.212],
  [0.64, 0.218, 0.198, 0.168], [0.72, 0.178, 0.192, 0.186], [0.8, 0.134, 0.176, 0.18], [0.87, 0.094, 0.164, 0.17], [0.9, 0.05, 0.1, 0.1]];
function rings(R, seg) { // a closed-top tube through the rings, open at the hem
  const P = [], I = []; R.forEach(([y, rx, zf, zb]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); P.push(rx * sn, y, c * (c >= 0 ? zf : zb)); } });
  for (let r = 0; r + 1 < R.length; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } // outward faces (the toon is front-sided, the outline hull back-sided)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
export function umpireDress(R, colours) {
  const body = bodyOf(R); if (!body || !body.skeleton) return null;
  const sk = body.skeleton, bi = n => { const i = sk.bones.findIndex(b => b.name === n); if (i < 0) throw new Error('dress: no bone ' + n); return i; };
  const bind = n => { const m = sk.boneInverses[bi(n)].clone().invert(); return V().setFromMatrixPosition(m); };
  const P = [], U = [], SI = [], SW = [], I = []; let base = 0;
  function add(geo, key, skin) { // skin(v) -> [[boneIndex, weight], ...]
    const pos = geo.attributes.position, idx = geo.index, v = V(), u = (KEYS.indexOf(key) + 0.5) / KEYS.length;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); P.push(v.x, v.y, v.z); U.push(u, 0.5); const w = skin(v); SI.push(w[0][0], w[1] ? w[1][0] : 0, 0, 0); SW.push(w[0][1], w[1] ? w[1][1] : 0, 0, 0); }
    for (let i = 0; i < idx.count; i++) I.push(idx.getX(i) + base); base += pos.count; geo.dispose();
  }
  // the coat: hips below 0.45, then a blend to the spine and the chest, so it bends with the trunk
  const coat = rings(COAT, rigTouch() ? 14 : 20);
  const H = bi('hips'), Sp = bi('spine'), Ch = bi('chest'), lin = (a, b, y) => Math.max(0, Math.min(1, (y - a) / (b - a)));
  add(coat, 'coat', v => { const t1 = lin(0.45, 0.6, v.y), t2 = lin(0.64, 0.76, v.y); return t2 > 0 ? [[Ch, t2], [Sp, 1 - t2]] : [[Sp, t1], [H, 1 - t1]]; });
  // a tube from bone a's joint to bone b's joint (extended by ext at the top), on bone a
  const tube = (a, b, r0, r1, key, ext = 0) => { const p0 = bind(a), p1 = bind(b), d = p1.clone().sub(p0), L = d.length(), dir = d.clone().normalize(), top = p0.clone().addScaledVector(dir, -ext);
    const g = new THREE.CylinderGeometry(r0, r1, L + ext, rigTouch() ? 8 : 10, 1, false), q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dir);
    g.applyMatrix4(new THREE.Matrix4().compose(top.clone().addScaledVector(dir, (L + ext) / 2), q, V(1, 1, 1))); const k = bi(a); add(g, key, () => [[k, 1]]); };
  for (const s of ['L', 'R']) { tube('upperArm' + s, 'lowerArm' + s, 0.086, 0.07, 'sleeve', 0.02); tube('shin' + s, 'foot' + s, 0.095, 0.082, 'trouser', 0.01); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); g.computeVertexNormals();
  const data = new Uint8Array(KEYS.length * 4), tex = new THREE.DataTexture(data, KEYS.length, 1, THREE.RGBAFormat), M = castMaterials(), mat = M.toon(tex);
  const meshes = [new THREE.SkinnedMesh(g, mat)]; if (!rigTouch()) meshes.push(new THREE.SkinnedMesh(g, M.hull));
  const group = new THREE.Group(); group.name = 'umpire_dress'; for (const m of meshes) { m.frustumCulled = false; m.bind(sk, body.bindMatrix); group.add(m); }
  body.parent.add(group);
  // set({ coat, sleeve, trouser }) as hex numbers (the format's dress, src/formats.js umpire)
  function set(c) { KEYS.forEach((k, i) => { const col = new THREE.Color(c[k] ?? 0xff00ff).convertLinearToSRGB(); data.set([Math.round(col.r * 255), Math.round(col.g * 255), Math.round(col.b * 255), 255], i * 4); }); tex.needsUpdate = true; }
  set(Object.assign({ coat: 0xf4f1ea, sleeve: 0xf4f1ea, trouser: 0x26262a }, colours || {}));
  return { group, set };
}
