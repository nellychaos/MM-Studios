// Scout Smash greybox: renderer, input and match flow. The sim (sim.js) owns all rules and physics.
(function () {
  const C = window.SMASH_CFG, Ph = window.SmashPhysics, Sim = window.SmashSim, Sc = window.SmashScore, Stats = window.SmashStats;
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
  // access settings: reduce motion, larger text, high contrast. They live in the core (MMStudios.access, shared with Sixes and the hub)
  // and follow the device until the player picks one; a11y.js keeps the Smash HUD colours and the live-region words
  const A11Y = window.SmashA11y, HC = A11Y.HUD, ACC = window.MMStudios.access;
  const readAccess = () => { G.a11y = ACC.init(); };
  readAccess();
  if (window.matchMedia) for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-contrast: more)']) { const m = matchMedia(q); if (m.addEventListener) m.addEventListener('change', () => { readAccess(); if (curScreen() === 'settings') fillSettings(); }); }
  const newVis = () => ({ ph: 0, ears: [{ a: 0, v: 0 }, { a: 0, v: 0 }], hopT: -1e9, pv: [0, 0], trail: [] });
  G.vis.H = newVis(); G.vis.O = newVis();
  // static crowd for the stands (presentation only, so Math.random is fine)
  const crowdDots = []; for (let i = 0; i < 520; i++) crowdDots.push({ side: i % 2 ? 1 : -1, y: -16 + Math.random() * 32, u: Math.random(), col: ['#c9b8a6', '#8f7f73', '#d9634a', '#e6d9c6', '#5a6f8f', '#b88b5a', '#f2ebe8', '#7a9a6a'][i % 8], ph: Math.random() * 6 });
  const endDots = []; for (let i = 0; i < 260; i++) endDots.push({ end: i % 2 ? 1 : -1, x: -15 + Math.random() * 30, u: Math.random(), col: ['#c9b8a6', '#d9634a', '#e6d9c6', '#5a6f8f', '#f2ebe8'][i % 5], ph: Math.random() * 6 });
  G.cur = { opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format, mode: 'match', daily: null };
  const oppName = () => (G.practice ? C.opponents.machine.name : C.opponents[G.cur.opp].name);
  const castLine = o => (o && o.cast && o.cast.line) || ''; // the opponent's menu line (config.js cast, smash/CAST.md)
  // MM Studios core (core/CORE.md): the daily rules, device and server storage, boards and the shared screens.
  // On a static build with no API every rule runs on the device, and the boards say they are not in the build yet.
  const MM = window.MMStudios, MMG = window.MMStudiosGames, UI = window.MMStudiosUI, today = () => MM.dateKey(), CLIENT = 'smash-0.3';
  const conn = MM.connect({ base: C.api }), mstore = MM.serverStore({ game: 'smash', conn });
  conn.social.acceptLinks().catch(() => {}); // a friend or club link opened this page
  const ranked = () => G.cur.mode === 'daily' && !!G.cur.daily && !G.cur.daily.practice; // no slow motion, demo bots or debug panel
  // progression (PROGRESSION.md, progress.js): the Jumbo Ears Tour, achievements and Scout's locker, in the core progress store
  // (mms.progress.smash). Looks only: nothing here reaches the sim, and it never calls the daily store.
  const PR = window.SmashProgress, PROG = PR.open(window.MMStudiosProgress);
  G.scoutKit = PR.scoutKit(PROG);
  G.touch = false;
  G.r3 = store('sm_r3') !== '0' && !url.has('2d'); // 3D world when the renderer is ready; the 2D greybox otherwise
  const TP = window.SmashTouch.create(k => { Object.assign(G.keys, k); sendKeys(); }, dir => push({ type: 'dive', dir }));
  // the guided first match (tutorial.js, ONBOARDING.md): its own practice mode, so it never reaches the daily store
  const TUT = window.SmashTutorial.create({ C, Sim, Sc, touch: () => G.touch, // progress saves in the core storage, key mms.guide.smash
    restart: o => startMatch({ mode: 'guided', opp: o.opp === 'machine' ? 'dusty' : o.opp, surface: 'hard', format: 'shortset', practice: o.practice, scored: o.scored }),
    showDone: () => showTutDone(), setSlow: on => { G.slow = on; }, proj: (x, y, z) => proj(x, y, z), padHome: (W, H) => TP.home(W, H), hudRect: () => G.hudRect, match: () => G.match });
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) { G.touch = true; TP.enabled = true; document.body.classList.add('touch'); } // a phone starts in touch mode

  // ---------- menu ----------
  // Every screen uses the MM Studios classes (core/brand/mm-studios.css) plus the sm- parts in index.html. MENUS.md has the audit behind them.
  const esc = UI.esc, DOT = ' · ', plural = (n, w) => `${n} ${n === 1 ? w : w + 's'}`;
  const SVG = p => `<svg class="mms-icon" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', minus: '<path d="M6 12h12"/>', plus: '<path d="M12 6v12M6 12h12"/>',
    soundOn: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>', soundOff: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>' };
  const head = (kicker, title, extra) => `<header class="mms-head"><button class="mms-back" data-back aria-label="Back">${SVG(ICON.back)}</button><p class="mms-kicker">${esc(kicker)}</p>${extra || ''}<h1 class="mms-h1">${esc(title)}</h1></header>`;
  // a radio row on the paper list: title, meta and description on the left, a mark and the radio on the right
  const opt = (attr, val, on, t, m, d, right) => `<button class="mms-opt" role="radio" aria-checked="${on}" data-${attr}="${esc(val)}"><span class="mms-opt__t">${t}</span>${m ? `<span class="mms-opt__m">${m}</span>` : ''}${d ? `<span class="mms-opt__d">${d}</span>` : ''}<span class="mms-opt__r">${right || ''}<span class="mms-radio"></span></span></button>`;
  // a segmented choice (On/Off, 3D/2D, the helper): it looks like the core tabs but it is a radio group, since no panel changes
  const seg = (attr, items, cur, label) => `<div class="mms-tabs" role="radiogroup" aria-label="${esc(label)}">${items.map(([v, t]) => `<button class="mms-tab" role="radio" aria-checked="${v === cur}" data-${attr}="${v}">${esc(t)}</button>`).join('')}</div>`;
  // keyboard: one tab stop for each radio group and tab list, arrow keys move and pick (the ARIA pattern), Home and End jump
  function rove(root) {
    root.querySelectorAll('[role=radiogroup], [role=tablist]').forEach(g => { const items = [...g.querySelectorAll('[role=radio], [role=tab]')]; if (!items.length) return;
      const on = items.find(b => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true') || items[0];
      items.forEach(b => b.tabIndex = b === on ? 0 : -1); });
  }
  function roveKey(e) {
    const b = e.target.closest && e.target.closest('[role=radio], [role=tab]'), g = b && b.closest('[role=radiogroup], [role=tablist]'); if (!g) return;
    const items = [...g.querySelectorAll('[role=radio], [role=tab]')].filter(x => !x.disabled), i = items.indexOf(b), n = items.length;
    const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key]; if (j == null) return;
    e.preventDefault(); const t = items[(j + n) % n]; t.focus(); t.click();
  }
  // a re-render keeps the keyboard focus on the same control (the screens redraw after each pick)
  const focusKey = () => { const a = document.activeElement, d = a && a.closest && $('menu').contains(a) && [...a.attributes].find(x => x.name.startsWith('data-')); return d ? `[${d.name}="${CSS.escape(d.value)}"]` : null; };
  function refill(fn) { const k = focusKey(); fn(); rove($('menu')); const t = k && $('menu').querySelector('.screen.on ' + k); if (t) t.focus({ preventScroll: true }); }
  const stars = (n, big) => `<span class="mms-stars${big ? ' mms-stars--big' : ''}" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  function drillBest() { try { return JSON.parse(store('sm_drill_best') || '{}'); } catch (e) { return {}; } }
  const starsFor = n => C.drillStars.filter(t => n >= t).length;
  const drillKeys = Object.keys(C.drills);
  const TIERS = ['practice', 'beginner', 'intermediate', 'advanced', 'elite'];
  const surfName = k => `${C.surfaces[k].label}, ${C.surfaces[k].city}`;
  const helperKey = () => G.sel.guides || C.tiers[C.opponents[G.sel.opp].tier].guides;
  // the helper levels: what each one does, and which board a daily played at it goes on
  const DAILY_HELPER = 'intermediate'; // the daily's helper until the player picks one: Hints, with the timing ring (Nelson 2026-10-22)
  const HELPERS = [['', 'Match the opponent', 'In matches the level follows the opponent’s tier: Coach for a beginner, Off for the elite. The daily uses Hints.', ''],
    ['beginner', 'Coach', 'Big timing windows. Reads the ball and tells you the pattern.', 'Assisted board'],
    ['intermediate', 'Hints', 'Names the ball. Wide timing windows.', 'Assisted board'],
    ['advanced', 'Light', 'Reviews your shot. Near-real timing windows.', 'Pro board'],
    ['elite', 'Off', 'Real timing windows. No help.', 'Pro board']];
  const CAM_NOTE = ['High behind the baseline. The TV view.', 'Behind Scout. It moves with you.', 'Low behind the baseline.', 'From the side of the court.', 'Straight down. Good for the lines.'];
  const fmtNote = f => f.tiebreakOnly ? `One tiebreak, first to ${f.tbTo} by 2.` : f.bestOf > 1 ? `Best of ${f.bestOf} sets of ${f.games} games. Tiebreak at ${f.tiebreakAt}-${f.tiebreakAt}.` : `First to ${f.games} games by 2. Tiebreak at ${f.tiebreakAt}-${f.tiebreakAt}.`;
  if (!C.opponents[G.sel.opp] || C.opponents[G.sel.opp].machine) G.sel.opp = C.defaultOpponent; // the ball machine lives on Practice now

  // navigation: Back goes to the title, or to the pause sheet when the screen opened from it
  G.ret = null; G.step = 0;
  const curScreen = () => { const s = document.querySelector('#menu .screen.on'); return s ? s.id.replace(/^s-/, '') : ''; };
  function goBack() { const r = G.ret; G.ret = null; if (r === 'pause') pauseMenu(); else showScreen(r || 'title'); }
  function buildMenu() {
    $('menu').addEventListener('click', e => { const b = e.target.closest('[data-back]'); if (b && $('menu').contains(b)) goBack(); });
    $('boardReplay').onclick = () => startDaily();
    $('bMenu').onclick = () => pauseMenu();
    $('bCam').onclick = () => { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); toast('Camera: ' + CAMS[G.cam].name); };
    $('bSound').onclick = () => { if (!G.audio) return; G.audio.unlock(); setSound(!G.audio.enabled()); toast(G.audio.enabled() ? 'Sound on' : 'Sound off'); };
    $('helpTabs').addEventListener('click', e => { const t = e.target.closest('[data-help]'); if (t) helpMode(t.dataset.help); });
    $('menu').addEventListener('keydown', roveKey);
    soundIcon();
  }
  function setSound(on) { if (!G.audio) return; G.audio.setEnabled(on); store('sm_sound', on ? '1' : '0'); soundIcon(); }
  function soundIcon() { const on = !G.audio || G.audio.enabled(); $('bSound').innerHTML = SVG(on ? ICON.soundOn : ICON.soundOff); $('bSound').setAttribute('aria-pressed', String(on)); } // a toggle: the label stays "Sound", the pressed state says on or off
  // the screen-reader live region (index.html #sr): the score after each point, the calls, the drill balls
  let srT = 0;
  function announce(t) { const el = $('sr'); if (!el || !t) return; clearTimeout(srT); el.textContent = ''; srT = setTimeout(() => { el.textContent = t; }, 60); }
  function showScreen(name) {
    if (G.pauseSheet) { const s = G.pauseSheet; G.pauseSheet = null; s.close('nav'); }
    $('menu').classList.remove('hide'); $('hudb').classList.remove('on'); toastLift(false); TUT.layout(0, 0, 0, false);
    document.querySelectorAll('#menu .screen').forEach(el => el.classList.toggle('on', el.id === (name === 'result' ? 'result' : 's-' + name)));
    if (name === 'title') { G.ret = null; refreshTitle(); } else if (name === 'practice') fillPractice(); else if (name === 'stats') fillStats(); else if (name === 'settings') fillSettings(); else if (name === 'tour') fillTour();
    else if (name === 'setup') fillSetup(); else if (name === 'board') fillBoard(); else if (name === 'howto') { helpMode(G.helpMode || (G.touch ? 'touch' : 'keys')); TUT.fillHelp($('tutHelp'), esc); }
    $('menu').scrollTop = 0; rove($('menu'));
    const h = document.querySelector('#menu .screen.on h1, #menu .screen.on .mms-cta'); if (h && name !== 'title') { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function openMenu() { G.paused = true; showScreen('title'); }
  // leave a match or a result for the title, with the attract rally running behind it again
  function toTitle() { clearTimeout(G.resultT); clearTimeout(G.drillT); TUT.stop(); G.guided = false; startAttract(); openMenu(); }
  // the end of the guided first match: the daily card (the player's own tap starts the daily)
  function showTutDone() {
    G.paused = true; G.guided = false; G.slow = false;
    TUT.fillDone($('tutMount'), { esc, played: !!mstore.record(today()), onDaily: () => startDaily(), onDrills: () => { toTitle(); showScreen('practice'); }, onHome: () => toTitle() });
    showScreen('tutdone');
  }
  const menuHidden = () => $('menu').classList.contains('hide');
  // in a match the core toast sits above the prompt (and above the thumb pad on a touch screen); in the menus it goes back to the bottom
  const toastLift = on => { if (on) document.documentElement.style.setProperty('--mms-toast-bottom', G.touch ? '176px' : '64px'); else document.documentElement.style.removeProperty('--mms-toast-bottom'); };
  function hideMenu() { const a = document.activeElement; if (a && a.blur && $('menu').contains(a)) a.blur(); // no focus left on a hidden button, so Space is the toss
    $('menu').classList.add('hide'); $('hudb').classList.add('on'); G.paused = false; toastLift(true); }
  function refreshTitle() {
    const go = name => () => showScreen(name);
    UI.title($('titleMount'), { game: 'smash', store: mstore, conn, logo: { src: 'assets/ui/logo/logo-a-transparent-light.svg', alt: 'Scout Smash' },
      onPlay: startDaily, onBoard: go('board'),
      afterCard: (slot, { record, live }) => { if (record || live) return; // the helper decides today's board, so it sits by the daily
        const T = MMG.today('smash'), auto = DAILY_HELPER, cur = G.sel.guides || auto, pro = cur === 'advanced' || cur === 'elite';
        const line = castLine(C.opponents[T.opp]);
        slot.innerHTML = `${line ? `<p class="mms-p mms-small mms-ink-2" style="margin:0 0 8px 4px">“${esc(line)}”</p>` : ''}<section class="mms-plate" style="padding:12px"><div class="mms-spread" style="margin-bottom:8px"><span class="mms-kicker">Helper</span><span class="mms-tiny mms-ink-3">${pro ? 'Pro board' : 'Assisted board'}${G.sel.guides ? '' : DOT + 'Hints until you choose'}</span></div>${seg('dh', HELPERS.slice(1).map(([k, t]) => [k, t]), cur, 'Helper for the daily')}</section>`;
        slot.querySelectorAll('[data-dh]').forEach(b => b.onclick = () => { G.sel.guides = b.dataset.dh; store('sm_guides', G.sel.guides); G.dhFocus = performance.now(); refill(refreshTitle); }); rove(slot);
        // the core title redraws again when the server answers; keep the keyboard focus on the helper picker through that redraw
        if (performance.now() - (G.dhFocus || -1e9) < 3000 && document.activeElement === document.body) { const t = slot.querySelector('[aria-checked=true]'); if (t) setTimeout(() => t.focus({ preventScroll: true })); } },
      newTo: TUT.titleCard(mstore.history(30).length), // the guided first match, until it is done or the player has 3 dailies
      secondary: [{ label: tourLabel(), onClick: () => { G.tourTab = 'tour'; showScreen('tour'); } }, { label: 'Practice', onClick: go('practice') }, { label: 'Boards', onClick: go('board') }, { label: 'Kit and match', onClick: () => { G.step = 0; showScreen('setup'); } }],
      links: [{ label: 'How to play', onClick: go('howto') }, { label: 'Stats', onClick: go('stats') }, { label: 'Rally Lab', onClick: () => { location.href = 'lab.html'; } }, { label: 'Settings', onClick: go('settings') }] });
    awards(PROG.check('title', progCtx())); // a daily streak or drill stars can unlock things between visits
  }
  function fillBoard() {
    UI.board($('boardMount'), { conn, game: 'smash', inviteUrl: C.daily.shareUrl || undefined });
    $('boardReplay').style.display = mstore.record(today()) ? '' : 'none';
  }

  // the pause sheet (the Sixes "Paused" card): one orange action, settings and help, and a guarded way out of a ranked daily
  function pauseMenu() {
    if (!G.S || G.attract || G.over || G.resultShown || G.pauseSheet) return;
    G.paused = true; $('menu').classList.add('hide'); $('hudb').classList.remove('on'); TUT.layout(0, 0, 0, false);
    const M = G.match, L = M && Sc.label(M, ['Scout', oppName()]), isRanked = ranked();
    const where = G.guided ? TUT.where() : G.drillId ? `Drill: ${C.drills[G.drillId].label}${DOT}ball ${Math.min(G.drill.n + 1, C.drillBalls)} of ${C.drillBalls}` : G.practice ? 'Free practice' : G.cur.mode === 'daily' ? `Daily Tiebreak #${G.cur.daily.no}${DOT}${isRanked ? 'ranked' : 'practice'}` : `${C.formats[G.cur.format].label}`;
    const score = M ? (M.fmt.tiebreakOnly ? `${M.points[0]}-${M.points[1]}` : [...M.sets.map(s => s.join('-')), `${L.games[0]}-${L.games[1]}`].join(' ')) : '';
    G.pauseSheet = UI.sheet({ title: 'Paused', onClose: v => { G.pauseSheet = null; if (v !== 'nav' && v !== 'quit') hideMenu(); }, body: (b, close) => {
      b.innerHTML = `<p class="mms-p mms-small">${esc(where)}${M ? DOT + esc(`Scout ${score} ${oppName()}`) : ''}</p>
        <button class="mms-cta" data-resume>Resume</button>
        <div class="sm-duo"><button class="mms-btn" data-set>Settings</button><button class="mms-btn" data-help>How to play</button></div>
        <button class="mms-btn mms-btn--ghost mms-btn--block" data-quit>Leave the court</button><p class="mms-hint" data-note style="text-align:center" hidden></p>`;
      b.querySelector('[data-resume]').onclick = () => close('resume');
      b.querySelector('[data-set]').onclick = () => { G.ret = 'pause'; close('nav'); showScreen('settings'); };
      b.querySelector('[data-help]').onclick = () => { G.ret = 'pause'; close('nav'); showScreen('howto'); };
      const q = b.querySelector('[data-quit]');
      q.onclick = () => {
        if (isRanked && q.dataset.sure !== '1') { q.dataset.sure = '1'; q.textContent = 'Tap again to leave'; q.classList.add('mms-btn--danger'); const n = b.querySelector('[data-note]'); n.hidden = false; n.textContent = `Your ranked go counts as it stands: ${score}. Later goes today are practice.`; return; }
        close('quit'); if (isRanked) mstore.leave(G.cur.daily.key); toTitle(); // the core rule: leaving ends the go, as it stood
      };
    } });
  }

  // practice: free practice, then the drills with their stars and best scores
  function fillPractice() {
    const best = drillBest(), earned = drillKeys.reduce((a, k) => a + (best[k] != null ? starsFor(best[k]) : 0), 0);
    $('practiceMount').innerHTML = head('Practice', 'Drills') +
      `<button class="mms-plate sm-card" data-drill="free"><span class="mms-h3">Free practice</span><span class="mms-p mms-small">The ball machine mixes every feed. No score.</span>${SVG(ICON.next)}</button>
      <p class="mms-kicker sm-label">Drills${DOT}${earned} of ${drillKeys.length * 3} stars</p>
      <div class="mms-list" role="group" aria-label="Drills">${drillKeys.map(k => { const D = C.drills[k], b = best[k];
        return `<button class="mms-opt" data-drill="${k}"><span class="mms-opt__t">${esc(D.label)}</span><span class="mms-opt__d">${esc(tw(D.teach))}</span><span class="mms-opt__r">${b != null ? `${b}/${C.drillBalls}` : 'New'}${stars(b != null ? starsFor(b) : 0)}</span></button>`; }).join('')}</div>
      <p class="mms-hint">${C.drillBalls} balls a drill. ${C.drillStars.join(', ').replace(/, (\d+)$/, ' and $1')} good earn one, two and three stars.</p>`;
    $('practiceMount').querySelectorAll('[data-drill]').forEach(b => b.onclick = () => { store('sm_seen_new', '1'); startMatch({ mode: 'practice', drill: b.dataset.drill === 'free' ? '' : b.dataset.drill }); });
  }

  // stats: the daily, matches, shots, records and drills, all from this device (stats.js)
  function fillStats() {
    Stats.render($('statsMount'), { C, UI, MMG, store, mstore, today: today(), drillBest, onDrills: () => { G.ret = 'stats'; showScreen('practice'); } });
  }

  // settings: the helper (which also picks the daily board), sound, graphics with the frame-rate note, and the camera
  function fillSettings() {
    const R3 = window.SmashR3, pf = R3 && R3.perf, snd = !G.audio || G.audio.enabled();
    const perf = !G.r3 ? 'The 2D court draws fastest. 3D shows the Scout model and the venues.' : R3 && R3.failed ? '3D did not load on this device, so the game runs in 2D.' : pf ? `Last match: ${pf.fps} fps at ${pf.pixelRatio}x resolution. The resolution drops by itself if the frame rate falls.` : 'The resolution drops by itself if the frame rate falls.';
    $('settingsMount').innerHTML = head('Scout Smash', 'Settings') +
      `<p class="mms-kicker sm-label">Helper</p>
      <div class="mms-list" role="radiogroup" aria-label="Helper">${HELPERS.map(([k, t, d, b]) => opt('helper', k, G.sel.guides === k, esc(t), b ? esc(b) : '', esc(d))).join('')}</div>
      <p class="mms-hint">Every level has every shot. The helper only changes how forgiving it is. Your daily result shows the level you played.</p>
      <p class="mms-kicker sm-label">Camera</p>
      <div class="mms-list" role="radiogroup" aria-label="Camera">${CAMS.map((c, i) => opt('cam', i, G.cam === i, esc(c.name), '', esc(CAM_NOTE[i] || ''))).join('')}</div>
      <p class="mms-hint">${G.touch ? 'The camera button in a match changes it too.' : 'C changes it in a match.'}</p>
      <p class="mms-kicker sm-label">Sound</p>
      <div class="mms-plate sm-rows"><div class="mms-prow"><span>Sound</span>${seg('sound', [['1', 'On'], ['0', 'Off']], snd ? '1' : '0', 'Sound')}</div></div>
      <p class="mms-kicker sm-label">Graphics</p>
      <div class="mms-plate sm-rows"><div class="mms-prow"><span>Graphics</span>${seg('r3', [['1', '3D'], ['0', '2D']], G.r3 ? '1' : '0', 'Graphics')}</div><p class="sm-note">${esc(perf)}</p></div>
      <p class="mms-kicker sm-label">Accessibility</p>
      <div class="mms-plate sm-rows">${ACCESS.map(([k, t, d]) => `<div class="mms-prow"><span>${t}</span>${seg('acc-' + k, [['1', 'On'], ['0', 'Off']], G.a11y[ACCESS_ON[k]] ? '1' : '0', t)}</div><p class="sm-note">${d}${G.a11y.chosen[k] ? '' : ' Set by your device until you choose.'}</p>`).join('')}</div>
      <p class="mms-kicker sm-label">About</p>
      <div class="mms-plate sm-rows"><div class="mms-prow"><span>Build</span><span class="mms-small mms-ink-2" data-build>${esc(CLIENT)}</span></div>
        <div class="mms-prow"><span>Feedback</span><button class="mms-btn" data-fb>Copy feedback info</button></div><p class="sm-note">It copies the build, the screen size, the graphics and the frame rate, for a bug report. Nothing is sent.</p></div>
      <button class="mms-cta" data-back>Done</button>`;
    const m = $('settingsMount');
    m.querySelectorAll('[data-helper]').forEach(b => b.onclick = () => { G.sel.guides = b.dataset.helper; store('sm_guides', G.sel.guides); refill(fillSettings); });
    m.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { G.cam = +b.dataset.cam; store('sm_cam', String(G.cam)); refill(fillSettings); });
    m.querySelectorAll('[data-sound]').forEach(b => b.onclick = () => { if (G.audio) G.audio.unlock(); setSound(b.dataset.sound === '1'); refill(fillSettings); });
    for (const k of Object.keys(ACCESS_ON)) m.querySelectorAll(`[data-acc-${k}]`).forEach(b => b.onclick = () => { ACC.set(null, k, b.dataset['acc' + k[0].toUpperCase() + k.slice(1)] === '1'); readAccess(); refill(fillSettings); });
    buildStamp().then(v => { const el = m.querySelector('[data-build]'); if (el) el.textContent = v; });
    m.querySelector('[data-fb]').onclick = async () => { const R3 = window.SmashR3, pf = R3 && R3.perf;
      UI.copy([`Scout Smash ${await buildStamp()}`, `${innerWidth}x${innerHeight} at ${devicePixelRatio || 1}x`, G.touch ? 'touch' : 'mouse and keyboard', G.r3 ? (R3 && R3.failed ? '3D failed, 2D' : '3D') : '2D', pf ? `${pf.fps} fps at ${pf.pixelRatio}x` : 'no frame rate yet', navigator.userAgent].join(DOT), 'Copied. Paste it into your feedback.'); };
    m.querySelectorAll('[data-r3]').forEach(b => b.onclick = () => { G.r3 = b.dataset.r3 === '1'; store('sm_r3', G.r3 ? '1' : '0'); if (G.r3 && window.SmashLoad3D) window.SmashLoad3D(); refill(fillSettings); });
  }
  // the three access rows in Settings: what each one changes (presentation only, never the rules)
  const ACCESS = [['motion', 'Reduce motion', 'No camera shake, a calm follow camera, and a cut instead of the swing at the change of ends. Menus do not slide.'],
    ['text', 'Larger text', 'The score, the calls, the prompts and the menus at 125%.'],
    ['contrast', 'High-contrast HUD', 'Solid plates, brighter labels, thicker rings with dark edges, and the bounce marks on every court.']];
  const ACCESS_ON = { motion: 'reduceMotion', text: 'largeText', contrast: 'highContrast' };

  // the build stamp: the client version, plus the deploy commit that tools/build_playtest.sh stamps into sw.js
  let stamp = null;
  const buildStamp = () => stamp || (stamp = fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => { const v = (t.match(/VERSION = '([^']+)'/) || [])[1]; return v && v !== 'smash-dev' ? `${CLIENT} (${v.replace(/^smash-/, '')})` : `${CLIENT} (local build)`; }).catch(() => CLIENT));
  // how to play: touch or keyboard, set to the device first
  function helpMode(m) { G.helpMode = m; $('s-howto').dataset.mode = m; document.querySelectorAll('#helpTabs [data-help]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.help === m))); }

  // kit and match: four steps (opponent, surface, format, kit), as in the Sixes setup; the dots jump to any step
  const STEPS = [['opp', 'Opponent'], ['surface', 'Surface'], ['format', 'Format'], ['kit', 'Kit']];
  function bar(label, v, max) { return `<span>${label}</span><span class="sm-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, v / max)) * 100)}%"></i></span>`; }
  function saveSel(k, v) { G.sel[k] = v; store('sm_' + k, v); }
  function fillSetup() {
    const i = G.step, [key, name] = STEPS[i], m = $('setupMount');
    const dots = `<nav class="mms-steps" aria-label="Steps">${STEPS.map(([, n], j) => `<button data-step="${j}" aria-label="${n}"${j === i ? ' aria-current="step"' : ''} class="${j < i ? 'done' : ''}"></button>`).join('')}</nav>`;
    let body = '';
    if (key === 'opp') {
      const list = Object.entries(C.opponents).filter(([, o]) => !o.machine).sort((a, b) => TIERS.indexOf(a[1].tier) - TIERS.indexOf(b[1].tier));
      body = `<div class="mms-list" role="radiogroup" aria-label="Opponent">${list.map(([k, o]) => { const n = TIERS.indexOf(o.tier);
        return opt('v', k, G.sel.opp === k, `${esc(o.name)}<span class="sm-tier" aria-hidden="true">${[1, 2, 3, 4].map(t => `<i class="${t <= n ? 'on' : ''}"></i>`).join('')}</span>`,
          `${esc(C.tiers[o.tier].label)}${DOT}${esc(o.style)}`, `${castLine(o) ? esc(castLine(o)) + '<br>' : ''}${o.hand < 0 ? 'Left-handed' : 'Right-handed'}${DOT}first serve ${Math.round(o.serve1 * 3.6)} km/h`); }).join('')}</div>`;
    } else if (key === 'surface') {
      body = `<div class="mms-list" role="radiogroup" aria-label="Surface">${Object.entries(C.surfaces).map(([k, s]) => opt('v', k, G.sel.surface === k, esc(s.label), esc(s.city), esc(s.blurb), `<span class="sm-swatch" aria-hidden="true" style="background:${s.court}"></span>`)).join('')}</div>`;
    } else if (key === 'format') {
      body = `<div class="mms-list" role="radiogroup" aria-label="Format">${Object.entries(C.formats).map(([k, f]) => opt('v', k, G.sel.format === k, esc(f.label.replace(/ \(.*\)$/, '')), '', esc(fmtNote(f)))).join('')}</div>`;
    } else {
      const R = C.racquets[G.sel.racquet], St = C.strings[G.sel.strings], kit = Sim.racquetKit(C, G.sel.racquet, G.sel.strings, +G.sel.tension);
      body = `<section class="mms-plate sm-kit"><div class="sm-hero" id="racHero"></div><div><p class="mms-h3">${esc(R.name)}</p><p class="mms-p mms-small">${esc(R.blurb)} ${esc(St.name)}: ${esc(St.blurb.toLowerCase())}</p>
          <p class="sm-specs">${R.head} sq in${DOT}${R.mass} g strung${DOT}balance ${R.balance} mm${DOT}swingweight ${R.sw}${DOT}twistweight ${R.tw}${DOT}${R.mains}x${R.crosses}${DOT}RA ${R.ra}${DOT}${kit.tension} lb</p>
          <div class="sm-bars">${bar('Sweet zone', kit.sweetR - 0.035, 0.025)}${bar('Power', kit.power - 0.85, 0.3)}${bar('Spin', kit.spin - 0.8, 0.6)}${bar('Control', kit.control - 0.8, 0.45)}${bar('Stability', kit.stability - 0.7, 0.6)}${bar('Swing speed', kit.vSwing - 20.5, 2.5)}</div></div></section>
        <p class="mms-kicker sm-label">Racquet</p><div class="mms-list" role="radiogroup" aria-label="Racquet">${Object.entries(C.racquets).map(([k, r]) => opt('racquet', k, G.sel.racquet === k, esc(r.name), `${r.head} sq in${DOT}${r.mass} g`, '')).join('')}</div>
        <p class="mms-kicker sm-label">Strings</p><div class="mms-list"><div class="sm-group" role="radiogroup" aria-label="Strings">${Object.entries(C.strings).map(([k, s]) => opt('strings', k, G.sel.strings === k, esc(s.name), '', esc(s.blurb))).join('')}</div>
          <div class="mms-prow" role="group" aria-label="Tension"><span>Tension</span><div class="sm-stepper"><button class="mms-iconbtn" data-ten="-1" aria-label="Looser">${SVG(ICON.minus)}</button><output>${G.sel.tension} lb</output><button class="mms-iconbtn" data-ten="1" aria-label="Tighter">${SVG(ICON.plus)}</button></div></div>
          <p class="sm-note">${C.racquet.tensionMin}-${C.racquet.tensionMax} lb. Looser is livelier, tighter is more control.</p></div>
        <p class="mms-hint">Your racquet and strings are also used in the daily. Helper: ${esc(C.guides[helperKey()].label)}${G.sel.guides ? '' : ' (follows the opponent)'}. <button class="mms-link" data-go="settings">Change it in Settings</button></p>`;
    }
    const next = STEPS[i + 1];
    m.innerHTML = `<header class="mms-head"><button class="mms-back" data-sback aria-label="Back">${SVG(ICON.back)}</button><p class="mms-kicker">Step ${i + 1} of ${STEPS.length}</p>${dots}<h1 class="mms-h1">${name}</h1></header>${body}
      <button class="mms-cta" data-next>${next ? `Next: ${next[1].toLowerCase()}` : 'Play the match'}</button>
      ${next ? '' : `<p class="mms-hint" style="text-align:center">${esc(C.opponents[G.sel.opp].name)}${DOT}${esc(surfName(G.sel.surface))}${DOT}${esc(C.formats[G.sel.format].label)}</p>`}`;
    // a new step moves the focus to its headline, so a screen reader reads the step; a pick keeps the focus where it was
    const stepTo = n => { G.step = n; fillSetup(); $('menu').scrollTop = 0; const h = m.querySelector('h1'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); };
    m.querySelector('[data-sback]').onclick = () => { if (G.step > 0) stepTo(G.step - 1); else goBack(); };
    m.querySelectorAll('[data-step]').forEach(b => b.onclick = () => stepTo(+b.dataset.step));
    m.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { saveSel(key, b.dataset.v); refill(fillSetup); });
    m.querySelectorAll('[data-racquet]').forEach(b => b.onclick = () => { saveSel('racquet', b.dataset.racquet); refill(fillSetup); });
    m.querySelectorAll('[data-strings]').forEach(b => b.onclick = () => { saveSel('strings', b.dataset.strings); refill(fillSetup); });
    m.querySelectorAll('[data-ten]').forEach(b => b.onclick = () => { const t = Math.max(C.racquet.tensionMin, Math.min(C.racquet.tensionMax, +G.sel.tension + +b.dataset.ten)); saveSel('tension', String(t)); refill(fillSetup); announce(`Tension ${t} lb`); });
    const gs = m.querySelector('[data-go]'); if (gs) gs.onclick = () => { G.ret = 'setup'; showScreen('settings'); };
    m.querySelector('[data-next]').onclick = () => { if (next) stepTo(G.step + 1); else startMatch({ mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format }); };
    rove(m);
    const hero = $('racHero'); if (hero && window.SmashKit) hero.replaceChildren(window.SmashKit.racquetHeroCanvas(G.sel.racquet, 200, 316, G.sel.strings, C.racquets[G.sel.racquet])); // the kit picture (3D renderer loaded)
  }
  function toast(t, ms) { UI.toast(t, ms || 1800); }

  // ---------- progression: the tour, achievements and the locker (progress.js, core/mm-studios-progress.js) ----------
  const progOn = () => !G.demo && !G.guided && !G.attract; // the ?demo bot earns nothing
  const drillTotals = () => { const b = drillBest(); return { drillStars: drillKeys.reduce((a, k) => a + (b[k] != null ? starsFor(b[k]) : 0), 0), drillMax: drillKeys.length * 3 }; };
  const progCtx = () => Object.assign({ streak: mstore.streak(today()) }, drillTotals());
  const tourStop = id => PR.STOPS.find(s => s.id === id);
  // the title screen's tour button: where the player is on the tour
  function tourLabel() {
    const se = PROG.season(), nx = PROG.next(), i = nx ? PR.STOPS.indexOf(nx) + 1 : 0;
    return !nx ? (PROG.champion() ? 'Tour: champion' : 'Tour') : se > 1 ? `Season ${se}: stop ${i}` : `Tour: stop ${i} of ${PR.STOPS.length}`;
  }
  // new achievements and unlocks: a toast now, and a row on the next result card. quiet (a ranked daily): the result card only
  function awards(list, quiet) {
    if (!list || !list.length) return;
    G.awards = (G.awards || []).concat(list);
    if (list.some(a => a.unlock)) G.scoutKit = PR.scoutKit(PROG);
    if (!quiet) list.forEach((a, i) => setTimeout(() => toast(`${a.unlock ? 'Unlocked' : 'Achievement'}: ${a.name}`, 2600), i * 2700));
    announce(list.map(a => `${a.unlock ? 'Unlocked' : 'Achievement'}: ${a.name}.`).join(' '));
  }
  // the end of a match, a daily or a tour stop: the counters, the match achievements, the stop's stars
  function progMatchOver(rec) {
    const M = G.match, quiet = ranked(), helper = rec.kit.guides;
    const m = PR.match(G.track, M, G.stats.H, { surface: G.cur.surface, opp: G.cur.opp, helper, score: M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' ') });
    if (m.won) { PROG.bump('won', G.cur.surface); PROG.bump('beat', G.cur.opp); }
    awards(PROG.check('match', Object.assign(m, progCtx())), quiet);
    if (G.cur.mode === 'daily' && !G.cur.daily.practice) awards(PROG.check('daily', progCtx()), quiet);
    const stop = G.cur.tour && tourStop(G.cur.tour);
    if (stop) { const r = PROG.recordStop(stop.id, PR.stopResult(stop, m)); G.tourRes = Object.assign({ stop, m, season: PROG.season() }, r);
      awards(PROG.check('stop', Object.assign({ champion: r.champion, season: PROG.season() }, progCtx()))); }
  }
  function startTour(stop) {
    startMatch({ mode: 'match', opp: stop.opp, surface: stop.surface, format: PR.formatFor(stop, PROG.season()), tour: stop.id });
  }
  // a stop's card: the goal, the opponent's line, and Walk on court
  function stopSheet(stop) {
    const o = C.opponents[stop.opp], se = PROG.season(), f = PR.formatFor(stop, se), rc = PROG.stopRec(stop.id), st = rc ? rc.stars : [0, 0, 0], i = PR.STOPS.indexOf(stop) + 1;
    UI.sheet({ title: stop.name, body: (b, close) => {
      b.innerHTML = `<p class="mms-p mms-small">${stop.final ? 'The final' : `Stop ${i} of ${PR.STOPS.length}`}${DOT}${esc(o.name)}${DOT}${esc(surfName(stop.surface))}${DOT}${esc(C.formats[f].label)}</p>
        ${castLine(o) ? `<p class="mms-p mms-small mms-ink-2">“${esc(castLine(o))}”</p>` : ''}
        <div class="mms-plate sm-rows">${[['Win the stop', st[0]], [stop.goalText, st[1]], ['Win with the helper at Light or Off', st[2]]].map(([t, on]) => `<div class="sm-starrow"><span class="mms-stars" role="img" aria-label="${on ? 'Earned' : 'Not earned yet'}"><i class="${on ? 'on' : ''}"></i></span><span>${esc(t)}</span></div>`).join('')}</div>
        <p class="mms-hint">Your racquet, strings and helper (${esc(C.guides[G.sel.guides || C.tiers[o.tier].guides].label)}) come with you. Change them in Kit and match or Settings.</p>
        <button class="mms-cta" data-go>Walk on court</button>`;
      b.querySelector('[data-go]').onclick = () => { close('nav'); startTour(stop); };
    } });
  }
  // the tour screen: Tour, Achievements and Locker tabs
  function fillTour() {
    const m = $('tourMount'), tab = G.tourTab || 'tour', se = PROG.season(), ss = PROG.seasonStars(se), max = PR.STOPS.length * 3;
    const tabs = [['tour', 'Tour'], ['ach', 'Achievements'], ['locker', 'Locker']];
    m.innerHTML = head(PR.TOUR, tab === 'tour' ? (se > 1 ? `Season ${se}` : 'The tour') : tab === 'ach' ? 'Achievements' : 'Locker') +
      `<div class="mms-tabs" role="tablist" aria-label="Tour">${tabs.map(([k, t]) => `<button class="mms-tab" role="tab" aria-selected="${k === tab}" data-ttab="${k}">${t}</button>`).join('')}</div><div data-slot="body"></div>`;
    const body = m.querySelector('[data-slot="body"]');
    if (tab === 'tour') {
      const champ = PROG.champion(se);
      body.append(UI.el(`<section class="mms-plate sm-tourhead"><div><p class="mms-kicker">Season ${se}${DOT}${ss} of ${max} stars</p><p class="mms-h3">${esc(PR.titleOf(PROG))}</p>
        <p class="mms-p mms-small mms-ink-2">${champ ? `Champion of season ${se}. Season ${se + 1} has the same stops, one format longer.` : se > 1 ? 'The same stops as season 1, one format longer.' : 'Win a stop to open the next. Steffi Grass waits in the final.'}</p></div>
        ${champ ? `<button class="mms-btn mms-btn--sm" data-season>Start season ${se + 1}</button>` : ''}</section>`));
      body.append(UI.ladder(PR.STOPS.map((s, i) => { const o = C.opponents[s.opp], state = PROG.stopState(s.id), prev = PR.STOPS[i - 1];
        return { id: s.id, no: s.final ? 'F' : i + 1, title: s.name, chip: s.final ? 'Final' : '', meta: `${o.name}${DOT}${C.surfaces[s.surface].label}, ${C.surfaces[s.surface].city}${DOT}${C.formats[PR.formatFor(s, se)].label.replace(/ \(.*\)$/, '')}`,
          desc: s.goalText, stars: PROG.stars(s.id), state, lock: prev ? `Win ${prev.name.replace(/^The /, 'the ')} to open it.` : '' }; }),
        { label: 'Tour stops', onPick: r => stopSheet(tourStop(r.id)), onLocked: r => toast(r.lock) }));
      body.append(UI.el(`<p class="mms-hint">Three stars a stop: win it, meet its goal, and win it with the helper at Light or Off. The tour never changes the daily.</p>`));
      const sb = body.querySelector('[data-season]'); if (sb) sb.onclick = () => { PROG.newSeason(); toast(`Season ${PROG.season()}. Every stop is one format longer.`); refill(fillTour); };
    } else if (tab === 'ach') {
      body.append(UI.achievements(PROG.list(), { label: 'Scout Smash' }));
      body.append(UI.el(`<p class="mms-hint">They count in matches, tour stops and the daily. A ranked daily shows them on its result card.</p>`));
    } else {
      const LBL = Object.fromEntries(PR.SLOTS.map(([k, l, none]) => [k, { l, none }]));
      body.append(UI.locker(PROG.locker(PR.SLOTS.map(x => x[0])).map(g => ({ slot: g.slot, label: LBL[g.slot].l, none: LBL[g.slot].none,
        items: g.items.map(it => Object.assign(it, { swatch: g.slot === 'colours' ? PR.COLOURS[it.id].main : null, name: g.slot === 'title' && it.id === 'twotime' && PROG.titles() > 2 ? PR.titleOf(PROG) : it.name })) })),
        { onWear: (slot, id) => { PROG.wear(slot, id); G.scoutKit = PR.scoutKit(PROG); refill(fillTour); }, onLocked: it => toast(it.how || 'Locked') }));
      body.append(UI.el(`<p class="mms-hint">Looks only. Nothing in the locker changes how Scout plays, so the daily is the same for everyone.</p>`));
    }
    m.querySelectorAll('[data-ttab]').forEach(b => b.onclick = () => { G.tourTab = b.dataset.ttab; refill(fillTour); });
    rove(m);
  }

  // ---------- match flow ----------
  function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  // today's daily: the store decides ranked (the first attempt that starts) or practice
  async function startDaily() {
    const T = MMG.today('smash'), { ranked: isRanked } = await mstore.start(T.key);
    startMatch({ mode: 'daily', opp: T.opp, surface: T.surface, format: C.daily.format, daily: { key: T.key, no: T.no, seed: T.seed, firstServer: T.firstServer, practice: !isRanked } });
    if (!isRanked) G.banner = { t: performance.now(), text: 'Practice replay' };
  }
  function startMatch(o) {
    o = o || { mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format };
    G.attract = false; clearTimeout(G.resultT); clearTimeout(G.drillT); G.ret = null;
    G.cur = { mode: o.mode, opp: o.opp || G.sel.opp, surface: o.surface || G.sel.surface, format: o.format || G.sel.format, drill: o.drill || '', daily: o.daily || null, tour: o.tour || null };
    G.guided = o.mode === 'guided'; if (!G.guided) TUT.stop();
    G.practice = o.mode === 'practice' || (G.guided && !!o.practice);
    G.inputs = []; if (ranked()) { G.slow = false; G.demo = false; G.debug = false; }
    G.drillId = G.practice && C.drills[G.cur.drill] ? G.cur.drill : null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false;
    G.baseSeed = G.cur.daily ? G.cur.daily.seed : (C.seed + hashStr(G.cur.opp + G.cur.surface)) >>> 0;
    G.match = G.guided ? (o.scored ? Sc.newMatch(C.formats[G.cur.format], 0) : null) : G.practice ? null : Sc.newMatch(C.formats[G.cur.format], G.cur.daily ? G.cur.daily.firstServer : G.baseSeed & 1);
    G.resultShown = false; G.awards = []; G.tourRes = null;
    G.track = G.match && !G.guided ? PR.track() : null; // the facts for the achievements and the tour goal (progress.js); read only
    G.pointNo = 0; G.tally = Stats.tally(); G.stats = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 }, practice: { n: 0, good: 0, streak: 0, best: 0 } };
    G.marks = []; G.over = false; G.ends = 0; G.orbit = 0; G.endsAnim = null; G.pendingEnds = false;
    newPoint(); hideMenu();
  }
  function newPoint() {
    const M = G.match;
    const setup = { seed: (G.baseSeed + G.pointNo * 7919) >>> 0, opp: G.practice ? 'machine' : G.cur.opp, surface: G.cur.surface, racquet: G.sel.racquet, strings: G.sel.strings, tension: +G.sel.tension, drill: G.drillId || undefined,
      guides: G.sel.guides || (G.cur.mode === 'daily' ? DAILY_HELPER : undefined),
      server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : G.drill.n % 2 ? 'ad' : 'deuce' };
    if (G.guided) TUT.pointSetup(setup); // the step picks the feed, the opponent and who serves, at the Coach helper
    G.S = Sim.create(G.guided ? TUT.cfg : C, setup); G.trail = []; G.path = null; G.pathKey = null; G.scored = false; G.nextAt = 0; G.queue = [];
    G.lastFx = 0; G.vis.marks = []; G.vis.parts = []; G.vis.H.trail = []; G.vis.O.trail = []; G.vis.H.pv = [0, 0]; G.vis.O.pv = [0, 0]; G.rally = 0; if (G.audio) G.audio.crowd(0.05);
    G.queue.push({ type: 'keys', ...G.keys });
    if (G.track && !G.attract) PR.prePoint(G.track, M, Sc); // does the opponent have match point, who serves (for Rabbit's foot and the breaks)
    G.pointNo++;
  }
  function onResult() {
    const S = G.S, R = S.result; G.scored = true;
    if (G.guided) { let res = null; // practice: the step counts it; a scored game never touches the daily
      if (G.match) { res = Sc.point(G.match, R.winner === 'H' ? 0 : 1); if (res !== 'point') G.banner = { t: performance.now(), text: 'Game ' + (R.winner === 'H' ? 'Scout' : oppName()), who: R.winner }; }
      TUT.onResult(S, res); return; }
    if (G.practice && G.drillId) {
      const D = G.drill, good = R.winner === 'H'; D.n++; if (good) D.ok++; D.results.push(good);
      announce(`Ball ${D.n} of ${C.drillBalls}: ${good ? 'good' : 'missed'}. ${D.ok} good.`);
      if (D.n >= C.drillBalls) { G.drillDone = true; const b = drillBest(); if (b[G.drillId] == null || D.ok > b[G.drillId]) { b[G.drillId] = D.ok; store('sm_drill_best', JSON.stringify(b)); }
        awards(PROG.check('drill', progCtx())); // drill stars: Machine whisperer and the volley salute
        clearTimeout(G.drillT); G.drillT = setTimeout(showDrillResult, 1100); }
      return;
    }
    if (G.practice) { const P = G.stats.practice; P.n++; if (R.winner === 'H') { P.good++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0; return; }
    const st = G.stats, w = R.winner, l = w === 'H' ? 'O' : 'H'; Stats.notePoint(G.tally, S.log, R); // the fastest serve in and the longest rally
    if (R.how === 'ace') st[w].aces++; else if (R.how === 'double fault') st[l].df++; else if (R.how === 'winner' || R.how === 'service winner') st[w].winners++; else st[l].errors++;
    const e0 = G.match.ends, res = Sc.point(G.match, w === 'H' ? 0 : 1);
    if (G.track && progOn()) awards(PROG.check('point', PR.point(G.track, S, res)), ranked()); // in a ranked daily they wait for the result card
    if (res === 'match') { G.over = true; matchOver(); }
    else if (ranked()) mstore.progress(dailyRec()); // the result so far: it counts as it stands if the player leaves
    else if (G.match.ends !== e0) G.pendingEnds = true; // the next point starts with a change of ends
    const nm = ['Scout', oppName()], wi = w === 'H' ? 0 : 1;
    const err = { out: 'hit out', net: 'hit into the net', 'double fault': 'double fault' }[R.how]; // an error names the player who made it
    announce(`Point ${nm[wi]}${err ? `: ${nm[1 - wi]} ${err}` : R.how ? ', ' + R.how : ''}. ${res === 'game' ? `Game ${nm[wi]}. ` : res === 'set' ? `Set ${nm[wi]}. ` : ''}${A11Y.scoreLine(G.match, nm, Sc)}`);
    G.banner = { t: performance.now(), text: res === 'match' ? (G.match.winner === 0 ? 'Game, set and match Scout' : 'Game, set and match ' + oppName()) : res === 'set' ? 'Set ' + (w === 'H' ? 'Scout' : oppName()) : res === 'game' ? 'Game ' + (w === 'H' ? 'Scout' : oppName()) : '', who: w };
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
    if (e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName)) return; const k = e.key.toLowerCase(); // typing a name is not a key command
    if (k === 'm' && G.audio) { const on = !G.audio.enabled(); setSound(on); G.banner = { t: performance.now(), text: on ? 'Sound on' : 'Sound off' }; return; }
    if (k === 'shift') G.shift = true;
    if (k === 'escape') { if (menuHidden()) pauseMenu(); else if (!['title', 'result', 'mresult', 'drill', 'tutdone'].includes(curScreen())) goBack(); else if (curScreen() === 'drill' || curScreen() === 'tutdone') toTitle(); return; }
    if (G.paused) return;
    if ('wasd'.includes(k) && k.length === 1) { // double-tap = dive (the sim only allows it when the ball is out of reach)
      const now = performance.now(); if (now - (lastDown[k] || 0) < C.foot.dive.window * 1000) push({ type: 'dive', dir: k }); lastDown[k] = now;
      G.keys[k] = 1; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 1; if (k === 'arrowright') G.keys.right = 1;
    if (k === 'c') { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); }
    if (k === 'g' && !ranked()) G.debug = !G.debug;
    if (k === 'z' && !ranked()) G.slow = !G.slow;
    if (k === ' ') { e.preventDefault(); if (G.over) { if (!G.resultShown) showResult(); return; } if (G.drillDone) { againDrill(); return; } if (G.S && G.S.phase === 'over') { advance(); return; } if (serving() && G.S.phase === 'ready') push({ type: 'toss' }); return; }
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
    if (G.drillDone) { againDrill(); return; }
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
      kit: { racquet: G.sel.racquet, strings: G.sel.strings, tension: +G.sel.tension, guides: G.sel.guides || (G.cur.mode === 'daily' ? DAILY_HELPER : C.tiers[C.opponents[G.cur.opp].tier].guides) }, // the ids the server replay uses (names can change)
      stats: { winners: st.H.winners, errors: st.H.errors, aces: st.H.aces, df: st.H.df } };
  }
  // the match is over: save a ranked daily with its input log, then show the result card
  function matchOver() {
    const rec = dailyRec(), M = G.match; G.lastRec = rec;
    if (ranked()) mstore.save(rec, { inputs: G.inputs, clientVersion: CLIENT });
    Stats.add(store, Stats.entry({ at: today(), mode: G.cur.mode === 'daily' ? (ranked() ? 'daily' : 'replay') : 'match', no: rec.no, opp: G.cur.opp, oppName: rec.oppName, tier: C.opponents[G.cur.opp].tier,
      surface: G.cur.surface, format: G.cur.format, won: rec.won, score: M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' '), pts: [M.log.filter(x => x === 0).length, M.log.filter(x => x === 1).length],
      st: G.stats.H, os: G.stats.O, tally: G.tally, helper: rec.helper })); // the match log on this device (stats.js)
    if (G.track && progOn()) progMatchOver(rec);
    clearTimeout(G.resultT); G.resultT = setTimeout(() => showResult(), 1700);
  }
  // the kit chips and both players' stats, under the match result and the daily result card
  function statsPlate(r) {
    const st = G.stats, rows = [['Winners', 'winners'], ['Errors', 'errors'], ['Aces', 'aces'], ['Double faults', 'df']];
    const el = UI.el(`<section class="mms-plate" style="display:flex;flex-direction:column;gap:12px">
      <div class="sm-vs"><span></span><span class="h">Scout</span><span class="h">${esc(oppName().split(' ').pop())}</span>
        ${rows.map(([t, k]) => `<span>${t}</span><b>${st.H[k]}</b><b class="mms-ink-2">${st.O[k]}</b>`).join('')}</div>
      <div class="mms-row">${[`Helper ${r.helper}`, r.racquet, r.strings].map(b => `<span class="mms-chip">${esc(b)}</span>`).join('')}</div>
      ${castLine(C.opponents[r.opp]) ? `<p class="mms-p mms-small mms-ink-2" style="margin:0">${esc(r.oppName)}: ${esc(castLine(C.opponents[r.opp]))}</p>` : ''}</section>`);
    return el;
  }
  // the match result (not the daily): the core result layout, with Play again as the one orange action
  function showResult() {
    clearTimeout(G.resultT);
    const r = G.lastRec, M = G.match, tb = M && M.fmt.tiebreakOnly; if (!r || G.resultShown) return;
    G.paused = true; G.resultShown = true;
    if (G.cur.mode === 'daily') return showDailyResult(r);
    if (G.tourRes) return showTourResult(r);
    const st = G.stats.H;
    $('resultMount').innerHTML = `<div class="mms mms-col" data-game="smash"><section class="mms-plate mms-result" aria-live="polite">
      <p class="mms-kicker">Match${DOT}${esc(C.formats[G.cur.format].label)}</p>
      <h1 class="mms-h1">${r.won ? 'Won' : 'Lost'}</h1><p class="mms-h2">${esc(tb ? r.score.join('-') : r.sets.join('  '))}</p>
      <p class="mms-p mms-small">v ${esc(r.oppName)}${DOT}${esc(surfName(r.surface))}</p>
      <p class="mms-result__strip" aria-hidden="true">${esc(MM.share.strip(r.log, 6, 0))}</p><p class="mms-sr">Point by point: Scout won ${r.log.filter(x => x === 0).length} of ${r.log.length} points.</p>
      <p class="mms-p mms-small">${plural(st.winners, 'winner')}${DOT}${plural(st.errors, 'error')}${DOT}${plural(st.aces, 'ace')}${DOT}${plural(st.df, 'double fault')}</p></section>
      <button class="mms-cta" data-again>Play again</button>
      <div class="mms-trio"><button class="mms-btn" data-setup>New match</button><button class="mms-btn" data-practice>Practice</button><button class="mms-btn" data-home>Menu</button></div>
      <button class="mms-btn mms-btn--ghost mms-btn--block" data-stats>Your stats</button></div>`;
    const col = $('resultMount').firstElementChild; col.querySelector('.mms-result').after(statsPlate(r)); earnedRows(col);
    col.querySelector('[data-again]').onclick = () => startMatch({ ...G.cur });
    col.querySelector('[data-setup]').onclick = () => { toTitle(); G.step = 0; showScreen('setup'); };
    col.querySelector('[data-practice]').onclick = () => { toTitle(); showScreen('practice'); };
    col.querySelector('[data-home]').onclick = () => toTitle();
    col.querySelector('[data-stats]').onclick = () => { toTitle(); showScreen('stats'); };
    showScreen('result'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  // the daily: the MM Studios result card (percentile line, streaks, share), then this match's stats and kit
  function showDailyResult(r) {
    showScreen('mresult');
    const res = UI.result($('mresultMount'), { game: 'smash', rec: r, store: mstore, conn, practice: !!G.cur.daily.practice, url: C.daily.shareUrl || undefined,
      onBoard: () => { toTitle(); showScreen('board'); }, onAgain: () => startDaily(), onHome: () => toTitle() });
    res.el.querySelector('.mms-result').after(statsPlate(r)); earnedRows(res.el);
    const sb = UI.el('<button class="mms-btn mms-btn--ghost mms-btn--block" data-stats>Your stats</button>'); sb.onclick = () => { toTitle(); showScreen('stats'); };
    res.el.querySelector('.mms-trio').after(sb);
  }
  // new achievements and unlocks from this match, under the result
  function earnedRows(col) { const n = UI.earned(G.awards, { label: 'New from this match' }); if (n) col.querySelector('.mms-trio').after(n); } // under the actions, so the next step stays in view
  // a tour stop: won or lost, the three stars, and the next stop as the one orange action
  function showTourResult(r) {
    const T = G.tourRes, stop = T.stop, M = G.match, tb = M.fmt.tiebreakOnly, i = PR.STOPS.indexOf(stop) + 1, nx = PROG.next(), have = T.stars;
    const cta = T.champion ? 'See the locker' : r.won && nx ? `Next: ${nx.name}` : 'Play it again';
    $('resultMount').innerHTML = `<div class="mms mms-col" data-game="smash"><section class="mms-plate mms-result" aria-live="polite">
      <p class="mms-kicker">${esc(PR.TOUR)}${DOT}${stop.final ? 'The final' : `Stop ${i} of ${PR.STOPS.length}`}${T.season > 1 ? DOT + 'Season ' + T.season : ''}</p>
      <h1 class="mms-h1">${T.champion ? 'Champion' : r.won ? 'Won' : 'Lost'}</h1><p class="mms-h2">${esc(tb ? r.score.join('-') : r.sets.join('  '))}</p>
      <p class="mms-p mms-small">${esc(stop.name)}${DOT}v ${esc(r.oppName)}${DOT}${esc(surfName(r.surface))}</p>
      ${UI.stars(have.reduce((a, x) => a + x, 0), 3, true).outerHTML}
      <div class="sm-rows" style="text-align:left">${[['Win the stop', have[0]], [stop.goalText, have[1]], ['Win with the helper at Light or Off', have[2]]].map(([t, on]) => `<div class="sm-starrow"><span class="mms-stars" role="img" aria-label="${on ? 'Earned' : 'Not earned yet'}"><i class="${on ? 'on' : ''}"></i></span><span>${esc(t)}</span></div>`).join('')}</div>
      <p class="mms-p mms-small">${T.gained > 0 ? `${plural(T.gained, 'new star')}.` : r.won ? 'No new stars this time.' : 'Win it to open the next stop.'}${T.champion ? ` Season ${T.season + 1} is open on the tour screen.` : T.opened ? ` ${esc(T.opened.name)} is open.` : ''}</p></section>
      <button class="mms-cta" data-again>${esc(cta)}</button>
      <div class="mms-trio"><button class="mms-btn" data-tour>Tour</button><button class="mms-btn" data-replay>Replay stop</button><button class="mms-btn" data-home>Menu</button></div>
      <button class="mms-btn mms-btn--ghost mms-btn--block" data-stats>Your stats</button></div>`;
    const col = $('resultMount').firstElementChild; col.querySelector('.mms-result').after(statsPlate(r)); earnedRows(col);
    col.querySelector('[data-again]').onclick = () => { if (T.champion) { toTitle(); G.tourTab = 'locker'; showScreen('tour'); } else if (r.won && nx) startTour(nx); else startTour(stop); };
    col.querySelector('[data-tour]').onclick = () => { toTitle(); G.tourTab = 'tour'; showScreen('tour'); };
    col.querySelector('[data-replay]').onclick = () => startTour(stop);
    col.querySelector('[data-home]').onclick = () => toTitle();
    col.querySelector('[data-stats]').onclick = () => { toTitle(); showScreen('stats'); };
    showScreen('result'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  // the drill result: the score, the stars, ball by ball, and the way on to the next drill
  function showDrillResult() {
    if (!G.drillDone || !G.drillId) return;
    const id = G.drillId, D = C.drills[id], dr = G.drill, n = starsFor(dr.ok), best = drillBest()[id], nextId = drillKeys[(drillKeys.indexOf(id) + 1) % drillKeys.length];
    const need = C.drillStars.find(t => dr.ok < t);
    G.paused = true;
    $('drillMount').innerHTML = `<div class="mms mms-col" data-game="smash"><section class="mms-plate mms-result" aria-live="polite">
      <p class="mms-kicker">Drill${DOT}${esc(D.label)}</p>
      <h1 class="mms-h1">${dr.ok} of ${C.drillBalls}</h1>
      ${stars(n, true)}
      <div class="sm-balls" role="img" aria-label="Ball by ball: ${dr.results.map(g => (g ? 'good' : 'missed')).join(', ')}">${dr.results.map(g => `<i class="${g ? 'ok' : ''}"></i>`).join('')}</div>
      <p class="mms-p mms-small">${n === 3 ? 'Three stars.' : `${need} good for ${n ? 'the next star' : 'a star'}.`} Best ${best}/${C.drillBalls}.</p>
      <p class="mms-p mms-small">${esc(tw(D.teach))}</p></section>
      <button class="mms-cta" data-again>Go again</button>
      <div class="mms-trio"><button class="mms-btn" data-next>Next drill</button><button class="mms-btn" data-all>All drills</button><button class="mms-btn" data-home>Menu</button></div></div>`;
    const col = $('drillMount').firstElementChild;
    col.querySelector('[data-again]').onclick = () => againDrill();
    col.querySelector('[data-next]').onclick = () => startMatch({ mode: 'practice', drill: nextId });
    col.querySelector('[data-next]').title = C.drills[nextId].label;
    col.querySelector('[data-all]').onclick = () => { toTitle(); showScreen('practice'); };
    col.querySelector('[data-home]').onclick = () => toTitle();
    showScreen('drill'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  function againDrill() { clearTimeout(G.drillT); restartDrill(); hideMenu(); }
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
    let p = ro(c.pos()), t = ro(c.tgt()); const sh = G.a11y.reduceMotion ? 0 : G.vis.shake; if (sh > 0.001) { p[0] += (Math.random() - 0.5) * sh * 4; p[2] += (Math.random() - 0.5) * sh * 3; }
    if (G.a11y.reduceMotion && G.cam === 1 && !G.endsAnim) { // Reduce motion: the Follow camera eases after Scout (about 0.4 s) instead of moving with every step
      const now = performance.now(), C0 = G.calm, k = C0 && now - C0.t < 250 ? 1 - Math.exp(-(now - C0.t) / 400) : 1;
      if (C0 && k < 1) { p = p.map((v, i) => C0.p[i] + (v - C0.p[i]) * k); t = t.map((v, i) => C0.t3[i] + (v - C0.t3[i]) * k); }
      G.calm = { t: now, p, t3: t }; } else G.calm = null;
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
  // the phase ring in 2D: a cream edge under the colour (3:1 on every court), and for FOOTWORK four marks round the ring
  function phaseRing2D(x, y, fw) {
    const hc = G.a11y.highContrast, w = hc ? 4 : 2.5;
    if (hc) ringG(x, y, 0.55, HC.halo, w + 5);
    ringG(x, y, 0.55, HC.edge, w + 2); ringG(x, y, 0.55, fw ? HC.footwork : HC.position, w);
    if (fw) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, p0 = proj(x + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, 0.01), p1 = proj(x + Math.cos(a) * 0.82, y + Math.sin(a) * 0.82, 0.01);
      if (p0 && p1) { ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.strokeStyle = HC.edge; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = HC.footwork; ctx.lineWidth = w + 1; ctx.stroke(); } }
  }
  // Hawk-Eye style marks of the last three bounces: a cream mark with a dark edge (3:1 on every court). On clay the venue draws real
  // ball marks, so the overlay shows there only with the high-contrast HUD; the marks are one colour, so nothing rests on colour
  function hawkMarks(S) {
    const hc = G.a11y.highContrast; if (G.cur.surface === 'clay' && !hc) return;
    for (const e of S.log.filter(e => e.type === 'bounce').slice(-3)) { ellipseG(e.x, e.y, 0.085, hc ? HC.halo : 'rgba(10,8,5,0.55)'); ellipseG(e.x, e.y, 0.06, hc ? HC.mark : 'rgba(242,235,232,0.8)'); }
  }
  // text that sits on the scene with no plate: a dark outline round each letter keeps it readable on any venue
  function halo(t, x, y, col) {
    ctx.lineJoin = 'round'; ctx.lineWidth = G.a11y.highContrast ? 5 : 3.5; ctx.strokeStyle = HC.halo; ctx.strokeText(t, x, y);
    ctx.fillStyle = col; ctx.fillText(t, x, y);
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
    if (!overlayOnly) ellipseG(P.x, P.y, 0.42, 'rgba(0,0,0,0.25)'); // in 3D the renderer draws the shadow under the model
    if (P.who === 'H' && !ov) { // phase ring: blue = POSITION (WASD moves you), orange = FOOTWORK (WASD sets the stroke)
      const srv = S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'), fw = Sim.footworkPhase(S, P) || srv;
      // the colour is not the only cue: FOOTWORK adds four marks round the ring, and a cream edge keeps it 3:1 on every court (ACCESSIBILITY.md)
      if (overlayOnly) { G.vis.ringH = fw ? HC.footwork : HC.position; G.vis.ringFw = fw; G.vis.ringHC = G.a11y.highContrast; } // in 3D the ring lies on the court under Scout, so it never covers him
      else phaseRing2D(P.x, P.y, fw);
      if (S.guides.path || srv) { const stance = P.plan && (P.stanceDir || Math.abs(P.shuffle) > 0.05) ? ((P.stanceDir || Math.sign(P.shuffle)) === (Math.sign(P.plan.cx - P.x) || 1) ? 'CLOSED' : 'OPEN') : '';
          const tag = srv ? 'SERVE · ' + (P.serveFoot ? P.serveFoot.toUpperCase() : G.touch ? (S.phase === 'ready' ? 'pad: sideways walk · up flat · down kick' : 'flick the pad sideways: slice') : S.phase === 'ready' ? 'A/D walk · W flat · S kick' : 'W flat · S kick · A/D slice') : fw ? ['FOOTWORK', P.fwd === 'in' ? 'IN' : P.fwd === 'back' ? 'BACK' : '', stance, Math.abs(P.shuffle) > 0.05 ? 'RUN ROUND' : '', P.plan && !Sim.earlyFoot(S, P) ? 'SET' : ''].filter(Boolean).join(' · ') : (S.phase === 'play' || S.phase === 'ready' || S.phase === 'toss') ? 'POSITION' : '';
        if (tag) { ctx.font = `600 ${Math.round((G.touch ? 12 : 11) * G.a11y.textScale)}px ${UIF}`; ctx.textAlign = 'center'; const tw2 = ctx.measureText(tag).width / 2 + 8; halo(tag, Math.max(tw2, Math.min(innerWidth - tw2, base[0])), base[1] + 22 * G.a11y.textScale, fw ? HC.footwork : HC.position); ctx.textAlign = 'left'; } }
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
        ctx.font = `${Math.round(11 * G.a11y.textScale)}px ${UIF}`; halo('contact ' + pl.cz.toFixed(1) + ' m', b[0] + 8, b[1], HC.footwork); }
    }
    // timing ring: shrinks onto the ball; release when it turns green
    if (g.ring && S.ball) {
      let ticksLeft = null; const power = currentPower();
      if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing) ticksLeft = H.plan.tick - Math.round(Sim.swingDur(S, H, power) * HZ) - S.tick;
      if (S.phase === 'toss' && S.server === 'H' && !H.swing) { const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g; ticksLeft = Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ); }
      if (ticksLeft != null && ticksLeft > -40) {
        const p = proj(S.ball.x, S.ball.y, S.ball.z); if (p) { const near = Math.abs(ticksLeft) <= 6, late = !near && ticksLeft < 0, r = Math.max(6, Math.min(44, 6 + ticksLeft * 0.45)), hc = G.a11y.highContrast;
          // three states with a shape each, not only a colour: a thin cream ring, a thick double ring (let go now), a dashed ring (late)
          const w = (near ? 3.5 : 2) + (hc ? 1.5 : 0), circ = rad => { ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, Math.PI * 2); };
          if (late) ctx.setLineDash([5, 4]);
          circ(r); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = near ? HC.go : late ? HC.late : HC.idle; ctx.lineWidth = w; ctx.stroke();
          if (near) { circ(r + 6); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 1; ctx.stroke(); ctx.strokeStyle = HC.go; ctx.lineWidth = w - 1; ctx.stroke(); }
          ctx.setLineDash([]); }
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
    ctx.font = `${Math.round(12 * G.a11y.textScale)}px ${UIF}`; halo(Math.round(p * 100) + '% pace · ' + label, D.x + 10, D.y - 8, COL.cream);
  }

  // ---------- HUD ----------
  // MM Studios broadcast graphics: dark rounded plates, the HUD face (Barlow Condensed) for the score and the calls, Inter for words.
  // Scout is the one orange. The Cam, Sound and Pause buttons are DOM (index.html, 44 px); on a narrow screen they stand in a column
  // at the right edge, and everything here keeps clear of them.
  // the scorebug numbers are shared with Sixes (MMStudiosUI.BUG, core/CORE.md "The scorebug")
  const BUG = UI.BUG || { plate: 'rgba(10,8,5,0.86)', line: 'rgba(242,235,232,0.14)', divider: 'rgba(242,235,232,0.1)', radius: 10, cellRadius: 7, tagRadius: 8, lineWidth: 1,
    cream: '#F2EBE8', brown: '#0A0805', orange: '#FF5408', ink2: '#C2BAB8', ink3: '#877A78', font: '"MMS HUD", "Barlow Condensed", "Arial Narrow", sans-serif', tagFont: '"MMS Inter", Inter, system-ui, sans-serif' };
  const HUDF = BUG.font, UIF = BUG.tagFont;
  const COL = { orange: BUG.orange, cream: BUG.cream, ink2: BUG.ink2, ink3: BUG.ink3, brown: BUG.brown, ball: '#e2f55a', good: '#6CBFA0', bad: '#E65C3B', gold: '#F5C563' };
  if (document.fonts && document.fonts.load) for (const f of [`800 20px ${HUDF}`, `600 20px ${HUDF}`, `600 14px ${UIF}`, `400 14px ${UIF}`]) document.fonts.load(f).catch(() => {});
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function plate(x, y, w, h, r, a) { const hc = G.a11y.highContrast; rr(x, y, w, h, r == null ? BUG.radius : r); ctx.fillStyle = hc ? 'rgba(10,8,5,0.96)' : a ? `rgba(10,8,5,${a})` : BUG.plate; ctx.fill(); ctx.strokeStyle = hc ? 'rgba(242,235,232,0.5)' : BUG.line; ctx.lineWidth = hc ? 1.5 : BUG.lineWidth; ctx.stroke(); } // a = a stronger or lighter plate for calls and banners; the high-contrast HUD makes them all solid
  const font = (w, px, f) => { ctx.font = `${w} ${px}px ${f || UIF}`; };
  // shrink a line to fit, then cut it with a full stop if it still does not fit
  function fitText(t, w, px, min, f, maxW) { let s = px; font(w, s, f); while (s > min && ctx.measureText(t).width > maxW) font(w, --s, f); if (ctx.measureText(t).width <= maxW) return t; let c = t; while (c.length > 2 && ctx.measureText(c + '.').width > maxW) c = c.slice(0, -1); return c + '.'; }
  function wrap(t, maxW) { const out = []; let cur = ''; for (const w of t.split(' ')) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { out.push(cur); cur = w; } else cur = tst; } if (cur) out.push(cur); return out; }
  let safeT = 0, safeB = 0, safeW = 0;
  function hudBox(W) { // the top-left area the boxes may use, clear of the buttons
    if (safeW !== W) { const s = $('safe'), cs = getComputedStyle(s); safeT = parseFloat(cs.paddingTop) || 0; safeB = parseFloat(cs.paddingBottom) || 0; safeW = W; }
    const narrow = W < 600, pad = narrow ? 10 : 14, btn = narrow ? 44 + 10 + 10 : 3 * 44 + 2 * 8 + 10 + 14;
    return { narrow, pad, top: Math.max(pad, safeT), maxW: Math.min(narrow ? W - pad - btn : 460, W - pad * 2) };
  }
  // whose break, set or match point it is (scoring.js knows only that there is one)
  let bigKey = '', bigVal = null;
  function bigCall(M) {
    const k = M.log.length + ':' + M.sets.length; if (k === bigKey) return bigVal; bigKey = k; bigVal = null;
    for (const w of [0, 1]) { const T = JSON.parse(JSON.stringify(M)), r = Sc.point(T, w), t = r === 'match' ? 'Match point' : r === 'set' ? 'Set point' : r === 'game' && !M.tiebreak && w !== Sc.serverOf(M) ? 'Break point' : '';
      if (t) { bigVal = { text: t + ' ' + (w ? oppName().split(' ').pop() : 'Scout'), who: w }; break; } }
    return bigVal;
  }
  // the scorebug: serve ball, names, finished sets (dim), games in this set, points on a cream cell; a tag under it for the call
  function scorebug(M, B) {
    const tbo = !!M.fmt.tiebreakOnly, lab = Sc.label(M, ['Scout', oppName()]), srv = Sc.serverOf(M), done = M.winner != null;
    const px = B.narrow ? 19 : 22, rowH = B.narrow ? 28 : 32, setW = B.narrow ? 18 : 22, gW = tbo ? 0 : B.narrow ? 22 : 26, pW = B.narrow ? 40 : 48, dotW = 20, gap = 10;
    const sets = tbo ? [] : M.sets, fixedW = dotW + gap + sets.length * setW + gW + pW + 6;
    const full = oppName().toUpperCase(), short = oppName().split(' ').pop().toUpperCase();
    font(700, px, HUDF); const natural = Math.max(ctx.measureText('SCOUT').width, ctx.measureText(full).width);
    const nameW = Math.min(natural, Math.max(64, B.maxW - fixedW)), opp = ctx.measureText(full).width <= nameW ? full : short;
    const w = fixedW + nameW, h = rowH * 2 + 4, x = B.pad, y = B.top;
    plate(x, y, w, h); G.hudRect = { x, y, w, h };
    const cellX = x + w - pW - 3; rr(cellX, y + 3, pW, h - 6, BUG.cellRadius); ctx.fillStyle = COL.cream; ctx.fill(); // the points cell
    ctx.strokeStyle = BUG.divider; ctx.beginPath(); ctx.moveTo(x + 8, y + 2 + rowH); ctx.lineTo(cellX - 6, y + 2 + rowH); ctx.stroke();
    const pts = M.tiebreak ? [String(M.points[0]), String(M.points[1])] : lab.pts.map((p, i) => p || (lab.pts[1 - i] === 'AD' ? '40' : p));
    [['SCOUT', 0], [opp, 1]].forEach(([name, i]) => {
      const yb = y + 2 + rowH * i + rowH * 0.72, my = y + 2 + rowH * i + rowH / 2;
      if (srv === i && !done) { ctx.fillStyle = COL.ball; ctx.beginPath(); ctx.arc(x + 12, my, 4.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = i === 0 ? COL.orange : COL.cream; ctx.textAlign = 'left'; ctx.fillText(fitText(name, 700, px, 13, HUDF, nameW), x + dotW, yb);
      ctx.textAlign = 'center'; let cx = x + dotW + nameW + gap + setW / 2;
      sets.forEach(s => { font(600, px, HUDF); ctx.fillStyle = s[i] > s[1 - i] ? COL.ink2 : COL.ink3; ctx.fillText(String(s[i]), cx, yb); cx += setW; });
      if (!tbo) { font(800, px, HUDF); ctx.fillStyle = COL.cream; ctx.fillText(String(lab.games[i]), cx - setW / 2 + gW / 2, yb); }
      font(800, px, HUDF); ctx.fillStyle = COL.brown; ctx.fillText(done ? '' : pts[i], cellX + pW / 2, yb);
    });
    ctx.textAlign = 'left';
    // the tag: tiebreak, deuce or advantage, and whose big point it is
    const p = M.points, base = M.tiebreak ? (tbo ? `Tiebreak${DOT}first to ${M.fmt.tbTo || 7}` : 'Tiebreak') : p[0] >= 3 && p[1] >= 3 ? (p[0] === p[1] ? 'Deuce' : 'Advantage ' + (p[0] > p[1] ? 'Scout' : oppName().split(' ').pop())) : '';
    const big = done ? null : bigCall(M), tag = [base, big && big.text].filter(Boolean).join(DOT);
    let bottom = y + h;
    if (tag && !done) { font(600, 12, UIF); const t = tag.toUpperCase(); const tw0 = Math.min(ctx.measureText(t).width, B.maxW - 20); plate(x, bottom + 4, tw0 + 20, 24, BUG.tagRadius);
      ctx.fillStyle = big && big.who === 0 ? COL.orange : COL.cream; ctx.fillText(fitText(t, 600, 12, 10, UIF, tw0), x + 10, bottom + 20); bottom += 28; }
    return bottom;
  }
  // drill and free-practice boxes: kicker, title, lesson (wrapped), ball by ball
  function practiceBox(B) {
    const x = B.pad, y = B.top, w = B.maxW, inner = w - 24;
    if (G.drillId) {
      const D = C.drills[G.drillId], dr = G.drill, best = drillBest()[G.drillId];
      font(400, 13); const lines = wrap(tw(D.teach), inner).slice(0, 3), h = 58 + lines.length * 17 + 16;
      plate(x, y, w, h, 10);
      font(600, 11); ctx.fillStyle = COL.ink2; ctx.fillText(`DRILL${DOT}BALL ${Math.min(dr.n + 1, C.drillBalls)} OF ${C.drillBalls}`, x + 12, y + 19);
      ctx.fillStyle = COL.cream; ctx.fillText(fitText(D.label, 600, 15, 12, UIF, inner), x + 12, y + 39);
      font(400, 13); ctx.fillStyle = COL.ink2; lines.forEach((l, k) => ctx.fillText(l, x + 12, y + 58 + k * 17));
      const by = y + 58 + lines.length * 17;
      for (let i = 0; i < C.drillBalls; i++) { const r0 = dr.results[i], cx = x + 18 + i * 14; ctx.beginPath(); ctx.arc(cx, by, 4.5, 0, Math.PI * 2);
        if (r0 == null) { ctx.strokeStyle = COL.ink3; ctx.lineWidth = 1.5; ctx.stroke(); } else if (r0) { ctx.fillStyle = COL.good; ctx.fill(); } // good: a filled dot
        else { ctx.beginPath(); ctx.moveTo(cx - 3.5, by - 3.5); ctx.lineTo(cx + 3.5, by + 3.5); ctx.moveTo(cx + 3.5, by - 3.5); ctx.lineTo(cx - 3.5, by + 3.5); ctx.strokeStyle = COL.bad; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke(); } } // missed: a cross, so the shape says it too
      font(600, 12); ctx.fillStyle = COL.ink2; ctx.textAlign = 'right'; ctx.fillText(`${dr.ok} good${best != null ? DOT + 'best ' + best : ''}`, x + w - 12, by + 4); ctx.textAlign = 'left';
      return y + h;
    }
    const P = G.stats.practice, h = 52; plate(x, y, Math.min(w, 300), h, 10);
    font(600, 11); ctx.fillStyle = COL.ink2; ctx.fillText(`FREE PRACTICE${DOT}FEED ${String(G.S.feedKind || '-').toUpperCase()}`, x + 12, y + 19);
    font(600, 14); ctx.fillStyle = COL.cream; ctx.fillText(fitText(`${P.good} of ${P.n} in${DOT}streak ${P.streak}${DOT}best ${P.best}`, 600, 14, 11, UIF, Math.min(w, 300) - 24), x + 12, y + 40);
    return y + h;
  }
  function hud(S, W, H) {
    const B = hudBox(W), pad = B.pad; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const hc = G.a11y.highContrast; COL.ink2 = hc ? BUG.cream : BUG.ink2; COL.ink3 = hc ? BUG.ink2 : BUG.ink3; // the high-contrast HUD lifts the dim labels one step
    let below = B.top;
    if (G.match) below = scorebug(G.match, B); else if (!G.guided && (G.drillId || G.stats)) below = practiceBox(B);
    if (G.guided) { const tb = TUT.layout(G.match ? below + 8 : B.top, B.pad, B.maxW, !G.paused); below = G.paused ? tb : tb / G.a11y.textScale; } // the step card (hidden under the pause sheet); with Larger text the card is zoomed by the same 125% (index.html), so it takes the HUD's numbers and its bottom comes back in screen px
    // context, top right under the buttons (wide screens)
    if (W >= 760) { const sf = S.sf; font(400, 12); ctx.textAlign = 'right'; const ty = B.top + 44 + 20;
      halo(`${sf.label}, ${sf.city}${DOT}${oppName()}${DOT}${S.kit.name}`, W - pad, ty, COL.ink2);
      halo(`Camera ${CAMS[G.cam].name}${DOT}helper ${S.guides.label}${G.cur.mode === 'daily' ? DOT + 'Daily #' + G.cur.daily.no + (G.cur.daily.practice ? ' practice' : ' ranked') : ''}${G.slow ? DOT + 'SLOW MOTION' : ''}`, W - pad, ty + 16, COL.ink2); ctx.textAlign = 'left'; }
    // feedback on Scout's last swing (under the score box on a narrow screen, top centre on a wide one)
    const now = S.tick;
    if (S.fb && now - S.fb.tick < 1.8 * HZ) { const t = S.fb.text, col = t === 'PERFECT' ? COL.good : t === 'FRAME' || t === 'MISSED' || t === 'TOO LATE' ? COL.bad : COL.gold, fy = B.narrow ? below + 36 : B.top + 30;
      ctx.textAlign = 'center'; font(800, B.narrow ? 26 : 30, HUDF); halo(t, W / 2, fy, col); font(400, 13); halo(S.fb.sub, W / 2, fy + 19, COL.cream); ctx.textAlign = 'left'; }
    // the umpire's call (FAULT, OUT, ACE, WINNER)
    if (S.call && now - S.call.tick < 1.6 * HZ && !G.drillDone) { font(800, 36, HUDF); const cw = Math.min(W - 24, Math.max(220, ctx.measureText(S.call.text).width + 56)), cy = H * 0.36;
      plate(W / 2 - cw / 2, cy - 38, cw, 62, 12, 0.8); ctx.textAlign = 'center'; ctx.fillStyle = S.result && S.result.winner === 'H' ? COL.good : COL.cream; ctx.fillText(S.call.text, W / 2, cy);
      font(400, 12); ctx.fillStyle = COL.ink2; ctx.fillText(S.call.sub || '', W / 2, cy + 17); ctx.textAlign = 'left'; }
    // banners: game, set, change of ends (Scout's in orange)
    if (G.banner && G.banner.text && performance.now() - G.banner.t < 1800) { font(800, B.narrow ? 28 : 34, HUDF); const t = G.banner.text.toUpperCase(), bw = Math.min(W - 24, ctx.measureText(t).width + 48), by = H * 0.25;
      plate(W / 2 - bw / 2, by - 34, bw, 48, 24, 0.78); ctx.textAlign = 'center'; ctx.fillStyle = G.banner.who === 'H' || /SCOUT$/.test(t) ? COL.orange : COL.cream; ctx.fillText(fitText(t, 800, B.narrow ? 28 : 34, 16, HUDF, bw - 24), W / 2, by + 1); ctx.textAlign = 'left'; }
    // coach: the read before contact, then the review of Scout's shot (wrapped for phones; touch wording on touch screens)
    const Hh = S.pl.H, cmode = G.endsAnim || (G.guided && !TUT.coach()) ? 'none' : S.guides.coach; // the step card is the one voice until the guided game
    if ((cmode === 'full' || cmode === 'hints') && Hh.rec && Sim.footworkPhase(S, Hh)) coachPanel(Hh.rec.label, cmode === 'full' ? tw(Hh.rec.how) : '', W, H, COL.orange);
    else if ((cmode === 'full' || cmode === 'hints') && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) {
      const second = S.serveNo === 2 || (S.drill && S.drill.check === 'kick'), t1 = second ? 'SECOND SERVE' : 'FIRST SERVE';
      const t2 = cmode !== 'full' ? '' : second ? tw('Press S for a kick serve: it clears the net high and has the biggest timing window') : S.phase === 'ready' ? tw('Hold A/D to walk along the baseline. Tap W for flat or S for kick, then toss') : tw('Tap A/D now for a slice (curves wide), then drag and release near the top');
      coachPanel(t1, t2, W, H, COL.orange);
    } else if (cmode !== 'none' && S.coach && now - S.coach.tick < 2.2 * HZ) coachPanel('', tw('Coach: ' + S.coach.text), W, H, S.coach.text === 'Good read.' ? COL.good : COL.gold);
    // the prompt at the bottom, above the home bar
    let prompt = '';
    if (G.over) prompt = G.touch ? 'Match over' : 'Match over. Space for the result';
    else if (S.phase === 'ready' && S.server === 'H') prompt = (S.serveNo === 2 ? 'Second serve. ' : '') + (G.touch ? 'Tap to toss' : 'Space or click to toss');
    else if (S.phase === 'toss' && S.server === 'H') prompt = (G.touch ? 'Swipe and let go near the top' : 'Drag and release near the top') + (S.pl.H.serveFoot || G.touch ? '' : '. Tap A/D now for a slice'); // on touch the tag under Scout says how to slice
    else if (G.drillDone) prompt = '';
    else if (S.phase === 'over' || S.phase === 'dead') prompt = G.practice ? '' : G.touch ? 'Tap for the next point' : 'Space or click for the next point';
    if (prompt && !G.endsAnim) { font(600, 14); ctx.textAlign = 'center'; const lines = wrap(prompt, Math.min(W - 40, 520)), py = H - safeB - (G.touch ? 14 : 22);
      ctx.fillStyle = 'rgba(10,8,5,0.55)'; lines.forEach((l, k) => { const lw = ctx.measureText(l).width + 24, ly = py - (lines.length - 1 - k) * 20; rr(W / 2 - lw / 2, ly - 16, lw, 22, 11); ctx.fill(); });
      ctx.fillStyle = COL.cream; lines.forEach((l, k) => ctx.fillText(l, W / 2, py - (lines.length - 1 - k) * 20)); ctx.textAlign = 'left'; }
    // last shot readout (keyboard and mouse only)
    if (S.lastShot && !G.touch) { const L = S.lastShot; font(400, 12); halo(`${L.who === 'H' ? 'Scout' : oppName()}: ${Math.round(L.speed * 3.6)} km/h${DOT}${L.rpm.toLocaleString('en')} rpm ${L.spin || ''}${DOT}${L.kind}`, pad, H - safeB - 22, COL.ink2); }
    // match over: the final score while the result screen comes up
    if (G.over && G.match) { const st = G.stats, bw = Math.min(W - 24, 380), bx = W / 2 - bw / 2, by = H * 0.42; plate(bx, by, bw, 96, 12, 0.9); ctx.textAlign = 'center';
      ctx.fillStyle = COL.cream; font(800, 26, HUDF); ctx.fillText(G.match.fmt.tiebreakOnly ? G.match.points.join('-') : G.match.sets.map(s => s.join('-')).join('  '), W / 2, by + 34);
      font(400, 12); ctx.fillStyle = COL.ink2;
      ctx.fillText(fitText(`Scout: ${plural(st.H.winners, 'winner')}, ${plural(st.H.errors, 'error')}, ${plural(st.H.aces, 'ace')}`, 400, 12, 10, UIF, bw - 20), W / 2, by + 58);
      ctx.fillText(fitText(`${oppName()}: ${plural(st.O.winners, 'winner')}, ${plural(st.O.errors, 'error')}, ${plural(st.O.aces, 'ace')}`, 400, 12, 10, UIF, bw - 20), W / 2, by + 76); ctx.textAlign = 'left'; }
    if (G.debug) debugPanel(S, W, H);
  }
  // Larger text: the whole HUD at 125%, laid out for a screen 125% smaller, so the boxes still keep clear of the buttons
  function hudScaled(S, W, H) { const k = G.a11y.textScale; TP.hc = G.a11y.highContrast; if (k === 1) return hud(S, W, H); ctx.save(); ctx.scale(k, k); hud(S, W / k, H / k); ctx.restore(); }
  // keyboard words become thumb-pad words on touch screens
  function tw(t) {
    if (!G.touch) return t;
    const k = r => m => (m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r); // keep a capital at the start of a sentence
    return t.replace(/press S/gi, k('pull the pad down')).replace(/press W/gi, k('push the pad up')).replace(/Tap W for flat or S for kick/g, 'Flick the pad up for flat or down for kick')
      .replace(/Hold A\/D to walk/g, 'Push the pad sideways to walk').replace(/tap A\/D/gi, k('flick the pad sideways')).replace(/\(S\)/g, '(pad down)').replace(/\(W\)/g, '(pad up)').replace(/drag/gi, k('swipe'));
  }
  // a centred plate above the bottom edge (and above the thumb pad on a touch screen), wrapped to the screen width
  function coachPanel(t1, t2, W, H, col) {
    const maxW = Math.min(W - 24, 640); font(400, 14);
    const lines = t2 ? wrap(t2, maxW - 28) : [];
    font(600, 12); const w1 = t1 ? ctx.measureText(t1).width : 0; font(400, 14);
    const bw = Math.min(maxW, Math.max(w1, ...lines.map(l => ctx.measureText(l).width)) + 28), bh = (t1 ? 24 : 8) + lines.length * 19 + 8, y0 = H - safeB - (G.touch ? 172 : 58) - bh;
    plate(W / 2 - bw / 2, y0, bw, bh, 12, 0.82); ctx.textAlign = 'center';
    if (t1) { ctx.fillStyle = col; font(600, 12); ctx.fillText(t1.toUpperCase(), W / 2, y0 + 19); }
    font(400, 14); ctx.fillStyle = t1 ? COL.cream : col; lines.forEach((l, k) => ctx.fillText(l, W / 2, y0 + (t1 ? 24 : 8) + 14 + k * 19)); ctx.textAlign = 'left';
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
          if (G.a11y.reduceMotion) { /* Reduce motion: no shake */ } else if (e.kind === 'smash' || e.v > 40) G.vis.shake = Math.max(G.vis.shake, 0.05); else if (e.frame) G.vis.shake = Math.max(G.vis.shake, 0.03);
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
        case 'fence': if (A) A.fence(e.v); if (!G.a11y.reduceMotion) G.vis.shake = Math.max(G.vis.shake, 0.015); break;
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
      else { const k = Math.max(0, Math.min(1, (t - 0.1) / 0.8)); G.orbit = G.a11y.reduceMotion ? (k < 0.5 ? 0 : Math.PI) : Math.PI * k * k * (3 - 2 * k); // Reduce motion: one cut, no swing
        walk = { H: walkPos(EA.H0, { x: -S.pl.H.x, y: -S.pl.H.y }, 6.3, t), O: walkPos(EA.O0, { x: -S.pl.O.x, y: -S.pl.O.y }, 5.5, t) };
        G.banner = { t: now, text: 'Change of ends' }; } }
    if (S && G.attract && G.paused) { // demo rally behind the menu
      G.acc += dt; let n = 0; while (G.acc >= 1 / HZ && n < 48) { for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 18, read: true })) Sim.input(S, e); Sim.step(S); G.acc -= 1 / HZ; n++; }
      if (S.phase === 'over') newPoint();
    }
    if (S && !G.paused && !G.endsAnim) {
      G.acc += dt * (G.slow ? 0.25 : 1); let n = 0;
      while (G.acc >= 1 / HZ && n < 48) {
        while (G.queue.length) { const ev = G.queue.shift(); if (ranked()) G.inputs.push({ tick: S.tick, point: G.pointNo, ms: Math.round(performance.now()), ...ev }); Sim.input(S, ev); } // the input log for a later replay check
        if (G.demo) for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 12 })) Sim.input(S, e);
        Sim.step(S); G.acc -= 1 / HZ; n++;
        if (S.ball && S.tick % 3 === 0 && (S.phase === 'play' || S.phase === 'dead')) { G.trail.push([S.ball.x, S.ball.y, S.ball.z]); if (G.trail.length > 26) G.trail.shift(); }
        if (S.result && !G.scored) onResult();
      }
      if (G.guided) TUT.tick(S, dt, now);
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
      hawkMarks(S);
      if (!walk && !G.attract) { drawGuides(S); drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', null, true); }
      if (!G.attract && menuHidden()) { drawAim(S); hudScaled(S, W, H); TP.draw(ctx, W, H); if (G.guided && !G.paused) TUT.draw(ctx, S, W, H, G.a11y.reduceMotion ? now * 0.5 : now); } // the menu and result screens sit on a clean court; Reduce motion: the ghost hints loop, pulse and blink at half speed
      return;
    }
    drawProps(S, now);
    drawCourt(S.sf);
    for (const m of G.vis.marks) { const P = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, lx = Math.cos(a) * 0.1, ly = Math.sin(a) * 0.045; P.push([m.x + lx * Math.cos(m.ang) - ly * Math.sin(m.ang), m.y + lx * Math.sin(m.ang) + ly * Math.cos(m.ang), 0.002]); } poly(P, 'rgba(120,60,35,0.55)'); }
    for (const q of G.vis.parts) { const pp = proj(q.x, q.y, q.z); if (pp) { ctx.fillStyle = `rgba(${q.col},${(q.life / q.max * 0.8).toFixed(2)})`; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], q.r)), 0, 7); ctx.fill(); } }
    // Hawk-Eye style marks of recent bounces
    hawkMarks(S);
    if (!walk && !G.attract) drawGuides(S);
    // painter's order by camera depth (far first)
    const Op = walk ? walk.O : S.pl.O, Hp = walk ? walk.H : S.pl.H;
    const items = [{ p: [0, 0, 0.5], d: () => drawNet() }, { p: [Op.x, Op.y, 1], d: () => drawPlayer(S.pl.O, S, '#d9d0c7', '#3a322c', '', walk && walk.O) }, { p: [Hp.x, Hp.y, 1], d: () => drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', walk && walk.H) }];
    if (S.ball && !walk) items.push({ p: [S.ball.x, S.ball.y, S.ball.z], d: () => drawBall(S.ball) });
    const depth = it => { const q = it.p, dx = q[0] - V.p[0], dy = q[1] - V.p[1], dz = q[2] - V.p[2]; return dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; };
    items.sort((a, b) => depth(b) - depth(a));
    for (const it of items) it.d();
    if (!G.attract && menuHidden()) { drawAim(S); hudScaled(S, W, H); TP.draw(ctx, W, H); if (G.guided && !G.paused) TUT.draw(ctx, S, W, H, G.a11y.reduceMotion ? now * 0.5 : now); } // the menu and result screens sit on a clean court
  }

  function startAttract() {
    const P = MMG.today('smash'); G.attract = true; G.cur = { mode: 'attract', opp: P.opp, surface: P.surface, format: 'set', drill: '', daily: null };
    G.practice = false; G.drillId = null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.match = null; G.baseSeed = P.seed ^ 0x5f3759df; G.pointNo = 0; G.stats = null; newPoint();
  }
  buildMenu();
  if (url.has('play')) startMatch(); else { startAttract(); openMenu(); }
  requestAnimationFrame(frame);
  window.__smash = G; G.api = { newPoint, onResult, restartDrill, startMatch, tut: TUT, readAccess }; // debug hooks for scripted checks
})();
