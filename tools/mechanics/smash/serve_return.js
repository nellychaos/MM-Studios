// Smash serve and return bench (the sim only, no page): Nelson, "It's too easy to ace the opponent, just by moving off line". Scout
// serves with the bot's timing and aim (ax 0.6 toward the wide side, power 0.6, flat) after walking along the baseline for a while (A/D
// before the toss: 0 to 3 m off his first spot). Per walk and opponent, over many seeds: the ace rate (no touch), the share of returns
// put back in play, and the returner's first move: his velocity across the court in the 0.3 s after the serve, against the side the
// ball goes to (+ = toward the ball, - = the wrong way).
// node tools/mechanics/smash/serve_return.js [--n 60] [--power 0.6] [--ax 0.6] [--sim <path to sim.js>] (--ax: the aim across, + wide on both sides, - the T)
const path = require('path'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../../..'), C = require(path.join(ROOT, 'smash/config.js')), Sim = require(opt('sim', path.join(ROOT, 'smash/sim.js')));
const N = +opt('n', 60), POWER = +opt('power', 0.6), AX = opt('ax', null), walks = [0, 1, 2, 3], opps = ['dusty', 'borg', 'jogovic'].filter(o => C.opponents[o]);
const out = {};
for (const opp of opps) for (const walk of walks) {
  let aces = 0, back = 0, n = 0; const firstMove = [];
  for (let i = 0; i < N; i++) {
    const side = i % 2 ? 'ad' : 'deuce', S = Sim.create(C, { seed: 4000 + i, opp, surface: 'hard', server: 'H', side }), H = S.pl.H, O = S.pl.O, rand = Sim.rng(30 + i);
    const dir = side === 'deuce' ? 1 : -1, walkTicks = Math.round(walk / (C.foot.serveWalk || 1.5) * C.hz); // walk wide: toward the sideline of his half
    Sim.input(S, { type: 'keys', [dir * H.f > 0 ? 'd' : 'a']: 1 }); let t = 0, served = null, rec = [], ox0 = null, landX = null;
    while (S.phase !== 'over' && S.phase !== 'dead' && S.tick < 12 * C.hz) {
      if (t === walkTicks) Sim.input(S, { type: 'keys' });
      if (t === walkTicks + 10 && S.phase === 'ready') Sim.input(S, { type: 'toss' });
      if (S.phase === 'toss') for (const e of Sim.bot(S, { rand, noiseMs: 0, servePower: POWER })) if (e.type === 'swing') Sim.input(S, AX == null ? e : { ...e, ax: (side === 'deuce' ? 1 : -1) * +AX });
      if (S.phase === 'play' && S.serving && served == null) { served = S.tick; ox0 = O.x; }
      if (served != null && landX == null && S.ball && Math.abs(S.ball.y) > 0 && S.ball.y * O.f < 0 && S.ball.z < 0.1) landX = S.ball.x; // the bounce on his side
      if (served != null && S.tick - served < 0.3 * C.hz) rec.push(O.vx);
      if (S.phase === 'between') break; // a fault: not a serve in play
      Sim.step(S); t++;
    }
    if (served == null || S.phase === 'between') continue; n++;
    // the side the serve goes to, from the returner: the ball's x at his baseline line against his x at the serve
    const how = S.result && S.result.how; if (how === 'ace') aces++; if (S.shots >= 2 || (S.result && S.result.shots >= 2)) back++;
    const side2 = Math.sign((landX ?? S.ball.x) - ox0) || 1, mv = rec.length ? rec.reduce((a, b) => a + b, 0) / rec.length : 0; firstMove.push(mv * side2);
  }
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(2) : null; };
  out[`${opp} walk ${walk} m`] = { serves: n, aceRate: n ? +(aces / n).toFixed(2) : null, returned: n ? +(back / n).toFixed(2) : null, firstMoveTowardBall: med(firstMove), wrongWay: firstMove.filter(v => v < -0.3).length };
}
console.log(JSON.stringify(out, null, 1));
