"""Scout's game-mode face: flat decals projected onto the head, with shape keys for expressions.

Every feature is a strip between an upper and a lower curve with the same number of points in
every expression, so any two expressions blend cleanly. Coordinates are in the front plane:
x across (metres, + = Scout's left), z up. 'out' means away from the face centre.
"""
import math
import bmesh
from mathutils import Vector
import scout_params as P

M_EYE, M_CATCH, M_NOSE, M_MOUTH = 12, 6, 8, 10

EXPRESSIONS = ['blink', 'happy', 'focus', 'surprised', 'sad', 'cheeky',
               'mouth_smile', 'mouth_open', 'mouth_frown', 'mouth_smirk', 'nose_twitch']


def phis(m):
    return [math.pi * i / m for i in range(m + 1)]


def taper(s):
    return math.sqrt(max(s, 0.0))


# ---------------------------------------------------------------------------
# eyes (local: x toward the outer corner, z up, centred on the eye)
# ---------------------------------------------------------------------------
def eye_neutral(scale=1.0):
    w, h = P.EYE['w'] * scale, P.EYE['h'] * scale
    xs = [-(w / 2) * math.cos(p) for p in phis(M_EYE)]
    up = [(h / 2) * math.sin(p) for p in phis(M_EYE)]
    lo = [-(h / 2) * math.sin(p) * 1.02 for p in phis(M_EYE)]
    return xs, up, lo


def eye_line(centre_fn, thick, wscale):
    w = P.EYE['w'] * wscale
    xs, up, lo = [], [], []
    for p in phis(M_EYE):
        x = -(w / 2) * math.cos(p)
        c = centre_fn(p)
        t = thick * taper(math.sin(p))
        xs.append(x)
        up.append(c + t / 2)
        lo.append(c - t / 2)
    return xs, up, lo


def eye_lid(upper_cap=None, lower_cap=None, scale=1.0):
    xs, up, lo = eye_neutral(scale)
    w = P.EYE['w'] * scale
    nu, nl = [], []
    for x, u, l in zip(xs, up, lo):
        t = x / (w / 2)  # -1 inner, +1 outer
        if upper_cap:
            u = min(u, upper_cap(t))
        if lower_cap:
            l = max(l, lower_cap(t))
        if u < l + 0.002:
            m = 0.5 * (u + l)
            u, l = m + 0.001, m - 0.001
        nu.append(u)
        nl.append(l)
    return xs, nu, nl


def eye_state(name, side):
    """side: 'L' (Scout's left, +X) or 'R'."""
    if name == 'blink':
        return eye_line(lambda p: -0.012 - 0.005 * math.sin(p), 0.0050, 1.05)
    if name == 'happy':
        return eye_line(lambda p: -0.010 + 0.016 * math.sin(p), 0.0085, 1.12)
    if name == 'focus':
        return eye_lid(upper_cap=lambda t: 0.004 + 0.009 * t, lower_cap=lambda t: -0.022)
    if name == 'surprised':
        return eye_neutral(1.18)
    if name == 'sad':
        return eye_lid(upper_cap=lambda t: 0.012 - 0.012 * t)
    if name == 'cheeky':
        if side == 'L':
            return eye_lid(upper_cap=lambda t: 0.000 + 0.002 * t, lower_cap=lambda t: -0.016 + 0.003 * t)
        return eye_lid(upper_cap=lambda t: 0.014 + 0.002 * t)
    return eye_neutral()


def catch_state(name, side):
    """Catchlight: (cx, cz, r) in eye-local coordinates; r = 0 hides it."""
    table = dict(neutral=(0.007, 0.012, 0.0075), blink=(0.0, -0.012, 0.0), happy=(0.0, -0.004, 0.0),
                 focus=(0.006, -0.004, 0.0062), surprised=(0.009, 0.016, 0.0095), sad=(0.006, -0.002, 0.0068))
    if name == 'cheeky':
        return (0.005, -0.006, 0.0) if side == 'L' else (0.007, 0.004, 0.0068)
    return table.get(name, table['neutral'])


def catch_strip(cx, cz, r):
    xs, up, lo = [], [], []
    for p in phis(M_CATCH):
        xs.append(cx - r * math.cos(p))
        up.append(cz + r * math.sin(p))
        lo.append(cz - r * math.sin(p))
    return xs, up, lo


# ---------------------------------------------------------------------------
# nose and mouth (local: x across with + = Scout's left, z relative to the feature centre)
# ---------------------------------------------------------------------------
def nose_state(name):
    w, h = P.NOSE['w'], P.NOSE['h']
    dz, ws = (0.004, 1.10) if name == 'nose_twitch' else (0.0, 1.0)
    xs, up, lo = [], [], []
    for p in phis(M_NOSE):
        xs.append(-(w * ws / 2) * math.cos(p))
        up.append(dz + 0.0035 * math.sin(p))
        lo.append(dz - h * math.sin(p) ** 1.5)
    return xs, up, lo


def mouth_state(name):
    w = P.MOUTH['w']
    xs, up, lo = [], [], []
    for p in phis(M_MOUTH):
        s, c = math.sin(p), math.cos(p)
        if name == 'mouth_smile':
            x, cz, t = -(w / 2) * c, 0.008 - 0.014 * s, 0.0060 * taper(s)
            u, l = cz + t / 2, cz - t / 2
        elif name == 'mouth_open':
            x = -(0.032 / 2) * c
            u, l = 0.006 + 0.003 * s, 0.006 - 0.030 * s
        elif name == 'mouth_frown':
            x, cz, t = -(0.040 / 2) * c, -0.010 + 0.010 * s, 0.0055 * taper(s)
            u, l = cz + t / 2, cz - t / 2
        elif name == 'mouth_smirk':
            x = -(0.044 / 2) * c
            cz = -0.004 * s + 0.012 * ((1 - c) / 2) ** 2
            t = 0.0055 * taper(s)
            u, l = cz + t / 2, cz - t / 2
        else:  # neutral: hidden, folded into a point under the nose
            x, u, l = 0.0, 0.013, 0.013
        xs.append(x)
        up.append(u)
        lo.append(l)
    return xs, up, lo


# ---------------------------------------------------------------------------
# assembly
# ---------------------------------------------------------------------------
def features():
    """List of (name, swatch, offset_scale, state_fn(expr) -> list of world 2D points (x, z) upper+lower)."""
    feats = []
    for side, k in (('L', 1), ('R', -1)):
        ex, ez = P.EYE['x'] * k, P.EYE['z']

        def eye_fn(expr, side=side, k=k, ex=ex, ez=ez):
            name = expr if expr in ('blink', 'happy', 'focus', 'surprised', 'sad', 'cheeky') else 'neutral'
            xs, up, lo = eye_state(name, side)
            return [(ex + x * k, ez + u) for x, u in zip(xs, up)], [(ex + x * k, ez + l) for x, l in zip(xs, lo)]

        def catch_fn(expr, side=side, k=k, ex=ex, ez=ez):
            name = expr if expr in ('blink', 'happy', 'focus', 'surprised', 'sad', 'cheeky') else 'neutral'
            xs, up, lo = catch_strip(*catch_state(name, side))
            return [(ex + x * k, ez + u) for x, u in zip(xs, up)], [(ex + x * k, ez + l) for x, l in zip(xs, lo)]

        feats.append(('eye' + side, 0, 1.0, eye_fn))
        feats.append(('catch' + side, 1, 2.2, catch_fn))

    def nose_fn(expr):
        xs, up, lo = nose_state(expr if expr == 'nose_twitch' else 'neutral')
        z0 = P.NOSE['z']
        return [(x, z0 + u) for x, u in zip(xs, up)], [(x, z0 + l) for x, l in zip(xs, lo)]

    def mouth_fn(expr):
        xs, up, lo = mouth_state(expr if expr.startswith('mouth_') else 'neutral')
        z0 = P.MOUTH['z']
        return [(x, z0 + u) for x, u in zip(xs, up)], [(x, z0 + l) for x, l in zip(xs, lo)]

    feats.append(('nose', 0, 1.3, nose_fn))
    feats.append(('mouth', 0, 0.8, mouth_fn))
    return feats


def project(bvh, x, z, scale):
    hit = bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)), 2.0)
    if hit[0] is None:
        raise RuntimeError(f'face projection missed at {x:.3f}, {z:.3f}')
    loc, nrm = hit[0], hit[1].normalized()
    if nrm.y > 0:   # always offset toward the viewer side of the face
        nrm = -nrm
    return loc + nrm * (P.FACE_OFFSET * scale)


def build_face(bvh):
    """Returns (bmesh, list of (vertex index order), dict expr -> coords) for shape keys, and face swatches."""
    bm = bmesh.new()
    sw_layer = bm.faces.layers.int.new('swatch')
    feats = features()
    order = []          # (feature index, row, i) per vertex
    verts = []
    for fi, (name, sw, osc, fn) in enumerate(feats):
        up, lo = fn('neutral')
        vu = [bm.verts.new(project(bvh, x, z, osc)) for x, z in up]
        vl = [bm.verts.new(project(bvh, x, z, osc)) for x, z in lo]
        verts += vu + vl
        order += [(fi, 0, i) for i in range(len(up))] + [(fi, 1, i) for i in range(len(lo))]
        flip = up[0][0] > up[-1][0]   # x runs right to left (Scout's right eye): keep normals facing out
        for i in range(len(up) - 1):
            q = [vl[i], vl[i + 1], vu[i + 1], vu[i]]
            face = bm.faces.new(list(reversed(q)) if flip else q)
            face[sw_layer] = sw
    keys = {}
    for expr in EXPRESSIONS:
        co = []
        cache = {}
        for fi, row, i in order:
            if fi not in cache:
                name, sw, osc, fn = feats[fi]
                cache[fi] = (fn(expr), osc)
            (up, lo), osc = cache[fi]
            x, z = (up if row == 0 else lo)[i]
            co.append(project(bvh, x, z, osc))
        keys[expr] = co
    return bm, keys
