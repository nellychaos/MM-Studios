# Voice and crowd v2: a design and options paper

Draft, 2026-10-27. Branch `sound-v6`. Nothing here is built. Nelson decides the options in section 5 first.

Nelson, 2026-10-27: "The audio for umpire and score sounds is horrendous, and we need to completely rethink this. I want it to be human, sound like noticeable real life (ie. french umpire), or real life commentators and game calls. I also need it to be dynamic, not repetitive, so if it can be achieved by using crowd sounds or other cues to reinforce it that's great too (but these need to be dynamic too, not pre-canned). I need variation and realism."

## 0. Why the current audio fails

| Problem | Cause today |
|---|---|
| The voices are not human | Synthetic voices (Kokoro, then Chatterbox) read every line in the same flat way. They have no breath, no intent and no sense of place. The "accent" is a cloned synthetic voice, not a person from that city |
| The calls repeat | One take of each call. "Thirty fifteen" is the same file every time |
| The crowd repeats | 6-12 s loops and single reaction clips. A trained ear hears the loop seam and the same "ooh" again |
| Nothing connects them | The voice, the crowd and the game do not react to each other, except a fixed duck under each call |

The fix is in three parts: real or near-real voices with a sense of place (section 1), a commentary system that writes lines from the game state (section 2), and a crowd that is assembled live from many small sounds (section 3).

## 1. Voices: the options

Research on 2026-10-27; the full notes are in `~/MM Studios/tools/sound/research/voice-options.md`. Prices change often: check again before a purchase. No account was made and nothing was bought.

**The key fact:** no library, free or paid, sells real umpire score calls or real cricket commentary. A human voice needs a hired actor or a neural voice service.

| Option | Quality | Cost for the full set | Licence | Lead time |
|---|---|---|---|---|
| A. ElevenLabs Eleven v4 | Best of all neural voices (top of the public blind tests). Breath, intent, true accents from the Voice Library: French, Swedish, British, Australian, American, Indian | $22 (Creator, one month) to $99 (Pro). The full set is about 80,000 characters, about 160,000 with retakes | Paid plans: commercial. Free plan: audition only | 1-2 days |
| B. Gemini 3.8 Flash TTS | Very good. A voice is steered by a prompt. Native French and Swedish | Free tier now. Paid prices double on 2027-01-01 | The output is not barred from commercial use. On the free tier Google can use the prompts | Hours |
| C. Hired voice actors (Fiverr, Voice123) | Real people, true accents, a real French umpire | Fiverr about $100-300 a voice: five tennis umpires about $500-1,500. A cricket commentator with 450 lines costs more | A full buy-out licence (games, commercial, worldwide) | 1-3 weeks |
| D. Qwen3-TTS 1.7B VoiceDesign, on this Mac | Good, to be confirmed by the samples. A voice from a text description. French yes; Swedish and Hindi only as an accent in English | Free | Apache 2.0 | Hours |
| E. Kyutai TTS en_fr, on this Mac | Good French | Free | CC-BY 4.0: a credit line in the game | Hours |
| Rejected | Cartesia (weaker shouts), Hume and Azure (not better), OpenAI (AI disclosure to players required), sports libraries (no calls), real officials (not practical), Chatterbox (what failed) | | | |

**What a sample costs:** the samples on the A/B page are free. Qwen3-TTS runs here. A Gemini sample needs a free API key that Nelson makes. An ElevenLabs sample needs a free account that Nelson makes (10,000 characters a month, enough for about 60 lines; the free output is for audition only). Most Fiverr actors send a short audition free.

**Recommendation:** listen to the free samples first. If Qwen3-TTS is not human enough, use ElevenLabs for all voices ($22-99 one time). If Nelson wants a real person for the voice that is heard most, the tennis chair umpire, hire five umpires on Fiverr ($500-1,500) and use ElevenLabs for the cricket commentators.

## 2. Calls and commentary

### 2.1 Who speaks, per game

| Game | Voice | When | Why |
|---|---|---|---|
| Smash | The chair umpire | The score after each point, deuce, advantage, game, set, match, "Let", "Quiet please" | This is what real tennis sounds like. Real umpires speak after every point, so this voice is heard the most and needs the most care |
| Smash | Line judges (2-3 voices for each venue) | "Out!", "Fault!" (and "Foot fault") | Real line calls are short shouts from different people around the court. Different voices give variety at no cost |
| Smash | A commentator (optional) | Rare: a big moment only (a long rally won, a break point saved, match point) | Real tennis commentary stops during points and is quiet between them. A commentator on every point would sound wrong. Off by default; a setting |
| Sixes | A commentator | Most balls, by importance: always on a wicket, a four, a six; often on a run; rarely on a dot ball | Real cricket umpires are almost silent. The sound of cricket on TV and radio is the commentator. Nelson already removed the umpire's "Out" and "Play" |
| Sixes | The fielders' appeal ("Howzat") | A real appeal only (the Sixes session fixed when) | Kept, as now |

The language and place for each venue:

| Venue | Voice | Language |
|---|---|---|
| Smash, Paris (clay) | A French chair umpire | French, as at Roland-Garros: "Quinze zéro", "Trente A", "Égalité", "Avantage Scout", "Jeu Scout", "Jeu, set et match", "Faute", "Let" |
| Smash, London SW19 (grass) | A British chair umpire, British line judges | English |
| Smash, Melbourne (hard) | An Australian chair umpire; Melbourne uses electronic line calls ("Out!", "Fault!" in a recorded voice) | English |
| Smash, New York | An American chair umpire | English |
| Smash, Stockholm (carpet) | A Swedish chair umpire | English with a Swedish accent (tour events in Stockholm are umpired in English) |
| Sixes, London NW8 | An English commentator | English |
| Sixes, Melbourne MCG | An Australian commentator | English |
| Sixes, Kolkata | An Indian commentator | English (Indian English); an option: a Hindi or Bengali phrase at a big moment |

### 2.2 The commentary engine (Sixes; the same engine serves the rare tennis lines)

The engine never plays a fixed sentence for an event. It picks lines from pools by the game state, and it makes sure that the player does not hear the same line again for a long time.

**Inputs from the game, after each ball:** the result (dot, beaten, left, defended, 1, 2, 3, four, six, edge, misfield, overthrow, bowled, caught with the fielder, LBW, stumped, run out, appeal not out), the shot (drive, cut, pull, sweep, slog, defence), the contact (sweet, edge, mistimed), the runs and the wickets so far, the balls left, the target or the best score (the daily), the bowler, and the recent history (the last 6 balls).

**Derived state:** a streak (two boundaries in a row, three dots in a row), a comeback (a boundary after a wicket), pressure (few balls left, wickets down), a milestone (the first six, 10, 20 or 30 runs, a personal best on the daily), the last ball, a close finish.

**Line types (each a pool):**

| Type | Example | Pool size per voice |
|---|---|---|
| Reaction (one short burst) | "Oh, that's gone!" / "Lovely." / "Edged!" / "Beaten." | 6-10 per result |
| Description | "Driven hard through the covers." / "Pulled away off the back foot." | 4-6 per shot and direction |
| Context (game state) | "That's two in a row." / "Three needed off the last." / "That's his best of the day." | 3-5 per state |
| Bowler name lines | "Ambrabbit beats him again." | 2-3 per bowler for the key events |
| Fillers between balls (rare) | "Field's spread now." / "Big moment, this." | 15-20 |

**Rules that stop repeats and keep it human:**
1. A shuffle bag per pool: a line comes back only after all the others in its pool have played.
2. A global memory of the last 25 lines: no line plays twice inside it.
3. The commentator talks by importance, not on every ball: a wicket or a six always, a four 90%, runs 40%, a dot ball 15%, a filler 5%. Silence is part of the realism.
4. A big moment uses a stronger reaction take (each key line is recorded in 2 energies: calm and excited) and may chain: reaction, then description, then context.
5. Never two context lines in a row, and never more than 3 clips in a chain.

**How lines join without gaps or splices:** every clip is a whole sentence or a whole exclamation. The engine joins clips only at sentence boundaries, with a natural pause of 150-350 ms (random) between them, on the audio clock (sample-exact, as the calls sprite works now). It never joins words inside a sentence, so there is no robotic seam. Names appear only in whole lines recorded with that name.

**Counts, per commentator voice:** about 25 result types x 8 reactions, 40 descriptions, 40 context lines, 30 bowler lines and 20 fillers: about 330 lines. The key 120 lines get a second, excited take. That is about 450 clips, about 9-10 minutes of speech per voice. Three cricket voices: about 1,350 clips.

**Tennis, per chair umpire:** the 107 score and name calls now in the game, each in 2-3 takes (a flat one, a firmer one at a big point, a slightly different read), plus 4-6 line-judge shouts from 2-3 voices: about 250-330 clips per venue, about 4-5 minutes of speech. The optional tennis commentator: about 60 lines per voice.

### 2.3 Variation without more lines

- A different take is chosen by the moment: the firm "Advantage" at a break point, the flat one at 15-0.
- A small random change of pitch (plus or minus 1.5%) and level (plus or minus 1.5 dB), never more, so the voice stays the same person.
- The room: the same stadium tail as now, with the level following the venue (a big bowl in Melbourne, a smaller room in Stockholm).

## 3. A dynamic crowd, built live

The crowd stops being loops. It is built live from many short recorded grains, mixed by the game state.

### 3.1 Layers

| Layer | What | Made of |
|---|---|---|
| Room tone | The air of the stadium, very low and steady | One long, quiet loop per venue (the only loop, below the rest) |
| Murmur | People talking softly, never the same twice | 30-60 grains of 0.6-2.0 s cut from several calm walla recordings, played overlapping at random offsets, pans and pitches. The density follows the state |
| Claps | Single claps and small groups | 40-80 single-clap grains. Applause is not a recording: it is clap grains scheduled with a density curve (a few, then many, then a few). So every applause has its own shape, size and length |
| Reactions | "Ooh", "aah", gasp, sigh, small laugh, cheer | 10-20 grains of each, layered 2-4 at a time with small offsets, so a reaction of 3 grains from 15 has hundreds of combinations |
| Whistles | One rare, distant whistle | Cricket only, at most one in several minutes, and never in tennis |

### 3.2 What drives it

- **Tension (0 to 1):** from the game state: a break point, a tiebreak, match point, the last over, a close chase. Tension lowers the murmur, makes the hush deeper and makes the next reaction bigger.
- **The event:** a rally length, a near miss, the quality of a winner, a six, a wicket. It sets the size and the kind of the reaction.
- **The voice:** the crowd ducks under the umpire and the commentator, a hush comes before a serve or a delivery, and a swell comes after a big call ("Game, set and match").

### 3.3 Nelson's rules, kept

- Tennis: hushed in the point (room tone only). The applause grows from the bed after the point, scaled by the point. A cheer only for a big moment.
- Cricket: a calm murmur and chatter with soft, sparse claps. No whistles in the bed. No crowd in the nets (the park ambience only).

### 3.4 No two reactions the same

Every grain gets a random pitch (plus or minus 4%), level (plus or minus 3 dB), pan and start offset. No grain plays again within 4 seconds. Each pool has 20 or more grains. The number of grains, the density curve and the length of every reaction are random inside the limits for that event.

## 4. Size on a phone

| Pack | What | Size (AAC, mono) | When it loads |
|---|---|---|---|
| Crowd grains, shared | Murmur, claps, reactions | about 0.8-1.0 MB | After the first tap, once for both games |
| One Smash venue's voices | One umpire (2-3 takes) and the line judges | about 0.7-0.9 MB | When a match at that venue starts |
| One Sixes ground's commentator | About 450 clips | about 2.0-2.5 MB, in two parts: the 150 most common lines first (about 0.7 MB), the rest in the background | When an innings at that ground starts |

The 1.5 MB first-load rule for a match still holds if the commentary loads in two parts. The service worker keeps every pack after the first visit.

## 5. Decisions for Nelson

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | The voice source | D only (free); A for all ($22-99); C for tennis plus A for cricket ($520-1,600) | Hear the free samples, then A, unless D is human enough |
| 2 | Who signs up | Nelson makes any account or key (ElevenLabs, Gemini, Fiverr). I make no account and buy nothing | |
| 3 | A tennis commentator | Off by default (a setting), or on | Off by default |
| 4 | A Sixes commentator | Yes, or no | Yes |
| 5 | Paris in French | Yes, or English | Yes |
| 6 | Stockholm | English with a Swedish accent, or Swedish | English with a Swedish accent (the real tour practice) |
| 7 | Kolkata | Indian English; optional Hindi or Bengali phrase at a big moment | Indian English, one phrase at a wicket or a six |
| 8 | Melbourne line calls | The recorded electronic "Out!" (as at the real event), or line judges | Electronic |
| 9 | A CC-BY credit (Kyutai) | Accept a credit line, or CC0, MIT and Apache only | Only if its French is clearly better |
| 10 | The crowd | The granular crowd of section 3, from the CC0 grains in `research/crowd-grains.md` | Yes |

## 6. Build steps (after the decisions)

1. The crowd engine: grains, density curves, tension, in `core/audio` (both games). A/B against the current beds. About 1-2 days.
2. The tennis calls: the chosen voice for five venues, 2-3 takes, line judges, the take chosen by the moment. About 1 day after the voices exist.
3. The commentary engine and the cricket line pools, with tests that check the anti-repeat rules over 10,000 simulated balls. About 2-3 days.
4. The packs per venue, lazy loading, the service worker, and the size checks.
5. A/B with Nelson after each step. Merge only on Nelson's yes.

## 7. The free samples (2026-10-27)

The A/B page is `http://localhost:8851/v2.html` (launch config `scout-sound`; a copy is `tools/voice_v2_ab.html`). It has:

1. A game at each venue: the hush, the point in room tone, applause sized by the rally, the line judge and the umpire, all live.
2. The five chair umpires (Qwen3-TTS), every line in two takes, and the line judges.
3. Paris with a second model (Kyutai), from the voices of real French speakers.
4. The three cricket commentators (Qwen3-TTS), the same ten lines each.
5. An over with the commentary engine (talk by importance, no repeats, joins at sentence ends) and the crowd.
6. The granular crowd on its own: hush, four applause sizes, six reactions, a tension slider, cricket events and the nets.

What the samples show, and what they do not:
- **Qwen3-TTS makes a new voice from each description, and each line is a separate run.** The voice of one venue can change a little from line to line. My speaker check could not measure this on clips under 2 s. Listen for it in section 2. If it is a problem, the fix is the Qwen3-TTS Base model (voice cloning, 2.5 GB, Apache 2.0): make one reference with VoiceDesign, then clone it for every line. That is a new download, so it needs Nelson's yes.
- **The Melbourne "six" line is 6.3 s long** (the others are 3-4 s). It may be a drawn-out read or extra words. I could not check the words without a speech-to-text model.
- **The crowd tools:** `core/audio/mm-studios-crowd.js` (the player, a prototype that no game uses yet) and `tools/cut_grains.py` (the grains). The sprite has 50 claps, 22 applause grains, 38 murmur grains, 7 gasps, 12 sighs, 5 laughs, 3 cheers, 3 "ooh" and 3 "aah", and two room tones. It is 1.36 MB (AAC 48 kbps, 32 kHz). The build must cut it to about 1 MB and add more "ooh" and "aah" grains (only three takes of each exist in the CC0 picks).
- **No bat, ball or shot sounds are in the demos.** The demos test the voice and the crowd only.
