"""French umpire samples with Kyutai TTS 1.6B en_fr (weights CC-BY 4.0; code from kyutai-labs, MIT).
Same setup as kyutai-labs scripts/tts_mlx.py, but the model loads once for every line and voice.
usage: make_voice_kyutai.py <out_dir>"""
import json, os, sys
import mlx.core as mx, numpy as np, sentencepiece, sphn
from moshi_mlx import models
from moshi_mlx.models.tts import DEFAULT_DSM_TTS_REPO, DEFAULT_DSM_TTS_VOICE_REPO, TTSModel
from moshi_mlx.utils.loaders import hf_get

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
VOICES = {"fabien": "unmute-prod-website/fabieng-enhanced-v2.wav",          # Kyutai's own recording, CC0
          "dev": "unmute-prod-website/developpeuse-3.wav",                   # Kyutai's own recording, CC0
          "cml1406": "cml-tts/fr/1406_1028_000009-0003_enhanced.wav"}         # CML-TTS, CC-BY 4.0
LINES = [("15_0", "Quinze zéro."), ("30_a", "Trente A."), ("egalite", "Égalité."), ("avantage", "Avantage Scout."),
         ("jeu", "Jeu Scout."), ("faute", "Faute."), ("let", "Let. Première balle."),
         ("silence", "Silence, s'il vous plaît. Merci."), ("match", "Jeu, set et match, Scout.")]

repo = DEFAULT_DSM_TTS_REPO
raw = json.load(open(hf_get("config.json", repo)))
lm_config = models.LmConfig.from_config_dict(raw)
lm_config.transformer.max_seq_len = lm_config.transformer.context
model = models.Lm(lm_config); model.set_dtype(mx.bfloat16)
model.load_pytorch_weights(str(hf_get(raw.get("moshi_name", "model.safetensors"), repo)), lm_config, strict=True)
tok = sentencepiece.SentencePieceProcessor(str(hf_get(raw["tokenizer_name"], repo)))
mimi = models.mimi.Mimi(models.mimi_202407(lm_config.generated_codebooks))
mimi.load_pytorch_weights(str(hf_get(raw["mimi_name"], repo)), strict=True)
tts = TTSModel(model, mimi, tok, voice_repo=DEFAULT_DSM_TTS_VOICE_REPO, temp=0.6, cfg_coef=1, max_padding=8,
               initial_padding=2, final_padding=2, padding_bonus=0, raw_config=raw)
cfg_cond = None
if tts.valid_cfg_conditionings:
    cfg_cond = tts.cfg_coef; tts.cfg_coef = 1.0; no_text = no_prefix = False
else:
    no_text = no_prefix = True

for vid, vpath in VOICES.items():
    attrs = [tts.make_condition_attributes([tts.get_voice_path(vpath)], cfg_cond)]
    for k, (name, text) in enumerate(LINES):
        mx.random.seed(1000 + k)
        pcm = []
        def on_frame(f):
            if (f == -1).any(): return
            pcm.append(np.array(mx.clip(tts.mimi.decode_step(f[:, :, None])[0, 0], -1, 1)))
        tts.generate([tts.prepare_script([text])], attrs, cfg_is_no_prefix=no_prefix, cfg_is_no_text=no_text, on_frame=on_frame)
        sphn.write_wav(f"{OUT}/{vid}__{name}.wav", np.concatenate(pcm, -1), tts.mimi.sample_rate)
    print(vid, "done", flush=True)
