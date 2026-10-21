"""Jitter test: largest frame-to-frame acceleration (second difference, cm per frame^2) of the racquet or bat
head, the left paw and the left ear tip, per clip, away from the contact frame. Smooth motion keeps these
small and even; a flip or a twitch shows as a spike well above the clip's typical value.

BLEND=path Blender -b --python jitter.py
"""
import os, json
import bpy
from mathutils import Vector
path = os.environ.get('BLEND', os.path.expanduser('~/scout-games/art/scout/scout.blend'))
bpy.ops.wm.open_mainfile(filepath=path)
rig = bpy.data.objects['Scout_Rig']
S = bpy.context.scene
if os.environ.get('REBAKE'):
    import sys, importlib
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
    for m in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
        importlib.reload(m)
    byname = {c['name']: c for c in scout_clips.CLIPS}
    d = scout_motion.rest_defaults(rig)
    for n in os.environ['REBAKE'].split(','):
        if n in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[n])
        mm = scout_motion.bake_clip(rig, byname[n], d)
        print('JIT rebaked', n, mm['metrics'])
meta = json.load(open(os.path.expanduser('~/scout-games/art/scout/scout_anims.json')))
for name in (os.environ['REBAKE'].split(',') if os.environ.get('REBAKE') else ('ready', 'split_step', 'forehand', 'backhand', 'serve', 'bat_stance', 'cover_drive')):
    if name not in bpy.data.actions:
        continue
    act = bpy.data.actions[name]
    rig.animation_data.action = act
    if name not in meta['clips']:   # a clip not built yet: take contact and prop from its definition
        import scout_clips as _C
        _d = {c['name']: c for c in _C.CLIPS}[name]
        meta['clips'][name] = dict(prop=_d.get('prop', 'racquet'), contact=(_d['contact'] + 1) if 'contact' in _d else None)
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    pts = {'head': [], 'pawL': [], 'ear': []}
    prop_len = 0.50 if meta['clips'][name].get('prop') == 'bat' else 0.48
    for f in range(a, b + 1):
        S.frame_set(f)
        sm = rig.pose.bones['hand_R_prop'].matrix
        pts['head'].append(sm.translation + sm.to_3x3().col[1].normalized() * prop_len)
        pts['pawL'].append(rig.pose.bones['hand_L_prop'].matrix.translation.copy())
        pts['ear'].append(rig.pose.bones['earL3'].matrix.translation.copy())
    c = meta['clips'][name].get('contact')
    out = []
    for key, ps in pts.items():
        acc = []
        for i in range(1, len(ps) - 1):
            f = a + i
            if c and abs(f - c) <= 2:
                continue
            acc.append(((ps[i - 1] - 2 * ps[i] + ps[i + 1]).length * 100, f))
        acc.sort()
        med = acc[len(acc) // 2][0]
        mx, fm = acc[-1]
        out.append('%s max %.2f at f%d (median %.2f, ratio %.1f)' % (key, mx, fm, med, mx / max(med, 0.05)))
    print('JIT', name, ' | '.join(out))

if os.environ.get('PATHCLIP'):
    for name in os.environ['PATHCLIP'].split(','):
        rig.animation_data.action = bpy.data.actions[name]
        ln = 0.50 if meta['clips'][name].get('prop') == 'bat' else 0.48
        prev = pv = None
        for f in range(1, int(bpy.data.actions[name].frame_range[1]) + 1):
            S.frame_set(f)
            sm = rig.pose.bones['hand_R_prop'].matrix
            h = sm.translation + sm.to_3x3().col[1].normalized() * ln
            if prev is not None:
                v = (h - prev) * 100
                turn = 0 if pv is None or pv.length < 1e-6 or v.length < 1e-6 else pv.angle(v) * 57.3
                el = rig.pose.bones['lowerArmR'].matrix.translation
                print('PTH %s f%02d |v| %5.1f turn %4.0f elbow (%.2f %.2f %.2f)' % (name, f, v.length, turn, el.x, el.y, el.z))
                pv = v
            prev = h
