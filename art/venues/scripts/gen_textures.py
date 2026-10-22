"""MM Studios venues: texture generator.

Makes every bitmap the venue module loads. All textures are generated from seeded noise, so the build is repeatable
and there are no photo sources to license. Run it with the Python that ships with Blender (it has numpy):

  /Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 art/venues/scripts/gen_textures.py

Output: art/venues/textures/*.png (source, lossless) and smash/assets/venues/*.webp (runtime, via cwebp).

Texture kinds (see STYLE.md section 6):
  detail_<surface>  512 or 1024 px, tiles. R = albedo variation (0.5 is neutral), G = second pattern, B = height.
  wear_<surface>    256 x 512 px, court space (the whole run-off, fence to fence). R = wear, G = marks, B = macro.
  net_cell          32 px alpha tile: one net cell (cord square).
  ivy               512 x 128 px cel-shaded ivy band (two greens and a shade), alpha.
"""
import os, sys, zlib, struct, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(ART))
SRC = os.path.join(ART, 'textures')
RUN = os.path.join(REPO, 'smash', 'assets', 'venues')
os.makedirs(SRC, exist_ok=True); os.makedirs(RUN, exist_ok=True)

# court geometry (matches smash/config.js, metres)
FENCE_X, FENCE_Y = 9.15, 18.3
L, W, WD, SVC = 11.885, 4.115, 5.485, 6.40


def write_png(path, arr):
    """arr: HxW (grey), HxWx3 or HxWx4, float 0..1 or uint8."""
    a = np.asarray(arr)
    if a.dtype != np.uint8: a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    if a.ndim == 2: a = a[:, :, None]
    h, w, c = a.shape
    ctype = {1: 0, 2: 4, 3: 2, 4: 6}[c]
    raw = b''.join(b'\x00' + a[y].tobytes() for y in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, ctype, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def to_webp(name, lossless=False, q=88):
    src, dst = os.path.join(SRC, name + '.png'), os.path.join(RUN, name + '.webp')
    args = ['cwebp', '-quiet', '-mt'] + (['-lossless'] if lossless else ['-q', str(q), '-exact', '-alpha_q', '100']) + [src, '-o', dst]
    subprocess.run(args, check=True)
    return os.path.getsize(dst)


def save(name, arr, lossless=False, q=88):
    write_png(os.path.join(SRC, name + '.png'), arr)
    n = to_webp(name, lossless, q)
    print(f'{name:22s} {np.asarray(arr).shape}  {n / 1024:6.1f} KB webp')


# ---- tileable noise: white noise filtered in the frequency domain wraps at the edges by construction ----
def spectral(n, m, beta, lo=1.0, hi=None, aniso=(1.0, 1.0), seed=0):
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]
    fx = np.fft.fftfreq(m)[None, :] * m * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    amp = np.where(f < lo, 0.0, 1.0 / np.maximum(f, 1e-6) ** beta)
    if hi: amp *= np.exp(-(f / hi) ** 2)
    ph = np.fft.fft2(rng.standard_normal((n, m)))
    out = np.real(np.fft.ifft2(ph * amp))
    out -= out.mean(); out /= (out.std() + 1e-9)
    return out


def blur_wrap(a, sigma):
    n, m = a.shape
    fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.fftfreq(m)[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def norm01(a, lo=None, hi=None):
    lo = a.min() if lo is None else lo; hi = a.max() if hi is None else hi
    return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)


def centred(a, k):
    """map a zero-mean, unit-std field to 0.5 +- k (the shader reads (v - 0.5) * 2 as a signed variation)"""
    return np.clip(0.5 + a * k, 0, 1)


def sparse_dots(n, count, rmin, rmax, seed, soft=0.6):
    """tileable round dots (grit, granules); returns a 0..1 field"""
    rng = np.random.default_rng(seed)
    out = np.zeros((n, n))
    yy, xx = np.mgrid[0:n, 0:n]
    for _ in range(count):
        cx, cy, r = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(rmin, rmax)
        x0, x1, y0, y1 = int(cx - r - 2), int(cx + r + 3), int(cy - r - 2), int(cy + r + 3)
        xs = np.arange(x0, x1); ys = np.arange(y0, y1)
        dx = xs[None, :] - cx; dy = ys[:, None] - cy
        d = np.sqrt(dx * dx + dy * dy) / r
        v = np.clip((1 - d) / soft, 0, 1) * rng.uniform(0.5, 1.0)
        out[np.ix_(ys % n, xs % n)] = np.maximum(out[np.ix_(ys % n, xs % n)], v)
    return out


# ---------------------------------------------------------------- detail tiles
def detail_grass(n, seed=11):
    # blades: fine noise stretched along the court (y), clumps, and thin bright tips
    blades = spectral(n, n, 0.6, lo=n / 16, hi=n / 2.2, aniso=(1.0, 0.28), seed=seed)
    clumps = spectral(n, n, 1.6, lo=2, hi=n / 10, seed=seed + 1)
    tips = sparse_dots(n, int(n * n / 90), 0.6, 1.3, seed + 2, soft=0.9)
    alb = blades * 0.55 + clumps * 0.45 + tips * 0.9
    alb = (alb - alb.mean()) / alb.std()
    g = spectral(n, n, 1.2, lo=1, hi=n / 24, seed=seed + 3)         # patchy colour (yellow vs blue green)
    h = norm01(blur_wrap(blades * 0.6 + clumps, 0.8))
    return np.dstack([centred(alb, 0.16), centred(g, 0.18), h])


def detail_clay(n, seed=21):
    # crushed brick: fine grit, coarse granules (lighter and darker), and dust-filled low spots
    fine = spectral(n, n, 0.3, lo=n / 8, hi=n / 2, seed=seed)
    gran_l = sparse_dots(n, int(n * n / 55), 0.7, 1.9, seed + 1)
    gran_d = sparse_dots(n, int(n * n / 80), 0.6, 1.6, seed + 2)
    low = spectral(n, n, 1.8, lo=2, hi=n / 14, seed=seed + 3)
    alb = fine * 0.45 + gran_l * 1.6 - gran_d * 1.4 + low * 0.35
    alb = (alb - alb.mean()) / alb.std()
    dust = norm01(-low, -1.2, 1.6)                                    # G: where the loose top dressing collects
    h = norm01(blur_wrap(fine * 0.3 + gran_l - gran_d * 0.6, 0.7) - low * 0.2)
    return np.dstack([centred(alb, 0.15), dust, h])


def detail_hard(n, seed=31):
    # acrylic with silica sand: very fine grain, faint squeegee arcs, and soft roller blotches
    grain = spectral(n, n, 0.0, lo=n / 6, hi=n / 1.6, seed=seed)
    sand = sparse_dots(n, int(n * n / 40), 0.5, 1.1, seed + 1, soft=1.0)
    yy, xx = np.mgrid[0:n, 0:n] / n
    arcs = np.sin((xx * 6 + 0.35 * np.sin(yy * 2 * np.pi)) * 2 * np.pi) * 0.5     # wraps: integer frequencies
    blot = spectral(n, n, 2.0, lo=1, hi=n / 20, seed=seed + 2)
    alb = grain * 0.6 + sand * 0.9 + arcs * 0.25 + blot * 0.4
    alb = (alb - alb.mean()) / alb.std()
    h = norm01(blur_wrap(grain * 0.5 + sand, 0.6))
    return np.dstack([centred(alb, 0.10), centred(blot, 0.2), h])


def detail_carpet(n, seed=101):
    # indoor carpet: a dense needle-punch pile (very fine isotropic fibres), tiny loops, and a slow nap (the pile leans in patches)
    fibre = spectral(n, n, -0.2, lo=n / 5, hi=n / 1.5, seed=seed)
    loops = sparse_dots(n, int(n * n / 30), 0.4, 0.9, seed + 1, soft=1.0)
    nap = spectral(n, n, 1.8, lo=1, hi=n / 28, seed=seed + 2)
    alb = fibre * 0.7 + loops * 0.6 + nap * 0.25
    alb = (alb - alb.mean()) / alb.std()
    h = norm01(blur_wrap(fibre * 0.6 + loops, 0.5))
    return np.dstack([centred(alb, 0.09), centred(nap, 0.22), h])


def detail_pitch(n, seed=41):
    # a dry cricket pitch: cracks (cell edges), bare earth, a few dead grass tufts
    rng = np.random.default_rng(seed)
    pts = rng.uniform(0, n, (70, 2))
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    d1 = np.full((n, n), 1e9, np.float32); d2 = np.full((n, n), 1e9, np.float32)
    for px, py in pts:
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                d = np.hypot(xx - px - ox, yy - py - oy)
                m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); d1 = np.where(m, d, d1)
    edge = d2 - d1
    wob = spectral(n, n, 1.4, lo=2, hi=n / 12, seed=seed + 1)
    crack = np.clip(1 - (edge + wob * 1.5) / 2.2, 0, 1) ** 2
    earth = spectral(n, n, 1.0, lo=2, hi=n / 3, seed=seed + 2)
    tufts = sparse_dots(n, int(n * n / 300), 0.8, 2.4, seed + 3)
    alb = earth * 0.6 - crack * 2.2 + tufts * 0.8
    alb = (alb - alb.mean()) / alb.std()
    return np.dstack([centred(alb, 0.16), tufts, norm01(-crack + earth * 0.2)])


# ---------------------------------------------------------------- court-space wear maps
def court_grid(w=256, h=512):
    xs = (np.arange(w) + 0.5) / w * 2 * FENCE_X - FENCE_X
    ys = (np.arange(h) + 0.5) / h * 2 * FENCE_Y - FENCE_Y
    return np.meshgrid(xs, ys)


def blob(X, Y, cx, cy, rx, ry, p=2.0):
    return np.exp(-((np.abs(X - cx) / rx) ** p + (np.abs(Y - cy) / ry) ** p))


def wear_grass(seed=51):
    X, Y = court_grid(); rng = np.random.default_rng(seed)
    n1 = spectral(512, 256, 1.1, lo=2, hi=60, seed=seed)
    n2 = spectral(512, 256, 0.5, lo=8, hi=128, seed=seed + 1)
    w = np.zeros_like(X)
    for s in (-1, 1):
        w += 0.95 * blob(X, Y, 0, s * (L + 0.7), 2.6, 1.4, 2.2)     # the baseline: worn in the middle, behind and on the line
        w += 0.55 * blob(X, Y, 0, s * (L - 0.2), 1.4, 0.9)
        for sx in (-1, 1): w += 0.35 * blob(X, Y, sx * 1.6, s * (L + 0.6), 1.2, 1.0)
        w += 0.22 * blob(X, Y, 0, s * (SVC - 0.8), 1.2, 1.0)        # serve-and-volley path to the T
    w = np.clip(w + n1 * 0.16 * (w > 0.08) + n2 * 0.08, 0, None)
    wear = np.clip((w - 0.30) * 1.4, 0, 1) ** 0.9                       # 0 = lush, 0.5 = thin, 1 = bare earth
    marks = norm01(spectral(512, 256, 1.4, lo=2, hi=40, seed=seed + 3))  # G: a slow tone drift for the mown stripes
    macro = centred(spectral(512, 256, 1.6, lo=1, hi=24, seed=seed + 2), 0.18)
    return np.dstack([wear, marks, macro])


def wear_clay(seed=61):
    X, Y = court_grid(); rng = np.random.default_rng(seed)
    n1 = spectral(512, 256, 1.2, lo=2, hi=70, seed=seed)
    w = np.zeros_like(X)
    for s in (-1, 1):
        w += 1.0 * blob(X, Y, 0, s * (L + 1.8), 4.2, 2.4, 2.0)      # players stand deep on clay
        w += 0.35 * blob(X, Y, 0, s * (L - 0.5), 3.0, 1.2)
    w = np.clip(w + n1 * 0.18, 0, 1)
    # G: drag-mat sweep arcs (the court is brushed in loops before play) and slide streaks
    warp = spectral(512, 256, 1.8, lo=1, hi=16, seed=seed + 4)
    sweep = np.zeros_like(X)
    for k in range(7):                                                      # overlapping drag loops from a few turning points
        cx, cy = rng.uniform(-5, 5), rng.uniform(-14, 14)
        rad = np.hypot((X - cx) * rng.uniform(0.8, 1.3), Y - cy) + warp * 0.9
        sweep = np.maximum(sweep, (0.5 + 0.5 * np.sin(rad * 3.1)) * np.exp(-(rad / 11) ** 2))
    streak = np.zeros_like(X)
    for _ in range(46):
        s = rng.choice([-1, 1]); cx = rng.normal(0, 3.0); cy = s * (L + rng.uniform(-1.5, 3.5)); a = rng.uniform(-0.5, 0.5) + (0 if rng.random() < 0.7 else np.pi / 2)
        dx, dy = X - cx, Y - cy; u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a)
        streak = np.maximum(streak, np.exp(-(u / rng.uniform(0.6, 1.4)) ** 2 - (v / 0.12) ** 2) * rng.uniform(0.4, 1.0))
    marks = np.clip(sweep * 0.35 * (1 - w) + streak, 0, 1)
    macro = centred(spectral(512, 256, 1.6, lo=1, hi=24, seed=seed + 2), 0.16)
    return np.dstack([w, marks, macro])


def wear_hard(seed=71):
    X, Y = court_grid(); rng = np.random.default_rng(seed)
    n1 = spectral(512, 256, 1.3, lo=2, hi=60, seed=seed)
    w = np.zeros_like(X)
    for s in (-1, 1):
        w += 0.8 * blob(X, Y, 0, s * (L + 1.0), 3.6, 1.8)
        for sx in (-1, 1): w += 0.35 * blob(X, Y, sx * 4.4, s * (L - 0.5), 1.0, 2.2)
    w = np.clip(w + n1 * 0.15, 0, 1)                                       # R: paint polished by shoes (less grain, more sheen)
    scuff = np.zeros_like(X)                                               # G: rubber scuffs from hard stops
    for _ in range(140):
        s = rng.choice([-1, 1]); cx = rng.normal(0, 3.2); cy = s * (L + rng.normal(0.8, 1.3))
        if rng.random() < 0.25: cx = rng.choice([-1, 1]) * rng.uniform(3.6, 5.2); cy = s * rng.uniform(L - 4, L + 1)
        a = rng.uniform(0, np.pi); dx, dy = X - cx, Y - cy
        u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a)
        scuff = np.maximum(scuff, np.exp(-(u / rng.uniform(0.15, 0.55)) ** 2 - (v / rng.uniform(0.03, 0.07)) ** 2) * rng.uniform(0.3, 0.9))
    macro = centred(spectral(512, 256, 1.6, lo=1, hi=24, seed=seed + 2), 0.12)
    return np.dstack([w, scuff, macro])


def wear_carpet(seed=111):
    X, Y = court_grid(); rng = np.random.default_rng(seed)
    n1 = spectral(512, 256, 1.3, lo=2, hi=60, seed=seed)
    w = np.zeros_like(X)
    for s in (-1, 1):                                                      # R: pile flattened behind the baselines and at the T
        w += 0.75 * blob(X, Y, 0, s * (L + 0.9), 3.4, 1.6)
        w += 0.25 * blob(X, Y, 0, s * (SVC - 0.6), 1.2, 0.9)
    w = np.clip(w + n1 * 0.14, 0, 1)
    scuff = np.zeros_like(X)                                               # G: light burn marks from sliding shoes (fewer than on hard)
    for _ in range(50):
        s = rng.choice([-1, 1]); cx = rng.normal(0, 3.0); cy = s * (L + rng.normal(0.8, 1.2))
        a = rng.uniform(0, np.pi); dx, dy = X - cx, Y - cy
        u = dx * np.cos(a) + dy * np.sin(a); v = -dx * np.sin(a) + dy * np.cos(a)
        scuff = np.maximum(scuff, np.exp(-(u / rng.uniform(0.2, 0.6)) ** 2 - (v / rng.uniform(0.04, 0.08)) ** 2) * rng.uniform(0.2, 0.6))
    macro = centred(spectral(512, 256, 1.6, lo=1, hi=24, seed=seed + 2), 0.10)
    return np.dstack([w, scuff, macro])


def wear_pitch(seed=91):
    """cricket strip, pitch space: x across (-2..2 m), y along (-12..12 m), 128 x 768 px (3 cm per px).
    R = wear (footmarks, the rough, guard marks, the length area), G = live grass left on the strip, B = crack emphasis."""
    w_, h_ = 128, 768
    xs = (np.arange(w_) + 0.5) / w_ * 4 - 2; ys = (np.arange(h_) + 0.5) / h_ * 24 - 12
    X, Y = np.meshgrid(xs, ys); rng = np.random.default_rng(seed)
    n1 = spectral(h_, w_, 1.1, lo=2, hi=60, seed=seed)
    S = 10.06; P = S - 1.22                                                    # stumps and popping crease
    w = np.zeros_like(X)
    for s in (-1, 1):
        for _ in range(60):                                                    # bowlers' front-foot landings around the popping crease
            cx = rng.normal(0.35 * rng.choice([-1, 1]), 0.18); cy = s * (P + rng.normal(0.25, 0.35))
            w += 0.22 * np.exp(-((X - cx) / 0.16) ** 2 - ((Y - cy) / 0.22) ** 2)
        for _ in range(45):                                                    # the rough: follow-through outside off stump
            cx = rng.uniform(0.35, 1.05); cy = s * (P - rng.uniform(0.8, 2.8))
            w += 0.16 * np.exp(-((X - cx) / 0.13) ** 2 - ((Y - cy) / 0.18) ** 2)
        w += 0.55 * np.exp(-((X - 0.0) / 0.05) ** 2 - ((Y - s * P) / 0.05) ** 2)  # the batter's guard mark
        w += 0.25 * blob(X, Y, 0.05, s * (S - 6.0), 0.35, 1.8)                  # the length area, polished by the ball
    wear = np.clip(w + n1 * 0.06, 0, 1)
    grass = norm01(spectral(h_, w_, 1.0, lo=1, hi=30, aniso=(1.0, 0.15), seed=seed + 1)) * np.clip(1 - wear * 1.5, 0, 1)
    crack = norm01(spectral(h_, w_, 1.4, lo=1, hi=20, seed=seed + 2))
    return np.dstack([wear, grass, crack])


# ---------------------------------------------------------------- small sprites
def net_cell(n=32):
    a = np.zeros((n, n)); t = 3.2
    c = np.arange(n) + 0.5
    d = np.minimum(np.abs(c - 0.5), np.abs(c - n + 0.5))
    line = np.clip((t / 2 + 0.6 - np.minimum(d, n - d)) / 1.2, 0, 1)
    a = np.maximum(line[None, :], line[:, None])
    return np.dstack([np.full((n, n), 0.92), np.full((n, n), 0.92), np.full((n, n), 0.90), a])


def ivy(w=512, h=128, seed=81):
    # cel ivy: leaves in two greens and a shade, hard edges, ragged top edge; alpha 0 where the wall shows
    rng = np.random.default_rng(seed)
    img = np.zeros((h, w, 4))
    yy, xx = np.mgrid[0:h, 0:w]
    top = h * 0.12 + spectral(1, w, 1.2, lo=1, hi=40, seed=seed)[0] * h * 0.06
    cols = [np.array([0.10, 0.24, 0.12]), np.array([0.16, 0.34, 0.15]), np.array([0.22, 0.42, 0.18])]
    for i in range(int(w * h / 30)):
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        if cy < top[int(cx) % w]: continue
        r = rng.uniform(3, 7); k = rng.choice(3, p=[0.35, 0.4, 0.25])
        x0, x1, y0, y1 = int(cx - r), int(cx + r + 1), int(cy - r), int(cy + r + 1)
        xs = np.arange(x0, x1); ys = np.clip(np.arange(y0, y1), 0, h - 1)
        dx = xs[None, :] - cx; dy = ys[:, None] - cy
        m = (np.abs(dx) / r) ** 1.4 + (np.abs(dy) / (r * 0.8)) ** 1.4 < 1
        sub = img[np.ix_(ys, xs % w)]; sub[m, :3] = cols[k]; sub[m, 3] = 1; img[np.ix_(ys, xs % w)] = sub
    return img


def mark_sprite(n=64):
    # a clay ball mark: an oval where the dust is pushed out, with a darker compacted rim (premultiplied look)
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    d = np.sqrt(xx ** 2 + yy ** 2)
    rim = np.exp(-((d - 0.78) / 0.12) ** 2)
    inner = np.clip(1 - d / 0.8, 0, 1) ** 0.6
    a = np.clip(rim * 0.9 + inner * 0.45, 0, 1) * (d < 1)
    lum = 0.25 + 0.35 * inner                                   # the shader tints it with the court colour
    return np.dstack([lum, lum, lum, a])


def foot_sprite(w=32, h=64):
    # a stylised tennis-shoe print with a herringbone tread
    yy, xx = (np.mgrid[0:h, 0:w] + 0.5)
    u = xx / w * 2 - 1; v = yy / h * 2 - 1
    sole = ((u / (0.62 + 0.18 * (v < 0))) ** 2 + (v / 0.95) ** 2) < 1
    heel_gap = (np.abs(v - 0.25) < 0.06)
    tread = (np.sin((u * 3 + np.abs(v) * 0 + v * 14) * np.pi) > -0.1) * 0.6 + 0.4
    a = sole * (~heel_gap) * tread
    a = blur_wrap(a.astype(float), 0.6)
    return np.dstack([np.full((h, w), 0.3)] * 3 + [np.clip(a, 0, 1)])


if __name__ == '__main__':
    hi = '--hi' in sys.argv
    if '--carpet' in sys.argv:                                              # only the Stockholm carpet (added 2026-10-22)
        for tier, n in (('', 512), ('_hi', 1024)): save('detail_carpet' + tier, detail_carpet(n), q=86)
        save('wear_carpet', wear_carpet(), q=90); sys.exit(0)
    for tier, n in (('', 512), ('_hi', 1024)):
        save('detail_grass' + tier, detail_grass(n), q=86)
        save('detail_clay' + tier, detail_clay(n), q=86)
        save('detail_hard' + tier, detail_hard(n), q=86)
        save('detail_pitch' + tier, detail_pitch(n), q=86)
    save('wear_grass', wear_grass(), q=90)
    save('wear_clay', wear_clay(), q=90)
    save('wear_hard', wear_hard(), q=90)
    save('wear_pitch', wear_pitch(), q=90)
    save('net_cell', net_cell(), lossless=True)
    save('ivy', ivy(), lossless=True)
    save('mark_clay', mark_sprite(), lossless=True)
    save('foot', foot_sprite(), lossless=True)
