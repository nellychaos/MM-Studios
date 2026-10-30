"""Re-author a stroke for Scout's shape: move its keys so no paw and no bat or racquet is inside his body.

CLIPS=fdef Blender -b --python reauthor_strokes.py        SWEEPS=2; OUT=file writes {clip: tuned entry} there
The strokes were posed for a thin body: their grips sit inside Scout's belly (its front is 0.22 m out from the
spine, his arms reach 0.37 m). Starting from the authored keys (no tuned overrides), each key in turn tries
  ahead  the grip (and the eye line and a free paw) moved ahead of the body, along the way the hips face: 0-0.24 m
  bend   the chest more upright (trunk bend less 8 or 16 degrees)
  tilt   the bat or racquet tilted forward or back (the way out of a large head in the backlift)
  lift   the grip 0.06 m up or down
  side   the grip 0.08 m across the way the hips face
  look   the eye target 0.2 or 0.4 m higher (the head bends less over the bat)
and keeps a move when the cost falls: 10 per bad frame (body_probe.py), plus any bat-head jerk above the stroke's own
range (1.5 times its jerk, or 25 cm per frame squared more) and twice any head jerk above its own plus 3. The guard
keys (frame 0, the stance, the pick-up) stay. Then key_report-style tuned entries are written: the
moved dims of each moved key, replacing the clip's old tuned entry.
"""
import os
import sys
import json
import copy
import math
import importlib
import bpy
from mathutils import Vector

os.environ['SCOUT_NO_TUNED'] = '1'
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
for m in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
    importlib.reload(m)
from body_probe import Probe
M, C = scout_motion, scout_clips
ART = os.path.dirname(HERE)
bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
S = bpy.context.scene
rig = bpy.data.objects['Scout_Rig']
P = Probe(rig, bpy.data.objects['Scout_Body'])
D = M.rest_defaults(rig)
FIXED = {tuple(C.STANCE_GRIP), tuple(C.BACKLIFT_MID['grip'])}
AHEAD = [0.0, 0.06, 0.12, 0.18, 0.24, 0.30]
BEND = [0.0, -8.0, -16.0]
TILT = [0.0, 0.35, -0.35, 0.6, -0.6]
LIFT = [0.0, 0.06, -0.06]
SIDE = [0.0, 0.08, -0.08]
LOOK = [0.0, 0.2, 0.4]
SWEEPS = int(os.environ.get('SWEEPS', '2'))
JIT0 = json.load(open(os.environ['JIT0'])) if os.environ.get('JIT0') else {}
r4 = lambda v: [round(float(x), 4) for x in v]


def yaw_at(keys, f):
    ks = [(k['f'], k['pelvis'][0]) for k in keys if 'pelvis' in k]
    if not ks:
        return 0.0
    if f <= ks[0][0]:
        return ks[0][1]
    for (a, ya), (b, yb) in zip(ks, ks[1:]):
        if a <= f <= b:
            return ya + (yb - ya) * (f - a) / max(1, b - a)
    return ks[-1][1]


def apply(src, moves):
    """A copy of the clip with moves {frame: (ahead, bend, tilt, lift, side, look)} applied to its keys."""
    clip = copy.deepcopy(src)
    T = M.Tracks(src, D)
    for k in clip['keys']:
        mv = moves.get(k['f'])
        if not mv:
            continue
        a, bend, tilt, lift, side, look = (tuple(mv) + (0.0, 0.0))[:6]
        y = math.radians(yaw_at(clip['keys'], k['f']))
        d = Vector((math.sin(y), -math.cos(y), 0.0))
        if a:
            k['grip'] = tuple(Vector(k['grip']) + d * a)
            if 'look' in k and abs(k['look'][1]) < 2.0:
                k['look'] = tuple(Vector(k['look']) + d * a)
            if 'free' in k:
                k['free'] = tuple(Vector(k['free']) + d * a)
        if bend:
            sep, b, lean = k.get('trunk') or T.sample('trunk', k['f'])
            k['trunk'] = (sep, b + bend, lean)
        if lift:
            k['grip'] = tuple(Vector(k['grip']) + Vector((0, 0, lift)))
        if side:   # across the way the hips face (to Scout's left for +)
            k['grip'] = tuple(Vector(k['grip']) + Vector((-d.y, d.x, 0.0)) * side)
        if look and 'look' in k and abs(k['look'][1]) < 2.0:   # the eyes on a point higher up: the head bends less
            k['look'] = tuple(Vector(k['look']) + Vector((0, 0, look)))
        if tilt and 'shaft' in k:
            k['shaft'] = tuple((Vector(k['shaft']).normalized() + d * tilt).normalized())
    return clip


def evaluate(clip):
    if clip['name'] in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[clip['name']])
    M.bake_clip(rig, clip, D)
    rig.animation_data.action = bpy.data.actions[clip['name']]
    bad, heads, hd = 0, [], []
    for f in range(1, clip['frames'] + 1):
        S.frame_set(f)
        P.update()
        if P.paws() or P.prop(clip.get('prop')):
            bad += 1
        m = rig.matrix_world @ rig.pose.bones['hand_R_prop'].matrix
        heads.append(m.translation + m.to_3x3().col[1].normalized() * 0.5)
        hd.append((rig.matrix_world @ rig.pose.bones['head'].tail).copy())
    j = lambda Q: max((Q[i + 1] - 2 * Q[i] + Q[i - 1]).length * 100 for i in range(1, len(Q) - 1))
    return bad, j(heads), j(hd)


def cost(r, base):
    bad, jb, jh = r
    capb = max(base[1] * 1.5, base[1] + 25.0)
    return 10 * bad + max(0.0, jb - capb) + 2 * max(0.0, jh - (base[2] + 3.0))


out = {}
for n in os.environ['CLIPS'].split(','):
    src = {c['name']: c for c in C.CLIPS}[n]
    keys = [k['f'] for k in src['keys'] if 'grip' in k and k['f'] > 0 and tuple(k['grip']) not in FIXED]
    base = evaluate(src)
    if n in JIT0:   # the stroke's bat-head jerk before any clearance work (JIT0 file): the limit, not the authored keys'
        base = (base[0], JIT0[n], base[2])
    moves, best = {}, cost(evaluate(src), base)
    print('RE %s start: %d bad, bat-head %.1f, head %.1f; keys %s' % (n, base[0], base[1], base[2], keys))
    for sweep in range(SWEEPS):
        for f in keys:
            for dim, vals in ((0, AHEAD), (1, BEND), (2, TILT), (3, LIFT), (4, SIDE), (5, LOOK)):
                cur = list(moves.get(f, (0.0, 0.0, 0.0, 0.0, 0.0, 0.0)))
                for v in vals:
                    if v == cur[dim]:
                        continue
                    trial = dict(moves)
                    t = list(cur)
                    t[dim] = v
                    trial[f] = tuple(t)
                    r = evaluate(apply(src, trial))
                    c = cost(r, base)
                    if c < best - 1e-6:
                        best, moves, cur = c, trial, t
                        print('RE %s sweep %d key %d %s=%s: %d bad, bat-head %.1f, head %.1f (cost %.1f)' % (
                            n, sweep + 1, f, ('ahead', 'bend', 'tilt', 'lift', 'side', 'look')[dim], v, r[0], r[1], r[2], c))
    final = apply(src, moves)
    r = evaluate(final)
    entry = {}
    srck = {k['f']: k for k in src['keys']}
    for k in final['keys']:
        if k['f'] in moves and any(moves[k['f']]):
            entry[str(k['f'])] = {d: r4(k[d]) for d in ('grip', 'look', 'free', 'trunk', 'shaft') if d in k and k[d] != srck[k['f']].get(d)}
    out[n] = entry
    print('REDONE %-14s bad %2d -> %2d, bat-head %.1f -> %.1f, head %.1f -> %.1f, moves %s' % (
        n, base[0], r[0], base[1], r[1], base[2], r[2], json.dumps({str(k): v for k, v in moves.items() if any(v)})))
json.dump(out, open(os.environ.get('OUT', '/tmp/reauthor.json'), 'w'), indent=1)
