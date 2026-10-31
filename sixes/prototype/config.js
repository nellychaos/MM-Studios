// Scout Sixes prototype — ALL tuning params live here.
(function (root) {
  const CFG = {
    hz: 240,                 // fixed sim timestep (ticks/s)
    g: 9.81,
    seed: 20261015,          // daily seed
    ballsPerInnings: 12,
    wickets: 3,
    // geometry (metres). +x = off side (RH batter), -y = toward bowler
    stumpsY: 10, releaseY: -10, stumpHalfW: 0.115, stumpH: 0.72, ballR: 0.036,
    boundaryR: 66, // X4: the rope by ground (venues below); the ICC range is 59.43-82.29 m. The Grok build had 60 m at every ground
    runupS: 1.3,             // run-up time before release
    // ---- BOWLER LADDER: difficulty = who you face ----
    // pace: swingAccel m/s^2 lateral in air, seamDev m/s off pitch, lengths = bounce y ranges, mix = variation weights
    // spin: vars = {name:{p, turn m/s at bounce (+ = to off), drift m/s^2, wrist (tell: -1 off-break, +1 leg-break, 0 none, 2 googly)}}
    bowlers: {
      machine:   { name: 'Bowling machine', kind: 'pace', speed: 23, releaseZ: 2.0, bounceE: 0.55, bounceFric: 0.05, swingAccel: 0, seamDev: 0, lineSpread: 0.45,
                   lengths: { good: [5.0, 6.0], full: [6.5, 7.5] }, mix: { straight: 1 }, tellS: 1.0 },
      trundler:  { paceVar: { p: 0.07, cut: 0.15, up: 0.03 }, jaffa: { p: 0.05, len: [4.8, 6.0], line: 0.06, seamMul: 1.8, swingMul: 1.1 },  name: 'Club medium', kind: 'pace', speed: 30, releaseZ: 2.1, bounceE: 0.58, bounceFric: 0.07, swingAccel: 2.2, seamDev: 0.416, lineSpread: 0.48,
                   lengths: { good: [4.0, 6.0], full: [6.5, 8.0] }, mix: { out: 0.4, in: 0.3, straight: 0.3 }, tellS: 0.9 },
      quick:     { paceVar: { p: 0.16, cut: 0.12, up: 0.04 }, jaffa: { p: 0.03, len: [4.8, 6.0], line: 0.06, seamMul: 2.0, swingMul: 1.2 },  name: 'Swing quick', kind: 'pace', speed: 37, releaseZ: 2.2, bounceE: 0.62, bounceFric: 0.08, swingAccel: 3.5, seamDev: 0.546, lineSpread: 1.0,
                   lengths: { full: [7.0, 8.0], good: [4.0, 6.0], short: [-1.5, 1.0] }, mix: { out: 0.35, in: 0.3, short: 0.35 }, tellS: 0.8 },
      offspin:   { jaffa: { p: 0.05, len: [5.0, 6.2], line: 0.12, turnMul: 1.5 },  name: 'Off-spinner', kind: 'spin', speed: 23.5, releaseZ: 2.0, bounceE: 0.48, bounceFric: 0.22, dip: 1.8, lineSpread: 0.8, lengths: [4.5, 7.5],
                   vars: { off: { p: 0.6, turn: -1.52, drift: 1.1, wrist: -1 }, arm: { p: 0.4, turn: 0.36, drift: -0.7, wrist: 0 } }, tellS: 0.75 },
      // v27.3 the Intermediate attack's second bowler (QA X6, Nelson: two bowlers per attack): a club off-spinner, slower and with less turn
      // VENUE-AUDIT.md (2026-10-29): the club off-spinner tosses it up. Was a slower copy of the off-spinner (speed 21, dip 0.8, lengths 3.4-6.4, line 0.55,
      // off 0.8 turn -1.0 drift 0.3, arm 0.2 drift -0.15): as hard as him for a good batter and no runs to leg. Now slow, loopy and full: drive the half-volleys, beware the drift
      clubspin:  { jaffa: { p: 0.02, len: [5.0, 6.2], line: 0.1, turnMul: 1.2 },  name: 'Club off-spin', kind: 'spin', speed: 19.5, releaseZ: 1.95, bounceE: 0.5, bounceFric: 0.18, dip: 1.6, lineSpread: 0.8, lengths: [5.0, 8.4],
                 vars: { off: { p: 0.65, turn: -0.85, drift: 0.9, wrist: -1 }, arm: { p: 0.35, turn: 0.25, drift: -0.6, wrist: 0 } }, tellS: 0.9 },
      express:   { paceVar: { p: 0.10, cut: 0.15, up: 0.05 }, jaffa: { p: 0.03, len: [4.8, 6.0], line: 0.06, seamMul: 2.2, swingMul: 1.3 },  name: 'Express quick', kind: 'pace', speed: 42, releaseZ: 2.3, bounceE: 0.66, bounceFric: 0.08, swingAccel: 4.4, seamDev: 0.455, lineSpread: 1.1,
                   lengths: { full: [7.2, 8.4], good: [3.5, 6.0], short: [-2.0, 0.5] }, mix: { out: 0.4, in: 0.4, short: 0.2 }, tellS: 0.4, subtle: true },
      legspin:   { jaffa: { p: 0.03, len: [5.0, 6.2], line: -0.05, turnMul: 1.5 },  name: 'Leg-spinner', kind: 'spin', speed: 23.0, releaseZ: 2.0, bounceE: 0.5, bounceFric: 0.24, dip: 2.0, lineSpread: 1.0, lengths: [4.0, 7.5],
                   vars: { leg: { p: 0.55, turn: 1.44, drift: -1.3, wrist: 1 }, googly: { p: 0.25, turn: -1.6, drift: 0.9, wrist: 2 }, top: { p: 0.2, turn: 0.2, drift: 0, wrist: 1, dipX: 2.0 } }, tellS: 0.35, subtle: true },
      // v27.3 two new bowlers (Nelson: more bowlers with their own styles): a mystery spinner who turns it both ways off the same action,
      // and a bouncer specialist who bowls short at the throat. The bouncer bowls in Advanced and the mystery spinner in Elite (free play only, not the daily)
      mystery:   { jaffa: { p: 0.03, len: [5.0, 6.2], line: 0.0, turnMul: 1.4 },  name: 'Mystery spinner', kind: 'spin', speed: 26, releaseZ: 2.0, bounceE: 0.52, bounceFric: 0.18, dip: 0.6, lineSpread: 0.8, lengths: [3.6, 6.4],
                   vars: { off: { p: 0.45, turn: -1.4, drift: 0.4, wrist: -1 }, carrom: { p: 0.35, turn: 1.3, drift: -0.3, wrist: 1 }, top: { p: 0.2, turn: 0.1, drift: 0, wrist: 0, dipX: 1.2 } }, tellS: 0.7 },
      bouncer:   { paceVar: { p: 0.12, cut: 0.15, up: 0.04 }, jaffa: { p: 0.06, len: [-1.5, 0.5], line: 0.04, seamMul: 1.8, swingMul: 1.0 },  name: 'Bouncer specialist', kind: 'pace', speed: 43, releaseZ: 2.3, bounceE: 0.72, bounceFric: 0.07, swingAccel: 3.6, seamDev: 0.65, lineSpread: 1.0,
                   lengths: { full: [7.0, 8.0], good: [3.8, 5.8], short: [-2.2, 0.8] }, mix: { out: 0.2, in: 0.2, short: 0.6 }, tellS: 0.35, subtle: true },
      // DEPTH.md section 6: the three planned bowlers (sixes-cast, 2026-10-29). Each has an honest tell, held longer than the Elite bowlers' (none is subtle):
      // swingbowler: right-arm fast, swings it late. lateSwing [from, full]: the swing starts at that share of the way from the hand to the pitch and is
      //   full from the second (sim.js flightTick), so a ball starts straight and moves in the last few metres. The seam shows the way it goes (seamTilt,
      //   the wrist and the seam in flight, src/app3d.js); straight ones come out of the hand with the seam upright
      // tearaway: express pace, short and sharp. shortLift: the short ball leaves the hand this much higher (he leaps into it): the arm-high tell, in the sim
      // wristspin: leg-spin and the googly off a quick, flat arm. The wrist shows the googly (the back of the hand to the batter) for tellS before the
      //   release, and the ball turns in the air the way it will turn off the pitch (src/app3d.js)
      swingbowler: { paceVar: { p: 0.06, cut: 0.12, up: 0.03 }, jaffa: { p: 0.04, len: [5.4, 6.4], line: 0.08, seamMul: 1.4, swingMul: 1.15 }, name: 'Late swing', kind: 'pace', speed: 36, releaseZ: 2.2, bounceE: 0.6, bounceFric: 0.08, swingAccel: 8.0, lateSwing: [0.3, 0.7], seamDev: 0.3, lineSpread: 0.8,
                   lengths: { full: [6.6, 7.8], good: [4.2, 6.2] }, mix: { out: 0.45, in: 0.35, straight: 0.2 }, tellS: 0.8 },
      tearaway:  { jaffa: { p: 0.03, len: [3.4, 4.6], line: 0.05, seamMul: 1.6, swingMul: 1.0 }, name: 'Tearaway', kind: 'pace', speed: 45.5, releaseZ: 2.3, bounceE: 0.72, bounceFric: 0.06, swingAccel: 1.6, seamDev: 0.62, lineSpread: 0.85, shortLift: 0.14,
                   lengths: { full: [7.4, 8.4], good: [3.0, 5.2], short: [-2.0, 0.6] }, mix: { short: 0.5, out: 0.2, in: 0.2, straight: 0.1 }, tellS: 0.6 },
      wristspin: { jaffa: { p: 0.03, len: [5.0, 6.2], line: 0.0, turnMul: 1.3 }, name: 'Wrist-spinner', kind: 'spin', speed: 25.5, releaseZ: 2.05, bounceE: 0.5, bounceFric: 0.2, dip: 1.2, lineSpread: 0.75, lengths: [4.2, 7.2],
                   vars: { leg: { p: 0.5, turn: 1.25, drift: -0.9, wrist: 1 }, googly: { p: 0.35, turn: -1.35, drift: 0.7, wrist: 2 }, top: { p: 0.15, turn: 0.1, drift: 0, wrist: 1, dipX: 1.0 } }, tellS: 0.6 }
    },
    tiers: {
      beginner:     { label: 'Beginner',     bowlers: ['machine'],             guides: 'full', outfield: 0.75, fielderSpeed: 0.8 },
      intermediate: { label: 'Intermediate', bowlers: ['trundler', 'clubspin'],            guides: 'full', outfield: 1.0, fielderSpeed: 0.92 },
      // DEPTH.md section 6, placed with tools/difficulty/place.js (DIFFICULTY.md, "The bowlers by tier"): the late swing bowler in Advanced, the tearaway
      // and the wrist-spinner in Elite. Free play only: the Daily Field's attacks are fixed in core/games.js
      advanced:     { label: 'Advanced',     bowlers: ['quick', 'offspin', 'bouncer', 'swingbowler'],    guides: 'zone', fielderSpeed: 1.0, outfield: 1.4 },
      elite:        { label: 'Elite',        bowlers: ['express', 'legspin', 'mystery', 'tearaway', 'wristspin'],  guides: 'none', fielderSpeed: 1.0, outfield: 1.55 }
    },
    defaultTier: 'beginner',
    // v27.3 the fielding side's items (src/cast3d.js): the umpires' white sun hats, the keeper's cap and the fielders' items, on desktop
    // only (each is a draw call; on phones three items cost the median 37-40 -> 43, past the 40-call guideline; the bowler keeps his). Item descriptions are not names (NAMES.md).
    // No headbands on the fielders (the Grok rule, Nelson 2026-10-23), and no visor: from the stands its band reads as one. The bowlers keep theirs.
    castField: {
      umpire: { kind: 'bucket', colours: { main: '#F2EBE8', trim: '#d8d0c4', accent: '#0A0805', leaf: '#4f9a3a' } },
      keeper: { kind: 'cap', colours: { main: '#196B8E', trim: '#0f4560', accent: '#F2EBE8', leaf: '#4f9a3a' } },
      fielders: [
        { kind: 'cap', colours: { main: '#196B8E', trim: '#0f4560', accent: '#F2EBE8', leaf: '#4f9a3a' } },
        { kind: 'bucket', colours: { main: '#e9e2c9', trim: '#196B8E', accent: '#c23b33', leaf: '#4f9a3a' } },
        { kind: 'wristbands', colours: { main: '#196B8E', trim: '#0f4560', accent: '#F2EBE8', leaf: '#4f9a3a' } },
        { kind: 'sunhat', colours: { main: '#efe8d4', trim: '#196B8E' } },   // art-polish: a floppy sun hat and a cap worn backwards, for more faces in the field
        { kind: 'cap', back: true, badge: false, colours: { main: '#F2EBE8', trim: '#c9c2b4' } },
        { kind: 'sunhat', colours: { main: '#cfd8c4', trim: '#2f5d3a' } },
      ]
    },
    // v27.3 the bowlers' signature items and reactions (src/cast3d.js, the shared cast pattern from Smash smash/CAST.md): one item on the
    // bowler (2 draw calls, 1 on phones), a reaction after a wicket and after a six off them; the line is for the menus
    cast: {
      machine:  { item: { kind: 'visor', colours: { main: '#2b2d31', trim: '#d9d4c8', accent: '#FF5408', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' }, line: 'Straight, full and never tired. Oiled before every over.' },
      trundler: { item: { kind: 'bucket', colours: { main: '#e9e2c9', trim: '#2f5d3a', accent: '#c23b33', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'dejected' }, line: 'Club medium. A gentle wobble and a gentler appeal.' },
      quick:    { item: { kind: 'headband', colours: { main: '#196B8E', trim: '#0f4560', accent: '#F2EBE8', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' }, line: 'Swings it both ways. Stares down the pitch after every ball.' },
      mystery:  { item: { kind: 'cap', colours: { main: '#0A0805', trim: '#2E2421', accent: '#F5C563', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' }, line: 'Nobody, not even the keeper, knows which way it turns.' },
      bouncer:  { item: { kind: 'headband', colours: { main: '#E65C3B', trim: '#8a2a18', accent: '#0A0805', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'dejected' }, line: 'Every ball at the badge on your helmet. Then a grin.' },
      clubspin: { item: { kind: 'headband', colours: { main: '#F2EBE8', trim: '#c23b33', accent: '#196B8E', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' }, line: 'Bowls off-spin on Saturdays and talks about it all week.' },
      offspin:  { item: { kind: 'cap', colours: { main: '#2e7d4f', trim: '#1b4d30', accent: '#F5C563', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'dejected' }, line: 'A wrist like a rubber band. Turns it away from the bat.' },
      express:  { item: { kind: 'wristbands', colours: { main: '#E65C3B', trim: '#8a2a18', accent: '#F2EBE8', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' }, line: 'Runs in from the sightscreen. Every ball at the throat.' },
      legspin:  { item: { kind: 'bucket', colours: { main: '#F5C563', trim: '#a87a22', accent: '#196B8E', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'dejected' }, line: 'A floppy hat and a floppier wrist. The ball of the century, now and then.' },
      // DEPTH.md section 6. action (presentation only, src/bowler.js and main.js): clip = the delivery clip, rate = its speed, run = the run-in before the
      // clip in seconds (main.js PRE_ROLL; pace 1.4, spin 0.7), whirl = the wrist twirls the ball at the mark. read: the tell drawn in 3D (src/app3d.js):
      // 'seam' = the wrist and the seam angled the way it swings, 'wrist' = the hand turned over for the googly and the ball's true turn in the air
      swingbowler: { item: { kind: 'armband', colours: { main: '#1f3a68', trim: '#F5C563', accent: '#F4F1EA', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' },
                     action: { clip: 'pace', rate: 0.9, run: 1.6, read: 'seam' }, line: 'The captain. Calm face, late swing, and the seam tells you which way.' },
      tearaway:    { item: { kind: 'shadescap', colours: { main: '#c43d6b', trim: '#7a2140', accent: '#1d1d1f', leaf: '#F5C563' } }, wicket: { clip: 'celebrate' }, six: { clip: 'groan' },
                     action: { clip: 'pace', rate: 1.1, run: 2.4 }, line: 'Starts his run at the sightscreen. When he leaps, duck.' },
      wristspin:   { item: { kind: 'sleevehat', colours: { main: '#3f7d4a', trim: '#F4F1EA', accent: '#F4F1EA', leaf: '#4f9a3a' } }, wicket: { clip: 'celebrate' }, six: { clip: 'dejected' },
                     action: { clip: 'spin', rate: 1.15, run: 0.5, whirl: true, read: 'wrist' }, line: 'Four quick steps and a whirl of the wrist. Watch the hand, not the hat.' }
    },
    // ---- VENUES (inspired-by, no real names): multipliers on pitch/outfield/weather + visuals ----
    // plays = the conditions in one line, shown before play (the Daily card and the ground picker, src/ui/menu.js). VENUE-AUDIT.md (2026-10-29): Bridgetown was
    // Melbourne with a shorter rope (bounce 1.15, grip 0.82, swing 0.95, seam 0.95, turn 0.85, outfield 0.8); now the sea-breeze ground: late swing (1.35), a
    // skiddy deck with a truer, lower bounce than Melbourne (1.08, grip 0.8) and the fastest outfield (0.72)
    venues: {
      // v20 practice nets: neutral pitch, netted lane, no fielders, no running (sim.netsStep / netsProject)
      nets: { label: 'Nets (practice)', bounce: 1.0, grip: 1.0, swing: 1.0, seam: 1.0, turn: 1.0, outfield: 1.0, pitch: '#6f9a4a', grass: '#4f8f3f', sky: '#9cc8e8', stands: '#8f8478', crowd: 0, overcast: false,
              nets: { halfW: 1.6, laneY0: -9, backY: 13.6, roofY0: -2, roofZ: 3.2, netE: 0.12, netKeep: 0.25, endY: -14, maxS: 4, keeperY: 13.2, slipX: 1.9, slipY: 13.8, catchR: 1.5, catchZ: 2.4, runM: [12, 30, 48] } },
      subcontinent: { pitchChar: { ref: 'Kolkata dry turner', base: '#cfb27a', bare: '#b89a64', green: 0.06, dryPatch: 0.85, cracks: 0.95, crackLen: 1.0, footmarks: 1.0, ends: 0.9, sheen: 0.10, square: '#84944e', outfield: '#5f9a3f', stripeW: 3.0, stripe: 0.10, patch: 0.35, wear: 0.9, dew: 0.25, slopeShade: 0 }, label: 'Dustbowl (subcontinent)', plays: 'Dry and low. Spin turns square.', bounce: 0.88, grip: 1.25, swing: 0.7, seam: 1.0, turn: 1.45, outfield: 0.9, boundaryR: 62,
                      pitch: '#d8c08a', grass: '#5f9a3f', sky: '#d9e6ef', stands: '#b9a58a', crowd: 1.0, overcast: false, glare: { kind: 'lights', az: 180, halfDeg: 30, add: 0.10 } },
      english:      { pitchChar: { ref: 'London NW8 green seamer with slope', base: '#d4c58e', bare: '#c2b07c', green: 0.32, grassTint: '#9fb05a', dryPatch: 0.30, cracks: 0.15, crackLen: 0.5, footmarks: 0.6, ends: 0.55, sheen: 0.06, square: '#6a9448', outfield: '#3f8f46', stripeW: 2.6, stripe: 0.14, patch: 0.18, wear: 0.45, dew: 0.55, slopeShade: 0.06 }, label: 'Overcast shire (England)', plays: 'Cloud cover. It swings and seams.', bounce: 0.95, grip: 1.0, swing: 1.45, seam: 1.4, turn: 0.85, outfield: 1.15, boundaryR: 66, slope: 0.02,
                      pitch: '#bfb685', grass: '#3f8f46', sky: '#b9c3cc', stands: '#8f8478', crowd: 0.6, overcast: true },
      aussie:       { pitchChar: { ref: 'Melbourne drop-in, firm and tan', base: '#d2b680', bare: '#c2a46e', green: 0.22, dryPatch: 0.55, cracks: 0.45, crackLen: 0.7, footmarks: 0.7, ends: 0.7, sheen: 0.14, square: '#7c9a4c', outfield: '#3d9a4a', stripeW: 3.4, stripe: 0.12, patch: 0.22, wear: 0.6, dew: 0.15, slopeShade: 0 }, label: 'Big bowl (Australia)', plays: 'Hard and bouncy. A long rope.', bounce: 1.18, grip: 0.85, swing: 0.9, seam: 1.0, turn: 0.9, outfield: 0.85, boundaryR: 72,
                      pitch: '#c9b27a', grass: '#3d9a4a', sky: '#8fc3e6', stands: '#a59a8f', crowd: 0.9, overcast: false, glare: { kind: 'sun', az: 250, halfDeg: 25, add: 0.14 } },
      // v27.3 two new grounds from the venue session (art: venue3d 'village' and 'bridgetown'); free play only, not in the daily
      village:      { pitchChar: { ref: 'Nether Snuffling village green, slow and low', base: '#cdbf8a', bare: '#b9a978', green: 0.38, grassTint: '#8fa85a', dryPatch: 0.35, cracks: 0.3, crackLen: 0.5, footmarks: 0.8, ends: 0.9, sheen: 0.06, square: '#6f8f46', outfield: '#4a8f3e', stripeW: 4.2, stripe: 0.05, patch: 0.45, wear: 0.8, dew: 0.1, slopeShade: 0.04 }, label: 'Village green (England)', plays: 'Slow and low. A short rope.', bounce: 0.82, grip: 1.2, swing: 1.15, seam: 1.25, turn: 1.05, outfield: 1.3, boundaryR: 50,
                      pitch: '#c4b682', grass: '#4a8f3e', sky: '#a9c6dc', stands: '#7a6a55', crowd: 0.25, overcast: true, glare: { kind: 'none' } },
      bridgetown:   { pitchChar: { ref: 'Bridgetown, true with pace and bounce', base: '#d6bc84', bare: '#c6a872', green: 0.18, dryPatch: 0.4, cracks: 0.3, crackLen: 0.6, footmarks: 0.5, ends: 0.6, sheen: 0.18, square: '#7fa04e', outfield: '#3fa04c', stripeW: 3.0, stripe: 0.14, patch: 0.15, wear: 0.5, dew: 0.35, slopeShade: 0 }, label: 'Caribbean T20 (Bridgetown)', plays: 'Sea breeze swing. A quick outfield.', bounce: 1.08, grip: 0.8, swing: 1.35, seam: 0.9, turn: 0.8, outfield: 0.72, boundaryR: 65,
                      pitch: '#cfb47c', grass: '#3fa04c', sky: '#f2a46a', stands: '#c27a4a', crowd: 1.0, overcast: false, glare: { kind: 'sun', az: 280, halfDeg: 20, add: 0.12 } },
      // new-venues (2026-10-29, DEPTH.md section 6): three free-play grounds (art: venue3d 'wellington', 'capetown', 'dharamsala'). wind = m/s in sim x and y
      // (sim.js: the drag acts on the ball's speed through the air, the delivery and the hit); air = the share of the drag after the hit (thin air: the big hits carry;
      // the delivery's thin air is in the lower swing, so the bowling keeps its pace)
      wellington:   { pitchChar: { ref: 'Wellington, a green deck in a crosswind', base: '#cfc390', bare: '#bcae7c', green: 0.34, grassTint: '#93ac5c', dryPatch: 0.25, cracks: 0.15, crackLen: 0.45, footmarks: 0.55, ends: 0.55, sheen: 0.08, square: '#6c9447', outfield: '#43914a', stripeW: 3.0, stripe: 0.12, patch: 0.2, wear: 0.4, dew: 0.45, slopeShade: 0.03 }, label: 'Windy bank (Wellington)', plays: 'A strong crosswind. It drifts and carries one way.', bounce: 1.0, grip: 0.95, swing: 1.2, seam: 1.2, turn: 0.85, outfield: 0.95, boundaryR: 62, wind: { x: 6.0, y: 0 },
                      pitch: '#c8bc88', grass: '#43914a', sky: '#9fb4c8', stands: '#7f8a86', crowd: 0.5, overcast: true, glare: { kind: 'none' } },
      capetown:     { pitchChar: { ref: 'Cape Town, steep bounce and seam', base: '#d4c08a', bare: '#c2ac76', green: 0.28, grassTint: '#96ad5a', dryPatch: 0.35, cracks: 0.3, crackLen: 0.6, footmarks: 0.6, ends: 0.6, sheen: 0.14, square: '#7a9a4c', outfield: '#3f9a48', stripeW: 3.2, stripe: 0.13, patch: 0.2, wear: 0.5, dew: 0.25, slopeShade: 0 }, label: 'Mountain ground (Cape Town)', plays: 'The steepest bounce. It seams too.', bounce: 1.24, grip: 0.86, swing: 1.0, seam: 1.35, turn: 0.9, outfield: 0.9, boundaryR: 66,
                      pitch: '#ccb47e', grass: '#3f9a48', sky: '#8fc0e8', stands: '#9a8f80', crowd: 0.8, overcast: false, glare: { kind: 'sun', az: 230, halfDeg: 22, add: 0.12 } },
      dharamsala:   { pitchChar: { ref: 'Dharamsala, hard and quick at altitude', base: '#d8c290', bare: '#c6ae7a', green: 0.2, dryPatch: 0.45, cracks: 0.35, crackLen: 0.6, footmarks: 0.6, ends: 0.65, sheen: 0.16, square: '#7f9c4e', outfield: '#46a050', stripeW: 3.0, stripe: 0.12, patch: 0.18, wear: 0.5, dew: 0.2, slopeShade: 0 }, label: 'Hill ground (Dharamsala)', plays: 'Thin mountain air. Big hits carry, less swing.', bounce: 1.1, grip: 0.9, swing: 0.75, seam: 1.05, turn: 0.95, outfield: 0.85, boundaryR: 66, air: 0.72,
                      pitch: '#cfb884', grass: '#46a050', sky: '#6fa8e0', stands: '#8a7f78', crowd: 0.9, overcast: false, glare: { kind: 'sun', az: 200, halfDeg: 22, add: 0.14 } }
    },
    defaultVenue: 'aussie',
    // batting
    swingDurSlow: 0.36, swingDurFast: 0.18,   // swing time at speed 0 / 1
    timingSigmaPace: 0.043, timingSigmaSpin: 0.045, // s; bat speed falls off as gaussian (spin no longer more forgiving). 2026-10-23: from 36/38 ms, so scoring holds with real bat speed and drag (qa_tiers)
    missWindow: 0.14,          // |timing err| beyond this = bat not there
    skewDegPerS: 480,          // early -> leg, late -> off
    contactFront: 1.3, contactBack: 0.5, contactMid: 0.85, // contact plane distance in front of stumps (continuous from hips hx)
    horizMaxHx: 0.25, horizHxPenaltyDeg: 40,  // horizontal bat only with weight back-ish; harder the further forward
    hipQuality: 0.25,                          // exit-speed penalty for body weight wrong for the shot
    // analog hips (keys / thumb-pad). units per second, limits are normalised -1..1
    hips: { accel: 9, maxSpeed: 2.6, spring: 5, damping: 0.82, quant: 0.02 },
    batX: 0.05, shiftMax: 0.6, shiftStep: 0.2,
    vert: { front: { lo: 0.0, hi: 1.0, sweet: 0.4 }, back: { lo: 0.1, hi: 1.2, sweet: 0.55 }, halfW: 0.2, reach: 0.15 },
    horiz: { lo: 0.55, hi: 1.85, sweet: 1.15, halfW: 0.45, reach: 0.35, minAngleDeg: 50, legFwd: 0.65 }, // v22 legFwd: pull/hook contact plane this far further toward the bowler (in front of the front hip)
    sweetSigma: 0.2,
    // v18 contact physics
    cutDrop: 0.3,                                      // v23: back/late cut sweet height 0.85 m (middles 0.55-1.15 m at the batter)
    sweetBand: { front: 0.3, back: 0.35, horiz: 0.3 },   // m: hands adjust bat height this far either side of the zone's natural sweet height
    sweetBandPace: { free: 30, span: 25 },             // band shrinks above 30 m/s (≈108 km/h) to half at 42 m/s
    ffCross: { minDeg: 75, drop: 0.55 },               // front-foot pull/cut attempt: horizontal arc sits this much below the ball's height
    topEdge: { cAbove: 0.16, minDeg: 32, maxDeg: 62, finerDeg: 28 },
    jam: { z: 0.3, span: 0.2 },                        // back-foot vertical bat to a ball below 0.3 m = squeezed / bottom edge / played on
    acrossLine: { degPerM: 220, freeDeg: 45, spanDeg: 55, edgeShrink: 0.35, pullBack: 25, sweetLoss: 0.45 }, // vertical bat aimed far from the ball's natural direction
    tangCarry: 0.08,                                   // fraction of the incoming ball's tangential pace kept off the face           // fraction of zone
    edgeAbs: 0.07,             // metres from bat centreline → EDGE (was edgeT 0.8 × halfW 0.2 = 16 cm)
    edgeT: 0.35,               // legacy fraction (edgeAbs preferred); kept for older docs
    // v29 edges (sim.js): the edge zone (edgeAbs) times limitMul (limitMulSpin), times 1 + assistWiden x the helper's assist level, shrunk by a late / early swing (full at lateFull s), a stroke played away
    // from the body (its line reachFree..+reachSpan m outside the body on the off side), a ball that moved off the pitch (seam + turnW x turn, full at moveFull m/s); never below floor.
    // The edge's flight: thin (a nick) to thick: deviation devThin..devThick degrees (+/- devJit/2), pace kept keepThin..keepThick, the
    // ball's rise kept riseThin..riseThick, less pushDown m/s on a thick edge, +/- vzJit/2
    edges: { bandM: 0.05, limitMul: 1.5, limitMulSpin: 2.6, assistWiden: 0.6, lateFull: 0.05, lateShrink: 0.45, earlyShrink: 0.2, reachFree: 0.2, reachSpan: 0.35, reachShrink: 0.45, turnW: 0.15, moveFull: 1.0, moveShrink: 0.25, floor: 0.35,
      devThin: 5, devThick: 38, devJit: 10, insideExtra: 35, upEdgeDrop: 0.2, keepThin: 0.85, keepThick: 0.5, riseThin: 0.85, riseThick: 0.25, pushDown: 0.8, vzJit: 1.0 },
    // v19 collision + tier assists (see sim.collide / assistOf). level: 1 = full help (Beginner) … ~0 = pure physics (Elite)
    collide: { sweetFallM: 0.17, acrossLoss: 0.55, Iroll: 0.0016, domeR: 0.3, domeSign: 1, spinKick: 0.12 },
    // DIFFICULTY.md (2026-10-29): Hints 0.6 -> 1.1. At 0.6 a median batter lost 2.0 of 3 wickets in the Daily Field and was all out before 12 balls in a third of
    // innings (Nelson: the Daily was too hard). At 1.1: 1.5 wickets, 89 percent bat out the 12 balls. Light and Off are unchanged, so the top stays hard
    // DIFFICULTY.md (2026-10-30, Nelson: Off was too hard): Light 0.35 -> 0.6 and Off 0.1 -> 0.3. At Off an expert batted out 47 percent of Standard
    // Dailies; now about 71, and a median batter 58. Light moves up with it so Off stays clearly harder (Light: expert about 85, median 67)
    // tier = the helper's level (the daily, replay.js); floor = the bowler's own tier level, the least help against that bowler in a free innings
    // or the nets (main.js helpOrTier) and the level when none is set (sim.assistOf). floor keeps the old values, so only the Hints helper changed
    assist: { default: 0.5, levelMax: 1.6, reprieve: 0.75, tier: { beginner: 1.6, intermediate: 1.1, advanced: 0.6, elite: 0.3 }, floor: { beginner: 1.6, intermediate: 0.6, advanced: 0.35, elite: 0.1 }, faceMax: 0.5, sweetMax: 0.8, timingMax: 0.9 },
    batMax: 36,                // m/s exit at perfect full swing (X4: the Grok build had 38: a perfect lofted drive left at 162 km/h. 36 gives 151 km/h, still above real power hitting (121 km/h mean, about 140 at the top), so sixes stay possible on 62-72 m ropes; PHYSICS.md)
    vinCOR: 0.18,
    loftMinDeg: 14, loftMaxDeg: 40, groundDeg: 3,
    faceLiftDeg: { drive: 12, defence: 15, loft: 6, horiz: 12, hook: 0 }, // bat face = launch - path lift (handle ahead on drives/defence, rolled over on cut/pull); render only
    topEdgeDegPerUnit: 80,     // horizontal bat above sweet -> ball goes up
    // post hit ball
    airDrag: 0.005, deliveryDrag: 0.0068, /* X4, X6: per metre. The delivery: a cricket ball's drag (Cd 0.45, 72 mm, 160 g, 1.2 kg/m3); it keeps about 0.8 of its pace to the batter.
      After the hit: drag less the lift of backspin, set so a 33.5 m/s hit at 35 degrees carries 80 m (power hitting, McErlain-Naylor 2021). The Grok build had 0.004 after and none before */ groundE: 0.35, rollDecel: 4.0,
    // fielding
    fielderSpeed: 6.7, fielderReact: 0.2, keeperReact: 0.08, reach: 1.4, catchZ: [0.15, 2.6], fieldZ: 1.0,
    // v31 the fielder's body (FIELDING.md 2.2): reaction by position kind (+- jitter, seeded), an exponential start to his top speed (tau,
    // fitted to Weldon et al. 2021: 5 m 1.09 s, 10 m 1.84 s, 20 m 3.13 s), a braking limit, a turn rate a_lat / v at speed and a plant turn
    // below plantV. vmax scales with the tier's fielderSpeed (refSpeed = the old 6.7). The chase re-plans every replanS; in the last lineM
    // metres he only steps across onto the ball's line. Roles at the hit (2.5): backers within backerMaxRun, walkers within walkNearM
    body: { react: { close: 0.12, keeper: 0.1, ring: 0.25, deep: 0.3 }, jitter: 0.03, tau: 0.85, vmax: { close: 7.2, keeper: 7.0, ring: 8.0, deep: 8.6 }, refSpeed: 6.7,
      decel: 7, aLat: 6, plantV: 2.5, plantW: 9, planErr: 0.9, walk: 1.6, replanS: 0.1, lineM: 1.5, attackV: 4, backerMaxRun: 30, backDist: 9, walkNearM: 20,
      bowler: { x: 0.6, react: 0.3, vmax: 7.0 } },
    // v31 the gather kinds (FIELDING.md 2.4): gather -> release, seconds; dive and slide are the clips' own (dive_stop_throw, contact
    // to release 1.4 s; slide_stop_throw, sweep to release 1.03 s: clips-feel e9f44e1); a crow-hop adds crowHopS on throws over crowHopM; mf = misfield chance factor
    // v32 the live throw (FIELDING.md 2.6): speed hard (a run-out chance, x 0.92-1.0 by skill) or a return, release height, the target
    // height (the bails / the gloves), one bounce over bounceM landing bounceShortM short, the collector's hands and his move to the line
    throwing: { hard: 27, ret: 17, releaseZ: 1.8, shyZ: 0.45, retZ: 1.0, bounceM: 35, bounceShortM: 7, takeR: 1.2, takeBreakS: 0.15, collectMoveM: 2.5, stretchR: 2.2, stretchMiss: 0.25, stretchBreakS: 0.7, wildSpeedK: 0.8, bounceFric: 0.35, collectBehindM: 0.7, breakReachM: 1.2 },
    gather: { flick: 0.35, attack: 0.55, set: 0.75, barrier: 1.25, dive: 1.4, slide: 1.05, turn: 1.0, keeper: 0.3, crowHopM: 30, crowHopS: 0.2, flickM: 12, attackBallV: 9, barrierBallV: 14,
      mf: { flick: 1.3, attack: 1.3, set: 1, barrier: 0.5, dive: 1.1, slide: 1, turn: 1.2, keeper: 1 } },
    // aerial catching (v13): envelope per catch type + deterministic drop chance (hash of seed, tick, fielder)
    catching: { minZ: 0.1, standZ: 2.2, highZ: 2.85, diveZ: 1.6, standR: 0.85, highR: 0.6, comfortZ: 1.5, diveR: 2.4, groundDiveR: 2.0, footFirstS: 0.4, diveWind: 0.12, keeperReachMul: 1.15, ropeBand: 8, highTakeZ: 1.85, runSpeed: 2.5, runWindow: 0.45,
      base: { standing: 0.03, running: 0.08, high: 0.1, diving: 0.28, boundary: 0.16, keeper: 0.035 }, reachDrop: 0.28, paceDrop: 0.014, paceFree: 14, heightDrop: 0.15, pMin: 0.02, pMax: 0.8, spill: 0.12,
      backupSpeed: 12, backupGap: 9, backupMaxRun: 26, holdStep: 1.8, holdSpeed: 1.6, keeperStumpsGap: 0.5 },
    // pad / LBW / crease (metres). RHB: −x = leg side
    crease: 1.22,              // popping crease in front of stumps
    padHalfW: 0.12, padH: 0.5, padDepth: 0.1,
    lbw: { pitchMargin: 0.04, impactMargin: 0.08, umpireCall: 0.05 }, // umpire's call band at stumps
    stump: { keeperGatherY: 12.4, keeperGatherR: 1.05, outCreaseHx: 0.45 }, // stumping: spin, weight forward past crease
    // running between wickets
    runnerSpeed: 6.8,          // legacy (v14); v18 uses running{}
    // v31 running (RUNNING.md 2.4-2.5): a = vmax / tau x (1 - v / vmax); brake to vIn as the bat crosses where they turn or watch; turnS facing the
    // ball; the last run runs through. Reach ahead of the body: the bat carried, grounded (the last groundFromM), a dive. Run-2 about 6.1 s
    running: { vmax: 7.8, tau: 0.65, brake: 10, vIn: 3.0, turnS: 0.27, watchReactS: 0.15, groundReach: 1.15, throughReach: 0.8, carryReach: 0.35, /* groundReach: the lunge into a turn (run_turn_L/_R, turn_watch: the toe 1.12 to 1.21 m ahead of the hips); throughReach: the bat slid in at speed (run_in_finish: 0.71 to 0.77 m); measured in the game 2026-10-30 */ footReach: 0.25, groundFromM: 1.6,
      diveReach: 1.8, diveRampS: 0.27, diveWindowS: 0.4, /* dive_bat: the toe 1.80 m ahead of the hips at full stretch, reached 0.27 s after the launch (its over event) */ diveWindowCoach: 0.55, diveSlideDecel: 6, getUpS: 1.0, throughDecel: 7, walkV: 1.4, walkInM: 0.5, laneS: 0.9, laneN: -1.0, strikerStartP: 0.1,
      backUp: { startS: 1.0, v: 1.1, holdS: 1.0, decel: 2.5, startP: 0.07 }, // the non-striker walks out with the bowler: about 1.0 m out at the release, still walking at contact, at most 2.4 m out (the lock: 2.5 with no call)
      recover: { def: 0.15, drive: 0.3, cut: 0.4, sweep: 0.5, slog: 0.45, edge: 0.35, lofted: 0.1 }, // the striker's first stride after his stroke (s)
      collectorBreakS: 0.25, secondThrowRelS: 0.4, readTakeS: 0.2, readReactS: 0.3, readBoundS: 0.45, read: { yes: -1.0, wait: 0 }, letOffM: 0.3, maxRuns: 5 },
    throwReleaseS: 0.62,       // gather → release (matches fielder pick-up anim: 0.1 + THROW_T.release − pickup lead)
    turnTime: 0.35,            // s lost when turning for another run
    throwSpeed: 26, runTime: 1.5, maxRuns: 3, // runTime: auto-judge seconds-per-run (was 3.0 — choked singles)
    chasers: 1,
    // v19 fielding errors (all rolls deterministic). tierK multiplies every error chance; skill divides it (1 = club-good)
    fieldErr: {
      tierK: { beginner: 6, intermediate: 1.6, advanced: 1.15, elite: 1.15, default: 1.0 },
      skill: { keeper: 1.4, slip: 1.25, point: 1.15, cover: 1.15, 'mid-off': 1.0, 'mid-on': 0.95, midwicket: 1.05, 'sq leg': 0.95, 'fine leg': 0.85, 'third man': 0.85, default: 1 },
      pMin: 0.004, sitterMax: 0.03, shinZ: 0.4, shinAdd: 0.08, rushS: 0.45, catchRushed: 0.10,
      mfBase: 0.012, mfSpeed: 0.005, mfSpeedFree: 12, mfStretch: 0.08, mfSlide: 0.05, mfBounce: 0.03, mfRushed: 0.05, mfMax: 0.45,
      throughSpeed: 10, throughShare: 0.45, fumbleShare: 0.35, throughKeep: [0.55, 0.78], throughDevDeg: 14, fumbleV: [1.2, 3.0], bobbleV: 0.7,
      stunThroughS: 0.55, stunFumbleS: 0.45, stunBobbleS: 0.25,
      thrBase: 0.35, thrPerM: 0.022, thrRushedMul: 1.6, collectR: 1.1, stretchR: 3.0, collectFumble: 0.01, cleanDelayPerM: 0.12, wideDelay: 0.25, wideDelayPerM: 0.2,
      backDist: 10, bowlerFollowM: 3, backerSlackS: 0.2, backerReach: 2.6, backerFumble: 0.03, helperBehindM: 9,
      backersKeeperEnd: ['fine leg', 'slip', 'third man', 'sq leg'], backersBowlerEnd: ['bowler', 'mid-on', 'mid-off'],
      passKeep: 0.8, overRollMul: 1.1, overRunS: 3.0,
      // v26.3 overthrow realism (Nelson): shy at the stumps only on a run-out chance (batter projected within chanceM m of ground), else a
      // return to the gloves (retBase/retPerM error, rare fumble, never an overthrow). Throwing scales with tier far less than ground fielding
      // (thrTierShare of tierK); wildP of shies get away (wildSig m). The collector moves up to collectMoveMax m to the line; longer than flatThrowM comes in on one bounce (bounceKeep).
      // Beaten collector: clean miss / fingertip (tipKeep pace) / fumble spill (spillV). Line backer backDist beyond the stumps covers
      // backerReach + his run (≤ backerMoveMax); others cut off after lineReactS. Extra runs only if safe: overSafeS margin, overRunS per run.
      riskWicketRuns: 6, riskStolenOpen: 2, riskStolenBacked: 0.3, // v27 the shy's risk (sim.js shyRisk): a wicket is worth this many runs; the runs a miss gives away, open or backed up
      chanceM: 2.5, chanceLiveM: 0.3, /* v32 live throws: a shy only when the running batter is projected within 0.3 m of in (a batter who has made his ground stands about 0.4 m in) */ thrTierShare: 0.06, wildP: 0.045, wildSig: 4.5, wildSigPerM: 0.25 /* the wild error grows with the range up to wildSig (18 m); 2026-10-31 */, retBase: 0.25, retPerM: 0.012, retFumble: 0.004, retFumbleDelay: 0.5,
      collectMoveMax: 0.8, collectReactS: 0.35, collectMoveV: 2.5, flatThrowM: 32, bounceKeep: 0.65,
      tipR: 0.6, tipKeep: [0.3, 0.6], tipDevDeg: 35, spillV: [1.5, 4.0], backerMoveMax: 6, lineReactS: 0.3, overSafeS: 1.0
    },
    // v25: legacy flat list = the default Test pace field (test_pace_standard, quick) from sim.fieldLayout. The sim spawns from
    // fieldSets below; this list only feeds old readers (pitch wear, director team size = keeper + 9). Was a 1-slip ring with
    // the keeper 3.2 m back and mid-off / mid-on 36 m out.
    fielders: [
      ['keeper', 0.6, 19.5], ['first slip', 2.5, 19], ['second slip', 4.3, 18.4], ['gully', 11.9, 16.2], ['point', 19, 9.4],
      ['cover', 20.4, -3.9], ['mid-off', 6.1, -17.5], ['mid-on', -6.1, -17.5], ['square leg', -21.9, 10.7], ['fine leg', -22.1, 50.4]
    ],
    // ==== FIELD SETTINGS (v25 field worker; see FIELD_REF.md). Read by sim.fieldLayout(); the legacy `fielders` list above is only a
    // fallback for old callers (pitch wear). 11 fielding players = bowler (visual cast, follows through) + keeper + 9 fielders.
    // Geometry for a RIGHT-HANDED batter, bowling OVER the wicket: sim +x = off side, -y = toward the bowler.
    // Polar spots are measured from the STRIKER (middle of the popping crease, y = stumpsY - crease): a = degrees from straight
    // (0 = straight back past the bowler, +90 = square on the off side, -90 = square leg, ±180 = straight behind), d = metres.
    // Deep spots: `deep` = metres inside the rope, along the striker's ray, so they scale with each venue's boundaryR.
    // Close catchers can be keeper-relative: rel 'keeper', dx (+ = toward off side), dy (+ = deeper behind the keeper).
    fieldSets: {
      circleR: 27.43,                 // 30-yard circle: two semicircles of 30 yd centred on each middle stump, joined by straight lines
      venueFormat: { subcontinent: 'T20', english: 'Test', aussie: 'Test', nets: 'Nets', wellington: 'Test', capetown: 'Test', dharamsala: 'Test' },
      // keeper: stands back for pace (depth behind the stumps grows with speed), up to the stumps for spin and slow bowling
      keeper: { upBelow: 22, up: { x: 0.3, dy: 0.9 }, back: [[22, 6], [28, 7], [33, 8.5], [36, 9.5], [40, 11]], backX: 0.55, upReachMul: 0.65, upDropAdd: 0.08 },
      // ^ m/s → metres behind the stumps. Keepers stand where a thin edge carries at knee-to-waist height: in this sim that is just short of
      //   the first bounce of thin edges (median 8.7 / 10.7 / 12.5 m for 30 / 37 / 42 m/s; FIELD_REF.md), so 7 / 9.5 / 11 m (real Tests: 15-20 m).
      //   Standing up (spin, slow): 0.9 m back, reflex takes only (upReachMul on the catch reach, upDropAdd on the drop chance).
      bowler: { followX: 1.6, followDy: 4.5 }, // where the bowler finishes his follow-through (off side of the danger area)
      walkIn: { ring: 4.0, deep: 3.5, close: 0 }, // metres walked in toward the striker during the run-up (visual; set spot = sim spot)
      minGap: { any: 1.5, outfield: 4.0, official: 3.0 }, // no overlaps: fielder-fielder, non-close pairs, fielders vs umpires/non-striker
      kindSkill: { close: 1.2, ring: 1.05, deep: 0.9, keeper: 1.4 },
      skill: { 'first slip': 1.3, 'second slip': 1.25, 'third slip': 1.2, slip: 1.25, gully: 1.2, 'short leg': 1.1, 'silly point': 1.1, 'leg slip': 1.15,
        'backward point': 1.15, 'cover point': 1.15, 'extra cover': 1.1, 'square leg': 0.95, 'backward square leg': 0.95, 'short fine leg': 0.95,
        'short third man': 0.95, 'long-off': 0.95, 'long-on': 0.95, 'deep midwicket': 0.95, 'deep square leg': 0.9, 'deep cover': 0.95, 'deep point': 0.9 },
      backersKeeperEnd: ['fine leg', 'short fine leg', 'first slip', 'slip', 'leg slip', 'third man', 'short third man', 'square leg', 'backward square leg', 'deep square leg'],
      backersBowlerEnd: ['bowler', 'mid-on', 'mid-off', 'long-on', 'long-off'],
      spots: {
        'first slip': { rel: 'keeper', dx: 1.9, dy: -0.5, kind: 'close' }, 'second slip': { rel: 'keeper', dx: 3.7, dy: -1.1, kind: 'close' },
        'third slip': { rel: 'keeper', dx: 5.5, dy: -1.8, kind: 'close' }, slip: { rel: 'keeper', dx: 1.5, dy: 0.2, kind: 'close' },
        'leg slip': { rel: 'keeper', dx: -1.8, dy: -0.2, kind: 'close' },
        gully: { a: 122, d: 14, kind: 'close' }, 'short leg': { a: -86, d: 3.8, kind: 'close' }, 'silly point': { a: 84, d: 3.6, kind: 'close' },
        point: { a: 92, d: 19 }, 'backward point': { a: 110, d: 18 }, 'cover point': { a: 72, d: 22 }, cover: { a: 58, d: 24 }, 'extra cover': { a: 40, d: 25 },
        'mid-off': { a: 13, d: 27 }, 'mid-on': { a: -13, d: 27 }, midwicket: { a: -52, d: 24 }, 'square leg': { a: -95, d: 22 },
        'backward square leg': { a: -118, d: 20 }, 'short fine leg': { a: -150, d: 17 }, 'short third man': { a: 140, d: 22 },
        'long-off': { a: 10, deep: 5 }, 'long-on': { a: -10, deep: 5 }, 'deep extra cover': { a: 42, deep: 5 }, 'deep cover': { a: 62, deep: 5 },
        'deep point': { a: 95, deep: 5 }, 'third man': { a: 142, deep: 5 }, 'fine leg': { a: -152, deep: 5 }, 'deep square leg': { a: -98, deep: 5 },
        'deep backward square leg': { a: -120, deep: 5 }, 'deep midwicket': { a: -58, deep: 5 }, 'cow corner': { a: -36, deep: 5 }
      },
      // presets: 9 fielders each (keeper + bowler are added by the layout). maxOut = T20 limit on fielders outside the circle.
      presets: {
        test_pace_attack:   { label: 'Test · pace, attacking (new ball)', format: 'Test', kind: 'pace', fielders: ['first slip', 'second slip', 'third slip', 'gully', 'point', 'cover', 'mid-off', 'mid-on', 'fine leg'] },
        test_pace_standard: { label: 'Test · pace, standard (two slips and a gully)', format: 'Test', kind: 'pace', fielders: ['first slip', 'second slip', 'gully', 'point', 'cover', 'mid-off', 'mid-on', 'square leg', 'fine leg'] },
        test_pace_medium:   { label: 'Test · medium pace, one slip', format: 'Test', kind: 'pace', fielders: ['first slip', 'point', 'cover', 'extra cover', 'mid-off', 'mid-on', 'midwicket', 'square leg', 'fine leg'] },
        test_pace_slow:     { label: 'Test · slow-medium, keeper up', format: 'Test', kind: 'pace', keeper: 'up', fielders: ['slip', 'point', 'cover', 'extra cover', 'mid-off', 'mid-on', 'midwicket', 'square leg', 'fine leg'] },
        test_offspin:       { label: 'Test · off-spin', format: 'Test', kind: 'spin', fielders: ['slip', 'short leg', 'silly point', 'cover', 'mid-off', 'mid-on', 'midwicket', 'backward square leg', 'long-on'] },
        test_legspin:       { label: 'Test · leg-spin', format: 'Test', kind: 'spin', fielders: ['slip', 'short leg', 'point', 'cover', 'mid-off', 'mid-on', 'midwicket', 'backward square leg', 'deep cover'] },
        t20_pace_powerplay: { label: 'T20 · pace, powerplay (overs 1-6)', format: 'T20', kind: 'pace', maxOut: 2, fielders: ['first slip', 'point', 'cover', 'mid-off', 'mid-on', 'midwicket', 'backward square leg', 'third man', 'fine leg'] },
        t20_pace_middle:    { label: 'T20 · pace, middle overs', format: 'T20', kind: 'pace', maxOut: 5, fielders: ['point', 'cover', 'mid-off', 'square leg', 'third man', 'fine leg', 'deep midwicket', 'deep cover', 'long-on'] },
        t20_pace_death:     { label: 'T20 · pace, death overs (16-20)', format: 'T20', kind: 'pace', maxOut: 5, fielders: ['short fine leg', 'point', 'cover', 'midwicket', 'deep cover', 'long-off', 'long-on', 'deep midwicket', 'deep square leg'] },
        t20_spin_powerplay: { label: 'T20 · spin, powerplay', format: 'T20', kind: 'spin', maxOut: 2, fielders: ['slip', 'point', 'cover', 'mid-off', 'mid-on', 'midwicket', 'short fine leg', 'long-on', 'deep square leg'] },
        t20_spin_middle:    { label: 'T20 · spin, middle and death overs', format: 'T20', kind: 'spin', maxOut: 5, fielders: ['point', 'cover', 'mid-on', 'short fine leg', 'long-off', 'long-on', 'deep midwicket', 'deep square leg', 'deep cover'] }
      },
      // which preset: Test by bowler and conditions (quick/express: 3 slips + gully when the ball swings (venue swing >= attackSwing) or
      // fieldSit 'newball', else 2 slips + gully; medium pace: one slip; slow: keeper up); T20 by situation.
      // T20 situation: `fieldSit` ('powerplay' | 'middle' | 'death') or `fieldOver` (1-6 powerplay, 7-15 middle, 16-20 death) on the
      // config; default 'death' (a 2-over innings is a death-overs chase). Override everything with `fieldPreset` on the config.
      pick: { testAttackFrom: 33, attackSwing: 1.3, t20DefaultSit: 'death', t20OverOffset: 0 }, // t20OverOffset: added to main.js's over number (0 = overs 1-2 = powerplay; 18 = play the innings as overs 19-20, death)
      laws: { legBehindMax: 2, legSideMaxLimited: 5 } // Law 28.4 (all cricket): ≤2 on-side fielders behind the popping crease; limited overs: ≤5 on the leg side
    },
    // input
    // React scheme (shotinput.js reactFlick): draw to prepare, flick to react. A line drawn at once after touch-down is a prepared shot
    // (played on release, as Flick). A fast move from a thumb that rested restMs (within restPx) is a flick: the shot itself, its own
    // footwork; along a drawn line (within alongDeg) it plays the prepared shot now. The flick is the shot. px/s and px are CSS pixels. vTrig = thumb speed that starts the swing
    // (over the last velMs), vRest = slower than this is the thumb at rest (where the flick began), minPx = flick length before it is read,
    // frontUp = share of the flick that must point up the screen for the front foot, block = a push slower than blockVMax within
    // blockAimDeg of straight, power from powerMin at vTrig to 1 at vFull, loft above loftV (front-foot drives), hx = the weight it sets
    // v32 batting (BATTING.md 3b, sim.js "v32 batting"): the batter triggers, reads, moves his feet and swings a bat that moves through time
    // (the clips' bats, batpaths.js); the ball meets that bat. model 1 = the old contact plane. bands = the helper's assist level from which
    // each band applies (Coach, Hints, Light; below is Off). read = [delay after the release s, share of the read error]; readErr = the error
    // at share 1 (length m, line m, height m). feet = who moves the feet: 'line' (length and line), 'length' (the player's line), 'player'.
    // footV m/s; backY / frontY = the root's step back or forward (m, + toward the keeper); lineMax = the most the feet move across (m).
    // swingS = the downswing (the backlift's top to the contact frame, s); maxRate = the fastest clip rate a late swing can catch up at.
    // pull = [share of a timing error the helper takes away, within this many s]; reach = how far the hands move the bat to the ball (m).
    // blade = the sim's bat about the clip's sweet spot (m): toe and shoulder along it, half width (widen x the assist level), face and back
    // depth, the edge band. sigma = timing (s) at which the bat speed falls to 1/e (x 1 + the assist's timing). top = the backlift's top per clip
    batting: { model: 2, swingS: 0.2, maxRate: 2.4, bands: { coach: 1.4, hints: 0.9, light: 0.45 },
      read: { coach: [0.12, 0], hints: [0.15, 0.3], light: [0.18, 0.5], off: [0.2, 1] }, readErr: { len: 1.2, x: 0.03, z: 0.06 },
      feet: { coach: 'line', hints: 'line', light: 'line', off: 'line' }, know: { coach: [1, 1], hints: [0, 0.8], light: [0, 0.6], off: [0.25, 0.6] }, reread: 0.2, footV: 2.6, backY: 0.18, frontY: 0, lineMax: 0.9,
      pull: { coach: [1, 0.3], hints: [0.6, 0.12], light: [0.25, 0.08], off: [0, 0] }, reach: { coach: 0.5, hints: 0.46, light: 0.43, off: 0.41 },
      autoSwing: { coach: true }, defaultStroke: { coach: true }, trigger: { pace: [0, -0.08], spin: [0, -0.12], s: 0.15 },
      blade: { toe: 0.2, shoulder: 0.36, halfW: 0.054, widen: 0.3, face: 0.025, back: 0.045, edgeBand: 0.012 }, warp: { pre: 0.3, post: 0.2 }, sub: 6,
      input: { drawPx: 12, blockPx: 40, loftPx: 150 }, // main.js b2Intent: a slide shorter than blockPx is a block, longer than loftPx lofted (CSS px)
      sigma: 0.035, sigmaUser: 0.06, minPathDeg: -6, lead: -0.012, followEase: 0.25, lenFull: 4.5, lenShort: 7.5,
      top: { cover_drive: 0.533, straight: 0.533, ondrive: 0.5, pull: 0.533, cut: 0.533, fdef: 0.467, bdef: 0.267, slog: 0.5, hook: 0.533, bpunch: 0.367, flick: 0.367, glance: 0.5, latecut: 0.667 } },
    react: { spanMs: 12 /* reactFlick reads speeds over at least this long (DIFFICULTY.md, Touch input) */, vTrig: 450, vRest: 220, velMs: 32, gapMs: 90, minPx: 14, restMs: 150, restPx: 8, drawPx: 12, alongDeg: 30, aimSwitch: 0.5, frontUp: 0.25, blockVMax: 750, blockAimDeg: 35, blockSpeed: 0.2, powerMin: 0.45, vFull: 2600, loftV: 2300, loftRange: 1500, hxFront: 0.6, hxBack: -0.7,
      swingDur: 0.16, presetT: 0.3, switchScatter: 0.5, maxBackMs: 60 }, // v28 sim: a React swing takes swingDur s (a drag 0.18-0.36 s by power); a stance held against the flick costs switchScatter x size at contact; a flick read late is timed from its start, up to maxBackMs
    flickCtl: { windowMs: 110, vMin: 500, vFull: 2600, bend: 0.85, maxBendDeg: 70, powerAdd: 0.15, scatterPerDeg: 0.022, maxScatter: 1.3, heightShare: 0.35 }, // Flick scheme (K)
    // v20 input help per tier (shotinput.js): snapDeg = pull toward the shot's natural aim, hxMin = weight when W/S is held at release,
    // deadSpd = dead-zone at the block/attack borders, hystDeg = hysteresis vs the live preview's cell
    inputAssist: { tier: { beginner: { bendDeadDeg: 30, snapDeg: 14, lateCutBias: 12, hxMin: 1, deadSpd: 0.05, hystDeg: 4 }, intermediate: { bendDeadDeg: 26, snapDeg: 9, lateCutBias: 6, hxMin: 0.9, deadSpd: 0.04, hystDeg: 4 }, advanced: { bendDeadDeg: 20, snapDeg: 4, hxMin: 0.75, deadSpd: 0.03, hystDeg: 3 }, elite: { bendDeadDeg: 14, snapDeg: 0, hxMin: 0.6, deadSpd: 0.02, hystDeg: 3 } },
      default: { snapDeg: 9, hxMin: 0.9, deadSpd: 0.04, hystDeg: 4 }, previewTiers: ['beginner', 'intermediate', 'advanced'] },
    dragMaxPx: 160, flickPxPerS: 1400, flickRangePxPerS: 2200, flickWindowMs: 90,
    // v16 shot grammar thresholds (pace only). aimDeg: 0 straight back past bowler, 180 = toward keeper
    grammar: { defSpeedMax: 0.3, fdefBackDeg: 110, bdefFwdDeg: 55, lateCutDeg: 110, openDecay: 6, openRate: 9, openGraceS: 0.12 },
    // v26 FOOTWORK (W/S weight, A/D shuffle across the crease). hz = shuffle (-1 backed away to leg .. +1 across to off), metres = hz * shiftMax.
    // Hips (and bat face) follow the shuffle: A = open (off-side shots), D = closed (leg-side shots). openT = |hz| that counts as open/closed,
    // farT = far across / well away. Tap = stepHz; holding moves on at holdRate after holdDelayS, up to limit. moveRate = feet speed (hz/s).
    // off: where each stroke meets the ball across the line, metres from the body line (C.batX + shift); track: hands adjust this far to the line.
    // Mismatched footwork: face error faceDeg per unit beyond tolerance (need/tol by aim), bat speed loss mismatchQ per unit. Risks: cramped
    // (backed away, ball at the body, off-side shot), stretching (far across, reaching for the off side), pad trail (shuffle across = pads in line).
    // soften = share of every footwork penalty the tier assist removes (x assist level, capped 1): Beginner ~0.75, Elite ~0.08.
    footwork: { stepHz: 0.4, holdDelayS: 0.16, holdRate: 2.4, limit: 1, moveRate: 3.2, yawRate: 7, openT: 0.3, farT: 0.8, hookDeg: 110, scoopDeg: 160,
      off: { straight: 0, cover: 0.37, fcut: 0.6, ondrive: -0.33, flick: -0.42, glance: -0.72, scoop: -0.5, bpunch: 0.08, cut: 0.62, latecut: 0.62, pull: -0.45, hook: -0.45, slog: 0.6 },
      track: 0.1, faceDeg: 16, mismatchQ: 0.22, crampRoom: 0.25, crampSpan: 0.25, stretchEdge: 0.5, stretchQ: 0.15, padTrail: 0.8, softK: 0.75 },
    defence: { placeS: 0.16, lateS: 0.06, halfW: 0.24, track: 0.12, edgeAbs: 0.1, cor: 0.09, bdefLift: 0.25 },
    // v16 bats (parody brands, original liveries). Balanced: sweet x pickup x power trade-offs, all deterministic.
    batId: 'hopaburra',
    // v18 bats are physical: mass kg, balance point m from the top of the handle, sweet-spot centre m up from the toe + size (× sigma),
    // edge thickness mm, coefficient of restitution. sim.batKit derives pick-up (swing time & late-adjust cost ∝ √(moment of inertia)),
    // bat speed (∝ I^-¼), effective hitting mass at the sweet spot, exit-speed transfer, sweet height on the blade and edge width.
    batRef: { mass: 1.19, balance: 0.53, cor: 0.51, edgeMm: 40, sweetPos: 0.2, ballMass: 0.16, strikeFromHands: 0.62 },
    bats: {
      hopaburra:   { name: 'Kookalaugha Kahuna Carrot', mass: 1.18, balance: 0.53, sweetPos: 0.20, sweetSize: 1.18, edgeMm: 40, cor: 0.50, blurb: 'Big, central middle. Forgiving everywhere; a touch less ping.' },
      greynibbles: { name: 'Gray-Nuzzles Scoop Thump', mass: 1.11, balance: 0.50, sweetPos: 0.25, sweetSize: 1.0, edgeMm: 38, cor: 0.53, blurb: 'Feather pick-up, high middle: late hands, loves the back foot.' },
      mrb:         { name: 'MRB Big Dig', mass: 1.28, balance: 0.565, sweetPos: 0.15, sweetSize: 0.88, edgeMm: 44, cor: 0.52, blurb: 'Toe-heavy, low middle, massive edges. Drives fly; slow to re-aim.' } },
    timeScale: 1.0,
    maxStepsPerFrame: 24,      // catch-up cap (prevents spiral of death)
    feedbackS: 1.8
  };
  if (typeof module !== 'undefined') module.exports = CFG; else root.SCOUT_CFG = CFG;
})(this);
