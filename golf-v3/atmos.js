// Scout Swing atmosphere (swing-atmosphere, 2026-11-13): the air and the life of each course. Presentation only: the sim, the solver and the
// server replay never read this file, and nothing here changes what the ball does.
//   - tufts: grass, fescue, marram and heather tufts round the camera on the rough, the fescue, the fringe and out of bounds (one draw call,
//     made per 4 m cell from a seed, so the same cell always has the same tufts). They bend with the wind and with the gusts.
//   - gusts: one gust field (GLSL and the same sums in JS), used by the terrain, the tufts, the trees and the sound. A gust is a band that
//     crosses the hole down the wind at about the wind's speed.
//   - cards: one instanced draw call of soft cards: ground mist in the hollows, sea spray along the shore, cloud in the valley below the high
//     tees, sun shafts through the pines, autumn leaves that fall and blow, the lighthouse's turning beam and a waterfall sheet.
// No card covers the ball, the flag, the aim line or the putt line: each card fades near the lines from the camera to the ball and to the
// flag, and near the aim and putt lines (the vertex shader reads window.V3 each frame, through uniforms). No tuft grows near them either.
// Every effect has a switch in quality.js (tufts, tuftR, gusts, cards, leaves, beam, waterfall). The hole's build (world.js holeSteps)
// calls atmosSteps on the stand-in world, so the hole on screen does not change until the swap.
import * as THREE from 'three';
import { Q } from './quality.js';
import { TIMES, WEATHERS } from './presets.js';
import { THEMES, themeKey } from './decor.js';

// ---------- the gust field (course x, y; d = the wind's direction in course axes, w = uWind 0..1.4) ----------
export const GUST_GLSL = `float mmGust(vec2 p, float t, vec2 d, float w){ float a = dot(p, d), b = dot(p, vec2(-d.y, d.x));
  float ph = a * .06 - t * (.35 + .45 * w) + 1.3 * sin(b * .021 + t * .05) + .7 * sin(b * .047 - a * .011);
  float g = pow(.5 + .5 * sin(ph), 4.); return g * (.45 + .55 * (.5 + .5 * sin(b * .013 + a * .004 - t * .03))); }
`;
export function gustAt(x, y, t, dx, dy, w) { const a = x * dx + y * dy, b = -x * dy + y * dx;
  const ph = a * .06 - t * (.35 + .45 * w) + 1.3 * Math.sin(b * .021 + t * .05) + .7 * Math.sin(b * .047 - a * .011);
  return Math.pow(.5 + .5 * Math.sin(ph), 4) * (.45 + .55 * (.5 + .5 * Math.sin(b * .013 + a * .004 - t * .03))); }
const NOISE = `float aH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float aN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(aH(i), aH(i + vec2(1., 0.)), f.x), mix(aH(i + vec2(0., 1.)), aH(i + 1.), f.x), f.y); }
float segD(vec3 p, vec3 a, vec3 b){ vec3 ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0., 1.); return length(p - a - ab * t); }
`;
const courseOf = H => (H && H.spec && H.spec.course) || 'scout';
const isSea = (H, L) => (courseOf(H) === 'saltmarsh' || !!L.poly) && typeof L.level === 'number' && L.level <= -1;   // v11: and the Pacific at Pebble Beach (a polygon sea)   // the sea and the estuary (sm1v2 ... sm9v2)
export { isSea };

// what each surface grows: [height lo, hi (m), width scale, tufts per 4 x 4 m cell]
const KINDS = { rough: [.14, .3, 1, 9], fescue: [.3, .55, 1, 10], marram: [.55, .95, .62, 8], fringe: [.035, .065, .8, 4], ob: [.16, .32, 1, 6], heather: [.15, .27, 1.7, 11], pasture: [.1, .22, 1, 9] };
function tuftGeo() { const pos = [], col = [], nor = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * .6, rr = r() * .1, lean = .12 + r() * .32, h = .55 + r() * .45, w = .02 + r() * .016;
    const bx = Math.cos(a) * rr, bz = Math.sin(a) * rr, tx = bx + Math.cos(a) * lean * h, tz = bz + Math.sin(a) * lean * h, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, h, tz, bx + px, 0, bz + pz, bx - px, 0, bz - pz, tx, h, tz); col.push(.6, .6, .6, .6, .6, .6, 1.15, 1.15, 1.15, .6, .6, .6, .6, .6, .6, 1.15, 1.15, 1.15);
    for (let k = 0; k < 6; k++) nor.push(Math.cos(a) * .3, .95, Math.sin(a) * .3); }   // both windings, one normal up: a blade is lit the same from either side
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; }

// the per-frame state the shaders protect: the ball, the flag, the aim target, and the putt (window.V3, the game's state)
function playState(H, out) { const g = typeof window !== 'undefined' && window.V3, cup = H.cup, cz = H.h(cup[0], cup[1]);
  out.cup.set(cup[0], cz, -cup[1]);
  const b = g && g.ball && g.ball.visible ? g.ball.position : null, sb = g && g.st && g.st.ball;
  if (b) out.ball.copy(b); else if (sb) out.ball.set(sb[0], H.h(sb[0], sb[1]), -sb[1]); else out.ball.copy(out.cup);
  const T = g && g.tgt && g.mode === 'aim' ? g.tgt : cup; out.tgt.set(T[0], H.h(T[0], T[1]), -T[1]); return out; }

export function* atmosSteps(world, H, G, GR) {
  const U = world.U, TK = themeKey(H), TH = THEMES[TK], course = courseOf(H), TM = TIMES[world.sky.time] || TIMES.midday, WE = WEATHERS[world.sky.weather] || WEATHERS.clear;
  const LK = world.look || {}, [X0, X1, Y0, Y1] = H.bounds, A = { sound: { sea: [], falls: null, kind: TK } }, desat = world.desat;
  if (!U.uGust) U.uGust = { value: 1 };
  U.uGust.value = Q.gusts ? (WE.gust == null ? 1 : WE.gust) : 0;
  const P = { ball: new THREE.Vector3(), cup: new THREE.Vector3(), tgt: new THREE.Vector3() }, PU = { uBall: { value: P.ball }, uCup: { value: P.cup }, uTgt: { value: P.tgt } };
  let s0 = (H.spec.seed || 1) * 9301 + 77; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
  const wet = (x, y) => !!(world.wetAt && world.wetAt(x, y));
  const seaL = H.spec.layers.map((L, k) => L.s === 'water' && isSea(H, L) ? k : -1).filter(k => k >= 0);
  // ---------- tufts ----------
  const NT = Q.tufts | 0; let tufts = null;
  if (NT > 0) {
    const geo = tuftGeo(), born = new THREE.InstancedBufferAttribute(new Float32Array(NT), 1); geo.setAttribute('aBorn', born);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), TU = { uR: { value: Q.tuftR } };
    mat.customProgramCacheKey = () => 'swing-tufts';
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, PU, TU);
      sh.vertexShader = 'uniform float uTime, uWind, uGust, uR; uniform vec2 uWDir; uniform vec3 uBall, uCup, uTgt; attribute float aBorn;\n' + GUST_GLSL + NOISE + sh.vertexShader
        .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
  vec3 ip = instanceMatrix[3].xyz; float th = length(instanceMatrix[1].xyz); vec2 p = vec2(ip.x, -ip.z);
  float dc = length(ip.xz - cameraPosition.xz), fade = (1. - smoothstep(uR * .7, uR, dc)) * smoothstep(aBorn, aBorn + .7, uTime);
  float pr = .7 + th * 2.2;   // keep clear of the ball, the cup, the aim line and the line from the camera to the ball
  fade *= smoothstep(pr * .7, pr, length(ip - uBall)) * smoothstep(1.3, 2.1, length(ip - uCup)) * smoothstep(.45, .9, segD(ip, uBall, uTgt) - th * .5);
  fade *= smoothstep(.5, 1.1, segD(ip, uBall, vec3(cameraPosition.x, uBall.y, cameraPosition.z)) - th);
  mvPosition = instanceMatrix * vec4(transformed * fade, 1.);
  vec2 wd = vec2(uWDir.x, -uWDir.y); float gs = mmGust(p, uTime, wd, uWind) * uGust, ph = ip.x * .37 + ip.z * .29;
  float bend = position.y * position.y * th * (.1 + .12 * uWind + .55 * gs) * (.62 + .38 * sin(uTime * (1.9 + uWind * 1.5) + ph)) * fade;
  mvPosition.x += uWDir.x * bend; mvPosition.z += uWDir.y * bend; mvPosition.y -= bend * .25;
  #endif
  mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`); };
    const IM = new THREE.InstancedMesh(geo, mat, NT); IM.frustumCulled = false; IM.count = 0; IM.name = 'tufts'; IM.setColorAt(0, new THREE.Color()); G.add(IM);
    const CS = 4, cells = new Map(), sAt = GR.sAt, COL = GR.COL, c0 = new THREE.Color(), c1 = new THREE.Color();
    const heath = TK === 'heath', salt = TK === 'saltmarsh', alp = TK === 'alpine';
    const HEATHER = ['#6E4A66', '#7E5476', '#5E4A4E', '#8A6080'].map(c => desat(c)), MARRAM = ['#8E9C74', '#9DA884', '#A8AE88'].map(c => desat(c));
    const kindAt = (s, x, y) => s === 'rough' ? (heath ? 'heather' : alp ? 'pasture' : 'rough') : s === 'fescue' ? (salt && rnd() < .55 ? 'marram' : 'fescue') : s === 'fringe' ? 'fringe' : s === 'ob' ? (heath ? 'heather' : salt && rnd() < .4 ? 'marram' : 'ob') : null;
    const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    function cell(ix, iy) { const key = ix * 100003 + iy; let c = cells.get(key); if (c) return c; let s = ((ix * 73856093) ^ (iy * 19349663) ^ ((H.spec.seed || 1) * 83492791)) >>> 0 || 1;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [];
      for (let k = 0; k < 12; k++) { const x = (ix + r()) * CS, y = (iy + r()) * CS, u = r(), v = r(), w = r(); if (x < X0 - 28 || x > X1 + 28 || y < Y0 - 28 || y > Y1 + 28) continue;
        const sf = sAt(x, y), kd = sf === 'rough' ? (heath ? 'heather' : alp ? 'pasture' : 'rough') : sf === 'fescue' ? (salt && u < .55 ? 'marram' : 'fescue') : sf === 'fringe' ? 'fringe' : sf === 'ob' ? (heath ? 'heather' : salt && u < .4 ? 'marram' : 'ob') : null;
        if (!kd || k >= KINDS[kd][3] || wet(x, y)) continue; const K = KINDS[kd], h = K[0] + (K[1] - K[0]) * v;
        const P0 = kd === 'heather' ? HEATHER : kd === 'marram' ? MARRAM : kd === 'fringe' ? COL.fringe : kd === 'fescue' ? COL.fescue : COL.rough;
        c0.copy(P0[Math.floor(w * P0.length) % P0.length]).lerp(P0[(Math.floor(w * P0.length) + 1) % P0.length], u);
        if (kd === 'rough' || kd === 'ob' || kd === 'pasture') c0.multiplyScalar(.82 + .2 * v); if (kd === 'fescue') c0.lerp(c1.set('#D2C48A'), .25 * w);
        L.push([x, H.h(x, y) - .02, y, h, K[2], u * 6.283, c0.r, c0.g, c0.b]); }
      c = { L, born: -1 }; if (cells.size > 4000) cells.clear(); cells.set(key, c); return c; }
    const order = []; { const R = Math.ceil(Q.tuftR / CS) + 1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) * CS <= Q.tuftR + CS) order.push([i, j, Math.hypot(i, j)]); order.sort((a, b) => a[2] - b[2]); }
    let lastKey = null;
    tufts = { IM, place(cam, t) {
      const gx = cam.position.x, gy = -cam.position.z, gz = H.h(gx, gy); if (cam.position.y - gz > 14) { IM.count = 0; lastKey = null; return; }   // high up (the flight, the map): none
      const cx = Math.floor(gx / CS), cy = Math.floor(gy / CS), key = cx + ',' + cy; if (key === lastKey) return; lastKey = key;
      let n = 0, made = 0; const MAX_NEW = Q.tier === 'phone' ? 10 : 30;   // new cells per call: each tuft reads H.h once (about 12 us on a desktop)
      for (const [i, j] of order) { const k = (cx + i) * 100003 + (cy + j), had = cells.has(k); if (!had && made >= MAX_NEW) continue; if (!had) made++; const c = cell(cx + i, cy + j); if (c.born < 0) c.born = t;
        for (const q of c.L) { if (n >= NT) break; M.compose(V.set(q[0], q[1], -q[2]), Qn.setFromAxisAngle(UP, q[5]), SC.set(q[4], q[3], q[4])); IM.setMatrixAt(n, M); IM.setColorAt(n, c0.setRGB(q[6], q[7], q[8])); born.array[n] = c.born; n++; }
        if (n >= NT) break; }
      if (made >= MAX_NEW) lastKey = null;   // more cells to make: go on at the next call
      IM.count = n; IM.instanceMatrix.needsUpdate = true; if (IM.instanceColor) IM.instanceColor.needsUpdate = true; born.needsUpdate = true; } };
  }
  yield;
  // ---------- cards ----------
  const CK = Q.cards, cards = [];   // [kind, x, y, z, w, h, phase, r, g, b, a, (axis x, y, z)]
  const card = (k, x, y, z, w, h, col, a, ax) => { const c = new THREE.Color(col); cards.push([k, x, y, z, w, h, rnd() * 6.283, c.r, c.g, c.b, a, ax || null]); };
  const mist = Math.min(1, Math.max(TM.mist || 0, LK.mist || 0) + (WE.mistAdd || 0));
  const haze = desat(LK.haze || '#E8EEF0').lerp(new THREE.Color('#FFFFFF'), .35);
  // ground mist in the hollows (points lower than the land round them), more at dawn; Longwater: mist on the lake
  if (mist > .05 && CK > 0) { const want = Math.round((TK === 'heath' ? 26 : 16) * CK * mist + .49), pts = [];
    if (!LK.mistW) for (let y = Y0 - 60; y <= Y1 + 60; y += 14) { for (let x = X0 - 60; x <= X1 + 60; x += 14) { const z = H.hExact(x, y); let m = 0; for (let a = 0; a < 6; a++) m += H.hExact(x + Math.cos(a) * 26, y + Math.sin(a) * 26); m /= 6;
      if (m - z > 1.2 && !wet(x, y)) pts.push([x, y, z, m - z]); } yield; }   // a row at a time: the whole scan is 25 to 60 ms on a desktop (H.hExact about 7 us)
    if (H.wMesh && H.wMesh.deep.length) for (const d of H.wMesh.deep) if (rnd() < .08) pts.push([d[0], d[1], d[2], 2.5]);
    pts.sort((a, b) => b[3] - a[3]); for (let i = 0; i < pts.length && i < want; i++) { const p = pts[Math.floor(Math.pow(rnd(), 1.6) * Math.min(pts.length, want * 3))];
      card(0, p[0], p[1], p[2] - .4, 18 + rnd() * 16, 1.6 + Math.min(3, p[3]) * .5, haze.getStyle(), (.2 + .2 * mist) * (.7 + rnd() * .3)); } }
  // Heron Pines: low morning mist lying among the pines either side of the hole (at the trunks of trees 25 to 90 m off the line of play)
  if (TK === 'heath' && mist > .05 && CK > 0 && H.trees.length) { const n = Math.round(14 * CK * mist + .49), line = [H.tee].concat(H.spec.fair && H.spec.fair[0] ? H.spec.fair[0].pts : [], [H.cup]);
    const dl = (x, y) => { let m = 1e9; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return m; };
    const T = H.trees.filter(t => { const d = dl(t[0], t[1]); return d > 25 && d < 90; });
    for (let i = 0; i < n && T.length; i++) { const t = T[Math.floor(rnd() * T.length)]; card(0, t[0], t[1], H.h(t[0], t[1]) - .3, 22 + rnd() * 18, 2.6 + rnd() * 1.6, haze.getStyle(), (.18 + .16 * mist) * (.7 + rnd() * .3)); } }
  yield;
  // the sea: spray haze where the waves break (the rim of the sea in bounds, and the far beach past the bounds)
  if (seaL.length || TH.back === 'sea') { const rim = H.wMesh ? H.wMesh.rim : [], sp = [];
    for (let i = 0; i < rim.length; i += 3) { const r = rim[i]; for (const k of seaL) if (H.wE(k, r[0], r[1]) < 1.6) { sp.push(r); break; } }
    for (let i = 0; i < sp.length; i += 7) A.sound.sea.push([sp[i][0], sp[i][1]]);
    const n = Math.round(14 * CK); for (let i = 0; i < n && sp.length; i++) { const r = sp[Math.floor(rnd() * sp.length)]; card(1, r[0], r[1], r[2] - .3, 16 + rnd() * 16, 4 + rnd() * 5, '#EEF4F6', .12 + rnd() * .08); }
    const CL = world.cliff; if (CL && TH.back === 'sea') { const s = Math.sin(CL.ang), c = Math.cos(CL.ang), d = CL.D0 + 26;
      for (let k = -8; k <= 8; k++) { const x = CL.cx + s * d + c * k * 40, y = CL.cy + c * d - s * k * 40; A.sound.sea.push([x, y]); if (rnd() < .75 * CK) card(1, x + (rnd() - .5) * 20, y + (rnd() - .5) * 10, -6, 30 + rnd() * 30, 6 + rnd() * 7, '#EEF4F6', .13 + rnd() * .07); } } }
  // Arvenwald: cloud in the valley below the high tees, and white water and spray where a burn falls steeply
  if (TK === 'alpine' && CK > 0) { const tz = H.h(H.tee[0], H.tee[1]), cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, n = Math.round(16 * CK); let tries = 0;
    for (let i = 0; i < n && tries < 400; tries++) { const a = rnd() * 6.283, r = 160 + rnd() * 560, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, g = H.hExact(x, y);
      if (g > tz - 40 || (x > X0 - 40 && x < X1 + 40 && y > Y0 - 40 && y < Y1 + 40)) continue; card(2, x, y, Math.min(tz - 22, g + 14 + rnd() * 16), 70 + rnd() * 70, 26 + rnd() * 18, '#F4F7FA', .5 + rnd() * .25); i++; } }
  if (Q.waterfall) for (const L of H.spec.layers) if (L.s === 'water' && L.pts && L.level === 'bed') for (let i = 1; i < L.pts.length; i++) { const a = L.pts[i - 1], b = L.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    for (let t = 0; t < l - 6; t += 2) { const x = a[0] + ux * t, y = a[1] + uy * t, z0 = H.hExact(x, y), z1 = H.hExact(x + ux * 6, y + uy * 6), fall = Math.abs(z0 - z1);
      if (fall < 3.5) continue; const hi = z0 > z1 ? [x, y, z0] : [x + ux * 6, y + uy * 6, z1], lo = z0 > z1 ? [x + ux * 6, y + uy * 6, z1] : [x, y, z0];
      card(7, (hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, lo[2], L.w * .8, fall + .6, '#EAF4F8', .9, [ux * Math.sign(z0 - z1), uy * Math.sign(z0 - z1), 0]);
      if (CK > 0) for (let k = 0; k < 3; k++) card(1, lo[0] + (rnd() - .5) * 4, lo[1] + (rnd() - .5) * 4, lo[2] - .3, 8 + rnd() * 6, 3 + rnd() * 3, '#F2F7F9', .3);
      A.sound.falls = [lo[0], lo[1]]; t += 8; } }
  yield;
  // Heron Pines: sun shafts through the pines (from the crowns of trees beside the play, down along the sun to the ground)
  if (TK === 'heath' && CK > 0 && world.sunDir) { const line = [H.tee].concat(H.spec.fair && H.spec.fair[0] ? H.spec.fair[0].pts : [], [H.cup]), L = [];
    const dl = (x, y) => { let m = 1e9; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return m; };
    for (const t of H.trees) { const d = dl(t[0], t[1]); if (d > 14 && d < 70 && rnd() < .5) L.push(t); }
    const n = Math.round(12 * CK); for (let i = 0; i < n && L.length; i++) { const t = L.splice(Math.floor(rnd() * L.length), 1)[0], g = H.h(t[0], t[1]), top = g + t[3] * (.55 + rnd() * .3);
      // world axis down the light: -sunDir (world y up); the card runs from the crown to the ground
      card(3, t[0] + (rnd() - .5) * t[2], t[1] + (rnd() - .5) * t[2], top, 1.4 + rnd() * 2.4, top - g, '#FFE6B0', .1 + rnd() * .06, null); } }   // the shader runs it down the live sun (uSun)
  // the lighthouse: its beam turns (strong at dusk, a faint glint by day) and its lamp flashes as the beam passes the camera
  if (Q.beam && world.decor && world.decor.markKind === 'lighthouse' && world.decor.mark) { const [lx, ly] = world.decor.mark, lz = H.hExact(lx, ly) - .3 + 20.4, k = Math.max(TM.beam || 0, WE.cover > .8 ? .3 : 0);
    card(5, lx, ly, lz, 9, 260, '#FFF4D2', k, null); card(5, lx, ly, lz, 9, 260, '#FFF4D2', k, null); cards[cards.length - 1][6] = cards[cards.length - 2][6] + Math.PI; card(6, lx, ly, lz, 3.2, 3.2, '#FFF2C8', .25 + k * .6, null); cards[cards.length - 1][6] = cards[cards.length - 2][6]; }
  // Longwater: autumn leaves (the last cards; step() moves them). swing-leaves (Nelson, 2026-11-13: "only under trees"): they come only from
  // the broadleaf and birch trees of the hole (species t[4] 1 and 2; the pines keep theirs), fall under the crown, drift a few metres downwind
  // and settle and fade near their tree. None over open fairway or green away from the trees
  const DT = H.trees.filter(t => (t[4] || 0) !== 0);
  const NL = course === 'scout' && TH.leaf && DT.length ? Math.round(Q.leaves) : 0, L0 = cards.length, leafC = (TH.leaf || ['#C9893A']).filter(c => !/^#[3-5]/.test(c));
  for (let i = 0; i < NL; i++) card(4, 0, 0, -1e4, .1 + rnd() * .05, .07 + rnd() * .04, desat(leafC[i % leafC.length]).multiplyScalar(.85 + rnd() * .3).getStyle(), 1, null);
  let cardsMesh = null, leaves = null;
  if (cards.length) {
    const N = cards.length, g = new THREE.PlaneGeometry(1, 1); g.translate(.5, .5, 0);   // uv = position: 0..1
    const aP = new Float32Array(N * 4), aC = new Float32Array(N * 4), aX = new Float32Array(N * 3);
    const M = new THREE.Matrix4(), V = new THREE.Vector3(), Qn = new THREE.Quaternion(), SC = new THREE.Vector3(1, 1, 1);
    const IM = new THREE.InstancedMesh(g, null, N); IM.frustumCulled = false; IM.name = 'atmos-cards'; IM.renderOrder = 3; IM.userData.wetOk = true;   // air over the water: the spray, the lake mist, the waterfall (surface.test.mjs)
    cards.forEach((c, i) => { M.compose(V.set(c[1], c[3], -c[2]), Qn.identity(), SC.set(1, 1, 1)); IM.setMatrixAt(i, M); aP.set([c[0], c[4], c[5], c[6]], i * 4); aC.set([c[7], c[8], c[9], c[10]], i * 4); const X = c[11]; if (X) aX.set(c[0] === 3 ? [X[0], X[1], X[2]] : [X[0], 0, -X[1]], i * 3); });   // a shaft's axis is in world axes; a waterfall's flow in course axes
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 4)); g.setAttribute('aX', new THREE.InstancedBufferAttribute(aX, 3));
    const F = THREE.UniformsLib.fog, CU = Object.assign({ fogColor: { value: F.fogColor.value.clone() }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogDensity: { value: 0 } }, PU, { uTime: U.uTime, uWind: U.uWind, uWDir: U.uWDir, uSun: { value: world.sunDir || new THREE.Vector3(.4, .8, .3) } });
    IM.material = new THREE.ShaderMaterial({ uniforms: CU, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uTime, uWind; uniform vec2 uWDir; uniform vec3 uBall, uCup, uTgt, uSun; attribute vec4 aP, aC; attribute vec3 aX;
varying vec2 vUv; varying vec4 vC; varying float vK, vA, vPh, vD, vF;
${NOISE}
void main(){ float k = aP.x, w = aP.y, h = aP.z; vec3 c = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, wp; vUv = position.xy; vK = k; vC = aC; vPh = aP.w; vF = 0.;
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 ctr = c; float rad = max(w, h) * .5;
  if (k < 1.5) {   // mist, spray: upright, turned to the camera, standing on the ground, drifting a little down the wind
    vec3 tc = cameraPosition - c; tc.y = 0.; tc = normalize(tc + vec3(1e-4, 0., 0.)); vec3 sd = vec3(tc.z, 0., -tc.x);
    c.xz += uWDir * sin(uTime * .045 + aP.w) * w * .12; wp = c + sd * (position.x - .5) * w + vec3(0., position.y * h, 0.); ctr = c + vec3(0., h * .45, 0.); rad = w * .5; }
  else if (k < 2.5 || k > 5.5 && k < 6.5) { wp = c + (R * (position.x - .5) * w + Up * (position.y - .5) * h);   // cloud, the lamp's flash: face the camera
    if (k > 5.5) { float a = uTime * .63 + aP.w; vF = pow(max(dot(vec3(cos(a), 0., sin(a)), normalize(cameraPosition - c)), 0.), 24.); } }
  else if (k < 3.5 || (k > 4.5 && k < 5.5)) {   // a sun shaft or the beam: a strip along its axis, turned round it to the camera
    vec3 sn = normalize(uSun), ax = k < 3.5 ? -sn * (h / max(.25, sn.y)) : aX; if (k > 4.5) { float a = uTime * .63 + aP.w; ax = vec3(cos(a), -.025, sin(a)) * h; vF = pow(max(dot(normalize(ax), normalize(cameraPosition - c)), 0.), 24.); }
    vec3 sd = normalize(cross(ax, cameraPosition - c)); float ww = k > 4.5 ? w * (.12 + .88 * position.y) * (1. + position.y * 6.) : w;
    wp = c + ax * position.y + sd * (position.x - .5) * ww; ctr = c + ax * .5; rad = max(w * 1.5, 4.); }
  else if (k < 4.5) { wp = (modelMatrix * instanceMatrix * vec4(position.x - .5, position.y - .5, 0., 1.)).xyz; rad = .3; }   // a leaf: its own turn and size (the matrix)
  else { vec3 ax = normalize(vec3(aX.x, 0., aX.z) + vec3(1e-4, 0., 0.)), sd = vec3(-ax.z, 0., ax.x); wp = c + sd * (position.x - .5) * w + vec3(0., position.y * h, 0.) + ax * .4; ctr = c + vec3(0., h * .5, 0.); rad = .5; }   // a waterfall sheet
  // never over the ball, the flag, the aim line or the putt line
  float a = 1.;
  if (k < 3.5 || (k > 4.5 && k < 5.5)) { float r = rad;
    a *= smoothstep(r * .4, r * 1.1 + 1., segD(ctr, cameraPosition, uBall)) * smoothstep(r * .4, r * 1.1 + 1., segD(ctr, cameraPosition, uCup + vec3(0., 1.2, 0.)));
    a *= smoothstep(r * .3, r * .9 + 1., segD(ctr, uBall, uTgt)) * smoothstep(r * .3, r * .9 + 1., segD(ctr, uBall, uCup));
    a *= smoothstep(r * .5, r * 1.5 + 5., length(ctr - cameraPosition)); }
  else if (k < 4.5) a *= smoothstep(.6, 1.6, length(c - uBall)) * smoothstep(.8, 2., length(c - cameraPosition));
  vA = a; vec4 mv = viewMatrix * vec4(wp, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uSun, fogColor; uniform float fogNear, fogFar; varying vec2 vUv; varying vec4 vC; varying float vK, vA, vPh, vD, vF;
${NOISE}
void main(){ float k = vK, a = vC.a * vA, add = 0.; vec3 col = vC.rgb; vec2 u = vUv;
  if (k < 2.5) { vec2 q = (u - .5) * 2.; float e = k < 1.5 ? length(vec2(q.x, (u.y - .42) * 2.3)) : length(q);
    float n = aN(u * vec2(3.2, 2.2) + vec2(uTime * .025 + vPh, vPh)) * .6 + aN(u * vec2(7., 5.) - vec2(uTime * .04, 0.) + vPh * 3.) * .4;
    a *= (1. - smoothstep(.25, 1., e + (n - .5) * .55)) * (k < 1.5 ? smoothstep(0., .22, u.y) : 1.);
    if (k > .5 && k < 1.5) a *= .7 + .3 * sin(uTime * .9 + vPh * 2.);   // spray swells with the waves
    col = mix(col, col * vec3(1.04, 1.02, .98) + .04, smoothstep(.3, 1., u.y)); }
  else if (k < 3.5) { float n = aN(vec2(u.x * 3. + vPh, u.y * 1.2 - uTime * .04)); a *= pow(1. - abs(u.x - .5) * 2., 1.6) * smoothstep(0., .25, u.y) * (1. - smoothstep(.55, 1., u.y)) * (.45 + .55 * n); add = 1.; }
  else if (k < 4.5) { vec2 q = (u - .5) * vec2(2., 2.4); float e = length(q) + q.y * q.y * .2; if (e > .95) discard; col *= .82 + .3 * u.x; }
  else if (k < 5.5) { a *= pow(1. - abs(u.x - .5) * 2., 1.6) * pow(1. - u.y, .9) * smoothstep(0., .03, u.y) * (.7 + .3 * aN(vec2(u.y * 9. - uTime * .3, vPh))); add = 1.; }
  else if (k < 6.5) { float e = length(u - .5) * 2.; a *= (1. - smoothstep(0., 1., e)) * (.35 + 2.5 * vF); add = 1.; }
  else { float s = aN(vec2(u.x * 22., u.y * 2.5 + uTime * 2.6)) * .55 + aN(vec2(u.x * 9., u.y * 1.2 + uTime * 1.7)) * .45;
    a *= (.45 + .55 * s) * smoothstep(0., .12, u.x) * (1. - smoothstep(.88, 1., u.x)) * smoothstep(0., .04, u.y); col = mix(vec3(.72, .84, .9), col, s); }
  float f = clamp(smoothstep(fogNear, fogFar, vD) * .92, 0., 1.);
  if (add > .5) { col *= 1. - f; gl_FragColor = vec4(col * a, 0.); }
  else { col = mix(col, fogColor, f * .7); a *= 1. - f * .5; gl_FragColor = vec4(col * a, a); } }` });
    G.add(IM); cardsMesh = IM;
    if (NL) { const T = DT, lv = []; for (let i = 0; i < NL; i++) lv.push({ i: L0 + i, p: [0, 0, -1e4], v: [0, 0, 0], g: -1e4, st: 0, t: rnd() * 6, life: 0, rot: [rnd() * 6, rnd() * 6, rnd() * 6], sp: [1 + rnd() * 2, 1 + rnd() * 2, 1 + rnd()], sz: cards[L0 + i][4] });
      const E = new THREE.Euler(), nearL = []; let k0 = 0, nearT = -9;
      leaves = { step(dt, t, cam, wind) { const cx = cam.position.x, cy = -cam.position.z, wx = wind[0], wy = wind[1], mps = Math.hypot(wx, wy) || .01, gw = U.uWind.value;
          for (const L of lv) { const near = Math.hypot(L.p[0] - cx, L.p[1] - cy);
            if (L.st === 0 && L.t > 0) { L.t -= dt; continue; }
            if (L.st === 0 || near > 75 || L.life > 14 || (L.tr && Math.hypot(L.p[0] - L.tr[0], L.p[1] - L.tr[1]) > L.tr[2] + 7)) {   // a new leaf, from the crown of a broadleaf or birch near the camera
              if (t - nearT > 1) { nearT = t; nearL.length = 0; for (const c of T) if (Math.hypot(c[0] - cx, c[1] - cy) < 70) nearL.push(c); }
              const tr = nearL.length ? nearL[Math.floor(rnd() * nearL.length)] : null; L.tr = tr;
              if (!tr) { L.st = 0; L.t = 1 + rnd() * 3; L.p[2] = -1e4; M.compose(V.set(0, -1e4, 0), Qn.identity(), SC.set(0, 0, 0)); IM.setMatrixAt(L.i, M); continue; }
              const a = rnd() * 6.283, r = tr[2] * (.4 + rnd() * .6), g0 = H.h(tr[0], tr[1]); L.p = [tr[0] + Math.cos(a) * r, tr[1] + Math.sin(a) * r, g0 + tr[3] * (.45 + rnd() * .4)]; L.g = H.h(L.p[0], L.p[1]); L.st = 1; L.life = 0; L.v = [0, 0, -(.5 + rnd() * .5)]; }
            L.life += dt; const g = gustAt(L.p[0], L.p[1], t, wx / mps, wy / mps, gw) * U.uGust.value, push = (.35 + .3 * gw + 1.3 * g) * .45;   // a short drift: they land under the tree or just downwind of it
            if (L.st === 1) { const fl = Math.sin(t * L.sp[0] * 2.2 + L.rot[0]) * .9; L.v[0] += (wx * push * .28 - L.v[0]) * Math.min(1, dt * 1.6) + fl * dt * 1.2; L.v[1] += (wy * push * .28 - L.v[1]) * Math.min(1, dt * 1.6) - fl * dt * .8;
              L.v[2] += ((-.75 + g * .35) - L.v[2]) * Math.min(1, dt * 2); if (((L.i + k0) & 7) === 0) L.g = H.h(L.p[0], L.p[1]); if (L.p[2] <= L.g + .03) { L.p[2] = L.g + .02; L.st = 2; L.life = Math.max(L.life, 8); } }
            else { const sk = g > .25 ? (g - .25) * .7 : 0; L.v[0] = wx * sk * .25; L.v[1] = wy * sk * .25; L.v[2] = 0; if (sk && ((L.i + k0) & 3) === 0) L.g = H.h(L.p[0], L.p[1]); L.p[2] = L.g + .02 + (sk ? Math.abs(Math.sin(t * 7 + L.rot[1])) * .12 * sk : 0); }
            L.p[0] += L.v[0] * dt; L.p[1] += L.v[1] * dt; if (L.st === 1) L.p[2] += L.v[2] * dt;
            if (L.st === 1 || L.v[0]) { L.rot[0] += dt * L.sp[0] * (1 + g); L.rot[1] += dt * L.sp[1]; L.rot[2] += dt * L.sp[2] * .5; }
            const fade = L.life > 11 ? Math.max(0, 1 - (L.life - 11) / 3) : 1;   // settle, then fade out near the tree
            E.set(L.st === 2 ? -Math.PI / 2 + Math.sin(L.rot[0]) * .2 : L.rot[0], L.rot[1], L.st === 2 ? 0 : L.rot[2]); Qn.setFromEuler(E);
            M.compose(V.set(L.p[0], L.p[2], -L.p[1]), Qn, SC.set(L.sz * 1.6 * fade, L.sz * 1.1 * fade, 1)); IM.setMatrixAt(L.i, M); }
          k0++; IM.instanceMatrix.needsUpdate = true; } }; }
  }
  // ---------- the per-frame step, the sound and the dispose ----------
  let tPlace = -1, gCam = 0;
  A.tufts = tufts; A.cards = cardsMesh; A.counts = { tufts: NT, cards: cards.length - NL, leaves: NL };
  A.step = (dt, t, cam, wind) => { playState(H, P); if (leaves) leaves.step(Math.min(dt, .05), t, cam, wind);
    if (tufts && (t - tPlace > .25 || t < tPlace)) { tPlace = t; tufts.place(cam, t); }
    const mps = Math.hypot(wind[0], wind[1]) || .01, g = gustAt(cam.position.x, -cam.position.z, t, wind[0] / mps, wind[1] / mps, U.uWind.value) * U.uGust.value;
    gCam += (g - gCam) * Math.min(1, dt * 3); if (typeof window !== 'undefined' && window.GolfAudio && window.GolfAudio.gust) window.GolfAudio.gust(gCam); };
  A.dispose = () => { };
  world.atmos = A;
}
