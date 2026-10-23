# Make the Scout Smash umpire and line-judge calls with Chatterbox 0.1.7 (Resemble AI, MIT), one voice set per venue.
# Nelson chose these voices on the A/B page (2026-10-23). Each voice clones a reference in ../voice-refs/, which is that venue's
# Kokoro voice (synthetic, Apache 2.0): no real person is cloned. The engine adds the stadium PA tail at run time (the calls bus),
# so the files stay dry. Chatterbox puts an inaudible Perth watermark in every output, to mark it as made by AI.
#
#   python make_calls_chatterbox.py <repo root> <cache dir> [venue ...]
#
# Each clip is cached as a WAV in <cache dir>/<venue>/, so a stopped run resumes where it stopped. A venue's sprite is written
# only when all its clips exist. A clip that comes out much longer or shorter than its words is made again (up to 3 tries).
import sys, os, time, numpy as np, soundfile as sf, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from calls_common import EN, FR, load, text, tidy, sprite

REPO, CACHE = sys.argv[1], sys.argv[2]
REFS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voice-refs')
OUT = os.path.join(REPO, 'smash/assets/audio/calls')
# the venues: the umpire's and the line judge's reference, the language. The settings are the ones Nelson heard.
VENUES = {'grass': ('grass', 'grass_line', 'en'), 'hard': ('hard', 'hard_line', 'en'), 'clay': ('clay', 'clay', 'fr'),
          'nyc': ('nyc', 'nyc_line', 'en'), 'carpet': ('carpet', 'grass_line', 'en')}
STYLE = {'umpire': dict(exaggeration=0.35, cfg_weight=0.5), 'line': dict(exaggeration=0.9, cfg_weight=0.3)}
names, clips = load(REPO)
dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
models = {}
def model(lang):
    if lang not in models:
        if lang == 'fr': from chatterbox.mtl_tts import ChatterboxMultilingualTTS as M
        else: from chatterbox.tts import ChatterboxTTS as M
        models[lang] = M.from_pretrained(device=dev)
    return models[lang]

for venue in (sys.argv[3:] or list(VENUES)):
    ump, line, lang = VENUES[venue]; L = FR if lang == 'fr' else EN; d = os.path.join(CACHE, venue); os.makedirs(d, exist_ok=True)
    t0 = time.time(); made = 0
    for clip in clips:
        path = os.path.join(d, clip + '.wav')
        if os.path.exists(path): continue
        txt, role = text(clip, L, names); m = model(lang); ref = os.path.join(REFS, (line if role == 'line' else ump) + '.flac')
        lo, hi = 0.25, 0.9 + 0.09 * len(txt)              # a sane length for these words
        for attempt in range(3):
            torch.manual_seed(1000 * attempt + len(clip))
            kw = dict(audio_prompt_path=ref, **STYLE[role])
            if lang == 'fr': kw['language_id'] = 'fr'
            a = tidy(m.generate(txt, **kw).cpu().numpy(), m.sr)
            if lo <= len(a) / m.sr <= hi: break
            print(f'  {venue}/{clip}: {len(a) / m.sr:.2f} s for "{txt}", trying again', flush=True)
        sf.write(path, a.astype(np.float32), m.sr); made += 1
        if made % 10 == 0: print(f'{venue}: {made} made, {(time.time() - t0) / made:.0f} s each', flush=True)
    items = [(c, sf.read(os.path.join(d, c + '.wav'))[0]) for c in clips]
    sr = sf.info(os.path.join(d, clips[0] + '.wav')).samplerate
    dur, size = sprite(OUT, venue, items, sr)
    print(f'{venue}: sprite {len(clips)} clips, {dur:.0f} s, {size / 1024:.0f} KB, {time.time() - t0:.0f} s', flush=True)
