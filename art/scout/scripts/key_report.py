"""Re-authoring aid: bake clips, then report every key the solver had to change, with the pose it reached.

CLIPS=forehand,serve Blender -b --python key_report.py
For each key: how far the key asked beyond the joint limits, how far the paw fell short, and the grip,
shaft and face the solver actually reached (paste these into scout_clips.py to make the key feasible).
"""
import os, sys, importlib, json
import bpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scout_params, scout_geo, scout_rig, scout_motion, scout_clips
for m in (scout_params, scout_geo, scout_rig, scout_motion, scout_clips):
    importlib.reload(m)
R, M, C = scout_rig, scout_motion, scout_clips
ART = os.path.dirname(HERE)
bpy.ops.wm.open_mainfile(filepath=os.path.join(ART, 'scout.blend'))
rig = bpy.data.objects['Scout_Rig']
defaults = M.rest_defaults(rig)
byname = {c['name']: c for c in C.CLIPS}
r3 = lambda v: '(%.2f, %.2f, %.2f)' % tuple(v)
WRITE = bool(os.environ.get('WRITE'))
tuned = json.load(open(C.TUNED_PATH)) if os.path.exists(C.TUNED_PATH) else {}
rnd = lambda v, d=3: [round(float(x), d) for x in v]
for n in os.environ.get('CLIPS', 'forehand').split(','):
    clip = byname[n]
    T = M.Tracks(clip, defaults)
    keyframes = sorted({k['f'] for k in clip['keys']})
    worst = []
    new = tuned.setdefault(n, {})
    for f in range(clip['frames']):
        met = M.solve_frame(rig, T, f)
        rx, ry, ryaw = T.sample('root', f)
        a, l = met['armR'], met['armL']
        legs = max(met['legL']['foot_err'], met['legR']['foot_err'])
        bad = a['want_over'] > 3 or a['grip_err'] > 0.02 or l['grip_err'] > 0.03 or legs > 0.02
        if f in keyframes or bad:
            sm = rig.pose.bones['hand_R_prop'].matrix
            lp = rig.pose.bones['hand_L_prop'].matrix.translation
            tag = 'KEY' if f in keyframes else '   '
            if WRITE:
                two_on = T.sample('two', f)[1] >= 0.5
                entry = {}
                is_contact = f == clip.get('contact')
                if f in keyframes and (is_contact or a['want_over'] > 3 or a['grip_err'] > 0.02):
                    # at contact: record the pose the contact solve reached (sweet spot on the ball), so the
                    # neighbouring frames interpolate into the same arm configuration
                    off = sm.translation.copy()
                    off.x -= rx
                    off.y -= ry
                    entry.update(grip=rnd(off), shaft=rnd(sm.to_3x3().col[1]), face=rnd(sm.to_3x3().col[2]))
                if f in keyframes and l['grip_err'] > 0.03 and not two_on:
                    lp2 = lp.copy()
                    lp2.x -= rx
                    lp2.y -= ry
                    entry['free'] = rnd(lp2)
                if entry:
                    new.setdefault(str(f), {}).update(entry)
            print('REP %s %s f%02d overR %5.1f gerrR %.3f | grip=%s shaft=%s face=%s | Lerr %.3f Lpaw=%s | foot %.3f' % (
                n, tag, f, a['want_over'], a['grip_err'], r3(sm.translation), r3(sm.to_3x3().col[1]), r3(sm.to_3x3().col[2]),
                l['grip_err'], r3(lp), legs))
if WRITE:
    json.dump(tuned, open(C.TUNED_PATH, 'w'), indent=1)
    print('REP wrote', C.TUNED_PATH, {c: len(v) for c, v in tuned.items()})
