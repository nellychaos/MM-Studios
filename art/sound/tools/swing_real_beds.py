#!/usr/bin/env python3
"""Scout Swing: the two real-course ambience beds, synthesised from scratch (no recordings; original work, CC0).

  augusta_bed.m4a  Georgia parkland: warm breeze through tall pines, a faint low air, distant spring songbirds
                   (cardinal-like slurred whistles, wren-like triplets, a titmouse-like two-note call), far and soft.
  lakes_bed.m4a    Sydney wetlands: a Botany Bay sea breeze, a far wash off the bay, reeds rustling, small water laps
                   at the bank and an occasional far piping wader call.

Every layer is built on a 32 s circular timeline (noise shaped in the frequency domain of the whole loop, modulators
whose periods divide 32 s, events wrapped round the end), so the loop is seamless by construction, then normalised to
-18 LUFS integrated (between the existing beds: autumn -20.3, heath -19.2, links -16.0) and encoded stereo AAC.
Usage: python3 art/sound/tools/swing_real_beds.py golf-v3/audio
"""
import os, subprocess, sys, tempfile, wave
import numpy as np
from scipy.signal import lfilter

SR, DUR = 44100, 32.0
N = int(SR * DUR)
T = np.arange(N) / SR


def shaped_noise(rng, lo, hi, tilt=-0.5, order=2.0):
    """Periodic (loopable) noise: random-phase spectrum, band-limited lo..hi Hz with a slope of `tilt` (amp ~ f^tilt)."""
    f = np.fft.rfftfreq(N, 1 / SR)
    f[0] = 1.0
    mag = f ** tilt
    mag *= 1 / (1 + (lo / f) ** (2 * order)) ** 0.5   # high-pass
    mag *= 1 / (1 + (f / hi) ** (2 * order)) ** 0.5   # low-pass
    mag[0] = 0
    spec = mag * np.exp(1j * rng.uniform(0, 2 * np.pi, len(f))) * rng.rayleigh(1, len(f))
    x = np.fft.irfft(spec, N)
    return x / (np.std(x) + 1e-12)


def lfo(rng, periods, depth=1.0):
    """A slow, smooth, loopable modulator in 0..1 from sines whose periods divide the loop."""
    m = np.zeros(N)
    for p in periods:
        m += np.sin(2 * np.pi * T / p + rng.uniform(0, 2 * np.pi)) * rng.uniform(.5, 1)
    m = (m - m.min()) / (m.max() - m.min() + 1e-12)
    return 1 - depth + depth * m


def place(buf, ev, at):
    """Add an event at sample `at`, wrapping round the end of the loop."""
    i = np.arange(len(ev)) + at
    np.add.at(buf, i % N, ev)


def lowpass1(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    return lfilter([1 - a], [1, -a], x)


def room(rng, x, t60=0.9, mix=.35):
    """A small diffuse tail (exponentially decaying noise IR) for distance."""
    n = int(SR * t60)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = lowpass1(ir, 3500); ir /= np.sqrt(np.sum(ir ** 2))
    wet = np.convolve(x, ir)[: len(x) + n]; wet = np.pad(wet, (0, len(x) + n - len(wet)))
    out = np.zeros(len(x) + n); out[: len(x)] += x * (1 - mix); out += wet * mix
    return out


def whistle(f0, f1, dur, curve=1.0, vib=0.0, vibf=30.0, harm=0.12):
    """One slurred bird note: an exponential pitch glide f0 -> f1 with a soft bell envelope and a touch of 2nd harmonic."""
    n = int(SR * dur); t = np.arange(n) / SR; u = (t / dur) ** curve
    f = f0 * (f1 / f0) ** u * (1 + vib * np.sin(2 * np.pi * vibf * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.6
    return (np.sin(ph) + harm * np.sin(2 * ph)) * env


def gap(s):
    return np.zeros(int(SR * s))


def bird_cardinal(rng):
    k = rng.integers(3, 6); a = rng.uniform(3600, 4200); b = rng.uniform(1900, 2300); p = []
    for _ in range(k):
        p += [whistle(a, b, rng.uniform(.17, .22), .8), gap(rng.uniform(.07, .11))]
    return np.concatenate(p)


def bird_wren(rng):
    p = []
    for _ in range(rng.integers(3, 5)):
        p += [whistle(3200, 4400, .07, 1, .02), gap(.025), whistle(4300, 3000, .09, 1, .02), gap(.025), whistle(3600, 3300, .06), gap(.09)]
    return np.concatenate(p)


def bird_titmouse(rng):
    p = []
    for _ in range(rng.integers(3, 5)):
        p += [whistle(3100, 3000, .13), gap(.03), whistle(2600, 2450, .15), gap(.12)]
    return np.concatenate(p)


def bird_piper(rng):
    """A far wader-like piping run (Sydney wetland), falling a little."""
    p = []; f = rng.uniform(2900, 3200)
    for i in range(rng.integers(5, 8)):
        p += [whistle(f * 1.06, f * .94, .085, 1.2, harm=.2), gap(.075 + i * .01)]; f *= .975
    return np.concatenate(p)


def stereo_event(buf, ev, at, pan, gain):
    l = np.cos((pan + 1) * np.pi / 4) * gain; r = np.sin((pan + 1) * np.pi / 4) * gain
    place(buf[0], ev * l, at); place(buf[1], ev * r, at + int(abs(pan) * 0.0004 * SR))


def augusta(rng):
    out = np.zeros((2, N))
    # warm pine breeze: two decorrelated mid-band washes, breathing slowly (32/16/8/5.33 s periods)
    for ch in range(2):
        hush = shaped_noise(rng, 200, 1500, -0.35) * lfo(rng, [32, 16, 10.667, 6.4], .75) * 0.55
        needles = shaped_noise(rng, 2500, 7000, -0.6) * lfo(rng, [32, 8, 4], .9) ** 2 * 0.07   # the hiss of needles at a gust's peak
        air = shaped_noise(rng, 40, 240, -0.9) * lfo(rng, [32, 16], .5) * 0.35
        out[ch] = hush + needles + air
    # distant spring songbirds: sparse, far (low-passed, roomy), spread around
    birds = np.zeros((2, N)); kinds = [bird_cardinal, bird_titmouse, bird_cardinal, bird_wren, bird_titmouse, bird_cardinal, bird_wren]
    starts = np.linspace(1.5, DUR - 3, len(kinds)) + rng.uniform(-1.2, 1.2, len(kinds))
    for kf, st in zip(kinds, starts):
        ev = room(rng, kf(rng), 1.1, .45); far = rng.uniform(.2, 1)
        ev = lowpass1(ev, 9000 - far * 4500)
        stereo_event(birds, ev, int(st * SR), rng.uniform(-.8, .8), 1.4 * (1 - far * .5))
    return out + birds


def lakes(rng):
    out = np.zeros((2, N))
    for ch in range(2):
        breeze = shaped_noise(rng, 120, 3200, -0.55) * lfo(rng, [32, 16, 8, 6.4], .7) * 0.55        # the sea breeze, broader and steadier
        bay = shaped_noise(rng, 60, 700, -0.8) * (0.55 + 0.45 * lfo(rng, [8], 1) ** 1.5) * 0.4       # a far wash off the bay, a slow 8 s swell
        g = lfo(rng, [32, 5.333, 2.667, 1.6, 1.0667], 1) ** 3                                       # reed rustle: quick gusty flutters
        reeds = shaped_noise(rng, 2200, 9000, -0.3) * g * 0.22
        out[ch] = breeze + bay + reeds
    # small laps of water at the bank (bandpassed noise bursts, near and soft)
    laps = np.zeros((2, N))
    for st in np.arange(0.4, DUR, 1.9) + rng.uniform(-.5, .5, len(np.arange(0.4, DUR, 1.9))):
        d = rng.uniform(.18, .35); n = int(SR * d); t = np.arange(n) / SR
        b = np.convolve(rng.standard_normal(n), np.hanning(int(SR / 650)), 'same')
        b = b - np.convolve(b, np.ones(int(SR / 180)) / int(SR / 180), 'same')
        b *= (t / d) ** .3 * np.exp(-t / (d * .3)); b /= np.max(np.abs(b)) + 1e-9
        stereo_event(laps, b, int(st * SR), rng.uniform(-.4, .4), rng.uniform(.06, .12))
    calls = np.zeros((2, N))
    for st in (6.0 + rng.uniform(-1, 1), 21.0 + rng.uniform(-1, 1)):
        ev = lowpass1(room(rng, bird_piper(rng), 1.4, .55), 5200)
        stereo_event(calls, ev, int(st * SR), rng.uniform(-.7, .7), 1.4)
    return out + laps + calls


def write_wav(path, x):
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.7
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())


def encode(wav, out, lufs=-18.0, kbps=56):
    # the beds are 32 s loops: measure, then apply one linear gain (loudnorm linear) so the loop point stays seamless
    m = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    I = float([l for l in m.splitlines() if l.strip().startswith('I:')][-1].split()[1])
    gain = lufs - I
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', wav, '-af', f'volume={gain:.2f}dB,alimiter=limit=0.89:level=false',
                    '-c:a', 'aac', '-b:a', f'{kbps}k', '-ar', str(SR), '-ac', '2', '-movflags', '+faststart', out], check=True)


if __name__ == '__main__':
    dst = sys.argv[1] if len(sys.argv) > 1 else 'golf-v3/audio'
    for name, fn, seed in (('augusta_bed', augusta, 1934), ('lakes_bed', lakes, 1928)):
        x = fn(np.random.default_rng(seed))
        with tempfile.TemporaryDirectory() as d:
            w = os.path.join(d, name + '.wav'); write_wav(w, x); encode(w, os.path.join(dst, name + '.m4a'))
        print('wrote', os.path.join(dst, name + '.m4a'))
