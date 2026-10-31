// v32 batting (BATTING.md 3b): the batter who reads and moves, and the bat that moves through time. `node batting.test.js`
// A scripted batter sets an intent once the batter has read the ball and lifts at the ideal tick (Sim.idealCommit) plus a timing error;
// the events it sends are kept with their ticks and replayed with Sim.run, as the server replays a ranked innings.
const C0 = require('./config.js'), Sim = require('./sim.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const LV = { Coach: C0.assist.tier.beginner, Hints: C0.assist.tier.intermediate, Light: C0.assist.tier.advanced, Off: C0.assist.tier.elite };
const cfg = (helper, venue) => { const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, venue || 'aussie'))); C.assistLevel = LV[helper]; return C; };
const dirFor = R => R.len === 'short' ? (R.z > 1.05 && R.x < 0.25 ? -90 : R.x > 0.45 ? 90 : -90) : (R.x > 0.25 ? 40 : R.x < -0.15 ? -35 : 0);
// o: { dir (fn of the read or a number), mode, errMs, noSwing, leaveAt }
function play(C, seed, bw, o = {}) { const S = Sim.create(C, seed, bw), evs = []; let commit = null, set = false; const send = ev => { evs.push({ tick: S.tick, ...ev }); Sim.input(S, ev); };
  while (S.phase !== 'done' && S.tick < 30 * C.hz) {
    if (o.leaveAt != null && S.tick === S.releaseTick + o.leaveAt) send({ type: 'leave' });
    if (!set && S.b2.read && o.dir !== null) { set = true; const d = typeof o.dir === 'function' ? o.dir(S.b2.read) : o.dir ?? dirFor(S.b2.read); send({ type: 'intent', dir: d, mode: o.mode || 'attack', loft: o.loft }); }
    if (set && commit == null && !o.noSwing) { const ic = Sim.idealCommit(S); if (ic != null) commit = Math.max(S.tick, ic + Math.round((o.errMs || 0) / 1000 * C.hz)); }
    if (commit != null && S.tick >= commit && !S.b2.sw && !S.bat.leave) send({ type: 'swing', ax: 0, ay: -1, speed: 0.85, keep: true });
    Sim.step(S); }
  return { S, evs }; }
const BOWLERS = ['trundler', 'quick', 'express', 'offspin', 'legspin'];
function many(helper, o, n = 30) { const C = cfg(helper), xs = []; for (const bw of BOWLERS) for (let i = 0; i < n; i++) xs.push(play(C, 1000 + i * 7919, bw, o).S); return xs; }
const share = (xs, f) => xs.filter(f).length / xs.length, pc = x => Math.round(x * 100) + '%';
const hit = S => !!S.hit, mid = S => S.debug.contact === 'SWEET', edge = S => /EDGE/.test(S.debug.contact || '');

ok(Sim.isB2(C0), 'the shipped config bats on model 2 (batpaths.js loaded: ' + Object.keys(require('./batpaths.js').clips).length + ' clips)');
// determinism and the replay of the logged events
for (const bw of BOWLERS) { const C = cfg('Hints'), a = play(C, 77, bw, { errMs: 12 }), b = Sim.run(C, 77, bw, a.evs);
  ok(JSON.stringify(a.S.result) === JSON.stringify(b.result) && a.S.tick === b.tick && a.S.ball.x === b.ball.x && JSON.stringify(a.S.hit) === JSON.stringify(b.hit), `${bw}: the logged intent and lift replay exactly (${a.S.result && a.S.result.how})`); }
// the helpers: bat on ball at the ideal moment
for (const [h, want, wantMid] of [['Coach', 0.93, 0.85], ['Hints', 0.9, 0.6], ['Light', 0.8, 0.45], ['Off', 0.75, 0.35]]) { const xs = many(h, {});
  ok(share(xs, hit) >= want && share(xs, mid) >= wantMid, `${h}, lifted at the ideal moment: bat on ball ${pc(share(xs, hit))} (>= ${pc(want)}), middled ${pc(share(xs, mid))} (>= ${pc(wantMid)})`); }
// the timing is the player's: off the moment, less bat on ball and fewer middles, most at Off
{ const at = (h, e) => many(h, { errMs: e }, 20); const o0 = at('Off', 0), o60 = at('Off', 60), om60 = at('Off', -60), h60 = at('Hints', 60);
  ok(share(o60, mid) < share(o0, mid) && share(om60, mid) < share(o0, mid), `Off: 60 ms late or early middles less (late ${pc(share(o60, mid))}, early ${pc(share(om60, mid))}, on time ${pc(share(o0, mid))})`);
  ok(share(h60, hit) > share(o60, hit), `Hints pulls a late lift toward the moment: 60 ms late bat on ball ${pc(share(h60, hit))} at Hints, ${pc(share(o60, hit))} at Off`); }
// edges come from where the ball meets the blade: both sides, more at Off than at Coach
{ const off = many('Off', { errMs: 15 }), co = many('Coach', {}), kinds = {}; for (const S of off) if (S.hit) kinds[S.hit.kind] = (kinds[S.hit.kind] || 0) + 1;
  ok(share(off, edge) >= 0.05 && share(off, edge) > share(co, edge) && kinds['inside edge'] > 0 && kinds['outside edge'] > 0, `edges: Off ${pc(share(off, edge))}, Coach ${pc(share(co, edge))}; kinds at Off ${JSON.stringify(kinds)}`); }
// lofted: the plan in the air goes in the air; along the ground stays low
{ const up = many('Hints', { mode: 'loft', loft: 0.8 }).filter(S => S.hit && !edge(S)), dn = many('Hints', {}).filter(S => S.hit && !edge(S)), med = a => { const s = a.map(S => S.debug.launchDeg).sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  ok(med(up) >= 14 && med(dn) <= 10 && up.every(S => S.hit.lofted), `lofted plans launch at ${med(up)} deg (median), along the ground ${med(dn)} deg`); }
// the shot set: each direction and length plays its stroke, and the bat meets the ball with it
{ const want = { 0: ['straight', 'bpunch'], 45: ['cover', 'bpunch'], 90: ['cover', 'bpunch', 'cut'], 130: ['latecut'], [-40]: ['ondrive', 'pull'], [-85]: ['flick', 'pull', 'sweep', 'slog'], [-140]: ['glance', 'hook', 'sweep'] }, seen = new Set();
  for (const [d, list] of Object.entries(want)) { const xs = many('Coach', { dir: +d }, 10), strokes = new Set(xs.filter(hit).map(S => S.hit.stroke)); for (const g of strokes) seen.add(g);
    ok([...strokes].every(g => list.includes(g)) && strokes.size > 0 && share(xs, hit) >= (+d === 130 ? 0.2 : 0.5), /* a late cut to any ball: the strokes-2 late cut meets the ball beside the back pad, so a full ball on the stumps is mostly missed */ `direction ${d}: strokes ${[...strokes].join(', ')}, bat on ball ${pc(share(xs, hit))}`); }
  ok(seen.size >= 9, `${seen.size} different strokes played from 7 directions at Coach (${[...seen].join(', ')})`); }
// Coach: no input at all still bats (the batter's own stroke, the swing starts itself); a leave is a leave
{ const xs = many('Coach', { dir: null, noSwing: true }); ok(share(xs, hit) >= 0.75, `Coach with no input: bat on ball ${pc(share(xs, hit))} (the batter's own stroke)`);
  const lv = many('Coach', { dir: null, noSwing: true, leaveAt: 5 }); ok(lv.every(S => !S.hit && !S.b2.sw), 'Coach: after a leave there is no swing and no contact'); }
// a block is forgiving and dead
{ const xs = many('Hints', { mode: 'block' }); ok(share(xs, hit) >= 0.85 && share(xs, S => S.result && S.result.out) <= 0.05 && xs.filter(hit).every(S => (S.debug.exitSpeed || 0) < 12) && xs.filter(S => hit(S) && !edge(S)).every(S => /^[fb]def$/.test(S.debug.defence || '')), /* debug.defence: the audio plays a block from it */ `blocks at Hints: bat on ball ${pc(share(xs, hit))}, out ${pc(share(xs, S => S.result && S.result.out))}`); }
// the contact output the fielding and running work build on (BATTING.md "Interface")
{ const S = many('Hints', {}, 4).find(hit), H = S.hit, D = S.debug;
  ok(['tick', 'sub', 'point', 'blade', 'kind', 'stroke', 'lofted', 'batter'].every(k => H[k] !== undefined) && ['contact', 'shot', 'exitSpeed', 'exitAngleDeg', 'launchDeg'].every(k => D[k] !== undefined) && S.phase !== 'flight',
    `the contact output has every field (${H.kind}, ${H.stroke}, ${D.shot}, ${D.exitSpeed} m/s at ${D.exitAngleDeg} deg)`); }
// the renderer's read: the sim's bat on every tick of the swing
{ const C = cfg('Hints'), S = Sim.create(C, 4242, 'quick'); let n = 0, bad = 0, set = false, commit = null;
  while (S.phase !== 'done' && S.tick < 20 * C.hz) { if (!set && S.b2.read) { set = true; Sim.input(S, { type: 'intent', dir: 0 }); } if (set && commit == null) commit = Sim.idealCommit(S); if (commit != null && S.tick >= commit && !S.b2.sw) Sim.input(S, { type: 'swing', ax: 0, ay: -1, keep: true });
    Sim.step(S); const b = Sim.batState(S); if (b && b.swing) { n++; if (!(b.sweet.every(Number.isFinite) && b.time >= 0 && b.time <= 2)) bad++; } }
  ok(n > 20 && bad === 0, `batState gives the sim's bat on every tick of the swing (${n} ticks)`); }
console.log(fails ? `BATTING FAILED: ${fails}` : 'BATTING ALL PASS'); process.exit(fails ? 1 : 0);
