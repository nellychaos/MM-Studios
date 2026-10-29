# Audio realism pass: sources and licences

Branch `audio-realism`, 2026-10-29. Effects and crowd only; voices are unchanged (they move to ElevenLabs later).
Every source below was downloaded as Freesound's public HQ preview. Each licence was read on the sound's own Freesound page on 2026-10-29. All are Creative Commons 0 (public domain dedication: commercial use allowed, no attribution required). Credits are listed anyway. Older files keep their entries in `SOURCES.md`.

Processing (`art/sound/tools/realism.py`): 40 Hz high-pass, mono, AAC .m4a. One-shots trimmed and peak-normalised (hits -1 dBFS, blocks -3). Applause and swells peak -6/-4 dBFS with fades. Beds are equal-power crossfaded (2 s) seamless loops at -16 LUFS integrated (64 kbps; the Sixes beds 48 kbps).

| Shipped file(s) | Freesound source | Author | Licence | URL | Part used |
|---|---|---|---|---|---|
| `smash/assets/audio/court_match.m4a` | tennis match.wav (#114052) | huubjeroen | CC0 1.0 | https://freesound.org/s/114052/ | 54-70 s, between rallies |
| `smash/assets/audio/court_clay.m4a` | claycourt_edited.wav (#479289) | itsadrizzit | CC0 1.0 | https://freesound.org/s/479289/ | 20-46 s |
| `smash/assets/audio/hit_volley_4..11.m4a` | TENNIS VOLLEY and CROWD CHEER.aif (#490341) | muse88 | CC0 1.0 | https://freesound.org/s/490341/ | eight volleys, 21.1-25.5 s |
| `core/audio/shared/crowd_applause_tennis_0..1.m4a` | G28-31-Large Crowd Applauds Tennis.wav (#438391) | craigsmith | CC0 1.0 | https://freesound.org/s/438391/ | 0-7 s, 6.5-14 s |
| `sixes/prototype/assets/audio/bat_willow_0..5.m4a` | Cricket ball bouncing on a bat.wav (#594342) | GH0STY_XD | CC0 1.0 | https://freesound.org/s/594342/ | the six firmest strikes |
| `sixes/prototype/assets/audio/bat_block_0..3.m4a` (replaced) | same (#594342) | GH0STY_XD | CC0 1.0 | https://freesound.org/s/594342/ | four soft strikes |
| `sixes/prototype/assets/audio/stumps_3..6.m4a` | Planks Clattering (#478238) | Fission9 | CC0 1.0 | https://freesound.org/s/478238/ | four clatters |
| `sixes/prototype/assets/audio/stumps_7.m4a` | Wood - Wood on wood 1 stereo (#386228) | ldezem | CC0 1.0 | https://freesound.org/s/386228/ | whole file |
| `sixes/prototype/assets/audio/ground_bed.m4a` | Cricket Ground Ambience (#575763) | rupertcole | CC0 1.0 | https://freesound.org/s/575763/ | 90-114 s |
| `core/audio/shared/crowd_cricket_bed.m4a` | Cricket (Sport) (#141249) | OroborosNZ | CC0 1.0 | https://freesound.org/s/141249/ | 4-26 s |
| `core/audio/shared/crowd_swell_0..1.m4a` | Mexican Wave (#141254) | OroborosNZ | CC0 1.0 | https://freesound.org/s/141254/ | 10-18 s, 40-48 s |

Looked at and not used: #366780 (cricket ball hitting bat, DanielRousseau), #835231 (Keswick cricket match, Sound-Art-UK) and #655759 (Elsje_) are CC BY-NC, not commercial-safe. #345692 "MICHAEL_HUSSEY_SIX1" is marked CC0 but looks like a broadcast recording, so it is a rights risk. No CC0 recording of real cricket stumps and bails was found; the stumps are real wood clatters. A real stumps recording (or a Sonniss GDC library) is the next upgrade.

## v3 changes (checked 2026-10-29)

No new sources. Every file below comes from Freesound sources already listed above, with the same licences.

- Speech removed: `crowd_cricket_bed` was cut from 141249, which has player calls in it ("No", "Yep", "Wait"). It is now cut from 575763 at 100-124 s. 141249 is no longer used.
- `crowd_applause_tennis_0` (438391) loses its first 0.6 s, where a voice starts.
- `court_clay` is re-cut from 479289 at 20-40 s, because 115 s onwards has speech. `ground_bed` is re-cut from 575763 at 200-224 s.
- The isolated studio reactions are gone. `crowd_ooh_0..3`, `crowd_gasp_0` and `crowd_groan_0..2` are now real crowd reactions recorded in a venue, cut from 141254 (stadium crowd) and 114052 (tennis match crowd).
- Broadcast distance: all crowd and bed files go through HPF 120 Hz, LPF 2.4 kHz, a high shelf of -5 dB at 3.5 kHz and a small room echo. See `art/sound/tools/distance_v3.py`.
- Every crowd and bed file was checked with faster-whisper (small), and none has intelligible speech.

## v4 changes (checked 2026-10-29)

No new sources. Every crowd and bed file is re-processed from the same cuts with `art/sound/tools/distance_v4.py`: a fast compressor to soften transients, then a steeper low-pass (cricket 1.7 kHz, tennis 2 kHz, shared crowd 1.85 kHz), a gentle high shelf and a wider room echo. Every file was checked again with faster-whisper (small), and none has intelligible speech.

## v5 changes (checked 2026-10-29)

No new sources. v4 is undone. Crowd and bed files go back to the v3 chain with small tweaks, applied by `art/sound/tools/distance_v5.py`:
- High cut at 2.2 kHz for the cricket beds, and 2.3 kHz for the tennis and shared files.
- Very light peak softening (ratio 1.6 above -10 dB), on the cricket beds only.
- Same reverb as v3.

The strike takes (Smash hits, Sixes willow and block) get +1.8 dB of presence around 3.2 kHz with their peaks kept where they were, via `art/sound/tools/presence_v5.sh`. In the game banks they play +1.3 dB louder.

Every file was checked again with faster-whisper (small), and none has intelligible speech.

## v6 bat contact (checked 2026-10-29)

| File | Source | Author | URL | Licence |
|---|---|---|---|---|
| sixes `bat_middle_0..5`, `bat_toe_0..3`, `bat_edge_0..3` | kids cricket game, neighbourhood park (real bat on ball) | kyles | https://freesound.org/s/451446/ | CC0 1.0 |
| crack layer in `bat_middle_*` (about -10 dB) | Hitting baseball w. wooden bat | CGEffex | https://freesound.org/s/93136/ | CC BY 4.0 (credit: CGEffex) |

The takes are cut and shaped with `art/sound/tools/bat_v6.py`. Middle: a body lift at 280 Hz, a crack lift at 1.8 kHz, a short wood ring and the wooden-bat crack layer. Toe: low-passed at 2.2 kHz, short, with a clunk at 520 Hz. Edge: high-passed at 1.4 kHz, a short tick with its pitch raised. The v5 presence lift is not used on these. `bat_willow_*` (594342, a ball bouncing on a bat) is removed.

Checked but not used:
- 594342 (already used for `bat_block`).
- 83188, which is too quiet.
- Baseball takes 860786, 851452 and 157021.
- Freesound search results for "cricket" and "cricket nets", which are mostly insects.
- Sonniss GDC bundles were not checked this round (they are multi-GB downloads). BBC Sound Effects was not used because it is not commercial-safe.

Every take was checked with faster-whisper (small), and none has intelligible speech.
