"""Print the structure of a .glb: nodes, meshes, morph targets, skins, animations, sizes. Plain Python 3."""
import json, struct, sys
for path in sys.argv[1:]:
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', b[:12])
    jl, jt = struct.unpack('<II', b[12:20])
    g = json.loads(b[20:20 + jl])
    print('==', path, f'{length/1024:.0f} KB', 'glTF', ver)
    print('nodes', len(g['nodes']), 'meshes', [m['name'] for m in g.get('meshes', [])])
    for m in g.get('meshes', []):
        tn = m.get('extras', {}).get('targetNames')
        prims = m['primitives']
        acc = g['accessors']
        tris = sum(acc[p['indices']]['count'] // 3 for p in prims)
        attrs = sorted(prims[0]['attributes'].keys())
        print(' mesh', m['name'], 'tris', tris, 'attrs', attrs, 'morphs', tn)
    for s in g.get('skins', []):
        print(' skin joints', len(s['joints']), [g['nodes'][j]['name'] for j in s['joints']][:40])
    for a in g.get('animations', []):
        ch = a['channels']
        t = g['accessors'][a['samplers'][0]['input']]
        print(' anim', a['name'], 'channels', len(ch), 'duration', round(t['max'][0], 3))
    for n in g['nodes']:
        if n['name'].startswith('prop') or n['name'].startswith('hand_'):
            print(' node', n['name'], {k: v for k, v in n.items() if k in ('translation', 'rotation', 'children')})
    print(' materials', [m['name'] for m in g.get('materials', [])], 'images', len(g.get('images', [])))
