// Scout Swing, the lie at the ball (swing-lie, 2026-11-16; LIES.md). Presentation only: the sim, the solver and the server replay never
// read this file. Two parts, at the place the player looks most:
//   - blades: one instanced draw call of grass blades in a disc round the ball and Scout's feet, by surface (short on the fairway, longer
//     and wilder in the rough, long fescue, sparse wiry tufts on a waste area; none in sand, on a path or on the green). The blades near the
//     ball follow its lie: pressed under a ball sitting up, standing round a ball sitting down, leaning over a buried one.
//   - detail: a block of the terrain shader (world.js terrainMat; LIE_GLSL below, LU its uniforms), only near the ball: blade streaks in
//     the grass, sand grains, bare earth, and the marks of the lie (a divot scar, the crater of a fried egg, the rim round a plugged ball,
//     the shadowed nest of a ball sitting down). No draw call of its own.
// The ball itself sits up, down, in the divot or in its crater (ballDrop, which game.js adds to the ball's height at address).
// Switches (quality.js): lieBlades (blades per tier; 0 = none), lieDetail (the shader block). Lite turns both down.
import * as THREE from 'three';
import { Q } from './quality.js';

// the lie kind codes the shader reads (uLieK.x)
export const KIND = { '': 0, flier: 1, down: 2, divot: 3, buried: 4, egg: 5, plugged: 6, bare: 7 };
// how far the ball's centre sits below (-) or above (+) its resting height on each lie, metres (the ball is 42.7 mm across)
const DROP = { flier: .012, down: -.01, divot: -.012, buried: -.026, egg: -.016, plugged: -.03, bare: 0, '': 0 };
// the kind as drawn: a clean lie in the rough is the ball sitting down in the grass (LIES.md)
export const shown = (surf, kind) => kind || (surf === 'rough' ? 'down' : '');
export const ballDrop = (surf, kind) => DROP[shown(surf, kind)] || 0;
// what each surface grows round the ball: [height lo, hi (m), blade width (m), lean, share of blades kept, colour key]
// (toy scale: a blade is about twice as wide as a real one, so it reads at the address view on a phone)
const GROW = { tee: [.009, .016, .005, .25, 1, 'tee'], fairway: [.01, .018, .005, .25, 1, 'fairway'], semi: [.02, .036, .0058, .35, 1, 'semi'], fringe: [.007, .012, .0048, .2, 1, 'fringe'],
  rough: [.045, .095, .0075, .55, 1, 'rough'], fescue: [.1, .22, .0065, .7, 1, 'fescue'], waste: [.03, .06, .005, .6, .28, 'fescue'], ob: [.05, .1, .0075, .55, 1, 'rough'] };
export const LU = { uLie: { value: new THREE.Vector4(0, 0, 1, 0) }, uLieK: { value: new THREE.Vector4(0, 0, 1, 0) } };
// the terrain shader block (world.js terrainMat, before the colour is written). p: course x, y; fw: metres per pixel; mo, gr, sa, ro: the
// mown, green, sand and rough weights; pathW: the path; c: the colour so far. uLie = (ball x, y, radius, on), uLieK = (kind, aim x, aim y, -)
export const LIE_GLSL = `
  if (uLie.w > 0.) { vec2 q = p - uLie.xy; float d = length(q); if (d < uLie.z) {
    float f = 1. - smoothstep(uLie.z * .5, uLie.z, d), vis = (1. - smoothstep(.003, .012, fw)) * f, k = uLieK.x;
    vec2 ax = normalize(uLieK.yz + vec2(1e-5)), ay = vec2(-ax.y, ax.x); float al = dot(q, ax), ac = dot(q, ay);
    // grass: blade streaks, two layers at their own angles (fine and mown on the fairway and green, longer and wilder in the rough)
    float sg = max(mo, ro) * (1. - sa) * (1. - pathW);
    if (sg + gr > .01 && vis > .01) { vec2 r1 = vec2(dot(p, vec2(.94, .34)), dot(p, vec2(-.34, .94))), r2 = vec2(dot(p, vec2(.5, -.87)), dot(p, vec2(.87, .5)));
      float lr = mix(1., .35, ro), b1 = vn(vec2(r1.x * 110., r1.y * 22. * lr)), b2 = vn(vec2(r2.x * 130., r2.y * 28. * lr));
      float bs = b1 * .55 + b2 * .45; c *= 1. + (bs - .5) * vis * (sg * mix(.42, .6, ro) + gr * .16);
      c *= 1. - vis * sg * .12 * smoothstep(.55, .9, vn(p * 38.)); }
    // sand: grains and a few small stones
    if (sa > .01 && vis > .01) { float g1 = h21(floor(p * 260.)), g2 = h21(floor(p * 90.) + 7.);
      c *= 1. + sa * vis * ((g1 - .5) * .2 + (vn(p * 60.) - .5) * .12); c = mix(c, c * vec3(.62, .58, .52), sa * vis * step(.988, g2)); }
    // bare earth: on a path, and round a ball on bare ground (a hard, dry pan with fine cracks)
    float be = max(pathW, k == 7. ? (1. - smoothstep(.12, .3, d)) * (1. - sa) : 0.);
    if (be > .01) { float cr = 1. - smoothstep(.0, .06, abs(vn(p * 22.) - .5)) * .55; vec3 soil = vec3(.5, .4, .28) * (.82 + .3 * vn(p * 70.)) * cr;
      c = mix(c, mix(c, soil, .55), be * f); c *= 1. + be * vis * (h21(floor(p * 180.)) - .5) * .18; }
    // the marks of the lie, in the frame of the aim (al along it, ac across)
    if (k == 3.) { vec2 e = vec2((al - .045) / .11, ac / .045); float de = length(e), sc = 1. - smoothstep(.85, 1.05, de + (vn(q * 90.) - .5) * .35);   // a divot scar
      vec3 soil = vec3(.36, .27, .17) * (.75 + .45 * vn(q * 120.)); soil = mix(soil, vec3(.7, .62, .45), smoothstep(.55, .78, vn(q * 150.)) * .55);   // dry crumbs and sand in the scar
      c = mix(c, soil, sc); c *= 1. - .35 * (smoothstep(.75, 1., de) * (1. - smoothstep(1., 1.25, de))) * step(0., -ac + .02);
      c *= 1. + .25 * (smoothstep(.8, 1., de) * (1. - smoothstep(1., 1.3, de))) * step(0., ac); }
    if (k == 5.) { float wob = (vn(q * 70.) - .5) * .012, rim = smoothstep(.05, .064, d + wob) * (1. - smoothstep(.07, .1, d + wob)), bowl = 1. - smoothstep(.024, .058, d + wob);   // a fried egg: the crater and its raised rim
      float lit = dot(normalize(q + 1e-5), normalize(vec2(-.6, .8))); c *= 1. - bowl * (.36 - .22 * lit); c *= 1. + rim * (.3 + .18 * lit); c *= 1. + rim * (h21(floor(q * 300.)) - .5) * .2; }
    if (k == 6.) { float gap = 1. - smoothstep(.021, .029, d), rim = smoothstep(.026, .032, d) * (1. - smoothstep(.034, .05, d));   // plugged: a dark gap round the ball, a pushed-up rim
      c *= 1. - gap * .55; c *= 1. + rim * .2; }
    if (k == 2. || k == 4.) { float nest = 1. - smoothstep(.02, k == 4. ? .075 : .055, d); c *= 1. - nest * (k == 4. ? .5 : .38); }   // sitting down, buried: a shadowed nest
    if (k == 1.) { float sh = 1. - smoothstep(.006, .03, length(q - ax * .004)); c *= 1. - sh * .22; } } }   // sitting up: a light, soft shadow
`;
function bladeGeo() { // one blade: a tapered strip in 2 segments, bent forward; x across (width 1), y up (height 1)
  const pos = [-.5, 0, 0, .5, 0, 0, -.34, .5, .06, .34, .5, .06, 0, 1, .2], col = [.72, .72, .72, .78, .78, .78, .98, .98, .98, 1.02, 1.02, 1.02, 1.2, 1.2, 1.2], nor = [];
  for (let i = 0; i < 5; i++) nor.push(0, .97, -.24);   // lit nearly as the ground is, so a blade reads as the turf it grows from
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 2, 1, 1, 2, 3, 2, 4, 3]); return g; }   // both windings, one normal: a blade is lit the same from either side (as the tufts, atmos.js)
export function makeLie() {
  const N = Q.lieBlades | 0, group = new THREE.Group(); group.name = 'lie';
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.customProgramCacheKey = () => 'swing-lie-blades';
  const IM = N > 0 ? new THREE.InstancedMesh(bladeGeo(), mat, N) : null; if (IM) { IM.name = 'lie-blades'; IM.frustumCulled = false; IM.count = 0; IM.setColorAt(0, new THREE.Color()); group.add(IM); }
  const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color();
  let last = '';
  return { group, IM, N,
    // show the lie at ball b = [x, y] (course): H the hole, surf its surface, kind the lie kind (sim.js lieKind), aim: the bearing of the marks
    // (a divot runs toward the hole), degrees; look { sAt, COL } (world.js: the hole's surface cells and ground colours)
    set(H, b, surf, kind, aim, look) {
      const sk = shown(surf, kind), key = [H.id, b[0].toFixed(3), b[1].toFixed(3), sk].join();
      const a = aim * Math.PI / 180; LU.uLie.value.set(b[0], b[1], Q.tier === 'phone' ? 1.4 : 1.8, Q.lieDetail ? 1 : 0); LU.uLieK.value.set(KIND[sk] || 0, Math.sin(a), Math.cos(a), 0);
      if (!IM || key === last) return; last = key;
      const sAt = (look && look.sAt) || ((x, y) => H.surf(x, y)), COL = (look && look.COL) || {}, wetAt = look && look.wetAt, R = Q.tier === 'phone' ? .85 : 1.1;
      let s = ((Math.round(b[0] * 100) * 73856093) ^ (Math.round(b[1] * 100) * 19349663)) >>> 0 || 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      let n = 0;
      const NB = Math.min(48, N >> 3);   // the first blades ring the ball itself, so its lie reads at the address view
      for (let i = 0; i < N * 3 && n < N; i++) { const u = r(), t = r() * 6.2832, rr = i < NB ? .024 + .055 * u : R * Math.pow(u, .7), x = b[0] + Math.cos(t) * rr, y = b[1] + Math.sin(t) * rr;
        const sf = sAt(x, y), G = GROW[sf]; if (!G || r() > G[4] || (wetAt && wetAt(x, y))) continue;   // never in water (the sea past the bounds too)
        const rim = 1 - Math.pow(rr / R, 3);   // shorter toward the rim, so the patch has no edge
        let h = (G[0] + (G[1] - G[0]) * r()) * (.25 + .75 * rim), w = G[2] * (.8 + .4 * r()), lean = G[3] * (.4 + .8 * r()), yaw = r() * 6.2832, z = H.h(x, y) - .002;
        if (rr < .07) { // the blades round the ball follow its lie
          if (sk === 'flier') h = Math.min(h, .008 + rr * .3);                                        // pressed under a ball sitting up
          else if (sk === 'down') h = Math.max(h, .028 + r() * .02);                                   // standing round a ball sitting down
          else if (sk === 'buried') { h = Math.max(h, .05 + r() * .03); lean = .9; yaw = Math.atan2(b[0] - x, b[1] - y) + (r() - .5) * .8; }   // leaning over a buried ball
        }
        if (sk === 'divot') { const al = (x - b[0]) * Math.sin(a) + (y - b[1]) * Math.cos(a), ac = (x - b[0]) * Math.cos(a) - (y - b[1]) * Math.sin(a);
          if (((al - .045) / .12) ** 2 + (ac / .052) ** 2 < 1) continue; }   // the divot scar is bare (the shader's ellipse, a little wider)
        E.set(0, yaw, 0); Qn.setFromEuler(E); const lq = new THREE.Quaternion().setFromAxisAngle(V.set(1, 0, 0), lean); Qn.multiply(lq);
        M.compose(V.set(x, z, -y), Qn, S.set(w, h, w)); IM.setMatrixAt(n, M);
        const P = COL[G[5]] || COL.rough; if (P) C.copy(P[0]).lerp(P[1] || P[0], r()); else C.set('#4E7A36');
        C.multiplyScalar(1.02 + .32 * r()); if (sf === 'waste' || sf === 'fescue') C.lerp(C2.set('#B8A774'), .3 * r()); IM.setColorAt(n++, C); }
      IM.count = n; IM.instanceMatrix.needsUpdate = true; if (IM.instanceColor) IM.instanceColor.needsUpdate = true; },
    // hide everything (the menu, between holes)
    clear() { LU.uLie.value.w = 0; if (IM) IM.count = 0; last = ''; } };
}
