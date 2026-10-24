"""Bat clearance against the body: does the bat pass through the torso or the legs?

CLIPS=bat_stance,cover_drive Blender -b --python clearance.py
REBAKE=bat_stance CLIPS=bat_stance ...    bakes the listed clips from scout_clips.py first (no full build needed)
For every frame, points along the bat from just below the right paw down the handle and the shoulder of the blade
(0.12 to 0.30 m below the grip socket) are tested against the deformed body (subdivision on). A point is inside when
a ray from it crosses the body surface an odd number of times. The handle inside the paws is a grip, not a fault,
so the part of the handle the paws hold is not tested. Prints, per clip, the frames with any point inside and the
first such frame.
"""
import os
import json
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.open_mainfile(filepath=os.environ.get('BLEND', os.path.join(ART, 'scout.blend')))
S = bpy.context.scene
rig = bpy.data.objects['Scout_Rig']
body = bpy.data.objects['Scout_Body']
for md in body.modifiers:
    if md.type == 'SOLIDIFY':
        md.show_viewport = False
meta = json.load(open(os.path.join(ART, 'scout_anims.json')))['clips']
if os.environ.get('REBAKE'):   # bake these clips in memory from scout_clips.py first (the .blend is not saved)
    import sys
    import importlib
    sys.path.insert(0, os.path.join(ART, 'scripts'))
    import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
    for mod in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
        importlib.reload(mod)
    byname = {c['name']: c for c in scout_clips.CLIPS}
    for n in os.environ['REBAKE'].split(','):
        if n in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[n])
        meta[n] = scout_motion.bake_clip(rig, byname[n], scout_motion.rest_defaults(rig))
BAT = [0.12, 0.18, 0.24, 0.30]   # metres below the grip socket: the handle below the paw and the shoulder of the bat
# (the right paw's own mesh wraps the handle to about 0.09 m below the socket)
RAY = Vector((0.31, 0.17, 0.94)).normalized()


def inside(bvh, p):
    n, q = 0, p.copy()
    for _ in range(40):
        hit = bvh.ray_cast(q, RAY)
        if hit[0] is None:
            break
        n += 1
        q = hit[0] + RAY * 1e-4
    return n % 2 == 1


report = {}
for n in os.environ.get('CLIPS', 'bat_stance').split(','):
    rig.animation_data.action = bpy.data.actions[n]
    worst = (0.0, '', 0)
    per_frame = []
    for f in range(1, meta[n]['frames'] + 1):
        S.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        ev = body.evaluated_get(dg)
        me = ev.to_mesh()
        me.transform(body.matrix_world)
        bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        ev.to_mesh_clear()
        m = rig.matrix_world @ rig.pose.bones['hand_R_prop'].matrix
        hits = [t for t in BAT if inside(bvh, m.translation + m.to_3x3().col[1].normalized() * t)]
        per_frame.append(len(hits))
        if hits and not worst[1]:
            worst = (1.0, 'bat %+.2f' % hits[0], f)
    bad = [i + 1 for i, x in enumerate(per_frame) if x]
    report[n] = dict(frames_inside=len(bad), frames=len(per_frame), first=worst[2], point=worst[1], which=bad)
    print('CLEAR %-14s bat inside the body in %2d of %d frames%s' % (
        n, len(bad), len(per_frame), ('  (first: frame %d, %s)' % (worst[2], worst[1])) if bad else ''))
json.dump(report, open(os.path.join(ART, 'renders', 'clearance.json'), 'w'), indent=1)
