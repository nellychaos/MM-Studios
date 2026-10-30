// node tools/touch.test.js: the same intended swipe, delivered as a phone delivers it (tools/touch-sim.js), must give nearly the same
// shot every time, at a 60 and a 120 Hz digitiser, with and without coalesced events. Each stream is read the way the game reads it
// (core/mm-studios-input.js) and then by the game's own grammar: Scout Smash smash/coach.js shape (and game.js's serve rule), Scout
// Sixes shotinput.js interpret (the Flick drag) and reactFlick (the React flick). --table also measures the reading before 2026-10-29
// (one point per frame, stamped in the handler) and prints the before and after table for DIFFICULTY.md.
const path = require('path'), ROOT = path.resolve(__dirname, '..');
const TS = require('./touch-sim.js'), MI = require(path.join(ROOT, 'core/mm-studios-input.js'));
const Coach = require(path.join(ROOT, 'smash/coach.js'));
const C6 = require(path.join(ROOT, 'sixes/prototype/config.js')), Sim6 = require(path.join(ROOT, 'sixes/prototype/sim.js')), SI = require(path.join(ROOT, 'sixes/prototype/shotinput.js'));
const N = 120, TABLE = process.argv.includes('--table');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else fail++; if (!c || !TABLE) console.log((c ? 'PASS ' : 'FAIL ') + m); };
const avg = a => a.reduce((s, x) => s + x, 0) / a.length, sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
const mode = a => { const c = {}; for (const x of a) c[x] = (c[x] || 0) + 1; return Object.entries(c).sort((p, q) => q[1] - p[1])[0][0]; };

// the reading: the game's point list from a delivered stream. 'old' = before 2026-10-29: every event's single point with its handler
// time, kept by count (Smash 60 points, Sixes 48). Otherwise core/mm-studios-input.js: the event's samples with their own times, kept by time
function points(st, how, cap, keepMs) {
  if (how === 'old') { const P = []; for (const p of st.pts) { P.push(p.slice()); if (P.length > cap) P.shift(); } return P; }
  const P = []; let k = 0;
  for (let e = 1; e < st.ev.length; e++) { const evs = st.pts.slice(st.ev[e - 1] + 1, st.ev[e] + 1).map(p => ({ timeStamp: p[0], x: p[1], y: p[2] }));
    const last = evs[evs.length - 1], ev = how === 'fixed' ? Object.assign({ getCoalescedEvents: () => evs }, last) : last; // 'fallback': no getCoalescedEvents
    MI.append(P, ev, (c, t) => [t, c.x, c.y], { keepMs }); k++; }
  return [st.pts[0].slice()].concat(P); // the down point first
}
// MI.evTime keeps a time within 10 s of performance.now(): run the stream on that clock
const shift = st => { const T0 = performance.now(); return { ...st, pts: st.pts.map(p => [p[0] + T0, p[1], p[2]]), up: st.up + T0, lift: st.lift + T0, move: st.move + T0 }; };

// ---------- Scout Smash: each swipe of the drill coach, plus a slice and a lob ----------
const SC = 375 / 700; // a phone: the grammar's px scale (game.js swipeSc on a 375 px wide screen)
const SM = { rally: 'drive', high: 'drive', short: 'flat', low: 'drive', wide: 'drive', net: 'drive', drop: 'drop', serve: 'flat', kick: 'kick', slice: 'slice', lob: 'lob' };
const SEGS = id => (Coach.GEST[id] ? Coach.GEST[id].segs : id === 'slice' ? [[0, -190, 240, ''], [6, 8, 30, ''], [0, 22, 50, 'in']] : [[0, 60, 200, '']]); // slice: long, then a clear curl down; lob: pull back toward yourself
function smashRead(st, how, id) {
  const P = points(st, how, 60, 1000), D = { x0: P[0][1], y0: P[0][2], x: P[P.length - 1][1], y: P[P.length - 1][2], pts: P };
  if (id === 'serve' || id === 'kick') { // game.js pointerup, the serve: a flick up in the last 80 ms before the release = kick
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy), now = how === 'old' ? st.up : MI.upTime(P, { timeStamp: st.up });
    const recent = P.filter(p => p[0] >= now - 80), flick = recent.length > 1 && recent[0][2] - recent[recent.length - 1][2] > 22 * SC && dy < 0;
    return { kind: flick ? 'kick' : 'flat', ax: Math.max(-1, Math.min(1, Math.atan2(dx, -dy) / (45 * Math.PI / 180))), power: Math.max(0.15, Math.min(1, len / (230 * SC))), spin: 0 }; }
  return Coach.shape(D, SC, false, false);
}
function smashRow(id, hz, how) {
  const out = []; for (let s = 1; s <= N; s++) out.push(smashRead(shift(TS.deliver({ segs: SEGS(id) }, hz, s, how === 'old' ? 'old' : how, { scale: SC })), how, id));
  const want = SM[id], kOk = out.filter(x => x.kind === want).length / N, pw = out.map(x => x.power), sp = out.filter(x => x.kind === want).map(x => x.spin || 0);
  return { kind: kOk, power: sd(pw) / avg(pw), aim: sd(out.map(x => x.ax * 45)), spin: sp.length > 2 ? sd(sp) : 0 };
}

// ---------- Scout Sixes: the Flick drag (the guided match, the Nets lessons) and the React flick (the default) ----------
const D2W = (() => { const W = 900, eye = [0.6, 17.2, 4.9], tgt = [0.05, 4.5, 0.6], fov = 40, n = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = n(tgt.map((x, i) => x - eye[i])), r = n(cr([0, 0, 1], f)), u = cr(f, r), k = (W / 2) / Math.tan(fov * Math.PI / 360);
  const proj = (x, y, z) => { const d = [x - eye[0], y - eye[1], z - eye[2]], cz = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], kk = k / cz; return [W / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * kk, W / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * kk]; };
  const ox = C6.batX, oy = C6.stumpsY - 1, s0 = proj(ox, oy, 0), s1 = proj(ox + 1, oy, 0), s2 = proj(ox, oy - 1, 0), a = [s1[0] - s0[0], s1[1] - s0[1]], b = [s2[0] - s0[0], s2[1] - s0[1]], det = a[0] * b[1] - a[1] * b[0];
  return (dx, dy) => [(dx * b[1] - dy * b[0]) / det, -(a[0] * dy - a[1] * dx) / det]; })(); // the default camera's screen-to-ground map (qa_tutorial_core.js camera)
const SXF = { straight: [[0, -130, 240, 'out']], cover: [[75, -110, 240, 'out']], pull: [[-130, -10, 220, 'out']], cut: [[130, 5, 220, 'out']], hook: [[-100, 60, 220, 'out']] };
const SXR = { drive: [[0, -90, 70, '']], cut: [[90, 0, 70, '']], pull: [[-90, -5, 70, '']], hook: [[-70, 60, 70, '']], block: [[0, -40, 70, '']] };
const opts = scheme => ({ C: C6, Sim: Sim6, dragToWorld: D2W, scheme, tier: 'intermediate', hx: 0, hz: 0, open: 0, keys: {} });
const degOf = sw => Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI;
function flickRow(id, hz, how) {
  const out = []; for (let s = 1; s <= N; s++) { const st = shift(TS.deliver({ segs: SXF[id] }, hz, s, how === 'old' ? 'old' : how)), P = points(st, how, 48, 800);
    const now = how === 'old' ? st.up : MI.upTime(P, { timeStamp: st.up }), d = { start: [P[0][1], P[0][2]], cur: [P[P.length - 1][1], P[P.length - 1][2]], hist: P };
    const r = SI.interpret(d, now, opts('flick')); out.push({ cell: r.cell, speed: r.swing.speed, deg: degOf(r.swing), dt: now - st.lift }); }
  const want = mode(out.map(x => x.cell)), hit = out.filter(x => x.cell === want), sp = hit.map(x => x.speed); // power and aim: over the intended stroke (strays count in cell)
  return { cell: hit.length / N, want, power: sd(sp) / avg(sp), aim: sd(hit.map(x => x.deg)), time: sd(out.map(x => x.dt)), late: avg(out.map(x => x.dt)) };
}
function reactRow(id, hz, how) {
  const out = []; let missed = 0;
  for (let s = 1; s <= N; s++) { const st = shift(TS.deliver({ segs: SXR[id], rest: 220 }, hz, s, how === 'old' ? 'old' : how));
    // the game checks for a flick after every pointermove (main.js), with the history so far
    let got = null; for (let e = 1; e < st.ev.length && !got; e++) { const sub = { ...st, pts: st.pts.slice(0, st.ev[e] + 1), ev: st.ev.slice(0, e + 1) }, P = points(sub, how, 48, 800);
      const now = how === 'old' ? P[P.length - 1][0] : P[P.length - 1][0], d = { start: [P[0][1], P[0][2]], cur: [P[P.length - 1][1], P[P.length - 1][2]], hist: P };
      got = SI.reactFlick(d, now, opts('react')); }
    if (!got) { missed++; continue; } out.push({ cell: got.cell, speed: got.swing.speed, deg: degOf(got.swing), dt: got.at - st.move }); }
  const want = out.length ? mode(out.map(x => x.cell)) : '-', hit = out.filter(x => x.cell === want), sp = hit.map(x => x.speed);
  return { cell: hit.length / N, want, missed, power: sp.length ? sd(sp) / avg(sp) : 0, aim: hit.length ? sd(hit.map(x => x.deg)) : 0, time: out.length ? sd(out.map(x => x.dt)) : 0, late: out.length ? avg(out.map(x => x.dt)) : 0 };
}

// ---------- the limits (set from the measurements of 2026-10-29: the fixed and fallback readings, with headroom) ----------
// Smash's spreads are the player's own (4 percent) and the lift falling between two 60 Hz samples: they were the same before. The
// block's right-shot share is lower: a block is a push between 450 and 750 px/s (C.react vTrig, blockVMax), a narrow band
const LIM = { smash: { kind: 0.9, power: 0.1, aim: 2.5, spin: 0.15 }, flick: { cell: 0.9, power: 0.06, aim: 2.5, time: 1 }, react: { cell: 0.9, cellBlock: 0.8, power: 0.15, aim: 4, time: 4, timeFallback: 6 } }; // fallback: one sample per frame knows the flick's start to a frame
const HOWS = TABLE ? ['old', 'fallback', 'fixed'] : ['fallback', 'fixed'], rows = [];
for (const id of Object.keys(SM)) for (const hz of [60, 120]) for (const how of HOWS) { const x = smashRow(id, hz, how); rows.push(['Smash swipe', id, hz, how, x]);
  if (how !== 'old') ok(x.kind >= LIM.smash.kind && x.power <= LIM.smash.power && x.aim <= LIM.smash.aim && x.spin <= LIM.smash.spin,
    `Smash ${id} ${hz} Hz ${how}: the intended ${SM[id]} ${(x.kind * 100).toFixed(0)}% (want >= ${LIM.smash.kind * 100}), power spread ${(x.power * 100).toFixed(1)}% (<= ${LIM.smash.power * 100}), aim sd ${x.aim.toFixed(1)} deg (<= ${LIM.smash.aim}), spin sd ${x.spin.toFixed(2)} (<= ${LIM.smash.spin})`); }
for (const id of Object.keys(SXF)) for (const hz of [60, 120]) for (const how of HOWS) { const x = flickRow(id, hz, how); rows.push(['Sixes drag (Flick)', id, hz, how, x]);
  if (how !== 'old') ok(x.cell >= LIM.flick.cell && x.power <= LIM.flick.power && x.aim <= LIM.flick.aim && x.time <= LIM.flick.time,
    `Sixes drag ${id} ${hz} Hz ${how}: ${x.want} ${(x.cell * 100).toFixed(0)}% (>= ${LIM.flick.cell * 100}), power spread ${(x.power * 100).toFixed(1)}% (<= ${LIM.flick.power * 100}), aim sd ${x.aim.toFixed(1)} deg (<= ${LIM.flick.aim}), release time sd ${x.time.toFixed(1)} ms (<= ${LIM.flick.time})`); }
for (const id of Object.keys(SXR)) for (const hz of [60, 120]) for (const how of HOWS) { const x = reactRow(id, hz, how); rows.push(['Sixes flick (React)', id, hz, how, x]);
  if (how !== 'old') ok(!x.missed && x.cell >= (id === 'block' ? LIM.react.cellBlock : LIM.react.cell) && x.power <= LIM.react.power && x.aim <= LIM.react.aim && x.time <= (how === 'fallback' ? LIM.react.timeFallback : LIM.react.time),
    `Sixes React ${id} ${hz} Hz ${how}: ${x.want} ${(x.cell * 100).toFixed(0)}% (>= ${(id === 'block' ? LIM.react.cellBlock : LIM.react.cell) * 100}), ${x.missed} not seen, power spread ${(x.power * 100).toFixed(1)}% (<= ${LIM.react.power * 100}), aim sd ${x.aim.toFixed(1)} deg (<= ${LIM.react.aim}), flick start sd ${x.time.toFixed(1)} ms (<= ${how === 'fallback' ? LIM.react.timeFallback : LIM.react.time})`); }

if (TABLE) { // before (old) and after (fixed; fallback = no coalesced events), the worst of 60 and 120 Hz
  const pc = x => Math.round(x * 100) + '%', f1 = x => x.toFixed(1), worst = (g, id, how, k, lo) => { const v = rows.filter(r => r[0] === g && r[1] === id && r[3] === how).map(r => r[4][k]); return lo ? Math.min(...v) : Math.max(...v); };
  console.log('| Input | Gesture | Right shot (before / fallback / after) | Power spread | Aim sd (deg) | Timing sd (ms) |'); console.log('|---|---|---|---|---|---|');
  for (const g of ['Smash swipe', 'Sixes drag (Flick)', 'Sixes flick (React)']) for (const id of [...new Set(rows.filter(r => r[0] === g).map(r => r[1]))]) {
    const cell = g === 'Smash swipe' ? 'kind' : 'cell', t = g === 'Smash swipe' ? null : 'time', three = (k, fm, lo) => ['old', 'fallback', 'fixed'].map(h => fm(worst(g, id, h, k, lo))).join(' / ');
    console.log(`| ${g} | ${id} | ${three(cell, pc, true)} | ${three('power', pc)} | ${three('aim', f1)} | ${t ? three(t, f1) : '-'} |`); } }
console.log(`\n${pass} passed, ${fail} failed (touch input: the same swipe gives the same shot)`);
process.exitCode = fail ? 1 : 0;
