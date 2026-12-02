// Scout Swing macro and social layer (Nelson 2026-12-02): "Beat my score" links for course rounds, the live vs-challenger chip,
// the head-to-head card, the career (handicap tier, play streak, badges) and the next-round loop. The logic is golf-v3/career.js
// (window.GolfCareer, tested in node); this file is the DOM. Presentation only: nothing here reaches the sim or the ranked Daily.
const C = window.GolfCareer, G = window.V3, ls = localStorage, KEY = 'ss.career.v1', BEAT = 'ss.beat';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d), DOT = ' \u00b7 ';
let D = null; // init deps: { UI, A, round, courses, name, today }
// ---------------- storage ----------------
export const career = () => { try { const c = JSON.parse(ls.getItem(KEY) || 'null'); return c && c.v === 1 ? c : C.blank(); } catch (e) { return C.blank(); } };
const save = c => { try { ls.setItem(KEY, JSON.stringify(c)); } catch (e) {} };
// ---------------- the incoming challenge ----------------
// ?beat=<code> wins over a saved one; the saved one (ss.beat) survives a reload until it is played out or dropped
let pending = null, active = null;
function loadPending() { const q = new URLSearchParams(location.search), code = q.get('beat');
  let c = code ? C.decode(code) : null; if (code && !c && D) setTimeout(() => D.UI.toast('That challenge link is broken'), 600);
  if (c) { try { ls.setItem(BEAT, code); } catch (e) {} q.delete('beat'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  else { const s = ls.getItem(BEAT); c = s ? C.decode(s) : null; }
  const known = new Set(D.A.holeIds().map(h => h.id)); if (c && !c.holes.every(id => known.has(id.split('@')[0]))) c = null; // a hole this build does not have
  pending = c; }
const drop = () => { pending = null; try { ls.removeItem(BEAT); } catch (e) {} };
const parOf = ids => ids.reduce((a, id) => a + ((D.A.holeIds().find(h => h.id === id.split('@')[0]) || {}).par || 0), 0);
// the round's name: a known stretch (Amen Corner), the course and its count, or the code's own title
export function titleOf(ids, given) {
  const hs = D.A.holeIds(), base = ids.map(id => id.split('@')[0]);
  if (base.join() === C.AMEN.join()) return 'Amen Corner';
  const cs = [...new Set(base.map(id => (hs.find(h => h.id === id) || {}).course))], crs = cs.map(c => (D.courses.find(x => x.id === c) || {}).name || c);
  if (given) return given;
  if (cs.length === 1) return `${crs[0]}${DOT}${ids.length} holes`;
  if (cs.length === 2 && cs.every(c => /^(augusta|lakes)/.test(c))) return `${crs[0].split(' \u00b7 ')[0]}${DOT}18 holes`;
  return `${ids.length} holes`; }
const sameHoles = (a, b) => a && b && a.length === b.length && a.every((x, i) => x.split('@')[0] === String(b[i]).split('@')[0]);
function takeOn() { const c = pending; if (!c) return; active = c; D.round('course', c.holes.slice()); }
// ---------------- the title banner ----------------
export function title(mount) { if (!pending) return; const c = pending, d = c.total - parOf(c.holes), t = titleOf(c.holes, c.title);
  const b = document.createElement('section'); b.className = 'mms ss-beat'; b.setAttribute('aria-label', 'Challenge');
  b.innerHTML = `<button type="button" class="ss-beat__x" aria-label="Drop the challenge">\u00d7</button><p class="mms-kicker">Beat my score</p>
    <p class="ss-beat__h">Beat <b>@${esc(c.name)}</b>\u2019s <i>${fmt(d)}</i> on ${esc(t)}</p><p class="ss-beat__s">${c.total} strokes${DOT}${c.holes.length} hole${c.holes.length === 1 ? '' : 's'}${DOT}hole by hole on your HUD</p>
    <button type="button" class="mms-cta ss-beat__go">Take it on</button>`;
  b.querySelector('.ss-beat__go').onclick = takeOn; b.querySelector('.ss-beat__x').onclick = () => { drop(); b.remove(); };
  mount.append(b); }
// a round started from the menu: the challenge stays live only if it is the same holes
export function roundStarted(md, holes) { if (!(md === 'course' && active && sameHoles(holes, active.holes))) active = null; }
// ---------------- the live chip ----------------
const chip = document.createElement('div'); chip.id = 'ssVs'; chip.className = 'ss-vs'; chip.hidden = true; chip.setAttribute('aria-live', 'polite'); document.body.append(chip);
let shown = '';
(function loop() { let html = '';
  if (active && G.R && G.R.mode === 'course' && !G.ghost && sameHoles(G.R.holes, active.holes) && G.mode !== 'end') {
    const hs = G.R.holes.map(id => D.A.holeIds().find(h => h.id === id.split('@')[0]) || { par: 4 }), mine = (G.res || []).map((d, i) => hs[i].par + d), s = C.vs(mine, active.strokes);
    const here = active.strokes[Math.min(G.hi, active.strokes.length - 1)], cls = s.diff > 0 ? 'up' : s.diff < 0 ? 'dn' : 'ev';
    html = `vs <b>${esc(active.name)}</b>${DOT}<i class="${cls}">${s.through ? s.text : 'EVEN'}</i>${s.through && !s.done ? ` thru ${s.through}` : ''}${!s.done ? `${DOT}their ${here} here` : ''}`; }
  if (html !== shown) { shown = html; chip.innerHTML = html; chip.hidden = !html; }
  requestAnimationFrame(loop); })();
// ---------------- links and sharing ----------------
const myName = () => { const conn = G.conn; try { const p = conn && conn.identity && conn.identity.player(); if (p && p.handle) return p.handle; } catch (e) {} try { return conn.identity.name(); } catch (e) { return 'A friend'; } };
export function challengeLink(holes, strokes, t) { return C.link(location.origin + location.pathname, C.encode({ holes, strokes, name: myName(), title: t === titleOf(holes) ? '' : t })); }
async function sendLink(url, text) {
  try { if (navigator.share) { await navigator.share({ text: text + '\n' + url, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  if (D.UI.copy) D.UI.copy(text + '\n' + url, 'Challenge link copied'); else { try { await navigator.clipboard.writeText(text + '\n' + url); D.UI.toast('Challenge link copied'); } catch (e) { D.UI.toast(url, 6000); } } }
// ---------------- the end of a round ----------------
// o: ui.js's end(o) plus { title }. Returns { status (markup or ''), strip (markup for the panel), earned (badges for the result card),
// challenge: { label, onClick } (the quiet button), next: [{ label, holes }] }
export function end(o) {
  const R = o.R, rec = o.rec, ids = R.holes || [], course = (o.holes[0].spec || {}).course, day = D.today();
  const vsS = active && R.mode === 'course' && sameHoles(ids, active.holes) ? C.vs(rec.strokes, active.strokes) : null, rival = active;
  let res = null;
  if (R.mode !== 'practice' && !rec.abandoned) {
    res = C.record(career(), { day, mode: R.mode, course: o.holes.every(h => (h.spec || {}).course === course) ? course : '',
      holes: o.holes.map(h => ({ id: h.id, par: h.par })), strokes: rec.strokes, picked: rec.picked, allCourses: D.courses.map(c => c.id), vs: vsS ? vsS.result : null });
    save(res.career); }
  let status = '';
  if (vsS) { const w = vsS.result, head = w === 'win' ? 'Victory' : w === 'tie' ? 'All square' : 'Rematch?';
    status = `<div class="ss-h2h ss-h2h--${w}"><p class="mms-kicker">Head to head${DOT}${esc(o.title)}</p><p class="ss-h2h__h">${head}</p>
      <p class="ss-h2h__s">${esc(C.verdict(vsS, rival.name))}</p><div class="ss-h2h__row"><span><b>You</b>${rec.total}</span><span><b>${esc(rival.name)}</b>${rival.total}</span></div></div>`;
    if (w === 'win' || w === 'tie') drop(); active = w === 'loss' ? rival : null; }
  // the career strip: the handicap and tier, the streak, a tier step up. Quiet, in the panel, never a popup
  let strip = '';
  if (res) { const h = res.hcp.after, t = C.tierOf(h), up = res.tier.up, sk = res.streak, moved = res.hcp.before != null && h != null ? Math.round((h - res.hcp.before) * 10) / 10 : 0;
    strip = `<div class="ss-cs" role="group" aria-label="Career"><span><small>Handicap</small><b>${C.hcpText(h)}</b>${moved ? `<em class="${moved < 0 ? 'g' : ''}">${moved < 0 ? '\u25bc' : '\u25b2'}${Math.abs(moved).toFixed(1)}</em>` : ''}</span>
      <span><small>Tier</small><b>${esc(t.name)}</b>${up ? '<em class="g">New</em>' : ''}</span><span><small>Streak</small><b>${sk} day${sk === 1 ? '' : 's'}</b></span></div>`; }
  const earned = res ? res.fresh.map(b => ({ chip: 'Badge', name: b.name, text: b.desc, unlock: true })).concat(res.tier.up ? [{ chip: 'Tier', name: C.tierOf(res.hcp.after).name, text: 'Your handicap moved you up a tier', unlock: true }] : []) : [];
  // the loop: the other nine of the same course, Amen Corner after Augusta, the full 18
  const next = [], H = D.A.holeIds(), of = c => H.filter(h => h.course === c).map(h => h.id), pair = { augusta_front: 'augusta', augusta: 'augusta_front', lakes_front: 'lakes', lakes: 'lakes_front' };
  if (R.mode === 'course' && course && pair[course] && of(pair[course]).length && ids.length === 9) next.push({ label: /_front$/.test(course) ? 'Back 9' : 'Front 9', holes: of(pair[course]) });
  if (R.mode === 'course' && /^augusta/.test(course || '') && !sameHoles(ids, C.AMEN) && C.AMEN.every(id => H.some(h => h.id === id))) next.push({ label: 'Amen Corner', holes: C.AMEN.slice() });
  const label = vsS ? 'Send rematch' : 'Challenge a friend';
  const challenge = R.mode === 'practice' || rec.abandoned ? null : { label, onClick: () => {
    const url = challengeLink(ids, rec.strokes, o.title), d = rec.toPar;
    sendLink(url, vsS ? `Rematch? ${C.verdict(vsS, rival.name)} on ${o.title}. Your go:` : `Beat my ${fmt(d)} (${rec.total}) on ${o.title} in Scout Swing`); } };
  return { status, strip, earned, challenge, next };
}
export function nextRow(next, go) { if (!next.length) return null; const r = document.createElement('div'); r.className = 'ss-next';
  r.innerHTML = '<span class="mms-kicker">Up next</span>' + next.map((n, i) => `<button type="button" class="mms-qb" data-n="${i}">${esc(n.label)}</button>`).join('');
  r.querySelectorAll('[data-n]').forEach(b => b.onclick = () => go(next[+b.dataset.n].holes)); return r; }
// ---------------- the career sheet ----------------
export function sheet() { const c = career(), h = C.handicap(c.rounds), t = C.tierOf(h), day = D.today(), sk = C.streakNow(c, day);
  D.UI.sheet({ title: 'Career', body: b => {
    const prog = h != null && t.next ? `${C.hcpText(h)} now${DOT}${t.next.name} at ${C.hcpText(t.next.at)}` : h == null ? `Play ${Math.max(0, 3 - c.rounds.filter(r => r.n >= 3).length)} more round${3 - c.rounds.length === 1 ? '' : 's'} for a handicap` : 'Top tier';
    const n = (v, l) => `<span><b>${v}</b><small>${l}</small></span>`;
    b.innerHTML = `<div class="ss-car"><div class="ss-car__tier"><p class="mms-kicker">Skill tier</p><p class="ss-car__t">${esc(t.name)}</p><p class="mms-hint">${esc(prog)}</p></div>
      <div class="ss-car__n">${n(C.hcpText(h), 'Handicap')}${n(sk, 'Day streak')}${n(c.streak.best || 0, 'Best streak')}${n(c.rounds.length, 'Rounds')}${n(c.birdies, 'Birdies')}${n(c.eagles, 'Eagles')}${n(c.aces, 'Aces')}${n(`${c.wins}-${c.losses}`, 'Challenges')}</div>
      <p class="mms-sect">Badges${DOT}${Object.keys(c.badges).length}/${C.BADGES.length}</p>
      <div class="ss-car__b">${C.BADGES.map(x => `<span class="${c.badges[x.id] ? 'on' : ''}" title="${esc(x.desc)}"><b>${esc(x.name)}</b><small>${c.badges[x.id] ? esc(c.badges[x.id]) : esc(x.desc)}</small></span>`).join('')}</div></div>`; } }); }
// the title chip: tier and streak, one tap to the career
export function titleChip(mount) { const c = career(), h = C.handicap(c.rounds), sk = C.streakNow(c, D.today());
  if (!c.rounds.length) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'ss-tchip';
  b.innerHTML = `<b>${esc(C.tierOf(h).name)}</b>${h != null ? `${DOT}HCP ${C.hcpText(h)}` : ''}${sk > 1 ? `${DOT}<i>${sk}-day streak</i>` : ''}`; b.setAttribute('aria-label', 'Career: ' + b.textContent); b.onclick = sheet; mount.append(b); }
export function careerRow() { const c = career(), h = C.handicap(c.rounds); return { icon: 'star', title: 'Career', value: `${C.tierOf(h).name}${h != null ? DOT + C.hcpText(h) : ''}`, chevron: true, attrs: 'data-career' }; }
// ---------------- style ----------------
const st = document.createElement('style'); st.textContent = `
.ss-beat{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 76px);z-index:5;width:min(92vw,380px);box-sizing:border-box;background:rgba(10,8,5,.86);border:1px solid rgba(255,84,8,.55);border-radius:16px;padding:12px 14px 14px;color:#F2EBE8;display:flex;flex-direction:column;gap:6px;backdrop-filter:blur(6px)}
.ss-beat .mms-kicker{margin:0;color:#FF5408}.ss-beat__h{margin:0;font:400 22px/1.15 var(--mms-font-display,Georgia,serif)}.ss-beat__h i{font-style:normal;color:#FF5408}.ss-beat__s{margin:0;font:600 12px/1.3 var(--mms-font-ui,Inter,system-ui,sans-serif);color:#C2BAB8}
.ss-beat__go{margin-top:4px}.ss-beat__x{position:absolute;right:6px;top:4px;background:none;border:0;color:#C2BAB8;font-size:22px;line-height:1;padding:6px 8px;cursor:pointer}
#fam.hide .ss-beat{display:none}
.ss-vs{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 92px);z-index:6;background:rgba(10,8,5,.66);border:1px solid rgba(255,84,8,.5);color:#F4ECDC;font:700 12px/1 var(--mms-font-ui,Inter,system-ui,sans-serif);padding:7px 12px;border-radius:999px;white-space:nowrap;max-width:min(86vw,360px);overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.ss-vs b{color:#FFB48A}.ss-vs i{font-style:normal;font-weight:800}.ss-vs i.up{color:#7FE08A}.ss-vs i.dn{color:#FF7A5C}.ss-vs i.ev{color:#F2EBE8}
body:not(.play) .ss-vs,body[data-card] .ss-vs{display:none}
.ss-h2h{border-radius:14px;padding:12px 14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;gap:4px}
.ss-h2h--win{border-color:rgba(127,224,138,.6)}.ss-h2h--loss{border-color:rgba(255,84,8,.6)}.ss-h2h .mms-kicker{margin:0}
.ss-h2h__h{margin:0;font:400 28px/1.05 var(--mms-font-display,Georgia,serif)}.ss-h2h--win .ss-h2h__h{color:#7FE08A}.ss-h2h--loss .ss-h2h__h{color:#FF5408}.ss-h2h__s{margin:0;font:600 13px/1.3 var(--mms-font-ui,Inter,sans-serif);color:#C2BAB8}
.ss-h2h__row{display:flex;gap:10px;margin-top:4px}.ss-h2h__row span{flex:1;min-width:0;display:flex;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(255,255,255,.05);font:800 16px/1 var(--mms-font-ui,Inter,sans-serif)}.ss-h2h__row b{font-weight:600;font-size:12px;color:#C2BAB8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss-cs{display:flex;gap:6px}.ss-cs span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding:7px 9px;border-radius:10px;background:rgba(255,255,255,.05)}.ss-cs small{font:700 10px/1 var(--mms-font-ui,Inter,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:#877A78}
.ss-cs b{font:800 14px/1.1 var(--mms-font-ui,Inter,sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ss-cs em{font:700 10px/1 var(--mms-font-ui,Inter,sans-serif);font-style:normal;color:#FF7A5C}.ss-cs em.g{color:#7FE08A}
.ss-next{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ss-next .mms-kicker{margin:0 4px 0 0}.ss-next .mms-qb{flex:1;min-width:110px}
.ss-tchip{position:fixed;right:max(12px,env(safe-area-inset-right,0px));top:calc(env(safe-area-inset-top,0px) + 18px);z-index:5;background:rgba(10,8,5,.6);border:1px solid rgba(242,235,232,.25);color:#F2EBE8;border-radius:999px;padding:7px 12px;font:700 12px/1 var(--mms-font-ui,Inter,sans-serif);cursor:pointer;max-width:56vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ss-tchip b{color:#FF5408}.ss-tchip i{font-style:normal;color:#FFB48A}#fam.hide .ss-tchip{display:none}
.ss-car{display:flex;flex-direction:column;gap:12px;width:100%}.ss-car__t{margin:0;font:400 34px/1 var(--mms-font-display,Georgia,serif);color:#FF5408}.ss-car__tier .mms-kicker,.ss-car__tier .mms-hint{margin:2px 0}
.ss-car__n{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.ss-car__n span{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:10px;background:rgba(255,255,255,.05)}.ss-car__n b{font:800 16px/1 var(--mms-font-ui,Inter,sans-serif)}.ss-car__n small{font:600 10px/1.1 var(--mms-font-ui,Inter,sans-serif);color:#877A78;text-align:center}
.ss-car__b{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}.ss-car__b span{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:10px;border:1px dashed rgba(242,235,232,.18);opacity:.55}.ss-car__b span.on{opacity:1;border:1px solid rgba(255,84,8,.6);background:rgba(255,84,8,.08)}
.ss-car__b b{font:800 13px/1.1 var(--mms-font-ui,Inter,sans-serif)}.ss-car__b small{font:600 10.5px/1.2 var(--mms-font-ui,Inter,sans-serif);color:#C2BAB8}
@media (max-width:360px){.ss-car__n{grid-template-columns:repeat(2,1fr)}.ss-beat__h{font-size:19px}}`;
document.head.append(st);
// Amen Corner (Augusta 11, 12, 13) when this build has those holes: { ids, par }
export function amen() { const H = D.A.holeIds(), hs = C.AMEN.map(id => H.find(h => h.id === id)); return hs.every(Boolean) ? { ids: C.AMEN.slice(), par: hs.reduce((a, h) => a + h.par, 0) } : null; }
export function init(deps) { D = deps; loadPending(); }
export const debug = { get active() { return active; }, get pending() { return pending; }, takeOn };
