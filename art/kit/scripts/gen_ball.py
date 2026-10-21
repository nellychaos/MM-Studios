"""MM Studios kit: the tennis-ball base texture (felt and seam), shared by every ball style.

Equirectangular in the three.js SphereGeometry frame (u = phi / 2pi, row 0 = north pole), so it maps straight onto a sphere.
R = felt tone (0.5 is neutral), G = seam mask (1 on the rubber seam), B = height (felt nap high, seam groove low).
The brand stamps are drawn at runtime on top (kit3d.js), so one texture serves all styles. Also prints the panel centre:
the direction farthest from the seam, where the stamp goes.

  /Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 art/kit/scripts/gen_ball.py
"""
import os, sys, json, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(REPO, 'art', 'venues', 'scripts'))
from gen_textures import write_png, spectral, blur_wrap  # noqa: E402

SRC = os.path.join(os.path.dirname(HERE), 'textures'); os.makedirs(SRC, exist_ok=True)
RUN = os.path.join(REPO, 'smash', 'assets', 'kit'); os.makedirs(RUN, exist_ok=True)

B = 0.3                                  # the seam: the classic tennis-ball curve on the unit sphere (a + b = 1)
A, Cc = 1 - B, 2 * np.sqrt((1 - B) * B)
SEAM_HALF = 0.0019 / 0.0335              # 3.8 mm wide rubber seam on a 67 mm ball, as an angle (rad)


def seam_points(n=1440):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    p = np.stack([A * np.cos(t) + B * np.cos(3 * t), Cc * np.sin(2 * t), A * np.sin(t) - B * np.sin(3 * t)], 1)   # y up
    return p / np.linalg.norm(p, axis=1, keepdims=True)


def dirs(W, H):
    u = (np.arange(W) + 0.5) / W; r = (np.arange(H) + 0.5) / H
    phi = u[None, :] * 2 * np.pi; th = r[:, None] * np.pi
    return np.stack([-np.cos(phi) * np.sin(th), np.cos(th) * np.ones_like(phi), np.sin(phi) * np.sin(th)], -1)


def seam_angle(D, P):
    flat = D.reshape(-1, 3); out = np.empty(len(flat), np.float32)
    for i in range(0, len(flat), 65536):
        out[i:i + 65536] = np.arccos(np.clip((flat[i:i + 65536] @ P.T).max(1), -1, 1))
    return out.reshape(D.shape[:2])


def build(W):
    H = W // 2
    D = dirs(W, H); P = seam_points()
    ang = seam_angle(D, P)
    px = np.pi / H                                                         # one pixel, as an angle
    seam = np.clip((SEAM_HALF - ang) / px + 0.5, 0, 1)                   # anti-aliased edge
    # felt: fine fibres (lat-long noise is fine at this scale; the poles are hidden by the nap), soft pile clumps
    fib = spectral(H, W, 0.3, lo=W / 10, hi=W / 2.2, seed=5)
    clump = spectral(H, W, 1.5, lo=2, hi=W / 30, seed=6)
    tone = 0.5 + fib * 0.06 + clump * 0.07
    near = np.clip(1 - (ang - SEAM_HALF) / (3 * SEAM_HALF), 0, 1)          # the felt is pressed flatter next to the seam
    tone = tone - near * 0.05
    height = np.clip(0.62 + fib * 0.08 + clump * 0.05 - seam * 0.45 - near * 0.12, 0, 1)
    return np.dstack([np.clip(tone, 0, 1), seam, blur_wrap(height, 0.6)])


if __name__ == '__main__':
    P = seam_points()
    # the panel centre: the direction farthest from the seam (checked on a coarse grid)
    D = dirs(360, 180); ang = seam_angle(D, P); r, c = np.unravel_index(np.argmax(ang), ang.shape)
    info = {'panel_u': round((c + 0.5) / 360, 4), 'panel_v_row': round((r + 0.5) / 180, 4), 'panel_angle_deg': round(float(np.degrees(ang[r, c])), 1)}
    print('PANEL', json.dumps(info))
    for W, tag in ((1024, ''), (256, '_s')):
        img = build(W)
        name = 'ball_felt' + tag
        write_png(os.path.join(SRC, name + '.png'), img)
        subprocess.run(['cwebp', '-quiet', '-q', '88', os.path.join(SRC, name + '.png'), '-o', os.path.join(RUN, name + '.webp')], check=True)
        print(name, img.shape, os.path.getsize(os.path.join(RUN, name + '.webp')) // 1024, 'KB')
    json.dump(info, open(os.path.join(SRC, 'ball_panel.json'), 'w'))
