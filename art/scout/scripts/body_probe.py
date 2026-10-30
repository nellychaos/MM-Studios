"""Paw and prop clearance against Scout's deformed body, shared by stroke_check.py and fix_strokes.py.

Probe(rig, body) once per file, then per frame: p.update() (the body as the games skin it: one level of subdivision,
no outline shell), p.paws() and p.prop(kind).

- Paws: the Sixes stance check (sixes/prototype/tools/live_fixes_check.mjs, `stance`), the same torso model. The torso
  is the body vertices whose largest bone weight is hips, spine, chest or neck. For a point between the hips and the
  neck, the torso surface in its direction is the furthest torso vertex within a height slice and a 20 degree cone;
  the point is inside when it is closer to the spine line than that surface less a margin. The points are the heads of
  handR, handL and hand_R_prop. The slice (0.05) and the margin (0.01) are game metres at Sixes' 1.45 scale.
- Prop: points along the bat or racquet from 0.12 m past the grip socket (the paw wraps the handle to about 0.09 m)
  to the tip, every 0.06 m, against the whole body: a point is inside when a ray from it crosses the surface an odd
  number of times. A point inside a paw is the grip, not a fault.
"""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GAME_SCALE = 1.45
SLICE, MARGIN, CONE = 0.05 / GAME_SCALE, 0.01 / GAME_SCALE, 0.94
PAWS = ['handR', 'handL', 'hand_R_prop']
PAW_BONES = ('handL', 'handR', 'handEndL', 'handEndR', 'hand_L_prop', 'hand_R_prop')
RAY = Vector((0.31, 0.17, 0.94)).normalized()


class Probe:
    def __init__(self, rig, body):
        self.rig, self.body = rig, body
        for md in body.modifiers:
            if md.type == 'SOLIDIFY':
                md.show_viewport = False
        self.length = {}
        for pn in ('bat', 'racquet'):
            ob = bpy.data.objects['prop_' + pn]
            self.length[pn] = max(v.co.y for v in ob.data.vertices) * ob.scale.y
        self.ts = {pn: [round(float(t), 2) for t in np.arange(0.12, L - 0.01, 0.06)] for pn, L in self.length.items()}
        ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        bones = {b.name for b in rig.data.bones}
        gname = {g.index: g.name for g in body.vertex_groups if g.name in bones}   # bone weights only (not outline_w)

        def top(v):
            gs = [g for g in v.groups if g.group in gname]
            return gname[max(gs, key=lambda g: g.weight).group] if gs else ''
        vbone = [top(v) for v in me.vertices]
        self.trunk = np.array([b in ('hips', 'spine', 'chest', 'neck') for b in vbone])
        self.fbone = []
        for poly in me.polygons:
            bs = [vbone[i] for i in poly.vertices]
            self.fbone.append(max(set(bs), key=bs.count))
        ev.to_mesh_clear()

    def update(self):
        ev = self.body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        mw = np.array(self.body.matrix_world)
        self.co = co @ mw[:3, :3].T + mw[:3, 3]
        self.bvh = BVHTree.FromPolygons([Vector(c) for c in self.co], [tuple(p.vertices) for p in me.polygons])
        ev.to_mesh_clear()
        rw = self.rig.matrix_world
        self.a = np.array(rw @ self.rig.pose.bones['hips'].head, dtype=float)
        c = np.array(rw @ self.rig.pose.bones['neck'].head, dtype=float)
        self.L = float(np.linalg.norm(c - self.a))
        self.ax = (c - self.a) / self.L
        t = (self.co[self.trunk] - self.a) @ self.ax
        self.tv, self.rv = t, (self.co[self.trunk] - self.a) - np.outer(t, self.ax)
        self.rl = np.linalg.norm(self.rv, axis=1)

    def torso(self, p):
        """(depth inside in m, the outward direction) for a point, or (0, None)."""
        d = np.array(p, dtype=float) - self.a
        t = d @ self.ax
        if t < 0 or t > self.L:
            return 0.0, None
        radial = d - self.ax * t
        rr = float(np.linalg.norm(radial))
        if rr < 1e-9:
            return 1.0, None
        dirn = radial / rr
        sel = np.where((np.abs(self.tv - t) <= SLICE) & (self.rl > 1e-6))[0]
        sel = sel[(self.rv[sel] @ dirn) / self.rl[sel] > CONE]
        if not len(sel):
            return 0.0, None
        surf = float((self.rv[sel] @ dirn).max())
        depth = surf - MARGIN - rr
        return (float(depth), Vector(dirn)) if surf > 0 and depth > 0 else (0.0, None)

    def paws(self):
        """{probe: (depth, outward direction)} for the probes inside the torso."""
        out = {}
        for b in PAWS:
            depth, dirn = self.torso(self.rig.matrix_world @ self.rig.pose.bones[b].head)
            if depth > 0:
                out[b] = (depth, dirn)
        return out

    def _ray_inside(self, p):
        n, q = 0, p.copy()
        for _ in range(40):
            hit = self.bvh.ray_cast(q, RAY)
            if hit[0] is None:
                break
            n += 1
            q = hit[0] + RAY * 1e-4
        return n % 2 == 1

    def prop(self, kind):
        """[(t, body part, distance to the surface, the way out)] for the prop points inside the body."""
        if kind not in self.ts:
            return []
        m = self.rig.matrix_world @ self.rig.pose.bones['hand_R_prop'].matrix
        ax = m.to_3x3().col[1].normalized()
        hits = []
        for t in self.ts[kind]:
            p = m.translation + ax * t
            if self._ray_inside(p):
                loc, nrm, idx, dist = self.bvh.find_nearest(p)
                part = self.fbone[idx]
                if part not in PAW_BONES:      # inside a paw is the grip
                    out = (loc - p).normalized() if dist > 1e-6 else nrm
                    hits.append((t, part, dist, out))
        return hits
