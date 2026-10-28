// Scout Golf: the page. Pick a strike point on the ball, swipe to aim and set power; Scout hits it. The physics are golf/flight.js (MMFlight), the rules golf/rules.js,
// the daily and the record core/games.js (golf). This file only wires input, the HUD, the menus and the 3D view (render3d.js).
(function () {
  'use strict';
  const C = window.GOLF_CFG, L = window.MMFlight, IN = window.GolfInput, HOLES = window.GolfHoles, RU = window.GolfRules, MM = window.MMStudios, MMG = window.MMStudiosGames, UI = window.MMStudiosUI;
  const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const DOT = ' \u00b7 ', FAST = qs.has('fast') ? 8 : 1, CLIENT = C.client;
  const conn = MM.connect({ base: C.api }), mstore = MM.serverStore({ game: 'golf', conn });
  UI.acceptLinks(conn, { onChange: () => {} });
  const G = { mode: null, R: null, hi: 0, ball: null, pad: null, guide: 0, assist: localStorage.getItem('golf_assist') || 'hints', strokes: 0, inputs: [], log: [], t0: 0, busy: false, loft: false, draw: null, ranked: false, chal: null, res: [], view: null, ready: false, done: false };
  window.__golf = G;
  const say = t => { $('sr').textContent = t; };
  const tip = t => { $('tip').textContent = t; };
  const fmtPar = n => n === 0 ? 'E' : n > 0 ? '+' + n : String(n);
  const scoreName = (s, par, picked) => picked ? 'Picked up' : s === 1 ? 'Hole in one' : ({ '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', '0': 'Par', '1': 'Bogey', '2': 'Double bogey', '3': 'Triple bogey' })[s - par] || `${s - par} over`;
  const hole = () => G.R.holeList[G.hi];
  const today = () => MMG.today('golf').key;
  const wait = ms => new Promise(r => setTimeout(r, ms / FAST));

  // ---- the 3D view: render3d.js is a module, so it may come after this script ----
  function withView(f) { if (window.GolfRender) f(); else addEventListener('golf-render-ready', f, { once: true }); }
  function makeView(sky) { if (G.view && G.viewSky === JSON.stringify(sky)) return G.view;
    if (G.view) { G.view.renderer.setAnimationLoop(null); G.view.renderer.domElement.remove(); G.view.renderer.dispose(); }
    G.viewSky = JSON.stringify(sky); G.view = window.GolfRender.create($('stage'), { sky, still: qs.has('still') }); return G.view; }

  // ---- menus ----
  const SCREENS = ['s-title', 's-practice', 's-board', 's-you', 'result'];
  let tabs = null;
  const AU = window.GolfAudio || { play() {}, music() {}, duck() {}, sky() {}, settings: () => ({}), set() {} }; AU.music(true);
  function showScreen(id) { AU.duck(false); AU.sky(null); $('menu').classList.remove('hide'); $('hud').classList.remove('on'); $('card').classList.remove('on');
    SCREENS.forEach(s => $(s).classList.toggle('on', s === id)); const tab = { 's-title': 'title', 's-practice': 'practice', 's-board': 'board', 's-you': 'you' }[id];
    if (tabs) { tabs.show(!!tab); if (tab) tabs.set(tab); } $('menu').classList.toggle('tabbed', !!tab);
    if (id === 's-title') refreshTitle(); if (id === 's-board') fillBoard(); if (id === 's-practice') fillPractice(); if (id === 's-you') fillYou();
    document.body.dataset.screen = id; }
  function hideMenu() { $('menu').classList.add('hide'); $('hud').classList.add('on'); if (tabs) tabs.show(false); document.body.dataset.screen = 'play'; }
  function refreshTitle() {
    UI.title($('titleMount'), { game: 'golf', store: mstore, conn, logo: { src: '../core/brand/scout-silhouette-cream.svg', alt: 'Scout Golf' }, cta: 'Play',
      facts: T => [{ icon: 'flag', text: `${T.holes.length} holes, par ${T.par}` }, { icon: 'ball', text: MMG.get('golf').context(T).split(DOT)[0] }],
      onPlay: () => localStorage.getItem('golf_guided') ? startDaily() : startGuide(), onReplay: startDaily, onBoard: () => showScreen('s-board') });
  }
  function fillBoard() { const m = $('boardPage'); const h = m.querySelector('header'); if (h) h.remove(); m.prepend(UI.appbar({ title: 'Boards' })); UI.board($('boardMount'), { conn, game: 'golf' }); }
  function fillPractice() {
    const m = $('practiceMount'), best = JSON.parse(localStorage.getItem('golf_best') || '{}');
    m.innerHTML = ''; m.append(UI.appbar({ title: 'Practice' }));
    m.insertAdjacentHTML('beforeend', `<p class="mms-kicker" style="color:var(--mms-ink-2)">Any hole, as many times as you like. Today's sky and wind.</p><div class="g-holes">${HOLES.list.map((h, i) =>
      `<button class="g-hole" data-hole="${h.id}"><span><b>${i + 1}. ${esc(h.name)}</b><small>Par ${h.par}${DOT}${Math.round(Math.hypot(h.cup[0] - h.tee[0], h.cup[1] - h.tee[1]))} m${best[h.id] ? DOT + 'best ' + best[h.id] : ''}</small></span><i>Play</i></button>`).join('')}</div>
      <p class="mms-kicker" style="color:var(--mms-ink-3)"><a href="editor.html" style="color:inherit">Hole editor</a></p>`);
    m.querySelectorAll('[data-hole]').forEach(b => b.onclick = () => startPractice(b.dataset.hole));
  }
  function fillYou() { const m = $('youMount'); m.innerHTML = ''; m.append(UI.appbar({ title: 'How to play' }));
    m.insertAdjacentHTML('beforeend', `<div class="mms-rows">${[
      ['Swipe to hit', 'Swipe from the ball the way you want it to go. A longer swipe hits harder. Let go to hit.'],
      ['Strike point', 'Before the shot, tap a spot on the ball at the bottom left. Under: a high lob that stops. Over: a low punch that runs and stays under the wind. Left or right side: the ball bends that way. The centre: a stock shot.'],
      ['Tempo', 'A smooth swipe is pure. A very fast flick is rushed and the aim slips.'],
      ['Read the wind', 'The guide shows the flight in still air. The flag and the arrow show the wind. A lob drifts most, a punch least.'],
      ['Putt', 'On the green, pull back from the ball and let go. The arrows on the green show the slope. A slow putt near the cup drops.'],
      ['Score', 'Fewest strokes wins. Equal strokes: fewer putts wins. Water costs one stroke. One daily round a day counts.'],
    ].map(([t, s]) => `<div class="mms-r"><span class="mms-r__t">${esc(t)}<small>${esc(s)}</small></span></div>`).join('')}</div>
    <p class="mms-kicker" style="color:var(--mms-ink-2);margin-top:14px">Guide in practice</p><div class="g-seg" id="assistSeg">${[['coach', 'Coach'], ['hints', 'Hints'], ['off', 'Off']].map(([k, t]) => `<button class="mms-qb" data-as="${k}" aria-pressed="${G.assist === k}">${t}</button>`).join('')}</div>
    <p class="mms-kicker" style="color:var(--mms-ink-3)">Coach shows the flight and the roll. Hints shows the flight to where it lands. Off shows the start only. The daily round uses Hints for every golfer.</p>
    <p class="mms-kicker" style="color:var(--mms-ink-2);margin-top:14px">Sound</p><div class="g-seg">${[['sound', 'Sound effects'], ['music', 'Music']].map(([k, t]) => `<button class="mms-qb" data-au="${k}" aria-pressed="${AU.settings()[k] !== false}">${t}</button>`).join('')}</div>
    <button class="mms-qb" data-guide style="width:100%;margin-top:8px">Play the first-hole guide again</button>`);
    m.querySelectorAll('[data-as]').forEach(b => b.onclick = () => { G.assist = b.dataset.as; localStorage.setItem('golf_assist', G.assist); fillYou(); });
    m.querySelectorAll('[data-au]').forEach(b => b.onclick = () => { const k = b.dataset.au; AU.set({ [k]: AU.settings()[k] === false }); fillYou(); });
    m.querySelector('[data-guide]').onclick = () => { localStorage.removeItem('golf_guided'); startGuide(); }; }
  function buildTabs() { tabs = UI.tabbar({ items: [{ id: 'title', label: 'Today', icon: 'today' }, { id: 'practice', label: 'Practice', icon: 'practice' }, { id: 'board', label: 'Boards', icon: 'boards' }, { id: 'you', label: 'You', icon: 'you' }],
    current: 'title', onPick: id => showScreen({ title: 's-title', practice: 's-practice', board: 's-board', you: 's-you' }[id]) }); document.body.append(tabs.el); }

  // ---- a round ----
  async function startDaily() {
    const T = MMG.today('golf'); let ranked = false; try { ranked = !!(await mstore.start(T.key)).ranked; } catch (e) { ranked = false; }
    begin('daily', RU.round(T.key), { ranked });
  }
  function startPractice(id, key) { begin('practice', RU.practice(id, key || today()), {}); }
  // the guided first hole (the Sixes guided first match): Tee Time with Coach, three short steps, then the daily
  function startGuide() { begin('guide', RU.practice(HOLES.list[0].id, today()), {}); }
  const level = () => G.mode === 'guide' ? 'coach' : G.mode === 'daily' ? 'hints' : G.assist;
  const GUIDE = ['Swipe up from the ball toward the flag. A longer swipe hits harder. The dotted line shows where it goes.',
    'Now tap the ball at the bottom left. Tap under it for a high lob that stops, over it for a low punch. The guide shows the new flight.',
    'On the green: pull back from the ball and let go. The arrows on the green show the slope.'];
  function guideStep(n) { if (G.mode !== 'guide') return; G.guide = Math.max(G.guide, n); coach(GUIDE[G.guide] || ''); }
  function coach(t) { const el = $('coach'); el.textContent = t; el.classList.toggle('on', !!t); }
  function startChallenge(c) { G.chal = c; begin('challenge', c.R, {}); }
  function begin(mode, R, o) {
    Object.assign(G, { mode, R, hi: 0, log: [], res: [], ranked: !!o.ranked, t0: performance.now(), done: false });
    if (mode !== 'challenge') G.chal = null;
    G.guide = 0; coach(''); AU.duck(true); AU.sky(R.sky); hideMenu(); withView(() => { makeView(R.sky); startHole(0); });
  }
  function startHole(i) {
    const h = G.R.holeList[i], V = G.view; Object.assign(G, { hi: i, ball: h.tee.slice(), strokes: 0, inputs: [], busy: false, holeT0: performance.now() });
    V.setHole(h); V.setBall(h.tee[0], h.tee[1]); V.path(null); V.trace(null); V.mark(null); V.ring(true); V.ghostBall(null);
    V.ghostLines(G.chal ? ghostFor(G.chal) : null);
    $('ghostTag').classList.toggle('on', !!G.chal); if (G.chal) $('ghostTag').textContent = `${G.chal.name}: ${G.chal.strokes} (par ${h.par}). Blue is their ball.`;
    address(); tip(h.tip || 'Swipe from the ball.'); say(`Hole ${i + 1}, ${h.name}, par ${h.par}`); document.body.dataset.hole = String(i + 1);
    if (G.mode === 'guide') guideStep(0);
  }
  // ready for the next stroke: Scout faces the cup, the camera frames the ball and the next target, the pad springs back to the centre
  function address() { const h = hole(), V = G.view, b = G.ball, d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), k = Math.min(1, 56 / Math.max(d, 1));
    V.setFocus(b, [b[0] + (h.cup[0] - b[0]) * k, b[1] + (h.cup[1] - b[1]) * k]); V.aim(h.cup[0] - b[0], h.cup[1] - b[1]); V.play('address'); V.path(null); V.mark(null); V.ring(true);
    const putt = L.isPutt(L.course(h), b); G.pad.reset(); G.pad.show(!putt); document.body.dataset.lie = putt ? 'green' : L.surfaceAt(L.course(h), b); hud(); }
  function ghostFor(c) { // the friend's ball flights, as played, from their own run
    const h = c.R.holeList[0]; let ball = h.tee.slice(); const out = [];
    c.inputs.forEach((s, k) => { const r = L.runStroke(h, ball, s, { seed: RU.strokeSeed(c.R, 0, k), wind: c.R.wind }); out.push({ pts3: r.trace }); ball = r.end; });
    return out.slice(0, 6); }
  function hud() { const h = hole(), n = G.R.holeList.length, tot = G.res.reduce((a, r) => a + r.strokes - r.par, 0);
    $('hNo').textContent = n > 1 ? `${G.hi + 1}` : (HOLES.list.indexOf(h) + 1); $('hName').textContent = h.name;
    $('hSub').textContent = G.mode === 'daily' ? `Hole ${G.hi + 1} of ${n}${G.ranked ? '' : DOT + 'practice'}` : G.mode === 'challenge' ? 'Challenge' : G.mode === 'guide' ? 'First hole guide' : 'Practice';
    $('hPar').textContent = h.par; $('hStroke').textContent = G.strokes + 1; $('hTot').textContent = fmtPar(tot);
    const s = G.R.sky; $('hMph').textContent = s.mph; $('hWindArrow').style.transform = `rotate(${s.dir}deg)`; $('hWind').setAttribute('aria-label', `Wind ${s.mph} mph`);
    const d = Math.hypot(h.cup[0] - G.ball[0], h.cup[1] - G.ball[1]), lie = L.surfaceAt(L.course(h), G.ball);
    $('hDist').textContent = `${d < 10 ? d.toFixed(1) : Math.round(d)} m to the pin${DOT}${{ green: 'on the green', fairway: 'fairway', rough: 'rough', sand: 'sand' }[lie] || lie}${DOT}Guide: ${level()[0].toUpperCase() + level().slice(1)}`; }

  // ---- input: the strike pad (left thumb) and the swipe (right thumb), as in Scout Sixes ----
  const stage = $('stage'), fullPx = () => Math.max(120, Math.min(innerWidth, innerHeight) * 0.38);
  G.pad = IN.strikePad($('pad'), { onChange: v => { if (G.mode === 'guide' && G.strokes >= 1 && G.guide < 2 && (v.sx || v.sy)) coach('Good. That is the ' + v.name.toLowerCase() + '. Now swipe.'); if (G.live) showGuide(G.live); } });
  const canSwipe = () => !G.busy && G.R && !G.done && $('menu').classList.contains('hide') && G.view && !$('card').classList.contains('on');
  const inputFor = v => { const st = G.pad.get(); return RU.pack(IN.aimFrom(G.view, G.ball, v), v.power, st.sx, st.sy, v.ms); };
  function showGuide(v) { const h = hole(), inp = inputFor(v), pv = L.preview(h, G.ball, inp, level()); G.view.path(pv.trace, { w: .22 }); G.view.mark(level() === 'off' ? null : pv.putt ? pv.end : pv.land);
    G.view.aim(pv.trace[Math.min(4, pv.trace.length - 1)][0] - G.ball[0] || 1e-3, pv.trace[Math.min(4, pv.trace.length - 1)][1] - G.ball[1]);
    tip(pv.putt ? `Putt${DOT}${Math.round(inp.p / 10)}% power` : `${pv.shot}${DOT}${Math.round(inp.p / 10)}%${level() === 'off' ? '' : `${DOT}carry ${Math.round(pv.carry)} m`}`); }
  IN.swipe(stage, { fullPx, enabled: canSwipe, pullBack: () => G.view && L.isPutt(L.course(hole()), G.ball),
    onMove: v => { if (!canSwipe()) return; G.live = v; G.view.ring(false); if (v.len > 8) showGuide(v); },
    onShot: v => { G.live = null; if (canSwipe()) commit(inputFor(v)); },
    onCancel: () => { G.live = null; if (G.view && G.R) { G.view.path(null); G.view.mark(null); G.view.ring(true); } } });
  $('bMenu').onclick = () => pauseMenu();

  // one stroke: log, simulate, show
  async function commit(input) {
    const h = hole(); if (input.p < 10) { tip('Swipe longer to hit.'); return null; }
    G.busy = true; G.pad.lock(true); const k = G.inputs.length;
    const r = L.runStroke(h, G.ball, input, { seed: RU.strokeSeed(G.R, G.hi, k), wind: G.R.wind });
    G.inputs.push(input); G.log.push(Object.assign({ tick: Math.round((performance.now() - G.t0) * 0.24), hole: G.hi + 1, type: 'stroke' }, input));
    await show(r, h); G.strokes++; G.pad.lock(false);
    if (r.water) { G.strokes += L.TUNE.penalty; G.view.burst(r.wetAt[0], r.wetAt[1], '#9fd3e8'); feedback('WATER', 'One stroke penalty. Play again from here.'); say('Water, one stroke penalty'); G.view.play('water'); G.view.setBall(G.ball[0], G.ball[1]); await wait(900); }
    else G.ball = r.end.slice();
    if (r.holed || G.strokes >= RU.cap(h)) { await endHole(r.holed, r.holed ? '' : 'Stroke limit. You pick up.'); return r; }
    const lie = r.surface; tip(lie === 'sand' ? 'In the sand. Strike under the ball to get it up and out.' : lie === 'green' ? 'On the green. Pull back to putt.' : lie === 'rough' ? 'In the rough. It runs less from here.' : r.tree ? 'A tree stopped it. Lob over, or bend it round.' : r.lipped ? 'It lipped out. A little softer.' : 'Swipe for the next shot.');
    address(); G.busy = false;
    if (G.mode === 'guide') guideStep(lie === 'green' ? 2 : 1);
    if (G.mode === 'daily' && G.ranked) mstore.progress(RU.recordFrom(G.R, G.log));
    return r;
  }
  // big instant feedback (Sixes: PERFECT / EARLY by N ms): the shot, the tempo and the numbers
  function feedback(big, small) { const el = $('fb'); el.innerHTML = `<b>${esc(big)}</b><span>${esc(small || '')}</span>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(G.fbT); G.fbT = setTimeout(() => el.classList.remove('on'), 1800 / FAST); }
  async function show(r, h) {
    const V = G.view; V.path(null); V.mark(null); V.ring(false); V.swing(r.putt ? 'putt' : 'swing'); const pw = (G.inputs[G.inputs.length - 1] || {}).p / 1000; if (!r.putt) setTimeout(() => AU.play('whoosh', pw), Math.max(0, (C.swingLead - .3) * 1000 / FAST)); await wait((r.putt ? C.puttLead : C.swingLead) * 1000); AU.play(r.putt ? 'putt' : 'strike', pw);
    feedback(r.rushed ? `RUSHED ${Math.abs(r.slipDeg)} DEG ${r.slipDeg < 0 ? 'LEFT' : 'RIGHT'}` : r.putt ? 'PUTT' : 'PURE', r.putt ? `${r.total.toFixed(1)} m` : `${r.shot}${DOT}carry ${Math.round(r.carry)} m${DOT}total ${Math.round(r.total)} m`);
    const tr = r.trace, done = [], step = Math.max(1, Math.round(C.playSpeed * FAST)); let li = 0;
    const bb = [Math.min(G.ball[0], r.end[0]), Math.min(G.ball[1], r.end[1])]; V.setFocus(G.ball, r.water ? r.wetAt : r.end);
    for (let i = 0; i < tr.length; i += step) { const p = tr[i]; V.setBall(p[0], p[1], Math.max(0, p[2])); done.push(p); if (i % 3 === 0) V.trace(done);
      const L0 = r.landings[li]; if (L0 && Math.hypot(p[0] - L0[0], p[1] - L0[1]) < 0.6 && p[2] < 0.2) { if (L0[2] === 'sand') V.burst(p[0], p[1], '#e8d6a2'); if (L0[2] !== 'water') AU.play('land', L0[2]); li++; }
      await new Promise(res => requestAnimationFrame(res)); }
    const e = r.water ? r.wetAt : r.end; V.setBall(e[0], e[1]); V.trace(done.concat([[e[0], e[1], 0]]));
    if (r.water) AU.play('splash'); else if (r.tree) AU.play('tree');
    if (r.holed) { AU.play('cup'); V.setBall(h.cup[0], h.cup[1], -.2); V.burst(h.cup[0], h.cup[1], '#FF5408'); V.play('holed'); V.pip('celebrate'); feedback('IN THE HOLE', ''); }
  }
  async function endHole(holed, why) {
    const h = hole(), rr = RU.playHole(G.R, G.hi, G.inputs), res = { id: h.id, strokes: rr.strokes, par: h.par, putts: rr.putts, picked: !!rr.picked };
    if (rr.strokes !== G.strokes) console.warn('golf: live and replay differ', rr.strokes, G.strokes);
    G.res.push(res); G.busy = true; G.view.ring(false); hud();
    const name = scoreName(res.strokes, res.par, res.picked), last = G.hi === G.R.holeList.length - 1;
    if (G.mode === 'daily' && G.ranked) mstore.progress(RU.recordFrom(G.R, G.log));
    if (G.mode === 'guide') { localStorage.setItem('golf_guided', '1'); coach(''); }
    if (G.mode === 'practice') { const b = JSON.parse(localStorage.getItem('golf_best') || '{}'); if (!res.picked && (!b[h.id] || res.strokes < b[h.id])) { b[h.id] = res.strokes; localStorage.setItem('golf_best', JSON.stringify(b)); } }
    say(`${name}. ${res.strokes} strokes.`); document.body.dataset.holeDone = String(G.hi + 1);
    await wait(holed ? 1100 : 500);
    const card = $('card'); let acts = '';
    if (G.mode === 'daily') acts = last ? `<button class="mms-cta" data-next>See the round</button>` : `<button class="mms-cta" data-next>Next hole</button>`;
    else if (G.mode === 'guide') acts = `<p>That is the guide done. The strike pad, the swipe and the putt are all there is.</p><button class="mms-cta" data-daily>Play today's round</button><button class="mms-qb" data-again>Play it again</button>`;
    else if (G.mode === 'practice') acts = `<button class="mms-cta" data-again>Play it again</button><button class="mms-qb" data-send>Send as a challenge</button><button class="mms-qb" data-list>All holes</button>`;
    else { const c = G.chal, d = res.strokes - c.strokes; acts = `<p>${d < 0 ? `You beat ${esc(c.name)}.` : d === 0 ? `Level with ${esc(c.name)}.` : `${esc(c.name)} wins this one.`}</p><button class="mms-cta" data-send>Send it back</button><button class="mms-qb" data-again>Try again</button><button class="mms-qb" data-home>Home</button>`; }
    card.innerHTML = `<p class="mms-kicker">${esc(h.name)}${DOT}par ${h.par}</p><h2>${esc(name)}</h2><p>${why ? esc(why) + ' ' : ''}${res.strokes} ${res.strokes === 1 ? 'stroke' : 'strokes'}${DOT}${res.putts} ${res.putts === 1 ? 'putt' : 'putts'}</p>${acts}`;
    card.classList.add('on'); document.body.dataset.card = 'on';
    const on = (sel, f) => { const b = card.querySelector(sel); if (b) b.onclick = () => { card.classList.remove('on'); document.body.dataset.card = ''; f(); }; };
    on('[data-next]', () => last ? finishRound() : startHole(G.hi + 1));
    on('[data-again]', () => G.mode === 'challenge' ? startChallenge(G.chal) : G.mode === 'guide' ? startGuide() : startPractice(h.id, G.R.key)); on('[data-daily]', () => startDaily());
    on('[data-list]', () => showScreen('s-practice')); on('[data-home]', () => { history.replaceState(null, '', location.pathname + location.search); G.chal = null; showScreen('s-title'); });
    on('[data-send]', () => sendChallenge(h, res));
    if (h.id === undefined || !HOLES.byId(h.id)) card.querySelectorAll('[data-send]').forEach(b => b.remove());
    const f = card.querySelector('.mms-cta'); if (f) f.focus({ preventScroll: true });
  }
  function challengeUrl(h, strokes, inputs) { return location.origin + location.pathname + RU.challengeHash({ hole: h.id, key: G.R.key, name: localStorage.getItem('golf_name') || 'A friend', strokes, inputs }); }
  async function sendChallenge(h, res) {
    const url = challengeUrl(h, res.strokes, G.inputs); G.lastChallenge = url;
    const text = `Scout Golf${DOT}${h.name}: ${res.strokes} (par ${h.par}). Can you beat my ball? My shots are in the link.`;
    try { if (navigator.share) await navigator.share({ title: 'Scout Golf', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); UI.toast && UI.toast('Link copied'); } } catch (e) {}
    $('card').classList.add('on');
  }
  function finishRound() {
    const rec = RU.recordFrom(G.R, G.log); G.done = true; G.rec = rec; document.body.dataset.done = '1';
    if (G.mode === 'daily' && G.ranked) mstore.save(rec, { inputs: G.log, clientVersion: CLIENT });
    showScreen('result'); const Gm = MMG.get('golf');
    UI.result($('resultMount'), { game: 'golf', rec, store: mstore, conn, practice: !G.ranked, url: C.shareUrl || undefined, head: Gm.headline(rec), metaRight: `Putts ${rec.puttsTotal}`,
      panel: p => p.append(scorecard(rec)), onBoard: () => showScreen('s-board'), onAgain: () => startDaily(), onHome: () => showScreen('s-title') });
    document.body.dataset.result = Gm.headline(rec);
  }
  function scorecard(rec) {
    const d = document.createElement('div'), cls = (s, p) => s < p ? 'g-u' : s > p ? 'g-o' : '';
    d.innerHTML = `<table class="g-sc"><thead><tr><th>Hole</th><th>Par</th><th>Score</th><th>Putts</th><th></th></tr></thead><tbody>${rec.holes.map((id, i) => `<tr><td>${esc(HOLES.byId(id).name)}</td><td>${rec.pars[i]}</td><td class="${cls(rec.strokes[i], rec.pars[i])}">${rec.strokes[i]}${rec.picked[i] ? ' (picked)' : ''}</td><td>${rec.putts[i]}</td><td><button class="mms-qb" data-ch="${i}">Challenge</button></td></tr>`).join('')}
      <tr><td><b>Total</b></td><td>${rec.par}</td><td class="${cls(rec.total, rec.par)}"><b>${rec.total}</b></td><td>${rec.puttsTotal}</td><td></td></tr></tbody></table><p class="mms-kicker" style="color:var(--mms-ink-3);margin-top:8px">${esc(rec.skyLabel)}${MMG.get('golf').shotsText(rec) ? DOT + esc(MMG.get('golf').shotsText(rec)) : ''}</p>`;
    d.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { const i = +b.dataset.ch, h = HOLES.byId(rec.holes[i]), ins = G.log.filter(e => e.hole === i + 1).map(e => RU.pack(e.a, e.p, e.sx, e.sy, e.ms));
      const url = location.origin + location.pathname + RU.challengeHash({ hole: h.id, key: rec.key, name: localStorage.getItem('golf_name') || 'A friend', strokes: rec.strokes[i], inputs: ins }); G.lastChallenge = url;
      const text = `Scout Golf${DOT}${h.name}: ${rec.strokes[i]} (par ${h.par}). Can you beat my ball? My shots are in the link.`;
      (navigator.share ? navigator.share({ title: 'Scout Golf', text, url }) : navigator.clipboard.writeText(text + ' ' + url)).catch(() => {}); });
    return d;
  }
  function pauseMenu() {
    if (!G.R || G.done) return; const ranked = G.mode === 'daily' && G.ranked;
    UI.sheet({ title: 'Paused', body: (b, close) => {
      b.innerHTML = `<button class="mms-cta" data-r>Resume</button><button class="mms-qb" data-how style="width:100%;margin-top:8px">How to play</button><button class="mms-qb" data-q style="width:100%;margin-top:8px">${ranked ? 'Leave the round (it counts as it stands)' : 'Leave'}</button>`;
      b.querySelector('[data-r]').onclick = () => close('resume'); b.querySelector('[data-how]').onclick = () => { close('nav'); showScreen('s-you'); G.R = null; };
      b.querySelector('[data-q]').onclick = () => { close('quit'); if (ranked) mstore.leave(G.R.key); G.R = null; showScreen('s-title'); };
    } });
  }

  // ---- test hooks: draw a line in course metres as if by a finger, or let the solver play ----
  G.api = {
    stroke: (a, p, sx, sy, ms) => G.busy ? Promise.resolve(null) : (G.pad.set(sx || 0, sy || 0), commit(RU.pack(a, p, G.pad.get().sx, G.pad.get().sy, ms || 420))),
    solve: () => { const S = window.GolfSolver, g = S.greedy(hole(), G.ball, { seed: RU.strokeSeed(G.R, G.hi, G.inputs.length), wind: G.R.wind }); return g ? G.api.stroke(g.input.a, g.input.p, g.input.sx, g.input.sy, g.input.ms) : Promise.resolve(null); },
    next: () => { const b = $('card').querySelector('[data-next]'); if (b) b.click(); },
    startDaily, startPractice, startGuide, showScreen, feedback,
  };
  if (qs.has('demo')) addEventListener('golf-demo', () => {});

  // ---- boot ----
  buildTabs();
  const ch = RU.readChallenge(location.hash);
  if (ch) { document.body.dataset.challenge = ch.verified ? 'verified' : 'unverified';
    const h = HOLES.byId(ch.hole); showScreen('s-title');
    UI.sheet({ title: 'A challenge', body: (b, close) => { b.innerHTML = `<p>${esc(ch.name)} played ${esc(h.name)} (par ${h.par}) in ${ch.strokes}${ch.verified ? '' : ' (their shots do not make that score)'}. Their ball flights show in blue. Can you beat it?</p><button class="mms-cta" data-go>Play the hole</button>`;
      b.querySelector('[data-go]').onclick = () => { close('go'); startChallenge(ch); }; } });
  } else if (qs.get('hole') === 'custom') { // from editor.html: one hole from this device, never ranked, no challenge link
    let h = null; try { h = JSON.parse(localStorage.getItem('golf_custom') || 'null'); } catch (e) { h = null; }
    if (h) { const R = RU.practice(HOLES.list[0].id, today()); begin('practice', Object.assign(R, { holes: ['custom'], holeList: [h], pars: [h.par], par: h.par }), {}); } else showScreen('s-title');
  } else if (qs.get('hole')) startPractice(qs.get('hole'), qs.get('day') || undefined);
  else if (qs.has('play')) startDaily();
  else showScreen('s-title');
  if (!G.R) withView(() => { if (G.R) return; const T = RU.round(today()), V = makeView(T.sky), h = T.holeList[0]; V.setHole(h); V.setBall(h.tee[0], h.tee[1]); V.ring(false); V.play('idle'); }); // today's first hole behind the title
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
