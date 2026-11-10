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

## v8 bat contact (checked 2026-10-29)

Replaces the v6 bat takes. Freesound 451446 (kids' park game) and the 93136 baseball crack layer are no longer used in any shipped file.

| File | Source | Author | URL | Licence |
|---|---|---|---|---|
| sixes `bat_middle_0..3`, `bat_toe_0..1`, `bat_block_0`, `bat_edge_thick_0..1`, `bat_edge_thin_0..1` | Cricket (Sport), a real nets session (XY stereo, Melbourne) | OroborosNZ | https://freesound.org/s/141249/ | CC0 1.0 |
| sixes `bat_block_1..4` | a real Kookaburra willow bat and a leather match ball | GH0STY_XD | https://freesound.org/s/594342/ | CC0 1.0 |

The takes are made with `art/sound/tools/bat_v8.sh` from the Freesound HQ previews. The original WAVs need a Freesound login. Processing is minimal:
- Trim, short fades, a high shelf of +2.5 dB above 3 kHz and -1.5 dB at 300 Hz.
- Light denoise (afftdn) on two takes.
- Static gain to a -4.5 dBFS peak. No compression or limiting.

Some takes are small variants of a real take:
- Pitch changes of plus or minus 4%.
- A light low-pass on one toe.
- The edges are middle takes raised 8 to 14% in pitch, high-passed at 600 to 800 Hz with the 300 Hz body cut, and shortened to 0.08 to 0.12 s.

Every take was checked with faster-whisper (small), and none has intelligible speech. Takes with shouts or background voices were dropped. `bat_v6.py` is kept only as history.

## sound-v6: VOICE-V2 crowd prototype (2026-10-31)

No audio file ships from `sound-v6`. It adds code and documents only:
- `core/audio/mm-studios-crowd.js`, a granular crowd player. No game loads it yet.
- `A.input()` and the `send` option of `A.play()` in `core/audio/mm-studios-audio.js`.
- `art/sound/tools/cut_grains.py` and the A/B page `art/sound/tools/voice_v2_ab.html`.
- `art/sound/VOICE-V2.md`, the design paper.

The voices flag from `audio-realism` is unchanged.

The crowd grain sprite that the prototype plays is made outside the repo, in `~/MM Studios/tools/sound/grains/`, from Freesound HQ previews. All of them are CC0 1.0, and each licence was read on the sound's own page. The full list is in `SOURCES.md`, section "VOICE-V2 samples". Most sources are the same files this pass uses:
- 114052, 490341, 438391 and 575763 for tennis and the members' stand.
- 141250 and 141254 for the T20 crowd.
- 819358, 453726, 452483, 853576, 260123, 829456, 675056 and 528799 for the other crowds.

If the sprite ships later, it gets its own table here first.


## swing-audio: Scout Swing on the core engine (2026-11-03)

Swing's sound moved from `golf/audio.js` (removed) to `golf-v3/audio.js`, on `core/audio/mm-studios-audio.js`. Every Swing sample is in `golf-v3/audio/` and listed with its source in `golf-v3/audio/LICENSES.md`. All of them are CC0 1.0: the 50 files from 2026-10-28, and the 19 below. Swing also plays the shared crowd reactions `core/audio/shared/crowd_ooh_0..3`, `crowd_groan_0..2` and `crowd_gasp_0`, which are listed above. The fallback impacts in `golf-v3/assets/audio/` are Kenney Impact Sounds (CC0).

New files, downloaded with Nelson's yes in chat on 2026-11-03 (Freesound HQ previews, licences read on each sound's page):

| File (golf-v3/audio/) | Freesound source | Author | Licence | URL |
|---|---|---|---|---|
| land_ground_1.m4a | ball_hits_ground_2.wav (#618196) | yukon456 | CC0 | https://freesound.org/s/618196/ |
| land_ground_2.m4a | ball_hits_ground_1.wav (#618197) | yukon456 | CC0 | https://freesound.org/s/618197/ |
| land_ground_3.m4a | ball_hits_ground_6.wav (#618200) | yukon456 | CC0 | https://freesound.org/s/618200/ |
| land_ground_4.m4a | ball_hits_ground_4.wav (#618202) | yukon456 | CC0 | https://freesound.org/s/618202/ |
| land_ground_5.m4a | ball_hits_ground_3.wav (#618195) | yukon456 | CC0 | https://freesound.org/s/618195/ |
| land_ground_6.m4a | ball_hits_ground_5.wav (#618201) | yukon456 | CC0 | https://freesound.org/s/618201/ |
| land_ground_7.m4a | ball_hits_ground_7.wav (#618199) | yukon456 | CC0 | https://freesound.org/s/618199/ |
| driver_6.m4a | drive_4.wav (#618215) | yukon456 | CC0 | https://freesound.org/s/618215/ |
| driver_7.m4a | drive_6.wav (#618214) | yukon456 | CC0 | https://freesound.org/s/618214/ |
| iron_5.m4a | iron_7.wav (#618207) | yukon456 | CC0 | https://freesound.org/s/618207/ |
| wedge_4.m4a | pitching_wedge_2.wav (#618213) | yukon456 | CC0 | https://freesound.org/s/618213/ |
| wedge_5.m4a | pitching_wedge_3.wav (#618211) | yukon456 | CC0 | https://freesound.org/s/618211/ |
| wedge_6.m4a | pitching_wedge_4.wav (#618212) | yukon456 | CC0 | https://freesound.org/s/618212/ |
| wedge_7.m4a | pitching_wedge_6.wav (#618206) | yukon456 | CC0 | https://freesound.org/s/618206/ |
| wedge_8.m4a | pitching_wedge_7.wav (#618210) | yukon456 | CC0 | https://freesound.org/s/618210/ |
| wedge_9.m4a | chip_14_rocket.wav (#618257) | yukon456 | CC0 | https://freesound.org/s/618257/ |
| pin_1.m4a | Metal Pole Hit (#667282) | alegemaate | CC0 | https://freesound.org/s/667282/ |
| gallery_1.m4a | R19-35-Golf Crowd Reacts to Good Shot.wav (#486219) | craigsmith | CC0 | https://freesound.org/s/486219/ |
| flag_wind.m4a | a flag is waving at the pole (#250517) | launemax | CC0 | https://freesound.org/s/250517/ |

Made by `art/sound/tools/golf_v2.py`. Checked with Whisper (large-v3-turbo, on this Mac): no intelligible speech.


## Menu music: relaxing synthwave (2026-11-10)

Nelson, 2026-11-10: "relaxing synthwave for the menus, and no music during play", in all three games and the hub. The three loops are our own work, composed and rendered in code by `art/sound/tools/synthwave.py` (numpy and scipy oscillators, filters, an echo and a generated reverb). No sample, recording, loop or track by anyone else is in them, so there is no third-party licence. They replace `music_menu.m4a` (Beach Sports Theme, CC0), which is removed.

| File (core/audio/shared/) | Made by | Licence | Notes |
|---|---|---|---|
| menu_synth_1.m4a | `art/sound/tools/synthwave.py`, track 1 (84 bpm, F minor: Fm9, Dbmaj7, Abmaj7, Eb) | Our own work | 45.7 s seamless loop, stereo AAC 64 kbps, -18 LUFS. Smash and the hub open on it |
| menu_synth_2.m4a | the same, track 2 (78 bpm, C major: Cmaj7, Am7, Fmaj7, G6) | Our own work | 49.2 s seamless loop. Sixes opens on it |
| menu_synth_3.m4a | the same, track 3 (90 bpm, E minor: Em9, Cmaj7, Gmaj7, D) | Our own work | 42.7 s seamless loop. Swing opens on it |

The engine plays them as one playlist (`A.menuMusic()`, `A.music(list)` in `core/audio/mm-studios-audio.js`): the game's first loop loads at once, the other two later, and after two times round a loop the next one crossfades in. All four places play them at one level, a music-bus trim of 0.4 (about -26 LUFS), 6 dB under the old menu loop and under the menu sounds.
