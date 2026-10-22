// Hero batting kit for the single-mesh Scout (v24): pads, gloves, spiked boots. Approach borrowed from the bat polish (bats.js):
// layered toon materials, soft bevels (capsules/lathes, no hard boxes), fine canvas detail (stitching, weave, wear), believable dirt,
// and a restrained palette: off-white #F4F0E7 + warm greys only. The one colour accent is the bat brand's mark on the glove wrist strap.
// Each piece is merged per material: pad = 3 draws (cloth, straps+buckles, outline), glove = 3 (cloth+palm, strap/brand, outline), boot = 2.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { charToon, toonOutline, TOK } from './toon.js';
import { BAT_LIVERY } from './bats.js';
const OFF = '#f4f0e7', LINE = 0x8c8579;
const rng = seed => { let r = seed * 9301 + 49297; return () => (r = (r * 9301 + 49297) % 233280) / 233280; };
const hasDoc = typeof document !== 'undefined';
const canvas = (w, h, fn) => { if (!hasDoc) return null; const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// ---------- textures ----------
const TEX = {};
function padTex() { return TEX.pad || (TEX.pad = canvas(256, 256, (g, w, h) => { const R = rng(5);
  g.fillStyle = OFF; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,110,95,${0.025 + R() * 0.03})`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1); } // canvas weave flecks
  const sh = g.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(150,140,120,0.22)'); sh.addColorStop(0.18, 'rgba(0,0,0,0)'); sh.addColorStop(0.82, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(150,140,120,0.22)'); g.fillStyle = sh; g.fillRect(0, 0, w, h); // bolster seam shading
  g.strokeStyle = 'rgba(110,100,85,0.55)'; g.lineWidth = 1.4; g.setLineDash([5, 4]); for (const x of [0.12 * w, 0.88 * w, 0.37 * w, 0.63 * w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.setLineDash([]); // vertical stitching
  for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(105,95,80,${0.05 + R() * 0.06})`; g.beginPath(); g.ellipse(R() * w, h * (0.55 + R() * 0.45), 4 + R() * 10, 2 + R() * 5, R() * 3, 0, 7); g.fill(); } // scuffs
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(95,125,60,${0.05 + R() * 0.05})`; g.beginPath(); g.ellipse(R() * w, h * (0.8 + R() * 0.2), 8 + R() * 14, 2 + R() * 4, 0, 0, 7); g.fill(); } })); } // faint grass stains low on the pad
function gloveTex() { return TEX.glove || (TEX.glove = canvas(256, 128, (g, w, h) => { const R = rng(11);
  g.fillStyle = OFF; g.fillRect(0, 0, w / 2, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(120,110,95,${0.03 + R() * 0.03})`; g.fillRect(R() * w / 2, R() * h, 1 + R() * 2, 1); }
  g.strokeStyle = 'rgba(110,100,85,0.5)'; g.lineWidth = 1; g.setLineDash([3, 3]); for (const y of [0.18, 0.5, 0.82]) { g.beginPath(); g.moveTo(0, y * h); g.lineTo(w / 2, y * h); g.stroke(); } g.setLineDash([]); // finger-roll section stitching
  g.fillStyle = '#e4ded2'; g.fillRect(w / 2, 0, w / 2, h); // palm: pale grey-cream leather
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,80,70,${0.03 + R() * 0.04})`; g.beginPath(); g.arc(w / 2 + R() * w / 2, R() * h, 0.6 + R() * 1.2, 0, 7); g.fill(); } // pimpled grip
  const wr = g.createRadialGradient(w * 0.75, h * 0.5, 2, w * 0.75, h * 0.5, w * 0.22); wr.addColorStop(0, 'rgba(120,105,85,0.28)'); wr.addColorStop(1, 'rgba(120,105,85,0)'); g.fillStyle = wr; g.fillRect(w / 2, 0, w / 2, h); })); } // palm wear where the handle sits
function strapTex(id) { const k = 'strap' + id; if (TEX[k]) return TEX[k]; const L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra;
  return TEX[k] = canvas(256, 64, (g, w, h) => { g.fillStyle = '#ebe6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(110,100,85,0.5)'; g.setLineDash([3, 3]); for (const y of [5, h - 5]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.setLineDash([]);
    for (const cx of [w * 0.25, w * 0.75]) { g.fillStyle = L.bg === '#ffffff' ? L.fg : L.bg; g.beginPath(); g.roundRect ? g.roundRect(cx - 34, 14, 68, 36, 6) : g.rect(cx - 34, 14, 68, 36); g.fill();
      g.fillStyle = L.bg === '#ffffff' ? '#ffffff' : L.fg; g.font = '700 15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = L.brand.length > 6 ? L.brand.split(/[- ]/)[0].slice(0, 5) : L.brand; g.fillText(t, cx, 33, 60); } }); }
// ---------- helpers ----------
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const uvRegion = (g, u0, u1) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * (uv.getX(i) % 1.0001)); return g; };
const xf = (g, p, r, s) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), new THREE.Vector3(...(s || [1, 1, 1]))); g.applyMatrix4(m); return g; };
const ni = g => (g.index ? g.toNonIndexed() : g);
const keep = (g, names) => { for (const a of Object.keys(g.attributes)) if (!names.includes(a)) g.deleteAttribute(a); return ni(g); };
const M = (geos, names) => mergeGeometries(geos.map(g => keep(g, names)));
const mats = {};
function kitMats(low) { const k = low ? 'low' : 'hi'; if (mats[k]) return mats[k];
  const pad = charToon(0xffffff, { shade: 0xcfc6b4, spec: 0.22, unique: true }), glove = charToon(0xffffff, { shade: 0xcfc6b4, spec: 0.18, unique: true });
  if (!low) { pad.map = padTex(); glove.map = gloveTex(); } else { pad.color.setHex(TOK.pad); glove.color.setHex(TOK.pad); }
  return mats[k] = { pad, glove, vc: charToon(0xffffff, { shade: 0xb9b0a0, spec: 0.5, vc: true }), ol: toonOutline(LINE, 0.004), olThin: toonOutline(LINE, 0.003) }; }
// ---------- pads (shin bone local: +Y to knee, -Y to ankle, +Z front) ----------
function buildPad(s, m, low) { const out = s === 'L' ? 1 : -1, grp = new THREE.Group(); grp.name = 'pad' + s; const cloth = [], vc = [], seg = low ? 6 : 10;
  const N = 7; for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 2.5, r = 0.066; cloth.push(xf(new THREE.CapsuleGeometry(0.0245, 0.17, 4, seg), [Math.sin(a) * r, -0.11, Math.cos(a) * r + 0.014], [0, a, 0], [1, 1, 1.12])); } // stitched vertical bolsters
  cloth.push(xf(new THREE.CapsuleGeometry(0.036, 0.1, 4, seg + 2), [0, 0.0, 0.064], [0, 0, Math.PI / 2], [1, 1, 1.12])); // knee roll
  cloth.push(xf(new THREE.SphereGeometry(0.062, seg + 4, 10), [0, 0.07, 0.05], null, [1.08, 0.95, 0.6])); // thigh flap
  cloth.push(xf(new THREE.SphereGeometry(0.052, seg + 4, 8), [0, -0.222, 0.08], null, [1.08, 0.5, 0.8])); // instep flap
  cloth.push(xf(new THREE.CapsuleGeometry(0.03, 0.15, 3, seg), [0.072 * out, -0.1, -0.005], [0, 0, 0], [0.7, 1, 1.25])); // outer wing (side bolster)
  const clothG = M(cloth, ['position', 'normal', 'uv']);
  for (const y of [-0.04, -0.15]) { vc.push(tint(xf(new THREE.TorusGeometry(0.066, 0.0075, 5, low ? 12 : 20, Math.PI * 1.2), [0, y, 0], [Math.PI / 2, 0, Math.PI * 0.9]), 0xd2c8b4)); // straps round the calf
    vc.push(tint(xf(new THREE.CapsuleGeometry(0.006, 0.012, 2, 6), [0.077 * out, y, -0.004]), 0x8f8a80)); vc.push(tint(xf(new THREE.CapsuleGeometry(0.0035, 0.018, 2, 4), [0.081 * out, y, -0.004], [0, 0, Math.PI / 2]), 0x6e6a62)); } // buckle + prong
  const vcG = M(vc, ['position', 'normal', 'color']);
  grp.add(new THREE.Mesh(clothG, m.pad), new THREE.Mesh(vcG, m.vc), new THREE.Mesh(clothG, m.ol)); return grp; }
// ---------- gloves (hand bone local: -Y toward fingers, palm faces -Z) ----------
function buildGlove(s, m, id, low) { const out = s === 'L' ? 1 : -1, grp = new THREE.Group(); grp.name = 'glove' + s; const cloth = [], seg = low ? 6 : 8;
  cloth.push(uvRegion(xf(new THREE.SphereGeometry(0.05, 14, 10), [0, -0.026, 0.006], null, [1.02, 0.86, 1.02]), 0, 0.5)); // padded back of hand
  cloth.push(uvRegion(xf(new THREE.SphereGeometry(0.05, 12, 8), [0, -0.028, -0.016], null, [0.86, 0.74, 0.58]), 0.5, 1)); // palm leather
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0175; for (let j = 0; j < (low ? 1 : 3); j++) { const L = low ? 0.034 : 0.011; // sectioned finger rolls: 3 segments per finger
      cloth.push(uvRegion(xf(new THREE.CapsuleGeometry(0.0098, L, 2, seg), [x, -0.058 - j * 0.017 * (low ? 0 : 1) - (low ? 0.012 : 0), 0.024 - j * 0.008], [0.35 + j * 0.25, 0, 0]), 0, 0.5)); } }
  cloth.push(uvRegion(xf(new THREE.CapsuleGeometry(0.0115, 0.03, 2, seg), [-0.047 * out, -0.03, 0.012], [0.2, 0, 0.55 * out]), 0, 0.5)); // thumb guard
  cloth.push(uvRegion(xf(new THREE.CapsuleGeometry(0.0085, 0.05, 2, seg), [0.05 * out, -0.035, 0.006], [0, 0, 0.06 * out]), 0, 0.5)); // side bar (little-finger side)
  const clothG = M(cloth, ['position', 'normal', 'uv']);
  const strapG = xf(new THREE.CylinderGeometry(0.039, 0.042, 0.03, low ? 10 : 16, 1), [0, 0.022, 0], null, [1.15, 1, 1.15]); // wrist strap carries the bat-brand mark
  const strap = charToon(0xffffff, { shade: 0xc9c0ae, unique: true }); const t = strapTex(id); if (t && !low) strap.map = t; else strap.color.setHex(0xebe6dc); strap.userData.brand = id;
  const sm = new THREE.Mesh(strapG, strap); sm.name = 'cuff';
  grp.add(new THREE.Mesh(clothG, m.glove), sm, new THREE.Mesh(clothG, m.olThin)); return grp; }
// ---------- spiked boots (foot bone local: +Z toe direction, sole at y ≈ -0.035) ----------
function buildBoot(s, m, low) { const grp = new THREE.Group(); grp.name = 'boot' + s; const parts = [];
  const up = new THREE.SphereGeometry(0.06, low ? 10 : 16, low ? 8 : 12); { const p = up.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.012) p.setY(i, -0.012 + (p.getY(i) + 0.012) * 0.25); } up.computeVertexNormals();
  parts.push(tint(xf(up, [0, -0.008, 0.066], null, [0.9, 0.72, 2.25]), 0xf4f0e7)); // long rabbit-foot upper
  parts.push(tint(xf(new THREE.CylinderGeometry(0.05, 0.05, 0.035, low ? 10 : 14), [0, 0.03, 0.0]), 0xece6da)); // ankle collar
  parts.push(tint(xf(new THREE.CapsuleGeometry(0.048, 0.17, 3, low ? 8 : 12), [0, -0.02, 0.066], [Math.PI / 2, 0, 0], [1.02, 1, 0.28]), 0xb8b2a6)); // sole (grey)
  if (!low) for (const [x, z] of [[-0.022, 0.0], [0.022, 0.0], [-0.025, 0.07], [0.025, 0.07], [-0.02, 0.135], [0.02, 0.135], [0, 0.165]]) parts.push(tint(xf(new THREE.ConeGeometry(0.0065, 0.014, 6), [x, -0.034, z], [Math.PI, 0, 0]), 0x4b4740)); // spikes
  for (let i = 0; i < 3; i++) parts.push(tint(xf(new THREE.CapsuleGeometry(0.0035, 0.06, 2, 4), [0, 0.012 - i * 0.004, 0.035 + i * 0.03], [0, 0, Math.PI / 2]), 0xcfc8bb)); // laces/strap bars
  const g = M(parts, ['position', 'normal', 'color']); grp.add(new THREE.Mesh(g, m.vc), new THREE.Mesh(g, m.olThin)); return grp; }
export function addHeroKit(bones, opts = {}) { const low = !!opts.low, m = kitMats(low), id = opts.batId || 'hopaburra', kit = [];
  for (const s of ['L', 'R']) { const p = buildPad(s, m, low); bones['shin' + s].add(p); const gl = buildGlove(s, m, id, low); bones['hand' + s].add(gl); const b = buildBoot(s, m, low); bones['foot' + s].add(b); kit.push(p, gl, b); }
  return kit; }
// tie the glove brand mark to the chosen bat
export function setKitBrand(sc, id) { if (!sc || !sc.kit || sc._kitBrand === id) return; sc._kitBrand = id; const t = strapTex(id);
  for (const k of sc.kit) k.traverse(o => { if (o.name === 'cuff' && o.material && o.material.userData.brand != null && o.material.map) { o.material.map = t; o.material.userData.brand = id; o.material.needsUpdate = true; } }); }
