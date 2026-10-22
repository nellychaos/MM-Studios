// Cast contact sheets: cast.html?sheet=batters|pads|umpires|bowler-pace|bowler-spin  (window.SHEET_READY when done)
import * as THREE from 'three';
import { buildScout } from './scout.js';
import { buildFielder, applyFielderPose, POSE, mixPose } from './fielders.js';
import { buildNonStriker, buildUmpire, dressUmpire } from './cast.js';
import { bowlerFrame, createBowler } from './bowler.js';
import { FORMATS } from './formats.js';
import { BODY_S } from './anim.js';
import { buildStadium } from './venues/stadium.js';
import { setKit } from './fielders.js';
const sheet = new URLSearchParams(location.search).get('sheet') || 'batters';
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6aaa52);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, -10, 14); scene.add(sun);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6aaa52 })));
const cells = []; // {setup(), cam:[pos,look,fov], title}
function cam(pos, look, fov = 30) { const c = new THREE.PerspectiveCamera(fov, 1, 0.05, 200); c.up.set(0, 0, 1); c.position.set(...pos); c.lookAt(...look); return c; }
function standScout(sc) { sc.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)); for (const k in sc.bones) sc.bones[k].quaternion.identity(); const b = sc.bones; b.root.scale.setScalar(BODY_S);
  b.spine.rotation.set(0.12, 0, 0); b.upperArmL.rotation.set(-0.35, 0, 0.2); b.upperArmR.rotation.set(-0.55, 0, -0.15); b.lowerArmL.rotation.set(-0.4, 0, 0); b.lowerArmR.rotation.set(-0.55, 0, 0);
  b.thighL.rotation.set(-0.15, 0, 0.08); b.thighR.rotation.set(-0.15, 0, -0.08); b.shinL.rotation.set(0.25, 0, 0); b.shinR.rotation.set(0.25, 0, 0);
  sc.bat.position.set(0.12, 0.55, 0.18); sc.bat.rotation.set(0.15, 0.1, -0.35); b.root.updateMatrixWorld(true); }
const all = [];
const add = o => { scene.add(o); all.push(o); return o; };
let W = 1500, H = 560, cols = 4, rows = 1;
if (sheet === 'batters' || sheet === 'pads') {
  const sc = buildScout(); standScout(sc); add(sc.group); sc.group.position.set(-0.6, 0, 0);
  const ns = buildNonStriker(); add(ns.group); applyFielderPose(ns, mixPose(POSE.stand, POSE.ready, 0.15), new THREE.Vector3(0.6, 0, 0), -Math.PI / 2, 0, {});
  if (sheet === 'batters') { cells.push([cam([0, -7.5, 1.3], [0, 0, 0.95]), 'Scout (L) + partner (R) — front'], [cam([5, -5.5, 1.6], [0, 0, 0.9]), '3/4'], [cam([7, 0.5, 1.2], [0, 0, 0.9]), 'side'],
    [cam([0.0, -3.2, 0.7], [0, 0, 0.45], 30), 'bats: Scout dark/orange sticker · partner cream/blue']); }
  else { W = 1500; cells.push([cam([-0.6, -1.5, 0.45], [-0.6, 0, 0.32], 32), 'Scout pads — front (cane ribs, knee roll, instep)'], [cam([0.3, -1.3, 0.5], [-0.6, 0, 0.32], 32), '3/4'], [cam([0.6, -0.9, 0.0], [-0.6, 0, 0.35], 40), 'from low (ribbing)'], [cam([-0.6, 1.6, 0.5], [-0.6, 0, 0.32], 32), 'back (straps)']); }
}
if (sheet === 'umpires') {
  const u1 = buildUmpire(), u2 = buildUmpire(), u3 = buildUmpire({ kind: 'squareleg' }); dressUmpire(u1, FORMATS.english); dressUmpire(u2, FORMATS.subcontinent); dressUmpire(u3, FORMATS.aussie);
  [u1, u2, u3].forEach(u => add(u.group));
  const st = mixPose(POSE.stand, POSE.ready, 0.12), out = JSON.parse(JSON.stringify(st)); out.upperArmR = [-2.95, 0, 0]; const six = JSON.parse(JSON.stringify(st)); six.upperArmL = [-3, 0, -0.15]; six.upperArmR = [-3, 0, 0.15];
  applyFielderPose(u1, st, new THREE.Vector3(-1.5, 0, 0), -Math.PI / 2, 0, {}); applyFielderPose(u2, st, new THREE.Vector3(0, 0, 0), -Math.PI / 2, 0, {}); applyFielderPose(u3, out, new THREE.Vector3(1.5, 0, 0), -Math.PI / 2, 0, {});
  const f = buildFielder({}); add(f.group); applyFielderPose(f, st, new THREE.Vector3(3.0, 0, 0), -Math.PI / 2, 0, {});
  W = 1500; cells.push([cam([0.75, -9, 1.4], [0.75, 0, 0.95], 34), 'Test (white coat) · T20 (dark shirt) · OUT signal · white fielder for contrast'], [cam([4, -6, 1.6], [0.7, 0, 0.95], 34), '3/4']);
  cols = 2;
}
if (sheet === 'venues') { W = 1800; H = 520; cols = 3; }
let bowl = null, kind = 'pace', TR = [];
if (sheet.startsWith('bowler')) { kind = sheet.endsWith('spin') ? 'spin' : 'pace'; TR = kind === 'pace' ? [-0.7, -0.4, -0.3, -0.2, -0.1, -0.03, 0, 0.12, 0.3, 0.6] : [-0.6, -0.32, -0.25, -0.15, -0.08, -0.02, 0, 0.12, 0.3, 0.5]; cols = TR.length; rows = 2; W = 1800; H = 760; }
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true);
document.body.style.cssText = 'margin:0;background:#161616'; document.body.appendChild(renderer.domElement);
const lab = document.createElement('div'); lab.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;font:600 13px system-ui;color:#fff`; document.body.appendChild(lab);
function label(x, y, t) { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:${x + 6}px;top:${y + 4}px;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:4px;max-width:${W / cols - 20}px`; lab.appendChild(d); }
const t3 = (x, y, z) => new THREE.Vector3(x, -y, z);
if (sheet.startsWith('bowler')) {
  const C = { releaseY: -10, stumpsY: 10, hz: 240, bowlers: {} }; const S = { tick: 0, releaseTick: 0, d: { kind, releaseZ: kind === 'pace' ? 2.2 : 2.0 } };
  bowl = createBowler(scene, t3, null); bowl.setFormat(FORMATS.english);
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd400 })); target.position.copy(t3(0.6, -10, S.d.releaseZ)); scene.add(target);
  const crease = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); crease.position.copy(t3(0, -10 + 1.22, 0.01)); scene.add(crease);
  const cw = W / cols, ch = H / rows;
  TR.forEach((tr, i) => { const fr = bowl.update(S, C, 1 / 60, true, kind, tr); const p = bowl.f.group.position.clone();
    for (let r = 0; r < 2; r++) { const c = r === 0 ? cam([p.x + 7.5, p.y - 0.4, 1.3], [p.x, p.y - 0.4, 1.15], 30) : cam([p.x + 0.4, p.y - 8, 1.5], [p.x, p.y, 1.15], 28);
      c.aspect = cw / ch; c.updateProjectionMatrix(); const x = i * cw, y = r * ch; renderer.setViewport(x, H - y - ch, cw, ch); renderer.setScissor(x, H - y - ch, cw, ch); renderer.render(scene, c);
      if (r === 0) label(x, y, `t=${tr >= 0 ? '+' : ''}${tr.toFixed(2)}s ${fr.phase}`); } });
  label(0, H - 26, `${kind.toUpperCase()} rabbit bowler · top: side-on · bottom: batter's view · yellow dot = sim release point (x 0.6, z ${S.d.releaseZ}) · hand locks onto it at t=0`);
} else {
  const cw = W / cols, ch = H / rows; cells.forEach(([c, t], i) => { c.aspect = cw / ch; c.updateProjectionMatrix(); const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; renderer.setViewport(x, H - y - ch, cw, ch); renderer.setScissor(x, H - y - ch, cw, ch); renderer.render(scene, c); label(x, y, t); });
}
if (sheet === 'venues') (async () => {
  const C = window.SCOUT_CFG, ids = ['subcontinent', 'english', 'aussie'], world = new THREE.Group(); scene.add(world);
  const fl = []; for (let i = 0; i < 3; i++) { const f = buildFielder({}); scene.add(f.group); fl.push(f); }
  const ump = buildUmpire(); scene.add(ump.group); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); scene.add(ball);
  const cw = W / 3, ch = H;
  for (let i = 0; i < 3; i++) { const vid = ids[i], F = FORMATS[vid]; await buildStadium(THREE, world, scene, renderer, C, vid, 'med');
    fl.forEach((f, k) => applyFielderPose(f, POSE.ready, new THREE.Vector3(-3 + k * 3, 14, 0), -Math.PI / 2, 0, {})); setKit(scene, F.kit.fielder);
    dressUmpire(ump, F); applyFielderPose(ump, POSE.stand, new THREE.Vector3(5, 12, 0), -Math.PI / 2, 0, {}); ball.material.color.setHex(F.ball); ball.position.set(1.5, 8, 1.2);
    const c = cam([6, -2, 6], [0, 40, 2.5], 50); c.aspect = cw / ch; c.updateProjectionMatrix(); renderer.setViewport(i * cw, 0, cw, ch); renderer.setScissor(i * cw, 0, cw, ch); renderer.render(scene, c);
    label(i * cw, 0, `${F.city} — ${F.fmtLabel} · ${F.ballName} · sightscreen ${F.sightscreen === 0x0b0b0b ? 'black' : 'white'} · ${F.circle ? '30-yd circle' : 'no circle'} · kit ${F.kit.fielder ? 'coloured' : 'whites'}`); }
  window.SHEET_READY = true; })();
else window.SHEET_READY = true;
