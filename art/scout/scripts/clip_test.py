"""Iteration loop for clips: re-bake named clips in scout.blend (not saved) and print diagnostics.

CLIPS=forehand,serve STRIP=1 Blender -b --python clip_test.py
STRIP=1 also renders renders/_iter/strip_<clip>.png (every few frames, three-quarter view).
"""
import os
import sys
import math
import importlib
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scout_params, scout_geo, scout_rig, scout_motion, scout_clips, scout_img
for m in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips, scout_img):
    importlib.reload(m)
R, M, C, I = scout_rig, scout_motion, scout_clips, scout_img
ART = os.path.dirname(HERE)
OUT = os.path.join(ART, 'renders', '_iter')
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
S = bpy.context.scene
rig = bpy.data.objects['Scout_Rig']
names = os.environ.get('CLIPS', 'forehand').split(',')
defaults = M.rest_defaults(rig)
byname = {c['name']: c for c in C.CLIPS}
for n in names:
    clip = byname[n]
    if n in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[n])
    meta = M.bake_clip(rig, clip, defaults)
    print('CLIP', n, meta['metrics'], 'contact', meta.get('contact_point_blender'))
    for p in meta['per_frame']:
        flag = ' <<' if p['over'] > 5 or p['grip_err'] > 0.02 or p['L'][3] > 5 or p['L'][4] > 0.03 else ''
        print('  f%02d R%s over %5.1f roll %4.0f reach %.2f gerr %.3f | L%s | knee %.0f/%.0f heel %.0f/%.0f%s' % (
            p['f'], p['R'], p['over'], p['roll'], p['reach'], p['grip_err'], p['L'], p['kneeL'], p['kneeR'],
            p['heelL'], p['heelR'], flag))
    if os.environ.get('STRIP'):
        S.render.film_transparent = True
        S.eevee.taa_render_samples = 8
        cam = bpy.data.objects['Camera']
        sun = bpy.data.objects['Key']
        sun_rot = sun.rotation_euler.copy()
        az = math.radians(float(os.environ.get('AZ', '-40' if clip.get('sport') == 'tennis' else '-120')))
        t = Vector([float(x) for x in os.environ.get('TGT', '0,-0.15,0.80').split(',')])
        dist = 6.6
        cam.data.type = 'PERSP'
        cam.data.lens = float(os.environ.get('LENS', '95'))
        cam.location = t + Vector((dist * math.sin(az), -dist * math.cos(az), 0.9))
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler.z = sun_rot.z + az
        S.render.resolution_x, S.render.resolution_y = [int(x) for x in os.environ.get('RES', '300,420').split(',')]
        bpy.data.objects['prop_racquet'].hide_render = clip.get('prop') != 'racquet'
        bpy.data.objects['prop_bat'].hide_render = clip.get('prop') != 'bat'
        rig.animation_data.action = bpy.data.actions[n]
        step = max(1, clip['frames'] // 10)
        frames = list(range(1, clip['frames'] + 1, step))
        if os.environ.get('FRAMES'):
            frames = [int(x) for x in os.environ['FRAMES'].split(',')]
        if 'contact' in meta and meta['contact'] not in frames:
            frames = sorted(frames + [meta['contact']])
        imgs = []
        for f in frames:
            S.frame_set(f)
            p = os.path.join(OUT, f'_f.png')
            S.render.filepath = p
            bpy.ops.render.render(write_still=True)
            img = I.over(I.load(p), I.hex_rgb('#F2EBE8'))
            if f == meta.get('contact'):
                img[:6, :, :3] = I.hex_rgb('#FF5408')
            imgs.append(img)
        import numpy as np
        I.save(np.concatenate(imgs, 1), os.path.join(OUT, f'strip_{n}.png'))
        print('STRIP frames', frames)
