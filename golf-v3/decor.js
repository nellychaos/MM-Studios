// Scout Golf v3 course dressing (presentation only; never read by the sim). Each hole gets a theme: tree mix, shrubs,
// wildflowers, rocks, reeds, a landmark and a backdrop, plus tee furniture, yardage posts, fences, bridges and a little
// ambient life (a cart on the path, ducks, a greenkeeper). Everything is instanced or merged so a hole stays ~40 draw calls.
// Decorative objects that the ball could visibly pass through stay low (shrubs < 1.2 m) or outside the playing bounds.
import * as THREE from 'three';
const C = c => new THREE.Color(c);
export const themeKey = H => { const q = typeof location !== 'undefined' ? (location.search.match(/[?&]theme=(\w+)/) || [])[1] : null;
  const cs = H.spec && COURSE_THEME[H.spec.course];
  return (q && THEMES[q]) ? q : (H.spec && H.spec.theme && THEMES[H.spec.theme]) ? H.spec.theme : THEMES[H.id] ? H.id : cs || 'home'; };
const COURSE_THEME = { saltmarsh: 'saltmarsh', heron: 'heath', alpine: 'alpine' };
export const THEMES = {
  lakeside:  { mix: [.25, .6, .15], leaf: ['#D27434', '#E0A43C', '#5C8A44', '#4F7D3A', '#C9893A'], flowers: ['#FFFFFF', '#F4E27A', '#E7A3C4'], mark: 'boathouse', back: 'hills', shrub: '#3E6131' },
  gap:       { mix: [.8, .1, .1], leaf: ['#E0A43C', '#C9893A', '#3F6A3E'], flowers: ['#B9A6E8', '#FFFFFF'], mark: 'hut', back: 'peaks', shrub: '#3A5634', rocks: 60 },
  dunes:     { mix: [.15, .1, 0], leaf: ['#B8863A', '#5A7542', '#C99A48'], flowers: ['#F2C230', '#F7D84A', '#FFFFFF'], mark: 'lighthouse', back: 'sea', shrub: '#5C6B2E', gorse: 1, rocks: 20 },
  dogleg:    { mix: [.2, .7, .1], leaf: ['#D27434', '#E09A3A', '#B8563A', '#7E9A44', '#5E8A3E'], flowers: ['#F2EBE8', '#E8C547'], mark: 'barn', back: 'hills', shrub: '#5E6B30' },
  narrows:   { mix: [.5, .2, .3], leaf: ['#D27434', '#B8563A', '#E09A3A', '#4F7A3A'], flowers: ['#FFFFFF', '#9CC0F0'], mark: 'windmill', back: 'hills', shrub: '#3D5E31', fence: 1 },
  ridge:     { mix: [.6, .3, .1], leaf: ['#C9893A', '#A84E34', '#486A3A'], flowers: ['#A45BB0', '#C780C9', '#FFFFFF'], mark: 'tower', back: 'peaks', shrub: '#5B4A5E', rocks: 70 },
  longwater: { mix: [.2, .5, .3], leaf: ['#E0A43C', '#D27434', '#6C9446', '#C9893A'], flowers: ['#FFFFFF', '#F4E27A'], mark: 'boathouse', back: 'hills', shrub: '#3E6131' },
  creek:     { mix: [.3, .5, .2], leaf: ['#B8563A', '#E09A3A', '#B0A03A', '#557A3A'], flowers: ['#E85D4A', '#FFFFFF', '#F4E27A'], mark: 'mill', back: 'hills', shrub: '#3E6131', fence: 1 },
  // v3o new courses. Saltmarsh: a links by the sea, golden fescue, firm fairways, marram, sea thrift, a lighthouse, cool silver light.
  saltmarsh: { mix: [.4, .4, .2], leaf: ['#5E6B3A', '#6E7A44', '#4E5E36'], pine: [.25, .2, .2], flowers: ['#E7A3C4', '#FFFFFF', '#F2C230'], mark: 'hut', marks: { sm4: 'lighthouse', sm9: 'clubhouse', sm8: 'boathouse', sm6v2: 'lighthouse', sm9v2: 'clubhouse', sm8v2: 'boathouse' }, back: 'sea', shrub: '#6B6E3A', gorse: 1, rocks: 25,
    ground: { rk: .75, grass: ['#A8A266', '#9A955C'], fair: ['#8DAE5A', '#9AB662'], greenT: ['#74A852', '#7EB05A'], sand: ['#E4D8B0', '#DAD0A6'], waste: ['#CFC4A0', '#C2B892'] }, mood: 'links', sky: 'proc', amb: 'links', water: ['#3E6A6A', '#9CC0C0'] },
  // Heron Pines: inland heathland, Scots pine and birch, purple heather rough, sandy scrapes, a still pond, soft warm light.
  heath: { mix: [.6, .3, .1], leaf: ['#7E9A44', '#9AAE52', '#5E7A3A', '#A9B060'], pine: [.3, .3, .17], flowers: ['#9C5BA8', '#B87CC0', '#C79BD0', '#FFFFFF'], mark: 'hut', marks: { hp9: 'clubhouse', hp5: 'mill', hp2: 'boathouse', hp9v2: 'clubhouse' }, back: 'hills', shrub: '#6B4E66', rocks: 15,
    ground: { rk: .45, grass: ['#80688A', '#767A50'], fair: ['#7FA650', '#8CB05A'], greenT: ['#6FA24C', '#7AAA54'], sand: ['#E6D2A2', '#DCC696'], waste: ['#D8C092', '#C8B084'] }, mood: 'heath', sky: 'proc', amb: 'heath', water: ['#34574E', '#93B8A8'] },
  // v6 Arvenwald: an alpine valley in late summer. Spruce with golden larch (larch: a share of the cones, gold), granite and grey scree,
  // gentian, edelweiss and alpine pinks in the pasture, milky glacier water, a hut, cows with bells on the high pasture, snow peaks behind.
  alpine: { mix: [.78, .04, .18], leaf: ['#D8B048', '#C9A23C', '#6E8A44', '#5E7E40'], pine: [.4, .3, .15], larch: .22, flowers: ['#3E5FC8', '#F4F6F8', '#E7A3C4', '#F2C230'], mark: 'hut', back: 'peaks', shrub: '#4E6040', rocks: 150, cows: 1,
    ground: { rk: .8, grass: ['#62803F', '#4F6C38'], fair: ['#7FB04E', '#8CBA58'], greenT: ['#6CA84C', '#78B256'], sand: ['#DCD6C4', '#D0CAB8'], waste: ['#A9A59C', '#99958C'], rock: ['#8E8C86', '#74726C'] }, mood: 'mountain', sky: 'proc', amb: 'alpine', water: ['#3E8E9C', '#A4DAE0'], fog: '#D6E6F0' },
  // proposals only (not on a course yet; preview with ?theme=desert|clifftop) (picked per hole by spec.theme, or ?theme= for dev): own palette (ground), mood, sky and ambience
  desert:    { mix: [.1, .5, .4], leaf: ['#7E8F55', '#93A266', '#6B7A45', '#A9A878'], pine: [.2, .22, .3], flowers: ['#E8A23A', '#D9534F', '#F2D16B'], mark: 'adobe', back: 'mesas', shrub: '#8A8A5A', rocks: 110, cacti: 1,
    ground: { grass: ['#C9A878', '#B8956A'], fair: ['#7FA34E', '#8CAE58'], greenT: ['#6E9E48', '#79A852'], sand: ['#E6C49A', '#DDB88C'], waste: ['#D2AD80', '#C29C70'] }, mood: 'desert', sky: 'proc', amb: 'desert', water: ['#2E7C8C', '#A8D8E0'] },
  clifftop:  { mix: [.6, .3, .1], leaf: ['#3E5A3A', '#4C6A3E', '#5E7444'], pine: [.33, .26, .2], flowers: ['#F2C230', '#FFFFFF', '#E7A3C4'], mark: 'lighthouse', back: 'cliffs', shrub: '#55663A', gorse: 1, rocks: 50,
    ground: { grass: ['#6F8A4E', '#7E9656'], fair: ['#86AE5A', '#93B864'], greenT: ['#6FA850', '#7AB258'], sand: ['#E4DAB8', '#DAD0AC'] }, mood: 'coastal', sky: 'proc', amb: 'clifftop', water: ['#2A6E8E', '#8CC4DE'] },
  home:      { mix: [.3, .6, .1], leaf: ['#D27434', '#E0A43C', '#B8563A', '#4F7D3A'], flowers: ['#FF5408', '#FFFFFF', '#E8C547'], mark: 'clubhouse', back: 'town', shrub: '#3E6131', fence: 1 } };
// ---- geometry helpers: merge coloured parts into one mesh ----
function part(geo, col, m) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m); const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = C(col);
  for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); for (const k in g.attributes) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }
function merge(parts) { let n = 0; for (const p of parts) n += p.attributes.position.count; const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; }
const mt = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
const box = (x, y, z, w, h, d, col, ry) => part(new THREE.BoxGeometry(w, h, d), col, mt(x, y, z, 1, 1, 1, ry));
const roof = (x, y, z, w, h, d, col) => { const g = new THREE.CylinderGeometry(.0001, 1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w / Math.SQRT2, h, d / Math.SQRT2); g.translate(x, y + h / 2, z); return part(g, col); };
const gable = (x, y, z, w, h, d, col) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(x, y, z - d / 2); return part(g, col); };
const windows = (x, y, z, w, n, col, face = 1) => { const out = []; for (let i = 0; i < n; i++) out.push(box(x - w / 2 + (i + .5) * w / n, y, z + face * .02, w / n * .5, .9, .06, col)); return out; };

// v4-art3: a proper golf cart (rounded tub, bench seat, roof on struts, tyres and hubs, a bag on the back, a driver), per-course paint
const cyl = (r0, r1, h, n, col, m) => part(new THREE.CylinderGeometry(r0, r1, h, n), col, m);
function cartModel(paint, roofC) { const p = [], prof = new THREE.Shape(); prof.moveTo(-1.25, .32); prof.lineTo(1.0, .32); prof.absarc(1.0, .62, .3, -Math.PI / 2, 0, false); prof.lineTo(1.3, .95); prof.lineTo(.95, 1.0); prof.lineTo(.7, .7); prof.lineTo(-.95, .7); prof.lineTo(-1.0, .95); prof.lineTo(-1.3, .95); prof.lineTo(-1.3, .5); prof.absarc(-1.1, .5, .18, Math.PI, Math.PI * 1.5, false);
  const bg = new THREE.ExtrudeGeometry(prof, { depth: 1.18, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1, curveSegments: 4 }); bg.translate(0, 0, -.59); bg.rotateY(-Math.PI / 2); p.push(part(bg, paint));
  p.push(box(0, .78, -.25, 1.1, .16, .62, '#E8DCC4'), box(0, 1.12, -.6, 1.1, .55, .12, '#E8DCC4'), box(0, .45, .2, 1.12, .3, .04, '#2A2A2A'), box(0, .98, .72, 1.05, .14, .3, '#2A2A2A'));
  const col = new THREE.Matrix4().makeRotationX(-.5).premultiply(mt(-.25, 1.1, .55)); p.push(cyl(.025, .025, .5, 5, '#2A2A2A', col)); const wh = new THREE.TorusGeometry(.16, .025, 4, 10); wh.rotateX(Math.PI / 2 - .5); p.push(part(wh, '#1A1A1A', mt(-.25, 1.32, .44)));
  for (const [a, b] of [[-.55, -.75], [.55, -.75], [-.55, .95], [.55, .95]]) p.push(cyl(.03, .03, 1.25, 5, '#D8D8D8', mt(a, 1.6, b)));
  const rf = new THREE.BoxGeometry(1.32, .07, 2.15); p.push(part(rf, roofC, mt(0, 2.24, .1)), box(0, 2.18, .1, 1.24, .05, 2.05, '#3A3A3A'));
  for (const [a, b] of [[-.6, -.85], [.6, -.85], [-.6, .85], [.6, .85]]) { const t = new THREE.CylinderGeometry(.23, .23, .17, 10); t.rotateZ(Math.PI / 2); p.push(part(t, '#1A1A1A', mt(a, .23, b))); const h = new THREE.CylinderGeometry(.12, .12, .18, 8); h.rotateZ(Math.PI / 2); p.push(part(h, '#BFBFBF', mt(a * 1.02, .23, b))); }
  const bm = new THREE.Matrix4().makeRotationX(-.35).premultiply(mt(0, 1.15, -1.18)); p.push(cyl(.17, .15, .95, 8, '#1F3B5A', bm), cyl(.175, .175, .1, 8, '#C9C9C9', new THREE.Matrix4().makeRotationX(-.35).premultiply(mt(0, 1.62, -1.34))));
  for (let i = 0; i < 5; i++) p.push(box(-.08 + (i % 3) * .08, 1.78 + (i % 2) * .05, -1.38 - (i > 2 ? .06 : 0), .05, .12, .09, i % 2 ? '#C9C9C9' : '#2A2A2A'));
  p.push(box(-.25, 1.2, -.3, .4, .55, .3, '#FF5408'), part(new THREE.SphereGeometry(.14, 8, 6), '#D9A982', mt(-.25, 1.62, -.3)), part(new THREE.SphereGeometry(.15, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#F2EBE8', mt(-.25, 1.66, -.3)));
  return p; }
const CARTC = { saltmarsh: ['#F2EBE8', '#1F3B5A'], heath: ['#2F5A3A', '#E8E2D2'], _: ['#E8E0C8', '#2F5A3A'] };
// v4-art3: a clubhouse with porch, chimneys, dormers and a flag, dressed per course (white weatherboard links, stone heath, cream parkland)
function clubhouse(TK) { const S = TK === 'saltmarsh' ? ['#F4F1EA', '#4A5560', '#2B3A44', '#C9C2B4'] : TK === 'heath' ? ['#B8AE9C', '#3E4A3A', '#2B3A44', '#9C9280'] : ['#EFE6D6', '#8C3B2E', '#2B3A44', '#C9BBA4'];
  const p = [box(0, .25, 0, 27, .5, 13, '#8A8378'), box(0, 2.75, 0, 26, 4.5, 12, S[0]), gable(0, 5, 0, 27, 4, 13, S[1]), box(-10.5, 2.5, 0, 6, 4, 11, S[0]), gable(-10.5, 4.5, 0, 6.6, 2.4, 11.6, S[1]),
    box(0, .55, 8.4, 24, .25, 4.2, '#7A5A3C'), box(0, 3.55, 8.6, 24.6, .18, 4.6, S[1]), ...windows(0, 2.8, 6.02, 22, 9, S[2]), box(0, 1.9, 6.05, 2.2, 2.8, .1, '#5A3E2A'),
    box(-9, 8, -2, 1.6, 3.2, 1.6, S[3]), box(9, 7.6, -2, 1.6, 2.6, 1.6, S[3]), box(-9, 9.7, -2, 1.9, .25, 1.9, '#6E6A62'), box(9, 9.0, -2, 1.9, .25, 1.9, '#6E6A62')];
  for (const x of [-11, -6, -1, 4, 9, 11.5]) p.push(cyl(.14, .14, 3, 6, '#F2EBE8', mt(x, 2.1, 10.3)));
  for (const x of [-5, 5]) { p.push(box(x, 6.2, 4.3, 2.4, 1.6, 2, S[0]), roof(x, 7, 4.3, 2.8, 1.1, 2.4, S[1]), box(x, 6.3, 5.32, 1.2, .9, .06, S[2])); }
  for (let i = 0; i < 3; i++) p.push(box(0, .35 - i * .1, 10.9 + i * .35, 3.5, .2, .35, '#9A9284'));
  p.push(cyl(.06, .08, 9, 6, '#E8E8E8', mt(16, 4.5, 8)), box(16.7, 8.4, 8, 1.4, .9, .04, '#FF5408'), box(0, 7, 6.42, 6, .1, 1.4, '#FF5408'), ...[-11, -4, 4, 11].map(x => box(x, .9, 11.5, 1.2, 1.4, 1.2, '#F2EBE8')));
  return p; }
// landmarks, in local metres; y up
const MARKS = {
  clubhouse: TK => clubhouse(TK),
  clubhouseOld: () => [box(0, 2.5, 0, 26, 5, 12, '#EFE6D6'), gable(0, 5, 0, 27, 4, 13, '#8C3B2E'), box(0, 1, 7.5, 26, .3, 3, '#7A5A3C'), ...windows(0, 2.6, 6.02, 22, 9, '#2B3A44'),
    box(-9, 7.5, 0, 2, 3, 2, '#C9BBA4'), box(0, 7, 6.4, 6, .1, 1.4, '#FF5408'), ...[-11, -4, 4, 11].map(x => box(x, .7, 9.5, 1.2, 1.4, 1.2, '#F2EBE8'))],
  barn: () => [box(0, 3, 0, 14, 6, 10, '#9A3B2C'), gable(0, 6, 0, 14.6, 4.5, 10.4, '#4A4A4A'), box(0, 2, 5.05, 4, 4, .1, '#F2EBE8'), box(12, 4, 0, 4, 8, 4, '#B8B0A0'), roof(12, 8, 0, 4.4, 2, 4.4, '#5A6A70')],
  windmill: () => { const p = [part(new THREE.CylinderGeometry(2.2, 3.6, 14, 8), '#EFE6D6', mt(0, 7, 0)), part(new THREE.ConeGeometry(2.8, 3, 8), '#5A4632', mt(0, 15.5, 0))];
    for (let k = 0; k < 4; k++) { const m = new THREE.Matrix4().makeRotationZ(k * Math.PI / 2 + .3).premultiply(mt(0, 14, 3)); p.push(part(new THREE.BoxGeometry(1.4, 9, .15), '#F2EBE8', new THREE.Matrix4().makeTranslation(0, 4.5, 0).premultiply(m))); } return p; },
  lighthouse: () => { const p = []; for (let i = 0; i < 6; i++) p.push(part(new THREE.CylinderGeometry(2.2 - (i + 1) * .18, 2.2 - i * .18, 3.2, 12), i % 2 ? '#C94F3D' : '#F2EBE8', mt(0, 1.6 + i * 3.2, 0)));
    p.push(part(new THREE.CylinderGeometry(1.4, 1.4, 2, 10), '#FFE9A8', mt(0, 20.2, 0)), part(new THREE.ConeGeometry(1.7, 1.6, 10), '#2B3A44', mt(0, 22, 0)), box(4, 1.5, 0, 5, 3, 4, '#F2EBE8'), roof(4, 3, 0, 5.4, 1.5, 4.4, '#C94F3D')); return p; },
  tower: () => [part(new THREE.CylinderGeometry(3, 3.4, 13, 10), '#9C968A', mt(0, 6.5, 0)), ...Array.from({ length: 8 }, (_, i) => box(Math.cos(i * .785) * 2.9, 13.5, Math.sin(i * .785) * 2.9, 1.1, 1.2, 1.1, '#9C968A')), box(5, 2, 1, 6, 4, .9, '#8C877C', .4)],
  adobe: () => [box(0, 2, 0, 12, 4, 8, '#D4A27A'), box(0, 4.15, 0, 12.4, .3, 8.4, '#C49268'), box(-3, 5.2, 0, 5, 2.2, 5, '#D9AA82'), box(0, 1.4, 4.05, 2, 2.8, .1, '#6E4A32'),
    ...windows(0, 2.4, 4.02, 9, 3, '#3A2E28'), ...Array.from({ length: 6 }, (_, i) => part(new THREE.CylinderGeometry(.12, .12, 1.2, 6), '#6E4A32', new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(mt(-5 + i * 2, 3.7, 4.4)))),
    part(new THREE.CylinderGeometry(.5, .6, 3.5, 8), '#5E7A4A', mt(8, 1.75, 2)), part(new THREE.CylinderGeometry(.3, .3, 1.6, 8), '#5E7A4A', new THREE.Matrix4().makeRotationZ(1.2).premultiply(mt(8.8, 2.4, 2)))],
  hut: () => [box(0, 1.6, 0, 7, 3.2, 5, '#8A7A66'), gable(0, 3.2, 0, 7.6, 2.6, 5.6, '#3E4A52'), box(2.4, 4.2, 0, .9, 2, .9, '#6E6A62')],
  boathouse: () => [box(0, 2, 0, 9, 4, 7, '#6F8F9A'), gable(0, 4, 0, 9.6, 3, 7.6, '#F2EBE8'), box(0, .5, 7, 3, .25, 8, '#7A5A3C'), box(0, 2, 3.55, 3.5, 3, .1, '#2B3A44')],
  mill: () => { const p = [box(0, 3, 0, 9, 6, 8, '#B8AE98'), gable(0, 6, 0, 9.6, 3.5, 8.6, '#7A3B2E')]; const w = new THREE.CylinderGeometry(3.2, 3.2, .8, 16); w.rotateX(Math.PI / 2); w.rotateY(Math.PI / 2); p.push(part(w, '#5A4632', mt(5, 3, 0))); return p; } };
// swing-perf-3: the decor in steps (a generator that yields between its parts), so the next hole's decor is made in slices while the
// hole-out card shows (world.js holeSteps). dress() makes it all at once
export function dress(world, H, G, desat) { const it = dressSteps(world, H, G, desat); let r; while (!(r = it.next()).done); return r.value; }
export function* dressSteps(world, H, G, desat) {
  const T = THEMES[themeKey(H)], [X0, X1, Y0, Y1] = H.bounds, D = { anim: [] };
  let s = (H.spec.seed || 1) * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();
  const lam = (o = {}) => new THREE.MeshLambertMaterial(o), vc = lam({ vertexColors: true }), z = (x, y) => H.h(x, y), zx = (x, y) => H.hExact(x, y);
  const inst = (geo, mat, list, fn, name, wetOk) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); list.forEach((p, i) => { fn(p, i, m); m.setMatrixAt(i, M); }); m.count = list.length; m.name = name || ''; if (wetOk) m.userData.wetOk = true; G.add(m); return m; };
  const wet = (x, y) => !!(world.wetAt && world.wetAt(x, y)); // a lake or the sea (world.js): no tree, bush or decor stands in it
  const freeAt = (x, y, r = 0) => { const ok = ['ob']; /* shrubs have no collider, so they only go out of play */ for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!ok.includes(H.surf(x + dx, y + dy)) || wet(x + dx, y + dy)) return false; return true; };
  // ---------- shrubs: clumps at grove edges and along the bounds ----------
  const shrubs = []; for (const t of H.trees) for (let q = 0; q < 2; q++) if (rnd() < .45) { const a = rnd() * 6.28, r = t[2] + 1.5 + rnd() * 3, x = t[0] + Math.cos(a) * r, y = t[1] + Math.sin(a) * r; if (freeAt(x, y, 1.5)) shrubs.push([x, y, .6 + rnd() * .6, rnd()]); }
  for (let i = 0; i < 140; i++) { const side = i % 2, x = side ? X0 - 2 - rnd() * 10 : X1 + 2 + rnd() * 10, y = Y0 + rnd() * (Y1 - Y0); if (freeAt(x, y)) shrubs.push([x, y, .7 + rnd() * .5, rnd()]); }
  if (T.gorse) for (let i = 0; i < 260; i++) { const x = X0 + rnd() * (X1 - X0), y = Y0 + rnd() * (Y1 - Y0); if (freeAt(x, y, 4)) shrubs.push([x, y, .5 + rnd() * .5, 2 + rnd()]); }
  const sg = new THREE.IcosahedronGeometry(1, 1); sg.scale(1.3, .75, 1.3); sg.translate(0, .45, 0); const shC = C(T.shrub);
  inst(sg, lam({ flatShading: true }), shrubs, (p, i, m) => { M.compose(V.set(p[0], z(p[0], p[1]) - .1, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.setScalar(p[2])); const c = desat(shC).multiplyScalar(.85 + (p[3] % 1) * .3); if (p[3] >= 2) c.lerp(C('#C9A72A'), .45); m.setColorAt(i, c); }, 'shrubs');
  yield;
  // ---------- wildflowers: drifts of coloured points in rough and fescue ----------
  { const pos = [], col = []; for (let k = 0; k < 45; k++) { const cx = X0 + rnd() * (X1 - X0), cy = Y0 + rnd() * (Y1 - Y0); if (!freeAt(cx, cy, 3)) continue; const fc = desat(pick(T.flowers)), r = 3 + rnd() * 7;
      for (let i = 0; i < 90; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; const sf = H.surf(x, y); if (sf !== 'rough' && sf !== 'fescue' && sf !== 'ob') continue;
        pos.push(x, z(x, y) + .18 + rnd() * .15, -y); const c = fc.clone().multiplyScalar(.85 + rnd() * .25); col.push(c.r, c.g, c.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const pm = new THREE.PointsMaterial({ size: .16, vertexColors: true, sizeAttenuation: true }); G.add(new THREE.Points(g, pm)); D.flowers = pos.length / 3; }
  yield;
  // ---------- rocks: outcrops outside play, stones on shores ----------
  const rocks = []; for (let i = 0; i < (T.rocks || 12); i++) { const x = X0 - 10 + rnd() * (X1 - X0 + 20), y = Y0 + rnd() * (Y1 - Y0 + 40); if ((freeAt(x, y, 3) || !H.inBounds(x, y)) && !wet(x, y)) rocks.push([x, y, .6 + rnd() * (T.rocks ? 2.2 : 1.2), rnd()]); }
  // v3q: reeds, stones, lily pads and ducks follow the mesh world.js built from the shared water outline (H.wMesh)
  const shore = [], pads = [], stones = []; if (H.wMesh && H.wMesh.rim.length) { const pts = H.wMesh.rim.filter((p, k) => k % 2 === 0), ph = rnd() * 9;
    // reeds grow in clumps with gaps and stones gather in small groups, placed by position (not rim order) so clumps sit in coves and on points alike
    pts.forEach(p => { const cl = Math.sin(p[0] * .23 + ph) * Math.cos(p[1] * .19 + ph * 1.7) * 1.3 + Math.sin((p[0] - p[1]) * .061 + ph * 3) * .7, r = rnd();
      if (cl > .55) { const nb = 2 + Math.floor(rnd() * 4); for (let b = 0; b < nb; b++) shore.push([p[0] + (rnd() - .5) * 1.8, p[1] + (rnd() - .5) * 1.8, .6 + rnd() * .9, rnd()]); }
      else if (cl < -1.0 && r < .5) for (let b = 0; b < 2 + Math.floor(rnd() * 3); b++) stones.push([p[0] + (rnd() - .5) * 1.6, p[1] + (rnd() - .5) * 1.6, .18 + rnd() * .4, rnd()]);
      else if (r < .05) stones.push([p[0], p[1], .3 + rnd() * .4, rnd()]); });
    const dp = H.wMesh.deep; if (themeKey(H) !== 'saltmarsh' && dp.length > 6) { const near = dp.filter(p => p[3] < 6.5);   // lily pads drift in two or three sheltered groups near the bank
      for (let gk = 0; gk < 3 && near.length; gk++) { const c = near[Math.floor(rnd() * near.length)], n = 4 + Math.floor(rnd() * 7); for (let b = 0; b < n; b++) { const q = near[Math.floor(rnd() * near.length)], f = rnd() * .5; if (Math.hypot(q[0] - c[0], q[1] - c[1]) > 9) continue; pads.push([c[0] + (q[0] - c[0]) * f + (rnd() - .5) * 2, c[1] + (q[1] - c[1]) * f + (rnd() - .5) * 2, .35 + rnd() * .45, rnd(), c[2] + .03]); } } }
    D.waterPts = pts; { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, mx = (H.tee[0] + H.cup[0]) / 2, my = (H.tee[1] + H.cup[1]) / 2, sc = q => (q[0] - cx) * (cx - mx) + (q[1] - cy) * (cy - my), p = pts.reduce((a, q) => sc(q) > sc(a) ? q : a, pts[0]), l = Math.hypot(p[0] - cx, p[1] - cy) || 1; D.boat = [p[0] + (p[0] - cx) / l * 7, p[1] + (p[1] - cy) / l * 7]; } }
  const rg = new THREE.DodecahedronGeometry(1, 0); rg.scale(1, .6, 1.2);
  inst(rg, lam({ flatShading: true }), rocks, (p, i, m) => { M.compose(V.set(p[0], zx(p[0], p[1]) + p[2] * .15, -p[1]), Q.setFromEuler(E.set(p[3], p[3] * 9, 0)), SC.setScalar(p[2])); m.setColorAt(i, desat('#8E8A80').multiplyScalar(.8 + p[3] * .35)); }, 'rocks');
  inst(rg, lam({ flatShading: true }), stones, (p, i, m) => { M.compose(V.set(p[0], zx(p[0], p[1]) + p[2] * .15, -p[1]), Q.setFromEuler(E.set(p[3], p[3] * 9, 0)), SC.setScalar(p[2])); m.setColorAt(i, desat('#8E8A80').multiplyScalar(.8 + p[3] * .35)); }, 'shore-stones', true); // stones in the shallows
  { const pg = new THREE.CircleGeometry(1, 12, .35, 5.6); pg.rotateX(-Math.PI / 2);
    inst(pg, lam({ side: THREE.DoubleSide }), pads, (p, i, m) => { M.compose(V.set(p[0], p[4], -p[1]), Q.setFromEuler(E.set(0, p[3] * 6.28, 0)), SC.setScalar(p[2])); m.setColorAt(i, desat(p[3] > .8 ? '#8FA650' : p[3] > .4 ? '#5E7E3A' : '#4E6E36').multiplyScalar(.85 + p[3] * .25)); }, 'lily-pads', true); }
  // reeds on the shore
  const rd = new THREE.ConeGeometry(.04, 1, 3); rd.translate(0, .5, 0); const reedG = merge([0, 1, 2, 3, 4].map(k => part(rd, '#ffffff', new THREE.Matrix4().makeRotationZ((k - 2) * .12).premultiply(mt((k - 2) * .09, 0, (k % 2) * .08)))));
  inst(reedG, world.sway(lam({ vertexColors: true }), .4), shore, (p, i, m) => { M.compose(V.set(p[0], zx(p[0], p[1]) - .2, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.set(1, p[2] * 1.4, 1)); m.setColorAt(i, desat(p[3] > .5 ? '#7E8F45' : '#A39A55')); }, 'reeds', true);
  yield;
  // ---------- tee furniture: markers, sign, bench, ball washer ----------
  { const [tx, ty] = H.tee, tz = z(tx, ty), parts = [];
    const SALT = T === THEMES.saltmarsh, HERON = T === THEMES.heath, ALP = T === THEMES.alpine;   // v4: course-made tee markers: driftwood stubs with a painted cap by the sea, pine cones at Heron Pines
    for (const [dx, col] of [[-3.5, '#2F6DB5'], [3.5, '#2F6DB5'], [-2.6, '#F2EBE8'], [2.6, '#F2EBE8']]) { const mx = tx + dx, my = ty + (Math.abs(dx) > 3 ? 3 : -2), mz = z(mx, my);
      if (SALT) parts.push(part(new THREE.CylinderGeometry(.09, .11, .34, 7), '#A89A84', mt(mx, mz + .17, -my, 1, 1, 1, dx)), part(new THREE.CylinderGeometry(.095, .095, .06, 7), col, mt(mx, mz + .36, -my)));
      else if (HERON) { parts.push(part(new THREE.ConeGeometry(.13, .34, 8, 3), '#7A5434', mt(mx, mz + .17, -my, 1, 1, 1, dx)), part(new THREE.SphereGeometry(.07, 8, 6), col, mt(mx, mz + .36, -my))); }
      else if (ALP) parts.push(part(new THREE.DodecahedronGeometry(.22, 0), '#8E8C86', mt(mx, mz + .14, -my, 1, .8, 1, dx)), box(mx, mz + .3, -my, .2, .05, .2, col)); // v6: granite blocks with a painted top
      else parts.push(part(new THREE.SphereGeometry(.17, 10, 8), col, mt(mx, tz + .14, -my))); }
    // v6 Arvenwald: the tee is cut into the mountain. Granite boulders sit round the sides and back of the pad, and a low
    // rim of stones marks the front corners where the ground falls away, so the foreground reads as rock and turf, not a plain lawn (visual only)
    if (ALP) { const tr = (() => { let q = (H.spec.seed || 1) * 9301 + 49297; return () => (q = (q * 9301 + 49297) % 233280) / 233280; })(), dir = Math.atan2(H.cup[0] - tx, H.cup[1] - ty), cd = Math.cos(dir), sd = Math.sin(dir);
      const at = (fx, fy) => [tx + cd * fx + sd * fy, ty - sd * fx + cd * fy];   // fx across the line of play, fy along it
      for (let k = 0; k < 11; k++) { const side = k % 2 ? 1 : -1, [x, y] = k < 8 ? at(side * (7.5 + tr() * 6), -8 + tr() * 18) : at((tr() - .5) * 14, -11 - tr() * 5), r = .45 + tr() * 1.1;
        parts.push(part(new THREE.DodecahedronGeometry(r, 0), tr() < .5 ? '#8E8C86' : '#7A7872', new THREE.Matrix4().compose(new THREE.Vector3(x, z(x, y) + r * .25, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler(tr() * 3, tr() * 6, 0)), new THREE.Vector3(1.2, .65, 1)))); }
      for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) { const [x, y] = at(sd * (4.6 + k * 1.1 + tr() * .8), 8.5 + k * 1.3 + tr() * 1.5), r = .35 + tr() * .45;   // the pad's front corners: a rim of stones, the middle left open
        parts.push(part(new THREE.DodecahedronGeometry(r, 0), tr() < .5 ? '#A5A29A' : '#918E87', new THREE.Matrix4().compose(new THREE.Vector3(x, z(x, y) + r * .2, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler(tr() * 3, tr() * 6, 0)), new THREE.Vector3(1.3, .6, 1.1)))); } }
    const sx = tx - 8, sy = ty - 4, sz = z(sx, sy); parts.push(box(sx, sz + .7, -sy, .12, 1.4, .12, '#4A3A2A'), box(sx, sz + 1.5, -sy, 1.6, .9, .12, '#1F3B2C'), box(sx, sz + 1.5, -sy + .07, 1.3, .6, .02, '#E9DAA9'));
    const bx = tx + 8.5, by = ty - 2, bz = z(bx, by); parts.push(box(bx, bz + .45, -by, .5, .08, 2, '#7A5A3C'), box(bx + .22, bz + .75, -by, .08, .5, 2, '#7A5A3C'), box(bx, bz + .22, -by - .8, .45, .45, .08, '#3A3A3A'), box(bx, bz + .22, -by + .8, .45, .45, .08, '#3A3A3A'));
    const wx = tx - 7.5, wy = ty + 3, wz = z(wx, wy); parts.push(box(wx, wz + .5, -wy, .08, 1, .08, '#2B2B2B'), part(new THREE.CylinderGeometry(.16, .16, .35, 8), '#1F5F3A', mt(wx, wz + 1.05, -wy)));
    // yardage posts at 100/150/200 m from the pin, at the edge of the main fairway
    const F = H.spec.fair[0]; if (F) { const P = F.pts; for (const [d, col] of [[100, '#C94F3D'], [150, '#F2EBE8'], [200, '#2F6DB5']]) { let best = null, be = 1e9;
      for (let i = 1; i < P.length; i++) for (let t = 0; t <= 1; t += .02) { const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, y = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, e = Math.abs(Math.hypot(H.cup[0] - x, H.cup[1] - y) - d); if (e < be) { be = e; best = [x, y, P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]]; } }
      if (!best || be > 3 || best[1] < ty + 30) continue; const l = Math.hypot(best[2], best[3]) || 1; for (const sd of [-1, 1]) { const x = best[0] - best[3] / l * sd * (F.w / 2 + 3), y = best[1] + best[2] / l * sd * (F.w / 2 + 3); if (!H.inBounds(x, y)) continue; const pz = z(x, y);
        parts.push(box(x, pz + .5, -y, .14, 1, .14, col), box(x, pz + 1.05, -y, .3, .12, .3, '#1F3B2C')); } } }
    // v4: a rake lying just outside each bunker (on the side away from the line of play, tines down), and a bench behind the green
    for (const L of H.spec.layers) { if (L.s !== 'bunker' && L.s !== 'pot') continue; const a0 = Math.atan2(L.x - H.cup[0] * .5 - H.tee[0] * .5, L.y - H.cup[1] * .5 - H.tee[1] * .5);
      for (let r = 1; r < 30; r += .5) { const x = L.x + Math.sin(a0) * r, y = L.y + Math.cos(a0) * r, sf = H.surf(x, y); if (sf === 'bunker' || sf === 'pot') continue; if (sf === 'water' || sf === 'green' || sf === 'path') break;
        const rx = x + Math.sin(a0) * .5, ry = y + Math.cos(a0) * .5, ra = a0 + 1.4;
        // v4-art3: the rake lies on the turf plane: oriented to the terrain normal (sampled over its length), resting on its handle and head
        const e = .9, gx = (z(rx + e, ry) - z(rx - e, ry)) / (2 * e), gy = (z(rx, ry + e) - z(rx, ry - e)) / (2 * e), nrm = new THREE.Vector3(-gx, 1, gy).normalize();
        const Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ra, 0)));
        let zm = -1e9; for (let t = -.9; t <= .9; t += .3) zm = Math.max(zm, z(rx + Math.sin(ra) * t, ry - Math.cos(ra) * t) - (gx * Math.sin(ra) * t - gy * Math.cos(ra) * t)); const base = new THREE.Vector3(rx, Math.max(zm, z(rx, ry)), -ry);
        const lp = (lx, ly, lz, w, h, d, col) => part(new THREE.BoxGeometry(w, h, d), col, new THREE.Matrix4().compose(new THREE.Vector3(lx, ly, lz).applyQuaternion(Q).add(base), Q, new THREE.Vector3(1, 1, 1)));
        parts.push(lp(0, .02, 0, .035, .035, 1.7, '#B08A5C'), lp(0, .025, .85, .5, .05, .06, '#2E2E2E')); for (let k = -2; k <= 2; k++) parts.push(lp(k * .11, .012, .89, .02, .024, .05, '#2E2E2E')); (D.rakes = D.rakes || []).push([rx, ry]); break; } }
    if (H.green) { const gx = H.green.x, gy = H.green.y, ax = gx - H.tee[0], ay = gy - H.tee[1], al = Math.hypot(ax, ay) || 1;
      // v4-art2: in play but off the line: beside/behind the green (90-150 deg off the tee line), on rough a few metres past the fringe, on level
      // ground, clear of sand, water, path and trees. Purely visual (no collider) and placed where approach shots do not finish.
      let placed = false; for (const sd of [1.9, -1.9, 2.3, -2.3, 1.6, -1.6]) for (let d = Math.max(H.green.rx, H.green.ry) + 6; d < 20 && !placed; d += 1) { const a = Math.atan2(ax, ay) + sd, bx = gx + Math.sin(a) * d, by = gy + Math.cos(a) * d, sf = H.surf(bx, by);
        if (!H.inBounds(bx, by) || placed || !/rough|semi|fescue|heather|deep|fringe/.test(sf)) continue; let bad = false; for (let k = 0; k < 8 && !bad; k++) { const q = k * .785, s2 = H.surf(bx + Math.sin(q) * 2.5, by + Math.cos(q) * 2.5); if (/water|bunker|pot|green|path|waste/.test(s2)) bad = true; }
        if (bad || Math.abs(z(bx + 1, by) - z(bx - 1, by)) > .12 || Math.abs(z(bx, by + 1) - z(bx, by - 1)) > .12) continue; let tr = false; try { tr = (H.treesNear(bx, by, 2) || []).length > 0; } catch (e) {} if (tr) continue;
        const bz = z(bx, by), ry = Math.atan2(gx - bx, gy - by), wood = SALT ? '#9C8D74' : '#7A5A3C';
        parts.push(box(bx, bz + .45, -by, 1.9, .07, .5, wood, ry), box(bx - Math.cos(ry) * 0 + Math.sin(ry) * -.22, bz + .78, -(by + Math.cos(ry) * -.22), 1.9, .4, .06, wood, ry),
          box(bx + Math.cos(ry) * .8, bz + .17, -(by - Math.sin(ry) * .8), .08, .6, .45, '#3A3A3A', ry), box(bx - Math.cos(ry) * .8, bz + .17, -(by + Math.sin(ry) * .8), .08, .6, .45, '#3A3A3A', ry)); D.bench = [bx, by]; placed = true; } }
    G.add(new THREE.Mesh(merge(parts), vc)); }
  yield;
  // ---------- bridges where the cart path meets water; fences on some holes ----------
  { const parts = []; for (const L of H.spec.layers) if (L.s === 'path') { const P = L.pts; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let run = null;
      for (let t = 0; t <= l; t += 1) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l, wet = H.surf(x, y) === 'water';
        if (wet && !run) run = [t, t]; if (wet) run[1] = t; if ((!wet || t + 1 > l) && run) { const t0 = run[0] - 3, t1 = run[1] + 3, mx = a[0] + (b[0] - a[0]) * (t0 + t1) / 2 / l, my = a[1] + (b[1] - a[1]) * (t0 + t1) / 2 / l, len = t1 - t0, ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
          const bz = Math.max(z(a[0] + (b[0] - a[0]) * t0 / l, a[1] + (b[1] - a[1]) * t0 / l), z(a[0] + (b[0] - a[0]) * t1 / l, a[1] + (b[1] - a[1]) * t1 / l)) + .3;
          parts.push(box(mx, bz, -my, 3.2, .25, len, '#8A6A48', ang)); for (const sd of [-1.5, 1.5]) { const ox = Math.cos(ang) * sd, oy = -Math.sin(ang) * sd; parts.push(box(mx + ox, bz + .55, -my - oy, .12, .1, len, '#6E5238', ang));
            for (let k = 0; k <= len; k += 2.5) { const f = (k - len / 2); parts.push(box(mx + ox + Math.sin(ang) * f, bz + .3, -my - oy - Math.cos(ang) * f, .14, .6, .14, '#5A4632', ang)); } } run = null; } } } }
    { const TKf = themeKey(H), FS = T.fence ? 'white' : TKf === 'saltmarsh' ? 'wire' : TKf === 'heath' ? 'rail' : null;   // v4-art3: per-course boundary fence along the back (white rail parkland, weathered post-and-wire links, split timber heath)
      if (FS) { const yF = Math.min(Y1 + 6, H.cup[1] + 60), st = FS === 'wire' ? 4 : 3, pc = FS === 'white' ? '#F2EBE8' : FS === 'wire' ? '#8A8070' : '#6E5238', rc = FS === 'white' ? '#F2EBE8' : FS === 'wire' ? '#5A5A58' : '#7E6040';
        for (let x = X0 + 4; x < X1 - 4; x += st) { const zz = zx(x, yF), z2 = zx(x + st, yF), lean = FS === 'wire' ? ((x * 7.3) % 1 - .5) * .12 : 0; parts.push(box(x, zz + .45, -yF, FS === 'wire' ? .12 : .16, 1.3, FS === 'wire' ? .12 : .16, pc, lean));
          const zm = (zz + z2) / 2; for (const hh of FS === 'wire' ? [.35, .65, .95] : [.45, .85]) parts.push(box(x + st / 2, zm + hh, -yF, st, FS === 'wire' ? .025 : .1, FS === 'wire' ? .025 : .07, rc)); } } }
    if (parts.length) G.add(new THREE.Mesh(merge(parts), vc)); }
  yield;
  // ---------- landmark and backdrop ----------
  const MK = (T.marks && (T.marks[H.id] || T.marks[H.baseId])) || T.mark; // v8: a pinned hole ('sm6v2@B', the Daily) keeps its landmark
  { const mk = MARKS[MK](themeKey(H)), g = merge(mk), m = new THREE.Mesh(g, vc), side = (H.spec.seed % 2) ? 1 : -1;
    let lx = MK === 'clubhouse' ? H.tee[0] + side * 30 : MK === 'boathouse' && D.waterPts ? D.boat[0] : (side > 0 ? X1 + 30 : X0 - 30);
    let ly = MK === 'clubhouse' ? H.tee[1] - 40 : MK === 'boathouse' && D.waterPts ? D.boat[1] : (Y0 + Y1) * .6;
    { // v4-art3: keep big landmarks out of every sightline to the green (tee, fairway line and approach cameras look along it): a corridor
      // round the play line (tee -> fairway centre -> cup) widened near the green; a boathouse slides round its pond, others step sideways.
      g.computeBoundingSphere(); const R = Math.min(14, g.boundingSphere.radius), F = H.spec.fair && H.spec.fair[0], line = [H.tee].concat(F ? F.pts : [], [H.cup]);
      const clr = (x, y) => { let m2 = 1e9; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
          const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), near = Math.max(0, 1 - Math.hypot(a[0] + dx * t - H.cup[0], a[1] + dy * t - H.cup[1]) / 80); m2 = Math.min(m2, d - R - 14 - 18 * near); }
        const gd = Math.hypot(x - H.cup[0], y - H.cup[1]); return Math.min(m2, gd - R - 30); };
      if (clr(lx, ly) < 0) { let best = null, bs = -1e9;
        if (MK === 'boathouse' && D.waterPts) for (const p of D.waterPts) { let cx = 0, cy = 0; for (const q of D.waterPts) { cx += q[0]; cy += q[1]; } cx /= D.waterPts.length; cy /= D.waterPts.length; const l = Math.hypot(p[0] - cx, p[1] - cy) || 1, x = p[0] + (p[0] - cx) / l * 7, y = p[1] + (p[1] - cy) / l * 7, c = clr(x, y); if (c > bs) { bs = c; best = [x, y]; } }
        if (!best || bs < 0) for (let d = 2; d < 120; d += 2) for (const sg of [1, -1]) { const ang = Math.atan2(H.cup[0] - H.tee[0], H.cup[1] - H.tee[1]) + sg * Math.PI / 2, x = lx + Math.sin(ang) * d, y = ly + Math.cos(ang) * d, c = clr(x, y); if (c > bs) { bs = c; best = [x, y]; } if (c >= 0) { d = 1e9; break; } }
        if (best) { lx = best[0]; ly = best[1]; } if (typeof window !== 'undefined') (window.__markMoves = window.__markMoves || []).push([H.id, MK, Math.round(bs)]); } }
    m.position.set(lx, zx(lx, ly) - .3, -ly); m.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; if (MK === 'clubhouse') m.rotation.y = Math.PI; G.add(m); D.mark = [lx, ly]; D.markKind = MK; if (T.mark === 'windmill') D.anim.push(t => {}); }
  // v6 Arvenwald: the cowbell marker post on a blind crest (spec.post: a red and white pole with a bell on top, the line to take), cows
  // with bells grazing the high pasture just outside the bounds, and white water where a creek falls steeply (all visual only, one mesh)
  yield;
  { const parts = [];
    if (H.spec.post) { const [px, py] = H.spec.post, pz = z(px, py); for (let k = 0; k < 6; k++) parts.push(box(px, pz + .75 + k * 1.5, -py, .36, 1.5, .36, k % 2 ? '#F2EBE8' : '#C9302C'));   // tall and bold: it must read on a phone from the tee
      parts.push(part(new THREE.CylinderGeometry(.3, .55, .75, 8), '#C9A23C', mt(px, pz + 9.4, -py)), part(new THREE.SphereGeometry(.14, 6, 4), '#5A4632', mt(px, pz + 8.95, -py))); }
    if (T.cows) for (let i = 0, n = 0; i < 300 && n < 9; i++) { const sd = rnd() < .5 ? -1 : 1, x = sd < 0 ? X0 - 8 - rnd() * 50 : X1 + 8 + rnd() * 50, y = Y0 + 40 + rnd() * (Y1 - Y0 - 40);
      if (!freeAt(x, y, 3) || Math.hypot(zx(x + 2, y) - zx(x - 2, y), zx(x, y + 2) - zx(x, y - 2)) > 1.2) continue; n++; const cz = zx(x, y), ry = rnd() * 6.28, dark = rnd() < .5 ? '#5A3E2A' : '#2A2622', ca = Math.cos(ry), sa = Math.sin(ry);
      const at = (fx, fy) => [x + ca * fx - sa * fy, -(y + sa * fx + ca * fy)]; const P = (fx, fy, h, w, hh, d, col) => { const q = at(fx, fy); parts.push(box(q[0], cz + h, q[1], w, hh, d, col, -ry)); };
      P(0, 0, 1.05, 2, .9, .9, dark); P(.5, .1, 1.1, .8, .7, .92, '#F2EBE8'); P(1.2, 0, 1.25, .55, .5, .45, dark); P(1.45, 0, 1.15, .2, .3, .38, '#E2B8A8'); P(1.1, 0, .72, .14, .2, .14, '#C9A23C');
      for (const [lx, ly] of [[.7, .3], [.7, -.3], [-.7, .3], [-.7, -.3]]) P(lx, ly, .32, .16, .64, .16, dark); }
    for (const L of H.spec.layers) if (L.s === 'water' && L.pts && L.level === 'bed') for (let i = 1; i < L.pts.length; i++) { const a = L.pts[i - 1], b = L.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 0; t < l; t += 1.5) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l, fall = Math.abs(zx(x + (b[0] - a[0]) / l, y + (b[1] - a[1]) / l) - zx(x - (b[0] - a[0]) / l, y - (b[1] - a[1]) / l)) / 2;
        if (fall < .35) continue; for (let k = 0; k < 3; k++) { const ox = (rnd() - .5) * L.w * .7, oy = (rnd() - .5) * L.w * .7, sz = .5 + rnd() * .7; parts.push(part(new THREE.IcosahedronGeometry(sz, 0), rnd() < .5 ? '#F4F8FA' : '#DCEAEE', mt(x + ox, z(x + ox, y + oy) + sz * .4, -(y + oy)))); } } }
    if (parts.length) G.add(new THREE.Mesh(merge(parts), vc)); }
  yield;
  { const parts = [], cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
    if (T.back === 'peaks') { const sky = C(world.preset.sky[0]), tint = c => C(c).lerp(sky, .28).getStyle();
      // v6 alpine: a full ring of big snow peaks standing on the mountain walls (the parkland peaks are a low arc ahead)
      const AL = themeKey(H) === 'alpine', NP = AL ? 26 : 16, pb = AL ? H.hExact(cx, cy) + 120 : -20, pm = AL ? 1.9 : 1, aStep = AL ? 6.283 / NP : .17;
      for (let i = 0; i < NP; i++) { const a = (AL ? 0 : -1.3) + i * aStep + rnd() * .08, R = (AL ? 1500 : 1150) + rnd() * 300, x = cx + Math.sin(a) * R, y = cy + Math.cos(a) * R, h = (240 + rnd() * 300) * pm, r = (190 + rnd() * 170) * (AL ? 1.5 : 1);
        const g = new THREE.ConeGeometry(r, h, 9, 4), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const yy = q.getY(k) / h + .5, j = (1 - yy) * .22 * (Math.sin(k * 7.3 + i) * .5 + .5); q.setX(k, q.getX(k) * (1 + j)); q.setZ(k, q.getZ(k) * (1 + j * .7)); q.setY(k, q.getY(k) + (yy > .05 && yy < .95 ? Math.sin(k * 3.1 + i) * h * .04 : 0)); } g.computeVertexNormals();
        parts.push(part(g, tint(i % 2 ? '#4E6270' : '#5C6F7C'), mt(x, pb + h / 2, -y, 1, 1, 1, rnd() * 3)));
        const sn = new THREE.ConeGeometry(r * (AL ? .5 : .36), h * (AL ? .5 : .36), 9, 1); parts.push(part(sn, tint('#FFFFFF'), mt(x, pb + h * (AL ? .75 : .82) + 1, -y, 1, 1, 1, rnd() * 3))); } }
    if (T.back === 'sea') { const g = new THREE.CircleGeometry(2400, 48, -1.2, 2.4); g.rotateX(-Math.PI / 2); g.dispose();   // v3o: a sea that reaches the horizon, deep inshore to pale at the skyline, never fogged
      const sa = world.cliff ? world.cliff.ang : Math.atan2(H.cup[0] - cx, H.cup[1] - cy), r = new THREE.RingGeometry(1, 5500, 64, 12, Math.PI / 2 - sa - 1.3, 2.6), q = r.attributes.position, cl = new Float32Array(q.count * 3), SM = themeKey(H) === 'saltmarsh', A = C(SM ? '#24566A' : '#3A7298'), B = C(SM ? '#AFC6D2' : '#B4CEDA'), t = new THREE.Color();   // swing-atmosphere: Saltmarsh's sea matches its sea in bounds (world.js uSeaD)
      for (let k = 0; k < q.count; k++) { t.copy(A).lerp(B, Math.pow(Math.hypot(q.getX(k), q.getY(k)) / 5500, .6)); cl[k * 3] = t.r; cl[k * 3 + 1] = t.g; cl[k * 3 + 2] = t.b; } r.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      r.rotateX(-Math.PI / 2); r.translate(cx, -6, -cy); const sm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), CL = world.cliff;
      // v3p: shore waves. Soft swell lines roll in toward the beach and break into broken foam, over shallow turquoise water
      if (CL) sm.onBeforeCompile = sh => { Object.assign(sh.uniforms, world.U, { uSD: { value: new THREE.Vector3(Math.sin(CL.ang), Math.cos(CL.ang), CL.cx * Math.sin(CL.ang) + CL.cy * Math.cos(CL.ang) + CL.D0 + 22) }, uSunD: { value: world.sunDir || new THREE.Vector3(.4, .8, .3) }, uSkyP: { value: C(world.preset.sky[0]).lerp(C('#FFFFFF'), .25) } });
        sh.vertexShader = 'varying vec3 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSW = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = 'uniform float uTime; uniform vec3 uSD, uSunD, uSkyP; varying vec3 vSW;\nfloat h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
          `vec2 sp = vec2(vSW.x, -vSW.z); float d = dot(sp, uSD.xy) - uSD.z; float near = exp(-max(d, 0.) / 60.);
  if (d < -10.) discard;   // swing-atmosphere: none inland of the beach (it showed as foam over the low coves in bounds, sm3v2 and sm6v2)
  outgoingLight = mix(outgoingLight, vec3(.36, .62, .62), near * .55);
  float wn = n2(sp * .05) * 2.5 + n2(sp * .21) * .8, ph = d * .09 + uTime * .55 + wn, crest = smoothstep(.82, .98, sin(ph)) * smoothstep(-6., 4., d) * exp(-max(d, 0.) / 28.);
  float brk = smoothstep(.35, .7, n2(sp * .6 + vec2(uTime * .3, 0.))) * .6 + .4;
  outgoingLight = mix(outgoingLight, vec3(.93, .95, .93), crest * brk * .8 + (1. - smoothstep(-6., 6., d)) * .5 * n2(sp * .9 + uTime * .5));
  outgoingLight *= .96 + .08 * n2(sp * .15 + uTime * .08);
  float far = smoothstep(20., 160., d) * (1. - smoothstep(900., 2600., d)), sw2 = sin(d * .035 + uTime * .35 + n2(sp * .012) * 6.);
  outgoingLight *= 1. + far * .06 * sw2;   // long swells rolling in
  float wc = smoothstep(.78, .95, n2(sp * vec2(.09, .05) + vec2(uTime * .12, uTime * .05))) * smoothstep(.2, 1., sw2) * far;
  outgoingLight = mix(outgoingLight, vec3(.92, .95, .96), wc * .55);   // scattered whitecaps on the swell tops
  { vec3 vv = normalize(cameraPosition - vSW); vec3 nn = normalize(vec3((n2(sp * .08 + uTime * .2) - .5) * .12 + sw2 * .03 * far, 1., (n2(sp * .08 - uTime * .17 + 3.) - .5) * .12));   // swing-atmosphere: open sea
    float fr = pow(1. - max(dot(nn, vv), 0.), 5.); outgoingLight = mix(outgoingLight, uSkyP, fr * .22);   // the sky in it, toward the horizon
    float gl = pow(max(dot(reflect(-vv, nn), uSunD), 0.), 180.); outgoingLight += vec3(1., .97, .9) * gl * (.6 + .8 * n2(sp * .7 + uTime * .9)); }   // the sun's glitter path
#include <opaque_fragment>`); };
      G.add(new THREE.Mesh(r, sm)); }
    if (T.back === 'mesas') { const sky = C(world.preset.sky[0]), tint = c => C(c).lerp(sky, .22).getStyle();
      for (let i = 0; i < 14; i++) { const a = -1.6 + i * .24 + rnd() * .1, R = 1000 + rnd() * 350, x = cx + Math.sin(a) * R, y = cy + Math.cos(a) * R, h = 70 + rnd() * 90, r = 60 + rnd() * 120, ry = rnd() * 3;
        parts.push(part(new THREE.CylinderGeometry(r * .8, r, h, 7, 1), tint(i % 3 ? '#B8673E' : '#C97B4A'), mt(x, -10 + h / 2, -y, 1, 1, .7 + rnd() * .5, ry)), part(new THREE.CylinderGeometry(r * .82, r * .82, h * .08, 7), tint('#E8B07A'), mt(x, -10 + h * .78, -y, 1, 1, .7, ry))); } }
    if (T.back === 'cliffs' && world.cliff) { const { ang, D0, zc } = world.cliff;   // the land ends just past the green (world.js folds the terrain down)
      const g = new THREE.RingGeometry(1, 5500, 64, 12, Math.PI / 2 - ang - 1.3, 2.6); { const q = g.attributes.position, cl = new Float32Array(q.count * 3), A = C('#2C6A93'), B = C('#A9CCDD'), t = new THREE.Color(); for (let k = 0; k < q.count; k++) { t.copy(A).lerp(B, Math.pow(Math.hypot(q.getX(k), q.getY(k)) / 5500, .6)); cl[k * 3] = t.r; cl[k * 3 + 1] = t.g; cl[k * 3 + 2] = t.b; } g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); } g.rotateX(-Math.PI / 2); g.translate(cx + Math.sin(ang) * D0, zc - 34, -(cy + Math.cos(ang) * D0)); const sea = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); G.add(sea);
      for (let i = -9; i <= 9; i++) { const a = ang + i * .085, R = D0 + 10 + Math.abs(i) * 4 + Math.sin(i * 1.7) * 6, x = cx + Math.sin(a) * R, y = cy + Math.cos(a) * R, w = 26 + rnd() * 16, top = zc - .6;
        parts.push(box(x, top - 17, -y, w, 34, 14, i % 2 ? '#8A8274' : '#9A9182', a), box(x, top + .1, -y, w + .6, .8, 14.5, '#6F8A4E', a), box(x + Math.sin(a) * 9, zc - 33.6, -(y + Math.cos(a) * 9), w + 4, .6, 4, '#E8EEF0', a)); } }
    if (T.back === 'town') for (let i = 0; i < 40; i++) { const a = 2.4 + rnd() * 1.4, R = 700 + rnd() * 200, x = cx + Math.sin(a) * R, y = cy + Math.cos(a) * R, w = 12 + rnd() * 18, h = 8 + rnd() * 26;
      parts.push(box(x, h / 2 - 2, -y, w, h, w, pick(['#C9BBA4', '#B8AE98', '#D8CDBA', '#9C968A']), a)); if (rnd() < .5) parts.push(roof(x, h - 2, -y, w * 1.1, w * .5, w * 1.1, '#8C3B2E')); if (i === 7) parts.push(part(new THREE.CylinderGeometry(2, 3, 60, 8), '#C9BBA4', mt(x, 30, -y)), part(new THREE.ConeGeometry(3.4, 14, 8), '#5A6A70', mt(x, 67, -y))); }
    if (parts.length) { const m = new THREE.Mesh(merge(parts), lam({ vertexColors: true, fog: false, emissive: '#1A2430' })); G.add(m); } }
  yield;
  if (T.cacti) { const L = []; for (let i = 0; i < 70; i++) { const side = i % 4, u = rnd(), x = side < 2 ? (side ? X0 - 4 - rnd() * 30 : X1 + 4 + rnd() * 30) : X0 + u * (X1 - X0), y = side < 2 ? Y0 + u * (Y1 - Y0) : (side === 2 ? Y0 - 4 - rnd() * 25 : Y1 + 4 + rnd() * 25); const cs = 3 + rnd() * 4, cr = rnd(); if (!wet(x, y)) L.push([x, y, cs, cr]); }
    const arm = (sx, h) => [part(new THREE.CylinderGeometry(.16, .18, .7, 7), '#5E7A4A', new THREE.Matrix4().makeRotationZ(sx * Math.PI / 2).premultiply(mt(sx * .4, h, 0))), part(new THREE.CylinderGeometry(.16, .16, 1.1, 7), '#5E7A4A', mt(sx * .72, h + .5, 0)), part(new THREE.SphereGeometry(.16, 7, 5), '#5E7A4A', mt(sx * .72, h + 1.05, 0))];
    const g = merge([part(new THREE.CylinderGeometry(.26, .3, 1, 8), '#55704A', mt(0, .5, 0)), part(new THREE.SphereGeometry(.26, 8, 6), '#55704A', mt(0, 1, 0)), ...arm(1, .55), ...arm(-1, .4)]);
    const m = inst(g, vc, L, p => { E.set(0, p[3] * 6.28, 0); Q.setFromEuler(E); M.compose(V.set(p[0], z(p[0], p[1]) - .1, -p[1]), Q, SC.set(p[2] * .45, p[2], p[2] * .45)); }, 'cacti'); m.castShadow = !!world.shadows; }
  yield;
  // ---------- ambient life: a cart driving the path, ducks on the water, a greenkeeper raking ----------
  { const path = H.spec.layers.find(L => L.s === 'path'); if (path) { const CC = CARTC[themeKey(H)] || CARTC._, cart = new THREE.Mesh(merge(cartModel(CC[0], CC[1])), vc); D.cart = cart;
      G.add(cart); const P = path.pts, seg = []; let L = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); L += l; }
      D.anim.push(t => { let d = (t * 3.2) % (2 * L); const back = d > L; if (back) d = 2 * L - d; let i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; } const a = P[i], b = P[i + 1], u = Math.min(1, d / seg[i]), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        cart.position.set(x + 1.2 * (back ? -1 : 1), z(x, y), -y); cart.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + (back ? 0 : Math.PI); }); }
    const W0 = H.wMesh && H.wMesh.deep.length ? H.wMesh.deep.reduce((a, p) => p[3] > a[3] ? p : a) : null; if (W0) { const n = 5, ducks = new THREE.InstancedMesh(merge([part(new THREE.SphereGeometry(.22, 8, 6), '#6E5A44', mt(0, .1, 0, 1, .7, 1.4)), part(new THREE.SphereGeometry(.12, 8, 6), '#2E6B4A', mt(0, .32, .22)), box(0, .3, .36, .06, .04, .12, '#E8A030')]), vc, n);
      const cx = W0[0], cy = W0[1], R = Math.min(W0[3] * .55, 7), lv = W0[2] + .03; ducks.name = 'ducks'; ducks.userData.wetOk = true; G.add(ducks);
      D.anim.push(t => { for (let i = 0; i < n; i++) { const a = t * .05 + i * .5, r = R * (.6 + i * .08), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .6; M.compose(V.set(x, lv + Math.sin(t * 2 + i) * .02, -y), Q.setFromEuler(E.set(0, -a + Math.PI, 0)), SC.setScalar(1)); ducks.setMatrixAt(i, M); } ducks.instanceMatrix.needsUpdate = true; }); }
    const bk = H.spec.layers.find(L => L.s === 'bunker'); if (bk) { const gk = new THREE.Mesh(merge([box(0, .5, 0, .4, 1, .3, '#3E5E46'), box(0, 1.25, 0, .5, .6, .32, '#3E5E46'), part(new THREE.SphereGeometry(.17, 8, 6), '#C99A74', mt(0, 1.75, 0)), box(0, 1.92, 0, .4, .08, .4, '#E8C547'), box(.35, 1, .3, .05, .05, 1.8, '#7A5A3C')]), vc);
      const gx = bk.x > (X0 + X1) / 2 ? X1 + 2.5 : X0 - 2.5, gy = bk.y; /* out of bounds, beside the bunker's side of the hole: he has no collider */ gk.position.set(gx, z(gx, gy), -gy); G.add(gk); D.anim.push(t => { gk.rotation.y = Math.sin(t * .7) * .4 + 1.5; gk.position.y = z(gx, gy) + Math.abs(Math.sin(t * 2.2)) * .03; }); } }
  world.decor = D; return D; }
export function decorTick(world, t) { if (world.decor) for (const f of world.decor.anim) f(t); }

// ---------- trees (v3j): one unit tree per species and variant, height 1, crown radius 1 (scaled per instance to the
// sim's [x, y, r, h]). Every leaf vertex is pulled inside the sim's tree collider (sim.js treeHit: 1.15 r wide at 20% of
// the height narrowing to the top), so what you see is what the ball hits. Vertex colours carry baked AO (dark at the
// base and inside the crown, light on top); aLeaf marks leaves (tinted per instance) against bark (kept as painted).
const ENVB = w => f => f < .26 || f > .98 ? 0 : w * Math.sqrt(Math.max(0, 1 - ((f - .62) / .36) ** 2)); // broadleaf / birch crown (sim.js)
const ENV = f => f < .2 ? 0 : Math.max(f <= .8 ? 1.15 * (.8 - f) / .6 : 0, f >= .555 ? .8 * (1.005 - f) / .45 : 0);
export function treeKit(seed = 1) { let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let EV = ENV, F0 = .2, F1 = 1; const leafAO = (g, cx, cy, cz, hue) => { const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), lf = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = Math.min(F1, Math.max(F0, y)), e = EV(f) * .97, r = Math.hypot(x, z);
      if (r > e) { x *= e / r; z *= e / r; } p.setXYZ(i, x, f, z);
      // normals: half lobe, half from the crown centre, so the crown shades as one mass with lumpy lobes
      const ox = x, oy = f - cy * .9, oz = z, ol = Math.hypot(ox, oy, oz) || 1; let nx = n.getX(i) + 2.2 * ox / ol, ny = n.getY(i) + 2.2 * oy / ol, nz = n.getZ(i) + 2.2 * oz / ol; const nl = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / nl, ny / nl, nz / nl);
      const ao = .5 + .5 * Math.min(1, (f - .15) / .7), out = Math.min(1, r / Math.max(.15, EV(f))), k = ao * (.72 + .28 * out) * hue;
      c[i * 3] = k * .96; c[i * 3 + 1] = k; c[i * 3 + 2] = k * .9; lf[i] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1)); return g; };
  const bark = (g, col, bands) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), lf = new Float32Array(p.count), cc = C(col);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), b = bands && (Math.sin(y * 61 + p.getX(i) * 40) > .7) ? .35 : 1, ao = .6 + .4 * Math.min(1, y * 3); c[i * 3] = cc.r * b * ao; c[i * 3 + 1] = cc.g * b * ao; c[i * 3 + 2] = cc.b * b * ao; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1)); return g; };
  const ni = g => { g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; };
  const lump = (g, amt, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * Math.sin(x * f + y * 1.7 * f + s % 7) * Math.cos(z * f * 1.3 - y * f); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
  // a tapered trunk (radius r0 at the base to r1 at height h) and a limb from (x0,y0,z0) to (x1,y1,z1)
  const trunk = (r0, r1, h, col, seg = 6, bands) => { const g = ni(new THREE.CylinderGeometry(r1, r0, h, seg, 3)); g.translate(0, h / 2, 0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < .06) { const k = 1 + (.06 - y) * 9; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } } g.computeVertexNormals(); return bark(g, col, bands); }; // root flare
  const limb = (a, b, r, col) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), g = ni(new THREE.CylinderGeometry(r * .45, r, L, 5)); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a[0], a[1], a[2]); g.computeVertexNormals(); return bark(g, col); };
  const lobe = (x, y, z, sx, sy, sz, det, hue) => { const g = lump(ni(new THREE.IcosahedronGeometry(1, det)), .1, 4.2); g.scale(sx, sy, sz); g.translate(x, y, z); return leafAO(g, x, y, z, hue); };
  const join = parts => { let n = 0; for (const p of parts) n += p.attributes.position.count; const out = new THREE.BufferGeometry(), A = { position: 3, normal: 3, color: 3, aLeaf: 1 };
    for (const k in A) { const arr = new Float32Array(n * A[k]); let o = 0; for (const p of parts) { arr.set(p.attributes[k].array, o); o += p.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(arr, A[k])); } return out; };
  // conifer: straight trunk, 5-6 drooping tiers with ragged hems
  const pine = lo => { EV = ENV; F0 = .2; F1 = 1; const P = [trunk(.07, .02, .96, '#6B4F3A', lo ? 4 : 6)], nT = lo ? 3 : 5 + Math.floor(rnd() * 2);
    for (let q = 0; q < nT; q++) { const y0 = .2 + q * (.72 / nT), r = ENV(y0 + .03) * (.92 + rnd() * .08), g = ni(new THREE.ConeGeometry(1, 1, lo ? 6 : 11, lo ? 1 : 2, true)), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -.45) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, y - .12 * (Math.sin(a * 5 + q) * .5 + .5)); } } // ragged, drooping hem
      g.computeVertexNormals(); g.scale(r, .3 + .22 / nT, r); g.translate(0, y0 + .15, 0); P.push(leafAO(g, 0, y0 + .15, 0, .82 + q * .06)); } return join(P); };
  // broadleaf: forked trunk, three or four limbs, a clustered crown of 6-9 lobes (low on the far LOD)
  const oak = lo => { EV = ENVB(1.1); F0 = .27; F1 = .97; const ENV = EV; const P = [trunk(.1, .05, .5, '#6E5541', lo ? 4 : 7)];
    if (lo) { P.push(lobe(0, .62, 0, 1.05, .36, 1.05, 1, .95)); return join(P); }
    const nL = 3 + Math.floor(rnd() * 2), tips = []; for (let q = 0; q < nL; q++) { const a = q / nL * 6.28 + rnd(), y = .55 + rnd() * .2, rr = ENV(y) * .45; const tip = [Math.cos(a) * rr, y, Math.sin(a) * rr]; tips.push(tip); P.push(limb([0, .42, 0], tip, .045, '#6E5541')); }
    P.push(lobe(0, .64, 0, .6, .3, .6, 1, 1.05)); for (const t of tips) P.push(lobe(t[0] * 1.3, t[1] - .02, t[2] * 1.3, .42 + rnd() * .12, .22 + rnd() * .05, .42 + rnd() * .12, 1, .9 + rnd() * .15));
    for (let q = 0; q < 3; q++) { const a = rnd() * 6.28, y = .32 + rnd() * .12, rr = ENV(y) * .6; P.push(lobe(Math.cos(a) * rr, y, Math.sin(a) * rr, .36, .17, .36, 1, .78)); } // lower skirt
    P.push(lobe(0, .84, 0, .4, .16, .4, 1, 1.15)); return join(P); };
  // birch: slim white trunk with dark bands, a slight S-bend, loose small clusters up the stem
  const birch = lo => { EV = ENVB(.8); F0 = .27; F1 = .97; const ENV = EV; const P = [trunk(.055, .02, .95, '#E9E5DA', lo ? 4 : 6, !lo)];
    const n = lo ? 2 : 7; for (let q = 0; q < n; q++) { const y = .35 + q * (.5 / n) + rnd() * .04, a = rnd() * 6.28, rr = ENV(y) * .4;
      P.push(lobe(Math.cos(a) * rr, y, Math.sin(a) * rr, lo ? .45 : .3 + rnd() * .1, lo ? .3 : .13 + rnd() * .05, lo ? .45 : .3 + rnd() * .1, lo ? 0 : 1, .85 + q * .04)); } return join(P); };
  const B = [pine, oak, birch]; return { near: B.map(f => [f(0), f(0), f(0)]), far: B.map(f => f(1)) };
}

// v4-art3: distant buildings for the far ring, one cluster in local metres (y up); per course: whitewashed cottages and a coastguard tower on the links, stone farmsteads and a church on the heath, a village with a spire and barns inland
export function village(TK, rnd) { const p = [], W = TK === 'saltmarsh' ? ['#F2EEE4', '#E8E2D6', '#DCD6C8'] : TK === 'heath' ? ['#B0A694', '#A49A88', '#C2B8A4'] : ['#E6DCC8', '#C9A27A', '#9A3B2C'], R = TK === 'saltmarsh' ? ['#4A5560', '#3A4450'] : TK === 'heath' ? ['#3E4A3A', '#5A4E44'] : ['#8C3B2E', '#5A4E44'];
  const n = 3 + Math.floor(rnd() * 4); for (let i = 0; i < n; i++) { const x = (rnd() - .5) * 60, z = (rnd() - .5) * 40, w = 7 + rnd() * 6, d = 5 + rnd() * 3, h = 4 + rnd() * 3, ry = Math.floor(rnd() * 2) * Math.PI / 2 + (rnd() - .5) * .3, M = mt(x, 0, z, 1, 1, 1, ry);
    const g1 = new THREE.BoxGeometry(w, h, d); g1.translate(0, h / 2 - 1, 0); p.push(part(g1, W[i % W.length], M)); const s = new THREE.Shape([new THREE.Vector2(-w / 2 - .3, 0), new THREE.Vector2(w / 2 + .3, 0), new THREE.Vector2(0, h * .6)]); const g2 = new THREE.ExtrudeGeometry(s, { depth: d + .6, bevelEnabled: false }); g2.translate(0, h - 1, -d / 2 - .3); p.push(part(g2, R[i % 2], M)); }
  if (rnd() < .6) { const x = 30 + rnd() * 10; if (TK === 'saltmarsh') { p.push(cyl(2, 2.4, 14, 8, '#F2EEE4', mt(x, 6, 0)), part(new THREE.ConeGeometry(2.6, 3, 8), '#4A5560', mt(x, 14.5, 0))); }
    else { p.push(box(x, 5, 0, 5, 12, 5, W[0]), part(new THREE.ConeGeometry(3.4, 12, 4), R[0], new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(mt(x, 16.5, 0))), box(x - 8, 3, 0, 12, 8, 7, W[0])); } }
  return p; }
export { merge as mergeParts };
