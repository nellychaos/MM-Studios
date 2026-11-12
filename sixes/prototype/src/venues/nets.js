// Scout Sixes practice nets (v20). One netted lane on a club ground: artificial green-top strip, side + roof nets on
// galvanised poles, neighbouring lanes, pavilion, trees, sightscreen. Daylight. Visual only — the sim's net box is config.venues.nets.nets.
// Budget: ~90 meshes, 3 shared canvas textures, CC0 grass/brick/wood/roof from assets/textures.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
export async function buildNets(THREE, world, scene, renderer, C, Q, loadTex, canvasTex) {
  const N = C.venues.nets.nets, SY = C.stumpsY;
  const Y = y => -y; // sim y -> three y
  // ---- daylight ----
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  scene.background = new THREE.Color(0x9cc8e8); scene.fog = new THREE.Fog(0xbcd8ec, 90, 320);
  scene.children.filter(c => c.userData && c.userData._stadiumLight).forEach(c => scene.remove(c));
  const hemi = new THREE.HemisphereLight(0xeaf4ff, 0x4a6a3a, 1.3); hemi.userData._stadiumLight = true; scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.8); sun.position.set(-35, 25, 60); sun.userData._stadiumLight = true;
  if (Q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadowMap || 1024, Q.shadowMap || 1024); const e = 20; Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 140 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; } else renderer.shadowMap.enabled = false;
  scene.add(sun);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: canvasTex(8, 256, g => { const gr = g.createLinearGradient(0, 0, 0, 256); [[0, '#5b9bd5'], [0.6, '#a9cdea'], [1, '#e6f0f6']].forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); }) }));
  world.add(dome);
  const [grass, brick, wood, roof] = await Promise.all([loadTex('grass_hi_diff.jpg', { repeat: [22, 22] }), loadTex('brick_diff.jpg', { repeat: [4, 1.5] }), loadTex('wood_diff.jpg', { repeat: [3, 1] }), loadTex('roof_diff.jpg', { repeat: [3, 1] })]);
  // ---- club ground ----
  const field = new THREE.Mesh(new THREE.CircleGeometry(140, 64), new THREE.MeshLambertMaterial({ map: grass || undefined, color: 0xd8f0c0 })); field.receiveShadow = Q.shadows; world.add(field);
  // run-up / surround: worn concrete apron around the nets block
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 34), new THREE.MeshLambertMaterial({ color: 0x9c9a90 })); apron.position.set(0, Y(1.5), 0.006); apron.receiveShadow = Q.shadows; world.add(apron);
  // artificial green-top strips (this lane + two neighbours): fine turf noise + faded seams
  const turf = canvasTex(256, 256, g => { g.fillStyle = '#3e7d47'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 40 + Math.random() * 50; g.fillStyle = `rgba(${v * 0.6},${v * 1.6},${v * 0.7},0.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 2); } g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(126, 0, 4, 256); }, { repeat: [1, 8] });
  const turfMat = new THREE.MeshLambertMaterial({ map: turf });
  const LANES = [0, -3.6, 3.6];
  for (const lx of LANES) { const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 26), turfMat); strip.position.set(lx, Y(1.5), 0.012); strip.receiveShadow = Q.shadows; world.add(strip); }
  // creases on the main lane (Laws dimensions; painted white)
  const wm = new THREE.MeshBasicMaterial({ color: 0xf4f4ee });
  const line = (x1, y1, x2, y2, w = 0.05) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x2 - x1) || w, Math.abs(y2 - y1) || w), wm); m.position.set((x1 + x2) / 2, Y((y1 + y2) / 2), 0.018); world.add(m); };
  for (const sy of [1, -1]) { const y = sy * SY; line(-1.35, y - sy * 1.22, 1.35, y - sy * 1.22); line(-1.32, y, 1.32, y); for (const x of [-1.32, 1.32]) line(x, y - sy * 1.22, x, y + sy * 0.6); }
  // ---- nets: galvanised poles + knotted mesh ----
  const netTex = canvasTex(128, 128, g => { g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(28,30,28,1)'; g.lineWidth = 3.5; g.beginPath(); for (let i = -128; i <= 256; i += 16) { g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 128); g.lineTo(i + 128, 0); } g.stroke(); });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  const nearPoles = []; // v21: upright poles hide when the camera is within ~0.8 m (they'd fill the screen)
  const fadeNets = []; // v21: nets that may sit near the camera fade out within ~1 m of it
  const track = (m, w, h) => { m.userData.netWH = [w / 2, h / 2]; m.userData.baseOp = m.material.opacity; fadeNets.push(m); return m; };
  const netMat = (rx, ry) => { const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, depthWrite: false, opacity: 0.9 }); };
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x8c9196 }), poleGeo = new THREE.CylinderGeometry(0.04, 0.045, 1, 8);
  const pole = (x, y, z0, z1) => { const p = new THREE.Mesh(poleGeo, poleMat); p.rotation.x = Math.PI / 2; p.scale.y = z1 - z0; p.position.set(x, Y(y), (z0 + z1) / 2); p.castShadow = Q.shadows; world.add(p); nearPoles.push([p, x, Y(y), z0, z1]); };
  const bar = (x1, y1, x2, y2, z) => { const L = Math.hypot(x2 - x1, y2 - y1), p = new THREE.Mesh(poleGeo, poleMat); p.scale.y = L; p.position.set((x1 + x2) / 2, Y((y1 + y2) / 2), z); p.rotation.z = Math.atan2(-(y2 - y1), x2 - x1) - Math.PI / 2; world.add(p); };
  const H = N.roofZ, len = N.backY - N.laneY0, roofLen = N.backY - N.roofY0;
  const edges = [-N.halfW, N.halfW, -N.halfW - 3.6 + 0.0, N.halfW + 3.6];
  for (const x of [...new Set([-N.halfW - 3.6, -N.halfW, N.halfW, N.halfW + 3.6].concat([-3.6 + N.halfW, 3.6 - N.halfW]))]) {
    for (let y = N.laneY0; y <= N.backY + 0.01; y += 3.2) pole(x, Math.min(y, N.backY), 0, H);
    bar(x, N.laneY0, x, N.backY, H);
    const side = new THREE.Mesh(new THREE.PlaneGeometry(len, H), netMat(len / 0.8, H / 0.8)); side.rotation.set(Math.PI / 2, Math.PI / 2, 0); side.position.set(x, Y((N.laneY0 + N.backY) / 2), H / 2); world.add(track(side, len, H));
  }
  for (const lx of LANES) {
    const roofN = new THREE.Mesh(new THREE.PlaneGeometry(N.halfW * 2, roofLen), netMat(N.halfW * 2 / 0.8, roofLen / 0.8)); roofN.position.set(lx, Y((N.roofY0 + N.backY) / 2), H); world.add(track(roofN, N.halfW * 2, roofLen));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(N.halfW * 2, H), netMat(N.halfW * 2 / 0.8, H / 0.8)); back.rotation.x = Math.PI / 2; back.position.set(lx, Y(N.backY), H / 2); if (lx !== 0) world.add(back); // v21: no back net on our lane (camera side, behind the batter); sim still stops the ball there
    for (let y = N.roofY0; y <= N.backY + 0.01; y += 3.2) bar(lx - N.halfW, y, lx + N.halfW, y, H);
    // neighbouring lanes get stumps too (static props; the main lane's stumps are the live createStumps set)
    if (lx !== 0) { const sm = new THREE.MeshLambertMaterial({ color: 0xf2ece0 }); for (const dx of [-0.11, 0, 0.11]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.71, 6), sm); st.rotation.x = Math.PI / 2; st.position.set(lx + dx, Y(SY), 0.355); world.add(st); } }
  }
  // ---- surroundings: pavilion, sightscreen, picket fence, trees ----
  { const pav = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(22, 7, 5), new THREE.MeshLambertMaterial({ map: brick || undefined, color: brick ? 0xffffff : 0x9a5a40 })); body.position.z = 2.5; pav.add(body);
    const verandah = new THREE.Mesh(new THREE.BoxGeometry(22, 2.5, 0.25), new THREE.MeshLambertMaterial({ map: wood || undefined, color: 0xe8dcc8 })); verandah.position.set(0, -4.6, 3.2); pav.add(verandah);
    const rm = new THREE.MeshLambertMaterial({ map: roof || undefined, color: roof ? 0xffffff : 0x6b4a3a }); for (const sg of [1, -1]) { const rf = new THREE.Mesh(new THREE.BoxGeometry(23, 4.3, 0.18), rm); rf.rotation.x = sg * 0.55; rf.position.set(0, sg * 1.8, 6.1); pav.add(rf); }
    pav.position.set(-14, Y(36), 0); pav.rotation.z = 0.15; world.add(pav); }
  { const ss = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 4.2), new THREE.MeshBasicMaterial({ color: 0xf4f2ec })); ss.position.set(0, Y(-27), 2.6); world.add(ss); for (const x of [-4, 4]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.5), poleMat); l.position.set(x, Y(-27), 0.25); world.add(l); } }
  { const fenceMat = new THREE.MeshLambertMaterial({ color: 0xf0ede4 }); const pk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.03, 0.9), fenceMat, 520), m4 = new THREE.Matrix4();
    for (let i = 0; i < 520; i++) { const a = i / 520 * Math.PI * 2; m4.makeRotationZ(a).setPosition(Math.cos(a) * 62, Math.sin(a) * 62, 0.45); pk.setMatrixAt(i, m4); } world.add(pk); }
  { const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 }), leafMat = new THREE.MeshLambertMaterial({ color: 0x3d6e33 }), leaf2 = new THREE.MeshLambertMaterial({ color: 0x4f7f3a });
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = 70 + rnd() * 25, h = 7 + rnd() * 6, g = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, h * 0.45, 6), trunkMat); tr.rotation.x = Math.PI / 2; tr.position.z = h * 0.22; g.add(tr);
      const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.38, 0), rnd() > 0.5 ? leafMat : leaf2); cr.position.z = h * 0.62; cr.scale.z = 1.15; g.add(cr);
      g.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); world.add(g); } }
  // ---- bowling machine (toggle via HK.__netsMachine / setMachine) ----
  const machine = buildMachine(THREE); machine.position.set(0.6, Y(C.releaseY - 0.35), 0); world.add(machine);
  const setMachine = on => { machine.visible = !!on; }; setMachine(HK.__netsMachine !== false); HK.__netsSetMachine = setMachine;
  // v21 camera fade: per-frame distance from camera to each net rectangle (local space, cached inverse matrices; ~12 meshes)
  const inv = new Map(), v = new THREE.Vector3();
  HK.__netsFade = cam => { for (const m of fadeNets) { if (!inv.has(m)) { m.updateWorldMatrix(true, false); inv.set(m, m.matrixWorld.clone().invert()); }
    v.copy(cam.position).applyMatrix4(inv.get(m)); const [hw, hh] = m.userData.netWH, dx = Math.max(0, Math.abs(v.x) - hw), dy = Math.max(0, Math.abs(v.y) - hh), d = Math.hypot(dx, dy, v.z);
    let a = Math.min(1, Math.max(0, (d - 0.35) / 0.65));
    // camera outside the net box looking in (square-leg, high, top-down presets): that net is between camera and batter -> ghost it
    if (!m.userData.cLoc) { world.updateWorldMatrix(true, false); m.userData.cLoc = world.localToWorld(new THREE.Vector3(0, Y(SY), 1)).applyMatrix4(inv.get(m)); }
    if (Math.sign(v.z) !== Math.sign(m.userData.cLoc.z) && Math.abs(v.z) > 0.05) a = Math.min(a, 0.1);
    m.material.opacity = m.userData.baseOp * a; m.visible = a > 0.02; }
  const cl = world.worldToLocal(v.copy(cam.position)); for (const [p, x, y, z0, z1] of nearPoles) { const dz = Math.max(0, z0 - cl.z, cl.z - z1); p.visible = Math.hypot(cl.x - x, cl.y - y, dz) > 0.8; } };
  HK.__stadiumMeta = { venue: 'nets', city: 'Nets', format: 'Practice', crowdN: 0, quality: Q.name || '' };
  return { quality: Q.name, venue: 'nets', lights: { sun, hemi }, crowdN: 0, city: 'Nets', machine };
}
// tripod-mounted two-wheel machine; mouth at ~2.0 m (machine release height)
export function buildMachine(THREE) {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x2b2d31 }), orange = new THREE.MeshLambertMaterial({ color: 0xd9d4c8 }), rub = new THREE.MeshLambertMaterial({ color: 0x151515 });
  for (const a of [0, 2.1, 4.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.75, 6), dark); leg.position.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.85); leg.rotation.set(Math.sin(a) * 0.2, -Math.cos(a) * 0.2, 0); leg.rotation.x += Math.PI / 2; g.add(leg); }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.42), orange); head.position.z = 1.92; g.add(head);
  for (const x of [-0.13, 0.13]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18), rub); w.rotation.z = Math.PI / 2; w.position.set(x, -0.12, 2.0); g.add(w); }
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), dark); chute.position.set(0, 0.2, 2.35); chute.rotation.x = 0.6; g.add(chute);
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.08, 0.3, 10), dark); hopper.rotation.x = Math.PI / 2; hopper.position.set(0, 0.38, 2.62); g.add(hopper);
  return g;
}
