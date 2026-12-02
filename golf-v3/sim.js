// Scout Golf v3 ball physics at true scale. Units: metres, seconds. Course axes: x right, y downrange, z up.
// Deterministic: fixed 120 Hz step, only + - * / and sqrt in the loop, own sin/cos (DM below), no Math.random.
// The same file runs in the browser (window.GolfSim) and on the server (require), so the replay check gets the same numbers.
(function (root) {
  // ---- deterministic math: sin/cos from a polynomial (no engine trig), so every browser and Node agree to the bit ----
  const PI = 3.141592653589793, TAU = 2 * PI;
  function msin(x) { x = x - TAU * Math.floor((x + PI) / TAU); // to -PI..PI
    let s = 1; if (x < 0) { x = -x; s = -1; } if (x > PI / 2) x = PI - x; const x2 = x * x;
    return s * x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156)))))); }
  const mcos = x => msin(x + PI / 2), rad = d => d * PI / 180;
  function mexp(x) { let k = Math.round(x / .6931471805599453), r = x - k * .6931471805599453, t = 1, s = 1; for (let i = 1; i < 18; i++) { t *= r / i; s += t; }
    while (k > 0) { s *= 2; k--; } while (k < 0) { s /= 2; k++; } return s; }
  function mlog(x) { let k = 0; while (x >= 2) { x /= 2; k++; } while (x < 1) { x *= 2; k--; } const y = (x - 1) / (x + 1), y2 = y * y; let t = y, s = 0;
    for (let i = 1; i < 40; i += 2) { s += t / i; t *= y2; } return 2 * s + k * .6931471805599453; }
  const mpow = (a, b) => a <= 0 ? 0 : mexp(b * mlog(a));
  function matan(x) { if (x < 0) return -matan(-x); if (x > 1) return PI / 2 - matan(1 / x); const k = x > .4142 ? 1 : 0, y = k ? (x - 1) / (1 + x) : x, y2 = y * y; let t = y, r = 0; for (let i = 1; i < 30; i += 2) { r += t / i * ((i >> 1) % 2 ? -1 : 1); t *= y2; } return r + (k ? PI / 4 : 0); }
  const deg = r => r * 180 / PI;
  const DM = { msin, matan, mcos, rad, PI, mexp, mlog, mpow };

  // Club table (CLUBS.md). Launch numbers: TrackMan LPGA Tour averages, used as a stand-in for a good amateur (about a 5 handicap man);
  // GW/SW/LW extrapolated. cs club speed mph, aoa attack angle, bs ball speed mph, la launch deg, rpm spin, apex m, land descent deg,
  // carry m (still air, flush). kd/kl/kw: per-club drag/lift/spin-decay trims fitted so the flight model lands on the table (carry is then pinned by the speed table).
  // v4: 4i/5i/6i/3W kd/kl refitted so ball speed and landing angle hit the table (they ran 2-5 mph hot and ~3 deg shallow); their apex then
  // sits 4-19% over the table (the 5i's 21 m apex cannot coexist with 112 mph, 45 deg and 147 m in this model; speed and landing won).
  // dif: how hard the club is to strike (mishit odds and face scatter): long irons and fairway woods are harder than wedges. SW/LW rows are extrapolated.
  const CLUBS = [
    { id: 'D',  name: 'Driver',     loft: 10.5, lie: 58,   len: 45.5,  cs: 94, aoa: 3,    bs: 140, la: 13.2, rpm: 2611, apex: 23, land: 37, carry: 199, kd: 0.91, kl: 0.88, kw: 1.5, dif: 1 },
    { id: '3W', name: '3 wood',     loft: 15,   lie: 58.5, len: 43,    cs: 90, aoa: -.9,  bs: 132, la: 11.2, rpm: 2704, apex: 21, land: 39, carry: 178, kd: 1.03, kl: 1.18, kw: 2, dif: 1.25 },
    { id: '5W', name: '5 wood',     loft: 18,   lie: 59,   len: 42,    cs: 88, aoa: -1.8, bs: 128, la: 12.1, rpm: 4501, apex: 24, land: 43, carry: 169, kd: 1.06, kl: 0.97, kw: 0, dif: 1.1 },
    { id: '4i', name: '4 iron',     loft: 21,   lie: 61,   len: 38.75, cs: 80, aoa: -1.7, bs: 116, la: 14.3, rpm: 4801, apex: 22, land: 43, carry: 155, kd: 0.99, kl: 1.02, kw: 0, dif: 1.35 },
    { id: '5i', name: '5 iron',     loft: 24,   lie: 61.5, len: 38.25, cs: 79, aoa: -1.9, bs: 112, la: 14.8, rpm: 5081, apex: 21, land: 45, carry: 147, kd: 1.02, kl: 1.14, kw: 0, dif: 1.25 },
    { id: '6i', name: '6 iron',     loft: 27,   lie: 62,   len: 37.75, cs: 78, aoa: -2.3, bs: 109, la: 17.1, rpm: 5943, apex: 23, land: 46, carry: 139, kd: 1, kl: 1.04, kw: 0, dif: 1.15 },
    { id: '7i', name: '7 iron',     loft: 31,   lie: 62.5, len: 37.25, cs: 76, aoa: -2.3, bs: 104, la: 19,   rpm: 6699, apex: 24, land: 47, carry: 129, kd: 1, kl: 1, kw: 0, dif: 1.05 },
    { id: '8i', name: '8 iron',     loft: 35,   lie: 63,   len: 36.75, cs: 74, aoa: -3.1, bs: 100, la: 20.8, rpm: 7494, apex: 23, land: 47, carry: 119, kd: 1, kl: 0.94, kw: 0, dif: 1 },
    { id: '9i', name: '9 iron',     loft: 40,   lie: 63.5, len: 36.25, cs: 72, aoa: -3.1, bs: 93,  la: 23.9, rpm: 7589, apex: 24, land: 47, carry: 109, kd: 0.97, kl: 1.03, kw: 0, dif: 0.95 },
    { id: 'PW', name: 'Pitching wedge', loft: 45, lie: 64, len: 35.75, cs: 70, aoa: -2.8, bs: 86,  la: 25.7, rpm: 8403, apex: 21, land: 48, carry: 98, kd: 0.94, kl: 0.97, kw: 0, dif: 0.9 },
    { id: 'GW', name: 'Gap wedge',  loft: 50,   lie: 64,   len: 35.5,  cs: 68, aoa: -3,   bs: 80,  la: 28,   rpm: 9000, apex: 20, land: 49, carry: 88, kd: 0.94, kl: 0.97, kw: 0, dif: 0.9 },
    { id: 'SW', name: 'Sand wedge', loft: 56,   lie: 64,   len: 35.25, cs: 66, aoa: -3.5, bs: 75,  la: 30,   rpm: 9300, apex: 18, land: 50, carry: 79, kd: 0.97, kl: 0.88, kw: 0, dif: 0.95 },
    { id: 'LW', name: 'Lob wedge',  loft: 60,   lie: 64,   len: 35,    cs: 63, aoa: -4,   bs: 70,  la: 33,   rpm: 9000, apex: 17, land: 51, carry: 68, kd: 1, kl: 0.94, kw: 0, dif: 1.05 },
    { id: 'P',  name: 'Putter',     loft: 3,    lie: 70,   len: 34,    cs: 0,  aoa: 0,    bs: 0,   la: 0,    rpm: 0,    apex: 0,  land: 0,  carry: 0 }];
  for (const c of CLUBS) if (c.carry) { c.smash = c.bs / c.cs; c.wood = c.id === 'D' || c.id[1] === 'W'; c.dl0 = (c.la - .15 * c.aoa) / .85; c.sl0 = c.dl0 - c.aoa; c.spin = c.rpm / 10000; }
  // ---- club sets (data-driven). Each set: name, rarity, look (head shape and finish per family, read by scout.js) and mods, a small bounded
  // set of gameplay modifiers on the realistic baseline above. The set id goes into every stroke of the log, so the server replay resolves the same mods.
  // To add a set: add an entry here (id: lower-case letters and dashes), give it look and mods; MODS clamps every mod to its bounds.
  // forg forgiveness (shrinks off-centre scatter, the smash loss off the sweet spot and mishit odds; < 0 = less forgiving),
  // work workability (more curve from the same shape input), spin (backspin x (1 + spin)), dist (ball speed x (1 + dist), 3% at most), feel (visual/audio only).
  const MOD_BOUNDS = { forg: [-.15, .35], work: [0, .3], spin: [-.06, .06], dist: [0, .03], feel: [0, 1] };
  const SETS = {
    starter: { name: 'Starter', rarity: 'common', mods: {},
      look: { wood: { crown: '#1E2126', sole: '#9AA0A8', face: '#2A2D33', accent: '#E8452C', metal: .55, rough: .32 }, hybrid: { crown: '#2A2E35', sole: '#9AA0A8', face: '#3A3E44', accent: '#E8452C', metal: .55, rough: .3 },
        iron: { kind: 'cavity', body: '#B9BEC6', face: '#C9CDD3', accent: '#E8452C', metal: .9, rough: .28 }, wedge: { kind: 'wedge', body: '#B4B9C0', face: '#C4C8CE', accent: '#E8452C', metal: .9, rough: .34 },
        putter: { kind: 'mallet', body: '#3A3F47', face: '#AEB3BA', accent: '#FFFFFF', metal: .7, rough: .3 }, shaft: { color: '#C8CCD2', metal: .85, rough: .25 }, grip: '#202226', longIron: 'hybrid' } },
    'tour-blade': { name: 'Tour Blade', rarity: 'rare', mods: { forg: -.1, work: .25, spin: .04, feel: .9 },
      look: { wood: { crown: '#0C0D10', sole: '#1A1C20', face: '#15171A', accent: '#C9D2DC', metal: .4, rough: .18, weave: 1 }, hybrid: { crown: '#0C0D10', sole: '#202328', face: '#15171A', accent: '#C9D2DC', metal: .5, rough: .2 },
        iron: { kind: 'blade', body: '#E6EAEF', face: '#D5D9DE', accent: '#11151A', metal: 1, rough: .08 }, wedge: { kind: 'wedge', body: '#1B1D21', face: '#2A2C30', accent: '#C9D2DC', metal: .8, rough: .22 },
        putter: { kind: 'blade', body: '#D9DDE2', face: '#C2C6CC', accent: '#11151A', metal: 1, rough: .1 }, shaft: { color: '#2B2F35', metal: .4, rough: .35 }, grip: '#0E0F11', longIron: 'iron' } },
    'gold-forged': { name: 'Gold Forged', rarity: 'legendary', mods: { forg: .25, dist: .03, spin: -.02, work: .1, feel: .7 },
      look: { wood: { crown: '#3A2A10', sole: '#D4A93A', face: '#B8902E', accent: '#F4D27A', metal: .6, rough: .2 }, hybrid: { crown: '#3A2A10', sole: '#D4A93A', face: '#B8902E', accent: '#F4D27A', metal: .7, rough: .2 },
        iron: { kind: 'cavity', body: '#D9AE45', face: '#E2BC5C', accent: '#5A3A10', metal: 1, rough: .14 }, wedge: { kind: 'wedge', body: '#CFA23C', face: '#DDB656', accent: '#5A3A10', metal: 1, rough: .18 },
        putter: { kind: 'mallet', body: '#D4A93A', face: '#E8C66A', accent: '#2A1A08', metal: 1, rough: .14 }, shaft: { color: '#E9D9A8', metal: .9, rough: .2 }, grip: '#2A1E10', longIron: 'hybrid' } } };
  const setOf = id => SETS[id] ? id : 'starter';
  // up: the set's upgrade steps as fractions (core/mm-studios-rewards.js, REWARDS.md: { dist, forg }), logged on every stroke with the set; added
  // to the set's mods, inside the same bounds. No up = the set exactly as before
  function modsFor(id, up) { const m = SETS[setOf(id)].mods, o = {}; for (const k in MOD_BOUNDS) { const [lo, hi] = MOD_BOUNDS[k]; o[k] = Math.max(lo, Math.min(hi, (+m[k] || 0) + (up ? Math.max(0, Math.min(.05, +up[k] || 0)) : 0))); } return o; }
  // flight model: drag and lift from spin ratio S = r w / v (fitted to the table, see CLUBS.md)
  const AK = .01909, RBALL = .02134, AP = [.2161, .189, 3.0478, 6.4726, .0907, .1961];
  const G = 9.81, DT = 1 / 120;
  // Ball version 2 (rules.js ballV, BALL.md; Nelson 2026-12-02: "the ball skips or over-rolls on some courses"). Version 1 is kept, bit for bit,
  // for the replays of ranked days before BALL_FROM. Three changes, all on landing and roll:
  // penCR: restitution falls with impact speed as Penner measured on turf (e = .51 - .0375 v + .000903 v^2 up to 20 m/s, then .12), scaled
  //   so a green (cr .26) is Penner's green. v1 kept ~.75 of cr at full speed, so an iron or wedge into a green popped up 0.6-1 m and a drive 2.5 m.
  // SETTLE: a bounce that leaves the ground slower than this (m/s, along the ground normal: a hop under ~20 cm) is a roll, not another hop.
  //   v1 tested only the restitution part of the rebound, so a ball with a shallow, skidding bounce made a third 10-15 cm micro-hop.
  // SLOPE_K: the slope's pull on a rolling ball off the green is 5/7 g (a rolling sphere), not .9 g, so long downhill fairway and fringe runs
  //   stop where they should. The green keeps .9 (its stimp, break and pin-hold rule are tuned on it: v5).
  // FW_DIE: the fairway takes the first skid out of a landing ball, as the green (.62) and fringe (.75) already do: a drive releases ~14 m
  //   after its hops on a flat fairway (v1 ~18 m; ~26 m from first bounce to rest, LPGA TrackMan ~25 m), links-firm fairways still run ~4 m further.
  const penCR = v => (v <= 20 ? .51 - .0375 * v + .000903 * v * v : .12) / .26, SETTLE = 2, SLOPE_K = [.9, 5 / 7], FW_DIE = .85;
  // Surfaces. Landing (v3i): cr restitution, fr turf friction, soft how deep the ball craters (Penner). Roll: mu rolling resistance x g.
  // v5: green die .62 / fringe .75 = the first metre of skid after landing on soft, receptive turf (pitches released ~3x too far).
  // Older fields kept for the HUD and other code: e bounce, keep (speed kept on a bounce), mu (rolling resistance x g), grab (how much backspin bites).
  // Lie for the next shot: pow (power kept), spin (spin kept), acc (random spread in degrees, from the shot itself, so it replays),
  // loft (extra launch degrees), max (longest club that can be used: a deep lie limits the club), label and tip for the HUD.
  const SURF = {
    tee:     { cr: .38, fr: .45, soft: .8, e: .26, keep: .62, mu: .22, grab: .6,  pow: 1,   spin: 1,   acc: 0, hops: 2,   label: 'Tee box', tip: 'A perfect lie' },
    fairway: { cr: .3, fr: .55, soft: .8, e: .26, keep: .59, mu: .28, grab: .6,  pow: 1,   spin: 1,   acc: 0, hops: 2,   label: 'Fairway', tip: 'Clean lie, full spin' },
    semi:    { cr: .3, fr: .5, soft: 1, e: .2, keep: .52, mu: .3, grab: .45, pow: .95, spin: .8,  acc: 1.2, hops: 1, die: .8, label: 'First cut', tip: 'A little less spin' },
    rough:   { cr: .18, fr: .6, soft: 1.3, e: .1, keep: .38, mu: .5, grab: .3,  pow: .85, spin: .45, acc: 2.5, hops: 0, die: .45, label: 'Rough', tip: 'Less power, the ball will not stop' },
    fescue:  { cr: .08, fr: .8, soft: 1.6, e: .05, keep: .12, mu: 1.1, grab: .1,  pow: .55, spin: .3,  acc: 6,   loft: 6, max: '7i', hops: 0, die: .2, label: 'Deep fescue', tip: 'Long grass. Wedge it out' },
    fringe:  { cr: .32, fr: .45, soft: .9, die: .75, e: .2, keep: .56, mu: .13, grab: .8, pow: 1,   spin: 1,   acc: 0,   label: 'Fringe', tip: 'Putt or chip' },
    green:   { cr: .26, fr: .6, soft: 1.1, die: .62, e: .16, keep: .45, mu: .055, grab: 1,  pow: 1,   spin: 1,   acc: 0,   label: 'Green', tip: 'Read the slope' },
    bunker:  { cr: .05, fr: .8, soft: 2, e: .02, keep: .16, mu: .8,  grab: .1,  pow: .82, spin: .7,  acc: 1.5, loft: 2, hops: 0, die: .06, label: 'Fairway bunker', tip: 'Firm sand: an iron can reach' },
    pot:     { cr: .04, fr: .9, soft: 2.2, e: .02, keep: .08, mu: 1.2, grab: .1,  pow: .6,  spin: .6,  acc: 2,   loft: 9, max: '9i', hops: 0, die: .1, label: 'Pot bunker', tip: 'Steep face. Get it out' },
    waste:   { cr: .25, fr: .55, soft: .7, e: .12, keep: .46, mu: .38, grab: .2,  pow: .9,  spin: .6,  acc: 2,   label: 'Waste area', tip: 'Sandy scrub, the ball runs' },
    path:    { cr: .6, fr: .35, soft: .1, e: .45, keep: .86, mu: .1, grab: .15, pow: .95, spin: .5,  acc: 1, hops: 3,   label: 'Cart path', tip: 'Hard ground, big bounces' },
    water:   { label: 'Water' }, ob: { label: 'Out of bounds' } };
  const windAt = (w, z) => { const k = .45 + .55 * Math.min(1, Math.max(0, z) / 25); return [w[0] * k, w[1] * k]; };
  // wind response, calibrated (v4) to TrackMan's 10 mph tables: head/tail on the aim line x WA, crosswind x WC (the raw model drifted
  // ~25% too far side-on, and the low-spin driver shrugged off a headwind). Split along the aim line with the deterministic trig.
  const WA = { D: 2.1, '3W': 1.8, '5W': 1.5 }, WC = .8;
  function windSplit(w, club, sa, ca) { const ga = WA[club.id] || 1, al = w[0] * sa + w[1] * ca, cx = w[0] - al * sa, cy = w[1] - al * ca; return [sa * al * ga + cx * WC, ca * al * ga + cy * WC]; }
  // a fixed hash of the shot numbers gives the spread, so the same input always does the same thing
  function u01(a, b, c, d) { let h = 2166136261 ^ Math.round(a * 1000); for (const v of [b, c, d]) h = Math.imul(h ^ Math.round(v * 1000), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  const clubIndex = id => CLUBS.findIndex(c => c.id === id), WEDGE = { PW: 1, GW: 1, SW: 1, LW: 1 };
  // the lie within a surface, fixed by where the ball sits (same spot = same lie, so the replay agrees): a flier in the rough (grass
  // trapped behind the ball: less spin, runs long), a plugged ball in sand (dug in: weak, low, little spin). Wedges cut through, no flier.
  // lv: the lie version (rules.js liesV). 1 = the old lie (every ranked day before LIES_FROM). 2 = the lie at the ball (LIES.md, swing-lie
  // 2026-11-16): more kinds, each with its own effect (LIES below), and the slope at the ball read on its own (strike). The odds: LIE_ODDS,
  // [kind, share] in order from one fixed number per 5 cm spot; the rest of the share is a clean lie (''). In the rough a clean lie is the
  // ball sitting down in the grass: the rough's own numbers (SURF.rough), so it has no kind of its own
  const LIE_ODDS = { fairway: [['down', .07], ['divot', .05]], semi: [['flier', .15], ['down', .15]], rough: [['flier', .3], ['buried', .2]],
    bunker: [['egg', .18], ['plugged', .12]], pot: [['egg', .25], ['plugged', .2]], waste: [['bare', .5]], path: [['bare', 1]] };
  // the effect of each kind on the strike, on top of the surface (SURF): smash = ball speed, spin = backspin, la = launch (degrees),
  // acc = extra direction spread (degrees, +/-). wedge 0: a wedge cuts through the grass, so the kind does nothing to it
  const LIES = {
    flier:   { smash: 1.02, spin: .55, la: 1,  acc: 0,   wedge: 0 },  // sitting up: grass between the face and the ball, it knuckles out and runs
    down:    { smash: .97,  spin: .85, la: 0,  acc: .8 },             // sitting down in a fairway or the first cut: a little less power and spin
    divot:   { smash: .95,  spin: .8,  la: -2, acc: 1.2 },            // in an old divot: hit down on it, it comes out low
    buried:  { smash: .9,   spin: .65, la: 0,  acc: 2 },            // buried in the rough: the grass grabs the club
    egg:     { smash: .9,   spin: .5,  la: -1, acc: 1 },              // a fried egg: the ball sits in its own crater, it comes out with little spin
    plugged: { smash: .72,  spin: .35, la: -3, acc: 0 },              // plugged: dug in, weak, low and hot-running (the old numbers)
    bare:    { smash: .98,  spin: 1,   la: -2, acc: 1 } };            // bare, hard ground: a tight lie, it comes out low
  function lieKind(lie, ball, lv) {
    if (lv === 2) { const T = LIE_ODDS[lie]; if (!T) return ''; let u = u01(Math.round(ball[0] * 20), Math.round(ball[1] * 20), 41, 47);
      for (const [k, s] of T) { if (u < s) return k; u -= s; } return ''; }
    const u = u01(Math.round(ball[0] * 20), Math.round(ball[1] * 20), 41, 43);
    if (lie === 'rough' || lie === 'semi') return u < (lie === 'rough' ? .35 : .15) ? 'flier' : '';
    if (lie === 'bunker' || lie === 'pot') return u < (lie === 'pot' ? .3 : .15) ? 'plugged' : '';
    return ''; }
  // the slope at the ball, lie version 2 (st.up, st.side from rules.js slopeAt, read at most SLOPE_MAX each way): ball above the feet
  // (side > 0) pulls the start line left, below the feet pushes it right, more for a lofted club; uphill (up > 0) launches higher and
  // carries shorter; downhill launches lower with less spin, so it runs. All in degrees of start line, degrees of launch and shares
  const SLOPE_MAX = .15, SLOPE = { side: 6, sideLoft: .6, la: 30, upPow: .5, downSpin: 1.5 };
  function slopeFx(club, st) { const c = v => Math.max(-SLOPE_MAX, Math.min(SLOPE_MAX, +v || 0)), up = c(st && st.up), side = c(st && st.side);
    return { dir: -side * (SLOPE.side + club.loft * SLOPE.sideLoft), la: up * SLOPE.la, smash: up > 0 ? 1 - up * SLOPE.upPow : 1, spin: up < 0 ? 1 + up * SLOPE.downSpin : 1, up, side }; }
  function allowed(id, lie) { const m = (SURF[lie] || {}).max; return !m || clubIndex(id) >= clubIndex(m) || id === 'P'; }
  // ---- club vs lie fit (clubs version 2, rules.js clubsV / CLUBS_FROM; version 1 = none, so every older ranked day replays exactly) ----
  // On top of the surface (SURF): pow = club speed kept, dif = x the club's strike difficulty (mishit odds and scatter), fat = added fat
  // chance. A driver is a tee club: off the deck it is hard to strike, from the rough or sand it is weak and wild. The long woods choke in
  // the rough (the 5 wood's shallow sole is the rough club). The sand and lob wedges' bounce glides through sand: more speed kept, no extra fat.
  const FIT = {
    D:  { fairway: [.94, 1.5, 0], semi: [.92, 1.6, .02], rough: [.86, 1.8, .1], fescue: [.8, 2, .15], bunker: [.78, 2, .2], pot: [.7, 2, .25], waste: [.9, 1.4, .05], path: [.94, 1.3, 0], fringe: [.9, 1.4, 0] },
    '3W': { semi: [.97, 1.1, 0], rough: [.9, 1.3, .04], fescue: [.8, 1.5, .08], bunker: [.82, 1.5, .1], pot: [.7, 1.6, .15], waste: [.96, 1.1, 0] },
    '5W': { rough: [.96, 1.1, 0], fescue: [.88, 1.3, .04], bunker: [.9, 1.3, .05], pot: [.8, 1.4, .08] },
    '4i': { rough: [.97, 1.1, 0], bunker: [.98, 1.05, 0] },
    GW: { bunker: [1, 1, -.03], pot: [1, 1, -.03] },
    SW: { bunker: [1.1, .8, -.1], pot: [1.15, .8, -.1], rough: [1, .9, 0], fescue: [1.04, .9, 0] },
    LW: { bunker: [1.06, .85, -.08], pot: [1.1, .85, -.08], rough: [1, .9, 0], fescue: [1.03, .9, 0] } };
  const FIT0 = { pow: 1, dif: 1, fat: 0 };
  function clubFit(id, lie, cv) { const r = cv === 2 && FIT[id] && FIT[id][lie]; return r ? { pow: r[0], dif: r[1], fat: r[2] } : FIT0; }

  function speedFor(c, p) { if (p < 0) return c.spd[-1 - p]; if (!c.spd || c.spd.length < 21) return 1; const f = Math.max(0, Math.min(1, p)) * 20, i = Math.min(19, Math.floor(f)), u = f - i; return c.spd[i] * (1 - u) + c.spd[i + 1] * u; }
  // ---- the strike: impact -> face/path (D-plane) -> launch. st = resolved gesture { path, q, sx, sy, fight } (swing.js); flush when calm ----
  // n(): a fixed pseudo-normal from the shot numbers, so the same input always strikes the same spot
  function strike(club, p, sx, sy, lie, st, seed, flush, lk, M, lv, cv) {
    M = M || modsFor('starter'); const F = clubFit(club.id, lie, cv), v2 = lv === 2, SF = v2 && st && !flush ? slopeFx(club, st) : null; const fg = 1 - M.forg, wk = 1 + M.work;
    const L = SURF[lie] || SURF.rough, q = flush || !st ? 1 : st.q == null ? 1 : st.q, bad = Math.min(1, (1 - q) * (club.dif || 1) * F.dif * fg);
    const n = k => (u01(seed, k, 1, 2) + u01(seed, k, 3, 4) + u01(seed, k, 5, 6) - 1.5) * 1.41, uu = k => u01(seed, k, 7, 8);
    const fr = speedFor(club, p), cs = club.cs * fr * L.pow * F.pow;                                // same fraction of pullback = same fraction of carry
    const path = (st ? Math.max(-12, Math.min(12, st.path * .3 * wk)) : 0) + (flush ? 0 : (1 + bad * 3) * n(4));        // club path, deg (+ in-to-out), plus swing-to-swing scatter
    const ftp = sx * .45 * wk + (flush ? 0 : (.8 + bad * 4) * n(3));                    // face to path from the strike shape (sx < 0 = draw), plus face scatter                                                                      // face to path from the strike shape (sx < 0 = draw = face closed to path)
    const sig = flush ? 0 : (3 + bad * 13) * fg, ix = sig * n(1) + (st && st.fight ? st.fight * 6 : 0), iz = sig * .7 * n(2) + sy * .4;  // impact mm: toe +, high +
    let smash = club.smash * (1 + M.dist) * (1 - .0005 * fg * (ix * ix + iz * iz * 1.6)) * (L.pow < 1 ? .98 : 1);
    let dl = club.dl0 + sy * .6 + iz * (club.wood ? .12 : .06) + (L.loft || 0);                    // dynamic loft; vertical gear: high on the face launches higher
    // attack angle from the swing: in-to-out swings are shallower (more up), out-to-in ones steeper (D-plane), and a poor strike gets steep and chopping
    let aoa = club.aoa + (st && !flush ? Math.max(-4, Math.min(4, (st.path || 0) * .12)) - bad * 3 : 0) + (st && st.up && !v2 ? st.up * 20 : 0);   // v2: the slope is read in slopeFx only
    let sl = dl - aoa, fq = fr / (club.spd && club.spd.length > 20 ? club.spd[20] : 1), rpm = club.rpm * (sl / club.sl0) * (club.wood ? fq : mpow(fq, .55)) - iz * (club.wood ? 60 : 25);           // spin from spin loft and speed; high strikes spin less. v5: a part iron/wedge keeps more spin (speed^.55: you open the face and nip it), so pitches check instead of skating
        // ball above the feet (side > 0) points a lofted face left of the club path; below, right (lie-angle effect, grows with loft)
    const lieFace = !v2 && st && st.side ? -deg(matan(st.side * msin(rad(dl)))) : 0;   // v2: the slope is read on its own (slopeFx, below)
    let la = dl * .85 + aoa * .15, face = path + ftp + lieFace, fs = Math.max(.68, .88 - club.loft * .003), dir = face * fs + path * (1 - fs);
    let tilt = -deg(matan(rad(ftp) / Math.max(.05, rad(sl)))) + ix * (club.wood ? .8 : .15);          // D-plane axis tilt (+ = draw) plus gear effect (toe = draw)
    dir += ix * (club.wood ? .08 : .02);                                                              // gear effect: a toe strike twists the face open (starts right) while its spin draws it back
    rpm *= L.spin * (1 + M.spin); if (lie === 'rough' || lie === 'semi' || lie === 'fescue') la += 1;              // grass between face and ball: a flyer (less spin)
    const wedge = club.id === 'PW' || club.id === 'GW' || club.id === 'SW' || club.id === 'LW';
    if (!v2) { if (lk === 'flier' && !wedge) { rpm *= .55; la += 1; smash *= 1.02; }               // flier: knuckles out with little spin and runs
      if (lk === 'plugged') { smash *= .72; rpm *= .35; la -= 3; } }                               // plugged: you dig it out, it comes out low and hot-running
    else { const K = LIES[lk]; if (K && !(K.wedge === 0 && wedge)) { smash *= K.smash; rpm *= K.spin; la += K.la; }   // v2: the lie kind (LIES)
      if (SF) { dir += SF.dir; la += SF.la; smash *= SF.smash; rpm *= SF.spin; } }                 // v2: the slope at the ball
    const punch = !club.wood && !wedge && sy <= -6; if (punch) { la -= 3; dl -= 3; rpm *= .8; smash *= .97; }   // punch (low strike, hands ahead): under the branches
    let out = 'flush'; if (!flush) { const u = uu(9), sand = lie === 'bunker' || lie === 'pot', pf = Math.max(0, bad * .35 + (sand ? .12 : lie === 'rough' ? .04 : 0) + F.fat * (F.fat > 0 ? 1 : bad * 2 > 1 ? 1 : bad * 2)), pt = bad * .3, pk = bad > .5 ? (bad - .5) * .3 : 0, ps = bad > .6 && !club.wood ? (bad - .6) * .15 : 0;
      if (u < ps) { out = 'shank'; dir += 30 + 10 * uu(10); smash *= .5; rpm *= .7; }
      else if (u < ps + pk) { out = 'top'; la = 1.5 + uu(11) * 2; smash *= .55; rpm = 1200; }
      else if (u < ps + pk + pf) { out = 'fat'; smash *= .62 + .2 * uu(12); rpm *= 1.05; la += 1.5; }
      else if (u < ps + pk + pf + pt) { out = 'thin'; la *= .62; rpm *= .6; smash *= .92; }
      else if (Math.abs(ix) > 12 || Math.abs(iz) > 9) out = Math.abs(ix) > 12 ? (ix > 0 ? 'toe' : 'heel') : (iz > 0 ? 'high' : 'low');
      else if (bad > .03) out = 'solid'; }
    const v = Math.max(.5, cs * smash * .44704);
    return { v, la, dir, rpm: Math.max(300, rpm), tilt: Math.max(-40, Math.min(40, tilt)), out, ix, iz, smash, cs, face, path, dl, top: out === 'top' ? .8 : out === 'thin' ? .3 : 0, lk: lk || '', punch, slope: SF ? { up: SF.up, side: SF.side, dir: SF.dir, la: SF.la } : undefined };
  }
  // set mods on the putter (v4, small on purpose): forgiveness shrinks toe/heel scatter (x 1 - .4 forg) and the pace lost off-centre
  // (x 1 - .5 forg); a Tour Blade (forg -.1) is ~4% twitchier, Gold Forged (.25) ~10% steadier. Nothing changes a pure stroke.
  // putter strike: face angle at impact sets about 90% of the start line, path the rest; toe/heel strikes twist the face and lose pace.
  // A smooth, straight stroke (q 1, path 0) is near perfect; scatter grows as the stroke wobbles. calm/still = the aim guide: perfect.
  function putter(st, flush, seed, M) {
    if (flush || !st) return { dir: 0, k: 1, face: 0, path: 0, ix: 0, out: 'flush', v: 0, la: 0, rpm: 0, tilt: 0, smash: 1, cs: 0 };
    const pf = 1 - .4 * ((M && M.forg) || 0), bad = (1 - (st.q == null ? 1 : st.q)) * pf, n = k => (u01(seed, k, 1, 2) + u01(seed, k, 3, 4) + u01(seed, k, 5, 6) - 1.5) * 1.41;
    const path = (st.path || 0) * .15, ix = (2 + bad * 9) * pf * n(1), face = path * .5 + (.35 + bad * 2.5) * n(2) + ix * .04;   // toe (+) opens it a touch
    const k = 1 - .0007 * (1 - .5 * ((M && M.forg) || 0)) * ix * ix + (.012 + bad * .04) * n(3);                                                       // off-centre: less pace, plus pace scatter
    return { dir: face * .9 + path * .1, k: Math.max(.7, k), face, path, ix, iz: 0, out: Math.abs(ix) > 8 ? (ix > 0 ? 'toe' : 'heel') : bad > .2 ? 'shaky' : 'pure', v: 0, la: 0, rpm: 0, tilt: 0, smash: k, cs: 0 }; }
  // ball flight: drag + Magnus lift about a tilted spin axis, wind as relative air. Returns nothing; steps the state in place.
  let aT = NaN, aC = 1, aS = 0; // swing-engine-perf: aero's last tilt and its cos and sin (the tilt holds for a whole flight between bounces)
  function aero(c, s, w, vx, vy, vz, wspin, tilt, acc) {
    const rx = vx - w[0], ry = vy - w[1], rz = vz, sp = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1e-6, h = Math.sqrt(rx * rx + ry * ry) || 1e-6, S = RBALL * Math.max(0, wspin) / sp;
    const cd = (AP[0] + AP[1] * S + AP[5] * Math.max(0, 1 - sp / 50)) * (c.kd || 1), cl = AP[2] * S / (1 + AP[3] * S) * (c.kl || 1);
    if (!Object.is(tilt, aT)) { aT = tilt; aC = mcos(rad(tilt)); aS = msin(rad(tilt)); } const ct = aC, st = aS, axx = ry / h * ct, axy = -rx / h * ct, axz = st;
    let lx = axy * rz - axz * ry, ly = axz * rx - axx * rz, lz = axx * ry - axy * rx; const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1e-6;
    const kd = AK * cd * sp, kl = AK * cl * sp * sp / ll;
    acc[0] = -kd * rx + kl * lx; acc[1] = -kd * ry + kl * ly; acc[2] = -G - kd * rz + kl * lz; }
  // one shot. hole: { h, surf, grad, normal, treesNear, inBounds, inCup, cup, green:{speed, grain} }
  // o: { lie, still (no wind, no spread: the aim guide), puttMax, ms (swipe time: a rushed swipe spreads more), clubV (2 = the club vs lie fit),
  // kind (the lie kind, overriding the one at the ball: the auto club's flat-ground carry only; never set on a stroke) }
  function shoot(hole, ball, aimDeg, club, p, sx, sy, wind, o = {}) {
    if (typeof club === 'string') club = CLUBS[clubIndex(club)];
    const lie = o.lie || hole.surf(ball[0], ball[1]), trace = [], out = { trace, landings: [], club: club.id, lie }; if (o.noPin) out.noPin = true;
    let x = ball[0], y = ball[1], z = hole.h(x, y) + .03;
    if (club.id === 'P') { const mu = greenMu(hole), d0 = p * p * (o.puttMax || 12); out.carry = 0; // push speed = ball speed, so pace is a distance squared
      const pl = putter(o.strike, o.still || o.calm, aimDeg * 7 + p * 13 + ball[0] * 3 + ball[1], modsFor(o.set, o.up)); out.launch = pl; const pa = rad(90 - aimDeg - pl.dir);
      out.bv = o.ballV === 1 ? 1 : 2; return roll(hole, x, y, mcos(pa), msin(pa), puttV(d0, mu) * pl.k, out); } // putt power = roll distance on a flat green
    const L = SURF[lie] || SURF.rough, flush = !!(o.still || o.calm), lv = o.lieV === 2 ? 2 : 1, lk = o.kind != null ? o.kind : lieKind(lie, ball, lv), Ln = strike(club, p, sx, sy, lie, o.strike, aimDeg * 7 + p * 13 + ball[0] * 3 + ball[1] + sx * 5 + sy * 11, flush, lk, modsFor(o.set, o.up), lv, o.clubV === 2 ? 2 : 1); out.lieKind = lk; // o.lieV: rules.js liesV (1 when absent: the old lie)
    out.launch = Ln; const bv = out.bv = o.ballV === 1 ? 1 : 2; // o.ballV: the ball version (rules.js ballV); 2 unless told 1
    let spread = 0; if (!flush) { const K = lv === 2 && LIES[lk], acc = (L.acc || 0) + (o.ms && o.ms < 140 ? 2 : 0) + (o.acc || 0) * (o.strike ? .4 : 1) + (K && !(K.wedge === 0 && WEDGE[club.id]) ? K.acc : 0); spread = (u01(aimDeg, p, sx * 7 + sy, ball[0] * 3 + ball[1]) * 2 - 1) * acc; }
    const a = rad(aimDeg + Ln.dir + spread), lr = rad(Ln.la), ca = mcos(lr);
    let vx = msin(a) * ca * Ln.v, vy = mcos(a) * ca * Ln.v, vz = msin(lr) * Ln.v, wsp = Ln.rpm * PI / 30, tilt = Ln.tilt, spin = Ln.rpm / 10000;
    const wsa = msin(rad(aimDeg)), wca = mcos(rad(aimDeg)); let lastTree = null, inTree = [], lastDry = [x, y], t = 0, n = 0, bounces = 0, carry = null, apex = 0; const A = [0, 0, 0], w = [0, 0], wga = WA[club.id] || 1;
    while (t < 20) {
      t += DT; n++; const g0 = hole.h(x, y); if (o.still) { w[0] = 0; w[1] = 0; } else { const k = .45 + .55 * Math.min(1, Math.max(0, z - g0) / 25), wx = wind[0] * k, wy = wind[1] * k, al = wx * wsa + wy * wca, cx = wx - al * wsa, cy = wy - al * wca; w[0] = wsa * al * wga + cx * WC; w[1] = wca * al * wga + cy * WC; } // swing-engine-perf: windAt + windSplit in place (no two arrays a step), the same sums
      aero(club, null, w, vx, vy, vz, wsp, tilt, A);
      vx += A[0] * DT; vy += A[1] * DT; vz += A[2] * DT; x += vx * DT; y += vy * DT; z += vz * DT; wsp *= 1 - AP[4] * (club.kw == null ? 1 : club.kw) * DT; spin = wsp * 30 / PI / 10000;
      if (n % 2 === 0) trace.push([x, y, z, t]); if (z - g0 > apex) apex = z - g0;
      if (!hole.inBounds(x, y)) { out.ob = true; break; }
      let g = hole.h(x, y), s = hole.surf(x, y); if (s !== 'water') lastDry = [x, y];
      if (s === 'ob') { out.ob = true; break; }
      // a tree hits once as the ball comes into it: not again while the ball is still inside it (v5e: in two overlapping crowns it hit A,
      // then B, then A, ... every step, and hung in the air until the 20 s cap), and never the last tree hit
      const T = hole.treesNear(x, y), now = []; let hit = null;
      for (let i = 0; i < T.length; i++) { const tr = T[i], k = treeHit(hole, tr, x, y, z); if (!k) continue; now.push(tr); if (!hit && tr !== lastTree && inTree.indexOf(tr) < 0) hit = [tr, k]; }
      inTree = now;
      if (hit) { const k = hit[1]; lastTree = hit[0]; out.tree = true; wsp *= .2; spin *= .2; tilt = 0;
        if (k.trunk) { const vn = vx * k.nx + vy * k.ny; if (vn < 0) { vx -= 1.45 * vn * k.nx; vy -= 1.45 * vn * k.ny; } vx *= .6; vy *= .6; vz *= .6; } // off the trunk
        else { vx *= .18; vy *= .18; vz = vz > 0 ? vz * .15 : vz * .4; } } // into the leaves: it loses its pace and drops out
      if (!o.noPin && !out.pin && hole.cup) { // the flagstick (in): r 1.27 cm, true scale, 2.13 m tall; swept test over the step so a fast ball cannot tunnel through
        const sx0 = x - vx * DT - hole.cup[0], sy0 = y - vy * DT - hole.cup[1], ddx = vx * DT, ddy = vy * DT, dd = ddx * ddx + ddy * ddy, tt = dd > 0 ? Math.max(0, Math.min(1, -(sx0 * ddx + sy0 * ddy) / dd)) : 1;
        const px = sx0 + ddx * tt, py = sy0 + ddy * tt, pd = Math.sqrt(px * px + py * py);
        if (pd < PIN + RB && z - hole.h(hole.cup[0], hole.cup[1]) < 2.13 && pd > 1e-6) { x = hole.cup[0] + px; y = hole.cup[1] + py; const nx = px / pd, ny = py / pd, vn = vx * nx + vy * ny;
          if (vn < 0) { out.pin = true; const tx = vx - vn * nx, ty = vy - vn * ny; vx = tx * .7 - .3 * vn * nx; vy = ty * .7 - .3 * vn * ny; vz *= .75; wsp *= .3; } /* fibreglass pin: e .3 normal, glancing hits keep most of their speed */ } }
      // the ground: a falling ball lands; a rising ball lands too when the ground rises faster into its path (v5e: a bank, or the face of a
      // green or a pot, that it used to pass through), so it meets the face on its true normal
      const nf = z <= g && vz >= 0 ? hole.normal(x, y) : null, face = !!nf && vx * nf[0] + vy * nf[1] + vz * nf[2] < 0;
      if (face) { // back along the step to where the ball met the face (a pot wall rises up to .6 m in one step), and trace that point
        const x0 = x - vx * DT, y0 = y - vy * DT, z0 = z - vz * DT; let a = 0, b = 1;
        if (z0 > hole.h(x0, y0)) for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (z0 + vz * DT * m > hole.h(x0 + vx * DT * m, y0 + vy * DT * m)) a = m; else b = m; } else b = 0;
        x = x0 + vx * DT * b; y = y0 + vy * DT * b; z = z0 + vz * DT * b; g = hole.h(x, y); s = hole.surf(x, y); if (n % 2 === 0) trace[trace.length - 1] = [x, y, z, t]; }
      if (z <= g && (vz < 0 || face)) {
        if (s === 'water') { out.water = true; out.entry = lastDry.slice(); out.drop = backOff(hole, lastDry, ball); break; } // entry: the last point over dry ground (rules.js v9 drops)
        if (carry == null) { carry = Math.sqrt((x - ball[0]) ** 2 + (y - ball[1]) ** 2); out.land = deg(matan(-vz / (Math.sqrt(vx * vx + vy * vy) || 1e-6))); out.flightT = t; }
        out.landings.push([x, y, s]); bounces++; const S = SURF[s] || SURF.rough, nn = hole.normal(x, y);
        // landing (Penner-style): the ball craters into soft turf, which tilts the contact plane back toward it; restitution on the
        // (tilted) normal, then turf friction acts on the slip of the contact point (forward speed + backspin), capped at rolling.
        // Enough backspin on a steep landing reverses the ball (it checks or zips back); a low runner just rolls on.
        let ux = nn[0] * .5, uy = nn[1] * .5, uz = nn[2] * .5 + .5; { const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul; }
        const vh = Math.sqrt(vx * vx + vy * vy) || 1e-9, hx = vx / vh, hy = vy / vh, vtot = Math.sqrt(vx * vx + vy * vy + vz * vz), th = deg(matan(-vz / vh));
        const tc = rad(Math.min(25, 15.4 * (S.soft == null ? 1 : S.soft) * (vtot / 18.6) * (Math.max(0, th) / 44.4))), ct = mcos(tc), stc = msin(tc);
        ux = ux * ct - hx * stc; uy = uy * ct - hy * stc; uz = uz * ct; { const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul; }
        if (face && vx * ux + vy * uy + vz * uz >= 0) { ux = nn[0]; uy = nn[1]; uz = nn[2]; } // into a face: the softened plane would face away from it
        const vn = vx * ux + vy * uy + vz * uz, tx0 = vx - vn * ux, ty0 = vy - vn * uy, tz0 = vz - vn * uz, vt = Math.sqrt(tx0 * tx0 + ty0 * ty0 + tz0 * tz0) || 1e-9;
        const ex = tx0 / vt, ey = ty0 / vt, ez = tz0 / vt, cr = (S.cr == null ? .3 : S.cr) * (bv === 2 ? penCR(vtot) : 1 - Math.min(.5, -vn / 60));
        const wb = wsp * mcos(rad(tilt)), slip = vt + RBALL * wb, J = Math.min((S.fr == null ? .5 : S.fr) * (1 + cr) * -vn, slip * 2 / 7);
        const vt2 = vt - J, wb2 = wb - 2.5 * J / RBALL, vn2 = -cr * vn;
        vx = ex * vt2 + ux * vn2; vy = ey * vt2 + uy * vn2; vz = ez * vt2 + uz * vn2; z = g + .01; wsp = wb2; tilt = 0; spin = wb2 * 30 / PI / 10000;
        if (bounces === 1) out.check = vt2 < 0 ? 'back' : vt2 < vt * .35 ? 'check' : '';
        if (vn2 < 1.1 || (bv === 2 && vx * nn[0] + vy * nn[1] + vz * nn[2] < SETTLE) || bounces >= (S.hops == null ? 1 : S.hops) + 1 || s === 'fescue' || s === 'pot' || s === 'bunker') { trace.push([x, y, g, t]); out.carry = carry; out.apex = apex;
          // settle: any slip left is taken out by the turf; the ball then rolls at (5/7 v - 2/7 r w) along its line, backwards if negative
          const hv = Math.sqrt(vx * vx + vy * vy) || 1e-9, along = vx * ex + vy * ey, vr = (5 * along - 2 * RBALL * wb2) / 7, sg = vr < 0 ? -1 : 1, die = bv === 2 && s === 'fairway' ? FW_DIE : S.die || 1;
          const dx = ex, dy = ey, dl = Math.sqrt(dx * dx + dy * dy) || 1e-9;
          return roll(hole, x, y, dx / dl * sg, dy / dl * sg, Math.abs(vr) * die * (hv > 0 ? 1 : 1), out); }
      }
    }
    out.end = out.drop || [x, y]; out.carry = carry || 0; out.apex = apex; return out;
  }
  // greens (v5): stimp per course and speed. Club greens 9-10, links-firm Saltmarsh a touch quicker, Heron about 9. The ball also
  // dies at the end (rolling friction rises up to x(1 + GE) below GV m/s: the grass grabs a slow ball) instead of gliding at constant
  // friction. mu is solved from the stimp: a ball off the ramp at 1.83 m/s rolls stimp feet on the flat with this exact model.
  // Before v5: constant mu .045 / .055 / .068 = stimp 12.4 / 10.2 / 8.2 and a long, icy glide.
  const GE = .8, GV = .6, STIMP = { scout: { slow: 9, medium: 9.5, fast: 10 }, saltmarsh: { slow: 9.5, medium: 10, fast: 10.5 }, heron: { slow: 8.5, medium: 9, fast: 9.3 }, alpine: { slow: 9, medium: 9.8, fast: 10.4 } };
  const GLOW = (() => { const c = 1 + GE, b = GE / GV; return c / (b * b) * mlog(c) - GV / b; })();      // v dv / a over 0..GV, times mu G
  const muForStimp = ft => ((1.83 * 1.83 - GV * GV) / 2 + GLOW) / (G * ft / 3.28084);
  const stimpOf = hole => { const sp = (hole.green && hole.green.speed) || 'medium', T = STIMP[(hole.spec && hole.spec.course) || 'scout'] || STIMP.scout; return T[sp === 'normal' ? 'medium' : sp] || T.medium; };
  const greenMu = hole => muForStimp(stimpOf(hole));
  const dyingK = sp => sp < GV ? 1 + GE * (1 - sp / GV) : 1;
  // launch speed that rolls d metres on a flat green with the dying friction above (exact for the model, so p^2 x puttMax still = metres)
  function puttV(d, mu) { const mg = mu * G, lo = GLOW / mg; if (d >= lo) return Math.sqrt(GV * GV + 2 * mg * (d - lo));
    let a = 0, z = GV; for (let i = 0; i < 40; i++) { const m = (a + z) / 2, c = 1 + GE, b = GE / GV, dm = (-m / b - c / (b * b) * mlog((c - b * m) / c)) / mg; if (dm > d) z = m; else a = m; } return (a + z) / 2; }
  function backOff(hole, p, from) { let x = p[0], y = p[1]; const dx = from[0] - x, dy = from[1] - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    // walk back toward where it came from to dry, playable ground (v4: up to 400 m, and never onto OB or back into water: a long carry
    // over a big lake used to run out of steps and drop the ball in the water). Fails safe to the spot the stroke was played from.
    // v6 relief: on a hole with big relief the drop is never on a face steeper than 45 % (a cliff or a gorge wall above the water)
    const rel = !!(hole.spec && hole.spec.relief), bad = (x, y) => !hole.inBounds(x, y) || hole.surf(x, y) === 'water' || hole.surf(x, y) === 'ob' || (rel && (q => q[0] * q[0] + q[1] * q[1])(hole.grad(x, y)) > .2025);
    for (let i = 0; i < 400 && bad(x, y); i++) { x += dx / d; y += dy / d; }
    const q = [x + dx / d * 2, y + dy / d * 2]; return !bad(q[0], q[1]) ? q : !bad(x, y) ? [x, y] : [from[0], from[1]]; }
  // the cup at true scale: 108 mm hole (RC), 42.67 mm ball (RB), 1-inch flagstick. No attraction and no capture radius: the ball rolls at
  // constant green friction until its centre is over the hole, then nothing holds it up and it falls freely while it keeps going.
  // When the centre reaches the far edge: dropped a full ball radius = it hits the cup wall below the rim, holed; dropped a bit =
  // it strikes the far lip, losing pace and deflecting round the rim (a lip-out, or a horseshoe on an off-centre line), and a slow
  // enough rim hit rattles in; hardly dropped = it hops over. A centred ball holes up to ~1.63 m/s (Holmes 1991); an off-centre one
  // has a shorter chord over the hole, so less time to fall and a lower capture speed.
  const RC = .054, RB = .02134, PIN = .0127;
  function roll(hole, x, y, ux, uy, v, out) {
    // every trace point carries its sim time [x, y, z, t] so playback runs at true speed however densely it is sampled
    const t0 = out.trace.length ? out.trace[out.trace.length - 1][3] || 0 : 0;
    let vx = ux * v, vy = uy * v, t = 0, n = 0; const gm = greenMu(hole), grain = (hole.green && hole.green.grain) || [0, 0], c = hole.cup;
    while (t < 40) {
      t += DT; n++; const s = hole.surf(x, y);
      if (s === 'water') { out.water = true; out.entry = n > 1 ? [x - vx * DT, y - vy * DT] : [x, y]; out.drop = backOff(hole, [x, y], out.trace[0] || [x, y]); break; } // entry: the step before the water
      if (!hole.inBounds(x, y) || s === 'ob') { out.ob = true; break; }
      const sp = Math.sqrt(vx * vx + vy * vy);
      const S = SURF[s] || SURF.rough, gr = hole.grad(x, y);
      const mu0 = s === 'green' ? gm : s === 'fairway' && hole.spec && hole.spec.firm ? S.mu * hole.spec.firm : S.mu; // v8: firm links fairways run (spec.firm, Saltmarsh v2 only)
      const sk = s === 'green' ? .9 : SLOPE_K[out.bv === 2 ? 1 : 0]; let ax = -G * gr[0] * sk, ay = -G * gr[1] * sk;
      if (s === 'green') { ax += grain[0] * .12; ay += grain[1] * .12; } // grain: the ball drifts with the grass
      // rolling friction; on the green it rises as the ball dies (v5), except where the slope beats static friction (the ball must still run off a steep pin spot)
      const mu = s === 'green' && ax * ax + ay * ay <= (mu0 * G * 1.2) ** 2 ? mu0 * dyingK(sp) : mu0;
      // Coulomb friction, clamped (v4): when one step of friction would reverse the ball it stops instead; it then stays put unless the
      // slope (and grain) beats static friction. Before, a slow ball on a high-friction lie (rough, fescue, sand) flipped direction every
      // step forever and never went under the stop speed: a stuck, jittering ball until the 40 s limit.
      if (sp <= mu * G * DT) { const ag = Math.sqrt(ax * ax + ay * ay); if (ag <= mu0 * G * 1.2) break; if (sp > 1e-4) { ax -= mu * G * vx / sp; ay -= mu * G * vy / sp; } else { ax -= mu * G * ax / ag; ay -= mu * G * ay / ag; } }
      else if (sp > 1e-4) { ax -= mu * G * vx / sp; ay -= mu * G * vy / sp; }
      const cx = x - c[0], cy = y - c[1], cd = Math.sqrt(cx * cx + cy * cy);
      // a slight lip: the rim edge is worn round, so a dying ball whose centre just reaches the edge topples over it (<= 4 mm)
      const Re = RC + (sp < .4 ? .004 * (1 - sp / .4) : 0);
      if (cd < Re && sp > 1e-6) { // the centre is over the hole: work out the whole pass exactly (straight chord, free fall), so the
        // result does not depend on where the 120 Hz step happened to land
        const ux2 = vx / sp, uy2 = vy / sp, along = -(cx * ux2 + cy * uy2), off = cx * uy2 - cy * ux2, half = Math.sqrt(Math.max(0, Re * Re - off * off));
        const tov = 2 * half / sp, fall = .5 * G * tov * tov; out.cupHit = (out.cupHit || 0) + 1; // the time from the near edge to the far edge
        if (!out.noPin && Math.abs(off) < PIN + RB) { out.pinRoll = true; // the flagstick is in and the line meets it
          if (sp < 1.6) { out.holed = true; out.cupV = sp; x = c[0]; y = c[1]; break; } // it stops the ball, which drops
          const hit = along - Math.sqrt(Math.max(0, (PIN + RB) ** 2 - off * off)), ox = x + ux2 * hit - c[0], oy = y + uy2 * hit - c[1], ol = Math.sqrt(ox * ox + oy * oy) || 1, pnx = ox / ol, pny = oy / ol, vn = vx * pnx + vy * pny; // too firm: it rattles off the pin and out
          vx = (vx - vn * pnx) * .5 - .35 * vn * pnx; vy = (vy - vn * pny) * .5 - .35 * vn * pny; x = c[0] + pnx * (RC + .004); y = c[1] + pny * (RC + .004); continue; }
        if (fall >= RB || sp < .05) { out.holed = true; out.cupV = sp; x = c[0]; y = c[1]; break; }
        const exx = x + ux2 * (along + half), exy = y + uy2 * (along + half), nx = (exx - c[0]) / Re, ny = (exy - c[1]) / Re, vn = vx * nx + vy * ny, tx = vx - vn * nx, ty = vy - vn * ny, tl = Math.sqrt(tx * tx + ty * ty);
        if (fall > RB * .35) { // struck the far lip: the deeper it dropped, the more pace it loses
          const sp2 = sp * (1 - .8 * (fall / RB));
          if (sp2 < .2 && tl < sp * .7) { out.holed = true; out.rattle = true; out.cupV = sp; x = c[0]; y = c[1]; break; } // rattles in
          const bias = tl / sp, sd = tx * ny - ty * nx >= 0 ? 1 : -1; // swings round the rim to the side it came in off-line
          const ex = nx * .45 + (-ny * sd) * .9 * Math.max(.3, bias), ey = ny * .45 + (nx * sd) * .9 * Math.max(.3, bias), el = Math.sqrt(ex * ex + ey * ey);
          out.lip = bias > .5 ? 'horseshoe' : 'lip'; vx = ex / el * sp2; vy = ey / el * sp2; }
        else { vx *= .93; vy *= .93; out.lip = 'over'; } // too fast: it hops the hole
        x = c[0] + nx * (RC + .004); y = c[1] + ny * (RC + .004); out.trace.push([exx, exy, hole.h(exx, exy) - fall, t0 + t]); continue; }
      if (sp < .04 && Math.sqrt(gr[0] * gr[0] + gr[1] * gr[1]) < mu * 1.2) break;
      vx += ax * DT; vy += ay * DT; x += vx * DT; y += vy * DT; if (n % 2 === 0) out.trace.push([x, y, hole.h(x, y), t0 + t]);
    }
    out.trace.push([x, y, hole.h(x, y), t0 + t]); out.end = out.drop || [x, y]; if (out.carry == null) out.carry = 0; return out;
  }
  // tree collider = the drawn tree (world.js): trunk r .34 up to .28 h; crown cones r 1.15 w over .2-.8 h and r .8 w over .555-1.005 h
  function treeHit(hole, tr, x, y, z) { const dx = x - tr[0], dy = y - tr[1], d2 = dx * dx + dy * dy, w = tr[2] * 1.15 + .1; if (d2 > w * w) return null;
    const f = (z - hole.h(tr[0], tr[1])) / tr[3]; if (f < 0 || f > 1.005) return null; const d = Math.sqrt(d2) || 1e-6;
    if (f < .28 && d < .34 + .03) return { trunk: 1, nx: dx / d, ny: dy / d };
    if (tr[4] === 1 || tr[4] === 2) { if (f < .45 && d < (tr[4] === 2 ? .2 : .32) + .03) return { trunk: 1, nx: dx / d, ny: dy / d };   // broadleaf / birch: ellipsoid crown, f .26-.98
      const e = (d / (tr[2] * (tr[4] === 2 ? .8 : 1.1))) ** 2 + ((f - .62) / .36) ** 2; return e < .81 ? { trunk: 0 } : null; }
    let r = 0; if (f >= .2 && f <= .8) r = tr[2] * 1.15 * (.8 - f) / .6; if (f >= .555) r = Math.max(r, tr[2] * .8 * (1.005 - f) / .45);
    return d < r * .9 ? { trunk: 0 } : null; } // .9: the cone's outer facets are thin needles, the ball clips through the very edge
  // launch speed per club, so a full stock strike carries club.carry in still air on flat ground
  const FLAT = { h: () => 0, surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] };
  // power: a speed fraction per club so that a flush strike at pullback fraction p carries p x the club's table carry (21 points)
  for (const c of CLUBS) if (c.carry) { c.spd = []; for (let k = 0; k <= 20; k++) { const want = c.carry * Math.max(.04, k / 20); let lo = .05, hi = 1.3;
      for (let i = 0; i < 26; i++) { c.spd[k] = (lo + hi) / 2; const r = shoot(FLAT, [0, 0], 0, c, -1 - k, 0, 0, [0, 0], { still: true, lie: 'fairway' }); if (r.carry > want) hi = c.spd[k]; else lo = c.spd[k]; } c.spd[k] = Math.round(c.spd[k] * 1e5) / 1e5; } }
  function suggest(dist, lie) { if (lie === 'green' || (lie === 'fringe' && dist < 14)) return 'P'; const L = CLUBS.filter(c => c.carry && allowed(c.id, lie)), pw = (SURF[lie] || {}).pow || 1;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].carry * pw >= dist * .97) return L[i].id; return L[0].id === 'D' && lie !== 'tee' ? '3W' : L[0].id; }
  // ---- the auto club (v7, game.js; never a stroke: rules.js keeps suggest for a bad club in a log). The club whose full, flush carry in
  // these conditions covers the plays-like distance: the lie and its kind (flier, plugged ...), the club fit (o.clubV), the wind along the
  // shot (o.wind, o.aim) and the elevation (o.dz, playsLike). Carries come from this sim on flat ground, cached. Never the driver off the
  // tee; no long wood out of the rough or sand when a shorter club is near; the sand wedge for a greenside bunker shot.
  const PICKC = {}, AUTO_SKIP = { semi: { D: 1 }, rough: { D: 1, '3W': 1 }, fescue: { D: 1, '3W': 1, '5W': 1 }, bunker: { D: 1, '3W': 1, '5W': 1 }, pot: { D: 1, '3W': 1, '5W': 1 } };
  function carryIn(id, lie, o = {}) { const w = o.wind || [0, 0], a = o.aim || 0, k = [id, lie, o.kind || '', o.clubV === 2 ? 2 : 1, o.set || '', Math.round(w[0] * 2), Math.round(w[1] * 2), Math.round(a / 5)].join('|');
    if (PICKC[k] != null) return PICKC[k]; const c = CLUBS[clubIndex(id)]; if (!c || !c.carry) return 0;
    const r = shoot(FLAT, [0, 0], Math.round(a / 5) * 5, c, 1, 0, 0, [Math.round(w[0] * 2) / 2, Math.round(w[1] * 2) / 2], { calm: true, lie, kind: o.kind || '', lieV: 2, clubV: o.clubV, set: o.set });
    return PICKC[k] = r.carry || 0; }
  function pick(dist, lie, o = {}) { if (lie === 'green' || (lie === 'fringe' && dist < 14)) return 'P';
    const sk = AUTO_SKIP[lie] || {}; let L = CLUBS.filter(c => c.carry && allowed(c.id, lie) && !(c.id === 'D' && lie !== 'tee'));
    const want = c => o.dz ? playsLike(c.id, dist, o.dz) : dist, reach = c => carryIn(c.id, lie, o) >= want(c) * .97;
    if ((lie === 'bunker' || lie === 'pot') && allowed('SW', lie) && want(CLUBS[clubIndex('SW')]) <= 45) return 'SW';
    for (let i = L.length - 1; i >= 0; i--) if (reach(L[i])) { if (sk[L[i].id]) { const j = L.findIndex(c => !sk[c.id]); if (j >= 0) return L[j].id; } return L[i].id; }
    const j = L.findIndex(c => !sk[c.id]); return (j >= 0 ? L[j] : L[0]).id; }
  // v6 elevation 'plays like' (the aim label, the auto club and the solver; never a stroke): how many metres of flat carry one metre of drop
  // or climb is worth for a club, from this sim itself: a flush, still-air full strike onto a ramp that falls 40 m (or climbs 20 m) over the
  // club's carry. A drop is worth more for a long club (shallow landing) than for a wedge (steep landing).
  const ELEV = {};
  function elevK(id) { if (ELEV[id]) return ELEV[id]; const c = CLUBS[clubIndex(id)]; if (!c || !c.carry) return ELEV[id] = [0, 0];
    const ramp = dz => { const k = dz / c.carry, l = Math.sqrt(1 + k * k), on = y => y > 0 && y < c.carry; return { h: (x, y) => dz * Math.max(0, Math.min(1, y / c.carry)), surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false,
      normal: (x, y) => on(y) ? [0, -k / l, 1 / l] : [0, 0, 1], grad: (x, y) => on(y) ? [0, k] : [0, 0], cup: [0, 1e9] }; };
    const carry = dz => shoot(ramp(dz), [0, 0], 0, c, 1, 0, 0, [0, 0], { still: true, lie: 'fairway' }).carry;
    const c0 = carry(0); return ELEV[id] = [(carry(-40) - c0) / 40, (c0 - carry(20)) / 20]; }
  // the flat distance that needs the same club and strike as d metres to a point dz metres higher (+) or lower (-)
  const playsLike = (id, d, dz) => { const k = elevK(id); return d + dz * (dz < 0 ? k[0] : k[1]); };
  const API = { SETS, MOD_BOUNDS, modsFor, setOf, CLUBS, SURF, DM, shoot, strike, lieKind, LIES, LIE_ODDS, SLOPE, SLOPE_MAX, slopeFx, speedFor, AP, suggest, pick, carryIn, clubFit, FIT, allowed, clubIndex, u01, treeHit, RC, RB, greenMu, stimpOf, puttV, muForStimp, elevK, playsLike };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
