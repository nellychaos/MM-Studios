// Scout Golf v3: the game. Flow, camera rig, HUD, input, log, share and challenge. The rules (rules.js) decide every stroke,
// the same code the server replays; this file only shows them.
import * as THREE from 'three';
import { W, makeWorld, buildHole, prepareHole, stageHole, takeHole, dropStage, tick, flightFx, flatParts } from './world.js';
import { makeScout } from './scout.js';
import { cardHTML, fieldHTML, matchHTML, ensureStyle as scStyle } from './ui/scorecard.js'; // the printed scorecard and the field at the same point (Nelson 2026-11-13)
import { Q } from './quality.js'; // the quality tier (phone, laptop, desktop; lite on top): the switches for every effect
import { makeLie, ballDrop } from './lie3d.js'; // swing-lie: the shader detail and the ball's lie at the ball (LIES.md)
import * as COS from './collectibles.js'; // the collectibles (Nelson 2026-12-02): hat, club finish, ball cover and trail; looks only, never the sim
const $ = id => document.getElementById(id), IN = window.GolfInput, SIM = window.GolfSim, HO = window.GolfHoles, RU = window.GolfRules, qs = new URLSearchParams(location.search), DEV = qs.get('dev') === '1';
const AU = window.GolfAudio || { play() {}, music() {}, duck() {}, sky() {}, settings: () => ({}), set() {} };
const FAST = qs.has('fast') ? 4 : 1, MPH = 2.23694, PL = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// v4 units setting (ui/ui.js writes ss.units): every distance shown to the player goes through fD; the sim stays in metres
const YD = () => localStorage.getItem('ss.units') === 'yd', fD = (m, dp) => { const v = YD() ? m * 1.09361 : m; return (dp != null ? v.toFixed(dp) : Math.round(v)) + (YD() ? ' yd' : ' m'); }; window.SSfD = fD;
const R3 = new THREE.WebGLRenderer({ antialias: true }); R3.setPixelRatio(Math.min(Q.maxDpr, devicePixelRatio)); R3.toneMapping = THREE.ACESFilmicToneMapping; $('stage').append(R3.domElement);
// an InstancedMesh with no instances (a tree LOD set out of range, an empty decor list) still made a draw call, in the main pass and in
// the shadow pass: up to 21 calls in a frame (2026-11-09 probe; the Swing phone budget is 90). Skipped here, for both passes; nothing else
// about the mesh changes
{ const rbd = R3.renderBufferDirect.bind(R3); R3.renderBufferDirect = (c, s, geo, mat, o, grp) => { if (o.isInstancedMesh && o.count === 0) return; return rbd(c, s, geo, mat, o, grp); }; }
const cam = new THREE.PerspectiveCamera(50, 1, .1, 6000);
function resize() { const w = innerWidth, h = innerHeight; R3.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 64 : 46; cam.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
// the MM Studios harness (core/mm-studios-core.js, core/games.js): the UTC day, the one ranked go per day, progress, and the
// submit with the stroke log for the server's replay check (api/_lib/replay/swing.js). Offline or on a static host it all runs on the device.
const MM = window.MMStudios, MMG = window.MMStudiosGames, CLIENT = 'swing-v3o';
const conn = MM ? MM.connect({ base: '/api/v1' }) : null, mstore = conn ? MM.serverStore({ game: 'swing', conn }) : null;
const SWG = window.GolfSwing, KEY = qs.get('day') || (MM ? MM.dateKey() : RU.dayKey()), G = { key: KEY, R: null, hi: 0, mode: 'menu', st: null, log: [], res: [], club: '7i', auto: true, aim: 0, live: null, t: 0, busy: true, look: [0, 0], lookHeld: false, ghost: null, wind: [0, 0] };
G.set = SIM.setOf(qs.get('set') || 'starter'); G.devSet = !!qs.get('set'); // club set: dev flag ?set=tour-blade | gold-forged (sim.js SETS); logged on every stroke
window.V3 = G; G.cos = COS; G.conn = conn; G.mstore = mstore; G.client = CLIENT; G.cam = cam; // ui/ui.js uses this connection and store (telemetry, the result card, challenge replies) G.scoutAddress = () => scoutAddress(); G.sweetP = () => sweetP();
const scout = makeScout(new THREE.Group()); G.scout = scout; // Scout at address (?scout=0 hides him)
function scoutAddress() { if (!G.st) return; const h = H(), b = G.st.ball, a = G.aim * Math.PI / 180; if (scout.root.parent !== world.scene) world.scene.add(scout.root);
  scout.set = G.set; scout.lift = 0; scout.place(W(b[0], b[1], h.h(b[0], b[1])), Math.sin(a), -Math.cos(a), G.club === 'P', G.club);
  // stand him on the ground under his feet, not at the ball's height: on slopes and in bunkers (ball in a hollow, feet on the face) the
  // two differ. Sample under the toes and heels of both feet (stance across the line, feet either side of the ball line) and take the highest.
  const fx = Math.sin(a), fy = Math.cos(a), nx = fy, ny = -fx; let top = -1e9;   // nx,ny: course-space normal toward his side (matches scout.place)
  const so = scout.off, rx = so ? b[0] + so.x : b[0] - nx * .78 - fx * .08, ry = so ? b[1] - so.z : b[1] - ny * .78 - fy * .08; // his root on the course (scout.place stands him for the club's lie and shaft lean)
  for (const s of [-.28, .28]) for (const t of [-.12, .12]) top = Math.max(top, h.h(rx + fx * s + nx * t, ry + fy * s + ny * t));
  const R = scout.root; if (R && Number.isFinite(top) && Math.abs(top - h.h(b[0], b[1])) > .005) { scout.lift = top - h.h(b[0], b[1]); scout.place(W(b[0], b[1], h.h(b[0], b[1])), Math.sin(a), -Math.cos(a), G.club === 'P', G.club); } }
// the swing follows the gesture: drag back = backswing, release = downswing, contact = launch, then the follow-through
const FX = { parts: [], marks: [] }, fxGeo = new THREE.BoxGeometry(1, 1, 1);
// the impact spray (sand, turf, soil): one InstancedMesh for every particle, each with its colour and its own fade (the aFade attribute in
// the same MeshStandardMaterial), so a spray is one draw call. Each particle was its own mesh and material: a bunker shot drew 34, and
// the Swing phone budget (90 draw calls) broke on it. The motion is unchanged: a particle still moves a plain Object3D (fxStep)
const SPRAY_N = 192, sprayGeo = new THREE.BoxGeometry(1, 1, 1), sprayFade = new THREE.InstancedBufferAttribute(new Float32Array(SPRAY_N).fill(1), 1);
sprayGeo.setAttribute('aFade', sprayFade);
const sprayMat = new THREE.MeshStandardMaterial({ roughness: .9, transparent: true }); sprayMat.customProgramCacheKey = () => 'swing-spray';
sprayMat.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;');
  sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= vFade;'); };
const spray = new THREE.InstancedMesh(sprayGeo, sprayMat, SPRAY_N); spray.name = 'fx-spray'; spray.frustumCulled = false; spray.setColorAt(0, new THREE.Color()); spray.count = 0;
const sprayIn = () => { if (world && world.scene && spray.parent !== world.scene) world.scene.add(spray); };
let scoutAnim = null; function scoutTo(ph, dur, ease) { if (ph === 0 && scout.phase < 0) G.backPh = scout.phase; return new Promise(res => { scoutAnim = { a: scout.phase, b: ph, t: 0, d: Math.max(.01, dur), res, ease }; }); }
function scoutStep(dt) { if (!scoutAnim) return; const A = scoutAnim; A.t += dt * FAST; const k = Math.min(1, A.t / A.d), e = A.ease === 'out' ? 1 - (1 - k) ** 3 : A.b > A.a ? k * k : 1 - (1 - k) * (1 - k); scout.pose(A.a + (A.b - A.a) * e); if (k >= 1) { scoutAnim = null; A.res(); } }
// controls: the skill swing (swing / flick / push gestures). The old swipe-and-preview controls are gone.
const NEWC = () => true; document.body.classList.add('newc');
// preview: lock the look to a clear midday (visual only; wind speed/direction still come from the day's sky, so replays are unchanged)
const DAY_LOCK = true, VIS = s => DAY_LOCK ? { ...s, time: 'midday', weather: 'clear' } : s;
let world = makeWorld(R3, KEY, VIS(RU.skyFor(KEY))); world.sky._key = KEY; // the day of this world: Tee off on today's round keeps it (and the menu's hole), not a new world
const SKYTXT = s => `${{ dawn: 'Dawn', midday: 'Midday', golden: 'Golden hour', dusk: 'Dusk' }[s.time]} · ${{ clear: 'Clear', overcast: 'Overcast', rain: 'Rain', wind: 'Windy', fog: 'Fog' }[s.weather]} · ${s.mph} mph`;
$('sky').textContent = `${KEY} · ${SKYTXT(RU.skyFor(KEY))}`;

// ---------- ball, lines, ghost ----------
// ball and cup at true scale, matching the sim
const BR = SIM.RB; // true scale, the sim's 42.67 mm ball (the cup is 108 mm, world.js)
// swing-visuals: the ball is still one unlit basic material (no light cost), shaded in its own shader: a soft rim, a lit crown and a faint
// cool underside, so it reads as a sphere against the sky and the turf instead of a flat white disc. Its shadow has a soft edge and a dark
// contact core, so a ball at rest sits on the grass. Same draw calls, same programs count (one each)
const ballMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true }); ballMat.customProgramCacheKey = () => 'swing-ball-v1';
ballMat.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vBN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBN = normalize(normalMatrix * normal);');
  s.fragmentShader = 'varying vec3 vBN;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 n = normalize(vBN); float f = clamp(n.z, 0., 1.), up = n.y; diffuseColor.rgb *= mix(.66, 1., smoothstep(.0, .55, f)) * (1. + .06 * max(up, 0.)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.9, .93, 1.), smoothstep(.1, -.7, up) * .6); }`); };
const ball = new THREE.Mesh(new THREE.SphereGeometry(BR, 20, 14), ballMat); ball.renderOrder = 8; G.ball = ball;
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .5, depthWrite: false }); shadowMat.customProgramCacheKey = () => 'swing-ball-shadow-v1';
shadowMat.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vSP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSP = position.xy / ' + (BR * 1.5).toFixed(5) + ';');
  s.fragmentShader = 'varying vec2 vSP;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { float r = length(vSP); diffuseColor.a *= (1. - smoothstep(.35, 1., r)) * (.55 + .45 * (1. - smoothstep(.2, .55, r))); }'); };
const shadow = new THREE.Mesh(new THREE.CircleGeometry(BR * 1.5, 20), shadowMat); shadow.rotation.x = -Math.PI / 2;
const mkLine = (c, o) => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false })); l.renderOrder = 5; return l; };
const trail = mkLine('#FFFFFF', .9), aimLine = mkLine('#FFD24A', .95), ghostG = new THREE.Group();
// the ghost's flights on a hole: one LineSegments for all its shown strokes (one draw call; was a Line per stroke), shot by shot (drawGhost)
const ghostL = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#8FC3FF', transparent: true, opacity: .85, depthTest: false })); ghostL.renderOrder = 5; ghostL.frustumCulled = false; ghostL.visible = false; ghostG.add(ghostL);
const ring = new THREE.Group(); ring.add(flatParts([[new THREE.RingGeometry(.62, 1.18, 48), '#000000', .55, 0], [new THREE.RingGeometry(.74, 1.04, 48), '#FFE45C', 1, 0], [new THREE.RingGeometry(0, .12, 48), '#FFE45C', 1, 0]], { depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false }, 7)); ring.visible = false; // one draw call (was three)
const ghostBall = new THREE.Mesh(new THREE.SphereGeometry(BR, 12, 8), new THREE.MeshBasicMaterial({ color: '#8FC3FF', transparent: true, opacity: .8 })); ghostBall.visible = false;
const LIE = makeLie(); G.ring = ring; // G.ring: for the frame tools (tools/swing/lie-frames.mjs)
const addAll = () => world.scene.add(ball, shadow, trail, aimLine, ring, ghostG, ghostBall);
// the lie at the ball (LIES.md): the blades and the shader detail round the ball, and the ball up, down, in the divot or in its crater. The
// lie kind is the round's own (rules.js liesV), so the look always matches what the sim will do. The marks run toward the hole
function lieShow() { const h = H(), b = G.st && G.st.ball; if (!b || G.st.done || G.inCup || G.taking || world.H !== h || !h.inBounds(b[0], b[1])) { LIE.clear(); return; } /* not while a hole is made, nor for a ball of the last hole */ const s = h.surf(b[0], b[1]), k = SIM.lieKind(s, b, RU.liesV(G.R));
  LIE.set(h, b, s, k, Math.atan2(h.cup[0] - b[0], h.cup[1] - b[1]) * 180 / Math.PI); ball.position.y = h.h(b[0], b[1]) + BR + ballDrop(s, k); }
const setLine = (l, P, lift = .05) => { l.geometry.dispose(); l.geometry = new THREE.BufferGeometry().setFromPoints((P || []).map(p => W(p[0], p[1], p[2] + lift))); l.visible = !!(P && P.length > 1); };
const H = () => HO.hole(G.R.holes[G.hi]);
// a holed ball rests in the cup at true size, its top 1 cm over the rim, drawn after the dark cup disc. The depth test stays on: no x-ray, so
// the green, Scout or a contour in front of the cup hides it like any other object (v5c drew it through everything)
function ballInCup(on) { G.inCup = !!on; ball.material.color.set(on ? '#D9D9D2' : '#FFFFFF'); ball.renderOrder = on ? 6 : 8;
  if (on) { const h = H(), c = h.cup, g = h.h(c[0], c[1]); ball.visible = true; shadow.visible = false; ball.scale.setScalar(1); ball.position.copy(W(c[0], c[1], g + .01 - BR)); } }
function placeBall(x, y, z) { if (G.inCup) ballInCup(false); const h = H(), g = h.h(x, y); ball.position.copy(W(x, y, (z == null ? g : Math.max(z, g)) + BR)); shadow.position.copy(W(x, y, g + .03)); }

// ---------- camera rig: each mode gives a wanted eye and look point; the camera eases toward them ----------
const eye = new THREE.Vector3(0, 300, 0), look = new THREE.Vector3(), wEye = new THREE.Vector3(), wLook = new THREE.Vector3(); let ease = 2.5;
function want() { want0(); const h = H(); if (h.spec && h.spec.relief && G.mode !== 'free' && G.mode !== 'menu') { clearGround(h); if (G.mode === 'aim') frameAddress(h); } }
// v6 relief: on a hole with big relief the eye never sits in the hillside, and (in flight, landing and the overview) a crest between the eye and
// what it looks at lifts the eye until it sees over. Not at address: there the eye stays behind Scout and frameAddress tilts the view instead
// (a crest that hides the landing zone is a blind shot, as on the course). Course frame: x = v.x, y = -v.z, height = v.y.
function clearGround(h) { const gz = v => h.h(v.x, -v.z); if (wEye.y < gz(wEye) + 1.6) wEye.y = gz(wEye) + 1.6; if (G.mode === 'aim') return;
  for (let k = 0; k < 12; k++) { let blocked = false; for (let i = 1; i < 10 && !blocked; i++) { const f = i / 10; _gv.lerpVectors(wEye, wLook, f); if (_gv.y < gz(_gv) + .4) blocked = true; } if (!blocked) return; wEye.y += 2.5; } }
const _gv = new THREE.Vector3();
// v6 relief: at address the view tilts toward the landing zone far below or above, but never so far that Scout and the ball leave the frame:
// the pitch is held where Scout's feet stay above the bottom 22 % (the club card and swing pad) and the head below the top, and, inside that,
// where the target is in view. Only when the player is not looking around (G.look). Pitch = degrees below the horizon, in the vertical fov.
function frameAddress(h) { if (G.look[0] || G.look[1] || !G.st) return; const b = G.st.ball, D2R = Math.PI / 180;
  // first, for a target at least 3 m below the ball, the eye rises (up to 6 m, stepping back a little as it rises) just enough to see over a
  // crest to it: from a crag tee the landing zone far below is in view, not hidden behind the edge of the tee pad
  { const T = G.tgt || h.cup, ex0 = wEye.x, ey0 = -wEye.z, tz = h.h(T[0], T[1]) + 1; let need = wEye.y; if (tz > h.h(b[0], b[1]) - 3) need = 1e9; // only down to a lower target: an uphill crest is a blind shot
    for (let i = 1; i < 30; i++) { const f = i / 30, gz = h.h(ex0 + (T[0] - ex0) * f, ey0 + (T[1] - ey0) * f) + 1; need = Math.max(need, (gz - tz * f) / (1 - f)); }
    const rise = need > 1e8 ? 0 : Math.min(6, need - wEye.y); if (rise > 0) { const bx = b[0] - ex0, by = b[1] - ey0, bl = Math.hypot(bx, by) || 1, back = rise * .3; wEye.x -= bx / bl * back; wEye.z += by / bl * back; wEye.y += rise; } }
  const ex = wEye.x, ey = -wEye.z, ez = wEye.y;
  const dn = (x, y, z) => Math.atan2(ez - z, Math.hypot(x - ex, y - ey) || 1e-6), tf = Math.tan(cam.fov * D2R / 2), lx = wLook.x, ly = -wLook.z, dl = Math.hypot(lx - ex, ly - ey) || 1;
  const gb = h.h(b[0], b[1]), feet = dn(b[0], b[1], gb), head = dn(b[0], b[1], gb + 1.25), lo = Math.max(feet - Math.atan(.56 * tf), -1), hi = head + Math.atan(.8 * tf);
  let p = Math.atan2(ez - wLook.y, dl); const T = G.tgt; if (T) { const tz = h.h(T[0], T[1]), aT = dn(T[0], T[1], tz); p = Math.max(p, aT - Math.atan(.75 * tf)); }
  p = Math.max(lo, Math.min(hi, p)); wLook.y = ez - Math.tan(p) * dl; }
function want0() {
  const h = H(), b = G.st ? G.st.ball : h.tee, a = G.aim * Math.PI / 180, f = [Math.sin(a), Math.cos(a)], hz = p => h.h(p[0], p[1]);
  const L = Math.hypot(h.cup[0] - h.tee[0], h.cup[1] - h.tee[1]), mid = [(h.tee[0] + h.cup[0]) / 2, (h.tee[1] + h.cup[1]) / 2];
  if (G.mode === 'overview' || G.mode === 'map') { const k = G.mode === 'map' ? 0 : Math.min(1, G.t / (5.5 / FAST));
    if (G.mode === 'map' || k < .3) { const mz = h.spec.relief ? hz(mid) : 0; wEye.copy(W(mid[0], mid[1] - L * .32, L * 1.35 + 40 + mz)); wLook.copy(W(mid[0], mid[1], mz)); ease = G.mode === 'map' ? 4 : 2.5; }
    if (G.mode === 'map' && G.mz && G.mz.k > .002) { const gr = h.green, c = G.mz.c || [gr.x, gr.y], R = Math.max(gr.rx, gr.ry), hz = R * 2.4 + 10, gz = h.h(c[0], c[1]), k = G.mz.k, ke = k * k * (3 - 2 * k); // v5c: top-down zoom on the green
      wEye.lerp(W(c[0], c[1] - hz * .06, gz + hz), ke); wLook.lerp(W(c[0], c[1], gz), ke); ease = 7; }
    else { const q = (k - .3) / .7, P = flyPath(h), p = along(P, 1 - q), n = along(P, Math.max(0, 1 - q - .08)); // the flyover: from the green back to the tee along the hole
      wEye.copy(W(p[0] - (n[0] - p[0]) * 3 + 0, p[1] - (n[1] - p[1]) * 3 - 30, hz(p) + 34)); wLook.copy(W(p[0], p[1], hz(p))); ease = 2; } // look at the point on the hole (the green first), not past it
    if (G.mode === 'overview' && G.t > 5.8 / FAST) address(); return; }
  if (G.mode === 'aim' || G.mode === 'putt') { const ya = G.look[0] * Math.PI / 180, ff = [Math.sin(a + ya), Math.cos(a + ya)];
    if (G.mode === 'aim') { wEye.copy(W(b[0] - f[0] * 6.5, b[1] - f[1] * 6.5, hz(b) + 2.3)); const d = Math.min(G.target || 150, 230) * .5; const lp = [b[0] + ff[0] * d, b[1] + ff[1] * d]; wLook.copy(W(lp[0], lp[1], hz(b) + 1 + G.look[1] * d / 40 + (h.spec.relief ? (hz(lp) - hz(b)) * .7 : 0))); ease = 3.2; } // v6 relief: tilt to a landing zone far below or above
    else { const d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), back = 1.2 + Math.min(7, d * .25); const so = scout.on ? .7 : 0; wEye.copy(W(b[0] - f[0] * back + f[1] * so, b[1] - f[1] * back - f[0] * so, hz(b) + 1.3 + Math.min(6, d * .3))); // step right of Scout so he frames the putt instead of blocking it // steeper, closer putt view so the cup reads as a circle
      wLook.copy(W(b[0] + ff[0] * d * .6, b[1] + ff[1] * d * .6, hz(b) + G.look[1] * d / 60)); ease = 3; }
    return; }
  if (G.mode === 'free') return;
  const F = G.fly; if (!F) return; const p = F.pos;
  if (G.mode === 'flight') { const v = F.dir, g0 = h.spec.relief ? hz(p) : 0; wEye.copy(W(p[0] - v[0] * 18, p[1] - v[1] * 18, Math.max(g0 + (p[2] - g0) * .8, hz(p) + 2) + 4)); wLook.copy(W(p[0] + v[0] * 25, p[1] + v[1] * 25, p[2] * .65 + hz(p) * .35)); ease = 2.4; return; }
  if (G.mode === 'landing') { const Lp = F.land, v = F.dir, s = [v[1], -v[0]], side = F.side || 1; wEye.copy(W(Lp[0] + s[0] * 16 * side - v[0] * 20, Lp[1] + s[1] * 16 * side - v[1] * 20, hz(Lp) + 8)); wLook.copy(W(p[0], p[1], Math.max(p[2], hz(p)))); ease = 1.8; return; }
  if (G.mode === 'rollputt') { const s = F.start, d = Math.hypot(h.cup[0] - s[0], h.cup[1] - s[1]); wEye.copy(W(s[0] - F.dir[0] * (2 + d * .35), s[1] - F.dir[1] * (2 + d * .35), hz(s) + 1 + d * .2)); wLook.copy(W(p[0], p[1], hz(p))); ease = 2.5; }
}
const flyPath = h => [h.tee, ...h.spec.fair[0].pts.filter(p => p[1] > h.tee[1] + 20 && p[1] < h.cup[1] - 15), h.cup];
function along(P, k) { let L = 0; const seg = []; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); L += l; }
  let d = Math.max(0, Math.min(1, k)) * L; for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const t = d / seg[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; } d -= seg[i]; } return P[P.length - 1]; }
// camera pull-in near trees: when the wanted eye sits inside a canopy, slide it toward what it looks at (and up a touch)
// until it is clear, so the view never starts inside a tree. Course frame: x = v.x, y = -v.z, height = v.y.
function inTree(h, v) { const x = v.x, y = -v.z; for (const t of h.treesNear(x, y)) { if (Math.hypot(x - t[0], y - t[1]) < t[2] + .8 && v.y < h.h(t[0], t[1]) + t[3] + 1) return true; } return false; }
const _tv = new THREE.Vector3();
const _sv = new THREE.Vector3(); // a clear line from the camera to Scout and the ball (no trunk or canopy in between)
function sees(h, e, bx, by, bz) { for (let k = 1; k < 10; k++) { const f = k / 10; _sv.set(e.x + (bx - e.x) * f, e.y + (by + 1 - e.y) * f, e.z + (bz - e.z) * f); if (inTree(h, _sv)) return false; } return true; }
function clearTrees() { const h = G.R && H(); if (!h || !h.treesNear || G.mode === 'menu' || G.mode === 'free') return; 
  // keep the camera behind Scout and the ball: pull in along the line to the ball (never closer than CAM_MIN), then swing a little
  // to either side, and only then rise over the canopy, looking down at the ball so Scout and the ball stay in frame
  const bb = G.st ? G.st.ball : h.tee, bw = W(bb[0], bb[1], h.h(bb[0], bb[1])), bx = bw.x, by = bw.y, bz = bw.z, dx = wEye.x - bx, dz = wEye.z - bz, d0 = Math.hypot(dx, dz) || 1, ok = v => !inTree(h, v) && sees(h, v, bx, by, bz), a0 = Math.atan2(dz, dx), CAM_MIN = 5.5;
  if (ok(wEye)) return;
  for (const sw of [0, .3, -.3, .55, -.55]) for (let i = 0; i <= 8; i++) { const d = Math.max(CAM_MIN, d0 - (d0 - CAM_MIN) * i / 8), a = a0 + sw;
    _tv.set(bx + Math.cos(a) * d, wEye.y + i * .1, bz + Math.sin(a) * d); if ((sw || i) && ok(_tv)) { wEye.copy(_tv); if (sw) { const lx = wLook.x - bx, lz = wLook.z - bz, c = Math.cos(sw), s = Math.sin(sw); wLook.x = bx + lx * c - lz * s; wLook.z = bz + lx * s + lz * c; } return; } } // swung: turn the look the same way so the ball stays centred
  const d = Math.min(d0, CAM_MIN + 1.5); _tv.set(bx + dx / d0 * d, wEye.y, bz + dz / d0 * d);
  for (let i = 1; i <= 12 && !ok(_tv); i++) _tv.y += 1.2; wEye.copy(_tv);
  const ex = bx - wEye.x, ez = bz - wEye.z, el = Math.hypot(ex, ez) || 1; wLook.set(bx + ex / el * 14, by + 1, bz + ez / el * 14); } // risen over a stand: aim nearer the ball so Scout stays in frame
function camStep(dt) { if (G.R) { want(); clearTrees(); } const k = 1 - Math.exp(-dt * ease); eye.lerp(wEye, k); look.lerp(wLook, Math.min(1, k * 1.4));
  if (G.R && G.mode !== 'free' && G.mode !== 'menu' && H().spec.relief) { const gz = H().h(eye.x, -eye.z) + 1.3; if (eye.y < gz) eye.y = gz; } // v6 relief: the eased eye never cuts through a hillside
  cam.position.copy(eye); cam.lookAt(look);
  const s = Math.max(1, cam.position.distanceTo(ball.position) / 9); /* true size up close; grows far away so it stays visible in flight */ if (!G.inCup) ball.scale.setScalar(s); shadow.scale.setScalar(s);
  if (world.flag) { const F = world.flag, u = F.userData; if (!u.base || u.hole !== G.hi) { u.base = F.position.clone(); u.hole = G.hi; u.fo = 0; F.rotation.z = 0; }
    // the flagstick comes out for a short putt (rules.flagOut, the same rule the sim and the server replay use): it lifts and is laid beside the cup
    if (!G.busy && G.st) { const o = !G.st.done && RU.flagOut(distPin(), G.club); if (o !== u.want) { u.want = o; if (world.setFlagOut) world.setFlagOut(o); if (o) { const vx = u.base.x - ball.position.x, vz = u.base.z - ball.position.z; u.ang = Math.atan2(-vz, vx) + .8; } } }   // laid beyond the cup and off the line, angled across the view so it reads on a phone
    const fk = u.fo = Math.max(0, Math.min(1, (u.fo || 0) + (u.want ? 1 : -1) * Math.min(.05, dt || .016) * 1.6)); const la = u.ang || 0; F.position.copy(u.base); F.position.x += .9 * fk * Math.cos(la); F.position.z -= .9 * fk * Math.sin(la); F.rotation.y = fk > 0 ? la : 0; F.position.y += 1.1 * Math.sin(Math.PI * fk) + .07 * fk; /* laid down: rests on the slightly raised terrain mesh, solid pole, a little brighter cloth so it reads at phone size */ F.rotation.z = -fk * Math.PI / 2;
    const fd = cam.position.distanceTo(world.flag.position); world.flag.scale.setScalar(Math.max(1, fd / 45)); if (world.pole) world.pole.material.opacity = G.mode === 'putt' && fd < 14 && fk < .5 ? .55 : 1; if (world.flagCloth) { const q = world.flagGlow || [.23, .07, 0, .25, .1, .03]; world.flagCloth.material.emissive.setRGB(q[0] + q[3] * fk, q[1] + q[4] * fk, q[2] + q[5] * fk); } } }

// ---------- HUD ----------
const club = () => SIM.CLUBS.find(c => c.id === G.club), lie = () => H().surf(G.st.ball[0], G.st.ball[1]), distPin = () => Math.hypot(H().cup[0] - G.st.ball[0], H().cup[1] - G.st.ball[1]);
// v6 relief (Arvenwald): the elevation 'plays like' distance from the ball to a point, for one club (SIM.playsLike: from the sim, still air,
// no slope read). It picks the auto club, places the lay-up and labels the target and the pin. Never fed to a stroke; flat courses read null.
// It is a distance aid, so it works only at the assisted levels (Nelson, 2026-11-03: Beginner and Amateur, never Pro or Elite). The levels
// come from the swing-difficulty branch (AID('distance'), rules.js LEVELS aids); until they are merged every round counts as assisted.
const relief = () => !!(H().spec && H().spec.relief), playsAid = () => typeof AID !== 'function' || AID('distance');
const surfLabel = L => (relief() && L === 'waste' ? 'Scree' : (SIM.SURF[L] || {}).label || L); // v6: the waste on the mountain is loose scree (same lie)
function playsTo(T, cid) { if (!G.st || !relief() || !playsAid()) return null; const h = H(), b = G.st.ball; return SIM.playsLike(cid || G.club, Math.hypot(T[0] - b[0], T[1] - b[1]), h.h(T[0], T[1]) - h.h(b[0], b[1])); }
// the auto club for a target: by flat distance, then again by the plays-like distance for that club (twice, as the factor is per club)
// v7 (CLUBS.md): SIM.pick, the club that really reaches: the lie and its kind, the club vs lie fit, and at the assisted levels the wind
// along the shot and the elevation (every course, not only the relief ones). Pro and Elite get the lie only, as before
const cv = () => RU.clubsV(G.R), lieK = () => G.st ? SIM.lieKind(lie(), G.st.ball, RU.liesV(G.R)) : '';
function pickOpts(T, L) { const b = G.st.ball, h = H(), o = { kind: G.st ? SIM.lieKind(L, b, RU.liesV(G.R)) : '', clubV: cv(), set: G.set };
  if (playsAid()) { const w = (G.windInfo || {}).v; if (w) { o.wind = w; o.aim = Math.atan2(T[0] - b[0], T[1] - b[1]) * 180 / Math.PI; } const dz = h.h(T[0], T[1]) - h.h(b[0], b[1]); if (Math.abs(dz) >= 1) o.dz = dz; }
  return o; }
function suggestTo(T, L) { const b = G.st.ball, d = Math.hypot(T[0] - b[0], T[1] - b[1]); try { return SIM.pick(d, L, pickOpts(T, L)); } catch (e) { return SIM.suggest(d, L); } }
// what the club really carries here (the HUD): the lie, its kind and the fit; the wind and the slope too at the assisted levels
function carryHere(c, L) { if (!c.carry) return 0; const o = pickOpts(G.tgt || H().cup, L); try { return SIM.carryIn(c.id, L, o); } catch (e) { return c.carry * ((SIM.SURF[L] || {}).pow || 1); } }
// one short line under the club: why this club is weak (or good) from this lie, a flier, the auto pick when the player overrode it
function clubNote(c, L) { const F = SIM.clubFit(c.id, L, cv()), k = lieK(), n = [];
  if (F.pow < 1 || F.dif > 1.2) n.push(c.id === 'D' ? (L === 'fairway' || L === 'path' || L === 'fringe' ? '⚠ Driver off the deck: hard to strike' : L === 'bunker' || L === 'pot' ? '⚠ Driver from sand: weak and fat' : '⚠ Driver from the grass: weak and wild')
    : c.wood ? `⚠ ${c.name} from ${L === 'bunker' || L === 'pot' ? 'sand' : 'the rough'}: ${Math.round(F.pow * 100)}% power` : `${c.name}: a little weak here`);
  else if (F.pow > 1) n.push(`✓ ${c.name}: built for sand`);
  else if (cv() === 1 && c.id === 'D' && L !== 'tee') n.push('Driver off the deck');
  if (k === 'flier' && !(c.id === 'PW' || c.id === 'GW' || c.id === 'SW' || c.id === 'LW')) n.push('Flier: runs long');
  if (!G.auto && G.st && c.id !== 'P') { const a = suggestTo(H().cup, L); if (a !== c.id) n.push(`Auto: ${SIM.CLUBS[SIM.clubIndex(a)].name}`); }
  return n.join(' · '); }
const SW = { tee: '#6FB455', fairway: '#5A9B44', semi: '#4F8B3C', rough: '#3F7D35', fescue: '#B3A766', fringe: '#73AE55', green: '#7DC462', bunker: '#E9DAA9', pot: '#D4C08A', waste: '#C3B289', path: '#A9A397' };
// swing-engine-perf: hud() runs every frame at the address; a text or style written only when it changes (the same write each frame
// replaced the text node and dirtied the style and layout of the HUD 60 times a second for nothing)
const tx = (id, v) => { const e = $(id); v = String(v); if (e.textContent !== v) e.textContent = v; }, sty = (id, k, v) => { const e = $(id); if (e['_s' + k] !== v) { e['_s' + k] = v; e.style[k] = v; } };
function hud() { const h = H(), c = club(), L = lie(), S = SIM.SURF[L] || {}, tp = G.res.reduce((a, r) => a + r, 0) + (G.st ? 0 : 0);
  tx('hNo', holeNo(G.hi)); tx('hName', h.name); tx('hSub', `Par ${h.par} · ${fD(h.length)}` + (h.spec && h.spec.real ? ` · real ${h.spec.real} yd` : '') + (h.pin ? ` · ${h.pin.name}` : '')); // swing-augusta-r2: the real scorecard yardage beside the scaled length
  tx('hStroke', G.st.done ? PL(G.st.strokes, 'shot') : `Shot ${G.st.strokes + 1}`); tx('hTot', tp ? (tp > 0 ? '+' : '') + tp : 'E');
  const w = G.windInfo || { v: [0, 0], mph: 0 }, rel = Math.atan2(w.v[0], w.v[1]) * 180 / Math.PI - (G.mode === 'overview' || G.mode === 'map' ? 0 : G.aim);
  sty('wArrow', 'transform', `rotate(${rel}deg)`); tx('wTxt', Math.round(Math.hypot(...w.v) * MPH));
  sty('lieSw', 'background', SW[L] || '#444'); tx('lieName', surfLabel(L));
  const fx = []; if (S.pow < 1) fx.push(`Power ${Math.round(S.pow * 100)}%`); if (S.spin < 1) fx.push(S.spin < .5 ? 'Low spin' : 'Less spin'); if (S.acc) fx.push(`Spread ±${S.acc}°`); if (S.max) fx.push(`${SIM.CLUBS.find(k => k.id === S.max).name} or less`);
  // the lie at the ball (LIES.md): version 2 says the lie kind and the slope in plain words on a line below; version 1 rounds (ranked days
  // before RU.LIES_FROM) keep the old tip
  if (G.st && RU.liesV(G.R) === 2) { const I = RU.lieInfo(h, G.st.ball, G.aim, G.R), fx = $('lieFx'), t = [I.lie, I.slope].filter(Boolean).join('\n');
    tx('lieTip', S.pow < 1 ? ` ${Math.round(S.pow * 100)}%` : ''); if (fx && fx.textContent !== t) fx.textContent = t; }
  else { const lk = G.st ? SIM.lieKind(lie(), G.st.ball) : ''; tx('lieTip', (S.pow < 1 ? ` ${Math.round(S.pow * 100)}%` : '') + (lk === 'flier' ? ' · flier' : lk === 'plugged' ? ' · plugged' : '')); if ($('lieFx')) tx('lieFx', ''); }
  tx('dPin', fD(distPin())); { const pl = c.id === 'P' ? null : playsTo(h.cup, c.id), sm = $('dist').querySelector('small'); if (sm) { const v = pl != null && Math.abs(pl - distPin()) >= 3 ? `plays ${fD(pl)}` : 'pin'; if (sm.textContent !== v) sm.textContent = v; } } // v6 relief
  tx('cName', c.name); { const ck = [c.id, L, G.st.ball, G.auto, G.tgt, (G.windInfo || {}).mph, G.hi].join('|'); if (G.cKey !== ck) { G.cKey = ck;
    tx('cCarry', c.id === 'P' ? `${fD(RU.puttMax(distPin()))} max` : fD(carryHere(c, L)) + (G.auto ? ' · auto' : ''));
    const ne = $('cNote'), t = c.id === 'P' ? '' : clubNote(c, L); if (ne && ne.textContent !== t) { ne.textContent = t; ne.classList.toggle('warn', t.startsWith('⚠')); ne.classList.toggle('good', t.startsWith('✓')); } } }
  document.body.classList.toggle('full', c.id !== 'P'); }
function setClub(id, manual) { if (!SIM.allowed(id, lie())) return; G.club = id; G.auto = !manual; retarget(); hud(); preview(G.live); if (manual && G.mode !== 'menu') { scout.beauty(id, G.set); AU.play('ui'); } }
{ const prev = () => { const i = SIM.clubIndex(G.club); if (i < SIM.CLUBS.length - 1 && !G.busy) setClub(SIM.CLUBS[i + 1].id, true); };
  const next = () => { const i = SIM.clubIndex(G.club); if (i > 0 && !G.busy && SIM.allowed(SIM.CLUBS[i - 1].id, lie())) setClub(SIM.CLUBS[i - 1].id, true); };
  // step on pointerdown so rapid taps each count (no click delay, no double-tap swallowed as zoom); click only for keyboard/AT (detail 0)
  for (const [id, fn] of [['cPrev', prev], ['cNext', next]]) { const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button === 0) fn(); });
    b.addEventListener('click', e => { e.stopPropagation(); if (e.detail === 0) fn(); });
    for (const t of ['pointerup', 'touchstart', 'touchend', 'dblclick']) b.addEventListener(t, e => { e.stopPropagation(); if (t !== 'touchstart' && e.cancelable) e.preventDefault(); }, { passive: false }); }
  // keyboard (v7): Q / ← shorter club, E / → longer, A back to the auto club. Not while typing, flying or in a menu
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !G.R || !G.st || G.busy || !(G.mode === 'aim' || G.mode === 'putt')) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; const k = e.key;
    if (k === 'q' || k === 'Q' || k === 'ArrowLeft') { prev(); e.preventDefault(); } else if (k === 'e' || k === 'E' || k === 'ArrowRight') { next(); e.preventDefault(); }
    else if (k === 'a' || k === 'A') { const id = suggestTo(H().cup, lie()); setClub(id, false); G.auto = true; hud(); } });
  // tap the club name: back to the auto club
  $('cName').addEventListener('click', e => { e.stopPropagation(); if (G.busy || !G.st || G.auto) return; setClub(suggestTo(H().cup, lie()), false); });
  // HUD taps never reach stage/look gesture handlers
  $('club').addEventListener('pointerdown', e => e.stopPropagation());
  for (const t of ['dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  let lastEnd = 0; document.addEventListener('touchend', e => { const n = performance.now(); if (n - lastEnd < 350 && e.cancelable && e.target.closest && e.target.closest('button,.pl,#club')) e.preventDefault(); lastEnd = n; }, { passive: false }); }
function retarget() { const h = H(), b = G.st.ball, c = club(), d = distPin(), pw = (SIM.SURF[lie()] || {}).pow || 1; let T = h.cup; G.tgtSet = false;
  if (relief() && playsAid() && c.carry) { const want = c.carry * pw + 12; if (c.carry * pw * 1.08 < playsTo(h.cup, c.id)) { let dd = want; for (let i = 0; i < 4; i++) { const q = h.alongFairway(b, dd); if (!q) break; T = q; dd += want - playsTo(q, c.id); } } } // v6: lay up where the club really lands
  else if (c.carry && c.carry * pw * 1.08 < d) T = h.alongFairway(b, c.carry * pw + 12) || h.cup; G.aim = Math.atan2(T[0] - b[0], T[1] - b[1]) * 180 / Math.PI; G.target = Math.hypot(T[0] - b[0], T[1] - b[1]); G.tgt = T.slice(); }
// short auto-fading hint pill; once-keys show a hint only the first time ever (How to play holds the explanation)
// first-time demo: a ghost finger draws the gesture twice (swing: slow pull down then up through; flick: short fast up; push: smooth slow up), then fades. Any touch stops it.
function demo(kind) { const x0 = innerWidth * .5, y0 = innerHeight * .62, F = Math.min(innerWidth, innerHeight) * .42, T0 = performance.now(), D = kind === 'swing' ? 1900 : kind === 'flick' ? 900 : 1500;
  const at = u => kind === 'swing' ? (u < .6 ? [x0, y0 + F * .5 * Math.sin(u / .6 * Math.PI / 2)] : [x0 + (u - .6) * 30, y0 + F * .5 - F * 1.1 * Math.min(1, (u - .6) / .3)])
    : kind === 'flick' ? [x0, y0 - F * .55 * Math.min(1, u * u * 2.2)] : [x0, y0 - F * .4 * u];
  const stop = () => { demo.on = false; drawTrace(G.lastSwing, .45); }; demo.on = true; addEventListener('pointerdown', stop, { once: true });
  const f = now => { if (!demo.on) return; const t = (now - T0) / D; if (t >= 2.15 || G.busy) return stop(); const u = Math.min(1, t % 1 / .92), P = []; for (let k = 0; k <= 24; k++) P.push(at(u * k / 24));
    tcx.clearRect(0, 0, innerWidth, innerHeight); tcx.save(); tcx.globalAlpha = .55 * (t > 2 ? (2.15 - t) / .15 : 1); tcx.lineCap = tcx.lineJoin = 'round'; tcx.strokeStyle = '#fff'; tcx.lineWidth = 4; tcx.beginPath(); P.forEach((p, i) => i ? tcx.lineTo(p[0], p[1]) : tcx.moveTo(p[0], p[1])); tcx.stroke();
    const E = P[P.length - 1]; tcx.fillStyle = '#fff'; tcx.beginPath(); tcx.arc(E[0], E[1], 13, 0, 7); tcx.fill(); tcx.restore(); requestAnimationFrame(f); }; requestAnimationFrame(f); }
// gentle easing for new players: the first few rounds forgive some wobble (strike quality only; a flush swing is unchanged, so the ceiling stays)
const easeK = () => { const n = +localStorage.getItem('g3.rounds') || 0; return n < 2 ? .7 : n < 5 ? .85 : 1; };
function tip(t, once, ms = 2600) { const e = $('tip'); if (once) { const k = 'g3.h.' + once; if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); }
  clearTimeout(tip.t); if (!t) { e.classList.remove('on'); return; } e.textContent = t; e.classList.add('on'); tip.t = setTimeout(() => e.classList.remove('on'), ms); return true; }
function fb(big, small, ms = 1800) { const e = $('fb'); e.innerHTML = `<b>${big}</b><span>${small || ''}</span>`; e.classList.add('on'); clearTimeout(fb.t); fb.t = setTimeout(() => e.classList.remove('on'), ms / FAST); }
function coach() {}
const mode = m => { G.mode = m; document.body.dataset.mode = m; document.body.classList.toggle('address', m === 'aim' || m === 'putt'); document.body.classList.toggle('flying', m === 'flight' || m === 'landing' || m === 'rollputt'); };

// ---------- flow ----------
// the assist level (rules.js LEVELS: Beginner, Amateur, Pro, Elite; docs/systems-design.md section 1). The player picks it (ss.level,
// Amateur until then); a new golfer's first Daily plays at Beginner until the guided first hole is done (the guided hole is that Daily's
// first hole). A round keeps its level from the start: it is in the record, and the replay plays at it (Beginner and Amateur help the strike).
const firstDaily = (md, ch) => !localStorage.getItem('g3.guided') && md === 'daily' && !ch;
const levelFor = (md, ch) => firstDaily(md, ch) ? 'beginner' : RU.LEVELS[localStorage.getItem('ss.level')] ? localStorage.getItem('ss.level') : 'intermediate';
const AID = k => !!(RU.LEVELS[G.R && G.R.level] || RU.LEVELS.intermediate).aids[k]; // what this level shows
// opt (a course round from the picker): { label: the round's name on the card and in the share ('Augusta National · Full 18', 'Amen Corner'),
// start: the number of its first hole (a back nine is 10-18, Amen Corner 11-13), link: the link the share ends with (?mode=amen) }
function startRound(md, ch, holes, opt) { G.R = holes ? { ...RU.round(KEY, 'weekend'), mode: md, holes, ...(opt ? { label: opt.label || '', start: opt.start || 1, link: opt.link || '' } : {}) } : RU.round(ch ? ch.key : KEY, md); G.R.level = levelFor(md, ch); G.res = []; G.log = []; rankedStart(md, ch); clubsFor(md); G.ghost = ch && ch.inputs && ch.inputs.length ? ghostFrom(ch) : null; G.guide = !localStorage.getItem('g3.guided') && md === 'daily' && !ch ? 0 : -1;
  if (G.R.key !== world.sky._key) { world = makeWorld(R3, G.R.key, VIS(G.R.sky)); world.sky._key = G.R.key; } dropStage(world); G.taking = null;
  document.body.classList.add('play'); AU.music(true); AU.duck(true); { const vs = VIS(G.R.sky); AU.sky({ mph: G.R.sky.mph, weather: vs.weather, time: vs.time }); } startHole(0); }
// Shader warm-up: compile every material in the hole (hidden FX/Scout included) off the first frames via
// KHR_parallel_shader_compile (MMStudiosInfra.warm, the core), so the first swing/tracer/splash doesn't hitch. Once more when Scout's rig arrives.
let _warmScoutDone = false, _warmTries = 0;
function warmShaders() { if (!window.MMStudiosInfra || /[?&]nowarm/.test(location.search)) return; const t0 = performance.now(), hid = [], tmp = scout.ready && scout.root.parent !== world.scene;
  if (tmp) world.scene.add(scout.root);
  // the shot's effects are made at the first shot, so the compile cannot see them: make the tracer and puffs now (flightFx is made once
  // and stays), and show the compile one mesh with the impact spray's material (a transparent MeshStandardMaterial: one program for
  // every spray, divot and tee, whatever the colour). Without this, two programs linked in the first shot (probe 2026-11-03)
  flightFx(world); sprayIn(); const probe = new THREE.Mesh(fxGeo, FX.warmMat || (FX.warmMat = new THREE.MeshStandardMaterial({ roughness: .9, transparent: true }))); world.scene.add(probe);
  world.scene.traverse(o => { if (o.visible === false) { hid.push(o); o.visible = true; } });
  let p; try { p = window.MMStudiosInfra.warm(R3, world.scene, cam, { hidden: false }); } catch (e) { p = Promise.resolve(); } for (const o of hid) o.visible = false; if (tmp) world.scene.remove(scout.root); world.scene.remove(probe);
  p.then(() => { G.warmMs = Math.round(performance.now() - t0); }).catch(() => {});
  if (!_warmScoutDone && scout.on) { _warmScoutDone = true; const w = () => scout.ready ? warmShaders() : (++_warmTries < 60 && setTimeout(w, 500)); setTimeout(w, 500); } }
// a hole starts when its scene is in: the menu's hole as it is (Tee off on today's round), or the hole made while the hole-out card showed
// (world.js stageHole: Next hole only swaps it in; if the player is quicker than the slices, the card stays until they end, with no long
// task). Any other start builds the hole at once, as before (the first hole of a round, the test and tool calls). G.hi changes only when
// the new scene is in, so the old hole stays whole on screen until then
function startHole(i) { const h = HO.hole(G.R.holes[i]), R0 = G.R; if (G.taking === h) return; G.taking = h; LIE.clear(); // at once: the last spot's marks must not show on the new hole while it is made
  const reuse = world.H === h && world.holeG && world.holeNum === i + 1, staged = !reuse && world.stage && world.stage.H === h && world.stage.num === i + 1;
  // the shader warm-up: a staged hole's new programs were linked before the swap; the first hole warms the shot's effects and Scout too
  const go = () => { if (G.R !== R0 || G.taking !== h) return; G.taking = null; world.holeNum = i + 1; G.hi = i; holeIn(i, h, i === 0 || !staged); };
  if (reuse) return go(); if (staged) { G.busy = true; G.fly = null; return takeHole(world, h, { num: i + 1, label: holeNo(i) }, go); } // no stroke on the old hole meanwhile
  dropStage(world); buildHole(world, h, { num: i + 1, label: holeNo(i) }); go(); }
function holeIn(i, h, warm) { dropMarks(null); LIE.clear(); /* the last hole's marks must not show on this one */ AU.gallery && AU.gallery((h.crowd || []).reduce((n, c) => n + (c.n || 0), 0)); for (const o of FX.marks.splice(0)) world.scene.remove(o); if (i === 0 && G.set !== 'starter') setTimeout(() => scout.beauty(G.club, G.set, 2600), 2600); addAll(); if (warm) warmShaders(); G.st = RU.start(h.id); G.t = 0; G.busy = true; G.fly = null;
  G.windInfo = RU.windFor(G.R, h.id, 0); placeBall(...h.tee); setLine(trail, null); world.fx && world.fx.tracer(null); setLine(aimLine, null); ring.visible = false; $('card').classList.remove('on');
  drawGhost(); grainArrows(h); G.lastSwing = null; drawTrace(null); retarget(); G.club = suggestTo(h.cup, 'tee'); mode('overview'); $('skip').style.display = 'block'; hud();
  tip(''); if (window.SSUI && SSUI.holeStart) SSUI.holeStart(h);
  // the next hole's ground is made in idle time while this one is played (world.js prepareHole), so Next hole does not freeze
  if (G.R && G.R.holes[i + 1]) prepNext(G.R.holes[i + 1]); } // at once: the worker runs on its own thread, and the slices only take idle time
// a hole's contour scale comes from the worker first (its one-shot search was the last long task of a hole change), then its ground is made
// in idle slices. Without a worker (a file:// page, an old browser) or on an error, the slices do it all
const HW = (() => { try { return typeof Worker === 'function' ? new Worker('hole-worker.js') : null; } catch (e) { return null; } })();
function prepNext(id) { if (!HW) return prepareHole(world, HO.hole(id)); const R0 = G.R;
  const on = e => { if (!e.data || e.data.id !== id) return; HW.removeEventListener('message', on); const d = e.data; if (G.R !== R0) return; // a new round started meanwhile
    if (d.base && d.pins && HO.hole(d.base).setPins) HO.hole(d.base).setPins(d.pins); const H = HO.hole(id); if (H.contourK) H.contourK(d.k); if (d.grid && !H.surfGrid) H.surfGrid = d.grid; prepareHole(world, H); }; // the ground types too (world.js splat)
  HW.addEventListener('message', on); HW.addEventListener('error', () => prepareHole(world, HO.hole(id)), { once: true }); HW.postMessage({ id }); }
$('skip').onclick = () => { if (G.mode === 'overview') address(); };
function address() { const h = H(), L = lie(), d = distPin(); G.windInfo = RU.windFor(G.R, h.id, G.st.strokes); AU.wind && AU.wind(G.windInfo.mph); AU.flag && AU.flag(d < 40);
  G.club = suggestTo(h.cup, L); G.auto = true; retarget(); G.look = [0, 0]; mode(G.club === 'P' ? 'putt' : 'aim'); world.grid.visible = G.mode === 'putt'; G.busy = false; G.t = 0; G.fly = null;
  $('skip').style.display = 'none'; pad.reset(); pad.lock(false); hud(); preview(null);
  if (world.grain) world.grain.visible = G.mode === 'putt'; drawTrace(G.mode === 'aim' ? G.lastSwing : null, .45);
  const sl = slopeTip(), k = SWG.kindFor(G.club);
  if (G.mode === 'putt') { if (tip('Push ↑ for pace', 'putt')) demo('push'); } else if (k === 'flick') { if (tip('Flick ↑ for distance', 'flick')) demo('flick'); }
  else if (tip('Swipe ↓ then ↑', 'swing')) demo('swing'); else if (sl) tip(sl, 'slope' + sl);
  if (G.guide === 0) G.guide = 1; scoutAddress(); lieShow(); }
const pad = IN.strikePad($('pad'), { onChange: () => preview(G.live) });
function preview() { showTarget(); }

// ---------- new skill controls: swing / flick / push gestures, landing target, swing trace ----------
const FULLPX = () => Math.min(innerWidth, innerHeight) * .42;
const tcv = document.getElementById('trace'), tcx = tcv.getContext('2d');
function sizeTrace() { const d = Math.min(2, devicePixelRatio); tcv.width = innerWidth * d; tcv.height = innerHeight * d; tcx.setTransform(d, 0, 0, d, 0, 0); drawTrace(G.lastSwing, .45); } addEventListener('resize', sizeTrace);
function drawTrace(T, alpha = 1) { tcx.clearRect(0, 0, innerWidth, innerHeight); if (!T || !T.pts || T.pts.length < 2) return; const P = T.pts; tcx.save(); tcx.globalAlpha = alpha; tcx.lineCap = tcx.lineJoin = 'round';
  const ib = T.f && T.f.parts ? T.f.parts.ib : 0, q = T.r ? T.r.q : 1, col = !T.r ? '#FFFFFF' : q >= .97 ? '#7CF08A' : q >= .75 ? '#FFD24A' : q >= .45 ? '#FF9A3C' : '#FF4A3C';
  const seg = (a, b, c, w) => { tcx.beginPath(); tcx.moveTo(P[a][0], P[a][1]); for (let i = a + 1; i <= b; i++) tcx.lineTo(P[i][0], P[i][1]); tcx.strokeStyle = c; tcx.lineWidth = w; tcx.stroke(); };
  tcx.shadowColor = 'rgba(0,0,0,.6)'; tcx.shadowBlur = 4; if (ib > 0) seg(0, ib, 'rgba(255,255,255,.55)', 4); seg(ib, P.length - 1, col, 6);
  if (T.f && T.f.c === 'swing') { const B = P[ib], E = P[P.length - 1]; tcx.setLineDash([6, 6]); tcx.beginPath(); tcx.moveTo(B[0], B[1]); tcx.lineTo(E[0], E[1]); tcx.strokeStyle = 'rgba(255,255,255,.7)'; tcx.lineWidth = 2; tcx.stroke(); tcx.setLineDash([]);
    tcx.beginPath(); tcx.arc(P[0][0], P[0][1], 7, 0, 7); tcx.strokeStyle = '#fff'; tcx.lineWidth = 2; tcx.stroke(); }
  if (T.label) { const E = P[P.length - 1]; tcx.shadowBlur = 6; tcx.font = '800 15px Barlow, system-ui'; tcx.fillStyle = col; tcx.textAlign = E[0] > innerWidth * .6 ? 'right' : 'left'; tcx.fillText(T.label.toUpperCase(), E[0] + (tcx.textAlign === 'right' ? -10 : 10), Math.max(20, E[1] - 12)); }
  tcx.restore(); }
function slopeTip() { if (!G.st) return ''; if (RU.liesV(G.R) === 2) return RU.lieInfo(H(), G.st.ball, G.aim, G.R).slope; const s = RU.slopeAt(H(), G.st.ball, G.aim), w = [];
  if (Math.abs(s.up) > .03) w.push(s.up > 0 ? 'Uphill ↗ higher' : 'Downhill ↘ lower'); if (Math.abs(s.side) > .03) w.push(s.side > 0 ? 'Above feet → draw' : 'Below feet → fade');
  return w.join(' · '); }
function showTarget() { setLine(aimLine, null); if (!G.st || G.busy || G.mode !== 'aim' || !G.tgt || !AID('ring')) { ring.visible = false; return; } const h = H(), T = G.tgt; ring.visible = true;
  ring.position.copy(W(T[0], T[1], h.h(T[0], T[1]) + .06)); ring.scale.setScalar(Math.max(1.6, cam.position.distanceTo(ring.position) / 22)); }
function placeTarget(px, py) { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight * 2 - 1)), cam);
  // march the ray over the course heightfield (trees and props do not block a landing spot)
  const h0 = H(), o = rc.ray.origin, dv = rc.ray.direction; let hitP = null, prev = 0;
  for (let t = 1; t < 1500; t += t < 100 ? .5 : 2) { const x = o.x + dv.x * t, y = -(o.z + dv.z * t), z = o.y + dv.y * t; if (z <= h0.h(x, y)) { hitP = [x, y]; break; } prev = t; } if (!hitP) return false;
  const x = hitP[0], y = hitP[1], b = G.st.ball, d = Math.hypot(x - b[0], y - b[1]); if (d < 3) return false;
  G.tgt = [x, y]; G.tgtSet = true; G.aim = Math.atan2(x - b[0], y - b[1]) * 180 / Math.PI; G.target = d; showTarget(); scoutAddress();
  const pl = playsTo([x, y]), dz = relief() ? h0.h(x, y) - h0.h(b[0], b[1]) : 0; tip(`◎ ${fD(d)}${pl != null && Math.abs(pl - d) >= 3 ? ` · plays ${fD(pl)} ${dz < 0 ? '↓' : '↑'}` : ''} · ${surfLabel(H().surf(x, y))}`); return true; }
// sweet-spot tick: a faint mark on the backswing trail at the pullback (or release speed) that carries the suggested distance
function sweetP() { if (!G.st) return null; const h = H(), b = G.st.ball, cid = G.club, L = lie(), w = (G.windInfo || { v: [0, 0] }).v, key = [cid, b, G.aim, G.target, L].join('|');
  if (G.sweet && G.sweet.key === key) return G.sweet; let lo = .02, hi = 1, want, meas;
  if (cid === 'P') { const d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), hc = Object.create(h); hc.cup = [1e6, 1e6]; want = d + .25; const pm = Math.max(8, Math.min(32, d * 2 + 4));
    meas = p => { const r = SIM.shoot(hc, b, G.aim, 'P', p, 0, 0, [0, 0], { puttMax: pm, lie: L, ballV: RU.ballV(G.R) }); return Math.hypot(r.end[0] - b[0], r.end[1] - b[1]); }; }
  else { want = G.target || 100; meas = p => SIM.shoot(h, b, G.aim, cid, p, 0, 0, w, { lie: L, calm: true, lieV: RU.liesV(G.R), ballV: RU.ballV(G.R), clubV: RU.clubsV(G.R) }).carry || 0; }
  try { if (meas(hi) < want) lo = hi; else for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (meas(m) < want) lo = m; else hi = m; } } catch (e) { return null; }
  const S = SIM.SURF[L] || {}, wm = Math.hypot(w[0], w[1]) * 2.237, al = Math.max(.25, Math.min(1, 1 - (S.acc || 0) / 6 - wm / 40)) * .32;
  return G.sweet = { key, p: (lo + hi) / 2, alpha: al }; }
function drawSweet(P0) { if (!AID('tick')) return; const sw = sweetP(); if (!sw || !P0) return; const kind = SWG.kindFor(G.club), full = SWG.fullFor(kind, FULLPX(), G.club);
  const off = kind === 'swing' ? sw.p * full : SWG.speedFor(kind, full, G.club, sw.p) * 110, y = P0[1] + (kind === 'swing' ? off : -off);
  tcx.save(); tcx.globalAlpha = sw.alpha; tcx.strokeStyle = '#fff'; tcx.lineWidth = 2; tcx.lineCap = 'round'; tcx.beginPath(); tcx.moveTo(P0[0] - 14, y); tcx.lineTo(P0[0] + 14, y); tcx.stroke();
  const lp = G.lastPutt; if (kind === 'push' && lp && lp.hole === H().id) { const yl = P0[1] - SWG.speedFor('push', full, 'P', lp.p) * 110; tcx.globalAlpha = .45; tcx.strokeStyle = '#8FC3FF'; tcx.setLineDash([3, 4]); tcx.beginPath(); tcx.moveTo(P0[0] - 10, yl); tcx.lineTo(P0[0] + 10, yl); tcx.stroke(); } // ghost of the last putt's pace
  tcx.restore(); }
// ---------- drag distance guide (putter, SW, LW): visual only, never fed to the sim ----------
// nominal flat-ground prediction (no error, no wind, no slope): ring on the ground + a short label by the finger, and reference
// ticks along the drag. Flat on purpose: the read of the break stays the player's job.
const GD_CLUBS = { P: [1, 3, 6, 10], SW: [20, 40, 60], LW: [20, 40, 60] };
let GD = null;
function guideTable() { const h = H(), b = G.st.ball, cid = G.club, L = lie(), key = [cid, b, L, h.id].join('|'); if (GD && GD.key === key) return GD;
  const putt = cid === 'P', d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), pm = RU.puttMax(d);
  const flat = { h: () => 0, surf: () => putt ? 'green' : 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [1e6, 1e6], green: h.green && Object.assign({}, h.green, { grain: [0, 0] }), spec: h.spec };   /* v4-green: same stimp as this hole, no grain (grain + slope are what 'plays X m' reads) */
  const meas = p => { try { const r = putt ? SIM.shoot(flat, [0, 0], 0, 'P', p, 0, 0, [0, 0], { puttMax: pm, lie: L }) : SIM.shoot(flat, [0, 0], 0, cid, p, 0, 0, [0, 0], { lie: L, still: true });
    return putt ? Math.hypot(r.end[0], r.end[1]) : (r.carry || 0); } catch (e) { return 0; } };
  const ps = [], ds = []; for (let i = 0; i <= 24; i++) { const p = .02 + .98 * Math.pow(i / 24, 1.6); ps.push(p); ds.push(meas(p)); }
  for (let i = 1; i < ds.length; i++) ds[i] = Math.max(ds[i], ds[i - 1]);   // monotone for interpolation
  if (!GD) { const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#FFF6DC', transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.visible = false; world.scene.add(ring); GD = { ring }; }
  return Object.assign(GD, { key, putt, ps, ds }); }
const gdD = (T, p) => { const { ps, ds } = T; if (p <= ps[0]) return ds[0]; for (let i = 1; i < ps.length; i++) if (p <= ps[i]) return ds[i - 1] + (ds[i] - ds[i - 1]) * (p - ps[i - 1]) / (ps[i] - ps[i - 1]); return ds[ds.length - 1]; };
const gdP = (T, d) => { const { ps, ds } = T; if (d <= ds[0]) return ps[0]; for (let i = 1; i < ds.length; i++) if (d <= ds[i]) return ps[i - 1] + (ps[i] - ps[i - 1]) * (d - ds[i - 1]) / ((ds[i] - ds[i - 1]) || 1); return null; };
function guideOff() { if (GD) GD.ring.visible = false; }
function drawGuide(P) { const cid = G.club; if (!AID('distance') || !GD_CLUBS[cid] || !G.st || !P || P.length < 2) return guideOff(); const T = guideTable(), kind = SWG.kindFor(cid), full = SWG.fullFor(kind, FULLPX(), cid);
  const off2p = off => { let lo = 0, hi = 1; if (SWG.speedFor(kind, full, cid, 1) * 110 <= off) return 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (SWG.speedFor(kind, full, cid, m) * 110 < off) lo = m; else hi = m; } return (lo + hi) / 2; };
  const P0 = P[0], q = P[P.length - 1], off = P0[1] - q[1];
  tcx.save(); tcx.font = '600 11px system-ui, sans-serif'; tcx.textBaseline = 'middle'; tcx.lineCap = 'round'; let lastY = 1e9;
  for (const dm of GD_CLUBS[cid]) { const p = gdP(T, dm); if (p == null) continue; const y = P0[1] - SWG.speedFor(kind, full, cid, p) * 110; if (Math.abs(lastY - y) < 16 || y < 70) continue; lastY = y;
    tcx.globalAlpha = .55; tcx.strokeStyle = '#fff'; tcx.lineWidth = 1.5; tcx.beginPath(); tcx.moveTo(P0[0] - 26, y); tcx.lineTo(P0[0] - 18, y); tcx.stroke();
    tcx.globalAlpha = .7; tcx.fillStyle = '#fff'; tcx.textAlign = 'right'; tcx.fillText(dm + '', P0[0] - 30, y); }
  if (off > 8) { const d = gdD(T, off2p(off)), h = H(), b = G.st.ball, a = G.aim * Math.PI / 180, x = b[0] + Math.sin(a) * d, y = b[1] + Math.cos(a) * d, r = T.putt ? .2 : Math.max(.7, d * .025);
    GD.ring.position.copy(W(x, y, h.h(x, y) + .04)); GD.ring.scale.setScalar(r); GD.ring.visible = true;
    const txt = d < 20 ? fD(d, 1) : fD(d); tcx.globalAlpha = .92; tcx.font = '700 13px system-ui, sans-serif'; tcx.textAlign = 'left'; tcx.lineWidth = 3; tcx.strokeStyle = 'rgba(40,30,20,.55)';
    tcx.strokeText(txt, q[0] + 22, q[1] - 6); tcx.fillStyle = '#FFF6DC'; tcx.fillText(txt, q[0] + 22, q[1] - 6); if (T.putt && GR && GR.info && GR.info.plays != null && Math.abs(GR.info.plays - GR.info.d) >= .2) { const t2 = 'plays ' + fD(GR.info.plays, 1); tcx.font = '600 11px system-ui, sans-serif'; tcx.strokeText(t2, q[0] + 22, q[1] + 10); tcx.fillText(t2, q[0] + 22, q[1] + 10); } /* v4-green: the putt's flat-equivalent length */ } else GD.ring.visible = false;
  tcx.restore(); }
function gestureShot(pts) { const kind = SWG.kindFor(G.club), f = SWG.features(pts, kind, FULLPX(), G.club);
  if (f.err) { tip(f.err === 'back' ? '↓ first, then ↑' : f.err === 'through' ? 'Swing through ↑' : 'Push further ↑'); drawTrace(null); return null; }
  if (f.p < (kind === 'swing' ? 20 : 6)) { tip(kind === 'swing' ? 'Longer ↓' : 'Faster'); drawTrace(null); return null; }
  f.wob = Math.round(f.wob * easeK()); const st = pad.get(), a = (((G.aim + f.aim) % 360) + 360) % 360, putt = G.club === 'P';
  const I = { a: Math.round(a * 100), p: f.p, sx: putt ? 0 : st.sx, sy: putt ? 0 : st.sy, club: G.club, ms: f.ms, c: f.c, path: f.path, wob: f.wob, set: G.set, ...(G.up ? { up: G.up } : {}) };
  if (!putt && G.tgt) { I.tx = Math.round(G.tgt[0] * 10); I.ty = Math.round(G.tgt[1] * 10); }
  const r = SWG.resolve(I, RU.slopeAt(H(), G.st.ball, a, RU.liesV(G.R))); G.lastSwing = { pts, f, r, label: putt ? '' : SWG.short(r, f.c), words: SWG.words(r, f.c) };
  drawTrace(G.lastSwing); play(I); return I; }
// each touch sample keeps its own event time (and every coalesced sample between frames), not the handler's clock: batched events
// used to share one performance.now(), which spiked or flattened the measured speed
const evT = e => e.timeStamp > 0 ? e.timeStamp : performance.now();
{ let g = null; const st = $('stage');
  st.addEventListener('pointerdown', e => { if (!NEWC() || g || G.busy || !(G.mode === 'aim' || G.mode === 'putt')) return; g = { id: e.pointerId, pts: [[e.clientX, e.clientY, evT(e)]] }; st.setPointerCapture(e.pointerId); drawTrace(null); drawSweet(g.pts[0]); });
  st.addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; const P = g.pts; for (const c of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) P.push([c.clientX, c.clientY, evT(c)]); { const k = SWG.kindFor(G.club), fu = SWG.fullFor(k, FULLPX(), G.club), d0 = P[0], q = P[P.length - 1];
      if (k === 'swing') { if (!g.top) { const bk = Math.max(0, q[1] - d0[1]) / fu; if (q[1] < g.maxY - 12) g.top = true; g.maxY = Math.max(g.maxY || 0, q[1]); scout.pose(-Math.min(1.05, bk)); } }
      else if (!g.top) { const bk = Math.max(0, q[1] - d0[1]) / (fu * .3), fw = d0[1] - q[1]; if (fw > 12) g.top = true; else scout.pose(-Math.min(1, Math.max(.25, bk))); } }
    if (P.length % 2 === 0) { drawTrace({ pts: P.map(p => [p[0], p[1]]) }, .8); drawSweet(P[0]); drawGuide(P); } });
  // v5c: a drag that leaves the window (pointer capture lost, window blur, the mouse leaving the document) ends like a release from the last point
  // seen when it was a real stroke (moved 10 px and turned through), and is cancelled otherwise; it never stays stuck
  const cancel = () => { if (!g) return; g = null; drawTrace(null); scout.pose(0); guideOff(); };
  const outside = () => { if (!g) return; const P = g.pts, d0 = P[0], q = P[P.length - 1]; if (g.top && Math.hypot(q[0] - d0[0], q[1] - d0[1]) >= 10) release({ pointerId: g.id, clientX: 0, clientY: 0 }); else cancel(); };
  G.dragOutside = outside; G.dragActive = () => !!g;
  st.addEventListener('lostpointercapture', e => { if (g && e.pointerId === g.id) setTimeout(() => { if (g && e.pointerId === g.id) outside(); }, 0); });
  addEventListener('blur', outside); document.addEventListener('mouseleave', outside); document.documentElement.addEventListener('mouseleave', outside);
  const release = e => { if (!g || e.pointerId !== g.id) return; const P = g.pts; g = null; guideOff(); { const L = P[P.length - 1]; if (Math.hypot(e.clientX - L[0], e.clientY - L[1]) < 40 && (e.clientX || e.clientY)) P.push([e.clientX, e.clientY, Math.max(L[2], evT(e))]); }
    const t0 = P[0][2], pts = P.map(p => [p[0], p[1], Math.round((p[2] - t0) * 10) / 10]), moved = Math.max(...pts.map(p => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])));
    if (moved < 10) scout.pose(0);
    if (moved < 10) { if (G.mode === 'aim') placeTarget(pts[0][0], pts[0][1]); drawTrace(G.lastSwing, .45); return; }
    if (!gestureShot(pts)) scout.pose(0); };
  st.addEventListener('pointerup', release);
  st.addEventListener('pointercancel', e => { if (g && e.pointerId === g.id) outside(); }); }
// grain arrows on the green (gold), shown with the slope arrows when putting
// ---------- green read (v4-green redesign, PGA 2K / Golf Clash style, minimal) ----------
// 1) a thin slope grid draped on the green: lines shaded by steepness, a slow band of light travelling downhill (faster = steeper)
// 2) a compact chip by the cup: height change, break side and strength (pips) for a putt struck at the cup
// 3) pace: 'plays X m' = the flat-ground distance that needs the same strike as this putt on the real green (live SIM.shoot)
// The curved path is never drawn: reading the break stays the player's job. Visual only; nothing here feeds the sim.
const LOWFX = Q.lite; // a weak device or ?lowfx=1 (core/mm-studios-infra.js; quality.js)
const GLIFT = .06, GPOFF = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 };   // above the 1.75 m terrain mesh (it can sit above the exact height on crowned greens), pulled forward in depth
function accAt(h, x, y) { const gr = h.grad(x, y), gn = (h.green && h.green.grain) || [0, 0]; return [-9.81 * gr[0] * .9 + gn[0] * .12, -9.81 * gr[1] * .9 + gn[1] * .12]; }
let GR = null;
function readBuild(h) { if (GR) { GR.mesh.parent && GR.mesh.parent.remove(GR.mesh); GR.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o !== GR.mesh && o.material) o.material.dispose(); }); GR = null; } readChip(null); if (!h.green) return;
  const g0 = h.green, S = LOWFX ? .9 : .6, wd = LOWFX ? .03 : .022, pos = [], sp = [], dr = [], st = [], idx = []; let vi = 0;
  const SGd = h.surfGrid, gid = HO.SID.indexOf('green'), on = SGd && window.GolfSurfGrid ? (x, y) => GolfSurfGrid.at(SGd, x, y, -1) === gid : (x, y) => h.surf(x, y) === 'green'; // the drawn grid (the same cells as H.surf, made by the worker): no cold H.surf calls at Next hole
  // v5c: the grid is warped to the green's real surface with the relief exaggerated (EXG x, measured up from the lowest point, so it never dips into the turf); physics untouched
  let hLo = 1e9, hHi = -1e9; for (let R = Math.max(g0.rx, g0.ry) + 2, x = g0.x - R; x <= g0.x + R; x += .5) for (let y = g0.y - R; y <= g0.y + R; y += .5) if (on(x, y)) { const z = h.h(x, y); hLo = Math.min(hLo, z); hHi = Math.max(hHi, z); }
  const EXG = 4, kx = Math.min(EXG - 1, .35 / Math.max(.01, hHi - hLo)), zx = (x, y) => { const z = h.h(x, y); return z + (z - hLo) * kx; }; // 4x relief, but never more than 35 cm of added lift on big greens
  const seg = (x0, y0, x1, y1) => { const tx = x1 - x0, ty = y1 - y0, tl = Math.hypot(tx, ty), nx = -ty / tl * wd, ny = tx / tl * wd;
    for (const [x, y] of [[x0, y0], [x1, y1]]) { const a = accAt(h, x, y), m = Math.hypot(a[0], a[1]) || 1e-6, z = zx(x, y) + GLIFT;
      for (const s of [1, -1]) { const p = W(x + nx * s, y + ny * s, z); pos.push(p.x, p.y, p.z); sp.push(x, y); dr.push(a[0] / m, a[1] / m); st.push(Math.min(1, m / .3)); } }
    idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2); vi += 4; };
  for (let R = Math.max(g0.rx, g0.ry) + 1, x = g0.x - R; x <= g0.x + R; x += S) for (let y = g0.y - R; y <= g0.y + R; y += S) { if (!on(x, y)) continue; if (on(x + S, y)) seg(x, y, x + S, y); if (on(x, y + S)) seg(x, y, x, y + S); }
  if (!idx.length) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('sp', new THREE.Float32BufferAttribute(sp, 2));
  geo.setAttribute('dr', new THREE.Float32BufferAttribute(dr, 2)); geo.setAttribute('st', new THREE.Float32BufferAttribute(st, 1)); geo.setIndex(idx);
  const U = { uT: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Vector2(h.cup[0], h.cup[1]) }, uB: { value: new THREE.Vector2(1e6, 1e6) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...GPOFF,
    vertexShader: `attribute vec2 sp; attribute vec2 dr; attribute float st; varying float vW; varying float vS; varying float vC; uniform float uT; uniform vec2 uC; uniform vec2 uB;
      void main(){ float v = st < .33 ? .22 : st < .66 ? .45 : .8;                       // three steady speeds (= the chip's pips): the wave stays coherent
        float ph = dot(sp, dr) / 2.2 - uT * v; vW = pow(.5 + .5 * cos(6.2832 * ph), 6.); vS = st; vC = smoothstep(.45, 1.1, length(sp - uC)) * smoothstep(.25, .6, length(sp - uB));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying float vW; varying float vS; varying float vC; uniform float uA;
      void main(){ vec3 c = mix(vec3(.92, 1., .95), vec3(1., .66, .25), smoothstep(.15, .9, vS)); float a = (.12 + .16 * vS + vW * (.25 + .4 * vS)) * vC * uA; gl_FragColor = vec4(c * (1. + vW * .4), a); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.visible = false; world.scene.add(mesh); GR = { mesh, U, h, key: '', info: null, lo: hLo, hi: hHi };
  readExtras(h, mesh, on, S); }
// v5b: elevation shading (lighter high, darker low, with soft 4 cm contour bands) and downhill slope arrows (longer, warmer and more opaque = steeper,
// so the speed of the run reads at a glance). Children of the grid mesh, so they show, hide and go with it; both are cheap enough for low effects.
function readExtras(h, mesh, on, S) { const g0 = h.green, cup = h.cup;
  { const ES = LOWFX ? .8 : .5, GRR = Math.max(g0.rx, g0.ry) + 2, nx = Math.ceil(2 * GRR / ES) + 1, ny = nx, x0 = g0.x - GRR, y0 = g0.y - GRR, pos = [], hz = [], idx = [], ix = new Int32Array(nx * ny).fill(-1); let lo = 1e9, hi = -1e9, n = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = x0 + i * ES, y = y0 + j * ES; if (!on(x, y)) continue; const z = h.h(x, y); lo = Math.min(lo, z); hi = Math.max(hi, z); const p = W(x, y, z + GLIFT * .8); pos.push(p.x, p.y, p.z); hz.push(z); ix[i * ny + j] = n++; }
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) { const a = ix[i * ny + j], b = ix[(i + 1) * ny + j], c = ix[i * ny + j + 1], d = ix[(i + 1) * ny + j + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; idx.push(a, b, c, b, d, c); }
    if (idx.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('hz', new THREE.Float32BufferAttribute(hz, 1)); geo.setIndex(idx);
      const span = Math.max(.05, hi - lo), mat = new THREE.ShaderMaterial({ uniforms: { uLo: { value: lo }, uSp: { value: span } }, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
        vertexShader: 'attribute float hz; varying float vZ; void main(){ vZ = hz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        // v5c: height colour, normalised per green so even gentle greens show their range: cool blue low, teal, green-yellow, warm orange high; faint 4 cm contours
        fragmentShader: `varying float vZ; uniform float uLo, uSp; vec3 ramp(float t){ vec3 a = vec3(.12, .3, 1.), b = vec3(.15, .85, 1.), c = vec3(1., .9, .2), d = vec3(1., .3, .12);
          return t < .33 ? mix(a, b, t / .33) : t < .66 ? mix(b, c, (t - .33) / .33) : mix(c, d, (t - .66) / .34); }
          void main(){ float t = clamp((vZ - uLo) / uSp, 0., 1.), b = abs(fract(vZ / .04) - .5) * 2., w = fwidth(vZ / .04) * 1.5, ln = 1. - smoothstep(0., max(w, .04), 1. - b);
          gl_FragColor = vec4(mix(ramp(t), vec3(.05, .1, .08), ln * .35), .5 + ln * .05); }` });
      mat.extensions = { derivatives: true }; const em = new THREE.Mesh(geo, mat); em.renderOrder = 4; em.frustumCulled = false; mesh.add(em); } }
  { const AS = LOWFX ? 2.6 : 2.1, pos = [], col = [], idx = []; let vi = 0;
    for (let R = Math.max(g0.rx, g0.ry), x = g0.x - R; x <= g0.x + R; x += AS) for (let y = g0.y - R; y <= g0.y + R; y += AS) {
      const jx = x + ((Math.round(y / AS) & 1) ? AS / 2 : 0); if (!on(jx, y) || Math.hypot(jx - cup[0], y - cup[1]) < 1.3) continue;
      const a = accAt(h, jx, y), m = Math.hypot(a[0], a[1]), st = Math.min(1, m / .3); if (st < .06) continue;   // flat: no arrow
      const ux = a[0] / m, uy = a[1] / m, px = -uy, py = ux, L = .35 + .75 * st, w = .05 + .03 * st, hw = .16 + .08 * st, hl = .22 + .1 * st;
      const tip = [jx + ux * L / 2, y + uy * L / 2], tail = [jx - ux * L / 2, y - uy * L / 2], neck = [tip[0] - ux * hl, tip[1] - uy * hl];
      if (!on(tip[0], tip[1]) || !on(tail[0], tail[1]) || Math.hypot(tip[0] - cup[0], tip[1] - cup[1]) < 1) continue;
      const c = st < .33 ? [.95, 1, .93] : st < .66 ? [1, .85, .45] : [1, .6, .2], al = .4 + .45 * st;
      const P = [[tail[0] + px * w, tail[1] + py * w], [tail[0] - px * w, tail[1] - py * w], [neck[0] + px * w, neck[1] + py * w], [neck[0] - px * w, neck[1] - py * w], [neck[0] + px * hw, neck[1] + py * hw], [neck[0] - px * hw, neck[1] - py * hw], tip];
      for (const [qx, qy] of P) { const v = W(qx, qy, h.h(qx, qy) + GLIFT * 1.2); pos.push(v.x, v.y, v.z); col.push(c[0], c[1], c[2], al); }
      idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2, vi + 4, vi + 5, vi + 6); vi += 7; }
    if (idx.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
      const am = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false, ...GPOFF })); am.renderOrder = 7; am.frustumCulled = false; mesh.add(am); GR.arrows = am; } } }
// the putt numbers, from the live sim on the real green (cup removed so the roll is measured through it), cached per ball position
function readInfo() { const h = GR.h, b = G.st.ball, c = h.cup, key = [h.id, b, G.club].join('|'); if (GR.key === key) return GR.info; GR.key = key; GR.info = null;
  try { const d = Math.hypot(c[0] - b[0], c[1] - b[1]); if (d < .4 || G.club !== 'P') return null; const pm = RU.puttMax(d), L = lie(), aim = Math.atan2(c[0] - b[0], c[1] - b[1]) * 180 / Math.PI, ux = (c[0] - b[0]) / d, uy = (c[1] - b[1]) / d;
    const hc = Object.create(h); hc.cup = [1e6, 1e6]; const run = p => { const r = SIM.shoot(hc, b, aim, 'P', p, 0, 0, [0, 0], { puttMax: pm, lie: L, ballV: RU.ballV(G.R) }), e = r.end, ex = e[0] - b[0], ey = e[1] - b[1]; return { along: ex * ux + ey * uy, side: ex * uy - ey * ux }; };
    let lo = .02, hi = 1; if (run(hi).along < d) return GR.info = { d, dz: h.h(c[0], c[1]) - h.h(b[0], b[1]), plays: null, side: 0 };
    for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (run(m).along < d) lo = m; else hi = m; } const p = (lo + hi) / 2, end = run(p);
    const T = guideTable(), flat = gdD(T, p);   // same flat table as the drag ring, so 'plays' matches the ring's number at that strike
    GR.info = { d, dz: h.h(c[0], c[1]) - h.h(b[0], b[1]), plays: flat, side: end.side }; } catch (e) { GR.info = null; } return GR.info; }
let CHIP = null;
function readChip(I) { if (!CHIP) { CHIP = document.createElement('div'); CHIP.id = 'gread'; CHIP.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:5;font:700 12px/1.25 system-ui,sans-serif;color:#FFF8E6;background:rgba(20,26,18,.62);border-radius:8px;padding:4px 7px;white-space:nowrap;display:none;text-shadow:0 1px 1px rgba(0,0,0,.4)'; ($('stage') || document.body).appendChild(CHIP); }
  if (!I) { CHIP.style.display = 'none'; CHIP.dataset.k = ''; return; }
  // v5c: drawn SVG icons, not Unicode triangles or dots (iOS can show those as emoji). Up or down triangle for the rise, a chevron and three pips for the break.
  const ic = d => `<svg width="9" height="9" viewBox="0 0 10 10" style="vertical-align:-1px;margin-right:3px" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
  const up = I.dz >= 0, dz = Math.abs(I.dz), el = dz < .02 ? 'flat' : `${ic(up ? 'M5 1L9.5 9H.5Z' : 'M5 9L.5 1h9Z')}${up ? 'up' : 'down'} ${dz < 1 ? Math.round(dz * 100) + ' cm' : dz.toFixed(1) + ' m'}`;
  const s = Math.abs(I.side), pips = s < .12 ? 0 : s < .4 ? 1 : s < .9 ? 2 : 3, pp = `<span style="margin-left:4px" aria-label="${pips} of 3">${[0, 1, 2].map(k => `<i style="display:inline-block;width:6px;height:6px;border-radius:50%;margin-left:2px;vertical-align:1px;${k < pips ? 'background:currentColor' : 'box-shadow:inset 0 0 0 1.2px currentColor'}"></i>`).join('')}</span>`;
  const brk = pips === 0 ? 'straight' : `${ic(I.side > 0 ? 'M3 1l5 4-5 4z' : 'M7 1L2 5l5 4z')}breaks ${I.side > 0 ? 'right' : 'left'}${pp}`;   // side > 0: finishes right of the line (seen from the ball)
  const pl = I.plays != null && Math.abs(I.plays - I.d) >= .2 ? `<br><span style="font-weight:600;opacity:.92">plays ${fD(I.plays, 1)}</span>` : '';
  const html = `${el} · ${brk}${pl}`; if (CHIP.dataset.k !== html) { CHIP.innerHTML = html; CHIP.dataset.k = html; } CHIP.style.display = 'block'; }
function readPlace() { if (!CHIP || CHIP.style.display === 'none' || !GR) return; const h = GR.h, c = h.cup, v = W(c[0], c[1], h.h(c[0], c[1])).project(cam), R = CHIP.parentNode.getBoundingClientRect();
  if (v.z > 1) { CHIP.style.display = 'none'; return; } const sx = (v.x * .5 + .5) * R.width, sy = (-v.y * .5 + .5) * R.height, w = CHIP.offsetWidth, hh = CHIP.offsetHeight;
  let x = sx + 22, y = sy + 14; if (x + w > R.width - 8) x = sx - 22 - w; x = Math.min(Math.max(x, 8), R.width - 8 - w); /* v5d2: never off either edge */ y = Math.min(Math.max(y, 70), R.height - 220 - hh);   // beside and below the cup: never over the flag or the cup, clear of the HUD
  CHIP.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
function grainArrows(h) { readBuild(h); }
function flowStep(dt) { if (!GR) return; const b = G.st && G.st.ball, h = GR.h, putt = G.mode === 'putt' && !G.busy, near = b && Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]) < 45 && (putt || (G.mode === 'aim' && !G.busy));
  GR.mesh.visible = !!near || (G.mode === 'map' && G.mz && G.mz.k > .3); if (G.st) GR.U.uB.value.set(G.st.ball[0], G.st.ball[1]); GR.U.uT.value += Math.min(dt, .05); GR.U.uA.value = putt || G.mode === 'map' ? 1 : .5; if (putt) { readChip(AID('chip') ? readInfo() : null); readPlace(); } else readChip(null); }
function grainArrowsOld(h) { if (world.grain) { world.grain.parent && world.grain.parent.remove(world.grain); world.grain = null; } const gr = (h.green && h.green.grain) || [0, 0], m = Math.hypot(gr[0], gr[1]); if (m < .05) return;
  const g = h.green, ux = gr[0] / m, uy = gr[1] / m, pts = [], L = 1 + m * 2;
  for (let x = g.x - g.rx; x <= g.x + g.rx; x += 3.5) for (let y = g.y - g.ry; y <= g.y + g.ry; y += 3.5) { if (h.surf(x, y) !== 'green') continue; const z = h.h(x, y) + .06, b = W(x + ux * L / 2, y + uy * L / 2, z);
    pts.push(W(x - ux * L / 2, y - uy * L / 2, z), b, b, W(x + ux * L / 2 - (ux - uy * .6) * .35, y + uy * L / 2 - (uy + ux * .6) * .35, z), b, W(x + ux * L / 2 - (ux + uy * .6) * .35, y + uy * L / 2 - (uy - ux * .6) * .35, z)); }
  world.grain = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#FFD24A', transparent: true, opacity: .85, depthTest: false })); world.grain.renderOrder = 4; world.grain.visible = false; world.scene.add(world.grain); }
// tap to skip a flight
$('stage').addEventListener('pointerdown', () => { if (G.fly && !G.fly.skip) G.fly.skip = true; });
// look around: drag in the band above the ball; the view eases back when you let go
{ let d = null; const el = $('look');
  el.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, l: G.look.slice() }; el.setPointerCapture(e.pointerId); G.lookHeld = true; });
  el.addEventListener('pointermove', e => { if (!d) return; G.look = [Math.max(-75, Math.min(75, d.l[0] + (e.clientX - d.x) * .25)), Math.max(-6, Math.min(6, d.l[1] - (e.clientY - d.y) * .04))]; });
  const up = () => { d = null; G.lookHeld = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
$('bMap').onclick = () => { if (G.mode === 'map') { mzSet(0); mode(G.prevMode); } else if (G.mode === 'aim' || G.mode === 'putt') { G.prevMode = G.mode; mode('map'); document.body.classList.add('address'); } };
// ---------- v5c: top-down green zoom in the map view. Wheel, pinch or double-tap zoom toward the green; one finger pans (kept over the green);
// a tap places the target; double-tap or the icon button returns. Only listens in map mode, so it never touches the swing drag (aim and putt only).
G.mz = { k: 0, tk: 0, c: null };
// v5d: the landing mark and rollout are solid shapes (white over a dark edge), drawn above the target ring and sized to the zoom, so they read when zoomed out
const mzM = (c, o, ro) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
const mzLand = new THREE.Group(); { for (const [a, b, c, o, ro] of [[.5, 1.22, '#0A0805', .6, 9], [.68, 1.02, '#FFFFFF', 1, 10], [0, .16, '#FFFFFF', 1, 10]]) { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40), mzM(c, o)); m.rotation.x = -Math.PI / 2; m.renderOrder = ro; mzLand.add(m); } }
const mzRoll = new THREE.Group(), mzRib = [new THREE.Mesh(new THREE.BufferGeometry(), mzM('#0A0805', .6)), new THREE.Mesh(new THREE.BufferGeometry(), mzM('#FFFFFF', 1))]; mzRib[0].renderOrder = 9; mzRib[1].renderOrder = 10; mzRoll.add(...mzRib);
mzLand.visible = mzRoll.visible = false; world.scene.add(mzLand, mzRoll); G.mzLand = mzLand; G.mzRoll = mzRoll;
const mzRibbon = (m, P, w) => { const v = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    const q = [W(a[0] + nx, a[1] + ny, a[2] + .1), W(a[0] - nx, a[1] - ny, a[2] + .1), W(b[0] + nx, b[1] + ny, b[2] + .1), W(b[0] - nx, b[1] - ny, b[2] + .1)]; for (const k of [0, 1, 2, 1, 3, 2]) v.push(q[k].x, q[k].y, q[k].z); }
  m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); };
const mzBtn = document.createElement('button'); mzBtn.id = 'bMapZ'; mzBtn.className = $('bMap').className; mzBtn.setAttribute('aria-label', 'Zoom out');
mzBtn.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M6 8.5h5M13 13l4.5 4.5"/></svg>';
mzBtn.style.cssText = 'display:none;position:fixed;right:12px;top:calc(env(safe-area-inset-top,0px) + 70px);width:40px;height:40px;padding:0;border-radius:10px;pointer-events:auto;z-index:30'; document.body.appendChild(mzBtn); /* floats under the top bar so the HUD keeps its width */ mzBtn.onclick = e => { e.stopPropagation(); mzSet(0); };
function mzClamp() { const gr = H().green, c = G.mz.c || [gr.x, gr.y], R = Math.max(gr.rx, gr.ry) * (1 - G.mz.tk * .4) + 2; G.mz.c = [Math.max(gr.x - R, Math.min(gr.x + R, c[0])), Math.max(gr.y - R, Math.min(gr.y + R, c[1]))]; }
function mzSet(t) { G.mz.tk = Math.max(0, Math.min(1, t)); if (G.mz.tk === 0) G.mz.c = null; mzClamp(); }
function mzPredict() { // landing spot and rollout or check for the selected club, power and spin, still air, so the player can place it
  if (G.mode !== 'map' || G.mz.k < .5 || !G.st || !AID('preview')) { mzLand.visible = mzRoll.visible = false; return; }
  if (mzLand.parent !== world.scene) { world.scene.add(mzLand, mzRoll); G.mz.key = null; } /* the world (and its scene) is rebuilt when a round's day differs from today's */
  const key = [G.club, G.aim, G.target, G.st.ball, JSON.stringify(pad.get()), Math.round(G.mz.k * 4)].join('|'); if (G.mz.key === key) return; G.mz.key = key;
  const sw = sweetP(), h = H(); if (!sw) return; const sp = pad.get() || {}, b = G.st.ball; let r;
  try { r = G.club === 'P' ? SIM.shoot(h, b, G.aim, 'P', sw.p, 0, 0, [0, 0], { puttMax: Math.max(8, Math.min(32, 2 * Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]) + 4)), lie: lie(), ballV: RU.ballV(G.R) }) : SIM.shoot(h, b, G.aim, G.club, sw.p, sp.sx || 0, sp.sy || 0, [0, 0], { lie: lie(), calm: true, lieV: RU.liesV(G.R), ballV: RU.ballV(G.R), clubV: RU.clubsV(G.R) }); } catch (e) { return; }
  const L0 = (r.landings && r.landings[0]) || (G.club === 'P' ? b : null), E = r.end; if (!L0 || !E) return;
  const sc = Math.max(.5, cam.position.distanceTo(W(L0[0], L0[1], h.h(L0[0], L0[1]))) / 80); mzLand.position.copy(W(L0[0], L0[1], h.h(L0[0], L0[1]) + .12)); mzLand.scale.setScalar(sc); mzLand.visible = true;
  const roll = [], n = 24; for (let k = 0; k <= n; k++) { const x = L0[0] + (E[0] - L0[0]) * k / n, y = L0[1] + (E[1] - L0[1]) * k / n; roll.push([x, y, h.h(x, y)]); }
  const far = Math.hypot(E[0] - L0[0], E[1] - L0[1]) > .3; mzRoll.visible = far; if (far) { mzRibbon(mzRib[0], roll, .62 * sc); mzRibbon(mzRib[1], roll, .3 * sc); } }
{ const st = document, P = new Map(), skip = e => e.target && e.target.closest && e.target.closest('button,a,input,#card,#pause'); let pin = null, tap = 0, tapXY = null, moved = 0; // document-wide so map labels under the finger do not swallow taps
  st.addEventListener('wheel', e => { if (G.mode !== 'map' || skip(e)) return; e.preventDefault(); if (G.mz.tk === 0) G.mz.c = null; mzSet(G.mz.tk - e.deltaY * .0025); }, { passive: false });
  st.addEventListener('pointerdown', e => { if (G.mode !== 'map' || skip(e)) return; P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (P.size === 2) { const [a, b] = [...P.values()]; pin = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k: G.mz.tk }; } }, true);
  st.addEventListener('pointermove', e => { if (G.mode !== 'map' || !P.has(e.pointerId)) return; const o = P.get(e.pointerId), dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy);
    if (P.size === 2 && pin) { const [a, b] = [...P.values()]; mzSet(pin.k + Math.log((Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pin.d) * 1.6); }
    else if (P.size === 1 && G.mz.tk > .3) { const gr = H().green, R = Math.max(gr.rx, gr.ry), hz = R * 2.4 + 10, mpp = 2 * hz * Math.tan(cam.fov * Math.PI / 360) / innerHeight; G.mz.c = [(G.mz.c || [gr.x, gr.y])[0] - dx * mpp, (G.mz.c || [gr.x, gr.y])[1] + dy * mpp]; mzClamp(); } }, true);
  const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (P.size < 2) pin = null; if (G.mode !== 'map' || moved > 12 || P.size) return;
    const now = performance.now(); if (now - tap < 380 && tapXY && Math.hypot(e.clientX - tapXY[0], e.clientY - tapXY[1]) < 40) { tap = 0; if (G.mz.tk > .5) mzSet(0); else { G.mz.c = null; mzSet(1); } return; }
    tap = now; tapXY = [e.clientX, e.clientY]; const x = e.clientX, y = e.clientY; if (G.mz.tk > .5 && G.prevMode === 'aim') setTimeout(() => { if (tap && performance.now() - tap >= 370) { placeTarget(x, y); G.mz.key = ''; } }, 400); };
  st.addEventListener('pointerup', up, true); st.addEventListener('pointercancel', e => { P.delete(e.pointerId); pin = null; }, true); }
function mzStep() { const m = G.mz; if (G.mode !== 'map' && m.tk) mzSet(0); m.k += (m.tk - m.k) * .18; if (Math.abs(m.tk - m.k) < .002) m.k = m.tk; mzBtn.style.display = G.mode === 'map' && m.tk > 0 ? 'block' : 'none'; mzPredict();
  if (ring.visible && G.mode === 'map') ring.scale.setScalar(Math.max(.45, cam.position.distanceTo(ring.position) / (22 + 70 * m.k))); }

const wait = ms => new Promise(r => setTimeout(r, ms / FAST));
// clean drops (rules.js dropAt): after a penalty the player sees what happened and where the next shot is played from. A message names the
// penalty ("Water", "Penalty: 1 stroke, drop"), an orange mark shows where the ball went in (or out, or where it stopped for an
// unplayable lie), a line joins it to the drop, and a white ring marks the drop area round the ball. The marks stay until the next stroke.
// On the old rule (a ranked day before rules.js DROPS_FROM) there is no n.drop: the message only, as before.
const PEN = { water: 'Water', ob: 'Out of bounds', unplayable: 'Unplayable lie' };
function penSub(n) { const d = n.drop; if (!d) return 'One stroke penalty'; if (n.pen === 'ob' || d.kind === 'back') return 'Penalty: 1 stroke, play again from the same spot';
  return d.kind === 'zone' ? 'Penalty: 1 stroke, drop zone' : 'Penalty: 1 stroke, drop'; }
// a flat ring (or disc, r0 = 0) laid on the ground: every vertex at the ground's height plus lift, so it hugs a slope; depth-tested (Scout
// and the ball stand in front of it), drawn after the ground with a polygon offset so it never flickers into the grass
function groundRing(h, cx, cy, r0, r1, col, op, lift = .04, n = 48) { const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    for (const r of [r0, r1]) { const x = cx + c * r, y = cy + sn * r, v = W(x, y, h.h(x, y) + lift); pos.push(v.x, v.y, v.z); } }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = 3; return m; }
function dropMarks(n) { if (G.dropMk) { world.scene.remove(G.dropMk); G.dropMk.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); G.dropMk = null; }
  if (!n || !n.drop || !n.drop.from) return; const h = H(), d = n.drop, A = d.at, E = d.from, g = new THREE.Group(), z = p => h.h(p[0], p[1]);
  g.add(groundRing(h, A[0], A[1], 0, 1, '#FFFFFF', .16), groundRing(h, A[0], A[1], 1, 1.12, '#FFFFFF', .95)); // the drop area
  const far = Math.hypot(E[0] - A[0], E[1] - A[1]); if (far > 2.2) { g.add(groundRing(h, E[0], E[1], .42, .58, '#FF5408', 1, .06, 32), groundRing(h, E[0], E[1], 0, .16, '#FF5408', 1, .06, 16)); // where it went in
    const P = [], k = Math.max(2, Math.ceil(far / 1.5)), u = [(A[0] - E[0]) / far, (A[1] - E[1]) / far]; // the line, from the mark's edge to the ring's edge
    for (let i = 0; i <= k; i++) { const f = .6 + (far - 1.75) * i / k, x = E[0] + u[0] * f, y = E[1] + u[1] * f; P.push(W(x, y, z([x, y]) + .12)); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineDashedMaterial({ color: '#FFFFFF', transparent: true, opacity: .9, dashSize: .7, gapSize: .45, depthWrite: false })); l.computeLineDistances(); l.renderOrder = 3; g.add(l); }
  world.scene.add(g); G.dropMk = g; }
// the penalty beat: the message, the marks, and (water or unplayable, a drop near where it went in) the landing camera turns to the drop
async function penaltyShow(h, n, r) { fb(PEN[n.pen] || 'Penalty', penSub(n), 2200); dropMarks(n);
  const d = n.drop; if (d && n.pen !== 'ob' && d.kind !== 'back' && G.fly && Math.hypot(d.at[0] - d.from[0], d.at[1] - d.from[1]) < 60) {
    const v = [d.at[0] - d.from[0], d.at[1] - d.from[1]], l = Math.hypot(v[0], v[1]) || 1; G.fly.land = d.from; G.fly.dir = [v[0] / l, v[1] / l]; G.fly.pos = [d.at[0], d.at[1], h.h(d.at[0], d.at[1])]; mode('landing'); }
  if (d) { ball.visible = shadow.visible = true; placeBall(...d.at); } await wait(d ? 1600 : 1100); }
async function play(I) {
  if (I.p < (I.c === 'swing' ? 20 : 6)) return; const h = H(), c = club(); dropMarks(null); G.busy = true; pad.lock(true); preview(null); world.grid.visible = false; coach(''); if (G.guide === 1) G.guide = 2;
  const e = { tick: G.log.length, hole: G.hi + 1, type: 'stroke', ...I }; G.log.push(e); const before = G.st, n = RU.stroke(G.R, h.id, G.st, e), r = n.last; G.lastRes = r;
    if (I.c && c.id !== 'P' && r.swing) fb(r.swing.q >= .97 ? 'Flush' : r.swing.q >= .75 ? 'Solid' : r.swing.q >= .45 ? 'Thin' : 'Mishit', SWG.words(r.swing, I.c), 1400);
  const fam = c.id === 'P' ? 'P' : c.wood ? 'W' : ['PW', 'GW', 'SW', 'LW'].includes(c.id) ? 'G' : 'I';  // feel: driver/woods a long sweeping release, irons crisp, wedges a quick flick with a short finish
  if (scout.on && scout.ready) await scoutTo(0, { P: .28, W: c.id === 'D' ? .27 : .24, I: .2, G: .15 }[fam]); // downswing; contact = launch, head at the ball
  impactFx(c, before.ball, I.a / 100);
  // finish: woods a full high finish (club behind the head), irons a touch shorter, wedges short and controlled (shorter for a soft flick, by power),
  // the putter through as far as it went back. Eased out from impact (fast through the ball, settling into the pose), then held while the ball flies.
  const pw = Math.max(0, Math.min(1, I.p / 1000)), fin = { P: Math.max(.25, Math.min(1, -(G.backPh || -.5))), W: c.id === 'D' ? 1.05 : 1, I: .93, G: .5 + .3 * pw }[fam];
  scoutTo(fin, { P: .5, W: .8, I: .65, G: .45 }[fam], 'out');
  if (c.id !== 'P' && world.birdPoke) world.birdPoke(before.ball[0], before.ball[1], 14, 'swing');
  AU.play(c.id === 'P' ? 'putt' : 'whoosh', c.id === 'P' ? I.p / 1000 : { p: I.p / 1000, club: c.id }); if (c.id !== 'P') setTimeout(() => AU.play('hit', { p: I.p / 1000, club: c.id, lie: h.surf(before.ball[0], before.ball[1]), q: r.swing ? r.swing.q : 1 }), 120);
  const tr = r.trace, a = I.a / 100 * Math.PI / 180; G.fly = { pos: tr[0], dir: [Math.sin(a), Math.cos(a)], land: (r.landings[0] || tr[tr.length - 1]), start: before.ball, side: (G.st.strokes % 2) ? 1 : -1 };
  mode(c.id === 'P' ? 'rollputt' : 'flight'); const done = [], dtTr = c.id === 'P' ? 3 / 120 : 2 / 120, speed = (c.id === 'P' ? 1 : 1.35) * FAST; let t0 = performance.now(), i = 0, li = 0;
  await new Promise(res => { const step = () => { const t = (performance.now() - t0) / 1000 * speed + (G.fly.skip ? 1e9 : 0); while (i < tr.length && (tr[i][3] != null ? tr[i][3] : i * dtTr) <= t) done.push(tr[i++]); // sim time on each point: true speed all the way to the cup
    const p = done[done.length - 1] || tr[0]; G.fly.pos = p; placeBall(p[0], p[1], p[2]); if (world.flock && world.flock.ball) world.flock.ball(p[0], p[1], p[2]); /* the wildlife sees the ball's path (wildlife.js) */ if (c.id === 'P') setLine(trail, done); else flightFx(world).tracer(done);
    const L0 = r.landings[li]; if (L0 && Math.hypot(p[0] - L0[0], p[1] - L0[1]) < 1.5) { const s = L0[2]; AU.play('land', s, [L0[0], L0[1]]); flightFx(world).puff(L0[0], L0[1], s, li === 0 ? Math.min(1.4, .45 + (r.carry || 20) / 120) : .5); world.birdPoke && world.birdPoke(L0[0], L0[1], 22, 'ball'); li++; if (h.crowd.length && Math.hypot(p[0] - h.cup[0], p[1] - h.cup[1]) < 25) { world.crowd.cheer = 1; if (li === 1) AU.play('react', 'near'); } }
    if (G.mode === 'flight' && i > 10) { const rest = (tr.length - i) * dtTr / speed, desc = done.length > 2 && p[2] < done[done.length - 3][2]; if (desc && (p[2] - h.h(p[0], p[1]) < 16 || rest < 1.5)) mode('landing'); }
    if (i >= tr.length) res(); else requestAnimationFrame(step); }; step(); });
  { const pe = done[done.length - 1] || tr[tr.length - 1]; if (r.tree || r.pin) AU.play(r.pin ? 'pin' : 'tree', null, [pe[0], pe[1]]); if (r.water) { AU.play('splash', null, [pe[0], pe[1]]); const wasL = G.mode === 'landing'; if (!wasL && G.fly) { G.fly.land = pe; mode('landing'); } const D2 = done.length > 2 ? done : tr, q1 = D2[D2.length - 1], q0 = D2[Math.max(0, D2.length - 3)], dtt = Math.max(1e-3, (q1[3] != null && q0[3] != null ? q1[3] - q0[3] : 2 * dtTr)); const fx = flightFx(world); fx.splashOwned = true; fx.splash && fx.splash(pe[0], pe[1], pe[2] != null ? pe[2] : h.h(pe[0], pe[1]), [(q1[0] - q0[0]) / dtt, (q1[1] - q0[1]) / dtt, (q1[2] - q0[2]) / dtt]); { const t1 = G.t + (wasL ? .7 : 1.1) / FAST, w0 = performance.now(); while (G.t < t1 && performance.now() - w0 < 6000) await new Promise(rs => requestAnimationFrame(rs)); } } }   /* v4-splash (cut to the landing camera if the flight never got there; hold in game time so the camera arrives even on a slow frame rate): the splash fires with its sound; hold on it before the drop / penalty UI */
  if (r.holed) { AU.play('cup', null, h.cup); { const dd = n.strokes - h.par; if (dd <= -1 && scout.emote) { scout.emote(dd <= -2 ? 'big' : 'celebrate', .35); setTimeout(() => AU.play('chime', -dd), 500); } } world.crowd.cheer = 1.5; const c0 = h.cup, g0 = h.h(c0[0], c0[1]), p0 = done[done.length - 1] || c0; // the ball visibly drops into the cup
    for (let k = 1; k <= 8; k++) { const f = k / 8; ball.position.copy(W(p0[0] + (c0[0] - p0[0]) * f, p0[1] + (c0[1] - p0[1]) * f, g0 + BR - f * f * .1)); shadow.visible = f < .5; await wait(28); } ballInCup(true); }
  else if (r.lip) { AU.play('lip', r.lip, h.cup); fb(r.lip === 'horseshoe' ? 'Horseshoe' : r.lip === 'over' ? 'Over the hole' : 'Lipped out', r.lip === 'over' ? 'Too firm' : 'So close', 1200); } else if (r.cupHit) fb('Over the hole', 'Too firm', 1000);
  const end = r.end, s1 = h.surf(...end);
  if (DEV && r.launch) devShow(r, c, Math.hypot(end[0] - before.ball[0], end[1] - before.ball[1]));
  if (c.id === 'P' && !r.holed && !r.lip && !r.cupHit) { const b0 = before.ball, cu = h.cup, vx = cu[0] - b0[0], vy = cu[1] - b0[1], D = Math.hypot(vx, vy) || 1, ex = end[0] - b0[0], ey = end[1] - b0[1];
    const lng = (ex * vx + ey * vy) / D - D, sd = (ex * vy - ey * vx) / D, la = Math.abs(lng) < .15 ? 'Pace good' : `${fD(Math.abs(lng), 1)} ${lng > 0 ? 'long' : 'short'}`, sa = Math.abs(sd) < .08 ? 'on line' : `${fD(Math.abs(sd), 1)} ${sd > 0 ? 'right' : 'left'}`;
    fb(la, sa, 1600); }   // putt touch read: how far long/short and which side, so pace and aim can be corrected next time
  if (c.id === 'P' && !r.holed) G.lastPutt = { hole: h.id, p: I.p / 1000 }; else if (c.id !== 'P') G.lastPutt = null;
  if (c.id !== 'P' && !r.water && !r.ob) fb(r.miss != null ? `${fD(r.miss)} from target` : `${fD(r.carry)} carry`, `${r.miss != null ? fD(r.carry) + ' carry · ' : ''}${c.name} · ${fD(Math.hypot(end[0] - before.ball[0], end[1] - before.ball[1]))} total · ${SIM.SURF[s1].label}${r.pin ? ' · off the pin' : r.check === 'back' ? ' · spun back' : ''}`);
  await wait(900 + (r.holed && n.strokes - h.par <= -1 ? 1500 : 0)); if (scout.emote && !r.holed) { if (n.pen) scout.emote('groan', 2.2); else if (r.swing && r.swing.q < .45) scout.emote('brow', 1); }
  if (n.pen && n.pen !== 'reset') await penaltyShow(h, n, r);
  G.st = n; if (r.holed || n.done && !n.picked && Math.hypot(n.ball[0] - h.cup[0], n.ball[1] - h.cup[1]) < .2) ballInCup(true); else { ball.visible = true; shadow.visible = true; placeBall(...n.ball); } setLine(trail, null); world.fx && world.fx.tracer(null); G.fly = null;
  if (G.ghost) drawGhost(true); // the ghost's shot N plays once the golfer has played shot N (match.js turn)
  if (n.done) return holeDone(); address(); }
function retee() { if (!G.R || G.fly) return; const h = H(); G.st = RU.start(h.id); ball.visible = shadow.visible = true; placeBall(...h.tee); setLine(trail, null); world.fx && world.fx.tracer(null); address(); }
const NAMES = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
function holeDone() { if (G.R.mode === 'practice') { const h = H(), d = G.st.strokes - h.par; fb(G.st.strokes === 1 ? 'Hole in one' : (NAMES[d] || `+${d}`), 'Again', 1400); if (window.SSUI && SSUI.holeOut) SSUI.holeOut(h, G.st, 'practice'); return setTimeout(() => retee(), 1500 / FAST); } const h = H(), d = G.st.strokes - h.par; G.res.push(d); if (G.ranked && G.hi + 1 < G.R.holes.length) mstore.progress(dailyRec(G.hi + 1)); G.busy = true; mode('card'); hud(); if (G.guide >= 0) { localStorage.setItem('g3.guided', '1'); G.guide = -1; coach(''); }
  const name = G.st.picked ? 'Picked up' : G.st.strokes === 1 ? 'Hole in one' : (NAMES[d] || `+${d}`), last = G.hi + 1 >= G.R.holes.length, gh = G.ghost && G.ghost.rec.strokes[G.hi];
  fb(name, '', 1600);
  // the card between holes: the hole, the printed scorecard of the round so far and, on a Daily, the field at the same point
  const k = G.hi + 1, sofar = RU.recordFrom(G.R, G.log), hs = G.R.holes.map(id => HO.hole(id)), st = sofar.strokes.slice(0, k), toPar = st.reduce((a, s, i) => a + s - hs[i].par, 0);
  if (G.ranked && mstore && G.R.mode === 'daily') mstore.progress(dailyRec(k)); // the round so far: it counts as it stands if the golfer leaves (as Smash and Sixes), and the field sees it
  scStyle(); G.cardAt = { k, toPar }; // the ghost picker on this card asks for the golfer just above at this point (ui/ghost.js)
  const canGhost = G.R.mode === 'daily' && conn && !conn.noApi && window.SSUI && SSUI.pickGhost;
  $('card').innerHTML = `<div class="bc" style="color:var(--o)">Hole ${holeNo(k - 1)} · ${esc(h.name)}</div><h2>${name}</h2><p>${PL(G.st.strokes, 'stroke')} · par ${h.par} · ${PL(G.st.putts, 'putt')}</p>
    <div id="ssMatch" aria-live="polite"></div><div id="ssCard"></div>
    ${G.R.mode === 'daily' && conn ? '<div id="ssField" aria-live="polite"></div>' : ''}
    <div class="row"><button id="nx">${last ? 'See the round' : 'Next hole'}</button>${canGhost ? '<button id="nxGhost" class="ghost"></button>' : ''}</div>`;
  cardGhost();
  if (canGhost) $('nxGhost').onclick = () => SSUI.pickGhost({ through: k, toPar });
  if (G.R.mode === 'daily' && conn) { const R0 = G.R, at = k; conn.request('GET', `/daily/swing/field?through=${at}&toPar=${toPar}&key=${R0.key}`)
    .then(f => { const el = $('ssField'); if (el && G.R === R0 && G.hi + 1 === at) el.innerHTML = fieldHTML(f, { toPar, strokes: st[at - 1] }); })
    .catch(() => { const el = $('ssField'); if (el) el.remove(); }); } // offline or an old server: the card without the field
  if (!last) stageHole(world, HO.hole(G.R.holes[G.hi + 1]), { num: G.hi + 2, label: holeNo(G.hi + 1) }); // the next hole is made while this card shows
  if (window.SSUI && SSUI.holeOut) SSUI.holeOut(h, G.st, G.R.mode); setTimeout(() => $('card').classList.add('on'), 700 / FAST); const at = G.hi, R1 = G.R;
  // this card's button acts for this hole only: a click that comes after the next hole is in (a staged swap ends between a check of the
  // mode and the click, as in qa-smoke) started hole G.hi + 1 again: a hole skipped, or from the card before the last a hole past the end of
  // the round (HO.hole(undefined): "reading 'sd_'", the site smoke about one run in several). qa-smoke clicks each card's button again late
  $('nx').onclick = () => { if (G.R !== R1 || G.hi !== at || G.mode !== 'card') return; last ? roundDone() : startHole(at + 1); }; }
// the card between holes: the match against the ghost (match.js) and the printed scorecard with the ghost's row. Drawn again when a ghost
// is picked from this card (ui/ghost.js)
function cardGhost() { const m = $('ssMatch'), c = $('ssCard'); if (!m || !c || !G.cardAt || !G.R) return; const k = G.cardAt.k, sofar = RU.recordFrom(G.R, G.log), hs = G.R.holes.map(id => HO.hole(id)), st = sofar.strokes.slice(0, k);
  m.innerHTML = G.ghost && window.GolfMatch ? matchHTML(GolfMatch.state(st, G.ghost.rec.strokes, hs.length), G.ghost.name || 'Friend', GolfMatch) : '';
  c.innerHTML = cardHTML({ holes: hs, strokes: st, putts: sofar.putts.slice(0, k), now: k - 1, title: G.R.label || (G.R.mode === 'weekend' ? 'Weekend 9' : G.R.mode === 'daily' ? `Daily round · ${G.R.key}` : 'Round'), start: G.R.start || 1, dist: fD,
    extra: G.ghost ? [{ label: G.ghost.name || 'Friend', strokes: G.ghost.rec.strokes }] : [] });
  const b = $('nxGhost'); if (b) b.textContent = G.ghost ? 'Change ghost' : 'Play a ghost'; }
// the number on the tee sign and the card: the hole's number on its course when the round says where it starts (opt.start)
// a Full 18 shares its nines (Out / In) rather than 18 hole names
const halves = rec => [[0, 9, 'Out'], [9, 18, 'In']].map(([i0, i1, nm]) => { const st = rec.strokes.slice(i0, i1).reduce((a, x) => a + x, 0), par = G.R.holes.slice(i0, i1).reduce((a, id) => a + HO.hole(id).par, 0); return `${nm} ${st} (${fmt(st - par)})`; }).join(' · ');
const holeNo = i => (G.R && G.R.start ? G.R.start + i : i + 1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d);
function roundDone() { const rec = RU.recordFrom(G.R, G.log); G.rec = rec; G.wasRanked = G.ranked; if (G.ranked) { G.ranked = false; mstore.save(dailyRec(), { inputs: G.log, clientVersion: CLIENT }); }
  // a practice round of a daily goes to mstore.reply: the reply to a challenge for that day, if there is one (SOCIAL.md)
  else if (mstore && G.R.mode === 'daily') mstore.reply(dailyRec(), { inputs: G.log }); localStorage.setItem('g3.rounds', (+localStorage.getItem('g3.rounds') || 0) + 1); mode('end'); const link = G.R.link || location.origin + location.pathname;
  G.share = `Scout Swing · ${G.R.label || (G.R.mode === 'weekend' ? 'Weekend 9' : 'Daily') + ' ' + G.R.key}\n` + (G.R.holes.length === 18 ? halves(rec) : G.R.holes.map((id, k) => `${HO.hole(id).name} ${rec.strokes[k]} (${fmt(rec.strokes[k] - HO.hole(id).par)})`).join(' · ')) + `\nTotal ${rec.total} (${fmt(rec.toPar)})${rec.precision ? ` · landing ${rec.precision.avg} m avg` : ''}\n${link}`;
  const gh = G.ghost, ms = gh && window.GolfMatch ? GolfMatch.state(rec.strokes, gh.rec.strokes, G.R.holes.length) : null, mline = ms && ms.done ? GolfMatch.resultText(ms, gh.name || 'Friend') : '';
  if (mline) G.share = G.share.replace(/\n([^\n]*)$/, `\n${mline}\n$1`); // the match result over the link
  const vs = mline ? esc(mline) : gh ? (rec.total < gh.rec.total ? `You beat ${esc(gh.name || 'your friend')} by ${gh.rec.total - rec.total}` : rec.total === gh.rec.total ? `Level with ${esc(gh.name || 'your friend')}` : `${esc(gh.name || 'Your friend')} wins by ${rec.total - gh.rec.total}`) : '';
  $('card').innerHTML = `<div class="bc" style="color:var(--o)">${G.R.mode === 'weekend' ? 'Weekend 9' : 'Daily round'} · ${G.R.key}</div><h2>${fmt(rec.toPar)} · ${rec.total}</h2>${vs ? `<p><b>${vs}</b></p>` : ''}
    <table>${G.R.holes.map((id, k) => `<tr><td>${k + 1}. ${HO.hole(id).name}</td><td>par ${HO.hole(id).par}</td><td>${rec.strokes[k]}${gh ? ` <small style="color:#8FC3FF">${gh.rec.strokes[k]}</small>` : ''}</td></tr>`).join('')}</table>
    ${rec.precision ? `<p>Landing precision: <b>${rec.precision.avg} m</b> average from your target over ${PL(rec.precision.shots, 'shot')} · best ${rec.precision.best} m</p>` : ''}
    <div class="row"><button id="bShare">Share</button><button id="bMenu" class="ghost">Menu</button></div><p id="shareMsg" style="font-size:12px;color:#cfc6bf"></p>`;
  $('card').classList.add('on'); document.body.dataset.card = 'end';
  $('bShare').onclick = async () => { try { if (navigator.share) await navigator.share({ text: G.share }); else { await navigator.clipboard.writeText(G.share); $('shareMsg').textContent = 'Copied.'; } } catch (e) { $('shareMsg').textContent = G.share; } };
  $('bMenu').onclick = () => toMenu(); if (window.SSUI) SSUI.end({ rec, R: G.R, ghost: gh, share: G.share, match: ms, holes: G.R.holes.map(id => HO.hole(id)), daily: G.R.mode === 'daily' ? dailyRec() : null, ranked: !!G.wasRanked }); }
function toMenu() { dropMarks(null); LIE.clear(); $('card').classList.remove('on'); delete document.body.dataset.card; document.body.classList.remove('play'); G.busy = true; G.fly = null; G.ranked = false; mode('menu'); AU.duck(false); for (const o of FX.marks.splice(0)) world.scene.remove(o); G.R = RU.round(KEY, 'daily'); G.hi = 0; dropStage(world); G.taking = null; buildHole(world, H(), { num: 1 }); world.holeNum = 1; addAll(); G.st = RU.start(H().id); placeBall(...H().tee); ball.visible = shadow.visible = true; setLine(trail, null); world.fx && world.fx.tracer(null); G.R = null; if (window.SSUI) SSUI.menu(); }
// ---------- the harness: only today's Daily Round (not a challenge, a weekend or an old ?day=) can be the ranked go ----------
function rankedStart(md, ch) { G.ranked = false; G.dayNo = null; if (!mstore || md !== 'daily') return; const T = MMG.today('swing'); if (G.R.key !== T.key) return; // a challenge for today: the ranked go is the answer
  const R = G.R; G.dayNo = T.no; mstore.start(T.key).then(r => { if (G.R === R) G.ranked = !!r.ranked; }).catch(() => {}); }
// the scorecard in the registry's shape (core/games.js swing); upTo = holes finished so far (a progress record counts as it stands)
// the club set and its upgrades (core/mm-studios-rewards.js, REWARDS.md): the player's chosen set in practice and the Weekend 9; today's Daily Round
// (it may be the ranked go) plays the base set until the server keeps the inventory, and never a set that is not for ranked rounds. Every
// stroke logs the set and its up, and the record carries equip, so the server replay plays the same. ?set= (a dev flag) wins
function clubsFor(md) {
  const RW = window.MMStudiosRewards, Rs = RW && RW.shared(), maybeRanked = md === 'daily' && !!mstore && G.R.key === MMG.today('swing').key;
  G.load = Rs && !G.devSet ? Rs.loadout('swing', 'clubs', { ranked: maybeRanked }) : null;
  if (G.load) G.set = SIM.setOf(G.load.sim);
  G.up = G.load && Object.keys(G.load.mods).length ? G.load.mods : null;
}
function dailyRec(upTo) { const rec = RU.recordFrom(G.R, G.log), n = upTo == null ? G.R.holes.length : upTo, holes = G.R.holes.slice(0, n), pars = holes.map(id => HO.hole(id).par);
  const strokes = rec.strokes.slice(0, n), putts = rec.putts.slice(0, n), total = strokes.reduce((a, b) => a + b, 0), par = pars.reduce((a, b) => a + b, 0);
  return { key: G.R.key, no: G.dayNo || MMG.today('swing', G.R.key).no, mode: 'daily', holes, pars, strokes, putts, total, par, toPar: total - par, puttsTotal: putts.reduce((a, b) => a + b, 0),
    skyLabel: `${G.R.sky.mph} mph wind`, precision: rec.precision, level: G.R.level, ...(G.load ? { equip: G.load.equip } : {}) }; }
// ---------- challenge ghosts: the friend's log replayed with the same rules ----------
function ghostFrom(ch) { const R = Object.assign(RU.round(ch.key, ch.mode), { level: ch.level }), rec = RU.recordFrom(R, ch.inputs), swings = GolfMatch.holes(RU, R, ch.inputs);
  return { name: ch.name, rec, swings, holes: swings.map(h => h.map(x => x.trace)), key: ch.key, ref: ch.ref || null, kind: ch.kind || (ch.inputs ? 'challenge' : null) }; }
// the ghost on this hole, shot by shot (Nelson, 2026-11-19; match.js turn): when the golfer is about to play shot N, the ghost's shots 1 to
// N-1 and its ball where it lay after shot N-1 (on the tee before its first). Nothing of its line before the golfer's own tee shot, and
// never its ball in the cup (or a later shot) before the golfer has played as many. grow: the newly shown shots fly in (ghostStep)
function drawGhost(grow) { ghostL.visible = false; ghostBall.visible = false; GH.n = 0; GH.k = 0; GH.end = null;
  if (!G.ghost || !G.R || !G.st) { GH.at = null; return; } const sw = (G.ghost.swings || [])[G.hi] || [], t = GolfMatch.turn(sw, G.st.strokes), v = [];
  const was = grow && GH.at && GH.at.hi === G.hi ? GH.at.shown : t.shown; let from = 0;
  sw.slice(0, t.shown).forEach((x, j) => { if (j === was) from = v.length / 3; const tr = x.trace; for (let i = 1; i < tr.length; i++) v.push(...wv(tr[i - 1]), ...wv(tr[i])); });
  if (was >= t.shown) from = v.length / 3; GH.at = { hi: G.hi, shown: t.shown };
  ghostL.geometry.dispose(); ghostL.geometry = new THREE.BufferGeometry(); ghostL.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  GH.n = v.length / 3; GH.k = from; GH.k0 = from; GH.v = v; ghostL.visible = GH.n > 1;
  const h = H(), p = t.tee ? h.tee : t.lie; GH.end = p ? [p[0], p[1]] : null; // where its ball rests; null: its hole is over (holed or picked up)
  ghostStep(0); }
const GH = { n: 0, k: 0, k0: 0, v: [], end: null, at: null }, wv = p => { const q = W(p[0], p[1], p[2] + .08); return [q.x, q.y, q.z]; }, _gb = new THREE.Vector3();
function ghostStep(dt) { if (!G.ghost || !G.R) return;
  if (GH.n > 1) { if (GH.k < GH.n) GH.k = Math.min(GH.n, GH.k + dt * FAST * Math.max(120, (GH.n - GH.k0) / 2.2)); ghostL.geometry.setDrawRange(0, Math.max(2, Math.floor(GH.k / 2) * 2)); }
  if (GH.k < GH.n) { const i = (Math.max(2, Math.floor(GH.k / 2) * 2) - 1) * 3; ghostBall.visible = true; ghostBall.position.set(GH.v[i], GH.v[i + 1], GH.v[i + 2]); } // in flight
  else if (GH.end) { const x = GH.end[0], y = GH.end[1]; ghostBall.visible = true; ghostBall.position.copy(W(x, y, H().h(x, y) + .11)); } // as it lies
  else ghostBall.visible = false; // in the hole, or picked up: out of sight
  // a true-size ball is a dot at a distance: it keeps at least about 4 px on screen
  if (ghostBall.visible) { const d = _gb.copy(ghostBall.position).distanceTo(cam.position); ghostBall.scale.setScalar(Math.max(1, d * .004 / BR)); } }
// a ghost picked for the round (ui/ghost.js): a finished round of that day, its real flights from its input log. null takes it away.
// It shows at once as far as the golfer has played on this hole
function setGhost(ch) { G.ghost = ch && ch.inputs && ch.inputs.length ? ghostFrom(ch) : null; GH.at = null; drawGhost(false); return G.ghost; }

// ---------- menu ----------
$('bDaily').onclick = () => startRound('daily'); $('bWeek').onclick = () => startRound('weekend');
const sndTxt = () => $('bSnd').textContent = AU.settings().sound === false ? 'Sound off' : 'Sound on'; sndTxt();
$('bSnd').onclick = () => { const on = AU.settings().sound === false; AU.set({ sound: on, music: on }); sndTxt(); };
$('bHow').onclick = () => { const e = $('how'); e.innerHTML = `<h2>How to play</h2><p style="text-align:left"><b>Set up.</b> Tap the course to place your landing spot. Tap the ball icon (bottom left) for the strike: under = high with backspin, on top = low punch, a side = ask for a draw or fade.<br><br>
  <b>Swing</b> (woods and irons). With your right thumb, drag down to take it back (longer = harder), then sweep up through the ball. The path shapes it: curve in-to-out (towards the right through the ball) to draw, out-to-in to fade. Agree with the strike icon for a controlled shape; fight it and the ball squirts. A smooth swing that speeds up through the ball strikes it flush; a wobbly or slowing one mishits.<br><br>
  <b>Wedges.</b> No backswing: flick up. The speed of the flick is the distance.<br><br>
  <b>Putting.</b> Push forward from the ball. Push speed is pace. No aim line: white arrows show the slope, gold arrows the grain.<br><br>
  Slopes bend your swing: ball above your feet pulls it in-to-out, below pushes it out-to-in, uphill flies higher, downhill lower. Wind is in mph.</p><div class="row"><button id="howX">Close</button></div>`; e.classList.add('on'); $('howX').onclick = () => e.classList.remove('on'); };
// challenges are the core links (/c/<code>, SOCIAL.md); ui/ui.js starts a challenge's round with the sender's ghost

// ---------- test hooks (the playtest and the screenshot script) ----------
G.api = { startRound, toMenu, retee, holeIds: () => HO.SPECS.filter(s => !s.retired).map(s => ({ id: s.id, course: s.course, name: s.name, par: s.par })) /* v8: a retired hole (Saltmarsh v1) stays in SPECS for its replays, out of Free play and the Range */, setUnits: () => G.R && G.st && hud(), startHole, address, setClub, cardGhost, pad: (sx, sy) => pad.set(sx, sy), H, world: () => world, cam,
  play: (offDeg, p, o = {}) => { if (o.club) setClub(o.club, true); const a = (((G.aim + offDeg) % 360) + 360) % 360, st = pad.get(), putt = G.club === 'P';
    const I = { a: Math.round(a * 100), p: Math.round(p * 1000), sx: putt ? 0 : st.sx, sy: putt ? 0 : st.sy, club: G.club, ms: 900, c: SWG.kindFor(G.club), path: o.path || 0, wob: o.wob || 0, set: G.set, ...(G.up ? { up: G.up } : {}) };
    if (!putt && G.tgt) { I.tx = Math.round(G.tgt[0] * 10); I.ty = Math.round(G.tgt[1] * 10); } return play(I); },
  gesture: pts => gestureShot(pts), target: (px, py) => placeTarget(px, py), trace: () => G.lastSwing, flagScreen: () => { if (!world.flag) return null; const v = world.flag.position.clone(); v.y += 1.2; v.project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  teleport: (x, y) => { G.st.ball = [x, y]; placeBall(x, y); address(); },
  stroke: I => play(I), // a logged stroke as the server replays it (the ghost frames: a planned golfer's round)
  dropMarks: n => dropMarks(n), // tools/swing/drops-frames.mjs: the drop marks for { drop: { at, from } } without a shot
  // golf-v3/surface.test.mjs: the flyby's look point at a time (course x, y, z), and the holed ball
  camAt: t => { const m = G.mode, o = G.t; G.mode = 'overview'; G.t = t; want(); G.mode = m; G.t = o; return [wLook.x, -wLook.z, wLook.y]; }, inCup: on => ballInCup(on), ghost: c => { G.ghost = ghostFrom(typeof c === 'string' ? RU.unpack(c) : c); GH.at = null; drawGhost(); }, ghostTurn: () => G.ghost && G.st ? GolfMatch.turn((G.ghost.swings || [])[G.hi] || [], G.st.strokes) : null, setGhost };
// ---------- frame ----------
let last = performance.now(), T = 0; const _auD = new THREE.Vector3();   // audio listener direction (reused)
function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; G.t += dt; T += dt;
  if (!G.lookHeld && (G.look[0] || G.look[1])) { G.look[0] *= Math.exp(-dt * 2.5); G.look[1] *= Math.exp(-dt * 2.5); if (Math.abs(G.look[0]) < .05) G.look = [0, 0]; }
  if (G.mode === 'menu') { const h = HO.hole(RU.round(KEY).holes[0]), a = T * .05, m = [(h.tee[0] + h.cup[0]) / 2, (h.tee[1] + h.cup[1]) / 2], r = h.length * .9 + 60;
    wEye.copy(W(m[0] + Math.sin(a) * r, m[1] - Math.cos(a) * r, h.length * .45 + 40)); wLook.copy(W(m[0], m[1], 0)); ease = 1; }
  { const f = world.scene.fog; if (f) { f._n = f._n || [f.near, f.far]; const top = G.mode === 'map' || (G.mode === 'overview' && G.t < 1.6 / FAST); f.near = top ? 4000 : f._n[0]; f.far = top ? 9000 : f._n[1]; } }
  flowStep(dt); mzStep(); ghostStep(dt); scoutStep(dt); scout.tick && scout.tick(dt, (G.mode === 'aim' || G.mode === 'putt') && !G.busy); fxStep(dt); camStep(dt); const wv = G.windInfo ? G.windInfo.v : [G.R ? 0 : 2, 1]; tick(world, cam, dt, T, wv);
  if ((G.mode === 'aim' || G.mode === 'putt') && G.R) hud(); if (AU.ear) { cam.getWorldDirection(_auD); AU.ear(cam.position.x, -cam.position.z, Math.atan2(_auD.x, -_auD.z)); } COS.sync({ scout, ball, inCup: G.inCup, fx: world.fx, line: trail }); R3.render(world.scene, cam); document.body.dataset.ready = '1'; requestAnimationFrame(frame); }
// the menu shows the first hole of today behind the title
G.R = RU.round(KEY, 'daily'); G.hi = 0; buildHole(world, H(), { num: 1 }); world.holeNum = 1; addAll(); G.st = RU.start(H().id); placeBall(...H().tee); mode('menu'); G.R = null; // Tee off on today's round keeps this hole (startHole)
{ const h = HO.hole(RU.round(KEY).holes[0]), mid = [(h.tee[0] + h.cup[0]) / 2, (h.tee[1] + h.cup[1]) / 2]; wLook.copy(W(mid[0], mid[1], 0)); }
requestAnimationFrame(frame); sizeTrace();
if (qs.get('auto') === 'daily') startRound('daily'); if (qs.get('auto') === 'weekend') startRound('weekend');
G.api.free = (ex, ey, ez, lx, ly, lz) => { mode('free'); const h = H(); wEye.copy(W(ex, ey, h.h(ex, ey) + ez)); wLook.copy(W(lx, ly, h.h(lx, ly) + lz)); eye.copy(wEye); look.copy(wLook); };
G.api.pick = (px, py) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight * 2 - 1)), cam); return rc.intersectObjects(world.scene.children, true).slice(0, 3).map(h => [h.object.type, h.object.geometry.type, h.distance.toFixed(1), h.object.parent && h.object.parent.type, h.instanceId]); };
// ?dev=1: post-shot launch monitor readout (not part of the normal HUD)
function devShow(r, c, total) { let el = $('devLM'); if (!el) { el = document.createElement('div'); el.id = 'devLM'; el.style.cssText = 'position:fixed;left:8px;top:64px;z-index:50;background:rgba(0,0,0,.72);color:#cfe;font:11px/1.45 ui-monospace,monospace;padding:6px 9px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.appendChild(el); }
  const L = r.launch, f = (v, d = 0) => v == null ? '-' : (+v).toFixed(d);
  el.textContent = `${c.id} ${L.out}  table ${c.carry || '-'} m\ncarry ${f(r.carry)} m  total ${f(total)} m  apex ${f(r.apex, 1)} m  land ${f(r.land)}°\nball ${f(L.v / .44704)} mph  club ${f(L.cs)} mph  smash ${f(L.smash, 2)}\nlaunch ${f(L.la, 1)}°  spin ${f(L.rpm)} rpm  axis ${f(L.tilt, 1)}°\nface ${f(L.face, 1)}°  path ${f(L.path, 1)}°  start ${f(L.dir, 1)}°  impact ${f(L.ix)}/${f(L.iz)} mm`; }
// impact effects (visual only): a divot and turf spray for irons and wedges off grass, a flicked tee for a driver off the tee, sand spray from bunkers
function impactFx(c, b, aim) { if (!world || !world.scene || c.id === 'P') return; const h = H(), s = h.surf(b[0], b[1]), a = aim * Math.PI / 180, f = [Math.sin(a), Math.cos(a)], g = h.h(b[0], b[1]);
  const sand = s === 'bunker' || s === 'pot' || s === 'waste', grass = !sand && s !== 'path' && s !== 'green', iron = !c.wood, tee = s === 'tee' && c.id === 'D';
  sprayIn();
  const add = (col, sz, n, sp, up, life) => { const cc = new THREE.Color(col); for (let i = 0; i < n; i++) { const m = new THREE.Object3D(); m.scale.setScalar(sz * (.6 + .8 * Math.random()));
      m.position.copy(W(b[0] + f[0] * .03, b[1] + f[1] * .03, g + .01)); const k = sp * (.5 + Math.random()), sd = (Math.random() - .5) * .9;
      FX.parts.push({ m, inst: cc, a: 1, v: W(f[0] * k + f[1] * sd * k * .5, f[1] * k - f[0] * sd * k * .5, up * (.4 + Math.random())), r: [Math.random() * 9, Math.random() * 9], t: 0, life }); } };
  if (sand) add('#E3CF9C', .012, 34, 2.2, 2.4, 1.1);
  else if (tee) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0025, .075, 8), new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#3a3a3a', roughness: .4, transparent: true })); m.position.copy(W(b[0], b[1], g + .02));
    // a readable flick: a high arc forward and to the side, tumbling end over end, then a short bounce and tumble on the ground before it fades
    FX.parts.push({ m, v: W(f[0] * 2.2 - f[1] * .9, f[1] * 2.2 + f[0] * .9, 3.6), r: [16, 7], t: 0, life: 2.2, keep: 1, gy: g, bounce: 1 }); world.scene.add(m); add('#7DB65A', .006, 6, 1, 1.2, .6); }
  else if (grass && iron) { const wedge = ['PW', 'GW', 'SW', 'LW'].includes(c.id); add('#5E8F3A', .01, wedge ? 14 : 10, wedge ? 1.6 : 2.4, 1.6, 1); add('#6B4E2E', .008, 6, 1.6, 1.2, .9);
    if (s === 'fairway' || s === 'semi') { const turf = new THREE.Mesh(new THREE.BoxGeometry(.05, .006, .09), new THREE.MeshStandardMaterial({ color: '#4F7F32', roughness: .9 })); turf.position.copy(W(b[0] + f[0] * .05, b[1] + f[1] * .05, g + .01));
        FX.parts.push({ m: turf, v: W(f[0] * 2.4, f[1] * 2.4, 1.8), r: [6, 2], t: 0, life: 1.6, keep: 1 }); world.scene.add(turf);
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(.05, .1), new THREE.MeshStandardMaterial({ color: '#6B4E2E', roughness: 1, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2 }));
      mark.rotation.set(-Math.PI / 2, 0, -a); mark.position.copy(W(b[0] + f[0] * .07, b[1] + f[1] * .07, g + .003)); world.scene.add(mark); FX.marks.push(mark); while (FX.marks.length > 6) { const o = FX.marks.shift(); world.scene.remove(o); } } }
  else add('#6E9E48', .007, 6, 1.4, 1, .6); }
function fxStep(dt) { for (let i = FX.parts.length - 1; i >= 0; i--) { const p = FX.parts[i]; p.t += dt * FAST; p.v.y -= 9.81 * dt * FAST; p.m.position.addScaledVector(p.v, dt * FAST);
    p.m.rotation.x += p.r[0] * dt; p.m.rotation.z += p.r[1] * dt; if (p.keep && p.t > p.life * .6 && !p.bounce) p.v.multiplyScalar(.9);
    if (p.bounce && p.m.position.y < p.gy + .005 && p.v.y < 0) { p.m.position.y = p.gy + .005; p.v.set(p.v.x * .35, p.bounce-- > 0 ? -p.v.y * .3 : 0, p.v.z * .35); p.r = [p.r[0] * .4, p.r[1] * .4]; }
    if (p.gy != null && p.bounce <= 0 && p.v.y <= 0 && p.m.position.y <= p.gy + .006) { p.v.set(0, 0, 0); p.r = [p.r[0] * .9, p.r[1] * .9]; p.m.position.y = p.gy + .006; }
    const fade = Math.max(0, 1 - Math.max(0, p.t - p.life * .6) / (p.life * .4)); if (p.inst) p.a = fade; else if (p.m.material.opacity != null) p.m.material.opacity = fade;
    if (p.t > p.life) { if (!p.inst) { world.scene.remove(p.m); p.m.material.dispose(); } FX.parts.splice(i, 1); } }
  let k = 0; for (const p of FX.parts) if (p.inst && k < SPRAY_N) { p.m.updateMatrix(); spray.setMatrixAt(k, p.m.matrix); spray.setColorAt(k, p.inst); sprayFade.setX(k, p.a); k++; }
  if (k || spray.count) { spray.count = k; spray.instanceMatrix.needsUpdate = true; spray.instanceColor.needsUpdate = true; sprayFade.needsUpdate = true; } }
