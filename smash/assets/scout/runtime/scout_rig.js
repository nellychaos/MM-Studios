// Scout runtime rig layer for three.js (Scout Smash and Scout Sixes).
//
// The clips in scout.glb are sport-accurate but fixed. A game must hit the ball where its sim says
// the ball is, keep the eyes on the ball, and move the ears when the player runs. This module does
// that on top of THREE.AnimationMixer, every frame, in this order:
//
//   rt.restore()                     before mixer.update(dt): bind pose (the exporter drops constant tracks)
//   mixer.update(dt)
//   rt.apply(dt, { clip, time, contactTarget, lookTarget })
//
// Layers in apply():
//   1. contact warp: near the clip's contact frame, move the racquet or bat sweet spot onto
//      contactTarget. The hips take part of the offset (feet stay planted by leg IK), the arm takes
//      the rest (two-bone IK, racquet orientation kept). Weight is a bell around contact.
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
    this.opts = Object.assign({ hipShare: 0.35, maxWarp: 0.45, pre: 0.30, post: 0.20, lookWeight: 1.0,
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
  }

  restore() {
    for (const [n, b] of Object.entries(this.bones)) {
      const r = this.bind[n];
      b.position.copy(r.p); b.quaternion.copy(r.q); b.scale.copy(r.s);
    }
  }

  // ---- helpers ------------------------------------------------------------------------------
  wpos(b, out) { return b.getWorldPosition(out || new this.T.Vector3()); }
  wquat(b, out) { return b.getWorldQuaternion(out || new this.T.Quaternion()); }
  setWorldQuat(b, qWorld) {
    const pq = b.parent.getWorldQuaternion(new this.T.Quaternion());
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
    const tc = (clipMeta.contact - 1) / (this.meta.fps || 30);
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
    const handR0 = this.wpos(B.handR), handL0 = this.wpos(B.handL);
    const feet = ['L', 'R'].map(s => ({ s, p: this.wpos(B['foot' + s]), q: this.wquat(B['foot' + s]), knee: this.wpos(B['shin' + s]) }));
    // hips take a share (lower for a low ball, lean toward a wide ball); feet stay planted
    const hip = B.hips;
    const hp = this.wpos(hip).add(D.clone().multiplyScalar(this.opts.hipShare * w));
    hip.position.copy(hip.parent.worldToLocal(hp));
    hip.updateMatrixWorld(true);
    for (const f of feet) {
      const th = B['thigh' + f.s], sh = B['shin' + f.s], ft = B['foot' + f.s];
      const pole = f.knee.clone().sub(this.wpos(th));
      this.solveTwoBone(th, sh, ft, f.p, pole);
      this.setWorldQuat(ft, f.q);
    }
    // the arm reaches the rest, keeping the racquet orientation
    const tR = handR0.clone().add(D.clone().multiplyScalar(w));
    const err = this.solveTwoBone(B.upperArmR, B.lowerArmR, B.handR, tR, this.wpos(B.lowerArmR).sub(this.wpos(B.upperArmR)));
    if (twoHanded) {
      const tL = handL0.clone().add(D.clone().multiplyScalar(w));
      this.solveTwoBone(B.upperArmL, B.lowerArmL, B.handL, tL, this.wpos(B.lowerArmL).sub(this.wpos(B.upperArmL)));
    }
    return err;
  }

  // ---- layer 2: eyes on the ball --------------------------------------------------------------
  look(targetWorld, weight = 1) {
    const T = this.T, B = this.bones;
    if (!targetWorld || weight <= 0) return;
    const maxDeg = 70;
    for (const [bone, share] of [[B.neck, 0.35], [B.head, 1.0]]) {
      const q = this.wquat(B.head);
      const fwd = new T.Vector3(0, 0, 1).applyQuaternion(q);          // the face points along head +Z
      const eye = this.wpos(B.head).add(new T.Vector3(0, 0.12, 0.12).applyQuaternion(q));
      const d = targetWorld.clone().sub(eye).normalize();
      let r = new T.Quaternion().setFromUnitVectors(fwd, d);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(r.w)));
      const lim = Math.min(ang, maxDeg * Math.PI / 180) / Math.max(ang, 1e-6);
      r = new T.Quaternion().slerp(r, lim * share * weight);
      this.setWorldQuat(bone, r.multiply(this.wquat(bone)));
    }
  }

  // ---- layer 3: springs --------------------------------------------------------------------------
  _accel(key, p, dt) {
    const h = this.hist[key] || (this.hist[key] = { p: p.clone(), v: new this.T.Vector3() });
    const v = p.clone().sub(h.p).divideScalar(Math.max(dt, 1e-3));
    const a = v.clone().sub(h.v).divideScalar(Math.max(dt, 1e-3));
    h.p.copy(p); h.v.copy(v);
    return a;
  }
  _step(s, drive, hz, zeta, gain, dt) {
    const w = 2 * Math.PI * hz, k = w * w, c = 2 * zeta * w, n = 4, h = Math.min(dt, 0.05) / n, cl = this.opts.earClampDeg;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const acc = gain * k * drive[j] - k * s.x[j] - c * s.v[j];
      s.v[j] += acc * h; s.x[j] = Math.max(-cl, Math.min(cl, s.x[j] + s.v[j] * h));
    }
  }
  springs(dt) {
    const T = this.T, B = this.bones, o = this.opts, D2R = Math.PI / 180;
    const hq = this.wquat(B.head).invert();
    for (const side of ['L', 'R']) {
      const k = side === 'L' ? 1 : -1;
      const a = this._accel('ear' + side, this.wpos(B[`ear${side}0`]), dt).applyQuaternion(hq).divideScalar(9.81);
      // head local (glTF bone frame = Blender bone frame): X left, Y up, Z front
      const drive = [-k * a.x + 0.35 * a.y, a.z + 0.55 * a.y];
      for (let i = 0; i < 3; i++) {
        const s = this.spring[side][i];
        this._step(s, drive, o.earHz[i], o.earZeta, o.earGainDeg, dt);
        const e = new T.Euler(-s.x[1] * D2R, 0, -k * s.x[0] * D2R, 'ZYX');
        B[`ear${side}${i}`].quaternion.multiply(new T.Quaternion().setFromEuler(e));
      }
    }
    if (B.tail) {
      const a = this._accel('tail', this.wpos(B.tail), dt).applyQuaternion(this.wquat(B.hips).invert()).divideScalar(9.81);
      const s = this.spring.tail;
      this._step(s, [a.x, a.y], o.tailHz, 0.3, 8.0, dt);
      B.tail.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(-s.x[1] * 1.5 * D2R, 0, s.x[0] * 1.5 * D2R, 'ZYX')));
    }
  }

  apply(dt, { clip, time = 0, contactTarget = null, lookTarget = null, warp = true, look = true, springs = true } = {}) {
    this.model.updateMatrixWorld(true);
    let err = 0;
    if (warp && clip && contactTarget && this.meta.clips[clip]) err = this.warp(clip, time, contactTarget);
    else this.lastWarp = 0;
    if (look && lookTarget) this.look(lookTarget, this.opts.lookWeight);
    if (springs && this.opts.springs) this.springs(dt);
    this.model.updateMatrixWorld(true);
    return err;
  }

  // The sweet spot of the prop in world space (for debugging and for the sim's contact test).
  sweetSpot(prop = 'racquet') {
    const T = this.T, s = this.bones.hand_R_prop;
    return s.localToWorld(new T.Vector3(0, prop === 'bat' ? 0.50 : 0.48, 0));
  }
}
