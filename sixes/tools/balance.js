// Scout Sixes balance sweep: a batter with human-like timing noise against each bowler on each ground.
// node tools/balance.js [innings=40] [noiseMs=25] [helper=Off]. Each bot also misreads the line by 8 cm (1 sigma).
// Two bots. Neutral: always a front-foot straight drive. Reading: reads length and line (short = back foot, pull or cut;
// full = drive to the line; wide outside off = leave; good length = a controlled drive). If reading does not score more
// or lose fewer wickets than neutral, the shot choice does not matter and the skill ceiling is not real (NOTES.md lesson 6).
const path = require('path');
const C0 = require(path.join(__dirname, '..', 'config.js')), Sim = require(path.join(__dirname, '..', 'sim.js'));

const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' };
const deg = Math.PI / 180;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

// a shot: hx = weight (+1 front, -1 back), open = hips (-1 open, +1 closed), aim = degrees (0 straight, + off side), spd, loft
const SHOT = {
  straight: { hx: 1, open: 0, aim: 3, spd: 0.85 }, cover: { hx: 1, open: -1, aim: 50, spd: 0.85 }, ondrive: { hx: 1, open: 1, aim: -25, spd: 0.8 },
  control: { hx: 1, open: 0, aim: 3, spd: 0.6 }, cut: { hx: -0.7, open: -1, aim: 95, spd: 0.85 }, pull: { hx: -1, open: 1, aim: -100, spd: 0.9 },
};

// what the reading bot plays: from the delivery's length and its line at the batter
function read(C, d, line) {
  const short = d.bounceY < 2.0, full = d.bounceY > 6.5;
  if (short) return line > 0.15 ? 'cut' : 'pull';
  if (line > 0.32) return 'leave';
  if (full) return d.kind === 'spin' ? 'straight' : line > 0.15 ? 'cover' : line < -0.15 ? 'ondrive' : 'straight'; // never across the turn
  return 'control';
}

function ball(C, seed, bowler, policy, noise, r, lineM = 0.08) {
  const S0 = Sim.create(C, seed, bowler), d = S0.d;
  const probe = Sim.crossTick(C, seed, bowler, 'front'); if (!probe) return Sim.run(C, seed, bowler, []);
  let name = policy === 'neutral' ? 'straight' : read(C, d, probe.ball.x);
  if (name === 'leave') { // a reader leaves only what misses: a ball that would hit the stumps or the pad in line is played
    const L = Sim.run(C, seed, bowler, [{ tick: 0, type: 'hips', hx: -1, hz: 0 }, { tick: Math.round(C.runupS * C.hz) + 1, type: 'leave' }]); // weight back in the crease: no stumping
    if (!L.result.out) return L; name = 'control'; }
  const sh = SHOT[name], ax = Math.sin(sh.aim * deg), ay = -Math.cos(sh.aim * deg), gram = Sim.grammar(C, sh.hx, sh.open, ax, ay, sh.spd, 0, 0);
  const ct = Sim.crossTick(C, seed, bowler, sh.hx >= 0 ? 'front' : 'back', sh.hx, { ax, ay, gram }); if (!ct) return Sim.run(C, seed, bowler, []);
  const BP = Sim.batPlane(C, sh.hx, ax, ay, gram), hz = Math.max(-1, Math.min(1, (ct.ball.x + gauss(r) * lineM - C.batX - ax * BP.reach) / C.shiftMax)); // line read with noise
  const rel = Math.round(C.runupS * C.hz), dur = Sim.swingDur(C, sh.spd, Sim.batKit(C));
  const swingTick = Math.max(rel + 1, Math.round(ct.tick - dur * C.hz + gauss(r) * noise / 1000 * C.hz));
  const evs = [{ tick: 0, type: 'hips', hx: sh.hx, hz }, { tick: rel + 1, type: 'hips', hx: sh.hx, hz: 0, open: sh.open },
    { tick: swingTick, type: 'swing', ax, ay, speed: sh.spd, loft: 0 }];
  // no run calls: the sim's auto-judge takes the safe runs (a human calls; this is the bot's stand-in)
  return Sim.run(C, seed, bowler, evs);
}

function innings(C, attack, base, policy, noise) {
  const r = rng(base ^ 0x5eed); let runs = 0, wkts = 0, balls = 0, fours = 0, sixes = 0;
  for (let n = 0; n < C.ballsPerInnings && wkts < C.wickets; n++) {
    const S = ball(C, base + n * 7919, attack[n % attack.length], policy, noise, r), R = S.result || { runs: 0 };
    balls++; runs += R.runs || 0; if (R.out) wkts++; if (R.runs === 4 && /FOUR/.test(R.how || '')) fours++; if (R.runs === 6) sixes++;
  }
  return { runs, wkts, balls, fours, sixes };
}

function sweep(nInn = 40, noise = 25, helper = 'Off') {
  const out = [];
  for (const ground of ['kolkata', 'nw8', 'mcg']) {
    const C = Sim.applyVenue(C0, ground); C.assistLevel = C.assist.tier[HELPERS[helper]];
    for (const bowler of ['trundler', 'quick', 'offspin', 'express', 'legspin']) {
      const row = { ground, bowler };
      for (const policy of ['neutral', 'reading']) {
        let runs = 0, wkts = 0, balls = 0, b4 = 0, b6 = 0;
        for (let i = 0; i < nInn; i++) { const I = innings(C, [bowler], 1000 + i * 104729, policy, noise); runs += I.runs; wkts += I.wkts; balls += I.balls; b4 += I.fours; b6 += I.sixes; }
        row[policy] = { runs: runs / nInn, wkts: wkts / nInn, sr: 100 * runs / balls, boundaries: (b4 + b6) / nInn };
      }
      out.push(row);
    }
  }
  return out;
}

module.exports = { sweep, innings, ball, read, SHOT, HELPERS };

if (require.main === module) {
  const [nInn = 40, noise = 25, helper = 'Off'] = process.argv.slice(2);
  const rows = sweep(+nInn, +noise, helper), f = x => x.toFixed(1).padStart(5);
  console.log(`Sixes balance: ${nInn} innings of ${C0.ballsPerInnings} balls per cell, ${noise} ms timing noise, helper ${helper}`);
  console.log('ground   bowler    | neutral runs  wkts   SR | reading runs  wkts   SR  4s+6s');
  for (const r of rows) console.log(`${r.ground.padEnd(8)} ${r.bowler.padEnd(9)} | ${f(r.neutral.runs)} ${f(r.neutral.wkts)} ${f(r.neutral.sr)} | ${f(r.reading.runs)} ${f(r.reading.wkts)} ${f(r.reading.sr)} ${f(r.reading.boundaries)}`);
  const m = k => rows.reduce((a, r) => a + r[k].runs - 3 * r[k].wkts, 0) / rows.length;
  console.log(`mean (runs - 3 x wickets): neutral ${m('neutral').toFixed(1)}, reading ${m('reading').toFixed(1)}`);
}
