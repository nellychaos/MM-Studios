// Scout Swing: play a ghost in the Daily (Nelson, 2026-11-13; the swing-social design, items 1 and 2). Presentation only.
// - The picker (a core sheet): the leader, the golfer just above you, your friends, your rivals (GET /daily/swing/ghosts, api/_lib/ghost.js),
//   or a golfer by name. It opens from the button on the first tee (before the first shot) and from the card between holes.
// - The chosen golfer's finished round of that day comes with its input log (GET /daily/swing/ghost); game.js replays it as ghost ball
//   flights shot by shot: its shot N plays after the golfer's own shot N, and its ball lies where it lay (golf-v3/match.js turn). The match
//   against it runs hole by hole (golf-v3/match.js).
// - The chip under the HUD: "vs Alba_Tross · 1 up" for the rest of the round. A ranked go plays the same with or without a ghost.
const $ = id => document.getElementById(id), G = window.V3, A = G.api, UI = window.MMStudiosUI, GM = window.GolfMatch, HO = window.GolfHoles;
const conn = G.conn, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = { leader: 'Leader', above: 'Just above you', friend: 'Friend', rival: 'Rival' };
const tp = d => (d == null ? '' : d === 0 ? 'E' : d > 0 ? '+' + d : String(d));
const can = () => !!(G.R && G.R.mode === 'daily' && conn && !conn.noApi);
let busy = false;

// the choices, one row per golfer (the leader can be a friend too: one row, both words)
function rows(list) {
  const by = new Map();
  for (const c of list.choices || []) { const r = by.get(c.ref); if (r) { r.kinds.push(c.me ? 'You' : KIND[c.kind]); continue; } by.set(c.ref, Object.assign({ kinds: [c.me ? 'You' : KIND[c.kind]] }, c)); }
  return [...by.values()].map(c => ({ id: c.ref, title: c.me ? 'Your ranked round' : c.name, meta: `${[...new Set(c.kinds)].join(', ')} · ${tp(c.toPar)}`, desc: `${c.summary}${c.verified ? '' : ', not checked by the replay yet'}.` }));
}
async function use(R0, q, kind) {
  const g = await conn.request('GET', `/daily/swing/ghost?key=${encodeURIComponent(R0.key)}&${q}`);
  if (G.R !== R0) return null;
  const gh = A.setGhost({ key: R0.key, mode: 'daily', name: g.me ? 'You' : g.name, inputs: g.inputs, level: g.level || undefined, ref: g.ref, kind });
  A.cardGhost(); chip(true);
  if (gh) UI.toast(`${gh.name} is your ghost. Each of their shots plays after you play the same shot.`, 2600);
  return gh;
}
const why = e => (e && e.status === 0 ? 'No connection. Try again in a moment.' : e && e.code === 'no_round' ? 'That golfer has no finished round on this day.' : 'The ghosts are not here now. Try again later.');
// at: { through, toPar } from the card between holes (the golfer just above at this point), else nothing
async function pickGhost(at) {
  if (!can() || busy) return; const R0 = G.R; busy = true;
  let list; try { list = await conn.request('GET', `/daily/swing/ghosts?key=${encodeURIComponent(R0.key)}` + (at ? `&through=${at.through}&toPar=${at.toPar}` : '')); }
  catch (e) { busy = false; UI.toast(why(e)); return; }
  busy = false; if (G.R !== R0) return;
  const items = [{ id: 'none', title: 'No ghost', desc: 'Play on your own.' }].concat(rows(list));
  const before = `<p class="mms-p">${list.n ? `Play a finished round of ${R0.key === G.key ? 'today' : R0.key}, hole by hole. Each of their shots plays after you play the same shot.` : 'Nobody has finished this round yet. Try again later, or name a golfer.'}</p>`;
  const after = `<div class="mms-col" style="width:100%;gap:8px;align-items:stretch"><div class="mms-field"><label for="ssGhN">Or a golfer by name</label><input class="mms-input" id="ssGhN" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Name or friend code"><p class="mms-error" data-err="ssGhN"></p></div><button class="mms-btn mms-btn--sm" type="button" data-ghn>Play this golfer</button></div>`; // one root: the sheet keeps the first element of a string
  const sh = UI.picker({ title: 'Play a ghost', value: G.ghost && G.ghost.ref ? G.ghost.ref : 'none', items, before, after,
    onPick: id => { if (id === 'none') { A.setGhost(null); A.cardGhost(); chip(true); return; }
      const c = (list.choices || []).find(x => x.ref === id); use(R0, 'player=' + encodeURIComponent(id), c ? c.kind : 'pick').catch(e => UI.toast(why(e))); } });
  const b = sh.body.querySelector('[data-ghn]'), inp = sh.body.querySelector('#ssGhN'), err = sh.body.querySelector('[data-err="ssGhN"]');
  const go = async () => { const v = inp.value.trim(); if (!/^[A-Za-z0-9_]{3,16}$/.test(v)) { err.textContent = 'Type a name of 3-16 letters, numbers or _'; return; }
    b.disabled = true; try { if (await use(R0, 'player=' + encodeURIComponent(v), 'name')) sh.close('pick'); } catch (e) { err.textContent = why(e); } b.disabled = false; };
  b.onclick = go; inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

// the button on the first tee and the match chip during the round. Updated from a frame loop, and the DOM only when its text changes
const box = document.createElement('button'); box.type = 'button'; box.id = 'ssGhost'; box.className = 'ss-gh'; box.hidden = true;
box.addEventListener('pointerdown', e => e.stopPropagation()); box.onclick = () => pickGhost(null); document.body.append(box);
const st = document.createElement('style'); st.textContent = `
.ss-gh{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 92px);z-index:6;border:1px solid rgba(143,195,255,.6);background:rgba(10,8,5,.66);color:#F4ECDC;
  font:700 12px/1 var(--mms-font-ui,Inter,system-ui,sans-serif);text-transform:none;letter-spacing:0;padding:7px 12px;border-radius:999px;white-space:nowrap;max-width:min(78vw,340px);overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.ss-gh b{color:#8FC3FF;font-weight:800}.ss-gh i{font-style:normal;color:#FF5408}
body:not(.play) .ss-gh,body[data-card] .ss-gh{display:none}`;
document.head.append(st);
let shown = '';
function chip(force) {
  let html = '';
  if (can() && G.st && G.mode !== 'card' && G.mode !== 'end') {
    if (G.ghost && GM) { const hs = G.R.holes.map(id => HO.hole(id)), mine = (G.res || []).map((d, i) => hs[i].par + d), s = GM.state(mine, G.ghost.rec.strokes, hs.length), txt = s.done ? GM.resultText(s, G.ghost.name) : GM.standText(s);
      html = `vs <b>${esc(G.ghost.name)}</b> · <i>${esc(txt)}</i>`; }
    else if (G.hi === 0 && G.st.strokes === 0 && !(G.guide >= 0)) html = '<b>+</b> Play a ghost'; // the first tee only; not in the guided first round
  }
  if (html !== shown || force) { shown = html; box.innerHTML = html; box.hidden = !html; box.setAttribute('aria-label', html ? box.textContent + (G.ghost ? '. Change the ghost' : '') : ''); }
}
(function loop() { chip(false); requestAnimationFrame(loop); })();

window.SSUI = window.SSUI || {}; window.SSUI.pickGhost = pickGhost;
export { pickGhost };
