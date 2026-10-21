// Scout Sixes: the menus. The MM Studios core draws the title, daily result and board screens (core/CORE.md); this file adds the
// Sixes screens (team sheet, practice, best innings, settings, how to bat, pause, the innings scorecard) and runs the daily.
// main.js talks to it through window.createScoutMenu (the same interface as the live build's menu): isBlocking(), showResult(), pause().
(function () {
  const MM = window.MMStudios, MMG = window.MMStudiosGames, UI = window.MMStudiosUI;
  const DOT = ' · ', esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const overs = n => `${Math.floor(n / 6)}.${n % 6}`;
  // helper levels: difficulty, not features (as Smash). Each maps onto the sim's tier assists, input help and guides.
  const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' };
  const HELPER_NOTE = { Coach: 'Big timing window, the line and length guides, the shot preview, let-offs for the worst mistakes.', Hints: 'A wide timing window, guides and the shot preview.',
    Light: 'Close to the real timing window. The guide shows only the contact zone after the bounce.', Off: 'Pure physics. No guides, no preview.' };
  const PLACES = { kolkata: { label: 'Kolkata', format: 'T20' }, nw8: { label: 'London NW8', format: 'Test' }, mcg: { label: 'Melbourne', format: 'Test' } };
  const ATTACKS = [['quick', 'offspin'], ['express', 'legspin'], ['trundler', 'quick'], ['quick', 'legspin'], ['express', 'offspin']];
  const API = MM.connect({ base: window.SIXES_API === undefined ? false : window.SIXES_API }); // the static build has no API: every daily rule runs on the device
  const store = MM.serverStore({ game: 'sixes', conn: API });
  try { API.social.acceptLinks().catch(() => {}); } catch (e) {}

  // today's daily: the registry's pick when it names a ground and an attack, else the same maths here (one puzzle per UTC day)
  function today() {
    const T = MMG.today('sixes'); if (T.ground && T.attack) return T;
    const P = MM.daily('sixes').pick(T.key), ground = ['kolkata', 'nw8', 'mcg'][P.h % 3], attack = ATTACKS[(P.h >>> 8) % ATTACKS.length];
    return Object.assign({}, T, { ground, attack, seed: P.seed, context: PLACES[ground].label + ' ' + PLACES[ground].format });
  }
  const bowlerName = (C, id, ground) => (window.__bowlerPun ? window.__bowlerPun(id, ground) : (C.bowlers[id] || {}).name || id);

  window.createScoutMenu = function (o) {
    const { getC, getG, onStart, onResume, onSettings } = o, ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
    const root = document.getElementById('menu'), $ = id => document.getElementById(id);
    const st = { screen: 'title', mode: 'daily', helper: ls('ss_helper') || 'Hints', ground: ls('ss_venue') || 'mcg', tier: ls('ss_tier') || 'advanced', bat: ls('ss_bat') || 'hopaburra', back: 'title', last: null };
    if (!PLACES[st.ground]) st.ground = 'mcg';
    if (!HELPERS[st.helper]) st.helper = 'Hints';
    const screens = ['title', 'board', 'result', 'team', 'practice', 'history', 'settings', 'howto', 'pause'];
    function go(name) {
      st.screen = name; root.classList.toggle('hide', name === 'play');
      for (const s of screens) { const e = $('s-' + s); if (e) e.classList.toggle('on', s === name); }
      document.body.classList.toggle('menu-on', name !== 'play');
      if (name === 'title') drawTitle(); else if (name === 'board') drawBoard(); else if (name === 'team') drawTeam(); else if (name === 'practice') drawPractice();
      else if (name === 'history') drawHistory(); else if (name === 'settings') drawSettings(); else if (name === 'howto') drawHowto();
      root.scrollTop = 0; if (window.__sixesAttract) window.__sixesAttract(name !== 'play' && name !== 'pause');
    }
    // ---- title (core) ----
    function drawTitle() {
      const T = today(), C = getC();
      UI.title($('titleMount'), { game: 'sixes', store, conn: API, logo: { src: 'assets/ui/logo/logo-a-transparent-light.svg', alt: 'Scout Sixes' },
        onPlay: startDaily, onBoard: () => go('board'),
        newTo: ls('ss_tut_prompt') ? null : { text: 'The tutorial walks you through every shot in the nets.', label: 'Start the tutorial', onClick: () => { ls('ss_tut_prompt', '1'); startTutorial(); } },
        secondary: [{ label: 'Nets', onClick: () => go('practice') }, { label: 'Boards', onClick: () => go('board') }, { label: 'Team sheet', onClick: () => go('team') }],
        links: [{ label: 'How to bat', onClick: () => { st.back = 'title'; go('howto'); } }, { label: 'Best innings', onClick: () => go('history') }, { label: 'Shot Lab', onClick: () => { location.href = 'lab.html'; } }, { label: 'Settings', onClick: () => { st.back = 'title'; go('settings'); } }] });
      $('todayLine').textContent = `${T.context || ''}${DOT}${T.attack.map(b => bowlerName(C, b, T.ground)).join(' and ')}`;
      $('helperRow').innerHTML = Object.keys(HELPERS).map(h => `<button class="mms-tab${h === st.helper ? ' on' : ''}" data-helper="${h}" aria-pressed="${h === st.helper}">${h}</button>`).join('');
      $('helperNote').textContent = HELPER_NOTE[st.helper] + ` Your helper sets your board: ${st.helper === 'Light' || st.helper === 'Off' ? 'Pro' : 'Assisted'}.`;
      $('resume').style.display = st.canResume ? '' : 'none';
    }
    root.addEventListener('click', e => { const h = e.target.closest('[data-helper]'); if (h) { st.helper = h.dataset.helper; ls('ss_helper', st.helper); drawTitle(); } });
    // ---- the daily: the store decides ranked (the first attempt that starts) or practice ----
    async function startDaily() {
      const T = today(), { ranked } = await store.start(T.key);
      st.mode = 'daily'; st.last = { mode: 'daily', T, ranked };
      begin({ mode: 'daily', venue: T.ground, attack: T.attack, helper: st.helper, bat: st.bat, daily: { key: T.key, no: T.no, seed: T.seed, practice: !ranked } });
    }
    function begin(payload) { st.canResume = true; go('play'); onStart(Object.assign({ tier: HELPERS[payload.helper || st.helper] }, payload)); }
    function startTutorial() { st.mode = 'nets'; begin({ mode: 'nets', venue: 'nets', helper: 'Coach', bat: st.bat, keepTutorial: true }); setTimeout(() => window.__tutorial && window.__tutorial.open(), 0); }
    // ---- boards (core) ----
    function drawBoard() { UI.board($('boardMount'), { conn: API, game: 'sixes' }); $('boardReplay').style.display = store.record(today().key) ? '' : 'none'; }
    $('boardReplay').onclick = startDaily;
    // ---- team sheet: a free innings on any ground, against any attack, with any bat ----
    function drawTeam() {
      const C = getC(), tiers = C.tiers;
      $('teamGround').innerHTML = Object.entries(PLACES).map(([k, p]) => `<option value="${k}" ${k === st.ground ? 'selected' : ''}>${p.label}${DOT}${p.format}</option>`).join('');
      $('teamTier').innerHTML = Object.entries(tiers).map(([k, t]) => `<option value="${k}" ${k === st.tier ? 'selected' : ''}>${esc(t.label)}: ${t.bowlers.map(b => esc(bowlerName(C, b, st.ground))).join(' and ')}</option>`).join('');
      $('teamBat').innerHTML = Object.entries(C.bats).map(([k, b]) => `<option value="${k}" ${k === st.bat ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
      $('teamHelper').innerHTML = Object.keys(HELPERS).map(h => `<option ${h === st.helper ? 'selected' : ''}>${h}</option>`).join('');
      const B = C.bats[st.bat]; $('batNote').innerHTML = `${esc(B.blurb)}<div class="specs">${B.mass.toFixed(2)} kg${DOT}balance ${Math.round(B.balance * 100)} cm${DOT}middle ${Math.round(B.sweetPos * 100)} cm up${DOT}${B.edgeMm} mm edges${DOT}COR ${B.cor.toFixed(2)}</div>`;
      const hero = $('batHero'); hero.innerHTML = ''; if (window.SixesKit && window.SixesKit.batHeroCanvas) try { hero.append(window.SixesKit.batHeroCanvas(st.bat, 100, 158)); } catch (e) {}
      $('teamNote').textContent = HELPER_NOTE[st.helper] + ' Free innings count only in your best innings, never on a board.';
    }
    for (const [id, k] of [['teamGround', 'ground'], ['teamTier', 'tier'], ['teamBat', 'bat'], ['teamHelper', 'helper']]) $(id).addEventListener('change', e => { st[k] = e.target.value; ls(k === 'ground' ? 'ss_venue' : 'ss_' + k, st[k]); if (k === 'ground' && o.onVenuePreview) o.onVenuePreview(st[k]); drawTeam(); });
    $('teamGo').onclick = () => { st.mode = 'innings'; st.last = { mode: 'innings' }; begin({ mode: 'innings', venue: st.ground, attack: getC().tiers[st.tier].bowlers, helper: st.helper, bat: st.bat }); };
    // ---- practice: the nets (drills live in the nets panel), the tutorial, drill stars ----
    function drawPractice() {
      const drills = (window.SixesUI && window.SixesUI.drills) || [], best = drillBest();
      $('drillList').innerHTML = [['nets', 'Free nets', 'pick the bowler, the line and the length']].concat([['tutorial', 'Tutorial', 'every shot, one lesson at a time']])
        .concat(drills.map(d => [d.id, d.name, best[d.id] != null ? `best ${best[d.id]}/10${DOT}${stars(best[d.id])} of 3 stars` : 'not played']))
        .map(([k, l, r]) => `<button class="mms-btn mms-btn--block drill" data-drill="${k}"><span>${esc(l)}</span><span class="mms-small">${esc(r)}</span></button>`).join('');
    }
    $('drillList').addEventListener('click', e => { const b = e.target.closest('[data-drill]'); if (!b) return; const k = b.dataset.drill; st.mode = 'nets';
      if (k === 'tutorial') return startTutorial();
      try { const n = JSON.parse(ls('ss_nets') || '{}'); if (k === 'nets') n.mode = 'random'; else { n.mode = 'drill'; n.drill = k; } ls('ss_nets', JSON.stringify(n)); } catch (e2) {}
      begin({ mode: 'nets', venue: 'nets', helper: st.helper, bat: st.bat, drill: k === 'nets' ? null : k }); });
    const drillBest = () => { try { return JSON.parse(ls('ss_drill_best') || '{}'); } catch (e) { return {}; } };
    const stars = n => (n >= 9 ? 3 : n >= 7 ? 2 : n >= 5 ? 1 : 0);
    // ---- best innings and the daily history on this device ----
    function drawHistory() {
      let B = []; try { B = JSON.parse(ls('ss_bests') || '[]'); } catch (e) {}
      $('bestTable').innerHTML = B.length ? B.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.day || '')}</td><td>${esc(r.mode === 'daily' ? 'Daily Field' : 'Free innings')}</td><td>${esc((PLACES[r.venue] || {}).label || '')}</td><td><b>${r.runs | 0}/${r.wkts | 0}</b></td></tr>`).join('') : '<tr><td class="mms-small">No innings yet. Walk out to bat to set your first score.</td></tr>';
      const H = store.history(12);
      $('dailyTable').innerHTML = H.length ? H.map(r => `<tr><td>#${r.no}</td><td>${esc(r.key)}</td><td>${esc(r.venueLabel || '')}</td><td><b>${r.runs}/${r.wkts}</b></td><td class="mms-small">${esc(r.helper || '')}</td></tr>`).join('') : '<tr><td class="mms-small">No Daily Field played yet.</td></tr>';
    }
    // ---- settings ----
    function drawSettings() {
      const s = getSettings();
      $('setScheme').value = s.scheme; $('setSens').value = s.sensitivity; $('setCam').value = s.camera; $('setSound').value = s.sound ? '1' : '0';
      for (const k of ['volMaster', 'volSfx', 'volCrowd', 'volCalls']) $('set_' + k).value = s[k];
      $('setGfx').value = ls('ss_gfx') === '2d' ? '2d' : '3d'; $('build').textContent = window.SS_VERSION || 'dev';
    }
    function getSettings() { return { scheme: ls('ss_scheme') || 'flick', sensitivity: +ls('ss_sens') || 1, camera: ls('ss_cam') || 'behind', sound: ls('ss_sound') !== '0',
      volMaster: +(ls('ss_vol_master') || 0.85), volSfx: +(ls('ss_vol_sfx') || 1), volCrowd: +(ls('ss_vol_crowd') || 0.55), volCalls: +(ls('ss_vol_calls') || 0.45), quality: ls('ss_quality') || 'med' }; }
    $('s-settings').addEventListener('change', e => { const t = e.target, id = t.id;
      if (id === 'setScheme') ls('ss_scheme', t.value); else if (id === 'setSens') ls('ss_sens', t.value); else if (id === 'setCam') ls('ss_cam', t.value); else if (id === 'setSound') ls('ss_sound', t.value);
      else if (id === 'setGfx') { ls('ss_gfx', t.value); UI.toast('Graphics change on the next load.'); }
      else if (id.startsWith('set_vol')) ls('ss_vol_' + id.slice(7).toLowerCase(), t.value);
      onSettings && onSettings(getSettings()); });
    $('copyFb').onclick = () => { const t = window.__ssFeedbackInfo ? window.__ssFeedbackInfo() : 'Scout Sixes ' + (window.SS_VERSION || ''); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => UI.toast('Copied. Paste it into your message.'), () => UI.toast('Copy is not available here.')); };
    // ---- how to bat ----
    function drawHowto() { const sc = window.SixesUI && window.SixesUI.shotCards; $('shotCards').innerHTML = sc ? sc() : ''; document.body.classList.toggle('touch', !!(window.__ctl && window.__ctl.isTouch && window.__ctl.isTouch())); }
    // ---- the innings result: the core card for the daily, the Sixes scorecard for every innings ----
    function scorecard(r, C, venue, attack) {
      const log = String(r.log || '').split(''), balls = log.length, f4 = log.filter(b => b === '4').length, f6 = log.filter(b => b === '6').length, dots = log.filter(b => b === '·').length;
      const inn = window.__scoutHUD && window.__scoutHUD.innings; if (inn && inn.backfill) inn.backfill(r.log, i => attack[i % attack.length]);
      const bat = inn && inn.batters ? inn.batters(C, venue).filter(b => b.b > 0 || b.id < 2) : [{ name: 'Scout', r: r.runs, b: balls, out: r.wkts ? 'out' : null, f4, f6 }];
      const bowl = inn && inn.bowlers ? inn.bowlers(C, venue) : [];
      const top = bat[0] || { r: 0 }, verdict = top.r >= 100 ? 'A ton.' : top.r >= 50 ? (top.out ? 'Fifty.' : 'Fifty, not out.') : top.out && top.r === 0 ? (top.b === 1 ? 'Golden duck.' : 'Out for a duck.') : r.wkts >= C.wickets ? 'All out.' : 'Innings complete.';
      let ov = ''; for (let i = 0; i * 6 < Math.max(balls, 1); i++) { const o6 = log.slice(i * 6, i * 6 + 6), sum = o6.reduce((a, b) => a + (+b || 0), 0);
        ov += `<div class="ov"><em>Over ${i + 1}</em>${o6.map(b => `<span class="b ${b === 'W' ? 'bw' : b === '4' ? 'b4' : b === '6' ? 'b6' : ''}">${b === '·' ? '•' : b}</span>`).join('')}<strong>${sum}${o6.length === 6 && sum === 0 ? DOT + 'maiden' : ''}</strong></div>`; }
      const P = PLACES[venue] || { label: 'Nets', format: 'Practice' };
      return `<section class="mms-plate sheet"><p class="mms-kicker">${esc(r.label)}${DOT}${esc(P.label)}${DOT}${esc(P.format)}</p><p class="mms-h2">${verdict}</p>
        <p class="total">${r.runs}/${r.wkts}<small> ${overs(balls)} ov</small></p>
        <div class="mms-stats"><div class="mms-stat"><b class="mms-num">${f4}</b><span>Fours</span></div><div class="mms-stat"><b class="mms-num">${f6}</b><span>Sixes</span></div><div class="mms-stat"><b class="mms-num">${dots}</b><span>Dots</span></div><div class="mms-stat"><b class="mms-num">${balls ? Math.round(r.runs / balls * 100) : 0}</b><span>Strike rate</span></div></div>
        <div class="rows">${bat.map(b => `<div class="row"><span>${esc(b.name)}${b.out ? '' : '*'}</span><span class="n">${b.r}</span><span class="b">${b.b}</span><span class="how">${b.out ? esc(b.out) : 'not out'}${b.f4 || b.f6 ? DOT + b.f4 + 'x4 ' + b.f6 + 'x6' : ''}</span></div>`).join('')}</div>
        ${bowl.length ? `<p class="mms-kicker">Bowling</p><div class="rows">${bowl.map(b => `<div class="row"><span>${esc(b.name)}</span><span class="n">${b.w}-${b.r}</span><span class="b">${overs(b.b)}</span></div>`).join('')}</div>` : ''}
        <p class="mms-kicker">Over by over</p>${ov}</section>`;
    }
    async function showResult(res) {
      const C = getC(), G = getG(), venue = G.venue, attack = G.attack || C.tiers[G.tier].bowlers, mode = G.mode || st.mode;
      const label = mode === 'daily' ? 'Daily Field' : 'Free innings', mount = $('resultMount'); mount.innerHTML = '';
      st.canResume = false;
      if (!G.dailyCur || !G.dailyCur.practice) try { const B = JSON.parse(ls('ss_bests') || '[]'); B.push({ runs: res.runs | 0, wkts: res.wkts | 0, balls: res.balls | 0, mode, venue, day: MM.dateKey() });
        B.sort((a, b) => b.runs - a.runs || a.wkts - b.wkts); ls('ss_bests', JSON.stringify(B.slice(0, 8))); } catch (e) {}
      if (mode === 'daily' && G.dailyCur) {
        const rec = G.dailyRecord(res), practice = !!G.dailyCur.practice;
        if (!practice) await store.save(rec, { inputs: G.inputs || [], clientVersion: 'sixes-' + (window.SS_VERSION || 'dev') });
        const box = document.createElement('div'); mount.append(box);
        UI.result(box, { game: 'sixes', rec, store, conn: API, practice, onBoard: () => go('board'), onAgain: startDaily, onHome: () => go('title') });
      }
      mount.insertAdjacentHTML('beforeend', scorecard(Object.assign({ label }, res), C, venue, attack));
      if (mode !== 'daily') mount.insertAdjacentHTML('beforeend', `<div class="mms-trio"><button class="mms-btn" data-r="again">Pad up again</button><button class="mms-btn" data-r="best">Best innings</button><button class="mms-btn" data-r="home">Menu</button></div>`);
      go('result');
    }
    $('resultMount').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; const k = b.dataset.r; if (k === 'again') $('teamGo').onclick(); else if (k === 'best') go('history'); else go('title'); });
    // ---- pause, back buttons, Escape ----
    root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go === 'back' ? st.back : b.dataset.go); });
    $('resume').onclick = () => { go('play'); onResume && onResume(); };
    $('pResume').onclick = () => { go('play'); onResume && onResume(); };
    $('pSettings').onclick = () => { st.back = 'pause'; go('settings'); }; $('pHowto').onclick = () => { st.back = 'pause'; go('howto'); };
    $('pQuit').onclick = () => { if (window.__tutorial && window.__tutorial.active()) window.__tutorial.close(); st.canResume = false; if (window.__sixesQuit) window.__sixesQuit(); go('title'); };
    $('pauseFab').onclick = () => pause();
    function pause() { if (st.screen === 'play') go('pause'); }
    addEventListener('keydown', e => { if (e.key !== 'Escape') return; e.preventDefault(); if (st.screen === 'play') pause(); else if (st.screen === 'pause') { go('play'); onResume && onResume(); } else if (st.screen !== 'title') go(st.screen === 'settings' || st.screen === 'howto' ? st.back : 'title'); });
    const Q = new URLSearchParams(location.search);
    const M = { go, pause, showResult, state: st, store, today, isBlocking: () => st.screen !== 'play', isPlaying: () => st.screen === 'play', setScreen: go, helperTier: h => HELPERS[h] };
    if (Q.has('play') || Q.has('demo') || Q.has('nomenu')) { st.screen = 'play'; root.classList.add('hide'); }
    else go(Q.get('screen') || 'title');
    return M;
  };
})();
