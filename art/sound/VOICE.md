# Umpire voice: options to reach 10/10

Nelson, 2026-10-23, after the live playtest: "The voice audio is directionally correct, but the AI voice sounds a 2/10. We need to get this to 10/10, even using real audio if needed."

Today the calls come from Kokoro, a small free text-to-speech model (82M parameters). It reads the words correctly, but the delivery is flat. It does not sound like a person in a stadium.

## What 10/10 needs

- **A real umpire cadence.** Calm and clipped for the score ("Thirty, fifteen."), a rise on "Advantage", and a firm "Game, set and match". A line judge's "Out!" is a sharp shout, not a read word.
- **A real voice for each venue:** a British umpire at SW19, an Australian one in Melbourne, a French one at Paris (in French), an American one in New York, and an English-speaking one in Stockholm.
- **The full call list** for each venue, about 107 short lines (each score, each player name, and the line calls). The list is fixed, so we record it once.
- **The room.** The engine already adds a short stadium tail and lowers the crowd under each call.

## The options

| Option | Quality we can expect | Cost (estimate, check before buying) | Licence | Time | Notes |
|---|---|---|---|---|---|
| **A. Hire voice actors** for the fixed call list (one actor for each venue, or one actor with a good ear for 2 or 3 accents) | 9-10/10. Real people with real accents. An actor can do several takes of each call, for variety | Non-union, about $150-500 for each voice for a short session of about 107 short lines, with a full game buyout. Five venues: about $750-2,500. Union (SAG-AFTRA) scale is about $958 for each 4-hour session. Source: marketplace ranges, not verified | A written buyout: perpetual, worldwide, all media, games and marketing, and no rights to the voice outside this game | 1-2 weeks from brief to files | The best result. We send a script with the timing notes ("clipped, flat, no rise"). Marketplaces: Voice123, Voices.com, Casting Call Club. Also possible: a real club umpire or a tennis official, who knows the cadence |
| **B. Top-tier neural text to speech** (ElevenLabs) | 7-9/10. Very natural. We can design a voice or pick a voice from its library, and steer each line by retakes | Starter $6 a month, the cheapest plan with a commercial licence. Creator $22 a month gives about 120 minutes, which is more than enough. Prices change: check the live page | Commercial use on a paid plan. Library voices have their own terms | 1-2 days | Its French and accented English are good. A one-month plan is enough to make all the files |
| **B2. Cloud neural voices** (Azure Neural HD, Google Chirp HD) | 6-8/10. Clean and steady, but read-sounding. Azure has British, Australian, French, American and Swedish voices | Azure Neural HD about $22 for each 1M characters. All the calls are about 15,000 characters, so the cost is cents | Azure terms allow commercial use of the output | 1 day | An account and a key are needed. Less character than ElevenLabs |
| **C. An open model on this Mac: Chatterbox** (Resemble AI, MIT licence) | 6-8/10 (vendor claims beat ElevenLabs in blind tests; not verified). It has emotion control, and it speaks French and Swedish | Free. A download of about 3-5 GB (the model and PyTorch) | MIT: commercial use allowed | 1 day | To make a voice, it clones a short reference clip. That clip must be a voice we have the rights to (an actor we hire, or a public-domain recording, for example LibriVox). Cloning a real person's voice needs that person's consent: never clone a real umpire |
| **D. Licensed real recordings** (stock libraries) | 10/10 for a few generic calls ("Out!", "Fault!", "Let", "Quiet please"). They cannot say "Advantage Scout" or the score with our names | About $5-50 for each sound on stock sites | A standard stock sound licence | 1 day | Good for the line judges only. Real broadcast audio of real umpires belongs to the tournaments and broadcasters. We cannot license it at a sane cost |

## Recommendation

1. **Now:** hire voice actors for the umpires (option A). This is the only way to be sure of 10/10. Five venues cost about $750-2,500, depending on the marketplace and on union rules.
2. **While we wait, or as a fallback:** make the calls again with ElevenLabs (option B) on a one-month plan, for a 7-9/10 voice in 1-2 days.
3. **Line calls:** use a real recorded "Out!" and "Fault!" from an actor (option A), or from a stock library (option D).

Every purchase and every licence is Nelson's to make. I have bought nothing and signed nothing.

## Samples

Nelson said yes (2026-10-23) to the Chatterbox download, and the samples are on the A/B page (section 4: A is today's Kokoro call, B is Chatterbox). Options A, B and D need an account or a purchase, so they have no samples.

How the Chatterbox samples were made: Chatterbox 0.1.7 (MIT) on this Mac, with the English model for SW19, Melbourne, New York and Stockholm, and the multilingual model for Paris (French). Each voice clones a short reference clip. To clone no real person, each reference is that venue's Kokoro voice (synthetic, Apache 2.0) reading a neutral passage. Chatterbox keeps the timbre and gives a more human delivery. The umpire is calm (exaggeration 0.35), and the line judge shouts (0.9). Chatterbox puts an inaudible watermark (Perth) in every output, to mark it as made by AI. Scripts: `cbx_refs.py` and `cbx_samples.py` in the session scratchpad.

## Size in the game

There is no change. The calls stay one sprite for each venue, about 360-550 KB, and a match loads only its own venue. A recording from an actor needs the same file names. `art/sound/tools/make_calls.py` builds the sprites, and a small change lets it read recorded WAV files in place of the model.
