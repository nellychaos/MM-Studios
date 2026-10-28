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
  // dif: how hard the club is to strike (mishit odds and face scatter): long irons and fairway woods are harder than wedges. SW/LW rows are extrapolated.
  const CLUBS = [
    { id: 'D',  name: 'Driver',     loft: 10.5, lie: 58,   len: 45.5,  cs: 94, aoa: 3,    bs: 140, la: 13.2, rpm: 2611, apex: 23, land: 37, carry: 199, kd: 0.91, kl: 0.88, kw: 1.5, dif: 1 },
    { id: '3W', name: '3 wood',     loft: 15,   lie: 58.5, len: 43,    cs: 90, aoa: -.9,  bs: 132, la: 11.2, rpm: 2704, apex: 21, land: 39, carry: 178, kd: 1.06, kl: 1.12, kw: 1.5, dif: 1.25 },
    { id: '5W', name: '5 wood',     loft: 18,   lie: 59,   len: 42,    cs: 88, aoa: -1.8, bs: 128, la: 12.1, rpm: 4501, apex: 24, land: 43, carry: 169, kd: 1.06, kl: 0.97, kw: 0, dif: 1.1 },
    { id: '4i', name: '4 iron',     loft: 21,   lie: 61,   len: 38.75, cs: 80, aoa: -1.7, bs: 116, la: 14.3, rpm: 4801, apex: 22, land: 43, carry: 155, kd: 1.04, kl: 0.92, kw: 0, dif: 1.35 },
    { id: '5i', name: '5 iron',     loft: 24,   lie: 61.5, len: 38.25, cs: 79, aoa: -1.9, bs: 112, la: 14.8, rpm: 5081, apex: 21, land: 45, carry: 147, kd: 1.03, kl: 0.94, kw: 0, dif: 1.25 },
    { id: '6i', name: '6 iron',     loft: 27,   lie: 62,   len: 37.75, cs: 78, aoa: -2.3, bs: 109, la: 17.1, rpm: 5943, apex: 23, land: 46, carry: 139, kd: 1.02, kl: 0.97, kw: 0, dif: 1.15 },
    { id: '7i', name: '7 iron',     loft: 31,   lie: 62.5, len: 37.25, cs: 76, aoa: -2.3, bs: 104, la: 19,   rpm: 6699, apex: 24, land: 47, carry: 129, kd: 1, kl: 1, kw: 0, dif: 1.05 },
    { id: '8i', name: '8 iron',     loft: 35,   lie: 63,   len: 36.75, cs: 74, aoa: -3.1, bs: 100, la: 20.8, rpm: 7494, apex: 23, land: 47, carry: 119, kd: 1, kl: 0.94, kw: 0, dif: 1 },
    { id: '9i', name: '9 iron',     loft: 40,   lie: 63.5, len: 36.25, cs: 72, aoa: -3.1, bs: 93,  la: 23.9, rpm: 7589, apex: 24, land: 47, carry: 109, kd: 0.97, kl: 1.03, kw: 0, dif: 0.95 },
    { id: 'PW', name: 'Pitching wedge', loft: 45, lie: 64, len: 35.75, cs: 70, aoa: -2.8, bs: 86,  la: 25.7, rpm: 8403, apex: 21, land: 48, carry: 98, kd: 0.94, kl: 0.97, kw: 0, dif: 0.9 },
    { id: 'GW', name: 'Gap wedge',  loft: 50,   lie: 64,   len: 35.5,  cs: 68, aoa: -3,   bs: 80,  la: 28,   rpm: 9000, apex: 20, land: 49, carry: 88, kd: 0.94, kl: 0.97, kw: 0, dif: 0.9 },
    { id: 'SW', name: 'Sand wedge', loft: 56,   lie: 64,   len: 35.25, cs: 66, aoa: -3.5, bs: 75,  la: 30,   rpm: 9300, apex: 18, land: 50, carry: 79, kd: 0.97, kl: 0.88, kw: 0, dif: 0.95 },
    { id: 'LW', name: 'Lob wedge',  loft: 60,   lie: 64,   len: 35,    cs: 63, aoa: -4,   bs: 70,  la: 33,   rpm: 9000, apex: 17, land: 51, carry: 68, kd: 1, kl: 0.94, kw: 0, dif: 1.05 },
    { id: 'P',  name: 'Putter',     loft: 3,    lie: 70,   len: 34,    cs: 0,  aoa: 0,    bs: 0,   la: 0,    rpm: 0,    apex: 0,  land: 0,  carry: 0 }];
  for (const c of CLUBS) if (c.carry) { c.smash = c.bs / c.cs; c.wood = c.id === 'D' || c.id[1] === 'W'; c.dl0 = (c.la - .15 * c.aoa) / .85; c.sl0 = c.dl0 - c.aoa; c.spin = c.rpm / 10000; }
  // flight model: drag and lift from spin ratio S = r w / v (fitted to the table, see CLUBS.md)
  const AK = .01909, RBALL = .02134, AP = [.2161, .189, 3.0478, 6.4726, .0907, .1961];
  const G = 9.81, DT = 1 / 120;
  // Surfaces. Landing (v3i): cr restitution, fr turf friction, soft how deep the ball craters (Penner). Roll: mu rolling resistance x g.
  // Older fields kept for the HUD and other code: e bounce, keep (speed kept on a bounce), mu (rolling resistance x g), grab (how much backspin bites).
  // Lie for the next shot: pow (power kept), spin (spin kept), acc (random spread in degrees, from the shot itself, so it replays),
  // loft (extra launch degrees), max (longest club that can be used: a deep lie limits the club), label and tip for the HUD.
  const SURF = {
    tee:     { cr: .38, fr: .45, soft: .8, e: .26, keep: .62, mu: .22, grab: .6,  pow: 1,   spin: 1,   acc: 0, hops: 2,   label: 'Tee box', tip: 'A perfect lie' },
    fairway: { cr: .3, fr: .55, soft: .8, e: .26, keep: .59, mu: .28, grab: .6,  pow: 1,   spin: 1,   acc: 0, hops: 2,   label: 'Fairway', tip: 'Clean lie, full spin' },
    semi:    { cr: .3, fr: .5, soft: 1, e: .2, keep: .52, mu: .3, grab: .45, pow: .95, spin: .8,  acc: 1.2, hops: 1, die: .8, label: 'First cut', tip: 'A little less spin' },
    rough:   { cr: .18, fr: .6, soft: 1.3, e: .1, keep: .38, mu: .5, grab: .3,  pow: .85, spin: .45, acc: 2.5, hops: 0, die: .45, label: 'Rough', tip: 'Less power, the ball will not stop' },
    fescue:  { cr: .08, fr: .8, soft: 1.6, e: .05, keep: .12, mu: 1.1, grab: .1,  pow: .55, spin: .3,  acc: 6,   loft: 6, max: '7i', hops: 0, die: .2, label: 'Deep fescue', tip: 'Long grass. Wedge it out' },
    fringe:  { cr: .32, fr: .45, soft: .9, e: .2, keep: .56, mu: .13, grab: .8, pow: 1,   spin: 1,   acc: 0,   label: 'Fringe', tip: 'Putt or chip' },
    green:   { cr: .3, fr: .5, soft: 1, e: .16, keep: .45, mu: .055, grab: 1,  pow: 1,   spin: 1,   acc: 0,   label: 'Green', tip: 'Read the slope' },
    bunker:  { cr: .05, fr: .8, soft: 2, e: .02, keep: .16, mu: .8,  grab: .1,  pow: .82, spin: .7,  acc: 1.5, loft: 2, hops: 0, die: .06, label: 'Fairway bunker', tip: 'Firm sand: an iron can reach' },
    pot:     { cr: .04, fr: .9, soft: 2.2, e: .02, keep: .08, mu: 1.2, grab: .1,  pow: .6,  spin: .6,  acc: 2,   loft: 9, max: '9i', hops: 0, die: .1, label: 'Pot bunker', tip: 'Steep face. Get it out' },
    waste:   { cr: .25, fr: .55, soft: .7, e: .12, keep: .46, mu: .38, grab: .2,  pow: .9,  spin: .6,  acc: 2,   label: 'Waste area', tip: 'Sandy scrub, the ball runs' },
    path:    { cr: .6, fr: .35, soft: .1, e: .45, keep: .86, mu: .1, grab: .15, pow: .95, spin: .5,  acc: 1, hops: 3,   label: 'Cart path', tip: 'Hard ground, big bounces' },
    water:   { label: 'Water' }, ob: { label: 'Out of bounds' } };
  const windAt = (w, z) => { const k = .45 + .55 * Math.min(1, Math.max(0, z) / 25); return [w[0] * k, w[1] * k]; };
  // a fixed hash of the shot numbers gives the spread, so the same input always does the same thing
  function u01(a, b, c, d) { let h = 2166136261 ^ Math.round(a * 1000); for (const v of [b, c, d]) h = Math.imul(h ^ Math.round(v * 1000), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  const clubIndex = id => CLUBS.findIndex(c => c.id === id);
  // the lie within a surface, fixed by where the ball sits (same spot = same lie, so the replay agrees): a flier in the rough (grass
  // trapped behind the ball: less spin, runs long), a plugged ball in sand (dug in: weak, low, little spin). Wedges cut through, no flier.
  function lieKind(lie, ball) { const u = u01(Math.round(ball[0] * 20), Math.round(ball[1] * 20), 41, 43);
    if (lie === 'rough' || lie === 'semi') return u < (lie === 'rough' ? .35 : .15) ? 'flier' : '';
    if (lie === 'bunker' || lie === 'pot') return u < (lie === 'pot' ? .3 : .15) ? 'plugged' : '';
    return ''; }
  function allowed(id, lie) { const m = (SURF[lie] || {}).max; return !m || clubIndex(id) >= clubIndex(m) || id === 'P'; }

  function speedFor(c, p) { if (p < 0) return c.spd[-1 - p]; if (!c.spd || c.spd.length < 21) return 1; const f = Math.max(0, Math.min(1, p)) * 20, i = Math.min(19, Math.floor(f)), u = f - i; return c.spd[i] * (1 - u) + c.spd[i + 1] * u; }
  // ---- the strike: impact -> face/path (D-plane) -> launch. st = resolved gesture { path, q, sx, sy, fight } (swing.js); flush when calm ----
  // n(): a fixed pseudo-normal from the shot numbers, so the same input always strikes the same spot
  function strike(club, p, sx, sy, lie, st, seed, flush, lk) {
    const L = SURF[lie] || SURF.rough, q = flush || !st ? 1 : st.q == null ? 1 : st.q, bad = Math.min(1, (1 - q) * (club.dif || 1));
    const n = k => (u01(seed, k, 1, 2) + u01(seed, k, 3, 4) + u01(seed, k, 5, 6) - 1.5) * 1.41, uu = k => u01(seed, k, 7, 8);
    const fr = speedFor(club, p), cs = club.cs * fr * L.pow;                                // same fraction of pullback = same fraction of carry
    const path = (st ? Math.max(-12, Math.min(12, st.path * .3)) : 0) + (flush ? 0 : (1 + bad * 3) * n(4));        // club path, deg (+ in-to-out), plus swing-to-swing scatter
    const ftp = sx * .45 + (flush ? 0 : (.8 + bad * 4) * n(3));                    // face to path from the strike shape (sx < 0 = draw), plus face scatter                                                                      // face to path from the strike shape (sx < 0 = draw = face closed to path)
    const sig = flush ? 0 : 3 + bad * 13, ix = sig * n(1) + (st && st.fight ? st.fight * 6 : 0), iz = sig * .7 * n(2) + sy * .4;  // impact mm: toe +, high +
    let smash = club.smash * (1 - .0005 * (ix * ix + iz * iz * 1.6)) * (L.pow < 1 ? .98 : 1);
    let dl = club.dl0 + sy * .6 + iz * (club.wood ? .12 : .06) + (L.loft || 0);                    // dynamic loft; vertical gear: high on the face launches higher
    // attack angle from the swing: in-to-out swings are shallower (more up), out-to-in ones steeper (D-plane), and a poor strike gets steep and chopping
    let aoa = club.aoa + (st && !flush ? Math.max(-4, Math.min(4, (st.path || 0) * .12)) - bad * 3 : 0) + (st && st.up ? st.up * 20 : 0);
    let sl = dl - aoa, rpm = club.rpm * (sl / club.sl0) * fr / (club.spd && club.spd.length > 20 ? club.spd[20] : 1) - iz * (club.wood ? 60 : 25);           // spin from spin loft and speed; high strikes spin less
        // ball above the feet (side > 0) points a lofted face left of the club path; below, right (lie-angle effect, grows with loft)
    const lieFace = st && st.side ? -deg(matan(st.side * msin(rad(dl)))) : 0;
    let la = dl * .85 + aoa * .15, face = path + ftp + lieFace, dir = face * (club.wood ? .85 : .8) + path * (club.wood ? .15 : .2);
    let tilt = -deg(matan(rad(ftp) / Math.max(.05, rad(sl)))) + ix * (club.wood ? .8 : .15);          // D-plane axis tilt (+ = draw) plus gear effect (toe = draw)
    dir -= ix * (club.wood ? .1 : .03);
    rpm *= L.spin; if (lie === 'rough' || lie === 'semi' || lie === 'fescue') la += 1;              // grass between face and ball: a flyer (less spin)
    const wedge = club.id === 'PW' || club.id === 'GW' || club.id === 'SW' || club.id === 'LW';
    if (lk === 'flier' && !wedge) { rpm *= .55; la += 1; smash *= 1.02; }                       // flier: knuckles out with little spin and runs
    if (lk === 'plugged') { smash *= .72; rpm *= .35; la -= 3; }                                   // plugged: you dig it out, it comes out low and hot-running
    const punch = !club.wood && !wedge && sy <= -6; if (punch) { la -= 3; dl -= 3; rpm *= .8; smash *= .97; }   // punch (low strike, hands ahead): under the branches
    let out = 'flush'; if (!flush) { const u = uu(9), sand = lie === 'bunker' || lie === 'pot', pf = bad * .35 + (sand ? .12 : lie === 'rough' ? .04 : 0), pt = bad * .3, pk = bad > .5 ? (bad - .5) * .3 : 0, ps = bad > .6 && !club.wood ? (bad - .6) * .15 : 0;
      if (u < ps) { out = 'shank'; dir += 30 + 10 * uu(10); smash *= .5; rpm *= .7; }
      else if (u < ps + pk) { out = 'top'; la = 1.5 + uu(11) * 2; smash *= .55; rpm = 1200; }
      else if (u < ps + pk + pf) { out = 'fat'; smash *= .62 + .2 * uu(12); rpm *= 1.05; la += 1.5; }
      else if (u < ps + pk + pf + pt) { out = 'thin'; la *= .62; rpm *= .6; smash *= .92; }
      else if (Math.abs(ix) > 12 || Math.abs(iz) > 9) out = Math.abs(ix) > 12 ? (ix > 0 ? 'toe' : 'heel') : (iz > 0 ? 'high' : 'low');
      else if (bad > .03) out = 'solid'; }
    const v = Math.max(.5, cs * smash * .44704);
    return { v, la, dir, rpm: Math.max(300, rpm), tilt: Math.max(-40, Math.min(40, tilt)), out, ix, iz, smash, cs, face, path, dl, top: out === 'top' ? .8 : out === 'thin' ? .3 : 0, lk: lk || '', punch };
  }
  // putter strike: face angle at impact sets about 90% of the start line, path the rest; toe/heel strikes twist the face and lose pace.
  // A smooth, straight stroke (q 1, path 0) is near perfect; scatter grows as the stroke wobbles. calm/still = the aim guide: perfect.
  function putter(st, flush, seed) {
    if (flush || !st) return { dir: 0, k: 1, face: 0, path: 0, ix: 0, out: 'flush', v: 0, la: 0, rpm: 0, tilt: 0, smash: 1, cs: 0 };
    const bad = 1 - (st.q == null ? 1 : st.q), n = k => (u01(seed, k, 1, 2) + u01(seed, k, 3, 4) + u01(seed, k, 5, 6) - 1.5) * 1.41;
    const path = (st.path || 0) * .15, ix = (2 + bad * 9) * n(1), face = path * .5 + (.35 + bad * 2.5) * n(2) + ix * .04;   // toe (+) opens it a touch
    const k = 1 - .0007 * ix * ix + (.012 + bad * .04) * n(3);                                                       // off-centre: less pace, plus pace scatter
    return { dir: face * .9 + path * .1, k: Math.max(.7, k), face, path, ix, iz: 0, out: Math.abs(ix) > 8 ? (ix > 0 ? 'toe' : 'heel') : bad > .2 ? 'shaky' : 'pure', v: 0, la: 0, rpm: 0, tilt: 0, smash: k, cs: 0 }; }
  // ball flight: drag + Magnus lift about a tilted spin axis, wind as relative air. Returns nothing; steps the state in place.
  function aero(c, s, w, vx, vy, vz, wspin, tilt, acc) {
    const rx = vx - w[0], ry = vy - w[1], rz = vz, sp = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1e-6, h = Math.sqrt(rx * rx + ry * ry) || 1e-6, S = RBALL * Math.max(0, wspin) / sp;
    const cd = (AP[0] + AP[1] * S + AP[5] * Math.max(0, 1 - sp / 50)) * (c.kd || 1), cl = AP[2] * S / (1 + AP[3] * S) * (c.kl || 1);
    const ct = mcos(rad(tilt)), st = msin(rad(tilt)), axx = ry / h * ct, axy = -rx / h * ct, axz = st;
    let lx = axy * rz - axz * ry, ly = axz * rx - axx * rz, lz = axx * ry - axy * rx; const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1e-6;
    const kd = AK * cd * sp, kl = AK * cl * sp * sp / ll;
    acc[0] = -kd * rx + kl * lx; acc[1] = -kd * ry + kl * ly; acc[2] = -G - kd * rz + kl * lz; }
  // one shot. hole: { h, surf, grad, normal, treesNear, inBounds, inCup, cup, green:{speed, grain} }
  // o: { lie, still (no wind, no spread: the aim guide), puttMax, ms (swipe time: a rushed swipe spreads more) }
  function shoot(hole, ball, aimDeg, club, p, sx, sy, wind, o = {}) {
    if (typeof club === 'string') club = CLUBS[clubIndex(club)];
    const lie = o.lie || hole.surf(ball[0], ball[1]), trace = [], out = { trace, landings: [], club: club.id, lie }; if (o.noPin) out.noPin = true;
    let x = ball[0], y = ball[1], z = hole.h(x, y) + .03;
    if (club.id === 'P') { const mu = greenMu(hole), d0 = p * p * (o.puttMax || 12); out.carry = 0; // push speed = ball speed, so pace is a distance squared
      const pl = putter(o.strike, o.still || o.calm, aimDeg * 7 + p * 13 + ball[0] * 3 + ball[1]); out.launch = pl; const pa = rad(90 - aimDeg - pl.dir);
      return roll(hole, x, y, mcos(pa), msin(pa), Math.sqrt(2 * mu * G * d0) * pl.k, out); } // putt power = roll distance on a flat green
    const L = SURF[lie] || SURF.rough, flush = !!(o.still || o.calm), lk = lieKind(lie, ball), Ln = strike(club, p, sx, sy, lie, o.strike, aimDeg * 7 + p * 13 + ball[0] * 3 + ball[1] + sx * 5 + sy * 11, flush, lk); out.lieKind = lk;
    out.launch = Ln;
    let spread = 0; if (!flush) { const acc = (L.acc || 0) + (o.ms && o.ms < 140 ? 2 : 0) + (o.acc || 0) * (o.strike ? .4 : 1); spread = (u01(aimDeg, p, sx * 7 + sy, ball[0] * 3 + ball[1]) * 2 - 1) * acc; }
    const a = rad(aimDeg + Ln.dir + spread), lr = rad(Ln.la), ca = mcos(lr);
    let vx = msin(a) * ca * Ln.v, vy = mcos(a) * ca * Ln.v, vz = msin(lr) * Ln.v, wsp = Ln.rpm * PI / 30, tilt = Ln.tilt, spin = Ln.rpm / 10000;
    let lastTree = null, lastDry = [x, y], t = 0, n = 0, bounces = 0, carry = null, apex = 0; const A = [0, 0, 0];
    while (t < 20) {
      t += DT; n++; const g0 = hole.h(x, y), w = o.still ? [0, 0] : windAt(wind, z - g0);
      aero(club, null, w, vx, vy, vz, wsp, tilt, A);
      vx += A[0] * DT; vy += A[1] * DT; vz += A[2] * DT; x += vx * DT; y += vy * DT; z += vz * DT; wsp *= 1 - AP[4] * (club.kw == null ? 1 : club.kw) * DT; spin = wsp * 30 / PI / 10000;
      if (n % 2 === 0) trace.push([x, y, z]); if (z - g0 > apex) apex = z - g0;
      if (!hole.inBounds(x, y)) { out.ob = true; break; }
      const g = hole.h(x, y), s = hole.surf(x, y); if (s !== 'water') lastDry = [x, y];
      if (s === 'ob') { out.ob = true; break; }
      const T = hole.treesNear(x, y); for (let i = 0; i < T.length; i++) { const tr = T[i]; if (tr === lastTree) continue; const k = treeHit(hole, tr, x, y, z); if (!k) continue;
        lastTree = tr; out.tree = true; wsp *= .2; spin *= .2; tilt = 0;
        if (k.trunk) { const vn = vx * k.nx + vy * k.ny; if (vn < 0) { vx -= 1.45 * vn * k.nx; vy -= 1.45 * vn * k.ny; } vx *= .6; vy *= .6; vz *= .6; } // off the trunk
        else { vx *= .18; vy *= .18; vz = vz > 0 ? vz * .15 : vz * .4; } // into the leaves: it loses its pace and drops out
        break; }
      if (!o.noPin && !out.pin && hole.cup) { // the flagstick (in): r 1.27 cm at the cup scale, 2.13 m tall; swept test over the step so a fast ball cannot tunnel through
        const sx0 = x - vx * DT - hole.cup[0], sy0 = y - vy * DT - hole.cup[1], ddx = vx * DT, ddy = vy * DT, dd = ddx * ddx + ddy * ddy, tt = dd > 0 ? Math.max(0, Math.min(1, -(sx0 * ddx + sy0 * ddy) / dd)) : 1;
        const px = sx0 + ddx * tt, py = sy0 + ddy * tt, pd = Math.sqrt(px * px + py * py);
        if (pd < PIN + RB && z - hole.h(hole.cup[0], hole.cup[1]) < 2.13 && pd > 1e-6) { x = hole.cup[0] + px; y = hole.cup[1] + py; const nx = px / pd, ny = py / pd, vn = vx * nx + vy * ny;
          if (vn < 0) { out.pin = true; const tx = vx - vn * nx, ty = vy - vn * ny; vx = tx * .7 - .3 * vn * nx; vy = ty * .7 - .3 * vn * ny; vz *= .75; wsp *= .3; } /* fibreglass pin: e .3 normal, glancing hits keep most of their speed */ } }
      if (z <= g && vz < 0) {
        if (s === 'water') { out.water = true; out.drop = backOff(hole, lastDry, ball); break; }
        if (carry == null) { carry = Math.sqrt((x - ball[0]) ** 2 + (y - ball[1]) ** 2); out.land = deg(matan(-vz / (Math.sqrt(vx * vx + vy * vy) || 1e-6))); out.flightT = t; }
        out.landings.push([x, y, s]); bounces++; const S = SURF[s] || SURF.rough, nn = hole.normal(x, y);
        // landing (Penner-style): the ball craters into soft turf, which tilts the contact plane back toward it; restitution on the
        // (tilted) normal, then turf friction acts on the slip of the contact point (forward speed + backspin), capped at rolling.
        // Enough backspin on a steep landing reverses the ball (it checks or zips back); a low runner just rolls on.
        let ux = nn[0] * .5, uy = nn[1] * .5, uz = nn[2] * .5 + .5; { const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul; }
        const vh = Math.sqrt(vx * vx + vy * vy) || 1e-9, hx = vx / vh, hy = vy / vh, vtot = Math.sqrt(vx * vx + vy * vy + vz * vz), th = deg(matan(-vz / vh));
        const tc = rad(Math.min(25, 15.4 * (S.soft == null ? 1 : S.soft) * (vtot / 18.6) * (th / 44.4))), ct = mcos(tc), stc = msin(tc);
        ux = ux * ct - hx * stc; uy = uy * ct - hy * stc; uz = uz * ct; { const ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul; }
        const vn = vx * ux + vy * uy + vz * uz, tx0 = vx - vn * ux, ty0 = vy - vn * uy, tz0 = vz - vn * uz, vt = Math.sqrt(tx0 * tx0 + ty0 * ty0 + tz0 * tz0) || 1e-9;
        const ex = tx0 / vt, ey = ty0 / vt, ez = tz0 / vt, cr = (S.cr == null ? .3 : S.cr) * (1 - Math.min(.5, -vn / 60));
        const wb = wsp * mcos(rad(tilt)), slip = vt + RBALL * wb, J = Math.min((S.fr == null ? .5 : S.fr) * (1 + cr) * -vn, slip * 2 / 7);
        const vt2 = vt - J, wb2 = wb - 2.5 * J / RBALL, vn2 = -cr * vn;
        vx = ex * vt2 + ux * vn2; vy = ey * vt2 + uy * vn2; vz = ez * vt2 + uz * vn2; z = g + .01; wsp = wb2; tilt = 0; spin = wb2 * 30 / PI / 10000;
        if (bounces === 1) out.check = vt2 < 0 ? 'back' : vt2 < vt * .35 ? 'check' : '';
        if (vn2 < 1.1 || bounces >= (S.hops == null ? 1 : S.hops) + 1 || s === 'fescue' || s === 'pot' || s === 'bunker') { trace.push([x, y, g]); out.carry = carry; out.apex = apex;
          // settle: any slip left is taken out by the turf; the ball then rolls at (5/7 v - 2/7 r w) along its line, backwards if negative
          const hv = Math.sqrt(vx * vx + vy * vy) || 1e-9, along = vx * ex + vy * ey, vr = (5 * along - 2 * RBALL * wb2) / 7, sg = vr < 0 ? -1 : 1, die = S.die || 1;
          const dx = ex, dy = ey, dl = Math.sqrt(dx * dx + dy * dy) || 1e-9;
          return roll(hole, x, y, dx / dl * sg, dy / dl * sg, Math.abs(vr) * die * (hv > 0 ? 1 : 1), out); }
      }
    }
    out.end = out.drop || [x, y]; out.carry = carry || 0; out.apex = apex; return out;
  }
  const greenMu = hole => (hole.green && hole.green.speed === 'fast') ? .045 : (hole.green && hole.green.speed === 'slow') ? .068 : .055;
  function backOff(hole, p, from) { let x = p[0], y = p[1]; const dx = from[0] - x, dy = from[1] - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    for (let i = 0; i < 60 && (hole.surf(x, y) === 'water'); i++) { x += dx / d; y += dy / d; } return [x + dx / d * 2, y + dy / d * 2]; }
  // cup at the ball's visual scale: RC = cup radius, RB = ball radius (both x1.67). The ball over the hole falls; it is holed when it
  // has dropped far enough to catch the far wall before it gets there. Too fast: it hops the hole. In between: a lip-out, and an
  // off-centre ball rides the rim (horseshoe). Near the edge the overhanging ball is pulled in (rim roll).
  const RC = .09, RB = .0356, CATCH = RB * 1.7, PIN = .0127 * 1.67;
  function roll(hole, x, y, ux, uy, v, out) {
    let vx = ux * v, vy = uy * v, t = 0, n = 0, over = 0, fall = 0, fv = 0; const gm = greenMu(hole), grain = (hole.green && hole.green.grain) || [0, 0], c = hole.cup;
    while (t < 40) {
      t += DT; n++; const s = hole.surf(x, y);
      if (s === 'water') { out.water = true; out.drop = backOff(hole, [x, y], out.trace[0] || [x, y]); break; }
      if (!hole.inBounds(x, y) || s === 'ob') { out.ob = true; break; }
      const sp = Math.sqrt(vx * vx + vy * vy);
      const S = SURF[s] || SURF.rough, gr = hole.grad(x, y);
      // the green gets a touch firmer-feeling as the ball dies (grass grabs a slow ball), stimp ~10 on a normal green
      const mu = s === 'green' ? gm * (1 + .3 * Math.max(0, .4 - sp) / .4) : S.mu;
      let ax = -G * gr[0] * .9, ay = -G * gr[1] * .9;
      if (s === 'green') { ax += grain[0] * .12; ay += grain[1] * .12; } // grain: the ball drifts with the grass
      if (sp > 1e-4) { ax -= mu * G * vx / sp; ay -= mu * G * vy / sp; }
      const cx = x - c[0], cy = y - c[1], cd = Math.sqrt(cx * cx + cy * cy);
      if (!out.noPin && !out.pinRoll && cd < PIN + RB && sp > .9 && cd > 1e-6) { out.pinRoll = true; const nx = cx / cd, ny = cy / cd, vn = vx * nx + vy * ny; if (vn < 0) { const tx = vx - vn * nx, ty = vy - vn * ny, e = sp < 1.5 ? .1 : .35, kt = sp < 1.5 ? .3 : .85; vx = tx * kt - e * vn * nx; vy = ty * kt - e * vn * ny; } /* firm putts rattle out; glancing ones deflect */ } // a firm putt into the pin is stopped by it
      if (cd < RC + RB * .8 && cd > 1e-6) {
        if (cd >= RC) { const k = G * .4 * (1 - (cd - RC) / (RB * .8)); ax -= cx / cd * k; ay -= cy / cd * k; } // overhanging the edge: pulled in
        else { if (!over) { over = 1; fall = 0; fv = 0; out.cupHit = (out.cupHit || 0) + 1; }
          fv += G * DT; fall += fv * DT; ax = -cx / cd * G * .06 * fall / CATCH; ay = -cy / cd * G * .06 * fall / CATCH; // over the hole: no grass, it drops
          if (fall >= CATCH || sp < .05) { out.holed = true; out.cupV = sp; x = c[0]; y = c[1]; break; } } }
      if (over && cd >= RC) { over = 0; const nx = cx / cd, ny = cy / cd, vn = vx * nx + vy * ny, tx = vx - vn * nx, ty = vy - vn * ny;
        if (fall > CATCH * .3) { // caught the far lip: it rides the rim and spins out
          const tl = Math.sqrt(tx * tx + ty * ty), bias = tl / (sp || 1); vx = tx * .75 + nx * Math.abs(vn) * (.25 - .15 * bias); vy = ty * .75 + ny * Math.abs(vn) * (.25 - .15 * bias);
          out.lip = bias > .55 ? 'horseshoe' : 'lip'; x = c[0] + nx * (RC + .002); y = c[1] + ny * (RC + .002); }
        else { vx *= .85; vy *= .85; out.lip = 'over'; } } // too fast: it hops the hole
      if (sp < .04 && Math.sqrt(gr[0] * gr[0] + gr[1] * gr[1]) < mu * 1.2 && !over) break;
      vx += ax * DT; vy += ay * DT; x += vx * DT; y += vy * DT; if (n % 3 === 0 || cd < .4) out.trace.push([x, y, hole.h(x, y)]);
    }
    out.trace.push([x, y, hole.h(x, y)]); out.end = out.drop || [x, y]; if (out.carry == null) out.carry = 0; return out;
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
  const API = { CLUBS, SURF, DM, shoot, strike, lieKind, speedFor, AP, suggest, allowed, clubIndex, u01, treeHit, RC, RB, greenMu };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
// Scout Golf v3 holes: hand-designed, true scale. Each hole is a small data spec; build() turns it into a playable hole.
// Terrain = a soft base + a list of elevation features (lift[]) + the green model. The feature list is open: a new type
// (a ridge, a cliff, a fantasy shape) is one more case in liftAt(), and nothing else changes. Elevation is kept moderate on purpose.
// Deterministic (own sin from sim.js, polynomial bumps, lazy grids), so the server replay gets the same ground as the browser.
(function (root) {
  const SIM = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.GolfSim, { msin, mcos } = SIM.DM;
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const bump = (d, r) => { d = Math.abs(d); if (d >= r) return 0; const q = 1 - (d * d) / (r * r); return q * q; };
  const ell = (e, x, y) => { const a = e.a || 0, c = mcos(a), s = msin(a), dx = x - e.x, dy = y - e.y, u = (dx * c + dy * s) / e.rx, v = (-dx * s + dy * c) / e.ry; return Math.sqrt(u * u + v * v); };
  function segDist(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))), ex = px - a[0] - t * dx, ey = py - a[1] - t * dy; return Math.sqrt(ex * ex + ey * ey); }
  const polyDist = (P, x, y) => { let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segDist(x, y, P[i - 1], P[i])); return d; };
  // a shape is an ellipse {x,y,rx,ry,a} or a path {pts,w}; inside() is < 1
  const inside = (sh, x, y) => sh.pts ? polyDist(sh.pts, x, y) / (sh.w / 2) : ell(sh, x, y);
  const WPAD = .6, insideW = (sh, x, y) => sh.pts ? polyDist(sh.pts, x, y) / (sh.w / 2 + WPAD) : ell({ ...sh, rx: sh.rx + WPAD, ry: sh.ry + WPAD }, x, y);
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const SID = ['tee', 'fairway', 'semi', 'rough', 'fescue', 'fringe', 'green', 'bunker', 'pot', 'waste', 'path', 'water', 'ob'];

  function build(S) {
    const H = { spec: S, id: S.id, name: S.name, par: S.par, tee: S.tee, cup: S.cup, bounds: S.bounds, green: S.green, bearing: S.bearing || 0, exposure: S.exposure || 1, crowd: S.crowd || [] };
    const g = S.green, FW = S.fair, semiW = S.semi == null ? 4 : S.semi;
    const fwD = (x, y) => { let d = 1e9; for (const f of FW) d = Math.min(d, polyDist(f.pts, x, y) - f.w / 2); return d; };
    // ---------- height ----------
    function liftAt(L, x, y) {
      if (L.type === 'plane') return L.gx * (x - (L.x || 0)) + L.gy * (y - (L.y || 0));
      if (L.type === 'mound') return L.h * bump(Math.sqrt((x - L.x) ** 2 + (y - L.y) ** 2), L.r);
      if (L.type === 'plateau') { const d = inside(L, x, y); return L.h * (1 - ss(1, 1 + (L.edge || .5), d)); }
      if (L.type === 'ridge') return L.h * bump(polyDist(L.pts, x, y), L.w);
      if (L.type === 'swale') return -L.h * bump(polyDist(L.pts, x, y), L.w);
      return 0; }
    const base = (x, y) => { let z = (S.roll || 1) * (msin(x / 23 + .4) * mcos(y / 41) + .6 * msin((x + y) / 57) + .35 * mcos(x / 11 - y / 17)) * .7;
      const d = fwD(x, y); if (d > 10) z += Math.min(S.bank == null ? 4 : S.bank, (d - 10) * (d - 10) * .004); // the ground rises a little away from play
      for (const L of S.lift || []) z += liftAt(L, x, y); return z; };
    function hExact(x, y) {
      let z = base(x, y);
      const eg = ell(g, x, y), gz = base(g.x, g.y) + (g.up || 0);
      let gzh = gz + g.tilt[0] * (x - g.x) + g.tilt[1] * (y - g.y);
      for (const T of g.tiers || []) gzh += T.h * ss(-Math.max(3, T.soft), Math.max(3, T.soft), (x - g.x) * T.d[0] + (y - g.y) * T.d[1] - T.at); // a tier: a step across a line
      for (const b of g.bumps || []) gzh += b[2] * bump(Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2), b[3]);
      z = z + (gzh - z) * (1 - ss(1.05, 1.8, eg));
      const tz = base(S.tee[0], S.tee[1]) + .5, tx = Math.abs(x - S.tee[0]) - 6, ty = Math.abs(y - S.tee[1]) - 9;
      z += (tz - z) * (1 - ss(0, 5, Math.max(tx, ty)));
      for (const L of S.layers) { if (L.s === 'bunker' || L.s === 'pot') { const e = inside(L, x, y), deep = L.s === 'pot' ? 1.3 : .6, edge = L.s === 'pot' ? .9 : .7;
          z -= deep * (1 - ss(edge, 1.02, e)); z += (L.s === 'pot' ? .45 : .25) * bump(e - 1.1, .14); }
        if (L.s === 'water') { const e = inside(L, x, y), lv = L.level == null ? base(L.x || L.pts[0][0], L.y || L.pts[0][1]) - .6 : L.level; z = Math.min(z, z + (lv - 1 - z) * (1 - ss(.92, 1.25, e))); } }
      return z; }
    // lazy height grid: exact values at nodes (1 m; 0.25 m on and around the green), bilinear between (the same in every engine)
    const [X0, X1, Y0, Y1] = S.bounds, P = 160, gx0 = X0 - P, gy0 = Y0 - P, gw = Math.ceil(X1 - X0 + 2 * P) + 2, gh = Math.ceil(Y1 - Y0 + 2 * P) + 2;
    const HG = new Float64Array(gw * gh).fill(NaN), GR = Math.max(g.rx, g.ry) * 2.2, fx0 = g.x - GR, fy0 = g.y - GR, fn = Math.ceil(GR * 2 * 4) + 2, FG = new Float64Array(fn * fn).fill(NaN);
    const nodeC = (i, j) => { if (i < 0 || j < 0 || i >= gw || j >= gh) return hExact(gx0 + i, gy0 + j); const k = j * gw + i; let v = HG[k]; if (v !== v) v = HG[k] = hExact(gx0 + i, gy0 + j); return v; };
    const nodeF = (i, j) => { const k = j * fn + i; let v = FG[k]; if (v !== v) v = FG[k] = hExact(fx0 + i / 4, fy0 + j / 4); return v; };
    function hb(x, y) { let fx, fy, N, s;
      if (x > fx0 + .5 && y > fy0 + .5 && x < fx0 + GR * 2 - .5 && y < fy0 + GR * 2 - .5) { fx = (x - fx0) * 4; fy = (y - fy0) * 4; N = nodeF; } else { fx = x - gx0; fy = y - gy0; N = nodeC; }
      const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = N(i, j), b = N(i + 1, j), c = N(i, j + 1), d = N(i + 1, j + 1);
      s = N === nodeF ? 4 : 1; return { z: a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v, gx: ((b - a) + (a - b - c + d) * v) * s, gy: ((c - a) + (a - b - c + d) * u) * s }; }
    H.h = (x, y) => hb(x, y).z; H.grad = (x, y) => { const r = hb(x, y); return [r.gx, r.gy]; };
    H.normal = (x, y) => { const r = hb(x, y), l = Math.sqrt(r.gx * r.gx + r.gy * r.gy + 1); return [-r.gx / l, -r.gy / l, 1 / l]; };
    H.hExact = hExact;
    // ---------- surface ----------
    function surfExact(x, y) {
      if (!(x > X0 && x < X1 && y > Y0 && y < Y1)) return 'ob';
      for (const L of S.layers) if (L.s === 'ob' && inside(L, x, y) < 1) return 'ob';
      for (const L of S.layers) if (L.s === 'water' && insideW(L, x, y) < 1) return 'water'; // the drawn water (world.js) runs 0.6 m past the shape: the hazard matches what you see
      for (const L of S.layers) if ((L.s === 'pot' || L.s === 'bunker') && inside(L, x, y) < .96) return L.s;
      const eg = ell(g, x, y); if (eg < 1) return 'green'; if (eg < (g.fringe || 1.16)) return 'fringe';
      if (Math.abs(x - S.tee[0]) < 6 && Math.abs(y - S.tee[1]) < 9) return 'tee';
      for (const L of S.layers) if ((L.s === 'path' || L.s === 'waste' || L.s === 'fescue' || L.s === 'semi' || L.s === 'rough') && inside(L, x, y) < 1) return L.s;
      const d = fwD(x, y) + 1.6 * msin(x / 9 + y / 13); if (d < 0) return 'fairway'; if (d < semiW) return 'semi';
      return S.fill || 'rough'; }
    const SG = new Int8Array(gw * gh * 4).fill(-1), sw = gw * 2;
    H.surf = (x, y) => { const i = Math.floor((x - gx0) * 2), j = Math.floor((y - gy0) * 2); if (i < 0 || j < 0 || i >= sw || j >= gh * 2) return 'ob';
      const k = j * sw + i; let v = SG[k]; if (v < 0) v = SG[k] = SID.indexOf(surfExact(gx0 + (i + .5) / 2, gy0 + (j + .5) / 2)); return SID[v]; };
    H.inBounds = (x, y) => x > X0 && x < X1 && y > Y0 && y < Y1;
    H.inCup = (x, y) => (x - S.cup[0]) ** 2 + (y - S.cup[1]) ** 2 < .09 * .09;
    // ---------- trees from groves (seeded) and single trees; a 10 m bucket grid for the flight test ----------
    const r = rng(S.seed || 1), T = [];
    for (const gv of S.trees || []) {
      if (gv.length === 4 && typeof gv[0] === 'number') { T.push(gv.slice()); continue; }
      const n = gv.n, tall = gv.h || [10, 16], wide = gv.r || [1.8, 3];
      for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) { let x, y;
        if (gv.pts) { const k = Math.floor(r() * (gv.pts.length - 1)), t = r(), a = gv.pts[k], b = gv.pts[k + 1], off = (r() * 2 - 1) * gv.w / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          x = a[0] + (b[0] - a[0]) * t + (-(b[1] - a[1]) / L) * off; y = a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / L) * off; }
        else { x = gv.x0 + r() * (gv.x1 - gv.x0); y = gv.y0 + r() * (gv.y1 - gv.y0); }
        const s = surfExact(x, y); if (s === 'fairway' || s === 'green' || s === 'fringe' || s === 'tee' || s === 'water' || s === 'pot' || s === 'bunker' || s === 'path') continue;
        if (fwD(x, y) < (gv.clear == null ? 3 : gv.clear) || ell(g, x, y) < 1.7) continue;
        T.push([x, y, wide[0] + r() * (wide[1] - wide[0]), tall[0] + r() * (tall[1] - tall[0])]); i++; } }
    // species (v3j): 0 pine (cone collider), 1 broadleaf, 2 birch (ellipsoid crowns). The mix follows the hole's look; a
    // position hash keeps it stable and leaves the grove RNG untouched. world.js draws each tree inside this collider.
    const MIX = { lakeside: [.25, .6, .15], gap: [.8, .1, .1], dunes: [.6, .4, 0], dogleg: [.2, .7, .1], narrows: [.5, .2, .3], ridge: [.6, .3, .1], longwater: [.2, .5, .3], creek: [.3, .5, .2], home: [.3, .6, .1] }[S.id] || [.3, .6, .1];
    for (const t of T) if (t[4] == null) { let q = Math.sin(t[0] * 12.9898 + t[1] * 78.233 + (S.seed || 1) * 3.7) * 43758.5453; q = (q - Math.floor(q)) * (MIX[0] + MIX[1] + MIX[2]); t[4] = q < MIX[0] ? 0 : q < MIX[0] + MIX[1] ? 1 : 2;
      if (t[4] === 1 && t[2] < 3.5) { t[2] *= 1.7; t[3] *= .82; } else if (t[4] === 2 && t[2] < 3.5) t[2] *= 1.15; }   // grove broadleaves: real crown width
    // clumps (v3k): trees gather into irregular groves instead of an even spread. A low-frequency field thins the gaps;
    // each kept tree gets 1-3 overlapping neighbours of mixed size (mostly its own species) and small understory saplings on
    // the side facing play. Every added plant is a full sim tree (cone or ellipsoid collider), so what is drawn is what is hit.
    { const cr = rng((S.seed || 1) * 31 + 7), sd = S.seed || 1, base = T.splice(0), fixed = new Set((S.trees || []).filter(gv => gv.length === 4 && typeof gv[0] === 'number').map(gv => gv[0] + ',' + gv[1]));
      const ok = (x, y, cl) => { const s = surfExact(x, y); if (s === 'fairway' || s === 'green' || s === 'fringe' || s === 'tee' || s === 'water' || s === 'pot' || s === 'bunker' || s === 'path') return false; return fwD(x, y) >= cl && ell(g, x, y) >= 1.7; };
      const pick = () => { const q = cr() * (MIX[0] + MIX[1] + MIX[2]); return q < MIX[0] ? 0 : q < MIX[0] + MIX[1] ? 1 : 2; };
      base.forEach((t, ci) => { const nz = Math.sin(t[0] * .043 + sd * 1.3) * Math.cos(t[1] * .037 - sd * .7) + .35 * Math.sin((t[0] + t[1]) * .11 + sd);
        if (nz < -.3 && !fixed.has(t[0] + ',' + t[1])) return; t[6] = ci; T.push(t); if (fixed.has(t[0] + ',' + t[1])) return;
        const ns = nz > .45 ? 2 : nz > -.05 ? 1 : 0;
        for (let k = 0; k < ns; k++) { const r2 = t[2] * (.5 + cr() * .4), h2 = t[3] * (.55 + cr() * .35), a = cr() * 6.283, d = (t[2] + r2) * (.5 + cr() * .3), x = t[0] + Math.cos(a) * d, y = t[1] + Math.sin(a) * d;
          if (!ok(x, y, 3)) continue; const sp = cr() < .7 ? t[4] : pick(); T.push([x, y, sp === 1 && r2 < 2 ? r2 * 1.3 : r2, h2, sp, 0, ci]); }
        // understory toward play: the direction where the fairway is nearest
        let bx = 0, by = 0, bd = 1e9; for (let q = 0; q < 8; q++) { const a = q * .785, dd = fwD(t[0] + Math.cos(a) * 6, t[1] + Math.sin(a) * 6); if (dd < bd) { bd = dd; bx = Math.cos(a); by = Math.sin(a); } }
        const nu = cr() < .35 ? 1 : 0;
        for (let k = 0; k < nu; k++) { const a = Math.atan2(by, bx) + (cr() - .5) * 1.6, d = t[2] * (.9 + cr() * .5) + .6, x = t[0] + Math.cos(a) * d, y = t[1] + Math.sin(a) * d;
          if (ok(x, y, 2.5)) T.push([x, y, 1.1 + cr() * .6, 2.4 + cr() * 1.4, cr() < .8 ? 1 : 2, 1, ci]); } }); }
    H.trees = T; const TB = new Map(), key = (i, j) => i * 100003 + j;
    for (const t of T) for (let i = Math.floor((t[0] - t[2]) / 10); i <= Math.floor((t[0] + t[2]) / 10); i++) for (let j = Math.floor((t[1] - t[2]) / 10); j <= Math.floor((t[1] + t[2]) / 10); j++) { const k = key(i, j); if (!TB.has(k)) TB.set(k, []); TB.get(k).push(t); }
    const NONE = []; H.treesNear = (x, y) => TB.get(key(Math.floor(x / 10), Math.floor(y / 10))) || NONE;
    // lay-up help: a point down the fairway about d metres from p (the default aim when the pin is out of reach)
    H.alongFairway = (p, d) => { let best = null, bd = 1e9;
      for (const f of FW) { const Q = f.pts; for (let i = 1; i < Q.length; i++) for (let t = 0; t <= 1; t += .02) { const q = [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * t, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t];
        const e = Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - d) + (q[1] < p[1] + 5 ? 999 : 0); if (e < bd) { bd = e; best = q; } } } return best; };
    H.length = Math.round(S.fair.length ? lenAlong(S) : Math.hypot(S.cup[0] - S.tee[0], S.cup[1] - S.tee[1]));
    return H; }
  // playing length: tee → along the main fairway line → cup
  function lenAlong(S) { const P = [S.tee, ...S.fair[0].pts.filter(p => p[1] > S.tee[1] + 20 && p[1] < S.cup[1] - 20), S.cup]; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }

  // ================== the pool: 3 par 3, 3 par 4, 3 par 5 ==================
  const SPECS = [
  { id: 'lakeside', name: 'Lakeside', par: 3, seed: 7, bearing: 20, exposure: 1, tee: [0, 0], cup: [9, 156], bounds: [-80, 85, -20, 205],
    note: 'All carry over the pond to a fast two-tier green. Long is a pot bunker.',
    fair: [{ pts: [[0, 14], [1, 60]], w: 22 }, { pts: [[4, 134], [6, 140]], w: 18 }],
    green: { x: 7, y: 152, rx: 15, ry: 11, a: .2, up: .5, tilt: [-.008, -.012], tiers: [{ d: [0, 1], at: -5, h: .4, soft: 3 }], bumps: [[-1, 158, .2, 5]], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'water', x: 8, y: 112, rx: 30, ry: 17, a: .1 }, { s: 'pot', x: -10, y: 147, rx: 3.6, ry: 3 }, { s: 'pot', x: 15, y: 167, rx: 3.4, ry: 3 }, { s: 'pot', x: 23, y: 146, rx: 3, ry: 3 },
      { s: 'fescue', x: -48, y: 120, rx: 18, ry: 40 }, { s: 'path', pts: [[-18, 6], [-24, 60], [-30, 130], [-24, 170]], w: 2.6 }],
    trees: [{ x0: -80, x1: -36, y0: -10, y1: 205, n: 60 }, { x0: 38, x1: 85, y0: -10, y1: 205, n: 60 }, { x0: -40, x1: 50, y0: 182, y1: 205, n: 30 }], crowd: [{ x: 32, y: 158, r: 6, n: 24 }] },
  { id: 'gap', name: 'The Gap', par: 3, seed: 21, bearing: 300, exposure: .8, tee: [0, 0], cup: [-8, 133], bounds: [-75, 75, -20, 185],
    note: 'Two old oaks frame the raised green. Draw it through the gap or go high over the top.',
    fair: [{ pts: [[0, 14], [6, 70], [-2, 112]], w: 20 }],
    lift: [{ type: 'plateau', x: -7, y: 133, rx: 22, ry: 18, h: 3, edge: .6 }],
    green: { x: -7, y: 132, rx: 13, ry: 10, a: -.3, up: 0, tilt: [.01, -.016], bumps: [[-12, 128, .25, 4]], speed: 'slow', grain: [.3, 0] },
    layers: [{ s: 'pot', x: -1, y: 119, rx: 3.2, ry: 2.6 }, { s: 'bunker', x: -22, y: 136, rx: 4, ry: 7, a: .2 }, { s: 'semi', x: -7, y: 132, rx: 24, ry: 20 }],
    trees: [[-17, 108, 6, 22], [-24, 100, 5, 19], [-13, 97, 4.5, 17], [10, 112, 5.5, 20], [16, 103, 5, 18], { x0: -75, x1: -30, y0: -10, y1: 185, n: 55, h: [12, 18] }, { x0: 26, x1: 75, y0: -10, y1: 185, n: 55, h: [12, 18] }, { x0: -40, x1: 40, y0: 155, y1: 185, n: 30 }] },
  { id: 'dunes', name: 'Dune Wind', par: 3, seed: 33, bearing: 90, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [12, 171], bounds: [-70, 90, -20, 215],
    note: 'Open links. Wind is 50 percent stronger here. Fescue all the way, a ridge splits the green.',
    fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[6, 130], [10, 150]], w: 20 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -26, y: 90, r: 22, h: 2.5 }, { type: 'mound', x: 40, y: 60, r: 18, h: 2 }],
    green: { x: 11, y: 170, rx: 16, ry: 12, a: .4, up: .3, tilt: [.006, -.01], bumps: [[11, 170, 0, 1]], tiers: [{ d: [.7, -.7], at: -6, h: .35, soft: 3 }], speed: 'slow', grain: [.4, .1] },
    layers: [{ s: 'semi', x: 11, y: 170, rx: 24, ry: 19, a: .4 }, { s: 'waste', x: 45, y: 140, rx: 14, ry: 34, a: -.2 }, { s: 'pot', x: 3, y: 153, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 19, y: 155, rx: 3, ry: 2.8 }, { s: 'pot', x: 15, y: 186, rx: 3.6, ry: 3 },
      { s: 'path', pts: [[-12, 8], [-14, 80], [-6, 190]], w: 2.6 }],
    trees: [{ x0: -70, x1: -50, y0: -10, y1: 215, n: 14, h: [6, 9] }, { x0: 70, x1: 90, y0: -10, y1: 215, n: 14, h: [6, 9] }] },
  { id: 'dogleg', name: 'The Dogleg', par: 4, seed: 11, bearing: 160, exposure: 1, tee: [0, 0], cup: [58, 340], bounds: [-65, 125, -20, 385],
    note: 'Dogleg right. Fade the drive around the corner trees or play safe to the bunkers.',
    fair: [{ pts: [[0, 30], [0, 120], [5, 198], [30, 262], [52, 318]], w: 24 }],
    green: { x: 56, y: 338, rx: 16, ry: 12, a: -.4, up: .6, tilt: [.012, -.01], bumps: [[50, 342, .35, 6]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 22, y: 212, rx: 9, ry: 5, a: .6 }, { s: 'bunker', x: -15, y: 186, rx: 6, ry: 10 }, { s: 'pot', x: 40, y: 330, rx: 3.6, ry: 4.6, a: .3 }, { s: 'pot', x: 71, y: 347, rx: 4.2, ry: 3, a: -.5 },
      { s: 'water', x: 88, y: 300, rx: 14, ry: 24, a: .3 }, { s: 'path', pts: [[-20, 10], [-22, 180], [-6, 250], [30, 300], [36, 360]], w: 2.6 }, { s: 'fescue', x: -40, y: 240, rx: 18, ry: 40 }],
    trees: [{ x0: -65, x1: -27, y0: -10, y1: 385, n: 110 }, { x0: 24, x1: 125, y0: 40, y1: 175, n: 120, h: [14, 20] }, { x0: 32, x1: 80, y0: 140, y1: 240, n: 40 }, { x0: -40, x1: 12, y0: 238, y1: 262, n: 30, h: [13, 18], clear: -20 }, { x0: -65, x1: 25, y0: 250, y1: 385, n: 80 }, { x0: 104, x1: 125, y0: 175, y1: 385, n: 30 }, { x0: -10, x1: 125, y0: 362, y1: 385, n: 30 }] },
  { id: 'narrows', name: 'The Narrows', par: 4, seed: 45, bearing: 210, exposure: 1.1, tee: [0, 0], cup: [-6, 315], bounds: [-70, 70, -20, 350],
    note: 'A creek crosses at 225 m. Lay up short of it, then a wedge to a two-tier green.',
    fair: [{ pts: [[0, 30], [3, 120], [-2, 205]], w: 22 }, { pts: [[-2, 250], [-5, 290]], w: 20 }], bank: 3,
    lift: [{ type: 'plane', gx: 0, gy: -.012, y: 0 }, { type: 'swale', pts: [[-70, 229], [70, 229]], w: 14, h: 1.5 }],
    green: { x: -6, y: 310, rx: 13, ry: 11, a: .1, up: .4, tilt: [0, -.01], tiers: [{ d: [0, 1], at: -4, h: .4, soft: 3 }], speed: 'fast', grain: [0, -.2] },
    layers: [{ s: 'water', pts: [[-70, 231], [-20, 226], [20, 232], [70, 228]], w: 9 }, { s: 'fescue', pts: [[-30, 40], [-24, 200]], w: 14 }, { s: 'fescue', pts: [[28, 40], [24, 200]], w: 14 }, { s: 'pot', x: -18, y: 300, rx: 3.4, ry: 3 }, { s: 'pot', x: 6, y: 303, rx: 3.2, ry: 3 }, { s: 'bunker', x: 14, y: 185, rx: 5, ry: 9 },
      { s: 'path', pts: [[-16, 6], [-14, 220], [-22, 330]], w: 2.6 }],
    trees: [{ x0: -70, x1: -38, y0: -10, y1: 350, n: 80 }, { x0: 36, x1: 70, y0: -10, y1: 350, n: 80 }, { x0: -40, x1: 40, y0: 330, y1: 350, n: 26 }] },
  { id: 'ridge', name: 'Ridge Line', par: 4, seed: 57, bearing: 20, exposure: 1.2, tee: [0, 0], cup: [-46, 360], bounds: [-115, 60, -20, 400],
    note: 'Uphill dogleg left to a raised green with a false front. Take one more club.',
    fair: [{ pts: [[0, 30], [2, 150], [-10, 230], [-38, 300], [-44, 335]], w: 22 }],
    lift: [{ type: 'plane', gx: 0, gy: .02, y: 0 }, { type: 'plateau', x: -46, y: 362, rx: 22, ry: 18, h: 1.5, edge: .5 }],
    green: { x: -46, y: 360, rx: 14, ry: 12, a: .2, up: 0, tilt: [-.008, .01], tiers: [{ d: [0, -1], at: 7, h: -.45, soft: 3 }], speed: 'medium', grain: [-.2, 0] },
    layers: [{ s: 'bunker', x: 20, y: 215, rx: 6, ry: 11 }, { s: 'bunker', x: 18, y: 245, rx: 5, ry: 7 }, { s: 'pot', x: -30, y: 345, rx: 3, ry: 3 }, { s: 'pot', x: -60, y: 352, rx: 3.4, ry: 3 },
      { s: 'waste', x: 30, y: 300, rx: 16, ry: 30 }, { s: 'path', pts: [[18, 6], [24, 160], [36, 330]], w: 2.6 }],
    trees: [{ x0: -115, x1: -20, y0: 110, y1: 270, n: 140, h: [14, 20] }, { x0: -115, x1: -26, y0: -10, y1: 110, n: 60 }, { x0: 40, x1: 60, y0: -10, y1: 400, n: 40 }, { x0: -115, x1: -66, y0: 270, y1: 400, n: 50 }, { x0: -80, x1: 50, y0: 382, y1: 400, n: 30 }] },
  { id: 'longwater', name: 'Long Water', par: 5, seed: 69, bearing: 140, exposure: 1.1, tee: [0, 0], cup: [-22, 476], bounds: [-90, 75, -20, 515],
    note: 'Water runs down the left. The braver your line, the shorter the hole. Three-tier green.',
    fair: [{ pts: [[0, 30], [4, 160], [0, 290], [-14, 400], [-20, 455]], w: 26 }],
    green: { x: -22, y: 476, rx: 13, ry: 16, a: .1, up: .4, tilt: [.008, 0], tiers: [{ d: [0, 1], at: -8, h: .35, soft: 3 }, { d: [0, 1], at: 8, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-36, 250], [-44, 360], [-46, 420], [-42, 470]], w: 22 }, { s: 'waste', pts: [[34, 180], [36, 330]], w: 18 }, { s: 'path', pts: [[24, 6], [24, 170], [52, 340], [10, 500]], w: 2.6 },
      { s: 'pot', x: -6, y: 470, rx: 3.2, ry: 3 }, { s: 'pot', x: -20, y: 498, rx: 3.6, ry: 3 }, { s: 'bunker', x: 22, y: 250, rx: 6, ry: 10 }],
    trees: [{ x0: -90, x1: -30, y0: -10, y1: 240, n: 70 }, { x0: 50, x1: 75, y0: -10, y1: 515, n: 60 }, { x0: -90, x1: -62, y0: 240, y1: 515, n: 40 }, { x0: -60, x1: 60, y0: 500, y1: 515, n: 30 }], crowd: [{ x: 4, y: 495, r: 7, n: 30 }] },
  { id: 'creek', name: 'Creek Bend', par: 5, seed: 81, bearing: 250, exposure: 1, tee: [0, 0], cup: [24, 448], bounds: [-80, 100, -20, 485],
    note: 'An S-shaped par 5. The creek at 300 m asks for a lay-up or a brave carry. Pot bunkers guard the green.',
    fair: [{ pts: [[0, 30], [-14, 140], [-10, 230], [12, 290]], w: 22 }, { pts: [[16, 322], [26, 400], [24, 430]], w: 20 }],
    lift: [{ type: 'swale', pts: [[-80, 306], [100, 306]], w: 16, h: 1.2 }, { type: 'mound', x: 50, y: 200, r: 30, h: 3 }],
    green: { x: 24, y: 447, rx: 14, ry: 9, a: -.2, up: .5, tilt: [-.008, .012], bumps: [[33, 452, .25, 6]], speed: 'fast', grain: [.2, .2] },
    layers: [{ s: 'water', pts: [[-80, 309], [0, 304], [50, 311], [100, 305]], w: 8 }, { s: 'pot', x: 12, y: 438, rx: 3.2, ry: 3 }, { s: 'pot', x: 37, y: 440, rx: 3, ry: 3.4 }, { s: 'pot', x: 24, y: 465, rx: 3.6, ry: 3 }, { s: 'pot', x: 18, y: 398, rx: 3.4, ry: 3 }, { s: 'pot', x: 34, y: 410, rx: 3.4, ry: 3 }, { s: 'pot', x: 24, y: 380, rx: 3, ry: 2.8 },
      { s: 'fescue', x: 50, y: 210, rx: 26, ry: 50 }, { s: 'fescue', x: -40, y: 380, rx: 20, ry: 50 }, { s: 'bunker', x: -30, y: 200, rx: 6, ry: 10 }, { s: 'path', pts: [[22, 6], [24, 120], [32, 300], [50, 470]], w: 2.6 }],
    trees: [{ x0: -80, x1: -36, y0: -10, y1: 300, n: 80 }, { x0: 30, x1: 100, y0: -10, y1: 140, n: 60 }, { x0: 76, x1: 100, y0: 140, y1: 485, n: 50 }, { x0: -80, x1: -60, y0: 300, y1: 485, n: 30 }, { x0: -60, x1: 80, y0: 470, y1: 485, n: 30 }] },
  { id: 'home', name: 'Home', par: 5, seed: 93, bearing: 330, exposure: 1, tee: [0, 0], cup: [-10, 486], bounds: [-90, 95, -20, 530],
    note: 'Down the hill to the clubhouse. Thread the second shot through the tree gap, then a bowl green with the crowd around it.',
    fair: [{ pts: [[0, 30], [10, 140], [30, 230], [24, 290], [0, 350], [-12, 410], [-10, 470]], w: 20 }],
    lift: [{ type: 'plane', gx: 0, gy: -.014, y: 0 }],
    green: { x: -10, y: 484, rx: 13, ry: 10, a: 0, up: .3, tilt: [0, 0], bumps: [[-6, 487, -.25, 10]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 50, y: 225, rx: 7, ry: 12 }, { s: 'bunker', x: -4, y: 212, rx: 6, ry: 8 }, { s: 'pot', x: -28, y: 478, rx: 3.6, ry: 3.2 }, { s: 'pot', x: 8, y: 494, rx: 3.4, ry: 3 }, { s: 'pot', x: -14, y: 469, rx: 3, ry: 2.6 }, { s: 'pot', x: 1, y: 471, rx: 2.8, ry: 2.4 },
      { s: 'waste', x: -40, y: 400, rx: 14, ry: 30 }, { s: 'path', pts: [[-20, 6], [-20, 200], [50, 300], [30, 470]], w: 2.6 }],
    trees: [{ x0: -90, x1: -18, y0: -10, y1: 240, n: 90 }, { x0: 40, x1: 95, y0: -10, y1: 190, n: 60 }, { x0: 62, x1: 95, y0: 190, y1: 530, n: 50 }, { x0: -90, x1: -56, y0: 240, y1: 530, n: 60 },
      [-14, 300, 5, 19], [-22, 312, 5.5, 20], [-28, 296, 5, 18], [40, 320, 5.5, 19], [48, 332, 5, 20], [36, 340, 4.5, 17], { x0: -60, x1: 70, y0: 515, y1: 530, n: 30 }],
    crowd: [{ x: 18, y: 496, r: 8, n: 40 }, { x: -38, y: 500, r: 7, n: 30 }, { x: -10, y: 520, r: 8, n: 40 }] },  // ================== v2 pool (from POOL_V2 day): two more courses, 9 holes each, each with its own feel ==================
  // Saltmarsh Links: coastal links. Firm fescue, revetted pots, wind off the sea, almost no trees, greens running fast and grained to the sea.
  { id: 'sm1', course: 'saltmarsh', name: 'Sea Gate', par: 4, seed: 101, bearing: 250, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [-14, 318], bounds: [-80, 70, -20, 355],
    note: 'Opening links hole into the sea wind. Pots pinch the landing zone at 210 m.', fair: [{ pts: [[0, 30], [4, 130], [-4, 230], [-12, 300]], w: 26 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: 30, y: 180, r: 18, h: 2 }, { type: 'mound', x: -40, y: 250, r: 16, h: 1.8 }],
    green: { x: -13, y: 316, rx: 15, ry: 12, a: .2, up: .2, tilt: [.008, -.008], bumps: [[-6, 320, .25, 5]], speed: 'fast', grain: [-.3, .1] },
    layers: [{ s: 'pot', x: 12, y: 212, rx: 3.4, ry: 3 }, { s: 'pot', x: -18, y: 205, rx: 3.2, ry: 3 }, { s: 'pot', x: -26, y: 310, rx: 3.2, ry: 3 }, { s: 'pot', x: 2, y: 324, rx: 3, ry: 2.8 }, { s: 'waste', x: 42, y: 290, rx: 14, ry: 30 }, { s: 'path', pts: [[18, 6], [26, 160], [20, 340]], w: 2.6 }],
    trees: [{ x0: -80, x1: -66, y0: -10, y1: 355, n: 8, h: [5, 8] }] },
  { id: 'sm2', course: 'saltmarsh', name: 'Marram', par: 3, seed: 113, bearing: 160, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [6, 148], bounds: [-70, 75, -20, 190],
    note: 'Short hole over the dune grass. A deep pot short left, the green falls away to the right.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[2, 118], [5, 132]], w: 20 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -24, y: 70, r: 20, h: 3 }, { type: 'mound', x: 30, y: 100, r: 16, h: 2.4 }],
    green: { x: 6, y: 147, rx: 14, ry: 11, a: -.3, up: .3, tilt: [.012, -.006], bumps: [[0, 150, .2, 5]], speed: 'fast', grain: [.3, 0] },
    layers: [{ s: 'semi', x: 6, y: 147, rx: 21, ry: 18 }, { s: 'pot', x: -6, y: 133, rx: 3.6, ry: 3.2 }, { s: 'pot', x: 20, y: 156, rx: 3, ry: 2.8 }, { s: 'waste', x: -40, y: 140, rx: 14, ry: 26 }, { s: 'path', pts: [[-14, 6], [-18, 90], [-20, 175]], w: 2.6 }],
    trees: [] },
  { id: 'sm3', course: 'saltmarsh', name: 'The Spit', par: 5, seed: 127, bearing: 200, exposure: 1.3, fill: 'fescue', tee: [0, 0], cup: [26, 470], bounds: [-75, 100, -20, 505],
    note: 'Long par 5 out along the spit. The marsh runs all down the right; the green sits on the point.', fair: [{ pts: [[0, 30], [-6, 150], [0, 270], [16, 380], [24, 450]], w: 26 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: -40, y: 200, r: 22, h: 2.5 }, { type: 'swale', pts: [[-75, 330], [40, 336]], w: 12, h: .9 }],
    green: { x: 26, y: 468, rx: 14, ry: 12, a: .3, up: .3, tilt: [-.008, -.01], tiers: [{ d: [1, 0], at: 3, h: .35, soft: 3 }], speed: 'fast', grain: [.2, .2] },
    layers: [{ s: 'water', pts: [[52, 120], [58, 260], [66, 400], [76, 500]], w: 18 }, { s: 'pot', x: -16, y: 260, rx: 3.4, ry: 3 }, { s: 'pot', x: 8, y: 362, rx: 3.6, ry: 3 }, { s: 'pot', x: 12, y: 462, rx: 3.2, ry: 3 }, { s: 'pot', x: 38, y: 480, rx: 3, ry: 2.8 },
      { s: 'waste', x: -44, y: 400, rx: 14, ry: 40 }, { s: 'path', pts: [[-20, 6], [-28, 200], [-10, 380], [6, 495]], w: 2.6 }],
    trees: [] },
  { id: 'sm4', course: 'saltmarsh', name: 'Lighthouse', par: 4, seed: 131, bearing: 320, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [34, 332], bounds: [-60, 100, -20, 372],
    note: 'Dogleg right around the old lighthouse dunes. Cut the corner over the waste or play out left.', fair: [{ pts: [[0, 30], [-4, 140], [6, 220], [26, 312]], w: 25 }], semi: 3, bank: 2,
    lift: [{ type: 'mound', x: 44, y: 170, r: 26, h: 3.5 }],
    green: { x: 34, y: 330, rx: 13, ry: 11, a: -.4, up: .4, tilt: [-.01, -.008], bumps: [[40, 334, .3, 5]], speed: 'medium', grain: [-.2, 0] },
    layers: [{ s: 'waste', x: 40, y: 190, rx: 16, ry: 34, a: .3 }, { s: 'pot', x: 14, y: 236, rx: 3.4, ry: 3 }, { s: 'pot', x: 22, y: 324, rx: 3, ry: 3 }, { s: 'pot', x: 46, y: 342, rx: 3.2, ry: 2.8 }, { s: 'path', pts: [[-20, 6], [-26, 200], [10, 362]], w: 2.6 }],
    trees: [{ x0: 80, x1: 100, y0: -10, y1: 372, n: 8, h: [5, 8] }] },
  { id: 'sm5', course: 'saltmarsh', name: 'Tide Pool', par: 3, seed: 139, bearing: 60, exposure: 1.3, fill: 'fescue', tee: [0, 0], cup: [-6, 172], bounds: [-75, 75, -20, 210],
    note: 'Long iron across the tidal pool to a wide shallow green. Bail out right.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[6, 140], [0, 152]], w: 22 }], semi: 3, bank: 2,
    green: { x: -6, y: 171, rx: 18, ry: 10, a: .1, up: .2, tilt: [.006, -.01], bumps: [[-12, 172, .2, 6]], speed: 'medium', grain: [0, .2] },
    layers: [{ s: 'water', x: -14, y: 112, rx: 26, ry: 16, a: .2 }, { s: 'pot', x: -26, y: 166, rx: 3.2, ry: 3 }, { s: 'pot', x: 10, y: 184, rx: 3.4, ry: 3 }, { s: 'semi', x: 20, y: 150, rx: 18, ry: 16 }, { s: 'path', pts: [[20, 6], [36, 100], [24, 195]], w: 2.6 }],
    trees: [] },
  { id: 'sm6', course: 'saltmarsh', name: 'Long Dunes', par: 5, seed: 149, bearing: 110, exposure: 1.4, fill: 'fescue', tee: [0, 0], cup: [-20, 482], bounds: [-90, 75, -20, 515],
    note: 'Up and over two dune ridges. A blind second to a punchbowl green.', fair: [{ pts: [[0, 30], [8, 150], [0, 280], [-14, 400], [-20, 462]], w: 26 }], semi: 3, bank: 2,
    lift: [{ type: 'swale', pts: [[-90, 200], [75, 206]], w: 30, h: -2.2 }, { type: 'swale', pts: [[-90, 360], [75, 366]], w: 28, h: -2 }, { type: 'plateau', x: -20, y: 482, rx: 24, ry: 20, h: -1.2, edge: .6 }],
    green: { x: -20, y: 480, rx: 15, ry: 13, a: 0, up: 0, tilt: [0, 0], bumps: [[-20, 480, -.3, 12]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'pot', x: 18, y: 300, rx: 3.4, ry: 3 }, { s: 'pot', x: -18, y: 296, rx: 3.2, ry: 3 }, { s: 'pot', x: -6, y: 440, rx: 3.4, ry: 3 }, { s: 'waste', x: 40, y: 420, rx: 14, ry: 40 }, { s: 'path', pts: [[24, 6], [32, 250], [20, 500]], w: 2.6 }],
    trees: [] },
  { id: 'sm7', course: 'saltmarsh', name: 'Kettle', par: 4, seed: 157, bearing: 20, exposure: 1.3, fill: 'fescue', tee: [0, 0], cup: [-4, 330], bounds: [-70, 70, -20, 367],
    note: 'Short, drivable in a following wind. A kettle of pots waits at the green.', fair: [{ pts: [[0, 30], [4, 140], [0, 240], [-4, 310]], w: 24 }], semi: 3, bank: 2,
    green: { x: -4, y: 328, rx: 11, ry: 10, a: .2, up: .5, tilt: [.012, -.014], tiers: [{ d: [0, 1], at: -4, h: .35, soft: 3 }], speed: 'fast', grain: [.2, -.1] },
    layers: [{ s: 'pot', x: -14, y: 310, rx: 3, ry: 2.8 }, { s: 'pot', x: 8, y: 310, rx: 3, ry: 2.8 }, { s: 'pot', x: -2, y: 300, rx: 3.2, ry: 2.8 }, { s: 'pot', x: 10, y: 340, rx: 3, ry: 2.8 }, { s: 'pot', x: -20, y: 224, rx: 3.4, ry: 3 }, { s: 'path', pts: [[-18, 6], [-24, 160], [-26, 350]], w: 2.6 }],
    trees: [] },
  { id: 'sm8', course: 'saltmarsh', name: 'Estuary', par: 4, seed: 163, bearing: 280, exposure: 1.5, fill: 'fescue', tee: [0, 0], cup: [-30, 352], bounds: [-100, 60, -20, 390],
    note: 'Hardest on the links. The estuary cuts in from the left; the green hangs on its bank.', fair: [{ pts: [[0, 30], [2, 150], [-8, 260], [-24, 330]], w: 24 }], semi: 3, bank: 2,
    green: { x: -29, y: 350, rx: 13, ry: 12, a: .3, up: .3, tilt: [-.012, -.006], bumps: [[-24, 354, .25, 5]], speed: 'fast', grain: [-.3, 0] },
    layers: [{ s: 'water', pts: [[-100, 220], [-58, 270], [-52, 340], [-60, 390]], w: 20 }, { s: 'pot', x: 16, y: 230, rx: 3.4, ry: 3 }, { s: 'pot', x: -12, y: 344, rx: 3, ry: 2.8 }, { s: 'waste', x: 36, y: 300, rx: 14, ry: 30 }, { s: 'path', pts: [[20, 6], [30, 200], [6, 380]], w: 2.6 }],
    trees: [] },
  { id: 'sm9', course: 'saltmarsh', name: 'Clubhouse Links', par: 5, seed: 173, bearing: 30, exposure: 1.2, fill: 'fescue', tee: [0, 0], cup: [14, 466], bounds: [-80, 90, -20, 505],
    note: 'Home along the burn to the old stone clubhouse. Reachable in two with a brave carry over the burn.', fair: [{ pts: [[0, 30], [-8, 160], [-2, 300]], w: 26 }, { pts: [[6, 352], [12, 440]], w: 24 }], semi: 3, bank: 2,
    lift: [{ type: 'swale', pts: [[-80, 330], [90, 334]], w: 14, h: 1.2 }],
    green: { x: 14, y: 464, rx: 15, ry: 12, a: -.1, up: .3, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: -3, h: .35, soft: 3 }], speed: 'medium', grain: [0, -.2] },
    layers: [{ s: 'water', pts: [[-80, 334], [0, 330], [90, 336]], w: 8 }, { s: 'pot', x: -2, y: 452, rx: 3.2, ry: 3 }, { s: 'pot', x: 28, y: 476, rx: 3, ry: 2.8 }, { s: 'pot', x: 20, y: 250, rx: 3.4, ry: 3 }, { s: 'path', pts: [[-24, 6], [-32, 300], [-10, 490]], w: 2.6 }],
    trees: [], crowd: [{ x: 36, y: 474, r: 7, n: 30 }] },
  // Heron Pines: inland heathland. Tight pine corridors, sandy waste, still air, slower greens with heavy tiers.
  { id: 'hp1', course: 'heron', name: 'First Pines', par: 4, seed: 201, bearing: 10, exposure: .7, tee: [0, 0], cup: [12, 326], bounds: [-65, 80, -20, 360],
    note: 'A gentle opener through the pines. Sandy waste guards the right.', fair: [{ pts: [[0, 30], [4, 140], [10, 240], [12, 305]], w: 30 }],
    green: { x: 12, y: 324, rx: 14, ry: 12, a: .1, up: .3, tilt: [-.004, -.008], tiers: [{ d: [0, 1], at: 6, h: .3, soft: 3 }], speed: 'slow', grain: [0, 0] },
    layers: [{ s: 'waste', x: 36, y: 200, rx: 10, ry: 40 }, { s: 'bunker', x: -4, y: 314, rx: 4, ry: 6 }, { s: 'bunker', x: 28, y: 330, rx: 4, ry: 6 }, { s: 'path', pts: [[-20, 6], [-24, 200], [-10, 345]], w: 2.6 }],
    trees: [{ x0: -65, x1: -32, y0: -10, y1: 360, n: 100, sp: 2 }, { x0: 48, x1: 80, y0: -10, y1: 360, n: 80 }, { x0: -24, x1: 48, y0: 342, y1: 360, n: 24 }] },
  { id: 'hp2', course: 'heron', name: 'Heron Pond', par: 3, seed: 211, bearing: 300, exposure: .6, tee: [0, 0], cup: [-10, 140], bounds: [-70, 70, -20, 180],
    note: 'All carry over the heron pond to a green tilted toward the water.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }],
    green: { x: -10, y: 139, rx: 14, ry: 11, a: -.2, up: .3, tilt: [0, -.014], bumps: [[-14, 144, .2, 5]], speed: 'medium', grain: [0, -.2] },
    layers: [{ s: 'water', x: -6, y: 100, rx: 28, ry: 22, a: -.1 }, { s: 'bunker', x: -28, y: 146, rx: 4, ry: 7 }, { s: 'bunker', x: 6, y: 154, rx: 6, ry: 3.6 }, { s: 'path', pts: [[22, 6], [32, 90], [10, 170]], w: 2.6 }],
    trees: [{ x0: -70, x1: -38, y0: -10, y1: 180, n: 50 }, { x0: 30, x1: 70, y0: 30, y1: 180, n: 50 }, { x0: -38, x1: 30, y0: 164, y1: 180, n: 20 }] },
  { id: 'hp3', course: 'heron', name: 'The Chute', par: 4, seed: 223, bearing: 90, exposure: .6, tee: [0, 0], cup: [-4, 352], bounds: [-55, 55, -20, 385],
    note: 'Narrow chute of tall pines. A punch-out if you stray; the green is wide open in front.', fair: [{ pts: [[0, 30], [-2, 150], [2, 260], [-4, 330]], w: 26 }],
    green: { x: -4, y: 350, rx: 13, ry: 12, a: 0, up: .2, tilt: [.006, -.008], bumps: [[0, 354, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'bunker', x: -18, y: 356, rx: 4, ry: 6 }, { s: 'bunker', x: 12, y: 220, rx: 4, ry: 8 }, { s: 'path', pts: [[-18, 6], [-20, 370]], w: 2.4 }],
    trees: [{ x0: -55, x1: -25, y0: -10, y1: 385, n: 110, h: [16, 22] }, { x0: 25, x1: 55, y0: -10, y1: 385, n: 130, h: [16, 22] }, { x0: -25, x1: 25, y0: 370, y1: 385, n: 18 }] },
  { id: 'hp4', course: 'heron', name: 'Heather Bowl', par: 5, seed: 233, bearing: 160, exposure: .7, tee: [0, 0], cup: [40, 510], bounds: [-70, 110, -20, 545],
    note: 'Sweeping right-to-left... then back right. Heather waste crosses at 260 m; the green sits in a bowl.', fair: [{ pts: [[0, 30], [-10, 150], [-6, 240]], w: 24 }, { pts: [[6, 290], [26, 430], [38, 490]], w: 24 }],
    lift: [{ type: 'plateau', x: 40, y: 510, rx: 24, ry: 20, h: .6, edge: .6 }],
    green: { x: 40, y: 508, rx: 14, ry: 12, a: .3, up: .3, tilt: [.006, -.01], bumps: [[44, 512, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'waste', pts: [[-70, 266], [0, 262], [110, 270]], w: 16 }, { s: 'bunker', x: 26, y: 500, rx: 4, ry: 7 }, { s: 'bunker', x: 54, y: 518, rx: 4, ry: 6 }, { s: 'bunker', x: -24, y: 160, rx: 5, ry: 10 }, { s: 'path', pts: [[22, 6], [22, 250], [70, 530]], w: 2.6 }],
    trees: [{ x0: -70, x1: -40, y0: -10, y1: 545, n: 90 }, { x0: 30, x1: 110, y0: -10, y1: 250, n: 110 }, { x0: 72, x1: 110, y0: 250, y1: 545, n: 60 }, { x0: -40, x1: 0, y0: 300, y1: 545, n: 50 }, { x0: 0, x1: 72, y0: 492, y1: 545, n: 18 }] },
  { id: 'hp5', course: 'heron', name: 'Old Cedar', par: 3, seed: 241, bearing: 40, exposure: .6, tee: [0, 0], cup: [8, 126], bounds: [-60, 70, -20, 165],
    note: 'A lone cedar guards the left of a tiny raised green. Short iron, all precision.', fair: [{ pts: [[0, 10], [0, 22]], w: 18 }, { pts: [[4, 96], [6, 110]], w: 18 }],
    lift: [{ type: 'plateau', x: 8, y: 126, rx: 18, ry: 15, h: 1.8, edge: .6 }],
    green: { x: 8, y: 125, rx: 11, ry: 9, a: .2, up: 0, tilt: [-.01, -.012], bumps: [[12, 128, .2, 4]], speed: 'fast', grain: [0, 0] },
    layers: [{ s: 'bunker', x: 22, y: 122, rx: 3.6, ry: 6 }, { s: 'bunker', x: 2, y: 140, rx: 6, ry: 3.4 }, { s: 'semi', x: 8, y: 125, rx: 18, ry: 15 }],
    trees: [[-8, 112, 6, 22], { x0: -60, x1: -26, y0: -10, y1: 165, n: 50 }, { x0: 34, x1: 70, y0: -10, y1: 165, n: 50 }, { x0: -26, x1: 34, y0: 150, y1: 165, n: 16 }] },
  { id: 'hp6', course: 'heron', name: 'Long Pines', par: 5, seed: 251, bearing: 230, exposure: .7, tee: [0, 0], cup: [-14, 488], bounds: [-75, 70, -20, 525],
    note: 'The longest walk in the pines. Stay in the corridor; the stream at 410 m decides the third.', fair: [{ pts: [[0, 30], [6, 160], [0, 300], [-10, 390]], w: 24 }, { pts: [[-12, 430], [-14, 470]], w: 22 }],
    lift: [{ type: 'swale', pts: [[-75, 412], [70, 416]], w: 12, h: 1.1 }],
    green: { x: -14, y: 486, rx: 14, ry: 12, a: -.1, up: .4, tilt: [.006, -.01], tiers: [{ d: [0, 1], at: 0, h: .4, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', pts: [[-75, 414], [0, 412], [70, 418]], w: 7 }, { s: 'bunker', x: 18, y: 290, rx: 5, ry: 9 }, { s: 'bunker', x: -28, y: 480, rx: 4, ry: 6 }, { s: 'bunker', x: 0, y: 500, rx: 6, ry: 3.4 }, { s: 'path', pts: [[22, 6], [28, 300], [12, 510]], w: 2.6 }],
    trees: [{ x0: -75, x1: -34, y0: -10, y1: 525, n: 140 }, { x0: 34, x1: 70, y0: -10, y1: 525, n: 140 }, { x0: -34, x1: 34, y0: 510, y1: 525, n: 18 }] },
  { id: 'hp7', course: 'heron', name: 'Sandhills', par: 4, seed: 263, bearing: 130, exposure: .8, fill: 'waste', tee: [0, 0], cup: [26, 312], bounds: [-60, 90, -20, 350],
    note: 'Fairway islands in the sandhills. Find grass off the tee and the rest is simple.', fair: [{ pts: [[0, 30], [4, 90]], w: 22 }, { pts: [[10, 170], [16, 260], [24, 292]], w: 26 }],
    green: { x: 26, y: 310, rx: 14, ry: 11, a: .2, up: .3, tilt: [-.008, -.01], bumps: [[30, 314, .2, 5]], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'semi', x: 26, y: 310, rx: 21, ry: 17 }, { s: 'bunker', x: 12, y: 304, rx: 4, ry: 6 }, { s: 'path', pts: [[-18, 6], [-14, 330]], w: 2.4 }],
    trees: [{ x0: -60, x1: -34, y0: -10, y1: 350, n: 50, h: [10, 14] }, { x0: 60, x1: 90, y0: -10, y1: 350, n: 50, h: [10, 14] }] },
  { id: 'hp8', course: 'heron', name: 'Ravine', par: 4, seed: 271, bearing: 350, exposure: .7, tee: [0, 0], cup: [-20, 300], bounds: [-80, 60, -20, 335],
    note: 'Downhill tee shot, then a short iron across a wooded ravine to a two-tier green.', fair: [{ pts: [[0, 30], [0, 140], [-8, 200]], w: 24 }, { pts: [[-16, 262], [-20, 282]], w: 20 }],
    lift: [{ type: 'plane', gx: 0, gy: -.012, y: 0 }, { type: 'swale', pts: [[-80, 232], [60, 230]], w: 30, h: 4 }],
    green: { x: -20, y: 298, rx: 13, ry: 11, a: 0, up: .3, tilt: [0, -.01], tiers: [{ d: [0, 1], at: 0, h: .45, soft: 3 }], speed: 'slow', grain: [0, 0] },
    layers: [{ s: 'rough', pts: [[-80, 232], [60, 230]], w: 22 }, { s: 'bunker', x: -6, y: 292, rx: 4, ry: 6 }, { s: 'path', pts: [[20, 6], [24, 320]], w: 2.4 }],
    trees: [{ x0: -80, x1: -40, y0: -10, y1: 335, n: 90 }, { x0: 30, x1: 60, y0: -10, y1: 335, n: 60 }, { x0: -40, x1: 30, y0: 220, y1: 244, n: 40, h: [14, 20] }, { x0: -40, x1: 30, y0: 320, y1: 335, n: 16 }] },
  { id: 'hp9', course: 'heron', name: 'Heron Home', par: 5, seed: 281, bearing: 280, exposure: .7, tee: [0, 0], cup: [6, 474], bounds: [-80, 85, -20, 510],
    note: 'Up the hill to the lodge. Two bunkers at the turn; a lake short right of the green tempts the brave.', fair: [{ pts: [[0, 30], [-14, 150], [-10, 270], [0, 380], [6, 452]], w: 24 }],
    lift: [{ type: 'plane', gx: 0, gy: .01, y: 0 }],
    green: { x: 6, y: 472, rx: 14, ry: 12, a: .1, up: .4, tilt: [-.006, -.01], tiers: [{ d: [0, 1], at: -2, h: .35, soft: 3 }], speed: 'medium', grain: [0, 0] },
    layers: [{ s: 'water', x: 34, y: 436, rx: 16, ry: 18, a: .2 }, { s: 'bunker', x: -32, y: 260, rx: 5, ry: 9 }, { s: 'bunker', x: 8, y: 270, rx: 5, ry: 8 }, { s: 'bunker', x: -10, y: 480, rx: 4, ry: 6 }, { s: 'path', pts: [[-28, 6], [-36, 300], [-20, 495]], w: 2.6 }],
    trees: [{ x0: -80, x1: -44, y0: -10, y1: 510, n: 120 }, { x0: 30, x1: 85, y0: -10, y1: 400, n: 120 }, { x0: 60, x1: 85, y0: 400, y1: 510, n: 30 }, { x0: -44, x1: 60, y0: 496, y1: 510, n: 20 }], crowd: [{ x: 26, y: 488, r: 7, n: 30 }] },
  ];
  for (const s of SPECS) if (!s.course) s.course = 'scout'; // the original nine
  // pool versions: a day plays from the pool that was live that day, so old dailies and challenges replay the same holes
  // versioned hole pools: a day draws from the last entry whose 'from' is on or before it. Pre-launch (Nelson, 2026-10-27): all 27
  // holes from day one; to change the pool after launch, append { from: '<future day>', ids: [...] } and never edit an old entry.
  const POOLS = [{ from: '0000-00-00', ids: SPECS.map(s => s.id) }];
  const poolFor = key => { let P = POOLS[0]; for (const q of POOLS) if (String(key) >= q.from) P = q; return P; };
  const cache = {};
  const hole = id => cache[id] || (cache[id] = build(SPECS.find(s => s.id === id)));
  const setSpec = spec => { const i = SPECS.findIndex(s => s.id === spec.id); if (i >= 0) SPECS[i] = spec; else SPECS.push(spec); delete cache[spec.id]; return hole(spec.id); }; // the editor
  const API = { SPECS, POOLS, poolFor, build, hole, setSpec, SID, ell, polyDist, inside };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfHoles = API;
})(typeof window !== 'undefined' ? window : globalThis);
// Scout Golf v3 skill controls ("new" controls). Two halves:
//  - features(): turns a raw gesture (screen points) into a few small integers for the stroke log. Browser only.
//  - resolve(): turns those logged integers plus the lie into the numbers the ball physics takes. Shared with the server,
//    so the replay sees exactly what the player's device saw (integers in, the same plain arithmetic out).
// Log fields added to a stroke: c ('swing' | 'flick' | 'push'), path (degrees, + = in-to-out), wob (0..100, 0 = silky), tx, ty (landing target, decimetres).
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), qi = (v, a, b) => clamp(Math.round(v), a, b);
  const KINDS = ['swing', 'flick', 'push'];
  const kindFor = club => club === 'P' ? 'push' : (club === 'PW' || club === 'GW' || club === 'SW' || club === 'LW') ? 'flick' : 'swing';
  const fam = club => club === 'D' || club === '3W' || club === '5W' ? 'wood' : club && club[club.length - 1] === 'i' ? 'iron' : '';
  const FULLK = { wood: 1.15, iron: .85 }; // woods want a long slow pullback, irons a medium controlled one
  const sgn = v => v > 0 ? 1 : v < 0 ? -1 : 0;
  // slope = { up: rise per metre along the aim (+ = uphill), side: rise per metre to the right (+ = ball above the feet, right-hander) }
  function resolve(e, slope) {
    const up = slope ? slope.up : 0, side = slope ? slope.side : 0;
    if (e.c === 'push') { const ov = Math.max(0, (e.wob || 0) - 12); return { p: clamp(e.p / 1000, 0, 1), sx: 0, sy: 0, acc: 0, q: 1 - Math.min(1, ov / 70), path: clamp(e.path || 0, -30, 30), shape: 0, fight: 0, pmul: 1, putt: 1 }; } // putter: the stroke's line and smoothness feed the face and the strike
    const fl = e.c === 'flick', fm = fam(e.club), path = (e.path + side * 60) * (fm === 'iron' ? 1.35 : 1); // irons: the path is everything                         // the lie bends the swing: above the feet pulls it in-to-out (draw)
    const wob = e.wob * (fl ? .5 : 1) * (fm === 'wood' ? 1.15 : fm === 'iron' ? .7 : 1) * (1 + (Math.abs(up) + Math.abs(side)) * 5);  // and a sloping stance makes clean contact harder
    const pathSx = -path / 3 * (fl ? .5 : 1), pad = e.sx;                          // path +9 deg = a 3-point draw on the pad scale (sx < 0 = draw)
    let sx, acc = 0, pmul = 1, sy = e.sy + up * 40, fight = 0;                      // uphill adds loft, downhill takes it off
    if (Math.abs(pad) < 1) { sx = pathSx * .8; acc += Math.abs(pathSx) * .15; }    // no intent: the path shapes it on its own, a bit wild
    else if (Math.abs(pathSx) < 1 || sgn(pad) === sgn(pathSx)) sx = pad + pathSx * .6; // the swing agrees with the strike: more shape, under control
    else { fight = Math.min(Math.abs(pad), Math.abs(pathSx)) / 10; sx = (pad + pathSx) * .4; pmul *= 1 - .15 * fight; acc += fight * 4; sy -= fight * 3; } // fighting: weak and squirty
    const over = Math.max(0, wob - 10); pmul *= 1 - Math.min(.3, over * .005); acc += Math.min(8, over * .08);
    const q = 1 - Math.min(1, over / 60);
    return { p: clamp(e.p / 1000 * pmul, .02, 1), sx: clamp(sx, -10, 10), sy: clamp(sy, -10, 10), acc, q, path, shape: clamp(sx, -10, 10), fight, pmul, up, side };
  }
  function words(r, c) {
    if (c === 'push') return 'Putt';
    const pa = Math.round(r.path), pw = Math.abs(pa) < 2 ? 'Square path' : pa > 0 ? `In-to-out ${pa}°` : `Out-to-in ${-pa}°`;
    const st = r.q >= .97 ? 'Flush' : r.q >= .75 ? 'Solid' : r.q >= .45 ? 'Thin' : 'Mishit';
    return `${pw} · ${st}${r.fight > .15 ? ' · fought the strike' : ''}`; }
  function short(r, c) { if (c === 'push') return ''; const pa = Math.round(r.path), sh = Math.abs(pa) < 2 ? 'Straight' : pa > 0 ? 'Draw' : 'Fade';
    return `${r.fight > .15 ? 'Squirt' : sh} · ${r.q >= .97 ? 'Flush' : r.q >= .75 ? 'Solid' : r.q >= .45 ? 'Thin' : 'Mishit'}`; }
  // ---- gesture -> integers (browser). pts: [[x, y, ms], ...] in screen px. full: px for a full backswing. ----
  function fitResidual(P) { // rms distance of points from a quadratic x(y) fit, a smoothness read
    const n = P.length; if (n < 4) return 0; let S = [0, 0, 0, 0, 0], T = [0, 0, 0]; const y0 = P[0][1];
    for (const [x, yy] of P) { const y = (yy - y0) / 100; let k = 1; for (let i = 0; i < 5; i++) { S[i] += k; k *= y; } T[0] += x; T[1] += x * y; T[2] += x * y * y; }
    const M = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]], det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M); if (Math.abs(D) < 1e-9) return 0; const co = [0, 1, 2].map(j => det(M.map((r, i) => r.map((v, k) => k === j ? T[i] : v))) / D);
    let s = 0; for (const [x, yy] of P) { const y = (yy - y0) / 100, f = co[0] + co[1] * y + co[2] * y * y; s += (x - f) ** 2; } return Math.sqrt(s / n); }
  const ang = (dx, dy) => Math.atan2(dx, -dy) * 180 / Math.PI; // 0 = straight up the screen, + = to the right
  function speedEnd(P, win = 70) { P = P.slice(); while (P.length > 2 && Math.hypot(P[P.length - 1][0] - P[P.length - 2][0], P[P.length - 1][1] - P[P.length - 2][1]) < 1) P.pop(); const E = P[P.length - 1]; let i = P.length - 1; while (i > 0 && E[2] - P[i - 1][2] <= win) i--; const S = P[Math.max(0, i - 1)], dt = Math.max(8, E[2] - S[2]);
    return Math.hypot(E[0] - S[0], E[1] - S[1]) / dt; }
  function features(pts, kind, full, club) {
    if (kind === 'swing' && FULLK[fam(club)]) full *= FULLK[fam(club)];
    if (!pts || pts.length < 3) return { err: 'short' };
    const S = pts[0], E = pts[pts.length - 1], ms = Math.max(1, Math.round(E[2] - S[2]));
    if (kind === 'swing') {
      let ib = 0; for (let i = 1; i < pts.length; i++) if (pts[i][1] > pts[ib][1]) ib = i;
      const B = pts[ib], back = B[1] - S[1]; if (back < full * .06) return { err: 'back' };
      if (E[1] > S[1] - full * .12) return { err: 'through' };                   // the swing has to go back through the ball and on
      const D = pts.slice(ib), aim = clamp(ang(E[0] - B[0], E[1] - B[1]), -30, 30);
      let i0 = D.findIndex(p => p[1] <= S[1] + full * .12); if (i0 < 0) i0 = 0; let i1 = D.findIndex(p => p[1] <= S[1] - full * .12); if (i1 <= i0) i1 = D.length - 1;
      const imp = ang(D[i1][0] - D[i0][0], D[i1][1] - D[i0][1]), path = qi((imp - aim) * 2, -30, 30);
      // smoothness: wobble off a smooth curve, plus tempo (rushing from the top, slowing through the ball)
      const L = Math.max(30, Math.hypot(E[0] - B[0], E[1] - B[1])), res = fitResidual(D) / L * 600;
      const tb = Math.max(1, B[2] - S[2]), td = Math.max(1, E[2] - B[2]), third = Math.max(2, Math.floor(D.length / 3));
      const sp = (a, b) => Math.hypot(D[b][0] - D[a][0], D[b][1] - D[a][1]) / Math.max(4, D[b][2] - D[a][2]);
      const vMid = sp(third, Math.min(D.length - 1, 2 * third)), vEnd = sp(Math.min(D.length - 2, 2 * third), D.length - 1);
      const decel = vMid > 0 && vEnd < vMid * .7 ? (1 - vEnd / vMid) * 40 : 0, rush = (tb / td < 1 ? (1 - tb / td) * 30 : 0) * (fam(club) === 'iron' ? .5 : 1)
        + (fam(club) === 'wood' ? (tb < 420 ? (420 - tb) / 420 * 30 : tb >= 500 ? -4 : 0) : 0); // woods: a rushed takeaway costs, a patient one is rewarded
      // club character: woods want a steady pullback (no jerks in the takeaway), irons a finesse tempo (about 3:1 back to down)
      let steady = 0, tempo = 0;
      if (fam(club) === 'wood' && ib >= 4) { const sv = []; for (let i = 1; i <= ib; i++) sv.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / Math.max(4, pts[i][2] - pts[i - 1][2]));
        const m = sv.reduce((a, b) => a + b, 0) / sv.length; if (m > 0) { const cv = Math.sqrt(sv.reduce((a, b) => a + (b - m) ** 2, 0) / sv.length) / m; steady = clamp((cv - .6) * 20, 0, 12); } }
      if (fam(club) === 'iron') { const r = tb / td; tempo = r >= 2 && r <= 4.5 ? -4 : r < 1.2 ? 6 : 0; }
      const wob = qi(res + decel + rush + steady + tempo, 0, 100), p = qi(back / full * 1000, 0, 1000);
      return { c: 'swing', p, aim, path, wob, ms, parts: { back, res, decel, rush, tb, td, ib, steady, tempo } };
    }
    const dx = E[0] - S[0], dy = E[1] - S[1], L = Math.hypot(dx, dy), aim = clamp(ang(dx, dy), kind === 'push' ? -40 : -30, 30);
    if (dy > -8 || L < 10) return { err: 'short' };
    const v = kind === 'push' ? speedEnd(pts, 120) : speedEnd(pts), vFull = vFullFor(kind, full, club);  // px per ms for a full putt / a full wedge (putts read a longer, steadier window)
    const p = qi(Math.pow(v / vFull, FEXP[kind]) * 1000, 0, 1000);                 // a gentle curve: more room for touch at the short end
    if (kind === 'push') { const k = Math.max(0, pts.length - 4), tail = ang(E[0] - pts[k][0], E[1] - pts[k][1]);   // putter: a stroke that wanders off its line opens or shuts the face
      return { c: 'push', p, aim: Math.round(aim * 5) / 10, path: qi((tail - aim) * .5, -30, 30), wob: qi(fitResidual(pts) / Math.max(30, L) * 300, 0, 100), ms }; }
    const k = Math.max(0, pts.length - 4), tail = ang(E[0] - pts[k][0], E[1] - pts[k][1]), path = qi((tail - aim) * .8, -30, 30);
    // wedges: a crisp flick accelerates through the end; one that dies out (end speed well under the stroke's peak) is a chunky, decelerating hit
    let peak = 0; for (let i = 2; i < pts.length; i++) peak = Math.max(peak, Math.hypot(pts[i][0] - pts[i - 2][0], pts[i][1] - pts[i - 2][1]) / Math.max(8, pts[i][2] - pts[i - 2][2]));
    const die = peak > 0 && v < peak * .6 ? (1 - v / peak) * 25 : 0;
    return { c: 'flick', p, aim, path, wob: qi(fitResidual(pts) / Math.max(30, L) * 300 + die, 0, 100), ms };
  }
  // flick/push speed scale: a casual phone flick runs ~1.5-2.5 px/ms, so a full wedge needs a genuinely fast flick; the lob wedge most of all
  const FEXP = { flick: 1.4, push: 1.2 }, VK = { PW: .016, GW: .017, SW: .018, LW: .021 };
  const vFullFor = (kind, full, club) => full * (kind === 'push' ? .008 : VK[club] || .016);
  const speedFor = (kind, full, club, p) => vFullFor(kind, full, club) * Math.pow(Math.max(0, p), 1 / FEXP[kind]);  // inverse, for the sweet-spot tick
  const fullFor = (kind, full, club) => kind === 'swing' && FULLK[fam(club)] ? full * FULLK[fam(club)] : full;
  const API = { KINDS, kindFor, fam, fullFor, speedFor, resolve, features, words, short };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfSwing = API;
})(typeof window !== 'undefined' ? window : globalThis);
// Scout Golf v3 rules: which holes a day uses, the wind for each stroke, and how a stroke log becomes a scorecard.
// Shared by the game, the solver, the tests and the server replay (api/_lib/replay/golf3.js).
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, SIM = node ? require('./sim.js') : root.GolfSim, HO = node ? require('./holes.js') : root.GolfHoles, SW = node ? require('./swing.js') : root.GolfSwing;
  const { msin, mcos, rad } = SIM.DM;
  function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // the day's sky: the same tables and weights as golf/presets.js (A2), kept here as plain numbers so the server can run it
  const WIND = { clear: [2, 7], overcast: [4, 10], rain: [8, 14], wind: [12, 18], fog: [0, 3] };
  const pick = (r, w) => { let x = r() * w.reduce((a, b) => a + b[1], 0); for (const [k, v] of w) if ((x -= v) < 0) return k; return w[0][0]; };
  function skyFor(key) { const r = rng(hash('golf-sky:' + key)), time = pick(r, [['dawn', 2], ['midday', 4], ['golden', 3], ['dusk', 1]]);
    const weather = pick(r, [['clear', 5], ['overcast', 2], ['wind', 2], ['rain', 1.2], ['fog', time === 'dawn' ? 2.5 : .6]]), W = WIND[weather];
    return { time, weather, mph: Math.round(W[0] + r() * (W[1] - W[0])), dir: Math.round(r() * 360) }; }
  // the hole pool is versioned by day (holes.js POOLS): a key always draws from the pool that was live on that day, so a round replays with the pool of its own day.
  const poolIds = key => HO.poolFor ? HO.poolFor(key).ids : HO.SPECS.map(s => s.id), v1 = key => poolIds(key).length <= 9; // a nine-hole pool plays all nine; a larger pool picks nine
  const byPar = (p, key) => HO.SPECS.filter(s => s.par === p && poolIds(key).includes(s.id)).map(s => s.id);
  // a daily: one par 3, one par 4, one par 5 from the seed. weekend: v1 = all nine in pool order; v2 = nine from the larger pool
  // (3 of each par, one course's holes favoured so the round has one setting's feel, then ordered 4-3-5-4-3-5-4-3-5... by par mix).
  function round(key, mode) { const sky = skyFor(key);
    if (mode === 'weekend') { if (v1(key)) return { key, mode, sky, holes: poolIds(key) };
      const r = rng(hash('golf3-weekend:' + key)), ids = poolIds(key), cs = [...new Set(ids.map(id => HO.SPECS.find(s => s.id === id).course))], home = cs[Math.floor(r() * cs.length)], pick = {};
      for (const p of [3, 4, 5]) { const L = byPar(p, key), own = L.filter(id => HO.SPECS.find(s => s.id === id).course === home), rest = L.filter(id => !own.includes(id)), out = [];
        const take = A => { const i = Math.floor(r() * A.length); out.push(A.splice(i, 1)[0]); }; const A = own.slice(), B = rest.slice();
        while (out.length < 3 && A.length) take(A); while (out.length < 3 && B.length) take(B); pick[p] = out; }
      const order = [4, 3, 5, 4, 3, 5, 4, 3, 5], k = { 3: 0, 4: 0, 5: 0 }; return { key, mode, sky, holes: order.map(p => pick[p][k[p]++]) }; }
    const r = rng(hash('golf3-holes:' + key)); return { key, mode: 'daily', sky, holes: [3, 4, 5].map(p => { const L = byPar(p, key); return L[Math.floor(r() * L.length)]; }) }; }
  // the wind for one stroke: the day's wind turned into the hole's frame, times the hole's exposure, with a gust from the seed
  function windFor(R, holeId, stroke) { const H = HO.hole(holeId), r = rng(hash(`gust:${R.key}:${holeId}:${stroke}`)), gust = .75 + r() * .5, turn = (r() * 2 - 1) * 12;
    const mps = R.sky.mph * .44704 * H.exposure * gust, a = rad(R.sky.dir + turn - H.bearing);
    return { v: [Math.round(msin(a) * mps * 100) / 100, Math.round(mcos(a) * mps * 100) / 100], mph: Math.round(R.sky.mph * H.exposure * gust), gust }; }
  const puttMax = d => Math.max(8, Math.min(32, d * 2 + 4));
  // one stroke. st = { ball, strokes, done, picked }. e = { a (centidegrees), p 0..1000, sx, sy -10..10, club, ms }
  function stroke(R, holeId, st, e) {
    const H = HO.hole(holeId), lie = H.surf(st.ball[0], st.ball[1]), d = Math.hypot(H.cup[0] - st.ball[0], H.cup[1] - st.ball[1]);
    let club = e.club; if (!SIM.CLUBS.some(c => c.id === club) || !SIM.allowed(club, lie)) club = SIM.suggest(d, lie);
    const w = windFor(R, holeId, st.strokes); let res, sk = null;
    if (e.c) { sk = SW.resolve({ ...e, c: club === 'P' ? 'push' : e.c }, slopeAt(H, st.ball, e.a / 100)); // new controls: gesture integers + the lie -> the strike
      res = SIM.shoot(H, st.ball, e.a / 100, club, sk.p, club === 'P' ? 0 : sk.sx, club === 'P' ? 0 : sk.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie, acc: sk.acc, strike: sk }); res.swing = sk; }
    else res = SIM.shoot(H, st.ball, e.a / 100, club, e.p / 1000, e.sx, e.sy, w.v, { puttMax: puttMax(d), ms: e.ms, lie });
    // landing target precision (decimetres in the log): the first bounce, or where it stopped / went in
    if (e.tx != null && club !== 'P' && !res.ob) { const L0 = res.landings[0] || res.drop || res.end; res.miss = Math.round(Math.hypot(L0[0] - e.tx / 10, L0[1] - e.ty / 10) * 10) / 10; }
    if (e.tx != null && club !== 'P' && res.ob) res.miss = 99;
    const n = { ball: st.ball, strokes: st.strokes + 1, putts: st.putts + (club === 'P' ? 1 : 0), done: false, picked: false, last: res };
    if (res.water) { n.strokes++; n.ball = res.drop; n.pen = 'water'; } else if (res.ob) { n.strokes++; n.pen = 'ob'; } else n.ball = res.end;
    if (res.holed) n.done = true; else if (n.strokes >= H.par + 4) { n.done = true; n.picked = true; n.strokes = H.par + 4; } // pick up at par + 4
    return n; }
  function slopeAt(H, b, aimDeg) { const g = H.grad(b[0], b[1]), a = rad(aimDeg), f = [msin(a), mcos(a)];
    return { up: g[0] * f[0] + g[1] * f[1], side: g[0] * f[1] - g[1] * f[0] }; }
  const start = holeId => ({ ball: HO.hole(holeId).tee.slice(), strokes: 0, putts: 0, done: false });
  // the scorecard from a log: entries { hole: 1-based index in the round, a, p, sx, sy, club, ms }
  function recordFrom(R, inputs) {
    const strokes = [], putts = [], picked = [], miss = []; let i = 0, abandoned = false;
    R.holes.forEach((id, k) => { let st = start(id); const M = []; while (!st.done && i < inputs.length && inputs[i].hole === k + 1) { st = stroke(R, id, st, inputs[i++]); if (st.last.miss != null) M.push(st.last.miss); } miss.push(M);
      if (!st.done) abandoned = true; strokes.push(st.strokes); putts.push(st.putts); picked.push(!!st.picked); });
    const par = R.holes.reduce((a, id) => a + HO.hole(id).par, 0), total = strokes.reduce((a, b) => a + b, 0);
    const all = miss.flat(), precision = all.length ? { shots: all.length, avg: Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10, best: Math.min(...all) } : null;
    return { holes: R.holes, strokes, putts, picked, total, toPar: total - par, abandoned: abandoned || i < inputs.length, miss, precision }; }
  // a challenge link: the round key, mode, name and the stroke log, packed small
  function pack(o) { const s = JSON.stringify([o.key, o.mode, o.name || '', o.inputs.map(e => e.c ? [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms, SW.KINDS.indexOf(e.c), e.path, e.wob, e.tx == null ? null : e.tx, e.ty == null ? null : e.ty] : [e.hole, e.a, e.p, e.sx, e.sy, e.club, e.ms])]);
    return (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s).toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unpack(t) { try { const b = t.replace(/-/g, '+').replace(/_/g, '/'), s = typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString();
    const [key, mode, name, L] = JSON.parse(s); return { key, mode, name, inputs: L.map(([hole, a, p, sx, sy, club, ms, c, path, wob, tx, ty], i) => { const e = { tick: i, hole, type: 'stroke', a, p, sx, sy, club, ms };
      if (c != null) { e.c = SW.KINDS[c]; e.path = path; e.wob = wob; if (tx != null) { e.tx = tx; e.ty = ty; } } return e; }) }; } catch (e) { return null; } }
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const API = { hash, rng, skyFor, round, windFor, stroke, slopeAt, start, recordFrom, puttMax, pack, unpack, dayKey };
  if (node) module.exports = API; else root.GolfRules = API;
})(typeof window !== 'undefined' ? window : globalThis);
