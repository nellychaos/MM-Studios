"""Fast iteration loop for the cage: build, subdivide, render the front mask, score it against the reference.

Run: Blender -b --python geo_test.py
Writes renders/_iter/ (scratch, not a deliverable).
"""
import os
import sys
import math
import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib
import scout_params, scout_geo, scout_img
for m in (scout_params, scout_geo, scout_img):
    importlib.reload(m)
from scout_img import load, save, hex_rgb

ART = os.path.dirname(HERE)
OUT = os.path.join(ART, 'renders', '_iter')
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.view_settings.view_transform = 'Standard'
    s.render.film_transparent = True
    return s


def make_obj(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def emit_mat(name, rgb):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*rgb, 1)
    nt.links.new(e.outputs[0], o.inputs[0])
    return m


def diffuse_mat(name, rgb):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    d.inputs['Color'].default_value = (*rgb, 1)
    nt.links.new(d.outputs[0], o.inputs[0])
    return m


def ortho_cam(loc, rot, scale, res):
    s = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = scale
    cam = bpy.data.objects.new('cam', cd)
    s.collection.objects.link(cam)
    cam.location = loc
    cam.rotation_euler = rot
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = res
    return cam


def render(path):
    s = bpy.context.scene
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def score_front(ob, tag):
    """Front orthographic mask at the reference framing (2 mm per px)."""
    ref = load(os.path.join(ART, 'refs', 'scout-official-silhouette.png'))[..., 0] > 0.5
    ob.data.materials.clear()
    ob.data.materials.append(emit_mat('mask', (1, 1, 1)))
    cam = ortho_cam((0.002, -5, 0.818), (math.pi / 2, 0, 0), 2.0, (1000, 1000))
    p = os.path.join(OUT, f'{tag}_mask.png')
    render(p)
    m = load(p)[..., 3] > 0.5
    inter, union = (m & ref).sum(), (m | ref).sum()
    iou = inter / union
    ov = np.zeros((1000, 1000, 4), np.float32)
    ov[..., 3] = 1
    ov[ref & m] = (0.55, 0.55, 0.55, 1)
    ov[ref & ~m] = (1.0, 0.33, 0.03, 1)   # reference only: orange
    ov[m & ~ref] = (0.2, 0.6, 1.0, 1)     # model only: blue
    save(ov, os.path.join(OUT, f'{tag}_overlay.png'))
    # per-band row errors (px of width)
    rows = []
    for y in range(90, 910, 20):
        rr, mm = np.where(ref[y])[0], np.where(m[y])[0]
        rows.append((y, (rr.min(), rr.max()) if len(rr) else None, (mm.min(), mm.max()) if len(mm) else None))
    bpy.data.objects.remove(cam)
    return iou, rows


def shaded_views(ob, tag):
    ob.data.materials.clear()
    ob.data.materials.append(diffuse_mat('d', (1.0, 0.0887, 0.0024)))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    bpy.context.scene.collection.objects.link(sun)
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), math.radians(-20), math.radians(-30))
    w = bpy.context.scene.world or bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.color = (0.25, 0.25, 0.25)
    out = []
    for name, ang in (('front', 0), ('tq', 35), ('side', 90), ('back', 180)):
        a = math.radians(ang)
        cam = ortho_cam((5 * math.sin(a), -5 * math.cos(a), 0.82), (math.pi / 2, 0, a), 1.8, (500, 900))
        p = os.path.join(OUT, f'{tag}_{name}.png')
        render(p)
        out.append(load(p))
        bpy.data.objects.remove(cam)
    sheet = np.concatenate([scout_img.over(o, hex_rgb('#9a9a9a')) for o in out], 1)
    save(sheet, os.path.join(OUT, f'{tag}_views.png'))


if __name__ == '__main__':
    tag = os.environ.get('TAG', 'it')
    reset()
    B = scout_geo.build_cage()
    nq = len(B.bm.faces)
    ob = make_obj(B.bm, 'Scout_Body')
    mod = ob.modifiers.new('sub', 'SUBSURF')
    mod.levels = mod.render_levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    tris = sum(len(p.vertices) - 2 for p in ev.data.polygons)
    zs = [v.co.z for v in ev.data.vertices]
    print(f'RESULT cage_faces={nq} tris={tris} zmin={min(zs):.3f} zmax={max(zs):.3f}')
    iou, rows = score_front(ob, tag)
    print(f'RESULT IoU={iou:.4f}')
    for y, r, m in rows:
        print('ROW', y, r, m)
    if os.environ.get('VIEWS'):
        shaded_views(ob, tag)
