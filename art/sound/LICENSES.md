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
