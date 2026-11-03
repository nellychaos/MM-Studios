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
| Slip | a cut whose lateral demand v2 sin2 is more than 60 grip2 | dry about 7.7 m/s at 90 degrees, wet about 6.2 m/s | Our own rule: a stumble of 0.4 s at 45 percent grip |
| Arrival | the speed he can still stop from with 85 percent of his braking | no overshoot and no wobble at the spot | |

Reach times use a closed form: he keeps moving as he was through his reaction, kills his sideways speed, brakes off any backward speed, then runs the force velocity curve from his speed toward the spot. The test checks it against the stepped body. They agree within 15 percent on the checked cases, and within 5 percent for straight and gentle turns.

## Pitch

| | Dry | Wet |
|---|---|---|
| Player grip (scales the friction circle) | 1.0 | 0.8 |
| Ball rolling resistance (fraction of g) | 0.065 | 0.052 (a wet pitch runs) |
| Ball sliding friction at a skid or a bounce | 0.40 | 0.28 |
| Bounce restitution | 0.62 (falls 12 percent at hard impacts) | 0.56 |

A moment is wet about one day in four, decided from a hash of the seed so no moment changed shape. The pitch's look has no wet weather yet.

## Ball

- **Drag:** Cd is 0.47 below 10 m/s and 0.20 above 16 m/s, with a smooth crisis between. That is Re about 1.5e5 to 2.3e5 for a 0.22 m ball (Asai 2007; Goff and Carre 2009).
- **Magnus:** Cl = 0.8 S, capped at 0.32 (Goff and Carre 2009). Spin decays in flight at 0.01 + 0.0035 v per second.
- **Bounce:** an impulse model. Restitution acts on the normal, and Coulomb friction acts on the contact point of a thin shell (I = 2/3 m R2), so a bounce turns slide into topspin. A dropped ball rebounds 0.66 m from 2 m; the FIFA turf test band is 0.60 to 1.00 m.
- **Ground:** the ball skids with sliding friction until the contact point stops, then rolls against rolling resistance plus drag. A side foot pass leaves the foot with about half its rolling spin as topspin (Lees 2010).

| Check | Model | Reference |
|---|---|---|
| A 10 m/s ground pass rolls | 29 m dry, 34 m wet | 25 to 35 m on match grass |
| A 6 m/s pass rolls | 14 m | |
| A 25 m/s free kick with 9 rev/s sidespin, at 25 m | 3.8 m of bend | up to about 4 m (Bray and Kerwin 2003) |
| A 30 m/s driven shot over 20 m | 0.77 s | |
| A 22 m/s lofted ball at 24 degrees | 30 m of carry, 1.8 s | |

## First touch, dribbling, gait

- **First touch:** difficulty = pace/24 + a height term + 0.18 when the ball comes from behind his run + 0.12 under pressure (a man within 3 m), plus 0.04 when wet. Past 1 it bounces off him and goes loose.
- **Dribbling:** a touch every 1, 2 or 3 strides by speed, pushed further at pace. This is in physics.js and its tests only: carries in the game still move the ball straight, and the touches are not yet wired in.
- **Gait:** stride rate is 1.35 + 0.17 v strides a second, capped 1.4 to 2.4, and stride length makes up the rest of the speed (Weyand 2000; Mero 1992). The renderer plays the run clip at that cadence and leans the body with the acceleration it sees.
