#!/usr/bin/env python3
"""App icon options for Scout Smash and Scout Sixes (see BRIEF.md). Mockups only: Nelson picks a direction, then the final
set is drawn. Renders art/icons/options/<option>-<game>.png and the comparison sheet art/icons/options.png.
macOS only: Quick Look renders the SVG, sips resizes. Run from the repo root: python3 art/icons/make_options.py
Option C embeds crops of the 3D Scout renders from art/scout/renders (a final C needs dedicated renders).
"""
import base64, os, re, shutil, subprocess, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'art', 'icons', 'options'); os.makedirs(OUT, exist_ok=True)
ORANGE, BROWN, CREAM, FELT, RED, SEAM = '#FF5408', '#0A0805', '#F2EBE8', '#E3F53C', '#C3142C', '#F6EFE2'
COND = "'Barlow Condensed', 'Avenir Next Condensed', 'Helvetica Neue', sans-serif"
S = 1024

src = open(os.path.join(ROOT, 'smash', 'assets', 'ui', 'logo', 'scout-silhouette.svg')).read()
m = re.search(r'<path[^>]*transform="([^"]+)"[^>]*d="([^"]+)"', src); SIL_T, SIL_D = m.group(1), m.group(2)
WORD = {'smash': 'SMASH', 'sixes': 'SIXES'}


def scout(cx, top, h, fill, edge=None, ew=0):
    k = h / 1000; x = cx - 441 * k / 2
    st = f' stroke="{edge}" stroke-width="{ew / k / 1.2054:.2f}" stroke-linejoin="round"' if edge else ''
    return f'<g transform="translate({x:.1f} {top:.1f}) scale({k:.4f})"><path transform="{SIL_T}" d="{SIL_D}" fill="{fill}"{st}/></g>'


def tennis(cx, cy, r, rim=True):
    w = r * 0.14
    seam = lambda sx: (f'<path d="M{cx + sx * r * 0.95:.1f} {cy - r * 0.36:.1f} C{cx + sx * r * 0.36:.1f} {cy - r * 0.18:.1f} {cx + sx * r * 0.36:.1f} {cy + r * 0.18:.1f} {cx + sx * r * 0.95:.1f} {cy + r * 0.36:.1f}" '
                       f'fill="none" stroke="#FAFAF2" stroke-width="{w:.1f}" stroke-linecap="round"/>')
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{FELT}"' + (f' stroke="{BROWN}" stroke-width="{r * 0.08:.1f}"' if rim else '') + '/>' + seam(-1) + seam(1))


def cricket(cx, cy, r, rim=True, angle=-35):
    g = [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{RED}"' + (f' stroke="{BROWN}" stroke-width="{r * 0.08:.1f}"' if rim else '') + '/>',
         f'<g transform="rotate({angle} {cx} {cy})">']
    for dy in (-0.07, 0.07):
        g.append(f'<line x1="{cx - r * 0.97:.1f}" y1="{cy + dy * r:.1f}" x2="{cx + r * 0.97:.1f}" y2="{cy + dy * r:.1f}" stroke="{SEAM}" stroke-width="{r * 0.05:.1f}"/>')
    for i in range(-6, 7):
        x = cx + i * r * 0.14
        g.append(f'<line x1="{x:.1f}" y1="{cy - r * 0.17:.1f}" x2="{x + r * 0.05:.1f}" y2="{cy - r * 0.08:.1f}" stroke="{SEAM}" stroke-width="{r * 0.035:.1f}" stroke-linecap="round"/>')
        g.append(f'<line x1="{x:.1f}" y1="{cy + r * 0.08:.1f}" x2="{x + r * 0.05:.1f}" y2="{cy + r * 0.17:.1f}" stroke="{SEAM}" stroke-width="{r * 0.035:.1f}" stroke-linecap="round"/>')
    return ''.join(g) + '</g>'


def ball(game, cx, cy, r, rim=True):
    return tennis(cx, cy, r, rim) if game == 'smash' else cricket(cx, cy, r, rim)


def word(text, cx, y, size, fill, spacing=2):
    return f'<text x="{cx}" y="{y}" text-anchor="middle" font-family="{COND}" font-weight="800" font-size="{size}" letter-spacing="{spacing}" fill="{fill}">{text}</text>'


# ---- A. the roundel, refined: the old logo, bigger Scout, one word, the sport ball set into the ring ----
def opt_a(game):
    c = S / 2
    ring = ''.join(f'<circle cx="{c}" cy="{c}" r="{r}" fill="none" stroke="{BROWN}" stroke-width="9" stroke-dasharray="26 20" stroke-linecap="round" opacity=".9"/>' for r in (428, 398))
    return (f'<rect width="{S}" height="{S}" fill="{BROWN}"/><circle cx="{c}" cy="{c}" r="470" fill="{ORANGE}"/>{ring}'
            f'<circle cx="{c}" cy="{c - 413}" r="62" fill="{ORANGE}"/>{ball(game, c, c - 413, 50)}'
            f'{scout(c, 205, 520, BROWN)}{word(WORD[game], c, 845, 150, BROWN, 6)}')


# ---- B. the ball badge: Scout set into the sport's own ball ----
def opt_b(game):
    c = S / 2
    return f'<rect width="{S}" height="{S}" fill="{BROWN}"/>{ball(game, c, c, 440, rim=False)}{scout(c, 170, 690, CREAM, BROWN, 16)}'


# ---- C. the character: the 3D Scout, close and in character (mock from existing renders; final needs dedicated renders) ----
def opt_c(game):
    img = os.path.join(os.path.dirname(OUT), '_src', 'hero_crop.png' if game == 'smash' else 'bat_crop.png')
    b64 = base64.b64encode(open(img, 'rb').read()).decode()
    frame = f'<rect x="0" y="0" width="{S}" height="{S}" fill="none" stroke="{ORANGE}" stroke-width="40"/>'
    return f'<rect width="{S}" height="{S}" fill="{CREAM}"/><image width="{S}" height="{S}" href="data:image/png;base64,{b64}"/>{frame}'


# ---- D. the plate: the plate logo cut to a square, Scout on orange over a brown band with the game word ----
def opt_d(game):
    band = 330
    return (f'<rect width="{S}" height="{S}" fill="{ORANGE}"/>{scout(S / 2, 70, 610, CREAM)}'
            f'<rect y="{S - band}" width="{S}" height="{band}" fill="{BROWN}"/>{word(WORD[game], S / 2, S - 92, 230, CREAM, 8)}'
            f'{ball(game, S - 175, S - band - 4, 92)}')


# ---- E. the monogram: one letter with Scout's ears (S for Smash, 6 for Sixes) ----
def opt_e(game):
    ch = 'S' if game == 'smash' else '6'
    ears = (f'<path d="M398 300 C360 170 372 70 420 52 C468 70 470 170 446 300 Z" fill="{ORANGE}"/>'
            f'<path d="M560 300 C556 160 594 72 640 64 C676 92 650 190 606 300 Z" fill="{ORANGE}"/>')
    return (f'<rect width="{S}" height="{S}" fill="{BROWN}"/><g transform="translate({-8 if game == "sixes" else 0} 96)">{ears}</g>'
            f'<text x="{S / 2}" y="{S - 140}" text-anchor="middle" font-family="{COND}" font-weight="800" font-size="760" fill="{ORANGE}">{ch}</text>'
            f'{ball(game, S - 215, S - 215, 78)}')


OPTIONS = [('A', 'Roundel, refined', opt_a), ('B', 'Ball badge', opt_b), ('C', 'Character (3D Scout)', opt_c), ('D', 'Plate', opt_d), ('E', 'Monogram', opt_e)]


def render(svg_text, png, size):
    tmp = tempfile.mkdtemp(); p = os.path.join(tmp, 'i.svg'); open(p, 'w').write(svg_text)
    subprocess.run(['qlmanage', '-t', '-s', '1024', '-o', tmp, p], check=True, capture_output=True)
    subprocess.run(['sips', '-z', str(size), str(size), p + '.png', '--out', png], check=True, capture_output=True)
    shutil.rmtree(tmp)


def svg(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">{body}</svg>'


tiles = {}
for key, name, fn in OPTIONS:
    for game in ('smash', 'sixes'):
        png = os.path.join(OUT, f'{key}-{game}.png'); render(svg(fn(game)), png, 512); tiles[(key, game)] = png
        small = os.path.join(OUT, f'{key}-{game}-60.png'); subprocess.run(['sips', '-z', '60', '60', png, '--out', small], check=True, capture_output=True)
        tiles[(key, game, 60)] = small
    print('option', key, name)

# the comparison sheet (square, as Quick Look renders square): a 3 x 2 grid; each cell has both games at 200 px and,
# below them, both at a real 60 px on a phone home screen
b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
W = H = 1500; CW, CH = 490, 680
cells = []
for i, (key, name, _) in enumerate(OPTIONS):
    cx, cy = 20 + (i % 3) * CW, 110 + (i // 3) * CH
    cells.append(f'<text x="{cx + 10}" y="{cy + 30}" font-family="Helvetica Neue, sans-serif" font-weight="700" font-size="30" fill="{CREAM}">{key}. {name}</text>')
    for j, game in enumerate(('smash', 'sixes')):
        x, y = cx + 10 + j * 230, cy + 55
        cells.append(f'<defs><clipPath id="r{i}{j}"><rect x="{x}" y="{y}" width="210" height="210" rx="46"/></clipPath></defs>'
                     f'<image x="{x}" y="{y}" width="210" height="210" href="data:image/png;base64,{b64(tiles[(key, game)])}" clip-path="url(#r{i}{j})"/>')
    cells.append(f'<rect x="{cx + 10}" y="{cy + 290}" width="440" height="190" rx="24" fill="#2b3a55"/>')
    for j, game in enumerate(('smash', 'sixes')):
        x, y = cx + 110 + j * 180, cy + 330
        cells.append(f'<defs><clipPath id="s{i}{j}"><rect x="{x}" y="{y}" width="60" height="60" rx="13"/></clipPath></defs>'
                     f'<image x="{x}" y="{y}" width="60" height="60" href="data:image/png;base64,{b64(tiles[(key, game, 60)])}" clip-path="url(#s{i}{j})"/>'
                     f'<text x="{x + 30}" y="{y + 90}" text-anchor="middle" font-family="Helvetica Neue, sans-serif" font-size="17" fill="#e8e8ee">Scout {game.title()}</text>')
    cells.append(f'<text x="{cx + 230}" y="{cy + 520}" text-anchor="middle" font-family="Helvetica Neue, sans-serif" font-size="16" fill="#9a928c">real size, 60 px</text>')
sheet = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#14110e"/>'
         f'<text x="30" y="62" font-family="Helvetica Neue, sans-serif" font-weight="700" font-size="40" fill="{CREAM}">App icon options: Scout Smash and Scout Sixes</text>{"".join(cells)}</svg>')
tmp = tempfile.mkdtemp(); p = os.path.join(tmp, 'sheet.svg'); open(p, 'w').write(sheet)
subprocess.run(['qlmanage', '-t', '-s', str(W), '-o', tmp, p], check=True, capture_output=True)
shutil.copy(p + '.png', os.path.join(ROOT, 'art', 'icons', 'options.png')); shutil.rmtree(tmp)
print('sheet: art/icons/options.png')
