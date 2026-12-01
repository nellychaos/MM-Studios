// Scout Swing wildlife (branch swing-wildlife, 2026-11-13): the birds and small animals on each hole. It replaced the bird flocks
// in world.js (v4-art3). Presentation only: the sim, the rules and the ranked replays never read anything here, and it uses
// Math.random freely.
//
//   const WL = makeWildlife(world, H, G)  build for a hole (world.js keeps it as world.flock). Every creature is one instance of one
//                                          InstancedMesh (1 draw call; the wings flap in the vertex shader) and the soft ground
//                                          shadows are a second one (1 draw call).
//   WL.step(dt, t, cam)                    each frame (world.js tick).
//   WL.ball(x, y, z)                       each frame of a ball's flight, bounce, roll or putt (course metres, z = height; game.js).
//                                          The path between two calls is a segment, so a skipped flight still counts. A ball that
//                                          passes near and low, lands, rolls or is putted near a group sends it up; a slow ball
//                                          only makes the near ones walk off.
//   WL.poke(x, y, r, why)                  a scare at a point: 'swing' (Scout swings here), 'ball' (a landing). r: the old radius.
//   WL.dispose()
// Scout walking near: step() reads where Scout stands (world._scout, found by world.js tick), so a group near the ball he walks to
// moves off. The aim and the putt: step() reads the game's state (window.V3: the ball, the target, the mode), so no creature lands on
// the aim line, the line of a putt, the green or near the ball, and a creature on the line of a putt walks off.
// A scatter plays window.GolfAudio.play('wild', { sp, n, why }, [x, y]) (audio.js) and calls world.onBirdsScatter(x, y, n, sp, why).
//
// The take-off is a wave: the creature nearest the scare goes first, the rest follow by distance. Gulls climb, wheel away together
// (one or two sharp turns of the whole group, like a murmuration), then land again somewhere else on the hole. Waders run before they
// fly and skim low. The heron lifts off slowly and flies low to another bank. Rooks rise from the oaks. Ducks paddle away from a splash
// and fly when it is close. Marmots whistle and drop into their burrows.
import * as THREE from 'three';
import { themeKey } from './decor.js';

// len: body length (m, the instance scale); span: wingspan (m); body / back / tip: underside and head, mantle and upper wing, wing
// tips (hk: how much of the tip colour the head takes); leg, neck: in body lengths; flap: wing beats a second; sp: cruise speed (m/s);
// alt: wheel height (m); R: how near a scare must come (m); kind: where the group rests; fly: how the group flies after a scare
const SP = {
  gull: { len: .68, span: 1.5, body: ['#F6F7F4', '#EEF0EE', '#F2F2EE'], back: '#A3ADB5', tip: '#1A1C20', hk: 0, leg: .2, flap: 3.2, sp: 8.5, alt: [9, 20], R: 15, fly: 'wheel', call: 'gull' },
  wader: { len: .34, span: .66, body: ['#F2EFE8', '#ECE6DA'], back: '#7E6C56', tip: '#2A241E', hk: .15, leg: .4, flap: 9, sp: 11, alt: [3, 7], R: 11, run: 1, fly: 'skim', call: 'wader' },
  heron: { len: .95, span: 1.8, body: ['#D9DCDA'], back: '#8C949A', tip: '#26292E', hk: 0, leg: 1.05, neck: .42, flap: 1.8, sp: 6.5, alt: [5, 10], R: 28, fly: 'solo', call: 'heron' },
  pigeon: { len: .46, span: .86, body: ['#9C9EA8', '#A4A4AE', '#8E909A'], back: '#80828E', tip: '#34363E', hk: .25, leg: .16, flap: 7, sp: 9, alt: [7, 16], R: 13, fly: 'wheel', call: 'pigeon' },
  rook: { len: .5, span: 1.05, body: ['#202024', '#1A1A1E', '#26262B'], back: '#17171B', tip: '#0B0B0E', hk: 0, leg: .2, flap: 4.4, sp: 7.5, alt: [13, 26], R: 18, fly: 'loose', call: 'rook' },
  duck: { len: .55, span: .9, body: ['#8A7B62', '#9A8A6E', '#7E8086'], back: '#6A5E4C', tip: '#1E5A3C', hk: 1, leg: 0, flap: 8, sp: 11, alt: [5, 12], R: 9, fly: 'line', call: 'duck' },
  chough: { len: .46, span: .95, body: ['#141417', '#18181C'], back: '#101013', tip: '#08080A', hk: 0, leg: .22, flap: 5, sp: 9, alt: [16, 34], R: 16, fly: 'loose', call: 'chough' },
  marmot: { len: .5, span: 0, body: ['#8C6C4A', '#7E6044', '#94744E'], back: '#6E5238', tip: '#4E3A28', hk: .25, leg: 0, flap: 0, sp: 0, alt: [0, 0], R: 24, call: 'marmot' } };
// the quality tier: golf-v3/quality.js (branch swing-perf-3) publishes window.SwingQ. Its switches wildlifeK (the share of the
// creatures) and wildlifeShadows win when it has them; else phone 0.75, lite 0.5 and no shadows. Before that file is merged, the
// same test as it makes (a touch screen under 900 px on its short side is a phone; MMStudiosInfra.lite)
function tier() { const w = typeof window !== 'undefined' ? window : null; if (!w) return { n: 1, shadows: true };
  const SQ = w.SwingQ; if (SQ) return { n: SQ.wildlifeK != null ? SQ.wildlifeK : SQ.lite ? .5 : SQ.tier === 'phone' ? .75 : 1, shadows: SQ.wildlifeShadows != null ? SQ.wildlifeShadows : !SQ.lite };
  const lite = !!(w.MMStudiosInfra && w.MMStudiosInfra.lite), sc = w.screen || {}, phone = !!(w.matchMedia && w.matchMedia('(pointer: coarse)').matches && Math.min(sc.width || w.innerWidth, sc.height || w.innerHeight) < 900);
  return lite ? { n: .5, shadows: false } : phone ? { n: .75, shadows: true } : { n: 1, shadows: true }; }
const GROUND = { fairway: 1, semi: 1, rough: 1, fescue: 1, waste: 1 };
const rnd = Math.random, R = (a, b) => a + (b - a) * rnd(), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// distance from (px, py) to the segment a-b (course plane)
function segD(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, u = L ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0; return Math.hypot(px - ax - dx * u, py - ay - dy * u); }

// ---------- the model: one unit creature, nose +z, length 1 ----------
// aK.x: the part (0 body, 1 wing, 2 head, 3 legs, 4 neck); aK.y: the mantle on the body, the top end of the neck. aW: the wing side
// (-1, 1) times how far out along it (0 at the root, 1 at the tip)
function model() { const P = [], K = [], WS = [];
  const tri = (a, b, c, k, w = [0, 0, 0]) => { // the front face looks up (the top of a wing), so gl_FrontFacing picks the upper colour
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2], ny = uz * vx - ux * vz; if (k[0] === 1 && ny < 0) { [b, c] = [c, b]; w = [w[0], w[2], w[1]]; }
    for (const [v, s] of [[a, w[0]], [b, w[1]], [c, w[2]]]) { P.push(v[0], v[1], v[2]); K.push(k[0], v[3] || 0); WS.push(s); } };
  // body: a stretched octahedron, its upper ring vertex carries the mantle (v[3])
  const n = [0, .02, .42], t = [0, .02, -.36], r = [.1, 0, 0], l = [-.1, 0, 0], u = [0, .1, -.02, 1], d = [0, -.09, 0];
  for (const [a, b] of [[r, u], [u, l], [l, d], [d, r]]) { tri(n, a, b, [0]); tri(t, b, a, [0]); }
  tri([0, .03, -.3, 1], [.11, .02, -.56, 1], [-.11, .02, -.56, 1], [0]); tri([0, .03, -.3, 1], [-.11, .02, -.56, 1], [.11, .02, -.56, 1], [0]); // tail, both sides
  // head with a beak, on the neck
  const hc = [0, .1, .44], hv = [[.055, .1, .44], [-.055, .1, .44], [0, .165, .43], [0, .05, .44], [0, .1, .36], [0, .085, .6]];
  for (const [a, b] of [[0, 2], [2, 1], [1, 3], [3, 0]]) { tri(hv[5], hv[a], hv[b], [2]); tri(hv[4], hv[b], hv[a], [2]); } void hc;
  for (const s of [-1, 1]) { tri([.03 * s, .06, .3], [.03 * s, .03, .38], [.03 * s, .1, .42, 1], [4]); tri([.03 * s, .06, .3], [.03 * s, .1, .42, 1], [.03 * s, .12, .36, 1], [4]); }
  // wings: root (x .08), elbow (x .5), tip (x 1); the front edge a little forward of the back edge
  for (const s of [-1, 1]) { const rf = [.08 * s, .03, .16], rb = [.08 * s, .03, -.16], ef = [.5 * s, .03, .12], eb = [.5 * s, .03, -.2], tp = [1 * s, .03, -.12], tf = [.82 * s, .03, .04];
    const W = (v, k) => s * k; tri(rf, ef, rb, [1], [0, W(0, .5), 0]); tri(rb, ef, eb, [1], [0, W(0, .5), W(0, .5)]); tri(ef, tf, eb, [1], [W(0, .5), W(0, .85), W(0, .5)]); tri(eb, tf, tp, [1], [W(0, .5), W(0, .85), W(0, 1)]); }
  // legs: two thin strips from y 0 to -1 (scaled by the leg length in the shader)
  for (const s of [-1, 1]) { const a = [.035 * s, 0, .02], b = [.035 * s, -1, .02], c = [.035 * s + .025, 0, .02], e = [.035 * s + .025, -1, .02]; tri(a, b, c, [3]); tri(c, b, e, [3]); tri(a, c, b, [3]); tri(c, e, b, [3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(WS, 1)); g.computeVertexNormals(); return g; }

const VS = `attribute vec2 aK; attribute float aW; attribute vec4 aF; attribute vec4 aP; attribute vec3 aWC; attribute vec4 aTC; uniform float uT;
varying vec2 vK; varying float vW; varying vec3 vWC; varying vec4 vTC;\n`;
// aF: x flap phase, y flap rate (rad/s), z flap size (0 = a glide, wings out), w fold (1 = wings closed on the back)
// aP: x leg length, y neck lift (body lengths), z wing reach (span / 2 / len), w legs trail (0 down, 1 back, in flight)
const VB = `#include <begin_vertex>
 vK = aK; vW = abs(aW); vWC = aWC; vTC = aTC;
 if (aK.x > .5 && aK.x < 1.5) { float w = abs(aW), sd = sign(position.x), fl = sin(uT * aF.y + aF.x * 6.2832) * aF.z;
   float x0 = .08 * sd, rel = (position.x - x0) * aP.z, a = (fl * .95 + .1) * (1. + w * .35);
   transformed.x = x0 + rel * cos(a); transformed.y = position.y + abs(rel) * sin(a); transformed.z = position.z - w * w * .08 * fl;
   vec3 fo = vec3(sd * (.085 + w * .02), .07 + w * .03, position.z - .06 - w * .42); transformed = mix(transformed, fo, aF.w);
   if (aP.z < .001) transformed = vec3(0.); }
 else if (aK.x > 1.5 && aK.x < 2.5) { transformed.y += aP.y; transformed.z += aP.y * .12; }
 else if (aK.x > 2.5 && aK.x < 3.5) { float L = aP.x; vec3 dn = vec3(position.x, -.05 + position.y * L, position.z), tr = vec3(position.x, -.03 + position.y * .02, -.3 + position.y * L * .9);
   transformed = mix(dn, tr, aP.w); if (L < .001) transformed = vec3(0.); }
 else if (aK.x > 3.5) { transformed.y += aP.y * aK.y; transformed.z += aP.y * .12 * aK.y; }`;
const FB = `#include <color_fragment>
 { vec3 b = diffuseColor.rgb, c = b; float tip = smoothstep(.72, .9, vW);
   if (vK.x < .5) c = mix(b, vWC, clamp(vK.y * 1.6, 0., 1.));
   else if (vK.x < 1.5) c = gl_FrontFacing ? mix(vWC, vTC.rgb, tip) : mix(b * .94, vTC.rgb, tip * .8);
   else if (vK.x < 2.5) c = mix(b, vTC.rgb, vTC.a);
   else if (vK.x < 3.5) c = vec3(.42, .36, .28);
   else c = mix(b, vTC.rgb, vTC.a * vK.y);
   diffuseColor.rgb = c; }`;

export function makeWildlife(world, H, G) {
  const tk = themeKey(H), Q = tier(), fair = (H.spec.fair && H.spec.fair[0] && H.spec.fair[0].pts) || [H.tee, H.cup];
  const line = [H.tee, ...fair.filter(p => Math.hypot(p[0] - H.tee[0], p[1] - H.tee[1]) > 5), H.cup], LEN = [0];
  for (let i = 1; i < line.length; i++) LEN.push(LEN[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = LEN[LEN.length - 1];
  // a point d metres along the hole's line from the tee, and the line's direction there
  const along = d => { d = clamp(d, 0, total); let i = 1; while (i < line.length - 1 && LEN[i] < d) i++; const a = line[i - 1], b = line[i], l = LEN[i] - LEN[i - 1] || 1, u = (d - LEN[i - 1]) / l;
    return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l }; };
  const surf = (x, y) => { try { return H.surf(x, y); } catch (e) { return 'ob'; } };
  const okG = (x, y) => !!GROUND[surf(x, y)] && H.inBounds(x, y) && Math.hypot(x - H.tee[0], y - H.tee[1]) > 28 && Math.hypot(x - H.cup[0], y - H.cup[1]) > 22;
  // clear of play: the ball, the aim line and the line of a putt, the green, Scout (window.V3 is the game's state; presentation only)
  const play = () => { const g = typeof window !== 'undefined' && window.V3; if (!g || !g.st || !g.st.ball || g.R == null) return null;
    const b = g.st.ball, t = g.tgt && g.mode === 'aim' ? g.tgt : H.cup; return { b, t, mode: g.mode }; };
  const clear = (x, y, pad = 0) => { const p = play(); if (Math.hypot(x - H.cup[0], y - H.cup[1]) < 24 + pad) return false;
    if (!p) return true; if (Math.hypot(x - p.b[0], y - p.b[1]) < 18 + pad) return false; if (segD(x, y, p.b[0], p.b[1], p.t[0], p.t[1]) < 9 + pad) return false;
    return segD(x, y, p.b[0], p.b[1], H.cup[0], H.cup[1]) > 6 + pad; };
  const spotNear = (x, y, r, ok = okG, tries = 24) => { for (let k = 0; k < tries; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (ok(px, py)) return [px, py]; } return null; };
  // a resting place for a group on the ground: d along the hole, off the line by o (either side), clear of play
  const groundSpot = (d, o, wide = 10) => { for (let k = 0; k < 30; k++) { const A = along(d + R(-wide, wide) * 2), s = rnd() < .5 ? -1 : 1, off = o + R(-wide, wide) * .5, x = A.x - A.dy * off * s, y = A.y + A.dx * off * s;
      if (okG(x, y) && clear(x, y)) return [x, y]; } return null; };
  const anyGround = () => { for (let k = 0; k < 40; k++) { const s = groundSpot(R(.25, .85) * total, R(0, 22), 14); if (s) return s; } return [along(total * .5).x, along(total * .5).y]; };
  const rim = (H.wMesh && H.wMesh.rim) || [], deep = (H.wMesh && H.wMesh.deep) || [];
  // a bank: a water rim point (the bank itself, H.surf not water) near the hole, clear of play
  const bank = (near) => { let best = null, bd = 1e9; for (let k = 0; k < Math.min(60, rim.length); k++) { const p = rim[(rnd() * rim.length) | 0], x = p[0], y = p[1];
      if (!H.inBounds(x, y) || !clear(x, y) || Math.hypot(x - H.tee[0], y - H.tee[1]) < 30) continue; const d = near ? Math.hypot(x - (near.x != null ? near.x : near[0]), y - (near.y != null ? near.y : near[1])) : rnd(); if (d < bd) { bd = d; best = p; } } return best; };
  const pond = () => deep.length ? deep[(rnd() * deep.length) | 0] : null;
  const wet = (x, y) => surf(x, y) === 'water';
  const deepOk = (x, y) => wet(x, y) && wet(x + 1.6, y) && wet(x - 1.6, y) && wet(x, y + 1.6) && wet(x, y - 1.6);
  const trees = (H.trees || []).filter(t => t[3] > 5 && H.inBounds(t[0], t[1]));
  const perchSet = () => { const out = []; if (!trees.length) return out; const c = trees[(rnd() * trees.length) | 0];
    const near = trees.filter(t => Math.hypot(t[0] - c[0], t[1] - c[1]) < 30).sort(() => rnd() - .5).slice(0, 4);
    for (const t of near) out.push([t[0], t[1], t[2], t[3]]); return out; };
  const decorDucks = G.getObjectByName && G.getObjectByName('ducks');

  // ---------- what lives on this hole ----------
  const plan = [], cnt = n => Math.max(1, Math.round(n * Q.n));
  const lenH = H.length || total, dz = H.par === 3 ? Math.max(40, lenH - 50) : Math.min(lenH * .6, 230);
  if (tk === 'saltmarsh' || tk === 'dunes' || tk === 'clifftop') {   // the coast: Saltmarsh, and the sea holes of the Scout course
    // gulls: in the drive zone (the ball lands among them), short of the green or the second-shot zone, and by the water or the waste
    const A = groundSpot(dz, R(3, 9), 8); if (A) plan.push({ sp: 'gull', n: cnt(16), kind: 'ground', home: A });
    const B = groundSpot(H.par === 5 ? lenH - 120 : H.par === 4 ? lenH - 62 : lenH * .45, R(12, 20), 10); if (B) plan.push({ sp: 'gull', n: cnt(14), kind: 'ground', home: B });
    const ws = H.spec.layers.find(L => L.s === 'waste'), wp = ws && (ws.pts ? ws.pts[(ws.pts.length / 2) | 0] : [ws.x, ws.y]); let C = wp && spotNear(wp[0], wp[1], 10, (x, y) => okG(x, y) && clear(x, y));
    if (!C) { const b = bank(along(lenH * .5)); if (b) C = spotNear(b[0], b[1], 6, (x, y) => okG(x, y) && clear(x, y)); }
    if (!C) C = groundSpot(lenH * .35, R(18, 26), 12); if (C) plan.push({ sp: 'gull', n: cnt(12), kind: 'ground', home: C });
    const w = bank(along(lenH * .55)); if (w) plan.push({ sp: 'wader', n: cnt(12), kind: 'bank', home: [w[0], w[1]] });
  } else if (tk === 'heath') {
    const b = bank(along(lenH * .5)); if (b) plan.push({ sp: 'heron', n: 1, kind: 'bank', home: [b[0], b[1]] });
    const P = groundSpot(dz * .85, R(16, 24), 14); if (P) plan.push({ sp: 'pigeon', n: cnt(10), kind: 'ground', home: P });
  } else if (tk === 'alpine') {
    plan.push({ sp: 'chough', n: cnt(12), kind: 'cruise', home: anyGround() });
    const M = groundSpot(lenH * R(.3, .6), R(18, 28), 12); if (M) plan.push({ sp: 'marmot', n: cnt(5), kind: 'burrow', home: M });
  } else if (tk === 'desert') { const P = groundSpot(dz, R(10, 18), 12); if (P) plan.push({ sp: 'pigeon', n: cnt(8), kind: 'ground', home: P });
  } else if (tk === 'lakes') {   // Sydney wetlands: a heron on the bank, waders in the reeds, a few gulls off Botany Bay
    const b = bank(along(lenH * .55)); if (b) plan.push({ sp: 'heron', n: 1, kind: 'bank', home: [b[0], b[1]] });
    const w = bank(along(lenH * .35)); if (w) plan.push({ sp: 'wader', n: cnt(10), kind: 'bank', home: [w[0], w[1]] });
    const A = groundSpot(dz, R(8, 16), 10); if (A) plan.push({ sp: 'gull', n: cnt(8), kind: 'ground', home: A });
  } else {   // parkland and woods: Longwater, Augusta National and the Scout course
    const ps = perchSet(); if (ps.length) plan.push({ sp: 'rook', n: cnt(14), kind: 'perch', home: [ps[0][0], ps[0][1]], perches: ps });
    else { const S = groundSpot(dz, R(8, 16), 12); if (S) plan.push({ sp: 'rook', n: cnt(12), kind: 'ground', home: S }); }
  }
  // ducks on the water: they take over the decor's circling ducks (decor.js), which are hidden
  if (decorDucks && deep.length && tk !== 'alpine') { const d = deep.reduce((a, p) => p[3] > a[3] ? p : a); plan.push({ sp: 'duck', n: tk === 'saltmarsh' ? 4 : 6, kind: 'swim', home: [d[0], d[1]], lv: d[2] }); decorDucks.visible = false; }

  // ---------- instances ----------
  let N = 0; for (const p of plan) N += p.n; N = Math.max(1, N);
  const geo = model(), aF = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  const aWC = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aTC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  for (const a of [aF, aP]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aF', aF); geo.setAttribute('aP', aP); geo.setAttribute('aWC', aWC); geo.setAttribute('aTC', aTC);
  const U = { uT: { value: 0 } }, mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); mat.customProgramCacheKey = () => 'swing-wildlife';
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', VB);
    sh.fragmentShader = 'varying vec2 vK; varying float vW; varying vec3 vWC; varying vec4 vTC;\n' + sh.fragmentShader.replace('#include <color_fragment>', FB)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .26;'); };   // sky and ground light under the wings
  const IM = new THREE.InstancedMesh(geo, mat, N); IM.name = 'birds'; IM.frustumCulled = false; IM.userData.wetOk = true; IM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(IM);
  // soft round shadows under creatures on or near the ground (one draw call; alpha per instance)
  let SH = null, sA = null; if (Q.shadows) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); gr.addColorStop(0, '#FFF'); gr.addColorStop(.55, '#8C8C8C'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);   // alphaMap reads green
    const tx = new THREE.CanvasTexture(cv), sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2); sA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); sA.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('aA', sA);
    const sm = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: tx, transparent: true, depthWrite: false, opacity: .34, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    sm.customProgramCacheKey = () => 'swing-wildlife-shadow';
    sm.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aA; varying float vA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vA = aA;');
      sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n diffuseColor.a *= vA;'); };
    SH = new THREE.InstancedMesh(sg, sm, N); SH.name = 'bird-shadows'; SH.frustumCulled = false; SH.userData.wetOk = true; SH.renderOrder = 2; SH.count = 0; G.add(SH); }

  const groups = [], all = []; let bi = 0; const col = new THREE.Color();
  for (const p of plan) { const S = SP[p.sp], f = { ...p, S, mode: 'rest', t: 0, members: [], L: [0, 0, 0], C: [0, 0], dir: 1, Rw: 30, rest: R(40, 140), src: null, flip: 0, airT: 0 };
    if (p.kind === 'cruise') { f.kind = 'ground'; f.cruise = 1; f.mode = 'air'; f.alt = R(S.alt[0], S.alt[1]); f.C = [p.home[0], p.home[1]]; f.Rw = R(30, 55); f.airT = R(30, 80); f.th = rnd() * 6.283; }
    const spread = p.kind === 'bank' ? 7 : p.kind === 'swim' ? 5 : 1.1 * Math.sqrt(p.n) + 1;
    for (let i = 0; i < p.n; i++, bi++) { const b = { i: bi, f, p: [0, 0, 0], v: [0, 0, 0], yaw: rnd() * 6.283, roll: 0, st: 'ground', tt: R(.2, 3), s: S.len * R(.92, 1.08), ph: rnd(), o: [R(-4, 4), R(-4, 4), R(-1.5, 1.5)], slot: [0, 0], gz: 0, gzT: -1, flapK: 1, fold: 1, pitch: 0, hide: 0, legs: 0, peck: 0, sx: 0 };
      if (p.kind === 'perch') { const q = p.perches[i % p.perches.length], a = rnd() * 6.283; b.perch = [q[0] + Math.cos(a) * q[2] * .4, q[1] + Math.sin(a) * q[2] * .4, q[3] * R(.9, 1)]; b.p = [b.perch[0], b.perch[1], 0]; b.st = 'perch'; }
      else if (p.kind === 'swim') { const s = spotNear(p.home[0], p.home[1], spread, deepOk) || p.home; b.p = [s[0], s[1], p.lv]; b.st = 'swim'; }
      else if (p.kind === 'bank') { const s = rim.length ? (() => { for (let k = 0; k < 30; k++) { const q = rim[(rnd() * rim.length) | 0]; if (Math.hypot(q[0] - p.home[0], q[1] - p.home[1]) < spread && H.inBounds(q[0], q[1])) return q; } return p.home; })() : p.home; b.p = [s[0], s[1], 0]; }
      else if (p.kind === 'cruise') { const a = rnd() * 6.283; b.p = [f.C[0] + Math.cos(a) * 6, f.C[1] + Math.sin(a) * 6, H.h(f.C[0], f.C[1]) + f.alt + R(-2, 2)]; b.st = 'fly'; b.fold = 0; b.v = [R(-3, 3), R(-3, 3), 0]; }
      else { const s = spotNear(p.home[0], p.home[1], spread) || p.home; b.p = [s[0], s[1], 0]; }
      if (p.kind === 'burrow') { b.den = b.p.slice(0, 2); b.st = 'sit'; }
      col.set(S.body[i % S.body.length]); if (p.sp === 'duck' && i % 2 === 0) col.set('#8C8E92'); IM.setColorAt(bi, col);   // drakes: a grey body under the green head
      col.set(S.back); aWC.setXYZ(bi, col.r, col.g, col.b); col.set(p.sp === 'duck' && i % 2 ? '#5E4E3A' : S.tip); aTC.setXYZW(bi, col.r, col.g, col.b, S.hk);
      f.members.push(b); all.push(b); }
    groups.push(f); }
  if (IM.instanceColor) IM.instanceColor.needsUpdate = true;

  const gz = (b, force) => { if (force || b.gzT < 0 || Math.abs(b.p[0] - b.gx) + Math.abs(b.p[1] - b.gy) > .6) { b.gz = H.h(b.p[0], b.p[1]); b.gx = b.p[0]; b.gy = b.p[1]; b.gzT = 1; } return b.gz; };
  const sound = (f, x, y, why) => { const n = f.members.length; try { const A = typeof window !== 'undefined' && window.GolfAudio; if (A && A.play) A.play('wild', { sp: f.sp, n, why }, [x, y]); } catch (e) { /* a sound never breaks the game */ }
    if (typeof world.onBirdsScatter === 'function') try { world.onBirdsScatter(x, y, n, f.sp, why); } catch (e) { /* the same */ } };

  // ---------- a scare: the group goes up in a wave, nearest first ----------
  function scare(f, x, y, why, strong = 1) {
    if (f.mode === 'flee' || f.mode === 'air') return false; if (f.mode === 'hid') return true;
    const S = f.S; let dmin = 1e9; for (const b of f.members) b.dd = Math.hypot(b.p[0] - x, b.p[1] - y), dmin = Math.min(dmin, b.dd);
    if (f.kind === 'burrow') { for (const b of f.members) if (b.st === 'sit' || b.st === 'up') { b.st = 'alarm'; b.tt = (b.dd - dmin) * .04 + R(.05, .35); } f.mode = 'hid'; f.t = 0; sound(f, x, y, why); return true; }
    if (f.kind === 'swim' && strong < 1) { for (const b of f.members) if (b.st === 'swim') { const dx = b.p[0] - x, dy = b.p[1] - y, l = Math.hypot(dx, dy) || 1; b.pad = [dx / l, dy / l]; b.tt = R(3, 5); b.st = 'paddle'; } sound(f, x, y, 'paddle'); return true; }
    f.mode = 'flee'; f.t = 0; f.src = [x, y]; const hx = f.home[0], hy = f.home[1]; let ax = hx - x, ay = hy - y, l = Math.hypot(ax, ay);
    if (l < 1) { const a = rnd() * 6.283; ax = Math.cos(a); ay = Math.sin(a); } else { ax /= l; ay /= l; } f.away = [ax, ay];
    f.dir = rnd() < .5 ? -1 : 1; f.Rw = S.fly === 'skim' ? R(14, 22) : S.fly === 'solo' ? 1e9 : R(20, 30); f.alt = R(S.alt[0], S.alt[1]); f.flip = S.fly === 'wheel' ? R(3.5, 6) : S.fly === 'skim' ? R(1.8, 3) : 0; f.flips = S.fly === 'skim' ? 2 : rnd() < .5 ? 2 : 1;
    f.airT = f.cruise ? R(30, 70) : S.fly === 'skim' ? R(5, 8) : S.fly === 'solo' ? R(7, 10) : S.fly === 'line' ? R(8, 12) : R(9, 15);
    const cx = f.members.reduce((a, b) => a + b.p[0], 0) / f.members.length, cy = f.members.reduce((a, b) => a + b.p[1], 0) / f.members.length;
    f.L = [cx, cy, (f.kind === 'perch' ? f.members[0].p[2] : gz(f.members[0])) + 2];
    for (const b of f.members) { if (b.st === 'fly' || b.st === 'take') continue; b.st = 'wait'; b.tt = (b.dd - dmin) * (S.fly === 'solo' ? 0 : .055) + R(0, .16) + (S.run ? R(.05, .2) : 0); b.o = [R(-4, 4), R(-4, 4), R(-1.5, 1.5)]; }
    sound(f, x, y, why); return true; }
  // a slow ball or Scout a little way off: the near ones walk (or paddle) a few metres away
  function nudge(f, x, y, r) { for (const b of f.members) { const dx = b.p[0] - x, dy = b.p[1] - y, d = Math.hypot(dx, dy); if (d > r) continue;
      if (b.st === 'ground') { const k = (r - d + 2) / Math.max(d, .5); const tx = b.p[0] + dx * k, ty = b.p[1] + dy * k; if (f.kind === 'ground' ? okG(tx, ty) : true) { b.walk = [tx, ty]; b.st = 'walk'; b.ws = f.S.run ? 2.6 : 1.4; } }
      else if (b.st === 'swim') { b.pad = [dx / (d || 1), dy / (d || 1)]; b.tt = R(2, 4); b.st = 'paddle'; } } }
  // the threat from a point (x, y, z) to a group: the near ones
  function threat(f, x, y, z, R0, why, strong) { let hit = false, close = 1e9;
    for (const b of f.members) { if (b.st === 'fly' || b.st === 'take' || b.st === 'hide') continue; const h = Math.max(0, z - (b.st === 'perch' ? b.p[2] : gz(b))), d = Math.hypot(Math.hypot(b.p[0] - x, b.p[1] - y), h * .75); close = Math.min(close, d); if (d < R0) hit = true; }
    if (hit) { scare(f, x, y, why, strong); return true; } return close; }

  // ---------- the ball: each frame, the segment from the last place ----------
  let pb = null;
  function ball(x, y, z) { const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (!pb || now - pb[3] > .6) pb = [x, y, z, now - 1 / 60]; const a = pb, dt = Math.max(1 / 240, now - a[3]); pb = [x, y, z, now];
    const sx = x - a[0], sy = y - a[1], sz = z - a[2], L = Math.hypot(sx, sy, sz), v = Math.min(L / dt, 80), gnd = z - H.h(x, y) < (wet(x, y) ? 2 : .6);
    for (const f of groups) { if (f.mode === 'flee' || f.mode === 'air') continue; const S = f.S;
      const k = clamp(.28 + v / 28, .28, 1.15) * (f.kind === 'perch' ? .7 : 1), R0 = S.R * k;
      // the nearest point of the segment to the group's middle, then a few points either side of it
      const hx = f.home[0], hy = f.home[1], L2 = sx * sx + sy * sy; let u = L2 ? clamp(((hx - a[0]) * sx + (hy - a[1]) * sy) / L2, 0, 1) : 1;
      if (Math.hypot(a[0] + sx * u - hx, a[1] + sy * u - hy) > R0 + 30) continue;
      let best = 1e9; for (const du of [-.15, -.05, 0, .05, .15]) { const w = clamp(u + du, 0, 1), r = threat(f, a[0] + sx * w, a[1] + sy * w, a[2] + sz * w, R0, gnd ? 'roll' : 'ball', 1); if (r === true) { best = -1; break; } if (r < best) best = r; }
      if (best > 0 && gnd && best < R0 * 1.7) nudge(f, x, y, R0 * 1.7); } }
  function poke(x, y, r = 20, why = 'ball') { for (const f of groups) { if (f.mode === 'flee' || f.mode === 'air') continue; const S = f.S, R0 = why === 'swing' ? Math.max(8, S.R * .9) : Math.max(S.R * 1.15, r * .8);
      const res = threat(f, x, y, H.h(x, y), R0, why, why === 'swing' && f.kind === 'swim' ? .5 : 1); if (res !== true && res < R0 * 1.6) nudge(f, x, y, R0 * 1.6); } }

  // ---------- a new place to rest, after a flight ----------
  function newHome(f) { const far = (x, y) => !f.src || Math.hypot(x - f.src[0], y - f.src[1]) > 35;
    if (f.kind === 'perch') { for (let k = 0; k < 8; k++) { const ps = perchSet(); if (ps.length && far(ps[0][0], ps[0][1])) { f.perches = ps; f.home = [ps[0][0], ps[0][1]]; return; } } f.perches = f.perches || perchSet(); return; }
    if (f.kind === 'swim') { for (let k = 0; k < 20; k++) { const q = pond(); if (q && deepOk(q[0], q[1]) && far(q[0], q[1])) { f.home = [q[0], q[1]]; f.lv = q[2]; return; } } return; }
    if (f.kind === 'bank') { for (let k = 0; k < 6; k++) { const q = bank(); if (q && far(q[0], q[1])) { f.home = [q[0], q[1]]; return; } } return; }
    for (let k = 0; k < 30; k++) { const s = groundSpot(R(.2, .9) * total, R(4, 24), 14); if (s && far(s[0], s[1])) { f.home = s; return; } } f.home = anyGround(); }
  function slots(f) { const n = f.members.length, sp = f.kind === 'bank' ? 7 : 1.1 * Math.sqrt(n) + 1; f.members.forEach((b, i) => {
      if (f.kind === 'perch') { const q = f.perches[i % f.perches.length], a = rnd() * 6.283; b.perch = [q[0] + Math.cos(a) * q[2] * .4, q[1] + Math.sin(a) * q[2] * .4, q[3] * R(.9, 1)]; b.slot = [b.perch[0], b.perch[1]]; return; }
      if (f.kind === 'swim') { const s = spotNear(f.home[0], f.home[1], 5, deepOk) || f.home; b.slot = [s[0], s[1]]; return; }
      if (f.kind === 'bank' && rim.length) { for (let k = 0; k < 30; k++) { const q = rim[(rnd() * rim.length) | 0]; if (Math.hypot(q[0] - f.home[0], q[1] - f.home[1]) < sp) { b.slot = [q[0], q[1]]; return; } } }
      const s = spotNear(f.home[0], f.home[1], sp) || f.home; b.slot = [s[0], s[1]]; }); }

  // ---------- each frame ----------
  const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), SC = new THREE.Vector3(), SV = new THREE.Vector3();
  let clock = 0, scoutT = 0, lastScout = null, putT = 0;
  function step(dt, t, cam) {
    if (typeof window !== 'undefined' && window.__wildDt != null) dt = window.__wildDt;   // dev: frame-by-frame captures (tools/swing/shots-wildlife.mjs)
    dt = Math.min(dt, .05); clock += dt; U.uT.value = clock;
    // Scout walking near: where he stands, every 0.25 s
    scoutT -= dt; if (scoutT < 0) { scoutT = .25; const sc = world._scout; if (sc && sc.parent) { sc.getWorldPosition(SV); const x = SV.x, y = -SV.z;
        if (!lastScout || Math.hypot(x - lastScout[0], y - lastScout[1]) > .5) { lastScout = [x, y]; for (const f of groups) { if (f.mode === 'flee' || f.mode === 'air') continue; const R0 = f.S.R * .55, r = threat(f, x, y, H.h(x, y), R0, 'scout', .5); if (r !== true && r < f.S.R * 1.1) nudge(f, x, y, f.S.R * 1.1); } } } }
    // the line of a putt: a creature on it walks off (it should not be there: a group never lands near the green)
    putT -= dt; if (putT < 0) { putT = .5; const p = play(); if (p && p.mode === 'putt') for (const f of groups) for (const b of f.members) if (b.st === 'ground' && segD(b.p[0], b.p[1], p.b[0], p.b[1], H.cup[0], H.cup[1]) < 3) nudge(f, b.p[0], b.p[1] - .5, 4); }
    for (const f of groups) groupStep(f, dt);
    for (const b of all) memberStep(b, dt);
    write(); }

  function groupStep(f, dt) { const S = f.S; f.t += dt;
    if (f.mode === 'rest') { f.rest -= dt;
      // now and then the whole group moves on by itself (not while the player is near them)
      if (f.rest < 0 && (f.kind === 'ground' || f.kind === 'perch') && f.sp !== 'heron') { f.rest = f.cruise ? R(20, 50) : R(60, 160); const p = play(); if (!p || Math.hypot(p.b[0] - f.home[0], p.b[1] - f.home[1]) > 50) { f.src = null; const b = f.members[(rnd() * f.members.length) | 0]; scare(f, b.p[0] + R(-3, 3), b.p[1] + R(-3, 3), 'self'); } }
      return; }
    if (f.mode === 'hid') { if (f.t > R(14, 22) && f.members.every(b => b.st === 'hide')) { f.mode = 'rest'; for (const b of f.members) { b.st = 'emerge'; b.tt = R(0, 3); } } return; }
    if (f.mode === 'flee') { // climb away from the scare
      const a = f.away, k = S.fly === 'solo' ? .55 : .8; f.L[0] += a[0] * S.sp * k * dt; f.L[1] += a[1] * S.sp * k * dt; const g = H.h(f.L[0], f.L[1]); f.L[2] = Math.max(f.L[2], g + Math.min(f.alt, 1.5 + f.t * (S.fly === 'solo' ? 1.2 : 3.2)));
      if (f.t > (S.fly === 'solo' ? 3.5 : 1.8)) { f.mode = 'air'; f.t = 0;
        if (S.fly === 'solo' || S.fly === 'line') { const px = -a[1] * f.dir, py = a[0] * f.dir; f.C = [f.L[0] + px * Math.min(f.Rw, 60), f.L[1] + py * Math.min(f.Rw, 60)]; }
        else f.C = [f.home[0] + a[0] * f.Rw * .35, f.home[1] + a[1] * f.Rw * .35];   // they wheel over the place they left, calling, then settle somewhere else
        f.th = Math.atan2(f.L[1] - f.C[1], f.L[0] - f.C[0]); }
      return; }
    if (f.mode === 'air') { const w = (S.sp * .78) / Math.max(10, f.Rw);
      if (S.fly === 'solo' || S.fly === 'line' && f.t < 3) { f.L[0] += f.away[0] * S.sp * .7 * dt; f.L[1] += f.away[1] * S.sp * .7 * dt; }
      else { f.th += w * f.dir * dt * (S.fly === 'loose' ? 1 + .3 * Math.sin(f.t * .7) : 1); f.L[0] = f.C[0] + Math.cos(f.th) * f.Rw; f.L[1] = f.C[1] + Math.sin(f.th) * f.Rw; f.C[0] += Math.sin(f.t * .21) * dt * 1.5; f.C[1] += Math.cos(f.t * .17) * dt * 1.5; }
      // the murmuration turn: the whole group swings round the other way
      if (f.flip && f.t > f.flip && f.flips > 0) { f.flips--; f.dir = -f.dir; f.flip = f.t + R(2.5, 4.5); }
      const g = H.h(f.L[0], f.L[1]); f.L[2] += (g + f.alt + Math.sin(f.t * .5) * 1.5 - f.L[2]) * Math.min(1, dt * .8);
      if (f.t > f.airT) { f.mode = 'land'; f.t = 0; newHome(f); slots(f); for (const b of f.members) if (b.st === 'fly' || b.st === 'take') b.st = 'fly'; }
      return; }
    if (f.mode === 'land') { const h = f.kind === 'perch' ? f.perches[0][3] + H.h(f.home[0], f.home[1]) : f.kind === 'swim' ? f.lv : H.h(f.home[0], f.home[1]);
      const d = Math.hypot(f.L[0] - f.home[0], f.L[1] - f.home[1]), mv = Math.min(d, S.sp * .7 * dt); if (d > .01) { f.L[0] += (f.home[0] - f.L[0]) / d * mv; f.L[1] += (f.home[1] - f.L[1]) / d * mv; }
      f.L[2] += (h + Math.min(d * .3, f.alt) + 1 - f.L[2]) * Math.min(1, dt);
      if (f.members.every(b => b.st !== 'fly' && b.st !== 'take' && b.st !== 'wait' && b.st !== 'run')) { f.mode = 'rest'; f.t = 0; f.rest = f.cruise ? R(20, 50) : R(50, 150); }
      if (f.t > 40) { for (const b of f.members) if (b.st === 'fly') { b.st = f.kind === 'perch' ? 'perch' : f.kind === 'swim' ? 'swim' : 'ground'; if (b.st === 'perch') b.p = [b.perch[0], b.perch[1], 0]; else b.p = [b.slot[0], b.slot[1], 0]; b.gzT = -1; } }   // a stuck bird lands
    } }

  // group means for the flock rules (alignment, cohesion)
  const mean = [0, 0, 0, 0, 0, 0];
  function memberStep(b, dt) { const f = b.f, S = f.S; b.tt -= dt;
    switch (b.st) {
      case 'ground': case 'walk': { const g = gz(b); b.p[2] = g; b.fold = Math.min(1, b.fold + dt * 4); b.legs = Math.max(0, b.legs - dt * 3); b.pitch *= .9; b.roll *= .9;
        if (b.st === 'walk') { const dx = b.walk[0] - b.p[0], dy = b.walk[1] - b.p[1], d = Math.hypot(dx, dy), s = b.ws * dt; b.yaw = Math.atan2(dx, -dy); if (d < s) { b.st = 'ground'; b.tt = R(.3, 1.5); } else { b.p[0] += dx / d * s; b.p[1] += dy / d * s; } break; }
        if (b.tt < 0) { const r = rnd(); b.tt = S.run ? R(.3, 1.4) : R(.5, 3);
          if (r < .45) b.peck = .35;                                                     // peck
          else if (r < .8) { const a = b.yaw + R(-1.2, 1.2), l = S.run ? R(.6, 2.2) : R(.2, .9), tx = b.p[0] + Math.sin(a) * l, ty = b.p[1] - Math.cos(a) * l;   // a few steps
            const home = f.kind === 'bank' ? Math.hypot(tx - f.home[0], ty - f.home[1]) < 10 && !wet(tx, ty) : okG(tx, ty) && Math.hypot(tx - f.home[0], ty - f.home[1]) < 1.1 * Math.sqrt(f.members.length) + 3;
            if (home) { b.walk = [tx, ty]; b.st = 'walk'; b.ws = S.run ? 2.2 : .7; } }
          else if (r < .97) b.yaw += R(-1.5, 1.5);                                           // look round
          else if (f.sp !== 'heron' && f.mode === 'rest') { const s = spotNear(f.home[0], f.home[1], 1.1 * Math.sqrt(f.members.length) + 2); if (s) { b.st = 'hop'; b.hop = { a: b.p.slice(), b: [s[0], s[1]], t: 0, T: R(1.2, 2.6), h: R(1.5, 3.5) }; } } }   // a short flight and back down
        b.peck = Math.max(0, b.peck - dt); break; }
      case 'hop': { const H0 = b.hop; H0.t += dt; const u = Math.min(1, H0.t / H0.T), g0 = H.h(H0.a[0], H0.a[1]), g1 = H.h(H0.b[0], H0.b[1]);
        b.p[0] = H0.a[0] + (H0.b[0] - H0.a[0]) * u; b.p[1] = H0.a[1] + (H0.b[1] - H0.a[1]) * u; b.p[2] = g0 + (g1 - g0) * u + Math.sin(u * Math.PI) * H0.h; b.yaw = Math.atan2(H0.b[0] - H0.a[0], -(H0.b[1] - H0.a[1]));
        b.fold = u > .9 ? Math.min(1, b.fold + dt * 5) : Math.max(0, b.fold - dt * 6); b.flapK = 1.2; b.legs = Math.min(1, u * 3) * (u < .85 ? 1 : 0); if (u >= 1) { b.st = 'ground'; b.tt = R(.5, 2); b.gzT = -1; } break; }
      case 'perch': { b.p[0] = b.perch[0]; b.p[1] = b.perch[1]; b.p[2] = gz(b) + b.perch[2]; b.fold = 1; b.legs = 0; if (b.tt < 0) { b.tt = R(1, 5); b.yaw += R(-1, 1); } break; }
      case 'swim': case 'paddle': { const lv = f.lv != null ? f.lv : b.p[2]; b.p[2] = lv; b.fold = 1; b.legs = 0;
        if (b.st === 'paddle') { const s = 1.3 * dt, nx = b.p[0] + b.pad[0] * s, ny = b.p[1] + b.pad[1] * s; b.yaw = Math.atan2(b.pad[0], -b.pad[1]); if (deepOk(nx, ny)) { b.p[0] = nx; b.p[1] = ny; } else b.pad = [-b.pad[1], b.pad[0]]; if (b.tt < 0) { b.st = 'swim'; b.tt = R(1, 4); } break; }
        if (b.tt < 0) { b.tt = R(2, 6); b.pad = [Math.sin(b.yaw + R(-1, 1)), -Math.cos(b.yaw + R(-1, 1))]; }
        if (b.pad) { const s = .25 * dt, nx = b.p[0] + b.pad[0] * s, ny = b.p[1] + b.pad[1] * s; if (deepOk(nx, ny) && Math.hypot(nx - f.home[0], ny - f.home[1]) < 9) { b.p[0] = nx; b.p[1] = ny; b.yaw += (Math.atan2(b.pad[0], -b.pad[1]) - b.yaw) * .02; } else b.pad = null; } break; }
      case 'sit': case 'up': case 'emerge': case 'alarm': case 'hide': { // marmots: sit up and look round, whistle, drop into the den, come up again
        const g = gz(b); b.fold = 1; b.legs = 0; b.p[2] = g;
        if (b.st === 'alarm' && b.tt < 0) { b.st = 'hide'; b.hide = 0; }
        if (b.st === 'hide') b.hide = Math.min(1, b.hide + dt * 3); else if (b.st === 'emerge') { if (b.tt < 0) b.hide = Math.max(0, b.hide - dt * .7); if (b.hide <= 0) { b.st = 'sit'; b.tt = R(1, 4); } }
        else if (b.tt < 0) { b.tt = R(1.5, 5); b.yaw += R(-1.4, 1.4); b.st = b.st === 'sit' && rnd() < .5 ? 'up' : 'sit'; }
        break; }
      case 'wait': { if (b.tt < 0) { if (S.run && f.src) { b.st = 'run'; b.tt = R(.25, .6); } else takeOff(b); } break; }
      case 'run': { const dx = b.p[0] - f.src[0], dy = b.p[1] - f.src[1], d = Math.hypot(dx, dy) || 1, s = 3.6 * dt; b.p[0] += dx / d * s; b.p[1] += dy / d * s; b.p[2] = gz(b); b.yaw = Math.atan2(dx, -dy); if (b.tt < 0) takeOff(b); break; }
      case 'take': case 'fly': fly(b, dt); break;
    } }
  function takeOff(b) { const f = b.f, S = b.f.S, a = f.away || [Math.sin(b.yaw), -Math.cos(b.yaw)], k = S.fly === 'solo' ? .35 : .6;
    b.st = 'take'; b.tt = S.fly === 'solo' ? R(1.4, 1.8) : R(.6, 1); b.v = [a[0] * S.sp * k + R(-1.5, 1.5), a[1] * S.sp * k + R(-1.5, 1.5), S.fly === 'solo' ? 1.6 : S.fly === 'skim' ? R(2, 3) : R(3.2, 4.8)]; if (f.kind !== 'swim' && f.kind !== 'perch') b.p[2] = gz(b) + b.s * (.05 + S.leg); }
  function fly(b, dt) { const f = b.f, S = f.S, p = b.p, v = b.v; let ax = 0, ay = 0, az = 0;
    if (b.st === 'take') { az += S.fly === 'solo' ? 1.2 : 2; v[0] *= 1 - dt * .2; v[1] *= 1 - dt * .2; if (b.tt < 0) b.st = 'fly'; }
    else { // seek the group's leader point (with this bird's place in the group), flock rules round the group's middle
      if (f._mt !== clock) { f._mt = clock; mean.fill(0); let n = 0; for (const o of f.members) if (o.st === 'fly' || o.st === 'take') { mean[0] += o.p[0]; mean[1] += o.p[1]; mean[2] += o.p[2]; mean[3] += o.v[0]; mean[4] += o.v[1]; mean[5] += o.v[2]; n++; }
        f._m = n ? mean.map(q => q / n) : null; }
      const m = f._m, land = f.mode === 'land', tgt = land ? b.slot : null;
      let tx, ty, tz; if (land) { tx = tgt[0]; ty = tgt[1]; const g = f.kind === 'perch' ? gz(b) + b.perch[2] : f.kind === 'swim' ? f.lv : H.h(tx, ty), d = Math.hypot(tx - p[0], ty - p[1]); tz = g + Math.min(d * .32, Math.max(3, f.alt)) + (f.kind === 'swim' ? .2 : .1); }
      else { tx = f.L[0] + b.o[0]; ty = f.L[1] + b.o[1]; tz = f.L[2] + b.o[2]; }
      const dx = tx - p[0], dy = ty - p[1], dz2 = tz - p[2], d = Math.hypot(dx, dy, dz2) || 1, want = land ? Math.min(S.sp, d * .9 + .5) : Math.min(S.sp * 1.15, d * .6 + S.sp * .6);
      ax += (dx / d * want - v[0]) * 1.4; ay += (dy / d * want - v[1]) * 1.4; az += (dz2 / d * want - v[2]) * 1.6;
      if (m && !land) { ax += (m[3] - v[0]) * .5 + (m[0] - p[0]) * .06; ay += (m[4] - v[1]) * .5 + (m[1] - p[1]) * .06; az += (m[5] - v[2]) * .3; }
      for (const o of f.members) { if (o === b || (o.st !== 'fly' && o.st !== 'take')) continue; const ex = p[0] - o.p[0], ey = p[1] - o.p[1], ez = p[2] - o.p[2], e2 = ex * ex + ey * ey + ez * ez; if (e2 < 2.4 && e2 > 1e-4) { ax += ex / e2 * 2.2; ay += ey / e2 * 2.2; az += ez / e2; } }
      if (land && Math.hypot(dx, dy) < .5 && Math.abs(dz2) < .5) { b.st = f.kind === 'perch' ? 'perch' : f.kind === 'swim' ? 'swim' : 'ground'; b.tt = R(.5, 2); b.v = [0, 0, 0]; b.gzT = -1; if (b.st === 'swim') b.p[2] = f.lv; return; } }
    v[0] += ax * dt; v[1] += ay * dt; v[2] += az * dt; const sp = Math.hypot(v[0], v[1], v[2]), mx = S.sp * (f.mode === 'flee' ? 1.5 : 1.25); if (sp > mx) { v[0] *= mx / sp; v[1] *= mx / sp; v[2] *= mx / sp; }
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; const g = gz(b); if (p[2] < g + .12) { p[2] = g + .12; if (v[2] < 0) v[2] = 0; }
    // pose: face the way it flies, nose up on a climb, bank into a turn
    const hs = Math.hypot(v[0], v[1]); if (hs > .3) { const ny = Math.atan2(v[0], -v[1]); let dy = ny - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const yr = dy / Math.max(dt, 1e-3); b.yaw += dy * Math.min(1, dt * 8); b.roll += (clamp(-yr * .22, -1, 1) - b.roll) * Math.min(1, dt * 5); }
    b.pitch = clamp(-Math.atan2(v[2], hs + .5) * .7, -.8, .6); b.fold = Math.max(0, b.fold - dt * 6); b.legs = Math.min(1, b.legs + dt * 2);
    // flap on a climb, a take-off or when slow; glide in between (gulls and herons glide most)
    const glide = S.fly === 'wheel' || S.fly === 'solo' ? .55 : S.fly === 'loose' ? .35 : .1; b.gl = (b.gl || 0) - dt; if (b.gl < 0) b.gl = R(.8, 2.2);
    b.flapK = b.st === 'take' || v[2] > 1 || hs < S.sp * .55 || f.mode === 'flee' ? 1.25 : (b.gl < 2.2 * glide ? 0 : 1); }

  // ---------- the instance data ----------
  function write() { let ns = 0; const sa = sA && sA.array;
    for (const b of all) { const f = b.f, S = f.S, i = b.i; let scale = b.s, z = b.p[2], pitch = b.pitch, yaw = b.yaw, roll = b.roll;
      const flying = b.st === 'fly' || b.st === 'take' || b.st === 'hop', sitting = !flying && b.st !== 'run';
      let leg = S.leg, neck = S.neck || 0;
      if (f.sp === 'marmot') { pitch = b.st === 'up' ? -1.45 : -1.1; z = b.p[2] + b.s * (.3 - b.hide * .75); if (b.hide >= 1) scale = 0; }
      else if (b.st === 'swim' || b.st === 'paddle') { z = b.p[2] + b.s * .04; pitch = 0; roll = Math.sin(clock * 2 + b.ph * 9) * .05; }
      else if (sitting || b.st === 'run') { z = b.p[2] + b.s * (.05 + leg + (b.st === 'perch' ? -.02 : 0)); pitch = b.peck > 0 ? .55 : f.sp === 'heron' ? -.35 : -.06; if (b.st === 'run') pitch = .15; roll = 0; if (f.sp === 'heron') neck = b.peck > 0 ? .15 : .42; }
      else { neck = f.sp === 'heron' ? .05 : 0; }
      E.set(pitch, yaw, roll); QT.setFromEuler(E); V.set(b.p[0], z, -b.p[1]); SC.setScalar(scale); M4.compose(V, QT, SC); IM.setMatrixAt(i, M4);
      const fa = aF.array, pa = aP.array, o = i * 4, flap = flying ? S.flap * 6.2832 * (b.flapK > 1 ? 1.25 : 1) : b.st === 'run' && S.run ? S.flap * 6.2832 : 0;
      fa[o] = b.ph; fa[o + 1] = flap; fa[o + 2] = flying ? (b.flapK > 0 ? (f.sp === 'heron' ? 1 : .85) : 0) : b.st === 'run' ? .25 : 0; fa[o + 3] = b.st === 'run' ? .6 : b.fold;
      pa[o] = leg; pa[o + 1] = neck; pa[o + 2] = S.span / 2 / S.len; pa[o + 3] = flying ? Math.min(1, b.legs) : 0;
      // the shadow: under a creature on or near the ground, fading with height
      if (sa && scale > 0 && b.st !== 'swim' && b.st !== 'paddle' && b.st !== 'perch') { const g = flying ? gz(b) : b.p[2], h = b.p[2] - g, k = 1 - clamp(h / 6, 0, 1);
        if (k > .02) { const w = Math.max(S.span * .55, S.len * .7) * (flying ? 1 : .75) * (f.sp === 'marmot' ? 1 - b.hide : 1), l = S.len * .8; QT.setFromAxisAngle(SC.set(0, 1, 0), yaw); V.set(b.p[0], g + .04, -b.p[1]); SC.set(w, 1, l); M4.compose(V, QT, SC); SH.setMatrixAt(ns, M4); sa[ns] = k; ns++; } } }
    IM.instanceMatrix.needsUpdate = true; aF.needsUpdate = true; aP.needsUpdate = true;
    if (SH) { SH.count = ns; SH.instanceMatrix.needsUpdate = true; sA.needsUpdate = true; } }

  for (const b of all) { if (b.st === 'ground' || b.st === 'sit') b.p[2] = gz(b, true); }
  write();
  return { groups, step, ball, poke, scare: (x, y, why = 'test') => { for (const f of groups) scare(f, x, y, why); },
    count: () => all.length, dispose() { IM.parent && IM.parent.remove(IM); geo.dispose(); mat.dispose(); if (SH) { SH.parent && SH.parent.remove(SH); SH.geometry.dispose(); SH.material.alphaMap.dispose(); SH.material.dispose(); } if (decorDucks) decorDucks.visible = true; } };
}
