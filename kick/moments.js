// Scout Kick moments: live phases of play made from a seed. make(seed, o) builds a moment: the phase, both formations, the zone,
// the ball carrier, a jittered realistic shape for both teams, every teammate's run (overlap, underlap, third man, in behind,
// checking short), how the defence shifts and presses, the game state and the wind. stateAt() plays the shape forward in time
// (waiting lets the defence recover and close gaps), offside() reads the line, and options() values every action open to the man
// on the ball (a pass to each teammate or into his run, a carry, a shot) by expected threat. real() is the realism filter: no
// impossible shapes, a compact defence at a believable height, and at least two viable options with none trivially dominant.
// Only + - * / and Math.sqrt and a fixed series exp, so node and every browser agree to the bit. Browser: window.KickMoments.
(function (root) {
  const SIM = typeof module !== 'undefined' ? require('./sim.js') : root.KickSim, PH = typeof module !== 'undefined' ? require('./physics.js') : root.KickPhys, KC = typeof module !== 'undefined' ? require('./cards.js') : root.KickCards, LY = (typeof module !== 'undefined' ? require('./layers.js') : (root.KickLayers || { F: {} })).F;
  const cm = v => Math.round(v * 100) / 100, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), hyp = (x, z) => Math.sqrt(x * x + z * z);
  function mexp(x) { if (x < -60) return 0; if (x > 60) x = 60; const LN2 = 0.6931471805599453; let k = Math.round(x / LN2); const r = x - k * LN2; let s = 1, t = 1;
    for (let n = 1; n < 18; n++) { t = t * r / n; s += t; } const b = k < 0 ? 0.5 : 2; if (k < 0) k = -k; for (let i = 0; i < k; i++) s *= b; return s; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // in possession: [role, x, depth from the back line (m, toward goal)]
  const ATT = {
    '4-3-3': [['GK', 0, -12], ['RB', 27, 6], ['RCB', 10, 0], ['LCB', -10, 0], ['LB', -27, 6], ['DM', 0, 13], ['RCM', 13, 24], ['LCM', -13, 24], ['RW', 29, 40], ['ST', 0, 43], ['LW', -29, 40]],
    '4-4-2': [['GK', 0, -12], ['RB', 27, 5], ['RCB', 9, 0], ['LCB', -9, 0], ['LB', -27, 5], ['RCM', 8, 17], ['LCM', -8, 18], ['RM', 29, 27], ['LM', -29, 27], ['ST', 6, 40], ['ST2', -6, 38]],
    '4-2-3-1': [['GK', 0, -12], ['RB', 27, 7], ['RCB', 10, 0], ['LCB', -10, 0], ['LB', -27, 7], ['RDM', 8, 13], ['LDM', -8, 13], ['RW', 28, 33], ['AM', 0, 29], ['LW', -28, 33], ['ST', 0, 42]],
    '3-5-2': [['GK', 0, -12], ['RCB', 15, 2], ['CB', 0, 0], ['LCB', -15, 2], ['RWB', 30, 20], ['RCM', 11, 20], ['DM', 0, 13], ['LCM', -11, 20], ['LWB', -30, 21], ['ST', 7, 38], ['ST2', -7, 37]],
  };
  // out of possession: [role, x, depth from their back line (m, away from their goal), row]
  const DEFF = {
    '4-4-2': [['RB', 18, 0, 0], ['RCB', 6, 0, 0], ['LCB', -6, 0, 0], ['LB', -18, 0, 0], ['RM', 19, -11, 1], ['RCM', 6, -11, 1], ['LCM', -6, -11, 1], ['LM', -19, -11, 1], ['ST', 5, -23, 2], ['ST2', -5, -24, 2]],
    '4-3-3': [['RB', 19, 0, 0], ['RCB', 6.5, 0, 0], ['LCB', -6.5, 0, 0], ['LB', -19, 0, 0], ['DM', 0, -8, 1], ['RCM', 12, -12, 1], ['LCM', -12, -12, 1], ['RW', 20, -24, 2], ['ST', 0, -27, 2], ['LW', -20, -24, 2]],
    '4-2-3-1': [['RB', 19, 0, 0], ['RCB', 6.5, 0, 0], ['LCB', -6.5, 0, 0], ['LB', -19, 0, 0], ['RDM', 7, -9, 1], ['LDM', -7, -9, 1], ['RAM', 18, -17, 1], ['AM', 0, -18, 2], ['LAM', -18, -17, 1], ['ST', 0, -27, 2]],
    '3-5-2': [['RWB', 22, 0, 0], ['RCB', 10, 0, 0], ['CB', 0, 0, 0], ['LCB', -10, 0, 0], ['LWB', -22, 0, 0], ['RCM', 11, -11, 1], ['DM', 0, -9, 1], ['LCM', -11, -11, 1], ['ST', 6, -23, 2], ['ST2', -6, -24, 2]],
  };
  const pick2 = (R, a) => a[Math.floor(R() * a.length)];
  const AFORMS = Object.keys(ATT), DSHAPES = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', 'low block', 'high press'];
  // the keeper comes off his line on the line from the goal centre to the ball, further the closer the ball (narrowing the angle), and never more than 2.5 m out
  const keeperAt = b => { const d = hyp(b[0], b[1]) || 1, off = clamp(.3 + 18 / (d + 6), .5, 2.5); return [Math.round(100 * b[0] / d * off) / 100, Math.round(100 * Math.min(-0.6, b[1] / d * off)) / 100]; };
  const BLOCK = { low: { line: [-19, -15], cw: .88, cz: .98 }, mid: { line: [-34, -26], cw: .95, cz: 1.15 }, high: { line: [-52, -42], cw: 1.05, cz: 1.1 } };
  const PHASES = {
    turnover: { name: 'Midfield turnover', carriers: ['DM', 'RCM', 'LCM', 'RDM', 'LDM'], zone: [-58, -44], blocks: ['mid', 'high'], jit: 3.2 },
    winger:   { name: 'Winger 1v1', carriers: ['RW', 'LW', 'RM', 'LM', 'RWB', 'LWB'], zone: [-32, -22], blocks: ['low', 'mid'], jit: 1.2, wide: [25, 30] },
    boxrun:   { name: 'Late run into the box', carriers: ['AM', 'RCM', 'LCM', 'RDM', 'LDM', 'ST'], zone: [-31, -24], blocks: ['low'], jit: 1.2 },
    buildout: { name: 'Building out from the back', carriers: ['RCB', 'LCB', 'CB'], zone: [-92, -84], blocks: ['high'], jit: 1.4 },
    counter:  { name: 'Counter attack, 3 v 2', carriers: ['ST', 'AM', 'RCM', 'LCM', 'DM'], zone: [-55, -42], blocks: ['mid'], jit: 1.5 },
    switch:   { name: 'Switch against a compact block', carriers: ['RB', 'LB', 'RWB', 'LWB'], zone: [-44, -32], blocks: ['low', 'mid'], jit: 1.2, wide: [21, 27] },
  };
  const PHASE_IDS = Object.keys(PHASES); /* goalkick is Free eleven only; make() never picks it unless o.eleven or o.phase is set */
  const sgn = x => (x < 0 ? -1 : 1), cb = r => /CB$/.test(r) || r === 'CB', fb = r => /^(RB|LB|RWB|LWB)$/.test(r), wing = r => /^(RW|LW|RM|LM)$/.test(r), mid = r => /(CM|DM|AM)$/.test(r) || r === 'DM' || r === 'AM', st = r => /^ST/.test(r);
  // ---- the moment from a seed ----
  /* Free eleven: a full possession from a goal kick. The keeper has the ball in the six yard box,
     the eleven is in a build-from-the-back shape, and the defending block is set (a high press or a mid block).
     make() only builds this when o.eleven or o.phase is goalkick, so the daily and the old free stream stay as they were. */
  function buildEleven(seed, k, o) {
    const R = rng((seed * 2654435761 + k * 40503 + 17) >>> 0), pick = a => a[Math.floor(R() * a.length)], lerp = (a, b, u) => a + (b - a) * u;
    const attF = pick(AFORMS); let defF = R() < .45 ? 'high press' : pick(['4-3-3', '4-2-3-1', '4-4-2']), block = defF === 'high press' || R() < .55 ? 'high' : 'mid';
    let lineZ = block === 'high' ? lerp(-72, -62, R()) : lerp(-52, -42, R()); const s = R() < .5 ? -1 : 1, T = ATT[attF]; let ci = T.findIndex(r => r[0] === 'GK');
    /* layer 'starts': every Eleven possession starts from one of four states, drawn from its own seeded stream so the rest of the draw is unchanged:
       a high press (their line about 30 m from our goal), a mid block (line near halfway), a low block (line near their box) or a counter (we won it in
       midfield and three or four of theirs are caught upfield, running back) */
    const R2 = rng((seed * 2246822519 + k * 3266489917 + 911) >>> 0); let start = null;
    if (LY.starts) { const u = R2(); start = u < .25 ? 'high' : u < .6 ? 'mid' : u < .8 ? 'low' : 'counter';
      if (start === 'high') { block = 'high'; defF = R2() < .5 ? 'high press' : pick2(R2, ['4-3-3', '4-4-2']); lineZ = lerp(-58, -50, R2()); }
      else if (start === 'mid') { block = 'mid'; defF = pick2(R2, ['4-3-3', '4-2-3-1', '4-4-2']); lineZ = lerp(-46, -38, R2()); }
      else if (start === 'low') { block = 'low'; defF = pick2(R2, ['4-4-2', '4-2-3-1']); lineZ = lerp(-32, -24, R2()); }
      else { block = 'mid'; defF = pick2(R2, ['4-3-3', '4-2-3-1', '4-4-2']); lineZ = lerp(-40, -32, R2()); } }
    const gx = cm((R() - .5) * 12), gz = cm(-100.1 + R() * 1.0), back = -90 + (R() - .5) * 2, room = (lineZ - (start ? 2 : 6)) - back, scale = Math.min(1.05, Math.max(.62, room / 43));
    const A = T.map(([role, x, d], i) => {
      if (role === 'GK') return { role, x: gx, z: gz };
      const ax = clamp(x * s + (R() - .5) * 2.2, -32.5, 32.5), az = clamp(back + d * scale + (R() - .5) * 2, -103, lineZ - .8);
      return { role, x: ax, z: az }; });
    if (start === 'counter') { /* we won it in midfield: the team is 22 m further up and a central midfielder has it */
      A.forEach(a => { if (a.role !== 'GK') a.z = clamp(a.z + 22, -103, lineZ - .8); });
      let bi = -1, bz = -1e9; A.forEach((a, i) => { if (!mid(a.role)) return; const v = a.z - Math.abs(a.x) * .5; if (v > bz) { bz = v; bi = i; } }); if (bi >= 0) ci = bi; }
    const cx = A[ci].x;
    const AC = KC.team(seed, A.map(a => a.role), .5, 0), tn = i => AC[i].run;
    A.forEach((a, i) => { let type = 'hold', tx = a.x, tz = a.z, v = 0; const sd = sgn(a.x || 1), r = R();
      if (i === ci || a.role === 'GK') type = 'hold';
      else if (cb(a.role)) { if (r < .4) { type = 'support'; tx = sd * (Math.max(Math.abs(a.x), 12) + 2); tz = a.z + 1 + R(); v = 3.6; } }
      else if (fb(a.role)) { if (r < (tn(i) === 'overlap' ? .55 : .3)) { type = 'overlap'; tx = sd * (29 + R() * 2); tz = Math.min(lineZ - 1.2, a.z + 8 + R() * 4); v = 5.8; }
        else if (r < .7) { type = 'support'; tx = sd * (27 + R() * 3); tz = a.z + 3 + R() * 3; v = 4.6; } }
      else if (mid(a.role)) { if (r < .5) { type = 'support'; tx = sd * Math.max(Math.abs(a.x), 8); tz = a.z + 2 + R() * 2; v = 4.0; } }
      else if (wing(a.role)) { if (r < .5) { type = 'support'; tx = sd * (28 + R() * 3); tz = Math.min(lineZ - 1.5, a.z + 3 + R() * 4); v = 5.2; } }
      else if (st(a.role)) { if (r < .45) { type = 'check'; tz = a.z - 3 - R() * 3; v = 4.6; } }
      tx = clamp(tx, -32.5, 32.5); tz = clamp(tz, -103, lineZ - .7); const d = hyp(tx - a.x, tz - a.z), dur = v > 0 && d > .5 ? d / v : 0;
      a.run = { type, d0: type === 'hold' ? 0 : cm(.4 + R() * 1.2), dur: cm(dur), vx: dur ? (tx - a.x) / dur : 0, vz: dur ? (tz - a.z) / dur : 0 }; });
    A.forEach((a, i) => { const r = a.run; if (!['overlap', 'underlap', 'thirdman'].includes(r.type) && !(r.type === 'behind' && mid(a.role))) return;
      let bj = -1, bd = 24; A.forEach((b, j) => { if (j === i || j === ci || b.role === 'GK' || !['hold', 'support', 'check', 'drop'].includes(b.run.type) || b.cov) return; const e = hyp(b.x - a.x, b.z - a.z); if (e < bd && b.z <= a.z + 4) { bd = e; bj = j; } });
      if (bj < 0) return; const b = A[bj], tx = b.x + (a.x - b.x) * .75, tz = b.z + (a.z - b.z) * .75, d = hyp(tx - b.x, tz - b.z); if (d < 2) return; const v = 5.5, dur = d / v;
      b.cov = i; b.run = { type: 'cover', d0: cm(r.d0 + .5), dur: cm(dur), vx: (tx - b.x) / dur, vz: (tz - b.z) / dur }; });
    /* keep width and depth at the kick: soft runs stay at least 10 m from the keeper and 7 m from each other */
    { const MIN_H = 10, MIN_M = 7, H = A[ci], ends = A.map((a, i) => { if (i === ci || a.role === 'GK') return [a.x, a.z]; const r = a.run, dur = r.dur || 0; return [a.x + r.vx * dur, a.z + r.vz * dur]; });
      const soft = a => ['hold', 'support', 'check', 'drop', 'cover'].includes(a.run.type);
      for (let pass = 0; pass < 6; pass++) A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; let [tx, tz] = ends[i];
        const dx = tx - H.x, dz = tz - H.z, d = hyp(dx, dz) || 1e-6; if (d < MIN_H) { tx = H.x + dx / d * MIN_H; tz = H.z + dz / d * MIN_H; }
        A.forEach((b, j) => { if (j === i || j === ci || b.role === 'GK') return; const ex = tx - ends[j][0], ez = tz - ends[j][1], e = hyp(ex, ez) || 1e-6; if (e < MIN_M) { const k = (MIN_M - e) / 2; tx += ex / e * k; tz += ez / e * k; ends[j][0] -= ex / e * k; ends[j][1] -= ez / e * k; } });
        ends[i] = [clamp(tx, -32.5, 32.5), clamp(tz, -103, lineZ - .7)]; });
      A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; const d0 = hyp(a.x - H.x, a.z - H.z); if (d0 <= 10) return; let [tx, tz] = ends[i], d1 = hyp(tx - H.x, tz - H.z), floor = Math.max(MIN_H, d0 - 2); if (d1 >= floor) return;
        const dx = tx - H.x, dz = tz - H.z, d = hyp(dx, dz) || 1e-6; ends[i] = [clamp(H.x + dx / d * floor, -32.5, 32.5), clamp(H.z + dz / d * floor, -103, lineZ - .7)]; });
      A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; const [tx, tz] = ends[i], d = hyp(tx - a.x, tz - a.z), v = hyp(a.run.vx, a.run.vz) || (a.run.type === 'hold' ? 0 : 5), dur = v > 0 && d > .5 ? d / v : 0;
        a.run.dur = cm(dur); a.run.vx = dur ? (tx - a.x) / dur : 0; a.run.vz = dur ? (tz - a.z) / dur : 0; }); }
    A.forEach(a => { a.x = cm(a.x); a.z = cm(a.z); a.run.vx = cm(a.run.vx); a.run.vz = cm(a.run.vz); });
    const shiftK = .45, BL = { cw: block === 'high' ? 1.06 : .96, cz: start ? (start === 'low' ? .85 : .9) : block === 'high' ? 1.08 : 1.12 }, tmpl = DEFF[defF === 'high press' ? '4-3-3' : defF], dj = 1.15;
    const D = tmpl.map(([role, ox, oz, row]) => { const tx = ox * s * BL.cw + clamp(cx * shiftK, -8, 8), tz = lineZ + oz * BL.cz; return { role, row, ox: ox * s * BL.cw, oz: oz * BL.cz, x: tx + (R() - .5) * 2 * dj, z: tz + (R() - .5) * 2 * dj }; });
    /* the nearest forward or mid is the presser, but he stays in the block: a goal kick is not rushed until the ball is played */
    if (start === 'counter') { const H = A[ci], up = D.map((d, i) => i).filter(i => D[i].row > 0); /* three or four of theirs were upfield when it turned over */
      const nUp = R2() < .5 ? 3 : 4; for (let n = 0; n < nUp && up.length; n++) { const i = up.splice(Math.floor(R2() * up.length), 1)[0], d = D[i];
        d.recover = 1; d.z = H.z - 3 - R2() * 12; d.x = clamp(H.x + (R2() - .5) * 30, -32, 32); } }
    let pi = 0, pd = 1e9; D.forEach((d, i) => { if (d.row === 0 || d.recover) return; const e = start === 'counter' ? hyp(d.x - cx, d.z - A[ci].z) : hyp(d.x - cx, d.z - (gz + 12)); if (e < pd) { pd = e; pi = i; } });
    D.forEach(d => { d.x = cm(clamp(d.x, -33, 33)); d.z = cm(clamp(d.z, -103, -1.5)); d.ox = cm(d.ox); d.oz = cm(d.oz); });
    const mph = Math.floor(R() * 15), wd = R() * 6.283, wind = [cm(mph * .447 * SIM.DM.msin(wd)), cm(mph * .447 * SIM.DM.mcos(wd))];
    const minute = 1 + Math.floor(R() * 90), gd = Math.floor(R() * 5) - 2, diff = o.difficulty == null ? .5 : clamp(+o.difficulty, 0, 1);
    const stateTxt = (gd === 0 ? 'Level' : gd > 0 ? (gd === 1 ? 'One up' : 'Two up') : gd === -1 ? 'One down' : 'Two down') + ', ' + minute + ' min';
    const DC = KC.team(seed, D.map(d => d.role), diff, 100), KCd = Object.assign(KC.make(seed, 150, 'GK', diff), { num: 1 });
    const pressure = R();
    return { seed, k, phase: 'goalkick', name: start === 'counter' ? 'Won it back' : 'Goal kick', start, attF, defF, block, lineZ: cm(lineZ), cw: BL.cw, shiftK, side: s, A, D, carrier: ci, presser: pi, trig: cm(1.1 + R() * .5), pressure: cm(pressure),
      wind, mph, minute, gd, stateTxt, diff, limit: 180, eleven: true, vdef: cm(5.0 + 1.8 * diff), vpress: cm(5.6 + 1.4 * diff), react: cm(.42 - .16 * diff),
      wet: PH.profile(seed, 999).a0 > 10.6, AC, DC, KC: KCd, AP: AC.map(KC.body), DP: DC.map(KC.body), KP: KC.body(KCd) };
  }
  function build(seed, k, o) {
    if (o.eleven || o.phase === 'goalkick') return buildEleven(seed, k, o);

    const R = rng((seed * 2654435761 + k * 40503 + 17) >>> 0), pick = a => a[Math.floor(R() * a.length)], lerp = (a, b, u) => a + (b - a) * u;
    const phase = o.phase || pick(PHASE_IDS), P = PHASES[phase], attF = pick(AFORMS);
    let defF = phase === 'buildout' ? pick(['high press', '4-3-3', '4-2-3-1']) : P.blocks.includes('low') && R() < .45 ? 'low block' : pick(['4-3-3', '4-4-2', '4-2-3-1', '3-5-2']);
    const block = defF === 'low block' ? 'low' : defF === 'high press' ? 'high' : pick(P.blocks), BL = BLOCK[block], tmpl = DEFF[defF === 'low block' ? '4-4-2' : defF === 'high press' ? '4-3-3' : defF];
    const s = R() < .5 ? -1 : 1, T = ATT[attF], cands = T.map((r, i) => i).filter(i => P.carriers.includes(T[i][0])), ci = pick(cands);
    const zc = lerp(P.zone[0], P.zone[1], R()); let lineZ = lerp(BL.line[0], BL.line[1], R());
    if (phase === 'counter') lineZ = Math.min(-9, zc + 17 + R() * 8); if (lineZ < zc + 4) lineZ = zc + 4 + R() * 3;
    const cx0 = P.wide ? sgn(T[ci][1] || 1) * s * lerp(P.wide[0], P.wide[1], R()) : T[ci][1] * s + (R() - .5) * 6;
    const stretch = block === 'low' ? .78 : block === 'high' ? 1.05 : .92, A = T.map(([role, x, d], i) => {
      let ax = i === ci ? cx0 : x * s + (R() - .5) * 2 * P.jit, az = i === ci ? zc : zc + (d - T[ci][2]) * stretch + (R() - .5) * 2 * P.jit;
      if (role === 'GK') { ax = (R() - .5) * 4; az = Math.min(az, -99 + R() * 3); }
      return { role, x: ax, z: az }; });
    // nobody starts offside, the front men sit on the last line; in a counter the rest are behind the ball
    const runners = phase === 'counter' ? A.map((a, i) => i).filter(i => i !== ci && (st(A[i].role) || wing(A[i].role) || A[i].role === 'AM')).sort((a, b) => A[b].z - A[a].z).slice(0, 2) : [];
    A.forEach((a, i) => { if (i === ci) return; if (phase === 'counter' && !runners.includes(i) && a.role !== 'GK') a.z = Math.min(a.z, zc - 6 - R() * 10);
      if (phase === 'counter' && runners.includes(i)) { a.z = clamp(zc + 2 + R() * 6, -90, lineZ - .6); a.x = sgn(a.x || 1) * (9 + R() * 9); }
      if (a.z > lineZ - .5) a.z = lineZ - .5 - R() * 1.5; a.x = clamp(a.x, -32.5, 32.5); a.z = clamp(a.z, -103, -2); });
    if (phase === 'boxrun') { const late = A.map((a, i) => i).filter(i => i !== ci && mid(A[i].role)); if (late.length) { const j = late[0]; A[j].z = zc - 10 - R() * 4; A[j].x = clamp(A[ci].x + (R() - .5) * 14, -20, 20); A[j].late = 1; } }
    // the runs: what each teammate means to do, from a start delay, at a realistic speed
    const cx = A[ci].x, wideBall = Math.abs(cx) > 18;
    /* the cards (from a hash of the seed, not the moment's RNG, so the stream of draws is unchanged): each man's role tendency moves the odds of his run */
    const AC = KC.team(seed, A.map(a => a.role), .5, 0), tn = i => AC[i].run;
    A.forEach((a, i) => { let type = 'hold', tx = a.x, tz = a.z, v = 0; const sd = sgn(a.x || 1), same = sd === sgn(cx || 1), r = R();
      if (i === ci || a.role === 'GK') type = 'hold';
      else if (a.late) { type = 'thirdman'; tx = clamp(a.x * .5, -9, 9); tz = Math.min(-7, lineZ + 6 + R() * 4); v = 6.8; }
      else if (runners.includes(i)) { type = 'behind'; tx = clamp(a.x * .6, -16, 16); tz = Math.min(-6, lineZ + 8 + R() * 10); v = 7.6; }
      else if (cb(a.role)) { if (phase === 'buildout' && r < (tn(i) === 'drop' ? .85 : .5)) { type = 'drop'; tx = sd * (17 + R() * 6); tz = a.z - 3 - R() * 3; v = 4; } }
      else if (fb(a.role)) { if (tn(i) === 'inside' && r < .45) { type = 'underlap'; tx = sd * (11 + R() * 5); tz = Math.min(-5, A[ci].z + 6 + R() * 6); v = 5.6; }
        else if (same && wideBall && r < (tn(i) === 'overlap' ? .85 : tn(i) === 'hold' ? .35 : .7)) { type = 'overlap'; tx = sd * (29 + R() * 3); tz = Math.min(-4, A[ci].z + 13 + R() * 8); v = 7; } else if (r < (tn(i) === 'hold' ? .3 : .5)) { type = 'support'; const k = R(); tx = sd * Math.max(Math.abs(a.x), 18); tz = a.z + 4 + k * 5; v = 4.5; } }
      else if (mid(a.role)) { if (same && wideBall && r < .45) { type = 'underlap'; tx = sd * (13 + R() * 5); tz = Math.min(-5, A[ci].z + 12 + R() * 8); v = 6.6; }
        else if (r < (tn(i) === 'check' ? .8 : tn(i) === 'thirdman' ? .5 : .7)) {
          const d0 = hyp(a.x - cx, a.z - A[ci].z), side = (a.x >= cx ? 1 : -1) || sd;
          if (d0 <= 16) { type = 'check'; tx = clamp(cx + side * 10, -28, 28); tz = Math.min(A[ci].z - 8, a.z + 1); v = 5; }
          else if (tn(i) === 'drop') { type = 'drop'; tx = clamp(a.x + sd * 4, -30, 30); tz = a.z - 6; v = 4.4; }
          else { type = 'thirdman'; tx = a.x * .7; tz = Math.min(-6, lineZ + 5); v = 6.5; } }
        else { type = 'thirdman'; tx = a.x * .7; tz = Math.min(-6, lineZ + 5 + R() * 5); v = 6.5; } }
      else if (wing(a.role) || st(a.role)) { const pb = tn(i) === 'behind' ? .7 : tn(i) === 'check' ? .3 : tn(i) === 'inside' ? .5 : .55; if (r < pb) { type = 'behind'; tx = clamp(a.x * (st(a.role) ? 1 : tn(i) === 'inside' ? .35 : .6) + (R() - .5) * 8, -24, 24); tz = Math.min(-6, lineZ + 8 + R() * 10); v = 7 + R(); }
        else if (r < .8 || st(a.role)) { type = 'check'; tx = a.x + (cx - a.x) * .2; tz = a.z - 7 - R() * 4; v = 5.2; } else { type = 'hold'; } }
      tx = clamp(tx, -32.5, 32.5); tz = clamp(tz, -103, -2); const d = hyp(tx - a.x, tz - a.z), dur = v > 0 && d > .5 ? d / v : 0;
      a.run = { type, d0: type === 'hold' ? 0 : cm(R() * 1.6), dur: cm(dur), vx: dur ? (tx - a.x) / dur : 0, vz: dur ? (tz - a.z) / dur : 0 }; });
    /* linked rotations: a man who leaves his zone forward (an overlap, an underlap, a third man or a run in behind from midfield) is covered by
       the nearest idle team mate behind him, who slides 75 percent of the way into the space he left, half a second after he goes; no extra dice */
    A.forEach((a, i) => { const r = a.run; if (!['overlap', 'underlap', 'thirdman'].includes(r.type) && !(r.type === 'behind' && mid(a.role))) return;
      let bj = -1, bd = 24; A.forEach((b, j) => { if (j === i || j === ci || b.role === 'GK' || !['hold', 'support', 'check', 'drop'].includes(b.run.type) || b.cov) return; const e = hyp(b.x - a.x, b.z - a.z); if (e < bd && b.z <= a.z + 4) { bd = e; bj = j; } });
      if (bj < 0) return; const b = A[bj], tx = b.x + (a.x - b.x) * .75, tz = b.z + (a.z - b.z) * .75, d = hyp(tx - b.x, tz - b.z); if (d < 2) return; const v = 5.5, dur = d / v;
      b.cov = i; b.run = { type: 'cover', d0: cm(r.d0 + .5), dur: cm(dur), vx: (tx - b.x) / dur, vz: (tz - b.z) / dur }; });
    /* keep width and depth: check, support, cover and drop stay at least 8 m from the carrier and 5.5 m from each other, so a hold does not collapse around the ball */
    { const MIN_H = 8, MIN_M = 5.5, H = A[ci], ends = A.map((a, i) => { if (i === ci || a.role === 'GK') return [a.x, a.z]; const r = a.run, dur = r.dur || 0; return [a.x + r.vx * dur, a.z + r.vz * dur]; });
      const soft = a => ['hold', 'support', 'check', 'drop', 'cover'].includes(a.run.type);
      for (let pass = 0; pass < 6; pass++) A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; let [tx, tz] = ends[i];
        const dx = tx - H.x, dz = tz - H.z, d = hyp(dx, dz) || 1e-6; if (d < MIN_H) { tx = H.x + dx / d * MIN_H; tz = H.z + dz / d * MIN_H; }
        A.forEach((b, j) => { if (j === i || j === ci || b.role === 'GK') return; const ex = tx - ends[j][0], ez = tz - ends[j][1], e = hyp(ex, ez) || 1e-6; if (e < MIN_M) { const k = (MIN_M - e) / 2; tx += ex / e * k; tz += ez / e * k; ends[j][0] -= ex / e * k; ends[j][1] -= ez / e * k; } });
        ends[i] = [clamp(tx, -32.5, 32.5), clamp(tz, -103, -2)]; });
      /* a man who starts more than 10 m away may take a step to a better angle, but he must not walk in on the ball */
      A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; const d0 = hyp(a.x - H.x, a.z - H.z); if (d0 <= 10) return; let [tx, tz] = ends[i], d1 = hyp(tx - H.x, tz - H.z), floor = Math.max(MIN_H, d0 - 2); if (d1 >= floor) return;
        const dx = tx - H.x, dz = tz - H.z, d = hyp(dx, dz) || 1e-6; ends[i] = [clamp(H.x + dx / d * floor, -32.5, 32.5), clamp(H.z + dz / d * floor, -103, -2)]; });
      A.forEach((a, i) => { if (i === ci || a.role === 'GK' || !soft(a)) return; const [tx, tz] = ends[i], d = hyp(tx - a.x, tz - a.z), v = hyp(a.run.vx, a.run.vz) || (a.run.type === 'hold' ? 0 : 5), dur = v > 0 && d > .5 ? d / v : 0;
        a.run.dur = cm(dur); a.run.vx = dur ? (tx - a.x) / dur : 0; a.run.vz = dur ? (tz - a.z) / dur : 0; }); }
    A.forEach(a => { a.x = cm(a.x); a.z = cm(a.z); a.run.vx = cm(a.run.vx); a.run.vz = cm(a.run.vz); });
    // the defence: a unit at its line height, compact, shifted to the ball, with one man pressing; in a counter most are chasing back
    const shiftK = phase === 'switch' ? .62 : .5, cz = BL.cz * (phase === 'counter' ? .6 : 1), dj = phase === 'turnover' ? 3.4 : 1.2;
    const D = tmpl.map(([role, ox, oz, row]) => { const tx = ox * s * BL.cw + clamp(cx * shiftK, -12, 12), tz = lineZ + oz * cz; return { role, row, ox: ox * s * BL.cw, oz: oz * cz, x: tx + (R() - .5) * 2 * dj, z: tz + (R() - .5) * 2 * dj }; });
    if (phase === 'counter') { const back = D.map((d, i) => i).filter(i => D[i].row === 0).sort((a, b) => Math.abs(D[a].ox) - Math.abs(D[b].ox)).slice(0, 2);
      D.forEach((d, i) => { if (back.includes(i)) { d.ox = sgn(d.ox) * (5 + R() * 3); d.x = d.ox + clamp(cx * .5, -8, 8); return; } d.recover = 1; d.z = zc - 3 - R() * 14; d.x = clamp(d.x * .8 + (R() - .5) * 10, -32, 32); }); }
    let pi = 0, pd = 1e9; D.forEach((d, i) => { if (d.recover) return; const e = hyp(d.x - cx, d.z - zc); if (e < pd) { pd = e; pi = i; } });
    const pressure = R(), pdist = 7.5 + (1 - pressure) * 6, gx = -cx, gz = -zc, gl = hyp(gx, gz) || 1, pa = (R() - .5) * 1.2, ux = gx / gl, uz = gz / gl;
    D[pi].x = cx + (ux * SIM.DM.mcos(pa) - uz * SIM.DM.msin(pa)) * pdist; D[pi].z = zc + (uz * SIM.DM.mcos(pa) + ux * SIM.DM.msin(pa)) * pdist;
    D.forEach(d => { d.x = cm(clamp(d.x, -33, 33)); d.z = cm(clamp(d.z, -103, -1.5)); d.ox = cm(d.ox); d.oz = cm(d.oz); });
    const mph = Math.floor(R() * 15), wd = R() * 6.283, wind = [cm(mph * .447 * SIM.DM.msin(wd)), cm(mph * .447 * SIM.DM.mcos(wd))];
    const minute = 1 + Math.floor(R() * 90), gd = Math.floor(R() * 5) - 2, diff = o.difficulty == null ? .5 : clamp(+o.difficulty, 0, 1);
    const stateTxt = (gd === 0 ? 'Level' : gd > 0 ? (gd === 1 ? 'One up' : 'Two up') : gd === -1 ? 'One down' : 'Two down') + ', ' + minute + ' min';
    const DC = KC.team(seed, D.map(d => d.role), diff, 100), KCd = Object.assign(KC.make(seed, 150, 'GK', diff), { num: 1 });
    return { seed, k, phase, name: P.name, attF, defF, block, lineZ: cm(lineZ), cw: BL.cw, shiftK, A, D, carrier: ci, presser: pi, trig: cm(.7 + R() * .9), pressure: cm(pressure),
      wind, mph, minute, gd, stateTxt, diff, limit: gd < 0 && minute > 80 ? 11 : 14, vdef: cm(5.0 + 1.8 * diff), vpress: cm(5.6 + 1.4 * diff), react: cm(.42 - .16 * diff),
      /* the pitch and the players' bodies from a hash of the seed (not the moment's RNG): wet one day in four; every man his own top speed, drive and reactions */
      wet: PH.profile(seed, 999).a0 > 10.6, AC, DC, KC: KCd, AP: AC.map(KC.body), DP: DC.map(KC.body), KP: KC.body(KCd) };
  }
  // ---- time: where everyone is at T, given what the ball has done (events: hold, carry, flight) ----
  const start = M => [{ t: 0, kind: 'hold', i: M.carrier, at: [M.A[M.carrier].x, M.A[M.carrier].z] }];
  /* a run is a set line at its pace, but he gets there with a real start: v(u) = V (1 - e^(-u/tau)), tau = V / a0, so the first steps are slow */
  const runK = (M, i) => { const a = M.A[i], r = a.run, V = hyp(r.vx, r.vz), P = (M.AP && M.AP[i]) || PH.AVG; return { V, tau: V > 0 ? V / P.a0 : 1 }; };
  /* runs bend: a run in behind starts across the line and curls in (staying onside), an overlap arcs wide round the man on the ball,
     a check comes short on a slight curve. The bend is a parabola off the chord, h = bend L 4q(1 - q), and it is traction limited:
     its peak curvature 8 bend / L is held under the grip the run can use sideways at its pace (6 m/s2 dry, 4.8 wet: bend <= 6 L / (8 V^2)) */
  const BEND = { behind: .14, overlap: .12, underlap: -.08, check: .06, thirdman: .08, support: .04 };
  const runB = (M, i, V, S) => { const a = M.A[i], b = BEND[a.run.type] || 0, L = V * S; if (!b || L < 2) return 0; const lim = (M.wet ? 4.8 : 6) * L / (8 * V * V), k = Math.abs(b) < lim ? Math.abs(b) : lim; return (b < 0 ? -k : k) * (a.x > 0 ? -1 : 1); };
  function runPos(M, i, T) { const a = M.A[i], r = a.run, u = clamp(T - r.d0, 0, r.dur), x = T - r.d0 - r.dur; if (u <= 0) return [a.x, a.z]; const { V, tau } = runK(M, i); if (V <= 0) return [a.x, a.z];
    const s = u - tau * (1 - PH.mexp(-u / tau)), S = r.dur - tau * (1 - PH.mexp(-r.dur / tau)), q = S > 0 ? s / S : 1, bd = runB(M, i, V, S), h = bd * V * S * 4 * q * (1 - q);
    const p = [a.x + r.vx * s - r.vz / V * h, a.z + r.vz * s + r.vx / V * h]; if (x <= 0) return p;
    /* the run does not stop dead: he bleeds his end speed over about 0.4 s (tau 0.13) */ const ve = runVel(M, i, r.d0 + r.dur - 1e-6), g = .13 * (1 - PH.mexp(-x / .13)); return [p[0] + ve[0] * g, p[1] + ve[1] * g]; }
  function runVel(M, i, T) { const r = M.A[i].run, u = T - r.d0; if (u <= 0) return [0, 0]; if (u >= r.dur) { const ve = runVel(M, i, r.d0 + r.dur - 1e-6), k = PH.mexp(-(u - r.dur) / .13); return [ve[0] * k, ve[1] * k]; } const { V, tau } = runK(M, i); if (V <= 0) return [0, 0]; const f = 1 - PH.mexp(-u / tau);
    const s = u - tau * (1 - PH.mexp(-u / tau)), S = r.dur - tau * (1 - PH.mexp(-r.dur / tau)), q = S > 0 ? s / S : 1, bd = runB(M, i, V, S), dh = S > 0 ? bd * V * 4 * (1 - 2 * q) * f : 0;
    return [r.vx * f - r.vz / V * dh, r.vz * f + r.vx / V * dh]; }
  /* ---- M3 perception: mates read the pass being aimed; holding a through ball calls the runner on, timed against the offside line ---- */
  function readAim(M, S, B, AL, h) { const L = hyp(AL.dx, AL.dz) || 1, ux = AL.dx / L, uz = AL.dz / L; let bi = -1, bs = -1e9, s2 = -1e9;
    S.A.forEach((p, i) => { if (i === h || M.A[i].role === 'GK') return; const rx = p[0] - B[0], rz = p[1] - B[1], al = rx * ux + rz * uz, lat = Math.abs(rx * uz - rz * ux); if (al < 1) return;
      const sc = -lat / (2.5 + .2 * al) - .04 * Math.max(0, al - L - 6) - .02 * Math.max(0, L - al - 14); if (sc > bs) { s2 = bs; bs = sc; bi = i; } else if (sc > s2) s2 = sc; });
    return bi < 0 ? { i: -1, conf: 0 } : { i: bi, conf: cm(clamp((bs - s2) / .8, 0, 1) * clamp(1.6 + bs, 0, 1)) }; }
  const lineOf = S => S.D.map(d => d[1]).concat([S.K[1]]).sort((a, b) => b - a)[1];
  function callAt(ev, i, T) { let c = null; for (const x of ev) if (x.kind === 'call' && x.c === i && x.t <= T + 1e-9) c = x; return c; }
  /* a called run: after his read (rc) he goes to g, timed so he reaches it as the ball is played (tr), easing in so he is at speed on the line, then on to q */
  /* a called run: he waits, then goes from still onto g, driving at up to CA m/s2 to his top speed V, and runs on through g to q at V,
     timed to reach g at the release when there is time. A late call no longer squeezes the burst into the time left (that reached
     twice his speed and read as a warp): he goes at once and gets there late instead */
  const JOCKEY = 2.6, CA = 7;
  function callPos(c, T) { const u = T - c.t - c.rc; if (u <= 0) return c.from.slice(); const d1 = hyp(c.g[0] - c.from[0], c.g[1] - c.from[1]), d2 = hyp(c.q[0] - c.g[0], c.q[1] - c.g[1]);
    if (c.role !== 'run') { const t1 = Math.max(c.tr - c.t - c.rc, d1 / c.V, .05); if (u < t1) return [c.from[0] + (c.g[0] - c.from[0]) * u / t1, c.from[1] + (c.g[1] - c.from[1]) * u / t1];
      const w = d2 > .01 ? Math.min(1, (u - t1) * c.V / d2) : 1; return [c.g[0] + (c.q[0] - c.g[0]) * w, c.g[1] + (c.q[1] - c.g[1]) * w]; }
    const V = c.V, ta = V / CA, dA = .5 * CA * ta * ta, tg = d1 <= dA ? Math.sqrt(2 * d1 / CA) : ta + (d1 - dA) / V, w = u - Math.max(0, c.tr - c.t - c.rc - tg); if (w <= 0) return c.from.slice();
    const s = Math.min(d1 + d2, w < ta ? .5 * CA * w * w : dA + V * (w - ta)); if (s <= d1) { const f = d1 > 1e-6 ? s / d1 : 1; return [c.from[0] + (c.g[0] - c.from[0]) * f, c.from[1] + (c.g[1] - c.from[1]) * f]; }
    const f = d2 > .01 ? (s - d1) / d2 : 1; return [c.g[0] + (c.q[0] - c.g[0]) * f, c.g[1] + (c.q[1] - c.g[1]) * f]; }
  /* raw scripted spot (no check-back): used so recovery can sample its own start without recursing */
  function rawAt(M, ev, i, T) { const c = ev && callAt(ev, i, T); return c ? callPos(c, T) : runPos(M, i, T); }
  /* a ball is coming for him: an in-flight pass aimed at him, or a hold that just arrived */
  const ballFor = (ev, i, T) => { for (const x of ev) { if (x.kind === 'flight' && x.recv === i && x.t <= T + 1e-9 && T <= x.t1 + .45) return true; if (x.kind === 'hold' && x.i === i && x.t > 0 && Math.abs(x.t - T) < .05) return true; } return false; };
  /* base line height without tracking (same rule stepDefs starts from): recovery aims just behind it */
  /* how far ahead of the ball their back line holds. Free eleven: a block that has been played through drops to keep 15 m of cover
     in front of the ball, so the game does not get squeezed into a strip between our box and a static high line */
  const lineGap = M => (M.eleven ? 15 : 7);
  const baseLine = (M, b) => Math.max(M.lineZ, Math.min(-6, b[1] + lineGap(M)));
  function divertT(ev, after, i) { let d = null; for (const x of ev) if (x.kind === 'flight' && x.t + 1e-9 >= after && x.recv !== i) d = d == null ? x.t : Math.min(d, x.t); return d; }
  /* a runner only peels back if he is actually offside (beyond the ball and the second last opponent) and unused. A man who is
     onside, or who is chasing a through ball already played or being aimed, keeps going; ending his script does not yank him off the chase.
     Layer checkback only brings the drop earlier (during the aim) for those unused offside men. */
  function defLineRaw(M, ev, T) {
    /* second last opponent, stepping the defence against raw attacker scripts so recoverAt never calls stateAt (that would recurse) */
    if (ev._rsBusy) return ev._rsLine != null ? ev._rsLine : Math.max(M.lineZ, Math.min(-6, ballAt(M, ev, T)[1] + lineGap(M)));
    ev._rsBusy = true; const k = Math.max(0, Math.floor(T * 10 + 1e-6));
    const cloneD = D => D.map(p => { const q = [p[0], p[1]]; q.A = PH.agent(p.A.p[0], p.A.p[1], p.A.P, { v: p.A.v.slice(), h: p.A.h.slice() }); q.A.goal = p.A.goal ? p.A.goal.slice() : [p[0], p[1]]; return q; });
    const freshD = () => M.D.map((d, j) => { const p = [d.x, d.z]; p.A = PH.agent(d.x, d.z, (M.DP && M.DP[j]) || PH.AVG, { h: [0, -1] }); p.A.goal = [d.x, d.z]; return p; });
    ev._rs = ev._rs && ev._rs.n === ev.length && ev._rs.hist ? ev._rs : { n: ev.length, k: 0, hist: [freshD()] };
    while (ev._rs.k < k) { const next = cloneD(ev._rs.hist[ev._rs.k]); stepDefs(M, ev, next, ev._rs.k / 10, .1, true); ev._rs.k++; ev._rs.hist[ev._rs.k] = next; }
    let D = ev._rs.hist[k]; const rem = T - k / 10;
    if (rem > 1e-6) { D = cloneD(D); stepDefs(M, ev, D, k / 10, rem, true); }
    const zs = D.map(p => p[1]).concat([keeperAt(ballAt(M, ev, T))[1]]).sort((a, b) => b - a); ev._rsLine = zs[1]; ev._rsBusy = false; return zs[1]; }
  function isOffsidePos(M, ev, T, p) { const b = ballAt(M, ev, T), second = defLineRaw(M, ev, T); return p[1] > (b[1] > second ? b[1] : second) + 0.05 && p[1] > -52.5; }
  function reachOn(M, ev, i, x, vmax) { x._rn = x._rn || {}; if (x._rn[i] != null) return x._rn[i] < 0 ? null : x._rn[i];
    if (x.recv === i) return (x._rn[i] = x.t);
    for (let t = x.t; t <= x.t1 + 1.4 + 1e-9; t = +(t + .1).toFixed(3)) {
      const p = rawAt(M, ev, i, Math.max(x.t, Math.min(t, x.t1))), tLeft = Math.max(.2, x.t1 - Math.max(t, x.t) + 1.4);
      if (hyp(p[0] - x.to[0], p[1] - x.to[1]) <= vmax * tLeft + 3.5) return (x._rn[i] = t); }
    x._rn[i] = -1; return null; }
  /* who goes for a played ball. Old moments: the receiver, or anyone who can reach a forward ball. Free eleven: the receiver only; a ball with
     no receiver (into space, loose) gets the one mate who reaches it first. The rest keep their lanes instead of all converging on the landing */
  function chaseOk(M, ev, i, x, vmax) {
    if (x.recv === i) return true;
    if (!M.eleven) return x.to[1] > x.from[1] + 8;
    if (x.recv != null && x.recv >= 0) return false;
    if (!(x.to[1] > x.from[1] + 8)) return false;
    if (x._c1 == null) { let bj = -1, bt = 1e9; M.A.forEach((a, j) => { if (a.role === 'GK') return; const p0 = rawAt(M, ev, j, x.t); if (hyp(p0[0] - x.from[0], p0[1] - x.from[1]) < 1.5) return;
        const vj = (M.AP && M.AP[j] && M.AP[j].vmax) || 8.4, t = reachOn(M, ev, j, x, vj); if (t != null && t < bt) { bt = t; bj = j; } }); x._c1 = bj; }
    return i === x._c1; }
  /* hold: once he has gone for the ball, keep the chase for posing even after the window, so ending it cannot snap him back onto his script */
  function chaseFlight(M, ev, i, T, hold) { if (!ev) return null; const vmax = (M.AP && M.AP[i] && M.AP[i].vmax) || 8.4; let hit = null;
    /* only a ball already played, and only if it is for him or a through ball in behind he can reach: a called run stays on callPos until then,
       so he is not yanked toward the landing (and offside) during the aim, and an unused runner can still check back */
    for (const x of ev) {
      if (x.kind === 'flight' && x.t <= T + 1e-9 && (hold || T <= x.t1 + 1.8)) {
        /* a through ball in behind, not every forward pass: in Free eleven a short build-up ball must not pull the whole eleven onto the receiver */
        if (!chaseOk(M, ev, i, x, vmax)) continue;
        const tOn = reachOn(M, ev, i, x, vmax); if (tOn != null && T >= tOn - 1e-9) hit = { t: x.t, t1: x.t1, to: x.to, recv: x.recv, on: tOn, tEnd: x.t1 + 1.8 }; } }
    return hit; }
  /* every ball he has already gone for, in time order: a new flight must continue from the last chase, not restart from a later scripted pose */
  function chaseChain(M, ev, i, T) { if (!ev) return []; const vmax = (M.AP && M.AP[i] && M.AP[i].vmax) || 8.4, segs = [];
    for (const x of ev) {
      if (x.kind === 'flight' && x.t <= T + 1e-9) {
        if (!chaseOk(M, ev, i, x, vmax)) continue;
        const tOn = reachOn(M, ev, i, x, vmax); if (tOn != null && T >= tOn - 1e-9) segs.push({ t: x.t, t1: x.t1, to: x.to, recv: x.recv, on: tOn, tEnd: x.t1 + 1.8 }); } }
    return segs; }
  const chasing = (M, ev, i, T) => !!chaseFlight(M, ev, i, T);
  function recoverAt(M, ev, i, T, p) { if (!ev || holderAt(ev, T) === i) return p;
    const c = callAt(ev, i, T), early = LY.checkback; let t0 = null;
    const ok = (td) => { const pD = rawAt(M, ev, i, td); const fl = chaseFlight(M, ev, i, td); if (fl && td >= fl.t) return false; return isOffsidePos(M, ev, td, pD); };
    if (c && c.role === 'run') { const got = ev.some(x => x.kind === 'flight' && x.recv === i && x.t + 1e-9 >= c.t); if (!got) {
      const cands = [], divert = divertT(ev, c.t, i);
      if (early) { const gate = Math.max(c.t + c.rc + .55, Math.min(c.tr + .55, c.t + c.rc + 1.2)); [gate, c.tr + .75, c.tr + 1.4, c.tr + 2.0].concat(divert != null ? [divert + .35] : []).forEach(td => { if (ok(td)) cands.push(td); }); }
      else { const tds = [divert != null ? divert + .35 : c.tr + 1.4, c.tr + 2.0]; tds.forEach(td => { if (ok(td)) cands.push(td); }); }
      if (cands.length) t0 = Math.min.apply(null, cands); } }
    else { const r = M.A[i].run; if (r && r.type !== 'hold' && r.dur > 0) {
      const cands = [], end = r.d0 + r.dur + .35, divert = divertT(ev, r.d0, i);
      if (early) { const deep = r.type === 'behind' || r.type === 'thirdman', commit = deep ? Math.min(r.dur, 1.05) : r.dur, ts = r.d0 + commit + (deep ? .4 : .35);
        if (ok(ts)) cands.push(ts); if (end > ts + .05 && ok(end)) cands.push(end); if (divert != null && ok(divert + .35)) cands.push(divert + .35); }
      else { if (ok(end)) cands.push(end); if (divert != null && ok(divert + .35)) cands.push(divert + .35); }
      if (cands.length) t0 = Math.min.apply(null, cands); } }
    if (t0 == null || T < t0) return p;
    const fl = chaseFlight(M, ev, i, T); if (fl && t0 >= fl.t) return p; /* a through ball was already on: never start a drop after it */
    /* freeze the check-back target at t0 so a moving ball or line cannot yank him (that read as a teleport) */
    const b0 = ballAt(M, ev, t0), L0 = defLineRaw(M, ev, t0), p0 = rawAt(M, ev, i, t0), line = b0[1] > L0 ? b0[1] : L0, tgtZ = Math.min(p0[1], line - (early ? 1.0 : 0.8)), tgtX = p0[0] * .9 + b0[0] * .1;
    if (p0[1] <= tgtZ + .15) return p; /* already onside enough at the start: stay on his script */
    const dist = hyp(tgtX - p0[0], tgtZ - p0[1]), dur = early ? Math.max(1.6, dist / 5.4) : Math.max(1.8, dist / 5.2); /* peak ease ~8 m/s, never a sprint teleport */
    const u = clamp((T - t0) / dur, 0, 1), e = u * u * (3 - 2 * u); /* smoothstep, no kink at the ends */
    return [p0[0] + (tgtX - p0[0]) * e, p0[1] + (tgtZ - p0[1]) * e]; }
  function seekPos(p0, t0, tgt, T, V, a0, v0) { const d = hyp(tgt[0] - p0[0], tgt[1] - p0[1]); if (d < .08 || T <= t0) return p0.slice();
    const a = Math.max(5, a0 || 8), vI = Math.max(0, Math.min(V, v0 || 0)), w = T - t0, dBrake0 = vI * vI / (2 * a);
    /* accel from vI, optional cruise at V, then brake so he arrives at rest instead of planting at full speed */
    let s;
    if (d <= dBrake0 + 1e-9) { const tb = vI / a; s = w >= tb ? d : Math.min(d, Math.max(0, vI * w - .5 * a * w * w)); }
    else {
      const dUp = (V * V - vI * vI) / (2 * a), dDn = V * V / (2 * a);
      if (d <= dUp + dDn + 1e-9) {
        const vp = Math.min(V, Math.sqrt(Math.max(0, a * d + .5 * vI * vI))), tUp = Math.max(0, (vp - vI) / a), tDn = vp / a;
        if (w >= tUp + tDn) s = d;
        else if (w < tUp) s = vI * w + .5 * a * w * w;
        else { const wb = w - tUp; s = vI * tUp + .5 * a * tUp * tUp + vp * wb - .5 * a * wb * wb; }
      } else {
        const tUp = (V - vI) / a, tCr = (d - dUp - dDn) / V, tDn = V / a;
        if (w >= tUp + tCr + tDn) s = d;
        else if (w < tUp) s = vI * w + .5 * a * w * w;
        else if (w < tUp + tCr) s = vI * tUp + .5 * a * tUp * tUp + V * (w - tUp);
        else { const wb = w - tUp - tCr; s = d - dDn + V * wb - .5 * a * wb * wb; }
      }
    }
    const f = d > 1e-9 ? Math.max(0, Math.min(1, s / d)) : 1;
    return [p0[0] + (tgt[0] - p0[0]) * f, p0[1] + (tgt[1] - p0[1]) * f]; }
  /* true while recoverAt is pulling him back (for labels and arrows); a chaser is never 'checking' */
  function checkingBack(M, ev, i, T) { if (!ev || chasing(M, ev, i, T)) return false; const raw = rawAt(M, ev, i, T), p = recoverAt(M, ev, i, T, raw); return p[1] < raw[1] - .25; }
  /* the label a mate shows in play (edge chevron, on-screen tag, run arrow): one source for the game and the tests */
  function runLabel(M, ev, i, T) { const a = M.A[i]; if (!a) return { back: false, run: false, text: '' }; const back = checkingBack(M, ev, i, T), ch = chasing(M, ev, i, T);
    const c = ev && callAt(ev, i, T), typ = (c && c.role && c.role !== 'run' && T >= c.t + (c.rc || 0) - .9) ? c.role : a.run.type;
    const run = back || ch || (c && T >= c.t + (c.rc || 0) - .9 && T <= (c.tr || c.t) + 4) || (a.run.type !== 'hold' && T >= a.run.d0 - .9 && T <= a.run.d0 + a.run.dur);
    return { back, run, hot: !back && run && (ch || typ === 'behind' || typ === 'overlap' || typ === 'thirdman'), text: back ? 'checking' : run ? (typ === 'behind' || ch ? 'in behind' : typ === 'check' ? 'showing' : typ === 'overlap' || typ === 'underlap' ? 'overlap' : 'moving') : '' }; }
  /* after a back pass or a later hold, mates are reshaped: one offers into the vacated lane, anyone who has drifted too close steps out to width */
  function shapeAt(M, ev, i, T, p) { let sh = null; for (const e of ev) if (e.kind === 'shape' && e.c === i && e.t <= T + 1e-9) sh = e; if (!sh) return p;
    const L = hyp(sh.g[0] - sh.from[0], sh.g[1] - sh.from[1]) || 1, dur = L / (sh.v || 5), u = clamp((T - sh.t) / dur, 0, 1), e2 = u * u * (3 - 2 * u);
    return [sh.from[0] + (sh.g[0] - sh.from[0]) * e2, sh.from[1] + (sh.g[1] - sh.from[1]) * e2]; }
  function reshapeHold(M, ev, h, vacated, T, except) { if (!ev || h < 0 || M.eleven) return; const S = stateAt(M, T, ev), H = S.A[h]; if (!H) return;
    const MIN_H = 8, skip = new Set([h].concat(except == null || except < 0 ? [] : [except])), running = (i) => { const r = M.A[i] && M.A[i].run; return r && ['behind', 'overlap', 'underlap', 'thirdman'].includes(r.type) && T < r.d0 + r.dur + .3; }, busy = (i) => running(i) || chasing(M, ev, i, T);
    const used = new Set(), push = (i, g, type, v) => { if (skip.has(i) || used.has(i) || busy(i) || !S.A[i]) return; used.add(i); ev.push({ t: cm(T), kind: 'shape', c: i, from: S.A[i].map(cm), g: [cm(clamp(g[0], -32.5, 32.5)), cm(clamp(g[1], -103, -2))], v: cm(v || 5), type }); };
    if (vacated && hyp(vacated[0] - H[0], vacated[1] - H[1]) > 4) { let bi = -1, bd = 28; S.A.forEach((p, i) => { if (skip.has(i) || !p || M.A[i].role === 'GK' || busy(i)) return; const e = hyp(p[0] - vacated[0], p[1] - vacated[1]); const mid = /CM|DM|AM|LM|RM|WB|ST/.test(M.A[i].role || ''); if (e < bd && (mid || e < 16)) { bd = e; bi = i; } });
      if (bi >= 0) { let tx = vacated[0], tz = Math.min(-4, vacated[1] + 3), dx = tx - H[0], dz = tz - H[1], d = hyp(dx, dz) || 1; if (d < MIN_H) { tx = H[0] + dx / d * MIN_H; tz = H[1] + dz / d * MIN_H; } push(bi, [tx, tz], 'offer', 6.2); } }
    S.A.forEach((p, i) => { if (skip.has(i) || !p || M.A[i].role === 'GK' || used.has(i) || busy(i)) return; const dx = p[0] - H[0], dz = p[1] - H[1], d = hyp(dx, dz) || 1e-6; if (d >= MIN_H) return;
      let ux = dx / d, uz = dz / d; if (d < 2) { ux = Math.sign(p[0] - H[0] || 1); uz = -.4; const n = hyp(ux, uz); ux /= n; uz /= n; } push(i, [H[0] + ux * MIN_H, H[1] + uz * MIN_H], 'space', 4.8); }); }
  function runAt(M, ev, i, T) {
    const raw = rawAt(M, ev, i, T), rec = recoverAt(M, ev, i, T, raw), ch = chaseFlight(M, ev, i, T, true), posedAt = t => shapeAt(M, ev, i, t, recoverAt(M, ev, i, t, rawAt(M, ev, i, t))); if (!ch) return posedAt(T);
    const react = (M.AP && M.AP[i] && M.AP[i].react) || .25, V = (M.AP && M.AP[i] && M.AP[i].vmax) || 8.4, a0 = Math.max(6, (M.AP && M.AP[i] && M.AP[i].a0) || 9.6);
    /* keep a pre-release aim chase going through the flight's react window, then bend toward the real landing from where he already is;
       once he has gone, he stays on that path and eases to a stop at the landing, so dropping out of range cannot snap him back onto his script.
       Until that first step, and as the start of the ease, stay on the shaped pose so a late chase cannot yank him off a reshape or a finished run. */
    const segs = chaseChain(M, ev, i, T); if (ch.aim && !segs.some(s => s.aim && s.t === ch.t)) segs.push(ch); if (!segs.length) segs.push(ch);
    const tFirst = Math.max(segs[0].t + react, segs[0].on || segs[0].t); if (T <= tFirst) return posedAt(T);
    let p = posedAt(tFirst), tP = tFirst;
    const dt0 = .05, q0 = posedAt(Math.max(0, tFirst - dt0));
    const bx = segs[0].to[0] - p[0], bz = segs[0].to[1] - p[1], bL = hyp(bx, bz) || 1;
    let v0 = Math.max(0, ((p[0] - q0[0]) / dt0) * bx / bL + ((p[1] - q0[1]) / dt0) * bz / bL);
    for (let k = 0; k < segs.length; k++) { const s = segs[k], tS = Math.max(tP, s.t + react, s.on || s.t), tN = k + 1 < segs.length ? Math.min(T, segs[k + 1].t + react) : T;
      if (tN > tS) { p = seekPos(p, tS, s.to, tN, V, a0, v0); tP = tN; v0 = 0; } }
    return p; }

  function velAt(M, ev, i, T) { const a = runAt(M, ev, i, T), b = runAt(M, ev, i, T + .05); return [(b[0] - a[0]) / .05, (b[1] - a[1]) / .05]; }
  /* receive-into-run: a hold after a pass keeps arrival speed for a few strides (tau decay), so the next touch is not a static plant.
     Through balls (fast arrival) keep more; a heavy first touch under pressure runs on further but is less killed. Cap ~5 m. */
  /* aim-steered receive: optional e.steer [dx, dz] bends the take-on toward the pull over ~0.65 s so he opens / takes steps into the next strike */
  function holdCoast(e, T) { if (!e || !LY.coast || !e.v || !(e.v[0] || e.v[1])) return { p: e.at.slice(), v: [0, 0], u: 0 };
    const sp0 = hyp(e.v[0], e.v[1]); if (sp0 < .45) return { p: e.at.slice(), v: [0, 0], u: 0 };
    /* a few strides: keep most of the arrival speed, decay over ~1.1 s, cap about 5 m (heavy touch runs on a touch longer) */
    const u = Math.max(0, T - e.t), TAKE = 1.15, STOP = .4, keep = clamp(.55 + .4 * clamp(sp0 / 6.5, 0, 1), .55, .95);
    const heavy = (e.touch || 0) > .7, tau = heavy ? 1.25 : 1.05, cap = heavy ? 5.8 : 5.0;
    const fadeAt = w => { if (w >= TAKE) return 0; if (w <= TAKE - STOP) return 1; const x = (w - (TAKE - STOP)) / STOP; return 1 - x * x * (3 - 2 * x); };
    const inst = w => sp0 * keep * PH.mexp(-Math.max(0, w) / tau) * fadeAt(w);
    const travel = wMax => { const u1 = Math.max(0, Math.min(wMax, TAKE)); let d = 0, t = 0; while (t < u1 - 1e-9) { const t1 = Math.min(u1, t + .05), step = inst((t + t1) / 2) * (t1 - t); if (d + step >= cap) return cap; d += step; t = t1; } return d; };
    const uu = u < TAKE ? u : TAKE, dist = travel(uu), ux0 = e.v[0] / sp0, uz0 = e.v[1] / sp0, speed = (u < TAKE && dist < cap - 1e-6) ? inst(uu) : 0;
    const st = LY.steer && e.steer && (e.steer[0] || e.steer[1]) ? e.steer : null;
    if (!st) return { p: [e.at[0] + ux0 * dist, e.at[1] + uz0 * dist], v: [ux0 * speed, uz0 * speed], u };
    /* steered: the path is walked, not rotated. Before the pull (sT) he runs on his arrival line; after it the run bends toward the pull
       over 0.65 s. Changing the pull only changes the path from sT on, so a new pull never moves where he already was */
    const sl = hyp(st[0], st[1]) || 1, sx = st[0] / sl, sz = st[1] / sl, sT = e.sT != null ? e.sT - e.t : 0, D = travel;
    const dirAt = w => { const b = clamp((w - sT) / .65, 0, .82); let x = ux0 * (1 - b) + sx * b, z = uz0 * (1 - b) + sz * b; const n = hyp(x, z) || 1; return [x / n, z / n]; };
    let px = e.at[0], pz = e.at[1], tw = 0, d0 = 0; while (tw < uu - 1e-9) { const t1 = Math.min(uu, tw + .05), d1 = D(t1), q = dirAt((tw + t1) / 2); px += q[0] * (d1 - d0); pz += q[1] * (d1 - d0); tw = t1; d0 = d1; }
    const q = dirAt(uu); return { p: [px, pz], v: [q[0] * speed, q[1] * speed], u }; }
  /* stamp a steer on the active receive hold (aim pull); returns the hold or null */
  function steerHold(ev, h, steer, sT) { if (!LY.steer || !ev || h < 0 || !steer) return null; let ho = null; for (const e of ev) if (e.kind === 'hold' && e.i === h && e.v) ho = e;
    if (!ho || hyp(steer[0], steer[1]) < .5) return ho; ho.steer = [cm(steer[0]), cm(steer[1])]; if (sT != null) ho.sT = cm(Math.max(ho.t, sT)); return ho; }
  function posAt(M, ev, i, T) { let e = null; for (const x of ev) if (x.t <= T + 1e-9 && x.i === i && (x.kind === 'hold' || x.kind === 'carry')) e = x;
    for (const x of ev) if (x.kind === 'flight' && x.recv === i && x.rt && x.rt.length > 1 && x.t <= T + 1e-9 && (!e || x.t > e.t) && T < x.t1 + 1e-9) {
      const u = (T - x.t) / 0.05, k = Math.max(0, Math.min(Math.floor(u), x.rt.length - 2)), f = Math.max(0, Math.min(u - k, 1)), a = x.rt[k], b = x.rt[k + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
    if (!e) return runAt(M, ev, i, T); if (e.kind === 'carry') { if (e.dr) { const q = PH.dribbleAt(e.dr, T - e.t), w = PH.carryPt(e.dr, q.s); return [e.from[0] + w[0], e.from[1] + w[1]]; } const u = clamp((T - e.t) / Math.max(1e-4, e.t1 - e.t), 0, 1), e2 = u * u * (3 - 2 * u); return [e.from[0] + (e.to[0] - e.from[0]) * e2, e.from[1] + (e.to[1] - e.from[1]) * e2]; }
    return holdCoast(e, T).p; }
  function evAt(ev, T) { let e = ev[0]; for (const x of ev) if (x.t <= T + 1e-9 && x.kind !== 'call' && x.kind !== 'shape') e = x; return e; }
  /* a v2 log carries its world: read the ball from its history (a flight there has no landing until it is taken) */
  function ballAt(M, ev, T) { if (ev && ev._W) { const W = ev._W; if (API.stateAt !== stateAt && W.M === M) { const S = API.stateAt(M, T, ev); if (S && S.ball) return [S.ball[0], S.ball[1]]; } return [W.ball.p[0], W.ball.p[2]]; }
    const e = evAt(ev, T); if (e.kind === 'hold') return holdCoast(e, T).p; if (e.kind === 'carry' && e.dr) { const q = PH.dribbleAt(e.dr, T - e.t), s = q.s + q.ahead < e.dr.d + .3 ? q.s + q.ahead : e.dr.d + .3; const w = PH.carryPt(e.dr, s); return [e.from[0] + w[0], e.from[1] + w[1]]; } if (e.kind === 'carry') return e.to.slice(); const u = clamp((T - e.t) / (e.t1 - e.t), 0, 1); return [e.from[0] + (e.to[0] - e.from[0]) * u, e.from[1] + (e.to[1] - e.from[1]) * u]; }
  const holderAt = (ev, T) => { const e = evAt(ev, T); return e.kind === 'flight' ? -1 : e.i; };
  function stepDefs(M, ev, Dp, s, dt, raw) { const b = ballAt(M, ev, s), h = holderAt(ev, s), A = M.A.map((a, i) => (raw ? rawAt : posAt)(M, ev, i, s)), sh = clamp(b[0] * M.shiftK, -12, 12);
    /* line height follows the ball, never deeper than 6 m; the offside trap: when the holder is pressed tight (he cannot play forward
       cleanly) and nobody has started a run in behind, the back line steps up together, up to 3 m */
    /* M3: defenders read runs, never the aim: each sees a called run (or a decoy) only after his own lag (card awareness, about 0.25 to 0.6 s) */
    const CL = ev.filter(e => e.kind === 'call' && e.role !== 'support' && s >= e.t + e.rc), lagOf = j => (M.DP && M.DP[j] && M.DP[j].rlag) || .42, seen = (c, j) => s >= c.t + c.rc + lagOf(j) ? (raw ? rawAt : posAt)(M, ev, c.c, Math.max(c.t, s - lagOf(j))) : null;
    let L = Math.max(M.lineZ, Math.min(-6, b[1] + lineGap(M))), pj = -1;
    if (h >= 0) { let pn = 9; Dp.forEach(p => { const e = hyp(p[0] - b[0], p[1] - b[1]); if (e < pn) pn = e; }); const run = M.A.some((a, i) => i !== h && a.run.type === 'behind' && s >= a.run.d0) || CL.length > 0;
      if (pn < 2.5 && !run && b[1] < L - 10) L -= 3 * clamp((2.5 - pn) / 1.5, 0, 1); }
    /* a fair window on the ball (calm; the press layer keeps the M5 press): the presser reads a new touch for 0.4 s before he goes, and
       jockeys 1.3 m off him until the touch is JOCKEY s old, then steps in to tackle (rules.closedAt counts the same grace) */
    let th = 0; if (h >= 0) for (const x of ev) if (x.kind === 'hold' && x.i === h && x.t <= s + 1e-9) th = x.t;
    if (h >= 0 && s >= M.trig && (th === 0 || LY.press || s >= th + .4)) { let best = 1e9; Dp.forEach((p, j) => { const e = hyp(p[0] - b[0], p[1] - b[1]); if (e < best) { best = e; pj = j; } }); }
    /* M5 press on the pass: once a ball is played and he has read it (0.3 s), the man nearest where it is going (inside 14 m, a back row man
       only inside 9 m) closes the receiver, aiming for his goal side of the arrival spot, so the receiver meets pressure as he controls */
    const fe = h < 0 ? evAt(ev, s) : null, fl = OPT.onPass && fe && fe.kind === 'flight' && fe.to && s >= fe.t + .3 && s >= M.trig ? fe : null; let pbt = null;
    if (fl) { let best = 14; Dp.forEach((p, j) => { if (M.D[j].recover) return; const e = hyp(p[0] - fl.to[0], p[1] - fl.to[1]); if (M.D[j].row === 0 && !OPT.backStep) return; if (e < best) { best = e; pj = j; } });
      if (pj >= 0) { const gl = hyp(fl.to[0], fl.to[1]) || 1; pbt = [fl.to[0] - fl.to[0] / gl * 1.5, fl.to[1] - fl.to[1] / gl * 1.5]; } }
    /* M5 pressing in pairs: on a trigger (the holder within 12 m of a touchline, he took a ball played backward, he is carrying it back toward
       his own goal, or the block is a high press) and with the first man inside 6 m, the next nearest midfielder or forward (inside 18 m) closes the inside escape: he runs onto the lane to the nearest inside
       short option, a third of the way out from the ball, or tucks in 2.5 m inside the holder when there is none. The back row never joins */
    let p2 = -1, p2t = null; if (OPT.pair && pj >= 0 && (h >= 0 || fl)) { const B = fl ? fl.to : b, wide = Math.abs(B[0]) > 22; let lf = fl; if (!lf) for (const e of ev) if (e.kind === 'flight' && e.t1 <= s + 1e-9) lf = e;
      const back = lf && lf.to && lf.from && lf.to[1] < lf.from[1] - 3 && (fl || s - lf.t1 < 2.5), d1 = hyp(Dp[pj][0] - B[0], Dp[pj][1] - B[1]);
      const turned = h >= 0 && !fl && velAt(M, ev, h, s)[1] < -.5;
      if ((wide || back || turned || M.block === 'high') && d1 < (fl ? 12 : 6)) { let bd = 18; Dp.forEach((p, j) => { if (j === pj || M.D[j].row === 0 || M.D[j].recover) return; const e = hyp(p[0] - B[0], p[1] - B[1]); if (e < bd) { bd = e; p2 = j; } });
        if (p2 >= 0) { const sx = B[0] > 0 ? 1 : -1; let q = null, qd = 1e9; for (let i = 0; i < A.length; i++) { if (i === h || M.A[i].role === 'GK') continue; const e = hyp(A[i][0] - B[0], A[i][1] - B[1]); if (e < 4 || e > 22 || (A[i][0] - B[0]) * sx > -3) continue; if (e < qd) { qd = e; q = A[i]; } }
          p2t = q ? [B[0] + (q[0] - B[0]) / 3, B[1] + (q[1] - B[1]) / 3] : [B[0] - sx * 2.5, B[1] - 1]; } } }
    /* the unit: the nearest man presses (from goal side, bending his run to block the forward ball); midfielders sit in the
       cover shadows of the most dangerous men ahead of the ball (OPT.shadow: up to two); the back row marks across, and a
       defender tracks a run in behind once it starts. OPT.gap re-solves holes in the back row toward 8 to 12 m spacing. */
    const shadows = []; /* [{ j, tgt, k }] cover shadow assignments: OPT.shadow takes two men (second lane, or stacked on the first); else one */
    if (h >= 0 && !LY.shadow) { /* calm: one midfielder, nearest the ball, sits 40 percent of the way into the lane of the most dangerous man */
      let bv = -1e9, tgt = null; for (let i = 0; i < A.length; i++) { if (i === h || M.A[i].role === 'GK') continue; const ax = A[i][0] - b[0], az = A[i][1] - b[1], dd = hyp(ax, az); if (dd < 4 || dd > 26 || az < 0) continue; const v = az - .4 * Math.abs(ax); if (v > bv) { bv = v; tgt = A[i]; } }
      if (tgt) { let cj = -1, cd = 1e9; Dp.forEach((p, j) => { if (j === pj || M.D[j].row === 0) return; const e = hyp(p[0] - b[0], p[1] - b[1]); if (e < cd && e < 18) { cd = e; cj = j; } }); if (cj >= 0) shadows.push({ j: cj, tgt, k: 0, calm: true }); } }
    else if (h >= 0) { const dang = []; for (let i = 0; i < A.length; i++) { if (i === h || M.A[i].role === 'GK') continue; const ax = A[i][0] - b[0], az = A[i][1] - b[1], dd = hyp(ax, az); if (dd < 4 || dd > 28 || az < 0) continue; dang.push({ p: A[i], v: az - .4 * Math.abs(ax) }); }
      dang.sort((x, y) => y.v - x.v); const take = OPT.shadow ? 2 : 1, used = new Set([pj, p2].filter(j => j >= 0));
      for (let k = 0; k < take; k++) { const tgt = (dang[k] || dang[0] || null) && (dang[k] || dang[0]).p; if (!tgt) break; let cj = -1, cd = 1e9; Dp.forEach((p, j) => { if (used.has(j) || M.D[j].row === 0 || M.D[j].recover) return;
        const f = k === 0 ? .4 : (dang[k] ? .4 : .55), mid = [b[0] + (tgt[0] - b[0]) * f, b[1] + (tgt[1] - b[1]) * f], e = hyp(p[0] - mid[0], p[1] - mid[1]); if (e < cd && e < (k === 0 ? 16 : 22)) { cd = e; cj = j; } });
        if (cj >= 0) { used.add(cj); shadows.push({ j: cj, tgt, k, stack: !dang[k] }); } } }
    /* a goal kick is not rushed: until the ball is played, or the keeper has carried it out of the six yard box, the block holds its shape */
    if (M.eleven && b[1] < -98.2 && !ev.some(e => (e.kind === 'flight' || e.kind === 'carry') && e.t <= s + 1e-9)) { pj = -1; p2 = -1; pbt = null; p2t = null; }
    const trk = new Map(), tkc = new Map(); if (h >= 0) CL.forEach(c => { if (c.c === h) return; let bj = -1, bd = 9; Dp.forEach((p, j) => { if (M.D[j].row !== 0 || tkc.has(j)) return; const r = seen(c, j); if (!r) return; const e = hyp(p[0] - r[0], p[1] - r[1]); if (e < bd) { bd = e; bj = j; } }); if (bj >= 0) tkc.set(bj, c); });
    if (h >= 0) M.A.forEach((a, i) => { if (i === h || a.run.type !== 'behind' || s < a.run.d0 || CL.some(c => c.c === i)) return; let bj = -1, bd = 7; Dp.forEach((p, j) => { if (M.D[j].row !== 0 || trk.has(j)) return; const e = hyp(p[0] - A[i][0], p[1] - A[i][1]); if (e < bd) { bd = e; bj = j; } }); if (bj >= 0) trk.set(bj, i); });
    /* first pass: desired spots; second pass (OPT.gap) closes or opens holes in the back row without a teleport */
    const want = Dp.map((p, j) => { const d = M.D[j]; let tx = d.ox + sh, tz = L + d.oz, sp = d.recover ? 7 : M.vdef;
      if (d.row === 0) { let near = null, nd = 9; for (let i = 0; i < A.length; i++) { if (M.A[i].role === 'GK') continue; const e = Math.abs(A[i][0] - tx); if (e < nd && A[i][1] > tz - 14) { nd = e; near = A[i]; } } if (near) tx += (near[0] - tx) * .45; }
      /* balance: the far side of the back row tucks in toward the middle when the ball is wide (cover across the box) */
      if (d.row === 0 && Math.abs(b[0]) > 8 && d.ox * b[0] < 0) tx -= d.ox * .22;
      for (const shd of shadows) if (shd.j === j && shd.calm) { tx = b[0] + (shd.tgt[0] - b[0]) * .4; tz = b[1] + (shd.tgt[1] - b[1]) * .4; } else if (shd.j === j) { const f = shd.k === 0 ? .36 : (shd.stack ? .55 : .42), ix = b[0] + (shd.tgt[0] - b[0]) * f, iz = b[1] + (shd.tgt[1] - b[1]) * f; tx = p[0] * .1 + ix * .9; tz = p[1] * .1 + iz * .9; sp = Math.max(sp, M.vpress); }
      /* the line drops when a called runner goes (each man as he sees it), and the nearest tracks him */
      if (d.row === 0 && h >= 0) for (const c of CL) { if (c.role !== 'run') continue; const r = seen(c, j); if (r && r[1] > L - 5 && r[1] + .5 + d.oz > tz) { tz = r[1] + .5 + d.oz; sp = Math.max(sp, M.vdef + 1); } }
      if (tkc.has(j)) { const r = seen(tkc.get(j), j); if (r) { tx = r[0] + (r[0] > 0 ? -.8 : .8); tz = Math.max(tz, r[1] + 1); sp = M.vdef + .6; } }
      if (trk.has(j)) { const r = A[trk.get(j)]; tx = r[0] + (r[0] > 0 ? -.8 : .8); tz = Math.max(tz, r[1] + 1); sp = M.vdef + .6; }
      if (j === p2 && p2t) { tx = p2t[0]; tz = p2t[1]; sp = M.vpress; }
      if (j === pj && pbt) { tx = pbt[0]; tz = pbt[1]; sp = M.vpress; } else if (j === pj) { const gl = hyp(b[0], b[1]) || 1, off = !LY.press && s - th < JOCKEY ? 1.3 : .6; tx = b[0] - b[0] / gl * off; tz = b[1] - b[1] / gl * off; sp = M.vpress; }
      return { tx, tz, sp, row: d.row, track: tkc.has(j) || trk.has(j), press: j === pj || j === p2 }; });
    if (OPT.gap) { const bi = want.map((w, j) => w.row === 0 && !M.D[j].recover && !w.track && !w.press ? j : -1).filter(j => j >= 0).sort((ia, ib) => want[ia].tx - want[ib].tx);
      /* pull neighbours together when a hole opens past 11 m; ease a fraction per tick so the body model never snaps */
      for (let k = 1; k < bi.length; k++) { const ia = bi[k - 1], ib = bi[k], g = want[ib].tx - want[ia].tx; if (g > 11) { const pull = Math.min((g - 11) * .48, 3.0); want[ia].tx += pull / 2; want[ib].tx -= pull / 2; }
        else if (g < 7.2) { const push = Math.min((7.2 - g) * .35, 1.6); want[ia].tx -= push / 2; want[ib].tx += push / 2; } } }
    Dp.forEach((p, j) => { const w = want[j];
      /* a body, not a slide: he takes the spot as a goal (a big change waits his reaction), runs at his pace for the job, capped by his own top speed, his drive, the grip */
      const Ag = p.A; PH.setGoal(Ag, [w.tx, w.tz], { speed: w.sp, look: b }); const n = dt > .051 ? Math.round(dt / .05) : 1; for (let k = 0; k < n; k++) PH.step(Ag, dt / n, M.wet ? PH.SURF.wet : PH.SURF.dry); p[0] = Ag.p[0]; p[1] = Ag.p[1]; }); }
  function stateAt(M, T, ev) { ev = ev || start(M); const D = M.D.map((d, j) => { const p = [d.x, d.z]; p.A = PH.agent(d.x, d.z, (M.DP && M.DP[j]) || PH.AVG, { h: [0, -1] }); p.A.goal = [d.x, d.z]; return p; }), n = Math.floor(T * 10 + 1e-6);
    for (let k = 0; k < n; k++) stepDefs(M, ev, D, k / 10, .1); const rem = T - n / 10; if (rem > 1e-6) stepDefs(M, ev, D, n / 10, rem);
    const b = ballAt(M, ev, T); const Dv = D.map(p => [cm(p.A.v[0]), cm(p.A.v[1])]), Dh = D.map(p => p.A.h.map(cm));
    /* holders keep coast velocity from a receive; carriers use the dribble; others use their run */
    const Av = M.A.map((a, i) => { let e = null; for (const x of ev) if (x.t <= T + 1e-9 && x.i === i && (x.kind === 'hold' || x.kind === 'carry')) e = x;
      if (e && e.kind === 'hold') { const c = holdCoast(e, T); return [cm(c.v[0]), cm(c.v[1])]; } if (e) return [0, 0];
      if (e && e.kind === 'carry' && LY.coast) { const a0 = posAt(M, ev, i, T), a1 = posAt(M, ev, i, T + .05); return [cm((a1[0] - a0[0]) / .05), cm((a1[1] - a0[1]) / .05)]; }
      return velAt(M, ev, i, T); });
    D.forEach(p => { p[0] = cm(p[0]); p[1] = cm(p[1]); delete p.A; }); return { T, A: M.A.map((a, i) => posAt(M, ev, i, T)), D, Dv, Dh, Av, K: keeperAt(b), ball: b, h: holderAt(ev, T) }; }
  // ---- the laws: offside at the moment of the pass ----
  function offside(S, j, B) { const p = S.A[j], zs = S.D.map(d => d[1]).concat([S.K[1]]).sort((a, b) => b - a), second = zs[1];
    return p[1] > (B[1] > second ? B[1] : second) + 0.05 && p[1] > -52.5; }
  // ---- value: a goal's chance from a spot, and the threat of having the ball there ----
  // ---- the chance models. Each option kind has a logistic model over plain features (no log, so it replays bit for bit).
  // The weights are fitted by kick/calib.js against the sim's own outcomes (and later against real event data in the same schema).
  /*CAL*/const CAL = {"ground":[-1.6558,2.295,1.0896,-0.394,0.3068,0.9996],"air":[6.4155,2.6112,-2.7489,-2.1554,-2.0918,-2.3747],"carry":[-3.92,3.0601,2.2714,-0.2328],"shot":[-8.639,-1.6537,1.2726,7.7166,-0.2935],"shotfit":[-2.4389,-1.6732,1.9757,0.1133,0.4756,0.6799]};/*CAL*/
  const sig = z => 1 / (1 + mexp(-z)), dot = (w, f) => { let z = 0; for (let i = 0; i < w.length; i++) z += w[i] * f[i]; return z; };
  const FEAT = {
    pass: (raw, d, pres, bs) => [1, raw, raw * raw, d / 20, pres, bs],
    carry: (raw, dn, dp) => [1, raw, dn / 5 > 2 ? 2 : dn / 5, dp / 5 > 2 ? 2 : dp / 5],
    shot: (d, ang, raw, kx) => [1, d / 20, ang, raw, kx / 3] };
  const chance = (kind, f) => sig(dot(CAL[kind], f));
  /* layer 'shotfit': chance of a shot uses distance, the inverse of distance (so close range rises steeply), the goal mouth angle,
     the lane to goal and how near the nearest man is, fitted to human-spread shots from bot states (step 4, seeds 1 to 3200) */
  function shotFeat(S, B, raw) {
    const d = hyp(B[0], B[1]) || .1, ang = clamp(-B[1] / d, 0, 1), kx = Math.abs((S.K[0] - B[0] * .9 / d));
    if (!LY.shotfit) return FEAT.shot(d, ang, raw, kx);
    const gA = Math.abs(Math.atan2(3.66 - B[0], -B[1]) - Math.atan2(-3.66 - B[0], -B[1]));
    let dn = 1e9; for (const q of S.D) { const e = hyp(q[0] - B[0], q[1] - B[1]); if (e < dn) dn = e; }
    return [1, d / 20, 10 / (d + 5), gA, raw, (dn > 8 ? 8 : dn) / 8];
  }
  function shotP(S, B, raw) { const d = hyp(B[0], B[1]) || .1, f = shotFeat(S, B, raw); return { f, p: bval('shot', chance(LY.shotfit ? 'shotfit' : 'shot', f), d / 30), d }; }

  function xG(p) { const d = hyp(p[0], p[1]) || .1, ang = clamp(-p[1] / d * 1.1, .12, 1); return ang / (1 + mexp(0.17 * d - 1.1)); }
  function xT(p) { const d = hyp(p[0], p[1]), g = xG(p) * .95, t = 0.004 + 0.11 * mexp(-d / 16); return g > t ? g : t; }
  const dP = (M, j) => (M.DP && M.DP[j]) || { vmax: M.vdef + 2.5, a0: 9.6, react: M.react }, gripOf = M => (M.wet ? PH.SURF.wet : PH.SURF.dry);
  const defReach = (M, S, j, q, t) => { const p = S.D[j], dx = q[0] - p[0], dz = q[1] - p[1], l = hyp(dx, dz); return l < 1e-6 ? 0 : PH.reachDist(dP(M, j), S.Dv ? S.Dv[j] : [0, 0], [dx / l, dz / l], t, gripOf(M)); };
  function lane(S, from, to, vb, M, air) { const dx = to[0] - from[0], dz = to[1] - from[1], d2 = dx * dx + dz * dz || 1e-9, d = Math.sqrt(d2); let surv = 1;
    for (const p of S.D) { const u = clamp(((p[0] - from[0]) * dx + (p[1] - from[1]) * dz) / d2, 0, 1); if (air && u < .82) continue;
      const qx = from[0] + dx * u, qz = from[1] + dz * u, dl = hyp(p[0] - qx, p[1] - qz), tb = u * d / vb + .05, j = S.D.indexOf(p), e = dl > 1e-6 ? [(qx - p[0]) / dl, (qz - p[1]) / dl] : [1, 0], reach = (u < .03 ? .5 : .8) + PH.reachDist(dP(M, j), S.Dv ? S.Dv[j] : [0, 0], e, tb, gripOf(M));
      surv *= 1 - 1 / (1 + mexp((dl - reach) * 1.7)); } return surv; }
  const inPitch = p => p[0] > -33.8 && p[0] < 33.8 && p[1] < -0.3 && p[1] > -104.5;
  function label(M, S, B, j, tgt, air) { const a = M.A[j], c = S && S._ev ? callAt(S._ev, j, S.T) : null, r = (M.eleven && c && c.role && c.role !== 'run') ? c.role : a.run.type, fwd = tgt[1] - B[1];
    if (a.role === 'GK') return 'back to the keeper'; if (fwd < -3 && r !== 'check') return 'the safe ball back';
    if (Math.abs(tgt[0] - B[0]) > 28) return 'the switch'; if (r === 'overlap') return 'the overlap'; if (r === 'underlap') return 'the underlap'; if (r === 'thirdman') return 'the third man run';
    if (r === 'behind') return 'the run in behind'; if (r === 'check') return 'short to feet'; if (fwd > 6 && Math.abs(tgt[0]) < 14) return 'through the middle'; return Math.abs(tgt[0]) > 20 ? 'the ball wide' : 'the pass forward'; }
  // every action open to the man on the ball at T: value (expected threat), p (the chance it comes off) and where it goes
  function options(M, T, ev, h) { if (ev && ev._W) { const MV = typeof module !== 'undefined' ? require('./move-v2.js') : root.KickMove; if (MV && MV.optionsNow) return MV.optionsNow(M, ev._W); } ev = ev || start(M); h = h == null ? M.carrier : h; const S = stateAt(M, T, ev), B = S.A[h], out = [], hasHold = new Set(ev.filter(e => e.i != null).map(e => e.i)); S._ev = ev;
    // ball time to a spot: a ground pass struck to arrive at about 9 m/s (rolling decel near 3 m/s2), or a lofted ball's flight
    const tGround = d => d / ((Math.sqrt(81 + 6 * d) + 9) / 2) + .1, tAir = d => .0832 * Math.sqrt(16.46 * d) + .15;
    const leadTo = (j, t) => hasHold.has(j) ? S.A[j] : (M.eleven ? runAt(M, ev, j, t) : runPos(M, j, t));
    const lead = (j, tf) => { let tgt = S.A[j], d = 0; for (let it = 0; it < 4; it++) { d = hyp(tgt[0] - B[0], tgt[1] - B[1]); tgt = leadTo(j, T + tf(d)); } return [tgt, d]; };
    for (let j = 0; j < M.A.length; j++) { if (j === h) continue;
      const [tg, dg] = lead(j, tGround), [ta, da] = lead(j, tAir);
      const sg = inPitch(tg) && dg <= 36 ? lane(S, B, tg, dg / tGround(dg), M, false) * (.97 - dg * .003) : 0, sa = da > 20 && da <= 56 && inPitch(ta) ? lane(S, B, ta, da / tAir(da), M, true) * (.86 - da * .003) : 0;
      const air = sa > sg, tgt = air ? ta : tg, d = air ? da : dg, tt = air ? tAir(da) : tGround(dg), surv = air ? sa : sg;
      if (!inPitch(tgt) || d < 4) continue;
      let dp = 1e9; S.D.forEach((p, jj) => { const e = hyp(p[0] - tgt[0], p[1] - tgt[1]) - defReach(M, S, jj, tgt, tt) * .5; if (e < dp) dp = e; }); const pres = clamp(1 - (dp - 1) / 7, 0, 1);
      const nx = hasHold.has(j) ? [0, 0] : runPos(M, j, T + tt + .2), vx = nx[0] - tgt[0], vz = nx[1] - tgt[1], vl = hyp(vx, vz), gl = hyp(tgt[0], tgt[1]) || 1;
      const f = vl > .2 ? (-tgt[0] * vx - tgt[1] * vz) / (gl * vl) : ((B[0] - tgt[0]) * -tgt[0] + (B[1] - tgt[1]) * -tgt[1]) / (gl * (hyp(B[0] - tgt[0], B[1] - tgt[1]) || 1)), bs = .72 + .28 * (f + 1) / 2;
      const off = offside(S, j, B), raw = air ? sa / (.86 - da * .003) : sg / (.97 - dg * .003), fx = FEAT.pass(raw, d, pres, bs), p = bval(air ? 'air' : 'gr', chance(air ? 'air' : 'ground', fx), d / 30);
      out.push({ id: 'p' + j, kind: 'pass', to: j, role: M.A[j].role, run: M.A[j].run.type, label: label(M, S, B, j, tgt, air), air, target: [cm(tgt[0]), cm(tgt[1])], p: cm(p), f: fx, offside: off, value: off ? 0 : Math.round(p * xT(tgt) * (1 - .3 * pres) * bs * (M.A[j].role === 'GK' ? GKV : 1) * 10000) / 10000 }); }
    { const gl = hyp(B[0], B[1]) || 1, cx = -B[0] / gl * .35, cz = 1, cl = hyp(cx, cz), tgt = [B[0] + cx / cl * 6, B[1] + cz / cl * 6]; if (tgt[1] > -1) tgt[1] = -1;
      const raw = lane(S, B, tgt, 4.5, M, false); let dn = 1e9, dp = 1e9; for (const q of S.D) { const a = hyp(q[0] - B[0], q[1] - B[1]), b = hyp(q[0] - tgt[0], q[1] - tgt[1]); if (a < dn) dn = a; if (b < dp) dp = b; }
      const f = FEAT.carry(raw, dn, dp), p = chance('carry', f); out.push({ id: 'carry', kind: 'carry', label: 'the carry', target: [cm(tgt[0]), cm(tgt[1])], p: cm(p), f, value: Math.round(p * xT(tgt) * .95 * 10000) / 10000 }); }
    if (hyp(B[0], B[1]) < 35) { const d = hyp(B[0], B[1]) || .1, raw = lane(S, B, [0, 0], 24, M, false), q = shotP(S, B, raw);
      const aim = S.K[0] - B[0] * .9 / d > 0 ? -2.7 : 2.7; out.push({ id: 'shot', kind: 'shot', label: 'the shot', target: [aim, 0], p: cm(q.p), f: q.f, value: Math.round(q.p * 10000) / 10000 }); }
    if (M.eleven && LY.buildup) buildUp(M, S, B, h, out);
    let best = null; for (const o of out) if (!best || o.value > best.value) best = o; return { S, B, h, T, list: out, best }; }
  /* layer 'buildup': in its own half an Eleven side values ground and men beaten, not only the threat at the target (the threat map is nearly flat
     this far from goal, so a sure six metre carry or a ball back used to beat a pass through the first line). BUX.G per 10 m gained up to halfway,
     BUX.LB per man the ball goes past, less BUX.LOSS times the chance it is lost times their threat from where it is lost, a calm ball back (no man within BUX.CALM) keeps BUX.BACK of its value, the keeper does not dribble (BUX.GKC) */
  const BUX = { ZONE: -45, G: .0006, LB: .0004, NB: 4, BACK: .75, CALM: 4, GKC: .25, LOSS: .2 };
  function buildUp(M, S, B, h, out) { if (B[1] >= BUX.ZONE) return; let dn = 1e9; for (const q of S.D) { const e = hyp(q[0] - B[0], q[1] - B[1]); if (e < dn) dn = e; }
    const gk = M.A[h] && M.A[h].role === 'GK';
    for (const o of out) { if (o.kind === 'shot' || o.offside) continue; const tz = o.target[1];
      if (o.kind === 'carry' && gk) { o.value = Math.round(o.value * BUX.GKC * 10000) / 10000; continue; }
      let nb = 0; if (o.kind === 'pass') for (const q of S.D) if (q[1] > B[1] + 1 && q[1] < tz - 1) nb++;
      const gain = Math.max(0, Math.min(tz, -50) - B[1]) / 10, add = o.p * (BUX.G * gain + BUX.LB * Math.min(nb, BUX.NB));
      let v = o.value + add - BUX.LOSS * (1 - o.p) * xT([o.target[0], -105 - tz]); if (o.kind === 'pass' && tz < B[1] - 3 && dn > BUX.CALM) v *= BUX.BACK; o.value = Math.round(v * 10000) / 10000; } }
  // ---- pro mode: the value of any ball, not only the listed ones. tgt is where the ball is meant to end up, o.air for a lofted ball or a dink ----
  // The receiver is whoever wins the race to the spot (a run picked up on the move), against the nearest defender's race and the lane on the way.
  // PCAL: fitted against the sim with receivers reading the ball (node /tmp/vfit.js style check, 400 seeds, about 7000 balls, ECE .04)
  /* layer 'botval': the listed chances were fitted to the old touch model. Under the physical game they are re-read through a logistic map
     fitted to what the sim does with each listed ball (step3 calib, bot states over 300 seeds): p' = sig(a * logit(p) + b * length / 30 + c) */
  const BVX = { gr: [0.384, -0.971, 1.259], air: [1, 0, 0], shot: [1, 0, 0] }; /* shot (0.064 listed vs 0.065 in the sim) is kept; air is kept too: its listed chance barely predicts the sim (fit slope 0.31) and re-reading it sent the bot long, so it waits for a better lane model */
  function bval(k, p, x) { if (!LY.botval) return p; const w = BVX[k]; if (!w) return p; p = clamp(p, 1e-3, 1 - 1e-3); const z = w[0] * Math.log(p / (1 - p)) + w[1] * x + w[2]; return cm(1 / (1 + Math.exp(-z))); }
  const PCAL = { a: .55, b: .2 }, pcal = p => { p = clamp(p, 1e-4, 1 - 1e-4); return 1 / (1 + Math.exp(-(PCAL.a * Math.log(p / (1 - p)) + PCAL.b))); };
  /* a ball back to our keeper is a reset: it keeps the ball but gives up the ground and the move, so it is worth less than its threat alone */
  const GKV = .7;
  function valueAt(M, T, ev, h, tgt, o = {}) { ev = ev || start(M); h = h == null ? M.carrier : h; const S = stateAt(M, T, ev), B = S.A[h], hasHold = new Set(ev.filter(e => e.i != null).map(e => e.i)); S._ev = ev;
    const d = hyp(tgt[0] - B[0], tgt[1] - B[1]), base = { id: 'free', target: [cm(tgt[0]), cm(tgt[1])], mine: true };
    if (tgt[1] > -0.6 && Math.abs(tgt[0]) < 5 && hyp(B[0], B[1]) < 40) { const raw = lane(S, B, [tgt[0], 0], 24, M, false), q = shotP(S, B, raw);
      return Object.assign(base, { kind: 'shot', label: 'the shot', p: cm(q.p), f: q.f, value: Math.round(q.p * 10000) / 10000 }); }
    if (d < 6.5 || !inPitch(tgt)) { if (!inPitch(tgt)) return Object.assign(base, { kind: 'out', label: 'out of play', p: 0, value: 0 });
      const raw = lane(S, B, tgt, 4.5, M, false); let dn = 1e9, dq = 1e9; for (const q of S.D) { const a = hyp(q[0] - B[0], q[1] - B[1]), b = hyp(q[0] - tgt[0], q[1] - tgt[1]); if (a < dn) dn = a; if (b < dq) dq = b; }
      const f = FEAT.carry(raw, dn, dq), p = chance('carry', f); return Object.assign(base, { kind: 'carry', label: d < 3 ? 'a set up touch' : 'the carry', p: cm(p), f, value: Math.round(p * xT(tgt) * .95 * 10000) / 10000 }); }
    const air = o.air != null ? !!o.air : d > 26, tt = air ? .0832 * Math.sqrt(16.46 * d) + .15 : d / ((Math.sqrt(81 + 6 * d) + 9) / 2) + .1;
    let j = -1, tm = 1e9; for (let i = 0; i < M.A.length; i++) { if (i === h) continue; const q = hasHold.has(i) ? S.A[i] : (M.eleven ? runAt(M, ev, i, T + tt) : runPos(M, i, T + tt)), qv = hasHold.has(i) ? [0, 0] : (M.eleven ? velAt(M, ev, i, T + tt) : runVel(M, i, T + tt)), e = hyp(q[0] - tgt[0], q[1] - tgt[1]), t = e < .8 ? 0 : PH.reachTime(Object.assign({}, (M.AP && M.AP[i]) || PH.AVG, { react: .15 }), q, qv, tgt, .8, gripOf(M)); if (t < tm) { tm = t; j = i; } }
    let td = 1e9, dp = 1e9; S.D.concat([S.K]).forEach((q, jj) => { const e = hyp(q[0] - tgt[0], q[1] - tgt[1]); if (e < dp) dp = e; const t = jj < S.D.length ? PH.reachTime(dP(M, jj), q, S.Dv[jj], tgt, .8, gripOf(M)) : (e > .8 ? e - .8 : 0) / 6 + M.react; if (t < td) td = t; });
    const arrive = tm > tt ? tm : tt, pa = sig(2.2 * (td - arrive) + 1) * sig(3 * (tt + .6 - tm)), pres = clamp(1 - (dp - 3.2 * tt - 1) / 7, 0, 1);
    const raw = lane(S, B, tgt, d / tt, M, air), f = FEAT.pass(raw, d, pres, .86), p = bval(air ? 'air' : 'gr', pcal(chance(air ? 'air' : 'ground', f) * pa), d / 30), off = j >= 0 && offside(S, j, B);
    return Object.assign(base, { kind: 'pass', to: j, air, label: j >= 0 ? label(M, S, B, j, tgt, air) + (tm > .5 ? ' into space' : '') : 'a ball to nobody', p: cm(p), f, offside: off, value: off || j < 0 ? 0 : Math.round(p * xT(tgt) * (1 - .3 * pres) * .86 * (M.A[j].role === 'GK' ? GKV : 1) * 10000) / 10000 }); }
  // every ball the search tries, best first: a ring of spots around the ball, on the ground and in the air (rules.js checks the top ones in the sim)
  function candidates(M, T, ev, h) { const S = stateAt(M, T, ev || start(M)), B = S.A[h == null ? M.carrier : h], out = [];
    for (const r of [8, 12, 17, 23, 30, 38, 47]) for (let k = 0; k < 24; k++) { const a = k * .2618, tgt = [B[0] + r * SIM.DM.msin(a), B[1] + r * SIM.DM.mcos(a)];
      for (const air of r > 20 ? [false, true] : [false]) { const v = valueAt(M, T, ev, h, tgt, { air }); if (v.kind === 'pass' && v.value > 0) out.push(Object.assign(v, { mine: false, found: true })); } }
    return out.sort((x, y) => y.value - x.value); }
  // ---- the realism filter ----
  function real(M) {
    /* value layers change listed chances, which would make make() accept a different k and so move seeds (Daily and the lessons) */
    const sv = { shotfit: LY.shotfit, botval: LY.botval, buildup: LY.buildup }; LY.shotfit = LY.botval = LY.buildup = false;
    try { return real0(M); } finally { Object.assign(LY, sv); } }
  function real0(M) { const S = stateAt(M, 0), all = S.A.concat(S.D), why = [];
    for (const p of all) if (!inPitch(p)) why.push('off the pitch');
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (hyp(all[i][0] - all[j][0], all[i][1] - all[j][1]) < 1.3) { why.push('players on top of each other'); i = all.length; break; }
    const B = S.A[M.carrier], pr = S.D[M.presser]; if (hyp(pr[0] - B[0], pr[1] - B[1]) < 3) why.push('pressed before the start');
    const back = M.D.filter(d => d.row === 0 && !d.recover), xs = back.map(d => d.ox), w = Math.max(...xs) - Math.min(...xs);
    if (back.length >= 3 && (w > (back.length > 4 ? 46 : 42) || w < 18)) why.push('back line width');
    const mids = M.D.filter(d => d.row === 1 && !d.recover); if (mids.length) { const gap = -mids.reduce((a, d) => a + d.oz, 0) / mids.length; if (gap < 5 || gap > 16) why.push('lines too far apart'); }
    const depth = -Math.min(...M.D.filter(d => !d.recover).map(d => d.oz)); if (depth > (M.block === 'high' ? 34 : 31)) why.push('defence too stretched');
    if (B[1] > M.lineZ - .5) why.push('ball beyond the line');
    for (let j = 0; j < M.A.length; j++) if (j !== M.carrier && offside(S, j, B)) { why.push('a man starts offside'); break; }
    const E = options(M, 0), best = E.best ? E.best.value : 0, viable = E.list.filter(o => !o.offside && o.p >= .5 && o.value >= best * .4).sort((a, b) => b.value - a.value);
    if (best <= 0 || viable.length < 2) why.push('fewer than two viable options'); else if (!M.eleven && viable[0].value > viable[1].value * 1.8) why.push('one option dominates');
    return { ok: !why.length, why, viable: viable.length, spread: viable.length > 1 ? cm(viable[0].value / viable[1].value) : null }; }

  /* Free eleven off-ball: the eleven keeps formation shape and width. It does not all come to the ball.
     A back pass, a wide ball or a closing press opens space: one mid offers into the vacated lane (still
     a pocket off the carrier, not at his feet), a full back overlaps or the weak side stretches, and a
     third man runs beyond. Offers are call events, so they ease on at a real speed and never teleport. */
  function offerPlan(M, ev, h, T, at) {
    if (!M.eleven) return [];
    ev = ev || start(M); h = h == null ? M.carrier : h;
    const S = stateAt(M, T, ev), B = at || S.A[h], tmpl = ATT[M.attF], L = lineOf(S);
    let last = null; for (const e of ev) if (e.kind === 'flight' && e.t1 <= T + 1e-9) last = e;
    const back = !!(last && last.to && last.from && last.to[1] < last.from[1] - 3), wide = Math.abs(B[0]) > 18, gkHas = M.A[h].role === 'GK';
    let pn = 9, pxy = null; for (const d of S.D) { const e = hyp(d[0] - B[0], d[1] - B[1]); if (e < pn) { pn = e; pxy = d; } }
    const invited = back || wide || pn < 8;
    /* a modest shift with the ball; the unit keeps its width instead of collapsing onto the holder */
    /* the team stays long as well as wide: the back unit sits 18 m behind the ball, the front men pin their line, and the template
       is spread between the two instead of being squeezed into a band around the ball as it nears their line */
    const top = Math.min(L - 1.5, -2), refX = clamp(B[0] * .25, -8, 8), unitBack = gkHas ? Math.max(B[1] + 8, -92) : clamp(Math.min(B[1] - 18, -36), -92, -28);
    const room = Math.max(8, top - unitBack), scale = Math.min(1.05, room / 43), zOf = fd => unitBack + fd * scale;
    const sideOf = i => sgn((tmpl[i] && tmpl[i][1]) * (M.side || 1) || M.A[i].x || 1);
    const taken = [B.slice()], out = [];
    const GAP = 7; /* mates stay this far from each other, not in a clump */
    const place = (tx, tz) => { tx = clamp(tx, -32.5, 32.5); tz = clamp(tz, -103, Math.min(L - .8, -2));
      for (const q of taken) { const e = hyp(q[0] - tx, q[1] - tz); if (e < GAP && e > 1e-9) { const ux = (tx - q[0]) / e, uz = (tz - q[1]) / e; tx += ux * (GAP - e); tz += uz * (GAP - e); } }
      tx = clamp(tx, -32.5, 32.5); tz = clamp(tz, -103, Math.min(L - .8, -2)); taken.push([tx, tz]); return [cm(tx), cm(tz)]; };
    /* at most one man shows for the ball: a mid into a pocket when the ball is central, or a full back
       overlapping when it is wide. Never when the keeper has it. A third man, if any, goes beyond the
       ball, not toward the carrier's feet. Everyone else holds their lane. */
    let midJ = -1, midD = 1e9, fbJ = -1, fbD = 1e9, thirdJ = -1, thirdV = -1e9;
    if (invited && !gkHas && !wide) M.A.forEach((a, i) => { if (i === h || a.role === 'GK' || !mid(a.role)) return; const e = hyp(S.A[i][0] - B[0], S.A[i][1] - B[1]); if (e < midD && e > 8 && e < 26) { midD = e; midJ = i; } });
    if (invited && !gkHas && wide) M.A.forEach((a, i) => { if (i === h || a.role === 'GK' || !fb(a.role)) return; const sd = sideOf(i), same = sd === sgn(B[0] || sd); if (!same) return; const e = hyp(S.A[i][0] - B[0], S.A[i][1] - B[1]); if (e < fbD) { fbD = e; fbJ = i; } });
    if (invited && !gkHas) M.A.forEach((a, i) => { if (i === h || i === midJ || i === fbJ || a.role === 'GK') return; if (!(mid(a.role) || wing(a.role))) return;
      const v = (S.A[i][1] - B[1]) - .15 * Math.abs(S.A[i][0] - B[0]); if (S.A[i][1] > B[1] + 8 && v > thirdV) { thirdV = v; thirdJ = i; } });
    const MIN = 10; /* anyone not showing or overlapping stays at least this far from the carrier */
    M.A.forEach((a, i) => { if (i === h) return; const p = S.A[i], role = a.role, sd = sideOf(i), same = sd === sgn(B[0] || sd);
      const fx = tmpl[i] ? tmpl[i][1] * (M.side || 1) : a.x, fd = tmpl[i] ? tmpl[i][2] : 0;
      let type = 'support', tx = fx + refX * .2, tz = unitBack + fd * scale, V = 4.8, short = false;
      if (role === 'GK') { type = 'drop'; tx = clamp(B[0] * .12, -6, 6); tz = Math.min(B[1] - 8, -96); V = 4.2; }
      else if (cb(role)) { type = 'support'; tx = Math.abs(fx) < 6 ? fx + refX * .15 : sd * Math.max(12, Math.abs(fx)); tz = gkHas ? Math.max(p[1], B[1] + 8) : Math.max(-96, clamp(p[1], B[1] - 24, B[1] - 10)); V = 4.2; }
      else if (fb(role)) { if (i === fbJ) { type = 'overlap'; tx = sd * 30; tz = Math.min(L - 1, Math.max(p[1], B[1] + 10)); V = 6.4; }
        else { type = 'support'; tx = sd * Math.max(26, Math.abs(fx)); tz = zOf(fd); if (!gkHas) tz = Math.min(top - 1, Math.max(tz, fd >= 15 ? B[1] + 2 : B[1] - 8)); V = 5.0; } }
      else if (i === midJ && invited) { short = true; type = 'check';
        let ux = p[0] - B[0], uz = p[1] - B[1], ul = hyp(ux, uz) || 1; ux /= ul; uz /= ul;
        if (pxy) { const px = B[0] - pxy[0], pz = B[1] - pxy[1], pl = hyp(px, pz) || 1, wx = -pz / pl, wz = px / pl, side = (ux * wx + uz * wz) >= 0 ? 1 : -1;
          ux = ux * .55 + (px / pl) * .15 + wx * .3 * side; uz = uz * .55 + (pz / pl) * .15 + wz * .3 * side; const n = hyp(ux, uz) || 1; ux /= n; uz /= n; }
        tx = B[0] + ux * 12; tz = B[1] + uz * 12; V = 5.0; }
      else if (i === thirdJ) { type = 'thirdman'; tx = sd * Math.max(12, Math.abs(p[0])); tz = Math.min(L - 1, Math.max(p[1], B[1] + 11)); V = 6.2; }
      else if (mid(role)) { type = 'support'; tx = fx + refX * .2; tz = zOf(fd);
        if (!gkHas) tz = fd >= 24 ? Math.max(tz, B[1] - 2) : fd <= 14 ? Math.min(tz, B[1] - 6) : clamp(tz, B[1] - 10, top - 2);
        if (gkHas || back) tz = Math.min(tz, B[1] + 16); tz = Math.min(tz, top - 1); V = 4.6; }
      else if (wing(role)) { type = 'support'; tx = sd * Math.max(28, Math.abs(fx)); tz = Math.max(zOf(fd), top - 6); V = 5.4; }
      else if (st(role)) { type = 'support'; tx = (tmpl[i] ? tmpl[i][1] * (M.side || 1) : 0) + refX * .15; tz = Math.min(top, Math.max(zOf(fd), top - (fd < 40 ? 5 : 2))); if (gkHas || back) tz = Math.min(L - 1.4, Math.max(tz - 2, p[1] - 2)); V = 4.8; }
      if (role !== 'GK' && !short && i !== fbJ) { const dB = hyp(tx - B[0], tz - B[1]); if (dB < MIN && dB > 1e-9) { const k = MIN / dB; tx = B[0] + (tx - B[0]) * k; tz = B[1] + (tz - B[1]) * k; } }
      const tgt = place(tx, tz);
      const P = (M.AP && M.AP[i]) || PH.AVG, Vgo = Math.min(P.vmax || 8.4, V);
      out.push({ i, type, from: p.map(cm), g: tgt, V: cm(Vgo), rc: cm(P.react || .25), short: !!short }); });
    return out;
  }
  function refreshOffers(M, ev, h, T, at) {
    if (!M.eleven || !ev) return ev;
    const plan = offerPlan(M, ev, h, T, at);
    for (const o of plan) { const d = hyp(o.g[0] - o.from[0], o.g[1] - o.from[1]), tr = cm(T + o.rc + d / Math.max(o.V, 1));
      ev.push({ t: cm(T), kind: 'call', c: o.i, role: o.type, tr, rc: o.rc, V: o.V, from: o.from, g: o.g, q: o.g }); }
    return ev;
  }

  function make(seed, o = {}) { let M = null; for (let k = 0; k < 120; k++) { M = build(seed, k, o); const r = real(M); if (r.ok) { M.real = r; return M; } } M.real = real(M); return M; }
  function eleven(seed, o = {}) { return make(seed, Object.assign({}, o, { eleven: true, phase: 'goalkick' })); }
  /* the M5 switches read the central layers (layers.js): pair and onPass are the press layer */
  const OPT = { backStep: false, get pair() { return LY.press; }, set pair(v) { LY.press = !!v; }, get onPass() { return LY.press; }, set onPass(v) { LY.press = !!v; }, get shadow() { return LY.shadow; }, set shadow(v) { LY.shadow = !!v; }, get gap() { return LY.gap; }, set gap(v) { LY.gap = !!v; } }; // M5: press pair/on-pass, multi cover-shadow, back-row gap resolve (tests A/B)
  const API = { BUX, BVX, OPT, valueAt, candidates, CAL, FEAT, chance, sig, ATT, DEFF, AFORMS, DSHAPES, PHASES, PHASE_IDS, rng, mexp, build, make, eleven, real, PH, start, runPos, runVel, rawAt, runAt, velAt, checkingBack, chasing, chaseFlight, isOffsidePos, runLabel, holdCoast, steerHold, readAim, lineOf, callAt, callPos, posAt, ballAt, holderAt, stateAt, offside, xG, xT, options, offerPlan, refreshOffers, reshapeHold, cm, hyp, clamp };
  root.KickMoments = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
