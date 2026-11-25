// Scout Kick: the look on top of the view (game.js). Nothing here reads into a result or changes the sim; it only draws.
// The ball (a stitched 32 panel ball drawn in code, spin from its own motion, a contact shadow for its height, a trail on a hard strike,
// never smaller than a few pixels), where a pass is going, the kicker's wind up and strike, grass detail up close and a lighter mist.
// game.js calls initGfx once with its scene and a getter for its state, then frame(dt, now) just before each render.
export function initGfx(o) {
  const { THREE, scene, cam, R3, ball, SIM } = o, st = o.st, R = SIM.R, lite = !!o.lite;
  const v3 = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3();

  // ---- the ball: a truncated icosahedron (12 dark pentagons, 20 white hexagons) worked out per texel in 3D, so the sphere's UVs
  // do not stretch it; seams are the borders between panels, the panels pillow a little toward the seams ----
  function ballMaps(W) {
    const H = W / 2, P = (1 + Math.sqrt(5)) / 2, F = [];
    const add = (x, y, z, pent) => { const l = Math.hypot(x, y, z); F.push([x / l, y / l, z / l, pent]); };
    for (const a of [-1, 1]) for (const b of [-1, 1]) { add(0, a, b * P, 1); add(a, b * P, 0, 1); add(b * P, 0, a, 1); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) add(a, b, c, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { add(a / P, 0, b * P, 0); add(b * P, a / P, 0, 0); add(0, b * P, a / P, 0); /* the icosahedron's face centres (its dual) */ }
    const DP = 1 / 2.32744, DH = 1 / 2.26728; /* face plane distances of the solid (edge 1): the ray from the centre meets the face with the largest n.d / dist */
    const c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = b.width = W; c.height = b.height = H;
    const g = c.getContext('2d'), gb = b.getContext('2d'), img = g.createImageData(W, H), bim = gb.createImageData(W, H), d = img.data, e = bim.data;
    for (let j = 0; j < H; j++) { const th = (j + .5) / H * Math.PI, sy = Math.cos(th), sr = Math.sin(th);
      for (let i = 0; i < W; i++) { const ph = (i + .5) / W * Math.PI * 2, x = -Math.cos(ph) * sr, z = Math.sin(ph) * sr;
        let s1 = -9, s2 = -9, p1 = 0; for (let k = 0; k < 32; k++) { const f = F[k], s = (f[0] * x + f[1] * sy + f[2] * z) * (f[3] ? DP : DH); if (s > s1) { s2 = s1; s1 = s; p1 = f[3]; } else if (s > s2) s2 = s; }
        const m = (s1 - s2) * 2.3, seam = Math.min(1, Math.max(0, (m - .006) / .007)), pil = Math.min(1, m / .09), n = (j * W + i) * 4;
        const base = p1 ? [32, 33, 38] : [246, 245, 240], sh = .82 + .18 * pil, sc = [70, 68, 64];
        for (let k = 0; k < 3; k++) d[n + k] = sc[k] + (base[k] * sh - sc[k]) * seam;
        d[n + 3] = 255; const bv = Math.round(255 * (seam * (.55 + .45 * Math.sqrt(pil)))); e[n] = e[n + 1] = e[n + 2] = bv; e[n + 3] = 255; } }
    g.putImageData(img, 0, 0); gb.putImageData(bim, 0, 0);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const bump = new THREE.CanvasTexture(b); return { map, bump };
  }
  { const M = ballMaps(lite ? 512 : Math.min(innerWidth, innerHeight) < 600 ? 768 : 1024), old = ball.material; ball.material = new THREE.MeshStandardMaterial({ map: M.map, bumpMap: M.bump, bumpScale: .35, roughness: .42, metalness: 0, emissive: '#ffffff', emissiveIntensity: .05, emissiveMap: M.map });
    if (old) { if (old.map) old.map.dispose(); old.dispose(); } ball.castShadow = true; }
  /* a contact shadow straight under the ball: dark and tight on the grass, wider and fainter as it rises, so height reads from any angle */
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64; { const g = blobC.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(.45, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false, opacity: .6 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; scene.add(blob);
  /* the trail on a hard strike: a ribbon facing the camera along the last few drawn positions, tapered and fading */
  const TN = 26, tPos = new Float32Array(TN * 2 * 3), tCol = new Float32Array(TN * 2 * 4), tIdx = [];
  for (let i = 0; i < TN - 1; i++) tIdx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const tGeo = new THREE.BufferGeometry(); tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 4)); tGeo.setIndex(tIdx);
  const trail = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); trail.frustumCulled = false; trail.renderOrder = 3; scene.add(trail);
  const hist = []; let heat = 0;
  /* where the pass is going: a soft ring on the grass at the landing spot or the man it is for, closing as the ball arrives */
  const tgtRing = new THREE.Mesh(new THREE.RingGeometry(.62, .78, 40), new THREE.MeshBasicMaterial({ color: '#F4EEE6', transparent: true, opacity: 0, depthWrite: false }));
  tgtRing.rotation.x = -Math.PI / 2; tgtRing.position.y = .02; tgtRing.renderOrder = 2; scene.add(tgtRing);

  // ---- grass detail: a fine tiled noise on top of the pitch canvas, so the turf up close is grass and not a smear; fades with distance ----
  if (o.pitch && !lite) { const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n * n; i++) { const v = 118 + rnd() * 30 + (i % n % 3 === 0 ? 10 : 0) * rnd(); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    const m = o.pitch.material; m.onBeforeCompile = sh => { sh.uniforms.uDet = { value: t };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDet; varying vec3 vWp;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float dv = texture2D(uDet, vWp.xz * 1.6).r * .6 + texture2D(uDet, vWp.xz * .37).r * .4; float fd = 1. - smoothstep(18., 60., length(vWp - cameraPosition)); diffuseColor.rgb *= mix(1., .55 + dv * 1.0, fd * .55); }'); };
    m.customProgramCacheKey = () => 'kick-grass'; m.needsUpdate = true; }
  /* the ground mist read as smudges from the high views: lighter, and gone from the tactical overhead (frame() fades it by camera height) */
  const mists = []; scene.traverse(x => { if (x.material && x.material.uniforms && x.material.uniforms.uA && !mists.includes(x.material)) mists.push(x.material); });
  const fog0 = scene.fog ? [scene.fog.near, scene.fog.far] : null;
  // ---- the team marker under each man: a crisp ring and a light fill in the team colour (the flat .4 disc read brown on the grass);
  // it grows on the wide views so the shape reads from overhead ----
  const mkC = document.createElement('canvas'); mkC.width = mkC.height = 128; { const g = mkC.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); }
  const mkT = new THREE.CanvasTexture(mkC), mkG = new THREE.PlaneGeometry(1.3, 1.3), marks = [];
  function markers(ST) { if (marks.length) return; for (const [arr, col] of [[ST.att, '#FF7A3D'], [ST.def, '#2B3542'], [[ST.keeper], '#2B3542']]) for (const P of arr || []) { if (!P || !P.root) continue;
      const d = P.root.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry'); if (!d) continue;
      d.geometry = mkG; d.material = new THREE.MeshBasicMaterial({ map: mkT, color: col, transparent: true, opacity: .95, depthWrite: false }); d.renderOrder = 1; marks.push(d); } }

  // ---- the stand: rows of people drawn in code instead of a flat grey block ----
  scene.traverse(x => { if (!x.isMesh || !x.geometry || x.geometry.type !== 'BoxGeometry') return; const pr = x.geometry.parameters; if (!(pr.width > 100 && pr.height > 5)) return;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#2a2622'; g.fillRect(0, 0, 1024, 256); const pal = ['#E8622C', '#F4EEE6', '#3E7CB1', '#d9cfc4', '#4a5866', '#c94f2a', '#8a8378', '#1d1a17', '#e0b04a'];
    for (let r = 0; r < 16; r++) { const y = 10 + r * 15.5; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y + 9, 1024, 3);
      for (let i = 0; i < 150; i++) { if (rnd() < .12) continue; const xx = i * 6.83 + rnd() * 3; g.fillStyle = pal[(rnd() * pal.length) | 0]; g.fillRect(xx, y + 3, 5, 6); g.fillStyle = rnd() < .5 ? '#c9a27e' : '#8d6748'; g.fillRect(xx + 1, y, 3, 3); } }
    g.fillStyle = 'rgba(30,27,24,.45)'; g.fillRect(0, 0, 1024, 256); /* a crowd in the shade of the roof, quieter than the play */
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); t.anisotropy = 4;
    x.material = new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); });
  /* time stopped: a soft dark edge on the screen while he decides, so the freeze reads without words */
  const vig = document.createElement('div'); vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(ellipse at 50% 48%,rgba(10,8,5,0) 58%,rgba(10,8,5,.38) 100%)';
  /* a dark wash under the top line so the score and the situation read over the stand and the sky */
  const scrim = document.createElement('div'); scrim.style.cssText = 'position:fixed;left:0;right:0;top:0;height:calc(118px + env(safe-area-inset-top));pointer-events:none;background:linear-gradient(rgba(10,8,5,.62),rgba(10,8,5,.28) 55%,rgba(10,8,5,0))';
  const stage = document.getElementById('stage'); if (stage && stage.parentNode) { stage.parentNode.insertBefore(vig, stage.nextSibling); stage.parentNode.insertBefore(scrim, vig.nextSibling); }
  // ---- the kicker: the leg drawn back while the plan waits for Go, then through the ball at the strike (on the drawn skeleton, after the clip) ----
  const KICK = { at: -1, who: -1, n: 0 }, e1 = new THREE.Euler();
  /* an offset on top of the clip; when no clip wrote the bone since last frame, the last offset is taken off first, so nothing builds up */
  const bend = (b, x, y = 0, z = 0) => { if (!b) return; const u = b.userData; if (u.gq && b.quaternion.equals(u.gq)) b.quaternion.copy(u.base); (u.base = u.base || new THREE.Quaternion()).copy(b.quaternion);
    e1.set(x, y, z); q.setFromEuler(e1); b.quaternion.multiply(q); (u.gq = u.gq || new THREE.Quaternion()).copy(b.quaternion); };
  const tilt = (body, x) => { const u = body.userData; if (u.gx != null && body.rotation.x === u.gx) body.rotation.x = u.bx; u.bx = body.rotation.x; body.rotation.x = Math.max(-.5, Math.min(.6, u.bx + x)); u.gx = body.rotation.x; };
  /* Scout's legs are short and sit inside the body, so the kick reads from the whole body: back is the leg drawn back, the body
     leaning back and turned away from the line, the arms out; through is the swing, the body over the ball and turned through it, a small lift */
  function legPose(P, back, through, yaw) { const F = P && P.full; if (!P) return; if (yaw != null) { let dd = yaw - P.root.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); const mx = Math.min(.3, 6 * Math.max(dtNow, .001)); P.root.rotation.y += Math.max(-mx, Math.min(mx, dd)); } /* squares up at a body's turn rate, never a flip */
    const body = F ? F.root : P.px; if (body) { body.rotation.order = 'YXZ'; body.rotation.y = -.3 * back + .25 * through; tilt(body, -.08 * back + .2 * through); body.position.y = .07 * through; }
    if (!F || !F.B) return; const B = F.B, w = back, f = through;
    bend(B.thighR, -1.3 * w + 1.5 * f); bend(B.shinR, 1.1 * w + .1 * f); bend(B.thighL, .15 * w - .15 * f);
    bend(B.upperArmL, 0, 0, -.9 * (w + f)); bend(B.upperArmR, 0, 0, .7 * (w + f)); bend(B.spine, -.1 * w + .15 * f); }
  function legRest(P) { const F = P && P.full, body = F ? F.root : P && P.px; if (body) { body.rotation.y = 0; body.position.y = 0; } }

  let dtNow = 0; const KDV = { t0: null, at: -1 }, SQ = new Map(); let recvN = 0, lastKind = null;
  let lastBall = null, spinW = new THREE.Vector3(), logN = 0, mid = null;
  function frame(dt, now) {
    dtNow = dt; const ST = st(); if (!ST) return; const W = ST.W, v2 = !!(W && window.KickMove && window.KickMove.on());
    if (ST.mid !== mid) { mid = ST.mid; logN = W && W.log ? W.log.length : 0; hist.length = 0; heat = 0; lastBall = null; KICK.at = -1; KICK.yaw = null; recvN = logN; lastKind = null; SQ.clear(); }
    // the ball's size on screen: real size up close, never under ~2.6 px across the radius far away (a mobile screen at the wide views)
    const bp = ball.position, dist = cam.position.distanceTo(bp), pxR = R * (R3.domElement.clientHeight / 2) / Math.tan(cam.fov * Math.PI / 360) / Math.max(1, dist);
    const sc = Math.min(2.4, Math.max(1, 2.6 / pxR)); ball.scale.setScalar(sc); const y = Math.max(bp.y, R * sc); const h = Math.max(0, bp.y - R); bp.y = y;
    // spin from the drawn motion: rolling on the grass, the take off spin kept (and slowly lost) in the air; capped so it reads, not strobes
    if (v2 && dt > 0) { if (lastBall) { const dx = bp.x - lastBall[0], dz = bp.z - lastBall[2], dd = Math.hypot(dx, dz);
        if (dd < 4) { if (h < .05 && dd > 1e-5) { ax.set(dz, 0, -dx).normalize(); const wv = Math.min(dd / R / dt, 24); spinW.copy(ax).multiplyScalar(wv); }
          else spinW.multiplyScalar(Math.exp(-dt * .4));
          const wl = spinW.length(); if (wl > 1e-3) { q.setFromAxisAngle(v3.copy(spinW).divideScalar(wl), wl * dt); ball.quaternion.premultiply(q); } } }
      lastBall = [bp.x, bp.y, bp.z]; }
    blob.visible = ball.visible !== false; blob.position.set(bp.x, .013, bp.z); { const s = R * sc * 2.6 * (1 + h * .35); blob.scale.set(s, s, 1); blob.material.opacity = .62 / (1 + h * .9); }
    // the wide views: fog and mist scale with how far the camera is, the team markers grow so the shape reads
    { const tgt = o.look ? o.look() : null, cd = tgt ? cam.position.distanceTo(tgt) : cam.position.y * 1.3, hi = Math.max(0, Math.min(1, (cam.position.y - 25) / 50));
      if (fog0) { scene.fog.near = Math.max(fog0[0], cd * 1.1); scene.fog.far = Math.max(fog0[1], cd * 3.2); }
      for (const m of mists) m.uniforms.uA.value = .045 * (1 - hi);
      markers(ST); const k = (R3.domElement.clientHeight / 2) / Math.tan(cam.fov * Math.PI / 360);
      for (const d of marks) { const p = d.parent; if (!p || !p.visible) continue; const dm = cam.position.distanceTo(p.position), px = .65 * k / Math.max(1, dm); d.scale.setScalar(Math.min(2.4, Math.max(1, 6 / px))); } }
    { scrim.style.display = document.querySelector('.card.on') ? 'none' : ''; const fz = (ST.phase === 'live' || ST.phase === 'plan' || ST.phase === 'draw') && ST.frozen && ST.waitTo == null && !document.querySelector('.card.on'); const want = fz ? '1' : '0'; if (vig.style.opacity !== want) vig.style.opacity = want; }
    // the trail: on a hard strike (over 15 m/s) or a high ball, fading as it slows
    const bv = W && W.ball && W.ball.v, spd = bv ? Math.hypot(bv[0], bv[1], bv[2]) : 0, flying = v2 && ST.phase === 'anim' && W && !W.held;
    const want = flying && (h > .35 || spd > 19) ? Math.max(0, Math.min(1, (spd - 12) / 10)) + (h > 1.2 ? .35 : 0) : 0; /* a ball in the air or a hard drive, not a pass along the grass */ heat += (Math.min(1, want) - heat) * Math.min(1, dt * (want > heat ? 12 : 3));
    if (flying) { hist.unshift([bp.x, bp.y, bp.z]); if (hist.length > TN) hist.length = TN; } else if (hist.length) hist.pop();
    trail.visible = heat > .02 && hist.length > 2; if (trail.visible) { const cp = cam.position;
      for (let i = 0; i < TN; i++) { const p = hist[Math.min(i, hist.length - 1)], a = hist[Math.max(0, Math.min(i - 1, hist.length - 1))], b = hist[Math.min(i + 1, hist.length - 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const vx = p[0] - cp.x, vy = p[1] - cp.y, vz = p[2] - cp.z;
        let nx = ty * vz - tz * vy, ny = tz * vx - tx * vz, nz = tx * vy - ty * vx; const nl = Math.hypot(nx, ny, nz) || 1, u = i / (TN - 1), w = R * sc * .9 * (1 - u);
        nx *= w / nl; ny *= w / nl; nz *= w / nl; tPos.set([p[0] + nx, p[1] + ny, p[2] + nz, p[0] - nx, p[1] - ny, p[2] - nz], i * 6);
        const al = i >= hist.length ? 0 : heat * .55 * (1 - u) * (1 - u); tCol.set([1, .97, .92, al, 1, .97, .92, al], i * 8); }
      tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true; }
    // the pass target
    const isShot = !!(W && W.event && W.event.strike && W.event.strike.target && W.event.strike.target[1] > 0); /* no ring for a shot: the goal is the target */
    let tg = null; if (flying && W.dec && !isShot) { if (W._land) tg = W._land; else if (W.called >= 0 && W.A[W.called]) tg = [W.A[W.called].p[0], W.A[W.called].p[1]]; }
    const to = tg ? .75 : 0; tgtRing.material.opacity += (to - tgtRing.material.opacity) * Math.min(1, dt * 8);
    if (tg) { tgtRing.position.x = tg[0]; tgtRing.position.z = tg[1]; const left = Math.hypot(tg[0] - bp.x, tg[1] - bp.z); tgtRing.scale.setScalar(.8 + Math.min(1.2, left / 14) + .06 * Math.sin(now / 160)); }
    tgtRing.visible = tgtRing.material.opacity > .02;
    // the kicker
    if (v2 && W.log) { for (; logN < W.log.length; logN++) { const L = W.log[logN]; if (L.kind === 'flight' && L.i >= 0) { KICK.at = now; KICK.who = L.i; if (KICK.yaw == null && W.ball && W.ball.v) KICK.yaw = Math.atan2(W.ball.v[0], W.ball.v[2]); } } }
    const aimYaw = A => A && Math.hypot(A.dx, A.dz) > .3 ? Math.atan2(A.dx, A.dz) : null;
    if (v2 && ST.phase === 'plan' && ST.plan && W.h >= 0 && W.held) { const P = ST.att[W.h]; KICK.wind = Math.min(1, (KICK.wind || 0) + dt * 4); KICK.yaw = aimYaw(ST.plan.A); KICK.pw = P; legPose(P, KICK.wind * (KICK.wind * (3 - 2 * KICK.wind)), 0, KICK.yaw); }
    else { if (KICK.wind && KICK.pw && KICK.at < 0) legRest(KICK.pw); KICK.wind = 0; }
    if (KICK.at > 0) { const u = (now - KICK.at) / 1000, P = ST.att[KICK.who]; if (u > .55) { KICK.at = -1; KICK.yaw = null; legRest(P); } else { const f = u < .09 ? u / .09 : Math.max(0, 1 - (u - .09) / .46), b = u < .09 ? .9 * (1 - u / .09) : 0; legPose(P, b, f * f * (3 - 2 * f), u < .3 ? KICK.yaw : null); } }
    // their keeper's dive (under v2 only the v1 replay played the clip): when the sim commits him (W.KS.dive), the dive clip to that side,
    // drawn where the sim has him, then back to his own feet. dive_R goes to +x (his right, facing up the pitch at -z)
    const KP = ST.keeper, KS = W && W.KS; if (v2 && KP) {
      if (KS && KS.dive && KDV.t0 !== KS.t0 + ':' + mid) { KDV.t0 = KS.t0 + ':' + mid; KDV.at = now; KP.diving = true; KP.play(KS.dive > 0 ? 'dive_R' : 'dive_L', { once: true, fade: .12 }); }
      if (KDV.at > 0) { const u = (now - KDV.at) / 1000; if (W.K && W.K.p) { KP.root.position.x += (W.K.p[0] - KP.root.position.x) * Math.min(1, dt * 14); }
        if (u > 1.3 || (ST.phase !== 'anim' && u > .7)) { KDV.at = -1; KP.diving = false; KP.want = null; } } }
    // squash and stretch: a short squash as a man takes the ball in, a stretch up through the strike (cartoon rabbits; the feet stay on the grass)
    if (v2 && W.log) { for (; recvN < W.log.length; recvN++) { const L = W.log[recvN]; if (L.kind === 'hold' && L.i >= 0 && lastKind === 'flight') SQ.set(L.i, now); if (L.kind === 'flight' || L.kind === 'hold' || L.kind === 'carry') lastKind = L.kind; } }
    for (const [i, t0] of SQ) { const P = ST.att[i], F = P && P.full, u = (now - t0) / 1000; if (!F) { SQ.delete(i); continue; } const sc0 = F.s0 || (F.s0 = F.root.scale.x);
      if (u > .32) { F.root.scale.setScalar(sc0); SQ.delete(i); continue; } const e = Math.sin(Math.PI * u / .32) * .1; F.root.scale.set(sc0 * (1 + e * .5), sc0 * (1 - e), sc0 * (1 + e * .5)); }
    if (KICK.at > 0) { const P = ST.att[KICK.who], F = P && P.full; if (F) { const sc0 = F.s0 || (F.s0 = F.root.scale.x), u = (now - KICK.at) / 1000, e = u < .3 ? Math.sin(Math.PI * u / .3) * .07 : 0; F.root.scale.set(sc0 * (1 - e * .4), sc0 * (1 + e), sc0 * (1 - e * .4)); } }
  }
  return { frame, ballMaps };
}
