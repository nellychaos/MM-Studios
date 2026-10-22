// Scout Smash mechanics bench, part 1: physics against real-world references (MECHANICS.md section "Smash physics").
// node tools/mechanics/smash/physics.js [--json out.json] [--quick]
const L = require('./lib.js');
const { C, Sim, Ph, KMH, RPM, avg, pct, r0, r1, r2, playPoint } = L;
const quick = process.argv.includes('--quick');
const out = {};
const SURF = ['grass', 'carpet', 'hard', 'clay'];

// ---- 1. the ITF court pace test: a ball with no spin at 30 m/s, 16 degrees onto the surface. e = vz_out / vz_in, mu = (vx_in - vx_out) / (vz_in + vz_out) ----
out.cpr = {};
for (const s of SURF) {
  const sf = C.surfaces[s], v = 30, a = 16 * Ph.DEG, B = { x: 0, y: 0, z: C.ball.r, vx: 0, vy: v * Math.cos(a), vz: -v * Math.sin(a), wx: 0, wy: 0, wz: 0 };
  const vyIn = B.vy, vzIn = -B.vz, info = Ph.bounce(C, B, sf);
  const e = B.vz / vzIn, mu = (vyIn - B.vy) / (vzIn + B.vz), cpr = 100 * (1 - mu) + 150 * (0.81 - e);
  out.cpr[s] = { e: r2(e), mu: r2(mu), cpr: r1(cpr), keep: r2(info.vout / info.vin), angOut: r1(info.angOut / Ph.DEG), grip: info.grip };
}

// ---- 2. rally balls on each surface: hit from 1.0 m behind the far baseline at a deep target, three spins ----
out.bounce = {};
const BALLS = { topspin: { v: 30, top: 2500 }, heavy: { v: 27, top: 3600 }, flat: { v: 33, top: 700 }, slice: { v: 26, top: -1800 } };
for (const s of SURF) {
  out.bounce[s] = {};
  for (const [k, b] of Object.entries(BALLS)) {
    const P0 = { x: 0, y: 12.5, z: 1.0 }, a = Ph.aimShot(C, P0, { x: 0, y: -9.5 }, b.v, b.top, 0), B = Ph.launch(C, P0, a.az, a.elev, a.speed, b.top, 0);
    const fl = Ph.flight(C, B, C.surfaces[s], { maxBounces: 2, maxT: 6 }), b1 = fl.events.find(e => e.type === 'bounce');
    let apex = 0, atBase = null, tBase = null;
    for (const p of fl.pts) { if (p[0] > b1.t) { apex = Math.max(apex, p[3]); if (atBase == null && p[2] < -C.court.L) { atBase = p[3]; tBase = p[0]; } } }
    const pre = fl.pts.filter(p => p[0] < b1.t).pop(), angIn = Math.atan2(-pre[6], Math.hypot(pre[4], pre[5])) / Ph.DEG;
    out.bounce[s][k] = { launchKmh: r0(b.v * KMH), rpm: b.top, nc: r2(Ph.netClear(C, B)), inKmh: r0(b1.vin * KMH), angIn: r1(angIn), outKmh: r0(b1.vout * KMH), keep: r2(b1.vout / b1.vin),
      angOut: r1(b1.angOut / Ph.DEG), apex: r2(apex), zBaseline: atBase == null ? null : r2(atBase), tBaseline: tBase == null ? null : r2(tBase), grip: b1.grip };
  }
}

// ---- 3. serves: Scout's serve by kind and effort (perfect timing), and each opponent's first and second serve ----
out.serve = { scout: {}, ai: {} };
const kit = Sim.racquetKit(C, 'carrot100');
for (const kind of ['flat', 'slice', 'kick']) for (const p of [0.3, 0.6, 1.0]) {
  const m = Sim.serveModel(C, { kit, isH: true, hand: 1, kind, foot: kind === 'flat' ? null : kind, p, ax: 0.6, err: 0, boxCx: -C.court.W / 2, rf: -1 }); // Scout serves from the deuce court to the receiver's deuce box (receiver f = -1)
  const P0 = { x: 0.7, y: -(C.court.L + 0.15) + 0.35, z: C.serve.contactZ }, a = Ph.aimShot(C, P0, { x: m.tx, y: m.ty }, m.speed, m.top, m.side);
  const B = Ph.launch(C, P0, a.az, a.elev, a.speed, m.top, m.side), fl = Ph.flight(C, B, C.surfaces.hard, { maxBounces: 2 }), b1 = fl.events.find(e => e.type === 'bounce');
  let apex = 0; for (const pt of fl.pts) if (pt[0] > b1.t) apex = Math.max(apex, pt[3]);
  out.serve.scout[kind + '@' + p] = { kmh: r0(a.speed * KMH), rpm: r0(Math.hypot(m.top, m.side)), nc: r2(Ph.netClear(C, B)), tBounce: r2(b1.t), inKmh: r0(b1.vin * KMH), kickApex: r2(apex) };
}
for (const id of L.opponents()) {
  const st = C.opponents[id], ok = Sim.racquetKit(C, st.racquet, st.strings, st.tension);
  for (const [n, sp, kind] of [[1, st.serve1, 'flat'], [2, st.serve2, 'kick']]) {
    const m = Sim.serveModel(C, { kit: ok, isH: false, hand: st.hand, kind, err: 0, tx: 0.35, ty: C.court.svc - 0.8, speed: sp, serveErr: st.serveErr, second: n === 2 });
    out.serve.ai[id + ' ' + n] = { kmh: r0(m.speed * KMH), rpm: r0(Math.hypot(m.top, m.side)) };
  }
}

// ---- 4. aerodynamics: implied drag and lift coefficients, and a 180 km/h serve over 18 m ----
{
  const rho = 1.21, A = Math.PI * C.ball.r ** 2, m = C.ball.m, Cd = C.ball.kDrag * 2 * m / (rho * A);
  const CL = S => Math.min(C.ball.liftCap, S / (C.ball.liftA + C.ball.liftB * S)), CLk = C.ball.kLift * 2 * m / (rho * A);
  const B = Ph.launch(C, { x: 0, y: 0, z: 2.75 }, Math.PI / 2, -6 * Ph.DEG, 50, 1500, 0); let t = 0;
  while (B.y < 18.3 && t < 2) { Ph.integrate(C, B, 1 / C.hz); t += 1 / C.hz; }
  out.aero = { Cd: r2(Cd), liftScale: r2(CLk), CL: { 'S=0.1': r2(CL(0.1) * CLk), 'S=0.2': r2(CL(0.2) * CLk), 'S=0.3': r2(CL(0.3) * CLk), 'S=0.5': r2(CL(0.5) * CLk) },
    serve180: { t18m: r2(t), keep: r2(Math.hypot(B.vx, B.vy, B.vz) / 50) } };
}

// ---- 5. real rallies: every shot of bot points (25 ms timing noise, reading bot) on each surface against two opponents ----
out.rally = {};
const N = quick ? 12 : 40;
for (const s of SURF) {
  const sh = [], gaps = [], rallies = [];
  for (const opp of ['borg', 'steffi']) {
    const rand = Sim.rng(7);
    for (let i = 0; i < N; i++) {
      const { S, shots } = playPoint({ seed: 5000 + i, opp, surface: s, noiseMs: 25, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }, rand);
      if (S.result) rallies.push(S.result.shots);
      for (const x of shots) { sh.push(x); if (x.next && x.type === 'hit') gaps.push((x.next - x.tick) / C.hz); }
    }
  }
  out.rally[s] = {};
  for (const who of ['H', 'O']) {
  const g = sh.filter(x => x.who === who && x.type === 'hit' && !x.volley && !x.frame), fh = g.filter(x => x.fore), bh = g.filter(x => !x.fore), top = g.filter(x => x.top > 0), sl = g.filter(x => x.top < 0);
  const clr = g.filter(x => isFinite(x.nc) && x.nc > -1).map(x => x.nc), sv1 = sh.filter(x => x.who === who && x.type === 'serve' && x.serveNo === 1), sv2 = sh.filter(x => x.who === who && x.type === 'serve' && x.serveNo === 2);
  out.rally[s][who] = { shots: g.length, fhKmh: r0(avg(fh.map(x => x.speed)) * KMH), bhKmh: r0(avg(bh.map(x => x.speed)) * KMH), p90Kmh: r0(pct(g.map(x => x.speed), 0.9) * KMH),
    topRpm: r0(avg(top.map(x => x.top))), sliceRpm: r0(avg(sl.map(x => -x.top))), ncMed: r2(pct(clr, 0.5)), ncP10: r2(pct(clr, 0.1)), ncP90: r2(pct(clr, 0.9)),
    contactZ: r2(pct(g.map(x => x.z), 0.5)), gap: r2(avg(gaps)), gapP10: r2(pct(gaps, 0.1)), rally: r1(avg(rallies)),
    serve1Kmh: r0(avg(sv1.map(x => x.speed)) * KMH), serve2Kmh: r0(avg(sv2.map(x => x.speed)) * KMH) };
  }
}

const jsonAt = process.argv.indexOf('--json');
if (jsonAt > 0) require('fs').writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
else console.log(JSON.stringify(out, null, 1));
