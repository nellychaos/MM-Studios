"""Compose the MM Studios menu music: relaxing synthwave loops, made in code (no samples, no third-party material).

usage: synthwave.py <out_dir>
Nelson, 2026-11-10: "relaxing synthwave for the menus, and no music during play". A calm tempo, warm pads, soft arpeggios,
no harsh leads, loopable, fit for long menu time. Each track is 16 bars: 4 bars of pad and bass, 8 bars with the arpeggio and
a soft drum machine, 4 bars that thin out again. It is rendered twice through and the second pass is kept, so the delay and
reverb tails of the end wrap into the start: the loop has no seam. Output: <name>.m4a (stereo AAC 64 kbps, -18 LUFS).
"""
import os, subprocess, sys
import numpy as np
from scipy import signal
import soundfile as sf

SR = 44100
OUT = sys.argv[1]
rng = np.random.default_rng(7)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def blep(t, dt):
    """polyBLEP correction for a saw at phase t (0..1) with phase step dt (both arrays)."""
    y = np.zeros_like(t)
    a = t < dt
    x = t[a] / dt[a]
    y[a] = x + x - x * x - 1
    b = t > 1 - dt
    x = (t[b] - 1) / dt[b]
    y[b] = x * x + x + x + 1
    return y


def saw(f, n, phase=0.0, wob=None):
    """A band-limited saw of n samples at f Hz (wob: a pitch ratio per sample, for drift)."""
    inc = np.full(n, f / SR) if wob is None else f / SR * wob
    t = (phase + np.cumsum(inc)) % 1.0
    return 2 * t - 1 - blep(t, inc)


def tri(f, n, phase=0.0):
    t = (phase + np.arange(n) * f / SR) % 1.0
    return 4 * np.abs(t - 0.5) - 1


def env(n, a, d, s, r_start, r):
    """attack, decay to sustain level s, release from sample r_start over r seconds (all in seconds except r_start)."""
    x = np.arange(n) / SR
    e = np.where(x < a, x / max(a, 1e-4), s + (1 - s) * np.exp(-(x - a) / max(d, 1e-4)))
    rel = x >= r_start / SR
    e[rel] *= np.exp(-(x[rel] - r_start / SR) / max(r, 1e-4))
    return e


def lp(x, f, order=2):
    sos = signal.butter(order, min(f, SR * 0.45), 'low', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=-1)


def hp(x, f, order=2):
    sos = signal.butter(order, f, 'high', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=-1)


def bp(x, lo, hi):
    sos = signal.butter(2, [lo, hi], 'band', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=-1)


def add(buf, x, at, pan=0.0, gain=1.0):
    """mix mono x into stereo buf at sample `at`, with equal-power pan."""
    n = min(len(x), buf.shape[1] - at)
    if n <= 0:
        return
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, at:at + n] += x[:n] * gain * l * 1.414
    buf[1, at:at + n] += x[:n] * gain * r * 1.414


def reverb_ir(sec, seed):
    g = np.random.default_rng(seed)
    n = int(SR * sec)
    t = np.arange(n) / SR
    ir = g.standard_normal((2, n)) * np.exp(-t * 6.9 / sec)
    ir = lp(ir, 5200)
    ir[:, :int(SR * 0.012)] = 0   # a little pre-delay
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def compose(name, bpm, chords, bass_roots, arp_shape, seed, pad_cut=1500, arp_cut=2600):
    g = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = 4 * beat
    bars = 16
    L = int(round(bars * bar * SR))
    total = 2 * L + int(SR * 6)
    pad, arp, bass, drm = (np.zeros((2, total)) for _ in range(4))
    kick_env = np.zeros(total)
    cycles = max(1, round(0.21 * L / SR))   # a slow tape drift, about 3 cents, a whole number of cycles in one loop so both passes match
    wob = 1 + 0.0018 * np.sin(2 * np.pi * cycles * np.arange(total) / L)

    for cyc in range(2):
        base = cyc * L
        for b in range(bars):
            g = np.random.default_rng([seed, b])   # the same random detune, phases and noise for a bar in both passes: an exact loop
            t0 = base + int(round(b * bar * SR))
            ch = chords[b % len(chords)]
            # pad: each chord note as a stereo supersaw (5 detuned saws a side), a slow swell, a long release
            if b % 2 == 0:
                n = int(2 * bar * SR + SR * 2.5)
                e = env(n, 0.9, 1.5, 0.85, int(2 * bar * SR), 1.4)
                for m in ch:
                    for side, pan in ((0, -0.7), (1, 0.7)):
                        v = np.zeros(n)
                        for c in (-14, -7, 0, 7, 14):
                            f = hz(m) * 2 ** ((c + g.uniform(-2, 2)) / 1200)
                            v += saw(f, n, g.random(), wob[t0:t0 + n] if t0 + n <= total else None)
                        add(pad, lp(v, pad_cut) * e * 0.018, t0, pan)
            # bass: the root in soft eighths, a sine sub under a filtered saw
            root = bass_roots[b % len(bass_roots)]
            for k in range(8):
                n = int(beat / 2 * SR * 0.92)
                at = t0 + int(k * beat / 2 * SR)
                e = env(n, 0.006, 0.18, 0.55, int(n * 0.8), 0.05)
                f = hz(root - 24)
                v = 0.6 * np.sin(2 * np.pi * f * np.arange(n) / SR) + 0.35 * lp(saw(f, n), 520)
                add(bass, v * e * (0.9 if k % 2 == 0 else 0.7), at, 0, 0.32)
            # the arpeggio: bars 4-15, sixteenths over two octaves of the chord, a soft triangle and pulse, a dotted-eighth echo
            if 4 <= b < 16:
                tones = [m + 12 * o for o in (0, 1) for m in ch]
                seq = [tones[i % len(tones)] for i in arp_shape]
                for k in range(16):
                    if b >= 12 and k % 2:      # the last four bars thin to eighths
                        continue
                    n = int(SR * 0.32)
                    at = t0 + int(k * beat / 4 * SR)
                    m = seq[k % len(seq)] + 12
                    e = env(n, 0.004, 0.11, 0.0, n, 0.05)
                    v = 0.7 * tri(hz(m), n) + 0.3 * np.sign(np.sin(2 * np.pi * hz(m) * np.arange(n) / SR)) * 0.4
                    add(arp, lp(v, arp_cut) * e, at, 0.25 * np.sin(k), 0.05 * (0.85 if k % 4 else 1))
            # drums: bars 4-11 full (soft kick, a snare in a big room, quiet hats), bars 12-15 kick only
            if 4 <= b < 16:
                for k in range(4):
                    at = t0 + int(k * beat * SR)
                    if k in (0, 2) or (b < 12 and k == 3 and b % 2):
                        n = int(SR * 0.45)
                        x = np.arange(n) / SR
                        f = 44 + 70 * np.exp(-x / 0.03)
                        v = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.16)
                        add(drm, v, at, 0, 0.32)
                        kick_env[at:at + n] = np.maximum(kick_env[at:at + n], np.exp(-x / 0.18))
                    if b < 12 and k in (1, 3):
                        n = int(SR * 0.3)
                        x = np.arange(n) / SR
                        v = bp(g.standard_normal(n), 1200, 5200) * np.exp(-x / 0.07) + 0.4 * np.sin(2 * np.pi * 185 * x) * np.exp(-x / 0.05)
                        add(drm, v, at, 0.05, 0.075)
                if b < 12:
                    for k in range(8):
                        n = int(SR * 0.05)
                        v = hp(g.standard_normal(n), 7500) * np.exp(-np.arange(n) / SR / 0.012)
                        add(drm, v, t0 + int(k * beat / 2 * SR), 0.3, 0.025 if k % 2 else 0.04)

    # the echo on the arpeggio: dotted eighths, ping-pong, darker each repeat
    d = int(beat * 0.75 * SR)
    echo = np.zeros_like(arp)
    src = arp.copy()
    for k in range(1, 6):
        src = lp(src, 3200 - k * 300)
        side = k % 2
        echo[side, d * k:] += src[1 - side, :-d * k] * (0.42 ** k)
    arp = arp + echo
    # a soft pump on the pad and the bass under the kick
    pump = 1 - 0.35 * lp(kick_env, 30)
    pad *= pump
    bass *= 1 - 0.25 * lp(kick_env, 30)
    # one big, dark room for the pad, the arpeggio and the snare
    ir = reverb_ir(3.2, seed)
    send = 0.45 * pad + 0.5 * arp + 0.9 * hp(drm, 900)
    wet = np.stack([signal.fftconvolve(send[c], ir[c])[:total] for c in range(2)])
    mix = pad + arp + bass + drm + 0.28 * wet
    mix = lp(hp(mix, 30), 11000)
    mix = np.tanh(mix * 1.2) / 1.2
    loop = mix[:, L:2 * L]   # the second pass: its start already carries the first pass's tails, so the loop has no seam
    path = f"{OUT}/{name}.wav"
    os.makedirs(OUT, exist_ok=True)
    sf.write(path, loop.T, SR)
    lufs = float([l for l in subprocess.run(["ffmpeg", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr.splitlines() if l.strip().startswith("I:")][-1].split()[1])
    gain = 10 ** ((-18 - lufs) / 20)
    sf.write(path, np.clip(loop.T * gain, -0.98, 0.98), SR)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-c:a", "aac", "-b:a", "64k", f"{OUT}/{name}.m4a"], check=True)
    os.remove(path)
    print(name, "%.1f s, %d bpm, was %.1f LUFS" % (L / SR, bpm, lufs))


# three tracks. MIDI notes; chords in close voicing round middle C, one chord per bar (the pad changes every two bars)
compose("menu_synth_1", 84,
        chords=[[53, 56, 60, 63], [53, 56, 60, 63], [49, 53, 56, 60], [49, 53, 56, 60], [56, 60, 63, 67], [56, 60, 63, 67], [51, 55, 58, 62], [51, 55, 58, 62]],
        bass_roots=[41, 41, 37, 37, 44, 44, 39, 39], arp_shape=[0, 2, 4, 6, 7, 6, 4, 2], seed=11)          # Fm9 Dbmaj7 Abmaj7 Eb: dusk
compose("menu_synth_2", 78,
        chords=[[52, 55, 59, 62], [52, 55, 59, 62], [57, 60, 64, 67], [57, 60, 64, 67], [53, 57, 60, 64], [53, 57, 60, 64], [55, 59, 62, 64], [55, 59, 62, 64]],
        bass_roots=[48, 48, 45, 45, 41, 41, 43, 43], arp_shape=[0, 1, 2, 3, 4, 3, 2, 1], seed=23, pad_cut=1700)   # Cmaj7 Am7 Fmaj7 G6: a warm coast
compose("menu_synth_3", 90,
        chords=[[52, 55, 59, 62], [52, 55, 59, 62], [48, 52, 55, 59], [48, 52, 55, 59], [55, 59, 62, 66], [55, 59, 62, 66], [50, 54, 57, 62], [50, 54, 57, 62]],
        bass_roots=[40, 40, 36, 36, 43, 43, 38, 38], arp_shape=[0, 4, 2, 6, 1, 5, 3, 7], seed=37, arp_cut=2300)   # Em9 Cmaj7 Gmaj7 D: city lights
