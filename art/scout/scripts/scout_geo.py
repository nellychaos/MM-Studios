"""Scout hero mesh: an all-quad cage built from the measured silhouette.

The cage is subdivided once (Catmull-Clark) at export. Parts:
  core loft (body + neck + head) with 24 segments and two 8x4 grid caps
  arms and legs as 8-segment tubes bridged into holes in the core
  ears as 12-segment leaf lofts (separate shells, rooted inside the head)
  tail as a quad sphere
Every vertex gets a region tag so that weights can be masked per part.
"""
import math
import bmesh
from mathutils import Vector, Matrix
import scout_params as P

REG_CORE, REG_ARM_L, REG_ARM_R, REG_LEG_L, REG_LEG_R, REG_EAR_L, REG_EAR_R, REG_TAIL = range(8)
SW_FUR, SW_INNER = 0, 1


# ---------------------------------------------------------------------------
# small maths
# ---------------------------------------------------------------------------
def pchip(xs, ys, x):
    """Monotone cubic interpolation (Fritsch-Carlson). Clamps outside the range."""
    n = len(xs)
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    i = max(j for j in range(n - 1) if xs[j] <= x)
    t = (x - xs[i]) / h[i]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
            + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1])


def table(tab, s):
    xs = [a for a, _ in tab]
    ys = [b for _, b in tab]
    return pchip(xs, ys, s)


def gauss(x, c, w):
    return math.exp(-((x - c) / w) ** 2)


def spow(v, e):
    return math.copysign(abs(v) ** e, v)


# ---------------------------------------------------------------------------
# core loft
# ---------------------------------------------------------------------------
def core_profile(z):
    zs = [r[0] for r in P.CORE_ROWS]
    return [pchip(zs, [r[i] for r in P.CORE_ROWS], z) for i in range(1, 5)]


def grid_boundary_8x4():
    """Grid (i, j) of the 24 boundary vertices of an 8x4 grid, ring index k = 0 at the front centre, going to +X."""
    seq = [(i, 0) for i in range(4, 8)] + [(8, j) for j in range(0, 4)] + \
          [(i, 4) for i in range(8, 0, -1)] + [(0, j) for j in range(4, 0, -1)] + [(i, 0) for i in range(0, 4)]
    assert len(seq) == 24
    return seq


def disc(i, j):
    u, v = (i - 4) / 4.0, (j - 2) / 2.0
    return u * math.sqrt(1 - v * v / 2), v * math.sqrt(1 - u * u / 2)


BOUND = grid_boundary_8x4()
THETA = [math.atan2(disc(i, j)[0], -disc(i, j)[1]) for i, j in BOUND]


def core_point(z, theta, rr=1.0):
    rx, yf, yb, yc = core_profile(z)
    s, c = math.sin(theta), math.cos(theta)
    e = 2.0 / P.SUPER_N
    xs, ys = spow(s, e), spow(c, e)
    x = rx * xs * rr
    y = -(yf if c > 0 else yb) * ys * rr + yc
    p = Vector((x, y, z))
    ang = abs(math.degrees(theta))
    radial = Vector((x, y - yc, 0.0))
    radial = radial.normalized() if radial.length > 1e-6 else Vector((0, -1, 0))
    k = rr ** 2
    b = P.CHEEK
    p += radial * (b['amp'] * gauss(z, b['z'], b['zw']) * gauss(ang, b['ang'], b['angw']) * k)
    b = P.MUZZLE
    p += Vector((0, -1, 0)) * (b['amp'] * gauss(z, b['z'], b['zw']) * gauss(ang, b['ang'], b['angw']) * k)
    b = P.BROW
    p += radial * (b['amp'] * gauss(z, b['z'], b['zw']) * gauss(ang, b['ang'], b['angw']) * k)
    return p


class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.reg = self.bm.verts.layers.int.new('region')
        self.ears = self.bm.verts.layers.float.new('ear_s')
        self.sw = self.bm.faces.layers.int.new('swatch')

    def v(self, co, region):
        vert = self.bm.verts.new(co)
        vert[self.reg] = region
        return vert

    def f(self, verts, swatch=SW_FUR):
        face = self.bm.faces.new(verts)
        face[self.sw] = swatch
        return face

    # -- core -------------------------------------------------------------
    def build_core(self):
        rings = []
        for z in P.CORE_RING_Z:
            rings.append([self.v(core_point(z, th), REG_CORE) for th in THETA])
        self.core_rings = rings
        n = len(THETA)
        for r in range(len(rings) - 1):
            for k in range(n):
                a, b = rings[r][k], rings[r][(k + 1) % n]
                c, d = rings[r + 1][(k + 1) % n], rings[r + 1][k]
                self.f([a, b, c, d])
        self.bottom = self.cap_8x4(rings[0], P.CORE_RING_Z[0], -P.BOTTOM_DOME)
        self.top = self.cap_8x4(rings[-1], P.CORE_RING_Z[-1], P.TOP_DOME)

    def cap_8x4(self, ring, z, dome):
        grid = {}
        for k, (i, j) in enumerate(BOUND):
            grid[(i, j)] = ring[k]
        for i in range(1, 8):
            for j in range(1, 4):
                x, y = disc(i, j)
                rr = math.hypot(x, y)
                th = math.atan2(x, -y)
                p = core_point(z, th, rr)
                p.z = z + dome * (1 - rr * rr)
                grid[(i, j)] = self.v(p, REG_CORE)
        faces = {}
        for i in range(8):
            for j in range(4):
                q = [grid[(i, j)], grid[(i + 1, j)], grid[(i + 1, j + 1)], grid[(i, j + 1)]]
                faces[(i, j)] = self.f(q)
        return dict(grid=grid, faces=faces)

    def cut_cap_hole(self, cap, i0, j0):
        """Delete the 2x2 faces at (i0..i0+1, j0..j0+1) and return the 8-vertex hole loop."""
        g = cap['grid']
        for di in (0, 1):
            for dj in (0, 1):
                self.bm.faces.remove(cap['faces'][(i0 + di, j0 + dj)])
        self.bm.verts.remove(g[(i0 + 1, j0 + 1)])
        return [g[(i0, j0)], g[(i0 + 1, j0)], g[(i0 + 2, j0)], g[(i0 + 2, j0 + 1)],
                g[(i0 + 2, j0 + 2)], g[(i0 + 1, j0 + 2)], g[(i0, j0 + 2)], g[(i0, j0 + 1)]]

    def cut_side_hole(self, ring_mid, kmid):
        rings = self.core_rings
        n = len(THETA)
        ks = [(kmid - 1) % n, kmid, (kmid + 1) % n]
        rs = [ring_mid - 1, ring_mid, ring_mid + 1]
        rm = set()
        for a in range(2):
            for b in range(2):
                vs = {rings[rs[a]][ks[b]], rings[rs[a]][ks[b + 1]], rings[rs[a + 1]][ks[b]], rings[rs[a + 1]][ks[b + 1]]}
                for face in rings[rs[a]][ks[b]].link_faces:
                    if set(face.verts) == vs:
                        rm.add(face)
        for face in rm:
            self.bm.faces.remove(face)
        self.bm.verts.remove(rings[ring_mid][kmid])
        return [rings[rs[0]][ks[0]], rings[rs[0]][ks[1]], rings[rs[0]][ks[2]], rings[rs[1]][ks[2]],
                rings[rs[2]][ks[2]], rings[rs[2]][ks[1]], rings[rs[2]][ks[0]], rings[rs[1]][ks[0]]]

    # -- tubes ------------------------------------------------------------
    def tube(self, spec, region, nseg=8):
        """spec: list of (centre, ra, rb, hint, n). Returns list of rings."""
        rings = []
        cs = [Vector(s[0]) for s in spec]
        for idx, (c, ra, rb, hint, sn) in enumerate(spec):
            c = Vector(c)
            if idx == 0:
                t = cs[1] - cs[0]
            elif idx == len(spec) - 1:
                t = cs[-1] - cs[-2]
            else:
                t = cs[idx + 1] - cs[idx - 1]
            t.normalize()
            h = Vector(hint)
            a = (h - t * h.dot(t)).normalized()
            b = t.cross(a)
            e = 2.0 / sn
            ring = []
            for k in range(nseg):
                ph = 2 * math.pi * k / nseg
                ring.append(self.v(c + a * (ra * spow(math.cos(ph), e)) + b * (rb * spow(math.sin(ph), e)), region))
            rings.append(ring)
        for r in range(len(rings) - 1):
            for k in range(nseg):
                self.f([rings[r][k], rings[r][(k + 1) % nseg], rings[r + 1][(k + 1) % nseg], rings[r + 1][k]])
        return rings

    def bridge(self, loop_a, loop_b):
        n = len(loop_a)
        assert n == len(loop_b)
        def newell(loop):
            nrm = Vector()
            for i in range(len(loop)):
                p, q = loop[i].co, loop[(i + 1) % len(loop)].co
                nrm += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
            return nrm
        na = newell(loop_a)
        best = None
        for direction in (1, -1):
            lb = loop_b if direction == 1 else list(reversed(loop_b))
            if newell(lb).dot(na) <= 0:   # both loops must turn the same way about the shared axis (no twist)
                continue
            for off in range(n):
                d = sum((loop_a[i].co - lb[(i + off) % n].co).length for i in range(n))
                if best is None or d < best[0]:
                    best = (d, [lb[(i + off) % n] for i in range(n)])
        lb = best[1]
        for i in range(n):
            self.f([loop_a[i], loop_a[(i + 1) % n], lb[(i + 1) % n], lb[i]])

    def cap_2x2(self, ring, tip, region):
        c = self.v(tip, region)
        for q in range(4):
            self.f([c, ring[2 * q], ring[2 * q + 1], ring[(2 * q + 2) % 8]])

    # -- ears ---------------------------------------------------------------
    def build_ear(self, side):
        k = 1 if side == 'L' else -1
        region = REG_EAR_L if side == 'L' else REG_EAR_R
        B = Vector((P.EAR_BASE[0] * k, P.EAR_BASE[1], P.EAR_BASE[2]))
        R = ear_matrix(side)
        rings = []
        for s in P.EAR_S:
            W, T, C = table(P.EAR_W, s), table(P.EAR_T, s), table(P.EAR_CUP, s)
            ring = []
            for j in range(12):
                ph = 2 * math.pi * j / 12
                cx, sy = math.cos(ph), math.sin(ph)
                x = W * cx
                y = C * sy * sy + T * sy
                vert = self.v(B + R @ Vector((x * k, y, s)), region)
                vert[self.ears] = s
                ring.append(vert)
            rings.append(ring)
        for r in range(len(rings) - 1):
            s_mid = 0.5 * (P.EAR_S[r] + P.EAR_S[r + 1])
            for j in range(12):
                front = all(math.sin(2 * math.pi * jj / 12) < -0.6 for jj in (j, (j + 1) % 12))
                sw = SW_INNER if (front and 0.03 < s_mid < 0.33) else SW_FUR
                q = [rings[r][j], rings[r][(j + 1) % 12], rings[r + 1][(j + 1) % 12], rings[r + 1][j]]
                self.f(q, sw)
        self.ear_cap(rings[-1], B, R, k, P.EAR_S[-1], +0.020, region)
        self.ear_cap(rings[0], B, R, k, P.EAR_S[0], -0.012, region)
        return rings

    def ear_cap(self, ring, B, R, k, s, ds, region):
        idx = [(4, 1), (4, 2), (3, 2), (2, 2), (1, 2), (0, 2), (0, 1), (0, 0), (1, 0), (2, 0), (3, 0), (4, 0)]
        grid = {ij: ring[n] for n, ij in enumerate(idx)}
        W = table(P.EAR_W, s)
        for i in (1, 2, 3):
            u = (i - 2) / 2.0
            vert = self.v(B + R @ Vector((u * W * 0.75 * k, table(P.EAR_CUP, s) * 0.5, s + ds * (1 - 0.45 * u * u))), region)
            vert[self.ears] = s + ds
            grid[(i, 1)] = vert
        for i in range(4):
            for j in range(2):
                self.f([grid[(i, j)], grid[(i + 1, j)], grid[(i + 1, j + 1)], grid[(i, j + 1)]])

    # -- tail ---------------------------------------------------------------
    def build_tail(self):
        tb = bmesh.new()
        bmesh.ops.create_cube(tb, size=1.0)
        bmesh.ops.subdivide_edges(tb, edges=tb.edges[:], cuts=1, use_grid_fill=True)
        c = Vector(P.TAIL_C)
        vmap = {}
        for vert in tb.verts:
            d = vert.co.normalized()
            # a soft, slightly lumpy tuft (imperfect on purpose)
            lump = 1.0 + 0.06 * math.sin(5 * d.x + 2) * math.cos(4 * d.z + 1)
            vmap[vert] = self.v(c + Vector((d.x * P.TAIL_R[0], d.y * P.TAIL_R[1], d.z * P.TAIL_R[2])) * lump, REG_TAIL)
        for face in tb.faces:
            self.f([vmap[v] for v in face.verts])
        tb.free()


def ear_matrix(side):
    k = 1 if side == 'L' else -1
    yaw = Matrix.Rotation(P.EAR_YAW * k, 3, 'Z')
    back = Matrix.Rotation(-P.EAR_BACK, 3, 'X')
    splay = Matrix.Rotation(P.EAR_SPLAY * k, 3, 'Y')
    return splay @ back @ yaw


def ear_point(side, s):
    k = 1 if side == 'L' else -1
    B = Vector((P.EAR_BASE[0] * k, P.EAR_BASE[1], P.EAR_BASE[2]))
    return B + ear_matrix(side) @ Vector((0, 0, s))


def mirror(p, k):
    return (p[0] * k, p[1], p[2])


def arm_spec(k):
    spec = []
    for i, (c, ra, rb) in enumerate(P.ARM_PATH):
        spec.append((mirror(c, k), ra, rb, (0, -1, 0), 2.0))
    return spec


def leg_spec(k, hole_centre):
    """A short leg stub from the seat down into the foot (the foot is its own shell)."""
    hc = Vector(hole_centre)
    ax = P.ANKLE[0]
    spec = [
        (tuple(hc + Vector((0.010 * k, 0.002, -0.016))), 0.066, 0.066, (0, -1, 0), 2.0),
        (((ax - 0.006) * k, 0.010, 0.058), 0.060, 0.060, (0, -1, 0), 2.0),
    ]
    return spec, (ax * k, 0.010, 0.030)


FOOT_RINGS = [  # s along the foot from the ankle, z of the centre, half height, half width
    (-0.050, 0.040, 0.022, 0.030), (-0.036, 0.042, 0.036, 0.046), (-0.012, 0.044, 0.045, 0.055),
    (0.030, 0.042, 0.044, 0.059), (0.075, 0.038, 0.040, 0.057), (0.115, 0.033, 0.035, 0.053),
    (0.150, 0.029, 0.031, 0.045), (0.176, 0.026, 0.026, 0.033)]


def foot_spec(k):
    yaw = P.FOOT_YAW
    f = Vector((math.sin(yaw) * k, -math.cos(yaw), 0))
    A = Vector((P.ANKLE[0] * k, P.ANKLE[1], 0.0))
    spec = []
    for s, z, h, w in FOOT_RINGS:
        c = A + f * s
        spec.append(((c.x, c.y, z), h, w, (0, 0, 1), 2.6))
    heel = A + f * (-0.062)
    toe = A + f * 0.190
    return spec, (heel.x, heel.y, 0.036), (toe.x, toe.y, 0.022)


def build_cage():
    """Return the bmesh of the cage plus info for rigging."""
    B = Builder()
    B.build_core()
    holes = {}
    holes['armL'] = B.cut_side_hole(P.ARM_HOLE_RING, 6)
    holes['armR'] = B.cut_side_hole(P.ARM_HOLE_RING, 18)
    holes['legL'] = B.cut_cap_hole(B.bottom, 5, 1)
    holes['legR'] = B.cut_cap_hole(B.bottom, 1, 1)
    for side, k, reg in (('L', 1, REG_ARM_L), ('R', -1, REG_ARM_R)):
        rings = B.tube(arm_spec(k), reg)
        B.bridge(holes['arm' + side], rings[0])
        B.cap_2x2(rings[-1], mirror(P.ARM_TIP, k), reg)
    for side, k, reg in (('L', 1, REG_LEG_L), ('R', -1, REG_LEG_R)):
        hc = sum((v.co for v in holes['leg' + side]), Vector()) / 8
        spec, tip = leg_spec(k, hc)
        rings = B.tube(spec, reg)
        B.bridge(holes['leg' + side], rings[0])
        B.cap_2x2(rings[-1], tip, reg)
        spec, heel, toe = foot_spec(k)
        rings = B.tube(spec, reg)
        B.cap_2x2(rings[0], heel, reg)
        B.cap_2x2(rings[-1], toe, reg)
    B.build_ear('L')
    B.build_ear('R')
    B.build_tail()
    bmesh.ops.remove_doubles(B.bm, verts=B.bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(B.bm, faces=B.bm.faces)
    return B
