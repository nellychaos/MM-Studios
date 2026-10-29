# Scout Smash: the guided first match

Status: approved by Nelson (2026-10-22, "go with the onboarding defaults": this order, the card leaves after 3 dailies or when done, the beginner opponent for steps 5 and 7). Built on branch `onboarding`.

## The problem

A new player sees the title, a "New to Scout Smash?" card that starts the drills, and the How to play screen. The drills teach shot patterns, but nothing walks a phone player through the thumb pad, the swipe, the serve footwork, the split step and the dive in a real point.

## What it is

A guided first match of about two minutes. It teaches one thing at a time, in play, on the hard court in the default venue. Each step has:

- a **prompt**: one or two short lines in a card at the top of the screen;
- a **soft target**: a small count that shows as dots in the card (for example, 3 balls in). Misses never count against the player;
- a **ghost hint**: an animated gesture drawn over the court (a thumb on the pad, a swipe arrow, a pulse, a key cap). It shows the gesture at the moment it is needed, and it fades when the player does it;
- a **Skip** button. Skip is always there. After 8 tries without the target, the Skip button pulses and the card says "Skip is fine. The drills cover this too."

The step moves on when the target is met (a short "Done" tick, then the next prompt), or when the player skips.

Touch players see touch words and touch ghosts. Keyboard players see the same steps with key words and key caps. The words come from one table per step, with a `touch` and a `keys` line, so the two stay in step.

## The steps

| # | Step | Who feeds | Prompt (touch) | Prompt (keys) | Soft target | Ghost hint |
|---|---|---|---|---|---|---|
| 1 | Move | Ball machine, held (no feed) | Put your left thumb down anywhere in the lower left. Push it to move. | Hold W, A, S or D to move. | Move up, down, left and right (4 dots) | A thumb ring at the pad spot, with an arrow to the next direction still needed. Keys: W A S D caps, the next one lit |
| 2 | Timing the swing | Ball machine, rally balls | Swipe up anywhere on the right. Let go when the ring on the ball turns green. | Hold J. Let go when the ring on the ball turns green. | 3 balls in | A finger swipes up on the right half as the ball comes; it "lets go" when the timing ring is green. Keys: a J cap that lights on green |
| 3 | Aiming the swing | Ball machine, to the forehand | The swipe direction is the aim. Swipe up and to the left: cross-court. | Hold the left arrow with J to aim left: cross-court. | 2 balls cross-court and in (was 3 until 2026-10-29: DIFFICULTY.md) | An angled swipe arrow, plus a target ring on the far court where cross-court lands |
| 4 | Serve | You serve, no return (the serve drill) | Tap to toss. Then swipe up and let go near the top of the toss. | Press Space to toss. Then hold J and let go near the top of the toss. | 2 serves in. One thing: the toss and the swing. The kick and the slice are the Practice drills' (was a flat, a kick and a slice until 2026-10-29: DIFFICULTY.md) | A tap pulse for the toss, then the swipe that lets go at the top of the toss |
| 5 | Split step and position | Dusty Moonballer, real rallies (points do not count) | After your shot the ring turns blue: the pad moves you. Then let go. Be still when Dusty hits. | After your shot the ring turns blue: WASD moves you. Let go before Dusty hits. | 3 split steps: you moved after your shot, and you were still when Dusty hit | A pad "push" ghost after Scout's hit, then a "let go" pulse as Dusty swings. "Wrong-footed" shows if the player is still moving |
| 6 | Dive | Ball machine, one hard short angle (Scout starts across the court) | Out of reach. Double-tap the pad toward the ball. | Out of reach. Double-tap D toward the ball. | 1 dive | Two taps on the pad, then an arrow toward the ball. Time slows (as the Z slow motion) while the ball is out of reach and no dive has started |
| 7 | Scoring | Dusty Moonballer, one game, Scout serves | Win points: 15, 30, 40, then game. At 40-40 it is deuce: win two in a row. | (same) | Play the game out, win or lose | A pulse round the scorebug after each point, with the call ("15-0", "Deuce") in the card |
| 8 | The daily | A card, not a court | The Daily Tiebreak: one tiebreak a day, first to 7, the same for every player. Your first go each day is the ranked one. Later goes are practice. | (same) | None | None. Buttons: Play today's Daily (ranked), Try the drills, Menu |

About 10 s for step 1, 15-25 s for each of steps 2-6, 40 s for the game: about two and a half minutes for a player who does every step, less with skips.

### The helper and the coach

- The guided match always plays at the Coach helper (the biggest timing windows, the ball path, the timing ring), whatever the player set. It does not change the saved helper.
- The coach panel stays quiet in steps 1-6, so the step card is the one voice. In step 7 the coach comes back (it reads the ball and reviews the shot), so the player sees it once before a real match.

## Where it starts

- **First visit:** the title's "New to Scout Smash?" card changes from the drills to the guided match. "A guided first match. About two minutes, one thing at a time." Button: **Start**.
- **Part done:** the same card says "Your first match. Step 4 of 8: the serve." Button: **Carry on**.
- **Done:** the card goes away. It also goes away when the player has 3 dailies on the device, so it never nags a player who learned by playing.
- **How to play:** a plate at the top: "Guided first match. About two minutes." Button **Play it** (from step 1). When a run is part done: **Carry on from step 4** and a **Start again** link.
- The drills stay where they are (Practice), and the last card points to them.

## Never forced, saves progress

- Skip on every step. The pause sheet (Esc, or the pause button) works as in any practice: Resume, Settings, How to play, Leave the court.
- Progress is saved on the device after every step: key `mms.guide.smash` in the core storage, `{ v: 1, step, done, skipped: [...] }`. A player who leaves comes back to the start of the step they left (the count inside a step is not saved).
- Starting it again from How to play resets the run.

## It never touches the daily

- The guided match is its own mode (`guided`). It is practice: `ranked()` is false, so it never calls the daily store (`mstore.start`, `progress`, `save`, `leave`), never logs inputs for a replay check, and never writes a result or a streak.
- The last card's **Play today's Daily** is the one way out to the daily, and it is the player's own tap. The button says "ranked" when today's ranked go is still open, and "practice" when it is used.
- Test: a full guided run in the browser leaves the core's daily records unchanged (checked before and after).

## Words

- MM Studios voice (`MM Brand Assets/design.md` section 9): short, clear, composed. Sport, not gambling. No em or en dashes, no emojis, no exclamation marks in the steps.
- One verb per line. The same word for the same thing: "the pad", "swipe", "let go", "the ring".
- "Done" on a met target. No "Great job", no "Amazing".

## How it is built

| Part | File | What |
|---|---|---|
| Step runner | `core/mm-studios-guide.js` | Game-free: the step list, counts, skip, save and resume (a storage key), change events. In the core since 2026-10-22 (the platform session) |
| Ghost hints | `core/mm-studios-guide.js` | Game-free canvas drawings: thumb ring, swipe (finger dot with trail and arrow), double tap, pulse ring, key cap, "let go" ring. MM orange and cream |
| Step card | `core/mm-studios-guide.js` | A DOM card in the MM Studios classes: kicker ("First match, 3 of 8"), prompt, target dots, Skip |
| Smash steps | `smash/tutorial.js` | The 8 steps: setup (feeds, opponent, server, start spot), the check on sim events (hits, serves, dives, split steps, the score), the ghost for each, the words for touch and keys |
| Hooks | `smash/game.js` | A `guided` mode in `startMatch` and `newPoint`, a tick and a draw call in `frame`, `onResult` for the guided mode, the title card, the How to play plate, the HUD space under the card. No sim change: the tutorial feeds are passed as extra drills in a copy of the config |
| Hook | `smash/touch.js` | `T.home(W, H)`: where the idle pad sits, for the ghost |

## Sixes

The Sixes session gets this file, `core/mm-studios-guide.js` and the step table shape, so it can build the batting version in `sixes/` (for example: move the feet, the timing ring, the aim, leave the ball, run between the wickets, then the Daily Field). Both games load the same runner, ghosts and card from the core (the platform session moved them there on 2026-10-22).

## Tests

- `node smash/test.js`: new checks for the runner (advance, skip, save, resume, done) and for each step's check on real sim runs (the bot meets the timing, aim, serve and dive targets; a still bot earns split steps; a moving bot is wrong-footed and earns none).
- In the browser: the whole run at 375x812 with simulated touch, and on desktop with the keyboard: every step, Skip on each, leave and resume, replay from How to play, and the daily records unchanged.

## Built notes

- **Clear view (2026-10-23, Nelson: the tutorial hid the server).** With the default Broadcast camera, the far end of the court (camera.js `farZone`: the doubles width, from 9 m out to 4.5 m behind the baseline, up to the top of the toss) is kept clear. The card takes the first of full, compact (title, dots and Skip in one row, then the words) and mini (that row only), at full width or narrowed to end left of the far end, that stays clear (tutorial.js `placeCard`). On a touch screen it also ends above the idle thumb pad and its hint, and touches pass through the card (only Skip takes a tap). The shot feedback words go under the card, or in a clear gap between the card, the far end and Scout's end (`feedbackSpot`). The coach panel steps aside in the guided match when it would cover the far end or Scout. With Larger text on a small landscape phone there is no clear place; there the card fades while the opponent serves, feeds or hits, and the feedback words are left out. `node smash/test.js` checks it at 11 screen sizes and both text sizes against every opponent and Scout contact of a guided run.

- The beginner opponent is `opponents.dusty`; every prompt reads its name from `config.js`, so a rename flows through.
- The card sits top left under the scorebug (when there is one), clear of the Cam, Sound and Pause buttons, and it hides under the pause sheet. Key-cap ghosts sit lower right on a wide screen, clear of Scout.
- The dive ball: the machine feeds a hard short angle (31-33 m/s, 3-4 m past the net, 4.3-4.7 m wide) with Scout starting across the court. In the sim the assist marks it out of reach on every surface, so the dive is always allowed.
- Words: no dashes, emoji or exclamation marks (a test checks the step table).
