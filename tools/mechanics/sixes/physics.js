// Scout Sixes mechanics bench: physics, timing and difficulty against real-world references (MECHANICS.md, the Sixes sections).
// Read-only on the game: it calls sixes/prototype/sim.js (create / step / applyVenue / ballPath / swingDur) and the QA helpers.
// node tools/mechanics/sixes/physics.js [--json out.json] [--quick]
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../..'), P = path.join(ROOT, 'sixes/prototype');
const C0 = require(path.join(P, 'config.js')), Sim = require(path.join(P, 'sim.js')), QA = require(path.join(P, 'qa_core.js'));
const quick = process.argv.includes('--quick'), N = quick ? 120 : 600;
const avg = a => a.length ? a.reduce((p, c) => p + c, 0) / a.length : null, pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const r0 = x => x == null ? null : Math.round(x), r1 = x => x == null ? null : Math.round(x * 10) / 10, r2 = x => x == null ? null : Math.round(x * 100) / 100;
const KMH = 3.6, DEG = 180 / Math.PI, HZ = C0.hz;
const out = { deliveries: {}, lengths: {}, exit: {}, six: {}, timing: {}, frameRate: {} };
const VENUES = ['aussie', 'english', 'subcontinent'];

// ---- 1. deliveries: every bowler on each ground, the ball left alone (no input). Measured from the sim's own ball each tick ----
for (const v of VENUES) {
  const C = Sim.applyVenue(C0, v);
  for (const b of Object.keys(C.bowlers)) {
    const rows = [];
    for (let i = 0; i < N; i++) {
      const S = Sim.create(C, 1000 + i * 7919, b), d = S.d; let pre = null, row = { var: d.variation, len: C.stumpsY - d.bounceY, v: d.vy0 };
      const t1 = (d.bounceY - d.y0) / d.vy0;
      while (S.phase !== 'done' && S.tick < 6 * HZ) {
        const B0 = { ...S.ball }, wasB = S.ball.bounced; Sim.step(S); const B = S.ball;
        if (!wasB && B.bounced) { row.swingM = B0.x - (d.x0 + d.vx0 * t1); row.angIn = Math.atan2(-B0.vz, B0.vy) * DEG; row.vyIn = B0.vy; row.vyOut = B.vy; row.vzOut = B.vz;
          row.devDeg = Math.atan2(B.vx - B0.vx, B.vy) * DEG; row.keep = Math.hypot(B.vx, B.vy, B.vz) / Math.hypot(B0.vx, B0.vy, B0.vz); }
        if (B0.y < C.stumpsY - 1.3 && B.y >= C.stumpsY - 1.3) { row.zFront = B.z; row.tFront = (S.tick - S.releaseTick) / HZ; }
        if (B0.y < C.stumpsY && B.y >= C.stumpsY) { row.zStumps = B.z; row.xStumps = B.x; break; }
      }
      rows.push(row);
    }
    const bw = C.bowlers[b], key = b + ' @ ' + v;
    const spin = bw.kind === 'spin';
    out.deliveries[key] = { kind: bw.kind, kmh: r0(avg(rows.map(r => r.v)) * KMH), kmhMin: r0(pct(rows.map(r => r.v), 0.02) * KMH), kmhMax: r0(pct(rows.map(r => r.v), 0.98) * KMH), releaseZ: bw.releaseZ,
      swingCm: spin ? null : r0(pct(rows.filter(r => r.var === 'out' || r.var === 'in').map(r => Math.abs(r.swingM) * 100), 0.5)),
      driftCm: spin ? r0(pct(rows.map(r => Math.abs(r.swingM) * 100), 0.5)) : null,
      seamDeg: spin ? null : r2(pct(rows.map(r => Math.abs(r.devDeg)), 0.5)), seamDegP90: spin ? null : r2(pct(rows.map(r => Math.abs(r.devDeg)), 0.9)),
      turnDeg: spin ? Object.fromEntries(Object.keys(bw.vars).map(k => [k, r1(avg(rows.filter(r => r.var === k).map(r => r.devDeg)))])) : null,
      bounceE: r2(bw.bounceE), keep: r2(avg(rows.map(r => r.keep))), tFront: r2(avg(rows.map(r => r.tFront).filter(x => x != null))),
      zStumpsMed: r2(pct(rows.map(r => r.zStumps).filter(x => x != null), 0.5)) };
    // bounce height at the stumps by length band (metres from the batting stumps where it pitched)
    if (bw.kind === 'pace') for (const [lo, hi, name] of [[0, 3.5, 'full (0-3.5 m)'], [3.5, 6, 'good (3.5-6 m)'], [6, 8, 'back of a length (6-8 m)'], [8, 12, 'short (8-12 m)']]) {
      const g = rows.filter(r => r.len >= lo && r.len < hi && r.zStumps != null);
      if (g.length >= 5) (out.lengths[key] = out.lengths[key] || {})[name] = { n: g.length, zStumps: r2(pct(g.map(r => r.zStumps), 0.5)), zFront: r2(pct(g.map(r => r.zFront).filter(x => x != null), 0.5)) };
    }
  }
}

// ---- 2. bat on ball: each stroke from the QA lab (a straight 135 km/h ball, ideal guard and timing), at no assist and at the Hints level ----
for (const [assist, label] of [[0, 'no assist'], [0.6, 'Hints']]) {
  out.exit[label] = {};
  for (const sh of Object.keys(QA.SH)) {
    const len = /cut|pull|hook|bpunch/.test(sh) ? 'short' : /glance|flick/.test(sh) ? 'good' : 'full', line = /cut/.test(sh) ? 'wide' : /flick|glance/.test(sh) ? 'leg' : /cover/.test(sh) ? 'off' : 'middle';
    const row = {};
    for (const ms of [-30, 0, 30]) { const r = QA.play(QA.SH[sh], QA.LINE[line], QA.LEN[len], ms, 135, true, undefined, assist); row[ms] = r.hit ? { kmh: r0((r.v || 0) * KMH), launch: r0(r.launch), dir: r0(r.dir), how: r.R.how, contact: r.contact } : { miss: true, how: r.R.how }; }
    out.exit[label][sh] = row;
  }
}

// ---- 3. the boundary: the exit speed that clears the rope on the full, by launch angle (the sim's own post-hit flight, ballPath) ----
{
  const C = C0; out.six = { boundaryR: C.boundaryR };
  for (const ang of [20, 30, 40, 50]) {
    let lo = 10, hi = 70;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2, a = ang / DEG, B = { x: 0.05, y: 8.7, z: 0.8, vx: 0, vy: -m * Math.cos(a), vz: m * Math.sin(a), bounced: false };
      const pts = Sim.ballPath(C, B, 1), last = pts[pts.length - 1], firstDown = pts.find(p => p[4]);
      const clears = Math.hypot(last[1], last[2]) > C.boundaryR && !(firstDown && Math.hypot(firstDown[1], firstDown[2]) <= C.boundaryR); if (clears) hi = m; else lo = m; }
    out.six[ang + ' deg'] = { kmh: r0(hi * KMH), ms: r1(hi) };
  }
  // carry of a perfect lofted drive and a slog at full swing
  for (const sh of ['loftdrive', 'slog']) { const r = QA.play(QA.SH[sh], 0, QA.LEN.full, 0, 135, true, undefined, 0.6); out.six[sh] = { kmh: r0((r.v || 0) * KMH), launch: r0(r.launch), how: r.R.how, maxZ: r1(r.maxZ) }; }
}

// ---- 4. timing: the sim's windows by helper level (sim.js tryContact and assistOf), against the ring (main.js) ----
{
  const main = fs.readFileSync(path.join(P, 'main.js'), 'utf8'), ringK = +(/Math\.abs\(tRem\) < \(?[^)]*?\)? \* ([\d.]+)/.exec(main) || [])[1] || null;
  const levels = C0.assist.tier, kit = Sim.batKit(C0);
  for (const [tier, L] of Object.entries(levels)) {
    const A = Sim.assistOf({ ...C0, assistLevel: L }), sig = C0.timingSigmaPace * (1 + A.timing), miss = C0.missWindow * (1 + Math.max(0, L - 1));
    out.timing[tier] = { level: L, sigmaMs: r1(sig * 1000), halfSpeedMs: r1(sig * Math.sqrt(Math.log(2)) * 1000), missMs: r0(miss * 1000), ringGreenMs: ringK ? r1(C0.timingSigmaPace * ringK * 1000) : null };
  }
  out.timing.swingMs = Object.fromEntries(Object.entries(C0.bats).map(([id]) => { const k = Sim.batKit({ ...C0, batId: id }); return [id, { at05: r0(Sim.swingDur(C0, 0.5, k) * 1000), ringAt05: r0(Sim.swingDur(C0, 0.5) * 1000) }]; }));
  out.timing.perfectMs = +(/<= ?(\d+) \? 'PERFECT'|abs\(ms\) <= (\d+)/.exec(main) || [])[1] || null;
  // face turn per 10 ms of timing error (skewDegPerS)
  out.timing.faceDegPer10ms = r1(C0.skewDegPerS / 100);
}

// ---- 5. frame rate: main.js stamps an input with the last tick already run, so it lands early by U(0, frame) (the same model as Smash) ----
{
  let s = 7; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());
  for (const fps of [60, 45, 30]) { const fr = 1 / fps, e = []; for (let i = 0; i < 40000; i++) { const t = 0.5 + g() * 0.024, ph = rand() * fr, k = Math.floor((t - ph) / fr) * fr + ph; e.push((Math.floor(k * HZ) / HZ - 0.5) * 1000); }
    const m = avg(e); out.frameRate[fps] = { meanMs: r1(m), addedSdMs: r1(Math.sqrt(Math.max(0, avg(e.map(x => (x - m) ** 2)) - 24 ** 2))) }; }
}

const jsonAt = process.argv.indexOf('--json');
if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1)); else console.log(JSON.stringify(out, null, 1));
