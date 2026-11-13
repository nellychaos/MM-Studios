// Scout Swing club models (swing-clubs, 2026-11-13): every club is one mesh with one material, built once from data and cached.
// The same head, hosel, shaft and grip draw in Scout's paws, on the club picker's beauty card and in the bag's set pictures.
// Presentation only: nothing here touches the sim, the rules or the club numbers (CLUBS.md, sim.js CLUBS and SETS).
//
// Head frame (the scout.js clubSpec frame): x toward the target, y up, z toward the toe; the origin is at the heel end of the
// leading edge and the sole sits on y = 0. Loft leans the face back from the leading edge; lie and shaft lean come from clubSpec.
//
// One draw call per club: the parts (head, face, badge, brand mark, hosel, ferrule, shaft, grip, cap) are merged into one geometry.
// Each vertex carries its colour, its finish (mr: metalness, roughness, clearcoat) and a detail code (det: u, v, kind) that the
// fragment shader turns into face grooves, wood score lines, grip texture, carbon weave, a milled putter face or a brand mark.
// Detail lines fade to their average where they are smaller than a pixel (fwidth), so they do not shimmer at the game's camera.
import * as THREE from 'three';

const DEG = Math.PI / 180, C = s => new THREE.Color(s), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the brand marks, one per set (parodies; NAMES.md). The putter carries the set's mark too ----
export const BRAND = { starter: 'PLINK', 'tour-blade': 'TWITCHUNO', 'gold-forged': 'LOPMA' };
// the detail kinds (det.z)
const K = { none: 0, grooves: 1, score: 2, grip: 3, weave: 4, milled: 5, textLight: 6, textDark: 7, textGold: 8 };

// ---- the brand atlas: each set's mark on its own row of a small canvas (alpha only) ----
let ATLAS = null; const ROWS = Object.keys(BRAND);
function atlas() { if (ATLAS || typeof document === 'undefined') return ATLAS;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64 * ROWS.length; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ROWS.forEach((k, i) => { const t = BRAND[k]; let px = 46; g.font = `800 ${px}px Barlow, "Arial Black", Arial, sans-serif`; while (g.measureText(t).width > 480 && px > 20) { px -= 2; g.font = `800 ${px}px Barlow, "Arial Black", Arial, sans-serif`; } g.fillText(t, 256, 64 * i + 33); });
  ATLAS = new THREE.CanvasTexture(cv); ATLAS.flipY = false; ATLAS.anisotropy = 4; ATLAS.generateMipmaps = true; return ATLAS; }
const atlasRow = set => Math.max(0, ROWS.indexOf(set));

// ---- image light: a small HDR panorama made in code (no file). 'studio' is a grey room with three soft boxes for the previews;
// 'outdoor' is sky over grass for play, so chrome reads as chrome on every course and at every time of day ----
const ENVS = {}, ENV_SCALE = 2.5;   // stored at 1 / 2.5 and given back by envMapIntensity, so the soft boxes stay brighter than white
function envTex(kind) { if (ENVS[kind]) return ENVS[kind];
  const W = 256, H = 128, d = new Uint8Array(W * H * 4), st = kind === 'studio', SC = ENV_SCALE, enc = v => { v = Math.min(1, Math.max(0, v / SC)); return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)); };
  for (let j = 0; j < H; j++) { const v = 1 - (j + .5) / H, el = (v - .5) * Math.PI;   // el: elevation, +90 deg at the top row
    for (let i = 0; i < W; i++) { const az = (i + .5) / W * Math.PI * 2; let r, g, b;
      if (st) { const k = .16 + .1 * Math.max(0, Math.sin(el)); r = g = b = k; if (el < 0) { r = g = b = .07 + .05 * (1 + Math.sin(el)); }
        const box = (a0, e0, wa, we, I) => { const da = Math.abs(((az - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), de = Math.abs(el - e0); const m = sstep(wa, wa * .7, da) * sstep(we, we * .7, de); r += I * m; g += I * m; b += I * m * .98; };
        box(.6, .75, .55, .32, 7); box(2.4, .25, .3, .45, 3.2); box(4.4, .35, .22, .5, 2.2); box(3.4, 1.35, 1.2, .25, 1.6); }
      else { if (el >= 0) { const t = Math.pow(1 - el / (Math.PI / 2), 3); r = lerp(.42, 1.25, t); g = lerp(.62, 1.3, t); b = lerp(1.05, 1.35, t);
          const sun = Math.max(0, Math.cos(az - 2.2) * Math.cos(el - .7)); const s = Math.pow(sun, 64) * 30 + Math.pow(sun, 6) * .6; r += s; g += s * .95; b += s * .85; }
        else { const t = Math.min(1, -el / .5); r = lerp(.5, .2, t); g = lerp(.55, .26, t); b = lerp(.42, .12, t); } }
      const o = (j * W + i) * 4; d[o] = enc(r); d[o + 1] = enc(g); d[o + 2] = enc(b); d[o + 3] = 255; } }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;   // 8-bit sRGB, light / ENV_SCALE: every phone can filter it (iOS cannot filter float textures)
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return ENVS[kind] = t; }

// ---- the one material (two: play and studio, the same shader) ----
const DETAIL = `
uniform sampler2D tBrand; varying vec3 vMR; varying vec3 vDet;
float clubStripe(float x, float w) { float fw = fwidth(x), f = fract(x), e = max(fw, 1e-4);
  float s = smoothstep(.5 - w * .5 - e, .5 - w * .5 + e, f) - smoothstep(.5 + w * .5 - e, .5 + w * .5 + e, f);
  return mix(s, w, clamp(fw * 1.6 - .4, 0., 1.)); }
void clubDetail(inout vec3 c, inout float r) { float t = floor(vDet.z + .5); vec2 p = vDet.xy;
  if (t < .5) return;
  if (t < 1.5) { float zone = step(0., p.x) * step(p.x, 1.) * step(2.2, p.y); float g = clubStripe(p.y / 3.6, .26) * zone;
    float blast = .5 + .5 * sin(p.x * 900. + p.y * 37.) * sin(p.y * 811.); c *= 1. - .5 * g; r += .28 * g + .05 * blast * zone; return; }
  if (t < 2.5) { float zone = step(0., p.x) * step(p.x, 1.); float g = clubStripe(p.y / 4.2, .1) * zone; c *= 1. - .35 * g; r += .1 * g; return; }
  if (t < 3.5) { float a = clubStripe((p.x + p.y) / 2.4, .32), b = clubStripe((p.x - p.y) / 2.4, .32); float g = max(a, b); c *= 1. - .4 * g; r += .08 * g; return; }
  if (t < 4.5) { vec2 q = p / 2.4, f = fract(q); float ck = mod(floor(q.x) + floor(q.y), 2.); float s = ck > .5 ? f.x : f.y;
    float fw = fwidth(q.x) + fwidth(q.y), k = mix(.6 + .8 * sin(s * 3.1416), 1., clamp(fw * 2. - .5, 0., 1.)); c *= mix(.55, 1.25, ck > .5 ? k * .5 : k * .5 + .25); return; }
  if (t < 5.5) { float g = clubStripe(length(p - vec2(0., -70.)) / .8, .45); c *= 1. - .16 * g; r += .14 * g; return; }
  float a = texture2D(tBrand, p).a; vec3 tc = t < 6.5 ? vec3(.92) : t < 7.5 ? vec3(.025) : vec3(.95, .7, .25); c = mix(c, tc, a); r = mix(r, t < 7.5 ? .45 : .2, a); }
`;
const MATS = {};
export function clubMaterial(kind = 'play') { if (MATS[kind]) return MATS[kind];
  const studio = kind === 'studio', m = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: .06,
    envMap: envTex(studio ? 'studio' : 'outdoor'), envMapIntensity: (studio ? 1 : .8) * ENV_SCALE });
  m.onBeforeCompile = sh => { sh.uniforms.tBrand = { value: atlas() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mr; attribute vec3 det; varying vec3 vMR; varying vec3 vDet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR = mr; vDet = det;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat clubR = 0.;' + DETAIL)
      .replace('#include <color_fragment>', '#include <color_fragment>\nclubR = vMR.y; clubDetail(diffuseColor.rgb, clubR);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(clubR, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * vMR.z;')); };
  m.customProgramCacheKey = () => 'mms-club-1'; return MATS[kind] = m; }

// ---- geometry: parts go into one buffer, each with its own colour, finish and detail ----
class Acc {
  constructor() { this.p = []; this.n = []; this.c = []; this.mr = []; this.d = []; this.i = []; this.count = 0; }
  // add a part: P, N arrays of Vector3; idx triangles; col/fin/det: one value or a function of the vertex index
  part(P, N, idx, col, fin, det) { const b = this.count, f = x => typeof x === 'function' ? x : () => x;
    const fc = f(col), ff = f(fin), fd = f(det || [0, 0, 0]);
    for (let k = 0; k < P.length; k++) { const p = P[k], n = N[k], c = fc(k), q = ff(k), d = fd(k); this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.mr.push(q[0], q[1], q[2] || 0); this.d.push(d[0], d[1], d[2]); }
    for (const x of idx) this.i.push(b + x); this.count += P.length; }
  // add a three.js geometry (non-indexed or indexed), transformed by M
  geo(g, M, col, fin, det) { if (M) g.applyMatrix4(M); if (!g.attributes.normal) g.computeVertexNormals(); const P = [], N = [], pa = g.attributes.position, na = g.attributes.normal;
    for (let k = 0; k < pa.count; k++) { P.push(V3(pa.getX(k), pa.getY(k), pa.getZ(k))); N.push(V3(na.getX(k), na.getY(k), na.getZ(k))); }
    const idx = g.index ? Array.from(g.index.array) : P.map((_, k) => k); this.part(P, N, idx, typeof col === 'function' ? k => col(P[k], k) : col, fin, typeof det === 'function' ? k => det(P[k], k) : det); g.dispose(); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('mr', new THREE.Float32BufferAttribute(this.mr, 3)); g.setAttribute('det', new THREE.Float32BufferAttribute(this.d, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
// a grid of rows x cols points (cols wrap when closed) with smooth normals from the grid itself; flip turns the triangles round
function gridPart(acc, G, closed, flip, col, fin, det) { const R = G.length, Cn = G[0].length, P = [], N = [], idx = [];
  const at = (i, j) => G[Math.max(0, Math.min(R - 1, i))][closed ? (j + Cn) % Cn : Math.max(0, Math.min(Cn - 1, j))];
  const pole = i => G[i].every(p => p.distanceToSquared(G[i][0]) < 1e-14);
  for (let i = 0; i < R; i++) for (let j = 0; j < Cn; j++) { const du = at(i, j + 1).clone().sub(at(i, j - 1)); let n = du.clone().cross(at(i + 1, j).clone().sub(at(i - 1, j)));
    if (n.lengthSq() < 1e-16 && (i === 0 || i === R - 1) && pole(i)) { // a pole: the sum of its fan's triangle normals
      const k = i === 0 ? 1 : i - 1, s = i === 0 ? 1 : -1, c0 = G[i][j]; n.set(0, 0, 0);
      for (let q = 0; q < Cn; q++) { const r0 = at(k, q), r1 = at(k, q + 1); n.add(r1.clone().sub(r0).cross(r0.clone().sub(c0).multiplyScalar(s))); } }
    if (n.lengthSq() < 1e-16) n = du.clone().cross(at(i + 2, j).clone().sub(at(i - 2, j)));
    if (n.lengthSq() < 1e-16) n.set(0, 1, 0);
    n.normalize(); if (flip) n.negate(); P.push(G[i][j]); N.push(n); }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < (closed ? Cn : Cn - 1); j++) { const a = i * Cn + j, b = i * Cn + (j + 1) % Cn, c = (i + 1) * Cn + j, d = (i + 1) * Cn + (j + 1) % Cn;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const ij = k => [Math.floor(k / Cn), k % Cn];
  acc.part(P, N, idx, typeof col === 'function' ? k => col(...ij(k)) : col, typeof fin === 'function' ? k => fin(...ij(k)) : fin, typeof det === 'function' ? k => det(...ij(k), P[k]) : det); }
// a tube along a profile of { p, r, c, f, tex } rows (repeat a point for a hard edge or a crisp colour line, r 0 closes an end).
// seg sides; c, f: the row's colour and finish (default dc, df); tex: the grip texture. shape(theta) scales the ring (a flat putter grip)
function tube(acc, prof, seg, dc, df, shape) { const G = [], ax = []; let up = null, along = 0; const S = [];
  for (let i = 0; i < prof.length; i++) { let t = null; for (let q = 1; q < prof.length && !t; q++) { const a = prof[Math.max(0, i - q)].p, b = prof[Math.min(prof.length - 1, i + q)].p; if (b.distanceToSquared(a) > 1e-12) t = b.clone().sub(a); } ax.push((t || V3(0, 1, 0)).normalize()); }
  for (let i = 0; i < prof.length; i++) { const t = ax[i]; if (!up) up = Math.abs(t.y) < .9 ? V3(0, 1, 0) : V3(1, 0, 0); up = up.sub(t.clone().multiplyScalar(up.dot(t))).normalize();
    const sd = t.clone().cross(up).normalize(), row = []; if (i) along += prof[i].p.distanceTo(prof[i - 1].p); S.push(along);
    for (let j = 0; j < seg; j++) { const th = j / seg * Math.PI * 2, k = shape ? shape(th) : 1; row.push(prof[i].p.clone().addScaledVector(up, Math.cos(th) * prof[i].r * k).addScaledVector(sd, Math.sin(th) * prof[i].r * k)); } G.push(row); }
  const rr = Math.max(...prof.map(q => q.r));
  gridPart(acc, G, true, false, i => prof[i].c || dc, i => prof[i].f || df, (i, j) => (prof[i].tex ? [j / seg * Math.PI * 2 * rr * 1000, S[i] * 1000, K.grip] : [0, 0, 0])); }
// a slab: a closed plan outline ({ x, z } points) raised from y0 to y1 with rounded top (bev) and bottom (botBev) edges and flat caps
function slab(acc, out0, y0, y1, bev, col, fin, det, botBev = bev * .5) { let A = 0; for (let k = 0; k < out0.length; k++) { const a = out0[k], b = out0[(k + 1) % out0.length]; A += a.x * b.z - b.x * a.z; }
  const out = A > 0 ? out0 : out0.slice().reverse(), n = out.length, nor = [];
  for (let k = 0; k < n; k++) { const a = out[(k - 1 + n) % n], b = out[(k + 1) % n], t = V3(b.x - a.x, 0, b.z - a.z).normalize(); nor.push(V3(t.z, 0, -t.x)); }   // outward
  const prof = [];
  for (let q = 0; q <= 3; q++) { const a = q / 3 * Math.PI / 2; prof.push([y0 + botBev * (1 - Math.cos(a)), -botBev * (1 - Math.sin(a))]); }
  for (let q = 0; q <= 4; q++) { const a = q / 4 * Math.PI / 2; prof.push([y1 - bev * (1 - Math.sin(a)), -bev * (1 - Math.cos(a))]); }
  const cen = out.reduce((s2, p) => s2.add(V3(p.x, 0, p.z)), V3(0, 0, 0)).multiplyScalar(1 / n);
  const rows = prof.map(([y, o]) => out.map((p, k) => V3(p.x + nor[k].x * o, y, p.z + nor[k].z * o)));
  const G = [rows[0].map(() => V3(cen.x, y0, cen.z)), ...rows, rows[0].map(() => V3(cen.x, y1, cen.z))];
  gridPart(acc, G, true, true, col, fin, det); }
// rounded-rectangle outline in a plane: centre (a, b), half sizes (ha, hb), corner radius r, n points per corner
const rrect = (a, b, ha, hb, r, n = 5) => { const P = []; for (const [cx, cy, a0] of [[ha - r, hb - r, 0], [-ha + r, hb - r, 90], [-ha + r, -hb + r, 180], [ha - r, -hb + r, 270]]) for (let k = 0; k <= n; k++) { const t = (a0 + k / n * 90) * DEG; P.push([a + cx + Math.cos(t) * r, b + cy + Math.sin(t) * r]); } return P; };
// a flat decal quad (a badge or a brand mark): corner o, edge vectors ex (text left to right), ey (text bottom to top), normal n
function decal(acc, o, ex, ey, n, col, fin, kind, set) { const P = [o.clone(), o.clone().add(ex), o.clone().add(ex).add(ey), o.clone().add(ey)], N = P.map(() => n.clone().normalize());
  const r = atlasRow(set), v0 = (r * 64 + 4) / (64 * ROWS.length), v1 = (r * 64 + 60) / (64 * ROWS.length), uv = [[.02, v1], [.98, v1], [.98, v0], [.02, v0]];
  const tri = ex.clone().cross(ey).dot(n) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; acc.part(P, N, tri, col, fin, k => [uv[k][0], uv[k][1], kind]); }

// ---- finishes: [metalness, roughness, clearcoat] ----
const FIN = { chrome: [1, .07, 0], satin: [.95, .26, 0], blast: [.9, .42, 0], paint: [0, .38, 1], gloss: [.05, .2, 1], rubber: [0, .78, 0], black: [.2, .3, .6], graphite: [.15, .32, 1] };
const finOf = (F, rough) => [Math.min(1, F.metal != null ? F.metal + .05 : .95), rough != null ? rough : F.rough, 0];

// ---- the heads ----
// woods and hybrids: horizontal rings (a plan outline per height) cut by the face, a curved surface with bulge and roll
function woodHead(acc, sp, set) { const F = sp.fin, { w, d, h } = sp, t = Math.tan(sp.loft * DEG), hyb = sp.fam === 'hybrid', drv = sp.id === 'D';
  const zc = sp.sw, yc = h * .5, Rb = hyb ? .5 : .3, Rr = hyb ? .5 : .3;
  const faceX = (y, z) => -(y - yc) * t - (z - zc) * (z - zc) / (2 * Rb) - (y - yc) * (y - yc) / (2 * Rr);
  const ym = h * (hyb ? .42 : .38), sole = .78;
  // plan at height y: centre, half sizes and exponents (squarer at the front, rounder at the back; a pear: the heel narrows at the back)
  const plan = y => { let k; if (y < ym) { const u = y / ym; k = lerp(sole, 1, Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)))); } else { const u = (y - ym) / (h - ym); k = Math.sqrt(Math.max(0, 1 - u * u)); }
    const a = d * .56 * k, top = Math.max(0, (y - ym) / (h - ym)); let cx = -d * .44 + top * d * (drv ? .2 : .14);
    if (y > ym) cx = Math.max(cx, faceX(y, zc) + .004 - a);   // every crown ring reaches past the face, so the crown closes on the face's top edge
    return { cx, cz: w * .5 + .002, a, b: w * .52 * k }; };
  const ringPt = (pl, th) => { const c = Math.cos(th), sn = Math.sin(th), n = c > 0 ? 3.2 : 2.2, r = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(sn), n), -1 / n);
    let x = pl.cx + pl.a * c * r, z = pl.cz + pl.b * sn * r;
    if (c < 0 && sn < 0) z = pl.cz + (z - pl.cz) * (1 - .22 * -c);   // the heel side narrows toward the back (a pear)
    if (c < 0) x -= (z - pl.cz) / Math.max(1e-6, pl.b) * .006 * -c;  // the back sweeps a little toward the toe
    return [x, z]; };
  const NY = drv ? 26 : 22, NA = drv ? 84 : 72, NF = 18, ys = [];
  for (let i = 0; i <= NY; i++) { const u = i / NY; ys.push(Math.min(h - .0012, h * (1 - Math.cos(Math.PI * u)) / 2)); }
  const ySole = h * (hyb ? .3 : .26); let ks = ys.findIndex(y => y > ySole); ys.splice(ks, 0, ySole, ySole); // a hard paint line between sole and crown
  const crossings = (pl, y) => { const g = th => { const [x, z] = ringPt(pl, th); return x - faceX(y, z); }, M = 360; let a = null, b = null;
    for (let k = 0; k < M; k++) { const t0 = (k / M - .5) * Math.PI * 2, t1 = ((k + 1) / M - .5) * Math.PI * 2, g0 = g(t0), g1 = g(t1);
      if (g0 <= 0 && g1 > 0 && a == null) { let lo = t0, hi = t1; for (let q = 0; q < 30; q++) { const md = (lo + hi) / 2; if (g(md) <= 0) lo = md; else hi = md; } a = lo; }
      if (g0 > 0 && g1 <= 0) { let lo = t0, hi = t1; for (let q = 0; q < 30; q++) { const md = (lo + hi) / 2; if (g(md) > 0) lo = md; else hi = md; } b = hi; } }
    return a != null && b != null ? [a, b] : null; };
  // body rows: from the face edge on the heel side, round the back, to the face edge on the toe side; trim columns at both ends
  const trim = .0028, body = [], faceRows = [], rowY = [], crossed = [];
  for (let i = 0; i < ys.length; i++) { const y = Math.min(h, Math.max(0, ys[i])), pl = plan(y), cr = pl.a > 1e-5 ? crossings(pl, y) : null; let th0 = 0, span = Math.PI * 2;
    if (cr) { th0 = cr[0]; let fa = cr[1] - cr[0]; if (fa < 0) fa += Math.PI * 2; span = Math.PI * 2 - fa; }
    // the long way round from the heel crossing: theta decreasing goes heel -> back -> toe
    const R0 = Math.max(.01, Math.hypot(pl.a, pl.b) * .5), dt = Math.min(span * .2, trim / R0), cols = [];
    const ths = [th0, th0 - dt, th0 - dt]; for (let k = 1; k < NA - 5; k++) ths.push(th0 - dt - (span - 2 * dt) * k / (NA - 5)); ths.push(th0 - span + dt, th0 - span + dt, th0 - span);
    for (const th of ths) { const [x, z] = ringPt(pl, th); cols.push(V3(x, y, z)); }
    body.push(cols); rowY.push(y); crossed.push(!!cr); if (cr) faceRows.push(i); }
  // the sole cap and the crown point: close the ends
  const cen = (row, y) => { const c = row.reduce((s, p) => s.add(p), V3(0, 0, 0)).multiplyScalar(1 / row.length); c.y = y; return c; };
  const solePl = body[0].map(p => p.clone()), lastR = body[body.length - 1], crownPt = lastR[0].clone().lerp(lastR[lastR.length - 1], .5);   // the crown closes on the face's top edge
  const sc = cen(solePl, 0), G = [body[0].map(() => sc.clone()), body[0].map(p => V3(lerp(sc.x, p.x, .6), 0, lerp(sc.z, p.z, .6))), ...body, body[0].map(() => crownPt)];
  const crown = C(F.crown), soleC = C(F.sole), acc2 = C(F.accent), nc = G[0].length, isSole = (i, j) => i <= ks + 2 || ((j < 2 || j > nc - 3) && crossed[i - 2]);   // the bare-metal trim round the face: only on rows that meet the face
  const colF = (i, j) => (isSole(i, j) ? soleC : crown);
  const finF = (i, j) => (isSole(i, j) ? [Math.min(1, F.metal + .3), .24, 0] : F.weave ? [.1, .14, 1] : [.05, Math.min(.5, F.rough + .08), 1]);
  const detF = (i, j, p) => (F.weave && !isSole(i, j) ? [p.x * 1000, p.z * 1000, K.weave] : [0, 0, 0]);
  gridPart(acc, G, false, false, colF, finF, detF);
  // the face: one row per body row that crosses it, from the heel crossing to the toe crossing, on the curved face
  const FG = [];
  for (const i of faceRows) { const r = body[i], A = r[0], B = r[r.length - 1], y = rowY[i], row = [];
    for (let k = 0; k <= NF; k++) { const z = lerp(A.z, B.z, k / NF); row.push(V3(faceX(y, z), y, z)); } row[0] = A.clone(); row[NF] = B.clone(); FG.push(row); }
  // close the face at the top and bottom rows with their mid point
  if (FG.length > 1) { const top = FG[FG.length - 1], bot = FG[0], mt = top[NF >> 1].clone(), mb = bot[NF >> 1].clone(); FG.push(top.map(p => p.clone().lerp(mt, .999))); FG.unshift(bot.map(p => p.clone().lerp(mb, .999)));
    const fc = C(F.face), z0 = zc - w * .26, z1 = zc + w * .26;
    gridPart(acc, FG, false, true, fc, [Math.min(1, F.metal + .25), .3, drv ? .4 : 0], (i, j, p) => [(p.z - z0) / (z1 - z0), (p.y - yc + h * .3) / Math.cos(sp.loft * DEG) * 1000, K.score]); }
  // crown alignment mark (accent), a sole badge with the brand, and a weight on the sole at the back
  const crownY = (x, z) => { for (let y = h; y > 0; y -= .0004) { const pl = plan(y), dx = (x - pl.cx) / Math.max(1e-5, pl.a), dz = (z - pl.cz) / Math.max(1e-5, pl.b); if (dx * dx + dz * dz < .92) return y; } return h * .9; };
  const mx = faceX(h * .85, zc) - .012, my = crownY(mx, zc) + .0004;
  slab(acc, rrect(mx - .004, zc, .0045, .0011, .0009, 3).map(([x, z]) => ({ x, z })), my - .0012, my + .0002, .0003, acc2, [.1, .3, 1], [0, 0, 0]);
  const so = cen(solePl, 0); decal(acc, V3(so.x + d * .14, -.0003, so.z - w * .22), V3(0, 0, w * .44), V3(-d * .14, 0, 0), V3(0, -1, 0), C(F.sole), [Math.min(1, F.metal + .3), .3, 0], set === 'gold-forged' ? K.textDark : K.textLight, set);
  const wz = so.z + w * .05, wx = so.x - d * .32; slab(acc, rrect(wx, wz, .007, .007, .0065, 4).map(([x, z]) => ({ x, z })), -.0006, .0016, .0005, acc2, [.9, .25, 0], [0, 0, 0], .0001);
  return { faceTop: h }; }

// irons and wedges: the face outline seen from the front (z toward the toe, y up), rings toward its centre for the face and the back;
// the back sits behind the face by a thickness that gives a cavity, a muscle back or a wedge flange
function ironHead(acc, sp, set) { const F = sp.fin, W = sp.fam === 'wedge', cav = F.kind === 'cavity', L = sp.len, t = Math.tan(sp.loft * DEG), cl = Math.cos(sp.loft * DEG);
  const kc = 1 / cl, H = (W ? .054 : .045 + (window.GolfSim.clubIndex(sp.id) - 3) * .0006) * (cav ? 1.03 : 1) * cl;   // vertical face height: the face's length (wedges longer) x cos(loft)
  const drop = W ? (sp.id === 'SW' ? .0042 : sp.id === 'LW' ? .0034 : .003) : .0012;              // bounce: the trailing edge sits below the leading edge
  const s = new THREE.Shape(), hz = .004, topH = H * (W ? .66 : .6);
  s.moveTo(hz, .0018); s.bezierCurveTo(L * .3, -.0006, L * .7, -.0006, L * .88, .0012);
  s.bezierCurveTo(L + .006, .003, L + (W ? .006 : .004), H * .55, L * .9, H * (W ? 1 : .98));
  s.bezierCurveTo(L * .84, H * 1.02, L * .78, H * 1.0, L * .72, H * .985);
  s.lineTo(L * .14, topH); s.bezierCurveTo(L * .06, topH * .98, .001, topH * .8, 0, topH * .5); s.bezierCurveTo(0, topH * .25, hz * .5, .004, hz, .0018);
  const NS = 96, out = s.getSpacedPoints(NS).slice(0, NS).map(p => [p.x, p.y]);   // [z, y]
  const cz = L * .5, cy = H * .42, FR = cav ? [0, .035, .1, .17, .17, .32, .52, .74, 1] : [0, .035, .1, .2, .36, .56, .78, 1];
  const ring = f => out.map(([z, y]) => [lerp(z, cz, f), lerp(y, cy, f)]);
  const faceX = y => -y * t;
  // thickness behind the face at (z, y), ring fraction f (0 = the outline) and outline point o
  const tSole = sp.t * (W ? 1.05 : cav ? 1 : .78), tTop = (cav ? .0062 : W ? .0064 : .0052) * kc;   // thicknesses are horizontal: x 1/cos(loft) keeps them square to the face
  const muscle = (z, y) => (W ? .0085 : cav ? .0075 : .0095) * kc * sstep(H * .78, H * .28, y) * (.85 + .15 * Math.sin(Math.PI * Math.min(1, Math.max(0, z / L))));
  const edgeT = (oz, oy) => { const bot = sstep(H * .22, 0, oy), top = sstep(H * .45, H * .8, oy) * (oz < L * .8 ? 1 : .4); return lerp(lerp(.009 * kc, tTop, top), tSole, bot); };
  const thick = (z, y, f, o, k) => { const e = edgeT(o[0], o[1]); if (cav) { const inner = (.0034 + .0058 * sstep(H * .5, H * .12, y)) * kc; return k <= 3 ? e : inner; }
    const m = Math.max(tTop, muscle(z, y) + tTop * .5); return lerp(e, m, sstep(0, .2, f)); };
  const faceRings = FR.map(f => ring(f)), backRings = FR.map((f, k) => ring(f).map(([z, y], j) => { const o = out[j], T = thick(z, y, f, o, k); const yy = k === 0 ? y - drop * sstep(H * .3, 0, y) : y; return V3(faceX(y) - T, yy, z); }));
  const FG = faceRings.map(r => r.map(([z, y]) => V3(faceX(y), y, z)));
  // the side wall (sole, toe, top line, heel): face outline -> rounded middle -> back outline
  const fo = FG[0], bo = backRings[0], SW = [fo, fo.map((p, j) => { const b = bo[j], m = p.clone().lerp(b, .5), oy = out[j][1], down = sstep(H * .2, 0, oy); m.y -= .0012 * down + drop * .5 * down; m.y += .0006 * sstep(H * .5, H * .9, oy); return m; }), bo];
  const body = C(F.body), face = C(F.face), acc2 = C(F.accent), fin = finOf(F), polish = [Math.min(1, F.metal + .05), Math.max(.05, F.rough * .55), 0];
  const gz = j => j, zoneU = p => { const y = p.y; let a = 1e9, b = -1e9; for (let j = 0; j < NS; j++) { const q = out[j], q2 = out[(j + 1) % NS]; if ((q[1] - y) * (q2[1] - y) <= 0 && q[1] !== q2[1]) { const z = lerp(q[0], q2[0], (y - q[1]) / (q2[1] - q[1])); a = Math.min(a, z); b = Math.max(b, z); } }
    const m0 = a + .006, m1 = b - .007; return m1 > m0 ? (p.z - m0) / (m1 - m0) : -1; };
  gridPart(acc, FG, true, true, face, [Math.min(1, F.metal), Math.min(.6, F.rough + .14), 0], (i, j, p) => [zoneU(p), p.y / cl * 1000 - (W ? 1.2 : 1.6), K.grooves]);
  gridPart(acc, SW, true, false, (i, j) => body, (i, j) => (out[j][1] < H * .2 ? [fin[0], Math.min(.7, fin[1] + .12), 0] : polish), [0, 0, 0]);
  const backCol = (i, j) => (cav && i >= 4 ? body.clone().multiplyScalar(.82) : body), backFin = (i, j) => (cav && i >= 4 ? [fin[0], Math.min(.7, fin[1] + .1), 0] : i <= 1 ? polish : fin);
  gridPart(acc, backRings, true, false, backCol, backFin, [0, 0, 0]);
  // the back badge (cavity: a coloured medallion with the brand; blade and wedge: the brand on the muscle, an accent line)
  const bx = (z, y) => { const f = .6, k = cav ? 5 : 4; return faceX(y) - (cav ? (.0034 + .0058 * sstep(H * .5, H * .12, y)) * kc : Math.max(tTop, muscle(z, y) + tTop * .5)); };
  const nb = V3(-1, t, 0).normalize(), up = V3(-t, 1, 0).normalize().multiplyScalar(cl);   // the back's normal and its up direction (along the loft)
  if (cav) { const z0 = L * .26, z1 = L * .74, y0 = H * .2, y1 = H * .36, P = [], N = [], idx = [], NX = 10, NYb = 3;
    for (let a = 0; a <= NYb; a++) for (let b = 0; b <= NX; b++) { const z = lerp(z0, z1, b / NX), y = lerp(y0, y1 + (z - z0) / (z1 - z0) * H * .06, a / NYb); P.push(V3(bx(z, y) - .0009, y, z)); N.push(nb); }
    for (let a = 0; a < NYb; a++) for (let b = 0; b < NX; b++) { const q = a * (NX + 1) + b; idx.push(q, q + 1, q + NX + 1, q + 1, q + NX + 2, q + NX + 1); }
    acc.part(P, N, idx, acc2, set === 'gold-forged' ? [1, .2, 0] : [.2, .35, 1]);
    const ym = (y0 + y1) / 2 + H * .015, zm = (z0 + z1) / 2, o = V3(bx(zm, ym) - .0013, ym - H * .045, zm - (z1 - z0) * .42);
    decal(acc, o, V3(0, 0, (z1 - z0) * .84), V3(0, H * .09, 0), nb, acc2, [.2, .35, 1], set === 'gold-forged' ? K.textGold : K.textLight, set); }
  else { const ym = H * .3, zm = L * .5, o = V3(bx(zm, ym) - .0005, ym - H * .05, zm - L * .3);
    decal(acc, o, V3(0, 0, L * .6), V3(0, H * .1, 0), nb, body, polish, set === 'tour-blade' && !W ? K.textDark : K.textLight, set);
    const P2 = [], y2 = H * .2; for (const [z, y] of [[L * .2, y2], [L * .8, y2], [L * .8, y2 + .0012], [L * .2, y2 + .0012]]) P2.push(V3(bx(z, y) - .0006, y, z)); acc.part(P2, P2.map(() => nb), [0, 2, 1, 0, 3, 2], acc2, [.2, .4, 1]); }
  // lift the whole head so the lowest point of the sole is on y = 0 (the bounce sits the leading edge up)
  return { lift: drop }; }

// putters: a blade (a face bar, a flange, a plumber's neck) or a mallet (a D-shaped slab with a face insert and three sight lines)
function putterHead(acc, sp, set) { const F = sp.fin, { w, d, h } = sp, body = C(F.body).multiplyScalar(F.metal > .9 ? .72 : 1), face = C(F.face), acc2 = C(F.accent), fin = finOf(F, Math.max(.24, F.rough)), white = C('#F4F4F2');   // a milled satin finish: mirror chrome reads white in the sun
  const brandK = F.kind === 'mallet' && set !== 'gold-forged' ? K.textLight : K.textDark;
  if (F.kind === 'mallet') { const rr4 = rrect(-.012, w * .5, .012, w * .5, .006, 4), out = [...rr4.slice(15, 20), ...rr4.slice(0, 5)].map(([x, z]) => ({ x, z }));   // the face's two corners, heel then toe
    for (let k = 0; k <= 24; k++) { const a = Math.PI / 2 + k / 24 * Math.PI; out.push({ x: -.012 + Math.cos(a) * (d - .012), z: w * .5 + Math.sin(a) * w * .5 * (1 - .12 * Math.sin(k / 24 * Math.PI)) }); }
    const o2 = out.filter((p, k) => k === 0 || Math.hypot(p.x - out[k - 1].x, p.z - out[k - 1].z) > 1e-4);
    slab(acc, o2.slice().reverse(), 0, h, .004, body, fin, [0, 0, 0], .002);
    // the face insert, milled; the sight lines: a centre line in the accent, two white lines a ball's width apart
    slab(acc, rrect(-.0005, w * .5, .0011, w * .4, .0009, 3).map(([x, z]) => ({ x, z })), h * .16, h * .82, .0004, face, [Math.min(1, F.metal), .3, 0], (p) => [0, 0, 0], .0004);
    const fp = []; for (const [z, y] of [[w * .12, h * .2], [w * .88, h * .2], [w * .88, h * .78], [w * .12, h * .78]]) fp.push(V3(.00065, y, z)); acc.part(fp, fp.map(() => V3(1, 0, 0)), [0, 2, 1, 0, 3, 2], face, [Math.min(1, F.metal), .32, 0], k => [(fp[k].z - w * .5) * 1000, fp[k].y * 1000, K.milled]);
    const line = (z, x0, x1, c, hw) => slab(acc, rrect((x0 + x1) / 2, z, (x1 - x0) / 2, hw, hw * .9, 3).map(([x, z2]) => ({ x, z: z2 })), h - .0012, h + .0004, .0002, c, [.05, .3, 1], [0, 0, 0], .0001);
    line(w * .5, -.052, -.004, acc2, .0009); line(w * .5 - .0214, -.05, -.02, white, .0007); line(w * .5 + .0214, -.05, -.02, white, .0007);
    decal(acc, V3(-.062, -.0003, w * .3), V3(0, 0, w * .4), V3(.02, 0, 0), V3(0, -1, 0), body, fin, brandK, set);
    return; }
  // blade: the face bar and the flange behind it, rounded at the toe and the heel
  const bar = rrect(-.0034, w * .5, .0034, w * .5, .0028, 4).map(([x, z]) => ({ x, z })); slab(acc, bar.slice().reverse(), 0, h, .0012, body, fin, [0, 0, 0], .001);
  const fl = []; for (const [x, z] of rrect(-d * .55, w * .5, d * .45, w * .47, .007, 5)) fl.push({ x, z }); slab(acc, fl.slice().reverse(), 0, h * .42, .0016, body, fin, [0, 0, 0], .001);
  const fp = []; for (const [z, y] of [[w * .06, h * .1], [w * .94, h * .1], [w * .94, h * .92], [w * .06, h * .92]]) fp.push(V3(.0002, y, z)); acc.part(fp, fp.map(() => V3(1, 0, 0)), [0, 2, 1, 0, 3, 2], face, [Math.min(1, F.metal), .3, 0], k => [(fp[k].z - w * .5) * 1000, fp[k].y * 1000, K.milled]);
  slab(acc, rrect(-d * .62, w * .5, d * .3, .0007, .0006, 3).map(([x, z]) => ({ x, z })), h * .42 - .0008, h * .42 + .0004, .0002, acc2, [.05, .3, 1], [0, 0, 0], .0001);   // sight line on the flange
  slab(acc, rrect(-.0034, w * .5, .0009, .0009, .0008, 3).map(([x, z]) => ({ x, z })), h - .0008, h + .0004, .0002, acc2, [.05, .3, 1], [0, 0, 0], .0001);         // sight dot on the top line
  decal(acc, V3(-d * .86, h * .42 + .0002, w * .57), V3(0, 0, w * .34), V3(d * .4, 0, 0), V3(0, 1, 0), body, fin, brandK, set); }   // on the toe half, clear of the sight line; reads from behind the head

// ---- the hosel, ferrule, shaft and grip from the heel up the shaft line dir (head frame) to the butt at len ----
function shaftParts(acc, sp, set, dir, len, opt = {}) { const L = sp.look, F = sp.fin, fam = sp.fam, put = fam === 'putter', wood = fam === 'wood' || fam === 'hybrid';
  const heel = sp.heel.clone(), u = dir.clone().normalize(), body = C(F.body || F.sole), fin = finOf(F, Math.max(.08, F.rough * .8)), acc2 = C(F.accent), blk = C('#0b0b0c');
  let top;
  if (put && F.kind !== 'mallet') { // plumber's neck: up from the top line, a jog toward the player, then up the shaft line
    const p0 = V3(-.0034, sp.h - .003, heel.z + .002), p1 = p0.clone().add(V3(0, .012, 0)), p3 = heel.clone().addScaledVector(u, sp.hl), p2 = p3.clone().addScaledVector(u, -.018), pts = [];
    for (let k = 0; k <= 12; k++) { const q = k / 12, a = p0.clone().lerp(p1, q), b = p1.clone().lerp(p2, q), c = p2.clone().lerp(p3, q); pts.push(a.lerp(b, q).lerp(b.clone().lerp(c, q), q)); }
    tube(acc, [{ p: p0, r: 0 }, { p: p0, r: .0052 }, ...pts.slice(1).map(p => ({ p, r: .0047 }))], 16, body, fin); top = p3; }
  else { const hl = sp.hl, b0 = heel.clone().addScaledVector(u, wood ? 0 : -.014); top = heel.clone().addScaledVector(u, hl);
    const rb = wood ? .0078 : put ? .0055 : .0074, rt = wood ? .0066 : put ? .0049 : .0058;
    tube(acc, [{ p: b0, r: 0 }, { p: b0, r: rb }, { p: b0.clone().lerp(top, .18), r: rb * .96 }, { p: top, r: rt }], 18, body, fin);
    if (wood) { const s0 = heel.clone().addScaledVector(u, hl * .55), s1 = s0.clone().addScaledVector(u, .006);   // the adjustable sleeve's ring
      tube(acc, [{ p: s0, r: .0062 }, { p: s0, r: .007 }, { p: s1, r: .0069 }, { p: s1, r: .0062 }], 18, acc2, [.9, .25, 0]); } }
  // the ferrule: gloss black with a thin ring in the set's accent
  const fl = put ? .009 : .014, fr0 = put ? .0049 : wood ? .0066 : .0058, fr1 = put ? .0045 : wood ? .0052 : .0047, f1 = top.clone().addScaledVector(u, fl), gl = [.05, .15, 1];
  tube(acc, [{ p: top, r: 0 }, { p: top, r: fr0 }, { p: top.clone().addScaledVector(u, .0018), r: fr0, c: blk, f: gl }, { p: top.clone().addScaledVector(u, .0018), r: fr0, c: acc2, f: [.6, .3, 1] },
    { p: top.clone().addScaledVector(u, .0028), r: fr0 * .99, c: acc2, f: [.6, .3, 1] }, { p: top.clone().addScaledVector(u, .0028), r: fr0 * .99 }, { p: f1, r: fr1 }], 16, blk, gl);
  const sh = shaftLook(sp, set), r0 = fr1 * .9;
  if (opt.headOnly) { const end = f1.clone().addScaledVector(u, opt.shaftLen || .14); tube(acc, [{ p: f1, r: r0 }, { p: end, r: r0 * 1.12 }, { p: end, r: 0 }], 18, sh.c, sh.f); return; }
  // the shaft: tip in the ferrule, butt inside the grip; steel has step-downs, graphite a painted band under the grip
  const put2 = put ? .25 : .21, butt = heel.clone().addScaledVector(u, len), g0 = butt.clone().addScaledVector(u, -put2), S = g0.distanceTo(f1), r1 = put ? .0072 : .0076, at = a => f1.clone().addScaledVector(u, S * a);
  const prof = [{ p: f1, r: r0 }];
  if (sh.steel && !put) { for (let k = 1; k <= 6; k++) { const a = .08 + k * .085, r = lerp(r0, r1 * .93, a / .6); prof.push({ p: at(a), r }, { p: at(a + .002), r: r + .0003 }); } }
  if (!sh.steel) { for (const [a, c] of [[.6, null], [.6, sh.band], [.7, sh.band], [.7, null]]) prof.push({ p: at(a), r: lerp(r0, r1, a), c, f: c ? [.3, .25, 1] : null }); }
  prof.push({ p: at(.85), r: r1 * .97 }, { p: at(1).addScaledVector(u, .01), r: r1 });
  tube(acc, prof, 16, sh.c, sh.f);
  // the grip: a taper to the butt, bands in the accent at both ends, a cap; a putter grip is larger with a flat front
  const gr = put ? [.0105, .0145] : [.0086, .0118], gc = C(L.grip), cap = butt.clone().addScaledVector(u, .003), ga = a => g0.clone().addScaledVector(u, a), R = a => lerp(gr[0], gr[1], Math.pow(Math.max(0, a) / put2, .8));
  const band = { c: acc2, f: [.1, .4, 1] }, gp = [{ p: g0, r: r1 }, { p: g0, r: gr[0] * .94, ...band }, { p: ga(.007), r: gr[0], ...band }, { p: ga(.007), r: gr[0], tex: 1 }];
  for (let k = 1; k <= 7; k++) { const a = .007 + (put2 - .035) * k / 7; gp.push({ p: ga(a), r: R(a), tex: 1 }); }
  gp.push({ p: ga(put2 - .026), r: R(put2 - .026), ...band }, { p: ga(put2 - .02), r: R(put2 - .02), ...band }, { p: ga(put2 - .02), r: R(put2 - .02), tex: 1 },
    { p: butt, r: gr[1] * 1.02, tex: 1 }, { p: butt, r: gr[1] * 1.02 }, { p: cap, r: gr[1] * .92 }, { p: cap.clone().addScaledVector(u, .0007), r: gr[1] * .55, ...band }, { p: cap.clone().addScaledVector(u, .001), r: 0, ...band });
  const flat = put ? th => { const c = Math.cos(th - Math.PI / 2); return c > .78 ? .78 / c : 1; } : null;
  tube(acc, gp, put ? 22 : 18, gc, FIN.rubber, flat); }
const shaftLook = (sp, set) => { const L = sp.look.shaft, wood = sp.fam === 'wood' || sp.fam === 'hybrid', put = sp.fam === 'putter', acc2 = C(sp.fin.accent);
  if (wood) { const c = set === 'gold-forged' ? C('#E6D6A8') : set === 'tour-blade' ? C('#121316') : C('#2E3238'); return { steel: false, c, band: set === 'gold-forged' ? C('#2A1A08') : acc2, f: set === 'gold-forged' ? [.75, .22, 1] : [.25, .3, 1] }; }
  if (put) return { steel: true, c: C(set === 'tour-blade' ? '#30343A' : L.color), f: [.95, .14, 0] };
  return { steel: true, c: C(L.color), f: [Math.max(.85, L.metal), Math.min(.22, L.rough), 0] }; };

// ---- public: geometry for a club (cached by the caller), the head only (the previews) or the whole club up a direction ----
export function clubGeometry(sp, set, o = {}) { const acc = new Acc(); let lift = 0;
  if (sp.fam === 'wood' || sp.fam === 'hybrid') woodHead(acc, sp, set); else if (sp.fam === 'putter') putterHead(acc, sp, set); else lift = ironHead(acc, sp, set).lift || 0;
  for (let k = 1; k < acc.p.length; k += 3) acc.p[k] += lift;   // an iron's bounce lifts the head so the sole's lowest point is on the ground
  shaftParts(acc, sp, set, o.dir || sp.u, o.len || .9, o);
  const g = acc.build(); g.userData.tris = acc.i.length / 3; return g; }
