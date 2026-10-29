// Scout Smash greybox: ALL tuning params live here.
// Units: metres, seconds, m/s, rpm. +y = toward the opponent's baseline, net at y = 0, +x = Scout's right.
(function (root) {
  const CFG = {
    hz: 240,                 // fixed sim timestep (ticks/s), same as Scout Sixes
    g: 9.81,
    seed: 20261020,          // daily seed
    // ---- COURT (ITF) ----
    court: {
      L: 11.885,             // net to baseline
      W: 4.115,              // singles half width
      WD: 5.485,             // doubles half width (drawn only)
      svc: 6.40,             // net to service line
      netH: 0.914,           // net height at centre strap
      postH: 1.07,           // net height at the singles sticks
      stickX: 5.029,         // singles sticks: 0.914 m outside the singles sideline
      lineTol: 0.02,         // a ball that touches the line is in (centre within r + tol of the boundary)
      fenceX: 9.15, fenceY: 18.3, fenceE: 0.3, // back and side fences (run-off 6.4 m behind the baseline, 3.66 m beside the doubles line)
      netGive: 0.12          // a ball into the net comes back at this share of its speed (the mesh gives)
    },
    // ---- BALL ----
    // drag a = -kDrag |v| v (kDrag = 0.5 rho Cd A / m, Cd 0.55); Magnus a = kLift CL v^2 along (w x v), CL = S / (liftA + liftB S), S = r w / v
    ball: { r: 0.0335, m: 0.0577, kDrag: 0.0206, kLift: 0.0374, liftA: 1, liftB: 2, liftCap: 0.35, spinDecay: 0.03, alpha: 2 / 3 },
    // ---- SURFACES (inspired-by, no real names) ----
    // e = vertical COR at the bounce, eSpeed = COR loss at 20 m/s impact, mu = sliding friction. Low mu = the ball skids (grass), high mu = it grips and kicks up (clay).
    // standBack = where players recover behind the baseline (m), deep = how far back they will go to let a ball drop (m behind the baseline),
    // highRead = above this contact height the coach calls it a high ball, backExtra = how much further S (drop back) takes you,
    // keep = the share of the pace the court keeps at the bounce (physics.js; 1 when unset), blurb = the conditions in one line (the court picker, the Daily card).
    // VENUE-AUDIT.md (2026-10-29): clay e 0.80 -> 0.84 and keep 0.88 (it played like the hard court: same rally pace, shorter rallies); New York e 0.78 -> 0.82, mu 0.58 -> 0.42 (it was the hard court exactly)
    surfaces: {
      grass: { label: 'Grass', city: 'London SW19', e: 0.64, eSpeed: 0.06, mu: 0.30, move: 1.0, standBack: 0.3, deep: 2.2, highRead: 1.35, backExtra: 1.5, court: '#5f9a46', surround: '#4d8a3a', line: '#f4f1e8', blurb: 'Low and fast. Slice skids through.' },
      hard:  { label: 'Hard court', city: 'Melbourne', e: 0.78, eSpeed: 0.05, mu: 0.58, move: 1.0, standBack: 0.9, deep: 3.5, highRead: 1.45, backExtra: 1.5, court: '#3a6ea5', surround: '#2f7d55', line: '#f4f1e8', blurb: 'True bounce at a medium pace.' },
      clay:  { label: 'Clay', city: 'Paris', e: 0.84, eSpeed: 0.04, mu: 0.92, keep: 0.88, move: 0.93, standBack: 2.5, deep: 6.0, highRead: 1.8, backExtra: 0.5, court: '#b8653f', surround: '#a65a37', line: '#f4f1e8', blurb: 'Slow and high. Topspin kicks up.' },
      // venue3d.js venues: New York is the lively hard court (a higher bounce than Melbourne, and slice and flat balls skid through); Stockholm is the indoor carpet (lower and faster than hard, more grip than grass)
      nyc:   { label: 'Hard court', city: 'New York', e: 0.82, eSpeed: 0.05, mu: 0.42, move: 1.0, standBack: 0.9, deep: 3.5, highRead: 1.45, backExtra: 1.5, court: '#5c4d96', surround: '#3b6d6a', line: '#f4f1e8', blurb: 'Lively. A higher bounce, a quick skid.' },
      // new-venues (2026-10-29, DEPTH.md section 6). base = the court the sounds, marks and slides follow. Monte Carlo is the heavy sea-air clay
      // (the slowest court: the most pace lost at the bounce, a medium-high bounce); Tokyo is the quick indoor hard court (lower than Melbourne, a skid)
      montecarlo: { label: 'Clay', city: 'Monte Carlo', base: 'clay', e: 0.81, eSpeed: 0.04, mu: 0.95, keep: 0.84, move: 0.92, standBack: 2.8, deep: 6.0, highRead: 1.75, backExtra: 0.5, court: '#c46a3c', surround: '#b0603a', line: '#f4f1e8', blurb: 'Heavy sea-air clay. The slowest court.' },
      tokyo: { label: 'Hard court', city: 'Tokyo', base: 'hard', e: 0.74, eSpeed: 0.05, mu: 0.48, move: 1.0, standBack: 0.7, deep: 3.0, highRead: 1.4, backExtra: 1.5, court: '#3b4f8c', surround: '#2c6a5a', line: '#f4f1e8', blurb: 'Indoors and low. Slice keeps its pace.' },
      carpet: { label: 'Carpet', city: 'Stockholm', e: 0.70, eSpeed: 0.05, mu: 0.40, move: 1.0, standBack: 0.5, deep: 2.6, highRead: 1.4, backExtra: 1.5, court: '#2f6f73', surround: '#2a3239', line: '#f4f1e8', blurb: 'Indoors, fast and low.' }
    },
    defaultSurface: 'hard',
    // ---- RACQUETS (inspired-by, strung specs). The physics lives in racquet.js. ----
    // head sq in, length m, mass g, balance mm from the butt, sw = swingweight kg cm2 (about 10 cm from the butt),
    // tw = twistweight kg cm2 (about the long axis), ra = frame stiffness, mains x crosses = string pattern
    racquets: {
      carrot100: { name: 'Cabbagehead Speed MP 100', head: 100, length: 0.686, mass: 318, balance: 330, sw: 322, tw: 14.6, ra: 71, mains: 16, crosses: 19, blurb: 'Easy power and spin. The all-rounder.' },
      prohop97:  { name: 'Wilsnout Pro Stalk 97', head: 97, length: 0.686, mass: 340, balance: 310, sw: 335, tw: 13.4, ra: 66, mains: 16, crosses: 19, blurb: 'Heavy and head-light. Plows through pace; you supply the speed.' },
      burrow100: { name: 'Rabbolat Pure Hare-o 100', head: 100, length: 0.686, mass: 312, balance: 333, sw: 318, tw: 14.2, ra: 68, mains: 16, crosses: 18, blurb: 'Open pattern, fast through the air. Bites for spin.' },
      ears110:   { name: 'Prance Hyper Nibbler 110', head: 110, length: 0.69, mass: 290, balance: 352, sw: 312, tw: 16.8, ra: 72, mains: 16, crosses: 19, blurb: 'Huge, stable head and free power. Hard to control at full swing.' }
    },
    // ---- STRINGS: e = ball-on-strings COR at the reference tension, grip = spin bite, control = less scatter ----
    strings: {
      poly:   { name: 'Polyester', e: 0.84, grip: 1.15, control: 1.08, blurb: 'Control and spin. The modern choice.' },
      multi:  { name: 'Multifilament', e: 0.87, grip: 0.95, control: 0.94, blurb: 'Power and comfort, less bite.' },
      gut:    { name: 'Natural gut', e: 0.88, grip: 1.0, control: 1.0, blurb: 'Lively power and feel.' },
      hybrid: { name: 'Hybrid gut / poly', e: 0.86, grip: 1.08, control: 1.04, blurb: 'Gut feel with poly bite.' }
    },
    defaultStrings: 'poly', defaultTension: 55,
    // ---- RACQUET PHYSICS CONSTANTS (racquet.js) ----
    racquet: {
      headAspect: 1.32,              // head ellipse length / width
      tensionMin: 44, tensionMax: 64, tensionRef: 55,
      ePerLb: 0.0025,                // looser strings: a livelier bed (trampoline)
      gripPerLb: 0.004, controlPerLb: 0.012, launchPerLb: 0.06, // looser: a touch more bite, less control, launches higher (deg per lb)
      vibK: 0.22, nodeU: -0.03, bedK: 0.32, // frame vibration loss away from the node (just toward the throat); string-bed liveliness falls toward the frame
      swRef: 322, swExp: 0.35, vSwingRef: 21.5, // head speed at full effort for the reference swingweight; heavier swings slower
      swingR: 0.75,                  // effective swing radius: the head moves faster toward the tip
      spinK: 1.3, spinInShare: 0.3, // spin from the racquet sliding up or down the ball, plus part of the incoming spin
      twistK: 0.00075, pushK: 0.002  // face rotation from off-axis (twist) and off-centre along the axis (push / pull)
    },
    defaultRacquet: 'carrot100',
    // ---- PLAYER (Scout) ----
    player: { speed: 6.0, accel: 18, assistReact: 0.08, handed: 1 },
    // ---- HITTING ----
    hit: {
      ahead: 0.45,           // contact plane in front of the body
      d0Fore: 0.80, d0Back: 0.70, // ideal lateral distance body -> ball
      reachMin: 0.15, reach: 1.35, // lateral reach (beyond this: missed)
      zMin: 0.10, zMax: 2.70, zIdeal: 0.95, smashZ: 1.95,
      window: 0.10,          // timing window either side of perfect (s)
      kTiming: 3.0,          // rad of direction per s of timing error: early pulls, late pushes (about 7 deg per 40 ms)
      swingDur: 0.24,        // base swing time; x pickup x (0.85 + 0.3 power)
      volleyDur: 0.6, smashDur: 0.9,
      vMin: 14, vMax: 38,    // swing speed range (m/s) before racquet power
      rebound: 0.22,         // share of incoming pace returned
      topRpm: 2400, sliceRpm: 1800, flatRpm: 700, lobRpm: 1800, dropRpm: 2200,
      depthMargin: [3.2, 1.0], // target this far inside the baseline: low power -> high power
      lobElev: [0.52, 0.72],   // rad
      dropDepth: 2.2, dropElev: 0.42, // metres past the net; drops solve their pace at this launch angle
      vSmash: 42, vDrop: 11, vLobMin: 5,
      offScale: { x: 0.22, z: 0.06, t: 0.6 }, // (legacy) metres on the strings per m lateral / m height / s timing
      impact: { u: 0.55, ut: 0.4, v: 0.02, vSd: 0.007, vSdAwk: 0.013 }, // where the ball meets the strings: along the axis per m too far / close and per s late; across: a little per m too high, plus a random spread (players lift the racquet to the ball) that grows on awkward balls
      vHead: [0.45, 1.0],                      // head speed as a share of the racquet's full-effort speed, low to high pace
      beta: { drive: [8, 40], flat: 3, slice: [14, 30], lob: 25, drop: -35, halfVolley: 10, block: -10, volley: -8, smash: 5 }, // swing path vs face, degrees
      smashHead: 1.45,
      scatterDeg: 9          // max direction scatter at the edge of the frame
    },
    // ---- SERVE ----
    serve: {
      tossZ0: 1.9, tossPeak: 3.05, contactZ: 2.75,
      swingDur: 0.36, window: 0.12,
      vHead: [21, 38], impactU: 0.6, betaDeg: { flat: 6, kick: 38, slice: 32 }, // head speed range (m/s), impact shift per s late, brush angle
      vMin: 30, vMax: 54,    // m/s before racquet power (108-194 km/h)
      flatRpm: 1400, kickRpm: 3400, kickSide: 900, sliceSide: 2400, sliceTop: 600,
      kElev: 0.12,           // rad lower per s late
      baseScatterDeg: 0.25,  // elevation scatter at 40 m/s with a sweet contact (grows with speed^2)
      depthMargin: [1.4, 0.45],
      // serve footwork (tap before or during the toss): W = toss in front, step in = flat; S = toss behind the head = kick;
      // A/D = toss out to the side = slice. window = timing window x, pace x, toss = [toward the racquet side, forward] metres
      foot: { flat: { window: 0.85, pace: 1.05, toss: [0, 0.3] }, kick: { window: 1.25, pace: 1.0, toss: [-0.12, -0.2] }, slice: { window: 1.0, pace: 1.0, toss: [0.3, 0.05] } }
    },
    // ---- FOOTWORK (Phase A). WASD has two meanings: POSITION while the ball goes away, FOOTWORK while it comes to you ----
    foot: {
      shuffleStep: 0.3, shuffleRate: 1.0, shuffleMax: 1.8, // A/D held early in the footwork phase: run round the ball (a tap only sets the stance)
      commitS: 0.35,                 // feet are set this long before contact: later W/S/A-D presses choose the stroke but no longer move Scout
      holdRunS: 0.22,                // hold A/D at least this long (before the commit window) to start running round the ball
      serveWalk: 2.2,                // m/s: walking along the baseline before your toss (hold A/D)
      posSpeed: 1.0,                 // position phase: share of top speed while WASD is held
      inPace: 1.06, inWindow: 0.8,   // W (step in, take it on the rise): more pace, smaller timing window
      backPace: 0.9, backWindow: 1.2, backTop: 1.15, // S (drop back, let it fall): more time and margin, less pace, more topspin
      openTop: 1.15, closedPace: 1.04, // stance from the shuffle: away from the ball = open (cross-court), into it = closed (line)
      stanceGood: 0.85, stanceBad: 1.2, // scatter x when the stance suits / fights the aim
      movingV: 2.5, movingScatter: 0.3, movingDeg: 1.4, // still running at contact: more scatter
      splitV: 1.5, wrongFoot: 0.22,  // moving faster than splitV (keys held) at the opponent's contact = wrong-footed: +0.22 s to react
      aiWrongFootV: 3.5, aiWrongFoot: 0.12,
      dive: { window: 0.25, boost: 1.6, dur: 0.4, reach: 0.8, down: 0.9, qCap: 0.65, power: 0.4 } // double-tap toward the ball when stretched
    },
    // ---- STROKES: each has its own timing window and risk ----
    strokes: {
      window: { drive: 1.0, flat: 0.75, slice: 1.15, lob: 1.1, drop: 0.8, volley: 0.9, smash: 0.85, 'half-volley': 0.6, block: 1.3 },
      topMin: 0.4, topMax: 1.4, pacePerSpin: 0.22, // topspin = topRpm x lerp(topMin, topMax, spin); pace x (1 - pacePerSpin x spin)
      sliceMin: 0.6, sliceMax: 1.4,
      halfVolleyS: 0.12,             // contact within this long after the bounce, below 0.5 m = half-volley
      vCap: 43,                      // groundstroke pace cap, m/s (155 km/h) before racquet power
      lowZ: 0.75, lowDeg: 2.2        // below lowZ a flat ball needs lift: extra elevation scatter (deg per m below), topspin cancels it
    },
    // ---- DIFFICULTY (the helper). Every tier has every shot and mechanic; tiers only change how forgiving it is. ----
    // window = timing window x, kTiming = how far a timing error turns the shot x, sweet = sweet spot size x,
    // strokeSpread = how much the stroke windows differ (0 = all the same, 1 = full), lowRisk / moving / wrongFoot = penalty x,
    // coach: 'full' (reads the ball and tells you the pattern, then reviews your shot), 'hints' (names the ball), 'after' (reviews only), 'none'
    guides: {
      beginner:     { label: 'Coach', window: 1.6, kTiming: 0.5, sweet: 1.4, strokeSpread: 0.5, lowRisk: 0.4, moving: 0.5, wrongFoot: 0.4, path: true, ring: true, bounce: true, coach: 'full' },
      // Hints is the Daily's default helper: halfway between Coach and Light, so a new player's first Daily is not a whitewash (DIFFICULTY.md, 2026-10-29: was window 1.3, kTiming 0.7, sweet 1.2, lowRisk 0.7, moving 0.75, wrongFoot 0.7)
      intermediate: { label: 'Hints', window: 1.45, kTiming: 0.6, sweet: 1.3, strokeSpread: 0.75, lowRisk: 0.6, moving: 0.65, wrongFoot: 0.6, path: true, ring: true, bounce: true, coach: 'hints' },
      advanced:     { label: 'Light', window: 1.05, kTiming: 0.9, sweet: 1.05, strokeSpread: 1, lowRisk: 0.9, moving: 0.9, wrongFoot: 0.9, path: false, ring: false, bounce: true, coach: 'after' },
      elite:        { label: 'Off', window: 1.0, kTiming: 1.0, sweet: 1.0, strokeSpread: 1, lowRisk: 1, moving: 1, wrongFoot: 1, path: false, ring: false, bounce: false, coach: 'none' }
    },
    // ---- OPPONENTS: difficulty = who you face (retired legends only, rabbit names) ----
    // serve1/serve2 m/s, serveErr deg, pace m/s, top rpm, depth m inside baseline, aggr 0..1 (how close to the lines),
    // comfort = difficulty change by surface (negative = at home on it), mix = neutral-ball shot mix (rally, heavy topspin, flat, slice, short angle, deep moonball), sliceBH = chance of a backhand slice, netRush = approach after a short ball, serveVolley, lob, drop,
    // err deg / depthErr m (scatter on a neutral ball), timingSd ms, speed m/s, react s, hand +1 RH / -1 LH
    // look = the 3D model's fur and inner-ear colours (render3d.js recolours Scout's palette; clear of Scout's orange and the ball's yellow-green):
    // the feeder cool grey, Tim dusty taupe, Bjorn ice white, Martina lilac, Novak milk chocolate, Pete blue-grey, Steffi sandy blonde,
    // Andy slate, Lleyton silver grey
    // Novak Jogovic (chomp): err 1.8 -> 2.3, timingSd 11 -> 14, speed 6.8 -> 6.4, react 0.15 -> 0.17 (MECHANICS.md S10, DIFFICULTY.md 2026-10-29): he was harder than both
    // Elite opponents; now he sits between Martina and the Elite tier, and keeps his deep, heavy counterpunching
    // Pete Hopras (pete): serveErr 0.8 -> 0.55, serveVolley 0.45 -> 0.7, netRush 0.5 -> 0.75, err 1.7 -> 1.8, depthErr 0.85 -> 0.9 (VENUE-AUDIT.md, 2026-10-29): the big server
    // put 47 percent of first serves in, served no aces at Hints and played the longest rallies of all. Now short points on his serve and at the net,
    // a little looser from the back, and as hard as before at Off
    // (the ids dusty, martina and chomp are the old names; they stay, because the daily pick and saved dailies use the ids)
    // cast = the character (smash/CAST.md): item = the signature prop (cast3d.js kind and colours); win / error / winner = the reaction
    // after a point won, lost by their own error, lost to your winner: { clip (in scout_clips.glb), rate, reps, face: 'happy' | 'sad' | 'none', shout };
    // line = the menu line. Without a cast the opponent plays the default reactions (celebrate, groan, dejected).
    opponents: {
      machine: { name: 'Ball machine', tier: 'practice', style: 'Feeds only', machine: true, look: { fur: '#bfc5c9', inner: '#e6d3d3' } },
      dusty:   { name: 'Tim Henmunch', tier: 'beginner', style: 'Club hitter', serve1: 34, serve2: 27, serveErr: 1.6, pace: 21, top: 1500, depth: 2.6, aggr: 0.2, sliceBH: 0.3, netRush: 0.05, serveVolley: 0, lob: 0.15, drop: 0.02, err: 4.2, depthErr: 1.6, timingSd: 26, speed: 4.8, react: 0.26, hand: 1, racquet: 'ears110', strings: 'multi', tension: 52, comfort: {}, mix: { rally: 0.85, deep: 0.1, slice: 0.05 }, look: { fur: '#b3a597', inner: '#e0cbc0' }, cast: { item: { kind: 'bucket', colours: { main: '#5b78a0', trim: '#f3e7b5' } }, win: { clip: 'split_step', reps: 3 }, error: { clip: 'groan' }, winner: { clip: 'celebrate', face: 'happy' }, line: 'Hits it high, hits it slow, hits it again. Packs sandwiches for a tiebreak.' } },
      borg:    { name: 'Bjorn Boing', tier: 'intermediate', style: 'Topspin baseliner', serve1: 47, serve2: 38, serveErr: 1.0, pace: 28, top: 2900, depth: 1.8, aggr: 0.45, sliceBH: 0.05, netRush: 0.1, serveVolley: 0, lob: 0.2, drop: 0.03, err: 2.6, depthErr: 1.1, timingSd: 16, speed: 5.8, react: 0.2, hand: 1, racquet: 'carrot100', strings: 'poly', tension: 55, comfort: { clay: -0.25, grass: 0.05 , carpet: 0.1}, mix: { rally: 0.3, heavy: 0.4, deep: 0.15, angle: 0.15 }, look: { fur: '#f1efe9', inner: '#bcd3e3' }, cast: { item: { kind: 'headband', colours: { main: '#6fa8dc', trim: '#22344f' } }, win: { clip: 'idle', face: 'none' }, error: { clip: 'idle', face: 'none' }, winner: { clip: 'idle', face: 'none' }, line: 'Shows no feelings. Shows a lot of topspin.' } },
      martina: { name: 'Martina Netratilova', tier: 'advanced', style: 'Lefty serve and volley', serve1: 50, serve2: 40, serveErr: 0.9, pace: 27, top: 1600, depth: 1.8, aggr: 0.6, sliceBH: 0.6, netRush: 0.7, serveVolley: 0.75, lob: 0.1, drop: 0.08, err: 2.2, depthErr: 1.0, timingSd: 13, speed: 6.2, react: 0.18, hand: -1, racquet: 'carrot100', strings: 'gut', tension: 58, comfort: { grass: -0.15, clay: 0.15 , carpet: -0.15}, mix: { slice: 0.4, rally: 0.25, angle: 0.2, flat: 0.15 }, look: { fur: '#a08fb3', inner: '#e0bfd4' }, cast: { item: { kind: 'visor', colours: { main: '#f4f3ee', trim: '#1f9e8f' } }, win: { clip: 'volley_fh' }, error: { clip: 'volley_bh', rate: 0.6 }, winner: { clip: 'dejected' }, line: 'At the net before the ball lands. Lefty, so it all curls the wrong way.' } },
      chomp:   { name: 'Novak Jogovic', tier: 'advanced', style: 'Counterpuncher', serve1: 46, serve2: 37, serveErr: 0.9, pace: 25, top: 2500, depth: 2.0, aggr: 0.35, sliceBH: 0.15, netRush: 0.05, serveVolley: 0, lob: 0.3, drop: 0.02, err: 2.3, depthErr: 0.9, timingSd: 14, speed: 6.4, react: 0.17, hand: 1, racquet: 'burrow100', strings: 'poly', tension: 53, comfort: { clay: -0.15, grass: 0.1 }, mix: { deep: 0.35, rally: 0.3, heavy: 0.2, slice: 0.1, angle: 0.05 }, look: { fur: '#946a55', inner: '#d9ae9c' }, cast: { item: { kind: 'cap', colours: { main: '#c23b33', trim: '#7d201b', accent: '#f08a24', leaf: '#4f9a3a' } }, win: { clip: 'run', rate: 1.3, reps: 2 }, error: { clip: 'groan' }, winner: { clip: 'groan' }, line: 'Gets every ball back. Eats a carrot at every changeover.' } },
      pete:    { name: 'Pete Hopras', tier: 'elite', style: 'Big server', serve1: 58, serve2: 45, serveErr: 0.55, pace: 31, top: 1900, depth: 1.6, aggr: 0.7, sliceBH: 0.25, netRush: 0.75, serveVolley: 0.7, lob: 0.08, drop: 0.03, err: 1.8, depthErr: 0.9, timingSd: 10, speed: 6.3, react: 0.16, hand: 1, racquet: 'prohop97', strings: 'gut', tension: 60, comfort: { grass: -0.2, clay: 0.2 , carpet: -0.2}, mix: { flat: 0.45, rally: 0.3, slice: 0.15, angle: 0.1 }, look: { fur: '#8592a6', inner: '#cdbdc8' }, cast: { item: { kind: 'wristbands', colours: { main: '#f7f5ee', trim: '#22344f' } }, win: { clip: 'smash' }, error: { clip: 'dejected' }, winner: { clip: 'dejected' }, line: 'Aces you, then looks bored about it.' } },
      // Andy Furry: a grinding defender who slices, lobs and drops (Jogovic is the deep, heavy counterpuncher); Lleyton Chewitt: an
      // intermediate flat baseliner with fast legs and a big lob. Not in the daily pool yet (a dated pool change in the core, from a Monday)
      furry:   { name: 'Andy Furry', tier: 'advanced', style: 'Slice and lob grinder', serve1: 49, serve2: 38, serveErr: 0.9, pace: 25, top: 2000, depth: 1.9, aggr: 0.4, sliceBH: 0.45, netRush: 0.12, serveVolley: 0, lob: 0.35, drop: 0.07, err: 2.6, depthErr: 1.05, timingSd: 14, speed: 6.6, react: 0.16, hand: 1, racquet: 'carrot100', strings: 'hybrid', tension: 56, comfort: { grass: -0.1, clay: 0.1 , carpet: 0.05}, mix: { slice: 0.35, rally: 0.3, deep: 0.15, angle: 0.1, heavy: 0.1 }, look: { fur: '#6e7479', inner: '#cbb4b4' } , cast: { item: { kind: 'beanie', colours: { main: '#2c3e6b', trim: '#f2efe6', accent: '#f2efe6' } }, win: { clip: 'dejected', face: 'none' }, error: { clip: 'groan', rate: 1.3, reps: 2 }, winner: { clip: 'celebrate', rate: 0.6, face: 'sad' }, line: 'Runs down every ball and moans about each one. Brings a woolly hat, just in case.' } },
      chewitt: { name: 'Lleyton Chewitt', tier: 'intermediate', style: 'Returner and runner', serve1: 44, serve2: 36, serveErr: 1.1, pace: 26, top: 1700, depth: 2.0, aggr: 0.5, sliceBH: 0.05, netRush: 0.08, serveVolley: 0, lob: 0.28, drop: 0.02, err: 2.5, depthErr: 1.1, timingSd: 15, speed: 6.3, react: 0.17, hand: 1, racquet: 'burrow100', strings: 'poly', tension: 54, comfort: { hard: -0.15, clay: 0.1 , nyc: -0.15, carpet: -0.05}, mix: { flat: 0.35, rally: 0.35, angle: 0.15, deep: 0.15 }, look: { fur: '#aab0b8', inner: '#e3c9c9' } , cast: { item: { kind: 'cap', back: true, badge: false, colours: { main: '#f4f3ee', trim: '#c9c7c0' } }, win: { clip: 'celebrate', rate: 1.5, reps: 2, face: 'happy', shout: "C'mon!" }, error: { clip: 'groan', rate: 1.4 }, winner: { clip: 'backhand', rate: 1.3 }, line: 'Takes your serve on the rise. Shouts C\'mon at the umpire, the crowd and the net post.' } },
      steffi:  { name: 'Steffi Grass', tier: 'elite', style: 'Forehand hunter', serve1: 52, serve2: 41, serveErr: 0.8, pace: 33, top: 2200, depth: 1.5, aggr: 0.75, sliceBH: 0.7, netRush: 0.2, serveVolley: 0, lob: 0.08, drop: 0.04, err: 1.6, depthErr: 0.8, timingSd: 9, speed: 7.0, react: 0.14, hand: 1, racquet: 'prohop97', strings: 'hybrid', tension: 58, comfort: { grass: -0.05 }, mix: { flat: 0.45, rally: 0.2, slice: 0.2, angle: 0.15 }, look: { fur: '#d8c08f', inner: '#f0d6c4' }, cast: { item: { kind: 'scrunchie', ear: 'L', colours: { main: '#e2508f' } }, win: { clip: 'forehand' }, error: { clip: 'groan' }, winner: { clip: 'split_step', rate: 1.3 }, line: 'Runs round her backhand to hit forehands. All of them.' } },
      // the depth cast (DEPTH.md section 6, smash/CAST.md): not in the daily pool yet (a dated pool change from a future Monday). walkOn = an
      // item worn only at the walk-on (before the first point and at the change of ends), merged with the main item (still 2 draw calls);
      // tug = the hand-to-shorts tug after the reaction clip (render3d.js); always = the cast reaction plays after every point;
      // calls false = no recorded umpire calls yet (smash/audio.js leaves out their name; the sound session records them)
      fluffderer: { name: 'Roger Fluffderer', calls: false, tier: 'elite', style: 'All-court one-hander', serve1: 53, serve2: 42, serveErr: 0.7, pace: 30, top: 2300, depth: 1.6, aggr: 0.65, sliceBH: 0.45, netRush: 0.4, serveVolley: 0.25, lob: 0.1, drop: 0.08, err: 1.7, depthErr: 0.85, timingSd: 10, speed: 6.8, react: 0.14, hand: 1, racquet: 'prohop97', strings: 'hybrid', tension: 53, comfort: { grass: -0.2, clay: 0.1, carpet: -0.1 }, mix: { rally: 0.25, flat: 0.25, slice: 0.2, angle: 0.2, heavy: 0.1 }, look: { fur: '#c7b299', inner: '#ecd0c4' }, cast: { item: { kind: 'headband', badge: 'RF', colours: { main: '#f6f4ee', trim: '#2a2f4a' } }, walkOn: { kind: 'cardigan', colours: { main: '#efe5cc', trim: '#b49a64', accent: '#3a2c27' } }, win: { clip: 'backhand_slice', rate: 0.8, face: 'happy' }, error: { clip: 'idle', face: 'none' }, winner: { clip: 'idle', face: 'happy' }, line: 'Makes it look easy. Walks on in a cardigan, wins in a headband.' } },
      nadill:  { name: 'Rafa Nadill', calls: false, tier: 'elite', style: 'Lefty topspin grinder', serve1: 47, serve2: 39, serveErr: 0.8, pace: 28, top: 3300, depth: 1.7, aggr: 0.5, sliceBH: 0.1, netRush: 0.08, serveVolley: 0, lob: 0.15, drop: 0.04, err: 1.8, depthErr: 0.85, timingSd: 11, speed: 7.0, react: 0.14, hand: -1, racquet: 'burrow100', strings: 'poly', tension: 55, comfort: { clay: -0.35, grass: 0.1, carpet: 0.1 }, mix: { heavy: 0.5, rally: 0.2, deep: 0.15, angle: 0.15 }, look: { fur: '#a3845a', inner: '#e3c0a8' }, cast: { item: { kind: 'bandana', colours: { main: '#7a3ea8', trim: '#f4f1e8' }, with: [{ kind: 'shorts', colours: { main: '#f2efe6', trim: '#7a3ea8' } }] }, always: true, win: { clip: 'idle', tug: true, face: 'happy' }, error: { clip: 'idle', tug: true, face: 'none' }, winner: { clip: 'idle', tug: true, face: 'none' }, line: 'Tugs his shorts after every point. Then hits it with more topspin.' } },
      willyams: { name: 'Serena Willyams', calls: false, tier: 'elite', style: 'Big-serve power baseliner', serve1: 57, serve2: 44, serveErr: 0.6, pace: 33, top: 2000, depth: 1.5, aggr: 0.7, sliceBH: 0.05, netRush: 0.15, serveVolley: 0.05, lob: 0.05, drop: 0.02, err: 1.8, depthErr: 0.85, timingSd: 10, speed: 6.4, react: 0.15, hand: 1, racquet: 'prohop97', strings: 'poly', tension: 58, comfort: { grass: -0.15, hard: -0.1, nyc: -0.1, clay: 0.1 }, mix: { flat: 0.5, rally: 0.3, angle: 0.1, heavy: 0.1 }, look: { fur: '#7d5040', inner: '#e0ad9c' }, cast: { item: { kind: 'visor', colours: { main: '#e2b13c', trim: '#7a5a12' }, with: [{ kind: 'braids', colours: { main: '#1a1210', accent: '#f4f3ee', leaf: '#e2b13c' } }] }, win: { clip: 'celebrate', face: 'happy' }, error: { clip: 'groan', rate: 0.8 }, winner: { clip: 'split_step', reps: 2, face: 'sad' }, line: 'Serves at the speed of a sports car. Straightens the gold visor first.' } },
      mcbunroe: { name: 'John McBunroe', calls: false, tier: 'advanced', style: 'Serve and volley', serve1: 50, serve2: 40, serveErr: 0.8, pace: 26, top: 1500, depth: 1.9, aggr: 0.55, sliceBH: 0.5, netRush: 0.8, serveVolley: 0.8, lob: 0.08, drop: 0.1, err: 2.3, depthErr: 1.0, timingSd: 13, speed: 6.3, react: 0.17, hand: 1, racquet: 'carrot100', strings: 'gut', tension: 60, comfort: { grass: -0.2, carpet: -0.2, clay: 0.2 }, mix: { slice: 0.3, angle: 0.3, flat: 0.2, rally: 0.2 }, look: { fur: '#a8786a', inner: '#efc3b8' }, cast: { item: { kind: 'headband', colours: { main: '#c8202e', trim: '#f4f3ee' } }, win: { clip: 'volley_fh', rate: 1.2 }, error: { clip: 'groan', rate: 1.2, face: 'sad', shout: 'You cannot be serious!' }, winner: { clip: 'dejected' }, line: 'Serves, volleys, then argues about it. Every call is a bad call.' } },
      oatsaka: { name: 'Naomi Oatsaka', calls: false, tier: 'advanced', style: 'First-strike hitter', serve1: 54, serve2: 41, serveErr: 0.9, pace: 32, top: 1800, depth: 1.6, aggr: 0.7, sliceBH: 0.05, netRush: 0.1, serveVolley: 0, lob: 0.05, drop: 0.02, err: 2.2, depthErr: 1.0, timingSd: 12, speed: 6.0, react: 0.17, hand: 1, racquet: 'carrot100', strings: 'poly', tension: 54, comfort: { hard: -0.15, nyc: -0.15, clay: 0.15, grass: 0.05 }, mix: { flat: 0.55, rally: 0.25, angle: 0.15, heavy: 0.05 }, look: { fur: '#8f7488', inner: '#e6c3d2' }, cast: { item: { kind: 'visor', colours: { main: '#f7f6f2', trim: '#1c1d24' } }, walkOn: { kind: 'headphones', colours: { main: '#1c1d24', trim: '#e7a8c0' } }, win: { clip: 'serve', face: 'none' }, error: { clip: 'groan', rate: 0.7, face: 'sad' }, winner: { clip: 'idle', face: 'sad' }, line: 'Hits the first ball hard and the next one harder. The headphones come off at the last moment.' } }
    },
    tiers: {
      practice:     { label: 'Practice',     guides: 'beginner' },
      beginner:     { label: 'Beginner',     guides: 'beginner' },
      intermediate: { label: 'Intermediate', guides: 'intermediate' },
      advanced:     { label: 'Advanced',     guides: 'advanced' },
      elite:        { label: 'Elite',        guides: 'elite' }
    },
    defaultOpponent: 'borg',
    // ---- AI ----
    ai: { idealZ: 1.05, zLo: 0.35, zHi: 1.6, volleyZoneY: 6.0, netY: 2.6, recoverBehind: 0.8, slack: 0.45, aimMargin: 0.85, dropMaxY: 9.0, moonZ: 4.5, moonRun: 4, grindShots: 40 }, // moonZ, moonRun: a high ball (over moonZ m) with both players camped back, moonRun of them in a row, gets attacked; grindShots: so does any rally past it (sim aiIntent patience)
    // ---- BALL MACHINE (practice) ----
    machine: {
      from: [0, 11.0, 1.0],
      feeds: {
        rally:     { p: 0.35, speed: [22, 26], top: 1800, x: [-2.5, 2.5], depth: [7.5, 10.0] },
        wideFore:  { p: 0.15, speed: [22, 25], top: 1800, x: [3.0, 3.8], depth: [6.5, 9.0] },
        wideBack:  { p: 0.15, speed: [22, 25], top: 1800, x: [-3.8, -3.0], depth: [6.5, 9.0] },
        short:     { p: 0.12, speed: [15, 18], top: 1200, x: [-2.0, 2.0], depth: [3.5, 5.5] },
        looper:    { p: 0.12, speed: [17, 20], top: 3200, x: [-2.0, 2.0], depth: [9.0, 10.8], elev: 0.42 },
        slice:     { p: 0.11, speed: [20, 24], top: -2000, x: [-2.5, 2.5], depth: [7.0, 9.5] }
      }
    },
    // ---- PRACTICE DRILLS: the ball machine teaches one pattern at a time (10 balls; 5 / 7 / 9 good = 1 / 2 / 3 stars) ----
    // check = what makes a ball count (sim.drillCheck); feeds use the machine feed format; start = Scout's spot [x, y]
    drills: {
      rally: { label: 'Rally: deep topspin', teach: 'Whip up for topspin and land it past the service line.', check: 'deep',
               feeds: { rally: { p: 1, speed: [22, 26], top: 1800, x: [-2.5, 2.5], depth: [7.5, 10.0] } } },
      high:  { label: 'High ball: drop back', teach: 'It kicks high. Press S as it comes, let it fall, then whip up.', check: 'dropback',
               feeds: { looper: { p: 1, speed: [17, 20], top: 3400, x: [-2, 2], depth: [9.2, 10.8], elev: 0.45 } } },
      short: { label: 'Short ball: step in', teach: 'Press W to step in. Stop the drag before release for a flat shot.', check: 'attack',
               feeds: { short: { p: 1, speed: [14, 17], top: 1200, x: [-2, 2], depth: [3.5, 6.0] } } },
      low:   { label: 'Low slice: lift it', teach: 'The slice stays low. Whip up hard, or hook a slice back. Not flat.', check: 'lift',
               feeds: { slice: { p: 1, speed: [21, 24], top: -2300, x: [-2.5, 2.5], depth: [7.0, 9.5] } } },
      wide:  { label: 'Wide ball: open stance', teach: 'Tap A/D away from the ball for an open stance, then hit cross-court.', check: 'cross',
               feeds: { wideFore: { p: 0.5, speed: [22, 25], top: 1800, x: [3.0, 3.8], depth: [6.5, 9.0] }, wideBack: { p: 0.5, speed: [22, 25], top: 1800, x: [-3.8, -3.0], depth: [6.5, 9.0] } } },
      net:   { label: 'At the net: volleys', teach: 'Take it before the bounce. A short drag, no whip. Aim for the open court.', check: 'volley', start: [0.4, -2.8], atNet: true,
               feeds: { pass: { p: 1, speed: [19, 23], top: 600, x: [-1.8, 1.8], depth: [7.0, 9.0] } } },
      drop:  { label: 'Drop shot touch', teach: 'A short drag up, then curl down at the very end. Land it within 4.5 m of the net.', check: 'drop',
               feeds: { mid: { p: 1, speed: [16, 19], top: 1400, x: [-1.5, 1.5], depth: [5.5, 7.5] } } },
      serve: { label: 'Serve: first serve in', teach: 'Toss, then release near the top. Deuce and ad alternate. Every serve is a first serve.', check: 'serve', serve: true },
      kick:  { label: 'Second serve: kick it in', teach: 'Press S before you toss: the toss goes behind your head for a kick serve. It must land in.', check: 'kick', serve: true }
    },
    drillBalls: 10, drillStars: [5, 7, 9],
    // ---- DAILY TIEBREAK (daily.js): one puzzle per UTC day for every player, like the Scout Sixes Daily Field ----
    api: '/api/v1',                // the MM Studios API on the same site; tools/build_playtest.sh sets false for a static build
    // pools: a day uses the last pool whose from date is on or before it (the same rule as core/games.js). Only append, with a from date
    // still in the future when it ships: an edited or back-dated pool changes past days' opponents. Andy Furry and Lleyton Chewitt join on 2026-10-26.
    daily: { pools: [{ from: '2026-10-20', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi'], surfaces: ['hard', 'clay', 'grass'] },
                     { from: '2026-10-26', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi', 'furry', 'chewitt'], surfaces: ['hard', 'clay', 'grass'] }],
             format: 'tiebreak', shareUrl: 'https://scout-smash.vercel.app' },
    // ---- MATCH FORMATS (tennis scoring) ----
    formats: {
      tiebreak: { label: 'Tiebreak (first to 7)', tiebreakOnly: true, tbTo: 7 },
      shortset: { label: 'Short set (first to 4)', bestOf: 1, games: 4, tiebreakAt: 4, tbTo: 7 },
      set:      { label: 'One set', bestOf: 1, games: 6, tiebreakAt: 6, tbTo: 7 },
      match:    { label: 'Best of three', bestOf: 3, games: 6, tiebreakAt: 6, tbTo: 7 },
      // the daily rules and the weekly events only (core/games.js, DEPTH.md); Practice does not list them
      tb5:      { label: 'Sprint tiebreak (first to 5)', tiebreakOnly: true, tbTo: 5, dailyOnly: true },
      tb10:     { label: 'Super tiebreak (first to 10)', tiebreakOnly: true, tbTo: 10, dailyOnly: true }
    },
    defaultFormat: 'shortset',
    deadS: 2.2,              // the ball keeps flying, bouncing and rolling this long after the point ends
    betweenS: 1.3            // pause after a fault or a let (the ball carries on meanwhile)
  };
  if (typeof module !== 'undefined') module.exports = CFG; else root.SMASH_CFG = CFG;
})(this);
