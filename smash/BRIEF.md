# Scout Smash: design brief (draft, 2026-10-20)

Scout Smash is a tennis game in the Scout family, published by MM Studios. It is a social leaderboard game, like Scout Sixes.

## Decisions so far (Nelson, 2026-10-20)

1. **Scoring: real tennis scoring.** 15-30-40, deuce and advantage, tiebreaks, sets. No invented points system.
2. **Controls: assisted movement.** Scout runs to the ball automatically (Wii Tennis feel). The mouse drag sets the shot and its timing, as in Sixes. (The first greybox also had a manual mode; decision 5 removed it.)
3. **Realism is the core.** Opponents, surfaces and racquets must feel different and real. You choose your racquet.
4. **Start with a greybox** to test physics and mechanics. Done: see `README.md`.
5. **Raise the skill ceiling through footwork and swing shape** (Phase A and B, 2026-10-20). Manual movement is gone. The assist always runs Scout to the ball. WASD is POSITION while the ball goes away (rush the net, defend the baseline) and FOOTWORK while it comes to you (step in, drop back, open or closed stance). The drag shape sets the spin (whip = topspin, stop = flat, hook = slice). Split step and dive added. Each opponent now sends a different mix of balls.

6. **Skill levels are difficulty, not features** (2026-10-20). Beginner teaches the full shot patterns with a helper on: large timing windows, a bigger sweet spot, smaller penalties, and a coach that reads each ball and says what to do. Higher tiers remove the help, never a shot.

7. **Racquet physics is crucial** (2026-10-20). Pace, spin and mishits come from real impact physics: effective mass at the impact point, apparent COR, swing path, twist, string type and tension. Each opponent plays their own racquet and strings.

## Pillars

- You learn it in 30 seconds and you master it in 30 days.
- Each day is one fair puzzle that all players share.
- A session takes a few minutes.
- Players share the result in group chats.
- It is clearly from the same family as Sixes: Scout, the rabbit-name legends, the result card, the streak.

## The game today (greybox)

- **Opponents (retired legends, rabbit names):** Dusty Moonballer (club hitter), Bjorn Boing (topspin baseliner), Martina Navrabbitova (lefty serve and volley), Michael Chomp (counterpuncher), Pete Hopras (big server), Steffi Grass (forehand hunter), and a ball machine for practice.
- **Surfaces:** grass (London SW19), hard (Melbourne), clay (Paris).
- **Racquets:** Cabbagehead Speed MP 100, Wilsnout Pro Stalk 97, Rabbolat Pure Hare-o 100, Prance Hyper Nibbler 110. Each has real specs (head, mass, balance, pattern, stiffness) that drive the physics.
- **Formats:** tiebreak, short set, one set, best of three.

## Open decisions

1. **The daily format.** Options with tennis scoring:
   - **Daily Tiebreak:** first to 7 against today's opponent on today's surface. About 3 minutes. The leaderboard ranks wins first, then the margin (7-0 beats 7-5), then the fewest unforced errors.
   - **Daily Short Set:** first to 4 games. About 10 minutes. Ranks by games, then points won.
   - Recommendation: Daily Tiebreak. It fits the Sixes session length, and a tiebreak is tennis's natural "one more go" unit.
2. **Racquet choice and fairness.** If players choose their racquet in the daily, the leaderboard can show the racquet as a tag, and players can filter by it.
3. **Helper and fairness.** The helper changes timing tolerance. The daily could fix the helper level, keep separate boards per level, or show the level as a badge on the score.
4. **What realism adds next:** player attributes (speed, reach), wind and heat in the daily seed, ball wear.

## Social layer (shared with Sixes)

- One daily seed fixes the opponent, the surface, the conditions and the opponent's random choices. Rallies still differ between players, the same way a golf course is the same for everyone but every round is different.
- Only the first attempt each day counts. Replays are practice.
- Server leaderboards: Today, Friends, This week. Each result shows a percentile line.
- Verified scores: the client sends the seed and its input log, and the server replays the deterministic sim.
- Share card: an image plus a text strip with no emoji (MagicMarkets copy rule), for example `Scout Smash 042 · Steffi Grass · Grass / Won 7-5`.
- Challenge links (a friend plays the same seed), clubs for group chats, ghost replays, and Scout Rankings (rolling 4-week ranking points, like the tour).
- Build this layer once for both games. Sixes is live today and can test it first.
