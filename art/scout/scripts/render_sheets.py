"""Render every review sheet from scout.blend into renders/.

Run: Blender -b --python render_sheets.py            (all sheets)
     SHEETS=turnaround,expressions Blender -b --python render_sheets.py
"""
import os
import sys
import math
import json
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib
import scout_params as P
import scout_img as I
import scout_geo as G
import scout_rig as R
import scout_look as L
for m in (P, I, G, R, L):
    importlib.reload(m)

ART = os.path.dirname(HERE)
OUT = os.path.join(ART, 'renders')
TMP = os.path.join(OUT, '_tmp')
os.makedirs(TMP, exist_ok=True)
SNOW, BROWN = I.hex_rgb('#F2EBE8'), I.hex_rgb('#0A0805')
FONT = os.path.expanduser('~/Library/Fonts/Inter-VariableFont_slnt,wght.ttf')
if not os.path.exists(FONT):
    FONT = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'

bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
S = bpy.context.scene
S.render.film_transparent = True
S.eevee.taa_render_samples = 32
rig = bpy.data.objects['Scout_Rig']
body = bpy.data.objects['Scout_Body']
face = bpy.data.objects['Scout_Face']
racquet = bpy.data.objects['prop_racquet']
bat = bpy.data.objects['prop_bat']
sun = bpy.data.objects['Key']
cam = bpy.data.objects['Camera']
SUN_ROT = sun.rotation_euler.copy()
META = json.load(open(os.path.join(ART, 'scout_anims.json')))


def clip_frame(name, f):
    rig.animation_data.action = bpy.data.actions[name]
    S.frame_set(f)
OUTLINE = body.modifiers['Outline']


# ---------------------------------------------------------------------------
# labels: a second scene with one text object
# ---------------------------------------------------------------------------
def label_scene():
    ls = bpy.data.scenes.new('Labels')
    ls.render.engine = 'BLENDER_EEVEE'
    ls.view_settings.view_transform = 'Standard'
    ls.render.film_transparent = True
    ls.eevee.taa_render_samples = 8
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
    m = bpy.data.materials.new('LabelMat')
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(e.outputs[0], o.inputs[0])
    td.materials.append(m)
    return ls, t, e, cd


LS, LTXT, LEMIT, LCAM = label_scene()


def label(text, w, h, rgb, size=0.5):
    vis_w = 10.0 if w >= h else 10.0 * w / h
    size = min(size, 0.92 * vis_w / (0.56 * max(len(text), 1)))
    LTXT.data.body = text
    LTXT.data.size = size
    LEMIT.inputs['Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    LCAM.ortho_scale = 10.0 * max(1.0, w / h) if w >= h else 10.0
    LS.render.resolution_x, LS.render.resolution_y = w, h
    LCAM.ortho_scale = 10.0 * w / max(w, h)
    p = os.path.join(TMP, 'label.png')
    LS.render.filepath = p
    bpy.ops.render.render(write_still=True, scene='Labels')
    return I.load(p)


# ---------------------------------------------------------------------------
# camera, pose and render helpers
# ---------------------------------------------------------------------------
def ortho(azimuth_deg, zc=0.82, scale=1.85, res=(700, 1000), dist=6.0):
    a = math.radians(azimuth_deg)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = scale
    cam.location = (dist * math.sin(a), -dist * math.cos(a), zc)
    cam.rotation_euler = (math.pi / 2, 0, a)
    sun.rotation_euler = SUN_ROT.copy()
    sun.rotation_euler.z += a
    S.render.resolution_x, S.render.resolution_y = res


def persp(azimuth_deg, elev_deg, target, dist, lens, res):
    a, e = math.radians(azimuth_deg), math.radians(elev_deg)
    cam.data.type = 'PERSP'
    cam.data.lens = lens
    t = Vector(target)
    cam.location = t + Vector((dist * math.sin(a) * math.cos(e), -dist * math.cos(a) * math.cos(e), dist * math.sin(e)))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sun.rotation_euler = SUN_ROT.copy()
    sun.rotation_euler.z += a
    S.render.resolution_x, S.render.resolution_y = res


def shot(name):
    p = os.path.join(TMP, name + '.png')
    S.render.filepath = p
    bpy.ops.render.render(write_still=True)
    return I.load(p)


def signature():
    rig.animation_data.action = bpy.data.actions['idle']
    S.frame_set(1)
    set_keys({})


def set_keys(d):
    for kb in face.data.shape_keys.key_blocks[1:]:
        kb.value = d.get(kb.name, 0.0)


def still_pose(fn):
    rig.animation_data.action = None
    R.reset_pose(rig)
    fn()
    R.upd()


def show(props=(), face_on=True, outline_on=True):
    racquet.hide_render = 'racquet' not in props
    bat.hide_render = 'bat' not in props
    face.hide_render = not face_on
    OUTLINE.show_render = outline_on
    for o in (racquet, bat):
        o.modifiers['Outline'].show_render = outline_on


def grid(panels, cols, pad=24, bg=SNOW, title=None, title_rgb=None):
    """panels: list of (rgba image with straight alpha or flat, caption)."""
    h = max(p[0].shape[0] for p in panels)
    w = max(p[0].shape[1] for p in panels)
    rows = (len(panels) + cols - 1) // cols
    cap_h = 56
    top = 90 if title else 0
    W = cols * w + (cols + 1) * pad
    H = top + rows * (h + cap_h) + (rows + 1) * pad
    C = I.canvas(H, W, bg)
    fg = title_rgb if title_rgb is not None else (BROWN if bg.mean() > 0.5 else SNOW)
    if title:
        I.paste(C, label(title, W, top, fg, 0.42), 0, 0)
    for n, (img, cap) in enumerate(panels):
        r, c = divmod(n, cols)
        y = top + pad + r * (h + cap_h + pad)
        x = pad + c * (w + pad)
        I.paste(C, img, y + (h - img.shape[0]) // 2, x + (w - img.shape[1]) // 2)
        if cap:
            I.paste(C, label(cap, w, cap_h, fg, 0.62), y + h, x)
    return C


def on(img, rgb):
    return I.over(img, rgb)


# ---------------------------------------------------------------------------
# sheets
# ---------------------------------------------------------------------------
VIEWS = [('FRONT', 0), ('THREE-QUARTER', -35), ('SIDE', -90), ('BACK', 180)]


def sheet_turnaround():
    signature()
    show()
    imgs = []
    for name, az in VIEWS:
        ortho(az)
        imgs.append((shot('turn_' + name), name))
    light = grid([(on(i, SNOW), c) for i, c in imgs], 4, bg=SNOW, title='SCOUT  /  TURNAROUND  /  SIGNATURE POSE')
    dark = grid([(on(i, BROWN), c) for i, c in imgs], 4, bg=BROWN, title='SCOUT  /  TURNAROUND  /  ON EASTER BROWN')
    I.save(light, os.path.join(OUT, 'turnaround.png'))
    I.save(dark, os.path.join(OUT, 'turnaround_dark.png'))
    # hero portrait
    persp(-28, 6, (0, 0, 0.84), 6.4, 118, (1080, 1350))
    show(props=('racquet',))
    clip_frame('ready', 1)
    set_keys({'focus': 1.0})
    hero = shot('hero')
    I.save(on(hero, BROWN), os.path.join(OUT, 'hero_ready_dark.png'))
    I.save(on(hero, SNOW), os.path.join(OUT, 'hero_ready_light.png'))
    show()


EXPR = {
    'NEUTRAL': ({}, dict()),
    'FOCUSED': ({'focus': 1.0}, dict(ears=dict(R=((-3, -3, -2), (-7, -4, -1)), L=((-3, -3, -2), (-7, -4, -1))), head=(-4, 0, 0))),
    'HAPPY': ({'happy': 1.0, 'mouth_smile': 1.0}, dict(ears=dict(R=((6, 6, 4), (2, 2, 2)), L=((6, 6, 4), (2, 2, 2))), head=(-2, 0, 7))),
    'CHEEKY': ({'cheeky': 1.0, 'mouth_smirk': 1.0}, dict(ears=dict(R=((0, -4, -5), (-2, 2, 2)), L=((4, 12, 20), (4, 8, 10))), head=(-2, 8, -8))),
    'SURPRISED': ({'surprised': 1.0, 'mouth_open': 1.0}, dict(ears=dict(R=((-4, -5, -4), (-8, -5, -3)), L=((-4, -5, -4), (-8, -5, -3))), head=(6, 0, 0))),
    'DEJECTED': ({'sad': 1.0, 'mouth_frown': 1.0}, dict(ears=dict(R=((26, 30, 28), (12, 16, 16)), L=((26, 30, 28), (12, 16, 16))), head=(14, 0, 0), chest=(8, 0, 0))),
    'BLINK': ({'blink': 1.0}, dict()),
    'BRAND MODE (NO FACE)': ({}, dict(noface=True)),
}


def apply_expr(name):
    keys, pose = EXPR[name]

    def fn():
        signature_ears = 'ears' not in pose
        if 'chest' in pose:
            R.set_local(rig, 'chest', pose['chest'])
        hx, hy, hz = pose.get('head', (0, 0, 0))
        R.set_local(rig, 'neck', (hx * 0.35, hy * 0.4, hz * 0.3))
        R.set_local(rig, 'head', (hx * 0.65, hy * 0.6, hz * 0.7))
        R.upd()
        if signature_ears:
            R.signature_ears(rig)
        else:
            for side in ('L', 'R'):
                out, back = pose['ears'][side]
                R.ear_pose(rig, side, out_deg=out, back_deg=back)
        R.upd()
        for side in ('L', 'R'):
            R.set_local(rig, f'lowerArm{side}', (3, 0, 0))
    still_pose(fn)
    set_keys(keys)
    show(face_on=not pose.get('noface'))


def sheet_expressions():
    panels = []
    for name in EXPR:
        apply_expr(name)
        persp(-6, 4, (0, 0, 1.24), 3.2, 85, (560, 720))
        panels.append((on(shot('expr_' + name), SNOW), name))
    I.save(grid(panels, 4, bg=SNOW, title='SCOUT  /  EXPRESSIONS  /  FACE SHAPE KEYS + EAR AND HEAD POSES'),
           os.path.join(OUT, 'expressions.png'))
    # the same set small, as the game camera sees it
    small = []
    for name in list(EXPR)[:6]:
        apply_expr(name)
        persp(-6, 4, (0, 0, 1.24), 3.2, 85, (560, 720))
        img = on(shot('exprs_' + name), SNOW)
        crop = I.resize_area(img, 128, 100)
        small.append((I.resize_nearest(crop, 384, 300), name + ' @128'))
    I.save(grid(small, 6, bg=SNOW, title='EXPRESSIONS AT 128 PX (SHOWN 3X)'), os.path.join(OUT, 'expressions_128px.png'))
    show()


def mask_material():
    m = bpy.data.materials.get('MaskWhite') or L.flat_material('MaskWhite', bpy.data.images['scout_palette'])
    nt = m.node_tree
    em = nt.nodes['TOON_OUT']
    for l in list(em.inputs['Color'].links):
        nt.links.remove(l)
    em.inputs['Color'].default_value = (1, 1, 1, 1)
    return m


def with_mask(fn):
    """Render with every visible mesh in flat white and no outline."""
    mm = mask_material()
    saved = {}
    for o in (body, face, racquet, bat):
        saved[o.name] = [s.material for s in o.material_slots]
        for s in o.material_slots:
            s.material = mm
    OUTLINE.show_render = False
    try:
        return fn()
    finally:
        for o in (body, face, racquet, bat):
            for s, m in zip(o.material_slots, saved[o.name]):
                s.material = m
        OUTLINE.show_render = True


def sheet_silhouette():
    signature()
    show(face_on=False)
    ref = I.load(os.path.join(ART, 'refs', 'scout-official-silhouette.png'))
    refm = ref[..., 0] > 0.5

    def front():
        ortho(0, zc=0.818, scale=2.0, res=(1000, 1000), dist=6)
        cam.location.x = 0.002
        return shot('sil_front')
    m = with_mask(front)[..., 3] > 0.5
    inter, union = (m & refm).sum(), (m | refm).sum()
    iou = inter / union
    blk = lambda mask: np.dstack([np.where(mask, 0.04, 0.95)] * 3 + [np.ones(mask.shape)]).astype(np.float32)
    ov = np.ones((1000, 1000, 4), np.float32)
    ov[..., :3] = 0.95
    ov[refm & m, :3] = (0.55, 0.53, 0.52)
    ov[refm & ~m, :3] = I.hex_rgb('#FF5408')
    ov[m & ~refm, :3] = (0.16, 0.48, 0.80)
    panels = [(blk(refm), 'OFFICIAL 2D'), (blk(m), '3D MODEL, FRONT'), (ov, f'OVERLAY  IoU {iou:.3f}')]
    I.save(grid(panels, 3, bg=SNOW, title='SILHOUETTE MATCH  /  ORANGE = 2D ONLY, BLUE = 3D ONLY, GREY = BOTH'),
           os.path.join(OUT, 'silhouette_compare_front.png'))
    # landmark check (rows of the reference vs the model)
    rows = {}
    for y in (95, 200, 262, 290, 380, 430, 640, 730, 850, 900):
        rr, mm = np.where(refm[y])[0], np.where(m[y])[0]
        rows[y] = [int(rr.min()), int(rr.max()), int(mm.min()) if len(mm) else None, int(mm.max()) if len(mm) else None]
    # three views at 60 px
    views = []
    for name, az in VIEWS[:3]:
        def f(az=az, name=name):
            ortho(az, zc=0.82, scale=1.75, res=(600, 600))
            return shot('sil60_' + name)
        img = with_mask(f)
        a = img[..., 3:4]
        sil = np.concatenate([np.repeat(0.96 - 0.92 * a, 3, 2), np.ones_like(a)], 2)
        small = I.resize_area(sil, 60, 60)
        views.append((name, small))
    panels = [(I.resize_nearest(s, 360, 360), f'{n} AT 60 PX (SHOWN 6X)') for n, s in views]
    sheet = grid(panels, 3, bg=SNOW, title='READABILITY  /  SOLID BLACK AT 60 PX TALL')
    # also paste the true-size thumbnails in the top-left corner
    for i, (n, s) in enumerate(views):
        I.paste(sheet, s, 20, 20 + i * 70)
    I.save(sheet, os.path.join(OUT, 'silhouette_60px.png'))
    # side by side: 2D mark and the 3D front render in the brand colourways
    signature()
    show()
    ortho(0, zc=0.818, scale=2.0, res=(1000, 1000), dist=6)
    cam.location.x = 0.002
    col = shot('front_col')
    two_d = np.ones((1000, 1000, 4), np.float32)
    two_d[..., :3] = I.hex_rgb('#FF5408')
    two_d[..., 3] = refm.astype(np.float32)
    panels = [(on(two_d, BROWN), 'OFFICIAL MARK'), (on(col, BROWN), '3D SCOUT, FRONT')]
    I.save(grid(panels, 2, bg=BROWN, title='2D MARK AND 3D MODEL, SAME SCALE'), os.path.join(OUT, 'silhouette_side_by_side.png'))
    json.dump(dict(iou=round(float(iou), 4), rows=rows), open(os.path.join(OUT, 'silhouette_metrics.json'), 'w'), indent=1)
    print('SILHOUETTE_IOU', iou)


def pose_serve():
    R.set_local(rig, 'hips', (-2, -24, 0), loc=(0, -0.04, 0))
    R.set_local(rig, 'spine', (-6, -14, -6))
    R.set_local(rig, 'chest', (-8, -12, -8))
    R.set_local(rig, 'neck', (-6, 10, 0))
    R.set_local(rig, 'head', (-14, 20, 0))
    R.upd()
    R.focus_ears(rig)
    R.upd()
    for s in 'LR':
        R.solve_leg(rig, s)
    R.solve_arm(rig, 'L', Vector((0.06, -0.22, 1.22)), pole=Vector((0.6, 0.3, -0.3)), hand_dir=Vector((0.1, -0.2, 1.0)))
    R.solve_arm(rig, 'R', Vector((-0.30, 0.10, 1.04)), grip_dir=Vector((0.15, 0.45, -0.88)), face_dir=Vector((0.2, -0.9, 0.0)),
                pole=Vector((-0.5, 0.3, -0.8)))


def pose_crouch():
    R.set_local(rig, 'hips', (14, 0, 0), loc=(0, -0.12, 0))
    R.set_local(rig, 'spine', (8, 0, 0))
    R.set_local(rig, 'chest', (6, 0, 0))
    R.set_local(rig, 'head', (-24, 0, 0))
    R.upd()
    R.focus_ears(rig)
    R.upd()
    for s, k in (('L', 1), ('R', -1)):
        ank = rig.data.bones['shin' + s].tail_local.copy()
        R.solve_leg(rig, s, ankle_target=ank + Vector((0.05 * k, 0, 0)), pole=Vector((0.6 * k, -1, 0)))
    R.solve_arm(rig, 'R', Vector((-0.14, -0.34, 0.56)), grip_dir=Vector((0.25, -0.5, 0.82)), face_dir=Vector((1, -0.1, 0)),
                pole=Vector((-0.6, 0.5, -0.6)))
    R.solve_arm(rig, 'L', Vector((0.0, -0.40, 0.60)), pole=Vector((0.6, 0.5, -0.5)), hand_dir=Vector((-0.3, -0.4, 0.6)))


def pose_run():
    R.set_local(rig, 'hips', (12, 6, 0), loc=(0, 0.02, 0))
    R.set_local(rig, 'spine', (6, -4, 0))
    R.set_local(rig, 'chest', (4, -6, 0))
    R.set_local(rig, 'head', (-16, 0, 0))
    R.upd()
    for s in 'LR':
        R.ear_pose(rig, s, out_deg=(4, 6, 6), back_deg=(18, 22, 20))
    R.upd()
    R.solve_leg(rig, 'L', ankle_target=Vector((0.15, -0.22, 0.14)), pole=Vector((0.2, -1, 0.3)))
    R.solve_leg(rig, 'R', ankle_target=Vector((-0.15, 0.20, 0.16)), pole=Vector((-0.2, -1, -0.3)))
    R.solve_arm(rig, 'L', Vector((0.28, 0.12, 0.66)), pole=Vector((0.5, 0.6, -0.3)), hand_dir=Vector((0.1, 0.2, -1)))
    R.solve_arm(rig, 'R', Vector((-0.24, -0.30, 0.74)), grip_dir=Vector((-0.2, -0.6, 0.75)), face_dir=Vector((1, 0, 0.2)),
                pole=Vector((-0.6, 0.6, -0.4)))


def pose_reach():
    """Stretch for a wide ball: big side lean, one arm at full reach, head turned."""
    R.set_local(rig, 'hips', (6, -10, -10), loc=(-0.05, -0.06, 0))
    R.set_local(rig, 'spine', (6, -10, -10))
    R.set_local(rig, 'chest', (4, -10, -12))
    R.set_local(rig, 'neck', (0, -20, 6))
    R.set_local(rig, 'head', (-8, -30, 8))
    R.upd()
    for s in 'LR':
        R.ear_pose(rig, s, out_deg=(10, 14, 16), back_deg=(10, 14, 12))
    R.upd()
    for s in 'LR':
        R.solve_leg(rig, s)
    R.solve_arm(rig, 'R', Vector((-0.80, -0.20, 0.70)), grip_dir=Vector((-0.95, -0.2, 0.2)), face_dir=Vector((0, -1, 0.1)),
                pole=Vector((0, 0.5, -1)))
    R.solve_arm(rig, 'L', Vector((0.34, 0.05, 0.86)), pole=Vector((0.4, 0.6, -0.5)), hand_dir=Vector((0.8, 0.2, 0.3)))


CLIP_VIEWS = dict(forehand=-40, backhand=-40, backhand_slice=-40, volley_fh=-40, volley_bh=-40, serve=-55, smash=-55,
                  split_step=-30, ready=-30, bat_stance=-60, cover_drive=-60, idle=-30,
                  **{n: -60 for n in ('fdef', 'bdef', 'straight', 'ondrive', 'flick', 'glance', 'cut', 'latecut', 'pull',
                                      'hook', 'bpunch', 'slog', 'leave')},
                  run=-90, sprint=-90, run_bat=-90, run_turn=-90, run_dive=-40, bowl_pace=-20, bowl_spin=-20,
                  **{n: -20 for n in ('ump_stand', 'signal_four', 'signal_six', 'signal_out', 'signal_wide', 'celebrate_bat')},
                  slide_miss=-60, shuffle_L=0, shuffle_R=0, stride=-90, walk_brisk=-90, backpedal=-90, run_carry=-90, sprint_carry=-90)


def sheet_clips():
    """One filmstrip per clip, with the contact frame marked."""
    for name, cm in META['clips'].items():
        n = cm['frames']
        show(props=(cm.get('prop', 'racquet'),) if name != 'idle' else ())
        rig.animation_data.action = bpy.data.actions[name]
        frames = sorted(set([1 + round(i * (n - 1) / 6) for i in range(7)] + ([cm['contact']] if cm.get('contact') else [])))
        panels = []
        for f in frames:
            S.frame_set(f)
            set_keys({'focus': 1.0} if cm.get('face') == 'focus' else {})
            persp(CLIP_VIEWS.get(name, -40), 8, (0, -0.12, 0.82), 6.6, 95, (430, 600))
            img = on(shot(f'clip_{name}_{f}'), SNOW)
            if f == cm.get('contact'):
                img[:8, :, :3] = I.hex_rgb('#FF5408')
            panels.append((img, f'F{f}' + ('  CONTACT' if f == cm.get('contact') else '')))
        met = cm.get('metrics', {})
        title = f'{name.upper().replace("_", " ")}  /  {n} FRAMES' + (f'  /  CONTACT F{cm["contact"]}' if cm.get('contact') else '')
        I.save(grid(panels, len(panels), bg=SNOW, title=title), os.path.join(OUT, f'clip_{name}.png'))
    set_keys({})
    show()


def sheet_deform():
    show(props=('racquet',))
    panels = []
    for fn, cap, az in ((pose_serve, 'SERVE TROPHY: ARMS UP', -50), (pose_crouch, 'DEEP CROUCH', -35), (pose_run, 'RUN STRIDE', -80),
                        (pose_reach, 'FULL REACH + HEAD TURN', -10)):
        still_pose(fn)
        set_keys({'focus': 1.0})
        persp(az, 8, (0, 0, 0.84), 6.8, 85, (620, 760))
        panels.append((on(shot('pose_' + cap[:5]), SNOW), cap))
    I.save(grid(panels, 4, bg=SNOW, title='DEFORMATION  /  EXTREME POSES'), os.path.join(OUT, 'deform_extremes.png'))
    # close-ups of the joints at their limits
    panels = []
    still_pose(pose_serve)
    for cap, tgt, az, el, d in (('SHOULDER, ARM UP', (-0.22, 0.0, 0.92), -70, 10, 1.6),
                                ('ELBOW + WRIST', (-0.30, 0.05, 1.0), -110, 5, 1.5)):
        persp(az, el, tgt, d, 70, (520, 520))
        panels.append((on(shot('cu_' + cap[:5]), SNOW), cap))
    still_pose(pose_crouch)
    persp(-30, 0, (0, -0.05, 0.22), 1.7, 70, (520, 520))
    panels.append((on(shot('cu_hips'), SNOW), 'HIPS + KNEES, CROUCH'))
    still_pose(pose_reach)
    persp(-10, 5, (0, 0, 1.12), 1.8, 70, (520, 520))
    panels.append((on(shot('cu_neck'), SNOW), 'NECK + EAR BASES'))
    I.save(grid(panels, 4, bg=SNOW, title='DEFORMATION  /  JOINT CLOSE-UPS'), os.path.join(OUT, 'deform_closeups.png'))
    show()


def sheet_topology():
    signature()
    show(face_on=True)
    rig.animation_data.action = None
    R.reset_pose(rig)
    wire_mat = L.outline_material('WireMat', '#0A0805')
    wire_mat.use_backface_culling = False
    panels = []
    for label_, level in (('CAGE (1,416 QUADS)', 0), ('LOD0 (SUBDIVIDED, 11.3K TRIS)', 1)):
        cp = body.copy()
        cp.data = body.data.copy()
        S.collection.objects.link(cp)
        for m in list(cp.modifiers):
            if m.type in ('SOLIDIFY', 'ARMATURE'):
                cp.modifiers.remove(m)
        cp.modifiers['Subdivision'].levels = level
        cp.modifiers['Subdivision'].render_levels = level
        w = cp.modifiers.new('Wire', 'WIREFRAME')
        w.thickness = 0.0016 if level == 0 else 0.0009
        w.use_replace = True
        cp.data.materials.clear()
        cp.data.materials.append(wire_mat)
        for name, az in (('FRONT', 0), ('SIDE', -90)):
            ortho(az, scale=1.8, res=(700, 980))
            panels.append((on(shot(f'topo_{level}_{name}'), SNOW), f'{label_}  {name}'))
        bpy.data.objects.remove(cp)
    I.save(grid(panels, 4, bg=SNOW, title='TOPOLOGY  /  BODY OVER THE TOON SHADE'), os.path.join(OUT, 'topology.png'))
    for o, n, tag in ((bpy.data.objects['Scout_Body_LOD1'], 'LOD1', 'lod1'), (bpy.data.objects['Scout_Body_LOD2'], 'LOD2', 'lod2')):
        pass
    show()


def sheet_lods():
    signature()
    col = bpy.data.collections['Export_LODs']
    col.hide_render = False
    lods = [bpy.data.objects[n] for n in ('Scout_Body_LOD0', 'Scout_Body_LOD1', 'Scout_Body_LOD2')]
    for o in lods:
        o.hide_render = True
        if not o.modifiers.get('Outline'):
            o.data.materials.append(bpy.data.materials['Scout_Outline'])
            L.add_outline(o, 0.0035, 1)
    body.hide_render = True
    panels = []
    for o in lods:
        o.hide_render = False
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        ortho(-35, res=(560, 800))
        panels.append((on(shot('lod_' + o.name), BROWN), f'{o.name[-4:]}  {tris:,} TRIS'))
        o.hide_render = True
    body.hide_render = False
    col.hide_render = True
    I.save(grid(panels, 3, bg=BROWN, title='LEVELS OF DETAIL'), os.path.join(OUT, 'lods.png'))


def set_look(option):
    """A: flat unlit, no outline. B: two-band toon + rim + burnt-orange outline. C: three bands + black ink line."""
    toon = bpy.data.materials['Scout_Toon']
    nt = toon.node_tree
    out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    flat = bpy.data.materials.get('Scout_Flat') or L.flat_material('Scout_Flat', bpy.data.images['scout_palette'])
    three = bpy.data.materials.get('Scout_Toon3') or L.toon_material('Scout_Toon3', bpy.data.images['scout_palette'], rim_strength=0.0, bands=3)
    ink = bpy.data.materials.get('Scout_Ink') or L.outline_material('Scout_Ink', '#000000')
    mats = {'A': (flat, None), 'B': (toon, bpy.data.materials['Scout_Outline']), 'C': (three, ink)}[option]
    for o in (body, racquet):
        o.material_slots[0].material = mats[0]
        if mats[1]:
            o.material_slots[1].material = mats[1]
    OUTLINE.show_render = option != 'A'
    OUTLINE.thickness = 0.0035 if option == 'B' else 0.0055
    racquet.modifiers['Outline'].show_render = option != 'A'


def sheet_look_options():
    clip_frame('forehand', META['clips']['forehand']['contact'])
    set_keys({'focus': 1.0})
    show(props=('racquet',))
    bgs = [('EASTER BROWN', BROWN), ('CLAY COURT', I.hex_rgb('#B85A35')), ('GRASS COURT', I.hex_rgb('#5E8A3A')), ('SNOW BUNNY', SNOW)]
    panels = []
    for opt, cap in (('A', 'A  FLAT'), ('B', 'B  TWO-BAND + RIM + OUTLINE'), ('C', 'C  THREE-BAND + INK')):
        set_look(opt)
        persp(-40, 8, (0, 0, 0.80), 6.6, 95, (440, 600))
        img = shot('look_' + opt)
        for bname, brgb in bgs:
            panels.append((on(img, brgb), f'{cap}  /  {bname}'))
    set_look('B')
    sheet = grid(panels, 4, bg=I.hex_rgb('#DED6D4'), title='LOOK OPTIONS  /  FOREHAND CONTACT, ARM IN FRONT OF THE BODY')
    I.save(sheet, os.path.join(OUT, 'look_options.png'))
    show()


def sheet_props():
    panels = []
    def bat_stance():
        R.set_local(rig, 'hips', (10, 70, 0), loc=(0, -0.07, 0))
        R.set_local(rig, 'spine', (8, 0, 0))
        R.set_local(rig, 'chest', (6, -10, 0))
        R.set_local(rig, 'neck', (0, -30, 0))
        R.set_local(rig, 'head', (-12, -40, 0))
        R.upd()
        R.focus_ears(rig)
        R.upd()
        for s in 'LR':
            R.solve_leg(rig, s)
        R.solve_arm(rig, 'R', Vector((0.02, -0.10, 0.52)), grip_dir=Vector((0.15, 0.25, -0.95)), face_dir=Vector((-0.1, -0.95, -0.25)),
                    pole=Vector((-0.3, -0.2, -1)))
        R.solve_arm(rig, 'L', Vector((0.03, -0.10, 0.62)), pole=Vector((0.6, -0.2, -0.6)), hand_dir=Vector((0.0, 0.1, -1)))
    clip_frame('bat_stance', 1)
    set_keys({'focus': 1.0})
    show(props=('bat',))
    persp(-60, 6, (0, 0, 0.80), 6.6, 85, (620, 760))
    panels.append((on(shot('prop_bat'), SNOW), 'CRICKET GUARD: BAT ON hand_R_prop'))
    clip_frame('ready', 1)
    show(props=('racquet',))
    persp(-30, 6, (0, 0, 0.80), 6.6, 85, (620, 760))
    panels.append((on(shot('prop_racquet'), SNOW), 'TENNIS READY: RACQUET ON hand_R_prop'))
    I.save(grid(panels, 2, bg=SNOW, title='PROP SOCKETS'), os.path.join(OUT, 'prop_sockets.png'))
    show()


ALL = dict(clips=sheet_clips, turnaround=sheet_turnaround, expressions=sheet_expressions, silhouette=sheet_silhouette, deform=sheet_deform,
           topology=sheet_topology, lods=sheet_lods, look=sheet_look_options, props=sheet_props)
want = os.environ.get('SHEETS', ','.join(ALL)).split(',')
for k in want:
    print('SHEET', k)
    ALL[k]()
print('SHEETS_DONE')
