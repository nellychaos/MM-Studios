// Scout Sixes: the look layer of the quality pass (2026-11-19, after Scout Swing's). Presentation only: it reads the sim state and the
// camera and never writes to the sim, so the ranked replays stay as they are. It never calls Math.random (tools/regress/clock.mjs seeds
// Math.random per caller; a hash keeps every effect the same from run to run).
//  - LOOK_Q: every effect of this layer and its size per tier, in one place (Settings > Stadium detail: Low is the phone tier, Medium is
//    the device's own, High the full one). ?look=off turns the whole layer off (the before shots).
//  - the ball trail: a ribbon that faces the camera, as wide as the drawn ball at its head and thin at its tail (it was a 1 px line that
//    a phone screen lost), and longer after the bat, so the shot's arc reads.
//  - dust at the bounce: a puff in the pitch's own colour where the ball pitches (bigger for a hard length ball), a spray of grass where a
//    hit ball lands in the outfield. One draw call, and none while no puff is in the air.
import * as THREE from 'three';

export const LOOK_Q = {
  phone: { trail: 16, trailHit: 30, trailA: 0.5, puffs: 40, puffN: 8, grassN: 5 },
  med:   { trail: 22, trailHit: 44, trailA: 0.55, puffs: 64, puffN: 12, grassN: 7 },
  high:  { trail: 26, trailHit: 56, trailA: 0.55, puffs: 96, puffN: 16, grassN: 9 }
};
const OFF = typeof location !== 'undefined' && /[?&]look=off\b/.test(location.search);
export function lookTier(quality, phone) { return quality === 'low' || (quality !== 'high' && phone) ? 'phone' : quality === 'high' ? 'high' : 'med'; }
export const lookOff = () => OFF;

// the pitch's dust and the outfield's grass for each ground (the court colours of smash/venue3d.js, a touch paler: dust in the air)
const DUST = { kolkata: '#d8c39a', nw8: '#c8bd93', nets: '#d3c196', mcg: '#ddcba2', village: '#cfbd8d', bridgetown: '#e6d6ab', wellington: '#d2c79a', capetown: '#d6c091', dharamsala: '#dbc797' };
const GRASS = { kolkata: '#4f8a43', nw8: '#5d9a4b', nets: '#64a24f', mcg: '#64a24f', village: '#6dad52', bridgetown: '#62ad4c', wellington: '#5fa04f', capetown: '#60a24d', dharamsala: '#63ac52' };
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- the ball trail
export function createTrail(scene, maxN) {
  const N = maxN, pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 4), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  mat.forceSinglePass = true; // a transparent double-sided mesh is two draw calls in three.js otherwise (the phone budget is 40)
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'ballTrail'; scene.add(mesh);
  const pts = []; for (let i = 0; i < N; i++) pts.push(new THREE.Vector3());
  let n = 0; const d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  return {
    mesh,
    clear() { n = 0; geo.setDrawRange(0, 0); },
    // p: the ball (scene frame); cap: the most points kept (the flight's trail is shorter than the shot's)
    push(p, cap) { cap = Math.min(N, cap); if (n === cap) { for (let i = 1; i < n; i++) pts[i - 1].copy(pts[i]); n--; } while (n > cap) { for (let i = 1; i < n; i++) pts[i - 1].copy(pts[i]); n--; } pts[n++].copy(p); },
    // camera: the game camera; r: the drawn ball's radius (m); hex: the trail colour; a: its opacity at the ball
    update(camera, r, hex, a) {
      if (n < 2) { geo.setDrawRange(0, 0); return; }
      c.set(hex);
      for (let i = 0; i < n; i++) {
        const p = pts[i], pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n - 1, i + 1)];
        d.subVectors(pb, pa); v.subVectors(camera.position, p); s.crossVectors(d, v); const l = s.length();
        if (l < 1e-6) s.set(0, 0, 0); else s.multiplyScalar(1 / l);
        const t = i / (n - 1), w = r * (0.12 + 0.88 * t), al = a * Math.pow(t, 1.6);
        pos[i * 6] = p.x + s.x * w; pos[i * 6 + 1] = p.y + s.y * w; pos[i * 6 + 2] = p.z + s.z * w;
        pos[i * 6 + 3] = p.x - s.x * w; pos[i * 6 + 4] = p.y - s.y * w; pos[i * 6 + 5] = p.z - s.z * w;
        for (const k of [0, 4]) { col[i * 8 + k] = c.r; col[i * 8 + k + 1] = c.g; col[i * 8 + k + 2] = c.b; col[i * 8 + k + 3] = al; }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.setDrawRange(0, (n - 1) * 6);
    }
  };
}

// ---------------------------------------------------------------- dust and grass at the bounce
export function createPuffs(scene, maxN) {
  const N = maxN, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), t0 = new Float32Array(N).fill(-99), life = new Float32Array(N).fill(1), sz = new Float32Array(N), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  geo.setAttribute('aT0', new THREE.BufferAttribute(t0, 1)); geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geo.setAttribute('aSz', new THREE.BufferAttribute(sz, 1)); geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const U = { uTime: { value: 0 }, uScale: { value: 400 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aVel, aCol; attribute float aT0, aLife, aSz; uniform float uTime, uScale; varying vec3 vC; varying float vA;
      void main() { float age = uTime - aT0, k = age / aLife; vC = aCol;
        if (age < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
        float dr = (1.0 - exp(-3.5 * age)) / 3.5;                      // the air slows the dust quickly
        vec3 p = position + aVel * dr; p.z = max(0.0, p.z - 0.6 * age * age * step(aSz, 0.12) * 9.0);   // grass falls back, dust hangs
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = aSz * (0.55 + 1.6 * sqrt(k)) * uScale / max(0.5, -mv.z);
        vA = (1.0 - k) * (1.0 - k) * smoothstep(0.0, 0.06, age); }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
        gl_FragColor = vec4(vC * (0.92 + 0.12 * q.y), vA * pow(1.0 - r2, 1.5) * 0.75);
        #include <colorspace_fragment>
      }` });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 2; pts.visible = false; pts.name = 'bouncePuffs'; scene.add(pts);
  let next = 0, seq = 0, until = -1; const c = new THREE.Color();
  return {
    points: pts,
    // at: the bounce (scene frame, z up); kind 'dust' or 'grass'; k: 0..1 how hard it hit; n: how many specks; hex: the colour
    burst(now, at, kind, k, n, hex) {
      c.set(hex);
      for (let j = 0; j < n; j++) { const i = next; next = (next + 1) % N; seq++;
        const a = hash(seq) * 6.2832, sp = kind === 'dust' ? 0.5 + hash(seq + 7) * 1.1 : 0.9 + hash(seq + 7) * 1.4, up = kind === 'dust' ? 0.25 + hash(seq + 3) * 0.55 : 1.2 + hash(seq + 3) * 1.4;
        pos[i * 3] = at.x + Math.cos(a) * 0.05; pos[i * 3 + 1] = at.y + Math.sin(a) * 0.05; pos[i * 3 + 2] = 0.04;
        vel[i * 3] = Math.cos(a) * sp * (0.6 + k); vel[i * 3 + 1] = Math.sin(a) * sp * (0.6 + k); vel[i * 3 + 2] = up * (0.5 + k);
        t0[i] = now; life[i] = kind === 'dust' ? 0.7 + hash(seq + 11) * 0.6 : 0.45 + hash(seq + 11) * 0.25;
        sz[i] = kind === 'dust' ? 0.16 + hash(seq + 13) * 0.14 + 0.08 * k : 0.05 + hash(seq + 13) * 0.03;
        const sh = 0.9 + hash(seq + 17) * 0.18; col[i * 3] = c.r * sh; col[i * 3 + 1] = c.g * sh; col[i * 3 + 2] = c.b * sh;
        until = Math.max(until, now + life[i]); }
      for (const a of ['position', 'aVel', 'aT0', 'aLife', 'aSz', 'aCol']) geo.attributes[a].needsUpdate = true;
    },
    update(now, viewH, camera) { U.uTime.value = now; U.uScale.value = viewH * camera.projectionMatrix.elements[5] * 0.5; pts.visible = now < until; },
    clear() { until = -1; pts.visible = false; }
  };
}

// ---------------------------------------------------------------- the per-frame driver (app3d.js calls it once a frame)
// st: { S (sim state), ballPos (scene frame), ballR (drawn radius), show (ball drawn), live, camera, viewH, ground (venue3d key), white }
export function createLook(scene, tierOf) {
  const maxQ = LOOK_Q.high, trail = createTrail(scene, maxQ.trailHit), puffs = createPuffs(scene, maxQ.puffs);
  let lastS = null, pvz = 0, pb = false, hitT = 0; const at = new THREE.Vector3();
  return {
    trail, puffs,
    frame(st) {
      const Q = LOOK_Q[tierOf()] || LOOK_Q.med, now = performance.now() / 1000, S = st.S;
      if (OFF) { trail.mesh.visible = false; puffs.points.visible = false; return; }
      if (S !== lastS) { lastS = S; trail.clear(); pvz = S && S.ball ? S.ball.vz : 0; pb = !!(S && S.ball && S.ball.bounced); hitT = 0; }
      const fly = st.show && st.live && S && (S.phase === 'flight' || S.phase === 'hit');
      trail.mesh.visible = !!fly;
      if (fly) { if (S.hit && !hitT) hitT = now; trail.push(st.ballPos, S.hit ? Q.trailHit : Q.trail);
        trail.update(st.camera, st.ballR, st.white ? '#f4f7ff' : '#fff0d2', Q.trailA * (S.hit ? Math.max(0.55, 1 - (now - hitT) * 0.12) : 1)); }
      else trail.clear();
      // a bounce: the ball was falling and now rises (or the sim's bounced flag turns on), at the ground
      if (st.live && S && S.ball) { const B = S.ball, landed = (pvz < -0.4 && B.vz >= 0 && B.z < 0.12) || (B.bounced && !pb && B.z < 0.12);
        if (landed && st.show) { const onStrip = Math.abs(B.x) < 1.6 && Math.abs(B.y) < 11.2, k = Math.min(1, Math.abs(pvz) / 9);
          at.set(st.ballPos.x, st.ballPos.y, 0);
          if (onStrip) puffs.burst(now, at, 'dust', k, Q.puffN, DUST[st.ground] || DUST.mcg);
          else { puffs.burst(now, at, 'grass', k, Q.grassN, GRASS[st.ground] || GRASS.mcg); puffs.burst(now, at, 'dust', k * 0.4, Math.max(2, Q.grassN >> 1), DUST[st.ground] || DUST.mcg); } }
        pvz = B.vz; pb = !!B.bounced; }
      puffs.update(now, st.viewH, st.camera);
    }
  };
}
