# Physics test bench reference numbers: tennis and cricket

Compiled 2026-10-22 from web sources. Conventions:

- CONFIRMED: the value was read in the source text (PDF or page).
- SEARCH-ONLY: the value came from a search index summary of the source. The full text was blocked (403 or bot wall), so the number was not read directly. Treat as likely but verify.
- DERIVED: arithmetic done here from confirmed inputs. The working is shown.
- UNCONFIRMED: no source found. Do not treat as reference data.

---

## TENNIS

### 1. Ball: mass, size, drop-test rebound, implied vertical COR

- Mass: 56.0-59.4 g (all ITF ball types). CONFIRMED.
- Diameter: 6.54-6.86 cm (Type 1 fast, Type 2 medium, High Altitude); 7.00-7.30 cm (Type 3 slow). CONFIRMED.
- Rebound from 254 cm onto a rigid surface (concrete or similar), measured to the bottom of the ball: Type 1 138-151 cm; Type 2 135-147 cm; Type 3 135-147 cm; High Altitude 122-135 cm. CONFIRMED.
- Forward deformation 0.56-0.74 cm; return deformation 0.74-1.08 cm (Type 1), 0.80-1.08 cm (others). CONFIRMED.
- Implied vertical COR e = sqrt(h_rebound / h_drop), ignoring air drag: Type 2: sqrt(135/254) = 0.73 to sqrt(147/254) = 0.76. Type 1: 0.74 to 0.77. DERIVED. Air drag makes the true COR slightly higher than this.
- Condition: ball at about 20 C, dropped from 254 cm (100 in), as set in Appendix I of the ITF Rules of Tennis.
- Sources:
  - ITF, "2026 ITF Ball Approval Procedures" (Appendix table of ball specs): https://www.itftennis.com/media/14859/2026-itf-ball-approval-procedures.pdf
  - Tennis Warehouse University, "Ball testing" (confirms 254 cm = 100 in drop): https://twu.tennis-warehouse.com/learning_center/balltesting.php

### 2. Aerodynamics: Cd and Cl

- Free-flight Cd, new balls: 0.507 +/- 0.024 (range 0.453-0.567 over 128 shots). Cd did not vary with spin or speed. Condition: launch 14-30 m/s, spin -2400 (back) to +2500 (top) rpm, two cameras 6.4 m apart. CONFIRMED.
- Wind-tunnel Cd, non-spinning: Stepanek 0.51; Chadwick and Haake 0.55; Mehta and Pallis 0.6-0.7; Goodwill, Chin and Haake 0.6-0.66; Alam et al. 0.55-0.65. Free-flight Cd is 15-20% lower than wind-tunnel Cd. CONFIRMED (as tabulated by Cross and Lindsey).
- Cross (general): "very rough, like a tennis ball ... CD remains relatively constant at about 0.6"; "CD usually increases slightly if the ball is spinning." CONFIRMED.
- Wear: heavily worn balls have significantly lower Cd and generally lower Cl than new balls (Goodwill, Chin and Haake 2004, wind tunnel, spin to 2750 rpm, Re about 85,000-250,000). Effect direction CONFIRMED; magnitude UNCONFIRMED.
- Lift coefficient vs spin parameter S = R*omega/v: free flight Cl 0.1 to 0.3 over S = 0.14 to 0.53, with Cl roughly linear in S (Cross and Lindsey). Stepanek wind tunnel Cl 0.075-0.275. Alam et al. wind tunnel Cl 0.3-0.7. CONFIRMED.
- The exact Stepanek fit formula (Cl = 1/(2 + v/v_spin)): UNCONFIRMED (the AJP 1988 paper was not read).
- Sources:
  - Cross and Lindsey, "Tennis Ball Trajectories: Aerodynamic Drag and Lift in Tennis Shots", TWU (summary of "Measurements of drag and lift on tennis balls in flight", Sports Engineering, doi 10.1007/s12283-013-0144-9): https://twu.tennis-warehouse.com/learning_center/aerodynamics2.php
  - Cross, "Sports ball aerodynamics" (Univ. of Sydney note): https://www.physics.usyd.edu.au/~cross/TRAJECTORIES/Sports%20Balls.pdf
  - Goodwill, Chin and Haake (2004), "Aerodynamics of spinning and non-spinning tennis balls", J. Wind Eng. Ind. Aerodyn. 92, 935-958: https://shura.shu.ac.uk/634/

### 3. ITF Court Pace Rating (CPR)

- Formula (as reconstructed by a 2025 peer-reviewed review; the ITF booklet shows it as an image): CPR = 100 x (1 - mu) + 150 x (0.81 - e). First term is the old Surface Pace Rating (SPR = 100(1 - mu)). 150 = "pace perception constant" (a), 0.81 = "mean coefficient of restitution for all surface types" (b). CONFIRMED in Lisi et al. 2025 and in the variable list on Perfect Tennis.
- Temperature: the ITF uses a temperature-adjusted COR e_T with temperature coefficient c = 0.003 and mean ball temperature T (C). The exact e_T equation (reference temperature) is UNCONFIRMED.
- Definitions from velocities (ITF ISSS presentation, Nyon 2002): e = Vfy / Viy (vertical out / vertical in, magnitudes). mu = (Vix - Vfx) / ((1 + e) Viy), printed as (Vix - Vfx)/(1 - e)Viy with a signed outbound vertical velocity. Assumes the ball slides throughout impact; ball weight ignored. CONFIRMED.
- Test condition: ball fired from an air cannon at 30 m/s (tolerance 30 +/- 2 m/s), 16 deg (+/- 2 deg) to the surface, no spin. Inbound and outbound velocities measured by light gates (Sestee device). CONFIRMED (Perfect Tennis; search summaries of ITF/Sheffield work give the tolerances).
- Category bands: 1 Slow <= 29; 2 Medium-slow 30-34; 3 Medium 35-39; 4 Medium-fast 40-44; 5 Fast >= 45. CONFIRMED.
- ITF guidance: surfaces with COR < 0.70 are not recommended for tennis. SEARCH-ONLY.
- Typical values by surface class (Lisi et al. 2025, Table 2):
  - Clay: COF > 0.71, COR 0.86, CPR 23.
  - Hard: COF 0.56-0.70, COR 0.79-0.84, CPR 35-39.
  - Grass: COF < 0.55, COR 0.77, CPR 46 (grass values from Miller 2006 and Brody 2003).
  - CONFIRMED.
- Cross (Physics Today 2008): vertical e about 0.75 hard court, about 0.85 clay, 0.6-0.75 grass; sliding friction up to 0.9 on clay at low angles, 0.5-0.6 Wimbledon grass. CONFIRMED.
- Tournament categories (secondary, Perfect Tennis): Australian Open (GreenSet) Category 4; US Open (Laykold) Category 2; Indian Wells Category 2; Roland Garros and clay Masters Category 1; Paris and ATP Finals (GreenSet Grand Prix) Category 3; Wimbledon grass not classified. CONFIRMED as stated by that page, not by the ITF.
- Numeric CPR, mu and e per named Grand Slam (AO, USO, Wimbledon): UNCONFIRMED. The ITF does not publish these; Hawk-Eye's Court Pace Index (CPI) is a different, in-match metric.
- Indoor carpet and indoor acrylic: listed among Category 5 (fast) examples together with grass and artificial grass (tennisnerd overview). Numeric mu, e, CPR: UNCONFIRMED.
- Sources:
  - Lisi, Colombo, Rodano, Frigo (2025), "Is clay court the best tennis surface? A narrative review", Int. J. Racket Sports Sci. 7(1): https://revistaseug.ugr.es/index.php/IJRSS/article/download/33666/29955?inline=1
  - ITF/ISSS Technical Meeting, Nyon 2002, ITF surface pace presentation: https://www.isss-sportsurfacescience.org/downloads/documents/A0V0LUT479_ITF_PresentationA.pdf
  - Perfect Tennis, "Tennis Court Surfaces and Court Speeds": https://www.perfect-tennis.com/tennis-court-surfaces-and-court-speeds/
  - Cross, "Tennis physics, anyone?", Physics Today 61(9), 84 (2008): https://physicstoday.aip.org/quick-study/tennis-physics-anyone
  - ITF, "Tennis Surfaces Classification": https://www.itftennis.com/en/about-us/tennis-tech/classified-surfaces/

### 4. Bounce on each surface: speed kept, angle, spin effects

- Measured total ball speed before and after bounce (high-speed video, incoming about 13-18 m/s, i.e. 29-41 mph). Fraction of speed kept (1 - reduction):
  - Flat: clay 61-62%; hard 62%; grass 51%.
  - Low topspin (900 rpm): clay 66-70%; hard 69%; grass 55-59%.
  - Medium topspin (1500 rpm): clay 74-75%; hard 76%; grass 62-67%.
  - Heavy topspin (3000 rpm): clay 83-86%; hard 89%; grass 72-73%.
  - Medium underspin (1500 rpm): clay 52-55%; hard 52%; grass 49-50%.
  - Heavy underspin (2500 rpm): clay 57-58%; hard 57%; grass 48%.
  - CONFIRMED. Caution: low test speeds; the grass result (slower than clay) conflicts with pro play, so use the spin trend, not the surface ranking.
- Cross: below about 20 deg incidence the ball slides through the whole bounce; above it, the ball grips and the change in horizontal speed is a fixed fraction of the incident horizontal speed. Tangential COR e_x for a gripping ball is +0.1 to +0.3. CONFIRMED.
- Outgoing angle for a pro groundstroke per surface: UNCONFIRMED numerically. Qualitative: lower rebound angle on grass (ball skids), higher on clay.
- Sources:
  - Pallis, "Follow The Bouncing Ball: Ball/Court Interaction Part III", Tennis SET, Nov 2002: https://www.tennisserver.com/set/set_02_11.html
  - Cross, "Tennis physics, anyone?", Physics Today 2008: https://physicstoday.aip.org/quick-study/tennis-physics-anyone
  - Cross, "Physics of bounce" (index of bounce papers): https://www.physics.usyd.edu.au/~cross/BOUNCE.htm

### 5. Serve speeds and serve spin

- Grand Slam averages (2008 US Open and 2009 AO/RG/Wimbledon data, Cross 2014): first serve men 184.1 km/h, women 158.5 km/h (difference 25.6 km/h); second serve men 150.4 km/h, women 133.4 km/h. The 25.6 km/h gap is CONFIRMED in a search snippet; the four averages are SEARCH-ONLY (site returned 403).
- Hawk-Eye, AO 2012-2017, median impact speed of all serves: men 179 km/h (IQR 140-213), women 153 km/h (IQR 122-186). CONFIRMED.
- ATP event (Foxtenn, 21 players): first serves 173.6 +/- 18.0 km/h (fastest per player 201.3 +/- 9.9); second serves 144.7 +/- 13.1 km/h. CONFIRMED.
- Example (Wimbledon 2019 final, official site, cited in Sato et al.): Djokovic first serve average 189, second 158 km/h; Federer 187 and 154 km/h. CONFIRMED.
- Club player serve speed range: UNCONFIRMED.
- Serve spin by type (TRACKMAN Doppler radar, Japanese top-level players, serve aimed to target):
  - Male pros: flat 191.1 km/h at 1233 +/- 368 rpm; slice 161.1 km/h at 3071 +/- 922 rpm; kick 137.6 km/h at 4371 +/- 520 rpm.
  - Female pros: flat 159.9 km/h at 1342 rpm; slice 145.6 km/h at 2485 rpm; kick 128.7 km/h at 3332 rpm.
  - Male university: flat 1176, slice 2889, kick 4230 rpm.
  - CONFIRMED.
- Maximum match serve spin: 3529 rpm (Wimbledon qualifying) and 4300 rpm (Davis Cup), cited in the Hawk-Eye serve paper. SEARCH-ONLY.
- Sources:
  - Cross (2014), "Men's Tennis vs Women's Tennis", ITF Coaching and Sport Science Review: https://itfcoachingreview.com/index.php/journal/article/view/477
  - Kovalchik and Reid (2017), "Comparing Matchplay Characteristics and Physical Demands of Junior and Professional Tennis Athletes in the Era of Big Data", J Sports Sci Med 16, 489-497 (Table 4): https://jssm.org/16-4-489.p_d_f
  - Baiget, Corbi, Lopez (2023), "Influence of anthropometric, ball impact and landing location parameters on serve velocity in elite tennis competition", Biol Sport 40(1), 273-281: https://pmc.ncbi.nlm.nih.gov/articles/PMC9806764/
  - Sato, Sato, Eshita, Funato (2021), "Attempt to evaluate serve performance of Japanese top level tennis players using a doppler radar device", Human Performance Measurement 18, 1-11: https://www.shobix.co.jp/hpm/tempfiles/journal/2021/19J177.pdf
  - Rioult et al. (2015), "What Can Hawk-Eye Data Reveal about Serve Performance in Tennis?": https://hal.archives-ouvertes.fr/hal-01636404

### 6. Groundstroke speeds and spin

- Hawk-Eye, AO 2012-2017, median impact speed: forehand men 119 km/h (IQR 77-148), women 111 km/h (76-135); backhand men 108 km/h (70-137), women 106 km/h (68-129). Speed when the ball crosses the opponent's baseline: forehand men 60, women 54 km/h; backhand men 45, women 34 km/h. CONFIRMED.
- AO 2023: Sabalenka forehand 123.4 km/h at 2341 rpm; Rybakina 122.6 km/h at 2286 rpm, "165 RPMs above the top-100 average" and almost 8 km/h faster. WTA top-100 forehand average therefore about 2121 rpm and about 114.6 km/h. CONFIRMED (averages DERIVED).
- ATP tour average backhand topspin: 1839 rpm (Dimitrov 2625 rpm, last 52 weeks to Dec 2024). Heavy forehand: Fils 3201 rpm average at AO 2024 (second highest), 3354 rpm over the season. CONFIRMED.
- Nadal forehand about 3200 rpm average (peaks near 5000 rpm); Federer/Djokovic about 2700-2800 rpm. Fan and coaching sites only; primary data UNCONFIRMED.
- Average ATP forehand spin (tour-wide number): UNCONFIRMED. Slice backspin rpm for pros: UNCONFIRMED (Pallis used 1500 and 2500 rpm as test settings, not match data).
- Sources:
  - Kovalchik and Reid (2017), J Sports Sci Med (Table 4): https://jssm.org/16-4-489.p_d_f
  - Australian Open, "Sabalenka v Rybakina: a battle of fearsome forehands" (28 Jan 2023): https://ausopen.com/node/241686
  - Australian Open, "Signature strokes: The six most distinctive shots in tennis" (16 Dec 2024): https://ausopen.com/node/251585

### 7. Net clearance

- Hawk-Eye, AO 2012-2017, median net clearance (table header says m, but the values are clearly cm above the net):
  - Forehand: men 104 (IQR 91-117), women 78 (65-93).
  - Backhand: men 72 (59-84), women 46 (36-57).
  - Serve: men 142 (126-160), women 123 (107-140).
  - Forehand and backhand values CONFIRMED. Caution on serve: 1.2-1.4 m clearance looks too high for a serve; the column may mix definitions. Treat the serve row as UNCONFIRMED until checked.
- Source: Kovalchik and Reid (2017), J Sports Sci Med 16, 489-497, Table 4: https://jssm.org/16-4-489.p_d_f

### 8. Time between shots and rally length

- Rally pace (mean ball flight time between opponents, i.e. one shot to the next):
  - AO 2017 men and women: about 1.2 s per shot (men point 5.93 s, 4.85 shots; women 5.44 s, 4.47 shots). CONFIRMED by abstract text.
  - 2017 men, three Slams: AO 1.22 s, Wimbledon 1.27 s, Roland Garros 1.35 s. Wimbledon had the fewest rally shots (4.07) and shortest points (5.30 s). SEARCH-ONLY.
  - Lower-level ITF events: hard 1.27 +/- 0.05 s vs clay 1.32 +/- 0.05 s; 61% (hard) vs 53% (clay) of rallies end within 4 shots. CONFIRMED.
  - One player's own shot-to-shot interval is about twice the rally pace: about 2.4-2.7 s. DERIVED.
- Rally length:
  - AO 2012-2017 median rally length: men 5.0 shots, women 4.6 shots. CONFIRMED.
  - Tour-wide 2020-2023 mean about 4.16 shots per point (ATP 4.157, WTA 4.169). SEARCH-ONLY.
  - Surface effect, men 2016 to present (Match Charting Project): clay +0.16 shots per point vs hard; grass -0.45 vs hard. Women: no clay vs hard difference; grass shorter. Example matchup: hard 3.39, clay 3.55, grass 2.94. CONFIRMED.
  - Women, Slams on three surfaces: 63.7-70.9% short (0-4 shots), about 24% medium (5-8), about 10% long (9+). CONFIRMED.
- Sources:
  - Carboch et al., "Rally pace and match characteristics of male and female tennis matches at the Australian Open 2017", J Hum Sport Exerc 13(4): https://www.jhse.ua.es/article/view/2018-v13-n4-rally-pace-tennis-matches-australian-open-2017
  - Three-Slam 2017 rally pace study (Charles University record): https://nomos.is.cuni.cz/publication/561437?query=1896
  - Carboch, Siman, Sklenarik (2021), "Comparison of selected match characteristics at lower level of the international tennis tournaments", Studia Kinanthropologica 22(1): https://sk.pf.jcu.cz/artkey/stk-202101-0001_porovnani-vybranych-hernich-charakteristik-na-mezinarodnich-turnajich-tenisu-nizsi-kategorie.php
  - Sackmann, "Surface Speed Convergence Revisited", Tennis Abstract, 29 Jun 2023: https://www.tennisabstract.com/blog/?p=6444
  - Prieto-Lage et al. (2022), "Match Analysis in Women's Tennis on Clay, Grass and Hard Courts", IJERPH 19(13), 7955: https://pmc.ncbi.nlm.nih.gov/articles/PMC9266198/

### 9. Contact height

- Serve impact height, ATP players (Foxtenn, body height 186.9 +/- 7.4 cm): 303.4 +/- 11.9 cm (first serves), 303.3 +/- 12.1 cm (second); 162.5% of body height. CONFIRMED.
- Groundstroke contact height (m): UNCONFIRMED. No published pro distribution was found.
- Source: Baiget, Corbi, Lopez (2023), Biol Sport 40(1): https://pmc.ncbi.nlm.nih.gov/articles/PMC9806764/

### 10. Movement, split step, reaction

- Top on-court speed:
  - Youth elite players, maximum speed 4.6 +/- 0.6 m/s on hard court and 4.0 +/- 0.7 m/s on clay. SEARCH-ONLY.
  - Pros, AO 2012-2017, median peak foot speed per point: men 10.5 km/h (2.9 m/s, IQR 4.7-18.2 km/h), women 9.1 km/h (IQR 3.7-16.3 km/h). This is a per-point median, not a maximum. CONFIRMED.
  - Speed around the split step: 0.55-1.2 m/s (serve and return), 0.7-1.66 m/s (baseline), 0.78-1.9 m/s (net). CONFIRMED.
  - Adult pro sprint maximum on court: UNCONFIRMED.
- Split-step timing relative to the opponent's racket-ball contact (positive = after contact):
  - World-class returners vs fast serves: take-off +9 ms (+/- 36), landing +152 ms (+/- 25), split-step duration 142 ms; first lateral movement about +187 ms. Juniors (Aviles 2014): take-off +34 ms, landing +151 ms. Older report (Aviles 2002): take-off -40 ms, landing +160 ms. CONFIRMED.
  - Expert returners (12 players): landing about 133 ms and lateral movement onset about 177 ms after the server's contact. SEARCH-ONLY.
  - Video study (time from opponent impact to split step): ATP overall 0.306 s (SD 0.062); serve 0.281 s; baseline 0.310 s. CONFIRMED (event definition in that study is coarser).
- Reaction:
  - Lateral-step reaction to a direction signal: 180 ms (Uzu et al. 2009) and 208 ms (Nieminen et al. 2014). CONFIRMED as cited in Mecheri et al.
  - Serve flight time to the returner: under 600 ms (Abernethy and Wollstein 1989, cited). CONFIRMED.
  - AO 2012-2017 median serve return time 0.55 s (men), 0.48 s (women); "serve return reaction time" 0.66 s (men), 0.73 s (women). CONFIRMED.
- Sources:
  - Mecheri et al., "Relationship between Split-Step Timing and Leg Stiffness in World-Class Tennis Players when Returning Fast Serves" (accepted manuscript): https://pure.port.ac.uk/ws/files/13666713/Mecheri_et_al._Accepted.pdf
  - Filipcic, Leskosek, Filipcic (2017), "Split-Step Timing of Professional and Junior Tennis Players", J Hum Kinet 55, 97-105: https://pmc.ncbi.nlm.nih.gov/articles/PMC5304278/
  - Filipcic et al. (2017), "Differences in Movement Speed Before and After a Split-Step Between Professional and Junior Tennis Players", J Hum Kinet 55, 117-125: https://pubmed.ncbi.nlm.nih.gov/28210344/
  - Navia et al., "The spatiotemporal control of expert tennis players when returning first serves": https://docta.ucm.es/entities/publication/cdf8427f-2c53-487c-b7a2-96555ac59b4f
  - "Effects of different surfaces in time-motion characteristics in youth elite tennis players": https://lida.sport-iat.de/ta/Record/4040809
  - Kovalchik and Reid (2017), Table 4: https://jssm.org/16-4-489.p_d_f

### 11. Timing precision and device latency

- Human interception precision (standard deviation of hit timing):
  - Hitting falling balls with a bat: about 7 ms.
  - Real targets moving at constant velocity: 12.5 ms at best.
  - Virtual targets moving at constant velocity (on a screen): about 22 ms.
  - Best cricket and table tennis players are reputed to hit reliably when the time window is 4 ms or less; hitting data give an SD just above 5 ms.
  - Visuomotor delay: 100-300 ms.
  - CONFIRMED.
- Smartphone latency: total device latency (display output plus touchscreen input) 35-140 ms across 26 Android and iOS phones (LaTARbot robot). CONFIRMED.
- Older vendor benchmark (2013): iPhone 5 touch response 55 ms, Android devices 110-120 ms. Historical only. SEARCH-ONLY.
- Browser-specific input-to-photon latency (ms): UNCONFIRMED.
- Sources:
  - Brenner and Smeets (2015), "How people achieve their amazing temporal precision in interception", J Vision 15(3):8: https://personal.fbw.vu.nl/~jsmeets/2015/Temporal_precision-JOV15.pdf
  - Brenner, Driesen, Smeets (2014), "Precise timing when hitting falling balls", Front Hum Neurosci 8, 342: https://pmc.ncbi.nlm.nih.gov/articles/PMC4033095
  - Nicosia et al. (2023), "To BYOD or not: Are device latencies important for bring-your-own-device (BYOD) smartphone cognitive testing?", Behav Res Methods 55(6), 2800-2812: https://pubmed.ncbi.nlm.nih.gov/35953659/
  - iMore, "iPhone 5 touchscreen latency measured...": https://www.imore.com/iphone-5-touchscreen-latency-measured-found-be-25-times-faster-closest-android-device

---

## CRICKET

### 12. Delivery speeds by bowler type, release height

- Elite fast: 36-40.5 m/s (129.6-145.8 km/h). Express: > 40.5 m/s (> 145.8 km/h). Classification from Glazier et al. (2000), as quoted in a review. The review notes the bands are not standardised. CONFIRMED.
- Elite requirement: release speeds above 37.5 m/s (135 km/h) for long periods in first-class and Test cricket. SEARCH-ONLY.
- High-performance senior fast bowlers (n = 28): mean 34.0 +/- 1.3 m/s (122 km/h). SEARCH-ONLY.
- Club or county academy fast-medium (n = 10, 156 g ball): 27.3-32.6 m/s (98-117 km/h), mean about 30.5 m/s. CONFIRMED.
- Medium and club medium as separate bands: UNCONFIRMED. There is no official classification.
- Test spinners (BCCI ball tracking): Nadeem 84.1, Ashwin 86.2, Axar Patel 89.7, Panesar 90.2 km/h series averages (23.4-25.1 m/s). Other reports: Sri Lankan finger spinners at Galle 80.8 and 83.4 km/h; Lyon 89.7 km/h. Ashwin/Nadeem/Axar/Panesar CONFIRMED; Galle figures SEARCH-ONLY.
- Off-spin vs leg-spin average speed split: UNCONFIRMED.
- Release height, fast bowlers: 107% (bouncer) to 112% (yorker) of standing height. Bowlers averaged 1.87 m tall, so release is about 2.0-2.1 m. CONFIRMED (percentages, SEARCH-ONLY detail); metres DERIVED.
- Release height, spinners: 2 m was used as a model input in the Robinson spin model, not as a measurement. Measured spinner release height: UNCONFIRMED.
- Sources:
  - "The Athletic Profile of Fast Bowling in Cricket: A review" (Univ. of Hertfordshire repository, citing Glazier et al. 2000): https://uhra.herts.ac.uk/id/eprint/4451/1/906988.pdf
  - Wickington and Linthorne (2017), "Effect of Ball Weight on Speed, Accuracy, and Mechanics in Cricket Fast Bowling", Sports 5(1), 18: https://pmc.ncbi.nlm.nih.gov/articles/PMC5969017/
  - cricketingview, "A Tale Of Two Series" (6 Mar 2021, BCCI ball-tracking data): https://cricketingview.substack.com/p/a-tale-of-two-series
  - Manawadu PhD summary, fast bowling variations (release height as % of standing height): https://www.whit.com.au/cleanbowled/cricket-biomechanics/fast-bowling-variations-and-loading/2023-manawadu-phd-fast-bowling-variations/

### 13. Swing

- Side-force coefficient from Test ball tracking (2006-2018, 6982 first-over deliveries above 60 mph, new ball): 44% of deliveries |Cs| < 0.1; 41% 0.1-0.3; 15% > 0.3. SEARCH-ONLY.
- Wind tunnel: conventional swing Cs about 0.3 to 0.4; reverse swing about -0.4 to -0.3. SEARCH-ONLY.
- Speed: maximum conventional side force at about 70 mph (31 m/s) with the seam at 20 deg; new-ball swing gone at about 80 mph (36 m/s) (Mehta). Practical seam angles 20-30 deg. SEARCH-ONLY.
- Another paper: new ball conventional swing at 90-145 km/h, reverse swing above 145 km/h. SEARCH-ONLY.
- Mehta's lateral deviation in metres and his "side force about x% of weight": UNCONFIRMED.
- Lateral deviation from Cs: side acceleration a = 0.5 * rho * A * Cs * v^2 / m. With rho = 1.2 kg/m^3, A = 0.00407 m^2, m = 0.160 kg, v = 36 m/s, Cs = 0.3: a = 5.9 m/s^2. Over 0.45 s to the bounce, the deviation is about 0.6 m. At Cs = 0.1, it is about 0.2 m. DERIVED.
- CricViz degrees of swing (change in direction from release to bounce): Australia 2021 Ashes about 0.8-1.0+ deg; Boland 1.39 deg before and 1.81 deg after a ball change (Headingley 2023); Lord's 2025 Dukes 1.869 deg (old ball) vs 0.855 deg (replacement); 2019 World Cup (England) average 0.649 deg vs 0.993 deg at 2015 World Cup (Australia/NZ). Mostly SEARCH-ONLY; the Australia 2021 figure CONFIRMED.
- Sources:
  - "Impact Statement" paper on swing force coefficient from ball-tracking data, Flow (Cambridge), doi 10.1017/flo.2023.12: https://doi.org/10.1017/flo.2023.12
  - "The Aerodynamics of Cricket Ball Swing" (Cambridge thesis): https://www.repository.cam.ac.uk/handle/1810/349081
  - Mehta (2005), "An overview of cricket ball swing", Sports Engineering 8, 181-192: https://www.bisp-surf.de/Record/PU201103001729
  - Mehta column, ESPNcricinfo: https://www.espncricinfo.com/magazine/content/story/258645.html
  - Swing Doctor, "We need to talk about how we talk about swing... Part 1 - Degrees of Swing": https://swingdoctor.substack.com/p/we-need-to-talk-about-how-we-talk
  - Wisden, Headingley 2023 ball change swing: https://www.wisden.com/series/australia-in-england-2023/cricket-news/ashes-2023-3rd-test-headingley-aus-eng-4th-innings-chase-new-ball-change-swing
  - Reuters via FT.lk, "Seamers struggle as openers make hay at World Cup": https://www.ft.lk/Sports/Seamers-struggle-as-openers-make-hay-at-World-Cup/23-680724

### 14. Seam movement off the pitch

- Example CricViz values (degrees of deviation at the bounce):
  - England, Southampton 2020: combined lateral movement (seam plus swing) 1.28 deg for the Test; only four English Tests since 2006 had less. CONFIRMED.
  - England, Lord's 2023 day 1: combined 0.89 deg, lowest day in England since 2006. SEARCH-ONLY.
  - England, Lord's 2025: seam 0.579-0.594 deg. SEARCH-ONLY.
  - West Indies, Antigua: 0.78 deg seam, second highest at that ground. SEARCH-ONLY.
  - India, Bengaluru 2024: NZ seamers 0.67-0.85 deg; Henry 1.3 deg in one session; median seam in India about 0.5 deg over the prior three years. SEARCH-ONLY.
- Practical working range: about 0.5 deg (flat, subcontinent) to about 1.3 deg (helpful). DERIVED from the examples above.
- Country average table (England vs Australia vs subcontinent): UNCONFIRMED.
- Sources:
  - Wisden/CricViz, "Can England only win when it's swinging?" (Ben Jones, 14 Jul 2020): https://wisden.com/cricket-news/cricviz-can-england-only-win-when-its-swinging
  - Wisden/CricViz, Antigua pitch analysis: https://wisden.com/cricket-news/cricviz-analysis-antigua-pitch
  - ESPNcricinfo, India v NZ 1st Test Bengaluru 2024: https://africa.espn.com/cricket/story/_/id/41847864/ind-vs-nz-1st-test-bengaluru-india-counterattacking-instincts-backfire-never-before

### 15. Spin: turn, spin rate, drift

- CricViz turn examples (degrees):
  - Maharaj 5.6 deg on day 1 at Port Elizabeth 2021 vs his typical South Africa Test figure of about 1.5 deg. SEARCH-ONLY.
  - Moeen Ali 5.2 deg at Southampton 2018. CONFIRMED.
  - India 2023: Nagpur about 2.5 deg and Delhi about 3.8 deg (first session); Indore 4.8 deg ("massive turn"). SEARCH-ONLY.
  - Working range: about 1.5 deg (unhelpful) to about 5-6 deg (big turn). DERIVED.
- Average turn by off-spin vs leg-spin: UNCONFIRMED.
- Spin rate (district-level bowlers, 3D motion capture): leg-spin about 29.3 rev/s (about 1760 rpm); off-spin about 25 rev/s (about 1500 rpm). Wrist spinners impart more revolutions than finger spinners. SEARCH-ONLY. Elite Test spinner rpm: UNCONFIRMED.
- Drift (model, Robinson and Robinson 2013): 79 km/h, 1432 rpm, 2 m release, 5 deg elevation. Off-spin drift about 1 cm (no wind) and 2 cm (27 km/h headwind) at 18 m. Pure side-spin drift about 10 cm after 11 m. CONFIRMED (model values, not match data).
- Sources:
  - Wisden/CricViz, Keshav Maharaj analysis: https://www.wisden.com/cricket-features/keshav-maharaj-cricviz-analysis
  - Wisden, Indore pitch "not up to Test standard": https://www.wisden.com/series/australia-in-india-2022/cricket-news/not-up-to-test-standard-indore-pitch-sharp-turn-low-bounce-first-session
  - TBS News, BCCI and Indore pitch rating (Nagpur/Delhi turn): https://www.tbsnews.net/node/595926
  - Beach, Ferdinands, Sinclair (2014), "Three-dimensional linear and angular kinematics of a spinning cricket ball", Sports Technology 7: https://researchers.mq.edu.au/en/publications/three-dimensional-linear-and-angular-kinematics-of-a-spinning-cri/
  - Robinson and Robinson, "Could the physics of spin bowling turn the Ashes around?", The Conversation, 1 Aug 2013: https://theconversation.com/could-the-physics-of-spin-bowling-turn-the-ashes-around-16116

### 16. Bounce: pitch COR, friction, heights, speed kept

- Pitch vertical COR (lab pitches, ball dropped from 2.4 m): rises as the pitch dries, to a maximum of about 0.4 at water content 0.12; drops to about 0.3 when brittle cracking starts. CONFIRMED.
- Pitch friction: friction increases linearly with water content, and grass cover lowers friction. Numeric mu for county pitches: UNCONFIRMED.
- "Pace" of a pitch is defined as the fraction of ball speed kept after impact; it falls as clay and moisture content rise (James et al. 2002). CONFIRMED (definition).
- Speed kept, measured: bowling-machine release 32.4 m/s gave 25.2 +/- 1.2 m/s at the batter after the bounce (78%, includes air drag). Women's set-up: 25.7 m/s to 20.1 m/s (78%). CONFIRMED.
- Popular estimate: the bounce removes 30-40% of the speed. SEARCH-ONLY, not a measurement.
- Length bands: good length about 6-8 m in front of the batter for fast bowling (3-4 m for spin); short of a length about 8-9 m. Secondary sources only.
- Height of the ball at the stumps or batter by length: UNCONFIRMED.
- Sources:
  - Howard (2012), "Cricket Ball Bounce", Cambridge 4th-year project: https://www-geo.eng.cam.ac.uk/sites/default/files/howard.pdf
  - James, Carre, Haake (2005), "Predicting the playing character of cricket pitches": https://shura.shu.ac.uk/650/
  - Carre, James, Haake, "Studies on the oblique impact of a cricket ball on a cricket pitch": https://shura.shu.ac.uk/2276
  - McErlain-Naylor et al. (2021), "Comparing power hitting kinematics between skilled male and female cricket batters", J Sports Sci, doi 10.1080/02640414.2021.1934289: https://oars.uos.ac.uk/1842/1/McErlain-Naylor%20et%20al.%2C%202021.pdf
  - Wikipedia, "Line and length": https://en.wikipedia.org/wiki/Line_and_length

### 17. Bat-ball

- Power hitting (range hitting for maximum carry, machine delivery about 25 m/s after the bounce):
  - Men (university to international): maximum bat speed 28.4 +/- 2.5 m/s; ball launch speed 33.5 +/- 2.6 m/s; carry 80.7 +/- 10.0 m.
  - Women: 22.6 +/- 2.3 m/s; 27.3 +/- 2.8 m/s; 57.7 +/- 8.8 m.
  - CONFIRMED.
- Exit speeds per shot type (drive, cut, pull): UNCONFIRMED.
- Bat-ball contact time: about 1.0-1.5 ms. SEARCH-ONLY.
- Bat COR / apparent COR values: UNCONFIRMED. Highest apparent COR is 20-30 cm from the toe (Sports Engineering 2012). SEARCH-ONLY.
- Ball (men's, Law 4.1): mass 5.5-5.75 oz (155.9-163 g); circumference 8.81-9 in (22.4-22.9 cm), so diameter 7.13-7.29 cm. Mass and circumference CONFIRMED; diameter DERIVED.
- Sources:
  - McErlain-Naylor et al. (2021), J Sports Sci (Table 1): https://oars.uos.ac.uk/1842/1/McErlain-Naylor%20et%20al.%2C%202021.pdf
  - MCC, Laws of Cricket, Law 4 The ball: https://www.lords.org/mcc/the-laws/the-ball
  - "The sweet spot of a cricket bat for low speed impacts": https://opus.lib.uts.edu.au/handle/10453/18468

### 18. Boundaries

- MCC Law 19 sets how the boundary is determined and marked. It does not set distances. CONFIRMED.
- ICC playing conditions (Men's Test and T20I, clause 19): boundary no longer than 90 yards (82.29 m) and no shorter than 65 yards (59.43 m) from the centre of the pitch to be used. Rope at least 3 yards inside the fence or boards. Existing approved grounds that cannot meet the minimum are exempt. Women's internationals: 60-70 yards (54.86-64.01 m). SEARCH-ONLY (ICC pages indexed; text not opened).
- Ground sizes (measured, The Press 2018): MCG square about 86 m, straight about 83 m; Lord's straight about 89 m, square about 65 m; Eden Park straight about 65 m; Eden Gardens straight 76 m. SEARCH-ONLY. Chinnaswamy side 50-55 m, straight 60-65 m: unsourced news figure, UNCONFIRMED.
- Carry needed for a six: the ball must land beyond the boundary without touching the ground. The striker stands about 10 m from the pitch centre, so carry is roughly the boundary distance plus about 10 m (straight hit) or about the boundary distance (square hit). Typical international range: about 60-90 m. DERIVED. The men's power-hitting carry of 80.7 m (item 17) clears most boundaries.
- Sources:
  - MCC, Law 19 Boundaries: https://www.lords.org/mcc/the-laws/boundaries
  - ICC, "Men's Test Match Clause 19: Boundaries": https://www.icc-cricket.com/news/mens-test-match-clause-19-boundaries
  - ICC, "Men's T20I Match Clause 19: Boundaries": https://www.icc-cricket.com/news/mens-t20i-match-clause-19-boundaries
  - The Press (NZ), "Is Eden Park really that small?" (21 Feb 2018): https://www.pressreader.com/new-zealand/the-press/20180221/282248076039129

### 19. Batter reaction time and decision window

- Batter reaction time to unpredictable movement off the pitch: about 200 ms in international cricketers (similar to lab values). CONFIRMED.
- Consequence: a batter cannot react to a deviation in the last about 200 ms of flight. SEARCH-ONLY (press summary of McLeod).
- Flight time: 150 km/h delivery reaches the batter in about 0.48 s, of which about 0.2 s is perception. SEARCH-ONLY.
- Available time (2025 study): fast bowling 0.45 s (SD 0.04); spin about 0.75 s. SEARCH-ONLY.
- Calculation for the test bench (release about 18.5 m from the batter, ignoring drag and bounce loss):
  - 140 km/h (38.9 m/s): about 0.48 s. Minus 200 ms reaction leaves about 280 ms to decide and move. With about 20% speed loss over flight and bounce, flight is about 0.52-0.55 s.
  - 90 km/h (25 m/s): about 0.74 s. Minus 200 ms leaves about 540 ms.
  - DERIVED.
- Sources:
  - McLeod (1987), "Visual reaction time and high-speed ball games", Perception 16(1), 49-59: https://pubmed.ncbi.nlm.nih.gov/3671040/
  - "Quantifying and Simulating Decision-making Time for Shot Selection in Cricket Batting against Fast and Spin Bowling" (Univ. of Johannesburg): https://pure.uj.ac.za/en/publications/quantifying-and-simulating-decision-making-time-for-shot-selectio/
  - Mail and Guardian, "Eyes on the prize: Speed makes batsmen go ballistic" (20 Feb 2014): https://mg.co.za/article/2014-02-20-eyes-on-the-prize-speed-makes-batsmen-go-ballistic
