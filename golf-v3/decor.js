// Scout Golf v3 course dressing (presentation only; never read by the sim). Each hole gets a theme: tree mix, shrubs,
// wildflowers, rocks, reeds, a landmark and a backdrop, plus tee furniture, yardage posts, fences, bridges and a little
// ambient life (a cart on the path, ducks, a greenkeeper). Everything is instanced or merged so a hole stays ~40 draw calls.
// Decorative objects that the ball could visibly pass through stay low (shrubs < 1.2 m) or outside the playing bounds.
import * as THREE from 'three';
const C = c => new THREE.Color(c);
export const themeKey = H => { const q = typeof location !== 'undefined' ? (location.search.match(/[?&]theme=(\w+)/) || [])[1] : null;
  const cs = H.spec && COURSE_THEME[H.spec.course];
  return (q && THEMES[q]) ? q : (H.spec && H.spec.theme && THEMES[H.spec.theme]) ? H.spec.theme : THEMES[H.id] ? H.id : cs || 'home'; };
const COURSE_THEME = { saltmarsh: 'saltmarsh', heron: 'heath', alpine: 'alpine', augusta: 'augusta', lakes: 'lakes', augusta_front: 'augusta', lakes_front: 'lakes', pebble_front: 'pebble', pebble: 'pebble' }; // v11: both Pebble Beach nines wear the 'pebble' theme // v10c: the front nines wear their back nine's theme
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
  // v10: Augusta National. Lush Georgia parkland, tall pines, azaleas and camellias, bright white sand, pine-straw waste.
  augusta: { mix: [.72, .18, .1], leaf: ['#2F5A32', '#3E6E38', '#5C7A3A', '#C9A24A'], pine: [.38, .28, .16], flowers: ['#E8A0BF', '#F2EBE8', '#E7A3C4', '#F2C230'], mark: 'hut', marks: { au9: 'clubhouse', auf1: 'clubhouse', auf9: 'clubhouse' }, clubAt: { au9: 'green', auf9: 'green' }, boards: ['au3', 'au6', 'au9', 'auf9'], back: 'hills', shrub: '#8A3A5A',   // swing-landmarks-audio: the white clubhouse behind the 1st tee and the 9th and 18th greens, Masters-style leaderboards by four greens
    // swing-augusta-r2: the brilliant white silica sand, rust-brown pine straw under the loblollies, and golden bell (forsythia) yellow as bloom 5
    blooms: ['#E0457B', '#F08CB4', '#F4EEF0', '#C8283C', '#B0408A', '#F2C230'], stone: ['#B9AE9A', '#D4CAB6', '#A39784'],   // v10b: azalea magenta, pink and white, camellia red, a purple azalea; Augusta fieldstone for the bridges
    ground: { rk: .35, grass: ['#2F5A28', '#3A6A30'], fair: ['#4E8A3A', '#5A9644'], greenT: ['#3E7A32', '#4A8A3A'], sand: ['#FBFAF5', '#F3F1EA'], waste: ['#A8703F', '#96613A'] }, mood: 'park', sky: 'proc', amb: 'augusta', water: ['#2E5A5A', '#7AABAB'] },
  // v10: The Lakes, Sydney. Sandbelt-meets-wetlands: pale kikuyu, bold bright sand, paperbark and eucalyptus colour, tea-coloured water.
  lakes: { mix: [.35, .4, .25], leaf: ['#7A8A5E', '#8E9A6C', '#6C7C52', '#A3A276'], pine: [.2, .22, .18], flowers: ['#E8C547', '#FFFFFF', '#C7A05A', '#D8503C'], mark: 'hut', marks: { lk9: 'modernclub', lkf1: 'modernclub', lk2: 'boathouse' }, clubAt: { lk9: 'green' }, skyline: 1, back: 'hills', shrub: '#5C6B2E', rocks: 8,   // swing-landmarks-audio: a modern timber and glass clubhouse (1st tee, 18th green) and a far Sydney skyline
    reeds: 1, reedC: ['#6E8A40', '#9C9A58', '#B4A866'], blooms: ['#D8503C', '#E8C547'], stone: ['#C9B48E', '#DCCAA4', '#B09A74'],   // v10b: dense wetland reeds and rushes, bottlebrush red and wattle gold, Sydney sandstone
    ground: { rk: .5, grass: ['#8A9A4A', '#7A8A42'], fair: ['#9AB05A', '#A6BA66'], greenT: ['#7AA64C', '#86B056'], sand: ['#F0E2B4', '#E6D6A4'], waste: ['#E2D09A', '#D4C28C'] }, mood: 'links', sky: 'proc', amb: 'lakes', water: ['#2A5A58', '#7AB0A8'] },
  // v11: Pebble Beach Golf Links. Monterey Peninsula: Poa greens, kikuyu-rye rough, bright California sand, gnarled Monterey cypress, ice plant on the cliffs, the Pacific in bounds (back 'pacific': the open sea all round, below the land)
  pebble: { mix: [.62, .3, .08], leaf: ['#2E4A30', '#3A5636', '#4A6440', '#6E7A48'], pine: [.34, .26, .18], flowers: ['#E8508A', '#F2C230', '#FFFFFF', '#C64A9A'], mark: 'hut', marks: { pb9: 'clubhouse', pbf1: 'clubhouse' }, back: 'pacific', shrub: '#5E7A3A', rocks: 40,
    ground: { rk: .45, grass: ['#5E8240', '#6A8C48'], fair: ['#7CAE4E', '#88B858'], greenT: ['#6AA64A', '#76B054'], sand: ['#F2EAD2', '#E8DEC2'], waste: ['#B9A27A', '#A8926C'], rock: ['#7E766A', '#696258'] }, mood: 'pacific', sky: 'proc', amb: 'clifftop', water: ['#1E5E7E', '#7EC0D2'], fog: '#D4E2EA' },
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
// swing-landmarks-audio: Augusta's is the white Southern colonial house (white walls, dark green shutters and awning, a slate roof, the
// cupola on the ridge, a rail round the upper veranda) with a Masters-yellow flag
function clubhouse(TK) { const AU = TK === 'augusta', S = TK === 'saltmarsh' ? ['#F4F1EA', '#4A5560', '#2B3A44', '#C9C2B4'] : TK === 'heath' ? ['#B8AE9C', '#3E4A3A', '#2B3A44', '#9C9280'] : AU ? ['#F8F6F0', '#59615C', '#1F4A30', '#ECE8DE'] : ['#EFE6D6', '#8C3B2E', '#2B3A44', '#C9BBA4'], AC = AU ? '#14543A' : '#FF5408', FG = AU ? '#F7D417' : '#FF5408';
  const p = [box(0, .25, 0, 27, .5, 13, '#8A8378'), box(0, 2.75, 0, 26, 4.5, 12, S[0]), gable(0, 5, 0, 27, 4, 13, S[1]), box(-10.5, 2.5, 0, 6, 4, 11, S[0]), gable(-10.5, 4.5, 0, 6.6, 2.4, 11.6, S[1]),
    box(0, .55, 8.4, 24, .25, 4.2, '#7A5A3C'), box(0, 3.55, 8.6, 24.6, .18, 4.6, S[1]), ...windows(0, 2.8, 6.02, 22, 9, S[2]), box(0, 1.9, 6.05, 2.2, 2.8, .1, '#5A3E2A'),
    box(-9, 8, -2, 1.6, 3.2, 1.6, S[3]), box(9, 7.6, -2, 1.6, 2.6, 1.6, S[3]), box(-9, 9.7, -2, 1.9, .25, 1.9, '#6E6A62'), box(9, 9.0, -2, 1.9, .25, 1.9, '#6E6A62')];
  for (const x of [-11, -6, -1, 4, 9, 11.5]) p.push(cyl(.14, .14, 3, 6, '#F2EBE8', mt(x, 2.1, 10.3)));
  for (const x of [-5, 5]) { p.push(box(x, 6.2, 4.3, 2.4, 1.6, 2, S[0]), roof(x, 7, 4.3, 2.8, 1.1, 2.4, S[1]), box(x, 6.3, 5.32, 1.2, .9, .06, S[2])); }
  for (let i = 0; i < 3; i++) p.push(box(0, .35 - i * .1, 10.9 + i * .35, 3.5, .2, .35, '#9A9284'));
  p.push(cyl(.06, .08, 9, 6, '#E8E8E8', mt(16, 4.5, 8)), box(16.7, 8.4, 8, 1.4, .9, .04, FG), box(0, 7, 6.42, 6, .1, 1.4, AC), ...[-11, -4, 4, 11].map(x => box(x, .9, 11.5, 1.2, 1.4, 1.2, '#F2EBE8')));
  if (AU) { p.push(box(0, 9.9, 0, 3.2, 2.2, 3.2, S[0]), roof(0, 11, 0, 3.8, 1.7, 3.8, S[1]), cyl(.05, .05, 1.2, 4, '#E8E8E8', mt(0, 13.2, 0)), ...[-1, 1].map(sx => box(sx * .9, 9.9, 1.62, .55, 1.1, .05, S[2])),
      box(0, 4.35, 10.75, 24.6, .1, .1, '#F8F6F0'), ...[-12, -8, -4, 0, 4, 8, 12].map(x => box(x, 4.0, 10.75, .1, .8, .1, '#F8F6F0')),
      ...[-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10].map(x => box(x, 2.8, 6.06, .28, 1.05, .05, S[2]))); }   // the cupola with its windows, the veranda rail, green shutters
  return p; }
// swing-landmarks-audio: The Lakes' clubhouse, modern Australian: a sandstone plinth, a glazed ground floor with slim dark mullions, a
// spotted-gum timber upper floor with vertical battens and a ribbon window under a thin zinc skillion roof, a deck with a glass balustrade
// and a stair tower, a navy and gold club flag. ~70 boxes in the one landmark mesh (one draw call)
function modernclub() { const SS = '#CDB78F', GL = '#8FB2C2', GD = '#4E6E7E', TB = '#9A6B43', TD = '#76502F', RF = '#DAD8D2', DK = '#33393E', p = [];
  p.push(box(0, .5, 0, 32, 1, 14, SS), box(0, 2.6, 0, 30, 3.2, 12, GL), box(0, 4.35, .3, 31, .3, 13, RF), box(-3, 6.3, -.5, 22, 3.6, 10, TB), box(-3, 6.55, 4.54, 17, 1.5, .06, GD), box(12, 5.4, -1.5, 5.5, 8.8, 7, SS));
  for (let x = -14.5; x <= 14.6; x += 2.5) p.push(box(x, 2.6, 6.03, .14, 3.2, .1, DK));
  for (let x = -13.6; x <= 7.7; x += .9) if (Math.abs(x + 3) > 8.6) p.push(box(x, 6.3, 4.53, .12, 3.6, .08, TD)); else p.push(box(x, 5.35, 4.53, .12, .5, .08, TD), box(x, 7.75, 4.53, .12, .7, .08, TD));
  const rf = new THREE.BoxGeometry(24.5, .3, 12.5); rf.rotateX(.07); p.push(part(rf, RF, mt(-3, 8.35, -.5)));
  p.push(box(0, 1.1, 8.6, 30, .2, 5.2, TD), box(0, 1.7, 11.15, 30, 1, .05, '#BCD6DE'), box(0, 2.22, 11.15, 30.1, .06, .08, DK));
  for (const x of [-14.8, -7.4, 0, 7.4, 14.8]) p.push(box(x, 1.65, 11.15, .1, 1.1, .1, DK));
  p.push(cyl(.06, .08, 10, 6, '#ECECEC', mt(17.5, 5, 9)), box(18.3, 9.4, 9, 1.5, .95, .04, '#16295C'), box(18.3, 9.4, 9.03, 1.5, .18, .02, '#D4AF37'));
  return p; }
// swing-landmarks-audio: a Masters-style hand-operated leaderboard (green frame and posts, a white header with the green lettering, white
// name and score panels in rows, red numbers under par), about 9.5 m wide; one merged mesh, no collider, set out of bounds by the green
function leaderboard() { const G1 = '#0E5A34', W = '#F6F6F1', K = '#1C2A22', RD = '#C8102E', p = [];
  for (const sx of [-4.3, 4.3]) p.push(box(sx, 1.6, 0, .35, 3.2, .35, G1));
  p.push(box(0, 4.75, 0, 9.4, 3.9, .35, G1), box(0, 6.82, .1, 9.9, .25, .95, G1), box(0, 6.25, .19, 8.8, .5, .04, W));
  for (let i = 0; i < 7; i++) p.push(box(-1.6 + i * .53, 6.25, .22, .34, .34, .02, G1));   // L E A D E R S
  for (let r = 0; r < 6; r++) { const y = 5.65 - r * .52, nw = [1.9, 1.5, 2.3, 1.7, 2.1, 1.4][r]; p.push(box(-2.1, y, .19, 4.4, .4, .04, W), box(-4.1 + nw / 2, y, .22, nw, .2, .02, K));
    for (let c = 0; c < 6; c++) { const x = .75 + c * .62; p.push(box(x, y, .19, .5, .4, .04, W)); if (c >= 3) p.push(box(x, y, .22, .2, .26, .02, r < 4 ? RD : K)); } }
  return p; }
// swing-props: course furniture in a local frame (x across, y up, z along; turned ry about the vertical), merged into the decor mesh
const loc = (x, zz, y, ry = 0) => { const R = new THREE.Matrix4().makeRotationY(ry).setPosition(x, zz, -y), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  return (geo, col, lx, ly, lz, rx = 0, rz = 0) => part(geo, col, new THREE.Matrix4().compose(new THREE.Vector3(lx, ly, lz), q.setFromEuler(e.set(rx, 0, rz)), one).premultiply(R)); };
const BX = (w, h, d) => new THREE.BoxGeometry(w, h, d), CY = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n);
// a park bench: three seat slats and two back slats on cast-iron ends with arms (the back toward local +z)
const benchP = (L, wood, iron = '#2E2E2C') => { const p = []; for (let i = 0; i < 3; i++) p.push(L(BX(1.9, .045, .13), wood, 0, .45, -.16 + i * .15));
  for (let i = 0; i < 2; i++) p.push(L(BX(1.9, .11, .04), wood, 0, .66 + i * .16, .27 + i * .03, -.2));
  for (const sx of [-.86, .86]) p.push(L(BX(.06, .46, .06), iron, sx, .22, -.2), L(BX(.06, .92, .06), iron, sx, .45, .24, -.2), L(BX(.07, .05, .52), iron, sx, .64, -.02), L(BX(.06, .2, .06), iron, sx, .54, -.24), L(BX(.08, .04, .5), iron, sx, .02, 0));
  return p; };
// a ball washer: a green body with a paddle handle on a post, a towel on a hook, a base plate; a bin beside it
const washerP = L => [L(BX(.07, 1, .07), '#2B2B2B', 0, .5, 0), L(CY(.2, .22, .03, 10), '#3A3A38', 0, .015, 0), L(BX(.28, .34, .2), '#1F5F3A', 0, 1.12, 0), L(BX(.3, .04, .22), '#174A2C', 0, 1.3, 0),
  L(CY(.012, .012, .3, 5), '#C9C9C9', 0, 1.45, 0), L(new THREE.SphereGeometry(.035, 6, 4), '#1A1A1A', 0, 1.6, 0), L(BX(.18, .05, .05), '#1A1A1A', .09, 1.6, 0), L(BX(.02, .32, .13), '#F2EEE4', .16, .98, 0, 0, .08), L(BX(.06, .03, .03), '#C9C9C9', .16, 1.15, 0)];
const binP = L => [L(CY(.22, .2, .68, 10), '#2E4A36', 0, .34, 0), L(CY(.24, .24, .05, 10), '#24382A', 0, .7, 0), L(CY(.05, .05, .06, 6), '#1A1A1A', 0, .75, 0)];
// the tee sign: two posts, a framed board with the hole drawn on it (fairway, green and water in their colours)
const signP = (L, wet) => [L(BX(.1, 1.5, .1), '#4A3A2A', -.62, .75, 0), L(BX(.1, 1.5, .1), '#4A3A2A', .62, .75, 0), L(BX(1.5, .95, .08), '#1F3B2C', 0, 1.3, 0), L(BX(1.32, .78, .02), '#E9DAA9', 0, 1.3, .045),
  L(BX(.22, .6, .01), '#7FA650', -.05, 1.27, .06, 0, .3), L(new THREE.CylinderGeometry(.11, .11, .01, 10), '#5E9A48', .08, 1.56, .062, Math.PI / 2), L(BX(1.5, .06, .1), '#2A4A38', 0, 1.8, 0)].concat(wet ? [L(new THREE.CylinderGeometry(.09, .09, .01, 10), '#3E7A9A', -.32, 1.24, .062, Math.PI / 2)] : []);
// landmarks, in local metres; y up
const MARKS = {
  clubhouse: TK => clubhouse(TK), modernclub: () => modernclub(),
  clubhouseOld: () => [box(0, 2.5, 0, 26, 5, 12, '#EFE6D6'), gable(0, 5, 0, 27, 4, 13, '#8C3B2E'), box(0, 1, 7.5, 26, .3, 3, '#7A5A3C'), ...windows(0, 2.6, 6.02, 22, 9, '#2B3A44'),
    box(-9, 7.5, 0, 2, 3, 2, '#C9BBA4'), box(0, 7, 6.4, 6, .1, 1.4, '#FF5408'), ...[-11, -4, 4, 11].map(x => box(x, .7, 9.5, 1.2, 1.4, 1.2, '#F2EBE8'))],
  barn: () => [box(0, 3, 0, 14, 6, 10, '#9A3B2C'), gable(0, 6, 0, 14.6, 4.5, 10.4, '#4A4A4A'), box(0, 2, 5.05, 4, 4, .1, '#F2EBE8'), box(12, 4, 0, 4, 8, 4, '#B8B0A0'), roof(12, 8, 0, 4.4, 2, 4.4, '#5A6A70')],
  windmill: () => { const p = [part(new THREE.CylinderGeometry(2.2, 3.6, 14, 8), '#EFE6D6', mt(0, 7, 0)), part(new THREE.ConeGeometry(2.8, 3, 8), '#5A4632', mt(0, 15.5, 0))];
    for (let k = 0; k < 4; k++) { const m = new THREE.Matrix4().makeRotationZ(k * Math.PI / 2 + .3).premultiply(mt(0, 14, 3)); p.push(part(new THREE.BoxGeometry(1.4, 9, .15), '#F2EBE8', new THREE.Matrix4().makeTranslation(0, 4.5, 0).premultiply(m))); } return p; },
  lighthouse: () => { const p = []; for (let i = 0; i < 6; i++) p.push(part(new THREE.CylinderGeometry(2.2 - (i + 1) * .18, 2.2 - i * .18, 3.2, 16), i % 2 ? '#C94F3D' : '#F2EBE8', mt(0, 1.6 + i * 3.2, 0)));
    p.push(part(new THREE.CylinderGeometry(1.4, 1.4, 2, 12), '#FFE9A8', mt(0, 20.2, 0)), part(new THREE.ConeGeometry(1.7, 1.6, 12), '#2B3A44', mt(0, 22, 0)), box(4, 1.5, 0, 5, 3, 4, '#F2EBE8'), roof(4, 3, 0, 5.4, 1.5, 4.4, '#C94F3D'));
    // swing-props: a plinth, the gallery round the lantern with its rail, glazing bars, a vent and a ball, windows up the tower, a door, the keeper's cottage door and chimney
    p.push(part(new THREE.CylinderGeometry(2.6, 2.8, .8, 16), '#9A958A', mt(0, .4, 0)), part(new THREE.CylinderGeometry(2.1, 2.1, .2, 16), '#2B3A44', mt(0, 19.2, 0)), part(new THREE.TorusGeometry(2, .05, 4, 24), '#2B3A44', new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(mt(0, 20.15, 0))));
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; p.push(box(Math.cos(a) * 2, 19.7, Math.sin(a) * 2, .05, .9, .05, '#2B3A44'), box(Math.cos(a + .26) * 1.42, 20.2, Math.sin(a + .26) * 1.42, .07, 2, .07, '#2B3A44')); }
    p.push(part(new THREE.CylinderGeometry(.18, .25, .5, 8), '#2B3A44', mt(0, 23, 0)), part(new THREE.SphereGeometry(.22, 8, 6), '#2B3A44', mt(0, 23.4, 0)));
    for (const [y, a] of [[5, .4], [9.6, 2.2], [14, .9]]) { const r = 2.2 - y / 3.2 * .18 + .02; p.push(box(Math.cos(a) * r, y, Math.sin(a) * r, .45, .7, .45, '#2B3A44', -a)); }
    p.push(box(0, 1.6, 2.05, .9, 1.8, .2, '#2B3A44'), box(4, 1.1, 2.02, .9, 1.9, .06, '#4A5560'), box(2.7, 1.7, 2.02, .8, .8, .05, '#2B3A44'), box(5.3, 1.7, 2.02, .8, .8, .05, '#2B3A44'), box(5.4, 4.5, 0, .6, 1.4, .6, '#C9C2B4')); return p; },
  tower: () => [part(new THREE.CylinderGeometry(3, 3.4, 13, 10), '#9C968A', mt(0, 6.5, 0)), ...Array.from({ length: 8 }, (_, i) => box(Math.cos(i * .785) * 2.9, 13.5, Math.sin(i * .785) * 2.9, 1.1, 1.2, 1.1, '#9C968A')), box(5, 2, 1, 6, 4, .9, '#8C877C', .4)],
  adobe: () => [box(0, 2, 0, 12, 4, 8, '#D4A27A'), box(0, 4.15, 0, 12.4, .3, 8.4, '#C49268'), box(-3, 5.2, 0, 5, 2.2, 5, '#D9AA82'), box(0, 1.4, 4.05, 2, 2.8, .1, '#6E4A32'),
    ...windows(0, 2.4, 4.02, 9, 3, '#3A2E28'), ...Array.from({ length: 6 }, (_, i) => part(new THREE.CylinderGeometry(.12, .12, 1.2, 6), '#6E4A32', new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(mt(-5 + i * 2, 3.7, 4.4)))),
    part(new THREE.CylinderGeometry(.5, .6, 3.5, 8), '#5E7A4A', mt(8, 1.75, 2)), part(new THREE.CylinderGeometry(.3, .3, 1.6, 8), '#5E7A4A', new THREE.Matrix4().makeRotationZ(1.2).premultiply(mt(8.8, 2.4, 2)))],
  hut: () => [box(0, 1.6, 0, 7, 3.2, 5, '#8A7A66'), gable(0, 3.2, 0, 7.6, 2.6, 5.6, '#3E4A52'), box(2.4, 4.2, 0, .9, 2, .9, '#6E6A62'),
    // swing-props: a stone footing, plank lines, a door with a step, two windows with frames, a stone chimney cap, a bench by the door
    box(0, .2, 0, 7.3, .4, 5.3, '#7A766C'), ...[.8, 1.6, 2.4].map(y => box(0, y, 2.52, 7, .04, .03, '#6E604E')), box(-1.6, 1.15, 2.53, 1, 2, .06, '#4A3A2A'), box(-1.6, .1, 2.9, 1.2, .2, .6, '#7A766C'),
    box(1.2, 1.8, 2.53, .9, .8, .05, '#E8E0C8'), box(1.2, 1.8, 2.56, .75, .65, .03, '#2B3A44'), box(-3.53, 1.8, 0, .05, .8, .9, '#E8E0C8'), box(-3.56, 1.8, 0, .03, .65, .75, '#2B3A44'), box(2.4, 5.25, 0, 1.1, .2, 1.1, '#5A5650'),
    box(.3, .45, 3.1, 1.6, .08, .4, '#7A5A3C'), box(-.4, .22, 3.1, .08, .44, .35, '#5A4632'), box(1, .22, 3.1, .08, .44, .35, '#5A4632')],
  boathouse: () => { const p = [box(0, 2, 0, 9, 4, 7, '#6F8F9A'), gable(0, 4, 0, 9.6, 3, 7.6, '#F2EBE8'), box(0, .5, 7, 3, .25, 8, '#7A5A3C'), box(0, 2, 3.55, 3.5, 3, .1, '#2B3A44')];
    // swing-props: weatherboard lines, a framed boat door, side windows, the jetty on pilings with a rail and a moored rowing boat, a lantern
    for (let y = .5; y < 4; y += .45) p.push(box(0, y, 3.52, 9, .04, .03, '#5E7E8A'), box(4.52, y, 0, .03, .04, 7, '#5E7E8A'));
    p.push(box(0, 3.6, 3.58, 3.9, .2, .1, '#F2EBE8'), box(-1.85, 2, 3.58, .2, 3.2, .1, '#F2EBE8'), box(1.85, 2, 3.58, .2, 3.2, .1, '#F2EBE8'), box(4.53, 2.3, -1.5, .05, .9, 1.2, '#2B3A44'), box(4.53, 2.3, 1.5, .05, .9, 1.2, '#2B3A44'), box(4.56, 2.3, -1.5, .04, 1.05, 1.35, '#F2EBE8'));
    for (let z = 3.6; z <= 11; z += 1.6) for (const x of [-1.4, 1.4]) p.push(cyl(.12, .14, 1.6, 6, '#5A4632', mt(x, -.2, z)), cyl(.05, .05, .9, 5, '#5A4632', mt(x, 1.05, z)));
    p.push(box(1.4, 1.45, 7.3, .06, .06, 7.4, '#6E5238'), box(-1.4, 1.45, 7.3, .06, .06, 7.4, '#6E5238'));
    const hull = new THREE.CylinderGeometry(.6, .6, 3.6, 10, 1, false, 0, Math.PI); hull.rotateZ(Math.PI / 2); hull.rotateY(Math.PI / 2); hull.scale(1, .6, 1); p.push(part(hull, '#E8E0C8', mt(2.6, .25, 9)), box(2.6, .3, 9, 1.1, .05, 3.4, '#7A5A3C'));
    p.push(box(1.4, 1.75, 3.6, .2, .3, .2, '#2B2B2B'), box(1.4, 1.75, 3.6, .14, .2, .14, '#FFE9A8')); return p; },
  mill: () => { const p = [box(0, 3, 0, 9, 6, 8, '#B8AE98'), gable(0, 6, 0, 9.6, 3.5, 8.6, '#7A3B2E')]; const w = new THREE.CylinderGeometry(3.2, 3.2, .8, 16); w.rotateX(Math.PI / 2); w.rotateY(Math.PI / 2); p.push(part(w, '#5A4632', mt(5, 3, 0)));
    // swing-props: the wheel's hub, spokes and paddles, windows with sills, a door, a chimney, the leat that feeds the wheel
    p.push(part(new THREE.CylinderGeometry(.5, .5, 1.1, 8), '#3A2E22', new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(mt(5, 3, 0))));
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, R = new THREE.Matrix4().makeRotationX(a); if (k < 6) p.push(part(new THREE.BoxGeometry(.1, .16, 6.3), '#4A3A2A', R.clone().premultiply(mt(5.45, 3, 0))));
      p.push(part(new THREE.BoxGeometry(.9, .1, .75), '#6E5238', new THREE.Matrix4().makeTranslation(0, 0, 3.2).premultiply(R).premultiply(mt(5.45, 3, 0)))); }
    for (const z of [-2.6, 0, 2.6]) for (const y of [2, 4.4]) p.push(box(4.53, y, z, .06, 1, .8, '#2B3A44'), box(4.6, y - .55, z, .14, .08, 1, '#9A9284'));
    p.push(box(-4.53, 1.2, 0, .08, 2.4, 1.3, '#4A3A2A'), box(-2.5, 8.3, -2.5, 1, 2.2, 1, '#9A9284'), box(5.4, 6.3, 0, 1.2, .3, 1.4, '#6E5238')); return p; } };
// ---- swing-props: ground-object shapes, made in code once per kind (no textures) ----
// a rock: a welded icosahedron pushed about by a few waves (a boulder, not a gem), the base flattened into the ground. Vertex colours: the
// stone with darker strata and cracks, pale lichen rosettes and moss on the faces that look up, dark where it meets the ground
const _wav = (x, y, z, ph) => Math.sin(x * 2.1 + ph) * Math.cos(z * 1.7 - ph * .6) * .5 + Math.sin(y * 3.3 + x * 1.3 + ph * 1.7) * .25 + Math.sin((x - z) * 5.1 + ph * 2.3) * .12;
const _weld = g => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, map = new Map(), pos = [], idx = []; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
    let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o; };
const _ROCK = {};
export function rockGeo(det = 1, stone = '#8E8A80', moss = '#6E7A44', flat = true) { const key = det + stone + moss + flat; if (_ROCK[key]) return _ROCK[key];
  const g = _weld(new THREE.IcosahedronGeometry(1, det)), p = g.attributes.position, ph = 1.7;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + .22 * _wav(x, y, z, ph) + .1 * Math.sign(Math.sin(x * 4 + z * 3)) * Math.abs(Math.sin(y * 6)); x *= k * 1.15; z *= k; y *= k * .78;
    if (y < -.18) y = -.18 - (y + .18) * .25;   // a flat base that sits in the ground
    p.setXYZ(i, x, y, z); }
  let out = flat ? g.toNonIndexed() : g; out.computeVertexNormals(); const q = out.attributes.position, n = out.attributes.normal, c = new Float32Array(q.count * 3), S = C(stone), L = C('#C9C7A8'), L2 = C('#B89A5A'), M = C(moss), t = new THREE.Color();
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), up = n.getY(i), str = .9 + .12 * Math.sin(y * 17 + x * 2) + .05 * Math.sin((x + z) * 23);
    t.copy(S).multiplyScalar(str * (.62 + .38 * Math.min(1, (y + .2) * 1.8)));   // strata, dark at the foot
    const lich = Math.max(0, Math.sin(x * 9.1 + z * 6.3) * Math.sin(z * 7.7 - y * 5.2) + Math.sin(x * 3.1 - z * 4.7) * .4 - .55) * Math.max(0, up + .2);
    if (lich > 0) t.lerp((Math.sin(x * 13 + z * 11) > .3 ? L2 : L), Math.min(.8, lich * 2.2));   // pale and ochre lichen rosettes
    if (up > .55) t.lerp(M, Math.min(.55, (up - .55) * 1.6 * (.6 + .4 * Math.sin(x * 5 + z * 4))));   // moss on the top
    c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
  out.setAttribute('color', new THREE.BufferAttribute(c, 3)); return _ROCK[key] = out; }
// a rock in a merged mesh (the tee boulders): the shape at radius r in its stone colour, placed by m
const rockPart = (r, stone, m) => { const g = rockGeo(1, stone, '#5E7040').clone(); g.scale(r, r, r); g.applyMatrix4(m); return g; };
// a bush: four to six leafy masses in one welded mesh, dark underneath and inside, light on top; gorse adds yellow flowers on the faces in the sun
const _BUSH = {};
export function bushGeo(gorse = false, col = '#3E6131', bloom = null) { const key = gorse + col + (bloom || ''); if (_BUSH[key]) return _BUSH[key];
  let sd = gorse ? 71 : 37; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, parts = [], G = C(col), Y = C(bloom || '#E8C53A'), Y2 = bloom ? C(bloom).lerp(C('#FFFFFF'), .3) : C('#F2D85A'), t = new THREE.Color(), nM = gorse ? 6 : 5;
  for (let m = 0; m < nM; m++) { const a = m / nM * 6.28 + r() * .8, d = m === 0 ? 0 : .45 + r() * .3, sz = m === 0 ? .78 : .5 + r() * .25, g = _weld(new THREE.IcosahedronGeometry(1, 1)), p = g.attributes.position, ph = r() * 9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .14 * Math.sin(x * 4 + ph) * Math.cos(z * 3.6 - y * 2 + ph); p.setXYZ(i, x * k * sz + Math.cos(a) * d, Math.max(-.05, y * k * sz * .72 + .42 + (m ? -.08 : .12)), z * k * sz + Math.sin(a) * d); }
    g.computeVertexNormals(); const n = g.attributes.normal, c = new Float32Array(p.count * 3), warm = (r() - .5) * .16;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = Math.min(1, Math.hypot(x, z) / 1.1), up = n.getY(i), k = (.5 + .5 * Math.min(1, y / .95)) * (.78 + .22 * out) * (.86 + .2 * (up * .5 + .5));
      t.copy(G).multiplyScalar(k); t.r *= 1 + warm; t.b *= 1 - warm;
      if (gorse && up > -.1 && Math.sin(x * 23 + z * 19) * Math.sin(y * 21 - x * 7) > .25) t.lerp(Math.sin(x * 31) > 0 ? Y : Y2, .85 * (.6 + .4 * up));   // gorse flowers
      else if (bloom && up > -.35 && Math.sin(x * 17 + z * 13) * Math.sin(y * 15 - x * 5) > -.35) t.lerp(Math.sin(x * 29 + z * 7) > 0 ? Y : Y2, .9 * (.65 + .35 * Math.max(0, up)));   // v10b: a bush in full bloom
      c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
    g.setAttribute('normal', n); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); parts.push(g); }
  let nv = 0, ni = 0; for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; } const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cl = new Float32Array(nv * 3), idx = new Uint16Array(ni); let o = 0, io = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); cl.set(g.attributes.color.array, o * 3); for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + o; o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(cl, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return _BUSH[key] = out; }
// swing-perf-3: the decor in steps (a generator that yields between its parts), so the next hole's decor is made in slices while the
// hole-out card shows (world.js holeSteps). dress() makes it all at once
export function dress(world, H, G, desat) { const it = dressSteps(world, H, G, desat); let r; while (!(r = it.next()).done); return r.value; }
export function* dressSteps(world, H, G, desat) {
  const TK = themeKey(H), T = THEMES[TK], [X0, X1, Y0, Y1] = H.bounds, D = { anim: [], props: [] }, QQ = world.Q || {};   // D.props: the placed ground objects [x, y, kind] (surface.test.mjs checks them)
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
  // swing-props: bushes as clusters of leafy masses with depth (dark inside and underneath), gorse in its own mesh with its flowers
  const shC = C(T.shrub), bush = shrubs.filter(p => p[3] < 2), gorse = shrubs.filter(p => p[3] >= 2), bm = lam({ vertexColors: true });
  inst(bushGeo(false, '#FFFFFF'), bm, bush, (p, i, m) => { M.compose(V.set(p[0], z(p[0], p[1]) - .12, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.set(p[2] * 1.25, p[2] * (.85 + p[3] * .3), p[2] * 1.25)); m.setColorAt(i, desat(shC).multiplyScalar(.85 + p[3] * .3)); }, 'shrubs');
  if (H.spec.blooms && T.blooms) { let s2 = (H.spec.seed || 1) * 104729 + 7; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647, BL = T.blooms, grp = BL.map(() => []);
    // v10b: flowering shrub banks placed by the hole (spec.blooms: { x, y, r, n, c }): azaleas and camellias at Augusta, bottlebrush and wattle at The Lakes.
    // Low (under 1.15 m, like the other shrubs, so no ball visibly passes through one) and never on a fairway, green, fringe, tee, sand, path or water
    const okB = (x, y) => { for (const [dx, dy] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) if (/fairway|green|fringe|tee|bunker|pot|path|water/.test(H.surf(x + dx, y + dy)) || wet(x + dx, y + dy)) return false; return true; };
    for (const b of H.spec.blooms) for (let i = 0; i < (b.n || 10); i++) { const a = r2() * 6.28, d = Math.sqrt(r2()) * b.r, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d, k = b.c != null ? b.c % BL.length : Math.floor(r2() * BL.length), sz = .7 + r2() * .3, rr = r2(); if (okB(x, y)) grp[k].push([x, y, sz, rr]); }
    D.blooms = 0; BL.forEach((c, k) => { if (!grp[k].length) return; D.blooms += grp[k].length; inst(bushGeo(false, '#3A5A2E', c), bm, grp[k], (p, i, m) => { M.compose(V.set(p[0], z(p[0], p[1]) - .1, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.set(p[2] * 1.4, p[2] * 1.0, p[2] * 1.4)); m.setColorAt(i, desat('#FFFFFF').multiplyScalar(.9 + p[3] * .2)); }, 'blooms'); }); }
  if (gorse.length) inst(bushGeo(true, '#4E5A2C'), bm, gorse, (p, i, m) => { M.compose(V.set(p[0], z(p[0], p[1]) - .12, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.set(p[2] * 1.3, p[2] * (.75 + (p[3] % 1) * .3), p[2] * 1.3)); m.setColorAt(i, desat('#FFFFFF').multiplyScalar(.85 + (p[3] % 1) * .25)); }, 'gorse');
  yield;
  // ---------- wildflowers: drifts of coloured points in rough and fescue ----------
  // swing-props: a drift is five to nine clumps, each a tight group of flowers on one plant (so they read as plants, not a spray of dots),
  // only on rough, fescue or out of bounds and never within 6 m of a fairway, a green or a tee. Round heads with a dark eye (Q.flowerHeads)
  { const pos = [], col = [], sz = [], play = /fairway|green|fringe|tee/, away = (x, y) => { for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [4.2, 4.2], [-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2]]) if (play.test(H.surf(x + dx, y + dy))) return false; return true; };
    for (let k = 0; k < 45; k++) { const cx = X0 + rnd() * (X1 - X0), cy = Y0 + rnd() * (Y1 - Y0); if (!freeAt(cx, cy, 3) && !away(cx, cy)) continue; const fc = desat(pick(T.flowers)), r = 2.5 + rnd() * 6, nc = 5 + Math.floor(rnd() * 5);
      for (let q = 0; q < nc; q++) { const a0 = rnd() * 6.28, d0 = Math.sqrt(rnd()) * r, qx = cx + Math.cos(a0) * d0, qy = cy + Math.sin(a0) * d0, cr = .25 + rnd() * .5, nf = 6 + Math.floor(rnd() * 12), hh = .14 + rnd() * .22;
        const sf0 = H.surf(qx, qy); if ((sf0 !== 'rough' && sf0 !== 'fescue' && sf0 !== 'ob') || wet(qx, qy) || !away(qx, qy)) continue;
        for (let i = 0; i < nf; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * cr, x = qx + Math.cos(a) * d, y = qy + Math.sin(a) * d;
          pos.push(x, z(x, y) + hh * (.7 + rnd() * .5), -y); const c = fc.clone().multiplyScalar(.82 + rnd() * .3); col.push(c.r, c.g, c.b); sz.push(.75 + rnd() * .6); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSz', new THREE.Float32BufferAttribute(sz, 1));
    const pm = new THREE.PointsMaterial({ size: .17, vertexColors: true, sizeAttenuation: true });
    if (QQ.flowerHeads) pm.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aSz;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  vec2 fq = gl_PointCoord - .5; float fr = length(fq), fa = atan(fq.y, fq.x); if (fr > .5 * (.72 + .28 * abs(cos(fa * 2.5)))) discard;`).replace('#include <opaque_fragment>', `outgoingLight *= fr < .13 ? .45 : .92 + .2 * fr;   // the flower's eye, lighter petal tips
  #include <opaque_fragment>`); };
    G.add(new THREE.Points(g, pm)); D.flowers = pos.length / 3; }
  yield;
  // ---------- rocks: outcrops outside play, stones on shores ----------
  const rocks = []; for (let i = 0; i < (T.rocks || 12); i++) { const x = X0 - 10 + rnd() * (X1 - X0 + 20), y = Y0 + rnd() * (Y1 - Y0 + 40); if ((freeAt(x, y, 3) || !H.inBounds(x, y)) && !wet(x, y)) rocks.push([x, y, .6 + rnd() * (T.rocks ? 2.2 : 1.2), rnd()]); }
  // v3q: reeds, stones, lily pads and ducks follow the mesh world.js built from the shared water outline (H.wMesh)
  const shore = [], pads = [], stones = []; if (H.wMesh && H.wMesh.rim.length) { const pts = H.wMesh.rim.filter((p, k) => k % 2 === 0), ph = rnd() * 9;
    // reeds grow in clumps with gaps and stones gather in small groups, placed by position (not rim order) so clumps sit in coves and on points alike
    pts.forEach(p => { const cl = Math.sin(p[0] * .23 + ph) * Math.cos(p[1] * .19 + ph * 1.7) * 1.3 + Math.sin((p[0] - p[1]) * .061 + ph * 3) * .7, r = rnd();
      if (cl > (T.reeds ? .55 - .7 * T.reeds : .55)) { const nb = 2 + Math.floor(rnd() * (T.reeds ? 6 : 4)); for (let b = 0; b < nb; b++) shore.push([p[0] + (rnd() - .5) * (T.reeds ? 2.6 : 1.8), p[1] + (rnd() - .5) * (T.reeds ? 2.6 : 1.8), (.6 + rnd() * .9) * (T.reeds ? 1.25 : 1), rnd()]); }   // v10b: T.reeds, the wetland banks of The Lakes
      else if (cl < -1.0 && r < .5) for (let b = 0; b < 2 + Math.floor(rnd() * 3); b++) stones.push([p[0] + (rnd() - .5) * 1.6, p[1] + (rnd() - .5) * 1.6, .18 + rnd() * .4, rnd()]);
      else if (r < .05) stones.push([p[0], p[1], .3 + rnd() * .4, rnd()]); });
    const dp = H.wMesh.deep; if (themeKey(H) !== 'saltmarsh' && dp.length > 6) { const near = dp.filter(p => p[3] < 6.5);   // lily pads drift in two or three sheltered groups near the bank
      for (let gk = 0; gk < 3 && near.length; gk++) { const c = near[Math.floor(rnd() * near.length)], n = 4 + Math.floor(rnd() * 7); for (let b = 0; b < n; b++) { const q = near[Math.floor(rnd() * near.length)], f = rnd() * .5; if (Math.hypot(q[0] - c[0], q[1] - c[1]) > 9) continue; pads.push([c[0] + (q[0] - c[0]) * f + (rnd() - .5) * 2, c[1] + (q[1] - c[1]) * f + (rnd() - .5) * 2, .35 + rnd() * .45, rnd(), c[2] + .03]); } } }
    D.waterPts = pts; { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, mx = (H.tee[0] + H.cup[0]) / 2, my = (H.tee[1] + H.cup[1]) / 2, sc = q => (q[0] - cx) * (cx - mx) + (q[1] - cy) * (cy - my), p = pts.reduce((a, q) => sc(q) > sc(a) ? q : a, pts[0]), l = Math.hypot(p[0] - cx, p[1] - cy) || 1; D.boat = [p[0] + (p[0] - cx) / l * 7, p[1] + (p[1] - cy) / l * 7]; } }
  // swing-props: rocks with a real shape (rockGeo), lichen and moss; the stone per course (granite, sandstone, grey links stone)
  const RS = TK === 'alpine' ? ['#8E8C86', '#5E7040'] : TK === 'heath' ? ['#A08E74', '#6E7A3E'] : TK === 'saltmarsh' ? ['#8A8A84', '#7A7A4A'] : ['#8E8A80', '#5E7A3A'], rg = rockGeo(QQ.rockDetail || 1, RS[0], RS[1]), rmat = lam({ vertexColors: true, flatShading: true });
  const rockAt = (p, i, m) => { const a = p[3] * 9, sq = .75 + (p[3] * 7 % 1) * .5; M.compose(V.set(p[0], zx(p[0], p[1]) - p[2] * .08, -p[1]), Q.setFromEuler(E.set((p[3] - .5) * .25, a, ((p[3] * 13) % 1 - .5) * .25)), SC.set(p[2] * sq, p[2] * (.6 + p[3] * .5), p[2] / sq)); m.setColorAt(i, desat('#FFFFFF').multiplyScalar(.82 + p[3] * .3)); };
  inst(rg, rmat, rocks, rockAt, 'rocks'); inst(rg, rmat, stones, rockAt, 'shore-stones', true); // stones in the shallows
  { const pg = new THREE.CircleGeometry(1, 12, .35, 5.6); pg.rotateX(-Math.PI / 2);
    inst(pg, lam({ side: THREE.DoubleSide }), pads, (p, i, m) => { M.compose(V.set(p[0], p[4], -p[1]), Q.setFromEuler(E.set(0, p[3] * 6.28, 0)), SC.setScalar(p[2])); m.setColorAt(i, desat(p[3] > .8 ? '#8FA650' : p[3] > .4 ? '#5E7E3A' : '#4E6E36').multiplyScalar(.85 + p[3] * .25)); }, 'lily-pads', true); }
  // reeds on the shore
  const rd = new THREE.ConeGeometry(.04, 1, 3); rd.translate(0, .5, 0); const reedG = merge([0, 1, 2, 3, 4].map(k => part(rd, '#ffffff', new THREE.Matrix4().makeRotationZ((k - 2) * .12).premultiply(mt((k - 2) * .09, 0, (k % 2) * .08)))));
  inst(reedG, world.sway(lam({ vertexColors: true }), .4), shore, (p, i, m) => { M.compose(V.set(p[0], zx(p[0], p[1]) - .2, -p[1]), Q.setFromEuler(E.set(0, p[3] * 6, 0)), SC.set(T.reeds ? 1.7 : 1, p[2] * 1.4, T.reeds ? 1.7 : 1)); m.setColorAt(i, desat(T.reedC ? T.reedC[Math.floor(p[3] * T.reedC.length) % T.reedC.length] : p[3] > .5 ? '#7E8F45' : '#A39A55')); }, 'reeds', true);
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
        const dk = tr() < .5; parts.push(rockPart(r, dk ? '#8E8C86' : '#7A7872', new THREE.Matrix4().compose(new THREE.Vector3(x, z(x, y) - r * .06, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler((tr() - .5) * .3, tr() * 6, 0)), new THREE.Vector3(1.2, .85, 1)))); }   // swing-props: real rock shapes
      for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) { const [x, y] = at(sd * (4.6 + k * 1.1 + tr() * .8), 8.5 + k * 1.3 + tr() * 1.5), r = .35 + tr() * .45;   // the pad's front corners: a rim of stones, the middle left open
        const lt = tr() < .5; parts.push(rockPart(r, lt ? '#A5A29A' : '#918E87', new THREE.Matrix4().compose(new THREE.Vector3(x, z(x, y) - r * .05, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler((tr() - .5) * .3, tr() * 6, 0)), new THREE.Vector3(1.3, .75, 1.1)))); } }
    // swing-props: the tee sign (the hole drawn on it), a slatted bench with iron ends, a ball washer with its paddle and towel, and a bin: beside
    // and behind the tee, out of the line of play (the same places as before; D.props keeps them for surface.test.mjs)
    const WOOD = SALT ? '#9C8D74' : HERON ? '#7A6046' : '#7A5A3C', hasW = H.spec.layers.some(L => L.s === 'water');
    // a free spot near (x, y): the nearest point, in rings out to 9 m, with no fairway, green, fringe, sand or water within r (the tee is allowed)
    const offPlay = (x, y, r) => { for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { if (/fairway|green|fringe|bunker|pot|water/.test(H.surf(x + dx, y + dy)) || wet(x + dx, y + dy)) return false; } return true; };
    const spot = (x, y, r = 1) => { if (offPlay(x, y, r)) return [x, y]; for (let d = 1; d <= 9; d += 1) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, q = [x + Math.cos(a) * d, y + Math.sin(a) * d]; if (offPlay(q[0], q[1], r)) return q; } return null; };
    let [sx, sy] = spot(tx - 8, ty - 4) || [tx - 8, ty - 4]; parts.push(...signP(loc(sx, z(sx, sy), sy, 0), hasW)); D.props.push([sx, sy, 'sign']);
    const [bx, by] = spot(tx + 8.5, ty - 2) || [tx + 8.5, ty - 2]; parts.push(...benchP(loc(bx, z(bx, by) - .02, by, Math.PI / 2), WOOD)); D.props.push([bx, by, 'bench']);
    const [wx, wy] = spot(tx - 7.5, ty + 3) || [tx - 7.5, ty + 3]; parts.push(...washerP(loc(wx, z(wx, wy), wy, .3))); D.props.push([wx, wy, 'washer']);
    { const [nx, ny] = spot(wx - .9, wy - .5, .6) || [wx - .9, wy - .5]; parts.push(...binP(loc(nx, z(nx, ny), ny))); D.props.push([nx, ny, 'bin']); }
    // yardage posts at 100/150/200 m from the pin, at the edge of the main fairway
    const F = H.spec.fair[0]; if (F) { const P = F.pts; for (const [d, col] of [[100, '#C94F3D'], [150, '#F2EBE8'], [200, '#2F6DB5']]) { let best = null, be = 1e9;
      for (let i = 1; i < P.length; i++) for (let t = 0; t <= 1; t += .02) { const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, y = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, e = Math.abs(Math.hypot(H.cup[0] - x, H.cup[1] - y) - d); if (e < be) { be = e; best = [x, y, P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]]; } }
      if (!best || be > 3 || best[1] < ty + 30) continue; const l = Math.hypot(best[2], best[3]) || 1; for (const sd of [-1, 1]) { let x, y, okP = false; for (const o of [3, 4.5, 6, 8]) { x = best[0] - best[3] / l * sd * (F.w / 2 + o); y = best[1] + best[2] / l * sd * (F.w / 2 + o); if (H.inBounds(x, y) && offPlay(x, y, .8)) { okP = true; break; } }
        if (!okP) continue; const pz = z(x, y);   // swing-props: in the rough beside the fairway, never on another fairway or in water
        parts.push(box(x, pz + .42, -y, .16, .84, .16, '#F2EEE4'), box(x, pz + .78, -y, .17, .14, .17, col), box(x, pz + .88, -y, .22, .05, .22, '#3A3A38'), box(x, pz + .03, -y, .3, .06, .3, '#7A766C')); D.props.push([x, y, 'yardage']); } } }   // swing-props: a white post with the colour band, a cap and a footing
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
        const bz = z(bx, by), ry = Math.atan2(gx - bx, gy - by);
        parts.push(...benchP(loc(bx, bz - .02, by, -ry), WOOD)); D.bench = [bx, by]; D.props.push([bx, by, 'bench']); placed = true; } }   // swing-props: the slatted bench, facing the green
    G.add(new THREE.Mesh(merge(parts), vc)); }
  yield;
  // ---------- bridges where the cart path meets water; fences on some holes ----------
  { const parts = [], SB = H.spec.bridges || [];
    // v10b: stone arch footbridges (spec.bridges: { x, y, a, len, name }: a is the span's heading in degrees, 0 down the hole). Hogan, Nelson and Sarazen at
    // Augusta. Two fieldstone side walls cut by a segmental arch (they rise into the parapets), a lighter voussoir ring proud of each face, a paved deck that
    // humps a little, coping on the parapets and a pier footing at each end. One merged mesh with the other bridges and fences; no collider (presentation only)
    for (const B of SB) { const ar = (B.a || 0) * Math.PI / 180, dx = Math.sin(ar), dy = Math.cos(ar); let lo = 0, hi = 0;
      if (B.len) { lo = hi = B.len / 2 - 2.5; } else { while (lo < 14 && (H.surf(B.x - dx * (lo + .5), B.y - dy * (lo + .5)) === 'water' || wet(B.x - dx * (lo + .5), B.y - dy * (lo + .5)))) lo += .5; while (hi < 14 && (H.surf(B.x + dx * (hi + .5), B.y + dy * (hi + .5)) === 'water' || wet(B.x + dx * (hi + .5), B.y + dy * (hi + .5)))) hi += .5; }
      const len = Math.max(9, lo + hi + 5), mx = B.x + dx * (hi - lo) / 2, my = B.y + dy * (hi - lo) / 2, e0 = [mx - dx * len / 2, my - dy * len / 2], e1 = [mx + dx * len / 2, my + dy * len / 2];
      const bz = Math.max(z(e0[0], e0[1]), z(e1[0], e1[1])) + .45, SC3 = T.stone || ['#B5AC9C', '#D0C8B8', '#9E9584'], w = B.w || 2.6, hump = Math.min(.55, len * .028), Lb = loc(mx, bz, my, Math.PI - ar);   // loc's local +z runs along (sin ry, -cos ry) in hole metres
      const span = Math.min(len - 4.5, Math.max(4, len * .55)), rise = Math.min(1.1, span * .2), crown = hump - .38, spring = crown - rise, R = (span * span / 4 + rise * rise) / (2 * rise), cy = spring + rise - R, al = Math.asin(Math.min(1, span / 2 / R)), foot = -2.2;
      const top = f => hump * (1 - 4 * f * f), side = new THREE.Shape(); side.moveTo(-len / 2, foot); for (let k = 0; k <= 12; k++) { const f = k / 12 - .5; side.lineTo(f * len, top(f) + .62); }
      side.lineTo(len / 2, foot); side.lineTo(span / 2, foot); side.lineTo(span / 2, spring); side.absarc(0, cy, R, Math.PI / 2 - al, Math.PI / 2 + al, false); side.lineTo(-span / 2, foot); side.closePath();
      const ring = new THREE.Shape(); ring.absarc(0, cy, R + .36, Math.PI / 2 - al - .02, Math.PI / 2 + al + .02, false); ring.absarc(0, cy, R, Math.PI / 2 + al, Math.PI / 2 - al, true); ring.closePath();
      for (const sd of [-1, 1]) { const g = new THREE.ExtrudeGeometry(side, { depth: .34, bevelEnabled: false, curveSegments: 10 }); g.rotateY(-Math.PI / 2); g.translate(sd * w / 2 + (sd > 0 ? .34 : 0), 0, 0); parts.push(Lb(g, SC3[0], 0, 0, 0));
        const rg = new THREE.ExtrudeGeometry(ring, { depth: .06, bevelEnabled: false, curveSegments: 10 }); rg.rotateY(-Math.PI / 2); rg.translate(sd > 0 ? w / 2 + .4 : -(w / 2 + .34), 0, 0); parts.push(Lb(rg, SC3[1], 0, 0, 0));
        for (let k = 0; k < 10; k++) { const f0 = k / 10 - .5, f1 = f0 + .1, fm = (f0 + f1) / 2, sl = Math.atan2(top(f1) - top(f0), len * .1); parts.push(Lb(BX(.44, .1, len * .1 + .02), SC3[1], sd * (w / 2 + .17), top(fm) + .67, fm * len, -sl, 0)); } }
      for (let k = 0; k < 12; k++) { const f0 = k / 12 - .5, f1 = f0 + 1 / 12, fm = (f0 + f1) / 2, sl = Math.atan2(top(f1) - top(f0), len / 12); parts.push(Lb(BX(w, .16, len / 12 * .97), k % 2 ? SC3[2] : SC3[0], 0, top(fm) - .02, fm * len, -sl, 0)); }
      for (const sg of [-1, 1]) parts.push(Lb(BX(w + 1.1, 1.1, .7), SC3[2], 0, -.5, sg * (len / 2 - .3)));
      D.props.push([mx, my, 'bridge']); (D.stoneBridges = D.stoneBridges || []).push([B.name || 'bridge', Math.round(mx), Math.round(my), +len.toFixed(1)]); }
    for (const L of H.spec.layers) if (L.s === 'path') { const P = L.pts; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let run = null;
      for (let t = 0; t <= l; t += 1) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l, wet = H.surf(x, y) === 'water';
        if (wet && !run) run = [t, t]; if (wet) run[1] = t; if ((!wet || t + 1 > l) && run) { const t0 = run[0] - 3, t1 = run[1] + 3, mx = a[0] + (b[0] - a[0]) * (t0 + t1) / 2 / l, my = a[1] + (b[1] - a[1]) * (t0 + t1) / 2 / l, len = t1 - t0, ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
          if (SB.some(B => Math.hypot(B.x - mx, B.y - my) < 16)) { run = null; continue; }   // v10b: a stone bridge stands here
          const bz = Math.max(z(a[0] + (b[0] - a[0]) * t0 / l, a[1] + (b[1] - a[1]) * t0 / l), z(a[0] + (b[0] - a[0]) * t1 / l, a[1] + (b[1] - a[1]) * t1 / l)) + .3;
          { const L = loc(mx, bz, my, Math.PI - ang), nP = Math.max(4, Math.round(len / .32)), arch = Math.min(.5, len * .04);   // swing-props: planks with gaps on two stringers, a slight arch, posts with caps, a top and a mid rail
            for (let k = 0; k < nP; k++) { const f = (k + .5) / nP - .5, lz = f * len, ly = arch * (1 - 4 * f * f); parts.push(L(BX(3.1, .07, len / nP * .86), k % 3 ? '#8A6A48' : '#7E6040', 0, ly + .1, lz)); }
            for (const sd of [-1.1, 1.1]) parts.push(L(BX(.2, .3, len), '#5A4632', sd, -.08 + arch * .6, 0));
            for (const sd of [-1.5, 1.5]) { parts.push(L(BX(.1, .1, len), '#6E5238', sd, arch * .7 + 1, 0), L(BX(.06, .06, len), '#6E5238', sd, arch * .7 + .6, 0));
              for (let k = 0; k <= len + .01; k += len / Math.max(2, Math.round(len / 2.4))) { const f = k / len - .5; parts.push(L(BX(.14, 1.1, .14), '#5A4632', sd, arch * (1 - 4 * f * f) + .5, f * len), L(BX(.2, .06, .2), '#4A3A2A', sd, arch * (1 - 4 * f * f) + 1.08, f * len)); } } }
          D.props.push([mx, my, 'bridge']); run = null; } } } }
    { const TKf = themeKey(H), FS = T.fence ? 'white' : TKf === 'saltmarsh' ? 'wire' : TKf === 'heath' ? 'rail' : null;   // v4-art3: per-course boundary fence along the back (white rail parkland, weathered post-and-wire links, split timber heath)
      if (FS) { const yF = Math.min(Y1 + 6, H.cup[1] + 60), st = FS === 'wire' ? 4 : 3, pc = FS === 'white' ? '#F2EBE8' : FS === 'wire' ? '#8A8070' : '#6E5238', rc = FS === 'white' ? '#F2EBE8' : FS === 'wire' ? '#5A5A58' : '#7E6040';
        for (let x = X0 + 4; x < X1 - 4; x += st) { const zz = zx(x, yF), z2 = zx(x + st, yF), lean = FS === 'wire' ? ((x * 7.3) % 1 - .5) * .12 : 0; parts.push(box(x, zz + .45, -yF, FS === 'wire' ? .12 : .16, 1.3, FS === 'wire' ? .12 : .16, pc, lean));
          const zm = (zz + z2) / 2; for (const hh of FS === 'wire' ? [.35, .65, .95] : [.45, .85]) parts.push(box(x + st / 2, zm + hh, -yF, st, FS === 'wire' ? .025 : .1, FS === 'wire' ? .025 : .07, rc)); } } }
    if (parts.length) G.add(new THREE.Mesh(merge(parts), vc)); }
  yield;
  // ---------- landmark and backdrop ----------
  const MK = (T.marks && (T.marks[H.id] || T.marks[H.baseId])) || T.mark; // v8: a pinned hole ('sm6v2@B', the Daily) keeps its landmark
  { const mk = MARKS[MK](themeKey(H)), g = merge(mk), m = new THREE.Mesh(g, vc), side = (H.spec.seed % 2) ? 1 : -1, CLB = MK === 'clubhouse' || MK === 'modernclub';
    // swing-landmarks-audio: T.clubAt[id] 'green' sets the clubhouse behind the green (past the bounds on the tee-to-cup line, a little to one side, facing the tee)
    const cdx = H.cup[0] - H.tee[0], cdy = H.cup[1] - H.tee[1], cl0 = Math.hypot(cdx, cdy) || 1, ux = cdx / cl0, uy = cdy / cl0, atG = CLB && T.clubAt && (T.clubAt[H.id] || T.clubAt[H.baseId]) === 'green';
    let lx = CLB ? H.tee[0] + side * 30 : MK === 'boathouse' && D.waterPts ? D.boat[0] : (side > 0 ? X1 + 30 : X0 - 30);
    let ly = CLB ? H.tee[1] - 40 : MK === 'boathouse' && D.waterPts ? D.boat[1] : (Y0 + Y1) * .6;
    if (atG) { let d = 60; for (; d < 260; d += 5) { const x = H.cup[0] + ux * d, y = H.cup[1] + uy * d; if (x < X0 || x > X1 || y < Y0 || y > Y1) break; } d += 30; lx = H.cup[0] + ux * d + uy * side * 14; ly = H.cup[1] + uy * d - ux * side * 14; }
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
    m.position.set(lx, zx(lx, ly) - .3, -ly); m.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; if (CLB) m.rotation.y = atG ? Math.atan2(H.tee[0] - lx, ly - H.tee[1]) : Math.PI; G.add(m); D.mark = [lx, ly]; D.markKind = MK; if (T.mark === 'windmill') D.anim.push(t => {});
    // swing-landmarks-audio: a Masters-style leaderboard by a signature green (T.boards): the nearest clear out-of-bounds spot to one side of the
    // cup (a little behind it, kept off the landmark), turned to face the approach. Presentation only (in world.decor.props, so surface.test.mjs checks it)
    if (T.boards && (T.boards.includes(H.id) || T.boards.includes(H.baseId))) { let at = null;
      // the spot: rough, fescue or just past the stakes (not into the backdrop trees 20 m out), 6 m clear of water, every in-bounds tree, the landmark and the play
      const lbOk = (x, y) => { if (x < X0 - 12 || x > X1 + 12 || y < Y0 - 12 || y > Y1 + 12 || Math.hypot(x - lx, y - ly) < 34) return false;
        for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) { if (!['rough', 'fescue', 'ob'].includes(H.surf(x + dx, y + dy)) || wet(x + dx, y + dy)) return false; }
        for (const t of H.trees) if (Math.hypot(t[0] - x, t[1] - y) < t[2] + 7) return false; return true; };
      find: for (let d = 30; d < 120; d += 3) for (const sg of [side, -side]) for (const bk of [10, 2, 18]) { const x = H.cup[0] + uy * sg * d + ux * bk, y = H.cup[1] - ux * sg * d + uy * bk;
        if (lbOk(x, y)) { at = [x, y]; break find; } }
      if (at) { const lb = new THREE.Mesh(merge(leaderboard()), vc), fx = H.cup[0] - ux * 45, fy = H.cup[1] - uy * 45; lb.position.set(at[0], zx(at[0], at[1]) - .15, -at[1]); lb.rotation.y = Math.atan2(fx - at[0], at[1] - fy);
        G.add(lb); D.props.push([at[0], at[1], 'leaderboard']); D.leaderboard = [Math.round(at[0]), Math.round(at[1])]; } } }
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
    if (T.back === 'pacific') { const r = new THREE.RingGeometry(1, 5500, 64, 12), q = r.attributes.position, cl = new Float32Array(q.count * 3), A = C('#1E5E7E'), B = C('#B2CFDC'), t = new THREE.Color();   // v11 Pebble Beach: the open Pacific all round, under the land (the in-bounds sea shelves to -10 m, below it)
      for (let k = 0; k < q.count; k++) { t.copy(A).lerp(B, Math.pow(Math.hypot(q.getX(k), q.getY(k)) / 5500, .6)); cl[k * 3] = t.r; cl[k * 3 + 1] = t.g; cl[k * 3 + 2] = t.b; } r.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      r.rotateX(-Math.PI / 2); r.translate(cx, -6, -cy); G.add(new THREE.Mesh(r, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); }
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
    // swing-landmarks-audio: The Lakes' far Sydney skyline, low on the horizon off the left of the green (just inside the far hills, tinted into the
    // haze so it frames rather than competes): a cluster of towers rising to the middle, the Sydney Tower's shaft and turret. Hash-seeded, so it
    // never shifts the theme's own random sequence; merged into the backdrop mesh (no extra draw call)
    if (T.skyline) { const sky = C(world.preset.sky[0]), tint = c => C(c).lerp(sky, .5).getStyle(), hs = k => { const v = Math.sin(k * 127.1 + (H.spec.seed || 1) * 3.7) * 43758.5453; return v - Math.floor(v); };
      const half = Math.max(X1 - X0, Y1 - Y0) / 2, Rk = half + 600, a0 = Math.atan2(H.cup[0] - cx, H.cup[1] - cy) - .75, bz = (H.hExact ? H.hExact(cx, cy) : 0) - 8;
      for (let i = 0; i < 24; i++) { const f = (i - 11.5) / 11.5, a = a0 + f * .13 + (hs(i) - .5) * .01, R = Rk + hs(i + 40) * 90, x = cx + Math.sin(a) * R, y = cy + Math.cos(a) * R, w = 14 + hs(i + 80) * 20, h = 18 + (1 - f * f) * (22 + hs(i + 120) * 42);
        parts.push(box(x, bz + h / 2, -y, w, h, w * .8, tint(['#9AA6AE', '#B4BCC0', '#8A96A0', '#C4C8C6'][i % 4]), a)); }
      { const x = cx + Math.sin(a0 + .02) * (Rk + 40), y = cy + Math.cos(a0 + .02) * (Rk + 40); parts.push(cyl(2.2, 2.6, 92, 8, tint('#A8B0B4'), mt(x, bz + 46, -y)), cyl(7, 6, 9, 10, tint('#C9A74A'), mt(x, bz + 88, -y)), cyl(.5, .5, 22, 4, tint('#A8B0B4'), mt(x, bz + 103, -y))); } }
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

// ---------- trees (v3j; swing-props 2026-11-16): one unit tree per species and variant, height 1, crown radius 1 (scaled per instance to the
// sim's [x, y, r, h]). Every leaf vertex is pulled inside the sim's tree collider (sim.js treeHit: 1.15 r wide at 20% of the height narrowing
// to the top for a conifer, an ellipsoid for a broadleaf or a birch), so what you see is what the ball hits. The sim's three kinds stay; each
// course draws them as its own species (treeStyle): parkland Scots pine, oak and beech, and birch; heath Scots pine, open oak and birch; alpine
// spruce with larch, beech and birch; links wind-bent pine, sheared scrub and buckthorn. A tree is a plan (trunk, roots, limbs, leaf masses)
// meshed twice from the same numbers: near (smooth welded lobes, limbs, roots) and far (the same masses, low detail), so the far tree and its
// card keep the near tree's outline. Vertex colours carry the light: dark at the base and inside the crown, light on top and outside, a warm
// or cool cast per leaf mass (some turn early in autumn); aLeaf marks leaves (tinted per instance) against bark (kept as painted).
const ENVB = w => f => f < .26 || f > .98 ? 0 : w * Math.sqrt(Math.max(0, 1 - ((f - .62) / .36) ** 2)); // broadleaf / birch crown (sim.js)
const ENV = f => f < .2 ? 0 : Math.max(f <= .8 ? 1.15 * (.8 - f) / .6 : 0, f >= .555 ? .8 * (1.005 - f) / .45 : 0);
export const treeStyle = H => { const c = H && H.spec && H.spec.course; return c === 'saltmarsh' ? 'links' : c === 'heron' ? 'heath' : c === 'alpine' ? 'alpine' : c === 'augusta' ? 'augusta' : c === 'lakes' ? 'lakes' : c === 'pebble' || c === 'pebble_front' ? 'pebble' : 'park'; };   // v10b: Augusta and The Lakes draw their own species   // by the course (Longwater's holes borrow old themes)
// the species per sim kind (0 conifer, 1 broadleaf, 2 birch) and per variant (near shapes; the far shape is variant 0's plan)
const SPECIES = { park: [['scots', 'scots', 'scots'], ['oak', 'beech', 'oak'], ['birch', 'birch', 'birch']],
  heath: [['scots', 'scots', 'scots'], ['heathoak', 'heathoak', 'beech'], ['birch', 'birch', 'birch']],
  alpine: [['spruce', 'spruce', 'larch'], ['beech', 'beech', 'beech'], ['birch', 'birch', 'birch']],
  augusta: [['scots', 'scots', 'scots'], ['heathoak', 'beech', 'heathoak'], ['birch', 'beech', 'birch']],
  lakes: [['scots', 'scots', 'scots'], ['gum', 'paperbark', 'gum'], ['paperbark', 'paperbark', 'gum']],   // v10b: Sydney: eucalypt (gum) and pale, papery-barked melaleuca
  pebble: [['cypress', 'seapine', 'cypress'], ['cypress', 'cypress', 'scrub'], ['scrub', 'buckthorn', 'scrub']],   // v11 Pebble Beach: the Monterey cypress (gnarled, wind-flattened) and Monterey pine, coastal scrub
  links: [['seapine', 'seapine', 'seapine'], ['scrub', 'scrub', 'scrub'], ['buckthorn', 'buckthorn', 'buckthorn']] };
const KITS = {};
export function treeKit(seed = 1, style = 'park') { const it = treeKitSteps(seed, style); let r; while (!(r = it.next()).done); return r.value; }
// the kit in steps (a generator that yields after each tree shape), so a new course's kit is made in slices while the hole-out card shows
export function* treeKitSteps(seed = 1, style = 'park') { const key = style + seed; if (KITS[key]) return KITS[key];
  const SP = SPECIES[style] || SPECIES.park; let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, rs = v => { s = v * 7919 + 13; for (let i = 0; i < 3; i++) rnd(); };
  let EV = ENV, F0 = .2, F1 = 1;
  // weld a non-indexed geometry (three's polyhedra are non-indexed): smooth normals on the leaf masses, a third of the vertices
  const weld = g => { const p = g.attributes.position, map = new Map(), pos = [], idx = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
      let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(x, y, z); } idx.push(j); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o; };
  const strip = g => { g = weld(g.index ? g.toNonIndexed() : g); for (const k in g.attributes) if (k !== 'position') g.deleteAttribute(k); return g; };
  // leaf colour and light. cx, cy, cz: the crown's centre (normals lean out from it, so the crown shades as one mass with lumpy lobes);
  // hue: brightness; warm: the cast (-1 cool, 1 warm: a mass that turns early)
  const leafAO = (g, cx, cy, cz, hue, warm, lx, ly, lz) => { g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), lf = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = Math.min(F1, Math.max(F0, y)), e = EV(f) * .97, r = Math.hypot(x, z);
      if (r > e) { x *= e / r; z *= e / r; } p.setXYZ(i, x, f, z);
      const ox = x - cx, oy = f - cy * .9, oz = z - cz, ol = Math.hypot(ox, oy, oz) || 1, inward = (n.getX(i) * (lx - cx) + n.getY(i) * (ly - cy) + n.getZ(i) * (lz - cz)) / (Math.hypot(lx - cx, ly - cy, lz - cz) || 1);
      let nx = n.getX(i) + 1.6 * ox / ol, ny = n.getY(i) + 1.6 * oy / ol + .25, nz = n.getZ(i) + 1.6 * oz / ol; const nl = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / nl, ny / nl, nz / nl);
      const ao = .46 + .54 * Math.min(1, (f - .12) / .72), out = Math.min(1, r / Math.max(.15, EV(f))), face = n.getY(i) * .5 + .5, inner = .74 + .26 * Math.min(1, Math.max(0, (n.getX(i) * ox + n.getY(i) * oy + n.getZ(i) * oz) / ol + .3));
      const k = ao * (.66 + .34 * out) * inner * (.9 + .16 * face) * hue * (1 - .12 * Math.max(0, -inward));
      c[i * 3] = k * (warm > 0 ? 1 + .1 * warm : 1 + .03 * warm); c[i * 3 + 1] = k * (1 - .02 * Math.abs(warm)); c[i * 3 + 2] = k * (warm > 0 ? .86 - .12 * warm : .9 - .07 * warm); lf[i] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1)); return g; };
  // bark: col at the base to top at the top (Scots pine: grey-brown to orange), dark bands (birch), dark at the root and where it meets the ground
  const bark = (g, col, top, bands, y0 = 0) => { if (!g.attributes.normal) g.computeVertexNormals(); const p = g.attributes.position, c = new Float32Array(p.count * 3), lf = new Float32Array(p.count), a = C(col), b = C(top || col), cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i), bd = bands && (Math.sin(y * 61 + x * 40 + z * 23) > .72) ? .3 : 1, ao = .5 + .5 * Math.min(1, Math.max(0, (y - y0) * 4 + .15)), st = .9 + .1 * Math.sin(Math.atan2(z, x) * 7 + y * 30);
      cc.copy(a).lerp(b, Math.min(1, Math.max(0, (y - .35) * 2.2))); c[i * 3] = cc.r * bd * ao * st; c[i * 3 + 1] = cc.g * bd * ao * st; c[i * 3 + 2] = cc.b * bd * ao * st; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1)); return g; };
  const lump = (g, amt, f, ph) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * Math.sin(x * f + y * 1.7 * f + ph) * Math.cos(z * f * 1.3 - y * f + ph * .7) + amt * .5 * Math.sin(x * f * 2.3 - z * f * 1.9 + ph * 1.3); p.setXYZ(i, x * k, y * k, z * k); } return g; };
  // a tapered trunk (radius r0 at the base to r1 at height h), leaning lx per unit height, with a root flare and roots that run into the ground
  const trunk = (r0, r1, h, col, top, seg, nRoot, bands, lx = 0, bend = 0, lo = false) => { const P = [], g = new THREE.CylinderGeometry(r1, r0, h, seg, 5, true); g.translate(0, h / 2, 0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); let k = 1; if (y < .08) k += (.08 - y) * 7 * (1 + .35 * Math.sin(a * 5)); p.setX(i, p.getX(i) * k + lx * y + bend * Math.sin(y * 9)); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals(); P.push(bark(g, col, top, bands));
    for (let q = 0; q < nRoot; q++) { const a = q / nRoot * 6.28 + rnd() * .6, L = r0 * (2.2 + rnd() * 1.6); if (lo) continue; const rg = new THREE.ConeGeometry(r0 * .3, L, 4, 1, true); rg.translate(0, L / 2, 0); rg.rotateZ(-Math.PI / 2 - .22); rg.rotateY(-a); rg.translate(Math.cos(a) * r0 * .55, .02, Math.sin(a) * r0 * .55);
      rg.computeVertexNormals(); P.push(bark(rg, col, col, false, .05)); }
    return P; };
  const limb = (a, b, r, col, top) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), g = new THREE.CylinderGeometry(r * .4, r, L, 5, 1, true); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a[0], a[1], a[2]); g.computeVertexNormals(); return bark(g, col, top); };
  // a leaf mass: a welded, lumpy icosahedron (detail 1 near, 0 far); cr: the crown centre; dy > 0 hangs it down (weeping birch)
  const lobe = (L, lo, cr) => { const g = lump(strip(new THREE.IcosahedronGeometry(1, lo ? 0 : 1)), lo ? .06 : .13, 3.6, L.ph); if (L.hang) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * (1 + L.hang)); }
    g.scale(L.sx, L.sy, L.sz); if (L.ry) g.rotateY(L.ry); g.translate(L.x, L.y, L.z); return leafAO(g, cr[0], cr[1], cr[2], L.hue, L.warm, L.x, L.y, L.z); };
  // a conifer tier: an open cone with a ragged, drooping hem (spruce, larch)
  const tier = (T, lo) => { const g = strip(new THREE.ConeGeometry(1, 1, lo ? 7 : 12, lo ? 1 : 3, true)), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); if (y < -.15) { const hem = Math.sin(a * T.teeth + T.ph) * .5 + .5; p.setY(i, y - T.droop * (hem * .7 + .3) * (-y - .15) / .35); const k = 1 + .1 * Math.sin(a * 3 + T.ph); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
    g.scale(T.r, T.h, T.r); g.translate(T.dx || 0, T.y, 0); return leafAO(g, 0, T.y - T.h * .3, 0, T.hue, T.warm, 0, T.y + T.h, 0); };
  const join = parts => { let n = 0, ni = 0; for (const p of parts) { n += p.attributes.position.count; ni += p.index ? p.index.count : p.attributes.position.count; }
    const out = new THREE.BufferGeometry(), A = { position: 3, normal: 3, color: 3, aLeaf: 1 }, idx = new (n > 65535 ? Uint32Array : Uint16Array)(ni); let o = 0, io = 0;
    for (const p of parts) { const c = p.attributes.position.count; if (p.index) for (let i = 0; i < p.index.count; i++) idx[io++] = p.index.getX(i) + o; else for (let i = 0; i < c; i++) idx[io++] = i + o; o += c; }
    for (const k in A) { const arr = new Float32Array(n * A[k]); let q = 0; for (const p of parts) { arr.set(p.attributes[k].array.subarray(0, p.attributes.position.count * A[k]), q); q += p.attributes.position.count * A[k]; } out.setAttribute(k, new THREE.BufferAttribute(arr, A[k])); }
    out.setIndex(new THREE.BufferAttribute(idx, 1)); return out; };
  const warmOf = () => { const r = rnd(); return r < .22 ? .6 + rnd() * .4 : r < .45 ? -(.4 + rnd() * .5) : (rnd() - .5) * .3; };
  // ---- the plans: every number comes from rnd() in the same order for the near and the far mesh ----
  // broadleaf crowns: leaf masses on a shell inside the ellipsoid, limbs from the fork to the bigger masses, a skirt of low masses
  const broad = (o, lo) => { EV = ENVB(o.w); F0 = .27; F1 = .97; const E = EV, P = [], L = [], cr = [0, .64, 0];
    P.push(...trunk(o.r0, o.r1, o.th, o.bark, o.top, lo ? 5 : 8, o.roots, o.bands, o.lean * .3, o.bend || 0, lo));
    for (let q = 0; q < o.n; q++) { const a = q * 2.39996 + rnd() * .7, f = o.f0 + (o.f1 - o.f0) * Math.pow(rnd(), o.fk || 1), rr = E(f) * (o.rin + (o.rout - o.rin) * rnd()), sz = o.s0 + (o.s1 - o.s0) * rnd();
      L.push({ x: Math.cos(a) * rr + o.lean * (f - .3), y: f, z: Math.sin(a) * rr, sx: sz * (o.ax || 1), sy: sz * o.fl * (.8 + rnd() * .4), sz: sz, ry: rnd() * 6.28, hue: o.h0 + rnd() * o.hd, warm: warmOf(), ph: rnd() * 9, hang: o.hang || 0 }); }
    for (let q = 0; q < (o.skirt || 0); q++) { const a = rnd() * 6.28, f = .34 + rnd() * .1, rr = E(f) * (.45 + rnd() * .3); L.push({ x: Math.cos(a) * rr + o.lean * .05, y: f, z: Math.sin(a) * rr, sx: o.s0 * .9, sy: o.s0 * .45, sz: o.s0 * .9, ry: 0, hue: o.h0 * .82, warm: warmOf(), ph: rnd() * 9 }); }
    if (o.cap) L.push({ x: o.lean * .5, y: .82, z: 0, sx: o.cap, sy: o.cap * .5, sz: o.cap, ry: 0, hue: o.h0 + o.hd, warm: warmOf(), ph: rnd() * 9 });
    if (!lo) { const fork = [o.lean * .3 * o.th, o.th * .86, 0]; L.slice(0, o.limbs).forEach(m => P.push(limb(fork, [m.x * .8, m.y - m.sy * .4, m.z * .8], o.r1 * .9, o.bark, o.top))); }
    for (const m of L) P.push(lobe(m, lo, cr)); return join(P); };
  // conifers: Scots pine (flat pads on bare limbs, an orange upper trunk), spruce and larch (drooping tiers)
  const pads = (o, lo) => { EV = ENV; F0 = .2; F1 = 1; const P = [], cr = [0, .6, 0]; P.push(...trunk(.06, .022, .95, '#5E4A3C', '#B8693A', lo ? 4 : 7, 4, false, o.lean, 0, lo));
    for (let q = 0; q < o.n; q++) { const t = q / (o.n - 1), f = .4 + Math.pow(t, .7) * .52 + (rnd() - .5) * .04, a = q * 2.39996 + rnd() * .8, e = ENV(f), rr = e * (.3 + rnd() * .35) * (q === o.n - 1 ? 0 : 1), sz = e * (.5 + rnd() * .25) * (.55 + .45 * t) + .05;
      // swing-props: thin flat pads (a tree is far taller than it is wide, so a pad's height is a small share of it), smaller low down, held out on limbs
      const m = { x: Math.cos(a) * rr + o.lean * f, y: f, z: Math.sin(a) * rr, sx: sz, sy: .026 + rnd() * .018 + (q === o.n - 1 ? .03 : 0), sz: sz * (.75 + rnd() * .3), ry: rnd() * 6.28, hue: .78 + t * .3 + rnd() * .08, warm: (rnd() - .5) * .3, ph: rnd() * 9 };
      if (!lo && rr > .05) P.push(limb([o.lean * (f - .06), f - .06, 0], [m.x * .85, m.y - .01, m.z * .85], .018, '#5E4A3C', '#B8693A')); P.push(lobe(m, lo, cr)); }
    return join(P); };
  const tiers = (o, lo) => { EV = ENV; F0 = .2; F1 = 1; const P = trunk(.05, .012, .98, o.bark, o.bark, lo ? 4 : 6, 3, false, 0, 0, lo);
    const nT = o.n; for (let q = 0; q < nT; q++) { const y0 = .19 + q * (.74 / nT), h = o.th + .26 / nT, r = ENV(y0 + .02) * o.w * (.93 + rnd() * .07);
      P.push(tier({ r, h, y: y0 + h * .5, droop: o.droop, teeth: 5 + Math.floor(rnd() * 4), ph: rnd() * 9, hue: o.h0 + q * o.hk, warm: (rnd() - .5) * .2 }, lo));
      if (o.limbs) for (let b = 0; b < 3; b++) { const a = rnd() * 6.28; if (!lo) P.push(limb([0, y0 + .02, 0], [Math.cos(a) * r * .8, y0 - .03, Math.sin(a) * r * .8], .01, o.bark)); } }
    P.push(tier({ r: .07, h: .12, y: .95, droop: 0, teeth: 4, ph: 0, hue: o.h0 + nT * o.hk, warm: 0 }, lo)); return join(P); };
  const BUILD = {
    oak: lo => broad({ w: 1.1, r0: .11, r1: .055, th: .5, bark: '#5E4C3E', roots: 5, n: 13, f0: .42, f1: .92, rin: .35, rout: .85, s0: .24, s1: .4, fl: .62, h0: .82, hd: .3, skirt: 4, limbs: 5, cap: .32, lean: 0 }, lo),
    heathoak: lo => broad({ w: 1.1, r0: .09, r1: .045, th: .48, bark: '#5A4A3E', roots: 4, n: 15, f0: .42, f1: .9, rin: .3, rout: .78, s0: .26, s1: .4, fl: .6, h0: .8, hd: .32, skirt: 3, limbs: 5, cap: .26, lean: 0, bend: .012 }, lo),
    beech: lo => broad({ w: 1.1, r0: .085, r1: .05, th: .56, bark: '#8E8C84', top: '#9A978E', roots: 5, n: 10, f0: .5, f1: .9, rin: .3, rout: .62, s0: .36, s1: .5, fl: .66, h0: .9, hd: .18, skirt: 3, limbs: 3, cap: .42, lean: 0 }, lo),
    birch: lo => broad({ w: .8, r0: .05, r1: .018, th: .97, bark: '#E8E4D8', bands: true, roots: 3, n: 11, f0: .36, f1: .94, fk: .8, rin: .3, rout: .78, s0: .16, s1: .26, fl: .75, h0: .86, hd: .26, skirt: 0, limbs: 0, cap: .18, lean: 0, hang: .3, bend: .008 }, lo),
    // v10b The Lakes: a paperbark (melaleuca): cream-white papery bark, an open, weeping crown; a gum (eucalypt): pale smooth bark, a high, open, clumped crown
    paperbark: lo => broad({ w: .85, r0: .07, r1: .03, th: .7, bark: '#E4DACA', top: '#F0E8DA', roots: 3, n: 10, f0: .4, f1: .92, fk: .8, rin: .35, rout: .85, s0: .17, s1: .28, fl: .7, h0: .86, hd: .24, skirt: 0, limbs: 2, cap: .2, lean: .06, hang: .22, bend: .006 }, lo),
    gum: lo => broad({ w: 1, r0: .07, r1: .035, th: .62, bark: '#D6CEBE', top: '#C4B6A0', roots: 3, n: 9, f0: .55, f1: .94, rin: .4, rout: .9, s0: .2, s1: .34, fl: .6, h0: .9, hd: .2, skirt: 0, limbs: 4, cap: .3, lean: .08 }, lo),
    scrub: lo => broad({ w: 1.1, r0: .08, r1: .05, th: .32, bark: '#4E4236', roots: 3, n: 14, f0: .32, f1: .74, rin: .4, rout: .95, s0: .2, s1: .32, fl: .5, h0: .76, hd: .22, skirt: 4, limbs: 4, cap: 0, lean: .32 }, lo),
    buckthorn: lo => broad({ w: .8, r0: .045, r1: .025, th: .4, bark: '#6A5E50', roots: 2, n: 12, f0: .34, f1: .8, rin: .35, rout: .95, s0: .16, s1: .26, fl: .62, h0: .88, hd: .22, skirt: 3, limbs: 3, cap: 0, lean: .2 }, lo),
    // v11 Pebble Beach: a Monterey cypress: a thick, gnarled, leaning trunk and wide, flat, layered pads swept downwind
    cypress: lo => broad({ w: 1.35, r0: .1, r1: .05, th: .5, bark: '#6A5A4C', top: '#7E6E5E', roots: 5, n: 14, f0: .5, f1: .88, fk: .7, rin: .45, rout: 1, s0: .22, s1: .34, fl: .38, ax: 1.3, h0: .62, hd: .16, skirt: 0, limbs: 6, cap: 0, lean: .34, bend: .022 }, lo),
    scots: lo => pads({ n: 14, lean: 0 }, lo),
    seapine: lo => pads({ n: 12, lean: .18 }, lo),
    spruce: lo => tiers({ n: 9, w: .9, th: .2, droop: .2, h0: .72, hk: .045, bark: '#4E4034', limbs: false }, lo),
    larch: lo => tiers({ n: 7, w: .82, th: .13, droop: .12, h0: .95, hk: .03, bark: '#6A5444', limbs: true }, lo) };
  // near and far read rnd() in the same order (lo only drops parts and detail from the mesh), so the far tree is variant 0's plan
  const make = (sp, seedV, lo) => { rs(seed * 31 + seedV); return BUILD[sp](lo); };
  const kit = { style, near: [[], [], []], far: [] };
  for (let k = 0; k < 3; k++) { for (let j = 0; j < 3; j++) { kit.near[k].push(make(SP[k][j], k * 10 + j, false)); yield; } kit.far.push(make(SP[k][0], k * 10, true)); yield; }
  return KITS[key] = kit;
}

// v4-art3: distant buildings for the far ring, one cluster in local metres (y up); per course: whitewashed cottages and a coastguard tower on the links, stone farmsteads and a church on the heath, a village with a spire and barns inland
export function village(TK, rnd) { const p = [], W = TK === 'saltmarsh' ? ['#F2EEE4', '#E8E2D6', '#DCD6C8'] : TK === 'heath' ? ['#B0A694', '#A49A88', '#C2B8A4'] : ['#E6DCC8', '#C9A27A', '#9A3B2C'], R = TK === 'saltmarsh' ? ['#4A5560', '#3A4450'] : TK === 'heath' ? ['#3E4A3A', '#5A4E44'] : ['#8C3B2E', '#5A4E44'];
  const n = 3 + Math.floor(rnd() * 4); for (let i = 0; i < n; i++) { const x = (rnd() - .5) * 60, z = (rnd() - .5) * 40, w = 7 + rnd() * 6, d = 5 + rnd() * 3, h = 4 + rnd() * 3, ry = Math.floor(rnd() * 2) * Math.PI / 2 + (rnd() - .5) * .3, M = mt(x, 0, z, 1, 1, 1, ry);
    const g1 = new THREE.BoxGeometry(w, h, d); g1.translate(0, h / 2 - 1, 0); p.push(part(g1, W[i % W.length], M)); const s = new THREE.Shape([new THREE.Vector2(-w / 2 - .3, 0), new THREE.Vector2(w / 2 + .3, 0), new THREE.Vector2(0, h * .6)]); const g2 = new THREE.ExtrudeGeometry(s, { depth: d + .6, bevelEnabled: false }); g2.translate(0, h - 1, -d / 2 - .3); p.push(part(g2, R[i % 2], M)); }
  if (rnd() < .6) { const x = 30 + rnd() * 10; if (TK === 'saltmarsh') { p.push(cyl(2, 2.4, 14, 8, '#F2EEE4', mt(x, 6, 0)), part(new THREE.ConeGeometry(2.6, 3, 8), '#4A5560', mt(x, 14.5, 0))); }
    else { p.push(box(x, 5, 0, 5, 12, 5, W[0]), part(new THREE.ConeGeometry(3.4, 12, 4), R[0], new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(mt(x, 16.5, 0))), box(x - 8, 3, 0, 12, 8, 7, W[0])); } }
  return p; }
export { merge as mergeParts };
