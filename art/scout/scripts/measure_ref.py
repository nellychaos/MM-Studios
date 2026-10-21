"""Measure the official 2D silhouette: per-row extents, landmarks. Run with Blender -b --python."""
import bpy, numpy as np, json, os
REF = os.path.expanduser('~/scout-games/art/scout/refs/scout-official-silhouette.png')
img = bpy.data.images.load(REF)
w, h = img.size
px = np.array(img.pixels[:]).reshape(h, w, img.channels)[::-1]  # top row first
mask = px[..., 0] > 0.5
rows = np.where(mask.any(1))[0]; cols = np.where(mask.any(0))[0]
top, bot = rows[0], rows[-1]
print('bbox rows', top, bot, 'cols', cols[0], cols[-1], 'H px', bot - top + 1)
cx = (cols[0] + cols[-1]) / 2
out = []
for y in range(top, bot + 1, 5):
    xs = np.where(mask[y])[0]
    # runs
    runs = []
    s = xs[0]; p = xs[0]
    for x in xs[1:]:
        if x != p + 1:
            runs.append((int(s), int(p))); s = x
        p = x
    runs.append((int(s), int(p)))
    out.append((int(y), runs))
    print(y, round((y - top) / (bot - top), 3), runs)
json.dump({'top': int(top), 'bot': int(bot), 'cx': float(cx), 'rows': out}, open(os.path.expanduser('~/scout-games/art/scout/refs/ref_rows.json'), 'w'))
