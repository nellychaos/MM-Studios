// Batting reach (BATTING.md, phase 1): which strokes a player can make with the React flick, and which they make in play.
//   map    every flick direction on the screen (5 degree steps) at three speeds, through the game's own reader (shotinput.js reactFlick)
//          on a real touch stream (tools/touch-sim.js deliver, 120 Hz, every sample): the stroke cell it gives, front or back foot, lofted
//   play   the difficulty harness players (tools/difficulty/lib.js) bat against the real sim with flicks read by reactFlick, so the strokes
//          are the ones a thumb can make: the shot the sim names (S.debug.shot), bat on ball, middled, edged, in the air
//   fresh  a fresh player who does not read the ball yet: most flicks go up the screen, some up and across, a few square
// node tools/batting/reach.js [--n 300] [--json out.json]
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const C0 = require(path.join(ROOT, 'sixes/prototype/config.js')), Sim = require(path.join(ROOT, 'sixes/prototype/sim.js')), SI = require(path.join(ROOT, 'sixes/prototype/shotinput.js'));
const TS = require(path.join(ROOT, 'tools/touch-sim.js')), L = require(path.join(ROOT, 'tools/difficulty/lib.js'));
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; }, N = +opt('n', 300);
const D2W = (x, y) => [x, y]; // the behind-the-batter camera: up the screen = toward the bowler, right = the off side (reactFlick reads only its turn and mirror)
const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' };

// a flick at screen angle deg (0 = up, 90 = right) of length px over ms, after a rest; returns reactFlick's read at the first move it fires on
function flick(C, deg, px, ms, seed, tier) {
  const r = deg * Math.PI / 180, g = { segs: [[Math.sin(r) * px, -Math.cos(r) * px, ms, 'in']], rest: 300 }, d = TS.deliver(g, 120, seed, 'fixed');
  const P = d.pts, h = [];
  for (let i = 0; i < P.length; i++) { h.push([P[i][0], 400 + P[i][1], 300 + P[i][2]]); if (i === 0) continue;
    const res = SI.reactFlick({ start: [400, 300], hist: h }, P[i][0], { C, dragToWorld: D2W, Sim, tier: tier || 'intermediate' }); if (res) return Object.assign(res, { move: d.move, regAt: P[i][0] }); }
  return null;
}
function map(C) {
  const speeds = { gentle: [60, 140], medium: [120, 110], fast: [180, 75] }, out = {};
  for (const [k, [px, ms]] of Object.entries(speeds)) { out[k] = []; for (let deg = -180; deg < 180; deg += 5) { const f = flick(C, deg, px, ms, 1000 + deg); out[k].push([deg, f ? f.cell : 'none', f ? (f.swing.hx >= 0 ? 'F' : 'B') : '-', f ? +f.swing.loft.toFixed(2) : 0, f ? f.info.vPeak : 0]); } }
  return out;
}
// the stroke a player picks for what they read (tools/difficulty/sixes.js choose): [aim, front?]; the React flick plays a back-foot stroke
// only across or down the screen, so the back-foot punch (aim 30, back foot) is flicked square (a cut)
const choose = e => { if (e.short) { if (e.z > 1.05 && e.x < 0.25) return [e.z > 1.35 ? -135 : -90, false]; if (e.x > 0.45) return [90, false]; if (e.z > 0.95) return [-90, false]; return [30, false]; } return [e.x > 0.25 ? 40 : e.x < -0.15 ? -35 : 0, true]; };
function ball(C, bw, seed, P, fresh) {
  const S = Sim.create(C, seed, bw), hz = C.hz, r = P.r, d = S.d;
  const front = Sim.predict(C, S.seed, bw, 'front', 0.6), back = Sim.predict(C, S.seed, bw, 'back', -0.7), cr = front.cross || back.cross, crB = back.cross || cr;
  const short = C.stumpsY - d.bounceY >= 8; let deg;
  if (fresh) { const u = r(); deg = u < 0.6 ? L.gauss(r) * 25 : u < 0.8 ? 45 + L.gauss(r) * 20 : u < 0.9 ? -45 + L.gauss(r) * 20 : (r() < 0.5 ? 90 : -90) + L.gauss(r) * 15; }
  else { let sh = r() < P.misread ? !short : short; const tr = sh ? crB : cr, [a, fr] = choose({ short: sh, z: tr.z, x: tr.x - (C.batX || 0) }); deg = !fr && Math.abs(a) < 76 ? 80 : a; deg += L.gauss(r) * P.ang; }
  if (S.b2) { // v32 (input C1): the slide sets the plan once the batter has read the ball (lofted now and then), the lift is the timing
    const loft = fresh ? r() < 0.05 : !short && r() < 0.15, mode = loft ? 'loft' : 'attack'; let set = false, commit = null;
    while (S.phase !== 'done' && S.tick < 30 * hz) { if (!set && S.b2.read) { set = true; Sim.input(S, { type: 'intent', dir: Math.round(deg), mode, loft: loft ? 0.7 : 0 }); }
      if (set && commit == null) { const ic = Sim.idealCommit(S); if (ic != null) commit = Math.max(S.tick, ic + Math.round((P.own + L.gauss(r) * P.sd) / 1000 * hz)); }
      if (commit != null && S.tick >= commit && !S.b2.sw) Sim.input(S, { type: 'swing', ax: 0, ay: -1, keep: true }); Sim.step(S); }
    const D = S.debug || {}; return { want: Math.round(deg), cell: S.b2.stroke ? S.b2.stroke.gram : 'none', loft: loft ? 1 : 0, shot: D.shot || (S.b2.sw ? 'missed' : 'no shot'), contact: D.contact || null, launch: D.launchDeg ?? null, exit: D.exitSpeed ?? null, res: S.result && S.result.how }; }
  const px = Math.max(60, 140 * (1 + L.gauss(r) * P.gest)), ms = Math.max(50, 95 + L.gauss(r) * 20), f = flick(C, deg, px, ms, seed, P.tier);
  Sim.input(S, { type: 'hips', hx: 0, hz: 0, open: 0 });
  if (!f) { while (S.phase !== 'done') Sim.step(S); return { want: deg, cell: 'none', shot: 'no shot', res: S.result }; }
  const sw = f.swing, P2 = Sim.predict(C, S.seed, bw, sw.hx >= 0 ? 'front' : 'back', sw.hx, { ax: sw.ax, ay: sw.ay, gram: f.cell }), ct = (P2.cross || cr).tick;
  const start = Math.round(ct - Sim.swingTime(C, { react: true }, S.bat.kit) * hz + (P.own + L.gauss(r) * P.sd) / 1000 * hz); // the swing starts with the player's timing error (back-dating puts it at the flick's start)
  const bk = Math.min(Math.round(C.react.maxBackMs / 1000 * hz), Math.max(0, Math.round((f.regAt - f.at) / 1000 * hz))), at = start + bk;
  while (S.phase !== 'done' && S.tick < 30 * hz) { if (S.tick === at) Sim.input(S, Object.assign({}, sw, { back: bk })); Sim.step(S); }
  const D = S.debug || {};
  return { want: Math.round(deg), cell: f.cell, hx: sw.hx, loft: sw.loft, shot: D.shot || (S.bat.swing ? 'missed' : 'no shot'), contact: D.contact || null, launch: D.launchDeg ?? null, exit: D.exitSpeed ?? null, res: S.result && S.result.how };
}
function play(o) {
  const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, o.venue || 'aussie'))); C.assistLevel = C.assist.tier[HELPERS[o.helper]];
  const xs = []; for (let p = 0; p < 10; p++) { const P = Object.assign(L.player(o.skill, 7000 + p * 31), { tier: HELPERS[o.helper] }); for (let i = 0; i < Math.ceil(o.n / 10); i++) for (const bw of o.bowlers) xs.push(ball(C, bw, (500 + p * 1009 + i * 7919) >>> 0, P, o.fresh)); }
  const n = xs.length, cnt = k => { const m = {}; for (const x of xs) m[x[k]] = (m[x[k]] || 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).map(([a, b]) => [a, +(b / n * 100).toFixed(1)])); };
  const hit = xs.filter(x => x.contact && !/miss/.test(x.contact));
  return { n, cells: cnt('cell'), shots: cnt('shot'), batOnBall: +(hit.length / n * 100).toFixed(1), middled: +(xs.filter(x => x.contact === 'SWEET').length / n * 100).toFixed(1), edged: +(xs.filter(x => /EDGE/.test(x.contact || '')).length / n * 100).toFixed(1),
    inAir: +(hit.filter(x => x.launch > 10).length / n * 100).toFixed(1), lofted: +(xs.filter(x => x.loft > 0).length / n * 100).toFixed(1), why: (() => { const m = {}; for (const x of xs) if (!x.contact || /miss/.test(x.contact)) { const k = x.contact || (x.cell === 'none' ? 'no flick read' : 'no contact (plane passed before the swing)'); m[k] = (m[k] || 0) + 1; } return Object.fromEntries(Object.entries(m).map(([a, b]) => [a, +(b / n * 100).toFixed(1)])); })(), distinct: Object.keys(cnt('shot')).filter(s => !/edge|missed|no shot|cramped|mistimed/.test(s)).length };
}
const C1 = JSON.parse(JSON.stringify(C0)); C1.batting.model = 1; // the old React flick map (model 1)
const out = { map: map(C1) };
// v32: the plan's direction x the read length x along the ground or lofted gives the stroke (sim.js b2Stroke)
out.map2 = {}; for (const len of ['full', 'good', 'short']) for (const spin of [false, true]) for (const mode of ['attack', 'loft']) { const k = len + (spin ? ' spin' : ' pace') + ' ' + mode, row = []; for (let d = -180; d < 180; d += 10) row.push([d, Sim.b2Stroke({ dir: d, mode, loft: 0.7 }, { len, spin }).shot]); out.map2[k] = row; }
const bowlers = ['trundler', 'quick', 'express', 'offspin', 'legspin'];
out.play = {};
for (const helper of ['Coach', 'Hints', 'Off']) for (const skill of ['first', 'median', 'expert']) out.play[`${helper} ${skill}`] = play({ helper, skill, bowlers, n: N });
for (const helper of ['Coach', 'Hints']) out.play[`${helper} fresh`] = play({ helper, skill: 'first', bowlers, n: N, fresh: true });
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
// print: the map as runs of the same cell, then the play table
for (const [k, rows] of Object.entries(out.map2)) { const runs = []; for (const [deg, shot] of rows) { const l = runs[runs.length - 1]; if (l && l.tag === shot) l.to = deg; else runs.push({ tag: shot, from: deg, to: deg }); } console.log(`v32 ${k}: ` + runs.map(r => `${r.from}..${r.to} ${r.tag}`).join('; ')); }
for (const [k, rows] of Object.entries(out.map)) { const runs = []; for (const [deg, cell, foot, loft] of rows) { const tag = cell + (cell === 'none' ? '' : ' ' + foot + (loft > 0 ? ' lofted' : '')), l = runs[runs.length - 1]; if (l && l.tag === tag) l.to = deg; else runs.push({ tag, from: deg, to: deg }); }
  console.log(`map ${k}: ` + runs.map(r => `${r.from}..${r.to} ${r.tag}`).join('; ')); }
for (const [k, v] of Object.entries(out.play)) console.log(`\n${k}: n ${v.n}, bat on ball ${v.batOnBall}%, middled ${v.middled}%, edged ${v.edged}%, in the air ${v.inAir}%, lofted flick ${v.lofted}%, distinct strokes ${v.distinct}\n  no contact ${JSON.stringify(v.why)}\n  cells ${JSON.stringify(v.cells)}\n  shots ${JSON.stringify(v.shots)}`);
