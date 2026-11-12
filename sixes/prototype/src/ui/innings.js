// Ball-by-ball innings record + cricket notation helpers (shared by HUD and scorecard). Observer only: never writes to G or the sim.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
export const BAT_NAMES = ['Scout', 'Partner', 'No. 3', 'No. 4', 'No. 5'];
export const BOWL_ABBR = { machine: 'MCH', trundler: 'RM', quick: 'RFM', offspin: 'OB', clubspin: 'OB', mystery: 'OB', bouncer: 'RF', express: 'RF', legspin: 'LB' };
export const overs = b => `${Math.floor(b / 6)}.${b % 6}`;
export const pun = (id, venue, C) => (HK.__bowlerPun ? HK.__bowlerPun(id, venue) : (C && C.bowlers[id] ? C.bowlers[id].name : id));
const fielderOf = how => { const m = /\(([^)]+)\)/.exec(how || ''); return m ? m[1] : ''; };

// Dismissal in scorecard shorthand: b, lbw b, c X b, st †Keeper b, run out (X)
export function dismissal(how, bowler) {
  const h = String(how || '').toUpperCase();
  if (h.startsWith('BOWLED')) return `b ${bowler}`;
  if (h.startsWith('LBW')) return `lbw b ${bowler}`;
  if (h.startsWith('STUMPED')) return `st †Keeper b ${bowler}`;
  if (h.startsWith('RUN OUT')) return `run out (${fielderOf(how) || 'fielder'})`;
  if (h.startsWith('CAUGHT')) { const f = fielderOf(how); return /keeper/i.test(f) ? `c †Keeper b ${bowler}` : (f ? `c ${f} b ${bowler}` : `c & b ${bowler}`); }
  return how ? `${how.toLowerCase()} b ${bowler}` : `out b ${bowler}`;
}

export function createInnings() {
  const I = { balls: [], key: null, lastS: null, strikerAtStart: 0, order: [0, 1], next: 2, venue: null };
  I.reset = () => { I.balls = []; I.order = [0, 1]; I.next = 2; I.lastS = null; };
  // call every frame with live state; records each completed delivery exactly once
  I.observe = (G, S, venue) => {
    if (!G || !S) return;
    I.venue = venue;
    if (G.ball === 0 && G.log === '' && I.balls.length) I.reset();
    if (S !== I.lastS) { I.lastS = S; I.strikerAtStart = G.onStrike; I.done = false; }
    if (!I.done && S.phase === 'done' && S.result) {
      I.done = true;
      const slot = I.strikerAtStart, batter = I.order[slot];
      const r = S.result;
      const practice = !!(S.C && S.C.nets) || !!r.practice; // v20 nets: practice dismissals never count or bring in the next batter
      const rec = { runs: r.runs || 0, out: !!r.out && !practice, how: r.how || '', bowler: S.d && S.d.bowler, batter, runOut: /RUN OUT/i.test(r.how || '') };
      // v25 fix: the result card can backfill this delivery from G.log before the HUD sees it (endOfInningsCard runs before draw);
      // replace that placeholder instead of appending, so the last ball isn't counted twice (was: 0-43 off 2.1 vs 39/0 off 2.0)
      const fi = I.balls.findIndex(b => b.fill); if (fi >= 0) I.balls[fi] = rec; else I.balls.push(rec);
      if (r.out && !practice) { I.order[slot] = I.next++; }
    }
  };
  // fill in deliveries the HUD never observed (fast-forward, or the final ball when the result card opens first), from the
  // scoreboard log ('W' wicket, '·' dot, digit = runs). Placeholders are flagged `fill` and replaced by observe() if it sees the ball.
  // The sim has no wides / no-balls / byes: every delivery is legal and all runs (overthrows included) are off the bat, so the
  // bowler is charged every run and every ball, and his figures always equal the batting card (runs, balls, overs).
  I.backfill = (log, bowlerAt) => { const L = String(log || '').split('');
    while (I.balls.length < L.length) { const i = I.balls.length, c = L[i]; I.balls.push({ runs: c === 'W' || c === '·' ? 0 : +c || 0, out: c === 'W', how: '', bowler: bowlerAt(i), batter: 0, fill: true }); } };
  I.batters = (C, venue) => {
    const rows = new Map();
    const get = id => { if (!rows.has(id)) rows.set(id, { id, name: BAT_NAMES[id] || `No. ${id + 1}`, r: 0, b: 0, f4: 0, f6: 0, out: null }); return rows.get(id); };
    get(0); get(1);
    for (const x of I.balls) { const R = get(x.batter); R.b++; R.r += x.runs; if (x.runs === 4) R.f4++; if (x.runs === 6) R.f6++; if (x.out) R.out = dismissal(x.how, pun(x.bowler, venue, C)); }
    for (const id of I.order) get(id);
    return [...rows.values()].sort((a, b) => a.id - b.id);
  };
  I.bowlers = (C, venue) => {
    const m = new Map();
    for (const x of I.balls) { if (!m.has(x.bowler)) m.set(x.bowler, { id: x.bowler, name: pun(x.bowler, venue, C), b: 0, r: 0, w: 0 }); const B = m.get(x.bowler); B.b++; B.r += x.runs; if (x.out && !x.runOut) B.w++; }
    return [...m.values()];
  };
  return I;
}
