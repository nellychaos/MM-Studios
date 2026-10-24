# Make the Scout Smash umpire and line-judge calls with Kokoro (Apache 2.0), one voice set per venue (the first set, 2026-10-22).
# Since 2026-10-23 the game ships the Chatterbox set (make_calls_chatterbox.py); this stays to make the voice references.
#
#   python make_calls.py <kokoro dir with kokoro-v1.0.onnx and voices-v1.0.bin> <espeak dir> <repo root>
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from calls_common import EN, FR, load, text, tidy, sprite
from kokoro_onnx import Kokoro, EspeakConfig

KDIR, EDIR, REPO = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = os.path.join(REPO, 'smash/assets/audio/calls')
# the venues: the chair umpire, the line judge, the language
VENUES = {
    'grass': {'umpire': 'bf_isabella', 'line': 'bm_george', 'lang': 'en-gb'},   # London SW19
    'hard':  {'umpire': 'bm_fable', 'line': 'bm_lewis', 'lang': 'en-gb'},       # Melbourne (the line voice plays the electronic line calls)
    'clay':  {'umpire': 'ff_siwis', 'line': 'ff_siwis', 'lang': 'fr-fr'},       # Paris, in French
    'nyc':   {'umpire': 'af_heart', 'line': 'am_michael', 'lang': 'en-us'},     # New York, American English
    'carpet': {'umpire': 'bf_emma', 'line': 'bm_daniel', 'lang': 'en-gb'},      # Stockholm: English (Kokoro has no Swedish voice)
}
names, clips = load(REPO)
k = Kokoro(os.path.join(KDIR, 'kokoro-v1.0.onnx'), os.path.join(KDIR, 'voices-v1.0.bin'),
           espeak_config=EspeakConfig(lib_path=os.path.join(EDIR, 'libespeak-ng.dylib'), data_path=os.path.join(EDIR, 'espeak-ng-data')))
for venue, V in VENUES.items():
    L = FR if V['lang'].startswith('fr') else EN
    items = []
    for clip in clips:
        txt, role = text(clip, L, names)
        a, sr = k.create(txt, voice=V[role], speed=1.08 if role == 'line' else 0.95, lang=V['lang'])
        items.append((clip, tidy(a, sr)))
    dur, size = sprite(OUT, venue, items, sr)
    print(venue, len(clips), 'clips', f'{dur:.0f} s', f'{size / 1024:.0f} KB')
