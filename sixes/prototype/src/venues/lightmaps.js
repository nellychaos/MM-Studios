// Cycles-baked venue lighting (Blender bake on Nelson's Mac, see tools/bake/).
// One data file per venue + quality: assets/lightmaps/<venue>_<q>.js -> window.SCOUT_LM['<venue>_<q>']
//   { stands, ground: WebP dataURIs (R = sun shadow, G = sqrt sky AO; stands atlas / planar XY ground),
//     groundExtent, sunW, skyW, uv: { walls|seats|roof|metal|brick|cream: { n, b64 } },
//     props: { name: { n, b64 } }   // per-vertex [shadow, ao] Uint8 from Blender ray casts }
// Stands + ground: material lightMap slot (uv1), used as a MULTIPLY on the lit result so realtime
// sun/hemi and player shadows still work. Crowd: each instance samples the seat lightmap under it
// at load (instance colour). Props (ad boards, sightscreens, scoreboard, hill): baked vertex colours.
// Any mismatch / missing file => that piece keeps the old vertex-AO / unshaded fallback.
import * as THREE from 'three';

const CONTRAST = 3.2; // v22: raised from 1.5 (Nelson could not see the bake); tuned on shots/pitch_v22 before/after
const cache = {};

function loadData(key) {
  const all = (typeof window !== 'undefined' && window.SCOUT_LM) || (window.SCOUT_LM = {});
  if (window.SCOUT_LM_OFF) return Promise.resolve(null);
  if (all[key]) return Promise.resolve(all[key]);
  if (cache[key]) return cache[key];
  return (cache[key] = new Promise(res => { // <script> injection works from file:// (fetch does not)
    const s = document.createElement('script');
    s.src = 'assets/lightmaps/' + key + '.js';
    s.onload = () => res(all[key] || null); s.onerror = () => res(null);
    document.head.appendChild(s);
  }));
}

function b64bytes(b64) {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function decodeUV(b64, n) {
  const q = new Uint16Array(b64bytes(b64).buffer);
  if (q.length !== n * 2) return null;
  const f = new Float32Array(n * 2);
  for (let i = 0; i < f.length; i++) f[i] = q[i] / 65535;
  return f;
}
function loadImg(uri) {
  return new Promise(res => {
    if (!uri) return res(null);
    new THREE.TextureLoader().load(uri, t => {
      t.colorSpace = THREE.NoColorSpace; t.channel = 1; t.flipY = false;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      res(t);
    }, undefined, () => res(null));
  });
}
function pixels(tex) { // CPU copy of a lightmap for per-instance sampling
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  return (u, v) => {
    const x = Math.min(c.width - 1, Math.max(0, Math.round(u * (c.width - 1))));
    const y = Math.min(c.height - 1, Math.max(0, Math.round(v * (c.height - 1)))); // row 0 = v 0 (flipY false)
    const i = (y * c.width + x) * 4; return [d[i] / 255, d[i + 1] / 255];
  };
}
let REF = 1; // open-ground value (field centre) -> 1.0, so only real shadow/occlusion darkens
const factor = (sh, ao2, sunW, skyW) => { // ao stored as sqrt(ao)
  const f = Math.min(1, (sunW * sh + skyW * ao2) / Math.max(1e-3, sunW + skyW) / REF);
  return Math.min(1, Math.max(0.06, Math.pow(f, CONTRAST)));
};

function patchMaterial(mat, tex, sunW, skyW, strength) {
  const ref = REF;
  mat.lightMap = tex; mat.lightMapIntensity = 0; // irradiance add disabled; used as multiply below
  mat.userData.lmPatched = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.lmW = { value: new THREE.Vector3(sunW, skyW, strength) };
    sh.fragmentShader = 'uniform vec3 lmW;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `#ifdef USE_LIGHTMAP
        vec2 lmS = texture2D( lightMap, vLightMapUv ).rg;
        float lmF = min( 1.0, ( lmW.x * lmS.r + lmW.y * lmS.g ) / max( 1e-3, lmW.x + lmW.y ) / ${ref.toFixed(4)} );
        outgoingLight *= mix( 1.0, clamp( pow( lmF, ${CONTRAST.toFixed(2)} ), 0.06, 1.0 ), lmW.z );
      #endif
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'scoutLM' + ref.toFixed(4);
  mat.needsUpdate = true;
}

/** Seat-surface lookup: point -> lightmap uv of the seat triangle directly beneath it. */
function seatLookup(geo) {
  const P = geo.attributes.position.array, U = geo.attributes.uv1.array, n = P.length / 9, CS = 4;
  const grid = new Map(), key = (i, j) => i * 100003 + j;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const x0 = Math.min(P[o], P[o + 3], P[o + 6]), x1 = Math.max(P[o], P[o + 3], P[o + 6]);
    const y0 = Math.min(P[o + 1], P[o + 4], P[o + 7]), y1 = Math.max(P[o + 1], P[o + 4], P[o + 7]);
    for (let i = Math.floor(x0 / CS); i <= Math.floor(x1 / CS); i++)
      for (let j = Math.floor(y0 / CS); j <= Math.floor(y1 / CS); j++) {
        const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t);
      }
  }
  return (x, y, z) => {
    const ts = grid.get(key(Math.floor(x / CS), Math.floor(y / CS))); if (!ts) return null;
    let best = null, bz = -1e9, near = null, nd = 1e9;
    for (const t of ts) {
      const o = t * 9, ax = P[o], ay = P[o + 1], bx = P[o + 3], by = P[o + 4], cx = P[o + 6], cy = P[o + 7];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
      const w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, w2 = 1 - w0 - w1;
      const tz = w0 * P[o + 2] + w1 * P[o + 5] + w2 * P[o + 8];
      const uv = [w0 * U[t * 6] + w1 * U[t * 6 + 2] + w2 * U[t * 6 + 4], w0 * U[t * 6 + 1] + w1 * U[t * 6 + 3] + w2 * U[t * 6 + 5]];
      if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4 && tz <= z + 0.3 && tz > bz) { bz = tz; best = uv; }
      const cd = Math.hypot((ax + bx + cx) / 3 - x, (ay + by + cy) / 3 - y);
      if (cd < nd && P[o + 2] <= z + 0.3) { nd = cd; near = [(U[t * 6] + U[t * 6 + 2] + U[t * 6 + 4]) / 3, (U[t * 6 + 1] + U[t * 6 + 3] + U[t * 6 + 5]) / 3]; }
    }
    return best || near;
  };
}

/** Apply baked lighting to a freshly built venue. Returns stats for QA. */
export async function applyVenueLightmaps(world, vid, qualityName = 'med') {
  const stats = { baked: false, meshes: 0, crowd: 0, props: 0, fallback: [] };
  const D = await loadData(vid + '_' + qualityName);
  if (!D) return stats;
  const [standsTex, groundTex] = await Promise.all([loadImg(D.stands), loadImg(D.ground)]);
  const sunW = D.sunW ?? 0.6, skyW = D.skyW ?? 0.4;
  REF = 1;
  if (groundTex && groundTex.image) { // reference = median-ish of a ring around the square (open grass)
    const gs = pixels(groundTex), E = D.groundExtent; let acc = 0, n = 0;
    for (let a = 0; a < 24; a++) { const r = 30, u = Math.cos(a / 24 * 6.283) * r / (2 * E) + 0.5, v = Math.sin(a / 24 * 6.283) * r / (2 * E) + 0.5;
      const [sh, ao] = gs(u, v); acc += (sunW * sh + skyW * ao) / (sunW + skyW); n++; }
    REF = Math.max(0.5, Math.min(1, acc / n));
  }
  stats.ref = +REF.toFixed(3);
  const cloned = new Map();
  const matFor = (m, tex, strength) => { // per-texture clone so shared mats aren't double-patched
    const k = m.uuid + tex.uuid; if (cloned.has(k)) return cloned.get(k);
    const c = m.clone(); patchMaterial(c, tex, sunW, skyW, strength); cloned.set(k, c); return c;
  };
  let seatsGeo = null; const crowd = [], props = [];
  world.traverse(o => {
    if (o.isInstancedMesh) { crowd.push(o); return; }
    if (!o.isMesh) return;
    if (o.userData.prop) { props.push(o); return; }
    const key = o.userData.bakeKey;
    if (key && standsTex && D.uv && D.uv[key]) {
      const g = o.geometry, n = g.attributes.position.count;
      const uv = D.uv[key].n === n ? decodeUV(D.uv[key].b64, n) : null;
      if (!uv) { stats.fallback.push(key + ':' + n + '!=' + D.uv[key].n); return; }
      g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
      const c = g.attributes.color; if (c) { c.array.fill(1); c.needsUpdate = true; } // bake replaces vertex AO
      o.material = matFor(o.material, standsTex, 1.0); stats.meshes++;
      if (key === 'seats') seatsGeo = g;
    } else if (o.userData.lmGround && groundTex) {
      const g = o.geometry, p = g.attributes.position, E = D.groundExtent;
      const uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        uv[i * 2] = v.x / (2 * E) + 0.5; uv[i * 2 + 1] = v.y / (2 * E) + 0.5;
      }
      g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
      o.material = matFor(o.material, groundTex, 1.0); stats.meshes++;
    }
  });

  // Crowd: sample the seat lightmap under each instance (once, at load)
  if (seatsGeo && standsTex && standsTex.image) {
    const sample = pixels(standsTex), look = seatLookup(seatsGeo);
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), col = new THREE.Color();
    for (const mesh of crowd) {
      mesh.updateWorldMatrix(true, false);
      const had = !!mesh.instanceColor;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4); p.setFromMatrixPosition(m4).applyMatrix4(mesh.matrixWorld);
        const uv = look(p.x, p.y, p.z); if (!uv) continue;
        const [sh, ao] = sample(uv[0], uv[1]);
        const f = factor(sh, ao, sunW, skyW);
        if (had) mesh.getColorAt(i, col); else col.setRGB(1, 1, 1);
        mesh.setColorAt(i, col.multiplyScalar(f)); stats.crowd++;
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (!had) mesh.material.needsUpdate = true; // recompile with USE_INSTANCING_COLOR
    }
  }

  // Props: baked per-vertex shadow/AO -> vertex colours
  for (const o of props) {
    const P = D.props && D.props[o.userData.prop], n = o.geometry.attributes.position.count;
    if (!P || P.n !== n) { stats.fallback.push(o.userData.prop); continue; }
    const q = b64bytes(P.b64), c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const f = factor(q[i * 2] / 255, q[i * 2 + 1] / 255, sunW, skyW); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = f; }
    const g = o.geometry.clone(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.geometry = g;
    const k = 'vc' + o.material.uuid;
    if (!cloned.has(k)) { const m = o.material.clone(); m.vertexColors = true; cloned.set(k, m); }
    o.material = cloned.get(k); stats.props++;
  }
  stats.baked = stats.meshes > 0;
  stats.texBytes = Math.round(((D.stands?.length || 0) + (D.ground?.length || 0)) * 0.75);
  return stats;
}
