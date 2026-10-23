// Smash volley bench (the sim only): Nelson, "how do I hit a volley? If i hold forward towards the net, at some point it stops and runs
// back towards the bounce of the ball rather than hitting on the full". Scout (the bot's timing) holds W the whole point: in the position
// phase that walks him in, in the footwork phase it asks for the ball early. Per opponent, over many points: Scout's contacts, the share
// taken on the full (volleys), how deep he was at each contact, and how often a plan sent him back (away from the net) once he was in.
// node tools/mechanics/smash/volley.js [--n 40] [--sim <path to sim.js>] [--hold w|none]
const path = require('path'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../../..'), C = require(path.join(ROOT, 'smash/config.js')), Sim = require(opt('sim', path.join(ROOT, 'smash/sim.js')));
const N = +opt('n', 40), hold = opt('hold', 'w'), out = {};
for (const opp of ['dusty', 'borg']) {
  let hits = 0, volleys = 0, pulledBack = 0; const depth = [], why = {};
  for (let i = 0; i < N; i++) {
    const S = Sim.create(C, { seed: 7000 + i, opp, surface: 'hard', server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }), H = S.pl.H, rand = Sim.rng(70 + i);
    let lastShots = 0, lastPlan = null;
    while (S.phase !== 'over' && S.phase !== 'dead' && S.tick < 25 * C.hz) {
      for (const e of Sim.bot(S, { rand, noiseMs: 10 })) if (e.type !== 'keys') Sim.input(S, e);
      if (hold === 'w' && S.phase === 'play' && !H.keys.w) Sim.input(S, { type: 'keys', w: 1 });
      if (H.plan && H.plan !== lastPlan) { lastPlan = H.plan; if (Math.abs(H.y) < 8 && Math.abs(H.plan.py) > Math.abs(H.y) + 1) { pulledBack++; const k = H.plan.volley ? (H.plan.cz >= C.hit.smashZ ? 'smash' : 'volley') : !H.plan.ok ? 'unreachable' : Math.abs(H.plan.by || 0) > Math.abs(H.y) ? 'lob or deep ball (bounce behind him)' : 'groundstroke after a bounce in front'; why[k] = (why[k] || 0) + 1; } }
      Sim.step(S);
      const ls = S.lastShot; if (ls && ls.who === 'H' && S.shots !== lastShots) { lastShots = S.shots; if (!S.serving || S.shots > 1) { hits++; if (ls.volley) volleys++; depth.push(Math.abs(H.y)); } }
      if (S.phase === 'between') { lastShots = 0; }
    }
  }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.floor(p * (s.length - 1))].toFixed(1) : null; };
  out[opp] = { points: N, scoutContacts: hits, volleyShare: hits ? +(volleys / hits).toFixed(2) : null, contactDepth: { med: q(depth, 0.5), p10: q(depth, 0.1) }, sentBackFromInside8m: pulledBack, why };
}
console.log(JSON.stringify({ hold, sim: opt('sim', 'this tree'), out }, null, 1));
