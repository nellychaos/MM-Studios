"""Move stroke keys out of Scout's body: no paw inside the torso, no bat or racquet inside the body (body_probe.py).

CLIPS=cut,pull Blender -b --python fix_strokes.py      PASSES=8 by default
Each pass bakes the clip, measures every frame and takes each run of failing frames at its deepest frame:
- a paw inside the torso: the grip moves straight out from the spine line by the depth plus MARGIN (a free left
  paw moves its `free` target instead);
- the prop inside the body: the grip moves toward the nearest surface by half the depth plus MARGIN and the shaft
  tilts the same way for the other half (Scout's arms are short: moving the paws alone cannot clear a bat that runs
  through his head).
The move goes to the nearest authored key within 2 frames; with no key there, a new key is added at that frame from
the baked pose (grip, shaft and face as the bake drew them), so the motion only changes where it clipped. Results go
to scout_clips_tuned.json (authored keys by frame, added keys as '+frame'), which overrides scout_clips.py.
Prints the bat or racquet head's largest frame-to-frame acceleration before and after (the jitter.py measure).
"""
import os
import sys
import json
import copy
import importlib
import bpy
from mathutils import Vector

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
defaults = M.rest_defaults(rig)
MARGIN = float(os.environ.get('MARGIN', '0.02'))
PASSES = int(os.environ.get('PASSES', '16'))
BEND = float(os.environ.get('BEND', '120'))
byname = {c['name']: c for c in C.CLIPS}
JIT0 = json.load(open(os.environ['JIT0'])) if os.environ.get('JIT0') else {}
tuned = json.load(open(C.TUNED_PATH))
r4 = lambda v: [round(float(x), 4) for x in v]


def bake(clip):
    if clip['name'] in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[clip['name']])
    meta = M.bake_clip(rig, clip, defaults)
    rig.animation_data.action = bpy.data.actions[clip['name']]
    return meta


def measure(clip):
    """Per failing frame (0-based): (need, kind, push vector, extra), and the head path for the jitter measure."""
    T = M.Tracks(clip, defaults)
    fails, heads = {}, []
    for i in range(clip['frames']):
        S.frame_set(i + 1)
        P.update()
        m = rig.matrix_world @ rig.pose.bones['hand_R_prop'].matrix
        heads.append(m.translation + m.to_3x3().col[1].normalized() * 0.5)
        best = None
        for b, (depth, dirn) in P.paws().items():
            if dirn is None:
                continue
            dirn = Vector((dirn.x, dirn.y, dirn.z))
            free = b == 'handL' and T.sample('two', i)[1] < 0.5
            cand = (depth, 'free' if free else 'grip', dirn * (depth + MARGIN), None)
            if best is None or cand[0] > best[0]:
                best = cand
        hits = P.prop(clip.get('prop'))
        if hits:
            t, part, dist, out = max(hits, key=lambda h: h[2])
            need = dist + MARGIN
            cand = (need, 'grip', out * (0.5 * need + 0.003), (out, need, t))
            if best is None or cand[0] > best[0]:
                best = cand
        if best:
            fails[i] = best
    return fails, heads


def jitter(heads):
    return max([(heads[i + 1] - 2 * heads[i] + heads[i - 1]).length * 100 for i in range(1, len(heads) - 1)] or [0])


def tilt(key, out, need, t):
    if 'shaft' not in key or t <= 0:
        return
    sh = (Vector(key['shaft']).normalized() + out * (0.5 * need / t)).normalized()
    key['shaft'] = tuple(round(x, 4) for x in sh)


def protected(clip, k):
    """The guard keys stay as authored: frame 0, any key in the batting stance and the pick-up (the game blends from
    bat_stance into the stroke and back). A follow-through's last key may move."""
    g = tuple(k.get('grip', ()))
    return k['f'] == 0 or g in (tuple(C.STANCE_GRIP), tuple(C.BACKLIFT_MID['grip']))


summary = {}
for n in os.environ['CLIPS'].split(','):
    clip = copy.deepcopy(byname[n])
    entry = tuned.setdefault(n, {})
    bake(clip)
    fails, heads = measure(clip)
    start = (len(fails), jitter(heads))
    best = (len(fails), start[1], copy.deepcopy(clip['keys']), copy.deepcopy(entry))
    base = JIT0.get(n, start[1])   # the stroke's jitter before any fix (JIT0), when this run continues an earlier one
    cap = max(base * 1.5, base + 25.0)   # no jerkier than the stroke's own swing range
    scale = 1.0
    for npass in range(PASSES):
        if not fails or scale < 0.2:
            break
        undo = (copy.deepcopy(clip['keys']), copy.deepcopy(entry), fails, heads)
        runs, cur = [], []
        for i in sorted(fails):
            if cur and i != cur[-1] + 1:
                runs.append(cur)
                cur = []
            cur.append(i)
        if cur:
            runs.append(cur)
        runs = [r[j:j + 5] for r in runs for j in range(0, len(r), 5)]   # a long run gets a key every 5 frames
        moved = 0
        for run in runs:
            i = max(run, key=lambda j: fails[j][0])
            need, kind, push, extra = fails[i]
            near = [k for k in clip['keys'] if abs(k['f'] - i) <= 2 and kind in k and not protected(clip, k)]
            if any(k['f'] == i for k in clip['keys']) and not near:
                continue   # a guard key itself: nothing to move here
            if near:
                key = min(near, key=lambda k: abs(k['f'] - i))
                tag = str(key['f']) if not any(e == '+%d' % key['f'] for e in entry) else '+%d' % key['f']
            else:
                S.frame_set(i + 1)
                rx, ry, _ = M.Tracks(clip, defaults).sample('root', i)
                sm = rig.matrix_world @ rig.pose.bones['hand_R_prop'].matrix
                key = dict(f=i, grip=tuple(sm.translation - Vector((rx, ry, 0))), shaft=tuple(sm.to_3x3().col[1]),
                           face=tuple(sm.to_3x3().col[2]))
                if kind == 'free':
                    lp = rig.matrix_world @ rig.pose.bones['hand_L_prop'].matrix
                    key['free'] = tuple(lp.translation - Vector((rx, ry, 0)))
                clip['keys'].append(key)
                clip['keys'].sort(key=lambda k: k['f'])
                tag = '+%d' % i
            key[kind] = tuple(round(a + b * scale, 4) for a, b in zip(key[kind], push))
            if extra:
                tilt(key, extra[0], extra[1] * scale, extra[2])
            elif BEND:   # a paw: the arms are short, so the chest also bends less over the paws (BEND degrees per metre)
                sep, bend, side = key.get('trunk') or M.Tracks(clip, defaults).sample('trunk', key['f'])
                key['trunk'] = (round(sep, 2), round(max(-10.0, bend - BEND * need * scale), 2), round(side, 2))
            e = entry.setdefault(tag, {})
            for d in ('grip', 'shaft', 'face', 'free', 'trunk'):
                if d in key and (tag.startswith('+') or d in (kind, 'shaft', 'trunk')):
                    e[d] = r4(key[d])
            moved += 1
        bake(clip)
        fails, heads = measure(clip)
        jt = jitter(heads)
        print('FIX %s pass %d (push x%.2f): %d runs moved, %d frames still inside, head jitter %.1f' % (
            n, npass + 1, scale, moved, len(fails), jt))
        if jt > cap:   # too jerky: undo the pass and push half as far
            clip['keys'], undo_entry, fails, heads = undo[0], undo[1], undo[2], undo[3]
            entry.clear()
            entry.update(undo_entry)
            scale *= 0.5
            continue
        if (len(fails), jt) < best[:2]:
            best = (len(fails), jt, copy.deepcopy(clip['keys']), copy.deepcopy(entry))
    # keep the best pass (fewest frames inside, then the smoothest)
    clip['keys'] = best[2]
    entry.clear()
    entry.update(best[3])
    end = best[:2]
    summary[n] = dict(frames_inside_before=start[0], frames_inside_after=end[0], head_jitter_before=round(start[1], 1),
                      head_jitter_after=round(end[1], 1), added_keys=sorted(int(k[1:]) for k in entry if k.startswith('+')))
    print('FIXED %-14s inside %2d -> %2d frames, head jitter %.1f -> %.1f' % (n, start[0], end[0], start[1], end[1]))
    if os.environ.get('OUT'):   # parallel runs: each writes its own clips, merged afterwards
        json.dump({c: tuned.get(c, {}) for c in summary}, open(os.environ['OUT'], 'w'), indent=1)
    else:
        json.dump(tuned, open(C.TUNED_PATH, 'w'), indent=1)
print('FIX_SUMMARY', json.dumps(summary))
