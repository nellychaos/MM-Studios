# Scout Smash and Scout Sixes venue audit (2026-10-29)

Each Smash opponent and court, each Sixes bowler and ground, and the two Daily pools, scored 1-5 for interest: the variety of shots asked for, risk and reward, a clear identity, and a fair difficulty. The scores come from the harness numbers below, not from reading the config. The method is Swing's (`golf-v3/HOLE-AUDIT.md` on the `swing` branch): score everything, redesign only the 1s and 2s, keep the rest.

Branch `venue-conditions` (the branch name `venues` was taken by the merged venue-art branch), on top of `difficulty`. Not merged, not pushed, not deployed.

## Run it

```
node tools/difficulty/venues.js                        # every table below (about 6 minutes on a quiet machine, 30 on a loaded one)
node tools/difficulty/venues.js --only smash --k 2     # one game, bigger samples
DIFF_ROOT=<a checkout> node tools/difficulty/venues.js --json before.json   # measure other code
```

The bots are the difficulty harness's (`DIFFICULTY.md`, "The bot players"). Smash: a median player at Hints (the Daily's default) on the hard court unless the column says otherwise, 40-60 points per cell. Sixes: a median batter at Hints, 60 balls per cell. Small samples: a difference under about 8 points in a share is noise.

## Scout Smash: opponents

| Opponent | Tier | Won at Hints | Rally | Ball variety | Score | Notes |
|---|---|---|---|---|---|---|
| Tim Henmunch | Beginner | 93% | 4.3 | 0.63 | 3 | Club hitter: half the balls are short, short rallies. Easy by design. Keep. |
| Bjorn Boing | Intermediate | 72% | 7.1 | 0.65 | 4 | Heavy topspin: 61% of the balls are high balls. Now plays like the clay specialist he is (see clay). Keep. |
| Martina Netratilova | Advanced | 65% | 6.1 | 0.85 | 5 | Lefty serve and volley: 40% of her shots are at the net, the most varied balls of all. Keep. |
| Novak Jogovic | Advanced | 78% | 7.9 | 0.66 | 3 | Deep, heavy counterpunching, long rallies. His ball mix is close to Bjorn's. Candidate later. |
| **Pete Hopras** | Elite | 47%→53% | 8.4→6.8 | 0.71→0.80 | 2→4 | The big server served 0% aces at Hints, put 47% of first serves in and played the longest rallies of all. **Redesigned.** |
| Andy Furry | Advanced | 75% | 7.3 | 0.84 | 4 | Slice, lob and drop: draws Scout in (10% volleys), varied. Keep. |
| Lleyton Chewitt | Intermediate | 70% | 7.0 | 0.72 | 3 | Flat runner with a lob. Clear enough; close to Bjorn in difficulty. Keep. |
| Steffi Grass | Elite | 57% | 8.2 | 0.63 | 4 | Flat forehands into the corners (31% wide balls), no net play. The hardest at Off. Keep. |

Ball variety = how evenly the balls Scout has to play spread over the coach's six reads (rally, high, low, short, wide, volley): 0 = always the same, 1 = all equally often.

## Scout Smash: courts

| Court | Rally | Rally ball after the bounce: peak, pace | Scout contact height | Aces for, against | Score | Notes |
|---|---|---|---|---|---|---|
| Grass, London SW19 | 7.6 | 0.74 m, 11.8 m/s | 1.06 m | 6%, 2% | 4 | Low and fast: 18% low balls, the most aces. Keep. |
| Hard court, Melbourne | 6.8 | 1.09 m, 11.3 m/s | 1.40 m | 4%, 1% | 3 | The reference court, a true bounce. The difficulty curves are measured here. Keep. |
| **Clay, Paris** | 6.9→7.2 | 1.15→1.30 m, 11.4→10.0 m/s | 1.45 m | 4%→1%, 2%→1% | 2→4 | Played like the hard court: the same rally pace, rallies no longer, and Bjorn Boing (the clay specialist) easier there than on hard. **Redesigned.** |
| **Hard court, New York** | 6.8→6.3 | 1.09→1.19 m; slice 8.9→10.1 m/s | 1.39→1.49 m | 5%→6%, 0%→1% | 1→3 | The Melbourne court exactly (same numbers in every column). **Redesigned.** |
| Carpet, Stockholm | 7.7 | 0.89 m, 11.2 m/s | 1.17 m | 5%, 1% | 3 | Indoors, low and fast. Clear, but harsh for big hitters: Steffi Grass wins 83% of points against a median player at Hints here. Not in the Daily. Keep; see the notes for depth. |

The peak and pace columns are the same 25 m/s, 1800 rpm rally ball landing 3.4 m inside the baseline (`smash/physics.js`, no players).

## Scout Sixes: bowlers

| Bowler | Runs per ball | Out per ball | Good batter at Light: runs, out | Where the runs go (variety) | Score | Notes |
|---|---|---|---|---|---|---|
| Club medium | 1.30 | 15% | 1.08, 33% | 0.94 | 3 | A gentle wobble, runs all round. But a good batter at Light edges 40% of balls and is out on a third of them, more than against any quick. A higher bounce, less movement or more pace did not change that, so the cause is in the bot batter (slow balls), not the bowler. Keep; a playtest decides. |
| Swing quick | 1.63 | 8% | 1.52, 12% | 0.91 | 3 | Swing and a third short balls. The most generous bowler in the Daily. Keep. |
| Off-spinner | 0.78 | 15% | 0.63, 25% | 0.77 | 4 | Turn away from the bat, 48% dots, bowled and lbw. Keep. |
| **Club off-spin** | 0.75→0.95 | 13%→15% | 0.48→0.83, 22%→15% | 0.47→0.78 | 2→4 | A slower copy of the Off-spinner, as hard as him for a good batter, and no runs at all to leg. **Redesigned.** |
| Express quick | 1.15 | 17% | 1.42, 18% | 0.93 | 4 | Pace and swing, caught behind and bowled. Keep. |
| Leg-spinner | 1.08 | 8% | 0.83, 23% | 0.69 | 4 | Leg-break, googly and top-spinner. Keep. |
| Mystery spinner | 1.05 | 8% | 0.72, 17% | 0.78 | 3 | Both ways off one action. No edges at all; the threat is in the line more than in play. Free play only. Keep. |
| Bouncer specialist | 1.15 | 12% | 0.88, 22% | 0.83 | 4 | 63% short balls, 54% of the runs behind square, caught 6 of 7 wickets: hook or duck. Keep. |

## Scout Sixes: grounds

| Ground | Runs per ball | Out per ball | Fours | Height at the batter (pace, spin) | Swing | Turn | Score | Notes |
|---|---|---|---|---|---|---|---|---|
| Kolkata (Dustbowl) | 1.18 | 14% | 12% | 0.64, 0.36 m | 1.74 | 1.49 m/s | 4 | Low and turning: the most turn by far, spin the main danger. Keep. |
| London NW8 (Overcast shire) | 1.11 | 12% | 5% | 0.69, 0.40 m | 3.60 | 0.87 m/s | 4 | The most swing and seam, a slow outfield (5% fours). Keep. |
| Melbourne (Big bowl) | 1.11 | 12% | 10% | 0.89, 0.53 m | 2.23 | 0.92 m/s | 4 | The highest bounce and the longest rope. Keep. |
| Nether Snuffling (Village green) | 0.97 | 14% | 8% | 0.58, 0.32 m | 2.85 | 1.08 m/s | 3 | Slow and low with a 50 m rope, the lowest scoring. Free play and depth's Vicarage event. Keep. |
| **Bridgetown (Caribbean T20)** | 1.18→1.25 | 13%→13% | 14%→17% | 0.86→0.80, 0.51→0.44 m | 2.36→3.35 | 0.87→0.79 m/s | 2→4 | Melbourne with a 7 m shorter rope: every pitch number within 0.05 of Melbourne's. **Redesigned.** |

## The Daily pools (84 days from 2026-10-26)

| Pool | What comes up | Score | Notes |
|---|---|---|---|
| Smash Daily Tiebreak | 8 opponents on 3 courts; all 24 pairs in 84 days. Tiers: Beginner 11%, Intermediate 24%, Advanced 38%, Elite 27%. The same opponent two days running 15 times (random: about 10) | 4 | Varied and fair. New York and Stockholm are not in it. Keep. |
| Sixes Daily Field | 3 grounds and 5 two-bowler attacks; all 15 pairs in 84 days | 3 | Swing quick bowls on 57% of days; Club off-spin, the Mystery spinner, the Bouncer specialist, Nether Snuffling and Bridgetown never come up. Candidate later: it needs dated pools in `core/games.js` (Sixes has none, so any change would rewrite past days), and depth is editing that function now. |

## What changed (the redesigned items)

All changes are in the config files, plus one new court value in the Smash bounce. Numbers are the harness's, before → after.

- **Pete Hopras** (`smash/config.js`): first-serve error 0.8 → 0.55, serve and volley 0.45 → 0.7, net rush after a short ball 0.5 → 0.75, groundstroke error 1.7 → 1.8, depth error 0.85 → 0.9. Now the first-strike player his line says he is, and looser from the back: risk and reward for the returner.
  - On his serve: points of 3 shots or fewer 34% → 49%, aces at Hints 0% → 5%, net play 15% → 30%.
  - The rally on Scout's serve 10.5 → 9.5 shots; all points 8.4 → 6.8 shots.
  - Difficulty about the same: a median player at Hints 44% → 49% of points (120 points), a good player at Off 41% → 41%, the Elite Dailies at Hints unchanged.
- **Clay** (`smash/config.js`, `smash/physics.js`): bounce e 0.80 → 0.84, and the new `keep` 0.88 (the share of the pace the court keeps at the bounce; 1 when unset, so every other court is unchanged).
  - The rally ball after the bounce: peak 1.15 → 1.30 m, pace 11.4 → 10.0 m/s. The first serve at the baseline 20.2 → 17.8 m/s.
  - Rallies longer than on hard (7.2 against 6.8 shots), aces 4% → 1%.
  - The specialists now show (median at Hints, 120 points): Bjorn Boing on clay 71% → 62% (now harder than on hard, 69%), Steffi Grass 53% → 41% (close to her 43% on grass), Pete Hopras weaker there (54% against 49% on hard).
- **New York** (`smash/config.js`): e 0.78 → 0.82, mu 0.58 → 0.42. The lively hard court: a higher bounce than Melbourne (rally peak 1.09 → 1.19 m), and slice and flat balls skid through (slice 8.9 → 10.1 m/s, first serve 22.8 → 24.8 m/s). Rallies 6.3 shots, the shortest of the five courts.
- **Club off-spin** (`sixes/prototype/config.js`): slow, loopy and full. Speed 21 → 19.5, dip 0.8 → 1.6, lengths 3.4-6.4 → 5.0-8.4, line 0.55 → 0.8; off-break 80% → 65% with turn -1.0 → -0.85 and drift 0.3 → 0.9; arm ball 20% → 35% with drift -0.15 → -0.6.
  - A good batter at Light: 0.48 → 0.83 runs per ball, out 22% → 15%. So the Intermediate spinner is now easier than the Advanced off-spinner (0.63, 25%), as the ladder needs.
  - A median batter at Hints: 0.75 → 0.95 runs per ball, out 13% → 15%. Runs to leg 0% → 28%, dots 53% → 43%.
  - The risk and reward: drive the half-volleys, but the drift and the dip beat a batter who commits early (bowled, lbw, caught and played on).
- **Bridgetown** (`sixes/prototype/config.js`): the sea-breeze ground. Bounce 1.15 → 1.08, grip 0.82 → 0.8, swing 0.95 → 1.35, seam 0.95 → 0.9, turn 0.85 → 0.8, outfield 0.8 → 0.72, rope 65 m (unchanged).
  - Late swing (3.35 m/s2, second only to London NW8's 3.60).
  - A lower bounce than Melbourne (0.80 against 0.89 m), and the fastest outfield: the most fours (17%) and the most runs (1.25 per ball) of the five grounds.

## Conditions per venue, shown before play

Each court and each ground has one short line of its conditions. The Daily card shows it as the last of its facts; the Smash court picker and the Sixes ground picker show it as the description.

| Game | Venue | The line | What it is in play |
|---|---|---|---|
| Smash | Grass, London SW19 | Low and fast. Slice skids through. | Rally ball peaks at 0.74 m, slice at 0.51 m |
| Smash | Hard court, Melbourne | True bounce at a medium pace. | The reference: 1.09 m, 11.3 m/s |
| Smash | Clay, Paris | Slow and high. Topspin kicks up. | 1.30 m, 10.0 m/s |
| Smash | Hard court, New York | Lively. A higher bounce, a quick skid. | 1.19 m; slice and serves faster than Melbourne |
| Smash | Carpet, Stockholm | Indoors, fast and low. | 0.89 m, slice skids (10.4 m/s) |
| Sixes | Kolkata | Dry and low. Spin turns square. | Turn 1.43 m/s, the most of the five grounds |
| Sixes | London NW8 | Cloud cover. It swings and seams. | Swing 3.60 m/s2, seam 0.38 m/s |
| Sixes | Melbourne | Hard and bouncy. A long rope. | Height 0.89 m, rope 72 m |
| Sixes | Nether Snuffling | Slow and low. A short rope. | Height 0.58 m, rope 50 m, slow outfield |
| Sixes | Bridgetown | Sea breeze swing. A quick outfield. | Swing 3.35 m/s2, 17% fours |

Files: `smash/config.js` (the surfaces' `blurb`), `smash/game.js` (`courtLine` adds it to the Daily card), `sixes/prototype/config.js` (the venues' `plays`), `sixes/prototype/src/ui/menu.js` (`groundLine` on the Daily card, the picker description), `sixes/prototype/app3d.bundle.js` (rebuilt).

## The curve check

`npm test` passes: all 17 curves of `DIFFICULTY.md` are on target. The curves are measured on the hard court and the Daily grounds, which this branch does not change. So the changed courts were also measured against the Smash curves directly (median of 80 points, before → after):

| Court | SM3 (>= 0.6) | SM4 (>= 0.5) | SM5 (<= 0.4) | SM10 (<= 0.15) |
|---|---|---|---|---|
| Clay | 0.69 → 0.69 | 0.53 → 0.57 | 0.34 → 0.31 | 0 → 0 |
| New York | 0.71 → 0.81 | 0.57 → 0.59 | 0.25 → 0.36 | 0 → 0 |

The Daily Tiebreak at Hints for a median player over 28 days: 71% of Dailies won, before and after. Club off-spin and Bridgetown are not in the Sixes Daily, so SX3-SX7 do not move.

## Ranked replays that change

The sim changes are the clay court and Pete Hopras. Past Smash Dailies played on clay or against Pete replay differently: No. 1 (2026-10-20, Novak Jogovic, clay), No. 3 (10-22, Pete Hopras, grass), No. 5 (10-24, Bjorn Boing, clay), No. 6 (10-25, Pete Hopras, hard), No. 9 (10-28, Tim Henmunch, clay) and No. 10 (10-29, Tim Henmunch, clay). The `difficulty` branch's helper changes already change every Hints Daily. No Sixes Daily changes. No old logs are kept (Nelson, 2026-10-23 and 24).

`api/test.js` "an edited score is flagged" made its edited score from the honest one; today's honest Daily on the new clay is 7-0, so the edit was also 7-0 and nothing was flagged. The test now always edits to a different score.

## For depth (the weekly events from 2026-11-02)

- The Croissant Crawl (Bjorn Boing, clay): clay is now slower and Bjorn is stronger there (median at Hints 71% → 62% of points).
- The Pretzel Night Session (Lleyton Chewitt, New York): New York is now the lively court (median at Hints about 69%).
- The Lawnmower Shootout (Pete Hopras, grass, from 2-4 down): Pete now wins short points on serve; on grass a median player at Hints wins 41% of points.
- The Flatpack Indoor Classic (Steffi Grass, Stockholm, first to 10) is unchanged by this branch, but it is the hardest pairing measured: a median player at Hints wins 17% of points.
- The Calypso Slogfest (Bridgetown, express and bouncer, chase 28 off 12): Bridgetown now scores more (1.25 runs per ball against 1.18), with a lower bounce for the bouncer. Check the target.
- The Vicarage Tea Interval (Nether Snuffling, club medium and club off-spin, chase 30 off 12): Club off-spin now gives away more runs (0.85 against 0.65 per ball there). Check the target.

## Consider next, after a playtest

1. The Sixes Daily pool: dated pools for Sixes (like Smash's), then a sixth attack with the Bouncer specialist and Bridgetown as a fourth ground. Change it from a future Monday only.
2. Novak Jogovic: more lobs and defence so his balls differ from Bjorn Boing's.
3. Club medium against a good batter at Light: watch real players; the bots edge it 40% of the time.
4. Stockholm against the big hitters: Steffi Grass and Pete Hopras win 66-83% of points against a median player at Hints there.
