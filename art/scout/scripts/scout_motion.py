"""Scout motion engine: sport clips from biomechanical controls, solved and baked per frame.

A clip is data (see scout_clips.py): a list of keys at frames, each key setting any of these controls.
Positions are in metres in clip space (Scout starts at the origin facing -Y; +X is his left).

  footL / footR  (x, y, heading, heel, air, toe)  ball of the foot on the ground; heading in degrees
                 (0 = Scout's front, + = toward +X); heel lift and toe bend in degrees; air = foot lift (m)
  w              weight share on the right foot (0 = all on the left, 1 = all on the right)
  crouch         how far the hips drop below standing (m); negative = rise (a hop)
  offset         (x, y) hips offset from the point between the ankles (lean over a foot, sit back)
  pelvis         (yaw, pitch, roll) in degrees; yaw + = turn to Scout's left; pitch + = tilt forward; roll + = right hip down
  trunk          (separation, bend, side) degrees relative to the pelvis: the hip-shoulder separation
                 (X-factor, + = shoulders further left), forward bend, side bend (+ = right shoulder down).
                 40 percent goes to the spine, 60 percent to the chest
  look           (x, y, z) the point the eyes follow (the ball)
  tilt           head roll in degrees
  grip           (x, y, z) racquet or bat socket centre in the right paw; shaft (x, y, z) socket +Y;
  shaft, face    face (x, y, z) socket +Z (the forehand face of a racquet, the face of a bat)
  pole           elbow hint for the right arm (the solver swivels from here to protect the wrist)
  two            (offset, on): the left paw on the handle at offset metres along the shaft, on = 0..1
  free, freeDir, freePole   left paw target, paw direction and elbow hint when it is not on the handle
  ears           (outL, backL, outR, backR) degrees added to the signature ear pose
  root           (x, y, yaw) root motion on the ground plane

Timing: keys are interpolated with monotone cubic curves (no overshoot). In the swing window the
pelvis and trunk tracks are read ahead of the arm (the proximal-to-distal lead of the kinetic chain).
After the body is solved, the ears and tail are simulated as damped springs and baked into the clip.
"""
import math
import re
import bpy
from mathutils import Vector as V, Matrix, Quaternion
import scout_params as P
import scout_rig as R
from scout_geo import pchip

FPS = 30
# the bones an upper-body layer keeps (clip['layer'] == 'upper'): the game plays it over a run or a stand
UPPER_BONES = {'chest', 'neck', 'head', 'headTop', 'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR', 'lowerArmL',
               'lowerArmR', 'lowerArmTwistL', 'lowerArmTwistR', 'handL', 'handR', 'handEndL', 'handEndR', 'hand_L_prop',
               'hand_R_prop'} | {'ear%s%d' % (s, i) for s in 'LR' for i in range(4)}
DIMS = dict(footL=6, footR=6, w=1, crouch=1, offset=2, pelvis=3, trunk=3, look=3, tilt=1, grip=3, shaft=3, face=3,
            pole=3, two=2, free=3, freeDir=3, freePole=3, ears=4, root=3, ftol=1)
SWEET = dict(racquet=0.48, bat=round(0.50 * P.BAT_SCALE, 3), none=0.0)   # sweet spot along the socket +Y (none: an empty paw)


def rest_defaults(rig):
    """Values for every control in the standing signature pose."""
    d = {}
    for side in ('L', 'R'):
        A0, B0, h0 = R.foot_rest(rig, side)
        d['foot' + side] = (B0.x, B0.y, h0, 0.0, 0.0, 0.0)
    d.update(w=(0.5,), crouch=(0.0,), offset=(0.0, 0.0), pelvis=(0.0, 0.0, 0.0), trunk=(0.0, 0.0, 0.0),
             look=(0.0, -6.0, 1.05), tilt=(0.0,), grip=(-0.31, -0.30, 0.54), shaft=(0.0, -1.0, -0.35),
             face=(1.0, 0.0, 0.0), pole=(-0.4, 0.6, -0.5), two=(0.0, 0.0), free=(0.306, -0.088, 0.536),
             freeDir=(0.05, -0.35, -1.0), freePole=(0.4, 0.6, -0.5), ears=(0.0, 0.0, 0.0, 0.0), root=(0.0, 0.0, 0.0), ftol=(90.0,))
    return d


class Tracks:
    def __init__(self, clip, defaults):
        self.n = clip['frames']
        self.loop = clip.get('loop', False)
        self.keys = {}
        for name in DIMS:
            ks = [(k['f'], tuple(k[name])) for k in clip['keys'] if name in k]
            if not ks:
                ks = [(0, tuple(defaults[name]))]
            self.keys[name] = sorted(ks)
        ch = clip.get('chain')
        self.window = ch['window'] if ch else None
        self.contact = clip.get('contact')
        self._build_rq(clip, defaults)
        self.state = {'R': None, 'L': None}      # last frame's arm choices (temporal coherence)
        self.cont = 1.0                           # continuity weight (raised between key poses)
        self.prop = clip.get('prop', 'racquet')
        self.lead = ch['lead'] if ch else {}

    def _build_rq(self, clip, defaults):
        """The racquet or bat orientation as one rotation track. Interpolating the shaft and face vectors one
        component at a time passes near zero between keys that differ by a large angle, and the normalized
        direction then swings frame to frame. Aligned quaternions on monotone curves turn smoothly instead."""
        fr = sorted({k['f'] for k in clip['keys'] if 'shaft' in k or 'face' in k})
        if not fr:
            fr = [0]
        qs, prev = [], None
        for f in fr:
            sh = V(self._sample_vec('shaft', f))
            fc = V(self._sample_vec('face', f))
            q = R.frame_from(sh, fc).to_quaternion()
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            qs.append((f, (q.w, q.x, q.y, q.z)))
            prev = q
        self.keys['rq'] = qs

    def _sample_vec(self, name, f):
        ks = self.keys[name]
        for t, v in ks:
            if t == f:
                return v
        return self.sample(name, f)

    def racquet(self, f):
        """(shaft, face) at frame f from the rotation track."""
        q = V(self.sample('rq', f))
        from mathutils import Quaternion as Q
        qq = Q((q[0], q[1], q[2], q[3])) if len(q) == 4 else Q()
        qq.normalize()
        M3 = qq.to_matrix()
        return M3.col[1].copy(), M3.col[2].copy()

    def sample(self, name, f):
        ks = self.keys[name]
        if len(ks) == 1:
            return ks[0][1]
        if self.window and name in self.lead:
            a, b = self.window
            ramp = min(1.0, max(0.0, (f - (a - 3)) / 3.0)) * min(1.0, max(0.0, ((b + 3) - f) / 3.0))
            f = f + self.lead[name] * ramp
        ts = [t for t, _ in ks]
        vs = [v for _, v in ks]
        if self.loop:
            n = self.n
            ts = [t - n for t in ts[-3:-1]] + ts + [t + n for t in ts[1:3]]
            vs = vs[-3:-1] + vs + vs[1:3]
            f = f % n
        return tuple(pchip(ts, [v[i] for v in vs], f) for i in range(len(vs[0])))


def heading_rot(deg):
    return Matrix.Rotation(math.radians(deg), 3, 'Z')


def solve_frame(rig, T, f, fixed=None, arms='solve'):
    """Pose the rig at frame f (0-based). Returns metrics for the frame.
    fixed: {'R': params, 'L': params} from the smoothed first pass, or None to search (with continuity)."""
    fixed = fixed or {}
    R.reset_pose(rig)
    rx, ry, ryaw = T.sample('root', f)
    root = rig.pose.bones['root']
    Mroot = Matrix.Translation(V((rx, ry, 0))) @ heading_rot(ryaw).to_4x4()
    root.matrix = Mroot @ rig.data.bones['root'].matrix_local
    R.upd()
    W = lambda p: Mroot @ V(p)
    Wd = lambda d: Mroot.to_3x3() @ V(d)
    feet = {}
    for side in ('L', 'R'):
        x, y, hd, heel, air, toe = T.sample('foot' + side, f)
        feet[side] = (W((x, y, 0.0)), hd + ryaw, heel, air, toe)
    # hips over the base of support
    wR = T.sample('w', f)[0]
    A = {}
    for side in ('L', 'R'):
        A0, B0, h0 = R.foot_rest(rig, side)
        b, hd, heel, air, toe = feet[side]
        A[side] = b + heading_rot(hd - h0) @ (A0 - B0)
    ox, oy = T.sample('offset', f)
    c = A['L'].lerp(A['R'], wR) + Wd((ox, oy, 0.0))
    H0 = rig.data.bones['hips'].head_local
    crouch = T.sample('crouch', f)[0]
    hip_pos = V((c.x, c.y, H0.z - crouch))
    yaw, pitch, roll = T.sample('pelvis', f)
    Rp = heading_rot(yaw + ryaw) @ R.rest_rot(rig, 'hips') @ Euler3(pitch, 0.0, roll)
    rig.pose.bones['hips'].matrix = Matrix.Translation(hip_pos) @ Rp.to_4x4()
    R.upd()
    sep, bend, side_b = T.sample('trunk', f)
    R.set_local(rig, 'spine', (0.4 * bend, 0.4 * sep, 0.4 * side_b))
    R.set_local(rig, 'chest', (0.6 * bend, 0.6 * sep, 0.6 * side_b))
    R.upd()
    R.look_at(rig, W(T.sample('look', f)), T.sample('tilt', f)[0])
    met = {}
    for side in ('L', 'R'):
        b, hd, heel, air, toe = feet[side]
        met['leg' + side] = R.solve_leg_full(rig, side, ball=(b.x, b.y), heading=hd, heel=heel, toe=toe, air=air)
    R.upd()
    if arms == 'skip':
        R.signature_ears(rig)
        oL, bL, oR, bR = T.sample('ears', f)
        add_ears(rig, 'L', oL, bL)
        add_ears(rig, 'R', oR, bR)
        R.upd()
        return met
    if arms == 'left':
        _solve_left(rig, T, f, met, W, Wd, fixed)
        R.signature_ears(rig)
        oL, bL, oR, bR = T.sample('ears', f)
        add_ears(rig, 'L', oL, bL)
        add_ears(rig, 'R', oR, bR)
        R.upd()
        return met
    # hitting arm (right paw holds the racquet or bat)
    sh_c, fc_c = T.racquet(f)
    grip, shaft, face = W(T.sample('grip', f)), Wd(sh_c), Wd(fc_c)
    ftol = T.sample('ftol', f)[0]
    sweet = None
    if T.contact is not None and f == T.contact:
        # at contact the racquet head (sweet spot) must be on the ball: keep it fixed, let the shaft and face move a little
        ftol = min(ftol, 20.0)
        sweet = grip + shaft.normalized() * SWEET[T.prop]
    met['armR'] = R.solve_arm_full(rig, 'R', grip=grip, shaft=shaft, face=face, pole=Wd(T.sample('pole', f)), face_tol=ftol,
                                   shaft_tol=28.0 if sweet is not None else 16.0, sweet=sweet, sweet_len=SWEET[T.prop],
                                   prev=dict(T.state['R'], w=T.cont) if T.state['R'] else None,
                                   fixed=None if sweet is not None else fixed.get('R'))
    T.state['R'] = met['armR']['params']
    _solve_left(rig, T, f, met, W, Wd, fixed)
    R.signature_ears(rig)
    oL, bL, oR, bR = T.sample('ears', f)
    add_ears(rig, 'L', oL, bL)
    add_ears(rig, 'R', oR, bR)
    R.upd()
    return met


def _solve_left(rig, T, f, met, W=None, Wd=None, fixed=None):
    fixed = fixed or {}
    if W is None:
        rx, ry, ryaw = T.sample('root', f)
        Mroot = Matrix.Translation(V((rx, ry, 0))) @ heading_rot(ryaw).to_4x4()
        W = lambda p: Mroot @ V(p)
        Wd = lambda d: Mroot.to_3x3() @ V(d)
    # left paw: on the handle, free, or a blend
    sh_c, fc_c = T.racquet(f)
    shaft, face = Wd(sh_c), Wd(fc_c)
    grip = W(T.sample('grip', f))
    off, on = T.sample('two', f)
    on = max(0.0, min(1.0, on))
    sh = shaft.normalized()
    gpaw = grip + sh * off
    free_p = W(T.sample('free', f))
    paw = free_p.lerp(gpaw, on)
    # the actual shaft and face after the right arm solved (the solver may roll the face)
    sm = rig.pose.bones['hand_R_prop'].matrix.to_3x3()
    a_sh, a_face = sm.col[1].normalized(), sm.col[2].normalized()
    if on >= 0.5:   # left paw on the handle; the left palm faces the other way
        gpaw = rig.pose.bones['hand_R_prop'].matrix.translation + a_sh * off
        paw = free_p.lerp(gpaw, on)
        met['armL'] = R.solve_arm_full(rig, 'L', grip=paw, shaft=a_sh, face=-a_face, pole=Wd(T.sample('freePole', f)), face_tol=90.0,
                                       shaft_tol=30.0,   # a mitten paw need not lie exactly along the handle
                                       prev=T.state['L'], fixed=fixed.get('L'))
    else:
        fd = Wd(T.sample('freeDir', f))
        met['armL'] = R.solve_arm_full(rig, 'L', paw=paw, hand_dir=fd, hand_rot=R.frame_from(fd, V((0, -1, 0.3))),
                                       pole=Wd(T.sample('freePole', f)), relaxed=True, prev=T.state['L'], fixed=fixed.get('L'))
    T.state['L'] = met['armL']['params']


def Euler3(x, y, z):
    from mathutils import Euler
    return Euler((math.radians(x), math.radians(y), math.radians(z)), 'XYZ').to_matrix()


EAR_W = (0.25, 0.35, 0.40)


def add_ears(rig, side, out, back, extra=None):
    k = 1 if side == 'L' else -1
    for i in range(3):
        pb = rig.pose.bones[f'ear{side}{i}']
        o, b = out * EAR_W[i], back * EAR_W[i]
        if extra is not None:
            o += extra[i][0]
            b += extra[i][1]
        q = Euler3(-b, 0.0, -k * o).to_quaternion()
        pb.rotation_quaternion = pb.rotation_quaternion @ q


# ---------------------------------------------------------------------------
# secondary motion: ears (three springs per ear, softer toward the tip) and the tail
# ---------------------------------------------------------------------------
EAR_HZ = (4.2, 3.4, 2.7)
EAR_ZETA = 0.32
EAR_GAIN_DEG = 7.0       # degrees of steady deflection per 1 g of head acceleration, per segment
EAR_CLAMP = 30.0


def spring_series(drive, hz, zeta, gain, loops=1):
    """drive: list of (a, b) accelerations per frame; returns list of (x, y) deflections (deg)."""
    w = 2 * math.pi * hz
    k, c = w * w, 2 * zeta * w
    n = len(drive)
    x = [0.0, 0.0]
    v = [0.0, 0.0]
    out = [None] * n
    sub = 8
    dt = 1.0 / (FPS * sub)
    for rep in range(loops):
        for i in range(n):
            for _ in range(sub):
                for j in range(2):
                    acc = gain * k * drive[i][j] - k * x[j] - c * v[j]
                    v[j] += acc * dt
                    x[j] += v[j] * dt
                    x[j] = max(-EAR_CLAMP, min(EAR_CLAMP, x[j]))
            out[i] = (x[0], x[1])
    return out


def smooth_params(chosen, loop, contact):
    """Smooth the arm choices (elbow swivel, face roll, shaft cone) over time with a 1-4-6-4-1 kernel.
    The search picks from a grid, so frame-to-frame choices can step; the smoothed values are continuous."""
    n = len(chosen)
    kern = (1, 4, 6, 4, 1)
    out = []
    for f in range(n):
        d = {}
        for arm in ('R', 'L'):
            p = {}
            for key in ('phi', 'roll', 'da', 'db', 'twist'):
                acc = wsum = 0.0
                for j, kw in enumerate(kern):
                    g = f + j - 2
                    if loop:
                        g %= n
                    elif g < 0 or g >= n:
                        continue
                    acc += kw * chosen[g][arm][key]
                    wsum += kw
                p[key] = acc / wsum
            d[arm] = p
        out.append(d)
    return out


def pose_frame(rig, T, f, qtracks, n, loop, keymet=None):
    """Body solved, arms interpolated from the key poses, left paw re-solved when it is on the handle."""
    met = solve_frame(rig, T, f, arms='skip')
    if f == 0:
        R.LAST_TWIST.update(L=None, R=None)
    for b, seq in qtracks.items():
        rig.pose.bones[b].rotation_quaternion = sample_q(seq, f, n, loop)
    R.upd()
    if not keymet:
        R.clamp_wrist(rig, 'R')
    if T.sample('two', f)[1] >= 0.95:   # fully on the handle: solve; leaving or joining: interpolate (no jump)
        _solve_left(rig, T, f, met)
    else:
        if not keymet:
            R.clamp_wrist(rig, 'L')
        met['armL'] = R.wrist_metrics(rig, 'L')
    met['armR'] = keymet['armR'] if keymet else R.wrist_metrics(rig, 'R')
    return met


ARM_BONES = {s: [f'shoulder{s}', f'upperArm{s}', f'lowerArm{s}', f'lowerArmTwist{s}', f'hand{s}'] for s in ('L', 'R')}


def sample_q(seq, f, n, loop):
    """Monotone cubic through hemisphere-aligned quaternions at key frames (normalized)."""
    ts = [t for t, _ in seq]
    vs = [v for _, v in seq]
    if len(seq) == 1:
        q = Quaternion(vs[0])
    else:
        if loop:
            ts = [t - n for t in ts[-3:-1]] + ts + [t + n for t in ts[1:3]]
            vs = vs[-3:-1] + vs + vs[1:3]
            f = f % n
        q = Quaternion(tuple(pchip(ts, [v[i] for v in vs], f) for i in range(4)))
    q.normalize()
    return q


def bake_clip(rig, clip, defaults):
    """Solve the key frames (and contact) with the full solvers, then build every frame: the body and legs
    are solved per frame (smooth inputs, unique analytic IK, feet planted); the arms are interpolated between
    the solved key poses as joint rotations (the way an animator keys a swing), so the racquet follows a
    smooth arc and cannot twitch; a left paw on the handle is re-solved each frame so it stays on the handle.
    Then the ears and tail are simulated and the action is keyed."""
    T = Tracks(clip, defaults)
    n = clip['frames']
    loop = clip.get('loop', False)
    keyf = sorted({k['f'] for k in clip['keys'] if 0 <= k['f'] < n} | ({T.contact} if T.contact is not None else set()))
    keyq, keymet = {}, {}
    T.cont = 5.0   # neighbouring key poses should share an arm configuration whenever the wrist allows it
    for _ in range(2 if loop else 1):
        for f in keyf:
            keymet[f] = solve_frame(rig, T, f)
            keyq[f] = {b: rig.pose.bones[b].rotation_quaternion.copy() for s in ('L', 'R') for b in ARM_BONES[s]}
    qtracks = {}
    for b in ARM_BONES['L'] + ARM_BONES['R']:
        seq, prev = [], None
        for f in keyf:
            q = keyq[f][b].copy()
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            seq.append((f, (q.w, q.x, q.y, q.z)))
            prev = q
        qtracks[b] = seq
    T.cont = 1.0
    T.state = {'R': None, 'L': None}
    if loop:   # settle the left-paw continuity state over one loop first
        for f in range(n):
            pose_frame(rig, T, f, qtracks, n, loop)

    act = R.new_action(rig, clip['name'])
    ear_pts = {'L': [], 'R': []}
    ear_rot = {'L': [], 'R': []}
    tail_pts, tail_rot = [], []
    mets = []
    for f in range(n):
        mets.append(pose_frame(rig, T, f, qtracks, n, loop, keymet.get(f)))
        for side in ('L', 'R'):
            m_ = rig.pose.bones[f'ear{side}0'].matrix
            ear_pts[side].append(m_.translation.copy())
            ear_rot[side].append(rig.pose.bones['head'].matrix.to_3x3())
        tm = rig.pose.bones['tail'].matrix
        tail_pts.append(tm.translation.copy())
        tail_rot.append(rig.pose.bones['hips'].matrix.to_3x3())

    def accel(pts, i):
        if loop:
            a, b, c = pts[(i - 1) % n], pts[i], pts[(i + 1) % n]
        else:
            a, b, c = pts[max(i - 1, 0)], pts[i], pts[min(i + 1, n - 1)]
        return (a - 2 * b + c) * (FPS * FPS)

    springs = {}
    for side in ('L', 'R'):
        k = 1 if side == 'L' else -1
        drive = []
        for i in range(n):
            a = ear_rot[side][i].transposed() @ accel(ear_pts[side], i)   # head local: X left, Y up, Z front
            drive.append(((-k * a.x + 0.35 * a.y) / 9.81, (a.z + 0.55 * a.y) / 9.81))
        springs[side] = [spring_series(drive, hz, EAR_ZETA, EAR_GAIN_DEG, loops=3 if loop else 1) for hz in EAR_HZ]
    tdrive = []
    for i in range(n):
        a = tail_rot[i].transposed() @ accel(tail_pts, i)
        tdrive.append((a.x / 9.81, a.y / 9.81))
    tail = spring_series(tdrive, 3.0, 0.3, 8.0, loops=3 if loop else 1)
    T.state = {'R': None, 'L': None}
    if loop:
        for f in range(n):
            pose_frame(rig, T, f, qtracks, n, loop)
    for f in range(n):
        pose_frame(rig, T, f, qtracks, n, loop)
        for side in ('L', 'R'):
            k = 1 if side == 'L' else -1
            for i in range(3):
                o, b = springs[side][i][f]
                pb = rig.pose.bones[f'ear{side}{i}']
                pb.rotation_quaternion = pb.rotation_quaternion @ Euler3(-b, 0.0, -k * o).to_quaternion()
        to, tu = tail[f]
        R.set_local(rig, 'tail', (-tu * 1.5, 0, to * 1.5))
        R.upd()
        R.key_all(rig, f + 1)
    # metrics
    def mx(key, arm):
        return max(abs(m[arm][key]) for m in mets)
    meta = dict(frames=n, loop=loop, face=clip.get('face', 'neutral'), sport=clip.get('sport'), prop=clip.get('prop', 'racquet'),
                notes=clip.get('notes', ''))
    if clip.get('games'):   # games that load this clip when it is not the clip's own sport (export_split.py)
        meta['games'] = clip['games']
    if clip.get('speed'):   # ground speed of a locomotion cycle (Scout metres per second at 1.0x scale)
        meta['speed'] = clip['speed']
    if clip.get('root_yaw_deg'):   # total turn of the root over the clip (the turn at the crease)
        meta['root_yaw_deg'] = clip['root_yaw_deg']
    if 'contact' in clip:
        f = clip['contact']
        pose_frame(rig, T, f, qtracks, n, loop)
        sock = rig.pose.bones['hand_R_prop'].matrix
        ss = sock.translation + sock.to_3x3() @ V((0, SWEET[meta['prop']], 0))
        meta['contact'] = f + 1
        meta['contact_time'] = round((f + 1) / FPS, 5)   # the glTF clock: Blender frame / fps
        meta['contact_point_blender'] = [round(x, 4) for x in ss]
        meta['contact_point_gltf'] = [round(ss.x, 4), round(ss.z, 4), round(-ss.y, 4)]
    if clip.get('events'):   # named moments that are not a bat or racquet contact (the ball passing, a release)
        meta['events'] = {}
        for name, f in clip['events'].items():
            pose_frame(rig, T, f, qtracks, n, loop)
            ev = dict(frame=f + 1, time=round((f + 1) / FPS, 5))
            for side in ('R', 'L'):   # paw sockets at the event, for the runtime's hand targets (catch, throw, release)
                p = rig.pose.bones['hand_%s_prop' % side].matrix.translation
                ev['hand_%s_gltf' % side] = [round(p.x, 4), round(p.z, 4), round(-p.y, 4)]
            meta['events'][name] = ev
    meta['metrics'] = dict(
        wrist_flex_max=mx('flex', 'armR'), wrist_dev_max=mx('dev', 'armR'), forearm_twist_max=mx('twist', 'armR'),
        grip_err_max_cm=round(100 * mx('grip_err', 'armR'), 1), left_paw_err_max_cm=round(100 * mx('grip_err', 'armL'), 1),
        left_wrist_flex_max=mx('flex', 'armL'), reach_max=mx('reach', 'armR'), wrist_want_over_max=mx('want_over', 'armR'), clamped_frames=sum(1 for m in mets if m['armR']['clamped'] or m['armL']['clamped']),
        knee_max=max(max(m['legL']['knee'], m['legR']['knee']) for m in mets),
        foot_err_max_cm=round(100 * max(max(m['legL']['foot_err'], m['legR']['foot_err']) for m in mets), 1))
    meta['per_frame'] = [dict(f=i + 1, R=(m['armR']['flex'], m['armR']['dev'], m['armR']['twist']), over=m['armR']['want_over'],
                              roll=m['armR']['roll'], reach=m['armR']['reach'], grip_err=m['armR']['grip_err'],
                              L=(m['armL']['flex'], m['armL']['dev'], m['armL']['twist'], m['armL']['want_over'], m['armL']['grip_err']),
                              kneeL=m['legL']['knee'], kneeR=m['legR']['knee'], heelL=m['legL']['heel'], heelR=m['legR']['heel'],
                              footerr=(m['legL']['foot_err'], m['legR']['foot_err']))
                         for i, m in enumerate(mets)]
    if clip.get('layer') == 'upper':   # an upper-body layer the game plays over a run or a stand: the chest and up only
        meta['layer'] = 'upper'
        fcs = getattr(act, 'fcurves', None)
        if fcs is None:   # Blender 5: an action's curves live in its channel bag
            fcs = act.layers[0].strips[0].channelbags[0].fcurves
        for fc in list(fcs):
            mm = re.match(r'pose\.bones\["([^"]+)"\]', fc.data_path)
            if mm and mm.group(1) not in UPPER_BONES:
                fcs.remove(fc)
    return meta
