"""MM Studios venues: photo skies from CC0 HDRIs (Poly Haven, see art/venues/sky_src/SOURCES.md).

Each .hdr is tone-mapped once, offline, into a small sRGB image of the upper hemisphere (elevation 0 to 90 degrees,
equirectangular): 4096 x 1024 for desktop and 2048 x 512 for phones. The script also finds the sun (or the brightest
area) and prints its azimuth and elevation in the three.js frame, for the venue config.

  /Applications/Blender.app/Contents/MacOS/Blender -b --python art/venues/scripts/convert_skies.py
"""
import os, sys, json, subprocess
import numpy as np
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from gen_textures import write_png  # noqa: E402

SRC = os.path.join(ART, 'sky_src')
TEX = os.path.join(ART, 'textures')
RUN = os.path.join(os.path.dirname(os.path.dirname(ART)), 'smash', 'assets', 'venues')

# name -> (hdri, target middle grey after exposure, contrast squeeze, saturation, white-balance tint)
SKIES = {
    'sw19': ('kloofendal_overcast_puresky', 0.24, 0.92, 0.85, (1.0, 1.0, 1.02)),
    'paris': ('qwantani_dusk_2_puresky', 0.20, 1.05, 1.20, (1.12, 0.98, 0.84)),
    'melbourne_night': ('kloppenheim_07_puresky', 0.045, 1.05, 0.95, (0.82, 0.92, 1.18)),
    'melbourne_day': ('kloofendal_43d_clear_puresky', 0.30, 0.95, 1.0, (1.0, 1.0, 1.0)),
}


def aces(x):
    a, b, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    return np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1)


def srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.clip(x, 0, 1), 1 / 2.4) - 0.055)


def box_down(a, f):
    h, w, c = a.shape
    return a[:h - h % f, :w - w % f].reshape(h // f, f, w // f, f, c).mean(axis=(1, 3))


def load_hdr(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    a = px.reshape(h, w, 4)[::-1, :, :3]                       # Blender rows run bottom to top; flip to top first
    bpy.data.images.remove(img)
    return a


out = {}
for name, (hdri, grey, squeeze, sat, tint) in SKIES.items():
    a = load_hdr(os.path.join(SRC, hdri + '_4k.hdr'))
    H, W, _ = a.shape
    up = a[: H // 2]                                            # the upper hemisphere: row 0 = zenith, last row = horizon
    lum = up @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    # the sun: the brightest spot after a light blur (works for a clear sun and finds the bright patch under overcast)
    small = box_down(lum[..., None], 16)[..., 0]
    r, c = np.unravel_index(np.argmax(small), small.shape)
    v = 1 - (r + 0.5) / small.shape[0]                          # 0 at the horizon, 1 at the zenith
    u = (c + 0.5) / small.shape[1]
    el = v * np.pi / 2
    az = (u - 0.5) * 2 * np.pi                                  # three.js equirect: u = atan(dir.z, dir.x) / 2pi + 0.5
    # exposure: the median of the sky away from the sun lands on the target grey
    med = np.median(lum[lum < np.percentile(lum, 97)])
    x = up * (grey / max(med, 1e-6)) * np.array(tint, dtype=np.float32)
    m = x.mean(axis=(0, 1), keepdims=True)
    x = m + (x - m) * squeeze                                   # a little less contrast: the sky never competes with the ball
    g = (x @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[..., None]
    x = g + (x - g) * sat
    ldr = srgb(aces(np.maximum(x, 0)))
    hor = ldr[-int(H * 0.04):].reshape(-1, 3).mean(axis=0)     # the colour just above the horizon, for fog and air
    zen = ldr[: int(H * 0.06)].reshape(-1, 3).mean(axis=0)
    for tag, f in (('4k', 1), ('2k', 2)):
        img = box_down(ldr, f) if f > 1 else ldr
        base = f'sky_{name}_{tag}'
        write_png(os.path.join(TEX, base + '.png'), img)
        subprocess.run(['cwebp', '-quiet', '-mt', '-q', '82', os.path.join(TEX, base + '.png'), '-o', os.path.join(RUN, base + '.webp')], check=True)
        os.remove(os.path.join(TEX, base + '.png'))             # the .hdr is the source; the png is only a step to webp
    rec = {'hdri': hdri, 'az': round(float(az), 3), 'el': round(float(el), 3), 'horizon': '#%02x%02x%02x' % tuple(int(c * 255) for c in hor),
           'zenith': '#%02x%02x%02x' % tuple(int(c * 255) for c in zen), 'kb_4k': os.path.getsize(os.path.join(RUN, f'sky_{name}_4k.webp')) // 1024,
           'kb_2k': os.path.getsize(os.path.join(RUN, f'sky_{name}_2k.webp')) // 1024}
    out[name] = rec
    print('SKY', name, json.dumps(rec))
json.dump(out, open(os.path.join(ART, 'sky_src', 'skies.json'), 'w'), indent=1)
