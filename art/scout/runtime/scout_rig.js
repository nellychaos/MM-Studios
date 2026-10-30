// Scout runtime rig layer for three.js (Scout Smash and Scout Sixes).
//
// The clips in scout.glb are sport-accurate but fixed. A game must hit the ball where its sim says
// the ball is, keep the eyes on the ball, and move the ears when the player runs. This module does
// that on top of THREE.AnimationMixer, every frame, in this order:
//
//   rt.restore(clip)                 before mixer.update(dt): undo last frame's layers
//   mixer.update(dt)
//   rt.apply(dt, { clip, time, contactTarget, handTargets, lookTarget })
//
// Why restore(): three.js PropertyMixer only writes a bone when the mixed value changes. A channel that
// holds still (held ears, a planted foot) is not rewritten, so anything that edits bones after the mixer
// must put the mixer's own output back before the next update. apply() snapshots that output first.
// When a new clip starts, three.js resets and re-saves its bindings, so restore() must skip that frame:
// pass the clip name and restore() does this by itself.
//
// Layers in apply():
//   1. contact warp: near the clip's contact frame, move the racquet or bat sweet spot onto
//      contactTarget. The hips take part of the offset (feet stay planted by leg IK), the arm takes
//      the rest (two-bone IK, racquet orientation kept). Weight is a bell around contact.
//   1b. hand targets: the same warp for a named event in the clip's `events` (a catch, a throw release,
//      the bowler's release). handTargets = [{ event, hand: 'R' | 'L' | 'both', target, pre, post }].
//      The paw (or the midpoint of both paws) moves onto target on a bell from `pre` seconds before the
//      event to `post` seconds after it. scout_anims.json stores each event's paw positions.
//   1c. body guard (in 1 and 1b, and once more after 2): a paw target inside Scout's torso moves out to its surface
//      plus bodyMargin, both paws together so a bat keeps its shape; the warp never pulls the paws toward the spine
//      (that part of the offset is dropped, so a ball close to the body is met a little short). The last pass tests where the wrists and the grip
//      socket ended (after the look and the arm solves); it runs when a warp acted, or on every clip with
//      bodyGuardAlways (the Sixes batter: his between-ball clips hold the bat by the belly). The torso is the Sixes stance check's model (the skinned body
//      vertices whose largest weight is hips, spine, chest or neck; the furthest one in the paw's direction within a
//      height slice). The bat or racquet then misses the target by that much rather than pass through the belly.
//   2. look-at: neck and head turn toward lookTarget (the ball), inside the head limits.
//   3. springs: ears (three segments each) and tail follow head and hip acceleration, so running,
//      stopping and turning in the game move them, on top of the overlap baked into the clips.
//
// All targets are world positions (THREE.Vector3). meta is scout_anims.json.

export class ScoutRuntime {
  constructor(THREE, model, meta, opts = {}) {
    this.T = THREE;
    this.model = model;
    this.meta = meta;
    this.opts = Object.assign({ hipShare: 0.35, maxWarp: 0.45, pre: 0.30, post: 0.20, lookWeight: 1.0, bodyGuard: true, bodyGuardAlways: false, bodyMargin: 0.02,
      earHz: [4.2, 3.4, 2.7], earZeta: 0.32, earGainDeg: 7.0, earClampDeg: 30, tailHz: 3.0, springs: true }, opts);
    this.bones = {};
    model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    this.bind = {};
    for (const [n, b] of Object.entries(this.bones)) this.bind[n] = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
    const V = THREE.Vector3;
    this._v = [new V(), new V(), new V(), new V(), new V(), new V()];
    this._q = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
    this._m = new THREE.Matrix4();
    this.spring = { L: [0, 1, 2].map(() => ({ x: [0, 0], v: [0, 0] })), R: [0, 1, 2].map(() => ({ x: [0, 0], v: [0, 0] })),
      tail: { x: [0, 0], v: [0, 0] } };
    this.hist = {};
    this.lastWarp = 0;
    // per frame without garbage: the bone list once, the snapshot storage kept across clips, scratch vectors for the layers
    this._list = Object.entries(this.bones);
    this._snap = null; this._snapOk = false;
    this._s = { v: [0, 1, 2, 3, 4, 5].map(() => new V()), q: [0, 1, 2, 3, 4].map(() => new THREE.Quaternion()), e: new THREE.Euler(), pq: new THREE.Quaternion() };
    // the body guard's torso: every second body vertex whose largest skin weight is a trunk bone
    this._body = null;
    model.traverse(o => { if (!this._body && o.isSkinnedMesh && /^Scout_Body/.test(o.name)) this._body = o; });
    this._trunk = [];
    if (this._body) {
      const g = this._body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = this._body.skeleton.bones.map(b => b.name);
      for (let i = 0, n = 0; i < si.count; i++) {
        let bi = si.getX(i), bw = sw.getX(i);
        for (const [ci, wi] of [[si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (wi > bw) { bw = wi; bi = ci; }
        if (/^(hips|spine|chest|neck)$/.test(names[bi]) && n++ % 2 === 0) this._trunk.push(i);
      }
    }
    this._trunkW = new Float32Array(this._trunk.length * 3);
    this._g = { a: new V(), ax: new V(), d: new V(), r: new V(), pR: new V(), pL: new V(), pS: new V(), tR: new V(), tL: new V(), q: new V(), s: new V() };
    this.lastGuard = 0;
  }

  // ---- layer 1c: the body guard ----------------------------------------------------------------
  // The final pass, after the look (which moves the neck's torso vertices) and the arm solves (which can fall short):
  // where the wrists and the grip socket really are. If one is inside, both arms reach out by the largest push.
  _guardPaws() {
    const B = this.bones, G = this._g;
    this.model.updateMatrixWorld(true);
    this._trunkWorld();
    let push = null, best = 0;
    for (const [b, out] of [[B.handR, G.pR], [B.handL, G.pL], [B.hand_R_prop, G.pS]]) {
      if (!b) continue;
      this._torsoPush(this.wpos(b, G.s), out);
      const l = out.lengthSq();
      if (l > best) { best = l; push = out; }
    }
    if (!push) return 0;
    const tR = this.wpos(B.handR, G.tR).add(push), tL = this.wpos(B.handL, G.tL).add(push);
    this.solveTwoBone(B.upperArmR, B.lowerArmR, B.handR, tR, this.wpos(B.lowerArmR).sub(this.wpos(B.upperArmR)));
    this.solveTwoBone(B.upperArmL, B.lowerArmL, B.handL, tL, this.wpos(B.lowerArmL).sub(this.wpos(B.upperArmL)));
    this.lastGuard = Math.max(this.lastGuard, Math.sqrt(best));
    return Math.sqrt(best);
  }
  // The torso's skinned vertices in world space, for this frame's pose.
  _trunkWorld() {
    const v = this._g.q, W = this._trunkW, body = this._body;
    for (let k = 0; k < this._trunk.length; k++) {
      body.getVertexPosition(this._trunk[k], v); body.localToWorld(v);
      W[3 * k] = v.x; W[3 * k + 1] = v.y; W[3 * k + 2] = v.z;
    }
  }
  // How far, and which way, a world point must move to sit outside the torso (bodyMargin clear). out = (0,0,0) if clear.
  _torsoPush(p, out) {
    const G = this._g, B = this.bones, W = this._trunkW, slice = 0.05, cone = 0.94;
    out.set(0, 0, 0);
    this.wpos(B.hips, G.a); this.wpos(B.neck, G.ax).sub(G.a);
    const L = G.ax.length(); G.ax.divideScalar(L);
    G.d.copy(p).sub(G.a);
    const t = G.d.dot(G.ax);
    if (t < 0 || t > L) return out;
    G.r.copy(G.d).addScaledVector(G.ax, -t);
    const rr = G.r.length();
    if (rr < 1e-6) return out;
    G.r.divideScalar(rr);
    let surf = 0;
    for (let k = 0; k < this._trunk.length; k++) {
      const dx = W[3 * k] - G.a.x, dy = W[3 * k + 1] - G.a.y, dz = W[3 * k + 2] - G.a.z;
      const tv = dx * G.ax.x + dy * G.ax.y + dz * G.ax.z;
      if (Math.abs(tv - t) > slice) continue;
      const rx = dx - G.ax.x * tv, ry = dy - G.ax.y * tv, rz = dz - G.ax.z * tv, rl = Math.hypot(rx, ry, rz);
      if (rl < 1e-6) continue;
      const along = rx * G.r.x + ry * G.r.y + rz * G.r.z;
      if (along / rl > cone && along > surf) surf = along;
    }
    const need = surf + this.opts.bodyMargin - rr;
    if (surf > 0 && need > 0) out.copy(G.r).multiplyScalar(need);
    return out;
  }

  restore(clip) {
    if (clip !== undefined && clip !== this._lastClip) { this._snapOk = false; this.resetSprings(); return; }
    if (!this._snapOk) return;
    for (const [n, b] of this._list) {
      const r = this._snap[n];
      b.position.copy(r.p); b.quaternion.copy(r.q); b.scale.copy(r.s);
    }
  }

  // Bind pose (no clip playing). Clears the snapshot.
  bindPose() {
    for (const [n, b] of this._list) {
      const r = this.bind[n];
      b.position.copy(r.p); b.quaternion.copy(r.q); b.scale.copy(r.s);
    }
    this._snapOk = false;
  }

  snapshot() {
    if (!this._snap) {
      this._snap = {};
      for (const n of Object.keys(this.bones)) this._snap[n] = { p: new this.T.Vector3(), q: new this.T.Quaternion(), s: new this.T.Vector3() };
    }
    for (const [n, b] of this._list) {
      const r = this._snap[n];
      r.p.copy(b.position); r.q.copy(b.quaternion); r.s.copy(b.scale);
    }
    this._snapOk = true;
  }

  // ---- helpers ------------------------------------------------------------------------------
  wpos(b, out) { return b.getWorldPosition(out || new this.T.Vector3()); }
  wquat(b, out) { return b.getWorldQuaternion(out || new this.T.Quaternion()); }
  setWorldQuat(b, qWorld) {
    const pq = b.parent.getWorldQuaternion(this._s.pq);
    b.quaternion.copy(pq.invert().multiply(qWorld));
    b.updateMatrixWorld(true);
  }
  rotateBoneWorld(b, from, to) {
    const T = this.T;
    const d = new T.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
    this.setWorldQuat(b, d.multiply(this.wquat(b)));
  }

  // Two-bone IK: upper -> mid -> end bone heads. Keeps the end bone's world rotation.
  solveTwoBone(upper, mid, end, target, poleHint) {
    const T = this.T;
    const S = this.wpos(upper), E = this.wpos(mid), W = this.wpos(end);
    const endQ = this.wquat(end);
    const l1 = S.distanceTo(E), l2 = E.distanceTo(W);
    const d = target.clone().sub(S);
    const L = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
    const dn = d.clone().normalize();
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
    const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
    const pole = (poleHint ? poleHint.clone() : E.clone().sub(S)).sub(dn.clone().multiplyScalar((poleHint || E.clone().sub(S)).dot(dn)));
    if (pole.lengthSq() < 1e-10) pole.set(0, 0, 1);
    pole.normalize();
    const E2 = S.clone().add(dn.clone().multiplyScalar(a)).add(pole.multiplyScalar(h));
    const W2 = S.clone().add(dn.clone().multiplyScalar(L));
    this.rotateBoneWorld(upper, E.clone().sub(S), E2.clone().sub(S));
    const Ecur = this.wpos(mid), Wcur = this.wpos(end);
    this.rotateBoneWorld(mid, Wcur.clone().sub(Ecur), W2.clone().sub(Ecur));
    this.setWorldQuat(end, endQ);
    return this.wpos(end).distanceTo(target);
  }

  contactWeight(clipMeta, time) {
    if (!clipMeta || !clipMeta.contact) return 0;
    // the exporter puts Blender frame f at t = f / fps, so use contact_time (seconds) when present
    const tc = clipMeta.contact_time !== undefined ? clipMeta.contact_time : clipMeta.contact / (this.meta.fps || 30);
    const { pre, post } = this.opts;
    const s = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    return time <= tc ? s(1 - (tc - time) / pre) : s(1 - (time - tc) / post);
  }

  // ---- layer 1: contact warp ------------------------------------------------------------------
  warp(clipName, time, targetWorld) {
    const T = this.T, B = this.bones, cm = this.meta.clips[clipName];
    const w = this.contactWeight(cm, time);
    this.lastWarp = w;
    if (!w || !cm.contact_point_gltf) return 0;
    this.model.updateMatrixWorld(true);
    const cp = this.model.localToWorld(new T.Vector3().fromArray(cm.contact_point_gltf));
    const D = targetWorld.clone().sub(cp);
    if (D.length() > this.opts.maxWarp) D.setLength(this.opts.maxWarp);
    const twoHanded = cm.prop === 'bat' || clipName.startsWith('backhand');
    return this._warpBy(D, w, true, twoHanded);
  }

  eventWeight(clipMeta, name, time, pre = this.opts.pre, post = this.opts.post) {
    const ev = clipMeta && clipMeta.events && clipMeta.events[name];
    if (!ev) return 0;
    const s = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    return time <= ev.time ? s(1 - (ev.time - time) / pre) : s(1 - (time - ev.time) / post);
  }

  // A paw (or both paws) onto a world target around a named event. Returns the miss in metres.
  warpHand(clipName, time, hand, eventName, targetWorld, pre, post) {
    const T = this.T, cm = this.meta.clips[clipName];
    const ev = cm && cm.events && cm.events[eventName];
    const w = this.eventWeight(cm, eventName, time, pre, post);
    if (!w || !ev || !ev.hand_R_gltf) return 0;
    this.model.updateMatrixWorld(true);
    const pR = this.model.localToWorld(new T.Vector3().fromArray(ev.hand_R_gltf));
    const pL = this.model.localToWorld(new T.Vector3().fromArray(ev.hand_L_gltf));
    const ref = hand === 'L' ? pL : hand === 'both' ? pR.add(pL).multiplyScalar(0.5) : pR;
    const D = targetWorld.clone().sub(ref);
    if (D.length() > this.opts.maxWarp) D.setLength(this.opts.maxWarp);
    return this._warpBy(D, w, hand !== 'L', hand !== 'R');
  }

  // Shared by warp() and warpHand(): move the paws by D (world) at weight w; the hips take a share.
  _warpBy(D, w, armR, armL) {
    const B = this.bones;
    const handR0 = this.wpos(B.handR), handL0 = this.wpos(B.handL);
    if (this.opts.bodyGuard && this._trunk.length) {   // 1c: no warp toward the spine (the hips' share would carry the belly onto the paws)
      const G = this._g, mid = G.s.copy(armR && armL ? handR0.clone().add(handL0).multiplyScalar(0.5) : armL ? handL0 : handR0);
      this.wpos(B.hips, G.a); this.wpos(B.neck, G.ax).sub(G.a).normalize();
      G.r.copy(mid).sub(G.a); G.r.addScaledVector(G.ax, -G.r.dot(G.ax));
      if (G.r.lengthSq() > 1e-8) { G.r.normalize(); const inward = D.dot(G.r); if (inward < 0) D = D.clone().addScaledVector(G.r, -inward); }
    }
    const feet = ['L', 'R'].map(s => ({ s, p: this.wpos(B['foot' + s]), q: this.wquat(B['foot' + s]), knee: this.wpos(B['shin' + s]) }));
    // hips take a share (lower for a low ball, lean toward a wide ball); feet stay planted.
    // Scout's legs reach only 0.30 m, so the share backs off until both feet can still be reached.
    const hip = B.hips;
    const hip0 = this.wpos(hip);
    const reachOK = () => feet.every(f => {
      const th = B['thigh' + f.s], sh = B['shin' + f.s];
      const l = this.wpos(th).distanceTo(this.wpos(sh)) + this.wpos(sh).distanceTo(this.wpos(B['foot' + f.s]));
      return this.wpos(th).distanceTo(f.p) <= l * 0.995;
    });
    for (const share of [this.opts.hipShare, this.opts.hipShare * 0.5, this.opts.hipShare * 0.25, 0]) {
      hip.position.copy(hip.parent.worldToLocal(hip0.clone().add(D.clone().multiplyScalar(share * w))));
      hip.updateMatrixWorld(true);
      if (reachOK()) break;
    }
    for (const f of feet) {
      const th = B['thigh' + f.s], sh = B['shin' + f.s], ft = B['foot' + f.s];
      const pole = f.knee.clone().sub(this.wpos(th));
      this.solveTwoBone(th, sh, ft, f.p, pole);
      this.setWorldQuat(ft, f.q);
    }
    // the arms reach the rest, keeping the paw (and prop) orientation
    const G = this._g, tR = G.tR.copy(handR0).addScaledVector(D, w), tL = G.tL.copy(handL0).addScaledVector(D, w);
    if (this.opts.bodyGuard && this._trunk.length) {   // 1c: never into the torso; both paws move together
      this._trunkWorld();
      const pR = armR ? this._torsoPush(tR, G.pR) : G.pR.set(0, 0, 0), pL = armL ? this._torsoPush(tL, G.pL) : G.pL.set(0, 0, 0);
      const push = pR.lengthSq() >= pL.lengthSq() ? pR : pL;
      if (push.lengthSq() > 0) { tR.add(push); tL.add(push); this.lastGuard = Math.max(this.lastGuard, push.length()); }
    }
    let err = 0;
    if (armR) err = this.solveTwoBone(B.upperArmR, B.lowerArmR, B.handR, tR, this.wpos(B.lowerArmR).sub(this.wpos(B.upperArmR)));
    if (armL) err = Math.max(err, this.solveTwoBone(B.upperArmL, B.lowerArmL, B.handL, tL, this.wpos(B.lowerArmL).sub(this.wpos(B.upperArmL))));
    return err;
  }

  // ---- layer 2: eyes on the ball --------------------------------------------------------------
  look(targetWorld, weight = 1) {
    const T = this.T, B = this.bones;
    if (!targetWorld || weight <= 0) return;
    const maxDeg = 70, { v, q: Q } = this._s;
    for (const [bone, share] of [[B.neck, 0.35], [B.head, 1.0]]) {
      const q = this.wquat(B.head, Q[0]);
      const fwd = v[0].set(0, 0, 1).applyQuaternion(q);          // the face points along head +Z
      const eye = this.wpos(B.head, v[1]).add(v[2].set(0, 0.12, 0.12).applyQuaternion(q));
      const d = v[3].copy(targetWorld).sub(eye).normalize();
      const r0 = Q[1].setFromUnitVectors(fwd, d);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(r0.w)));
      const lim = Math.min(ang, maxDeg * Math.PI / 180) / Math.max(ang, 1e-6);
      const r = Q[2].set(0, 0, 0, 1).slerp(r0, lim * share * weight);
      this.setWorldQuat(bone, r.multiply(this.wquat(bone, Q[3])));
    }
  }

  // ---- layer 3: springs --------------------------------------------------------------------------
  _accel(key, p, dt, out) {
    // finite differences are noisy at uneven frame rates: low-pass the velocity and the acceleration
    const T = this.T, d = Math.max(dt, 1e-3), k = 1 - Math.exp(-d * 30), sv = this._s.v;
    let h = this.hist[key];
    if (!h) h = this.hist[key] = { p: p.clone(), v: new T.Vector3(), a: new T.Vector3(), fresh: false };
    else if (h.fresh) { h.p.copy(p); h.v.set(0, 0, 0); h.a.set(0, 0, 0); h.fresh = false; } // after resetSprings: as a new entry
    const v = sv[4].copy(p).sub(h.p).divideScalar(d);
    const vf = sv[5].copy(h.v).lerp(v, k);
    const a = v.copy(vf).sub(h.v).divideScalar(d);
    h.a.lerp(a, k);
    h.p.copy(p); h.v.copy(vf);
    return out.copy(h.a);
  }
  resetSprings() {
    for (const key in this.hist) this.hist[key].fresh = true;
    for (const side of ['L', 'R']) for (const s of this.spring[side]) { s.x[0] = s.x[1] = 0; s.v[0] = s.v[1] = 0; }
    const t = this.spring.tail; t.x[0] = t.x[1] = 0; t.v[0] = t.v[1] = 0;
  }
  _step(s, drive, hz, zeta, gain, dt) {
    const w = 2 * Math.PI * hz, k = w * w, c = 2 * zeta * w, n = 4, h = Math.min(dt, 0.05) / n, cl = this.opts.earClampDeg;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const acc = gain * k * drive[j] - k * s.x[j] - c * s.v[j];
      s.v[j] += acc * h; s.x[j] = Math.max(-cl, Math.min(cl, s.x[j] + s.v[j] * h));
    }
  }
  springs(dt) {
    const B = this.bones, o = this.opts, D2R = Math.PI / 180, { v, q: Q, e } = this._s;
    const hq = this.wquat(B.head, Q[0]).invert();
    for (const side of ['L', 'R']) {
      const k = side === 'L' ? 1 : -1;
      const a = this._accel('ear' + side, this.wpos(B[`ear${side}0`], v[0]), dt, v[1]).applyQuaternion(hq).divideScalar(9.81);
      // head local (glTF bone frame = Blender bone frame): X left, Y up, Z front
      const drive = [-k * a.x + 0.35 * a.y, a.z + 0.55 * a.y];
      for (let i = 0; i < 3; i++) {
        const s = this.spring[side][i];
        this._step(s, drive, o.earHz[i], o.earZeta, o.earGainDeg, dt);
        e.set(-s.x[1] * D2R, 0, -k * s.x[0] * D2R, 'ZYX');
        B[`ear${side}${i}`].quaternion.multiply(Q[1].setFromEuler(e));
      }
    }
    if (B.tail) {
      const a = this._accel('tail', this.wpos(B.tail, v[0]), dt, v[1]).applyQuaternion(this.wquat(B.hips, Q[2]).invert()).divideScalar(9.81);
      const s = this.spring.tail;
      this._step(s, [a.x, a.y], o.tailHz, 0.3, 8.0, dt);
      B.tail.quaternion.multiply(Q[1].setFromEuler(e.set(-s.x[1] * 1.5 * D2R, 0, s.x[0] * 1.5 * D2R, 'ZYX')));
    }
  }

  apply(dt, { clip, time = 0, contactTarget = null, handTargets = null, lookTarget = null, warp = true, look = true, springs = true } = {}) {
    this.snapshot();                         // the mixer's output, restored before the next mixer.update
    this._lastClip = clip;
    this.model.updateMatrixWorld(true);
    let err = 0;
    this.lastGuard = 0;
    if (warp && clip && contactTarget && this.meta.clips[clip]) err = this.warp(clip, time, contactTarget);
    else this.lastWarp = 0;
    if (warp && clip && handTargets && this.meta.clips[clip]) {
      for (const h of handTargets) err = Math.max(err, this.warpHand(clip, time, h.hand || 'R', h.event, h.target, h.pre, h.post));
    }
    if (look && lookTarget) this.look(lookTarget, this.opts.lookWeight);
    if (this.opts.bodyGuard && this._trunk.length && (this.opts.bodyGuardAlways || this.lastWarp > 0 || (warp && handTargets))) this._guardPaws();
    if (springs && this.opts.springs) this.springs(dt);
    this.model.updateMatrixWorld(true);
    return err;
  }

  // The sweet spot of the prop in world space (for debugging and for the sim's contact test).
  sweetSpot(prop = 'racquet') {
    const T = this.T, s = this.bones.hand_R_prop;
    return s.localToWorld(new T.Vector3(0, prop === 'bat' ? 0.34 : 0.48, 0));   // the junior bat (art/scout BAT_SCALE 0.68)
  }
}
