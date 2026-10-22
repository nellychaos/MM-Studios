// Scout Smash mechanics bench: shared harness. Runs real sim points (smash/sim.js, unchanged) with a bot at a chosen
// timing noise and records every shot, bounce and miss. Read-only on the sim: it only calls create / input / step / bot.
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const C = require(path.join(ROOT, 'smash/config.js'));
const Sim = require(path.join(ROOT, 'smash/sim.js'));
const Ph = require(path.join(ROOT, 'smash/physics.js'));

const HZ = C.hz, KMH = 3.6, RPM = Ph.RPM;
const avg = a => a.length ? a.reduce((p, c) => p + c, 0) / a.length : NaN;
const pct = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, r0 = Math.round;
const opponents = () => Object.keys(C.opponents).filter(k => !C.opponents[k].machine)
  .sort((a, b) => Object.keys(C.tiers).indexOf(C.opponents[a].tier) - Object.keys(C.tiers).indexOf(C.opponents[b].tier));

// net clearance of a launched ball: metres above the tape (ball bottom) where it crosses the net
function netClear(B) { return Ph.netClear(C, B); }
// the flight after a launch, net ignored by the solver but kept here: first bounce (in, angle, speed), the bounce apex, the second bounce
function flightInfo(B, sf) {
  const fl = Ph.flight(C, B, sf, { maxBounces: 2, maxT: 6 });
  const b = fl.events.filter(e => e.type === 'bounce');
  let apex = null;
  if (b[0]) { apex = 0; for (const p of fl.pts) if (p[0] > b[0].t && (!b[1] || p[0] < b[1].t)) apex = Math.max(apex, p[3]); }
  return { fl, b1: b[0] || null, b2: b[1] || null, apex };
}

// a fixed bot for sweeps: aims at ax (centre = 0), swings errMs late (negative = early) on every ball. Uses only the sim's public API.
function fixedBot(o) {
  return S => {
    const H = S.pl.H, evs = [];
    if (S.phase === 'ready' && S.server === 'H' && S.tick >= (S.fbReady || (S.fbReady = S.tick + 96))) evs.push({ type: 'toss' });
    if (S.phase === 'toss' && S.server === 'H' && !H.swing) {
      const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g;
      if (S.tick >= S.tick + Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ) + Math.round((o.errMs || 0) * HZ / 1000)) evs.push({ type: 'swing', ax: o.ax || 0, power: o.power ?? 0.6, kind: o.kind || 'flat' });
    }
    if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing && !H.passed) {
      const dur = Sim.swingDur(S, H, o.power ?? 0.65);
      if (S.tick >= H.plan.tick - Math.round(dur * HZ) + Math.round((o.errMs || 0) * HZ / 1000)) evs.push({ type: 'swing', ax: o.ax || 0, power: o.power ?? 0.65, spin: o.spin ?? 0.45, kind: o.kind || 'drive' });
    }
    return evs;
  };
}

// one point with a bot Scout. opt: { opp, surface, seed, noiseMs, biasMs, read, guides, server, side, racquet }
// returns the sim, the shots (with launch state and outcome) and Scout's misses
function playPoint(opt, rand) {
  const S = Sim.create(C, { seed: opt.seed, opp: opt.opp, surface: opt.surface, guides: opt.guides, racquet: opt.racquet || 'carrot100', drill: opt.drill,
    server: opt.server || 'H', side: opt.side || 'deuce' });
  const shots = [], misses = [];
  let cur = null;
  while (S.phase !== 'over' && S.tick < (opt.maxS || 150) * HZ) {
    for (const e of (opt.driver ? opt.driver(S) : Sim.bot(S, { rand, noiseMs: opt.noiseMs || 0, errMs: opt.biasMs || 0, read: opt.read !== false, power: opt.power, kind: opt.kind }))) Sim.input(S, e);
    const k = S.log.length, pre = S.ball && { ...S.ball }, preFb = S.fb, preH = { x: S.pl.H.x, y: S.pl.H.y, vx: S.pl.H.vx, vy: S.pl.H.vy };
    const swingH = S.pl.H.swing && { ...S.pl.H.swing }, plan = S.pl.H.plan && { ...S.pl.H.plan };
    Sim.step(S);
    for (const e of S.log.slice(k)) {
      if (e.type === 'hit' || e.type === 'serve') {
        if (cur) cur.next = e.tick;
        const B = { ...S.ball }, L = S.lastShot;
        cur = { who: e.who, type: e.type, tick: e.tick, kind: L.kind, shot: L.shot, speed: L.speed, rpm: L.rpm, z: e.z ?? B.z, err: L.err, q: L.q,
          frame: !!L.frame, sweet: !!L.sweet, fore: L.fore, volley: L.volley, vin: pre ? Math.hypot(pre.vx, pre.vy, pre.vz) : 0,
          launch: B, nc: netClear(B), elevDeg: Math.atan2(B.vz, Math.hypot(B.vx, B.vy)) / Ph.DEG, top: B.wx * -B.vy / Math.hypot(B.vx, B.vy) / RPM + B.wy * B.vx / Math.hypot(B.vx, B.vy) / RPM,
          bounce: null, outcome: 'live', serveNo: e.n, server: S.server };
        shots.push(cur);
      } else if (e.type === 'bounce' && cur && !cur.bounce) {
        const ev = S.fx.filter(f => f.t === 'bounce').pop();
        cur.bounce = { x: e.x, y: e.y, vin: ev ? ev.v : null };
      } else if (e.type === 'point' || e.type === 'fault') {
        if (cur && cur.outcome === 'live') cur.outcome = e.type === 'fault' ? 'fault' : e.winner === cur.who ? 'won' : 'lost';
        if (e.type === 'point') { S.result.howFull = e.how; }
      }
    }
    // Scout's misses: a feedback line the sim wrote for a swing that did not become a hit
    if (S.fb && S.fb !== preFb && S.log.slice(k).every(e => e.type !== 'hit' && e.type !== 'serve') && /MISSED|EARLY|LATE|TOO LATE/.test(S.fb.text) && swingH) {
      const B = S.ball;
      misses.push({ tick: S.tick, text: S.fb.text, sub: S.fb.sub, z: B && B.z, plan, swing: swingH, H: preH, noiseMs: opt.noiseMs });
    }
  }
  if (cur && cur.outcome === 'live' && S.result) cur.outcome = S.result.winner === cur.who ? 'won' : 'lost';
  // what ended each shot: in, net, long, wide, out
  for (const s of shots) {
    const fi = flightInfo(s.launch, S.sf); s.apex = fi.apex; s.flight = fi;
    if (fi.b1) { s.b1 = fi.b1; s.landY = Math.abs(fi.b1.y); s.landX = fi.b1.x; }
  }
  return { S, shots, misses };
}

module.exports = { fixedBot, ROOT, C, Sim, Ph, HZ, KMH, RPM, avg, pct, sd, r0, r1, r2, opponents, playPoint, flightInfo, netClear };
