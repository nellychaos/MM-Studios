// v16 striker's stumps + bails with lightweight rigid-body physics for the BOWLED moment. Presentation only: reads the
// finished sim state (S.result.impact) and never writes to the sim, so determinism and the fingerprint are untouched.
// Cost: 5 bodies, ~40 flops each per sub-step, no allocations in the loop -> fine for 60 fps Android.
export function createStumps(THREE, scene, C0, t3, toon) {
  const V3 = THREE.Vector3, Q = THREE.Quaternion;
  const L = C0.stumpH, R = 0.018, hw = C0.stumpHalfW - R, g = 9.81, mat = toon(0xf4ecd2), bailMat = toon(0xe9dcb8);
  const stGeo = new THREE.CylinderGeometry(R, R * 0.9, L, 8); stGeo.rotateX(Math.PI / 2); // axis = local z
  const bailGeo = new THREE.CylinderGeometry(0.008, 0.008, hw + 0.01, 6); bailGeo.rotateZ(Math.PI / 2); // axis = local x
  const bodies = [];
  // phones: the three stumps and the two bails as two instanced meshes (5 draw calls -> 2, the budget); each body keeps a plain Object3D for its pose
  const inst = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? { stump: new THREE.InstancedMesh(stGeo, mat, 3), bail: new THREE.InstancedMesh(bailGeo, bailMat, 2), n: { stump: 0, bail: 0 } } : null;
  if (inst) for (const k of ['stump', 'bail']) { inst[k].frustumCulled = false; inst[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(inst[k]); }
  // the kit look (art/kit/KIT.md): a thin dark hull outline on every stump and bail (SIXES-SPEC layer L0)
  const line = new THREE.MeshBasicMaterial({ color: 0x5a4a32, side: THREE.BackSide }); line.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.0022;'); };
  const mk = (geo, m, len, axis, kind) => { const mesh = inst ? new THREE.Object3D() : new THREE.Mesh(geo, kind === 'bail' ? bailMat : mat); mesh.castShadow = true; if (!inst) { mesh.add(new THREE.Mesh(geo, line)); scene.add(mesh); } /* phones: instanced, no outline (draw calls) */
    const b = { mesh, slot: inst ? inst.n[kind]++ : -1, m, len, axis, kind, p: new V3(), v: new V3(), w: new V3(), q: new Q(), I: m * len * len / 12, rest: { p: new V3(), q: new Q() }, free: false, wake: 0 }; bodies.push(b); return b; };
  const sy = C0.stumpsY; const rest = t3(0, sy, 0);
  const st = [-1, 0, 1].map(i => { const b = mk(stGeo, 0.65, L, new V3(0, 0, 1), 'stump'); b.rest.p.set(rest.x + i * hw, rest.y, L / 2 - 0.0); return b; });
  const bl = [-0.5, 0.5].map(i => { const b = mk(bailGeo, 0.012, hw + 0.01, new V3(1, 0, 0), 'bail'); b.rest.p.set(rest.x + i * hw, rest.y, L + 0.012); return b; });
  function reset() { ext = null; for (const b of bodies) { b.p.copy(b.rest.p); b.q.identity(); b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.free = false; b.wake = 0; b.lean = null; sync(b); } fx = null; }
  function sync(b) { b.mesh.position.copy(b.p); b.mesh.quaternion.copy(b.q); if (inst) { b.mesh.updateMatrix(); inst[b.kind].setMatrixAt(b.slot, b.mesh.matrix); inst[b.kind].instanceMatrix.needsUpdate = true; } }
  const h = (a, k) => { let x = Math.imul((a >>> 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(k + 7, 0xC2B2AE35); x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  const tmp = new V3(), tmp2 = new V3(), ax = new V3(), dq = new Q();
  function impulse(b, J, at) { b.free = true; b.v.addScaledVector(J, 1 / b.m); tmp.subVectors(at, b.p).cross(J); b.w.addScaledVector(tmp, 1 / b.I); }
  // a stump knocked back but still in the ground (Nelson 2026-10-23: skittle realistically): it turns about its base to its lean, a little
  // overshoot then settled; its base stays where it is planted
  function leanStep(b, dt) { const Ln = b.lean; Ln.t += dt; const u = Math.min(1, Ln.t / 0.16), ov = Ln.t < 0.16 ? 0 : 0.12 * Math.exp(-(Ln.t - 0.16) * 9) * Math.sin((Ln.t - 0.16) * 30);
    const a = Ln.target * (u * u * (3 - 2 * u)) * (1 + ov); dq.setFromAxisAngle(Ln.axis, a); b.q.copy(dq); b.p.copy(b.rest.p).sub(Ln.base).applyQuaternion(dq).add(Ln.base); }
  function step(b, dt) {
    if (b.lean && !b.free) return leanStep(b, dt);
    if (!b.free) return;
    b.v.z -= g * dt; b.p.addScaledVector(b.v, dt);
    const wl = b.w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(tmp.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(dq).normalize(); }
    // ground contact at both ends of the long axis
    ax.copy(b.axis).applyQuaternion(b.q);
    for (const s of [-0.5, 0.5]) { tmp2.copy(b.p).addScaledVector(ax, s * b.len); const r = b.kind === 'bail' ? 0.008 : R;
      if (tmp2.z < r) { b.p.z += r - tmp2.z; const rc = tmp2.sub(b.p); const vc = tmp.copy(b.w).cross(rc).add(b.v);
        if (vc.z < 0) { const n = new V3(0, 0, 1), rn = rc.clone().cross(n), j = -(1.28) * vc.z / (1 / b.m + rn.lengthSq() / b.I); impulse(b, n.multiplyScalar(j), tmp2.copy(rc).add(b.p)); }
        b.v.x *= 0.9; b.v.y *= 0.9; b.w.multiplyScalar(0.94); } }
    if (b.p.z < 0.05 && b.v.lengthSq() < 0.02 && b.w.lengthSq() < 0.2) { b.v.set(0, 0, 0); b.w.multiplyScalar(0.5); }
  }
  let fx = null, lastS = null, ext = null; // ext: a direct hit from a throw (a run-out at this end), set by the field (fielders.js knock)
  // hit-stop curve on real time since impact: brief slow, near-freeze (the "pause"), then ramp back to full speed
  function curve(r) { if (r < 0.08) return 0.3; if (r < 0.6) return 0.03; const k = Math.min(1, (r - 0.6) / 0.75); return 0.03 + 0.97 * k * k * (3 - 2 * k); }
  reset();
  return {
    reset, bodies, get fx() { return fx; },
    knock(S, impact) { if (S === lastS && !fx) ext = { S, impact }; }, // a throw's direct hit (no slow motion; the field draws its ball)
    update(S, C, dt, live) {
      if (S !== lastS) { lastS = S; reset(); }
      const out = { ts: 1, ball: null }, bowled = !!(S && S.result && /^BOWLED/.test(S.result.how) && S.result.impact), /* played on too: the ball was left frozen at the bat */ hitI = bowled ? S.result.impact : ext && ext.S === S ? ext.impact : null;
      if (!live || !S || !hitI) return out;
      if (!fx) { const I = hitI, seed = S.seed, vin = new V3(I.vx, -I.vy, I.vz), sp = vin.length(), dir = vin.clone().normalize();
        const hitX = t3(I.x, sy, 0).x, z = Math.min(L - 0.02, Math.max(0.05, I.z)), reach = R + 0.036 + 0.006; // the ball (radius 0.036) meets a stump within reach of its axis
        // each stump the ball meets takes a share of its momentum (a ball between two stumps meets both); the share's speed decides:
        // over RIP m/s the stump is torn out and cartwheels (the higher the hit, the more spin); under it, knocked back to a lean in the ground
        let shares = st.map(b => Math.max(0, 1 - Math.abs(b.p.x - hitX) / reach)); const tot = shares.reduce((a, c) => a + c, 0);
        let k = 0; st.forEach((b, i) => { if (Math.abs(b.p.x - hitX) < Math.abs(st[k].p.x - hitX)) k = i; }); if (!tot) shares = st.map((b, i) => (i === k ? 1 : 0)); else shares = shares.map(c => c / tot);
        const RIP = 22, side = new V3(dir.y, -dir.x, 0).normalize(); // the lean turns about the horizontal axis across the ball's path
        st.forEach((b, i) => { const sh = shares[i]; if (sh < 0.05) return; const vs = sp * sh, hz = (z - L / 2) / (L / 2); // hz: -1 at the base, +1 at the top
          if (vs > RIP) { const J = dir.clone().multiplyScalar(0.16 * vs * 1.15); J.z += 0.25 + 0.5 * h(seed, 1 + i) + 0.04 * vs; impulse(b, J, new V3(hitX, b.p.y, z));
            b.w.addScaledVector(side, -(8 + 10 * Math.max(0, hz)) * (0.7 + 0.6 * h(seed, 5 + i))); } // the cartwheel: end over end, away from the bowler
          else { const target = -Math.min(0.7, Math.max(0.14, 0.7 * vs / RIP * (0.6 + 0.4 * Math.max(0, hz + 0.6)))); b.lean = { axis: side.clone(), target, t: 0, base: new V3(b.rest.p.x, b.rest.p.y, -0.2) }; } }); // 8-40 degrees, base 0.2 m down
        fx = { t: 0, real: 0, k, seed, shares, ball: { p: t3(I.x, I.y, I.z), v: vin.clone().multiplyScalar(-0.12).add(new V3((h(seed, 2) - 0.5) * 3, -sp * 0.05, 1.2)) }, pend: [] };
        bl.forEach((b, i) => { const u = h(seed, 20 + i), w = h(seed, 30 + i); b.free = true; b.v.copy(dir).multiplyScalar(2.2 + 2.5 * u); b.v.z = 3.4 + 2.2 * w; b.v.x += (i ? 1 : -1) * (0.6 + u); b.w.set((w - 0.5) * 40, (u - 0.5) * 30, 25 + 25 * w); });
      }
      fx.throw = !bowled; fx.real += dt; const ts = fx.throw ? 1 : curve(fx.real); out.ts = ts; const sdt = dt * ts;
      for (let i = fx.pend.length - 1; i >= 0; i--) { const P = fx.pend[i]; if (fx.t >= P.t) { impulse(P.b, P.J, new V3(P.b.p.x - 0.01, P.b.p.y, P.z)); fx.pend.splice(i, 1); } }
      const n = Math.max(1, Math.ceil(sdt / 0.004)); for (let s = 0; s < n; s++) for (const b of bodies) step(b, sdt / n);
      fx.t += sdt; const B = fx.ball; B.v.z -= g * sdt; B.p.addScaledVector(B.v, sdt); if (B.p.z < 0.036) { B.p.z = 0.036; B.v.z = Math.abs(B.v.z) * 0.4; B.v.x *= 0.8; B.v.y *= 0.8; }
      for (const b of bodies) sync(b);
      if (!fx.throw) out.ball = [B.p.x, -B.p.y, B.p.z]; return out;
    }
  };
}
