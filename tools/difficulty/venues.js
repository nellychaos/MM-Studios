// node tools/difficulty/venues.js: the venue audit (VENUE-AUDIT.md). Bot players of the difficulty harness play every Smash opponent on
// every court and every Sixes bowler on every ground, and the numbers behind each 1-5 score come out as tables:
//   smash opponents  points won, rally length, the balls Scout has to play (the coach's read: rally, high, low, short, wide, volley) and how
//                    varied they are, the opponent's own shot mix, net play and aces, and how much the court changes the opponent
//   smash courts     the same, by court: bounce height at Scout's contact, rally length, aces, and the mix of balls
//   sixes bowlers    runs and outs per ball, edges, how the wickets fall, where the runs go, movement off the pitch and in the air
//   sixes grounds    the same, by ground: bounce at the batter, movement, boundaries, runs
//   daily pools      how often each opponent, court, ground and attack comes up, the repeats, and the Daily's difficulty by day
// Options: --json <file> (save the raw numbers), --k <n> (sample scale, default 1), --only smash,sixes,daily.
// Nothing here changes a sim. The tables print to stdout.
const L = require('./lib.js'), SM = require('./smash.js'), SX = require('./sixes.js');
const path = require('path'), fs = require('fs');
const ROOT = process.env.DIFF_ROOT ? path.resolve(process.env.DIFF_ROOT) : path.resolve(__dirname, '../..');
const Games = require(path.join(ROOT, 'core/games.js'));
const argv = process.argv.slice(2), opt = (name, d) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : d; };
const K = +opt('k', 1), ONLY = (opt('only', 'smash,sixes,daily')).split(','), log = (...a) => console.error(...a), t0 = Date.now();
const n = base => Math.max(1, Math.round(base * K));
const C = SM.C, Sim = SM.Sim;

// normalised entropy of a histogram: 0 = always the same, 1 = every kind equally often
const entropy = (h, kinds) => { const v = (kinds || Object.keys(h)).map(k => h[k] || 0), t = v.reduce((a, b) => a + b, 0); if (!t) return 0;
  const e = -v.filter(x => x).reduce((a, x) => a + (x / t) * Math.log(x / t), 0); return e / Math.log(v.length); };
const shares = (h, kinds) => { const t = kinds.reduce((a, k) => a + (h[k] || 0), 0) || 1; return Object.fromEntries(kinds.map(k => [k, (h[k] || 0) / t])); };
const bump = (h, k) => { h[k] = (h[k] || 0) + 1; };

// ---------------- Scout Smash ----------------
const FACED = ['rally', 'high', 'low', 'short', 'wide', 'volley'];
function smashRun(o) {
  const R = { won: 0, n: 0, shots: [], faced: {}, oppShot: {}, oppKind: {}, oppHits: 0, oppNet: 0, svc: 0, rtn: 0, acesFor: 0, acesAgainst: 0, hz: [], errs: 0 };
  for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 7000 + p * 17);
    const drive = SM.driver(P, { plan: (S, P2) => { const rec = Sim.readBall(S, S.pl.H); bump(R.faced, rec ? rec.key : 'none'); return SM.defaultPlan(S, P2); } });
    for (let i = 0; i < o.points; i++) {
      const server = i % 2 ? 'O' : 'H', S = SM.point(C, { seed: 4000 + p * 977 + i * 31, opp: o.opp, surface: o.surface, guides: o.guides, server, side: (i >> 1) % 2 ? 'ad' : 'deuce', ...SM.kit }, drive);
      if (!S.result) continue;
      R.n++; if (S.result.winner === 'H') R.won++; R.shots.push(S.result.shots);
      const how = S.result.how;
      if (server === 'H') { R.svc++; if (how === 'ace' && S.result.winner === 'H') R.acesFor++; }
      else { R.rtn++; if ((how === 'ace' || how === 'service winner') && S.result.winner === 'O') R.acesAgainst++; }
      for (const e of S.log) if (e.type === 'hit') {
        if (e.who === 'O') { R.oppHits++; bump(R.oppShot, e.shot || 'none'); bump(R.oppKind, e.kind); if (e.kind === 'volley' || e.kind === 'smash' || e.kind === 'half-volley' || e.kind === 'block') R.oppNet++; }
        else R.hz.push(e.z);
      }
    }
  }
  return { win: R.won / R.n, rally: L.avg(R.shots), faced: shares(R.faced, FACED), variety: entropy(R.faced, FACED), oppMix: entropy(R.oppKind), oppKind: R.oppKind, oppShot: R.oppShot,
    net: R.oppNet / Math.max(1, R.oppHits), acesFor: R.acesFor / Math.max(1, R.svc), acesAgainst: R.acesAgainst / Math.max(1, R.rtn), hz: L.avg(R.hz), hz90: L.q(R.hz, 0.9), n: R.n };
}
const SURF = Object.keys(C.surfaces), OPPS = Object.keys(C.opponents).filter(k => !C.opponents[k].machine);
const ownGuides = o => C.tiers[C.opponents[o].tier].guides;

function smash() {
  const out = { opp: {}, court: {} };
  for (const o of OPPS) {
    out.opp[o] = { own: smashRun({ skill: 'median', players: n(3), points: 20, opp: o, surface: 'hard', guides: ownGuides(o) }),
                   hints: smashRun({ skill: 'median', players: n(3), points: 20, opp: o, surface: 'hard', guides: 'intermediate' }),
                   good: smashRun({ skill: 'good', players: n(3), points: 20, opp: o, surface: 'hard', guides: 'advanced' }), bySurface: {} };
    for (const s of SURF) out.opp[o].bySurface[s] = s === 'hard' ? out.opp[o].hints : smashRun({ skill: 'median', players: n(2), points: 20, opp: o, surface: s, guides: 'intermediate' });
    log('  smash', o, Math.round(out.opp[o].hints.win * 100));
  }
  for (const s of SURF) { const runs = OPPS.map(o => out.opp[o].bySurface[s]); out.court[s] = {
    win: L.avg(runs.map(r => r.win)), rally: L.avg(runs.map(r => r.rally)), hz: L.avg(runs.map(r => r.hz)), hz90: L.avg(runs.map(r => r.hz90)),
    acesFor: L.avg(runs.map(r => r.acesFor)), acesAgainst: L.avg(runs.map(r => r.acesAgainst)), variety: L.avg(runs.map(r => r.variety)),
    faced: Object.fromEntries(FACED.map(k => [k, L.avg(runs.map(r => r.faced[k]))])), spread: Math.max(...runs.map(r => r.win)) - Math.min(...runs.map(r => r.win)) }; }
  return out;
}

// ---------------- Scout Sixes ----------------
const GROUNDS = Object.keys(SX.C0.venues).filter(v => v !== 'nets'), BOWLERS = Object.keys(SX.C0.bowlers).filter(b => b !== 'machine');
const outKind = how => (/^CAUGHT/.test(how) ? 'caught' : /played on/.test(how) ? 'played on' : /^BOWLED/.test(how) ? 'bowled' : /^LBW/.test(how) ? 'lbw' : /^STUMPED/.test(how) ? 'stumped' : /^RUN OUT/.test(how) ? 'run out' : 'other');
const ZONES = ['off', 'straight', 'leg', 'behind'];
const zoneOf = d => (d == null ? null : Math.abs(d) > 120 ? 'behind' : d > 20 ? 'off' : d < -20 ? 'leg' : 'straight');
function sixesRun(o) {
  const C1 = SX.cfgFor(o.venue, o.helper), xs = [], outs = {}, zones = {}, move = [], swing = [], ht = [], strokes = {};
  for (let p = 0; p < o.players; p++) { const P = L.player(o.skill, 13000 + p * 37);
    for (let i = 0; i < o.balls; i++) { C1.netsPick = null; C1.fieldOver = 1;
      const seed = (900 + p * 1009 + i * 7919) >>> 0, S = SX.Sim.create(C1, seed, o.bowler), d = S.d;
      move.push(Math.abs(d.turn + d.seamDev)); swing.push(Math.abs(d.lat));
      const fr = SX.Sim.predict(C1, seed, o.bowler, 'front', 0.6); if (fr.cross) ht.push(fr.cross.z);
      const x = SX.bat(S, P); xs.push(x);
      if (x.out) bump(outs, outKind(x.how)); if (x.runs > 0 && x.dir != null) bump(zones, zoneOf(x.dir)); bump(strokes, x.short ? 'short' : 'full');
    } }
  return { rpb: L.avg(xs.map(x => x.runs)), out: L.share(xs, x => x.out), contact: L.share(xs, x => x.contact), edge: L.share(xs, x => x.edge),
    four: L.share(xs, x => x.runs === 4), six: L.share(xs, x => x.runs >= 6), dot: L.share(xs, x => !x.out && x.runs === 0), outs, outMix: entropy(outs), zones: shares(zones, ZONES), zoneMix: entropy(zones, ZONES),
    move: L.avg(move), swing: L.avg(swing), ht: L.avg(ht), short: (strokes.short || 0) / xs.length, n: xs.length };
}
function sixes() {
  const out = { bowler: {}, ground: {} };
  for (const b of BOWLERS) { out.bowler[b] = { byGround: {}, light: sixesRun({ skill: 'good', players: n(2), balls: 30, helper: 'Light', bowler: b, venue: 'aussie' }) };
    for (const g of GROUNDS) out.bowler[b].byGround[g] = sixesRun({ skill: 'median', players: n(2), balls: 30, helper: 'Hints', bowler: b, venue: g });
    log('  sixes', b, Math.round(out.bowler[b].byGround.aussie.out * 100)); }
  for (const g of GROUNDS) { const runs = BOWLERS.map(b => out.bowler[b].byGround[g]), pace = BOWLERS.filter(b => SX.C0.bowlers[b].kind === 'pace').map(b => out.bowler[b].byGround[g]), spin = BOWLERS.filter(b => SX.C0.bowlers[b].kind === 'spin').map(b => out.bowler[b].byGround[g]);
    out.ground[g] = { rpb: L.avg(runs.map(r => r.rpb)), out: L.avg(runs.map(r => r.out)), four: L.avg(runs.map(r => r.four)), six: L.avg(runs.map(r => r.six)), ht: L.avg(pace.map(r => r.ht)), htSpin: L.avg(spin.map(r => r.ht)),
      movePace: L.avg(pace.map(r => r.move)), swing: L.avg(pace.map(r => r.swing)), turn: L.avg(spin.map(r => r.move)), outPace: L.avg(pace.map(r => r.out)), outSpin: L.avg(spin.map(r => r.out)), rpbPace: L.avg(pace.map(r => r.rpb)), rpbSpin: L.avg(spin.map(r => r.rpb)) }; }
  return out;
}

// ---------------- the Daily pools ----------------
const keys = (days, from) => { const o = [], d0 = Date.parse((from || '2026-10-26') + 'T00:00:00Z'); for (let i = 0; i < days; i++) o.push(new Date(d0 + i * 864e5).toISOString().slice(0, 10)); return o; };
function daily() {
  const days = keys(n(84)), sm = { opp: {}, surf: {}, tier: {}, combo: {}, repeatOpp: 0, repeatSurf: 0 }, sx = { ground: {}, attack: {}, combo: {}, bowler: {}, repeat: 0 };
  let prev = null, prevX = null;
  for (const k of days) { const t = Games.today('smash', k), x = Games.today('sixes', k);
    bump(sm.opp, t.opp); bump(sm.surf, t.surface); bump(sm.tier, C.opponents[t.opp].tier); bump(sm.combo, t.opp + '@' + t.surface);
    if (prev && prev.opp === t.opp) sm.repeatOpp++; if (prev && prev.surface === t.surface) sm.repeatSurf++; prev = t;
    const a = x.attack.join('+'); bump(sx.ground, x.ground); bump(sx.attack, a); bump(sx.combo, a + '@' + x.ground); for (const b of x.attack) bump(sx.bowler, b);
    if (prevX && prevX.ground === x.ground && prevX.attack.join('+') === a) sx.repeat++; prevX = x; }
  // difficulty by day: a median player at the Daily's default helper
  const smDays = [], sxDays = [];
  for (const k of days.slice(0, n(28))) { const s = SM.daily({ skill: 'median', players: n(2), days: 1, from: k, guides: 'intermediate' }), x = SX.daily({ skill: 'median', players: n(3), days: 1, from: k, helper: 'Hints' });
    const t = Games.today('smash', k), y = Games.today('sixes', k); smDays.push({ k, opp: t.opp, surface: t.surface, win: s.win, med: s.med }); sxDays.push({ k, ground: y.ground, attack: y.attack.join('+'), wkts: x.wkts, runs: x.med }); }
  return { days: days.length, sm, sx, smDays, sxDays };
}

const R = { at: new Date().toISOString().slice(0, 10), k: K };
if (ONLY.includes('smash')) { log('smash'); R.smash = smash(); }
if (ONLY.includes('sixes')) { log('sixes'); R.sixes = sixes(); }
if (ONLY.includes('daily')) { log('daily'); R.daily = daily(); }
R.seconds = Math.round((Date.now() - t0) / 1000);
if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(R, null, 1));

// ---------------- the tables ----------------
const pc = L.pc, f2 = x => (Number.isFinite(x) ? (Math.round(x * 100) / 100).toFixed(2) : '-'), f1 = x => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1) : '-');
const out = [];
if (R.smash) { const S = R.smash;
  out.push('### Smash opponents (median player at Hints on the hard court, unless named)', '', '| Opponent | Tier | Won at Hints | Won at own helper | Good at Light | Rally | Ball variety | Rally, high, low, short, wide, volley | Own shot mix | Net play | Aces against | Court spread |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const o of OPPS) { const x = S.opp[o], h = x.hints, bs = Object.values(x.bySurface).map(r => r.win);
    out.push(`| ${C.opponents[o].name} | ${C.opponents[o].tier} | ${pc(h.win)} | ${pc(x.own.win)} | ${pc(x.good.win)} | ${f1(h.rally)} | ${f2(h.variety)} | ${FACED.map(k => pc(h.faced[k])).join(', ')} | ${f2(h.oppMix)} | ${pc(h.net)} | ${pc(h.acesAgainst)} | ${pc(Math.max(...bs) - Math.min(...bs))} |`); }
  out.push('', '### Smash: points won by a median player at Hints, by court', '', `| Opponent | ${SURF.map(s => C.surfaces[s].city).join(' | ')} |`, `|---|${SURF.map(() => '---').join('|')}|`);
  for (const o of OPPS) out.push(`| ${C.opponents[o].name} | ${SURF.map(s => pc(S.opp[o].bySurface[s].win)).join(' | ')} |`);
  out.push('', '### Smash courts (all opponents, median player at Hints)', '', '| Court | Won | Rally | Scout contact height (mean, p90) | Aces for, against | Ball variety | High balls | Low balls | Short balls | Opponent spread |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const s of SURF) { const x = S.court[s]; out.push(`| ${C.surfaces[s].label}, ${C.surfaces[s].city} | ${pc(x.win)} | ${f1(x.rally)} | ${f2(x.hz)}, ${f2(x.hz90)} m | ${pc(x.acesFor)}, ${pc(x.acesAgainst)} | ${f2(x.variety)} | ${pc(x.faced.high)} | ${pc(x.faced.low)} | ${pc(x.faced.short)} | ${pc(x.spread)} |`); }
  out.push('');
}
if (R.sixes) { const X = R.sixes, gl = g => SX.C0.venues[g].label;
  out.push('### Sixes bowlers (median batter at Hints, Melbourne; good batter at Light)', '', '| Bowler | Runs per ball | Out per ball | Good at Light: runs, out | Edges | Fours, sixes | Dots | How out (variety) | Runs off, straight, leg, behind (variety) | Movement off the pitch | In the air | Short balls |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const b of BOWLERS) { const x = X.bowler[b].byGround.aussie, l = X.bowler[b].light;
    out.push(`| ${SX.C0.bowlers[b].name} | ${f2(x.rpb)} | ${pc(x.out)} | ${f2(l.rpb)}, ${pc(l.out)} | ${pc(x.edge)} | ${pc(x.four)}, ${pc(x.six)} | ${pc(x.dot)} | ${Object.entries(x.outs).map(([k, v]) => `${k} ${v}`).join(', ') || '-'} (${f2(x.outMix)}) | ${ZONES.map(z => pc(x.zones[z])).join(', ')} (${f2(x.zoneMix)}) | ${f2(x.move)} m/s | ${f2(x.swing)} m/s2 | ${pc(x.short)} |`); }
  out.push('', '### Sixes: out per ball for a median batter at Hints, by ground', '', `| Bowler | ${GROUNDS.map(gl).join(' | ')} |`, `|---|${GROUNDS.map(() => '---').join('|')}|`);
  for (const b of BOWLERS) out.push(`| ${SX.C0.bowlers[b].name} | ${GROUNDS.map(g => `${pc(X.bowler[b].byGround[g].out)}, ${f2(X.bowler[b].byGround[g].rpb)} rpb`).join(' | ')} |`);
  out.push('', '### Sixes grounds (every bowler, median batter at Hints)', '', '| Ground | Runs per ball (pace, spin) | Out per ball (pace, spin) | Fours, sixes | Height at the batter (pace, spin) | Seam off the pitch | Swing | Turn |', '|---|---|---|---|---|---|---|---|');
  for (const g of GROUNDS) { const x = X.ground[g]; out.push(`| ${gl(g)} | ${f2(x.rpb)} (${f2(x.rpbPace)}, ${f2(x.rpbSpin)}) | ${pc(x.out)} (${pc(x.outPace)}, ${pc(x.outSpin)}) | ${pc(x.four)}, ${pc(x.six)} | ${f2(x.ht)}, ${f2(x.htSpin)} m | ${f2(x.movePace)} m/s | ${f2(x.swing)} m/s2 | ${f2(x.turn)} m/s |`); }
  out.push('');
}
if (R.daily) { const D = R.daily, top = (h, t) => Object.entries(h).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v / t)}`).join(', ');
  out.push(`### The Daily pools (${D.days} days from 2026-10-26)`, '',
    `- Smash opponents: ${top(D.sm.opp, D.days)}.`, `- Smash courts: ${top(D.sm.surf, D.days)}.`, `- Smash tiers: ${top(D.sm.tier, D.days)}.`,
    `- Smash: ${Object.keys(D.sm.combo).length} of ${OPPS.filter(o => Games.GAMES.smash.cast[o]).length * 3} opponent and court pairs come up; the same opponent two days running ${D.sm.repeatOpp} times, the same court ${D.sm.repeatSurf} times.`,
    `- Sixes grounds: ${top(D.sx.ground, D.days)}.`, `- Sixes attacks: ${top(D.sx.attack, D.days)}.`, `- Sixes bowlers (share of days): ${top(D.sx.bowler, D.days)}.`,
    `- Sixes: ${Object.keys(D.sx.combo).length} of 15 ground and attack pairs come up; the same pair two days running ${D.sx.repeat} times.`, '',
    '| Day | Smash: opponent, court | Median at Hints: Dailies won, points | Sixes: ground, attack | Median at Hints: wickets, runs |', '|---|---|---|---|---|');
  D.smDays.forEach((s, i) => { const x = D.sxDays[i]; out.push(`| ${s.k} | ${C.opponents[s.opp].name}, ${C.surfaces[s.surface].city} | ${pc(s.win)}, ${s.med} | ${x.ground}, ${x.attack} | ${f1(x.wkts)}, ${x.runs} |`); });
  out.push('');
}
process.stdout.write(out.join('\n') + '\n');
log(`done in ${R.seconds} s`);
