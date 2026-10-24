# Scout Sixes: the shared audio module, the kit and the event list

For the Sixes session. Branch `sound`, worktree `~/scout-games-sound`. Written 2026-10-23.

## The module

`core/audio/mm-studios-audio.js` (plain script, global `MMStudiosAudio`, no build step). It owns the context, the buses (master, sfx, crowd, calls, music), ducking, the settings and the sample files. Each game keeps its own sound bank. The Smash bank `smash/audio.js` is the worked example.

```js
const E = MMStudiosAudio.create({ base: 'assets/audio/', shared: '../core/audio/shared/', legacy: { sound: 'ss_sound', volume: 'ss_vol_master' } });   // create it after the core loads
E.add({ bat_drive: { files: ['bat_drive_0.m4a', 'bat_drive_1.m4a', 'bat_drive_2.m4a'], pri: 2 },
        crowd_cheer: { files: ['crowd_cheer_0.m4a', 'crowd_cheer_1.m4a'], shared: true, bus: 'crowd', pri: 1 } });
E.sprite('calls_mcg', { file: 'calls/mcg', bus: 'calls', pri: 0, lazy: true });   // one ground's umpire
E.unlockOn(window);                       // no AudioContext before the first tap or key
E.need('calls_mcg');                      // load a lazy source now (the ground of this match)
E.play('bat_drive', { gain: 0.9, rate: 1.02, pan: -0.2, lp: 0 });   // returns null until the file is ready: play your code layer then
E.say(['calls_mcg/appeal_howzat_0']);     // the calls queue, never overlap, and duck the crowd by 10 dB and the music by 12 dB
E.bed([{ name: 'crowd_bed', gain: v => 0.1 + 0.6 * v }, { name: 'crowd_bed_hot', gain: v => 0.8 * v * v }], codeBedFallback);
E.crowdLevel(0.4);                        // 0..1, the bed layers follow it
E.music('music_menu'); E.music(null);     // the menu loop
E.set({ volume: 0.8, sound: true, music: true, calls: true }); E.settings(); E.onChange(fn);
E.synth.burst(...), E.synth.tone(...)     // code-made layers on the same buses
E.debug()                                 // state, loaded files, the last 80 sounds, the duck levels
```

Rules it keeps: no sound before the first tap; `navigator.audioSession.type = 'ambient'` so an iPhone on silent stays silent; music through WebAudio (an `<audio>` tag ignores the silent switch); the context suspends when the page is hidden. Settings are one JSON key shared by both games on one origin: `mms.audio` = `{ vol, sound, music, calls }`, through `MMStudios.browserBackend()` when the core is loaded. `legacy` moves the old `ss_sound` (and a volume key) over once.

Sixes today has its own buses and `ss_vol_sfx`, `ss_vol_crowd`, `ss_vol_calls` sliders. The shared rule is one master volume plus Music and Calls switches. Whether Sixes keeps its extra sliders is your call with Nelson.

## The kit

| Files | Where | What |
|---|---|---|
| `art/sound/sixes/sfx/bat_drive_0..2.m4a` | copy to your `assets/audio/` | a hard wood bat hit (CC0) |
| `art/sound/sixes/sfx/bat_block_0..3.m4a` | same | a willow bat and a match ball, light: defence and a dead bat (CC0) |
| `art/sound/sixes/sfx/stumps_0..2.m4a` | same | a wooden stick drop and two Kenney wood impacts, for the stumps (CC0) |
| `art/sound/sixes/calls/{kolkata,nw8,mcg}.m4a` and `.json` | copy to your `assets/audio/calls/` | one sprite per ground: `appeal_howzat_0`, `appeal_howzat_1`, `ump_out`, `ump_not_out`, `ump_four`, `ump_six`, `ump_wide`, `ump_no_ball`, `ump_over`, `ump_play` |
| `core/audio/shared/crowd_*.m4a` | shared, `../core/audio/shared/` | beds (`crowd_bed`, `crowd_bed_hot`, `crowd_bed_short`, `crowd_bed_vintage`), `crowd_arrive_0`, applause, cheer, ooh, gasp, groan, settle |
| `core/audio/shared/music_menu.m4a` | shared | the menu loop (Beach Sports Theme, CC0) |

Voices (2026-10-24, Nelson: the old appeal was cheesy): Chatterbox, cloning Kokoro references. Umpires: Kolkata Omega, London NW8 Daniel, Melbourne Fable, all calm. The appeal is a short "Howzat?" or "How's that?" from the keeper, with a second fielder 60-110 ms behind and further off. `art/sound/tools/make_cricket_calls_chatterbox.py` remakes them; the engine adds the stadium tail. Sources and licences: `SOURCES.md`.

## The event list (suggested mapping)

| Sixes event | Sound |
|---|---|
| Bat contact: sweet or solid | `bat_drive` (rate and gain by exit speed) with your code crack on top |
| Bat contact: defence, dead bat, mistimed | `bat_block`, low-passed for a mistime |
| Edge | your code nick, plus `crowd_gasp` |
| Bowled | `stumps`, then `crowd_groan` (or a cheer when the fielding side is the home side) |
| Appeal (LBW, caught behind) | `appeal_howzat_*`, then after 0.6-1.2 s `ump_out` or `ump_not_out` with the signal clip |
| Four | the rope thump, `crowd_cheer` at 0.6, `ump_four` with `signal_four` |
| Six | `crowd_cheer` at 1.0, the busy bed up, `ump_six` with `signal_six` |
| Wide, no ball | `ump_wide` with `signal_wide`; `ump_no_ball` |
| End of the over | `ump_over`; start of play `ump_play` |
| Between balls | the bed at 0.3; it rises as the ball runs to the rope |
| Run-up to release | the bed drops a little (the hush) |
| Menus | `music_menu`; no crowd |
