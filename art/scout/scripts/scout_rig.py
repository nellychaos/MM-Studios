"""Scout armature, weights, pose helpers and the test clips.

Bone names follow the Sixes BONE_MAP.md. New bones: hand_L_prop, hand_R_prop, tail.
Roll convention: every bone's local Z points to Scout's front (-Y) where it can; feet and toes
point Z up; prop sockets point Z along the palm normal (the forehand face of a racquet).
So for spine bones: local X = Scout's left, Y = up, Z = forward.
"""
import math
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler
import scout_params as P
import scout_geo as G

V = Vector


def mir(p, k):
    return V((p[0] * k, p[1], p[2]))


def foot_points(k):
    yaw = P.FOOT_YAW
    f = V((math.sin(yaw) * k, -math.cos(yaw), 0))
    A = V((P.ANKLE[0] * k, P.ANKLE[1], 0.0))
    ball = A + f * P.FOOT_BALL
    toe = A + f * 0.190
    return V((A.x, A.y, P.ANKLE[2])), V((ball.x, ball.y, 0.030)), V((toe.x, toe.y, 0.026)), f


def grip_rest(k):
    """Rest orientation of a prop socket: grip axis forward and a little down, face normal toward the body."""
    y = V((0.0, -1.0, -0.35)).normalized()
    z = V((-k, 0.0, 0.0))
    return y, z


def bone_table():
    """name -> (head, tail, parent, deform, roll_vector)."""
    fwd, up = V((0, -1, 0)), V((0, 0, 1))
    T = {}
    T['root'] = (V((0, 0, 0)), V((0, 0, 0.10)), None, False, fwd)
    T['hips'] = (V((0, 0.010, 0.400)), V((0, 0.010, 0.560)), 'root', True, fwd)
    T['spine'] = (V((0, 0.010, 0.560)), V((0, 0.008, 0.720)), 'hips', True, fwd)
    T['chest'] = (V((0, 0.008, 0.720)), V((0, 0.004, 0.905)), 'spine', True, fwd)
    T['neck'] = (V((0, 0.004, 0.905)), V((0, -0.004, 0.985)), 'chest', True, fwd)
    T['head'] = (V((0, -0.004, 0.985)), V((0, 0.0, 1.300)), 'neck', True, fwd)
    T['headTop'] = (V((0, 0.0, 1.300)), V((0, 0.0, 1.360)), 'head', False, fwd)
    T['tail'] = (V((0, 0.200, 0.262)), V((0, 0.300, 0.262)), 'hips', True, up)
    for side, k in (('L', 1), ('R', -1)):
        e = [G.ear_point(side, s) for s in P.EAR_BONE_S]
        tip_dir = (e[3] - e[2]).normalized()
        T[f'ear{side}0'] = (e[0], e[1], 'head', True, fwd)
        T[f'ear{side}1'] = (e[1], e[2], f'ear{side}0', True, fwd)
        T[f'ear{side}2'] = (e[2], e[3], f'ear{side}1', True, fwd)
        T[f'ear{side}3'] = (e[3], e[3] + tip_dir * 0.04, f'ear{side}2', False, fwd)
        sh = mir(P.SHOULDER, k)
        T[f'shoulder{side}'] = (V((0.045 * k, 0.004, 0.850)), sh, 'chest', True, fwd)
        T[f'upperArm{side}'] = (sh, mir(P.ELBOW, k), f'shoulder{side}', True, fwd)
        T[f'lowerArm{side}'] = (mir(P.ELBOW, k), mir(P.WRIST, k), f'upperArm{side}', True, fwd)
        T[f'hand{side}'] = (mir(P.WRIST, k), mir(P.PAW_TIP, k), f'lowerArm{side}', True, fwd)
        tip_d = (mir(P.PAW_TIP, k) - mir(P.WRIST, k)).normalized()
        T[f'handEnd{side}'] = (mir(P.PAW_TIP, k), mir(P.PAW_TIP, k) + tip_d * 0.04, f'hand{side}', False, fwd)
        gy, gz = grip_rest(k)
        pc = mir(P.PAW_CENTRE, k)
        T[f'hand_{side}_prop'] = (pc, pc + gy * 0.08, f'hand{side}', False, gz)
        ank, ball, toe, f = foot_points(k)
        T[f'thigh{side}'] = (mir(P.HIP, k), mir(P.KNEE, k), 'hips', True, fwd)
        T[f'shin{side}'] = (mir(P.KNEE, k), ank, f'thigh{side}', True, fwd)
        T[f'foot{side}'] = (ank, ball, f'shin{side}', True, up)
        T[f'toe{side}'] = (ball, toe, f'foot{side}', True, up)
    return T


def ordered_names(T):
    out, seen = [], set()

    def add(n):
        if n in seen:
            return
        p = T[n][2]
        if p:
            add(p)
        seen.add(n)
        out.append(n)
    for n in T:
        add(n)
    return out


def build_armature():
    T = bone_table()
    ad = bpy.data.armatures.new('Scout_Rig')
    ad.display_type = 'STICK'
    ob = bpy.data.objects.new('Scout_Rig', ad)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n in ordered_names(T):
        h, t, p, d, rv = T[n]
        b = ad.edit_bones.new(n)
        b.head, b.tail = h, t
        b.use_deform = d
        b.align_roll(rv)
        if p:
            b.parent = eb[p]
            b.use_connect = False
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


# ---------------------------------------------------------------------------
# weights
# ---------------------------------------------------------------------------
ARM_BONES = ['chest', 'shoulder{s}', 'upperArm{s}', 'lowerArm{s}', 'hand{s}']
LEG_BONES = ['hips', 'thigh{s}', 'shin{s}', 'foot{s}', 'toe{s}']
CORE_BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR',
              'thighL', 'thighR']


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (a + ab * t - p).length


def envelope_weights(co, bones, T, power=6.0):
    ws = {}
    for n in bones:
        h, t = T[n][0], T[n][1]
        d = max(seg_dist(co, h, t), 0.004)
        ws[n] = 1.0 / d ** power
    s = sum(ws.values())
    return {n: w / s for n, w in ws.items()}


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def weight_body(body, rig):
    """Bone heat for the core, arms and legs, then masks per region; ears and tail by hand."""
    T = bone_table()
    me = body.data
    reg = me.attributes['region'].data
    ear_s = me.attributes['ear_s'].data
    # 1. bone heat with only the body bones deforming
    keep = {b.name: b.use_deform for b in rig.data.bones}
    for b in rig.data.bones:
        if b.name.startswith('ear') or b.name == 'tail':
            b.use_deform = False
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for b in rig.data.bones:
        b.use_deform = keep[b.name]
    vg = {g.name: g for g in body.vertex_groups}
    for n in T:
        if T[n][3] and n not in vg:
            vg[n] = body.vertex_groups.new(name=n)
    idx_name = {g.index: g.name for g in body.vertex_groups}

    def setw(v, wd):
        for g in list(v.groups):
            body.vertex_groups[g.group].remove([v.index])
        tot = sum(wd.values())
        for n, w in sorted(wd.items(), key=lambda x: -x[1])[:4]:
            if w / tot > 1e-3:
                vg[n].add([v.index], w / tot, 'REPLACE')

    failed = 0
    for v in me.vertices:
        r = reg[v.index].value
        co = v.co
        cur = {idx_name[g.group]: g.weight for g in v.groups if g.weight > 1e-4}
        if r in (G.REG_EAR_L, G.REG_EAR_R):
            side = 'L' if r == G.REG_EAR_L else 'R'
            s = ear_s[v.index].value
            b = P.EAR_BONE_S
            w = {'head': 1 - smoothstep(-0.030, 0.012, s)}
            w0 = smoothstep(-0.030, 0.012, s) * (1 - smoothstep(b[1] - 0.035, b[1] + 0.035, s))
            w1 = smoothstep(b[1] - 0.035, b[1] + 0.035, s) * (1 - smoothstep(b[2] - 0.035, b[2] + 0.035, s))
            w2 = smoothstep(b[2] - 0.035, b[2] + 0.035, s)
            w.update({f'ear{side}0': w0, f'ear{side}1': w1, f'ear{side}2': w2})
            setw(v, {n: x for n, x in w.items() if x > 1e-4})
            continue
        if r == G.REG_TAIL:
            setw(v, {'tail': 1.0})
            continue
        if r in (G.REG_ARM_L, G.REG_ARM_R):
            s = 'L' if r == G.REG_ARM_L else 'R'
            allowed = [b.format(s=s) for b in ARM_BONES]
        elif r in (G.REG_LEG_L, G.REG_LEG_R):
            s = 'L' if r == G.REG_LEG_L else 'R'
            allowed = [b.format(s=s) for b in LEG_BONES]
        else:
            allowed = ['hips', 'spine', 'chest', 'neck', 'head']
            if co.z > 0.70 and abs(co.x) > 0.08:
                allowed += ['shoulderL', 'upperArmL'] if co.x > 0 else ['shoulderR', 'upperArmR']
            if co.z < 0.36:
                allowed += ['thighL'] if co.x > 0 else ['thighR']
                if abs(co.x) < 0.06:
                    allowed += ['thighR'] if co.x > 0 else ['thighL']
            if co.z >= 1.005:
                allowed = ['head']
        w = {n: x for n, x in cur.items() if n in allowed}
        if sum(w.values()) < 1e-3:
            failed += 1
            w = envelope_weights(co, allowed, T)
        setw(v, w)
    return failed


# ---------------------------------------------------------------------------
# pose helpers (armature object at the origin, identity transform)
# ---------------------------------------------------------------------------
def upd():
    bpy.context.view_layer.update()


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    upd()


def set_local(rig, name, euler_deg=(0, 0, 0), loc=None):
    pb = rig.pose.bones[name]
    pb.rotation_quaternion = Euler([math.radians(a) for a in euler_deg], 'XYZ').to_quaternion()
    if loc is not None:
        pb.location = loc


def set_world_rot(rig, name, R3):
    pb = rig.pose.bones[name]
    head = pb.matrix.translation.copy()
    pb.matrix = Matrix.Translation(head) @ R3.to_4x4()
    upd()


def frame_from(y, z_hint):
    y = y.normalized()
    z = (z_hint - y * z_hint.dot(y))
    if z.length < 1e-6:
        z = V((0, 0, 1)) - y * y.z
    z.normalize()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()


def two_bone(S, Tg, l1, l2, pole):
    d = Tg - S
    L = max(min(d.length, (l1 + l2) * 0.999), abs(l1 - l2) * 1.001 + 1e-4)
    dn = d.normalized()
    a = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(l1 * l1 - a * a, 0.0))
    p = pole - dn * pole.dot(dn)
    p.normalize()
    E = S + dn * a + p * h
    return E, S + dn * L


def rest_rot(rig, name):
    return rig.data.bones[name].matrix_local.to_3x3()


def solve_arm(rig, side, paw_target, grip_dir=None, face_dir=None, pole=None, hand_dir=None):
    """Place the paw centre at paw_target. With grip_dir/face_dir, orient the prop socket (racquet).
    Otherwise orient the hand along hand_dir (or keep it straight)."""
    k = 1 if side == 'L' else -1
    up, lo, ha, pr = f'upperArm{side}', f'lowerArm{side}', f'hand{side}', f'hand_{side}_prop'
    bones = rig.data.bones
    l1 = (bones[up].tail_local - bones[up].head_local).length
    l2 = (bones[lo].tail_local - bones[lo].head_local).length
    Rh_rest = rest_rot(rig, ha)
    off_local = Rh_rest.inverted() @ (mir(P.PAW_CENTRE, k) - mir(P.WRIST, k))
    if grip_dir is not None:
        Rs = frame_from(V(grip_dir), V(face_dir))
        Rrel = Rh_rest.inverted() @ rest_rot(rig, pr)
        Rh = Rs @ Rrel.inverted()
    else:
        Rh = None
    S = rig.pose.bones[up].matrix.translation.copy()
    if Rh is not None:
        wrist_t = V(paw_target) - Rh @ off_local
    else:
        wrist_t = V(paw_target) - (V(hand_dir).normalized() if hand_dir else V((0, 0, -1))) * off_local.length
    E, W = two_bone(S, wrist_t, l1, l2, V(pole) if pole else V((0.4 * k, 0.6, -0.5)))
    upper_dir, fore_dir = (E - S).normalized(), (W - E).normalized()
    zh = fore_dir - upper_dir * fore_dir.dot(upper_dir)
    if zh.length < 1e-3:
        zh = V((0, -1, 0))
    zh.normalize()
    Ru = frame_from(upper_dir, zh)
    set_world_rot(rig, up, Ru)
    xh = Ru.col[0]
    Rf = Matrix((xh, fore_dir, xh.cross(fore_dir))).transposed()
    set_world_rot(rig, lo, Rf)
    if Rh is None:
        hd = V(hand_dir).normalized() if hand_dir else fore_dir
        Rh = frame_from(hd, Rf.col[2])
    set_world_rot(rig, ha, Rh)
    bend = math.degrees(fore_dir.angle(Rh.col[1]))
    return bend


def solve_leg(rig, side, ankle_target=None, pole=None, foot_yaw=0.0):
    k = 1 if side == 'L' else -1
    th, sh, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
    bones = rig.data.bones
    l1 = (bones[th].tail_local - bones[th].head_local).length
    l2 = (bones[sh].tail_local - bones[sh].head_local).length
    S = rig.pose.bones[th].matrix.translation.copy()
    A = V(ankle_target) if ankle_target is not None else bones[sh].tail_local.copy()
    E, W = two_bone(S, A, l1, l2, V(pole) if pole else V((0.25 * k, -1.0, 0.0)))
    td, sd = (E - S).normalized(), (W - E).normalized()
    Rt = frame_from(td, V((0, -1, 0)))
    set_world_rot(rig, th, Rt)
    Rs = frame_from(sd, V((0, -1, 0)))
    set_world_rot(rig, sh, Rs)
    Rf = Matrix.Rotation(foot_yaw, 3, 'Z') @ rest_rot(rig, ft)
    set_world_rot(rig, ft, Rf)


def ear_pose(rig, side, out_deg=(0, 0, 0), back_deg=(0, 0, 0)):
    k = 1 if side == 'L' else -1
    for i in range(3):
        set_local(rig, f'ear{side}{i}', (-back_deg[i], 0, -k * out_deg[i]))


def signature_ears(rig, extra=None):
    """The official mark: Scout's right ear near upright, his left ear tipped out at the top."""
    ear_pose(rig, 'R', out_deg=(0, -4, -5), back_deg=(-6, -3, 0))
    ear_pose(rig, 'L', out_deg=(1, 4, 9), back_deg=(5, 7, 5))


def key_all(rig, frame):
    for pb in rig.pose.bones:
        pb.keyframe_insert('rotation_quaternion', frame=frame)
        pb.keyframe_insert('location', frame=frame)


# ---------------------------------------------------------------------------
# clips
# ---------------------------------------------------------------------------
def new_action(rig, name):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if rig.animation_data is None:
        rig.animation_data_create()
    rig.animation_data.action = act
    return act


def pose_idle(rig, t):
    """t in [0, 1): one loop of 2 s."""
    reset_pose(rig)
    w = 2 * math.pi * t
    sway = math.sin(w)
    breath = math.sin(2 * w)
    set_local(rig, 'hips', (0, 2.5 * sway, 1.6 * sway), loc=(0.006 * sway, -0.006 + 0.004 * breath, 0))
    set_local(rig, 'spine', (1.0 + 0.8 * breath, -1.0 * sway, -0.8 * sway))
    set_local(rig, 'chest', (1.2 * breath, -1.2 * sway, -0.8 * sway))
    glance = smoothstep(0.35, 0.45, t) * (1 - smoothstep(0.62, 0.72, t))
    set_local(rig, 'neck', (-1.0, 4 * glance, 0))
    set_local(rig, 'head', (-2 + 1.2 * breath, 10 * glance, 3.0 * math.sin(w + 0.6)))
    upd()
    signature_ears(rig)
    twitch = math.exp(-((t - 0.22) / 0.03) ** 2)
    k = rig.pose.bones['earL2'].rotation_quaternion.to_euler('XYZ')
    set_local(rig, 'earL2', (math.degrees(k.x) - 12 * twitch, 0, math.degrees(k.z) - 10 * twitch))
    k1 = rig.pose.bones['earR1'].rotation_quaternion.to_euler('XYZ')
    lag = math.sin(w - 0.8)
    set_local(rig, 'earR1', (math.degrees(k1.x) - 2.0 * lag, 0, math.degrees(k1.z) + 1.5 * lag))
    set_local(rig, 'tail', (0, 0, 8 * math.sin(2 * w)))
    upd()
    for side, k in (('L', 1), ('R', -1)):
        # arms keep the natural hang of the mark: small FK sway only
        set_local(rig, f'upperArm{side}', (1.5 * breath, 0, 1.2 * sway * k))
        set_local(rig, f'lowerArm{side}', (2.0 + 1.0 * breath, 0, 0))
        set_local(rig, f'hand{side}', (2.0 * math.sin(w + 1.0), 0, 0))
        upd()
        solve_leg(rig, side)
    upd()


FOREHAND_KEYS = [
    # frame, hips(euler, loc), spine, chest, head, R paw, grip, face, R pole, L paw, L hand dir
    dict(f=1, hips=((6, 0, 0), (0, -0.055, 0)), spine=(6, 0, 0), chest=(4, 0, 0), head=(-12, 0, 0),
         R=((-0.10, -0.30, 0.66), (0.20, -0.45, 0.85), (1.0, -0.15, 0.0), (-0.6, 0.5, -0.6)),
         L=((0.02, -0.36, 0.72), (-0.3, -0.4, 0.6))),
    dict(f=8, hips=((6, -28, 0), (0, -0.060, 0)), spine=(5, -24, -4), chest=(3, -22, -6), head=(-12, 44, 6),
         R=((-0.44, 0.06, 0.86), (-0.10, 0.35, 0.93), (0.15, -0.95, 0.2), (-0.7, 0.2, -0.7)),
         L=((-0.18, -0.38, 0.80), (-0.6, -0.6, 0.2))),
    dict(f=14, hips=((7, -22, 4), (0, -0.075, 0)), spine=(5, -20, -2), chest=(3, -18, -4), head=(-12, 38, 4),
         R=((-0.50, 0.14, 0.58), (-0.25, 0.45, -0.85), (0.1, -0.85, -0.5), (-0.6, 0.5, -0.6)),
         L=((-0.10, -0.38, 0.74), (-0.5, -0.7, 0.0))),
    dict(f=19, hips=((5, 4, -2), (0, -0.065, 0)), spine=(4, 6, -2), chest=(2, 8, -3), head=(-14, 0, 0),
         R=((-0.42, -0.34, 0.66), (-0.92, -0.25, 0.30), (0.10, -0.98, 0.18), (-0.5, 0.8, -0.3)),
         L=((0.20, -0.18, 0.70), (0.5, 0.2, -0.8))),
    dict(f=25, hips=((3, 28, -4), (0, -0.050, 0)), spine=(2, 18, -6), chest=(0, 18, -8), head=(-10, -14, -4),
         R=((0.14, -0.30, 1.02), (0.45, 0.55, 0.70), (0.85, -0.2, -0.45), (-0.2, 0.9, -0.4)),
         L=((0.22, -0.10, 0.88), (0.3, 0.3, 0.9))),
    dict(f=32, hips=((4, 12, 0), (0, -0.055, 0)), spine=(4, 6, -2), chest=(2, 6, -2), head=(-12, -4, 0),
         R=((-0.02, -0.32, 0.72), (0.35, -0.3, 0.88), (0.9, 0.0, -0.35), (-0.5, 0.6, -0.6)),
         L=((0.08, -0.34, 0.74), (-0.2, -0.4, 0.6))),
    dict(f=40, hips=((6, 0, 0), (0, -0.055, 0)), spine=(6, 0, 0), chest=(4, 0, 0), head=(-12, 0, 0),
         R=((-0.10, -0.30, 0.66), (0.20, -0.45, 0.85), (1.0, -0.15, 0.0), (-0.6, 0.5, -0.6)),
         L=((0.02, -0.36, 0.72), (-0.3, -0.4, 0.6))),
]
FOREHAND_CONTACT = 19


def pose_forehand_key(rig, K):
    reset_pose(rig)
    he, hl = K['hips']
    set_local(rig, 'hips', he, loc=hl)
    set_local(rig, 'spine', K['spine'])
    set_local(rig, 'chest', K['chest'])
    hx, hy, hz = K['head']
    set_local(rig, 'neck', (hx * 0.3, hy * 0.35, hz * 0.3))
    set_local(rig, 'head', (hx * 0.7, hy * 0.65, hz * 0.7))
    upd()
    focus_ears(rig)
    upd()
    for side in ('L', 'R'):
        solve_leg(rig, side)
    upd()
    pr, g, fc, pole = K['R']
    bend = solve_arm(rig, 'R', V(pr), grip_dir=V(g), face_dir=V(fc), pole=V(pole))
    pl, hd = K['L']
    solve_arm(rig, 'L', V(pl), pole=V((0.6, 0.5, -0.5)), hand_dir=V(hd))
    upd()
    return bend


def focus_ears(rig):
    ear_pose(rig, 'R', out_deg=(-2, -3, -2), back_deg=(-4, -2, 0))
    ear_pose(rig, 'L', out_deg=(-2, -3, -2), back_deg=(-4, -2, 0))


def build_clips(rig):
    clips = {}
    act = new_action(rig, 'idle')
    n = 60
    for i in range(0, n + 1, 3):
        pose_idle(rig, (i / n) % 1.0)
        key_all(rig, 1 + i)
    clips['idle'] = dict(frames=n + 1, loop=True)
    act = new_action(rig, 'forehand')
    bends = []
    for K in FOREHAND_KEYS:
        bends.append((K['f'], round(pose_forehand_key(rig, K), 1)))
        key_all(rig, K['f'])
    clips['forehand'] = dict(frames=40, loop=False, contact=FOREHAND_CONTACT, wrist_bend=bends)
    rig.animation_data.action = None
    for name in ('idle', 'forehand'):
        tr = rig.animation_data.nla_tracks.new()
        tr.name = name
        a = bpy.data.actions[name]
        st = tr.strips.new(name, 1, a)
        tr.mute = True
    reset_pose(rig)
    return clips
