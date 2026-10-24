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
    y = V((0.0, -1.0, 0.08)).normalized()   # handshake grip: shaft about 95 degrees from the hanging forearm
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
        T[f'lowerArm{side}'] = (mir(P.ELBOW, k), mir(P.FOREARM_MID, k), f'upperArm{side}', True, fwd)
        T[f'lowerArmTwist{side}'] = (mir(P.FOREARM_MID, k), mir(P.WRIST, k), f'lowerArm{side}', True, fwd)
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
ARM_BONES = ['chest', 'shoulder{s}', 'upperArm{s}', 'lowerArm{s}', 'lowerArmTwist{s}', 'hand{s}']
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
        # collect the group indices first: each remove() shifts v.groups, so iterating over its elements while
        # removing left some bone-heat weights in place (arm and thigh weights on the waist, sums up to 1.67)
        for gi in [g.group for g in v.groups]:
            body.vertex_groups[gi].remove([v.index])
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
        if r == G.REG_CORE:
            # The knees sit inside the pear body. Let the thighs take the seat and the lower sides, fading in
            # smoothly from 0.38 m, and stay weak on the front of the belly: a hard edge here showed as a belt.
            fade = smoothstep(0.38, 0.10, co.z)
            front = smoothstep(-0.02, -0.16, co.y)          # 0 at the sides and back, 1 at the front of the belly
            cap = 0.85 * fade * (1.0 - 0.6 * front)
            for th in ('thighL', 'thighR'):
                if w.get(th, 0.0) > cap:
                    w['hips'] = w.get('hips', 0.0) + w[th] - cap
                    w[th] = cap
            # The upper sides and back of the chest keep the chest's shape when the arms move. Bone heat gave the
            # shoulder and upper-arm bones most of this skin, so arms forward (ready, split step) pulled the upper
            # back forward and in: from behind, an hourglass "wrung-out sock" waist. The back side holds firmest.
            back = smoothstep(-0.04, 0.10, co.y)            # 0 at the front of the chest, 1 at the back
            for b, cmax in (('upperArm', 0.30 - 0.22 * back), ('shoulder', 0.55 - 0.30 * back)):
                for sd in 'LR':
                    n = b + sd
                    if w.get(n, 0.0) > cmax:
                        w['chest'] = w.get('chest', 0.0) + w[n] - cmax
                        w[n] = cmax
        setw(v, w)
    smooth_lower_weights(body, iterations=6)
    return failed


def smooth_lower_weights(body, iterations=6, zmax=0.50):
    """Laplacian-smooth the hip and thigh weights over the lower body (core region only), then renormalise.
    A steep thigh-to-hips change on the belly folded the skin in deep loads (the forehand's right leg)."""
    me = body.data
    reg = me.attributes['region'].data
    groups = {g.name: g.index for g in body.vertex_groups}
    names = [n for n in ('hips', 'thighL', 'thighR', 'spine') if n in groups]
    idx = [groups[n] for n in names]
    verts = [v.index for v in me.vertices if reg[v.index].value == G.REG_CORE and v.co.z < zmax]
    vset = set(verts)
    nbr = {i: [] for i in verts}
    for e in me.edges:
        a, b = e.vertices
        if a in vset and b in vset:
            nbr[a].append(b)
            nbr[b].append(a)
    def wget(i):
        d = {g.group: g.weight for g in me.vertices[i].groups}
        return [d.get(k, 0.0) for k in idx]
    W = {i: wget(i) for i in verts}
    other = {i: sum(g.weight for g in me.vertices[i].groups if g.group not in idx) for i in verts}
    for _ in range(iterations):
        new = {}
        for i in verts:
            if not nbr[i]:
                new[i] = W[i]
                continue
            avg = [sum(W[j][c] for j in nbr[i]) / len(nbr[i]) for c in range(len(idx))]
            new[i] = [0.5 * W[i][c] + 0.5 * avg[c] for c in range(len(idx))]
        W = new
    for i in verts:
        tot = sum(W[i])
        room = max(0.0, 1.0 - other[i])
        for c, gi in enumerate(idx):
            w = W[i][c] / tot * room if tot > 1e-6 else 0.0
            if w > 1e-4:
                body.vertex_groups[gi].add([i], w, 'REPLACE')
            else:
                body.vertex_groups[gi].remove([i])


def outline_weights(body, d0=0.012, d1=0.055):
    """Outline width map (0..1) in the vertex group 'outline_w'. Where a surface faces another part across
    a crease (armpit, between the legs, ear roots), the inverted hull of one part shows through the gap as a
    sliver. The width fades out there. Only surfaces that face each other count: the vector to the nearest
    vertex of another part must point along the vertex normal, so joints and open silhouettes keep the line."""
    from mathutils.kdtree import KDTree
    me = body.data
    reg = me.attributes['region'].data
    fam = lambda r: 0 if r == G.REG_CORE else r
    trees = {}
    for f in {fam(reg[v.index].value) for v in me.vertices}:
        pts = [v for v in me.vertices if fam(reg[v.index].value) != f]
        t = KDTree(len(pts))
        for v in pts:
            t.insert(v.co, v.index)
        t.balance()
        trees[f] = t
    g = body.vertex_groups.get('outline_w') or body.vertex_groups.new(name='outline_w')
    for v in me.vertices:
        f = fam(reg[v.index].value)
        d = d1
        n = v.normal
        for co, j, dist in trees[f].find_n(v.co, 10):
            if dist < d and dist > 1e-6 and (co - v.co).normalized().dot(n) > 0.35:
                d = dist
        g.add([v.index], smoothstep(d0, d1, d), 'REPLACE')
    return g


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


# ---------------------------------------------------------------------------
# joint limits (degrees). Rabbit forelimbs are short and the paw is a mitten, so the wrist is a
# little stiffer than a human wrist; pronation and supination happen in the forearm (twist bone).
# ---------------------------------------------------------------------------
LIMITS = dict(wrist_flex=70.0, wrist_dev=30.0, pronation=85.0, humeral_twist=115.0, elbow=150.0, knee=145.0,
              head_yaw=80.0, head_down=45.0, head_up=35.0)


def _deg(x):
    return math.degrees(x)


def swing_twist(q):
    """q = twist(Y) then swing in the twisted frame. Returns (twist, swing_x, swing_z) in degrees."""
    t = Quaternion((q.w, 0.0, q.y, 0.0))
    if t.magnitude < 1e-9:
        t = Quaternion()
    t.normalize()
    s = q @ t.inverted()
    s2 = t.inverted() @ s @ t
    tw = 2.0 * math.atan2(t.y, t.w)
    if tw > math.pi:
        tw -= 2 * math.pi
    if tw < -math.pi:
        tw += 2 * math.pi
    ax, ang = s2.to_axis_angle()
    if ang > math.pi:
        ang -= 2 * math.pi
    rv = ax * ang
    return _deg(tw), _deg(rv.x), _deg(rv.z)


def compose_twist_swing(tw, sx, sz):
    t = Quaternion(V((0, 1, 0)), math.radians(tw))
    rv = V((math.radians(sx), 0.0, math.radians(sz)))
    s2 = Quaternion(rv.normalized(), rv.length) if rv.length > 1e-9 else Quaternion()
    return t @ s2


def clamp(x, a):
    return max(-a, min(a, x))


def arm_rest(rig, side):
    b = rig.data.bones
    S0 = b[f'upperArm{side}'].head_local
    E0 = b[f'lowerArm{side}'].head_local
    W0 = b[f'hand{side}'].head_local
    return (E0 - S0).length, (W0 - E0).length


def lift_shoulder(rig, side, target):
    """Clavicle: the shoulder rises with the arm once the paw goes above the shoulder line."""
    k = 1 if side == 'L' else -1
    S0 = rig.data.bones[f'upperArm{side}'].head_local
    d = V(target) - rig.pose.bones[f'upperArm{side}'].matrix.translation
    elev = math.degrees(math.atan2(d.z, max(1e-6, math.hypot(d.x, d.y))))
    lift = 0.28 * max(0.0, elev - 15.0)
    set_local(rig, f'shoulder{side}', (0, 0, k * min(lift, 22.0)))
    upd()


def solve_arm_full(rig, side, paw=None, grip=None, shaft=None, face=None, hand_dir=None, hand_rot=None, pole=None,
                   face_tol=40.0, shaft_tol=0.0, sweet=None, sweet_len=0.48, relaxed=False, _refine=0,
                   prev=None, fixed=None):
    """Arm IK for Scout.
    Racquet or bat: give grip (socket centre), shaft (socket +Y) and face (socket +Z).
    Free paw: give paw (paw centre) and hand_dir, or hand_rot (a world rotation).
    The elbow swivel is searched so that the wrist stays inside its limits (the redundant degree of
    freedom of a real arm); what the wrist cannot do is clamped; pronation goes to the twist bone.
    Returns metrics: wrist flex, deviation, forearm twist, grip error (m), swivel used.
    prev: last frame's choice (phi, roll, da, db, twist); the search prefers staying close to it, and a
    clamped twist keeps the side it was on (no flip from +85 to -85).
    fixed: use exactly this choice (phi, roll, da, db) with no search (the smoothed second pass)."""
    k = 1 if side == 'L' else -1
    up, lo, tw_b, ha, pr = f'upperArm{side}', f'lowerArm{side}', f'lowerArmTwist{side}', f'hand{side}', f'hand_{side}_prop'
    l1, l2 = arm_rest(rig, side)
    Rh_rest = rest_rot(rig, ha)
    Rf_rest = rest_rot(rig, lo)
    Ru_rest = rest_rot(rig, up)
    off_local = Rh_rest.inverted() @ (mir(P.PAW_CENTRE, k) - mir(P.WRIST, k))
    cands = []   # (cost, Rh_des, target paw) per racquet orientation candidate
    if shaft is not None:
        Rrel = Rh_rest.inverted() @ rest_rot(rig, pr)
        sh0 = V(shaft).normalized()
        u = sh0.orthogonal().normalized()
        v = sh0.cross(u)
        devs = [(0.0, 0.0)]
        if fixed is not None:
            devs = [(fixed['da'], fixed['db'])]
        elif shaft_tol > 0:
            st = shaft_tol
            grid = (-st, -st / 2, 0.0, st / 2, st) if sweet is not None else (-st, 0.0, st)   # finer at contact
            devs += [(a, b) for a in grid for b in grid if (a, b) != (0.0, 0.0)]
        steps = [0.0] + [s * r for r in range(10 if face_tol <= 30 else 15, int(face_tol) + 1, 10 if face_tol <= 30 else 15) for s in (1, -1)]
        if fixed is not None:
            steps = [fixed['roll']]
        for da, db in devs:
            sh = (Matrix.Rotation(math.radians(da), 3, u) @ Matrix.Rotation(math.radians(db), 3, v) @ sh0).normalized()
            tgt = (V(sweet) - sh * sweet_len) if sweet is not None else V(grip)
            for roll in steps:
                fc = Matrix.Rotation(math.radians(roll), 3, sh) @ V(face)
                cands.append((0.04 * abs(roll) + 0.06 * math.hypot(da, db), frame_from(sh, fc) @ Rrel.inverted(), tgt, roll, da, db))
        target = V(sweet) if sweet is not None else V(grip)
    else:
        if hand_rot is not None:
            Rh_des = hand_rot
        else:
            hd = V(hand_dir) if hand_dir is not None else V((0.05 * k, -0.35, -1.0))
            Rh_des = frame_from(hd, V((0, -1, 0.3)))
        cands.append((0.0, Rh_des, V(paw), 0.0, 0.0, 0.0))
        target = V(paw)
    lift_shoulder(rig, side, target)
    S = rig.pose.bones[up].matrix.translation.copy()
    pv = V(pole) if pole is not None else V((0.4 * k, 0.6, -0.5))
    best = None
    if prev is not None and fixed is None:
        cw = prev.get('w', 1.0)
        c_prev = lambda phi, roll, da, db: cw * (0.06 * abs(phi - prev['phi']) + 0.05 * abs(roll - prev['roll'])
                                                 + 0.05 * (abs(da - prev['da']) + abs(db - prev['db'])))
    else:
        c_prev = lambda phi, roll, da, db: 0.0
    phis = [fixed['phi']] if fixed is not None else None
    for c0, Rh_des, tgt, roll_c, da_c, db_c in cands:
      W_t = tgt - Rh_des @ off_local
      d = W_t - S
      reach = d.length / (l1 + l2)
      c_reach = 300.0 * max(0.0, d.length - (l1 + l2))
      L = max(min(d.length, (l1 + l2) * 0.999), abs(l1 - l2) + 1e-3)
      dn = d.normalized()
      a = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
      h = math.sqrt(max(l1 * l1 - a * a, 0.0))
      p0 = (pv - dn * pv.dot(dn))
      if p0.length < 1e-6:
          p0 = V((0, 1, 0)) - dn * dn.y
      p0.normalize()
      W = S + dn * L
      for phi in (phis or range(-120, 121, 8 if len(cands) > 20 else 5)):
        p = Matrix.Rotation(math.radians(phi), 3, dn) @ p0
        E = S + dn * a + p * h
        ud, fd = (E - S).normalized(), (W - E).normalized()
        zh = fd - ud * fd.dot(ud)
        if zh.length < 1e-4:
            zh = p
        Ru = frame_from(ud, zh)
        x = Ru.col[0]
        Rf = Matrix((x, fd, x.cross(fd))).transposed()
        if relaxed:
            # a free paw: neutral wrist, bent toward hand_dir only as far as is comfortable
            neutral = Rf @ Rf_rest.transposed() @ Rh_rest
            aim = V(hand_dir) if hand_dir is not None else neutral.col[1]
            q = neutral.col[1].rotation_difference(aim.normalized())
            ang = min(q.angle, math.radians(35.0))
            q = Quaternion(q.axis, ang) if q.angle > 1e-6 else Quaternion()
            Rh_des = q.to_matrix() @ neutral
        Rd = Rf.transposed() @ Rh_des @ Rh_rest.transposed() @ Rf_rest
        twist, sx, sz = swing_twist(Rd.to_quaternion())
        if prev is not None and abs(twist) > 120 and abs(prev['twist']) > 30 and twist * prev['twist'] < 0:
            twist -= math.copysign(360.0, twist)      # keep the side the forearm was on: clamp, do not flip
        hum, _, _ = swing_twist((Ru_rest.transposed() @ Ru).to_quaternion())
        cost = (4 * max(0, abs(sz) - LIMITS['wrist_flex']) + 6 * max(0, abs(sx) - LIMITS['wrist_dev'])
                + 3 * max(0, abs(twist) - LIMITS['pronation']) + 2 * max(0, abs(hum) - LIMITS['humeral_twist'])
                + 0.03 * abs(sz) + 0.03 * abs(sx) + 0.012 * abs(twist) + 0.01 * abs(phi) + c0 + c_reach
                + c_prev(phi, roll_c, da_c, db_c))
        if best is None or cost < best[0]:
            best = (cost, phi, Ru, Rf, twist, sx, sz, c0, Rh_des, reach, tgt, (roll_c, da_c, db_c))
    _, phi, Ru, Rf, twist, sx, sz, roll, Rh_des, reach, target, (roll_c, da_c, db_c) = best
    params = dict(phi=float(phi), roll=roll_c, da=da_c, db=db_c, twist=twist)
    set_world_rot(rig, up, Ru)
    set_world_rot(rig, lo, Rf)
    twc, sxc, szc = clamp(twist, LIMITS['pronation']), clamp(sx, LIMITS['wrist_dev']), clamp(sz, LIMITS['wrist_flex'])
    Rd_c = compose_twist_swing(twc, sxc, szc).to_matrix()
    Rh = Rf @ Rd_c @ Rf_rest.transposed() @ Rh_rest
    set_world_rot(rig, ha, Rh)
    set_local(rig, tw_b, (0, 0.5 * twc, 0))
    upd()
    hm = rig.pose.bones[ha].matrix
    actual = hm.translation + hm.to_3x3() @ off_local
    if sweet is not None:
        sm = rig.pose.bones[pr].matrix
        actual_s = sm.translation + sm.to_3x3().col[1].normalized() * sweet_len
        target, actual = V(sweet), actual_s
    over = max(0, abs(sz) - LIMITS['wrist_flex']) + max(0, abs(sx) - LIMITS['wrist_dev']) + max(0, abs(twist) - LIMITS['pronation'])
    if sweet is not None and (actual - target).length > 0.01 and _refine < 2:
        # the wrist had to clamp, which swung the racquet off the ball: keep the clamped (valid) paw
        # orientation and re-solve the arm so that the sweet spot lands on the ball again
        sm = rig.pose.bones[pr].matrix.to_3x3()
        sh_c = sm.col[1].normalized()
        res = solve_arm_full(rig, side, paw=V(sweet) - sh_c * sweet_len, hand_rot=rig.pose.bones[ha].matrix.to_3x3(),
                             pole=pole, _refine=_refine + 1, prev=dict(params, roll=0.0, da=0.0, db=0.0))
        smm = rig.pose.bones[pr].matrix
        err = (smm.translation + smm.to_3x3().col[1].normalized() * sweet_len - V(sweet)).length
        res.update(grip_err=round(err, 4), want_over=round(max(over, res['want_over']), 1), reach=round(reach, 3), params=params)
        return res
    return dict(flex=round(szc, 1), dev=round(sxc, 1), twist=round(twc, 1), want_over=round(over, 1),
                grip_err=round((actual - target).length, 4), swivel=phi, roll=roll, reach=round(reach, 3),
                clamped=over > 0.5, params=params)


LAST_TWIST = {'L': None, 'R': None}


def clamp_wrist(rig, side):
    """Hold the current hand inside the wrist and forearm limits (continuous, so it adds no twitch).
    Like the solver, a twist past 180 degrees keeps the side it was on instead of wrapping."""
    lo, ha, tw_b = f'lowerArm{side}', f'hand{side}', f'lowerArmTwist{side}'
    Rf = rig.pose.bones[lo].matrix.to_3x3()
    Rh = rig.pose.bones[ha].matrix.to_3x3()
    Rf_rest, Rh_rest = rest_rot(rig, lo), rest_rot(rig, ha)
    Rd = Rf.transposed() @ Rh @ Rh_rest.transposed() @ Rf_rest
    tw, sx, sz = swing_twist(Rd.to_quaternion())
    last = LAST_TWIST[side]
    if last is not None and abs(tw) > 120 and abs(last) > 30 and tw * last < 0:
        tw -= math.copysign(360.0, tw)
    LAST_TWIST[side] = max(-LIMITS['pronation'], min(LIMITS['pronation'], tw))
    twc, sxc, szc = clamp(tw, LIMITS['pronation']), clamp(sx, LIMITS['wrist_dev']), clamp(sz, LIMITS['wrist_flex'])
    if (twc, sxc, szc) != (tw, sx, sz):
        Rd_c = compose_twist_swing(twc, sxc, szc).to_matrix()
        set_world_rot(rig, ha, Rf @ Rd_c @ Rf_rest.transposed() @ Rh_rest)
    set_local(rig, tw_b, (0, 0.5 * twc, 0))
    upd()


def wrist_metrics(rig, side):
    """Wrist and forearm angles of the current pose (same decomposition as the solver)."""
    lo, ha = f'lowerArm{side}', f'hand{side}'
    Rf = rig.pose.bones[lo].matrix.to_3x3()
    Rh = rig.pose.bones[ha].matrix.to_3x3()
    Rd = Rf.transposed() @ Rh @ rest_rot(rig, ha).transposed() @ rest_rot(rig, lo)
    tw, sx, sz = swing_twist(Rd.to_quaternion())
    over = max(0, abs(sz) - LIMITS['wrist_flex']) + max(0, abs(sx) - LIMITS['wrist_dev']) + max(0, abs(tw) - LIMITS['pronation'])
    return dict(flex=round(sz, 1), dev=round(sx, 1), twist=round(tw, 1), want_over=round(over, 1), grip_err=0.0, swivel=0,
                roll=0.0, reach=0.0, clamped=over > 0.5, params=None)


def solve_arm(rig, side, paw_target, grip_dir=None, face_dir=None, pole=None, hand_dir=None):
    """Compatibility wrapper (render sheets)."""
    if grip_dir is not None:
        return solve_arm_full(rig, side, grip=paw_target, shaft=grip_dir, face=face_dir, pole=pole)
    return solve_arm_full(rig, side, paw=paw_target, hand_dir=hand_dir, pole=pole)


def foot_rest(rig, side):
    b = rig.data.bones
    A0 = b[f'foot{side}'].head_local.copy()
    B0 = b[f'toe{side}'].head_local.copy()
    k = 1 if side == 'L' else -1
    return A0, B0, math.degrees(P.FOOT_YAW) * k


def solve_leg_full(rig, side, ball=None, heading=None, heel=0.0, toe=0.0, air=0.0, pole=None):
    """Leg IK with foot roll. ball: (x, y) of the ball of the foot on the ground (world); heading: degrees,
    0 = Scout's front (-Y), + = toward +X. heel: heel lift about the ball (deg). toe: toe bend (deg, + = toes up).
    air: lift of the whole foot (m). If the leg cannot reach, the heel rises by itself (as a real foot does)."""
    k = 1 if side == 'L' else -1
    th, sh, ft, to = f'thigh{side}', f'shin{side}', f'foot{side}', f'toe{side}'
    b = rig.data.bones
    l1 = (b[th].tail_local - b[th].head_local).length
    l2 = (b[sh].tail_local - b[sh].head_local).length
    A0, B0, h0 = foot_rest(rig, side)
    if ball is None:
        ball = (B0.x, B0.y)
    if heading is None:
        heading = h0
    Ryaw = Matrix.Rotation(math.radians(heading - h0), 3, 'Z')
    fwd = V((math.sin(math.radians(heading)), -math.cos(math.radians(heading)), 0.0))
    lat = V((0, 0, 1)).cross(fwd)
    S = rig.pose.bones[th].matrix.translation.copy()
    ball_w = V((ball[0], ball[1], B0.z + air))
    hl = heel
    for _ in range(16):
        Rh = Matrix.Rotation(math.radians(hl), 3, lat)
        ankle = ball_w + Rh @ (Ryaw @ (A0 - B0))
        if (ankle - S).length <= (l1 + l2) * 0.995 or hl >= 75:
            break
        hl += 5.0
    pv = V(pole) if pole is not None else (fwd + lat * (0.3 * k) + V((0, 0, 0.1)))
    E, W = two_bone(S, ankle, l1, l2, pv)
    td, sd = (E - S).normalized(), (W - E).normalized()
    set_world_rot(rig, th, frame_from(td, pv))
    set_world_rot(rig, sh, frame_from(sd, pv))
    set_world_rot(rig, ft, Rh @ Ryaw @ rest_rot(rig, ft))
    Rt = Matrix.Rotation(math.radians(-toe), 3, lat)
    set_world_rot(rig, to, Rt @ Ryaw @ rest_rot(rig, to))
    knee = 180.0 - math.degrees((S - E).angle(W - E))
    return dict(knee=round(knee, 1), heel=round(hl, 1), foot_err=round((W - ankle).length, 4))


def solve_leg(rig, side, ankle_target=None, pole=None, foot_yaw=0.0):
    """Compatibility wrapper: keep the foot where it is in the rest pose, or move it by the ankle offset."""
    A0, B0, h0 = foot_rest(rig, side)
    ball = (B0.x, B0.y)
    if ankle_target is not None:
        dv = V(ankle_target) - A0
        ball = (B0.x + dv.x, B0.y + dv.y)
        return solve_leg_full(rig, side, ball=ball, air=max(0.0, dv.z), pole=pole)
    return solve_leg_full(rig, side, ball=ball, pole=pole)


def look_at(rig, target, tilt=0.0):
    """Eyes on the ball: neck takes 35 percent, head 65 percent, inside the head limits."""
    ch = rig.pose.bones['chest'].matrix
    eye = rig.pose.bones['head'].matrix.translation + V((0, -0.12, 0.12))
    d = ch.to_3x3().transposed() @ (V(target) - eye)   # chest local: X left, Y up, Z front
    yaw = math.degrees(math.atan2(d.x, max(1e-6, d.z))) if d.z > -0.2 else math.degrees(math.atan2(d.x, 1e-3))
    pitch = -math.degrees(math.atan2(d.y, math.hypot(d.x, d.z)))
    yaw = clamp(yaw, LIMITS['head_yaw'])
    pitch = max(-LIMITS['head_up'], min(LIMITS['head_down'], pitch))
    set_local(rig, 'neck', (0.35 * pitch, 0.35 * yaw, 0.3 * tilt))
    set_local(rig, 'head', (0.65 * pitch, 0.65 * yaw, 0.7 * tilt))
    upd()
    return yaw, pitch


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


def focus_ears(rig):
    ear_pose(rig, 'R', out_deg=(-2, -3, -2), back_deg=(-4, -2, 0))
    ear_pose(rig, 'L', out_deg=(-2, -3, -2), back_deg=(-4, -2, 0))


def build_clips(rig):
    """idle (FK, hand-tuned) plus every clip in scout_clips.CLIPS (motion engine)."""
    import importlib
    import scout_motion as M
    import scout_clips as C
    importlib.reload(M)
    importlib.reload(C)
    clips = {}
    new_action(rig, 'idle')
    n = 60
    for i in range(0, n + 1, 3):
        pose_idle(rig, (i / n) % 1.0)
        key_all(rig, 1 + i)
    clips['idle'] = dict(frames=n + 1, loop=True, face='neutral', sport='both',
                         notes='Signature ears, weight shift, breath, a glance and an ear twitch.')
    defaults = M.rest_defaults(rig)
    for clip in C.CLIPS:
        clips[clip['name']] = M.bake_clip(rig, clip, defaults)
    rig.animation_data.action = None
    for name in clips:
        tr = rig.animation_data.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, 1, bpy.data.actions[name])
        tr.mute = True
    reset_pose(rig)
    return clips
