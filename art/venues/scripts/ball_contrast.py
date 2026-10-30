#!/usr/bin/env python3
# Ball visibility from the art polish screenshots (art/POLISH.md): for each shot in <dir>/ball.json (the ball's centre, distance and
# the camera's tan(fov/2), written by polish_shots.mjs --ball), the luminance contrast of the ball against what is just outside it.
# The ball reads by its core (lighter or darker than the ground) or by its ring (the 1.5 px outline), so the score is the larger of
# the two WCAG-style ratios: core brightest vs background, background vs ring darkest. 3 or more reads at a glance; under 1.5 is a
# problem. No packages: macOS sips crops a small square round the ball, then a small PNG reader (8-bit RGB or RGBA) reads it.
import json, struct, sys, zlib, math, os, subprocess, tempfile

def png(path):
    d = open(path, 'rb').read(); i = 8; w = h = ct = 0; idat = b''
    while i < len(d):
        n, t = struct.unpack('>I4s', d[i:i + 8]); c = d[i + 8:i + 8 + n]; i += 12 + n
        if t == b'IHDR': w, h, bd, ct = struct.unpack('>IIBB', c[:10])
        elif t == b'IDAT': idat += c
    bpp = 4 if ct == 6 else 3; raw = zlib.decompress(idat); stride = w * bpp; out = bytearray(h * stride); prev = bytearray(stride); p = 0
    for y in range(h):
        f = raw[p]; line = bytearray(raw[p + 1:p + 1 + stride]); p += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0; b = prev[x]; c = prev[x - bpp] if x >= bpp else 0
            if f == 1: line[x] = (line[x] + a) & 255
            elif f == 2: line[x] = (line[x] + b) & 255
            elif f == 3: line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out[y * stride:(y + 1) * stride] = line; prev = line
    return w, h, bpp, out

def lum(px, w, bpp, x, y):
    i = (y * w + x) * bpp; f = lambda v: (v / 255) / 12.92 if v <= 10 else (((v / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2])

def score(path, b, css_w):
    W = int(subprocess.check_output(['sips', '-g', 'pixelWidth', path]).split()[-1]); H = int(subprocess.check_output(['sips', '-g', 'pixelHeight', path]).split()[-1])
    k = W / css_w; S = int(80 * k); ox, oy = max(0, int(b['x'] * k) - S // 2), max(0, int(b['y'] * k) - S // 2)
    tmp = tempfile.mktemp(suffix='.png'); subprocess.run(['sips', '-c', str(S), str(S), '--cropOffset', str(oy), str(ox), path, '--out', tmp], capture_output=True)
    w, h, bpp, px = png(tmp); os.remove(tmp); b = dict(b, x=(b['x'] * k - ox) / k, y=(b['y'] * k - oy) / k); H0 = H
    r = max(2.5, (b.get('R') or 0.052) * 1.8 / b['t'] * (H0 / k) / 2 / b['d']) * k; cx, cy = b['x'] * k, b['y'] * k
    inside = [lum(px, w, bpp, int(cx + dx), int(cy + dy)) for dx in range(-int(r) - 1, int(r) + 2) for dy in range(-int(r) - 1, int(r) + 2)
              if dx * dx + dy * dy <= (r + 1.5 * k) ** 2 and 0 <= cx + dx < w and 0 <= cy + dy < h]
    ring = [lum(px, w, bpp, int(cx + math.cos(a / 16 * math.pi) * (r + 5 * k)), int(cy + math.sin(a / 16 * math.pi) * (r + 5 * k))) for a in range(32)
            if 0 <= cx + math.cos(a / 16 * math.pi) * (r + 5 * k) < w and 0 <= cy + math.sin(a / 16 * math.pi) * (r + 5 * k) < h]
    bg = sorted(ring)[len(ring) // 2]; hi, lo = max(inside), min(inside)
    return {'core': round((hi + 0.05) / (bg + 0.05), 2), 'ring': round((bg + 0.05) / (lo + 0.05), 2), 'score': round(max((hi + 0.05) / (bg + 0.05), (bg + 0.05) / (lo + 0.05)), 2), 'px': round(2 * r / k, 1)}

if __name__ == '__main__':
    d = sys.argv[1]; J = json.load(open(os.path.join(d, 'ball.json'))); out = os.path.join(d, 'ball_score.json'); res = json.load(open(out)) if os.path.exists(out) else {}
    for name, v in sorted(J.items()):
        if not v or 'px' not in v or not os.path.exists(os.path.join(d, name + '.png')): continue   # scored already (the PNG became a JPEG)
        res[name] = score(os.path.join(d, name + '.png'), v['px'], 375 if '-phone' in name else 1280)
        print(name, res[name])
    json.dump(res, open(os.path.join(d, 'ball_score.json'), 'w'), indent=1)
