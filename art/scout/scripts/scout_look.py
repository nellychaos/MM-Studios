"""The look: palette atlas, toon material, unlit face, inverted-hull outline, and the props."""
import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix
import scout_params as P
from scout_img import hex_rgb, save

GRID = 8          # 8 x 8 swatches of 32 px on a 256 px atlas
ATLAS = 256


def swatch_uv(name):
    i = P.PALETTE_ORDER.index(name)
    col, row = i % GRID, i // GRID
    return ((col + 0.5) / GRID, 1 - (row + 0.5) / GRID)


def write_palette(path):
    a = np.ones((ATLAS, ATLAS, 4), np.float32)
    a[..., :3] = hex_rgb('#808080')
    cell = ATLAS // GRID
    for i, name in enumerate(P.PALETTE_ORDER):
        col, row = i % GRID, i // GRID
        a[row * cell:(row + 1) * cell, col * cell:(col + 1) * cell, :3] = hex_rgb(P.COL[name])
    save(a, path)
    img = bpy.data.images.load(path, check_existing=True)
    img.name = 'scout_palette'
    return img


def lin(hexs):
    c = hex_rgb(hexs)
    return [((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c] + [1.0]


def _mix(nt, blend='MIX'):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = blend
    ins = [i for i in n.inputs if i.type == 'RGBA']
    out = [o for o in n.outputs if o.type == 'RGBA'][0]
    return n, n.inputs['Factor'], ins[0], ins[1], out


def toon_material(name, palette, rim_strength=0.55, threshold=0.08, bands=2):
    """EEVEE toon: two hard bands of the palette colour, plus a rim light on the shade side.
    Also carries a Principled BSDF that the glTF export links in place of the toon graph."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    uv = nt.nodes.new('ShaderNodeUVMap')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = palette
    tex.interpolation = 'Closest'
    nt.links.new(uv.outputs['UV'], tex.inputs['Vector'])
    diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
    diff.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = nt.nodes.new('ShaderNodeShaderToRGB')
    nt.links.new(diff.outputs[0], s2r.inputs[0])
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(s2r.outputs['Color'], bw.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, (0, 0, 0, 1)
    el[1].position, el[1].color = threshold, (1, 1, 1, 1)
    if bands == 3:
        e = el.new(0.02)
        e.color = (0.45, 0.45, 0.45, 1)
        el[0].color = (0, 0, 0, 1)
    nt.links.new(bw.outputs[0], ramp.inputs[0])
    # shade colour = palette x shade multiplier (orange #FF5408 -> #D23F00)
    mul, mf, ma, mb, mo = _mix(nt, 'MULTIPLY')
    mf.default_value = 1.0
    nt.links.new(tex.outputs['Color'], ma)
    fur, sh = lin(P.COL['fur']), lin(P.COL['fur_shade'])
    mb.default_value = (sh[0] / fur[0], sh[1] / fur[1], 0.62, 1)
    if bands == 3:
        mb.default_value = (0.42, 0.30, 0.30, 1)
    mix, xf, xa, xb, xo = _mix(nt, 'MIX')
    nt.links.new(ramp.outputs['Color'], xf)
    nt.links.new(mo, xa)
    nt.links.new(tex.outputs['Color'], xb)
    if bands == 3:
        # middle band = the normal shade colour
        mid, mf2, ma2, mb2, mo2 = _mix(nt, 'MULTIPLY')
        mf2.default_value = 1.0
        nt.links.new(tex.outputs['Color'], ma2)
        mb2.default_value = (sh[0] / fur[0], sh[1] / fur[1], 0.62, 1)
        r2 = nt.nodes.new('ShaderNodeMath')
        r2.operation = 'GREATER_THAN'
        r2.inputs[1].default_value = 0.01
        nt.links.new(bw.outputs[0], r2.inputs[0])
        m3, f3, a3, b3, o3 = _mix(nt, 'MIX')
        nt.links.new(r2.outputs[0], f3)
        nt.links.new(mo, a3)
        nt.links.new(mo2, b3)
        nt.links.new(o3, xa)
    # rim: facing ratio, hard step, only where the shade band is
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    rr = nt.nodes.new('ShaderNodeValToRGB')
    rr.color_ramp.interpolation = 'CONSTANT'
    rr.color_ramp.elements[0].color = (0, 0, 0, 1)
    rr.color_ramp.elements[1].position = 0.80
    rr.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(lw.outputs['Facing'], rr.inputs[0])
    inv = nt.nodes.new('ShaderNodeInvert')
    nt.links.new(ramp.outputs['Color'], inv.inputs['Color'])
    rm, rf, ra, rb, ro = _mix(nt, 'MULTIPLY')
    rf.default_value = 1.0
    nt.links.new(rr.outputs['Color'], ra)
    nt.links.new(inv.outputs['Color'], rb)
    sc = nt.nodes.new('ShaderNodeMath')
    sc.operation = 'MULTIPLY'
    sc.inputs[1].default_value = rim_strength
    bwr = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(ro, bwr.inputs[0])
    nt.links.new(bwr.outputs[0], sc.inputs[0])
    # no rim inside creases (armpits, between the legs): the crease map is the outline width map
    cattr = nt.nodes.new('ShaderNodeVertexColor')
    cattr.layer_name = 'crease'
    cm = nt.nodes.new('ShaderNodeMath')
    cm.operation = 'MULTIPLY'
    nt.links.new(sc.outputs[0], cm.inputs[0])
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(cattr.outputs['Color'], sep.inputs[0])
    nt.links.new(sep.outputs[0], cm.inputs[1])
    fin, ff, fa, fb, fo = _mix(nt, 'MIX')
    nt.links.new(cm.outputs[0], ff)
    nt.links.new(xo, fa)
    fb.default_value = lin(P.COL['rim'])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(fo, em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    # glTF export twin
    pb = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pb.name = 'GLTF_EXPORT'
    pb.inputs['Roughness'].default_value = 1.0
    pb.inputs['Metallic'].default_value = 0.0
    nt.links.new(tex.outputs['Color'], pb.inputs['Base Color'])
    em.name = 'TOON_OUT'
    return m


def flat_material(name, palette):
    """Unlit palette colour (face decals, and the flat option A)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    uv = nt.nodes.new('ShaderNodeUVMap')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = palette
    tex.interpolation = 'Closest'
    nt.links.new(uv.outputs['UV'], tex.inputs['Vector'])
    em = nt.nodes.new('ShaderNodeEmission')
    em.name = 'TOON_OUT'
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    pb = nt.nodes.new('ShaderNodeBsdfPrincipled')
    pb.name = 'GLTF_EXPORT'
    pb.inputs['Roughness'].default_value = 1.0
    nt.links.new(tex.outputs['Color'], pb.inputs['Base Color'])
    return m


def outline_material(name='Scout_Outline', colour=None):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(colour or P.COL['outline'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    try:
        m.use_backface_culling_shadow = True
    except AttributeError:
        pass
    return m


def link_for_export(mats, export=True):
    for m in mats:
        nt = m.node_tree
        out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        src = nt.nodes.get('GLTF_EXPORT' if export else 'TOON_OUT')
        if src:
            nt.links.new(src.outputs[0], out.inputs['Surface'])


def add_outline(ob, thickness, slot_offset):
    mod = ob.modifiers.new('Outline', 'SOLIDIFY')
    mod.thickness = thickness
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_even_offset = False
    mod.use_rim = False
    mod.material_offset = slot_offset
    mod.use_quality_normals = True
    return mod


def set_uvs(me, face_swatch_names):
    """Every face corner gets the centre of its swatch."""
    uvl = me.uv_layers.new(name='palette')
    for poly in me.polygons:
        u, v = swatch_uv(face_swatch_names[poly.index])
        for li in poly.loop_indices:
            uvl.data[li].uv = (u, v)
    return uvl


# ---------------------------------------------------------------------------
# props, modelled in socket space: grip centre at the origin, shaft along +Y, face normal +Z
# ---------------------------------------------------------------------------
def _prism(bm, a, b, ra, rb, n, sw, swl, xaxis=Vector((1, 0, 0)), zaxis=Vector((0, 0, 1))):
    ring_a, ring_b = [], []
    for i in range(n):
        t = 2 * math.pi * (i + 0.5) / n
        off = xaxis * (ra * math.cos(t)) + zaxis * (rb * math.sin(t))
        ring_a.append(bm.verts.new(a + off))
        ring_b.append(bm.verts.new(b + off))
    for i in range(n):
        f = bm.faces.new([ring_a[i], ring_a[(i + 1) % n], ring_b[(i + 1) % n], ring_b[i]])
        f[swl] = sw
    fa = bm.faces.new(list(reversed(ring_a)))
    fb = bm.faces.new(ring_b)
    fa[swl] = fb[swl] = sw
    return ring_a, ring_b


def build_racquet():
    bm = bmesh.new()
    swl = bm.faces.layers.int.new('swatch')
    sw = {n: i for i, n in enumerate(P.PALETTE_ORDER)}
    # handle: octagon, butt at -0.07, to the throat at 0.21
    _prism(bm, Vector((0, -0.075, 0)), Vector((0, 0.21, 0)), 0.016, 0.013, 8, sw['grip'], swl)
    # throat: two bars from the handle top to the head bottom
    head_c, ax, ay = Vector((0, 0.480, 0)), 0.110, 0.140
    for k in (-1, 1):
        a = Vector((0.006 * k, 0.20, 0))
        b = head_c + Vector((ax * 0.62 * k, -ay * 0.78, 0))
        d = (b - a).normalized()
        x = Vector((d.y, -d.x, 0))
        _prism(bm, a, b, 0.008, 0.009, 4, sw['frame'], swl, xaxis=x)
    # head frame: a ring of 20 segments with a rectangular section
    n = 20
    rings = []
    for i in range(n):
        t = 2 * math.pi * i / n
        c = head_c + Vector((ax * math.sin(t), -ay * math.cos(t), 0))
        nrm = Vector((math.sin(t) / ax, -math.cos(t) / ay, 0)).normalized()
        ring = []
        for (dr, dz) in ((-0.007, -0.010), (0.007, -0.010), (0.007, 0.010), (-0.007, 0.010)):
            ring.append(bm.verts.new(c + nrm * dr + Vector((0, 0, dz))))
        rings.append(ring)
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for j in range(4):
            f = bm.faces.new([r0[j], r0[(j + 1) % 4], r1[(j + 1) % 4], r1[j]])
            f[swl] = sw['frame']
    # strings: one thin disc inside the frame (both faces)
    top = [bm.verts.new(head_c + Vector((ax * 0.94 * math.sin(2 * math.pi * i / n), -ay * 0.94 * math.cos(2 * math.pi * i / n), 0.0015))) for i in range(n)]
    bot = [bm.verts.new(v.co - Vector((0, 0, 0.003))) for v in top]
    f = bm.faces.new(top)
    f[swl] = sw['strings']
    f = bm.faces.new(list(reversed(bot)))
    f[swl] = sw['strings']
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f[swl] != sw['strings']])
    return bm


def build_bat():
    bm = bmesh.new()
    swl = bm.faces.layers.int.new('swatch')
    sw = {n: i for i, n in enumerate(P.PALETTE_ORDER)}
    _prism(bm, Vector((0, -0.09, 0)), Vector((0, 0.21, 0)), 0.017, 0.015, 8, sw['grip'], swl)
    # blade: a box with a ridge on the back (-Z), face +Z
    res = bmesh.ops.create_cube(bm, size=1.0)
    for v in res['verts']:
        v.co = Vector((v.co.x * 0.108, 0.235 + (v.co.y + 0.5) * 0.56, v.co.z * 0.036 - 0.004))
        if v.co.z < 0 and v.co.y > 0.4:
            v.co.z -= 0.012
    for f in bm.faces:
        if f[swl] == 0 and all(abs(v.co.x) <= 0.0541 for v in f.verts) and f.calc_center_median().y > 0.22:
            f[swl] = sw['wood']
    for f in bm.faces:
        if f.calc_center_median().y > 0.22:
            f[swl] = sw['wood']
    for v in bm.verts:   # a junior bat for Scout's short legs, scaled about the grip centre (the socket)
        v.co *= P.BAT_SCALE
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def prop_object(bm, name, palette_mat, outline_mat, rig, socket, thickness):
    me = bpy.data.meshes.new(name)
    swl = bm.faces.layers.int.get('swatch')
    names = [P.PALETTE_ORDER[f[swl]] for f in bm.faces]
    bm.to_mesh(me)
    bm.free()
    set_uvs(me, names)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(palette_mat)
    me.materials.append(outline_mat)
    ob.parent = rig
    ob.parent_type = 'BONE'
    ob.parent_bone = socket
    # bone parenting puts the child at the bone tail; move it back to the bone head (the grip centre)
    bone = rig.data.bones[socket]
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.location = (0, -bone.length, 0)
    add_outline(ob, thickness, 1)
    return ob
