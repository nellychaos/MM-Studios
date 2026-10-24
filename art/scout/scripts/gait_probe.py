"""Gait checks on the baked clips: the grounded-foot speed and the hips' travel against the root.

CLIPS=walk,run,sprint Blender -b --python gait_probe.py
Foot speed: the toe of each foot on every frame, kept only where that foot is within 1.2 cm of the ground at both
ends of the frame step; the median of those speeds should equal the clip's stored `speed` (no foot slide when the
game moves the root at that speed). Hips: the hips bone's fore-and-aft (y) and sideways (x) range against the root
over the cycle, and the largest change from one frame to the next (a snap shows as a large step).
"""
import os
import json
import bpy

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
rig = bpy.data.objects['Scout_Rig']
S = bpy.context.scene
meta = json.load(open(os.path.join(ART, 'scout_anims.json')))['clips']
for n in os.environ.get('CLIPS', 'walk,run,sprint').split(','):
    rig.animation_data.action = bpy.data.actions[n]
    N = meta[n]['frames']
    feet, hips = [], []
    for f in range(1, N + 2):
        S.frame_set(f)
        r = {}
        for s in 'LR':
            b = rig.pose.bones['foot' + s]
            p, h = rig.matrix_world @ b.tail, rig.matrix_world @ b.head
            r[s] = (p.x, p.y, min(p.z, h.z))
        feet.append(r)
        hp = rig.matrix_world @ rig.pose.bones['hips'].head
        hips.append((hp.x, hp.y))
    zmin = min(min(r['L'][2], r['R'][2]) for r in feet)
    sp = []
    for i in range(N):
        for s in 'LR':
            if feet[i][s][2] < zmin + 0.012 and feet[i + 1][s][2] < zmin + 0.012:
                dx, dy = feet[i + 1][s][0] - feet[i][s][0], feet[i + 1][s][1] - feet[i][s][1]
                sp.append(abs(dx if abs(dx) > abs(dy) else dy) * 30)
    sp.sort()
    med = sp[len(sp) // 2] if sp else 0.0
    hx, hy = [h[0] for h in hips[:N]], [h[1] for h in hips[:N]]
    sx = max(abs(hx[i + 1] - hx[i]) for i in range(N - 1))
    sy = max(abs(hy[i + 1] - hy[i]) for i in range(N - 1))
    print('GAIT %-13s speed stored %.3f measured %.3f | hips fore-aft range %.3f (max step %.3f), side range %.3f '
          '(max step %.3f)' % (n, meta[n].get('speed') or 0.0, med, max(hy) - min(hy), sy, max(hx) - min(hx), sx))
