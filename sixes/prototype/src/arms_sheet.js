// v23 arm-rig filmstrips: each shot played SEQUENTIALLY at 60 fps through the real stateful rig (springFrame + applyFrame),
// every frame from just before the downswing to the follow-through, front-on and side-on.  arms.html?shot=pull[&mode=turntable]
import * as THREE from 'three';
import { buildScout, applyFrame, loadScoutAssets } from './scout.js';
import { computeFrame, contactPoint, rootSim, springFrame } from './anim.js';
import { placeScout } from './place.js';
import { SHOTS } from './pose_sheet.js';
const C = window.SCOUT_CFG, Sim = window.ScoutSim, Q = new URLSearchParams(location.search), only = Q.get('shot'), mode = Q.get('mode') || 'strip';
const NAMES = { fdef: 'Forward defence', cover: 'Cover drive', pull: 'Pull', hook: 'Hook', cut: 'Back cut', fcut: 'Forward cut' };
function mk(v) { const [name, hx, ax0, ay0, speed, loft, bz, gram] = v, tB = C.runupS, st = tB + 0.5;
  const l = Math.hypot(ax0, ay0), ax = ax0 / l, ay = ay0 / l, kit = Sim.batKit(C), dur = Sim.swingDur(C, Math.max(0.05, speed), kit), sw0 = { ax, ay, speed, loft, gram: gram || null };
  const geom = Sim.contactGeom(C, hx, 0, sw0, kit, { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
  return { name, cp, st, dur, inp: t => ({ C, t, tB, hx, hz: 0, shift: 0, cross: { t: st + dur, z: bz }, swing: { t: st, dur, ax, ay, speed, loft, gram: gram || null, plane: geom.plane }, contactSim: cp.sim, contactD: cp.d, react: null, ballZ: bz, face: geom.face }),
    look: [cp.sim[0], -cp.sim[1], cp.sim[2]] }; }
async function main() {
  try { await loadScoutAssets(''); } catch (e) {}
  const CW = 150, CH = 180, COLS = 12;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x7fae66); scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(5, 10, 14); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshLambertMaterial({ color: 0xc9b98a })); ground.position.set(C.batX, -C.stumpsY + 2, 0); scene.add(ground);
  const ballM = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), new THREE.MeshLambertMaterial({ color: 0xb01010 })); scene.add(ballM);
  const sc = buildScout(); scene.add(sc.group); if (sc.bat && !sc.bat.parent) scene.add(sc.bat);
  const cam = new THREE.PerspectiveCamera(27, CW / CH, 0.05, 100); cam.up.set(0, 0, 1);
  const out = [];
  for (const v of SHOTS) { if (only && v[0] !== only) continue; const s = mk(v); const r = rootSim(C, 0), cx = r.x + 0.1, cy = -r.y + 0.3;
    const sst = { reset: true }; sc.first = true; const dt = 1 / 60, t0 = s.st - 1.2, tA = s.st - 0.12, tE = s.st + s.dur + 0.42, frames = [];
    for (let t = t0; t <= tE + 1e-6; t += dt) { const fr = springFrame(sst, computeFrame(s.inp(t)), dt); placeScout(sc, C, 0, fr.root); applyFrame(sc, fr, dt, new THREE.Vector3(...s.look)); sc.first = false;
      if (t < tA) continue; const near = Math.abs(t - (s.st + s.dur)) < dt / 2; ballM.visible = near; ballM.position.set(...s.look);
      if (mode === 'turntable') { if (!near) continue; renderer.setSize(480, 480); cam.aspect = 1; cam.updateProjectionMatrix();
        for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; cam.position.set(cx + 4.2 * Math.sin(a), cy + 4.2 * Math.cos(a), 1.2); cam.lookAt(cx, cy, 0.9); renderer.render(scene, cam); out.push({ venue: `${s.name}_turntable_${String(k).padStart(2, '0')}`, view: 'f', dataUrl: renderer.domElement.toDataURL('image/png') }); }
        continue; }
      const views = []; renderer.setSize(CW, CH); cam.aspect = CW / CH; cam.updateProjectionMatrix();
      for (const p of [[cx, cy + 5.5, 1.05], [cx + 5.5, cy, 1.05]]) { cam.position.set(...p); cam.lookAt(cx, cy, 0.9); renderer.render(scene, cam); const c = document.createElement('canvas'); c.width = CW; c.height = CH; c.getContext('2d').drawImage(renderer.domElement, 0, 0); views.push(c); }
      frames.push({ t: t - (s.st + s.dur), views, ph: fr.phase.split(' ')[0] }); }
    if (mode === 'turntable') continue;
    for (const [vi, vn] of [[0, 'front'], [1, 'side']]) { const rows = Math.ceil(frames.length / COLS), cv = document.createElement('canvas'); cv.width = CW * COLS; cv.height = rows * CH + 34; const g = cv.getContext('2d');
      g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.font = '700 18px sans-serif'; g.fillText(`${NAMES[s.name] || s.name} — v23 arm rig, every frame @60 fps (${vn}), t relative to contact`, 8, 23);
      frames.forEach((f, i) => { const x = (i % COLS) * CW, y = 34 + Math.floor(i / COLS) * CH; g.drawImage(f.views[vi], x, y); g.fillStyle = Math.abs(f.t) < 0.009 ? '#ff5' : '#fff'; g.font = '600 11px sans-serif'; g.fillText(`${(f.t * 1000).toFixed(0)} ms ${f.ph}`, x + 4, y + 13); });
      out.push({ venue: s.name, view: vn, dataUrl: cv.toDataURL('image/png') }); } }
  window.__CAPTURE = out; }
main().catch(e => console.error(e)).finally(() => { window.SHEET_READY = true; });
