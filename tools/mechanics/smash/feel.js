// Scout Smash mechanics bench, part 4: difficulty and feel (MECHANICS.md section "Smash difficulty and feel").
// The reading bot plays Scout with human-like timing noise (15, 25 and 40 ms) at the helper the tier gives.
// node tools/mechanics/smash/feel.js [--json out.json] [--quick]
const fs = require('fs');
const L = require('./lib.js');
const { C, Sim, HZ, avg, pct, r0, r1, r2, playPoint } = L;
const quick = process.argv.includes('--quick');
const NOISE = [15, 25, 40], SURF = ['grass', 'carpet', 'hard', 'clay'], N = quick ? 16 : 60;
const out = { ladder: {}, tiebreak: {}, rally: {}, misses: {} };

// P(win a tiebreak to 7, by two) from a point-win share p (serve and return pooled)
function tbWin(p) {
  const memo = new Map(), f = (a, b) => { if (a >= 7 && a - b >= 2) return 1; if (b >= 7 && b - a >= 2) return 0; if (a >= 6 && b >= 6 && a === b) { const q = p * p / (p * p + (1 - p) ** 2); return q; }
    const k = a + ',' + b; if (memo.has(k)) return memo.get(k); const v = p * f(a + 1, b) + (1 - p) * f(a, b + 1); memo.set(k, v); return v; };
  return f(0, 0);
}

const missRows = [], shotRows = [];
for (const opp of L.opponents()) {
  out.ladder[opp] = {}; out.tiebreak[opp] = {};
  for (const s of SURF) {
    out.ladder[opp][s] = {}; out.tiebreak[opp][s] = {};
    for (const nz of NOISE) {
      const rand = Sim.rng(11 + nz); let won = 0, n = 0;
      for (let i = 0; i < N; i++) {
        const { S, shots, misses } = playPoint({ seed: 7000 + i * 13, opp, surface: s, noiseMs: nz, server: i % 2 ? 'H' : 'O', side: i % 4 < 2 ? 'deuce' : 'ad' }, rand);
        if (!S.result) continue; n++; if (S.result.winner === 'H') won++;
        if (nz === 25) {
          (out.rally[s] = out.rally[s] || { len: [], gaps: [] }).len.push(S.result.shots);
          for (const x of shots) if (x.next && x.type === 'hit') out.rally[s].gaps.push((x.next - x.tick) / HZ);
          for (const x of shots) if (x.who === 'H') shotRows.push({ ...x, opp, s, how: S.result.how, flight: undefined, launch: undefined });
          for (const m of misses) missRows.push({ ...m, opp, s });
        }
      }
      const p = won / n; out.ladder[opp][s][nz] = r2(p); out.tiebreak[opp][s][nz] = r2(tbWin(p));
    }
  }
}
for (const s of SURF) { const R = out.rally[s]; out.rally[s] = { len: r1(avg(R.len)), lenP90: pct(R.len, 0.9), gap: r2(avg(R.gaps)), gapP10: r2(pct(R.gaps, 0.1)), gapP90: r2(pct(R.gaps, 0.9)) }; }

// ---- why Scout loses a point on his own shot. "Good-looking" = the swing was within the ring's green band (|err| <= 25 ms) ----
{
  const lostOn = shotRows.filter(x => x.outcome === 'lost' && x.type === 'hit'), good = lostOn.filter(x => Math.abs(x.err) <= 0.025);
  const why = x => x.frame ? 'frame' : /net/.test(x.how) ? (x.nc < 0 ? 'net (scatter)' : 'net cord') : x.how === 'out' ? (x.landX != null && Math.abs(x.landX) > C.court.W + 0.05 ? 'wide' : 'long') : 'lost later in the point';
  const tally = a => { const t = {}; for (const x of a) { const k = why(x); t[k] = (t[k] || 0) + 1; } return t; };
  const hits = shotRows.filter(x => x.type === 'hit'), goodHits = hits.filter(x => Math.abs(x.err) <= 0.025);
  const errShots = goodHits.filter(x => x.outcome === 'lost' && /net|out/.test(x.how));
  // misses (no contact) by reason, and how many of them were well timed
  const mt = {}; for (const m of missRows) { const k = m.text + ': ' + (m.sub || '').split(' · ')[0]; mt[k] = (mt[k] || 0) + 1; }
  out.misses = { scoutHits: hits.length, goodHits: goodHits.length, goodHitErrorRate: r2(errShots.length / goodHits.length), goodHitErrors: tally(errShots),
    allErrors: tally(lostOn.filter(x => /net|out/.test(x.how) || x.frame)), noContact: mt, noContactPerHit: r2(missRows.length / hits.length),
    byContactZ: Object.fromEntries([[0, 0.5], [0.5, 0.8], [0.8, 1.2], [1.2, 1.6], [1.6, 3]].map(([a, b]) => { const g = goodHits.filter(x => x.z >= a && x.z < b); return [a + '-' + b + ' m', g.length ? [g.length, r2(g.filter(x => x.outcome === 'lost' && /net|out/.test(x.how)).length / g.length)] : null]; })) };
}

const jsonAt = process.argv.indexOf('--json');
if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
else console.log(JSON.stringify(out, null, 1));
