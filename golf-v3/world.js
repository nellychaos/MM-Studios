// Scout Golf v3 renderer: A2 art at true scale. Sky by the day's preset, layered horizon hills, fog, a two-level terrain mesh
// (2 m in play, 10 m beyond), vertex-coloured grass types, swaying instanced trees with two levels of detail, fescue tufts,
// moving water, a crowd near the green, birds, a mole, and a flag that shows the wind. Presentation only: no game rules here.
import * as THREE from 'three';
import { makeWildlife } from './wildlife.js';   // the birds and small animals (swing-wildlife)
import { TIMES, WEATHERS } from './presets.js';
import { dress, dressSteps, decorTick, THEMES, themeKey, treeKitSteps, treeStyle, village, mergeParts } from './decor.js';
import { Q as QT } from './quality.js';   // the quality tier: every effect reads its switch from it (quality.js; world.Q)
import { atmosSteps, GUST_GLSL, isSea } from './atmos.js';
import { LU as LIE_U, LIE_GLSL } from './lie3d.js';   // swing-lie: the detail at the ball (LIES.md)   // swing-atmosphere: tufts, gusts, mist, spray, cloud, shafts, leaves, the beam, the waterfall
// swing-atmosphere: the colour grade per course, one place (COURSE_LOOK g: saturation, contrast, warmth, and a tint in the shadows). It runs
// last in every built-in material (the colorspace chunk, in display space after the tone map) and in the sky dome and the water; its two
// uniforms are one shared Float32Array each, which three.js keeps by reference when it copies a material's uniforms, so setMood sets the
// grade for every material at once. All zero is no grade (a material made without the uniforms is never graded wrong)
const GRADE = { a: new Float32Array(4), t: new Float32Array(3) };
const GRADE_GLSL = `uniform vec4 uGrade; uniform vec3 uGradeT;
vec3 mmGrade(vec3 c){ float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1. + uGrade.x); c = (c - .5) * (1. + uGrade.y) + .5;
  c += vec3(uGrade.z, uGrade.z * .35, -uGrade.z) * l + uGradeT * (1. - l) * (1. - l); return c; }
`;
if (!THREE.ShaderChunk.common.includes('mmGrade')) { THREE.ShaderChunk.common += '\n#define MM_GRADE\n' + GRADE_GLSL; THREE.ShaderChunk.colorspace_fragment += '\n#ifdef MM_GRADE\ngl_FragColor.rgb = mmGrade(gl_FragColor.rgb);\n#endif';   // the background shaders have no common chunk: no grade there
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u) { u.uGrade = { value: GRADE.a }; u.uGradeT = { value: GRADE.t }; } } }
const GU = { uGrade: { value: GRADE.a }, uGradeT: { value: GRADE.t } };   // for the ShaderMaterials that call mmGrade themselves (the sky dome, the water)
const UPV = new THREE.Vector3(0, 1, 0);
export const W = (x, y, z) => new THREE.Vector3(x, z, -y);
const C = c => new THREE.Color(c), mix = (a, b, t) => C(a).lerp(C(b), t);
const U = { uTime: { value: 0 }, uWind: { value: .3 }, uWDir: { value: new THREE.Vector2(1, 0) }, uRK: { value: 1 }, uGust: { value: 1 }, uSpl: { value: new THREE.Vector4(0, 0, -99, 0) } };   // uSpl: the last splash (x, y, time, size; swing-props water rings)   // uGust: how much the gusts show (atmos.js; WEATHERS gust, quality.js gusts)   // uRK: rough texture contrast per course (v4-art2)
const UF = { uCamP: { value: new THREE.Vector3(0, 1e4, 0) }, uFoc: { value: new THREE.Vector3(0, 1e4, 0) } };   // v3o canopy fade
// sway: tops move with the wind; the phase comes from the instance position, so trees do not move as one
function sway(mat, amt) { mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec2 uWDir; uniform float uGust;\n' + GUST_GLSL + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x * .21 + instanceMatrix[3].z * .17, gs = mmGust(vec2(instanceMatrix[3].x, -instanceMatrix[3].z), uTime, vec2(uWDir.x, -uWDir.y), uWind) * uGust;
  #else
  float ph = 0., gs = 0.;
  #endif
  float k = max(0., position.y + .5) * ${amt.toFixed(3)} * (.35 + uWind + gs * 1.2) * (sin(uTime * (1.3 + uWind) + ph) * .6 + .5);
  transformed.x += uWDir.x * k; transformed.z += uWDir.y * k;`); }; return mat; }

let world_SU = null;
// shader warm-up: the core's MMStudiosInfra.warm (core/mm-studios-infra.js), the same safe poll Swing had here (programs disposed
// mid-poll, a quick hole change, are skipped, not thrown)
const warmUp = (R, scene, cam) => (typeof window !== 'undefined' && window.MMStudiosInfra && R ? window.MMStudiosInfra.warm(R, scene, cam) : Promise.resolve(0));
export function makeWorld(renderer, key, sky) { if (typeof window !== 'undefined') window.__g3R = renderer;
  const S = new THREE.Scene(), T = TIMES[sky.time] || TIMES.midday, WE = WEATHERS[sky.weather] || WEATHERS.clear, wet = WE.wet || 0;
  const desat = c => { const col = C(c); if (WE.desat) { const l = col.r * .3 + col.g * .59 + col.b * .11; col.lerp(new THREE.Color(l, l, l), WE.desat); } if (wet) col.multiplyScalar(1 - .22 * wet); return col; };
  // sky dome (v3l): gradient with horizon glow, procedural cumulus (lit tops, shaded bases, silver lining) and cirrus that
  // drift, a sun disc with halo and faint light shafts, and haze at the horizon. Drawn after the opaque scene with a depth
  // test, so only visible sky pixels pay for the clouds. ?lowfx=1 (or a low-end device) uses a lighter cloud loop.
  U.uCloud = U.uCloud || { value: .3 };
  const SU = { uHor: { value: C(T.sky[0]) }, uMid: { value: C(T.sky[1]) }, uZen: { value: C(T.sky[2]) }, uHaze: { value: C(T.fog) }, uSunC: { value: C(T.sun || '#FFF4DC') }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uCLit: { value: C(T.cloud) }, uCShade: { value: C(T.cloudShade) }, uCover: { value: .3 }, uCirrus: { value: .5 }, uShaft: { value: .5 }, uTime: U.uTime, uGrey: { value: WE.cover * .25 }, ...GU };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: SU,
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `uniform vec3 uHor, uMid, uZen, uHaze, uSunC, uSun, uCLit, uCShade; uniform float uCover, uCirrus, uShaft, uTime, uGrey; varying vec3 vp;
${GRADE_GLSL}float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < ${QT.skyOctaves}; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
void main(){ vec3 d = normalize(vp); float h = d.y, sd = max(dot(d, uSun), 0.);
  vec3 col = mix(uHor, uMid, smoothstep(.0, .22, h)); col = mix(col, uZen, smoothstep(.18, .85, h));
  col += mix(uHor, uSunC, .4) * exp(-max(h, 0.) * 16.) * .22;                                  // horizon glow
  col += uSunC * (pow(sd, 6.) * .12 + pow(sd, 48.) * .35 + pow(sd, 600.) * 1.2);                // halo and bloom
  float den = 0.;
  if (h > .005) { vec2 uv = d.xz / (h + .1) * .9 + uTime * vec2(.006, .003);
    float n = fbm(uv), nl = fbm(uv + uSun.xz * .09), c0 = 1. - uCover;
    den = smoothstep(c0, c0 + .22, n) * smoothstep(.005, .14, h);
    float lit = clamp((n - nl) * 5. + .55, 0., 1.);                                               // lit tops, shaded bases
    vec3 cc = mix(uCShade, uCLit, lit) + uSunC * pow(sd, 5.) * (1. - smoothstep(c0, c0 + .5, n)) * .5;   // silver lining at thin edges
    cc = mix(cc, uHaze, (1. - smoothstep(.02, .3, h)) * .45);
    col = mix(col, cc, den * .96);
    vec2 cu = d.xz / (h + .25) * .5 + uTime * vec2(.012, .002); float ci = fbm(vec2(cu.x * .5, cu.y * 4.) + vn(cu * 2.) * 1.5);
    col = mix(col, vec3(1.), smoothstep(.55, .85, ci) * uCirrus * smoothstep(.12, .4, h) * (1. - den) * .55); }  // cirrus
  col = mix(col, uSunC * 1.4 + .4, smoothstep(.99955, .9998, dot(d, uSun)) * (1. - den * .85));   // sun disc
  vec3 t1 = normalize(cross(uSun, vec3(0., 1., .001))), t2 = cross(uSun, t1); float an = atan(dot(d, t1), dot(d, t2));
  col += uSunC * (sin(an * 13. + uTime * .04) * .5 + .5) * (sin(an * 31. - uTime * .03) * .5 + .5) * pow(sd, 10.) * uShaft * (.3 + den) * .22;   // light shafts
  col = mix(col, uHaze, (1. - smoothstep(-.02, .09, h)) * .55);                                // horizon haze
  col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), uGrey);
  gl_FragColor = vec4(mmGrade(col), 1.); }` }));
  dome.renderOrder = 50; dome.frustumCulled = false; world_SU = SU;
  S.add(dome);
  const fogMul = Math.max(.35, WE.fogMul); S.fog = new THREE.Fog(desat(T.fog), 160 * fogMul, 1100 * fogMul); S.background = C(T.sky[0]);
  const MIDL = sky.time === 'midday' || !sky.time;   // v3m: warm key, cool sky-blue fill from above, warm bounce from the ground
  const HEMI = new THREE.HemisphereLight(MIDL ? C(T.hemiSky).lerp(C('#A9CBEF'), .45) : C(T.hemiSky), MIDL ? C(T.hemiGround).lerp(C('#6B5A34'), .25) : C(T.hemiGround), T.hemi * (MIDL ? .95 : 1.05)); S.add(HEMI);
  const sun = new THREE.DirectionalLight(MIDL ? C(T.sun).lerp(C('#FFE2B0'), .35) : C(T.sun), T.sunInt * WE.sunMul * .9 + .25), el = (MIDL ? 47 : T.sunEl) * Math.PI / 180, az = T.sunAz * Math.PI / 180;
  sun.position.set(Math.sin(az) * Math.cos(el) * 500, Math.sin(el) * 500 + 60, -Math.cos(az) * Math.cos(el) * 500); S.add(sun);
  const sunDir = sun.position.clone().normalize();
  // ?sky=hdri (A/B): stylised CC0 Poly Haven photo sky (kloofendal_48d_partly_cloudy_puresky; ?sky=hdri2 = meadow_2), pre-softened,
  // posterised, pushed to the brief palette and hazed at the horizon (see hdri/README). Replaces the procedural dome; also feeds
  // PMREM image lighting (scene.environment, moderate) and retints the hemisphere fill so the light matches the photo.
  // v3o: sky is chosen per course (theme.sky); ?sky=hdri|hdri2|proc forces one everywhere. Both stay available.
  const SKY = {}; { const force = typeof location !== 'undefined' ? (location.search.match(/[?&]sky=(hdri2?|proc)/) || [])[1] : null, H0 = HEMI.color.clone(), G0 = HEMI.groundColor.clone(), BG = S.background, TX = {};
    SKY.force = force; SKY.use = want => { const q = force || want || 'proc'; if (q === SKY.now) return; SKY.now = q;
      HEMI.color.copy(H0); HEMI.groundColor.copy(G0);
      if (q === 'proc') { dome.visible = true; S.background = BG; S.environment = null; return; }
      const F = q === 'hdri2' ? ['meadow', .632, '#95b7d4', '#8f9a74'] : ['kloofendal', .607, '#a6b4cb', '#8f9a74'];
      dome.visible = false; HEMI.color.lerp(C(F[2]), .5); HEMI.groundColor.lerp(C(F[3]), .3);
      const apply = e => { if (SKY.now !== q) return; S.background = e.tx; S.backgroundRotation.y = Math.atan2(sunDir.z, sunDir.x) - (F[1] - .5) * Math.PI * 2; S.backgroundIntensity = 1;
        S.environment = e.env; S.environmentIntensity = .45; S.environmentRotation.y = S.backgroundRotation.y; };
      if (TX[q]) return apply(TX[q]);
      new THREE.TextureLoader().load(new URL('./hdri/' + F[0] + '.jpg', import.meta.url).href, tx => { tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace;
        const pm = new THREE.PMREMGenerator(renderer); TX[q] = { tx, env: pm.fromEquirectangular(tx).texture }; pm.dispose(); apply(TX[q]); }); };
    if (force) SKY.use(force); }
  // soft shadow map (v3m): one 2048 map on a tight 84 m box that follows the view (tick moves it, snapped to texels so edges
  // do not swim). ?lowfx=1 / low-end devices keep the blob shadows only.
  const LOWS = !QT.shadows;
  if (!LOWS) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; const sc = sun.shadow.camera, E = 42;
    sun.shadow.mapSize.set(2048, 2048); sc.left = -E; sc.right = E; sc.top = E; sc.bottom = -E; sc.near = 10; sc.far = 600; sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; sun.shadow.radius = 3; sc.updateProjectionMatrix(); S.add(sun.target); }
  renderer.toneMappingExposure = T.exposure || 1;
  const world = { sunLight: sun, shadows: !LOWS, sunDir, scene: S, preset: T, weather: WE, holeG: null, U, desat, sky, sway, Q: QT, useSky: w => SKY.use(w), get skyNow() { return SKY.now; } };
  if (typeof window !== "undefined") window.__g3W = world;
  // horizon: three hill bands, each nearer the fog colour
  const far = T.far || ['#7D9AA3', '#6F8C97', '#62808E'];
  far.forEach((col, k) => { const R = 1500 + k * 260, n = 96, pos = [], idx = []; let seed = 11 + k * 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const hs = Array.from({ length: n }, () => 30 + rnd() * 70 + (k === 2 ? 60 : 0));
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, h = (hs[i % n] + hs[(i + 1) % n] + hs[(i + n - 1) % n]) / 3; pos.push(Math.sin(a) * R, -40, Math.cos(a) * R, Math.sin(a) * R, h, Math.cos(a) * R); }
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: desat(col).lerp(C(T.fog), .25 + k * .12), side: THREE.DoubleSide, fog: false })); m.renderOrder = -2 + k * -.1; m.userData.base = col; S.add(m); world['hill' + k] = m; });
  const clouds = new THREE.Group(); S.add(clouds);   // v3l: clouds are drawn in the sky dome
  world.clouds = clouds;
  // stars and lamps at dusk; rain streaks
  if (T.stars) { const p = []; for (let i = 0; i < 600; i++) { const a = i * 2.399, y = .15 + (i * 0.618 % 1) * .85, r = Math.sqrt(1 - y * y); p.push(Math.sin(a) * r * 2400, y * 2400, Math.cos(a) * r * 2400); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); S.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFFFFF', size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 * T.stars }))); }
  if (WE.rain) { const p = []; for (let i = 0; i < 1500; i++) p.push((Math.random() - .5) * 120, Math.random() * 60, (Math.random() - .5) * 120, 0, -1.2, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((v, i) => v), 3));
    const pos = []; for (let i = 0; i < p.length; i += 6) { pos.push(p[i], p[i + 1], p[i + 2], p[i] + .1, p[i + 1] - 1.4, p[i + 2]); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    world.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#C8D6E2', transparent: true, opacity: .45, fog: false })); S.add(world.rain); }
  world.SU = world_SU; SU.uSun.value.copy(sunDir);
  // aerial perspective (v3l): distance fog plus a thin height fog, tinted warmer toward the sun and bluer up high, and a
  // light colour grade. A shader-chunk change (no extra pass), so every fogged material gets it.
  const sv = v => `vec3(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`, scc = C(T.sun || "#FFF4DC"), sc = { x: scc.r, y: scc.g, z: scc.b };
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear; uniform float fogFar;\n#endif\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  { vec3 fd = normalize(vFogW); float wy = cameraPosition.y + vFogW.y;
  #ifdef FOG_EXP2
    float ff = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float ff = smoothstep(fogNear, fogFar, vFogDepth) * .92;
  #endif
    float hf = (1. - exp(-vFogDepth * .0022)) * exp(-max(wy, 0.) * .03) * .38;               // height fog in the low ground
    ff = clamp(ff + hf * (1. - ff), 0., 1.);
    vec3 fc = mix(fogColor, ${sv(sc)} * 1.05, pow(max(dot(fd, ${sv(sunDir)}), 0.), 5.) * .3);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff);
    float l = dot(gl_FragColor.rgb, vec3(.3, .59, .11)); gl_FragColor.rgb = mix(vec3(l), gl_FragColor.rgb, 1.06) * vec3(1.01, 1., .985); }   // grade
#endif`;
  // sunlit motes: pollen and dust drifting round the camera (one draw call)
  { const n = QT.motes, p = new Float32Array(n * 3), ph = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 40 - 20; p[i * 3 + 1] = Math.random() * 10; p[i * 3 + 2] = Math.random() * 40 - 20; ph[i] = Math.random() * 6.28; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aP', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uSun: { value: sunDir } },
      vertexShader: `uniform float uTime; uniform vec3 uC, uSun; attribute float aP; varying float vA;
void main(){ vec3 q = position + vec3(sin(uTime * .3 + aP) * 1.5 + uTime * .4, sin(uTime * .5 + aP * 2.) * .6, cos(uTime * .27 + aP) * 1.5);
  q = mod(q - uC + vec3(20., 0., 20.), vec3(40., 10., 40.)) + uC - vec3(20., 2., 20.); vec4 mv = modelViewMatrix * vec4(q, 1.); float dd = -mv.z;
  vec3 vd = normalize(q - cameraPosition); vA = (.1 + .9 * pow(max(dot(vd, uSun), 0.), 3.)) * smoothstep(2., 5., dd) * (1. - smoothstep(16., 26., dd)) * (.5 + .5 * sin(uTime * 2. + aP * 5.));
  gl_PointSize = 70. / dd; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .96, .82) * vA * .3 * (1. - smoothstep(.15, .5, r)), 1.); }' }));
    m.frustumCulled = false; m.renderOrder = 40; S.add(m); world.motes = m; }
  // vignette: a CSS layer over the canvas (no GPU pass); skipped with ?lowfx=1
  if (QT.vignette && typeof document !== 'undefined' && renderer.domElement.parentElement && !document.getElementById('mmVig')) { const v = document.createElement('div'); v.id = 'mmVig';
    v.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;background:radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0) 60%, rgba(10,25,40,.22) 100%)';
    const cvs = renderer.domElement; cvs.insertAdjacentElement('afterend', v); }
  // sky moods per hole (midday only): clear alpine, hazy summer, dramatic big cumulus
  const MOODS = { alpine: { zen: '#2C6CD2', mid: '#6CA4E8', hor: '#C6E0F4', haze: '#CFE2EE', lit: '#FFFFFF', shade: '#A9BCD2', cover: .4, cirrus: .7, shaft: .35, near: 230, far: 1500, cs: .16 },
    hazy: { zen: '#4A82C8', mid: '#97BBDE', hor: '#E6E2D0', haze: '#E2DFCF', lit: '#FFFBF0', shade: '#C9C2B2', cover: .22, cirrus: 1, shaft: .7, near: 110, far: 850, cs: .1 },
    dramatic: { zen: '#245AB8', mid: '#5A93DC', hor: '#BBD3E8', haze: '#C5D6E2', lit: '#FFFFFF', shade: '#7A8BA2', cover: .55, cirrus: .25, shaft: 1, near: 200, far: 1300, cs: .24 } };
  MOODS.desert = { zen: '#2F6CC4', mid: '#79A9DC', hor: '#F0DCC0', haze: '#E8D2B2', lit: '#FFF8EC', shade: '#C9B49A', cover: .08, cirrus: .9, shaft: .5, near: 240, far: 1600, cs: .06 };
  MOODS.coastal = { zen: '#2462BC', mid: '#6CA2DC', hor: '#C4DCEC', haze: '#C9DAE6', lit: '#FFFFFF', shade: '#94A8BC', cover: .4, cirrus: .5, shaft: .6, near: 260, far: 1700, cs: .2 };
  MOODS.links = { zen: '#3A6EB4', mid: '#86AAD0', hor: '#D6DEE2', haze: '#D2DADC', lit: '#FFFFFF', shade: '#8E9CA8', cover: .55, cirrus: .4, shaft: .8, near: 200, far: 1300, cs: .26 };
  MOODS.mountain = { zen: '#1E5AC6', mid: '#5E9AE6', hor: '#CFE3F2', haze: '#D3E3EE', lit: '#FFFFFF', shade: '#98AECA', cover: .3, cirrus: .8, shaft: .45, near: 280, far: 1900, cs: .2 };   // v6 alpine: crisp, deep blue, a long clear view
  MOODS.heath = { zen: '#3B74C2', mid: '#8AB2DC', hor: '#EADFCB', haze: '#E2D9C6', lit: '#FFF6E6', shade: '#B9AEA2', cover: .3, cirrus: .8, shaft: .7, near: 150, far: 1000, cs: .12 };
  MOODS.pacific = { zen: '#1F64C4', mid: '#62A0E0', hor: '#CFE2EE', haze: '#D2E1EA', lit: '#FFFDF6', shade: '#93A9BE', cover: .2, cirrus: .6, shaft: .5, near: 240, far: 1600, cs: .14 };   // v11 Pebble Beach: bright Monterey sun, a pale marine haze on the horizon
  MOODS.park = { zen: '#2A6AD0', mid: '#7AACE0', hor: '#D8ECDA', haze: '#D4E4D0', lit: '#FFF8E8', shade: '#A8BCAA', cover: .25, cirrus: .6, shaft: .45, near: 200, far: 1400, cs: .14 };   // v10 Augusta: lush Georgia parkland, a soft green horizon
  const HM = { lakeside: 'alpine', gap: 'dramatic', dunes: 'hazy', dogleg: 'hazy', narrows: 'dramatic', ridge: 'alpine', longwater: 'hazy', creek: 'dramatic', home: 'alpine' };
  world.setMood = id => { const MK = HM[id] || (THEMES[id] && THEMES[id].mood) || 'alpine', md = MOODS[MK], mid = sky.time === 'midday' || !sky.time, cv = Math.max(WE.cover || 0, md.cover);
    if (mid) { SU.uZen.value.copy(desat(md.zen)); SU.uMid.value.copy(desat(md.mid)); SU.uHor.value.copy(desat(md.hor)); SU.uHaze.value.copy(desat(md.haze)); SU.uCLit.value.copy(C(md.lit)); SU.uCShade.value.copy(desat(md.shade)); }
    SU.uCover.value = Math.min(.8, cv); SU.uCirrus.value = md.cirrus * (1 - (WE.cover || 0)); SU.uShaft.value = md.shaft; U.uCloud.value = md.cs * (.5 + cv);
    const f = S.fog; if (mid) { f.color.copy(desat(md.haze)); const k = Math.max(.35, WE.fogMul); f.near = md.near * k; f.far = (world.farRing ? Math.max(md.far, 2900) : md.far) * k; f._n = [f.near, f.far]; }
    for (let k = 0; k < 3; k++) { const h = world['hill' + k]; if (h) h.visible = !world.farRing && !(THEMES[id] && (THEMES[id].back === 'cliffs' || THEMES[id].back === 'sea' || THEMES[id].back === 'pacific')); if (h) h.material.color.copy(desat(h.userData.base)).lerp(SU.uHaze.value, .3 + k * .2); }
    { // v4-art2: per-course grade: light colour, fill and exposure (Saltmarsh: cool silver sea light; Heron Pines: warm, soft late-morning gold)
      const LB = world._lb || (world._lb = { sc: sun.color.clone(), si: sun.intensity, hs: HEMI.color.clone(), hg: HEMI.groundColor.clone(), hi: HEMI.intensity, ex: renderer.toneMappingExposure });
      const GR = { links: { sun: '#E8F0FF', sk: .22, si: 1.04, hs: '#B8D0E6', hk: .3, hg: '#6E7458', gk: .25, hi: 1.02, ex: 1.02, vig: 'rgba(18,38,58,.24)' },
        heath: { sun: '#FFD49A', sk: .38, si: .96, hs: '#E2D6BE', hk: .3, hg: '#5E4636', gk: .3, hi: 1.04, ex: .98, vig: 'rgba(48,30,12,.26)' } }[MK];
      sun.color.copy(LB.sc); HEMI.color.copy(LB.hs); HEMI.groundColor.copy(LB.hg); sun.intensity = LB.si; HEMI.intensity = LB.hi; renderer.toneMappingExposure = LB.ex;
      if (GR && mid) { sun.color.lerp(C(GR.sun), GR.sk); sun.intensity = LB.si * GR.si; HEMI.color.lerp(C(GR.hs), GR.hk); HEMI.groundColor.lerp(C(GR.hg), GR.gk); HEMI.intensity = LB.hi * GR.hi; renderer.toneMappingExposure = LB.ex * GR.ex; }
      const vg = typeof document !== 'undefined' && document.getElementById('mmVig'); if (vg) vg.style.background = `radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0) 60%, ${GR ? GR.vig : 'rgba(10,25,40,.22)'} 100%)`; }
    { // swing-art: the course look (COURSE_LOOK): the sun's height, its colour and the fill, the haze and horizon, the fog distance and
      // the shadow's softness and strength. Each call starts from the base light that the grade above restored
      const LK = mid && COURSE_LOOK[courseOf(world.H)];
      if (LK) { const e = LK.el * Math.PI / 180, a0 = Math.atan2(sun.position.x, -sun.position.z); sun.position.set(Math.sin(a0) * Math.cos(e) * 500, Math.sin(e) * 500 + 60, -Math.cos(a0) * Math.cos(e) * 500);
        sunDir.copy(sun.position).normalize(); SU.uSun.value.copy(sunDir);
        { sun.color.lerp(C(LK.sun), LK.sk);   /* on top of the mood grade above (links, heath) or the plain midday (Longwater) */ sun.intensity *= LK.si; HEMI.color.lerp(C(LK.hs), LK.hk); HEMI.groundColor.lerp(C(LK.hg), LK.gk); HEMI.intensity *= LK.hi; renderer.toneMappingExposure *= LK.ex;
          const vg = typeof document !== 'undefined' && document.getElementById('mmVig'); if (vg) vg.style.background = `radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0) 60%, ${LK.vig} 100%)`; }
        SU.uHaze.value.lerp(C(LK.haze), LK.hk2); SU.uHor.value.lerp(C(LK.hor), LK.hork); SU.uZen.value.lerp(C(LK.zen), LK.zk); SU.uMid.value.lerp(C(LK.zen), LK.zk * .5).lerp(SU.uHor.value, LK.zk * .3); if (LK.cover != null) SU.uCover.value = Math.min(.8, Math.max(WE.cover || 0, LK.cover)); S.fog.color.copy(SU.uHaze.value); S.fog.near = S.fog._n[0] * LK.fogN; S.fog.far = Math.max(S.fog._n[1] * LK.fogF, world.farRing ? 2600 : 0);
        if (sun.castShadow) { const sz = Math.min(LK.shadow, QT.shadowMax); if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } sun.shadow.intensity = LK.shI; } } }
    { const g = QT.grade && COURSE_LOOK[courseOf(world.H)] && COURSE_LOOK[courseOf(world.H)].g; GRADE.a.set(g ? g.slice(0, 4) : [0, 0, 0, 0]); GRADE.t.set(g ? g.slice(4, 7) : [0, 0, 0]); }   // swing-atmosphere: the course's grade
    world.mood = MK; if (world.useSky) world.useSky(THEMES[id] && THEMES[id].sky); if (typeof window !== 'undefined' && window.GolfAudio && window.GolfAudio.scene) window.GolfAudio.scene(THEMES[id] && THEMES[id].amb); if (world.waterSky) { world.waterSky.h.copy(SU.uHor.value).lerp(SU.uMid.value, .35); world.waterSky.z.copy(SU.uZen.value); world.waterSky.c.value = SU.uCover.value; } };
  return world;
}

// ---------- one hole ----------
// the ground of a hole: its colours, its splat texture (the ground types) and the three terrain grids (the 1.75 m playing area, the 0.25 m
// patch over the green, the 20 m land around). Pure: it changes neither the world nor the scene, and yields every 16 vertices, so the next
// hole can be made in slices of idle time while this one is played (prepareHole). At a hole change it was one task of 0.4-0.6 s on a
// desktop and 1.5 s on a 4x phone (2026-11-03 profile: H.surf, H.h and colorAt, called up to 15 times for each vertex)
function* holeGround(world, H, opts = {}) {
  const T = world.preset, desat = world.desat;
  const TK = themeKey(H), TG = THEMES[TK].ground || {}, fair = TG.fair || T.fair, gT = TG.greenT || T.greenT;
  // swing-art: Longwater's rough takes an autumn straw tone (the fairway and the green keep theirs, so the green still reads)
  const grass = TG.grass || (courseOf(H) === 'scout' ? T.grass.map(c => '#' + mix(c, '#8E8A4A', .22).getHexString()) : T.grass);
  const COL = { rough: [grass[0], grass[1]], semi: [mix(grass[0], fair[0], .55), mix(grass[1], fair[1], .55)], fairway: [fair[0], fair[1]], tee: [mix(fair[0], '#ffffff', .06), fair[1]],
    fringe: [mix(gT[0], fair[0], .5), mix(gT[1], fair[1], .5)], green: [gT[0], gT[1]], fescue: [mix(grass[0], '#B9AE6A', .55), mix(grass[1], '#A89C5C', .55)],
    bunker: TG.sand || ['#E9DAA9', '#E2D29F'], pot: ['#DECB94', '#D4C08A'], waste: TG.waste || ['#CDBD92', '#BFAE84'], path: ['#A9A397', '#A39D91'], water: ['#2C4B45', '#2C4B45'], ob: [grass[0], grass[1]] };
  for (const k in COL) COL[k] = COL[k].map(c => desat(c));
  // swing-perf-3: the ground types come from a splat texture (terrainMat), one texel per H.surf cell (golf-v3/surf-grid.js: the worker's
  // grid for the next hole, or made here in steps). The vertices keep only what changes slowly: the rough's colour (with the alpine scree
  // and rock), the far land's colour, the rock on the other types (aR) and the damp bank by water (aW). The old way averaged H.surf
  // over a 3 x 3 footprint at each 1.75 m vertex: soft edges 3 m wide, and up to 15 surface reads a vertex
  const SID = (typeof window !== 'undefined' && window.GolfHoles && window.GolfHoles.SID) || globalThis.GolfHoles.SID, SGM = (typeof window !== 'undefined' && window.GolfSurfGrid) || globalThis.GolfSurfGrid;
  const SGd = H.surfGrid || (H.surfGrid = yield* SGM.steps(H, SID)), SGc = SGd.cls, SGx = SGd.nx, SGy = SGd.ny;
  const sAt = (x, y) => { const i = Math.floor((x - SGd.x0) * 2), j = Math.floor((y - SGd.y0) * 2); return i < 0 || j < 0 || i >= SGx || j >= SGy ? 'ob' : SID[SGc[j * SGx + i]]; };
  const roughAt = (x, y, out) => { const P = COL.rough, k = TG.rk != null && TG.rk < 1 ? .5 + .38 * Math.sin(x * .045 + y * .031 + Math.sin(y * .02) * 2) * Math.sin(x * .027 - y * .039) : .5 + .5 * Math.sin(x * .37 + y * .23) * Math.sin(x * .11 - y * .19);
    return out.copy(P[0]).lerp(P[1], k).multiplyScalar(1 + .035 * Math.sin(x * 1.9 + y * 2.7) + .03 * Math.sin(x * .7 - y * 1.3)); };
  const [X0, X1, Y0, Y1] = H.bounds;
  // clifftop (v3o): past the far bounds the land drops to the sea; decor adds the rock faces and surf
  let cliff = null; if (THEMES[TK].back === 'sea') { const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, ang = Math.atan2(H.cup[0] - cx, H.cup[1] - cy);   // links: the land runs down to a beach past the far bounds
    cliff = { cx, cy, ang, zc: 31, beach: 1, D0: Math.min((X1 - X0) / 2 / Math.max(.01, Math.abs(Math.sin(ang))), (Y1 - Y0) / 2 / Math.max(.01, Math.abs(Math.cos(ang)))) + 40 }; }
  else if (THEMES[TK].back === 'cliffs') { const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, ang = Math.atan2(H.cup[0] - cx, H.cup[1] - cy);
    cliff = { cx, cy, ang, zc: H.h(H.cup[0], H.cup[1]), D0: Math.max(Math.hypot(H.cup[0] - cx, H.cup[1] - cy) + 45, Math.min((X1 - X0) / 2 / Math.max(.01, Math.abs(Math.sin(ang))), (Y1 - Y0) / 2 / Math.max(.01, Math.abs(Math.cos(ang)))) + 8) }; }
  const CL = cliff, rockC = C(desat(CL && CL.beach ? '#D8CBA2' : '#7A7264'));
  const ROCK = TG.rock ? TG.rock.map(q => C(desat(q))) : null, SNOW = ROCK ? H.hExact((X0 + X1) / 2, (Y0 + Y1) / 2) + 150 : 0, SNOWC = C('#F2F5F8');
  const OFF = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-.8, -.8], [.8, .8], [-.8, .8], [.8, -.8]], sc0 = new THREE.Color(), gc0 = new THREE.Color();
  function* gridMesh(x0, y0, x1, y1, step, zOff, cut, edgeZ) {
    const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step), nv0 = (nx + 1) * (ny + 1), pos = new Float32Array(nv0 * 3), col = new Float32Array(nv0 * 3), aR = new Float32Array(nv0 * 4), aW = new Float32Array(nv0), idx = [], c = new THREE.Color();
    for (let j = 0, nv = 0; j <= ny; j++) { for (let i = 0; i <= nx; i++) { if ((++nv & 15) === 0) yield; const x = x0 + i * step, y = y0 + j * step, v = j * (nx + 1) + i, k = v * 3, inb = x > X0 - 30 && x < X1 + 30 && y > Y0 - 30 && y < Y1 + 30;
      let z = (edgeZ && (i === 0 || j === 0 || i === nx || j === ny) ? edgeZ(x, y) : inb ? H.h(x, y) : H.hExact(x, y)) + zOff, drop = 0; if (CL && (x < X0 || x > X1 || y < Y0 || y > Y1) && (x - CL.cx) * Math.sin(CL.ang) + (y - CL.cy) * Math.cos(CL.ang) > CL.D0 + 14) { z = CL.zc - 40 + zOff; drop = 1; } pos[k] = x; pos[k + 1] = z; pos[k + 2] = -y;
      const cs = inb ? sAt(x, y) : 'ob';
      if (inb) { roughAt(x, y, c);
        if (cs !== 'water') { let water = 0; const r = Math.min(1.3, Math.max(step, 1.75) * .65); for (const [ox, oy] of OFF) if (sAt(x + ox * r, y + oy * r) === 'water') water++;   // damp bank by water (the same footprint as before)
          let wet = water ? Math.min(1, water / 3) : 0; if (!water && step < 3) { let n = 0; for (const [ox, oy] of [[2.8, 0], [-2.8, 0], [0, 2.8], [0, -2.8], [2, 2], [-2, -2]]) if (sAt(x + ox, y + oy) === 'water') n++; wet = n / 6 * .4; } aW[v] = wet; } }
      else { const kk = .5 + .5 * Math.sin(x * .013 + Math.sin(y * .007) * 2.3) * Math.sin(y * .011 - x * .004); c.copy(COL.rough[0]).lerp(COL.rough[1], kk).multiplyScalar(.9 + .06 * Math.sin(x * .031 + y * .023)); } /* v4-art3: soft noise drifts, no checker */ if (drop) c.copy(rockC);
      let a1 = 0, a2 = 0;   // the rock on top: scree patches in the rough (a1, colour ROCK[0]) and granite on steep ground (a2, colour gc0)
      if (ROCK && inb) { const n = .5 + .5 * Math.sin(x * .19 + Math.sin(y * .07) * 2.1) * Math.sin(y * .23 - x * .05), tz = Math.hypot(x - H.tee[0], y - H.tee[1]); // v6: scree and bare patches in the pasture, more round the tee
        if (cs === 'rough' || cs === 'semi') { a1 = Math.min(1, Math.max(0, n - (tz < 30 ? .45 : .62)) * (tz < 30 ? 1.1 : .9)); c.lerp(ROCK[0], a1); } }
      if (ROCK) { const hf = inb ? H.h : H.hExact, e = inb ? 1 : step / 2, sl = Math.hypot(hf(x + e, y) - hf(x - e, y), hf(x, y + e) - hf(x, y - e)) / (2 * e), t = Math.max(0, Math.min(1, (sl - .5) / .45));   // v6: granite on steep ground, snow up high
        if (t > 0 && cs !== 'green' && cs !== 'fringe' && cs !== 'water') { gc0.copy(ROCK[0]).lerp(ROCK[1], .5 + .5 * Math.sin(x * .21 + y * .17)); a2 = t * .9; c.lerp(gc0, a2); }
        if (!inb && z > SNOW) c.lerp(SNOWC, Math.min(1, (z - SNOW) / 45) * (.7 + .3 * Math.sin(x * .05) * Math.sin(y * .043))); }
      if (a1 || a2) { const A = 1 - (1 - a1) * (1 - a2); sc0.copy(ROCK[0]).multiplyScalar(a1 * (1 - a2)); if (a2) sc0.add(gc0.clone().multiplyScalar(a2)); sc0.multiplyScalar(1 / A); aR[v * 4] = sc0.r; aR[v * 4 + 1] = sc0.g; aR[v * 4 + 2] = sc0.b; aR[v * 4 + 3] = A; }
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; } }
    const CUTS = !cut ? [] : Array.isArray(cut[0]) ? cut : [cut]; // one hole or several (v7: the bunker patches)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * step, y = y0 + (j + .5) * step; if (CUTS.some(c => x > c[0] && x < c[1] && y > c[2] && y < c[3])) continue;
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aR', new THREE.BufferAttribute(aR, 4)); g.setAttribute('aW', new THREE.BufferAttribute(aW, 1)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  // the splat textures: one channel for each ground type but the rough and out of bounds (SPLAT order, three RGBA textures), each its cells'
  // one-hot mask blurred by a 1.5 m tent (box 3 x 3, twice). The shader cuts each at 0.5: a smooth, crisp line on the cell edges (no 0.5 m
  // steps), and a type 1 m across or wider keeps its shape. The rough is what is left
  const SPL = SPLAT.map(n => SID.indexOf(n)), splat = [0, 1, 2].map(() => new Uint8Array(SGx * SGy * 4)); { const N = SGx * SGy, t = new Float32Array(N), u = new Float32Array(N);
    function* box(src, dst) { for (let j = 0; j < SGy; j++) { const o = j * SGx; for (let i = 0; i < SGx; i++) dst[o + i] = (src[o + Math.max(0, i - 1)] + src[o + i] + src[o + Math.min(SGx - 1, i + 1)]) / 3; if ((j & 63) === 63) yield; }
      for (let i = 0; i < SGx; i++) { let a0 = dst[i], a1 = dst[i]; for (let j = 0; j < SGy; j++) { const a2 = dst[Math.min(SGy - 1, j + 1) * SGx + i]; src[j * SGx + i] = (a0 + a1 + a2) / 3; a0 = a1; a1 = a2; } if ((i & 31) === 31) yield; } }   // in place: src = box(src)
    for (let q = 0; q < SPL.length; q++) { const id = SPL[q]; let any = false; for (let k = 0; k < N; k++) { const v = SGc[k] === id ? 1 : 0; t[k] = v; if (v) any = true; } yield;
      if (any) { yield* box(t, u); yield* box(t, u); const D = splat[q >> 2], ch = q & 3; for (let k = 0; k < N; k++) D[k * 4 + ch] = Math.round(t[k] * 255); yield; } } }
  // the 1.75 m grid sits on the sim's 0.25 m height nodes (H.hGrid; 1.75 = 7 x 0.25), so the green patch below lands on them exactly
  const P = 34, HGd = H.hGrid || { x0: 0, y0: 0 }, al = (v, o) => v - ((((v - o) % .25) + .25) % .25), ix0 = al(X0 - P, HGd.x0), ix1 = X1 + P, iy0 = al(Y0 - P, HGd.y0), iy1 = Y1 + P;
  // the green at the sim's own height step: a 0.25 m patch over the green, its fringe and 3 m round them. At 1.75 m the v5d contours (tiers,
  // crowns, false fronts) sat up to 21 cm off the true surface, so the ball and Scout sank into the drawn green. The patch fills a hole
  // cut in the 1.75 m mesh on its grid lines, and its border follows the 1.75 m mesh exactly (no seam). golf-v3/surface.test.mjs checks it
  const GS = opts.step || 1.75, gp = H.green, gr = Math.max(gp.rx, gp.ry) * (gp.fringe || 1.16) + 3, snap = (v, o) => o + Math.round((v - o) / GS) * GS;
  let PB = [snap(gp.x - gr, ix0), snap(gp.x + gr, ix0), snap(gp.y - gr, iy0), snap(gp.y + gr, iy0)];
  // v7: the bunkers at a fine step too. At 1.75 m a 0.45 m sand hollow with its lip and face was a jagged crater. Each bunker gets a patch
  // (0.25 m, on the sim's own bunker grid: holes.js FB) over it, its lip and its dish; a patch that meets the green's joins it (at the green's 0.25 m), patches that meet each other join.
  // Like the green patch, each fills a hole cut in the 1.75 m mesh and its border follows that mesh (no seam). All the bunker patches are one mesh
  const sLo = (v, o) => o + Math.floor((v - o) / GS) * GS, sHi = (v, o) => o + Math.ceil((v - o) / GS) * GS, meet = (a, b) => a[0] <= b[1] && b[0] <= a[1] && a[2] <= b[3] && b[2] <= a[3];
  let BR = H.spec.layers.filter(L => (L.s === 'bunker' || L.s === 'pot') && L.x != null).map(L => { const R = Math.max(L.rx, L.ry) * 1.25 + 3;
    return [Math.max(ix0, sLo(L.x - R, ix0)), Math.min(ix1, sHi(L.x + R, ix0)), Math.max(iy0, sLo(L.y - R, iy0)), Math.min(iy1, sHi(L.y + R, iy0))]; }).filter(r => r[1] > r[0] && r[3] > r[2]);
  for (let merged = true; merged;) { merged = false;
    for (let i = 0; i < BR.length && !merged; i++) { if (meet(BR[i], PB)) { PB = [Math.min(PB[0], BR[i][0]), Math.max(PB[1], BR[i][1]), Math.min(PB[2], BR[i][2]), Math.max(PB[3], BR[i][3])]; BR.splice(i, 1); merged = true; break; }
      for (let j = i + 1; j < BR.length; j++) if (meet(BR[i], BR[j])) { const a = BR[i], b = BR[j]; BR[i] = [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]; BR.splice(j, 1); merged = true; break; } } }
  const coarseZ = (x, y) => { const u = (x - ix0) / GS, v = (y - iy0) / GS, onX = Math.abs(u - Math.round(u)) < 1e-6, a = onX ? Math.floor(v + 1e-9) : Math.floor(u + 1e-9), t = (onX ? v : u) - a;
    const p0 = onX ? [x, iy0 + a * GS] : [ix0 + a * GS, y], p1 = onX ? [x, iy0 + (a + 1) * GS] : [ix0 + (a + 1) * GS, y]; return H.h(p0[0], p0[1]) * (1 - t) + H.h(p1[0], p1[1]) * t; };
  const tmG = yield* gridMesh(ix0, iy0, ix1, iy1, GS, 0, [PB, ...BR]), gmG = yield* gridMesh(PB[0], PB[2], PB[1], PB[3], GS / 7, 0, null, coarseZ);
  const bgL = [], bgGrids = []; let off = 0; for (const r of BR) { const g = yield* gridMesh(r[0], r[2], r[1], r[3], GS / 7, 0, null, coarseZ); bgL.push(g); bgGrids.push({ x0: r[0], y0: r[2], x1: r[1], y1: r[3], step: GS / 7, off }); off += g.attributes.position.count; }
  const bgG = bgL.length ? joinGeo(bgL) : null; if (bgG) bgG.userData = { grids: bgGrids }; // the patch layout, for golf-v3/surface.test.mjs
  const farG = yield* gridMesh(ix0 - 700, iy0 - 700, ix1 + 700, iy1 + 700, 20, -.05, [ix0 + 20, ix1 - 20, iy0 + 20, iy1 - 20]);
  return { TK, TG, COL, X0, X1, Y0, Y1, ix0, ix1, iy0, iy1, PB, GS, cliff, tmG, gmG, farG, bgG, splat: { data: splat, x0: SGd.x0, y0: SGd.y0, nx: SGx, ny: SGy }, sAt };   // splat: three RGBA arrays
}
// v7: several indexed grid geometries as one (the bunker patches: one draw call)
function joinGeo(L) { const names = ['position', 'color', 'aR', 'aW', 'normal'], out = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const n of names) { const sz = L[0].attributes[n].itemSize, a = new Float32Array(L.reduce((t, g) => t + g.attributes[n].count, 0) * sz); let o = 0; for (const g of L) { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(a, sz)); }
  for (const g of L) { const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base); base += g.attributes.position.count; g.dispose(); }
  out.setIndex(idx); return out; }
// the ground for a hole's build: the one prepareHole made for this hole (its last part made here, in the build's steps, if it is not done
// yet), or a new one
function* groundOf(world, H, opts = {}) {
  let J = world.prep; world.prep = null;
  if (!J || J.H !== H || J.step !== (opts.step || 1.75)) J = { H, step: opts.step || 1.75, gen: holeGround(world, H, opts), result: null };
  if (!J.result) { let r; while (!(r = J.gen.next()).done) yield; J.result = r.value; }
  return J.result;
}
// make a hole's ground before it is needed, in idle time (requestIdleCallback; Safari: 4 ms every 40 ms), so a hole change does not
// freeze. One at a time: a new call drops the old one. Nothing is built twice: buildHole takes the result, or finishes it
export function prepareHole(world, H, opts = {}) {
  if (!world || !H || (world.prep && world.prep.H === H) || (world.stage && world.stage.H === H) || world.H === H) return;   // made, or being made
  const J = world.prep = { H, step: opts.step || 1.75, gen: holeGround(world, H, opts), result: null };
  const idle = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(() => f(null), 40);
  const run = d => { if (world.prep !== J || J.result) return; const t0 = performance.now(), budget = Math.min(8, Math.max(2, d && d.timeRemaining ? d.timeRemaining() : 4));
    while (performance.now() - t0 < budget) { const r = J.gen.next(); if (r.done) { J.result = r.value; return; } }
    idle(run); };
  idle(run);
}

// a hole's scene, made in steps: a generator that yields between its parts (no part over about 10 ms on a desktop, 40 ms on a 4x phone).
// It builds into a new group that is not in the scene, and every world field it sets goes on a stand-in (holeWorld), so the hole on
// screen does not change while it runs. commit() swaps the new hole in: the old group out, the fields onto the world, the sky mood.
// stageHole runs the steps while the hole-out card shows, so Next hole only swaps (it was one task of 0.4-0.8 s on a desktop and
// 1.5-1.9 s on a 4x phone, the longest task in play). buildHole runs every step at once (the menu, the first hole of a round)
export function buildHole(world, H, opts = {}) { const it = holeSteps(world, H, opts); let r; while (!(r = it.next()).done); r.value.commit(); if (world.lastCam) warmHole(world); warmKits(); return world; }
// swing-props: make the four courses' tree kits in idle time after the first hole (the menu), one tree shape per idle slice, so the first
// hole of a round on another course does not make its kit at Tee off
function warmKits() { if (typeof requestIdleCallback === 'undefined' || warmKits.on) return; warmKits.on = 1; const its = ['park', 'heath', 'alpine', 'links'].map(st => treeKitSteps(3, st)); let i = 0;
  const go = dl => { while (i < its.length && dl.timeRemaining() > 6) if (its[i].next().done) i++; if (i < its.length) requestIdleCallback(go); }; requestIdleCallback(go); }
// the stand-in: reads go to the staged value or the world; writes are staged until commit, and go to the world after it (the closures
// made in the build, world.lodTrees and the flock, keep this object)
// swing-engine-perf: a hole's GPU resources go when the hole goes. The old teardown freed only the geometries (and the splat textures), so
// every hole switch left its materials, its canvas and data textures (the flag and pole stripes, the tree-shadow blob, the water's sky
// strip, signs), and every InstancedMesh's instance buffers on the GPU: an 18-hole round grew by them hole after hole. And it freed the
// geometries the next hole shares (the tree kits, cached per course style), which were uploaded again at the next hole's first frame.
// Now: what the old group holds and nothing still drawn holds (the new hole, Scout, the ball, the sky, the scene's environment) is freed;
// a render target's texture (the tree-card atlas) and anything in KEEP (the shared grass texture) never are. A resource freed here that
// comes back later is only uploaded or compiled again by three.js (the stage warms the next hole's programs), never lost
const KEEP = new WeakSet();
function texIn(m, T) { for (const k in m) { const v = m[k]; if (v && v.isTexture) T.add(v); }
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) T.add(v); else if (Array.isArray(v)) for (const x of v) if (x && x.isTexture) T.add(x); }
  const ud = m.userData; if (ud) for (const k in ud) { const v = ud[k]; if (v && v.isTexture) T.add(v); else if (Array.isArray(v)) for (const x of v) if (x && x.isTexture) T.add(x); } }
function resIn(root, R) { root.traverse(o => { if (o.geometry) R.geo.add(o.geometry); if (o.isInstancedMesh) R.inst.add(o);
  for (const m of [].concat(o.material || [], o.customDepthMaterial || [], o.customDistanceMaterial || [])) if (!R.mat.has(m)) { R.mat.add(m); texIn(m, R.tex); } }); return R; }
const newRes = () => ({ geo: new Set(), mat: new Set(), tex: new Set(), inst: new Set() });
export function releaseHole(old, scene, extra) { if (!old) return; const keep = newRes();
  if (scene) { for (const ch of scene.children) if (ch !== old) resIn(ch, keep); for (const t of [scene.environment, scene.background]) if (t && t.isTexture) keep.tex.add(t); }
  if (extra) resIn(extra, keep); const R = resIn(old, newRes());
  for (const o of R.inst) if (o.dispose) o.dispose();                                 // its instance matrix and colour buffers
  for (const g of R.geo) if (!keep.geo.has(g) && !KEEP.has(g)) g.dispose();
  for (const t of R.tex) if (!keep.tex.has(t) && !KEEP.has(t) && !t.isRenderTargetTexture) t.dispose();
  for (const m of R.mat) if (!keep.mat.has(m) && !KEEP.has(m)) m.dispose(); }
function holeWorld(live) { const own = {}; let done = false;
  const P = new Proxy(live, { get: (t, k) => !done && k in own ? own[k] : live[k], set: (t, k, v) => { if (done) live[k] = v; else own[k] = v; return true; }, has: (t, k) => (!done && k in own) || k in live });
  return { P, commit() { for (const k in own) live[k] = own[k]; done = true; } }; }
export function* holeSteps(live, H, opts = {}) {
  const _p0 = performance.now(); if (typeof window !== 'undefined') window.__prof = window.__prof || { holes: [], spikes: [] };
  const HW = holeWorld(live), world = HW.P, S = live.scene, T = world.preset, desat = world.desat;
  const G = new THREE.Group(); world.holeG = G; world.H = H;
  const GR = yield* groundOf(live, H, opts), { TK, TG, COL, X0, X1, Y0, Y1, ix0, ix1, iy0, iy1, PB, GS } = GR; world.cliff = GR.cliff;
  // where the ground is water: a lake, pond or creek cell (H.surf, which is the drawn water) or the sea past the far bounds, where the land
  // drops at world.cliff.D0 + 14 (the 25 m of slope before the drop count too). Every tree, bush and piece of decor checks it, so none
  // stands in water; only the water decor (reeds, shore stones, lily pads, ducks) carries userData.wetOk (golf-v3/surface.test.mjs)
  world.wetAt = (x, y) => { if (GR.sAt(x, y) === 'water') return true; const S = world.cliff; if (!S || (x > X0 && x < X1 && y > Y0 && y < Y1)) return false;
    return (x - S.cx) * Math.sin(S.ang) + (y - S.cy) * Math.cos(S.ang) > S.D0 - 11; };
  const mat = terrainMat(world, GR); world.splatTex = mat.userData.splat;
  { const tm = new THREE.Mesh(GR.tmG, mat); tm.receiveShadow = true; G.add(tm); }                                       // LOD 0: the playing area, 1.75 m
  { const gm = new THREE.Mesh(GR.gmG, mat); gm.receiveShadow = true; gm.name = 'green-ground'; gm.userData.grid = { x0: PB[0], y0: PB[2], x1: PB[1], y1: PB[3], step: GS / 7 }; G.add(gm); world.greenGround = gm; }
  if (GR.bgG) { const bm = new THREE.Mesh(GR.bgG, mat); bm.receiveShadow = true; bm.name = 'bunker-ground'; bm.userData.grids = GR.bgG.userData.grids; G.add(bm); world.bunkerGround = bm; } else world.bunkerGround = null; // v7
  G.add(new THREE.Mesh(GR.farG, mat)); // LOD 1: the land around, 20 m
  yield;
  // water (v3j): a shader surface. Shallow-to-deep colour from the edge inward, two layers of moving ripple normals
  // (streams flow downstream along their line), a fresnel sky reflection, a sun glint with sparkles, and soft foam and
  // transparency at the bank. Edge vertices sit on the terrain at the hazard outline (shape + 0.6 m), so the waterline
  // is the hazard line.
  const wc = (THEMES[TK].water || T.water || ['#2E6C8C', '#9CC8E8']); world.wtex = null;   // the sky mood (world.setMood) is set at commit
  yield* farWorld(world, H, G, TK, [ix0, ix1, iy0, iy1], COL); yield;
  const WLOW = !QT.waterDetail, SEA = H.spec.layers.some(L => L.s === 'water' && isSea(H, L)), WK2 = !!QT.waterKinds, WRF = !!QT.waterRefl, WRG = !!QT.waterRings;   // swing-atmosphere: a hole with the sea in bounds gets the sea shader branch
  // swing-props: the water's reflection of the hole's own trees and banks. One row of 128 bearings round the middle of the hole's water: the
  // colour (rgb) and the top (a: the tangent of its height over the water, 0 to .5) of what stands there. Filled after the trees (refFill)
  const RN = 128, refD = new Uint8Array(RN * 4), refT = new THREE.DataTexture(refD, RN, 1, THREE.RGBAFormat); refT.wrapS = THREE.RepeatWrapping; refT.magFilter = refT.minFilter = THREE.LinearFilter; refT.needsUpdate = true;
  const refC = new THREE.Vector3(0, 0, 0);   // the water's middle (x, y) and level
  const waterMat = new THREE.ShaderMaterial({ transparent: true, fog: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, { uRef: { value: refT }, uRefC: { value: refC }, uSpl: U.uSpl, uTime: U.uTime, uWind: U.uWind, uWDir: U.uWDir, uSun: { value: world.sunDir || new THREE.Vector3(.4, .8, .3) }, uSunC: { value: C(T.sun || '#FFF4DC') },
      uSkyH: { value: desat(T.sky[0]) }, uSkyZ: { value: desat(T.sky[2]) }, uCov: { value: .3 }, uShal: { value: desat(wc[1]).lerp(C('#9AAA78'), .55) }, uDeep: { value: desat(wc[0]).lerp(C('#336C6C'), .5).multiplyScalar(.95) }, uBank: { value: desat((THEMES[TK].leaf || ['#4E6A3A'])[0]).lerp(C('#2C4630'), .6).multiplyScalar(.75) },
      uSeaD: { value: desat(new THREE.Color(.1, .27, .33)) }, uSeaS: { value: desat(new THREE.Color(.2, .47, .47)) }, uSand: { value: desat(new THREE.Color(.62, .58, .45)) }, ...GU }),   // raw values: this shader writes its colour as it is
    vertexShader: `attribute float aD; attribute vec2 aF; attribute float aS; attribute float aM; attribute vec2 aG; attribute vec2 aK; varying float vD; varying vec2 vF; varying vec3 vWP; varying float vS; varying float vM; varying vec2 vG; varying vec2 vK;
#include <fog_pars_vertex>
void main(){ vD = aD; vF = aF; vS = aS; vM = aM; vG = aG; vK = aK; vec4 wp = modelMatrix * vec4(position, 1.); vWP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uTime, uWind; uniform vec2 uWDir; uniform vec3 uSun, uSunC, uSkyH, uSkyZ, uShal, uDeep, uBank, uSeaD, uSeaS, uSand; uniform float uCov; uniform sampler2D uRef; uniform vec3 uRefC; uniform vec4 uSpl;
varying float vD; varying vec2 vF; varying vec3 vWP; varying float vS; varying float vM; varying vec2 vG; varying vec2 vK;
#include <fog_pars_fragment>
${GRADE_GLSL}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
// v3p: wind-driven, non-tiling ripples. Coordinates are rotated into the wind and stretched across it, each octave is
// rotated by an irrational angle and domain-warped, and slow gust patches ("cat's paws") make some areas calm and some rough.
vec2 wd(){ return length(uWDir) > .01 ? normalize(uWDir) : vec2(.8, .6); }
float wv(vec2 p, float g){ vec2 d = wd(), fl = vF * uTime * .9; vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)) * .55) - vec2(uTime * (.35 + .6 * uWind), 0.) - vec2(dot(fl, d), 0.);
  q += (vn(p * .21 + uTime * .05) - .5) * 1.6;
  float h = vn(q * .9) * .55; q = mat2(.8, -.6, .6, .8) * q * 1.93 + 4.7; h += vn(q - uTime * .3) * .3 * (.5 + g);
${WLOW ? '' : 'q = mat2(.6, .8, -.8, .6) * q * 2.11 + 9.1; h += vn(q + uTime * .5) * .15 * g;'}
  return h; }
void main(){ vec2 p = vec2(vWP.x, -vWP.z); float fw = length(fwidth(p)), e = .07;
  float g = smoothstep(.3, .8, vn(p * .045 - wd() * uTime * (.15 + .2 * uWind)) * .7 + vn(p * .13 + 3.3) * .3);   // gust patches
  float kP = ${WK2 ? 'vK.x' : '0.'}, kS = ${WK2 ? 'vK.y' : '0.'};   // swing-props: a pond (still, sheltered) and a stream (shallow, flowing); the rest is a lake
  float h0 = wv(p, g), amp = ((.35 + .65 * g) * (.6 + uWind * .7) * (1. - .55 * kP) * (1. - .5 * kS) + kS * .08) * (1. - smoothstep(.5, 2.5, fw)) + .05;
  vec3 n = normalize(vec3(-(wv(p + vec2(e, 0.), g) - h0) / e * amp * .5, 1., (wv(p + vec2(0., e), g) - h0) / e * amp * .5));
  ${WRG ? `{ float age = uTime - uSpl.z; if (age > 0. && age < 4.5) { vec2 sd = p - uSpl.xy; float d = length(sd), fr = .35 + age * 1.9, x = d - fr;   // rings that run out where the ball went in
      float ring = sin(x * 7.5) * exp(-abs(x) * 1.6) * exp(-age * .85) * smoothstep(fr + .9, fr - .2, d) * uSpl.w;
      n = normalize(n + vec3(sd.x, 0., -sd.y) / max(d, .05) * ring * .45); } }` : ''}
  vec3 v = normalize(cameraPosition - vWP); float ndv = max(dot(n, v), 0.);
  float dep = smoothstep(.0, 1., vD) * (.8 + .2 * vn(p * .07)) * (1. - .5 * kS);   // a stream is shallow: its bed shows
  vec2 rp = p + n.xz * (.3 + dep * 1.2);                                        // refraction: the bed wobbles under the ripples
  float far = 1. - smoothstep(.3, 1.4, fw);
  // lakebed: warm silt with soft pebble mottling and weed patches, darker with depth (no regular cells)
  float m1 = vn(rp * .9) * .6 + vn(rp * 2.7 + 5.) * .4, weed = smoothstep(.55, .75, vn(rp * .35 + 11.));
  vec3 bed = mix(vec3(.62, .56, .40), vec3(.47, .44, .36), m1) * (.85 + .25 * vn(rp * 6.) * far);
  bed = mix(bed, vec3(.30, .38, .22), weed * .6 * smoothstep(.1, .5, dep));
  float cz = vn(rp * 1.3 + uTime * .2 + n.xz * 2.) + vn(rp * 2.1 - uTime * .17) * .5, caus = smoothstep(.95, 1.2, cz) * far * (1. - dep);   // soft caustic glints in the shallows only
  bed += uSunC * caus * .14;
  float ab = (1. - exp(-dep * 1.8)) * .86;
  vec3 base = mix(bed * mix(vec3(1.), uShal, .45), uDeep, ab);
  base = mix(base, base * vec3(.6, .58, .46), kP * ab * .7);   // a pond: peaty, dark in the middle
  // reflection: sky gradient with clouds, and a soft dark band of reflected banks and trees near the horizon
  vec3 r = reflect(-v, n); r.y = abs(r.y); vec3 sky = mix(uSkyH, uSkyZ, smoothstep(0., .45, r.y));
  vec2 cr = r.xz / (r.y + .1) * .9 + uTime * vec2(.006, .003); sky = mix(sky, vec3(.93), smoothstep(1. - uCov, 1.2 - uCov, vn(cr) * .6 + vn(cr * 2.1) * .4) * .45);
  float az = atan(r.z, r.x), tl = .1 + .09 * vn(vec2(az * 9., 1.)) + .05 * vn(vec2(az * 31., 7.)), refl = smoothstep(tl + .05, tl - .03, r.y);
  ${WRF ? `{ float ra = atan(-r.z, r.x) / 6.2832 + .5; vec4 rf = texture2D(uRef, vec2(ra, .5)); float rt = r.y / max(length(r.xz), .05), top = rf.a * .5 * (.92 + .16 * vn(vec2(ra * 300., rt * 40.)));
    float rr = smoothstep(top + .012, top - .018, rt) * step(.004, rf.a);   // the hole's trees and banks, upside down in the water
    sky = mix(sky, uBank * (.8 + .4 * vn(vec2(az * 40., r.y * 30.))), refl * .45 * (1. - rr));
    sky = mix(sky, rf.rgb * (.82 + .3 * vn(vec2(ra * 180., rt * 26.))), rr * .9); }` : `sky = mix(sky, uBank * (.8 + .4 * vn(vec2(az * 40., r.y * 30.))), refl * .85);`}
  float F = .02 + .98 * pow(1. - ndv, 5.);
  sky += uSunC * pow(max(dot(r, uSun), 0.), 8.) * .22;   // swing-atmosphere: the sky's glow round the sun, mirrored
  vec3 col = mix(base, sky, clamp(F * .85 + .14 + .08 * g + kP * .1 - kS * .12, 0., 1.));
  ${WK2 ? `if (kS > .01) { float fs = length(vF); if (fs > .01) { vec2 fd = vF / fs, q = vec2(dot(p, fd), dot(p, vec2(-fd.y, fd.x)));   // a stream: flecks of foam and light that run downstream
      float st = vn(vec2(q.x * .45 - uTime * .95, q.y * 2.4 + vn(q * .3) * 2.)), rip = smoothstep(.7, .92, st) * (.4 + .6 * (1. - dep));
      col = mix(col, vec3(.9, .94, .92), rip * .3 * kS * far); col *= 1. + (vn(vec2(q.x * 1.3 - uTime * 1.6, q.y * 5.)) - .5) * .1 * kS * far; } }` : ''}
  float seaA = 1.;
  ${SEA ? `if (vS > .5) {   // swing-atmosphere: the sea (Saltmarsh). Long swells roll in to the shore (crests closer as the water shoals), break in a white line
    // and run up as foam; whitecaps out on the swell tops in a wind; deep blue-green water with the sky in it, sand under the shallows
    vec2 gd = normalize(vG + vec2(1e-4, 0.)); float m = vM, along = dot(p, vec2(-gd.y, gd.x));
    float ph = m * .32 + 2.4 * sqrt(m + 1.) - uTime * 1.15 + vn(vec2(along * .025, m * .015)) * 3.4, sw = .5 + .5 * sin(ph), crest = pow(sw, 5.);
    float dh = cos(ph) * (.32 + 1.2 / sqrt(m + 1.)) * (.6 + .5 * uWind) * far;
    vec3 sn = normalize(n + vec3(gd.x, 0., -gd.y) * dh * .32);
    vec3 sr = reflect(-v, sn); sr.y = abs(sr.y); vec3 ssky = mix(mix(uSkyH, uSkyZ, .45), uSkyZ, smoothstep(0., .3, sr.y)); vec2 scr = sr.xz / (sr.y + .1) * .9 + uTime * vec2(.006, .003);
    ssky = mix(ssky, vec3(.85), smoothstep(1. - uCov, 1.2 - uCov, vn(scr) * .6 + vn(scr * 2.1) * .4) * .18) + uSunC * pow(max(dot(sr, uSun), 0.), 8.) * .22;
    float sF = .02 + .98 * pow(1. - max(dot(sn, v), 0.), 5.), shal = 1. - smoothstep(1.5, 9., m);
    vec3 sc = mix(uSeaD, uSeaS, shal * .8 + crest * .3 * (1. - shal)) * (.86 + .26 * sw);   // the swell lines: light crests, dark troughs sc = mix(sc, uSand * .82, (1. - smoothstep(.2, 2.2, m)) * .55);
    sc = mix(sc, ssky * .85, clamp(sF * .5 + .06, 0., .6));
    vec3 shs = normalize(uSun + v); float snh = max(dot(sn, shs), 0.); sc += uSunC * (pow(snh, 400.) * 2.2 + pow(snh, 40.) * .1) * (.4 + .6 * g);
    float brk = crest * smoothstep(11., 3.5, m) * smoothstep(.3, 1.2, m) * (.55 + .45 * vn(p * .45 + vec2(uTime * .25, 0.)));
    float ww = smoothstep(4.2, .8, m) * (.35 + .65 * pow(.5 + .5 * sin(ph + 1.3), 2.)) * smoothstep(.35, .7, vn(p * 1.1 + gd * uTime * .9));
    float edge = 1. - smoothstep(0., .5 + .35 * sin(uTime * .85 + along * .045), m);
    float foam = clamp(brk * 1.3 + ww * .8 + edge * .9, 0., 1.);
    ${QT.seaDetail ? `float lace = smoothstep(.62, .8, vn(p * 1.3 + gd * uTime * .5 + vn(p * .4) * 2.)) * smoothstep(.55, .75, vn(p * 4.1 - uTime * .3)) * smoothstep(7., 1., m) * (1. - foam);
    float wcap = smoothstep(.76, .92, vn(p * vec2(.09, .06) + uTime * vec2(.05, .03))) * crest * smoothstep(14., 40., m) * (.25 + uWind * .55);
    foam = clamp(foam + lace * .55 + wcap * .8, 0., 1.);` : ''}
    sc = mix(sc, vec3(.93, .96, .95), foam * .9);
    col = mix(col, sc, vS); seaA = smoothstep(0., .3, m) * .95 + foam * .05; }` : ''}
  { float sf = (1. - smoothstep(.0, .045 + .02 * sin(uTime * .8 + vn(p * .3) * 6.2832), vD)) * (.35 + .65 * vn(p * 3.1 + uTime * .25)) * far * (1. - vS);   // swing-atmosphere: shore foam on the lakes
    col = mix(col, vec3(.92, .95, .93), sf * .5); }
  vec3 hs = normalize(uSun + v); float nh = max(dot(n, hs), 0.);
  float sp = pow(nh, 600.) * 2.4 * (.3 + .7 * g) + pow(nh, 60.) * .12;
${WLOW ? '' : 'sp += pow(nh, 2200.) * smoothstep(.6, .9, h0) * 6. * g * far;'}   // glints on gusty crests, not a uniform speckle
  col += uSunC * sp;
  // shoreline: no rim. Water thins to clear over the bank, with a faint lapping line that comes and goes
  float lp = .045 + .035 * sin(uTime * 1.1 + vn(p * .7) * 6.2832), lap = (1. - smoothstep(0., .025, abs(vD - lp))) * (.3 + .7 * vn(p * 2. + uTime * .4)) * far;
  col = mix(col, vec3(.9, .93, .9), lap * .28);
  col *= .93 + .14 * smoothstep(.2, .8, h0) * (.5 + g);   // broken light and dark ripple facets
  gl_FragColor = vec4(col, mix(smoothstep(.0, .06, vD) * (.62 + .33 * smoothstep(.06, .6, vD)) + lap * .15, seaA, vS));
#include <fog_fragment>
  gl_FragColor.rgb = mmGrade(gl_FragColor.rgb);
}` });
  const skyToWater = () => { if (world.SU) { const u = waterMat.uniforms; u.uSkyH.value.copy(world.SU.uHor.value).lerp(world.SU.uMid.value, .35); u.uSkyZ.value.copy(world.SU.uZen.value); u.uCov.value = world.SU.uCover.value; } };   // at commit, after the mood
  // water (v3q): one grid mesh over all the hole's water, clipped to H.wE, the exact organic outline the sim uses as the
  // hazard (shape + 0.6 m). Outside grid points are pulled onto the outline by bisection, so the waterline is the hazard
  // line on lobes, coves, braids and around islands. Depth (aD) comes from distance to the bank; height follows the bank.
  H.wMesh = { rim: [], deep: [] };
  { const WK = H.spec.layers.map((L, k) => L.s === 'water' ? k : -1).filter(k => k >= 0);
    if (WK.length) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const k of WK) { const L = H.spec.layers[k], P = L.pts || L.poly || [[L.x, L.y]], m = L.pts ? L.w * 1.6 + 4 : L.poly ? 4 : Math.max(L.rx, L.ry) * 1.9 + 3; for (const p of P) { x0 = Math.min(x0, p[0] - m); x1 = Math.max(x1, p[0] + m); y0 = Math.min(y0, p[1] - m); y1 = Math.max(y1, p[1] + m); } }
      if (WK.some(k => H.spec.layers[k].poly)) { const [BX0, BX1, BY0, BY1] = H.bounds; x0 = Math.max(x0, BX0 - 70); x1 = Math.min(x1, BX1 + 70); y0 = Math.max(y0, BY0 - 70); y1 = Math.min(y1, BY1 + 70); }   // v11 Pebble Beach: the sea outline runs far out; the drawn water stops 70 m past the bounds (the backdrop sea beyond)
      const area = (x1 - x0) * (y1 - y0), st = WLOW ? 2 : area > 30000 ? 1.5 : 1.2, nx = Math.ceil((x1 - x0) / st) + 1, ny = Math.ceil((y1 - y0) / st) + 1;
      const wet = (x, y) => { for (const k of WK) if (H.wE(k, x, y) < 1) return true; return false; };
      const IN = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) IN[j * nx + i] = wet(x0 + i * st, y0 + j * st) ? 1 : 0; if ((j & 7) === 7) yield; }
      const used = new Int32Array(nx * ny).fill(-1), V = [], cells = [];
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const c = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i]; if (IN[c[0]] | IN[c[1]] | IN[c[2]] | IN[c[3]]) { cells.push(c); for (const q of c) if (used[q] < 0) { used[q] = V.length; V.push(q); } } }
      const px = new Float32Array(V.length), py = new Float32Array(V.length), D = new Float32Array(V.length).fill(1e9), Z = new Float32Array(V.length), F = new Float32Array(V.length * 2), Q = [];
      for (let n = 0; n < V.length; n++) { if ((n & 255) === 255) yield; const q = V[n], i = q % nx, j = (q / nx) | 0; let x = x0 + i * st, y = y0 + j * st;
        if (!IN[q]) { let sx = 0, sy = 0, c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny && IN[jj * nx + ii]) { sx += di; sy += dj; c++; } }
          const tx = x + sx / c * st, ty = y + sy / c * st; let lo = 0, hi = 1; if (wet(tx, ty)) { for (let it = 0; it < 9; it++) { const m = (lo + hi) / 2; if (wet(x + (tx - x) * m, y + (ty - y) * m)) hi = m; else lo = m; } x += (tx - x) * hi; y += (ty - y) * hi; }
          D[n] = 0; Z[n] = H.h(x, y) + .03; Q.push(n); H.wMesh.rim.push([x, y, Z[n]]); }
        px[n] = x; py[n] = y; }
      // distance to the bank and the nearest bank's height, spread inward (chamfer passes over the grid)
      for (let pass = 0; pass < 2; pass++) for (let o = 0; o < 2; o++) { const J = o ? [ny - 1, -1, -1] : [0, ny, 1], I = o ? [nx - 1, -1, -1] : [0, nx, 1];
        for (let j = J[0], rows = 0; j !== J[1]; j += J[2]) { if ((++rows & 15) === 0) yield; for (let i = I[0]; i !== I[1]; i += I[2]) { const n = used[j * nx + i]; if (n < 0 || !IN[j * nx + i]) continue;
          for (const [di, dj, w] of [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, 1.414], [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const m = used[jj * nx + ii]; if (m < 0) continue; const d = D[m] + w * st; if (d < D[n]) { D[n] = d; Z[n] = Z[m]; } } } } }   // swing-props: a yield every 16 rows
      for (let it = 0; it < 4; it++) for (let j = 1; j < ny - 1; j++) { if ((j & 31) === 31) yield; for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, n = used[q]; if (n < 0 || !IN[q]) continue; let s2 = 0, c = 0; for (const qq of [q - 1, q + 1, q - nx, q + nx]) { const m = used[qq]; if (m >= 0) { s2 += Z[m]; c++; } } Z[n] = Z[n] * .4 + s2 / c * .6; } }
      const SK = WK.filter(k => isSea(H, H.spec.layers[k])), SA = new Float32Array(V.length), GA = new Float32Array(V.length * 2), KA = new Float32Array(V.length * 2);
      // swing-props: the kind of each water (aK: x a pond, y a stream; neither: a lake). A stream is a line of water on the bed of its valley (or a
      // narrow line with no set level); a pond is still water under 1500 square metres; the rest are lakes
      const KIND = {}; for (const k of WK) { const L = H.spec.layers[k]; let len = 0; if (L.pts) for (let i = 1; i < L.pts.length; i++) len += Math.hypot(L.pts[i][0] - L.pts[i - 1][0], L.pts[i][1] - L.pts[i - 1][1]);
        const stream = !!L.pts && (L.level === 'bed' || (L.level == null && L.w <= 12)), area = L.pts ? L.w * len : L.poly ? 1e9 : Math.PI * L.rx * L.ry; KIND[k] = stream ? [0, 1] : area < 1500 ? [1, 0] : [0, 0]; }   // swing-atmosphere: the sea's cells, and the way out to sea (up the distance)
      yield; for (let n = 0; n < V.length; n++) { if ((n & 127) === 127) yield; let sea = false; for (const k of SK) if (H.wE(k, px[n], py[n]) < 1.15) { sea = true; SA[n] = 1; break; }
        let kk = -1; if (!sea) for (const k of WK) { const L = H.spec.layers[k]; if (L.pts && H.wE(k, px[n], py[n]) < 1.15) { const fl = H.wFlow(k, px[n], py[n]); F[n * 2] = fl[0]; F[n * 2 + 1] = fl[1]; kk = k; break; } }
        if (!sea && WK2) { if (kk < 0) { if (WK.length === 1) kk = WK[0]; else { let be = 1e9; for (const k of WK) { const e = H.wE(k, px[n], py[n]); if (e < be) { be = e; kk = k; } if (e < 1) break; } } }   // the water this vertex is in (the first that holds it)
          if (kk >= 0) { KA[n * 2] = KIND[kk][0]; KA[n * 2 + 1] = KIND[kk][1]; } }
        if (sea) { const q = V[n], i = q % nx, j = (q / nx) | 0, d = (ii, jj) => { if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return D[n]; const m = used[jj * nx + ii]; return m < 0 ? 0 : D[m]; };
          GA[n * 2] = d(i + 1, j) - d(i - 1, j); GA[n * 2 + 1] = d(i, j + 1) - d(i, j - 1); }
        if (D[n] > 3.5 && (n % 3 === 0)) H.wMesh.deep.push([px[n], py[n], Z[n], D[n]]); }
      const v = [], dA = [], fA = [], idx = [], mA = []; for (let n = 0; n < V.length; n++) { v.push(px[n], Z[n], -py[n]); dA.push(Math.min(1, Math.pow(Math.min(D[n], 7) / 7, .7) * 1.1)); fA.push(F[n * 2], F[n * 2 + 1]); mA.push(Math.min(D[n], 80)); }
      for (const c of cells) { const a = used[c[0]], b = used[c[1]], cc = used[c[2]], d = used[c[3]]; idx.push(a, cc, b, a, d, cc); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(dA, 1)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fA, 2)); g.setIndex(idx);
      g.setAttribute('aS', new THREE.BufferAttribute(SA, 1)); g.setAttribute('aM', new THREE.Float32BufferAttribute(mA, 1)); g.setAttribute('aG', new THREE.BufferAttribute(GA, 2)); g.setAttribute('aK', new THREE.BufferAttribute(KA, 2));
      { let sx = 0, sy = 0, sz = 0, c = 0; for (let n = 0; n < V.length; n++) if (!SA[n] && D[n] > 1) { sx += px[n]; sy += py[n]; sz += Z[n]; c++; } if (c) refC.set(sx / c, sy / c, sz / c); else refC.set(0, 0, -1e4); }   // the reflection's middle
      const m = new THREE.Mesh(g, waterMat); m.position.y = 0; m.renderOrder = 1; G.add(m); } }
  yield;
  // trees (v3j): the sim's three kinds (conifer, broadleaf, birch), drawn as the course's species (decor.js treeKit, treeStyle: Scots pine, oak,
  // beech, birch, spruce, larch, links scrub), three variants each, inside the sim's collider envelope. Near: full trees with limbs, roots and
  // clustered crowns; far: the same plan in low detail; cards past that. One instanced mesh per kind and variant, plus one for the soft
  // contact shadows. Positions and sizes are the sim's.
  const TH = THEMES[TK], trees = H.trees, mixT = TH.mix, hsh = i => { let x = Math.sin(i * 12.9898 + (H.spec.seed || 1) * 78.233) * 43758.5453; return x - Math.floor(x); };
  const kind = trees.map(t => t[4] || 0);   // species come from holes.js with the collider shape
  const STY = treeStyle(H), KIT = yield* treeKitSteps(3, STY), SUN = world.sunDir || new THREE.Vector3(.4, .8, .3), LD = QT.leafDetail | 0;   // swing-props: the kit per course style (cached in decor.js)
  const treeMat = amt => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U, UF, { uSun: { value: SUN }, uAmt: { value: amt } });
    s.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec2 uWDir; uniform float uGust; uniform float uAmt; uniform vec3 uCamP, uFoc; attribute float aLeaf; varying float vLeaf; varying float vFade; varying vec3 vTW;\n' + GUST_GLSL + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
  vLeaf = aLeaf;
  #ifdef USE_INSTANCING_COLOR
  vColor.xyz = mix(color.xyz, color.xyz * instanceColor.xyz, aLeaf);
  #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
  float ph = instanceMatrix[3].x * .21 + instanceMatrix[3].z * .17, hy = max(0., position.y - .2);
  float gs = mmGust(vec2(instanceMatrix[3].x, -instanceMatrix[3].z), uTime, vec2(uWDir.x, -uWDir.y), uWind) * uGust;   // swing-atmosphere: a gust crossing the hole
  float k = hy * hy * uAmt * (.35 + uWind + gs * 1.5) * (sin(uTime * (1.1 + uWind) + ph) * .6 + .5 + gs * .5);
  float fl = aLeaf * .012 * (.4 + uWind + gs * 2.) * sin(uTime * (3.1 + gs * 3.) + position.x * 9. + position.z * 7. + ph);   // leaf flutter
  transformed.x += uWDir.x * k / max(.5, length(instanceMatrix[0].xyz)) + fl; transformed.z += uWDir.y * k / max(.5, length(instanceMatrix[2].xyz)) + fl;
  { // v3o: canopies between the camera and Scout (or right at the lens) dither away so the view never sits inside a tree
    vec3 ic = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, cc = ic + vec3(0., length(instanceMatrix[1].xyz) * .6, 0.); float rr = length(instanceMatrix[0].xyz) * .9 + .4;
    vec3 ab = uFoc - uCamP; float tt = dot(cc - uCamP, ab) / max(dot(ab, ab), 1e-3), dd = length(uCamP + ab * clamp(tt, 0., 1.) - cc);
    float f = (1. - smoothstep(rr, rr * 1.6 + 1., dd)) * smoothstep(.0, .06, tt) * (1. - smoothstep(.9, 1., tt));
    f = max(f, 1. - smoothstep(rr + .5, rr + 3., length(cc - uCamP)));
    vFade = f * (aLeaf > .5 ? .94 : (length(cc - uCamP) < rr * .6 ? .94 : 0.)); }
  vTW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;   // swing-props: the leaf clumps follow the swaying crown`);
    // swing-props (Q.leafDetail): leaf clumps from a 3D noise in world space (1 or 2 octaves) that darken the gaps and lift the clumps, a ragged
    // crown edge (where a leaf mass turns away from the eye, the gaps open and show the sky), darker inner leaves on the back faces and a soft
    // rim on the sun side. All of it fades out from 60 to 170 m, so the far trees and the cards match the near trees as they change over
    s.fragmentShader = 'uniform vec3 uSun; varying float vLeaf; varying float vFade; varying vec3 vTW;\n' + (LD ? `float h21l(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnl(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21l(i), h21l(i + vec2(1., 0.)), f.x), mix(h21l(i + vec2(0., 1.)), h21l(i + 1.), f.x), f.y); }
float vn3(vec3 p){ return vnl(vec2(p.x + p.y * .71, p.z - p.y * .63)); }   // a cheap 3D look: 2D noise on a skewed plane through the crown
` : '') + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vFade > .01 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < vFade) discard;`).replace('#include <color_fragment>', `#include <color_fragment>
  float lcl = .5, lnr = 0.;
  ${LD ? `lnr = vLeaf * (1. - smoothstep(60., 170., length(vTW - cameraPosition)));
  if (lnr > .01) { lcl = vn3(vTW * 1.7)${LD > 1 ? ' * .6 + vn3(vTW * 4.3 + 7.) * .4' : ''}; diffuseColor.rgb *= mix(1., .76 + .4 * smoothstep(.2, .8, lcl), lnr); }` : ''}
  if (!gl_FrontFacing) diffuseColor.rgb *= mix(1., .62, vLeaf);   // the inside of the crown`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  ${LD ? `if (lnr > .01 && lcl < (pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.8) * .85 - .16) * lnr) discard;   // the ragged edge: gaps open where a leaf mass turns away` : ''}`).replace('#include <opaque_fragment>', `
  { vec3 vd = normalize(vViewPosition); float fr = pow(1. - abs(dot(normal, vd)), 2.5);
    vec3 sv = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float back = max(0., dot(-vd, sv) * .5 + .5), sunS = max(0., dot(normal, sv));
    outgoingLight += vLeaf * fr * (.18 + .3 * back + .32 * sunS) * diffuseColor.rgb * vec3(1.15, 1.2, .8); }   // rim / back-lit edges, a soft rim on the sun side
  #include <opaque_fragment>`); }; return m; };
  yield; const nearM = treeMat(.035), farM = treeMat(.02), N = trees.length, nearI = [], farI = [];
  for (let k = 0; k < 3; k++) { farI.push(new THREE.InstancedMesh(KIT.far[k], farM, N)); for (let v = 0; v < 3; v++) nearI.push(new THREE.InstancedMesh(KIT.near[k][v], nearM, N)); }
  for (const m of nearI) { m.castShadow = m.receiveShadow = !!world.shadows; }
  // swing-perf-3: the third level, flat cards for the far trees (one draw call; treeCards). aSp = the species, for the atlas cell
  const CARD = treeCards(world, KIT), cardG = CARD.geo.clone(), cardSp = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, N)), 1); cardG.setAttribute('aSp', cardSp);
  const cards = new THREE.InstancedMesh(cardG, CARD.mat, Math.max(1, N)); cards.frustumCulled = false; cards.name = 'trees-cards'; cards.setColorAt(0, new THREE.Color()); cards.count = 0; G.add(cards);
  const NEAR = world.Q.treeNear, FARC = world.Q.treeCard, VAR = Math.max(1, Math.min(3, world.Q.treeVariants || 3));
  for (const m of [...nearI, ...farI]) { m.frustumCulled = false; m.name = 'trees'; m.setColorAt(0, new THREE.Color()); G.add(m); }
  // contact shadows: a soft dark disc under each near tree, nudged away from the sun
  // swing-props: a darker core where the trunk and roots meet the ground, then the crown's soft shade
  const scv = document.createElement('canvas'); scv.width = scv.height = 64; { const x = scv.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31), A = world.shadows ? 1 : 1.35;
    g.addColorStop(0, `rgba(0,0,0,${.62 * A})`); g.addColorStop(.12, `rgba(0,0,0,${.42 * A})`); g.addColorStop(.32, `rgba(0,0,0,${.22 * A})`); g.addColorStop(.62, `rgba(0,0,0,${.1 * A})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const shG = new THREE.PlaneGeometry(1, 1); shG.rotateX(-Math.PI / 2); const shadows = new THREE.InstancedMesh(shG, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(scv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), N);
  shadows.frustumCulled = false; shadows.renderOrder = .5; shadows.name = 'tree-shadows'; G.add(shadows);
  const larchF = [], tCol = trees.map((t, i0) => { const i = t[6] != null ? t[6] * 7 + 1000 : i0, base = kind[i] === 0 && TH.larch && hsh(i + 17) < TH.larch && (larchF[i0] = 1) ? new THREE.Color(TH.leaf[Math.floor(hsh(i + 11) * 2)]).multiplyScalar(.85 + hsh(i + 5) * .25) : kind[i] === 0 ? new THREE.Color().setHSL((TH.pine ? TH.pine[0] : .31) + hsh(i + 7) * .05, TH.pine ? TH.pine[1] : .38, (TH.pine ? TH.pine[2] : .2) + hsh(i + 3) * .07) : new THREE.Color(TH.leaf[Math.floor(hsh(i + 11) * TH.leaf.length)]).multiplyScalar(.9 + hsh(i + 5) * .3); return desat(base.getStyle()).multiplyScalar(.94 + hsh(i0 + 13) * .12); });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), lighter = new THREE.Color(), FOGC = desat(T.fog), sx = -SUN.x / Math.max(.3, SUN.y), sz = -SUN.z / Math.max(.3, SUN.y);
  // swing-props: each tree's near shape (kind x 3 + variant). Arvenwald's larch (the gold share of the conifers) is variant 2, the spruce
  // the others; links trees turn so their lean points away from the sea (or one way on a course with no sea)
  const LARCH = STY === 'alpine' && TH.larch ? TH.larch : 0, LEE = STY === 'links' ? (world.cliff ? Math.atan2(-Math.cos(world.cliff.ang), -Math.sin(world.cliff.ang)) : .7) : null;
  const isLarch = i => !!larchF[i];   // the trees tCol painted gold
  const nearJ = trees.map((t, i) => { const k = kind[i]; if (k === 0 && LARCH) return isLarch(i) ? 2 : Math.floor(hsh(i + 2) * Math.max(1, VAR - 1)); return k * 3 + Math.floor(hsh(i + 2) * VAR); });
  const rotA = trees.map((t, i) => LEE != null ? LEE + (hsh(i + 1) - .5) * .7 : hsh(i + 1) * 6.28);
  // the contact shade by distance, with no step: under the tree where the shadow map draws the tree's own shadow (to 45 m), then moved
  // toward the sun's shadow and widened, to the far trees' blob by 115 m
  const shadeAt = (d, r, h) => { const a = world.shadows ? Math.min(1, Math.max(0, (d - 45) / 25)) : 1, b = Math.min(1, Math.max(0, (d - 70) / 45));
    return [r * 1.5 + (r * .8 + h * .08) * a + (r * .1 + h * .02) * b, .12 * a + .06 * b, 1 + .15 * b]; };
  // swing-props: fill the water's reflection row (refT): the banks and hills along each bearing from the water's middle, then the trees (a
  // round crown for a broadleaf, a point for a conifer), in their own colour, darker as a reflection is
  if (WRF && refC.z > -1e3) { const top = new Float32Array(RN), col = new Float32Array(RN * 3), bank = COL.rough[0].clone().lerp(COL.rough[1], .5).multiplyScalar(.5), wz = refC.z, tc = new THREE.Color();
    for (let b = 0; b < RN; b++) { const a = (b + .5) / RN * 6.2832 - Math.PI, dx = Math.cos(a), dy = Math.sin(a); col[b * 3] = bank.r; col[b * 3 + 1] = bank.g; col[b * 3 + 2] = bank.b;
      for (const d of [10, 16, 24, 34, 48, 66, 90, 125, 170, 240]) { const x = refC.x + dx * d, y = refC.y + dy * d; if (world.wetAt(x, y)) continue; const t = (H.hExact(x, y) - wz) / d; if (t > top[b]) top[b] = t; } }
    for (let i = 0; i < N; i++) { const t = trees[i], dx = t[0] - refC.x, dy = t[1] - refC.y, d = Math.hypot(dx, dy); if (d < 4 || d > 320) continue; const tt = (H.h(t[0], t[1]) + t[3] * .97 - wz) / d; if (tt <= 0) continue;
      const a = Math.atan2(dy, dx), sp = Math.atan(t[2] * .95 / d), b0 = Math.floor(((a - sp + Math.PI) / 6.2832) * RN), b1 = Math.ceil(((a + sp + Math.PI) / 6.2832) * RN); tc.copy(tCol[i]).multiplyScalar(.6);
      for (let bb = b0; bb <= b1; bb++) { const b = ((bb % RN) + RN) % RN, off = Math.abs(((bb + .5) / RN * 6.2832 - Math.PI) - a) / Math.max(sp, 1e-3); if (off > 1) continue;
        const v = tt * (kind[i] === 0 ? .55 + .45 * (1 - off) : .75 + .25 * Math.sqrt(1 - off * off)); if (v > top[b]) { top[b] = v; col[b * 3] = tc.r; col[b * 3 + 1] = tc.g; col[b * 3 + 2] = tc.b; } } }
    for (let b = 0; b < RN; b++) { refD[b * 4] = Math.min(255, col[b * 3] * 255); refD[b * 4 + 1] = Math.min(255, col[b * 3 + 1] * 255); refD[b * 4 + 2] = Math.min(255, col[b * 3 + 2] * 255); refD[b * 4 + 3] = Math.min(255, Math.max(0, top[b]) / .5 * 255); }
    refT.needsUpdate = true; }
  world.lodTrees = cam => { const cnt = new Array(9).fill(0), fc = [0, 0, 0]; let ns = 0, nc = 0; const cx = cam.position.x, cy = -cam.position.z, cz = cam.position.y;
    for (let i = 0; i < N; i++) { const t = trees[i], z = H.h(t[0], t[1]) - .08, d = Math.hypot(t[0] - cx, t[1] - cy), k = kind[i], r = t[2], h = t[3]; Q.setFromAxisAngle(V.set(0, 1, 0), rotA[i]);
      const [sr, o, sk] = shadeAt(d, r, h); M.compose(V.set(t[0] + sx * h * o, z + .12 + .13 * Math.min(1, Math.max(0, (d - 70) / 45)), -t[1] + sz * h * o), Q.identity(), SC.set(sr * sk, 1, sr)); shadows.setMatrixAt(ns++, M);
      M.compose(V.set(t[0], z, -t[1]), Q, SC.set(r, h, r)); lighter.copy(tCol[i]);
      if (d < NEAR) { const j = nearJ[i], m = nearI[j], ix = cnt[j]++; m.setMatrixAt(ix, M); m.setColorAt(ix, lighter); }
      else { const m = farI[k];   // v3n: distant trees get a cheap sun-offset blob (the shadow map only covers the near field)
        lighter.lerp(FOGC, Math.min(.5, (d - NEAR) / 900));
        // a card when far, and only for a low view (under about 27 degrees): from above, as in the flyby or the map, a card is edge-on
        if (d >= FARC && cz - z < d * .5) { cards.setMatrixAt(nc, M); cards.setColorAt(nc, lighter); cardSp.array[nc++] = k; } else { m.setMatrixAt(fc[k], M); m.setColorAt(fc[k]++, lighter); } } }
    nearI.forEach((m, j) => { m.count = cnt[j]; }); farI.forEach((m, j) => { m.count = fc[j]; }); shadows.count = ns; cards.count = nc; cardSp.needsUpdate = true;
    for (const m of [...nearI, ...farI, shadows, cards]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    world.lodStats = { near: cnt.reduce((a, b) => a + b, 0), far: fc[0] + fc[1] + fc[2], cards: nc }; };
  yield; // a ring of far trees outside the bounds (cheap backdrop)
  { const n = 260, m = new THREE.InstancedMesh(TH.mix[0] < .5 ? KIT.far[1] : KIT.far[0], farM, n); let s = 7, k = 0; m.name = 'trees-backdrop';
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const side = i % 4, x = side === 0 ? X0 - 20 - rnd() * 140 : side === 1 ? X1 + 20 + rnd() * 140 : X0 - 120 + rnd() * (X1 - X0 + 240), y = side >= 2 ? (side === 2 ? Y1 + 25 + rnd() * 120 : Y0 - 30 - rnd() * 80) : Y0 + rnd() * (Y1 - Y0);
      const h = 12 + rnd() * 9, sa = 3.5 + rnd() * 2.5, sb = 3.5 + rnd() * 2.5, cc = (TH.mix[0] < .5 || i % 4 === 0 ? desat(TH.leaf[i % TH.leaf.length]) : desat('#2E4F2C')).multiplyScalar(.75 + rnd() * .3);
      if (world.wetAt(x, y)) continue; M.compose(V.set(x, H.hExact(x, y) - .3, -y), Q, SC.set(sa, h, sb)); m.setMatrixAt(k, M); m.setColorAt(k++, cc); }   // none in the sea or a lake
    m.count = k; G.add(m); }
  // v3k: no grass geometry. Rough, fescue and turf come from the terrain shader and its tiling grass texture.
  // OB stakes along the bounds (white), tee markers
  { const st = []; for (let x = X0; x <= X1; x += 14) st.push([x, Y0 + .5], [x, Y1 - .5]); for (let y = Y0; y <= Y1; y += 14) st.push([X0 + .5, y], [X1 - .5, y]); for (let i = st.length - 1; i >= 0; i--) if (world.wetAt(st[i][0], st[i][1])) st.splice(i, 1);
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(.05, .05, .9, 5), new THREE.MeshLambertMaterial({ color: '#F4F1EA' }), st.length);
    st.forEach((p, i) => { M.compose(V.set(p[0], H.h(p[0], p[1]) + .45, -p[1]), Q, SC.set(1, 1, 1)); m.setMatrixAt(i, M); }); m.name = 'ob-stakes'; G.add(m); }
  yield; const _p1 = performance.now();
  yield* dressSteps(world, H, G, desat); yield;
  world.sAt = GR.sAt; world.look = COURSE_LOOK[courseOf(H)] || null; yield* atmosSteps(world, H, G, GR); yield;   // swing-atmosphere (atmos.js)
  if (typeof window !== 'undefined') window.__prof.holes.push({ id: H.id, terrainTrees: Math.round(_p1 - _p0), decor: Math.round(performance.now() - _p1) });
  yield; // pin and flag (the flag points down the wind and flutters faster in more wind)
  // v3m flag: a toy pin. Striped pole at the collider's size (r .0127 m, 2.13 m) with a ball cap; a cloth flag in the brand
  // orange with the hole number, waved in a vertex shader by the wind (droops in calm, streams and ripples faster in a breeze,
  // and points downwind), so it doubles as the wind cue. Casts a real shadow; game.js keeps a screen-space minimum size.
  // swing-landmarks-audio: the real courses fly their own flags: Augusta National the Masters yellow (a plain yellow cloth, the number in
  // Masters green, a white and yellow stick), The Lakes a navy club flag with gold bands and a white disc (white and navy stick); the rest keep the brand orange
  const FLC = { augusta: { st: '#F2CF1D', cl: '#FFE01A', bd: '#EDC80E', disc: null, tx: '#0E5A34', em: '#4A3E00', glow: [.3, .25, 0, .25, .22, 0] }, lakes: { st: '#1B2F66', cl: '#1A2F66', bd: '#D4AF37', disc: '#FFFFFF', tx: '#1A2F66', em: '#0A1430', glow: [.04, .06, .14, .06, .09, .22] },
    _: { st: '#E8452A', cl: '#FF5408', bd: '#E04000', disc: '#FFF6E8', tx: '#FF5408', em: '#3A1200', glow: [.23, .07, 0, .25, .1, .03] } }, FCK = String(H.spec.course || '').replace(/_front$/, ''), FL = FLC[FCK] || FLC._; world.flagStyle = FLC[FCK] ? FCK : 'brand'; world.flagGlow = FL.glow;   // game.js lifts the cloth's glow with distance in the flag's own colour
  const fl = new THREE.Group(), stc = document.createElement('canvas'); stc.width = 8; stc.height = 64; { const x = stc.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#FFFFFF' : FL.st; x.fillRect(0, i * 8, 8, 8); } }
  const stT = new THREE.CanvasTexture(stc); stT.colorSpace = THREE.SRGBColorSpace;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.0127, .0127, 2.13, 10), new THREE.MeshLambertMaterial({ map: stT, transparent: true, fog: false, emissive: '#222222' })); pole.position.y = 1.065; pole.castShadow = true; world.pole = pole;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), new THREE.MeshLambertMaterial({ color: '#FFD23A', emissive: '#4A3A00', fog: false })); cap.position.y = 1.075; pole.add(cap);
  const hn = (() => { const L = (typeof window !== 'undefined' && window.GolfHoles && window.GolfHoles.SPECS) || []; if (opts.label) return String(opts.label); if (opts.num) return String(opts.num); const G3 = window.V3; if (G3 && G3.R && G3.R.holes && G3.hi != null) { const r = G3.R.holes[G3.hi]; if (r === H.id || (r && r.id === H.id)) return String(G3.hi + 1); } const c = H.spec.course || 'scout', M = L.filter(q => (q.course || 'scout') === c && (!q.retired || q.id === H.id)) /* v9c: a retired hole (my2v2) does not shift the numbers */, i = M.findIndex(q => q.id === H.id); return i >= 0 ? String(i + 1) : 'MM'; })();   // v3o: number within the round (27 holes in the list now)
  const fc = document.createElement('canvas'); fc.width = 256; fc.height = 160; { const x = fc.getContext('2d'); x.fillStyle = FL.cl; x.fillRect(0, 0, 256, 160); x.fillStyle = FL.bd; x.fillRect(0, 0, 256, 10); x.fillRect(0, 150, 256, 10); x.fillRect(246, 0, 10, 160);
    if (FL.disc) { x.fillStyle = FL.disc; x.beginPath(); x.arc(118, 80, 52, 0, 6.283); x.fill(); } x.fillStyle = FL.tx; x.font = `900 ${hn.length > 1 ? 56 : 78}px Barlow, 'Barlow Condensed', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(hn, 118, 84);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 14, 160); }
  const fT = new THREE.CanvasTexture(fc); fT.colorSpace = THREE.SRGBColorSpace; fT.anisotropy = 4;
  const fg = new THREE.PlaneGeometry(.75, .48, 14, 4); fg.translate(.375, 0, 0);
  const FU = { uFT: { value: 0 }, uFW: { value: .3 }, uFO: { value: 0 } }, fmat = new THREE.MeshLambertMaterial({ map: fT, side: THREE.DoubleSide, fog: false, emissive: FL.em });
  const wave = `float fx = position.x / .75; float w = clamp(uFW, 0., 1.); float lay = 1. - clamp(uFO, 0., 1.); fx *= lay;
  transformed.y -= (1. - w) * fx * .26 + (1. - w) * fx * fx * .1;                      // droops in calm air
  transformed.x -= (1. - w) * fx * .12;
  transformed.z += sin(uFT * (4. + 9. * w) - fx * (5. + 4. * w)) * (.035 + .07 * w) * fx + sin(uFT * 7.3 - fx * 11. + position.y * 6.) * .015 * w * fx;`;
  fmat.onBeforeCompile = sh => { Object.assign(sh.uniforms, FU); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 sampledDiffuseColor = texture2D(map, gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y)); diffuseColor *= sampledDiffuseColor;');   // number reads right way round from both sides
 sh.vertexShader = 'uniform float uFT, uFW, uFO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wave); };
  const flag = new THREE.Mesh(fg, fmat); flag.position.y = 1.86; flag.castShadow = true; world.flagU = FU;
  const fdm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); fdm.onBeforeCompile = sh => { Object.assign(sh.uniforms, FU); sh.vertexShader = 'uniform float uFT, uFW, uFO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wave); }; flag.customDepthMaterial = fdm;
  // cup at true scale (108 mm hole = sim.js RC; the ball is 42.67 mm): dark hole, pale liner rim, soft shadow ring; not scaled with the flag
  // swing-perf-3: the four parts are one mesh (one draw call, was four), drawn in this order: shadow ring, hole, rim, liner
  const cup = new THREE.Group(); cup.add(flatParts([[new THREE.RingGeometry(.054, .1, 32), '#000', .28, .012], [new THREE.CircleGeometry(.054, 32), '#050505', 1, .016], [new THREE.RingGeometry(.054, .06, 32), '#F2F2EC', .8, .017], [new THREE.RingGeometry(.044, .054, 32), '#FFFFFF', 1, .018]], { depthWrite: false, depthTest: false }, 5));   // white liner and rim
  cup.position.copy(W(H.cup[0], H.cup[1], H.h(H.cup[0], H.cup[1]))); G.add(cup); world.cup = cup;
  fl.add(pole, flag); fl.position.copy(W(H.cup[0], H.cup[1], H.h(H.cup[0], H.cup[1]))); G.add(fl); world.flag = fl; world.flagCloth = flag; world.setFlagOut = out => { fl.userData.out = !!out; }; // game.js lifts it out and lays it by the cup for short putts (rules.flagOut)
  // slope arrows on the green (putting), downhill chevrons; longer = steeper
  { const pts = [], g = H.green; for (let x = g.x - g.rx - 3; x <= g.x + g.rx + 3; x += 1.25) for (let y = g.y - g.ry - 3; y <= g.y + g.ry + 3; y += 1.25) {
      const s = H.surf(x, y); if (s !== 'green' && s !== 'fringe') continue; const gr = H.grad(x, y), mm = Math.hypot(gr[0], gr[1]); if (mm < .003) continue;
      const L = Math.min(.95, .22 + mm * 9), ux = -gr[0] / mm, uy = -gr[1] / mm, z = H.h(x, y) + .035, b = W(x + ux * L / 2, y + uy * L / 2, z);
      pts.push(W(x - ux * L / 2, y - uy * L / 2, z), b, b, W(x + ux * L / 2 - (ux * .7 - uy * .5) * .22, y + uy * L / 2 - (uy * .7 + ux * .5) * .22, z), b, W(x + ux * L / 2 - (ux * .7 + uy * .5) * .22, y + uy * L / 2 - (uy * .7 - ux * .5) * .22, z)); }
    world.grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: .7 })); world.grid.visible = false; world.grid.material.opacity = 0; G.add(world.grid); } // replaced by the flowing-dot green read in game.js
  yield; // crowd near the green: simple people that bob; hidden when far (LOD)
  { const all = []; let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const c of H.crowd) for (let i = 0; i < c.n; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * c.r; all.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, rnd()]); }
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.24, .9, 3, 6), new THREE.MeshLambertMaterial({ color: '#ffffff' }), Math.max(1, all.length)), head = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshLambertMaterial({ color: '#D9A982' }), Math.max(1, all.length));
    const shirts = ['#F2EBE8', '#0A0805', '#3B6EA8', '#C94F3D', '#E8C547', '#5E8F5A', '#FF5408'];
    all.forEach((p, i) => body.setColorAt(i, desat(shirts[i % shirts.length]))); body.count = head.count = all.length; body.name = head.name = 'crowd'; G.add(body, head);
    world.crowd = { all, body, head, cheer: 0 }; }
  yield; // v4-art3: bird flocks (visual only, never read by the sim): one instanced mesh per hole, flocks that wheel, settle and scatter
  world.flock = world.sky.weather !== 'rain' && world.sky.time !== 'dusk' ? makeFlock(world, H, G) : null;   // the old flock is disposed at commit
  world.birdPoke = (x, y, r = 20, why = 'ball') => { if (world.flock) world.flock.poke(x, y, r, why); };
  return { H, G, world, commit() {
    const oldG = live.holeG; if (oldG) S.remove(oldG);
    if (live.flock && live.flock !== world.flock) live.flock.dispose(); if (live.atmos && live.atmos !== world.atmos && live.atmos.dispose) live.atmos.dispose(); if (live.splatTex && live.splatTex !== world.splatTex) for (const t of live.splatTex) t.dispose();
    if (oldG && oldG !== G) releaseHole(oldG, S, G);   // swing-engine-perf: all it made (above), not what the new hole shares
    HW.commit(); S.add(G); U.uRK.value = TG.rk != null ? TG.rk : 1; if (live.setMood) live.setMood(TK); skyToWater();
    if (typeof window !== 'undefined' && window.GolfAudio && window.GolfAudio.place) window.GolfAudio.place(live.atmos ? live.atmos.sound : null);   // the sea and the falls, placed for the sound
    return live; } };
}
// make a hole's scene in slices of time (6 ms each, then the frame goes on), while the hole-out card shows; then compile its new shaders
// (parallel, polled). takeHole(world, H) swaps it in: at once if it is ready, else after the rest of the slices (cb), never in one long task.
// One at a time: a new call drops the old one
export function stageHole(world, H, opts = {}) {
  if (!world || !H) return null; if (world.stage && world.stage.H === H && world.stage.num === opts.num) return world.stage; dropStage(world);
  const J = world.stage = { H, num: opts.num, it: holeSteps(world, H, opts), res: null, ready: false, cbs: [] };
  const R = world.renderer || (typeof window !== 'undefined' && window.__g3R);
  const done = () => { J.ready = true; for (const f of J.cbs.splice(0)) f(); };
  const step = () => { if (world.stage !== J || J.res) return; const t0 = performance.now();
    while (performance.now() - t0 < 6) { const r = J.it.next(); if (r.done) { J.res = r.value; setTimeout(pre, 0); return; } }
    setTimeout(step, 0); };
  // what the first frame of the new hole would do: the bounding spheres for the frustum test (31 ms on a 4x phone for the terrain) and the
  // splat textures' upload with their mipmaps. A few objects in each 6 ms slice
  const pre = () => { if (world.stage !== J) return; const L = []; J.res.G.traverse(o => { if (o.geometry) L.push(o); }); let n = 0, tx = 0; const tex = (J.res.world && J.res.world.splatTex) || [];
    const part = () => { if (world.stage !== J) return; const t1 = performance.now();
      while (performance.now() - t1 < 6 && (n < L.length || tx < tex.length)) { if (n < L.length) { const g = L[n++].geometry; if (!g.boundingSphere) g.computeBoundingSphere(); } else { try { if (R && R.initTexture) R.initTexture(tex[tx]); } catch (e) { /* uploads at its first draw */ } tx++; } }
      if (n < L.length || tx < tex.length) return setTimeout(part, 0); warm(); }; part(); };
  // the new hole's programs, linked in parallel before the swap (the lights and fog of the world's scene; hidden objects shown for it)
  // one object at a time in 6 ms slices (the whole group in one call was a 76 ms task on a 4x phone)
  const warm = () => { if (world.stage !== J) return; if (!R || !R.compile || !world.lastCam || (typeof location !== 'undefined' && /[?&]nowarm/.test(location.search))) return done();
    const objs = []; J.res.G.traverse(o => { if (o.material) objs.push(o); }); let mats = new Set(), n = 0;
    const part = () => { if (world.stage !== J) return; const t1 = performance.now();
      while (n < objs.length && performance.now() - t1 < 6) { const o = objs[n++], vis = o.visible; o.visible = true; try { const m = R.compile(o, world.lastCam, world.scene); if (m) m.forEach(x => mats.add(x)); } catch (e) { /* a program that cannot link here links at its first draw */ } o.visible = vis; }
      if (n < objs.length) return setTimeout(part, 0); poll(); };
    const t0 = performance.now(), poll = () => { if (world.stage !== J) return; try { if (mats) mats.forEach(m => { const p = R.properties.get(m), cp = p && p.currentProgram; if (!cp || !cp.isReady || cp.isReady()) mats.delete(m); }); } catch (e) { mats = null; }
      if (mats && mats.size && performance.now() - t0 < 4000) setTimeout(poll, 10); else done(); }; part(); };
  setTimeout(step, 0); return J;
}
// drop a staged hole that will not be taken (the menu, a new round, another hole): its geometry and its uploaded splat textures
export function dropStage(world) { const J = world && world.stage; if (!J) return; world.stage = null; if (J.taken || !J.res) return;
  const t = J.res.world.splatTex; if (t) for (const x of t) x.dispose(); releaseHole(J.res.G, world.scene); }
// swap in the staged hole: cb runs when it is in (at once when the stage is ready). Without a stage for H, the hole is built at once
export function takeHole(world, H, opts, cb) { const J = world.stage;
  if (!J || J.H !== H || J.num !== (opts && opts.num)) { dropStage(world); buildHole(world, H, opts); return cb && cb(); }
  const go = () => { if (world.stage !== J) return; world.stage = null; J.taken = true; J.res.commit(); cb && cb(); };
  if (J.ready) go(); else J.cbs.push(go); }

// flat parts (geometry in the xy plane, colour, opacity, height) laid on the ground as one mesh with a colour and alpha per vertex, drawn
// in the list's order: one draw call for a few overlays (the cup; game.js the aim ring)
export function flatParts(list, matOpts, order) { const pos = [], col = [], c = new THREE.Color();
  for (const [g0, hex, a, y] of list) { const g = (g0.index ? g0.toNonIndexed() : g0); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); c.set(hex); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c.r, c.g, c.b, a); } g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, transparent: true }, matOpts))); m.renderOrder = order; return m; }

// ---------- v4-art3: the world past the course ----------
// A low-poly ring from ~550 m to 3.2 km round the hole: rolling dunes by the sea (Saltmarsh), layered pine ridges (Heron Pines), wooded
// hills (Longwater and the parkland holes). Its inner rim sits just under the 20 m land mesh and rises past its square edge, so that edge
// is never seen; colour runs from the course rough into the far palette with noise, then fades into the sky's horizon haze (aerial
// perspective, its own fog) so the skyline meets the sky. A belt of instanced distant trees (one draw call) breaks up the middle distance.
// Visual only: never sampled by the sim.
// swing-art (golf-v3/art/COURSES.md): one look per course, on top of the hole's sky mood. el: the sun's height (degrees; the clear midday
// was 47 for all three); sun/hs/hg: light, sky-fill and ground-bounce tints with their weights; si/hi/ex: sun, fill and exposure factors;
// haze/hor: the fog and horizon tint (weight); fogN/fogF: fog distance factors; shadow: the shadow map size (a bigger texel is a softer
// edge with the soft PCF filter) and its strength; vig: the vignette edge; zen: the sky's top colour (weight zk); cover: cloud cover. Longwater: a low, warm autumn afternoon with long soft shadows
// in a golden haze. Saltmarsh: a low, cool, silver sea light (swing-atmosphere: 30 degrees), long pale shadows and a sea mist far off. Heron Pines: a soft warm
// late morning, the softest shadows, a warm haze in the pines. Visual only: the sim never reads it.
export const COURSE_LOOK = {
  scout: { el: 33, sun: '#FFC888', sk: .5, si: 1.02, hs: '#DED6C4', hk: .3, hg: '#6E5230', gk: .4, hi: .96, ex: .99, haze: '#ECD5B0', hk2: .6, hor: '#F4D6AA', hork: .5, zen: '#5A86BE', zk: .2, fogN: .75, fogF: .85, shadow: 1536, shI: .92, vig: 'rgba(60,32,8,.28)',
    g: [.08, .03, .04, 0, .02, .008, -.006], mist: .45, mistW: 1 },
  saltmarsh: { el: 30, sun: '#E4EEFF', sk: .32, si: 1.04, hs: '#B4CCE4', hk: .25, hg: '#6E7458', gk: .1, hi: 1.04, ex: 1.03, haze: '#D0DCE4', hk2: .55, hor: '#DAE6EE', hork: .5, zen: '#8EAACA', zk: .45, cover: .62, fogN: .8, fogF: .8, shadow: 2048, shI: .68, vig: 'rgba(18,40,62,.26)',
    g: [-.1, .05, -.025, 0, -.004, .006, .022] },   // swing-atmosphere: the sun lower (56 to 30 degrees), long silver light off the sea
  heron: { el: 41, sun: '#FFD49C', sk: .22, si: .97, hs: '#E6D6B8', hk: .2, hg: '#5E4636', gk: .15, hi: 1.02, ex: .99, haze: '#E6D3B4', hk2: .55, hor: '#EEDCC0', hork: .4, zen: '#2E62B4', zk: .35, cover: .22, fogN: .7, fogF: 1, shadow: 1024, shI: .8, vig: 'rgba(52,32,12,.28)',
    g: [.04, -.02, .03, 0, .018, .006, .02], mist: .6 },
  // swing-atmosphere: Arvenwald, cold clear mountain light: a high white sun, crisp dark shadows, a deep blue sky, a long clear view
  alpine: { el: 52, sun: '#F2F6FF', sk: .3, si: 1.05, hs: '#C4D8F0', hk: .3, hg: '#5E6A58', gk: .15, hi: 1, ex: 1.02, haze: '#DCE8F2', hk2: .45, hor: '#E2EEF8', hork: .45, zen: '#2458C0', zk: .3, cover: .3, fogN: 1.1, fogF: 1.15, shadow: 2048, shI: .95, vig: 'rgba(16,36,70,.24)',
    g: [.07, .06, -.03, 0, 0, .006, .028] },
  // swing-visuals: Augusta National, a clear Georgia spring afternoon: a warm gold sun through the pines, a green bounce off the lush turf,
  // cool blue-green shade under the trees (the shadow tint), a soft green-gold haze in the far pines; the greens and the white sand pop
  augusta: { el: 40, sun: '#FFE0B0', sk: .38, si: 1.03, hs: '#D4E2D6', hk: .25, hg: '#3E5A2A', gk: .35, hi: .98, ex: 1.0, haze: '#DCE4CC', hk2: .5, hor: '#E8EAD2', hork: .4, zen: '#2A62C0', zk: .3, cover: .22, fogN: .85, fogF: 1, shadow: 2048, shI: .88, vig: 'rgba(30,40,14,.26)',
    g: [.1, .05, .025, 0, -.004, .01, .02], mist: .3 },
  // swing-visuals: The Lakes, Sydney: high, bright coastal light (a neutral white sun, not the cool silver of the links mood it shares), a deep
  // Pacific-blue sky, crisp short shadows, a pale salt haze far off; the kikuyu and the bold sand stay bright without washing out
  lakes: { el: 56, sun: '#FFF4E2', sk: .45, si: 1.04, hs: '#C6DAEE', hk: .25, hg: '#7A7046', gk: .3, hi: 1.0, ex: .98, haze: '#D8E6EE', hk2: .5, hor: '#E2ECF2', hork: .45, zen: '#1E5CC8', zk: .4, cover: .28, fogN: 1, fogF: 1.1, shadow: 2048, shI: .92, vig: 'rgba(14,34,60,.22)',
    g: [.08, .06, .01, 0, -.006, .004, .026] } };
COURSE_LOOK.augusta_front = COURSE_LOOK.augusta; COURSE_LOOK.lakes_front = COURSE_LOOK.lakes;   // the front nines share their course's light
// g (swing-atmosphere): the colour grade [saturation, contrast, warmth, -, shadow tint r, g, b], all 0 = none; mist: ground mist in the hollows
// (atmos.js; the larger of this and the time of day's), mistW: only over the water
const courseOf = H => (H && H.spec && H.spec.course) || 'scout';
const FARP = { saltmarsh: { amp: 16, freq: 1.6, cols: ['#B3AB7C', '#9E9868', '#8A8A5C', '#6F7A52'], trees: 'gorse', tn: 380, ridge: 0 },
  heath: { amp: 70, freq: 1, cols: ['#5E6A48', '#455A44', '#3C4E42', '#566656'], trees: 'pine', tn: 900, ridge: 1 },
  lake: { amp: 85, freq: 1.1, cols: ['#5E7A42', '#6E7E44', '#8A7A40', '#4E6A40'], trees: 'broad', tn: 900, ridge: 0 },
  autumn: { amp: 85, freq: 1.1, cols: ['#7A7A40', '#8C6A38', '#5E7444', '#9A7E3E'], trees: 'broad', tn: 900, ridge: 0 },   // swing-art: Longwater's wooded hills in autumn: ochre, russet and late green
  // v6 alpine: the ring starts high (the course's mountain walls reach about 220 m) and climbs to snow peaks
  alpine: { amp: 240, freq: 1.3, cols: ['#5E6E50', '#6E7468', '#82847E', '#6A6C66'], trees: 'pine', tn: 600, ridge: 0, lift: 180, snow: 330 } };
function* farWorld(world, H, G, TK, B, COL) {
  const FP = FARP[TK === 'saltmarsh' ? 'saltmarsh' : TK === 'heath' ? 'heath' : TK === 'alpine' ? 'alpine' : courseOf(H) === 'scout' && !THEMES[TK].ground ? 'autumn' : 'lake'], T = THEMES[TK];
  const cx = (B[0] + B[1]) / 2, cy = (B[2] + B[3]) / 2, half = Math.max(B[1] - B[0], B[3] - B[2]) / 2, R0 = half + 520, R1 = 3200, NA = QT.farRing, NR = 14;
  const CL = world.cliff, seaC = CL && (T.back === 'sea' || T.back === 'cliffs') ? Math.PI / 2 - CL.ang : null;
  const n1 = (x, y) => Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.5) * Math.sin(y * 1.1 - x * .6) * .5 + .5;
  const fb = (x, y) => n1(x, y) * .55 + n1(x * 2.3 + 4, y * 2.1 - 1) * .3 + n1(x * 5.1 - 2, y * 4.7 + 3) * .15;
  const baseZ = H.hExact ? H.hExact(cx, cy) : 0, pos = [], col = [], idx = [], c = new THREE.Color(), rough = C(COL.rough[0]).lerp(C(COL.rough[1]), .5);
  const Z = (r, th) => { const u = (r - R0) / (R1 - R0), x = Math.cos(th) * r / 400, y = Math.sin(th) * r / 400; let h = fb(x * FP.freq, y * FP.freq);
    if (FP.ridge) { const band = Math.floor(u * 4); h = h * .6 + .4 * (band / 4) + .15 * n1(th * 9 + band * 3, band); }
    let z = -6 + Math.min(1, u * 6) * FP.amp * (.35 + h) * (1 + u * 1.2);
    if (seaC != null) { let d = Math.abs(((th - seaC + Math.PI * 3) % (Math.PI * 2)) - Math.PI); z = d < 1.15 ? -60 : d < 1.6 ? z * (d - 1.15) / .45 - 6 * (1.6 - d) / .45 : z; }
    return baseZ + z + (FP.lift || 0) * Math.min(1, u * 3 + .55); };
  for (let j = 0; j <= NR; j++) { if ((j & 3) === 3) yield; const u = Math.pow(j / NR, 1.6), r = R0 - 60 + (R1 - R0 + 60) * u;
    for (let i = 0; i <= NA; i++) { const th = i / NA * Math.PI * 2, x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r, z = Z(r, th); pos.push(x, z, -y);
      const k = fb(x / 300, y / 300), cc = FP.cols[Math.floor(k * 3.99)]; c.set(cc).lerp(C(FP.cols[(Math.floor(k * 3.99) + 1) % 4]), (k * 4) % 1 * .6);
      c.lerp(rough, Math.max(0, 1 - (r - R0 + 60) / 260)); if (z < baseZ - 20 && !FP.lift) c.set('#7FA0AA'); if (FP.snow) c.lerp(C('#F2F5F8'), Math.max(0, Math.min(1, (z - baseZ - FP.snow) / 70)) * (.75 + .25 * fb(x / 90, y / 90))); col.push(c.r, c.g, c.b); } }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, d = a + NA + 1, e = d + 1; if (seaC != null) { const th = (i + .5) / NA * Math.PI * 2, dd = Math.abs(((th - seaC + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (dd < 1.1) continue; } idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  yield; const SU = world.SU, m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }); const AU = { uHz: { value: SU ? SU.uHaze.value : C('#D8E0E8') }, uR: { value: new THREE.Vector2(R0 * .8, R1 * .95) } };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, AU); sh.vertexShader = 'varying vec3 vFW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'uniform vec3 uHz; uniform vec2 uR; varying vec3 vFW;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
 float dd = length(vFW.xz - cameraPosition.xz); float ap = pow(smoothstep(uR.x * .3, uR.y, dd), .7); float hf = 1. - smoothstep(0., 140., vFW.y - ${baseZ.toFixed(1)});   // aerial perspective + a little height fog in the valleys
 gl_FragColor.rgb = mix(gl_FragColor.rgb, uHz, clamp(ap * .35 + hf * .15 * ap, 0., 1.));`); };
  for (let k = 0; k < 3; k++) if (world['hill' + k]) world['hill' + k].visible = false;
  const ring = new THREE.Mesh(g, m); ring.frustumCulled = false; ring.renderOrder = -1; G.add(ring); world.farRing = ring;

  { // v4-art3: distant buildings, a few clusters sat on the ring (one merged mesh, fogged with the ring)
    let s2 = 31 + (H.spec && H.spec.seed || 0); const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647, all = [], NV = QT.farTowns;
    for (let v = 0; v < NV; v++) { const th = r2() * Math.PI * 2; if (seaC != null && Math.abs(((th - seaC + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 1.7) continue; const r = R0 + 80 + r2() * 420, x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
      const M4b = new THREE.Matrix4().compose(new THREE.Vector3(x, Z(r, th), -y), new THREE.Quaternion().setFromAxisAngle(UPV, th + Math.PI / 2), new THREE.Vector3(1.6, 1.6, 1.6));
      for (const q of village(TK, r2)) { q.applyMatrix4(M4b); all.push(q); } }
    if (all.length) { const vm = new THREE.Mesh(mergeParts(all), new THREE.MeshLambertMaterial({ vertexColors: true })); vm.frustumCulled = false; G.add(vm); world.farTown = vm; } }
  // distant tree belts: noise-clumped instances between the course edge and the ring (fogged by the scene fog like the near trees)
  yield; if (!FP.trees) return; const NT = Math.round(FP.tn * QT.farTreeK); let tg;
  if (FP.trees === 'pine') { tg = new THREE.ConeGeometry(2.4, 9, 6, 1); tg.translate(0, 5.5, 0); }
  else if (FP.trees === 'gorse') { tg = new THREE.SphereGeometry(1.6, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2); }
  else { tg = new THREE.IcosahedronGeometry(3.4, 0); tg.scale(1, .85, 1); tg.translate(0, 4.5, 0); }
  const tm = new THREE.MeshLambertMaterial({ color: '#ffffff' }), IM = new THREE.InstancedMesh(tg, tm, NT), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3();
  const pal = FP.trees === 'pine' ? ['#3A5038', '#2F4434', '#45583E'] : FP.trees === 'gorse' ? ['#5E6A3A', '#6E6E3E', '#55603A'] : (TK === 'lakeside' || TK === 'longwater' || H.id === 'longwater' ? ['#B0703A', '#C4943E', '#5E7A40', '#4E6A3A'] : ['#4E6E3A', '#5E7A40', '#46623A']);
  let n = 0, s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, hx = (x, y) => H.hExact ? H.hExact(x, y) : 0;
  for (let k = 0; k < NT * 6 && n < NT; k++) { if ((k & 511) === 511) yield; const th = rnd() * Math.PI * 2, r = half + 90 + Math.pow(rnd(), .8) * (R0 - half - 60), x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
    if (fb(x / 90, y / 90) < (FP.trees === 'gorse' ? .62 : .5)) continue; if (seaC != null && Math.abs(((th - seaC + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 1.3) continue; if (world.wetAt(x, y)) continue;
    if (x > B[0] - 25 && x < B[1] + 25 && y > B[2] - 25 && y < B[3] + 25) continue; const sc = .8 + rnd() * .7; V.set(x, hx(x, y) - .3, -y); Q.setFromAxisAngle(UPV, rnd() * 6.28); S3.set(sc, sc * (.85 + rnd() * .4), sc); M4.compose(V, Q, S3); IM.setMatrixAt(n, M4);
    c.set(pal[n % pal.length]).multiplyScalar(.85 + rnd() * .25); IM.setColorAt(n, c); n++; }
  IM.count = n; IM.frustumCulled = false; IM.name = 'trees-far'; G.add(IM); world.farTrees = IM; }
function densify(P, step) { const out = []; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } out.push(P[P.length - 1]); return out; }

// per frame: time, wind, flag, water, crowd, birds, mole, rain, tree LOD
const _fw = new THREE.Vector3(), _sf = new THREE.Vector3(), _cm = new THREE.Matrix4(), DEVCAM = typeof location !== 'undefined' && /devcam=/.test(location.search);   // swing-engine-perf: tick's scratch (no new vectors or matrices a frame)
export function tick(world, cam, dt, t, wind) {
  if (typeof window !== 'undefined' && window.__prof) { const n = performance.now(), l = window.__prof.last || n; window.__prof.last = n; if (n - l > 40 && window.__prof.spikes.length < 200) window.__prof.spikes.push([Math.round(n), Math.round(n - l)]); }
  UF.uCamP.value.copy(cam.position); { let sc = world._scout; if (!sc || !sc.parent) { sc = null; for (const ch of world.scene.children) if (ch !== world.holeG) ch.traverse(o => { if (!sc && o.isSkinnedMesh) sc = o; }); world._scout = sc; }
    if (sc) { sc.getWorldPosition(UF.uFoc.value); UF.uFoc.value.y += 1; } else cam.getWorldDirection(UF.uFoc.value).multiplyScalar(8).add(cam.position); }
  world.lastCam = cam; if (!world._warm) { world._warm = 1; loader(world, cam); }
  U.uTime.value = t; const mps = Math.hypot(wind[0], wind[1]); U.uWind.value = Math.min(1.4, mps / 7); if (mps > .01) U.uWDir.value.set(wind[0] / mps, -wind[1] / mps);
  if (world.wtex) { world.wtex.offset.x = t * .012 + wind[0] * t * .002; world.wtex.offset.y = t * .008 + wind[1] * t * .002; }
  if (typeof window !== 'undefined' && window.__devcam) { const d = window.__devcam; cam.position.set(d[0], d[1], d[2]); cam.lookAt(d[3], d[4], d[5]); }   // dev-only (shot scripts)
  // dev-only camera override: ?devcam=flag | scout | x,y,z,tx,ty,tz (world coords). Runs after the game's camera rig.
  if (DEVCAM) { const v = decodeURIComponent(location.search.match(/devcam=([^&]*)/)[1]); let P, L;
    if (v === 'flag' && world.flag) { world.flag.scale.setScalar(1); if (world.pole) world.pole.material.opacity = 1; L = world.flag.position.clone(); L.y += 1.55; const a = Math.atan2(wind[1], wind[0]) + 1.9; P = L.clone().add(new THREE.Vector3(Math.cos(a) * 3.2, .3, -Math.sin(a) * 3.2)); }
    else if (v === 'scout') { let sr = null; for (const ch of world.scene.children) ch.traverse(o => { if (!sr && o.isSkinnedMesh) sr = o; }); if (sr) { L = sr.getWorldPosition(new THREE.Vector3()); L.y += .6; P = L.clone().add(new THREE.Vector3(2.6, 2.4, 3.4)); } }
    else { const n = v.split(',').map(Number); if (n.length === 6) { P = new THREE.Vector3(n[0], n[1], n[2]); L = new THREE.Vector3(n[3], n[4], n[5]); } }
    if (P) { cam.position.copy(P); cam.lookAt(L); cam.updateMatrixWorld(); } }
  if (world.flag) { const fo = world.flag.userData.fo || 0; // v5: flagstick out / laid down (game.js fo 0..1): the cloth stops fluttering and lies flat on the grass, resumes when back in
    world.flagCloth.rotation.y = Math.atan2(wind[1], wind[0]) * (1 - fo) + Math.PI / 2 * fo; if (world.flagU) { world.flagU.uFO.value = fo; if (fo < 1) world.flagU.uFT.value = t; world.flagU.uFW.value = Math.min(1, .12 + mps / 8); } }
  if (world.shadows && world.sunLight) { const L = world.sunLight, fw = _fw; cam.getWorldDirection(fw); const gh0 = world.H ? world.H.h(cam.position.x, -cam.position.z) : 0, dd = Math.min(220, Math.max(8, (cam.position.y - gh0) / Math.max(.01, -fw.y))), hi = cam.position.y - gh0 > 15, tt = hi ? dd : Math.min(60, dd) * .35 + 4, E = hi ? Math.min(120, Math.max(42, Math.round(dd * .8 / 8) * 8)) : 42;
    { const sc = L.shadow.camera; if (sc.right !== E) { sc.left = sc.bottom = -E; sc.right = sc.top = E; sc.updateProjectionMatrix(); } }
    const f = _sf.copy(cam.position).addScaledVector(fw, tt), q = E * 2 / 2048 * 4; f.x = Math.round(f.x / q) * q; f.z = Math.round(f.z / q) * q; f.y = world.H ? world.H.h(f.x, -f.z) : 0;
    L.target.position.copy(f); L.position.copy(f).addScaledVector(world.sunDir, 300); L.target.updateMatrixWorld();
    if (!world._cs || t - world._cs > 1) { world._cs = t; for (const ch of world.scene.children) if (ch.isGroup && ch !== world.holeG) ch.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });   // Scout's root
      for (const ch of world.scene.children) if (ch !== world.holeG) ch.traverse(o => { if (o.isSkinnedMesh || (o.isMesh && o.geometry && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius < .1 && o.parent === world.scene)) o.castShadow = true;   // Scout and the ball
      if (o.isSkinnedMesh && !o.userData.rim && o.material && o.material.isMeshStandardMaterial !== undefined) { o.userData.rim = 1; const mt = o.material; mt.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.) * vec3(.22, .2, .16);\n#include <opaque_fragment>'); }; mt.needsUpdate = true; } }); } }
  if (world.crowd && world.crowd.all.length) { const C = world.crowd, cx = cam.position.x, cy = -cam.position.z, M = _cm, H = world.H; let n = 0; C.cheer = Math.max(0, C.cheer - dt * .35);
    for (const p of C.all) { if (Math.hypot(p[0] - cx, p[1] - cy) > 320) continue; const z = H.h(p[0], p[1]), hop = Math.max(0, Math.sin(t * (6 + p[2] * 3) + p[2] * 9)) * (.04 + C.cheer * .35);
      M.makeTranslation(p[0], z + .7 + hop, -p[1]); C.body.setMatrixAt(n, M); M.makeTranslation(p[0], z + 1.42 + hop, -p[1]); C.head.setMatrixAt(n, M); n++; }
    C.body.count = C.head.count = n; C.body.instanceMatrix.needsUpdate = C.head.instanceMatrix.needsUpdate = true; }
  if (world.flock) world.flock.step(dt, t, cam);
  if (world.atmos) world.atmos.step(dt, t, cam, wind);
  if (world.motes) world.motes.material.uniforms.uC.value.copy(cam.position);
  if (world.rain) { world.rain.position.set(cam.position.x, cam.position.y - 30 - ((t * 25) % 30), cam.position.z); }
  decorTick(world, t); if (world.fx) { world.fx.step(dt, cam); if (typeof innerWidth !== 'undefined') world.fx.resize(innerWidth, innerHeight); }
  if (world.lodTrees && (!world._lt || t - world._lt > .3)) { world._lt = t; world.lodTrees(cam); if (world.nearGrass) world.nearGrass(cam); }
}
// ---------- wildlife ----------
// The birds and small animals live in golf-v3/wildlife.js (swing-wildlife): ground flocks that rest, peck and walk, a scare along the
// whole ball path, a wave take-off and a wheel away, sound on the scatter. Presentation only: the sim never reads them.
function makeFlock(world, H, G) { return makeWildlife(world, H, G); }

// terrain material: Lambert + vertex colours, with procedural detail from world position: rough blades and clumps,
// cross-mown fairway grain, fine green grain and mower passes, sand grains with rake lines, a damp edge and a turf lip,
// darker wet banks at the shore. High frequencies fade with pixel footprint so distant ground does not shimmer.
// swing-perf-3: the tree cards (the third level of detail). The three species' low trees (decor.js treeKit far) are drawn once per world
// into an atlas (three cells, side on, their baked vertex colour, transparent round them); each far tree is a card in the atlas that turns
// about its upright axis to face the camera (in the vertex shader), sized by the tree's radius and height, tinted by its colour and fogged.
// The card's normal points up, so the sun and the sky light it as one mass. One draw call for every far tree of the hole
function treeCards(world, KIT) { if (KIT.cardKit) return KIT.cardKit;   // swing-props: one atlas per tree kit (per course style)
  const R = world.renderer || (typeof window !== 'undefined' && window.__g3R), CW = 256, CH = 128, X = 1.2, Y0 = -.05, Y1 = 1.15;
  const rt = new THREE.WebGLRenderTarget(CW * 3, CH, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  if (R) { const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-X, X, Y1, Y0, .1, 10), mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); cam.position.set(0, 0, 5);
    const prevRT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha(), prevAuto = R.autoClear, prevVP = new THREE.Vector4(); R.getViewport(prevVP);
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.autoClear = false;
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(KIT.far[k], mat); sc.add(m); rt.viewport.set(k * CW, 0, CW, CH); R.setRenderTarget(rt); R.render(sc, cam); sc.remove(m); }
    rt.viewport.set(0, 0, CW * 3, CH); R.setRenderTarget(prevRT); R.setClearColor(prevC, prevA); R.autoClear = prevAuto; R.setViewport(prevVP); mat.dispose(); }
  const geo = new THREE.PlaneGeometry(2 * X, Y1 - Y0); geo.translate(0, (Y1 + Y0) / 2, 0); { const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: .45, color: new THREE.Color().setScalar(.5) });   // .5: a card faces the sky, a low tree's leaves face every way; matched by eye mat.customProgramCacheKey = () => 'swing-tree-cards';
  mat.onBeforeCompile = s => { s.vertexShader = 'attribute float aSp;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vec2((vMapUv.x + aSp) / 3., vMapUv.y);\n#endif')
    .replace('#include <project_vertex>', `vec3 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, tcam = cameraPosition - ip; tcam.y = 0.; tcam = normalize(tcam + vec3(1e-5, 0., 0.));
  vec4 mvPosition = viewMatrix * vec4(ip + vec3(tcam.z, 0., -tcam.x) * position.x * length(instanceMatrix[0].xyz) + vec3(0., position.y * length(instanceMatrix[1].xyz), 0.), 1.);
  gl_Position = projectionMatrix * mvPosition;`); };
  return KIT.cardKit = { geo, mat, rt };
}
// v3k: a tileable, stylized grass texture (soft tufts and short strokes, drawn wrapped so it tiles) in place of blade geometry. Made once
// (it was drawn again for every hole: about 24 000 canvas strokes)
let GRASS_T = null;
function grassTex() { if (GRASS_T) return GRASS_T;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; { const x = cv.getContext('2d'); let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) { const cx = r() * 256, cy = r() * 256, rr = 10 + r() * 22, v = Math.round(100 + r() * 60); for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const g = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rr); g.addColorStop(0, `rgba(${v},${v},${v},.5)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(cx + ox - rr, cy + oy - rr, rr * 2, rr * 2); } }
    x.lineCap = 'round'; for (let i = 0; i < 2600; i++) { const cx = r() * 256, cy = r() * 256, L = 3 + r() * 7, a = -1.57 + (r() - .5) * 1.1, v = Math.round(r() < .5 ? 60 + r() * 40 : 160 + r() * 60); x.strokeStyle = `rgba(${v},${v},${v},.55)`; x.lineWidth = 1 + r() * 1.2;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.moveTo(cx + ox, cy + oy); x.lineTo(cx + ox + Math.cos(a) * L, cy + oy + Math.sin(a) * L); x.stroke(); } } }
  const GT = GRASS_T = new THREE.CanvasTexture(cv); KEEP.add(GT); GT.wrapS = GT.wrapT = THREE.RepeatWrapping; GT.anisotropy = 4; GT.colorSpace = THREE.NoColorSpace; return GT; }
// the ground types in the splat textures (three RGBA, in this order); the rough and out of bounds are what is left (the vertex colour).
// WK: each type's weights (mown, green, sand, rough) for the shader's grain, texture and edge effects
const SPLAT = ['fairway', 'tee', 'semi', 'fringe', 'green', 'bunker', 'pot', 'waste', 'path', 'fescue', 'water'];
const WKS = 'vec4(1,0,0,0), vec4(1,0,0,0), vec4(.45,0,0,.55), vec4(.8,.35,0,0), vec4(0,1,0,0), vec4(0,0,1,0), vec4(0,0,1,0), vec4(0,0,.6,.25), vec4(0), vec4(0,0,0,1), vec4(0)';
// swing-perf-3: the terrain material of one hole. The ground types come from its splat textures (GR.splat: each type's H.surf cells,
// blurred 1.5 m): each mask is cut at 0.5 with an edge one screen pixel wide, so the edges of the fairway, the fringe, the green, the
// rough and the sand are sharp at any distance (mipmaps far off) and follow the sim's own cells. Each type is coloured in the shader,
// with crisp mowing stripes on the fairway and tee (9 m) and the green (3 m). The rough and out of bounds keep the vertex colour (with the
// alpine scree and rock); aR lays the rock on the other types. world.Q.ground 'low' (quality.js, the phone tier) skips the fine grain
function terrainMat(world, GR) { const m = new THREE.MeshLambertMaterial({ vertexColors: true }), GT = grassTex(), SP = GR.splat, COL = GR.COL;
  const tex = SP.data.map(d => { const t = new THREE.DataTexture(d, SP.nx, SP.ny, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; });
  m.userData.splat = tex;
  const PA = SPLAT.map(k => COL[k][0].clone()), PB = SPLAT.map(k => COL[k][1].clone()), LOWQ = !!(world.Q && world.Q.ground === 'low'), WB = !!QT.wetBank;
  const SU = { uGT: { value: GT }, uS0: { value: tex[0] }, uS1: { value: tex[1] }, uS2: { value: tex[2] }, uSG: { value: new THREE.Vector4(SP.x0, SP.y0, SP.nx, SP.ny) }, uPA: { value: PA }, uPB: { value: PB } };
  const LIED = !!QT.lieDetail; m.customProgramCacheKey = () => 'swing-terrain-v4' + (LOWQ ? '-low' : '') + (LIED ? '-lie' : '') + (WB ? '-wb' : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, SU, LIED ? LIE_U : {}); s.vertexShader = 'attribute vec4 aR; attribute float aW; varying vec4 vR; varying float vW; varying vec3 vWP; varying vec3 vWN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = aR; vW = aW; vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = `uniform sampler2D uGT, uS0, uS1, uS2; uniform vec4 uSG; uniform vec3 uPA[11], uPB[11]; uniform float uRK; uniform float uCloud; uniform float uTime; uniform float uWind; uniform float uGust; uniform vec2 uWDir; varying vec4 vR; varying float vW; varying vec3 vWP; varying vec3 vWN;${LIED ? ' uniform vec4 uLie, uLieK;' : ''}
${GUST_GLSL}const vec4 WK[11] = vec4[11](${WKS});
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.03 + 7.1) * .3 + vn(p * 4.1 + 3.3) * .2; }
// bands (the odd ones of u), anti-aliased, as the old per-vertex stripes
float band(float u, float soft){ float v = u * .5, f = fract(v), d = abs(f - .75); d = min(d, 1. - d); float a = max(fwidth(v) * .75, soft); return 1. - smoothstep(.25 - a, .25 + a, d); }
vec4 cut(vec4 m){ vec4 a = fwidth(m) * .7 + .015; return smoothstep(.5 - a, .5 + a, m); }   // a mask cut at 0.5, one pixel soft
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vec2(vWP.x, -vWP.z); float fw = length(fwidth(p)); float nr = 1. - smoothstep(.04, .35, fw), md = 1. - smoothstep(.25, 2.5, fw);
  vec2 uv = (p - uSG.xy) * 2. / uSG.zw; float inR = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
  vec4 m0 = texture(uS0, uv) * inR, m1 = texture(uS1, uv) * inR, m2 = texture(uS2, uv) * inR;   // soft masks (fairway, tee, semi, fringe), (green, bunker, pot, waste), (path, fescue, water, -)
  vec4 a0 = cut(m0), a1 = cut(m1), a2 = cut(m2); a2.w = 0.;
  float tot = dot(a0, vec4(1.)) + dot(a1, vec4(1.)) + dot(a2, vec4(1.)); if (tot > 1.) { a0 /= tot; a1 /= tot; a2 /= tot; } float rW = max(0., 1. - tot);   // rW: the rough and out of bounds
  float kF = band((p.y + p.x * .25) / 9., .02), kG = band((p.y - p.x * .4) / 3., .05);
  float kR = uRK < 1. ? .5 + .38 * sin(p.x * .045 + p.y * .031 + sin(p.y * .02) * 2.) * sin(p.x * .027 - p.y * .039) : .5 + .5 * sin(p.x * .37 + p.y * .23) * sin(p.x * .11 - p.y * .19);
  float nz = 1. + .035 * sin(p.x * 1.9 + p.y * 2.7) + .03 * sin(p.x * .7 - p.y * 1.3);
  float A[11]; A[0] = a0.x; A[1] = a0.y; A[2] = a0.z; A[3] = a0.w; A[4] = a1.x; A[5] = a1.y; A[6] = a1.z; A[7] = a1.w; A[8] = a2.x; A[9] = a2.y; A[10] = a2.z;
  vec3 c = diffuseColor.rgb * rW, ty = vec3(0.); vec4 S = vec4(0., 0., 0., rW); float tw = 0.;
  for (int t = 0; t < 11; t++) { float w = A[t]; if (w <= 0.) continue; vec3 ci = mix(uPA[t], uPB[t], t <= 1 ? kF : t == 4 ? kG : kR); if (t <= 1 || t == 4) ci = mix((uPA[t] + uPB[t]) * .5, ci, 1.3);   /* swing-visuals: crisper mowing stripes */ if (t == 7 && mod(p.x * 7.1 + p.y * 3.3, 1.7) < .25) ci *= .82; if (t == 8) ci *= 1.12;
    ty += ci * w; S += WK[t] * w; tw += w; }
  c += mix(ty * nz, vR.rgb * tw, vR.a);
  float grS = m1.x + m0.w * .35, saS = m1.y + m1.z + m1.w * .6, moS = m0.x + m0.y + m0.z * .45 + m0.w * .8, pathW = A[8], waterW = A[10];   // soft: the bands at the edges
  float tot2 = max(.001, S.x + S.y + S.z + S.w); vec4 wv = S / max(1., tot2); float mo = wv.x, gr = wv.y, sa = S.z, ro = wv.w * (1. - vR.a * .78);
  c *= .93 + .14 * fbm(p * .04);                                                           // broad patchiness
  float bl = vn(vec2(p.x * 9., p.y * 2.2) + vn(p * .9) * 4.) * .55 + vn(vec2(p.x * 2.4, p.y * 11.)) * .45; float clump = smoothstep(.35, .75, fbm(p * .35));
  c *= mix(1., mix(.96, (.62 + .6 * bl) * (.82 + .3 * clump) * .9, uRK), ro * md); c = mix(c, c * vec3(1.1, 1.07, .78), ro * smoothstep(.55, .85, fbm(p * .11 + 9.)) * .55 * uRK);
${LOWQ ? '' : `  c *= 1. + mo * (nr * (vn(p * 7.) - .5) * .12 + md * (vn(p * 1.4) - .5) * .08 + nr * (h21(floor(p * 30.)) - .5) * .06);           // mown fairway grain
  c *= 1. + gr * (nr * (vn(p * 26.) - .5) * .09 + nr * (h21(floor(p * 60.)) - .5) * .05 + md * sin((p.x + p.y) * 2.4) * .016 + md * sin((p.x - p.y) * 2.4) * .01); // green grain + mower passes`}
  float collar = smoothstep(.06, .3, grS) * (1. - smoothstep(.45, .6, grS)) * (1. - gr); c = mix(c, c * vec3(.86, .92, .84) * (.92 + .16 * vn(vec2(p.x * 14., p.y * 3.))), collar * .55); // collar: a darker ring just off the green
  float cutB = smoothstep(.1, .3, moS) * (1. - smoothstep(.4, .55, moS)) * (1. - gr) * (1. - mo); c *= 1. - cutB * .1;                // first cut, on the rough side of the fairway edge
  float rim = smoothstep(.0, .06, saS) * (1. - smoothstep(.12, .3, saS)) * (1. - sa); c *= 1. + rim * .14;               // lit turf face above the lip
  float rk = sin(dot(p, vec2(.8, .6)) * 10. + vn(p * .45) * 6.) * .5 + .5, gn = h21(floor(p * 45.));
  vec3 sc = c * (1. + nr * (gn - .5) * .16 + md * (vn(p * 3.) - .5) * .08 + md * (rk - .5) * .2 * smoothstep(.75, 1., saS));
  sc = mix(sc, sc * vec3(.8, .78, .7), smoothstep(.95, .6, saS) * smoothstep(.45, .65, saS) * sa);     // damp, compacted edge, inside the sand
  c = mix(c, sc, sa);
  float lip = smoothstep(.12, .3, saS) * (1. - smoothstep(.36, .5, saS)) * (1. - sa); c = mix(c, vec3(.33, .27, .18) * (.8 + .4 * vn(p * 6.)), lip * .6); // turf lip / exposed soil, just outside the sand
  c *= .9 + .2 * fbm(p * .013 + 31.);  c = mix(c, c * vec3(1.06, 1.03, .86), smoothstep(.62, .9, fbm(p * .02 + 5.)) * .35 * (1. - gr));   // macro patches: drier and lusher areas
  vec2 wd = normalize(uWDir + vec2(.001)); float gust = sin(dot(p, wd) * .22 - uTime * (1.4 + uWind) + fbm(p * .05) * 5.) * .5 + .5;
  c *= 1. + ro * md * (gust * gust - .35) * (.07 + .07 * uWind);                                        // wind rolling through the rough
  { float gb = mmGust(p, uTime, vec2(uWDir.x, -uWDir.y), uWind) * uGust; c = mix(c, c * vec3(1.13, 1.12, 1.) + .012, gb * (ro * .55 + mo * .12) * md); }   // swing-atmosphere: a gust you can see, the grass bent pale
  float tR = texture2D(uGT, p * .17).r * .6 + texture2D(uGT, p * .083 + .37).r * .4, tF = texture2D(uGT, p * .9).r, tl = 1. - smoothstep(.15, 1.4, fw);
  c *= 1. + ro * (tR - .5) * (.38 * tl + .18) * (.45 + .55 * uRK) + (mo + gr * .4) * (tF - .5) * .22 * tl;                                   // tiled turf texture: soft tufts in the rough, fine grain in the mown grass
  float stp = smoothstep(-.25, .25, sin((p.x * .5 + p.y * .87) * .52)); c *= 1. + mo * (1. - gr) * md * (stp - .5) * .07;      // a second, faint mowing pass across the fairway
  c *= 1. - uCloud * smoothstep(.48, .68, fbm(p * .0045 + uTime * vec2(.006, .003) * 6.));          // cloud shadows sweeping over the ground
  { vec3 tn = normalize(cross(dFdx(vWP), dFdy(vWP))); if (tn.y < 0.) tn = -tn; float sl = 1. - tn.y;
    c *= 1. - smoothstep(.0, .35, sl) * .22;   // slopes read darker, like a painted relief
    c *= .94 + .12 * smoothstep(-.1, .2, dot(tn, normalize(vec3(.45, .78, -.43)))) * smoothstep(.02, .2, sl) + .06 * (1. - smoothstep(.02, .2, sl));
    { vec3 sn = normalize(vWN); float rl = clamp(dot(sn.xz, normalize(vec2(.45, -.43))) * 14., -.7, .7);   // swing-visuals: the green's and fairway's gentle slopes read in the shading (smooth vertex normals, exaggerated), for aiming and putting
      c *= 1. + rl * (gr * .1 + mo * .05) * md * (1. - smoothstep(.06, .2, sl)); } }
  c *= 1. - smoothstep(.5, .8, saS) * (1. - smoothstep(.85, 1., saS)) * .1 * sa;                                             // bunker-face occlusion
  c *= 1. - .22 * smoothstep(.3, .5, grS) * (1. - smoothstep(.5, .7, grS)) * md;                     // v3n: painted edge line round the green, on its edge
  c = mix(c, c * vec3(1.08, 1.02, .9), sa * .6);                                 // warmer toy sand
  c *= 1. - .25 * smoothstep(.38, .48, saS) * (1. - smoothstep(.5, .6, saS)) * md;                      // ink line at the bunker edge
  c = mix(c, c * vec3(.68, .7, .58), vW * .8 * (1. - waterW));                                          // damp bank band
${WB ? `  { float wm = m2.z * inR, wb = smoothstep(.1, .42, wm) * (1. - waterW);   // swing-props: the wet margin (darker, a little sheen) and a silt line where the ground meets the water
    c = mix(c, c * vec3(.6, .6, .54) * (.92 + .16 * vn(p * 2.2)), wb * .6); c = mix(c, vec3(.3, .27, .2) * (.82 + .3 * vn(p * 5.)), smoothstep(.36, .48, wm) * (1. - waterW) * .35); }` : ''}
  c = mix(c, c * (.94 + .1 * vn(p * 3.)) , pathW);                                          // path wear
${LIED ? LIE_GLSL : ''}  diffuseColor.rgb = c; }`); };
  return m; }

// v3o load smoothing: a cream overlay covers the first frames while every material is compiled up front
// (MMStudiosInfra.warm, so the shader link happens before the reveal, not in the first swing), then fades out.
// Later holes warm their new materials the same way right after buildHole.
function loader(world, cam) { if (typeof document === 'undefined') return; let el = document.getElementById('mmLoad');
  if (!el) { el = document.createElement('div'); el.id = 'mmLoad'; el.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;background:#F2EBE8;display:flex;align-items:center;justify-content:center;transition:opacity .6s;font:600 15px system-ui;color:#0A0805;letter-spacing:.08em';
    el.innerHTML = '<div style="text-align:center"><div style="width:120px;height:4px;border-radius:2px;background:#e3d9d2;overflow:hidden;margin:0 auto 12px"><div id="mmLoadB" style="height:100%;width:30%;background:#FF5408;transition:width .8s"></div></div>SCOUT SWING</div>'; document.body.appendChild(el); }
  const R = world.renderer || (typeof window !== 'undefined' && window.__g3R), done = () => { const b = document.getElementById('mmLoadB'); if (b) b.style.width = '100%';
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '0'; el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), 700); })); };
  const b = document.getElementById('mmLoadB'); if (b) b.style.width = '70%';
  Promise.race([warmUp(R, world.scene, cam), new Promise(r => setTimeout(r, 5000))]).then(done, done); }
export function warmHole(world) { const R = world.renderer || (typeof window !== 'undefined' && window.__g3R); if (R && world.lastCam) warmUp(R, world.scene, world.lastCam).catch(() => {}); }

// ---------- v4 flight visuals (presentation only, never read by the sim) ----------
// tracer: a screen-space ribbon along the drawn flight (constant ~3 px whatever the distance), white core with a soft warm
// edge, fading toward the tail; puffs: one pooled Points system for landing bursts that match the surface, plus a ring for water.
export function flightFx(world) { if (world.fx) return world.fx; const S = world.scene, NP = 1200;
  const pos = new Float32Array(NP * 2 * 3), prv = new Float32Array(NP * 2 * 3), nxt = new Float32Array(NP * 2 * 3), sd = new Float32Array(NP * 2), uu = new Float32Array(NP * 2), idx = [];
  for (let i = 0; i < NP; i++) { sd[i * 2] = -1; sd[i * 2 + 1] = 1; if (i < NP - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('prv', new THREE.BufferAttribute(prv, 3)); tg.setAttribute('nxt', new THREE.BufferAttribute(nxt, 3));
  tg.setAttribute('sd', new THREE.BufferAttribute(sd, 1)); tg.setAttribute('uu', new THREE.BufferAttribute(uu, 1)); tg.setIndex(idx); tg.setDrawRange(0, 0);
  const TU = { uRes: { value: new THREE.Vector2(390, 844) }, uW: { value: 3.2 }, uA: { value: 1 }, uCore: { value: new THREE.Color(1, 1, 1) }, uEdge: { value: new THREE.Color(1, .88, .66) } }; let TW = 1; // uCore, uEdge, TW: the equipped trail (collectibles.js); the default is the white core with the warm edge
  // v4-art2: the ribbon is built on the CPU each frame in world space, turned to face the camera, with a width scaled by distance so it
  // reads ~uW px on screen. The shader only transforms and shades (the old screen-space offset vanished on device, so it is gone).
  const tm = new THREE.ShaderMaterial({ uniforms: TU, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    vertexShader: `attribute float sd; attribute float uu; varying float vS; varying float vU; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); vS = sd; vU = uu; }`,
    fragmentShader: `uniform float uA; uniform vec3 uCore; uniform vec3 uEdge; varying float vS; varying float vU; void main(){ float e = abs(vS); vec3 col = mix(uCore, uEdge, smoothstep(.25, 1., e));
 float a = (1. - smoothstep(.6, 1., e)) * (.5 + .5 * vU) * uA; gl_FragColor = vec4(col, a); }` });
  let TP = null, TN = 0; const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  function build(cam) { if (!TP || !cam) return; const n = TN, k = 2 * Math.tan((cam.fov || 50) * Math.PI / 360) / Math.max(1, TU.uRes.value.y);
    for (let i = 0; i < n; i++) { _a.copy(TP[Math.max(0, i - 1)]); _b.copy(TP[Math.min(n - 1, i + 1)]); _d.subVectors(_b, _a); if (_d.lengthSq() < 1e-8) _d.set(1, 0, 0);
      const A = TP[i]; _v.subVectors(cam.position, A); const dist = Math.max(.3, _v.length()); _s.crossVectors(_d, _v).normalize(); const u = uu[i * 2], hw = TU.uW.value * (.6 + .4 * u) * dist * k * .5;
      for (let s2 = 0; s2 < 2; s2++) { const v = i * 2 + s2, sg = s2 ? 1 : -1; pos[v * 3] = A.x + _s.x * hw * sg; pos[v * 3 + 1] = A.y + _s.y * hw * sg; pos[v * 3 + 2] = A.z + _s.z * hw * sg; } }
    tg.attributes.position.needsUpdate = true; }
  const tracer = new THREE.Mesh(tg, tm); tracer.frustumCulled = false; tracer.renderOrder = 6; tracer.visible = false; S.add(tracer);
  // puffs
  const PN = 260, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pa = new Float32Array(PN), ps = new Float32Array(PN), P = [];
  for (let i = 0; i < PN; i++) P.push({ t: 9, life: 1, v: [0, 0, 0], sz: 1, a: 0, drag: 0, g: 9.81 });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.setAttribute('a', new THREE.BufferAttribute(pa, 1)); pg.setAttribute('s', new THREE.BufferAttribute(ps, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1) } },
    vertexShader: 'attribute float a; attribute float s; attribute vec3 color; varying float va; varying vec3 vc; uniform float px; void main(){ va = a; vc = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(px * s * 300. / -mv.z, 1., 48.); }',
    fragmentShader: 'varying float va; varying vec3 vc; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; gl_FragColor = vec4(vc, va * smoothstep(.5, .15, r)); }' });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false; S.add(pts);
  const ringM = new THREE.MeshBasicMaterial({ color: '#F4FAFA', transparent: true, opacity: 0, depthWrite: false, fog: false }), ring = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 40), ringM); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 5; S.add(ring);
  let pi = 0, live = 0, rt = 9; const col = new THREE.Color();
  // v4-splash: ripple rings on the water (a small pool: main rings + little ones where droplets fall back)
  const SK = QT.splashK, RP = [];
  for (let k = 0; k < Math.round(10 * SK); k++) { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48), new THREE.MeshBasicMaterial({ color: '#F4FBFC', transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 5; S.add(m); RP.push({ m, t: 9, d: 0, r0: .2, r1: 3, life: 1.6, a: .8 }); }
  let rpi = 0; const ripple = (x, y, z, o) => { const q = RP[rpi]; rpi = (rpi + 1) % RP.length; q.m.position.set(x, z + .04, y); q.t = -(o.delay || 0); q.r0 = o.r0; q.r1 = o.r1; q.life = o.life; q.a = o.a; q.m.visible = false; };
  const DROP = new Uint8Array(PN); let splY = -1e9, splash2 = 0;
  function emit(w, n, o) { for (let k = 0; k < n; k++) { const q = P[pi], i = pi; pi = (pi + 1) % PN; const an = Math.random() * 6.283, sp = o.sp * (.35 + Math.random() * .65), up = o.up * (.5 + Math.random() * .7);
      q.t = 0; q.life = o.life * (.7 + Math.random() * .6); q.v = [Math.cos(an) * sp + (o.dx || 0), up, Math.sin(an) * sp + (o.dz || 0)]; q.sz = o.sz * (.6 + Math.random() * .8); q.a = o.a; q.drag = o.drag || 0; q.g = o.g == null ? 9.81 : o.g; q.grow = o.grow || 0; DROP[i] = o.drop ? 1 : 0;
      pp[i * 3] = w.x + (Math.random() - .5) * (o.r || .1); pp[i * 3 + 1] = w.y + .02; pp[i * 3 + 2] = w.z + (Math.random() - .5) * (o.r || .1); col.set(o.c[k % o.c.length]); pc[i * 3] = col.r; pc[i * 3 + 1] = col.g; pc[i * 3 + 2] = col.b; } live = 3; pts.visible = true; }
  const FX = { splashOwned: true,
    tint(core, edge, w = 1) { TU.uCore.value.set(core).convertLinearToSRGB(); TU.uEdge.value.set(edge).convertLinearToSRGB(); TW = w; }, // the shader writes its colour as is: sRGB values
    tracer(pts3, w = 3.2) { w *= TW; if (!pts3 || pts3.length < 2) { tracer.visible = false; tg.setDrawRange(0, 0); TP = null; return; } const n = Math.min(NP, pts3.length), off = pts3.length - n;
      if (!TP) TP = []; for (let i = 0; i < n; i++) { const a = pts3[off + i]; (TP[i] || (TP[i] = new THREE.Vector3())).copy(W(a[0], a[1], a[2])); uu[i * 2] = uu[i * 2 + 1] = Math.pow(i / Math.max(1, n - 1), .7); }
      TN = n; tg.attributes.uu.needsUpdate = true; tg.setDrawRange(0, (n - 1) * 6); TU.uW.value = w; TU.uA.value = 1; tracer.visible = true; build(world._fxCam); },
    puff(x, y, surf, e = 1) { const H = world.H; if (!H) return; const z = H.h(x, y), w = W(x, y, z), k = Math.max(.35, Math.min(1.4, e));
      if (surf === 'bunker' || surf === 'pot' || surf === 'waste' || surf === 'sand') { emit(w, Math.round(26 * k), { c: ['#E8D7A6', '#DCC892', '#F1E4BE'], sp: 1.6 * k, up: 2.4 * k, life: .9, sz: .05, a: .95, r: .2 });
        emit(w, Math.round(10 * k), { c: ['#EADBB2'], sp: .5, up: .45, life: 1.6, sz: .35, a: .35, drag: 2, g: .4, grow: .8, r: .3 }); }
      else if (surf === 'water') { if (FX.splashOwned) return; emit(w, Math.round(30 * k), { c: ['#FFFFFF', '#E6F3F4', '#CFE6EA'], sp: 1.1 * k, up: 4.2 * k, life: .9, sz: .06, a: .95, r: .15 });
        ring.position.set(w.x, w.y + .03, w.z); ring.scale.setScalar(.2); ringM.opacity = .8; ring.visible = true; rt = 0; }
      else if (surf === 'rough' || surf === 'semi' || surf === 'fescue' || surf === 'heather' || surf === 'deep') { emit(w, Math.round(14 * k), { c: ['#6E8F45', '#8DA65A', '#5E7A3A', '#A79C68'], sp: 1 * k, up: 1.8 * k, life: .7, sz: .035, a: .9, r: .15 });
        emit(w, 4, { c: ['#C9C3A2'], sp: .3, up: .3, life: 1.1, sz: .22, a: .22, drag: 2, g: .2, grow: .6, r: .2 }); }
      else if (surf === 'path') emit(w, 8, { c: ['#CFC8B8'], sp: .6, up: .6, life: 1, sz: .18, a: .3, drag: 2, g: .3, grow: .7 });
      else emit(w, Math.round(5 * k), { c: ['#E9F0DA', '#D6E3BE'], sp: .5, up: .5, life: .8, sz: .12, a: .25, drag: 2, g: .3, grow: .7 }); },
    // v4-splash: a real splash scaled by impact speed and angle: crown of droplets, a white plume, mist, expanding ripples, droplets falling back with little rings
    splash(x, y, z0, vel) { const H = world.H; if (!H) return; if (QT.waterRings) U.uSpl.value.set(x, y, U.uTime.value, Math.max(.6, Math.min(1.5, Math.hypot(...(vel || [0, 0, 12])) / 18)));   // swing-props: rings in the water shader
      const z = Math.max(z0, H.h(x, y)), w = W(x, y, z), v = vel || [0, -12, -12], sp = Math.hypot(v[0], v[1], v[2]) || 10, k = Math.max(.6, Math.min(1.8, sp / 18)), hz = Math.hypot(v[0], v[1]), steep = Math.min(1, Math.abs(v[2]) / (hz + .01) / 1.4);
      const fx = hz > .1 ? v[0] / hz : 0, fy = hz > .1 ? v[1] / hz : 0, carry = (1 - steep) * 1.6 * k, nC = Math.round(44 * SK * k);
      splY = w.y; splash2 = Math.round(6 * SK);
      for (let j = 0; j < nC; j++) { const an = j / nC * 6.283 + Math.random() * .2, r = (1.4 + Math.random() * 1.6) * k;   // crown: a ring of droplets thrown up and out
        emit(w, 1, { c: ['#FFFFFF', '#E9F6F8', '#D4ECF0'], sp: 0, up: (3.2 + Math.random() * 2.4) * k * (.7 + .5 * steep), life: 1.4, sz: .2, a: 1, r: .5, dx: Math.cos(an) * r + fx * carry, dz: Math.sin(an) * r - fy * carry, drop: 1 }); }
      emit(w, Math.round(14 * SK), { c: ['#FFFFFF', '#F2FAFB'], sp: .35 * k, up: (5.5 + 3 * steep) * k, life: 1.1, sz: .45, a: .95, r: .12, drag: .6, grow: .9, dx: fx * carry * .4, dz: -fy * carry * .4 });   // plume
      emit(w, Math.round(8 * SK), { c: ['#EEF7F8'], sp: .7, up: 1.2 * k, life: 1.8, sz: 1.1, a: .35, drag: 2.2, g: .3, grow: 1.4, r: .4 });   // mist
      ripple(w.x, w.z, w.y, { r0: .3, r1: 3.6 * k, life: 1.9, a: .9 }); ripple(w.x, w.z, w.y, { r0: .2, r1: 2.6 * k, life: 1.7, a: .75, delay: .28 }); ripple(w.x, w.z, w.y, { r0: .15, r1: 1.7 * k, life: 1.5, a: .6, delay: .6 }); },
    step(dt, cam) { if (cam) world._fxCam = cam; if (tracer.visible) build(cam); dt = Math.min(dt, .05); if (live > 0) { live -= dt; let any = false;
        for (let i = 0; i < PN; i++) { const q = P[i]; if (q.t >= q.life) { pa[i] = 0; continue; } any = true; q.t += dt; const d = Math.exp(-q.drag * dt); q.v[0] *= d; q.v[2] *= d; q.v[1] = q.v[1] * d - q.g * dt;
          pp[i * 3] += q.v[0] * dt; pp[i * 3 + 1] += q.v[1] * dt; pp[i * 3 + 2] += q.v[2] * dt; if (DROP[i] && q.v[1] < 0 && pp[i * 3 + 1] < splY) { DROP[i] = 0; q.t = q.life; if (splash2 > 0 && Math.random() < .35) { splash2--; ripple(pp[i * 3], pp[i * 3 + 2], splY, { r0: .05, r1: .55, life: .8, a: .7 }); } } const f = q.t / q.life; pa[i] = q.a * (1 - f * f); ps[i] = q.sz * (1 + q.grow * f); }
        for (const k of ['position', 'a', 's', 'color']) pg.attributes[k].needsUpdate = true; if (!any) { pts.visible = false; live = 0; } else live = Math.max(live, .1); }
      for (const q of RP) { if (q.t >= q.life) { q.m.visible = false; continue; } q.t += dt; if (q.t < 0) continue; const f = q.t / q.life; q.m.visible = true; q.m.scale.setScalar(q.r0 + (q.r1 - q.r0) * (1 - (1 - f) * (1 - f))); q.m.material.opacity = q.a * (1 - f) * (1 - f); }
      if (ring.visible) { rt += dt; ring.scale.setScalar(.2 + rt * 2.2); ringM.opacity = Math.max(0, .8 - rt * .7); if (rt > 1.2) ring.visible = false; } },
    resize(w, h) { TU.uRes.value.set(w, h); } };
  world.fx = FX; return FX; }
