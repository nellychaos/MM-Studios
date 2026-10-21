"""Before and after sheet for a shape change: front and side silhouettes (signature pose) and the Smash
Follow camera view from behind and above (ready stance), as a silhouette and in the toon look.

Render panels:   BLEND=old.blend TAG=before Blender -b --python compare_versions.py
                 BLEND=scout.blend TAG=after Blender -b --python compare_versions.py
Compose sheet:   COMPOSE=before,after OUT=renders/x.png Blender -b --python compare_versions.py
"""
import os, sys, math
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
COLS = ['FRONT', 'SIDE', 'GAME VIEW, BEHIND AND ABOVE', 'GAME VIEW, TOON']


def setup(path):
    bpy.ops.wm.open_mainfile(filepath=path)
    for im in bpy.data.images:
        if 'palette' in im.name:
            im.filepath = os.path.join(ART, 'scout_palette.png')
            im.reload()
    S = bpy.context.scene
    S.render.film_transparent = True
    S.eevee.taa_render_samples = 16
    return S


def pose(clip, f):
    rig = bpy.data.objects['Scout_Rig']
    rig.animation_data.action = bpy.data.actions[clip]
    bpy.context.scene.frame_set(f)
    face = bpy.data.objects['Scout_Face']
    for kb in face.data.shape_keys.key_blocks[1:]:
        kb.value = 0.0
    for n in ('prop_racquet', 'prop_bat'):
        if n in bpy.data.objects:
            bpy.data.objects[n].hide_render = True


def mask_mode(on, saved={}):
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]
    if on:
        m = bpy.data.materials.new('MaskBlack')
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = (0.02, 0.02, 0.02, 1)
        nt.links.new(e.outputs[0], out.inputs[0])
        for o in objs:
            saved[o.name] = [s.material for s in o.material_slots]
            for s in o.material_slots:
                s.material = m
            for md in o.modifiers:
                if md.type == 'SOLIDIFY':
                    md.show_render = False
    else:
        for o in objs:
            for s, mm in zip(o.material_slots, saved.get(o.name, [])):
                s.material = mm
            for md in o.modifiers:
                if md.type == 'SOLIDIFY':
                    md.show_render = True


def cam_ortho(az, res=(560, 860)):
    S = bpy.context.scene
    cam = bpy.data.objects['Camera']
    sun = bpy.data.objects['Key']
    a = math.radians(az)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.85
    cam.location = (6 * math.sin(a), -6 * math.cos(a), 0.82)
    cam.rotation_euler = (math.pi / 2, 0, a)
    S.render.resolution_x, S.render.resolution_y = res


def cam_follow(res=(560, 860)):
    """Smash 'Follow': 6.5 m behind and 3.4 m above the player. Scout faces -Y, so behind is +Y."""
    S = bpy.context.scene
    cam = bpy.data.objects['Camera']
    cam.data.type = 'PERSP'
    cam.data.lens = 150
    cam.location = Vector((0.0, 6.5, 3.4))
    cam.rotation_euler = (Vector((0, 0, 0.78)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.resolution_x, S.render.resolution_y = res


def shot(name):
    S = bpy.context.scene
    p = os.path.join(TMP, name + '.png')
    S.render.filepath = p
    bpy.ops.render.render(write_still=True)
    return p


def panels(tag):
    pose('idle', 1)
    mask_mode(True)
    cam_ortho(0); shot(f'cmp_{tag}_0')
    cam_ortho(-90); shot(f'cmp_{tag}_1')
    pose('ready', 1)
    cam_follow(); shot(f'cmp_{tag}_2')
    mask_mode(False)
    cam_follow(); shot(f'cmp_{tag}_3')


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
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pw, ph, cap, pad, left = 560, 860, 60, 20, 200
    W = left + len(COLS) * (pw + pad) + pad
    H = 110 + len(tags) * (ph + cap + pad) + pad
    C = I.canvas(H, W, SNOW)
    I.paste(C, label('SCOUT  /  BEFORE AND AFTER THE SHAPE PASS', W, 100, BROWN, 0.5), 0, 0)
    for r, tag in enumerate(tags):
        y = 110 + r * (ph + cap + pad)
        I.paste(C, label(tag.upper(), left, ph, BROWN, 0.5), y, 0)
        for c in range(len(COLS)):
            img = I.over(I.load(os.path.join(TMP, f'cmp_{tag}_{c}.png')), SNOW)
            x = left + pad + c * (pw + pad)
            I.paste(C, img, y, x)
            I.paste(C, label(COLS[c], pw, cap, BROWN, 0.55), y + ph, x)
    I.save(C, out)


if os.environ.get('COMPOSE'):
    compose(os.environ['COMPOSE'].split(','), os.environ['OUT'])
else:
    setup(os.environ['BLEND'])
    panels(os.environ['TAG'])
print('CMP_DONE')
