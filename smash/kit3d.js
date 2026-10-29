// MM Studios kit: the tennis racquets and balls of Scout Smash, in the Scout Sixes kit style (spec: art/kit/KIT.md).
// Like the Sixes bats and balls: parody brands with original marks drawn in code (no real logos or trade dress), a livery
// atlas on a toon-shaded 3D model with an outline in a deep shade of the livery, and vector "hero" pictures for the menus.
// Visual only: the sim reads its physics from config.racquets and config.ball, never from here.
//
//   buildRacquet(THREE, id, opts)             -> Group in the prop-socket frame (grip centre at the origin, +Y to the head,
//                                                 +Z the hitting face). Replaces prop_racquet on Scout's hand_R_prop joint.
//   racquetHeroCanvas(id, W, H, strings)      -> canvas: face and side views for the kit menu
//   ballFor(surfaceKey, mode)                 -> the ball style for a venue ('practice' for drills and the ball machine)
//   ballMaterial(THREE, style, opts)          -> unlit in-game ball material with felt, seam and stamp (keeps the ball's contrast)
//   spinBall(mesh, ball, dt)                  -> turns the in-game ball with the sim's spin axis (speed capped so it never strobes)
//   createBallHero(THREE, container, opts)    -> a small lit WebGL ball for the menus (felt sheen, seam, stamp), like Sixes
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const FONT = 'Inter, "Helvetica Neue", Arial, system-ui, sans-serif';
const ASSETS = 'assets/kit/';

// ================================================================ racquets
// Colours avoid the ball's yellow-green and keep brand orange off the frame (Scout holds it: it must read against his fur).
export const RACQUET_LIVERY = {
  carrot100: { brand: 'CABBAGEHEAD', model: 'SPEED MP 100', mark: 'cabbage', frame: '#f0efe9', ink: '#17181d', accent: '#d8335f', bumper: '#26272c', grip: ['#e9e6de', '#d8335f'], beam: 0.023, line: '#5b5d66' },
  prohop97: { brand: 'WILSNOUT', model: 'PRO STALK 97', mark: 'stalk', frame: '#173d2b', ink: '#efe6cf', accent: '#c9a54a', bumper: '#0e2219', grip: ['#1c1a17', '#c9a54a'], beam: 0.0215, line: '#081a11' },
  burrow100: { brand: 'RABBOLAT', model: 'PURE HARE-O 100', mark: 'paw', frame: '#262a31', ink: '#f2f2ee', accent: '#1fb3a4', bumper: '#15171b', grip: ['#202228', '#1fb3a4'], beam: 0.026, line: '#0b0c0f' },
  ears110: { brand: 'PRANCE', model: 'HYPER NIBBLER 110', mark: 'prance', frame: '#8fc3e8', ink: '#13254a', accent: '#13254a', bumper: '#13254a', grip: ['#13254a', '#8fc3e8'], beam: 0.029, line: '#2c4f78' }
};
// the string bed shows the chosen strings: poly is grey, multifilament white, gut honey, hybrid gut mains with poly crosses
export const STRING_LOOK = { poly: { main: '#5a5e66', cross: '#5a5e66' }, multi: { main: '#efeadf', cross: '#efeadf' }, gut: { main: '#d6b06a', cross: '#d6b06a' }, hybrid: { main: '#d6b06a', cross: '#5a5e66' } };
const DEF_R = { name: 'Racquet', head: 100, length: 0.686, mains: 16, crosses: 19 };

// --- original marks (drawn at the size s; centred on cx, cy) ---
function mark(g, kind, cx, cy, s, col) {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col;
  if (kind === 'cabbage') {            // CABBAGEHEAD: a round cabbage, three leaf veins
    // a round head wrapped in leaves: the outer leaves as two bulges, the layers as cut arcs, the core as a solid heart
    g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); g.beginPath(); g.ellipse(-12, 3, 6, 9, 0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(12, 3, 6, 9, -0.3, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 2;
    for (const r of [10.5, 6.5]) { g.beginPath(); g.arc(0, 1, r, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
    g.beginPath(); g.moveTo(0, 13); g.lineTo(0, 2); g.stroke(); g.globalCompositeOperation = 'source-over';
  } else if (kind === 'prance') {      // PRANCE: a rabbit rearing up on its hind legs
    g.beginPath(); g.ellipse(0, 4, 7, 11, 0.35, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, -9, 5, 4.4, 0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(5, -20, 2.2, 7.5, 0.15, 0, 7); g.fill(); g.beginPath(); g.ellipse(9.5, -19, 2, 7, 0.55, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-5, 15, 7, 2.6, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(9, -1, 4.5, 1.8, -0.7, 0, 7); g.fill();
  } else if (kind === 'graze') {       // SLAZENGRAZER ball: a rabbit with its head down at a tuft of grass
    g.beginPath(); g.ellipse(-4, 0, 13, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(9, 5, 5.5, 4.5, 0.4, 0, 7); g.fill();
    g.beginPath(); g.ellipse(6, -6, 2, 7, -0.9, 0, 7); g.fill(); g.beginPath(); g.ellipse(9, -5, 1.9, 6.5, -0.5, 0, 7); g.fill();
    g.lineWidth = 1.6; for (const x of [14, 17, 20]) { g.beginPath(); g.moveTo(x, 12); g.lineTo(x - 1 + (x - 17) * 0.6, 3); g.stroke(); }
  } else if (kind === 'lop') {         // DUNLOPEAR ball: a lop-eared rabbit's head, ears hanging down
    g.beginPath(); g.ellipse(0, 0, 11, 10, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-12, 6, 3.4, 10, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(12, 6, 3.4, 10, -0.25, 0, 7); g.fill();
  } else if (kind === 'penne') {       // PENNE ARRABBIATA ball: two crossed penne quills (the rabbit hides in the name)
    for (const a of [-0.5, 0.5]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-15, -4); g.lineTo(11, -4); g.lineTo(15, 4); g.lineTo(-11, 4); g.closePath(); g.fill();
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.2; for (const x of [-6, 0, 6]) { g.beginPath(); g.moveTo(x - 2, -3); g.lineTo(x + 2, 3); g.stroke(); } g.globalCompositeOperation = 'source-over'; g.restore(); }
  } else if (kind === 'bun') {         // a round bun with two small ears (spare)
    g.beginPath(); g.ellipse(0, 4, 13, 9, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-5, -8, 2.6, 6, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, -8, 2.6, 6, 0.2, 0, 7); g.fill();
  } else if (kind === 'hare') {        // a hare's head in profile, two long ears (spare)
    g.beginPath(); g.ellipse(2, 6, 11, 9, 0.15, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-3, -12, 3.2, 11, -0.18, 0, 7); g.fill(); g.beginPath(); g.ellipse(4, -13, 3, 11, 0.22, 0, 7); g.fill();
    g.beginPath(); g.ellipse(12, 9, 4, 3.4, 0, 0, 7); g.fill();
  } else if (kind === 'stalk') {       // WILSNOUT: a carrot's three leaves rising out of a burrow arch
    g.lineWidth = 3.4; g.beginPath(); g.arc(0, 12, 12, Math.PI, 0); g.stroke();
    for (const [a, l] of [[-0.45, 15], [0, 19], [0.45, 15]]) { g.save(); g.translate(0, 10); g.rotate(a); g.beginPath(); g.ellipse(0, -l / 2, 3.2, l / 2, 0, 0, 7); g.fill(); g.restore(); }
  } else if (kind === 'paw') {         // RABBOLAT: a rabbit's paw print
    g.beginPath(); g.ellipse(0, 6, 9, 7.5, 0, 0, 7); g.fill();
    for (const [x, y] of [[-9, -5], [-3, -10], [4, -10], [10, -5]]) { g.beginPath(); g.ellipse(x, y, 3, 4.2, x * 0.03, 0, 7); g.fill(); }
  } else if (kind === 'leap') {        // a leaping hare (spare)
    g.beginPath(); g.ellipse(-2, 3, 13, 6, -0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(11, -4, 5, 4.2, -0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(11, -13, 2, 7.5, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(15.5, -11.5, 1.9, 7, 0.7, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-11, 6); g.quadraticCurveTo(-22, 11, -26, 4); g.lineTo(-23, 2); g.quadraticCurveTo(-17, 7, -11, 2); g.fill();
  } else if (kind === 'earsD') {       // a D with two ears (spare)
    g.lineWidth = 4; g.beginPath(); g.moveTo(-9, -8); g.lineTo(-9, 14); g.lineTo(-1, 14); g.arc(-1, 3, 11, Math.PI / 2, -Math.PI / 2, true); g.closePath(); g.stroke();
    g.beginPath(); g.ellipse(-6, -15, 2.4, 7, -0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(1, -15, 2.4, 7, 0.25, 0, 7); g.fill();
  } else {                             // Scout practice ball: two ears
    g.beginPath(); g.ellipse(-5, 0, 3.4, 12, -0.18, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, 0, 3.4, 12, 0.2, 0, 7); g.fill();
  }
  g.restore();
}
function text(g, t, x, y, size, weight, col, max, italic, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(t).width; if (max && w > max) g.scale(max / w, 1); g.fillStyle = col; g.fillText(t, 0, 0); g.restore();
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// racquet geometry numbers (metres): the head from config (square inches, aspect), a fixed handle, frame sizes per livery
// The string-bed centre stays where prop_racquet had it (0.48 m along +Y from the grip centre): the rig's contact warp aims
// that point at the ball (contact_point_gltf in scout_anims.json). So the head grows round a fixed centre, and the racquets
// come out 3-6% longer than config.length; config.length still drives the physics.
export const HEAD_CENTRE_Y = 0.48;
function shape(id, R) {
  const L = RACQUET_LIVERY[id] || RACQUET_LIVERY.carrot100, aspect = 1.32;
  const area = (R.head || 100) * 6.4516e-4, b = Math.sqrt(area / (Math.PI * aspect)), a = b * aspect;  // inner string bed half-sizes
  const fw = 0.0125, yc = HEAD_CENTRE_Y, butt = -0.05, top = yc + a + fw;                               // fw: frame width in the face plane
  const ac = a + fw / 2, bc = b + fw / 2;                                                               // frame centreline
  return { L, a, b, ac, bc, yc, fw, beam: L.beam, butt, top, yHandle: 0.085, yShaft: yc - ac * 0.93 - 0.075 };
}

// --- the frame livery atlas: u runs round the head from 12 o'clock, clockwise seen from the face; v round the profile:
//     [0, 0.25) outer wall, [0.25, 0.5) face, [0.5, 0.75) inner wall, [0.75, 1) back face
function frameAtlas(id, W = 2048, H = 128) {
  const L = RACQUET_LIVERY[id] || RACQUET_LIVERY.carrot100, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = L.frame; g.fillRect(0, 0, W, H);
  // a soft two-tone: the accent sweeps in toward the throat (u 0.5) on the walls
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0.32, L.frame + '00'); gr.addColorStop(0.44, L.accent); gr.addColorStop(0.56, L.accent); gr.addColorStop(0.68, L.frame + '00');
  g.globalAlpha = 0.85; g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.25); g.fillRect(0, H * 0.5, W, H * 0.25); g.globalAlpha = 1;
  // bumper guard over the top (u near 0 and 1): the outer wall and the edges of both faces
  g.fillStyle = L.bumper; for (const [x0, x1] of [[0, 0.11], [0.89, 1]]) { g.fillRect(x0 * W, 0, (x1 - x0) * W, H * 0.25); g.fillRect(x0 * W, H * 0.25, (x1 - x0) * W, H * 0.04); g.fillRect(x0 * W, H * 0.96, (x1 - x0) * W, H * 0.04); g.fillRect(x0 * W, H * 0.71, (x1 - x0) * W, H * 0.04); }
  // grommet holes along the inner wall
  g.fillStyle = 'rgba(0,0,0,0.55)'; for (let i = 0; i < 64; i++) { g.beginPath(); g.ellipse((i + 0.5) / 64 * W, H * 0.625, 3, 5, 0, 0, 7); g.fill(); }
  // keylines on both faces
  g.fillStyle = L.accent; g.fillRect(0, H * 0.3, W, 2); g.fillRect(0, H * 0.7, W, 2); g.fillRect(0, H * 0.8, W, 2);
  // the brand on both faces at 3 and 9 o'clock, the model on the outer wall at 4 and 8 o'clock
  for (const u of [0.25, 0.75]) for (const v of [0.375, 0.875]) { text(g, L.brand, u * W, v * H, H * 0.17, 900, L.ink, W * 0.16, true); mark(g, L.mark, (u + (u < 0.5 ? -0.1 : 0.1)) * W, v * H, 0.55, L.accent === L.frame ? L.ink : L.accent); }
  for (const u of [0.34, 0.66]) text(g, L.model, u * W, H * 0.125, H * 0.12, 800, L.ink, W * 0.14);
  return c;
}
// tileable grip wrap: diagonal ridges with a brand-colour stripe (as the Sixes bat grips)
function gripAtlas(id, W = 64, H = 128) {
  const L = RACQUET_LIVERY[id] || RACQUET_LIVERY.carrot100, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = L.grip[0]; g.fillRect(0, 0, W, H); const n = 6, st = H / n;
  for (let k = -1; k <= n + 1; k++) { const y = k * st;
    g.lineWidth = st * 0.5; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + st); g.stroke();
    g.lineWidth = st * 0.1; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(0, y + st * 0.3); g.lineTo(W, y + st * 1.3); g.stroke();
    g.lineWidth = st * 0.07; g.strokeStyle = L.grip[1]; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(0, y - st * 0.18); g.lineTo(W, y + st * 0.82); g.stroke(); g.globalAlpha = 1; }
  return c;
}
// the string bed over the head's bounding box: mains and crosses, and the brand stencil painted on the strings only
function stringAtlas(id, R, strings = 'poly', S = 512, thick = 1) {
  const L = RACQUET_LIVERY[id] || RACQUET_LIVERY.carrot100, sl = STRING_LOOK[strings] || STRING_LOOK.poly, c = canvas(S, Math.round(S * 1.32)), g = c.getContext('2d');
  const W = c.width, H = c.height, m = R.mains || 16, x = R.crosses || 19, lw = W * 0.0062 * thick;
  g.strokeStyle = sl.cross; g.lineWidth = lw; for (let i = 0; i < x; i++) { const y = (i + 0.5) / x * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = sl.main; g.lineWidth = lw * 1.1; for (let i = 0; i < m; i++) { const xx = (i + 0.5) / m * W; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, H); g.stroke(); }
  g.globalCompositeOperation = 'source-atop'; mark(g, L.mark, W / 2, H * 0.5, W / 40, L.accent === L.frame ? L.ink : (L.mark === 'stalk' && L.frame === '#173d2b' ? L.ink : L.accent));
  g.globalCompositeOperation = 'source-over';
  return c;
}

// toon material in the Smash look (two bands, shade 0.62, rim) plus a small stepped highlight for the glossy frame (Sixes kit)
const gradTex = THREE => { const t = new THREE.DataTexture(new Uint8Array([158, 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
function kitToon(THREE, map, o = {}) {
  const m = new THREE.MeshToonMaterial({ map, gradientMap: gradTex(THREE), transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side || THREE.FrontSide, depthWrite: !o.transparent });
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = { value: new THREE.Color(0xffd2b0) }; sh.uniforms.uSpec = { value: o.spec || 0 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uSpec;')
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float facing = abs(dot(normal, vd)); outgoingLight = mix(outgoingLight, uRim, step(facing, 0.3) * 0.25);
        float h = dot(normal, normalize(vec3(0.35, 0.55, 0.76))); outgoingLight += vec3(1.0) * smoothstep(0.955, 0.965, h) * uSpec; }
#include <opaque_fragment>`);
  };
  return m;
}
function hull(THREE, geo, color, w) {
  const g = geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  const m = mergeVertices(g, 1e-5); m.computeVertexNormals(); g.dispose();
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${w.toFixed(4)};`); };
  return new (THREE.Mesh)(m, mat);
}

// sweep a rounded-rectangle profile along a path in the XY plane (the face plane); the profile spans the in-plane normal and Z
function sweep(THREE, path, hw, hd, P, closed, u0 = 0, u1 = 1) {
  const pos = [], uv = [], idx = [], n = path.length, prof = [];
  for (let k = 0; k <= P; k++) { const a = k / P * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); prof.push([Math.sign(c) * Math.abs(c) ** 0.45, Math.sign(s) * Math.abs(s) ** 0.45, k / P]); }
  for (let i = 0; i < n; i++) {
    const p = path[i], q = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], o = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    let tx = q[0] - o[0], ty = q[1] - o[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;                                                                            // the profile's +r side (left of travel)
    const sc = p[2] || 1;
    for (const [r, z, v] of prof) { pos.push(p[0] + nx * r * hw * sc, p[1] + ny * r * hw * sc, z * hd * sc); uv.push(u0 + (u1 - u0) * i / (closed ? n : n - 1), v); }
  }
  const rows = n, cols = P + 1;
  for (let i = 0; i < rows - (closed ? 0 : 1); i++) { const j = (i + 1) % rows; for (let k = 0; k < P; k++) { const a = i * cols + k, b = j * cols + k; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  if (closed) { // close the u seam with a duplicate row (keeps the atlas from wrapping backwards)
    const base = pos.length / 3; for (let k = 0; k <= P; k++) { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); uv.push(u1, prof[k][2]); }
    for (let i = idx.length - P * 6; i < idx.length; i++) if (idx[i] < cols) idx[i] += base;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// an octagonal prism along Y (the handle and shaft), x and z half-sizes per end; uv wraps once round, v along the length
function octo(THREE, y0, y1, hx0, hz0, hx1, hz1, rows = 1) {
  const pos = [], uv = [], idx = [], K = 8;
  for (let r = 0; r <= rows; r++) { const t = r / rows, y = y0 + (y1 - y0) * t, hx = hx0 + (hx1 - hx0) * t, hz = hz0 + (hz1 - hz0) * t;
    for (let k = 0; k <= K; k++) { const a = (k + 0.5) / K * Math.PI * 2; pos.push(Math.cos(a) * hx / Math.cos(Math.PI / K), y, Math.sin(a) * hz / Math.cos(Math.PI / K)); uv.push(k / K, t); } }
  for (let r = 0; r < rows; r++) for (let k = 0; k < K; k++) { const a = r * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// One atlas per racquet and string setup, so the whole racquet is one mesh and one material:
//   rows 0-1/8: the frame livery; rows 1/8-1/4, first 1/16 of the width: one grip tile; rows 1/4-1: the string bed (aspect 1.32)
const STR_W = (aw, ah) => (ah * 0.75 / 1.32) / aw;
function kitAtlas(id, R, strings, W, H) {
  const c = canvas(W, H), g = c.getContext('2d');
  g.drawImage(frameAtlas(id), 0, 0, W, H / 8);
  const grip = gripAtlas(id); for (let x = 0; x < W / 16; x += H / 8) g.drawImage(grip, x, H / 8, H / 8, H / 8);
  g.drawImage(stringAtlas(id, R, strings, 512), 0, H / 4, STR_W(W, H) * W, H * 0.75);
  return c;
}
const TEX = new Map();
function texFor(THREE, key, make, setup) { if (TEX.has(key)) return TEX.get(key); const t = new THREE.CanvasTexture(make()); t.colorSpace = THREE.SRGBColorSpace; if (setup) setup(t); TEX.set(key, t); return t; }

// opts: { cfg (config.racquets entry), strings ('poly' | 'multi' | 'gut' | 'hybrid'), lod ('hi' | 'lo'), outline (true) }
export function buildRacquet(THREE, id, opts = {}) {
  const R = { ...DEF_R, ...(opts.cfg || {}) }, S = shape(id, R), L = S.L, lo = opts.lod === 'lo';
  const grp = new THREE.Group(); grp.name = 'racquet_' + id; grp.userData = { id, kit: true };
  const AW = lo ? 1024 : 2048, AH = AW / 2;
  const atlas = texFor(THREE, ['kit', id, opts.strings || 'poly', R.mains, R.crosses, AW].join('_'), () => kitAtlas(id, R, opts.strings, AW, AH), t => { t.anisotropy = 4; });
  // one material: the toon look, a small highlight, and the strings cut out by alpha (alpha to coverage keeps them soft far away)
  const mat = kitToon(THREE, atlas, { spec: 0.28, alphaTest: 0.04, side: THREE.DoubleSide }); mat.alphaToCoverage = true;
  // the head: one closed sweep round the ellipse, starting at 12 o'clock and running clockwise seen from the face (+Z)
  const N = lo ? 56 : 120, P = lo ? 8 : 12, ring = [];
  for (let i = 0; i < N; i++) { const s = i / N, a = s * Math.PI * 2; ring.push([S.bc * Math.sin(a), S.yc + S.ac * Math.cos(a), 1]); }
  const head = sweep(THREE, ring, S.fw / 2, S.beam / 2, P, true, 0, 1);
  // the throat: two arms from about 5 and 7 o'clock down into the shaft (an open throat), thinner than the head
  const arms = [];
  for (const sx of [-1, 1]) {
    const s0 = 0.5 - sx * 0.105, a0 = s0 * Math.PI * 2, p0 = [S.bc * Math.sin(a0), S.yc + S.ac * Math.cos(a0)], p2 = [sx * 0.009, S.yShaft], p1 = [p0[0] * 0.55, (p0[1] + p2[1]) / 2 + 0.01];
    const path = [], M = lo ? 10 : 20; for (let i = 0; i <= M; i++) { const t = i / M, u = 1 - t; path.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], 1 - 0.12 * t]); }
    arms.push(sweep(THREE, sx > 0 ? path.slice().reverse() : path, S.fw * 0.44, S.beam * 0.44, P, false, 0.46, 0.54));
  }
  // the shaft (frame colour) and the flared butt (bumper colour) sample plain areas of the frame atlas, so the head, the throat,
  // the shaft and the butt are one mesh: a racquet costs 5 draw calls with its outline (frame, grip, strings, two hulls)
  const shaftGeo = octo(THREE, S.yHandle, S.yShaft + 0.012, 0.0135, S.beam * 0.42, 0.0105, S.beam * 0.4, 1);
  const buttGeo = octo(THREE, S.butt, S.butt + 0.008, 0.0172, 0.0148, 0.0172, 0.0148, 1);
  const pin = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; };
  const frameGeo = mergeGeometries([head, ...arms, pin(shaftGeo, 0.2, 0.52), pin(buttGeo, 0.05, 0.12)]); [head, ...arms, shaftGeo, buttGeo].forEach(g => g.dispose());
  const remap = (geo, fn) => { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) { const [u, v] = fn(a.getX(i), a.getY(i)); a.setXY(i, u, v); } return geo; };
  remap(frameGeo, (u, v) => [u, 0.875 + v * 0.125]);
  const handleGeo = remap(octo(THREE, S.butt + 0.008, S.yHandle, 0.0162, 0.0138, 0.0152, 0.0128, 6), (u, v) => [u / 16, 0.75 + ((v * 3) % 1) * 0.125]);
  // the string bed: an ellipse in the face plane, transparent between the strings
  const shapeE = new THREE.Shape(); shapeE.absellipse(0, S.yc, S.b, S.a, 0, Math.PI * 2, false, 0);
  const strGeo = new THREE.ShapeGeometry(shapeE, lo ? 24 : 48), sp = strGeo.attributes.position, suv = strGeo.attributes.uv, sw = STR_W(AW, AH);
  for (let i = 0; i < sp.count; i++) suv.setXY(i, (sp.getX(i) + S.b) / (2 * S.b) * sw, (sp.getY(i) - S.yc + S.a) / (2 * S.a) * 0.75);
  const solid = mergeGeometries([frameGeo, handleGeo]), all = mergeGeometries([solid, strGeo]);
  frameGeo.dispose(); handleGeo.dispose(); strGeo.dispose();
  const racquet = new THREE.Mesh(all, mat); racquet.name = 'racquet'; grp.add(racquet);
  if (opts.outline !== false) { const h = hull(THREE, solid, new THREE.Color(L.line), opts.outlineW ?? 0.0028); h.name = 'racquet_outline'; grp.add(h); }
  solid.dispose();
  grp.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  grp.userData.tris = () => { let n = 0, c = 0; grp.traverse(o => { if (o.isMesh) { n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; c++; } }); return { tris: Math.round(n), calls: c }; };
  grp.userData.dispose = () => grp.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (!o.material.map) o.material.dispose(); } });
  return grp;
}

// ---------------- the kit-menu picture: face and side views, vector-crisp at any size (as batHeroCanvas in Sixes) ----------------
export function racquetHeroCanvas(id, W = 240, H = 380, strings = 'poly', cfg = {}) {
  const R = { ...DEF_R, ...cfg }, S = shape(id, R), L = S.L, c = canvas(W, H), g = c.getContext('2d');
  const k = (H - 34) / (S.top - S.butt), fx = W * 0.4, ex = W * 0.84, Y = y => 14 + (S.top - y) * k;   // metres -> px, top down
  const shadow = fn => { g.save(); g.shadowColor = 'rgba(20,14,8,0.32)'; g.shadowBlur = 10; g.shadowOffsetY = 5; fn(); g.restore(); };
  const ell = (rx, ry, keep) => { if (!keep) g.beginPath(); g.moveTo(fx + rx * k, Y(S.yc)); g.ellipse(fx, Y(S.yc), rx * k, ry * k, 0, 0, Math.PI * 2); };
  // --- face view ---
  // throat arms and shaft first (under the head)
  const arm = sx => { const s0 = 0.5 - sx * 0.105, a0 = s0 * Math.PI * 2, x0 = S.bc * Math.sin(a0), y0 = S.yc + S.ac * Math.cos(a0);
    g.beginPath(); g.moveTo(fx + x0 * k, Y(y0)); g.quadraticCurveTo(fx + x0 * 0.55 * k, Y((y0 + S.yShaft) / 2 + 0.01), fx + sx * 0.009 * k, Y(S.yShaft)); };
  shadow(() => { for (const sx of [-1, 1]) { arm(sx); g.strokeStyle = L.frame; g.lineWidth = S.fw * 0.9 * k; g.lineCap = 'round'; g.stroke(); } });
  for (const sx of [-1, 1]) { arm(sx); g.strokeStyle = L.accent; g.lineWidth = S.fw * 0.25 * k; g.stroke(); }
  const shaftX = 0.0135 * k;
  shadow(() => { g.fillStyle = L.frame; g.beginPath(); g.moveTo(fx - 0.0105 * k, Y(S.yShaft + 0.012)); g.lineTo(fx + 0.0105 * k, Y(S.yShaft + 0.012)); g.lineTo(fx + shaftX, Y(S.yHandle)); g.lineTo(fx - shaftX, Y(S.yHandle)); g.closePath(); g.fill(); });
  text(g, L.model, fx, Y((S.yHandle + S.yShaft) / 2), Math.max(6, 0.009 * k), 800, L.accent === L.frame ? L.ink : L.accent, (S.yShaft - S.yHandle) * k * 0.9, false, -Math.PI / 2);
  // handle with the grip pattern, then the butt
  const hw = 0.0162 * k, hy0 = Y(S.yHandle), hy1 = Y(S.butt);
  shadow(() => { g.fillStyle = L.grip[0]; g.fillRect(fx - hw, hy0, hw * 2, hy1 - hy0); });
  g.save(); g.beginPath(); g.rect(fx - hw, hy0, hw * 2, hy1 - hy0); g.clip(); const pat = g.createPattern(gripAtlas(id), 'repeat');
  g.setTransform(hw * 2 / 64, 0, 0, hw * 2 / 64, fx - hw, hy0); g.fillStyle = pat; g.fillRect(0, 0, 64, (hy1 - hy0) * 64 / (hw * 2)); g.setTransform(1, 0, 0, 1, 0, 0);
  const hg = g.createLinearGradient(fx - hw, 0, fx + hw, 0); hg.addColorStop(0, 'rgba(0,0,0,.4)'); hg.addColorStop(0.42, 'rgba(255,255,255,.14)'); hg.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = hg; g.fillRect(fx - hw, hy0, hw * 2, hy1 - hy0); g.restore();
  g.fillStyle = L.bumper; g.fillRect(fx - hw * 1.08, hy1 - 0.008 * k, hw * 2.16, 0.008 * k);
  // the head: the frame ring, the strings and the stencil, then the bumper, keylines and the brand along the frame
  shadow(() => { ell(S.bc + S.fw / 2, S.ac + S.fw / 2); ell(S.b, S.a, true); g.fillStyle = L.frame; g.fill('evenodd'); });
  g.save(); ell(S.b, S.a); g.clip(); const sa = stringAtlas(id, R, strings, 512, 1.7); g.drawImage(sa, fx - S.b * k, Y(S.yc + S.a), S.b * 2 * k, S.a * 2 * k); g.restore();
  g.save(); ell(S.bc + S.fw / 2, S.ac + S.fw / 2); ell(S.b, S.a, true); g.clip('evenodd');
  const fg = g.createLinearGradient(fx - S.bc * k, 0, fx + S.bc * k, 0); fg.addColorStop(0, 'rgba(0,0,0,.28)'); fg.addColorStop(0.3, 'rgba(255,255,255,.18)'); fg.addColorStop(0.42, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(0,0,0,.3)');
  g.fillStyle = fg; g.fillRect(fx - S.bc * k - 20, Y(S.top) - 10, (S.bc * 2) * k + 40, (S.ac * 2 + S.fw) * k + 20);
  g.fillStyle = L.bumper; g.fillRect(fx - S.bc * k - 20, Y(S.top) - 10, S.bc * 2 * k + 40, 0.03 * k);
  const ag = g.createLinearGradient(0, Y(S.yc), 0, Y(S.yc - S.ac - S.fw)); ag.addColorStop(0, L.accent + '00'); ag.addColorStop(1, L.accent); g.fillStyle = ag; g.fillRect(fx - S.bc * k - 20, Y(S.yc), S.bc * 2 * k + 40, S.ac * k + 20);
  g.restore();
  g.strokeStyle = L.accent === L.frame ? L.ink : L.accent; g.lineWidth = Math.max(1, 0.0012 * k); ell(S.bc + S.fw * 0.22, S.ac + S.fw * 0.22); g.stroke();
  for (const sx of [-1, 1]) { text(g, L.brand, fx + sx * S.bc * k, Y(S.yc), Math.max(7, S.fw * 0.75 * k), 900, L.ink, S.ac * k * 0.75, true, sx * Math.PI / 2); }
  ell(S.bc + S.fw / 2, S.ac + S.fw / 2); g.strokeStyle = 'rgba(20,14,8,.45)'; g.lineWidth = 1; g.stroke(); ell(S.b, S.a); g.stroke();
  // --- side view: the beam profile, thick at the head, thinner down the throat ---
  const bw = S.beam * k * 1.6;
  shadow(() => { g.fillStyle = L.frame; g.beginPath(); g.moveTo(ex - bw / 2, Y(S.top) + 2); g.quadraticCurveTo(ex, Y(S.top) - 3, ex + bw / 2, Y(S.top) + 2); g.lineTo(ex + bw / 2, Y(S.yc - S.ac));
    g.quadraticCurveTo(ex + bw * 0.45, Y(S.yShaft), ex + shaftX * 0.8, Y(S.yHandle)); g.lineTo(ex - shaftX * 0.8, Y(S.yHandle)); g.quadraticCurveTo(ex - bw * 0.45, Y(S.yShaft), ex - bw / 2, Y(S.yc - S.ac)); g.closePath(); g.fill(); });
  g.fillStyle = L.bumper; g.fillRect(ex - bw / 2, Y(S.top) - 1, bw, 0.035 * k);
  const sg = g.createLinearGradient(ex - bw / 2, 0, ex + bw / 2, 0); sg.addColorStop(0, 'rgba(255,255,255,.18)'); sg.addColorStop(0.5, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = sg; g.fillRect(ex - bw / 2, Y(S.top), bw, (S.top - S.yHandle) * k);
  text(g, L.model, ex, Y(S.yc), Math.max(6, bw * 0.55), 800, L.ink, S.ac * k * 1.2, false, -Math.PI / 2);
  g.fillStyle = L.grip[0]; g.fillRect(ex - hw * 0.9, hy0, hw * 1.8, hy1 - hy0); g.fillStyle = L.bumper; g.fillRect(ex - hw, hy1 - 0.008 * k, hw * 2, 0.008 * k);
  g.font = `700 ${Math.round(10 * W / 240)}px ${FONT}`; g.fillStyle = 'rgba(60,40,20,.6)'; g.textAlign = 'center'; g.fillText('FACE', fx, H - 5); g.fillText('SIDE', ex, H - 5);
  return c;
}

// ================================================================ balls
// One style per venue, as Sixes picks its ball by ground. Optic yellow felt; the stamp ink is the only colour that changes.
export const BALL_STYLES = {
  slazenhare: { brand: 'SLAZENGRAZER', line2: 'GRASS COURT', mark: 'graze', ink: '#1d4a33', num: '1' },
  dunhop: { brand: 'DUNLOPEAR', line2: 'HARD COURT', mark: 'lop', ink: '#14161b', num: '2' },
  rabbolat: { brand: 'PENNE ARRABBIATA', line2: 'CLAY COURT', mark: 'penne', ink: '#9c3a24', num: '3' },
  practice: { brand: 'SCOUT', line2: 'PRACTICE', mark: 'ears', ink: '#4c5157', num: '' }
};
export const FELT = { color: '#e3f53c', seam: '#f4f2e8' };  // the felt matches the ball colour rule in venue3d.js (BALL.color)
export function ballFor(surfaceKey, mode) { if (mode === 'practice' || mode === 'drill') return 'practice'; return surfaceKey === 'grass' ? 'slazenhare' : surfaceKey === 'clay' || surfaceKey === 'montecarlo' ? 'rabbolat' : 'dunhop'; } // Monte Carlo plays the clay ball
const PANEL_U = 0.3736, PANEL_ROW = 0.4528;  // the felt panel centre, farthest from the seam (art/kit/textures/ball_panel.json)
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
// compose the ball map: felt tone and seam from the shared texture, colour, and the stamps on both panels
export async function ballCanvas(styleId, size = 'hi', base = ASSETS) {
  const S = BALL_STYLES[styleId] || BALL_STYLES.practice, img = await loadImg(base + (size === 'hi' ? 'ball_felt.webp' : 'ball_felt_s.webp'));
  const W = img.width, H = img.height, c = canvas(W, H), g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, W, H), a = d.data, F = hex(FELT.color), Sm = hex(FELT.seam);
  for (let i = 0; i < a.length; i += 4) { const t = 0.97 + (a[i] / 255 - 0.5) * 2 * 0.22, s = a[i + 1] / 255;   // mean tone near 1: at 6-10 px it is one bright ball
    for (let ch = 0; ch < 3; ch++) a[i + ch] = Math.min(255, (F[ch] * t * (1 - s) + Sm[ch] * (0.92 + (a[i] / 255 - 0.5) * 0.2) * s) * 255); }
  g.putImageData(d, 0, 0);
  const mm = W / 210;                                                                      // pixels per millimetre round the equator
  const stamp = (u, draw) => { g.save(); g.translate(u * W, PANEL_ROW * H); g.globalAlpha = 0.92; draw(); g.restore(); };
  stamp(PANEL_U, () => { mark(g, S.mark, 0, -7 * mm, 0.42 * mm, S.ink); text(g, S.brand, 0, 4 * mm, 5.2 * mm, 900, S.ink, 30 * mm, S.brand.length > 5); if (S.num) text(g, S.num, 0, 11 * mm, 5 * mm, 900, S.ink); });
  stamp((PANEL_U + 0.5) % 1, () => { text(g, S.line2, 0, -2 * mm, 3.6 * mm, 800, S.ink, 30 * mm); text(g, 'MM STUDIOS', 0, 3 * mm, 2.4 * mm, 700, S.ink, 24 * mm); });
  return c;
}
function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

// in-game: unlit, so the ball keeps the highest contrast in the frame; the map arrives when it has loaded
// key: a venue surface key ('grass' | 'hard' | 'clay') or a ball style id; opts.mode 'practice' gives the practice ball
export function ballMaterial(THREE, key, opts = {}) {
  const styleId = BALL_STYLES[key] ? key : ballFor(key, opts.mode);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.name = 'ball_' + styleId;
  ballCanvas(styleId, opts.size || 'lo', opts.base).then(c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m.map = t; m.needsUpdate = true; }).catch(() => { m.color.set(FELT.color); });
  return m;
}
const _ax = { x: 0, y: 0, z: 0 };
export function spinBall(mesh, B, dt, cap = 22) {
  if (!B) return; const wx = B.wx || 0, wy = B.wy || 0, wz = B.wz || 0, w = Math.hypot(wx, wy, wz); if (w < 1e-3 || !dt) return;
  // sim (x, y, z) -> three (x, z, -y); a capped visual rate shows the spin's direction without strobing
  _ax.x = wx / w; _ax.y = wz / w; _ax.z = -wy / w;
  const v = mesh.userData._axis || (mesh.userData._axis = new mesh.position.constructor()); v.set(_ax.x, _ax.y, _ax.z);
  mesh.rotateOnWorldAxis(v, Math.min(w, cap) * dt);
}

// menus: a small lit WebGL ball (felt sheen, seam and stamp), rendered only while visible, as createBallHero in Sixes
export async function createBallHero(THREE, container, opts = {}) {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const style = BALL_STYLES[opts.style] ? opts.style : 'dunhop', size = opts.size || 160, mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.still });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2)); renderer.setSize(size, size); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;   // keeps optic yellow saturated
  const cv = renderer.domElement; cv.style.cssText = `display:block;width:${size}px;height:${size}px;pointer-events:none`; cv.setAttribute('aria-hidden', 'true'); container.appendChild(cv);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.01, 10); cam.position.set(0, 0.01, 0.2);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = env; pm.dispose();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(0.4, 0.5, 0.6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.0); rim.position.set(-0.6, 0.3, -0.5); scene.add(rim);
  const colC = await ballCanvas(style, mobile ? 'lo' : 'hi', opts.base), felt = await loadImg((opts.base || ASSETS) + (mobile ? 'ball_felt_s.webp' : 'ball_felt.webp'));
  const nC = normalFromBlue(felt, 2.5), T = [new THREE.CanvasTexture(colC), new THREE.CanvasTexture(nC)]; T[0].colorSpace = THREE.SRGBColorSpace; T.forEach(t => { t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; });
  const mat = new THREE.MeshPhysicalMaterial({ map: T[0], normalMap: T[1], normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.95, metalness: 0, sheen: 1, sheenColor: new THREE.Color('#f6ffb0'), sheenRoughness: 0.45, envMapIntensity: 0.7 });
  const geo = new THREE.SphereGeometry(0.0335, 96, 64), ball = new THREE.Mesh(geo, mat), pivot = new THREE.Group(); pivot.add(ball); scene.add(pivot);
  pivot.rotation.set(0.25, 0, -0.15); const ph = PANEL_U * Math.PI * 2; ball.rotation.y = opts.angle != null ? opts.angle : Math.atan2(Math.cos(ph), Math.sin(ph));   // the stamp toward the camera first
  let raf = 0, alive = true, last = 0;
  const frame = t => { raf = 0; if (!alive || document.hidden) return; const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t; if (!opts.still) ball.rotation.y += dt * (opts.spin ?? 0.4); renderer.render(scene, cam); if (!opts.still) raf = requestAnimationFrame(frame); };
  raf = requestAnimationFrame(frame);
  return { canvas: cv, style, render: () => renderer.render(scene, cam),
    dispose() { alive = false; if (raf) cancelAnimationFrame(raf); geo.dispose(); mat.dispose(); T.forEach(t => t.dispose()); env.dispose(); renderer.dispose(); cv.remove(); } };
}
function normalFromBlue(img, k) {
  const W = img.width, H = img.height, c = canvas(W, H), g = c.getContext('2d'); g.drawImage(img, 0, 0); const s = g.getImageData(0, 0, W, H).data, o = g.createImageData(W, H), d = o.data;
  const h = (x, y) => s[(((y + H) % H) * W + ((x + W) % W)) * 4 + 2] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (h(x - 1, y) - h(x + 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  g.putImageData(o, 0, 0); return c;
}

// ================================================================ ported Sixes v2 kit art (bats.js, ball_hero.js), verbatim except for names
// v16 parody bat brands. Original marks drawn in code (no real trademarks/logos). Feel numbers live in config.bats (sim).
export const BAT_LIVERY = {
  hopaburra:   { brand: 'KOOKALAUGHA', model: 'Kahuna Carrot', bg: '#0f5a3a', fg: '#f2c230', ac: '#ff5408', mark: 'leap' },
  greynibbles: { brand: 'GRAY-NUZZLES', model: 'Scoop Thump', bg: '#dcdcd6', fg: '#c8202f', ac: '#1d1d1d', mark: 'nibble' },
  mrb:         { brand: 'MRB', model: 'Big Dig', bg: '#ffffff', fg: '#d4141c', ac: '#1b3a8a', mark: 'flex' }
};
// Draw a vertical sticker (w x h, portrait) for a bat id onto a 2D context.
export function drawLivery(g, w, h, id) {
  const L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra; g.save(); g.fillStyle = L.bg; g.fillRect(0, 0, w, h);
  g.fillStyle = L.fg; g.strokeStyle = L.ac; g.lineWidth = w * 0.03;
  const cx = w / 2;
  if (L.mark === 'leap') { // leaping rabbit over a carrot swoosh
    g.beginPath(); g.ellipse(cx, h * 0.3, w * 0.28, h * 0.08, -0.4, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx + w * 0.2, h * 0.2, w * 0.05, h * 0.09, 0.5, 0, 7); g.ellipse(cx + w * 0.3, h * 0.21, w * 0.04, h * 0.08, 0.8, 0, 7); g.fill();
    g.fillStyle = L.ac; g.beginPath(); g.moveTo(w * 0.12, h * 0.44); g.quadraticCurveTo(cx, h * 0.5, w * 0.9, h * 0.4); g.lineTo(w * 0.85, h * 0.45); g.quadraticCurveTo(cx, h * 0.55, w * 0.12, h * 0.44); g.fill();
  } else if (L.mark === 'nibble') { // stacked chevrons with a bite taken out
    for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? L.ac : L.fg; g.beginPath(); const y = h * (0.14 + i * 0.1); g.moveTo(w * 0.15, y); g.lineTo(cx, y + h * 0.07); g.lineTo(w * 0.85, y); g.lineTo(w * 0.85, y + h * 0.05); g.lineTo(cx, y + h * 0.12); g.lineTo(w * 0.15, y + h * 0.05); g.fill(); }
    g.fillStyle = L.bg; for (const [x, y] of [[0.82, 0.2], [0.86, 0.26], [0.8, 0.31]]) { g.beginPath(); g.arc(w * x, h * y, w * 0.07, 0, 7); g.fill(); }
  } else { // flexing carrot-arm
    g.fillStyle = L.ac; g.beginPath(); g.ellipse(cx - w * 0.12, h * 0.3, w * 0.14, h * 0.06, -0.3, 0, 7); g.fill();
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(cx + w * 0.02, h * 0.28); g.lineTo(cx + w * 0.3, h * 0.12); g.lineTo(cx + w * 0.12, h * 0.36); g.fill();
    g.fillStyle = '#2f9a3a'; g.fillRect(cx + w * 0.27, h * 0.08, w * 0.06, h * 0.05);
  }
  g.fillStyle = L.mark === 'flex' ? L.fg : L.mark === 'leap' ? L.fg : L.ac; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = L.brand.length > 6 ? w * 0.15 : w * 0.34; g.font = `900 ${fs}px Inter, system-ui, sans-serif`;
  g.save(); g.translate(cx, h * 0.72); if (L.brand.length > 6) { g.rotate(-Math.PI / 2); } g.fillText(L.brand, 0, 0); g.restore();
  g.font = `600 ${w * 0.09}px Inter, system-ui, sans-serif`; g.fillStyle = L.mark === 'nibble' ? L.fg : L.ac; g.fillText(L.model.toUpperCase(), cx, h * 0.95);
  g.restore();
}
export function liveryCanvas(id, w = 128, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; drawLivery(c.getContext('2d'), w, h, id); return c; }

// ======================= v2 premium bat art (original marks only, no real-maker logos or trade dress) =======================
// Visual shape per bat (mirrors config.bats for the LOOK only; the sim reads its own physics from config).
export const BAT_SHAPE = {
  hopaburra:   { peak: 0.20, depth: 0.064, edge: 0.040, grip: ['#17251d', '#2f5a42'], willow: '#ead3a3' },
  greynibbles: { peak: 0.26, depth: 0.060, edge: 0.038, grip: ['#1c1c1e', '#8f1a24'], willow: '#eed9ad' },
  mrb:         { peak: 0.15, depth: 0.070, edge: 0.044, grip: ['#202a44', '#c8d0de'], willow: '#e6cc98' }
};
const PAL = {
  hopaburra:   { a: '#0f5a3a', b: '#f2c230', c: '#f08a1c', d: '#0a3b26', ink: '#0a2a1b' },
  greynibbles: { a: '#c9ccd0', b: '#c8202f', c: '#1d1d1f', d: '#9ea3a9', ink: '#1d1d1f' },
  mrb:         { a: '#ffffff', b: '#d4141c', c: '#1b3a8a', d: '#e9edf5', ink: '#1b3a8a' }
};
// atlas layout (u across the unwrapped cross-section): front face | edge(+x) | back | edge(-x)
export const BAT_UV = { face: [0, 0.42], edgeA: [0.42, 0.5], back: [0.5, 0.92], edgeB: [0.92, 1] };
export const BLADE_MM = { w: 108, len: 560 };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function vtext(g, txt, x, y, size, weight, color, opts = {}) { // text reading bottom-to-top along the blade, centred at (x,y), fit to maxLen
  g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); g.font = `${opts.italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (opts.spacing) g.letterSpacing = opts.spacing + 'px';
  const w = g.measureText(txt).width; if (opts.max && w > opts.max) g.scale(opts.max / w, 1);
  if (opts.stroke) { g.lineJoin = 'round'; g.lineWidth = opts.strokeW || size * 0.16; g.strokeStyle = opts.stroke; g.strokeText(txt, 0, 0); }
  g.fillStyle = color; g.fillText(txt, 0, 0); g.restore(); }
function htext(g, txt, x, y, size, weight, color, max, italic) { g.save(); g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(txt).width; g.translate(x, y); if (max && w > max) g.scale(max / w, 1); g.fillStyle = color; g.fillText(txt, 0, 0); g.restore(); }
// --- original marks ---
function markHop(g, cx, cy, s, col) { // leaping hare in a roundel (Kookalaugha)
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col;
  g.beginPath(); g.ellipse(0, 2, 13, 7, -0.35, 0, 7); g.fill();                        // body
  g.beginPath(); g.ellipse(11, -6, 5.5, 4.6, -0.2, 0, 7); g.fill();                    // head
  g.beginPath(); g.ellipse(12, -16, 2.2, 8, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(16.5, -14.5, 2, 7.5, 0.7, 0, 7); g.fill(); // ears
  g.beginPath(); g.moveTo(-9, 6); g.quadraticCurveTo(-22, 12, -27, 5); g.lineTo(-24, 3); g.quadraticCurveTo(-18, 8, -10, 2); g.fill();   // hind leg stretch
  g.beginPath(); g.arc(-13, -1, 3.2, 0, 7); g.fill();                                   // tail
  g.restore(); }
function markBite(g, cx, cy, s, cols, bg) { // stacked chevrons with a nibble out (Grey-Nibbles)
  g.save(); g.translate(cx, cy); g.scale(s, s);
  for (let i = 0; i < 3; i++) { g.fillStyle = cols[i % cols.length]; const y = -14 + i * 11; g.beginPath(); g.moveTo(-20, y); g.lineTo(0, y + 9); g.lineTo(20, y); g.lineTo(20, y + 6); g.lineTo(0, y + 15); g.lineTo(-20, y + 6); g.closePath(); g.fill(); }
  g.fillStyle = bg; for (const [x, y, r] of [[19, -8, 5], [21, -1, 4.2], [18, 5, 3.6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.restore(); }
function markBurrow(g, cx, cy, s, c1, c2) { // burrow arch with two ears (MRB)
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = c1;
  g.beginPath(); g.moveTo(-20, 12); g.lineTo(-20, 2); g.arc(0, 2, 20, Math.PI, 0); g.lineTo(20, 12); g.lineTo(11, 12); g.lineTo(11, 3); g.arc(0, 3, 11, 0, Math.PI, true); g.lineTo(-11, 12); g.closePath(); g.fill();
  g.fillStyle = c2; g.beginPath(); g.ellipse(-4, -22, 3, 9, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, -21, 3, 9, 0.3, 0, 7); g.fill();
  g.restore(); }
// face livery in blade millimetres: x 0..108 (left->right seen from the front), y 0 (shoulder) .. 560 (toe)
export function drawFace(g, id) {
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra, W = 108;
  if (id === 'greynibbles') {
    // main: silver panel with a scooped top, red/black chevron stack, vertical wordmark
    g.fillStyle = P.a; g.beginPath(); g.moveTo(6, 170); g.quadraticCurveTo(54, 140, 102, 170); g.lineTo(102, 440); g.lineTo(54, 462); g.lineTo(6, 440); g.closePath(); g.fill();
    g.strokeStyle = P.b; g.lineWidth = 2.2; g.stroke();
    markBite(g, 54, 205, 1.75, [P.b, P.c, P.b], P.a);
    vtext(g, L.brand, 54, 340, 30, 900, P.c, { max: 180, spacing: 1 });
    g.fillStyle = P.b; g.fillRect(16, 255, 6, 170); g.fillRect(86, 255, 6, 170);
    htext(g, L.model.toUpperCase(), 54, 446, 10, 800, P.b, 70);
    // toe sticker
    g.fillStyle = P.c; rr(g, 14, 510, 80, 26, 4); g.fill(); markBite(g, 30, 523, 0.45, [P.b, P.a, P.b], P.c); htext(g, L.brand, 62, 523, 9, 900, P.a, 52);
  } else if (id === 'mrb') {
    // main: white panel, blue diagonal sash, huge italic MRB stacked, red/blue keylines
    g.fillStyle = P.a; g.beginPath(); g.moveTo(5, 150); g.lineTo(103, 130); g.lineTo(103, 450); g.lineTo(5, 470); g.closePath(); g.fill();
    g.fillStyle = P.c; g.beginPath(); g.moveTo(5, 395); g.lineTo(103, 360); g.lineTo(103, 384); g.lineTo(5, 419); g.closePath(); g.fill();
    g.fillStyle = P.b; g.beginPath(); g.moveTo(5, 425); g.lineTo(103, 390); g.lineTo(103, 398); g.lineTo(5, 433); g.closePath(); g.fill();
    for (const [ch, y] of [['M', 200], ['R', 262], ['B', 324]]) htext(g, ch, 56, y, 62, 900, P.b, 84, true);
    for (const [ch, y] of [['M', 200], ['R', 262], ['B', 324]]) { g.save(); g.globalCompositeOperation = 'destination-over'; htext(g, ch, 60, y + 3, 62, 900, P.c, 84, true); g.restore(); }
    markBurrow(g, 54, 452, 0.55, P.c, P.b);
    htext(g, L.model.toUpperCase(), 54, 140 + 18, 9.5, 800, P.c, 80);
    g.fillStyle = P.b; rr(g, 16, 508, 76, 28, 3); g.fill(); htext(g, 'MRB', 54, 522, 20, 900, P.a, 60, true);
  } else {
    // Kookalaugha: green angular wing panel with gold keylines, roundel mark, vertical gold wordmark, amber carrot flash
    g.fillStyle = P.a; g.beginPath(); g.moveTo(4, 190); g.lineTo(54, 150); g.lineTo(104, 190); g.lineTo(104, 430); g.lineTo(54, 470); g.lineTo(4, 430); g.closePath(); g.fill();
    g.strokeStyle = P.b; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 194); g.lineTo(54, 159); g.lineTo(98, 194); g.lineTo(98, 426); g.lineTo(54, 461); g.lineTo(10, 426); g.closePath(); g.stroke();
    g.fillStyle = P.c; g.beginPath(); g.moveTo(10, 395); g.quadraticCurveTo(54, 372, 98, 352); g.lineTo(98, 366); g.quadraticCurveTo(54, 388, 10, 410); g.closePath(); g.fill();
    g.fillStyle = P.b; g.beginPath(); g.arc(54, 210, 24, 0, 7); g.fill(); g.fillStyle = P.a; g.beginPath(); g.arc(54, 210, 21, 0, 7); g.fill(); markHop(g, 56, 213, 0.72, P.b);
    vtext(g, L.brand, 54, 312, 31, 900, P.b, { max: 128, spacing: 1.5, italic: true });
    htext(g, L.model.toUpperCase(), 54, 440, 9.5, 800, P.b, 70);
    g.fillStyle = P.a; rr(g, 14, 508, 80, 28, 5); g.fill(); g.strokeStyle = P.b; g.lineWidth = 1.4; rr(g, 17, 511, 74, 22, 4); g.stroke(); markHop(g, 30, 523, 0.33, P.b); htext(g, L.brand, 62, 522, 9, 900, P.b, 48, true);
  }
  // fine print common to all
  htext(g, 'ENGLISH WILLOW · GRADE 1', 54, 482, 5.2, 700, 'rgba(60,40,20,.55)', 90);
}
// back (spine side) in mm: x 0..108 seen from behind, y 0 (shoulder) .. 560 (toe)
export function drawBack(g, id) {
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra;
  g.fillStyle = P.a; rr(g, 26, 40, 56, 150, 8); g.fill(); g.strokeStyle = P.b; g.lineWidth = 2; rr(g, 30, 44, 48, 142, 6); g.stroke();
  if (id === 'greynibbles') markBite(g, 54, 70, 0.9, [P.b, P.c, P.b], P.a); else if (id === 'mrb') markBurrow(g, 54, 74, 0.8, P.c, P.b); else markHop(g, 56, 70, 0.62, P.b);
  vtext(g, L.model.toUpperCase(), 54, 140, 14, 900, id === 'mrb' ? P.b : id === 'greynibbles' ? P.c : P.b, { max: 80 });
  htext(g, 'PLAYERS', 54, 178, 6, 800, id === 'mrb' ? P.c : P.b, 40);
  // lower spine band
  g.fillStyle = P.b; g.fillRect(36, 300, 36, 5); g.fillStyle = P.a; g.fillRect(36, 307, 36, 3);
}
export function drawEdge(g, id, lenMm, thickMm) { // edge strip: x 0..thick, y 0..len; vertical wordmark
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra;
  g.fillStyle = P.a; rr(g, 6, 210, thickMm - 12, 210, 4); g.fill();
  vtext(g, L.brand, thickMm / 2, 315, thickMm * 0.5, 900, id === 'mrb' ? P.b : P.b, { max: 190 });
}
function grain(g, x0, w, h, base, seed, density = 1) { // soft straight willow grain (vertical lines) + faint butterfly marks
  g.fillStyle = base; g.fillRect(x0, 0, w, h);
  let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(120,80,30,0.06)'); g.fillStyle = gr; g.fillRect(x0, 0, w, h);
  const n = Math.round(w / 6 * density);
  for (let i = 0; i < n; i++) { const x = x0 + rnd() * w, a = 0.05 + rnd() * 0.12, lw = 0.4 + rnd() * 1.2; g.strokeStyle = `rgba(140,96,48,${a})`; g.lineWidth = lw; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += h / 16) g.lineTo(x + Math.sin(y * 0.01 + i) * 1.4 + (rnd() - 0.5) * 0.6, y); g.stroke(); }
  for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(150,105,55,${0.05 + rnd() * 0.05})`; g.beginPath(); g.ellipse(x0 + rnd() * w, rnd() * h, 2 + rnd() * 3, 6 + rnd() * 10, 0, 0, 7); g.fill(); }
}
// Unwrapped blade atlas (1 texture per bat): front | edge | back | edge. W x H px; v=1 (canvas top) = shoulders, v=0 = toe.
export function batAtlasCanvas(id, W = 256, H = 1024) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const reg = (k, fn, mmW) => { const [u0, u1] = BAT_UV[k]; const px0 = u0 * W, pw = (u1 - u0) * W; g.save(); g.beginPath(); g.rect(px0, 0, pw, H); g.clip(); g.translate(px0, 0); g.scale(pw / mmW, H / BLADE_MM.len); fn(); g.restore(); };
  const edgeMm = S.edge * 1000;
  reg('face', () => { grain(g, 0, 108, 560, S.willow, 3); drawFace(g, id); }, 108);
  reg('back', () => { grain(g, 0, 108, 560, S.willow, 7, 1.3); drawBack(g, id); }, 108);
  for (const k of ['edgeA', 'edgeB']) reg(k, () => { grain(g, 0, edgeMm, 560, '#cdae74', 11, 2); g.fillStyle = 'rgba(90,60,20,0.18)'; g.fillRect(0, 0, edgeMm, 560); drawEdge(g, id, 560, edgeMm); }, edgeMm);
  return c;
}
// Ribbed rubber grip (tileable): diagonal raised ribs with light/shade
export function batGripCanvas(id, W = 64, H = 128) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = S.grip[0]; g.fillRect(0, 0, W, H);
  const n = 8, step = H / n;
  for (let k = -1; k <= n + 1; k++) { const y = k * step; // diagonal rib: wraps once across u (tileable)
    g.lineWidth = step * 0.42; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + step); g.stroke();
    g.lineWidth = step * 0.12; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(0, y - step * 0.12); g.lineTo(W, y + step * 0.88); g.stroke();
    g.lineWidth = step * 0.1; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.moveTo(0, y + step * 0.26); g.lineTo(W, y + step * 1.26); g.stroke(); }
  g.fillStyle = S.grip[1]; g.globalAlpha = 0.85; g.fillRect(0, H * 0.46, W, H * 0.06); g.globalAlpha = 1; // brand colour band
  return c;
}
// side-profile depth (mm) along the blade at t (0 toe .. 1 shoulder), shared by the mesh and the edge-view illustration
export function spineDepth(S, t) { const pk = S.peak; const d = t < pk ? Math.pow(t / pk, 0.55) : Math.pow(Math.cos((t - pk) / (1 - pk) * Math.PI / 2), 0.9);
  const toeRoll = Math.min(1, t / 0.035); return S.edge * (0.92 + 0.08 * toeRoll) + (S.depth - S.edge) * d * toeRoll; }
// ---------- menu hero illustration: front + edge views, vector-crisp at any size ----------
export function batHeroCanvas(id, W = 240, H = 380) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, P = PAL[id] || PAL.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const atlas = batAtlasCanvas(id, 256, 1024), grip = batGripCanvas(id);
  const k = H / 880, bladeL = 560 * k, handleL = 300 * k, bw = 108 * k, top = 14;           // mm -> px
  const fx = W * 0.36, bladeTop = top + handleL + 16 * k;
  const shadow = (fn) => { g.save(); g.shadowColor = 'rgba(40,25,10,0.28)'; g.shadowBlur = 10; g.shadowOffsetY = 5; fn(); g.restore(); };
  // --- front view ---
  const front = () => { g.beginPath(); const x0 = fx - bw / 2, x1 = fx + bw / 2, y1 = bladeTop + bladeL, r = 14 * k;
    g.moveTo(fx - 16 * k, bladeTop - 18 * k); g.quadraticCurveTo(x0 + 6 * k, bladeTop - 8 * k, x0, bladeTop + 22 * k); g.lineTo(x0, y1 - r); g.quadraticCurveTo(x0, y1, x0 + r, y1); g.lineTo(x1 - r, y1); g.quadraticCurveTo(x1, y1, x1, y1 - r); g.lineTo(x1, bladeTop + 22 * k); g.quadraticCurveTo(x1 - 6 * k, bladeTop - 8 * k, fx + 16 * k, bladeTop - 18 * k); g.closePath(); };
  shadow(() => { front(); g.fillStyle = S.willow; g.fill(); });
  g.save(); front(); g.clip(); g.drawImage(atlas, 0, 0, BAT_UV.face[1] * 256, 1024, fx - bw / 2, bladeTop, bw, bladeL);
  const sh = g.createLinearGradient(fx - bw / 2, 0, fx + bw / 2, 0); sh.addColorStop(0, 'rgba(80,50,20,.30)'); sh.addColorStop(0.12, 'rgba(80,50,20,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,.16)'); sh.addColorStop(0.72, 'rgba(255,255,255,0)'); sh.addColorStop(0.9, 'rgba(80,50,20,.08)'); sh.addColorStop(1, 'rgba(80,50,20,.35)');
  g.fillStyle = sh; g.fillRect(fx - bw / 2, bladeTop - 30, bw, bladeL + 40);
  g.fillStyle = 'rgba(120,80,30,.25)'; g.beginPath(); g.moveTo(fx - 7 * k, bladeTop - 18 * k); g.lineTo(fx, bladeTop + 70 * k); g.lineTo(fx + 7 * k, bladeTop - 18 * k); g.fill(); // V-splice
  g.restore(); front(); g.strokeStyle = 'rgba(70,45,15,.55)'; g.lineWidth = 1.2; g.stroke();
  const handle = (cx) => { const hw = 34 * k; shadow(() => { rr(g, cx - hw / 2, top, hw, handleL + 12 * k, hw / 2.4); g.fillStyle = S.grip[0]; g.fill(); });
    g.save(); rr(g, cx - hw / 2, top, hw, handleL + 12 * k, hw / 2.4); g.clip(); const pat = g.createPattern(grip, 'repeat'); g.fillStyle = pat; g.setTransform(hw / 64, 0, 0, hw / 64, cx - hw / 2, top); g.fillRect(0, 0, 64, (handleL + 12 * k) * 64 / hw); g.setTransform(1, 0, 0, 1, 0, 0);
    const hg = g.createLinearGradient(cx - hw / 2, 0, cx + hw / 2, 0); hg.addColorStop(0, 'rgba(0,0,0,.45)'); hg.addColorStop(0.4, 'rgba(255,255,255,.14)'); hg.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = hg; g.fillRect(cx - hw / 2, top, hw, handleL + 12 * k); g.restore(); };
  handle(fx);
  // --- edge view (spine profile, bow, toe) ---
  const ex = W * 0.78, prof = t => spineDepth(S, t) * 1000 * k, edgeW = S.edge * 1000 * k;
  const edgeShape = () => { g.beginPath(); const N = 40; g.moveTo(ex - edgeW / 2, bladeTop - 10 * k);
    for (let i = 0; i <= N; i++) { const t = 1 - i / N, y = bladeTop + bladeL * (1 - t); const bow = Math.sin(Math.PI * t) * 4 * k; g.lineTo(ex - edgeW / 2 + bow, y); }
    for (let i = 0; i <= N; i++) { const t = i / N, y = bladeTop + bladeL * (1 - t); const bow = Math.sin(Math.PI * t) * 4 * k; g.lineTo(ex - edgeW / 2 + bow + prof(t), y); }
    const hc = ex - edgeW / 2 + S.depth * 500 * k; g.quadraticCurveTo(hc + 14 * k, bladeTop - 4 * k, hc + 9 * k, bladeTop - 22 * k); g.lineTo(hc - 9 * k, bladeTop - 22 * k); g.quadraticCurveTo(hc - 14 * k, bladeTop - 4 * k, ex - edgeW / 2, bladeTop - 10 * k); g.closePath(); };
  shadow(() => { edgeShape(); g.fillStyle = '#d9bb84'; g.fill(); });
  g.save(); edgeShape(); g.clip(); g.drawImage(atlas, BAT_UV.edgeA[0] * 256, 0, (BAT_UV.edgeA[1] - BAT_UV.edgeA[0]) * 256, 1024, ex - edgeW / 2, bladeTop, edgeW, bladeL);
  const eg = g.createLinearGradient(ex - edgeW / 2, 0, ex + S.depth * 1000 * k, 0); eg.addColorStop(0, 'rgba(255,255,255,.12)'); eg.addColorStop(0.45, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(90,55,20,.35)'); g.fillStyle = eg; g.fillRect(ex - 40, bladeTop - 30, 120, bladeL + 40); g.restore();
  edgeShape(); g.strokeStyle = 'rgba(70,45,15,.55)'; g.lineWidth = 1.2; g.stroke();
  handle(ex - edgeW / 2 + S.depth * 500 * k);
  g.font = `700 ${Math.round(10 * W / 240)}px ${FONT}`; g.fillStyle = 'rgba(60,40,20,.55)'; g.textAlign = 'center'; g.fillText('FACE', fx, H - 6); g.fillText('EDGE', ex, H - 6);
  return c;
}


export const CRICKET_BALL_STYLES = {
  hopaburra: { brand: 'BOOMERANG', line2: 'TURF', line3: 'MADE IN AUSTRALIA', spec: '156g', mark: 'leap',
    rows: [[1, 1.0, 'hand'], [2, 0.42, 'mc'], [3, 0.42, 'mc']], clearcoat: 1.0, ccRough: 0.12, rough: 0.42 },
  bucks: { brand: 'BUCKS', line2: 'SPECIAL TEST', line3: 'HAND STITCHED', spec: '5\u00BD oz', mark: 'crown',
    rows: [[1, 1.0, 'hand'], [2, 0.95, 'hand'], [3, 0.9, 'hand']], clearcoat: 0.55, ccRough: 0.3, rough: 0.5 },
  scoutnets: { brand: 'NETTLES', line2: 'NETS', line3: 'PRACTICE BALL', spec: 'MM STUDIOS', mark: 'ears',
    rows: [[1, 1.0, 'hand'], [2, 0.6, 'mc'], [3, 0.6, 'mc']], clearcoat: 0.25, ccRough: 0.5, rough: 0.62 },
  bg: { brand: 'BG', line2: 'TEST', line3: 'GREEN PASTURES', spec: 'HAND MADE', mark: 'shield',
    rows: [[0.85, 1.15, 'hand'], [1.7, 1.1, 'hand'], [2.55, 1.05, 'hand']], clearcoat: 0.45, ccRough: 0.35, rough: 0.55 }
};
export const CRICKET_COLOURS = {
  red: { base: '#7c0f14', dark: '#4e080b', thread: '#efe6d2', scuff: '#c46a5e' },
  dukesRed: { base: '#5e0a0d', dark: '#3a0506', thread: '#f1e9d6', scuff: '#b8705f' },
  white: { base: '#f3f0e8', dark: '#d9d4c6', thread: '#3a3d38', scuff: '#c9c1ad' },
  pink: { base: '#e5468f', dark: '#b52f6c', thread: '#1b1b1b', scuff: '#f0a1c0' }
};
// deterministic hash noise
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Equirect maps. W x H, equator (primary seam) at y = H/2. Quarter seam: top half along meridians u=.25/.75, bottom half u=0/.5.
export function cricketBallMaps(styleId, colourId, W, palette) {   // palette: an optional colour set in place of CRICKET_COLOURS[colourId]
  const S = CRICKET_BALL_STYLES[styleId], P = palette || CRICKET_COLOURS[colourId], H = W / 2, R = rng(styleId.length * 977 + colourId.length * 31);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), hgt = mk(), mr = mk(); // mr: R unused, G roughness, B metalness
  const g = col.getContext('2d'), h = hgt.getContext('2d'), m = mr.getContext('2d');
  const k = W / 2048, mmPx = W / (Math.PI * 72); // px per mm along equator (72 mm ball)
  // base + leather grain
  g.fillStyle = P.base; g.fillRect(0, 0, W, H);
  h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, W, H);
  m.fillStyle = `rgb(0,${Math.round(S.rough * 255)},0)`; m.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000 * k * k * 4; i++) {
    const x = R() * W, y = R() * H, r = (0.6 + R() * 1.6) * k * 1.4, sx = 1 / Math.max(0.2, Math.cos((y / H - 0.5) * Math.PI));
    const a = 0.05 + R() * 0.08;
    g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.5})`;
    g.beginPath(); g.ellipse(x, y, r * sx, r, 0, 0, 7); g.fill();
    h.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},0.06)`;
    h.beginPath(); h.ellipse(x, y, r * sx, r, 0, 0, 7); h.fill();
  }
  // subtle hemisphere tone shift (two cups dyed separately)
  g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, H / 2, W, H / 2);
  // quarter seam: fine flush groove + tiny invisible stitch dimples
  const quarter = (x, y0, y1) => {
    h.strokeStyle = 'rgba(60,60,60,0.9)'; h.lineWidth = 1.6 * k; h.beginPath(); h.moveTo(x, y0); h.lineTo(x, y1); h.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1.3 * k; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
  };
  const qTop = [0.25, 0.75], qBot = [0, 0.5];
  qTop.forEach(u => quarter(u * W, H * 0.04, H * 0.5 - 3 * mmPx * 1.0)); qBot.forEach(u => { quarter(u * W + 0.5, H * 0.5 + 3 * mmPx, H * 0.96); if (u === 0) quarter(W - 0.5, H * 0.5 + 3 * mmPx, H * 0.96); });
  // primary seam: central joint groove + rows each side
  const y0 = H / 2;
  h.fillStyle = 'rgb(70,70,70)'; h.fillRect(0, y0 - 0.9 * mmPx * 0.5, W, 0.9 * mmPx);
  g.fillStyle = P.dark; g.fillRect(0, y0 - 0.5 * mmPx * 0.5, W, 0.5 * mmPx);
  const stitchLen = 2.6 * mmPx, gap = 0.9 * mmPx;
  for (const side of [-1, 1]) for (const [off, prom, kind] of S.rows) {
    const mc = kind !== 'hand'; // machine rows: long, thin, steeply slanted, tightly packed (Kookaburra outer rows)
    const y = y0 + side * (off * 1.25 + 0.4) * mmPx, len = mc ? 2.3 * mmPx : stitchLen, step = mc ? 1.05 * mmPx : len + gap;
    const thick = (mc ? 0.42 : 1.05) * mmPx, slant = side * (mc ? 0.78 : 0.38);
    for (let x = (off * 7) % step; x < W + step; x += step) {
      const jx = kind === 'hand' ? (R() - 0.5) * 0.35 * mmPx : 0, jy = kind === 'hand' ? (R() - 0.5) * 0.18 * mmPx : 0;
      for (const [ctx, fill] of [[g, P.thread], [h, null]]) {
        ctx.save(); ctx.translate(x + jx, y + jy); ctx.rotate(slant);
        if (fill) {
          const gr = ctx.createLinearGradient(0, -thick / 2, 0, thick / 2); gr.addColorStop(0, fill); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, fill);
          ctx.fillStyle = colourId === 'red' || colourId === 'dukesRed' ? gr : fill; ctx.globalAlpha = 0.93;
        } else {
          const v = Math.round(128 + 127 * prom), gr = ctx.createRadialGradient(0, 0, 0, 0, 0, len / 2);
          gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, 'rgb(150,150,150)'); ctx.fillStyle = gr;
        }
        ctx.beginPath(); if (mc && ctx.roundRect) ctx.roundRect(-len / 2, -thick / 2, len, thick, thick / 2); else ctx.ellipse(0, 0, len / 2, thick / 2, 0, 0, 7); ctx.fill(); ctx.restore();
      }
      // shadow notch between stitches on albedo
      if (!mc) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + len / 2, y - thick * 0.3, gap * 0.5, thick * 0.6); }
      else { g.save(); g.translate(x + jx + 0.5 * mmPx, y); g.rotate(slant); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(-len / 2, -0.12 * mmPx, len, 0.24 * mmPx); g.restore(); }
    }
  }
  // thread rows also rougher, non-metal
  m.fillStyle = 'rgb(0,200,0)'; m.fillRect(0, y0 - 5 * mmPx, W, 10 * mmPx);
  // gold-foil stamping. Crest on top hemisphere centred between the quarter seams (u=0.5, lat ~32deg); spec on the far side.
  const gold = (ctx, foilBright) => {
    if (colourId === 'white') return '#1c1c1c'; // white balls carry black print
    const gr = ctx.createLinearGradient(-60, -40, 60, 40); gr.addColorStop(0, '#8a6514'); gr.addColorStop(0.35, '#f7d873'); gr.addColorStop(0.55, '#c9971f'); gr.addColorStop(1, '#f3cf62'); return gr;
  };
  const stamp = (u, lat, draw) => {
    const sx = 1 / Math.cos(lat), cx = u * W, cy = H / 2 - (lat / Math.PI) * H;
    for (const [ctx, layer] of [[g, 'col'], [h, 'h'], [m, 'm']]) {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(sx * k * 1.6, k * 1.6); ctx.globalAlpha = 1; draw(ctx, layer); ctx.restore();
    }
  };
  const ink = (ctx, layer) => layer === 'col' ? gold(ctx, true) : layer === 'h' ? 'rgb(112,112,112)' : colourId === 'white' ? 'rgb(0,90,0)' : 'rgb(0,70,255)';
  const crest = (ctx, layer) => {
    const f = ink(ctx, layer); ctx.fillStyle = f; ctx.strokeStyle = f; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3;
    ctx.font = `900 ${S.brand.length > 4 ? 30 : 46}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(S.brand, 0, -46);
    // mark
    ctx.save(); ctx.translate(0, 4);
    if (S.mark === 'leap') { // leaping rabbit in an oval
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-2, 4, 15, 8, -0.25, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(13, -3, 6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, -14, 2.4, 8, 0.35, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(19, -12, 2.2, 7, 0.75, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-16, 10, 9, 2.6, 0.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(-17, 1, 3, 0, 7); ctx.fill();
    } else if (S.mark === 'crown') { // carrot-topped crown over a shield
      ctx.beginPath(); ctx.moveTo(-22, 2); ctx.lineTo(-22, -14); ctx.lineTo(-11, -4); ctx.lineTo(0, -20); ctx.lineTo(11, -4); ctx.lineTo(22, -14); ctx.lineTo(22, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.lineTo(20, 8); ctx.lineTo(20, 16); ctx.quadraticCurveTo(0, 34, -20, 16); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 18, 3, 8, 0, 0, 7); ctx.fill();
    } else if (S.mark === 'ears') { // two ears (the Scout practice ball)
      ctx.beginPath(); ctx.ellipse(-8, -2, 4.5, 15, -0.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(8, -2, 4.5, 15, 0.2, 0, 7); ctx.fill();
    } else { // shield with ears
      ctx.beginPath(); ctx.moveTo(-20, -10); ctx.lineTo(20, -10); ctx.lineTo(20, 6); ctx.quadraticCurveTo(0, 28, -20, 6); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-7, -20, 3.2, 10, -0.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(7, -20, 3.2, 10, 0.2, 0, 7); ctx.fill();
      ctx.font = '900 18px Georgia, serif'; ctx.fillText('BG', 0, 2);
    }
    ctx.restore();
    ctx.font = '700 17px Georgia, serif'; ctx.fillText(S.line2, 0, 44);
    ctx.font = '600 9px Georgia, serif'; ctx.fillText(S.line3, 0, 60);
  };
  stamp(0.5, 0.56, crest);
  stamp(0.0, 0.5, (ctx, layer) => { const f = ink(ctx, layer); ctx.fillStyle = f; ctx.textAlign = 'center'; ctx.font = '700 16px Georgia, serif'; ctx.fillText(S.spec, 0, 0); });
  // foil wear: knock flecks out of the stamped areas, then scuffs
  for (let i = 0; i < 260; i++) {
    const x = W * (0.42 + R() * 0.16), y = H * (0.12 + R() * 0.24), r = (0.5 + R() * 2) * k;
    g.fillStyle = P.base; g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  for (let i = 0; i < 14; i++) {
    const x = R() * W, y = H * (0.15 + R() * 0.7), rx = (8 + R() * 30) * k, ry = (2 + R() * 6) * k, a = R() * 3;
    g.fillStyle = P.scuff; g.globalAlpha = 0.12 + R() * 0.12; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); g.globalAlpha = 1;
    m.fillStyle = 'rgb(0,190,0)'; m.beginPath(); m.ellipse(x, y, rx, ry, a, 0, 7); m.fill();
    h.fillStyle = 'rgba(100,100,100,0.4)'; h.beginPath(); h.ellipse(x, y, rx * 0.8, ry * 0.6, a, 0, 7); h.fill();
  }
  return { col, hgt, mr, normal: heightToNormal(hgt, 3.2) };
}

function heightToNormal(src, strength) {
  const W = src.width, H = src.height, d = src.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const oc = out.getContext('2d'), img = oc.createImageData(W, H), o = img.data;
  const hv = (x, y) => d[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (hv(x - 1, y) - hv(x + 1, y)) * strength, dy = (hv(x, y + 1) - hv(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0); return out;
}

// createCricketBallHero(THREE, RoomEnvironment, container, { style, colour, size, spin, still, angle }); see cricketBallHero() for the easy form
export function createCricketBallHero(THREE, RoomEnvironment, container, opts = {}) {
  const style = CRICKET_BALL_STYLES[opts.style] ? opts.style : 'hopaburra', colour = CRICKET_COLOURS[opts.colour] ? opts.colour : 'red';
  const size = opts.size || 180, mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.still });
  renderer.setPixelRatio(dpr); renderer.setSize(size, size); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement; canvas.className = 'ss-ball-canvas'; canvas.style.cssText = `position:static;display:block;width:${size}px;height:${size}px;inset:auto;z-index:auto;pointer-events:none`; canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.01, 10); cam.position.set(0, 0.01, 0.215);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = env; pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4); key.position.set(0.4, 0.5, 0.6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.1); rim.position.set(-0.6, 0.3, -0.5); scene.add(rim);
  const maps = cricketBallMaps(style, colour, mobile ? 1024 : 2048);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.wrapS = THREE.RepeatWrapping; return t; };
  const S = CRICKET_BALL_STYLES[style], T = [tex(maps.col, true), tex(maps.normal), tex(maps.mr), tex(maps.hgt)];
  const mat = new THREE.MeshPhysicalMaterial({ map: T[0], normalMap: T[1], normalScale: new THREE.Vector2(1, 1), roughnessMap: T[2], metalnessMap: T[2],
    roughness: 1, metalness: 1, displacementMap: T[3], displacementScale: 0.0011, displacementBias: -0.00055,
    clearcoat: S.clearcoat, clearcoatRoughness: S.ccRough, envMapIntensity: 0.9 });
  const geo = new THREE.SphereGeometry(0.036, mobile ? 160 : 256, mobile ? 80 : 128);
  const ball = new THREE.Mesh(geo, mat), pivot = new THREE.Group(); pivot.add(ball); scene.add(pivot);
  pivot.rotation.set(0.42, 0, -0.22); // seam tilted like a wobble-seam release
  ball.rotation.y = opts.angle != null ? opts.angle : -Math.PI / 2; // crest toward camera first
  let raf = 0, visible = true, last = 0, alive = true;
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }) : null; io && io.observe(canvas);
  const onVis = () => kick(); document.addEventListener('visibilitychange', onVis);
  function frame(t) {
    raf = 0; if (!alive || !visible || document.hidden) return;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
    if (!opts.still) ball.rotation.y += dt * (opts.spin != null ? opts.spin : 0.35);
    renderer.render(scene, cam);
    if (!opts.still) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && alive) { last = 0; raf = requestAnimationFrame(frame); } }
  kick();
  return {
    canvas, style, colour,
    attach(el) { if (canvas.parentNode !== el) el.appendChild(canvas); io && (io.disconnect(), io.observe(canvas)); kick(); },
    render() { renderer.render(scene, cam); },
    dispose() {
      alive = false; if (raf) cancelAnimationFrame(raf); io && io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      geo.dispose(); mat.dispose(); T.forEach(t => t.dispose()); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    }
  };
}

// ================================================================ cricket (Scout Sixes): bats, balls, stumps
// The bat art and the leather ball maps are the Sixes v2 art (ported from the old Sixes src/bats.js and src/ball_hero.js),
// rebuilt here on the shared Scout rig: the bat sits on hand_R_prop in the prop-socket frame, like the racquets.

// the blade in the socket frame, as prop_bat in scout.glb: grip end at y -0.09, shoulders at 0.235, toe at 0.795, face +Z.
// (The old Sixes blade ran toe down; a half turn about Z puts it on the socket with the face still toward +Z.)
const BAT_TOE_Y = 0.795, BLADE_TOP_OLD = -0.19, BLADE_LEN_OLD = 0.56, BAT_HALF_W = 0.054;
const BAT_SHIFT = BAT_TOE_Y + (BLADE_TOP_OLD - BLADE_LEN_OLD);   // old toe y (-0.75) -> socket toe y (0.795) after the half turn
function bladeGeometry(THREE, id) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, KF = 12, KE = 4, rows = [], NR = 40; for (let i = 0; i <= NR; i++) rows.push(i / NR);
  const pos = [], uv = [];
  const sec = t => {
    let a = BAT_HALF_W, d = spineDepth(S, t), e = S.edge * (0.9 + 0.1 * Math.min(1, t / 0.05));
    const toe = Math.min(1, t / 0.022); a *= 0.86 + 0.14 * Math.sqrt(toe);
    const sh = Math.max(0, (t - 0.9) / 0.1); if (sh > 0) { const q = sh * sh * (3 - 2 * sh); a = a * (1 - q) + 0.021 * q; d = d * (1 - q) + 0.036 * q; e = e * (1 - q) + 0.034 * q; }
    const bow = 0.004 * Math.sin(Math.PI * t), zf = x => e * 0.42 + 0.0025 * (1 - (x / a) ** 2) + bow, zb = x => -(e * 0.58 + (d - e) * Math.pow(Math.max(0, 1 - (x / a) ** 2), 1.4)) + bow;
    const out = [], r = Math.min(0.006, e * 0.2);
    for (let i = 0; i <= KF; i++) { const x = -a + 2 * a * i / KF; out.push([x * (i === 0 || i === KF ? 0.985 : 1), zf(x), BAT_UV.face[0] + (BAT_UV.face[1] - BAT_UV.face[0]) * i / KF]); }
    for (let i = 1; i < KE; i++) { const q = i / KE; out.push([a + r * Math.sin(Math.PI * q), zf(a) * (1 - q) + zb(a) * q, BAT_UV.edgeA[0] + (BAT_UV.edgeA[1] - BAT_UV.edgeA[0]) * q]); }
    for (let i = 0; i <= KF; i++) { const x = a - 2 * a * i / KF; out.push([x * (i === 0 || i === KF ? 0.985 : 1), zb(x), BAT_UV.back[0] + (BAT_UV.back[1] - BAT_UV.back[0]) * i / KF]); }
    for (let i = 1; i <= KE; i++) { const q = i / KE; out.push(i === KE ? [-a * 0.985, zf(-a), 1] : [-a - r * Math.sin(Math.PI * q), zb(-a) * (1 - q) + zf(-a) * q, BAT_UV.edgeB[0] + (BAT_UV.edgeB[1] - BAT_UV.edgeB[0]) * q]); }
    return out; };
  const toeY = BLADE_TOP_OLD - BLADE_LEN_OLD;
  const cap = sec(0).map(([x, z, u]) => [x * 0.7, z * 0.45, u]), M = cap.length; for (const [x, z, u] of cap) { pos.push(x, toeY - 0.006, z); uv.push(u, 0); }
  for (const t of rows) for (const [x, z, u] of sec(t)) { pos.push(x, toeY + BLADE_LEN_OLD * t, z); uv.push(u, t); }
  const R = rows.length + 1, idx = [];
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < M - 1; c++) { const a = r * M + c, b = a + 1, d = a + M, e2 = d + 1; idx.push(a, d, b, b, d, e2); }
  const ci = pos.length / 3; pos.push(0, toeY - 0.008, 0); uv.push(0.2, 0); for (let c = 0; c < M - 1; c++) idx.push(ci, c + 1, c);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal, mid = M + Math.floor(rows.length / 2) * M + Math.floor(KF / 2); if (n.getZ(mid) < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; } g.computeVertexNormals(); }
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI)); g.translate(0, BAT_SHIFT, 0);
  return g;
}
// one atlas per bat: the blade atlas in the left half, a column of grip tiles at u 0.5-0.625
function batKitAtlas(id, W, H) {
  const c = canvas(W, H), g = c.getContext('2d'); g.drawImage(batAtlasCanvas(id, 256, 1024), 0, 0, W / 2, H);
  const grip = batGripCanvas(id), tw = W / 8, th = tw * 2; for (let y = 0; y < H; y += th) g.drawImage(grip, W / 2, y, tw, th);
  return c;
}
// buildBat(THREE, id, { lod }): a Group for hand_R_prop. One mesh on one atlas plus one outline hull: 2 draw calls.
export function buildBat(THREE, id = 'hopaburra', opts = {}) {
  if (!BAT_SHAPE[id]) id = 'hopaburra';
  const lo = opts.lod === 'lo', AW = lo ? 256 : 512, AH = AW * 2;
  const atlas = texFor(THREE, ['bat', id, AW].join('_'), () => batKitAtlas(id, AW, AH), t => { t.anisotropy = 4; });
  const mat = kitToon(THREE, atlas, { spec: 0.3 });
  const blade = bladeGeometry(THREE, id), bu = blade.attributes.uv; for (let i = 0; i < bu.count; i++) bu.setX(i, bu.getX(i) * 0.5);
  // the handle: shoulders (0.235) to the grip end (-0.085), a rubber grip with a cane splice into the blade
  const handle = new THREE.CylinderGeometry(0.0175, 0.0168, 0.32, lo ? 10 : 14, 1); handle.translate(0, 0.075, 0);
  const hu = handle.attributes.uv; for (let i = 0; i < hu.count; i++) hu.setXY(i, 0.5 + hu.getX(i) * 0.125, hu.getY(i));
  const geo = mergeGeometries([blade, handle]); blade.dispose(); handle.dispose();
  const grp = new THREE.Group(); grp.name = 'bat_' + id; grp.userData = { id, kit: true, sport: 'cricket' };
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'bat'; grp.add(mesh);
  if (opts.outline !== false) { const h = hull(THREE, geo, new THREE.Color(TOK_BAT_LINE), opts.outlineW ?? 0.003); h.name = 'bat_outline'; grp.add(h); }
  grp.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  // Scout v5.3 (art/scout 8e5321d): a junior bat for Scout's short arms, 0.68 about the grip centre (the hand_R_prop socket), 0.60 m long;
  // the clips' contact points and the grounded toe of the guard are built for it (at full size the toe sank 0.21 m into the pitch)
  grp.scale.setScalar(BAT_SCALE);
  grp.userData.sweetY = (BAT_TOE_Y - ((BAT_SHAPE[id].peak || 0.2) * BLADE_LEN_OLD)) * BAT_SCALE;   // the middle, along +Y from the grip centre
  grp.userData.tris = () => { let n = 0, c = 0; grp.traverse(o => { if (o.isMesh) { n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; c++; } }); return { tris: Math.round(n), calls: c }; };
  grp.userData.dispose = () => grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  return grp;
}
const TOK_BAT_LINE = '#5a4422', BAT_SCALE = 0.68;

// ---------------- cricket balls: one per ground and format (SIXES-SPEC section 3). Parody brands only:
// BOOMERANG red and white, BUCKS red for London, NETTLES for the nets (Nelson 2026-10-21: unique, funny, not repetitive).
export function cricketBallFor(ground, format) {
  if (format === 'T20' || ground === 'kolkata' || ground === 'bridgetown') return { style: 'hopaburra', colour: 'white', label: 'Boomerang white' };
  if (ground === 'nw8' || ground === 'village') return { style: 'bucks', colour: 'dukesRed', label: 'Bucks red' };
  if (ground === 'nets') return { style: 'scoutnets', colour: 'red', label: 'Nettles nets ball' };
  return { style: 'hopaburra', colour: 'red', label: 'Boomerang Turf red' };
}
// the in-game ball: unlit (it keeps the highest contrast; venue3d decorateBall adds the ring), brighter than the hero's
// leather so it still reads at 6-10 px, with the seam and stamp so its spin shows
const GAME_COLOURS = { red: { base: '#b3142a', dark: '#7c0d1b', thread: '#f4ecd8', scuff: '#d77a6c' }, dukesRed: { base: '#a2111f', dark: '#6c0a14', thread: '#f4ecd8', scuff: '#cf7a68' },
  white: { base: '#f7f5ef', dark: '#dcd7ca', thread: '#3a3d38', scuff: '#d3cbb7' }, pink: { base: '#ef5a9c', dark: '#c23b78', thread: '#1b1b1b', scuff: '#f4a9c8' } };
export function cricketBallMaterial(THREE, spec = {}, opts = {}) {
  const S = typeof spec === 'string' ? cricketBallFor(spec, opts.format) : spec;
  const style = CRICKET_BALL_STYLES[S.style] ? S.style : 'hopaburra', colour = GAME_COLOURS[S.colour] ? S.colour : 'red';
  const key = 'cball_' + style + '_' + colour;
  const t = texFor(THREE, key, () => cricketBallMaps(style, colour, opts.size || 256, GAME_COLOURS[colour]).col, x => { x.wrapS = THREE.RepeatWrapping; x.anisotropy = 4; });
  const m = new THREE.MeshBasicMaterial({ map: t }); m.name = key; return m;
}
// the menu ball (lit, leather, seams, gold foil): the easy form of createCricketBallHero
export async function cricketBallHero(THREE, container, opts = {}) {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const S = opts.ground ? cricketBallFor(opts.ground, opts.format) : { style: opts.style || 'hopaburra', colour: opts.colour || 'red' };
  return createCricketBallHero(THREE, RoomEnvironment, container, { ...opts, style: S.style, colour: S.colour });
}
// spin in any frame: turn a mesh about an axis given in three.js world space (rad/s), capped so it never strobes
const _spinAx = { v: null };
export function spinMesh(mesh, ax, ay, az, dt, cap = 22) {
  const w = Math.hypot(ax, ay, az); if (w < 1e-3 || !dt) return;
  const v = _spinAx.v || (_spinAx.v = new mesh.position.constructor()); v.set(ax / w, ay / w, az / w);
  mesh.rotateOnWorldAxis(v, Math.min(w, cap) * dt);
}

// ---------------- stumps and bails (SIXES-SPEC layer L0: toon, outline). The bails are separate so they can fly.
// Laws sizes: three stumps 71.1 cm tall and 3.5 cm across, the set 22.86 cm wide; bails 10.95 cm long.
// buildStumps(THREE, { led, colour }) -> { group, stumps, bails: [b0, b1], reset(), light(on) }. Origin: the base centre,
// stumps along x, the bowler toward -z (three.js); place and turn the group for each end.
export function buildStumps(THREE, opts = {}) {
  const col = new THREE.Color(opts.colour || '#efe8d8'), line = new THREE.Color(opts.line || '#5a4a32');
  const grp = new THREE.Group(); grp.name = 'stumps';
  const mat = kitToon(THREE, null, { spec: 0.2 }); mat.color = col;
  const xs = [-0.0968, 0, 0.0968], H = 0.711, parts = [];
  for (const x of xs) {
    const pts = [[0.0001, 0], [0.0175, 0], [0.0175, H - 0.014], [0.0165, H - 0.01], [0.0105, H - 0.008], [0.0105, H], [0.0001, H]].map(p => new THREE.Vector2(p[0], p[1]));
    const g = new THREE.LatheGeometry(pts, 12); g.translate(x, 0, 0); parts.push(g);
  }
  const sg = mergeGeometries(parts); parts.forEach(g => g.dispose());
  const stumps = new THREE.Mesh(sg, mat); stumps.name = 'stumps_set'; grp.add(stumps); stumps.add(hull(THREE, sg, line, 0.0022));
  const bails = [];
  for (const sx of [-1, 1]) {
    const pts = [[0.0001, -0.05475], [0.0045, -0.05475], [0.0045, -0.037], [0.0085, -0.031], [0.009, 0], [0.0085, 0.031], [0.0045, 0.037], [0.0045, 0.05475], [0.0001, 0.05475]].map(p => new THREE.Vector2(p[0], p[1]));
    const g = new THREE.LatheGeometry(pts, 10); g.rotateZ(Math.PI / 2);
    const bm = new THREE.Mesh(g, opts.led ? new THREE.MeshBasicMaterial({ color: col }) : mat); bm.name = 'bail'; bm.add(hull(THREE, g, line, 0.0018));
    bm.position.set(sx * 0.0484, H + 0.009, 0); bm.userData.rest = bm.position.clone(); grp.add(bm); bails.push(bm);
  }
  grp.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  const reset = () => { for (const b of bails) { b.position.copy(b.userData.rest); b.rotation.set(0, 0, 0); } stumps.position.set(0, 0, 0); stumps.rotation.set(0, 0, 0); if (opts.led) light(false); };
  // LED stumps (T20 under lights): the bails glow when the wicket is broken
  const light = on => { if (!opts.led) return; for (const b of bails) b.material.color.set(on ? '#ff3b2f' : col); };
  return { group: grp, stumps, bails, reset, light, dispose: () => grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); }) };
}
