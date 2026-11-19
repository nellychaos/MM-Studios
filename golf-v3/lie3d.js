// Scout Swing, the lie at the ball (swing-lie, 2026-11-16; LIES.md). Presentation only: the sim, the solver and the server replay never
// read this file. The ground at the ball is the terrain itself, with a little more near the ball:
//   - detail: a block of the terrain shader (world.js terrainMat; LIE_GLSL below, LU its uniforms), only near the ball: sand grains, bare
//     earth, and the marks of the lie (a divot scar, the crater of a fried egg, the rim round a plugged ball, the shadowed nest of a ball
//     sitting down). No draw call of its own.
//   - the ball sits up, down, in the divot or in its crater (ballDrop, which game.js adds to the ball's height at address).
// Nelson (2026-11-19): no grass blades round the ball ("a patch of weird spikes"), and no blade streaks in the shader: the grass at the ball
// is the course's own grass. Switch (quality.js): lieDetail (the shader block). Lite turns it off.
import * as THREE from 'three';
import { Q } from './quality.js';

// the lie kind codes the shader reads (uLieK.x)
export const KIND = { '': 0, flier: 1, down: 2, divot: 3, buried: 4, egg: 5, plugged: 6, bare: 7 };
// how far the ball's centre sits below (-) or above (+) its resting height on each lie, metres (the ball is 42.7 mm across)
const DROP = { flier: .012, down: -.01, divot: -.012, buried: -.026, egg: -.016, plugged: -.03, bare: 0, '': 0 };
// the kind as drawn: a clean lie in the rough is the ball sitting down in the grass (LIES.md)
export const shown = (surf, kind) => kind || (surf === 'rough' ? 'down' : '');
export const ballDrop = (surf, kind) => DROP[shown(surf, kind)] || 0;
export const LU = { uLie: { value: new THREE.Vector4(0, 0, 1, 0) }, uLieK: { value: new THREE.Vector4(0, 0, 1, 0) } };
// the terrain shader block (world.js terrainMat, before the colour is written). p: course x, y; fw: metres per pixel; mo, gr, sa, ro: the
// mown, green, sand and rough weights (mo, gr, ro unused here); pathW: the path; c: the colour so far. uLie = (ball x, y, radius, on), uLieK = (kind, aim x, aim y, -)
export const LIE_GLSL = `
  if (uLie.w > 0.) { vec2 q = p - uLie.xy; float d = length(q); if (d < uLie.z) {
    float f = 1. - smoothstep(uLie.z * .5, uLie.z, d), vis = (1. - smoothstep(.003, .012, fw)) * f, k = uLieK.x;
    vec2 ax = normalize(uLieK.yz + vec2(1e-5)), ay = vec2(-ax.y, ax.x); float al = dot(q, ax), ac = dot(q, ay);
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
export function makeLie() {
  return {
    // show the lie at ball b = [x, y] (course): H the hole, surf its surface, kind the lie kind (sim.js lieKind), aim: the bearing of the
    // marks (a divot runs toward the hole), degrees
    set(H, b, surf, kind, aim) { const sk = shown(surf, kind), a = aim * Math.PI / 180;
      LU.uLie.value.set(b[0], b[1], Q.tier === 'phone' ? 1.4 : 1.8, Q.lieDetail ? 1 : 0); LU.uLieK.value.set(KIND[sk] || 0, Math.sin(a), Math.cos(a), 0); },
    // hide the detail (the menu, between holes)
    clear() { LU.uLie.value.w = 0; } };
}
