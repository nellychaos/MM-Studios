// v22 pose filmstrips: every batting shot at 5 key moments (stance, top of backlift, downswing, contact, follow-through),
// front-on (bowler's view) + side-on (from point). pose.html?label=before|after -> window.__CAPTURE [{venue:shot, view:label, dataUrl}]
import * as THREE from 'three';
import { buildScout, applyFrame, loadScoutAssets } from './scout.js';
import { computeFrame, contactPoint, rootSim } from './anim.js';
import { placeScout } from './place.js';
const C = window.SCOUT_CFG, Sim = window.ScoutSim, label = new URLSearchParams(location.search).get('label') || 'pose';
// name, hx, ax, ay, speed, loft, ballZ, gram
export const SHOTS = [['fdef', 1, 0.05, -1, 0.08, 0, 0.5, 'fdef'], ['bdef', -1, 0.05, -1, 0.08, 0, 0.95, 'bdef'], ['leave', 0, 0, 0, 0, 0, 0.9, null],
  ['cover', 1, 0.6, -0.8, 0.85, 0, 0.45], ['straight', 1, 0, -1, 0.85, 0, 0.45], ['ondrive', 1, -0.35, -0.94, 0.85, 0, 0.45],
  ['pull', -1, -0.95, -0.3, 0.9, 0, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 0, 1.55], ['cut', -1, 1, 0.1, 0.85, 0, 0.95, 'cut'],
  ['latecut', -1, 0.8, 0.6, 0.6, 0, 0.85, 'latecut'], ['fcut', 0.6, 1, 0.1, 0.8, 0, 0.55, 'fcut'], ['flick', 0.8, -0.92, -0.4, 0.7, 0, 0.4]];
const NAMES = { fdef: 'Forward defence', bdef: 'Back-foot defence', leave: 'Leave', cover: 'Cover drive', straight: 'Straight drive', ondrive: 'On drive', pull: 'Pull', hook: 'Hook', cut: 'Back cut', latecut: 'Late cut', fcut: 'Forward cut', flick: 'Flick / glance' };
function mk(v) { const [name, hx, ax0, ay0, speed, loft, bz, gram] = v, tB = C.runupS, st = tB + 0.5;
  if (name === 'leave') return { name, inp: t => ({ C, t, tB, hx: 0, hz: 0, shift: 0, cross: { t: st + 0.25, z: bz }, swing: null, leave: { t: st - 0.1 }, react: null, ballZ: bz }), T: [tB - 0.6, tB + 0.05, st, st + 0.25, st + 0.6], look: [C.batX, -C.stumpsY, 0.9] };
  const l = Math.hypot(ax0, ay0), ax = ax0 / l, ay = ay0 / l, kit = Sim.batKit(C), dur = Sim.swingDur(C, Math.max(0.05, speed), kit), sw0 = { ax, ay, speed, loft, gram: gram || null };
  const geom = Sim.contactGeom(C, hx, 0, sw0, kit, { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
  return { name, cp, inp: t => ({ C, t, tB, hx, hz: 0, shift: 0, cross: { t: st + dur, z: bz }, swing: { t: st, dur, ax, ay, speed, loft, gram: gram || null, plane: geom.plane }, contactSim: cp.sim, contactD: cp.d, react: null, ballZ: bz, face: geom.face }),
    T: [tB - 0.6, st, st + dur * 0.6, st + dur, st + dur + 0.55], look: [cp.sim[0], -cp.sim[1], cp.sim[2]] }; }
const MOM = ['stance', 'backlift (top)', 'downswing', 'contact', 'follow-through'];
async function main() {
  try { await loadScoutAssets(''); } catch (e) {}
  const CW = 260, CH = 300, W = CW * 5, H = CH * 2 + 40;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(CW, CH); renderer.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x7fae66); scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(5, 10, 14); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshLambertMaterial({ color: 0xc9b98a })); ground.position.set(C.batX, -C.stumpsY + 2, 0); scene.add(ground);
  const crease = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); crease.position.set(C.batX, -C.stumpsY + 1.22, 0.003); scene.add(crease);
  for (const dx of [-0.11, 0, 0.11]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.71), new THREE.MeshLambertMaterial({ color: 0xeeeeee })); s.rotation.x = Math.PI / 2; s.position.set(dx, -C.stumpsY, 0.355); scene.add(s); }
  const ballM = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), new THREE.MeshLambertMaterial({ color: 0xb01010 })); scene.add(ballM);
  const sc = buildScout(); scene.add(sc.group); if (sc.bat && !sc.bat.parent) scene.add(sc.bat);
  const cam = new THREE.PerspectiveCamera(27, CW / CH, 0.05, 100); cam.up.set(0, 0, 1);
  const out = [], only = new URLSearchParams(location.search).get('shot');
  for (const v of SHOTS) { if (only && v[0] !== only) continue; const s = mk(v); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '700 20px sans-serif'; g.fillText(`${NAMES[s.name]} — ${label}`, 10, 27);
    const r = rootSim(C, 0), cx = r.x + 0.1, cy = -r.y + 0.3;
    s.T.forEach((t, i) => { sc.first = true; let fr; for (let k = 0; k < 3; k++) { fr = computeFrame(s.inp(t - (2 - k) / 60)); placeScout(sc, C, 0, fr.root); applyFrame(sc, fr, 1 / 60, new THREE.Vector3(...(t < C.runupS + 0.3 ? [0.3, 0, 1.8] : s.look))); }
      ballM.visible = i === 3 && !!s.cp; if (s.cp) ballM.position.set(...s.look);
      [[cx, cy + 5.5, 1.05], [cx + 5.5, cy, 1.05]].forEach((p, row) => { cam.position.set(...p); cam.lookAt(cx, cy, 0.9); renderer.render(scene, cam);
        g.drawImage(renderer.domElement, i * CW, 40 + row * CH); g.fillStyle = '#fff'; g.font = '600 13px sans-serif'; g.fillText(`${MOM[i]}${row ? ' · side' : ' · front'}  [${fr.phase}]`.slice(0, 40), i * CW + 6, 40 + row * CH + 16); }); });
    out.push({ venue: s.name, view: label, dataUrl: cv.toDataURL('image/png') }); }
  window.__CAPTURE = out; }
main().catch(e => console.error(e)).finally(() => { window.SHEET_READY = true; });
