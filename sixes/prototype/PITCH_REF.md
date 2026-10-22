# Pitch / square / outfield reference (v22)

Broadcast and on-ground stills reviewed for the v22 pitch rebuild. Visual reference only. No images are copied into the game.

| Look | Source | What we took |
|---|---|---|
| MCG drop-in (firm, tan) | r/Cricket photo of the 2018 Boxing Day pitch: https://www.reddit.com/r/Cricket/comments/a9it68/mcg_pitch_for_the_boxing_day_test/ (image https://i.redd.it/sqsscw7wzh621.jpg) | Pale tan strip with straw and green speckle, fine surface cracking, uneven grass at the edges. The square is a shorter, darker mown green with stripes running the length of the pitch. The strip edge reads clearly but isn't a printed rectangle. |
| MCG preparation | ESPNcricinfo "Inside the MCG's pitch reboot": https://www.espncricinfo.com/story/inside-the-mcg-s-pitch-reboot-1169758 ; Fox Sports: https://foxsports.com.au/cricket/the-ashes/how-the-mcg-pitch-which-produced-the-boring-boxing-day-draw-came-to-be/news-story/5438953f8c1a3a2f5e2a14ecef8cf5e4 | Grass rolled into a hard surface that bakes quickly. Firm and tan, with modest cracking. |
| Lord's (greener, slope) | NDTV first look, 2025: https://sports.ndtv.com/england-vs-india-2025/first-look-of-lords-pitch-for-india-vs-england-3rd-test-out-and-its-scary-images-inside-8843206 ; Times of India: https://timesofindia.indiatimes.com/sports/cricket/india-tour-of-england/green-tinge-slope-and-the-lords-india-batters-set-for-their-first-england-challenge-third-ind-vs-eng-test-from-july-10/articleshow/122323872.cms ; The Athletic on the slope: https://www.nytimes.com/athletic/6482874/2025/07/10/lords-cricket-ground-slope-england-india/ | Green tinge on a lighter strip. The 2.5 m north–south slope is shown only as shading across the field, because the sim's ground is flat. |
| Green seamer | Sporting News, Headingley 2025: https://www.sportingnews.com/uk/cricket/news/green-surface-no-spin-first-look-headingley-pitch-ind-v-eng-1st-test/07df20706d90e656c31405b2 ; OneCricket, Old Trafford: https://cricket.one/cricket-news/first-look-of-old-trafford-pitch-out-gambhir-and-gill-engage-in-intense-chat-post-inspection/687e19b47da7f77e4c98f4c7 | Even grass cover that is shaved before the toss, so a green tint survives on match day. |
| Eden Gardens / dry turner | New Indian Express: https://www.newindianexpress.com/sport/cricket/2025/Nov/15/tense-surface-frankenstein-pitch-puts-microscope-on-unwatered-eden-deck ; Telegraph India: https://www.telegraphindia.com/sports/cricket/googly-that-stumped-the-hosts-bid-to-make-eden-pitch-spinner-friendly-backfires-prnt/cid/2133144 ; Tribune: https://www.tribuneindia.com/news/cricket/eden-gardens-pitch-slammed-as-mockery-of-test-cricket-ex-cricketers-call-it-unplayable/ | Dry, cracked from day 1, with cracks widening and dust appearing. Rough builds at one end, outside the right-hander's off stump. |

Implementation map, in `src/venues/pitch.js` and `config.venues[vid].pitchChar`:
- **Strip:**
  - `base`/`bare` colours
  - `green` (live grass)
  - `dryPatch`
  - `cracks`/`crackLen` (cracks run mostly across the strip)
  - `ends` (worn creases)
  - `footmarks`: bowlers land around the return crease, follow-through rough forms 2–5 m in front, and the batter's guard mark
  - `sheen` (roller bands)
- **Square:** `square` colour. Up to 4 older strips on each side, each with recovering grass, scuffed ends and faded old creases. Soft alpha edge into the outfield.
- **Outfield:**
  - `stripeW`/`stripe`: mowing stripes that swap light and dark with the camera direction
  - `patch` (dry patchiness)
  - `wear`: run-ups, the umpire spot and fielding positions
  - `dew`: sheen toward the sun
  - `slopeShade`: Lord's only
