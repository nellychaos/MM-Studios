# Blender (Cycles) lightmap bake for one Scout Smash venue.
# blender -b --factory-startup -P bake_venue.py -- <static.glb> <meta.json> <outdir> [size] [samples]
import bpy, sys, json, math, struct, os
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
glb, metaf, outd = argv[:3]
SIZE = int(argv[3]) if len(argv) > 3 else 1024
SAMPLES = int(argv[4]) if len(argv) > 4 else 96
meta = json.load(open(metaf)); vid = meta['venue'] + '_' + meta.get('quality', 'med'); E = meta['groundExtent']
os.makedirs(outd, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
# bake everything in world space (mesh data = Three.js world coords, Z-up)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
_zs = [v.co.z for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices]
print('ZRANGE', min(_zs), max(_zs))
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('GPU unavailable', e)
sc.cycles.samples = SAMPLES
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
sc.world.light_settings.distance = 24.0  # AO reach (m)

# Sun matching the runtime DirectionalLight (position -> direction toward origin)
sx, sy, sz = meta['sunPos']; L = math.sqrt(sx*sx + sy*sy + sz*sz)
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0
sun.angle = math.radians(12.0 if meta.get('overcast') else 1.2)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
d = (sx/L, sy/L, sz/L)
so.rotation_euler = (0, math.acos(d[2]), math.atan2(d[1], d[0]))  # local -Z points away from d

def bake_mat(name, img):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img
    m.node_tree.nodes.active = n
    return m

bake = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('bake_')]
# Three.js draws these DoubleSide; Cycles bakes the normal side only. Orient every face toward the
# side the cameras see: walls/risers face the pitch, seats/decks face up, roofs face down (undersides).
import bmesh
from mathutils import Vector
for o in bake:
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    isroof = o.name.startswith('bake_roof')
    for f in bm.faces:
        n = f.normal; c = f.calc_center_median()
        if abs(n.z) > 0.7:
            want_up = not (isroof and c.z > 4.0)
            if (n.z > 0) != want_up: f.normal_flip()
        else:
            if n.dot(Vector((0, 0, 8)) - c) < 0: f.normal_flip()
    bm.to_mesh(o.data); bm.free()
bpy.ops.object.select_all(action='DESELECT')
for o in bake: o.select_set(True)
bpy.context.view_layer.objects.active = bake[0]
bpy.ops.object.join(); stands = bpy.context.view_layer.objects.active; stands.name = 'STANDS'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.002)  # glTF verts arrive split per triangle; weld so islands are whole surfaces
# v2: cut the stadium rings into 16 arcs so islands pack as near-rectangles (annuli waste their middle)
bpy.ops.object.mode_set(mode='OBJECT')
_bm = bmesh.new(); _bm.from_mesh(stands.data)
_sec = lambda f: int(((math.atan2(f.calc_center_median().y, f.calc_center_median().x) + math.pi) / (2 * math.pi)) * 16) % 16
_cut = [e for e in _bm.edges if len(e.link_faces) == 2 and _sec(e.link_faces[0]) != _sec(e.link_faces[1])]
bmesh.ops.split_edges(_bm, edges=_cut); _bm.to_mesh(stands.data); _bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
# v2 packing: uniform texel density, concave-shape packing, tight margin (sharper shadows per texel)
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', shape_method='CONCAVE', margin_method='FRACTION', margin=0.003)
bpy.ops.object.mode_set(mode='OBJECT')

# ground plane, planar UV matching lightmaps.js: u = x/(2E)+.5, v = y/(2E)+.5
bpy.ops.mesh.primitive_plane_add(size=2 * E, location=(0, 0, 0)); ground = bpy.context.active_object; ground.name = 'GROUND'
uvl = ground.data.uv_layers.active.data
for poly in ground.data.polygons:
    for li in poly.loop_indices:
        co = ground.data.vertices[ground.data.loops[li].vertex_index].co
        uvl[li].uv = (co.x / (2 * E) + 0.5, co.y / (2 * E) + 0.5)

GSIZE = SIZE // 2
res = {}
for tgt, size in ((stands, SIZE), (ground, GSIZE)):
    for kind in ('SHADOW', 'AO'):
        img = bpy.data.images.new(f'{tgt.name}_{kind}', size, size, float_buffer=True)
        tgt.data.materials.clear(); tgt.data.materials.append(bake_mat('m' + img.name, img))
        bpy.ops.object.select_all(action='DESELECT'); tgt.select_set(True); bpy.context.view_layer.objects.active = tgt
        sc.render.bake.margin = 3
        sc.cycles.samples = SAMPLES if kind == 'AO' else max(16, SAMPLES // 3)
        bpy.ops.object.bake(type=kind)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
        res[(tgt.name, kind)] = px[:, :, 0].copy()
        print('baked', vid, tgt.name, kind, float(px[:, :, 0].mean()))

for name, size in (('STANDS', SIZE), ('GROUND', GSIZE)):
    sh, ao = res[(name, 'SHADOW')], res[(name, 'AO')]
    np.save(os.path.join(outd, f'{vid}_{name.lower()}.npy'), np.stack([sh, ao], -1).astype(np.float16))

# per-triangle positions + lightmap uv for vertex matching on the box
me = stands.data; uv = me.uv_layers.active.data
with open(os.path.join(outd, f'{vid}_tris.bin'), 'wb') as f:
    for p in me.polygons:
        if len(p.loop_indices) != 3: continue
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            f.write(struct.pack('<5f', co.x, co.y, co.z, uv[li].uv[0], uv[li].uv[1]))
print('DONE', vid, len(me.polygons))

# ---- props: per-vertex ray-cast shadow + AO (ad boards, sightscreens, scoreboard, hill)
import random
from mathutils import Vector
random.seed(5)
dg = bpy.context.evaluated_depsgraph_get()
sund = Vector(d).normalized(); spread = sun.angle * 0.5
def basis(n):
    t = Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 1, 0)); b = n.cross(t).normalized(); return b, n.cross(b)
AO_N, SH_N, DIST = 48, 12, sc.world.light_settings.distance
props = {}
for name, P in meta.get('props', {}).items():
    vals = []
    for i in range(0, len(P), 6):
        p = Vector(P[i:i+3]); n = Vector(P[i+3:i+6]).normalized()
        if n.length < 0.5: n = Vector((0, 0, 1))
        o = p + n * 0.06
        if n.dot(sund) < 0 and name.startswith(('ad', 'ss')): n = -n; o = p + n * 0.06  # double-sided boards: lit side
        hit = 0
        for k in range(SH_N):
            jb, jc = basis(sund); a = random.random() * 6.283; r = spread * math.sqrt(random.random())
            dr = (sund + jb * math.cos(a) * r + jc * math.sin(a) * r).normalized()
            if sc.ray_cast(dg, o, dr, distance=1000)[0]: hit += 1
        sh = (1 - hit / SH_N) if n.dot(sund) > -0.05 else 0.0
        b1, b2 = basis(n); occ = 0
        for k in range(AO_N):
            u1, u2 = random.random(), random.random(); rr = math.sqrt(u1); ph = 6.283 * u2
            dr = (b1 * rr * math.cos(ph) + b2 * rr * math.sin(ph) + n * math.sqrt(1 - u1)).normalized()
            if sc.ray_cast(dg, o, dr, distance=DIST)[0]: occ += 1
        ao = 1 - occ / AO_N
        vals += [int(round(sh * 255)), int(round(math.sqrt(ao) * 255))]
    props[name] = vals
json.dump(props, open(os.path.join(outd, f'{vid}_props.json'), 'w'))
print('PROPS', vid, len(props))
