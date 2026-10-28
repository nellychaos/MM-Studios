// Scout Golf v3: the game. Flow, camera rig, HUD, input, log, share and challenge. The rules (rules.js) decide every stroke,
// the same code the server replays; this file only shows them.
import * as THREE from 'three';
import { W, makeWorld, buildHole, tick, flightFx } from './world.js';
import { makeScout } from './scout.js';
const $ = id => document.getElementById(id), IN = window.GolfInput, SIM = window.GolfSim, HO = window.GolfHoles, RU = window.GolfRules, qs = new URLSearchParams(location.search), DEV = qs.get('dev') === '1';
const AU = window.GolfAudio || { play() {}, music() {}, duck() {}, sky() {}, settings: () => ({}), set() {} };
const FAST = qs.has('fast') ? 4 : 1, MPH = 2.23694;
// v4 units setting (ui/ui.js writes ss.units): every distance shown to the player goes through fD; the sim stays in metres
const YD = () => localStorage.getItem('ss.units') === 'yd', fD = (m, dp) => { const v = YD() ? m * 1.09361 : m; return (dp != null ? v.toFixed(dp) : Math.round(v)) + (YD() ? ' yd' : ' m'); }; window.SSfD = fD;
const R3 = new THREE.WebGLRenderer({ antialias: true }); R3.setPixelRatio(Math.min(2, devicePixelRatio)); R3.toneMapping = THREE.ACESFilmicToneMapping; $('stage').append(R3.domElement);
const cam = new THREE.PerspectiveCamera(50, 1, .1, 6000);
function resize() { const w = innerWidth, h = innerHeight; R3.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 64 : 46; cam.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
// the MM Studios harness (core/mm-studios-core.js, core/games.js): the UTC day, the one ranked go per day, progress, and the
// submit with the stroke log for the server's replay check (api/_lib/replay/golf3.js). Offline or on a static host it all runs on the device.
const MM = window.MMStudios, MMG = window.MMStudiosGames, CLIENT = 'golf3-v3o';
const conn = MM ? MM.connect({ base: qs.has('noapi') ? false : '/api/v1' }) : null, mstore = conn ? MM.serverStore({ game: 'golf3', conn }) : null;
const SWG = window.GolfSwing, KEY = qs.get('day') || (MM ? MM.dateKey() : RU.dayKey()), G = { key: KEY, R: null, hi: 0, mode: 'menu', st: null, log: [], res: [], club: '7i', auto: true, aim: 0, live: null, t: 0, busy: true, look: [0, 0], lookHeld: false, ghost: null, wind: [0, 0] };
G.set = SIM.setOf(qs.get('set') || 'starter'); // club set: dev flag ?set=tour-blade | gold-forged (sim.js SETS); logged on every stroke
window.V3 = G; G.cam = cam; G.scoutAddress = () => scoutAddress(); G.sweetP = () => sweetP();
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
let scoutAnim = null; function scoutTo(ph, dur, ease) { if (ph === 0 && scout.phase < 0) G.backPh = scout.phase; return new Promise(res => { scoutAnim = { a: scout.phase, b: ph, t: 0, d: Math.max(.01, dur), res, ease }; }); }
function scoutStep(dt) { if (!scoutAnim) return; const A = scoutAnim; A.t += dt * FAST; const k = Math.min(1, A.t / A.d), e = A.ease === 'out' ? 1 - (1 - k) ** 3 : A.b > A.a ? k * k : 1 - (1 - k) * (1 - k); scout.pose(A.a + (A.b - A.a) * e); if (k >= 1) { scoutAnim = null; A.res(); } }
// controls: the skill swing (swing / flick / push gestures). The old swipe-and-preview controls are gone.
const NEWC = () => true; document.body.classList.add('newc');
// preview: lock the look to a clear midday (visual only; wind speed/direction still come from the day's sky, so replays are unchanged)
const DAY_LOCK = true, VIS = s => DAY_LOCK ? { ...s, time: 'midday', weather: 'clear' } : s;
let world = makeWorld(R3, KEY, VIS(RU.skyFor(KEY)));
const SKYTXT = s => `${{ dawn: 'Dawn', midday: 'Midday', golden: 'Golden hour', dusk: 'Dusk' }[s.time]} · ${{ clear: 'Clear', overcast: 'Overcast', rain: 'Rain', wind: 'Windy', fog: 'Fog' }[s.weather]} · ${s.mph} mph`;
$('sky').textContent = `${KEY} · ${SKYTXT(RU.skyFor(KEY))}`;

// ---------- ball, lines, ghost ----------
// ball and cup at true scale, matching the sim
const BR = SIM.RB; // true scale, the sim's 42.67 mm ball (the cup is 108 mm, world.js)
const ball = new THREE.Mesh(new THREE.SphereGeometry(BR, 20, 14), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true })); ball.renderOrder = 8;
const shadow = new THREE.Mesh(new THREE.CircleGeometry(BR * 1.1, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .35, depthWrite: false })); shadow.rotation.x = -Math.PI / 2;
const mkLine = (c, o) => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false })); l.renderOrder = 5; return l; };
const trail = mkLine('#FFFFFF', .9), aimLine = mkLine('#FFD24A', .95), ghostG = new THREE.Group();
const ring = new THREE.Group(); { const mk = (a, b, c, o, ro) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = ro; ring.add(m); };
  mk(.62, 1.18, '#000000', .55, 6); mk(.74, 1.04, '#FFE45C', 1, 7); mk(0, .12, '#FFE45C', 1, 7); } ring.visible = false;
const ghostBall = new THREE.Mesh(new THREE.SphereGeometry(BR, 12, 8), new THREE.MeshBasicMaterial({ color: '#8FC3FF', transparent: true, opacity: .8 })); ghostBall.visible = false;
const addAll = () => world.scene.add(ball, shadow, trail, aimLine, ring, ghostG, ghostBall);
const setLine = (l, P, lift = .05) => { l.geometry.dispose(); l.geometry = new THREE.BufferGeometry().setFromPoints((P || []).map(p => W(p[0], p[1], p[2] + lift))); l.visible = !!(P && P.length > 1); };
const H = () => HO.hole(G.R.holes[G.hi]);
function placeBall(x, y, z) { const h = H(), g = h.h(x, y); ball.position.copy(W(x, y, (z == null ? g : Math.max(z, g)) + BR)); shadow.position.copy(W(x, y, g + .03)); }

// ---------- camera rig: each mode gives a wanted eye and look point; the camera eases toward them ----------
const eye = new THREE.Vector3(0, 300, 0), look = new THREE.Vector3(), wEye = new THREE.Vector3(), wLook = new THREE.Vector3(); let ease = 2.5;
function want() {
  const h = H(), b = G.st ? G.st.ball : h.tee, a = G.aim * Math.PI / 180, f = [Math.sin(a), Math.cos(a)], hz = p => h.h(p[0], p[1]);
  const L = Math.hypot(h.cup[0] - h.tee[0], h.cup[1] - h.tee[1]), mid = [(h.tee[0] + h.cup[0]) / 2, (h.tee[1] + h.cup[1]) / 2];
  if (G.mode === 'overview' || G.mode === 'map') { const k = G.mode === 'map' ? 0 : Math.min(1, G.t / (5.5 / FAST));
    if (G.mode === 'map' || k < .3) { wEye.copy(W(mid[0], mid[1] - L * .32, L * 1.35 + 40)); wLook.copy(W(mid[0], mid[1], 0)); ease = G.mode === 'map' ? 4 : 2.5; }
    else { const q = (k - .3) / .7, P = flyPath(h), p = along(P, 1 - q), n = along(P, Math.max(0, 1 - q - .08)); // the flyover: from the green back to the tee along the hole
      wEye.copy(W(p[0] - (n[0] - p[0]) * 3 + 0, p[1] - (n[1] - p[1]) * 3 - 30, hz(p) + 34)); wLook.copy(W(p[0] + (p[0] - n[0]) * 2, p[1] + (p[1] - n[1]) * 2 + 40, hz(p))); ease = 2; }
    if (G.mode === 'overview' && G.t > 5.8 / FAST) address(); return; }
  if (G.mode === 'aim' || G.mode === 'putt') { const ya = G.look[0] * Math.PI / 180, ff = [Math.sin(a + ya), Math.cos(a + ya)];
    if (G.mode === 'aim') { wEye.copy(W(b[0] - f[0] * 6.5, b[1] - f[1] * 6.5, hz(b) + 2.3)); const d = Math.min(G.target || 150, 230) * .5; wLook.copy(W(b[0] + ff[0] * d, b[1] + ff[1] * d, hz(b) + 1 + G.look[1] * d / 40)); ease = 3.2; }
    else { const d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), back = 1.2 + Math.min(7, d * .25); const so = scout.on ? .7 : 0; wEye.copy(W(b[0] - f[0] * back + f[1] * so, b[1] - f[1] * back - f[0] * so, hz(b) + 1.3 + Math.min(6, d * .3))); // step right of Scout so he frames the putt instead of blocking it // steeper, closer putt view so the cup reads as a circle
      wLook.copy(W(b[0] + ff[0] * d * .6, b[1] + ff[1] * d * .6, hz(b) + G.look[1] * d / 60)); ease = 3; }
    return; }
  if (G.mode === 'free') return;
  const F = G.fly; if (!F) return; const p = F.pos;
  if (G.mode === 'flight') { const v = F.dir; wEye.copy(W(p[0] - v[0] * 18, p[1] - v[1] * 18, Math.max(p[2] * .8, hz(p) + 2) + 4)); wLook.copy(W(p[0] + v[0] * 25, p[1] + v[1] * 25, p[2] * .65 + hz(p) * .35)); ease = 2.4; return; }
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
function camStep(dt) { if (G.R) { want(); clearTrees(); } const k = 1 - Math.exp(-dt * ease); eye.lerp(wEye, k); look.lerp(wLook, Math.min(1, k * 1.4)); cam.position.copy(eye); cam.lookAt(look);
  const s = Math.max(1, cam.position.distanceTo(ball.position) / 9); // true size up close; grows far away so it stays visible in flight ball.scale.setScalar(s); shadow.scale.setScalar(s);
  if (world.flag) { const F = world.flag, u = F.userData; if (!u.base || u.hole !== G.hi) { u.base = F.position.clone(); u.hole = G.hi; u.fo = 0; F.rotation.z = 0; }
    // the flagstick comes out for a short putt (rules.flagOut, the same rule the sim and the server replay use): it lifts and is laid beside the cup
    if (!G.busy && G.st) { const o = !G.st.done && RU.flagOut(distPin(), G.club); if (o !== u.want) { u.want = o; if (world.setFlagOut) world.setFlagOut(o); } }
    const fk = u.fo = Math.max(0, Math.min(1, (u.fo || 0) + (u.want ? 1 : -1) * Math.min(.05, dt || .016) * 1.6)); F.position.copy(u.base); F.position.x += .9 * fk; F.position.y += 1.1 * Math.sin(Math.PI * fk); F.rotation.z = -fk * Math.PI / 2;
    const fd = cam.position.distanceTo(world.flag.position); world.flag.scale.setScalar(Math.max(1, fd / 45)); if (world.pole) world.pole.material.opacity = G.mode === 'putt' && fd < 14 ? .55 : 1; } }

// ---------- HUD ----------
const club = () => SIM.CLUBS.find(c => c.id === G.club), lie = () => H().surf(G.st.ball[0], G.st.ball[1]), distPin = () => Math.hypot(H().cup[0] - G.st.ball[0], H().cup[1] - G.st.ball[1]);
const SW = { tee: '#6FB455', fairway: '#5A9B44', semi: '#4F8B3C', rough: '#3F7D35', fescue: '#B3A766', fringe: '#73AE55', green: '#7DC462', bunker: '#E9DAA9', pot: '#D4C08A', waste: '#C3B289', path: '#A9A397' };
function hud() { const h = H(), c = club(), L = lie(), S = SIM.SURF[L] || {}, tp = G.res.reduce((a, r) => a + r, 0) + (G.st ? 0 : 0);
  $('hNo').textContent = G.hi + 1; $('hName').textContent = h.name; $('hSub').textContent = `Par ${h.par} · ${fD(h.length)}`;
  $('hStroke').textContent = `Shot ${G.st.strokes + 1}`; $('hTot').textContent = tp ? (tp > 0 ? '+' : '') + tp : 'E';
  const w = G.windInfo || { v: [0, 0], mph: 0 }, rel = Math.atan2(w.v[0], w.v[1]) * 180 / Math.PI - (G.mode === 'overview' || G.mode === 'map' ? 0 : G.aim);
  $('wArrow').style.transform = `rotate(${rel}deg)`; $('wTxt').textContent = Math.round(Math.hypot(...w.v) * MPH);
  $('lieSw').style.background = SW[L] || '#444'; $('lieName').textContent = S.label || L;
  const fx = []; if (S.pow < 1) fx.push(`Power ${Math.round(S.pow * 100)}%`); if (S.spin < 1) fx.push(S.spin < .5 ? 'Low spin' : 'Less spin'); if (S.acc) fx.push(`Spread ±${S.acc}°`); if (S.max) fx.push(`${SIM.CLUBS.find(k => k.id === S.max).name} or less`);
  { const lk = G.st ? SIM.lieKind(lie(), G.st.ball) : ''; $('lieTip').textContent = (S.pow < 1 ? ` ${Math.round(S.pow * 100)}%` : '') + (lk === 'flier' ? ' · flier' : lk === 'plugged' ? ' · plugged' : ''); }
  $('dPin').textContent = fD(distPin());
  $('cName').textContent = c.name; $('cCarry').textContent = c.id === 'P' ? `${fD(RU.puttMax(distPin()))} max` : fD(c.carry * (S.pow || 1)); 
  document.body.classList.toggle('full', c.id !== 'P'); }
function setClub(id, manual) { if (!SIM.allowed(id, lie())) return; G.club = id; G.auto = !manual; retarget(); hud(); preview(G.live); if (manual && G.mode !== 'menu') { scout.beauty(id, G.set); AU.play('ui'); } }
{ const prev = () => { const i = SIM.clubIndex(G.club); if (i < SIM.CLUBS.length - 1 && !G.busy) setClub(SIM.CLUBS[i + 1].id, true); };
  const next = () => { const i = SIM.clubIndex(G.club); if (i > 0 && !G.busy && SIM.allowed(SIM.CLUBS[i - 1].id, lie())) setClub(SIM.CLUBS[i - 1].id, true); };
  // step on pointerdown so rapid taps each count (no click delay, no double-tap swallowed as zoom); click only for keyboard/AT (detail 0)
  for (const [id, fn] of [['cPrev', prev], ['cNext', next]]) { const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button === 0) fn(); });
    b.addEventListener('click', e => { e.stopPropagation(); if (e.detail === 0) fn(); });
    for (const t of ['pointerup', 'touchstart', 'touchend', 'dblclick']) b.addEventListener(t, e => { e.stopPropagation(); if (t !== 'touchstart' && e.cancelable) e.preventDefault(); }, { passive: false }); }
  // HUD taps never reach stage/look gesture handlers
  $('club').addEventListener('pointerdown', e => e.stopPropagation());
  for (const t of ['dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  let lastEnd = 0; document.addEventListener('touchend', e => { const n = performance.now(); if (n - lastEnd < 350 && e.cancelable && e.target.closest && e.target.closest('button,.pl,#club')) e.preventDefault(); lastEnd = n; }, { passive: false }); }
function retarget() { const h = H(), b = G.st.ball, c = club(), d = distPin(), pw = (SIM.SURF[lie()] || {}).pow || 1; let T = h.cup; G.tgtSet = false;
  if (c.carry && c.carry * pw * 1.08 < d) T = h.alongFairway(b, c.carry * pw + 12) || h.cup; G.aim = Math.atan2(T[0] - b[0], T[1] - b[1]) * 180 / Math.PI; G.target = Math.hypot(T[0] - b[0], T[1] - b[1]); G.tgt = T.slice(); }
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
function startRound(md, ch, holes) { G.R = holes ? { ...RU.round(KEY, 'weekend'), mode: md, holes } : RU.round(ch ? ch.key : KEY, md); G.res = []; G.log = []; rankedStart(md, ch); G.ghost = ch ? ghostFrom(ch) : null; G.guide = !localStorage.getItem('g3.guided') && md === 'daily' && !ch ? 0 : -1;
  if (G.R.key !== world.sky._key) { world = makeWorld(R3, G.R.key, VIS(G.R.sky)); world.sky._key = G.R.key; }
  document.body.classList.add('play'); AU.music(true); AU.duck(true); { const vs = VIS(G.R.sky); AU.sky({ mph: G.R.sky.mph, weather: vs.weather, time: vs.time }); } startHole(0); }
// Shader warm-up: compile every material in the hole (hidden FX/Scout included) off the first frames via
// KHR_parallel_shader_compile, so the first swing/tracer/splash doesn't hitch. Once more when Scout's rig arrives.
let _warmScoutDone = false, _warmTries = 0;
function warmShaders() { if (!R3.compileAsync || /[?&]nowarm/.test(location.search)) return; const t0 = performance.now(), hid = [], tmp = scout.ready && scout.root.parent !== world.scene;
  if (tmp) world.scene.add(scout.root);
  world.scene.traverse(o => { if (o.visible === false) { hid.push(o); o.visible = true; } });
  let p; try { p = R3.compileAsync(world.scene, cam); } catch (e) { p = Promise.resolve(); } for (const o of hid) o.visible = false; if (tmp) world.scene.remove(scout.root);
  p.then(() => { G.warmMs = Math.round(performance.now() - t0); }).catch(() => {});
  if (!_warmScoutDone && scout.on) { _warmScoutDone = true; const w = () => scout.ready ? warmShaders() : (++_warmTries < 60 && setTimeout(w, 500)); setTimeout(w, 500); } }
function startHole(i) { G.hi = i; const h = H(); for (const o of FX.marks.splice(0)) world.scene.remove(o); if (i === 0 && G.set !== 'starter') setTimeout(() => scout.beauty(G.club, G.set, 2600), 2600); buildHole(world, h); addAll(); warmShaders(); G.st = RU.start(h.id); G.t = 0; G.busy = true; G.fly = null;
  G.windInfo = RU.windFor(G.R, h.id, 0); placeBall(...h.tee); setLine(trail, null); world.fx && world.fx.tracer(null); setLine(aimLine, null); ring.visible = false; $('card').classList.remove('on');
  drawGhost(); grainArrows(h); G.lastSwing = null; drawTrace(null); retarget(); G.club = SIM.suggest(distPin(), 'tee'); mode('overview'); $('skip').style.display = 'block'; hud();
  tip(''); }
$('skip').onclick = () => { if (G.mode === 'overview') address(); };
function address() { const h = H(), L = lie(), d = distPin(); G.windInfo = RU.windFor(G.R, h.id, G.st.strokes); AU.wind && AU.wind(G.windInfo.mph);
  G.club = SIM.suggest(d, L); G.auto = true; retarget(); G.look = [0, 0]; mode(G.club === 'P' ? 'putt' : 'aim'); world.grid.visible = G.mode === 'putt'; G.busy = false; G.t = 0; G.fly = null;
  $('skip').style.display = 'none'; pad.reset(); pad.lock(false); hud(); preview(null);
  if (world.grain) world.grain.visible = G.mode === 'putt'; drawTrace(G.mode === 'aim' ? G.lastSwing : null, .45);
  const sl = slopeTip(), k = SWG.kindFor(G.club);
  if (G.mode === 'putt') { if (tip('Push ↑ for pace', 'putt')) demo('push'); } else if (k === 'flick') { if (tip('Flick ↑ for distance', 'flick')) demo('flick'); }
  else if (tip('Swipe ↓ then ↑', 'swing')) demo('swing'); else if (sl) tip(sl, 'slope' + sl);
  if (G.guide === 0) G.guide = 1; scoutAddress(); }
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
function slopeTip() { if (!G.st) return ''; const s = RU.slopeAt(H(), G.st.ball, G.aim), w = [];
  if (Math.abs(s.up) > .03) w.push(s.up > 0 ? 'Uphill ↗ higher' : 'Downhill ↘ lower'); if (Math.abs(s.side) > .03) w.push(s.side > 0 ? 'Above feet → draw' : 'Below feet → fade');
  return w.join(' · '); }
function showTarget() { setLine(aimLine, null); if (!G.st || G.busy || G.mode !== 'aim' || !G.tgt) { ring.visible = false; return; } const h = H(), T = G.tgt; ring.visible = true;
  ring.position.copy(W(T[0], T[1], h.h(T[0], T[1]) + .06)); ring.scale.setScalar(Math.max(1.6, cam.position.distanceTo(ring.position) / 22)); }
function placeTarget(px, py) { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight * 2 - 1)), cam);
  // march the ray over the course heightfield (trees and props do not block a landing spot)
  const h0 = H(), o = rc.ray.origin, dv = rc.ray.direction; let hitP = null, prev = 0;
  for (let t = 1; t < 1500; t += t < 100 ? .5 : 2) { const x = o.x + dv.x * t, y = -(o.z + dv.z * t), z = o.y + dv.y * t; if (z <= h0.h(x, y)) { hitP = [x, y]; break; } prev = t; } if (!hitP) return false;
  const x = hitP[0], y = hitP[1], b = G.st.ball, d = Math.hypot(x - b[0], y - b[1]); if (d < 3) return false;
  G.tgt = [x, y]; G.tgtSet = true; G.aim = Math.atan2(x - b[0], y - b[1]) * 180 / Math.PI; G.target = d; showTarget(); scoutAddress();
  tip(`◎ ${fD(d)} · ${SIM.SURF[H().surf(x, y)].label}`); return true; }
// sweet-spot tick: a faint mark on the backswing trail at the pullback (or release speed) that carries the suggested distance
function sweetP() { if (!G.st) return null; const h = H(), b = G.st.ball, cid = G.club, L = lie(), w = (G.windInfo || { v: [0, 0] }).v, key = [cid, b, G.aim, G.target, L].join('|');
  if (G.sweet && G.sweet.key === key) return G.sweet; let lo = .02, hi = 1, want, meas;
  if (cid === 'P') { const d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), hc = Object.create(h); hc.cup = [1e6, 1e6]; want = d + .25; const pm = Math.max(8, Math.min(32, d * 2 + 4));
    meas = p => { const r = SIM.shoot(hc, b, G.aim, 'P', p, 0, 0, [0, 0], { puttMax: pm, lie: L }); return Math.hypot(r.end[0] - b[0], r.end[1] - b[1]); }; }
  else { want = G.target || 100; meas = p => SIM.shoot(h, b, G.aim, cid, p, 0, 0, w, { lie: L, calm: true }).carry || 0; }
  try { if (meas(hi) < want) lo = hi; else for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (meas(m) < want) lo = m; else hi = m; } } catch (e) { return null; }
  const S = SIM.SURF[L] || {}, wm = Math.hypot(w[0], w[1]) * 2.237, al = Math.max(.25, Math.min(1, 1 - (S.acc || 0) / 6 - wm / 40)) * .32;
  return G.sweet = { key, p: (lo + hi) / 2, alpha: al }; }
function drawSweet(P0) { const sw = sweetP(); if (!sw || !P0) return; const kind = SWG.kindFor(G.club), full = SWG.fullFor(kind, FULLPX(), G.club);
  const off = kind === 'swing' ? sw.p * full : SWG.speedFor(kind, full, G.club, sw.p) * 110, y = P0[1] + (kind === 'swing' ? off : -off);
  tcx.save(); tcx.globalAlpha = sw.alpha; tcx.strokeStyle = '#fff'; tcx.lineWidth = 2; tcx.lineCap = 'round'; tcx.beginPath(); tcx.moveTo(P0[0] - 14, y); tcx.lineTo(P0[0] + 14, y); tcx.stroke();
  const lp = G.lastPutt; if (kind === 'push' && lp && lp.hole === H().id) { const yl = P0[1] - SWG.speedFor('push', full, 'P', lp.p) * 110; tcx.globalAlpha = .45; tcx.strokeStyle = '#8FC3FF'; tcx.setLineDash([3, 4]); tcx.beginPath(); tcx.moveTo(P0[0] - 10, yl); tcx.lineTo(P0[0] + 10, yl); tcx.stroke(); } // ghost of the last putt's pace
  tcx.restore(); }
// ---------- drag distance guide (putter, SW, LW): visual only, never fed to the sim ----------
// nominal flat-ground prediction (no error, no wind, no slope): ring on the ground + a short label by the finger, and reference
// ticks along the drag. Flat on purpose: the read of the break stays the player's job.
const GD_CLUBS = { P: [3, 6, 10], SW: [20, 40, 60], LW: [20, 40, 60] };
let GD = null;
function guideTable() { const h = H(), b = G.st.ball, cid = G.club, L = lie(), key = [cid, b, L, h.id].join('|'); if (GD && GD.key === key) return GD;
  const putt = cid === 'P', d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), pm = RU.puttMax(d);
  const flat = { h: () => 0, surf: () => putt ? 'green' : 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [1e6, 1e6], green: h.green };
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
function drawGuide(P) { const cid = G.club; if (!GD_CLUBS[cid] || !G.st || !P || P.length < 2) return guideOff(); const T = guideTable(), kind = SWG.kindFor(cid), full = SWG.fullFor(kind, FULLPX(), cid);
  const off2p = off => { let lo = 0, hi = 1; if (SWG.speedFor(kind, full, cid, 1) * 110 <= off) return 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (SWG.speedFor(kind, full, cid, m) * 110 < off) lo = m; else hi = m; } return (lo + hi) / 2; };
  const P0 = P[0], q = P[P.length - 1], off = P0[1] - q[1];
  tcx.save(); tcx.font = '600 11px system-ui, sans-serif'; tcx.textBaseline = 'middle'; tcx.lineCap = 'round'; let lastY = 1e9;
  for (const dm of GD_CLUBS[cid]) { const p = gdP(T, dm); if (p == null) continue; const y = P0[1] - SWG.speedFor(kind, full, cid, p) * 110; if (Math.abs(lastY - y) < 16 || y < 70) continue; lastY = y;
    tcx.globalAlpha = .55; tcx.strokeStyle = '#fff'; tcx.lineWidth = 1.5; tcx.beginPath(); tcx.moveTo(P0[0] - 26, y); tcx.lineTo(P0[0] - 18, y); tcx.stroke();
    tcx.globalAlpha = .7; tcx.fillStyle = '#fff'; tcx.textAlign = 'right'; tcx.fillText(dm + '', P0[0] - 30, y); }
  if (off > 8) { const d = gdD(T, off2p(off)), h = H(), b = G.st.ball, a = G.aim * Math.PI / 180, x = b[0] + Math.sin(a) * d, y = b[1] + Math.cos(a) * d, r = T.putt ? .2 : Math.max(.7, d * .025);
    GD.ring.position.copy(W(x, y, h.h(x, y) + .04)); GD.ring.scale.setScalar(r); GD.ring.visible = true;
    const txt = d < 20 ? fD(d, 1) : fD(d); tcx.globalAlpha = .92; tcx.font = '700 13px system-ui, sans-serif'; tcx.textAlign = 'left'; tcx.lineWidth = 3; tcx.strokeStyle = 'rgba(40,30,20,.55)';
    tcx.strokeText(txt, q[0] + 22, q[1] - 6); tcx.fillStyle = '#FFF6DC'; tcx.fillText(txt, q[0] + 22, q[1] - 6); } else GD.ring.visible = false;
  tcx.restore(); }
function gestureShot(pts) { const kind = SWG.kindFor(G.club), f = SWG.features(pts, kind, FULLPX(), G.club);
  if (f.err) { tip(f.err === 'back' ? '↓ first, then ↑' : f.err === 'through' ? 'Swing through ↑' : 'Push further ↑'); drawTrace(null); return null; }
  if (f.p < (kind === 'swing' ? 20 : 6)) { tip(kind === 'swing' ? 'Longer ↓' : 'Faster'); drawTrace(null); return null; }
  f.wob = Math.round(f.wob * easeK()); const st = pad.get(), a = (((G.aim + f.aim) % 360) + 360) % 360, putt = G.club === 'P';
  const I = { a: Math.round(a * 100), p: f.p, sx: putt ? 0 : st.sx, sy: putt ? 0 : st.sy, club: G.club, ms: f.ms, c: f.c, path: f.path, wob: f.wob, set: G.set };
  if (!putt && G.tgt) { I.tx = Math.round(G.tgt[0] * 10); I.ty = Math.round(G.tgt[1] * 10); }
  const r = SWG.resolve(I, RU.slopeAt(H(), G.st.ball, a)); G.lastSwing = { pts, f, r, label: putt ? '' : SWG.short(r, f.c), words: SWG.words(r, f.c) };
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
  st.addEventListener('pointerup', e => { if (!g || e.pointerId !== g.id) return; const P = g.pts; g = null; guideOff(); { const L = P[P.length - 1]; if (Math.hypot(e.clientX - L[0], e.clientY - L[1]) < 40 && (e.clientX || e.clientY)) P.push([e.clientX, e.clientY, Math.max(L[2], evT(e))]); }
    const t0 = P[0][2], pts = P.map(p => [p[0], p[1], Math.round((p[2] - t0) * 10) / 10]), moved = Math.max(...pts.map(p => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])));
    if (moved < 10) scout.pose(0);
    if (moved < 10) { if (G.mode === 'aim') placeTarget(pts[0][0], pts[0][1]); drawTrace(G.lastSwing, .45); return; }
    if (!gestureShot(pts)) scout.pose(0); });
  st.addEventListener('pointercancel', () => { g = null; drawTrace(null); scout.pose(0); guideOff(); }); }
// grain arrows on the green (gold), shown with the slope arrows when putting
function grainArrows(h) { buildFlow(h); dotsBuild(h); return; }
// ---------- green read: flowing dots follow the ball's own roll acceleration (slope + grain, same field as the sim) ----------
// speed and colour = how hard the green pulls; dots are densest in the ball-to-hole corridor. No aim line, no predicted path.
let FL = null;
function accAt(h, x, y) { const gr = h.grad(x, y), gn = (h.green && h.green.grain) || [0, 0]; return [-9.81 * gr[0] * .9 + gn[0] * .12, -9.81 * gr[1] * .9 + gn[1] * .12]; }
// streamlines: short ribbons traced down the ball's roll-acceleration field; longer + warmer = steeper; dashes flow downhill
function buildFlow(h) { if (FL) { FL.g.parent && FL.g.parent.remove(FL.g); FL = null; } if (!h.green) return;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8; /* chevron alpha mask */ const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 64, 8); cx.fillStyle = '#fff';
  cx.beginPath(); cx.moveTo(4, 0); cx.lineTo(30, 4); cx.lineTo(4, 8); cx.lineTo(12, 4); cx.fill(); // chevron pointing along +u
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; FL = { g: new THREE.Group(), tex, h, key: '' }; FL.g.visible = false; world.scene.add(FL.g); }
function flowRebuild() { const h = FL.h, g0 = h.green, b = G.st.ball, c = h.cup, key = b.map(v => v.toFixed(2)).join(); if (FL.key === key) return; FL.key = key;
  while (FL.g.children.length) { const m = FL.g.children.pop(); m.geometry.dispose(); }
  const dx = c[0] - b[0], dy = c[1] - b[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, seeds = [];
  for (let t = .6; t <= L + .8; t += 1.2) for (const w of [-.6, .6]) seeds.push([b[0] + dx / L * t + nx * w, b[1] + dy / L * t + ny * w, 1]); // corridor
  if (false) for (let x = g0.x - g0.rx; x <= g0.x + g0.rx; x += 3.6) for (let y = g0.y - g0.ry; y <= g0.y + g0.ry; y += 3.6) { const t = ((x - b[0]) * dx + (y - b[1]) * dy) / L, o = Math.abs((x - b[0]) * nx + (y - b[1]) * ny); if (!(t > -1 && t < L + 1.5 && o < 1.6)) seeds.push([x, y, 0]); }
  const B = [0, 1].map(() => ({ pos: [], uv: [], col: [], idx: [], vi: 0 }));
  for (const [sx, sy, cor] of seeds) { if (h.surf(sx, sy) !== 'green') continue; if (Math.hypot(sx - c[0], sy - c[1]) < .35 || Math.hypot(sx - b[0], sy - b[1]) < .3) continue;
    const a0 = accAt(h, sx, sy), m0 = Math.hypot(a0[0], a0[1]); if (m0 < .05) continue; const st = Math.min(1, m0 / .6), len = .45 + st * .9, n = 8, wd = cor ? .09 : .06, K = B[cor];
    const cr = 1, cg = 1 - .55 * st, cb = 1 - .95 * st; let x = sx - a0[0] / m0 * len / 2, y = sy - a0[1] / m0 * len / 2, u = 0;
    for (let i = 0; i <= n; i++) { const a = accAt(h, x, y), m = Math.hypot(a[0], a[1]) || 1, ux = a[0] / m, uy = a[1] / m, z = h.h(x, y) + .03;
      const p1 = W(x - uy * wd, y + ux * wd, z), p2 = W(x + uy * wd, y - ux * wd, z); K.pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z); K.uv.push(u, 0, u, 1); K.col.push(cr, cg, cb, cr, cg, cb);
      if (i < n) K.idx.push(K.vi, K.vi + 1, K.vi + 2, K.vi + 1, K.vi + 3, K.vi + 2); K.vi += 2; const sp = len / n; x += ux * sp; y += uy * sp; u += sp / .42; } }
  B.forEach((K, cor) => { if (!K.idx.length) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(K.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(K.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(K.col, 3)); geo.setIndex(K.idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ alphaMap: FL.tex, vertexColors: true, transparent: true, opacity: cor ? .95 : .4, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); m.renderOrder = 4; m.frustumCulled = false; FL.g.add(m); }); }
function flowStep(dt) { if (!FL) return; const on = G.mode === 'putt' && !G.busy; FL.g.visible = on; if (on) { flowRebuild(); FL.tex.offset.x -= dt * 1.6; } dotsStep(dt); }
// ---------- green slope read 2: drifting dots (whole green) + fall line through the cup ----------
// dots seed more often where it is steep and drift downhill at a speed scaled by the pull; the fall line is the steepest-descent
// path through the cup (uphill side dim, downhill side bright, chevrons flowing). Visual only: Math.random is fine here, never in the sim.
const LOWFX = /lowfx=1/.test(location.search) || (navigator.hardwareConcurrency || 8) <= 2;
let DT = null;
function dotsBuild(h) { if (DT) { DT.g.parent && DT.g.parent.remove(DT.g); DT.pts.geometry.dispose(); DT.fall && DT.fall.geometry.dispose(); DT = null; } if (!h.green) return;
  const N = LOWFX ? 140 : 320, pos = new Float32Array(N * 3), al = new Float32Array(N), sp = new Float32Array(N), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('a', new THREE.BufferAttribute(al, 1)); geo.setAttribute('s', new THREE.BufferAttribute(sp, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: Math.min(2, devicePixelRatio || 1) } },
    vertexShader: 'attribute float a; attribute float s; varying float va; varying float vs; uniform float px; void main(){ va = a; vs = s; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(px * 70. / -mv.z, 1.5, 7.); }',
    fragmentShader: 'varying float va; varying float vs; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); if (r > .5) discard; vec3 c = mix(vec3(1., .99, .93), vec3(1., .78, .42), vs); gl_FragColor = vec4(c, va * smoothstep(.5, .25, r)); }' });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 4; const g = new THREE.Group(); g.add(pts); g.visible = false; world.scene.add(g);
  const P = []; for (let i = 0; i < N; i++) P.push({ x: 0, y: 0, age: 9, life: 1 });
  DT = { g, pts, P, N, h, pos, al, sp, fall: null, fallTex: null }; fallBuild(h); }
function dotSeed(d) { const h = DT.h, g0 = h.green; for (let k = 0; k < 6; k++) { const x = g0.x + (Math.random() * 2 - 1) * (g0.rx + 1), y = g0.y + (Math.random() * 2 - 1) * (g0.ry + 1); if (h.surf(x, y) !== 'green') continue;
    const a = accAt(h, x, y), m = Math.hypot(a[0], a[1]); if (Math.random() > .12 + Math.min(1, m / .5) * .88) continue; d.x = x; d.y = y; d.age = 0; d.life = 1.6 + Math.random() * 1.8; return; } d.age = 9; }
function dotsStep(dt) { if (!DT) return; const h = DT.h, b = G.st && G.st.ball, near = b && Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]) < 45 && (G.mode === 'aim' || G.mode === 'putt') && !G.busy;
  DT.g.visible = !!near; if (!near) return; const putt = G.mode === 'putt', A = putt ? 1 : .6; dt = Math.min(dt, .05);
  for (let i = 0; i < DT.N; i++) { const d = DT.P[i]; d.age += dt; if (d.age > d.life) dotSeed(d);
    const a = accAt(h, d.x, d.y), m = Math.hypot(a[0], a[1]), st = Math.min(1, m / .6), v = .15 + st * 1.4; if (m > .01) { d.x += a[0] / m * v * dt; d.y += a[1] / m * v * dt; }
    if (h.surf(d.x, d.y) !== 'green') d.age = Math.max(d.age, d.life - .25);
    const w = W(d.x, d.y, h.h(d.x, d.y) + .03), f = d.age > d.life ? 0 : Math.min(1, d.age / .4, (d.life - d.age) / .4); DT.pos[i * 3] = w.x; DT.pos[i * 3 + 1] = w.y; DT.pos[i * 3 + 2] = w.z; DT.al[i] = f * A * (.45 + st * .5); DT.sp[i] = st; }
  const ge = DT.pts.geometry; ge.attributes.position.needsUpdate = true; ge.attributes.a.needsUpdate = true; ge.attributes.s.needsUpdate = true;
  if (DT.fall) { DT.fallTex.offset.x -= dt * 1.1; DT.fall.material.opacity = putt ? .9 : .55; } }
function fallBuild(h) { const c = h.cup, a0 = accAt(h, c[0], c[1]); if (Math.hypot(a0[0], a0[1]) < .03) return;
  const trace = sgn => { const out = []; let x = c[0], y = c[1]; for (let i = 0; i < 40; i++) { const a = accAt(h, x, y), m = Math.hypot(a[0], a[1]); if (m < .02 || h.surf(x, y) !== 'green') break; x += sgn * a[0] / m * .15; y += sgn * a[1] / m * .15; out.push([x, y]); } return out; };
  const line = trace(-1).reverse().concat([[c[0], c[1]]], trace(1)); if (line.length < 6) return; const ci = line.findIndex(p => p[0] === c[0] && p[1] === c[1]);
  const pos = [], uv = [], col = [], idx = []; let u = 0, vi = 0;
  for (let i = 0; i < line.length; i++) { const p = line[i], q = line[Math.min(i + 1, line.length - 1)], o = line[Math.max(i - 1, 0)], tx = q[0] - o[0], ty = q[1] - o[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl * .05, ny = tx / tl * .05;
    const z = h.h(p[0], p[1]) + .035, e = Math.min(1, Math.abs(i - ci) / 3), up = i < ci, k = (up ? .5 : 1) * (Math.abs(i - ci) < 2 ? .0 : e) * Math.min(1, (line.length - 1 - i) / 6, i / 6 + .2);
    const p1 = W(p[0] + nx, p[1] + ny, z), p2 = W(p[0] - nx, p[1] - ny, z); pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z); uv.push(u, 0, u, 1); col.push(k * .62, k * .9, k, k * .62, k * .9, k);
    if (i < line.length - 1) idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2); vi += 2; u += Math.hypot(q[0] - p[0], q[1] - p[1]) / .35; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const tex = FL.tex.clone(); tex.needsUpdate = true; tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ alphaMap: tex, vertexColors: true, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }));
  m.renderOrder = 4; m.frustumCulled = false; DT.g.add(m); DT.fall = m; DT.fallTex = tex; }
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
$('bMap').onclick = () => { if (G.mode === 'map') { mode(G.prevMode); } else if (G.mode === 'aim' || G.mode === 'putt') { G.prevMode = G.mode; mode('map'); document.body.classList.add('address'); } };

const wait = ms => new Promise(r => setTimeout(r, ms / FAST));
async function play(I) {
  if (I.p < (I.c === 'swing' ? 20 : 6)) return; const h = H(), c = club(); G.busy = true; pad.lock(true); preview(null); world.grid.visible = false; coach(''); if (G.guide === 1) G.guide = 2;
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
    const p = done[done.length - 1] || tr[0]; G.fly.pos = p; placeBall(p[0], p[1], p[2]); if (c.id === 'P') setLine(trail, done); else flightFx(world).tracer(done);
    const L0 = r.landings[li]; if (L0 && Math.hypot(p[0] - L0[0], p[1] - L0[1]) < 1.5) { const s = L0[2]; AU.play('land', s, [L0[0], L0[1]]); flightFx(world).puff(L0[0], L0[1], s, li === 0 ? Math.min(1.4, .45 + (r.carry || 20) / 120) : .5); world.birdPoke && world.birdPoke(L0[0], L0[1], 22, 'ball'); li++; if (h.crowd.length && Math.hypot(p[0] - h.cup[0], p[1] - h.cup[1]) < 25) world.crowd.cheer = 1; }
    if (G.mode === 'flight' && i > 10) { const rest = (tr.length - i) * dtTr / speed, desc = done.length > 2 && p[2] < done[done.length - 3][2]; if (desc && (p[2] - h.h(p[0], p[1]) < 16 || rest < 1.5)) mode('landing'); }
    if (i >= tr.length) res(); else requestAnimationFrame(step); }; step(); });
  { const pe = done[done.length - 1] || tr[tr.length - 1]; if (r.tree || r.pin) AU.play('tree', null, [pe[0], pe[1]]); if (r.water) AU.play('splash', null, [pe[0], pe[1]]); }
  if (r.holed) { AU.play('cup', null, h.cup); { const dd = n.strokes - h.par; if (dd <= -1 && scout.emote) { scout.emote(dd <= -2 ? 'big' : 'celebrate', .35); setTimeout(() => AU.play('chime', -dd), 500); } } world.crowd.cheer = 1.5; const c0 = h.cup, g0 = h.h(c0[0], c0[1]), p0 = done[done.length - 1] || c0; // the ball visibly drops into the cup
    for (let k = 1; k <= 8; k++) { const f = k / 8; ball.position.copy(W(p0[0] + (c0[0] - p0[0]) * f, p0[1] + (c0[1] - p0[1]) * f, g0 + BR - f * f * .1)); shadow.visible = f < .5; await wait(28); } ball.visible = false; }
  else if (r.lip) { AU.play('lip', null, h.cup); fb(r.lip === 'horseshoe' ? 'Horseshoe!' : 'Lipped out', 'So close', 1200); } else if (r.cupHit) fb('Over the hole', 'Too firm', 1000);
  const end = r.end, s1 = h.surf(...end);
  if (DEV && r.launch) devShow(r, c, Math.hypot(end[0] - before.ball[0], end[1] - before.ball[1]));
  if (c.id === 'P' && !r.holed && !r.lip && !r.cupHit) { const b0 = before.ball, cu = h.cup, vx = cu[0] - b0[0], vy = cu[1] - b0[1], D = Math.hypot(vx, vy) || 1, ex = end[0] - b0[0], ey = end[1] - b0[1];
    const lng = (ex * vx + ey * vy) / D - D, sd = (ex * vy - ey * vx) / D, la = Math.abs(lng) < .15 ? 'Pace good' : `${fD(Math.abs(lng), 1)} ${lng > 0 ? 'long' : 'short'}`, sa = Math.abs(sd) < .08 ? 'on line' : `${fD(Math.abs(sd), 1)} ${sd > 0 ? 'right' : 'left'}`;
    fb(la, sa, 1600); }   // putt touch read: how far long/short and which side, so pace and aim can be corrected next time
  if (c.id === 'P' && !r.holed) G.lastPutt = { hole: h.id, p: I.p / 1000 }; else if (c.id !== 'P') G.lastPutt = null;
  if (c.id !== 'P' && !r.water && !r.ob) fb(r.miss != null ? `${fD(r.miss)} from target` : `${fD(r.carry)} carry`, `${r.miss != null ? fD(r.carry) + ' carry · ' : ''}${c.name} · ${fD(Math.hypot(end[0] - before.ball[0], end[1] - before.ball[1]))} total · ${SIM.SURF[s1].label}${r.pin ? ' · off the pin' : r.check === 'back' ? ' · spun back' : ''}`);
  await wait(900 + (r.holed && n.strokes - h.par <= -1 ? 1500 : 0)); if (scout.emote && !r.holed) { if (r.water || r.ob) scout.emote('groan', 2.2); else if (r.swing && r.swing.q < .45) scout.emote('brow', 1); }
  if (r.water || r.ob) { fb(r.water ? 'Water' : 'Out of bounds', 'One stroke penalty'); await wait(1100); }
  G.st = n; ball.visible = true; shadow.visible = true; placeBall(...n.ball); setLine(trail, null); world.fx && world.fx.tracer(null); G.fly = null;
  if (n.done) return holeDone(); address(); }
function retee() { if (!G.R || G.fly) return; const h = H(); G.st = RU.start(h.id); ball.visible = shadow.visible = true; placeBall(...h.tee); setLine(trail, null); world.fx && world.fx.tracer(null); address(); }
const NAMES = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
function holeDone() { if (G.R.mode === 'practice') { const h = H(), d = G.st.strokes - h.par; fb(G.st.strokes === 1 ? 'Hole in one' : (NAMES[d] || `+${d}`), 'Again', 1400); return setTimeout(() => retee(), 1500 / FAST); } const h = H(), d = G.st.strokes - h.par; G.res.push(d); if (G.ranked && G.hi + 1 < G.R.holes.length) mstore.progress(dailyRec(G.hi + 1)); G.busy = true; mode('card'); hud(); if (G.guide >= 0) { localStorage.setItem('g3.guided', '1'); G.guide = -1; coach(''); }
  const name = G.st.picked ? 'Picked up' : G.st.strokes === 1 ? 'Hole in one' : (NAMES[d] || `+${d}`), last = G.hi + 1 >= G.R.holes.length, gh = G.ghost && G.ghost.rec.strokes[G.hi];
  fb(name, '', 1600);
  $('card').innerHTML = `<div class="bc" style="color:var(--o)">Hole ${G.hi + 1} · ${h.name}</div><h2>${name}</h2><p>${G.st.strokes} strokes · par ${h.par} · ${G.st.putts} putts${gh != null ? `<br>${esc(G.ghost.name || 'Your friend')}: ${gh}` : ''}</p>
    <div class="row"><button id="nx">${last ? 'See the round' : 'Next hole'}</button></div>`;
  setTimeout(() => $('card').classList.add('on'), 700 / FAST); $('nx').onclick = () => last ? roundDone() : startHole(G.hi + 1); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d);
function roundDone() { const rec = RU.recordFrom(G.R, G.log); G.rec = rec; if (G.ranked) { G.ranked = false; mstore.save(dailyRec(), { inputs: G.log, clientVersion: CLIENT }); } localStorage.setItem('g3.rounds', (+localStorage.getItem('g3.rounds') || 0) + 1); mode('end'); const link = location.origin + location.pathname + '?c=' + RU.pack({ key: G.R.key, mode: G.R.mode, name: localStorage.getItem('g3.name') || '', inputs: G.log });
  G.share = `Scout Swing · ${G.R.mode === 'weekend' ? 'Weekend 9' : 'Daily'} ${G.R.key}\n` + G.R.holes.map((id, k) => `${HO.hole(id).name} ${rec.strokes[k]} (${fmt(rec.strokes[k] - HO.hole(id).par)})`).join(' · ') + `\nTotal ${rec.total} (${fmt(rec.toPar)})${rec.precision ? ` · landing ${rec.precision.avg} m avg` : ''}\n${link}`;
  const gh = G.ghost; const vs = gh ? (rec.total < gh.rec.total ? `You beat ${esc(gh.name || 'your friend')} by ${gh.rec.total - rec.total}` : rec.total === gh.rec.total ? `Level with ${esc(gh.name || 'your friend')}` : `${esc(gh.name || 'Your friend')} wins by ${rec.total - gh.rec.total}`) : '';
  $('card').innerHTML = `<div class="bc" style="color:var(--o)">${G.R.mode === 'weekend' ? 'Weekend 9' : 'Daily round'} · ${G.R.key}</div><h2>${fmt(rec.toPar)} · ${rec.total}</h2>${vs ? `<p><b>${vs}</b></p>` : ''}
    <table>${G.R.holes.map((id, k) => `<tr><td>${k + 1}. ${HO.hole(id).name}</td><td>par ${HO.hole(id).par}</td><td>${rec.strokes[k]}${gh ? ` <small style="color:#8FC3FF">${gh.rec.strokes[k]}</small>` : ''}</td></tr>`).join('')}</table>
    ${rec.precision ? `<p>Landing precision: <b>${rec.precision.avg} m</b> average from your target over ${rec.precision.shots} shots · best ${rec.precision.best} m</p>` : ''}
    <div class="row"><button id="bShare">Share</button><button id="bMenu" class="ghost">Menu</button></div><p id="shareMsg" style="font-size:12px;color:#cfc6bf"></p>`;
  $('card').classList.add('on'); document.body.dataset.card = 'end';
  $('bShare').onclick = async () => { try { if (navigator.share) await navigator.share({ text: G.share }); else { await navigator.clipboard.writeText(G.share); $('shareMsg').textContent = 'Copied. Send it to a friend: the link plays your round as a ghost.'; } } catch (e) { $('shareMsg').textContent = G.share; } };
  $('bMenu').onclick = () => toMenu(); if (window.SSUI) SSUI.end({ rec, R: G.R, ghost: gh, share: G.share, holes: G.R.holes.map(id => HO.hole(id)) }); }
function toMenu() { $('card').classList.remove('on'); delete document.body.dataset.card; document.body.classList.remove('play'); G.busy = true; G.fly = null; G.ranked = false; mode('menu'); AU.duck(false); for (const o of FX.marks.splice(0)) world.scene.remove(o); G.R = RU.round(KEY, 'daily'); G.hi = 0; buildHole(world, H()); addAll(); G.st = RU.start(H().id); placeBall(...H().tee); ball.visible = shadow.visible = true; setLine(trail, null); world.fx && world.fx.tracer(null); G.R = null; if (window.SSUI) SSUI.menu(); }
// ---------- the harness: only today's Daily Round (not a challenge, a weekend or an old ?day=) can be the ranked go ----------
function rankedStart(md, ch) { G.ranked = false; G.dayNo = null; if (!mstore || md !== 'daily' || ch) return; const T = MMG.today('golf3'); if (G.R.key !== T.key) return;
  const R = G.R; G.dayNo = T.no; mstore.start(T.key).then(r => { if (G.R === R) G.ranked = !!r.ranked; }).catch(() => {}); }
// the scorecard in the registry's shape (core/games.js golf3); upTo = holes finished so far (a progress record counts as it stands)
function dailyRec(upTo) { const rec = RU.recordFrom(G.R, G.log), n = upTo == null ? G.R.holes.length : upTo, holes = G.R.holes.slice(0, n), pars = holes.map(id => HO.hole(id).par);
  const strokes = rec.strokes.slice(0, n), putts = rec.putts.slice(0, n), total = strokes.reduce((a, b) => a + b, 0), par = pars.reduce((a, b) => a + b, 0);
  return { key: G.R.key, no: G.dayNo, mode: 'daily', holes, pars, strokes, putts, total, par, toPar: total - par, puttsTotal: putts.reduce((a, b) => a + b, 0),
    skyLabel: `${G.R.sky.mph} mph wind`, precision: rec.precision }; }
// ---------- challenge ghosts: the friend's log replayed with the same rules ----------
function ghostFrom(ch) { const R = RU.round(ch.key, ch.mode), rec = RU.recordFrom(R, ch.inputs), holes = R.holes.map(() => []); let i = 0;
  R.holes.forEach((id, k) => { let st = RU.start(id); while (!st.done && i < ch.inputs.length && ch.inputs[i].hole === k + 1) { const n = RU.stroke(R, id, st, ch.inputs[i++]); holes[k].push(n.last.trace); st = n; } });
  return { name: ch.name, rec, holes }; }
function drawGhost() { ghostG.clear(); ghostBall.visible = false; if (!G.ghost) return; const T = G.ghost.holes[G.hi] || [];
  for (const tr of T) { const l = mkLine('#8FC3FF', .55); setLine(l, tr, .08); ghostG.add(l); }
  const lastT = T[T.length - 1]; if (lastT) { const p = lastT[lastT.length - 1]; ghostBall.visible = true; ghostBall.position.copy(W(p[0], p[1], H().h(p[0], p[1]) + .11)); } }

// ---------- menu ----------
$('bDaily').onclick = () => startRound('daily'); $('bWeek').onclick = () => startRound('weekend');
const sndTxt = () => $('bSnd').textContent = AU.settings().sound === false ? 'Sound off' : 'Sound on'; sndTxt();
$('bSnd').onclick = () => { const on = AU.settings().sound === false; AU.set({ sound: on, music: on }); sndTxt(); };
$('bHow').onclick = () => { const e = $('how'); e.innerHTML = `<h2>How to play</h2><p style="text-align:left"><b>Set up.</b> Tap the course to place your landing spot. Tap the ball icon (bottom left) for the strike: under = high with backspin, on top = low punch, a side = ask for a draw or fade.<br><br>
  <b>Swing</b> (woods and irons). With your right thumb, drag down to take it back (longer = harder), then sweep up through the ball. The path shapes it: curve in-to-out (towards the right through the ball) to draw, out-to-in to fade. Agree with the strike icon for a controlled shape; fight it and the ball squirts. A smooth swing that speeds up through the ball strikes it flush; a wobbly or slowing one mishits.<br><br>
  <b>Wedges.</b> No backswing: flick up. The speed of the flick is the distance.<br><br>
  <b>Putting.</b> Push forward from the ball. Push speed is pace. No aim line: white arrows show the slope, gold arrows the grain.<br><br>
  Slopes bend your swing: ball above your feet pulls it in-to-out, below pushes it out-to-in, uphill flies higher, downhill lower. Wind is in mph.</p><div class="row"><button id="howX">Close</button></div>`; e.classList.add('on'); $('howX').onclick = () => e.classList.remove('on'); };
const ch = qs.get('c') ? RU.unpack(qs.get('c')) : null;
if (ch) { $('mSub').textContent = `${ch.name || 'A friend'} sent you a round. Their ghost plays with you.`; $('bDaily').firstChild.textContent = 'Play the challenge'; $('bDaily').onclick = () => startRound(ch.mode, ch); document.body.dataset.challenge = 'on'; }

// ---------- test hooks (the playtest and the screenshot script) ----------
G.api = { startRound, toMenu, retee, holeIds: () => HO.SPECS.map(s => ({ id: s.id, course: s.course, name: s.name, par: s.par })), setUnits: () => G.R && G.st && hud(), startHole, address, setClub, pad: (sx, sy) => pad.set(sx, sy), H, world: () => world, cam,
  play: (offDeg, p, o = {}) => { if (o.club) setClub(o.club, true); const a = (((G.aim + offDeg) % 360) + 360) % 360, st = pad.get(), putt = G.club === 'P';
    const I = { a: Math.round(a * 100), p: Math.round(p * 1000), sx: putt ? 0 : st.sx, sy: putt ? 0 : st.sy, club: G.club, ms: 900, c: SWG.kindFor(G.club), path: o.path || 0, wob: o.wob || 0, set: G.set };
    if (!putt && G.tgt) { I.tx = Math.round(G.tgt[0] * 10); I.ty = Math.round(G.tgt[1] * 10); } return play(I); },
  gesture: pts => gestureShot(pts), target: (px, py) => placeTarget(px, py), trace: () => G.lastSwing, flagScreen: () => { if (!world.flag) return null; const v = world.flag.position.clone(); v.y += 1.2; v.project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  teleport: (x, y) => { G.st.ball = [x, y]; placeBall(x, y); address(); }, ghost: c => { G.ghost = ghostFrom(RU.unpack(c)); drawGhost(); } };
// ---------- frame ----------
let last = performance.now(), T = 0; const _auD = new THREE.Vector3();   // audio listener direction (reused)
function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; G.t += dt; T += dt;
  if (!G.lookHeld && (G.look[0] || G.look[1])) { G.look[0] *= Math.exp(-dt * 2.5); G.look[1] *= Math.exp(-dt * 2.5); if (Math.abs(G.look[0]) < .05) G.look = [0, 0]; }
  if (G.mode === 'menu') { const h = HO.hole(RU.round(KEY).holes[0]), a = T * .05, m = [(h.tee[0] + h.cup[0]) / 2, (h.tee[1] + h.cup[1]) / 2], r = h.length * .9 + 60;
    wEye.copy(W(m[0] + Math.sin(a) * r, m[1] - Math.cos(a) * r, h.length * .45 + 40)); wLook.copy(W(m[0], m[1], 0)); ease = 1; }
  { const f = world.scene.fog; if (f) { f._n = f._n || [f.near, f.far]; const top = G.mode === 'map' || (G.mode === 'overview' && G.t < 1.6 / FAST); f.near = top ? 4000 : f._n[0]; f.far = top ? 9000 : f._n[1]; } }
  flowStep(dt); scoutStep(dt); scout.tick && scout.tick(dt, (G.mode === 'aim' || G.mode === 'putt') && !G.busy); fxStep(dt); camStep(dt); const wv = G.windInfo ? G.windInfo.v : [G.R ? 0 : 2, 1]; tick(world, cam, dt, T, wv);
  if ((G.mode === 'aim' || G.mode === 'putt') && G.R) hud(); if (AU.ear) { cam.getWorldDirection(_auD); AU.ear(cam.position.x, -cam.position.z, Math.atan2(_auD.x, -_auD.z)); } R3.render(world.scene, cam); document.body.dataset.ready = '1'; requestAnimationFrame(frame); }
// the menu shows the first hole of today behind the title
G.R = RU.round(KEY, 'daily'); G.hi = 0; buildHole(world, H()); addAll(); G.st = RU.start(H().id); placeBall(...H().tee); mode('menu'); G.R = null;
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
  const add = (col, sz, n, sp, up, life) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(fxGeo, new THREE.MeshStandardMaterial({ color: col, roughness: .9, transparent: true })); m.scale.setScalar(sz * (.6 + .8 * Math.random()));
      m.position.copy(W(b[0] + f[0] * .03, b[1] + f[1] * .03, g + .01)); const k = sp * (.5 + Math.random()), sd = (Math.random() - .5) * .9;
      FX.parts.push({ m, v: W(f[0] * k + f[1] * sd * k * .5, f[1] * k - f[0] * sd * k * .5, up * (.4 + Math.random())), r: [Math.random() * 9, Math.random() * 9], t: 0, life }); world.scene.add(m); } };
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
    if (p.m.material.opacity != null) p.m.material.opacity = Math.max(0, 1 - Math.max(0, p.t - p.life * .6) / (p.life * .4));
    if (p.t > p.life) { world.scene.remove(p.m); p.m.material.dispose(); FX.parts.splice(i, 1); } } }
