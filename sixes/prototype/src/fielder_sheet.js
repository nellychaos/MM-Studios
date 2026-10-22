// Contact sheet for fielder animations: fielders.html?row=<name>&cols=8 . Rows x time columns, one shared renderer (scissor cells).
// Closer action framing (dist ~3.0–3.4) so dive/slide detail reads; ?az= & ?dist= & ?h= override.
import * as THREE from 'three';
import { buildFielder, applyFielderPose, actionPose, POSE } from './fielders.js';
const url = new URLSearchParams(location.search);
const ROWS = {
  'walk-in': { f: t => ({ pose: actionPoseLoco(1.4, t * 6) }), T: [0, 1.2] }, 'ready crouch': { f: t => ({ pose: mixT(POSE.stand, POSE.ready, t) }), T: [0, 1] },
  'keeper squat': { f: t => ({ pose: mixT(POSE.stand, POSE.squat, t) }), T: [0, 1], keeper: true }, 'keeper glove take': { f: t => actionPose('keeper', t), T: [0, 1.1], keeper: true, close: 1 },
  'run (5 m/s)': { f: t => ({ pose: actionPoseLoco(5, t * 9) }), T: [0, 0.7] }, 'sprint (8 m/s)': { f: t => ({ pose: actionPoseLoco(8, t * 10) }), T: [0, 0.63] },
  'pick-up & crow-hop': { f: t => actionPose('pickup', t), T: [0, 1.4], close: 1 },
  'dive left + stop': { f: t => actionPose('dive', t, { side: 1, reach: 0.7 }), T: [0, 1.9], close: 1.15 },
  'dive right + stop': { f: t => actionPose('dive', t, { side: -1, reach: 0.7 }), T: [0, 1.9], close: 1.15 },
  'diving catch': { f: t => actionPose('diveCatch', t, { side: 1, reach: 0.65, low: true }), T: [0.05, 2.35], close: 1.1 },
  'boundary slide + sweep': { f: t => actionPose('slide', t), T: [0, 1.85], close: 1.2 },
  'slide miss groan': { f: t => actionPose('slideMiss', t), T: [0.1, 2.35], close: 1.15 },
  'catch + celebrate': { f: t => actionPose('catch', t, { z: 1.2 }), T: [0, 1.8], close: 1 },
  'running catch': { f: t => actionPose('runCatch', t), T: [0, 1.5], close: 0.9 },
  'high catch (leap)': { f: t => actionPose('highCatch', t), T: [0, 1.4], close: 0.95 },
  'boundary catch teeter': { f: t => actionPose('boundaryCatch', t), T: [0, 1.7], close: 1 },
  'dropped catch': { f: t => actionPose('drop', t, { z: 1.2 }), T: [0, 1.9], close: 1 },
  'fumble (v19)': { f: t => actionPose('fumble', t), T: [0, 0.75], close: 1 },
  'through the legs + turn (v19)': { f: t => actionPose('through', t, { side: 1 }), T: [0, 0.85], close: 1 },
  'bobble (v19)': { f: t => actionPose('bobble', t), T: [0, 0.5], close: 1 },
  'dropped catch, hands on head (v19)': { f: t => actionPose('drop', t, { z: 1.2 }), T: [0.2, 2.2], close: 1 },
  'backer-up crouch + collect (v19)': { f: t => actionPose('backerCollect', t, { collect: 0.6 }), T: [0, 1.1], close: 1 },
};
import { mixPose, locoPoseExport } from './fielders.js';
function mixT(a, b, t) { return mixPose(a, b, t); } function actionPoseLoco(s, ph) { return locoPoseExport(s, ph); }
const names = url.get('rows') ? url.get('rows').split(',') : Object.keys(ROWS), cols = +(url.get('cols') || 9), CW = 240, CH = 250, LW = 160;
const W = LW + cols * CW, H = names.length * CH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(renderer.domElement); renderer.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x5f9a4c);
scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a6a3a, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(30, 20, 60); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6aaa52 })); scene.add(ground);
const grid = new THREE.GridHelper(40, 40, 0x88c070, 0x88c070); grid.rotation.x = Math.PI / 2; grid.position.z = 0.003; scene.add(grid);
const fl = buildFielder(), fk = buildFielder({ keeper: true }); scene.add(fl.group, fk.group);
const cam = new THREE.PerspectiveCamera(28, CW / CH, 0.1, 100); cam.up.set(0, 0, 1);
const az = (+(url.get('az') || 28)) * Math.PI / 180;
const baseDist = +(url.get('dist') || 3.15), baseH = +(url.get('h') || 1.35);
const css = document.createElement('style'); css.textContent = 'body{margin:0;background:#222;font:600 14px system-ui;color:#fff}.l{position:absolute;left:8px;width:' + (LW - 16) + 'px}.t{position:absolute;font:400 11px system-ui;color:#fff;text-shadow:0 1px 2px #000}'; document.head.appendChild(css);
names.forEach((n, r) => { const R = ROWS[n]; if (!R) return; const lab = document.createElement('div'); lab.className = 'l'; lab.style.top = (r * CH + CH / 2 - 10) + 'px'; lab.textContent = n; document.body.appendChild(lab);
  for (let c = 0; c < cols; c++) { const t = R.T[0] + (R.T[1] - R.T[0]) * c / (cols - 1); const f = R.keeper ? fk : fl; fl.group.visible = !R.keeper; fk.group.visible = !!R.keeper;
    const a = R.f(t); const hx = 0, hy = 1; const side = n.includes('right') ? -1 : 1;
    const pos = new THREE.Vector3(-hy * (a.dx || 0) * side + hx * (a.dy || 0), hx * (a.dx || 0) * side + hy * (a.dy || 0), 0); f.first = true;
    // seed a short impact impulse on land/sweep frames so ear springs show in the sheet
    const impact = a.impact || 0;
    applyFielderPose(f, a.pose, pos, Math.PI / 2, impact ? 1 / 60 : 0, { lift: a.lift || 0, lookAt: new THREE.Vector3(pos.x, pos.y + 10, 1.0), impact, impactSide: side });
    // action framing: aim between hips and outstretched hands so dives/slides stay in-frame when close
    const hip = new THREE.Vector3(), hL = new THREE.Vector3(), hR = new THREE.Vector3(), hd = new THREE.Vector3();
    f.bones.hips.getWorldPosition(hip); f.bones.handEndL.getWorldPosition(hL); f.bones.handEndR.getWorldPosition(hR); f.bones.head.getWorldPosition(hd);
    const tgt = new THREE.Vector3().addVectors(hip, hL).add(hR).add(hd).multiplyScalar(0.25); tgt.z = Math.max(0.35, Math.min(1.1, tgt.z));
    const span = Math.max(hip.distanceTo(hL), hip.distanceTo(hR), 0.8);
    const close = R.close || 1, D = Math.max(2.6, (baseDist / close) * (0.85 + 0.2 * span)), Hcam = baseH + 0.15 * span;
    cam.fov = close > 1.05 ? 30 : 28; cam.updateProjectionMatrix();
    cam.position.set(tgt.x + Math.sin(az) * D, tgt.y + Math.cos(az) * D, Hcam); cam.lookAt(tgt);
    const x = LW + c * CW, y = H - (r + 1) * CH; renderer.setViewport(x, y, CW - 2, CH - 2); renderer.setScissor(x, y, CW - 2, CH - 2); renderer.render(scene, cam);
    const tl = document.createElement('div'); tl.className = 't'; tl.style.left = (x + 6) + 'px'; tl.style.top = (r * CH + 4) + 'px'; tl.textContent = 't=' + t.toFixed(2) + 's'; document.body.appendChild(tl); } });
window.SHEET_READY = true;
