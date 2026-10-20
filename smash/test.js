// node test.js: physics, rules, scoring, AI and determinism checks (same PASS/FAIL style as Scout Sixes)
const C = require('./config.js'), Ph = require('./physics.js'), Sim = require('./sim.js'), Sc = require('./scoring.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const DEG = Ph.DEG, K = C.court;

// ---- physics ----
{ const P0 = { x: 0.8, y: -11.9, z: 2.75 }, a = Ph.aimShot(C, P0, { x: -2, y: 5.6 }, 50, 1400, 0), f = Ph.flight(C, Ph.launch(C, P0, a.az, a.elev, 50, 1400, 0), C.surfaces.hard, { maxBounces: 1 });
  const b = f.events.find(e => e.type === 'bounce');
  ok(b && b.t > 0.35 && b.t < 0.55, `180 km/h serve reaches the box in ${b && b.t.toFixed(3)} s (0.35-0.55)`);
  ok(b && b.vin / 50 > 0.6 && b.vin / 50 < 0.85, `serve keeps ${(b.vin / 50 * 100).toFixed(0)}% of its speed to the bounce (drag, 60-85%)`);
  ok(Math.hypot(b.x + 2, b.y - 5.6) < 0.3, `aimShot lands within 0.3 m of the target (${Math.hypot(b.x + 2, b.y - 5.6).toFixed(2)} m)`); }
{ const land = top => Ph.landNoNet(C, Ph.launch(C, { x: 0, y: -12, z: 0.95 }, Math.PI / 2, 10 * DEG, 30, top, 0)).y;
  ok(land(2500) < land(0) - 3, `topspin dips: 2500 rpm lands ${(land(0) - land(2500)).toFixed(1)} m shorter than flat`);
  ok(land(-1800) > land(0), `backspin floats: lands ${(land(-1800) - land(0)).toFixed(1)} m deeper than flat`); }
{ const after = (s, top) => { const f = Ph.flight(C, Ph.launch(C, { x: 0, y: -12, z: 0.95 }, Math.PI / 2, 8 * DEG, 30, top, 0), C.surfaces[s], { maxBounces: 2 }); const b = f.events.find(e => e.type === 'bounce'); let apex = 0; for (const p of f.pts) if (p[0] > b.t && p[7] === 1) apex = Math.max(apex, p[3]); return { apex, v: b.vout, ang: b.angOut }; };
  const g = after('grass', 2400), h = after('hard', 2400), c = after('clay', 2400);
  ok(c.apex > h.apex && h.apex > g.apex, `topspin bounce apex clay ${c.apex.toFixed(2)} > hard ${h.apex.toFixed(2)} > grass ${g.apex.toFixed(2)}`);
  ok(c.v < g.v, `clay slows the ball: ${(c.v * 3.6).toFixed(0)} vs grass ${(g.v * 3.6).toFixed(0)} km/h out of the bounce`);
  const gs = after('grass', -1800), cs = after('clay', -1800);
  ok(gs.ang < cs.ang, `slice skids low on grass (${(gs.ang / DEG).toFixed(1)} deg) and sits up on clay (${(cs.ang / DEG).toFixed(1)} deg)`); }
{ const P0 = { x: 0, y: -12.6, z: 0.6 }, a = Ph.aimShot(C, P0, { x: 0, y: 6 }, 40, 600, 0);
  const L = Ph.landNoNet(C, Ph.launch(C, P0, a.az, a.elev, 40, 600, 0));
  ok(a.forced && L.y > 6.5, `hard and flat at a short target from below the tape: launch forced up, lands at y ${L.y.toFixed(1)} (deeper than 6)`); }
{ const B = Ph.launch(C, { x: 0, y: -2, z: 0.5 }, Math.PI / 2, 0, 15, 0, 0), f = Ph.flight(C, B, C.surfaces.hard, { maxBounces: 1 });
  ok(f.events[0] && f.events[0].type === 'net', 'a low flat ball into the tape is stopped by the net'); }

// ---- shot model ----
{ const kit = Sim.racquetKit(C, 'carrot100'), base = { kit, isH: true, hand: 1, f: 1, adx: 0.8, z: 0.95, vin: 20, volley: false, kind: 'drive', p: 0.7, ax: 0 };
  const fe = Sim.shotModel(C, { ...base, fore: true, err: -0.03 }), fl = Sim.shotModel(C, { ...base, fore: true, err: 0.03 }), be = Sim.shotModel(C, { ...base, fore: false, adx: 0.7, err: -0.03 });
  ok(fe.azDet > 0 && fl.azDet < 0 && be.azDet < 0, `timing: early forehand pulls left (${(fe.azDet / DEG).toFixed(1)} deg), late pushes right, early backhand pulls right`);
  const sweet = Sim.shotModel(C, { ...base, fore: true, err: 0 }), cramped = Sim.shotModel(C, { ...base, fore: true, adx: 0.25, err: 0 }), frame = Sim.shotModel(C, { ...base, fore: true, adx: 0.15, z: 2.0, err: 0.09 });
  ok(sweet.sweet && !cramped.sweet && cramped.speed < sweet.speed, `off-centre costs pace: sweet ${(sweet.speed * 3.6).toFixed(0)} vs cramped ${(cramped.speed * 3.6).toFixed(0)} km/h`);
  ok(frame.frame, 'a cramped, high, late contact hits the frame');
  const lefty = Sim.shotModel(C, { ...base, hand: -1, fore: true, err: -0.03 });
  ok(lefty.azDet < 0, 'a left-hander pulls an early forehand to the right'); }
{ const k = id => Sim.racquetKit(C, id);
  ok(k('ears110').sweetR > k('prohop97').sweetR, `Big Ears 110 has the bigger sweet spot (${(k('ears110').sweetR * 100).toFixed(1)} vs ${(k('prohop97').sweetR * 100).toFixed(1)} cm)`);
  ok(k('burrow100').spin > k('carrot100').spin, `16x18 Burrow Spin out-spins 16x19 (${k('burrow100').spin.toFixed(2)} vs ${k('carrot100').spin.toFixed(2)})`);
  ok(k('prohop97').pickup > k('burrow100').pickup && k('prohop97').stability > k('burrow100').stability, 'Pro Hop 97 is slower to swing but more stable than Burrow Spin'); }

// ---- rules ----
{ const S = Sim.create(C, { seed: 1, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' });
  ok(Sim.inServiceBox(S, -2, 5, 'O') && !Sim.inServiceBox(S, 2, 5, 'O') && !Sim.inServiceBox(S, -2, 7, 'O'), 'deuce serve from Scout must land in the opponent\'s deuce box (-x side)');
  ok(Sim.inServiceBox(S, -0.01, 6.42, 'O'), 'a ball touching the line is in');
  ok(Sim.courtCall(S, 4.3, 8, 'O') === 'wide' && Sim.courtCall(S, 0, 12.1, 'O') === 'long' && Sim.courtCall(S, 0, -3, 'O') === 'net', 'rally calls: wide, long, and a ball that stays on the hitter\'s side'); }
{ // a missed toss: no swing, the server re-tosses (no fault). A whiffed swing is a fault.
  const S = Sim.run(C, { seed: 3, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' }, [{ tick: 10, type: 'toss' }, { tick: 400, type: 'toss' }, { tick: 401, type: 'swing', ax: 0, power: 0.5, kind: 'flat' }], null, 6);
  const before = S.log.filter(e => e.type === 'fault' && e.tick < 400).length, after = S.log.find(e => e.type === 'fault' && e.tick >= 400);
  ok(before === 0 && after && after.why === 'missed the ball', `catching the toss is free; swinging far too early at the next toss is a fault (${after && after.why})`); }

// ---- scoring ----
{ const M = Sc.newMatch(C.formats.set, 0); for (let i = 0; i < 4; i++) Sc.point(M, 0);
  ok(M.games[0] === 1 && M.server === 1, 'a love game: 1-0 and the serve passes');
  const D = Sc.newMatch(C.formats.set, 0); [0, 1, 0, 1, 0, 1].forEach(w => Sc.point(D, w));
  ok(Sc.label(D).call === 'Deuce', 'three points each = deuce');
  Sc.point(D, 1); ok(Sc.label(D, ['Scout', 'Borg']).call.startsWith('Advantage Borg'), 'advantage receiver, labelled ' + Sc.label(D, ['Scout', 'Borg']).call);
  Sc.point(D, 0); ok(Sc.label(D).call === 'Deuce', 'back to deuce'); Sc.point(D, 0); Sc.point(D, 0); ok(D.games[0] === 1, 'two clear points after deuce win the game'); }
{ const M = Sc.newMatch(C.formats.set, 0); const game = w => { for (let i = 0; i < 4; i++) Sc.point(M, w); };
  for (let i = 0; i < 6; i++) { game(0); game(1); }
  ok(M.tiebreak && M.games[0] === 6 && M.games[1] === 6, '6-6 starts a tiebreak');
  const servers = []; for (let i = 0; i < 6; i++) { servers.push(Sc.serverOf(M)); Sc.point(M, i % 2); }
  const f = servers[0]; ok(JSON.stringify(servers) === JSON.stringify([f, 1 - f, 1 - f, f, f, 1 - f]), 'tiebreak serve order A, BB, AA, B: ' + servers.join(''));
  while (M.winner == null) Sc.point(M, 0);
  ok(M.winner === 0 && M.sets[0][0] === 7 && M.sets[0][1] === 6, 'tiebreak decides the set 7-6'); }
{ const T = Sc.newMatch(C.formats.tiebreak, 1); for (let i = 0; i < 6; i++) { Sc.point(T, 0); Sc.point(T, 1); }
  ok(T.winner == null && Sc.label(T).pts.join('-') === '6-6', 'tiebreak-only format: 6-6 is not over (win by two)'); Sc.point(T, 1); Sc.point(T, 1); ok(T.winner === 1, 'tiebreak-only format: 8-6 wins'); }
{ const M = Sc.newMatch(C.formats.match, 0); const set = w => { for (let g = 0; g < 6; g++) for (let i = 0; i < 4; i++) Sc.point(M, w); };
  set(0); ok(M.winner == null && M.setsWon[0] === 1, 'best of three: one set is not enough'); set(1); set(0); ok(M.winner === 0, 'best of three: 2 sets to 1');
  const N = Sc.newMatch({ ...C.formats.set, noAd: true }, 0); [0, 1, 0, 1, 0, 1, 1].forEach(w => Sc.point(N, w)); ok(N.games[1] === 1, 'no-ad: the deciding point at 40-40 wins the game'); }
{ const M = Sc.newMatch(C.formats.set, 0); [1, 1, 1].forEach(w => Sc.point(M, w)); ok(Sc.label(M).call.includes('Break point'), 'love-40 on serve is break point: ' + Sc.label(M).call); }

// ---- AI, determinism, balance ----
for (const opp of ['borg', 'martina', 'steffi']) {
  const run = () => Sim.run(C, { seed: 77, opp, surface: 'clay', server: 'O', side: 'ad' }, [], S => Sim.bot(S, { rand: Sim.rng(5), noiseMs: 20 }), 150);
  const a = run(), b = run();
  ok(JSON.stringify(a.log) === JSON.stringify(b.log) && a.tick === b.tick, `${opp}: deterministic replay (${a.result ? a.result.how : 'no result'}, ${a.shots} shots, ${a.tick} ticks)`);
}
{ const rate = opp => { let w = 0, n = 0, stuck = 0; const rand = Sim.rng(11); for (let i = 0; i < 50; i++) { const S = Sim.run(C, { seed: 500 + i, opp, surface: 'hard', server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }, [], S => Sim.bot(S, { rand, noiseMs: 25 }), 150); if (S.result) { n++; if (S.result.winner === 'H') w++; } else stuck++; } return { r: w / n, stuck }; };
  const d = rate('dusty'), b = rate('borg'), s = rate('steffi');
  ok(d.r > b.r && b.r > s.r, `difficulty ladder for a 25 ms bot: Dusty ${(d.r * 100).toFixed(0)}% > Borg ${(b.r * 100).toFixed(0)}% > Steffi ${(s.r * 100).toFixed(0)}%`);
  ok(d.stuck + b.stuck + s.stuck <= 3, `points finish (unfinished after 150 s: ${d.stuck + b.stuck + s.stuck}/150)`); }
{ let ins = 0; const rand = Sim.rng(2); for (let i = 0; i < 30; i++) { const S = Sim.run(C, { seed: 900 + i, opp: 'machine', surface: 'hard' }, [], S => Sim.bot(S, { rand, noiseMs: 10 }), 20); if (S.result && S.result.winner === 'H') ins++; }
  ok(ins >= 18, `ball machine practice: a 10 ms bot puts ${ins}/30 feeds back in`); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
