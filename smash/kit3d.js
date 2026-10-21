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
  carrot100: { brand: 'HARE', model: 'SPEED MP 100', mark: 'hare', frame: '#f0efe9', ink: '#17181d', accent: '#d8335f', bumper: '#26272c', grip: ['#e9e6de', '#d8335f'], beam: 0.023, line: '#5b5d66' },
  prohop97: { brand: 'WARRENSON', model: 'PRO STALK 97', mark: 'stalk', frame: '#173d2b', ink: '#efe6cf', accent: '#c9a54a', bumper: '#0e2219', grip: ['#1c1a17', '#c9a54a'], beam: 0.0215, line: '#081a11' },
  burrow100: { brand: 'RABBOLAT', model: 'PURE HARE-O 100', mark: 'paw', frame: '#262a31', ink: '#f2f2ee', accent: '#1fb3a4', bumper: '#15171b', grip: ['#202228', '#1fb3a4'], beam: 0.026, line: '#0b0c0f' },
  ears110: { brand: 'WARRENSON', model: 'HYPER HOPPER 110', mark: 'stalk', frame: '#8fc3e8', ink: '#13254a', accent: '#13254a', bumper: '#13254a', grip: ['#13254a', '#8fc3e8'], beam: 0.029, line: '#2c4f78' }
};
// the string bed shows the chosen strings: poly is grey, multifilament white, gut honey, hybrid gut mains with poly crosses
export const STRING_LOOK = { poly: { main: '#5a5e66', cross: '#5a5e66' }, multi: { main: '#efeadf', cross: '#efeadf' }, gut: { main: '#d6b06a', cross: '#d6b06a' }, hybrid: { main: '#d6b06a', cross: '#5a5e66' } };
const DEF_R = { name: 'Racquet', head: 100, length: 0.686, mains: 16, crosses: 19 };

// --- original marks (drawn at the size s; centred on cx, cy) ---
function mark(g, kind, cx, cy, s, col) {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col;
  if (kind === 'hare') {               // HARE: a hare's head in profile, two long ears
    g.beginPath(); g.ellipse(2, 6, 11, 9, 0.15, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-3, -12, 3.2, 11, -0.18, 0, 7); g.fill(); g.beginPath(); g.ellipse(4, -13, 3, 11, 0.22, 0, 7); g.fill();
    g.beginPath(); g.ellipse(12, 9, 4, 3.4, 0, 0, 7); g.fill();
  } else if (kind === 'stalk') {       // WARRENSON: a carrot's three leaves rising out of a burrow arch
    g.lineWidth = 3.4; g.beginPath(); g.arc(0, 12, 12, Math.PI, 0); g.stroke();
    for (const [a, l] of [[-0.45, 15], [0, 19], [0.45, 15]]) { g.save(); g.translate(0, 10); g.rotate(a); g.beginPath(); g.ellipse(0, -l / 2, 3.2, l / 2, 0, 0, 7); g.fill(); g.restore(); }
  } else if (kind === 'paw') {         // RABBOLAT: a rabbit's paw print
    g.beginPath(); g.ellipse(0, 6, 9, 7.5, 0, 0, 7); g.fill();
    for (const [x, y] of [[-9, -5], [-3, -10], [4, -10], [10, -5]]) { g.beginPath(); g.ellipse(x, y, 3, 4.2, x * 0.03, 0, 7); g.fill(); }
  } else if (kind === 'leap') {        // SLAZENHARE ball: a leaping hare
    g.beginPath(); g.ellipse(-2, 3, 13, 6, -0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(11, -4, 5, 4.2, -0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(11, -13, 2, 7.5, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(15.5, -11.5, 1.9, 7, 0.7, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-11, 6); g.quadraticCurveTo(-22, 11, -26, 4); g.lineTo(-23, 2); g.quadraticCurveTo(-17, 7, -11, 2); g.fill();
  } else if (kind === 'earsD') {       // DUNHOP ball: a D with two ears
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
  slazenhare: { brand: 'SLAZENHARE', line2: 'GRASS COURT', mark: 'leap', ink: '#1d4a33', num: '1' },
  dunhop: { brand: 'DUNHOP', line2: 'HARD COURT', mark: 'earsD', ink: '#14161b', num: '2' },
  rabbolat: { brand: 'RABBOLAT', line2: 'CLAY COURT', mark: 'paw', ink: '#9c3a24', num: '3' },
  practice: { brand: 'SCOUT', line2: 'PRACTICE', mark: 'ears', ink: '#4c5157', num: '' }
};
export const FELT = { color: '#e3f53c', seam: '#f4f2e8' };  // the felt matches the ball colour rule in venue3d.js (BALL.color)
export function ballFor(surfaceKey, mode) { if (mode === 'practice' || mode === 'drill') return 'practice'; return surfaceKey === 'grass' ? 'slazenhare' : surfaceKey === 'clay' ? 'rabbolat' : 'dunhop'; }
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
