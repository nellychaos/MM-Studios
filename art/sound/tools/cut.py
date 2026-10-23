# cut clips from the source WAVs by a spec, then encode AAC (.m4a) with ffmpeg.
# spec line: out_name | src | start | dur | fade_in | fade_out | peak_db | hp | lp | loop_xfade
import sys, subprocess, numpy as np, soundfile as sf, os
src, out, spec = sys.argv[1], sys.argv[2], sys.argv[3]
from numpy.fft import rfft, irfft
def biquad_hp_lp(x, sr, hp, lp):
    X = rfft(x); f = np.fft.rfftfreq(len(x), 1/sr); H = np.ones_like(f)
    if hp: H *= 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** 4)
    if lp: H *= 1 / np.sqrt(1 + (f / lp) ** 4)
    return irfft(X * H, len(x))
tot = 0
for line in open(spec):
    line = line.strip()
    if not line or line.startswith('#'): continue
    p = [s.strip() for s in line.split('|')]
    name, s, st, du, fi, fo, pk, hp, lp, xf = p[0], p[1], float(p[2]), float(p[3]), float(p[4]), float(p[5]), float(p[6]), float(p[7] or 0), float(p[8] or 0), float(p[9] or 0)
    br = p[10] if len(p) > 10 else '64k'
    x, sr = sf.read(f'{src}/{s}.wav'); x = x.astype(np.float64)
    a = int(st * sr); n = int(du * sr) if du > 0 else len(x) - a
    seg = x[a:a + n + int(xf * sr)].copy()
    seg = seg - np.mean(seg)
    if hp or lp: seg = biquad_hp_lp(seg, sr, hp, lp)
    if xf > 0:  # seamless loop: the tail past dur fades into the head (equal power)
        k = int(xf * sr); t = np.linspace(0, np.pi / 2, k)
        head, tail = seg[:k].copy(), seg[n:n + k]
        seg = seg[:n]; seg[:k] = head * np.sin(t) + tail * np.cos(t)
    else:
        if fi > 0: k = int(fi * sr); seg[:k] *= np.linspace(0, 1, k)
        if fo > 0: k = int(fo * sr); seg[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    seg *= 10 ** (pk / 20) / max(1e-9, np.max(np.abs(seg)))
    sf.write(f'{out}/{name}.wav', seg.astype(np.float32), sr)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', f'{out}/{name}.wav', '-c:a', 'aac_at', '-b:a', br, '-ac', '1', '-movflags', '+faststart', f'{out}/{name}.m4a'], check=True)
    os.remove(f'{out}/{name}.wav'); sz = os.path.getsize(f'{out}/{name}.m4a'); tot += sz
    print(f'{name:28s} {len(seg)/sr:5.2f}s {sz/1024:6.1f} KB')
print(f'total {tot/1024:.0f} KB')
