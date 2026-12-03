// Scout Golf v3 tests: node golf-v3/test.js [--quick]. Unit checks, determinism, hole validity, the server replay, and solver par and birdie checks.
const SIM = require('./sim.js'), HO = require('./holes.js'), RU = require('./rules.js'), SO = require('./solver.js'), REP = require('../api/_lib/replay/swing.js');
const quick = process.argv.includes('--quick'), onlyC = process.argv.includes('--course') ? process.argv[process.argv.indexOf('--course') + 1] : null; // --course alpine: the solver runs only that course's holes
const SOLVE = () => HO.SPECS.filter(s => !s.retired && (!onlyC || s.course === onlyC)); /* v8: a retired hole (Saltmarsh v1) keeps its replays, not its solver run */ let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const T = (n, f) => { try { f(); } catch (e) { fail++; console.log('FAIL', n, e.message); } };
T('maths', () => { const { msin, mcos, mexp, mlog } = SIM.DM; for (let x = -7; x < 7; x += .37) { ok(Math.abs(msin(x) - Math.sin(x)) < 1e-9, 'msin ' + x); ok(Math.abs(mcos(x) - Math.cos(x)) < 1e-9, 'mcos ' + x); }
  for (const x of [-3, -.5, 0, .7, 2.2]) ok(Math.abs(mexp(x) - Math.exp(x)) < 1e-9, 'mexp'); for (const x of [.1, 1, 3, 40]) ok(Math.abs(mlog(x) - Math.log(x)) < 1e-9, 'mlog'); });
T('clubs v7: fit and auto club', () => { const FL = { h: () => 0, surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] };
  const cy = (id, lie, cv) => SIM.shoot(FL, [0, 0], 0, id, 1, 0, 0, [0, 0], { calm: true, lie, kind: '', lieV: 2, clubV: cv }).carry;
  for (const c of SIM.CLUBS) if (c.carry) ok(Math.abs(cy(c.id, 'fairway', 1) - c.carry) < 2, c.id + ' fit version 1 carries the table from the fairway');
  ok(cy('D', 'rough', 2) < cy('5W', 'rough', 2) && cy('3W', 'rough', 2) < cy('5W', 'rough', 2), 'v2: the 5 wood is the long club out of the rough, not the driver or 3 wood');
  ok(cy('D', 'bunker', 2) < cy('4i', 'bunker', 2) && cy('3W', 'bunker', 2) < cy('5i', 'bunker', 2), 'v2: a wood from a fairway bunker is beaten by a long iron');
  ok(cy('SW', 'bunker', 2) > cy('SW', 'bunker', 1) * 1.08 && cy('LW', 'bunker', 2) > cy('LW', 'bunker', 1), 'v2: the sand and lob wedges keep more speed in sand');
  ok(SIM.clubFit('D', 'tee', 2).pow === 1 && SIM.clubFit('D', 'fairway', 1).pow === 1, 'no fit off the tee, none in version 1');
  ok(RU.clubsV(RU.round('2026-12-06', 'daily')) === 1 && RU.clubsV(RU.round(RU.CLUBS_FROM, 'daily')) === 2, 'ranked days before CLUBS_FROM keep version 1');
  for (const L of ['fairway', 'semi', 'rough', 'bunker', 'waste']) for (const d of [150, 190, 230, 300]) ok(SIM.pick(d, L, { clubV: 2 }) !== 'D', 'auto club: no driver off the deck (' + L + ' ' + d + ')');
  ok(SIM.pick(320, 'tee', { clubV: 2 }) === 'D' && SIM.pick(150, 'tee', { clubV: 2 }) !== 'D', 'auto club: the driver on a long tee shot only');
  ok(SIM.pick(25, 'bunker', { clubV: 2 }) === 'SW' && SIM.pick(8, 'green') === 'P', 'auto club: sand wedge from a greenside bunker, putter on the green');
  for (const L of ['rough', 'bunker']) ok(!/^(D|3W)$/.test(SIM.pick(200, L, { clubV: 2 })), 'auto club: no driver or 3 wood from ' + L);
  ok(SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2, wind: [0, -8], aim: 0 })) < SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2 })) && SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2, wind: [0, 8], aim: 0 })) > SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2 })), 'auto club: more club into the wind, less downwind');
  ok(SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2, dz: 15 })) < SIM.clubIndex(SIM.pick(140, 'fairway', { clubV: 2, dz: -15 })), 'auto club: more club uphill than downhill');
  for (const L of ['tee', 'fairway', 'rough', 'bunker']) for (let d = 20; d < 200; d += 9) { const c = SIM.pick(d, L, { clubV: 2 }), r = SIM.carryIn(c, L, { clubV: 2 }), lc = SIM.CLUBS.filter(k => k.carry && SIM.allowed(k.id, L)); ok(r >= d * .97 || c === lc.find(k => !(k.id === 'D' && L !== 'tee') && !(L === 'rough' && k.id === '3W') && !(L === 'bunker' && /W$/.test(k.id))).id, `auto club reaches ${d} m from the ${L} (${c} ${r.toFixed(0)} m)`); } });
T('surfaces', () => { const need = ['tee', 'fairway', 'semi', 'rough', 'fescue', 'fringe', 'green', 'bunker', 'pot', 'waste', 'path', 'water', 'ob']; for (const s of need) ok(SIM.SURF[s] && SIM.SURF[s].label, 'surface ' + s);
  ok(SIM.SURF.fescue.pow < SIM.SURF.rough.pow && SIM.SURF.rough.pow <= SIM.SURF.semi.pow && SIM.SURF.semi.pow <= SIM.SURF.fairway.pow, 'power order by lie');
  ok(SIM.SURF.pot.pow < SIM.SURF.bunker.pow, 'pot harder than bunker'); ok(!SIM.allowed('D', 'pot') && SIM.allowed('SW', 'pot'), 'pot limits the club');
  const seen = new Set(); for (const s of HO.SPECS) { const h = HO.hole(s.id), [X0, X1, Y0, Y1] = h.bounds; for (let x = X0 - 3; x < X1 + 3; x += 2) for (let y = Y0 - 3; y < Y1 + 3; y += 2) seen.add(h.surf(x, y)); }
  for (const s of need) ok(seen.has(s), 'pool uses ' + s); });
// v5e: the labels and the hollow agree on all 135 layouts (27 holes x the designed cup and 4 named pins). Round every pot and bunker, on
// a 0.2 m lattice: a point whose height nodes (what H.h reads) are carved more than 2 cm is labelled the hazard, so a ball on a pit wall
// is in it; and a green or fringe point reads no carve and no lip, so it sits on the green's own surface
T('labels match the hollow', () => { let n = 0, wall = 0, gr = 0, ex = []; const t0 = Date.now();
  for (const s of HO.SPECS) for (const pin of [''].concat(HO.PIN_KEYS)) { const id = s.id + (pin ? '@' + pin : ''), H = HO.hole(id);
    for (const L of s.layers) { if ((L.s !== 'pot' && L.s !== 'bunker') || L.x == null) continue; const R = Math.max(L.rx, L.ry) * 1.4 + 1.5;
      for (let x0 = L.x - R; x0 <= L.x + R; x0 += .2) for (let y0 = L.y - R; y0 <= L.y + R; y0 += .2) { const x = Math.round(x0 * 1e6) / 1e6, y = Math.round(y0 * 1e6) / 1e6, sf = H.surf(x, y); let d = 0, lip = 0; n++; // the lattice rounded to 1 µm: += .2 drifts (17.99999999999997), and a point that far off a cell edge read the 0.5 m label cell and the 0.25 m nodes on opposite sides of it
        for (const q of H.nodesAt(x, y)) { const c = H.carveAt(q[0], q[1]); d = Math.max(d, c.depth); lip = Math.max(lip, c.lip); }
        if (d > .02 && sf !== 'pot' && sf !== 'bunker' && sf !== 'water' && sf !== 'ob') { wall++; if (ex.length < 3) ex.push(`${id} ${x.toFixed(1)},${y.toFixed(1)} ${sf} carved ${(d * 100).toFixed(0)} cm`); }
        if ((sf === 'green' || sf === 'fringe') && (d > .02 || lip > .02)) { gr++; if (ex.length < 3) ex.push(`${id} ${x.toFixed(1)},${y.toFixed(1)} ${sf} on a ${d > .02 ? 'pit' : 'lip'}`); } } } }
  ok(!wall, `a ball on a pit wall is in the hazard (${n} points, ${wall} outside it) ${ex.join('; ')}`);
  ok(!gr, `every green and fringe point reads the green's own surface (${gr} on a pit or lip, ${Date.now() - t0} ms)`); });
// swing-perf-3: the drawn ground types (golf-v3/surf-grid.js, the terrain's splat textures) are H.surf's own cells: its 1 m lattice and
// edge refinement read the same type in every 0.5 m cell as H.surf of a fresh build, on one hole of each course (a pinned one included)
T('drawn ground types match H.surf', () => { const SG = require('./surf-grid.js'); for (const id of ['longwater', 'sm4@B', 'hp6', 'my3@F']) { const H1 = HO.hole(id), H2 = HO.build(H1.spec), g = SG.make(H1, HO.SID); let d = 0, n = 0;
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { n++; if (HO.SID[g.cls[j * g.nx + i]] !== H2.surf(g.x0 + (i + .5) / 2, g.y0 + (j + .5) / 2)) d++; }
    ok(n > 50000 && !d, `${id}: ${d} of ${n} cells differ`); } });
T('lie changes the shot', () => { const h = HO.hole('narrows'), c = SIM.CLUBS.find(c => c.id === '7i'); const d = {};
  for (const lie of ['fairway', 'rough', 'fescue']) d[lie] = SIM.shoot(h, h.tee, 0, c, 1, 0, 0, [0, 0], { still: true, lie }).carry; ok(d.fairway > d.rough && d.rough > d.fescue, 'carry by lie ' + JSON.stringify(d)); });
T('holes', () => { const R = { 3: [120, 190], 4: [270, 400] /* v4: 270 lets sm7 Kettle be a drivable short four */, 5: [430, 520] }; ok(HO.SPECS.length >= 9, '9 holes');
  for (const p of [3, 4, 5]) ok(HO.SPECS.filter(s => s.par === p).length >= 3, '3 of par ' + p);
  for (const s of HO.SPECS) { const h = HO.hole(s.id), r = s.real ? [R[s.par][0] * .8, R[s.par][1] * 1.1] : R[s.par]; ok(h.length >= r[0] && h.length <= r[1], s.id + ' length ' + h.length); // swing-augusta-r2: a hole fitted to its real scorecard (s.real; 'v10 real courses' checks the fit) may sit a little outside the designed range (Augusta #3 266 m, #12 118 m)
    ok(h.surf(...h.tee) === 'tee', s.id + ' tee surface'); ok(h.surf(...h.cup) === 'green', s.id + ' cup on green');
    const g = h.grad(...h.cup); ok(Math.hypot(...g) <= .06, s.id + ' cup slope ' + Math.hypot(...g).toFixed(3));
    let mx = 0; const [X0, X1, Y0, Y1] = h.bounds; for (let x = X0; x < X1; x += 3) for (let y = Y0; y < Y1; y += 3) mx = Math.max(mx, Math.abs(h.h(x, y))); ok(mx < (s.relief ? 130 : 20), s.id + (s.relief ? ' relief elevation ' : ' moderate elevation ') + mx.toFixed(1)); } });
// v6 relief (Arvenwald, course 'alpine'): real elevation, kept out of the Daily and the Weekend, plays-like from the sim, a small lie, safe drops
T('relief', () => { const AL = HO.SPECS.filter(s => s.course === 'alpine' && !s.retired) /* v9: the live course (my1v2 to my9v2); the v6 holes are retired */, dz = AL.map(s => { const h = HO.hole(s.id); return h.h(...h.cup) - h.h(...h.tee); });
  ok(AL.length === 9 && AL.every(s => s.relief), 'nine relief holes on Arvenwald');
  ok(dz.filter(v => Math.abs(v) >= 14).length >= 5 /* v9c: five, since Granite Knoll v3 climbs 6 m, not 21 */ && dz.filter(v => Math.abs(v) >= 25).length >= 4 && dz.some(v => v > 10) && dz.some(v => v < -40), 'tens of metres between tee and green, up and down: ' + dz.map(v => v.toFixed(0)).join(' '));
  let daily = 0, week = 0; for (let d = 0; d < 120; d++) { const k = new Date(Date.UTC(2026, 9, 20 + d)).toISOString().slice(0, 10), bad = id => k < HO.MY2_FROM ? /^my/.test(id) : /^my\d(@|$)/.test(id); if (RU.round(k, 'daily').holes.some(bad)) daily++; if (RU.round(k, 'weekend').holes.some(bad)) week++; }
  ok(!daily && !week, `neither the ranked Daily nor the Weekend draws an Arvenwald hole before ${HO.MY2_FROM}, nor a v6 one after (120 days: ${daily} and ${week})`); // v9: the v2 course joins the pools from MY2_FROM
  ok(HO.POOLS[0].ids.length === 27 && !HO.POOLS[0].ids.some(id => /^my/.test(id)), 'the Daily and Weekend pool is the 27 holes, written out');
  for (const c of ['D', '7i', 'SW']) { const k = SIM.elevK(c); ok(SIM.playsLike(c, 150, -20) < 150 && SIM.playsLike(c, 150, 15) > 150, c + ' plays shorter downhill, longer uphill'); }
  ok(SIM.elevK('D')[0] > SIM.elevK('7i')[0] && SIM.elevK('7i')[0] > SIM.elevK('SW')[0], 'a drop is worth more to a long club (shallow landing) than to a wedge');
  const ramp = dz => ({ h: (x, y) => dz * Math.max(0, Math.min(1, y / 129)), surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] });
  const cr = dz => SIM.shoot(ramp(dz), [0, 0], 0, '7i', 1, 0, 0, [0, 0], { still: true, lie: 'fairway' }).carry; ok(cr(-30) > cr(0) + 15 && cr(15) < cr(0) - 8, `the flight lands on the real ground: 7i carries ${cr(15).toFixed(0)} up 15 m, ${cr(0).toFixed(0)} flat, ${cr(-30).toFixed(0)} down 30 m`);
  let mx = 0; for (const s of AL) { const h = HO.hole(s.id), [X0, X1, Y0, Y1] = h.bounds; for (let x = X0 + 1; x < X1; x += 4) for (let y = Y0 + 1; y < Y1; y += 4) for (const a of [0, 90, 200]) { const L = RU.slopeAt(h, [x, y], a); mx = Math.max(mx, Math.abs(L.up), Math.abs(L.side)); } }
  ok(mx <= .0600001, 'a lie on Arvenwald reads at most 6 % (' + mx.toFixed(3) + ')'); { const h = HO.hole('ridge'), L = RU.slopeAt(h, [0, 200], 0), g = h.grad(0, 200); ok(Math.abs(L.up - g[1]) < 1e-9, 'the other courses read the lie as before'); }
  let bad = 0, n = 0; for (const s of AL) { const h = HO.hole(s.id); s.layers.forEach(L => { if (L.s !== 'water') return; const P = L.pts || [[L.x - L.rx * .5, L.y], [L.x, L.y - L.ry * .5], [L.x + L.rx * .4, L.y + L.ry * .3]];
    for (let i = 0; i < 24; i++) { const q = P[i % P.length], from = [h.tee[0] + (i % 3 - 1) * 8, h.tee[1] + (i % 4) * 2], d = Math.hypot(q[0] - from[0], q[1] - from[1]), c = SIM.suggest(d * (.95 + (i % 5) * .03), 'fairway');
      const r = SIM.shoot(h, from, Math.atan2(q[0] - from[0], q[1] - from[1]) * 180 / Math.PI + (i % 7 - 3) * .6, c, 1, 0, 0, [0, 0], { still: true, lie: 'tee' }); if (!r.water) continue; n++;
      const g = h.grad(r.drop[0], r.drop[1]); if (Math.hypot(g[0], g[1]) > .45 || h.surf(r.drop[0], r.drop[1]) === 'water') bad++; } }); }
  ok(n > 20 && !bad, `water drops on Arvenwald are never on a cliff or gorge face (${n} drops, ${bad} steep)`); });
// v8 Saltmarsh v2 (2026-11-13): nine new links holes with new ids, a dated pool, the sea wind and firm fairways, all gated to the new holes
T('v8 Saltmarsh v2', () => { const V2 = HO.SPECS.filter(s => /^sm\dv2$/.test(s.id)), OLD = HO.SPECS.filter(s => /^sm\d$/.test(s.id)), NEWT = ['rumple', 'cliff', 'crest', 'tiers', 'bowl'];
  ok(V2.length === 9 && V2.every(s => s.course === 'saltmarsh' && !s.retired) && V2.map(s => s.par).join('') === '435443544', 'nine new Saltmarsh holes, par 36: ' + V2.map(s => s.id + ' ' + s.par).join(', '));
  ok(new Set(V2.map(s => s.name)).size === 9 && V2.every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)), 'every new hole has its own name');
  ok(OLD.length === 9 && OLD.every(s => s.retired === s.id + 'v2'), 'sm1 to sm9 stay for their replays, retired in favour of the new ids');
  ok(HO.SPECS.findIndex(s => s.id === 'sm1v2') < HO.SPECS.findIndex(s => s.id === 'sm1'), 'the new holes come first on the course (hole numbers 1 to 9)');
  // the older holes are untouched: no new lift type, no firm fairway, no sea wind
  ok(HO.SPECS.filter(s => !/v2$/.test(s.id) && !/^(au|lk)f?\d$/.test(s.id) && !/^pbf?\d$/.test(s.id)).every(s => !s.firm && !s.sea && !(s.lift || []).some(L => NEWT.includes(L.type))), 'no older hole uses a v8 feature'); // v9: the other v2 courses may use the v8 landforms (Heron Pines' Sahara is a bowl); v10: Augusta and The Lakes may use rumple
  ok(V2.every(s => s.firm && s.sea) && NEWT.every(t => V2.some(s => (s.lift || []).some(L => L.type === t))), 'the new holes use every new lift type, firm fairways and the sea wind');
  { const H = HO.hole('ridge'), R = RU.round('2026-10-26'); let same = true; for (let k = 0; k < 6; k++) { const r = RU.rng(RU.hash(`gust:${R.key}:ridge:${k}`)), gust = .75 + r() * .5, turn = (r() * 2 - 1) * 12, mps = R.sky.mph * .44704 * H.exposure * gust, a = SIM.DM.rad(R.sky.dir + turn - H.bearing), w = RU.windFor(R, 'ridge', k);
      if (w.v[0] !== Math.round(SIM.DM.msin(a) * mps * 100) / 100 || w.v[1] !== Math.round(SIM.DM.mcos(a) * mps * 100) / 100 || w.mph !== Math.round(R.sky.mph * H.exposure * gust)) same = false; } ok(same, 'the wind on an older hole is the v7 formula, bit for bit'); }
  // the pools: every day before SM2_FROM draws the old ids only, every day from it the new ones only
  const day = d => new Date(Date.parse(HO.SM2_FROM + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10); ok(day(0) === HO.SM2_FROM && new Date(HO.SM2_FROM + 'T00:00:00Z').getUTCDay() === 1, 'the new pool starts on a Monday (' + HO.SM2_FROM + ')');
  let before = 0, after = 0, seen = new Set(); for (let d = -60; d < 60; d++) for (const m of ['daily', 'weekend']) { const ids = RU.round(day(d), m).holes.map(id => id.split('@')[0]);
    if (d < 0 && ids.some(id => /v2$/.test(id))) before++; if (d >= 0 && ids.some(id => /^sm\d$/.test(id))) after++; if (d >= 0) ids.filter(id => /^sm\dv2$/.test(id)).forEach(id => seen.add(id)); }
  ok(!before && !after && seen.size === 9, `old days keep the old holes, new days draw all nine new ones (${before} and ${after} mixed rounds, ${seen.size} new holes seen in 60 days)`);
  ok(HO.POOLS[1].from === HO.SM2_FROM && HO.POOLS[1].ids.join() === HO.POOLS[0].ids.map(id => /^sm\d$/.test(id) ? id + 'v2' : id).join() && HO.POOLS[0].ids.join() === ['lakeside', 'gap', 'dunes', 'dogleg', 'narrows', 'ridge', 'longwater', 'creek', 'home', 'sm1', 'sm2', 'sm3', 'sm4', 'sm5', 'sm6', 'sm7', 'sm8', 'sm9', 'hp1', 'hp2', 'hp3', 'hp4', 'hp5', 'hp6', 'hp7', 'hp8', 'hp9'].join(), 'the first pool is unchanged');
  // the sea wind: one wind per hole for the day (the same at every pin and stroke, apart from the gust), and it swings from hole to hole
  { const R = RU.round('2026-12-03'), dirs = V2.map(s => { const w = RU.windFor(R, s.id, 0); return ((Math.atan2(w.v[0], w.v[1]) * 180 / Math.PI + s.bearing - R.sky.dir) % 360 + 540) % 360 - 180; }); // the wind's own direction, against the day's
    const a = RU.windFor(R, 'sm3v2@B', 2), b = RU.windFor(R, 'sm3v2@B', 2), c = RU.windFor(R, 'sm3v2@F', 2); ok(JSON.stringify(a) === JSON.stringify(b), 'the sea wind is the same every time for a day, a hole and a stroke');
    const sw = id => { const H = HO.hole(id), q = RU.rng(RU.hash(`seawind:${R.key}:${H.baseId || H.id}`)); return [q(), q()]; }; ok(JSON.stringify(sw('sm3v2@B')) === JSON.stringify(sw('sm3v2@F')) && JSON.stringify(sw('sm3v2')) !== JSON.stringify(sw('sm4v2')), 'every pin of a hole shares its sea wind; another hole has its own');
    const sp = Math.max(...dirs) - Math.min(...dirs); ok(sp > 40, `the wind swings round the course (${sp.toFixed(0)} degrees between the nine holes on 2026-12-03)`);
    let mx = 0, mn = 99; for (let d = 0; d < 40; d++) { const Rd = RU.round(day(d)); for (const s of V2) { const w = RU.windFor(Rd, s.id, 0); mx = Math.max(mx, w.mph); mn = Math.min(mn, w.mph); } } ok(mx <= 36 && mn >= 3, `the sea wind stays playable (${mn} to ${mx} mph over 40 days)`); }
  // firm fairways: a driver runs further on a firm links fairway
  { const mk = firm => ({ spec: { firm }, h: () => 0, surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] });
    const run = f => { const r = SIM.shoot(mk(f), [0, 0], 0, 'D', 1, 0, 0, [0, 0], { still: true, lie: 'tee' }); return r.end[1] - r.carry; }; ok(run(.7) > run(undefined) + 4, `a firm fairway runs (${run(undefined).toFixed(1)} m of roll, ${run(.7).toFixed(1)} m firm)`); }
  // the landforms do what the notes say
  const H = id => HO.hole(id), dz = (id, a, b) => H(id).h(...a) - H(id).h(...b);
  ok(dz('sm4v2', [0, 0], [8, 278]) > 7, `Kestrel: the tee is ${dz('sm4v2', [0, 0], [8, 278]).toFixed(1)} m above the green`);
  ok(H('sm3v2').surf(104, 290) === 'water' && H('sm3v2').h(104, 290) < H('sm3v2').h(16, 250) - 8, 'Smugglers Cove: the cove is a sea inlet 8 m or more under the fairway');
  ok(H('sm6v2').surf(40, 100) === 'water' && H('sm6v2').h(...H('sm6v2').cup) - H('sm6v2').h(40, 100) > 8, 'Headland: headland to headland over the cove');
  { const h = H('sm5v2'), from = [-4, 270], eye = h.h(...from) + 1.6, c = h.cup, cz = h.h(...c) + .3; let blind = false; for (let t = .05; t < .95; t += .01) { const x = from[0] + (c[0] - from[0]) * t, y = from[1] + (c[1] - from[1]) * t; if (h.h(x, y) > eye + (cz - eye) * t) blind = true; }
    ok(blind && h.h(...c) < h.h(-6, 304) - 6, 'Punchbowl: the green in the punchbowl is hidden from the fairway by the sandhill'); }
  { const h = H('sm7v2'); ok(h.h(0, 240) - h.h(0, 170) > 2.5 && h.h(10, 420) - h.h(10, 350) > 2.5, 'Raised Beach: two raised-beach banks up the hole'); }
  for (const s of V2) { const h = H(s.id); let n = 0, st = 0; for (const f of s.fair) for (let i = 1; i < f.pts.length; i++) for (let t = 0; t < 1; t += .1) { const x = f.pts[i - 1][0] + (f.pts[i][0] - f.pts[i - 1][0]) * t, y = f.pts[i - 1][1] + (f.pts[i][1] - f.pts[i - 1][1]) * t;
      if (h.surf(x, y) !== 'fairway') continue; n++; if (Math.hypot(...h.grad(x, y)) > .03) st++; } ok(n > 5 && st / n > .2, `${s.id}: the fairway is rumpled (${Math.round(st / n * 100)} % of its line on a slope over 3 %)`); } });
// v9 courses v2 (2026-11-13): Longwater, Heron Pines and Arvenwald get nine new holes each, with new ids and their own dated pool (holes.js)
const C9 = [['lw', 'scout', 'LW2_FROM', '453443544'], ['hp', 'heron', 'HP2_FROM', '435443545'], ['my', 'alpine', 'MY2_FROM', '435434435']];
T('v9 courses v2', () => { const NEW9 = ['quarry', 'haha', 'cant', 'fan', 'knoll'], isNew = s => /^(lw|hp|my)\dv2$/.test(s.id), dates = [HO.SM2_FROM];
  const v9 = s => (s.lift || []).some(L => NEW9.includes(L.type) || (L.type === 'ridge' && L.top) || (L.type === 'gorge' && L.jag)) || s.layers.some(L => L.bulk || L.under) || (s.trees || []).some(t => Array.isArray(t) && t.length !== 4);
  ok(HO.SPECS.filter(s => !/v[23]$/.test(s.id) && !/^(au|lk)f?\d$/.test(s.id) && !/^pbf?\d$/.test(s.id)).every(s => !v9(s)), 'no older hole uses a v9 feature (new lift types, ridge top, gorge jag, a wall at the water, a tree species)'); // v10: Augusta and The Lakes may use a first-cut under the green
  for (const [p, course, FROM, pars] of C9) { const re = new RegExp('^' + p + '\\dv2$'), V = HO.SPECS.filter(s => s.course === course && !s.retired && /v\d$/.test(s.id)) /* v9c: the live course (my2v3 in place of my2v2) */, isV = id => re.test(id) || V.some(s => s.id === id), OLD = HO.SPECS.filter(s => s.retired && re.test(s.retired)), from = HO[FROM]; dates.push(from);
    ok(V.length === 9 && V.every(s => s.course === course && !s.retired) && V.map(s => s.par).join('') === pars, `${p}: nine new holes on course ${course} (${V.map(s => s.id + ' ' + s.par).join(', ')})`);
    ok(V.every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)), `${p}: every new hole has its own name`);
    ok(OLD.length === 9 && OLD.every(s => s.course === course && !re.test(s.id)), `${p}: the nine old holes stay for their replays, retired in favour of the new ids`);
    ok(Math.max(...V.map(s => HO.SPECS.indexOf(s))) < Math.min(...OLD.map(s => HO.SPECS.indexOf(s))), `${p}: the new holes come first on the course (hole numbers 1 to 9)`);
    ok(new Date(from + 'T00:00:00Z').getUTCDay() === 1 && from >= HO.SM2_FROM, `${p}: the new pool starts on a Monday, not before Saltmarsh v2 (${from})`);
    const day = d => new Date(Date.parse(from + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10); let before = 0, after = 0; const seen = new Set();
    for (let d = -28; d < 56; d++) for (const m of ['daily', 'weekend']) { const ids = RU.round(day(d), m).holes.map(id => id.split('@')[0]);
      if (d < 0 && ids.some(isV)) before++; if (d >= 0 && ids.some(id => OLD.some(o => o.id === id))) after++; if (d >= 0) ids.filter(isV).forEach(id => seen.add(id)); }
    ok(!before && !after && V.every(s => seen.has(s.id)), `${p}: the days before ${from} keep the old holes, the days from it draw all nine new ones (${before} and ${after} mixed rounds, ${seen.size} new holes seen in 56 days)`); }
  ok(dates.every(d => d === dates[0]), 'the four v2 courses start on the same Monday (Nelson, 2026-11-13: all of them now): ' + dates.join(', '));
  const H = id => HO.hole(id);
  // v9b: the first cut round a v2 green (layer under: 1) never takes fairway, so the approach fairway runs up to the fringe (the 'lip', Nelson 2026-11-13)
  { let bad = 0, n = 0; for (const s of HO.SPECS.filter(s => /v[23]$/.test(s.id))) { const h = H(s.id), c = h.contour(), g = h.green, ring = s.layers.find(L => L.under), P0 = ring && HO.build({ ...s, layers: s.layers.filter(L => !L.under) }); if (!ring) continue; for (let d = 6; d <= 30; d += .5) { const x = g.x - c.ax * d, y = g.y - c.ay * d; if (h.surf(x, y) === 'fringe') continue; if (h.gE(x, y) < 1.16) continue;
      if (HO.inside(ring, x, y) >= 1) break; n++; if (P0.surf(x, y) === 'fairway' && h.surf(x, y) !== 'fairway') bad++; } }
    ok(n > 20 && !bad, `the first cut round a v2 green leaves the approach fairway alone (${n} points in the rings, ${bad} cut)`); }
  { const h = H('lw1v2'), oak = h.trees.find(t => t[0] === 2 && t[1] === 232); ok(oak && oak[4] === 1 && oak[3] >= 20 && h.surf(2, 236) === 'fairway', 'Lone Oak: a 22 m oak (a broadleaf) stands in the fairway'); }
  { const h = H('lw6v2'), g = h.green; let ring = 0, wall = 0; for (let k = 0; k < 24; k++) { const c = Math.cos(k * .2618), s = Math.sin(k * .2618); let r = 8; while (h.surf(g.x - 4 * 0 + c * r, g.y + s * r) !== 'water' && r < 40) r += .25;
      ring += r < 25 ? 1 : 0; if (h.h(g.x + c * (r - 1.2), g.y + s * (r - 1.2)) - h.h(g.x + c * (r + .5), g.y + s * (r + .5)) > .7) wall++; }
    ok(ring === 24 && wall >= 20, `The Island: water all round the island green (${ring}/24) and a wall at its edge (${wall}/24 over 0.7 m)`); }
  { const h = H('lw5v2'); ok(h.surf(-2, 305) === 'water' && h.h(...h.cup) - h.h(-2, 305) > 9, `Quarry: the flooded quarry is ${(h.h(...h.cup) - h.h(-2, 305)).toFixed(1)} m under the green`); }
  { const h = H('lw7v2'); let wall = 0; for (let x = -100; x <= 0; x += 10) { const yc = 433 + (x + 170) * -26 / 210; if (h.surf(x, yc) === 'water' && h.h(x, yc + 6) - h.h(x, yc + 4.4) > .5) wall++; } ok(wall >= 8, `Towpath: a stone wall on the green side of the canal (${wall}/11)`); }
  { const h = H('lw9v2'), from = [-10, 318], eye = h.h(...from) + 1.6, q = [0, 334.5], qz = h.h(...q); let seen = true; for (let t = .05; t < .97; t += .01) { const x = from[0] + (q[0] - from[0]) * t, y = from[1] + (q[1] - from[1]) * t; if (h.h(x, y) > eye + (qz - eye) * t) seen = false; }
    ok(h.surf(...q) === 'water' && !seen && h.h(0, 337) - h.h(0, 334.5) > 2.5, 'Lime Avenue: the ha-ha, a wet ditch with a wall on its far side, is hidden from the fairway'); }
  { const h = H('hp1v2'); ok(h.h(-40, 200) - h.h(2, 200) > 5 && h.h(48, 200) - h.h(2, 200) > 3.5, `Glen: the fairway runs in a trough between two sand ridges (${(h.h(-40, 200) - h.h(2, 200)).toFixed(1)} and ${(h.h(48, 200) - h.h(2, 200)).toFixed(1)} m)`); }
  { const h = H('hp2v2'); ok(h.h(...h.cup) - h.h(-2, 100) > 3.5 && h.surf(0, 109) === 'bunker', 'Crown: the green sits on a ridge crown above a sand scar'); }
  { const h = H('hp3v2'), P = [[0, 72], [12, 262], [-10, 416]]; ok(P.every(q => h.surf(...q) === 'fescue' || h.surf(...q) === 'waste'), 'Switchback: three bands of heather cross the line'); }
  { const h = H('hp5v2'), b = [20, 165]; ok(h.surf(...b) === 'water' && h.h(0, 226) - h.h(...b) > 12, `Ghyll: the ravine is ${(h.h(0, 226) - h.h(...b)).toFixed(1)} m deep with a beck at its foot`); }
  { const h = H('hp7v2'); ok(h.surf(14, 360) === 'waste' && h.h(2, 250) - h.h(14, 360) > 2.5, 'Sahara: the Sahara is a sunken sand waste'); }
  { const h = H('hp8v2'), c = [-9, 250]; ok(Math.hypot(...h.grad(...c)) < .04 && h.h(...c) - h.h(-40, 250) > 3.5 && h.h(...c) - h.h(22, 250) > 3.5, 'Esker: the fairway runs on the flat top of an esker'); }
  { const h = H('hp9v2'), n = [-24, 322]; ok(h.h(-100, 328) - h.h(...n) > 5 && h.h(60, 326) - h.h(...n) > 5 && h.surf(...n) === 'fairway', 'The Notch: the fairway goes through a notch in a 9 m ridge'); }
  { const h = H('my1v2'); ok(h.h(-24, 230) - h.h(24, 230) > 2 && h.h(...h.tee) - h.h(...h.cup) > 40, `Glacier: off the crag onto a fan that falls to the right (${(h.h(-24, 230) - h.h(24, 230)).toFixed(1)} m over 48 m)`); }
  // v9c (Nelson, 2026-11-16): Granite Knoll redesigned as my2v3; my2v2 (renamed The Tor) is retired and stays for the rounds of its days
  { const h = H('my2v3'), t = h.tee, eye = h.h(...t) + 1.6, c = h.cup, cz = h.h(...c) + .3; let open = true; for (let u = .05; u < .97; u += .01) { const x = t[0] + (c[0] - t[0]) * u, y = t[1] + (c[1] - t[1]) * u; if (h.h(x, y) > eye + (cz - eye) * u) open = false; }
    ok(open && h.h(...c) - h.h(...t) > 4 && h.h(36, 202) - h.h(...c) > 6 && h.surf(10, 150) === 'fairway' && h.surf(-25, 190) === 'water', 'Granite Knoll (v3): uphill to a green seen from the tee, the knoll behind right, an apron short right, the stream back left'); }
  { const day = d => new Date(Date.parse(HO.MY3_FROM + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10); let bad = 0; const seen = new Set();
    for (let d = -21; d < 42; d++) for (const m of ['daily', 'weekend']) { const ids = RU.round(day(d), m).holes.map(id => id.split('@')[0]); if (d < 0 ? ids.includes('my2v3') : ids.includes('my2v2')) bad++; ids.forEach(id => seen.add(id)); }
    ok(HO.SPECS.find(s => s.id === 'my2v2').retired === 'my2v3' && new Date(HO.MY3_FROM + 'T00:00:00Z').getUTCDay() === 1 && HO.MY3_FROM > HO.MY2_FROM && !bad && seen.has('my2v2') && seen.has('my2v3'),
      `Granite Knoll: my2v2 before ${HO.MY3_FROM}, my2v3 from it (${bad} wrong rounds)`); }
  { const h = H('my3v2'); ok(h.h(-60, 362) - h.h(-60, 352) > 8 && h.h(40, 400) - h.h(40, 350) > 8, 'Ramparts: a sheer rock band on the left, a ramp on the right'); let mx = 0; for (let y = 340; y < 400; y++) mx = Math.max(mx, Math.abs(h.grad(40, y)[1])); ok(mx < .45, 'Ramparts: the ramp can be walked (' + mx.toFixed(2) + ')'); }
  { const h = H('my6v2'); ok(h.surf(0, 270) === 'water' && h.h(...h.cup) - h.h(0, 270) > 18 && h.h(...h.tee) - h.h(0, 270) > 50, 'The Vale: down into the valley, over the river, up the far side'); }
  { const h = H('my7v2'); ok(h.h(-12, 200) - h.h(12, 200) > 1.2 && h.h(-20, 300) - h.h(4, 300) > 1.2, `Hillside: the fairway falls to the right all the way (${(h.h(-12, 200) - h.h(12, 200)).toFixed(1)} m over 24 m)`); }
  { const h = H('my8v2'); ok(h.h(...h.tee) - h.h(...h.cup) > 55 && h.spec.exposure >= 1.5, 'Pulpit: the drop shot, 55 m or more'); }
  { const h = H('my9v2'); ok(h.h(...h.tee) - h.h(...h.cup) > 80, 'Couloir: 80 m or more down to the green'); } });

// v10 (2026-12-01): Augusta National and The Lakes, real-world-traced back nines, join the ranked pools from REAL_FROM (Monday 2026-12-07)
T('v10 real courses', () => {
  const H = id => HO.hole(id), AU = HO.SPECS.filter(s => s.course === 'augusta'), LK = HO.SPECS.filter(s => s.course === 'lakes');
  ok(AU.length === 9 && AU.every(s => !s.retired) && AU.map(s => s.par).join('') === '443545344' && AU.reduce((n, s) => n + s.par, 0) === 36, 'Augusta National: nine holes, par 36 (4-4-3-5-4-5-3-4-4)');
  ok(LK.length === 9 && LK.every(s => !s.retired) && LK.map(s => s.par).join('') === '454453453' && LK.reduce((n, s) => n + s.par, 0) === 37, 'The Lakes: nine holes, par 37 (4-5-4-4-5-3-4-5-3, the real Eastlakes back nine)');
  ok(AU.map(s => s.id).join() === 'au1,au2,au3,au4,au5,au6,au7,au8,au9' && LK.map(s => s.id).join() === 'lk1,lk2,lk3,lk4,lk5,lk6,lk7,lk8,lk9', 'ids au1-au9 and lk1-lk9 in course order');
  ok(AU.every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)) && LK.every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)), 'every new hole has its own name');
  ok(AU.map(s => s.name).join() === 'Camellia,White Dogwood,Golden Bell,Azalea,Chinese Fir,Firethorn,Redbud,Nandina,Holly', 'Augusta keeps the official back-nine names');
  ok(!(AU.find(s => s.id === 'au5').layers || []).some(L => L.s === 'bunker'), 'Chinese Fir has no bunkers, as on the real hole');
  ok(AU.filter(s => s.relief).map(s => s.id).join() === 'au1,au2,au4,au6,au9', 'relief is on the dramatic Augusta elevation holes');
  ok(LK.every(s => (s.exposure || 1) >= 1.2), 'The Lakes play in a stronger Botany Bay wind');
  ok(HO.REAL_FROM === '2026-12-07' && new Date(HO.REAL_FROM + 'T00:00:00Z').getUTCDay() === 1 && HO.REAL_FROM > HO.MY3_FROM, 'the new pool starts on Monday 2026-12-07, after Granite Knoll');
  const P36 = HO.POOLS.find(p => p.from === HO.MY3_FROM).ids, P54 = HO.POOLS.find(p => p.from === HO.REAL_FROM).ids;
  ok(P36.length === 36 && P54.length === 90 && P54.slice(0, 36).join() === P36.join() && AU.every(s => P54.includes(s.id)) && LK.every(s => P54.includes(s.id)), 'the REAL_FROM pool is POOL36B plus the 36 real-course holes (both nines of each) and Pebble Beach; the 36-hole pool is unchanged'); // v10c: 72 with the front nines; v11: 90 with Pebble Beach
  const day = d => new Date(Date.parse(HO.REAL_FROM + 'T00:00:00Z') + d * 864e5).toISOString().slice(0, 10); let before = 0, after = 0; const seen = new Set();
  const isNew = id => /^(au|lk)f?\d$/.test(id) || /^pbf?\d$/.test(id);
  for (let d = -28; d < 56; d++) for (const m of ['daily', 'weekend']) { const ids = RU.round(day(d), m).holes.map(id => id.split('@')[0]);
    if (d < 0 && ids.some(isNew)) before++; if (d >= 0) ids.filter(isNew).forEach(id => seen.add(id)); }
  ok(!before && AU.every(s => seen.has(s.id)) && LK.every(s => seen.has(s.id)), `days before ${HO.REAL_FROM} keep the 36-hole pool, days from it draw all eighteen new holes (${before} mixed rounds, ${seen.size} new holes seen in 56 days)`);
  // a few of the real-world landmarks, so a redesign cannot quietly drop them
  { const h = H('au3'), c = h.cup; ok([18, 21, 24, 27].some(d => h.surf(c[0], c[1] - d) === 'water'), "Golden Bell: Rae's Creek sits in front of the green"); }
  { const h = H('au6'); const g = h.cup; ok(['water', 'hazard'].includes(h.surf(g[0], g[1] - 28)) || h.surf(g[0], g[1] - 22) === 'water' || h.surf(g[0] - 4, g[1] - 25) === 'water', 'Firethorn: a pond fronts the green'); }
  { const h = H('au7'); ok(h.surf(0, 80) === 'water' || h.surf(0, 90) === 'water' || h.surf(2, 100) === 'water', 'Redbud: a full carry over water'); }
  // swing-augusta-r2: every Augusta hole is the Masters card x AUG_K (0.83, Scout's clubs against a tour player's; par 5s 0.90), the green complex carried through whole
  { const A = HO.SPECS.filter(s => /^auf?\d$/.test(s.id)), off = A.filter(s => !s.real || Math.abs(HO.hole(s.id).length / (s.real * .9144 * (s.par === 5 ? .9 : .83)) - 1) > .03);
    ok(A.length === 18 && !off.length, 'Augusta plays the Masters card club for club: ' + (off.map(s => `${s.id} ${HO.hole(s.id).length} m for ${s.real} yd`).join(', ') || 'all 18 within 3%'));
    const L = id => HO.hole(id).length; ok(L('au3') < L('au7') && L('au7') < L('auf6') && L('auf6') < L('auf4'), 'the par 3s keep the real order: 12 shortest, then 16, 6 and the long 4th');
    ok(L('au4') < L('au6') && L('au6') < L('auf2') && L('auf8') < L('auf2'), 'the par 5s keep the real order: 13 shortest, 2 the longest');
    { const h = H('au3'), g = h.spec.green; ok(g.a > .25 && g.ry < g.rx / 2, "Golden Bell: a long, shallow green set on the diagonal"); }
    { const h = H('au7'), c = h.cup; ok(h.h(c[0] + 8, c[1]) - h.h(c[0] - 8, c[1]) > .1 && h.surf(c[0] - 24, c[1] - 30) === 'water', 'Redbud: the green falls right to left toward the pond up the left'); }
    { const A9 = A.filter(s => s.course === 'augusta' && s.layers.some(L => L.s === 'waste')); ok(A9.length >= 6, 'pine straw under the back-nine pines (' + A9.map(s => s.id).join() + ')'); } }
  { const h = H('lk2'); ok((LK.find(s => s.id === 'lk2').layers || []).some(L => L.s === 'water'), 'Botany Lake: the signature dogleg wraps around the lake'); }
  { const h = H('lk9'); ok((LK.find(s => s.id === 'lk9').layers || []).some(L => L.s === 'water'), 'Kingfisher: water guards the closing par 3'); }
});
// v10c (2026-12-02): the front nines of Augusta National and The Lakes (holes 1-9), OSM-traced, Augusta's heights from the USGS 3DEP 1 m DEM, in the REAL_FROM pool
T('v10c real front nines', () => {
  const H = id => HO.hole(id), AF = HO.SPECS.filter(s => s.course === 'augusta_front'), LF = HO.SPECS.filter(s => s.course === 'lakes_front'), P = HO.POOLS.find(p => p.from === HO.REAL_FROM).ids;
  ok(AF.length === 9 && AF.every(s => !s.retired) && AF.map(s => s.par).join('') === '454343454' && AF.reduce((n, s) => n + s.par, 0) === 36, 'Augusta National front nine: par 36 (4-5-4-3-4-3-4-5-4)');
  ok(LF.length === 9 && LF.every(s => !s.retired) && LF.map(s => s.par).join('') === '444444353' && LF.reduce((n, s) => n + s.par, 0) === 35, 'The Lakes front nine: par 35 (4-4-4-4-4-4-3-5-3)');
  ok(AF.map(s => s.id).join() === 'auf1,auf2,auf3,auf4,auf5,auf6,auf7,auf8,auf9' && LF.map(s => s.id).join() === 'lkf1,lkf2,lkf3,lkf4,lkf5,lkf6,lkf7,lkf8,lkf9', 'ids auf1-auf9 and lkf1-lkf9 in course order');
  ok(AF.map(s => s.name).join() === 'Tea Olive,Pink Dogwood,Flowering Peach,Flowering Crab Apple,Magnolia,Juniper,Pampas,Yellow Jasmine,Carolina Cherry', 'Augusta keeps the official front-nine names');
  ok([...AF, ...LF].every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)), 'every front-nine hole has its own name');
  ok(AF.filter(s => s.relief).map(s => s.id).join() === 'auf1,auf2,auf4,auf6,auf8,auf9' && AF.every(s => s.green.speed === 'fast') && LF.every(s => s.green.speed === 'medium'), 'relief on the big Augusta elevation holes; fast greens at Augusta, medium at The Lakes');
  ok(LF.every(s => (s.exposure || 1) >= 1.25), 'The Lakes front nine plays in the Botany Bay wind');
  ok([...AF, ...LF].every(s => P.includes(s.id)), 'all eighteen front-nine holes are in the REAL_FROM pool');
  // the USGS 1 m DEM sections: Pink Dogwood falls, Yellow Jasmine climbs, Flowering Crab Apple and Juniper drop from high tees, Carolina Cherry climbs to the green
  const dz = id => { const h = H(id); return h.h(...h.cup) - h.h(...h.tee); };
  ok(dz('auf2') < -20 && dz('auf8') > 14 && dz('auf4') < -6 && dz('auf6') < -5, `the real Augusta relief survives (auf2 ${dz('auf2').toFixed(1)}, auf8 ${dz('auf8').toFixed(1)}, auf4 ${dz('auf4').toFixed(1)}, auf6 ${dz('auf6').toFixed(1)} m)`);
  { const h = H('auf9'); ok(h.h(...h.cup) - h.h(-30, 290) > 4, 'Carolina Cherry: a steep climb to the green'); }
  ok(!(AF.find(s => s.id === 'auf8').layers || []).some(L => L.s === 'bunker' && Math.hypot(L.x - 29, L.y - 463) < 40), 'Yellow Jasmine: no bunker at the green, mounds instead');
  { const h = H('lkf1'); ok([[-34, 40], [-46, 100]].some(([x, y]) => h.surf(x, y) === 'water'), 'Millpond: the lake runs down the left of the drive'); }
  ok((LF.find(s => s.id === 'lkf8').layers || []).some(L => L.s === 'water') && (LF.find(s => s.id === 'lkf8').layers || []).filter(L => L.s === 'waste').length >= 3, 'Serpentine: a pond one side, sandy waste the other');
  ok(LF.slice(1, 7).every(s => s.layers.some(L => L.s === 'waste') && s.layers.filter(L => L.s === 'bunker').length >= 3), 'holes 2-7 at The Lakes have sandy waste and sandbelt bunkering');
});
// v11 (2026-12-02): Pebble Beach Golf Links, all 18 holes from OSM (holes, greens, bunkers, the coastline and Carmel beach) and the USGS 3DEP 1 m DEM;
// the Pacific is a polygon water layer with a cliff at its edge (bulk), in the REAL_FROM pool
T('v11 Pebble Beach', () => {
  const H = id => HO.hole(id), PF = HO.SPECS.filter(s => s.course === 'pebble_front'), PB = HO.SPECS.filter(s => s.course === 'pebble'), ALL = [...PF, ...PB], P = HO.POOLS.find(p => p.from === HO.REAL_FROM).ids;
  ok(PF.length === 9 && PF.map(s => s.par).join('') === '454435344' && PB.length === 9 && PB.map(s => s.par).join('') === '443454435' && ALL.reduce((n, s) => n + s.par, 0) === 72, 'Pebble Beach: par 36 out (4-5-4-4-3-5-3-4-4), 36 in (4-4-3-4-5-4-4-3-5)');
  ok(PF.map(s => s.id).join() === 'pbf1,pbf2,pbf3,pbf4,pbf5,pbf6,pbf7,pbf8,pbf9' && PB.map(s => s.id).join() === 'pb1,pb2,pb3,pb4,pb5,pb6,pb7,pb8,pb9', 'ids pbf1-pbf9 and pb1-pb9 in course order');
  ok(ALL.every(s => !s.retired && P.includes(s.id)) && ALL.every(s => !HO.SPECS.some(o => o !== s && o.name === s.name)), 'all eighteen in the REAL_FROM pool, each with its own name');
  const sea = s => s.layers.filter(L => L.s === 'water' && L.poly), coast = ['pbf4', 'pbf5', 'pbf6', 'pbf7', 'pbf8', 'pbf9', 'pb1', 'pb8', 'pb9'];
  ok(coast.every(id => sea(ALL.find(s => s.id === id)).length && ALL.find(s => s.id === id).relief), 'the Pacific (a polygon sea, level -1) on 4-10, 17 and 18, with the relief rules');
  ok(['pb3', 'pb4', 'pb5', 'pb6'].every(id => !sea(ALL.find(s => s.id === id)).length), 'holes 12-15 are inland');
  const wet = (h, x, y) => h.surf(x, y) === 'water';
  { const h = H('pbf7'), c = h.cup; let n = 0; for (let a = 0; a < 360; a += 45) { let d = 0; while (d < 52 && !wet(h, c[0] + Math.sin(a * Math.PI / 180) * d, c[1] + Math.cos(a * Math.PI / 180) * d)) d += 2; if (d < 52) n++; } ok(n >= 4, `Pacific Drop: the sea within 50 m of the green on ${n} of 8 bearings (behind, right and left)`); ok(h.h(...h.tee) - h.h(...c) > 6, 'Pacific Drop plays downhill to the point'); }
  { const h = H('pbf8'), c = h.cup; ok(h.h(...c) > 14, `Chasm: the green ${h.h(...c).toFixed(1)} m above the sea`); let w = 0; for (let t = .55; t < .95; t += .05) if (wet(h, c[0] * t + 18, c[1] * t)) w++; ok(w >= 1, 'Chasm: the sea cuts in right of the line to the green'); }
  { const h = H('pb9'); let w = 0; for (let y = 60; y < 380; y += 20) { let x = -20; while (x > -200 && !wet(h, x - (y > 220 ? (y - 220) * .45 : 0), y)) x -= 4; if (x > -200) w++; } ok(w >= 14, `Seawall: Carmel Bay down the left (${w} of 16 stations)`); ok(h.trees.some(t => Math.hypot(t[0] - 16, t[1] - 214) < 1), 'Seawall: the lone cypress in the fairway'); }
  { const h = H('pbf6'); ok(h.h(...h.cup) - h.h(110, 300) > 8 || wet(h, 110, 300), 'Arrowhead Point: the green up on the point above the sea'); }
  // water: every shot that finds the Pacific drops on dry, playable ground (never on the cliff face) and every hole has dry ground to play to
  let n = 0, bad = 0; const ex = [];
  for (const s of ALL) { const h = H(s.id); for (const L of sea(s)) { const V = L.poly.filter(q => h.inBounds(q[0], q[1]) && q[1] > 40); for (let i = 0; i < Math.min(18, V.length); i++) { const q = V[Math.floor(i * V.length / Math.min(18, V.length))], from = [h.tee[0] + (i % 3 - 1) * 3, h.tee[1] + (i % 4)];
      const d = Math.hypot(q[0] - from[0], q[1] - from[1]), c = SIM.suggest(Math.min(240, d * (1.02 + (i % 5) * .04)), 'fairway'), r = SIM.shoot(h, from, Math.atan2(q[0] - from[0], q[1] - from[1]) * 180 / Math.PI + (i % 7 - 3) * .5, c, 1, 0, 0, [0, 0], { still: true, lie: 'tee' });
      if (!r.water) continue; n++; const g = h.grad(r.drop[0], r.drop[1]); if (Math.hypot(g[0], g[1]) > .45 || wet(h, r.drop[0], r.drop[1]) || !h.inBounds(r.drop[0], r.drop[1])) { bad++; if (ex.length < 3) ex.push(s.id + ' ' + r.drop.map(v => v.toFixed(1))); } } } }
  ok(n >= 40 && !bad, `Pebble Beach water drops are on dry, gentle ground (${n} drops, ${bad} bad) ${ex.join('; ')}`);
  ok(ALL.every(s => { const h = H(s.id); return !wet(h, ...h.tee) && h.surf(...h.cup) === 'green' && !s.layers.some(L => L.s === 'bunker' && h.green && Math.hypot(L.x - h.cup[0], L.y - h.cup[1]) < 4); }), 'every tee and green is dry; no bunker on a pin');
});
T('determinism', () => { const R = RU.round('2026-10-26'), id = R.holes[1], s = RU.start(id), e = { hole: 2, a: 150, p: 900, sx: 3, sy: -2, club: 'D', ms: 300 };
  const a = RU.stroke(R, id, s, e), b = RU.stroke(R, id, s, e); ok(JSON.stringify(a.ball) === JSON.stringify(b.ball), 'same stroke, same ball'); });
T('round picks', () => { const R = RU.round('2026-10-26'); ok(R.holes.length === 3 && R.holes.map(id => HO.hole(id).par).join() === '3,4,5', 'daily 3,4,5');
  ok(RU.round('2026-10-26', 'weekend').holes.length === 9, 'weekend 9'); const set = new Set(); for (let d = 1; d <= 28; d++) set.add(RU.round(`2026-11-${String(d).padStart(2, '0')}`).holes.join()); ok(set.size > 8, 'days vary ' + set.size); });
T('pick up and penalties', () => { const R = RU.round('2026-10-26'), id = R.holes[0]; let s = RU.start(id), n = 0; while (!s.done && n < 30) s = RU.stroke(R, id, s, { hole: 1, a: 9000, p: 50, sx: 0, sy: 0, club: 'SW', ms: 300 }), n++;
  ok(s.done && s.strokes === HO.hole(id).par + 4 && s.picked, 'pick up at par plus 4'); });
T('pack and replay', () => { const R = RU.round('2026-10-27'), log = []; for (const [k, id] of R.holes.entries()) { const r = SO.playHole(R, id, 'stock', 1, 3); r.log.forEach(({ plan, ...e }) => log.push({ tick: log.length, type: 'stroke', ...e, hole: k + 1 })); }
  const rec = { key: R.key, mode: 'daily', ...RU.recordFrom(R, log) }; ok(!rec.abandoned, 'solver log completes');
  const u = RU.unpack(RU.pack({ key: R.key, mode: 'daily', inputs: log })); ok(JSON.stringify(RU.recordFrom(R, u.inputs).strokes) === JSON.stringify(rec.strokes), 'challenge link round trip');
  ok(REP.replay(rec, log).matched, 'server replay matches'); const fake = { ...rec, strokes: rec.strokes.map(v => v - 1), total: rec.total - 3, toPar: rec.toPar - 3 }; ok(!REP.replay(fake, log).matched, 'server replay rejects a fake card');
  ok(!REP.replay(rec, log.map(e => ({ ...e, p: 5000 }))).matched, 'server replay rejects bad numbers'); });
const SW = require('./swing.js');
T('skill controls: resolve', () => { const F = { slope: { up: 0, side: 0 } }, base = { c: 'swing', p: 900, sx: 0, sy: 0, path: 0, wob: 0 }, r = o => SW.resolve({ ...base, ...o }, o.slope || F.slope);
  const h = HO.hole('narrows'), sh = (o, lie = 'fairway') => { const k = r(o); return SIM.shoot(h, h.tee, 0, '7i', k.p, k.sx, k.sy, [0, 0], { lie, acc: k.acc, ms: 900 }); };
  ok(sh({}).carry > sh({ wob: 70 }).carry + 8, 'a smooth swing carries further than a wobbly one');
  ok(r({ wob: 0 }).q === 1 && r({ wob: 70 }).q < .2, 'smooth = flush, wobble = mishit');
  ok(sh({ path: 15 }).end[0] < sh({}).end[0] - 3, 'in-to-out path draws (finishes left)'); ok(sh({ path: -15 }).end[0] > sh({}).end[0] + 3, 'out-to-in path fades (finishes right)');
  ok(Math.abs(r({ sx: -6, path: 12 }).sx) > Math.abs(r({ sx: -6 }).sx), 'pad and path agreeing give more shape');
  const fight = r({ sx: 6, path: 15 }); ok(fight.fight > 0 && fight.pmul < .95 && fight.acc > 1, 'pad and path fighting are weak and squirty');
  ok(r({ slope: { up: .08, side: 0 } }).sy > 2 && r({ slope: { up: -.08, side: 0 } }).sy < -2, 'uphill lies add loft, downhill takes it off');
  ok(r({ slope: { up: 0, side: .08 } }).sx < -.5 && r({ slope: { up: 0, side: -.08 } }).sx > .5, 'ball above feet draws, below fades');
  ok(r({ wob: 30, slope: { up: .1, side: 0 } }).q < r({ wob: 30 }).q, 'a slope makes clean contact harder');
  const P = SW.resolve({ c: 'push', p: 400, sx: 5, sy: 5, path: 9, wob: 50 }, F.slope); ok(P.p === .4 && P.sx === 0 && P.acc === 0, 'a putt push is pace only');
  ok(SW.kindFor('D') === 'swing' && SW.kindFor('5i') === 'swing' && SW.kindFor('PW') === 'flick' && SW.kindFor('SW') === 'flick' && SW.kindFor('P') === 'push', 'gesture by club'); });
T('skill controls: gestures', () => { const full = 160, mk = (f, n, t0, t1) => Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return [...f(k), t0 + (t1 - t0) * k]; });
  const swing = (bend, jit = 0, down = 120) => [...mk(k => [200, 500 + k * 120], 12, 0, 500), ...mk(k => [200 + Math.sin(k * Math.PI) * bend + (k > 0 && k < 1 ? (Math.round(k * 13) % 2 ? 1 : -1) * jit : 0), 620 - k * 280], 14, 520, 520 + down)];
  const a = SW.features(swing(0), 'swing', full); ok(a.c === 'swing' && Math.abs(a.p - 750) < 5 && Math.abs(a.path) <= 2 && a.wob < 12, 'a straight smooth swing: power from the backswing, square, smooth ' + JSON.stringify([a.p, a.path, a.wob]));
  const io = SW.features(swing(40), 'swing', full), oi = SW.features(swing(-40), 'swing', full); ok(oi.path < -4, 'a swing moving left through the ball is out-to-in ' + oi.path); ok(io.path > 4, 'a swing moving right through the ball is in-to-out ' + io.path);
  const w = SW.features(swing(0, 12), 'swing', full); ok(w.wob > a.wob + 15, 'a wobbly swing reads as wobble ' + w.wob);
  ok(SW.features(mk(k => [200, 500 + k * 100], 8, 0, 300), 'swing', full).err === 'through', 'a swing must go through the ball');
  const f1 = SW.features(mk(k => [200, 600 - k * 80], 6, 0, 100), 'flick', full), f2 = SW.features(mk(k => [200, 600 - k * 80], 6, 0, 50), 'flick', full); ok(f2.p > f1.p * 1.6, 'a faster flick goes further');
  const p1 = SW.features(mk(k => [200, 600 - k * 60], 8, 0, 300), 'push', full); ok(p1.c === 'push' && p1.p > 0 && p1.p < 1000, 'a putt push gives pace ' + p1.p); });
T('skill controls: log, precision and replay', () => { const R = RU.round('2026-10-27'), log = []; for (const [k, id] of R.holes.entries()) { const r = SO.playHole(R, id, 'stock', 1, 3, true);
    r.log.forEach(({ plan, ...e }) => { if (e.club !== 'P') { e.tx = Math.round(HO.hole(id).cup[0] * 10); e.ty = Math.round(HO.hole(id).cup[1] * 10); } log.push({ tick: log.length, type: 'stroke', ...e, hole: k + 1 }); }); }
  ok(log.every(e => e.c), 'the solver plays with the new controls'); const rec = { key: R.key, mode: 'daily', ...RU.recordFrom(R, log) }; ok(!rec.abandoned, 'a new-controls round completes ' + rec.strokes);
  ok(rec.precision && rec.precision.shots > 0 && rec.precision.avg >= 0, 'landing precision is scored ' + JSON.stringify(rec.precision));
  const u = RU.unpack(RU.pack({ key: R.key, mode: 'daily', inputs: log })); const canon = L => JSON.stringify(L.map(({ tick, ...e }) => Object.keys(e).sort().map(k => [k, e[k]]))); ok(canon(u.inputs) === canon(log), 'challenge link keeps the gesture fields');
  ok(REP.replay(rec, log).matched, 'server replay matches a new-controls round'); ok(!REP.replay(rec, log.map(e => ({ ...e, wob: 500 }))).matched, 'server replay rejects bad gesture numbers');
  ok(!REP.replay(rec, log.map(e => ({ ...e, wob: 90 }))).matched, 'server replay notices a changed swing');
  const mixed = log.map((e, i) => i % 2 ? (({ c, path, wob, tx, ty, ...o }) => o)(e) : e); ok(REP.replay({ key: R.key, mode: 'daily', ...RU.recordFrom(R, mixed) }, mixed).matched, 'classic and new strokes can mix in one log'); });
T('v3h clubs and strike', () => {
  const F = { h: () => 0, surf: () => 'fairway', grad: () => [0, 0], normal: () => [0, 0, 1], treesNear: () => [], inBounds: () => true, inCup: () => false, cup: [0, 1e6], green: { speed: 10 } };
  const sh = (c, p, sx, sy, o, b = 0) => SIM.shoot(F, [b, 0], 0, c, p, sx, sy, [0, 0], { lie: 'fairway', ...o }), rows = [];
  for (const c of SIM.CLUBS) { if (!c.carry) continue; const r = sh(c, 1, 0, 0, { still: true }), L = r.launch;
    rows.push(`${c.id.padEnd(3)} carry ${r.carry.toFixed(0)}/${c.carry} apex ${r.apex.toFixed(1)}/${c.apex} land ${r.land.toFixed(0)}/${c.land} spin ${L.rpm.toFixed(0)}/${c.rpm} launch ${L.la.toFixed(1)}/${c.la} ball ${(L.v / .44704).toFixed(0)}/${c.bs}mph total ${Math.hypot(...r.end).toFixed(0)}`);
    ok(Math.abs(r.carry / c.carry - 1) < .05, c.id + ' flush carry within 5% of the table');
    const at = c.id === '5i' ? .2 : c.id === '4i' || c.id === '6i' ? .1 : .05; ok(Math.abs(r.apex / c.apex - 1) < at, c.id + ' apex within ' + at * 100 + '%'); // 5i: the table's 21 m apex cannot coexist with 112 mph and a 45 deg landing; landing wins (v4)
    ok(Math.abs(r.land - c.land) < c.land * .1, c.id + ' descent within 10% (' + r.land.toFixed(1) + ')');
    ok(Math.abs(L.rpm / c.rpm - 1) < .01 && Math.abs(L.la - c.la) < .1, c.id + ' flush launch and spin match the table');
    for (const f of [.3, .5, .75]) ok(Math.abs(sh(c, f, 0, 0, { still: true }).carry / (f * c.carry) - 1) < .02, c.id + ' power is linear at ' + f);
    // mishit dispersion: an average swing (q .8) vs a clean one (q 1)
    const disp = q => { const a = []; for (let i = 0; i < 60; i++) { const r = sh(c, 1, 0, 0, { strike: { q, path: 0, fight: 0 }, still: false }, i * .173); a.push([r.carry, r.end[0] - i * .173, r.launch.out]); } const m = a.reduce((s, v) => s + v[0], 0) / a.length;
      return { m, sd: Math.sqrt(a.reduce((s, v) => s + (v[0] - m) ** 2, 0) / a.length), side: Math.sqrt(a.reduce((s, v) => s + v[1] ** 2, 0) / a.length), bad: a.filter(v => /fat|thin|top|shank/.test(v[2])).length / a.length }; };
    const d1 = disp(1), d8 = disp(.8); rows.push(`    clean: carry ${d1.m.toFixed(0)}±${d1.sd.toFixed(1)} side ${d1.side.toFixed(1)}m · average (q .8): ${d8.m.toFixed(0)}±${d8.sd.toFixed(1)} side ${d8.side.toFixed(1)}m mishits ${(d8.bad * 100).toFixed(0)}%`);
    ok(d1.sd < c.carry * .04 && d1.bad === 0, c.id + ' clean strikes are tight'); ok(d8.m < d1.m && d8.sd > d1.sd && d8.bad > 0 && d8.bad < .4, c.id + ' poorer strikes lose distance and spray'); }
  console.log(rows.join('\n'));
  const s7 = (sx, path) => SIM.strike(SIM.CLUBS.find(c => c.id === '7i'), 1, sx, 0, 'fairway', { q: 1, path, fight: 0 }, 1, false);
  const dr = s7(-5, 20), fa = s7(5, -20); ok(dr.tilt > 2 && fa.tilt < -2, 'D-plane: face closed to path draws, open fades');
  ok(dr.path > 0 && dr.dir > 0 && dr.dir < dr.path, 'in-to-out draw starts right of target, between face and path');
  ok(Math.abs(s7(0, 0).dir) < 1, 'square face and path starts on line');
  const toe = SIM.CLUBS.find(c => c.id === 'D'), g = sx => SIM.strike(toe, 1, 0, 0, 'fairway', { q: 1, path: 0, fight: 0 }, 9, false); ok(g().tilt === g().tilt, 'strike is deterministic');
  const R0 = SIM.strike(SIM.CLUBS.find(c => c.id === '7i'), 1, 0, 0, 'fairway', null, 1, true), R1 = SIM.strike(SIM.CLUBS.find(c => c.id === '7i'), 1, 0, 0, 'rough', null, 1, true);
  ok(R1.rpm < R0.rpm * .6, 'rough: a flyer with less spin'); ok(R1.v < R0.v, 'rough: less ball speed');
  const hi = SIM.strike(SIM.CLUBS.find(c => c.id === '7i'), 1, 0, 6, 'fairway', null, 1, true); ok(hi.la > R0.la + 2 && hi.rpm > R0.rpm, 'more dynamic loft: higher launch, more spin');
});
T('v3i strike, landing, putter, pin, water', () => {
  const F = { h: () => 0, surf: () => 'fairway', grad: () => [0, 0], normal: () => [0, 0, 1], treesNear: () => [], inBounds: () => true, inCup: () => false, cup: [0, 1e6], green: { speed: 10 } };
  const C = id => SIM.CLUBS.find(c => c.id === id), st = (o = {}) => ({ q: 1, path: 0, fight: 0, ...o });
  // attack angle from the swing: in-to-out = shallower, so less spin loft and spin
  const io = SIM.strike(C('7i'), 1, 0, 0, 'fairway', st({ path: 20 }), 3, false), oi = SIM.strike(C('7i'), 1, 0, 0, 'fairway', st({ path: -20 }), 3, false);
  ok(io.rpm < oi.rpm, 'in-to-out swing is shallower: less spin (' + io.rpm.toFixed(0) + ' vs ' + oi.rpm.toFixed(0) + ')');
  // ball above the feet points a lofted face left; more so with a wedge than a long iron
  const ab = id => SIM.strike(C(id), 1, 0, 0, 'fairway', st({ side: .15 }), 3, false).face - SIM.strike(C(id), 1, 0, 0, 'fairway', st(), 3, false).face;
  ok(ab('SW') < -3 && ab('4i') < 0 && ab('SW') < ab('4i'), 'ball above feet: face left, more with loft (SW ' + ab('SW').toFixed(1) + ', 4i ' + ab('4i').toFixed(1) + ')');
  // mishit rate by club: long irons are harder than wedges at the same swing quality
  const rate = id => { let b = 0; for (let i = 0; i < 300; i++) if (/fat|thin|top|shank/.test(SIM.strike(C(id), 1, 0, 0, 'fairway', st({ q: .75 }), i * 1.37, false).out)) b++; return b / 300; };
  const r4 = rate('4i'), rP = rate('PW'); console.log('mishit rate at q .75: 4i ' + (r4 * 100).toFixed(0) + '%, PW ' + (rP * 100).toFixed(0) + '%'); ok(r4 > rP * 1.3, 'long irons mishit more than wedges');
  ok(C('LW').bs / C('LW').cs > 1.08 && C('SW').bs / C('SW').cs > 1.1, 'wedge smash is realistic');
  // landing: wedges check or spin back on a green, a driver releases
  const Gr = { ...F, surf: () => 'green' }, land = id => SIM.shoot(Gr, [0, 0], 0, id, 1, 0, 0, [0, 0], { still: true, lie: 'fairway' });
  const lw = land('LW'), dr = land('D'); ok(lw.end[1] - lw.carry < 0, 'LW spins back on a green'); ok(dr.end[1] - dr.carry > 20, 'driver releases');
  const fw7 = SIM.shoot(F, [0, 0], 0, '7i', 1, 0, 0, [0, 0], { still: true, lie: 'fairway' }), fwD = SIM.shoot(F, [0, 0], 0, 'D', 1, 0, 0, [0, 0], { still: true, lie: 'fairway' });
  ok(fwD.end[1] - fwD.carry > 15 && fwD.end[1] - fwD.carry < 40, 'driver rolls out 15-40 m on fairway (' + (fwD.end[1] - fwD.carry).toFixed(1) + ')'); ok(fw7.end[1] - fw7.carry < 8, '7i stops within 8 m on fairway');
  // putter: a smooth stroke is near-perfect; a shaky stroke scatters; toe strikes lose pace
  const P = (q, i) => SIM.shoot({ ...Gr, cup: [0, 1e6] }, [i * .13, 0], 0, 'P', .7, 0, 0, [0, 0], { puttMax: 12, strike: { q, path: 0, fight: 0 } });
  const sd = q => { const a = []; for (let i = 0; i < 40; i++) { const r = P(q, i); a.push([r.end[0] - i * .13, r.end[1]]); } const my = a.reduce((s, v) => s + v[1], 0) / a.length; return [Math.sqrt(a.reduce((s, v) => s + v[0] * v[0], 0) / a.length), Math.sqrt(a.reduce((s, v) => s + (v[1] - my) ** 2, 0) / a.length)]; };
  const s1 = sd(1), s5 = sd(.5); console.log('putts from ~5.9 m: smooth side ' + s1[0].toFixed(2) + ' m, pace ±' + s1[1].toFixed(2) + ' m; shaky side ' + s5[0].toFixed(2) + ' m, pace ±' + s5[1].toFixed(2) + ' m');
  ok(s1[0] < .25 && s5[0] > s1[0] * 2 && s5[1] > s1[1], 'putter scatter grows with a shaky stroke');
  // flagstick: a ball flying into the pin bounces off it
  const pinH = { ...F, cup: [0, 60], surf: () => 'green' }; let hit = null; for (let p = .6; p < .9 && !hit; p += .001) { const r = SIM.shoot(pinH, [0, 0], 0, 'SW', p, 0, 0, [0, 0], { still: true, lie: 'fairway' }); if (r.pin) hit = r; }
  ok(hit && hit.end[1] < 61, 'a shot into the flagstick drops near it');
  // water: the hazard covers the drawn water (0.6 m past the shape)
  // v3q: shapes are organic, so walk a ray out of the pond to the drawn edge (H.wE is what world.js meshes) and check the hazard flips there (the sim's surface grid is 0.5 m)
  const H = HO.hole('lakeside'), L = H.spec.layers[0], WK = H.spec.layers.map((l, k) => l.s === 'water' ? k : -1).filter(k => k >= 0), wet = (x, y) => WK.some(k => H.wE(k, x, y) < 1);
  let er = 0; for (let r = 0; r < 80 && wet(L.x, L.y - r); r += .05) er = r;
  ok(er > 5 && H.surf(L.x, L.y - er + .1) === 'water' && H.surf(L.x, L.y - er - .2) !== 'water' && [...Array(400)].every((_, i) => { const x = L.x - 60 + (i % 20) * 6.1, y = L.y - 40 + Math.floor(i / 20) * 4.1; const w = wet(x, y); return (H.surf(x, y) === 'water') === w || [[.5, 0], [-.5, 0], [0, .5], [0, -.5]].some(([a, b]) => wet(x + a, y + b) !== w); }), 'water hazard edge matches the drawn water');
});
// macro and social (career.js, Nelson 2026-12-02): Beat my score codes round-trip and reject a mangled one; the vs standing; the career's
// handicap, tiers, streak and badges
T('career', () => { const CA = require('./career.js'), ids = HO.SPECS.filter(s => s.course === 'augusta' && !s.retired).map(s => s.id), st = ids.map((_, i) => 3 + (i % 3));
  const code = CA.encode({ holes: ids, strokes: st, name: 'Alba_Tross<script>' }), back = CA.decode(code);
  ok(back && back.holes.join() === ids.join() && back.strokes.join() === st.join() && back.name === 'Alba_Trossscript' && back.total === st.reduce((a, b) => a + b, 0), 'challenge round-trip ' + JSON.stringify(back));
  ok(code.length < 120 && /^[\w-]+$/.test(code), 'challenge code is short and URL-safe: ' + code.length);
  ok(CA.decode(code.slice(0, -2) + (code.slice(-2) === 'AA' ? 'BB' : 'AA')) === null && CA.decode('nonsense') === null && CA.decode('') === null, 'a mangled code is refused');
  const amen = CA.decode(CA.encode({ holes: CA.AMEN, strokes: [4, 2, 5], name: 'Nelson', title: 'Amen Corner' })); ok(amen && amen.title === 'Amen Corner' && amen.total === 11, 'Amen Corner code');
  ok(CA.link('https://mmstudios.games/swing/?x=1#y', 'abc') === 'https://mmstudios.games/swing/?beat=abc', 'link');
  let v = CA.vs([4, 3], [5, 4, 3]); ok(v.diff === 2 && v.text === '2 UP' && !v.done, 'vs up ' + JSON.stringify(v));
  v = CA.vs([5, 4, 4], [5, 4, 3]); ok(v.diff === -1 && v.text === '1 DOWN' && v.done && v.result === 'loss', 'vs down at the end');
  v = CA.vs([5], [5, 4]); ok(v.text === 'EVEN', 'vs even');
  ok(CA.handicap([{ n: 9, par: 36, total: 40 }, { n: 9, par: 36, total: 38 }]) === null, 'no handicap before 3 rounds');
  const hc = CA.handicap([{ n: 9, par: 36, total: 40 }, { n: 9, par: 36, total: 38 }, { n: 9, par: 36, total: 37 }, { n: 3, par: 12, total: 11 }, { n: 9, par: 36, total: 45 }]); ok(hc === -2, 'handicap best 40% scaled to 18: ' + hc);
  ok(CA.tierOf(-10).name === 'Legend' && CA.tierOf(-5).name === 'Tour' && CA.tierOf(-2).name === 'Club Pro' && CA.tierOf(0).name === 'Scratch' && CA.tierOf(30).name === 'Rookie' && CA.tierOf(null).name === 'Unranked', 'tiers');
  const hs = ids.map(id => ({ id, par: HO.SPECS.find(s => s.id === id).par })); let c = CA.blank();
  let r = CA.record(c, { day: '2026-12-01', mode: 'course', course: 'augusta', holes: hs, strokes: hs.map((h, i) => i === 1 ? h.par - 1 : i === 2 ? 1 : h.par), picked: hs.map(() => false), allCourses: ['augusta'] });
  const got = r.fresh.map(b => b.id).sort().join(); ok(got === 'ace,amen,birdie,bogeyfree,collector,eagle,under9', 'badges ' + got);
  r = CA.record(r.career, { day: '2026-12-02', mode: 'daily', holes: hs.slice(0, 3), strokes: [9, 9, 9], allCourses: ['augusta'], vs: 'win' }); ok(r.streak === 2 && r.fresh.map(b => b.id).join() === 'giant' && r.career.wins === 1, 'streak and giant killer');
  r = CA.record(r.career, { day: '2026-12-05', mode: 'daily', holes: hs.slice(0, 3), strokes: [4, 4, 4], allCourses: ['augusta'] }); ok(r.streak === 1 && r.career.streak.best === 2 && r.hcp.after != null, 'a gap restarts the streak');
  ok(CA.streakNow(r.career, '2026-12-06') === 1 && CA.streakNow(r.career, '2026-12-08') === 0, 'streak now');
  const pk = CA.record(CA.blank(), { day: '2026-12-01', mode: 'course', holes: hs, strokes: hs.map(h => h.par), picked: hs.map((_, i) => i === 0), allCourses: [] }); ok(!pk.fresh.some(b => b.id === 'bogeyfree'), 'a picked-up hole is not bogey-free'); });
if (!quick) T('solver (new controls)', () => { const out = []; for (const s of SOLVE()) { const f = []; for (const k of ['2026-10-26', '2026-10-31']) f.push(SO.playHole(RU.round(k), s.id, 'full', 1, 1, true).strokes);
    const avg = f.reduce((a, b) => a + b, 0) / f.length; out.push(`${s.id} ${avg.toFixed(1)}`); ok(avg <= s.par + 2, s.id + ' new controls: a good player still scores (' + avg + ')'); } console.log('new controls: ' + out.join(' · ')); });
if (!quick) T('solver', () => { const keys = ['2026-10-26', '2026-10-28', '2026-10-31', '2026-11-02'], out = [];
  for (const s of SOLVE()) { const f = []; for (const k of keys) for (let sd = 1; sd <= 4; sd++) f.push(SO.playHole(RU.round(k), s.id, 'full', 1, sd).strokes);
    const avg = f.reduce((a, b) => a + b, 0) / f.length, bird = f.filter(v => v < s.par).length; out.push(`${s.id} par ${s.par} avg ${avg.toFixed(2)} birdies ${bird}/${f.length}`);
    ok(avg <= s.par + 1.2, s.id + ' a good player makes about par (' + avg.toFixed(2) + ')'); /* v5: slower greens make the solver's short-par-3 birdie putts drop a bit more (hp5 2.50 -> 2.38) */ ok(avg >= s.par - (s.par === 3 ? .7 : .6), s.id + ' not too easy (' + avg.toFixed(2) + ')'); }
  console.log(out.join('\n')); });
T('bounce budget per surface', () => { const mk = s => ({ h: () => 0, surf: () => s, treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] });
  for (const c of ['SW', '9i', '7i', 'D']) { const L = s => SIM.shoot(mk(s), [0, 0], 0, c, 1, 0, 0, [0, 0], { still: 1, lie: 'fairway' });
    ok(L('green').landings.length <= 2, c + ' green: at most one hop'); ok(L('fairway').landings.length <= 3, c + ' fairway: 1-2 bounces');
    ok(L('rough').landings.length === 1, c + ' rough: dies'); const b = L('bunker'); ok(b.landings.length === 1 && b.end[1] - b.carry < .5, c + ' bunker plugs'); }
  const rip = { ...mk('fairway'), normal: (x, y) => { const gx = Math.sin(x * 9) * .2, gy = Math.cos(y * 7) * .2, l = Math.hypot(gx, gy, 1); return [-gx / l, -gy / l, 1 / l]; } };
  ok(SIM.shoot(rip, [0, 0], 0, '7i', 1, 0, 0, [0, 0], { still: 1, lie: 'fairway' }).landings.length <= 3, 'rippled ground does not cause micro-hops');
  const pt = SIM.shoot(mk('green'), [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 10 }); ok(pt.landings.length === 0 && pt.trace.every(p => p[2] === 0), 'putts roll, never hop'); });
// v3g: putting green physics (stimp ~10, speed-dependent capture, lip-outs)
T('v3g cup', () => { const S = require('./sim.js'), mk = cup => ({ h: () => 0, surf: () => 'green', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup, green: { speed: 'normal' } });
  const putt = (e, v, o = {}) => { const H = mk([0, 0]), mu = S.greenMu(H), v0 = Math.sqrt(v * v + 2 * mu * 9.81 * 2), p = Math.sqrt(v0 * v0 / (2 * mu * 9.81) / 12); return S.shoot(H, [e, -2], 0, 'P', p, 0, 0, [0, 0], { puttMax: 12, ...o }); };
  { const H = mk([0, 1e9]), mu = S.greenMu(H), p = Math.sqrt(1.83 ** 2 / (2 * mu * 9.81) / 12), ft = S.shoot(H, [0, 0], 0, 'P', p, 0, 0, [0, 0], { puttMax: 12 }).end[1] * 3.28; ok(ft > 9 && ft < 11.5, 'stimp about 10 (' + ft.toFixed(1) + ')'); }
  ok(putt(0, .6).holed, 'a dying putt in the middle drops'); ok(!putt(0, 2.2, { noPin: true }).holed, 'a charged putt does not drop (pin out)');
  ok(putt(.04, 1.4).lip, 'a firm edge putt lips out'); ok(!putt(.13, .5).holed, 'a putt outside the cup misses'); });
T('cup: true scale, no attraction, geometric capture', () => { const S = require('./sim.js');
  ok(S.RC === .054 && S.RB === .02134, 'the cup is 108 mm and the ball 42.67 mm, the same in the sim and on screen');
  const mk = () => ({ h: () => 0, surf: () => 'green', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 0], green: { speed: 'normal' } });
  const H = mk(), mu = S.greenMu(H), putt = (e, v, o = {}) => { const v0 = Math.sqrt(v * v + 2 * mu * 9.81 * 3), p = Math.sqrt(v0 * v0 / (2 * mu * 9.81) / 12); return S.shoot(H, [e, -3], 0, 'P', p, 0, 0, [0, 0], { puttMax: 12, noPin: true, ...o }); };
  // speed only ever falls on the way to the cup (no funnel, no grab), from the timed trace
  for (const [e, v] of [[0, .4], [.03, .8], [.05, 1.2], [.07, .6], [0, 2.2]]) { const tr = putt(e, v).trace; let mono = true, last = 1e9;
    for (let i = 2; i < tr.length; i++) { const a = tr[i - 1], b = tr[i], dt = b[3] - a[3]; if (dt <= 0 || Math.hypot(b[0], b[1]) < .06 || Math.hypot(a[0], a[1]) < .06) continue; const sp = Math.hypot(b[0] - a[0], b[1] - a[1]) / dt; if (sp > last * 1.001 + 1e-6) mono = false; last = sp; if (Math.hypot(b[0], b[1]) < .3 && b[1] > 0) break; }
    ok(mono, `offset ${e} at ${v} m/s: the ball never speeds up approaching the cup`); }
  const maxIn = e => { let m = 0; for (let v = .1; v <= 2.6; v += .02) if (putt(e, v).holed) m = v; return m; };
  const c0 = maxIn(0), c1 = maxIn(.027), c2 = maxIn(.045);
  ok(c0 > 1.5 && c0 < 1.75, 'a centred putt holes up to ~1.63 m/s (Holmes 1991) ' + c0.toFixed(2));
  ok(c1 < c0 && c2 < c1 && c2 > .4, `off-centre lines hold less pace: ${c0.toFixed(2)} > ${c1.toFixed(2)} > ${c2.toFixed(2)} m/s`);
  // Pelz: a putt with 17 inches (0.43 m) of pace past the hole is near the best capture; at 1.3-1.6 m/s only a centred strike drops
  const pz = Math.sqrt(2 * mu * 9.81 * .43); let hits = 0; for (let e = -.05; e <= .0501; e += .005) hits += putt(e, pz).holed ? 1 : 0; ok(hits >= 17, 'Pelz pace (17 in past) catches almost the full width of the cup ' + hits + '/21');
  let fast = 0; for (let e = -.04; e <= .0401; e += .01) fast += putt(e, 2.4).holed ? 1 : 0; ok(fast === 0, 'a charged putt (2.4 m/s) never drops');
  const L = [putt(.035, 1.5), putt(.045, 1.1), putt(0, 1.9)]; ok(L.every(r => !r.holed && r.lip), 'firm putts lip out: ' + L.map(r => r.lip).join(' '));
  ok(L.some(r => r.lip === 'horseshoe'), 'an off-centre firm putt horseshoes round the rim');
  ok(putt(.0555, .15).holed && !putt(.058, .15).holed && !putt(.0555, 1).holed, 'the lip: a dying ball topples in from just over the edge, a rolling one does not');
  ok(!putt(.06, .3).holed, 'a ball whose centre misses the hole does not drop');
  // the flagstick: out for a putt inside 7 m, in for long putts and every shot from off the green
  ok(RU.FLAG_OUT === 7 && RU.flagOut(6.9, 'P') && !RU.flagOut(7.1, 'P') && !RU.flagOut(3, 'LW'), 'flag out only for a putt inside 7 m');
  const pinIn = putt(0, 2.2, { noPin: false }), pinOut = putt(0, 2.2); ok(pinIn.pinRoll && !pinOut.pinRoll, 'pin collisions only apply with the flag in'); });
T('v4 feel: wind, long irons, putter sets, stuck balls', () => { const S = require('./sim.js'), HO = require('./holes.js'), W = 4.4704;
  const F = { h: () => 0, surf: () => 'fairway', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e9] };
  const sh = (c, w, aim = 0) => S.shoot(F, [0, 0], aim, c, 1, 0, 0, w, { calm: true, lie: 'fairway' });
  for (const [c, hd, tl, cr] of [['D', [-10, -7.5], [3, 6], [2.5, 4.5]], ['7i', [-8, -5.5], [3, 5.5], [4.5, 6.5]]]) { const z = sh(c, [0, 0]).carry, h = (sh(c, [0, -W]).carry / z - 1) * 100, t = (sh(c, [0, W]).carry / z - 1) * 100, x = sh(c, [W, 0]).landings[0][0] / z * 100;
    ok(h > hd[0] && h < hd[1] && t > tl[0] && t < tl[1] && x > cr[0] && x < cr[1], `${c} 10 mph wind: head ${h.toFixed(1)}%, tail ${t.toFixed(1)}%, cross drift ${x.toFixed(1)}% of carry`); }
  const a = sh('D', [0, -W], 30), b = sh('D', [-W * .5, -W * .866], 0); ok(Math.abs(a.carry - b.carry) < .5, 'wind split follows the aim line: same headwind at any aim');
  for (const [c, bs, land] of [['4i', 116, 43], ['5i', 112, 45], ['6i', 109, 46]]) { const r = sh(c, [0, 0]), v = r.launch.v / .44704; ok(Math.abs(v - bs) < 1 && Math.abs(r.land - land) < 1, `${c}: ball speed ${v.toFixed(1)} mph (${bs}), lands ${r.land.toFixed(1)} deg (${land})`); }
  const pk = (set, i) => S.shoot({ ...F, surf: () => 'green', cup: [0, 1e6], green: { speed: 'normal' } }, [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 12, set, strike: { q: .6, path: 4 } }).end;
  const spr = set => { let s = 0; for (let i = 0; i < 40; i++) { const e = S.shoot({ ...F, surf: () => 'green', cup: [0, 1e6], green: { speed: 'normal' } }, [i * .37, 0], i * .9, 'P', .6, 0, 0, [0, 0], { puttMax: 12, set, strike: { q: .6, path: 4 } }).end; s += Math.abs(Math.atan2(e[0] - i * .37, e[1]) * 180 / Math.PI - i * .9); } return s / 40; };
  const sb = spr('tour-blade'), ss = spr('starter'), sg = spr('gold-forged'); ok(sg < ss && ss < sb && sb < ss * 1.1 && sg > ss * .8, `putter sets: line scatter gold ${sg.toFixed(2)} < starter ${ss.toFixed(2)} < blade ${sb.toFixed(2)} (small)`);
  const p0 = S.shoot({ ...F, surf: () => 'green', cup: [0, 1e6], green: { speed: 'normal' } }, [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 12, calm: true, set: 'gold-forged' }).end, p1 = S.shoot({ ...F, surf: () => 'green', cup: [0, 1e6], green: { speed: 'normal' } }, [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 12, calm: true }).end;
  ok(p0[1] === p1[1], 'a pure putt is the same with any set');
  for (const s of ['rough', 'fescue', 'bunker', 'pot']) { const r = S.shoot({ ...F, surf: () => s, grad: () => [.03, 0] }, [0, 0], 0, 'PW', .5, 0, 0, [0, 0], { calm: true, lie: 'fairway' }), tl = r.trace[r.trace.length - 1][3]; ok(tl < 15, `a ball settles on ${s} (stopped at ${tl.toFixed(1)} s)`); }
  const steep = S.shoot({ ...F, surf: () => 'green', grad: () => [0, .1], cup: [0, 1e6], green: { speed: 'normal' } }, [0, 0], 0, 'P', .05, 0, 0, [0, 0], { calm: true, puttMax: 12 }); ok(steep.end[1] < -1, 'a ball cannot sit on a green slope steeper than friction holds');
  const lake = { ...F, surf: (x, y) => y > 20 && y < 300 ? 'water' : 'fairway' }, lr = S.shoot(lake, [0, 0], 0, '7i', 1, 0, 0, [0, 0], { calm: true, lie: 'fairway' }); ok(lr.water && lake.surf(...lr.drop) !== 'water', 'a ball in a big lake drops on dry ground');
  let bad = 0; for (const id of HO.SPECS.map(s => s.id)) { const H = HO.hole(id); for (let i = 0; i < 12; i++) { const b = [H.tee[0] + (i % 4 - 1.5) * 9, H.tee[1] + (H.cup[1] - H.tee[1]) * i / 12]; if (!H.inBounds(...b) || ['water', 'ob'].includes(H.surf(...b))) continue;
    const r = S.shoot(H, b, Math.atan2(H.cup[0] - b[0], H.cup[1] - b[1]) * 180 / Math.PI, S.suggest(Math.hypot(H.cup[0] - b[0], H.cup[1] - b[1]), H.surf(...b)), .8, 0, 0, [3, -2], {}); const e = r.end;
    if (!isFinite(e[0]) || (!r.ob && H.surf(...e) === 'water') || r.trace[r.trace.length - 1][3] > 39) bad++; } } ok(!bad, `every hole: balls end finite, dry and at rest (${bad} bad)`); });
T('v5 greens: stimp, dying roll, drag range, slopes, pins, pitches', () => { const S = require('./sim.js'), HO = require('./holes.js'), RU = require('./rules.js');
  const mk = (course, speed, grad = [0, 0]) => ({ spec: { course }, h: () => 0, surf: () => 'green', treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => grad, cup: [0, 1e9], green: { speed } });
  const stimp = H => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, t = S.shoot(H, [0, 0], 0, 'P', m, 0, 0, [0, 0], { calm: true, puttMax: 12 }).trace, v = (t[1][1] - t[0][1]) / (t[1][3] - t[0][3]); if (v > 1.83) hi = m; else lo = m; } return S.shoot(H, [0, 0], 0, 'P', lo, 0, 0, [0, 0], { calm: true, puttMax: 12 }).end[1] * 3.281; };
  for (const [c, sp, a, b] of [['scout', 'medium', 9.2, 10.2], ['scout', 'fast', 9.6, 10.6], ['saltmarsh', 'fast', 10, 11], ['heron', 'medium', 8.7, 9.6], ['scout', 'slow', 8.6, 9.6]]) { const v = stimp(mk(c, sp)); ok(v > a && v < b, `${c} ${sp} green stimp ${v.toFixed(1)} (${a}-${b})`); }
  ok(stimp(mk('saltmarsh', 'medium')) > stimp(mk('scout', 'medium')) && stimp(mk('heron', 'medium')) < stimp(mk('scout', 'medium')), 'Saltmarsh rolls a touch quicker, Heron a touch slower');
  for (const d of [1, 3, 6, 12, 25]) { const pm = RU.puttMax(d), r = S.shoot(mk('scout', 'medium'), [0, 0], 0, 'P', Math.sqrt(d / pm), 0, 0, [0, 0], { calm: true, puttMax: pm }); ok(Math.abs(r.end[1] - d) < .03 * d + .05, `drag guide: p^2 x puttMax still rolls ${d} m (${r.end[1].toFixed(2)})`); }
  ok(RU.puttMax(25) >= 25, 'the full drag still reaches 25 m');
  { const r = S.shoot(mk('scout', 'medium'), [0, 0], 0, 'P', Math.sqrt(6 / 16), 0, 0, [0, 0], { calm: true, puttMax: 16 }), T = r.trace, tt = T[T.length - 1][3], e = T[T.length - 1][1], k = T.find(p => p[1] > e - .3), dt = tt - k[3]; ok(dt < .9, `a 6 m putt dies, no glide: its last 30 cm take ${dt.toFixed(2)} s (constant friction: ~1.05 s)`); }
  { const side = S.shoot(mk('scout', 'medium', [.02, 0]), [0, 0], 0, 'P', Math.sqrt(6 / 16), 0, 0, [0, 0], { calm: true, puttMax: 16 }).end, down = S.shoot(mk('scout', 'medium', [0, -.03]), [0, 0], 0, 'P', Math.sqrt(6 / 16), 0, 0, [0, 0], { calm: true, puttMax: 16 }).end;
    ok(side[0] < -.3 && down[1] < 6 * 2.2, `slopes still break (${side[0].toFixed(2)} m on 2%) but don't run away (6 m downhill 3% -> ${down[1].toFixed(1)} m)`); }
  for (const s of HO.SPECS) { const H = HO.hole(s.id), mu = S.greenMu(H), c = H.cup; let mx = 0; for (let a = 0; a < 16; a++) for (const r of [0, .5, 1, 1.5]) mx = Math.max(mx, Math.hypot(...H.grad(c[0] + r * Math.cos(a * .39), c[1] + r * Math.sin(a * .39))));
    ok(mx * .9 < mu * 1.2, `${s.id}: the pin area holds a ball (slope ${(mx * 100).toFixed(1)}% under ${(mu * 1.2 / .9 * 100).toFixed(1)}%)`); }
  for (const [c, p, lo, hi] of [['LW', .3, 1, 7], ['SW', .3, 2, 9], ['PW', .25, 5, 16], ['LW', .6, -1, 4]]) { const r = S.shoot(mk('scout', 'medium'), [0, 0], 0, c, p, 0, 0, [0, 0], { calm: true, lie: 'fairway' }), rel = r.end[1] - r.carry; ok(rel > lo && rel < hi, `${c} pitch of ${r.carry.toFixed(0)} m releases ${rel.toFixed(1)} m (no skating)`); } });
T('v5d greens: contours, named pins, seeded daily pins, replay', () => { const S = require('./sim.js'), HO = require('./holes.js'), RU = require('./rules.js');
  for (const s of HO.SPECS) { const H = HO.hole(s.id), P = H.pinList(); ok(P && P.length >= 3 && P.length <= 4, `${s.id}: ${P && P.length} named pins`);
    for (const p of P) { const Hp = HO.hole(s.id + '@' + p.k); let mx = 0; for (let a = 0; a < 16; a++) for (const r of [0, .5, 1, 1.5]) mx = Math.max(mx, Math.hypot(...Hp.grad(p.c[0] + r * Math.cos(a * .39), p.c[1] + r * Math.sin(a * .39))));
      ok(mx <= .03 && Hp.surf(...p.c) === 'green' && Hp.cup[0] === p.c[0] && Hp.par === s.par, `${s.id}@${p.k} ${p.name}: on the green, ${(mx * 100).toFixed(1)}% max slope`); } }
  const r1 = RU.round('2026-11-02'), r2 = RU.round('2026-11-02'); ok(JSON.stringify(r1.holes) === JSON.stringify(r2.holes) && r1.holes.every(id => /@[FMBT]$/.test(id)), 'Daily pins are seeded by the day: ' + r1.holes.join(' '));
  const seen = new Set(); for (let d = 1; d <= 28; d++) RU.round('2026-11-' + String(d).padStart(2, '0')).holes.forEach(id => seen.add(id.split('@')[1])); ok(seen.size === 4, 'a month of Dailies uses every pin position');
  { const id = r1.holes[0], st = RU.start(id), H = HO.hole(id); ok(H.id === id && H.pin && H.pin.name, `pinned hole carries its pin (${H.pin && H.pin.name})`); } });
T('touch consistency: noisy 60 / 120 Hz streams', () => { const SW = require('./swing.js'), TS = require('./touch-sim.js'), S = require('./sim.js'), full = 390 * .42;
  // the same intended flick or push, delivered as a phone would (position noise, timing jitter, spikes, three different ways of ending
  // the stroke), must give nearly the same distance every time, at 60 and 120 Hz, with and without coalesced events
  const flat = surf => ({ h: () => 0, surf: () => surf, treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => [0, 0, 1], grad: () => [0, 0], cup: [0, 1e6], green: { speed: 'normal' } });
  const dist = (club, p) => { const e = S.shoot(flat(club === 'P' ? 'green' : 'fairway'), [0, 0], 0, club, p / 1000, 0, 0, [0, 0], { puttMax: 12 }).end; return Math.hypot(e[0], e[1]); };
  const vF = club => SW.speedFor(club === 'P' ? 'push' : 'flick', full, club, 1);
  for (const [kind, club] of [['flick', 'LW'], ['flick', 'PW'], ['push', 'P']]) for (const hz of [60, 120]) for (const mode of ['fixed', 'raw']) for (const s of [.3, .6, .9]) {
    const d = []; for (let i = 1; i <= 120; i++) { const f = SW.features(TS.sim(kind, s, hz, i, mode, vF(club)), kind, full, club); d.push(f.err ? 0 : dist(club, f.p)); }
    const m = d.reduce((a, b) => a + b) / d.length, cv = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length) / m, far = d.filter(x => Math.abs(x - m) > m * .3).length;
    const lim = .07; // v4: 7% or less everywhere, even with no coalesced events // 'raw' = a browser with no coalesced events: one sample per frame
    ok(cv < lim && far <= (mode === 'fixed' ? 2 : 6), `${club} ${hz} Hz ${mode} s=${s}: distance spread cv ${(cv * 100).toFixed(1)}% (want < ${lim * 100}%), ${far} of 120 off by > 30% ` + m.toFixed(1)); }
  // no cliff: from the gentlest flick or push to full, the median output climbs smoothly and never jumps
  for (const [kind, club] of [['flick', 'LW'], ['push', 'P']]) { let last = 0, maxJump = 0, mono = true;
    for (let s = .04; s <= 1.0001; s += .04) { const ps = []; for (let i = 1; i <= 41; i++) { const f = SW.features(TS.sim(kind, s, 120, i, 'fixed', vF(club)), kind, full, club); ps.push(f.err ? 0 : f.p); }
      const med = ps.sort((a, b) => a - b)[20]; if (med < last) mono = false; if (last || kind !== 'push') maxJump = Math.max(maxJump, med - last); last = med; } // v4: the push curve (p ~ v^.75) starts at a ~9 cm tap, so 0 -> the gentlest tap is not a cliff
    ok(mono && maxJump < 90, `${club}: tap to full power is smooth and monotonic (biggest step ${maxJump})`); }
  ok(SW.features(TS.sim('flick', .06, 60, 3, 'fixed', vF('LW')), 'flick', full, 'LW').p >= 6, 'a gentle chip flick still plays (not refused as too slow)');
  ok(SW.features(TS.sim('push', .06, 60, 3, 'fixed', vF('P')), 'push', full, 'P').p >= 6, 'a tiny tap putt still plays'); });
T('club sets: bounded mods, starter is the baseline, the set id replays', () => {
  for (const id in SIM.SETS) { const m = SIM.modsFor(id); for (const k in SIM.MOD_BOUNDS) ok(m[k] >= SIM.MOD_BOUNDS[k][0] && m[k] <= SIM.MOD_BOUNDS[k][1], `${id}.${k} in bounds`); const L = SIM.SETS[id].look; ok(L && L.wood && L.iron && L.wedge && L.putter && L.shaft && L.grip, `${id} has a full look`); }
  ok(SIM.modsFor('nope').dist === 0 && SIM.setOf('nope') === 'starter', 'an unknown set falls back to starter');
  const sk = { path: 4, q: .7, sx: 0, sy: 0 }, A = SIM.strike(SIM.CLUBS[6], .9, -3, 0, 'fairway', sk, 1234, false, ''), B = SIM.strike(SIM.CLUBS[6], .9, -3, 0, 'fairway', sk, 1234, false, '', SIM.modsFor('starter'));
  ok(JSON.stringify(A) === JSON.stringify(B), 'starter mods = the old strike, bit for bit');
  const G = SIM.strike(SIM.CLUBS[0], 1, 0, 0, 'tee', null, 7, true, '', SIM.modsFor('gold-forged')), S0 = SIM.strike(SIM.CLUBS[0], 1, 0, 0, 'tee', null, 7, true, '');
  ok(G.v / S0.v > 1.025 && G.v / S0.v <= 1.0301, `distance bonus is 3% at most (${(G.v / S0.v).toFixed(4)})`);
  let dF = 0, dT = 0; for (let i = 0; i < 300; i++) { const a = SIM.strike(SIM.CLUBS[6], .9, 0, 0, 'fairway', { path: 0, q: .6 }, i * 7.1, false, '', SIM.modsFor('gold-forged')), b = SIM.strike(SIM.CLUBS[6], .9, 0, 0, 'fairway', { path: 0, q: .6 }, i * 7.1, false, '', SIM.modsFor('tour-blade')); dF += Math.abs(a.ix); dT += Math.abs(b.ix); }
  ok(dF < dT, `forgiving set strikes nearer the sweet spot (${(dF / 300).toFixed(1)} vs ${(dT / 300).toFixed(1)} mm)`);
  const toe = SIM.strike(SIM.CLUBS[0], 1, 0, 0, 'tee', { path: 0, q: 1, fight: 2 }, 3, false, '');
  ok(toe.ix > 0 && toe.tilt > 0, 'driver toe strike: gear effect gives a draw axis');
  const h = HO.hole(RU.round('2026-10-26', 'daily').holes[0]), st = RU.start(h.id), e = { tick: 0, hole: 1, type: 'stroke', a: 0, p: 900, sx: 0, sy: 0, club: '7i', ms: 900, c: 'swing', path: 3, wob: 30 };
  const r0 = RU.stroke(RU.round('2026-10-26', 'daily'), h.id, st, e).last, r1 = RU.stroke(RU.round('2026-10-26', 'daily'), h.id, st, { ...e, set: 'gold-forged' }).last;
  ok(r1.launch.v > r0.launch.v, 'the logged set id changes the stroke (gold: faster ball)');
  const pk = RU.unpack(RU.pack({ key: 'k', mode: 'daily', inputs: [{ ...e, set: 'tour-blade' }, e] })); ok(pk.inputs[0].set === 'tour-blade' && pk.inputs[1].set == null, 'pack/unpack keeps the set id');
  ok(REP.shape([{ ...e, set: 'bogus' }], 3) === 'a stroke has an unknown club set' && REP.shape([{ ...e, set: 'tour-blade' }], 3) === null, 'server checks the set id'); });
// the page takes a hole's pin list and contour scale from golf-v3/hole-worker.js (H.setPins, H.contourK): the same holes as the normal path
T('worker hole data', () => { const fresh = () => { for (const k of Object.keys(require.cache)) if (/golf-v3[\\/](holes|sim)\.js$/.test(k)) delete require.cache[k]; return require('./holes.js'); };
  const A = fresh(), Wk = fresh(), B = fresh(); let d = 0, bad = 0;
  for (const s of A.SPECS) for (const pk of A.PIN_KEYS) { const id = s.id + '@' + pk, pins = Wk.hole(s.id).pinList(), k = Wk.hole(id).contour().k;
    B.hole(s.id).setPins(pins); const Hb = B.hole(id); Hb.contourK(k); const Ha = A.hole(id); if (String(Ha.cup) !== String(Hb.cup)) bad++;
    const [X0, X1, Y0, Y1] = Ha.bounds, g = Ha.green; for (let i = 0; i < 120; i++) { const x = X0 + (X1 - X0) * ((i * .618) % 1), y = Y0 + (Y1 - Y0) * ((i * .377) % 1); d = Math.max(d, Math.abs(Ha.h(x, y) - Hb.h(x, y))); if (Ha.surf(x, y) !== Hb.surf(x, y)) bad++;
      const gx = g.x + (i % 12 - 6) * .7, gy = g.y + (Math.floor(i / 12) - 5) * .9; d = Math.max(d, Math.abs(Ha.h(gx, gy) - Hb.h(gx, gy))); } }
  ok(d === 0 && bad === 0, `the worker's pins and contour scale give the same holes (height diff ${d}, ${bad} cup or surface differences, ${A.SPECS.length * A.PIN_KEYS.length} pinned holes)`); });
// v11 ball version 2 (Nelson 2026-12-02, BALL.md): no skipping pop-ups or micro-hops on landing, no runaway downhill rolls off the green.
// Versioned by day like the lie: ranked days before BALL_FROM replay version 1 exactly
T('v11 ball: bounce and roll', () => { const S = require('./sim.js');
  const mk = (surf, sl = 0) => ({ h: (x, y) => -sl * y, surf: () => surf, treesNear: () => [], inBounds: () => true, inCup: () => false, normal: () => { const l = Math.hypot(1, sl); return [0, sl / l, 1 / l]; }, grad: () => [0, -sl], cup: [0, 1e9] });
  const go = (H, c, p, v, lie = 'fairway') => S.shoot(H, [0, 0], 0, c, p, 0, 0, [0, 0], { still: true, lie, ballV: v });
  const hop = (H, r) => { const L = r.landings, T = r.trace; if (L.length < 2) return 0; let m = 0, i = T.findIndex(q => q[1] >= L[0][1] - .05); for (i++; i > 0 && i < T.length; i++) m = Math.max(m, T[i][2] - H.h(T[i][0], T[i][1])); return m; };
  ok(RU.ballV(RU.round('2026-12-06', 'daily')) === 1 && RU.ballV(RU.round(RU.BALL_FROM, 'daily')) === 2 && RU.ballV(RU.round(RU.BALL_FROM, 'weekend')) === 2, `the ball changes on ${RU.BALL_FROM}, not on an earlier ranked day`);
  ok(RU.ballV({ ...RU.round('2026-12-01', 'daily'), mode: 'practice' }) === 2 && RU.ballV({ ...RU.round('2026-12-01', 'daily'), mode: 'course' }) === 2, 'the Range and Free play play ball version 2');
  const G = mk('green'), F = mk('fairway');
  for (const [c, mx] of [['PW', .45], ['9i', .55], ['7i', .7], ['SW', .45]]) { const a = hop(G, go(G, c, 1, 2)), b = hop(G, go(G, c, 1, 1)); ok(a < mx && a < b * .7, `${c} into a green: the hop is ${a.toFixed(2)} m (was ${b.toFixed(2)} m), under ${mx} m`); }
  { const r = go(F, 'D', 1, 2, 'tee'), h = hop(F, r), h1 = hop(F, go(F, 'D', 1, 1, 'tee')); ok(h < 2 && h < h1 * .8, `a drive's first hop on the fairway is ${h.toFixed(2)} m (was ${h1.toFixed(2)} m)`); }
  for (const c of ['7i', 'PW', 'SW']) { const a = go(F, c, 1, 2).landings.length, b = go(F, c, 1, 1).landings.length; ok(a <= 2, `${c} on a fairway: one hop then it rolls (${a} landings; version 1: ${b})`); }
  { const D = mk('fairway', .1), r2 = go(D, 'SW', .35, 2), r1 = go(D, 'SW', .35, 1); ok(r2.end[1] - r2.carry < (r1.end[1] - r1.carry) * .97, `downhill 10 % fairway run-out: ${(r2.end[1] - r2.carry).toFixed(1)} m (version 1: ${(r1.end[1] - r1.carry).toFixed(1)} m)`); }
  { const P = mk('green', .02), a = S.shoot(P, [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 12, ballV: 2 }).end, b = S.shoot(P, [0, 0], 0, 'P', .6, 0, 0, [0, 0], { puttMax: 12, ballV: 1 }).end; ok(a[0] === b[0] && a[1] === b[1], 'putts on the green roll exactly as before'); }
  { const H = HO.hole('au1'); let d = 0; for (const c of ['D', '7i', 'PW', 'SW']) { const a = go(H, c, .9, 2), b = go(H, c, .9, 2); d += Math.abs(a.end[0] - b.end[0]) + Math.abs(a.end[1] - b.end[1]); } ok(d === 0, 'ball version 2 is deterministic'); } });
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
