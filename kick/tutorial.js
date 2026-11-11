/* Scout Kick tutorial: short tactical lessons built from the same moments as the rest of the game (KickMoments.make with a phase
   and a fixed seed), played by the same rules (KickRules.play). Each lesson has one idea, one plain instruction line, and a check
   that reads the played move: pass, try again, or keep going. No new engine; the cards stay hidden and the ratings decide.
   Copy rules: plain and short, no dashes, no exclamation marks. Browser: window.KickTutorial. Node: require('./tutorial.js'). */
(function (root) {
  const N = typeof module !== 'undefined';
  const G = N ? require('./moments.js') : root.KickMoments, RU = N ? require('./rules.js') : root.KickRules, { hyp } = G;
  /* every completed pass in a played move, in order: who played it, who took it, where from and to, when, and how he arrived */
  function passes(M, res) { const ev = res.ev, out = [];
    ev.forEach((e, k) => { if (e.kind !== 'flight' || e.recv == null) return; const ho = ev.find(x => x.kind === 'hold' && x.i === e.recv && Math.abs(x.t - e.t1) < .06);
      let by = -1; for (const x of ev) if ((x.kind === 'hold' || x.kind === 'carry') && x.t <= e.t + 1e-9) by = x.i;
      const v = ho && ho.v ? hyp(ho.v[0], ho.v[1]) : 0, run = ho && ho.run ? ho.run : 0; out.push({ k, by, to: e.recv, from: e.from, at: e.to, t: e.t, t1: e.t1, speed: Math.max(v, run) }); });
    const D = res.dec.filter(d => d.out === 'pass'); out.forEach((p, k) => { const d = D[k]; p.tech = d && d.strike ? d.strike.tech : ''; p.high = !!(d && d.highBall); });
    return out; }
  const inBox = p => Math.abs(p[0]) < 20.16 && p[1] > -16.5;
  const lineAt = (M, res, t) => G.lineOf(G.stateAt(M, t, res.ev));
  const nearest = (M, res, t, p) => { const S = G.stateAt(M, t, res.ev); let d = 99; for (const q of S.D) d = Math.min(d, hyp(q[0] - p[0], q[1] - p[1])); return d; };
  /* a lesson: id, title, what it teaches (for the menu), the instruction line (shown in play), the moment (phase, seed) and the check.
     check(M, res) returns 'pass', or a short reason when the move is over and the lesson is not done, or null to play on */
  const L = [
    { id: 'press', title: 'Play out under a press', teach: 'Pass through the first line instead of over it',
      line: 'They press high. Pull back from the ball to aim, then Go. Find a man past their front line on the ground.', phase: 'buildout', seed: 2, diff: .35, demo: [{dx: 18.29, dz: 9.79, type: 'through'}, {dx: -21.76, dz: -21.8, type: 'ground'}, {dx: -2.61, dz: 30.81, type: 'ground'}],
      check(M, res) { for (const p of passes(M, res)) { const S = G.stateAt(M, p.t1, res.ev), front = S.D.filter((d, j) => M.D[j].row === 2).map(d => d[1]); if (front.length && p.at[1] > Math.max(...front) + 1) return 'pass'; } return null; },
      done: 'Through the first line', hint: 'Play the man who has a lane past their forwards, not the one they are already on' },
    { id: 'switch', title: 'Invite pressure, then switch', teach: 'Draw the block to one side and play to the other',
      line: 'Their block has shifted to the ball. Let them come, then switch it to the far side.', phase: 'switch', seed: 1, diff: .35, demo: [{dx: 24.21, dz: -2.44, type: 'lofted'}],
      check(M, res) { for (const p of passes(M, res)) if (Math.abs(p.at[0] - p.from[0]) >= 24 && nearest(M, res, p.t1, p.at) >= 4) return 'pass'; return null; },
      done: 'Switched into space', hint: 'Wait for the press to come, then go long and wide to the far side. Lofted helps' },
    { id: 'thirdman', title: 'The third man run', teach: 'Play short to set it, then the set man finds the runner',
      line: 'Play into the near man, then use his touch to find the runner going beyond.', phase: 'boxrun', seed: 4, diff: .35, demo: [{dx: -4.38, dz: -9.2, type: 'ground'}, {dx: -21.88, dz: 9.72, type: 'through'}],
      check(M, res) { const P = passes(M, res); for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k]; if (b.by === a.to && b.to !== a.by && hyp(a.at[0] - a.from[0], a.at[1] - a.from[1]) < 20 && b.at[1] > b.from[1] + 6 && b.speed > 2.5) return 'pass'; } return null; },
      done: 'Third man found', hint: 'The first pass is short and safe. The second goes forward to a man already running' },
    { id: 'draw', title: 'Draw a man, then release', teach: 'Carry at a defender until he commits, then pass to the man he left',
      line: 'Three against two. Carry at a defender with Carry until he comes to you, then slip the free man in.', phase: 'counter', seed: 11, diff: .35, demo: [{dx: 0, dz: 10, type: 'carry'}, {dx: -18.07, dz: 5.38, type: 'through'}],
      check(M, res) { const P = passes(M, res), C = res.ev.filter(e => e.kind === 'carry');
        for (const p of P) { if (!C.some(c => c.i === p.by && c.t1 <= p.t + 1e-6)) continue; if (p.at[1] > p.from[1] + 3 && nearest(M, res, p.t, p.from) < 6) return 'pass'; } return null; },
      done: 'He committed, you released', hint: 'Carry first so a defender has to come. Pass as he arrives, not before' },
    { id: 'through', title: 'A through ball behind a high line', teach: 'Time the pass so the runner is onside and goes past them',
      line: 'Their line is high. Hold the aim so the runner reads it, then play Through into the space behind.', phase: 'counter', seed: 1, diff: .35, demo: [{dx: -12.75, dz: 12.25, type: 'through'}],
      check(M, res) { for (const p of passes(M, res)) { const Lz = lineAt(M, res, p.t); if (p.from[1] < Lz && p.at[1] > Lz + 1.5 && p.at[1] - p.from[1] > 8) return 'pass'; } return null; },
      done: 'In behind', hint: 'Aim at the space, not the man. Through weights it for him to run onto' },
    { id: 'cross', title: 'A cross from the wing', teach: 'Deliver from wide into the box for a runner',
      line: 'You are wide. Cross it into the box for a man arriving. Lofted or Driven.', phase: 'winger', seed: 1, diff: .35, demo: [{dx: -23.62, dz: 19.64, type: 'lofted'}],
      check(M, res) { for (const p of passes(M, res)) if (Math.abs(p.from[0]) > 16 && inBox(p.at) && Math.abs(p.at[0]) < 12 && p.high) return 'pass'; return null; },
      done: 'Found him in the box', hint: 'Aim between the keeper and the back line, where a mate is running' },
    { id: 'shot', title: 'Shoot or work it', teach: 'Shoot from a good spot, not from range',
      line: 'Do not snatch at it from range. Work a clear look inside the box, then hit the target.', phase: 'boxrun', seed: 9, diff: .35, demo: [{dx: -19.78, dz: 15.53, type: 'through'}, {dx: 1.1, dz: 16.72, type: 'shot'}],
      check(M, res) { const d = res.dec[res.dec.length - 1]; if (!d || !['goal', 'saved', 'wide', 'over'].includes(d.out)) return null; const B = d.from, far = hyp(B[0], B[1]);
        if (far > 18) return 'Too far out. Work it closer first'; return d.out === 'goal' || d.out === 'saved' ? 'pass' : 'Off target. Pick a corner'; },
      done: 'A shot from a good spot', hint: 'Shot type, aim low and across the keeper' }
  ];
  const WHY = { closed: 'Closed down. Move it sooner', tackled: 'Tackled. Pass before he gets there', won: 'Cut out. Pick a cleaner lane', lost: 'Loose ball, theirs', heavy: 'Too heavy', offside: 'Offside. Wait for him to stay level', time: 'Out of touches', out: 'Out of play', throw: 'Out of play', goalkick: 'Out of play', stopped: 'Stopped short' };
  /* the lesson state after a played move: pass, fail (with why) or open */
  function judge(sc, M, res) { const c = sc.check(M, res); if (c === 'pass') return { state: 'pass', line: sc.done };
    if (c) return { state: 'fail', line: c };
    if (res.end !== 'open') return { state: 'fail', line: (res.end === 'goal' || res.end === 'saved' ? 'Not this time. ' + sc.hint : (WHY[res.end] || RU.WORD[res.end] || 'Move over') + '. ' + sc.hint) };
    return { state: 'open', line: '' }; }
  const cache = {};
  function moment(i) { const sc = L[i]; if (!cache[i]) cache[i] = G.make(sc.seed, { phase: sc.phase, difficulty: sc.diff }); return JSON.parse(JSON.stringify(cache[i])); }
  /* the frozen clock, as in game.js arrivalWait: after a touch the clock runs until runs and calls settle, then stops for him */
  function waitAt(M, ev, h, T0, max) { max = max == null ? 1.1 : max; for (let k = 0; k <= max * 10; k++) { const T = T0 + k / 10; let busy = false;
      M.A.forEach((a, i) => { if (busy || i === h || a.role === 'GK') return; if (G.chasing(M, ev, i, T)) { busy = true; return; }
        const c = G.callAt(ev, i, T), r = a.run, v = G.velAt(M, ev, i, T), moving = hyp(v[0], v[1]) > 1.5;
        if (c && T <= (c.tr || c.t) + 2 && moving) { busy = true; return; } if (r && r.type !== 'hold' && T <= r.d0 + r.dur + .35 && moving) busy = true; });
      if (!busy && k >= 1) return +(T0 + k / 10).toFixed(3); } return +(T0 + max).toFixed(3); }
  /* a scripted run of a lesson: lines are aims ({ dx, dz, type }) played as the frozen game plays them (Go after the arrival wait, a 0.3 s lead) */
  function run(i, aims) { aims = aims || L[i].demo || []; const M = moment(i), sc = L[i], lines = []; let res = RU.play(M, []), J = judge(sc, M, res);
    for (const a of aims) { if (J.state !== 'open') break; const w = lines.length ? waitAt(M, res.ev, res.h, res.T) - res.T : 0;
      lines.push({ aim: { dx: a.dx, dz: a.dz, curve: a.curve || 0, type: a.type || 'auto' }, t: Math.round((w + (a.wait || 0) + .3) * 10) / 10, hold: a.hold != null ? a.hold : .3 }); res = RU.play(M, lines); J = judge(sc, M, res); }
    return { M, res, lines, J }; }
  /* progress: which lessons are done, kept with the rest of the local save */
  const KEY = 'kick.tutorial';
  function load() { try { return JSON.parse(root.localStorage.getItem(KEY)) || { done: {} }; } catch (e) { return { done: {} }; } }
  function mark(id) { const p = load(); p.done[id] = (p.done[id] || 0) + 1; try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } return p; }
  const API = { LESSONS: L, passes, judge, moment, waitAt, run, load, mark, KEY };
  root.KickTutorial = API; if (N) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
