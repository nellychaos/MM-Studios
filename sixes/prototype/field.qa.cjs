// Field-setting QA (v25): count, T20 circle limits, Law 28.4 leg-side rule, no overlaps, inside/outside counts, off/leg orientation,
// keeper up/back, the 30-yard circle geometry, nets = no fielders, and the sim spawning exactly the layout. `node field.qa.cjs` (exit 1 on FAIL)
const C = require('./config.js'), Sim = require('./sim.js'), FS = C.fieldSets;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const officials = C2 => [{ n: 'square-leg umpire', x: -17.5, y: C2.stumpsY - 0.8 }, { n: 'non-striker', x: -2.05, y: -C2.stumpsY + 1.15 }, { n: "bowler's-end umpire", x: -0.55, y: -C2.stumpsY - 3 }];
const OFF = /^(first|second|third) slip$|^slip$|gully|point|cover|mid-off|long-off|third man|silly point/, LEG = /leg|midwicket|mid-on|long-on|cow corner/;
// 1. every preset, forced, at a venue of its format
const seen = {};
for (const id of Object.keys(FS.presets)) { const P = FS.presets[id], vid = P.format === 'T20' ? 'subcontinent' : 'english', D = { ...Sim.applyVenue(C, vid), fieldPreset: id };
  const bowler = P.kind === 'spin' ? (/leg/.test(id) ? 'legspin' : 'offspin') : /slow/.test(id) ? 'machine' : /medium/.test(id) ? 'trundler' : 'express';
  const L = Sim.fieldLayout(D, bowler), r = Sim.fieldCheck(D, L, officials(D)); seen[id] = L;
  ok(r.ok, `${id}: legal (${r.players} players, ${r.inside} in / ${r.outside} out, leg side ${r.legSide}, leg behind square ${r.legBehind})${r.ok ? '' : ' :: ' + r.errs.join('; ')}`);
  ok(L.length === 10 && P.fielders.length === 9 && new Set(L.map(f => f.n)).size === 10, `${id}: keeper + 9 distinct named fielders + the bowler = 11`);
  const deepN = L.filter(f => f.kind === 'deep').length; ok(r.outside === deepN, `${id}: outside-circle count ${r.outside} = deep positions ${deepN}`);
  if (P.format === 'T20') ok(P.maxOut != null && r.outside <= P.maxOut && r.legSide <= FS.laws.legSideMaxLimited, `${id}: T20 limits (≤${P.maxOut} outside, ≤5 leg side)`);
  if (/powerplay/.test(id)) ok(P.maxOut === 2, `${id}: powerplay allows at most 2 outside the circle`); else if (P.format === 'T20') ok(P.maxOut === 5, `${id}: non-powerplay allows at most 5 outside`);
  ok(r.legBehind <= 2, `${id}: Law 28.4 leg side behind the popping crease ≤ 2 (has ${r.legBehind})`);
  const wrong = L.slice(1).filter(f => (OFF.test(f.n) && !/leg/.test(f.n) && f.x <= 0) || (LEG.test(f.n) && !/^(first|second|third)? ?slip$/.test(f.n) && f.x >= 0));
  ok(!wrong.length, `${id}: off side (+x) / leg side (-x) correct for a right-hander${wrong.length ? ' :: ' + wrong.map(f => f.n).join(', ') : ''}`);
  // walk-in start spots (visual) must not overlap either
  const st = L.map(f => { const sy = C.stumpsY - C.crease, dx = f.x, dy = f.y - sy, l = Math.hypot(dx, dy) || 1, w = f.kind === 'keeper' || f.kind === 'close' ? 0 : f.kind === 'deep' ? FS.walkIn.deep : FS.walkIn.ring; return { ...f, x: f.x + dx / l * w, y: f.y + dy / l * w }; });
  let minD = 1e9; for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) minD = Math.min(minD, Math.hypot(st[i].x - st[j].x, st[i].y - st[j].y)); const inside = st.every(f => Math.hypot(f.x, f.y) < C.boundaryR - 0.5);
  ok(minD >= FS.minGap.any && inside, `${id}: walk-in start spots clear (min gap ${minD.toFixed(2)} m, all inside the rope)`);
}
ok(['test_pace_attack', 'test_pace_standard', 'test_offspin', 'test_legspin', 't20_pace_powerplay', 't20_pace_middle', 't20_pace_death', 't20_spin_middle'].every(k => seen[k]), 'presets exist: pace attacking, pace standard, spin (off + leg), T20 powerplay / middle / death');
{ const A = seen.test_pace_attack.map(f => f.n); ok(['first slip', 'second slip', 'third slip', 'gully'].every(n => A.includes(n)), 'Test pace attacking: 3 slips and a gully'); }
// 2. automatic pick for every venue x bowler: legal, keeper up for spin / slow, back for pace
for (const vid of ['english', 'aussie', 'subcontinent']) for (const b of Object.keys(C.bowlers)) { const D = Sim.applyVenue(C, vid), L = Sim.fieldLayout(D, b), r = Sim.fieldCheck(D, L, officials(D)), B = C.bowlers[b];
  const upWant = B.kind === 'spin' || B.speed < FS.keeper.upBelow, depth = L[0].y - C.stumpsY;
  ok(r.ok && L.keeperUp === upWant && (upWant ? depth < 1.5 : depth >= 5), `${vid}/${b} → ${L.preset}: keeper ${L.keeperUp ? 'up' : 'back'} ${depth.toFixed(1)} m${r.ok ? '' : ' :: ' + r.errs.join('; ')}`); }
{ const D = Sim.applyVenue(C, 'subcontinent'); const pick = s => Sim.fieldPresetFor({ ...D, fieldSit: s }, 'quick'), over = o => Sim.fieldPresetFor({ ...D, fieldOver: o }, 'offspin');
  ok(pick('powerplay') === 't20_pace_powerplay' && pick('middle') === 't20_pace_middle' && pick('death') === 't20_pace_death' && over(3) === 't20_spin_powerplay' && over(10) === 't20_spin_middle', 'T20 situation → preset (fieldSit / fieldOver 1-6 powerplay, 7-15 middle, 16-20 death)'); }
ok(Sim.fieldPresetFor(Sim.applyVenue(C, 'english'), 'express') === 'test_pace_attack' && Sim.fieldPresetFor(Sim.applyVenue(C, 'aussie'), 'express') === 'test_pace_standard', 'Test: 3 slips + gully when it swings (England), 2 slips + gully otherwise');
// 3. the 30-yard circle: two 27.43 m semicircles on the middle stumps joined by straight lines
{ const R = FS.circleR, sy = C.stumpsY, ic = (x, y) => Sim.inCircle(C, x, y);
  ok(Math.abs(R - 27.432) < 0.01, `circle radius ${R} m = 30 yards`);
  ok(ic(R - 0.01, 0) && !ic(R + 0.01, 0) && ic(R - 0.01, sy * 0.9) && !ic(R + 0.01, -sy * 0.9), 'straight sides at x = ±27.43 m between the stumps');
  ok(ic(0, sy + R - 0.01) && !ic(0, sy + R + 0.01) && ic(0, -sy - R + 0.01) && !ic(0, -sy - R - 0.01), 'semicircle ends 27.43 m beyond each middle stump');
  const a = Math.PI / 4; ok(ic(R * Math.cos(a) - 0.02, sy + R * Math.sin(a) - 0.02) && !ic(R * Math.cos(a) + 0.02, sy + R * Math.sin(a) + 0.02), 'arcs are centred on the middle stump, not the pitch centre');
  const st = require('fs').readFileSync(__dirname + '/src/venues/stadium.js', 'utf8'); ok(/absarc\(0, sy, r, 0, Math\.PI/.test(st) && /absarc\(0, -sy, r, Math\.PI/.test(st) && /fieldSets\.circleR/.test(st), 'stadium marking is drawn as two semicircles joined by lines with the same radius'); }
// 4. the sim spawns exactly the layout; nets has none
{ for (const vid of ['english', 'subcontinent']) for (const b of ['quick', 'legspin']) { const D = Sim.applyVenue(C, vid), S = Sim.create(D, 7, b), L = Sim.fieldLayout(D, b);
    ok(S.fielders.length === 10 && S.fielders.every((f, i) => f.n === L[i].n && f.x0 === L[i].x && f.y0 === L[i].y) && S.fielders[0].n === 'keeper', `${vid}/${b}: sim spawns the ${L.preset} layout (keeper index 0)`); }
  const N = Sim.applyVenue(C, 'nets'), S = Sim.create(N, 3, 'machine'); ok(S.fielders.length === 0 && Sim.fieldLayout(N, 'machine').length === 0, 'nets: no fielders'); }
// 5. main.js passes the current over (T20: balls 1-6 = over 1 = powerplay); every position has a scorecard name in broadcast.js
{ const fs = require('fs'), M = fs.readFileSync(__dirname + '/main.js', 'utf8'), D = Sim.applyVenue(C, 'subcontinent');
  ok(/C\.fieldOver = Math\.floor\(G\.ball \/ 6\) \+ 1/.test(M) && M.indexOf('C.fieldOver') < M.indexOf('G.S = Sim.create('), 'main.js sets C.fieldOver from the current over before Sim.create');
  const pk = o => Sim.fieldPresetFor({ ...D, fieldOver: o, fieldSit: undefined }, 'express'); ok(pk(1) === 't20_pace_powerplay' && pk(6) === 't20_pace_powerplay' && pk(7) === 't20_pace_middle' && pk(16) === 't20_pace_death', 'T20 over -> field: 1-6 powerplay, 7-15 middle, 16-20 death');
  const B = fs.readFileSync(__dirname + '/src/ui/broadcast.js', 'utf8'), body = B.match(/FIELDER_PUNS = \{([\s\S]*?)\n\};/)[1], has = n => new RegExp("(^|[\\s,{])'?" + n.replace(/[-]/g, '\\-') + "'?:").test(body);
  const names = [...new Set(Object.values(FS.presets).flatMap(p => p.fielders).concat(Object.keys(FS.spots)))], miss = names.filter(n => !has(n));
  ok(!miss.length, `broadcast.js has a scorecard name for all ${names.length} positions${miss.length ? ' :: missing ' + miss.join(', ') : ''}`); }
console.log(fails ? `${fails} FIELD QA FAILED` : 'FIELD QA ALL PASS'); process.exit(fails ? 1 : 0);
