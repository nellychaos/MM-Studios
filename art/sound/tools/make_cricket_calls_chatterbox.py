# Make the Scout Sixes umpire and appeal calls with Chatterbox 0.1.7 (Resemble AI, MIT), one sprite per ground.
# Nelson (2026-10-24): the "Howzat, out" was cheesy. The appeal is now a short, real-sounding "Howzat?" from a small group of
# close fielders (the keeper first, a second fielder just after, further away), and the umpire is calm. No cartoon delivery.
# Each voice clones a reference in ../voice-refs/ (Kokoro voices, synthetic, Apache 2.0): no real person is cloned. The engine
# adds the stadium PA tail at run time (the calls bus). Chatterbox puts an inaudible Perth watermark in every output.
#
#   python make_cricket_calls_chatterbox.py <repo root> <cache dir> [ground ...]
#
# Output: art/sound/sixes/calls/<ground>.m4a and .json, copied to sixes/prototype/assets/audio/calls/. The clip names are the
# ones the Sixes bank already says (appeal_howzat_0, appeal_howzat_1, ump_out, ...). Each take is cached, so a run resumes.
import sys, os, shutil, numpy as np, soundfile as sf, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from calls_common import tidy, sprite

REPO, CACHE = sys.argv[1], sys.argv[2]
REFS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voice-refs')
# the ground's umpire and its two close fielders (the keeper first)
GROUNDS = {'nw8': ('nw8', ['grass_line', 'hard_line']), 'mcg': ('hard', ['hard_line', 'grass_line']), 'kolkata': ('kolkata', ['kolkata_f', 'kolkata'])}
UMPIRE = [('ump_out', 'Out.'), ('ump_not_out', 'Not out.'), ('ump_four', 'Four.'), ('ump_six', 'Six.'), ('ump_wide', 'Wide ball.'),
          ('ump_no_ball', 'No ball.'), ('ump_over', 'Over.'), ('ump_play', 'Play.')]
APPEAL = [('appeal_howzat_0', 'Howzat?'), ('appeal_howzat_1', "How's that?")]
CALM = dict(exaggeration=0.25, cfg_weight=0.5)      # the umpire: calm, even
SHOUT = dict(exaggeration=0.5, cfg_weight=0.4)      # a fielder: an honest appeal, not a cartoon
dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
from chatterbox.tts import ChatterboxTTS
m = ChatterboxTTS.from_pretrained(device=dev); SR = m.sr

def take(ground, name, txt, ref, style, lo, hi):
    """one cached take; made again (up to 3 tries) when its length does not fit the words"""
    path = os.path.join(CACHE, ground, f'{name}__{ref}.wav')
    if os.path.exists(path): return sf.read(path)[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for attempt in range(3):
        torch.manual_seed(1000 * attempt + len(name) + len(ref))
        a = tidy(m.generate(txt, audio_prompt_path=os.path.join(REFS, ref + '.flac'), **style).cpu().numpy(), SR)
        if lo <= len(a) / SR <= hi: break
        print(f'  {ground}/{name} ({ref}): {len(a) / SR:.2f} s, trying again', flush=True)
    sf.write(path, a.astype(np.float32), SR); return a

def far(a, fc=3200):  # a voice further off: duller (12 dB per octave above fc)
    X = np.fft.rfft(a); f = np.fft.rfftfreq(len(a), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 4), len(a))

for ground in (sys.argv[3:] or list(GROUNDS)):
    ump, fielders = GROUNDS[ground]; items = []
    for name, txt in APPEAL:
        lead = take(ground, name, txt, fielders[0], SHOUT, 0.3, 1.4)
        second = far(take(ground, name, txt, fielders[1], SHOUT, 0.3, 1.4))
        off = int((0.06 + 0.05 * (len(name) % 2)) * SR)  # the second fielder 60-110 ms behind
        mix = np.zeros(max(len(lead), off + len(second))); mix[:len(lead)] += lead; mix[off:off + len(second)] += 0.6 * second
        items.append((name, mix * 10 ** (-1 / 20) / np.max(np.abs(mix))))
    for name, txt in UMPIRE: items.append((name, take(ground, name, txt, ump, CALM, 0.25, 1.4)))
    out = os.path.join(REPO, 'art/sound/sixes/calls'); dur, size = sprite(out, ground, items, SR)
    game = os.path.join(REPO, 'sixes/prototype/assets/audio/calls'); os.makedirs(game, exist_ok=True)
    for ext in ('.m4a', '.json'): shutil.copy(os.path.join(out, ground + ext), os.path.join(game, ground + ext))
    print(f'{ground}: {len(items)} calls, {dur:.1f} s, {size / 1024:.0f} KB', flush=True)
