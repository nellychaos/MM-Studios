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


def quietest(y, win=8.0):
    e = rms(y)
    w = int(win / 0.02)
    sm = np.convolve(e, np.ones(w) / w, mode="valid")
    i = int(np.argmin(sm[:len(sm)]))
    return y[i * FR:(i + w) * FR]


G = {}   # kind -> list of grains


def add(kind, grains, target, a=0.006, b=0.03):
    G.setdefault(kind, []).extend(norm(fade(g, a, b), target) for g in grains)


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
        add("clap", claps(y, max_n=6), 0.12, 0.002, 0.04)

# applause body: even windows from big crowds' applause, noise-like only (no announcer)
for fid, n in (("819358", 40), ("453726", 30), ("438391", 4), ("141250", 12), ("763814", 3)):
    y = load(fid)
    if y is None:
        continue
    got = 0
    for r in loud_runs(y, min_len=1.6, rel_db=-16):
        for g in steady(r, win=1.3, max_n=3, crest=2.8, step=0.4):
            if got < n and airy(g) > 0.1:
                add("apl" if fid != "141250" else "aplc", [g], 0.10, 0.1, 0.3)
                got += 1
    print("apl", fid, got)

# murmur: big rooms and stands, even windows only
for fid, n in (("819358", 16), ("575763", 10), ("452483", 6), ("852099", 4), ("853576", 6), ("260123", 3), ("141250", 6)):
    y = load(fid)
    if y is not None:
        add("mur", steady(y, win=1.8, max_n=n, crest=2.4), 0.05, 0.3, 0.45)

# reactions
for kind, ids, tgt in (("ooh", ("324890",), 0.10), ("aah", ("324896",), 0.10),
                       ("gasp", ("763868", "763869", "763870", "763871", "763873", "763874", "333412"), 0.10),
                       ("sigh", ("25283", "25281", "25282", "763809", "763810", "333385"), 0.08),
                       ("laugh", ("763837", "763843", "763844", "763845", "333400"), 0.07),
                       ("cheer", ("763830", "752709"), 0.10)):
    for fid in ids:
        y = load(fid)
        if y is None:
            continue
        ts = takes(y, min_len=0.4) if kind in ("ooh", "aah", "sigh") else [y]
        add(kind, [t[:int(SR * 3.5)] for t in ts], tgt, 0.01, 0.25)
y = load("763829")   # a large cheer: the first 3 s, before the whistles
if y is not None:
    add("cheer", [y[:int(SR * 3.0)]], 0.10, 0.01, 0.4)

# room tone: the quietest stretch of the real tennis crowd and of the cricket ground
for kind, fid in (("room_tennis", "819358"), ("room_cricket", "575763")):
    y = load(fid)
    if y is not None:
        add(kind, [quietest(y, 8.0)], 0.02, 0.3, 0.3)

# pack: 60 ms of silence between grains; t0 = the first sample above the engine's threshold
gap = np.zeros(int(SR * 0.06), np.float32)
parts, clips, t = [np.zeros(int(SR * 0.1), np.float32)], {}, 0.1
for kind in sorted(G):
    for k, g in enumerate(G[kind]):
        clips[f"{kind}_{k:02d}"] = [round(t, 4), round(len(g) / SR, 4)]
        parts += [g, gap]
        t += (len(g) + len(gap)) / SR
wav = np.concatenate(parts)
first = int(np.argmax(np.abs(wav) > 0.02))
t0 = round(first / SR, 4)
os.makedirs(OUT, exist_ok=True)
sf.write(f"{OUT}/crowd_grains.wav", wav, SR)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{OUT}/crowd_grains.wav", "-ac", "1", "-c:a", "aac", "-b:a", "48k",
                f"{OUT}/crowd_grains.m4a"], check=True)
json.dump({"t0": t0, "clips": clips}, open(f"{OUT}/crowd_grains.json", "w"), indent=0)
counts = {k: len(v) for k, v in sorted(G.items())}
secs = {k: round(sum(len(g) for g in v) / SR, 1) for k, v in sorted(G.items())}
print(json.dumps(counts))
print(json.dumps(secs))
print("total", round(len(wav) / SR, 1), "s;", os.path.getsize(f"{OUT}/crowd_grains.m4a") // 1024, "KB")
