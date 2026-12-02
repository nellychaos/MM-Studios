// Difficulty harness, Scout Swing (DIFFICULTY.md "Scout Swing"). Bot golfers of five skill levels play the real Swing sim
// (golf-v3/sim.js through golf-v3/rules.js stroke(), the same code as the server replay). Each stroke is a real gesture: the
// bot draws the swipe as screen points (the swing: pull back, then up through the ball; the flick and the push: golf-v3/touch-sim.js,
// the phone stream simulator), and the game's own reader (golf-v3/swing.js features) turns it into the logged integers.
// What a bot sees is what the game shows a player (game.js): the suggested club, the target ring (the pin, or a spot down the
// fairway when the club does not reach), the sweet-spot tick for the pullback, and on the green the pace number and the slope grid.
// What it does with that is its level's: how far it reads the wind and the break, how well it picks a landing spot, and its hand
// (aim, power, the curve and the wobble of the swipe, the tempo).
// Measures, per skill level:
//   round   a Daily Round (3 holes) or a Weekend 9, as rules.js round() picks them for a day key
//   holes   every hole of the pool (the Range: one hole at a time), strokes to par and pick-ups
//   guided  a new player's first Daily (the three guided steps are hints only; the first hole is the guided hole)
const path = require('path');
const ROOT = process.env.DIFF_ROOT ? path.resolve(process.env.DIFF_ROOT) : path.resolve(__dirname, '../..');
const G3 = p => require(path.join(ROOT, 'golf-v3', p));
const SIM = G3('sim.js'), HO = G3('holes.js'), RU = G3('rules.js'), SWG = G3('swing.js'), TS = G3('touch-sim.js');
const L = require('./lib.js');

// The golfer's hand and head, per level. Assumptions, not measurements of people (as the Smash and Sixes bot tables):
//   aim     swipe direction spread, degrees (the swing's and the flick's direction is the shot's aim, game.js gestureShot)
//   pow     pullback or stroke-speed spread, share of the intended value, per shot; own = the spread of a player's lasting bias
//   bend    the curve of the downswing, px at a 164 px full swing (a phone held upright): the path, so draw and fade
//   jit     wobble of the downswing, px: a slow sway and a shake (the game reads it as wobble, so a thin or mishit strike, and as path)
//   decel   chance of easing off through the ball (read as wobble too)
//   tb, td  backswing and downswing time, ms (the tempo the game rewards: woods a patient takeaway, irons about 3:1)
//   wind    share of the crosswind the golfer aims off for (the sweet-spot tick already allows for the wind's effect on carry)
//   plan    share of the way from "carry it to the pin" (the tick) to "finish at the pin" on shots to the green
//   read    share of the putt's break the golfer plays (mean), and the spread of that read
//   pace    putt pace spread, share; the game shows the flat-equivalent length ("plays X m")
//   ease    game.js easeK for this player's rounds (wobble x 0.7 for the first two rounds, x 0.85 to round five)
const GOLF = {
  first:  { aim: 6,   pow: .14,  own: .08, bend: 4,   jit: 8, decel: .45, tb: 300, td: 160, wind: 0,   plan: 0,   read: .35, readSd: .5,  pace: .2,   ease: .7 },
  novice: { aim: 4.5, pow: .10,  own: .06, bend: 3,   jit: 6, decel: .3,  tb: 380, td: 145, wind: .25, plan: .3,  read: .55, readSd: .4,  pace: .15,  ease: .85 },
  median: { aim: 3.2, pow: .07,  own: .04, bend: 2.5, jit: 4, decel: .18, tb: 450, td: 130, wind: .5,  plan: .6,  read: .75, readSd: .3,  pace: .11,  ease: 1 },
  good:   { aim: 2.2, pow: .05,  own: .03, bend: 2,   jit: 3, decel: .08, tb: 500, td: 125, wind: .7,  plan: .85, read: .9,  readSd: .2,  pace: .08,  ease: 1 },
  expert: { aim: 1.4, pow: .035, own: .02, bend: 1.5, jit: 2, decel: .03, tb: 520, td: 120, wind: .85, plan: 1,   read: 1,   readSd: .12, pace: .055, ease: 1 } };
const W = { sway: .15, white: .35 }; // the wobble's shape: a slow sway and a shake, in units of jit
const FULL = 390 * .42; // game.js FULLPX on a 390 px wide phone
const LAUNCH = '2026-10-30';
// The assist levels: golf-v3/rules.js LEVELS (Beginner, Amateur, Pro, Elite; stored ids beginner, intermediate, advanced, elite). What a
// level shows (its aids) changes what the golfer can judge; Beginner's and Amateur's help in the strike is the sim's own (rules.js stroke
// plays at R.level). An aid the level does not show makes that judgement rougher (assumptions, as the hand table):
//   ring      the target ring: without it the aim spreads 15 percent more
//   tick      the sweet-spot tick: without it the power is judged from the club's carry, with the power spread again on top
//   preview   the landing preview: without it a golfer plans the finish 40 percent less
//   distance  the drag-distance ring and "plays X m": without them the putt pace spreads 35 percent more, a wedge's power 30 percent more
//   chip      the green-read chip: without it a golfer plays 15 percent less of the break, with 30 percent more spread
const LEVELS = RU.LEVELS, LEVEL_IDS = RU.LEVEL_IDS;

function golfer(skill, seed, level = 'intermediate') { const P = L.player(skill, seed), g0 = GOLF[skill], lv = LEVELS[level]; if (!lv) throw new Error('no Swing level ' + level);
  const a = lv.aids, g = Object.assign({}, g0, { flick: 1 }); if (!a.ring) g.aim *= 1.15; if (!a.preview) g.plan *= .6; if (!a.distance) { g.pace *= 1.35; g.flick = 1.3; } if (!a.chip) { g.read *= .85; g.readSd *= 1.3; }
  return Object.assign(P, { g, level, aids: a, powBias: L.gauss(P.r) * g0.own, aimBias: L.gauss(P.r) * g0.aim * .3 }); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const bearing = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) * 180 / Math.PI;
const rot = (pts, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y, t]) => [Math.round((x * c - y * s) * 10) / 10, Math.round((x * s + y * c) * 10) / 10, t]); }; // + = to the right (screen y down)

// ---- the swing gesture: pull back to `back` px, then up through the ball, as 120 Hz samples with their own times ----
function swingPts(P, back, club) { const g = P.g, r = P.r, full = SWG.fullFor('swing', FULL, club);
  const tb = Math.max(160, g.tb * (1 + .2 * L.gauss(r))), td = Math.max(70, g.td * (1 + .18 * L.gauss(r))), through = full * (.55 + .3 * r());
  const bend = L.gauss(r) * g.bend, ph = r() * 6.28, ph2 = r() * 6.28, decel = r() < g.decel, pts = [], dt = 1000 / 120;
  for (let t = 0; t <= tb; t += dt) { const k = t / tb, y = back * (1 - Math.cos(Math.PI * k)) / 2; pts.push([L.gauss(r) * .7 + Math.sin(k * 3 + ph) * g.jit * .3, y + L.gauss(r) * .7, t]); }
  const len = back + through;
  for (let u = 0, t = 0; u < 1;) { u = Math.min(1, u + dt / td * (decel && u > .7 ? .45 : 1)); t += dt; // easing off: the last 30 percent at under half speed
    const y = back - len * u, x = bend * Math.sin(Math.PI * u) + g.jit * (W.sway * Math.sin(u * 9 + ph) + W.white * L.gauss(r)) + L.gauss(r) * .7;
    pts.push([x, y + L.gauss(r) * .7, tb + t]); }
  return pts.map(([x, y, t]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(t * 10) / 10]); }

// the logged stroke for a gesture: the game's reader, the first-rounds easing, the aim (game.js gestureShot)
function strokeOf(P, pts, kind, club, aim, tgt) { const f = SWG.features(pts, kind, FULL, club); if (f.err) return null;
  if (f.p < (kind === 'swing' ? 20 : 6)) return null; f.wob = Math.round(f.wob * P.g.ease); const putt = club === 'P', a = (((aim + f.aim) % 360) + 360) % 360;
  const e = { a: Math.round(a * 100), p: f.p, sx: 0, sy: 0, club, ms: f.ms, c: f.c, path: f.path, wob: f.wob, set: 'starter' };
  if (!putt && tgt) { e.tx = Math.round(tgt[0] * 10); e.ty = Math.round(tgt[1] * 10); } return e; }

// ---- what the golfer means to do ----
// the target and club the game offers (game.js address + retarget)
function offer(H, b) { const lie = H.surf(b[0], b[1]), d = dist(H.cup, b), club = SIM.suggest(d, lie), c = SIM.CLUBS.find(k => k.id === club), pw = (SIM.SURF[lie] || {}).pow || 1;
  let T = H.cup; if (c.carry && c.carry * pw * 1.08 < d) T = H.alongFairway(b, c.carry * pw + 12) || H.cup; return { lie, d, club, T }; }
// the sweet-spot tick: the power that carries the target in calm strike with the wind (game.js sweetP)
function tickP(H, b, aim, club, want, w, lie) { const meas = p => { const r = SIM.shoot(H, b, aim, club, p, 0, 0, w, { lie, calm: true, lieV: LV, ballV: BV }); if (r.carry) return r.carry; const T = r.trace[r.trace.length - 1]; return T ? dist(T, b) : dist(r.end, b); }; let lo = .02, hi = 1; // a test shot into water or out of bounds: how far it flew
  if (meas(hi) < want) return 1; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (meas(m) < want) lo = m; else hi = m; } return (lo + hi) / 2; }
// a planned shot to the green: the power that finishes nearest the pin (landing plus roll), calm strike, with the wind
function finishP(H, b, aim, club, w, lie, p0) { let best = p0, bd = 1e9; for (const k of [.7, .76, .82, .88, .94, 1, 1.06, 1.12]) { const p = clamp(p0 * k, .02, 1), r = SIM.shoot(H, b, aim, club, p, 0, 0, w, { lie, calm: true, lieV: LV, ballV: BV });
    if (r.water || r.ob) continue; const dd = r.holed ? 0 : dist(r.end, H.cup); if (dd < bd) { bd = dd; best = p; } } return best; }
// the aim-off for the crosswind: where a calm strike lands across the line, turned back into degrees
function windAim(H, b, aim, club, p, w, lie, want) { const r = SIM.shoot(H, b, aim, club, p, 0, 0, w, { lie, calm: true, lieV: LV, ballV: BV }), L0 = r.landings[0] || r.end, D = Math.max(5, dist(L0, b));
  const a = aim * Math.PI / 180, side = (L0[0] - b[0]) * Math.cos(a) - (L0[1] - b[1]) * Math.sin(a); return -Math.atan2(side, Math.max(D, want)) * 180 / Math.PI; }

// the putt a perfect reader would hit: the aim off the hole and the pace in the middle of the region that holes (or, from far,
// that finishes nearest). A grid of aims and paces round the flat-equivalent pace; each point scored with its neighbours.
const PK = [.94, 1.04, 1.16, 1.32, 1.52, 1.75];
function idealPutt(H, b, lie) { const d = dist(H.cup, b), pm = RU.puttMax(d), pin = bearing(b, H.cup), noPin = RU.flagOut(d, 'P'), pFlat = Math.min(1, Math.sqrt((d + .35) / pm)), memo = new Map();
  const roll = (a, k) => { const key = a.toFixed(2) + '|' + k; if (memo.has(key)) return memo.get(key); const r = SIM.shoot(H, b, pin + a, 'P', Math.min(1, pFlat * k), 0, 0, [0, 0], { puttMax: pm, lie, calm: true, noPin });
    const v = r.holed ? -1 : dist(r.end, H.cup); memo.set(key, v); return v; };
  const pick = (A, K) => { let best = null; for (let i = 0; i < A.length; i++) for (let j = 0; j < K.length; j++) { let s = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = A[i + di], k = K[j + dj]; s += a == null || k == null ? 3 : Math.min(3, Math.max(0, roll(a, k))); }
      if (!best || s < best.s) best = { s, a: A[i], k: K[j] }; } return best; };
  const c = pick([-8, -6, -4, -2, 0, 2, 4, 6, 8], PK), A = [], K = [];   // coarse, then fine round the best
  for (let a = c.a - 1.5; a <= c.a + 1.501; a += .5) A.push(Math.round(a * 1000) / 1000); for (const f of [.95, 1, 1.05]) K.push(Math.round(c.k * f * 1000) / 1000);
  const f = pick(A, K); return { a: f.a, p: Math.min(1, pFlat * f.k), v: roll(f.a, f.k), pin, pFlat }; }

// ---- one stroke ----
// LV: the lie version of the round being played (rules.js liesV; LIES.md): the tick and the plans read the lie kind as the game's tick does
let LV = 1, BV = 1; // BV: the ball version of the round (rules.js ballV; golf-v3/BALL.md)
function shot(R, id, st, P, k) { LV = RU.liesV ? RU.liesV(R) : 1; BV = RU.ballV ? RU.ballV(R) : 1; const H = HO.hole(id), b = st.ball, g = P.g, r = P.r, w = RU.windFor(R, id, st.strokes).v, of = offer(H, b); let club = of.club;
  if (club === 'P') { const I = idealPutt(H, b, of.lie), read = g.read + L.gauss(r) * g.readSd, a = I.a * read + L.gauss(r) * (.3 + g.aim * .2) + P.aimBias * .3;
    const p = clamp((I.pFlat + (I.p - I.pFlat) * read) * (1 + L.gauss(r) * g.pace + P.powBias), .02, 1), vF = SWG.speedFor('push', FULL, 'P', 1);
    const s = Math.pow(p, 1 / .75); let pts = TS.sim('push', s, 120, (P.seed * 131 + st.strokes * 17 + k * 7) >>> 0, 'fixed', vF); pts = rot(pts, a * 2);
    return strokeOf(P, pts, 'push', 'P', I.pin, null) || strokeOf(P, TS.sim('push', Math.max(s, .08), 120, 1, 'fixed', vF), 'push', 'P', I.pin, null); }
  if (g.plan > .25 && of.T !== H.cup) for (let i = SIM.clubIndex(club); i < SIM.CLUBS.length - 2; i++) { // laying up: the target ring shows water and out of bounds, so a planner takes less club
    const c = SIM.CLUBS[i], T = H.alongFairway(b, c.carry * ((SIM.SURF[of.lie] || {}).pow || 1) + 12) || H.cup, a0 = bearing(b, T);
    if (!SIM.allowed(c.id, of.lie)) continue; const t = SIM.shoot(H, b, a0, c.id, tickP(H, b, a0, c.id, dist(T, b), w, of.lie), 0, 0, w, { lie: of.lie, calm: true });
    if (!t.water && !t.ob) { of.club = c.id; of.T = T; break; } }
  club = of.club; const want = dist(of.T, b), aim0 = bearing(b, of.T), kind = SWG.kindFor(club);
  let p = tickP(H, b, aim0, club, want, w, of.lie); if (!P.aids.tick) p = clamp(p * (1 + L.gauss(r) * g.pow), .02, 1); // no tick: the club's carry is a rougher guide
  if (of.T === H.cup && g.plan > 0) p = p + (finishP(H, b, aim0, club, w, of.lie, p) - p) * g.plan;
  const aim = aim0 + (g.wind ? windAim(H, b, aim0, club, p, w, of.lie, want) * g.wind : 0), pHand = clamp(p * (1 + L.gauss(r) * g.pow * (kind === 'flick' ? g.flick : 1) + P.powBias), .02, 1), aErr = L.gauss(r) * g.aim + P.aimBias;
  let e = null;
  for (let tries = 0; !e && tries < 4; tries++) { let pts;
    if (kind === 'swing') pts = swingPts(P, pHand * SWG.fullFor('swing', FULL, club), club);
    else { const vF = SWG.speedFor('flick', FULL, club, 1); pts = TS.sim('flick', Math.pow(pHand, 1 / 1.2), 120, (P.seed * 131 + st.strokes * 17 + k * 7 + tries) >>> 0, 'fixed', vF); }
    const ar = aim * Math.PI / 180, tgt = [b[0] + Math.sin(ar) * want, b[1] + Math.cos(ar) * want]; // the ring where the golfer put it: on the aimed line
    e = strokeOf(P, rot(pts, aErr), kind, club, aim, tgt); }
  return e || { a: Math.round(((aim % 360) + 360) % 360 * 100), p: Math.round(pHand * 1000), sx: 0, sy: 0, club, ms: 600, c: kind, path: 0, wob: 40, set: 'starter' }; }

// one hole: strokes, putts, picked up, penalties, the strike of each full shot
function hole(R, id, P, k) { let st = RU.start(id); const S = { fair: 0, tee: 0, gir: false, q: [] }, H = HO.hole(id);
  while (!st.done) { const e = shot(R, id, st, P, k); e.hole = k; const n = RU.stroke(R, id, st, e);
    if (n.last && n.last.swing && e.club !== 'P') S.q.push(n.last.swing.q);
    if (st.strokes === 0 && H.par > 3) { S.tee = 1; S.fair = /fairway|fringe|green/.test(H.surf(n.ball[0], n.ball[1])) && !n.pen ? 1 : 0; }
    if (!S.gir && n.strokes <= H.par - 2 && H.surf(n.ball[0], n.ball[1]) === 'green') S.gir = true; st = n; }
  return { strokes: st.strokes, toPar: st.strokes - H.par, putts: st.putts, picked: !!st.picked, par: H.par, ...S }; }

const dayKeys = (n, from = '2026-11-04') => { const d0 = new Date(from + 'T00:00:00Z'), out = []; for (let i = 0; i < n; i++) { const d = new Date(d0.getTime() + i * 864e5); out.push(d.toISOString().slice(0, 10)); } return out; };

// rounds: o = { skill, players, days, mode: 'daily' | 'weekend', level (rules.js LEVELS id; Amateur, the Daily's default), ease (game.js easeK for these rounds), from (first day key) }
const MEMO = new Map(); // the sims are deterministic, so the same request gives the same rounds: curves that share a sample measure it once
function rounds(o) { const mk = JSON.stringify(o); if (MEMO.has(mk)) return MEMO.get(mk); const out = [], keys = dayKeys(o.days || 14, o.from);
  for (let i = 0; i < (o.players || 4); i++) for (const key of keys) { const P = golfer(o.skill, 7001 + i * 104729 + (o.seed || 0), o.level); if (o.ease != null) P.g = Object.assign({}, P.g, { ease: o.ease });
    const R = Object.assign(RU.round(key, o.mode || 'daily'), { level: P.level }), H = R.holes.map((id, k) => hole(R, id, P, k + 1)); // the sim helps at R.level
    out.push({ key, toPar: H.reduce((a, h) => a + h.toPar, 0), strokes: H.reduce((a, h) => a + h.strokes, 0), putts: H.reduce((a, h) => a + h.putts, 0), picked: H.filter(h => h.picked).length, holes: H }); }
  const x = summarise(out); MEMO.set(mk, x); return x; }
function summarise(out) { const H = out.flatMap(r => r.holes), tp = out.map(r => r.toPar);
  return { n: out.length, rounds: out, toPar: L.avg(tp), p10: L.q(tp, .1), med: L.q(tp, .5), p90: L.q(tp, .9), sd: Math.sqrt(L.avg(tp.map(x => (x - L.avg(tp)) ** 2))),
    pickedHoles: L.share(H, h => h.picked), cleanRound: L.share(out, r => !r.picked), puttsPerHole: L.avg(H.map(h => h.putts)), threePutt: L.share(H, h => h.putts >= 3),
    fairway: L.avg(H.filter(h => h.tee).map(h => h.fair)), gir: L.share(H, h => h.gir), flush: L.share(H.flatMap(h => h.q), q => q >= .97), mishit: L.share(H.flatMap(h => h.q), q => q < .45),
    byPar: Object.fromEntries([3, 4, 5].map(p => [p, L.avg(H.filter(h => h.par === p).map(h => h.toPar))])) }; }

// the Range: each hole the game's Range offers (game.js holeIds: not retired) on its own, at its o.pin (default the middle pin), o.tries
// plays per player. The game's Range is a round of mode 'practice' (game.js startRound): the new drops and lies always (rules.js dropsV,
// liesV), and today's wind. So each try here is a practice round on its own day (one wind each, from o.from), at the round's level. Before
// 2026-11-19 every try played the daily round of 2026-11-04: the old drops (The Island and Tide Pool failed SW6 there) and one wind
function holes(o) { const ids = o.ids || HO.SPECS.filter(s => !s.retired).map(s => s.id), P0 = o.players || 3, T0 = o.tries || 2, keys = dayKeys(P0 * T0, o.from), out = {};
  const R = keys.map(key => Object.assign(RU.round(key, 'weekend'), { mode: 'practice', level: o.level || 'intermediate' }));
  for (const id of ids) { const L0 = []; for (let i = 0; i < P0; i++) { const P = golfer(o.skill, 9001 + i * 7919 + (o.seed || 0), o.level); for (let t = 0; t < T0; t++) L0.push(hole(Object.assign({}, R[i * T0 + t], { holes: [id] }), id + '@' + (o.pin || 'M'), P, 1)); }
    out[id] = { par: L0[0].par, toPar: L.avg(L0.map(h => h.toPar)), picked: L.share(L0, h => h.picked), name: HO.hole(id + '@' + (o.pin || 'M')).name }; }
  return out; }

// a new player's first Daily, at Beginner (game.js levelFor): the first hole is the guided hole (the guided steps are hints), ease 0.7
function guided(o) { return rounds({ skill: o.skill || 'first', players: o.players || 6, days: o.days || 14, ease: .7, seed: o.seed, level: o.level || 'beginner' }); }

module.exports = { W, GOLF, LEVELS, LEVEL_IDS, golfer, swingPts, strokeOf, shot, hole, rounds, holes, guided, idealPutt, dayKeys, SIM, HO, RU, SWG, LAUNCH };
