// Scout Sixes stats: the innings log on this device, the all-time records, and the Stats screen (the Smash pattern, smash/stats.js).
// The log and the sums are plain JS with no DOM (node can test them). render() draws the screen in the MM Studios classes, with the
// core's daily parts: store.stats(today) for the daily tiles, MMStudiosUI.statTiles and MMStudiosUI.calendar.
const LOG_KEY = 'ss_innings_log', REC_KEY = 'ss_records', MAX = 200, TREND = 10, CAL = 30;
const readJSON = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: the stats live for this visit */ } };

// one compact record per finished innings: { at, mode ('daily' | 'ranked' | 'practice'), venue, attack, helper, runs, wkts, balls, f4, f6, dots }
export function entry(o) {
  const log = String(o.log || '').split(''), n = x => log.filter(c => c === x).length;
  return { at: o.at || Date.now(), mode: o.mode || 'ranked', venue: o.venue || '', attack: (o.attack || []).join('+'), helper: o.helper || '',
    runs: o.runs | 0, wkts: o.wkts | 0, balls: log.length || (o.balls | 0), f4: n('4'), f6: n('6'), dots: n('·') };
}
export function readLog() { return readJSON(LOG_KEY, []); }
export function readRecords() { return readJSON(REC_KEY, {}); }
// add an innings: the log keeps the last 200; the records keep the best ever, so they outlive the log
export function add(o) {
  const e = entry(o), L = readLog(); L.push(e); while (L.length > MAX) L.shift(); writeJSON(LOG_KEY, L);
  const R = readRecords(), better = (k, v, extra) => { if (v > ((R[k] && R[k].v) ?? -1)) R[k] = Object.assign({ v, at: e.at, venue: e.venue }, extra || {}); };
  better('score', e.runs, { balls: e.balls, wkts: e.wkts }); better('sixes', e.f6); better('fours', e.f4);
  if (e.balls >= 6) better('sr', Math.round(100 * e.runs / e.balls), { runs: e.runs, balls: e.balls });
  writeJSON(REC_KEY, R); return e;
}
// the sums for the screen
export function sums(L) {
  const inn = L.length, runs = L.reduce((t, e) => t + e.runs, 0), balls = L.reduce((t, e) => t + e.balls, 0), outs = L.reduce((t, e) => t + e.wkts, 0);
  const last = L.slice(-TREND), prev = L.slice(-2 * TREND, -TREND), avg = A => (A.length ? A.reduce((t, e) => t + e.runs, 0) / A.length : null);
  const byAttack = {}; for (const e of L) { const k = e.attack || '-'; const b = byAttack[k] || (byAttack[k] = { inn: 0, runs: 0, outs: 0 }); b.inn++; b.runs += e.runs; b.outs += e.wkts; }
  return { inn, runs, balls, outs, avg: outs ? runs / outs : null, sr: balls ? Math.round(100 * runs / balls) : null, f4: L.reduce((t, e) => t + e.f4, 0), f6: L.reduce((t, e) => t + e.f6, 0),
    last, lastAvg: avg(last), prevAvg: avg(prev), byAttack };
}

// the screen: mount = an element; o = { store (the core store), today, attackName(attackKey) }
export function render(mount, o) {
  const UI = window.MMStudiosUI, esc = UI.esc, L = readLog(), S = sums(L), R = readRecords(), st = o.store && o.store.stats ? o.store.stats(o.today, { days: CAL }) : null;
  const fmt1 = v => (v == null ? '-' : (Math.round(v * 10) / 10).toFixed(1)), parts = [];
  if (st) {
    parts.push(`<p class="mms-kicker">Daily Field</p>`);
    parts.push(UI.statTiles([[st.played, 'Played'], [st.best ? st.best.runs + '/' + st.best.wkts : null, 'Best'], [st.current + (st.longest > st.current ? ' (' + st.longest + ')' : ''), 'Day streak']]).outerHTML);
    parts.push(UI.calendar(st.cal, { game: 'sixes', today: o.today }).outerHTML);
  }
  parts.push(`<p class="mms-kicker">Batting</p>`);
  parts.push(UI.statTiles([[S.inn, 'Innings'], [S.runs, 'Runs'], [S.avg == null ? (S.inn ? S.runs + '*' : null) : fmt1(S.avg), 'Average'], [S.sr, 'Strike rate'], [S.f4, 'Fours'], [S.f6, 'Sixes']]).outerHTML);
  if (S.last.length) {
    const max = Math.max(1, ...S.last.map(e => e.runs)), diff = S.prevAvg == null || S.lastAvg == null ? null : S.lastAvg - S.prevAvg;
    const trend = diff == null ? '' : diff >= 0.05 ? `↑ ${fmt1(diff)} runs an innings on the 10 before` : diff <= -0.05 ? `↓ ${fmt1(-diff)} runs an innings on the 10 before` : 'The same as the 10 before';
    parts.push(`<p class="mms-kicker">Last ${S.last.length}</p><section class="mms-plate ss-trend"><div class="ss-bars" role="img" aria-label="Runs in the last ${S.last.length} innings: ${S.last.map(e => e.runs).join(', ')}">${S.last.map(e => `<i style="height:${Math.max(4, Math.round(56 * e.runs / max))}px" title="${e.runs}/${e.wkts}"></i>`).join('')}</div><p class="mms-p mms-small">Average ${fmt1(S.lastAvg)}${trend ? '. ' + trend : ''}.</p></section>`);
  }
  const rec = (label, r, txt) => `<div class="mms-prow"><span>${label}</span><b>${r ? esc(txt(r)) : '-'}</b></div>`;
  parts.push(`<p class="mms-kicker">Records</p><section class="mms-paper ss-records">${rec('Highest score', R.score, r => `${r.v}/${r.wkts} off ${r.balls}`)}${rec('Most sixes in an innings', R.sixes, r => String(r.v))}${rec('Most fours in an innings', R.fours, r => String(r.v))}${rec('Best strike rate (6 balls or more)', R.sr, r => `${r.v} (${r.runs} off ${r.balls})`)}</section>`);
  const att = Object.entries(S.byAttack).sort((a, b) => b[1].inn - a[1].inn).slice(0, 6);
  if (att.length) parts.push(`<p class="mms-kicker">Against each attack</p><section class="mms-paper ss-records">${att.map(([k, b]) => `<div class="mms-prow"><span>${esc(o.attackName ? o.attackName(k) : k)}</span><b>${b.inn} inn · avg ${b.outs ? fmt1(b.runs / b.outs) : b.runs + '*'}</b></div>`).join('')}</section>`);
  if (!L.length && !(st && st.played)) parts.push(`<p class="mms-p">No innings yet. Walk out to bat, and your stats start here.</p>`);
  mount.innerHTML = `<div class="mms ss-stats">${parts.join('')}</div>`;
}
