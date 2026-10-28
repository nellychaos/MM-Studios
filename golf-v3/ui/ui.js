// Scout Swing v4 front end and round UI: title, modes, course picker, practice, club bag, settings, pause,
// onboarding, HUD extras and the end-of-round screen. Presentation only; the sim, rules and the harness submit stay in game.js.
const $ = id => document.getElementById(id), G = window.V3, A = G.api, SIM = window.GolfSim, AU = window.GolfAudio || { settings: () => ({}), set() {}, music() {} };
const ls = localStorage, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const COURSES = [
  { id: 'scout', name: 'Longwater', sub: 'Autumn parkland', col: ['#D27434', '#6C9446'] },
  { id: 'saltmarsh', name: 'Saltmarsh', sub: 'Coastal links', col: ['#6E9BB0', '#B3A766'] },
  { id: 'heron', name: 'Heron Pines', sub: 'Heathland', col: ['#9C5BA8', '#5E7A3A'] }];
const RAR = { common: '#B9BEC6', rare: '#5FA8FF', epic: '#B57CFF', legendary: '#F4C04A' };
const holesOf = c => A.holeIds().filter(h => h.course === c);
const owned = id => id === 'starter' || ls.getItem('ss.unlockAll') === '1' || (JSON.parse(ls.getItem('ss.owned') || '[]')).includes(id);
const ui = $('ui'), sc = $('scr');
let last = 'title', lastRound = null;

// ---------- screens ----------
function show(name, ...a) { last = name; sc.innerHTML = ''; ui.className = 'on s-' + name; SCR[name](...a); }
function hide() { ui.className = ''; sc.innerHTML = ''; }
const back = to => { const b = el('button', 'ghost bk', '&lsaquo;'); b.setAttribute('aria-label', 'Back'); b.onclick = () => show(to); return b; };
const SCR = {
  title() {
    const ch = document.body.dataset.challenge === 'on';
    sc.append(el('div', 'ttl', '<h1>Scout <em>Swing</em></h1>'));
    const b = el('div', 'stack');
    const play = el('button', '', ch ? 'Play challenge' : 'Play'); play.onclick = () => { if (ch) { hide(); $('bDaily').click(); } else show('modes'); };
    b.append(play);
    const row = el('div', 'row3');
    for (const [k, ic, lab] of [['bag', '⛳', 'Bag'], ['settings', '⚙', 'Settings'], ['how', '?', 'How']]) { const x = el('button', 'ghost ic', `<span>${ic}</span><small>${lab}</small>`); x.onclick = () => show(k); row.append(x); }
    b.append(row); sc.append(b);
  },
  modes() {
    sc.append(back('title'), el('h2', '', 'Play'));
    const b = el('div', 'stack');
    for (const [k, t, s] of [['daily', 'Daily', '3 holes · new each day'], ['free', 'Free play', 'Pick a course · 9 holes'], ['practice', 'Practice', 'Any hole · unlimited balls']]) {
      const x = el('button', k === 'daily' ? '' : 'ghost', `${t}<small>${s}</small>`); x.onclick = () => k === 'daily' ? (hide(), round('daily')) : show('courses', k); b.append(x); }
    sc.append(b);
  },
  courses(kind) {
    sc.append(back('modes'), el('h2', '', kind === 'practice' ? 'Practice' : 'Free play'));
    const b = el('div', 'cards');
    for (const c of COURSES) { const hs = holesOf(c.id); const par = hs.reduce((a, h) => a + h.par, 0);
      const x = el('div', 'course', `<div class="sw" style="background:linear-gradient(135deg,${c.col[0]},${c.col[1]})"></div><div><b>${c.name}</b><small>${c.sub} · par ${par}</small></div>`);
      if (kind === 'practice') { const hr = el('div', 'holes'); hs.forEach((h, i) => { const y = el('button', 'ghost hb', `${i + 1}<small>P${h.par}</small>`); y.title = h.name; y.onclick = () => { hide(); round('practice', [h.id]); }; hr.append(y); }); x.append(hr); }
      else x.onclick = () => { hide(); round('course', hs.map(h => h.id)); };
      b.append(x); }
    sc.append(b);
  },
  bag() {
    sc.append(back('title'), el('h2', '', 'Bag'));
    const cur = G.set, b = el('div', 'cards');
    for (const [id, S] of Object.entries(SIM.SETS)) { const m = SIM.modsFor(id), own = owned(id), col = RAR[S.rarity] || '#ccc';
      const st = [['Forgive', (m.forg + .15) / .5], ['Shape', m.work / .3], ['Spin', (m.spin + .06) / .12], ['Distance', m.dist / .03]];
      const x = el('div', 'set' + (own ? '' : ' lock') + (id === cur ? ' eq' : ''), `<div class="mdl">${model(S.look)}</div><div class="si"><b>${S.name}</b><small style="color:${col}">${S.rarity}</small>
        ${st.map(([k, v]) => `<div class="st"><span>${k}</span><i><u style="width:${Math.round(Math.max(.04, Math.min(1, v)) * 100)}%;background:${col}"></u></i></div>`).join('')}</div>
        <div class="eqb">${id === cur ? '✓' : own ? 'Use' : '🔒'}</div>`);
      x.style.borderColor = id === cur ? col : '';
      if (own) x.onclick = () => { G.set = SIM.setOf(id); ls.setItem('ss.set', G.set); const q = new URLSearchParams(location.search); if (G.set === 'starter') q.delete('set'); else q.set('set', G.set); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); show('bag'); };
      else x.title = 'Win weeklies to earn';
      b.append(x); }
    sc.append(b, el('p', 'note', 'Rare sets are earned. Starter is free.'));
  },
  settings() {
    sc.append(back(G.R ? 'pause' : 'title'), el('h2', '', 'Settings'));
    const s = AU.settings(), b = el('div', 'stack set-list');
    const tg = (lab, on, fn) => { const x = el('button', 'ghost tg' + (on ? ' on' : ''), `${lab}<i></i>`); x.onclick = () => { fn(!x.classList.contains('on')); x.classList.toggle('on'); }; b.append(x); };
    tg('Sound', s.sound !== false, v => AU.set({ sound: v }));
    tg('Music', s.music !== false, v => { AU.set({ music: v }); AU.music(v && !!G.R); });
    tg('Low FX', ls.getItem('ss.lowfx') === '1', v => { ls.setItem('ss.lowfx', v ? '1' : '0'); const q = new URLSearchParams(location.search); v ? q.set('lowfx', '1') : q.delete('lowfx'); note.textContent = 'Low FX applies on reload'; note.dataset.url = location.pathname + (q.toString() ? '?' + q : ''); rl.style.display = G.R ? 'none' : ''; });
    tg('Left-handed', ls.getItem('ss.lefty') === '1', v => { ls.setItem('ss.lefty', v ? '1' : '0'); document.documentElement.classList.toggle('lefty', v); });
    const u = el('button', 'ghost tg seg', `Units<span><em data-u="m">m</em><em data-u="yd">yd</em></span>`), pick = () => u.querySelectorAll('em').forEach(e => e.classList.toggle('on', e.dataset.u === (ls.getItem('ss.units') || 'm')));
    u.onclick = () => { ls.setItem('ss.units', ls.getItem('ss.units') === 'yd' ? 'm' : 'yd'); pick(); A.setUnits(); }; pick(); b.append(u);
    const tr = el('button', 'ghost', 'Replay tutorial'); tr.onclick = () => { ls.removeItem('ss.tut'); tr.textContent = 'Next round'; }; b.append(tr);
    const note = el('p', 'note', ''), rl = el('button', '', 'Reload'); rl.style.display = 'none'; rl.onclick = () => location.replace(note.dataset.url);
    sc.append(b, note, rl);
  },
  how() {
    sc.append(back('title'), el('h2', '', 'How to play'));
    sc.append(el('div', 'how', `<p><b>◎ Aim</b> Tap the course to set your landing spot.</p><p><b>↓↑ Swing</b> Drag down, then up through the ball. Smooth and straight is flush.</p>
      <p><b>↑ Wedge</b> Flick up. The ring shows how far.</p><p><b>↑ Putt</b> Push up for pace. Dots drift downhill.</p><p><b>‹ › Club</b> Bottom right. ▦ is the map.</p>`));
  },
  pause() {
    sc.append(el('h2', '', 'Paused'));
    const b = el('div', 'stack');
    const r = el('button', '', 'Resume'); r.onclick = resume;
    const rs = el('button', 'ghost', G.R && G.R.mode === 'practice' ? 'Re-tee' : 'Restart'); rs.onclick = () => { hide(); if (G.R.mode === 'practice') A.retee(); else { const L = lastRound || [G.R.mode, G.R.mode === 'course' ? G.R.holes : null]; round(L[0], L[1]); } };
    const st = el('button', 'ghost', 'Settings'); st.onclick = () => show('settings');
    const q = el('button', 'ghost', 'Quit'); q.onclick = () => { hide(); A.toMenu(); };
    if (G.fly || G.mode === 'card') rs.disabled = true;
    b.append(r, rs, st, q); sc.append(b);
    if (G.ranked) sc.append(el('p', 'note', 'Daily: only your first round counts.'));
  } };
function resume() { hide(); const s = AU.settings(); if (G.R) AU.music(s.music !== false); }
function round(md, holes) { lastRound = [md, holes]; A.startRound(md, null, holes); tut.start(md); }

// a small set "model": an iron head, a wood head and the shaft in the set's colours
function model(L) { const i = L.iron, w = L.wood;
  return `<svg viewBox="0 0 120 70"><defs><linearGradient id="g${i.body.slice(1)}" x1="0" x2="1"><stop offset="0" stop-color="${i.body}"/><stop offset=".6" stop-color="${i.face}"/><stop offset="1" stop-color="${i.body}"/></linearGradient></defs>
    <path d="M38 4 L44 4 L42 40" stroke="${L.shaft.color}" stroke-width="3" fill="none"/><path d="M20 40 Q22 36 44 38 L50 40 Q52 54 46 60 L14 62 Q8 60 10 52 Z" fill="url(#g${i.body.slice(1)})" stroke="rgba(0,0,0,.3)"/>
    <path d="M16 56 L44 54" stroke="${i.accent}" stroke-width="2"/>
    <path d="M86 4 L90 4 L92 30" stroke="${L.shaft.color}" stroke-width="3" fill="none"/><ellipse cx="96" cy="46" rx="22" ry="15" fill="${w.crown}"/><path d="M74 48 Q96 66 118 48 Q110 60 96 61 Q80 60 74 48" fill="${w.sole}"/><circle cx="104" cy="40" r="2.5" fill="${w.accent}"/></svg>`; }

// ---------- HUD extras: pause, practice re-tee, set badge ----------
{ const p = el('button', 'ghost', '❚❚'); p.id = 'bPause'; p.setAttribute('aria-label', 'Pause'); p.onclick = () => show('pause'); p.addEventListener('pointerdown', e => e.stopPropagation()); $('hud').append(p);
  const r = el('button', 'ghost', '↺'); r.id = 'bRetee'; r.setAttribute('aria-label', 'Re-tee'); r.onclick = () => A.retee(); r.addEventListener('pointerdown', e => e.stopPropagation()); document.body.append(r);
  const bd = el('i', '', ''); bd.id = 'cSet'; $('club').querySelector('.c').prepend(bd); }
function hudTick() { const S = SIM.SETS[G.set] || SIM.SETS.starter, bd = $('cSet'); if (bd.dataset.k !== G.set) { bd.dataset.k = G.set; bd.textContent = S.name; bd.style.color = RAR[S.rarity]; }
  document.body.classList.toggle('practice', !!(G.R && G.R.mode === 'practice')); requestAnimationFrame(hudTick); }
hudTick();

// ---------- background / foreground ----------
document.addEventListener('visibilitychange', () => { if (document.hidden) { AU.music(false); if (G.R && !ui.classList.contains('on')) show('pause'); } });
addEventListener('pagehide', () => AU.music(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && G.R) ui.classList.contains('on') && last === 'pause' ? resume() : show('pause'); });

// ---------- onboarding: three interactive steps, skippable, remembered ----------
const tut = (() => { const box = $('tut'); let step = -1, base = 0, md = '';
  const STEPS = [['1/3', '◎ Tap where you want to land'], ['2/3', '↓↑ Drag down, then up to swing'], ['3/3', '↑ Push up to putt. Dots run downhill']];
  function draw() { if (step < 0) { box.className = ''; return; } const [n, t] = STEPS[step]; box.innerHTML = `<b>${n}</b><span>${t}</span><button class="ghost" id="tutX">Skip</button>`; box.className = 'on';
    $('tutX').onclick = e => { e.stopPropagation(); done(); }; $('tutX').addEventListener('pointerdown', e => e.stopPropagation()); }
  function done() { step = -1; ls.setItem('ss.tut', '1'); ls.setItem('g3.guided', '1'); draw(); }
  function tick() { if (step >= 0 && G.R) {
      const addr = G.mode === 'aim' || G.mode === 'putt';
      box.classList.toggle('hid', !addr || G.busy || (step === 2 && G.mode !== 'putt'));
      if (step === 0 && G.mode === 'putt') { step = 2; base = G.log.length; draw(); }
      else if (step === 0 && G.tgtSet) { step = 1; base = G.log.length; draw(); }
      else if (step === 1 && G.log.length > base) { step = 2; base = 1e9; draw(); box.classList.add('hid'); }
      else if (step === 2 && G.mode === 'putt' && base === 1e9) base = G.log.length;
      else if (step === 2 && G.log.length > base) done(); }
    else if (step >= 0 && !G.R) { step = -1; draw(); }
    requestAnimationFrame(tick); }
  tick();
  return { start(m) { md = m; if (ls.getItem('ss.tut') || m === 'practice' && 0) return; step = 0; draw(); } }; })();

// ---------- end of round: summary, scorecard, native share (text or a score image) ----------
const fmt = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d);
function scoreImage(o) { const c = document.createElement('canvas'), W = 1080, H = 1350; c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#24331f'); g.addColorStop(1, '#0A0805'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#F2EBE8'; x.textAlign = 'center'; x.font = '400 110px "Instrument Serif", Serif, serif'; x.fillText('Scout Swing', W / 2, 190);
  x.fillStyle = '#FF5408'; x.font = '800 44px Barlow, sans-serif'; x.fillText(o.title.toUpperCase(), W / 2, 270);
  x.fillStyle = '#F2EBE8'; x.font = '800 260px Barlow, sans-serif'; x.fillText(fmt(o.rec.toPar), W / 2, 560); x.font = '600 48px Inter, sans-serif'; x.fillStyle = '#cfc6bf'; x.fillText(`${o.rec.total} strokes · par ${o.par}`, W / 2, 640);
  const n = o.holes.length, cw = Math.min(110, 960 / n), x0 = W / 2 - cw * n / 2;
  o.holes.forEach((h, k) => { const s = o.rec.strokes[k], d = s - h.par, cx = x0 + cw * k + cw / 2; x.fillStyle = d < 0 ? '#FF5408' : d === 0 ? '#3d5a34' : '#2a2622'; x.beginPath(); x.arc(cx, 820, cw * .4, 0, 7); x.fill();
    x.fillStyle = '#F2EBE8'; x.font = `800 ${cw * .42}px Barlow, sans-serif`; x.fillText(s, cx, 820 + cw * .15); x.fillStyle = '#8d857e'; x.font = `600 ${cw * .22}px Inter, sans-serif`; x.fillText(k + 1, cx, 820 + cw * .75); });
  if (o.rec.precision) { x.fillStyle = '#cfc6bf'; x.font = '600 40px Inter, sans-serif'; x.fillText(`Landing ${window.SSfD(o.rec.precision.avg)} avg`, W / 2, 1020); }
  x.fillStyle = '#FF5408'; x.font = '800 40px Barlow, sans-serif'; x.fillText('MM STUDIOS', W / 2, 1260);
  return new Promise(r => c.toBlob(r, 'image/png')); }
window.SSUI = {
  menu() { show('title'); },
  end(o) { const R = o.R, title = R.mode === 'daily' ? `Daily ${R.key}` : R.mode === 'course' ? (COURSES.find(c => c.id === o.holes[0].spec?.course)?.name || 'Free play') : R.mode === 'weekend' ? 'Weekend 9' : 'Round',
      par = o.holes.reduce((a, h) => a + h.par, 0), rec = o.rec, card = $('card'), best = rec.strokes.reduce((a, s, k) => Math.min(a, s - o.holes[k].par), 9);
    const share = o.share.replace(/^Scout Swing · [^\n]*/, `Scout Swing · ${title}`);
    card.innerHTML = `<div class="bc" style="color:var(--o)">${title}</div><h2 class="big">${fmt(rec.toPar)}</h2><p class="sub">${rec.total} strokes · par ${par}${rec.precision ? ` · ◎ ${window.SSfD(rec.precision.avg)}` : ''}</p>
      <div class="sc-grid" style="grid-template-columns:auto repeat(${o.holes.length},1fr)"><span>#</span>${o.holes.map((h, k) => `<span>${k + 1}</span>`).join('')}<span>Par</span>${o.holes.map(h => `<span>${h.par}</span>`).join('')}
      <span>You</span>${rec.strokes.map((s, k) => { const d = s - o.holes[k].par; return `<span class="${d < 0 ? 'bi' : d > 0 ? 'bo' : 'pa'}">${s}</span>`; }).join('')}
      ${o.ghost ? `<span>👻</span>${o.ghost.rec.strokes.map(s => `<span class="gh">${s}</span>`).join('')}` : ''}</div>
      <div class="row"><button id="eShare">Share</button><button id="eAgain" class="ghost" aria-label="Play again">↺</button><button id="eMenu" class="ghost" aria-label="Menu">⌂</button></div><p id="shareMsg" class="note"></p>`;
    card.classList.add('on');
    $('eShare').onclick = async () => { const msg = $('shareMsg');
      try { const blob = await scoreImage({ rec, title, par, holes: o.holes }), f = new File([blob], 'scout-swing.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: share });
        else if (navigator.share) await navigator.share({ text: share });
        else { await navigator.clipboard.writeText(share); msg.textContent = 'Copied'; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'scout-swing.png'; a.click(); } }
      catch (e) { if (e && e.name !== 'AbortError') msg.textContent = 'Share unavailable'; } };
    $('eAgain').onclick = () => { card.classList.remove('on'); delete document.body.dataset.card; round(lastRound ? lastRound[0] : R.mode, lastRound ? lastRound[1] : null); };
    if (R.mode === 'daily' && lastRound && lastRound[0] === 'daily') $('eAgain').title = 'Practice round (not ranked)';
    $('eMenu').onclick = () => A.toMenu(); } };
show('title');
if (new URLSearchParams(location.search).get('auto')) hide();
