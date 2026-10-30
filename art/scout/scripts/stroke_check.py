"""Stroke clip check: no paw and no bat or racquet inside Scout's body, on every frame of every clip with a prop.

Blender -b --python stroke_check.py                     all clips with a bat or a racquet, from scout.blend
CLIPS=cover_drive,cut Blender -b --python stroke_check.py   only these (merged into the last full result)
REBAKE=cover_drive ...                                  bake these from scout_clips.py first (the .blend is not saved)
TAG=before ...                                          write renders/stroke_check_before.json instead
STRICT=1 ...                                            exit with code 1 when any frame fails
Writes renders/stroke_check.json with the sha1 of scout_anims.json, so art/scout/stroke_check_test.js (npm test) can
see a stale result. The measurements are in body_probe.py.
"""
import os
import sys
import json
import hashlib
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from body_probe import Probe

bpy.ops.wm.open_mainfile(filepath=os.environ.get('BLEND', os.path.join(ART, 'scout.blend')))
S = bpy.context.scene
rig = bpy.data.objects['Scout_Rig']
ANIMS = os.path.join(ART, 'scout_anims.json')
meta = json.load(open(ANIMS))['clips']
if os.environ.get('REBAKE'):
    import importlib
    import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
    for mod in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
        importlib.reload(mod)
    byname = {c['name']: c for c in scout_clips.CLIPS}
    for n in os.environ['REBAKE'].split(','):
        if n in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[n])
        meta[n] = scout_motion.bake_clip(rig, byname[n], scout_motion.rest_defaults(rig))
P = Probe(rig, bpy.data.objects['Scout_Body'])

names = os.environ.get('CLIPS')
clips = names.split(',') if names else sorted(n for n, c in meta.items() if c.get('prop') in ('bat', 'racquet'))
report, bad_total = {}, 0
for n in clips:
    c = meta[n]
    rig.animation_data.action = bpy.data.actions[n]
    prop = c.get('prop')
    paw_bad, prop_bad, worst, parts = set(), [], {}, {}
    for f in range(1, c['frames'] + 1):
        S.frame_set(f)
        P.update()
        for b, (depth, _) in P.paws().items():
            paw_bad.add(f)
            if depth > worst.get(b, (0, 0))[0]:
                worst[b] = (round(depth, 3), f)
        hits = P.prop(prop)
        if hits:
            prop_bad.append(f)
            for h in hits:
                parts[h[1]] = parts.get(h[1], 0) + 1
            if len(hits) > worst.get(prop, (0, 0))[0]:
                worst[prop] = (len(hits), f)
    paw_bad = sorted(paw_bad)
    report[n] = dict(frames=c['frames'], prop=prop, paw_frames=paw_bad, prop_frames=prop_bad,
                     worst={k: dict(value=v[0], frame=v[1]) for k, v in worst.items()}, prop_hits_by_part=parts)
    nb = len(set(paw_bad) | set(prop_bad))
    bad_total += nb
    print('STROKE %-16s %-7s paws inside %2d, %s inside %2d of %2d frames  %s' % (
        n, prop, len(paw_bad), prop, len(prop_bad), c['frames'],
        (json.dumps(report[n]['worst']) + ' ' + json.dumps(parts)) if nb else 'clear'))
sha = hashlib.sha1(open(ANIMS, 'rb').read()).hexdigest()
out = os.path.join(ART, 'renders', 'stroke_check%s.json' % ('_' + os.environ['TAG'] if os.environ.get('TAG') else ''))
prev = json.load(open(out)) if os.path.exists(out) and names else {}
merged = prev.get('clips', {}) if prev.get('anims_sha1') == sha else {}
merged.update(report)
json.dump(dict(anims_sha1=sha, rebaked=bool(os.environ.get('REBAKE')), clips=merged), open(out, 'w'), indent=1)
print('STROKE_TOTAL %d bad frames in %d clips' % (bad_total, len(clips)))
sys.exit(1 if bad_total and os.environ.get('STRICT') else 0)
