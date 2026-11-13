// Scout at address: the existing Scout model and rig (golf-v3/assets/scout), unchanged. There are no golf clips yet
// (golf/CLIPS-NEEDED.md), so the batting stance is the base pose and the golf swing is posed procedurally on top of it.
// Visual only: nothing here touches the sim, so replays are unaffected. ?scout=0 hides him.
import * as THREE from 'three';
import { GLTFLoader } from '../smash/assets/vendor/three-0.170.0/examples/jsm/loaders/GLTFLoader.js'; // the one three.js file set Smash ships (same bytes as Swing's old copy)
import { MeshoptDecoder } from '../core/vendor/meshopt_decoder.module.js'; // the core decoder (meshoptimizer 1.3), as Smash and Sixes
import { scoutLook } from '../core/scout-look.js'; // the Scout look of Smash and Sixes: two-band toon, a rim on the shade side, the outline hull
const BASE = 'assets/scout/';
// the look for Swing's light (outdoor sun and sky fill, ACES tone mapping). Through ACES the Sixes values turned his orange red and the two
// bands ran together, so Scout skips the tone mapping (toneMapped: false): Swing's midday sun and fill (about 2.7 and 1.0) are near Sixes'
// key and fill (3.1 and 1.3), so the Sixes bands, rim and outline width then read the same at Swing's cameras (address, top of the swing,
// putt and approach checked side by side with Sixes frames, 2026-11-13). A phone (a touch screen) or a weak device (lite graphics) gets no
// outline: the Sixes phone rule
const LOOK_SWING = { shade: 0.62, rim: 0xffd2b0, rimMix: 0.35, rimEdge: 0.3, outline: 0x3a1a0a, width: 0.009, toneMapped: false, key: 'swing' };
let LOOK = null;
const lowScout = () => (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) || !!(window.MMStudiosInfra && window.MMStudiosInfra.lite);
// the contact shadow: a soft dark ellipse on the ground under his feet, on every tier (the sun's shadow map is off on lite graphics, and
// even with it on, the feet need a contact shade to sit on the grass). One draw call, transparent, never casts a shadow itself. It draws after
// the ground overlays (the green read, renderOrder 1-6), or the read's tint would cover it. 1 m by 0.8 m: from behind and above, his body hides a smaller one
let blobTex = null;
function contactShadow() {
  if (!blobTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.45, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(cv); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1c1408, map: blobTex, transparent: true, opacity: .5, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.name = 'scout-contact-shadow'; m.renderOrder = 10; m.frustumCulled = false; noShadow(m); return m;
}
// world.js turns castShadow on for every opaque mesh in Scout's group and every skinned mesh, once a second; the outline hulls and the face
// (inside the head) must not draw into the sun's shadow map, so their castShadow stays false
const noShadow = o => Object.defineProperty(o, 'castShadow', { get: () => false, set() {}, configurable: true });
export function makeScout(scene) {
  const S = { ready: false, root: new THREE.Group(), phase: 0, putt: false, on: new URLSearchParams(location.search).get('scout') !== '0', T: {} };
  S.root.visible = false; scene.add(S.root); S.set = 'starter'; if (!S.on) { S.pose = S.place = S.fitClub = S.tick = () => {}; S.emote = () => 0; S.beauty = beautyCard; return S; }
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  // clips: the golf pack (the 8 clips Swing plays, cut from art/scout/scout_clips.glb and meshopt-packed by tools/clips_pack.mjs,
  // 34 KB gzip, under 1 deg key error); the raw cut if that fails
  const clips = L.loadAsync(BASE + 'scout_clips_golf.mo.glb').catch(() => L.loadAsync(BASE + 'scout_clips_golf.glb')).then(c => (window.__scoutClips = true, c));
  Promise.all([L.loadAsync(BASE + 'scout_lod1.glb'), clips]).then(([m, c]) => {
    const sc = m.scene; sc.traverse(x => { if (x.name.startsWith('prop_')) x.visible = false; if (x.isMesh) { x.frustumCulled = false; x.castShadow = true; } });
    S.model = sc; S.root.add(sc); sc.scale.setScalar(.8);
    // the Scout look (core/scout-look.js); the face keeps its own texture, unlit, as in Sixes
    LOOK = LOOK || scoutLook(THREE, LOOK_SWING); S.low = lowScout(); S.hulls = LOOK.dress(sc, { outline: !S.low });
    for (const h of S.hulls) noShadow(h); sc.traverse(x => { if (x.isMesh && x.name.startsWith('Scout_Face')) noShadow(x); });
    S.blob = contactShadow(); S.blob.scale.set(1, 1, .8); S.blob.position.y = .015; S.root.add(S.blob);
    const B = {}; sc.traverse(x => { if (x.isBone) B[x.name] = x; }); S.B = B;
    const clip = c.animations.find(a => a.name === 'bat_stance') || c.animations.find(a => a.name === 'idle');
    const mx = new THREE.AnimationMixer(sc), act = mx.clipAction(clip); act.play(); mx.update(0); act.paused = true;
    S.base = {}; S.basePos = {}; for (const k in B) { S.base[k] = B[k].quaternion.clone(); S.basePos[k] = B[k].position.clone(); }
    S.mx = mx; S.stance = act; S.clips = {}; for (const a of c.animations) S.clips[a.name] = a;
    S.ready = true; if (S.ballW) S.place(S.ballW, S.dir[0], S.dir[1], S.putt, S.clubId);
  }).catch(e => { document.body.dataset.scoutErr = String(e); });
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), ax = new THREE.Vector3();
  // rotate bone b by angle a about an axis given in Scout's own frame (x right of his facing, y up, z the way he faces)
  function turn(b, x, y, z, a) { if (!b || !a) return; b.parent.getWorldQuaternion(pq); const rq = S.root.getWorldQuaternion(new THREE.Quaternion());
    ax.set(x, y, z).normalize().applyQuaternion(rq).applyQuaternion(pq.clone().invert()); q.setFromAxisAngle(ax, a); b.quaternion.premultiply(q); b.updateMatrixWorld(true); }
  // phase: -1 = top of the backswing, 0 = address/impact, +1 = finish. Putts use a short pendulum (arms only, no turn).
  S.pose = ph => { if (!S.ready) return; if (S.emo) stopEmote(); S.idleT = 0; S.phase = ph; const B = S.B; for (const k in B) B[k].quaternion.copy(S.base[k]); S.model.updateMatrixWorld(true);
    const T = S.T, P = S.putt, k = P ? .22 : 1, back = Math.min(0, ph) * k, thru = Math.max(0, ph) * k;
    turn(B.hips, 0, 1, 0, (T.hip || .35) * (back * .5 + thru * .9));
    turn(B.chest, 0, 1, 0, (T.chest || .9) * (back + thru * 1.1) * (P ? .6 : 1));   // a putt rocks the shoulders gently: the left paw rides back with them, not into the belly
    turn(B.spine, 0, 0, 1, T.bend || 0);
    // arms swing as one unit about Scout's forward axis (a pendulum in the swing plane)
    const arm = (back * (T.armB || 2.4) + thru * (T.armT || 2.4)) * (P ? .6 / .22 * .3 : 1);
    for (const n of ['shoulderL', 'shoulderR']) turn(B[n], T.ax == null ? 1 : T.ax, 0, T.az || 0, (T.as || 1) * -arm);
    // wrist hinge: the club sets on the way back and releases on the way down, zero at address/impact so the head meets the ball where the sim strikes it
    const hinge = P ? 0 : (T.hinge || 1.1) * Math.pow(-Math.min(0, ph), 1.6) + (T.hinge || 1.1) * .5 * Math.pow(Math.max(0, ph), 1.5);
    turn(B.handR, T.hx == null ? 0 : T.hx, 0, T.hz == null ? 1 : T.hz, -hinge * (ph < 0 ? 1 : -1));
  };
  // ---- v4 life: an idle (breathing, ear and tail flicks, a glance down the line), emotes from the clip bank (a celebration
  // after a birdie or better, a small groan / brow wipe after a bad shot). Only head, ears and tail move in the idle, so the
  // club stays soled exactly where the sim strikes it; emotes run the full clip and are cut the moment a swing input arrives.
  function stopEmote() { const e = S.emo; S.emo = null; if (!e) return; e.act.stop(); const B = S.B; for (const k in B) { B[k].quaternion.copy(S.base[k]); B[k].position.copy(S.basePos[k]); } if (S.club) S.club.visible = true; S.model.updateMatrixWorld(true); }
  // per reaction: the clip, its blend in and out (s, default .18 / .25), the arms-out arc (rad, default .5) and where to cut it. Shrug's
  // left paw rests in his belly after 1 s, so it is cut there; groan's paws come down from his head through his chest, so it gets the
  // widest arc. Values from a grid search with scout_check.mjs (every combination that passes, then the softest).
  const EMO = { celebrate: { clip: 'celebrate', in: .25 }, big: { clip: 'celebrate_bat' }, groan: { clip: 'groan', out: .35, arms: .9 }, dejected: { clip: 'dejected' }, brow: { clip: 'wipe_brow' }, shrug: { clip: 'walkback_shrug', in: .35, cut: .97 } };
  S.EMO = EMO;   // open for tuning from the console
  // a joint-space blend between a reaction and the address can carry a paw straight through his belly: while the two are mixed, each
  // upper arm turns its paw away from the hips-to-neck line, most at the half-way mix (4w(1-w)) and not at all in the pure clip or address
  const V3a = new THREE.Vector3(), V3b = new THREE.Vector3(), V3c = new THREE.Vector3(), V3d = new THREE.Vector3(), qw = new THREE.Quaternion();
  function armsOut(w, A) { const B = S.B, bump = 4 * w * (1 - w) * A; if (bump < .01 || !B.hips || !B.neck) return; S.model.updateMatrixWorld(true);
    const a = B.hips.getWorldPosition(V3a), axn = B.neck.getWorldPosition(V3b).sub(a).normalize();
    for (const sd of ['R', 'L']) { const ua = B['upperArm' + sd], hd = B['hand' + sd]; if (!ua || !hd) continue;
      const sh = ua.getWorldPosition(V3c), h = hd.getWorldPosition(V3d), rad = h.clone().sub(a); rad.addScaledVector(axn, -rad.dot(axn)); if (rad.lengthSq() < 1e-8) continue;
      const arm = h.sub(sh), axis = arm.cross(rad.normalize()); if (axis.lengthSq() < 1e-10) continue;
      ua.parent.getWorldQuaternion(pq); qw.setFromAxisAngle(axis.normalize(), bump); ua.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq)); ua.updateMatrixWorld(true); } }
  S.emote = (kind, delay = 0) => { if (!S.ready) return 0; const m = EMO[kind] || { clip: kind }, clip = S.clips && S.clips[m.clip]; if (!clip) return 0;
    const d = Math.min(m.cut || clip.duration, clip.duration); S.queue = { clip, at: delay, d, in: m.in || .18, out: m.out || .25, arms: m.arms != null ? m.arms : .5 }; return d; };
  S.tick = (dt, idle) => { if (!S.ready || !S.root.visible) return; const B = S.B;
    if (S.queue) { S.queue.at -= dt; if (S.queue.at <= 0) { const q = S.queue; S.queue = null; if (S.emo) stopEmote(); const act = S.mx.clipAction(q.clip); act.reset(); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
        S.stance.play(); S.stance.paused = true; S.emo = { act, t: 0, d: q.d, in: q.in, out: q.out, arms: q.arms }; if (S.club) S.club.visible = false; } }   // no club in a reaction: his paws go to his head and the club would cut through him
    if (S.emo) { const e = S.emo; e.t += dt; const fade = Math.max(0, Math.min(1, e.t / e.in, (e.d - e.t) / e.out)); e.act.setEffectiveWeight(fade); S.stance.setEffectiveWeight(1 - fade); S.mx.update(dt); armsOut(fade, e.arms);   // the stance (his address) fades out as the reaction fades in, and back
      if (e.t >= e.d) { stopEmote(); S.stance.setEffectiveWeight(1); S.stance.play(); S.stance.paused = true; S.pose(S.phase || 0); } else return; }
    if (!idle || S.phase !== 0) return; S.idleT = (S.idleT || 0) + dt; const t = S.idleT, br = Math.sin(t * 1.7);
    for (const k of ['head', 'neck', 'earL0', 'earR0', 'earL1', 'earR1', 'tail']) if (B[k]) B[k].quaternion.copy(S.base[k]);
    const glance = Math.max(0, Math.sin(t * .45 - 1.2)) ** 6;   // every ~14 s he looks down the line toward the target, then back to the ball
    turn(B.neck, 1, 0, 0, br * .015); turn(B.head, 0, 1, 0, glance * .55); turn(B.head, 1, 0, 0, -glance * .12 + br * .01);
    const flick = Math.max(0, Math.sin(t * 2.3 + Math.sin(t * .37) * 4)) ** 12; turn(B.earL0, 1, 0, 0, flick * .25 + br * .03); turn(B.earR0, 1, 0, 0, Math.max(0, Math.sin(t * 1.9 + 2)) ** 14 * .25 - br * .03);
    turn(B.tail, 0, 1, 0, Math.sin(t * .9) * .18); };
  // ---- clubs: built from data. Shape per club (real sizes in metres, the ball is 42.7 mm) and finish per set (window.GolfSim.SETS[id].look) ----
  // Head frame: x toward the target, y up, z toward the toe; origin at the heel end of the leading edge, sole on y = 0. Loft is a shear of the face
  // (the sole stays flat), the hosel rises toward the player at the lie angle, and sw is the sweet spot's distance from the heel.
  S.setLook = id => { S.set = id; if (S.ready && S.ballW) S.place(S.ballW, S.dir[0], S.dir[1], S.putt, S.clubId); };
  S.place = (bw, dx, dz, putt, clubId) => { S.ballW = bw.clone(); S.putt = !!putt; S.clubId = clubId || (putt ? 'P' : '7i'); S.dir = [dx, dz];
    const L = Math.hypot(dx, dz) || 1, f = new THREE.Vector3(dx / L, 0, dz / L), n = new THREE.Vector3(-f.z, 0, f.x); // n: from Scout toward the toe (he faces across the line, target on his left)
    const spec = clubSpec(S.clubId, S.set), T = S.T; T.bend = spec.tilt; T.hinge = spec.hinge;
    S.root.position.copy(bw).addScaledVector(n, -(putt ? .55 : .78)).addScaledVector(f, -.08); S.root.position.y += S.lift || 0;
    S.root.rotation.set(0, Math.atan2(n.x, n.z) + (T.yaw == null ? Math.PI / 2 : T.yaw), 0); S.root.updateMatrixWorld(true); S.root.visible = S.on;
    if (!S.ready) return; if (S.club && S.club.parent) S.club.parent.remove(S.club); S.pose(0);
    // the head sits square behind the ball, sole flat; stand Scout so the shaft meets the hosel at the club's lie with its shaft lean (hands ahead for irons)
    const O = bw.clone().addScaledVector(f, -(RB + .001)).addScaledVector(n, -spec.sw), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, new THREE.Vector3(0, 1, 0), n));
    const Ht = spec.hoselTop.clone().applyQuaternion(Q).add(O), hb = S.B.hand_R_prop || S.B.handR;
    for (let it = 0; it < 3; it++) { const hp = hb.getWorldPosition(new THREE.Vector3()), dy = hp.y - Ht.y, rel = hp.clone().sub(Ht);
      const wantN = -dy / Math.tan(spec.lie * Math.PI / 180), wantF = dy * Math.tan(spec.lean * Math.PI / 180);
      S.root.position.addScaledVector(n, wantN - rel.dot(n)).addScaledVector(f, wantF - rel.dot(f)); S.root.updateMatrixWorld(true); S.model.updateMatrixWorld(true); }
    S.off = S.root.position.clone().sub(bw); S.fitClub(O, Q, Ht, spec); };
  S.fitClub = (O, Q, Ht, spec) => { if (!O) { if (S.ballW) S.place(S.ballW, S.dir[0], S.dir[1], S.putt, S.clubId); return; }
    const hb = S.B.hand_R_prop || S.B.handR, hp = hb.getWorldPosition(new THREE.Vector3()), club = buildClub(spec, hp, Ht, O, Q);
    if (S.club && S.club.parent) S.club.parent.remove(S.club); scene.add(club); hb.attach(club); S.club = club; S.clubHead = club.userData.head; S.clubFor = S.key; };
  S.beauty = beautyCard;
  return S; }
// ---- club data: shape per club, finish per set (sim.js SETS[set].look). Everything visual; stats live in sim.js so the replay can resolve them ----
const RB = .02134, DEG = Math.PI / 180;
const WOOD = { D: { w: .118, d: .112, h: .06 }, '3W': { w: .104, d: .086, h: .04 }, '5W': { w: .1, d: .08, h: .037 } }, HYB = { w: .094, d: .062, h: .036 };
const POSE = { wood: { lean: -1, tilt: .14, hinge: 1.15 }, hybrid: { lean: 3, tilt: .09, hinge: 1.1 }, iron: { lean: 6, tilt: .05, hinge: 1.1 }, wedge: { lean: 8, tilt: .03, hinge: 1.3 }, putter: { lean: 2, tilt: 0, hinge: 0 } };
export function clubSpec(id, set) { const SIM = window.GolfSim, c = SIM.CLUBS[SIM.clubIndex(id)] || SIM.CLUBS[SIM.clubIndex('7i')], S0 = SIM.SETS[set] || SIM.SETS.starter, look = S0.look;
  const fam = c.id === 'P' ? 'putter' : WOOD[c.id] ? 'wood' : c.id === '4i' ? look.longIron || 'hybrid' : ['PW', 'GW', 'SW', 'LW'].includes(c.id) ? 'wedge' : 'iron';
  const fin = look[fam], P = POSE[fam], sp = { id: c.id, set: S0 === SIM.SETS[set] ? set : 'starter', fam, fin, look, loft: c.loft, lie: c.lie, lean: P.lean, tilt: P.tilt, hinge: P.hinge, name: c.name, setName: S0.name, rarity: S0.rarity };
  if (fam === 'wood' || fam === 'hybrid') { const d = WOOD[c.id] || HYB; Object.assign(sp, d, { sw: d.w * .5 + .006, heel: new THREE.Vector3(-.014, d.h * .45, .004), hl: .045 }); if (c.id === 'D') sp.lean = 0; }
  else if (fam === 'putter') { const m = fin.kind === 'mallet'; Object.assign(sp, m ? { w: .1, d: .075, h: .026 } : { w: .095, d: .026, h: .024 }, { heel: new THREE.Vector3(m ? -.012 : -.008, m ? .026 : .024, .016), hl: .06 }); sp.sw = sp.w * .5; }
  else { const k = SIM.clubIndex(c.id), wd = fam === 'wedge'; Object.assign(sp, { len: wd ? .08 : .078, h: wd ? .058 : .045 + (k - 3) * .0012, t: wd ? .024 : .019, sw: .042, heel: new THREE.Vector3(-.006, .018, -.002), hl: .055 }); }
  const u = new THREE.Vector3(0, Math.sin(sp.lie * DEG), -Math.cos(sp.lie * DEG)); sp.hoselTop = sp.heel.clone().addScaledVector(u, sp.hl); sp.u = u; return sp; }
// in the course the scene's image light is soft and sometimes off, so fully metallic heads would read black: cap metalness there (the beauty card keeps the real finish)
let WORLD = false; const mats = {}; function mat(c, metal, rough, o = {}) { if (WORLD) { metal = Math.min(.45, metal); rough = Math.max(.3, rough); } const k = [c, metal, rough, JSON.stringify(o)].join(); return mats[k] || (mats[k] = new THREE.MeshPhysicalMaterial({ color: c, metalness: metal, roughness: rough, ...o })); }
let grooveTex = null; function grooves() { if (grooveTex) return grooveTex; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#6a6f77'; for (let y = 6; y < 64; y += 7) g.fillRect(4, y, 56, 2); grooveTex = new THREE.CanvasTexture(cv); grooveTex.colorSpace = THREE.SRGBColorSpace; return grooveTex; }
const cyl = (r0, r1, a, b, m, seg = 12) => { const d = b.clone().sub(a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, seg), me = new THREE.Mesh(g, m); me.position.copy(a).addScaledVector(d, .5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); me.castShadow = true; return me; };
// iron and wedge heads: the face profile (heel to toe) extruded back, loft as a shear so the sole stays flat; cavity back, muscle-back blade or wedge flange
function bladeGeo(len, h, depth, loft, prof, z0 = 0) { const s = new THREE.Shape(); prof(s, len, h); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0012, bevelSegments: 2, curveSegments: 10 });
  const t = Math.tan(loft * DEG), M = new THREE.Matrix4().set(0, 0, -1, -z0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1); g.applyMatrix4(M); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - p.getY(i) * t); g.computeVertexNormals(); return g; }
const ironProf = (s, L, H) => { s.moveTo(0, .004); s.lineTo(L * .2, 0); s.lineTo(L * .86, 0); s.quadraticCurveTo(L + .004, .002, L + .003, H * .45); s.quadraticCurveTo(L + .001, H, L * .8, H); s.lineTo(L * .12, H * .7); s.quadraticCurveTo(0, H * .62, 0, .004); };
const wedgeProf = (s, L, H) => { s.moveTo(0, .004); s.lineTo(L * .2, 0); s.lineTo(L * .8, 0); s.quadraticCurveTo(L + .006, .004, L + .004, H * .55); s.quadraticCurveTo(L, H + .002, L * .72, H); s.lineTo(L * .12, H * .72); s.quadraticCurveTo(0, H * .64, 0, .004); };
function makeHead(sp) { const G = new THREE.Group(), F = sp.fin, body = mat(F.body || F.sole, F.metal, F.rough, { clearcoat: .3 }), acc = mat(F.accent, .3, .4), faceM = mat(F.face, F.metal, Math.min(.6, F.rough + .15), { map: grooves() });
  const add = (g, m) => { const me = new THREE.Mesh(g, m); me.castShadow = true; G.add(me); return me; };
  if (sp.fam === 'wood' || sp.fam === 'hybrid') { const { w, d, h } = sp, t = Math.tan(sp.loft * DEG), g = new THREE.SphereGeometry(1, 48, 28), p = g.attributes.position, col = [];
    const crown = new THREE.Color(F.crown), sole = new THREE.Color(F.sole), cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) { let x = p.getX(i) * d * .5 - d * .5 + .002, y = p.getY(i) * h * .58 + h * .42, z = p.getZ(i) * w * .5 + w * .5 + .002;
      z += (x / d) * .012 * (z / w);                                                              // a little toe-back sweep
      y = Math.max(0, y); const xf = -(y - h * .5) * t; if (x > xf) x = xf; p.setXYZ(i, x, y, z);
      const top = y > h * .62 ? 1 : 0; cc.copy(top ? crown : sole); if (F.weave && top && ((Math.floor(x * 400) + Math.floor(z * 400)) & 1)) cc.multiplyScalar(1.6); col.push(cc.r, cc.g, cc.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); add(g, mat('#ffffff', F.metal, F.rough, { vertexColors: true, clearcoat: 1, clearcoatRoughness: .08 }));
    const fs = new THREE.Shape(); fs.absellipse(0, 0, w * .4, h * .36, 0, Math.PI * 2); const fg = new THREE.ShapeGeometry(fs, 24); fg.rotateY(Math.PI / 2); fg.translate(.0006, h * .5, w * .5 + .002);
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setX(i, fp.getX(i) - (fp.getY(i) - h * .5) * t); fg.computeVertexNormals(); add(fg, faceM);
    add(new THREE.BoxGeometry(.012, .0012, .0025), acc).position.set(-.012, h + .0004, w * .5 + .002);   // alignment mark on the crown
  } else if (sp.fam === 'putter') { const { w, d, h } = sp, F2 = sp.fin;
    if (F2.kind === 'mallet') { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.quadraticCurveTo(w, d * .9, w * .5, d); s.quadraticCurveTo(0, d * .9, 0, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: .002, bevelSize: .002, bevelSegments: 3 }); g.applyMatrix4(new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1)); add(g, body);
      add(new THREE.BoxGeometry(.05, .001, .0025), acc).position.set(-d * .45, h + .0025, w * .5); }
    else { add(new THREE.BoxGeometry(d, h, w), body).position.set(-d * .5, h * .5, w * .5); add(new THREE.BoxGeometry(.004, .001, .0025), acc).position.set(-d * .5, h + .0006, w * .5); }
    add(new THREE.PlaneGeometry(w * .85, h * .7).rotateY(Math.PI / 2), faceM).position.set(.0006, h * .5, w * .5);
  } else { const W = sp.fam === 'wedge', prof = W ? wedgeProf : ironProf, L = sp.len, H = sp.h * Math.cos(sp.loft * DEG) / Math.cos(30 * DEG) * .9;
    add(bladeGeo(L, H, sp.t * .55, sp.loft, prof), body);
    if (F.kind === 'cavity') { const s = (q, L2, H2) => { q.moveTo(L2 * .08, 0); q.lineTo(L2 * .92, 0); q.lineTo(L2 * .95, H2 * .55); q.lineTo(L2 * .1, H2 * .42); q.closePath(); }; add(bladeGeo(L, H, sp.t * .45, sp.loft, s, sp.t * .55), body); }
    else { const s = (q, L2, H2) => { q.moveTo(L2 * .15, H2 * .08); q.lineTo(L2 * .85, H2 * .08); q.quadraticCurveTo(L2 * .9, H2 * .3, L2 * .7, H2 * .38); q.lineTo(L2 * .25, H2 * .3); q.closePath(); };
      add(bladeGeo(L, H, W ? sp.t * .55 : sp.t * .35, sp.loft, s, sp.t * .55), body); }
    const t = Math.tan(sp.loft * DEG), bz = sp.t * (F.kind === 'cavity' ? 1 : .9) + .0016;
    add(new THREE.BoxGeometry(.002, .008, .022), acc).position.set(-bz - H * .3 * t, H * .3, L * .5);                  // badge on the back
    const fs = new THREE.Shape(); ironProf(fs, L * .8, H * .74); const fg = new THREE.ShapeGeometry(fs, 8); fg.rotateY(-Math.PI / 2); fg.scale(1, 1, -1); fg.translate(.0005, H * .1, L * .1);
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setX(i, fp.getX(i) - fp.getY(i) * t); fg.computeVertexNormals(); add(fg, faceM); }
  return G; }
function buildClub(sp, hp, Ht, O, Q) { WORLD = true; const club = new THREE.Group(), head = makeHead(sp), sh = sp.look.shaft;
  head.position.copy(O); head.quaternion.copy(Q); club.add(head); const hosel = mat(sp.fin.body || sp.fin.sole, sp.fin.metal, sp.fin.rough);
  const hb = sp.heel.clone().applyQuaternion(Q).add(O), dir = hp.clone().sub(Ht).normalize();
  club.add(cyl(.0055, .0065, hb, Ht, hosel));                                                                // hosel
  club.add(cyl(.0062, .0062, Ht, Ht.clone().addScaledVector(dir, .012), mat('#111111', .1, .5)));        // ferrule
  const butt = hp.clone().addScaledVector(dir, .035); club.add(cyl(.0042, .0075, Ht, butt.clone().addScaledVector(dir, -.2), mat(sh.color, sh.metal, sh.rough))); // shaft, tapered to the tip
  club.add(cyl(.0105, .0125, butt.clone().addScaledVector(dir, -.21), butt, mat(sp.look.grip, 0, .85)));   // grip
  club.userData.head = head; WORLD = false; return club; }
// club picker beauty shot: a small studio render of the head, turning, with a soft image light for the metal's highlights
let BC = null; function beautyCard(id, set, ms = 1900) { if (typeof document === 'undefined') return; const sp = clubSpec(id, set);
  if (!BC) { const el = document.createElement('div'); el.id = 'clubCard'; el.style.cssText = 'position:fixed;right:max(10px,env(safe-area-inset-right));bottom:calc(max(10px,env(safe-area-inset-bottom) + 70px));width:148px;padding:6px 6px 8px;border-radius:14px;background:rgba(24,22,20,.78);color:#fff;text-align:center;font:700 11px Barlow,sans-serif;opacity:0;transition:opacity .25s;pointer-events:none;z-index:4';
    const cv = document.createElement('canvas'); cv.width = cv.height = 272; cv.style.cssText = 'width:136px;height:136px;display:block'; const lab = document.createElement('div'); el.append(cv, lab); document.body.append(el);
    const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(), room = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: '#7d828c', side: THREE.BackSide })));
    for (const [x, y, z, s] of [[0, 4.9, 0, 6], [4.9, 1, 2, 3], [-4.9, 2, -1, 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); }
    sc.environment = pm.fromScene(room, .04).texture; sc.add(new THREE.DirectionalLight('#fff', 2.6).translateX(1).translateY(2).translateZ(2), new THREE.HemisphereLight('#ffffff', '#554b40', 1.2)); r.toneMappingExposure = 1.25;
    const cam = new THREE.PerspectiveCamera(30, 1, .01, 10); BC = { el, lab, r, sc, cam, g: null, t0: 0, raf: 0 }; }
  if (BC.g) BC.sc.remove(BC.g); const Q = new THREE.Quaternion(), O = new THREE.Vector3(), g = new THREE.Group(), head = makeHead(sp); g.add(head);
  const top = sp.hoselTop.clone(), dir = sp.u.clone(); g.add(cyl(.0055, .0065, sp.heel, top, mat(sp.fin.body || sp.fin.sole, sp.fin.metal, sp.fin.rough))); g.add(cyl(.0042, .0048, top, top.clone().addScaledVector(dir, .12), mat(sp.look.shaft.color, sp.look.shaft.metal, sp.look.shaft.rough)));
  const box = new THREE.Box3().setFromObject(head), c = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length(); g.children.forEach(m => m.position.sub(c)); BC.g = g; BC.sc.add(g);
  BC.cam.position.set(R * 1.6, R * .9, R * 1.9); BC.cam.lookAt(0, 0, 0); const col = { common: '#cfc6bf', rare: '#6cb6ff', epic: '#c08cff', legendary: '#ffcf4a' }[sp.rarity] || '#cfc6bf';
  BC.lab.innerHTML = `<b style="display:block;font-size:14px;text-transform:uppercase">${sp.name}</b><span style="color:${col}">${sp.setName}${sp.rarity !== 'common' ? ' · ' + sp.rarity : ''}</span>`;
  BC.el.style.opacity = 1; BC.t0 = performance.now(); cancelAnimationFrame(BC.raf);
  const step = () => { const t = (performance.now() - BC.t0) / 1000; g.rotation.y = -.9 + t * 1.1; BC.r.render(BC.sc, BC.cam); if (t * 1000 < ms) BC.raf = requestAnimationFrame(step); else BC.el.style.opacity = 0; }; step(); }
