#!/usr/bin/env python3
"""The MM Studios app icons, option D ("Plate", chosen by Nelson 2026-10-21): cream Scout on orange over an Easter Brown
band with the game's word. Smash: Scout holds a tennis racquet. Sixes: Scout holds a bat, with the stumps beside him.
Everything is a cream silhouette, like Scout.

Run from the repo root: python3 art/icons/make_icons.py   (macOS: Quick Look renders the SVG, sips resizes)
Writes art/icons/<game>/: icon.svg, icon-maskable.svg, icon-512.png, icon-192.png, apple-touch-icon.png (180),
icon-512-maskable.png and favicon-32.png (the orange part only, no word). Copies the Smash set to smash/assets/icons/.
The Sixes session copies art/icons/sixes/ into sixes/.
The share images and the iPhone launch screens come from make_share.py, which uses the drawing here.
"""
import os, re, shutil, subprocess, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ORANGE, BROWN, CREAM = '#FF5408', '#0A0805', '#F2EBE8'
COND = "'Barlow Condensed', 'Avenir Next Condensed', 'Helvetica Neue', sans-serif"
S, BAND = 1024, 330                       # the canvas and the height of the word band
GROUND = S - BAND                         # where the orange meets the band: Scout and the stumps stand on it
WORD = {'smash': 'SMASH', 'sixes': 'SIXES'}

src = open(os.path.join(ROOT, 'smash', 'assets', 'ui', 'logo', 'scout-silhouette.svg')).read()
m = re.search(r'<path[^>]*transform="([^"]+)"[^>]*d="([^"]+)"', src); SIL_T, SIL_D = m.group(1), m.group(2)
SCOUT_TOP, SCOUT_H = 70, 610              # Scout's feet sit on the ground line; the paws are at about (390, 480) and (644, 480)


def scout():
    k = SCOUT_H / 1000; x = S / 2 - 441 * k / 2
    return f'<g transform="translate({x:.1f} {SCOUT_TOP}) scale({k:.4f})"><path transform="{SIL_T}" d="{SIL_D}" fill="{CREAM}"/></g>'


def racquet():
    """A tennis racquet in Scout's right paw: the grip in the paw, the head up beside his shoulder and ear."""
    hx, hy, rx, ry, a = 772, 222, 80, 110, 28                       # the head: centre, radii, tilt
    strings = ''.join(f'<line x1="{hx + dx}" y1="{hy - 130}" x2="{hx + dx}" y2="{hy + 130}"/>' for dx in range(-60, 61, 24)) + \
              ''.join(f'<line x1="{hx - 100}" y1="{hy + dy}" x2="{hx + 100}" y2="{hy + dy}"/>' for dy in range(-84, 85, 24))
    return (f'<defs><clipPath id="bed"><ellipse cx="{hx}" cy="{hy}" rx="{rx - 8}" ry="{ry - 8}" transform="rotate({a} {hx} {hy})"/></clipPath></defs>'
            f'<g clip-path="url(#bed)" stroke="{CREAM}" stroke-width="5" opacity="0.55"><g transform="rotate({a} {hx} {hy})">{strings}</g></g>'
            f'<ellipse cx="{hx}" cy="{hy}" rx="{rx}" ry="{ry}" transform="rotate({a} {hx} {hy})" fill="none" stroke="{CREAM}" stroke-width="22"/>'
            f'<path d="M648 470 L712 334" stroke="{CREAM}" stroke-width="26" stroke-linecap="round"/>'            # the grip and shaft
            f'<path d="M712 334 L716 322 M712 334 L700 330" stroke="{CREAM}" stroke-width="18" stroke-linecap="round"/>'
            f'<path d="M712 336 Q 694 300 712 318 M712 336 Q 742 316 728 322" stroke="{CREAM}" stroke-width="16" fill="none" stroke-linecap="round"/>'  # the open throat
            f'<circle cx="652" cy="470" r="28" fill="{CREAM}"/>')                                                        # the paw round the grip


def bat_and_stumps():
    """A cricket bat in Scout's right paw, its toe grounded beside his feet, and the three stumps with bails on his left."""
    bat = (f'<g transform="translate(650 462) rotate(-13)">'
           f'<rect x="-10" y="0" width="20" height="78" rx="9" fill="{CREAM}"/>'                                     # the handle
           f'<path d="M-30 74 L30 74 L30 222 Q30 236 16 238 L-16 238 Q-30 236 -30 222 Z" fill="{CREAM}"/>'           # the blade
           f'</g><circle cx="652" cy="470" r="28" fill="{CREAM}"/>')                                                  # the paw on the handle
    top, xs, w = 462, (262, 296, 330), 20
    stumps = ''.join(f'<rect x="{x - w / 2}" y="{top}" width="{w}" height="{GROUND - top}" rx="6" fill="{CREAM}"/>' for x in xs)
    bails = f'<rect x="{xs[0] - 14}" y="{top - 14}" width="{xs[2] - xs[0] + 28}" height="12" rx="6" fill="{CREAM}"/>'
    return bat + stumps + bails


def art(game):
    prop = racquet() if game == 'smash' else bat_and_stumps()
    return (f'{scout()}{prop}'
            f'<text x="{S / 2}" y="{S - 92}" text-anchor="middle" font-family="{COND}" font-weight="800" font-size="230" letter-spacing="8" fill="{CREAM}">{WORD[game]}</text>')


def icon(game, maskable=False):
    """The plate. The maskable version keeps the full-bleed ground and scales the art into Android's safe circle."""
    k = 0.70 if maskable else 1.0
    t = f'translate({S / 2 * (1 - k):.1f} {S / 2 * (1 - k) - (40 if maskable else 0):.1f}) scale({k})'
    split = GROUND * k + S / 2 * (1 - k) - (40 if maskable else 0)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">'
            f'<rect width="{S}" height="{S}" fill="{ORANGE}"/><rect y="{split:.1f}" width="{S}" height="{S - split:.1f}" fill="{BROWN}"/>'
            f'<g transform="{t}">{art(game)}</g></svg>')


def favicon(game):
    """32 px: the orange part only, Scout and the prop, cropped square (no word, which cannot be read at that size)."""
    prop = racquet() if game == 'smash' else bat_and_stumps()
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="190 40 700 700" width="1024" height="1024">'
            f'<rect x="0" y="0" width="{S}" height="{S}" fill="{ORANGE}"/>{scout()}{prop}</svg>')


def render(svg_text, png, size):
    tmp = tempfile.mkdtemp(); p = os.path.join(tmp, 'i.svg'); open(p, 'w').write(svg_text)
    subprocess.run(['qlmanage', '-t', '-s', '1024', '-o', tmp, p], check=True, capture_output=True)
    subprocess.run(['sips', '-z', str(size), str(size), p + '.png', '--out', png], check=True, capture_output=True)
    shutil.rmtree(tmp)


if __name__ == '__main__':                 # make_share.py imports the drawing above
    for game in ('smash', 'sixes'):
        d = os.path.join(ROOT, 'art', 'icons', game); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'icon.svg'), 'w').write(icon(game)); open(os.path.join(d, 'icon-maskable.svg'), 'w').write(icon(game, True))
        for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180)):
            render(icon(game), os.path.join(d, name), size)
        render(icon(game, True), os.path.join(d, 'icon-512-maskable.png'), 512)
        render(favicon(game), os.path.join(d, 'favicon-32.png'), 32)
        print('wrote', d)

    dst = os.path.join(ROOT, 'smash', 'assets', 'icons')
    for f in ('icon-512.png', 'icon-192.png', 'apple-touch-icon.png', 'icon-512-maskable.png', 'favicon-32.png'):
        shutil.copy(os.path.join(ROOT, 'art', 'icons', 'smash', f), os.path.join(dst, f))
    print('copied the Smash set to', dst)
