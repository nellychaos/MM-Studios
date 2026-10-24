# Shared by make_calls.py (Kokoro) and make_calls_chatterbox.py: the call text, the clip list and the sprite builder.
# The clip list comes from smash/audio.js (SmashAudio.callNames), and the opponents from smash/config.js, so they stay in step.
import os, json, subprocess, numpy as np, soundfile as sf

EN = {'pts': ['love', 'fifteen', 'thirty', 'forty'], 'all': '{} all.', 'deuce': 'Deuce.', 'adv': 'Advantage, {}.', 'game': 'Game, {}.',
      'set': 'Game and set, {}.', 'match': 'Game, set and match, {}.', 'tiebreak': 'Tiebreak.', 'let': 'Let.', 'quiet': 'Quiet, please.',
      'out': 'Out!', 'fault': 'Fault!', 'tb_all': '{} all.', 'num': 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen'.split()}
FR = {'pts': ['zéro', 'quinze', 'trente', 'quarante'], 'all': '{} A.', 'deuce': 'Égalité.', 'adv': 'Avantage, {}.', 'game': 'Jeu, {}.',
      'set': 'Jeu et set, {}.', 'match': 'Jeu, set et match, {}.', 'tiebreak': 'Jeu décisif.', 'let': 'Let.', 'quiet': "Silence, s'il vous plaît.",
      'out': 'Faute !', 'fault': 'Faute !', 'tb_all': '{} partout.', 'num': 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze'.split()}

def node(repo, js):
    return json.loads(subprocess.run(['node', '-e', js], cwd=repo, capture_output=True, text=True, check=True).stdout)

def load(repo):
    """the opponents' surnames and the clip list, from the game's own files"""
    opp = node(repo, "const C=require('./smash/config.js');const o={};for(const[k,v]of Object.entries(C.opponents))if(!v.machine)o[k]=v.name.split(' ').pop();console.log(JSON.stringify(o))")
    clips = node(repo, f"console.log(JSON.stringify(require('./smash/audio.js').SmashAudio.callNames({json.dumps(list(opp))}.concat('scout'))))")
    return dict(opp, scout='Scout'), clips

def text(clip, L, names):
    """the words of a call, and who says it ('umpire' or 'line')"""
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

def tidy(a, sr):
    """trim the silence at both ends, a short fade out, peak at -1 dBFS"""
    a = np.asarray(a, dtype=np.float64).reshape(-1)
    on = np.where(np.abs(a) > 0.01 * np.max(np.abs(a)) * 3)[0]
    a = a[max(0, on[0] - int(0.01 * sr)): on[-1] + int(0.06 * sr)]
    n = int(0.03 * sr); a[-n:] *= np.linspace(1, 0, n)
    return a * 10 ** (-1 / 20) / np.max(np.abs(a))

GAP = 0.12  # silence between clips in a sprite

def sprite(out_dir, venue, items, sr):
    """one AAC sprite per venue plus its index ({ t0, clips: { clip: [start, length] } }), the format MMStudiosAudio.sprite() reads"""
    os.makedirs(out_dir, exist_ok=True)
    parts, index, t = [np.zeros(int(GAP * sr))], {}, GAP
    for clip, a in items:
        index[clip] = [round(t, 4), round(len(a) / sr, 4)]
        parts += [a, np.zeros(int(GAP * sr))]; t += len(a) / sr + GAP
    x = np.concatenate(parts)                                      # a lead of silence, so the first clip is never cut by the codec
    first = np.where(np.abs(x) > 0.02)[0][0] / sr                  # the engine measures the same point on the decoded file
    wav = os.path.join(out_dir, venue + '.wav'); sf.write(wav, x.astype(np.float32), sr)
    m4a = wav[:-4] + '.m4a'
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac_at', '-b:a', '24k', '-ac', '1', '-movflags', '+faststart', m4a], check=True)
    os.remove(wav)
    json.dump({'t0': round(first, 4), 'clips': index}, open(os.path.join(out_dir, venue + '.json'), 'w'), separators=(',', ':'))
    return len(x) / sr, os.path.getsize(m4a)
