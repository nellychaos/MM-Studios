// Scout Swing scorecard (Nelson, 2026-11-13: "more realistic scorecards, between each hole of the Daily, with other players' scores at
// the same point"). One card for the card between holes (game.js holeDone) and the end of a round (ui/ui.js end): a printed club
// scorecard on cream paper. Rows: hole, name, length, par, the score with the golf marks (eagle or better: two rings; birdie: a ring;
// par: plain; bogey: a box; double bogey or worse: two boxes), putts, and the running score to par. Holes not played yet are blank.
// A 9-hole round (Weekend 9, a course) gets Out and Total columns; 18 holes get Out, In and Total; 3 holes get Total. fieldHTML() is the field at the same point
// (api/_lib/field.js): the place after this hole, the spread, the leader, the field's average on the hole and the friends.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const toParText = d => (d === 0 ? 'E' : d > 0 ? '+' + d : String(d));
const mark = d => (d <= -2 ? 'eg' : d === -1 ? 'bi' : d === 0 ? 'pa' : d === 1 ? 'bo' : 'db');
const MARK_WORD = { eg: 'eagle or better', bi: 'birdie', pa: 'par', bo: 'bogey', db: 'double bogey or worse' };
const ord = n => { const t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); };

// o: { holes: [hole objects: name, par, length], strokes: [n per played hole], putts: [n], now: index of the hole just finished
// (highlighted), title, dist: metres -> text, extra: [{ label, strokes: [n] }] (a friend's ghost), pb: Set of hole indexes }
export function cardHTML(o) {
  const H = o.holes, N = H.length, st = o.strokes || [], pu = o.putts || [], dist = o.dist || (m => Math.round(m) + ' m'), nine = N === 9, eighteen = N === 18;
  const first = o.start || 1; // the number of the first hole (a back nine starts at 10, Amen Corner at 11)
  // the sum columns after the holes: 9 holes get Out and Total, 18 get Out after the 9th, In after the 18th and Total; others Total
  const ins = eighteen ? { 8: 'Out', 17: 'In' } : nine ? { 8: 'Out' } : {}, spans = eighteen ? { Out: [0, 9], In: [9, 18] } : { Out: [0, 9] };
  const sum = (a, i0, i1) => { let t = 0, any = false; for (let i = i0; i < i1; i++) if (a[i] != null) { t += a[i]; any = true; } return any ? t : ''; };
  const parSum = (i0, i1) => H.slice(i0, i1).reduce((a, h) => a + h.par, 0);
  const lenSum = (i0, i1) => H.slice(i0, i1).reduce((a, h) => a + (h.length || 0), 0);
  const unit = (String(dist(100)).match(/[a-z]+$/) || ['m'])[0], bare = m => String(dist(m)).replace(/\s*[a-z]+$/, '');
  let run = 0; const toPar = st.map((s, i) => (run += s - H[i].par));
  // f(i0, i1): the value of a sum column over holes i0..i1-1; the Total column covers every hole
  const weave = (cells, f, cls = '') => { const out = []; cells.forEach((c, i) => { out.push(c); if (ins[i]) out.push(`<td class="sum ${cls}">${f(...spans[ins[i]], ins[i])}</td>`); }); return out.join('') + `<td class="sum ${cls}">${f(0, N, 'Total')}</td>`; };
  const head = c => `<th class="${c === o.now ? 'now' : ''}" scope="col">${c + first}</th>`;
  const row = (label, cells, f, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${weave(cells, f, cls)}</tr>`;
  const scoreCell = i => { const s = st[i]; if (s == null) return `<td class="${i === o.now ? 'now' : ''}"></td>`; const m = mark(s - H[i].par);
    return `<td class="${i === o.now ? 'now' : ''}${o.pb && o.pb.has(i) ? ' pb' : ''}"><span class="sc-m ${m}" aria-label="${s}, ${MARK_WORD[m]}">${s}</span></td>`; };
  const tpAt = (i0, i1) => { let d = 0, any = false; for (let i = i0; i < Math.min(i1, st.length); i++) { d += st[i] - H[i].par; any = true; } return any ? toParText(d) : ''; };
  const played = st.length, total = sum(st, 0, N), tp = played ? toPar[played - 1] : null;
  return `<div class="sc" role="table" aria-label="Scorecard${o.title ? ', ' + esc(o.title) : ''}">
    ${o.title ? `<div class="sc-t"><span>${esc(o.title)}</span>${played ? `<b>${toParText(tp)}</b>` : ''}</div>` : ''}
    <div class="sc-w"><table>
      <thead><tr><th scope="col">Hole</th>${weave([...H.keys()].map(head), (i0, i1, nm) => nm).replace(/<td class="sum ">(\w+)<\/td>/g, '<th class="sum" scope="col">$1</th>')}</tr></thead>
      <tbody>
        ${row('', H.map((h, i) => `<td class="nm ${i === o.now ? 'now' : ''}" title="${esc(h.name)}">${esc(h.name)}</td>`), () => '', 'names')}
        ${row(unit === 'yd' ? 'Yards' : 'Metres', H.map((h, i) => `<td class="${i === o.now ? 'now' : ''}">${h.length ? bare(h.length) : ''}</td>`), (i0, i1) => bare(lenSum(i0, i1)), 'len')}
        ${row('Par', H.map((h, i) => `<td class="${i === o.now ? 'now' : ''}">${h.par}</td>`), (i0, i1) => parSum(i0, i1), 'par')}
        ${row(esc(o.you || 'Score'), H.map((h, i) => scoreCell(i)), (i0, i1) => sum(st, i0, i1), 'you')}
        ${(o.extra || []).map(x => row(esc(x.label), H.map((h, i) => `<td class="${i === o.now ? 'now' : ''}">${x.strokes && x.strokes[i] != null && i < Math.max(played, 0) ? x.strokes[i] : ''}</td>`), (i0, i1) => sum((x.strokes || []).slice(0, played), i0, i1), 'gh')).join('')}
        ${pu.length ? row('Putts', H.map((h, i) => `<td class="${i === o.now ? 'now' : ''}">${pu[i] != null ? pu[i] : ''}</td>`), (i0, i1) => sum(pu, i0, i1), 'putts') : ''}
        ${row('To par', H.map((h, i) => `<td class="${i === o.now ? 'now' : ''}">${toPar[i] != null ? toParText(toPar[i]) : ''}</td>`), (i0, i1, nm) => nm === 'Total' ? (tp == null ? '' : toParText(tp)) : tpAt(i0, i1), 'tp')}
      </tbody></table></div>
    <div class="sc-key" aria-hidden="true"><span><i class="sc-m eg">3</i>Eagle</span><span><i class="sc-m bi">3</i>Birdie</span><span><i class="sc-m bo">5</i>Bogey</span><span><i class="sc-m db">6</i>Double</span></div>
  </div>`;
}

// f: the answer of GET /daily/swing/field; mine: { toPar, strokes (this hole) }
// the rivalry line under the place: how far to the next score up and the place it holds ("1 stroke behind T3"), or the lead
export function chaseHTML(hist, me) {
  if (!me || !hist) return ''; const better = hist.filter(h => h.toPar < me.toPar), worse = hist.filter(h => h.toPar > me.toPar);
  if (!better.length) { const tie = (hist.find(h => h.toPar === me.toPar) || {}).n || 0; if (tie) return `<p class="sc-fc">Tied for the lead</p>`;
    return worse.length ? `<p class="sc-fc"><b>Leading</b> by ${Math.min(...worse.map(h => h.toPar)) - me.toPar}</p>` : ''; }
  const t = Math.max(...better.map(h => h.toPar)), d = me.toPar - t, above = better.filter(h => h.toPar < t).reduce((a, h) => a + h.n, 0), grp = better.find(h => h.toPar === t).n;
  return `<p class="sc-fc"><b>${d} stroke${d === 1 ? '' : 's'}</b> behind ${grp > 1 ? 'T' : '#'}${above + 1}</p>`; }
export function fieldHTML(f, mine) {
  if (!f || !f.n) return `<div class="sc-f"><div class="sc-fk">The field after hole ${f ? f.through : ''}</div><p class="sc-fp">You are the first golfer through this hole today.</p></div>`;
  const me = f.me, n = f.n + 1, place = me ? `${me.tied ? 'T' : ''}${ord(me.place)}` : '', k = f.through;
  const all = new Map(f.hist.map(h => [h.toPar, h.n])); if (me) all.set(me.toPar, (all.get(me.toPar) || 0) + 1); // you are in the bars too
  const max = Math.max(1, ...all.values());
  const keys = [...all.keys()].sort((a, b) => a - b), lo = keys[0], hi = keys[keys.length - 1], span = [];
  for (let t = lo; t <= hi && span.length < 15; t++) span.push(t);
  const avg = f.avg && f.avg[k - 1], hole = mine && mine.strokes != null ? `You ${mine.strokes}` : '';
  return `<div class="sc-f">
    <div class="sc-fk">The field after hole ${k}</div>
    ${me ? `<p class="sc-fp"><b>${place}</b> of ${n} golfer${n === 1 ? '' : 's'} at ${toParText(me.toPar)}${me.behind ? `, ahead of ${me.behind}` : ''}</p>${chaseHTML(f.hist, me)}` : `<p class="sc-fp">${f.n} golfer${f.n === 1 ? '' : 's'} through hole ${k}</p>`}
    <div class="sc-h" role="img" aria-label="Scores to par after hole ${k}: ${f.hist.map(h => `${h.n} at ${toParText(h.toPar)}`).join(', ')}">${span.map(t => { const c = all.get(t) || 0, mineHere = me && me.toPar === t;
      return `<span class="${mineHere ? 'me' : ''}"><i style="height:${c ? Math.max(8, Math.round(100 * c / Math.max(max, 1))) : 0}%"></i><small>${toParText(t)}</small></span>`; }).join('')}</div>
    <ul class="sc-fl">
      ${f.leader ? `<li><span>Leader</span><b>${esc(f.leader.name)}</b><em>${toParText(f.leader.toPar)}</em></li>` : ''}
      ${avg != null ? `<li><span>Field on this hole</span><b>${avg.toFixed(1)} strokes</b><em>${hole}</em></li>` : ''}
      ${(f.friends || []).slice(0, 5).map(x => `<li class="fr"><span>Friend</span><b>${esc(x.name)}${x.done ? '' : ' <small>playing</small>'}</b><em>${toParText(x.toPar)}</em></li>`).join('')}
    </ul></div>`;
}

// the match against the ghost (golf-v3/match.js), over the scorecard on the card between holes: who, the state, and the hole's line.
// s: GolfMatch.state(); M: GolfMatch (its words)
// o.end: the end of the round (the holes won, halved and lost in place of the hole's line)
export function matchHTML(s, name, M, o) {
  if (!s || !M) return '';
  const big = s.done ? M.resultText(s, name) : M.standText(s), cls = s.up > 0 ? 'up' : s.up < 0 ? 'dn' : 'as', n = w => s.holes.filter(x => x === w).length;
  const sub = o && o.end ? `Holes won ${n('won')}, halved ${n('halved')}, lost ${n('lost')}` : s.played ? M.cardLine(s, name) : '';
  return `<div class="sc-mt sc-mt--${cls}"><div class="sc-fk">Match against ${esc(name)}</div><p class="sc-mb">${esc(big)}</p>${sub ? `<p class="sc-ml">${esc(sub)}</p>` : ''}</div>`;
}

export const CSS = `
.sc-mt{margin:8px 0 10px;background:rgba(143,195,255,.12);border:1px solid rgba(143,195,255,.45);border-radius:10px;padding:8px 10px;text-align:left}
.sc-mt .sc-fk{color:#8FC3FF}.sc-mb{margin:4px 0 2px;font:400 26px/1.05 var(--mms-font-display,serif);color:var(--mms-cream,#F4ECDC)}
.sc-mt--up .sc-mb{color:#FF5408}.sc-ml{margin:0;font-size:12px;color:var(--mms-ink-3,#b8ab9a)}
.card:has(.sc){width:min(440px,95vw);padding:14px 12px}.card .sc table{margin:0}.card .sc td,.card .sc td:last-child{text-align:center;border-bottom:1px solid #CFC2A6;padding:4px 1px}
.sc{background:#F4ECDC;color:#2A1D12;border-radius:10px;padding:10px 10px 8px;box-shadow:0 1px 0 rgba(255,255,255,.4) inset,0 6px 18px rgba(0,0,0,.35);font:500 12px/1.2 var(--mms-font-ui,Inter,sans-serif);text-align:left}
.sc-t{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #2E5A2A;padding:0 2px 6px;margin-bottom:6px;font:800 10px/1 var(--mms-font-ui,Inter,sans-serif);letter-spacing:.12em;text-transform:uppercase;color:#2E5A2A}
.sc-t b{font:400 22px/1 var(--mms-font-display,serif);letter-spacing:0;color:#2A1D12}
.sc-w{overflow-x:auto;-webkit-overflow-scrolling:touch}
.sc table{border-collapse:collapse;width:100%;table-layout:fixed;min-width:0}
.sc th,.sc td{border:1px solid #CFC2A6;text-align:center;padding:4px 1px;height:26px;font-variant-numeric:tabular-nums}
.sc thead th{background:#2E5A2A;color:#F4ECDC;font:800 11px/1 var(--mms-font-ui,Inter,sans-serif);border-color:#2E5A2A}
.sc tbody th{max-width:52px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;padding-left:4px;font:800 9px/1 var(--mms-font-ui,Inter,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:#6B5A44;width:52px}
.sc thead th:first-child{width:52px;text-align:left;padding-left:4px;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
.sc .sum{background:#EADFC8;font-weight:800}.sc thead .sum{background:#244A21}
.sc .now{background:#FFE3C9}.sc thead th.now{background:#FF5408;color:#2A1D12}
.sc tr.names td{font:600 8px/1.1 var(--mms-font-ui,Inter,sans-serif);color:#6B5A44;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px}
.sc tr.len td{font-size:10px;color:#6B5A44}.sc tr.par td{font-weight:800}
.sc tr.you td{height:32px;font-size:14px;font-weight:800}.sc tr.gh td{color:#2F6FB0;font-weight:700}.sc tr.putts td{font-size:10px;color:#6B5A44}
.sc tr.tp td{font-size:11px;font-weight:800;color:#2E5A2A}
.sc-m{display:inline-grid;place-items:center;width:22px;height:22px;line-height:1;font-style:normal;box-sizing:border-box}
.sc-m.bi{border:1.5px solid #B23A1E;border-radius:50%;color:#B23A1E}
.sc-m.eg{border:1.5px solid #B23A1E;border-radius:50%;color:#B23A1E;box-shadow:0 0 0 2px #F4ECDC,0 0 0 3.5px #B23A1E}
.sc-m.bo{border:1.5px solid #2A1D12}
.sc-m.db{border:1.5px solid #2A1D12;box-shadow:0 0 0 2px #F4ECDC,0 0 0 3.5px #2A1D12}
.sc td.pb{position:relative}.sc td.pb::after{content:"";position:absolute;top:2px;right:2px;width:6px;height:6px;border-radius:50%;background:#FF5408}
.sc-key{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:7px;font:600 9px/1 var(--mms-font-ui,Inter,sans-serif);color:#6B5A44}
.sc-key span{display:flex;align-items:center;gap:4px}.sc-key .sc-m{width:15px;height:15px;font-size:8px}
.sc-key .sc-m.eg,.sc-key .sc-m.db{box-shadow:0 0 0 1.5px #F4ECDC,0 0 0 2.5px currentColor}
.sc-f{margin-top:10px;background:rgba(244,236,220,.08);border:1px solid rgba(244,236,220,.18);border-radius:10px;padding:10px;text-align:left}
.sc-fk{font:800 9px/1 var(--mms-font-ui,Inter,sans-serif);letter-spacing:.12em;text-transform:uppercase;color:var(--mms-ink-3,#b8ab9a)}
.sc-fc{margin:-4px 0 8px;font:600 12px/1.2 var(--mms-font-ui,Inter,sans-serif);color:#C2BAB8}.sc-fc b{color:#FFB48A}.sc-fp{margin:6px 0 8px;font-size:14px;color:var(--mms-cream,#F4ECDC)}.sc-fp b{font:400 26px/1 var(--mms-font-display,serif);color:#FF5408;margin-right:4px}
.sc-h{display:flex;align-items:flex-end;gap:3px;height:58px;padding-bottom:14px;position:relative}
.sc-h span{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative}
.sc-h i{display:block;width:100%;max-width:22px;background:rgba(244,236,220,.35);border-radius:3px 3px 0 0}
.sc-h span.me i{background:#FF5408}
.sc-h small{position:absolute;bottom:-14px;font:700 9px/1 var(--mms-font-ui,Inter,sans-serif);color:var(--mms-ink-3,#b8ab9a)}.sc-h span.me small{color:#FF5408}
.sc-fl{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;font-size:12px}
.sc-fl li{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:baseline;color:var(--mms-cream,#F4ECDC)}
.sc-fl span{font:800 9px/1 var(--mms-font-ui,Inter,sans-serif);letter-spacing:.1em;text-transform:uppercase;color:var(--mms-ink-3,#b8ab9a);min-width:84px}
.sc-fl b{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-fl b small{font-weight:600;color:var(--mms-ink-3,#b8ab9a)}.sc-fl em{font-style:normal;font-weight:800}
`;
let styled = false;
export function ensureStyle() { if (styled || typeof document === 'undefined') return; styled = true; const s = document.createElement('style'); s.id = 'ss-scorecard'; s.textContent = CSS; document.head.append(s); }
