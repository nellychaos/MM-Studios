"""Upper-body layers in the glTF files: keep only the chest-and-up channels of every clip whose scout_anims.json entry
has layer 'upper' (call_yes, call_wait), so the game can play it over a run or a stand.

python3 strip_layers.py            every Scout .glb in art/scout (export_split.py runs it last)
The glTF exporter samples every bone of a clip (export_force_sampling), so the bake's own strip does not reach the
file. This edits the JSON chunk only: the dropped channels' samplers go, their data stays in the binary chunk unused.
"""
import os
import sys
import json
import struct

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
UPPER = {'chest', 'neck', 'head', 'headTop', 'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR', 'lowerArmL',
         'lowerArmR', 'lowerArmTwistL', 'lowerArmTwistR', 'handL', 'handR', 'handEndL', 'handEndR', 'hand_L_prop',
         'hand_R_prop'} | {'ear%s%d' % (s, i) for s in 'LR' for i in range(4)}   # = scout_motion.UPPER_BONES


def strip(path, layers):
    b = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<III', b[:12])
    jlen, jtype = struct.unpack('<II', b[12:20])
    j = json.loads(b[20:20 + jlen])
    rest = b[20 + jlen:]
    dropped = 0
    for a in j.get('animations', []):
        if a.get('name') not in layers:
            continue
        keep = [c for c in a['channels'] if j['nodes'][c['target']['node']].get('name') in UPPER]
        dropped += len(a['channels']) - len(keep)
        used = sorted({c['sampler'] for c in keep})
        remap = {old: new for new, old in enumerate(used)}
        a['samplers'] = [a['samplers'][i] for i in used]
        for c in keep:
            c['sampler'] = remap[c['sampler']]
        a['channels'] = keep
    if not dropped:
        return 0
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    out = struct.pack('<II', len(js), 0x4E4F534A) + js + rest
    open(path, 'wb').write(struct.pack('<III', magic, ver, 12 + len(out)) + out)
    return dropped


if __name__ == '__main__':
    meta = json.load(open(os.path.join(ART, 'scout_anims.json')))['clips']
    layers = {n for n, c in meta.items() if c.get('layer') == 'upper'}
    for f in sorted(os.listdir(ART)):
        if f.startswith('scout') and f.endswith('.glb'):
            n = strip(os.path.join(ART, f), layers)
            if n:
                print('STRIP_LAYERS %s: %d lower-body channels dropped from %s' % (f, n, ', '.join(sorted(layers))))
