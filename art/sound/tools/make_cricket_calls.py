# Make the Scout Sixes umpire and appeal calls with Kokoro (Apache 2.0), one voice per ground, as one sprite per ground:
# art/sound/sixes/calls/<ground>.m4a with its index <ground>.json ({ t0, clips: { clip: [start, length] } }), the format
# MMStudiosAudio.sprite() reads. The Sixes session copies them into its own assets.
#
#   python make_cricket_calls.py <kokoro dir> <espeak dir> <repo root>
import sys, os, json, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro, EspeakConfig

KDIR, EDIR, REPO = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = os.path.join(REPO, 'art/sound/sixes/calls')
GROUNDS = {  # the umpire's voice per ground; the fielders' appeal is one voice everywhere
    'kolkata': {'umpire': 'hm_omega', 'lang': 'en-us'},   # a Hindi voice reading English
    'nw8': {'umpire': 'bm_daniel', 'lang': 'en-gb'},      # London NW8
    'mcg': {'umpire': 'bm_fable', 'lang': 'en-gb'},       # Melbourne
}
APPEAL = {'voice': 'bm_lewis', 'lang': 'en-gb'}
CLIPS = {
    'appeal_howzat_0': ('Howzat!', 'appeal', 1.0), 'appeal_howzat_1': ('Howzaaat!', 'appeal', 0.9),
    'ump_out': ('Out.', 'umpire', 0.95), 'ump_not_out': ('Not out.', 'umpire', 0.95), 'ump_four': ('Four.', 'umpire', 0.95),
    'ump_six': ('Six!', 'umpire', 0.95), 'ump_wide': ('Wide.', 'umpire', 0.95), 'ump_no_ball': ('No ball!', 'umpire', 1.0),
    'ump_over': ('Over.', 'umpire', 0.95), 'ump_play': ('Play.', 'umpire', 0.95),
}
GAP = 0.12
k = Kokoro(os.path.join(KDIR, 'kokoro-v1.0.onnx'), os.path.join(KDIR, 'voices-v1.0.bin'),
           espeak_config=EspeakConfig(lib_path=os.path.join(EDIR, 'libespeak-ng.dylib'), data_path=os.path.join(EDIR, 'espeak-ng-data')))
os.makedirs(OUT, exist_ok=True)
for ground, G in GROUNDS.items():
    parts, index, t, sr = [], {}, 0.0, 24000
    for clip, (txt, role, speed) in CLIPS.items():
        voice, lang = (G['umpire'], G['lang']) if role == 'umpire' else (APPEAL['voice'], APPEAL['lang'])
        a, sr = k.create(txt, voice=voice, speed=speed, lang=lang)
        a = np.asarray(a, dtype=np.float64); on = np.where(np.abs(a) > 0.01)[0]
        a = a[max(0, on[0] - int(0.01 * sr)): on[-1] + int(0.06 * sr)]
        n = int(0.03 * sr); a[-n:] *= np.linspace(1, 0, n); a *= 10 ** (-1 / 20) / np.max(np.abs(a))
        index[clip] = [round(t + GAP, 4), round(len(a) / sr, 4)]
        parts += [a, np.zeros(int(GAP * sr))]; t += len(a) / sr + GAP
    x = np.concatenate([np.zeros(int(GAP * sr))] + parts)
    first = np.where(np.abs(x) > 0.02)[0][0] / sr
    wav = os.path.join(OUT, ground + '.wav'); sf.write(wav, x.astype(np.float32), sr)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac_at', '-b:a', '24k', '-ac', '1', '-movflags', '+faststart', wav[:-4] + '.m4a'], check=True)
    os.remove(wav)
    json.dump({'t0': round(first, 4), 'clips': index}, open(os.path.join(OUT, ground + '.json'), 'w'), separators=(',', ':'))
    print(ground, len(CLIPS), 'clips', f'{len(x) / sr:.1f} s', f"{os.path.getsize(wav[:-4] + '.m4a') / 1024:.0f} KB")
