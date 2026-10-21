#!/usr/bin/env python3
"""MM Studios app icons for Scout Smash and Scout Sixes: one family, no text, readable at 60 px.

Both: a full-bleed orange ground, a large cream Scout and a dark ball outline. The sport shows in the ball at Scout's paw
(a felt tennis ball for Smash, a red seamed cricket ball for Sixes) and in a faint cue behind Scout (court lines, or a
pitch strip with stumps). The maskable versions keep everything inside the central 80% circle (Android safe zone).

Run from the repo root: python3 art/icons/make_icons.py
Writes art/icons/<game>/*.svg and *.png (macOS: Quick Look renders the SVG, sips resizes), and copies the Smash set
into smash/assets/icons/. The Sixes set is for the Sixes session to copy into sixes/.
"""
import os, re, subprocess, shutil, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'art', 'icons')
ORANGE, BROWN, CREAM = '#FF5408', '#0A0805', '#F2EBE8'
FELT, FELT_SEAM, RED, RED_SEAM = '#E3F53C', '#F7F6EE', '#C3142C', '#F6EFE2'

src = open(os.path.join(ROOT, 'smash', 'assets', 'ui', 'logo', 'scout-silhouette.svg')).read()
m = re.search(r'<path[^>]*transform="([^"]+)"[^>]*d="([^"]+)"', src)
SIL_T, SIL_D = m.group(1), m.group(2)          # the silhouette lives in a 441 x 1000 box


def scout(x, y, h):
    """Scout's silhouette, h px tall, top-left at (x, y), cream with a thin dark edge so it holds on any ground."""
    k = h / 1000
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({k:.4f})">'
            f'<path transform="{SIL_T}" d="{SIL_D}" fill="{CREAM}" stroke="{BROWN}" stroke-width="{10 / 1.2054:.2f}" stroke-linejoin="round"/></g>')


def tennis_ball(cx, cy, r):
    """A felt ball: two white seams curving in from opposite sides, a dark rim."""
    w = r * 0.13
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{FELT}" stroke="{BROWN}" stroke-width="{r * 0.09:.1f}"/>'
            f'<path d="M{cx - r * 0.93:.1f} {cy - r * 0.38:.1f} C{cx - r * 0.35:.1f} {cy - r * 0.2:.1f} {cx - r * 0.35:.1f} {cy + r * 0.2:.1f} {cx - r * 0.93:.1f} {cy + r * 0.38:.1f}" '
            f'fill="none" stroke="{FELT_SEAM}" stroke-width="{w:.1f}" stroke-linecap="round"/>'
            f'<path d="M{cx + r * 0.93:.1f} {cy - r * 0.38:.1f} C{cx + r * 0.35:.1f} {cy - r * 0.2:.1f} {cx + r * 0.35:.1f} {cy + r * 0.2:.1f} {cx + r * 0.93:.1f} {cy + r * 0.38:.1f}" '
            f'fill="none" stroke="{FELT_SEAM}" stroke-width="{w:.1f}" stroke-linecap="round"/>')


def cricket_ball(cx, cy, r):
    """A red ball with a raised seam across it (two lines of stitches), a dark rim and a highlight."""
    out = [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{RED}" stroke="{BROWN}" stroke-width="{r * 0.09:.1f}"/>',
           f'<ellipse cx="{cx - r * 0.32:.1f}" cy="{cy - r * 0.36:.1f}" rx="{r * 0.22:.1f}" ry="{r * 0.12:.1f}" fill="#ffffff" opacity="0.28" transform="rotate(-35 {cx - r * 0.32:.1f} {cy - r * 0.36:.1f})"/>']
    a = -38  # the seam runs corner to corner
    g = [f'<g transform="rotate({a} {cx} {cy})">',
         f'<line x1="{cx - r * 0.95:.1f}" y1="{cy - r * 0.07:.1f}" x2="{cx + r * 0.95:.1f}" y2="{cy - r * 0.07:.1f}" stroke="{RED_SEAM}" stroke-width="{r * 0.05:.1f}"/>',
         f'<line x1="{cx - r * 0.95:.1f}" y1="{cy + r * 0.07:.1f}" x2="{cx + r * 0.95:.1f}" y2="{cy + r * 0.07:.1f}" stroke="{RED_SEAM}" stroke-width="{r * 0.05:.1f}"/>']
    for i in range(-6, 7):
        x = cx + i * r * 0.14
        g.append(f'<line x1="{x:.1f}" y1="{cy - r * 0.16:.1f}" x2="{x + r * 0.05:.1f}" y2="{cy - r * 0.07:.1f}" stroke="{RED_SEAM}" stroke-width="{r * 0.035:.1f}" stroke-linecap="round"/>')
        g.append(f'<line x1="{x:.1f}" y1="{cy + r * 0.07:.1f}" x2="{x + r * 0.05:.1f}" y2="{cy + r * 0.16:.1f}" stroke="{RED_SEAM}" stroke-width="{r * 0.035:.1f}" stroke-linecap="round"/>')
    g.append('</g>')
    return ''.join(out + g)


def court_cue(S):
    """Faint court lines seen from behind the baseline: baseline, sidelines up to the service line, the service line,
    the centre mark and the centre service line running away toward the net (Smash)."""
    o = 'stroke="#ffffff" stroke-opacity="0.24" fill="none" stroke-linecap="round" stroke-linejoin="round"'
    w = S * 0.012
    y0, y1, yn = S * 0.88, S * 0.60, S * 0.47                        # near baseline, service line, toward the net
    return (f'<g {o} stroke-width="{w:.1f}">'
            f'<path d="M{S * 0.04:.1f} {y0:.1f} L{S * 0.96:.1f} {y0:.1f}"/>'
            f'<path d="M{S * 0.04:.1f} {y0:.1f} L{S * 0.20:.1f} {y1:.1f} L{S * 0.80:.1f} {y1:.1f} L{S * 0.96:.1f} {y0:.1f}"/>'
            f'<path d="M{S * 0.5:.1f} {y1:.1f} L{S * 0.5:.1f} {yn:.1f}"/><path d="M{S * 0.5:.1f} {y0:.1f} L{S * 0.5:.1f} {y0 - S * 0.03:.1f}"/></g>')


def pitch_cue(S):
    """A faint pitch strip running away to three stumps, right of Scout and above the ball (Sixes)."""
    x0, x1, yt = S * 0.66, S * 0.70, S * 0.44                         # strip centre at the bottom and at the stumps
    strip = (f'<path d="M{x0 - S * 0.17:.1f} {S * 1.02:.1f} L{x0 + S * 0.17:.1f} {S * 1.02:.1f} L{x1 + S * 0.07:.1f} {yt:.1f} L{x1 - S * 0.07:.1f} {yt:.1f} Z" fill="#ffffff" fill-opacity="0.16"/>'
             f'<path d="M{x1 - S * 0.09:.1f} {yt + S * 0.05:.1f} L{x1 + S * 0.09:.1f} {yt + S * 0.05:.1f}" stroke="#ffffff" stroke-opacity="0.28" stroke-width="{S * 0.009:.1f}"/>')
    sw, gap, sh = S * 0.016, S * 0.03, S * 0.17
    stumps = ''.join(f'<rect x="{x1 - gap - sw / 2 + i * gap:.1f}" y="{yt - sh + S * 0.02:.1f}" width="{sw:.1f}" height="{sh:.1f}" rx="{S * 0.005:.1f}" fill="#ffffff" fill-opacity="0.42"/>' for i in range(3))
    bails = f'<rect x="{x1 - gap - sw:.1f}" y="{yt - sh + S * 0.008:.1f}" width="{2 * gap + 2 * sw:.1f}" height="{S * 0.01:.1f}" rx="{S * 0.004:.1f}" fill="#ffffff" fill-opacity="0.42"/>'
    return strip + stumps + bails


def icon(game, maskable=False, S=1024):
    k = 0.80 if maskable else 1.0                                   # maskable: shrink into the safe circle
    cx, cy = S / 2, S / 2
    h = S * 0.78 * k                                                # Scout's height
    sx, sy = cx - h * 0.441 / 2 - S * 0.07 * k, cy - h / 2 + S * 0.03 * k
    br = S * 0.155 * k                                              # the ball's radius, at Scout's right paw
    bx, by = cx + S * 0.20 * k, cy + S * 0.10 * k
    cue = court_cue(S) if game == 'smash' else pitch_cue(S)
    ball = tennis_ball(bx, by, br) if game == 'smash' else cricket_ball(bx, by, br)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
            f'<rect width="{S}" height="{S}" fill="{ORANGE}"/>{cue}{scout(sx, sy, h)}{ball}</svg>')


def render(svg_path, png_path, size):
    tmp = tempfile.mkdtemp()
    subprocess.run(['qlmanage', '-t', '-s', '1024', '-o', tmp, svg_path], check=True, capture_output=True)
    big = os.path.join(tmp, os.path.basename(svg_path) + '.png')
    subprocess.run(['sips', '-z', str(size), str(size), big, '--out', png_path], check=True, capture_output=True)
    shutil.rmtree(tmp)


for game in ('smash', 'sixes'):
    d = os.path.join(OUT, game); os.makedirs(d, exist_ok=True)
    for name, mask in (('icon', False), ('icon-maskable', True)):
        p = os.path.join(d, name + '.svg'); open(p, 'w').write(icon(game, mask))
    render(os.path.join(d, 'icon.svg'), os.path.join(d, 'icon-512.png'), 512)
    render(os.path.join(d, 'icon.svg'), os.path.join(d, 'icon-192.png'), 192)
    render(os.path.join(d, 'icon.svg'), os.path.join(d, 'apple-touch-icon.png'), 180)
    render(os.path.join(d, 'icon.svg'), os.path.join(d, 'favicon-32.png'), 32)
    render(os.path.join(d, 'icon-maskable.svg'), os.path.join(d, 'icon-512-maskable.png'), 512)
    print('wrote', d)

dst = os.path.join(ROOT, 'smash', 'assets', 'icons'); os.makedirs(dst, exist_ok=True)
for f in ('icon-512.png', 'icon-192.png', 'apple-touch-icon.png', 'favicon-32.png', 'icon-512-maskable.png'):
    shutil.copy(os.path.join(OUT, 'smash', f), os.path.join(dst, f))
print('copied the Smash set to', dst)
