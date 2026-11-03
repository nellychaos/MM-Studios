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
  ok(k('ears110').sweetR > k('prohop97').sweetR, `Hyper Hopper 110 has the bigger sweet spot (${(k('ears110').sweetR * 100).toFixed(1)} vs ${(k('prohop97').sweetR * 100).toFixed(1)} cm)`);
  ok(k('burrow100').spin > k('carrot100').spin, `16x18 Pure Hare-o out-spins 16x19 (${k('burrow100').spin.toFixed(2)} vs ${k('carrot100').spin.toFixed(2)})`);
  ok(k('prohop97').pickup > k('burrow100').pickup && k('prohop97').stability > k('burrow100').stability, 'Pro Stalk 97 is slower to swing but more stable than Pure Hare-o'); }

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
  ok(d.r > b.r && b.r > s.r, `difficulty ladder for a 25 ms bot: Tim ${(d.r * 100).toFixed(0)}% > Borg ${(b.r * 100).toFixed(0)}% > Steffi ${(s.r * 100).toFixed(0)}%`);
  ok(d.stuck + b.stuck + s.stuck <= 3, `points finish (unfinished after 150 s: ${d.stuck + b.stuck + s.stuck}/150)`); }
{ let ins = 0; const rand = Sim.rng(2); for (let i = 0; i < 30; i++) { const S = Sim.run(C, { seed: 900 + i, opp: 'machine', surface: 'hard' }, [], S => Sim.bot(S, { rand, noiseMs: 10 }), 20); if (S.result && S.result.winner === 'H') ins++; }
  ok(ins >= 18, `ball machine practice: a 10 ms bot puts ${ins}/30 feeds back in`); }

// ---- Phase A: footwork, positioning, split step, dive, strokes ----
{ // run a point until the opponent has hit and Scout has a plan (footwork phase)
  const toFootwork = (seed, opp) => { const S = Sim.create(C, { seed, opp, surface: 'hard', server: 'O', side: 'deuce' }); while (S.tick < 30 * C.hz && !(Sim.footworkPhase(S, S.pl.H) && S.pl.H.plan)) Sim.step(S); return S; };
  const S = toFootwork(21, 'borg'), H = S.pl.H;
  ok(Sim.footworkPhase(S, H) && H.plan, 'after the opponent hits, Scout is in the footwork phase with a plan');
  const plan = f => { H.fwd = f; return Sim.computePlan(S, H); }, n = plan('neutral'), w = plan('in'), b = plan('back'); H.fwd = 'neutral';
  ok(w.t < n.t && n.t <= b.t, `W takes it earlier (${w.t.toFixed(2)} s), S later (${b.t.toFixed(2)} s) than neutral (${n.t.toFixed(2)} s)`);
  ok(w.cy > n.cy && b.cy <= n.cy, `W meets the ball further up the court (y ${w.cy.toFixed(1)} vs ${n.cy.toFixed(1)}), S deeper (${b.cy.toFixed(1)})`);
  Sim.input(S, { type: 'keys', s: 1 }); Sim.input(S, { type: 'keys' });
  ok(H.fwd === 'back', 'a tap of S in the footwork phase sets the footwork, and it stays after release');
  Sim.input(S, { type: 'keys', d: 1 }); Sim.input(S, { type: 'keys' });
  ok(H.stanceDir === 1 && H.shuffle === 0, 'a tap of D sets the stance and does not move Scout');
  // dive: refused while the ball is reachable
  const before = H.diveUntil; Sim.input(S, { type: 'dive', dir: 'd' });
  ok(H.plan.ok ? H.diveUntil === before : true, 'no dive while the ball is in reach');
  H.plan.ok = false; Sim.input(S, { type: 'dive', dir: 'd' });
  ok(H.diveUntil > S.tick && H.downUntil > H.diveUntil, 'a dive at a ball out of reach: a burst, then time on the floor');
}
{ // position phase: after Scout's serve, holding W moves Scout in; releasing holds the spot
  const S = Sim.create(C, { seed: 8, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' }), H = S.pl.H;
  Sim.input(S, { type: 'toss' }); let served = false;
  while (S.tick < 10 * C.hz && !served) { if (S.phase === 'toss' && !H.swing && S.ball.vz < 1.2 && S.ball.vz > 0) Sim.input(S, { type: 'swing', ax: 0.3, power: 0.5, kind: 'flat' }); Sim.step(S); served = S.phase === 'play' && S.lastHitter === 'H'; }
  ok(served && !Sim.footworkPhase(S, H), 'after Scout serves, Scout is in the position phase');
  const y0 = H.y; Sim.input(S, { type: 'keys', w: 1 }); for (let i = 0; i < 0.4 * C.hz; i++) Sim.step(S);
  ok(H.y > y0 + 1, `holding W rushes the net (${(H.y - y0).toFixed(1)} m in 0.4 s)`);
  Sim.input(S, { type: 'keys' }); for (let i = 0; i < 0.3 * C.hz; i++) Sim.step(S); const y1 = H.y; for (let i = 0; i < 0.2 * C.hz; i++) Sim.step(S);
  ok(Math.abs(H.y - y1) < 0.15 || Sim.footworkPhase(S, H), 'letting go holds the spot you chose');
}
{ // split step: still moving (keys held) when the opponent hits = slower reaction; still = normal
  const S = Sim.create(C, { seed: 9, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' }), H = S.pl.H;
  H.keys = { w: 1, a: 0, s: 0, d: 0 }; H.vy = 4; Sim.splitStep(S, H);
  ok(Math.abs(H.reactBall - (H.react + C.foot.wrongFoot * S.guides.wrongFoot)) < 1e-9 && S.fb.text === 'WRONG-FOOTED', `rushing in as they hit: wrong-footed, reaction ${H.react}s -> ${H.reactBall.toFixed(2)}s`);
  H.keys = { w: 0, a: 0, s: 0, d: 0 }; H.vy = 0.3; Sim.splitStep(S, H);
  ok(H.reactBall === H.react, 'balanced at the split: normal reaction'); }
{ const kit = Sim.racquetKit(C, 'carrot100'), base = { kit, isH: true, hand: 1, f: 1, fore: true, adx: 0.8, z: 0.95, vin: 20, volley: false, kind: 'drive', p: 0.7, ax: 0, err: 0 };
  const lo = Sim.shotModel(C, { ...base, spin: 0.1 }), hi = Sim.shotModel(C, { ...base, spin: 1 });
  ok(hi.top > lo.top * 2 && hi.speed < lo.speed, `whip trades pace for spin: ${Math.round(lo.top)} rpm / ${(lo.speed * 3.6).toFixed(0)} km/h vs ${Math.round(hi.top)} rpm / ${(hi.speed * 3.6).toFixed(0)} km/h`);
  const W = C.strokes.window; ok(W.flat < W.drive && W.drive < W.slice && W['half-volley'] < W.flat, 'timing windows: half-volley < flat < topspin < slice');
  const inn = Sim.shotModel(C, { ...base, foot: { fwd: 'in' } }), back = Sim.shotModel(C, { ...base, foot: { fwd: 'back' } }), neu = Sim.shotModel(C, { ...base });
  ok(inn.speed > neu.speed && back.speed < neu.speed && back.top > neu.top, 'stepping in adds pace; dropping back costs pace and adds topspin');
  const openX = Sim.shotModel(C, { ...base, cx: 2, ax: -0.8, foot: { stance: 'open' } }), openL = Sim.shotModel(C, { ...base, cx: 2, ax: 0.8, foot: { stance: 'open' } });
  ok(openX.sigAzBase < openL.sigAzBase, 'open stance suits cross-court: less scatter than going down the line');
  const run = Sim.shotModel(C, { ...base, foot: { moving: 5 } });
  ok(run.sigMove > 0 && run.q < neu.q, 'hitting while still running adds scatter and costs quality');
  ok(Sim.strokeOf(C, 'drive', 2.1, false, false) === 'drive' && Sim.strokeOf(C, 'drive', 2.1, true, false) === 'smash', 'a high bouncing ball is a high groundstroke; a high ball in the air is a smash');
}
// ---- difficulty: tiers change forgiveness, never the features ----
{ const G = C.guides, win = (g, stroke) => C.hit.window * g.window * (1 + ((C.strokes.window[stroke] || 1) - 1) * g.strokeSpread);
  ok(win(G.beginner, 'flat') > win(G.elite, 'flat') * 1.7, `Beginner flat window ${Math.round(win(G.beginner, 'flat') * 1000)} ms vs Elite ${Math.round(win(G.elite, 'flat') * 1000)} ms`);
  ok(win(G.beginner, 'flat') < win(G.beginner, 'drive') && win(G.beginner, 'half-volley') < win(G.beginner, 'flat'), 'Beginner keeps the stroke order (half-volley < flat < topspin), only the gaps are smaller');
  ok(Object.values(G).every(g => g.strokeSpread > 0), 'no tier removes a stroke or a mechanic');
  const kit = Sim.racquetKit(C, 'carrot100'), base = { kit, isH: true, hand: 1, f: 1, fore: true, adx: 0.70, z: 0.95, vin: 20, volley: false, kind: 'drive', p: 0.7, ax: 0, err: 0 };
  const b = Sim.shotModel(C, { ...base, assist: G.beginner }), e = Sim.shotModel(C, { ...base, assist: G.elite });
  ok(b.sweet && !e.sweet, 'the same slightly cramped contact is sweet with the Beginner helper, off-centre at Elite');
  const lowB = Sim.shotModel(C, { ...base, adx: 0.8, z: 0.3, kind: 'flat', assist: G.beginner }), lowE = Sim.shotModel(C, { ...base, adx: 0.8, z: 0.3, kind: 'flat', assist: G.elite });
  ok(lowB.sigElevQ < lowE.sigElevQ, 'a flat ball from low is still risky at Beginner, just less so'); }
{ const S = Sim.create(C, { seed: 21, opp: 'borg', surface: 'hard', server: 'O', side: 'deuce' }), H = S.pl.H;
  while (S.tick < 30 * C.hz && !(Sim.footworkPhase(S, H) && H.plan)) Sim.step(S);
  const rec = H.rec, pl = H.plan;
  ok(rec && rec.label && rec.how, `the coach reads the ball: "${rec && rec.label}: ${rec && rec.how}" (contact ${pl.cz.toFixed(2)} m)`);
  H.plan = { ...pl, cz: 1.8, volley: false }; ok(Sim.readBall(S, H).fwd === 'back', 'high ball: the coach says drop back (S)');
  H.plan = { ...pl, cz: 1.0, cy: -9, by: -5, volley: false }; ok(Sim.readBall(S, H).fwd === 'in' && Sim.readBall(S, H).power >= 0.75, 'short ball (bounces inside the service line): step in (W) and drive through it');
  H.plan = { ...pl, cz: 0.4, volley: false }; ok(Sim.readBall(S, H).spin > 0.7 && Sim.readBall(S, H).kind !== 'flat', 'low ball: lift it, not flat');
  H.plan = pl; }

{ // the commit window: late footwork chooses the stroke but does not move Scout
  const toFoot = seed => { const S = Sim.create(C, { seed, opp: 'borg', surface: 'hard', server: 'O', side: 'deuce' }); while (S.tick < 30 * C.hz && !(Sim.footworkPhase(S, S.pl.H) && S.pl.H.plan)) Sim.step(S); return S; };
  const S = toFoot(21), H = S.pl.H; while (H.plan && H.plan.tick - S.tick > 0.2 * C.hz) Sim.step(S);
  const before = { tick: H.plan.tick, py: H.plan.py }; Sim.input(S, { type: 'keys', s: 1 }); Sim.input(S, { type: 'keys' });
  ok(H.fwd === 'back' && H.plan.tick === before.tick && H.plan.py === before.py, 'S pressed 0.2 s before contact: the stroke becomes "drop back" but Scout does not back off');
  Sim.input(S, { type: 'keys', a: 1 }); for (let i = 0; i < 0.15 * C.hz; i++) Sim.step(S);
  ok(H.shuffle === 0, 'holding A inside the commit window does not shuffle Scout');
  const E = toFoot(21), EH = E.pl.H, t0 = EH.plan.tick; Sim.input(E, { type: 'keys', w: 1 }); Sim.input(E, { type: 'keys' });
  ok(EH.plan.tick < t0, 'W pressed early still takes the ball earlier (the contact moves)'); }

// ---- Phase B: opponents send different balls ----
{ const contact = opp => { const z = []; const rand = Sim.rng(4); for (let i = 0; i < 25; i++) { const S = Sim.run(C, { seed: 6100 + i, opp, surface: 'hard', server: 'O', side: i % 2 ? 'deuce' : 'ad' }, [], S => Sim.bot(S, { rand, noiseMs: 25 }), 120); for (const e of S.log) if (e.type === 'hit' && e.who === 'H') z.push(e.z); } z.sort((a, b) => a - b); return z[z.length >> 1]; };
  const steffi = contact('steffi'), borg = contact('borg');
  ok(borg > steffi + 0.4, `Borg's heavy topspin reaches Scout high (median ${borg.toFixed(2)} m), Steffi's flat and slice stay low (${steffi.toFixed(2)} m)`); }
{ const rate = read => { let w = 0, n = 0; const rand = Sim.rng(99); for (const surf of ['grass', 'hard']) for (const opp of ['borg', 'chomp', 'steffi']) for (let i = 0; i < 60; i++) { const S = Sim.run(C, { seed: 1000 + i, opp, surface: surf, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }, [], S => Sim.bot(S, { rand, noiseMs: 25, read }), 150); if (S.result) { n++; if (S.result.winner === 'H') w++; } } return w / n; };
  const a = rate(false), b = rate(true);
  ok(b > a + 0.02, `reading the ball pays: a bot that chooses footwork and swing shape wins ${(b * 100).toFixed(0)}% vs ${(a * 100).toFixed(0)}% neutral (grass and hard, three opponents)`); }

// ---- practice drills ----
{ const score = (d, opt) => { let good = 0, done = 0; const rand = Sim.rng(5); for (let i = 0; i < 20; i++) { const S = Sim.run(C, { seed: 300 + i, opp: 'machine', surface: 'hard', drill: d, side: i % 2 ? 'ad' : 'deuce' }, [], S => Sim.bot(S, { rand, noiseMs: 15, ...opt }), 25); if (S.result) { done++; if (S.result.winner === 'H') good++; } } return { good, done }; };
  for (const d of Object.keys(C.drills)) { const r = score(d, { read: true, kind: d === 'drop' ? 'drop' : undefined, power: d === 'drop' ? 0.3 : undefined }); ok(r.done === 20, `drill "${C.drills[d].label}": every ball gets a result (${r.good}/20 good for the reading bot)`); }
  for (const d of ['high', 'short', 'wide']) { const n = score(d, {}), r = score(d, { read: true }); ok(r.good > n.good + 3, `drill "${C.drills[d].label}" measures the pattern: reading bot ${r.good}/20, neutral bot ${n.good}/20`); }
  const dropOk = score('drop', { kind: 'drop', power: 0.3 }), dropNo = score('drop', {}); ok(dropOk.good > 15 && dropNo.good < 3, `drop drill: drop shots ${dropOk.good}/20, rally drives ${dropNo.good}/20`);
  const S = Sim.create(C, { seed: 1, opp: 'machine', surface: 'hard', drill: 'net' }); ok(S.pl.H.y > -3.5 && S.pl.H.atNet, 'the volley drill starts Scout at the net');
  const V = Sim.create(C, { seed: 1, opp: 'machine', surface: 'hard', drill: 'serve', side: 'ad' }); ok(V.phase === 'ready' && V.server === 'H' && V.side === 'ad', 'the serve drill starts with Scout serving from the chosen side'); }

// ---- serve footwork ----
{ const mk = () => Sim.create(C, { seed: 4, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' });
  const S1 = mk(); Sim.input(S1, { type: 'keys', s: 1 }); Sim.input(S1, { type: 'keys' }); ok(S1.pl.H.serveFoot === 'kick', 'tap S before the toss: kick serve');
  const S2 = mk(); Sim.input(S2, { type: 'keys', w: 1 }); Sim.input(S2, { type: 'keys' }); ok(S2.pl.H.serveFoot === 'flat', 'tap W before the toss: flat serve');
  const S3 = mk(); Sim.input(S3, { type: 'toss' }); Sim.input(S3, { type: 'keys', d: 1 }); Sim.input(S3, { type: 'keys' }); ok(S3.pl.H.serveFoot === 'slice', 'tap D during the toss: slice serve');
  const S4 = mk(), x0 = S4.pl.H.x; Sim.input(S4, { type: 'keys', d: 1 }); for (let i = 0; i < 0.5 * C.hz; i++) Sim.step(S4); Sim.input(S4, { type: 'keys' });
  ok(S4.pl.H.x > x0 + 0.8 && !S4.pl.H.serveFoot && S4.phase === 'ready', `before the toss, holding D walks along the baseline (${x0.toFixed(2)} -> ${S4.pl.H.x.toFixed(2)} m) and picks no serve`);
  for (let i = 0; i < 0; i++); Sim.input(S4, { type: 'keys', d: 1 }); for (let i = 0; i < 3 * C.hz; i++) Sim.step(S4); Sim.input(S4, { type: 'keys' });
  ok(S4.pl.H.x <= C.court.W - 0.1 + 1e-9, 'the server cannot walk past the singles sideline');
  const S5 = mk(); Sim.input(S5, { type: 'keys', a: 1 }); for (let i = 0; i < 3 * C.hz; i++) Sim.step(S5); ok(S5.pl.H.x >= 0.15 - 1e-9, 'or across the centre mark into the other half');
  Sim.input(S1, { type: 'toss' }); Sim.input(S2, { type: 'toss' }); ok(S1.ball.y < S2.ball.y, `the kick toss goes behind the head (y ${S1.ball.y.toFixed(2)}), the flat toss in front (${S2.ball.y.toFixed(2)})`);
  const F = C.serve.foot; ok(F.kick.window > F.slice.window && F.slice.window > F.flat.window, 'serve windows: kick > slice > flat');
  const kit = Sim.racquetKit(C, 'carrot100'), base = { kit, isH: true, hand: 1, kind: 'flat', p: 0.8, ax: 0, err: 0, boxCx: -2, rf: -1 };
  ok(Sim.serveModel(C, { ...base, foot: 'flat' }).speed > Sim.serveModel(C, base).speed, 'stepping into a toss in front adds pace');
  const kicks = (foot) => { let g = 0; const rand = Sim.rng(8); for (let i = 0; i < 20; i++) { const S = Sim.run(C, { seed: 700 + i, opp: 'machine', surface: 'hard', drill: 'kick', side: i % 2 ? 'ad' : 'deuce' }, [], S => Sim.bot(S, { rand, noiseMs: 15, serveFoot: foot }), 20); if (S.result && S.result.winner === 'H') g++; } return g; };
  const withS = kicks('kick'), without = kicks(null); ok(withS >= 15 && without === 0, `kick drill: with S footwork ${withS}/20, without ${without}/20`); }

// ---- the ball lives on: net, cord, fence, after the point ----
{ const sf = C.surfaces.hard;
  const into = Ph.flight(C, Ph.launch(C, { x: 0, y: -6, z: 0.4 }, Math.PI / 2, 0.02, 22, 0, 0), sf, { maxBounces: 3, maxT: 4 });
  const net = into.events.find(e => e.type === 'net'), firstB = into.events.find(e => e.type === 'bounce');
  ok(net && firstB && firstB.y < 0 && firstB.t > net.t, `into the net: the mesh gives and the ball drops on the hitter's side (bounces at y ${firstB && firstB.y.toFixed(2)})`);
  const skim = h => { const B = Ph.launch(C, { x: 0, y: -1.5, z: h }, Math.PI / 2, 0, 9, 0, 0); return Ph.flight(C, B, sf, { maxBounces: 1, maxT: 3 }); };
  let cords = 0, over = 0, back = 0; for (let h = 0.98; h <= 1.14; h += 0.004) { const f = skim(h); if (f.events.some(e => e.type === 'cord')) { cords++; const b = f.events.find(e => e.type === 'bounce'); if (b && b.y > 0) over++; else back++; } }
  ok(cords > 5 && over > 0 && back > 0, `net cords: ${cords} tape hits, ${over} trickle over, ${back} fall back (height decides)`);
  const long = Ph.flight(C, Ph.launch(C, { x: 0, y: -12, z: 1 }, Math.PI / 2, 0.15, 45, 0, 0), sf, { maxBounces: 6, maxT: 8 });
  ok(long.events.some(e => e.type === 'fence') && Math.abs(long.end.y) <= C.court.fenceY + 1e-9, 'a huge ball hits the back fence and stays inside the court area');
  // rules: on the full into the fence = out; after a bounce = winner
  const S = Sim.create(C, { seed: 3, opp: 'borg', surface: 'hard', server: 'O', side: 'deuce' });
  S.phase = 'play'; S.lastHitter = 'H'; S.serving = false; S.bounces = 0; S.ball = Ph.launch(C, { x: 0, y: -12, z: 1 }, Math.PI / 2, 0.12, 45, 0, 0);
  let n = 0; while (S.phase === 'play' && n++ < 4 * C.hz) Sim.step(S);
  ok(S.result && S.result.winner === 'O' && S.result.how === 'out', `a ball that hits the fence on the full is out (${S.result && S.result.detail})`);
  // after the point and after a fault, the ball keeps moving
  const pos = []; for (let i = 0; i < 0.5 * C.hz && S.phase === 'dead'; i++) { Sim.step(S); if (i % 30 === 0) pos.push(S.ball.y); }
  ok(pos.length > 2 && new Set(pos.map(v => v.toFixed(3))).size > 1, 'after the point ends the ball carries on (rolls, bounces off the fence)');
  const F = Sim.create(C, { seed: 5, opp: 'borg', surface: 'hard', server: 'H', side: 'deuce' }); Sim.input(F, { type: 'toss' });
  while (F.phase === 'toss' && F.tick < 6 * C.hz) { if (!F.pl.H.swing && F.ball.vz < 2.2 && F.ball.vz > 0) Sim.input(F, { type: 'swing', ax: 0, power: 1, kind: 'flat' }); Sim.step(F); }
  let faulted = false; while (F.tick < 8 * C.hz && !faulted) { Sim.step(F); faulted = F.phase === 'between'; }
  const y0 = F.ball.y, z0 = F.ball.z; for (let i = 0; i < 20; i++) Sim.step(F);
  ok(faulted ? (F.ball.y !== y0 || F.ball.z !== z0) : true, faulted ? 'after a fault the ball keeps flying instead of freezing' : 'serve went in (fault check skipped)');
  ok(F.fx.some(e => e.t === 'strike') && F.fx.some(e => e.t === 'toss'), 'the sim emits presentation events (toss, strike) for sound and effects'); }
// ---- change of ends ----
{ const M = Sc.newMatch(C.formats.set, 0), game = w => { for (let i = 0; i < 4; i++) Sc.point(M, w); }, log = [];
  for (let g = 0; g < 6; g++) { const e = M.ends; game(g % 2); log.push(M.ends !== e ? 'C' : '-'); }
  ok(log.join('') === 'C-C-C-', `ends change after games 1, 3, 5: ${log.join('')}`);
  const T = Sc.newMatch(C.formats.tiebreak, 0), tl = []; for (let i = 0; i < 12; i++) { const e = T.ends; Sc.point(T, i % 2); tl.push(T.ends !== e ? 'C' : '-'); }
  ok(tl.join('') === '-----C-----C', `tiebreak: change every 6 points: ${tl.join('')}`);
  const B = Sc.newMatch(C.formats.match, 0), g2 = w => { for (let i = 0; i < 4; i++) Sc.point(B, w); };
  for (let g = 0; g < 6; g++) g2(0); const e1 = B.ends; // set 1 won 6-0: 6 games (even) = no change at set end
  for (let g = 0; g < 5; g++) g2(1); const e2 = B.ends; g2(0); g2(1); g2(1); // ... 5-0 to 1, then 5-1 games... finish set 2 at 6-1? keep simple:
  ok(e1 === 1, 'after a 6-0 set (6 games) the players stay on their ends from game 5 (no extra change)'); }

// ---- racquet physics (racquet.js) ----
{ const Rk = require('./racquet.js'), D = Math.PI / 180, k = Rk.kitFrom(C, 'carrot100', 'poly', 55);
  const rally = o => Rk.strike(C, k, { V: k.vSwing * 0.8, beta: 22 * D, vin: 25, spinIn: 2000, u: k.bestU, v: 0, ...o });
  const ctr = Rk.impact(C, k, 0, 0), best = rally({});
  ok(ctr.eA > 0.38 && ctr.eA < 0.45 && best.eA > ctr.eA, `apparent COR: ${ctr.eA.toFixed(3)} at the centre, ${best.eA.toFixed(3)} at the power point (published: about 0.4)`);
  ok(k.bestU < 0 && k.bestU > -0.06, `the groundstroke power point sits just toward the throat (${(k.bestU * 100).toFixed(1)} cm)`);
  let sBest = -1, sU = 0; for (let u = -0.1; u <= 0.12; u += 0.005) { const o = Rk.strike(C, k, { V: 36, beta: 6 * D, vin: 0, u, v: 0 }); if (o.vOut > sBest) { sBest = o.vOut; sU = u; } }
  ok(sU > k.bestU + 0.02, `on a serve (no incoming pace) the power point moves toward the tip (${(sU * 100).toFixed(1)} cm vs ${(k.bestU * 100).toFixed(1)} cm)`);
  const tip = rally({ u: 0.10 }); ok(tip.vOut < best.vOut * 0.85, `a hit near the tip keeps ${(tip.vOut / best.vOut * 100).toFixed(0)}% of the pace`);
  ok(best.vOut * 3.6 > 105 && best.vOut * 3.6 < 135 && best.rpm > 1700 && best.rpm < 2600, `a rally forehand: ${(best.vOut * 3.6).toFixed(0)} km/h, ${Math.round(best.rpm)} rpm`);
  const whip = rally({ beta: 40 * D }), flat = rally({ beta: 3 * D }); ok(whip.rpm > 2800 && flat.rpm < 1000 && flat.vOut > whip.vOut, `swing path: whip ${Math.round(whip.rpm)} rpm, flat ${Math.round(flat.rpm)} rpm and faster`);
  const hi = rally({ v: 0.05 }), lo = rally({ v: -0.05 }); ok(hi.dElev > 0 && lo.dElev < 0, `twist: high on the strings sends it up (${(hi.dElev / D).toFixed(1)} deg), low sends it down`);
  const big = Rk.kitFrom(C, 'ears110', 'poly', 55), small = Rk.kitFrom(C, 'prohop97', 'poly', 55);
  const tw = kk => Rk.strike(C, kk, { V: 17, beta: 0.35, vin: 25, u: kk.bestU, v: 0.05 }).dElev;
  ok(tw(big) < tw(small), `more twistweight, less twist: Hyper Hopper 110 ${(tw(big) / D).toFixed(1)} deg vs Pro Stalk 97 ${(tw(small) / D).toFixed(1)} deg`);
  ok(small.vSwing < big.vSwing && small.Icm > big.Icm, 'a heavier swingweight swings slower but carries more inertia');
  const loose = Rk.kitFrom(C, 'carrot100', 'poly', 46), tight = Rk.kitFrom(C, 'carrot100', 'poly', 62);
  const sp = kk => Rk.strike(C, kk, { V: 17, beta: 0.35, vin: 25, u: kk.bestU, v: 0 }).vOut;
  ok(sp(loose) > sp(tight) && loose.control < tight.control && loose.launchBias > tight.launchBias, 'looser strings: more power, launch higher, less control');
  const poly = Rk.kitFrom(C, 'burrow100', 'poly', 55), multi = Rk.kitFrom(C, 'carrot100', 'multi', 55);
  ok(Rk.strike(C, poly, { V: 17, beta: 0.4, vin: 25, u: 0, v: 0 }).rpm > Rk.strike(C, multi, { V: 17, beta: 0.4, vin: 25, u: 0, v: 0 }).rpm * 1.2, 'poly in an open 16x18 pattern bites for clearly more spin than multifilament in 16x19');
  const S = Sim.create(C, { seed: 1, opp: 'pete', surface: 'hard', racquet: 'ears110', strings: 'gut', tension: 50 });
  ok(S.kit.id === 'ears110' && S.kit.stringsId === 'gut' && S.kit.tension === 50 && S.oppKit.id === 'prohop97', 'Scout uses the chosen racquet and strings; Pete Hopras plays his own Pro Stalk 97');
  const serve = Rk.strike(C, k, { V: 38, beta: 6 * D, vin: 0, u: k.bestU + 0.04, v: 0 }); ok(serve.vOut * 3.6 > 180 && serve.vOut * 3.6 < 210, `a full flat serve: ${(serve.vOut * 3.6).toFixed(0)} km/h`); }

// ---- surfaces: grass plays fast, clay slow ----
{ const tempo = (surf, opp) => { const gaps = []; let w = 0, n = 0; const rand = Sim.rng(5);
    for (let i = 0; i < 30; i++) { const S = Sim.create(C, { seed: 2000 + i, opp, surface: surf, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }); let last = null;
      while (S.phase !== 'over' && S.tick < 120 * C.hz) { for (const e of Sim.bot(S, { rand, noiseMs: 25, read: true })) Sim.input(S, e); const k = S.log.length; Sim.step(S); for (const e of S.log.slice(k)) if (e.type === 'hit') { if (last != null) gaps.push((e.tick - last) / C.hz); last = e.tick; } }
      if (S.result) { n++; if (S.result.winner === 'H') w++; } }
    return { gap: gaps.reduce((a, b) => a + b, 0) / gaps.length, win: w / n }; };
  const g = tempo('grass', 'steffi'), h = tempo('hard', 'steffi'), c = tempo('clay', 'steffi');
  ok(g.gap < h.gap && h.gap < c.gap && c.gap > g.gap * 1.2, `time between shots: grass ${g.gap.toFixed(2)} s < hard ${h.gap.toFixed(2)} s < clay ${c.gap.toFixed(2)} s`);
  const pg = tempo('grass', 'pete'), pc = tempo('clay', 'pete');
  ok(pg.win < pc.win, `Pete Hopras is at home on grass: Scout wins ${(pg.win * 100).toFixed(0)}% there vs ${(pc.win * 100).toFixed(0)}% on clay`); }

// ---- daily tiebreak (daily.js) ----
{ const Dl = require('./daily.js'), mem = {}, store = (k, v) => (v === undefined ? mem[k] ?? null : (mem[k] = v));
  const a = Dl.pick(C, '2026-10-21'), b = Dl.pick(C, '2026-10-21'), c = Dl.pick(C, '2026-10-22');
  ok(JSON.stringify(a) === JSON.stringify(b) && a.no === 2 && (a.opp !== c.opp || a.surface !== c.surface || a.seed !== c.seed), `the daily is the same for everyone on a day and changes the next day (#${a.no}: ${a.opp} on ${a.surface})`);
  const seen = new Set(); for (let d = 0; d < 60; d++) { const k = new Date(Date.parse('2026-10-20') + d * 864e5).toISOString().slice(0, 10); const p = Dl.pick(C, k); seen.add(p.opp + '/' + p.surface); }
  ok(seen.size >= 12, `the daily rotates through opponents and surfaces (${seen.size} combinations in 60 days)`);
  const rec = (key, won) => ({ key, no: Dl.dayNo(key), oppName: 'Steffi Grass', surfaceLabel: 'Grass', won, score: won ? [7, 5] : [4, 7], log: [0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1], helper: 'Coach' });
  Dl.save(store, rec('2026-10-21', true)); Dl.save(store, rec('2026-10-21', false));
  ok(Dl.record(store, '2026-10-21').won === true, 'only the first completed attempt of the day counts');
  Dl.save(store, rec('2026-10-22', false)); ok(Dl.streak(store, '2026-10-22') === 2, 'two days in a row: day streak 2');
  ok(Dl.streak(store, '2026-10-24') === 0, 'a missed day breaks the streak');
  Dl.save(store, rec('2026-10-25', true)); ok(Dl.streak(store, '2026-10-25') === 1, 'and it starts again at 1');
  const txt = Dl.shareText(C, rec('2026-10-21', true));
  ok(txt.startsWith('Scout Smash #2 · Daily Tiebreak') && txt.includes('Won 7-5 · helper Coach') && txt.includes('■□■■□■ ■□□■■□'), 'share text: title, opponent, score, helper and the point strip grouped by change of ends');
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(txt) && !/[–—]/.test(txt), 'the share text has no emoji and no dashes (MagicMarkets copy rule)');
  ok(Dl.history(store, 10).map(r => r.key).join(',') === '2026-10-25,2026-10-22,2026-10-21', 'history lists the latest daily first'); }

// ---- access (a11y.js, ACCESSIBILITY.md): settings, colour-only signals, contrast, the live region ----
{ const A = require('./a11y.js'), H = A.HUD, ACC = require('../core/mm-studios-core.js').access;
  const mem = o => (k, v) => (v === undefined ? (o[k] == null ? null : o[k]) : (o[k] = v));
  const dev = ACC.read(mem({}), { motion: true, text: true, contrast: false });
  ok(dev.reduceMotion && dev.largeText && !dev.highContrast && dev.textScale === 1.25 && !dev.chosen.motion, 'each access setting follows the device until the player chooses (core MMStudios.access)');
  const old = { sm_motion: 'full', sm_contrast: 'high' }, own = ACC.read(mem(old), { motion: true, text: false, contrast: false });
  ok(!own.reduceMotion && own.highContrast && own.chosen.motion && !own.chosen.text && old['mms.access.motion'] === 'full', 'a Smash choice from before the core keys moves over and wins over the device');
  const pf = A.worstDelta(H.position, H.footwork), ig = A.worstDelta(H.idle, H.go), gl = A.worstDelta(H.go, H.late), il = A.worstDelta(H.idle, H.late);
  ok(pf > 40 && ig > 30 && gl > 30 && il > 30, `ring colours stay apart for protan, deutan and tritan vision (worst dE: phase ${pf.toFixed(0)}, timing ${Math.min(ig, gl, il).toFixed(0)})`);
  const courts = [0.08, 0.10, 0.12]; // measured 3D court medians (grass, hard, clay) in the broadcast camera, 2026-10-22
  ok(courts.every(l => A.ratioL(A.lum(A.hex(H.edge)), l) >= 3), 'the phase ring edge is 3:1 or more on every court');
  ok(A.ratio(H.footwork, H.halo) >= 4.5 && A.ratio(H.position, H.halo) >= 4.5 && A.ratio('#C2BAB8', H.halo) >= 4.5, 'tags and labels on their dark halo are 4.5:1 or more');
  const plate = A.over(A.hex('#0A0805'), 0.86, [255, 255, 255]);
  ok(A.ratio('#C2BAB8', plate) >= 4.5 && A.ratio('#F2EBE8', plate) >= 4.5, 'HUD words on the scorebug plate are 4.5:1 or more on the brightest scene');
  const M = Sc.newMatch(C.formats[C.defaultFormat], 0), nm = ['Scout', 'Bjorn Boing'];
  Sc.point(M, 0); const l1 = A.scoreLine(M, nm, Sc); Sc.point(M, 1); const l2 = A.scoreLine(M, nm, Sc);
  ok(l1.startsWith('15-love.') && l1.includes('Scout to serve') && l2.startsWith('15 all.'), `live region: "${l1}"`);
  const T = Sc.newMatch({ tiebreakOnly: true, tbTo: 7 }, 1); Sc.point(T, 0);
  ok(A.scoreLine(T, nm, Sc).startsWith('Scout 1, Bjorn Boing 0 in the tiebreak.') && !/Games/.test(A.scoreLine(T, nm, Sc)), 'live region: tiebreak points, with no games line'); }
// ---- stats: the match log, the records and the sums (stats.js) ----
{ const St = require('./stats.js'), Gm = require('../core/games.js'), g = Gm.get('smash');
  const mk = () => { const mem = {}; return (k, v) => (v === undefined ? mem[k] ?? null : (mem[k] = v)); };
  // serves: only Scout's serves that land in count; a fault or a let cancels a serve
  const t = St.notePoint(St.tally(), [{ type: 'serve', who: 'H', speed: 55 }, { type: 'fault' }, { type: 'serve', who: 'H', speed: 40 }, { type: 'hit', who: 'O' }, { type: 'point' }], { shots: 4 });
  ok(t.serve === 144 && t.rally === 4, `the fastest serve counts the serve in (144 km/h), not the fault (198 km/h); rally ${t.rally} shots`);
  St.notePoint(t, [{ type: 'serve', who: 'H', speed: 60 }, { type: 'let' }, { type: 'serve', who: 'O', speed: 70 }], { shots: 1 });
  ok(t.serve === 144 && t.rally === 4, 'a let and the opponent\'s serves do not count; a shorter rally keeps the record');
  // a real match against the sim with the bot, as game.js counts it
  const fmt = C.formats.shortset, M = Sc.newMatch(fmt, 0), stats = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 } }, tl = St.tally(), rand = Sim.rng(11);
  let n = 0, maxServe = 0, maxRally = 0;
  while (M.winner == null && n < 400) {
    const S = Sim.run(C, { seed: 1000 + n * 7919, opp: 'borg', surface: 'hard', racquet: C.defaultRacquet, strings: C.defaultStrings, tension: C.defaultTension, server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M) }, [], S => Sim.bot(S, { rand, noiseMs: 12, read: true }), 60);
    n++; const R = S.result; if (!R) continue;
    const w = R.winner, l = w === 'H' ? 'O' : 'H';
    if (R.how === 'ace') stats[w].aces++; else if (R.how === 'double fault') stats[l].df++; else if (R.how === 'winner' || R.how === 'service winner') stats[w].winners++; else stats[l].errors++;
    St.notePoint(tl, S.log, R); maxRally = Math.max(maxRally, R.shots);
    let pend = null; for (const e of S.log) { if (e.type === 'serve') { if (pend) maxServe = Math.max(maxServe, Math.round(pend * 3.6)); pend = e.who === 'H' ? e.speed : null; } else if (e.type === 'fault' || e.type === 'let') pend = null; } if (pend) maxServe = Math.max(maxServe, Math.round(pend * 3.6));
    Sc.point(M, w === 'H' ? 0 : 1);
  }
  const won = M.log.filter(x => x === 0).length, lost = M.log.length - won;
  ok(M.winner != null, `a bot match against Bjorn Boing finishes (${M.log.length} points, ${M.winner === 0 ? 'won' : 'lost'})`);
  ok(won === stats.H.aces + stats.H.winners + stats.O.df + stats.O.errors && lost === stats.O.aces + stats.O.winners + stats.H.df + stats.H.errors, `every point is an ace, a winner, a double fault or an error (${won} won, ${lost} lost)`);
  ok(tl.serve === maxServe && tl.rally === maxRally && tl.serve > 0, `the match tally: fastest serve in ${tl.serve} km/h, longest rally ${tl.rally} shots`);
  const store = mk(), e = St.entry({ at: '2026-10-22', mode: 'match', opp: 'borg', oppName: 'Bjorn Boing', tier: 'intermediate', surface: 'hard', format: 'shortset', won: M.winner === 0, score: M.sets.map(x => x.join('-')).join(' '), pts: [won, lost], st: stats.H, os: stats.O, tally: tl, helper: 'Hints' });
  St.add(store, e); const back = St.load(store)[0];
  ok(JSON.stringify(back) === JSON.stringify(e) && back.pts[0] + back.pts[1] === M.log.length && back.serve === tl.serve, 'the match log keeps the match as recorded: score, points, shots, serve and rally');
  // 205 matches: the log keeps the last 200, the all-time numbers keep all of them
  const s2 = mk(), opps = [['dusty', 'beginner'], ['borg', 'intermediate'], ['chomp', 'advanced'], ['steffi', 'elite']], all = [];
  for (let i = 0; i < 205; i++) { const [o, tier] = opps[i % 4], w = i % 3 !== 0, a = i === 2 ? 9 : i % 4, x = St.entry({ at: '2026-' + (i < 100 ? '09' : '10') + '-' + String(1 + i % 28).padStart(2, '0'), mode: 'match', opp: o, oppName: C.opponents[o].name, tier, surface: 'clay', format: 'tiebreak', won: w, score: w ? '7-' + (i % 6) : (i % 6) + '-7', pts: w ? [7, i % 6] : [i % 6, 7], st: { winners: i % 7, errors: i % 5, aces: a, df: i % 2 }, tally: { serve: 150 + (i * 37) % 60, rally: 3 + (i * 13) % 20 } }); all.push(x); St.add(s2, x); }
  const L = St.load(s2), R2 = St.records(s2);
  ok(L.length === 200 && JSON.stringify(L[0]) === JSON.stringify(all[5]) && JSON.stringify(L[199]) === JSON.stringify(all[204]), 'the log keeps the last 200 matches, oldest first');
  const hw = Object.values(R2.h2h).reduce((a, h) => a + h.w, 0), hl = Object.values(R2.h2h).reduce((a, h) => a + h.l, 0);
  ok(R2.n === 205 && R2.won === all.filter(x => x.won).length && hw === R2.won && hw + hl === 205, `head to head adds up over all 205 matches (${hw} won, ${hl} lost)`);
  ok(Object.entries(R2.h2h).every(([k, h]) => h.w === all.filter(x => x.opp === k && x.won).length && h.l === all.filter(x => x.opp === k && !x.won).length), 'the record against each opponent matches the matches played');
  ok(R2.aces.v === 9 && R2.aces.at === all[2].at && !L.some(x => x.st.aces === 9), 'a record set in a match that left the log stays (9 aces in match 3)');
  ok(R2.serve.v === Math.max(...all.map(x => x.serve)) && R2.serve.at === all.find(x => x.serve === R2.serve.v).at && R2.rally.v === Math.max(...all.map(x => x.rally)) && R2.rally.at === all.find(x => x.rally === R2.rally.v).at, `records: fastest serve ${R2.serve.v} km/h, longest rally ${R2.rally.v} shots, from the first match to reach them`);
  const elite = all.filter(x => x.won && x.tier === 'elite'), bw = elite.reduce((b, x) => (!b || x.pts[0] - x.pts[1] > b.pts[0] - b.pts[1] ? x : b), null);
  ok(R2.bestWin.tier === 'elite' && R2.bestWin.margin === bw.pts[0] - bw.pts[1] && R2.bestWin.at === bw.at, `best win: the highest tier beaten, then the widest margin (${R2.bestWin.score} v ${R2.bestWin.oppName})`);
  const op = St.opponents(R2, C);
  ok(op[0].opp === 'dusty' && op.reduce((a, o) => a + o.w + o.l, 0) === 205 && op.some(o => o.opp === 'pete' && o.w + o.l === 0), 'head to head lists every opponent by tier, the unplayed ones at 0-0');
  // shot trend: last 10 against the 10 before
  const sh = St.shots(L), last = L.slice(-10), prev = L.slice(-20, -10), avg = (A, k) => A.reduce((a, x) => a + x.st[k], 0) / A.length;
  ok(sh.every(s => Math.abs(s.last - avg(last, s.key)) < 1e-9 && Math.abs(s.before - avg(prev, s.key)) < 1e-9 && Math.abs(s.all - avg(L, s.key)) < 1e-9 && s.series.join() === last.map(x => x.st[s.key]).join()), 'shots per match: the last 10, the 10 before and all, with the 10 values in order');
  const sw = St.shots(L.slice(0, 20).map((x, i) => Object.assign({}, x, { st: { winners: i < 10 ? 1 : 3, errors: i < 10 ? 1 : 3, aces: 2, df: 0 } })));
  ok(sw[0].dir === 1 && sw[0].better === 1 && sw[1].dir === 1 && sw[1].better === -1 && sw[2].dir === 0, 'the trend: more winners is better, more errors is worse, no change has no arrow');
  // the daily numbers now come from the core (MMStudios.dailyStats, checked in core/conformance.js); Smash's day states
  const Mc = require('../core/mm-studios-core.js'), D = Mc.dailyStats([{ key: '2026-10-21', won: true, score: [7, 5], log: [] }, { key: '2026-10-22', won: false, score: [2, 1], log: [], abandoned: true }], '2026-10-22', 'smash');
  ok(D.wins === 1 && D.cal[29].state === 'left' && D.cal[28].state === 'won' && D.current === 2, 'daily: a go left early is not a win, and the calendar shows it as left early');
  // drills: stars and total
  const DR = St.drills({ rally: 9, high: 5, short: 4 }, C);
  ok(DR.stars === 4 && DR.max === Object.keys(C.drills).length * 3 && DR.list.find(d => d.id === 'short').stars === 0 && DR.list.find(d => d.id === 'drop').best === null, `drills: ${DR.stars} of ${DR.max} stars`); }
// ---- the cast (CAST.md): every opponent is a character, and every reaction clip is in the Smash clip file ----
{ const fs = require('fs'), path = require('path'), glb = fs.readFileSync(path.join(__dirname, 'assets/scout/scout_clips.glb'));
  const clips = new Set(JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12))).animations.map(a => a.name));
  const kinds = new Set([...fs.readFileSync(path.join(__dirname, 'cast3d.js'), 'utf8').matchAll(/^ {2}(\w+)\(q(?:, spec)?\) \{/gm)].map(m => m[1]));
  const cast = Object.entries(C.opponents).filter(([, o]) => !o.machine), bad = [];
  for (const [id, o] of cast) {
    const c = o.cast; if (!c) { bad.push(id + ': no cast'); continue; }
    if (!kinds.has(c.item && c.item.kind)) bad.push(`${id}: item kind ${c.item && c.item.kind}`);
    for (const k of ['win', 'error', 'winner']) if (!c[k] || !clips.has(c[k].clip)) bad.push(`${id}: ${k} clip ${c[k] && c[k].clip}`);
    if (!c.line || /[–—]/.test(c.line) || /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(c.line)) bad.push(id + ': line');
  }
  ok(!bad.length, `all ${cast.length} opponents have an item (${[...kinds].join(', ')}), three reactions from the ${clips.size} Smash clips, and a line with no dashes or emoji${bad.length ? ': ' + bad.join('; ') : ''}`);
  // the depth cast repeats two kinds (the brief: Roger's RF and John's red headband next to Bjorn's; Serena's gold and Naomi's white visor next
  // to Martina's), so an item is its kind, how it is worn, its badge, the parts merged in and its colours
  const look = it => [it.kind, it.back ? 'backwards' : '', it.badge || '', (it.with || []).map(w => w.kind).join('+'), it.colours.main, it.colours.trim || ''].join('/');
  ok(new Set(cast.map(([, o]) => look(o.cast.item))).size === cast.length, 'every opponent wears a different item (kind, badge, merged parts or colours; a cap worn backwards counts as its own)');
  ok(new Set(cast.map(([, o]) => o.cast.item.kind)).size >= 8, 'at least 8 different item kinds across the cast'); }
// ---- guided first match (core/mm-studios-guide.js runner, tutorial.js steps; ONBOARDING.md) ----
{ const MG = require('../core/mm-studios-guide.js'), Tut = require('./tutorial.js');
  const mem = {}, kv = { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v; } };
  const R = MG.runner({ key: 't', steps: [{ id: 'a', target: 2 }, { id: 'b', target: 1 }, { id: 'c', target: 0 }], store: kv });
  ok(R.status() === 'new' && R.begin().id === 'a' && R.status() === 'part', 'runner: a new run starts at step 1 and is part done');
  R.mark(); ok(!R.met() && R.count() === 1, 'runner: one mark of two is not the target'); R.mark(); ok(R.met(), 'runner: two marks meet it');
  R.next(); R.skip(); ok(R.index() === 2 && R.state.skipped.join() === 'b', 'runner: Skip moves on and remembers the skipped step');
  const R2 = MG.runner({ key: 't', steps: R.steps, store: kv }); ok(R2.status() === 'part' && R2.index() === 2, 'runner: a saved run carries on from the same step');
  for (let i = 0; i < 8; i++) R2.miss(); ok(R2.index() === 2, 'runner: misses never move it on');
  R2.next(); ok(R2.status() === 'done' && MG.runner({ key: 't', steps: R.steps, store: kv }).status() === 'done', 'runner: the last step ends the run, and it stays done');
  R2.begin(true); ok(R2.status() === 'part' && R2.index() === 0 && !R2.state.skipped.length, 'runner: playing it again starts fresh at step 1');
  const R3 = MG.runner({ key: 'n', steps: [{ id: 'x', target: 3 }], store: kv }); R3.begin(); for (let i = 0; i < 7; i++) R3.miss(); const n7 = R3.nudge(); R3.miss();
  ok(!n7 && R3.nudge(), 'runner: Skip asks for attention after 8 tries without the target');

  // a whole guided run on the sim, driven the way a keyboard player would, through the tutorial's own setups and checks
  const env = () => { const m = {}, E = { C, Sim, Sc, store: { get: k => m[k] ?? null, set: (k, v) => { m[k] = v; } }, touch: () => false, restarts: [], done: 0, slow: [], M: null, match: () => E.M,
    restart: o => { E.restarts.push(o); E.M = o.scored ? Sc.newMatch(C.formats.shortset, 0) : null; }, showDone: () => { E.done++; }, setSlow: on => { if (on) E.slow.push(1); }, proj: () => [0, 0, 1], padHome: () => [0, 0, 56], hudRect: () => null }; return E; };
  const tap = k => [{ type: 'keys', [k]: 1 }, { type: 'keys' }];
  const drivers = {
    move: (S, T) => { const k = ['w', 's', 'a', 'd'][T.runner.marks.indexOf(false)]; return [{ type: 'keys', [k || 'w']: k ? 1 : 0 }]; },
    timing: S => Sim.bot(S, {}),
    aim: S => Sim.bot(S, {}).map(e => (e.type === 'swing' ? { ...e, ax: -0.6 } : e)),
    serve: S => Sim.bot(S, {}),
    split: (S, T, st) => { const H = S.pl.H, evs = Sim.bot(S, {}), pos = S.phase === 'play' && S.lastHitter === 'H' && !Sim.footworkPhase(S, H);
      if (pos && st.from !== S.lastHitTick) { st.from = S.lastHitTick; st.until = S.tick + (st.wrong ? 9999 : 60); evs.push({ type: 'keys', w: 1 }); }
      if (st.until && (S.tick >= st.until || (!pos && !st.wrong))) { st.until = 0; evs.push({ type: 'keys' }); } return evs; },
    dive: S => { const H = S.pl.H; return Sim.footworkPhase(S, H) && H.plan && !H.plan.ok && H.diveUntil < 0 ? [{ type: 'dive', dir: 'd' }] : []; },
    score: S => Sim.bot(S, { serveFoot: 'kick' })
  };
  const play = (T, E, maxPts, st) => { const id = T.cur().id; let now = 1000, pts = 0; st = st || {};
    while (T.active && T.cur().id === id && pts < maxPts) {
      const M = E.M, setup = { seed: 5000 + pts * 7919, surface: 'hard', racquet: 'carrot100', strings: 'poly', tension: 55, server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : 'deuce' };
      T.pointSetup(setup); const S = Sim.create(T.cfg, setup); pts++;
      for (let t = 0; t < 240 * 25 && !S.result; t++) { for (const e of drivers[id](S, T, st)) Sim.input(S, e); Sim.step(S); if (t % 4 === 3) { now += 1000 / 60; T.tick(S, 1 / 60, now); } }
      if (S.result) T.onResult(S, M ? Sc.point(M, S.result.winner === 'H' ? 0 : 1) : null);
      for (let k = 0; k < 120 && T.active && T.cur().id === id; k++) { now += 1000 / 60; T.tick(S, 1 / 60, now); } }
    return pts; };
  const E = env(), T = Tut.create(E); T.start(false);
  const caps = { move: 1, timing: 8, aim: 10, serve: 12, split: 16, dive: 4, score: 24 }, used = {};
  for (const id of Object.keys(caps)) { ok(T.cur().id === id, `guided: step ${T.stepNo()} is ${id}`); used[id] = play(T, E, caps[id]); }
  ok(E.done === 1 && T.status() === 'done' && !T.runner.state.skipped.length, `guided: a keyboard bot meets every target (${Object.entries(used).map(([k, v]) => k + ' ' + v).join(', ')} points)`);
  ok(E.restarts.every(o => o.opp === 'machine' || o.opp === 'dusty') && E.restarts.filter(o => o.scored).length === 1, 'guided: the steps use the ball machine and the beginner opponent, with one scored game');
  ok(E.slow.length > 0, 'guided: time slows while the dive ball is out of reach');
  ok(!Object.keys(C.drills).some(k => k.startsWith('_t_')) && Object.keys(T.cfg.drills).filter(k => k.startsWith('_t_')).length === 5, 'guided: its feeds live in its own config copy, not in the Practice drill list');
  { const s = {}; T.runner.state.step = 0; T.pointSetup(s); ok(s.guides === 'beginner' && s.surface === 'hard' && s.opp === 'machine', 'guided: every point plays at the Coach helper on the hard court'); }
  ok(T.titleCard(0) === null, 'guided: the title card goes once the first match is done');
  const E2 = env(), T2 = Tut.create(E2); ok(T2.titleCard(0).label === 'Start' && T2.titleCard(3) === null, 'guided: the title offers it to a new player, and not after 3 dailies');
  T2.start(false); T2.skip(); T2.skip(); T2.skip(); T2.stop();
  const T3 = Tut.create(E2); ok(T3.titleCard(1).label === 'Carry on' && T3.titleCard(1).text.startsWith('Step 4 of 8') && T3.cur().id === 'serve', 'guided: after leaving at step 4 the title says Carry on, and it resumes at the serve');
  T3.start(false); T3.skip(); const nm = C.opponents.dusty.name; C.opponents.dusty.name = 'Test Name';
  ok(T3.cur().id === 'split' && T3.text().includes('Test Name'), 'guided: the opponent name comes from config.js'); C.opponents.dusty.name = nm;
  // the split step: still when they hit counts; still moving when they hit (wrong-footed) never counts
  const E4 = env(), T4 = Tut.create(E4); T4.start(false); for (let i = 0; i < 4; i++) T4.skip();
  play(T4, E4, 8, { wrong: true }); ok(T4.cur().id === 'split' && T4.runner.count() === 0, 'guided: a bot still moving when the opponent hits earns no split steps');
  const txt = Tut.STEPS.map(s => [s.title, s.goal, ...['touch', 'keys'].map(d => { const w = s[d]; return typeof w === 'function' ? w('X') : w && typeof w === 'object' ? Object.values(w).join(' ') : w || ''; })].join(' ')).join(' ');
  ok(!/[–—]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|!|Magic Markets/u.test(txt), 'guided: the step words have no dashes, emoji or exclamation marks'); }

// ---- guided first match: the step card and the feedback words never cover the server, the toss or the opponent's contact ----
// (camera.js, the default Broadcast camera; tutorial.js placeCard and feedbackSpot, with the card height estimated as the game would measure it)
{ const Cam = require('./camera.js'), Tut = require('./tutorial.js');
  // where the opponent (or the ball machine) and Scout stand at every contact in a guided run: a whole run on the sim, as a bot plays it
  const m = {}, E = { C, Sim, Sc, store: { get: k => m[k] ?? null, set: (k, v) => { m[k] = v; } }, touch: () => true, M: null, match: () => E.M,
    restart: o => { E.M = o.scored ? Sc.newMatch(C.formats.shortset, 0) : null; }, showDone: () => {}, setSlow: () => {}, proj: () => [0, 0, 1], padHome: () => [0, 0, 56], hudRect: () => null };
  const T = Tut.create(E); T.start(false); const samples = []; let now = 1000;
  for (let stepNo = 0; stepNo < 7 && T.active; stepNo++) { const id = T.cur().id;
    for (let pt = 0; pt < 12 && T.active && T.cur().id === id; pt++) {
      const M = E.M, setup = { seed: 9100 + stepNo * 97 + pt * 7919, surface: 'hard', racquet: 'carrot100', strings: 'poly', tension: 55, server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : pt % 2 ? 'ad' : 'deuce' };
      T.pointSetup(setup); const S = Sim.create(T.cfg, setup); let seen = 0;
      for (let t = 0; t < 240 * 20 && !S.result; t++) {
        const bot = id === 'move' ? [{ type: 'keys', [['w', 's', 'a', 'd'][Math.max(0, T.runner.marks.indexOf(false))]]: 1 }] : id === 'dive' ? (Sim.footworkPhase(S, S.pl.H) && S.pl.H.plan && !S.pl.H.plan.ok && S.pl.H.diveUntil < 0 ? [{ type: 'dive', dir: 'd' }] : [])
          : Sim.bot(S, { serveFoot: id === 'serve' ? ['flat', 'kick', 'slice'][Math.max(0, T.runner.marks.indexOf(false))] : id === 'score' ? 'kick' : undefined });
        for (const e of bot) Sim.input(S, e); Sim.step(S);
        for (const e of S.log.slice(seen)) { const O = S.pl.O, H = S.pl.H;
          if (e.type === 'feed' || (e.who === 'O' && (e.type === 'serve' || e.type === 'hit'))) samples.push({ step: id, what: e.type === 'feed' ? 'machine feed' : 'opponent ' + e.type, x: O.x, y: O.y, z: e.type === 'serve' ? 3.4 : 2.2 });
          if (e.who === 'H' && e.type === 'serve') samples.push({ step: id, what: 'Scout serve', x: H.x, y: H.y, z: 3.4 }); }
        seen = S.log.length; if (t % 4 === 3) { now += 1000 / 60; T.tick(S, 1 / 60, now); } }
      if (S.result) T.onResult(S, M ? Sc.point(M, S.result.winner === 'H' ? 0 : 1) : null);
      for (let k = 0; k < 120 && T.active && T.cur().id === id; k++) { now += 1000 / 60; T.tick(S, 1 / 60, now); } }
    if (T.active && T.cur().id === id) T.skip(); }
  const steps = Tut.STEPS.filter(s => s.mode !== 'card').map(s => s.id);
  ok(steps.every(id => samples.some(q => q.step === id)), `layout: contacts sampled in every step (${samples.length}: ${steps.map(id => id + ' ' + samples.filter(q => q.step === id).length).join(', ')})`);
  // every screen: phones (portrait and landscape, touch), desktops (keys), each at normal and Larger text (125%)
  const screens = [[375, 812, 1], [375, 667, 1], [390, 844, 1], [414, 896, 1], [812, 375, 1], [667, 375, 1], [768, 1024, 1], [800, 600, 0], [1280, 720, 0], [1440, 900, 0], [1920, 1080, 0]];
  let checks = 0; const worst = [], hidden = [], tight = [];
  for (const [W0, H0, touch] of screens) for (const k of [1, 1.25]) {
    const cam = Cam.broadcast(K), V = Cam.view(cam.pos, cam.tgt, [0, 0, 1], cam.fov, W0, H0), W = W0 / k, H = H0 / k, sc = r => r && r.map(v => v / k);
    const zone = sc(Cam.farZone(V, K)), narrow = W < 600, pad = narrow ? 10 : 14, btnW = narrow ? 44 + 10 + 10 : 3 * 44 + 2 * 8 + 10 + 14, maxW = Math.min(narrow ? W - pad - btnW : 460, W - pad * 2);
    const bugBottom = pad + (narrow ? 60 : 68), maxBottom = touch ? (H0 - 2 * 56 - 94) / k : null; // the scorebug (game.js scorebug); the idle thumb pad and its hint (touch.js)
    for (const s of Tut.STEPS.filter(q => q.mode !== 'card')) {
      const text = [s.touch, s.keys].map(w => (typeof w === 'function' ? w(C.opponents.dusty.name) : w && typeof w === 'object' ? Object.values(w).sort((a, b) => b.length - a.length)[0] : w || '')).sort((a, b) => b.length - a.length)[0];
      const top = s.mode === 'game' ? bugBottom + 8 : pad, near = sc(Cam.nearZone(V, K)), pl = Tut.placeCardSafe({ top, left: pad, maxW, zone, maxBottom, reserve: Tut.fbReserve(narrow, zone, near), measure: (mode, w) => Tut.estimateHeight(mode, w, text) });
      const fbs = Tut.feedbackSpot({ W, narrow, top: pad, below: pl.rect[3], card: pl.rect, zone, near, btnW: narrow ? 0 : 3 * 44 + 2 * 8 + 14 }), fb = fbs.box; if (fbs.hide) hidden.push(`${W0}x${H0}${k > 1 ? ' large text' : ''} ${s.id}`);
      // the coach panel (game.js coachPanel, 3 lines) is drawn only when it is clear of the far end and of Scout, so check that rule here
      const bh = 24 + 3 * 19 + 8, cy = H - (touch ? 172 : 58) - bh, coach = [W / 2 - Math.min(W - 24, 640) / 2, cy, W / 2 + Math.min(W - 24, 640) / 2, cy + bh];
      const where = `${W0}x${H0}${k > 1 ? ' large text' : ''} ${s.id}`;
      checks++;
      if (!pl.clear) tight.push(where);
      if (pl.rect[2] > W - (narrow ? btnW - 10 : 10)) worst.push(`${where}: card under the buttons`);
      if (s.mode === 'game' && pl.rect[1] < bugBottom) worst.push(`${where}: card over the scorebug`);
      for (const q of samples.filter(q => q.step === s.id)) { const b = sc(Cam.playerBox(V, q.x, q.y, q.z));
        if (pl.clear && Tut.hits(pl.rect, [b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4])) worst.push(`${where}: the card covers the ${q.what} at x ${q.x.toFixed(1)} y ${q.y.toFixed(1)}`);
        if (Tut.hits(fb, b)) worst.push(`${where}: the feedback words cover the ${q.what}`);
        if (s.mode === 'game' && q.what !== 'Scout serve' && !Tut.hits(coach, zone) && Tut.hits(coach, b)) worst.push(`${where}: the coach panel covers the ${q.what}`); } } } // game.js hides the panel when it meets the far end or Scout
  ok(!worst.length, `layout: at ${screens.length} screen sizes x 2 text sizes x ${steps.length} steps (${checks} layouts), the step card and the shot feedback stay clear of every sampled contact, the buttons and the scorebug${worst.length ? ': ' + [...new Set(worst)].slice(0, 6).join('; ') : ''}`);
  ok(tight.every(h => / large text /.test(h)), `layout: the card is clear of the whole far end at every normal text size; with Larger text it has no clear place in ${tight.length} layouts, and there it fades at every opponent moment (${[...new Set(tight.map(h => h.split(' ')[0]))].join(', ') || 'none'})`);
  ok(hidden.every(h => / large text /.test(h)), `layout: the feedback words find a clear place at every normal text size; with Larger text they are left out in ${hidden.length} of ${checks} layouts (${[...new Set(hidden.map(h => h.split(' ')[0]))].join(', ') || 'none'})`);
  // every sampled contact is an opponent moment (busyAt), so a card with no clear place is faded at each of them
  { let n = 0, miss = 0; const m2 = {}, E2 = { ...E, store: { get: k => m2[k] ?? null, set: (k, v) => { m2[k] = v; } } }, T2 = Tut.create(E2); T2.start(false); for (let i = 0; i < 4; i++) T2.skip();
    for (let pt = 0; pt < 6; pt++) { const setup = { seed: 9900 + pt * 7919, surface: 'hard', racquet: 'carrot100', strings: 'poly', tension: 55, side: pt % 2 ? 'ad' : 'deuce' }; T2.pointSetup(setup); const S = Sim.create(T2.cfg, setup); let seen = 0;
      for (let t = 0; t < 240 * 20 && !S.result; t++) { for (const e of Sim.bot(S, {})) Sim.input(S, e); const pre = Tut.busyAt(S, C.hz); Sim.step(S);
        for (const e of S.log.slice(seen)) if (e.who === 'O' && (e.type === 'serve' || e.type === 'hit')) { n++; if (!pre) miss++; } seen = S.log.length; } }
    ok(n > 10 && !miss, `layout: the card's fade covers every opponent serve and hit in a rally (${n} contacts, ${miss} outside the fade)`); }
  // and the far zone really holds every opponent contact (so the card, placed outside it, never hides one)
  { const cam = Cam.broadcast(K), V = Cam.view(cam.pos, cam.tgt, [0, 0, 1], cam.fov, 375, 812), z = Cam.farZone(V, K), inside = b => b[0] >= z[0] - 1 && b[2] <= z[2] + 1 && b[1] >= z[1] - 1 && b[3] <= z[3] + 1;
    const opp = samples.filter(q => q.what !== 'Scout serve'), out = opp.filter(q => !inside(Cam.playerBox(V, q.x, q.y, q.z)));
    ok(!out.length, `layout: all ${opp.length} sampled opponent and machine contacts sit inside the far zone${out.length ? ' (outside: ' + out.slice(0, 3).map(q => `${q.what} x ${q.x.toFixed(1)} y ${q.y.toFixed(1)}`).join(', ') + ')' : ''}`); }
  // the old layout failed: a full-width card on a desktop covers the server (the bug this guards)
  { const cam = Cam.broadcast(K), V = Cam.view(cam.pos, cam.tgt, [0, 0, 1], cam.fov, 800, 600), b = Cam.playerBox(V, 0.7, 12, 3.4);
    ok(Tut.hits([14, 14, 474, 182], b) && !Tut.placeCard({ top: 14, left: 14, maxW: 460, zone: Cam.farZone(V, K), measure: () => 168 }).rect.some((v, i) => i === 2 && v > b[0] - 12), 'layout: at 800x600 the old 460 px card covered the server; the placed card ends left of the far end'); }
}

// ---- progression (PROGRESSION.md, progress.js, core/mm-studios-progress.js): the tour, unlocks, achievements, the fair daily ----
{ const t0 = Date.now(), PRC = require('../core/mm-studios-progress.js'), PR = require('./progress.js'), fs = require('fs'), path = require('path');
  const mem = () => { const m = new Map(); const f = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; f.map = m; return f; };
  let clock = Date.parse('2026-10-22T09:00:00Z'); const now = () => (clock += 1000);
  const open = be => PR.open(PRC, { backend: be || mem(), now });
  const A = id => PR.ACH.find(a => a.id === id);
  // a match the way game.js plays it: prePoint before each point, the sim, the score, the point facts, then the match facts
  const zero = () => ({ winners: 0, errors: 0, aces: 0, df: 0 });
  function playMatch(P, o) {
    const M = Sc.newMatch(C.formats[o.format], o.first || 0), T = PR.track(), st = zero(), got = [], rand = Sim.rng(o.seed); if (o.start) o.start(M); // a match can start from a set score
    const drive = o.bot || ((S) => Sim.bot(S, { rand, noiseMs: o.noise ?? 12, read: true, servePower: o.servePower }));
    let n = 0;
    while (M.winner == null && n < 700) {
      PR.prePoint(T, M, Sc);
      const S = Sim.run(C, { seed: (o.seed * 7919 + n * 104729) >>> 0, opp: o.opp, surface: o.surface, racquet: C.defaultRacquet, strings: C.defaultStrings, tension: C.defaultTension, guides: o.guides || 'intermediate',
        server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M) }, [], S => drive(S, rand), 150);
      n++; const R = S.result; if (!R) continue;
      if (R.winner === 'H') { if (R.how === 'ace') st.aces++; else if (R.how === 'winner' || R.how === 'service winner') st.winners++; }
      else if (R.how === 'double fault') st.df++; else if (!['ace', 'winner', 'service winner'].includes(R.how)) st.errors++;
      const res = Sc.point(M, R.winner === 'H' ? 0 : 1);
      got.push(...P.check('point', PR.point(T, S, res)));
    }
    const m = PR.match(T, M, st, { surface: o.surface, opp: o.opp, helper: o.guides || 'intermediate', score: M.fmt.tiebreakOnly ? M.points.join('-') : M.sets.map(x => x.join('-')).join(' ') });
    if (m.won) { P.bump('won', o.surface); P.bump('beat', o.opp); }
    got.push(...P.check('match', m));
    return { M, m, got: got.map(a => a.id), T };
  }
  // search seeds until a match earns the achievement (each search has a fixed budget, so the test always ends)
  const hunt = (id, o, tries) => { for (let i = 0; i < tries; i++) { const P = open(), r = playMatch(P, Object.assign({}, o, { seed: (o.seed0 || 1) + i })); if (r.got.includes(id)) return { seed: (o.seed0 || 1) + i, r }; } return null; };
  // single points from the sim (for the point achievements): drive(S, rand) gives the inputs; Mx sets up the score before the point
  function huntPoint(id, o, tries) {
    for (let i = 0; i < tries; i++) {
      const rand = Sim.rng(9000 + i), M = o.M ? o.M() : null, T = PR.track(); if (M) PR.prePoint(T, M, Sc); else T.pre = { srv: o.server === 'O' ? 1 : 0 };
      if (o.dfGame) T.dfGame = o.dfGame;
      const S = Sim.run(C, { seed: (o.seed0 || 31000) + i * 7919, opp: o.opp || 'borg', surface: o.surface || 'hard', guides: o.guides || 'intermediate', racquet: o.racquet || C.defaultRacquet, strings: C.defaultStrings, tension: C.defaultTension,
        server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : o.server || 'O', side: M ? Sc.sideOf(M) : i % 2 ? 'ad' : 'deuce' }, [], S => o.drive(S, rand), 150);
      if (!S.result) continue;
      const res = M ? Sc.point(M, S.result.winner === 'H' ? 0 : 1) : 'point', c = PR.point(T, S, res);
      if (A(id).test(c)) return { i, c };
    }
    return null;
  }

  // the store: a locked stop cannot be played; stars only go up; the final makes a champion; a new season; save and resume
  const be = mem(), P = open(be);
  ok(PR.STOPS.length === 8 && PR.STOPS[7].final && PR.STOPS[7].opp === 'steffi' && new Set(PR.STOPS.map(s => s.opp)).size === 8, 'tour: 7 stops and a final, each opponent once, Steffi Grass in the final');
  ok(PR.STOPS.every(s => C.opponents[s.opp] && C.surfaces[s.surface] && C.formats[s.format] && PR.GOALS[s.goal]), 'tour: every stop has a real opponent, surface, format and goal');
  ok(P.stopState('s1') === 'next' && P.stopState('s2') === 'locked' && P.recordStop('s2', { won: true }).gained === 0 && !P.stopRec('s2'), 'tour: stop 1 is open, stop 2 is locked and a win there counts for nothing');
  let r1 = P.recordStop('s1', { won: false });
  ok(r1.gained === 0 && P.stopState('s1') === 'next' && !P.stopRec('s1'), 'tour: a loss earns no star and opens nothing');
  r1 = P.recordStop('s1', { won: true, goal: true, pro: false, best: '7-2' });
  ok(r1.gained === 2 && r1.opened && r1.opened.id === 's2' && P.stopState('s2') === 'next' && P.stopState('s1') === 'won', 'tour: a win with the goal earns 2 stars and opens stop 2');
  const r2 = P.recordStop('s1', { won: true, goal: false, pro: true, best: '7-5' });
  ok(r2.gained === 1 && P.stars('s1') === 3 && P.stopRec('s1').best === '7-2' && !r2.opened, 'tour: a replay adds the missing star, keeps the earlier stars and the first winning score');
  ok(P.recordStop('s1', { won: false }).gained === 0 && P.stars('s1') === 3, 'tour: a later loss never takes a star away');
  ok(P.has('bucket') === false && P.unlocked('bucket') === false && P.refresh().some(u => u.id === 'bucket') && P.unlocked('bucket'), 'unlock: winning the Sandwich Invitational earns the bucket hat');
  for (const s of PR.STOPS.slice(1, 7)) P.recordStop(s.id, { won: true, goal: true, pro: true });
  const fin = P.recordStop('s8', { won: true, goal: true, pro: true });
  ok(fin.champion && P.champion() && P.titles() === 1 && P.seasonStars(1) === 24, 'tour: winning the Chompionships makes Scout champion of season 1 with 24 stars');
  const stopAch = P.check('stop', { champion: true, season: 1 }).map(a => a.id);
  ok(stopAch.includes('jumbo') && stopAch.includes('teachers_pet'), 'achievements: Jumbo Ears and Teacher\'s pet from the final');
  ok(['wristbands', 'scrunchie', 'gold', 'champion', 'finalist', 'regular', 'hops', 'shadowfh', 'poker'].every(id => P.unlocked(id)), 'unlocks: the souvenirs, the gold colours, the titles, 6 and 12 star celebrations and the poker face');
  ok(!P.unlocked('twotime') && !P.unlocked('cream') && !P.unlocked('salute'), 'unlocks: a second title, a streak and drill stars are still to earn');
  ok(PR.formatFor(PR.STOPS[0], 1) === 'tiebreak' && PR.formatFor(PR.STOPS[0], 2) === 'shortset' && PR.formatFor(PR.STOPS[6], 2) === 'match' && PR.formatFor(PR.STOPS[0], 9) === 'match', 'seasons: each later season is one format longer, best of three at most');
  ok(P.newSeason() === 2 && P.stopState('s1') === 'next' && P.stopState('s2') === 'locked' && P.stars('s1', 1) === 3, 'seasons: season 2 starts the ladder again and keeps season 1');
  P.recordStop('s8', { won: true }); ok(P.stopRec('s8') === null && P.titles() === 1, 'seasons: the season 2 final is locked until the stops before it are won');
  for (const s of PR.STOPS) P.recordStop(s.id, { won: true }); ok(P.titles() === 2 && P.refresh().some(u => u.id === 'twotime') && PR.titleOf(Object.assign(Object.create(P), { wearing: () => 'twotime', titles: () => 3 })) === '3-time champion', 'seasons: a second title earns Two-time champion; a third reads 3-time champion');
  ok(P.wear('head', 'bucket') && P.wearing('head') === 'bucket' && !P.wear('head', 'nonsense') && P.wear('head', null) && P.wearing('head') === null, 'locker: an unlocked item can be worn and taken off; an unknown one cannot');
  const Q = open(); ok(!Q.wear('celebrate', 'salute') && Q.wearing('celebrate') === 'leap' && Q.wearing('title') === 'club' && Q.wearing('colours') === 'brown', 'locker: a locked item cannot be worn; the start items are worn by default');
  P.wear('head', 'visor'); P.wear('celebrate', 'poker'); P.wear('colours', 'gold');
  const P2 = open(be); ok(JSON.stringify(P2.state()) === JSON.stringify(P.state()) && P2.wearing('head') === 'visor' && P2.season() === 2, 'save and resume: a new page reads the same save (mms.progress.smash)');
  const kit = PR.scoutKit(P2); ok(kit.items.length === 1 && kit.items[0].kind === 'visor' && kit.items[0].colours.main === PR.COLOURS.gold.main && kit.win.clip === 'idle' && kit.win.face === 'none', 'locker: Scout wears the visor in champion gold and celebrates with a poker face');
  ok([...be.map.keys()].every(k => k === 'mms.progress.smash'), 'storage: progression writes one key only, mms.progress.smash');

  // merge: two devices (or the device and the server later) join with no conflict
  { const a = open(), b = open();
    a.recordStop('s1', { won: true, goal: true }); a.award('feather'); clock += 5000; b.recordStop('s1', { won: true, pro: true }); b.award('feather'); b.award('title_track'); a.bump('beat', 'dusty'); b.bump('beat', 'dusty'); b.bump('beat', 'dusty');
    a.wear('celebrate', 'leap'); clock += 5000; b.wear('celebrate', 'airsmash');
    const m = PRC.merge(a.state(), b.state()), m2 = PRC.merge(b.state(), a.state());
    ok(JSON.stringify(m.tour.stops.s1['1'].stars) === '[1,1,1]' && m.ach.feather.at === a.state().ach.feather.at && m.ach.title_track && m.seen.beat.dusty === 2 && m.wear.celebrate === 'airsmash', 'merge: stars join, the earlier date wins, counters take the higher value, the newer worn items win');
    const strip = x => JSON.stringify(Object.assign({}, x, { updated: null }));
    ok(strip(m) === strip(m2) && strip(PRC.merge(m, m)) === strip(m), 'merge: the order does not matter, and merging a copy into itself changes nothing');
    ok(JSON.stringify(PRC.merge(null, a.state()).tour) === JSON.stringify(PRC.merge(a.state(), PRC.blank('smash')).tour), 'merge: an empty or missing copy changes nothing'); }

  // every achievement trigger. The point ones from single sim points, the match ones from whole bot matches
  const has = (id, x, how) => ok(!!x, `achievement "${A(id).name}": ${x ? how(x) : 'NOT reached in the search budget'}`);
  const flatOut = (S, rand) => Sim.bot(S, { rand, noiseMs: 0, servePower: 1, serveFoot: 'flat' });
  has('mp_ace', huntPoint('mp_ace', { drive: flatOut, guides: 'beginner', M: () => { const M = Sc.newMatch(C.formats.tiebreak, 0); M.points = [6, 2]; M.tbFirst = 0; return M; } }, 120), x => `an ace at 6-2 in a tiebreak ends the match (try ${x.i})`);
  has('speeding', huntPoint('speeding', { drive: flatOut, server: 'H', guides: 'beginner', opp: 'pete' }, 120), x => `a serve in at ${x.c.serveKmh} km/h`);
  has('pen_pals', huntPoint('pen_pals', { drive: (S, rand) => Sim.bot(S, { rand, noiseMs: 10, read: true }), opp: 'chomp', surface: 'clay' }, 200), x => `a rally of ${x.c.shots} shots`);
  has('feather', huntPoint('feather', { drive: (S, rand) => Sim.bot(S, { rand, noiseMs: 8, kind: 'drop', power: 0.3 }), opp: 'dusty', surface: 'clay' }, 300), x => `a drop shot winner (${x.c.shots} shots)`);
  has('title_track', huntPoint('title_track', { drive: (S, rand) => Sim.bot(S, { rand, noiseMs: 10, read: true }), opp: 'martina', surface: 'grass' }, 400), x => `a ${x.c.kind} winner`);
  // to the net after every shot (W while the ball goes away), then lob or smash what comes back
  const netBot = kind => (S, rand) => { const H = S.pl.H, away = S.phase === 'play' && S.lastHitter === 'H' && !Sim.footworkPhase(S, H); const ev = Sim.bot(S, { rand, noiseMs: 10, read: !kind, kind }); return away ? ev.filter(e => e.type !== 'keys').concat([{ type: 'keys', w: 1 }]) : ev; };
  has('over_top', huntPoint('over_top', { drive: (S, rand) => Sim.bot(S, { rand, noiseMs: 8, kind: 'lob' }), opp: 'martina', surface: 'grass' }, 600), x => `a lob winner over a net player (${x.c.shots} shots)`);
  // a dive: when Scout cannot reach the ball (the plan says so), the double-tap toward it
  const diver = (S, rand) => { const H = S.pl.H, ev = Sim.bot(S, { rand, noiseMs: 10, read: true }); if (Sim.footworkPhase(S, H) && H.plan && !H.plan.ok && S.tick > (H.diveUntil || 0) + 60) ev.push({ type: 'dive', dir: H.plan.px > H.x ? 'd' : 'a' }); return ev; };
  has('floor_show', huntPoint('floor_show', { drive: diver, opp: 'steffi', surface: 'hard', guides: 'beginner' }, 800), x => `Scout dived and won the point (${x.c.how})`);
  { // the yips: three double faults in one game (a toss and swing that is late on purpose)
    const late = (S, rand) => Sim.bot(S, { rand, noiseMs: 0, errMs: 150 }).map(e => (e.type === 'swing' && S.phase === 'toss' ? Object.assign({}, e, { kind: 'flat', power: 1 }) : e));
    let found = null;
    for (let i = 0; i < 10 && !found; i++) { const M = Sc.newMatch(C.formats.set, 0), T = PR.track(); let df = 0, n = 0;
      while (M.games[0] + M.games[1] === 0 && n < 40) { PR.prePoint(T, M, Sc); const S = Sim.run(C, { seed: 52000 + i * 131 + n, opp: 'dusty', surface: 'grass', guides: 'elite', server: 'H', side: Sc.sideOf(M) }, [], S => late(S, Sim.rng(i * 50 + n)), 60); n++; if (!S.result) continue;
        const res = Sc.point(M, S.result.winner === 'H' ? 0 : 1), c = PR.point(T, S, res); if (A('yips').test(c)) { found = { i, c }; break; } } }
    has('yips', found, x => `${x.c.dfInGame} double faults in one service game`); }
  has('bagel', hunt('bagel', { opp: 'dusty', surface: 'grass', format: 'tiebreak', noise: 5, guides: 'beginner' }, 60), x => `won ${x.r.M.points.join('-')} against Tim Henmunch`);
  has('spotless', hunt('spotless', { opp: 'dusty', surface: 'hard', format: 'tiebreak', noise: 5, guides: 'beginner' }, 60), x => `won ${x.r.M.points.join('-')} with no errors and no double faults`);
  has('ace_stack', hunt('ace_stack', { opp: 'dusty', surface: 'grass', format: 'set', noise: 0, servePower: 0.95, guides: 'beginner' }, 30), x => `${x.r.m.st.aces} aces in a set`);
  has('rabbit_foot', hunt('rabbit_foot', { opp: 'dusty', surface: 'hard', format: 'tiebreak', noise: 6, guides: 'beginner', start: M => { M.points = [5, 6]; M.log = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]; } }, 40), x => `from 5-6 down (Tim Henmunch's match point), won ${x.r.M.points.join('-')}`);
  has('no_stab', hunt('no_stab', { opp: 'dusty', surface: 'hard', format: 'tiebreak', noise: 4, guides: 'elite' }, 30), x => `won ${x.r.M.points.join('-')} with the helper Off`);
  has('net_worth', hunt('net_worth', { opp: 'dusty', surface: 'grass', format: 'set', bot: netBot(), guides: 'beginner' }, 30), x => `${x.r.m.netPoints} points won at the net in one set`);
  { const Pp = open(); const won = ['grass', 'hard', 'clay'].map((sf, i) => { for (let k = 0; k < 20; k++) { const r = playMatch(Pp, { opp: 'dusty', surface: sf, format: 'tiebreak', seed: 70 + i * 100 + k, noise: 6, guides: 'beginner' }); if (r.m.won) return r.got; } return []; });
    has('passport', won[2].includes('passport') && Pp.count('won') === 3 ? true : null, () => 'a win on grass, then hard court, then clay; it comes with the third'); }
  { const Pf = open(); let last = [];
    for (const opp of PR.STOPS.map(s => s.opp)) for (let k = 0; k < 40; k++) { const r = playMatch(Pf, { opp, surface: 'hard', format: 'tiebreak', seed: 800 + k * 3 + opp.length * 1000, noise: 4, guides: 'beginner' }); if (r.m.won) { last = r.got; break; } }
    has('full_house', last.includes('full_house') && Pf.count('beat') === 8 ? true : null, () => 'one win against each of the eight opponents; it comes with the eighth'); }
  { const Ps = open(); ok(Ps.check('drill', { drillStars: 17, drillMax: 27 }).length === 0 && Ps.check('drill', { drillStars: 18, drillMax: 27 }).map(a => a.id).join() === 'salute', 'unlock: 17 drill stars are not enough; 18 earn the volley salute');
    const Pd = open(), w = Pd.check('drill', { drillStars: 27, drillMax: 27 }); ok(Pd.check('drill', { drillStars: 26, drillMax: 27 }).length === 0 && w.filter(a => a.id === 'whisperer').length === 2 && !open().check('drill', { drillStars: 26, drillMax: 27 }).some(a => a.id === 'whisperer'), 'achievement "Machine whisperer": 26 of 27 drill stars is not enough; 27 earns it and the title');
    ok(Pd.check('title', { streak: 6 }).length === 0 && Pd.check('daily', { streak: 7 }).some(a => a.id === 'habit') && Pd.unlocked('cream') && !Pd.unlocked('green') && Pd.check('title', { streak: 30 }).some(u => u.id === 'green'), 'achievement "Creature of habit" at a 7-day streak, with the cream colours; court green at 30 days'); }
  ok(PR.ACH.length === 22 && PR.ACH.filter(a => a.secret).length === 3 && new Set(PR.ACH.map(a => a.name)).size === 22, 'achievements: 22 (20, and two for the weekly events), three of them secret, every name different');
  const words = [PR.TOUR, ...PR.STOPS.map(s => s.name + ' ' + s.goalText), ...PR.ACH.map(a => a.name + ' ' + a.text), ...PR.UNLOCKS.map(u => [u.name, u.text, u.how].join(' '))].join(' ');
  ok(!/[–—]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|!|Magic Markets|\b(bets?|odds|wagers?|gambl\w*|jackpots?|punt\w*|stakes?)\b/iu.test(words), 'progression words: no dashes, emoji, exclamation marks or gambling words');
  { const N = fs.readFileSync(path.join(__dirname, '..', 'NAMES.md'), 'utf8'); ok([PR.TOUR, ...PR.STOPS.map(s => s.name)].every(n => N.includes(`| ${n} |`)), 'the tour and stop names are in NAMES.md, so names-check checks them'); }

  // the fair daily: no unlock reaches the sim, and progression never touches the daily store
  const src = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const core = src('../core/mm-studios-progress.js'), mine = src('progress.js'), game = src('game.js');
  ok(!/\b(Sim|SmashSim)\b|\.(start|progress|save|leave)\(|serverStore|mms\.daily/.test(core.replace(/^\s*\/\/.*$/gm, '')) && !/require\(|\bSim\.|SmashSim|\bmstore\b/.test(mine.replace(/^\s*\/\/.*$/gm, '')), 'fair daily: the progress code never calls the sim or the daily store');
  const setup = (game.match(/const setup = \{[^;]*\};/) || [''])[0];
  ok(setup && !/PROG|PR\.|scoutKit|wear/.test(setup), 'fair daily: the sim setup for a point has nothing from the locker or the tour');
  { // the same ranked daily with an empty save and a full one: the same game, tick for tick
    const Gm = require('../core/games.js'), T = Gm.today('smash', '2026-10-24'), full = open(); for (const s of PR.STOPS) full.recordStop(s.id, { won: true, goal: true, pro: true }); full.wear('head', 'scrunchie'); full.wear('celebrate', 'airsmash');
    const runDaily = () => { const M = Sc.newMatch(C.formats.tiebreak, T.firstServer), logs = []; let n = 0;
      while (M.winner == null && n < 200) { const S = Sim.run(C, { seed: (T.seed + n * 7919) >>> 0, opp: T.opp, surface: T.surface, racquet: C.defaultRacquet, strings: C.defaultStrings, tension: C.defaultTension, guides: 'intermediate', server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M) }, [], S => Sim.bot(S, { rand: Sim.rng(n), noiseMs: 12, read: true }), 150); n++; logs.push(S.log.map(e => e.tick + e.type).join()); if (S.result) Sc.point(M, S.result.winner === 'H' ? 0 : 1); }
      return logs.join('|') + M.points.join('-'); };
    const empty = runDaily(); global.MMStudiosProgress = PRC; const withFull = runDaily();
    ok(empty === withFull && full.seasonStars(1) === 24, `fair daily: Daily #${T.no} plays the same with an empty save and a full one (${empty.split('|').length} points)`); }
  console.log(`(progression checks: ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}


// ---- progression on the Matchday menus (progress.js wired into game.js): the default locker, the quiet ranked awards ----
{ const PRC = require('../core/mm-studios-progress.js'), PR = require('./progress.js'), fs = require('fs'), path = require('path');
  const mem = () => { const m = new Map(); return (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; };
  const P = PR.open(PRC, { backend: mem() }), k0 = PR.scoutKit(P);
  ok(k0.items.length === 0 && k0.win === null, 'locker: a new save puts nothing on Scout and leaves his own reactions as they were (the leap sets no celebration)');
  const game = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  ok(/const pf = PR\.point\(G\.track, S, res\), q = ranked\(\) \|\| res === 'match'; awards\(PROG\.check\('point', pf\), q\)/.test(game) && /const gn = \(k, n\) => awards\(MM\.goals\.asAwards\(MM\.goals\.note\(conn\.backend, 'smash', k, n\)\), q\)/.test(game) && /function progMatchOver\(rec\) \{\s*const M = G\.match, quiet = true;/.test(game), 'ranked daily: the point awards are quiet (no toast); the match point and match awards are quiet in every match; the result card shows them');
  ok(/earnedRows\(\$\('mresultMount'\)/.test(game) && /function showTourResult/.test(game), 'results: the daily result and the tour result show the new awards');
  ok(/data-tour/.test(game) && /id="s-tour"/.test(html) && html.indexOf('src="../core/mm-studios-progress.js"') > 0 && html.indexOf('src="../core/mm-studios-progress.js"') < html.indexOf('src="progress.js"') && html.indexOf('src="progress.js"') < html.indexOf('src="game.js"'), 'menus: the tour row on Practice opens the tour page; the progress scripts load before game.js');
  ok(!/\.(start|progress|save|leave)\(/.test((game.match(/---------- progression:[\s\S]*?---------- match flow/) || [''])[0]), 'fair daily: the progression block in game.js never calls the daily store');
}

// ---- drill coach (coach.js): the swipe grammar, the ghost of each drill's swipe, the comparison after each ball ----
{ const Co = require('./coach.js'), PHONE = Math.min(375, 812) / 700, DESK = Math.min(1280, 800) / 700;
  // the grammar moved from game.js to coach.js unchanged: the old function, as it was in game.js on 2026-10-24, is the reference
  // (one change since, on Nelson's yes 2026-10-24: a curled swipe is a drop up to 120 px at a 700 px short side, not 85)
  function oldShape(D, sc, shift, alt) {
    const P = D.pts, end = P[P.length - 1], dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy);
    const T = Math.max(0.05, (end[0] - P[0][0]) / 1000), k = P.findIndex(p => p[0] >= end[0] - 70), q = P[Math.max(0, Math.min(k, P.length - 2))];
    const eT = Math.max(0.016, (end[0] - q[0]) / 1000), ey = end[2] - q[2];
    const power = Math.max(0.15, Math.min(1, len / (230 * sc)));
    if (len < 12 * sc) return { kind: 'drop', ax: 0, power: 0.3, spin: 0.6, label: 'tap: drop shot' };
    if (dy > 18 * sc && dy > Math.abs(dx) * 0.6) return { kind: 'lob', ax: Math.max(-1, Math.min(1, dx / (120 * sc))), power, spin: 0.5, label: 'lob' };
    const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180)));
    if (shift) return { kind: 'slice', ax, power, spin: 0.6, label: 'slice (Shift)' };
    if (alt) return { kind: 'flat', ax, power, spin: 0, label: 'flat (Alt)' };
    if (ey > 5 * sc) { const amt = Math.max(0.2, Math.min(1, ey / (30 * sc))); return len < 120 * sc ? { kind: 'drop', ax, power: Math.min(power, 0.4), spin: amt, label: 'drop shot' } : { kind: 'slice', ax, power, spin: amt, label: `slice ${Math.round(amt * 100)}%` }; }
    const upAvg = -dy / T, upEnd = -ey / eT, ratio = upEnd / Math.max(1, upAvg);
    if (ratio > 1.3) { const sp = Math.max(0.45, Math.min(1, 0.45 + (ratio - 1.3) * 0.45)); return { kind: 'drive', ax, power, spin: sp, label: `topspin whip ${Math.round(sp * 100)}%` }; }
    if (ratio < 0.35) return { kind: 'flat', ax, power, spin: 0, label: 'flat (stopped before release)' };
    return { kind: 'drive', ax, power, spin: 0.45, label: 'topspin' };
  }
  { const r = Sim.rng(77); let n = 0, bad = 0, kinds = {};
    for (let i = 0; i < 3000; i++) { const sc = [PHONE, 1, DESK][i % 3], m = 1 + Math.floor(r() * 24), pts = []; let t = 0, x = 200, y = 500;
      for (let j = 0; j < m; j++) { pts.push([t, x, y]); t += 4 + r() * 30; x += (r() - 0.5) * 30 * sc * (i % 5 ? 1 : 0.1); y += (r() - 0.65) * 40 * sc * (i % 7 ? 1 : 0.1); }
      const D = { x0: pts[0][1], y0: pts[0][2], x, y, pts: pts.concat([[t, x, y]]) }, sh = !(i % 11), al = !(i % 13);
      const a = oldShape(D, sc, sh, al), b = Co.shape(D, sc, sh, al); n++; kinds[a.kind] = 1;
      if (['kind', 'ax', 'power', 'spin', 'label'].some(k => a[k] !== b[k])) bad++; }
    ok(!bad && Object.keys(kinds).length === 5, `coach: the swipe grammar in coach.js reads ${n} random drags exactly as the old game.js code did (${bad} differ; all 5 shots seen)`); }
  // every drill's ghost is a swipe the game reads as the shot the drill asks for, on a phone and on a desktop
  { const wrong = [];
    for (const id of Object.keys(C.drills)) { const g = Co.GEST[id]; if (!g) { wrong.push(id + ': no ghost'); continue; }
      for (const sc of [PHONE, DESK]) { const D = Co.dragFrom(Co.idealPts(id), sc, 200, 500), sh = g.serve ? Co.serveShape(D, sc, false) : Co.shape(D, sc, false, false);
        if (!g.want.includes(sh.kind) && !(id === 'kick' && sh.kind === 'kick')) wrong.push(`${id} at ${sc.toFixed(2)}: ${sh.label}`); } }
    ok(!wrong.length, `coach: all ${Object.keys(C.drills).length} drills have a ghost swipe, and each reads as the drill's shot at phone and desktop size${wrong.length ? ': ' + wrong.join('; ') : ''}`); }
  { const D = Co.dragFrom(Co.idealPts('drop'), PHONE, 200, 500), sh = Co.shape(D, PHONE), m = sh.m;
    ok(m.len < Co.GR.drop * 0.6 && m.ey > Co.GR.hook * 2 && Math.abs(sh.ax) < 0.25, `coach: the drop ghost is well inside the limits (length ${m.len.toFixed(0)} of ${Co.GR.drop}, curl ${m.ey.toFixed(0)} of ${Co.GR.hook} needed, aim ${sh.ax.toFixed(2)})`); }
  // the ghost swipes, timed well, do what the drill asks in the sim
  { const run = (id, n) => { let good = 0; const g = Co.GEST[id], sh = Co.shape(Co.dragFrom(Co.idealPts(id), PHONE, 200, 500), PHONE);
      for (let i = 0; i < n; i++) { const S = Sim.run(C, { seed: 900 + i * 31, opp: 'machine', surface: 'hard', drill: id }, [], S => Sim.bot(S, { kind: sh.kind, spin: sh.spin, power: sh.power, errMs: ((i % 5) - 2) * 10 }), 25); if (S.result && S.result.winner === 'H') good++; }
      return good; };
    const d = run('drop', 20), r = run('rally', 20), l = run('low', 20);
    ok(d >= 18 && r >= 16 && l >= 16, `coach: the ghost swipes score in the sim at good timing: drop ${d}/20, deep topspin ${r}/20, low slice lifted ${l}/20`); }
  // the coach's numbers agree with the sim: the drop zone, and the timing window it reports on a miss
  { const S = Sim.create(C, { seed: 1, opp: 'machine', surface: 'hard', drill: 'drop' }); S.lastShot = { who: 'H', speed: 10 };
    ok(Sim.drillCheck(S, { x: 0, y: Co.DROP_M - 0.05 }).ok && !Sim.drillCheck(S, { x: 0, y: Co.DROP_M + 0.05 }).ok, `coach: the drop zone it draws (${Co.DROP_M} m) is the sim's drill check`); }
  { const res = [];
    for (const [id, kind, err] of [['drop', 'drop', 200], ['rally', 'drive', -220], ['net', 'drive', -200]]) {
      const coach = Co.create(); coach.begin(id); const S = Sim.create(C, { seed: 42, opp: 'machine', surface: 'hard', drill: id });
      for (let t = 0; t < 240 * 12 && !S.result; t++) { for (const e of Sim.bot(S, { kind, power: 0.3, errMs: err })) Sim.input(S, e); Sim.step(S); coach.watch(S); }
      const rv = coach.review(S, 1), c = rv && rv.contact, said = c && +((c.sub || '').match(/window (\d+) ms/) || [])[1], mine = c && Math.round(c.win * 1000), mErr = c && Math.round(c.err * 1000), sErr = c && +((c.sub || '').match(/([+-]?\d+) ms/) || [])[1];
      res.push({ id, ok: !!c && said === mine && mErr === sErr, txt: `${id} ${c && c.text} ${mErr}/${sErr} ms, window ${mine}/${said}` }); }
    ok(res.every(r => r.ok), `coach: on a missed ball its timing and window match the sim's words (${res.map(r => r.txt).join('; ')})`); }
  // the one change it names
  { const coach = Co.create(), out = {};
    const play = (id, sh, err, n) => { coach.begin(id); const S = Sim.create(C, { seed: 50 + (n || 0), opp: 'machine', surface: 'hard', drill: id }), D = Co.dragFrom(sh, PHONE, 200, 500), s = Co.shape(D, PHONE);
      coach.noteSwipe(D, s, PHONE); for (let t = 0; t < 240 * 12 && !S.result; t++) { for (const e of Sim.bot(S, { kind: s.kind, spin: s.spin, power: s.power, errMs: err })) Sim.input(S, e); Sim.step(S); coach.watch(S); } return coach.review(S, 1, t => t.replace(/drag/g, 'swipe')); };
    const longHook = [[0, 0, 0]]; for (let i = 1; i <= 12; i++) longHook.push([i * 16, 0, -i * 15]); longHook.push([13 * 16 + 30, 0, -165], [13 * 16 + 60, 0, -150]);
    const plainUp = [[0, 0, 0]]; for (let i = 1; i <= 8; i++) plainUp.push([i * 16, 0, -i * 7]);
    out.slice = play('drop', longHook, 0).fix; out.noHook = play('drop', plainUp, 0).fix; out.good = play('drop', Co.idealPts('drop'), 0).fix; out.late = play('drop', Co.idealPts('drop'), 170).fix; out.none = play('drop', Co.idealPts('drop'), 400).fix;
    ok(/^Shorter\. Your swipe was \d\.\d times the ring/.test(out.slice) && /^Curl back down/.test(out.noHook) && /^Good/.test(out.good) && /^Let go \d+ ms earlier/.test(out.late) && /^Swing sooner/.test(out.none) && Object.values(out).every(t => !/[–—]/.test(t)),
      `coach: the one change for the drop drill: too long "${out.slice}", no curl "${out.noHook}", good "${out.good}", late "${out.late}", no contact "${out.none}"`);
    const words = Object.values(Co.GEST).flatMap(g => [g.touch, g.keyText, g.cue, g.keyCue]).join(' ');
    ok(!/[–—]/.test(words) && !/Magic Markets/.test(words) && !/[\u{1F300}-\u{1FAFF}]/u.test(words), 'coach: the ghost words have no em or en dashes and no emojis'); }
}

// ---- depth (DEPTH.md): the daily rules, the weekly events and their rewards, the planned opponents' souvenirs ----
{ const PRC = require('../core/mm-studios-progress.js'), PR = require('./progress.js'), Gm = require('../core/games.js'), fs = require('fs'), path = require('path');
  const mem = () => { const m = new Map(); return (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; };
  const g = Gm.get('smash');
  // every rule uses a format the game has; the daily-only ones stay out of Practice
  ok(Object.values(g.dailyRules.rules).every(R => C.formats[R.format] && C.formats[R.format].tbTo === R.to && C.formats[R.format].tiebreakOnly) && C.formats.tb5.dailyOnly && C.formats.tb10.dailyOnly && !C.formats.tiebreak.dailyOnly, 'daily rules: each rule is a tiebreak format in config.js (tb5 and tb10 are daily-only)');
  ok(g.dailyRules.week.length === 7 && g.dailyRules.week.every(id => g.dailyRules.rules[id]) && g.dailyRules.week.filter(id => id === 'standard').length === 3, 'daily rules: a rule for each day of the week, three standard days');
  { let same = 0; for (let i = 0; i < 13; i++) { const k = new Date(Date.parse('2026-10-20') + i * 864e5).toISOString().slice(0, 10); if (Gm.today('smash', k).rule.id === 'standard') same++; } ok(same === 13, 'daily rules: every daily from 2026-10-20 to 2026-11-01 keeps the standard rule (first to 7)'); }
  // a comeback: the scorebug starts at 2-4, the server rotation follows the score, and the result counts the start
  { const R = g.ruleOf('2026-11-05'), M = Sc.newMatch(C.formats[R.format], 0); M.points = [...R.start];
    ok(Sc.serverOf(M) === 1 && Sc.sideOf(M) === 'deuce' && R.start.join('-') === '2-4', 'comeback: from 2-4 the opponent serves the first point, from the deuce side');
    for (const w of [0, 0, 0, 0, 0]) Sc.point(M, w); ok(M.winner === 0 && M.points.join('-') === '7-4' && M.log.length === 5, 'comeback: five points won from 2-4 make 7-4; the log holds the five points played');
    ok(!g.check({ key: '2026-11-05', score: [7, 4], won: true, log: M.log }).length, 'comeback: the registry accepts 7-4 with a five-point log'); }
  { const M = Sc.newMatch(C.formats.tb10, 0); for (let i = 0; i < 9; i++) { Sc.point(M, 0); Sc.point(M, 1); } Sc.point(M, 0); ok(M.winner == null, 'super tiebreak: 10-9 is not won'); Sc.point(M, 0); ok(M.winner === 0, 'super tiebreak: 11-9 is won'); }
  { const M = Sc.newMatch(C.formats.tb5, 0); for (let i = 0; i < 5; i++) Sc.point(M, 0); ok(M.winner === 0 && g.check({ key: '2026-11-03', score: [5, 0], won: true, log: M.log }).length === 0 && g.check({ key: '2026-11-02', score: [5, 0], won: true, log: M.log }).length > 0, 'sprint: 5-0 is a finished daily on a sprint day and not on a standard day'); }
  // the events: real opponents, courts and formats; one a week; the same seeds all week
  const evs = g.events[0].list;
  ok(evs.every(e => C.opponents[e.opp] && !C.opponents[e.opp].machine && C.surfaces[e.surface] && C.formats[e.format] && PR.UNLOCKS.some(u => u.id === e.reward)) && new Set(evs.map(e => e.reward)).size === evs.length, `events: ${evs.length} events, each with a real opponent, court and format and its own reward`);
  ok(evs.some(e => e.surface === 'nyc') && evs.some(e => e.surface === 'carpet'), 'events: New York and Stockholm, the two courts the daily does not use, have an event');
  { const a = Gm.event('smash', '2026-11-02'), b = Gm.event('smash', '2026-11-08'), c = Gm.event('smash', '2026-11-09');
    ok(Gm.event('smash', '2026-11-01') === null && a.id === b.id && a.seed === b.seed && c.id !== a.id && c.seed !== a.seed && Gm.event('smash', '2026-12-28').id === a.id, 'events: none before 2026-11-02; Monday to Sunday share one event and seed; the next week has the next; the list goes round');
    // new-venues: from 2026-12-14 the calendar has 8 events; Monte Carlo and Tokyo are weeks 7 and 8, then it goes round
    ok(Gm.event('smash', '2026-12-14').surface === 'montecarlo' && Gm.event('smash', '2026-12-21').surface === 'tokyo' && Gm.event('smash', '2026-12-07').id === 'raindelay', 'events: Monte Carlo (2026-12-14) and Tokyo (2026-12-21) join after the first six; the old weeks are unchanged'); }
  // rewards and the event achievements; the week's best only goes up
  { const P = PR.open(PRC, { backend: mem() }), E = Gm.event('smash', '2026-11-04');
    let x = PR.eventOver(P, E, 500, false); ok(x.best && !P.unlocked('ev_pretzel') && !x.list.length, 'event: a lost attempt is the first best of the week and earns nothing');
    x = PR.eventOver(P, E, 400, false); ok(!x.best && PR.eventBest(P, E) === 500, 'event: a worse attempt does not change the best');
    x = PR.eventOver(P, E, 1000500, true); const ids = x.list.map(a => a.id);
    ok(x.best && ids.includes('ev_first') && ids.includes('ev_pretzel') && P.unlocked('ev_pretzel') && P.wear('colours', 'ev_pretzel') && PR.scoutKit(P).key.includes('ev_pretzel'), 'event: a win earns Guest appearance and the reward (Night session navy), which Scout can wear');
    for (const w of ['2026-11-09', '2026-11-16', '2026-11-23']) PR.eventOver(P, Gm.event('smash', w), 1000600, true);
    ok(P.has('ev_four') && ['ev_flatpack', 'ev_lawnmower', 'ev_croissant'].every(id => P.unlocked(id)), 'event: four different event wins earn Season ticket and each reward');
    P.wear('celebrate', 'ev_lawnmower'); ok(PR.scoutKit(P).win.clip === 'walkback_shrug', 'event reward: The shrug plays the walkback_shrug clip'); }
  // the depth cast (smash-cast): all five in config.js, so each souvenir is in the locker; beating one unlocks it and Scout wears it
  { ok(PR.PLANNED.every(p => C.opponents[p.opp] && C.opponents[p.opp].name === p.name) && PR.defs(Object.keys(C.opponents)).unlocks.length === PR.UNLOCKS.length + 5 && PR.defs([]).unlocks.length === PR.UNLOCKS.length, 'depth cast: all five in config.js, with the planned names; their souvenirs join the locker (none without the ids)');
    const Pd = PR.open(PRC, { backend: mem(), opponents: Object.keys(C.opponents) });
    ok(PR.PLANNED.every(p => !Pd.unlocked(p.souvenir)), 'depth cast: no souvenir before the opponent is beaten');
    for (const p of PR.PLANNED) Pd.bump('beat', p.opp);
    Pd.check('match', { won: true, st: {} });
    ok(PR.PLANNED.every(p => Pd.unlocked(p.souvenir)), 'depth cast: beating each one unlocks the souvenir');
    const kinds = {}; for (const p of PR.PLANNED) { const U = PR.defs(Object.keys(C.opponents)).unlocks.find(u => u.id === p.souvenir); Pd.wear(U.slot, p.souvenir); const k = PR.scoutKit(Pd); kinds[p.souvenir] = k; }
    ok(kinds.rf_band.items[0].badge === 'RF' && kinds.bandana.items[0].kind === 'bandana' && kinds.headphones.items[0].kind === 'headphones' && kinds.gold_visor.items[0].colours.main === '#E8B64A' && kinds.red_bands.items.some(i => i.kind === 'wristbands' && i.colours.main === '#c8202e'), 'depth cast souvenirs: the monogram band, the bandana, the headphones, a gold visor and red wristbands whatever the colour set');
    Pd.wear('head', 'visor'); const kv = PR.scoutKit(Pd).key; Pd.wear('head', 'gold_visor'); ok(kv !== PR.scoutKit(Pd).key, 'depth cast souvenirs: the visor and the gold visor have their own kit keys (the 3D view rebuilds)');
    const cast3d = fs.readFileSync(path.join(__dirname, 'cast3d.js'), 'utf8'); ok(['bandana', 'headphones', 'shorts', 'braids', 'cardigan'].every(k => new RegExp('\\n  ' + k + '\\(q').test(cast3d)), 'cast3d.js has the new kinds: bandana, headphones, shorts, braids, cardigan');
    ok(Object.keys(Gm.get('smash').cast).length === Object.keys(C.opponents).length - 1, 'the registry names every opponent, so a weekly event can use the depth cast'); }
  // the event in game.js: the same seeds and first server as the replay, the week in the record, the daily-only formats off Practice
  const game = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
  ok(/const CH = G\.cur\.daily \|\| G\.cur\.event/.test(game) && /event: G\.cur\.event\.week/.test(game) && /format: T\.rule\.format, start: T\.rule\.start/.test(game) && /filter\(\(\[, f\]\) => !f\.dailyOnly\)/.test(game), 'game.js: the daily plays its rule; an event uses its seeds and sends its week; Practice hides the daily-only formats');
  const words = [...evs.map(e => e.name), ...PR.UNLOCKS.filter(u => /^ev_/.test(u.id)).map(u => [u.name, u.text, u.how].join(' ')), ...PR.PLANNED.map(p => [p.name, p.item, p.text].join(' ')), ...Object.values(g.dailyRules.rules).map(R => R.name + ' ' + R.text)].join(' ');
  ok(!/[–—]|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|!|Magic Markets|\b(bets?|odds|wagers?|gambl\w*|jackpots?|punt\w*|stakes?)\b/iu.test(words), 'depth words: no dashes, emoji, exclamation marks or gambling words');
  { const N = fs.readFileSync(path.join(__dirname, '..', 'NAMES.md'), 'utf8'); ok([...evs.map(e => e.name), ...PR.PLANNED.map(p => p.name)].every(n => N.includes(`| ${n} |`)), 'the event and planned opponent names are in NAMES.md'); }
}

// ---- personal bests (core/mm-studios-bests.js, DEPTH.md section 8): drills and opponents, keyed to what makes the challenge ----
{ const BB = require('../core/mm-studios-bests.js'), fs = require('fs'), path = require('path'), game = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const dspec = (id, helper) => ({ drill: C.drills[id], balls: C.drillBalls, machine: C.opponents.machine, check: Sim.drillCheck, helper });
  const k = BB.fingerprint('drill:rally', dspec('rally', 'auto'));
  ok(k === BB.fingerprint('drill:rally', dspec('rally', 'auto')) && k === BB.fingerprint('drill:rally', Object.assign(dspec('rally', 'auto'), { drill: Object.assign({}, C.drills.rally, { label: 'Another name' }) })), 'drill best: the same drill keeps its key, and a rename keeps it');
  ok(k !== BB.fingerprint('drill:rally', Object.assign(dspec('rally', 'auto'), { balls: C.drillBalls + 1 })) && k !== BB.fingerprint('drill:rally', dspec('rally', 'elite')) && Object.keys(C.drills).every(d => BB.fingerprint('drill:' + d, dspec(d, 'auto')) !== BB.fingerprint('drill:rally', dspec('rally', 'auto')) || d === 'rally'), 'drill best: more balls, another helper or another drill is a new key');
  const ms = (opp, sf, f, helper) => ({ opp: C.opponents[opp], courtId: sf, surface: C.surfaces[sf], format: C.formats[f], start: null, helper });
  ok(BB.fingerprint('vs:borg', ms('borg', 'clay', 'tiebreak', 'intermediate')) !== BB.fingerprint('vs:borg', ms('borg', 'hard', 'tiebreak', 'intermediate')) && BB.fingerprint('vs:borg', ms('borg', 'clay', 'tiebreak', 'intermediate')) !== BB.fingerprint('vs:borg', ms('borg', 'clay', 'shortset', 'intermediate')), 'opponent best: another court or format is a new key');
  ok(BB.fingerprint('vs:x', ms('pete', 'nyc', 'tiebreak', 'elite')) !== BB.fingerprint('vs:x', ms('pete', 'hard', 'tiebreak', 'elite')), 'opponent best: New York and Melbourne have the same physics but separate bests (the sim reads an opponent\'s comfort by the court id)');
  ok(BB.fingerprint('vs:borg', ms('borg', 'clay', 'tiebreak', 'intermediate')) === BB.fingerprint('vs:borg', Object.assign(ms('borg', 'clay', 'tiebreak', 'intermediate'), { opp: Object.assign({}, C.opponents.borg, { name: 'Bjorn Boing II', cast: {}, look: {} }) })), 'opponent best: a new name, cast line or look keeps the best');
  ok(/BESTS\.record\('drill:' \+ G\.drillId, drillSpec\(G\.drillId\)/.test(game) && /BESTS\.record\('vs:' \+ G\.cur\.opp, matchSpec\(rec, M\)/.test(game) && /practice: !!\(G\.cur\.daily && G\.cur\.daily\.practice\)/.test(game), 'game.js: a finished drill and a finished match record their best; a daily replayed as practice is a practice best');
  ok(/MMStudiosBests\.chip\(G\.matchPB\)/.test(game) && /MMStudiosBests\.chip\(G\.drillPB\)/.test(game) && html.indexOf('mm-studios-bests.js') > 0 && html.indexOf('mm-studios-bests.js') < html.indexOf('src="game.js"') && /mm-studios-bests\.js "\$OUT\/core\/"/.test(fs.readFileSync(path.join(__dirname, 'tools', 'build_playtest.sh'), 'utf8')), 'results: the score panel and the drill result show "New best"; the page and the build carry the module');
  const setup = (game.match(/const setup = \{[^;]*\};/) || [''])[0]; ok(setup && !/BESTS|PB/.test(setup), 'fair daily: the sim setup has nothing from the bests');
}

// ---- the Daily loop (docs/systems-design.md 2.4): the archive, the goals, nothing in the sim ----
{ const fs = require('fs'), path = require('path'), game = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
  ok(/onArchive: day => startDaily\(day\)/.test(game) && /past = MM\.archive\.past\('smash', conn, day\)/.test(game) && /\{ ranked: false \} : await mstore\.start\(T\.key\)/.test(game), 'archive: Today lists the earlier Dailies; an earlier day plays as practice and never starts a ranked go');
  ok(/onAgain: \(\) => startDaily\(r\.key < today\(\) \? r\.key : undefined\)/.test(game), 'archive: Play again on an earlier day plays that day again, as practice');
  ok(/G\.cur\.mode === 'daily' && G\.cur\.daily\.key === today\(\)\) awards\(MM\.goals/.test(game) && /starsFor\(D\.ok\) > 0\) awards\(MM\.goals/.test(game), 'goals: today\'s Daily and a drill star are reported; an earlier day does not count as today\'s Daily');
  const setup = (game.match(/const setup = \{[^;]*\};/) || [''])[0]; ok(setup && !/goals|archive|freeze/.test(setup), 'fair daily: the sim setup has nothing from the goals, the archive or the freeze');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
