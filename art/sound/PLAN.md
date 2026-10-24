# Scout games sound plan: Smash and Sixes

Plan 2026-10-22, decisions 2026-10-23 (section 8). Branch `sound`. Built for Smash; the Sixes session has the module and the kit (`SIXES.md`).

## 1. What exists today

| Game | Sound today | Files |
|---|---|---|
| Scout Smash | `smash/audio.js`, 78 lines. All sound is made in code (WebAudio): racquet strike by speed and sweet or frame, a bounce per surface, net, net cord, fence, toss, shoe squeak, dive thud, a crowd bed that rises with the rally, synthetic applause, a synthetic "ooh", and a buzz for "out" and "fault" that is not a real word | None |
| Scout Sixes | `sixes/prototype/src/audio.js`, 682 lines (from the Grok bot). Bat contact by quality (edge, sweet, solid, mistimed, dead, miss), pitch bounce, run-up footsteps, stumps clatter, rope thump, a code-made crowd (bed, gasp, polite, cheer, roar, groan), fielder chirps. It has buses for master, effects, crowd and calls, and it ducks the crowd under the bat | 30 Kenney CC0 one-shots, 304 KB, Ogg Vorbis |

Neither game has music. Neither game has a real spoken call. Sixes has the umpire signal clips (`signal_four`, `signal_six`, `signal_out`, `signal_wide`), but no voice goes with them.

Both games make their sound from presentation events. Smash: `S.fx` in `smash/sim.js`, read by `processFx` in `smash/game.js`. Sixes: `tick(S, G, C)` reads the sim state. The sound never changes the sim, so the ranked daily and its replay check do not change.

## 2. The three ways to make each sound

| | (a) Made in code | (b) Browser speech | (c) Files |
|---|---|---|---|
| What | WebAudio oscillators, noise and filters | `speechSynthesis` speaks a text string | Recorded or generated clips, decoded into WebAudio |
| Size | 0 KB | 0 KB | See the budget in section 6 |
| Licence | Our own code | The device voice. No file ships | Each source has its own licence (section 5) |
| Good at | Impacts (ball, bat, net, bounce), anything that must change with speed, short UI blips | Any word, any name, in sync with the score | Crowds, voices, music: sounds that code makes badly |
| Bad at | Crowds and voices sound like noise and buzzers. Music sounds like a 1980s chip | The voice is different on each phone (Siri voice, Google voice, Windows voice). It can lag 0.1-0.5 s. It does not go through WebAudio, so it cannot be mixed, ducked or given stadium room sound. On iPhone, it is not known if it obeys the silent switch (test needed) | A download. One voice and one mix on every device, but the files must load first |

## 3. Options per layer

### 3.1 Ball sounds

Events: racquet strike (sweet spot, middle, frame, slice and touch, smash), bounce (grass, hard, clay), net, net cord, fence, shoes, dive. Cricket: bat (edge, sweet, solid, mistimed, defence), pitch bounce, stumps and bails, ball off the bat to the rope.

| Option | Feel | Size | Licence |
|---|---|---|---|
| (a) Code only: improve what exists | Clean and responsive. Every hit is different, because speed and contact quality drive the pitch and the brightness. The tennis "pock" sounds a little like a toy | 0 KB | Ours |
| (c1) Kenney Impact Sounds | Sixes uses these already (wood for the bat, punch for the glove). No tennis ball or string sound in the pack | Sixes: 304 KB now. A tennis set: about 40 KB | CC0 |
| (c2) Recorded tennis one-shots from freesound.org, CC0 filter only | Real strings and felt. 3 strike variants (flat, topspin, slice), 1 frame, 3 bounces (one per surface), 1 net | About 60 KB (8 clips, 0.2-0.4 s, mono AAC) | CC0, each file checked |
| (c1 + a) **Recommended:** a recorded clip as the body, the code layer on top for speed and quality | Real sound, still different on each hit. If a file did not load yet, the code layer plays alone | 60 KB Smash, Sixes keeps its 304 KB | CC0 |

Stumps and bails: Sixes already has a code clatter and a Kenney bell ping. Keep them.

### 3.2 Crowd

Events: a bed that rises with the rally, applause after a point (more for a winner and a long rally), a groan (error at a big point), an "ooh" on a near miss (net cord, ball just out, edge past the slip), a hush before the serve or the ball, a roar for a six or a match point won.

| Option | Feel | Size | Licence |
|---|---|---|---|
| (a) Code only (what both games do today) | Reads as wind or static. The "ooh" is a buzz. It gets tiring after a few minutes | 0 KB | Ours |
| (c) **Recommended:** recorded crowd clips from freesound.org, CC0 filter only | A real stadium. This layer gives the biggest gain in feel of all four layers | About 350 KB: bed loop 12 s, applause x3, groan x2, ooh x2, roar, hush settle. Mono AAC 48 kbps | CC0, each file checked |
| (c) Sonniss GDC Game Audio Bundle | Studio-grade crowds | Large download (several GB) to find the clips | Sonniss royalty-free licence: commercial use, no attribution. Not CC0, so Nelson must say yes |

How the crowd plays (any option): the bed level follows the rally (Smash) or the over and the run chase (Sixes). Each reaction picks a random variant and a small random pitch and level, so a repeat does not sound the same. Tennis crowds are silent during a point: the bed drops to a murmur at the toss, then claps start only after the point ends. Cricket crowds murmur all the time and rise as the ball runs to the rope.

### 3.3 Calls

Tennis: "Out", "Fault", "Double fault" (or "Fault" twice), "Let", "Deuce", "Advantage Scout", "Advantage" plus each opponent (7 names), "Game", "Set", "Game, set and match", and the score ("Fifteen love", "Thirty all", "Forty fifteen"). The daily is a tiebreak, so the tiebreak score is also needed ("Three two, Scout"): the numbers 0 to 20.

Cricket: "Howzat" (from the fielders, it is an appeal), then the umpire: "Out", "Not out", "Four", "Six", "Wide", "No ball". Each umpire call plays with its existing signal clip.

| Option | Feel | Size | Licence | Notes |
|---|---|---|---|---|
| (a) Code: a formant buzz (what Smash has) | A shape of a word, not a word | 0 KB | Ours | Not good enough for a score |
| (b) Browser speech | Real words, every name and score for free. A different voice per phone, often flat and robotic. No stadium echo, no ducking | 0 KB | Device voice, no file | Good as a fallback while the files load, or as a setting |
| (c1) Kenney Voiceover Pack | Game announcer lines ("Go", "Game over", "You win") | 90 files | CC0 | It does not have tennis or cricket words. Use for nothing here, or for a "Ready, go" only |
| (c2) **Recommended:** generated offline with Kokoro, a free text-to-speech model, then shipped as files | One calm British umpire voice on every device. Each phrase is generated whole, so "Advantage Hopras" sounds natural. We add a small stadium room sound in code | About 45 clips, 0.4-1.2 s each, mono AAC 32 kbps: about 180 KB Smash, 40 KB Sixes | Kokoro model weights: Apache 2.0, commercial use allowed. The voices ship in the same Apache 2.0 repository. To check on the Hugging Face model card before we ship | Needs a one-time download of the model (about 330 MB) to this Mac, and a small Python setup. Nothing of the model ships to players |
| (c3) Record a real person (Nelson or someone at MM) | The most character. A cheeky MM Studios umpire is possible | Same as c2 | Our own recording. A one-line release from the speaker | 30 minutes with a phone in a quiet room. Can replace c2 later with the same file names |

Mixing: the calls sit on top of the crowd. When a call starts, the crowd drops by about 10 dB, then comes back over 0.6 s. The same duck works for c2 and c3. For (b) the duck starts on the speech `onstart` event.

### 3.4 Music

Menu music (title, settings, boards) and two short stings: a win and a loss. Music never plays during a point or a ball.

The MM Studios feel: sharp, cheeky, restless, with energy (the V3 brand words). Not a casino and not a bookmaker (the "sport, not gambling" rule): no slot machine jingles, no coin sounds.

| Option | Feel | Size | Licence |
|---|---|---|---|
| (a) Made in code: a short sequenced loop in WebAudio | Chip-tune or synth-pop. Small and on-brand for a greybox. Can feel cheap next to a 3D venue | 0 KB | Ours |
| (c1) Kenney Music Jingles (85 short jingles) for the stings | Bright, short, game-like. Good for a win and a loss | About 30 KB for two stings | CC0 |
| (c2) A CC0 menu loop from OpenGameArt or freesound.org | Quality changes a lot. I make a shortlist of 3 for Nelson to hear | About 400 KB (50-60 s loop, mono AAC 64 kbps) | CC0, each file checked |
| (c3) AI-generated music (Suno or Udio) | Can match the brief closely | Same as c2 | Commercial use only on a paid plan. Copyright in AI music is not settled. Nelson must decide |
| (c4) Commission a composer | The best fit, and it is ours | Same as c2 | A work-for-hire contract. Costs money and time |
| **Recommended:** (c1) for the stings and (c2) for the menu loop, with (a) as the loop until Nelson picks a track | | About 430 KB | CC0 |

One theme for both games, with a different lead sound per game, gives MM Studios one sound identity.

## 4. The shared module

Proposed home: `core/audio/mm-studios-audio.js` (the platform session owns `core/` and must agree). It is the engine. Each game keeps its own sound bank (what a tennis strike or a bat edge sounds like).

What the engine does:

- **Unlock.** No sound before the first tap or key. The `AudioContext` starts on the first `pointerdown` or `keydown`.
- **Silent mode.** It sets `navigator.audioSession.type = 'ambient'` where the browser has it (Safari on iOS 16.4 and later). Ambient audio obeys the iPhone silent switch and mixes with the player's own music. Music also plays through WebAudio, not through an `<audio>` tag, because an `<audio>` tag ignores the silent switch. Android has no silent-switch rule for web pages. It follows the media volume. If the call option is (b), browser speech may not obey the switch: test on a device.
- **Buses.** Master, effects, crowd, calls, music. Calls duck the crowd and the music. Big impacts duck the crowd a little (as Sixes does now).
- **Settings, stored on the device:** one master volume (0-100), Sound on or off (the M key, and the HUD sound button), Music on or off, Calls on or off. Stored as one JSON key, `mms.audio` (`{ vol, sound, music, calls }`), through the core storage adapter, so one choice works in both games on the same origin. Smash's `sm_sound` and Sixes' `ss_sound` and `ss_vol_*` are read once and moved over.
- **Loading.** Files load after the game starts, in this order: calls, crowd, ball one-shots, music. The code layer plays until a file is ready, so nothing waits. Files go under each game's `assets/audio/`, so the service worker caches them after the first visit.
- **Pause.** The context suspends when the page is hidden and resumes when it is shown again.
- **Variety.** A sample group plays a random variant with a small random pitch and level, and never the same variant twice in a row.
- **Format.** AAC in `.m4a`, made with macOS `afconvert` or `ffmpeg` (both on this Mac). Every target browser decodes AAC. Sixes ships Ogg Vorbis: older iPhones may not decode it, so I will test it and offer an AAC copy.

API sketch (plain script, no build step, like the rest of `core/`):

```js
const A = MMStudiosAudio.create({ game: 'smash', base: 'assets/audio/', bank: SMASH_BANK });
A.unlockOn(window);                // first tap or key
A.play('strike', { v, sweet, frame, kind });   // a bank sound: file plus code layer
A.call('advantage_scout');         // calls bus, ducks the crowd
A.crowd.level(0.4);                // the bed
A.crowd.react('applause', 0.8);    // ooh, groan, hush, roar
A.music.play('menu'); A.music.sting('win');
A.settings.get(); A.settings.set({ volume: 0.8, music: false });
```

## 5. Sources and licences

| Source | Licence | Commercial use | Attribution | Notes |
|---|---|---|---|---|
| Our code | Ours | Yes | No | |
| Kenney (kenney.nl): Impact Sounds, Interface Sounds, Music Jingles, Voiceover Pack | CC0 1.0 | Yes | No | Sixes uses Impact and Interface already |
| freesound.org, filter "Creative Commons 0" only | CC0 1.0 | Yes | No | Every file has its own licence. I check each page and record it in `SOURCES.md`. Never a CC BY or CC BY-NC file without asking Nelson |
| OpenGameArt.org, CC0 only | CC0 1.0 | Yes | No | Same check per file |
| Kokoro-82M (hexgrad, Hugging Face) | Apache 2.0 | Yes | Keep the licence notice with the tool, not in the game | We ship only the generated clips |
| Sonniss GDC bundle | Sonniss royalty-free licence | Yes | No | Not CC0: ask Nelson |
| Pixabay sound and music | Pixabay Content License | Yes | No | Not CC0, and it has limits (no resale as sound files): ask Nelson |
| Suno or Udio | Their terms, paid plan for commercial use | Paid plan only | No | Copyright not settled: ask Nelson |
| A person we record | Ours, with a short release | Yes | No | |

Every download needs Nelson's yes in chat first, with the file, the source, the size and the licence.

## 6. Size budget

Target: under 1.5 MB of audio per game on a phone, loaded after the game starts.

| Layer | Smash (recommended) | Sixes (recommended) |
|---|---|---|
| Ball and bat one-shots | 60 KB | 304 KB (exists) |
| Crowd | 350 KB | 350 KB (same files) |
| Calls | 180 KB | 40 KB |
| Music: menu loop and two stings | 430 KB | 430 KB (same theme) |
| **Total** | **about 1.0 MB** | **about 1.1 MB** |

The two games are on one origin, so shared files (crowd, music) can live once in `core/audio/` and the browser fetches them once for both games. That moves about 780 KB out of each game.

## 7. Choices for Nelson

1. **Ball sounds:** (a) code only, or the recommended recorded clip plus the code layer.
2. **Crowd:** (a) code only, or the recommended CC0 recordings from freesound.org.
3. **Calls:** (b) browser speech, the recommended (c2) Kokoro voice, or (c3) record a person. (c2 now, c3 later is possible.)
4. **Music:** (a) code only, the recommended Kenney stings plus a CC0 menu loop (I send a shortlist of 3), or (c3) AI music, or (c4) a composer.
5. **The shared module in `core/audio/`:** yes or no (I agree it with the platform session).

After the picks, I list each download (file, source, size, licence) for a yes before I fetch it.

## 8. Decisions (Nelson, 2026-10-22 and 2026-10-23) and what was built

| Layer | Decision | Built |
|---|---|---|
| Ball | High quality and dynamic | Recorded CC0 hits (flat, serve, soft, smash), bounces (hard, grass; clay is the hard bounce made dull) and net, with variants. The code layer on top follows the speed and the contact. The far end is quieter and duller, and each hit is panned by where it was hit. Frame hits: a Kenney wood impact plus the code clack |
| Crowd | CC0 recordings. Each venue gets its own blend of B1, B2, B4, B5. B3 only for "take your seats". Tennis is quiet: muted in a point, no cheering in a point | London SW19: vintage bed, hushed and polite. Melbourne: the Millerntor calm bed, lively. Paris: louder and busier. The busy layer only comes in after big points. The crowd drops to a hush at the toss and stays there in the point. After the point: polite applause, a sigh for Scout's errors at big moments, a gasp for a ball just out, a cheer only for a long winner at a big point |
| Calls | Kokoro voices. V3 for Wimbledon, V6 for Australia, and a French option, as close to character as possible | One umpire per venue: SW19 Isabella with George on the lines; Melbourne Fable with Lewis as the electronic line calls; Paris Siwis in French ("Quinze zéro", "Égalité", "Jeu Scout", "Faute !"). Every score the game can reach, the server's score first, tiebreak scores with the leader's name |
| New venues (from main, 2026-10-22) | Not asked yet: the sound session's picks, for Nelson to hear | New York: an American umpire (`af_heart`, line judge `am_michael`) and the loudest crowd, never fully quiet. Stockholm (indoor carpet): an English umpire (`bf_emma`, line `bm_daniel`, as Kokoro has no Swedish voice) and a small, muffled indoor crowd. Carpet has its own dull bounce and a soft squeak |
| Music | M4 Beach Sports Theme for the menus | On the menu screens only, never in a match. After a match it waits for the crowd to finish |
| Stings | Crowd noise, not music | Win: a roar and an ovation. Loss: a sigh, then kind applause |
| Module | `core/audio/` | `core/audio/mm-studios-audio.js` plus the shared crowd and music in `core/audio/shared/` |

Size for one Smash match on a phone (one venue): effects 118 KB, the venue's beds and the reactions about 420 KB, one venue's calls 362-545 KB (five venues), the music 321 KB. About 1.4 MB, below the 1.5 MB target. Nothing loads before the first tap; the calls and the beds of the other venues never load.

## 9. Sound v2 (Nelson's playtest, 2026-10-23), branch `sound-v2`

| Item | Nelson | Change |
|---|---|---|
| Smash 4, voice | "The AI voice sounds a 2/10" | Options and costs in `VOICE.md`. Recommended: voice actors (about $750-2,500 for five venues). Chatterbox samples (MIT, on this Mac) on the A/B page for comparison |
| Smash 5, crowd | "Too prominent" | The crowd bus 6 dB lower; a held breath in the point, a low murmur between points, applause that fits the point; the busy layer only for big moments |
| Smash 6, footsteps | "Bunch too much. Very subtle" | `smash/steps.js`: one soft step per stride per player, a slide only at a real stop. Quiet Kenney CC0 footsteps; clay is a grit scuff and a soft slide. The old rule fired 151 times in 8 s of a clay rally |
| Smash 9, shots | "More realistic. The smash sounds artificial" | Real CC0 recordings for flat, topspin, slice, volley, serve and smash; no code-made tone over a file |
| Sixes 2, wicket | "Groans too loud and obtuse" | A short polite ooh and a murmur; no code-made groan |
| Sixes 3, crowd | "Gentle murmuring and chatter" | The vintage murmur with chatter, 5 dB lower; the busy layer only for a boundary |
| Sixes 4, nets | "No audience, just ambient noises" | A park (birds, distant traffic, CC0); the bowling machine thunks; no crowd |
| Sixes 7, block | "Sounds like stumps" | A firm willow thud from a real nets recording; no wood knocks on top |

The A/B page (local): `http://localhost:8851/ab/`, launch config `scout-sound`.
