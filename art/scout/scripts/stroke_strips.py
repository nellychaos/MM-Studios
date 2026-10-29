"""Frame strips of a clip from two cameras, with the frames that fail stroke_check.py marked in red.

CLIP=cover_drive TAG=before Blender -b --python stroke_strips.py      panels from scout.blend (BLEND= another file)
REBAKE=1 ...                                                          bake the clip from scout_clips.py first
COMPOSE=cover_drive OUT=renders/strokes/cover_drive.png Blender -b --python stroke_strips.py
    a sheet: the before and after rows, each frame captioned (red: a paw or the prop inside the body)
Frames: every second frame, or FRAMES=1,5,9. The fail marks come from renders/stroke_check_<tag>.json, which
stroke_check.py writes when TAG is set.
"""
import os
import sys
import json
import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import scout_img as I

TMP = os.path.join(ART, 'renders', '_strips')
os.makedirs(TMP, exist_ok=True)
SNOW, BROWN, RED = I.hex_rgb('#F2EBE8'), I.hex_rgb('#0A0805'), I.hex_rgb('#C8102E')
FONT = os.path.expanduser('~/Library/Fonts/Inter-VariableFont_slnt,wght.ttf')
PW, PH = 200, 260
CAMS = [('front', Vector((0.0, -3.4, 0.95))), ('side', Vector((-3.4, 0.0, 0.95)))]


def frames_for(n, meta):
    if os.environ.get('FRAMES'):
        return [int(x) for x in os.environ['FRAMES'].split(',')]
    return list(range(1, meta[n]['frames'] + 1, 2))


def panels(n, tag):
    bpy.ops.wm.open_mainfile(filepath=os.environ.get('BLEND', os.path.join(ART, 'scout.blend')))
    for im in bpy.data.images:
        if 'palette' in im.name:
            im.filepath = os.path.join(ART, 'scout_palette.png')
            im.reload()
    S = bpy.context.scene
    rig = bpy.data.objects['Scout_Rig']
    meta = json.load(open(os.path.join(ART, 'scout_anims.json')))['clips']
    if os.environ.get('REBAKE'):
        import importlib
        import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
        for mod in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
            importlib.reload(mod)
        clip = {c['name']: c for c in scout_clips.CLIPS}[n]
        if n in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[n])
        meta[n] = scout_motion.bake_clip(rig, clip, scout_motion.rest_defaults(rig))
    rig.animation_data.action = bpy.data.actions[n]
    prop = meta[n].get('prop')
    bpy.data.objects['prop_racquet'].hide_render = prop != 'racquet'
    bpy.data.objects['prop_bat'].hide_render = prop != 'bat'
    S.render.film_transparent = True
    S.eevee.taa_render_samples = 8
    S.render.resolution_x, S.render.resolution_y = PW, PH
    cam = bpy.data.objects['Camera']
    cam.data.type = 'PERSP'
    cam.data.lens = 50
    for f in frames_for(n, meta):
        S.frame_set(f)
        hips = rig.matrix_world @ rig.pose.bones['hips'].head
        tgt = Vector((hips.x, hips.y, 0.62))
        for cn, off in CAMS:
            cam.location = tgt + Vector((off.x, off.y, 0.0)) + Vector((0, 0, off.z - 0.62))
            cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
            S.render.filepath = os.path.join(TMP, '%s_%s_%s_%03d.png' % (n, tag, cn, f))
            bpy.ops.render.render(write_still=True)
    print('STRIP_DONE', n, tag)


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
    t.data.body = text
    t.data.size = min(size * 10.0 * h / max(w, h), 0.92 * 10.0 * w / max(w, h) / (0.56 * max(len(text), 1)))
    t.data.materials[0].node_tree.nodes['Emission'].inputs['Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    ls.camera.data.ortho_scale = 10.0
    ls.render.resolution_x, ls.render.resolution_y = w, h
    p = os.path.join(TMP, 'label_%d.png' % os.getpid())   # parallel sheets each use their own
    ls.render.filepath = p
    bpy.ops.render.render(write_still=True, scene='Labels')
    return I.load(p)


def compose(n, out):
    rows = []
    for tag in ('before', 'after'):
        chk = os.path.join(ART, 'renders', 'stroke_check_%s.json' % tag)
        bad = set()
        if os.path.exists(chk):
            r = json.load(open(chk))['clips'].get(n, {})
            bad = set(r.get('paw_frames', [])) | set(r.get('prop_frames', []))
        fr = sorted({int(p.rsplit('_', 1)[1][:3]) for p in os.listdir(TMP) if p.startswith('%s_%s_front_' % (n, tag))})
        rows.append((tag, fr, bad))
    cap, pad, head = 30, 8, 40
    W = pad + max(len(r[1]) for r in rows) * (PW + pad)
    C = I.canvas(pad + len(rows) * (head + 2 * PH + cap + pad), W, SNOW)
    for ri, (tag, fr, bad) in enumerate(rows):
        y0 = pad + ri * (head + 2 * PH + cap + pad)
        nb = len([f for f in fr if f in bad])
        I.paste(C, label('%s %s: %d of %d frames shown fail (red)' % (n, tag.upper(), nb, len(fr)), W - 2 * pad, head, BROWN, 0.6), y0, pad)
        for ci, f in enumerate(fr):
            x = pad + ci * (PW + pad)
            for k, (cn, _) in enumerate(CAMS):
                I.paste(C, I.over(I.load(os.path.join(TMP, '%s_%s_%s_%03d.png' % (n, tag, cn, f))), SNOW), y0 + head + k * PH, x)
            I.paste(C, label('f%d' % f, PW, cap, RED if f in bad else BROWN, 0.7), y0 + head + 2 * PH, x)
    I.save(C, out)
    print('STRIP_SHEET', out)


if os.environ.get('COMPOSE'):
    compose(os.environ['COMPOSE'], os.environ['OUT'])
else:
    panels(os.environ['CLIP'], os.environ.get('TAG', 'after'))
