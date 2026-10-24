"""Move bat keys out of the body (the clearance counterpart of key_report's wrist projection).

CLIPS=cover_drive,pull Blender -b --python clear_keys.py
For each authored key: solve the pose, build the deformed body (subdivision on) and test the bat below the right paw
as clearance.py does (the handle and the shoulder of the bat). If the bat passes through the body, move the key's
grip toward the nearest surface from the point deepest inside by half that depth plus MARGIN, tilt the bat the same
way for the other half, and solve again (up to 6 times). The moved grips go to
scout_clips_tuned.json, which overrides the authored keys, so scout_clips.py keeps the coaching intent.
Then, between keys: bake, test every frame, and add a pushed-out key in the middle of each run of frames where
the bat passes through the body (stored as '+frame' entries, which apply_tuned inserts); repeat up to PASSES times.
Run clearance.py with REBAKE afterwards to check every frame.
"""
import os
import sys
import json
import importlib
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
for m in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
    importlib.reload(m)
M, C = scout_motion, scout_clips
ART = os.path.dirname(HERE)
MARGIN = float(os.environ.get('MARGIN', '0.03'))
BAT = [0.12, 0.18, 0.24, 0.30]   # metres below the grip socket: the handle below the paw and the shoulder of the bat
# (the right paw's own mesh wraps the handle to about 0.09 m below the socket)
RAY = Vector((0.31, 0.17, 0.94)).normalized()
bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
rig = bpy.data.objects['Scout_Rig']
body = bpy.data.objects['Scout_Body']
for md in body.modifiers:
    if md.type == 'SOLIDIFY':
        md.show_viewport = False
defaults = M.rest_defaults(rig)
byname = {c['name']: c for c in C.CLIPS}
tuned = json.load(open(C.TUNED_PATH))


def inside(bvh, p):
    n, q = 0, p.copy()
    for _ in range(40):
        hit = bvh.ray_cast(q, RAY)
        if hit[0] is None:
            break
        n += 1
        q = hit[0] + RAY * 1e-4
    return n % 2 == 1


def deepest():
    """The bat point deepest inside the body: (depth + MARGIN, the way out, its distance down the bat) or (0, None, 0)."""
    ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    me.transform(body.matrix_world)
    bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    ev.to_mesh_clear()
    m = rig.matrix_world @ rig.pose.bones['hand_R_prop'].matrix
    best = (0.0, None, 0.0)
    for t in BAT:
        p = m.translation + m.to_3x3().col[1].normalized() * t
        loc, nrm, idx, dist = bvh.find_nearest(p)
        if loc is None:
            continue
        if not inside(bvh, p):
            continue
        need, out = dist + MARGIN, (loc - p).normalized() if dist > 1e-6 else nrm
        if need > best[0]:
            best = (need, out, t)
    return best


def tilt_bat(key, out, need, t):
    """Turn the bat away from the body so the point t metres down it moves out by about half the depth (Scout's arms
    are short and his head is large: moving the paws alone cannot clear a bat that runs up through the head)."""
    if 'shaft' not in key or t <= 0:
        return
    sh = Vector(key['shaft']).normalized()
    sh = (sh + out * (0.5 * need / t)).normalized()
    key['shaft'] = tuple(round(x, 4) for x in sh)


for n in os.environ.get('CLIPS', 'cover_drive').split(','):
    clip = byname[n]
    entry = tuned.setdefault(n, {})
    rig.animation_data.action = None        # the solver poses the rig; an active action would overwrite it on update
    for key in clip['keys']:
        if 'grip' not in key:
            continue
        f = key['f']
        moved = Vector()
        for it in range(6):
            M.solve_frame(rig, M.Tracks(clip, defaults), f)
            bpy.context.view_layer.update()
            need, out, t = deepest()
            if need <= 0.004:
                break
            push = out * (0.5 * need + 0.003)
            key['grip'] = tuple(round(a + b, 4) for a, b in zip(key['grip'], push))
            tilt_bat(key, out, need, t)
            moved += push
        if moved.length > 0.001:
            e = entry.setdefault(str(f), {})
            e['grip'] = list(key['grip'])
            if 'shaft' in key:
                e['shaft'] = [round(x, 4) for x in key['shaft']]
            print('CLEARKEY %s f%02d moved %.1f cm' % (n, f, moved.length * 100))
    # between keys: bake, test every frame, add a pushed-out key in the middle of each run of failing frames
    for npass in range(int(os.environ.get('PASSES', '3'))):
        if n in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[n])
        M.bake_clip(rig, clip, defaults)
        rig.animation_data.action = bpy.data.actions[n]
        bad = []
        for f in range(clip['frames']):
            bpy.context.scene.frame_set(f + 1)
            if deepest()[0] > 0:
                bad.append(f)
        runs, cur = [], []
        for f in bad:
            if cur and f != cur[-1] + 1:
                runs.append(cur)
                cur = []
            cur.append(f)
        if cur:
            runs.append(cur)
        keyed = {kk['f'] for kk in clip['keys']}
        rig.animation_data.action = None
        added = 0
        for run in runs:
            f = run[len(run) // 2]
            if f in keyed:
                continue
            T = M.Tracks(clip, defaults)
            sh, fc = T.racquet(f)
            key = {name: tuple(T.sample(name, f)) for name in M.DIMS if any(name in kk for kk in clip['keys'])}
            key.update(shaft=tuple(sh), face=tuple(fc), f=f)
            clip['keys'].append(key)
            clip['keys'].sort(key=lambda d: d['f'])
            for it in range(6):
                M.solve_frame(rig, M.Tracks(clip, defaults), f)
                bpy.context.view_layer.update()
                need, out, t = deepest()
                if need <= 0.004:
                    break
                key['grip'] = tuple(round(a + b, 4) for a, b in zip(key['grip'], out * (0.5 * need + 0.003)))
                tilt_bat(key, out, need, t)
            entry['+%d' % f] = {kk: [round(x, 4) for x in v] for kk, v in key.items() if kk != 'f'}
            added += 1
        print('CLEARKEY %s pass %d: %d frames inside, %d keys added' % (n, npass + 1, len(bad), added))
        if not added:
            break
json.dump(tuned, open(C.TUNED_PATH, 'w'), indent=1)
print('CLEARKEY wrote', C.TUNED_PATH)
