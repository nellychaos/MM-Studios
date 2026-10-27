"""Make voice samples with Qwen3-TTS VoiceDesign (Apache 2.0).

usage: make_voice_qwen.py <specs/voice_v2_qwen.json> <out_dir> [mode]
mode "lines": one generation per line, the same seed for the voice.
mode "read":  one generation for all lines (one reading), cut at the pauses.
"""
import json, sys, os
import numpy as np
import mlx.core as mx
from mlx_audio.audio_io import write as _write
from mlx_audio.tts.utils import load_model

MODEL = os.environ["QWEN_MODEL"]
spec = json.load(open(sys.argv[1]))
out = sys.argv[2]
mode = sys.argv[3] if len(sys.argv) > 3 else "lines"
os.makedirs(out, exist_ok=True)
model = load_model(model_path=MODEL)
SR = model.sample_rate


def gen(text, instruct, lang, seed):
    mx.random.seed(seed)
    parts = [np.array(r.audio) for r in model.generate(
        text=text, instruct=instruct, lang_code=lang, split_pattern=" ")]
    return np.concatenate(parts).astype(np.float32)


def cut(wav, n):
    """Cut one reading into n lines at the n-1 longest pauses."""
    hop = int(SR * 0.01)
    env = np.array([np.sqrt(np.mean(wav[i:i + hop] ** 2)) for i in range(0, len(wav) - hop, hop)])
    quiet = env < max(env.max() * 0.03, 1e-4)
    gaps, s = [], None
    for i, q in enumerate(quiet):
        if q and s is None:
            s = i
        if not q and s is not None:
            if s > 0:
                gaps.append((i - s, s, i))
            s = None
    gaps = sorted(sorted(gaps, reverse=True)[:n - 1], key=lambda g: g[1])
    edges = [0] + [((a + b) // 2) * hop for _, a, b in gaps] + [len(wav)]
    return [wav[edges[k]:edges[k + 1]] for k in range(len(edges) - 1)]


def trim(w):
    a = np.abs(w)
    thr = max(a.max() * 0.02, 1e-4)
    idx = np.where(a > thr)[0]
    if len(idx) == 0:
        return w
    s = max(idx[0] - int(SR * 0.03), 0)
    e = min(idx[-1] + int(SR * 0.12), len(w))
    return w[s:e]


for voice in spec["voices"]:
    vid, ins, lang, seed = voice["id"], voice["instruct"], voice["lang"], voice.get("seed", 7)
    lines = voice["lines"]
    if mode == "read" and len(lines) > 1:
        wav = gen(" ".join(t for _, t in lines), ins, lang, seed)
        _write(f"{out}/{vid}__reading.wav", wav, SR, format="wav")
        clips = cut(wav, len(lines))
    else:
        clips = [gen(t, ins, lang, seed) for _, t in lines]
    for (name, _), w in zip(lines, clips):
        _write(f"{out}/{vid}__{name}.wav", trim(w), SR, format="wav")
    print(vid, "done", len(clips), flush=True)
