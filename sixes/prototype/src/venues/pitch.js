// v22 pitch + square + outfield (visual only; the sim never reads this).
// Reference: PITCH_REF.md. Per-venue character: config.venues[vid].pitchChar.
//  - pitch strip: procedural canvas (dry/green patches, worn ends, bowler footmarks, cracks, roller sheen),
//    hard edge kept so the strip reads clearly; crease lines stay separate crisp meshes in stadium.js
//  - square: mown rectangle with older used strips (faded creases, footmarks), soft alpha edge into outfield
//  - outfield: shader on the grass material (multi-scale colour, view-dependent mowing stripes, wind sheen,
//    micro blade detail up close, wear/patch map, per-venue dew sheen). Low quality drops wind + micro.
import * as THREE from 'three';

const DEF = { base: '#c9b27a', bare: '#b89a64', green: 0.2, dryPatch: 0.5, cracks: 0.4, crackLen: 0.7, footmarks: 0.7, ends: 0.7,
  sheen: 0.1, square: '#5a9a44', outfield: '#3d9a4a', stripeW: 3, stripe: 0.12, patch: 0.25, wear: 0.6, dew: 0.2, slopeShade: 0 };

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function noise2(seed) { // value noise + fbm, grid 256
  const r = rng(seed), P = new Float32Array(65536); for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; };
  return (x, y, oct = 4) => { let a = 0, f = 1, w = 0.5, t = 0; for (let o = 0; o < oct; o++) { a += n(x * f, y * f) * w; t += w; f *= 2.03; w *= 0.5; } return a / t; };
}
const hex = c => { const v = new THREE.Color(c); return [v.r * 255, v.g * 255, v.b * 255]; };
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;

/** Pitch strip texture. Pitch plane is W x L metres centred on origin, long axis = y. */
function pitchCanvas(P, W, L, SY, seed) {
  const pxm = 96, w = Math.round(W * pxm), h = 2048; // ~1 cm/px across, 1.1 cm/px along
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, N = noise2(seed);
  const base = hex(P.base), bare = hex(P.bare), grn = hex(P.grassTint || '#6f8a3c'), straw = hex('#c8b47a');
  const yOf = py => (0.5 - py / h) * L; // canvas row -> world y (row 0 = +y end)
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const x = (px / w - 0.5) * W, y = yOf(py), i = (py * w + px) * 4;
    const big = N(x * 0.9 + 3, y * 0.35, 3), mid = N(x * 3.5, y * 2.2, 3), fine = N(x * 28, y * 28, 2);
    // green: uneven live grass, mostly away from the worn ends, thicker toward the edges
    const edge = Math.abs(x) / (W / 2), endD = Math.min(Math.abs(y - SY), Math.abs(y + SY));
    let gr = clamp01((P.green * 1.6 + (mid - 0.5) * 1.4 + edge * 0.35 * P.green) * (0.4 + 0.6 * clamp01(endD / 4)));
    gr *= 0.6 + 0.8 * fine;
    // dry patches: lighter, bleached
    const dry = clamp01((big - 0.55 + P.dryPatch * 0.3) * 2.2) * P.dryPatch;
    // worn ends: around the creases + where batters stand + bowlers land (both ends, Test)
    const end = Math.exp(-Math.pow(endD - 1.0, 2) / 2.2) * P.ends;
    let r = mix(base[0], straw[0], dry * 0.5), gg = mix(base[1], straw[1], dry * 0.5), b = mix(base[2], straw[2], dry * 0.5);
    r = mix(r, bare[0], end * 0.7); gg = mix(gg, bare[1], end * 0.7); b = mix(b, bare[2], end * 0.7);
    r = mix(r, grn[0], gr * 0.55); gg = mix(gg, grn[1], gr * 0.55); b = mix(b, grn[2], gr * 0.55);
    // roller sheen: faint lengthwise bands + fine grain
    const band = Math.sin(x * Math.PI * 2 / 0.95) * P.sheen * 0.5 + (fine - 0.5) * 0.12;
    const k = 1.13 + band, lum = 0.3 * r + 0.59 * gg + 0.11 * b; // desaturate: broadcast pitches read pale, not orange
    d[i] = mix(r, lum, 0.38) * k; d[i + 1] = mix(gg, lum, 0.38) * k; d[i + 2] = mix(b, lum, 0.38) * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const R = rng(seed + 9), Y = y => (0.5 - y / L) * h, X = x => (x / W + 0.5) * w;
  // footmarks: bowler landing (outside/inside return crease) + follow-through scuffs, both ends; batter guard marks
  for (const sy of [1, -1]) {
    const crease = sy * (SY - 1.22);
    for (let k = 0; k < Math.round(70 * P.footmarks); k++) {
      const side = R() < 0.7 ? 1 : -1; // over the wicket (right-armers) dominate
      const fx = side * (0.35 + R() * 0.9), fy = crease - sy * (R() * 0.6 - 0.15);
      g.fillStyle = `rgba(${bare[0] * 0.72 | 0},${bare[1] * 0.68 | 0},${bare[2] * 0.6 | 0},${0.08 + R() * 0.16})`;
      g.beginPath(); g.ellipse(X(fx), Y(fy), 4 + R() * 6, 9 + R() * 12, R() * 0.6 - 0.3, 0, 6.283); g.fill();
    }
    for (let k = 0; k < Math.round(90 * P.footmarks); k++) { // follow-through rough (spinners' target)
      const fx = (R() < 0.7 ? 1 : -1) * (0.45 + R() * 0.75), fy = sy * (SY - 2.2 - R() * 3.0);
      g.fillStyle = `rgba(${bare[0] * 0.8 | 0},${bare[1] * 0.75 | 0},${bare[2] * 0.66 | 0},${0.05 + R() * 0.1 * P.footmarks})`;
      g.beginPath(); g.ellipse(X(fx), Y(fy), 3 + R() * 5, 6 + R() * 10, R() - 0.5, 0, 6.283); g.fill();
    }
    g.fillStyle = 'rgba(90,70,45,0.35)'; // batter's guard mark
    g.fillRect(X(-0.02), Y(-sy * (SY - 1.22)) - 22, 4, 26);
  }
  // cracks: branching random walks, more + longer on dry decks; mostly across the length (as clay shrinks)
  const nC = Math.round(220 * P.cracks);
  g.lineCap = 'round';
  for (let k = 0; k < nC; k++) {
    let x = (R() - 0.5) * W * 0.95, y = (R() - 0.5) * (L - 2);
    let a = (R() < 0.6 ? 0 : Math.PI / 2) + (R() - 0.5) * 1.2, len = (0.15 + R() * 0.9) * P.crackLen;
    g.strokeStyle = `rgba(55,40,25,${0.35 + R() * 0.4})`; g.lineWidth = 0.6 + R() * 1.4 * P.cracks;
    g.beginPath(); g.moveTo(X(x), Y(y));
    for (let s = 0; s < 14; s++) {
      a += (R() - 0.5) * 0.9; x += Math.cos(a) * len / 14; y += Math.sin(a) * len / 14;
      if (Math.abs(x) > W / 2 - 0.03) break; g.lineTo(X(x), Y(y));
      if (R() < 0.08) { g.stroke(); g.beginPath(); g.moveTo(X(x), Y(y)); a += (R() < 0.5 ? 1 : -1) * 1.1; }
    }
    g.stroke();
  }
  // a hairline darker edge so the strip edge reads cleanly against the square
  g.fillStyle = 'rgba(60,70,30,0.35)'; g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Square: mown block with older used strips either side of today's pitch; alpha fades into outfield. */
function squareCanvas(P, SW, SL, PW, SY, seed) {
  const s = 1024, c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d'), img = g.createImageData(s, s), d = img.data, N = noise2(seed + 3);
  const sq = hex(P.square), bare = hex(P.bare), straw = hex('#a8a060');
  const nStrips = Math.floor(SW / PW);
  for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
    const x = (px / s - 0.5) * SW, y = (0.5 - py / s) * SL, i = (py * s + px) * 4;
    const ex = clamp01((SW / 2 - Math.abs(x)) / 2.5), ey = clamp01((SL / 2 - Math.abs(y)) / 3.0);
    const fade = Math.pow(ex * ey, 0.8) * (0.85 + 0.3 * (N(x * 0.4, y * 0.4, 2) - 0.5));
    const strip = Math.round(x / PW), used = (strip !== 0 && Math.abs(strip) <= 3 && N(strip * 3.7, 9.1, 1) > 0.42) ? (0.35 + 0.65 * N(strip * 7.1, 1.3, 1)) : 0;
    const inStrip = clamp01((PW / 2 - Math.abs(x - strip * PW)) / 0.9) * (0.6 + 0.8 * N(x * 0.8, y * 0.6, 2)); // soft, broken strip edges
    const endD = Math.min(Math.abs(y - SY), Math.abs(y + SY));
    const worn = used * inStrip * Math.exp(-Math.pow(endD - 1.0, 2) / 3) * (0.5 + N(x * 2, y * 2, 3));
    const n = N(x * 1.5, y * 1.5, 3), f = N(x * 12, y * 12, 2);
    let r = sq[0] * (0.92 + 0.16 * n), gg = sq[1] * (0.92 + 0.16 * n), b = sq[2] * (0.92 + 0.16 * n);
    // used strips: slightly yellower (recovering), bare scuffed ends
    const rec = used * inStrip * 0.25; r = mix(r, straw[0], rec * 0.5); gg = mix(gg, straw[1], rec * 0.4); b = mix(b, straw[2], rec * 0.4);
    const wv = clamp01(worn) * 0.3; r = mix(r, bare[0], wv); gg = mix(gg, bare[1], wv); b = mix(b, bare[2], wv);
    const k = 0.94 + 0.12 * f; d[i] = r * k; d[i + 1] = gg * k; d[i + 2] = b * k; d[i + 3] = 255 * 0.32 * clamp01(fade);
  }
  g.putImageData(img, 0, 0);
  // faded old crease lines on used strips
  const X = x => (x / SW + 0.5) * s, Yp = y => (0.5 - y / SL) * s, R = rng(seed + 21);
  for (let k = -nStrips; k <= nStrips; k++) {
    if (k === 0 || Math.abs(k) > 3 || N(k * 3.7, 9.1, 1) <= 0.42) continue;
    g.strokeStyle = `rgba(235,235,225,${0.025 + R() * 0.03})`; g.lineWidth = 1.5; g.filter = 'blur(1.5px)';
    for (const sy of [1, -1]) {
      const yy = sy * (SY - 1.22); g.beginPath(); g.moveTo(X(k * PW - 0.9 - R() * 0.4), Yp(yy)); g.lineTo(X(k * PW + 0.9 + R() * 0.4), Yp(yy)); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Outfield wear/patch map (planar over the field): R = wear (bare/brown), G = patchiness, B = slope shade. */
function wearCanvas(P, E, SY, seed, fielders) {
  const s = 512, c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d'), N = noise2(seed + 7), img = g.createImageData(s, s), d = img.data;
  for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
    const x = (px / s - 0.5) * 2 * E, y = (0.5 - py / s) * 2 * E, i = (py * s + px) * 4;
    d[i] = 0; d[i + 1] = 255 * clamp01(N(x * 0.05, y * 0.05, 4) * 1.3 - 0.15); d[i + 2] = 255 * clamp01(0.5 + x / (2 * E) * P.slopeShade * 4); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'lighter';
  const X = x => (x / (2 * E) + 0.5) * s, Y = y => (0.5 - y / (2 * E)) * s, m = s / (2 * E);
  const spot = (x, y, rx, ry, a) => { const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), rx * m);
    gr.addColorStop(0, `rgba(${255 * a | 0},0,0,1)`); gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.save(); g.translate(X(x), Y(y)); g.scale(1, ry / rx); g.translate(-X(x), -Y(y)); g.fillStyle = gr; g.beginPath(); g.arc(X(x), Y(y), rx * m, 0, 6.283); g.fill(); g.restore(); };
  const W = P.wear;
  // bowlers' run-ups (both ends, mostly over the wicket) + umpire spots
  for (const sy of [1, -1]) {
    for (let k = 0; k < 14; k++) spot(0.9 + k * 0.03, sy * (SY + 2 + k * 1.7), 1.0, 1.6, 0.45 * W * (1 - k / 18));
    spot(-0.3, sy * (SY + 2.2), 0.9, 0.9, 0.35 * W);
  }
  // fielding positions from the live field plan (config.fielders, the list the sim spawns from; sim (x, y) -> world (x, -y)).
  // Close catchers stand still all day (deep wear); the ring walks in (elongated toward the bat). Ends swap each over -> mirrored, lighter.
  const plan = fielders && fielders.length ? fielders : [['keeper', 0, 13.2], ['slip', 2.4, 14], ['point', 21, 9], ['cover', 19, -6]];
  for (const [n, fx, fy] of plan) {
    const x = fx, y = -fy, d = Math.hypot(x, y), close = /keeper|slip|gully|short|silly/.test(n);
    const a = (close ? 0.6 : d > 40 ? 0.22 : 0.32) * W * 1.3, r = close ? 1.4 : 1.7;
    spot(x, y, r, close ? r * 0.8 : r * 1.4, a);
    spot(-x, -y, r, r, a * 0.45);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

/** Patch the outfield grass material (call AFTER lightmaps so the bake patch is kept). */
export function patchGrass(mat, P, opts) {
  const { lite = false, wearTex, E, sunDir } = opts;
  const prev = mat.onBeforeCompile;
  const U = { gTime: { value: 0 }, gWear: { value: wearTex }, gE: { value: E },
    gOut: { value: new THREE.Color(P.outfield) }, gP: { value: new THREE.Vector4(P.stripeW, P.stripe, P.patch, P.dew) },
    gSun: { value: sunDir.clone().normalize() } };
  mat.userData.grassU = U;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vGW; uniform float gTime; uniform sampler2D gWear; uniform float gE; uniform vec3 gOut; uniform vec4 gP; uniform vec3 gSun;
float gH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec2 wp = vGW.xy; vec3 V = normalize(cameraPosition - vGW); float dist = length(cameraPosition - vGW);
    vec4 wm = texture2D(gWear, wp / (2.0 * gE) + 0.5);
    // multi-scale colour: breaks texture tiling (2 octaves macro + venue base tint)
    float m1 = gN(wp * 0.035), m2 = gN(wp * 0.21 + 7.0);
#ifdef USE_MAP
    // anti-tiling: blend a second, rotated, larger-scale read of the grass map by macro noise
    vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.37 + vec2(0.31, 0.17);
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, uv2).rgb, smoothstep(0.3, 0.7, m1));
#endif
    vec3 col = diffuseColor.rgb * vec3(1.25, 1.12, 1.3); // v22b: restores the lift the old stripe overlay gave (matched to v21 captures); no green hue tint
    col *= 0.86 + 0.2 * m1 + 0.1 * m2;
    col = mix(col, col * vec3(1.12, 1.06, 0.72), wm.g * gP.z);          // dry / patchy
    col = mix(col, vec3(0.17, 0.14, 0.075), wm.r * 0.6);          // worn (fielders, run-ups)
    col *= 0.94 + 0.12 * wm.b;                                           // slope shading (London NW8)
    // mowing stripes: alternate mow direction along x; light/dark swaps with view direction (like broadcast)
    float sw = gP.x; float si = floor((wp.x + sw * 0.5) / sw + 0.15 * sin(wp.y * 0.05));
    float dirS = mod(si, 2.0) * 2.0 - 1.0;
    float view = dot(normalize(V.xy + 1e-4), vec2(0.0, 1.0));
    float edgeSoft = smoothstep(0.0, 0.08, abs(fract((wp.x + sw * 0.5) / sw + 0.15 * sin(wp.y * 0.05)) - 0.5) * 2.0);
    col *= 1.0 + gP.y * dirS * view * (0.75 + 0.25 * edgeSoft) * (0.9 + 0.2 * m2);
#ifndef GRASS_LITE
    // wind: soft sheen bands drifting across
    float wnd = gN(wp * 0.06 + vec2(gTime * 0.35, gTime * 0.12)) * gN(wp * 0.13 - vec2(gTime * 0.2, 0.0));
    col *= 1.0 + 0.09 * (wnd - 0.25);
    // micro blade detail fading in within ~12 m
    float near = 1.0 - smoothstep(4.0, 12.0, dist);
    float blade = gN(wp * vec2(38.0, 9.0)) * 0.6 + gN(wp * 85.0) * 0.4;
    col *= 1.0 + near * (blade - 0.5) * 0.28;
#endif
    // dew / leaf sheen toward the sun (grazing)
    vec3 Hh = normalize(gSun + V); float spec = pow(max(Hh.z, 0.0), 24.0) * (1.0 - wm.r);
    col += gP.w * spec * 0.12 * vec3(0.9, 0.95, 1.0);
    diffuseColor.rgb = col;
  }`);
  };
  const key0 = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.customProgramCacheKey = () => key0 + '|grass' + (lite ? 'L' : 'F');
  if (lite) mat.defines = { ...(mat.defines || {}), GRASS_LITE: 1 };
  mat.needsUpdate = true;
  return U;
}

/**
 * Build pitch strip + square + wear map. Returns { pitch, square, wearTex, P }.
 * stadium.js keeps the crisp crease meshes on top.
 */
export function buildPitchArea(world, C, vid, Q, V, pitchNor) {
  const P = { ...DEF, ...(C.venues?.[vid]?.pitchChar || {}) };
  const SY = C.stumpsY, W = 3.05, L = 20.12 + 2.6, E = C.boundaryR + 10;
  const seed = { subcontinent: 11, english: 3, aussie: 7 }[vid] || 5;
  const map = pitchCanvas(P, W, L, SY, seed);
  if (pitchNor) { pitchNor.wrapS = pitchNor.wrapT = THREE.RepeatWrapping; pitchNor.repeat.set(1, 4); }
  const pitchMat = Q.pbr
    ? new THREE.MeshStandardMaterial({ map, normalMap: pitchNor || undefined, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.9 - P.sheen * 0.6, metalness: 0 })
    : new THREE.MeshLambertMaterial({ map });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, L), pitchMat);
  pitch.position.z = 0.012; pitch.receiveShadow = Q.shadows; world.add(pitch); // no ground bake: the strip sat on the bake plane as an occluder
  const SW = 30, SL = 30;
  const square = new THREE.Mesh(new THREE.PlaneGeometry(SW, SL),
    new THREE.MeshLambertMaterial({ map: squareCanvas(P, SW, SL, W, SY, seed), transparent: true, depthWrite: false }));
  square.position.z = 0.009; square.receiveShadow = Q.shadows; square.userData.lmGround = true; world.add(square);
  const wearTex = wearCanvas(P, E, SY, seed, C.fielders);
  return { pitch, square, wearTex, P, E };
}
