// Scout Smash greybox: renderer, input and match flow. The sim (sim.js) owns all rules and physics.
(function () {
  const C = window.SMASH_CFG, Ph = window.SmashPhysics, Sim = window.SmashSim, Sc = window.SmashScore;
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  const url = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const K = C.court, HZ = C.hz;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  const G = {
    sel: { opp: store('sm_opp') || C.defaultOpponent, surface: store('sm_surface') || C.defaultSurface, racquet: store('sm_racquet') || C.defaultRacquet,
      format: store('sm_format') || C.defaultFormat, guides: store('sm_guides') || '', drill: store('sm_drill') || '', strings: store('sm_strings') || C.defaultStrings, tension: store('sm_tension') || String(C.defaultTension) },
    match: null, S: null, pointNo: 0, acc: 0, last: 0, slow: false, debug: url.has('debug'), paused: true, cam: +(store('sm_cam') || 0),
    keys: { w: 0, a: 0, s: 0, d: 0, left: 0, right: 0 }, charge: null, drag: null, shift: false, trail: [], path: null, pathKey: null,
    queue: [], demo: url.has('demo'), botRand: Sim.rng(7), scored: false, nextAt: 0, stats: null, marks: [],
    ends: 0, orbit: 0, endsAnim: null, pendingEnds: false, lastFx: 0, rally: 0,
    audio: window.SmashAudio ? window.SmashAudio.create() : null,
    vis: { H: null, O: null, parts: [], marks: [], net: null, squash: null, shake: 0, mood: {} }
  };
  if (G.audio) G.audio.setEnabled(store('sm_sound') !== '0');
  const newVis = () => ({ ph: 0, ears: [{ a: 0, v: 0 }, { a: 0, v: 0 }], hopT: -1e9, pv: [0, 0], trail: [] });
  G.vis.H = newVis(); G.vis.O = newVis();
  // static crowd for the stands (presentation only, so Math.random is fine)
  const crowdDots = []; for (let i = 0; i < 520; i++) crowdDots.push({ side: i % 2 ? 1 : -1, y: -16 + Math.random() * 32, u: Math.random(), col: ['#c9b8a6', '#8f7f73', '#d9634a', '#e6d9c6', '#5a6f8f', '#b88b5a', '#f2ebe8', '#7a9a6a'][i % 8], ph: Math.random() * 6 });
  const endDots = []; for (let i = 0; i < 260; i++) endDots.push({ end: i % 2 ? 1 : -1, x: -15 + Math.random() * 30, u: Math.random(), col: ['#c9b8a6', '#d9634a', '#e6d9c6', '#5a6f8f', '#f2ebe8'][i % 5], ph: Math.random() * 6 });
  G.cur = { opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format, mode: 'match', daily: null };
  const oppName = () => (G.practice ? C.opponents.machine.name : C.opponents[G.cur.opp].name);
  // MM Studios core (core/CORE.md): the daily rules, device and server storage, boards and the shared screens.
  // On a static build with no API every rule runs on the device, and the boards say they are not in the build yet.
  const MM = window.MMStudios, MMG = window.MMStudiosGames, UI = window.MMStudiosUI, today = () => MM.dateKey(), CLIENT = 'smash-0.3';
  const conn = MM.connect({ base: C.api }), mstore = MM.serverStore({ game: 'smash', conn });
  conn.social.acceptLinks().catch(() => {}); // a friend or club link opened this page
  const ranked = () => G.cur.mode === 'daily' && !!G.cur.daily && !G.cur.daily.practice; // no slow motion, demo bots or debug panel
  G.touch = false;
  G.r3 = store('sm_r3') !== '0' && !url.has('2d'); // 3D world when the renderer is ready; the 2D greybox otherwise
  const TP = window.SmashTouch.create(k => { Object.assign(G.keys, k); sendKeys(); }, dir => push({ type: 'dive', dir }));
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) { G.touch = true; TP.enabled = true; document.body.classList.add('touch'); } // a phone starts in touch mode

  // ---------- menu ----------
  function fill(sel, entries, cur) { sel.innerHTML = entries.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join(''); }
  function bar(label, v, max) { return `<span>${label}</span><span class="bar"><i style="width:${Math.round(Math.min(1, v / max) * 100)}%"></i></span>`; }
  function drillBest() { try { return JSON.parse(store('sm_drill_best') || '{}'); } catch (e) { return {}; } }
  const starsFor = n => C.drillStars.filter(t => n >= t).length;
  function menuNotes() {
    const d = $('drill').value, D = C.drills[d], best = drillBest()[d];
    $('drillNote').textContent = d === '' ? 'Play a match against the opponent above.' : d === 'free' ? 'The ball machine mixes every feed. No scoring.' : `${D.teach} ${C.drillBalls} balls.` + (best != null ? ` Best ${best}/${C.drillBalls} (${starsFor(best)} of 3 stars).` : '');
    const o = C.opponents[$('opp').value], s = C.surfaces[$('surface').value], R = C.racquets[$('racquet').value], kit = Sim.racquetKit(C, $('racquet').value, $('strings').value, +$('tension').value);
    $('oppNote').textContent = o.machine ? 'Practice: the machine feeds rally balls, short balls, wide balls, loopers and slice. No scoring.' : `${C.tiers[o.tier].label} · ${o.style} · ${o.hand < 0 ? 'left-handed' : 'right-handed'} · first serve ${Math.round(o.serve1 * 3.6)} km/h`;
    $('surfNote').textContent = `${s.city} · ${s.blurb}`;
    const St = C.strings[$('strings').value];
    if (window.SmashKit) { const cv = window.SmashKit.racquetHeroCanvas($('racquet').value, 200, 316, $('strings').value, R); $('racHero').replaceChildren(cv); } // the kit picture (3D renderer loaded)
    $('racNote').innerHTML = `${R.blurb} ${St.name}: ${St.blurb.toLowerCase()}<div class="specs">${R.head} sq in · ${R.mass} g strung · balance ${R.balance} mm · swingweight ${R.sw} · twistweight ${R.tw} · ${R.mains}x${R.crosses} · RA ${R.ra} · ${kit.tension} lb</div>
      <div class="bars">${bar('Sweet zone', kit.sweetR - 0.035, 0.025)}${bar('Power', kit.power - 0.85, 0.3)}${bar('Spin', kit.spin - 0.8, 0.6)}${bar('Control', kit.control - 0.8, 0.45)}${bar('Stability', kit.stability - 0.7, 0.6)}${bar('Swing speed', kit.vSwing - 20.5, 2.5)}</div>`;
  }
  function buildMenu() {
    const tiers = ['practice', 'beginner', 'intermediate', 'advanced', 'elite'];
    fill($('opp'), Object.entries(C.opponents).sort((a, b) => tiers.indexOf(a[1].tier) - tiers.indexOf(b[1].tier)).map(([k, o]) => [k, `${o.name} (${C.tiers[o.tier].label})`]), G.sel.opp);
    fill($('surface'), Object.entries(C.surfaces).map(([k, s]) => [k, `${s.label}, ${s.city}`]), G.sel.surface);
    fill($('racquet'), Object.entries(C.racquets).map(([k, r]) => [k, r.name]), G.sel.racquet);
    fill($('strings'), Object.entries(C.strings).map(([k, v]) => [k, v.name]), G.sel.strings);
    const tens = []; for (let t = C.racquet.tensionMin; t <= C.racquet.tensionMax; t += 1) tens.push([String(t), t + ' lb']); fill($('tension'), tens, G.sel.tension);
    fill($('format'), Object.entries(C.formats).map(([k, f]) => [k, f.label]), G.sel.format);
    fill($('drill'), [['', 'None: play a match'], ['free', 'Free practice (mixed feeds)'], ...Object.entries(C.drills).map(([k, d]) => [k, d.label])], G.sel.drill);
    $('guides').value = G.sel.guides;
    for (const id of ['opp', 'surface', 'racquet', 'drill', 'strings', 'tension']) $(id).addEventListener('change', menuNotes);
    menuNotes();
    const saveSel = () => { for (const k of ['opp', 'surface', 'racquet', 'format', 'drill', 'strings', 'tension']) { G.sel[k] = $(k).value; store('sm_' + k, G.sel[k]); } };
    for (const id of ['racquet', 'strings', 'tension']) $(id).addEventListener('change', saveSel);
    $('start').onclick = () => { saveSel(); startMatch({ mode: G.sel.drill || C.opponents[G.sel.opp].machine ? 'practice' : 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format, drill: G.sel.drill }); };
    $('resume').onclick = () => hideMenu();
    $('boardReplay').onclick = () => startDaily();
    document.querySelectorAll('[data-go]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.go)));
    $('guides').onchange = () => { G.sel.guides = $('guides').value; store('sm_guides', G.sel.guides); };
    $('setSound').onchange = () => { if (G.audio) { G.audio.setEnabled($('setSound').value === '1'); store('sm_sound', $('setSound').value); } };
    $('setCam').onchange = () => { G.cam = +$('setCam').value; store('sm_cam', String(G.cam)); };
    $('setR3').onchange = () => { G.r3 = $('setR3').value === '1'; store('sm_r3', G.r3 ? '1' : '0'); if (G.r3 && window.SmashLoad3D) window.SmashLoad3D(); };
    $('bMenu').onclick = () => openMenu();
    $('bCam').onclick = () => { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); toast('Camera: ' + CAMS[G.cam].name); };
    $('bSound').onclick = () => { if (!G.audio) return; G.audio.unlock(); const on = !G.audio.enabled(); G.audio.setEnabled(on); store('sm_sound', on ? '1' : '0'); toast(on ? 'Sound on' : 'Sound off'); };
    $('rAgain').onclick = () => (G.cur.mode === 'daily' ? startDaily() : startMatch({ ...G.cur }));
    $('rMenu').onclick = () => openMenu();
  }
  function showScreen(name) {
    $('menu').classList.remove('hide'); $('hudb').classList.remove('on');
    document.querySelectorAll('#menu .screen').forEach(el => el.classList.toggle('on', el.id === (name === 'result' ? 'result' : 's-' + name)));
    if (name === 'title') refreshTitle(); else if (name === 'practice') fillPractice(); else if (name === 'history') fillHistory(); else if (name === 'settings') fillSettings(); else if (name === 'setup') menuNotes(); else if (name === 'board') fillBoard();
    $('menu').scrollTop = 0;
  }
  function openMenu() { G.paused = true; showScreen('title'); }
  const menuHidden = () => $('menu').classList.contains('hide');
  function hideMenu() { $('menu').classList.add('hide'); $('hudb').classList.add('on'); G.paused = false; }
  const surfName = k => `${C.surfaces[k].label}, ${C.surfaces[k].city}`;
  function refreshTitle() {
    $('resume').style.display = G.S && !G.attract && !G.over && !G.drillDone ? '' : 'none';
    const go = name => () => showScreen(name);
    UI.title($('titleMount'), { game: 'smash', store: mstore, conn, logo: { src: 'assets/ui/logo/logo-a-transparent-light.svg', alt: 'Scout Smash' },
      onPlay: startDaily, onBoard: go('board'),
      newTo: store('sm_seen_new') === '1' ? null : { text: 'The drills walk you through every shot pattern, with the coach at your side.', label: 'Start the drills', onClick: () => { store('sm_seen_new', '1'); startMatch({ mode: 'practice', drill: 'rally' }); } },
      secondary: [{ label: 'Practice', onClick: go('practice') }, { label: 'Boards', onClick: go('board') }, { label: 'Kit and match', onClick: go('setup') }],
      links: [{ label: 'How to play', onClick: go('howto') }, { label: 'Results', onClick: go('history') }, { label: 'Rally Lab', onClick: () => { location.href = 'lab.html'; } }, { label: 'Settings', onClick: go('settings') }] });
  }
  function fillBoard() {
    UI.board($('boardMount'), { conn, game: 'smash', inviteUrl: C.daily.shareUrl || undefined });
    $('boardReplay').style.display = mstore.record(today()) ? '' : 'none';
  }
  function fillPractice() {
    const best = drillBest(), rows = [['free', 'Free practice', 'mixed feeds, no scoring']].concat(Object.entries(C.drills).map(([k, d]) => [k, d.label, best[k] != null ? `best ${best[k]}/${C.drillBalls} · ${starsFor(best[k])} of 3 stars` : 'not played']));
    $('drillList').innerHTML = rows.map(([k, l, r]) => `<button class="quiet" data-drill="${k}"><span>${l}</span><span class="small">${r}</span></button>`).join('');
    $('drillList').querySelectorAll('button').forEach(b => b.onclick = () => { store('sm_seen_new', '1'); startMatch({ mode: 'practice', drill: b.dataset.drill === 'free' ? '' : b.dataset.drill }); });
  }
  function fillHistory() {
    const H = mstore.history(12);
    $('histTable').innerHTML = H.length ? H.map(r => `<tr><td>#${r.no}</td><td>${r.key}</td><td>${r.oppName}</td><td>${r.surfaceLabel}</td><td><b>${r.won ? 'Won' : 'Lost'} ${r.score[0]}-${r.score[1]}</b></td><td class="small">${r.helper}</td></tr>`).join('') : '<tr><td class="small">No daily played yet.</td></tr>';
    const best = drillBest(); $('drillTable').innerHTML = Object.entries(C.drills).map(([k, d]) => `<tr><td>${d.label}</td><td><b>${best[k] != null ? best[k] + '/' + C.drillBalls : '-'}</b></td><td class="small">${best[k] != null ? starsFor(best[k]) + ' of 3 stars' : ''}</td></tr>`).join('');
  }
  function fillSettings() {
    $('guides').value = G.sel.guides; $('setSound').value = G.audio && !G.audio.enabled() ? '0' : '1';
    fill($('setCam'), CAMS.map((c, i) => [String(i), c.name]), String(G.cam)); $('setR3').value = G.r3 ? '1' : '0';
    const R3 = window.SmashR3, pf = R3 && R3.perf; $('perfNote').textContent = !G.r3 ? '' : R3 && R3.failed ? '3D did not load on this device.' : pf ? `Last match: ${pf.fps} fps at ${pf.pixelRatio}x resolution. The resolution drops by itself if the frame rate falls.` : '';
  }
  function toast(t, ms) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => (el.style.display = 'none'), ms || 1800); }

  // ---------- match flow ----------
  function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  // today's daily: the store decides ranked (the first attempt that starts) or practice
  async function startDaily() {
    const T = MMG.today('smash'), { ranked: isRanked } = await mstore.start(T.key);
    startMatch({ mode: 'daily', opp: T.opp, surface: T.surface, format: C.daily.format, daily: { key: T.key, no: T.no, seed: T.seed, firstServer: T.firstServer, practice: !isRanked } });
    if (!isRanked) G.banner = { t: performance.now(), text: 'Practice replay' };
  }
  function startMatch(o) {
    o = o || { mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format, drill: G.sel.drill };
    G.attract = false;
    G.cur = { mode: o.mode, opp: o.opp || G.sel.opp, surface: o.surface || G.sel.surface, format: o.format || G.sel.format, drill: o.drill || '', daily: o.daily || null };
    G.practice = o.mode === 'practice';
    G.inputs = []; if (ranked()) { G.slow = false; G.demo = false; G.debug = false; }
    G.drillId = G.practice && C.drills[G.cur.drill] ? G.cur.drill : null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false;
    G.baseSeed = G.cur.daily ? G.cur.daily.seed : (C.seed + hashStr(G.cur.opp + G.cur.surface)) >>> 0;
    G.match = G.practice ? null : Sc.newMatch(C.formats[G.cur.format], G.cur.daily ? G.cur.daily.firstServer : G.baseSeed & 1);
    G.resultShown = false;
    G.pointNo = 0; G.stats = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 }, practice: { n: 0, good: 0, streak: 0, best: 0 } };
    G.marks = []; G.over = false; G.ends = 0; G.orbit = 0; G.endsAnim = null; G.pendingEnds = false;
    newPoint(); hideMenu();
  }
  function newPoint() {
    const M = G.match;
    const setup = { seed: (G.baseSeed + G.pointNo * 7919) >>> 0, opp: G.practice ? 'machine' : G.cur.opp, surface: G.cur.surface, racquet: G.sel.racquet, strings: G.sel.strings, tension: +G.sel.tension, drill: G.drillId || undefined,
      guides: G.sel.guides || undefined,
      server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : G.drill.n % 2 ? 'ad' : 'deuce' };
    G.S = Sim.create(C, setup); G.trail = []; G.path = null; G.pathKey = null; G.scored = false; G.nextAt = 0; G.queue = [];
    G.lastFx = 0; G.vis.marks = []; G.vis.parts = []; G.vis.H.trail = []; G.vis.O.trail = []; G.vis.H.pv = [0, 0]; G.vis.O.pv = [0, 0]; G.rally = 0; if (G.audio) G.audio.crowd(0.05);
    G.queue.push({ type: 'keys', ...G.keys });
    G.pointNo++;
  }
  function onResult() {
    const S = G.S, R = S.result; G.scored = true;
    if (G.practice && G.drillId) {
      const D = G.drill, good = R.winner === 'H'; D.n++; if (good) D.ok++; D.results.push(good);
      if (D.n >= C.drillBalls) { G.drillDone = true; const b = drillBest(); if (b[G.drillId] == null || D.ok > b[G.drillId]) { b[G.drillId] = D.ok; store('sm_drill_best', JSON.stringify(b)); } }
      return;
    }
    if (G.practice) { const P = G.stats.practice; P.n++; if (R.winner === 'H') { P.good++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0; return; }
    const st = G.stats, w = R.winner, l = w === 'H' ? 'O' : 'H';
    if (R.how === 'ace') st[w].aces++; else if (R.how === 'double fault') st[l].df++; else if (R.how === 'winner' || R.how === 'service winner') st[w].winners++; else st[l].errors++;
    const e0 = G.match.ends, res = Sc.point(G.match, w === 'H' ? 0 : 1);
    if (res === 'match') { G.over = true; matchOver(); }
    else if (ranked()) mstore.progress(dailyRec()); // the result so far: it counts as it stands if the player leaves
    else if (G.match.ends !== e0) G.pendingEnds = true; // the next point starts with a change of ends
    G.banner = { t: performance.now(), text: res === 'match' ? (G.match.winner === 0 ? 'Game, set and match Scout' : 'Game, set and match ' + oppName()) : res === 'set' ? 'Set' : res === 'game' ? 'Game' : '' };
  }

  // ---------- input ----------
  const push = ev => G.queue.push(ev);
  const kindKey = { j: 'drive', o: 'drive', k: 'slice', l: 'lob', u: 'drop', i: 'flat' }, keySpin = { j: 0.45, o: 0.95, k: 0.6 };
  const serveKind = { j: 'flat', o: 'kick', k: 'slice', l: 'kick', u: 'flat', i: 'flat' }, lastDown = {};
  function serving() { const S = G.S; return S && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'); }
  function aimKeys() { return (G.keys.right - G.keys.left) * 0.7; }
  function sendKeys() { push({ type: 'keys', w: G.keys.w, a: G.keys.a, s: G.keys.s, d: G.keys.d }); }
  addEventListener('keydown', e => {
    if (G.audio) G.audio.unlock();
    if (e.repeat) return; const k = e.key.toLowerCase();
    if (k === 'm' && G.audio) { const on = !G.audio.enabled(); G.audio.setEnabled(on); store('sm_sound', on ? '1' : '0'); G.banner = { t: performance.now(), text: on ? 'Sound on' : 'Sound off' }; return; }
    if (k === 'shift') G.shift = true;
    if (k === 'escape') { if ($('menu').classList.contains('hide')) openMenu(); else if (G.S && !G.over && !G.resultShown) hideMenu(); return; }
    if (G.paused) return;
    if ('wasd'.includes(k) && k.length === 1) { // double-tap = dive (the sim only allows it when the ball is out of reach)
      const now = performance.now(); if (now - (lastDown[k] || 0) < C.foot.dive.window * 1000) push({ type: 'dive', dir: k }); lastDown[k] = now;
      G.keys[k] = 1; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 1; if (k === 'arrowright') G.keys.right = 1;
    if (k === 'c') { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); }
    if (k === 'g' && !ranked()) G.debug = !G.debug;
    if (k === 'z' && !ranked()) G.slow = !G.slow;
    if (k === ' ') { e.preventDefault(); if (G.over) { openMenu(); return; } if (G.drillDone) { restartDrill(); return; } if (G.S && G.S.phase === 'over') { advance(); return; } if (serving() && G.S.phase === 'ready') push({ type: 'toss' }); return; }
    if (kindKey[k] && !G.charge) G.charge = { key: k, t: performance.now() };
  });
  addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'shift') G.shift = false;
    if ('wasd'.includes(k) && k.length === 1) { G.keys[k] = 0; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 0; if (k === 'arrowright') G.keys.right = 0;
    if (G.charge && G.charge.key === k) {
      const held = (performance.now() - G.charge.t) / 1000, power = Math.min(1, 0.2 + held / 0.6);
      const isServe = serving();
      if (isServe && G.S.phase === 'ready') push({ type: 'toss' });
      else push({ type: 'swing', ax: aimKeys(), power, spin: keySpin[k], kind: isServe ? serveKind[k] : (k === 'k' && held < 0.12 ? 'drop' : kindKey[k]) });
      G.charge = null;
    }
  });
  cv.addEventListener('pointerdown', e => {
    if (G.audio) G.audio.unlock();
    if (e.pointerType === 'touch' && !G.touch) { G.touch = true; TP.enabled = true; document.body.classList.add('touch'); }
    if (G.paused || G.endsAnim) return; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not capturable (synthetic or already gone): carry on */ }
    if (e.pointerType === 'touch' && TP.id == null && TP.zone(e.clientX, e.clientY, innerWidth, innerHeight)) { TP.start(e); return; } // left thumb: the pad
    if (G.drag) return; // one swing at a time
    G.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pts: [[performance.now(), e.clientX, e.clientY]] };
  });
  cv.addEventListener('pointermove', e => { if (e.pointerId === TP.id) { TP.move(e); return; } if (!G.drag || G.drag.id !== e.pointerId) return; G.drag.x = e.clientX; G.drag.y = e.clientY; G.drag.pts.push([performance.now(), e.clientX, e.clientY]); if (G.drag.pts.length > 60) G.drag.pts.shift(); });
  cv.addEventListener('pointercancel', e => { if (e.pointerId === TP.id) TP.end(e); else if (G.drag && G.drag.id === e.pointerId) G.drag = null; });
  // swing shape from the drag: whip the end up = topspin (harder whip, more spin), stop before release = flat,
  // hook back down at the end = slice (short + hook = drop shot), drag toward yourself = lob. Shift forces slice, Alt flat.
  function dragShape(D, shift, alt) {
    const sc = Math.min(innerWidth, innerHeight) / 700, P = D.pts, end = P[P.length - 1], dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy);
    const T = Math.max(0.05, (end[0] - P[0][0]) / 1000), k = P.findIndex(p => p[0] >= end[0] - 70), q = P[Math.max(0, Math.min(k, P.length - 2))];
    const eT = Math.max(0.016, (end[0] - q[0]) / 1000), ey = end[2] - q[2];
    const power = Math.max(0.15, Math.min(1, len / (230 * sc)));
    if (len < 12 * sc) return { kind: 'drop', ax: 0, power: 0.3, spin: 0.6, label: 'tap: drop shot' };
    if (dy > 18 * sc && dy > Math.abs(dx) * 0.6) return { kind: 'lob', ax: Math.max(-1, Math.min(1, dx / (120 * sc))), power, spin: 0.5, label: 'lob' };
    const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180)));
    if (shift) return { kind: 'slice', ax, power, spin: 0.6, label: 'slice (Shift)' };
    if (alt) return { kind: 'flat', ax, power, spin: 0, label: 'flat (Alt)' };
    if (ey > 5 * sc) { const amt = Math.max(0.2, Math.min(1, ey / (30 * sc))); return len < 85 * sc ? { kind: 'drop', ax, power: Math.min(power, 0.4), spin: amt, label: 'drop shot' } : { kind: 'slice', ax, power, spin: amt, label: `slice ${Math.round(amt * 100)}%` }; }
    const upAvg = -dy / T, upEnd = -ey / eT, ratio = upEnd / Math.max(1, upAvg);
    if (ratio > 1.3) { const sp = Math.max(0.45, Math.min(1, 0.45 + (ratio - 1.3) * 0.45)); return { kind: 'drive', ax, power, spin: sp, label: `topspin whip ${Math.round(sp * 100)}%` }; }
    if (ratio < 0.35) return { kind: 'flat', ax, power, spin: 0, label: 'flat (stopped before release)' };
    return { kind: 'drive', ax, power, spin: 0.45, label: 'topspin' };
  }
  cv.addEventListener('pointerup', e => {
    if (e.pointerId === TP.id) { TP.end(e); return; }
    if (G.drag && G.drag.id !== e.pointerId) return;
    const D = G.drag; G.drag = null; if (!D || G.paused) return;
    if (G.over) return;
    if (G.drillDone) { restartDrill(); return; }
    if (G.S && G.S.phase === 'over') { advance(); return; }
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy), isServe = serving();
    if (isServe && G.S.phase === 'ready') { push({ type: 'toss' }); return; }
    const sc = Math.min(innerWidth, innerHeight) / 700;
    if (isServe) {
      if (len < 12 * sc) { push({ type: 'swing', ax: 0, power: 0.3, kind: 'flat' }); return; }
      const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), power = Math.max(0.15, Math.min(1, len / (230 * sc)));
      const now = performance.now(), recent = D.pts.filter(p => p[0] >= now - 80), flick = recent.length > 1 && recent[0][2] - recent[recent.length - 1][2] > 22 * sc && dy < 0;
      push({ type: 'swing', ax, power, kind: G.shift ? 'slice' : flick ? 'kick' : 'flat' }); return;
    }
    const sh = dragShape(D, G.shift, e.altKey);
    push({ type: 'swing', ax: sh.ax, power: sh.power, spin: sh.spin, kind: sh.kind });
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // the daily record (the shape the registry in core/games.js reads); also the progress record during the match
  function dailyRec() {
    const M = G.match, st = G.stats, tb = !!M.fmt.tiebreakOnly;
    return { key: G.cur.daily ? G.cur.daily.key : today(), no: G.cur.daily ? G.cur.daily.no : 0, opp: G.cur.opp, oppName: oppName(), surface: G.cur.surface, surfaceLabel: C.surfaces[G.cur.surface].label,
      won: M.winner === 0, score: tb ? [...M.points] : [M.setsWon[0], M.setsWon[1]], log: [...M.log], sets: M.sets.map(x => x.join('-')), helper: G.S.guides.label, racquet: G.S.kit.name, strings: `${G.S.kit.stringsName} ${G.S.kit.tension} lb`,
      stats: { winners: st.H.winners, errors: st.H.errors, aces: st.H.aces, df: st.H.df } };
  }
  // the match is over: save a ranked daily with its input log, then show the result card
  function matchOver() {
    const rec = dailyRec(); G.lastRec = rec;
    if (ranked()) mstore.save(rec, { inputs: G.inputs, clientVersion: CLIENT });
    setTimeout(() => showResult(), 1700);
  }
  function showResult() {
    const r = G.lastRec, tb = G.match && G.match.fmt.tiebreakOnly; if (!r) return;
    G.paused = true; G.resultShown = true;
    if (G.cur.mode === 'daily') return showDailyResult(r);
    $('rTitle').textContent = 'Scout Smash';
    $('rSub').textContent = `${r.oppName} · ${surfName(r.surface)}`;
    $('rScore').textContent = `${r.won ? 'Won' : 'Lost'} ${tb ? r.score.join('-') : r.sets.join('  ')}`;
    $('rStripe').textContent = MM.share.strip(r.log, 6, 0);
    $('rBadges').innerHTML = [`helper ${r.helper}`, r.racquet, r.strings].map(b => `<span class="badge">${b}</span>`).join('');
    $('rStats').textContent = `${r.stats.winners} winners · ${r.stats.errors} errors · ${r.stats.aces} aces · ${r.stats.df} double faults`;
    $('rNote').textContent = ''; $('rShare').style.display = 'none'; $('rAgain').textContent = 'Play again';
    showScreen('result');
  }
  // the daily: the MM Studios result card (percentile line, streaks, share), then this match's kit and stats
  function showDailyResult(r) {
    showScreen('mresult');
    UI.result($('mresultMount'), { game: 'smash', rec: r, store: mstore, conn, practice: !!G.cur.daily.practice, url: C.daily.shareUrl || undefined,
      onBoard: () => showScreen('board'), onAgain: () => startDaily(), onHome: () => openMenu() });
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<div class="badges">${[`helper ${r.helper}`, r.racquet, r.strings].map(b => `<span class="badge">${b}</span>`).join('')}</div><div class="small">${r.stats.winners} winners · ${r.stats.errors} errors · ${r.stats.aces} aces · ${r.stats.df} double faults</div>`;
    $('mresultMount').append(card);
  }
  function advance() {
    if (G.over || G.drillDone || G.endsAnim) return;
    const old = G.S; newPoint();
    if (G.pendingEnds) { G.pendingEnds = false; G.endsAnim = { t0: performance.now(), dur: 2800, H0: { x: old.pl.H.x, y: old.pl.H.y }, O0: { x: old.pl.O.x, y: old.pl.O.y } }; if (G.audio) G.audio.crowd(0.25); }
  }
  function restartDrill() { G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.pointNo = 0; newPoint(); }

  // ---------- camera ----------
  const CAMS = [
    { name: 'Broadcast', pos: () => [0, -K.L - 16, 10.5], tgt: () => [0, -2, 0], fov: 44 },
    { name: 'Follow', pos: () => { const H = G.S.pl.H; return [H.x * 0.55, H.y - 6.5, 3.4]; }, tgt: () => { const H = G.S.pl.H; return [H.x * 0.25, H.y + 15, 0.4]; }, fov: 58 },
    { name: 'Low', pos: () => [0, -K.L - 5.5, 2.3], tgt: () => [0, 5, 0.9], fov: 58 },
    { name: 'Side', pos: () => [25, 0, 6.5], tgt: () => [0, 0, 0.6], fov: 44 },
    { name: 'Top', pos: () => [0, -0.01, 44], tgt: () => [0, 0, 0], fov: 42, up: [0, 1, 0] }
  ];
  let V = null;
  function setCam(W, H) {
    const c = CAMS[G.cam], up = c.up || [0, 0, 1], th = G.orbit, ro = q => [q[0] * Math.cos(th) - q[1] * Math.sin(th), q[0] * Math.sin(th) + q[1] * Math.cos(th), q[2]];
    const p = ro(c.pos()), t = ro(c.tgt()), sh = G.vis.shake; if (sh > 0.001) { p[0] += (Math.random() - 0.5) * sh * 4; p[2] += (Math.random() - 0.5) * sh * 3; }
    let f = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const asp = W / H, fov = asp < 1.3 ? Math.max(c.fov, 2 * Math.atan(Math.tan(21 * Math.PI / 180) / asp) * 180 / Math.PI) : c.fov; // portrait phones: widen so the court fits
    V = { p, f, r, u, t, up, fov, cx: W / 2, cy: H / 2, focal: (H / 2) / Math.tan(fov * Math.PI / 360) };
  }
  function proj(x, y, z) {
    const dx = x - V.p[0], dy = y - V.p[1], dz = z - V.p[2];
    const zc = dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; if (zc < 0.2) return null;
    return [V.cx + V.focal * (dx * V.r[0] + dy * V.r[1] + dz * V.r[2]) / zc, V.cy - V.focal * (dx * V.u[0] + dy * V.u[1] + dz * V.u[2]) / zc, zc];
  }
  const scale = (zc, m) => V.focal * m / zc;

  // ---------- drawing helpers ----------
  function poly(pts, fill, stroke, lw) {
    const P = pts.map(p => proj(p[0], p[1], p[2] || 0)); if (P.some(p => !p)) return;
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function line(x0, y0, x1, y1, w, col) { // ground line as a thin quad
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2;
    poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], col);
  }
  function ellipseG(x, y, rx, col, z) { // ellipse lying on the ground
    const P = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; P.push([x + Math.cos(a) * rx, y + Math.sin(a) * rx, z || 0.001]); } poly(P, col);
  }
  function ringG(x, y, rad, col, lw) {
    const P = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; const p = proj(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 0.01); if (!p) return; P.push(p); }
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = col; ctx.lineWidth = lw || 2; ctx.stroke();
  }

  // stadium: stands with a crowd, end boards, a scoreboard and the umpire's chair. They turn with the ends (phi), the court does not.
  const BOARDS = ['SCOUT SMASH', 'EARS UP', 'SWEET SPOT', 'FOLLOW THE RABBIT', 'DAILY TIEBREAK', 'MM STUDIOS'];
  function drawProps(S, now) {
    const phi = G.ends ? -1 : 1, R = q => [q[0] * phi, q[1] * phi, q[2] || 0], polyR = (pts, f) => poly(pts.map(R), f);
    const fx = K.fenceX, fy = K.fenceY, ex = Math.min(1, 0.2 + G.rally / 10);
    for (const s0 of [-1, 1]) { // side stands
      const side = s0 * phi; if (Math.sign(V.p[0]) === side && Math.abs(V.p[0]) > fx) continue;
      const x0 = s0 * (fx + 0.2), x1 = s0 * (fx + 8);
      polyR([[x0 + s0 * 0.4, -17, 1.1], [x0 + s0 * 0.4, 17, 1.1], [x1, 17, 6.6], [x1, -17, 6.6]], '#2a2420');
      for (const d of crowdDots) { if (d.side !== s0) continue; const jig = Math.max(0, Math.sin(now / 90 + d.ph)) * 0.08 * ex;
        const q = R([x0 + s0 * (0.7 + d.u * 7), d.y, 1.35 + d.u * 5.1 + jig]), pp = proj(q[0], q[1], q[2]); if (!pp) continue; ctx.fillStyle = d.col; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], 0.13)), 0, 7); ctx.fill(); }
      polyR([[x0, -17, 0], [x0, 17, 0], [x0, 17, 1.0], [x0, -17, 1.0]], '#3b302a');
    }
    for (const e0 of [-1, 1]) { // end stands, boards and (one end only) the scoreboard
      const endW = e0 * phi; if (Math.sign(V.p[1]) === endW && Math.abs(V.p[1]) > fy - 1) continue;
      const y0 = e0 * (fy + 0.1), y1 = e0 * (fy + 7);
      polyR([[-16, y0 + e0 * 0.4, 1.1], [16, y0 + e0 * 0.4, 1.1], [16, y1, 6.2], [-16, y1, 6.2]], '#2a2420');
      for (const d of endDots) { if (d.end !== e0) continue; const jig = Math.max(0, Math.sin(now / 90 + d.ph)) * 0.08 * ex;
        const q = R([d.x, y0 + e0 * (0.7 + d.u * 6.1), 1.35 + d.u * 4.7 + jig]), pp = proj(q[0], q[1], q[2]); if (!pp) continue; ctx.fillStyle = d.col; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], 0.13)), 0, 7); ctx.fill(); }
      for (let i = 0; i < 6; i++) { const xa = -9 + i * 3, col = e0 > 0 ? (i % 2 ? '#FF5408' : '#d9480a') : (i % 2 ? '#3a2a1e' : '#2a1d14');
        polyR([[xa, y0, 0], [xa + 3, y0, 0], [xa + 3, y0, 0.95], [xa, y0, 0.95]], col);
        const c = R([xa + 1.5, y0, 0.45]), pc = proj(c[0], c[1], c[2]), pa = proj(...R([xa + 0.15, y0, 0.45])), pb = proj(...R([xa + 2.85, y0, 0.45]));
        if (pc && pa && pb) { const txt = BOARDS[(i + (e0 > 0 ? 0 : 3)) % 6], maxW = Math.abs(pb[0] - pa[0]); let fs = Math.min(22, scale(pc[2], 0.42)); ctx.font = `700 ${fs}px system-ui`; const tw = ctx.measureText(txt).width; if (tw > maxW) fs *= maxW / tw;
          if (fs > 4) { ctx.font = `700 ${fs}px system-ui`; ctx.fillStyle = e0 > 0 ? '#F2EBE8' : '#FF5408'; ctx.textAlign = 'center'; ctx.fillText(txt, pc[0], pc[1] + fs * 0.35); ctx.textAlign = 'left'; } }
      }
      if (e0 > 0) { const yb = e0 * (fy + 3.5); polyR([[-4, yb, 6.6], [4, yb, 6.6], [4, yb, 9.4], [-4, yb, 9.4]], '#0A0805');
        const c = R([0, yb, 8.0]), pc = proj(c[0], c[1], c[2]); if (pc && G.match) { const L = Sc.label(G.match, ['SCOUT', oppName().split(' ').pop().toUpperCase()]), fs = Math.min(18, scale(pc[2], 0.55));
          if (fs > 5) { ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = `700 ${fs}px system-ui`; ctx.fillText(`SCOUT ${L.games[0]}  ${L.pts[0] || '-'} : ${L.pts[1] || '-'}  ${L.games[1]} ${oppName().split(' ').pop().toUpperCase()}`, pc[0], pc[1]); ctx.textAlign = 'left'; } } }
    }
    // umpire's chair at the net, beside the court
    const ux = K.WD + 1.3, legs = [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]];
    for (const [a, b] of legs) { const p0 = R([ux + a, b, 0]), p1 = R([ux + a * 0.6, b * 0.6, 1.9]), q0 = proj(...p0), q1 = proj(...p1); if (q0 && q1) { ctx.strokeStyle = '#6f6660'; ctx.lineWidth = Math.max(1, scale(q0[2], 0.05)); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); } }
    polyR([[ux - 0.35, -0.35, 1.9], [ux + 0.35, -0.35, 1.9], [ux + 0.35, 0.35, 1.9], [ux - 0.35, 0.35, 1.9]], '#4a403a');
    const u0 = proj(...R([ux, 0, 2.0])), u1 = proj(...R([ux, 0, 2.7])), uh = proj(...R([ux, 0, 2.9]));
    if (u0 && u1 && uh) { ctx.lineCap = 'round'; ctx.strokeStyle = '#9b948e'; ctx.lineWidth = scale(u1[2], 0.4); ctx.beginPath(); ctx.moveTo(u0[0], u0[1]); ctx.lineTo(u1[0], u1[1]); ctx.stroke(); ctx.fillStyle = '#9b948e'; ctx.beginPath(); ctx.arc(uh[0], uh[1], scale(uh[2], 0.17), 0, 7); ctx.fill();
      for (const s1 of [-1, 1]) { const e1 = proj(...R([ux, s1 * 0.07, 3.0])), e2 = proj(...R([ux, s1 * 0.13, 3.35])); if (e1 && e2) { ctx.lineWidth = scale(e2[2], 0.07); ctx.beginPath(); ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke(); } } }
  }

  function drawCourt(sf) {
    poly([[-22, -32], [22, -32], [22, 32], [-22, 32]], sf.surround);
    poly([[-K.WD - 0.05, -K.L - 0.05], [K.WD + 0.05, -K.L - 0.05], [K.WD + 0.05, K.L + 0.05], [-K.WD - 0.05, K.L + 0.05]], sf.court);
    const lc = sf.line, w = 0.05, L = K.L, W = K.W, WD = K.WD, sv = K.svc;
    for (const s of [-1, 1]) { line(-WD, s * L, WD, s * L, w * 2, lc); line(s * WD, -L, s * WD, L, w, lc); line(s * W, -L, s * W, L, w, lc); line(-W, s * sv, W, s * sv, w, lc); line(0, s * L, 0, s * (L - 0.1), w, lc); }
    line(0, -sv, 0, sv, w, lc);
  }
  function drawNet() {
    const P = 6.4, h = Ph.netH, pts = [];
    const W0 = G.vis.net, tn = W0 ? (performance.now() - W0.t0) / 1000 : 9, wob = x => (W0 && tn < 1.2 ? W0.amp * W0.dir * Math.exp(-((x - W0.x0) ** 2) / 1.5) * Math.exp(-tn * 4) * Math.sin(tn * 30) : 0);
    for (let i = 0; i <= 20; i++) { const x = -P + i / 20 * 2 * P; pts.push([x, wob(x), Math.abs(x) > K.stickX ? K.postH : h(C, x)]); }
    poly([[-P, 0, 0], [P, 0, 0], ...pts.slice().reverse()], 'rgba(20,18,16,0.55)');
    const T = pts.map(p => proj(...p)); if (T.every(Boolean)) { ctx.beginPath(); T.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = Math.max(1.5, scale(T[10][2], 0.05)); ctx.stroke(); }
    for (const x of [-P, P, -K.stickX, K.stickX]) { const a = proj(x, 0, 0), b = proj(x, 0, x === P || x === -P ? K.postH : K.postH); if (a && b) { ctx.strokeStyle = '#d8d2c8'; ctx.lineWidth = Math.max(1, scale(a[2], 0.06)); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
  }

  function racquetPose(P, S) {
    const A = P.anim, sw = P.swing; let u = null, serve = false, fore = true;
    if (sw && S.tick >= sw.tick) { u = (S.tick - sw.tick) / (sw.dur * HZ); serve = !!sw.serve; fore = P.plan ? P.plan.fore : true; }
    else if (A && S.tick - A.tick < (A.dur + 0.5) * HZ) { u = (S.tick - A.tick) / (A.dur * HZ); serve = !!A.serve; fore = A.fore !== false; }
    return { u, serve, fore };
  }
  function drawPlayer(P0, S, col, dark, sel, ov, overlayOnly) {
    const P = ov ? { ...P0, ...ov } : P0, vis = G.vis[P0.who], now = performance.now();
    const base = proj(P.x, P.y, 0); if (!base) return;
    ellipseG(P.x, P.y, 0.42, 'rgba(0,0,0,0.25)');
    if (P.who === 'H' && !ov) { // phase ring: blue = POSITION (WASD moves you), orange = FOOTWORK (WASD sets the stroke)
      const srv = S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'), fw = Sim.footworkPhase(S, P) || srv;
      ringG(P.x, P.y, 0.55, fw ? 'rgba(255,84,8,0.9)' : 'rgba(108,196,255,0.85)', 2.5);
      if (S.guides.path || srv) { const stance = P.plan && (P.stanceDir || Math.abs(P.shuffle) > 0.05) ? ((P.stanceDir || Math.sign(P.shuffle)) === (Math.sign(P.plan.cx - P.x) || 1) ? 'CLOSED' : 'OPEN') : '';
          const tag = srv ? 'SERVE · ' + (P.serveFoot ? P.serveFoot.toUpperCase() : G.touch ? (S.phase === 'ready' ? 'pad: sideways walk · up flat · down kick' : 'flick the pad sideways: slice') : S.phase === 'ready' ? 'A/D walk · W flat · S kick' : 'W flat · S kick · A/D slice') : fw ? ['FOOTWORK', P.fwd === 'in' ? 'IN' : P.fwd === 'back' ? 'BACK' : '', stance, Math.abs(P.shuffle) > 0.05 ? 'RUN ROUND' : '', P.plan && !Sim.earlyFoot(S, P) ? 'SET' : ''].filter(Boolean).join(' · ') : (S.phase === 'play' || S.phase === 'ready' || S.phase === 'toss') ? 'POSITION' : '';
        if (tag) { ctx.fillStyle = fw ? '#FF5408' : '#6cc4ff'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(tag, base[0], base[1] + 22); ctx.textAlign = 'left'; } }
    }
    if (overlayOnly) return; // the 3D renderer draws the body
    if (S.tick < P.downUntil && S.tick > P.diveUntil && P.diveUntil >= 0) { // on the floor after a dive
      const sgn = P.diveDir === 'a' ? -1 : P.diveDir === 'd' ? 1 : 0, a = proj(P.x, P.y, 0.15), b = proj(P.x + sgn * 1.3 * P.f, P.y + (sgn ? 0 : P.f * 1.3), 0.2);
      if (a && b) { ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = scale(a[2], 0.46); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      return;
    }
    const right = [P.f, 0], fwd = [0, P.f];
    const sp = Math.hypot(P.vx, P.vy), mood = G.vis.mood[P0.who], mt = mood ? (now - mood.t0) / 1000 : 9;
    const hopT = (now - vis.hopT) / 1000, hop = hopT < 0.2 ? 0.1 * Math.sin(Math.PI * hopT / 0.2) : 0;
    const cele = mood && mood.v > 0 && mt < 1.3 ? Math.abs(Math.sin(mt * 10)) * 0.13 : 0, droop = mood && mood.v < 0 && mt < 1.6 ? 1 : 0;
    const bz = Math.abs(Math.sin(vis.ph)) * 0.05 * Math.min(1, sp / 4) + hop + cele - droop * 0.04;
    const lean = [P.vx * 0.035, P.vy * 0.035];
    const pz = (z, dxl, dyl) => { const k = Math.max(0, (z - 0.3) / 1.3); return proj(P.x + right[0] * dxl + fwd[0] * dyl + lean[0] * k, P.y + right[1] * dxl + fwd[1] * dyl + lean[1] * k, z + bz); };
    // legs: a stride along the direction of travel, feet apart when still
    const dir = sp > 0.3 ? [P.vx / sp, P.vy / sp] : null, st = Math.sin(vis.ph) * 0.24 * Math.min(1, sp / 3);
    for (const s1 of [-1, 1]) { const hip = pz(0.32, s1 * 0.1, 0); const fx2 = dir ? P.x + dir[0] * st * s1 + right[0] * s1 * 0.1 : P.x + right[0] * s1 * 0.15, fy2 = dir ? P.y + dir[1] * st * s1 + right[1] * s1 * 0.1 : P.y + right[1] * s1 * 0.15;
      const foot = proj(fx2, fy2, 0.03 + (dir ? Math.max(0, Math.sin(vis.ph) * s1) * 0.06 : 0) + hop + cele); if (hip && foot) { ctx.lineCap = 'round'; ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, scale(hip[2], 0.1)); ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke(); } }
    // body capsule and head, with rabbit ears on springs (it is Scout, after all)
    const b0 = pz(0.35, 0, 0), b1 = pz(1.2, 0, 0), hd = pz(1.45 - droop * 0.05, 0, droop * 0.04); if (!b0 || !b1 || !hd) return;
    const bw = scale(b1[2], 0.46);
    ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
    vis.ears.forEach((E, i) => { const s1 = i ? 1 : -1, L = 0.42, a = E.a + s1 * 0.14, e0 = pz(1.6 - droop * 0.05, s1 * 0.08, 0), e1 = pz(1.6 - droop * 0.05 + Math.cos(a) * L, s1 * 0.08 + Math.sin(a) * L, -0.05);
      if (e0 && e1) { ctx.lineWidth = scale(e1[2], 0.09); ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.stroke(); } });
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(hd[0], hd[1], scale(hd[2], 0.2), 0, Math.PI * 2); ctx.fill();
    // racquet
    const R = ov ? { u: null } : racquetPose(P, S), side = (R.fore ? 1 : -1) * P.hand;
    let hand, head;
    if (R.serve && R.u != null) { const u = Math.min(1.4, Math.max(0, R.u)); const zh = 1.0 + 1.75 * Math.sin(Math.min(1, u) * Math.PI / 2); hand = [P.hand * 0.25, 0.15, 1.5 + 0.6 * Math.min(1, u)]; head = [P.hand * 0.25, 0.35 + 0.4 * (u > 1 ? u - 1 : 0), zh]; }
    else {
      let a; if (R.u == null) a = -0.35; else { const u = Math.max(0, R.u); a = u <= 1 ? -1.9 + 2.0 * u : Math.min(1.9, 0.1 + 1.8 * (u - 1) / 0.4); }
      hand = [side * 0.3, 0.1, 1.0]; head = [side * 0.3 + side * 0.62 * Math.cos(a), 0.1 + 0.62 * Math.sin(a), 1.0 + (R.u == null ? 0.1 : 0)];
    }
    const h0 = pz(hand[2], hand[0], hand[1]), h1 = pz(head[2], head[0], head[1]);
    if (h1 && R.u != null && R.u >= 0 && R.u <= 1.35 && !ov) { vis.trail.push([h1[0], h1[1]]); if (vis.trail.length > 12) vis.trail.shift(); } else if (R.u == null || R.u > 1.6) vis.trail.length = 0;
    for (let i = 1; i < vis.trail.length; i++) { const a = vis.trail[i - 1], b = vis.trail[i]; ctx.strokeStyle = `rgba(255,255,255,${(i / vis.trail.length * 0.45).toFixed(2)})`; ctx.lineWidth = Math.max(1, i * 0.6); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    if (h0 && h1) { ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, scale(h1[2], 0.035)); ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(h1[0], h1[1], scale(h1[2], 0.15), scale(h1[2], 0.12), 0, 0, Math.PI * 2); ctx.stroke(); }
    if (sel) { ctx.fillStyle = col; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(sel, hd[0], hd[1] - scale(hd[2], 0.8)); ctx.textAlign = 'left'; }
  }
  function drawBall(B) {
    ellipseG(B.x, B.y, 0.05 + Math.min(0.08, B.z * 0.02), 'rgba(0,0,0,' + Math.max(0.12, 0.42 - B.z * 0.08).toFixed(2) + ')');
    for (let i = 0; i < G.trail.length; i++) { const t = G.trail[i], p = proj(t[0], t[1], t[2]); if (!p) continue; ctx.fillStyle = `rgba(222,245,90,${(i / G.trail.length * 0.35).toFixed(2)})`; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, scale(p[2], 0.03)), 0, Math.PI * 2); ctx.fill(); }
    const p = proj(B.x, B.y, B.z); if (!p) return;
    const r = Math.max(2.5, scale(p[2], 0.07)), sq = G.vis.squash && performance.now() - G.vis.squash < 70 ? 1 : 0;
    ctx.fillStyle = '#e2f55a'; ctx.strokeStyle = '#6f7a20'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p[0], p[1] + sq * r * 0.3, r * (1 + 0.35 * sq), r * (1 - 0.4 * sq), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // ---------- guides ----------
  function updatePath(S) {
    const key = S.lastHitTick + ':' + S.cord + ':' + S.phase;
    if (S.phase !== 'play' || S.lastHitter !== 'O') { G.path = null; G.pathKey = key; return; }
    if (key === G.pathKey) return;
    G.pathKey = key; G.path = Ph.flight(C, S.ball, S.sf, { maxBounces: 2, maxT: 4, every: 4 });
  }
  function drawGuides(S) {
    const g = S.guides, H = S.pl.H;
    if (G.path && (g.path || g.bounce)) {
      if (g.path) { ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(226,245,90,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); let first = true; for (const q of G.path.pts) { const p = proj(q[1], q[2], q[3]); if (!p) continue; if (first) { ctx.moveTo(p[0], p[1]); first = false; } else ctx.lineTo(p[0], p[1]); } ctx.stroke(); ctx.setLineDash([]); }
      const b = G.path.events.find(e => e.type === 'bounce'); if (b) ringG(b.x, b.y, 0.22, 'rgba(226,245,90,0.85)', 2);
    }
    if (H.plan && S.phase === 'play' && S.lastHitter === 'O' && g.path) {
      const pl = H.plan; ringG(pl.cx, pl.cy, 0.3, 'rgba(255,84,8,0.9)', 2);
      const a = proj(pl.cx, pl.cy, 0.01), b = proj(pl.cx, pl.cy, pl.cz); if (a && b) { ctx.strokeStyle = 'rgba(255,84,8,0.6)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,84,8,0.95)'; ctx.font = '11px system-ui'; ctx.fillText('contact ' + pl.cz.toFixed(1) + ' m', b[0] + 8, b[1]); }
    }
    // timing ring: shrinks onto the ball; release when it turns green
    if (g.ring && S.ball) {
      let ticksLeft = null; const power = currentPower();
      if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing) ticksLeft = H.plan.tick - Math.round(Sim.swingDur(S, H, power) * HZ) - S.tick;
      if (S.phase === 'toss' && S.server === 'H' && !H.swing) { const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g; ticksLeft = Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ); }
      if (ticksLeft != null && ticksLeft > -40) {
        const p = proj(S.ball.x, S.ball.y, S.ball.z); if (p) { const near = Math.abs(ticksLeft) <= 6, r = Math.max(6, Math.min(44, 6 + ticksLeft * 0.45));
          ctx.strokeStyle = near ? '#3be37a' : ticksLeft < 0 ? 'rgba(255,90,90,0.8)' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = near ? 3 : 2; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
  }
  function currentPower() {
    if (G.charge) return Math.min(1, 0.2 + (performance.now() - G.charge.t) / 600);
    if (G.drag) { const sc = Math.min(innerWidth, innerHeight) / 700; return Math.max(0.15, Math.min(1, Math.hypot(G.drag.x - G.drag.x0, G.drag.y - G.drag.y0) / (230 * sc))); }
    return 0.7;
  }
  function drawAim(S) {
    const D = G.drag; if (!D || !S) return;
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy); if (len < 6) return;
    ctx.strokeStyle = 'rgba(255,84,8,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(D.x0, D.y0); ctx.lineTo(D.x, D.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,84,8,0.85)'; ctx.beginPath(); ctx.arc(D.x0, D.y0, 4, 0, Math.PI * 2); ctx.fill();
    const sc = Math.min(innerWidth, innerHeight) / 700, ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), p = Math.max(0.15, Math.min(1, len / (230 * sc)));
    let tx, ty;
    if (serving()) { const sgn = (S.side === 'deuce' ? 1 : -1) * S.pl.O.f; tx = sgn * K.W / 2 + ax * (K.W / 2 - 0.35); ty = K.svc - 0.9; }
    else { tx = ax * (K.W - C.ai.aimMargin); ty = K.L - (C.hit.depthMargin[0] + (C.hit.depthMargin[1] - C.hit.depthMargin[0]) * p); }
    ringG(tx, ty, 0.35, 'rgba(255,84,8,0.9)', 2);
    const label = serving() ? (G.shift ? 'slice serve' : 'flat serve (flick up = kick)') : dragShape(D, G.shift, false).label;
    ctx.fillStyle = '#F2EBE8'; ctx.font = '12px system-ui'; ctx.fillText(Math.round(p * 100) + '% pace · ' + label, D.x + 10, D.y - 8);
  }

  // ---------- HUD ----------
  function hud(S, W, H) {
    const pad = 14; ctx.textBaseline = 'alphabetic';
    if (G.match) {
      const M = G.match, lab = Sc.label(M, ['Scout', oppName()]), srv = Sc.serverOf(M), rows = [['SCOUT', 0], [oppName().toUpperCase(), 1]];
      const tbo = !!M.fmt.tiebreakOnly, setCols = tbo ? 0 : M.sets.length, w = (tbo ? 180 : 210) + setCols * 26;
      ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, w, 58);
      rows.forEach(([name, i], r) => {
        const y = pad + 22 + r * 24;
        ctx.fillStyle = i === 0 ? '#FF5408' : '#F2EBE8'; let fs = 13; ctx.font = `600 ${fs}px system-ui`; while (fs > 9 && ctx.measureText(name).width > 124) ctx.font = `600 ${--fs}px system-ui`; ctx.fillText(name, pad + 18, y, 124); // long names shrink to fit before the score
        if (srv === i && !M.winner) { ctx.fillStyle = '#e2f55a'; ctx.beginPath(); ctx.arc(pad + 8, y - 4, 3.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#b9b1ab'; ctx.font = '13px system-ui';
        if (!tbo) { M.sets.forEach((s, k) => ctx.fillText(String(s[i]), pad + 150 + k * 26, y)); ctx.fillStyle = '#F2EBE8'; ctx.fillText(String(lab.games[i]), pad + 150 + setCols * 26, y); }
        ctx.fillStyle = '#FF5408'; ctx.font = '600 14px system-ui'; ctx.fillText(tbo ? String(M.points[i]) : lab.pts[i], pad + (tbo ? 150 : 180) + setCols * 26, y);
      });
      if (lab.call) { ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.font = '600 12px system-ui'; const tw = ctx.measureText(lab.call).width; ctx.fillRect(pad, pad + 60, tw + 16, 20); ctx.fillStyle = '#e2f55a'; ctx.fillText(lab.call, pad + 8, pad + 74); }
    } else if (G.drillId) {
      const D = C.drills[G.drillId], dr = G.drill, best = drillBest()[G.drillId];
      ctx.font = '12px system-ui'; const tw = Math.max(260, ctx.measureText(D.teach).width + 20);
      ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, tw, 64); ctx.fillStyle = '#FF5408'; ctx.font = '600 13px system-ui';
      ctx.fillText(`DRILL · ${D.label}`, pad + 10, pad + 19); ctx.fillStyle = '#F2EBE8'; ctx.font = '12px system-ui'; ctx.fillText(D.teach, pad + 10, pad + 37);
      ctx.fillStyle = '#b9b1ab'; ctx.fillText(`Ball ${Math.min(dr.n + 1, C.drillBalls)} of ${C.drillBalls} · ${dr.ok} good${best != null ? ` · best ${best}` : ''}`, pad + 10, pad + 55);
      dr.results.forEach((g, i) => { ctx.fillStyle = g ? '#3be37a' : '#ff6b5a'; ctx.beginPath(); ctx.arc(pad + tw - 14 - (C.drillBalls - 1 - i) * 11, pad + 51, 4, 0, Math.PI * 2); ctx.fill(); });
    } else if (G.stats) {
      const P = G.stats.practice; ctx.fillStyle = 'rgba(10,8,5,0.82)'; ctx.fillRect(pad, pad, 250, 46); ctx.fillStyle = '#F2EBE8'; ctx.font = '600 13px system-ui';
      ctx.fillText(`PRACTICE · ${P.good}/${P.n} in · streak ${P.streak} (best ${P.best})`, pad + 10, pad + 19); ctx.fillStyle = '#b9b1ab'; ctx.font = '12px system-ui'; ctx.fillText('Feed: ' + (S.feedKind || '-'), pad + 10, pad + 37);
    }
    // context, top right
    const sf = S.sf; ctx.font = '12px system-ui'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(242,235,232,0.8)';
    if (W >= 760) { ctx.fillText(`${sf.label}, ${sf.city} · ${oppName()} · ${S.kit.name}`, W - pad, pad + 56);
      ctx.fillText(`Cam: ${CAMS[G.cam].name} (C) · helper ${S.guides.label}${G.cur.mode === 'daily' ? ' · Daily #' + G.cur.daily.no + (G.cur.daily.practice ? ' practice' : '') : ''}${G.slow ? ' · SLOW-MO' : ''}`, W - pad, pad + 72); }
    ctx.textAlign = 'left';
    // feedback (Scout's last swing) and calls (FAULT / OUT / ACE)
    const now = S.tick;
    if (S.fb && now - S.fb.tick < 1.8 * HZ) { const t = S.fb.text, col = t === 'PERFECT' ? '#3be37a' : t === 'FRAME' || t === 'MISSED' || t === 'TOO LATE' ? '#ff6b5a' : '#ffd166';
      ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.font = '700 22px system-ui'; ctx.fillText(t, W / 2, pad + 30); ctx.fillStyle = '#F2EBE8'; ctx.font = '13px system-ui'; ctx.fillText(S.fb.sub, W / 2, pad + 50); ctx.textAlign = 'left'; }
    if (S.call && now - S.call.tick < 1.6 * HZ && !G.drillDone) { ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.75)'; ctx.fillRect(W / 2 - 150, H * 0.36 - 34, 300, 58); ctx.fillStyle = S.result && S.result.winner === 'H' ? '#3be37a' : '#F2EBE8';
      ctx.font = '700 26px system-ui'; ctx.fillText(S.call.text, W / 2, H * 0.36); ctx.font = '12px system-ui'; ctx.fillStyle = '#b9b1ab'; ctx.fillText(S.call.sub || '', W / 2, H * 0.36 + 17); ctx.textAlign = 'left'; }
    if (G.banner && G.banner.text && performance.now() - G.banner.t < 1800) { ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = '700 30px system-ui'; ctx.fillText(G.banner.text, W / 2, H * 0.27); ctx.textAlign = 'left'; }
    // coach: the read before contact, then the review of Scout's shot (wrapped for phones; touch wording on touch screens)
    const Hh = S.pl.H, cmode = G.endsAnim ? 'none' : S.guides.coach;
    if ((cmode === 'full' || cmode === 'hints') && Hh.rec && Sim.footworkPhase(S, Hh)) coachPanel(Hh.rec.label, cmode === 'full' ? tw(Hh.rec.how) : '', W, H, '#FF5408');
    else if ((cmode === 'full' || cmode === 'hints') && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) {
      const second = S.serveNo === 2 || (S.drill && S.drill.check === 'kick'), t1 = second ? 'SECOND SERVE' : 'FIRST SERVE';
      const t2 = cmode !== 'full' ? '' : second ? tw('Press S for a kick serve: it clears the net high and has the biggest timing window') : S.phase === 'ready' ? tw('Hold A/D to walk along the baseline. Tap W for flat or S for kick, then toss') : tw('Tap A/D now for a slice (curves wide), then drag and release near the top');
      coachPanel(t1, t2, W, H, '#FF5408');
    } else if (S.coach && now - S.coach.tick < 2.2 * HZ) coachPanel('', tw('Coach: ' + S.coach.text), W, H, S.coach.text === 'Good read.' ? '#3be37a' : '#ffd166');
    // prompts
    ctx.textAlign = 'center'; ctx.font = '13px system-ui'; ctx.fillStyle = 'rgba(242,235,232,0.85)';
    let prompt = '';
    if (G.over) prompt = G.touch ? 'Match over' : 'Match over · Space for the menu';
    else if (S.phase === 'ready' && S.server === 'H') prompt = (S.serveNo === 2 ? 'Second serve · ' : '') + (G.touch ? 'Tap to toss' : 'Space or click to toss');
    else if (S.phase === 'toss' && S.server === 'H') prompt = (G.touch ? 'Swipe and let go near the top' : 'Drag and release near the top') + (S.pl.H.serveFoot ? '' : G.touch ? ' (flick the pad sideways now for a slice)' : ' (tap A/D now for a slice)');
    else if (G.drillDone) prompt = '';
    else if (S.phase === 'over' || S.phase === 'dead') prompt = G.practice ? '' : G.touch ? 'Tap for the next point' : 'Space or click for the next point';
    if (prompt && !G.endsAnim) ctx.fillText(prompt, W / 2, H - (G.touch ? 14 : 22));
    ctx.textAlign = 'left';
    // last shot readout
    if (S.lastShot && !G.touch) { const L = S.lastShot; ctx.font = '12px system-ui'; ctx.fillStyle = 'rgba(242,235,232,0.75)'; ctx.fillText(`${L.who === 'H' ? 'Scout' : oppName()}: ${Math.round(L.speed * 3.6)} km/h · ${L.rpm.toLocaleString('en')} rpm ${L.spin || ''} · ${L.kind}`, pad, H - 22); }
    if (G.over && G.match) { const st = G.stats; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.85)'; ctx.fillRect(W / 2 - 190, H * 0.42, 380, 92); ctx.fillStyle = '#F2EBE8'; ctx.font = '600 15px system-ui';
      ctx.fillText(G.match.sets.map(s => s.join('-')).join('  '), W / 2, H * 0.42 + 28); ctx.font = '12px system-ui'; ctx.fillStyle = '#b9b1ab';
      ctx.fillText(`Scout: ${st.H.winners} winners, ${st.H.errors} errors, ${st.H.aces} aces, ${st.H.df} double faults`, W / 2, H * 0.42 + 52);
      ctx.fillText(`${oppName()}: ${st.O.winners} winners, ${st.O.errors} errors, ${st.O.aces} aces, ${st.O.df} double faults`, W / 2, H * 0.42 + 70); ctx.textAlign = 'left'; }
    if (G.drillDone) {
      const dr = G.drill, st = starsFor(dr.ok), best = drillBest()[G.drillId];
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,8,5,0.9)'; ctx.fillRect(W / 2 - 200, H * 0.36, 400, 120);
      ctx.fillStyle = '#FF5408'; ctx.font = '700 22px system-ui'; ctx.fillText(`${dr.ok} of ${C.drillBalls} good`, W / 2, H * 0.36 + 34);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W / 2 - 28 + i * 28, H * 0.36 + 58, 9, 0, Math.PI * 2); if (i < st) { ctx.fillStyle = '#ffd166'; ctx.fill(); } else { ctx.strokeStyle = '#6f6660'; ctx.lineWidth = 2; ctx.stroke(); } }
      ctx.fillStyle = '#b9b1ab'; ctx.font = '12px system-ui'; ctx.fillText(`${st} of 3 stars (5, 7 and 9 good) · best ${best}/${C.drillBalls}`, W / 2, H * 0.36 + 88);
      ctx.fillStyle = '#F2EBE8'; ctx.fillText('Space or click: go again · Esc: menu', W / 2, H * 0.36 + 108); ctx.textAlign = 'left';
    }
    if (G.debug) debugPanel(S, W, H);
  }
  // keyboard words become thumb-pad words on touch screens
  function tw(t) {
    if (!G.touch) return t;
    return t.replace(/press S/gi, 'pull the pad down').replace(/press W/gi, 'push the pad up').replace(/Tap W for flat or S for kick/g, 'Flick the pad up for flat or down for kick')
      .replace(/Hold A\/D to walk/g, 'Push the pad sideways to walk').replace(/tap A\/D/gi, 'flick the pad sideways').replace(/Tap A\/D/g, 'Flick the pad sideways').replace(/\(S\)/g, '(pad down)').replace(/\(W\)/g, '(pad up)').replace(/drag/g, 'swipe');
  }
  // a centred panel above the bottom edge, wrapped to the screen width
  function coachPanel(t1, t2, W, H, col) {
    const maxW = Math.min(W - 24, 640); ctx.font = '13px system-ui';
    const lines = []; if (t2) { let cur = ''; for (const w of t2.split(' ')) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW - 24 && cur) { lines.push(cur); cur = w; } else cur = tst; } if (cur) lines.push(cur); }
    ctx.font = '600 14px system-ui'; const w1 = t1 ? ctx.measureText(t1).width : 0; ctx.font = '13px system-ui';
    const bw = Math.min(maxW, Math.max(w1, ...lines.map(l => ctx.measureText(l).width)) + 28), bh = (t1 ? 22 : 6) + lines.length * 17 + 6, y0 = H - (G.touch ? 150 : 50) - bh;
    ctx.fillStyle = 'rgba(10,8,5,0.8)'; ctx.fillRect(W / 2 - bw / 2, y0, bw, bh); ctx.textAlign = 'center';
    if (t1) { ctx.fillStyle = col; ctx.font = '600 14px system-ui'; ctx.fillText(t1, W / 2, y0 + 18); }
    ctx.font = '13px system-ui'; ctx.fillStyle = t1 ? '#F2EBE8' : col; lines.forEach((l, k) => ctx.fillText(l, W / 2, y0 + (t1 ? 22 : 6) + 13 + k * 17)); ctx.textAlign = 'left';
  }
  function debugPanel(S, W, H) {
    const B = S.ball, Hh = S.pl.H, O = S.pl.O, lines = [
      `tick ${S.tick} · phase ${S.phase} · serve ${S.serveNo} ${S.side} · last ${S.lastHitter} · bounces ${S.bounces}`,
      B ? `ball x ${B.x.toFixed(2)} y ${B.y.toFixed(2)} z ${B.z.toFixed(2)} · v ${(Math.hypot(B.vx, B.vy, B.vz) * 3.6).toFixed(0)} km/h · spin ${Math.round(Math.hypot(B.wx, B.wy, B.wz) / Ph.RPM)} rpm` : 'ball -',
      `Scout x ${Hh.x.toFixed(2)} y ${Hh.y.toFixed(2)} · plan ${Hh.plan ? `t+${Hh.plan.tick - S.tick} z ${Hh.plan.cz.toFixed(2)} ${Hh.plan.fore ? 'FH' : 'BH'}${Hh.plan.volley ? ' volley' : ''} ${Hh.plan.ok ? '' : 'STRETCH'}` : '-'}`,
      `Opp x ${O.x.toFixed(2)} y ${O.y.toFixed(2)} · plan ${O.plan ? `t+${O.plan.tick - S.tick} ${O.swing && O.swing.ai ? O.swing.ai.kind + ' diff ' + O.swing.ai.diff.toFixed(2) : ''}` : '-'}`,
      `kit ${S.kit.name} · ${S.kit.stringsName} ${S.kit.tension} lb: power point ${(S.kit.bestU * 100).toFixed(1)} cm · e_A ${S.kit.eAmax.toFixed(3)} · swing ${S.kit.vSwing.toFixed(1)} m/s` + (S.lastShot && S.lastShot.u != null ? ` · last impact u ${(S.lastShot.u * 100).toFixed(1)} v ${(S.lastShot.v * 100).toFixed(1)} cm e_A ${S.lastShot.eA.toFixed(3)}` : '')
    ];
    ctx.fillStyle = 'rgba(10,8,5,0.8)'; ctx.fillRect(14, H - 130, 560, 96); ctx.fillStyle = '#cfe'; ctx.font = '11px ui-monospace, Menlo, monospace';
    lines.forEach((l, i) => ctx.fillText(l, 22, H - 112 + i * 17));
  }

  // ---------- sound and effects from the sim's events ----------
  function processFx(S, now) {
    const A = G.audio, surf = G.cur.surface;
    for (const e of S.fx) {
      if (e.id <= G.lastFx) continue; G.lastFx = e.id;
      switch (e.t) {
        case 'strike': {
          if (A) A.strike(e.v, e.sweet, e.frame, e.kind);
          if (e.who === 'H' && G.touch && navigator.vibrate) try { navigator.vibrate(e.frame ? 30 : e.sweet ? 12 : 18); } catch (err) { /* no haptics */ } // Android; iOS has no web vibration
          if (e.kind === 'smash' || e.v > 40) G.vis.shake = Math.max(G.vis.shake, 0.05); else if (e.frame) G.vis.shake = Math.max(G.vis.shake, 0.03);
          const other = e.who === 'H' ? 'O' : 'H', P = S.pl[other]; if (Math.hypot(P.vx, P.vy) < 1.5) G.vis[other].hopT = now; // split step
          if (!e.serve) { G.rally++; if (A) A.crowd(Math.min(1, G.rally / 12)); } break;
        }
        case 'bounce': {
          if (A) A.bounce(e.v, surf); G.vis.squash = now;
          const B = S.ball, ang = B ? Math.atan2(B.vy, B.vx) : 0;
          if (surf === 'clay') { G.vis.marks.push({ x: e.x, y: e.y, ang }); for (let i = 0; i < 8; i++) G.vis.parts.push({ x: e.x, y: e.y, z: 0.03, vx: (Math.random() - 0.5) * 1.2 + (B ? B.vx * 0.05 : 0), vy: (Math.random() - 0.5) * 1.2 + (B ? B.vy * 0.05 : 0), vz: 0.4 + Math.random() * 0.8, life: 0.6, max: 0.6, col: '200,140,100', r: 0.05 }); }
          else if (surf === 'grass') for (let i = 0; i < 4; i++) G.vis.parts.push({ x: e.x, y: e.y, z: 0.03, vx: (Math.random() - 0.5), vy: (Math.random() - 0.5), vz: 0.6 + Math.random() * 0.6, life: 0.4, max: 0.4, col: '120,190,90', r: 0.03 });
          break;
        }
        case 'net': if (A) A.net(e.v); G.vis.net = { x0: e.x, t0: now, amp: Math.min(0.25, e.v / 60), dir: S.lastHitter === 'O' ? -1 : 1 }; if (A && e.v > 15) A.ooh(0.8); break;
        case 'cord': if (A) A.cord(); G.vis.net = { x0: e.x, t0: now, amp: 0.06, dir: S.lastHitter === 'O' ? -1 : 1 }; break;
        case 'fence': if (A) A.fence(e.v); G.vis.shake = Math.max(G.vis.shake, 0.015); break;
        case 'toss': if (A) A.toss(); break;
        case 'dive': if (A) { A.squeak(surf, 1); setTimeout(() => A.thud(), 250); } break;
        case 'fault': if (A) A.call('fault'); break;
        case 'let': if (A) A.ooh(0.5); break;
        case 'point': {
          const big = e.how === 'winner' || e.how === 'ace' || e.how === 'service winner' || e.how === 'good';
          if (A) { if (e.how === 'out') A.call('out'); A.applause(Math.min(1, (big ? 0.55 : 0.2) + e.shots / 25)); A.crowd(0.1); }
          G.vis.mood[e.winner] = { v: 1, t0: now, how: e.how }; G.vis.mood[e.winner === 'H' ? 'O' : 'H'] = { v: -1, t0: now, how: e.how }; G.rally = 0; break;
        }
      }
    }
  }
  // springs and particles (presentation time, not sim time)
  function updateVis(S, dt, ov) {
    for (const who of ['H', 'O']) {
      const P = ov && ov[who] ? { ...S.pl[who], ...ov[who] } : S.pl[who], vis = G.vis[who], sp = Math.hypot(P.vx, P.vy);
      vis.ph += sp * dt * 2.6;
      const acc = Math.hypot(P.vx - vis.pv[0], P.vy - vis.pv[1]) / Math.max(dt, 1e-3); vis.pv = [P.vx, P.vy];
      if (G.audio && acc > 14 && sp > 1.5 && !ov) G.audio.squeak(G.cur.surface, Math.min(1, acc / 30));
      const mood = G.vis.mood[who], mt = mood ? (performance.now() - mood.t0) / 1000 : 9, vlat = P.vx * P.f;
      vis.ears.forEach((E, i) => { const s1 = i ? 1 : -1; let target = -Math.max(-0.5, Math.min(0.5, vlat * 0.09)) + Math.sin(vis.ph * 2) * 0.1 * Math.min(1, sp / 5);
        if (mood && mood.v < 0 && mt < 1.6) target = s1 * 1.25; // ears droop after a lost point
        E.v += (-(E.a - target) * 70 - E.v * 8) * dt; E.a += E.v * dt; });
    }
    for (const q of G.vis.parts) { q.vz -= 2.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); q.life -= dt; }
    G.vis.parts = G.vis.parts.filter(q => q.life > 0);
    G.vis.shake *= Math.exp(-dt * 8);
  }
  // change of ends: both players walk round the net post while the camera swings 180 degrees
  function walkPos(start, end, lane, t) {
    const sy = Math.sign(start.y) || -1, pts = [start, { x: lane, y: sy * 1.4 }, { x: lane, y: -sy * 1.4 }, end];
    const seg = [], k = Math.max(0, Math.min(1, (t - 0.05) / 0.85)), e = k * k * (3 - 2 * k); let tot = 0;
    for (let i = 1; i < 4; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); tot += l; }
    let d = e * tot, i = 0; while (i < 2 && d > seg[i]) { d -= seg[i]; i++; }
    const a = pts[i], b = pts[i + 1], u = seg[i] ? Math.min(1, d / seg[i]) : 1, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, moving = k > 0 && k < 1 ? 2.2 : 0;
    return { x: a.x + dx * u, y: a.y + dy * u, vx: dx / l * moving, vy: dy / l * moving, f: dy >= 0 ? 1 : -1 };
  }

  // ---------- frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
    const S = G.S;
    let walk = null;
    if (G.endsAnim && S) { const EA = G.endsAnim, t = (now - EA.t0) / EA.dur;
      if (t >= 1) { G.ends ^= 1; G.endsAnim = null; G.orbit = 0; }
      else { const k = Math.max(0, Math.min(1, (t - 0.1) / 0.8)); G.orbit = Math.PI * k * k * (3 - 2 * k);
        walk = { H: walkPos(EA.H0, { x: -S.pl.H.x, y: -S.pl.H.y }, 6.3, t), O: walkPos(EA.O0, { x: -S.pl.O.x, y: -S.pl.O.y }, 5.5, t) };
        G.banner = { t: now, text: 'Change of ends' }; } }
    if (S && G.attract && G.paused) { // demo rally behind the menu
      G.acc += dt; let n = 0; while (G.acc >= 1 / HZ && n < 48) { for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 18, read: true })) Sim.input(S, e); Sim.step(S); G.acc -= 1 / HZ; n++; }
      if (S.phase === 'over') newPoint();
    }
    if (S && !G.paused && !G.endsAnim) {
      G.acc += dt * (G.slow ? 0.25 : 1); let n = 0;
      while (G.acc >= 1 / HZ && n < 48) {
        while (G.queue.length) { const ev = G.queue.shift(); if (ranked()) G.inputs.push({ tick: S.tick, point: G.pointNo, ...ev }); Sim.input(S, ev); } // the input log for a later replay check
        if (G.demo) for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 12 })) Sim.input(S, e);
        Sim.step(S); G.acc -= 1 / HZ; n++;
        if (S.ball && S.tick % 3 === 0 && (S.phase === 'play' || S.phase === 'dead')) { G.trail.push([S.ball.x, S.ball.y, S.ball.z]); if (G.trail.length > 26) G.trail.shift(); }
        if (S.result && !G.scored) onResult();
      }
      if (S.phase === 'over' && !G.over && !G.drillDone) { if (!G.nextAt) G.nextAt = now + (G.practice || G.demo ? 300 : 900); else if (now >= G.nextAt) advance(); }
    }
    const use3d = G.r3 && window.SmashR3 && window.SmashR3.ready;
    if (use3d) ctx.clearRect(0, 0, W, H);
    else { const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#15161c'); sky.addColorStop(1, '#2a2622'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H); }
    $('gl').style.display = use3d ? '' : 'none';
    if (G.r3 && window.SmashR3 && window.SmashR3.failed && !G.r3Told) { G.r3Told = true; toast('3D graphics did not load, so the game runs in 2D. Reload the page to try again.', 6000); }
    if (!S) return;
    if (!G.paused || G.attract) { if (!G.attract) processFx(S, now); else G.lastFx = S.fxN || 0; updateVis(S, dt, walk); }
    setCam(W, H); updatePath(S);
    if (use3d) { // three.js draws the world; this canvas keeps the overlays, on the same camera
      let score = '';
      if (G.match) { const L = Sc.label(G.match, ['SCOUT', oppName()]), nm = oppName().split(' ').pop().toUpperCase(); score = G.match.fmt.tiebreakOnly ? `SCOUT ${G.match.points[0]} : ${G.match.points[1]} ${nm}` : `SCOUT ${L.games[0]}  ${L.pts[0] || '-'} : ${L.pts[1] || '-'}  ${L.games[1]} ${nm}`; }
      window.SmashR3.render({ S, G, W, H, dt, now, walk, surface: G.cur.surface, score, cam: { p: V.p, t: V.t, up: V.up, fov: V.fov } });
      if (G.cur.surface !== 'clay') for (const e of S.log.filter(e => e.type === 'bounce').slice(-3)) ellipseG(e.x, e.y, 0.06, 'rgba(255,255,255,0.35)');
      if (!walk && !G.attract) { drawGuides(S); drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', null, true); }
      if (!G.attract && menuHidden()) { drawAim(S); hud(S, W, H); TP.draw(ctx, W, H); } // the menu and result screens sit on a clean court
      return;
    }
    drawProps(S, now);
    drawCourt(S.sf);
    for (const m of G.vis.marks) { const P = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, lx = Math.cos(a) * 0.1, ly = Math.sin(a) * 0.045; P.push([m.x + lx * Math.cos(m.ang) - ly * Math.sin(m.ang), m.y + lx * Math.sin(m.ang) + ly * Math.cos(m.ang), 0.002]); } poly(P, 'rgba(120,60,35,0.55)'); }
    for (const q of G.vis.parts) { const pp = proj(q.x, q.y, q.z); if (pp) { ctx.fillStyle = `rgba(${q.col},${(q.life / q.max * 0.8).toFixed(2)})`; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], q.r)), 0, 7); ctx.fill(); } }
    // Hawk-Eye style marks of recent bounces
    if (G.cur.surface !== 'clay') for (const e of S.log.filter(e => e.type === 'bounce').slice(-3)) ellipseG(e.x, e.y, 0.06, 'rgba(255,255,255,0.35)');
    if (!walk && !G.attract) drawGuides(S);
    // painter's order by camera depth (far first)
    const Op = walk ? walk.O : S.pl.O, Hp = walk ? walk.H : S.pl.H;
    const items = [{ p: [0, 0, 0.5], d: () => drawNet() }, { p: [Op.x, Op.y, 1], d: () => drawPlayer(S.pl.O, S, '#d9d0c7', '#3a322c', '', walk && walk.O) }, { p: [Hp.x, Hp.y, 1], d: () => drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', walk && walk.H) }];
    if (S.ball && !walk) items.push({ p: [S.ball.x, S.ball.y, S.ball.z], d: () => drawBall(S.ball) });
    const depth = it => { const q = it.p, dx = q[0] - V.p[0], dy = q[1] - V.p[1], dz = q[2] - V.p[2]; return dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; };
    items.sort((a, b) => depth(b) - depth(a));
    for (const it of items) it.d();
    if (!G.attract && menuHidden()) { drawAim(S); hud(S, W, H); TP.draw(ctx, W, H); } // the menu and result screens sit on a clean court
  }

  function startAttract() {
    const P = MMG.today('smash'); G.attract = true; G.cur = { mode: 'attract', opp: P.opp, surface: P.surface, format: 'set', drill: '', daily: null };
    G.practice = false; G.drillId = null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.match = null; G.baseSeed = P.seed ^ 0x5f3759df; G.pointNo = 0; G.stats = null; newPoint();
  }
  buildMenu();
  if (url.has('play')) startMatch(); else { startAttract(); openMenu(); }
  requestAnimationFrame(frame);
  window.__smash = G; G.api = { newPoint, onResult, restartDrill, startMatch }; // debug hooks for scripted checks
})();
