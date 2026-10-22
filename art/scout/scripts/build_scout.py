"""Build Scout from scratch: mesh, face, rig, weights, look, props, clips; save scout.blend; export the glb files.

Run (about 1 minute):
  /Applications/Blender.app/Contents/MacOS/Blender -b --python ~/scout-games/art/scout/scripts/build_scout.py

Everything is generated from scout_params.py. Do not hand-edit scout.blend and expect the edits to survive a rebuild.
"""
import os
import sys
import json
import math
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib
import scout_params as P
import scout_img, scout_geo, scout_face, scout_rig, scout_look
for m in (P, scout_img, scout_geo, scout_face, scout_rig, scout_look):
    importlib.reload(m)
G, F, R, L = scout_geo, scout_face, scout_rig, scout_look

ART = os.path.dirname(HERE)
OUTLINE_W = 0.0035


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.view_settings.view_transform = 'Standard'
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1.0
    s.render.fps = 30
    s.frame_start, s.frame_end = 1, 61
    return s


def select_only(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def build_body(palette_mat, outline_mat):
    B = G.build_cage()
    sw_layer = B.sw
    names = ['inner' if f[sw_layer] == G.SW_INNER else 'fur' for f in B.bm.faces]
    me = bpy.data.meshes.new('Scout_Body')
    B.bm.to_mesh(me)
    B.bm.free()
    L.set_uvs(me, names)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new('Scout_Body', me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(palette_mat)
    me.materials.append(outline_mat)
    return ob


def build_face_obj(body, rig, face_mat):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg)
    me = ev.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    ev.to_mesh_clear()
    bm.normal_update()
    bvh = BVHTree.FromBMesh(bm)
    fbm, keys = F.build_face(bvh)
    bm.free()
    swl = fbm.faces.layers.int.get('swatch')
    names = ['catch' if f[swl] == 1 else 'dark' for f in fbm.faces]
    fme = bpy.data.meshes.new('Scout_Face')
    fbm.to_mesh(fme)
    fbm.free()
    L.set_uvs(fme, names)
    fob = bpy.data.objects.new('Scout_Face', fme)
    bpy.context.collection.objects.link(fob)
    fme.materials.append(face_mat)
    fob.shape_key_add(name='Basis', from_mix=False)
    for name in F.EXPRESSIONS:
        sk = fob.shape_key_add(name=name, from_mix=False)
        for i, co in enumerate(keys[name]):
            sk.data[i].co = co
        sk.value = 0.0          # Blender 5 starts new keys at 1.0; the glTF default weights come from here
    g = fob.vertex_groups.new(name='head')
    g.add(list(range(len(fme.vertices))), 1.0, 'REPLACE')
    fob.parent = rig
    mod = fob.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    return fob


def limit_normalize(ob, bone_names, limit=4):
    """At most `limit` bone weights per vertex, normalised (other vertex groups are left alone)."""
    idx = {g.index: g.name for g in ob.vertex_groups if g.name in bone_names}
    for v in ob.data.vertices:
        ws = sorted(((g.group, g.weight) for g in v.groups if g.group in idx and g.weight > 1e-5), key=lambda x: -x[1])
        keep, drop = ws[:limit], ws[limit:]
        for gi, _ in drop:
            ob.vertex_groups[gi].remove([v.index])
        tot = sum(w for _, w in keep)
        for gi, w in keep:
            ob.vertex_groups[gi].add([v.index], w / tot if tot > 0 else 0.0, 'REPLACE')


def make_lod(body, rig, name, ratio):
    """A mesh object with the subdivision applied, optionally decimated; skinned to the rig."""
    select_only([body])
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = name
    ob.data.name = name
    bpy.context.collection.objects.link(ob)
    for m in list(ob.modifiers):
        if m.type in ('ARMATURE', 'SOLIDIFY'):
            ob.modifiers.remove(m)
    select_only([ob])
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    if ratio < 1.0:
        d = ob.modifiers.new('Decimate', 'DECIMATE')
        d.decimate_type = 'COLLAPSE'
        d.ratio = ratio
        d.use_symmetry = True
        d.symmetry_axis = 'X'
        bpy.ops.object.modifier_apply(modifier=d.name)
    # the outline width map ships as a float attribute _OUTLINE (0..1) for the game's outline shader
    og = ob.vertex_groups.get('outline_w')
    if og is not None:
        att = ob.data.attributes.new('_OUTLINE', 'FLOAT', 'POINT')
        for v in ob.data.vertices:
            w = 1.0
            for gg in v.groups:
                if gg.group == og.index:
                    w = gg.weight
            att.data[v.index].value = w
        ob.vertex_groups.remove(og)
    for an in ('region', 'ear_s', 'crease'):
        if an in ob.data.attributes:
            ob.data.attributes.remove(ob.data.attributes[an])
    limit_normalize(ob, {bb.name for bb in rig.data.bones if bb.use_deform}, 4)
    ob.parent = rig
    a = ob.modifiers.new('Armature', 'ARMATURE')
    a.object = rig
    return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def export_glb(path, rig, mesh_objs, mats, animations=True):
    L.link_for_export(mats, True)
    outlines = [(o, m) for o in mesh_objs for m in o.modifiers if m.type == 'SOLIDIFY']
    for o, m in outlines:
        m.show_viewport = m.show_render = False
    rig.animation_data.action = None
    R.reset_pose(rig)
    select_only([rig] + mesh_objs, rig)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True,
        export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_image_format='AUTO',
        export_skins=True, export_all_influences=False, export_def_bones=False,
        export_morph=True, export_morph_normal=False, export_morph_tangent=False,
        export_animations=animations, export_animation_mode='ACTIONS', export_force_sampling=True,
        export_frame_step=1, export_optimize_animation_size=True, export_anim_single_armature=True,
        export_reset_pose_bones=True, export_rest_position_armature=True,
        export_extras=False, export_lights=False, export_cameras=False, export_attributes=True)
    for o, m in outlines:
        m.show_viewport = m.show_render = True
    L.link_for_export(mats, False)
    return os.path.getsize(path)


def scene_dressing(rig):
    s = bpy.context.scene
    sun = bpy.data.objects.new('Key', bpy.data.lights.new('Key', 'SUN'))
    s.collection.objects.link(sun)
    sun.data.energy = math.pi
    sun.data.use_shadow = False
    sun.rotation_euler = (math.radians(48), math.radians(-14), math.radians(-34))
    w = bpy.data.worlds.new('World')
    w.color = (0.0, 0.0, 0.0)
    s.world = w
    cd = bpy.data.cameras.new('Camera')
    cd.lens = 70
    cam = bpy.data.objects.new('Camera', cd)
    s.collection.objects.link(cam)
    cam.location = (2.9, -5.6, 1.35)
    d = Vector((0, 0, 0.82)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = 1080, 1350


def main():
    reset()
    palette = L.write_palette(os.path.join(ART, 'scout_palette.png'))
    toon = L.toon_material('Scout_Toon', palette)
    face_mat = L.flat_material('Scout_Face', palette)
    outline = L.outline_material()
    body = build_body(toon, outline)
    rig = R.build_armature()
    failed = R.weight_body(body, rig)
    sub = body.modifiers.new('Subdivision', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    sub.uv_smooth = 'NONE'
    og = R.outline_weights(body)
    # the same map as a colour attribute, for the toon material's rim (no rim inside creases);
    # objects without it (props) read white, i.e. full rim
    ca = body.data.color_attributes.new('crease', 'FLOAT_COLOR', 'POINT')
    for v in body.data.vertices:
        w = 1.0
        for gg in v.groups:
            if gg.group == og.index:
                w = gg.weight
        ca.data[v.index].color = (w, w, w, 1.0)
    om = L.add_outline(body, OUTLINE_W, 1)
    om.vertex_group = 'outline_w'
    om.thickness_vertex_group = 0.0      # weight 0 = no outline (inside creases), 1 = full width
    face = build_face_obj(body, rig, face_mat)
    racquet = L.prop_object(L.build_racquet(), 'prop_racquet', toon, outline, rig, 'hand_R_prop', OUTLINE_W * 0.7)
    bat = L.prop_object(L.build_bat(), 'prop_bat', toon, outline, rig, 'hand_R_prop', OUTLINE_W * 0.7)
    bat.hide_render = True
    clips = R.build_clips(rig)
    scene_dressing(rig)

    # LODs (made now so the .blend keeps them in a hidden collection)
    lods = {}
    col = bpy.data.collections.new('Export_LODs')
    bpy.context.scene.collection.children.link(col)
    for name, ratio in (('Scout_Body_LOD0', 1.0), ('Scout_Body_LOD1', 0.355), ('Scout_Body_LOD2', 0.128)):
        ob = make_lod(body, rig, name, ratio)
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col.objects.link(ob)
        lods[name] = ob
    stats = dict(cage_quads=len(body.data.polygons), weight_fallback_verts=failed,
                 face_tris=tri_count(face), racquet_tris=tri_count(racquet),
                 bones=len(rig.data.bones), deform_bones=sum(b.use_deform for b in rig.data.bones))
    mats = [toon, face_mat]
    files = {}
    for name, fn in (('Scout_Body_LOD0', 'scout.glb'), ('Scout_Body_LOD0', 'scout_lod0.glb'), ('Scout_Body_LOD1', 'scout_lod1.glb'),
                     ('Scout_Body_LOD2', 'scout_lod2.glb')):
        ob = lods[name]
        stats[name + '_tris'] = tri_count(ob)
        orig = ob.name
        body.name = 'Scout_Body_cage'
        body.data.name = 'Scout_Body_cage'
        ob.name = 'Scout_Body'
        ob.data.name = 'Scout_Body'
        # scout.glb carries every clip; scout_lod0/1/2.glb are mesh only and share the clip files (same skeleton)
        size = export_glb(os.path.join(ART, fn), rig, [ob, face, racquet, bat], mats, animations=(fn == 'scout.glb'))
        ob.name = orig
        ob.data.name = orig
        body.name = 'Scout_Body'
        body.data.name = 'Scout_Body'
        files[fn] = size
    # clips only (same skeleton, the clips, no mesh): phones load scout_lod1.glb plus this file
    files['scout_clips.glb'] = export_glb(os.path.join(ART, 'scout_clips.glb'), rig, [], mats, animations=True)
    col.hide_viewport = True
    col.hide_render = True
    # sidecar clip metadata
    per_frame = {n: c.pop('per_frame') for n, c in clips.items() if 'per_frame' in c}
    os.makedirs(os.path.join(ART, 'renders'), exist_ok=True)
    json.dump(per_frame, open(os.path.join(ART, 'renders', 'clip_metrics.json'), 'w'))
    meta = dict(fps=30, units='metres', up='+Y (glTF)', forward='+Z (glTF)', height_to_ear_tips=1.64,
                time_note='glTF clip time t = Blender frame / 30 (frame 1 plays at t = 0.0333). contact_time is in seconds on that clock.',
                clips=clips, sockets=dict(hand_R_prop='racquet or bat, grip centre; +Y along the shaft; +Z = hitting face',
                                          hand_L_prop='same convention, left paw'),
                morph_targets=F.EXPRESSIONS)
    json.dump(meta, open(os.path.join(ART, 'scout_anims.json'), 'w'), indent=2)
    rig.animation_data.action = bpy.data.actions['idle']
    bpy.context.scene.frame_set(1)
    palette.filepath = '//scout_palette.png'
    bpy.ops.wm.save_as_mainfile(relative_remap=True, filepath=os.path.join(ART, 'scout.blend'), compress=True)
    stats['files'] = files
    print('BUILD_STATS', json.dumps(stats))


main()
