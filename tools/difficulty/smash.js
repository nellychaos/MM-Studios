// Difficulty harness, Scout Smash (DIFFICULTY.md). Bot players of five skill levels play the real sim (smash/sim.js) through the real
// swipe grammar (smash/coach.js shape and serveShape): each swing is a noisy swipe drawn from the drill coach's ideal swipe, so a drop
// shot drawn a little too long becomes a slice, as it would for a person. Measures, per helper and skill level:
//   guided  the guided first match (smash/tutorial.js, its own setups and checks): tries to the first success and to each step's target
//   drills  the success rate of each Practice drill (one shot type each: rally, high, short, low, wide, volley, drop, serve, kick)
//   match   points won, rally length, aces and double faults against the opponent of each tier
//   daily   the Daily Tiebreak (core/games.js picks) at a helper: win rate and the spread of the points Scout scores
// Nothing here changes the sim; the bots use their own random numbers.
const path = require('path');
const ROOT = process.env.DIFF_ROOT ? path.resolve(process.env.DIFF_ROOT) : path.resolve(__dirname, '../..'); // DIFF_ROOT: measure another checkout (run.js --before)
const C = require(path.join(ROOT, 'smash/config.js')), Sim = require(path.join(ROOT, 'smash/sim.js')), Sc = require(path.join(ROOT, 'smash/scoring.js'));
const Coach = require(path.join(ROOT, 'smash/coach.js')), Tut = require(path.join(ROOT, 'smash/tutorial.js')), Games = require(path.join(ROOT, 'core/games.js'));
const L = require('./lib.js');

const HZ = C.hz, DEG = Math.PI / 180;
const HELPERS = ['beginner', 'intermediate', 'advanced', 'elite']; // Coach, Hints, Light, Off
const helperName = g => C.guides[g].label;
// a first-timer's swipe: a plain, steady swipe up (no whip, no hook), as the guided match's first prompt asks
const PLAIN = { segs: [[0, -150, 220, '']] };

// ---------- the swipe: the coach's ideal swipe for a shot, drawn by a person of this level ----------
function swipe(P, id, rotDeg) {
  const g = id === 'plain' ? PLAIN : Coach.GEST[id], size = Math.exp(L.gauss(P.r) * P.gest), pace = Math.exp(L.gauss(P.r) * P.gest * 0.6);
  const rot = (rotDeg + L.gauss(P.r) * P.ang) * DEG, cs = Math.cos(rot), sn = Math.sin(rot);
  const pts = [[0, 0, 0]]; let t = 0, x = 0, y = 0;
  for (const [dx0, dy0, ms0, e] of g.segs) {
    const k1 = size * Math.exp(L.gauss(P.r) * P.gest * 0.5), dx = dx0 * k1, dy = dy0 * k1, ms = ms0 * pace, n = Math.max(1, Math.round(ms / 16));
    for (let i = 1; i <= n; i++) { const u = i / n, k = e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u; pts.push([t + ms * u, x + dx * k, y + dy * k]); }
    t += ms; x += dx; y += dy;
  }
  const R = pts.map(([ms, px, py]) => [ms, px * cs - py * sn, px * sn + py * cs]), e = R[R.length - 1];
  return { x0: 0, y0: 0, x: e[1], y: e[2], pts: R };
}
const tapKeys = k => [{ type: 'keys', [k]: 1 }, { type: 'keys' }];

// ---------- the player: serves and swings. o.plan(S, P) picks the swipe for an incoming ball: { id, rot, key } ----------
function driver(P, o) {
  o = o || {}; const st = { hitFor: -1, sw: null, at: 0, serveAt: null, serveSw: null, readyAt: 0 };
  return S => {
    const H = S.pl.H, evs = [];
    if (st.S !== S) { st.S = S; st.hitFor = -1; st.sw = null; st.serveAt = null; st.readyAt = 0; } // a new point
    if (S.server === 'H' && S.phase === 'ready') {
      if (!st.readyAt) st.readyAt = S.tick + Math.round((0.4 + P.r() * 0.6) * HZ);
      if (S.tick >= st.readyAt) { st.readyAt = 0; const sv = (o.serve || defaultServe)(S, P); st.serveDraw = sv; if (sv.key) evs.push(...tapKeys(sv.key)); evs.push({ type: 'toss' }); }
    }
    if (S.server === 'H' && S.phase === 'toss' && !H.swing && st.serveAt == null) {
      const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g;
      const sv = st.serveDraw || defaultServe(S, P), sh = Coach.serveShape(swipe(P, sv.id, sv.rot), 1, false);
      if (sv.slice) evs.push(...tapKeys(S.side === 'deuce' ? 'd' : 'a')); // A/D during the toss: a slice serve
      st.serveAt = S.tick + Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ) + Math.round((P.own + L.gauss(P.r) * P.sd) * HZ / 1000);
      st.serveSw = { type: 'swing', ax: sh.ax, power: sh.power, kind: sh.kind };
    }
    if (st.serveAt != null && S.phase === 'toss' && !H.swing && S.tick >= st.serveAt) { evs.push(st.serveSw); st.serveAt = null; }
    if (S.phase !== 'toss') st.serveAt = null;
    if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing && !H.passed) {
      if (st.hitFor !== S.lastHitTick) {
        st.hitFor = S.lastHitTick; const pl = (o.plan || defaultPlan)(S, P);
        if (pl.key) evs.push(...tapKeys(pl.key));
        if (pl.stance) { const away = -(Math.sign(H.plan.cx - H.x) || 1); evs.push(...tapKeys(away * H.f > 0 ? 'd' : 'a')); }
        const sh = Coach.shape(swipe(P, pl.id, pl.rot), 1, false, false);
        st.sw = { type: 'swing', ax: sh.ax, power: sh.power, spin: sh.spin, kind: sh.kind }; st.err = P.own + L.gauss(P.r) * P.sd; st.kind = sh.kind;
      }
      const dur = Sim.swingDur(S, H, st.sw.power);
      if (S.tick >= H.plan.tick - Math.round(dur * HZ) + Math.round(st.err * HZ / 1000)) evs.push(st.sw);
    }
    return evs;
  };
}
// first serve: the flat swipe toward the box; second serve: a reader pulls the pad down first for a kick
function defaultServe(S, P) {
  const side = S.side === 'deuce' ? 1 : -1, second = S.serveNo === 2;
  if (second && P.r() < P.read) return { id: 'kick', rot: side * 8, key: 's' };
  return { id: P.read > 0 ? 'serve' : 'plain', rot: side * 10 };
}
// in a rally: a reader plays the coach's read of the ball; everyone else a topspin rally swipe (a first-timer: a plain swipe up)
function defaultPlan(S, P) {
  const H = S.pl.H, aim = (P.r() - 0.5) * 30;
  if (P.r() < P.read) {
    const rec = Sim.readBall(S, H) || {};
    switch (rec.key) {
      case 'volley': return { id: 'net', rot: aim };
      case 'high': return { id: 'high', rot: aim, key: 's' };
      case 'low': return { id: 'low', rot: aim };
      case 'short': return { id: 'short', rot: aim, key: 'w' };
      case 'wide': return { id: 'wide', rot: wideRot(S), stance: true };
    }
    return { id: 'rally', rot: aim };
  }
  return { id: P.read > 0 ? 'rally' : 'plain', rot: aim };
}

// the coach's wide swipe goes up and to the left (about 32 degrees): cross-court from a ball wide on Scout's right. From the left, mirrored
const wideRot = S => ((S.pl.H.plan.cx - S.pl.H.x) * S.pl.H.f >= 0 ? 0 : 64);

// ---------- run one point with a driver; returns the sim state ----------
function point(cfg, setup, drive, maxS) {
  const S = Sim.create(cfg, setup), max = (maxS || 40) * HZ;
  while (S.phase !== 'over' && S.tick < max) { for (const e of drive(S)) Sim.input(S, e); Sim.step(S); }
  return S;
}
const kit = { racquet: 'carrot100', strings: 'poly', tension: 55 };
// o.mods: equipment upgrades on that racquet (smash/sim.js upgradeKit, REWARDS.md), for the curve that keeps skill ahead of upgrades
const modsOf = o => (o.mods ? { mods: o.mods } : {});

// ---------- drills: one shot type each. The player is told the drill, so they play its swipe and its footwork ----------
const DRILL_PLAN = { rally: 'rally', high: 'high', short: 'short', low: 'low', wide: 'wide', net: 'net', drop: 'drop' };
const DRILL_KEY = { high: 's', short: 'w' };
function drills(o) {
  const out = {};
  for (const g of o.helpers) for (const sk of o.skills) for (const d of o.only || Object.keys(C.drills)) {
    let good = 0, n = 0;
    for (let p = 0; p < o.players; p++) {
      const P = L.player(sk, 9000 + p * 31 + sk.length);
      for (let b = 0; b < o.balls; b++) {
        const drive = driver(P, {
          plan: S => ({ id: DRILL_PLAN[d] || 'rally', rot: d === 'wide' ? wideRot(S) : (P.r() - 0.5) * 20, key: DRILL_KEY[d], stance: d === 'wide' }),
          serve: S => (d === 'kick' ? { id: 'kick', rot: (S.side === 'deuce' ? 1 : -1) * 8, key: 's' } : { id: 'serve', rot: (S.side === 'deuce' ? 1 : -1) * 10 }) });
        const S = point(C, { seed: 300 + p * 101 + b, opp: 'machine', surface: 'hard', drill: d, side: b % 2 ? 'ad' : 'deuce', guides: g, ...kit }, drive, 25);
        n++; if (S.result && S.result.winner === 'H') good++;
      }
    }
    (out[g] = out[g] || {})[sk] = (out[g][sk] || {}); out[g][sk][d] = good / n;
  }
  return out;
}

// ---------- matches: points against an opponent, alternating the serve ----------
function points(o) {
  const res = { won: 0, n: 0, shots: [], acesFor: 0, acesAgainst: 0, dfFor: 0, svcPts: 0, rtnPts: 0, firstIn: 0, firstN: 0, inPlay: 0, swings: 0 };
  for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 7000 + p * 17), drive = driver(P);
    for (let i = 0; i < o.points; i++) {
      const server = i % 2 ? 'O' : 'H', S = point(C, { seed: 4000 + p * 977 + i * 31, opp: o.opp, surface: o.surface || 'hard', guides: o.guides, server, side: (i >> 1) % 2 ? 'ad' : 'deuce', ...kit, ...modsOf(o) }, drive);
      if (!S.result) continue;
      res.n++; if (S.result.winner === 'H') res.won++; res.shots.push(S.result.shots);
      const how = S.result.how;
      if (server === 'H') { res.svcPts++; if (how === 'ace' && S.result.winner === 'H') res.acesFor++; if (how === 'double fault') res.dfFor++; }
      else { res.rtnPts++; if ((how === 'ace' || how === 'service winner') && S.result.winner === 'O') res.acesAgainst++; }
      const faults = S.log.filter(e => e.type === 'fault');
      if (server === 'H') { res.firstN++; if (!(faults.length && faults[0].n === 1)) res.firstIn++; }
    }
  }
  return { win: res.won / res.n, rally: L.avg(res.shots), rallyMed: L.q(res.shots, 0.5), acesFor: res.acesFor / Math.max(1, res.svcPts), acesAgainst: res.acesAgainst / Math.max(1, res.rtnPts), df: res.dfFor / Math.max(1, res.svcPts), firstIn: res.firstIn / Math.max(1, res.firstN), n: res.n };
}

// ---------- the Daily Tiebreak: the real day's opponent, surface, seeds and first server ----------
// the Daily under the day's own rule (core/games.js ruleOf: from 2026-11-02 the format and the start score change by weekday), as
// api/_lib/replay/smash.js replays it: the start score, then point p on seed (day seed + (p - 1) x 7919)
function dailyKeys(n, from) { const out = [], d0 = Date.parse((from || '2026-11-02') + 'T00:00:00Z'); for (let i = 0; i < n; i++) out.push(new Date(d0 + i * 864e5).toISOString().slice(0, 10)); return out; }
function daily(o) {
  const scores = [], wins = [], byTier = {}, byRule = {};
  const keys = dailyKeys(o.days, o.from);
  for (let p = 0; p < o.players; p++) for (const key of keys) {
    const day = Games.today('smash', key), rule = day.rule || { id: 'standard', format: C.daily.format };
    if (o.rule && rule.id !== o.rule) continue;
    const P = L.player(o.skill, 5000 + p * 13), drive = driver(P), M = Sc.newMatch(C.formats[rule.format || C.daily.format], day.firstServer);
    if (rule.start) M.points = [...rule.start];
    for (let pt = 1; M.winner == null && pt <= 80; pt++) {
      const S = point(C, { seed: (day.seed + (pt - 1) * 7919) >>> 0, opp: day.opp, surface: day.surface, guides: o.guides, server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M), ...kit, ...modsOf(o) }, drive, 300);
      Sc.point(M, S.result && S.result.winner === 'H' ? 0 : 1);
    }
    scores.push(M.points[0]); wins.push(M.winner === 0);
    const t = C.opponents[day.opp].tier; (byTier[t] = byTier[t] || []).push(M.winner === 0);
    (byRule[rule.id] = byRule[rule.id] || []).push(M.winner === 0);
  }
  return { win: L.share(wins, x => x), p10: L.q(scores, 0.1), med: L.q(scores, 0.5), p90: L.q(scores, 0.9), zero: L.share(scores, x => x <= 1), n: scores.length,
    byTier: Object.fromEntries(Object.entries(byTier).map(([k, v]) => [k, L.share(v, x => x)])), byRule: Object.fromEntries(Object.entries(byRule).map(([k, v]) => [k, L.share(v, x => x)])) };
}

// ---------- the guided first match: the tutorial's own steps, setups and checks; tries counted per step ----------
// A try = one ball fed (or one serve, one point). Returns per step: tries to the first success and tries to the target (capped).
function guided(o) {
  const steps = o.steps || ['timing', 'aim', 'serve', 'dive', 'score'], cap = { timing: 20, aim: 20, serve: 30, dive: 8, score: 40 }, out = {};
  for (const id of steps) out[id] = { first: [], done: [] };
  for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 3000 + p * 7), m = {}, E = { C, Sim, Sc, store: { get: k => m[k] ?? null, set: (k, v) => { m[k] = v; } }, touch: () => true, M: null, match: () => E.M,
      restart: q => { E.M = q.scored ? Sc.newMatch(C.formats.shortset, 0) : null; }, showDone: () => {}, setSlow: () => {}, proj: () => [0, 0, 1], padHome: () => [0, 0, 56], hudRect: () => null };
    const T = Tut.create(E); T.start(true);
    while (T.active && T.cur().id !== 'timing') T.skip();
    for (const id of steps) {
      while (T.active && T.cur().id !== id) T.skip();
      if (!T.active) break;
      // the prompt of each step, as a person follows it
      const plan = id === 'aim' ? () => ({ id: P.read > 0 ? 'rally' : 'plain', rot: -25 }) : null; // the prompt: swipe up and to the left
      // the prompt: toss, then swipe up near the top. The older serve step (before 2026-10-29) asked for a flat, a kick and a slice in turn
      const three = T.steps.find(x => x.id === 'serve').target === 3;
      const serve = id === 'serve' ? S => { const side = S.side === 'deuce' ? 1 : -1, need = three ? ['flat', 'kick', 'slice'][Math.max(0, T.runner.marks.indexOf(false))] : 'flat';
        return need === 'kick' ? { id: 'kick', rot: side * 8, key: 's' } : need === 'slice' ? { id: 'serve', rot: side * 10, slice: true } : { id: P.read > 0 ? 'serve' : 'plain', rot: side * 10, key: three ? 'w' : undefined }; } : null;
      const drive = id === 'dive' ? S => { const H = S.pl.H; return Sim.footworkPhase(S, H) && H.plan && !H.plan.ok && H.diveUntil < 0 && P.r() < 0.08 ? [{ type: 'dive', dir: 'd' }] : []; }
        : driver(P, { plan: plan || undefined, serve: serve || undefined });
      const tries = []; let now = 1000;
      while (T.active && T.cur().id === id && tries.length < cap[id]) {
        const M = E.M, setup = { seed: 6000 + p * 9973 + tries.length * 7919, surface: 'hard', ...kit, server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : 'deuce' };
        T.pointSetup(setup); const before = T.runner.count ? T.runner.count() : T.runner.marks.filter(Boolean).length;
        const S = Sim.create(T.cfg, setup);
        for (let t = 0; t < HZ * 40 && !S.result; t++) { for (const e of drive(S)) Sim.input(S, e); Sim.step(S); if (t % 4 === 3) { now += 1000 / 60; T.tick(S, 1 / 60, now); } }
        if (S.result) T.onResult(S, M ? Sc.point(M, S.result.winner === 'H' ? 0 : 1) : null);
        const after = T.runner.marks.filter(Boolean).length;
        tries.push(after > before || (id === 'score' && T.runner.met()));
        for (let k = 0; k < 120 && T.active && T.cur().id === id; k++) { now += 1000 / 60; T.tick(S, 1 / 60, now); }
      }
      const met = !(T.active && T.cur().id === id);
      out[id].first.push(L.firstAt(tries)); out[id].done.push(met ? tries.length : Infinity);
      if (!met) T.skip();
    }
  }
  return out;
}

module.exports = { HELPERS, helperName, swipe, driver, defaultPlan, point, drills, points, daily, dailyKeys, guided, kit, C, Sim };
