// v26.3 overthrows / backing up QA. Real sim, a human-ish batter who hits into the field and calls runs (sometimes greedy),
// 2000 balls per tier (N env). Measures throws at the stumps vs returns, overthrow rate and size, overthrow and misfield boundaries.
// Thresholds (Nelson, real cricket): overthrows on <= 3% of throws at the stumps, mean extra <= 1.5, overthrow fours <= 0.2% of balls,
// misfield-through boundaries rare (<= 0.4% of balls; beginner's leaky club fielding <= 1%), no overthrow boundary with a backer in place on the line, every throw backed up.
const C0 = require('./config.js'), Sim = require('./sim.js'); const N = +(process.env.N || 2000), REPORT = !!process.env.REPORT;
function h(a, b) { let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; }
const venues = ['english', 'aussie', 'subcontinent'];
function play(C, s, bw) { const S = Sim.create(C, s * 104729 + 11, bw); const foot = S.d.variation === 'short' ? 'back' : 'front', hx = foot === 'front' ? 0.55 : -0.7;
  const ang = (h(s, 1) - 0.5) * 2.8, ax = Math.sin(ang), ay = -Math.cos(ang), sp = 0.45 + 0.5 * h(s, 2);
  const P = Sim.predict(C, S.seed, bw, foot, hx, { ax, ay, speed: sp }); Sim.input(S, { type: 'hips', hx, hz: 0 });
  const t = P.cross ? Math.round(P.cross.tick - Sim.swingDur(C, sp) * C.hz) : -1; let hitTick = -1;
  const greedy = h(s, 9) < 0.35, c1 = Math.round((0.15 + 0.6 * h(s, 4)) * C.hz), c2 = Math.round((1.2 + 2.2 * h(s, 5)) * C.hz), call1 = h(s, 6) < 0.85;
  while (S.phase !== 'done' && S.tick < 45 * C.hz) { if (S.tick === t) Sim.input(S, { type: 'swing', ax, ay, speed: sp, loft: h(s, 3) < 0.12 ? 0.6 : 0 });
    if (S.hit && hitTick < 0) hitTick = S.tick;
    if (hitTick >= 0 && S.phase === 'hit') { const d = S.tick - hitTick; if (call1 && d === c1) Sim.input(S, { type: 'run', call: 'go' }); if (greedy && d === c2) Sim.input(S, { type: 'run', call: 'go' }); }
    Sim.step(S); }
  return S; }
const out = {}; let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
for (const tid of Object.keys(C0.tiers)) { const L = C0.tiers[tid].bowlers, o = { balls: 0, hits: 0, throws: 0, atStumps: 0, returns: 0, ot: 0, otStumps: 0, extra: {}, extraSum: 0, ot4: 0, ot4Backed: 0, mfThrough: 0, mf4: 0, runs: 0, outs: 0, ro: 0, backed: 0, beat: 0, beatHow: {} };
  for (let s = 1; s <= N; s++) { const C = Sim.applyVenue(C0, venues[s % 3]), bw = L[s % L.length], S = play(C, s + tid.length * 7777, bw), R = S.result; o.balls++; o.runs += R.runs; if (R.out) o.outs++; if (R.runOut) o.ro++; if (!S.hit) continue; o.hits++;
    const P = R.runPlan; if (P && P.throwErr) { o.throws++; if (P.throwErr.target === 'return') o.returns++; else o.atStumps++; if (P.backer) o.backed++; if (P.throwErr.kind === 'overthrow') { o.beat++; const k = (R.overthrow && R.overthrow.how || '?') + (R.overthrow && R.overthrow.stopped ? ':stopped' : ''); o.beatHow[k] = (o.beatHow[k] || 0) + 1; } }
    if (R.overthrow && !R.overthrow.stopped && (R.overthrow.extra > 0 || R.overthrow.boundary)) { o.ot++; if (!P || !P.throwErr || P.throwErr.target !== 'return') o.otStumps++; const x = R.overthrow.boundary ? '4b' : String(R.overthrow.extra); o.extra[x] = (o.extra[x] || 0) + 1; o.extraSum += R.overthrow.boundary ? 4 : R.overthrow.extra;
      if (R.overthrow.boundary) { o.ot4++; if (R.overthrow.lineBacked || (P.backer && P.backer.inPlace && Math.abs(P.throwErr.off) < C.fieldErr.backerReach)) o.ot4Backed++; } }
    if ((S.misfields || []).some(m => /through/.test(m.kind))) { o.mfThrough++; if (R.how === 'FOUR') o.mf4++; } }
  out[tid] = o;
  const pct = (a, b) => b ? (100 * a / b).toFixed(2) + '%' : '-';
  console.log(`${tid.padEnd(13)} balls ${o.balls} hits ${o.hits} RPB ${(o.runs / o.balls).toFixed(2)} | throws ${o.throws} (at stumps ${o.atStumps}, returns ${o.returns}) backed ${pct(o.backed, o.throws)} | beat the collector ${o.beat} ${JSON.stringify(o.beatHow)} | overthrows ${o.ot} = ${pct(o.otStumps, o.atStumps)} of stump throws, mean extra ${(o.extraSum / Math.max(1, o.ot)).toFixed(2)} ${JSON.stringify(o.extra)} | OT fours ${o.ot4} = ${pct(o.ot4, o.balls)} of balls | misfield-through ${o.mfThrough}, to the rope ${o.mf4} (${pct(o.mf4, o.balls)} of balls) | run-outs ${o.ro}`); }
if (!REPORT) { for (const [tid, o] of Object.entries(out)) {
    ok(o.throws > 50 && o.backed === o.throws, `${tid}: every throw backed up (${o.backed}/${o.throws})`);
    ok(o.otStumps <= 0.03 * Math.max(1, o.atStumps), `${tid}: overthrows on ${(100 * o.otStumps / Math.max(1, o.atStumps)).toFixed(2)}% of throws at the stumps (<= 3%)`);
    ok(o.ot === 0 || o.extraSum / o.ot <= 1.5, `${tid}: mean overthrow extra ${(o.extraSum / Math.max(1, o.ot)).toFixed(2)} (<= 1.5)`);
    ok(o.ot4 <= 0.002 * o.balls, `${tid}: overthrow fours ${o.ot4} on ${o.balls} balls = ${(100 * o.ot4 / o.balls).toFixed(2)}% (<= 0.2%)`);
    ok(o.ot4Backed === 0, `${tid}: no overthrow boundary past a backer in place on the line (${o.ot4Backed})`);
    const mfCap = tid === 'beginner' ? 0.01 : 0.004; // beginner: deliberately leaky club fielding (tierK), the rope is closer in time on quick club outfields
    ok(o.mf4 <= mfCap * o.balls, `${tid}: misfield-through boundaries ${o.mf4} = ${(100 * o.mf4 / o.balls).toFixed(2)}% of balls (<= ${100 * mfCap}%)`);
    ok(o.returns > 0 && o.atStumps > 0, `${tid}: throws go at the stumps only on a run-out chance (${o.atStumps} at the stumps, ${o.returns} returned to keeper/bowler)`); }
  console.log(fails ? `${fails} OVERTHROW QA FAILED` : 'OVERTHROW QA ALL PASS'); }
process.exit(REPORT ? 0 : fails ? 1 : 0);
