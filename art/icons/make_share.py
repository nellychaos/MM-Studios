#!/usr/bin/env python3
"""The share image (og.png, 1200x630) and the iPhone launch screens for Scout Smash and Scout Sixes, in the plate design of
the app icons (option D): cream Scout and his prop on MagicMarkets orange, over an Easter Brown band with the words.
The drawing (Scout, the racquet, the bat and stumps) comes from make_icons.py, so the icon and these images stay one family.

Run from the repo root: python3 art/icons/make_share.py   (macOS: Quick Look renders the SVG, sips crops)
Writes art/icons/<game>/og.png and art/icons/<game>/launch/launch-<w>x<h>.png. Copies the Smash set to smash/assets/share/.
The Sixes session copies art/icons/sixes/og.png and launch/ into sixes/art/share/.
Quick Look renders only square thumbnails: each image is drawn in the middle of a square canvas, then cropped with sips -c.
"""
import os, shutil, subprocess, tempfile
from make_icons import ROOT, ORANGE, BROWN, CREAM, COND, GROUND, WORD, scout, racquet, bat_and_stumps

BODY = "Inter, 'Avenir Next', 'Helvetica Neue', sans-serif"
GREY = '#8f8a86'
NAME = {'smash': 'SCOUT SMASH', 'sixes': 'SCOUT SIXES'}
TAGLINE = {'smash': 'Daily tennis with Scout. Same opponent for everyone, one ranked go.',
           'sixes': 'Daily cricket with Scout. Same deliveries for everyone, one ranked go.'}
CREDIT = 'PUBLISHED BY MM STUDIOS'
ART_TOP, ART_W = 70, 700                  # the art in make_icons units: Scout's ears to the ground line, the racquet or stumps wide
CAP = 0.71                                # the cap height of the condensed face, as a share of the font size

# iPhone launch screens: (pixels wide, high, points wide, high, pixel ratio). The same set as Sixes v26.1.
LAUNCH = [(750, 1334, 375, 667, 2), (828, 1792, 414, 896, 2), (1125, 2436, 375, 812, 3), (1170, 2532, 390, 844, 3),
          (1179, 2556, 393, 852, 3), (1284, 2778, 428, 926, 3), (1290, 2796, 430, 932, 3)]


def figure(game, cx, ground, k):
    """Scout and the prop, scaled by k, with the middle of Scout's feet at (cx, ground)."""
    prop = racquet() if game == 'smash' else bat_and_stumps()
    return f'<g transform="translate({cx - 512 * k:.1f} {ground - GROUND * k:.1f}) scale({k:.4f})">{scout()}{prop}</g>'


def text(x, y, size, s, family=COND, weight=800, spacing=0, fill=CREAM):
    return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle" font-family="{family}" font-weight="{weight}" '
            f'font-size="{size:.1f}" letter-spacing="{spacing:.1f}" fill="{fill}">{s}</text>')


def framed(w, h, body):
    """The w x h image in the middle of a square canvas, for Quick Look; render() crops it back to w x h."""
    n = max(w, h)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" width="{n}" height="{n}">'
            f'<g transform="translate({(n - w) / 2} {(n - h) / 2})">{body}</g></svg>')


def og(game):
    """1200x630: Scout stands on the band; the full name, the tagline and the publisher line sit in the band."""
    w, h, band = 1200, 630, 384
    k = (band - 46) / (GROUND - ART_TOP)
    body = (f'<rect width="{w}" height="{h}" fill="{ORANGE}"/><rect y="{band}" width="{w}" height="{h - band}" fill="{BROWN}"/>'
            f'{figure(game, w / 2, band, k)}'
            f'{text(w / 2, band + 36 + 108 * CAP, 108, NAME[game], spacing=5)}'
            f'{text(w / 2, band + 36 + 108 * CAP + 50, 29, TAGLINE[game], BODY, 500)}'
            f'{text(w / 2, h - 30, 15, CREDIT, BODY, 600, 3.5, GREY)}')
    return framed(w, h, body)


def launch(game, w, h, ratio):
    """A portrait launch screen: Scout and the prop in the middle of the orange, the band with the game's word at the
    bottom. The notch (top 59 pt) and the home bar (bottom 34 pt) stay clear."""
    top, bottom = 59 * ratio, 34 * ratio
    band = round(h * 0.2)
    size = w * 0.2
    k = w * 0.66 / ART_W
    art_h = (GROUND - ART_TOP) * k
    ground = top + (h - band - top + art_h) / 2                       # the figure in the middle of the orange below the notch
    base = (h - band + h - bottom) / 2 + size * CAP / 2                # the word in the middle of the band above the home bar
    body = (f'<rect width="{w}" height="{h}" fill="{ORANGE}"/><rect y="{h - band}" width="{w}" height="{band}" fill="{BROWN}"/>'
            f'{figure(game, w / 2, ground, k)}{text(w / 2, base, size, WORD[game], spacing=size * 0.035)}')
    return framed(w, h, body)


def render(svg_text, png, w, h):
    n = max(w, h)
    tmp = tempfile.mkdtemp(); p = os.path.join(tmp, 'i.svg'); open(p, 'w').write(svg_text)
    subprocess.run(['qlmanage', '-t', '-s', str(n), '-o', tmp, p], check=True, capture_output=True)
    subprocess.run(['sips', '-c', str(h), str(w), p + '.png', '--out', png], check=True, capture_output=True)
    shutil.rmtree(tmp)
    got = subprocess.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', png], check=True, capture_output=True, text=True).stdout.split()
    assert (int(got[-3]), int(got[-1])) == (w, h), f'{png} is {got[-3]}x{got[-1]}, not {w}x{h}'


def head(game, prefix):
    """The share and launch tags for the game's index.html. prefix is where the files sit beside index.html."""
    url = f'https://scout-{game}.vercel.app/'
    tags = [f'<meta property="og:type" content="website">',
            f'<meta property="og:site_name" content="Scout {game.title()}">',
            f'<meta property="og:title" content="Scout {game.title()}">',
            f'<meta property="og:description" content="{TAGLINE[game]}">',
            f'<meta property="og:url" content="{url}">',
            f'<meta property="og:image" content="{url}{prefix}og.png">',
            f'<meta property="og:image:width" content="1200">',
            f'<meta property="og:image:height" content="630">',
            f'<meta property="og:image:alt" content="Scout the rabbit, the Scout {game.title()} app icon, published by MM Studios">',
            f'<meta name="twitter:card" content="summary_large_image">',
            f'<meta name="twitter:title" content="Scout {game.title()}">',
            f'<meta name="twitter:description" content="{TAGLINE[game]}">',
            f'<meta name="twitter:image" content="{url}{prefix}og.png">']
    for w, h, pw, ph, r in LAUNCH:
        tags.append(f'<link rel="apple-touch-startup-image" media="(device-width: {pw}px) and (device-height: {ph}px) and '
                    f'(-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="{prefix}launch/launch-{w}x{h}.png">')
    return '\n'.join(tags)


if __name__ == '__main__':
    for game in ('smash', 'sixes'):
        d = os.path.join(ROOT, 'art', 'icons', game); os.makedirs(os.path.join(d, 'launch'), exist_ok=True)
        render(og(game), os.path.join(d, 'og.png'), 1200, 630)
        for w, h, pw, ph, r in LAUNCH:
            render(launch(game, w, h, r), os.path.join(d, 'launch', f'launch-{w}x{h}.png'), w, h)
        print('wrote', d)

    dst = os.path.join(ROOT, 'smash', 'assets', 'share')
    shutil.rmtree(dst, ignore_errors=True); shutil.copytree(os.path.join(ROOT, 'art', 'icons', 'smash'), dst,
                                                            ignore=lambda p, names: [n for n in names if n not in ('og.png', 'launch') and not n.startswith('launch-')])
    print('copied the Smash share set to', dst)
    print('\nSmash head tags:\n' + head('smash', 'assets/share/') + '\n\nSixes head tags:\n' + head('sixes', ''))
