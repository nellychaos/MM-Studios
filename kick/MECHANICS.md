# Scout Kick mechanics

The movement and ball model under the game. Code: `physics.js` (players, traction, reach times, first touch, gait), `sim.js` (ball), wired into `moments.js` (defenders, runs, pass evaluation), `rules.js` (loose ball races) and `game.js` (animation). Sandbox: `lab.html`. Checks: the mechanics block in `test.js`. Everything is a fixed step (1/120 s in the ball sim, 1/20 s in the moment model) with only + - * / and sqrt plus fixed series, so replays agree bit for bit.

## Players

| Quantity | Model | Value | Published range |
|---|---|---|---|
| Top speed | per player from a seed hash | 8.3 to 9.9 m/s (mean 8.95) | Pro footballers peak at 8.5 to 9.5 m/s, some reach 10 m/s (Haugen 2014; Bradley 2009 match data) |
| Start | force velocity line, a = a0 (1 - v/vmax) | a0 9.4 to 11 m/s2 | Sprint F0 is 7 to 10 N/kg in team sport players (Samozino 2016; Morin and Samozino 2016). We use the horizontal acceleration at v = 0 |
| Mean acceleration over the first 2 s | follows from the above | about 3.8 m/s2 | 3 to 5 m/s2 (the brief; Varley 2012 GPS data) |
| 0 to 10, 20, 30 m | the same curve, from rest | 1.88, 3.08, 4.21 s | 1.7 to 1.9, 2.9 to 3.1, 4.0 to 4.3 s (Haugen 2014 elite soccer; Little and Williams 2005) |
| Braking | cap 7.5 m/s2 times grip | stops from a sprint in about 1.2 s, 5 m | Peak decelerations of 5 to 9 m/s2 (Harper 2019 review) |
| Friction circle | total horizontal acceleration at most C x grip | C = 10 m/s2 dry | Shoe to natural turf traction coefficients near 1.0 to 1.5 (Villwock 2009; Twomey 2011) |
| Lateral pull | the circle less 38 percent at top speed | turn radius = v2 / a_lat, about 8 m at 8 m/s | Curved sprinting slows with tighter radius (Chang and Kram 2007; Churchill 2016) |
| Turning the body | 11 rad/s slow down to 3.2 rad/s at top speed | heading separate from velocity | |
| Plant and cut | a direction change over 60 degrees at more than 3 m/s costs 0.09 to 0.17 s with no drive | a 90 degree cut at 7.5 m/s keeps about half the speed | 90 degree cuts exit at about 50 to 65 percent of entry (Dos Santos 2018) |
| Backpedal, side shuffle | the speed cap falls with the angle between body and motion | 50 and 60 percent of top speed | Backpedal 4 to 5 m/s, lateral shuffle 4.5 to 5.5 m/s (Sheppard and Young 2006) |
| Reaction | a goal that jumps more than 2 m waits his reaction | 0.26 to 0.42 s by difficulty | Simple reaction to a ball 0.2 to 0.3 s, a decision more (Williams 2002) |
| Slip | a cut whose lateral demand v2 sin2 is more than 60 grip2 | dry about 7.7 m/s at 90 degrees, wet about 6.2 m/s | The rule is ours (a stumble of 0.4 s at 45 percent grip). The sources bound it: wet natural grass gives 10 to 25 percent less traction than dry (Twomey 2011), and required friction in sharp cuts approaches the available traction only near full speed (Sterzing 2009). Tests: wet slip speed is 0.8 of dry, no dry 90 degree slip below 7 m/s, no wet 45 degree slip at full sprint |
| Arrival | the speed he can still stop from with 85 percent of his braking | no overshoot and no wobble at the spot | |

Reach times use a closed form: he keeps moving as he was through his reaction, kills his sideways speed, brakes off any backward speed, then runs the force velocity curve from his speed toward the spot. The test checks it against the stepped body. The direction he finally runs is taken from where his reaction drift leaves him, and a cut that would slip pays the slip's lost drive (0.4 s x 0.55). On eight hard cases the closed form is within 10 percent of the stepped body dry (it was 22) and 18 percent wet (it was 33); straight and gentle runs are within 5 percent.

## Pitch

| | Dry | Wet |
|---|---|---|
| Player grip (scales the friction circle) | 1.0 | 0.8 |
| Ball rolling resistance (fraction of g) | 0.08, and 0.095 below 3 m/s | 0.064, and 0.076 below 3 m/s (a wet pitch runs) |
| Ball sliding friction at a skid or a bounce | 0.40 | 0.28 |
| Bounce restitution | 0.62 (falls 12 percent at hard impacts) | 0.56 |

Rolling resistance is set from the FIFA natural pitch rating system ball roll test (a 1 m ramp: 4.0 to 10.0 m is excellent, under 3.0 m or over 15.0 m is unacceptable; [FIFA Natural Pitch Rating System](https://digitalhub.fifa.com/m/58aa765dd3e85f26/original/FIFA-natural-pitch-rating-system_EN.pdf)). The model of that ramp is a thin shell leaving at 3.43 m/s along a 45 degree slope, so it meets the turf at 3.43 cos 45 horizontally with rolling spin of 3.43 / R. The slow ball sits at the grippy end of excellent (4.1 m dry, 5.1 m wet), so a bounce or a heavy touch dies without the old 2.2 m treacle, and the surface does not feel skiddy: sliding friction and bounce restitution stay at their natural values. The official 10 m/s and 6 m/s roll bands in test.js are unchanged.

A moment is wet about one day in four, decided from a hash of the seed so no moment changed shape. The pitch's look has no wet weather yet.

## Ball

- **Drag:** Cd is 0.47 below 10 m/s and 0.20 above 16 m/s, with a smooth crisis between. That is Re about 1.5e5 to 2.3e5 for a 0.22 m ball (Asai 2007; Goff and Carre 2009).
- **Magnus:** Cl = 0.8 S, capped at 0.32 (Goff and Carre 2009). Spin decays in flight at 0.01 + 0.0035 v per second.
- **Bounce:** an impulse model. Restitution acts on the normal, and Coulomb friction acts on the contact point of a thin shell (I = 2/3 m R2), so a bounce turns slide into topspin. A dropped ball rebounds 0.66 m from 2 m; the FIFA turf test band is 0.60 to 1.00 m.
- **Ground:** the ball skids with sliding friction until the contact point stops, then rolls against rolling resistance plus drag. A side foot pass leaves the foot with about half its rolling spin as topspin (Lees 2010).

| Check | Model | Reference |
|---|---|---|
| A 10 m/s ground pass rolls | 25 m dry, 29 m wet | 22 to 36 m on match grass (test.js); FIFA 1 m ramp 4 to 10 m is excellent |
| A 6 m/s pass rolls | 11 m | 10 to 18 m (test.js) |
| A 25 m/s free kick with 9 rev/s sidespin, at 25 m | 3.8 m of bend | up to about 4 m (Bray and Kerwin 2003) |
| A 30 m/s driven shot over 20 m | 0.77 s | |
| A 22 m/s lofted ball at 24 degrees | 30 m of carry, 1.8 s | |

## First touch, dribbling, gait

- **First touch:** difficulty = pace/24 + a height term + 0.18 when the ball comes from behind his run + 0.12 under pressure (a man within 3 m), plus 0.04 when wet. Past 1 it bounces off him and goes loose.
- **First touch sources:** match passes run about 10 to 20 m/s (Andersen and Dorge 2011), so a 10 m/s ball is an easy touch (0.42) and only a ball past about 24 m/s, or a hard ball with pressure and a ball from behind, goes heavy. Tests check those cases.
- **Dribbling (in the game now):** a carry is a run with the ball. The carrier starts from his speed on a force velocity curve to a dribbling top speed of 80 percent of his sprint, capped 7.2 m/s (carries at 5 to 7 m/s, Carling 2010). Touches come every 1 to 3 strides by speed and closer under pressure (pressure is the nearest defender inside 4 m). The ball runs out to about a metre ahead and comes back to the foot at the next touch. A hard carry under pressure or on a wet pitch is a heavy touch, and the ball runs 1.7 times further ahead. A carry is lost if a defender gets within 0.9 m of the man, or if a defender reaches the loose ball's spot between touches before the carrier does. Short carries are lost about 4 percent of the time.
- **Gait:** stride rate is 1.35 + 0.17 v strides a second, capped 1.4 to 2.4, and stride length makes up the rest of the speed (Weyand 2000; Mero 1992). The renderer leans the body with the acceleration it sees.
- **Foot sliding:** `tools/foot-slide.mjs` samples the stride clip with the body held still. The planted foot sweeps back at 1.28 m/s at timeScale 1, because Scout's legs are short and the sweep is 0.26 m. The slide is then |v - timeScale x 1.28|. The old cadence rule (gait rate / 1.78) slid 2.5 m/s at 4 m/s, 63 percent of ground speed, and 6.3 m/s at 8 m/s, 79 percent. The clip now plays at v / 1.28, up to 3x, so there is no slide up to 3.8 m/s and 4.2 m/s at 8 m/s, 52 percent. For short legs a faster step rate is the physical answer: cadence at a given speed goes with 1 / leg length. The rest would need a longer stride clip.

## Keeper

The keeper sets on the line from the ball to the goal centre and shuffles with a side step: 9 m/s2 to 3.2 m/s, which is the side shuffle cap, braking into his spot. He reads the shot after 0.22 s. A dive is a 0.1 s push off, then a launch at up to 4.2 m/s that the fall bleeds away, and his hands reach from 0.9 m to 1.4 m over the first quarter second. Elite dives show 3 to 4.5 m/s lateral COM speed and a 0.1 to 0.2 s push off (Spratford 2009; Ibrahim 2019). The bot's save rate on target is about 73 percent, and pro keepers save about 70 percent.

## Runs off the ball

A run keeps its force velocity start and now bends. A run in behind starts across the line and curls in. An overlap arcs wide, an underlap cuts inside, and a check comes short on a slight curve. The bend is a parabola off the chord, held so its peak curvature never asks for more than 6 m/s2 of sideways grip at the run's pace (4.8 wet). A test samples every bent run in 150 moments: the most it asks is under 6.5 m/s2.

## Team shapes

Out of possession the block is a unit at its line height (low, mid or high) with a template for 4-3-3, 4-4-2, 4-2-3-1 or 3-5-2. It shifts to the ball side, and the far side of the back row tucks in when the ball is wide. The nearest man presses, up to two midfielders sit in cover shadows of the most dangerous men ahead of the ball, the back row marks across and re-solves holes past about 11 m, and a run in behind is tracked by the nearest back defender, re-chosen every tick so markers hand runners on. In a counter the rest are on recovery runs on the body model. The line follows the ball, and when the holder is pressed tight with no run in behind started the back line steps up together, up to 3 m (the offside trap). Pressing unit (M5): once a pass is read (0.3 s) the midfielder or forward nearest where it is going closes the receiver to 1.5 m goal side of the arrival spot, and the back row stays in its line. On a trigger (the holder wide, a ball played back to him, a carry back toward his own goal, or a high press) a second man presses in a pair, running onto the inside short lane a third of the way out from the ball. Unused deep runners check back onside during the aim and grace window when the ball is not played to them.
Free eleven starts every possession from a goal kick (the keeper in the six yard box, the eleven in a build-from-the-back shape, the defending block set). There is no 4-touch cap. The attackers keep formation shape and width; they do not all come to the ball. At each new touch at most one man shows for it: a mid into a pocket about 12 m off the carrier when the ball is central, or a full back overlapping when it is wide. A third man, if any, runs beyond the ball, not toward the carrier. Everyone else stays in their lane, at least 10 m from the holder, including during a carry and while the aim is held. A short build-up pass is not treated as a through ball, so it does not pull the rest of the eleven onto the receiver. A long ball played forward is only chased by the receiver, or by the one mate who can reach a loose landing first; the rest keep their lanes. Offers are timed call events, so a body eases on at a real speed and never teleports. The defensive block still shifts as a unit with the ball, and a goal kick is not rushed until the ball is played. Tests: `tools/eleven.js`. A completed pass seeds a short receive-into-run coast from arrival speed so the next touch is not a static plant, and the aim pull during grace bends that coast toward the next strike. Model measures and A/B are in SIM-STACK.md (M5 status), tools/press.js and tools/checkback.js.

Measured on 300 moments at the start (counters excluded, where the block has not formed):

| | Model | Reference |
|---|---|---|
| Block length (deepest to highest outfield defender) | 28 m (22 low block, 32 to 37 high press) | 30 to 45 m out of possession (Castellano 2013; Moura 2012; Fradua 2013), shorter in a low block |
| Block width | 38 m (32 low, 41 high) | 35 to 50 m |
| Team width in possession | 57 m | wider than the block, 45 to 60 m |
| Team length in possession | 36 m | longer than the block |
| Back line to midfield line | 11 m | about 8 to 15 m between units |
| Rest defence | 1.9 men hold more than 12 m behind the ball | 2 to 3 typical |
| Flat lines (4 attackers within 1.2 m of depth in a chain) | 16 percent of moments | staggered lines are the coaching norm |

`lab.html#shapes` draws both teams for any seed (?seed=N) with the boxes, the rows, the offside line and every run's type, and prints these numbers.

## Calibration

The shot model is now fitted on 25140 sampled shots, 2.5 times as many, with a ridge of 2 on the slopes and none on the intercept. The weights are [-4.85, -4.31, 5.16, 2.37, -3.81], so the old -51 on one feature is gone. On the held-out test set ECE is 0.015 and Brier 0.035 at a 4.7 percent goal rate. Carries were refitted at the dribble's speed: ECE 0.067, down from 0.099, and Brier 0.143, down from 0.171. In 1500 bot moves 18 percent end tackled, which was 31 percent before the refit and 13 percent before carries had touches. Goals per shot are 14 percent and keepers save 85 percent of what they reach.

## Freeze to decide and the layers (Nov 10)

The default game stops the clock at every touch. Pull from the ball to aim: the flight, the target, a thin ring on each defender who can
reach the ball while it is playable and, for a shot, the keeper's line to where it crosses. The bar reads the choice (the option it
matches and its chance in 100, or the turn for a carry). Tap Ground, Through, Driven, Lofted, Chip or Carry to compare the same pull as
another ball; the clock does not move. Go commits it. Wait plays half a second and freezes again. Carry, or a short pull on Auto, is a
turn and run with the ball: the turn and dribble come from KickPhys.dribblePlan and rules.carryHow, defenders can press and tackle on
the way (the roll weighs his close control against their tackling), and the game freezes again where the carry ends.
The layers in layers.js put each newer behaviour behind a switch (see SIM-STACK.md). `?layers=live` (also `?layers=tenth`) is the hybrid clock: the touch starts frozen so you can pick a type and line up the aim; once the aim is held, time runs at a tenth so you can see the press; switching type freezes again until the new type is set; release is full speed. The default stays fully frozen until you release.
