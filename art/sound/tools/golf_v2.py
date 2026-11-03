"""Cut the new CC0 golf takes for Swing (swing-audio, 2026-11-03) into golf-v3/audio/, in the format of the files there.

usage: golf_v2.py <raw_dir> <out_dir>
raw_dir holds the Freesound HQ previews named <id>_<user>-hq.mp3 (sources in art/sound/LICENSES.md, section swing-audio).
One-shots: 40 Hz high-pass, trimmed from 5 ms before the onset, short fades, peak-normalised, mono AAC 64 kbps.
The gallery reaction and the flag loop: stereo AAC 80 kbps; the flag is a seamless loop (2 s equal-power crossfade).
"""
import glob, os, subprocess, sys
import numpy as np
import librosa
import soundfile as sf

RAW, OUT = sys.argv[1], sys.argv[2]
SR = 44100


def load(fid, mono=True):
    f = glob.glob(f"{RAW}/{fid}_*-hq.mp3")[0]
    y, _ = librosa.load(f, sr=SR, mono=mono)
    return y.astype(np.float32)


def hp40(y):
    # one-pole high-pass at 40 Hz on each channel
    a = np.exp(-2 * np.pi * 40 / SR)
    def run(x):
        out, prev_x, prev_y = np.empty_like(x), 0.0, 0.0
        for i, v in enumerate(x):
            prev_y = a * (prev_y + v - prev_x)
            prev_x = v
            out[i] = prev_y
        return out
    return run(y) if y.ndim == 1 else np.stack([run(c) for c in y])


def onset(y, rel=0.15):
    a = np.abs(y if y.ndim == 1 else y.mean(0))
    return max(0, int(np.argmax(a > a.max() * rel)) - int(SR * 0.005))


def fade(y, a=0.004, b=0.04):
    y = y.copy()
    na, nb = int(SR * a), min(int(SR * b), y.shape[-1] // 3)
    ramp_a, ramp_b = np.linspace(0, 1, na), np.linspace(1, 0, nb)
    y[..., :na] *= ramp_a
    y[..., y.shape[-1] - nb:] *= ramp_b
    return y


def peak(y, dbfs):
    return y * (10 ** (dbfs / 20) / (np.abs(y).max() + 1e-9))


def write(name, y, kbps=64):
    os.makedirs(OUT, exist_ok=True)
    tmp = f"{OUT}/{name}.wav"
    sf.write(tmp, y.T if y.ndim == 2 else y, SR)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-c:a", "aac", "-b:a", f"{kbps}k", f"{OUT}/{name}.m4a"], check=True)
    os.remove(tmp)
    print(name, "%.2f s" % (y.shape[-1] / SR))


def shot(name, fid, max_len, dbfs, rel=0.15):
    y = hp40(load(fid))
    s = onset(y, rel)
    write(name, peak(fade(y[s:s + int(SR * max_len)]), dbfs))


# real golf ball landings (yukon456): the clean short ones whole, the long ones cut to the first bounce
for k, (fid, ln) in enumerate([("618196", 0.35), ("618197", 0.1), ("618200", 0.37), ("618202", 0.45),
                               ("618195", 0.4), ("618201", 0.4), ("618199", 0.4)]):
    shot(f"land_ground_{k + 1}", fid, ln, -4)

# more strikes (yukon456), numbered after the files already here
for name, fid, ln in [("driver_6", "618215", 0.6), ("driver_7", "618214", 0.6), ("iron_5", "618207", 0.6),
                      ("wedge_4", "618213", 0.3), ("wedge_5", "618211", 0.3), ("wedge_6", "618212", 0.4),
                      ("wedge_7", "618206", 0.38), ("wedge_8", "618210", 0.5), ("wedge_9", "618257", 0.55)]:
    shot(name, fid, ln, -1)

# the ball against the flagstick (alegemaate, a metal pole hit)
shot("pin_1", "667282", 0.33, -3)

# a real golf gallery reacting to a good shot (craigsmith), whole, with fades: the first 0.4 s fades in
g = hp40(load("486219", mono=False))
write("gallery_1", peak(fade(g, 0.4, 1.2), -6), 80)

# the flag in the wind (launemax): the 24 s with the most flapping, as a seamless loop at a low level
f = hp40(load("250517", mono=False))
m = f.mean(0)
win, step = int(SR * 26), int(SR * 1)
starts = range(0, m.size - win, step)
best = max(starts, key=lambda s: float(np.mean(m[s:s + win] ** 2)))
seg = f[:, best:best + win]
xf = int(SR * 2)
body, head, tail = seg[:, :-xf], seg[:, :xf], seg[:, -xf:]
t = np.linspace(0, np.pi / 2, xf)
body[:, :xf] = head * np.sin(t) + tail * np.cos(t)
rms = np.sqrt(np.mean(body ** 2))
body = body * (10 ** (-24 / 20) / (rms + 1e-9))
write("flag_wind", body / max(1.0, np.abs(body).max() / 0.9), 80)
print("flag loop from %.1f s" % (best / SR))
