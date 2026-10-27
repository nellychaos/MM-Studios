"""Cut the CC0 crowd recordings into grains and pack them in one sprite for the granular crowd (VOICE-V2 section 3).

usage: cut_grains.py <raw_dir> <out_dir>
raw_dir holds the freesound HQ previews named <id>_<user>-hq.mp3 (sources in art/sound/SOURCES.md).
Writes <out_dir>/crowd_grains.m4a and crowd_grains.json in the engine's sprite format
{ t0, clips: { name: [start, len] } }; a clip name is '<kind>_<nn>', so the player groups them by kind.
"""
import glob, json, os, subprocess, sys
import numpy as np
import librosa
import soundfile as sf

SR = 32000
RAW, OUT = sys.argv[1], sys.argv[2]
FR = int(SR * 0.02)   # 20 ms analysis frames


def load(fid):
    f = glob.glob(f"{RAW}/{fid}_*-hq.mp3")
    if not f:
        print("missing", fid)
        return None
    y, _ = librosa.load(f[0], sr=SR, mono=True)
    return y.astype(np.float32)


def rms(y):
    n = len(y) // FR
    return np.sqrt(np.mean(y[:n * FR].reshape(n, FR) ** 2, axis=1) + 1e-12)


def fade(g, a=0.006, b=0.03):
    g = g.copy()
    na, nb = min(int(SR * a), len(g) // 4), min(int(SR * b), len(g) // 3)
    g[:na] *= np.linspace(0, 1, na)
    g[len(g) - nb:] *= np.linspace(1, 0, nb)
    return g


def norm(g, target):
    """Level every grain of a kind to the same loudness: the player sets the level, not the source."""
    r = np.sqrt(np.mean(g ** 2)) + 1e-9
    g = g * (target / r)
    return g / max(1.0, np.abs(g).max() / 0.97)


def takes(y, min_gap=0.25, min_len=0.35, thr_db=-32):
    """Split a file of separate takes (an ooh, a gasp, a sigh) at its pauses."""
    e = rms(y)
    on = 20 * np.log10(e / e.max()) > thr_db
    segs, s, quiet = [], None, 0
    for i, v in enumerate(on):
        if v:
            if s is None:
                s = i
            quiet = 0
        elif s is not None:
            quiet += 1
            if quiet * 0.02 >= min_gap:
                segs.append((s, i - quiet + 1))
                s, quiet = None, 0
    if s is not None:
        segs.append((s, len(on)))
    out = []
    for a, b in segs:
        if (b - a) * 0.02 >= min_len:
            a0, b0 = max(0, (a - 2) * FR), min(len(y), (b + 4) * FR)
            out.append(y[a0:b0])
    return out


def claps(y, max_n=30, post=0.22):
    """Single claps: onsets with a clean, quiet lead-in."""
    on = librosa.onset.onset_detect(y=y, sr=SR, units="samples", backtrack=True, delta=0.2)
    out, last = [], -SR
    for o in on:
        if o - last < int(SR * 0.12):
            continue
        g = y[max(0, o - int(SR * 0.005)):o + int(SR * post)]
        if len(g) < int(SR * post * 0.8):
            continue
        peak = np.abs(g).max()
        lead = np.abs(y[max(0, o - int(SR * 0.04)):o]).max() if o > 0 else 0
        if peak > 0.05 and lead < peak * 0.35:
            out.append(g)
            last = o
        if len(out) >= max_n:
            break
    return out


def steady(y, win=1.4, max_n=12, crest=2.6, step=0.7):
    """Windows of an even texture (murmur, the body of applause): no single word or clap stands out."""
    e = rms(y)
    w, st = int(win / 0.02), int(step / 0.02)
    floor = np.percentile(e, 30)
    cand = []
    for i in range(0, len(e) - w, st):
        seg = e[i:i + w]
        c = seg.max() / (np.median(seg) + 1e-9)
        if c < crest and np.median(seg) > floor * 0.8:
            cand.append((c, i))
    cand.sort()
    out, used = [], []
    for c, i in cand:
        if any(abs(i - u) < w for u in used):
            continue
        used.append(i)
        out.append(y[i * FR:(i + w) * FR])
        if len(out) >= max_n:
            break
    return out


def loud_runs(y, min_len=2.0, rel_db=-14):
    """The applause rounds in a long recording: runs of high level."""
    e = rms(y)
    db = 20 * np.log10(e / np.percentile(e, 99))
    on = db > rel_db
    runs, s = [], None
    for i, v in enumerate(np.append(on, False)):
        if v and s is None:
            s = i
        if not v and s is not None:
            if (i - s) * 0.02 >= min_len:
                runs.append(y[s * FR:i * FR])
            s = None
    return runs


def quietest(y, win=8.0, ok=None):
    """The quietest stretch of a recording; with ok, the quietest stretch that passes ok (no music, no voice)."""
    e = rms(y)
    w = int(win / 0.02)
    sm = np.convolve(e, np.ones(w) / w, mode="valid")
    for i in np.argsort(sm)[::max(1, w // 4)][:200] if ok else [int(np.argmin(sm))]:
        g = y[int(i) * FR:(int(i) + w) * FR]
        if not ok or ok(g):
            return g
    return y[int(np.argmin(sm)) * FR:(int(np.argmin(sm)) + w) * FR]


G, SRC = {}, {}   # kind -> list of grains; kind -> the freesound ID of each grain


def add(kind, grains, target, a=0.006, b=0.03, src=""):
    G.setdefault(kind, []).extend(norm(fade(g, a, b), target) for g in grains)
    SRC.setdefault(kind, []).extend(src for _ in grains)


def tonal(g):
    """Music or one clear voice: a large harmonic part (HPSS) and a peaky spectrum. Measured 2026-10-27: crowd talk and
    applause 0.30-0.40 harmonic share; the Cincinnati grains with music or the announcer 0.5-0.77."""
    H, _ = librosa.effects.hpss(g)
    S = np.abs(librosa.stft(g, n_fft=4096)) ** 2
    m = S.mean(1)
    return float(np.sum(H ** 2) / (np.sum(g ** 2) + 1e-12)), float(np.max(m[20:400]) / (np.median(m[20:400]) + 1e-12))


def clean(g, harm=0.42, peak=160):
    h, pk = tonal(g)
    return h < harm and pk < peak


def airy(g):
    """Applause has as much energy at 2.5-8 kHz as a tenth of its 0.3-1.5 kHz energy, or more (measured: applause 0.11-0.2,
    talk 0.01-0.06). A voice on the PA or a murmur fails this test, so no announcer ends up inside an applause grain."""
    S = np.abs(np.fft.rfft(g * np.hanning(len(g)))) ** 2
    f = np.fft.rfftfreq(len(g), 1 / SR)
    return float(S[(f > 2500) & (f < 8000)].sum() / (S[(f > 300) & (f < 1500)].sum() + 1e-12))


# Nelson, 2026-10-27: "have the crowd sound subtle and realistic (not samples of 2-3 people)".
# So the applause and the murmur come from big crowds only: the real Cincinnati Open tennis crowd (819358), a full
# theatre (453726, 452483), a large tennis crowd (438391), a T20 cricket crowd (141250) and a members' stand (575763).
# Single claps stay only for the first and last few clappers, far away.
for fid in ("399666", "561020", "763819"):
    y = load(fid)
    if y is not None:
        add("clap", claps(y, max_n=6), 0.12, 0.002, 0.04, fid)

# applause body: even windows from big crowds' applause, noise-like only (no announcer)
for fid, n in (("114052", 20), ("819358", 30), ("453726", 20), ("141250", 12), ("141254", 6), ("763814", 3)):
    y = load(fid)
    if y is None:
        continue
    got = 0
    for r in loud_runs(y, min_len=1.6, rel_db=-16):
        for g in steady(r, win=1.3, max_n=3, crest=2.8, step=0.4):
            if got < n and airy(g) > 0.1 and clean(g, harm=0.40):
                add("aplc" if fid in ("141250", "141254") else "apl", [g], 0.10, 0.1, 0.3, fid)
                got += 1
    print("apl", fid, got)

# murmur: big rooms and stands, even windows only
# Nelson heard classical music in the murmur (2026-10-27): every murmur grain must pass clean() (no music, no single voice).
# Nelson: the murmur is right but too short, so the grains are about 5 s long (overlapped, with long fades).
for fid, n in (("114052", 6), ("575763", 7), ("452483", 5), ("853576", 6), ("260123", 2), ("141250", 6)):
    y = load(fid)
    if y is None:
        continue
    cand = steady(y, win=5.0, max_n=n * 4, crest=3.2, step=1.5)
    keep = [g for g in cand if clean(g)][:n]
    add("mur", keep, 0.05, 0.8, 1.0, fid)
    print("mur", fid, len(keep), "of", len(cand))

# reactions. Nelson, 2026-10-27: the ooh, aah and cheer grains are "a small number of people in a recording studio"; the gasp,
# sigh and laugh grains come from the same sessions. So the reactions are only real swells found inside the big crowds:
# a rise of 7 dB or more over the crowd's own bed, 0.5-3 s long, voiced (not applause), smooth (not a speaking voice), no music.
def swells(y, rise_db=7, min_len=0.5, max_len=3.0):
    e = 20 * np.log10(rms(y) + 1e-9)
    n, w = len(e), int(4 / 0.02)
    bed = np.array([np.median(e[max(0, i - w):i + 1]) for i in range(n)])
    out, i = [], 0
    while i < n:
        if e[i] > bed[i] + rise_db and (i < 10 or e[i - 10:i].min() < bed[i] + 3):
            s0, j = max(0, i - 10), i
            while j < n and e[j] > bed[i] + 3 and (j - s0) * 0.02 < max_len:
                j += 1
            if (j - s0) * 0.02 >= min_len:
                out.append(y[s0 * FR:j * FR])
            i = j + 25
        else:
            i += 1
    return out


def smooth(g):
    """A crowd swell has little 3-8 Hz movement in its level; one speaking voice has a lot (syllables)."""
    env = librosa.feature.rms(y=g, frame_length=640, hop_length=320)[0]
    env = env - env.mean()
    F = np.abs(np.fft.rfft(env)) ** 2
    f = np.fft.rfftfreq(len(env), 320 / SR)
    return float(F[(f > 3) & (f < 8)].sum() / (F[(f > 0.3) & (f < 8)].sum() + 1e-12)) < 0.35


# Sources added with Nelson's yes on 2026-10-27: 114052 and 490341 (tennis crowds), 829456 (a football stadium's reaction
# waves), 675056 (an exterior crowd's oohs and cheers), 141254 (the T20 crowd's Mexican wave), 528799 (a goal reaction).
for kind, ids in (("rx_tennis", ("819358", "114052", "490341", "675056")),
                  ("rx_cricket", ("141250", "141254", "829456", "528799", "675056"))):
    for fid in ids:
        y = load(fid)
        if y is None:
            continue
        got = [g for g in swells(y) if airy(g) < 0.1 and tonal(g)[0] < 0.6 and smooth(g)][:12]
        add(kind, got, 0.10, 0.05, 0.4, fid)
        print(kind, fid, len(got))

# room tone: the quietest clean stretch (no music, no voice) of the first source that has one. The Cincinnati recording has
# music or the announcer under every quiet stretch (2026-10-27), so tennis takes the settled theatre audience first.
for kind, ids in (("room_tennis", ("114052", "452483", "853576")), ("room_cricket", ("575763", "141250"))):
    ok = lambda g: clean(g, harm=0.40, peak=120)
    for fid in ids:
        y = load(fid)
        g = quietest(y, 30.0, ok=ok) if y is not None else None
        if g is not None and ok(g):
            print(kind, fid, "harmonic %.2f peak %.0f" % tonal(g))
            add(kind, [g], 0.02, 1.0, 1.0, fid)
            break

# pack: 60 ms of silence between grains; t0 = the first sample above the engine's threshold
gap = np.zeros(int(SR * 0.06), np.float32)
parts, clips, src, t = [np.zeros(int(SR * 0.1), np.float32)], {}, {}, 0.1
for kind in sorted(G):
    for k, g in enumerate(G[kind]):
        clips[f"{kind}_{k:02d}"] = [round(t, 4), round(len(g) / SR, 4)]
        src[f"{kind}_{k:02d}"] = SRC[kind][k]
        parts += [g, gap]
        t += (len(g) + len(gap)) / SR
wav = np.concatenate(parts)
first = int(np.argmax(np.abs(wav) > 0.02))
t0 = round(first / SR, 4)
os.makedirs(OUT, exist_ok=True)
sf.write(f"{OUT}/crowd_grains.wav", wav, SR)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{OUT}/crowd_grains.wav", "-ac", "1", "-c:a", "aac", "-b:a", "40k",
                f"{OUT}/crowd_grains.m4a"], check=True)
json.dump({"t0": t0, "clips": clips, "src": src}, open(f"{OUT}/crowd_grains.json", "w"), indent=0)
counts = {k: len(v) for k, v in sorted(G.items())}
secs = {k: round(sum(len(g) for g in v) / SR, 1) for k, v in sorted(G.items())}
print(json.dumps(counts))
print(json.dumps(secs))
print("total", round(len(wav) / SR, 1), "s;", os.path.getsize(f"{OUT}/crowd_grains.m4a") // 1024, "KB")
