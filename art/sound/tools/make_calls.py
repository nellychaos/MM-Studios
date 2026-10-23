# Make the Scout Smash umpire and line-judge calls with Kokoro (Apache 2.0), one voice set per venue.
# Run locally only: the model never ships, only the clips it makes. Output: one sprite per venue,
# smash/assets/audio/calls/<venue>.m4a, with its index <venue>.json ({ t0, clips: { clip: [start, length] } }).
#
#   python make_calls.py <kokoro dir with kokoro-v1.0.onnx and voices-v1.0.bin> <espeak dir> <repo root>
#
# The clip list comes from smash/audio.js (SmashAudio.callNames), and the opponents from smash/config.js, so they stay in step.
import sys, os, json, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro, EspeakConfig

KDIR, EDIR, REPO = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = os.path.join(REPO, 'smash/assets/audio/calls')

# the venues: the chair umpire, the line judge, the language (Nelson's picks for SW19, Melbourne and Paris, 2026-10-23;
# New York and Stockholm are the sound session's picks, for Nelson to hear)
VENUES = {
    'grass': {'umpire': 'bf_isabella', 'line': 'bm_george', 'lang': 'en-gb'},   # London SW19
    'hard':  {'umpire': 'bm_fable', 'line': 'bm_lewis', 'lang': 'en-gb'},       # Melbourne (the line voice plays the electronic line calls)
    'clay':  {'umpire': 'ff_siwis', 'line': 'ff_siwis', 'lang': 'fr-fr'},       # Paris, in French
    'nyc':   {'umpire': 'af_heart', 'line': 'am_michael', 'lang': 'en-us'},     # New York, American English
    'carpet': {'umpire': 'bf_emma', 'line': 'bm_daniel', 'lang': 'en-gb'},      # Stockholm: English, as at the indoor events (Kokoro has no Swedish voice)
}
EN = {'pts': ['love', 'fifteen', 'thirty', 'forty'], 'all': '{} all.', 'deuce': 'Deuce.', 'adv': 'Advantage, {}.', 'game': 'Game, {}.',
      'set': 'Game and set, {}.', 'match': 'Game, set and match, {}.', 'tiebreak': 'Tiebreak.', 'let': 'Let.', 'quiet': 'Quiet, please.',
      'out': 'Out!', 'fault': 'Fault!', 'tb_all': '{} all.', 'num': 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen'.split()}
FR = {'pts': ['zéro', 'quinze', 'trente', 'quarante'], 'all': '{} A.', 'deuce': 'Égalité.', 'adv': 'Avantage, {}.', 'game': 'Jeu, {}.',
      'set': 'Jeu et set, {}.', 'match': 'Jeu, set et match, {}.', 'tiebreak': 'Jeu décisif.', 'let': 'Let.', 'quiet': "Silence, s'il vous plaît.",
      'out': 'Faute !', 'fault': 'Faute !', 'tb_all': '{} partout.', 'num': 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze'.split()}

def node(js):
    return json.loads(subprocess.run(['node', '-e', js], cwd=REPO, capture_output=True, text=True, check=True).stdout)
opp = node("const C=require('./smash/config.js');const o={};for(const[k,v]of Object.entries(C.opponents))if(!v.machine)o[k]=v.name.split(' ').pop();console.log(JSON.stringify(o))")
names = dict(opp, scout='Scout')
clips = node(f"console.log(JSON.stringify(require('./smash/audio.js').SmashAudio.callNames({json.dumps(list(opp))}.concat('scout'))))")

def text(clip, L):
    p = clip.split('_')
    if clip == 'line_out': return L['out'], 'line'
    if clip == 'line_fault': return L['fault'], 'line'
    k = p[1]
    if k in ('let', 'deuce', 'tiebreak', 'quiet'): return L[k], 'umpire'
    if k in ('adv', 'game', 'set', 'match'): return L[k].format(names[p[2]]), 'umpire'
    if k == 'name': return names[p[2]] + '.', 'umpire'
    if k == 'sc':  # the server's score first
        a, b = int(p[2]), int(p[3])
        return (L['all'].format(L['pts'][a].capitalize()) if a == b else f"{L['pts'][a].capitalize()}, {L['pts'][b]}."), 'umpire'
    if k == 'tb':
        h = int(p[2])
        if p[3] == 'all': return L['tb_all'].format(L['num'][h].capitalize()), 'umpire'
        return f"{L['num'][h].capitalize()}, {L['num'][int(p[3])]}.", 'umpire'
    raise ValueError(clip)

k = Kokoro(os.path.join(KDIR, 'kokoro-v1.0.onnx'), os.path.join(KDIR, 'voices-v1.0.bin'),
           espeak_config=EspeakConfig(lib_path=os.path.join(EDIR, 'libespeak-ng.dylib'), data_path=os.path.join(EDIR, 'espeak-ng-data')))
GAP = 0.12  # silence between clips in a sprite
for venue, V in VENUES.items():
    L = FR if V['lang'].startswith('fr') else EN
    os.makedirs(OUT, exist_ok=True)
    parts, index, t = [], {}, 0.0
    for clip in clips:
        txt, role = text(clip, L)
        a, sr = k.create(txt, voice=V[role], speed=1.08 if role == 'line' else 0.95, lang=V['lang'])
        a = np.asarray(a, dtype=np.float64)
        on = np.where(np.abs(a) > 0.01)[0]                       # trim the silence the model leaves at both ends
        a = a[max(0, on[0] - int(0.01 * sr)): on[-1] + int(0.06 * sr)]
        n = int(0.03 * sr); a[-n:] *= np.linspace(1, 0, n)
        a *= 10 ** (-1 / 20) / np.max(np.abs(a))
        index[clip] = [round(t, 4), round(len(a) / sr, 4)]
        parts += [a, np.zeros(int(GAP * sr))]; t += len(a) / sr + GAP
    x = np.concatenate([np.zeros(int(GAP * sr))] + parts)        # a lead of silence, so the first clip is never cut by the codec
    for c in index: index[c][0] = round(index[c][0] + GAP, 4)
    first = np.where(np.abs(x) > 0.02)[0][0] / sr                # the engine measures the same point on the decoded file
    wav = os.path.join(OUT, venue + '.wav'); sf.write(wav, x.astype(np.float32), sr)
    m4a = wav[:-4] + '.m4a'
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac_at', '-b:a', '24k', '-ac', '1', '-movflags', '+faststart', m4a], check=True)
    os.remove(wav)
    json.dump({'t0': round(first, 4), 'clips': index}, open(os.path.join(OUT, venue + '.json'), 'w'), separators=(',', ':'))
    print(venue, len(clips), 'clips', f'{len(x) / sr:.0f} s', f'{os.path.getsize(m4a) / 1024:.0f} KB')
