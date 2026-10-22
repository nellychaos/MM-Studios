// Scout Smash stats: the match log on this device, the all-time records, and the Stats screen.
// The log and the sums are plain JS with no DOM (node test.js loads them). render() draws the screen in the MM Studios classes.
// Browser global: window.SmashStats. Node: require('./stats.js').
(function (root) {
  const LOG_KEY = 'sm_match_log', REC_KEY = 'sm_records', MAX = 200, TREND = 10, CAL = 30;
  const TIERS = ['practice', 'beginner', 'intermediate', 'advanced', 'elite'];
  const SHOTS = [['winners', 'Winners', 1], ['errors', 'Errors', -1], ['aces', 'Aces', 1], ['df', 'Double faults', -1]]; // 1: more is better
  const tierRank = t => Math.max(0, TIERS.indexOf(t));
  const kmh = v => Math.round((v || 0) * 3.6);
  const readJSON = (store, k, d) => { try { const v = store(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const addDays = (key, n) => new Date(Date.parse(key) + n * 864e5).toISOString().slice(0, 10);

  // ---- per point: what the sim's point log adds to the match (Scout's fastest serve in, the longest rally) ----
  const tally = () => ({ serve: 0, rally: 0 });
  // A serve counts when it went in: no fault and no let follows it before the next serve or the end of the point.
  function notePoint(t, log, result) {
    let pend = null;
    const done = () => { if (pend) t.serve = Math.max(t.serve, kmh(pend.speed)); pend = null; };
    for (const e of log || []) {
      if (e.type === 'serve') { done(); pend = e.who === 'H' ? e : null; }
      else if (e.type === 'fault' || e.type === 'let') pend = null;
    }
    done();
    if (result) t.rally = Math.max(t.rally, result.shots || 0);
    return t;
  }

  // ---- the log: one compact record per finished match, the last 200 ----
  // o: { at, mode ('match' | 'daily' | 'replay'), no, opp, oppName, tier, surface, format, won, score, pts: [won, lost], st, os, tally, helper }
  function entry(o) {
    const s = x => ({ winners: x.winners | 0, errors: x.errors | 0, aces: x.aces | 0, df: x.df | 0 });
    const e = { at: o.at, mode: o.mode, opp: o.opp, oppName: o.oppName, tier: o.tier, surface: o.surface, format: o.format, won: !!o.won, score: o.score,
      pts: [o.pts[0] | 0, o.pts[1] | 0], st: s(o.st), os: s(o.os || {}), serve: o.tally ? o.tally.serve : 0, rally: o.tally ? o.tally.rally : 0, helper: o.helper || '' };
    if (o.no) e.no = o.no;
    return e;
  }
  const load = store => { const L = readJSON(store, LOG_KEY, []); return Array.isArray(L) ? L : []; };
  const blank = () => ({ v: 1, n: 0, won: 0, h2h: {}, bestWin: null, serve: null, rally: null, aces: null });
  const records = store => Object.assign(blank(), readJSON(store, REC_KEY, {}) || {});
  // The all-time numbers live beside the log, so the head-to-head and the records keep counting after match 200 leaves the log.
  function add(store, e) {
    const log = load(store); log.push(e); while (log.length > MAX) log.shift();
    store(LOG_KEY, JSON.stringify(log));
    const R = records(store), h = R.h2h[e.opp] || (R.h2h[e.opp] = { name: e.oppName, w: 0, l: 0 });
    R.n++; if (e.won) R.won++; h.name = e.oppName; if (e.won) h.w++; else h.l++;
    const at = { at: e.at, opp: e.opp, oppName: e.oppName };
    if (e.won) { const m = e.pts[0] - e.pts[1], b = R.bestWin;
      if (!b || tierRank(e.tier) > tierRank(b.tier) || (tierRank(e.tier) === tierRank(b.tier) && m > b.margin)) R.bestWin = Object.assign({ tier: e.tier, score: e.score, format: e.format, margin: m }, at); }
    if (e.serve && (!R.serve || e.serve > R.serve.v)) R.serve = Object.assign({ v: e.serve }, at);
    if (e.rally && (!R.rally || e.rally > R.rally.v)) R.rally = Object.assign({ v: e.rally }, at);
    if (e.st.aces && (!R.aces || e.st.aces > R.aces.v)) R.aces = Object.assign({ v: e.st.aces }, at);
    store(REC_KEY, JSON.stringify(R));
    return { log, records: R };
  }

  // ---- sums ----
  // the daily, from the core's records: days played, wins, the best go, the streaks and the last 30 days
  function daily(recs, today, g, current) {
    const by = {}; recs.forEach(r => { by[r.key] = r; });
    const keys = Object.keys(by).sort(), wins = recs.filter(r => r.won && !r.abandoned).length;
    let longest = 0, run = 0, prev = null;
    for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; longest = Math.max(longest, run); prev = k; }
    let best = null; recs.forEach(r => { const v = g.rankKey(r); if (v > 0 && (!best || v > g.rankKey(best))) best = r; });
    const cal = []; for (let i = CAL - 1; i >= 0; i--) { const k = addDays(today, -i), r = by[k]; cal.push({ key: k, state: !r ? 'none' : r.won && !r.abandoned ? 'won' : r.abandoned ? 'left' : 'lost', rec: r || null }); }
    return { played: keys.length, wins, rate: keys.length ? Math.round(wins / keys.length * 100) : 0, best, current: current | 0, longest: Math.max(longest, current | 0), cal };
  }
  // shot stats per match: the average over the log, the last 10 matches, and the trend against the 10 before
  function shots(log) {
    const avg = (L, k) => (L.length ? L.reduce((a, e) => a + e.st[k], 0) / L.length : 0);
    const last = log.slice(-TREND), before = log.slice(-2 * TREND, -TREND);
    return SHOTS.map(([k, label, good]) => {
      const a = avg(last, k), b = avg(before, k), d = before.length ? a - b : 0;
      return { key: k, label, all: avg(log, k), last: a, before: before.length ? b : null, series: last.map(e => e.st[k]), dir: Math.abs(d) < 0.05 ? 0 : Math.sign(d), better: Math.abs(d) < 0.05 ? 0 : Math.sign(d) * good };
    });
  }
  // the record against each opponent: every opponent in the game (by tier), then any in the records that the game no longer has
  function opponents(R, C) {
    const list = Object.entries(C.opponents).filter(([, o]) => !o.machine).sort((a, b) => tierRank(a[1].tier) - tierRank(b[1].tier))
      .map(([k, o]) => ({ opp: k, name: o.name, tier: o.tier, w: (R.h2h[k] || {}).w | 0, l: (R.h2h[k] || {}).l | 0 }));
    Object.entries(R.h2h).forEach(([k, h]) => { if (!C.opponents[k]) list.push({ opp: k, name: h.name, tier: '', w: h.w | 0, l: h.l | 0 }); });
    return list;
  }
  function drills(best, C) {
    const n = v => C.drillStars.filter(t => v >= t).length;
    const list = Object.entries(C.drills).map(([k, D]) => ({ id: k, label: D.label, best: best[k] != null ? best[k] : null, stars: best[k] != null ? n(best[k]) : 0 }));
    return { list, stars: list.reduce((a, d) => a + d.stars, 0), max: list.length * 3 };
  }

  // ---- the screen ----
  // x: { C, UI, MMG, store, mstore, today, drillBest, onDrills }
  function render(mount, x) {
    const C = x.C, esc = x.UI.esc, g = x.MMG.get('smash'), DOT = ' · ';
    const log = load(x.store), R = records(x.store), D = daily(x.mstore.history(1e5), x.today, g, x.mstore.streak(x.today));
    const day = k => { const d = new Date(k + 'T00:00:00Z'); return isNaN(d) ? k : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
    const tierLabel = t => (C.tiers[t] ? C.tiers[t].label : '');
    const tile = (v, label) => `<div class="mms-stat"><b>${esc(String(v))}</b><span>${esc(label)}</span></div>`;
    const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '-');
    const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);
    const when = r => (r ? `v ${esc(r.oppName)}${DOT}${esc(day(r.at))}` : '');
    const back = '<svg class="mms-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', next = '<svg class="mms-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    const STATE = { won: 'won', lost: 'lost', left: 'left early', none: 'not played' };
    const counts = { won: 0, lost: 0, none: 0 }; D.cal.forEach(c => { counts[c.state === 'left' ? 'lost' : c.state]++; });

    // the daily
    let html = `<header class="mms-head"><button class="mms-back" data-back aria-label="Back">${back}</button><p class="mms-kicker">Your games</p><h1 class="mms-h1">Stats</h1></header>
      <p class="mms-kicker sm-label">Daily Tiebreak</p>
      <div class="mms-stats">${tile(D.played, 'Days played')}${tile(D.wins, 'Wins')}${tile(D.played ? D.rate + '%' : '-', 'Win rate')}${tile(D.current, 'Day streak')}${tile(D.longest, 'Best streak')}${tile(D.best ? D.best.score.join('-') : '-', 'Best score')}</div>
      ${D.best ? `<p class="mms-hint">Best go: ${esc(g.summary(D.best))} v ${esc(D.best.oppName)}${D.best.no > 0 ? `, Daily #${D.best.no}` : ''}, ${esc(day(D.best.key))}.</p>` : ''}
      <section class="mms-plate sm-calp"><div class="mms-spread"><span class="mms-kicker">Last ${CAL} days</span><span class="mms-tiny mms-ink-3">${counts.won} won${DOT}${counts.lost} lost</span></div>
        <div class="sm-cal" role="img" aria-label="Last ${CAL} days: ${counts.won} won, ${counts.lost} lost, ${counts.none} not played">${D.cal.map(c => `<i class="${c.state}${c.key === x.today ? ' today' : ''}" title="${esc(day(c.key))}: ${STATE[c.state]}${c.rec ? DOT + esc(g.summary(c.rec)) : ''}"></i>`).join('')}</div>
        <div class="sm-legend" aria-hidden="true"><span><i class="won"></i>Won</span><span><i class="lost"></i>Lost</span><span><i class="left"></i>Left early</span><span><i class="none"></i>Not played</span></div></section>`;
    const H = x.mstore.history(10);
    html += H.length ? `<section class="mms-paper"><ol class="mms-board sm-days">${H.map(r => `<li class="mms-board__row"><span class="mms-board__rank">${r.no > 0 ? '#' + r.no : ''}</span><span class="mms-board__name">${esc(g.summary(r))} v ${esc(r.oppName)}</span><span class="mms-board__sum">${esc(day(r.key))}${r.helper ? DOT + esc(r.helper) : ''}</span></li>`).join('')}</ol></section>`
      : '<section class="mms-paper"><div class="mms-empty"><p>No daily played yet. Today’s is on the title screen.</p></div></section>';

    // matches: every finished match and daily, all time
    html += `<p class="mms-kicker sm-label">Matches</p>
      <div class="mms-stats">${tile(R.n, 'Played')}${tile(R.won, 'Won')}${tile(pct(R.won, R.n), 'Win rate')}</div>
      ${R.bestWin ? `<section class="mms-plate"><p class="mms-kicker">Best win</p><p class="mms-h3">${esc(R.bestWin.score)} v ${esc(R.bestWin.oppName)}</p><p class="mms-p mms-small mms-ink-2">${esc(tierLabel(R.bestWin.tier))}${DOT}${esc(C.formats[R.bestWin.format] ? C.formats[R.bestWin.format].label : '')}${DOT}${esc(day(R.bestWin.at))}</p></section>` : ''}
      <section class="mms-paper"><div class="mms-board__head"><span class="mms-kicker" style="color:var(--mms-paper-ink-2)">Head to head</span><span class="mms-tiny mms-ink-2">Won-lost</span></div><ol class="mms-board">${opponents(R, C).map(o => {
        const n = tierRank(o.tier);
        return `<li class="mms-board__row sm-h2h"><span class="sm-tier" role="img" aria-label="${esc(tierLabel(o.tier) || 'Retired')}">${[1, 2, 3, 4].map(t => `<i class="${t <= n ? 'on' : ''}"></i>`).join('')}</span><span class="mms-board__name">${esc(o.name)}</span><span class="mms-board__sum">${o.w + o.l ? `<b>${o.w}-${o.l}</b>` : 'Not played'}</span></li>`; }).join('')}</ol></section>`;

    // shot stats per match, with the last 10
    if (log.length) {
      const S = shots(log), arrow = s => (s.dir > 0 ? '↑' : s.dir < 0 ? '↓' : '');
      html += `<p class="mms-kicker sm-label">Shots per match</p>
        <section class="mms-plate sm-trend"><div class="sm-trend__h"><span></span><span>Last ${Math.min(TREND, log.length)}</span><span>Avg</span><span>All</span></div>${S.map(s => {
          const top = Math.max(1, ...s.series);
          return `<div class="sm-trend__r"><span>${esc(s.label)}</span><span class="sm-spark" role="img" aria-label="${esc(s.label)} in the last ${s.series.length} matches: ${s.series.join(', ')}">${s.series.map(v => `<i style="height:${Math.max(8, Math.round(v / top * 100))}%"${v ? '' : ' class="z"'}></i>`).join('')}</span>
            <b>${fmt1(s.last)}${s.before != null && s.dir ? ` <em class="${s.better > 0 ? 'up' : 'down'}" title="${s.better > 0 ? 'Better' : 'Worse'} than the ${TREND} before (${fmt1(s.before)})">${arrow(s)}</em>` : ''}</b><b class="mms-ink-3">${fmt1(s.all)}</b></div>`; }).join('')}</section>
        <p class="mms-hint">Scout’s shots in each finished match and daily. The arrow compares the last ${TREND} matches with the ${TREND} before them.${log.length >= MAX ? ` The log keeps the last ${MAX} matches.` : ''}</p>`;
    } else html += `<p class="mms-kicker sm-label">Shots per match</p><section class="mms-paper"><div class="mms-empty"><p>Finish a match or a daily and your winners, errors, aces and double faults show here.</p></div></section>`;

    // personal records
    const rec = (label, r, unit) => `<div class="mms-prow"><div><span>${label}</span><p class="sm-sub">${r ? when(r) : 'Not set yet'}</p></div><b class="sm-big">${r ? `${r.v}<small> ${unit}</small>` : '-'}</b></div>`;
    html += `<p class="mms-kicker sm-label">Personal records</p>
      <div class="mms-plate sm-rows">${rec('Fastest serve', R.serve, 'km/h')}${rec('Longest rally', R.rally, 'shots')}${rec('Most aces in a match', R.aces, R.aces && R.aces.v === 1 ? 'ace' : 'aces')}</div>
      <p class="mms-hint">From matches and dailies. The serve counts when it lands in.</p>`;

    // drills
    const DR = drills(x.drillBest(), C), star = n => `<span class="mms-stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
    html += `<p class="mms-kicker sm-label">Drills${DOT}${DR.stars} of ${DR.max} stars</p>
      <section class="mms-paper"><ol class="mms-board">${DR.list.map(d => `<li class="mms-board__row sm-drillrow"><span class="mms-board__name">${esc(d.label)}</span><span class="mms-board__sum">${d.best != null ? `${d.best}/${C.drillBalls}` : 'New'}</span>${star(d.stars)}</li>`).join('')}</ol></section>
      <button class="mms-plate sm-card" data-go="practice"><span class="mms-h3">Go to the drills</span><span class="mms-p mms-small">${C.drillBalls} balls a drill. Every star is kept on this device.</span>${next}</button>
      <p class="mms-hint">Everything here is kept on this device. The boards show everyone’s dailies.</p>
      <button class="mms-cta" data-back>Done</button>`;
    mount.innerHTML = html;
    mount.querySelector('[data-go]').onclick = () => x.onDrills && x.onDrills();
  }

  const API = { LOG_KEY, REC_KEY, MAX, TREND, CAL, tally, notePoint, entry, load, records, add, daily, shots, opponents, drills, render };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashStats = API;
})(this);
