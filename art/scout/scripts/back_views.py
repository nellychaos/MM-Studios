"""Scout from behind in the game cameras: idle, ready, split step and a forehand, for shape reviews.

Render panels:   BLEND=old.blend TAG=before Blender -b --python back_views.py
                 TAG=after Blender -b --python back_views.py           (scout.blend)
Compose sheet:   COMPOSE=before,after OUT=renders/x.png Blender -b --python back_views.py
Cameras (Scout faces -Y, so behind is +Y; Smash draws Scout at 1.45x, so distances are divided by 1.45):
  BACK       orthographic, straight behind
  FOLLOW     6.5 m behind and 3.4 m above the player
  BROADCAST  behind the end stand: 16 m behind and 10.5 m above the baseline player
"""
import os
import sys
import math
import bpy
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scout_img as I
ART = os.path.dirname(HERE)
TMP = os.path.join(ART, 'renders', '_tmp')
os.makedirs(TMP, exist_ok=True)
SNOW, BROWN = I.hex_rgb('#F2EBE8'), I.hex_rgb('#0A0805')
FONT = os.path.expanduser('~/Library/Fonts/Inter-VariableFont_slnt,wght.ttf')
POSES = [('idle', 1, 'IDLE'), ('ready', 1, 'READY'), ('split_step', 13, 'SPLIT STEP'), ('forehand', 13, 'FOREHAND')]
CAMS = ['BACK', 'FOLLOW', 'BROADCAST']
S15 = 1.45


def setup(path):
    bpy.ops.wm.open_mainfile(filepath=path)
    for im in bpy.data.images:
        if 'palette' in im.name:
            im.filepath = os.path.join(ART, 'scout_palette.png')
            im.reload()
    S = bpy.context.scene
    S.render.film_transparent = True
    S.eevee.taa_render_samples = 16
    S.render.resolution_x, S.render.resolution_y = 420, 600
    return S


def pose(clip, f):
    rig = bpy.data.objects['Scout_Rig']
    rig.animation_data.action = bpy.data.actions[clip]
    bpy.context.scene.frame_set(f)
    bpy.data.objects['prop_racquet'].hide_render = clip == 'idle'
    bpy.data.objects['prop_bat'].hide_render = True


def cam(kind):
    c = bpy.data.objects['Camera']
    sun = bpy.data.objects['Key']
    tgt = Vector((0, 0, 0.72))
    if kind == 'BACK':
        c.data.type = 'ORTHO'
        c.data.ortho_scale = 1.9
        c.location = (0, 6, 0.82)
        c.rotation_euler = (math.pi / 2, 0, math.pi)
        return
    c.data.type = 'PERSP'
    if kind == 'FOLLOW':
        c.location = Vector((0.0, 6.5 / S15, 3.4 / S15))
        c.data.lens = 95
    else:
        c.location = Vector((0.0, 16.0 / S15, 10.5 / S15))
        c.data.lens = 210
    c.rotation_euler = (tgt - c.location).to_track_quat('-Z', 'Y').to_euler()


def panels(tag):
    S = setup(os.environ.get('BLEND', os.path.join(ART, 'scout.blend')))
    for clip, f, _ in POSES:
        pose(clip, f)
        for k in CAMS:
            cam(k)
            S.render.filepath = os.path.join(TMP, 'bv_%s_%s_%s.png' % (tag, clip, k))
            bpy.ops.render.render(write_still=True)
    print('BV_DONE', tag)


def label(text, w, h, rgb, size):
    ls = bpy.data.scenes.get('Labels') or bpy.data.scenes.new('Labels')
    ls.render.engine = 'BLENDER_EEVEE'
    ls.view_settings.view_transform = 'Standard'
    ls.render.film_transparent = True
    if not ls.camera:
        cd = bpy.data.cameras.new('LabelCam')
        cd.type = 'ORTHO'
        c = bpy.data.objects.new('LabelCam', cd)
        ls.collection.objects.link(c)
        c.location = (0, 0, 5)
        ls.camera = c
        td = bpy.data.curves.new('LabelText', 'FONT')
        try:
            td.font = bpy.data.fonts.load(FONT)
        except Exception:
            pass
        td.align_x, td.align_y = 'CENTER', 'CENTER'
        t = bpy.data.objects.new('LabelText', td)
        ls.collection.objects.link(t)
        mt = bpy.data.materials.new('LabelMat')
        nt = mt.node_tree
        nt.nodes.clear()
        o = nt.nodes.new('ShaderNodeOutputMaterial')
        e = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(e.outputs[0], o.inputs[0])
        td.materials.append(mt)
    t = ls.objects['LabelText']
    vis_w = 10.0 * w / max(w, h)
    t.data.body = text
    t.data.size = min(size, 0.92 * vis_w / (0.56 * max(len(text), 1)))
    t.data.materials[0].node_tree.nodes['Emission'].inputs['Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    ls.camera.data.ortho_scale = 10.0
    ls.render.resolution_x, ls.render.resolution_y = w, h
    p = os.path.join(TMP, 'cmp_label.png')
    ls.render.filepath = p
    bpy.ops.render.render(write_still=True, scene='Labels')
    return I.load(p)


def compose(tags, out):
    """Rows: each tag x camera; columns: the poses. A caption under every panel."""
    pw, ph, cap, pad = 420, 600, 46, 16
    rows = [(t, k) for t in tags for k in CAMS]
    C = I.canvas(pad + len(rows) * (ph + cap + pad), pad + len(POSES) * (pw + pad), SNOW)
    for r, (tag, k) in enumerate(rows):
        for c, (clip, f, name) in enumerate(POSES):
            img = I.over(I.load(os.path.join(TMP, 'bv_%s_%s_%s.png' % (tag, clip, k))), SNOW)
            y, x = pad + r * (ph + cap + pad), pad + c * (pw + pad)
            I.paste(C, img, y, x)
            I.paste(C, label('%s  %s  %s' % (tag.upper(), name, k), pw, cap, BROWN, 0.5), y + ph, x)
    I.save(C, out)
    print('BV_SHEET', out)


if os.environ.get('COMPOSE'):
    compose(os.environ['COMPOSE'].split(','), os.environ.get('OUT', os.path.join(ART, 'renders', 'back_views.png')))
else:
    panels(os.environ.get('TAG', 'after'))
