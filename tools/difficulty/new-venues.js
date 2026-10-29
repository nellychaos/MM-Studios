// node tools/difficulty/new-venues.js [--k <n>] [--only smash,sixes,events]: the venues of DEPTH.md section 6 against the DIFFICULTY.md curves.
// The curves are measured on the hard court and the Daily grounds; this runs the same bots on each new court and ground beside a
// reference venue, so a new venue's numbers can be set against the targets (VENUE-AUDIT.md "The curve check", new-venues section).
//   smash   per court: SM3 (median vs Bjorn Boing, Hints), SM4 (first go vs Tim Henmunch, Hints), SM5 (good vs Steffi Grass, Off),
//           SM10 (expert aces vs Steffi Grass, Off), and the rally length for a median player against Bjorn Boing
//   sixes   per ground: the Daily Field's 15 days from 2026-10-26 (their seeds and attacks) played on that ground: SX3 and SX4 (median,
//           Hints), SX6 (expert, Off), SX7 (median, Light minus Hints), runs and outs per ball
//   (--courts a,b and --grounds a,b: only those courts or grounds)
//   events  each weekly chase on its own ground: the share a median batter at Hints wins, and at Light
// Nothing here changes a sim.
const L = require('./lib.js'), SM = require('./smash.js'), SX = require('./sixes.js');
const path = require('path');
const ROOT = process.env.DIFF_ROOT ? path.resolve(process.env.DIFF_ROOT) : path.resolve(__dirname, '../..');
const Games = require(path.join(ROOT, 'core/games.js')), R = require(path.join(ROOT, 'sixes/prototype/replay.js'));
const argv = process.argv.slice(2), opt = (name, d) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : d; };
const K = +opt('k', 1), ONLY = opt('only', 'smash,sixes,events').split(','), ONLYG = opt('grounds', null), n = b => Math.max(2, Math.round(b * K));
const f2 = x => (Number.isFinite(x) ? x.toFixed(2) : '-'), pc = x => (Number.isFinite(x) ? Math.round(x * 100) + '%' : '-');
const out = [];

if (ONLY.includes('smash')) {
  out.push('### Smash: the curves on each court (points won; SM10 = aces per service point)', '', '| Court | SM3 (>= 0.6) | SM4 (>= 0.5) | SM5 (<= 0.4) | SM10 (<= 0.15) | Rally (median vs Bjorn Boing) |', '|---|---|---|---|---|---|');
  for (const s of opt('courts', null) ? opt('courts').split(',') : ['hard', 'clay', 'carpet', 'montecarlo', 'tokyo']) {
    const pts = (skill, opp, guides) => SM.points({ skill, players: n(4), points: 20, opp, guides, surface: s });
    const a = pts('median', 'borg', 'intermediate'), b = pts('first', 'dusty', 'intermediate'), c = pts('good', 'steffi', 'elite'), d = pts('expert', 'steffi', 'elite');
    out.push(`| ${SM.C.surfaces[s].label}, ${SM.C.surfaces[s].city} | ${f2(a.win)} | ${f2(b.win)} | ${f2(c.win)} | ${f2(d.acesFor)} | ${f2(a.rally)} |`);
    console.error('smash', s, 'done');
  }
  out.push('');
}

// an innings of the given balls and wickets on one ground with one attack, played as replay.js plays it (a chase stops at its target)
function innings(ground, attack, seed, helper, P, balls = 12, wickets = 3, target = 0, key = '2026-11-02') {
  const C = SX.cfgFor(ground, helper); let runs = 0, wkts = 0, b = 0, rr = [], oo = [];
  for (let i = 0; i < balls && wkts < wickets && !(target && runs >= target); i++) {
    C.netsPick = null; C.fieldOver = Math.floor(i / 6) + 1 + ((C.fieldSets && C.fieldSets.pick && C.fieldSets.pick.t20OverOffset) || 0);
    const S = SX.Sim.create(C, (seed + i * 7919) >>> 0, R.bowlerAt(attack, i, key)), x = SX.bat(S, P);
    runs += x.runs; if (x.out) wkts++; b++; rr.push(x.runs); oo.push(x.out);
  }
  return { runs, wkts, balls: b, won: target ? runs >= target : null, rr, oo };
}
if (ONLY.includes('sixes')) {
  const days = SX.dayKeys(15, '2026-10-26').map(k => Games.today('sixes', k));
  const field = (g, skill, helper) => { const I = []; for (let p = 0; p < n(4); p++) { const P = L.player(skill, 11000 + p * 29); for (const d of days) I.push(innings(g, d.attack, d.seed, helper, P, 12, 3, 0, d.key)); } return I; };
  out.push('### Sixes: the Daily Field curves on each ground (the 15 Dailies from 2026-10-26, their seeds and attacks, played there)', '',
    '| Ground | SX3 bats out the 12 (>= 0.8) | SX4 wickets (<= 1.7) | SX6 expert at Off, wickets (>= 1.5) | SX7 Light minus Hints (>= 0.4) | Runs per ball, out per ball (median, Hints) | Runs (median) |', '|---|---|---|---|---|---|---|');
  for (const g of ONLYG ? ONLYG.split(',') : ['aussie', 'english', 'bridgetown', 'wellington', 'capetown', 'dharamsala']) {
    const h = field(g, 'median', 'Hints'), x = field(g, 'expert', 'Off'), li = field(g, 'median', 'Light');
    const wk = I => L.avg(I.map(i => i.wkts)), all = I => I.flatMap(i => i.rr), outs = I => I.flatMap(i => i.oo);
    out.push(`| ${SX.C0.venues[g].label} | ${pc(L.share(h, i => i.balls === 12))} | ${f2(wk(h))} | ${f2(wk(x))} | ${f2(wk(li) - wk(h))} | ${f2(L.avg(all(h)))}, ${pc(L.share(outs(h), o => o))} | ${L.q(h.map(i => i.runs), 0.5)} |`);
    console.error('sixes', g, 'done');
  }
  out.push('');
}
if (ONLY.includes('events')) {
  const evs = Games.GAMES.sixes.events[Games.GAMES.sixes.events.length - 1].list;
  out.push('### Sixes: the weekly chases (from 2026-12-14), a median batter', '', '| Event | Ground | Chase | Won at Hints | Won at Light | Runs (median, Hints) |', '|---|---|---|---|---|---|');
  for (const e of evs) {
    const res = helper => { const I = []; for (let p = 0; p < n(6); p++) { const P = L.player('median', 17000 + p * 31); for (let w = 0; w < 4; w++) I.push(innings(e.ground, e.attack, (Games.GAMES.sixes.id.length * 1e6 + w * 104729 + p) >>> 0, helper, P, e.balls, e.wickets, e.target)); } return I; };
    const h = res('Hints'), li = res('Light');
    out.push(`| ${e.name} | ${SX.C0.venues[e.ground] ? Games.GAMES.sixes.groundLabel[e.ground] : e.ground} | ${e.target} off ${e.balls}, ${e.wickets} wkts | ${pc(L.share(h, i => i.won))} | ${pc(L.share(li, i => i.won))} | ${L.q(h.map(i => i.runs), 0.5)} |`);
    console.error('event', e.id, 'done');
  }
  out.push('');
}
console.log(out.join('\n'));
